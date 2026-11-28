// Server-side answer judging. The answer keys are imported from the very same data
// files the client renders questions from, so there is a single source of truth.
//
// Question id formats (produced by the client, verified here):
//   lesson:<lesson>:<stepIndex>         choice = option index as shown (number), or ctx.said = what the mic heard.
//                                       <lesson> is the island quest's index or a named talk (cafe). The room asks
//                                       first (`lesson:ask`) and keeps the shuffled order; ctx.order maps it back.
//   fish:<fishId>                       choice = fish id chosen from the 4 options
//   word:<wordId>:<mode>                choice = option id, or typed text for spell/speak
import { stepAt, judgeHeard, LessonError } from './lesson-talk.js';
import { FISH_BY_ID } from '../../../client/dist/fishing-data.js';
import { LESSONS } from '../../../client/dist/adventure-data.js';
import { matchesAnswer, MODES } from '../../../client/dist/adventure-quiz.js';

export class JudgeError extends Error {}

const MAX_CHOICE_LENGTH = 80;

export function judge(questionId, choice, ctx = {}) {
  if (typeof questionId !== 'string' || questionId.length > 120) throw new JudgeError('invalid question id');
  const parts = questionId.split(':');
  const kind = parts[0];
  if (kind === 'lesson') {
    if (parts.length !== 3) throw new JudgeError('unknown lesson question');
    let at;
    try { at = stepAt(parts[1], parts[2]); } catch (err) { if (err instanceof LessonError) throw new JudgeError(err.message); throw err; }
    const wordId = `lesson:${parts[1]}:${at.index}`;
    const n = 1 + at.step.wrong.length;
    const order = Array.isArray(ctx.order) && ctx.order.length === n ? ctx.order : Array.from({ length: n }, (_, i) => i);
    // マイク：聞きとった 文。○ のときは ならべた どこが ただしい へんじかも かえす（画面が その ボタンを 光らせる）。
    if (typeof ctx.said === 'string') {
      const v = judgeHeard(at.step, ctx.name, ctx.said, ctx.level);
      return { kind, questionId, correct: v.correct, close: v.close, heard: v.heard, pick: order.indexOf(0), mode: 'speaking', wordId };
    }
    const index = Number(choice);
    if (!Number.isInteger(index) || index < 0 || index >= n) throw new JudgeError('invalid lesson choice');
    return { kind, questionId, correct: order[index] === 0, mode: 'lesson', wordId };
  }
  if (kind === 'fish') {
    const fish = FISH_BY_ID[parts[1]];
    if (!fish || parts.length !== 2) throw new JudgeError('unknown fish question');
    if (typeof choice !== 'string' || choice.length > MAX_CHOICE_LENGTH || !FISH_BY_ID[choice]) throw new JudgeError('invalid fish choice');
    return { kind, questionId, correct: choice === fish.id, mode: 'meaning', wordId: fish.id, fishId: fish.id };
  }
  if (kind === 'word') {
    const word = LESSONS[parts[1]];
    const mode = parts[2];
    if (!word || !MODES[mode] || parts.length !== 3) throw new JudgeError('unknown word question');
    if (typeof choice !== 'string' || choice.length > MAX_CHOICE_LENGTH) throw new JudgeError('invalid word choice');
    const correct = matchesAnswer({ id: parts[1], mode, word: word.word }, choice);
    return { kind, questionId, correct, mode, wordId: parts[1] };
  }
  throw new JudgeError('unknown question kind');
}

