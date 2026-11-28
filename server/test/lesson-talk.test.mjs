// U-Speak島の 会話（Emma・Oliver・Luna・Finn・カフェの Mia）：部屋が 出して 部屋が はかる 4 たく。
//
// 見る こと：まちがいの 選択肢は 答えと ちがう 完全な 文で 訳つき・ならべる 順は 毎回 ちがう（部屋が まぜて おぼえる）・
// なまえは 子どもの なまえ（へんな 文字でも こわれない）・マイクの 聞きとりは 言いかえを 通し、まちがいの 文に 近ければ ×・
// マイクで 正解すると えらんだ ときと 同じ XP で、学習ログは speaking。
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';

process.env.STORE_BACKEND = 'memory';
process.env.TEACHER_KEY = 'testkey12345';
process.env.LOG_LEVEL = 'error';
process.env.ANSWER_MIN_INTERVAL_MS = '0';
process.env.CALLS_NEED_TEACHER = 'off';

const L = await import('../../client/dist/lesson-data.js');
const { ask, judgeHeard, spokenForm, stepAt } = await import('../src/game/lesson-talk.js');
const { REWARDS } = await import('../src/game/progression.js');
const { startServer } = await import('../src/index.js');
const { Client } = await import('colyseus.js');

const ALL = [...L.WILLOW_LESSONS.map((l, i) => [String(i), l]), ...Object.entries(L.INDOOR_TALKS)];

test('まちがいの 選択肢：答えと ちがう・大文字で はじまり . ! ? で おわる 文・訳つき・2〜3 こ', () => {
  assert.deepEqual(L.checkLessons(), []);
  const flat = (s) => s.toLowerCase().replace(/[^a-z{} ]+/g, '').trim();
  for (const [id, l] of ALL) {
    l.steps.forEach((s, i) => {
      assert.ok(s.say && s.ja, `${id}:${i} prompt + ja`);
      assert.ok(s.answer.en && s.answer.ja, `${id}:${i} answer + ja`);
      assert.ok(s.wrong.length >= 2 && s.wrong.length <= 3, `${id}:${i} 2-3 distractors`);
      for (const w of s.wrong) {
        assert.notEqual(flat(w.en), flat(s.answer.en), `${id}:${i} "${w.en}" differs from the answer`);
        assert.match(w.en, /^[A-Z].*[.!?]$/, `${id}:${i} "${w.en}" is a complete sentence`);
        assert.ok(w.ja && !/[A-Za-z]{4,}/.test(w.ja.replace(/U-Speak|Sweet Cloud/g, '')), `${id}:${i} "${w.en}" has a Japanese meaning`);
      }
      // まちがいどうしも ちがう。
      assert.equal(new Set(s.wrong.map((w) => flat(w.en))).size, s.wrong.length);
    });
  }
  // こわれた データは 見つかる。
  const broken = [['x', { name: 'X', steps: [{ say: 'Hi!', ja: 'やあ', answer: { en: 'Hello.', ja: 'こんにちは' }, wrong: [{ en: 'hello.', ja: 'x' }, { en: 'apple', ja: 'りんご' }] }] }]];
  const bad = L.checkLessons(broken);
  assert.ok(bad.some((b) => /repeats/.test(b)) && bad.some((b) => /complete sentence/.test(b)), bad.join('|'));
});

test('「なまえは？」の 答えは 子どもの なまえ、まちがいは ほかの 文（なまえ だけ ちがう 文では ない）', () => {
  const s = L.WILLOW_LESSONS[0].steps[0];
  assert.ok(s.answer.en.includes('{name}'));
  for (const w of s.wrong) assert.ok(!w.en.includes('{name}') && !/name/i.test(w.en), w.en);
  const out = ask('0', 0, 'Haruto', () => 0.3);
  assert.ok(out.payload.options.some((o) => o.en === 'My name is Haruto.'));
  assert.equal(out.payload.name, 'Haruto');
  // NPC も なまえで よぶ。
  assert.equal(ask('0', 1, 'Haruto').payload.say, 'Nice to meet you, Haruto! How are you?');
});

test('なまえの 入れかえ：HTML・$&・{name}・見えない 文字でも こわれない', () => {
  assert.equal(L.fillName('My name is {name}.', 'Mia'), 'My name is Mia.');
  assert.equal(L.fillName('My name is {name}.', '$&'), 'My name is $&.');
  const evil = L.fillName('Hi, {name}!', '<img src=x onerror=alert(1)>');
  assert.ok(!/[<>]/.test(evil), evil);
  assert.ok(!L.fillName('{name}', '{name}{name}').includes('{'));
  assert.equal(L.fillName('{name}', 'A​B\u0000C'), 'ABC');
  assert.equal(L.fillName('{name}', '   '), L.NAME_FALLBACK);
  assert.equal(L.fillName('{name}', 'あいうえおかきくけこさしすせそたちつ').length, 16);
  assert.equal(L.fillName('{name}', 'ゆうと'), 'ゆうと');
  const p = ask('0', 0, '<b>Ken</b>').payload;
  for (const o of [p.say, p.ja, ...p.options.map((x) => x.en + x.ja)]) assert.ok(!/[<>{}]/.test(o), o);
});

test('ならべる 順は 毎回 ちがう（ただしい へんじの 場所も うごく）', () => {
  const where = new Set(); const orders = new Set();
  for (let i = 0; i < 80; i += 1) {
    const out = ask('1', 0, 'Ken');
    orders.add(out.order.join(''));
    where.add(out.order.indexOf(0));
    assert.deepEqual([...out.order].sort(), [0, 1, 2, 3]);
    const right = out.payload.options[out.order.indexOf(0)];
    assert.equal(right.en, 'I’d like a croissant, please.');
  }
  assert.ok(orders.size >= 6, `orders ${orders.size}`);
  assert.equal(where.size, 4, 'the right answer turns up in every position');
  // 決まった 乱数なら 決まった 順（部屋は Math.random）。
  assert.deepEqual(ask('1', 0, 'Ken', () => 0).order, ask('1', 0, 'Ken', () => 0).order);
});

test('マイク：言いかえ・縮めた 形・数字・ちいさな 聞きまちがいは 通る、まちがいの 文と ほかの 答えは ×', () => {
  const at = (id, i) => stepAt(id, i).step;
  const ok = (id, i, heard, name = 'Haruto', level = 'normal') => judgeHeard(at(id, i), name, heard, level).correct;
  // なまえ（英語の なまえ・聞きとりで くずれた なまえ・日本語の なまえ）
  assert.equal(ok('0', 0, 'My name is Haruto'), true);
  assert.equal(ok('0', 0, "my name's Haruto"), true);
  assert.equal(ok('0', 0, 'I am Haruto'), true);
  assert.equal(ok('0', 0, 'my name is ha root oh'.replace('ha root oh', 'harooto'), 'Haruto'), true, 'a mis-heard name still counts');
  assert.equal(ok('0', 0, 'my name is yuto', 'ゆうと'), true, 'a Japanese name the recogniser spells in Latin');
  assert.equal(ok('0', 0, "I'm fine"), false, 'not an answer to "what is your name"');
  assert.equal(ok('0', 0, "I'm ten years old"), false);
  assert.equal(ok('0', 0, 'I like apples'), false);
  assert.equal(ok('0', 0, ''), false);
  // 縮めた 形 と のばした 形
  assert.equal(ok('0', 1, 'I am fine thank you'), true);
  assert.equal(ok('0', 1, 'fine thanks'), false, 'not in the accept list and too far');
  assert.equal(ok('0', 1, 'fine thank you'), true);
  assert.equal(ok('1', 0, 'I would like a croissant please'), true);
  assert.equal(ok('1', 0, 'I like croissants'), false, 'the distractor');
  // 道：右と 左は 1 語しか ちがわないが、まちがいの 文の ほうが 近いので ×
  assert.equal(ok('2', 1, 'OK go straight and turn right'), true);
  assert.equal(ok('2', 1, 'okay go straight and turn right'), true);
  assert.equal(ok('2', 1, 'OK go straight and turn left'), false);
  // 時間：数字で 聞きとっても 通る。ちがう 時間は ×
  assert.equal(ok('2', 2, "at 5 o'clock thank you"), true);
  assert.equal(ok('2', 2, "at nine o'clock thank you"), false);
  // はんたいの 意味（打ち消し）は 言いかえに しない
  assert.equal(ok('3', 2, "that doesn't sound great"), false);
  // カフェ
  assert.equal(ok('cafe', 0, "I'd like a piece of cake please"), true);
  assert.equal(ok('cafe', 0, "I'd like a hamburger please"), false);
  // おしい は おしいと 言う（通しは しない）
  assert.equal(ok('3', 1, 'wow it is cute'), true, 'one lost word in five is still the sentence');
  const close = judgeHeard(at('3', 1), 'Ken', 'it is cute', 'normal');
  assert.equal(close.correct, false);
  assert.equal(close.close, true);
  assert.equal(spokenForm("I'm 5"), 'i am five');
  // やさしい（先生が きめる）では 冠詞・please が ぬけても 通る
  assert.equal(ok('1', 1, 'orange juice'), true);
  assert.equal(ok('cafe', 1, 'yes a cup of tea', 'Ken', 'strict'), false);
  assert.equal(ok('cafe', 1, 'yes a cup of tea', 'Ken', 'easy'), true);
});

// ---- 部屋 ----
let server; let url;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const nextMessage = (room, type, ms = 4000) => new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error(`no ${type}`)), ms);
  const off = room.onMessage(type, (m) => { clearTimeout(timer); off(); resolve(m); });
});
const join = async (name) => {
  const room = await new Client(url).joinOrCreate('class', { classCode: 'talk-1', name });
  room.onMessage('*', () => {});
  await nextMessage(room, 'welcome');
  return room;
};
const askRoom = async (room, lesson, step) => { room.send('lesson:ask', { lesson, step }); return nextMessage(room, 'lesson:ask'); };
const answer = async (room, msg) => { room.send('answer', msg); return nextMessage(room, 'answer:result'); };
before(async () => { server = await startServer({ port: 0 }); url = `ws://127.0.0.1:${server.server.address().port}`; });
after(async () => { await server.shutdown('test'); });

test('部屋：なまえ入りの ターンを まぜて 出し、ならべた 番号で はかる。出して いない ターンには 答えられない', async () => {
  const room = await join('Sora');
  const r0 = await answer(room, { q: 'lesson:0:0', c: 0 });
  assert.equal(r0.ok, false);
  assert.equal(r0.error, 'not asked');
  const m = await askRoom(room, '0', 0);
  assert.equal(m.ok, true);
  assert.equal(m.q, 'lesson:0:0');
  assert.equal(m.who, 'Emma');
  assert.equal(m.options.length, 4);
  const right = m.options.findIndex((o) => o.en === 'My name is Sora.');
  assert.ok(right >= 0, JSON.stringify(m.options));
  assert.equal(m.options[right].ja, 'わたしの なまえは Sora です。');
  assert.equal(typeof m.order, 'undefined', 'the order stays in the room');
  const wrong = (right + 1) % 4;
  let r = await answer(room, { q: 'lesson:0:0', c: wrong });
  assert.equal(r.ok, true); assert.equal(r.correct, false); assert.equal(r.xp, 0);
  r = await answer(room, { q: 'lesson:0:0', c: right });
  assert.equal(r.correct, true); assert.equal(r.xp, REWARDS.lesson.xp);
  // 1 ターンは 1 回だけ ○（もう いちど 送っても XP は 出ない）。
  r = await answer(room, { q: 'lesson:0:0', c: right });
  assert.equal(r.ok, false); assert.equal(r.error, 'not asked');
  // しらない ターン
  room.send('lesson:ask', { lesson: 'nope', step: 0 });
  const bad = await nextMessage(room, 'lesson:ask');
  assert.equal(bad.ok, false);
  await room.leave();
});

test('部屋：順は 出す たびに かわる', async () => {
  const room = await join('Riku');
  const seen = new Set();
  for (let i = 0; i < 12; i += 1) {
    const m = await askRoom(room, 'cafe', 0);
    seen.add(m.options.findIndex((o) => /piece of cake/.test(o.en)));
    await sleep(160);
  }
  assert.ok(seen.size >= 2, `the right answer moved: ${[...seen]}`);
  await room.leave();
});

test('部屋：マイクで 正解 ＝ えらんだ ときと 同じ XP、学習ログは speaking、光らせる 場所も かえす', async () => {
  const room = await join('Mio');
  let m = await askRoom(room, '2', 1);
  const right = m.options.findIndex((o) => /turn right\.$/.test(o.en));
  let r = await answer(room, { q: 'lesson:2:1', said: 'OK go straight and turn left' });
  assert.equal(r.ok, true); assert.equal(r.correct, false); assert.equal(r.heard, 'OK go straight and turn left');
  assert.equal(r.pick, undefined, 'a wrong try does not give the answer away');
  r = await answer(room, { q: 'lesson:2:1', said: 'okay go straight and turn right' });
  assert.equal(r.correct, true); assert.equal(r.xp, REWARDS.lesson.xp); assert.equal(r.pick, right);
  await sleep(100);
  const rows = server.store.data.learning.filter((row) => row[2] === 'Mio');
  assert.deepEqual(rows.map((row) => [row[3], row[4], row[6]]), [['lesson:2:1', 'speaking', 0], ['lesson:2:1', 'speaking', 1]]);
  assert.match(rows[1][5], /^said:okay go straight/);
  // なまえは マイクでも（たずねるのは 0.15 秒に 1 回まで）
  await sleep(200);
  m = await askRoom(room, '0', 0);
  r = await answer(room, { q: 'lesson:0:0', said: 'my name is Mio' });
  assert.equal(r.correct, true, JSON.stringify(r));
  assert.equal(m.options[r.pick].en, 'My name is Mio.');
  await room.leave();
});

// ---- 会話の おわりの おれい（報酬の 設計書 3）----
// 1 回の 会話を おわらせる。wrong = まちがえる ターン、peek = じぶんで いみを 見た ターン。
async function runLesson(room, id, { wrong = [], peek = [] } = {}) {
  const lesson = L.lessonOf(id);
  let last = null;
  for (let s = 0; s < lesson.steps.length; s += 1) {
    await sleep(170);
    const m = await askRoom(room, String(id), s);
    const want = L.fillName(lesson.steps[s].answer.en, m.name);
    const right = m.options.findIndex((o) => o.en === want);
    if (wrong.includes(s)) { const r = await answer(room, { q: m.q, c: (right + 1) % m.options.length }); assert.equal(r.correct, false); }
    last = await answer(room, { q: m.q, c: right, ...(peek.includes(s) ? { m: 1 } : {}) });
    assert.equal(last.correct, true);
  }
  return last;
}

test('おれい：ぜんぶ 答えると 住民が もの（たべもの・かぐ）を くれる。1 人 1 日 1 回・記録に のこる', async () => {
  const { THANKS } = await import('../src/game/lesson-talk.js');
  const room = await join('Hina');
  // Oliver（パンや）：まちがい 0 → ドーナツ
  let r = await runLesson(room, 1);
  assert.equal(r.thanks?.gift?.kind, 'food', JSON.stringify(r.thanks));
  assert.equal(r.thanks.gift.id, THANKS[1][0].split(':')[1]);
  assert.ok(r.thanks.gift.en && r.thanks.gift.ja);
  room.send('bag:get', {});
  const bag = await nextMessage(room, 'bag:state');
  assert.ok(JSON.stringify(bag).includes(`"${r.thanks.gift.id}"`), 'the present is in the bag');
  // 同じ 日に もう 1 回：おれいは なし（XP は いつもどおり）
  r = await runLesson(room, 1);
  assert.deepEqual(r.thanks, { none: 'today' });
  assert.equal(r.xp, REWARDS.lesson.xp);
  // Emma：はじめては かぐ（クッション）。ひとつ まちがえても（1 回まで）もらえる
  r = await runLesson(room, 0, { wrong: [1] });
  assert.equal(r.thanks?.gift?.kind, 'furniture');
  assert.equal(r.thanks.gift.id, 'cushion');
  assert.ok(r.thanks.gift.item?.shape, 'the page gets the shape to draw it');
  await sleep(100);
  const rows = server.store.data.coins.filter((row) => row[2] === 'Hina' && row[3] === 'gift');
  assert.deepEqual(rows.map((row) => [row[4], row[6]]), [[`food:${THANKS[1][0].split(':')[1]}`, 0], ['furniture:cushion', 0]]);
  await room.leave();
  await sleep(200);
  const rec = await server.store.loadPlayer('talk-1', 'Hina');
  assert.match(rec.thanks_json, /"0":"\d{4}-\d{2}-\d{2}"/, 'the day is saved, so leaving and coming back does not give it again');
  const back = await join('Hina');
  const again = await runLesson(back, 0);
  assert.deepEqual(again.thanks, { none: 'today' });
  await back.leave();
});

test('おれい：読まずに 当てた（2 回 まちがえた・いみを 見て まちがえた）・とちゅうからの 会話には 出ない', async () => {
  const room = await join('Yuma');
  let r = await runLesson(room, 3, { wrong: [0, 2] });
  assert.deepEqual(r.thanks, { none: 'slips' });
  r = await runLesson(room, 'cafe', { wrong: [0], peek: [2] });
  assert.deepEqual(r.thanks, { none: 'slips' }, 'peeking at the meaning counts like a slip');
  // いみを 見ても まちがえて いなければ 1 回は よい
  r = await runLesson(room, 'cafe', { peek: [1] });
  assert.equal(r.thanks?.gift?.id, 'cake');
  // とちゅうの ターンから はじめた 会話
  await sleep(170);
  let m = await askRoom(room, '2', 1);
  let x = await answer(room, { q: m.q, c: m.options.findIndex((o) => /turn right\.$/.test(o.en)) });
  await sleep(170);
  m = await askRoom(room, '2', 2);
  x = await answer(room, { q: m.q, c: m.options.findIndex((o) => /^At five/.test(o.en)) });
  assert.equal(x.correct, true);
  assert.deepEqual(x.thanks, { none: 'broken' });
  await room.leave();
});
