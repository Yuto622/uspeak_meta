// さいきん 出した 問題の 記おく（game/recent.js）と、こたえる 前に 答えの 絵を 出さない こと。
// 「同じ問題がすぐまた出る：つりで確認しました」「英単語ハウスの絵文字が答えを教えてしまう（🥛、🛏）」（2026-11）。
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeRng, FORMATS, buildFor, buildOrder, buildFill, publicFormat } from '../../client/dist/formats-core.js';
import {
  blankRecent, takeRecent, noteResult, windowFor, recentForSave, sanitizeRecent, WRONG_GAP, MAX_WINDOW,
} from '../src/game/recent.js';
import { LEVELS, startSet, askPayload, answer as whAnswer } from '../src/game/wordhouse.js';
import { FW, prepare as prepareFw, askPayload as fwAsk } from '../src/game/fishworld.js';
import { PIERS as ALL_PIERS, preparePier, pierStock } from '../src/game/eiken-pier.js';
const PIERS = ALL_PIERS.filter((p) => pierStock(p.id).words + pierStock(p.id).eiken > 0);
import { createSession, BANK as QUIZ_BANK } from '../src/game/wordquiz.js';
import { createSet } from '../src/game/gym.js';
import { createKartSession, kartPayload } from '../src/game/kart.js';

process.env.STORE_BACKEND = 'memory';
process.env.TEACHER_KEY = 'testkey12345';
process.env.REPORT_SECRET = 'test-report-secret-0123456789';
process.env.ANSWER_MIN_INTERVAL_MS = '0';
process.env.LOG_LEVEL = 'error';

const PIC = /\p{Extended_Pictographic}/u;
const GYM = JSON.parse(readFileSync(new URL('../src/game/gym-words.json', import.meta.url), 'utf8')).words;
const EMOJI_OF = new Map(GYM.map((w) => [w.en.toLowerCase(), w.emoji]));
const HUT = JSON.parse(readFileSync(new URL('../src/game/hut-quiz.json', import.meta.url), 'utf8')).levels;
for (const q of Object.values(HUT).flat()) { const m = q.q.match(/^(\p{Extended_Pictographic}️?)/u); if (m && !EMOJI_OF.has(q.a.toLowerCase())) EMOJI_OF.set(q.a.toLowerCase(), m[1]); }

const range = (n) => Array.from({ length: n }, (_, i) => i);
// 1 回ずつ 出して、同じ ものが window の 中で もどらないか。
function noRepeat(seq, win, label) {
  for (let i = 0; i < seq.length; i += 1) {
    const back = seq.slice(Math.max(0, i - win), i);
    assert.ok(!back.includes(seq[i]), `${label}: "${seq[i]}" came back inside the window ${win} at ${i}`);
  }
}

test('window is min(30, 60% of the pool), and tiny pools still work', () => {
  assert.equal(windowFor(8), 4); assert.equal(windowFor(40), 24); assert.equal(windowFor(156), MAX_WINDOW); assert.equal(windowFor(1), 0);
  const mem = blankRecent();
  for (let i = 0; i < 5; i += 1) assert.equal(takeRecent(mem, 'one', ['x'], (x) => x), 'x', 'a pool of one always answers');
  assert.equal(takeRecent(mem, 'none', [], (x) => x), undefined);
});

test('50 asks from a pool of 45: nothing comes back inside the window', () => {
  for (const seed of [1, 2, 3, 4, 5]) {
    const mem = blankRecent(); const rng = makeRng(seed);
    const pool = range(45).map((i) => `w${i}`);
    const seq = range(50).map(() => takeRecent(mem, 'big', pool, (x) => x, { rng }));
    noRepeat(seq, windowFor(45), `seed ${seed}`);
    assert.equal(new Set(seq.slice(0, 45)).size, 45, 'every word once before any repeat');
  }
});

test('a small pool (8 words) cycles through all of them before repeating', () => {
  const mem = blankRecent(); const rng = makeRng(9);
  const pool = range(8).map((i) => `s${i}`);
  const seq = range(40).map(() => takeRecent(mem, 'small', pool, (x) => x, { rng }));
  for (let k = 0; k < 5; k += 1) assert.equal(new Set(seq.slice(k * 8, k * 8 + 8)).size >= (k === 0 ? 8 : 5), true, `block ${k}: ${seq.slice(k * 8, k * 8 + 8)}`);
  assert.equal(new Set(seq.slice(0, 8)).size, 8);
  noRepeat(seq, windowFor(8), 'small');
});

test('a wrong word comes back after 8 other questions — not straight away, and not never', () => {
  for (const size of [8, 20, 60]) {
    const mem = blankRecent(); const rng = makeRng(size);
    const pool = range(size).map((i) => `q${i}`);
    const first = takeRecent(mem, 'w', pool, (x) => x, { rng });
    noteResult(mem, 'w', first, false);
    const after = range(WRONG_GAP + 1).map(() => { const x = takeRecent(mem, 'w', pool, (y) => y, { rng }); if (x !== first) noteResult(mem, 'w', x, true); return x; });
    assert.ok(!after.slice(0, WRONG_GAP).includes(first), `size ${size}: back too soon ${after}`);
    assert.equal(after[WRONG_GAP], first, `size ${size}: the missed word is the 9th question (8 in between)`);
    noteResult(mem, 'w', first, true);
    const later = range(windowFor(size)).map(() => takeRecent(mem, 'w', pool, (y) => y, { rng }));
    assert.ok(!later.includes(first) || windowFor(size) < 2, 'once it is right it waits its turn like the rest');
  }
});

test('saved lightly and read back: the memory survives a save', () => {
  const mem = blankRecent(); const rng = makeRng(4);
  const pool = range(60).map((i) => `p${i}`);
  const seq = range(25).map(() => takeRecent(mem, 'fw:1', pool, (x) => x, { rng }));
  noteResult(mem, 'fw:1', seq[20], false);
  const json = JSON.stringify(recentForSave(mem));
  assert.ok(json.length < 800, `small: ${json.length}`);
  const back = sanitizeRecent(json);
  const more = range(25).map(() => takeRecent(back, 'fw:1', pool, (x) => x, { rng }));
  noRepeat([...seq, ...more].filter((x) => x !== seq[20]), windowFor(60) - 1, 'after reload');
  assert.ok(more.includes(seq[20]), 'the missed word still comes back');
  // ゴミは すてる
  assert.deepEqual(sanitizeRecent('{bad').s, {});
  assert.deepEqual(sanitizeRecent({ s: { 'x y': 'a', ok: '5|1|zz.2,BAD.1,q.99|' } }).s.ok.h, { zz: 3 });
  // 出どころが 多くても かるい まま
  for (let i = 0; i < 40; i += 1) takeRecent(mem, `s${i}`, pool, (x) => x);
  assert.ok(Object.keys(recentForSave(mem).s).length <= 16);
});

test('every quiz source uses it: fishworld, eiken piers, word houses, school huts, gym, kart', () => {
  const mem = blankRecent(); const rng = makeRng(5);
  for (const zone of ['1', '2', '3']) {
    const seq = range(50).map(() => prepareFw(zone, { recent: mem, rng }).word);
    noRepeat(seq, windowFor(FW.quiz[zone].length), `fishworld zone ${zone}`);
  }
  for (const p of PIERS) {
    const seq = range(50).map(() => { const q = preparePier(p.id, { recent: mem, rng }); return q.rk; });
    const n = Math.min(...['w', 'f'].map((k) => seq.filter((x) => x.startsWith(`${k}:`)).length || Infinity));
    assert.ok(n > 0);
    for (const k of ['w', 'f']) { const sub = seq.filter((x) => x.startsWith(`${k}:`)); if (sub.length) noRepeat(sub, 5, `${p.id} ${k}`); }
  }
  for (const [level, def] of Object.entries(LEVELS)) {
    const words = [];
    for (let s = 0; s < 5; s += 1) words.push(...startSet(def.house, level, { rng, recent: mem }).items.map((it) => it.rk));
    for (const pre of ['p:', 'c:', 's:', 'w:']) { const sub = words.filter((w) => w.startsWith(pre)); noRepeat(sub, Math.min(sub.length - 1, 6), `${level} ${pre}`); }
  }
  for (const d of Object.keys(QUIZ_BANK)) {
    const qs = range(5).flatMap(() => createSession(d, rng, mem).questions.map((q) => q.q));
    noRepeat(qs, 30, `hut ${d}`);
  }
  const gym = range(10).flatMap(() => createSet('listen', rng, mem).questions.map((q) => q.word.en));
  noRepeat(gym, 30, 'gym');
  const kart = range(4).flatMap(() => createKartSession(5, 12, rng, mem).questions.map((q) => q.en));
  noRepeat(kart, 24, 'kart');
});

// ---- こたえる 前の 絵 -------------------------------------------------------------------------
// 「絵 → ことば」（picture：🔊 を きいて 絵を えらぶ）だけは 絵が 問題の 中身。ほかの 形では
// こたえる 前の ページへの 送りものに 答えの 絵（その 英単語の 絵文字）が 入って いては いけない。
function assertNoAnswerPicture(payload, answerWord, label) {
  const json = JSON.stringify(payload);
  const emoji = EMOJI_OF.get(String(answerWord || '').toLowerCase());
  if (emoji) assert.ok(!json.includes(emoji.replace(/️/g, '')), `${label}: ${answerWord} ${emoji} is in ${json}`);
  assert.ok(!PIC.test(json), `${label}: a picture before answering: ${json}`);
}

test('word houses: before answering, no picture of the answer (picture→word is the only picture format)', () => {
  const rng = makeRng(77);
  let pictureSeen = 0; let sentences = 0;
  for (const [level, def] of Object.entries(LEVELS)) {
    for (let s = 0; s < 40; s += 1) {
      const set = startSet(def.house, level, { rng });
      for (let i = 0; i < set.items.length; i += 1) {
        set.i = i;
        const it = set.items[i];
        const ask = askPayload(set);
        if (it.kind === 'picture') {
          pictureSeen += 1;
          // 絵が こたえの 形：まちがいの 絵は 同じ なかまから（🐕 と 🍎 では 聞かなくても わかる）
          const group = (e) => GYM.find((w) => w.emoji === e)?.group;
          assert.ok(ask.format.choices.every((c) => group(c) === group(it.fmt.answer)), `${ask.format.choices}`);
          continue;
        }
        assertNoAnswerPicture(ask, it.en || it.word, `${level} ${it.kind}`);
        if (it.fmt.pic) {
          sentences += 1;
          // 2 回目（まちがえた あと）の 形にも 入れない。絵は 結果に だけ。
          const r = whAnswer(set, it.id, '___nope___', { rng });
          assert.equal(r.pic, it.fmt.pic, 'the picture comes with the result');
          assertNoAnswerPicture(r.format, it.en, `${level} retry`);
          set.items[i].attempt = 1;
        }
      }
    }
  }
  assert.ok(pictureSeen > 50 && sentences > 5, `${pictureSeen} ${sentences}`);
});

test('fishing worlds, piers and every formats-core format: no picture before answering', () => {
  const rng = makeRng(3);
  for (const zone of ['1', '2', '3']) for (let k = 0; k < 60; k += 1) { const q = prepareFw(zone, { rng }); assertNoAnswerPicture(fwAsk(q), q.word, `fw ${zone} ${q.kind}`); }
  for (const p of PIERS) for (let k = 0; k < 20; k += 1) { const q = preparePier(p.id, { rng }); assertNoAnswerPicture({ format: publicFormat(q.fmt) }, q.word, p.id); }
  // 絵の ある ことば（ジムの 110 語）で 7 形式 ぜんぶ 作って みる。
  const pool = GYM.map((w) => ({ q: w.en, a: w.ja, o: [w.ja, ...GYM.filter((x) => x.ja !== w.ja).slice(0, 3).map((x) => x.ja)] }));
  for (const kind of FORMATS.filter((f) => f !== 'picture')) {
    for (const q of pool.slice(0, 30)) {
      const fmt = kind === 'order' ? buildOrder(`I like ${q.q} very much`, q.a, rng) : kind === 'fill' ? buildFill(`I like ${q.q} .`, q.q, q.a, ['cat', 'dog', 'pen'], rng) : buildFor(kind, q, pool, rng);
      assertNoAnswerPicture(publicFormat(fmt), q.q, kind);
      assertNoAnswerPicture(publicFormat(fmt, { attempt: 2 }), q.q, `${kind} 2nd`);
    }
  }
});

test('kart: the picture is the question (picture→word), so the choices are words only', () => {
  const s = kartPayload(createKartSession(5, 15, makeRng(2)));
  for (const q of s.questions) {
    assert.ok(PIC.test(q.emoji) || q.emoji === '', 'the picture is the prompt');
    assert.ok(q.choices.every((c) => !PIC.test(c)), `choices ${q.choices}`);
  }
});

// ---- 部屋で：つりの 50 投げ・入りなおし -------------------------------------------------------
let server; let url;
const nextMessage = (room, type, ms = 3000) => new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error(`no ${type}`)), ms);
  const off = room.onMessage(type, (m) => { clearTimeout(timer); off(); resolve(m); });
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
before(async () => {
  const { startServer } = await import('../src/index.js');
  server = await startServer({ port: 0 }); url = `ws://127.0.0.1:${server.server.address().port}`;
});
after(async () => { await server?.shutdown('test'); });

test('room: the fishing pier never repeats a word inside the window, and rejoining keeps the memory', async () => {
  const { Client } = await import('colyseus.js');
  const join = async (name) => { const room = await new Client(url).joinOrCreate('class', { classCode: 'rc1', name }); await nextMessage(room, 'welcome'); return room; };
  const cast = async (room) => { room.send('fw:cast', { spot: 'main' }); const a = await nextMessage(room, 'fw:ask'); room.send('fw:cancel', {}); return a; };
  const word = (a) => a.format.word || a.format.say || a.format.left?.join('+') || JSON.stringify(a.format.choices);
  const win = windowFor(FW.quiz['1'].length);
  let room = await join('Riku');
  const seen = [];
  for (let i = 0; i < 25; i += 1) seen.push(word(await cast(room)));
  await room.leave(true);
  await sleep(200);
  room = await join('Riku');
  for (let i = 0; i < 25; i += 1) seen.push(word(await cast(room)));
  // 形式に よっては 英単語が 見えない（spell・type は 日本語だけ）。見える ものどうしで くらべる。
  const visible = seen.map((w, i) => ({ w, i })).filter((x) => /^[A-Za-z]/.test(x.w));
  for (let a = 0; a < visible.length; a += 1) for (let b = a + 1; b < visible.length; b += 1) {
    if (visible[a].w === visible[b].w) assert.ok(visible[b].i - visible[a].i > win, `"${visible[a].w}" at ${visible[a].i} and ${visible[b].i}`);
  }
  const rec = await server.store.loadPlayer?.('rc1', 'Riku');
  assert.ok(rec, 'the record is there'); assert.match(String(rec.recent_json || ''), /fw:1/, 'saved in the record');
  room.leave();
});

test('room: U-Speak island fishing keeps the rarity odds but does not repeat the same fish', async () => {
  const { Client } = await import('colyseus.js');
  const room = await new Client(url).joinOrCreate('class', { classCode: 'rc2', name: 'Mei' });
  await nextMessage(room, 'welcome');
  const ids = [];
  for (let i = 0; i < 30; i += 1) {
    const got = nextMessage(room, 'fish:cast');
    room.send('fish:cast', { zone: 'pond', grade: 'all' });
    ids.push((await got).fish);
    await sleep(Number(process.env.FISH_GAP_TEST || 0));
  }
  // pond の コモンは 16 ひき：さいきんの 8 回には 同じ 魚が もどらない。
  for (let i = 0; i < ids.length; i += 1) assert.ok(!ids.slice(Math.max(0, i - 8), i).includes(ids[i]), `${ids[i]} at ${i}: ${ids}`);
  room.leave();
});
