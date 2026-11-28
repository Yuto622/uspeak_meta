// U-Speak島の 会話（Emma・Oliver・Luna・Finn と カフェの Mia）を 部屋が 出す・はかる。
// データは client/dist/lesson-data.js（ページも 同じ ものを 読む）。ここが する ことは 3 つ：
//   1. 出す：子どもの なまえを 入れて、えらぶ ものの 順を 毎回 まぜる（`ask`）。順は 部屋が おぼえる。
//   2. えらんだ 番号 → もとの 番号（0 が ただしい へんじ）。
//   3. マイク：聞きとった 文を ただしい へんじ（と 言いかえ）に 英検の 話すと 同じ はかりで くらべる。
//      **まちがいの 文に もっと 近ければ ×**（「turn left」と 言った 子を「turn right」で ○ に しない）。
import { lessonOf, stepOptions, shuffleOrder, fillName, cleanName, checkLessons, WILLOW_LESSONS, INDOOR_TALKS } from '../../../client/dist/lesson-data.js';
import { judgeSpoken, normalise } from './eiken.js';

export class LessonError extends Error {}

// 起動の ときに データを 見る（こわれた データで 子どもが 詰まらない ように）。
const problems = checkLessons();
if (problems.length) throw new Error(`lesson-data.js: ${problems.slice(0, 5).join('; ')}`);

export const MAX_HEARD = 160;

export function stepAt(id, stepIndex) {
  const lesson = lessonOf(id);
  const i = Number(stepIndex);
  const step = Number.isInteger(i) && i >= 0 ? lesson?.steps[i] : null;
  if (!lesson || !step) throw new LessonError('unknown lesson question');
  return { lesson, step, index: i };
}

// 1 問を 出す。order[並べた 位置] = もとの 番号。
export function ask(id, stepIndex, name, random = Math.random) {
  const { lesson, step, index } = stepAt(id, stepIndex);
  const canonical = stepOptions(step, name);
  let order = shuffleOrder(canonical.length, random);
  return {
    q: `lesson:${id}:${index}`,
    order,
    payload: {
      q: `lesson:${id}:${index}`,
      who: lesson.name, place: lesson.place, step: index, steps: lesson.steps.length,
      say: fillName(step.say, name), ja: fillName(step.ja, name),
      options: order.map((k) => canonical[k]),
      name: cleanName(name),
    },
  };
}

// 聞きとりは 縮めた 形と のばした 形が まざる（I'm / I am）。両方を のばした 形に そろえてから くらべる。
const CONTRACTIONS = [
  [/\bi'm\b/g, 'i am'], [/\bit's\b/g, 'it is'], [/\bthat's\b/g, 'that is'], [/\bthere's\b/g, 'there is'],
  [/\bhere's\b/g, 'here is'], [/\blet's\b/g, 'let us'], [/\bi'd\b/g, 'i would'], [/\byou're\b/g, 'you are'],
  [/\bwhat's\b/g, 'what is'], [/\bname's\b/g, 'name is'], [/\bdon't\b/g, 'do not'], [/\bisn't\b/g, 'is not'],
  [/\bcan't\b/g, 'can not'], [/\bi'll\b/g, 'i will'], [/\bo'clock\b/g, 'oclock'], [/\bo clock\b/g, 'oclock'],
  [/\bok\b/g, 'okay'], [/\bo k\b/g, 'okay'],
];
// 数字の 聞きとり（"5" と "five"）。
const NUMBERS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
export function spokenForm(text) {
  let s = ` ${normalise(text)} `;
  for (const [from, to] of CONTRACTIONS) s = s.replace(from, to);
  s = s.replace(/\b(\d{1,2})\b/g, (m, d) => NUMBERS[Number(d)] || m);
  return s.replace(/\s+/g, ' ').trim();
}

// 1 つの 文（{name} が 入って いても よい）と くらべる。なまえは 聞きとりで くずれる（ゆうと → you too）ので、
// {name} の ところは 聞きとった どの 1 語でも よい ことに する（ほかの 語は ぜんぶ 合って いないと 通らない）。
// {name} の ところに 入れて よいのは「なまえらしい」語だけ：会話に 出て くる ふつうの 語（fine・ten・japan…）は だめ
// （"I'm fine." が「なまえは？」の 答えに ならない ように）。
const COMMON = new Set(['fine', 'good', 'okay', 'yes', 'no', 'thanks', 'thank', 'you', 'hello', 'hi', 'sorry', 'great', 'happy', 'not', 'very', 'so']);
for (const l of [...WILLOW_LESSONS, ...Object.values(INDOOR_TALKS)]) {
  for (const s of l.steps) {
    for (const t of [s.say, s.answer.en, ...s.wrong.map((w) => w.en), ...(s.accept || [])]) {
      for (const w of spokenForm(String(t).split('{name}').join(' ')).split(' ')) if (w) COMMON.add(w);
    }
  }
}
function compare(template, name, heard, level) {
  const said = spokenForm(heard);
  const tries = [];
  if (template.includes('{name}')) {
    const words = said.split(' ').filter((w) => w && !COMMON.has(w));
    for (const w of new Set(words)) tries.push(template.split('{name}').join(w));
    tries.push(fillName(template, name));
  } else tries.push(template);
  let best = { correct: false, close: false, gap: -1 };
  for (const t of tries) {
    const v = judgeSpoken(spokenForm(t), said, level);
    if (v.gap < 0) continue;
    if (best.gap < 0 || v.gap < best.gap || (v.correct && !best.correct)) best = v;
  }
  return best;
}

export function judgeHeard(step, name, heard, level) {
  const text = String(heard ?? '').slice(0, MAX_HEARD);
  const right = [step.answer.en, ...(step.accept || [])].map((t) => compare(t, name, text, level));
  const best = right.reduce((a, b) => (b.correct && !a.correct) || (b.gap >= 0 && (a.gap < 0 || b.gap < a.gap)) ? b : a, { correct: false, close: false, gap: -1 });
  // まちがいの 文の ほうが 近い（か 同じ くらい）なら ○ に しない。
  const wrongGap = Math.min(...step.wrong.map((w) => { const v = compare(w.en, name, text, level); return v.gap < 0 ? Infinity : v.gap; }));
  const nearerWrong = Number.isFinite(wrongGap) && best.gap >= 0 && wrongGap <= best.gap;
  const correct = best.correct && !nearerWrong;
  return { correct, close: !correct && !nearerWrong && (best.close || false), heard: text };
}

// ---- 会話の おわりの おれい（報酬の 設計書 v1.1 の 3・5 の 2）------------------------------------
// 住民が お礼に もの（たべもの・かぐ）を くれる。**1 人 1 日 1 回**、**ぜんぶの ターンを つづけて 答えて**、
// まちがい ＋ じぶんで いみを 見た 回数が THANKS_MAX_SLIPS まで の とき だけ（読まずに 当てた 子には 出ない）。
// かぐは まだ もって いなければ（1 回だけ）、あとは たべもの。配りすぎない：どれも 屋台・お店の 安い 品。
export const THANKS = {
  0: ['furniture:cushion', 'food:cookie'],   // Emma（ひろば）
  1: ['food:donut'],                         // Oliver（パンや）
  2: ['furniture:clock', 'food:juice'],      // Luna（みなと・「5 じに でる」）
  3: ['furniture:plant', 'food:apple'],      // Finn（もり）
  cafe: ['food:cake'],                       // Mia（カフェ）
};
export const THANKS_MAX_SLIPS = 1;
// 1 回の 会話の すすみぐあい（部屋が もつ）。step 0 から 1 つずつ。
export const newRun = (id) => ({ id: String(id), next: 0, slips: 0, broken: false });
export function thanksVerdict(run, id, day, given = {}) {
  const lesson = lessonOf(id);
  if (!lesson || !THANKS[id]) return 'none';
  if (!run || run.id !== String(id) || run.broken || run.next < lesson.steps.length) return 'broken';
  if (run.slips > THANKS_MAX_SLIPS) return 'slips';
  if (given[String(id)] === day) return 'today';
  return 'earned';
}
export function sanitizeThanks(raw) {
  const out = {};
  const src = raw && typeof raw === 'object' ? raw : {};
  for (const id of Object.keys(THANKS)) if (typeof src[id] === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(src[id])) out[id] = src[id];
  return out;
}
