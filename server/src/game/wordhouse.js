// 英単語ハウス（メインの島）— Roblox の WordHouse の 3 軒。SUPER EASY / EASY（看板で切り替え）・MEDIUM・HARD。
//
// 1 回 10 問。形式はレベルごとの重みで抽選（Roblox と同じ表）：
//   SUPER EASY  mc, mc, match, listen
//   EASY/MEDIUM mc, mc, fill, order, match, listen
//   HARD        mc, fill, order, match, listen, type
// ルールも Roblox と同じ：まちがえたら正解を見せて、同じ問題をもう一度（選択肢は並べ替え）。
// 2 回目の正解は コイン半分・XP なし。2 回目も外したら次へ。全問 1 回で正解なら ボーナス。✕ でやめられる。
//
// **問題（答えつき）はサーバーにだけある。**
//   えらぶ（mc）・あなうめ（fill） … hut-quiz.json（Roblox の小屋の問題・4 レベル。server/scripts/import-hut-quiz.mjs で作る）
//   ならべかえ                   … eiken-bank.json の「かく」「はなす」の文（g5 / g4 / g3。日本語の意味つき）
//   せんつなぎ・きいて・タイピング   … fishworld-quiz.json の単語（5 級 / 4 級 / 3 級）
// あなうめは小屋の問題のうち「____ が 1 つだけ」のもの。空欄の前後をそのまま出し、カードは小屋の 4 択。
import { readFileSync } from 'node:fs';
import {
  pickFormat, buildFor, buildMc, buildOrder, publicFormat, checkFormat, revealFormat, diffFormat, shuffle,
} from '../../../client/dist/formats-core.js';
import { pickRecent, noteAsked, noteResult } from './recent.js';

export const LEVELS = {
  // SUPER EASY は 字を 読めない 1 年生から：ほとんどが「きいて えを えらぶ」、ときどき 絵つきの 文（読み上げる）。
  SuperEasy: { house: 'hut_easy', weights: ['picture', 'picture', 'picture', 'picture', 'mc'], zone: '1', bank: null, grade: 'g5', en: 'SUPER EASY', ja: 'スーパーイージー' },
  Easy: { house: 'hut_easy', weights: ['mc', 'mc', 'fill', 'order', 'match', 'listen'], zone: '1', bank: 'easy', grade: 'g5', en: 'EASY', ja: 'イージー' },
  Medium: { house: 'hut_medium', weights: ['mc', 'mc', 'fill', 'order', 'match', 'listen'], zone: '2', bank: 'medium', grade: 'g4', en: 'MEDIUM', ja: 'ミディアム' },
  Hard: { house: 'hut_hard', weights: ['mc', 'fill', 'order', 'match', 'listen', 'type'], zone: '3', bank: 'hard', grade: 'g3', en: 'HARD', ja: 'ハード' },
};
export const HOUSES = { hut_easy: ['SuperEasy', 'Easy'], hut_medium: ['Medium'], hut_hard: ['Hard'] };
export const SET_SIZE = 10;
export const COIN = 4;          // 1 回目で正解
export const COIN_RETRY = 2;    // 2 回目で正解（半分）
export const XP = 5;            // 1 回目で正解だけ
export const PERFECT_BONUS = 20;
export const DAILY_COIN_CAP = 200;
export const FAST_MS = 4000;

export class WordHouseError extends Error {}

const read = (name) => JSON.parse(readFileSync(new URL(`./${name}`, import.meta.url), 'utf8'));

export function loadBanks() {
  const words = read('fishworld-quiz.json').quiz;
  const huts = read('hut-quiz.json').levels;
  const eiken = read('eiken-bank.json').grades;
  const banks = {};
  for (const [level, def] of Object.entries(LEVELS)) {
    const pool = (words[def.zone] || []).filter((q) => q.q && q.a && Array.isArray(q.o));
    const sentences = [...(eiken[def.grade]?.writing || []), ...(eiken[def.grade]?.speaking || [])]
      .filter((s) => s.en && s.ja && s.en.split(/\s+/).length >= 3 && s.en.split(/\s+/).length <= 9);
    let choice = (huts[level] || []).filter((q) => q.q && q.a && Array.isArray(q.o) && q.o.length === 4 && q.o.includes(q.a));
    // SUPER EASY の 文は 絵の ヒントが ある ものだけ（「He ____ English.」のような 文法は 1 年生には 早い）。
    if (level === 'SuperEasy') choice = choice.filter((q) => /^\p{Extended_Pictographic}/u.test(q.q));
    const blanks = choice.filter((q) => (q.q.match(/_{2,}/g) || []).length === 1);
    if (pool.length < 8 || sentences.length < 6 || choice.length < SET_SIZE || blanks.length < 6) throw new Error(`wordhouse: level ${level} has too few questions`);
    banks[level] = { pool, sentences, choice, blanks };
  }
  return banks;
}
export const BANK = loadBanks();
// きいて えを えらぶ の ことば（ジムの 110 語：絵と 英語と 日本語）。
const PICTURES = read('gym-words.json').words.filter((w) => w.emoji && /^[a-z][a-z ]*$/i.test(w.en));

// **答えの 絵は こたえる 前に 出さない**（2026-11「英単語ハウスの絵文字が答えを教えてしまう（🥛、🛏）」）。
// SUPER EASY の 文は「🥛 I drink ____ every morning.」の 形で、絵が そのまま 答え（milk）だった。
// 絵は 問題から はずして fmt.pic に のこし（ページには 送らない）、こたえの あと（wh:result の pic）に 見せる。
// 「絵 → ことば」の 形（picture：🔊 → 絵を えらぶ）だけは 絵が 問題の 中身なので そのまま。
const PIC_RE = /\p{Extended_Pictographic}(?:\uFE0F|\u200D\p{Extended_Pictographic})*/gu;
export function splitPicture(text) {
  const s = String(text ?? '');
  const pics = s.match(PIC_RE) || [];
  return { text: s.replace(PIC_RE, '').replace(/[\uFE0F\u200D]/g, '').replace(/\s+/g, ' ').trim(), pic: pics.join('') };
}

// あなうめ：小屋の問題の ____ を穴にする。カードは小屋の 4 択（ならびは buildMc と同じく まぜる）。
function fillFor(c, rng) {
  const { text, pic } = splitPicture(c.q);
  const [before, after] = text.split(/_{2,}/);
  const cards = shuffle([...c.o], rng);
  return { id: `f${Math.floor(rng() * 1e9).toString(36)}`, kind: 'fill', sentence: text.replace(/_{2,}/, c.a), ja: '', before: before.trim(), after: after.trim(), cards, answer: c.a, ...(pic ? { pic } : {}) };
}
// 「絵 → ことば」の まちがいは 同じ なかま（どうぶつ・たべもの…）から：🐕 と 🍎 なら 絵を 見なくても わかる。
function pictureOthers(w, rng) {
  const same = PICTURES.filter((x) => x.group === w.group && x.emoji !== w.emoji && x.en !== w.en);
  const rest = PICTURES.filter((x) => x.emoji !== w.emoji && x.en !== w.en);
  return shuffle(same.length >= 2 ? same : rest, rng).slice(0, 2);
}

// recent … 子どもの「さいきん 出した 問題」（game/recent.js・部屋の priv.recent）。無ければ ランダム（試験・むかしの 形）。
// 出どころは レベルごと（`wh:Easy` など）、問題の id は「どの 表の どの 問題か」。
export const streamOf = (level) => `wh:${level}`;
function itemFor(level, kind, used, rng, recent) {
  const b = BANK[level];
  const stream = streamOf(level);
  const fresh = (list, key) => {
    const pick = recent ? pickRecent(recent, stream, list, key, { avoid: used, rng }) : (() => {
      const left = list.filter((x) => !used.has(key(x)));
      return (left.length ? left : list)[Math.floor(rng() * (left.length ? left : list).length)];
    })();
    used.add(key(pick));
    if (recent) noteAsked(recent, stream, key(pick));
    return { pick, rk: key(pick) };
  };
  if (kind === 'picture') {
    const { pick: w, rk } = fresh(PICTURES, (x) => `p:${x.en}`);
    const others = pictureOthers(w, rng);
    const fmt = { id: `p${Math.floor(rng() * 1e9).toString(36)}`, kind: 'picture', word: w.en, ja: w.ja, choices: shuffle([w.emoji, ...others.map((x) => x.emoji)], rng), answer: w.emoji };
    return { kind, word: w.en, en: w.en, ja: w.ja, rk, fmt };
  }
  if (kind === 'fill') {
    const { pick: c, rk } = fresh(b.blanks, (x) => `c:${x.q}`);
    return { kind, word: c.q, en: c.a, rk, fmt: fillFor(c, rng) };
  }
  if (kind === 'order') {
    const { pick: s, rk } = fresh(b.sentences, (x) => `s:${x.en}`);
    return { kind, word: s.en, en: '', rk, fmt: buildOrder(s.en, s.ja, rng) };
  }
  if (kind === 'mc') {
    const { pick: c, rk } = fresh(b.choice, (x) => `c:${x.q}`);
    const { text, pic } = splitPicture(c.q);
    const fmt = buildMc({ q: '', a: c.a, o: c.o, prompt: text }, rng);
    if (pic) fmt.pic = pic;
    return { kind, word: c.q, en: c.a, rk, fmt };
  }
  const { pick: q, rk } = fresh(b.pool, (x) => `w:${x.q}`);
  const k = pickFormat([kind], q, rng);           // type に向かない単語は mc に落ちる
  return { kind: k, word: q.q, en: q.q, ja: q.a, rk, fmt: k === 'mc' ? buildMc(q, rng) : buildFor(k, q, b.pool, rng) };
}

let seq = 0;
export function startSet(house, level, { rng = Math.random, now = Date.now(), recent = null } = {}) {
  if (!HOUSES[house]) throw new WordHouseError('no such house');
  const lv = HOUSES[house].includes(level) ? level : HOUSES[house][HOUSES[house].length - 1];
  const used = new Set();
  const items = [];
  for (let i = 0; i < SET_SIZE; i += 1) {
    const kind = LEVELS[lv].weights[Math.floor(rng() * LEVELS[lv].weights.length)];
    items.push({ ...itemFor(lv, kind, used, rng, recent), id: `wh${now.toString(36)}${(seq += 1).toString(36)}`, attempt: 1 });
  }
  const set = { house, level: lv, items, i: 0, firstTry: 0, correct: 0, coins: 0, xp: 0, askedAt: now, startedAt: now };
  // 子どもの 記おくは セットの 外に（保存は 部屋が する）。JSON に しても 出ない ように 見えない プロパティで。
  if (recent) Object.defineProperty(set, 'recent', { value: recent, enumerable: false });
  return set;
}

export const levelInfo = (level) => ({ level, en: LEVELS[level].en, ja: LEVELS[level].ja });

export function askPayload(set) {
  const it = set.items[set.i];
  return { qid: it.id, house: set.house, ...levelInfo(set.level), i: set.i, n: set.items.length, attempt: it.attempt, format: publicFormat(it.fmt, { attempt: it.attempt }) };
}

// 2 回目に出すときは 選択肢を並べ替える（Roblox と同じ：同じ場所を押すだけで正解にならない）。
function reshuffle(fmt, rng) {
  const f = fmt;
  if (Array.isArray(f.choices)) f.choices = shuffle(f.choices, rng);
  if (Array.isArray(f.right)) f.right = shuffle(f.right, rng);
  if (Array.isArray(f.cards)) f.cards = shuffle(f.cards, rng);
  if (Array.isArray(f.words)) f.words = shuffle(f.words, rng);
  return f;
}

// 判定。返すもの：{ correct, retry（もう一度）, reveal, diff, coins, xp, next（つぎの問題）, done（おわり）}。
// コインの払い出しと上限は部屋が決める（ここは「いくら払うべきか」だけ）。
export function answer(set, qid, given, { rng = Math.random, now = Date.now() } = {}) {
  const it = set.items[set.i];
  if (!it || it.id !== qid) throw new WordHouseError('no question');
  const correct = checkFormat(it.fmt, given);
  // en / ja … こたえの 英単語と 意味（ごほうび：wordhouse-gifts.js。部屋は ページに そのまま 送らない）。
  const out = { qid, kind: it.kind, word: it.word, en: it.en || '', ja: it.ja || '', attempt: it.attempt, correct, fast: now - set.askedAt < FAST_MS, ...(it.fmt.pic ? { pic: it.fmt.pic } : {}) };
  if (!correct && it.attempt === 1) {
    it.attempt = 2;
    reshuffle(it.fmt, rng);
    set.askedAt = now;
    return { ...out, retry: true, coins: 0, xp: 0, reveal: revealFormat(it.fmt), diff: diffFormat(it.fmt, given), format: publicFormat(it.fmt, { attempt: 2 }) };
  }
  out.retry = false;
  // 1 回で 正解 → わすれて よい。まちがえた ことば → 8 問 あとに もう いちど（recent.js）。
  if (set.recent && it.rk) noteResult(set.recent, streamOf(set.level), it.rk, correct && it.attempt === 1);
  out.coins = correct ? (it.attempt === 1 ? COIN : COIN_RETRY) : 0;
  out.xp = correct && it.attempt === 1 ? XP : 0;
  if (!correct) { out.reveal = revealFormat(it.fmt); out.diff = diffFormat(it.fmt, given); }
  if (correct) set.correct += 1;
  if (correct && it.attempt === 1) set.firstTry += 1;
  set.i += 1;
  set.askedAt = now;
  if (set.i >= set.items.length) {
    out.done = { correct: set.correct, firstTry: set.firstTry, n: set.items.length, bonus: set.firstTry === set.items.length ? PERFECT_BONUS : 0, ...levelInfo(set.level), house: set.house };
  }
  return out;
}
