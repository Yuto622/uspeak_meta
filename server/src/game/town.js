// まちづくり島 — a block shop, a furniture shop, an estate agent, a room of your own,
// and the plaza the blocks are built on.
//
// Ported from Roblox's BuildManager and HousingService. The part of the Roblox design
// worth keeping exactly is the instancing: only the doorways stand in the town, and what
// is behind one is built when a child walks in. Nothing about a room or a lot costs
// anything until someone is standing in it, so a school of six hundred children costs
// the same as a class of twenty-five.
//
// Two places, two things to put down. Blocks are stacked on the 広場 — a lot of your own,
// walked into like anywhere else — and furniture bought at the かぐ屋 stands in マイルーム.
// Both are bought by kind, once, exactly as Roblox's USpeakOwnedBlocks did: what has to
// be stored per child is a short list of kinds and a list of where things are. Every
// cell is checked here — inside, on the grid, a kind that was bought, within capacity.
import { readFileSync } from 'node:fs';
// かぐの 品ぞろえ（形 × スタイル＝1000 しゅるい いじょう）。ページと 同じ 定義を 読む（weapons-data.js と 同じ 考え）。
import { GENERATED_FURNITURE } from '../../../client/dist/furniture-data.js';
// 増築の 工事は「ゲームの 中の 1 日」＝世界の 時計の ひとまわり（farm.js の 1 日と 同じ 長さ）。
import { CYCLE_SEC } from '../../../client/dist/world-clock.js';
import { MAIN_FILE } from '../../../client/dist/main-layout.js';   // メインの島の データ（配置 v1／v2 の きりかえ）

export class TownError extends Error {}

export const DATA_PATH = new URL('../../../client/dist/town.json', import.meta.url);
const HALF_X = 30;
const HALF_Z = 25;
const SPOT_KINDS = ['shop', 'agent', 'furniture', 'door', 'plaza'];
// Buildings that are the page's business entirely: nothing is bought at them and no
// position is judged, because walking in opens a guest game in a frame. They still have
// to be on the island and not on top of another building — that is geometry, and the
// island is drawn from this file — so the checks below apply to them; they are simply
// not part of the map the room keeps. Anything NOT in either list is a typo.
const PAGE_KINDS = ['blockwild'];

export function loadTown(file = DATA_PATH) {
  const raw = JSON.parse(readFileSync(file, 'utf8'));
  const island = raw.island;
  if (!island) throw new Error('town.json: no island block');
  for (const key of ['x', 'z', 'radius']) {
    if (!Number.isFinite(island[key])) throw new Error(`town.json: island is missing a numeric ${key}`);
  }
  const spotById = new Map();
  const placed = [];
  for (const spot of island.spots || []) {
    const mine = SPOT_KINDS.includes(spot.kind);
    if (!mine && !PAGE_KINDS.includes(spot.kind)) throw new Error(`town.json: ${spot.id} has unknown kind "${spot.kind}"`);
    if (mine && spotById.has(spot.kind)) throw new Error(`town.json: two ${spot.kind} buildings`);
    if (Math.abs(spot.x) > HALF_X || Math.abs(spot.z) > HALF_Z) throw new Error(`town.json: ${spot.id} is off the island`);
    // Every building, the page's included: two doorways a child can stand in at once is
    // two buildings they can be in at once.
    for (const other of placed) {
      if (Math.hypot(spot.x - other.x, spot.z - other.z) <= island.radius * 2) {
        throw new Error(`town.json: ${spot.id} and ${other.id} can be stood at together`);
      }
    }
    placed.push(spot);
    if (mine) spotById.set(spot.kind, { ...spot, wx: island.x + spot.x, wz: island.z + spot.z });
  }
  for (const kind of SPOT_KINDS) {
    if (!spotById.has(kind)) throw new Error(`town.json: the island has no ${kind}`);
  }

  const blocks = new Map();
  let free = 0;
  for (const b of raw.blocks || []) {
    if (!b.id || blocks.has(b.id)) throw new Error(`town.json: duplicate or missing block id "${b.id}"`);
    if (!b.word || !b.ja) throw new Error(`town.json: block ${b.id} carries no word`);
    if (!Number.isFinite(b.price) || b.price < 0) throw new Error(`town.json: block ${b.id} has no price`);
    if (b.price === 0) free += 1;
    blocks.set(b.id, { ...b });
  }
  if (blocks.size < 4) throw new Error('town.json: a shop of three blocks is not a shop');
  // A child with no coins must still be able to build something on their first visit.
  if (free < 1) throw new Error('town.json: no block a child starts with');

  const props = new Map();
  let freeProps = 0;
  // 前からの 31 しゅるい（town.json・id も 値段も そのまま）の あとに、あたらしい 品（`<形>-<スタイル>`）を つづける。
  const legacyIds = [];
  for (const f of [...(raw.furniture || []), ...GENERATED_FURNITURE]) {
    if (f.design === undefined) legacyIds.push(f.id);
    if (!f.id || props.has(f.id)) throw new Error(`town.json: duplicate or missing furniture id "${f.id}"`);
    if (!f.word || !f.ja) throw new Error(`town.json: furniture ${f.id} carries no word`);
    if (!Number.isFinite(f.price) || f.price < 0) throw new Error(`town.json: furniture ${f.id} has no price`);
    if (!(f.w >= 1) || !(f.d >= 1) || f.w % 1 || f.d % 1) throw new Error(`town.json: furniture ${f.id} has no whole footprint`);
    // ねられる ベッドは 人が 横に なれる 大きさ（おくゆき 3 マス）で、ねる 高さを 持つ。
    if (f.bed === true && (!(f.d >= 3) || !(f.sleepY > 0))) throw new Error(`town.json: bed ${f.id} is not somewhere to lie down`);
    if (f.price === 0) freeProps += 1;
    props.set(f.id, { ...f });
  }
  if (props.size < 4) throw new Error('town.json: a furniture shop of three things is not a shop');
  // The same promise the block shop makes: something to put down on the first visit.
  if (freeProps < 1) throw new Error('town.json: no furniture a child starts with');

  const plaza = raw.plaza || null;
  if (!plaza) throw new Error('town.json: no plaza');
  if (!(plaza.grid >= 4) || plaza.grid % 2) throw new Error('town.json: the plaza needs an even grid');
  if (!(plaza.height >= 2) || !(plaza.cap > 0)) throw new Error('town.json: the plaza is not a place to build');

  const rooms = [];
  let tier = 0;
  for (const r of raw.rooms || []) {
    if (r.tier !== tier + 1) throw new Error(`town.json: room ${r.id} is tier ${r.tier}, expected ${tier + 1}`);
    if (!(r.grid >= 4) || r.grid % 2) throw new Error(`town.json: room ${r.id} needs an even grid`);
    if (!(r.height >= 2) || !(r.cap > 0) || !(r.level >= 1)) throw new Error(`town.json: room ${r.id} is not a room`);
    if (!(r.props > 0)) throw new Error(`town.json: room ${r.id} holds no furniture`);
    if (tier && (r.grid <= rooms[tier - 1].grid || r.props <= rooms[tier - 1].props || r.price <= rooms[tier - 1].price)) {
      throw new Error(`town.json: room ${r.id} is not bigger than the one below it`);
    }
    tier = r.tier;
    rooms.push({ ...r });
  }
  if (rooms.length < 2) throw new Error('town.json: there is nowhere to move to');
  if (rooms[0].price !== 0) throw new Error('town.json: the first room is where a child starts, so it is free');

  return {
    island: { ...island, spotById },
    blocks, blockIds: [...blocks.keys()], props, propIds: [...props.keys()], legacyPropIds: legacyIds, plaza: { ...plaza }, rooms,
    starters: [...blocks.values()].filter((b) => b.price === 0).map((b) => b.id),
    propStarters: [...props.values()].filter((f) => f.price === 0).map((f) => f.id),
  };
}

export const TOWN = loadTown();
export const TOWN_ISLAND = TOWN.island;
export const BLOCKS = TOWN.blocks;
export const PROPS = TOWN.props;
// 前からの 31 しゅるい（town.json に 書いて ある 品）。お店の へんじに きろくごと 入れるのは これだけ：
// のこり（1000 いじょう）は ページが 同じ furniture-data.js から 作るので、送るのは「もっている id」だけ。
export const LEGACY_PROP_IDS = TOWN.legacyPropIds;
export const PLAZA = TOWN.plaza;
export const ROOMS = TOWN.rooms;
export const STARTER_BLOCKS = TOWN.starters;
export const STARTER_PROPS = TOWN.propStarters;

// キッチン（2026-11）：ひろい へや（tier 2）から、おくの かべに そって 4 マス（左から さがして はじめに あいて いる ところ）。
// 前から おいて ある かぐは けさない（増築した 子の かぐが きえない ように）：かぐの ない 4 マスに キッチンが できる。
// あいて いる ところが なければ キッチンは まだ ない（かぐを うごかすと できる）。キッチンの マスには あたらしく かぐを おけない。
export const KITCHEN_TIER = 2;
export function kitchenCells(tier, furniture = []) {
  if (tier < KITCHEN_TIER) return [];
  const half = roomOfTier(tier).grid / 2;
  const used = new Set(furniture.flatMap((p) => propCells(p).map((c) => `${c.x},${c.z}`)));
  for (let x0 = -half; x0 + 4 <= half; x0 += 1) {
    const cells = [0, 1, 2, 3].map((i) => ({ x: x0 + i, z: -half }));
    if (cells.every((c) => !used.has(`${c.x},${c.z}`))) return cells;
  }
  return [];
}
const onKitchen = (tier, prop, furniture) => { const k = kitchenCells(tier, furniture); return k.length > 0 && propCells(prop).some((c) => k.some((q) => q.x === c.x && q.z === c.z)); };
export const roomOfTier = (tier) => ROOMS.find((r) => r.tier === tier) || ROOMS[0];
export const nextRoom = (tier) => ROOMS.find((r) => r.tier === tier + 1) || null;

export const blockPayload = (b, owned) => ({ id: b.id, word: b.word, ja: b.ja, price: b.price, color: b.color, owned });
export const propPayload = (f, owned) => ({
  id: f.id, word: f.word, ja: f.ja, price: f.price, color: f.color, w: f.w, d: f.d, h: f.h, shape: f.shape, owned,
  // ベッドは ねられる（room-world.js）。ねる 高さと 足の 位置は 形ごとに ちがうので カタログが 持つ。
  ...(f.bed === true ? { bed: true, sleepY: Number(f.sleepY) || 0.78, sleepZ: Number(f.sleepZ) || 0.8 } : {}),
});

// ---- what a child owns and has built -----------------------------------------------

const ownedList = (raw, catalogue, starters) => {
  const owned = [...starters];             // the free kinds are everyone's from the start
  for (const id of Array.isArray(raw) ? raw : []) {
    if (typeof id === 'string' && catalogue.has(id) && !owned.includes(id)) owned.push(id);
  }
  return owned;
};

export const sanitizeBlocks = (raw) => ownedList(raw, BLOCKS, STARTER_BLOCKS);
export const sanitizeProps = (raw) => ownedList(raw, PROPS, STARTER_PROPS);

export const cellKey = (x, y, z) => `${x},${y},${z}`;

// ---- the plaza: blocks ---------------------------------------------------------------

// A saved lot is only as good as it can be checked: anything off the grid, above the
// ceiling, of a kind that is not owned, or past the capacity is simply not restored.
export function sanitizePlaza(raw, owned) {
  const half = PLAZA.grid / 2;
  const blocks = [];
  const seen = new Set();
  // A save from before the plaza existed kept its blocks in the room. They were built by
  // a child, so they move to the lot rather than vanishing.
  const list = Array.isArray(raw?.blocks) ? raw.blocks : Array.isArray(raw?.plaza?.blocks) ? raw.plaza.blocks : [];
  for (const cell of list) {
    const x = Math.floor(Number(cell?.x));
    const y = Math.floor(Number(cell?.y));
    const z = Math.floor(Number(cell?.z));
    const b = String(cell?.b || '');
    if (![x, y, z].every(Number.isFinite)) continue;
    if (Math.abs(x) >= half || Math.abs(z) >= half || y < 0 || y >= PLAZA.height) continue;
    if (!BLOCKS.has(b) || !owned.includes(b)) continue;
    const key = cellKey(x, y, z);
    if (seen.has(key)) continue;
    seen.add(key);
    blocks.push({ x, y, z, b });
    if (blocks.length >= PLAZA.cap) break;
  }
  return { blocks };
}

export function plazaPayload(state, owned) {
  return {
    name: 'ひろば', en: 'BUILD PLAZA', grid: PLAZA.grid, height: PLAZA.height, cap: PLAZA.cap,
    blocks: state.blocks.map((c) => ({ ...c })),
    owned: [...owned],
  };
}

// Placing one block. Everything a client could get wrong is a named refusal, because
// each one is something the page should be able to explain to a child.
export function place(state, owned, cell) {
  const half = PLAZA.grid / 2;
  const x = Math.floor(Number(cell?.x));
  const y = Math.floor(Number(cell?.y));
  const z = Math.floor(Number(cell?.z));
  const b = String(cell?.b || '');
  if (![x, y, z].every(Number.isFinite)) throw new TownError('nowhere');
  if (Math.abs(x) >= half || Math.abs(z) >= half || y < 0 || y >= PLAZA.height) throw new TownError('outside the plaza');
  if (!BLOCKS.has(b)) throw new TownError('no such block');
  if (!owned.includes(b)) throw new TownError('not bought');
  if (state.blocks.length >= PLAZA.cap) throw new TownError('plaza is full');
  const key = cellKey(x, y, z);
  if (state.blocks.some((c) => cellKey(c.x, c.y, c.z) === key)) throw new TownError('something is there');
  // Minecraft's own rule, because that is the game these children already know: a block
  // goes against a surface. The ground is a surface, and so is any face of a block that
  // is already there — so a wall can be built outwards, but nothing appears in mid-air.
  const touching = state.blocks.some((c) => Math.abs(c.x - x) + Math.abs(c.y - y) + Math.abs(c.z - z) === 1);
  if (y > 0 && !touching) throw new TownError('nothing to build on');
  const placed = { x, y, z, b };
  state.blocks.push(placed);
  return placed;
}

export function remove(state, cell) {
  const x = Math.floor(Number(cell?.x));
  const y = Math.floor(Number(cell?.y));
  const z = Math.floor(Number(cell?.z));
  const at = state.blocks.findIndex((c) => c.x === x && c.y === y && c.z === z);
  if (at < 0) throw new TownError('nothing there');
  // Anything can be dug out, including from under a stack. Blocks do not fall, exactly
  // as they do not in the game this is modelled on.
  const [gone] = state.blocks.splice(at, 1);
  return gone;
}

// ---- the room: furniture --------------------------------------------------------------

// Furniture stands on the floor and takes up a rectangle of it. A quarter turn swaps the
// two sides, which is the whole of what rotation means here.
export function footprint(item, rot) {
  const r = ((Math.floor(Number(rot)) % 4) + 4) % 4;
  return { r, w: r % 2 ? item.d : item.w, d: r % 2 ? item.w : item.d };
}

// Which floor cells a piece covers, anchored at its near corner.
export function propCells(prop) {
  const item = PROPS.get(prop.f);
  if (!item) return [];
  const { w, d } = footprint(item, prop.r);
  const cells = [];
  for (let x = 0; x < w; x += 1) for (let z = 0; z < d; z += 1) cells.push({ x: prop.x + x, z: prop.z + z });
  return cells;
}

const overlaps = (a, b) => propCells(a).some((c) => propCells(b).some((o) => o.x === c.x && o.z === c.z));

export function sanitizeRoom(raw, owned) {
  const tierIn = Number(raw?.tier);
  const room = roomOfTier(Number.isFinite(tierIn) ? Math.floor(tierIn) : 1);
  const half = room.grid / 2;
  const furniture = [];
  for (const item of Array.isArray(raw?.furniture) ? raw.furniture : []) {
    const f = String(item?.f || '');
    const x = Math.floor(Number(item?.x));
    const z = Math.floor(Number(item?.z));
    if (!PROPS.has(f) || !owned.includes(f)) continue;
    if (![x, z].every(Number.isFinite)) continue;
    const { r, w, d } = footprint(PROPS.get(f), item?.r);
    if (x < -half || z < -half || x + w > half || z + d > half) continue;
    const prop = { f, x, z, r };
    if (furniture.some((other) => overlaps(other, prop))) continue;
    furniture.push(prop);
    if (furniture.length >= room.props) break;
  }
  const out = { tier: room.tier, furniture };
  // 大工さんに たのんだ 増築（工事中）と、できあがった しらせ（まだ 子どもに 言って いない）。無ければ キーごと 無い。
  const build = sanitizeBuild(raw?.build, room.tier);
  if (build) out.build = build;
  if (Number(raw?.built) === room.tier && room.tier > 1) out.built = room.tier;
  return out;
}

// ---- 大工さんの 増築（2026-11）---------------------------------------------------------
//
// へやを 大きく する 道は 1 つだけ：大工さん（メインの島の じぶんの いえの となり）か ふどうさん（まちづくり島）で
// 「つぎの 大きさ」を たのむ → コインを はらう → 工事は ゲームの 中の 1 日（世界の 時計の ひとまわり）→ できあがり。
// ・1 だんずつ（とばせない）・工事は 1 つずつ・材料は 無い（コイン だけ）。
// ・時計は 回さない：`doneAt` を すぎた あと、つぎに 部屋が この 子の へやを さわる とき（settleBuild）に tier を 上げる。
// ・かぐは そのまま：マスは へやの まんなかが 原点なので、大きい へやは 前の へやを そのまま ふくむ。
// BUILD_DAY_SEC は 検査・デモ用（FARM_DAY_SEC と 同じ 考え）。ふだんは 世界の 時計の 1 しゅう（705 秒）。
export const BUILD_MS = Math.max(1, Number(process.env.BUILD_DAY_SEC) || CYCLE_SEC) * 1000;

export function sanitizeBuild(raw, tier) {
  const want = Math.floor(Number(raw?.tier));
  const doneAt = Number(raw?.doneAt);
  if (!Number.isFinite(want) || !Number.isFinite(doneAt) || doneAt <= 0) return null;
  // たのめるのは「いまの つぎ」だけ。ちがう 段の 工事が 保存に あっても 読まない。
  if (want !== tier + 1 || !nextRoom(tier)) return null;
  return { tier: want, doneAt: Math.floor(doneAt) };
}

// 工事が おわって いたら へやを 大きく する。おわった とき true（`state.built` が「まだ 言って いない しらせ」）。
export function settleBuild(state, now = Date.now()) {
  const job = state?.build;
  if (!job) return false;
  if (now < job.doneAt) return false;
  delete state.build;
  const next = nextRoom(state.tier);
  if (!next || next.tier !== job.tier) return false;
  state.tier = next.tier;
  state.built = next.tier;
  return true;
}

// たのむ。コインを 引くのは 呼んだ がわ（部屋）＝ここは きまり だけ。返すのは たのんだ へや（値段つき）。
export function orderBuild(state, { coins = 0, tier = null, now = Date.now() } = {}) {
  settleBuild(state, now);
  if (state.build) throw new TownError('already building');
  const next = nextRoom(state.tier);
  if (!next) throw new TownError('biggest already');
  if (tier !== null && tier !== undefined && Math.floor(Number(tier)) !== next.tier) throw new TownError('one step at a time');
  if (!(coins >= next.price)) throw new TownError('not enough coins');
  state.build = { tier: next.tier, doneAt: now + BUILD_MS };
  return next;
}

const ladderRow = (r) => ({ tier: r.tier, id: r.id, name: r.name, en: r.en, grid: r.grid, props: r.props, price: r.price });
// 大工さんの メニューに 出す もの ぜんぶ。`left` は のこり ミリ秒（ページの 時計と サーバーの 時計は そろって いないので、のこりで わたす）。
export function buildPayload(state, now = Date.now()) {
  return {
    tier: roomOfTier(state.tier).tier,
    rooms: ROOMS.map(ladderRow),
    build: state.build ? { tier: state.build.tier, left: Math.max(0, state.build.doneAt - now) } : null,
    dayMs: BUILD_MS,
  };
}

// ---- じぶんの いえ（メインの島）と はじめの かぐ ---------------------------------------
//
// だれでも はじめから メインの島に じぶんの いえを もっている（main_island.json の spots の kind "my_home"）。
// 戸口の 中は まちづくり島の door と 同じ マイルーム。部屋（ClassRoom）は ここの 位置で「いえの 前か」を 見る。
// 場所が データに 無ければ null（まちづくり島の door だけが 入口の まま）。
export function loadMainHome(file = new URL(`../../../client/dist/${MAIN_FILE}`, import.meta.url)) {
  let island = null;
  try { island = JSON.parse(readFileSync(file, 'utf8')).island; } catch { return null; }
  const spot = (island?.spots || []).find((sp) => sp.kind === 'my_home');
  if (!spot || ![island.x, island.z, spot.x, spot.z].every(Number.isFinite)) return null;
  return {
    island: { id: island.id, x: island.x, z: island.z, radius: island.radius ?? 5 },
    spot: { id: spot.id, kind: spot.kind, name: spot.ja, ja: spot.ja, en: spot.en, wx: island.x + spot.x, wz: island.z + spot.z },
  };
}
export const MAIN_HOME = loadMainHome();

// からっぽの へやでは もようがえが できないので、はじめて へやを 読んだ ときに 1 回だけ かぐを わたして 置く。
// 置き場所は いちばん 小さい へや（8 × 8）に おさまる マス。戸口（x -1〜0, z 2〜3）の 前は あける。
export const STARTER_ROOM = [
  { f: 'bed', x: -4, z: -4, r: 0 },
  { f: 'table', x: 1, z: -4, r: 0 },
  { f: 'chair', x: 1, z: -3, r: 0 },
  { f: 'plant', x: 3, z: -4, r: 0 },
  { f: 'rug', x: -1, z: -1, r: 0 },
  { f: 'pc', x: -1, z: -4, r: 0 },         // オンライン ショッピングの パソコン（2026-11）
].filter((p) => PROPS.has(p.f));

// パソコン（かぐを 買う 入口）は だれの へやにも 1 台。あたらしい へやは 上の STARTER_ROOM で 置く。
// **前から へやを もって いる 子**（starter は もう true）にも 1 回だけ：あいて いる ゆかに 置く。置けなければ
// （いっぱい・すきまが ない）もちものに 入れるだけ＝子どもが じぶんで 置ける。`room_json.pc` が しるし（starter と 同じ 考え）。
export const PC_ID = 'pc';
export function grantPc(state, owned, raw) {
  if (!PROPS.has(PC_ID)) return state;
  if (!owned.includes(PC_ID)) owned.push(PC_ID);
  if (raw?.pc === true) { state.pc = true; return state; }
  if (!state.furniture.some((p) => p.f === PC_ID)) {
    const half = roomOfTier(state.tier).grid / 2;
    // おくの かべぎわから 手前へ・左から 右へ。戸口の 前（x -2〜1・いちばん 手前の 2 れつ）は あける。
    search: for (let z = -half; z < half; z += 1) {
      for (let x = -half; x < half; x += 1) {
        if (z >= half - 2 && x >= -2 && x <= 1) continue;
        try { placeProp(state, owned, { f: PC_ID, x, z, r: 0 }); break search; } catch (err) {
          if (!(err instanceof TownError)) throw err;
          if (err.message === 'room is full') break search;
        }
      }
    }
  }
  state.pc = true;
  return state;
}

// `raw` は 保存の room_json、`state` は sanitizeRoom の 結果、`owned` は もっている かぐ（ここで ふえる）。
// 1 回 わたしたら `starter: true` が room_json に のこり、子どもが ぜんぶ かたづけても 二度と わたさない。
// 前から かぐを 置いて いた 子の へやには さわらない（しるしだけ つける）。コインは うごかない。
export function starterRoom(state, owned, raw) {
  if (raw?.starter === true) { state.starter = true; return grantPc(state, owned, raw); }
  if (!state.furniture.length) {
    for (const piece of STARTER_ROOM) {
      if (!owned.includes(piece.f)) owned.push(piece.f);
      // 置けるか どうかは いつもの placeProp が きめる（へやの 外・かさなり・いっぱい は とばす）。
      try { placeProp(state, owned, piece); } catch (err) { if (!(err instanceof TownError)) throw err; }
    }
  }
  state.starter = true;
  return grantPc(state, owned, raw);
}

export function roomPayload(state, owned) {
  const room = roomOfTier(state.tier);
  return {
    tier: room.tier, name: room.name, en: room.en, grid: room.grid, height: room.height, cap: room.props,
    furniture: state.furniture.map((p) => ({ ...p })),
    owned: [...owned],
    next: nextRoom(room.tier),
    kitchen: kitchenCells(room.tier, state.furniture),   // キッチンの マス（ここには かぐを おけない・page の room-world が キッチンを たてる）
  };
}

export function placeProp(state, owned, msg) {
  const room = roomOfTier(state.tier);
  const half = room.grid / 2;
  const f = String(msg?.f || '');
  const x = Math.floor(Number(msg?.x));
  const z = Math.floor(Number(msg?.z));
  if (![x, z].every(Number.isFinite)) throw new TownError('nowhere');
  if (!PROPS.has(f)) throw new TownError('no such furniture');
  if (!owned.includes(f)) throw new TownError('not bought');
  if (state.furniture.length >= room.props) throw new TownError('room is full');
  const { r, w, d } = footprint(PROPS.get(f), msg?.r);
  if (x < -half || z < -half || x + w > half || z + d > half) throw new TownError('outside the room');
  const prop = { f, x, z, r };
  if (state.furniture.some((other) => overlaps(other, prop))) throw new TownError('something is there');
  if (onKitchen(state.tier, prop, state.furniture)) throw new TownError('kitchen is there');
  state.furniture.push(prop);
  return prop;
}

// Furniture is taken away by pointing at any square of it, not at the corner it happens
// to be anchored on: a child aims at the sofa, not at the sofa's origin.
export function removeProp(state, msg) {
  const x = Math.floor(Number(msg?.x));
  const z = Math.floor(Number(msg?.z));
  const at = state.furniture.findIndex((p) => propCells(p).some((c) => c.x === x && c.z === z));
  if (at < 0) throw new TownError('nothing there');
  const [gone] = state.furniture.splice(at, 1);
  return gone;
}
