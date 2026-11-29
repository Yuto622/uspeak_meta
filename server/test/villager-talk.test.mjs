// 住民との まいにちの 会話（住民の 設計書 1.3・1.4 の 1 と 4）：へんじで ❤・英語の 好み・たんじょうび・ハートイベント・おぼえて いる・おまつり。
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';

process.env.STORE_BACKEND = 'memory';
process.env.LOG_LEVEL = 'error';
process.env.ANSWER_MIN_INTERVAL_MS = '0';
process.env.CALLS_NEED_TEACHER = 'off';

const V = await import('../src/game/villager-talk.js');
const { DAY_MS } = await import('../src/game/farm.js');
const { favouriteOf, POINTS_PER_HEART } = await import('../src/game/food.js');
const { startServer } = await import('../src/index.js');
const { Client } = await import('colyseus.js');

const NOON = Date.UTC(2026, 10, 30, 3);   // 日本の 12 じ
const KEY = 'main:riko';
const rightOf = (o) => o.opts.findIndex((x) => x.ok);
const wrongOf = (o) => o.opts.findIndex((x) => !x.ok);
// ほかの きまりが 先に 出ない（たんじょうび でない）時刻
function plainNow(key, from = NOON) { let t = from; while (V.isBirthday(key, t)) t += DAY_MS; return t; }

test('まいにち：正しい へんじで ❤ の 点 +1（1 日 1 回）。まちがい・話すだけ では ふえない', () => {
  const st = V.blankVillagers(); const fr = {};
  const now = plainNow(KEY);
  let o = V.askTalk(st, fr, KEY, 'Aoi', now);
  assert.equal(fr[KEY], undefined, 'asking alone gives nothing');
  let v = V.judgeTalk(o.turn, o.line, o.opts, 'Aoi', { c: wrongOf(o) });
  assert.equal(v.correct, false);
  assert.equal(V.settleTalk(st, fr, o.turn, o.line, v, now).gained, 0);
  v = V.judgeTalk(o.turn, o.line, o.opts, 'Aoi', { c: rightOf(o) });
  const got = V.settleTalk(st, fr, o.turn, o.line, v, now);
  assert.equal(got.gained, 1); assert.equal(fr[KEY].p, 1);
  // 同じ 日に もう 1 回：へんじは できるが ふえない
  o = V.askTalk(st, fr, KEY, 'Aoi', now + 60e3);
  assert.equal(o.ask.rewarded, true);
  v = V.judgeTalk(o.turn, o.line, o.opts, 'Aoi', { c: rightOf(o) });
  assert.equal(V.settleTalk(st, fr, o.turn, o.line, v, now + 60e3).gained, 0);
  // つぎの 日は また +1
  const tomorrow = plainNow(KEY, now + 24 * 3600e3);
  o = V.askTalk(st, fr, KEY, 'Aoi', tomorrow);
  v = V.judgeTalk(o.turn, o.line, o.opts, 'Aoi', { c: rightOf(o) });
  assert.equal(V.settleTalk(st, fr, o.turn, o.line, v, tomorrow).gained, 1);
  assert.throws(() => V.askTalk(st, fr, 'bad key', 'Aoi'), V.VillagerTalkError);
});

test('同じ 会話を くりかえさない（まわる）。U-Speak島の Emma たちも 同じ しくみ', () => {
  const st = V.blankVillagers(); const fr = {};
  const seen = [];
  let t = plainNow('willow:emma');
  for (let d = 0; d < 6; d += 1) {
    t = plainNow('willow:emma', t + 24 * 3600e3);
    const o = V.askTalk(st, fr, 'willow:emma', 'Aoi', t);
    seen.push(o.ask.say);
    const v = V.judgeTalk(o.turn, o.line, o.opts, 'Aoi', { c: rightOf(o) });
    V.settleTalk(st, fr, o.turn, o.line, v, t);
  }
  for (let i = 1; i < seen.length; i += 1) assert.notEqual(seen[i], seen[i - 1], 'two days in a row say different things');
  assert.ok(new Set(seen).size >= 4);
  assert.ok(fr['willow:emma'].p >= 5);
});

test('マイク：言いかえは 通る、まちがいの 文に 近ければ ×', () => {
  const st = V.blankVillagers(); const fr = {};
  const line = V.DAILY_BY_ID.get('hungry');
  const turn = { key: KEY, kind: 'daily', id: 'hungry' };
  const opts = [{ ...line.answer, ok: true }, ...line.wrong.map((w) => ({ ...w, ok: false }))];
  assert.equal(V.judgeTalk(turn, line, opts, 'Aoi', { said: "let's have lunch" }).correct, true);
  assert.equal(V.judgeTalk(turn, line, opts, 'Aoi', { said: "let's eat lunch" }).correct, true);
  assert.equal(V.judgeTalk(turn, line, opts, 'Aoi', { said: "let's eat breakfast" }).correct, false);
  const swim = V.DAILY_BY_ID.get('swim');
  const sopts = [{ ...swim.answer, ok: true }, ...swim.wrong.map((w) => ({ ...w, ok: false }))];
  assert.equal(V.judgeTalk(turn, swim, sopts, 'Aoi', { said: "no I can't" }).correct, true, 'an honest no is a right reply too');
  assert.equal(V.judgeTalk(turn, swim, sopts, 'Aoi', { said: 'yes I do' }).correct, false);
  assert.ok(st && fr);
});

test('おぼえて いる：「すきな 色は？」の こたえを おぼえて、あとで "You like blue, right?"', () => {
  const st = V.blankVillagers(); const fr = {};
  const line = V.DAILY_BY_ID.get('colour');
  const opts = [{ ...line.memory.valid[0], ok: true }, { ...line.memory.valid[1], ok: true }, { ...line.wrong[0], ok: false }];
  const turn = { key: KEY, kind: 'daily', id: 'colour' };
  let v = V.judgeTalk(turn, line, opts, 'Aoi', { c: 0 });
  assert.equal(v.correct, true); assert.equal(v.value, 'blue');
  V.settleTalk(st, fr, turn, line, v, NOON);
  assert.equal(st.mem.colour, 'blue');
  // マイクで 出て いない 色も
  v = V.judgeTalk(turn, line, opts, 'Aoi', { said: 'I like purple' });
  assert.equal(v.correct, true); assert.equal(v.value, 'purple');
  assert.equal(V.judgeTalk(turn, line, opts, 'Aoi', { c: 2 }).correct, false);
  // あとで おぼえた ことを 言う（何日か まわせば 出る）
  let said = '';
  let t = NOON;
  for (let d = 0; d < 9 && !said; d += 1) {
    t = plainNow(KEY, t + 24 * 3600e3);
    const o = V.askTalk(st, fr, KEY, 'Aoi', t);
    if (/You like blue, right/.test(o.ask.say)) said = o.ask.say;
    const w = V.judgeTalk(o.turn, o.line, o.opts, 'Aoi', { c: rightOf(o) });
    V.settleTalk(st, fr, o.turn, o.line, w, t);
  }
  assert.match(said, /You like blue, right, Aoi\?/);
  assert.deepEqual(V.sanitizeVillagers({ mem: { colour: '<b>' } }).mem, {}, 'only plain words are remembered');
});

test('すきな ものは 英語の ヒントで、反応も 英語。にがては へり、たんじょうびに おめでとう＋プレゼントは 5 ばい', () => {
  const st = V.blankVillagers(); const fr = {};
  const fav = favouriteOf(KEY); const bad = V.dislikeOf(KEY);
  assert.notEqual(fav, bad);
  const o = V.askTalk(st, fr, KEY, 'Aoi', plainNow(KEY));
  assert.deepEqual(o.ask.lines[0], V.FOOD_WORDS[fav].hint, 'the villager hints at the favourite in English');
  assert.match(V.reactionFor(KEY, fav).en, /^Oh, .+! I love .+\. Thank you!$/);
  assert.match(V.reactionFor(KEY, bad).en, /I don’t like/);
  // にがて：food.give が +1 した あと、ここで −1 に
  fr[KEY] = { p: 4, d: 'x', n: 1 };
  const adj = V.adjustGift(st, fr, KEY, bad, { gained: 1 }, plainNow(KEY));
  assert.equal(adj.reaction.kind, 'dislike'); assert.equal(fr[KEY].p, 2);
  // たんじょうび
  let bday = NOON; while (!V.isBirthday(KEY, bday)) bday += DAY_MS / 2;
  const b = V.askTalk(st, fr, KEY, 'Aoi', bday);
  assert.equal(b.ask.kind, 'birthday');
  assert.ok(b.opts.find((x) => x.ok).en === 'Happy birthday!');
  // おめでとうを 言う 前の プレゼントは ふつう
  fr[KEY] = { p: 4, d: 'x', n: 1 };
  V.adjustGift(st, fr, KEY, 'cookie' === bad ? 'milk' : 'cookie', { gained: 1 }, bday);
  assert.equal(fr[KEY].p, 4, 'not said yet: the gift counts once');
  const v = V.judgeTalk(b.turn, b.line, b.opts, 'Aoi', { said: 'happy birthday' });
  assert.equal(v.correct, true);
  V.settleTalk(st, fr, b.turn, b.line, v, bday);
  fr[KEY] = { p: 4, d: 'x', n: 1 };
  const nice = fav === bad ? 'milk' : fav;
  const five = V.adjustGift(st, fr, KEY, nice, { gained: 2 }, bday);
  assert.equal(five.birthday, true);
  assert.equal(five.gained, 2 * V.BIRTHDAY_TIMES); assert.equal(fr[KEY].p, 2 + 10);
  // 2 回目の おめでとうは 出ない（同じ 世界の 日）
  assert.notEqual(V.askTalk(st, fr, KEY, 'Aoi', bday + 1000).ask.kind, 'birthday');
});

test('はじめの りんご（STARTER_FOOD）は だれの にがてでも ない＝さいしょの プレゼントで ❤ が へらない', async () => {
  const { STARTER_FOOD, blankFood, give } = await import('../src/game/food.js');
  assert.ok(blankFood().bag[STARTER_FOOD] >= 1);
  const keys = [...Array.from({ length: 300 }, (_, i) => `main:v${i}`), 'main:fish_buy', 'main:plaza_mika', 'willow:emma', 'farm:mia'];
  for (const key of keys) assert.notEqual(V.dislikeOf(key), STARTER_FOOD, key);
  // 2 こ あげると 2 点（❤ の 2/3）。adjustGift を とおっても へらない
  const f = blankFood(); const st = V.blankVillagers();
  let t = plainNow('main:fish_buy');
  for (let i = 0; i < 2; i += 1) {
    const out = give(f, 'main', 'fish_buy', STARTER_FOOD, t);
    const adj = V.adjustGift(st, f.friends, out.key, STARTER_FOOD, out, t);
    assert.ok((adj.gained ?? out.gained) > 0, 'every gift moves the meter');
    t += 2000;
  }
  assert.ok(f.friends['main:fish_buy'].p >= 2);
});

test('ハートイベント：❤ 2・4・6・8 で 1 回だけの おはなし（4 行）と さいごに えらぶ', () => {
  const st = V.blankVillagers(); const fr = { [KEY]: { p: 2 * POINTS_PER_HEART, d: 'x', n: 0 } };
  const t = plainNow(KEY);
  let o = V.askTalk(st, fr, KEY, 'Aoi', t);
  assert.equal(o.ask.kind, 'event'); assert.equal(o.ask.lines.length, 4);
  assert.ok(o.ask.lines[0].en.includes('Aoi'));
  const w = V.judgeTalk(o.turn, o.line, o.opts, 'Aoi', { c: wrongOf(o) });
  V.settleTalk(st, fr, o.turn, o.line, w, t);
  o = V.askTalk(st, fr, KEY, 'Aoi', t + 1000);
  assert.equal(o.ask.kind, 'event', 'until answered, the story waits');
  const r = V.judgeTalk(o.turn, o.line, o.opts, 'Aoi', { c: rightOf(o) });
  assert.equal(V.settleTalk(st, fr, o.turn, o.line, r, t).event, 2);
  assert.equal(V.askTalk(st, fr, KEY, 'Aoi', t + 2000).ask.kind, 'daily', 'shown once');
  fr[KEY].p = 8 * POINTS_PER_HEART;
  const o4 = V.askTalk(st, fr, KEY, 'Aoi', t + 3000);
  assert.equal(o4.turn.eventAt, 4, 'the next unseen one');
  assert.match(o4.ask.say, /How old is my little brother/);
});

test('おまつり：ひろばの ステージの 季節の しらせ', () => {
  const f = V.festivalOf(NOON);
  assert.ok(['spring', 'summer', 'autumn', 'winter'].includes(f.season));
  assert.match(f.en, /Festival on the plaza stage/);
  assert.ok(f.ja);
});

// ---- 部屋 ----
let server; let url;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const next = (room, type, ms = 4000) => new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error(`no ${type}`)), ms);
  const off = room.onMessage(type, (m) => { clearTimeout(timer); off(); resolve(m); });
});
const join = async (name) => {
  const room = await new Client(url).joinOrCreate('class', { classCode: 'vtalk-1', name });
  room.onMessage('*', () => {});
  await next(room, 'welcome');
  return room;
};
before(async () => { server = await startServer({ port: 0 }); url = `ws://127.0.0.1:${server.server.address().port}`; });
after(async () => { await server.shutdown('test'); });

test('部屋：たずねて → へんじ → ❤。答えは 部屋だけ が 知る・保存される・あげた ときの 英語の 反応', async () => {
  const room = await join('Kaito');
  room.send('vtalk:answer', { key: 'willow:emma', c: 0 });
  assert.equal((await next(room, 'vtalk:result')).error, 'not asked');
  room.send('vtalk:ask', { key: 'willow:emma' });
  const ask = await next(room, 'vtalk:ask');
  assert.equal(ask.ok, true);
  assert.equal(ask.options.length, 3);
  assert.ok(ask.options.every((o) => o.en && o.ja && !('ok' in o)), 'the answer is not sent');
  assert.ok(ask.festival?.en);
  // まちがえる まで ためす（どれが 正しいかは 部屋しか 知らない）
  let res = null;
  for (let i = 0; i < 3; i += 1) {
    room.send('vtalk:answer', { key: 'willow:emma', c: i });
    res = await next(room, 'vtalk:result');
    if (res.correct) break;
  }
  assert.equal(res.correct, true);
  assert.ok(res.gained === 1 || res.event, JSON.stringify(res));
  assert.equal(res.friends['willow:emma'].points, 1);
  await sleep(150);
  const rows = server.store.data.learning.filter((r) => r[2] === 'Kaito');
  assert.ok(rows.every((r) => /^vtalk:willow:emma:/.test(r[3])));
  // たべものを あげる（はじめは りんご 2 こ）：英語の 反応が とどく
  room.send('food:give', { island: 'main', spot: 'riko', id: 'apple' });
  const gave = await next(room, 'food:gave');
  assert.ok(gave.reaction?.en && gave.reaction?.ja, JSON.stringify(gave));
  await room.leave();
  await sleep(200);
  const rec = await server.store.loadPlayer('vtalk-1', 'Kaito');
  assert.match(rec.villagers_json, /"willow:emma":\{[^}]*"t":"\d{4}-\d{2}-\d{2}"/);
});
