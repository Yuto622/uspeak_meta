// One ClassRoom = one class. Positions are client-declared; coins, catches, answers
// and learning logs are decided here and only here.
import { timingSafeEqual } from 'node:crypto';
import { Room, ServerError, matchMaker } from '../colyseus.js';
import { RoomState, Player, ANIMS } from '../schema.js';
import { config } from '../config.js';
import { judge, JudgeError } from '../game/judge.js';
import { ZONES as FISH_ZONES, GRADES as FISH_GRADES, chooseFish, FISH } from '../../../client/dist/fishing-data.js';
import { BIKE_BY_ID, BIKES } from '../../../client/dist/bikes-data.js';
import { ITEM_BY_ID as SHOP_ITEM_BY_ID, ITEMS as SHOP_ITEMS } from '../../../client/dist/fishing-data.js';
import { legacyWeaponInfo } from '../../../client/dist/weapons-data.js';
import { CLERKS, CLERK_DISCOUNT, CLERK_SELL_BONUS, CLERK_VISIT_MS, CLERK_BONUS_COINS, makeClerkQuiz, publicClerkQuiz, bonusFood, discountOf, ClerkError } from '../game/clerk.js';
import { openOrder, publicOrder, answerOrder, replyFor, foodNoun, oneNoun, OrderError, PASS_TTL_MS, RETRY as ORDER_RETRY, POLITE as ORDER_POLITE, QTY_MAX as ORDER_QTY_MAX } from '../game/shop-order.js';
import { applyOp as applyOpRaw, sanitizeWallet, EconomyError } from '../game/economy.js';
import { skipTask, unskipTasks, blankTasks, sanitizeTasks, onOp as taskOp, onAnswer as taskAnswer, onSpace as taskSpace, onPosition as taskPosition, bump as taskBumpKey, readRules, plan as taskPlan, settle as settleTasks, view as taskView, goOf, homeworkPin, UI_EVENTS } from '../tasks/engine.js';
import { blankPlayerRecord } from '../store/records.js';
import { PHRASE_IDS } from '../phrases.js';
import { cleanSay, scrubContact, MAX_CHARS } from '../game/say.js';
import { MISSIONS } from '../game/missions.js';
import { blankProgress, sanitizeProgress, grantXp, totalXp, xpToNext, REWARDS, eikenReward } from '../game/progression.js';
import { SCHOOL, createSession, questionPayload, answerSession, QUESTIONS_PER_SESSION } from '../game/wordquiz.js';
import { createKartSession, kartPayload, answerKart } from '../game/kart.js';
import { MODES as GYM_MODES, WORDS, createSet, questionPayload as gymPayload, answerSet } from '../game/gym.js';
import { ARENA, createBattle, statePayload, quizPayload, chooseWaza, answerQuiz, BattleError, DAILY_CAP } from '../game/battle.js';
import { moveForFish, sanitizeMove } from '../game/fish-moves.js';
import { PET_ISLAND, EGG_COST, hatch, sanitizePet, petPayload, act as petAct, PetError, SPECIES_BY_ID } from '../game/pets.js';
import { phaseAt } from '../../../client/dist/world-clock.js';
import { FOLK_IDS } from '../../../client/dist/avatar-folk-list.js';
import { NIGHT, REACH as GHOST_REACH, COINS as GHOST_COINS, DAILY_CAP as GHOST_CAP, RESPAWN_MS, ghostPayload, sanitizeCaps, roomLeft } from '../game/night.js';
// 月ごとの学習記録。**答えた瞬間にその月の箱へ1つ足す**（学習ログは追記専用で
// 読み返せないので、月末に数え直すことができない）。詳しくは game/months.js の頭。
import { sanitizeMonths, bump as bumpMonth, recentMonths } from '../game/months.js';
import { noticesFor, monthsInARow, lastYear } from '../game/retention.js';
// 英検の目安と準会場（`eiken-ready.js`）、先生のメモと声かけ（`notes.js`）、今日の5分（`quick5.js`）。
import { sanitizeReady, recordEiken, readinessOf, classExamPlan, GRADES as READY_GRADES } from '../game/eiken-ready.js';
import { sanitizeNotes, addNote, removeNote, lastCall, cleanText as cleanNote, FOLLOW_DAYS } from '../game/notes.js';
import { createQuick, quickPayload, answerQuick, QuickError } from '../game/quick5.js';
import { EIKEN, ISLANDS as EIKEN_ISLANDS, EIKEN_CAP, INTERVIEW_ROOM, createSession as createEikenSet, questionPayload as eikenPayload, answerSession as answerEikenSet, EikenError, LEVELS as EIKEN_LEVELS, levelOf as eikenLevelOf } from '../game/eiken.js';
import {
  startInterview, interviewStep, interviewPayload, interviewResult, scriptedLine,
  INTERVIEW_XP, InterviewError,
} from '../game/interview.js';
import { TALK, isTalkSpace } from '../game/talk.js';
import { CONV, asMission as convMission, topicPayload as convPayload, convSpots, starters as convStarters } from '../game/conv.js';
import {
  createRace, joinRace, leaveRace, maybeStart, beginIfDue, crossCheckpoint, standings,
  raceOver, prizeFor, itemXp, coursePayload, LAPS, GRID_MS, MAX_RACERS,
} from '../game/race.js';
import {
  createGP, joinGP, leaveGP, tickGP, claimCp, claimItem, raceOverGP, gpPayload,
  standings as gpStandings, placeOf as gpPlaceOf, prizeFor as gpPrizeFor,
  MAX_RACERS as GP_MAX, XP_ITEM, GP_TICK_MS,
} from '../game/gp.js';
import { mintToken, stageReady, stageRoomName, stageUrl, STAGE_MAX } from '../game/stage.js';
import { TOWN_ISLAND, BLOCKS, PROPS, LEGACY_PROP_IDS, PLAZA, ROOMS, roomOfTier, nextRoom, blockPayload, propPayload, sanitizeBlocks, sanitizeProps, sanitizeRoom, sanitizePlaza, roomPayload, plazaPayload, place as placeBlock, remove as removeBlock, placeProp, removeProp, TownError, MAIN_HOME, starterRoom, settleBuild, orderBuild, buildPayload } from '../game/town.js';
import { GEAR, gearPayload } from '../game/blockwild-shop.js';
import { buildItem as buildHwItem, wordOf as hwWordOf } from '../homework/items.js';
import * as reading from '../game/reading.js';
import * as abcGame from '../game/abc.js';
import { ABC_ART_VERSION } from '../game/abc-art.js';
import { publicFormat as hwPublic } from '../../../client/dist/formats-core.js';
import { FW, sanitizeFw, prepare as prepareFw, answer as answerFw, askPayload as fwAsk, lottery as fwLottery, catchFish, sellFrom, statePayload as fwState, fishPayload, GRADES as FW_GRADES, FAST_MS as FW_FAST_MS, XP_PER_CATCH as FW_XP, FishworldError } from '../game/fishworld.js';
import { startSet as whStart, answer as whAnswer, askPayload as whAsk, HOUSES as WH_HOUSES, DAILY_COIN_CAP as WH_CAP, PERFECT_BONUS as WH_BONUS, WordHouseError } from '../game/wordhouse.js';
import { LAND, LAND_ISLAND, sanitizeLand, landPayload, islandPayload as landIslandPayload, priceOfNext as landPriceOfNext, priceOfRestyle as landPriceOfRestyle, LandError } from '../game/land.js';
import { RIDE, ISLAND as RIDE_ISLAND, COURSE, COURSE_CAP, vehiclePayload, sanitizeGarage, sanitizeRiding } from '../game/vehicles.js';
import { claimLogin, sanitizeLogin, sanitizeWeek, addWeekXp, weekIndex, daysLeftInWeek, seasonFor, dayIndex, LOGIN_REWARDS, CYCLE } from '../game/daily.js';
import { SKILLS, blankSkills, sanitizeSkills, addAnswer, skillOf, radarOf, weakestOf, FULL as SKILL_FULL } from '../game/skills.js';
import { WARDROBE, shopPayload, priceOf, wear as wearItem, sanitizeOwned as sanitizeWardrobe, sanitizeWorn, WardrobeError } from '../game/wardrobe.js';
import { createGate } from '../game/gate.js';
import { FARM, sanitizeFarm, settle as settleFarm, statePayload as farmPayload, prepare as prepareFarm, judge as judgeFarm, askPayload as farmAsk, spotForAct, FarmError } from '../game/farm.js';
import { reportPath, exportPath, classPath } from '../game/report.js';
import { createTutor, scriptedComment } from '../ai/tutor.js';
import { DAY_BUDGET } from '../game/day-budget.js';
import { FISH_BY_ID } from '../../../client/dist/fishing-data.js';
import { log, who } from '../log.js';

// さかなを うって もらえる コインは 1日 ここまで（U-Speak島の つりと メインの島・つり島の かいとりやの 合計）。
// 魚の 値段は Roblox と そろえて あるので 値段は かえず、1日の 上限で しばる（ほかの 島の 上限と おなじ 考え）。
export const SELL_CAP = 300;
// プレミアムの 島（admin の 名簿の「プレミアム」列が true の 子と 先生だけ）。
export const PREMIUM_ISLANDS = config.premiumIslands;
// 1 回 なげてから つぎに なげられるまで。答えは 1 投げに 2 回まで。
// 宿題：1 問 3 XP（答えを 見てからは 1）、はじめて ぜんぶ おわったら 20 コイン（1 日 60 まで）。
const HW_XP = 3;
const HW_DONE_COINS = 20;
const HW_CAP = 60;
// お店で 英語を つかって 買う（shop-order.js）。SHOP_ENGLISH=off の ときだけ 前の ように 直接 買える（古い 検査・ふぐあいの 逃げ道）。
export const SHOP_ENGLISH = process.env.SHOP_ENGLISH !== 'off';
const ENGLISH_FIRST = 'english first';
const FISH_CAST_GAP_MS = config.answerMinIntervalMs * 5; // ふだんは 2 秒（答えの 間かく 400ms × 5）
const FISH_CAST_TTL_MS = 5 * 60_000;
// 2026-11（セキュリティの みなおし）：上限の なかった コインの 口（ことばの 答え・ことばの 小屋・カートの ゲート・
// ことばのジム）を 1 日 まとめて ここまで に する。ほかの 島の 上限（150〜240）より ずっと 多い ので、ふつうに
// あそぶ 子は とどかない。とどいた あとも XP と 学習の 記録は そのまま（ほかの 島と おなじ 考え）。
// 苦手の 復習（review）は 別の 上限：にがての 箱は わざと まちがえれば いつでも ふやせる ため。
// どちらも 入りなおしで もどらない（game/day-budget.js）。
export const PRACTICE_CAP = Math.max(0, Number(process.env.PRACTICE_COIN_CAP ?? 400) || 0);
export const PHRASE_XP_CAP = Math.max(0, Number(process.env.PHRASE_XP_CAP ?? 100) || 0);
export const REVIEW_CAP = Math.max(0, Number(process.env.REVIEW_COIN_CAP ?? 90) || 0);
// メッセージの あふれ（1 人の ページが ループで 送りつづける）を 部屋の 入口で 止める。ふつうの ページは
// 1 秒に 20 回の move と ときどきの ボタンなので、ずっと 下に いる。
const MSG_RATE = Math.max(1, Number(process.env.MSG_RATE_PER_SEC) || 80);
const MSG_BURST = Math.max(MSG_RATE, Number(process.env.MSG_BURST) || 400);
// ランキング（部屋の 全員を 保存してから クラスの 記録 ぜんぶを 読む）は 1 人 1 秒に 1 回。
const BOARD_GAP_MS = 1000;
// 位置の 名前（'willow'・'in:main:books'・'in:home.<id>'）。ほかの 子の 画面と 先生の 一覧に そのまま 出るので、
// 島や 建物の id に つかう 文字だけ。
const SPACE_RE = /^[A-Za-z0-9_.:\-]{1,48}$/;

// タスク（tasks/engine.js）：コインが うごく ところは ぜんぶ applyOp を 通るので、ここで 1 枚 つつんで
// 「なにが おきたか」を その子の タスクに 数える。だれの 財布かは 部屋が 入室の ときに 登録する。
const WALLET_WATCH = new WeakMap();
function applyOp(wallet, op) {
  const entry = applyOpRaw(wallet, op);
  try { WALLET_WATCH.get(wallet)?.(op); } catch (err) { log.warn('[tasks] could not count an op:', err.message); }
  return entry;
}
import { boxFromEvents, optionsFor as reviewOptions, makeSet as makeReviewSet, publicSet as reviewPublic, answer as reviewAnswer, dueCount as reviewDue, jstDay, COIN as REVIEW_COIN, PER_QUIZ as REVIEW_PER, ReviewError, metWords as reviewMet, makeAllSet as makeAllReview } from '../game/review.js';
import { LIMIT as CLASS_LIMIT, DESTINATIONS, DEST_BY_ID, blockedWhilePaused, placeLabel } from '../game/class-mode.js';
import { rideOf, ParkError } from '../game/themepark.js';
import { rankings, boardPayload, sanitizeWeekHist, noteWeek, selfView, classGoal } from '../game/rankings.js';
import { isPier, preparePier, pierInfo, PierError } from '../game/eiken-pier.js';
// さいきん 出した 問題の 記おく（1 人ずつ・つり・英単語ハウス・小屋・ジム・カート・📦・自習室）。`recent_json` に かるく 保存。
import { sanitizeLog as sanitizeWhGifts, grantWord as whGrantWord, grantBonus as whGrantBonus, rarest as whRarest } from '../game/wordhouse-gifts.js';
import { sanitizeRecent, recentForSave, takeRecent, pickRecent, noteAsked, noteResult as noteRecent } from '../game/recent.js';
import { BAKERY, BAKERY_DOOR, ALL_SHOPS as FOOD_ALL_SHOPS, learnFromPhrase, knows as knowsFood } from '../game/food.js';
import { stepAt as lessonStepAt } from '../game/lesson-talk.js';
import { STALLS, SHOPS as FOOD_SHOPS, BAG_MAX as FOOD_BAG_MAX, sanitizeFood, resume as resumeFood, pause as pauseFood, forSave as foodForSave, foodPayload, menuPayload, buy as buyFood, addToBag, eat as eatFood, give as giveFood, visitHome, HEARTS_MAX, FoodError, cook as cookFood, recipesPayload } from '../game/food.js';
import { KITCHEN_TIER } from '../game/town.js';
import { deviceOf } from '../usage/usage.js';
import { ask as askLesson, LessonError, MAX_HEARD as LESSON_MAX_HEARD, THANKS as LESSON_THANKS, newRun as newLessonRun, thanksVerdict, sanitizeThanks } from '../game/lesson-talk.js';
import { grantFirst } from '../game/grants.js';
import { askTalk, judgeTalk, settleTalk, adjustGift, sanitizeVillagers, blankVillagers, festivalOf, VillagerTalkError, TALK_GAP_MS } from '../game/villager-talk.js';
const LESSON_ASK_TTL_MS = 30 * 60 * 1000;   // 出した 会話の ターンに 答えられる あいだ

// 学習ログの 1 行 → 保護者レポートの 箱（roblox_events）の quiz。もう 自分で 書いて いる あそび（英検・つり島・宿題・英単語ハウス・復習）と、
// 正解・不正解では ない もの（チャット・会話・面接の 1 問ずつ・声の 判定）は null。word は 英単語の ときだけ（苦手単語の 箱に 入る）。
const ENGLISH_WORD = /^[A-Za-z][A-Za-z' -]{0,30}$/;
export function quizEventOf(row, lastQid = '') {
  const qid = String(row?.[3] || ''); const mode = String(row?.[4] || '');
  const head = qid.split(':')[0];
  if (!qid || mode === 'chat' || mode === 'speak' || mode === 'conv' || mode === 'conv-free' || mode === 'mission' || mode === 'interview') return null;
  if (['quick', 'eiken', 'fw', 'hw', 'wh', 'review', 'interview', 'conv', 'mission', 'chat', 'read', 'abc', 'shop', 'vtalk'].includes(head)) return null;
  const parts = qid.split(':');
  const data = { correct: Number(row[6]) === 1, fast: false, retry: qid === lastQid };
  const word = (w) => { if (ENGLISH_WORD.test(String(w || ''))) data.word = String(w); };
  let world = 'other';
  if (head === 'fish') { const f = FISH_BY_ID[parts[1]]; world = 'fishing'; data.level = 'Fishing'; if (f) { word(f.word); if (f.grade) data.grade = String(f.grade); } }
  else if (head === 'lesson') { world = 'island'; data.level = 'Lesson'; }
  else if (head === 'quiz') { world = 'school'; data.level = 'School'; }
  else if (head === 'gym') { world = 'gym'; data.level = 'Gym'; word(parts[2]); }
  else if (head === 'battle') { world = 'battle'; data.level = 'Battle'; }
  else if (head === 'farm') { world = 'farm'; data.level = 'Farm'; }
  else if (head === 'race' || head === 'gp') { world = 'racing'; data.level = 'Racing'; word(parts[2]); }
  else { world = 'rpg'; data.level = 'RPG'; }
  data.format = mode.slice(0, 24);
  return { world, data };
}

export const ERR = { NAME_REQUIRED: 4000, NAME_IN_USE: 4001, ROOM_FULL: 4002, NOT_ON_ROSTER: 4004, WRONG_PIN: 4005, TOO_MANY: 4006, CLASS_REQUIRED: 4007, STOPPED: 4008, CLASS_SPELLING: 4009 };
// 名簿の「先生か」を 読みなおす 間かく（admin で 保存したら すぐ。名簿が スプレッドシートの ときの ための 保険）。
const ROLE_RECHECK_MS = 60 * 1000;
const POSITION_RESTORE_MS = 2 * 60 * 60 * 1000; // restore last position only within a lesson window
// A little more room than the client shows the prompt in, so a position that arrived a
// frame late never refuses a child who is visibly standing at the counter.
const SPOT_SLACK = 1.5;
// 大工さんは じぶんの いえ（メインの島）の となりに 立って いる。戸口から この 近さ なら たのめる。
const CARPENTER_REACH = 16;
const PERFECT_BONUS_COINS = 10;
// 通話. A mesh call is every browser connected to every other one, so a room holds a
// handful rather than a class; the rest of the class is in the other rooms.
const VOICE_MAX = 6;
// How long after a child's last move or answer their time still counts as study.
const STUDY_IDLE_MS = 2 * 60 * 1000;
const VOICE_MODES = ['all', 'rooms', 'off'];   // どこでも（既定）/ みんなで はなす しまだけ / ぜんぶ止める
const SIGNAL_MAX_BYTES = 8192;     // an SDP offer is ~4KB; a candidate is a line
const SIGNAL_BURST = 120;          // per five seconds, per child   // Roblox: COIN_PERFECT_BONUS, for a clean ten
const STALE_MOVE_MS = 5000;
const GHOST_MS = 3000; // silent connected seat considered dead (heartbeat is 500 ms)
const PERSIST_ALL_MS = 30000;
const WORLD_LIMIT = 600;
// k-…＝はじめに えらべる きぐるみ（client/dist/avatars.js の AVATARS と そろえる）。
// f-…＝島の なかま 56 人（client/dist/avatar-folk-list.js。すがた えらびで えらべる・体は 町の まるい 体）。
const AVATAR_IDS = ['kai', 'mia', 'ren', 'leo', 'aya', 'noa', 'nova', 'bolt', 'k-rabbit', 'k-bear', 'k-dino', 'k-penguin', 'k-fox', 'k-frog', 'k-chick', 'k-shark', ...FOLK_IDS];

export function sanitizeName(raw) {
  return String(raw ?? '').normalize('NFKC')
    .replace(/[\p{Cc}\p{Cf}|]/gu, '')
    .replace(/[^\p{L}\p{N}\p{M} _\-ー・]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 16);
}

export function sanitizeClassCode(raw) {
  const s = String(raw ?? '').normalize('NFKC').toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 24);
  return s || 'default';
}

export function sanitizeAvatar(raw) {
  const a = raw && typeof raw === 'object' ? raw : {};
  const out = { id: AVATAR_IDS.includes(a.id) ? a.id : 'kai' };
  for (const k of ['skin', 'shirt']) if (Number.isInteger(a[k]) && a[k] >= 0 && a[k] <= 0xffffff) out[k] = a[k];
  // きせかえ. Only real items, one per slot — this string is what every other browser in
  // the class builds this child's body from, so a page cannot dress itself in something
  // that does not exist by sending it here.
  const wear = sanitizeWorn(WARDROBE, a.wear);
  if (wear.length) out.wear = wear;
  // ペット（横を 歩く）。本物の しゅるいだけ。部屋が priv.pet から 入れる（ページが 送っても 上書きされる）。
  if (SPECIES_BY_ID[a.pet]) out.pet = a.pet;
  // じてんしゃ（のって いる 1 台）。部屋が priv.bike（もって いる ものだけ）から 入れる（ページが 送っても 上書きされる）。
  if (typeof a.bike === 'string' && BIKE_BY_ID[a.bike]) out.bike = a.bike;
  return JSON.stringify(out);
}

// 入室の 総当たりの 守り：1 IP 1 分 120 回まで（学校の NAT で 100 人が 同じ IP でも 足りる。足りなければ JOIN_PER_MIN）。
// 同じ 機械の 中（検査・開発）は 数えない。
const joinHits = new Map();
const JOIN_PER_MIN = Math.max(10, Number(process.env.JOIN_PER_MIN) || 120);
function tooManyJoins(ip) {
  if (!ip || ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1') return false;
  const now = Date.now();
  const h = joinHits.get(ip);
  if (!h || now - h.at > 60_000) { joinHits.set(ip, { n: 1, at: now }); if (joinHits.size > 5000) joinHits.clear(); return false; }
  h.n += 1;
  return h.n > JOIN_PER_MIN;
}

function isTeacherKey(candidate) {
  if (!config.teacherKey || typeof candidate !== 'string' || !candidate) return false;
  const a = Buffer.from(candidate);
  const b = Buffer.from(config.teacherKey);
  return a.length === b.length && timingSafeEqual(a, b);
}

const num = (v, fallback = 0) => (Number.isFinite(v) ? v : fallback);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const parseJson = (text, fallback) => { try { return JSON.parse(text); } catch { return fallback; } };

export class ClassRoom extends Room {
  async onCreate(options) {
    this.store = options.store;
    // Roblox 連携（roblox/sync.js）。残高を両側で同じにするため、部屋を登録しておく。
    this.roblox = options.roblox || null;
    // 保護者の 👏（parent-report）。この 部屋が あるあいだ、届いたら すぐ 見せる。
    this.claps = options.claps || null;
    this.parentLink = options.parentLink || null;
    this.teacherLink = options.teacherLink || null;
    // タスクの 表（/admin/tasks）。無ければ タスクは 出さない。
    this.tasks = options.tasks || null;
    // 宿題（/admin/homework で 先生が くばった もの）。無ければ 宿題島は からっぽ。
    this.homework = options.homework || null;
    this.roadmap = options.roadmap || null;
    // よみもの島（多読）の 記録（reading/store.js）。無ければ 本だなは 出るが 記録は のこらない（テスト）。
    this.reading = options.reading || null;
    this.phonics = options.phonics || null; // フォニックスの おとの 版（ろくおんが かわると かわる）
    this.abc = options.abc || null; // 「ABC と おと」（幼児モードの カード）の 記録と 教室の 設定
    // 使用履歴（/admin/usage・usage/store.js）：日ごとの 箱に 1 秒ずつ。無ければ 何も しない（テスト）。
    this.usage = options.usage || null;
    // 幼児モード（classroom/kids-store.js）。画面の 出し分けだけ（判定・コイン・記録は 同じ）。
    this.kids = options.kids || null;
    this.kidsVersion = this.kids?.version ?? 0;
    this.taskQueue = new Set();
    this.claps?.rooms?.add(this);
    if (this.roblox?.enabled) this.roblox.rooms.add(this);
    this.classCode = sanitizeClassCode(options.classCode);
    this.maxClients = config.maxClients;
    // 1 room = 1 class: when the class room is full, joinOrCreate must fail instead of
    // silently opening a second room for the same class.
    const existing = await matchMaker.query({ name: 'class', classCode: options.classCode });
    if (existing.some((r) => r.roomId !== this.roomId)) throw new ServerError(ERR.ROOM_FULL, 'class is full');
    // 記録は「クラスコード（小文字に そろえた もの）＋なまえ」。'Sakura' と 'sakura' は 同じ 記録なのに、部屋わけ
    // （filterBy）は 入力の まま くらべるので、2 つ目の 部屋が できて しまう。そう なると 同じ 子の 記録を 2 つの 部屋が
    // べつべつに 書きかえ（買った ものが 消える）、「その なまえは つかわれて いる」の 守りも すりぬける。2 つ目は 作らない。
    const siblings = await matchMaker.query({ name: 'class' });
    if (siblings.some((r) => r.roomId !== this.roomId && sanitizeClassCode(r.metadata?.classCode ?? r.classCode) === this.classCode)) {
      throw new ServerError(ERR.CLASS_SPELLING, 'class code spelled differently');
    }
    this.setMetadata({ classCode: this.classCode });
    this.setState(new RoomState());
    this.state.classCode = this.classCode;
    this.state.stageOpen = stageReady();
    this.setPatchRate(config.patchRateMs);
    this.priv = new Map(); // sessionId -> private server-side record
    // 授業モード（game/class-mode.js）。**ストップ中の 生徒の 答え・買い物などは 部屋が 受けつけない**：
    // 画面に 出す「Listen to your teacher!」だけで 止めると、ページを いじれば 止まらない。
    // ここで onMessage を 1 枚 つつみ、止まっている 間は 生徒の 該当メッセージを 捨てる。
    this.classMode = { paused: false, token: 0, resumeTimer: null, lastGather: 0, lastMove: 0, lastReq: new Map(), run: null, runSeq: 0 };
    const rawOnMessage = this.onMessage.bind(this);
    this.onMessage = (type, cb) => rawOnMessage(type, (client, msg) => {
      if (!this.msgAllowed(client)) return;
      if (this.classMode.paused && blockedWhilePaused(type) && this.state.players.get(client.sessionId)?.role !== 'teacher') return;
      return cb(client, msg);
    });
    this.onMessage('class:get', (client) => this.onClassGet(client));
    this.onMessage('class:gather', (client, msg) => this.onClassGather(client, msg));
    this.onMessage('class:freeze', (client, msg) => this.onClassFreeze(client, msg));
    this.onMessage('class:review', (client) => this.onClassReview(client).catch((err) => log.warn(`[room ${this.roomId}] class review failed:`, err?.message || err)));
    this.onMessage('class:move', (client, msg) => this.onClassMove(client, msg));
    this.onMessage('review:start', (client, msg) => this.onReviewStart(client, msg).catch((err) => log.warn(`[room ${this.roomId}] review start failed:`, err?.message || err)));
    this.onMessage('review:answer', (client, msg) => this.onReviewAnswer(client, msg));
    this.onMessage('review:quit', (client) => { const p = this.priv.get(client.sessionId); if (p) p.review = null; });

    this.onMessage('move', (client, msg) => this.onMove(client, msg));
    this.onMessage('answer', (client, msg) => this.onAnswer(client, msg));
    this.onMessage('lesson:ask', (client, msg) => this.onLessonAsk(client, msg));
    this.onMessage('economy', (client, msg) => this.onEconomy(client, msg));
    this.onMessage('progress', (client, msg) => this.onProgress(client, msg));
    this.onMessage('chat', (client, msg) => this.onChat(client, msg));
    this.onMessage('teacher', (client, msg) => {
      // **投げっぱなしにしない。** `carryover` は保存を読み書きするので失敗しうる。
      // 捕まえないと unhandled rejection になり、授業中のクラス全員が切れる。
      this.onTeacher(client, msg).catch((err) => {
        log.warn(`[room ${this.roomId}] teacher command failed:`, err?.message || err);
        try { client.send('teacher:ack', { cmd: msg?.cmd || '', ok: false, error: 'server error' }); } catch { /* 切れている */ }
      });
    });
    this.onMessage('mission:start', (client, msg) => this.onMissionStart(client, msg));
    this.onMessage('mission:arrive', (client) => this.onMissionArrive(client));
    this.onMessage('mission:say', (client, msg) => this.onMissionSay(client, msg));
    this.onMessage('mission:deliver', (client) => this.onMissionDeliver(client));
    this.onMessage('mission:quit', (client) => this.onMissionQuit(client));
    this.onMessage('quiz:start', (client, msg) => this.onQuizStart(client, msg));
    this.onMessage('quiz:answer', (client, msg) => this.onQuizAnswer(client, msg));
    this.onMessage('quiz:quit', (client) => this.onQuizQuit(client));
    this.onMessage('kart:start', (client, msg) => this.onKartStart(client, msg));
    this.onMessage('kart:answer', (client, msg) => this.onKartAnswer(client, msg));
    this.onMessage('gym:start', (client, msg) => this.onGymStart(client, msg));
    this.onMessage('gym:answer', (client, msg) => this.onGymAnswer(client, msg));
    this.onMessage('gym:quit', (client) => this.onGymQuit(client));
    this.onMessage('eiken:start', (client, msg) => this.onEikenStart(client, msg));
    this.onMessage('eiken:answer', (client, msg) => this.onEikenAnswer(client, msg));
    this.onMessage('eiken:quit', (client) => this.onEikenQuit(client));
    this.onMessage('interview:start', (client, msg) => this.onInterviewStart(client, msg));
    this.onMessage('interview:say', (client, msg) => this.onInterviewSay(client, msg));
    this.onMessage('interview:quit', (client) => this.onInterviewQuit(client));
    this.onMessage('battle:start', (client, msg) => this.onBattleStart(client, msg));
    this.onMessage('battle:waza', (client, msg) => this.onBattleWaza(client, msg));
    this.onMessage('battle:answer', (client, msg) => this.onBattleAnswer(client, msg));
    this.onMessage('battle:quit', (client) => this.onBattleQuit(client));
    this.onMessage('fish:feed', (client, msg) => this.onFishFeed(client, msg));
    this.onMessage('pet:hatch', (client) => this.onPetHatch(client));
    this.onMessage('pet:act', (client, msg) => this.onPetAct(client, msg));
    this.onMessage('rank', (client) => this.onRank(client));
    this.onMessage('parent:qr', (client) => this.onParentQr(client));
    this.onMessage('ghost:hit', (client, msg) => this.onGhostHit(client, msg));
    this.onMessage('block:list', (client) => client.send('block:shop', this.shopPayload(client.sessionId)));
    this.onMessage('block:buy', (client, msg) => this.onBlockBuy(client, msg));
    // BLOCKWILD の中の店（U-Speak コイン）：ブロックは同じ棚から、武器などは blockwild-gear.json から。
    this.onMessage('bw:shop', (client) => client.send('bw:shop', { gear: [...GEAR.values()].map(gearPayload), ...this.shopPayload(client.sessionId) }));
    this.onMessage('bw:buy', (client, msg) => this.onBwBuy(client, msg));
    this.onMessage('room:enter', (client) => this.onRoomEnter(client));
    this.onMessage('room:place', (client, msg) => this.onRoomPlace(client, msg));
    this.onMessage('room:remove', (client, msg) => this.onRoomRemove(client, msg));
    this.onMessage('room:move', (client) => this.onRoomMove(client));
    // 大工さんの 増築（town.js）。room:move（ふどうさん）も 同じ 道を とおる。
    this.onMessage('build:peek', (client) => this.onBuildPeek(client));
    this.onMessage('build:order', (client, msg) => this.onBuildOrder(client, msg));
    this.onMessage('land:open', (client) => this.onLandOpen(client));
    this.onMessage('land:buy', (client, msg) => this.onLandBuy(client, msg));
    this.onMessage('land:restyle', (client, msg) => this.onLandRestyle(client, msg));
    this.onMessage('land:enter', (client, msg) => this.onLandEnter(client, msg));
    this.onMessage('land:board', (client) => this.onLandBoard(client));
    this.onMessage('land:visit', (client, msg) => this.onLandVisit(client, msg));
    // つり島（Roblox の釣りワールド）：ゾーンの小屋で 問題 → タイミング → くじ → 図鑑・売る。
    this.onMessage('fw:open', (client, msg) => this.onFwOpen(client, msg));
    this.onMessage('fw:cast', (client, msg) => this.onFwCast(client, msg));
    this.onMessage('fw:answer', (client, msg) => this.onFwAnswer(client, msg));
    this.onMessage('fw:reel', (client, msg) => this.onFwReel(client, msg));
    this.onMessage('fw:sell', (client, msg) => this.onFwSell(client, msg));
    // U-Speak島の つり：なげた ときに 部屋が 魚を 引く。答えは その 魚にだけ 2 回まで。
    this.onMessage('fish:cast', (client, msg) => this.onFishCast(client, msg));
    this.onMessage('fw:cancel', (client) => this.onFwCancel(client));
    // すいぞくかん（ページの venue.js）：その 子が つり島で つった さかなの 名前だけ（見るだけ・位置も 回数も 関係 ない）。
    this.onMessage('fw:peek', (client) => { const priv = this.priv.get(client.sessionId); if (priv) client.send('fw:dex', { dex: [...(priv.fw?.dex || [])] }); });
    // 宿題島：先生が くばった 宿題を 7 形式で とく。答えあわせは つり島と 同じ（1 回 まちがえたら もう 1 回）。
    this.onMessage('hw:list', (client) => this.onHwList(client));
    // ロードマップ（game/roadmap.js・roadmap/service.js）。見るだけ。段階を 上げるのは サーバーが 条件を 見て。
    this.onMessage('rm:get', (client) => this.onRoadmap(client).catch((err) => log.warn(`[room ${this.roomId}] roadmap failed:`, err?.message || err)));
    this.onMessage('hw:start', (client, msg) => this.onHwStart(client, msg));
    // 「ABC と おと」（幼児モードの カード）：もじ → おと → つなげて よむ → つづる。正解・すすみ・記録は ここ（game/abc.js）。
    for (const type of ['open', 'start', 'answer']) {
      this.onMessage(`abc:${type}`, (client, msg) => this.onAbc(type, client, msg || {}).catch((err) => { log.warn(`[room ${this.roomId}] abc:${type} failed:`, err?.message || err); client.send('abc:error', { reason: 'failed' }); }));
    }
    // よみもの島：本だな → 1 冊（きく・よむ・おんどく・クイズ）。クイズの 正解・✓・コインは ここ（game/reading.js）。
    for (const type of ['shelf', 'open', 'step', 'aloud', 'quiz', 'answer']) {
      this.onMessage(`read:${type}`, (client, msg) => this.onRead(type, client, msg || {}).catch((err) => { log.warn(`[room ${this.roomId}] read:${type} failed:`, err?.message || err); client.send('read:error', { reason: 'server' }); }));
    }
    this.onMessage('hw:answer', (client, msg) => this.onHwAnswer(client, msg));
    this.onMessage('hw:next', (client) => { const priv = this.priv.get(client.sessionId); if (priv?.hw && !priv.hw.q) this.hwNext(client); });
    this.onMessage('hw:quit', (client) => { const priv = this.priv.get(client.sessionId); if (priv) priv.hw = null; });
    // メインの島（2D）。英単語ハウス・島にいた時間。つり場とかいとりやは fw:* の spot 'main'。
    this.onMessage('wh:start', (client, msg) => this.onWhStart(client, msg));
    this.onMessage('wh:answer', (client, msg) => this.onWhAnswer(client, msg));
    this.onMessage('wh:quit', (client) => { const priv = this.priv.get(client.sessionId); if (priv) priv.wh = null; });
    this.onMessage('main:enter', (client) => this.onMainEnter(client));
    this.onMessage('bag:get', (client) => this.onBagGet(client));
    this.onMessage('food:get', (client) => { const priv = this.priv.get(client.sessionId); if (priv) client.send('food:state', foodPayload(priv.food)); });
    this.onMessage('food:open', (client, msg) => this.onFoodOpen(client, msg));
    this.onMessage('food:buy', (client, msg) => this.onFoodBuy(client, msg));
    // お店で 英語を つかって 買う（game/shop-order.js）：「What would you like?」→ 3 つから えらぶ／言う → 部屋が 買いものを 通す。
    this.onMessage('order:start', (client, msg) => this.onOrderStart(client, msg));
    this.onMessage('clerk:start', (client, msg) => this.onClerkStart(client, msg));
    this.onMessage('clerk:answer', (client, msg) => this.onClerkAnswer(client, msg));
    this.onMessage('order:answer', (client, msg) => this.onOrderAnswer(client, msg));
    this.onMessage('order:quit', (client) => { const priv = this.priv.get(client.sessionId); if (priv) priv.order = null; });
    this.onMessage('food:eat', (client, msg) => this.onFoodEat(client, msg));
    // じぶんの いえの キッチン（増築した へや・2026-11）：りょうりの 一覧と、つくる。
    this.onMessage('food:recipes', (client) => client.send('food:recipes', { recipes: recipesPayload() }));
    this.onMessage('food:cook', (client, msg) => this.onFoodCook(client, msg));
    this.onMessage('food:give', (client, msg) => this.onFoodGive(client, msg));
    this.onMessage('vtalk:ask', (client, msg) => this.onVillagerAsk(client, msg));
    this.onMessage('vtalk:answer', (client, msg) => this.onVillagerAnswer(client, msg));
    this.onMessage('home:visit', (client, msg) => this.onHomeVisit(client, msg));
    this.onMessage('park:ride', (client, msg) => this.onParkRide(client, msg));
    this.onMessage('main:leave', (client) => this.onMainLeave(client.sessionId));
    this.onMessage('prop:list', (client) => {
      // 工事が おわって いたら、かぐ屋・へやの パソコンを ひらいた ときにも 大きく して しらせる。
      this.settleRoom(client.sessionId);
      client.send('prop:shop', this.propShopPayload(client.sessionId));
      if (this.priv.get(client.sessionId)?.room?.built) client.send('build:state', this.buildState(client.sessionId));
    });
    this.onMessage('prop:buy', (client, msg) => this.onPropBuy(client, msg));
    this.onMessage('plaza:enter', (client) => this.onPlazaEnter(client));
    this.onMessage('plaza:place', (client, msg) => this.onPlazaPlace(client, msg));
    this.onMessage('plaza:remove', (client, msg) => this.onPlazaRemove(client, msg));
    this.onMessage('ride:list', (client) => client.send('ride:garage', this.garagePayload(client.sessionId)));
    this.onMessage('ride:buy', (client, msg) => this.onRideBuy(client, msg));
    this.onMessage('ride:equip', (client, msg) => this.onRideEquip(client, msg));
    this.onMessage('race:join', (client) => this.onRaceJoin(client));
    this.onMessage('race:leave', (client) => this.onRaceLeave(client, 'left'));
    this.onMessage('race:gate', (client, msg) => this.onRaceGate(client, msg));
    this.onMessage('race:item', (client, msg) => this.onRaceItem(client, msg));
    this.onMessage('gp:join', (client) => this.onGpJoin(client));
    this.onMessage('gp:leave', (client) => this.onGpLeave(client, 'left'));
    this.onMessage('gp:cp', (client, msg) => this.onGpCp(client, msg));
    this.onMessage('gp:item', (client, msg) => this.onGpItem(client, msg));
    this.onMessage('dash:get', (client) => this.onDashboard(client));
    // タスク：ページにしか 分からない こと（画面を ひらいた・はなしかけた）。名前は engine.js の UI_EVENTS だけ。
    this.onMessage('task:ui', (client, msg) => this.onTaskUi(client, msg));
    this.onMessage('task:skip', (client, msg) => this.onTaskSkip(client, msg));
    this.onMessage('task:unskip', (client) => this.onTaskUnskip(client));
    this.onMessage('tasks:get', (client) => this.taskSend(client.sessionId, true));
    this.onMessage('quick:start', (client, msg) => this.onQuickStart(client, msg));
    this.onMessage('quick:answer', (client, msg) => this.onQuickAnswer(client, msg));
    this.onMessage('quick:quit', (client) => { const priv = this.priv.get(client.sessionId); if (priv) priv.quick = null; client.send('quick:closed', { reason: 'quit' }); });
    this.onMessage('wear:list', (client) => this.onWearList(client));
    // ぼくじょう島. One question at a time, every answer judged here (game/farm.js).
    this.onMessage('farm:peek', (client) => this.onFarmPeek(client));
    this.onMessage('farm:open', (client, msg) => this.onFarmOpen(client, msg));
    this.onMessage('farm:act', (client, msg) => this.onFarmAct(client, msg));
    this.onMessage('farm:answer', (client, msg) => this.onFarmAnswer(client, msg));
    this.onMessage('farm:board', (client) => this.onFarmBoard(client));
    this.onMessage('wear:buy', (client, msg) => this.onWearBuy(client, msg));
    this.onMessage('wear:put', (client, msg) => this.onWearPut(client, msg));
    this.onMessage('bike:ride', (client, msg) => this.onBikeRide(client, msg));
    this.onMessage('profile', (client, msg) => {
      const player = this.state.players.get(client.sessionId);
      const priv = this.priv.get(client.sessionId);
      if (!player) return;
      // Choosing a different face does not undress you, and a page cannot dress itself by
      // putting `wear` in a profile message: the outfit is whatever the room has recorded.
      player.avatar = sanitizeAvatar({ ...(msg?.avatar && typeof msg.avatar === 'object' ? msg.avatar : {}), wear: priv?.worn || [], pet: priv?.pet?.species, bike: priv?.bike });
    });
    this.onMessage('wallet:get', (client) => client.send('wallet', { ok: true, op: 'get', ...this.walletPayload(client.sessionId) }));
    this.onMessage('conv:list', (client) => client.send('conv:spots', { island: CONV.id, spots: convSpots() }));
    this.onMessage('conv:start', (client, msg) => this.onConvStart(client, msg));
    this.onMessage('conv:say', (client, msg) => this.onConvSay(client, msg));
    this.onMessage('conv:end', (client) => this.onConvEnd(client, 'quit'));
    this.onMessage('voice:join', (client) => this.onVoiceJoin(client));
    this.onMessage('voice:leave', (client) => this.onVoiceLeave(client, 'left'));
    this.onMessage('voice:msg', (client, msg) => this.onVoiceMsg(client, msg));
    this.onMessage('rtc:signal', (client, msg) => this.onRtcSignal(client, msg));
    this.onMessage('ping', (client, t) => client.send('pong', { t: Number.isFinite(t) ? t : 0, server: Date.now() }));

    this.tutor = options.tutor || createTutor();
    // The register is read once per class and cached; the gate below decides who is let
    // in, and in the default 'open' mode it never even looks.
    this.gate = options.gate || createGate({
      store: this.store, roster: options.roster || this.store, ttlMs: config.rosterTtlMs,
      // ACCESS_MODE when set; otherwise the admin page's switch, read on every check.
      mode: options.access ? () => options.access.mode() : config.accessMode,
      version: () => options.access?.version ?? 0,
      snapshotPath: `${config.dataDir.replace(/\/$/, '')}/roster-snapshot.json`, log,
    });
    // 名簿の 版（admin で 保存すると あがる）。かわったら・1 分ごとに 先生か どうかを 読みなおす（tick）。
    this.accessVersion = () => options.access?.version ?? 0;
    this.rolesVersion = this.accessVersion();
    this.rolesCheckedAt = Date.now();
    // Who has a microphone open, and where they were standing when they opened it.
    this.voice = new Map();          // sessionId -> { room, at }
    this.race = null;                // のりもの島: one race per class, or none
    this.gp = null;                  // the grand prix: one per class, on its own circuit
    this.gpTimer = null;             // …and its own 10 Hz clock, only while one is running
    this.stage = new Set();          // sessionIds a teacher has put on the stage (big rooms)
    this.lastPersistAll = Date.now();
    // The sky is a function of the wall clock, so there is nothing to start or store —
    // only the moment the phase turns has to be noticed, to put the ghosts out.
    this.phase = phaseAt(this.worldNow()).id;
    this.ghostsOut = new Set(this.phase === 'night' ? NIGHT.ids : []);
    this.ghostBack = new Map();   // id -> when it drifts back, while the night lasts
    this.setSimulationInterval(() => this.tick(), 1000);
    log.info(`[room ${this.roomId}] created class=${this.classCode} max=${this.maxClients} patch=${config.patchRateMs}ms`);
  }

  // ---- lifecycle -------------------------------------------------------------

  async onAuth(client, options, request) {
    // 1 つの IP から 短い 時間に 入ろうと しすぎたら ことわる（名前・あいことばの 総当たりの 守り）。
    const ip = request?.headers?.['fly-client-ip'] || request?.socket?.remoteAddress || '';
    if (tooManyJoins(ip)) throw new ServerError(ERR.TOO_MANY, 'too many attempts');
    // クラスコード（クラスの あいことば）が ないと 入れない（2026-10。ひとりで あそぶ も なくした）。
    if (this.classCode === 'default') throw new ServerError(ERR.CLASS_REQUIRED, 'class required');
    const name = sanitizeName(options?.name);
    if (!name) throw new ServerError(ERR.NAME_REQUIRED, 'name required');
    // 先生は 2 とおり：講師キーを 持っている 人と、admin の 名簿で「先生」に ✓ ＋ あいことば が 合った 人。
    // ロビーの「先生用」の 1 つの 入力が、講師キーにも 先生の あいことばにも なる。
    const byKey = isTeacherKey(options?.teacherKey);
    // 2026-11：先生パスワードは なくした。名簿の「先生」列が true の ユーザーネームなら 先生（講師キーは 運営用に のこす）。
    const listed = !byKey && !!(await this.gate.isTeacher?.({ classCode: this.classCode, name }));
    const role = byKey || listed ? 'teacher' : 'student';
    // 入場ゲート. A refusal here is a locked door, so the gate is written never to throw
    // and never to refuse a child it has seen before.
    const pass = await this.gate.allow({ classCode: this.classCode, name, role, byKey, pin: typeof options?.pin === 'string' ? options.pin : '' });
    if (!pass.ok) {
      log.warn(`[room ${this.roomId}] refused ${who(name)} for class=${this.classCode} (${pass.reason})`);
      if (pass.reason === 'wrong pin') throw new ServerError(ERR.WRONG_PIN, 'wrong password');
      if (pass.reason === 'stopped') throw new ServerError(ERR.STOPPED, 'account stopped');
      throw new ServerError(ERR.NOT_ON_ROSTER, 'not on the class register');
    }
    for (const [id, p] of this.state.players) {
      if (p.name !== name || !p.connected || id === client.sessionId) continue;
      // Live clients send a move/heartbeat at least every 500 ms. A seat that has been
      // silent for GHOST_MS is a dead socket the transport has not noticed yet (iPad
      // suspended mid-connection): evict it so the returning student can take over now
      // instead of waiting for the ping timeout.
      const priv = this.priv.get(id);
      const silentFor = Date.now() - (priv?.lastMoveAt || 0);
      if (silentFor < GHOST_MS) throw new ServerError(ERR.NAME_IN_USE, 'name in use');
      p.connected = false;
      const ghost = this.clients.find((c) => c.sessionId === id);
      log.info(`[room ${this.roomId}] evicting silent seat ${who(name)} (${id}, ${silentFor}ms)`);
      ghost?.leave(4003);
    }
    return { name, role, byKey, avatar: sanitizeAvatar(options?.avatar), device: deviceOf(request?.headers?.['user-agent'], options?.device) };
  }

  async onJoin(client, options, auth) {
    client.userData = { name: auth.name, role: auth.role };
    const now = Date.now();
    let priv = null;
    let restored = false;
    let position = null;

    // 1. Take over a seat that is still waiting for reconnection (page reload lost the token).
    const previousId = this.findDisconnectedByName(auth.name);
    if (previousId) {
      const old = this.state.players.get(previousId);
      priv = this.priv.get(previousId);
      this.priv.delete(previousId);
      this.state.players.delete(previousId);
      priv.reconnect?.reject(new Error('seat taken over by a new connection'));
      priv.reconnect = null;
      restored = true;
      this.usage?.end(previousId, now);
      position = { space: old.space, x: old.x, z: old.z };
    } else {
      // 2. Otherwise load the persisted record (Google Sheets / file).
      let record = null;
      try { record = await this.store.loadPlayer(this.classCode, auth.name); } catch (err) { log.warn(`[room ${this.roomId}] loadPlayer failed:`, err.message); }
      priv = this.privFromRecord(record || blankPlayerRecord(this.classCode, auth.name));
      restored = !!record;
      // Roblox に1度でも入った子は、**残高 = Roblox の最新値 ＋ まだ届いていない Web の増減**。
      // まだの子は、これまで通り Web の残高のまま。
      if (this.roblox?.enabled) {
        try {
          const username = this.roblox.usernameFor(this.classCode, auth.name);
          const bal = await this.roblox.balanceOf(username);
          if (bal) { priv.wallet.coins = bal.balance; priv.robloxSynced = true; }
          // まだ Roblox が 残高を 教えてくれていない 子：Web の コインを 行に のせておく（はじめての 同期で 消えないように）。
          else await this.roblox.carryOver(username, priv.wallet.coins);
        } catch (err) { log.warn(`[room ${this.roomId}] roblox balance failed:`, err.message); }
      }
      const lastSeen = Date.parse(record?.last_seen || '') || 0;
      if (record && record.space && now - lastSeen < POSITION_RESTORE_MS) position = { space: record.space, x: record.x, z: record.z };
    }
    priv.lastMoveAt = now;
    // 講師キーで 入った 先生か（名簿の 先生は あとで 名簿が かわると 生徒に もどる。recheckRoles）。
    priv.byKey = !!auth.byKey;
    this.priv.set(client.sessionId, priv);
    priv.premium = !!(await this.gate?.isPremium?.({ classCode: this.classCode, name: auth.name }));
    // 名簿に ある 子か（先生は いつも）。ページは これを 覚えて、ひとりで あそぶ（オフライン）を 期限なしに する。
    priv.onRoster = auth.role === 'teacher' || !!(await this.gate?.onRegister?.({ classCode: this.classCode, name: auth.name }));
    priv.kids = this.kidsFor(auth.role, auth.name);
    WALLET_WATCH.set(priv.wallet, (op) => { taskOp(priv.tasks, op); this.taskTouch(client.sessionId); });

    const player = new Player();
    player.name = auth.name;
    // The outfit is the record's, not the joining page's: a child who bought a crown last
    // week is wearing it when they come back, on everyone's screen.
    player.avatar = sanitizeAvatar({ ...parseJson(auth.avatar, {}), wear: priv.worn, pet: priv.pet?.species, bike: priv.bike });
    player.role = auth.role;
    player.connected = true;
    if (position) { player.space = position.space; player.x = position.x; player.z = position.z; }
    player.level = priv.progress.level;
    this.state.players.set(client.sessionId, player);
    if (auth.role === 'teacher') this.state.teacherId = client.sessionId;
    else this.usage?.join(client.sessionId, this.classCode, auth.name, { device: auth.device, now });

    // The day's bonus is banked before `welcome` is built, so the page never shows a coin
    // count it has to correct a moment later. The popup follows the welcome.
    const bonus = this.claimDaily(client.sessionId);
    resumeFood(this.priv.get(client.sessionId).food); // おなかは つながっている間だけ へる
    client.send('welcome', this.welcomePayload(client.sessionId, restored, position));
    if (bonus) client.send('login:bonus', bonus);
    this.deliverClaps(client.sessionId);
    // 授業の とちゅうで 入ってきた 子にも、ストップ中なら ストップを かける。
    if (this.classMode.paused && auth.role !== 'teacher') client.send('class:pause', { by: '' });
    this.scheduleReviewOffer(client.sessionId);
    this.scheduleRoadmapCheck(client.sessionId, 8000);
    this.persist(client.sessionId);
    this.taskTouch(client.sessionId);
    log.info(`[room ${this.roomId}] join ${auth.role} ${who(auth.name)} (${client.sessionId}) restored=${restored} clients=${this.clients.length}`);
  }

  // 名簿の「先生か」を 読みなおす。先生は 入った ときに 1 回 決めていたので、admin で false に しても
  // 入ったままの 人・つなぎなおした 人は 先生の まま（授業モードの ボタンが 出たまま）だった。
  // 講師キーで 入った 人は キーが 先生の しるしなので そのまま。かわったら 本人に 'role' を おくる。
  async recheckRole(id) {
    const player = this.state.players.get(id);
    const priv = this.priv.get(id);
    // 停止：admin で「停止」に したら 入ったままの 人も 出す（講師キーで 入った 人は そのまま）。
    if (player && priv && !priv.byKey && this.gate?.isStopped && await this.gate.isStopped({ classCode: this.classCode, name: player.name })) {
      log.info(`[room ${this.roomId}] ${who(player.name)} was stopped in the register: leaving`);
      try { this.clientOf(id)?.leave(ERR.STOPPED); } catch { /* もう いない */ }
      return false;
    }
    // プレミアム も 名簿で かわる（admin で オンに したら 入ったままの 子にも すぐ 効く）。
    if (player && priv && this.gate?.isPremium) {
      const on = !!(await this.gate.isPremium({ classCode: this.classCode, name: player.name }));
      if (on !== !!priv.premium) {
        priv.premium = on;
        this.clientOf(id)?.send('premium', this.premiumPayload(id));
        this.taskSend(id, true);
      }
    }
    // 幼児モード も 先生が かえたら 入ったままの 子に とどく（先生は いつも ふつうの 画面）。
    if (player && priv && this.kids) {
      const on = this.kidsFor(player.role, player.name);
      if (on !== !!priv.kids) { priv.kids = on; this.clientOf(id)?.send('kids', { kids: on }); }
    }
    if (!player || !priv || priv.byKey || !this.gate?.isTeacher) return false;
    const want = (await this.gate.isTeacher({ classCode: this.classCode, name: player.name })) ? 'teacher' : 'student';
    if (want === player.role || !this.state.players.has(id)) return false;
    player.role = want;
    const client = this.clients.find((c) => c.sessionId === id);
    if (client?.userData) client.userData.role = want;
    if (want === 'teacher' && player.connected && !this.state.teacherId) this.state.teacherId = id;
    if (want !== 'teacher' && this.state.teacherId === id) {
      let next = '';
      for (const [pid, p] of this.state.players) if (pid !== id && p.role === 'teacher' && p.connected) { next = pid; break; }
      this.state.teacherId = next;
    }
    client?.send('role', { role: want, teacherId: this.state.teacherId });
    if (this.kids) { const on = this.kidsFor(want, player.name); if (on !== !!priv.kids) { priv.kids = on; client?.send('kids', { kids: on }); } }
    log.info(`[room ${this.roomId}] role of ${who(player.name)} is now ${want} (register)`);
    return true;
  }
  kidsFor(role, name) { return role !== 'teacher' && !!this.kids?.isKids(this.classCode, name); }
  async recheckRoles() {
    if (this.rolesChecking) return;
    this.rolesChecking = true;
    // 先生が 宿題を くばった・しめきりが かわった ときも 1 分 いないに 左の カードに とどく（同じ 中身なら おくらない）。
    try { for (const id of [...this.state.players.keys()]) { await this.recheckRole(id); this.taskSend(id); } }
    catch (err) { log.warn(`[room ${this.roomId}] role recheck failed:`, err?.message || err); }
    finally { this.rolesChecking = false; this.rolesCheckedAt = Date.now(); }
  }

  async onLeave(client, consented) {
    const id = client.sessionId;
    const player = this.state.players.get(id);
    const priv = this.priv.get(id);
    if (!player || !priv) return;
    player.connected = false;
    this.onMainLeave(id);
    pauseFood(priv.food);
    this.dropVoice(id, 'gone');
    if (this.state.teacherId === id) this.state.teacherId = '';
    this.persist(id);
    if (consented) { this.remove(id); return; }
    try {
      priv.reconnect = this.allowReconnection(client, config.reconnectGraceSec);
      const newClient = await priv.reconnect; // the old client object is stale after this
      priv.reconnect = null;
      priv.lastMoveAt = Date.now();
      player.connected = true;
      // つなぎなおし（トークン）は onAuth を 通らないので、名簿の「先生か」を ここで 読みなおす。
      await this.recheckRole(id);
      if (player.role === 'teacher') this.state.teacherId = id;
      resumeFood(priv.food);
      newClient.send('welcome', this.welcomePayload(id, true, null));
      log.info(`[room ${this.roomId}] reconnected ${who(player.name)} (${id})`);
    } catch {
      this.remove(id);
    }
  }

  onDispose() {
    this.claps?.rooms?.delete(this);
    // A plain timer outlives the room unless it is cleared, and a leaked one keeps the
    // process alive after the last class has gone home.
    clearTimeout(this.classMode?.resumeTimer);
    clearTimeout(this.classMode?.run?.timer);
    this.gpClockOff();
    this.roblox?.rooms.delete(this);
    if (!this.priv) return undefined; // creation was refused before state existed
    for (const id of this.priv.keys()) { this.persist(id); this.usage?.end(id); }
    log.info(`[room ${this.roomId}] disposed class=${this.classCode}`);
    return this.store.flush().catch((err) => log.warn('[room] final flush failed:', err.message));
  }

  remove(id) {
    if (!this.priv.has(id) && !this.state.players.has(id)) return;
    const name = this.state.players.get(id)?.name;
    this.usage?.end(id);
    this.priv.delete(id);
    this.state.players.delete(id);
    this.msgBuckets?.delete(id);
    if (this.state.teacherId === id) this.state.teacherId = '';
    log.info(`[room ${this.roomId}] left ${who(name)} (${id}) clients=${this.clients.length}`);
  }

  findDisconnectedByName(name) {
    for (const [id, p] of this.state.players) if (p.name === name && !p.connected) return id;
    return null;
  }

  // 1 人の ページの メッセージの 数（トークンの バケツ）。あふれた ぶんは すてる（部屋 全体が おそく ならない ように）。
  msgAllowed(client) {
    const now = Date.now();
    let b = this.msgBuckets?.get(client.sessionId);
    if (!this.msgBuckets) this.msgBuckets = new Map();
    if (!b) { b = { tokens: MSG_BURST, at: now, warned: 0 }; this.msgBuckets.set(client.sessionId, b); }
    b.tokens = Math.min(MSG_BURST, b.tokens + ((now - b.at) / 1000) * MSG_RATE);
    b.at = now;
    if (b.tokens < 1) {
      if (now - b.warned > 10_000) { b.warned = now; log.warn(`[room ${this.roomId}] dropping messages from ${client.sessionId} (flood)`); }
      return false;
    }
    b.tokens -= 1;
    return true;
  }

  // ランキングは 1 回ごとに 部屋の 全員を 保存してから クラスの 記録 ぜんぶを 読む。1 人 1 秒に 1 回。
  boardOk(client, key) {
    const priv = this.priv.get(client.sessionId);
    if (!priv) return false;
    const now = Date.now();
    priv.boardAt ||= {};
    if (now - (priv.boardAt[key] || 0) < BOARD_GAP_MS) return false;
    priv.boardAt[key] = now;
    return true;
  }

  // 上限の なかった 練習の コイン（ことばの 答え・小屋・カート・ジム）を、きょうの 上限の 中で はらう。はらった 数を かえす。
  payCapped(sessionId, kind, cap, amount, id) {
    const priv = this.priv.get(sessionId);
    if (!priv || !(amount > 0)) return 0;
    const paid = DAY_BUDGET.take(this.classCode, priv.name, kind, amount, cap);
    if (paid <= 0) return 0;
    const entry = applyOp(priv.wallet, { type: 'award', amount: paid, id });
    this.store.appendCoin(this.coinRow(sessionId, entry));
    return paid;
  }
  // 定型文の XP（1 タップ 1 XP）は 1 日 PHRASE_XP_CAP 回まで。ボタンの 連打で 今週の XP の ランキングを 動かせない ように。
  phraseXp(priv) { return DAY_BUDGET.take(this.classCode, priv.name, 'phrase', REWARDS.phrase.xp, PHRASE_XP_CAP); }
  payPractice(sessionId, amount, id) { return this.payCapped(sessionId, 'practice', PRACTICE_CAP, amount, id); }

  // AI の 回数（英会話島・おつかい・面接の ひとこと）。1 日 1 人 config.ai.dailyTurnsPerStudent まで。入りなおしで もどらない。
  aiTurnsLeft(priv) { return DAY_BUDGET.left(this.classCode, priv.name, 'ai', config.ai.dailyTurnsPerStudent); }
  aiSpend(priv) {
    DAY_BUDGET.add(this.classCode, priv.name, 'ai', 1);
    // 使用履歴：AI の 回数だけ（会話の 中身は 入れない）。
    if (this.usage) for (const [id, p] of this.priv) if (p === priv) { this.usage.count(id, { ai: 1 }); break; }
  }

  // ---- messages ----------------------------------------------------------------

  onMove(client, msg) {
    const player = this.state.players.get(client.sessionId);
    const priv = this.priv.get(client.sessionId);
    if (!player || !priv || !msg || typeof msg !== 'object') return;
    if (typeof msg.s === 'string' && SPACE_RE.test(msg.s)) {
      // Walking out of the room is hanging up. Nobody presses anything to leave a call
      // here, the same way nobody presses anything to leave a building.
      if (player.space !== msg.s && this.voice.has(client.sessionId)) this.dropVoice(client.sessionId, 'moved');
      if (player.space !== msg.s) { taskSpace(priv.tasks, msg.s); this.taskTouch(client.sessionId); }
      // 家・部屋の 中に 入ったら じてんしゃから おりる（ページも じぶんで おりるが、部屋でも そろえる）。
      if (priv.bike && player.space !== msg.s && msg.s.startsWith('in:')) { priv.bike = ''; this.pushOutfit(client.sessionId); client.send('bike:on', { id: '' }); }
      player.space = msg.s;
    }
    player.x = clamp(num(msg.x, player.x), -WORLD_LIMIT, WORLD_LIMIT);
    player.z = clamp(num(msg.z, player.z), -WORLD_LIMIT, WORLD_LIMIT);
    if (taskPosition(priv.tasks, player.space, player.x, player.z)) this.taskTouch(client.sessionId);
    player.yaw = num(msg.r, player.yaw);
    if (ANIMS.includes(msg.a)) player.anim = msg.a;
    if (Number.isInteger(msg.t) && msg.t >= 0) player.ts = msg.t >>> 0;
    priv.lastMoveAt = Date.now();
  }

  // U-Speak島の 会話の 1 ターンを 出す：なまえを 入れ、えらぶ ものの 順を まぜて おぼえる（答えは この 順で うけとる）。
  onLessonAsk(client, msg) {
    const priv = this.priv.get(client.sessionId);
    if (!priv || !msg || typeof msg !== 'object') return;
    const lesson = typeof msg.lesson === 'string' || typeof msg.lesson === 'number' ? String(msg.lesson).slice(0, 12) : '';
    const now = Date.now();
    if (now - (priv.lastLessonAskAt || 0) < 150) { client.send('lesson:ask', { q: `lesson:${lesson}:${msg.step}`, ok: false, error: 'too fast' }); return; }
    priv.lastLessonAskAt = now;
    let out;
    try { out = askLesson(lesson, msg.step, priv.name); } catch (err) {
      if (err instanceof LessonError) { client.send('lesson:ask', { q: `lesson:${lesson}:${msg.step}`, ok: false, error: err.message }); return; }
      throw err;
    }
    priv.lessonAsk = { q: out.q, order: out.order, at: now };
    // 1 回の 会話（step 0 から じゅんばんに）。とちゅうから・とんだ ときは おれいの 数に 入れない。
    const stepNo = Number(msg.step);
    if (stepNo === 0) priv.lessonRun = newLessonRun(lesson);
    else if (!priv.lessonRun || priv.lessonRun.id !== lesson || priv.lessonRun.next !== stepNo) priv.lessonRun = { ...newLessonRun(lesson), next: stepNo, broken: true };
    client.send('lesson:ask', { ok: true, ...out.payload });
  }

  // 会話の さいごの ターンに ○ だった とき：住民の おれい。わたしたら かばん／もちものへ・保存・コインの 記録（delta 0・op gift）。
  lessonThanks(sessionId, id) {
    const priv = this.priv.get(sessionId);
    if (!priv) return null;
    const day = jstDay(Date.now());
    priv.thanks = priv.thanks || {};
    const verdict = thanksVerdict(priv.lessonRun, id, day, priv.thanks);
    priv.lessonRun = null;
    if (verdict !== 'earned') return { none: verdict };
    const gift = grantFirst(priv, LESSON_THANKS[id]);
    if (!gift) return { none: 'nothing' };
    priv.thanks[id] = day;
    this.store.appendCoin(this.coinRow(sessionId, { op: 'gift', item: `${gift.kind}:${gift.id}`, quantity: 1, delta: 0, balance: priv.wallet.coins }));
    return { gift };
  }

  onAnswer(client, msg) {
    const priv = this.priv.get(client.sessionId);
    if (!priv || !msg || typeof msg !== 'object') return;
    const now = Date.now();
    if (now - priv.lastAnswerAt < config.answerMinIntervalMs) {
      client.send('answer:result', { q: msg.q, ok: false, error: 'too fast' });
      return;
    }
    // 会話は 部屋が 出した ターンにだけ 答えられる（えらんだ 番号は 部屋が まぜた 順の 番号）。
    let ctx;
    if (typeof msg.q === 'string' && msg.q.startsWith('lesson:')) {
      const ask = priv.lessonAsk;
      if (!ask || ask.q !== msg.q || now - ask.at > LESSON_ASK_TTL_MS) { client.send('answer:result', { q: msg.q, ok: false, error: 'not asked' }); return; }
      ctx = { order: ask.order, name: priv.name, level: this.state.eikenLevel };
      if (typeof msg.said === 'string') ctx.said = msg.said.slice(0, LESSON_MAX_HEARD);
    }
    let result;
    try { result = judge(msg.q, msg.c, ctx); } catch (err) {
      if (err instanceof JudgeError) { client.send('answer:result', { q: msg.q, ok: false, error: err.message }); return; }
      throw err;
    }
    // つりの 問題は 部屋が 引いた 魚にだけ。なげて いない・ちがう 魚・3 回目は 受けつけない
    // （前は 問題の 名前に 答えが 入っていて、同じ 名前を 送るだけで 魚と コインが いくらでも 出た）。
    if (result.kind === 'fish') {
      const cast = priv.fishCast;
      if (!cast || cast.fishId !== result.fishId || now - cast.at > FISH_CAST_TTL_MS || cast.tries >= 2) {
        client.send('answer:result', { q: msg.q, ok: false, error: 'no cast' });
        return;
      }
      cast.tries += 1;
      if (result.correct || cast.tries >= 2) { priv.fishCast = null; noteRecent(priv.recent, cast.rs, `f:${cast.fishId}`, result.correct && cast.tries === 1); }
    }
    let thanks = null;
    if (result.kind === 'lesson') {
      const run = priv.lessonRun;
      const [, lid, sno] = result.questionId.split(':');
      if (run && run.id === lid && run.next === Number(sno)) {
        // まちがい と、じぶんで 🇯🇵 いみ を 見て から 答えた ターン（ページの しらせ・へらす ほうに しか 効かない）。
        if (!result.correct) run.slips += 1;
        else { if (msg.m) run.slips += 1; run.next += 1; }
      }
      // 会話の さいごの ターン：住民の おれい（1 人 1 日 1 回・読まずに 当てた 子には 出ない）。
      if (result.correct && Number(sno) === lessonStepAt(lid, sno).lesson.steps.length - 1) thanks = this.lessonThanks(client.sessionId, lid);
    }
    if (result.kind === 'lesson' && result.correct) {
      priv.lessonAsk = null;   // 1 ターンは 1 回だけ ○
      // 会話で 正しく 言えた 文が お店の ことばに なる（「I'd like a croissant, please.」→ パンやで クロワッサンが 買える）。
      try {
        const [, lid, si] = String(msg.q).split(':');
        const got = learnFromPhrase(priv.food, lessonStepAt(lid, si).step.answer.en);
        if (got.length) client.send('food:learned', { ids: got, items: got.map((id) => { const it = BAKERY.items.find((x) => x.id === id); return { id, icon: it.icon, en: it.en, ja: it.ja }; }), shop: { en: BAKERY.en, ja: BAKERY.ja } });
      } catch { /* 会話の データが かわった ときも 答えは そのまま 通す */ }
    }
    priv.lastAnswerAt = now;
    priv.stats.attempts += 1;
    if (result.correct) priv.stats.correct += 1;
    // Roblox's rate card: the word huts pay both XP and coins, the island lessons and
    // the word behind a catch pay XP (the fish itself is the catch's reward).
    const rate = result.correct ? (REWARDS[result.kind === 'lesson' ? 'lesson' : result.kind === 'word' ? 'wordQuiz' : 'fishWord'] || { xp: 0, coins: 0 }) : { xp: 0, coins: 0 };
    const xp = rate.xp;
    const level = this.awardXp(client.sessionId, xp, result.questionId);
    let walletChanged = false;
    if (rate.coins > 0 && this.payPractice(client.sessionId, rate.coins, result.questionId) > 0) walletChanged = true;
    if (result.fishId && result.correct) {
      const entry = applyOp(priv.wallet, { type: 'catch', id: result.fishId });
      this.store.appendCoin(this.coinRow(client.sessionId, entry));
      walletChanged = true;
    }
    this.appendLearning([
      new Date(now).toISOString(), this.classCode, priv.name, result.questionId, result.mode,
      (result.mode === 'speaking' ? `said:${result.heard}` : String(msg.c)).slice(0, 80), result.correct ? 1 : 0, xp, client.sessionId,
    ]);
    this.persist(client.sessionId);
    client.send('answer:result', {
      q: result.questionId, ok: true, correct: result.correct, xp, stats: { ...priv.stats },
      ...(result.mode === 'speaking' ? { close: !!result.close, heard: result.heard, ...(result.correct ? { pick: result.pick } : {}) } : {}),
      ...(thanks ? { thanks } : {}),
      progress: this.progressPayload(client.sessionId), levels: level?.levels || 0,
      ...(walletChanged ? this.walletPayload(client.sessionId) : {}),
    });
  }

  onEconomy(client, msg) {
    const priv = this.priv.get(client.sessionId);
    if (!priv || !msg || typeof msg !== 'object') return;
    const op = { type: String(msg.op || ''), id: typeof msg.id === 'string' ? msg.id.slice(0, 40) : undefined, quantity: msg.quantity };
    // Catches, rewards and prices are the server's to apply; a client asking for one is
    // asking to write its own record.
    if (['catch', 'award', 'spend'].includes(op.type)) { client.send('wallet', { ok: false, op: op.type, error: 'this reward is granted by the server', ...this.walletPayload(client.sessionId) }); return; }
    // ぶきや・じてんしゃやの 品は 英語で たのんだ あとだけ（order:answer が 正解の ときに 部屋が ここを よぶ）。
    const gated = op.type === 'buy' && ['weapon', 'bike'].includes(SHOP_ITEM_BY_ID[op.id]?.kind);
    if (gated && !priv.wallet.owned.includes(op.id) && !this.takeShopPass(priv, SHOP_ITEM_BY_ID[op.id].kind, op.id)) {
      client.send('wallet', { ok: false, op: op.type, error: ENGLISH_FIRST, ...this.walletPayload(client.sessionId) });
      return false;
    }
    try {
      if (op.type === 'sell' || op.type === 'sellAll') {
        // まず ためしに うって 何コインに なるか 見る（財布は うごかさない）。
        const trial = applyOpRaw(structuredClone(priv.wallet), op);
        if (trial.delta > roomLeft(priv.caps, 'sell', SELL_CAP)) { client.send('wallet', { ok: false, op: op.type, error: 'sell cap', ...this.walletPayload(client.sessionId) }); return; }
      }
      const entry = applyOp(priv.wallet, op);
      if (op.type === 'sell' || op.type === 'sellAll') priv.caps.sell += Math.max(0, entry.delta || 0);
      this.store.appendCoin(this.coinRow(client.sessionId, entry));
      if (gated) this.clerkRefund(client.sessionId, SHOP_ITEM_BY_ID[op.id].kind, SHOP_ITEM_BY_ID[op.id].price);
      this.persist(client.sessionId);
      client.send('wallet', { ok: true, op: op.type, ...this.walletPayload(client.sessionId) });
      return true;
    } catch (err) {
      if (!(err instanceof EconomyError)) throw err;
      client.send('wallet', { ok: false, op: op.type, error: err.message, ...this.walletPayload(client.sessionId) });
      return false;
    }
  }

  onProgress(client, msg) {
    const priv = this.priv.get(client.sessionId);
    if (!priv || typeof msg?.json !== 'string') return;
    if (Buffer.byteLength(msg.json, 'utf8') > config.progressMaxBytes) { client.send('progress:ack', { ok: false, error: 'too large' }); return; }
    if (parseJson(msg.json, null) === null) { client.send('progress:ack', { ok: false, error: 'invalid json' }); return; }
    priv.progressJson = msg.json;
    priv.progressAt = Date.now();
    this.persist(client.sessionId);
    client.send('progress:ack', { ok: true });
  }

  // A message to the class: either a preset phrase (an id from phrases.json) or the
  // child's own words. Both go through the same pause, the same clock and the same log;
  // only the phrase earns XP, because a child who is paid for typing types anything.
  onChat(client, msg) {
    const player = this.state.players.get(client.sessionId);
    const priv = this.priv.get(client.sessionId);
    if (!player || !priv) return;
    const typed = typeof msg?.text === 'string';
    const id = typeof msg?.id === 'string' ? msg.id : '';
    if (!typed && !PHRASE_IDS.has(id)) return;
    if (this.state.chatPaused && player.role !== 'teacher') { client.send('chat:blocked', { reason: 'paused' }); return; }
    const now = Date.now();
    if (now - priv.lastChatAt < config.chatMinIntervalMs) { client.send('chat:blocked', { reason: 'rate' }); return; }
    priv.lastChatAt = now;
    if (typed) {
      // 幼児モードの 子は 定型文だけ（画面にも 入力欄は 出ない）。
      if (priv.kids) { client.send('chat:blocked', { reason: 'kids' }); return; }
      const text = this.acceptSay(client, msg.text, 'chat');
      if (!text) return;
      this.broadcast('chat', { from: client.sessionId, name: player.name, text, t: now });
      this.usage?.count(client.sessionId, { ch: 1 }); // 数だけ（文は 入れない）
      return;
    }
    this.usage?.count(client.sessionId, { ch: 1 });
    priv.progress.chats += 1;
    const level = this.awardXp(client.sessionId, this.phraseXp(priv), `phrase:${id}`);
    this.broadcast('chat', { from: client.sessionId, name: player.name, id, t: now });
    // Named 'xp', not 'progress': the client already sends 'progress' upward for the
    // adventure save blob, and two meanings on one name is how bugs get planted.
    client.send('xp', { ...this.progressPayload(client.sessionId), levels: level?.levels || 0 });
  }

  // The one place a typed message is judged, for the class chat and the room's written
  // channel alike: the teacher's switch, the length, the words, and the log line. Returns
  // the text to pass on, or nothing — having already told the child why.
  acceptSay(client, raw, where) {
    const player = this.state.players.get(client.sessionId);
    const priv = this.priv.get(client.sessionId);
    if (!player || !priv) return '';
    // 幼児モードの 子は 定型文だけ（クラスの チャットでも 部屋の 書く チャンネルでも）。
    if (priv.kids) { client.send('chat:blocked', { reason: 'kids' }); return ''; }
    if (!this.state.freeChat && player.role !== 'teacher') {
      client.send('chat:blocked', { reason: 'free off' });
      return '';
    }
    if (config.callsNeedTeacher && player.role !== 'teacher' && !this.teacherPresent()) {
      client.send('chat:blocked', { reason: 'no teacher' });
      return '';
    }
    const out = cleanSay(raw, { last: priv.lastSayText });
    const row = (what, text, ok) => this.appendLearning([
      new Date().toISOString(), this.classCode, priv.name, what, 'chat',
      String(text).slice(0, 80), ok, 0, client.sessionId,
    ]);
    if (!out.ok) {
      client.send('chat:blocked', { reason: out.reason, max: MAX_CHARS });
      // A refused message is kept as well as refused. A teacher told "somebody typed
      // something unkind" should be able to see what and when, rather than having to
      // take one child's word against another's.
      if (out.reason === 'word' || out.reason === 'contact') row(`chat:blocked:${out.reason}`, raw, 0);
      return '';
    }
    priv.lastSayText = out.text;
    row(`chat:${where}`, out.text, 1);
    return out.text;
  }

  // `carryover` だけが保存を読みに行くので async。ほかのコマンドはその場で終わる。
  async onTeacher(client, msg) {
    const me = this.state.players.get(client.sessionId);
    if (!me || me.role !== 'teacher' || !msg || typeof msg !== 'object') return;
    const cmd = msg.cmd;
    const point = () => ({ space: typeof msg.space === 'string' && SPACE_RE.test(msg.space) ? msg.space : me.space, x: clamp(num(msg.x, me.x), -WORLD_LIMIT, WORLD_LIMIT), z: clamp(num(msg.z, me.z), -WORLD_LIMIT, WORLD_LIMIT) });
    switch (cmd) {
      case 'gather': {
        const target = point();
        this.broadcast('teleport', { ...target, reason: 'gather', by: me.name }, { except: client });
        this.broadcast('notice', { text: `${me.name} 先生のところに集合！` }, { except: client });
        client.send('teacher:ack', { cmd, ok: true, count: this.clients.length - 1 });
        return;
      }
      case 'move': {
        const target = this.clients.find((c) => c.sessionId === msg.target);
        if (!target) { client.send('teacher:ack', { cmd, ok: false, error: 'student not connected' }); return; }
        target.send('teleport', { ...point(), reason: 'move', by: me.name });
        client.send('teacher:ack', { cmd, ok: true, target: msg.target });
        return;
      }
      case 'call': {
        const target = this.clients.find((c) => c.sessionId === msg.target);
        if (!target) { client.send('teacher:ack', { cmd, ok: false, error: 'student not connected' }); return; }
        target.send('call', { by: me.name, space: me.space, x: me.x, z: me.z });
        client.send('teacher:ack', { cmd, ok: true, target: msg.target });
        return;
      }
      case 'voice': {
        // 'all' is the default the class starts in, so a teacher never has to do anything
        // for a call to work anywhere; the command is for narrowing it to みんなで はなす しま when a
        // lesson needs quiet, or closing everything at once.
        const mode = VOICE_MODES.includes(msg.mode) ? msg.mode : (msg.on === true ? 'all' : msg.on === false ? 'off' : 'all');
        this.state.voice = mode;
        // Anyone now standing somewhere that is no longer open is taken out of their call.
        for (const [id] of [...this.voice]) {
          const player = this.state.players.get(id);
          if (!player || !this.voiceOpenFor(player.space)) this.dropVoice(id, 'closed');
        }
        this.broadcast('notice', { text: {
          all: 'おはなしを ひらきました。どの島の どの部屋でも 話せます。',
          rooms: 'おはなしは みんなで はなす しまだけに なりました。',
          off: 'おはなしは 先生が とじました。',
        }[mode] }, { except: client });
        client.send('teacher:ack', { cmd, ok: true, mode, on: mode === 'all' });
        log.info(`[room ${this.roomId}] voice mode "${mode}" by ${who(me.name)}`);
        return;
      }
      // ステージ. In a big room only the teacher is seen; this is how a child gets to show
      // the class their face, their screen and their English. The child's browser is given
      // a new ticket saying so — a page cannot put itself on the stage, because the ticket
      // is signed here.
      case 'stage': {
        const target = typeof msg?.target === 'string' ? msg.target : '';
        const student = this.state.players.get(target);
        if (!student) { client.send('teacher:ack', { cmd, ok: false, error: 'no such student' }); return; }
        const room = this.voiceRoomOf(target);
        if (!room || this.voiceKindOf(room) !== 'sfu') {
          client.send('teacher:ack', { cmd, ok: false, error: 'not in a big room' });
          return;
        }
        const on = msg.on !== false;
        if (on) this.stage.add(target); else this.stage.delete(target);
        this.sendStageToken(target, on ? 'stage' : 'unstage');
        this.clients.find((c) => c.sessionId === target)?.send('notice', {
          text: on ? 'ステージに 上がりました。カメラと がめんが つかえます。' : 'ステージから おりました。',
        });
        client.send('teacher:ack', { cmd, ok: true, target, on });
        log.info(`[room ${this.roomId}] ${who(student.name)} ${on ? 'on' : 'off'} the stage in ${room}`);
        return;
      }
      case 'eiken': {
        // 英検の はんていの きびしさ。**先生だけ**が変えられる（このコマンドは
        // すでに講師キーで守られている枠の中にある）。クラスで1つなのは、同じ答えが
        // 子どもによって ○ になったり × になったりすると比べられなくなるから。
        const want = eikenLevelOf(msg.level);
        if (!EIKEN_LEVELS.includes(msg.level)) { client.send('teacher:ack', { cmd, ok: false, error: 'unknown level' }); return; }
        this.state.eikenLevel = want;
        const said = { strict: 'きびしい', normal: 'ふつう', easy: 'やさしい' }[want];
        this.broadcast('notice', { text: `英検の はんていは「${said}」に なりました。` }, { except: client });
        client.send('teacher:ack', { cmd, ok: true, level: want });
        log.info(`[room ${this.roomId}] eiken judging set to ${want}`);
        return;
      }
      case 'free': {
        // Free typing off: the chat falls back to the preset phrases, which is where it
        // started. Nothing else changes — the panel, the log and the phrases stay.
        this.state.freeChat = !!msg.on;
        this.broadcast('notice', { text: this.state.freeChat ? 'じゆうに かけるように なりました。' : 'いまは えらんだ フレーズだけ 送れます。' }, { except: client });
        client.send('teacher:ack', { cmd, ok: true, free: this.state.freeChat });
        break;
      }
      case 'chat': {
        this.state.chatPaused = !!msg.paused;
        this.broadcast('notice', { text: this.state.chatPaused ? 'チャットは先生によって一時停止中です。' : 'チャットが再開しました。' }, { except: client });
        client.send('teacher:ack', { cmd, ok: true, paused: this.state.chatPaused });
        return;
      }
      case 'mission': {
        const id = typeof msg.id === 'string' ? msg.id : '';
        if (id && !MISSIONS.byId.has(id)) { client.send('teacher:ack', { cmd, ok: false, error: 'unknown mission' }); return; }
        this.state.missionId = id;
        const mission = id ? MISSIONS.byId.get(id) : null;
        this.broadcast('notice', { text: mission ? `今日のおつかい：${mission.title}` : 'おつかいの指定を解除しました。' }, { except: client });
        client.send('teacher:ack', { cmd, ok: true, id });
        return;
      }
      case 'roster': {
        const roster = [];
        for (const [id, p] of this.state.players) {
          const priv = this.priv.get(id);
          roster.push({ id, name: p.name, role: p.role, connected: p.connected, space: p.space, coins: priv?.wallet.coins ?? 0, correct: priv?.stats.correct ?? 0, attempts: priv?.stats.attempts ?? 0,
            level: priv?.progress.level ?? 1, xp: priv ? totalXp(priv.progress) : 0 });
        }
        // **気づき。** 名簿は「いま繋がっている子」しか映さないので、辞めかけている子は
        // そもそも出てこない。クラスの記録ぜんぶから、本人の過去と比べて
        // 「声をかけたほうがいい子」「伸びている子」を出す（`game/retention.js`）。
        // 塾向けの Comiru で継続に効いているのがこの「退塾予備軍の早期発見」だった。
        // 英検の準会場の見込みも、ここで一緒に返す（名簿と同じ間隔で新しくなる）。
        const rows = this.classRows();
        const plan = classExamPlan(rows);
        client.send('roster', {
          players: roster, chatPaused: this.state.chatPaused, freeChat: this.state.freeChat,
          eikenLevel: this.state.eikenLevel, notices: this.noticeRows(rows),
          exam: {
            readyTotal: plan.readyTotal, closeTotal: plan.closeTotal, outlook: plan.outlook,
            open: plan.open, likely: plan.likely, short: plan.short, min: plan.min,
            byGrade: Object.fromEntries(READY_GRADES.map((g) => [g, { label: plan.byGrade[g].label, ready: plan.byGrade[g].ready, close: plan.byGrade[g].close }])),
          },
        });
        return;
      }
      case 'reports': {
        // The links a teacher hands to families. Only a teacher can ask, each link is
        // signed, and the report itself is served over HTTP rather than through here.
        if (!config.reportSecret) { client.send('teacher:ack', { cmd, ok: false, error: 'reports are not configured' }); return; }
        const names = new Set();
        for (const p of this.state.players.values()) if (p.role !== 'teacher') names.add(p.name);
        let stored = [];
        try { stored = this.store.listClass?.(this.classCode) || []; } catch (err) { log.warn(`[room ${this.roomId}] report list failed:`, err.message); }
        for (const record of stored) if (record?.name && record.role !== 'teacher') names.add(record.name);
        const base = config.publicServerUrl.replace(/^ws/, 'http').replace(/\/$/, '');
        const links = [...names].sort().map((name) => ({
          name, url: base + reportPath(config.reportSecret, this.classCode, name),
          // Roblox の学習のページ（鍵が入っているときだけ）。
          ...(this.roblox?.enabled ? { roblox: base + this.roblox.reportPath(this.roblox.usernameFor(this.classCode, name)) } : {}),
        }));
        // クラスぜんぶを1枚の CSV に落とすリンクも一緒に返す。**教室が自分の記録を
        // いつでも持ち出せる**ことを、探さずに見えるところに置いておく。
        client.send('teacher:ack', {
          cmd, ok: true, links, csv: base + exportPath(config.reportSecret, this.classCode),
          // 教室のようす（オーナー向け）。継続率・声かけの結果・英検の準会場。
          classUrl: base + classPath(config.reportSecret, this.classCode),
        });
        return;
      }
      case 'note':
      case 'called':
      case 'unnote': {
        // **先生のメモ・声かけ。** 書けるのは先生だけ（この枠がすでに講師キーで守られている）。
        // いま部屋にいない子にも書ける：保存を直接書きかえる。いる子は部屋の側に書く
        // （保存に書くと、次の persist で部屋の古い側に上書きされるため）。
        const name = sanitizeName(msg.name);
        if (!name) { client.send('teacher:ack', { cmd, ok: false, error: 'no name' }); return; }
        const result = await this.editNotes(name, (notes) => {
          if (cmd === 'unnote') return removeNote(notes, String(msg.id || '')) ? { removed: String(msg.id) } : null;
          const entry = addNote(notes, {
            kind: cmd === 'called' ? 'call' : 'note',
            text: cmd === 'called' ? cleanNote(msg.why || '声をかけました') : msg.text,
            share: cmd === 'note' && msg.share === true,
            by: me.name,
          });
          return entry ? { entry } : null;
        });
        if (!result) { client.send('teacher:ack', { cmd, ok: false, error: cmd === 'note' ? 'empty note' : 'not found' }); return; }
        if (result.error) { client.send('teacher:ack', { cmd, ok: false, error: result.error }); return; }
        client.send('teacher:ack', { cmd, ok: true, name, ...result.value, notes: result.notes });
        return;
      }
      case 'notes': {
        // 1人ぶんのメモ（保護者に見せないものも含めて全部）と、英検の目安。
        const name = sanitizeName(msg.name);
        const record = name ? await this.recordOf(name) : null;
        if (!record) { client.send('teacher:ack', { cmd, ok: false, error: 'not found' }); return; }
        client.send('teacher:ack', {
          cmd, ok: true, name,
          notes: record.notes, exam: readinessOf(record.ready),
        });
        return;
      }
      case 'carryover': {
        // **年度またぎ。** 記録は `クラス|なまえ` で引いているので、4月にクラス名が
        // 変わると、その子は0から始まってしまう。3年つづけた子の3年分が消えるのは、
        // このサービスがいちばん失ってはいけないもの。
        //
        // 先生は**新しいクラスに入った状態で**、前のクラス名を指定して引き継ぐ。
        // - **上書きはしない。** 新しいクラスで既に遊んでいる子は、混ぜかたが一意に
        //   決まらないので飛ばす（どちらが正しいかを機械が決めてはいけない）。
        // - **前の記録は消さない。** 取り消せるようにしておく。
        // - **前のレポートのリンクは生かす。** 保護者に配ったURLは変えられないので、
        //   前の記録に「引っ越し先」を書いて、そちらを見せる（index.js の /report）。
        // 記録の 鍵と 同じ 形に そろえる（ほかの 形の 文字で 記録を 作らない）。
        const from = typeof msg.from === 'string' && msg.from.trim() ? sanitizeClassCode(msg.from) : '';
        const names = Array.isArray(msg.names) ? [...new Set(msg.names.slice(0, 400).map((n) => sanitizeName(n)).filter(Boolean))].slice(0, 200) : [];
        if (!from || from === 'default' || from === this.classCode) { client.send('teacher:ack', { cmd, ok: false, error: 'from must be another class' }); return; }
        if (!names.length) { client.send('teacher:ack', { cmd, ok: false, error: 'no names' }); return; }
        const moved = []; const skipped = [];
        for (const name of names) {
          let old = null; let here = null;
          try {
            old = await this.store.loadPlayer(from, name);
            here = await this.store.loadPlayer(this.classCode, name);
          } catch (err) { skipped.push({ name, why: 'could not read' }); continue; }
          if (!old) { skipped.push({ name, why: 'not in the old class' }); continue; }
          if (here) { skipped.push({ name, why: 'already played in this class' }); continue; }
          // いま部屋にいる子は、置いたそばから上書きされてしまう。降りてから。
          if ([...this.priv.values()].some((p) => p.name === name)) { skipped.push({ name, why: 'is online right now' }); continue; }
          try {
            await this.store.savePlayer({ ...old, class: this.classCode, name, moved_from: from, updated_at: new Date().toISOString() });
            await this.store.savePlayer({ ...old, moved_to: this.classCode, updated_at: new Date().toISOString() });
            moved.push(name);
          } catch (err) { skipped.push({ name, why: 'could not write' }); }
        }
        client.send('teacher:ack', { cmd, ok: true, from, to: this.classCode, moved, skipped });
        log.info(`[room ${this.roomId}] carried over ${moved.length} from ${from} (skipped ${skipped.length})`);
        return;
      }
      case 'register': {
        // Re-read the class register now, for a child added to it mid-lesson.
        this.gate.forget(this.classCode);
        client.send('teacher:ack', { cmd, ok: true, mode: this.gate.mode });
        return;
      }
      default:
        client.send('teacher:ack', { cmd, ok: false, error: 'unknown command' });
    }
  }

  // ---- helpers ------------------------------------------------------------------

  // 先生に出す「気づき」。クラスの記録ぜんぶを、**その子の過去のペース**と比べる。
  //
  // **いま部屋にいる子は、保存より部屋のほうが新しい。** 保存は折々にしか走らないので、
  // 目の前で遊んでいる子に「3週間来ていません」と出しかねない。繋がっている子は
  // 部屋の側（`priv`）で上書きしてから数える。
  //
  // **他人とは比べない。** ここで出るのは全部その子自身の過去との差で、
  // 教室の中の順位は作らない（順位は、下にいる子の保護者に見せられない）。
  // クラスの記録ぜんぶ。**いま部屋にいる子は部屋の側（`priv`）で上書き**する。
  // 気づき・準会場・声かけ済みの印は、全部これを読む。
  classRows(now = Date.now()) {
    const iso = new Date(now).toISOString();
    const live = new Map();
    for (const [id, player] of this.state.players) {
      const priv = this.priv.get(id);
      if (priv && player.role !== 'teacher') live.set(priv.name, priv);
    }
    let stored = [];
    try { stored = this.store.listClass?.(this.classCode) || []; } catch (err) {
      log.warn(`[room ${this.roomId}] class list failed:`, err.message);
    }
    const fromPriv = (priv) => ({ last_seen: iso, first_seen: priv.firstSeen, months: priv.months, ready: priv.ready, notes: priv.notes });
    const rows = [];
    const seen = new Set();
    for (const record of stored) {
      if (!record?.name) continue;
      seen.add(record.name);
      const priv = live.get(record.name);
      rows.push(priv ? { ...record, ...fromPriv(priv) } : record);
    }
    // 初日の子は、まだ保存に現れていないことがある。
    for (const [name, priv] of live) {
      if (seen.has(name)) continue;
      rows.push({ name, role: 'student', ...fromPriv(priv) });
    }
    return rows;
  }

  noticeRows(rows = this.classRows()) {
    const now = Date.now();
    const notices = noticesFor(rows, { now, sanitize: sanitizeMonths });
    // **声かけ済みの印。** 2週間以内に「声をかけた」を押した子には、その日を添える
    // （同じ子に毎日声をかけるボタンを押させない）。
    const byName = new Map(rows.map((r) => [r.name, r]));
    return notices.map((n) => {
      const r = byName.get(n.name);
      const call = lastCall(Array.isArray(r?.notes) ? r.notes : sanitizeNotes(r?.notes_json));
      const fresh = call && (now - Date.parse(call.at)) / 86400000 < FOLLOW_DAYS;
      return fresh ? { ...n, called: call.at } : n;
    });
  }

  // 1人ぶんの記録を、メモと英検の目安を読める形で。部屋にいればそちら、いなければ保存。
  livePriv(name) {
    for (const [id, player] of this.state.players) {
      const priv = this.priv.get(id);
      if (priv && priv.name === name && player.role !== 'teacher') return { id, priv };
    }
    return null;
  }

  async recordOf(name) {
    const live = this.livePriv(name);
    if (live) return { name, notes: live.priv.notes, ready: live.priv.ready, online: true, id: live.id };
    let record = null;
    try { record = await this.store.loadPlayer(this.classCode, name); } catch (err) { log.warn(`[room ${this.roomId}] load for notes failed:`, err.message); }
    // **読んでいるあいだに、その子が部屋に入ってきたかもしれない。** そのときは保存ではなく
    // 部屋の側に書く（保存に書くと、その子の次の persist で古いメモに上書きされる）。
    const joined = this.livePriv(name);
    if (joined) return { name, notes: joined.priv.notes, ready: joined.priv.ready, online: true, id: joined.id };
    if (!record || record.role === 'teacher' || record.moved_to) return null;
    return { name, notes: sanitizeNotes(record.notes_json), ready: sanitizeReady(record.eiken_json), online: false, record };
  }

  // メモを書きかえる。`fn(notes)` が null を返したら何も書かない。
  async editNotes(name, fn) {
    const found = await this.recordOf(name);
    if (!found) return { error: 'not found' };
    const value = fn(found.notes);
    if (!value) return null;
    if (found.online) {
      this.persist(found.id);
    } else {
      try {
        await this.store.savePlayer({ ...found.record, notes_json: JSON.stringify(found.notes), updated_at: new Date().toISOString() });
      } catch (err) {
        log.warn(`[room ${this.roomId}] could not save notes:`, err.message);
        return { error: 'could not write' };
      }
    }
    return { value, notes: found.notes };
  }

  // 部屋に先生がいるか。**おうちの日**（先生のいない時間に自分で答えた日）を決めるのに使う。
  teacherPresent() {
    for (const p of this.state.players.values()) if (p.role === 'teacher' && p.connected) return true;
    return false;
  }


  tick() {
    const now = Date.now();
    const v = this.accessVersion();
    const kv = this.kids?.version ?? 0;
    if (v !== this.rolesVersion || kv !== this.kidsVersion || now - this.rolesCheckedAt > ROLE_RECHECK_MS) { this.rolesVersion = v; this.kidsVersion = kv; this.rolesCheckedAt = now; this.recheckRoles(); }
    this.tickWorld(now);
    this.tickRace(now);
    this.tickVoice(now);
    this.tickStudy(now);
    for (const [id, player] of this.state.players) {
      const priv = this.priv.get(id);
      if (player.connected && priv && now - priv.lastMoveAt > STALE_MOVE_MS && player.anim !== 'idle') player.anim = 'idle';
    }
    if (now - this.lastPersistAll >= PERSIST_ALL_MS) {
      this.lastPersistAll = now;
      for (const id of this.priv.keys()) this.persist(id);
    }
  }

  // 総学習時間, a second at a time. Only for a child who is connected AND has done
  // something recently: the number on their page has to be time spent learning, not time
  // spent with the tab open, or it is worth nothing to the parent reading it.
  tickStudy(now) {
    for (const [id, player] of this.state.players) {
      if (!player.connected) continue;
      const priv = this.priv.get(id);
      if (!priv) continue;
      const last = Math.max(priv.study.activeAt, priv.lastMoveAt);
      const active = !!last && now - last < STUDY_IDLE_MS;
      if (active) {
        priv.study.ms += 1000;
        bumpMonth(priv.months, { seconds: 1 }, { now });
      }
      // 使用履歴：つながって いる 秒・何か して いた 秒（↑と 同じ きまり）・いる 場所。
      if (this.usage && player.role !== 'teacher') {
        try { this.usage.sample(id, this.classCode, player.name, { active, space: player.space, now }); } catch (err) { log.warn('[usage] sample failed:', err.message); }
      }
    }
  }

  privFromRecord(record) {
    const garage = sanitizeGarage(parseJson(record.garage_json, []));
    const bricks = sanitizeBlocks(parseJson(record.blocks_json, []));
    const props = sanitizeProps(parseJson(record.props_json, []));
    const town = parseJson(record.room_json, null);
    return {
      name: record.name,
      wallet: sanitizeWallet({
        coins: record.coins, inventory: parseJson(record.inventory_json, {}), owned: parseJson(record.owned_json, []),
        wands: parseJson(record.wands_json, []), wand: record.wand, catches: record.catches,
        dex: parseJson(record.dex_json, []),
      }),
      stats: { correct: Math.max(0, Math.floor(num(record.correct))), attempts: Math.max(0, Math.floor(num(record.attempts))) },
      progress: sanitizeProgress({ level: record.level, xp: record.xp, chats: record.chats }),
      progressJson: typeof record.progress_json === 'string' ? record.progress_json : '',
      missionsDone: (parseJson(record.missions_json, []) || []).filter((id) => MISSIONS.byId.has(id)).slice(0, 200),
      progressAt: 0,
      lastAnswerAt: 0,
      lastChatAt: 0,
      lastSayText: '',      // the last thing they typed, so the same line twice is one line
      lastMoveAt: 0,
      lastSeen: null,
      reconnect: null,
      mission: null,
      quiz: null,
      lastQuizAt: 0,
      gym: null,
      lastGymAt: 0,
      eiken: null,
      lastEikenAt: 0,
      interview: null,        // 面接の間: one sitting at a time, and only while standing in it
      lastInterviewAt: 0,
      lastInterviewCard: '',  // so the next sitting is a different card
      // 英会話島: the scene being talked through, and the two limits that keep a day of
      // talking from becoming a bill.
      conv: null,
      lastConvAt: 0,
      convDay: '',
      convTurnsToday: 0,
      battle: null,
      // What today's caps have already paid, kept in the record so that leaving and
      // rejoining is not a way to start the day over.
      caps: sanitizeCaps({
        day: record.cap_day, battle: record.battle_coins, ghost: record.ghost_coins, course: record.course_coins,
        eiken: record.eiken_coins, conv: record.conv_coins, voice: record.voice_minutes, farm: record.farm_coins, wordhouse: record.wordhouse_coins, sell: record.sell_coins,
      }),
      // ぼくじょう島: the farm itself. Grows only when watered, so nothing to tick.
      farm: sanitizeFarm(parseJson(record.farm_json, null)),
      garage,
      riding: sanitizeRiding(record.riding, garage),
      bricks,
      props,
      // はじめて へやを 読んだ 子には かぐを 1 回だけ わたして 置く（town.js の starterRoom。props も ふえる）。
      room: starterRoom(sanitizeRoom(town, props), props, town),
      land: sanitizeLand(parseJson(record.land_json, null)),
      fw: sanitizeFw(parseJson(record.fishworld_json, null)),
      recent: sanitizeRecent(record.recent_json),
      whGift: sanitizeWhGifts(record.whgift_json),
      food: sanitizeFood(parseJson(record.food_json, null)),
      tasks: sanitizeTasks(parseJson(record.tasks_json, null)),
      weekHist: sanitizeWeekHist(parseJson(record.week_hist_json, null)),
      thanks: sanitizeThanks(parseJson(record.thanks_json, null)),
      villagers: sanitizeVillagers(parseJson(record.villagers_json, null)),
      reviewDay: typeof record.review_day === 'string' ? record.review_day : '',
      review: null,
      // Blocks moved out of the room and onto the plaza; a save from before that keeps
      // them under `blocks`, and sanitizePlaza reads either shape.
      plaza: sanitizePlaza(town, bricks),
      lap: null,
      move: sanitizeMove(record.move),
      pet: sanitizePet(parseJson(record.pet_json, null)),
      lapBest: Math.max(0, Math.floor(num(record.lap_best))),
      login: sanitizeLogin({ day: record.login_day, streak: record.login_streak }),
      week: sanitizeWeek({ key: record.week_key, xp: record.week_xp }),
      missionTurnsToday: 0,
      missionDay: '',
      lastMissionAt: 0,
      // きせかえ: what they have bought, and what they have on.
      wardrobe: sanitizeWardrobe(parseJson(record.wardrobe_json, [])),
      worn: sanitizeWorn(WARDROBE, parseJson(record.worn_json, [])),
      // 5技能: what has been practised, counted on the way past appendLearning().
      skills: sanitizeSkills(parseJson(record.skills_json, null)),
      // 月ごとのまとめ。保護者レポートの「今月」はここから出る。累計とは別に持つ
      // のは、累計からは今月ぶんを引き算できないから（去年の分が混ざる）。
      months: sanitizeMonths(record.months_json),
      // はじめてこのクラスで遊んだ日。沈黙期（最初の3か月）の子を名指しで拾うのに要る。
      // **古い記録には入っていない**ので、その場合はいま入れる——「この日より前から
      // 居る」は分かっても、何月何日かは分からないため、これが言える中でいちばん近い。
      firstSeen: typeof record.first_seen === 'string' && record.first_seen ? record.first_seen : new Date().toISOString(),
      // 英検の島の直近の正誤（級×技能で20問ずつ）。「練習で目安に届いたか」を出す。
      ready: sanitizeReady(record.eiken_json),
      // 先生のメモと声かけ。子どもの画面には一度も出ない（保護者にも、先生が選んだものだけ）。
      notes: sanitizeNotes(record.notes_json),
      // 今日の5分（どこからでも答えられる5問）。
      quick: null,
      lastQuickAt: 0,
      // 総学習時間 and 総学習日数. `activeAt` is the last thing they actually did, so a
      // tab left open on the bus does not become an hour of study.
      study: {
        ms: Math.max(0, Math.floor(num(record.study_ms))),
        days: Math.max(0, Math.floor(num(record.study_days))),
        day: Math.max(0, Math.floor(num(record.study_day))),
        activeAt: 0,
      },
    };
  }

  persist(id) {
    const priv = this.priv.get(id);
    const player = this.state.players.get(id);
    if (!priv || !player) return;
    const iso = new Date().toISOString();
    if (player.connected) priv.lastSeen = iso; else priv.lastSeen = priv.lastSeen || iso;
    this.store.savePlayer({
      class: this.classCode, name: priv.name,
      coins: priv.wallet.coins, correct: priv.stats.correct, attempts: priv.stats.attempts, catches: priv.wallet.catches,
      space: player.space, x: Math.round(player.x * 100) / 100, z: Math.round(player.z * 100) / 100,
      inventory_json: JSON.stringify(priv.wallet.inventory), owned_json: JSON.stringify(priv.wallet.owned),
      wands_json: JSON.stringify(priv.wallet.wands), wand: priv.wallet.wand,
      progress_json: priv.progressJson, missions_json: JSON.stringify(priv.missionsDone || []),
      level: priv.progress.level, xp: priv.progress.xp, total_xp: totalXp(priv.progress), chats: priv.progress.chats,
      dex_json: JSON.stringify(priv.wallet.dex || []), move: priv.move?.from || '',
      pet_json: priv.pet ? JSON.stringify(priv.pet) : '',
      login_day: priv.login.day, login_streak: priv.login.streak,
      week_key: priv.week.key, week_xp: priv.week.xp,
      cap_day: priv.caps.day, battle_coins: priv.caps.battle, ghost_coins: priv.caps.ghost, course_coins: priv.caps.course,
      eiken_coins: priv.caps.eiken,
      conv_coins: priv.caps.conv,
      voice_minutes: Math.floor(priv.caps.voice),
      wardrobe_json: JSON.stringify(priv.wardrobe), worn_json: JSON.stringify(priv.worn),
      skills_json: JSON.stringify(priv.skills),
      months_json: JSON.stringify(priv.months),
      eiken_json: JSON.stringify(priv.ready),
      notes_json: JSON.stringify(priv.notes),
      farm_json: JSON.stringify({ ...priv.farm, q: null }), farm_coins: priv.caps.farm, wordhouse_coins: priv.caps.wordhouse, sell_coins: priv.caps.sell,
      study_ms: Math.floor(priv.study.ms), study_days: priv.study.days, study_day: priv.study.day,
      garage_json: JSON.stringify(priv.garage), riding: priv.riding, lap_best: priv.lapBest,
      blocks_json: JSON.stringify(priv.bricks), props_json: JSON.stringify(priv.props),
      room_json: JSON.stringify({ tier: priv.room.tier, furniture: priv.room.furniture, plaza: priv.plaza, starter: priv.room.starter === true, pc: priv.room.pc === true, ...(priv.room.build ? { build: priv.room.build } : {}), ...(priv.room.built ? { built: priv.room.built } : {}) }),
      land_json: JSON.stringify(priv.land),
      fishworld_json: JSON.stringify({ dex: priv.fw.dex, bag: priv.fw.bag, caught: priv.fw.caught }),
      food_json: JSON.stringify(foodForSave(priv.food)),
      tasks_json: JSON.stringify(priv.tasks || blankTasks()),
      week_hist_json: JSON.stringify(noteWeek(priv.weekHist || {}, priv.week)),
      recent_json: JSON.stringify(recentForSave(priv.recent)),
      whgift_json: JSON.stringify(priv.whGift || {}),
      thanks_json: JSON.stringify(priv.thanks || {}),
      villagers_json: JSON.stringify(priv.villagers || blankVillagers()),
      review_day: priv.reviewDay || '',
      // Kept so a teacher's own row is not mistaken for a child's when the family
      // report links are drawn up.
      role: player.role,
      updated_at: iso, last_seen: priv.lastSeen, first_seen: priv.firstSeen,
    });
  }

  // ---- プレミアムの 島 ---------------------------------------------------------------
  lockedIslands(id) {
    const player = this.state.players.get(id);
    const priv = this.priv.get(id);
    // 先生も 名簿の「プレミアム」が true で ないと 入れない。
    if (!player || priv?.premium) return [];
    return [...PREMIUM_ISLANDS];
  }
  // `islands` は どの 島が プレミアムか（先生にも ⭐ の 札を 見せる）、`locked` は この 子が 入れない 島。
  premiumPayload(id) { return { premium: !!this.priv.get(id)?.premium, islands: [...PREMIUM_ISLANDS], locked: this.lockedIslands(id) }; }
  islandLocked(id, island) { return this.lockedIslands(id).includes(island); }

  // ---- tasks（左の「つぎに やること」）-----------------------------------------------
  // 数えるのは engine.js、ここは「いつ しらべるか」と「すんだら はらう」だけ。
  // しらべるのは できごとの あと（同じ 瞬間の できごとは 1 回に まとめる）。

  taskTouch(id) {
    if (!this.tasks) return;
    this.taskQueue.add(id);
    if (this.taskQueue.size > 1) return;
    queueMicrotask(() => {
      const ids = [...this.taskQueue];
      this.taskQueue.clear();
      for (const sid of ids) {
        try { this.taskRun(sid); } catch (err) { log.warn('[tasks] could not settle:', err.message); }
      }
    });
  }

  taskPlan() {
    const at = this.tasks?.updatedAt || 0;
    if (!this.taskCache || this.taskCache.at !== at || this.taskCache.store !== this.tasks) {
      const adopted = this.tasks.adopted();
      const rules = readRules(adopted.rules);
      this.taskCache = { at, store: this.tasks, rules, plan: taskPlan(adopted.onboarding, rules) };
    }
    return this.taskCache;
  }

  // 入れない 島の タスクは とばす（🔒 の 島へ 道を 出さない）。
  // 出さない タスク：入れない 島（プレミアム）の もの と、子どもが じぶんで スキップした もの。
  taskSkip(id) {
    const locked = this.lockedIslands(id);
    const own = this.priv.get(id)?.tasks?.skipped || [];
    if (!locked.length && !own.length) return null;
    return (it) => {
      if (own.includes(it.row.id)) return true;
      const g = goOf(it.check);
      return !!g && (locked.includes(g.island) || locked.includes(g.shop));
    };
  }
  // 「スキップ」：いま 見えて いる タスクを かくす。すんだ ことには ならない（コイン・XP・章の ごほうびは 出ない）。1 秒に 1 回。
  onTaskSkip(client, msg) {
    const id = client.sessionId;
    const priv = this.priv.get(id);
    const tid = typeof msg?.id === 'string' ? msg.id.slice(0, 40) : '';
    if (!priv || !tid || !this.tasks) return;
    const t = Date.now();
    if (priv.taskSkipAt && t - priv.taskSkipAt < 1000) return;
    priv.taskSkipAt = t;
    const { plan } = this.taskPlan();
    if (!plan.list.length || !skipTask(priv.tasks, plan, this.taskRules(id), tid, this.taskSkip(id))) return;
    priv.tasks.at = t;
    this.persist(id);
    this.taskRun(id);
    this.taskSend(id, true);
  }
  onTaskUnskip(client) {
    const id = client.sessionId;
    const priv = this.priv.get(id);
    if (!priv || !this.tasks) return;
    const t = Date.now();
    if (priv.taskSkipAt && t - priv.taskSkipAt < 1000) return;
    priv.taskSkipAt = t;
    if (!unskipTasks(priv.tasks)) return;
    priv.tasks.at = t;
    this.persist(id);
    this.taskRun(id);
    this.taskSend(id, true);
  }

  taskStats(id) {
    const priv = this.priv.get(id);
    const player = this.state.players.get(id);
    let friends = 0;
    if (player && !String(player.space).startsWith('in:')) {
      for (const [other, p] of this.state.players) if (other !== id && p.connected && p.space === player.space) friends += 1;
    }
    return {
      coins: priv.wallet.coins,
      fish: (priv.wallet.catches || 0) + (priv.fw?.caught || 0),
      dex: (priv.wallet.dex?.length || 0) + (priv.fw?.dex?.length || 0),
      level: priv.progress.level, streak: priv.login.streak, weekxp: priv.week.xp,
      clothes: priv.wardrobe?.length || 0, pet: priv.pet ? 1 : 0,
      run: priv.tasks.run, words: priv.tasks.w.length, islands: priv.tasks.seen.length, friends,
    };
  }

  taskRun(id) {
    const priv = this.priv.get(id);
    const player = this.state.players.get(id);
    // 先生にも 出す（子どもと 同じ 道を じぶんで ためせる）。
    if (!priv || !player || this.taskBusy) return;
    const { plan } = this.taskPlan();
    if (!plan.list.length) return;
    const rules = this.taskRules(id);
    this.taskBusy = true;
    let paid = 0; let finished = []; let chapters = [];
    try {
      for (let round = 0; round < 5; round++) {
        const out = settleTasks(priv.tasks, plan, rules, this.taskStats(id), this.taskSkip(id));
        if (!out.finished.length && !out.chaptersDone.length) break;
        for (const row of out.finished) {
          if (row.coins > 0) {
            const entry = applyOp(priv.wallet, { type: 'award', amount: row.coins, id: `task:${row.id}` });
            this.store.appendCoin(this.coinRow(id, entry));
            paid += row.coins;
          }
          if (row.xp > 0) this.awardXp(id, row.xp, `task:${row.id}`);
        }
        for (const n of out.chaptersDone) {
          if (rules.chapterReward > 0) {
            const entry = applyOp(priv.wallet, { type: 'award', amount: rules.chapterReward, id: `task:chapter:${n + 1}` });
            this.store.appendCoin(this.coinRow(id, entry));
            paid += rules.chapterReward;
          }
        }
        finished = finished.concat(out.finished);
        chapters = chapters.concat(out.chaptersDone.map((n) => ({ n: n + 1, name: String(plan.chapters[n].name || '').replace(/^\d+\s*/, '') })));
      }
    } finally { this.taskBusy = false; }
    const client = this.clientOf(id);
    if (finished.length || chapters.length) {
      priv.tasks.at = Date.now();
      this.persist(id);
      client?.send('tasks:done', {
        tasks: finished.map((r) => ({ id: r.id, ja: r.ja, en: r.en || r.ja, coins: r.coins || 0, xp: r.xp || 0 })),
        chapters: chapters.map((c) => ({ ...c, coins: rules.chapterReward })),
        coins: paid, ...this.walletPayload(id), progress: this.progressPayload(id),
      });
    }
    this.taskSend(id);
  }

  // 左の カードの 1 わくめに 出す 宿題（のこって いなければ null）。先生には 出さない。
  taskHomework(id) {
    const priv = this.priv.get(id);
    const player = this.state.players.get(id);
    if (!this.homework || !priv || !player || player.role === 'teacher') return null;
    try { return homeworkPin(this.homework.listFor(this.classCode, priv.name), jstDay(Date.now())); } catch { return null; }
  }

  // 宿題が ある ときは アクティビティを 1 つ へらす（ならぶ 数は いつも 同じ。見えない タスクが かってに すまない ように settle も 同じ 数）。
  taskRules(id, hw = this.taskHomework(id)) {
    const { rules } = this.taskPlan();
    return hw ? { ...rules, visible: Math.max(1, rules.visible - 1) } : rules;
  }

  taskPayload(id) {
    const priv = this.priv.get(id);
    const player = this.state.players.get(id);
    if (!priv || !player) return null;
    const homework = this.taskHomework(id);
    const plan = this.tasks ? this.taskPlan().plan : null;
    if (!plan?.list.length) return homework ? { all: true, total: 0, done: 0, tasks: [], homework } : null;
    const view = taskView(priv.tasks, plan, this.taskRules(id, homework), this.taskStats(id), this.taskSkip(id));
    // じぶんで スキップした 数（まだ すんで いない ものだけ）。カードの「もどす」に 出す。
    const doneSet = new Set(priv.tasks.done);
    const skipped = (priv.tasks.skipped || []).filter((x) => !doneSet.has(x)).length;
    if (skipped) view.skipped = skipped;
    return homework ? { ...view, homework } : view;
  }

  // おなじ 中身は 2 回 おくらない（位置や 答えの たびに 呼ばれる）。
  taskSend(id, force = false) {
    const priv = this.priv.get(id);
    const payload = this.taskPayload(id);
    if (!priv || !payload) return;
    const text = JSON.stringify(payload);
    if (!force && priv.taskSent === text) return;
    priv.taskSent = text;
    this.clientOf(id)?.send('tasks:state', payload);
  }

  onTaskUi(client, msg) {
    const priv = this.priv.get(client.sessionId);
    const name = typeof msg?.name === 'string' ? msg.name : '';
    if (!priv || !UI_EVENTS.has(name)) return;
    // 1 つの 名前は 20 回まで（「3にんと はなそう」「なかま 10にん」が 数えるのは そこまで）。
    if ((priv.tasks.c[`ui:${name}`] || 0) >= 20) return;
    taskBumpKey(priv.tasks, `ui:${name}`);
    this.taskTouch(client.sessionId);
  }

  // ---- progression ---------------------------------------------------------------

  // The only way XP is ever awarded. Everything that pays - a quiz, an errand goal, a
  // phrase - comes through here, so there is one place to read when a number on a
  // parent's report is questioned, and one place to change the rates.
  awardXp(sessionId, amount, reason) {
    const priv = this.priv.get(sessionId);
    const player = this.state.players.get(sessionId);
    if (!priv || amount <= 0) return null;
    const result = grantXp(priv.progress, amount);
    addWeekXp(priv.week, amount);
    if (player) player.level = priv.progress.level;
    if (result.levels > 0) {
      log.info(`[room ${this.roomId}] ${who(priv.name)} reached level ${result.level} (${reason})`);
      this.broadcast('levelup', { name: priv.name, level: result.level }, { except: this.clientOf(sessionId) });
    }
    return result;
  }

  clientOf(sessionId) {
    return this.clients.find((c) => c.sessionId === sessionId) || null;
  }

  progressPayload(sessionId) {
    const priv = this.priv.get(sessionId);
    if (!priv) return null;
    const { level, xp, chats } = priv.progress;
    return { level, xp, need: xpToNext(level), total: totalXp(priv.progress), chats };
  }

  // マイページ. Everything a child's own page shows, worked out here: the room is the only
  // thing that knows what was actually answered, so the page is told the shape rather than
  // being trusted to compute it from anything it holds.
  //
  // The three counters are the ones the reference uses, and each carries "how much further
  // to the next one" — a number on its own is a fact, a number with a distance to the next
  // one is a reason to keep going, which for a seven-year-old is the whole difference.
  onDashboard(client) {
    const priv = this.priv.get(client.sessionId);
    const player = this.state.players.get(client.sessionId);
    if (!priv || !player) return;
    taskBumpKey(priv.tasks, 'dash'); this.taskTouch(client.sessionId);
    const minutes = Math.floor(priv.study.ms / 60000);
    const answers = priv.stats.attempts;
    const weak = weakestOf(priv.skills);
    client.send('dash:state', {
      name: priv.name,
      coins: priv.wallet.coins,
      progress: this.progressPayload(client.sessionId),
      streak: priv.login.streak,
      // 5技能. `full` is how many answers fill an axis, so the page can explain the shape
      // rather than just drawing it.
      skills: radarOf(priv.skills),
      full: SKILL_FULL,
      weakest: weak ? { id: weak.id, ja: weak.ja, en: weak.en, attempts: weak.attempts } : null,
      // `per` is how much of a thing earns the next ✧, and `toNext` how much of it is
      // left. Same unit as the value in all three, so "あと4分" and "あと7問" mean what
      // they say without the child converting anything.
      cards: [
        { id: 'time', ja: 'ぜんぶの じかん', en: 'Study time', value: minutes, unit: 'ふん', per: 5, toNext: 5 - (minutes % 5) },
        { id: 'answers', ja: 'せいかいの かず', en: 'Answers right', value: priv.stats.correct, unit: 'もん', per: 25, toNext: 25 - (priv.stats.correct % 25) },
        { id: 'days', ja: 'べんきょうした 日', en: 'Days studied', value: priv.study.days, unit: '日', per: 30, toNext: 30 - (priv.study.days % 30) },
      ],
      accuracy: answers ? Math.round((priv.stats.correct / answers) * 100) : null,
      attempts: answers,
      // 今月のまとめ。**保護者レポートとまったく同じ数字**（同じ `recentMonths()` から
      // 出している）ので、家で見た数字と自分の画面が食い違うことがない。
      // 子どもにとっての意味は累計とは別で、累計は増えるいっぽうだが、今月は
      // **毎月0から始まる**。今日やれば今日増えるのが見えるのは、こちらのほう。
      months: recentMonths(priv.months, 4),
      // 何か月つづけているか。**日の連続ではなく「答えた月」の連続**で、
      // 途切れても煽らない（`docs/uspeak-retention.md`）。子どもに見せたいのは
      // 「自分はこれを続けている人だ」で、「切れるぞ」ではない。
      inARow: monthsInARow(priv.months),
      // 去年の同じ月。1年たった子にしか出ない。
      lastYear: lastYear(priv.months),
      // 英検の目安と、今日の5分の級（次にめざす級から出す）。
      exam: readinessOf(priv.ready),
    });
  }

  // ---- 今日の5分 ----------------------------------------------------------------------
  //
  // 島まで歩かなくても答えられる5問（英検の読む3・聞く2）。**位置で縛らない**のが
  // 他の島との違いで、そのぶんコインは英検の島と同じ1日の上限（EIKEN_CAP）に入れる
  // （どこからでも稼げる口を別に作らない）。採点・記録・英検の目安への反映は島と同じ。
  onQuickStart(client, msg) {
    const priv = this.priv.get(client.sessionId);
    if (!priv) return;
    const want = typeof msg?.grade === 'string' && READY_GRADES.includes(msg.grade) ? msg.grade : null;
    const grade = want || readinessOf(priv.ready).aim || 'g5';
    try {
      priv.quick = createQuick(grade, Math.random, this.state.eikenLevel);
    } catch (err) {
      if (!(err instanceof QuickError)) throw err;
      client.send('quick:error', { reason: err.message });
      return;
    }
    client.send('quick:question', quickPayload(priv.quick));
  }

  onQuickAnswer(client, msg) {
    const priv = this.priv.get(client.sessionId);
    const session = priv?.quick;
    if (!priv || !session) return;
    const now = Date.now();
    if (now - priv.lastQuickAt < config.answerMinIntervalMs) { client.send('quick:error', { reason: 'too fast' }); return; }
    priv.lastQuickAt = now;
    const result = answerQuick(session, msg);
    if (!result) return;
    priv.stats.attempts += 1;
    if (result.correct) priv.stats.correct += 1;
    const payload = { ...result };
    if (result.correct) {
      const rate = eikenReward(result.skill, session.grade);
      const paid = Math.min(rate.coins, roomLeft(priv.caps, 'eiken', EIKEN_CAP));
      if (paid > 0) {
        const entry = applyOp(priv.wallet, { type: 'award', amount: paid, id: `quick:${session.grade}:${result.skill}` });
        priv.caps.eiken += paid;
        this.store.appendCoin(this.coinRow(client.sessionId, entry));
      }
      payload.coins = paid;
      payload.capped = paid < rate.coins;
      const level = this.awardXp(client.sessionId, rate.xp, `quick:${session.grade}:${result.skill}`);
      payload.xp = rate.xp;
      payload.levels = level?.levels || 0;
    }
    if (recordEiken(priv.ready, session.grade, result.skill, result.correct, session.level) && result.correct) {
      bumpMonth(priv.months, { eg: session.grade });
    }
    this.eikenEvent(client.sessionId, session.grade, result.skill, session.level, result.correct, now);
    this.appendLearning([
      new Date(now).toISOString(), this.classCode, priv.name, `quick:${session.grade}:${result.skill}:${session.level}:${result.index}`, result.skill,
      String(result.picked ?? '').slice(0, 80), result.correct ? 1 : 0, result.correct ? (payload.xp || 0) : 0, client.sessionId,
    ]);
    if (result.done) priv.quick = null;
    payload.progress = this.progressPayload(client.sessionId);
    payload.wallet = this.walletPayload(client.sessionId).wallet;
    payload.next = priv.quick ? quickPayload(priv.quick) : null;
    this.persist(client.sessionId);
    client.send('quick:result', payload);
  }

  // ---- きせかえ --------------------------------------------------------------------
  //
  // A shop, so the shop rules apply: the page asks and the room decides. What a page may
  // do on its own is put a hat on its own screen; what it may not do is own one, and the
  // avatar everyone else sees is built from `player.avatar`, which is written here.
  wornPayload(sessionId) {
    const priv = this.priv.get(sessionId);
    return { owned: [...priv.wardrobe], worn: [...priv.worn] };
  }

  // The outfit goes into the avatar string, because that is what every other child's
  // browser already reads to draw this one. A hat nobody else can see is a hat bought for
  // an empty room.
  pushOutfit(sessionId) {
    const player = this.state.players.get(sessionId);
    const priv = this.priv.get(sessionId);
    if (!player || !priv) return;
    player.avatar = sanitizeAvatar({ ...parseJson(player.avatar, {}), wear: priv.worn, pet: priv.pet?.species, bike: priv.bike });
  }

  onWearList(client) {
    const priv = this.priv.get(client.sessionId);
    if (!priv) return;
    client.send('wear:shop', {
      ...shopPayload({ owned: priv.wardrobe, worn: priv.worn, coins: priv.wallet.coins, level: priv.progress.level }),
      ...this.wornPayload(client.sessionId),
    });
  }

  onWearBuy(client, msg) {
    const priv = this.priv.get(client.sessionId);
    if (!priv) return;
    try {
      const item = priceOf({
        id: msg?.id, owned: priv.wardrobe, coins: priv.wallet.coins, level: priv.progress.level,
      });
      if (!this.takeShopPass(priv, 'wear', item.id)) throw new WardrobeError(ENGLISH_FIRST);
      const entry = applyOp(priv.wallet, { type: 'spend', amount: item.price, id: `wear:${item.id}` });
      this.store.appendCoin(this.coinRow(client.sessionId, entry));
      this.clerkRefund(client.sessionId, 'wear', item.price);
      priv.wardrobe.push(item.id);
      // Bought is worn: a child who just paid for a hat wants to see it on, not to be
      // asked a second question.
      priv.worn = wearItem({ owned: priv.wardrobe, worn: priv.worn, id: item.id });
      this.pushOutfit(client.sessionId);
      this.persist(client.sessionId);
      client.send('wear:bought', {
        id: item.id, ...this.walletPayload(client.sessionId), ...this.wornPayload(client.sessionId),
      });
      this.onWearList(client);
      log.info(`[room ${this.roomId}] ${who(priv.name)} bought ${item.id} for ${item.price}`);
      return true;
    } catch (err) {
      if (!(err instanceof WardrobeError)) throw err;
      client.send('wear:error', { reason: err.message });
      return false;
    }
  }

  // じてんしゃに のる／おりる（じてんしゃや・bikes-data.js）。のれるのは さいふに ある（買った）じてんしゃ だけ。
  // のって いる 1 台は 姿の 文字（avatar）の `bike` に 入れて くばる ＝ となりの 子の 画面にも じてんしゃが 出る。
  // 保存は しない（入りなおすと 歩いて いる）。家・部屋の 中（`in:`）では のれない。
  onBikeRide(client, msg) {
    const priv = this.priv.get(client.sessionId);
    const player = this.state.players.get(client.sessionId);
    if (!priv || !player) return;
    const id = typeof msg?.id === 'string' ? msg.id.slice(0, 40) : '';
    if (id) {
      const fail = (reason) => client.send('bike:error', { reason, id });
      if (!BIKE_BY_ID[id]) return fail('unknown bike');
      if (!priv.wallet.owned.includes(id)) return fail('not yours');
      if (String(player.space || '').startsWith('in:')) return fail('indoors');
    }
    if ((priv.bike || '') === id) { client.send('bike:on', { id }); return; }
    priv.bike = id;
    this.pushOutfit(client.sessionId);
    client.send('bike:on', { id });
  }

  onWearPut(client, msg) {
    const priv = this.priv.get(client.sessionId);
    if (!priv) return;
    try {
      priv.worn = wearItem({ owned: priv.wardrobe, worn: priv.worn, id: msg?.id, off: !!msg?.off });
      if (!msg?.off) { taskBumpKey(priv.tasks, 'wear'); this.taskTouch(client.sessionId); }
      this.pushOutfit(client.sessionId);
      this.persist(client.sessionId);
      client.send('wear:on', this.wornPayload(client.sessionId));
    } catch (err) {
      if (!(err instanceof WardrobeError)) throw err;
      client.send('wear:error', { reason: err.message });
    }
  }


  // ---- ぼくじょう島 ------------------------------------------------------------------
  //
  // 牧場物語's stamina, paid in English. The page asks to do something (`farm:act`), the
  // room answers with a question (`farm:ask`) and keeps the answer; the page sends what
  // the child chose, typed or arranged (`farm:answer`); the room judges, and only then
  // does the seed go in, the plot get watered, the box get shipped. Every action is
  // checked against the building the child is standing in, like every other island.
  // A building, or one of the two open places (the field, the pen): both are "stand here".
  atFarmSpot(sessionId, spotId) {
    const spot = FARM.placeById.get(spotId);
    return !!spot && this.atPlace(sessionId, FARM.island, spot);
  }

  farmState(sessionId) {
    const priv = this.priv.get(sessionId);
    settleFarm(priv.farm, Date.now());
    return { farm: farmPayload(priv.farm, Date.now()), ...this.walletPayload(sessionId) };
  }

  onFarmPeek(client) {
    if (!this.priv.get(client.sessionId)) return;
    client.send('farm:state', { spot: '', ...this.farmState(client.sessionId) });
  }

  onFarmOpen(client, msg) {
    const priv = this.priv.get(client.sessionId);
    if (!priv) return;
    const spot = typeof msg?.spot === 'string' ? msg.spot : '';
    if (!FARM.placeById.has(spot)) { client.send('farm:error', { reason: 'no such spot' }); return; }
    if (!this.atFarmSpot(client.sessionId, spot)) { client.send('farm:error', { reason: 'too far', spot }); return; }
    client.send('farm:state', { spot, ...this.farmState(client.sessionId) });
  }

  onFarmAct(client, msg) {
    const priv = this.priv.get(client.sessionId);
    if (!priv) return;
    const act = typeof msg?.act === 'string' ? msg.act : '';
    const spot = typeof msg?.spot === 'string' ? msg.spot : '';
    const where = spotForAct(act, spot);
    if (!where || !FARM.placeById.has(where)) { client.send('farm:error', { reason: 'unknown action' }); return; }
    if (!this.atFarmSpot(client.sessionId, where)) { client.send('farm:error', { reason: 'too far', spot: where }); return; }
    try {
      const q = prepareFarm(priv.farm, act, msg?.params || {}, { now: Date.now(), coins: priv.wallet.coins, spot: where, name: priv.name });
      priv.farm.q = q;
      client.send('farm:ask', farmAsk(q));
    } catch (err) {
      if (!(err instanceof FarmError)) throw err;
      client.send('farm:error', { reason: err.message, act });
    }
  }

  onFarmAnswer(client, msg) {
    const priv = this.priv.get(client.sessionId);
    if (!priv) return;
    const q = priv.farm.q;
    if (!q || q.id !== msg?.qid) { client.send('farm:error', { reason: 'no question' }); return; }
    const where = spotForAct(q.act, q.spot || '');
    if (!this.atFarmSpot(client.sessionId, where)) { client.send('farm:error', { reason: 'too far', spot: where }); return; }
    const now = Date.now();
    if (now - (priv.lastFarmAt || 0) < config.answerMinIntervalMs) { client.send('farm:error', { reason: 'too fast' }); return; }
    priv.lastFarmAt = now;
    priv.farm.q = null;
    const correct = judgeFarm(q, msg?.answer);
    const mode = `farm-${q.kind}`;
    const xp = correct ? (FARM.xp[q.kind] || 3) : 0;
    this.appendLearning([
      new Date(now).toISOString(), this.classCode, priv.name, `farm:${q.act}:${q.id}`, mode,
      String(Array.isArray(msg?.answer) ? msg.answer.join(' ') : msg?.answer ?? '').slice(0, 80), correct ? 1 : 0, xp, client.sessionId,
    ]);
    priv.stats.attempts += 1;
    const payload = { qid: q.id, act: q.act, kind: q.kind, correct, answer: q.answer, xp };
    if (correct) {
      priv.stats.correct += 1;
      // The cost is checked again now: coins may have gone elsewhere since the question.
      if (q.cost && priv.wallet.coins < q.cost) {
        client.send('farm:error', { reason: 'not enough coins', act: q.act });
        return;
      }
      let effect;
      try {
        effect = q.effect(priv.farm);
      } catch (err) {
        if (!(err instanceof FarmError)) throw err;
        client.send('farm:error', { reason: err.message, act: q.act });
        return;
      }
      if (effect.spend) {
        const entry = applyOp(priv.wallet, { type: 'spend', amount: effect.spend, id: effect.id });
        this.store.appendCoin(this.coinRow(client.sessionId, entry));
      }
      if (effect.award) {
        // Shipping is the only way the farm pays, and it stops at the day's ceiling —
        // the English still counts (XP above) when the coins have run out.
        const left = roomLeft(priv.caps, 'farm', FARM.dailyCoinCap);
        const paid = Math.min(effect.award, left);
        if (paid > 0) {
          const entry = applyOp(priv.wallet, { type: 'award', amount: paid, id: effect.id });
          priv.caps.farm += paid;
          priv.farm.earned += paid;
          priv.farm.week.coins += paid;
          this.store.appendCoin(this.coinRow(client.sessionId, entry));
        }
        payload.coins = paid;
        payload.capped = paid < effect.award;
      }
      if (effect.prize) {
        // A festival's prize: once a season, outside the shipping day's ceiling.
        const entry = applyOp(priv.wallet, { type: 'award', amount: effect.prize, id: effect.id });
        priv.farm.earned += effect.prize;
        this.store.appendCoin(this.coinRow(client.sessionId, entry));
        payload.coins = (payload.coins || 0) + effect.prize;
      }
      payload.effect = { en: effect.en, ja: effect.ja };
      const level = this.awardXp(client.sessionId, xp, `farm:${q.act}`);
      payload.levels = level?.levels || 0;
    }
    Object.assign(payload, this.farmState(client.sessionId), { progress: this.progressPayload(client.sessionId) });
    client.send('farm:result', payload);
    this.persist(client.sessionId);
  }

  // The class harvest festival: everyone's shipping this week, side by side. Read from
  // the records so children who are not online count too.
  onFarmBoard(client) {
    const priv = this.priv.get(client.sessionId);
    if (!priv) return;
    const wk = weekIndex();
    const rows = new Map();
    let records = [];
    try { records = this.store.listClass?.(this.classCode) || []; } catch (err) { log.warn(`[room ${this.roomId}] listClass failed:`, err.message); }
    for (const r of records) {
      if (r.role === 'teacher') continue;
      const f = sanitizeFarm(parseJson(r.farm_json, null));
      rows.set(r.name, { name: r.name, coins: f.week.key === wk ? f.week.coins : 0, shipped: f.shipped });
    }
    for (const [id, p] of this.priv) {
      const player = this.state.players.get(id);
      if (!player || player.role === 'teacher') continue;
      rows.set(p.name, { name: p.name, coins: p.farm.week.key === wk ? p.farm.week.coins : 0, shipped: p.farm.shipped });
    }
    const all = [...rows.values()];
    client.send('farm:board', {
      week: wk, total: all.reduce((s, r) => s + r.coins, 0), farmers: all.filter((r) => r.shipped > 0).length,
      top: all.sort((a, b) => b.coins - a.coins).slice(0, 5),
      me: { name: priv.name, coins: priv.farm.week.key === wk ? priv.farm.week.coins : 0 },
    });
  }

  // ---- 学習の記録 ------------------------------------------------------------------
  //
  // Every answer in the game passes through here on its way to the store. The row itself
  // is unchanged — it is the same nine columns a teacher has always been able to read —
  // but on the way past it is also counted towards one of the five skills, and towards
  // the two things a child cannot see from a coin balance: how long they have been at it
  // and how many days they have come back.
  //
  // Doing it here rather than at the eleven places that write a row means one map from
  // activity to skill, and a twelfth activity added later is counted whether or not
  // whoever adds it remembers this file exists.
  appendLearning(row) {
    try {
      const sessionId = row[8];
      const priv = this.priv.get(sessionId);
      if (priv) {
        addAnswer(priv.skills, row[4], Number(row[6]) === 1);
        // じゆうな 会話（conv-free）は タスクの「答える」に 数えない（答えの ない 会話・コインの タスクに つながらない）。
        if (row[4] !== 'conv-free') taskAnswer(priv.tasks, { qid: row[3], mode: row[4], correct: Number(row[6]) === 1 });
        this.taskTouch(sessionId);
        this.markStudied(priv);
        // **11か所ある学習ログの書き込みは全部ここを通る**ので、月の箱もここで足す。
        // 12個目の活動を足した人が months.js を知らなくても数えられる。
        // **おうちの日**：先生が部屋にいない時間に答えたら、その日を「おうち」にも数える。
        // 端末の申告ではなく、部屋に先生がいたかをサーバーが見て決める。
        bumpMonth(priv.months, { answers: 1, correct: Number(row[6]) === 1 ? 1 : 0, xp: Number(row[7]) || 0 }, { day: true, home: !this.teacherPresent() });
        // 保護者レポートの「話す」：声に出して 英語を 使った 回数を、Roblox と 同じ 記録（roblox_events）にも 1 行。
        if (skillOf(row[4]) === 'speak') this.robloxEvent(sessionId, 'speak', String(row[4] || 'speak').slice(0, 40), { mode: String(row[4] || '') });
        // 保護者レポート（LINE の PDF）・ロードマップ・苦手単語の 箱は roblox_events を 読む。じぶんで 書いて いない あそび
        // （U-Speak島の つり・レッスン・ことばの学校・ジム・アリーナ・ぼくじょう・レースの 📦）も ここで 1 行 のせる（2026-11）。
        const ev = quizEventOf(row, priv.lastQuizQid);
        priv.lastQuizQid = String(row[3] || '');
        if (ev) this.robloxEvent(sessionId, 'quiz', ev.world, ev.data, Date.parse(row[0]) || Date.now());
        // ロードマップ：10 問 ごとに「次の 段階に 進めるか」を 見る（記録が 書かれて から 読むので 少し おくらせる）。
        priv.rmAnswers = (priv.rmAnswers || 0) + 1;
        if (priv.rmAnswers % 10 === 0) this.scheduleRoadmapCheck(sessionId, 1500);
        // 使用履歴：答えの 数（あそびの 形ごと）と XP。中身（えらんだ 答え）は 入れない。
        this.usage?.count(sessionId, { mode: String(row[4] || ''), correct: Number(row[6]) === 1, xp: Number(row[7]) || 0 });
      }
    } catch (err) {
      // A miscounted skill must never cost a child the record of the answer itself.
      log.warn('[skills] could not count an answer:', err.message);
    }
    return this.store.appendLearning(row);
  }

  // A day is "studied" the first time something is answered in it, not by logging in and
  // walking around: 総学習日数 on a child's page has to mean days they did some English.
  markStudied(priv, now = Date.now()) {
    const today = dayIndex(now);
    if (priv.study.day !== today) { priv.study.day = today; priv.study.days += 1; }
    priv.study.activeAt = now;
  }

  // ---- word huts ------------------------------------------------------------------

  // Ten questions inside the hut whose difficulty you chose by walking into it. The bank
  // never leaves the server, so unlike the lesson and fish keys there is nothing in the
  // browser to read: the child gets a question and four choices, and the answer arrives
  // only after they have committed to one.
  // Standing at a place on an island now means one of two things: standing on its
  // doorstep, or being inside it. A child indoors declares `in:<island>:<spot>`, which
  // names the very building this is asking about — so it is still checked, not trusted:
  // the space has to name this spot, on this island.
  atPlace(sessionId, island, spot) {
    const player = this.state.players.get(sessionId);
    if (!player || !spot) return false;
    if (player.space === `in:${island.id}:${spot.id}`) return true;
    if (player.space !== island.id) return false;
    // An open place (the farm's pen, its field) can say how far it reaches; a door uses the island's.
    return Math.hypot(player.x - spot.wx, player.z - spot.wz) <= (spot.reach ?? island.radius) + SPOT_SLACK;
  }

  atHut(sessionId, hutId) {
    return this.atPlace(sessionId, SCHOOL, SCHOOL.spotById.get(hutId));
  }

  onQuizStart(client, msg) {
    const priv = this.priv.get(client.sessionId);
    if (!priv) return;
    const hut = SCHOOL.spotById.get(typeof msg?.hut === 'string' ? msg.hut : '');
    if (!hut) { client.send('quiz:error', { reason: 'unknown hut' }); return; }
    if (!this.atHut(client.sessionId, hut.id)) {
      client.send('quiz:error', { reason: 'too far', hut: { id: hut.id, name: hut.name, ja: hut.ja } });
      return;
    }
    priv.quiz = createSession(hut.difficulty, Math.random, priv.recent);
    priv.quiz.hut = hut.id;
    client.send('quiz:question', { ...questionPayload(priv.quiz), hut: hut.id, name: hut.name });
    log.info(`[room ${this.roomId}] ${who(priv.name)} entered the ${hut.difficulty} hut`);
  }

  onQuizAnswer(client, msg) {
    const priv = this.priv.get(client.sessionId);
    const session = priv?.quiz;
    if (!priv || !session) return;
    // Walking out ends nothing; it just stops the answering until they walk back in.
    if (!this.atHut(client.sessionId, session.hut)) {
      const hut = SCHOOL.spotById.get(session.hut);
      client.send('quiz:error', { reason: 'too far', hut: hut ? { id: hut.id, name: hut.name, ja: hut.ja } : null });
      return;
    }
    const now = Date.now();
    if (now - priv.lastQuizAt < config.answerMinIntervalMs) { client.send('quiz:error', { reason: 'too fast' }); return; }
    priv.lastQuizAt = now;

    const result = answerSession(session, msg?.choice);
    if (!result) return;
    priv.stats.attempts += 1;
    if (result.correct) priv.stats.correct += 1;

    const payload = { ...result, hut: session.hut };
    if (result.correct) {
      payload.coins = this.payPractice(client.sessionId, REWARDS.wordQuiz.coins, `quiz:${session.difficulty}`);
      payload.capped = payload.coins < REWARDS.wordQuiz.coins;
      const level = this.awardXp(client.sessionId, REWARDS.wordQuiz.xp, `quiz:${session.difficulty}`);
      payload.levels = level?.levels || 0;
    }
    this.appendLearning([
      new Date(now).toISOString(), this.classCode, priv.name, `quiz:${session.difficulty}:${result.index}`, 'quiz',
      String(session.answered[result.index]?.q || '').slice(0, 80), result.correct ? 1 : 0,
      result.correct ? REWARDS.wordQuiz.xp : 0, client.sessionId,
    ]);

    if (result.done) {
      // Roblox paid a bonus for a clean ten, and it is the reason children replay a hut.
      if (result.perfect) {
        payload.perfectBonus = this.payPractice(client.sessionId, PERFECT_BONUS_COINS, `quiz:${session.difficulty}:perfect`);
      }
      priv.quiz = null;
      log.info(`[room ${this.roomId}] ${who(priv.name)} finished a ${session.difficulty} set ${result.score}/${result.total}`);
    }
    payload.progress = this.progressPayload(client.sessionId);
    payload.wallet = this.walletPayload(client.sessionId).wallet;
    payload.next = priv.quiz ? questionPayload(priv.quiz) : null;
    this.persist(client.sessionId);
    client.send('quiz:result', payload);
  }

  // のりもの島の レース：ことばの ゲートの 問題を くばる（正解は 送らない）。
  onKartStart(client, msg) {
    const priv = this.priv.get(client.sessionId);
    if (!priv) return;
    const now = Date.now();
    if (now - (priv.lastKartStart || 0) < 2000) { client.send('kart:error', { reason: 'too fast', ref: msg?.ref }); return; }
    priv.lastKartStart = now;
    priv.kart = createKartSession(msg?.grade, msg?.count, Math.random, priv.recent);
    client.send('kart:quiz', { ...kartPayload(priv.kart), ref: msg?.ref });
  }

  // くぐった レーンを うけとり、正解・コイン・学習記録を ここで 決める。
  onKartAnswer(client, msg) {
    const priv = this.priv.get(client.sessionId);
    const session = priv?.kart;
    if (!priv || !session || msg?.id !== session.id) { client.send('kart:error', { reason: 'no race', id: msg?.id, i: msg?.i }); return; }
    const now = Date.now();
    // ゲートは 何秒も はなれて いる。それより 速い 答えは 車では 出せない。
    if (now - (priv.lastKartAt || 0) < 1200) { client.send('kart:error', { reason: 'too fast', id: session.id, i: msg?.i }); return; }
    const result = answerKart(session, msg?.i, msg?.choice);
    if (!result) { client.send('kart:error', { reason: 'answered', id: session.id, i: msg?.i }); return; }
    priv.lastKartAt = now;
    priv.stats.attempts += 1;
    const payload = { id: session.id, i: result.i, correct: result.correct, answer: result.answer };
    if (result.correct) {
      priv.stats.correct += 1;
      payload.coins = this.payPractice(client.sessionId, REWARDS.kart.coins, `kart:g${session.grade}`);
      if (payload.coins < REWARDS.kart.coins) payload.capped = true;
      const level = this.awardXp(client.sessionId, REWARDS.kart.xp, `kart:g${session.grade}`);
      payload.levels = level?.levels || 0;
    }
    this.appendLearning([
      new Date(now).toISOString(), this.classCode, priv.name, `race:kart:${result.en}`, 'race', // 学習記録では「レース」の ことば（quizEventOf が racing に 分ける）
      String(result.en).slice(0, 80), result.correct ? 1 : 0, result.correct ? REWARDS.kart.xp : 0, client.sessionId,
    ]);
    if (result.done) priv.kart = null;
    payload.progress = this.progressPayload(client.sessionId);
    payload.wallet = this.walletPayload(client.sessionId).wallet;
    this.persist(client.sessionId);
    client.send('kart:result', payload);
  }

  onQuizQuit(client) {
    const priv = this.priv.get(client.sessionId);
    if (!priv?.quiz) return;
    priv.quiz = null;
    client.send('quiz:closed', { reason: 'quit' });
  }

  // ---- ことばのジム ------------------------------------------------------------------

  // Five questions in the gym: hear a word and pick the picture, or read a word and say
  // it. Roblox let the client decide it was right and fire an XP event the server paid
  // without looking - 15 XP and 5 coins to anyone who called it on a timer. Here the
  // server holds the word and does the judging, and the speaking half is judged from
  // what the microphone heard, not from a verdict the page sent.
  onGymStart(client, msg) {
    const priv = this.priv.get(client.sessionId);
    if (!priv) return;
    const mode = GYM_MODES.includes(msg?.mode) ? msg.mode : 'listen';
    if (!this.atHut(client.sessionId, 'gym')) {
      const gym = SCHOOL.spotById.get('gym');
      client.send('gym:error', { reason: 'too far', hut: gym ? { id: gym.id, name: gym.name, ja: gym.ja } : null });
      return;
    }
    priv.gym = createSet(mode, Math.random, priv.recent);
    client.send('gym:question', gymPayload(priv.gym));
    log.info(`[room ${this.roomId}] ${who(priv.name)} started a ${mode} set at the gym`);
  }

  onGymAnswer(client, msg) {
    const priv = this.priv.get(client.sessionId);
    const session = priv?.gym;
    if (!priv || !session) return;
    if (!this.atHut(client.sessionId, 'gym')) {
      const gym = SCHOOL.spotById.get('gym');
      client.send('gym:error', { reason: 'too far', hut: gym ? { id: gym.id, name: gym.name, ja: gym.ja } : null });
      return;
    }
    const now = Date.now();
    if (now - priv.lastGymAt < config.answerMinIntervalMs) { client.send('gym:error', { reason: 'too fast' }); return; }
    priv.lastGymAt = now;

    const heard = typeof msg?.text === 'string' ? msg.text.replace(/\s+/g, ' ').trim().slice(0, 120) : '';
    const result = answerSet(session, { choice: msg?.choice, text: heard });
    if (!result) return;
    priv.stats.attempts += 1;
    if (result.correct) priv.stats.correct += 1;

    // 「話す」を 文字で 打った ときは 練習には なるが、コインと「はなす」の 記録には しない。
    const gymTyped = session.mode === 'speak' && msg?.typed === true;
    const payload = { ...result, mode: session.mode, typed: gymTyped };
    if (result.correct) {
      if (!gymTyped) payload.coins = this.payPractice(client.sessionId, REWARDS.gym.coins, `gym:${session.mode}`);
      const level = this.awardXp(client.sessionId, REWARDS.gym.xp, `gym:${session.mode}`);
      payload.levels = level?.levels || 0;
    }
    this.appendLearning([
      new Date(now).toISOString(), this.classCode, priv.name, `gym:${session.mode}:${result.word}`, gymTyped ? 'typed' : session.mode === 'speak' ? 'speak' : 'listen',
      (session.mode === 'speak' ? heard : String(result.answer)).slice(0, 80), result.correct ? 1 : 0,
      result.correct ? REWARDS.gym.xp : 0, client.sessionId,
    ]);

    if (result.done) {
      priv.gym = null;
      log.info(`[room ${this.roomId}] ${who(priv.name)} finished a ${session.mode} set ${result.score}/${result.total}`);
    }
    payload.progress = this.progressPayload(client.sessionId);
    payload.wallet = this.walletPayload(client.sessionId).wallet;
    payload.next = priv.gym ? gymPayload(priv.gym) : null;
    this.persist(client.sessionId);
    client.send('gym:result', payload);
  }

  onGymQuit(client) {
    const priv = this.priv.get(client.sessionId);
    if (!priv?.gym) return;
    priv.gym = null;
    client.send('gym:closed', { reason: 'quit' });
  }

  // ---- えいごアリーナ ---------------------------------------------------------------

  // Damage is bought with English. The plain attack always lands for a little; the three
  // strong moves ask a question first and fizzle on a wrong answer. Everything - the
  // question, the answer, the damage, the opponent's turn - is decided here.
  atStand(sessionId, standId) {
    return this.atPlace(sessionId, ARENA, ARENA.spotById.get(standId));
  }

  // Roblox capped what a day of battling could pay, so the arena stays a game rather
  // than a coin tap. The cap is per child per day and survives a rejoin through the same
  // record everything else does.
  battleRoom(priv) {
    return roomLeft(priv.caps, 'battle', DAILY_CAP);
  }

  onBattleStart(client, msg) {
    const priv = this.priv.get(client.sessionId);
    if (!priv) return;
    const stand = ARENA.spotById.get(typeof msg?.stand === 'string' ? msg.stand : '');
    if (!stand || stand.kind !== 'stand') { client.send('battle:error', { reason: 'unknown stand' }); return; }
    if (!this.atStand(client.sessionId, stand.id)) {
      client.send('battle:error', { reason: 'too far', stand: { id: stand.id, name: stand.name, ja: stand.ja } });
      return;
    }
    priv.battle = createBattle({ difficulty: stand.difficulty, level: priv.progress.level, move: priv.move });
    priv.battle.stand = stand.id;
    client.send('battle:state', { ...statePayload(priv.battle), stand: stand.id, name: stand.name, room: this.battleRoom(priv) });
    log.info(`[room ${this.roomId}] ${who(priv.name)} entered the ${stand.difficulty} arena`);
  }

  onBattleWaza(client, msg) {
    const priv = this.priv.get(client.sessionId);
    const battle = priv?.battle;
    if (!priv || !battle) return;
    if (!this.atStand(client.sessionId, battle.stand)) {
      const stand = ARENA.spotById.get(battle.stand);
      client.send('battle:error', { reason: 'too far', stand: stand ? { id: stand.id, name: stand.name, ja: stand.ja } : null });
      return;
    }
    let out;
    try { out = chooseWaza(battle, msg?.waza); } catch (err) {
      if (err instanceof BattleError) { client.send('battle:error', { reason: err.message }); return; }
      throw err;
    }
    if (out.asked) { client.send('battle:quiz', quizPayload(battle)); return; }
    this.sendBattleTurn(client, priv, battle, out);
  }

  onBattleAnswer(client, msg) {
    const priv = this.priv.get(client.sessionId);
    const battle = priv?.battle;
    if (!priv || !battle) return;
    let out;
    try { out = answerQuiz(battle, msg?.choice, { timedOut: !!msg?.timedOut }); } catch (err) {
      if (err instanceof BattleError) { client.send('battle:error', { reason: err.message }); return; }
      throw err;
    }
    priv.stats.attempts += 1;
    if (out.quiz.correct) priv.stats.correct += 1;
    this.appendLearning([
      new Date().toISOString(), this.classCode, priv.name, `battle:${battle.difficulty}`, 'battle',
      String(out.quiz.picked), out.quiz.correct ? 1 : 0, 0, client.sessionId,
    ]);
    this.sendBattleTurn(client, priv, battle, out);
  }

  sendBattleTurn(client, priv, battle, out) {
    const payload = { ...out, ...statePayload(battle) };
    if (out.over) {
      taskBumpKey(priv.tasks, 'done:battle'); this.taskTouch(client.sessionId);
      // Paid out of what is left of today's allowance, so the last battle of the day can
      // pay part of a prize rather than nothing at all.
      const room = this.battleRoom(priv);
      const paid = Math.min(out.reward, room);
      if (paid > 0) {
        const entry = applyOp(priv.wallet, { type: 'award', amount: paid, id: `battle:${battle.difficulty}` });
        this.store.appendCoin(this.coinRow(client.sessionId, entry));
        priv.caps.battle += paid;
      }
      payload.paid = paid;
      payload.capped = paid < out.reward;
      payload.room = this.battleRoom(priv);
      payload.wallet = this.walletPayload(client.sessionId).wallet;
      priv.battle = null;
      log.info(`[room ${this.roomId}] ${who(priv.name)} ${out.won ? 'won' : 'lost'} a ${battle.difficulty} battle for ${paid} coins`);
      this.persist(client.sessionId);
    }
    client.send('battle:turn', payload);
  }

  onBattleQuit(client) {
    const priv = this.priv.get(client.sessionId);
    if (!priv?.battle) return;
    priv.battle = null;
    client.send('battle:closed', { reason: 'quit' });
  }

  // ---- おさかな道場 -----------------------------------------------------------------

  // A fish eaten here teaches its move, and the move becomes the fifth button in the
  // arena. Only one at a time, as Roblox had it: learning a new one forgets the old.
  // The fish is spent, so this is a real trade rather than a free upgrade.
  onFishFeed(client, msg) {
    const priv = this.priv.get(client.sessionId);
    if (!priv) return;
    if (!this.atStand(client.sessionId, 'dojo')) {
      const dojo = ARENA.spotById.get('dojo');
      client.send('fish:error', { reason: 'too far', stand: dojo ? { id: dojo.id, name: dojo.name, ja: dojo.ja } : null });
      return;
    }
    const id = typeof msg?.id === 'string' ? msg.id : '';
    const move = moveForFish(id);
    if (!move) { client.send('fish:error', { reason: 'unknown fish' }); return; }
    if (!priv.wallet.inventory[id]) { client.send('fish:error', { reason: 'no fish' }); return; }

    priv.wallet.inventory[id] -= 1;
    if (priv.wallet.inventory[id] <= 0) delete priv.wallet.inventory[id];
    const forgot = priv.move;
    priv.move = move;
    this.store.appendCoin(this.coinRow(client.sessionId, {
      op: 'feed', item: id, quantity: 1, delta: 0, balance: priv.wallet.coins,
    }));
    this.persist(client.sessionId);
    client.send('fish:learned', {
      move, forgot: forgot && forgot.id !== move.id ? forgot : null,
      ...this.walletPayload(client.sessionId),
    });
    log.info(`[room ${this.roomId}] ${who(priv.name)} learned ${move.name} from ${move.fishName}`);
  }

  // ---- ペット島 ----------------------------------------------------------------------

  // One pet, cared for over real days. Hunger and mood fall with wall-clock time, so a
  // pet left for a day is hungry whether or not anyone was online - that is the whole
  // point, and it is why the decay is arithmetic on a timestamp rather than a tick.
  atPetSpot(sessionId, kind) {
    return this.atPlace(sessionId, PET_ISLAND, PET_ISLAND.spotById.get(kind));
  }

  petSpotPayload(kind) {
    const s = PET_ISLAND.spotById.get(kind);
    return s ? { id: s.id, kind: s.kind, name: s.name, ja: s.ja } : null;
  }

  onPetHatch(client) {
    const priv = this.priv.get(client.sessionId);
    if (!priv) return;
    if (!this.atPetSpot(client.sessionId, 'nest')) {
      client.send('pet:error', { reason: 'too far', spot: this.petSpotPayload('nest') });
      return;
    }
    if (priv.pet) { client.send('pet:error', { reason: 'already have one' }); return; }
    if (priv.wallet.coins < EGG_COST) { client.send('pet:error', { reason: 'not enough coins', need: EGG_COST }); return; }
    const entry = applyOp(priv.wallet, { type: 'spend', amount: EGG_COST, id: 'pet:egg' });
    this.store.appendCoin(this.coinRow(client.sessionId, entry));
    priv.pet = hatch();
    this.pushOutfit(client.sessionId);   // となりの 子にも ペットが 見える
    this.persist(client.sessionId);
    client.send('pet:hatched', { pet: petPayload(priv.pet), ...this.walletPayload(client.sessionId) });
    log.info(`[room ${this.roomId}] ${who(priv.name)} hatched a ${priv.pet.species} called ${priv.pet.name}`);
  }

  onPetAct(client, msg) {
    const priv = this.priv.get(client.sessionId);
    if (!priv) return;
    const action = msg?.action === 'pat' ? 'pat' : msg?.action === 'feed' ? 'feed' : '';
    if (!action) { client.send('pet:error', { reason: 'unknown action' }); return; }
    // Each kind of care has its own building, so caring for a pet is a walk.
    const kind = action === 'feed' ? 'kitchen' : 'meadow';
    if (!this.atPetSpot(client.sessionId, kind)) {
      client.send('pet:error', { reason: 'too far', spot: this.petSpotPayload(kind) });
      return;
    }
    if (!priv.pet) { client.send('pet:error', { reason: 'no pet' }); return; }
    let out;
    try { out = petAct(priv.pet, action, { coins: priv.wallet.coins }); } catch (err) {
      if (err instanceof PetError) { client.send('pet:error', { reason: err.message }); return; }
      throw err;
    }
    if (out.cost > 0) {
      const entry = applyOp(priv.wallet, { type: 'spend', amount: out.cost, id: `pet:${action}` });
      this.store.appendCoin(this.coinRow(client.sessionId, entry));
    }
    this.persist(client.sessionId);
    client.send('pet:acted', {
      action, message: out.message, xp: out.xp, cost: out.cost,
      pet: petPayload(priv.pet), ...this.walletPayload(client.sessionId),
    });
  }

  // ---- the calendar --------------------------------------------------------------

  // Roblox paid a login bonus on a seven-day cycle, with the day turning at noon JST so
  // a lesson never straddles the boundary. Claimed on arrival and again if a child is
  // still playing when noon passes.
  // Banks today's login bonus and returns the payload to announce, or null if today is
  // already claimed. The caller sends it: on join that has to happen after `welcome`.
  claimDaily(sessionId) {
    const priv = this.priv.get(sessionId);
    if (!priv) return null;
    const claim = claimLogin(priv.login);
    if (!claim) return null;
    const entry = applyOp(priv.wallet, { type: 'award', amount: claim.coins, id: `login:day${claim.day}` });
    this.store.appendCoin(this.coinRow(sessionId, entry));
    this.persist(sessionId);
    log.info(`[room ${this.roomId}] ${who(priv.name)} claimed day ${claim.day} (streak ${claim.streak}) for ${claim.coins}`);
    return { ...claim, cycle: CYCLE, rewards: [...LOGIN_REWARDS], ...this.walletPayload(sessionId) };
  }

  // This week's XP, ranked within the class. Roblox ranked per school code; a class code
  // is the same idea and is what this room already is.
  // 右の 列「👪 おうちの ひとの LINE」：この 子 だけの 保護者ページの URL（QR カードと 同じ）。QR の 絵は 画面が かく。
  // URL は 部屋が きめる（名前と クラスは 入室の ときに サーバーが たしかめた もの）。
  onParentQr(client) {
    const priv = this.priv.get(client.sessionId);
    if (!priv || !this.parentLink) { client.send('parent:qr', { ok: false }); return; }
    const teacher = this.state.players.get(client.sessionId)?.role === 'teacher';
    const t = Date.now();
    if (priv.parentQrAt && t - priv.parentQrAt < 1500) return;
    priv.parentQrAt = t;
    // 先生は クラスの QR（その LINE に クラス 全員の まとめが とどく）。先生か どうかは 入室の ときに サーバーが きめた もの。
    if (teacher) {
      let url = '';
      try { url = this.teacherLink?.(this.classCode) || ''; } catch (err) { log.warn?.('[parent-qr]', err.message); }
      client.send('parent:qr', { ok: !!url, url, teacher: true, classCode: this.classCode });
      return;
    }
    const username = this.roblox?.usernameFor ? this.roblox.usernameFor(this.classCode, priv.name) : priv.name;
    let url = '';
    try { url = this.parentLink(this.classCode, username, priv.name) || ''; } catch (err) { log.warn?.('[parent-qr]', err.message); }
    client.send('parent:qr', { ok: !!url, url, nick: priv.name });
  }

  onRank(client) {
    if (!this.boardOk(client, 'rank')) return;
    const key = weekIndex();
    const me = this.priv.get(client.sessionId);
    const boards = this.classBoards();
    const week = boards.find((b) => b.key === 'week_xp');
    client.send('rank', {
      // 前の 画面（今週の XP だけ）の ための 形も のこす。
      top: (week?.rows || []).slice(0, 10).map((r) => ({ name: r.name, xp: r.value })),
      name: me ? me.name : '',
      mine: me && me.week.key === key ? me.week.xp : 0,
      daysLeft: daysLeftInWeek(),
      classCode: this.classCode,
      season: seasonFor(),
      boards: boardPayload(boards, me ? me.name : ''),
      // じぶんくらべ（今週・先週・じこベスト・宇宙の 段階）と クラス みんなの 目標。
      self: me ? selfView(me.week, noteWeek(me.weekHist || {}, me.week), key) : null,
      classGoal: classGoal(boards),
    });
  }

  // クラスの ランキング（`game/rankings.js`）。いま 入って いる 子は さきに 保存して、
  // 入って いない 子の 行と いっしょに ならべる（ランキングは 名簿の 全員）。
  classBoards() {
    for (const id of this.priv.keys()) { try { this.persist(id); } catch (err) { log.warn(`[room ${this.roomId}] rank persist failed:`, err.message); } }
    let stored = [];
    try { stored = this.store.listClass?.(this.classCode) || []; } catch (err) { log.warn(`[room ${this.roomId}] rank read failed:`, err.message); }
    return rankings(stored, { weekKey: weekIndex() });
  }

  // ---- おはなし（部屋の中の通話）-------------------------------------------------------

  // The room a child walked into is the call they are in. There is no room list and no
  // invitation: everyone standing inside the same building hears everyone else, and
  // walking out is hanging up — which is the same rule as every other thing on these
  // islands, and the only one a seven-year-old needs.
  //
  // The media itself never comes here. Browsers talk to each other directly (WebRTC) and
  // this server only passes the introductions along, so a classroom's voices do not cost
  // the server bandwidth and are not recorded anywhere. What this server does decide is
  // who is allowed to be introduced to whom: the same class, the same room, a teacher
  // having opened it, and no more than a roomful.
  static get VOICE_MAX() { return VOICE_MAX; }

  // Where talking is open. The default is everywhere ('all'): a child who walks into a
  // building on any island is in the call with whoever else is inside, and みんなで はなす しま is
  // a call by standing on it. A teacher can narrow it to that island alone ('rooms') when
  // a lesson needs quiet, or close all of it ('off').
  voiceOpenFor(space) {
    if (this.state.voice === 'off') return false;
    if (this.state.voice === 'all') return true;
    return isTalkSpace(space);
  }

  // The room a child is in. みんなで はなす しま itself counts as one — that is the whole point of it
  // — and everywhere else it is a building walked into: "in:<island>:<building>". A child's
  // own マイルーム and their building lot are theirs alone, and an island is not a call.
  voiceRoomOf(sessionId) {
    const player = this.state.players.get(sessionId);
    const space = player?.space || '';
    if (space === TALK.id) return space;
    return /^in:[^:]+:[^:]+$/.test(space) ? space : '';
  }

  // How many the room is meant to hold, from the island's own data. みんなで はなす しま's plaza is
  // where a whole school gathers; every other room is a handful of children in a building.
  voiceRoomMax(room) {
    return room === TALK.id ? Math.min(TALK.plaza.max, STAGE_MAX) : VOICE_MAX;
  }

  // Which of the two kinds of call this room is. A mesh is every browser connected to
  // every other one — fine for six, impossible for a hundred — so a room meant for more
  // than a handful runs through the SFU instead. With no SFU configured there is no
  // second kind: the big room falls back to a six-child mesh, and the panel says so.
  voiceKindOf(room) {
    if (!stageReady()) return 'mesh';
    return this.voiceRoomMax(room) > VOICE_MAX || config.voice.sfuAll ? 'sfu' : 'mesh';
  }

  // The hall: the one room built for more than a handful, where cameras are rationed.
  voiceIsHall(room) {
    return this.voiceRoomMax(room) > VOICE_MAX;
  }

  // What the room actually holds right now, which is the smaller of what it was built for
  // and what this server can carry.
  voiceCapOf(room) {
    return this.voiceKindOf(room) === 'sfu' ? this.voiceRoomMax(room) : Math.min(this.voiceRoomMax(room), VOICE_MAX);
  }

  // Who may be seen, not just heard. A hundred cameras at once is not a lesson, so in a
  // big room the picture belongs to the teacher and to whoever the teacher has put on the
  // stage; in a small room everyone has always had a camera and keeps it.
  voiceCanPublish(sessionId, room) {
    const player = this.state.players.get(sessionId);
    // A six-child room routed through the SFU (VOICE_SFU_ALL) is still a six-child room:
    // everyone keeps their camera. Only the hall rations them.
    if (this.voiceKindOf(room) !== 'sfu' || !this.voiceIsHall(room)) return { camera: true, screen: true };
    const staged = player?.role === 'teacher' || this.stage.has(sessionId);
    return { camera: staged, screen: staged };
  }

  // The ticket into a big room: minted here, for this child, for this room, saying what
  // they may publish. Sent on joining and again whenever a teacher changes that.
  sendStageToken(sessionId, reason = 'join') {
    const client = this.clients.find((c) => c.sessionId === sessionId);
    const player = this.state.players.get(sessionId);
    const room = this.voiceRoomOf(sessionId);
    if (!client || !player || !room || this.voiceKindOf(room) !== 'sfu') return false;
    const can = this.voiceCanPublish(sessionId, room);
    const token = mintToken({
      room: stageRoomName(this.state.classCode, room),
      identity: sessionId,
      name: player.name,
      camera: can.camera,
      screen: can.screen,
    });
    if (!token) return false;
    client.send('voice:token', { room, url: stageUrl(), token, can, max: this.voiceCapOf(room), reason });
    return true;
  }

  voicePeers(room, except = '') {
    const peers = [];
    for (const [id, seat] of this.voice) {
      if (seat.room !== room || id === except) continue;
      const player = this.state.players.get(id);
      if (player?.connected) peers.push({ id, name: player.name, role: player.role });
    }
    return peers;
  }

  onVoiceJoin(client) {
    const id = client.sessionId;
    const player = this.state.players.get(id);
    if (!player) return;
    const room = this.voiceRoomOf(id);
    if (!room) { client.send('voice:error', { reason: 'not in a room' }); return; }
    if (!this.voiceOpenFor(player.space)) { client.send('voice:error', { reason: 'closed' }); return; }
    if ((room === TALK.id || String(room).startsWith(`in:${TALK.id}:`)) && this.islandLocked(id, 'talk')) { client.send('voice:error', { reason: 'premium' }); return; }
    // 入れない（プレミアムの）島の 建物の 中の 通話にも 入れない（位置は ページの 申告なので、部屋で 見る）。
    { const isl = String(room).startsWith('in:') ? String(room).split(':')[1] : ''; if (isl && this.islandLocked(id, isl)) { client.send('voice:error', { reason: 'premium' }); return; } }
    if (config.callsNeedTeacher && player.role !== 'teacher' && !this.teacherPresent()) { client.send('voice:error', { reason: 'no teacher' }); return; }
    // A microphone open all day is the same exposure a runaway AI conversation would be,
    // and it had no guard at all: a tab left in a call room, forgotten overnight, would
    // simply run — and on the big room, run up a real LiveKit bill. A teacher is exempt,
    // the same as the room-full check above exempts them.
    const priv = this.priv.get(id);
    if (priv && player.role !== 'teacher' && this.voiceMinutesLeft(priv) <= 0) {
      client.send('voice:error', { reason: 'daily limit' });
      return;
    }
    const peers = this.voicePeers(room, id);
    const cap = this.voiceCapOf(room);
    // A teacher is always let in: the one grown-up in the room is not an optional guest.
    if (peers.length >= cap && player.role !== 'teacher') {
      client.send('voice:error', { reason: 'room is full', max: cap });
      return;
    }
    const kind = this.voiceKindOf(room);
    // Which relays the browsers may use to reach each other (a TURN server, when the
    // school has one): the page gets them here, with the room, never from a file it
    // could fetch on its own.
    const ice = config.voice.iceServers.length ? { ice: config.voice.iceServers } : {};
    if (this.voice.get(id)?.room === room) { client.send('voice:room', { room, kind, peers, me: id, max: cap, ...ice }); return; }
    this.dropVoice(id, 'moved');
    this.voice.set(id, { room, at: Date.now(), signals: 0, since: Date.now() });
    { const p = this.priv.get(id); if (p) { taskBumpKey(p.tasks, 'voice'); this.taskTouch(id); } }
    // The newcomer is told who is already here and calls them; everyone here is told
    // someone arrived and waits to be called. One offer per pair, decided by arrival.
    // In a big room there is nobody to call: the SFU is the one connection each browser
    // makes, and who is in the room comes from it rather than from here.
    client.send('voice:room', { room, kind, peers: kind === 'sfu' ? [] : peers, me: id, max: cap, ...ice });
    if (kind === 'sfu') this.sendStageToken(id, 'join');
    else {
      for (const peer of peers) {
        this.clients.find((c) => c.sessionId === peer.id)
          ?.send('voice:peer', { id, name: player.name, role: player.role, joined: true });
      }
    }
    log.info(`[room ${this.roomId}] ${who(player.name)} opened a microphone in ${room} (${kind}, ${peers.length + 1} of ${cap})`);
  }

  onVoiceLeave(client, reason = 'left') {
    this.dropVoice(client.sessionId, reason);
  }

  // Taking one child out of a call: the ones still in it are told, so their browsers can
  // close the connection rather than waiting on a voice that is never coming back.
  dropVoice(sessionId, reason = 'left') {
    const seat = this.voice.get(sessionId);
    if (!seat) return;
    this.settleVoice(sessionId);
    this.voice.delete(sessionId);
    this.stage.delete(sessionId);
    // In a mesh the others have to be told, so their browsers can close the connection
    // rather than wait on a voice that is never coming. In a hall the SFU tells them, and
    // a hundred children leaving would otherwise be ten thousand messages.
    if (this.voiceKindOf(seat.room) !== 'sfu') {
      for (const peer of this.voicePeers(seat.room)) {
        this.clients.find((c) => c.sessionId === peer.id)
          ?.send('voice:peer', { id: sessionId, joined: false, reason });
      }
    }
    this.clients.find((c) => c.sessionId === sessionId)?.send('voice:closed', { reason });
  }

  // Minutes of open microphone this student has left today.
  voiceMinutesLeft(priv) {
    return roomLeft(priv.caps, 'voice', config.voice.dailyMinutesPerStudent);
  }

  // Banks whatever time has passed since this seat's clock was last reset, and resets it.
  // Safe to call more than once on the same seat — a mid-call checkpoint from tickVoice
  // and the eventual dropVoice both call this, and nothing is double-counted because the
  // clock always moves forward to "now" rather than back to when the call began.
  settleVoice(sessionId) {
    const seat = this.voice.get(sessionId);
    if (!seat) return;
    const now = Date.now();
    const minutes = (now - seat.since) / 60000;
    seat.since = now;
    const player = this.state.players.get(sessionId);
    const priv = this.priv.get(sessionId);
    if (!priv || player?.role === 'teacher' || minutes <= 0) return;
    this.voiceMinutesLeft(priv); // rolls the day over first, if it has turned since the join
    priv.caps.voice += minutes;
  }

  // Once a second: bank the time every open microphone has run so far, and close any that
  // have used up today's minutes. Banking mid-call, not only when a child happens to
  // leave, is the point — a call already past the cap must not simply keep running until
  // someone hangs up.
  tickVoice(now) {
    const teacher = !config.callsNeedTeacher || this.teacherPresent();
    for (const id of [...this.voice.keys()]) {
      if (this.state.players.get(id)?.role === 'teacher') continue;
      // 先生が 出ていったら こどもどうしの 通話は 切る。
      if (!teacher) { this.dropVoice(id, 'no teacher'); continue; }
      this.settleVoice(id);
      const priv = this.priv.get(id);
      if (priv && this.voiceMinutesLeft(priv) <= 0) this.dropVoice(id, 'daily limit');
    }
  }

  // Writing to the room. Some things are easier typed than said — a child on a muted iPad,
  // a name nobody caught, a network that will not carry a voice — so the call has a written
  // channel too. It carries the same preset phrases as the class chat and nothing else: an
  // id from phrases.json, never a word a child wrote. It reaches the room they are standing
  // in, whether or not they turned a microphone on, and a teacher pausing チャット pauses
  // this with it.
  onVoiceMsg(client, msg) {
    const id = client.sessionId;
    const player = this.state.players.get(id);
    const priv = this.priv.get(id);
    if (!player || !priv) return;
    const typed = typeof msg?.text === 'string';
    const phrase = typeof msg?.id === 'string' ? msg.id : '';
    if (!typed && !PHRASE_IDS.has(phrase)) return;
    const room = this.voiceRoomOf(id);
    if (!room) { client.send('voice:error', { reason: 'not in a room' }); return; }
    if (!this.voiceOpenFor(player.space)) { client.send('voice:error', { reason: 'closed' }); return; }
    if (this.state.chatPaused && player.role !== 'teacher') { client.send('chat:blocked', { reason: 'paused' }); return; }
    const now = Date.now();
    // The same clock as the class chat, deliberately: two ways to say a phrase must not be
    // two ways to earn for it.
    if (now - priv.lastChatAt < config.chatMinIntervalMs) { client.send('chat:blocked', { reason: 'rate' }); return; }
    priv.lastChatAt = now;
    const toRoom = (said) => {
      for (const client2 of this.clients) {
        if (this.voiceRoomOf(client2.sessionId) === room) client2.send('voice:msg', said);
      }
    };
    if (typed) {
      const text = this.acceptSay(client, msg.text, 'room');
      if (!text) return;
      toRoom({ from: id, name: player.name, text, room, t: now });
      return;
    }
    priv.progress.chats += 1;
    const level = this.awardXp(id, this.phraseXp(priv), `phrase:${phrase}`);
    toRoom({ from: id, name: player.name, id: phrase, room, t: now });
    client.send('xp', { ...this.progressPayload(id), levels: level?.levels || 0 });
  }

  // The introduction itself: an offer, an answer, or a network address. The server reads
  // none of it — it checks who it is from and who it is for, and passes it on.
  onRtcSignal(client, msg) {
    const from = client.sessionId;
    const seat = this.voice.get(from);
    if (!seat) { client.send('voice:error', { reason: 'not in a call' }); return; }
    const to = typeof msg?.to === 'string' ? msg.to : '';
    const other = this.voice.get(to);
    // Never across rooms, never across classes (a class is a room here), never to a
    // child who is not in a call.
    if (!other || other.room !== seat.room || to === from) { client.send('voice:error', { reason: 'no such peer' }); return; }
    const data = typeof msg?.data === 'string' ? msg.data : JSON.stringify(msg?.data ?? null);
    if (data.length > SIGNAL_MAX_BYTES) { client.send('voice:error', { reason: 'too big' }); return; }
    // Offers and answers are a handful; ICE candidates are chatty but finite. A flood is
    // something else, and it stops here.
    const now = Date.now();
    // 自分の 時計で 数える（seat.since は 通話の 分数の 時計で、1 秒ごとに すすむ ため、ここで 使うと 0 に もどらなかった）。
    if (!seat.sigAt || now - seat.sigAt > 5000) { seat.sigAt = now; seat.signals = 0; }
    seat.signals += 1;
    if (seat.signals > SIGNAL_BURST) { client.send('voice:error', { reason: 'too fast' }); return; }
    this.clients.find((c) => c.sessionId === to)?.send('rtc:signal', { from, kind: String(msg?.kind || '').slice(0, 16), data });
  }

  // ---- 英会話島 -------------------------------------------------------------------------
  //
  // Four houses, and the house a child walks into is the scene they talk in. There is no
  // errand to finish and no right answer to pick: they simply talk to ウーピー, and what is
  // recorded is which of the scene's two or three aims they managed to say. The page never
  // reports success — it sends what the microphone heard, and the AI's judgement, taken
  // here, is what reaches a parent's report.
  //
  // Cost and noise are held down by the same three limits the errand uses: one turn at a
  // time, a pause between turns, and a daily ceiling of turns per child.
  atConvHouse(sessionId, houseId) {
    const house = CONV.spotById.get(houseId);
    return !!house && this.atPlace(sessionId, house.home || CONV.island, house);
  }

  convSpotPayload(houseId) {
    const house = CONV.spotById.get(houseId);
    return house ? { id: house.id, island: CONV.id, name: house.name, ja: house.ja } : null;
  }

  onConvStart(client, msg) {
    const priv = this.priv.get(client.sessionId);
    if (!priv) return;
    const topic = CONV.topicById.get(typeof msg?.topic === 'string' ? msg.topic : '');
    if (!topic) { client.send('conv:error', { reason: 'unknown topic' }); return; }
    const house = CONV.spotById.get(topic.spot);
    const onConvIsland = !house?.home || house.home.id === CONV.id;
    if (this.islandLocked(client.sessionId, onConvIsland ? 'conv' : 'talkshops')) { client.send('conv:error', { reason: 'premium' }); return; }
    if (!this.atConvHouse(client.sessionId, topic.spot)) {
      client.send('conv:error', { reason: 'too far', spot: this.convSpotPayload(topic.spot) });
      return;
    }
    // Walking back into the same conversation picks it up where it was left; choosing a
    // different scene starts a new one.
    const had = priv.conv;
    // おわった 場面の「もう一度」（msg.again）は さいしょから。
    const over = had && (had.done || had.turns.length >= CONV.turnLimit);
    if (!had || had.topic !== topic.id || (msg?.again && over)) {
      priv.conv = { topic: topic.id, spot: topic.spot, turns: [], goalsMet: [], done: false, at: Date.now() };
    }
    const state = priv.conv;
    client.send('conv:opened', {
      ...convPayload(topic),
      opening: state.turns.length ? state.turns[state.turns.length - 1].reply : topic.opening,
      aimsMet: [...state.goalsMet],
      turn: state.turns.length,
      done: state.done,
      resumed: !!had && had.topic === topic.id && state.turns.length > 0,
      // さいしょの 答えの れい（まだの 目あての お手本の 文）。
      suggestions: convStarters(topic, state.goalsMet),
    });
  }

  onConvEnd(client, reason = 'quit') {
    const priv = this.priv.get(client.sessionId);
    if (!priv?.conv) return;
    priv.conv = null;
    client.send('conv:closed', { reason });
  }

  async onConvSay(client, msg) {
    const priv = this.priv.get(client.sessionId);
    const state = priv?.conv;
    if (!priv || !state) return;
    const topic = CONV.topicById.get(state.topic);
    if (!topic) { priv.conv = null; return; }
    // プレミアムが 名簿で はずれたら、ひらいた ままの 会話も そこで おわり（AI は 毎回 お金が かかる）。
    { const house = CONV.spotById.get(topic.spot); const onConvIsland = !house?.home || house.home.id === CONV.id;
      if (this.islandLocked(client.sessionId, onConvIsland ? 'conv' : 'talkshops')) { priv.conv = null; client.send('conv:error', { reason: 'premium' }); return; } }
    // Walking out of the house does not end the conversation, it only stops the talking
    // until the child walks back in — the same rule the errand's shop has.
    if (!this.atConvHouse(client.sessionId, state.spot)) {
      client.send('conv:error', { reason: 'too far', spot: this.convSpotPayload(state.spot) });
      return;
    }
    // 外の AI へ わたす 前に 電話番号・メール・URL・SNS の ID は 消す（個人情報は サーバーの 外に 出さない）。
    const utterance = typeof msg?.text === 'string' ? scrubContact(msg.text.replace(/\s+/g, ' ').trim().slice(0, 200)) : '';
    if (!utterance) return;

    const now = Date.now();
    if (now - priv.lastConvAt < config.ai.minIntervalMs) { client.send('conv:error', { reason: 'too fast' }); return; }
    if (state.turns.length >= CONV.turnLimit) { client.send('conv:error', { reason: 'turn limit' }); return; }
    const day = new Date(now).toISOString().slice(0, 10);
    if (priv.convDay !== day) { priv.convDay = day; priv.convTurnsToday = 0; }
    // One budget for every AI conversation a child has in a day, wherever they have it —
    // kept outside the seat, so leaving and joining again does not refill it.
    if (this.aiTurnsLeft(priv) <= 0) {
      client.send('conv:error', { reason: 'daily limit' });
      return;
    }
    priv.lastConvAt = now;
    priv.convTurnsToday += 1;
    this.aiSpend(priv);

    let result;
    try {
      result = await this.tutor.turn({ mission: convMission(topic), history: state.turns, utterance, previousGoals: state.goalsMet });
    } catch (err) {
      log.warn(`[room ${this.roomId}] conv tutor failed:`, err.message);
      client.send('conv:error', { reason: 'ai unavailable' });
      return;
    }
    // The child may have walked out, or started another scene, while the model was thinking.
    if (this.priv.get(client.sessionId) !== priv || priv.conv !== state) return;

    const gained = result.goalsMet.filter((id) => !state.goalsMet.includes(id));
    state.goalsMet = result.goalsMet;
    state.turns.push({ child: utterance, reply: result.reply });
    // 「こう いうと もっと いいよ」は 会話の あいだは 出さず、おわりの まとめで 見せる（その場では ウーピーが 言いなおすだけ）。
    if (result.better && result.better.toLowerCase().replace(/[^a-z]/g, '') !== utterance.toLowerCase().replace(/[^a-z]/g, '')) {
      state.tips = [...(state.tips || []), { said: utterance.slice(0, 120), better: result.better }].slice(-6);
    }

    const xp = gained.length * CONV.reward.aimXp;
    // じゆうな 会話（ゆぴちゃん）は 目あても 正解も ない：記録は 会話と 同じ 1 行（mode 'conv-free'＝はなす の 練習・
    // 英語の 語が 2 つ 以上 あれば 1）。タスクの「答える」には 数えない（コインに つながらない）・XP なし・正答率にも 入れない。
    const spoke = topic.free ? ((utterance.match(/[A-Za-z']+/g) || []).length >= 2 ? 1 : 0) : (gained.length ? 1 : 0);
    this.appendLearning([
      new Date(now).toISOString(), this.classCode, priv.name, `conv:${topic.id}`, topic.free ? 'conv-free' : 'conv',
      utterance.slice(0, 80), spoke, xp, client.sessionId,
    ]);
    if (!topic.free) {
      priv.stats.attempts += 1;
      if (gained.length) priv.stats.correct += 1;
    }
    const level = this.awardXp(client.sessionId, xp, `conv:${topic.id}`);

    const payload = {
      reply: result.reply, hint: result.hint, aimsMet: state.goalsMet, gained,
      turn: state.turns.length, turnLimit: CONV.turnLimit, xp,
      levels: level?.levels || 0, done: false,
      suggestions: result.suggestions?.length ? result.suggestions : convStarters(topic, state.goalsMet),
      replyJa: result.replyJa || '',
      free: !!topic.free,
    };

    // Finishing a scene pays once, the first time, and stops at the day's ceiling. Talking
    // is the point of the island, so the XP for each aim is paid whether or not the coins
    // have run out.
    if (result.complete && !state.done && !topic.free) {
      state.done = true;
      taskBumpKey(priv.tasks, `convdone:${topic.spot}`); this.taskTouch(client.sessionId);
      const left = roomLeft(priv.caps, 'conv', CONV.dailyCoinCap);
      const paid = Math.min(CONV.reward.topicCoins, left);
      if (paid > 0) {
        const entry = applyOp(priv.wallet, { type: 'award', amount: paid, id: `conv:${topic.id}` });
        priv.caps.conv += paid;
        this.store.appendCoin(this.coinRow(client.sessionId, entry));
      }
      const bonus = this.awardXp(client.sessionId, CONV.reward.topicXp, `conv:${topic.id}:done`);
      payload.done = true;
      payload.coins = paid;
      payload.capped = paid < CONV.reward.topicCoins;
      payload.bonusXp = CONV.reward.topicXp;
      payload.levels = (level?.levels || 0) + (bonus?.levels || 0);
      log.info(`[room ${this.roomId}] ${who(priv.name)} finished ${topic.id} in ${state.turns.length} turns`);
    }
    // おわり（ぜんぶ できた・回数の さいご）は まとめ：言えた 文と、もっと よく いう 文（3 つまで）。
    if (payload.done || state.turns.length >= CONV.turnLimit) {
      payload.recap = { said: state.turns.map((t) => t.child).slice(-8), tips: (state.tips || []).slice(-3) };
    }
    payload.wallet = this.walletPayload(client.sessionId).wallet;
    payload.progress = this.progressPayload(client.sessionId);
    client.send('conv:reply', payload);
    this.persist(client.sessionId);
  }

  // ---- 英検の島（5級・4級・3級）------------------------------------------------------

  // Four halls on each island, one per skill, and the hall a child is standing in is the
  // skill they get. The set of five is held here, so what the page knows is one question
  // at a time and never its answer. Everything a child could get wrong on the wire — a
  // hall on another island, a set they walked out of, an answer sent twice — is a named
  // refusal rather than a payment.
  atEikenHall(sessionId, islandId, hallId) {
    const island = EIKEN_ISLANDS.get(islandId);
    if (!island) return false;
    return this.atPlace(sessionId, island, island.spotById.get(hallId));
  }

  eikenSpotPayload(islandId, hallId) {
    const hall = EIKEN_ISLANDS.get(islandId)?.spotById.get(hallId);
    return hall ? { id: hall.id, island: islandId, name: hall.name, ja: hall.ja, skill: hall.skill } : null;
  }

  onEikenStart(client, msg) {
    const priv = this.priv.get(client.sessionId);
    if (!priv) return;
    const island = EIKEN_ISLANDS.get(typeof msg?.island === 'string' ? msg.island : '');
    const hall = island?.spotById.get(typeof msg?.hall === 'string' ? msg.hall : '');
    if (!island || !hall) { client.send('eiken:error', { reason: 'unknown hall' }); return; }
    if (this.islandLocked(client.sessionId, island.id)) { client.send('eiken:error', { reason: 'premium' }); return; }
    if (!this.atEikenHall(client.sessionId, island.id, hall.id)) {
      client.send('eiken:error', { reason: 'too far', spot: this.eikenSpotPayload(island.id, hall.id) });
      return;
    }
    let session;
    // **きびしさはクラスのもの**（`RoomState.eikenLevel`・先生だけが変えられる）。
    // セットを作るときに1回だけ読んで、そのセットの最後まで同じもので採点する。
    // 途中で先生が変えても、いま解いている問題の採点が動かないようにするため。
    try { session = createEikenSet(island.grade, hall.skill, Math.random, this.state.eikenLevel); } catch (err) {
      if (err instanceof EikenError) { client.send('eiken:error', { reason: err.message }); return; }
      throw err;
    }
    session.island = island.id;
    session.hall = hall.id;
    priv.eiken = session;
    client.send('eiken:question', {
      ...eikenPayload(session), island: island.id, hall: hall.id, badge: island.badge, name: hall.name,
      room: roomLeft(priv.caps, 'eiken', EIKEN_CAP),
    });
    log.info(`[room ${this.roomId}] ${who(priv.name)} started a ${island.grade} ${hall.skill} set`);
  }

  onEikenAnswer(client, msg) {
    const priv = this.priv.get(client.sessionId);
    const session = priv?.eiken;
    if (!priv || !session) return;
    // Walking out ends nothing; it just stops the answering until they walk back in.
    if (!this.atEikenHall(client.sessionId, session.island, session.hall)) {
      client.send('eiken:error', { reason: 'too far', spot: this.eikenSpotPayload(session.island, session.hall) });
      return;
    }
    const now = Date.now();
    if (now - priv.lastEikenAt < config.answerMinIntervalMs) { client.send('eiken:error', { reason: 'too fast' }); return; }
    priv.lastEikenAt = now;

    const result = answerEikenSet(session, msg);
    if (!result) return;
    priv.stats.attempts += 1;
    if (result.correct) priv.stats.correct += 1;

    // 話すの 館で 文字を 打った 答えは、コインと「はなす」の 記録には しない（画面に 文が 出ているので 写せる）。
    const eikenTyped = session.skill === 'speaking' && msg?.typed === true;
    const payload = { ...result, island: session.island, hall: session.hall, skill: session.skill, grade: session.grade, typed: eikenTyped };
    const rate = eikenTyped ? { ...eikenReward(session.skill, session.grade), coins: 0 } : eikenReward(session.skill, session.grade);
    if (result.correct) {
      // The coins stop at the day's ceiling; the XP does not, because XP is the record of
      // what a child did and a report that flattens a good afternoon is a worse report.
      const left = roomLeft(priv.caps, 'eiken', EIKEN_CAP);
      const paid = Math.min(rate.coins, left);
      if (paid > 0) {
        const entry = applyOp(priv.wallet, { type: 'award', amount: paid, id: `eiken:${session.grade}:${session.skill}` });
        priv.caps.eiken += paid;
        this.store.appendCoin(this.coinRow(client.sessionId, entry));
      }
      payload.coins = paid;
      payload.capped = paid < rate.coins;
      const level = this.awardXp(client.sessionId, rate.xp, `eiken:${session.grade}:${session.skill}`);
      payload.xp = rate.xp;
      payload.levels = level?.levels || 0;
    }
    // 英検の目安。やさしい判定の答えは数えない（`eiken-ready.js`）。
    // 正解なら、その級の月の正解にも足す（「中学1年生くらいの問題に◯問」のため）。
    if (recordEiken(priv.ready, session.grade, session.skill, result.correct, session.level) && result.correct) {
      bumpMonth(priv.months, { eg: session.grade });
    }
    if (!eikenTyped) this.eikenEvent(client.sessionId, session.grade, session.skill, session.level, result.correct, now);
    this.appendLearning([
      // **どのきびしさで ○ になったのかも残す。** 保護者が読む数字なので、
      // 「やさしい判定で満点」と「きびしい判定で満点」が同じに見えてはいけない。
      new Date(now).toISOString(), this.classCode, priv.name, `eiken:${session.grade}:${session.skill}:${session.level}:${result.index}`, eikenTyped ? 'typed' : session.skill,
      String(result.picked ?? '').slice(0, 80), result.correct ? 1 : 0, result.correct ? rate.xp : 0, client.sessionId,
    ]);

    if (result.done) {
      // タスクは コインでは なく「おわった こと」で 数える（1日の 上限で 0 コインでも すむ）。
      taskBumpKey(priv.tasks, `done:eiken:${session.grade}:${session.skill}`);
      if (result.perfect) taskBumpKey(priv.tasks, 'done:eiken:perfect');
      this.taskTouch(client.sessionId);
      if (result.perfect) {
        const left = roomLeft(priv.caps, 'eiken', EIKEN_CAP);
        const bonus = Math.min(PERFECT_BONUS_COINS, left);
        if (bonus > 0) {
          const entry = applyOp(priv.wallet, { type: 'award', amount: bonus, id: `eiken:${session.grade}:${session.skill}:perfect` });
          priv.caps.eiken += bonus;
          this.store.appendCoin(this.coinRow(client.sessionId, entry));
        }
        payload.perfectBonus = bonus;
      }
      priv.eiken = null;
      log.info(`[room ${this.roomId}] ${who(priv.name)} finished a ${session.grade} ${session.skill} set ${result.score}/${result.total}`);
    }
    payload.progress = this.progressPayload(client.sessionId);
    payload.wallet = this.walletPayload(client.sessionId).wallet;
    payload.room = roomLeft(priv.caps, 'eiken', EIKEN_CAP);
    payload.next = priv.eiken ? eikenPayload(priv.eiken) : null;
    this.persist(client.sessionId);
    client.send('eiken:result', payload);
  }

  onEikenQuit(client) {
    const priv = this.priv.get(client.sessionId);
    if (!priv?.eiken) return;
    priv.eiken = null;
    client.send('eiken:closed', { reason: 'quit' });
  }

  // ---- 面接の間（英検の二次試験の練習） ------------------------------------------------
  //
  // The fifth building on each 英検 island. The four halls ask a child to choose or to
  // build; this one sits them down opposite ウーピー and asks them to speak — the passage
  // read aloud, then questions about it, about a picture, and about themselves.
  //
  // Everything that decides anything is in game/interview.js: which question comes next,
  // whether what the microphone heard is an answer, and what the sitting is worth. What
  // reaches the page is the question it is on and nothing else, and the model answer only
  // ever arrives after the child has answered. ウーピー's manner between questions is a
  // script; the AI, when there is one, writes the comment at the end and marks nothing.

  atInterviewRoom(sessionId, islandId) {
    const island = EIKEN_ISLANDS.get(islandId);
    if (!island) return false;
    return this.atPlace(sessionId, island, island.spotById.get(INTERVIEW_ROOM));
  }

  onInterviewStart(client, msg) {
    const priv = this.priv.get(client.sessionId);
    if (!priv) return;
    const island = EIKEN_ISLANDS.get(typeof msg?.island === 'string' ? msg.island : '');
    if (!island) { client.send('interview:error', { reason: 'unknown island' }); return; }
    if (this.islandLocked(client.sessionId, island.id)) { client.send('interview:error', { reason: 'premium' }); return; }
    if (!this.atInterviewRoom(client.sessionId, island.id)) {
      client.send('interview:error', { reason: 'too far', spot: this.eikenSpotPayload(island.id, INTERVIEW_ROOM) });
      return;
    }
    let session;
    try {
      // 面接も 館と同じ きびしさで採点する（先生がクラスに1つ決めたもの）。
      session = startInterview(island.grade, { avoid: priv.lastInterviewCard, level: this.state.eikenLevel });
    } catch (err) {
      if (err instanceof InterviewError) { client.send('interview:error', { reason: err.message }); return; }
      throw err;
    }
    session.island = island.id;
    priv.interview = session;
    priv.lastInterviewCard = session.cardId;
    client.send('interview:card', {
      ...interviewPayload(session),
      island: island.id,
      badge: island.badge,
      room: roomLeft(priv.caps, 'eiken', EIKEN_CAP),
      opening: session.card.noRead === true
        ? 'Hello! May I have your card, please? ... Thank you. Let\'s begin.'
        : 'Hello! May I have your card, please? ... Thank you. Please read the passage aloud.',
    });
    log.info(`[room ${this.roomId}] ${who(priv.name)} sat down for a ${island.grade} interview (${session.cardId})`);
  }

  async onInterviewSay(client, msg) {
    const priv = this.priv.get(client.sessionId);
    const session = priv?.interview;
    if (!priv || !session) return;
    // Walking out is walking out of an exam: the sitting waits where it is, and nothing
    // more is marked until the child is back in the room.
    if (!this.atInterviewRoom(client.sessionId, session.island)) {
      client.send('interview:error', { reason: 'too far', spot: this.eikenSpotPayload(session.island, INTERVIEW_ROOM) });
      return;
    }
    // 1級の スピーチ（2 分）・準1級の 4 コマ説明は 長いので 2000 字まで。
    const heard = typeof msg?.heard === 'string' ? msg.heard.replace(/\s+/g, ' ').trim().slice(0, 2000) : '';
    if (!heard) { client.send('interview:error', { reason: 'nothing heard' }); return; }
    const now = Date.now();
    if (now - priv.lastInterviewAt < config.answerMinIntervalMs) { client.send('interview:error', { reason: 'too fast' }); return; }
    priv.lastInterviewAt = now;

    const out = interviewStep(session, heard, { now });
    if (!out.ok) {
      priv.interview = null;
      client.send('interview:closed', { reason: out.reason });
      return;
    }
    const level = out.xp ? this.awardXp(client.sessionId, out.xp, `interview:${session.grade}`) : null;
    priv.stats.attempts += 1;
    if (out.correct) priv.stats.correct += 1;
    this.appendLearning([
      new Date(now).toISOString(), this.classCode, priv.name, `interview:${session.grade}:${session.cardId}:${out.kind}`,
      'interview', heard.slice(0, 80), out.correct ? 1 : 0, out.xp || 0, client.sessionId,
    ]);
    client.send('interview:turn', {
      kind: out.kind,
      correct: out.correct,
      close: !!out.close,
      model: out.model || '',
      hint: out.hint || '',
      // ウーピー's line between questions. Written here, not by a model: an examiner says
      // the same few things, and a child should hear them every time.
      line: scriptedLine(out.kind === 'read' ? 'read' : out.done ? 'end' : 'answer', out.correct),
      next: out.next,
      done: out.done,
      xp: out.xp || 0,
      // Nested, not spread: the child's own XP total is also called `xp`, and one of them
      // would quietly overwrite the other.
      progress: this.progressPayload(client.sessionId),
      levels: level?.levels || 0,
    });
    if (!out.done) return;

    // The end of the sitting: the marks, the coins (once, for finishing), and a comment.
    const result = interviewResult(session);
    priv.interview = null;
    taskBumpKey(priv.tasks, `done:interview:${session.grade}`); this.taskTouch(client.sessionId);
    const left = roomLeft(priv.caps, 'eiken', EIKEN_CAP);
    const paid = Math.min(result.coins, left);
    if (paid > 0) {
      priv.caps.eiken += paid;
      const entry = applyOp(priv.wallet, { type: 'award', amount: paid, id: `interview:${session.grade}` });
      this.store.appendCoin(this.coinRow(client.sessionId, entry));
    }
    const done = this.awardXp(client.sessionId, INTERVIEW_XP.finish, `interview:${session.grade}:finish`);
    this.persist(client.sessionId);
    // What to practise, named as a part of the exam rather than as the question itself:
    // "the picture question" is something a child can go and practise, and a sentence of
    // English quoted back at them in the middle of a Japanese one is not.
    const PART = {
      read: { en: 'reading the passage aloud', ja: 'パッセージの 音読' },
      passage: { en: 'the question about the passage', ja: 'パッセージの しつもん' },
      picture: { en: 'the question about the picture', ja: '絵の しつもん' },
      self: { en: 'the question about themselves', ja: '自分のことを 話す しつもん' },
      narrate: { en: 'telling the picture story', ja: '絵の ストーリーを 話す ところ' },
      opinion: { en: 'giving an opinion with a reason', ja: '意見と 理由を 言う しつもん' },
      speech: { en: 'the speech', ja: 'スピーチ' },
    };
    const missed = session.marks.filter((m) => !m.correct).map((m) => PART[m.kind] || PART.passage);
    // 保護者レポート・LINE：面接の 結果（級・できた 数・もう一度 れんしゅう したい ところ）。
    this.robloxEvent(client.sessionId, 'interview', 'eiken', { grade: session.grade, right: result.right, total: result.total, missed: [...new Set(missed.map((p) => p.ja))] });
    let comment = null;
    try {
      // AI の ひとことも 1 日の AI の 回数に 入れる。のこって いなければ 台本の ひとこと（中身は 点から 書くので まちがえない）。
      if (this.aiTurnsLeft(priv) > 0) { this.aiSpend(priv); comment = await this.tutor.comment({ grade: session.grade, right: result.right, total: result.total, missed }); }
      else comment = scriptedComment({ grade: session.grade, right: result.right, total: result.total, missed });
    } catch (err) {
      log.warn(`[room ${this.roomId}] interview comment failed:`, err.message);
    }
    client.send('interview:done', {
      ...result,
      coins: paid,
      capped: paid < result.coins,
      comment: comment || null,
      room: roomLeft(priv.caps, 'eiken', EIKEN_CAP),
      ...this.walletPayload(client.sessionId),
      progress: this.progressPayload(client.sessionId),
      levels: done?.levels || 0,
    });
    log.info(`[room ${this.roomId}] ${who(priv.name)} finished a ${session.grade} interview ${result.right}/${result.total} for ${paid}`);
  }

  onInterviewQuit(client) {
    const priv = this.priv.get(client.sessionId);
    if (!priv?.interview) return;
    priv.interview = null;
    client.send('interview:closed', { reason: 'quit' });
  }

  // ---- まちづくり島 -------------------------------------------------------------

  // Roblox's HousingService kept only the door in the town and built the room when a
  // child walked in. That is what makes this affordable: nothing about a room costs
  // anything until someone is inside it, so the school's size does not matter, only how
  // many children are standing in their rooms right now.
  atTownSpot(sessionId, kind) {
    // メインの島の ブロックや は まちづくり島の ブロック屋と 同じ お店。
    if (kind === 'shop' && this.atMainShop(sessionId, 'block_shop')) return true;
    // メインの島の じぶんの いえ（my_home）は まちづくり島の マイルーム入口（door）と 同じ 戸口。
    if (kind === 'door' && MAIN_HOME && this.atPlace(sessionId, MAIN_HOME.island, MAIN_HOME.spot)) return true;
    return this.atPlace(sessionId, TOWN_ISLAND, TOWN_ISLAND.spotById.get(kind));
  }

  // メインの島の お店（main_island.json の island.spots。kind で引く）に 立っているか。
  atMainShop(sessionId, kind) {
    const spot = STALLS.shops.get(kind);
    return !!spot && this.atPlace(sessionId, STALLS.island, spot);
  }

  townSpotPayload(kind) {
    const s = TOWN_ISLAND.spotById.get(kind);
    return s ? { id: s.id, kind: s.kind, name: s.name, ja: s.ja } : null;
  }

  shopPayload(sessionId) {
    const priv = this.priv.get(sessionId);
    if (!priv) return { blocks: [] };
    return {
      blocks: [...BLOCKS.values()].map((b) => blockPayload(b, priv.bricks.includes(b.id))),
      coins: priv.wallet.coins,
    };
  }

  onBlockBuy(client, msg) { this.buyBlock(client, msg, { channel: 'block', gate: true }); }

  // The shop inside BLOCKWILD: the same shelf of blocks, and the gear — swords, tools,
  // armour, food, torches — priced in U-Speak coins. No doorway to stand in (the child is
  // inside a game they opened from an island), so the only check is the one that matters:
  // the price is paid here, from the wallet this room keeps, before anything is handed over.
  onBwBuy(client, msg) {
    const priv = this.priv.get(client.sessionId);
    if (!priv) return;
    const kind = msg?.kind === 'block' ? 'block' : 'gear';
    if (kind === 'block') { this.buyBlock(client, msg, { channel: 'bw', gate: false }); return; }
    const fail = (reason, extra = {}) => client.send('bw:error', { reason, ...extra });
    const item = GEAR.get(String(msg?.id || ''));
    if (!item) return fail('no such item');
    if (priv.wallet.coins < item.price) return fail('not enough coins', { need: item.price, coins: priv.wallet.coins });
    if (item.price > 0) {
      const entry = applyOp(priv.wallet, { type: 'spend', amount: item.price, id: `bw:${item.id}` });
      this.store.appendCoin(this.coinRow(client.sessionId, entry));
    }
    priv.bwBought = (priv.bwBought || 0) + 1;
    this.persist(client.sessionId);
    // `kind` on the wire says what was bought (gear or block); the gear's own kind (weapon, food…) travels as `category`.
    client.send('bw:bought', { ...gearPayload(item), category: item.kind, kind: 'gear', ...this.walletPayload(client.sessionId) });
    log.info(`[room ${this.roomId}] ${who(priv.name)} bought ${item.id} in BLOCKWILD for ${item.price}`);
  }

  buyBlock(client, msg, { channel, gate }) {
    const priv = this.priv.get(client.sessionId);
    if (!priv) return;
    const fail = (reason, extra = {}) => { client.send(`${channel}:error`, { reason, ...extra }); return false; };
    const block = BLOCKS.get(String(msg?.id || ''));
    if (!block) return fail('no such block');
    // Blocks are bought at the block shop, like everything else is bought where it is —
    // or from the shop inside BLOCKWILD, which has no doorway.
    if (gate && !this.atTownSpot(client.sessionId, 'shop')) return fail('too far', { spot: this.townSpotPayload('shop') });
    if (priv.bricks.includes(block.id)) return fail('already yours');
    if (priv.wallet.coins < block.price) return fail('not enough coins', { need: block.price, coins: priv.wallet.coins });
    // ブロックやの 前（gate）で 買う ときは 英語で たのんだ あとだけ。BLOCKWILD の 中の お店は 前の まま。
    if (gate && !this.takeShopPass(priv, 'block', block.id)) return fail(ENGLISH_FIRST);
    if (block.price > 0) {
      const entry = applyOp(priv.wallet, { type: 'spend', amount: block.price, id: `block:${block.id}` });
      this.store.appendCoin(this.coinRow(client.sessionId, entry));
      if (gate) this.clerkRefund(client.sessionId, 'block', block.price);
    }
    priv.bricks.push(block.id);
    this.persist(client.sessionId);
    // Both doors answer on `block:bought` (the shelf the page keeps is the same one); the
    // in-game shop also hears `bw:bought` so it can say so where the child is looking.
    client.send('block:bought', {
      id: block.id, word: block.word, ja: block.ja,
      ...this.shopPayload(client.sessionId), ...this.walletPayload(client.sessionId),
    });
    if (channel === 'bw') client.send('bw:bought', { kind: 'block', id: block.id, word: block.word, ja: block.ja, price: block.price, ...this.walletPayload(client.sessionId) });
    log.info(`[room ${this.roomId}] ${who(priv.name)} bought the ${block.id} block${channel === 'bw' ? ' (in BLOCKWILD)' : ''}`);
    return true;
  }

  // かぐ屋. Furniture is bought exactly as blocks are - by kind, at the shop that sells
  // it - and what it costs and whether it is yours are decided here.
  propShopPayload(sessionId) {
    const priv = this.priv.get(sessionId);
    if (!priv) return { furniture: [] };
    return {
      // 品は 1000 を こえる：きろくごと 送るのは 前からの 31 だけ。のこりは ページが 同じ 定義（furniture-data.js）から 作る。
      // 値段と もちものを 決めるのは ここ（onPropBuy）の まま。
      furniture: LEGACY_PROP_IDS.map((id) => propPayload(PROPS.get(id), priv.props.includes(id))),
      owned: [...priv.props], total: PROPS.size,
      coins: priv.wallet.coins,
    };
  }

  onPropBuy(client, msg) {
    const priv = this.priv.get(client.sessionId);
    if (!priv) return;
    const fail = (reason, extra = {}) => client.send('prop:error', { reason, ...extra });
    const item = PROPS.get(String(msg?.id || ''));
    if (!item) return fail('no such furniture');
    // かぐ屋の 前か、じぶんの へやの 中（パソコンの オンライン ショップ・2026-11）。ほかの 場所からは 買えない。
    if (!this.atFurnitureShop(client.sessionId) && !this.inRoom(client.sessionId)) return fail('too far', { spot: this.townSpotPayload('furniture') });
    if (priv.props.includes(item.id)) return fail('already yours');
    if (priv.wallet.coins < item.price) return fail('not enough coins', { need: item.price, coins: priv.wallet.coins });
    // かぐ屋の 前では 英語で たのんだ あとだけ。へやの パソコンの ネットショップ（in:room）は ウェブの お店なので 前の まま。
    if (!this.inRoom(client.sessionId) && !this.takeShopPass(priv, 'prop', item.id)) return fail(ENGLISH_FIRST);
    if (item.price > 0) {
      const entry = applyOp(priv.wallet, { type: 'spend', amount: item.price, id: `prop:${item.id}` });
      this.store.appendCoin(this.coinRow(client.sessionId, entry));
    }
    priv.props.push(item.id);
    this.persist(client.sessionId);
    client.send('prop:bought', {
      id: item.id, word: item.word, ja: item.ja, price: item.price,
      ...this.propShopPayload(client.sessionId), ...this.walletPayload(client.sessionId),
    });
    log.info(`[room ${this.roomId}] ${who(priv.name)} bought the ${item.id}`);
    return true;
  }

  // マイルーム. Walking into the doorway is what opens it now - there is no counter to
  // press anything at - so this is asked for the moment a child is at the door.
  onRoomEnter(client) {
    const priv = this.priv.get(client.sessionId);
    if (!priv) return;
    if (!this.atTownSpot(client.sessionId, 'door')) {
      client.send('room:error', { reason: 'too far', spot: this.townSpotPayload('door') });
      return;
    }
    this.settleRoom(client.sessionId);   // 工事が おわって いたら、大きく なった へやに 入る
    client.send('room:state', roomPayload(priv.room, priv.props));
    // できあがりを まだ 言って いなければ、ここで 言う（トースト「いえが ひろく なったよ」）。
    if (priv.room.built) client.send('build:state', this.buildState(client.sessionId));
  }

  // Furniture goes in when the child is inside their own room. Rooms are not shared, so
  // there is nobody else's sofa to stand on.
  // かぐ屋：まちづくり島の かぐ屋の 前、または メインの島の ROYAL HOME の 中（venue.js の space `in:main:furniture`・2026-11：品の まえで 買う）。
  atFurnitureShop(sessionId) {
    return this.atTownSpot(sessionId, 'furniture') || this.state.players.get(sessionId)?.space === 'in:main:furniture';
  }

  inRoom(sessionId) {
    const player = this.state.players.get(sessionId);
    return !!player && player.space === 'in:room';
  }

  onRoomPlace(client, msg) {
    const priv = this.priv.get(client.sessionId);
    if (!priv) return;
    if (!this.inRoom(client.sessionId)) { client.send('room:error', { reason: 'not inside' }); return; }
    let placed;
    try { placed = placeProp(priv.room, priv.props, msg); } catch (err) {
      if (err instanceof TownError) { client.send('room:error', { reason: err.message }); return; }
      throw err;
    }
    this.persist(client.sessionId);
    const room = roomOfTier(priv.room.tier);
    client.send('room:placed', { ...placed, used: priv.room.furniture.length, cap: room.props });
  }

  onRoomRemove(client, msg) {
    const priv = this.priv.get(client.sessionId);
    if (!priv) return;
    if (!this.inRoom(client.sessionId)) { client.send('room:error', { reason: 'not inside' }); return; }
    let gone;
    try { gone = removeProp(priv.room, msg); } catch (err) {
      if (err instanceof TownError) { client.send('room:error', { reason: err.message }); return; }
      throw err;
    }
    this.persist(client.sessionId);
    const room = roomOfTier(priv.room.tier);
    client.send('room:removed', { ...gone, used: priv.room.furniture.length, cap: room.props });
  }

  // ひろば. The square is where blocks are stacked, and the lot inside it is the child's
  // own: everyone builds in the same place, nobody builds through anybody.
  onPlazaEnter(client) {
    const priv = this.priv.get(client.sessionId);
    if (!priv) return;
    if (!this.atTownSpot(client.sessionId, 'plaza')) {
      client.send('plaza:error', { reason: 'too far', spot: this.townSpotPayload('plaza') });
      return;
    }
    client.send('plaza:state', plazaPayload(priv.plaza, priv.bricks));
  }

  inPlaza(sessionId) {
    const player = this.state.players.get(sessionId);
    return !!player && player.space === 'in:plaza';
  }

  onPlazaPlace(client, msg) {
    const priv = this.priv.get(client.sessionId);
    if (!priv) return;
    if (!this.inPlaza(client.sessionId)) { client.send('plaza:error', { reason: 'not inside' }); return; }
    let placed;
    try { placed = placeBlock(priv.plaza, priv.bricks, msg); } catch (err) {
      if (err instanceof TownError) { client.send('plaza:error', { reason: err.message }); return; }
      throw err;
    }
    this.persist(client.sessionId);
    client.send('plaza:placed', { ...placed, used: priv.plaza.blocks.length, cap: PLAZA.cap });
  }

  onPlazaRemove(client, msg) {
    const priv = this.priv.get(client.sessionId);
    if (!priv) return;
    if (!this.inPlaza(client.sessionId)) { client.send('plaza:error', { reason: 'not inside' }); return; }
    let gone;
    try { gone = removeBlock(priv.plaza, msg); } catch (err) {
      if (err instanceof TownError) { client.send('plaza:error', { reason: err.message }); return; }
      throw err;
    }
    this.persist(client.sessionId);
    client.send('plaza:removed', { ...gone, used: priv.plaza.blocks.length, cap: PLAZA.cap });
  }

  // ---- 大工さんの 増築 ------------------------------------------------------------------
  //
  // Roblox called this 引っ越し: a bigger room for a price. 2026-11 から 道は 1 つ：大工さん（メインの島の
  // じぶんの いえの となり）か ふどうさん（まちづくり島）で つぎの 大きさを たのむ → コイン → 工事 1 日 → 大きく なる。
  // きまりは game/town.js（orderBuild / settleBuild）。What is built stays built - a larger room is the same
  // room with more space around it.

  // 工事が おわって いたら へやを 大きく して 保存する。おわった とき true。時計は 回さない＝この 子の へやを さわる たびに 見る。
  settleRoom(sessionId) {
    const priv = this.priv.get(sessionId);
    if (!priv || !settleBuild(priv.room, Date.now())) return false;
    this.persist(sessionId);
    log.info(`[room ${this.roomId}] ${who(priv.name)}'s house grew to tier ${priv.room.tier}`);
    return true;
  }

  // 大工さんの そば（メインの島の じぶんの いえの まわり）か、まちづくり島の ふどうさんの 前。
  atCarpenter(sessionId) {
    if (this.atTownSpot(sessionId, 'agent')) return true;
    const player = this.state.players.get(sessionId);
    if (!player || !MAIN_HOME || player.space !== MAIN_HOME.island.id) return false;
    return Math.hypot(player.x - MAIN_HOME.spot.wx, player.z - MAIN_HOME.spot.wz) <= CARPENTER_REACH;
  }

  // いまの ようす。どこからでも 聞ける（入室の あと・工事が おわる ころに ページが 聞く）。
  // できあがりの しらせ（finished）は 1 回だけ：言ったら しるしを 消す。
  buildState(sessionId, extra = {}) {
    const priv = this.priv.get(sessionId);
    this.settleRoom(sessionId);
    const out = { ...buildPayload(priv.room, Date.now()), coins: priv.wallet.coins, ...extra };
    if (priv.room.built) {
      out.finished = priv.room.built;
      out.room = roomPayload(priv.room, priv.props);
      delete priv.room.built;
      this.persist(sessionId);
    }
    return out;
  }

  onBuildPeek(client) {
    if (!this.priv.get(client.sessionId)) return;
    client.send('build:state', this.buildState(client.sessionId));
  }

  onBuildOrder(client, msg) {
    const priv = this.priv.get(client.sessionId);
    if (!priv) return;
    const fail = (reason, extra = {}) => client.send('build:error', { reason, ...extra });
    if (!this.atCarpenter(client.sessionId)) return fail('too far');
    this.settleRoom(client.sessionId);
    let next;
    try { next = orderBuild(priv.room, { coins: priv.wallet.coins, tier: msg?.tier ?? null, now: Date.now() }); } catch (err) {
      if (!(err instanceof TownError)) throw err;
      const want = nextRoom(priv.room.tier);
      return fail(err.message, err.message === 'not enough coins' ? { need: want?.price || 0, coins: priv.wallet.coins } : {});
    }
    const entry = applyOp(priv.wallet, { type: 'spend', amount: next.price, id: `room:${next.id}` });
    this.store.appendCoin(this.coinRow(client.sessionId, entry));
    this.persist(client.sessionId);
    client.send('build:state', { ...this.buildState(client.sessionId, { ordered: next.tier }), ...this.walletPayload(client.sessionId) });
    log.info(`[room ${this.roomId}] ${who(priv.name)} ordered the ${next.id}`);
  }

  // 前の「ひっこし」（ふどうさんの ボタン）。いまは 大工さんと 同じ たのみかた。古い ページが 送っても 同じ きまり。
  onRoomMove(client) { this.onBuildOrder(client, {}); }

  // ---- 土地島 -------------------------------------------------------------------------
  //
  // The island a child owns: bought at the estate office, visited from the ferry, shown
  // on the board. The page draws the same six cards from land.json; the tier, the price
  // and the coins are decided here (docs/uspeak-land-research.md for why six and why
  // these prices). An island changes nothing about how English is judged or paid.
  // ---- つり島 -------------------------------------------------------------------------------
  // 3つの小屋（いけ・かわ・うみ）が3つのゾーン。立っている小屋がゾーンで、メニューで選ばせない。
  atFwSpot(sessionId, spotId) {
    // メインの島の つり場は 2D の地図の上：立つ場所は無いので、位置では止めない。
    if (spotId === 'main' || isPier(spotId)) return true;
    const spot = FW.spotById.get(spotId);
    return !!spot && this.atPlace(sessionId, FW.island, spot);
  }

  fwPayload(sessionId) {
    const priv = this.priv.get(sessionId);
    // sellLeft：きょう あと うれる コイン（かごの 画面に 出す・うれない ボタンを 止める）。
    return { ...fwState(priv.fw), ...this.walletPayload(sessionId), sellLeft: roomLeft(priv.caps, 'sell', SELL_CAP), sellCap: SELL_CAP };
  }

  onFwOpen(client, msg) {
    const priv = this.priv.get(client.sessionId);
    if (!priv) return;
    const spot = typeof msg?.spot === 'string' ? msg.spot : '';
    if (!FW.spotById.has(spot)) { client.send('fw:error', { reason: 'no such spot' }); return; }
    if (!this.atFwSpot(client.sessionId, spot)) { client.send('fw:error', { reason: 'too far', spot }); return; }
    client.send('fw:state', { spot, zone: FW.spotById.get(spot).zone, ...(isPier(spot) ? { pier: pierInfo(spot) } : {}), ...this.fwPayload(client.sessionId) });
  }

  // さおを投げる ＝ 問題が出る。形式はゾーンごとの重みで抽選、答えはここに残る。
  onFwCast(client, msg) {
    const priv = this.priv.get(client.sessionId);
    if (!priv) return;
    const spot = typeof msg?.spot === 'string' ? msg.spot : '';
    if (!FW.spotById.has(spot)) { client.send('fw:error', { reason: 'no such spot' }); return; }
    if (!this.atFwSpot(client.sessionId, spot)) { client.send('fw:error', { reason: 'too far', spot }); return; }
    // メインの島の 英検の つり場は 級ごとの 問題（game/eiken-pier.js）。
    let q;
    try { q = isPier(spot) ? preparePier(spot, { recent: priv.recent }) : prepareFw(FW.spotById.get(spot).zone, { recent: priv.recent }); }
    catch (err) { if (err instanceof PierError) { client.send('fw:error', { reason: 'no questions', spot }); return; } throw err; }
    q.spot = spot;
    priv.fw.q = q;
    priv.fw.pending = null;
    client.send('fw:ask', q.pier ? { ...fwAsk(q), ...pierInfo(q.pier) } : fwAsk(q));
  }

  onFwAnswer(client, msg) {
    const priv = this.priv.get(client.sessionId);
    if (!priv) return;
    const q = priv.fw.q;
    if (!q || q.id !== msg?.qid) { client.send('fw:error', { reason: 'no question' }); return; }
    if (!this.atFwSpot(client.sessionId, q.spot)) { client.send('fw:error', { reason: 'too far', spot: q.spot }); return; }
    const now = Date.now();
    if (now - (priv.lastFwAt || 0) < config.answerMinIntervalMs) { client.send('fw:error', { reason: 'too fast' }); return; }
    priv.lastFwAt = now;
    const retry = q.attempt >= 2;
    const fast = now - q.askedAt < FW_FAST_MS;
    const result = answerFw(q, msg?.answer);
    const given = String(Array.isArray(msg?.answer) ? msg.answer.join(' ') : (msg?.answer && typeof msg.answer === 'object' ? JSON.stringify(msg.answer) : msg?.answer ?? '')).slice(0, 80);
    const xp = result.correct ? (result.assisted ? Math.ceil(FW_XP / 2) : FW_XP) : 0;
    this.appendLearning([new Date(now).toISOString(), this.classCode, priv.name, `fw:${q.zone}:${q.kind}:${q.word}`, `fw-${q.kind}`, given, result.correct ? 1 : 0, xp, client.sessionId]);
    priv.stats.attempts += 1;
    // Roblox と同じ形の記録。保護者ページ・先生ページでは Roblox の釣りと合算される。
    // 英検の つり場は 級（grade）と 英検の 形か（eiken）も：ロードマップの 単語と 合格見込みが それで すすむ。
    const pierData = q.pier ? { grade: q.grade, pier: q.pier, level: 'EikenPier', ...(q.eiken ? { eiken: true, qbank: q.qbank || undefined } : {}) } : {};
    this.robloxEvent(client.sessionId, 'quiz', 'fishing', { correct: result.correct, ...(q.word ? { word: q.word } : {}), level: 'Fishing', zone: q.zone, format: q.kind, fast, retry, ...pierData }, now);
    const payload = { qid: q.id, zone: q.zone, kind: q.kind, ...result, xp };
    // さいきんの 問題：1 回で 正解 → わすれて よい、まちがえた → 8 問 あとに もう いちど。
    if ((result.correct || result.escaped) && q.rs && q.rk) noteRecent(priv.recent, q.rs, q.rk, result.correct && !retry);
    if (result.correct) {
      priv.stats.correct += 1;
      priv.fw.q = null;
      priv.fw.pending = { zone: q.zone, spot: q.spot, word: q.word, at: now, assisted: !!result.assisted };
      const level = this.awardXp(client.sessionId, xp, `fw:${q.kind}`);
      payload.levels = level?.levels || 0;
      payload.progress = this.progressPayload(client.sessionId);
    } else if (result.escaped) {
      priv.fw.q = null;
    }
    client.send('fw:result', payload);
    this.persist(client.sessionId);
  }

  // タイミングのミニゲームの結果（PERFECT / NICE / おしい）で くじを引く。何が釣れたかはここだけが決める。
  onFwReel(client, msg) {
    const priv = this.priv.get(client.sessionId);
    if (!priv) return;
    const pending = priv.fw.pending;
    if (!pending) { client.send('fw:error', { reason: 'nothing on the line' }); return; }
    if (!this.atFwSpot(client.sessionId, pending.spot)) { client.send('fw:error', { reason: 'too far', spot: pending.spot }); return; }
    priv.fw.pending = null;
    // 答えを 見てからの 正解は いちばん ふつうの くじ（あてずっぽうで レアを ねらえない）。
    const grade = pending.assisted ? 'ok' : (FW_GRADES.includes(msg?.grade) ? msg.grade : 'ok');
    const fish = fwLottery(pending.zone, grade);
    const { first, bonus } = catchFish(priv.fw, fish);
    taskBumpKey(priv.tasks, `fwcatch:${pending.zone}`); this.taskTouch(client.sessionId);
    const payload = { grade, fish: fishPayload(fish), first, coins: 0 };
    if (bonus > 0) {
      // 図鑑の初回：Roblox と同じ fishdex_first。コインが動く所は coinRow 1つなので、Roblox にも届く。
      const entry = applyOp(priv.wallet, { type: 'award', amount: bonus, id: `fishdex_first:${fish.en}` });
      this.store.appendCoin(this.coinRow(client.sessionId, entry));
      payload.coins = bonus;
    }
    this.robloxEvent(client.sessionId, 'catch', 'fishing', { fish: fish.en, rarity: fish.rarity, zone: pending.zone, grade, first }, Date.now());
    client.send('fw:catch', { ...payload, ...this.fwPayload(client.sessionId) });
    this.persist(client.sessionId);
  }

  onFishCast(client, msg) {
    const priv = this.priv.get(client.sessionId);
    if (!priv) return;
    const now = Date.now();
    const zone = FISH_ZONES.find((z) => z.id === msg?.zone);
    const grade = msg?.grade === 'all' || FISH_GRADES.includes(msg?.grade) ? msg.grade : 'all';
    if (!zone || now - (priv.lastFishCastAt || 0) < FISH_CAST_GAP_MS) return;
    const fish = this.pickFish(priv, zone.id, grade);
    priv.lastFishCastAt = now;
    priv.fishCast = { fishId: fish.id, at: now, tries: 0, rs: `fish:${zone.id}` };
    client.send('fish:cast', { fish: fish.id });
  }

  // U-Speak島の つり：魚 ＝ ことば。**レア度は いままでの 重みの まま**（chooseFish と 同じ くじで レア度だけ 引く）、
  // その レア度の 中で さいきん 出して いない 魚を（recent.js）。まちがえた 魚も その レア度が 出た ときだけ もどる
  // （わざと まちがえて レジェンドを また 出す ことは できない）。
  pickFish(priv, zoneId, grade) {
    const pool = FISH.filter((f) => f.zone === zoneId && (grade === 'all' || f.grade === grade));
    const list = pool.length ? pool : FISH.filter((f) => f.zone === zoneId);
    let tierFish;
    try { tierFish = chooseFish(zoneId, pool.length ? grade : 'all'); } catch { tierFish = list[0]; }
    const tier = list.filter((f) => f.rarity === tierFish.rarity);
    return takeRecent(priv.recent, `fish:${zoneId}`, tier.length ? tier : list, (f) => `f:${f.id}`) || tierFish;
  }

  onFwSell(client, msg) {
    const priv = this.priv.get(client.sessionId);
    if (!priv) return;
    const spot = typeof msg?.spot === 'string' ? msg.spot : '';
    if (!FW.spotById.has(spot) || !this.atFwSpot(client.sessionId, spot)) { client.send('fw:error', { reason: 'too far', spot }); return; }
    try {
      // きょうの 上限の のこりの 中で うる（ぜんぶ うるは 入る ぶんだけ。のこりは かごに）。
      const sold = sellFrom(priv.fw, msg?.all ? '*' : String(msg?.en || ''), roomLeft(priv.caps, 'sell', SELL_CAP));
      priv.caps.sell += sold.coins;
      const entry = applyOp(priv.wallet, { type: 'award', amount: sold.coins, id: `fish_sell:${sold.item}` });
      this.store.appendCoin(this.coinRow(client.sessionId, entry));
      // かいとりやで クイズに 正解した 来店：2 わり 高く かいとる（きょうの 上限とは べつ）
      if (spot === 'main') this.clerkSellBonus(client.sessionId, sold.coins);
      client.send('fw:sold', { coins: sold.coins, count: sold.count, item: sold.item, left: sold.left, ...this.fwPayload(client.sessionId) });
      this.persist(client.sessionId);
    } catch (err) {
      if (!(err instanceof FishworldError)) throw err;
      client.send('fw:error', { reason: err.message, sellLeft: roomLeft(priv.caps, 'sell', SELL_CAP) });
    }
  }

  // ✕ で やめる：魚は逃げる（問題も、釣れる寸前の魚も捨てる）。
  // ---- 宿題 ---------------------------------------------------------------------------------------
  async onHwList(client) {
    const priv = this.priv.get(client.sessionId);
    if (!priv) return;
    // えほんの 宿題：くばる 前に もう ✓ だった 本は、ここで「おわり」に する。
    if (this.homework && this.reading) {
      const books = this.readProgress(priv).books || {};
      for (const a of this.homework.forStudent(this.classCode, priv.name)) if (a.book && books[a.book]?.done) await this.homework.markBookDone(this.classCode, priv.name, a.book);
    }
    client.send('hw:list', { items: this.homework ? this.homework.listFor(this.classCode, priv.name) : [] });
    this.payOwedHomework(client);
  }

  // つぎの 1 問を 出す（まだ 答えて いない 問題から 順に）。ぜんぶ 答えて いれば おしまいの まとめ。
  hwNext(client) {
    const priv = this.priv.get(client.sessionId);
    const run = priv?.hw;
    if (!run) return;
    const a = this.homework.get(run.aid);
    if (!a || a.status !== 'published') { priv.hw = null; client.send('hw:error', { reason: 'gone' }); return; }
    const p = this.homework.progressOf(this.classCode, priv.name, a.id);
    // ふつうは まだ 答えて いない 問題。「やりなおす」は × だった 問題（この 回で まだ やって いない もの）。
    const left = a.items.filter((it) => (run.redo ? !p?.answers?.[it.id]?.ok : !p?.answers?.[it.id]) && !run.seen.has(it.id));
    const item = left[0];
    if (!item) {
      priv.hw = null;
      client.send('hw:done', { ...this.homework.summaryOf(a, p), coins: run.coins || 0 });
      this.taskSend(client.sessionId);
      return;
    }
    const fmt = buildHwItem(item, a.items);
    run.q = { id: `hq${Date.now().toString(36)}${(run.n += 1).toString(36)}`, item: item.id, kind: fmt.kind, fmt, attempt: 1, askedAt: Date.now() };
    const done = a.items.filter((it) => p?.answers?.[it.id]).length;
    client.send('hw:ask', { aid: a.id, title: a.title, qid: run.q.id, index: done + 1, total: a.items.length, format: hwPublic(fmt, { attempt: 1 }) });
    this.taskSend(client.sessionId); // 左の カードの「3 / 10」
  }

  // 宿題を ぜんぶ おえた ごほうび（1 つの 宿題に 1 回・HW_DONE_COINS）。**その日の 上限で 0 の ときは「はらった」に しない**
  // ので、つぎの 日に 宿題を ひらくと（hw:list・hw:start）その とき はらう。前は 上限の 日に おえると 二度と もらえなかった。
  async payHomework(sessionId, aid) {
    const priv = this.priv.get(sessionId);
    if (!priv || !this.homework) return 0;
    const p = this.homework.progressOf(this.classCode, priv.name, aid);
    if (!p?.doneAt || p.paid) return 0;
    const paid = Math.min(HW_DONE_COINS, roomLeft(priv.caps, 'homework', HW_CAP));
    if (paid <= 0 || !await this.homework.markPaid(this.classCode, priv.name, aid)) return 0;
    const entry = applyOp(priv.wallet, { type: 'award', amount: paid, id: `homework:${aid}` });
    priv.caps.homework += paid;
    this.store.appendCoin(this.coinRow(sessionId, entry));
    this.persist(sessionId);
    return paid;
  }

  // まだ もらって いない ごほうび（上限の 日に おえた 宿題）を はらう。
  async payOwedHomework(client) {
    const priv = this.priv.get(client.sessionId);
    if (!priv || !this.homework) return;
    let total = 0;
    for (const a of this.homework.forClass(this.classCode)) total += await this.payHomework(client.sessionId, a.id);
    if (total) client.send('wallet', { ...this.walletPayload(client.sessionId), ok: true, reason: 'homework' });
  }

  onHwStart(client, msg) {
    const priv = this.priv.get(client.sessionId);
    if (!priv || !this.homework) return;
    const aid = typeof msg?.aid === 'string' ? msg.aid : '';
    const mine = this.homework.forStudent(this.classCode, priv.name).find((a) => a.id === aid);
    if (!mine) { client.send('hw:error', { reason: 'no such homework' }); return; }
    if (mine.book) { client.send('hw:book', { aid, id: mine.book }); return; } // えほんの 宿題は 本を ひらく（問題は ない）
    priv.hw = { aid, q: null, n: 0, seen: new Set(), coins: 0, redo: !!msg?.redo };
    this.payOwedHomework(client);
    this.hwNext(client);
  }

  async onHwAnswer(client, msg) {
    const priv = this.priv.get(client.sessionId);
    const run = priv?.hw;
    const q = run?.q;
    if (!q || q.id !== msg?.qid) { client.send('hw:error', { reason: 'no question' }); return; }
    const now = Date.now();
    if (now - (priv.lastHwAt || 0) < config.answerMinIntervalMs) { client.send('hw:error', { reason: 'too fast' }); return; }
    priv.lastHwAt = now;
    const a = this.homework.get(run.aid);
    const item = a?.items.find((it) => it.id === q.item);
    if (!item) { priv.hw = null; client.send('hw:error', { reason: 'gone' }); return; }
    const retry = q.attempt >= 2;
    const fast = now - q.askedAt < FW_FAST_MS;
    const result = answerFw(q, msg?.answer);   // つり島と 同じ：1 回目の まちがいは もう 1 回、2 回目は 答えを 見せて つぎへ
    const given = String(Array.isArray(msg?.answer) ? msg.answer.join(' ') : (msg?.answer && typeof msg.answer === 'object' ? JSON.stringify(msg.answer) : msg?.answer ?? '')).slice(0, 80);
    const xp = result.correct ? (result.assisted ? 1 : HW_XP) : 0;
    const word = hwWordOf(item);
    this.appendLearning([new Date(now).toISOString(), this.classCode, priv.name, `hw:${a.id}:${item.id}:${q.kind}${word ? `:${word}` : ''}`, `hw-${q.kind}`, given, result.correct ? 1 : 0, xp, client.sessionId]);
    priv.stats.attempts += 1;
    // 保護者レポート・苦手単語の 復習・先生の /class に のる 形（Roblox と 同じ）。
    this.robloxEvent(client.sessionId, 'quiz', 'homework', { correct: result.correct, ...(word ? { word } : {}), level: 'Homework', homework: a.id, format: q.kind, fast, retry }, now);
    const payload = { qid: q.id, kind: q.kind, ...result, xp };
    if (result.correct || result.escaped) {
      run.q = null;
      if (result.correct) priv.stats.correct += 1;
      // 1 回目で 正解 ＝ ○。答えを 見てからの 正解・2 回 まちがい ＝ ×（もう 1 回 やれば ○ に なる）
      run.seen.add(item.id);
      const rec = await this.homework.record(this.classCode, priv.name, a.id, item.id, result.correct && !result.assisted);
      if (xp) { const level = this.awardXp(client.sessionId, xp, `hw:${q.kind}`); payload.levels = level?.levels || 0; payload.progress = this.progressPayload(client.sessionId); }
      if (rec?.finished) {
        taskBumpKey(priv.tasks, 'homework'); this.taskTouch(client.sessionId);
        run.coins = await this.payHomework(client.sessionId, a.id);
        if (run.coins) Object.assign(payload, this.walletPayload(client.sessionId));
      }
      const p = this.homework.progressOf(this.classCode, priv.name, a.id);
      payload.answered = a.items.filter((it) => p?.answers?.[it.id]).length;
      payload.total = a.items.length;
    }
    client.send('hw:result', payload);
    this.persist(client.sessionId);
  }

  onFwCancel(client) {
    const priv = this.priv.get(client.sessionId);
    if (!priv) return;
    priv.fw.q = null;
    priv.fw.pending = null;
  }

  // ---- メインの島：英単語ハウス ----------------------------------------------------------
  // 10 問のセット。問題と答えは priv.wh にだけあり、ページには 1 問ずつ答えの無い形で送る。
  onWhStart(client, msg) {
    const priv = this.priv.get(client.sessionId);
    if (!priv) return;
    const house = typeof msg?.house === 'string' ? msg.house : '';
    if (!WH_HOUSES[house]) { client.send('wh:error', { reason: 'no such house' }); return; }
    try {
      priv.wh = whStart(house, typeof msg?.level === 'string' ? msg.level : '', { recent: priv.recent });
    } catch (err) {
      if (err instanceof WordHouseError) { client.send('wh:error', { reason: err.message }); return; }
      throw err;
    }
    client.send('wh:ask', whAsk(priv.wh));
  }

  onWhAnswer(client, msg) {
    const priv = this.priv.get(client.sessionId);
    if (!priv) return;
    const set = priv.wh;
    if (!set) { client.send('wh:error', { reason: 'no question' }); return; }
    const now = Date.now();
    if (now - (priv.lastWhAt || 0) < config.answerMinIntervalMs) { client.send('wh:error', { reason: 'too fast' }); return; }
    priv.lastWhAt = now;
    let r;
    try { r = whAnswer(set, msg?.qid, msg?.answer, { now }); } catch (err) {
      if (err instanceof WordHouseError) { client.send('wh:error', { reason: err.message }); return; }
      throw err;
    }
    const given = String(Array.isArray(msg?.answer) ? msg.answer.join(' ') : (msg?.answer && typeof msg.answer === 'object' ? JSON.stringify(msg.answer) : msg?.answer ?? '')).slice(0, 80);
    this.appendLearning([new Date(now).toISOString(), this.classCode, priv.name, `wh:${set.level}:${r.kind}:${r.word}`.slice(0, 160), `wh-${r.kind}`, given, r.correct ? 1 : 0, r.xp || 0, client.sessionId]);
    priv.stats.attempts += 1;
    if (r.correct) priv.stats.correct += 1;
    // Roblox と同じ形：world="hut"、level は SuperEasy / Easy / Medium / Hard。
    this.robloxEvent(client.sessionId, 'quiz', 'hut', { correct: r.correct, word: r.word.slice(0, 80), level: set.level, format: r.kind, fast: r.fast, retry: r.attempt >= 2 }, now);
    // コインは 1 日の上限の中で（XP と記録は上限なし）。全問 1 回で正解なら ボーナスも同じ上限から。
    const pay = (amount, id) => {
      const paid = Math.min(amount, roomLeft(priv.caps, 'wordhouse', WH_CAP));
      if (paid <= 0) return 0;
      const entry = applyOp(priv.wallet, { type: 'award', amount: paid, id });
      priv.caps.wordhouse += paid;
      this.store.appendCoin(this.coinRow(client.sessionId, entry));
      return paid;
    };
    // pic：こたえの 絵（SUPER EASY の 文の 🥛 など）。問題には 入れず、こたえの あとに だけ 見せる。
    const payload = { qid: r.qid, correct: r.correct, retry: !!r.retry, attempt: r.attempt, reveal: r.reveal, diff: r.diff, format: r.format, ...(r.pic ? { pic: r.pic } : {}) };
    payload.coins = r.coins ? pay(r.coins, `wordhouse:${set.level}`) : 0;
    payload.capped = r.coins > 0 && payload.coins < r.coins;
    set.coins += payload.coins;
    if (r.xp) {
      const level = this.awardXp(client.sessionId, r.xp, `wh:${r.kind}`);
      payload.xp = r.xp;
      payload.levels = level?.levels || 0;
    }
    payload.progress = this.progressPayload(client.sessionId);
    // ごほうび：1 回で 正解した 単語が その 物に（wordhouse-gifts.js）。きめるのも 入れるのも 部屋。
    set.gifts ||= [];
    if (r.correct && r.attempt === 1 && r.en) {
      const gift = whGrantWord(priv.whGift, { word: r.en, ja: r.ja, firstTry: true, owned: this.whOwned(priv), now });
      if (gift) { this.whApplyGift(client, priv, gift, set); payload.gift = gift; }
    }
    if (r.done) {
      const bonus = r.done.bonus ? pay(WH_BONUS, `wordhouse_perfect:${set.level}`) : 0;
      // 10 問 ぜんぶ 1 回で 正解：その 家の テーマ家具（1 けん 1 日 1 回）。
      const theme = r.done.bonus ? whGrantBonus(priv.whGift, set.house, { props: priv.props, now }) : null;
      if (theme) this.whApplyGift(client, priv, theme, set);
      payload.done = { ...r.done, bonus, coins: set.coins + bonus, gifts: set.gifts, ...(theme ? { theme } : {}), rarest: whRarest(set.gifts) };
      priv.wh = null;
    } else if (!r.retry) {
      payload.next = whAsk(set);
    }
    client.send('wh:result', { ...payload, ...this.walletPayload(client.sessionId) });
    this.persist(client.sessionId);
  }

  whOwned(priv) { return { props: priv.props, wear: priv.wardrobe, bag: priv.food?.bag || {} }; }
  // ごほうびを 持ち物に 入れて、記録（coins の 表に 0 コインの 行：op=whgift）。
  whApplyGift(client, priv, gift, set) {
    if (gift.kind === 'food') { addToBag(priv.food, gift.id); client.send('food:state', foodPayload(priv.food)); }
    else if (gift.kind === 'prop' && !priv.props.includes(gift.id)) priv.props.push(gift.id);
    else if (gift.kind === 'wear' && !priv.wardrobe.includes(gift.id)) priv.wardrobe.push(gift.id);
    set.gifts.push(gift);
    this.store.appendCoin(this.coinRow(client.sessionId, { op: 'whgift', item: gift.id, quantity: 1, delta: 0, balance: priv.wallet.coins }));
  }

  // ---- メインの島にいた時間（Roblox と同じ session の記録：world="main"）--------------------
  // ---- 持ち物（たべもの・ふく・いえ・ブロック）---------------------------------------------
  // ぜんぶ 持ち主は 部屋。ページは この1つで 並べ、押されたら いつもの 道（food:eat / wear:put / land:enter）で 頼む。
  onBagGet(client) {
    const priv = this.priv.get(client.sessionId);
    if (!priv) return;
    const owned = new Set(priv.wardrobe);
    const worn = new Set(priv.worn);
    client.send('bag:state', {
      food: foodPayload(priv.food),
      wear: {
        slots: WARDROBE.slots,
        items: WARDROBE.items.filter((it) => owned.has(it.id)).map((it) => ({ id: it.id, slot: it.slot, en: it.en, ja: it.ja, colour: it.colour, kind: it.kind, worn: worn.has(it.id) })),
      },
      land: landIslandPayload(priv.land, priv.name),
      blocks: [...BLOCKS.values()].filter((b) => priv.bricks.includes(b.id)).map((b) => blockPayload(b, true)),
      // のりもの：買った じてんしゃ（さいふの owned の うち bikes-data.js に ある もの）。
      bikes: priv.wallet.owned.filter((id) => BIKE_BY_ID[id]).map((id) => { const b = BIKE_BY_ID[id]; return { id: b.id, en: b.en, ja: b.ja, speed: b.speed, price: b.price, riding: priv.bike === b.id }; }),
    });
  }

  // ---- おなかと 屋台（food.js）----------------------------------------------------------
  // 屋台は メインの島に 3 つ。買うときだけ その屋台の前に 立っているかを見る。たべるのは どこでも。
  atStall(sessionId, shop) {
    if (shop === 'bakery') return this.atBakery(sessionId);
    if (shop === 'super') return this.atMainShop(sessionId, 'super_shop');   // メインの島の スーパー（の 中＝in:main:supermarket）
    const stall = STALLS.stalls.get(shop);
    return !!stall && this.atPlace(sessionId, STALLS.island, stall);
  }

  // U-Speak島の Sunny Bakery：中（in:bakery）か、戸口の そば。
  atBakery(sessionId) {
    const p = this.state.players.get(sessionId);
    if (!p) return false;
    if (p.space === BAKERY_DOOR.inside) return true;
    return p.space === BAKERY_DOOR.island && Math.hypot(p.x - BAKERY_DOOR.x, p.z - BAKERY_DOOR.z) <= BAKERY_DOOR.reach;
  }

  onFoodOpen(client, msg) {
    const priv = this.priv.get(client.sessionId);
    if (!priv) return;
    const shop = typeof msg?.shop === 'string' ? msg.shop : '';
    if (!STALLS.stalls.has(shop) && shop !== 'bakery') { client.send('food:error', { reason: 'no such shop' }); return; }
    if (!this.atStall(client.sessionId, shop)) { client.send('food:error', { reason: 'too far' }); return; }
    client.send('food:menu', { ...menuPayload(shop, priv.food), ...foodPayload(priv.food), ...this.walletPayload(client.sessionId) });
  }

  // テーマパークの のりもの：のる たびに コインを はらう。2 度おしで 2 回 とらない（3 秒）。
  onParkRide(client, msg) {
    const priv = this.priv.get(client.sessionId);
    if (!priv) return;
    const id = typeof msg?.id === 'string' ? msg.id : '';
    try {
      const ride = rideOf(id);
      const now = Date.now();
      if (priv.parkRideAt && now - priv.parkRideAt < 3000) throw new ParkError('too fast');
      const entry = applyOp(priv.wallet, { type: 'spend', amount: ride.price, id: `park:${ride.id}` });
      priv.parkRideAt = now;
      this.store.appendCoin(this.coinRow(client.sessionId, entry));
      this.persist(client.sessionId);
      client.send('park:ride:ok', { id: ride.id, price: ride.price, ...this.walletPayload(client.sessionId) });
    } catch (err) {
      if (!(err instanceof ParkError) && !(err instanceof EconomyError)) throw err;
      client.send('park:ride:error', { id, reason: err.message, ...this.walletPayload(client.sessionId) });
    }
  }

  onFoodBuy(client, msg) {
    const priv = this.priv.get(client.sessionId);
    if (!priv) return;
    const shop = typeof msg?.shop === 'string' ? msg.shop : '';
    const id = typeof msg?.id === 'string' ? msg.id : '';
    const qty = Math.max(1, Math.min(ORDER_QTY_MAX, Math.floor(Number(msg?.qty) || 1)));
    if (!this.atStall(client.sessionId, shop)) { client.send('food:error', { reason: 'too far' }); return false; }
    try {
      const it = buyFood(priv.food, shop, id, priv.wallet.coins, qty);
      // 英語で たのんだ あとだけ（order:answer が 正解の ときに 部屋が ここを よぶ）。
      if (!this.takeShopPass(priv, 'food', it.id, qty, shop)) throw new FoodError(ENGLISH_FIRST);
      const entry = applyOp(priv.wallet, { type: 'spend', amount: it.price * qty, id: `food:${it.id}` });
      this.store.appendCoin(this.coinRow(client.sessionId, entry));
      this.clerkRefund(client.sessionId, 'food', it.price * qty, shop);
      for (let i = 0; i < qty; i += 1) addToBag(priv.food, it.id);
      this.persist(client.sessionId);
      client.send('food:bought', { id: it.id, qty, ...foodPayload(priv.food), ...this.walletPayload(client.sessionId) });
      return true;
    } catch (err) {
      if (!(err instanceof FoodError) && !(err instanceof EconomyError)) throw err;
      client.send('food:error', { reason: err.message });
      return false;
    }
  }

  // ---- お店で 英語を つかって 買う（game/shop-order.js）---------------------------------------
  // order:start で 部屋が 問題を つくり（品・数・3 つの 英語。正解の 場所は 部屋だけが もつ）、order:answer で 答えを 見る。
  // 正解なら みじかい 券（priv.shopPass）を 出して、いつもの 買いもの（値段・コイン・持ちもの）を 1 回だけ 通す。
  // ページから 直接 food:buy などを 送っても、券が なければ 'english first' で ことわる。
  takeShopPass(priv, shop, id, qty = 1, stall = '') {
    if (!SHOP_ENGLISH) return true;
    if (this.clerkVisit(priv, shop, stall)) return true;
    const p = priv.shopPass;
    priv.shopPass = null;
    return !!p && p.shop === shop && p.id === id && p.qty === qty && Date.now() <= p.exp;
  }

  // 買えるかを さきに 見て（ここで ことわれば 英語の 問題を 出さない）、問題に つかう 品の 名前を あつめる。
  orderTarget(sessionId, msg) {
    const priv = this.priv.get(sessionId);
    const shop = String(msg?.shop || '');
    const id = typeof msg?.id === 'string' ? msg.id.slice(0, 60) : '';
    const coins = priv.wallet.coins;
    const afford = (price) => { if (coins < price) throw new OrderError('not enough coins'); };
    if (shop === 'food') {
      const stall = typeof msg?.stall === 'string' ? msg.stall : '';
      const s = FOOD_ALL_SHOPS[stall];
      if (!s || (!STALLS.stalls.has(stall) && stall !== 'bakery' && stall !== 'super')) throw new OrderError('no such shop');
      if (!this.atStall(sessionId, stall)) throw new OrderError('too far');
      const it = s.items.find((x) => x.id === id);
      if (!it) throw new OrderError('not sold here');
      // 会話で れんしゅう した 文で 買う 品（クロワッサン）：まだなら たのめない。れんしゅう した 子には その 言いかた（I'd like …）で 出す。
      if (it.learn && !knowsFood(priv.food, it.id)) throw new OrderError('not learned');
      const qty = Math.max(1, Math.min(ORDER_QTY_MAX, Math.floor(Number(msg?.qty) || 1)));
      if ((priv.food.bag[id] || 0) + qty > FOOD_BAG_MAX) throw new OrderError('bag full');
      afford(it.price * qty);
      return { shop, stall, qty, target: foodNoun(it), pool: s.items.map(foodNoun), price: it.price, icon: it.icon, ...(it.learn ? { template: 'like' } : {}) };
    }
    if (shop === 'wear') {
      try { priceOf({ id, owned: priv.wardrobe, coins, level: priv.progress.level }); } catch (err) { if (err instanceof WardrobeError) throw new OrderError(err.message); throw err; }
      const it = WARDROBE.byId.get(id);
      const pool = WARDROBE.items.filter((x) => x.slot === it.slot).map((x) => oneNoun(x.id, x.en, x.ja));
      return { shop, qty: 1, target: oneNoun(it.id, it.en, it.ja), pool, price: it.price, icon: '' };
    }
    if (shop === 'block') {
      const b = BLOCKS.get(id);
      if (!b) throw new OrderError('no such block');
      if (!this.atTownSpot(sessionId, 'shop')) throw new OrderError('too far');
      if (priv.bricks.includes(b.id)) throw new OrderError('already yours');
      afford(b.price);
      const noun = (x) => oneNoun(x.id, `${x.word} block`, `${x.ja}の ブロック`);
      return { shop, qty: 1, target: noun(b), pool: [...BLOCKS.values()].map(noun), price: b.price, icon: '' };
    }
    if (shop === 'prop') {
      const f = PROPS.get(id);
      if (!f) throw new OrderError('no such furniture');
      if (!this.atFurnitureShop(sessionId)) throw new OrderError('too far');
      if (priv.props.includes(f.id)) throw new OrderError('already yours');
      afford(f.price);
      // 1,200 しゅるい いじょう：まぎらわしく ない ように 名前の ちがう 品を いくつか ひろう。
      const all = [...PROPS.values()];
      const pool = [f];
      for (let i = 0; i < 40 && pool.length < 12; i += 1) { const x = all[Math.floor(Math.random() * all.length)]; if (!pool.some((p) => p.word === x.word)) pool.push(x); }
      return { shop, qty: 1, target: oneNoun(f.id, f.word, f.ja), pool: pool.map((x) => oneNoun(x.id, x.word, x.ja)), price: f.price, icon: '' };
    }
    if (shop === 'weapon' || shop === 'bike') {
      const it = SHOP_ITEM_BY_ID[id];
      if (!it || it.kind !== shop) throw new OrderError('unknown item');
      if (priv.wallet.owned.includes(it.id)) throw new OrderError('already owned');
      afford(it.price);
      const nameOf = (x) => (x.kind === 'weapon' ? { en: x.en || legacyWeaponInfo(x.id)?.en || x.id, ja: x.ja || legacyWeaponInfo(x.id)?.ja || x.name } : { en: x.en, ja: x.ja });
      // ぶきは 同じ 形（けん・ゆみ…）の ちがう 素材、じてんしゃは 6 台から。
      const pool = (shop === 'bike' ? BIKES : SHOP_ITEMS.filter((x) => x.kind === 'weapon' && x.style === it.style)).map((x) => oneNoun(x.id, nameOf(x).en, nameOf(x).ja));
      return { shop, qty: 1, target: oneNoun(it.id, nameOf(it).en, nameOf(it).ja), pool, price: it.price, icon: '' };
    }
    throw new OrderError('no such shop');
  }

  // ---- お店の 前の 店員さん（game/clerk.js）---------------------------------------------------
  // clerk:start で クイズ 1 問 → clerk:answer（c＝えらんだ 番号 / skip）→ 来店（priv.clerkVisit・10 分）。
  // 1 回目で 正解なら 2 わり びき（買った あとに もどす）＋ おまけ（その お店で 1 日 1 回）。それ いがいは 定価。
  // 来店の あいだは 品ごとの 英語の 注文（order:*）が いらない（takeShopPass）。
  atClerk(sessionId, spotId) {
    const c = CLERKS[spotId];
    if (!c) return false;
    if (c.channel === 'food') return this.atStall(sessionId, c.stall);
    const spot = STALLS.shops.get(c.kind);
    return !!spot && this.atPlace(sessionId, STALLS.island, spot);
  }

  clerkVisit(priv, channel, stall = '') {
    const v = priv?.clerkVisit;
    if (!v || Date.now() > v.exp || v.channel !== channel) return null;
    if (channel === 'food' && stall && v.stall !== stall) return null;
    return v;
  }

  clerkRefund(sessionId, channel, price, stall = '') {
    const priv = this.priv.get(sessionId);
    const v = this.clerkVisit(priv, channel, stall);
    const back = v ? discountOf(price, v.discount) : 0;
    if (back <= 0) return 0;
    const entry = applyOp(priv.wallet, { type: 'award', amount: Math.min(1000, back), id: `clerk:discount:${channel}` });
    this.store.appendCoin(this.coinRow(sessionId, entry));
    return back;
  }

  clerkSellBonus(sessionId, coins) {
    const priv = this.priv.get(sessionId);
    const v = this.clerkVisit(priv, 'fish');
    const more = v?.sellBonus ? Math.floor(coins * v.sellBonus) : 0;
    if (more <= 0) return 0;
    const entry = applyOp(priv.wallet, { type: 'award', amount: Math.min(1000, more), id: 'clerk:sell_bonus' });
    this.store.appendCoin(this.coinRow(sessionId, entry));
    return more;
  }

  onClerkStart(client, msg) {
    const priv = this.priv.get(client.sessionId);
    if (!priv) return;
    const spot = typeof msg?.spot === 'string' ? msg.spot.slice(0, 40) : '';
    const now = Date.now();
    if (now - (priv.clerkAt || 0) < config.answerMinIntervalMs) { client.send('clerk:error', { spot, reason: 'too fast' }); return; }
    priv.clerkAt = now;
    if (!CLERKS[spot]) { client.send('clerk:error', { spot, reason: 'no such shop' }); return; }
    if (!this.atClerk(client.sessionId, spot)) { client.send('clerk:error', { spot, reason: 'too far' }); return; }
    // もう 来店中（10 分 いない）：クイズは 出さず その まま お店へ
    const v = this.clerkVisit(priv, CLERKS[spot].channel, CLERKS[spot].stall || '');
    if (v && v.spot === spot) { client.send('clerk:ask', { spot, visiting: true, discount: v.discount, sellBonus: v.sellBonus || 0, left: v.exp - now }); return; }
    try {
      const q = makeClerkQuiz(spot, FOOD_SHOPS);
      priv.clerk = { spot, q, tries: 0, at: now };
      client.send('clerk:ask', { spot, ...publicClerkQuiz(q) });
    } catch (err) {
      if (!(err instanceof ClerkError)) throw err;
      client.send('clerk:error', { spot, reason: err.message });
    }
  }

  onClerkAnswer(client, msg) {
    const priv = this.priv.get(client.sessionId);
    if (!priv) return;
    const c = priv.clerk;
    const spot = typeof msg?.spot === 'string' ? msg.spot : '';
    if (!c || c.spot !== spot) { client.send('clerk:error', { spot, reason: 'no quiz' }); return; }
    const now = Date.now();
    if (now - (priv.clerkAnswerAt || 0) < config.answerMinIntervalMs) { client.send('clerk:error', { spot, reason: 'too fast', keep: true }); return; }
    priv.clerkAnswerAt = now;
    const shop = CLERKS[spot];
    const open = (discount) => {
      priv.clerk = null;
      priv.clerkVisit = { spot, channel: shop.channel, stall: shop.stall || '', exp: now + CLERK_VISIT_MS, discount: shop.channel === 'fish' ? 0 : discount, sellBonus: shop.channel === 'fish' && discount > 0 ? CLERK_SELL_BONUS : 0 };
      return priv.clerkVisit;
    };
    if (msg?.skip) {
      const v = open(0);
      client.send('clerk:result', { spot, skipped: true, correct: false, discount: 0, sellBonus: 0, left: v.exp - now });
      return;
    }
    const choice = Number(msg?.c);
    const correct = choice === c.q.correct;
    this.appendLearning([new Date(now).toISOString(), this.classCode, priv.name, `clerk:${spot}:${c.q.word}`, 'reading', String(c.q.options[choice]?.en || '').slice(0, 80), correct ? 1 : 0, 0, client.sessionId]);
    if (!correct) { c.tries += 1; client.send('clerk:result', { spot, correct: false, tries: c.tries }); return; }
    const first = c.tries === 0;
    const v = open(first ? CLERK_DISCOUNT : 0);
    // おまけ：1 回目で 正解・その お店で 1 日 1 回（この クラスの 部屋の あいだ）
    let bonus = null;
    if (first) {
      const day = new Date(now).toISOString().slice(0, 10);
      this.clerkBonusDay ||= new Map();
      const key = `${priv.name}|${spot}`;
      if (this.clerkBonusDay.get(key) !== day) {
        this.clerkBonusDay.set(key, day);
        const id = bonusFood(spot, FOOD_SHOPS);
        const it = Object.values(FOOD_SHOPS).flatMap((x) => x.items).find((x) => x.id === id);
        if (it && (priv.food.bag[id] || 0) < FOOD_BAG_MAX) {
          addToBag(priv.food, id);
          bonus = { food: id, icon: it.icon, en: it.en, ja: it.ja };
        } else {
          const entry = applyOp(priv.wallet, { type: 'award', amount: CLERK_BONUS_COINS, id: 'clerk:bonus' });
          this.store.appendCoin(this.coinRow(client.sessionId, entry));
          bonus = { coins: CLERK_BONUS_COINS };
        }
        this.persist(client.sessionId);
      }
    }
    client.send('clerk:result', {
      spot, correct: true, first, answer: c.q.options[c.q.correct], discount: v.discount, sellBonus: v.sellBonus, bonus, left: v.exp - now,
      ...(bonus?.food ? foodPayload(priv.food) : {}), ...this.walletPayload(client.sessionId),
    });
  }

  onOrderStart(client, msg) {
    const priv = this.priv.get(client.sessionId);
    if (!priv) return;
    const now = Date.now();
    if (now - (priv.orderAt || 0) < config.answerMinIntervalMs) { client.send('order:error', { reason: 'too fast' }); return; }
    priv.orderAt = now;
    try {
      const t = this.orderTarget(client.sessionId, msg);
      priv.order = openOrder({ ...t, now });
      client.send('order:ask', publicOrder(priv.order));
    } catch (err) {
      if (!(err instanceof OrderError)) throw err;
      priv.order = null;
      client.send('order:error', { reason: err.message, shop: String(msg?.shop || '').slice(0, 12), id: typeof msg?.id === 'string' ? msg.id.slice(0, 60) : '' });
    }
  }

  onOrderAnswer(client, msg) {
    const priv = this.priv.get(client.sessionId);
    if (!priv) return;
    const o = priv.order;
    if (!o || typeof msg?.token !== 'string' || msg.token !== o.token) { client.send('order:error', { reason: 'no order' }); return; }
    const now = Date.now();
    if (now - (priv.orderAnswerAt || 0) < config.answerMinIntervalMs) { client.send('order:error', { reason: 'too fast', token: o.token, keep: true }); return; }
    priv.orderAnswerAt = now;
    const heard = typeof msg.heard === 'string' ? msg.heard.slice(0, 200) : undefined;
    let res;
    try { res = answerOrder(o, heard !== undefined ? { heard } : { choice: msg.choice }, now); } catch (err) {
      if (!(err instanceof OrderError)) throw err;
      if (err.message === 'expired') priv.order = null;
      client.send('order:error', { reason: err.message, token: o.token, keep: err.message !== 'expired' });
      return;
    }
    // 学習の きろく：えらんだ＝よむ（shop-pick）、言った＝はなす（shop-say）。コインも XP も ふやさない。
    this.appendLearning([
      new Date(now).toISOString(), this.classCode, priv.name, `shop:${o.shop}:${o.id}`, res.mode,
      String(heard ?? o.choices[Number(msg.choice)]?.en ?? '').slice(0, 80), res.correct ? 1 : 0, 0, client.sessionId,
    ]);
    if (!res.correct) {
      client.send('order:retry', { token: o.token, tries: res.tries, showJa: res.showJa, why: res.why, heard: heard ?? null, say: res.why === 'polite' ? ORDER_POLITE : ORDER_RETRY });
      return;
    }
    priv.order = null;
    priv.shopPass = { shop: o.shop, id: o.id, qty: o.qty, exp: now + PASS_TTL_MS };
    let ok = false;
    try { ok = this.runOrder(client, o) === true; } finally { priv.shopPass = null; }
    if (ok) client.send('order:done', { token: o.token, shop: o.shop, id: o.id, qty: o.qty, total: o.total, said: o.choices[o.correct].en, reply: replyFor(o) });
    else client.send('order:error', { token: o.token, reason: 'failed' });
  }

  // 正解の あと：いつもの 買いものを そのまま 通す（値段・コイン・持ちものの きまりは 前と 同じ 1 か所）。
  runOrder(client, o) {
    switch (o.shop) {
      case 'food': return this.onFoodBuy(client, { shop: o.stall, id: o.id, qty: o.qty });
      case 'wear': return this.onWearBuy(client, { id: o.id });
      case 'block': return this.buyBlock(client, { id: o.id }, { channel: 'block', gate: true });
      case 'prop': return this.onPropBuy(client, { id: o.id });
      case 'weapon': case 'bike': return this.onEconomy(client, { op: 'buy', id: o.id });
      default: return false;
    }
  }

  // キッチンは じぶんの へやの 中・ひろい へや（tier 2）から。ざいりょうを へらして りょうりを かばんへ。コインも XP も うごかない。
  onFoodCook(client, msg) {
    const priv = this.priv.get(client.sessionId);
    if (!priv) return;
    const now = Date.now();
    if (now - (priv.cookAt || 0) < 800) { client.send('food:error', { reason: 'too fast' }); return; }
    priv.cookAt = now;
    if (!this.inRoom(client.sessionId)) { client.send('food:error', { reason: 'no kitchen' }); return; }
    if ((priv.room?.tier || 1) < KITCHEN_TIER) { client.send('food:error', { reason: 'no kitchen' }); return; }
    try {
      const d = cookFood(priv.food, typeof msg?.id === 'string' ? msg.id : '');
      this.persist(client.sessionId);
      client.send('food:cooked', { id: d.id, en: d.en, ja: d.ja, icon: d.icon, ...foodPayload(priv.food) });
    } catch (err) {
      if (!(err instanceof FoodError)) throw err;
      client.send('food:error', { reason: err.message, ...(err.missing ? { missing: err.missing } : {}) });
    }
  }

  onFoodEat(client, msg) {
    const priv = this.priv.get(client.sessionId);
    if (!priv) return;
    try {
      const out = eatFood(priv.food, typeof msg?.id === 'string' ? msg.id : '');
      taskBumpKey(priv.tasks, 'eat'); this.taskTouch(client.sessionId);
      this.persist(client.sessionId);
      client.send('food:ate', { id: out.item.id, gained: Math.round((out.after - out.before) * 100) / 100, ...foodPayload(priv.food) });
    } catch (err) {
      if (!(err instanceof FoodError)) throw err;
      client.send('food:error', { reason: err.message });
    }
  }

  // 住民に たべものを あげる（なかよし）。コインも XP も うごかない。きめるのは food.js の give。
  onFoodGive(client, msg) {
    const priv = this.priv.get(client.sessionId);
    if (!priv) return;
    try {
      const out = giveFood(priv.food, msg?.island, msg?.spot, typeof msg?.id === 'string' ? msg.id : '');
      // 英語の 反応・にがてな ものは へる・たんじょうびに おめでとうを 言えた 日は 5 ばい（villager-talk.js）。
      priv.villagers = priv.villagers || blankVillagers();
      const adj = adjustGift(priv.villagers, priv.food.friends, out.key, out.item.id, out);
      if (adj.points !== undefined) Object.assign(out, { gained: adj.gained, points: adj.points, hearts: adj.hearts, heartUp: adj.heartUp });
      out.reaction = adj.reaction; out.birthday = !!adj.birthday;
      this.persist(client.sessionId);
      const pay = foodPayload(priv.food);   // max は ❤ の 数（おなかの max と まぜない）＝ かばんと なかよしの 表だけ のせる
      client.send('food:gave', { ok: true, key: out.key, id: out.item.id, gained: out.gained, points: out.points, hearts: out.hearts, max: HEARTS_MAX, heartUp: out.heartUp, favourite: out.favourite, left: out.left, reaction: out.reaction, birthday: out.birthday, bag: pay.bag, friends: pay.friends, friendRules: pay.friendRules });
    } catch (err) {
      if (!(err instanceof FoodError)) throw err;
      client.send('food:give:error', { reason: err.message });
    }
  }

  // 住民との まいにちの 会話（villager-talk.js）：住民が 英語で 1 こと → 子どもが 英語で へんじ（えらぶ・マイク）。○ なら 1 日 1 回 ❤ の 点 +1。
  onVillagerAsk(client, msg) {
    const priv = this.priv.get(client.sessionId);
    if (!priv) return;
    const now = Date.now();
    if (now - (priv.vtalkAt || 0) < TALK_GAP_MS) { client.send('vtalk:ask', { ok: false, key: msg?.key, error: 'too fast' }); return; }
    priv.vtalkAt = now;
    priv.villagers = priv.villagers || blankVillagers();
    try {
      const out = askTalk(priv.villagers, priv.food.friends, typeof msg?.key === 'string' ? msg.key : '', priv.name, now);
      priv.vtalk = out;
      client.send('vtalk:ask', { ok: true, ...out.ask, festival: festivalOf(now) });
    } catch (err) {
      if (!(err instanceof VillagerTalkError)) throw err;
      client.send('vtalk:ask', { ok: false, key: msg?.key, error: err.message });
    }
  }

  onVillagerAnswer(client, msg) {
    const priv = this.priv.get(client.sessionId);
    if (!priv) return;
    const t = priv.vtalk;
    const now = Date.now();
    if (!t || t.turn.key !== msg?.key || now - t.turn.at > LESSON_ASK_TTL_MS) { client.send('vtalk:result', { ok: false, key: msg?.key, error: 'not asked' }); return; }
    if (now - (priv.lastAnswerAt || 0) < config.answerMinIntervalMs) { client.send('vtalk:result', { ok: false, key: msg?.key, error: 'too fast' }); return; }
    priv.lastAnswerAt = now;
    try {
      const said = typeof msg.said === 'string' ? msg.said.slice(0, LESSON_MAX_HEARD) : undefined;
      const v = judgeTalk(t.turn, t.line, t.opts, priv.name, { c: msg.c, said, level: this.state.eikenLevel });
      const got = settleTalk(priv.villagers, priv.food.friends, t.turn, t.line, v, now);
      if (v.correct) priv.vtalk = null;
      this.appendLearning([new Date(now).toISOString(), this.classCode, priv.name, `vtalk:${t.turn.key}:${t.turn.id}`, said !== undefined ? 'speaking' : 'conv-reply',
        (said !== undefined ? `said:${v.heard}` : String(msg.c)).slice(0, 80), v.correct ? 1 : 0, 0, client.sessionId]);
      this.persist(client.sessionId);
      const pay = foodPayload(priv.food);
      client.send('vtalk:result', { ok: true, key: t.turn.key, correct: v.correct, close: !!v.close, ...(v.correct ? { pick: v.pick } : {}), ...(said !== undefined ? { heard: v.heard } : {}), ...got, friends: pay.friends, friendRules: pay.friendRules });
    } catch (err) {
      if (!(err instanceof VillagerTalkError)) throw err;
      client.send('vtalk:result', { ok: false, key: msg?.key, error: err.message });
    }
  }

  // なかよしの 住民の いえに あそびに いく（npc-home.js）。❤ が たりて いるかを 見るだけ：コインも XP も うごかない・保存も しない。
  onHomeVisit(client, msg) {
    const priv = this.priv.get(client.sessionId);
    if (!priv) return;
    try {
      const out = visitHome(priv.food, msg?.key);
      client.send('home:visit:ok', { key: out.key, hearts: out.hearts });
    } catch (err) {
      if (!(err instanceof FoodError)) throw err;
      client.send('home:visit:error', { key: typeof msg?.key === 'string' ? msg.key.slice(0, 70) : '', reason: err.message });
    }
  }

  onMainEnter(client) {
    const priv = this.priv.get(client.sessionId);
    if (!priv || priv.main) return;
    priv.main = { since: Date.now(), start: priv.wallet.coins };
  }

  onMainLeave(sessionId) {
    const priv = this.priv.get(sessionId);
    if (!priv?.main) return;
    const seconds = Math.round(Math.min(3 * 3600 * 1000, Date.now() - priv.main.since) / 1000);
    const coinsEarned = Math.max(0, priv.wallet.coins - priv.main.start);
    priv.main = null;
    if (seconds < 3) return;
    this.robloxEvent(sessionId, 'session', 'main', { seconds, coinsEarned, balance: priv.wallet.coins, level: priv.progress.level });
  }

  // Web で起きた学習を Roblox と同じ形で roblox_events に貯める（source=web）。保護者ページ・
  // 先生ページの指標は Roblox の記録と合算される。鍵が無くても貯める（記録は消さないので）。
  // 英検の 形の 問題の 答えを、Roblox と 同じ 記録にも（ロードマップの 英検の 見込み・保護者レポート）。
  // 話すは 'speak' の 記録が 別に ある。やさしい 判定（2 たく・言いかえ）は 見込みの 根拠に しない ので 書かない。
  eikenEvent(sessionId, grade, skill, level, correct, now = Date.now()) {
    if (skill === 'speaking' || level === 'easy') return;
    const format = skill === 'listening' ? 'listen' : skill === 'writing' ? 'order' : 'mc';
    this.robloxEvent(sessionId, 'quiz', 'eiken', { correct: !!correct, grade, skill, level: `eiken-${level || 'normal'}`, format, eiken: true }, now);
  }

  robloxEvent(sessionId, type, world, data, now = Date.now()) {
    const priv = this.priv.get(sessionId);
    if (!priv || !this.store.appendRobloxEvents) return;
    const username = this.roblox?.usernameFor ? this.roblox.usernameFor(this.classCode, priv.name) : priv.name;
    this.fwSeq = (this.fwSeq || 0) + 1;
    try {
      this.store.appendRobloxEvents([{
        id: `web-${sessionId}-${now.toString(36)}-${this.fwSeq.toString(36)}`, ts: now, type, world, place_id: 'web',
        username, user_id: '', class_code: this.classCode, data_json: JSON.stringify({ ...data, source: 'web' }), received_at: new Date(now).toISOString(), source: 'web',
      }]);
    } catch (err) { log.warn(`[room ${this.roomId}] roblox event failed:`, err.message); }
  }

  atLandSpot(sessionId, spotId) {
    // メインの島の いえの おみせ は 土地島の ふどうさんと 同じ お店。
    if (spotId === 'office' && this.atMainShop(sessionId, 'land_shop')) return true;
    return this.atPlace(sessionId, LAND_ISLAND, LAND.spotById.get(spotId));
  }

  landSpotPayload(spotId) {
    const s = LAND.spotById.get(spotId);
    return s ? { id: s.id, kind: s.kind, name: s.name, en: s.en } : null;
  }

  onLandOpen(client) {
    const priv = this.priv.get(client.sessionId);
    if (!priv) return;
    if (!this.atLandSpot(client.sessionId, 'office')) { client.send('land:error', { reason: 'too far', spot: this.landSpotPayload('office') }); return; }
    client.send('land:state', { ...landPayload(priv.land), ...this.walletPayload(client.sessionId) });
  }

  // The next step, in order, in the look the child picked, for the step's price. The page
  // asked with a button that showed exactly this price, read from the same file; the
  // charge still happens only here.
  onLandBuy(client, msg) {
    const priv = this.priv.get(client.sessionId);
    if (!priv) return;
    const fail = (reason, extra = {}) => client.send('land:error', { reason, ...extra });
    if (!this.atLandSpot(client.sessionId, 'office')) return fail('too far', { spot: this.landSpotPayload('office') });
    let deal;
    try { deal = landPriceOfNext(priv.land, priv.wallet.coins, typeof msg?.look === 'string' ? msg.look : ''); } catch (err) {
      if (!(err instanceof LandError)) throw err;
      return fail(err.message, { coins: priv.wallet.coins });
    }
    const entry = applyOp(priv.wallet, { type: 'spend', amount: deal.price, id: `land:${deal.look.id}` });
    this.store.appendCoin(this.coinRow(client.sessionId, entry));
    this.clerkRefund(client.sessionId, 'land', deal.price);
    priv.land.tier = deal.tier.tier;
    priv.land.look = deal.look.id;
    this.persist(client.sessionId);
    client.send('land:bought', { ...landPayload(priv.land), ...this.walletPayload(client.sessionId) });
    log.info(`[room ${this.roomId}] ${who(priv.name)} bought the ${deal.look.id} island (step ${deal.tier.tier})`);
  }

  // Another look of the step already owned (もようがえ), for a fraction of its price.
  onLandRestyle(client, msg) {
    const priv = this.priv.get(client.sessionId);
    if (!priv) return;
    const fail = (reason, extra = {}) => client.send('land:error', { reason, ...extra });
    if (!this.atLandSpot(client.sessionId, 'office')) return fail('too far', { spot: this.landSpotPayload('office') });
    let deal;
    try { deal = landPriceOfRestyle(priv.land, priv.wallet.coins, typeof msg?.look === 'string' ? msg.look : ''); } catch (err) {
      if (!(err instanceof LandError)) throw err;
      return fail(err.message, { coins: priv.wallet.coins });
    }
    const entry = applyOp(priv.wallet, { type: 'spend', amount: deal.price, id: `land:restyle:${deal.look.id}` });
    this.store.appendCoin(this.coinRow(client.sessionId, entry));
    this.clerkRefund(client.sessionId, 'land', deal.price);
    priv.land.look = deal.look.id;
    this.persist(client.sessionId);
    client.send('land:bought', { ...landPayload(priv.land), restyled: true, ...this.walletPayload(client.sessionId) });
    log.info(`[room ${this.roomId}] ${who(priv.name)} restyled their island to ${deal.look.id}`);
  }

  // Walking onto the ferry is walking onto the island: the page builds it from this.
  onLandEnter(client, msg) {
    const priv = this.priv.get(client.sessionId);
    if (!priv) return;
    // 持ち物の「いえ」から：じぶんの しまへ 行くだけ（見るだけの場所なので どこからでも よい）。
    const fromBag = msg?.from === 'bag';
    if (!fromBag && !this.atLandSpot(client.sessionId, 'ferry')) { client.send('land:error', { reason: 'too far', spot: this.landSpotPayload('ferry') }); return; }
    const isle = landIslandPayload(priv.land, priv.name);
    if (!isle) { client.send('land:error', { reason: 'no island' }); return; }
    client.send('land:island', isle);
  }

  // A classmate's island, to sail to from the board. What is handed over is only what
  // the board already shows (step, look, name): nothing private, nothing to change.
  onLandVisit(client, msg) {
    const priv = this.priv.get(client.sessionId);
    if (!priv) return;
    if (!this.atLandSpot(client.sessionId, 'board')) { client.send('land:error', { reason: 'too far', spot: this.landSpotPayload('board') }); return; }
    const name = typeof msg?.name === 'string' ? msg.name.trim().slice(0, 32) : '';
    let land = null; let found = false;
    for (const [id, p] of this.priv) {
      const player = this.state.players.get(id);
      if (!player || player.role === 'teacher' || p.name !== name) continue;
      land = p.land; found = true; break;
    }
    if (!found) {
      let records = [];
      try { records = this.store.listClass?.(this.classCode) || []; } catch (err) { log.warn(`[room ${this.roomId}] listClass failed:`, err.message); }
      const r = records.find((x) => x.name === name && x.role !== 'teacher');
      if (r) { land = sanitizeLand(parseJson(r.land_json, null)); found = true; }
    }
    if (!found) { client.send('land:error', { reason: 'no such child' }); return; }
    const isle = landIslandPayload(land, name);
    if (!isle) { client.send('land:error', { reason: 'no island', name }); return; }
    client.send('land:island', { ...isle, visiting: name !== priv.name });
  }

  // Everyone's islands, by name — not by tier. A class board that sorts children by
  // what they could afford is a thing a parent should never see (docs/uspeak-retention.md).
  onLandBoard(client) {
    const priv = this.priv.get(client.sessionId);
    if (!priv) return;
    if (!this.atLandSpot(client.sessionId, 'board')) { client.send('land:error', { reason: 'too far', spot: this.landSpotPayload('board') }); return; }
    const rows = new Map();
    let records = [];
    try { records = this.store.listClass?.(this.classCode) || []; } catch (err) { log.warn(`[room ${this.roomId}] listClass failed:`, err.message); }
    for (const r of records) {
      if (r.role === 'teacher') continue;
      const l = sanitizeLand(parseJson(r.land_json, null));
      rows.set(r.name, { name: r.name, tier: l.tier, look: l.look });
    }
    for (const [id, p] of this.priv) {
      const player = this.state.players.get(id);
      if (!player || player.role === 'teacher') continue;
      rows.set(p.name, { name: p.name, tier: p.land.tier, look: p.land.look });
    }
    const all = [...rows.values()].sort((a, b) => a.name.localeCompare(b.name, 'ja'));
    client.send('land:board', { rows: all, owners: all.filter((r) => r.tier > 0).length, me: { name: priv.name, tier: priv.land.tier, look: priv.land.look } });
  }

  // ---- のりもの島 ---------------------------------------------------------------

  // Roblox's VehicleGate. Each vehicle is bought at its own gate, so the island is
  // walked rather than scrolled, and the level and the coins are checked here — the page
  // shows a gold sign, it does not decide what it means.
  atRideSpot(sessionId, spotId) {
    return this.atPlace(sessionId, RIDE_ISLAND, RIDE_ISLAND.spotById.get(spotId));
  }

  rideSpotPayload(spotId) {
    const s = RIDE_ISLAND.spotById.get(spotId);
    return s ? { id: s.id, kind: s.kind, name: s.name, ja: s.ja, vehicle: s.vehicle || '' } : null;
  }

  garagePayload(sessionId) {
    const priv = this.priv.get(sessionId);
    if (!priv) return { vehicles: [], riding: '' };
    const level = priv.progress.level;
    const coins = priv.wallet.coins;
    return {
      vehicles: RIDE.order.map((id) => vehiclePayload(RIDE.vehicles.get(id), {
        owned: priv.garage.includes(id), riding: priv.riding === id, level, coins,
      })),
      riding: priv.riding,
      best: priv.lapBest,
      room: roomLeft(priv.caps, 'course', COURSE_CAP),
    };
  }

  onRideBuy(client, msg) {
    const priv = this.priv.get(client.sessionId);
    if (!priv) return;
    const fail = (reason, extra = {}) => client.send('ride:error', { reason, ...extra });
    const vehicle = RIDE.vehicles.get(String(msg?.id || ''));
    if (!vehicle) return fail('no such vehicle');
    const gate = [...RIDE_ISLAND.spotById.values()].find((sp) => sp.vehicle === vehicle.id);
    // Every vehicle is bought where it stands, at its own gate.
    if (!this.atRideSpot(client.sessionId, gate.id)) return fail('too far', { spot: this.rideSpotPayload(gate.id) });
    if (priv.garage.includes(vehicle.id)) return fail('already yours');
    if (priv.progress.level < vehicle.level) return fail('level too low', { need: vehicle.level, level: priv.progress.level });
    if (priv.wallet.coins < vehicle.price) return fail('not enough coins', { need: vehicle.price, coins: priv.wallet.coins });
    const entry = applyOp(priv.wallet, { type: 'spend', amount: vehicle.price, id: `ride:${vehicle.id}` });
    this.store.appendCoin(this.coinRow(client.sessionId, entry));
    priv.garage.push(vehicle.id);
    priv.riding = vehicle.id;     // a child who just bought one is on it
    this.persist(client.sessionId);
    client.send('ride:bought', {
      id: vehicle.id, name: vehicle.name, word: vehicle.word, ja: vehicle.ja,
      ...this.garagePayload(client.sessionId), ...this.walletPayload(client.sessionId),
    });
    log.info(`[room ${this.roomId}] ${who(priv.name)} bought the ${vehicle.id} for ${vehicle.price}`);
  }

  onRideEquip(client, msg) {
    const priv = this.priv.get(client.sessionId);
    if (!priv) return;
    const id = String(msg?.id || '');
    if (id && !priv.garage.includes(id)) { client.send('ride:error', { reason: 'not yours' }); return; }
    priv.riding = id;
    // Getting off mid-lap ends the lap: the course is driven, not walked.
    if (!id && priv.lap) priv.lap = null;
    this.persist(client.sessionId);
    client.send('ride:garage', this.garagePayload(client.sessionId));
  }

  // ---- レース ---------------------------------------------------------------------------
  //
  // A circuit, three laps, and whoever else on the island got on the grid. One race per
  // class at a time: children who walk up while it is on the grid join it, and children
  // who walk up after the lights are told to wait for the next one. Rivals fill the field
  // for a child racing alone.
  //
  // The room's job here is the same as everywhere else: it checks that the child is
  // actually standing at the checkpoint they claim, and game/race.js decides the rest.
  raceBroadcast(type, payload) {
    for (const id of this.race?.racers.keys() || []) {
      this.clients.find((c) => c.sessionId === id)?.send(type, payload);
    }
  }

  raceRow(now = Date.now()) {
    return { phase: this.race.phase, laps: LAPS, standings: standings(this.race, now), in: this.race.racers.size };
  }

  onRaceJoin(client) {
    const priv = this.priv.get(client.sessionId);
    if (!priv) return;
    const fail = (reason, extra = {}) => client.send('race:error', { reason, ...extra });
    if (!this.atRideSpot(client.sessionId, RIDE_ISLAND.start.id)) {
      return fail('too far', { spot: this.rideSpotPayload(RIDE_ISLAND.start.id) });
    }
    if (!priv.riding) return fail('on foot');
    const now = Date.now();
    // A finished race is yesterday's: the next child to walk up opens a new grid.
    if (!this.race || this.race.phase === 'done') this.race = createRace({ classCode: this.classCode, now });
    const out = joinRace(this.race, {
      id: client.sessionId, name: priv.name, vehicle: priv.riding, speed: RIDE.vehicles.get(priv.riding)?.speed || 1,
    }, now);
    if (!out.ok) return fail(out.reason === 'grid is full' ? 'grid full' : 'race running');
    const place = (COURSE.grid || [])[this.race.racers.size - 1] || COURSE.grid[0];
    client.send('race:grid', {
      ...coursePayload(),
      you: { grid: place, vehicle: priv.riding, place: this.race.racers.size },
      opensIn: Math.max(0, GRID_MS - (now - this.race.openedAt)),
      max: MAX_RACERS,
      ...this.raceRow(now),
    });
    this.raceBroadcast('race:field', this.raceRow(now));
    log.info(`[room ${this.roomId}] ${who(priv.name)} is on the grid (${this.race.racers.size} racing)`);
  }

  onRaceLeave(client, reason = 'left') {
    if (!this.race?.racers.has(client.sessionId)) return;
    leaveRace(this.race, client.sessionId);
    client.send('race:closed', { reason });
    this.raceBroadcast('race:field', this.raceRow());
  }

  onRaceGate(client, msg) {
    const priv = this.priv.get(client.sessionId);
    const player = this.state.players.get(client.sessionId);
    if (!priv || !player || !this.race) return;
    const fail = (reason, extra = {}) => client.send('race:error', { reason, ...extra });
    if (!this.race.racers.has(client.sessionId)) return fail('not racing');
    if (!priv.riding) { this.onRaceLeave(client, 'on foot'); return fail('on foot'); }
    const gate = COURSE.gateById.get(String(msg?.id || ''));
    if (!gate) return fail('no such checkpoint');
    if (player.space !== RIDE_ISLAND.id) return fail('elsewhere');
    // The one thing a page cannot be trusted about: where the kart is.
    if (Math.hypot(player.x - gate.wx, player.z - gate.wz) > COURSE.reach + SPOT_SLACK) return fail('too far');

    const out = crossCheckpoint(this.race, client.sessionId, gate.id, Date.now());
    if (!out.ok) return fail(out.reason, { want: out.want || '' });
    client.send('race:gate', {
      id: gate.id, word: gate.word, ja: gate.ja, order: gate.order, of: COURSE.gates.length,
      next: out.next, lap: out.lap, completed: out.completed || 0, laps: LAPS,
      lapDone: !!out.lapDone, lapMs: out.lapMs || 0, done: !!out.done,
    });
    if (out.done) this.finishRacer(client, out.place);
    this.raceBroadcast('race:field', this.raceRow());
  }

  // An item box, and the English that opens it. The box is only worth something to a child
  // who answers, which is the same bargain the arena makes: the speed comes from the words.
  // カートの 📦：絵（と 日本語）→ 英語 3 つ。**絵が 問題**なので、まちがいは 同じ なかま（どうぶつ・たべもの…）から
  // （前は ちがう なかまから で、🥛 と dog・car なら 英語を 読まなくても えらべた）。ことばは さいきん 出して いない もの（recent.js）。
  boxQuiz(priv) {
    const word = takeRecent(priv.recent, 'box', WORDS, (w) => `w:${w.en}`);
    const same = WORDS.filter((w) => w.en !== word.en && w.group === word.group);
    const bag = (same.length >= 2 ? same : WORDS.filter((w) => w.en !== word.en)).slice();
    const choices = [word.en];
    while (choices.length < 3 && bag.length) {
      const [w] = bag.splice(Math.floor(Math.random() * bag.length), 1);
      if (!choices.includes(w.en)) choices.push(w.en);
    }
    for (let i = choices.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [choices[i], choices[j]] = [choices[j], choices[i]];
    }
    return { word, choices };
  }

  onRaceItem(client, msg) {
    const priv = this.priv.get(client.sessionId);
    const player = this.state.players.get(client.sessionId);
    if (!priv || !player || !this.race?.racers.has(client.sessionId)) return;
    const racer = this.race.racers.get(client.sessionId);
    const fail = (reason) => client.send('race:error', { reason });
    if (this.race.phase !== 'running' || racer.finishedAt) return fail('not started');

    // Picking one up: the box has to be one of the boxes, and the kart has to be at it.
    if (msg?.at !== undefined) {
      const box = (COURSE.items || [])[Number(msg.at)];
      if (!box) return fail('no such box');
      const wx = RIDE_ISLAND.x + box.x;
      const wz = RIDE_ISLAND.z + box.z;
      if (Math.hypot(player.x - wx, player.z - wz) > COURSE.reach + SPOT_SLACK) return fail('too far');
      const now = Date.now();
      if (now - (priv.lastItemAt || 0) < 1200) return fail('too fast');
      priv.lastItemAt = now;
      // Shuffled here, answered here: the page is told three words and no more.
      const { word, choices } = this.boxQuiz(priv);
      racer.item = { answer: word.en, at: now, box: Number(msg.at) };
      client.send('race:box', { ja: word.ja, emoji: word.emoji || '', choices, ms: 6000 });
      return;
    }

    // Answering it.
    const item = racer.item;
    if (!item) return fail('no box');
    racer.item = null;
    const picked = typeof msg?.pick === 'string' ? msg.pick : '';
    const right = picked === item.answer;
    noteRecent(priv.recent, 'box', `w:${item.answer}`, right);
    if (right) {
      racer.boosts += 1;
      racer.items += 1;
      this.awardXp(client.sessionId, itemXp(), 'race:item');
    }
    this.appendLearning([
      new Date().toISOString(), this.classCode, priv.name, `race:item:${item.answer}`, 'race',
      picked.slice(0, 40), right ? 1 : 0, right ? itemXp() : 0, client.sessionId,
    ]);
    priv.stats.attempts += 1;
    if (right) priv.stats.correct += 1;
    client.send('race:boost', { ok: right, answer: item.answer, xp: right ? itemXp() : 0, progress: this.progressPayload(client.sessionId) });
  }

  finishRacer(client, place) {
    const priv = this.priv.get(client.sessionId);
    const racer = this.race.racers.get(client.sessionId);
    if (!priv || !racer) return;
    const prize = prizeFor(place, true);
    const left = roomLeft(priv.caps, 'course', COURSE_CAP);
    const paid = Math.min(prize.coins, left);
    if (paid > 0) {
      priv.caps.course += paid;
      const entry = applyOp(priv.wallet, { type: 'award', amount: paid, id: `race:${place}` });
      this.store.appendCoin(this.coinRow(client.sessionId, entry));
    }
    const best = racer.best;
    if (!priv.lapBest || (best && best < priv.lapBest)) priv.lapBest = best;
    const level = this.awardXp(client.sessionId, prize.xp, `race:${place}`);
    this.persist(client.sessionId);
    client.send('race:finished', {
      place, laps: racer.laps, best, bestMs: priv.lapBest, boosts: racer.boosts, items: racer.items,
      coins: paid, xp: prize.xp, capped: paid < prize.coins, room: roomLeft(priv.caps, 'course', COURSE_CAP),
      standings: standings(this.race), ...this.walletPayload(client.sessionId),
      progress: this.progressPayload(client.sessionId), levels: level?.levels || 0,
    });
    log.info(`[room ${this.roomId}] ${who(priv.name)} finished ${place}${['st', 'nd', 'rd'][place - 1] || 'th'} (best lap ${(best / 1000).toFixed(1)}s)`);
  }

  // Called once a second from the room's own tick: the lights, the running order, and the
  // end of a race nobody finished.
  tickRace(now = Date.now()) {
    const race = this.race;
    if (!race || race.phase === 'done') return;
    // Anyone who walked off the island, or off their vehicle, is out of the race.
    for (const id of [...race.racers.keys()]) {
      const player = this.state.players.get(id);
      const priv = this.priv.get(id);
      if (!player?.connected || !priv?.riding || player.space !== RIDE_ISLAND.id) {
        leaveRace(race, id);
        this.clients.find((c) => c.sessionId === id)?.send('race:closed', { reason: 'left the island' });
      }
    }
    if (!race.racers.size) { race.phase = 'done'; return; }
    if (maybeStart(race, now)) this.raceBroadcast('race:lights', { startsAt: race.startsAt, in: race.startsAt - now, ...this.raceRow(now) });
    if (beginIfDue(race, now)) this.raceBroadcast('race:go', { startedAt: race.startedAt, ...this.raceRow(now) });
    if (race.phase === 'running') {
      this.raceBroadcast('race:field', this.raceRow(now));
      if (raceOver(race, now)) {
        race.phase = 'done';
        race.endedAt = now;
        // Whoever ran out of time still drove: they are paid for having been in the race.
        for (const racer of race.racers.values()) {
          if (racer.finishedAt) continue;
          const client = this.clients.find((c) => c.sessionId === racer.id);
          const prize = prizeFor(0, false);
          const priv = this.priv.get(racer.id);
          if (client && priv) {
            const left = roomLeft(priv.caps, 'course', COURSE_CAP);
            const paid = Math.min(prize.coins, left);
            if (paid > 0) {
              priv.caps.course += paid;
              const entry = applyOp(priv.wallet, { type: 'award', amount: paid, id: 'race:dnf' });
              this.store.appendCoin(this.coinRow(racer.id, entry));
            }
            this.awardXp(racer.id, prize.xp, 'race:dnf');
            client.send('race:finished', {
              place: 0, laps: racer.laps, best: racer.best, coins: paid, xp: prize.xp,
              standings: standings(race, now), ...this.walletPayload(racer.id),
              progress: this.progressPayload(racer.id), levels: 0,
            });
          }
        }
        this.raceBroadcast('race:over', { standings: standings(race, now) });
      }
    }
  }

  // ---- the grand prix ------------------------------------------------------------
  //
  // A different thing from the island circuit above. のりもの島's race is a lap of the
  // island a child drives in the island's own world; the grand prix is a game of its own —
  // its own circuit, its own scene, its own five rivals — that the start line opens.
  //
  // What that costs the room is a faster clock. The rivals are driven here, with the
  // child's own physics, so the class is racing one ミドリ rather than twelve local copies
  // of her who all disagree; and the page has to be told where she is often enough to draw
  // her smoothly. So a grand prix runs its own 10 Hz interval — the same rate the room
  // patches positions at — and that interval exists only while a race does.
  gpBroadcast(type, payload) {
    for (const id of this.gp?.racers.keys() || []) {
      this.clients.find((c) => c.sessionId === id)?.send(type, payload);
    }
  }

  gpRow(now = Date.now()) {
    return { phase: this.gp.phase, laps: this.gp.laps, standings: gpStandings(this.gp), in: this.gp.racers.size, now };
  }

  // The 10 Hz clock, started when a grid opens and stopped when the race is over. A room
  // with no grand prix in it does no work for one.
  //
  // A plain timer, not this.clock. Colyseus only advances room.clock inside the simulation
  // interval, and this room's is once a second — so clock.setInterval(…, 100) fires once a
  // second, which is not 10 Hz and is not a race. gp.js sub-steps its drivers so a late or
  // sparse tick still drives the same race; this is only about how often the class is told
  // where the rivals are.
  gpClockOn() {
    if (this.gpTimer) return;
    this.gpTimer = setInterval(() => this.tickGrandPrix(), GP_TICK_MS);
  }

  gpClockOff() {
    if (this.gpTimer) clearInterval(this.gpTimer);
    this.gpTimer = null;
  }

  onGpJoin(client) {
    const priv = this.priv.get(client.sessionId);
    if (!priv) return;
    const fail = (reason, extra = {}) => client.send('gp:error', { reason, ...extra });
    // The way in is the start line on のりもの島, on a kart. Everything after that happens
    // in the grand prix's own world, where the room cannot see the child — which is why
    // every claim it accepts from there carries a position on the circuit.
    if (!this.atRideSpot(client.sessionId, RIDE_ISLAND.start.id)) {
      return fail('too far', { spot: this.rideSpotPayload(RIDE_ISLAND.start.id) });
    }
    if (!priv.riding) return fail('on foot');
    const now = Date.now();
    if (!this.gp || raceOverGP(this.gp, now)) this.gp = createGP({ classCode: this.classCode, now });
    const out = joinGP(this.gp, { id: client.sessionId, name: priv.name }, now);
    if (!out.ok) return fail(out.reason === 'grid full' ? 'grid full' : 'race running');
    this.gpClockOn();
    client.send('gp:grid', {
      ...gpPayload(this.gp, out.racer),
      you: { id: client.sessionId, name: priv.name, grid: out.racer.grid },
      max: GP_MAX,
      ...this.gpRow(now),
    });
    this.gpBroadcast('gp:field', this.gpRow(now));
    log.info(`[room ${this.roomId}] ${who(priv.name)} is on the grand prix grid (${this.gp.racers.size} racing)`);
  }

  onGpLeave(client, reason = 'left') {
    if (!this.gp?.racers.has(client.sessionId)) return;
    leaveGP(this.gp, client.sessionId);
    client.send('gp:closed', { reason });
    if (this.gp.racers.size) this.gpBroadcast('gp:field', this.gpRow());
    else { this.gp.phase = 'done'; this.gpClockOff(); }
  }

  // "I passed checkpoint n, and here is where I was." gp.js decides whether both are true.
  onGpCp(client, msg) {
    const priv = this.priv.get(client.sessionId);
    if (!priv || !this.gp) return;
    const fail = (reason, extra = {}) => client.send('gp:error', { reason, ...extra });
    if (!this.gp.racers.has(client.sessionId)) return fail('not racing');
    const out = claimCp(this.gp, client.sessionId, { cp: Number(msg?.cp), s: Number(msg?.s) }, Date.now());
    if (!out.ok) return fail(out.reason, out.want ? { want: out.want } : {});
    client.send('gp:cp', {
      cp: Number(msg.cp), of: this.gp.track.checkpoints.length, next: out.next || 0,
      lap: out.lap || 0, laps: this.gp.laps, lapMs: out.lapMs || 0, finished: !!out.finished,
    });
    if (out.finished) this.finishGrandPrix(client, out.place);
    this.gpBroadcast('gp:field', this.gpRow());
  }

  // 📦 the item boxes. The same bargain as the arena and the island circuit: the speed
  // comes from the English, and the answer is never sent to the page before it is given.
  onGpItem(client, msg) {
    const priv = this.priv.get(client.sessionId);
    if (!priv || !this.gp?.racers.has(client.sessionId)) return;
    const racer = this.gp.racers.get(client.sessionId);
    const fail = (reason) => client.send('gp:error', { reason });

    if (msg?.box !== undefined) {
      const out = claimItem(this.gp, client.sessionId, { box: msg.box, s: Number(msg?.s) }, Date.now());
      if (!out.ok) return fail(out.reason);
      const { word, choices } = this.boxQuiz(priv);
      racer.quiz = { answer: word.en, box: out.box };
      client.send('gp:box', { box: out.box, ja: word.ja, emoji: word.emoji || '', choices, ms: 12000 });   // 小さい 子でも えらべる 時間（カートは その あいだ ゆっくり）
      return;
    }

    const quiz = racer.quiz;
    if (!quiz) return fail('no box');
    racer.quiz = null;
    const picked = typeof msg?.pick === 'string' ? msg.pick : '';
    const right = picked === quiz.answer;
    noteRecent(priv.recent, 'box', `w:${quiz.answer}`, right);
    if (right) {
      racer.items += 1;
      this.awardXp(client.sessionId, XP_ITEM, 'gp:item');
    }
    this.appendLearning([
      new Date().toISOString(), this.classCode, priv.name, `gp:item:${quiz.answer}`, 'race',
      picked.slice(0, 40), right ? 1 : 0, right ? XP_ITEM : 0, client.sessionId,
    ]);
    priv.stats.attempts += 1;
    if (right) priv.stats.correct += 1;
    client.send('gp:boost', {
      ok: right, answer: quiz.answer, xp: right ? XP_ITEM : 0,
      progress: this.progressPayload(client.sessionId),
    });
  }

  // The flag. The prize comes from the place the room worked out, out of the same daily
  // purse as the island circuit — a child cannot earn twice by alternating between them.
  finishGrandPrix(client, place) {
    const priv = this.priv.get(client.sessionId);
    const racer = this.gp?.racers.get(client.sessionId);
    if (!priv || !racer) return;
    const spent = priv.caps.course || 0;
    const prize = gpPrizeFor({ place, laps: racer.lap, items: racer.items, spentToday: spent, cap: COURSE_CAP });
    if (prize.coins > 0) {
      priv.caps.course = spent + prize.coins;
      const entry = applyOp(priv.wallet, { type: 'award', amount: prize.coins, id: `gp:${place}` });
      this.store.appendCoin(this.coinRow(client.sessionId, entry));
    }
    if (racer.best && (!priv.lapBest || racer.best < priv.lapBest)) priv.lapBest = racer.best;
    const level = this.awardXp(client.sessionId, prize.xp, `gp:${place}`);
    this.persist(client.sessionId);
    client.send('gp:finished', {
      place, laps: racer.lap, best: racer.best, bestMs: priv.lapBest, items: racer.items,
      coins: prize.coins, xp: prize.xp, capped: prize.capped,
      room: roomLeft(priv.caps, 'course', COURSE_CAP),
      standings: gpStandings(this.gp), ...this.walletPayload(client.sessionId),
      progress: this.progressPayload(client.sessionId), levels: level?.levels || 0,
    });
    log.info(`[room ${this.roomId}] ${who(priv.name)} finished the grand prix ${place}${['st', 'nd', 'rd'][place - 1] || 'th'}`);
  }

  // 10 Hz: the rivals drive, the lights go out, and the race ends.
  tickGrandPrix() {
    const race = this.gp;
    if (!race) { this.gpClockOff(); return; }
    const now = Date.now();
    // A child who closed the tab, or was disconnected, is off the grid. Unlike the island
    // circuit there is nothing to check about where they are standing: the grand prix is
    // its own world, and a child in it is somewhere the room's coordinates do not reach.
    for (const id of [...race.racers.keys()]) {
      if (!this.state.players.get(id)?.connected) {
        leaveGP(race, id);
        this.clients.find((c) => c.sessionId === id)?.send('gp:closed', { reason: 'disconnected' });
      }
    }
    if (!race.racers.size) { race.phase = 'done'; this.gpClockOff(); return; }
    const was = race.phase;
    tickGP(race, now);
    if (was !== race.phase && race.phase === 'lights') {
      this.gpBroadcast('gp:lights', { startsAt: race.startsAt, in: race.startsAt - now, ...this.gpRow(now) });
    }
    if (was !== race.phase && race.phase === 'running') {
      this.gpBroadcast('gp:go', { startedAt: race.startedAt, ...this.gpRow(now) });
    }
    if (race.phase === 'running') this.gpBroadcast('gp:field', this.gpRow(now));
    if (race.phase === 'done' || raceOverGP(race, now)) {
      race.phase = 'done';
      // Whoever ran out of time still drove three quarters of a circuit and answered the
      // boxes on the way round: they are paid for the race they were in.
      for (const racer of race.racers.values()) {
        if (racer.finished) continue;
        const client = this.clients.find((c) => c.sessionId === racer.id);
        if (client) this.finishGrandPrix(client, gpPlaceOf(race, racer.id));
      }
      this.gpBroadcast('gp:over', { standings: gpStandings(race) });
      this.gpClockOff();
    }
  }

  // ---- the night ------------------------------------------------------------------

  // Roblox's NightGhostManager, with the coins moved to the server. The ghosts are the
  // same twelve every night, in the same twelve places, because the places are shared
  // data the browser builds from — so "the one by the fountain" means the same thing to
  // every child in the class.
  tickWorld(at) {
    const now = this.worldNow(at);
    const phase = phaseAt(now);
    if (phase.id !== this.phase) {
      this.phase = phase.id;
      if (phase.id === 'night') { this.ghostsOut = new Set(NIGHT.ids); this.ghostBack.clear(); }
      // They are gone by morning, whether or not anyone caught them.
      if (phase.id === 'dawn') { this.ghostsOut.clear(); this.ghostBack.clear(); }
      this.broadcast('world:phase', this.worldPayload(now));
      return;
    }
    if (phase.id !== 'night' || !this.ghostBack.size) return;
    let returned = false;
    for (const [id, at] of this.ghostBack) {
      if (at > now) continue;
      this.ghostBack.delete(id);
      this.ghostsOut.add(id);
      returned = true;
    }
    if (returned) this.broadcast('night:ghosts', { ghosts: [...this.ghostsOut] });
  }

  // The world's own clock: the wall clock, plus whatever shift this server was started
  // with (zero in a classroom).
  worldNow(now = Date.now()) { return now + config.worldOffsetMs; }

  worldPayload(at = Date.now()) {
    const now = this.worldNow(at);
    // `now` travels with the phase so the browser can measure its own clock against the
    // server's once, and then run the sky itself without asking again.
    return { ...phaseAt(now), now, ghosts: [...this.ghostsOut] };
  }

  onGhostHit(client, msg) {
    const priv = this.priv.get(client.sessionId);
    const player = this.state.players.get(client.sessionId);
    if (!priv || !player) return;
    const fail = (reason, extra = {}) => client.send('ghost:error', { reason, ...extra });
    const ghost = NIGHT.ghosts.get(String(msg?.id || ''));
    if (!ghost) return fail('no such ghost');
    if (this.phase !== 'night') return fail('not night');
    // Someone else may have got there first; that is a miss, not an error worth a fuss.
    if (!this.ghostsOut.has(ghost.id)) return fail('already gone');
    if (player.space !== NIGHT.space) return fail('elsewhere');
    if (Math.hypot(player.x - ghost.x, player.z - ghost.z) > GHOST_REACH + SPOT_SLACK) {
      return fail('too far', { x: ghost.x, z: ghost.z });
    }
    const left = roomLeft(priv.caps, 'ghost', GHOST_CAP);
    const paid = Math.min(GHOST_COINS, left);
    this.ghostsOut.delete(ghost.id);
    // A caught ghost drifts back while the night lasts, so a class of 25 is not racing
    // for twelve of them.
    this.ghostBack.set(ghost.id, this.worldNow() + RESPAWN_MS);
    if (paid > 0) {
      priv.caps.ghost += paid;
      const entry = applyOp(priv.wallet, { type: 'award', amount: paid, id: `ghost:${ghost.id}` });
      this.store.appendCoin(this.coinRow(client.sessionId, entry));
      this.persist(client.sessionId);
    }
    client.send('ghost:caught', {
      ...ghostPayload(ghost), coins: paid, capped: paid < GHOST_COINS,
      room: roomLeft(priv.caps, 'ghost', GHOST_CAP), ...this.walletPayload(client.sessionId),
    });
    this.broadcast('night:ghosts', { ghosts: [...this.ghostsOut], caught: ghost.id, by: priv.name });
  }

  // ---- errand quest -------------------------------------------------------------

  // An errand is walked, not clicked. Three legs, each refused unless the child's
  // avatar is standing at the right place on the island:
  //
  //   plaza  --accept-->  spot  --say (English, until every goal is met)-->  plaza --deliver--> paid
  //
  // Positions are declared by the client, as movement always has been, so this is not
  // an anti-cheat measure — it is the rule of the game, enforced in the one place that
  // also hands out the coins. A child cannot finish an errand from the menu, and the
  // walk they make is the same walk their classmates watch them make.
  atSpot(sessionId, spotId) {
    return this.atPlace(sessionId, MISSIONS.island, MISSIONS.island.spotById.get(spotId));
  }

  spotPayload(spotId) {
    const s = MISSIONS.island.spotById.get(spotId);
    return s ? { id: s.id, name: s.name, ja: s.ja, character: s.character, x: s.x, z: s.z } : null;
  }

  missionPayload(mission, stage) {
    return {
      id: mission.id, stage, character: mission.character, place: mission.place,
      item: mission.item, turnLimit: MISSIONS.turnLimit,
      spot: this.spotPayload(mission.spot), from: this.spotPayload(mission.from),
      goals: mission.goals.map((g) => ({ id: g.id, ja: g.ja })),
    };
  }

  // Taking the errand: the child has to be standing in front of the plaza NPC.
  onMissionStart(client, msg) {
    const priv = this.priv.get(client.sessionId);
    if (!priv) return;
    const mission = MISSIONS.byId.get(typeof msg?.id === 'string' ? msg.id : '');
    if (!mission) { client.send('mission:error', { reason: 'unknown mission' }); return; }
    if (!this.atSpot(client.sessionId, mission.from)) {
      client.send('mission:error', { reason: 'too far', spot: this.spotPayload(mission.from) });
      return;
    }
    priv.mission = { id: mission.id, stage: 'talk', turns: [], goalsMet: [], complete: false, startedAt: Date.now() };
    client.send('mission:opened', {
      ...this.missionPayload(mission, 'talk'),
      request: mission.request, requestJa: mission.requestJa,
    });
    log.info(`[room ${this.roomId}] ${who(priv.name)} took errand ${mission.id}`);
  }

  onMissionQuit(client) {
    const priv = this.priv.get(client.sessionId);
    if (!priv?.mission) return;
    priv.mission = null;
    client.send('mission:closed', { reason: 'quit' });
  }

  // Arriving at the shop. Sending the opening line here, rather than when the errand
  // was taken, is what makes the walk mean something.
  onMissionArrive(client) {
    const priv = this.priv.get(client.sessionId);
    const state = priv?.mission;
    if (!priv || !state) return;
    const mission = MISSIONS.byId.get(state.id);
    if (!mission) { priv.mission = null; return; }
    if (state.stage !== 'talk') { client.send('mission:error', { reason: 'wrong step' }); return; }
    if (!this.atSpot(client.sessionId, mission.spot)) {
      client.send('mission:error', { reason: 'too far', spot: this.spotPayload(mission.spot) });
      return;
    }
    client.send('mission:arrived', {
      ...this.missionPayload(mission, 'talk'),
      opening: state.turns.length ? state.turns[state.turns.length - 1].reply : mission.opening,
      goalsMet: [...state.goalsMet], turn: state.turns.length,
    });
  }

  async onMissionSay(client, msg) {
    const priv = this.priv.get(client.sessionId);
    const state = priv?.mission;
    if (!priv || !state || state.complete) return;
    const mission = MISSIONS.byId.get(state.id);
    if (!mission) { priv.mission = null; return; }
    if (state.stage !== 'talk') { client.send('mission:error', { reason: 'wrong step' }); return; }
    // Walking away mid-conversation ends nothing; it just stops the talking until the
    // child walks back, which is how a real errand behaves.
    if (!this.atSpot(client.sessionId, mission.spot)) {
      client.send('mission:error', { reason: 'too far', spot: this.spotPayload(mission.spot) });
      return;
    }

    // 外の AI へ わたす 前に 電話番号・メール・URL・SNS の ID は 消す（個人情報は サーバーの 外に 出さない）。
    const utterance = typeof msg?.text === 'string' ? scrubContact(msg.text.replace(/\s+/g, ' ').trim().slice(0, 200)) : '';
    if (!utterance) return;

    const now = Date.now();
    if (now - priv.lastMissionAt < config.ai.minIntervalMs) { client.send('mission:error', { reason: 'too fast' }); return; }
    if (state.turns.length >= MISSIONS.turnLimit) { this.endMission(client, priv, mission, 'turn limit'); return; }
    const day = new Date(now).toISOString().slice(0, 10);
    if (priv.missionDay !== day) { priv.missionDay = day; priv.missionTurnsToday = 0; }
    if (this.aiTurnsLeft(priv) <= 0) { client.send('mission:error', { reason: 'daily limit' }); return; }
    priv.lastMissionAt = now;
    priv.missionTurnsToday += 1;
    this.aiSpend(priv);

    let result;
    try {
      result = await this.tutor.turn({ mission, history: state.turns, utterance, previousGoals: state.goalsMet });
    } catch (err) {
      log.warn(`[room ${this.roomId}] tutor failed:`, err.message);
      client.send('mission:error', { reason: 'ai unavailable' });
      return;
    }
    // The room may have moved on while we were waiting on the network.
    if (this.priv.get(client.sessionId) !== priv || priv.mission !== state) return;

    const gained = result.goalsMet.filter((id) => !state.goalsMet.includes(id));
    state.goalsMet = result.goalsMet;
    state.turns.push({ child: utterance, reply: result.reply });

    this.appendLearning([
      new Date(now).toISOString(), this.classCode, priv.name, `mission:${mission.id}`, 'mission',
      utterance.slice(0, 80), gained.length ? 1 : 0, gained.length * REWARDS.missionGoal.xp, client.sessionId,
    ]);
    priv.stats.attempts += 1;
    if (gained.length) priv.stats.correct += 1;

    // Speaking English is the thing this whole product exists for, so a goal met by
    // saying it is the best-paid act in the game. Roblox tuned it the same way.
    const level = this.awardXp(client.sessionId, gained.length * REWARDS.missionGoal.xp, `mission:${mission.id}`);
    const payload = {
      reply: result.reply, hint: result.hint, goalsMet: state.goalsMet, gained,
      turn: state.turns.length, turnLimit: MISSIONS.turnLimit,
      complete: false, stage: state.stage,
      progress: this.progressPayload(client.sessionId), levels: level?.levels || 0,
    };
    // Every goal met earns the errand, not the coins. The coins are at the plaza.
    if (result.complete) {
      state.stage = 'deliver';
      payload.stage = 'deliver';
      payload.item = mission.item;
      payload.from = this.spotPayload(mission.from);
      log.info(`[room ${this.roomId}] ${who(priv.name)} finished talking for ${mission.id} in ${state.turns.length} turns`);
    }
    this.persist(client.sessionId);
    client.send('mission:turn', payload);
  }

  // Handing it over, back at the plaza. This is the only place coins are awarded.
  onMissionDeliver(client) {
    const priv = this.priv.get(client.sessionId);
    const state = priv?.mission;
    if (!priv || !state) return;
    const mission = MISSIONS.byId.get(state.id);
    if (!mission) { priv.mission = null; return; }
    if (state.stage !== 'deliver') { client.send('mission:error', { reason: 'wrong step' }); return; }
    if (!this.atSpot(client.sessionId, mission.from)) {
      client.send('mission:error', { reason: 'too far', spot: this.spotPayload(mission.from) });
      return;
    }
    const entry = applyOp(priv.wallet, { type: 'award', amount: mission.reward, id: `mission:${mission.id}` });
    this.store.appendCoin(this.coinRow(client.sessionId, entry));
    state.complete = true;
    if (!priv.missionsDone.includes(mission.id)) priv.missionsDone.push(mission.id);
    this.persist(client.sessionId);
    client.send('mission:delivered', {
      id: mission.id, thanks: mission.thanks, item: mission.item, reward: mission.reward,
      progress: this.progressPayload(client.sessionId),
      missionsDone: [...priv.missionsDone], wallet: this.walletPayload(client.sessionId).wallet,
      turns: state.turns.length,
    });
    log.info(`[room ${this.roomId}] ${who(priv.name)} delivered ${mission.id} for ${mission.reward} coins`);
    priv.mission = null;
  }

  endMission(client, priv, mission, reason) {
    priv.mission = null;
    client.send('mission:closed', { reason, goals: mission.goals.map((g) => g.id) });
  }

  // コインの出入りが全部通る1か所。**もらった分だけ**を月の箱に足す（使った分は
  // 引かない — 保護者が見たいのは「今月いくら稼いだか」で、財布の残高は累計の側にある）。
  coinRow(sessionId, entry) {
    const priv = this.priv.get(sessionId);
    if (priv && entry.delta > 0) bumpMonth(priv.months, { coins: entry.delta });
    // 使用履歴：もらった コイン・コインを つかった 回数（買いもの）。
    if (priv && this.usage && entry.delta) this.usage.count(sessionId, entry.delta > 0 ? { coin: entry.delta } : { buy: 1 });
    // **コインが動く所はここ1つ**（applyOp → appendCoin）。Roblox 連携が入っていれば、
    // 同じ増減を Roblox に届ける行（wallet_entries）にも書く。
    if (priv && entry.delta && this.roblox?.enabled) this.roblox.walletAdd(this.roblox.usernameFor(this.classCode, priv.name), entry.delta, `${entry.op}:${entry.item ?? ''}`);
    return [new Date().toISOString(), this.classCode, priv?.name || '', entry.op, entry.item, entry.quantity, entry.delta, entry.balance, sessionId];
  }

  // 保護者の 👏：まだ 見せていない ものを お知らせに。Web で 足す ぶん（Roblox に のせて いない ぶん）は コインも 足す。
  // 足した コインは coinRow → Roblox の 行にも のる（両方 同じ 残高）。
  deliverClaps(only = null) {
    if (!this.claps) return;
    for (const [id, priv] of this.priv) {
      if (only && id !== only) continue;
      const client = this.clients.find((c) => c.sessionId === id);
      if (!client || this.state.players.get(id)?.role === 'teacher') continue;
      const username = this.roblox?.usernameFor ? this.roblox.usernameFor(this.classCode, priv.name) : priv.name;
      const list = this.claps.take(this.classCode, username);
      if (!list.length) continue;
      const coins = list.reduce((s, c) => s + (c.coins || 0), 0);
      if (coins > 0) {
        priv.wallet.coins += coins;
        this.store.appendCoin(this.coinRow(id, { op: 'clap', item: 'parent', quantity: list.length, delta: coins, balance: priv.wallet.coins }));
        this.persist(id);
        client.send('wallet', { ok: true, op: 'clap', ...this.walletPayload(id) });
      }
      for (const c of list) this.claps.shown(c.id);
      client.send('notice', { text: `おうちの人から 👏 が とどいたよ！${list.length > 1 ? `（${list.length}回）` : ''}${coins > 0 ? ` +${coins}コイン` : ''}` });
    }
  }

  walletPayload(sessionId) {
    const priv = this.priv.get(sessionId);
    if (!priv) return { wallet: null };
    const w = priv.wallet;
    return { wallet: { coins: w.coins, inventory: { ...w.inventory }, owned: [...w.owned], wands: [...w.wands], wand: w.wand, catches: w.catches, dex: [...w.dex], roblox: !!priv.robloxSynced } };
  }

  // Roblox が残高を教えてきた（roblox/sync.js の pushBalance）。その子がこの部屋にいれば
  // 手元の残高を差し替えて、画面にも送る。
  robloxBalance(username, coins) {
    for (const [id, priv] of this.priv) {
      if (this.roblox.usernameFor(this.classCode, priv.name).toLowerCase() !== String(username).toLowerCase()) continue;
      priv.wallet.coins = Math.max(0, Math.round(coins));
      priv.robloxSynced = true;
      const client = this.clients.find((c) => c.sessionId === id);
      if (client) client.send('wallet', { ok: true, op: 'roblox', ...this.walletPayload(id) });
      this.persist(id);
    }
  }

  // ---- 授業モード（Class Mode）------------------------------------------------------------
  // 先生の 操作は 1 秒に 1 回まで。Web の 先生が 動かせるのは Web で 入っている 生徒だけ。
  classTeacher(client) {
    const me = this.state.players.get(client.sessionId);
    if (!me || me.role !== 'teacher') return null;
    const now = Date.now();
    const last = this.classMode.lastReq.get(client.sessionId) || 0;
    if (now - last < CLASS_LIMIT.anyMs) return null;
    this.classMode.lastReq.set(client.sessionId, now);
    return me;
  }

  classStudents() {
    const out = [];
    for (const [id, p] of this.state.players) {
      if (p.role === 'teacher' || !p.connected) continue;
      const c = this.clients.find((x) => x.sessionId === id);
      if (c) out.push({ id, player: p, client: c });
    }
    return out;
  }

  classStatePayload() {
    return {
      paused: this.classMode.paused,
      students: this.classStudents().map(({ id, player }) => ({ id, name: player.name, place: placeLabel(player.space), space: player.space, paused: this.classMode.paused })),
      destinations: DESTINATIONS,
    };
  }

  sendClassStateToTeachers() {
    const state = this.classStatePayload();
    for (const [id, p] of this.state.players) if (p.role === 'teacher') this.clients.find((c) => c.sessionId === id)?.send('class:state', state);
  }

  classToast(text) {
    for (const [id, p] of this.state.players) if (p.role === 'teacher') this.clients.find((c) => c.sessionId === id)?.send('class:toast', { text });
  }

  onClassGet(client) {
    if (this.state.players.get(client.sessionId)?.role !== 'teacher') return;
    client.send('class:state', this.classStatePayload());
  }

  onClassGather(client, msg) {
    const me = this.classTeacher(client);
    if (!me) return;
    const now = Date.now();
    if (now - this.classMode.lastGather < CLASS_LIMIT.gatherMs) { client.send('class:toast', { text: 'Wait a moment and try again · すこし まってから もう一度' }); return; }
    this.classMode.lastGather = now;
    const target = { space: typeof msg?.space === 'string' && SPACE_RE.test(msg.space) ? msg.space : me.space, x: clamp(num(msg?.x, me.x), -WORLD_LIMIT, WORLD_LIMIT), z: clamp(num(msg?.z, me.z), -WORLD_LIMIT, WORLD_LIMIT) };
    const list = this.classStudents();
    for (const { client: c } of list) c.send('class:incoming', { by: me.name });
    this.clock.setTimeout(() => {
      list.forEach(({ client: c }, i) => {
        // 先生の まわりに 円く ならべる（Roblox の Gather と 同じ）。
        const a = (i / Math.max(1, list.length)) * Math.PI * 2;
        const r = Math.max(2.5, (0.9 * list.length) / Math.PI + 1.5);
        c.send('teleport', { space: target.space, x: target.x + Math.cos(a) * r, z: target.z + Math.sin(a) * r, reason: 'gather', by: me.name });
        c.send('class:arrived', {});
      });
    }, CLASS_LIMIT.gatherDelayMs);
    this.classToast(`Gathered ${list.length} students · ${list.length} にんを あつめました`);
  }

  setClassPaused(on, by = '') {
    const cm = this.classMode;
    cm.paused = !!on;
    cm.token += 1;
    clearTimeout(cm.resumeTimer);
    cm.resumeTimer = null;
    for (const { client: c } of this.classStudents()) {
      c.send(on ? 'class:pause' : 'class:resume', { by });
      // 先生の 話を きいている あいだは おなかも へらない（すなおに 止まった 子が おそく ならない）。
      const p = this.priv.get(c.sessionId);
      if (p?.food) { if (on) pauseFood(p.food); else resumeFood(p.food); c.send('food:state', foodPayload(p.food)); }
    }
    if (on) {
      const my = cm.token;
      // 念のため 10 分で 自動再開（先生が 押し忘れても 授業が 止まりつづけない）。
      cm.resumeTimer = setTimeout(() => {
        if (cm.paused && cm.token === my) { this.setClassPaused(false); this.classToast('Resumed automatically after 10 minutes · 10 ぷん たったので さいかい しました'); }
      }, config.classAutoResumeMs ?? CLASS_LIMIT.autoResumeMs);
      cm.resumeTimer.unref?.();
    }
    this.sendClassStateToTeachers();
    log.info(`[room ${this.roomId}] class ${on ? 'frozen' : 'resumed'}${by ? ` by ${who(by)}` : ''}`);
  }

  onClassFreeze(client, msg) {
    const me = this.classTeacher(client);
    if (!me) return;
    this.setClassPaused(msg?.on !== false, me.name);
  }

  onClassMove(client, msg) {
    const me = this.classTeacher(client);
    if (!me) return;
    const dest = DEST_BY_ID.get(typeof msg?.to === 'string' ? msg.to : '');
    if (!dest) { client.send('class:toast', { text: 'Unknown place · その ばしょは ありません' }); return; }
    const now = Date.now();
    if (now - this.classMode.lastMove < CLASS_LIMIT.moveMs) { client.send('class:toast', { text: 'Wait a moment and try again · すこし まってから もう一度' }); return; }
    this.classMode.lastMove = now;
    if (this.classMode.paused) this.setClassPaused(false, me.name);
    // 先生も いっしょ。5 秒の カウントダウンの あと、それぞれの 画面が 同じ 場所へ 行く。
    const payload = { to: dest.id, island: dest.island || dest.id, en: dest.en, jp: dest.jp, icon: dest.icon, sec: CLASS_LIMIT.countdownSec, by: me.name };
    let n = 0;
    for (const c of this.clients) {
      const p = this.state.players.get(c.sessionId);
      if (!p?.connected) continue;
      c.send('class:goto', payload);
      if (p.role !== 'teacher') n += 1;
    }
    this.classToast(`Moving ${n} students to ${dest.en} · ${n} にんと ${dest.jp} へ いどうします`);
    log.info(`[room ${this.roomId}] class move to ${dest.id} by ${who(me.name)}`);
  }

  // ---- 苦手単語の 復習（game/review.js）---------------------------------------------------
  reviewUsername(priv) { return this.roblox?.usernameFor ? this.roblox.usernameFor(this.classCode, priv.name) : priv.name; }

  async reviewStateOf(priv) {
    const events = (await this.store.listRobloxEvents?.({ username: this.reviewUsername(priv) })) ?? [];
    return boxFromEvents(events);
  }

  async startReview(sessionId, { teacher = false, classRun = 0 } = {}) {
    const priv = this.priv.get(sessionId);
    const c = this.clients.find((x) => x.sessionId === sessionId);
    if (!priv || !c) return 0;
    const set = makeReviewSet(await this.reviewStateOf(priv), Date.now(), { teacher, classRun });
    if (!set) { priv.review = null; c.send('review:none', { mode: teacher ? 'teacher' : 'self' }); return 0; }
    priv.review = set;
    c.send('review:start', reviewPublic(set));
    return set.items.length;
  }

  async onReviewStart(client, msg) {
    const priv = this.priv.get(client.sessionId);
    if (!priv || priv.review) return;
    // ロードマップの「わすれかけの ことば」：前の 段階で 覚えて 45 日 あいた ことば（どの ことばかは サーバーが きめる）。
    if (msg?.refresh && this.roadmap) {
      const v = await this.roadmapView(client.sessionId, { advance: false });
      const words = (v?.refresh?.words || []).slice(0, REVIEW_PER);
      if (words.length) {
        const state = await this.reviewStateOf(priv);
        const set = { items: words.map((w) => ({ word: w, options: reviewOptions(state, w), done: false })), correct: 0, mode: 'self', classRun: 0, at: Date.now() };
        priv.review = set;
        client.send('review:start', reviewPublic(set));
        return;
      }
    }
    // 図書館の 自習室：出会った ことば ぜんぶから（つり・英単語ハウス・宿題…）。どの ことばかは サーバーが きめる。
    if (msg?.all) {
      const events = (await this.store.listRobloxEvents?.({ username: this.reviewUsername(priv) })) ?? [];
      const set = makeAllReview(boxFromEvents(events), reviewMet(events), Date.now(), { recent: priv.recent });
      if (!set) { client.send('review:none', { mode: 'all' }); return; }
      priv.review = set;
      client.send('review:start', reviewPublic(set));
      return;
    }
    await this.startReview(client.sessionId);
  }

  onReviewAnswer(client, msg) {
    const priv = this.priv.get(client.sessionId);
    const set = priv?.review;
    if (!set) { client.send('review:error', { reason: 'no review' }); return; }
    const now = Date.now();
    if (now - (priv.lastReviewAt || 0) < config.answerMinIntervalMs) { client.send('review:error', { reason: 'too fast' }); return; }
    priv.lastReviewAt = now;
    const i = Number(msg?.i);
    let r;
    try { r = reviewAnswer(set, i, msg?.choice); } catch (err) {
      if (err instanceof ReviewError) { client.send('review:error', { reason: err.message }); return; }
      throw err;
    }
    this.appendLearning([new Date(now).toISOString(), this.classCode, priv.name, `review:${r.word}`.slice(0, 160), 'review', String(msg?.choice ?? '').slice(0, 40), r.ok ? 1 : 0, 0, client.sessionId]);
    priv.stats.attempts += 1;
    // 「ぜんぶの ことば」で 出た、にがてで ない ことばは コインなし。にがての 箱は まちがえれば ふえるので、1 日の 上限（REVIEW_CAP）の 中で。
    if (r.ok) priv.stats.correct += 1;
    const paid = r.ok && r.pay ? this.payCapped(client.sessionId, 'review', REVIEW_CAP, REVIEW_COIN, 'review_correct') : 0;
    // Roblox と 同じ 形の 記録（world=review・level=Review）。これが また 箱を 進める。
    this.robloxEvent(client.sessionId, 'quiz', 'review', { correct: r.ok, word: r.word, level: 'Review', fast: false, retry: false }, now);
    client.send('review:result', { i, ok: r.ok, word: r.word, coins: paid, ...(r.ok && r.pay && !paid ? { capped: true } : {}), ...this.walletPayload(client.sessionId) });
    const run = set.classRun && this.classMode.run?.id === set.classRun ? this.classMode.run : null;
    if (run) {
      run.total += 1;
      if (r.ok) run.correct += 1; else run.missed.set(r.word, (run.missed.get(r.word) || 0) + 1);
    }
    if (r.done) {
      client.send('review:done', { correct: r.correct, total: r.total });
      priv.review = null;
      if (run) { run.finished += 1; if (run.finished >= run.started) this.finishClassRun(run.id); }
    }
  }

  async onClassReview(client) {
    const me = this.classTeacher(client);
    if (!me) return;
    if (this.classMode.paused) this.setClassPaused(false, me.name);
    const cm = this.classMode;
    if (cm.run) this.finishClassRun(cm.run.id);
    cm.runSeq += 1;
    const run = { id: cm.runSeq, teacher: client.sessionId, correct: 0, total: 0, missed: new Map(), started: 0, none: 0, finished: 0, timer: null };
    cm.run = run;
    for (const { id } of this.classStudents()) {
      if ((await this.startReview(id, { teacher: true, classRun: run.id })) > 0) run.started += 1; else run.none += 1;
    }
    client.send('class:reviewStarted', { started: run.started, none: run.none });
    if (!run.started) { cm.run = null; return; }
    run.timer = setTimeout(() => this.finishClassRun(run.id), config.classResultMs ?? CLASS_LIMIT.resultMs);
    run.timer.unref?.();
  }

  finishClassRun(id) {
    const run = this.classMode.run;
    if (!run || run.id !== id) return;
    clearTimeout(run.timer);
    this.classMode.run = null;
    const weak = [...run.missed.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([w]) => w);
    this.clients.find((c) => c.sessionId === run.teacher)?.send('class:result', { correct: run.correct, total: run.total, weak });
  }

  // ---- よみもの島（多読）-----------------------------------------------------------------
  // 本の 段階は ロードマップの 段階（島だけの レベルは ない）。位置は 見ない（本だなは どこからでも ひらける）。
  async readStage(sessionId) {
    if (!this.roadmap) return 'A';
    try { const v = await this.roadmapView(sessionId, { advance: false }); return String(v?.stage?.id || 'A'); } catch { return 'A'; }
  }
  readProgress(priv) { return this.reading ? this.reading.of(this.classCode, priv.name) : (priv.readMem ||= reading.blankProgress()); }
  async onRead(type, client, msg) {
    const sessionId = client.sessionId;
    const priv = this.priv.get(sessionId); const player = this.state.players.get(sessionId);
    if (!priv || !player) return;
    const teacher = player.role === 'teacher';
    const progress = this.readProgress(priv);
    const now = Date.now(); const day = jstDay(now);
    const save = () => this.reading?.save().catch((err) => log.warn(`[room ${this.roomId}] reading save failed:`, err?.message || err));
    if (type === 'shelf') {
      // 先生は どの 段階の 棚も 見られる（授業で 見せる・ためす）。子どもは じぶんの 段階。
      const mine = await this.readStage(sessionId);
      const stage = teacher && reading.SHAPE[String(msg.stage)] ? String(msg.stage) : mine;
      priv.readStageId = mine;
      client.send('read:shelf', { ...reading.shelfFor(stage, progress), mine, teacher, cap: { coins: reading.BOOK_COINS } });
      return;
    }
    const book = reading.bookById(msg.id || priv.readQuiz?.book);
    if (!book) { client.send('read:error', { reason: 'no book' }); return; }
    if (!teacher) {
      // 子どもは じぶんの 段階と その 上下 1 つまで（棚に 出て いる 本だけ）。
      const mine = priv.readStageId || (priv.readStageId = await this.readStage(sessionId));
      const ids = Object.keys(reading.SHAPE); const order = ['A', 'B', 'C', '1', '2', '3', '4', '5', '6', '7', '8', '9'];
      // 先生が 宿題で 出した 本は、棚の 外でも ひらける。
      const assigned = !!this.homework?.forStudent(this.classCode, priv.name).some((a) => a.book === book.id);
      if (!assigned && ids.length && Math.abs(order.indexOf(book.stage) - order.indexOf(mine)) > 1) { client.send('read:error', { reason: 'not on your shelf' }); return; }
    }
    // ✓ に なったら、その 本の「えほんの 宿題」を おわりに する（左の カードも 書きなおす）。
    const hwBook = async () => {
      if (teacher || !this.homework || !progress.books?.[book.id]?.done) return;
      try { if ((await this.homework.markBookDone(this.classCode, priv.name, book.id)).length) { taskBumpKey(priv.tasks, 'homework'); this.taskTouch(sessionId); this.taskSend(sessionId); } }
      catch (err) { log.warn(`[room ${this.roomId}] book homework failed:`, err?.message || err); }
    };
    const pay = (coins, why) => {
      if (coins <= 0 || teacher) return;
      const entry = applyOp(priv.wallet, { type: 'award', amount: coins, id: `read:${book.id}` });
      this.store.appendCoin(this.coinRow(sessionId, entry));
      this.awardXp(sessionId, reading.BOOK_XP, `read:${book.id}:${why}`);
      this.persist(sessionId);
    };
    if (type === 'open') { client.send('read:book', reading.publicBook(book, progress)); return; }
    if (type === 'step') {
      if (!reading.markStep(progress, book, String(msg.step), now)) return;
      const r = reading.settle(progress, book, { day });
      pay(r.coins, 'done');
      if (r.firstDone) this.robloxEvent(sessionId, 'book', 'reading', { book: book.id, title: book.title, stage: book.stage, words: book.words }, now);
      save(); await hwBook();
      client.send('read:progress', { id: book.id, step: String(msg.step), ...r, book: reading.publicBook(book, progress), ...this.walletPayload(sessionId) });
      return;
    }
    if (type === 'aloud') {
      const heard = Array.isArray(msg.heard) ? msg.heard.slice(0, 20).map((t) => String(t ?? '').slice(0, 600)) : [];
      const result = reading.judgeAloud(book, heard, msg.seconds);
      if (result.hit > 0) {
        reading.recordAloud(progress, book, result, now);
        // 声に 出して 読んだ：「話す」の 記録（技能・保護者レポート）。正確さ 8 割で ○。
        this.appendLearning([new Date(now).toISOString(), this.classCode, priv.name, `read:${book.id}:aloud`, 'speak', `${Math.round(result.acc * 100)}%`, result.acc >= 0.8 ? 1 : 0, 2, sessionId]);
        this.awardXp(sessionId, 2, `read:${book.id}:aloud`);
        save();
      }
      client.send('read:aloud', { id: book.id, ...result, good: result.acc >= reading.ALOUD_GOOD, book: reading.publicBook(book, progress) });
      return;
    }
    if (type === 'quiz') {
      priv.readQuiz = reading.startQuiz(book);
      client.send('read:ask', { id: book.id, ...reading.quizQuestion(priv.readQuiz) });
      return;
    }
    if (type === 'answer') {
      const session = priv.readQuiz;
      if (!session || session.book !== book.id) { client.send('read:error', { reason: 'no quiz' }); return; }
      const n = session.at + 1;
      const result = reading.answerQuiz(session, msg.choice);
      if (!result) return;
      const grade = reading.gradeOfStage(book.stage);
      this.appendLearning([new Date(now).toISOString(), this.classCode, priv.name, `read:${book.id}:q${n}`, 'reading', String(msg.choice ?? '').slice(0, 80), result.correct ? 1 : 0, result.correct ? 2 : 0, sessionId]);
      if (result.correct) this.awardXp(sessionId, 2, `read:${book.id}:q${n}`);
      // ロードマップ・英検の 見込み・保護者レポートに のる 形（その 段階の 級つき）。
      this.robloxEvent(sessionId, 'quiz', 'reading', { correct: result.correct, grade, level: 'Reading', format: 'mc', book: book.id, stage: book.stage }, now);
      let done = null;
      if (result.over) {
        done = reading.finishQuiz(progress, book, session, { day, now });
        pay(done.coins, 'quiz');
        if (done.firstDone) this.robloxEvent(sessionId, 'book', 'reading', { book: book.id, title: book.title, stage: book.stage, words: book.words }, now);
        priv.readQuiz = null;
        save(); await hwBook();
      }
      client.send('read:result', { id: book.id, ...result, next: result.over ? null : reading.quizQuestion(session), done, book: result.over ? reading.publicBook(book, progress) : undefined, ...this.walletPayload(sessionId), progress: this.progressPayload(sessionId) });
    }
  }

  // ---- ABC と おと ---------------------------------------------------------------------
  // きまりは game/abc.js。ここは「だれの 記録か」「どの 教室の 設定か」と、いつもの 記録の 道（学習ログ・roblox_events・XP）に のせる だけ。
  // コインは 出さない（新しい コインの きまりを 作らない）。XP は ほかの 問題と 同じ 1 問 2。
  abcProgress(priv) { return this.abc ? this.abc.of(this.classCode, priv.name) : (priv.abcMem ||= abcGame.blankProgress()); }
  abcSettings() { return this.abc ? this.abc.settingsOf(this.classCode) : { ...abcGame.DEFAULT_SETTINGS }; }
  async onAbc(type, client, msg) {
    const sessionId = client.sessionId;
    const priv = this.priv.get(sessionId);
    if (!priv || !this.state.players.get(sessionId)) return;
    if (!abcGame.ready()) { client.send('abc:error', { reason: 'no data' }); return; }
    const progress = this.abcProgress(priv); const settings = this.abcSettings();
    const state = () => ({ ...abcGame.publicState(progress, settings), artV: ABC_ART_VERSION, phonicsV: this.phonics?.version() || 'b1' });
    if (type === 'open') { priv.abcRound = null; client.send('abc:state', state()); return; }
    if (type === 'start') {
      // はじめの 数問：学年の かわりに ロードマップの 段階を 見る（段階 1 から 上＝もじは しって いる と みて、つなげて よむ 問題から）。
      let hi = false;
      if (!progress.placed) { const stage = await this.readStage(sessionId); hi = ['A', 'B', 'C'].indexOf(stage) < 0; }
      const round = abcGame.startRound(progress, settings, { review: msg.review === true, hi });
      if (!round) { client.send('abc:error', { reason: msg.review === true ? 'no review' : 'nothing' }); return; }
      priv.abcRound = round;
      client.send('abc:ask', abcGame.question(round));
      return;
    }
    if (type === 'answer') {
      const round = priv.abcRound;
      if (!round) { client.send('abc:error', { reason: 'no round' }); return; }
      const now = Date.now();
      const r = abcGame.answer(round, msg);
      if (!r) return;
      if (!r.teach) {
        const it = r.item; const n = round.judged;
        // 記録：きいて えらぶ＝聞く、つづる＝書く、ほかは 読む（skills.js の いつもの 分け方）。
        const mode = it.format === 'listen' ? 'listen' : it.format === 'spell' ? 'writing' : 'reading';
        this.appendLearning([new Date(now).toISOString(), this.classCode, priv.name, `abc:${it.kind}:${it.key.slice(2)}:${n}`, mode, String(r.given).slice(0, 40), r.correct ? 1 : 0, r.correct ? 2 : 0, sessionId]);
        if (r.correct) this.awardXp(sessionId, 2, `abc:${it.key}`);
        // ロードマップ・保護者レポートに のる 形。ことば（cat など）は 苦手単語の 箱にも 入る。もじ 1 つは 入れない。
        this.robloxEvent(sessionId, 'quiz', 'abc', { correct: r.correct, grade: reading.gradeOfStage(it.key[0] === 'L' ? 'A' : '1'), level: 'ABC', format: it.format === 'listen' ? 'listen' : it.format === 'spell' ? 'spell' : 'mc', ...(it.word && it.key[0] === 'R' ? { word: it.word } : {}), abc: it.key }, now);
      }
      let summary = null;
      if (r.over) {
        summary = abcGame.finish(progress, round, { now });
        priv.abcRound = null;
        this.abc?.save().catch((err) => log.warn(`[room ${this.roomId}] abc save failed:`, err?.message || err));
        // 保護者レポート（LINE）の「おぼえた もじ ○/26・よめる ルール ○こ」は この 1 行を 読む。
        this.robloxEvent(sessionId, 'abc', 'abc', abcGame.reportNumbers(progress), now + 1);
        this.persist(sessionId);
      }
      client.send('abc:result', { teach: r.teach, correct: r.correct, answer: r.answer, parts: r.parts, over: r.over, next: r.over ? null : abcGame.question(round), summary, state: r.over ? state() : undefined, progress: this.progressPayload(sessionId) });
    }
  }

  // ---- ロードマップ ----------------------------------------------------------------------
  async roadmapView(sessionId, { advance = true } = {}) {
    const priv = this.priv.get(sessionId);
    if (!priv || !this.roadmap) return null;
    const v = await this.roadmap.view(this.classCode, priv.name, { username: this.reviewUsername(priv), advance: advance && this.state.players.get(sessionId)?.role !== 'teacher' });
    // 段階が 上がった：コイン（1 段階 1 回・日の 上限の 外）と お祝い。
    for (const up of v.ups) {
      if (up.coins > 0) {
        const entry = applyOp(priv.wallet, { type: 'award', amount: up.coins, id: `roadmap:${up.to}` });
        this.store.appendCoin(this.coinRow(sessionId, entry));
      }
      this.persist(sessionId);
      this.clients.find((c) => c.sessionId === sessionId)?.send('rm:up', { ...up, stage: v.stage, ...this.walletPayload(sessionId) });
    }
    return v;
  }
  async onRoadmap(client) {
    if (!this.roadmap) { client.send('rm:state', { off: true }); return; }
    const v = await this.roadmapView(client.sessionId);
    if (v) { const { ups, username, ...view } = v; client.send('rm:state', view); }
  }
  scheduleRoadmapCheck(sessionId, ms) {
    if (!this.roadmap || this.state.players.get(sessionId)?.role === 'teacher') return;
    this.clock.setTimeout(() => this.roadmapView(sessionId).catch((err) => log.warn(`[room ${this.roomId}] roadmap check failed:`, err?.message || err)), ms);
  }

  // 入って 20 秒後、復習の 時期の 単語が 3 つ 以上 あれば、1 日 1 回だけ 小さな カード。
  scheduleReviewOffer(sessionId) {
    if (this.state.players.get(sessionId)?.role === 'teacher') return;
    this.clock.setTimeout(async () => {
      try {
        const p = this.priv.get(sessionId);
        const c = this.clients.find((x) => x.sessionId === sessionId);
        if (!p || !c || p.review || this.classMode.paused) return;
        const now = Date.now();
        const day = jstDay(now);
        if (p.reviewDay === day) return;
        const n = reviewDue(await this.reviewStateOf(p), now);
        if (n < 3) return;
        p.reviewDay = day;
        c.send('review:offer', { n: Math.min(n, REVIEW_PER) });
        this.persist(sessionId);
      } catch (err) { log.warn(`[room ${this.roomId}] review offer failed:`, err?.message || err); }
    }, config.reviewOfferDelayMs);
  }

  homeworkResume(name) {
    const open = this.homework.listFor(this.classCode, name).filter((h) => !h.done && h.answered > 0);
    if (!open.length) return null;
    const at = (h) => Math.max(0, ...Object.values(this.homework.progressOf(this.classCode, name, h.id)?.answers || {}).map((x) => x.at || 0));
    const h = open.sort((x, y) => at(y) - at(x))[0];
    return { id: h.id, title: h.title, answered: h.answered, total: h.total };
  }

  welcomePayload(sessionId, restored, position) {
    const priv = this.priv.get(sessionId);
    const player = this.state.players.get(sessionId);
    return {
      sessionId, role: player.role, classCode: this.classCode, restored, position, onRoster: !!priv?.onRoster,
      homework: this.homework ? this.homework.listFor(this.classCode, priv.name).filter((h) => !h.done).length : 0,
      // とちゅうで やめた 宿題（いちばん 新しく さわった もの）。入った ときに「まえの つづき」を 出す。
      homeworkResume: this.homework ? this.homeworkResume(priv.name) : null,
      ...this.walletPayload(sessionId), stats: { ...priv.stats }, progressJson: priv.progressJson,
      food: foodPayload(priv.food),
      tasks: this.taskPayload(sessionId),
      ...this.premiumPayload(sessionId),
      kids: !!priv?.kids,
      // この クラスが 幼児モード（クラスの 既定が オン）。先生にも 知らせる：先生の 画面も はじめは かんたんな 画面で ひらく（🧸 で もどせる）。
      kidsClass: !!this.kids?.classOf?.(this.classCode)?.on,
      kidsMode: !!this.kids, // 幼児モードの しくみが 入って いるか（config.kidsMode）。オフなら ページは 🧸 を 出さない。
      classPaused: !!this.classMode?.paused,
      progress: this.progressPayload(sessionId),
      missionsDone: [...priv.missionsDone],
      // An errand in progress survives a screen lock, so the tracker comes back too.
      errand: priv.mission && MISSIONS.byId.has(priv.mission.id)
        ? { ...this.missionPayload(MISSIONS.byId.get(priv.mission.id), priv.mission.stage), goalsMet: [...priv.mission.goalsMet], turn: priv.mission.turns.length }
        : null,
      quiz: priv.quiz ? { ...questionPayload(priv.quiz), hut: priv.quiz.hut } : null,
      gym: priv.gym ? gymPayload(priv.gym) : null,
      move: priv.move || null,
      pet: priv.pet ? petPayload(priv.pet) : null,
      season: seasonFor(),
      streak: priv.login.streak,
      world: this.worldPayload(),
      battle: priv.battle ? { ...statePayload(priv.battle), stand: priv.battle.stand, quiz: quizPayload(priv.battle) } : null,
      chatPaused: this.state.chatPaused, freeChat: this.state.freeChat, eikenLevel: this.state.eikenLevel, teacherId: this.state.teacherId, missionId: this.state.missionId, maxClients: this.maxClients,
      patchRateMs: config.patchRateMs, serverTime: Date.now(),
      // Roblox の学習のページ（自分のぶんだけ、署名つき）。鍵と REPORT_SECRET があるときだけ。
      robloxReport: this.roblox?.enabled && config.reportSecret && player.role !== 'teacher'
        ? config.publicServerUrl.replace(/^ws/, 'http').replace(/\/$/, '') + this.roblox.reportPath(this.roblox.usernameFor(this.classCode, priv.name))
        : '',
    };
  }
}
