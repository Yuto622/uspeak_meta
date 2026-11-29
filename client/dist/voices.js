// キャラクターごとの 声（2026-11：「それぞれの キャラクターの 声 変える」）。
//
// ・話す 人（speaker）から **いつも 同じ 声**を きめる（乱数は 使わない・どの 端末でも 同じ）。
//   サーバーの 声（/api/tts の &voice= と &style=）と、端末の 声（speechSynthesis の 声・高さ・速さ）の 両方。
// ・speaker：'emma' のような 名前 か { id, seed, personality, gender, name, cast }。
//   住民は 会話の 画面（npc-talk.js）と 同じ seed・personality（npc-lines.js の 8 つ）を わたす。
// ・**子どもの お手本の 文・ことばの 読み上げは speaker を つけない**＝いつもの ナレーターの 声（サーバーの 既定 coral）。
//   だから キャラクターには coral を つかわない（ナレーターと 聞きわけられる ように）。
// ・男女は わかる ときだけ（名前の 表・Ms./Mr.・見た目の かみがた＝villager.js と 同じ たね）。わからなければ たねで。

// server/src/tts/service.js の VOICES と 同じ（regression.mjs が くらべる）。coral は ナレーター。
export const SERVER_VOICES = ['alloy', 'ash', 'ballad', 'cedar', 'coral', 'echo', 'fable', 'marin', 'nova', 'onyx', 'sage', 'shimmer', 'verse'];
export const NARRATOR_VOICE = 'coral';
// サーバーの &style=（service.js の PERSONA と 同じ 名前）。
export const STYLES = ['cheerful', 'relaxed', 'shy', 'bookish', 'foodie', 'stylish', 'earnest', 'playful', 'tutor', 'gentle', 'clerk'];

// せいかくごとの 声の こうほ（f＝女の人・m＝男の人）。女の人には はっきり 女性の 声だけ（alloy は 中性的なので 使わない）。げんき＝あかるい・のんびり＝おちついた・ものしり＝はっきり…
export const POOLS = {
  cheerful: { f: ['nova', 'shimmer'], m: ['verse', 'ash'] },
  relaxed: { f: ['sage', 'marin'], m: ['cedar', 'ballad'] },
  shy: { f: ['shimmer', 'sage'], m: ['echo', 'ballad'] },
  bookish: { f: ['marin', 'sage'], m: ['fable', 'echo'] },
  foodie: { f: ['nova', 'shimmer'], m: ['onyx', 'ash'] },
  stylish: { f: ['shimmer', 'marin'], m: ['verse', 'fable'] },
  earnest: { f: ['sage', 'marin'], m: ['cedar', 'onyx'] },
  playful: { f: ['nova', 'marin'], m: ['ash', 'verse'] },
};
// 端末の 声の 高さ・速さの ずれ（英語の 既定は 速さ 0.84・高さ 1）。
const TUNE = {
  cheerful: [0.12, 0.06], relaxed: [-0.1, -0.08], shy: [0.06, -0.05], bookish: [-0.04, 0],
  foodie: [0, 0.02], stylish: [0.05, 0.03], earnest: [-0.06, -0.03], playful: [0.1, 0.08], tutor: [0, 0], gentle: [0.04, -0.04], clerk: [0, 0.01],
};

// 名前の きまった キャラクター。voice は サーバーの 声、style は その 話しかた。
export const NAMED = {
  woopie: { voice: 'ash', style: 'tutor', gender: 'm' },             // ウーピー（英会話島の ふくろうの 先生・めんせつ）
  yupi: { voice: 'shimmer', style: 'gentle', gender: 'f' },          // ゆぴちゃん（おはなしルーム）
  emma: { voice: 'nova', style: 'cheerful', gender: 'f' },           // U-Speak島の レッスン
  oliver: { voice: 'cedar', style: 'earnest', gender: 'm' },
  luna: { voice: 'sage', style: 'relaxed', gender: 'f' },
  finn: { voice: 'verse', style: 'playful', gender: 'm' },
  mia: { voice: 'marin', style: 'cheerful', gender: 'f' },           // カフェ Sweet Cloud・おつかいの 広場の ミア
  carpenter_ken: { voice: 'onyx', style: 'earnest', gender: 'm' },   // だいくの ケンさん
  librarian: { voice: 'sage', style: 'bookish', gender: 'f' },       // 図書館の しおりさん
};
const ALIAS = { 'ウーピー': 'woopie', owl: 'woopie', 'ゆぴちゃん': 'yupi', 'ミア': 'mia', '広場のミア': 'mia', 'carpenter ken': 'carpenter_ken', 'ms. shiori': 'librarian' };

function hash(text) { let h = 2166136261; for (const c of String(text)) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }

// villager.js の villagerLook と 同じ たねの 使いかた（かみがた・こもの）→ 見た目の 男女。three.js を 読まない ために ここに 写す。
const LOOK_STYLES = ['short', 'long', 'bob', 'twin', 'bun', 'spiky', 'cap', 'straw', 'beanie', 'bald', 'pony', 'side'];
const LOOK_EXTRA = ['none', 'glasses', 'scarf', 'apron', 'beard', 'none', 'blush', 'bag', 'bow', 'none'];
export function lookOf(seed) { const h = hash(seed); return { style: LOOK_STYLES[(h >>> 12) % LOOK_STYLES.length], extra: LOOK_EXTRA[(h >>> 17) % LOOK_EXTRA.length] }; }
// 名前で わかる 人（広場・島の データの 名前）。わからない 名前は 見た目で。
const FEMALE_NAMES = new Set(['emma', 'luna', 'mia', 'hana', 'mika', 'mari', 'riko', 'sakura', 'tae', 'yui', 'nana', 'momo', 'mimi', 'rin', 'rina', 'nami', 'stella', 'rose', 'easy', 'marin', 'shiori', 'yupi']);
const MALE_NAMES = new Set(['oliver', 'finn', 'ken', 'gen', 'sota', 'daichi', 'leo', 'nobu', 'tom', 'taro', 'taku', 'zack', 'garo', 'ginji', 'gordo', 'gramps', 'jiji', 'medium', 'page', 'royal', 'hard', 'gull', 'mo', 'upee', 'owl']);
// VRoid で 作った 56 人（住民 18・町の 人 38）は 体の 男女が きまって いる（scripts/vrm/townsfolk.json の vroid.base・residents）。
// 名前や 見た目の あて推量より 先に これを 見る（「Captain Nami」が 男の 声・「Sweets」が 半々 に ならない ように）。
// かぎは 会話の 画面の key（'main:shop_food2'）の さいごの ':' より うしろ、または 住民の id。
export const CAST_FEMALE = new Set(['hut_easy', 'level_sign', 'pier_g5', 'pier_g3', 'pier_gp2', 'gate_park', 'gate_rpg', 'shop_food0', 'shop_food2', 'clothes', 'phones', 'pizza', 'bike_shop', 'planetarium', 'land_boat', 'mall', 'boutique', 'mika', 'hana', 'yui', 'riko', 'tae', 'sakura', 'mari', 'emma', 'luna']);
export const CAST_MALE = new Set(['hut_medium', 'hut_hard', 'fish_buy', 'fishing_pier', 'pier_g4', 'pier_g2', 'pier_gp1', 'gate_fishing', 'gate_race', 'gate_build', 'shop_food3', 'blocks', 'mansion', 'weapons', 'electronics', 'books', 'burger', 'build_gate', 'library', 'aquarium', 'furniture', 'sota', 'ken', 'gen', 'daichi', 'nobu', 'leo', 'tom', 'oliver', 'finn']);
export function genderOf({ gender = '', name = '', seed = '', id = '' } = {}) {
  if (gender === 'f' || gender === 'm') return gender;
  const tail = String(id || '').toLowerCase().split(':').pop();
  if (CAST_FEMALE.has(tail)) return 'f';
  if (CAST_MALE.has(tail)) return 'm';
  const n = String(name || '').trim();
  if (/^(ms|mrs|miss|madam|lady|grandma|aunt)\b/i.test(n)) return 'f';
  if (/^(mr|sir|grandpa|uncle|captain|king)\b/i.test(n)) return 'm';
  const first = n.toLowerCase().split(/[\s.]+/).filter(Boolean).pop() || '';
  if (FEMALE_NAMES.has(first)) return 'f';
  if (MALE_NAMES.has(first)) return 'm';
  const L = lookOf(seed || id || n);
  if (L.extra === 'beard' || L.style === 'spiky' || L.style === 'bald') return 'm';
  if (L.extra === 'bow' || ['long', 'twin', 'bun', 'pony', 'bob'].includes(L.style)) return 'f';
  return (hash(`g:${seed || id || n}`) & 1) ? 'f' : 'm';
}

const norm = (s) => String(s ?? '').trim().toLowerCase();
function namedOf(sp) {
  for (const k of [sp.cast, sp.id, sp.name]) {
    const n = norm(k);
    if (!n) continue;
    if (NAMED[n]) return n;
    if (ALIAS[n]) return ALIAS[n];
    if (ALIAS[String(k).trim()]) return ALIAS[String(k).trim()];
    const tail = n.includes(':') ? n.slice(n.lastIndexOf(':') + 1) : '';   // 'lesson:emma'・'willow:emma'
    if (tail && NAMED[tail]) return tail;
  }
  return '';
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const cache = new Map();
// → { key, voice, style, gender, pitch, rate, playback, n } か null（speaker なし＝ナレーター）。
export function voiceOf(speaker) {
  if (!speaker) return null;
  const sp = typeof speaker === 'string' ? { id: speaker } : speaker;
  if (sp.voice && SERVER_VOICES.includes(sp.voice) && !sp.id && !sp.seed) return { key: sp.voice, voice: sp.voice, style: STYLES.includes(sp.style) ? sp.style : '', gender: '', pitch: 1, rate: 0.84, playback: 1, n: hash(sp.voice) };
  const id = String(sp.id || sp.key || sp.seed || sp.name || '');
  const ck = `${id}|${sp.seed || ''}|${sp.personality || ''}|${sp.gender || ''}|${sp.name || ''}|${sp.cast || ''}`;
  if (cache.has(ck)) return cache.get(ck);
  const named = namedOf(sp);
  const h = hash(named || id || ck);
  let voice; let style; let gender;
  if (named) ({ voice, style, gender } = NAMED[named]);
  else {
    // せいかくが ない ときは npc-lines.js の personalityOf と 同じ きめかた（たね → 8 つ）＝会話の 画面と 同じ 人は 同じ 声。
    style = POOLS[sp.personality] ? sp.personality : Object.keys(POOLS)[(hash(sp.seed ?? id) >>> 5) % 8];
    gender = genderOf(sp);
    const pool = POOLS[style][gender];
    voice = pool[(h >>> 4) % pool.length];
  }
  const [dp, dr] = TUNE[style] || [0, 0];
  const jitter = (((h >>> 9) % 13) - 6) / 100;          // −0.06 〜 +0.06
  const base = gender === 'f' ? 1.18 : gender === 'm' ? 0.9 : 1;
  const pitch = Math.round(clamp(base + dp + jitter, 0.8, 1.4) * 100) / 100;
  const rate = Math.round(clamp(0.84 + dr + jitter / 3, 0.74, 0.94) * 100) / 100;
  const playback = Math.round(clamp(1 + (rate - 0.84) * 0.5, 0.95, 1.05) * 100) / 100;   // サーバーの 声は 少しだけ（preservesPitch）
  const out = { key: named || id, voice, style, gender, pitch, rate, playback, n: h };
  cache.set(ck, out);
  if (cache.size > 400) cache.delete(cache.keys().next().value);
  return out;
}

// /api/tts に つける 文字（ナレーターは 何も つけない＝前と 同じ キャッシュ）。
export const voiceQuery = (v) => (v ? `&voice=${v.voice}${v.style ? `&style=${v.style}` : ''}` : '');

// 端末の 声から 1 つ（その 言語の 中で）。おもしろ声（Bubbles など）は 使わない。男女が 名前で わかれば あわせる。
const NOVELTY = /bad news|bahh|bells|boing|bubbles|cellos|deranged|good news|hysterical|jester|organ|superstar|trinoids|whisper|wobble|zarvox|albert|fred|junior|ralph|kathy|grandma|grandpa|eddy|flo|reed|rocko|sandy|shelley/i;
const FEMALE = /female|woman|samantha|karen|moira|tessa|victoria|fiona|kate|serena|aria|jenny|zira|susan|allison|ava|nicky|siri|martha|catherine|emma|libby|sonia|natasha|michelle|ana\b|joanna|salli|kimberly|ivy|kyoko|o-ren|nanami|ayumi|haruka|google us english|google uk english female/i;
const MALE = /male|daniel|alex\b|aaron|tom\b|guy|david|mark|james|george|ryan|eric|arthur|oliver|rishi|gordon|lee\b|matthew|justin|joey|brian|otoya|hattori|ichiro|keita|google uk english male/i;
export function deviceVoiceFrom(list, v) {
  const all = (list || []).filter((x) => x && !NOVELTY.test(x.name || ''));
  const pool0 = all.length ? all : (list || []);
  if (!pool0.length || !v) return null;
  const want = v.gender === 'f' ? FEMALE : v.gender === 'm' ? MALE : null;
  const matched = want ? pool0.filter((x) => want.test(x.name || '') && !(v.gender === 'm' && /female/i.test(x.name || ''))) : [];
  const pool = matched.length ? matched : pool0;
  return pool[(v.n >>> 3) % pool.length];
}
