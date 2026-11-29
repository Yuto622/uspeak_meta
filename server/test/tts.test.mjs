// 自然な 声（/api/tts）：鍵が なければ 503・同じ 文は 1 回だけ 作って のこす・長すぎる 文・1 日の 上限。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs/promises';

process.env.STORE_BACKEND = 'memory';
process.env.LOG_LEVEL = 'error';
const { createTts, MAX_CHARS, VOICES, PERSONA, ttsKey } = await import('../src/tts/service.js');
const quiet = { warn() {} };

test('鍵も 作る 口も なければ 503（ブラウザは 端末の 声に もどる）', async () => {
  const tts = createTts({ dir: '', apiKey: '', log: quiet });
  assert.equal(tts.enabled, false);
  assert.equal((await tts.get('Hello', 'en')).status, 503);
});

test('同じ 文は 1 回だけ 作り、DATA_DIR/tts に のこして 次から ファイルを 返す', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'tts-'));
  const calls = [];
  const generate = async (text, o) => { calls.push([text, o.lang, o.instructions]); return Buffer.from(`mp3:${text}`); };
  const tts = createTts({ dir, generate, log: quiet });
  const [a, b] = await Promise.all([tts.get('  Hello,   friend! ', 'en'), tts.get('Hello, friend!', 'en')]);
  assert.equal(a.status, 200); assert.equal(String(a.audio), 'mp3:Hello, friend!');
  assert.equal(b.status, 200);
  assert.equal(calls.length, 1, '同時に たのまれても 1 回');
  assert.match(calls[0][2], /slowly/);
  const again = createTts({ dir, generate, log: quiet });
  const c = await again.get('Hello, friend!', 'en');
  assert.equal(c.cached, true); assert.equal(calls.length, 1);
  // 日本語は 日本語の 読み方で（lang を 書かなくても 文字で きめる）
  await tts.get('すきな 色は？');
  assert.equal(calls[1][1], 'ja');
  assert.equal((await fs.readdir(dir)).filter((f) => f.endsWith('.mp3')).length, 2);
});

test('からの 文・長すぎる 文は ことわる。1 日に 新しく 作るのは 上限まで', async () => {
  let n = 0;
  const tts = createTts({ dir: '', dailyNew: 2, generate: async () => { n += 1; return Buffer.from('x'); }, log: quiet });
  assert.equal((await tts.get('', 'en')).status, 400);
  assert.equal((await tts.get('a'.repeat(MAX_CHARS + 1), 'en')).status, 413);
  assert.equal((await tts.get('one', 'en')).status, 200);
  assert.equal((await tts.get('two', 'en')).status, 200);
  assert.equal((await tts.get('three', 'en')).status, 503);
  assert.equal(n, 2);
});

test('声（一覧の ものだけ）と ナレーションの 話しかたを えらべる。いつもの 声とは べつに のこす', async () => {
  const calls = [];
  const tts = createTts({ dir: '', generate: async (text, o) => { calls.push([o.voice, o.instructions]); return Buffer.from('x'); }, log: quiet });
  await tts.get('こんにちは', 'ja');
  await tts.get('こんにちは', 'ja', { voice: 'onyx', style: 'narr' });
  await tts.get('こんにちは', 'ja', { voice: 'evil; rm', style: 'x' });
  assert.equal(calls[0][0], 'coral'); assert.match(calls[0][1], /小学生/);
  assert.equal(calls[1][0], 'onyx'); assert.match(calls[1][1], /ナレーター/);
  assert.equal(calls.length, 3);
  assert.equal(calls[2][0], 'coral', '一覧に ない 声は いつもの 声');
});

test('キャラクターの 声：ゲームの &voice= は 一覧だけ・&style=<せいかく> は 英語に 話しかたを 足す・どちらも キャッシュの かぎを かえる', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'tts-voice-'));
  const calls = [];
  const tts = createTts({ dir, generate: async (text, o) => { calls.push([o.voice, o.instructions]); return Buffer.from(`${o.voice}:${text}`); }, log: quiet });
  const plain = await tts.get('Hello!', 'en');
  const nova = await tts.get('Hello!', 'en', { voice: 'nova', style: 'cheerful' });
  const onyx = await tts.get('Hello!', 'en', { voice: 'onyx', style: 'earnest' });
  assert.deepEqual([String(plain.audio), String(nova.audio), String(onyx.audio)], ['coral:Hello!', 'nova:Hello!', 'onyx:Hello!']);
  assert.equal(calls.length, 3, 'ちがう 声は べつに 作る');
  assert.match(calls[1][1], /slowly/, 'こどもむけの ゆっくりは そのまま'); assert.match(calls[1][1], new RegExp(PERSONA.cheerful.slice(0, 20)));
  assert.doesNotMatch(calls[0][1], /villager/, 'ナレーターには 話しかたを 足さない');
  // 同じ 声・同じ 話しかたは 2 回目から ファイル
  assert.equal((await tts.get('Hello!', 'en', { voice: 'nova', style: 'cheerful' })).cached, true);
  assert.equal(calls.length, 3);
  // 一覧に ない 声・話しかたは いつもの 声（＝ナレーターの キャッシュ）
  const bad = await tts.get('Hello!', 'en', { voice: 'NOVA', style: 'evil' });
  assert.equal(String(bad.audio), 'coral:Hello!'); assert.equal(bad.cached, true);
  const bad2 = await tts.get('Hello!', 'en', { voice: '../../etc/passwd', style: '__proto__' });
  assert.equal(String(bad2.audio), 'coral:Hello!'); assert.equal(calls.length, 3);
  // かぎ：声と 話しかたで かわる（ナレーターの かぎは 前と 同じ 形）
  const k = (voice, lang) => ttsKey({ model: 'gpt-4o-mini-tts', voice, lang, text: 'Hello!' });
  assert.notEqual(k('nova', 'en'), k('coral', 'en'));
  assert.notEqual(k('nova', 'en:cheerful'), k('nova', 'en'));
  const files = (await fs.readdir(dir)).filter((f) => f.endsWith('.mp3')).sort();
  assert.deepEqual(files, [k('coral', 'en'), k('nova', 'en:cheerful'), k('onyx', 'en:earnest')].map((x) => `${x}.mp3`).sort());
  // 日本語には 話しかたを 足さない（声だけ）
  await tts.get('こんにちは', 'ja', { voice: 'nova', style: 'cheerful' });
  assert.equal(calls[3][0], 'nova'); assert.doesNotMatch(calls[3][1], /villager/);
  // ページの 一覧（client/dist/voices.js）は サーバーの 一覧の 中だけ
  const { SERVER_VOICES, STYLES, POOLS, NAMED } = await import('../../client/dist/voices.js');
  assert.deepEqual(SERVER_VOICES, VOICES);
  for (const st of STYLES) assert.ok(PERSONA[st], `style ${st} is known to the server`);
  for (const v of [...Object.values(POOLS).flatMap((p) => [...p.f, ...p.m]), ...Object.values(NAMED).map((n) => n.voice)]) assert.ok(VOICES.includes(v), v);
});

test('ゲームの /api/tts も &voice= と &style= を うけとる（ちがう 音・一覧の 外は いつもの 声）', async () => {
  const { startServer } = await import('../src/index.js');
  const server = await startServer({ port: 0, ttsGenerate: async (t, o) => Buffer.from(`${o.voice}|${/villager/.test(o.instructions) ? 'persona' : 'plain'}:${t}`) });
  try {
    const base = `http://127.0.0.1:${server.server.address().port}`;
    const get = async (q) => (await fetch(`${base}/api/tts?lang=en${q}&t=Hi`)).text();
    assert.equal(await get(''), 'coral|plain:Hi');
    assert.equal(await get('&voice=nova&style=cheerful'), 'nova|persona:Hi');
    assert.equal(await get('&voice=sage'), 'sage|plain:Hi');
    assert.equal(await get('&voice=robot&style=hack'), 'coral|plain:Hi');
  } finally { await server.shutdown('test'); }
});

test('作るのに しっぱいしたら 502（のこさない）', async () => {
  const tts = createTts({ dir: '', generate: async () => { throw new Error('down'); }, log: quiet });
  assert.equal((await tts.get('Hi', 'en')).status, 502);
});

test('サーバーの 口 GET /api/tts は mp3 を 返す', async () => {
  const { startServer } = await import('../src/index.js');
  const server = await startServer({ port: 0, ttsGenerate: async (t) => Buffer.from(`mp3:${t}`) });
  try {
    const base = `http://127.0.0.1:${server.server.address().port}`;
    const res = await fetch(`${base}/api/tts?lang=en&t=${encodeURIComponent('Good morning!')}`);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('content-type'), 'audio/mpeg');
    assert.match(res.headers.get('cache-control'), /immutable/);
    assert.equal(await res.text(), 'mp3:Good morning!');
    assert.equal((await fetch(`${base}/api/tts?t=`)).status, 400);
  } finally { await server.shutdown('test'); }
});
