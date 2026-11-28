// End-to-end protocol test: real Colyseus server + real colyseus.js clients over WebSocket.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';

process.env.STORE_BACKEND = 'memory';
process.env.FARM_RAIN_PCT = '0';          // the farm tests here assume a sunny day; rain has its own tests
process.env.TEACHER_KEY = 'testkey12345';
process.env.REPORT_SECRET = 'test-report-secret-0123456789';
process.env.RECONNECT_GRACE_SEC = '5';
process.env.ANSWER_MIN_INTERVAL_MS = '0';
process.env.CHAT_MIN_INTERVAL_MS = '0';
process.env.MAX_CLIENTS = '3';
process.env.LOG_LEVEL = 'error';
process.env.PREMIUM_ISLANDS = ''; // プレミアムの 鍵は premium.test.mjs が 見る
// ここは 通話と じゆうにゅうりょくの しくみの 検査。先生が いない ときに 止まる ことは safety.test.mjs が 見る。
process.env.CALLS_NEED_TEACHER = 'off';
process.env.AI_MIN_INTERVAL_MS = '0';

// The world's clock decides whether the ghosts are out, and waiting for nightfall would
// take eleven minutes. Shifting the server's clock is the same thing that a classroom
// demo does, and the tests then run in the same night everyone else would see.
const { untilNight, phaseAt } = await import('../../client/dist/world-clock.js');
process.env.WORLD_TIME_OFFSET_MS = String(untilNight() + 20000);

const { startServer } = await import('../src/index.js');
const { buyInEnglish } = await import('./shop-english.mjs');
const { Client } = await import('colyseus.js');
const { FISH, FISH_BY_ID: FISH_BY_ID_T } = await import('../../client/dist/fishing-data.js');
const { WILLOW_LESSONS, fillName } = await import('../../client/dist/lesson-data.js');
const { MISSIONS } = await import('../src/game/missions.js');
const { REWARDS, xpToNext } = await import('../src/game/progression.js');
const { SCHOOL } = await import('../src/game/wordquiz.js');
const { ARENA, WAZA, REWARD, DAILY_CAP } = await import('../src/game/battle.js');
const { DEX_BONUS } = await import('../src/game/economy.js');
const { moveForFish } = await import('../src/game/fish-moves.js');
const { PET_ISLAND, EGG_COST, FEED_COST } = await import('../src/game/pets.js');

let server; let url;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const waitFor = async (fn, ms = 3000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { const v = fn(); if (v) return v; await sleep(20); } throw new Error('timeout'); };
const nextMessage = (room, type, ms = 3000) => new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error(`no ${type}`)), ms);
  const off = room.onMessage(type, (m) => { clearTimeout(timer); off(); resolve(m); });
});

// U-Speak島の 会話：部屋が 出した（順を まぜた）ターンに 答える。right=false なら まちがいを 1 つ。
const lessonPick = async (room, lesson, step, right = true) => {
  room.send('lesson:ask', { lesson: String(lesson), step });
  const m = await nextMessage(room, 'lesson:ask');
  const want = fillName(WILLOW_LESSONS[lesson].steps[step].answer.en, m.name);
  const i = m.options.findIndex((o) => o.en === want);
  return { q: m.q, c: right ? i : (i + 1) % m.options.length, right: i };
};
// U-Speak島の つり：なげると 部屋が 魚を 決める。その 魚にだけ 答えられる。
const castFish = async (room) => {
  room.send('fish:cast', { zone: 'pond', grade: 'all' });
  return FISH_BY_ID_T[(await nextMessage(room, 'fish:cast')).fish];
};
async function join(name, extra = {}) {
  const client = new Client(url);
  const room = await client.joinOrCreate('class', { classCode: 'test-1', name, ...extra });
  // The day's bonus follows the welcome immediately, so the listener goes on before the
  // welcome is awaited: a test that subscribes afterwards races it.
  let bonus = null;
  room.onMessage('login:bonus', (m) => { bonus = m; });
  const w = await nextMessage(room, 'welcome');
  return { client, room, welcome: w, bonus: () => bonus };
}

before(async () => { server = await startServer({ port: 0 }); const addr = server.server.address(); url = `ws://127.0.0.1:${addr.port}`; });
after(async () => { await server.shutdown('test'); });

test('students see each other move and the teacher role is server-decided', async () => {
  const a = await join('Aki', { avatar: { id: 'mia', skin: 1 } });
  const b = await join('Ben', { teacherKey: 'wrong-key' });
  const t = await join('Sensei', { teacherKey: 'testkey12345' });
  assert.equal(a.welcome.role, 'student');
  assert.equal(b.welcome.role, 'student', 'wrong key must not grant teacher');
  assert.equal(t.welcome.role, 'teacher');
  assert.equal(t.welcome.restored, false);
  await waitFor(() => a.room.state.players.size === 3);
  assert.equal(a.room.state.players.get(t.room.sessionId).role, 'teacher');
  assert.equal(a.room.state.players.get(a.room.sessionId).avatar, '{"id":"mia","skin":1}');
  a.room.send('move', { s: 'willow', x: 12.5, z: -3, r: 1.2, a: 'run', t: 1234 });
  await waitFor(() => Math.abs(b.room.state.players.get(a.room.sessionId).x - 12.5) < 0.01);
  const pa = b.room.state.players.get(a.room.sessionId);
  assert.equal(pa.anim, 'run');
  assert.equal(pa.ts, 1234);
  // Teacher gather teleports the others but not the teacher.
  const tpA = nextMessage(a.room, 'teleport');
  const tpB = nextMessage(b.room, 'teleport');
  t.room.send('move', { s: 'meadow', x: 1, z: 2 });
  await sleep(50);
  t.room.send('teacher', { cmd: 'gather' });
  const ack = await nextMessage(t.room, 'teacher:ack');
  assert.equal(ack.count, 2);
  assert.deepEqual((await tpA).space, 'meadow');
  assert.equal((await tpB).x, 1);
  // Students cannot issue teacher commands.
  let leaked = false;
  const off = b.room.onMessage('teleport', () => { leaked = true; });
  a.room.send('teacher', { cmd: 'gather' });
  await sleep(150);
  off();
  assert.equal(leaked, false);
  // Chat pause blocks students only.
  t.room.send('teacher', { cmd: 'chat', paused: true });
  await waitFor(() => a.room.state.chatPaused === true);
  a.room.send('chat', { id: 'hello' });
  assert.equal((await nextMessage(a.room, 'chat:blocked')).reason, 'paused');
  const chat = nextMessage(b.room, 'chat');
  t.room.send('chat', { id: 'hello' });
  assert.equal((await chat).id, 'hello');
  t.room.send('teacher', { cmd: 'chat', paused: false });
  await waitFor(() => a.room.state.chatPaused === false);
  const chat2 = nextMessage(t.room, 'chat');
  a.room.send('chat', { id: 'not-a-phrase' });
  a.room.send('chat', { id: 'lets-go' });
  assert.equal((await chat2).id, 'lets-go');
  // じゆうにゅうりょく: a child's own words reach the class, and earn nothing — a chat
  // that pays would be typed for the pay rather than for the child at the other end.
  await sleep(120);                 // let the phrase above finish arriving at Ben
  const typed = nextMessage(b.room, 'chat');
  a.room.send('chat', { text: '  Hello Ben! I am at the race.  ' });
  const heard = await typed;
  assert.equal(heard.text, 'Hello Ben! I am at the race.', 'trimmed, and sent as written');
  assert.equal(heard.name, 'Aki');
  assert.equal(heard.id, undefined, 'a typed line is not a phrase id');
  // Unkind words and telephone numbers do not arrive; the child is told which.
  a.room.send('chat', { text: 'You are stupid' });
  assert.equal((await nextMessage(a.room, 'chat:blocked')).reason, 'word');
  a.room.send('chat', { text: 'call me on 090-1234-5678' });
  assert.equal((await nextMessage(a.room, 'chat:blocked')).reason, 'contact');
  // And a teacher can put the class back on the preset phrases in one command.
  t.room.send('teacher', { cmd: 'free', on: false });
  await waitFor(() => a.room.state.freeChat === false);
  a.room.send('chat', { text: 'hello again' });
  assert.equal((await nextMessage(a.room, 'chat:blocked')).reason, 'free off');
  const stillPhrases = nextMessage(b.room, 'chat');
  a.room.send('chat', { id: 'hello' });
  assert.equal((await stillPhrases).id, 'hello', 'the phrases keep working');
  t.room.send('teacher', { cmd: 'free', on: true });
  await waitFor(() => a.room.state.freeChat === true);

  // Call + move target.
  const call = nextMessage(b.room, 'call');
  t.room.send('teacher', { cmd: 'call', target: b.room.sessionId });
  assert.equal((await call).by, 'Sensei');
  const mv = nextMessage(b.room, 'teleport');
  t.room.send('teacher', { cmd: 'move', target: b.room.sessionId, space: 'willow', x: 3, z: 8 });
  assert.equal((await mv).reason, 'move');
  // Roster carries server-side stats.
  t.room.send('teacher', { cmd: 'roster' });
  const roster = await nextMessage(t.room, 'roster');
  assert.equal(roster.players.length, 3);
  // **きょうの気づき**も名簿と一緒に降りてくる（先生が探さなくていいように）。
  // 入ったばかりの子は「はじめて◯か月め（沈黙期）」で出る——今日が初日なので全員。
  // 先生の行は出さない（`role: 'teacher'` は数えない）。
  assert.ok(Array.isArray(roster.notices), 'the roster carries the notices');
  assert.deepEqual([...roster.notices.map((n) => n.name)].sort(), ['Aki', 'Ben'],
    'only the children, and the teacher is not one of them');
  assert.ok(roster.notices.every((n) => n.level === 'watch' && /沈黙期/.test(n.why)),
    JSON.stringify(roster.notices));
  // Room is full at MAX_CLIENTS=3.
  await assert.rejects(() => new Client(url).joinOrCreate('class', { classCode: 'test-1', name: 'Dan' }), /class is full/);
  await Promise.all([a.room.leave(), b.room.leave(), t.room.leave()]);
  await sleep(100);
});

test('answers, coins and catches are decided by the server', async () => {
  const a = await join('Chika');
  const pick = await lessonPick(a.room, 0, 0, false);
  a.room.send('answer', { q: 'lesson:0:0', c: pick.right });
  let r = await nextMessage(a.room, 'answer:result');
  assert.equal(r.correct, true);
  assert.equal(r.xp, REWARDS.lesson.xp, 'the rate card decides what a right answer is worth');
  assert.deepEqual(r.stats, { correct: 1, attempts: 1 });
  // XP is banked, not just reported: level 1 costs 30, so 10 leaves us short of level 2.
  assert.deepEqual(r.progress, { level: 1, xp: 10, need: 30, total: 10, chats: 0 });
  await sleep(200);
  const again1 = await lessonPick(a.room, 0, 0, false);
  a.room.send('answer', { q: 'lesson:0:0', c: again1.c });
  r = await nextMessage(a.room, 'answer:result');
  assert.equal(r.correct, false); assert.deepEqual(r.stats, { correct: 1, attempts: 2 });
  a.room.send('answer', { q: 'bogus', c: 0 });
  r = await nextMessage(a.room, 'answer:result');
  assert.equal(r.ok, false);
  // A correct fish answer awards the catch server-side; selling requires that inventory.
  const f0 = await castFish(a.room);
  a.room.send('economy', { op: 'sell', id: f0.id, quantity: 1 });
  let w = await nextMessage(a.room, 'wallet');
  // The purse starts at whatever the day's login bonus put in it, and selling a fish you
  // never caught adds nothing to it.
  const purse = a.welcome.wallet.coins;
  assert.equal(w.ok, false); assert.equal(w.wallet.coins, purse);
  a.room.send('answer', { q: `fish:${f0.id}`, c: f0.id });
  r = await nextMessage(a.room, 'answer:result');
  assert.equal(r.wallet.inventory[f0.id], 1);
  // 10 + 10 = 20, still inside level 1.
  assert.equal(r.progress.level, 1);
  assert.equal(r.progress.total, REWARDS.lesson.xp + REWARDS.fishWord.xp);
  // 保護者レポート（LINE の PDF）・ロードマップが 読む 箱にも のる：レッスン 2 問（2 問目は やりなおし）と つり 1 問（単語と 級つき）。
  {
    const evs = (await server.store.listRobloxEvents({ username: 'Chika' })).filter((e) => e.type === 'quiz').map((e) => ({ world: e.world, ...JSON.parse(e.data_json) }));
    assert.deepEqual(evs.map((e) => [e.world, e.correct, e.retry]), [['island', true, false], ['island', false, true], ['fishing', true, false]]);
    assert.equal(evs[2].word, f0.word);
    assert.equal(evs[2].grade, String(f0.grade));
    assert.ok(evs.every((e) => e.source === 'web'));
  }
  a.room.send('economy', { op: 'sell', id: f0.id, quantity: 1 });
  w = await nextMessage(a.room, 'wallet');
  // The catch also paid the dex bonus, because it was the first of its species.
  assert.equal(w.ok, true); assert.equal(w.wallet.coins, purse + f0.price + DEX_BONUS);
  a.room.send('economy', { op: 'catch', id: f0.id });
  w = await nextMessage(a.room, 'wallet');
  assert.equal(w.ok, false, 'clients cannot award themselves catches');
  // Progress blob round-trips.
  a.room.send('progress', { json: JSON.stringify({ kind: 'uspeak-adventure', v: 1 }) });
  assert.equal((await nextMessage(a.room, 'progress:ack')).ok, true);
  a.room.send('progress', { json: 'not json' });
  assert.equal((await nextMessage(a.room, 'progress:ack')).ok, false);
  // Persisted record survives a consented leave and is restored on rejoin (same name).
  await a.room.leave();
  await sleep(100);
  const again = await join('Chika');
  assert.equal(again.welcome.restored, true);
  assert.equal(again.welcome.wallet.coins, purse + f0.price + DEX_BONUS);
  assert.deepEqual(again.welcome.wallet.dex, [f0.id], 'the species stays discovered after selling it');
  assert.deepEqual(again.welcome.stats, { correct: 2, attempts: 3 });
  // Level and XP survive the round trip through the store, like coins do.
  assert.equal(again.welcome.progress.level, 1);
  assert.equal(again.welcome.progress.total, REWARDS.lesson.xp + REWARDS.fishWord.xp);
  assert.equal(JSON.parse(again.welcome.progressJson).kind, 'uspeak-adventure');
  assert.equal(again.welcome.position.space, 'willow');
  await again.room.leave();
  await sleep(100);
});

test('unexpected disconnects keep the seat: token reconnect and same-name takeover', async () => {
  const a = await join('Dai');
  const b = await join('Emi');
  a.room.send('move', { s: 'forest', x: 5, z: 6 });
  await waitFor(() => b.room.state.players.get(a.room.sessionId)?.space === 'forest');
  const token = a.room.reconnectionToken;
  // Simulate iPad backgrounding: the socket dies without a consented leave.
  const dropA = a.room.connection.transport.ws; (dropA.terminate ? dropA.terminate() : dropA.close());
  await waitFor(() => b.room.state.players.get(a.room.sessionId)?.connected === false);
  assert.equal(b.room.state.players.size, 2, 'seat is kept during the grace period');
  const back = await new Client(url).reconnect(token);
  const w = await nextMessage(back, 'welcome');
  assert.equal(w.restored, true);
  assert.equal(back.sessionId, a.room.sessionId);
  await waitFor(() => b.room.state.players.get(back.sessionId)?.connected === true);
  // Same-name join while the seat is disconnected takes it over (page reload lost the token).
  const dropB = back.connection.transport.ws; (dropB.terminate ? dropB.terminate() : dropB.close());
  await waitFor(() => b.room.state.players.get(back.sessionId)?.connected === false);
  const fresh = await join('Dai');
  assert.equal(fresh.welcome.restored, true);
  assert.equal(fresh.welcome.position.space, 'forest');
  await waitFor(() => b.room.state.players.size === 2 && !b.room.state.players.has(back.sessionId));
  // A connected name cannot be joined twice while it is alive (heartbeats within 3 s)...
  fresh.room.send('move', { s: 'forest', x: 1, z: 1 });
  await assert.rejects(() => new Client(url).joinOrCreate('class', { classCode: 'test-1', name: 'Dai' }), /name in use/);
  // ...but a seat silent for >3 s (dead iPad socket the server has not noticed) is evicted and taken over.
  await sleep(3200);
  const takeover = await join('Dai');
  assert.equal(takeover.welcome.restored, true);
  assert.equal(takeover.welcome.position.space, 'forest');
  await waitFor(() => b.room.state.players.size === 2 && b.room.state.players.get(takeover.room.sessionId)?.connected === true);
  fresh.room.removeAllListeners();
  await sleep(100);
  await takeover.room.leave();
  await assert.rejects(() => new Client(url).joinOrCreate('class', { classCode: 'test-1', name: '   ' }), /name required/);
  await b.room.leave();
  await sleep(100);
});

test('the errand is walked: every step is refused away from its place on the island', async () => {
  const a = await join('Mio');
  const t = await join('Sensei2', { teacherKey: 'testkey12345' });
  const mission = MISSIONS.byId.get('bakery-two-drinks');
  const plaza = MISSIONS.island.spotById.get(mission.from);
  const shop = MISSIONS.island.spotById.get(mission.spot);
  // Standing somewhere is declaring a position, exactly as walking does.
  const standAt = async (spot, space = MISSIONS.island.id) => {
    a.room.send('move', { s: space, x: spot.wx, z: spot.wz, r: 0, a: 'idle', t: 1 });
    await waitFor(() => Math.abs(a.room.state.players.get(a.room.sessionId).x - spot.wx) < 0.01
      && a.room.state.players.get(a.room.sessionId).space === space);
  };

  // The teacher picks today's errand; every client sees it in the shared state.
  t.room.send('teacher', { cmd: 'mission', id: 'bakery-two-drinks' });
  assert.equal((await nextMessage(t.room, 'teacher:ack')).ok, true);
  await waitFor(() => a.room.state.missionId === 'bakery-two-drinks');
  t.room.send('teacher', { cmd: 'mission', id: 'no-such-mission' });
  assert.equal((await nextMessage(t.room, 'teacher:ack')).ok, false);

  // A student cannot invent a mission.
  a.room.send('mission:start', { id: 'no-such-mission' });
  assert.equal((await nextMessage(a.room, 'mission:error')).reason, 'unknown mission');

  // Nor take one from Willow Island, or from the wrong end of おつかい島.
  a.room.send('mission:start', { id: 'bakery-two-drinks' });
  assert.equal((await nextMessage(a.room, 'mission:error')).reason, 'too far');
  await standAt(shop);
  a.room.send('mission:start', { id: 'bakery-two-drinks' });
  let err = await nextMessage(a.room, 'mission:error');
  assert.equal(err.reason, 'too far');
  assert.equal(err.spot.id, plaza.id, 'the refusal names where to walk');
  // The same coordinates on another island are still the wrong place.
  await standAt(plaza, 'willow');
  a.room.send('mission:start', { id: 'bakery-two-drinks' });
  assert.equal((await nextMessage(a.room, 'mission:error')).reason, 'too far');

  // ---- leg 1: take the errand at the plaza
  await standAt(plaza);
  a.room.send('mission:start', { id: 'bakery-two-drinks' });
  const opened = await nextMessage(a.room, 'mission:opened');
  assert.equal(opened.stage, 'talk');
  assert.equal(opened.character, 'Oliver');
  assert.equal(opened.goals.length, 3);
  assert.equal(opened.spot.id, 'bakery');
  assert.ok(opened.request.length > 0 && opened.requestJa.length > 0);
  assert.ok(opened.turnLimit >= 2);

  // Talking only works at the shop, and delivering before the errand is done is refused.
  a.room.send('mission:say', { text: "I'd like a juice please" });
  assert.equal((await nextMessage(a.room, 'mission:error')).reason, 'too far');
  a.room.send('mission:deliver', {});
  assert.equal((await nextMessage(a.room, 'mission:error')).reason, 'wrong step');

  // ---- leg 2: walk to the shop and speak English
  await standAt(shop);
  a.room.send('mission:arrive', {});
  const arrived = await nextMessage(a.room, 'mission:arrived');
  assert.equal(arrived.stage, 'talk');
  assert.ok(arrived.opening.length > 0);

  // Without an API key the scripted partner runs, so the flow is deterministic:
  // it credits a goal when the child's words match that goal's example sentence.
  const coinsBefore = a.welcome.wallet.coins;
  a.room.send('mission:say', { text: "I'd like a juice please" });
  let m = await nextMessage(a.room, 'mission:turn');
  assert.deepEqual(m.goalsMet, ['ask']);
  assert.equal(m.stage, 'talk');
  assert.equal(m.turn, 1);
  assert.ok(m.reply.length > 0);

  a.room.send('mission:say', { text: 'Two please' });
  m = await nextMessage(a.room, 'mission:turn');
  assert.deepEqual(m.goalsMet.sort(), ['ask', 'two']);
  assert.equal(m.stage, 'talk');

  a.room.send('mission:say', { text: 'Thank you' });
  m = await nextMessage(a.room, 'mission:turn');
  assert.equal(m.stage, 'deliver', 'saying it all earns the errand, not the coins');
  assert.equal(m.complete, false);
  assert.equal(m.item, mission.item);
  // No coins yet: the errand is in hand, not delivered.
  assert.equal(m.reward, undefined);
  assert.equal(m.wallet, undefined);

  // ---- leg 3: carry it back. Delivering from the shop is refused.
  a.room.send('mission:deliver', {});
  err = await nextMessage(a.room, 'mission:error');
  assert.equal(err.reason, 'too far');
  assert.equal(err.spot.id, plaza.id);

  await standAt(plaza);
  a.room.send('mission:deliver', {});
  const delivered = await nextMessage(a.room, 'mission:delivered');
  assert.equal(delivered.reward, 30);
  assert.equal(delivered.wallet.coins, coinsBefore + 30);
  assert.ok(delivered.thanks.length > 0);
  assert.ok(delivered.missionsDone.includes('bakery-two-drinks'), 'the clear is stamped');

  // The reward is the server's to give: a client asking for it is refused.
  a.room.send('economy', { op: 'award', amount: 9999 });
  const w = await nextMessage(a.room, 'wallet');
  assert.equal(w.ok, false);
  assert.equal(w.wallet.coins, coinsBefore + 30);

  // Delivering twice pays once.
  a.room.send('mission:deliver', {});
  a.room.send('mission:say', { text: 'Hello again' });
  await sleep(200);

  // The stamp and the coins survive a rejoin.
  await a.room.leave();
  await sleep(100);
  const again = await join('Mio');
  assert.equal(again.welcome.wallet.coins, coinsBefore + 30);
  assert.ok(again.welcome.missionsDone.includes('bakery-two-drinks'));
  assert.equal(again.welcome.errand, null);
  await again.room.leave();
  await t.room.leave();
});

test('an errand in progress comes back after a disconnect', async () => {
  const a = await join('Rin');
  const mission = MISSIONS.byId.get('square-introduce');
  const plaza = MISSIONS.island.spotById.get(mission.from);
  a.room.send('move', { s: MISSIONS.island.id, x: plaza.wx, z: plaza.wz, r: 0, a: 'idle', t: 1 });
  await waitFor(() => a.room.state.players.get(a.room.sessionId).space === MISSIONS.island.id);
  a.room.send('mission:start', { id: mission.id });
  await nextMessage(a.room, 'mission:opened');

  // Simulate the iPad locking mid-errand: the socket dies without a consented leave.
  const token = a.room.reconnectionToken;
  const drop = a.room.connection.transport.ws; (drop.terminate ? drop.terminate() : drop.close());
  await sleep(150);
  const back = await new Client(url).reconnect(token);
  const w = await nextMessage(back, 'welcome');
  assert.equal(w.restored, true);
  assert.ok(w.errand, 'the tracker knows what was still in hand');
  assert.equal(w.errand.id, mission.id);
  assert.equal(w.errand.stage, 'talk');
  assert.equal(w.errand.spot.id, mission.spot);
  assert.equal(w.errand.from.id, mission.from);
  await back.leave();
});

test('the word huts are entered by walking in, and graded by the server', async () => {
  const a = await join('Sora');
  const easy = SCHOOL.spotById.get('easy');
  const hard = SCHOOL.spotById.get('hard');
  const standAt = async (hut, space = SCHOOL.id) => {
    a.room.send('move', { s: space, x: hut.wx, z: hut.wz, r: 0, a: 'idle', t: 1 });
    await waitFor(() => {
      const p = a.room.state.players.get(a.room.sessionId);
      return p.space === space && Math.abs(p.x - hut.wx) < 0.01;
    });
  };

  // Not from Willow, and not from the wrong hut.
  a.room.send('quiz:start', { hut: 'easy' });
  assert.equal((await nextMessage(a.room, 'quiz:error')).reason, 'too far');
  await standAt(hard);
  a.room.send('quiz:start', { hut: 'easy' });
  let err = await nextMessage(a.room, 'quiz:error');
  assert.equal(err.reason, 'too far');
  assert.equal(err.hut.id, 'easy', 'the refusal names the hut to walk to');
  await standAt(easy, 'willow');
  a.room.send('quiz:start', { hut: 'easy' });
  assert.equal((await nextMessage(a.room, 'quiz:error')).reason, 'too far');
  a.room.send('quiz:start', { hut: 'nowhere' });
  assert.equal((await nextMessage(a.room, 'quiz:error')).reason, 'unknown hut');

  // Inside the hut, a set begins - and the answer is not in the question.
  await standAt(easy);
  a.room.send('quiz:start', { hut: 'easy' });
  const q = await nextMessage(a.room, 'quiz:question');
  assert.equal(q.difficulty, 'easy');
  assert.equal(q.total, 10);
  assert.equal(q.choices.length, 4);
  assert.equal('answer' in q, false, 'the client is never told which one is right');

  const coins0 = a.welcome.wallet.coins;
  // Guessing every question the same way: some land, and the server says which.
  let seen = null;
  let right = 0;
  for (let i = 0; i < 10; i += 1) {
    a.room.send('quiz:answer', { choice: 0 });
    seen = await nextMessage(a.room, 'quiz:result');
    assert.equal(seen.index, i);
    assert.ok(seen.answer >= 0 && seen.answer <= 3, 'the answer arrives after committing');
    if (seen.correct) right += 1;
    assert.equal(seen.score, right);
  }
  assert.equal(seen.done, true);
  assert.equal(seen.next, null);
  assert.equal(seen.wallet.coins, coins0 + right * REWARDS.wordQuiz.coins + (seen.perfectBonus || 0));
  assert.equal(seen.progress.total, right * REWARDS.wordQuiz.xp);

  // Walking out mid-set stops the answering rather than ending it.
  a.room.send('quiz:start', { hut: 'easy' });
  await nextMessage(a.room, 'quiz:question');
  await standAt(hard);
  a.room.send('quiz:answer', { choice: 0 });
  err = await nextMessage(a.room, 'quiz:error');
  assert.equal(err.reason, 'too far');
  assert.equal(err.hut.id, 'easy', 'and it names the hut to walk back to');
  await standAt(easy);
  a.room.send('quiz:answer', { choice: 0 });
  assert.equal((await nextMessage(a.room, 'quiz:result')).index, 0, 'the set carried on where it was');

  await a.room.leave();
  await sleep(100);
});

test('the gym judges the speaking, so a client cannot pay itself', async () => {
  const a = await join('Nao');
  const gym = SCHOOL.spotById.get('gym');
  const easy = SCHOOL.spotById.get('easy');
  const standAt = async (spot) => {
    a.room.send('move', { s: SCHOOL.id, x: spot.wx, z: spot.wz, r: 0, a: 'idle', t: 1 });
    await waitFor(() => Math.abs(a.room.state.players.get(a.room.sessionId).x - spot.wx) < 0.01
      && a.room.state.players.get(a.room.sessionId).space === SCHOOL.id);
  };

  // Standing at a hut is not standing at the gym.
  await standAt(easy);
  a.room.send('gym:start', { mode: 'speak' });
  let err = await nextMessage(a.room, 'gym:error');
  assert.equal(err.reason, 'too far');
  assert.equal(err.hut.id, 'gym');

  await standAt(gym);
  a.room.send('gym:start', { mode: 'speak' });
  const q = await nextMessage(a.room, 'gym:question');
  assert.equal(q.mode, 'speak');
  assert.equal(q.total, 5);
  assert.ok(q.say && q.ja && q.emoji, 'a word to read, in both languages, with its picture');
  assert.equal(q.choices, null);

  const coins0 = a.welcome.wallet.coins;
  // Saying a different word does not pay, however confidently the page asserts it.
  a.room.send('gym:answer', { text: 'zzzzzz', correct: true, xp: 999 });
  let r = await nextMessage(a.room, 'gym:result');
  assert.equal(r.correct, false);
  assert.equal(r.wallet.coins, coins0, 'the client claiming it was right changes nothing');
  assert.equal(r.progress.total, 0);

  // Saying the word does.
  a.room.send('gym:answer', { text: r.next.say });
  r = await nextMessage(a.room, 'gym:result');
  assert.equal(r.correct, true);
  assert.equal(r.wallet.coins, coins0 + REWARDS.gym.coins);
  assert.equal(r.progress.total, REWARDS.gym.xp);

  // Walking out stops the drill rather than ending it.
  await standAt(easy);
  a.room.send('gym:answer', { text: 'anything' });
  assert.equal((await nextMessage(a.room, 'gym:error')).reason, 'too far');
  await standAt(gym);
  a.room.send('gym:answer', { text: 'nope' });
  assert.equal((await nextMessage(a.room, 'gym:result')).index, 2, 'the set carried on where it was');

  await a.room.leave();
  await sleep(100);
});

test('the arena decides the damage, and caps what a day can pay', async () => {
  const a = await join('Riku');
  const easy = ARENA.spotById.get('easy');
  const hard = ARENA.spotById.get('hard');
  const standAt = async (spot) => {
    a.room.send('move', { s: ARENA.id, x: spot.wx, z: spot.wz, r: 0, a: 'idle', t: 1 });
    await waitFor(() => {
      const p = a.room.state.players.get(a.room.sessionId);
      return p.space === ARENA.id && Math.abs(p.x - spot.wx) < 0.01;
    });
  };

  // Not from another island, and not from the wrong stand.
  a.room.send('battle:start', { stand: 'easy' });
  assert.equal((await nextMessage(a.room, 'battle:error')).reason, 'too far');
  await standAt(hard);
  a.room.send('battle:start', { stand: 'easy' });
  let err = await nextMessage(a.room, 'battle:error');
  assert.equal(err.reason, 'too far');
  assert.equal(err.stand.id, 'easy');
  a.room.send('battle:start', { stand: 'pvp' });
  assert.equal((await nextMessage(a.room, 'battle:error')).reason, 'unknown stand');

  await standAt(easy);
  a.room.send('battle:start', { stand: 'easy' });
  const start = await nextMessage(a.room, 'battle:state');
  assert.equal(start.difficulty, 'easy');
  assert.equal(start.foe.hp, start.foe.max);
  assert.equal(start.waza.length, 4);
  assert.equal(start.room, DAILY_CAP, 'a fresh day has the whole allowance');

  // A strong move asks a question, and the answer is not in it.
  a.room.send('battle:waza', { waza: 'super' });
  const quiz = await nextMessage(a.room, 'battle:quiz');
  assert.equal('answer' in quiz, false);
  assert.equal(quiz.choices.length, 3);
  assert.equal(quiz.waza, 'super');

  // Answering resolves the turn; the damage is the server's number, not ours.
  a.room.send('battle:answer', { choice: 0, correct: true, damage: 9999 });
  let turn = await nextMessage(a.room, 'battle:turn');
  assert.ok(turn.quiz.answer >= 0 && turn.quiz.answer <= 2, 'the answer comes back after committing');
  const dealt = turn.foe.max - turn.foe.hp;
  assert.ok(dealt === 0 || dealt === WAZA.super.damage, `a client cannot invent damage: ${dealt}`);

  // Fight it out with the safe move until someone falls.
  let guard = 0;
  while (!turn.over && guard < 60) {
    a.room.send('battle:waza', { waza: 'poyon' });
    turn = await nextMessage(a.room, 'battle:turn');
    guard += 1;
  }
  assert.equal(turn.over, true, 'the battle ended');
  assert.equal(turn.paid, turn.won ? REWARD.win : REWARD.lose);
  assert.equal(turn.capped, false);
  assert.equal(turn.room, DAILY_CAP - turn.paid, 'the allowance went down by what was paid');
  assert.equal(turn.wallet.coins, a.welcome.wallet.coins + turn.paid);

  await a.room.leave();
  await sleep(100);
});

test('the dojo trades a fish for a move, and the move joins the battle', async () => {
  const a = await join('Hana');
  const dojo = ARENA.spotById.get('dojo');
  const easy = ARENA.spotById.get('easy');
  const standAt = async (spot) => {
    a.room.send('move', { s: ARENA.id, x: spot.wx, z: spot.wz, r: 0, a: 'idle', t: 1 });
    await waitFor(() => {
      const p = a.room.state.players.get(a.room.sessionId);
      return p.space === ARENA.id && Math.abs(p.x - spot.wx) < 0.01;
    });
  };

  // Land a fish the honest way, which the server judges.
  const fish = await castFish(a.room);
  a.room.send('answer', { q: `fish:${fish.id}`, c: fish.id });
  let r = await nextMessage(a.room, 'answer:result');
  assert.equal(r.wallet.inventory[fish.id], 1);
  assert.deepEqual(r.wallet.dex, [fish.id], 'and it goes in the dex');

  // Not from a battle stand.
  await standAt(easy);
  a.room.send('fish:feed', { id: fish.id });
  assert.equal((await nextMessage(a.room, 'fish:error')).reason, 'too far');

  await standAt(dojo);
  a.room.send('fish:feed', { id: 'not-a-fish' });
  assert.equal((await nextMessage(a.room, 'fish:error')).reason, 'unknown fish');
  a.room.send('fish:feed', { id: FISH.find((f) => f.id !== fish.id).id });
  assert.equal((await nextMessage(a.room, 'fish:error')).reason, 'no fish', 'you cannot eat what you do not have');

  a.room.send('fish:feed', { id: fish.id });
  const learned = await nextMessage(a.room, 'fish:learned');
  assert.deepEqual(learned.move, moveForFish(fish.id));
  assert.equal(learned.forgot, null);
  assert.equal(learned.wallet.inventory[fish.id], undefined, 'the fish was eaten');
  assert.deepEqual(learned.wallet.dex, [fish.id], 'but the dex keeps it');

  // And the move is there in the arena, as a fifth button.
  await standAt(easy);
  a.room.send('battle:start', { stand: 'easy' });
  const start = await nextMessage(a.room, 'battle:state');
  assert.equal(start.waza.length, 5);
  const taught = start.waza.find((w) => w.fish);
  assert.equal(taught.id, learned.move.id);
  assert.equal(taught.damage, learned.move.damage);

  // Using it asks a question like any other strong move, and lands for its own damage.
  a.room.send('battle:waza', { waza: taught.id });
  const quiz = await nextMessage(a.room, 'battle:quiz');
  assert.equal(quiz.waza, taught.id);
  assert.equal(quiz.seconds, taught.seconds);
  a.room.send('battle:answer', { choice: 0 });
  const turn = await nextMessage(a.room, 'battle:turn');
  const dealt = turn.foe.max - turn.foe.hp;
  assert.ok(dealt === 0 || dealt === taught.damage, `${dealt} is not this move's damage`);

  a.room.send('battle:quit', {});
  await a.room.leave();
  await sleep(100);
});

test('a pet is bought, fed and patted in three different places', async () => {
  const a = await join('Yui');
  const nest = PET_ISLAND.spotById.get('nest');
  const kitchen = PET_ISLAND.spotById.get('kitchen');
  const meadow = PET_ISLAND.spotById.get('meadow');
  const standAt = async (spot) => {
    a.room.send('move', { s: PET_ISLAND.id, x: spot.wx, z: spot.wz, r: 0, a: 'idle', t: 1 });
    await waitFor(() => {
      const p = a.room.state.players.get(a.room.sessionId);
      return p.space === PET_ISLAND.id && Math.abs(p.x - spot.wx) < 0.01;
    });
  };

  // No coins, no egg - and a client cannot simply grant itself the price either.
  await standAt(nest);
  a.room.send('pet:hatch', {});
  let err = await nextMessage(a.room, 'pet:error');
  assert.equal(err.reason, 'not enough coins');
  assert.equal(err.need, EGG_COST);
  a.room.send('economy', { op: 'spend', amount: -EGG_COST });
  assert.equal((await nextMessage(a.room, 'wallet')).ok, false, 'spending is the server\'s to do');

  // Earn honestly: win coins in the arena? No - just take the teacher's word for it by
  // catching fish, which the server judges.
  let coins = a.welcome.wallet.coins;
  for (let i = 0; i < 60 && coins < EGG_COST + FEED_COST; i += 1) {
    { const cf = await castFish(a.room); a.room.send('answer', { q: `fish:${cf.id}`, c: cf.id }); }
    const r = await nextMessage(a.room, 'answer:result');
    a.room.send('economy', { op: 'sellAll' });
    const w = await nextMessage(a.room, 'wallet');
    coins = w.wallet.coins;
  }
  assert.ok(coins >= EGG_COST, `only earned ${coins}`);

  // The egg only hatches at the nest.
  await standAt(kitchen);
  a.room.send('pet:hatch', {});
  err = await nextMessage(a.room, 'pet:error');
  assert.equal(err.reason, 'too far');
  assert.equal(err.spot.kind, 'nest');

  await standAt(nest);
  a.room.send('pet:hatch', {});
  const hatched = await nextMessage(a.room, 'pet:hatched');
  assert.ok(hatched.pet.name && hatched.pet.emoji);
  assert.equal(hatched.pet.hunger, 100);
  assert.equal(hatched.wallet.coins, coins - EGG_COST, 'the egg was paid for');
  a.room.send('pet:hatch', {});
  assert.equal((await nextMessage(a.room, 'pet:error')).reason, 'already have one');

  // Feeding belongs to the kitchen, patting to the meadow - and neither works elsewhere.
  a.room.send('pet:act', { action: 'feed' });
  assert.equal((await nextMessage(a.room, 'pet:error')).spot.kind, 'kitchen');
  a.room.send('pet:act', { action: 'pat' });
  assert.equal((await nextMessage(a.room, 'pet:error')).spot.kind, 'meadow');

  // A freshly hatched pet is too full to eat, which is a refusal, not a charge.
  await standAt(kitchen);
  const beforeFeed = hatched.wallet.coins;
  a.room.send('pet:act', { action: 'feed' });
  assert.equal((await nextMessage(a.room, 'pet:error')).reason, 'already full');

  await standAt(meadow);
  a.room.send('pet:act', { action: 'pat' });
  const patted = await nextMessage(a.room, 'pet:acted');
  assert.equal(patted.cost, 0, 'patting is free');
  assert.equal(patted.wallet.coins, beforeFeed);
  assert.ok(patted.pet.xp > 0);
  a.room.send('pet:act', { action: 'pat' });
  assert.equal((await nextMessage(a.room, 'pet:error')).reason, 'too soon');

  // The pet comes back with the session.
  await a.room.leave();
  await sleep(100);
  const again = await join('Yui');
  assert.ok(again.welcome.pet, 'the pet was remembered');
  assert.equal(again.welcome.pet.name, hatched.pet.name);
  assert.equal(again.welcome.pet.species, hatched.pet.species);
  await again.room.leave();
});

test('the day pays once, and the week is ranked by the server', async () => {
  const { LOGIN_REWARDS, CYCLE, weekIndex } = await import('../src/game/daily.js');
  const a = await join('Kaede');
  // The bonus is already banked when the welcome is built, so the page never shows a
  // coin count it has to correct a moment later.
  assert.equal(a.welcome.wallet.coins, LOGIN_REWARDS[0], 'day one of the cycle is in the purse');
  assert.equal(a.welcome.streak, 1);
  assert.equal(a.welcome.season.id, (await import('../src/game/daily.js')).seasonFor().id);
  const bonus = await waitFor(() => a.bonus());
  assert.equal(bonus.day, 1);
  assert.equal(bonus.streak, 1);
  assert.equal(bonus.coins, LOGIN_REWARDS[0]);
  assert.equal(bonus.cycle, CYCLE);
  assert.deepEqual(bonus.rewards, LOGIN_REWARDS);
  assert.equal(bonus.wallet.coins, LOGIN_REWARDS[0], 'the announcement carries the wallet it made');

  // Rejoining the same day pays nothing: the claim is the server's record, not a message
  // the page can send again.
  await a.room.leave();
  await sleep(100);
  const again = await join('Kaede');
  assert.equal(again.welcome.wallet.coins, LOGIN_REWARDS[0], 'no second bonus for reloading');
  await sleep(300);
  assert.equal(again.bonus(), null, 'and no announcement of one');

  // Learning something puts XP on this week's board.
  const pickK = await lessonPick(again.room, 0, 0);
  again.room.send('answer', pickK);
  await nextMessage(again.room, 'answer:result');
  again.room.send('rank', {});
  const rank = await nextMessage(again.room, 'rank');
  assert.equal(rank.classCode, 'test-1');
  assert.equal(rank.name, 'Kaede');
  assert.equal(rank.mine, REWARDS.lesson.xp);
  assert.ok(rank.daysLeft >= 1 && rank.daysLeft <= 7, `daysLeft=${rank.daysLeft}`);
  assert.ok(rank.top.length <= 10, 'at most ten names');
  const mine = rank.top.find((r) => r.name === 'Kaede');
  assert.ok(mine && mine.xp === REWARDS.lesson.xp, 'my week is on the board');
  // Sorted, best first.
  for (let i = 1; i < rank.top.length; i += 1) assert.ok(rank.top[i - 1].xp >= rank.top[i].xp);
  // The board is this week's, and it does not carry the answer to anything.
  assert.ok(Number.isFinite(weekIndex()));
  await again.room.leave();
  await sleep(100);
});

test('the night is the same for everyone, and a ghost is caught by walking to it', async () => {
  const { NIGHT, COINS: GHOST_COINS, REACH } = await import('../src/game/night.js');
  const a = await join('Ren');
  const b = await join('Sae');
  const bSeen = [];
  b.room.onMessage('night:ghosts', (m) => bSeen.push(m));
  // Everyone joins into the same part of the day, decided by the server's clock.
  assert.equal(a.welcome.world.id, 'night');
  assert.equal(a.welcome.world.night, 1, 'the middle of the night is full dark');
  assert.equal(b.welcome.world.id, 'night');
  assert.ok(Math.abs(a.welcome.world.now - b.welcome.world.now) < 3000, 'and at the same moment');
  assert.equal(a.welcome.world.ghosts.length, NIGHT.ids.length, 'every ghost is out');
  assert.equal(phaseAt(a.welcome.world.now).id, 'night', 'the browser reads the same clock');

  const ghost = NIGHT.ghosts.get(NIGHT.ids[0]);
  const stand = async (room, x, z, space = NIGHT.space) => {
    room.room.send('move', { s: space, x, z, r: 0, a: 'idle', t: 1 });
    await waitFor(() => {
      const p = room.room.state.players.get(room.room.sessionId);
      return Math.abs(p.x - x) < 0.01 && p.space === space;
    });
  };

  // Swinging from across the island hits nothing, and the refusal says where to go.
  await stand(a, ghost.x + 12, ghost.z);
  a.room.send('ghost:hit', { id: ghost.id });
  let err = await nextMessage(a.room, 'ghost:error');
  assert.equal(err.reason, 'too far');
  assert.deepEqual([err.x, err.z], [ghost.x, ghost.z]);
  // The same spot on another island is still the wrong place.
  await stand(a, ghost.x, ghost.z, 'school');
  a.room.send('ghost:hit', { id: ghost.id });
  assert.equal((await nextMessage(a.room, 'ghost:error')).reason, 'elsewhere');
  // And a ghost that was never in the data is not a ghost.
  await stand(a, ghost.x, ghost.z);
  a.room.send('ghost:hit', { id: 'nine-thousand' });
  assert.equal((await nextMessage(a.room, 'ghost:error')).reason, 'no such ghost');

  const before = a.welcome.wallet.coins;
  a.room.send('ghost:hit', { id: ghost.id });
  const caught = await nextMessage(a.room, 'ghost:caught');
  assert.equal(caught.id, ghost.id);
  assert.equal(caught.word, ghost.word, 'it leaves its English behind');
  assert.equal(caught.coins, GHOST_COINS);
  assert.equal(caught.wallet.coins, before + GHOST_COINS, 'the server paid, not the page');
  assert.ok(caught.room <= NIGHT.dailyCap - GHOST_COINS, 'and counted it against the night');

  // The rest of the class sees it go, without being told what it was worth.
  const seen = await waitFor(() => bSeen.find((m) => m.caught === ghost.id), 3000);
  assert.equal(seen.by, 'Ren');
  assert.ok(!seen.ghosts.includes(ghost.id));
  assert.equal(seen.coins, undefined, 'another child\'s coins are not broadcast');

  // Two children cannot both catch the same one.
  await stand(b, ghost.x, ghost.z);
  b.room.send('ghost:hit', { id: ghost.id });
  assert.equal((await nextMessage(b.room, 'ghost:error')).reason, 'already gone');
  b.room.send('wallet:get', {});
  assert.equal((await nextMessage(b.room, 'wallet')).wallet.coins, b.welcome.wallet.coins, 'and a miss pays nothing');

  // Reach is the rule of the game: just inside works, just outside does not.
  const near = NIGHT.ghosts.get(NIGHT.ids[1]);
  await stand(b, near.x + REACH - 0.2, near.z);
  b.room.send('ghost:hit', { id: near.id });
  assert.equal((await nextMessage(b.room, 'ghost:caught')).id, near.id);

  await Promise.all([a.room.leave(), b.room.leave()]);
  await sleep(100);
});

test('a vehicle is bought at its own gate, and the race is run in order', async () => {
  const { RIDE, ISLAND: RIDE_ISLAND, COURSE } = await import('../src/game/vehicles.js');
  const { LAPS } = await import('../src/game/race.js');
  const a = await join('Tsubasa');
  const kick = RIDE.vehicles.get('kick');
  const gate = [...RIDE_ISLAND.spotById.values()].find((s) => s.vehicle === 'kick');
  const start = RIDE_ISLAND.start;
  const stand = async (x, z, space = RIDE_ISLAND.id) => {
    a.room.send('move', { s: space, x, z, r: 0, a: 'idle', t: 1 });
    await waitFor(() => {
      const p = a.room.state.players.get(a.room.sessionId);
      return Math.abs(p.x - x) < 0.01 && Math.abs(p.z - z) < 0.01 && p.space === space;
    });
  };

  // The showroom is the island itself: what a page can ask for is the list.
  a.room.send('ride:list', {});
  const garage = await nextMessage(a.room, 'ride:garage');
  assert.equal(garage.vehicles.length, 4);
  assert.equal(garage.riding, '', 'on foot to begin with');
  assert.deepEqual(garage.vehicles.map((v) => v.owned), [false, false, false, false]);
  // Day one of the login bonus is exactly a kickboard, which is the point of its price.
  assert.equal(garage.vehicles[0].ready, true);
  assert.equal(garage.vehicles[3].ready, false, 'the hoverboard is a long way off');

  // Standing anywhere else buys nothing, however many coins are in the purse.
  await stand(gate.wx + 20, gate.wz);
  a.room.send('ride:buy', { id: 'kick' });
  let err = await nextMessage(a.room, 'ride:error');
  assert.equal(err.reason, 'too far');
  assert.equal(err.spot.id, gate.id, 'the refusal names where to walk');
  await stand(gate.wx, gate.wz, 'willow');
  a.room.send('ride:buy', { id: 'kick' });
  assert.equal((await nextMessage(a.room, 'ride:error')).reason, 'too far');

  // At the gate with the day's login bonus in hand, the cheapest one opens: that is
  // what its price is for.
  await stand(gate.wx, gate.wz);
  const purse = a.welcome.wallet.coins;
  a.room.send('ride:buy', { id: 'kick' });
  const bought = await nextMessage(a.room, 'ride:bought');
  assert.equal(bought.id, 'kick');
  assert.equal(bought.wallet.coins, purse - kick.price, 'the server took the coins');
  assert.equal(bought.riding, 'kick', 'and you are on it');
  assert.equal(bought.vehicles[0].owned, true);
  // Twice is not twice as many.
  a.room.send('ride:buy', { id: 'kick' });
  assert.equal((await nextMessage(a.room, 'ride:error')).reason, 'already yours');
  // The dearest one is out of reach twice over. Its gate is somewhere else on the
  // island, so walk there first - a gate only ever sells what stands at it.
  const hoverGate = [...RIDE_ISLAND.spotById.values()].find((sp) => sp.vehicle === 'hover');
  a.room.send('ride:buy', { id: 'hover' });
  assert.equal((await nextMessage(a.room, 'ride:error')).reason, 'too far');
  await stand(hoverGate.wx, hoverGate.wz);
  a.room.send('ride:buy', { id: 'hover' });
  err = await nextMessage(a.room, 'ride:error');
  assert.equal(err.reason, 'level too low');
  assert.equal(err.need, RIDE.vehicles.get('hover').level);
  // Nor can a page simply declare itself on a vehicle it never bought.
  a.room.send('ride:equip', { id: 'hover' });
  assert.equal((await nextMessage(a.room, 'ride:error')).reason, 'not yours');

  // Learn enough to be allowed the next one, but not enough to afford it. The server
  // judges the fish and pays for them; nothing here is the page's to decide.
  let coins = bought.wallet.coins;
  for (let i = 0; i < 7; i += 1) {
    { const cf = await castFish(a.room); a.room.send('answer', { q: `fish:${cf.id}`, c: cf.id }); }
    await nextMessage(a.room, 'answer:result');
    a.room.send('economy', { op: 'sellAll' });
    coins = (await nextMessage(a.room, 'wallet')).wallet.coins;
  }
  const bikeGate = [...RIDE_ISLAND.spotById.values()].find((sp) => sp.vehicle === 'bike');
  await stand(bikeGate.wx, bikeGate.wz);
  a.room.send('ride:buy', { id: 'bike' });
  err = await nextMessage(a.room, 'ride:error');
  assert.equal(err.reason, 'not enough coins', `had ${coins}`);
  assert.equal(err.need, RIDE.vehicles.get('bike').price);

  // ---- the race
  // The grid is at the start line, on a vehicle, and nowhere else.
  await stand(start.wx + 25, start.wz);
  a.room.send('race:join', {});
  assert.equal((await nextMessage(a.room, 'race:error')).reason, 'too far');
  await stand(start.wx, start.wz);
  a.room.send('ride:equip', { id: '' });
  await nextMessage(a.room, 'ride:garage');
  a.room.send('race:join', {});
  assert.equal((await nextMessage(a.room, 'race:error')).reason, 'on foot', 'a race is driven, not walked');

  a.room.send('ride:equip', { id: 'kick' });
  await nextMessage(a.room, 'ride:garage');
  a.room.send('race:join', {});
  const grid = await nextMessage(a.room, 'race:grid');
  assert.equal(grid.gates.length, COURSE.gates.length);
  assert.equal(grid.laps, LAPS);
  assert.ok(grid.you.grid && Number.isFinite(grid.you.grid.x), 'a place on the grid to start from');
  assert.ok(grid.items.length >= 3 && grid.boosts.length >= 3, 'boxes and boost pads, on the road');
  assert.ok(grid.standings.some((r) => r.kind === 'rival'), 'and rivals to race, for a child on their own');

  // The lights: the room starts the race on its own tick, without the page asking.
  const lights = await nextMessage(a.room, 'race:lights', 20000);
  assert.ok(lights.startsAt > Date.now(), 'a countdown, not a standing start');
  const go = await nextMessage(a.room, 'race:go', 12000);
  assert.ok(go.startedAt > 0);

  // Checkpoints, in order, at the checkpoint. Neither rule bends.
  const third = COURSE.gates[2];
  await stand(third.wx, third.wz);
  a.room.send('race:gate', { id: third.id });
  const wrong = await nextMessage(a.room, 'race:error');
  assert.equal(wrong.reason, 'not next');
  assert.equal(wrong.want, COURSE.gates[0].id);
  await stand(start.wx, start.wz);
  a.room.send('race:gate', { id: COURSE.gates[0].id });
  assert.equal((await nextMessage(a.room, 'race:error')).reason, 'too far');

  // A lap driven in no time at all is not a lap: the finish waits until it was possible.
  const driveLap = async (expectLap) => {
    for (let i = 0; i < COURSE.gates.length; i += 1) {
      const g = COURSE.gates[i];
      await stand(g.wx, g.wz);
      a.room.send('race:gate', { id: g.id });
      if (i < COURSE.gates.length - 1) {
        const hit = await nextMessage(a.room, 'race:gate');
        assert.equal(hit.order, i + 1);
        assert.equal(hit.next, COURSE.gates[i + 1].id, 'and it says where to go next');
      } else {
        const line = await Promise.race([
          nextMessage(a.room, 'race:gate', 4000).then((m) => ({ ok: true, m })),
          nextMessage(a.room, 'race:error', 4000).then((m) => ({ ok: false, m })),
        ]);
        if (!line.ok) return line.m.reason;
        assert.equal(line.m.lap, expectLap);
        return line.m;
      }
    }
    return null;
  };
  assert.equal(await driveLap(1), 'too fast', 'nobody drives this circuit in half a second');

  await a.room.leave();
  await sleep(100);
  const back2 = await join('Tsubasa');
  await sleep(50);
  // The garage comes back with the child.
  const again = back2;
  again.room.send('ride:list', {});
  const back = await nextMessage(again.room, 'ride:garage');
  assert.deepEqual(back.vehicles.filter((v) => v.owned).map((v) => v.id), ['kick']);
  assert.equal(back.riding, 'kick');
  await again.room.leave();
  await sleep(100);
});

test('a room of your own: furniture inside it, blocks on the plaza, and still there tomorrow', async () => {
  const { TOWN_ISLAND, BLOCKS, PROPS, PLAZA, ROOMS } = await import('../src/game/town.js');
  const a = await join('Nagi');
  const shop = TOWN_ISLAND.spotById.get('shop');
  const kagu = TOWN_ISLAND.spotById.get('furniture');
  const agent = TOWN_ISLAND.spotById.get('agent');
  const door = TOWN_ISLAND.spotById.get('door');
  const plaza = TOWN_ISLAND.spotById.get('plaza');
  const stand = async (x, z, space = TOWN_ISLAND.id) => {
    a.room.send('move', { s: space, x, z, r: 0, a: 'idle', t: 1 });
    await waitFor(() => {
      const p = a.room.state.players.get(a.room.sessionId);
      return Math.abs(p.x - x) < 0.01 && p.space === space;
    });
  };

  // Ten kinds in the block shop, and the free one is already a child's.
  a.room.send('block:list', {});
  const shopList = await nextMessage(a.room, 'block:shop');
  assert.equal(shopList.blocks.length, BLOCKS.size);
  assert.deepEqual(shopList.blocks.filter((b) => b.owned).map((b) => b.id), ['wood']);
  assert.ok(shopList.blocks.every((b) => b.word && b.ja), 'every block carries its English');

  // Blocks are bought at the block shop, not from wherever you happen to stand.
  await stand(shop.wx + 20, shop.wz);
  a.room.send('block:buy', { id: 'stone' });
  let err = await nextMessage(a.room, 'block:error');
  assert.equal(err.reason, 'too far');
  assert.equal(err.spot.id, shop.id);
  await stand(shop.wx, shop.wz);
  a.room.send('block:buy', { id: 'water' });      // 250, and the purse holds the day's 100
  assert.equal((await nextMessage(a.room, 'block:error')).reason, 'not enough coins');
  a.room.send('block:buy', { id: 'stone' });
  assert.equal((await nextMessage(a.room, 'block:error')).reason, 'english first', 'at the shop, a block is asked for in English');
  const gotP = nextMessage(a.room, 'block:bought');
  await buyInEnglish(a.room, { shop: 'block', id: 'stone' });
  const got = await gotP;
  assert.equal(got.word, BLOCKS.get('stone').word);
  assert.equal(got.wallet.coins, a.welcome.wallet.coins - BLOCKS.get('stone').price);
  a.room.send('block:buy', { id: 'stone' });
  assert.equal((await nextMessage(a.room, 'block:error')).reason, 'already yours');

  // Furniture is its own shop, at its own counter, and its own free thing to start with.
  a.room.send('prop:list', {});
  const kaguList = await nextMessage(a.room, 'prop:shop');
  // 品は 1000 を こえる：きろくごと 来るのは 前からの 31、のこりは ページが 同じ 定義から 作る（来るのは もっている id）。
  assert.equal(kaguList.furniture.length, 31);
  assert.equal(kaguList.total, PROPS.size);
  assert.ok(kaguList.total >= 1000);
  assert.deepEqual([...kaguList.owned].sort(), ['bed', 'chair', 'pc', 'plant', 'rug', 'table']);
  assert.ok(JSON.stringify(kaguList).length < 8000, 'the shop list stays small');
  // 2026-11：だれでも はじめの かぐ（ベッド・テーブル・いす・しょくぶつ・ラグ）を もって いる（town.js の starterRoom）。
  assert.deepEqual(kaguList.furniture.filter((f) => f.owned).map((f) => f.id).sort(), ['bed', 'chair', 'pc', 'plant', 'rug', 'table']);
  a.room.send('prop:buy', { id: 'table' });
  assert.equal((await nextMessage(a.room, 'prop:error')).reason, 'too far');
  await stand(kagu.wx, kagu.wz);
  a.room.send('prop:buy', { id: 'piano' });       // 800, well past a day's coins
  assert.equal((await nextMessage(a.room, 'prop:error')).reason, 'not enough coins');
  a.room.send('prop:buy', { id: 'rug' });         // はじめの かぐに 入って いる
  assert.equal((await nextMessage(a.room, 'prop:error')).reason, 'already yours');

  // The room is entered at its door, and nowhere else.
  a.room.send('room:enter', {});
  assert.equal((await nextMessage(a.room, 'room:error')).reason, 'too far');
  await stand(door.wx, door.wz);
  a.room.send('room:enter', {});
  const room = await nextMessage(a.room, 'room:state');
  assert.equal(room.tier, 1);
  assert.equal(room.grid, ROOMS[0].grid);
  assert.deepEqual(room.furniture.map((p) => p.f).sort(), ['bed', 'chair', 'pc', 'plant', 'rug', 'table'], 'a first room comes with the starter set');
  assert.deepEqual(room.owned.sort(), ['bed', 'chair', 'pc', 'plant', 'rug', 'table']);

  // Furnishing only happens inside. Standing at the door is not being in the room.
  a.room.send('room:place', { f: 'chair', x: 0, z: 0, r: 0 });
  assert.equal((await nextMessage(a.room, 'room:error')).reason, 'not inside');
  await stand(door.wx, door.wz, 'in:room');
  a.room.send('room:place', { f: 'chair', x: 2, z: 0, r: 0 });
  const placed = await nextMessage(a.room, 'room:placed');
  assert.deepEqual([placed.f, placed.x, placed.z, placed.r], ['chair', 2, 0, 0]);
  assert.equal(placed.used, 7);
  assert.equal(placed.cap, ROOMS[0].props);
  // Nothing stands on anything else, goes through a wall, or was never bought.
  a.room.send('room:place', { f: 'rug', x: 2, z: 0, r: 0 });
  assert.equal((await nextMessage(a.room, 'room:error')).reason, 'something is there');
  a.room.send('room:place', { f: 'chair', x: 99, z: 0, r: 0 });
  assert.equal((await nextMessage(a.room, 'room:error')).reason, 'outside the room');
  a.room.send('room:place', { f: 'piano', x: 2, z: 0, r: 0 });
  assert.equal((await nextMessage(a.room, 'room:error')).reason, 'not bought');
  // A rug is two squares across, and pointing at either of them picks it up.
  a.room.send('room:place', { f: 'rug', x: 1, z: 1, r: 0 });
  assert.equal((await nextMessage(a.room, 'room:placed')).used, 8);
  a.room.send('room:remove', { x: 2, z: 2 });
  assert.equal((await nextMessage(a.room, 'room:removed')).used, 7);

  // Blocks are not put down in a room at all: they are stacked on the plaza, and the
  // plaza is walked into like everywhere else.
  a.room.send('plaza:place', { x: 0, y: 0, z: 0, b: 'wood' });
  assert.equal((await nextMessage(a.room, 'plaza:error')).reason, 'not inside');
  a.room.send('plaza:enter', {});
  err = await nextMessage(a.room, 'plaza:error');
  assert.equal(err.reason, 'too far');
  assert.equal(err.spot.id, plaza.id);
  await stand(plaza.wx, plaza.wz);
  a.room.send('plaza:enter', {});
  const lot = await nextMessage(a.room, 'plaza:state');
  assert.equal(lot.grid, PLAZA.grid);
  assert.deepEqual(lot.blocks, [], 'a first lot is empty');
  assert.deepEqual(lot.owned.sort(), ['stone', 'wood']);
  await stand(plaza.wx, plaza.wz, 'in:plaza');
  a.room.send('plaza:place', { x: 0, y: 0, z: 0, b: 'wood' });
  const laid = await nextMessage(a.room, 'plaza:placed');
  assert.deepEqual([laid.x, laid.y, laid.z, laid.b], [0, 0, 0, 'wood']);
  assert.equal(laid.cap, PLAZA.cap);
  a.room.send('plaza:place', { x: 0, y: 2, z: 0, b: 'wood' });
  assert.equal((await nextMessage(a.room, 'plaza:error')).reason, 'nothing to build on');
  a.room.send('plaza:place', { x: 0, y: 1, z: 0, b: 'stone' });
  assert.equal((await nextMessage(a.room, 'plaza:placed')).used, 2);
  // A side face is a surface too, which is how a wall grows outwards.
  a.room.send('plaza:place', { x: 1, y: 1, z: 0, b: 'stone' });
  assert.equal((await nextMessage(a.room, 'plaza:placed')).used, 3);
  // And anything can be dug out again, including from under what is on top of it.
  a.room.send('plaza:remove', { x: 0, y: 0, z: 0 });
  assert.equal((await nextMessage(a.room, 'plaza:removed')).used, 2);

  // Moving house: the agent's counter and a price. 2026-11：ふどうさんの「ひっこし」は 大工さんの 増築と 同じ 道
  // （コイン だけ・工事 1 日。くわしくは carpenter.test.mjs）。
  a.room.send('room:move', {});
  assert.equal((await nextMessage(a.room, 'build:error')).reason, 'too far');
  await stand(agent.wx, agent.wz);
  a.room.send('room:move', {});
  err = await nextMessage(a.room, 'build:error');
  assert.equal(err.reason, 'not enough coins');
  assert.equal(err.need, ROOMS[1].price);

  // What was built and what was put down both come back with the child.
  await a.room.leave();
  await sleep(100);
  const again = await join('Nagi');
  again.room.send('move', { s: 'in:room', x: 0, z: 0, r: 0, a: 'idle', t: 1 });
  await waitFor(() => again.room.state.players.get(again.room.sessionId).space === 'in:room');
  again.room.send('room:place', { f: 'rug', x: 2, z: 2, r: 0 });
  const still = await nextMessage(again.room, 'room:placed');
  assert.equal(still.used, 8, 'the chair from before (and the starter set) is still there');
  again.room.send('move', { s: 'in:plaza', x: 0, z: 0, r: 0, a: 'idle', t: 1 });
  await waitFor(() => again.room.state.players.get(again.room.sessionId).space === 'in:plaza');
  again.room.send('plaza:place', { x: 3, y: 0, z: 3, b: 'stone' });
  assert.equal((await nextMessage(again.room, 'plaza:placed')).used, 3, 'and the lot is as it was left');
  await again.room.leave();
  await sleep(100);
});

test('the shop inside BLOCKWILD: the block shelf and the gear, priced in U-Speak coins, paid by the room from wherever the child is', async () => {
  const { BLOCKS } = await import('../src/game/town.js');
  const a = await join('Taiga');
  a.room.send('bw:shop', {});
  const bw = await nextMessage(a.room, 'bw:shop');
  assert.ok(bw.gear.length >= 8 && bw.gear.every((g) => g.id && g.price >= 0 && g.items.length && g.ja && g.en), 'gear on the shelf');
  assert.equal(bw.blocks.length, BLOCKS.size, 'and the block shelf beside it');
  assert.equal(bw.coins, a.welcome.wallet.coins);
  a.room.send('bw:buy', { kind: 'gear', id: 'nope' });
  assert.equal((await nextMessage(a.room, 'bw:error')).reason, 'no such item');
  a.room.send('bw:buy', { kind: 'gear', id: 'diamond-set' });        // 900: nobody has that on day one
  assert.equal((await nextMessage(a.room, 'bw:error')).reason, 'not enough coins');
  const torch = bw.gear.find((g) => g.id === 'torch');
  a.room.send('bw:buy', { kind: 'gear', id: 'torch' });
  const lit = await nextMessage(a.room, 'bw:bought');
  assert.equal(lit.kind, 'gear'); assert.equal(lit.category, torch.kind); assert.deepEqual(lit.items, torch.items); assert.equal(lit.n, torch.n);
  assert.equal(lit.wallet.coins, a.welcome.wallet.coins - torch.price, 'the torches cost what the shelf said');
  // A block bought from inside the game lands on the same shelf — no doorway to stand in,
  // but the same price and the same 'already yours'.
  a.room.send('bw:buy', { kind: 'block', id: 'stone' });
  const stone = await nextMessage(a.room, 'bw:bought');
  assert.equal(stone.kind, 'block'); assert.equal(stone.id, 'stone');
  assert.equal(stone.wallet.coins, a.welcome.wallet.coins - torch.price - BLOCKS.get('stone').price);
  a.room.send('block:list', {});
  assert.ok((await nextMessage(a.room, 'block:shop')).blocks.find((b) => b.id === 'stone').owned, 'stone is now owned');
  a.room.send('bw:buy', { kind: 'block', id: 'stone' });
  assert.equal((await nextMessage(a.room, 'bw:error')).reason, 'already yours');
  a.room.send('bw:buy', { kind: 'block', id: 'water' });
  assert.equal((await nextMessage(a.room, 'bw:error')).reason, 'not enough coins');
  await a.room.leave();
});

test('the buildings are walked into: inside one is standing at it, and only that one', async () => {
  const a = await join('Itsuki');
  const easy = SCHOOL.spotById.get('easy');
  const hard = SCHOOL.spotById.get('hard');
  const declare = async (space, x = 0, z = 0) => {
    a.room.send('move', { s: space, x, z, r: 0, a: 'idle', t: 1 });
    await waitFor(() => a.room.state.players.get(a.room.sessionId).space === space);
  };

  // Inside the easy hut, standing nowhere near its coordinates on the island: being in
  // the building is what "at the hut" means now.
  await declare('in:school:easy', 0, 0);
  a.room.send('quiz:start', { hut: 'easy' });
  const q = await nextMessage(a.room, 'quiz:question');
  assert.equal(q.difficulty, 'easy');
  a.room.send('quiz:quit', {});
  await nextMessage(a.room, 'quiz:closed');

  // But being inside one building is not being inside another.
  a.room.send('quiz:start', { hut: 'hard' });
  let err = await nextMessage(a.room, 'quiz:error');
  assert.equal(err.reason, 'too far');
  assert.equal(err.hut.id, hard.id, 'and it names the one to walk to');

  // Nor is a building on another island: the space has to name this island.
  await declare('in:arena:easy', 0, 0);
  a.room.send('quiz:start', { hut: 'easy' });
  assert.equal((await nextMessage(a.room, 'quiz:error')).reason, 'too far');
  // A space that merely mentions the right words is not a place either.
  await declare('in:school', 0, 0);
  a.room.send('quiz:start', { hut: 'easy' });
  assert.equal((await nextMessage(a.room, 'quiz:error')).reason, 'too far');
  await declare('school:easy', 0, 0);
  a.room.send('quiz:start', { hut: 'easy' });
  assert.equal((await nextMessage(a.room, 'quiz:error')).reason, 'too far');

  // The doorstep still works, because a door is a place to stand as well as to go in.
  await declare(SCHOOL.id, easy.wx, easy.wz);
  a.room.send('quiz:start', { hut: 'easy' });
  assert.equal((await nextMessage(a.room, 'quiz:question')).difficulty, 'easy');
  a.room.send('quiz:quit', {});
  await nextMessage(a.room, 'quiz:closed');

  // The same rule holds on every island that has buildings.
  const pet = PET_ISLAND.spotById.get('nest');
  await declare('in:pet:nest', 0, 0);
  a.room.send('pet:hatch', {});
  assert.equal((await nextMessage(a.room, 'pet:error')).reason, 'not enough coins', 'the nest was reached, the purse was not');
  await declare('in:pet:kitchen', 0, 0);
  a.room.send('pet:hatch', {});
  assert.equal((await nextMessage(a.room, 'pet:error')).spot.kind, pet.kind, 'the kitchen is not the nest');

  await a.room.leave();
  await sleep(100);
});

test('英検の島: the hall you stand in is the skill you get, and the server does the marking', async () => {
  const { EIKEN, islandOfGrade, QUESTIONS_PER_SET, EIKEN_CAP, wordsOf } = await import('../src/game/eiken.js');
  const { eikenReward } = await import('../src/game/progression.js');
  const a = await join('Riko');
  const island = islandOfGrade('g5');
  const hall = (skill) => [...island.spotById.values()].find((s) => s.skill === skill);
  const stand = async (x, z, space = island.id) => {
    a.room.send('move', { s: space, x, z, r: 0, a: 'idle', t: 1 });
    await waitFor(() => {
      const p = a.room.state.players.get(a.room.sessionId);
      return Math.abs(p.x - x) < 0.01 && p.space === space;
    });
  };

  // Seven islands (5級〜1級), four halls each, and a hall that is not on the island it claims.
  assert.equal(EIKEN.list.length, 7);
  a.room.send('eiken:start', { island: 'eiken5', hall: 'nowhere' });
  assert.equal((await nextMessage(a.room, 'eiken:error')).reason, 'unknown hall');

  // Standing on the island is not standing in the hall.
  const reading = hall('reading');
  a.room.send('eiken:start', { island: island.id, hall: reading.id });
  let err = await nextMessage(a.room, 'eiken:error');
  assert.equal(err.reason, 'too far');
  assert.equal(err.spot.id, reading.id);

  // 読む: a passage, a question, four options — and never which one is right.
  await stand(reading.wx, reading.wz);
  a.room.send('eiken:start', { island: island.id, hall: reading.id });
  const q = await nextMessage(a.room, 'eiken:question');
  assert.equal(q.skill, 'reading');
  assert.equal(q.total, QUESTIONS_PER_SET);
  assert.ok(q.text && q.q && q.choices.length === 4);
  assert.equal(q.answer, undefined, 'the answer never goes to the page');
  assert.equal(q.badge, '5級');

  // A wrong answer pays nothing and comes back with the right one.
  const before = a.welcome.wallet.coins;
  a.room.send('eiken:answer', { choice: 99 });
  const wrong = await nextMessage(a.room, 'eiken:result');
  assert.equal(wrong.correct, false);
  assert.ok(Number.isInteger(wrong.answer), 'which option it was comes back once the child has committed');
  assert.equal(wrong.wallet.coins, before, 'and nothing is paid for it');
  assert.ok(wrong.next, 'but the set moves on');

  // Walking out stops the answering; it does not end the set.
  await stand(island.x, island.z + 21);
  a.room.send('eiken:answer', { choice: 0 });
  assert.equal((await nextMessage(a.room, 'eiken:error')).reason, 'too far');

  // 書く: the words arrive shuffled, and the order is the whole question.
  const writing = hall('writing');
  await stand(writing.wx, writing.wz);
  a.room.send('eiken:start', { island: island.id, hall: writing.id });
  const puzzle = await nextMessage(a.room, 'eiken:question');
  assert.equal(puzzle.skill, 'writing');
  assert.ok(Array.isArray(puzzle.tiles) && puzzle.tiles.length >= 3);
  assert.equal(puzzle.en, undefined, 'the sentence itself is not sent, only its words');
  a.room.send('eiken:answer', { words: [...puzzle.tiles].reverse() });
  const jumbled = await nextMessage(a.room, 'eiken:result');
  assert.equal(jumbled.correct, false);
  assert.ok(typeof jumbled.answer === 'string');
  // The next question is a different sentence, so yesterday's answer does not open it.
  a.room.send('eiken:answer', { words: wordsOf(jumbled.answer) });
  assert.equal((await nextMessage(a.room, 'eiken:result')).correct, false);

  // 話す: the page sends what the microphone heard, never a verdict — and this is the
  // one hall where the test knows the answer too, so it is where the paying is checked.
  const speaking = hall('speaking');
  const rate = eikenReward('speaking', 'g5');
  await stand(speaking.wx, speaking.wz);
  a.room.send('eiken:start', { island: island.id, hall: speaking.id });
  const say = await nextMessage(a.room, 'eiken:question');
  assert.equal(say.skill, 'speaking');
  assert.ok(say.en && say.ja);
  a.room.send('eiken:answer', { heard: say.en, correct: true });
  const spoken = await nextMessage(a.room, 'eiken:result');
  assert.equal(spoken.correct, true);
  assert.equal(spoken.coins, rate.coins, 'the 5級 speaking rate, decided here');
  assert.equal(spoken.xp, rate.xp);
  assert.equal(spoken.room, EIKEN_CAP - rate.coins, "and it comes out of the day's ceiling");
  assert.equal(spoken.wallet.coins, before + rate.coins);
  // A page that declares itself right is not believed: the microphone's words are all
  // the server reads. (The answering interval is turned off in this file, so how fast a
  // child may answer is the gym's test, not this one's.)
  a.room.send('eiken:answer', { heard: 'banana banana banana', correct: true });
  const heard = await nextMessage(a.room, 'eiken:result');
  assert.equal(heard.correct, false);
  assert.equal(heard.coins, undefined, 'and nothing is paid for saying so');

  // Quitting clears the set.
  a.room.send('eiken:quit', {});
  assert.equal((await nextMessage(a.room, 'eiken:closed')).reason, 'quit');
  await a.room.leave();
  await sleep(100);
});

test('英検の はんていの きびしさ: 先生だけが 決められて、決めるのは サーバー', async () => {
  const { islandOfGrade } = await import('../src/game/eiken.js');
  const a = await join('Sae');
  const t = await join('SenseiE', { teacherKey: 'testkey12345' });
  const island = islandOfGrade('g5');
  const speaking = [...island.spotById.values()].find((s) => s.skill === 'speaking');
  const stand = async () => {
    a.room.send('move', { s: island.id, x: speaking.wx, z: speaking.wz, r: 0, a: 'idle', t: 1 });
    await waitFor(() => {
      const p = a.room.state.players.get(a.room.sessionId);
      return Math.abs(p.x - speaking.wx) < 0.01 && p.space === island.id;
    });
  };
  await stand();

  // **子どもは 変えられない。** 講師キーを持っていない子の 'teacher' は はじかれる
  // ので、きびしさは クラスのままで、コインも 記録も 比べられる。
  const was = a.room.state.eikenLevel;
  a.room.send('teacher', { cmd: 'eiken', level: 'easy' });
  await sleep(200);
  assert.equal(a.room.state.eikenLevel, was, 'a child cannot change the marking');

  // 先生が「やさしい」にすると、**部屋の状態が変わり、全員の画面に降りる**。
  t.room.send('teacher', { cmd: 'eiken', level: 'easy' });
  const ack = await nextMessage(t.room, 'teacher:ack');
  assert.equal(ack.ok, true);
  assert.equal(ack.level, 'easy');
  await waitFor(() => a.room.state.eikenLevel === 'easy');

  // そして 判定が ほんとうに ゆるくなる。**どの文が出るかは その場で決まる**ので、
  // 出た文そのものから「きびしいなら × / やさしいなら ○」になる答えを作って送る
  // （お手本から 最後の1語を 落とす）。**4語より短い文では 差がつかない**ので、
  // 差がつく文が 来るまで 正解で 進める。
  const { judgeSpoken } = await import('../src/game/eiken.js');
  a.room.send('eiken:start', { island: island.id, hall: speaking.id });
  let q = await nextMessage(a.room, 'eiken:question');
  assert.equal(q.level, 'easy', 'the page is told which marking is on');
  let proved = false;
  for (let i = 0; i < q.total && !proved; i += 1) {
    const short = q.en.split(/\s+/).slice(0, -1).join(' ');
    const easyOk = judgeSpoken(q.en, short, 'easy').correct;
    const strictOk = judgeSpoken(q.en, short, 'strict').correct;
    // level は ページから 送っても 読まれない（採点は セットが持っている ほうを使う）。
    a.room.send('eiken:answer', { heard: easyOk && !strictOk ? short : q.en, level: 'strict' });
    const result = await nextMessage(a.room, 'eiken:result');
    assert.equal(result.level, 'easy', 'the set keeps the marking it was made with');
    if (easyOk && !strictOk) {
      assert.equal(result.correct, true, 'the room marked it with the easy judge');
      proved = true;
      break;
    }
    assert.equal(result.correct, true);
    if (result.done) break;
    q = result.next;
    await sleep(420);            // サーバーの「はやすぎ」よけ（answerMinIntervalMs）
  }
  assert.ok(proved, 'a set of five held at least one sentence where the levels disagree');

  // 知らない きびしさは はじく（先生が 押しても）。
  t.room.send('teacher', { cmd: 'eiken', level: 'veryeasy' });
  const bad = await nextMessage(t.room, 'teacher:ack');
  assert.equal(bad.ok, false);
  assert.equal(bad.error, 'unknown level');
  assert.equal(t.room.state.eikenLevel, 'easy');

  await a.room.leave(); await t.room.leave();
  await sleep(100);
});

test('年度またぎ: 先生だけが引き継げて、上書きはしない', async () => {
  // 去年のクラスで遊んだ子を作る。
  const last = await join('Nao', { classCode: 'y2026' });
  last.room.send('answer', await lessonPick(last.room, 0, 0));
  await sleep(300);
  await last.room.leave();
  await sleep(200);

  // **両方のクラスで遊んでいる子。** 混ぜかたが一意に決まらないので、上書きしてはいけない。
  const both = await join('Ken', { classCode: 'y2026' });
  both.room.send('answer', await lessonPick(both.room, 0, 0));
  await sleep(300);
  await both.room.leave();
  await sleep(200);
  const bothNew = await join('Ken', { classCode: 'y2027' });
  bothNew.room.send('answer', await lessonPick(bothNew.room, 0, 1));
  await sleep(300);
  await bothNew.room.leave();
  await sleep(200);

  // 新しいクラスに、先生と、別の子。
  const t = await join('SenseiY', { classCode: 'y2027', teacherKey: 'testkey12345' });
  const busy = await join('Yui', { classCode: 'y2027' });
  await sleep(200);

  // **子どもは引き継げない。** 講師キーの無い 'teacher' は入口で捨てられる。
  busy.room.send('teacher', { cmd: 'carryover', from: 'y2026', names: ['Nao'] });
  await sleep(300);

  // 先生が引き継ぐ。**いない子と、もう新しいクラスで遊んだ子は飛ばす。**
  t.room.send('teacher', { cmd: 'carryover', from: 'y2026', names: ['Nao', 'Ken', 'Dareka'] });
  const ack = await nextMessage(t.room, 'teacher:ack');
  assert.equal(ack.ok, true);
  assert.deepEqual(ack.moved, ['Nao']);
  const why = Object.fromEntries(ack.skipped.map((x) => [x.name, x.why]));
  assert.equal(why.Ken, 'already played in this class', '**上書きしない** — どちらが正しいかを機械が決めてはいけない');
  assert.equal(why.Dareka, 'not in the old class');

  // 自分のクラスからは引き継げない（無限に自分を複製できてしまう）。
  t.room.send('teacher', { cmd: 'carryover', from: 'y2027', names: ['Nao'] });
  assert.equal((await nextMessage(t.room, 'teacher:ack')).error, 'from must be another class');

  // 引き継いだ子が新しいクラスで遊ぶと、**去年の続きから**。
  const back = await join('Nao', { classCode: 'y2027' });
  assert.ok(back.welcome.progress.xp > 0 || back.welcome.wallet.coins > 100, '記録が引き継がれている');

  // クラスぜんぶの CSV のリンクも返ってくる。
  t.room.send('teacher', { cmd: 'reports' });
  const reports = await nextMessage(t.room, 'teacher:ack');
  assert.ok(String(reports.csv || '').includes('/export/y2027.csv'), reports.csv);

  await back.room.leave(); await busy.room.leave(); await t.room.leave();
  await sleep(100);
});

test('面接の間: the interview is sat in the room, in order, and marked on the server', async () => {
  const { islandOfGrade, INTERVIEW_ROOM, EIKEN_CAP } = await import('../src/game/eiken.js');
  const { INTERVIEW, INTERVIEW_COINS } = await import('../src/game/interview.js');
  const a = await join('Nagisa');
  const island = islandOfGrade('g5');
  const room = island.spotById.get(INTERVIEW_ROOM);
  const stand = async (x, z, space = island.id) => {
    a.room.send('move', { s: space, x, z, r: 0, a: 'idle', t: 1 });
    await waitFor(() => {
      const p = a.room.state.players.get(a.room.sessionId);
      return Math.abs(p.x - x) < 0.01 && p.space === space;
    });
  };

  // Standing on the island is not sitting in the room.
  await stand(island.x, island.z);
  a.room.send('interview:start', { island: island.id });
  let err = await nextMessage(a.room, 'interview:error');
  assert.equal(err.reason, 'too far');
  assert.equal(err.spot.id, INTERVIEW_ROOM);

  // In the room: the card, the passage to read, and no question yet.
  await stand(island.x + room.x, island.z + room.z);
  a.room.send('interview:start', { island: island.id });
  const card = await nextMessage(a.room, 'interview:card');
  assert.equal(card.stage, 'read');
  assert.equal(card.question, null, 'the first thing is the passage, not a question');
  assert.ok(card.card.passage.length > 20);
  assert.ok(card.of >= 3);
  // Nothing in the card is an answer to anything.
  const source = INTERVIEW.g5.cards.find((c) => c.id === card.card.id);
  const shown = JSON.stringify(card);
  for (const step of source.steps) {
    assert.ok(!shown.includes(step.model), 'a model answer reached the page');
    assert.ok(!shown.includes(step.q), 'a question reached the page before it was asked');
  }

  // Reading the passage aloud brings the first question, and ウーピー says something.
  a.room.send('interview:say', { heard: source.passage });
  const read = await nextMessage(a.room, 'interview:turn');
  assert.equal(read.kind, 'read');
  assert.equal(read.correct, true);
  assert.ok(read.line.length > 3, 'the examiner speaks between the parts');
  assert.equal(read.next.question.q, source.steps[0].q);
  assert.equal(read.done, false);
  assert.ok(read.xp > 0);

  // A wrong answer is marked wrong and the model answer arrives only now.
  a.room.send('interview:say', { heard: 'banana banana' });
  const wrong = await nextMessage(a.room, 'interview:turn');
  assert.equal(wrong.correct, false);
  assert.equal(wrong.model, source.steps[0].model, 'the answer comes after the answer');
  assert.equal(wrong.xp, 0);

  // Walking out mid-interview stops the marking, and the sitting waits.
  await stand(island.x, island.z);
  a.room.send('interview:say', { heard: source.steps[1].model });
  assert.equal((await nextMessage(a.room, 'interview:error')).reason, 'too far');
  await stand(island.x + room.x, island.z + room.z);

  const before = a.welcome.wallet?.coins ?? 0;
  // The card at the end follows the last answer immediately, so it is listened for
  // before that answer is sent rather than after it has already arrived.
  const finished = nextMessage(a.room, 'interview:done');
  let last = null;
  for (let i = 1; i < source.steps.length; i += 1) {
    // And one question at a time: each reply has to be waited for before the next
    // answer goes up.
    const turn = nextMessage(a.room, 'interview:turn');
    a.room.send('interview:say', { heard: source.steps[i].model });
    last = await turn;
  }
  assert.equal(last.done, true);

  // The card at the end: the marks, the coins for sitting the whole thing, and a comment.
  const result = await finished;
  assert.equal(result.total, source.steps.length + 1, 'the reading is one of the marks');
  assert.equal(result.right, result.total - 1, 'one wrong answer, the rest right');
  assert.equal(result.perfect, false);
  assert.equal(result.coins, INTERVIEW_COINS, '5級 pays the base rate for finishing');
  assert.ok(result.wallet.coins >= before + INTERVIEW_COINS - 1);
  assert.ok(result.room <= EIKEN_CAP - INTERVIEW_COINS, "and it comes out of the island's day");
  assert.ok(result.comment?.en, 'ウーピー says something at the end');
  assert.ok(result.comment?.ja);

  // And it is over: another word is not another mark.
  a.room.send('interview:say', { heard: 'hello?' });
  const after = await Promise.race([
    nextMessage(a.room, 'interview:turn', 400).then(() => 'marked').catch(() => 'silence'),
    sleep(500).then(() => 'silence'),
  ]);
  assert.equal(after, 'silence', 'a finished interview marks nothing');

  // A second sitting is a different card.
  a.room.send('interview:start', { island: island.id });
  const second = await nextMessage(a.room, 'interview:card');
  assert.notEqual(second.card.id, card.card.id);
  a.room.send('interview:quit', {});
  assert.equal((await nextMessage(a.room, 'interview:closed')).reason, 'quit');
  await a.room.leave();
  await sleep(100);
});

test('英会話島: the house you stand in is the scene, and the aims are the server\'s to give', async () => {
  const { CONV } = await import('../src/game/conv.js');
  const a = await join('Sora');
  const house = CONV.spotById.get('cafe');
  const wx = CONV.island.x + house.x;
  const wz = CONV.island.z + house.z;
  const stand = async (x, z, space = CONV.id) => {
    a.room.send('move', { s: space, x, z, r: 0, a: 'idle', t: 1 });
    await waitFor(() => {
      const p = a.room.state.players.get(a.room.sessionId);
      return Math.abs(p.x - x) < 0.01 && p.space === space;
    });
  };

  // A scene that does not exist, and one that does but is a walk away.
  a.room.send('conv:start', { topic: 'nowhere' });
  assert.equal((await nextMessage(a.room, 'conv:error')).reason, 'unknown topic');
  a.room.send('conv:start', { topic: 'hello' });
  const far = await nextMessage(a.room, 'conv:error');
  assert.equal(far.reason, 'too far');
  assert.equal(far.spot.id, 'cafe');

  // Standing in the café, ウーピー opens and the aims arrive in Japanese, with no answers.
  await stand(wx, wz);
  a.room.send('conv:start', { topic: 'hello' });
  const opened = await nextMessage(a.room, 'conv:opened');
  assert.equal(opened.topic, 'hello');
  assert.equal(opened.opening, 'Hello! Nice to meet you. What is your name?');
  assert.deepEqual(opened.aims.map((x) => x.id), ['name', 'how', 'like']);
  assert.ok(opened.aims.every((x) => x.ja && !x.en), 'a child is told what to try, not how to say it');
  assert.equal(opened.turn, 0);

  // Talking. The test server has no API key, so the scripted partner answers — which is
  // the point: the whole path works without one.
  a.room.send('conv:say', { text: 'My name is Sora.' });
  const first = await nextMessage(a.room, 'conv:reply', 8000);
  assert.ok(first.reply.length > 0, 'ウーピー says something back');
  assert.equal(first.turn, 1);
  assert.ok(first.aimsMet.includes('name'), 'saying your name meets the first aim');
  assert.equal(first.xp, 12, 'and an aim met is XP, on the spot');
  assert.equal(first.done, false);
  // こたえの れい：まだの 目あての お手本の 文（台本の とき）。言えた 目あての 文は もう 出ない。
  assert.ok(first.suggestions.length >= 1 && !first.suggestions.includes('My name is Yuto.'), JSON.stringify(first.suggestions));

  // An aim once met stays met, and the coins come only when the whole scene is done.
  a.room.send('conv:say', { text: "I'm fine, thank you." });
  const second = await nextMessage(a.room, 'conv:reply', 8000);
  assert.ok(second.aimsMet.includes('name') && second.aimsMet.includes('how'));
  assert.equal(second.coins, undefined, 'no coins until the scene is finished');
  a.room.send('conv:say', { text: 'I like soccer very much.' });
  const third = await nextMessage(a.room, 'conv:reply', 8000);
  assert.equal(third.done, true, 'all three aims met finishes the scene');
  assert.equal(third.coins, 40);
  assert.equal(third.bonusXp, 30);
  assert.ok(third.wallet.coins >= 40, 'and the coins are in the wallet the server keeps');
  // おわりは ふりかえり：言えた 文が のる。
  assert.deepEqual(third.recap.said, ['My name is Sora.', "I'm fine, thank you.", 'I like soccer very much.']);

  // Walking out of the house stops the talking; walking back in picks it up again.
  await stand(0, 21);
  a.room.send('conv:say', { text: 'Hello again!' });
  assert.equal((await nextMessage(a.room, 'conv:error')).reason, 'too far');
  await stand(wx, wz);
  a.room.send('conv:start', { topic: 'hello' });
  const back = await nextMessage(a.room, 'conv:opened');
  assert.equal(back.resumed, true);
  assert.equal(back.turn, 3, 'the conversation is where it was left');
  assert.deepEqual(back.aimsMet.sort(), ['how', 'like', 'name']);
  // おわった 場面の「もう一度 はなす」は さいしょから。
  a.room.send('conv:start', { topic: 'hello', again: true });
  const again = await nextMessage(a.room, 'conv:opened');
  assert.equal(again.turn, 0); assert.deepEqual(again.aimsMet, []);
  assert.equal(again.suggestions.length, 3);

  // Choosing another scene starts a new one, from nothing.
  a.room.send('conv:start', { topic: 'order' });
  const fresh = await nextMessage(a.room, 'conv:opened');
  assert.equal(fresh.turn, 0);
  assert.deepEqual(fresh.aimsMet, []);

  a.room.send('conv:end', {});
  assert.equal((await nextMessage(a.room, 'conv:closed')).reason, 'quit');

  await a.room.leave();
  await sleep(100);
});

test('おはなし: the room you walked into is the call, and the server only introduces', async () => {
  const { TALK } = await import('../src/game/talk.js');
  const a = await join('Hina');
  const b = await join('Ren');
  const t = await join('Sensei3', { teacherKey: 'testkey12345' });
  const stand = async (who, space) => {
    who.room.send('move', { s: space, x: 0, z: 0, r: 0, a: 'idle', t: 1 });
    await waitFor(() => who.room.state.players.get(who.room.sessionId).space === space);
  };
  const hall = 'in:eiken5:speaking';

  // Talking is open from the start, everywhere: みんなで はなす しま because the island is one room,
  // and every building on every island because a room is a call. Nobody opened anything.
  assert.equal(a.room.state.voice, 'all', 'the class starts with every room open');
  await stand(a, TALK.id);
  a.room.send('voice:join', {});
  const island = await nextMessage(a.room, 'voice:room');
  assert.equal(island.room, TALK.id, 'the island itself is the room');
  await stand(b, TALK.id);
  b.room.send('voice:join', {});
  assert.deepEqual((await nextMessage(b.room, 'voice:room')).peers.map((p) => p.name), ['Hina'],
    'and everyone already standing on it is in the call');
  // Walking into a booth takes a child out of the island's call and into the booth's.
  const leftIsland = nextMessage(b.room, 'voice:peer');
  await stand(a, `in:${TALK.id}:chat`);
  assert.equal((await leftIsland).joined, false);
  a.room.send('voice:join', {});
  assert.deepEqual((await nextMessage(a.room, 'voice:room')),
    { room: `in:${TALK.id}:chat`, kind: 'mesh', peers: [], me: a.room.sessionId, max: 6 });

  // A hall on another island is a call as well, with nobody having opened anything.
  await stand(a, hall);
  a.room.send('voice:join', {});
  assert.equal((await nextMessage(a.room, 'voice:room')).room, hall, 'any room on any island is a call');

  // A teacher who needs quiet narrows it to the island, and the hall shuts behind them.
  const shutOut = nextMessage(a.room, 'voice:closed');
  t.room.send('teacher', { cmd: 'voice', mode: 'rooms' });
  assert.equal((await nextMessage(t.room, 'teacher:ack')).mode, 'rooms');
  await waitFor(() => a.room.state.voice === 'rooms');
  assert.equal((await shutOut).reason, 'closed', 'and anyone in one is taken out');
  a.room.send('voice:join', {});
  assert.equal((await nextMessage(a.room, 'voice:error')).reason, 'closed');

  t.room.send('teacher', { cmd: 'voice', mode: 'all' });
  assert.equal((await nextMessage(t.room, 'teacher:ack')).mode, 'all');
  await waitFor(() => a.room.state.voice === 'all');

  // A call is a room, not the island: standing outside one is not being in one.
  await stand(a, 'eiken5');
  a.room.send('voice:join', {});
  assert.equal((await nextMessage(a.room, 'voice:error')).reason, 'not in a room');
  // Nor is a child's own room, which is theirs alone.
  await stand(a, 'in:room');
  a.room.send('voice:join', {});
  assert.equal((await nextMessage(a.room, 'voice:error')).reason, 'not in a room');

  // The first one in is alone; the second is told who is already there.
  await stand(a, hall);
  a.room.send('voice:join', {});
  const alone = await nextMessage(a.room, 'voice:room');
  assert.equal(alone.room, hall);
  assert.deepEqual(alone.peers, []);
  await stand(b, hall);
  const arriving = nextMessage(a.room, 'voice:peer');
  b.room.send('voice:join', {});
  const second = await nextMessage(b.room, 'voice:room');
  assert.deepEqual(second.peers.map((p) => p.name), ['Hina'], 'the newcomer is told who to call');
  assert.equal((await arriving).joined, true, 'and the room is told someone arrived');

  // The introduction is passed along untouched, and only to the other person in the room.
  const relayed = nextMessage(b.room, 'rtc:signal');
  a.room.send('rtc:signal', { to: b.room.sessionId, kind: 'offer', data: 'v=0 sdp' });
  const got = await relayed;
  assert.equal(got.from, a.room.sessionId);
  assert.equal(got.kind, 'offer');
  assert.equal(got.data, 'v=0 sdp');

  // A child in another room is not a peer, however politely they ask.
  await stand(t, 'in:eiken5:reading');
  t.room.send('voice:join', {});
  await nextMessage(t.room, 'voice:room');
  t.room.send('rtc:signal', { to: a.room.sessionId, kind: 'offer', data: 'x' });
  assert.equal((await nextMessage(t.room, 'voice:error')).reason, 'no such peer');

  // メッセージ: a preset phrase or the child's own words, and only to the room they are
  // standing in.
  const heard = nextMessage(b.room, 'voice:msg');
  a.room.send('voice:msg', { id: 'can-you-hear' });
  const written = await heard;
  assert.equal(written.id, 'can-you-hear');
  assert.equal(written.name, 'Hina');
  assert.equal(written.room, hall, 'a message belongs to the room it was written in');
  // An id that is not one of the phrases is not a message at all.
  const echo = nextMessage(b.room, 'voice:msg');
  a.room.send('voice:msg', { id: 'you are a bad dog' });
  a.room.send('voice:msg', { id: 'i-can-hear' });
  assert.equal((await echo).id, 'i-can-hear');
  // Typed words reach the room, and go through the same check as the class chat.
  await sleep(120);
  const wrote = nextMessage(b.room, 'voice:msg');
  a.room.send('voice:msg', { text: 'I am here! Can you see me?' });
  const own = await wrote;
  assert.equal(own.text, 'I am here! Can you see me?');
  assert.equal(own.room, hall);
  a.room.send('voice:msg', { text: 'meet me at www.example.com' });
  assert.equal((await nextMessage(a.room, 'chat:blocked')).reason, 'contact');
  // A child in another room does not hear the room next door.
  const wrongRoom = await Promise.race([
    nextMessage(t.room, 'voice:msg').then(() => 'heard'),
    sleep(250).then(() => 'silence'),
  ]);
  assert.equal(wrongRoom, 'silence', 'a message does not cross rooms');

  // Walking out is hanging up: no button, no message from the page.
  const left = nextMessage(a.room, 'voice:peer');
  await stand(b, 'eiken5');
  const gone = await left;
  assert.equal(gone.id, b.room.sessionId);
  assert.equal(gone.joined, false);

  // And a teacher can close all of it, みんなで はなす しま included.
  t.room.send('teacher', { cmd: 'voice', mode: 'off' });
  assert.equal((await nextMessage(a.room, 'voice:closed')).reason, 'closed');
  await waitFor(() => a.room.state.voice === 'off');
  await stand(a, TALK.id);
  a.room.send('voice:join', {});
  assert.equal((await nextMessage(a.room, 'voice:error')).reason, 'closed', 'even the island');

  await a.room.leave();
  await b.room.leave();
  await t.room.leave();
  await sleep(100);
});

// グランプリ — the kart game, from the room's side.
//
// A different thing from the island circuit above it: its own circuit, its own scene, its
// own five rivals, entered from the same start line. The room cannot see a kart in it, so
// everything it accepts from a page in there carries a position on the circuit — and this
// test is mostly about the claims it refuses.
test('the grand prix: the room drives the rivals and judges every claim', async () => {
  const { TRACK, MAX_RACERS: GP_MAX } = await import('../src/game/gp.js');
  const { ISLAND: RIDE_ISLAND } = await import('../src/game/vehicles.js');
  const a = await join('Rin');
  const start = RIDE_ISLAND.start;
  const stand = async (x, z, space = RIDE_ISLAND.id) => {
    a.room.send('move', { s: space, x, z, r: 0, a: 'idle', t: 1 });
    await waitFor(() => {
      const p = a.room.state.players.get(a.room.sessionId);
      return Math.abs(p.x - x) < 0.01 && p.space === space;
    });
  };

  // The way in is the start line, on a kart. The grand prix is its own world, but the door
  // to it is a place on の りもの島 a child has to walk to.
  await stand(start.wx + 30, start.wz);
  a.room.send('gp:join', {});
  assert.equal((await nextMessage(a.room, 'gp:error')).reason, 'too far');
  await stand(start.wx, start.wz);
  a.room.send('gp:join', {});
  assert.equal((await nextMessage(a.room, 'gp:error')).reason, 'on foot');
  // The day's login bonus buys the kickboard, at the kickboard's own gate.
  const kickGate = [...RIDE_ISLAND.spotById.values()].find((sp) => sp.vehicle === 'kick');
  await stand(kickGate.wx, kickGate.wz);
  a.room.send('ride:buy', { id: 'kick' });
  assert.equal((await nextMessage(a.room, 'ride:bought')).riding, 'kick');
  await stand(start.wx, start.wz);

  a.room.send('gp:join', {});
  const grid = await nextMessage(a.room, 'gp:grid');
  assert.equal(grid.track, TRACK.id);
  assert.equal(grid.laps, TRACK.laps);
  assert.equal(grid.checkpoints, TRACK.checkpoints.length);
  assert.equal(grid.max, GP_MAX);
  assert.ok(grid.standings.filter((r) => r.kind === 'rival').length >= 5, 'five rivals for a child on their own');

  // The lights go out on the room's clock. A page cannot start its own race early.
  const lights = await nextMessage(a.room, 'gp:lights', 20000);
  assert.ok(lights.startsAt > Date.now());
  const go = await nextMessage(a.room, 'gp:go', 12000);
  assert.ok(go.startedAt > 0);

  // The rivals are the room's, and they are actually driving: two frames apart, ミドリ is
  // somewhere else, on the road, at a kart's speed.
  const f1 = await nextMessage(a.room, 'gp:field', 4000);
  await sleep(600);
  const f2 = await nextMessage(a.room, 'gp:field', 4000);
  const at = (f, id) => f.standings.find((r) => r.id === id);
  const moved = Math.hypot(at(f2, 'ai-midori').x - at(f1, 'ai-midori').x, at(f2, 'ai-midori').z - at(f1, 'ai-midori').z);
  assert.ok(moved > 2 && moved < 40, `ミドリ moved ${moved.toFixed(1)}m between two samples`);
  const hit = TRACK.project(at(f2, 'ai-midori').x, at(f2, 'ai-midori').z);
  assert.ok(Math.abs(hit.offset) < TRACK.at(hit.s).w, 'and she is on the circuit, not in the sea');

  // Checkpoints: only the next one, only from where it is, only at a possible speed.
  const cps = TRACK.checkpoints;
  a.room.send('gp:cp', { cp: 4, s: cps[3].s });
  const skip = await nextMessage(a.room, 'gp:error');
  assert.equal(skip.reason, 'not next');
  assert.equal(skip.want, 1);
  a.room.send('gp:cp', { cp: 1, s: (cps[0].s + TRACK.length / 2) % TRACK.length });
  assert.equal((await nextMessage(a.room, 'gp:error')).reason, 'too far');
  a.room.send('gp:cp', { cp: 1, s: cps[0].s });
  assert.equal((await nextMessage(a.room, 'gp:cp')).cp, 1);
  a.room.send('gp:cp', { cp: 2, s: cps[1].s });
  assert.equal((await nextMessage(a.room, 'gp:error')).reason, 'too fast', 'nobody covers 54m in a heartbeat');

  // 📦 the boxes. A box is a question, the question's answer never leaves the room until
  // it has been answered, and a box a kart was nowhere near is not a box it drove through.
  const box = TRACK.items[0];
  a.room.send('gp:item', { box: box.id, s: (box.s + TRACK.length / 2) % TRACK.length });
  assert.equal((await nextMessage(a.room, 'gp:error')).reason, 'too far');
  a.room.send('gp:item', { box: box.id, s: box.s });
  const q = await nextMessage(a.room, 'gp:box');
  assert.equal(q.choices.length, 3);
  assert.ok(q.ja, 'a Japanese word to translate');
  assert.ok(!('answer' in q), 'and no answer in the message');
  // The same box again on the same lap is the same box, not another question.
  a.room.send('gp:item', { box: box.id, s: box.s });
  assert.ok(['too fast', 'already'].includes((await nextMessage(a.room, 'gp:error')).reason));
  a.room.send('gp:item', { pick: 'definitely-not-a-word' });
  const graded = await nextMessage(a.room, 'gp:boost');
  assert.equal(graded.ok, false);
  assert.ok(q.choices.includes(graded.answer), 'wrong, and now it tells you which one it was');
  assert.equal(graded.xp, 0);

  // Out. The room stops driving rivals for a race nobody is in.
  a.room.send('gp:leave', {});
  assert.equal((await nextMessage(a.room, 'gp:closed')).reason, 'left');
  await a.room.leave();
  await sleep(100);
});

test('きせかえ: the room owns the wallet, the wardrobe and what everyone else sees', async () => {
  const { WARDROBE } = await import('../src/game/wardrobe.js');
  const a = await join('Wear');
  const b = await join('Watcher');
  const red = WARDROBE.byId.get('cap-red');
  const navy = WARDROBE.byId.get('cap-navy');
  const glasses = WARDROBE.byId.get('glasses');

  // The list is the whole shop, locks and all: a child is meant to see the crown they
  // cannot buy yet, and to be told which kind of "no" it is.
  a.room.send('wear:list', {});
  const shop = await nextMessage(a.room, 'wear:shop');
  assert.equal(shop.items.length, WARDROBE.items.length);
  assert.deepEqual(shop.owned, []);
  assert.deepEqual(shop.worn, []);
  assert.equal(shop.items.find((i) => i.id === 'crown').locked, true, 'level 1 does not wear a crown');
  const purse = shop.coins;
  assert.ok(purse >= red.price + navy.price, `the day's login bonus should cover two caps, got ${purse}`);

  // Nothing is worn that was not bought, nothing that does not exist is sold, and a level
  // is not for sale however full the purse is.
  a.room.send('wear:put', { id: 'cap-red' });
  assert.equal((await nextMessage(a.room, 'wear:error')).reason, 'not yours');
  a.room.send('wear:buy', { id: 'sombrero' });
  assert.equal((await nextMessage(a.room, 'wear:error')).reason, 'no such item');
  a.room.send('wear:buy', { id: 'crown' });
  assert.equal((await nextMessage(a.room, 'wear:error')).reason, 'level too low');

  // Bought is charged, and bought is worn — a child who just paid for a hat should not be
  // asked a second question.
  a.room.send('wear:buy', { id: 'cap-red' });
  assert.equal((await nextMessage(a.room, 'wear:error')).reason, 'english first', 'a hat is asked for in English');
  const boughtP = nextMessage(a.room, 'wear:bought');
  await buyInEnglish(a.room, { shop: 'wear', id: 'cap-red' });
  const bought = await boughtP;
  assert.equal(bought.id, 'cap-red');
  assert.equal(bought.wallet.coins, purse - red.price, 'the price came out of the purse');
  assert.deepEqual(bought.worn, ['cap-red']);
  a.room.send('wear:buy', { id: 'cap-red' });
  assert.equal((await nextMessage(a.room, 'wear:error')).reason, 'already owned');

  // …and every other child's browser can see it, because the outfit rides in the avatar
  // string their remote players are already built from.
  const seen = await waitFor(() => {
    const p = b.room.state.players.get(a.room.sessionId);
    if (!p) return null;
    let av = null; try { av = JSON.parse(p.avatar); } catch { return null; }
    return (av.wear || []).length ? av : null;
  });
  assert.deepEqual(seen.wear, ['cap-red']);

  // A page may draw whatever it likes on its own screen; what it may not do is tell the
  // room it is wearing a crown.
  a.room.send('profile', { avatar: { id: 'mia', wear: ['crown', 'medal'] } });
  await sleep(200);
  const forged = JSON.parse(b.room.state.players.get(a.room.sessionId).avatar);
  assert.deepEqual(forged.wear, ['cap-red'], "the outfit is the room's, not the page's");

  // A second hat replaces the first rather than stacking, and only the second is on.
  const twoP = nextMessage(a.room, 'wear:bought');
  await buyInEnglish(a.room, { shop: 'wear', id: 'cap-navy' });
  const two = await twoP;
  assert.deepEqual(two.owned.sort(), ['cap-navy', 'cap-red']);
  assert.deepEqual(two.worn, ['cap-navy']);
  assert.equal(two.wallet.coins, purse - red.price - navy.price);

  // Two caps is the purse spent, and the purse is the room's arithmetic.
  assert.ok(two.wallet.coins < glasses.price, 'the rest of this test needs an empty purse');
  a.room.send('wear:buy', { id: 'glasses' });
  assert.equal((await nextMessage(a.room, 'wear:error')).reason, 'not enough coins');

  // Wearing what is already owned is free, and taking it off shows through the same way.
  a.room.send('wear:put', { id: 'cap-red' });
  assert.deepEqual((await nextMessage(a.room, 'wear:on')).worn, ['cap-red']);
  a.room.send('wear:put', { id: 'cap-red', off: true });
  assert.deepEqual((await nextMessage(a.room, 'wear:on')).worn, []);
  await waitFor(() => (JSON.parse(b.room.state.players.get(a.room.sessionId).avatar).wear || []).length === 0);

  // And the hat is still in the wardrobe tomorrow — owned, worn and paid for all survive
  // the round trip through the store.
  a.room.send('wear:put', { id: 'cap-navy' });
  await nextMessage(a.room, 'wear:on');
  const left = two.wallet.coins;
  await a.room.leave();
  await sleep(150);
  const again = await join('Wear');
  again.room.send('wear:list', {});
  const back = await nextMessage(again.room, 'wear:shop');
  assert.equal(back.coins, left, 'the coins spent on hats stayed spent');
  assert.deepEqual(back.owned.sort(), ['cap-navy', 'cap-red']);
  assert.deepEqual(back.worn, ['cap-navy']);
  // The class sees the outfit on the way back in, not only after the first purchase.
  const rejoined = await waitFor(() => {
    const p = b.room.state.players.get(again.room.sessionId);
    if (!p?.avatar) return null;
    try { return JSON.parse(p.avatar); } catch { return null; }
  });
  assert.deepEqual(rejoined.wear, ['cap-navy']);

  await again.room.leave();
  await b.room.leave();
  await sleep(100);
});

test('土地島: islands are bought in order at the office, for the price in land.json, and visited from the ferry', async () => {
  const { LAND } = await import('../src/game/land.js');
  const a = await join('Tochi');
  const at = (id) => { const sp = LAND.spotById.get(id); return [LAND.island.x + sp.x, LAND.island.z + sp.z]; };
  const stand = async (c, x, z) => {
    c.room.send('move', { s: LAND.id, x, z, r: 0, a: 'idle', t: 1 });
    await waitFor(() => { const p = c.room.state.players.get(c.room.sessionId); return p && Math.abs(p.x - x) < 0.01 && p.space === LAND.id; });
  };
  // Nothing from afar: the office, the ferry and the board are all places to stand.
  a.room.send('land:open', {});
  assert.equal((await nextMessage(a.room, 'land:error')).reason, 'too far');
  a.room.send('land:enter', {});
  assert.equal((await nextMessage(a.room, 'land:error')).reason, 'too far');
  // No island yet: the ferry has nowhere to go.
  await stand(a, ...at('ferry'));
  a.room.send('land:enter', {});
  assert.equal((await nextMessage(a.room, 'land:error')).reason, 'no island');
  // The office: the first island costs the first login bonus; the page sees the ladder.
  await stand(a, ...at('office'));
  a.room.send('land:open', {});
  const opened = await nextMessage(a.room, 'land:state');
  assert.equal(opened.tier, 0);
  assert.equal(opened.next.id, 'step1');
  assert.deepEqual(opened.next.looks.map((l) => l.id), ['sand', 'rock'], 'two looks at the first step');
  assert.equal(opened.tiers.length, 6);
  assert.equal(opened.tiers.flatMap((t) => t.looks).length, 12);
  const before = opened.wallet.coins;
  assert.ok(before >= opened.next.price, `day one covers the first step (coins=${before})`);
  // A look of a later step is not for sale yet, whatever the coins.
  a.room.send('land:buy', { look: 'grass' });
  assert.equal((await nextMessage(a.room, 'land:error')).reason, 'no such look');
  a.room.send('land:buy', { look: 'sand' });
  const bought = await nextMessage(a.room, 'land:bought');
  assert.equal(bought.tier, 1);
  assert.equal(bought.look, 'sand');
  assert.equal(bought.island.id, 'sand');
  assert.equal(bought.wallet.coins, before - opened.next.price, 'the room charged the price in land.json');
  // The second costs more than a first day has: refused, and nothing changes.
  a.room.send('land:buy', { look: 'lake' });
  const broke = await nextMessage(a.room, 'land:error');
  assert.equal(broke.reason, 'not enough coins');
  // A change of look: the same look is nothing, another step is a purchase, and the
  // other look of this step costs its restyle price — which a spent first day lacks.
  a.room.send('land:restyle', { look: 'sand' });
  assert.equal((await nextMessage(a.room, 'land:error')).reason, 'same look');
  a.room.send('land:restyle', { look: 'grass' });
  assert.equal((await nextMessage(a.room, 'land:error')).reason, 'no such look');
  a.room.send('land:restyle', { look: 'rock' });
  assert.equal((await nextMessage(a.room, 'land:error')).reason, 'not enough coins');
  assert.equal(LAND.lookById.get('rock').tier, 1);
  // The ferry now goes somewhere, and what it hands the page is the island to build.
  await stand(a, ...at('ferry'));
  a.room.send('land:enter', {});
  const isle = await nextMessage(a.room, 'land:island');
  assert.equal(isle.theme, 'sand');
  assert.equal(isle.owner, 'Tochi');
  assert.ok(isle.grid >= 8);
  // The board lists by name, never by tier, and counts the owners.
  await stand(a, ...at('board'));
  a.room.send('land:board', {});
  const board = await nextMessage(a.room, 'land:board');
  assert.ok(board.rows.some((r) => r.name === 'Tochi' && r.tier === 1 && r.look === 'sand'));
  assert.equal(board.me.tier, 1);
  assert.ok(board.owners >= 1);
  const names = board.rows.map((r) => r.name);
  assert.deepEqual(names, [...names].sort((x, y) => x.localeCompare(y, 'ja')), 'name order');
  // From the board, the boat goes to a classmate's island: the same payload the ferry
  // gives, with the owner's name, and nothing for a name that is not in the class.
  a.room.send('land:visit', { name: 'Tochi' });
  const mine = await nextMessage(a.room, 'land:island');
  assert.equal(mine.owner, 'Tochi'); assert.equal(mine.theme, 'sand'); assert.equal(mine.visiting, false);
  a.room.send('land:visit', { name: 'Nobody Here' });
  assert.equal((await nextMessage(a.room, 'land:error')).reason, 'no such child');
  const b = await join('Umi');
  await stand(b, ...at('board'));
  b.room.send('land:visit', { name: 'Tochi' });
  const theirs = await nextMessage(b.room, 'land:island');
  assert.equal(theirs.owner, 'Tochi'); assert.equal(theirs.visiting, true); assert.equal(theirs.grid, mine.grid);
  b.room.send('land:visit', { name: 'Umi' });
  const none = await nextMessage(b.room, 'land:error');
  assert.equal(none.reason, 'no island'); assert.equal(none.name, 'Umi');
  await b.room.leave();
  // The tier survives a reconnect: it is in the record, not in the socket.
  await a.room.leave();
  const back = await join('Tochi');
  await stand(back, ...at('office'));
  back.room.send('land:open', {});
  assert.equal((await nextMessage(back.room, 'land:state')).tier, 1, 'the island is still theirs');
  await back.room.leave();
});

test('ぼくじょう島: every job is a question, the answer is judged here, and the farm grows only on a right one', async () => {
  const { FARM, farmDay } = await import('../src/game/farm.js');
  const a = await join('Noa');
  const at = (id) => { const sp = FARM.spotById.get(id); return [FARM.island.x + sp.x, FARM.island.z + sp.z]; };
  const stand = async (x, z, space = FARM.id) => {
    a.room.send('move', { s: space, x, z, r: 0, a: 'idle', t: 1 });
    await waitFor(() => { const p = a.room.state.players.get(a.room.sessionId); return Math.abs(p.x - x) < 0.01 && p.space === space; });
  };
  // Give Mio some coins the honest way: the room's own award path, as a test fixture.
  const priv = [...a.room.state.players.keys()];
  assert.ok(priv.length);
  // A peek works from anywhere (it draws the field on arrival); opening a building does not.
  a.room.send('farm:peek', {});
  const peek = await nextMessage(a.room, 'farm:state');
  assert.equal(peek.farm.plots.length, FARM.plotCount);
  assert.equal(peek.farm.pending, null);
  a.room.send('farm:open', { spot: 'house' });
  const far = await nextMessage(a.room, 'farm:error');
  assert.equal(far.reason, 'too far');
  // In the shop: buying is a sentence to put in order; the answer is not in the ask.
  await stand(...at('seeds'));
  a.room.send('farm:open', { spot: 'seeds' });
  const opened = await nextMessage(a.room, 'farm:state');
  assert.equal(opened.spot, 'seeds');
  assert.ok(opened.farm.catalog.seeds.length >= 4);
  // Buying five bags of the cheapest open seed: a sentence to put in order. The test
  // knows the template (farm-bank.json) the way a child knows the shop's phrase; the
  // wire carries only the shuffled cards.
  const { BANK } = await import('../src/game/farm.js');
  const seed = opened.farm.catalog.seeds.filter((c) => !c.locked).sort((x, y) => x.seed - y.seed)[0];
  const before = opened.wallet.coins;
  assert.ok(before >= seed.seed * 5, 'the login bonus covers five bags');
  a.room.send('farm:act', { act: 'buy', spot: 'seeds', params: { item: seed.id, qty: 5 } });
  const buyAsk = await nextMessage(a.room, 'farm:ask');
  assert.equal(buyAsk.kind, 'order');
  assert.ok(!('answer' in buyAsk) && !('effect' in buyAsk));
  // The plural the shop uses (farm.js): "tomatoes", "cherries", "turnips". The cheapest
  // seed changes with the season, so the test cannot hard-code an "s".
  const pluralOf = (w) => (/(sh|ch|s|x|z|o)$/i.test(w) && !/photo$/i.test(w) ? `${w}es` : /[^aeiou]y$/i.test(w) ? `${w.slice(0, -1)}ies` : `${w}s`);
  const sentence = `Five ${pluralOf(seed.en)}, please.`;
  assert.deepEqual([...buyAsk.tokens].sort(), sentence.split(' ').sort(), 'the cards are the sentence, shuffled');
  a.room.send('farm:answer', { qid: buyAsk.id, answer: sentence.split(' ') });
  const bought = await nextMessage(a.room, 'farm:result');
  assert.equal(bought.correct, true);
  assert.equal(bought.farm.seeds[seed.id], 5);
  assert.equal(bought.wallet.coins, before - seed.seed * 5, 'the room charged the price in farm.json');
  assert.ok(bought.farm.dex.includes(seed.en));
  // Now the purse cannot cover the cow: the room says so before asking anything.
  a.room.send('farm:act', { act: 'buy', spot: 'seeds', params: { item: 'chicken' } });
  const broke = await nextMessage(a.room, 'farm:error');
  assert.equal(broke.reason, 'not enough coins');
  // 2026-10: field work is done standing on the field. From the shop it is "too far";
  // from a plot the question comes, and the greenhouse still works as before.
  const field = FARM.placeById.get('field');
  a.room.send('farm:act', { act: 'plant', spot: 'field', params: { plot: 0, crop: seed.id } });
  assert.equal((await nextMessage(a.room, 'farm:error')).reason, 'too far', 'the field is a place to stand, not a menu');
  await stand(field.wx, field.wz);
  a.room.send('farm:open', { spot: 'field' });
  assert.equal((await nextMessage(a.room, 'farm:state')).spot, 'field');
  a.room.send('farm:act', { act: 'plant', spot: 'field', params: { plot: 0, crop: seed.id } });
  const plantAsk = await nextMessage(a.room, 'farm:ask');
  assert.equal(plantAsk.kind, 'word');
  a.room.send('farm:answer', { qid: plantAsk.id, answer: seed.en });
  const planted = await nextMessage(a.room, 'farm:result');
  assert.equal(planted.correct, true);
  assert.equal(planted.farm.plots[0]?.crop, seed.id, 'planted from the field itself');
  assert.equal(planted.farm.seeds[seed.id], 4);
  await stand(...at('seeds'));
  // Talking costs nothing and pays a heart. Wrong reply: no heart, the answer shown.
  a.room.send('farm:act', { act: 'talk', spot: 'seeds', params: {} });
  const ask = await nextMessage(a.room, 'farm:ask');
  assert.equal(ask.kind, 'reply');
  assert.ok(ask.choices.length === 4 && !('answer' in ask) && !('effect' in ask));
  a.room.send('farm:answer', { qid: ask.id, answer: '???' });
  const wrong = await nextMessage(a.room, 'farm:result');
  assert.equal(wrong.correct, false);
  assert.ok(ask.choices.includes(wrong.answer), 'the answer is one of the choices, and is revealed after');
  assert.equal(wrong.farm.hearts.seeds, undefined);
  assert.equal(wrong.xp, 0);
  // A stale question id is refused; the right answer to a fresh one is a heart and XP.
  a.room.send('farm:answer', { qid: ask.id, answer: wrong.answer });
  assert.equal((await nextMessage(a.room, 'farm:error')).reason, 'no question');
  a.room.send('farm:act', { act: 'talk', spot: 'seeds', params: {} });
  const ask2 = await nextMessage(a.room, 'farm:ask');
  // The page cannot know the answer; this test runs beside the bank and may look the
  // line up — exactly what a page can never do.
  // 村人の たんじょう日には たんじょう日の 1 行に なる（日付で かわる）。
  const line = [...BANK.talk, BANK.birthday].find((x) => x && ask2.prompt.en.includes(`"${x.says}"`));
  assert.ok(line && ask2.choices.includes(line.a), 'the villager\'s line is from the bank and its reply is among the choices');
  a.room.send('farm:answer', { qid: ask2.id, answer: line.a });
  const right = await nextMessage(a.room, 'farm:result');
  assert.equal(right.correct, true);
  assert.equal(right.farm.hearts.seeds, line === BANK.birthday ? 2 : 1, 'one heart, two on the villager\'s birthday');
  assert.ok(right.xp > 0);
  assert.equal(right.farm.talked.seeds, true);
  a.room.send('farm:act', { act: 'talk', spot: 'seeds', params: {} });
  assert.equal((await nextMessage(a.room, 'farm:error')).reason, 'already talked');
  // The field's jobs are refused from the shop, even with the right id.
  a.room.send('farm:act', { act: 'water', spot: 'house', params: {} });
  const notHere = await nextMessage(a.room, 'farm:error');
  assert.equal(notHere.reason, 'too far');
  assert.equal(notHere.spot, 'house');
  // The farm survives a save: the record carries it, and farm_coins is a column.
  await stand(...at('house'));
  a.room.send('farm:open', { spot: 'house' });
  const house = await nextMessage(a.room, 'farm:state');
  assert.equal(house.farm.hearts.seeds, right.farm.hearts.seeds, 'hearts survive the reopen (2 on the villager\'s birthday)');
  assert.equal(house.farm.day, farmDay());
  await a.room.leave();
  await sleep(150);
});

test('じぶんの いえ（メインの島）: the house on the main island is the same room, entered there and nowhere else nearby', async () => {
  const { MAIN_HOME, TOWN_ISLAND } = await import('../src/game/town.js');
  const a = await join('Homer');
  const me = () => a.room.state.players.get(a.room.sessionId);
  const stand = async (x, z, space) => {
    a.room.send('move', { s: space, x, z, r: 0, a: 'idle', t: 1 });
    await waitFor(() => Math.abs(me().x - x) < 0.01 && me().space === space);
  };
  const home = MAIN_HOME.spot;
  // メインの島の どこか（スタートの あたり）では 入れない。
  await stand(home.wx + 12, home.wz + 20, 'main');
  a.room.send('room:enter', {});
  assert.equal((await nextMessage(a.room, 'room:error')).reason, 'too far');
  // 同じ 座標でも ほかの 島に いる なら 入れない。
  await stand(home.wx, home.wz, 'willow');
  a.room.send('room:enter', {});
  assert.equal((await nextMessage(a.room, 'room:error')).reason, 'too far');
  // へやの 外では 置けない（いえの 前に 立って いても）。
  await stand(home.wx, home.wz, 'main');
  a.room.send('room:place', { f: 'chair', x: 2, z: 2, r: 0 });
  assert.equal((await nextMessage(a.room, 'room:error')).reason, 'not inside');
  // いえの 戸口：はじめの かぐが 置いて ある へや。
  a.room.send('room:enter', {});
  const room = await nextMessage(a.room, 'room:state');
  assert.equal(room.tier, 1);
  assert.deepEqual(room.furniture.map((p) => p.f).sort(), ['bed', 'chair', 'pc', 'plant', 'rug', 'table']);
  // 中で もようがえ：かたづける → むきを かえて べつの ところに 置く。買って いない ものは 置けない。
  await stand(0, 2.6, 'in:room');
  a.room.send('room:remove', { x: -3, z: -2 });       // ベッドの どの マスでも
  const gone = await nextMessage(a.room, 'room:removed');
  assert.equal(gone.f, 'bed');
  assert.equal(gone.used, 5);
  a.room.send('room:place', { f: 'bed', x: 1, z: 0, r: 1 });
  const put = await nextMessage(a.room, 'room:placed');
  assert.deepEqual([put.f, put.x, put.z, put.r, put.used], ['bed', 1, 0, 1, 6]);
  a.room.send('room:place', { f: 'piano', x: -4, z: 2, r: 0 });
  assert.equal((await nextMessage(a.room, 'room:error')).reason, 'not bought');
  // ぜんぶ かたづけて 出て、入りなおしても かぐは もどって こない（1 回だけ）。もって いる ことは かわらない。
  for (const [x, z] of [[1, 0], [1, -4], [1, -3], [3, -4], [-1, -1], [0, -4]]) {
    a.room.send('room:remove', { x, z });
    await nextMessage(a.room, 'room:removed');
  }
  await a.room.leave();
  await sleep(100);
  const b = await join('Homer');
  b.room.send('move', { s: 'main', x: home.wx, z: home.wz, r: 0, a: 'idle', t: 1 });
  await waitFor(() => b.room.state.players.get(b.room.sessionId).space === 'main');
  b.room.send('room:enter', {});
  const later = await nextMessage(b.room, 'room:state');
  assert.deepEqual(later.furniture, [], 'the starter set is given once');
  assert.deepEqual(later.owned.sort(), ['bed', 'chair', 'pc', 'plant', 'rug', 'table']);
  // まちづくり島の 入口も いままでどおり 同じ へや。
  const door = TOWN_ISLAND.spotById.get('door');
  b.room.send('move', { s: TOWN_ISLAND.id, x: door.wx, z: door.wz, r: 0, a: 'idle', t: 1 });
  await waitFor(() => b.room.state.players.get(b.room.sessionId).space === TOWN_ISLAND.id);
  b.room.send('room:enter', {});
  assert.deepEqual((await nextMessage(b.room, 'room:state')).furniture, []);
  await b.room.leave();
  await sleep(100);
});

// パソコンの オンライン ショップ（2026-11）：かぐは かぐ屋の 前か、じぶんの へやの 中で 買える。ほかの 場所からは 買えない。
test('オンライン ショップ：じぶんの へやの 中から かぐを 買える・ほかの 場所からは 買えない', async () => {
  const { TOWN_ISLAND, PROPS } = await import('../src/game/town.js');
  const a = await join('Shopper');
  const kagu = TOWN_ISLAND.spotById.get('furniture');
  const stand = async (x, z, space) => {
    a.room.send('move', { s: space, x, z, r: 0, a: 'idle', t: 1 });
    await waitFor(() => { const p = a.room.state.players.get(a.room.sessionId); return Math.abs(p.x - x) < 0.01 && p.space === space; });
  };
  const coins = a.welcome.wallet.coins;
  const cheap = [...PROPS.values()].filter((f) => f.price > 0 && f.price <= coins && !['rug', 'plant', 'table', 'bed'].includes(f.id)).sort((x, y) => x.price - y.price)[0];
  assert.ok(cheap, 'there is something a new child can afford');
  // へやにも かぐ屋にも いない：買えない（メインの島・まちづくり島の はなれた ところ・ひろば）。
  for (const [x, z, space] of [[0, 0, 'main'], [kagu.wx + 20, kagu.wz, TOWN_ISLAND.id], [0, 0, 'in:plaza'], [0, 0, 'in:room.someone']]) {
    await stand(x, z, space);
    a.room.send('prop:buy', { id: cheap.id });
    assert.equal((await nextMessage(a.room, 'prop:error')).reason, 'too far', `not from ${space}`);
  }
  // じぶんの へやの 中：買える。コインは 部屋が とる。
  await stand(0, 0, 'in:room');
  a.room.send('prop:buy', { id: cheap.id });
  const got = await nextMessage(a.room, 'prop:bought');
  assert.equal(got.id, cheap.id);
  assert.equal(got.wallet.coins, coins - cheap.price);
  assert.ok(got.owned.includes(cheap.id));
  assert.equal(got.price, cheap.price);
  assert.match(cheap.id, /^[a-z_]+-[a-z]+$/, 'the cheapest thing is one of the generated pieces');
  // 買った ものは すぐ 置ける。
  a.room.send('room:place', { f: cheap.id, x: 2, z: 1, r: 0 });
  assert.equal((await nextMessage(a.room, 'room:placed')).f, cheap.id);
  // へやの 中でも いつもの きまり：2 回は 買えない・コインが たりない・ない かぐ。
  a.room.send('prop:buy', { id: cheap.id });
  assert.equal((await nextMessage(a.room, 'prop:error')).reason, 'already yours');
  a.room.send('prop:buy', { id: 'bed_king' });
  const poor = await nextMessage(a.room, 'prop:error');
  assert.equal(poor.reason, 'not enough coins');
  assert.equal(poor.need, 3000);
  a.room.send('prop:buy', { id: 'throne' });
  assert.equal((await nextMessage(a.room, 'prop:error')).reason, 'no such furniture');
  // パソコンは はじめから へやに 1 台。
  a.room.send('move', { s: 'main', x: 0, z: 0, r: 0, a: 'idle', t: 2 });
  await a.room.leave();
  await sleep(100);
});
