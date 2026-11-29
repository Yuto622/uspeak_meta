// お店の 前の 店員さん（game/clerk.js と ClassRoom の clerk:*）。
// クイズ 1 問 → 1 回目で 正解なら 2 わり びき ＋ おまけ（1 日 1 回）、まちがい・スキップは 定価。
// 来店の あいだは 品ごとの 英語の 注文が いらない。来店して いない 子は いままで どおり 注文が いる。
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';

process.env.STORE_BACKEND = 'memory';
process.env.TEACHER_KEY = 'testkey12345';
process.env.REPORT_SECRET = 'test-report-secret-0123456789';
process.env.ANSWER_MIN_INTERVAL_MS = '0';
process.env.LOG_LEVEL = 'error';

const C = await import('../src/game/clerk.js');
const { SHOPS, STALLS } = await import('../src/game/food.js');
const { startServer } = await import('../src/index.js');
const { Client } = await import('colyseus.js');

test('クイズ：3 つ ちがう 英語・正解は その お店の 品の 絵', () => {
  for (const spot of Object.keys(C.CLERKS)) {
    for (let i = 0; i < 30; i += 1) {
      const q = C.makeClerkQuiz(spot, SHOPS);
      assert.equal(q.options.length, 3, spot);
      assert.equal(new Set(q.options.map((o) => o.en)).size, 3, `${spot}: different answers`);
      assert.match(q.options[q.correct].en, /^(It's|They're) /);
      const own = C.clerkWords(spot, SHOPS).own;
      assert.ok(own.some((w) => w.icon === q.icon), `${spot}: picture from the shop`);
      assert.ok(!('correct' in C.publicClerkQuiz(q)), 'the page never sees the answer');
    }
  }
  assert.equal(C.discountOf(100, 0.2), 20);
  assert.equal(C.discountOf(6, 0.2), 1);
});

let server, url;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const waitFor = async (fn, ms = 3000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { const v = fn(); if (v) return v; await sleep(20); } throw new Error('timeout'); };
const once = (room, type, ms = 3000) => new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error(`no ${type}`)), ms);
  const off = room.onMessage(type, (m) => { clearTimeout(timer); off(); resolve(m); });
});
before(async () => { server = await startServer({ port: 0 }); url = `ws://127.0.0.1:${server.server.address().port}`; });
after(async () => { await server.shutdown('test'); });

async function atFruit(code, name) {
  const room = await new Client(url).joinOrCreate('class', { classCode: code, name });
  room.onMessage('*', () => {});
  await once(room, 'welcome').catch(() => {});
  const st = STALLS.stalls.get('fruit');
  room.send('move', { s: STALLS.island.id, x: st.wx, z: st.wz, r: 0, a: 'idle', t: 1 });
  await waitFor(() => { const p = room.state.players.get(room.sessionId); return p && Math.abs(p.x - st.wx) < 0.01 && p.space === STALLS.island.id; });
  return room;
}
const ICON_EN = Object.fromEntries(Object.values(SHOPS).flatMap((s) => s.items).map((it) => [it.icon, it.en]));
const rightIndex = (ask) => ask.options.findIndex((o) => o.en.toLowerCase().includes(ICON_EN[ask.icon].toLowerCase()));

async function buyApple(room) {
  const got = Promise.race([once(room, 'food:bought'), once(room, 'food:error').then((e) => ({ error: e.reason }))]);
  room.send('food:buy', { shop: 'fruit', id: 'apple', qty: 1 });
  return got;
}

test('来店して いない 子は 英語の 注文が いる（前の まま）', async () => {
  const room = await atFruit('clerk1', 'Ken');
  const r = await buyApple(room);
  assert.ok(r.error, 'english first');
  await room.leave();
});

test('1 回目で 正解：注文なしで 買えて 2 わり もどる・おまけは 1 日 1 回', async () => {
  const room = await atFruit('clerk2', 'Mio');
  const ask = once(room, 'clerk:ask'); room.send('clerk:start', { spot: 'shop_food0' });
  const q = await ask;
  assert.ok(q.options && !('correct' in q));
  const res = once(room, 'clerk:result'); room.send('clerk:answer', { spot: 'shop_food0', c: rightIndex(q) });
  const r = await res;
  assert.equal(r.correct, true); assert.equal(r.first, true); assert.equal(r.discount, 0.2);
  assert.equal(r.bonus?.food, 'apple', 'おまけ：屋台の いちばん 安い 品');
  const before = r.wallet.coins;
  const b = await buyApple(room);
  assert.ok(!b.error, `bought without the order: ${b.error}`);
  assert.equal(before - b.wallet.coins, 5, '6 コインの りんご → 1 コイン もどる');
  // 2 回目の 来店（同じ 日）：もう 来店中なので クイズなし
  const again = once(room, 'clerk:ask'); room.send('clerk:start', { spot: 'shop_food0' });
  assert.equal((await again).visiting, true);
  await room.leave();
});

test('まちがえてから 正解・スキップ：定価・おまけ なし', async () => {
  const room = await atFruit('clerk3', 'Sora');
  let ask = once(room, 'clerk:ask'); room.send('clerk:start', { spot: 'shop_food0' });
  const q = await ask;
  const wrong = [0, 1, 2].find((i) => i !== rightIndex(q));
  let res = once(room, 'clerk:result'); room.send('clerk:answer', { spot: 'shop_food0', c: wrong });
  assert.equal((await res).correct, false);
  res = once(room, 'clerk:result'); room.send('clerk:answer', { spot: 'shop_food0', c: rightIndex(q) });
  const r = await res;
  assert.equal(r.correct, true); assert.equal(r.first, false); assert.equal(r.discount, 0); assert.equal(r.bonus, null);
  assert.ok(!(await buyApple(room)).error);
  await room.leave();

  const room2 = await atFruit('clerk4', 'Rio');
  ask = once(room2, 'clerk:ask'); room2.send('clerk:start', { spot: 'shop_food0' }); await ask;
  res = once(room2, 'clerk:result'); room2.send('clerk:answer', { spot: 'shop_food0', skip: true });
  const s = await res;
  assert.equal(s.skipped, true); assert.equal(s.discount, 0);
  assert.ok(!(await buyApple(room2)).error, 'skip still lets you buy at full price');
  await room2.leave();
});

test('お店の 前に いないと はじまらない', async () => {
  const room = await atFruit('clerk5', 'Yu');
  const e = once(room, 'clerk:error'); room.send('clerk:start', { spot: 'weapons' });
  assert.equal((await e).reason, 'too far');
  await room.leave();
});
