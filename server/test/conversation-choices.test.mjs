// ゲームの 中の「会話の 4 たく」（あいての ことばに なんて こたえる？）を ぜんぶ 見る。
//
// あつかう データ（会話の 4 たくを 足したら ここの SOURCES に 1 行）：
//   - client/dist/lesson-data.js … U-Speak島の Emma・Oliver・Luna・Finn と カフェの Mia（部屋が 出して はかる）
//   - server/src/game/villager-talk.js … 住民との まいにちの へんじ・ハートイベント・たんじょうび・おぼえた ことを 言う
//   - server/src/game/farm-bank.json … ぼくじょう島の 村の 人との 会話（talk）・おまつり（festival）・たんじょうび（birthday）
// 落とす もの：(a) 答えと 同じ まちがい、(b) ばかげた・こわれた 英語（"I am a bread." など）、(c) いみ（日本語）が ない、
// (d) 画面が 日本語を さいしょから 出して いる。ほかに、ぜんぶの データファイルに ばかげた 文が のこって いないかも 見る。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const L = await import('../../client/dist/lesson-data.js');
const V = await import('../src/game/villager-talk.js');
const farmBank = JSON.parse(readFileSync(root + 'server/src/game/farm-bank.json', 'utf8'));

// 1 つの 会話の ターン ＝ { where, says, saysJa, answer:{en,ja}, wrong:[{en,ja}] }
function turns() {
  const out = [];
  for (const [id, l] of [...L.WILLOW_LESSONS.map((x, i) => [String(i), x]), ...Object.entries(L.INDOOR_TALKS)]) {
    l.steps.forEach((s, i) => out.push({ where: `lesson-data.js ${l.name} ${id}:${i}`, says: s.say, saysJa: s.ja, answer: s.answer, wrong: s.wrong, full: true }));
  }
  const farm = (r, where) => out.push({
    where: `farm-bank.json ${where} "${r.says}"`, says: r.says, saysJa: r.ja,
    answer: { en: r.a, ja: farmBank.replyJa?.[r.a] }, wrong: r.d.map((d) => ({ en: d, ja: farmBank.replyJa?.[d] })), full: false,
  });
  for (const r of farmBank.talk) farm(r, 'talk');
  for (const [id, lines] of Object.entries(farmBank.festival)) for (const r of lines) farm(r, `festival ${id}`);
  farm(farmBank.birthday, 'birthday');
  // 住民との まいにちの へんじ（villager-talk.js）：まいにち・おぼえる 質問（正しい ものは どれも）・おぼえた ことを 言う・ハートイベント・たんじょうび。
  const vt = (l, where) => {
    const answers = l.memory ? l.memory.valid : [l.answer];
    for (const a of answers) out.push({ where: `villager-talk.js ${where}`, says: l.say, saysJa: l.ja, answer: a, wrong: l.wrong, full: true });
  };
  for (const l of V.DAILY) vt(l, l.id);
  for (const [topic, make] of Object.entries({ colour: 'blue', food: 'apples', animal: 'dogs', sport: 'soccer' })) vt(V.REMEMBER_LINES[topic](make), `remember ${topic}`);
  for (const [h, ev] of Object.entries(V.EVENTS)) { vt(ev, `event ${h}`); for (const l of ev.lines) if (!l.en || !l.ja) out.push({ where: `villager-talk.js event ${h} story`, says: l.en, saysJa: l.ja, answer: {}, wrong: [], full: true }); }
  vt(V.BIRTHDAY_LINE, 'birthday');
  return out;
}

// ばかげた 文・こわれた 英語。ここに 当たったら 書きなおす（ゆるめない）。
const THINGS = 'bread|croissant|cake|cookie|apple|banana|orange|pizza|hamburger|egg|fish|tree|flower|pencil|pen|book|bag|desk|chair|table|box|cup|ball|car|bus|train|boat|rock|stone|house|shoe|coin|chocolate|milk|juice|tea|coffee|water';
const ABSURD = [
  [new RegExp(`\\bI(?: am|'m|’m) (?:a|an|the) (?:${THINGS})s?\\b`, 'i'), 'the child is a thing ("I am a bread.")'],
  [new RegExp(`\\b(?:my|your) name is (?:a |an |the )?(?:${THINGS}|dog|cat|blue|red)\\b`, 'i'), 'a name that is a thing ("My name is bread.")'],
  [/\b(\w+) \1\b/i, 'a word twice'],
  [/\ba [aeiu]\w/i, '"a" before a vowel'],
  [/\ban (?![aeiou]|hour|honest)\w/i, '"an" before a consonant'],
  [/\s[,.!?]/, 'a space before punctuation'],
  [/[,.!?]{2,}|[.!?],/, 'punctuation run'],
  [/\bi\b/, 'a lower-case "i"'],
];
// むかしの データに あった 文脈の ない まちがい（同じ 文が もどって こない ように 名指しで）。
const KNOWN_NONSENSE = ['I am a bread.', 'My name is bread.', 'It is a tree.', 'No, it is a fish.', 'No, it is blue.', 'It’s a croissant.', 'It is sunny.', 'A cow, please.', "It's a box.", 'No, it\'s a box.', 'No, I\'m ten.', "It's a dog.", "It's a cat."];
const flat = (s) => String(s).toLowerCase().replace(/[’']/g, "'").replace(/[^a-z0-9' {}]+/g, ' ').replace(/\s+/g, ' ').trim();

test('(a)(b)(c) 会話の 4 たく：まちがいは 答えと ちがう、ばかげて いない 英語、ぜんぶに いみが ある', () => {
  const all = turns();
  assert.ok(all.length >= 50, `found ${all.length} turns`);
  const bad = [];
  for (const t of all) {
    if (!t.says || !t.saysJa) bad.push(`${t.where}: no prompt / prompt ja`);
    if (!t.answer?.en || !t.answer?.ja) bad.push(`${t.where}: answer or its ja missing`);
    if (!Array.isArray(t.wrong) || t.wrong.length < 2) { bad.push(`${t.where}: fewer than 2 distractors`); continue; }
    const seen = new Set([flat(t.answer.en)]);
    for (const w of t.wrong) {
      if (!w.ja) bad.push(`${t.where}: "${w.en}" has no ja`);
      if (seen.has(flat(w.en))) bad.push(`${t.where}: "${w.en}" is the answer or another option again`);
      seen.add(flat(w.en));
    }
    for (const o of [t.answer, ...t.wrong]) {
      const en = String(o.en || '');
      if (!/^[A-Z{]/.test(en) || !/[.!?]$/.test(en)) bad.push(`${t.where}: "${en}" does not start with a capital and end with . ! ?`);
      for (const [re, why] of ABSURD) if (re.test(en)) bad.push(`${t.where}: "${en}" — ${why}`);
      if (KNOWN_NONSENSE.some((k) => flat(k) === flat(en))) bad.push(`${t.where}: "${en}" is one of the old nonsense options`);
      // 島の クエストと カフェは 文で こたえる（2 語 以上）。
      if (t.full && en.split(/\s+/).length < 2) bad.push(`${t.where}: "${en}" is not a sentence`);
    }
  }
  assert.deepEqual(bad, []);
});

test('(b) ばかげた 文は どの データファイルにも のこって いない', () => {
  const files = [
    ...readdirSync(root + 'client/dist').filter((f) => /\.json$|-data\.js$/.test(f)).map((f) => root + 'client/dist/' + f),
    ...readdirSync(root + 'server/src/game').filter((f) => /\.json$/.test(f) || /-talk\.js$/.test(f)).map((f) => root + 'server/src/game/' + f),
  ];
  // 見はりが 本当に 見つけるか（むかしの 文で ためす）。
  const caught = (en) => ABSURD.some(([re]) => re.test(en));
  for (const en of ['I am a bread.', "I'm a croissant.", 'My name is bread.', 'I like a apple.', 'Two two apples, please.', 'i am fine.', 'An dog.']) assert.ok(caught(en), `the blocklist catches "${en}"`);
  for (const en of ["I'd like a croissant, please.", 'My name is Ken.', 'An omelet, please.', 'I’m from Japan.']) assert.ok(!caught(en), `the blocklist lets "${en}" through`);
  const hits = [];
  for (const f of files) {
    const text = readFileSync(f, 'utf8');
    for (const [re, why] of ABSURD.slice(0, 2)) { const m = text.match(new RegExp(re.source, 'gi')); if (m) hits.push(`${f.replace(root, '')}: ${m.slice(0, 3).join(' / ')} — ${why}`); }
  }
  assert.deepEqual(hits, []);
});

test('(d) 画面は 日本語を さいしょ かくす（🇯🇵 いみ／2 回 まちがえたら 出す）', () => {
  const css = readFileSync(root + 'client/dist/talk-choice.css', 'utf8');
  assert.match(css, /\.tc-ja\{display:none/, 'ja is hidden by default');
  assert.match(css, /\.tc\[data-revealed="1"\] \.tc-ja\{display:block\}/, 'and shown only when revealed');
  assert.ok(!/\.tc-ja\{display:(?!none)/.test(css.replace(/\.tc\[data-revealed="1"\] \.tc-ja\{display:block\}/, '')), 'nothing else shows it');
  const ui = readFileSync(root + 'client/dist/talk-choice.js', 'utf8');
  assert.match(ui, /data-revealed="0"/, 'a turn starts hidden');
  assert.match(ui, /REVEAL_AFTER = 2/, 'the second mistake shows it');
  assert.match(ui, /state\.wrong >= REVEAL_AFTER/);
  // 日本語は .tc-ja の 中だけ
  for (const m of ui.matchAll(/\$\{esc\((item\.ja|o\.ja)\)\}/g)) {
    const before = ui.slice(Math.max(0, m.index - 60), m.index);
    assert.match(before, /class="tc-ja[^"]*">$/, `${m[1]} is inside .tc-ja`);
  }
  const game = readFileSync(root + 'client/dist/game.js', 'utf8');
  assert.match(game, /mountTalk\(\$\('#dialog-content'\),item/, 'the island lessons use the hidden-ja screen');
  assert.ok(!/s\[1\]|s\[5\]/.test(game.slice(game.indexOf('async function showStep'), game.indexOf('function complete'))), 'the old always-on ja lines are gone');
  const ntk = readFileSync(root + 'client/dist/npc-talk.js', 'utf8');
  assert.match(ntk, /ui\.sub\.hidden = !!main && !state\.meaning;/, 'villager talk hides the Japanese line until 🇯🇵');
  assert.match(ntk, /state\.meaning = false;/, 'each talk starts hidden');
  assert.match(ntk, /mountTalk\(ui\.reply/, 'the reply uses the same hidden-ja screen');
  const farm = readFileSync(root + 'client/dist/farm.js', 'utf8');
  const reply = farm.slice(farm.indexOf("if (q.kind === 'reply')"), farm.indexOf("if (q.kind === 'reply')") + 1400);
  assert.match(reply, /data-revealed="\$\{state\.meaning \? 1 : 0\}"/);
  assert.match(reply, /<small class="tc-ja">\$\{esc\(q\.prompt\.ja/);
  assert.match(reply, /<small class="tc-ja">\$\{esc\(ja\[i\]\)\}/);
  assert.match(farm, /state\.result = null; state\.meaning = false;/, 'each farm question starts hidden');
});

test('ならべる 順は 部屋が まぜる（ぼくじょう島も）、なまえは 子どもの なまえ', async () => {
  const { prepare, blankFarm } = await import('../src/game/farm.js');
  const where = new Set();
  let named = null;
  for (let i = 0; i < 400 && (where.size < 4 || !named); i += 1) {
    const q = prepare(blankFarm(), 'talk', {}, { now: Date.UTC(2026, 5, 3, 3), coins: 0, spot: 'house', name: 'Aoi' });
    assert.equal(q.kind, 'reply');
    assert.equal(q.choices.length, q.choicesJa.length);
    assert.ok(q.choicesJa.every(Boolean), 'every farm choice has its meaning');
    where.add(q.choices.indexOf(q.answer));
    if (/name/.test(q.prompt.en)) named = q;
    assert.ok(!q.choices.some((c) => c.includes('{name}')));
  }
  assert.equal(where.size, 4, 'the right reply turns up in every position');
  if (named) assert.equal(named.answer, 'My name is Aoi.');
});
