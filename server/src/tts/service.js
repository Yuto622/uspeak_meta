// 自然な 声（GET /api/tts?t=…&lang=en|ja → audio/mpeg）。
//
// ブラウザの 声（speechSynthesis）は 端末で ちがい、iPad の 一部では「ロボットみたい」と 言われる。
// ここで OpenAI の TTS（OPENAI_API_KEY・OPENAI_TTS_MODEL、既定 gpt-4o-mini-tts）で 作り、
// DATA_DIR/tts/<hash>.mp3 に のこす。同じ 文は 2 回目から ファイルを 返すだけ（お金も 時間も かからない）。
// 鍵が なければ 503 を 返し、ブラウザは いつもの 声に もどる（オフラインでも 同じ）。
// 守り：文は 300 字まで・1 つの IP から 1 分 60 回まで・新しく 作るのは 1 日 TTS_DAILY_NEW 回まで（既定 4000。
// キャラクターごとの 声で 同じ 文でも 声の 数だけ 作るので 3000 から 少し ふやした。こえた 日は 端末の 声）。
// 動画の ナレーションなどで 声を えらぶ ときは &voice=（下の 一覧だけ）と &style=narr（大人むけの 落ちついた 語り）。
// 2026-11：ゲームの キャラクターも 1 人ずつ 声を もつ（client/dist/voices.js）。&voice=（一覧だけ・ほかは いつもの 声）と
// &style=<せいかく>（PERSONA の 名前だけ・英語の ときだけ 話しかたを 足す）。どちらも キャッシュの かぎに 入る。
// ナレーター（子どもの お手本・ことばの 読み上げ）は どちらも つけない＝前と 同じ 声・同じ キャッシュ。
// 速さ（speed）は gpt-4o-mini-tts では きかないので つけない（ページが 再生の 速さを 少し かえる）。
import path from 'node:path';
import fs from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { rateLimit } from '../privacy.js';

export const MAX_CHARS = 300;
const JA = /[぀-ゟ゠-ヿ㐀-鿿]/;
// 英語は 子どもが まねる 音なので ゆっくり・はっきり。日本語は ふつうの 説明の 声。
const STYLE = {
  en: 'Speak in clear, warm American English for a young child learning English. Speak slowly and pronounce every word clearly.',
  ja: '小学生に 話しかける、やさしく 自然な 日本語で 読んで ください。',
};

export const VOICES = ['alloy', 'ash', 'ballad', 'cedar', 'coral', 'echo', 'fable', 'marin', 'nova', 'onyx', 'sage', 'shimmer', 'verse'];
const NARR = {
  en: 'Speak as a calm, friendly professional narrator for a product video. Natural pace, warm and clear.',
  ja: '製品紹介動画の ナレーターとして、大人に むけて 落ちついた 自然な 日本語で、はっきり 聞きやすく 読んで ください。',
};

// キャラクターの 話しかた（英語の ときだけ STYLE.en の あとに 足す）。名前は voices.js の STYLES と 同じ。
export const PERSONA = {
  cheerful: 'You are a cheerful, energetic villager: sound bright, smiley and upbeat.',
  relaxed: 'You are a relaxed, easygoing villager: sound calm, soft and unhurried.',
  shy: 'You are a shy, gentle villager: sound soft, a little timid but kind.',
  bookish: 'You are a clever, bookish villager: sound clear, precise and thoughtful.',
  foodie: 'You are a food-loving villager: sound warm, happy and hearty.',
  stylish: 'You are a stylish, confident villager: sound lively and expressive.',
  earnest: 'You are a serious, dependable villager: sound steady, warm and sincere.',
  playful: 'You are a playful, mischievous villager: sound bouncy, giggly and fun.',
  tutor: 'You are a friendly owl English tutor: sound encouraging, warm and very clear.',
  gentle: 'You are a gentle, caring friend: sound soft, kind and reassuring.',
  clerk: 'You are a friendly shop clerk: sound polite, helpful and cheerful.',
};

export function ttsKey({ model, voice, lang, text }) {
  return createHash('sha256').update(`${model}\n${voice}\n${lang}\n${text}`).digest('hex').slice(0, 40);
}

export function cleanText(t) {
  return String(t ?? '').replace(/[\u0000-\u001f]/g, ' ').replace(/[　\s]+/g, ' ').trim();
}

// generate(text, { lang, model, voice, instructions }) → Buffer（テストでは にせものを わたす）
// maxCacheBytes：DATA_DIR/tts に のこす 音の 合計の 上限（既定 1GB・TTS_CACHE_MAX_MB）。ログインの いらない 口なので、
// だれかが 文を かえて 作らせつづけても ボリュームが いっぱいに ならない（いっぱいだと 記録の 保存まで こける）。
// こえたら 新しい 文は 作らず 503（ブラウザの 声に もどる）。もう ある 音は いつも どおり 返す。
export function createTts({ dir, apiKey = '', model = 'gpt-4o-mini-tts', voice = 'coral', dailyNew = 4000, maxCacheBytes = 1024 * 1024 * 1024, timeoutMs = 15000, generate = null, log = console, now = Date.now } = {}) {
  let clientPromise = null;
  const openai = async (text, opts) => {
    if (!clientPromise) clientPromise = import('openai').then(({ default: OpenAI }) => new OpenAI({ apiKey, timeout: timeoutMs, maxRetries: 1 }));
    const client = await clientPromise;
    const res = await client.audio.speech.create({ model: opts.model, voice: opts.voice, input: text, instructions: opts.instructions, response_format: 'mp3' });
    return Buffer.from(await res.arrayBuffer());
  };
  const make = generate || (apiKey ? openai : null);
  const pending = new Map(); // 同じ 文を 同時に たのまれても 1 回だけ 作る
  let day = ''; let made = 0;
  let cacheBytes = null; // DATA_DIR/tts の 合計（はじめて 作る ときに 1 回 数える）
  const cacheSize = async () => {
    if (cacheBytes !== null) return cacheBytes;
    let n = 0;
    for (const f of await fs.readdir(dir).catch(() => [])) { if (f.endsWith('.mp3')) n += (await fs.stat(path.join(dir, f)).catch(() => null))?.size || 0; }
    cacheBytes = n;
    return n;
  };

  async function get(rawText, rawLang, { voice: rawVoice = '', style: rawStyle = '' } = {}) {
    const text = cleanText(rawText);
    if (!text) return { status: 400 };
    if (text.length > MAX_CHARS) return { status: 413 };
    const lang = rawLang === 'ja' || rawLang === 'en' ? rawLang : (JA.test(text) ? 'ja' : 'en');
    const v = VOICES.includes(rawVoice) ? rawVoice : voice;
    const narr = rawStyle === 'narr';
    const persona = !narr && lang === 'en' && Object.hasOwn(PERSONA, rawStyle) ? rawStyle : '';
    const key = ttsKey({ model, voice: v, lang: narr ? `${lang}:narr` : persona ? `${lang}:${persona}` : lang, text });
    const file = dir ? path.join(dir, `${key}.mp3`) : '';
    if (file) { try { return { status: 200, audio: await fs.readFile(file), cached: true }; } catch { /* まだ ない */ } }
    if (!make) return { status: 503 };
    if (pending.has(key)) return pending.get(key);
    const today = new Date(now()).toISOString().slice(0, 10);
    if (today !== day) { day = today; made = 0; }
    if (made >= dailyNew) return { status: 503 };
    if (file && maxCacheBytes > 0 && await cacheSize() >= maxCacheBytes) { log.warn?.('[tts] cache is full; not making new audio'); return { status: 503 }; }
    if (pending.has(key)) return pending.get(key);
    made += 1;
    const job = (async () => {
      try {
        const audio = await make(text, { lang, model, voice: v, instructions: narr ? NARR[lang] : persona ? `${STYLE[lang]} ${PERSONA[persona]}` : STYLE[lang] });
        if (!audio?.length) return { status: 502 };
        if (file) {
          try { await fs.mkdir(dir, { recursive: true }); await fs.writeFile(`${file}.tmp`, audio); await fs.rename(`${file}.tmp`, file); if (cacheBytes !== null) cacheBytes += audio.length; }
          catch (err) { log.warn?.('[tts] could not cache:', err.message); }
        }
        return { status: 200, audio, cached: false };
      } catch (err) {
        log.warn?.('[tts] failed:', err.message);
        return { status: 502 };
      } finally { pending.delete(key); }
    })();
    pending.set(key, job);
    return job;
  }

  function mount(app) {
    app.get('/api/tts', rateLimit({ windowMs: 60_000, max: 60 }), async (req, res) => {
      const out = await get(req.query.t, req.query.lang, { voice: String(req.query.voice || ''), style: String(req.query.style || '') });
      if (out.status !== 200) { res.status(out.status).set('Cache-Control', 'no-store').end(); return; }
      res.set('Cache-Control', 'public, max-age=31536000, immutable').type('audio/mpeg').send(out.audio);
    });
  }

  return { get, mount, get enabled() { return !!make; } };
}
