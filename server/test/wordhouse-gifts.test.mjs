// 英単語ハウスの ごほうび（報酬の 設計書 v1.1 の 2 章）：正解した 単語が その 物に なる。
// 1 回で 正解だけ・1 単語 1 日 1 回・物は 1 日 ITEM_DAY_CAP こ・10 問 全問 1 回で 正解は テーマ家具（1 けん 1 日 1 回）。
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../../client/dist/formats-core.js';
import {
  kindOfWord, giftFor, grantWord, grantBonus, rarest, sanitizeLog, blankLog, jstDay, ITEM_DAY_CAP, THEME,
} from '../src/game/wordhouse-gifts.js';
import { ITEMS as FOOD_ITEMS } from '../src/game/food.js';
import { PROPS } from '../src/game/town.js';
import { WARDROBE } from '../src/game/wardrobe.js';

process.env.STORE_BACKEND = 'memory';
process.env.TEACHER_KEY = 'testkey12345';
process.env.REPORT_SECRET = 'test-report-secret-0123456789';
process.env.ANSWER_MIN_INTERVAL_MS = '0';
process.env.LOG_LEVEL = 'error';

const NOW = Date.UTC(2026, 10, 28, 3);

test('mapping: food → that food, furniture → that furniture (a colour), clothes → that item, everything else → a word card', () => {
  for (const [w, kind] of [['milk', 'food'], ['Apple', 'food'], ['bread', 'food'], ['bed', 'prop'], ['chair', 'prop'], ['computer', 'prop'], ['cap', 'wear'], ['bag', 'wear'], ['dog', 'card'], ['cow', 'card'], ['run', 'card'], ['happy', 'card']]) {
    assert.equal(kindOfWord(w), kind, w);
  }
  const rng = makeRng(1);
  const milk = giftFor('milk', 'ぎゅうにゅう', { rng });
  assert.equal(milk.kind, 'food'); assert.ok(FOOD_ITEMS.has(milk.id));
  const bed = giftFor('bed', 'ベッド', { rng });
  assert.equal(bed.kind, 'prop'); assert.ok(PROPS.has(bed.id) && bed.id.startsWith('bed-'), bed.id); assert.equal(bed.rare, true, 'a colour variant');
  const cap = giftFor('cap', 'ぼうし', { rng });
  assert.equal(cap.kind, 'wear'); assert.ok(WARDROBE.items.some((it) => it.id === cap.id && it.price <= 200));
  const dog = giftFor('dog', 'いぬ', { rng });
  assert.equal(dog.kind, 'card'); assert.equal(dog.pic, '🐕', 'a picture word card');
  // もって いる 色は もう こない。ぜんぶ あれば カード。
  const allBeds = [...PROPS.keys()].filter((id) => id.startsWith('bed-'));
  assert.equal(giftFor('bed', 'ベッド', { props: allBeds, rng }).kind, 'card');
  assert.equal(giftFor('milk', 'ぎゅうにゅう', { bag: { milk: 9 }, rng }).kind, 'card', 'a full bag gets a card');
  assert.equal(giftFor('', '', { rng }), null);
});

test('only a first-try right answer gets something, and each word once a day', () => {
  const log = blankLog(jstDay(NOW));
  assert.equal(grantWord(log, { word: 'milk', ja: 'ぎゅうにゅう', firstTry: false, now: NOW }), null, 'second try: nothing');
  const g = grantWord(log, { word: 'milk', ja: 'ぎゅうにゅう', firstTry: true, now: NOW });
  assert.equal(g.kind, 'food');
  assert.equal(grantWord(log, { word: 'Milk', ja: 'ぎゅうにゅう', firstTry: true, now: NOW }), null, 'the same word again today: nothing');
  assert.equal(grantWord(log, { word: 'went', ja: '', firstTry: true, now: NOW }), null, 'no card without a meaning');
  // つぎの 日は また もらえる
  assert.equal(grantWord(log, { word: 'milk', ja: 'ぎゅうにゅう', firstTry: true, now: NOW + 86400000 }).kind, 'food');
});

test(`at most ${ITEM_DAY_CAP} things a day; after that the words become cards`, () => {
  const log = blankLog(jstDay(NOW));
  const words = ['milk', 'apple', 'banana', 'cookie', 'donut', 'cake', 'bread', 'juice', 'watermelon', 'bed', 'chair', 'table', 'sofa', 'clock', 'lamp', 'piano'];
  const got = words.map((w) => grantWord(log, { word: w, ja: 'x', firstTry: true, now: NOW, rng: makeRng(2) }));
  assert.equal(got.filter((g) => g.kind !== 'card').length, ITEM_DAY_CAP);
  assert.ok(got.slice(ITEM_DAY_CAP).every((g) => g.kind === 'card'));
  // 保存して 読みなおしても 同じ（入りなおしで もどらない）
  const back = sanitizeLog(JSON.stringify(log), NOW);
  assert.equal(back.items, ITEM_DAY_CAP); assert.equal(grantWord(back, { word: 'milk', ja: 'x', firstTry: true, now: NOW }), null);
  assert.equal(sanitizeLog(JSON.stringify(log), NOW + 86400000).items, 0, 'a new day starts empty');
});

test('the all-first-try bonus is the house theme furniture, once a house a day', () => {
  const log = blankLog(jstDay(NOW));
  const b = grantBonus(log, 'hut_easy', { now: NOW, rng: makeRng(3) });
  assert.equal(b.kind, 'prop'); assert.ok(b.id.startsWith(`${THEME.hut_easy}-`), b.id); assert.equal(b.bonus, true);
  assert.equal(grantBonus(log, 'hut_easy', { now: NOW }), null, 'once a day');
  assert.ok(grantBonus(log, 'hut_hard', { now: NOW }).id.startsWith('pc-'));
  assert.equal(rarest([{ kind: 'card' }, { kind: 'food' }, b, { kind: 'prop', rare: true }]), b);
});

// ---- 部屋で ----
let server; let url;
const nextMessage = (room, type, ms = 3000) => new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error(`no ${type}`)), ms);
  const off = room.onMessage(type, (m) => { clearTimeout(timer); off(); resolve(m); });
});
before(async () => {
  const { startServer } = await import('../src/index.js');
  server = await startServer({ port: 0 }); url = `ws://127.0.0.1:${server.server.address().port}`;
});
after(async () => { await server?.shutdown('test'); });

test('room: a first-try answer in a word house puts the thing in the bag / room / wardrobe, logged; the done card lists them', async () => {
  const { Client } = await import('colyseus.js');
  const { BANK, splitPicture } = await import('../src/game/wordhouse.js');
  const room = await new Client(url).joinOrCreate('class', { classCode: 'whg1', name: 'Sora' });
  await nextMessage(room, 'welcome');
  const solve = (f) => {
    const b = BANK.Medium;
    if (f.kind === 'mc' && f.prompt) return b.choice.find((x) => splitPicture(x.q).text === f.prompt).a;
    if (f.kind === 'mc') return b.pool.find((q) => q.q === f.word).a;
    if (f.kind === 'match') return f.left.map((en) => b.pool.find((q) => q.q === en).a);
    if (f.kind === 'listen') return f.word;
    if (f.kind === 'type') return b.pool.find((q) => q.a === f.ja && q.q.length === f.length).q;
    if (f.kind === 'fill') return b.blanks.find((x) => { const [l, r] = x.q.split(/_{2,}/); return l.trim() === f.before && r.trim() === f.after; }).a;
    if (f.kind === 'order') return b.sentences.find((x) => x.ja === f.ja).en;
    throw new Error(f.kind);
  };
  room.send('wh:start', { house: 'hut_medium', level: 'Medium' });
  let ask = await nextMessage(room, 'wh:ask');
  // 1 問目は まちがえて から 正解 → なにも もらえない
  room.send('wh:answer', { qid: ask.qid, answer: 'nope' });
  const miss = await nextMessage(room, 'wh:result');
  room.send('wh:answer', { qid: ask.qid, answer: solve(miss.format) });
  const second = await nextMessage(room, 'wh:result');
  assert.equal(second.correct, true); assert.equal(second.gift, undefined, 'a second-try answer gets nothing');
  ask = second.next;
  const gifts = [];
  let done;
  while (!done) {
    room.send('wh:answer', { qid: ask.qid, answer: solve(ask.format) });
    const r = await nextMessage(room, 'wh:result');
    if (r.gift) gifts.push(r.gift);
    if (r.done) done = r.done; else ask = r.next;
  }
  assert.ok(gifts.length >= 1, 'first-try answers give things');
  assert.deepEqual(done.gifts.map((g) => g.id), gifts.map((g) => g.id), 'the summary lists everything');
  assert.equal(done.theme, undefined, 'no theme furniture after a miss');
  await new Promise((r) => setTimeout(r, 100));
  // coins の 表に 0 コインの 行（op=whgift・item=物の id）。
  const rows = (server.store.data?.coins || []).filter((x) => x[1] === 'whg1' && x[3] === 'whgift');
  assert.deepEqual(rows.map((x) => x[4]), gifts.map((g) => g.id), 'every gift is logged');
  // 持ち物に 入った
  const rec = await server.store.loadPlayer('whg1', 'Sora');
  for (const g of gifts) {
    if (g.kind === 'prop') assert.ok(JSON.parse(rec.props_json).includes(g.id));
    if (g.kind === 'wear') assert.ok(JSON.parse(rec.wardrobe_json).includes(g.id));
    if (g.kind === 'food') assert.ok(JSON.parse(rec.food_json).bag[g.id] >= 1);
  }
  assert.ok(JSON.parse(rec.whgift_json).words.length >= gifts.length);
  room.leave();
});
