// 英会話島 — four houses, eight scenes, one owl to talk to.
//
// The island the errand quest built taught a child to complete an errand in English. This
// one has no errand: a child walks into a house and simply talks, and the only thing being
// measured is whether they managed to say the two or three things the scene is about
// (「名前を つたえる」「ねだんを たずねる」…). Those are the aims, and the server decides
// whether they were met — the page never says "I did it", it only sends what was heard.
//
// The conversation itself is the same machinery as the errand: a topic here is shaped into
// the mission object that src/ai/tutor.js already knows how to run, so the persona rules,
// the safety rules, the JSON schema and the scripted no-API-key fallback are all shared
// rather than written twice.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { MAIN_FILE } from '../../../client/dist/main-layout.js';   // メインの島の データ（配置 v1／v2 の きりかえ）

const here = path.dirname(fileURLToPath(import.meta.url));
export const CONV_PATH = path.resolve(here, '../../../client/dist/conv.json');
// メインの島の お店（けいたいや・でんきや・ほんや・ピザや・バーガーや）も 同じ 英会話。spots の kind "talk_shop"。
export const MAIN_PATH = path.resolve(here, `../../../client/dist/${MAIN_FILE}`);   // 配置 v1／v2（main-layout.js）

// The page draws the island from this same file, so a spot that moves here moves there.
// Anything malformed stops the server at startup rather than at a child's first tap.
export function loadConv(file = CONV_PATH, mainFile = MAIN_PATH) {
  const data = JSON.parse(readFileSync(file, 'utf8'));
  const island = data.island;
  if (!island?.id || !Array.isArray(island.spots) || !island.spots.length) throw new Error('conv.json: no island');
  const turnLimit = Number(data.turnLimit) || 14;
  const reward = {
    aimXp: Number(data.reward?.aimXp) || 0,
    topicCoins: Number(data.reward?.topicCoins) || 0,
    topicXp: Number(data.reward?.topicXp) || 0,
  };
  const dailyCoinCap = Number(data.dailyCoinCap) || 0;
  const spotById = new Map();
  const topicById = new Map();
  const main = mainFile ? JSON.parse(readFileSync(mainFile, 'utf8')).island : null;
  const houses = [
    ...island.spots.map((spot) => [spot, island]),
    ...(main ? main.spots.filter((sp) => sp.kind === 'talk_shop').map((spot) => [spot, main]) : []),
  ];
  for (const [spot, home] of houses) {
    if (!spot.id || spotById.has(spot.id)) throw new Error(`conv.json: bad or duplicate house "${spot.id}"`);
    if (!Number.isFinite(spot.x) || !Number.isFinite(spot.z)) throw new Error(`conv.json: house "${spot.id}" has no place`);
    if (!Array.isArray(spot.topics) || !spot.topics.length) throw new Error(`conv.json: house "${spot.id}" has nothing to talk about`);
    for (const topic of spot.topics) {
      if (!topic.id || topicById.has(topic.id)) throw new Error(`conv.json: bad or duplicate topic "${topic.id}"`);
      if (!topic.opening || !topic.situation) throw new Error(`conv.json: topic "${topic.id}" has no scene`);
      // じゆうに はなす 場面（free: true・ゆぴちゃんの おはなしルーム）：目あては なし。おわりは turnLimit か 子どもが とじた とき。コインも XP も ない。
      if (topic.free === true) {
        if (topic.goals?.length) throw new Error(`conv.json: free topic "${topic.id}" has aims`);
        topicById.set(topic.id, { ...topic, goals: [], hints: topic.hints || [], free: true, spot: spot.id, grade: spot.grade || '5', persona: spot.persona || '', character: spot.character || '', scene: home === island ? '英会話島 (Conversation Isle)' : 'メインの島 (Main Island)' });
        continue;
      }
      if (!Array.isArray(topic.goals) || topic.goals.length < 2 || topic.goals.length > 4) {
        throw new Error(`conv.json: topic "${topic.id}" needs two to four aims`);
      }
      const seen = new Set();
      for (const goal of topic.goals) {
        if (!goal.id || seen.has(goal.id)) throw new Error(`conv.json: topic "${topic.id}" has a bad aim id`);
        if (!goal.en || !goal.ja) throw new Error(`conv.json: aim "${goal.id}" needs both languages`);
        seen.add(goal.id);
      }
      topicById.set(topic.id, { ...topic, spot: spot.id, grade: spot.grade || '5', persona: spot.persona || '', scene: home === island ? '英会話島 (Conversation Isle)' : 'メインの島 (Main Island)' });
    }
    // どの島の 家か（部屋は その島の 座標で「家の中にいるか」を 見る）。
    spot.home = { id: home.id, x: home.x, z: home.z, radius: home.radius ?? island.radius ?? 5 };
    // World coordinates, the way a `move` message carries them: the page walks in island
    // space, the server judges in world space, and this is the one place they meet.
    spot.wx = home.x + spot.x;
    spot.wz = home.z + spot.z;
    spotById.set(spot.id, spot);
  }
  return { island, spotById, topicById, turnLimit, reward, dailyCoinCap, id: island.id };
}

export const CONV = loadConv();

// A topic, in the shape src/ai/tutor.js runs conversations in. `scene` is the one thing
// the errand did not need: the tutor's prompt names the island and the part being played,
// and here that is a café on 英会話島 rather than a shop on おつかい島.
export function asMission(topic) {
  return {
    id: `conv:${topic.id}`,
    grade: topic.grade,
    title: topic.title,
    // persona：話す 相手（'' ＝ ウーピー、'yupi' ＝ ゆぴちゃん）。free：目あての ない じゆうな 会話。
    persona: topic.persona || '',
    free: !!topic.free,
    character: topic.persona === 'yupi' ? 'Yupi' : 'ウーピー',
    place: topic.place || CONV.spotById.get(topic.spot)?.name || '英会話島',
    scene: topic.scene || '英会話島 (Conversation Isle)',
    situation: topic.situation,
    opening: topic.opening,
    goals: topic.goals,
    hints: topic.hints || [],
  };
}

// What the page is allowed to know: the scene, the aims in Japanese, and the opening line.
// Not the hints for aims that have not been met — those come one at a time, from the AI,
// when a child is actually stuck.
// 答えの れい（まだ 言えて いない 目あての お手本の 文、3 つまで）。AI が 出さない ときと、さいしょの 1 回に。
export function starters(topic, met = []) {
  if (topic.free) return (topic.hints || []).slice(0, 3);
  return (topic.goals || []).map((g, i) => (met.includes(g.id) ? '' : topic.hints?.[i] || '')).filter(Boolean).slice(0, 3);
}

export function topicPayload(topic) {
  const spot = CONV.spotById.get(topic.spot);
  return {
    spot: topic.spot,
    topic: topic.id,
    title: topic.title,
    en: topic.en || '',
    place: spot?.name || '',
    grade: topic.grade,
    opening: topic.opening,
    aims: topic.goals.map((g) => ({ id: g.id, ja: g.ja })),
    turnLimit: CONV.turnLimit,
    free: !!topic.free,
    persona: topic.persona || '',
  };
}

// Every house, for the page's own menu — and for a test that walks to each one.
export const convSpots = () => CONV.island.spots.map((spot) => ({
  id: spot.id,
  name: spot.name,
  en: spot.en,
  ja: spot.ja,
  tone: spot.tone,
  grade: spot.grade,
  topics: spot.topics.map((t) => ({ id: t.id, title: t.title, en: t.en || '' })),
}));
