// お店で 英語を つかって 買う（game/shop-order.js と ClassRoom の order:*）。
// 問題の つくりかた（3 つとも 正しい 英語・意味だけ ちがう・正解の 場所は ばらばら）、答えの 見かた（えらぶ・言う）、
// 英語で たのまないと 買えない こと、コインは 1 回だけ とられる こと。
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';

process.env.STORE_BACKEND = 'memory';
process.env.TEACHER_KEY = 'testkey12345';
process.env.REPORT_SECRET = 'test-report-secret-0123456789';
process.env.ANSWER_MIN_INTERVAL_MS = '0';
process.env.LOG_LEVEL = 'error';

const O = await import('../src/game/shop-order.js');
const { SHOPS, STALLS } = await import('../src/game/food.js');
const { WARDROBE } = await import('../src/game/wardrobe.js');
const { startServer } = await import('../src/index.js');
const { Client } = await import('colyseus.js');
const { matchMaker } = (await import('colyseus')).default;
const { buyInEnglish, askOrder } = await import('./shop-english.mjs');

// ---- 問題の つくりかた ----------------------------------------------------------------

const GRAMMAR = [
  /^(?:An?|Two|Three) [a-z ]+, please\.$/,
  /^Can I have (?:an?|two|three) [a-z ]+, please\?$/,
  /^I'd like (?:an?|two|three) [a-z ]+, please\.$/,
];

test('名前の 形：a / an・複数形・数えにくい のみもの・1 こだけの 品', () => {
  const noun = (id) => O.foodNoun(Object.values(SHOPS).flatMap((s) => s.items).find((i) => i.id === id));
  assert.equal(O.nounPhrase(noun('apple'), 1), 'an apple');
  assert.equal(O.nounPhrase(noun('apple'), 2), 'two apples');
  assert.equal(O.nounPhrase(noun('banana'), 3), 'three bananas');
  assert.equal(O.nounPhrase(noun('juice'), 1), 'an orange juice');
  assert.equal(O.nounPhrase(noun('juice'), 2), 'two orange juices');
  assert.equal(O.nounPhrase(noun('milk'), 1), 'a glass of milk');
  assert.equal(O.nounPhrase(noun('milk'), 3), 'three glasses of milk');
  assert.equal(O.nounPhrase(noun('cake'), 1), 'a cake');
  assert.equal(O.nounPhrase(O.oneNoun('cap-red', 'Red cap', 'あかい キャップ'), 1), 'the red cap');
  assert.equal(O.nounPhrase(O.oneNoun('bike-bmx', 'BMX Bike', ''), 1), 'the BMX bike', 'an all-capitals word keeps its capitals');
  assert.equal(O.sentence(noun('apple'), 2, O.TEMPLATES[0]).en, 'Two apples, please.');
  assert.equal(O.sentence(noun('milk'), 2, O.TEMPLATES[0]).ja, 'ぎゅうにゅうを 2はい ください。');
});

test('屋台の 問題：3 つとも 正しい 英語で 同じ 言いかた、1 つが 正解、のこりは ちがう 品か ちがう 数', () => {
  for (const shop of Object.values(SHOPS)) {
    const pool = shop.items.map(O.foodNoun);
    for (const target of pool) {
      for (const qty of [1, 2, 3]) {
        const ch = O.makeChallenge({ target, qty, pool });
        assert.equal(ch.choices.length, 3);
        assert.equal(new Set(ch.choices.map((c) => c.en)).size, 3, 'three different sentences');
        const tpl = GRAMMAR.find((re) => re.test(ch.choices[0].en));
        assert.ok(tpl, `grammatical: ${ch.choices[0].en}`);
        for (const c of ch.choices) assert.match(c.en, tpl, `same polite form: ${c.en}`);
        for (const c of ch.choices) assert.ok(c.ja && /ください|もらえますか|おねがいします/.test(c.ja), 'each has its Japanese meaning');
        const right = ch.choices[ch.correct];
        assert.equal(right.id, target.id); assert.equal(right.qty, qty);
        assert.equal(right.en, O.sentence(target, qty, O.TEMPLATES.find((t) => t.id === ch.template)).en);
        const wrong = ch.choices.filter((_, i) => i !== ch.correct);
        assert.ok(wrong.every((c) => c.id !== target.id || c.qty !== qty), 'a wrong choice differs in meaning');
        assert.ok(wrong.some((c) => c.id !== target.id && c.qty === qty), 'one names another item');
        assert.ok(wrong.some((c) => c.id === target.id && c.qty !== qty), 'one names another number');
      }
    }
  }
});

test('1 こだけの 品の 問題：ちがう 品が 2 つ', () => {
  const hats = WARDROBE.items.filter((x) => x.slot === 'hat').map((x) => O.oneNoun(x.id, x.en, x.ja));
  const ch = O.makeChallenge({ target: hats[0], pool: hats });
  assert.equal(new Set(ch.choices.map((c) => c.id)).size, 3);
  assert.equal(ch.choices[ch.correct].id, hats[0].id);
  assert.ok(ch.choices.every((c) => /\bthe [a-z]/i.test(c.en)), 'the red cap, the blue cap ...');
});

test('正解の 場所は ばらばら（3 つの どこにも 来る）', () => {
  const pool = SHOPS.fruit.items.map(O.foodNoun);
  const seen = [0, 0, 0];
  for (let i = 0; i < 300; i += 1) seen[O.makeChallenge({ target: pool[0], qty: 2, pool }).correct] += 1;
  assert.ok(seen.every((n) => n > 50), `spread: ${seen}`);
  // ページに 送る 形には 正解の 場所も 品の id も 入らない。
  const o = O.openOrder({ shop: 'food', stall: 'fruit', target: pool[0], qty: 2, pool, price: 6 });
  const pub = O.publicOrder(o);
  assert.equal(pub.correct, undefined);
  assert.ok(pub.choices.every((c) => Object.keys(c).sort().join() === 'en,ja'));
  assert.equal(pub.total, 12);
});

test('言った 文の 判定：ていねいな 言いかたなら どれでも、数と 品は 名ざしで', () => {
  const pool = SHOPS.fruit.items.map(O.foodNoun);
  const apple = pool[0];
  const ok = (heard, qty = 2, target = apple, others = pool) => O.judgeOrder({ heard, target, qty, others });
  for (const h of ['Two apples, please.', 'two apples please', 'Can I have two apples?', 'can I have two apples', "I'd like two apples, please", 'I would like two apples', 'I want two apples', '2 apples please', 'to apples please', 'May I have two apples please']) {
    assert.equal(ok(h).correct, true, h);
  }
  assert.deepEqual(ok('Three apples, please.'), { correct: false, why: 'number' });
  assert.deepEqual(ok('Can I have three apples, please?'), { correct: false, why: 'number' }, 'one word away, but the wrong number');
  assert.deepEqual(ok('Two bananas, please.'), { correct: false, why: 'item' });
  assert.deepEqual(ok('two apples'), { correct: false, why: 'polite' });
  assert.deepEqual(ok(''), { correct: false, why: 'empty' });
  assert.equal(ok('An apple, please.', 1).correct, true);
  assert.equal(ok('apple please', 1).correct, true, 'no article is still one');
  assert.equal(ok('a water melon please', 1, pool[2]).correct, true, 'two words heard for one');
  const sweets = SHOPS.sweets.items.map(O.foodNoun);
  assert.equal(ok('Can I have three cookies', 3, sweets[0], sweets).correct, true);
  assert.equal(ok('can I have a donut please', 1, sweets[2], sweets).correct, false, '"have" is not "cake"');
  assert.equal(ok('can I have a cake please', 1, sweets[2], sweets).correct, true);
  const drinks = SHOPS.drinks.items.map(O.foodNoun);
  assert.equal(ok('two glasses of milk please', 2, drinks[0], drinks).correct, true);
  assert.equal(ok('Can I have an orange juice?', 1, drinks[1], drinks).correct, true);
  const cap = O.oneNoun('cap-red', 'Red cap', ''); const cape = O.oneNoun('cape-red', 'Red cape', ''); const blue = O.oneNoun('cap-blue', 'Blue cap', '');
  assert.equal(ok('Can I have the red cap please', 1, cap, [cap, cape, blue]).correct, true);
  assert.equal(ok('the red cape please', 1, cap, [cap, cape, blue]).correct, false);
  assert.equal(ok('the blue cap please', 1, cap, [cap, cape, blue]).correct, false);
});

// ---- 部屋 -------------------------------------------------------------------------------

let server; let url;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const waitFor = async (fn, ms = 3000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { const v = fn(); if (v) return v; await sleep(20); } throw new Error('timeout'); };
const nextMessage = (room, type, ms = 3000) => new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error(`no ${type}`)), ms);
  const off = room.onMessage(type, (m) => { clearTimeout(timer); off(); resolve(m); });
});
const privOf = (room) => matchMaker.getRoomById(room.roomId).priv.get(room.sessionId);
before(async () => { server = await startServer({ port: 0 }); url = `ws://127.0.0.1:${server.server.address().port}`; });
after(async () => { await server.shutdown('test'); });

async function atStall(code, name, shop = 'fruit') {
  const room = await new Client(url).joinOrCreate('class', { classCode: code, name });
  room.onMessage('*', () => {});
  const welcome = await nextMessage(room, 'welcome');
  const st = STALLS.stalls.get(shop);
  room.send('move', { s: STALLS.island.id, x: st.wx, z: st.wz, r: 0, a: 'idle', t: 1 });
  await waitFor(() => { const p = room.state.players.get(room.sessionId); return p && Math.abs(p.x - st.wx) < 0.01 && p.space === STALLS.island.id; });
  return { room, welcome };
}

test('屋台：英語で たのまないと 買えない・まちがいは もう いちど（2 回目で 日本語）・正解で 1 回だけ コインが へる', async () => {
  const { room, welcome } = await atStall('order1', 'Mei');
  const priv = privOf(room);
  priv.wallet.coins = 100;
  const coins0 = 100;
  // 直接 買おうと しても だめ。
  room.send('food:buy', { shop: 'fruit', id: 'apple', qty: 2 });
  assert.equal((await nextMessage(room, 'food:error')).reason, 'english first');
  assert.equal(priv.wallet.coins, coins0);

  const ask = await askOrder(room, { shop: 'food', stall: 'fruit', id: 'apple', qty: 2 });
  assert.equal(ask.ask.en, 'What would you like?');
  assert.equal(ask.qty, 2); assert.equal(ask.total, 12); assert.equal(ask.name.en, 'apple');
  assert.equal(ask.choices.length, 3);
  const right = ask.choices.findIndex((c) => /two apples/i.test(c.en));
  const wrongs = [0, 1, 2].filter((i) => i !== right);
  assert.ok(right >= 0);

  // まちがい 1 回目：もう いちど。日本語は まだ 出さない。お金も 品も そのまま。
  room.send('order:answer', { token: ask.token, choice: wrongs[0] });
  let r = await nextMessage(room, 'order:retry');
  assert.equal(r.tries, 1); assert.equal(r.showJa, false);
  assert.equal(r.say.en, 'Hmm? Say it again, please.');
  // まちがい 2 回目：日本語の いみを 出す。
  room.send('order:answer', { token: ask.token, choice: wrongs[1] });
  r = await nextMessage(room, 'order:retry');
  assert.equal(r.tries, 2); assert.equal(r.showJa, true);
  assert.equal(priv.wallet.coins, coins0, 'no purchase until it is right');
  // ちがう 券では 答えられない。
  room.send('order:answer', { token: 'nope', choice: right });
  assert.equal((await nextMessage(room, 'order:error')).reason, 'no order');

  // 正解：お店の 人の へんじ と、いつもの food:bought（2 こ・12 コイン）。
  const boughtP = nextMessage(room, 'food:bought');
  const doneP = nextMessage(room, 'order:done');
  room.send('order:answer', { token: ask.token, choice: right });
  const bought = await boughtP; const done = await doneP;
  assert.equal(bought.qty, 2);
  assert.equal(bought.wallet.coins, coins0 - 12);
  assert.deepEqual(bought.bag.map((b) => [b.id, b.n]), [['apple', 4]], 'two to start with, two bought');
  assert.equal(done.reply.en, "Here you are! That's 12 coins.");
  assert.equal(done.said, ask.choices[right].en);

  // 券は 1 回きり：同じ 答えを もう いちど・直接の food:buy は どちらも 買えない。
  room.send('order:answer', { token: ask.token, choice: right });
  assert.equal((await nextMessage(room, 'order:error')).reason, 'no order');
  room.send('food:buy', { shop: 'fruit', id: 'apple', qty: 2 });
  assert.equal((await nextMessage(room, 'food:error')).reason, 'english first');
  await sleep(50);
  assert.equal(priv.wallet.coins, coins0 - 12, 'charged once');
  // 学習の きろく：えらんだ 3 回（よむ）。
  assert.equal(priv.skills.read.a, (welcome.skills?.read?.a || 0) + 3);
  assert.equal(priv.skills.read.c, (welcome.skills?.read?.c || 0) + 1);
  await room.leave();
});

test('屋台：🎤 で 言っても 買える（「two bananas please」・「can I have three cookies」）。数の ちがいは だめ', async () => {
  const { room } = await atStall('order2', 'Sora');
  const priv = privOf(room);
  priv.wallet.coins = 200;
  let ask = await askOrder(room, { shop: 'food', stall: 'fruit', id: 'banana', qty: 2 });
  room.send('order:answer', { token: ask.token, heard: 'three bananas please' });
  assert.equal((await nextMessage(room, 'order:retry')).why, 'number');
  room.send('order:answer', { token: ask.token, heard: 'two bananas' });
  const pol = await nextMessage(room, 'order:retry');
  assert.equal(pol.why, 'polite'); assert.match(pol.say.en, /please/);
  let p = nextMessage(room, 'food:bought');
  room.send('order:answer', { token: ask.token, heard: 'two bananas please' });
  assert.equal((await p).wallet.coins, 200 - 16);
  const speak0 = priv.skills.speak.a;
  assert.ok(speak0 >= 3, 'what was said counts as speaking');

  // ちがう 屋台の 品は その 屋台では たのめない（スイーツの 前へ）。
  ask = await askOrder(room, { shop: 'food', stall: 'fruit', id: 'cookie', qty: 1 }).catch((e) => e);
  assert.equal(ask.reason, 'not sold here');
  const st = STALLS.stalls.get('sweets');
  await assert.rejects(askOrder(room, { shop: 'food', stall: 'sweets', id: 'cookie', qty: 3 }), (e) => e.reason === 'too far');
  room.send('move', { s: STALLS.island.id, x: st.wx, z: st.wz, r: 0, a: 'idle', t: 2 });
  await waitFor(() => Math.abs(room.state.players.get(room.sessionId).x - st.wx) < 0.01);
  ask = await askOrder(room, { shop: 'food', stall: 'sweets', id: 'cookie', qty: 3 });
  p = nextMessage(room, 'food:bought');
  room.send('order:answer', { token: ask.token, heard: 'Can I have three cookies' });
  assert.equal((await p).wallet.coins, 200 - 16 - 15);
  await room.leave();
});

test('屋台：コインが たりない・かばんが いっぱい なら 問題を 出さない', async () => {
  const { room } = await atStall('order3', 'Ken');
  const priv = privOf(room);
  priv.wallet.coins = 10;
  await assert.rejects(askOrder(room, { shop: 'food', stall: 'fruit', id: 'apple', qty: 2 }), (e) => e.reason === 'not enough coins');
  priv.wallet.coins = 500;
  priv.food.bag.apple = 8;
  await assert.rejects(askOrder(room, { shop: 'food', stall: 'fruit', id: 'apple', qty: 2 }), (e) => e.reason === 'bag full');
  const { done } = await buyInEnglish(room, { shop: 'food', stall: 'fruit', id: 'apple', qty: 1 });
  assert.equal(done.reply.en, "Here you are! That's 6 coins.");
  assert.equal(priv.food.bag.apple, 9);
  await room.leave();
});

test('ふく・ぶき：英語で たのんで 買う。直接は 買えない', async () => {
  const room = await new Client(url).joinOrCreate('class', { classCode: 'order4', name: 'Aoi' });
  room.onMessage('*', () => {});
  await nextMessage(room, 'welcome');
  const priv = privOf(room);
  priv.wallet.coins = 1000;
  room.send('wear:buy', { id: 'cap-red' });
  assert.equal((await nextMessage(room, 'wear:error')).reason, 'english first');
  const ask = await askOrder(room, { shop: 'wear', id: 'cap-red' });
  assert.ok(ask.choices.some((c) => /the red cap/i.test(c.en)));
  const wp = nextMessage(room, 'wear:bought');
  room.send('order:answer', { token: ask.token, heard: "I'd like the red cap please" });
  assert.equal((await wp).wallet.coins, 1000 - WARDROBE.byId.get('cap-red').price);

  room.send('economy', { op: 'buy', id: 'w-iron-bow' });
  assert.equal((await nextMessage(room, 'wallet')).error, 'english first');
  const before = priv.wallet.coins;
  const paid = nextMessage(room, 'wallet');
  const { ask: wa } = await buyInEnglish(room, { shop: 'weapon', id: 'w-iron-bow' });
  assert.match(wa.name.en, /Iron Bow/);
  const m = await paid;
  assert.equal(m.ok, true);
  assert.ok(m.wallet.owned.includes('w-iron-bow'));
  assert.ok(m.wallet.coins < before);
  await room.leave();
});

// ---- 会話で れんしゅう した 文で 買う（パンや・設計書の 優先 3）--------------------------------------
test('パンや：Oliver と「I\'d like a croissant, please.」を 言えるまで クロワッサンは 買えない。言えたら その 言いかたで 買える', async () => {
  const { WILLOW_LESSONS } = await import('../../client/dist/lesson-data.js');
  const { BAKERY_DOOR, learnFromPhrase, blankFood } = await import('../src/game/food.js');
  // 文から おぼえる（lesson-data の 書きかえに 強い：名前が 出て くれば よい）。
  const f0 = blankFood();
  assert.deepEqual(learnFromPhrase(f0, 'I’d like a croissant, please.'), ['croissant']);
  assert.deepEqual(learnFromPhrase(f0, 'I’d like a croissant, please.'), [], 'once');
  assert.deepEqual(learnFromPhrase(blankFood(), 'I like apples.'), []);

  const room = await new Client(url).joinOrCreate('class', { classCode: 'order5', name: 'Yui' });
  room.onMessage('*', () => {});
  await nextMessage(room, 'welcome');
  const priv = privOf(room);
  priv.wallet.coins = 200;
  // パンやの 外：たのめない。中（in:bakery）：パンは たのめる・クロワッサンは まだ。
  await assert.rejects(askOrder(room, { shop: 'food', stall: 'bakery', id: 'bread', qty: 1 }), (e) => e.reason === 'too far');
  room.send('move', { s: BAKERY_DOOR.inside, x: 0, z: 0, r: 0, a: 'idle', t: 1 });
  await waitFor(() => room.state.players.get(room.sessionId).space === BAKERY_DOOR.inside);
  room.send('food:open', { shop: 'bakery' });
  const menu = await nextMessage(room, 'food:menu');
  assert.deepEqual(menu.items.map((i) => [i.id, !!i.locked]), [['croissant', true], ['bread', false], ['cake', false]]);
  await assert.rejects(askOrder(room, { shop: 'food', stall: 'bakery', id: 'croissant', qty: 1 }), (e) => e.reason === 'not learned');
  const bread = await askOrder(room, { shop: 'food', stall: 'bakery', id: 'bread', qty: 2 });
  assert.ok(bread.choices.some((c) => /two loaves of bread/i.test(c.en)));
  let p = nextMessage(room, 'food:bought');
  room.send('order:answer', { token: bread.token, heard: 'two loaves of bread please' });
  assert.equal((await p).qty, 2);

  // Oliver の 会話で クロワッサンの 文を 正しく えらぶ → food:learned。
  const li = WILLOW_LESSONS.findIndex((l) => l.steps.some((s) => /croissant/i.test(s.answer.en)));
  assert.ok(li >= 0, 'a lesson practises the croissant');
  const si = WILLOW_LESSONS[li].steps.findIndex((s) => /croissant/i.test(s.answer.en));
  room.send('lesson:ask', { lesson: String(li), step: si });
  const asked = await nextMessage(room, 'lesson:ask');
  const pick = asked.options.findIndex((o) => o.en === WILLOW_LESSONS[li].steps[si].answer.en);
  assert.ok(pick >= 0);
  const learned = nextMessage(room, 'food:learned');
  room.send('answer', { q: asked.q, c: pick });
  assert.deepEqual((await learned).ids, ['croissant']);
  assert.deepEqual(priv.food.learned, ['croissant']);

  // 買える。言いかたは 会話と 同じ「I'd like …, please.」。
  await sleep(200);
  const cr = await askOrder(room, { shop: 'food', stall: 'bakery', id: 'croissant', qty: 1 });
  assert.ok(cr.choices.every((c) => /^I'd like /.test(c.en)), 'the phrase from the lesson');
  assert.ok(cr.choices.some((c) => c.en === "I'd like a croissant, please."));
  p = nextMessage(room, 'food:bought');
  room.send('order:answer', { token: cr.token, heard: "I'd like a croissant, please." });
  const got = await p;
  assert.ok(got.bag.some((b) => b.id === 'croissant'));
  await room.leave();
});
