import { SUPER_ITEMS } from '../../../client/dist/super-data.js';
// おなか（空腹ゲージ）と メインの島の 3 つの屋台 — マインクラフトの おなかと同じ考え。
//
// ・おなかは 0〜20 点（画面は 🍗 10 こ。1 こ＝2 点）。**クラスに つながっている間だけ** 減る（RATE_MS ごとに 1 点）。
//   家に帰っている間は減らない（月曜に来たら へっていた、は 子どもに 理不尽）。
// ・0 になっても しなない。歩くのが おそくなるだけ（SLOW。きめるのは ページの net.speed）。
// ・屋台（くだものや・スイーツ・のみもの）で U-Speak コインで 買う → かばんに 入る → いつでも どの島でも たべる。
// 値段・おなかの ふえかた・残りは 全部ここ（部屋）が決める。ページは 並べて、押されたら 頼むだけ。
import { readFileSync } from 'node:fs';
import { MAIN_FILE } from '../../../client/dist/main-layout.js';   // メインの島の データ（配置 v1／v2 の きりかえ）

export const MAX = 20;
export const RATE_MS = Number(process.env.FOOD_RATE_MS) || 240_000; // 1 点へるのに 4 分（まんぷくから 0 まで 80 分＝授業 1 回では まず 0 に ならない）。検査だけ 縮める
// 2026-11：Web 版では おなかが へらない（「どうぶつの森にも ない」）。たべものは 買って たべる たのしみだけ のこす。
// へる しくみは FOOD_HUNGER=on（または 検査の FOOD_RATE_MS）の ときだけ うごく。
export const HUNGER_ON = process.env.FOOD_HUNGER === 'on' || !!process.env.FOOD_RATE_MS;
export const SLOW = 0.6;            // 0 のときの 歩く はやさ
export const BAG_MAX = 9;           // 1 しゅるい 9 こまで

export class FoodError extends Error {}

// 屋台と 食べ物。英語の名前は ことばの学習でもある（画面は 英語を大きく、読み上げも 英語）。
export const SHOPS = {
  fruit: { en: 'Fruit Stand', ja: 'くだものや', icon: '🍎', items: [
    { id: 'apple', icon: '🍎', en: 'apple', ja: 'りんご', price: 6, fill: 3 },
    { id: 'banana', icon: '🍌', en: 'banana', ja: 'バナナ', price: 8, fill: 4 },
    { id: 'watermelon', icon: '🍉', en: 'watermelon', ja: 'すいか', price: 15, fill: 8 },
  ] },
  sweets: { en: 'Sweets', ja: 'スイーツ', icon: '🍰', items: [
    { id: 'cookie', icon: '🍪', en: 'cookie', ja: 'クッキー', price: 5, fill: 2 },
    { id: 'donut', icon: '🍩', en: 'donut', ja: 'ドーナツ', price: 10, fill: 5 },
    { id: 'cake', icon: '🍰', en: 'cake', ja: 'ケーキ', price: 18, fill: 9 },
  ] },
  drinks: { en: 'Drinks', ja: 'のみもの', icon: '🧃', items: [
    { id: 'milk', icon: '🥛', en: 'milk', ja: 'ぎゅうにゅう', price: 5, fill: 2 },
    { id: 'juice', icon: '🧃', en: 'orange juice', ja: 'オレンジジュース', price: 8, fill: 4 },
    { id: 'smoothie', icon: '🥤', en: 'smoothie', ja: 'スムージー', price: 12, fill: 6 },
  ] },
};
// U-Speak島の Sunny Bakery（パンや・2026-11）。メインの島の 屋台とは べつ（main_island.json の 屋台には 入らない）。
// クロワッサンは Oliver と「I'd like a croissant, please.」を れんしゅう した 子だけ 買える（`learn`：
// U-Speak島の 会話の 正しい へんじに その 名前が 出て きたら おぼえた ことに なる＝learnFromPhrase）。
// ケーキは スイーツの 屋台と 同じ 品（id も 値段も 同じ）。
export const BAKERY = { en: 'Sunny Bakery', ja: 'サニー ベーカリー', icon: '🥐', items: [
  { id: 'croissant', icon: '🥐', en: 'croissant', ja: 'クロワッサン', price: 7, fill: 3, learn: true },
  { id: 'bread', icon: '🍞', en: 'bread', ja: 'しょくパン', price: 6, fill: 3, unit: 'loaf' },
  { id: 'cake', icon: '🍰', en: 'cake', ja: 'ケーキ', price: 18, fill: 9 },
] };
// メインの島の スーパー（2026-11）：りょうりの ざいりょう。屋台とは べつ（すきな たべもの・屋台の 場所の 検査は かえない）。
// 場所は main_island.json の kind 'super_shop'（id 'supermarket'）と その 中（venue.js の space `in:main:supermarket`）。
export const SUPER = { en: 'Supermarket', ja: 'スーパー', icon: '🛒', items: SUPER_ITEMS.map((it) => ({ ...it })) };
// じぶんの いえの キッチン（増築した へや）で つくる りょうり。売って いない（つくる だけ）。住民に あげると ふつうの 2 ばい なかよし。
export const DISHES = [
  { id: 'sandwich', icon: '🥪', en: 'sandwich', ja: 'サンドイッチ', fill: 8, needs: ['bread', 'egg', 'lettuce'] },
  { id: 'pancake', icon: '🥞', en: 'pancakes', ja: 'パンケーキ', fill: 8, needs: ['flour', 'egg', 'milk'] },
  { id: 'pizza', icon: '🍕', en: 'pizza', ja: 'ピザ', fill: 10, needs: ['flour', 'tomato', 'cheese'] },
  { id: 'curry', icon: '🍛', en: 'curry and rice', ja: 'カレーライス', fill: 12, needs: ['rice', 'carrot', 'potato'] },
  { id: 'salad', icon: '🥗', en: 'salad', ja: 'サラダ', fill: 6, needs: ['lettuce', 'tomato', 'carrot'] },
  { id: 'omelet', icon: '🍳', en: 'omelet', ja: 'オムレツ', fill: 7, needs: ['egg', 'milk', 'cheese'] },
];
export const DISH_GIFT_POINTS = 2;   // てりょうりの なかよし（ふつうは 1）
// 屋台と パンやと スーパーを あわせた お店の 表（買う・メニュー）。屋台の 場所の 検査（loadStalls）は SHOPS だけ。
export const ALL_SHOPS = { ...SHOPS, bakery: BAKERY, super: SUPER };
// 屋台の 品（前からの 順）→ パンやだけの 品。ケーキは 屋台の まま（shop: 'sweets'）。
const STALL_ITEMS = Object.entries(SHOPS).flatMap(([shop, s]) => s.items.map((it) => [it.id, { ...it, shop }]));
export const ITEMS = new Map([...STALL_ITEMS, ...BAKERY.items.filter((it) => !STALL_ITEMS.some(([id]) => id === it.id)).map((it) => [it.id, { ...it, shop: 'bakery' }])]);
for (const it of SUPER.items) if (!ITEMS.has(it.id)) ITEMS.set(it.id, { ...it, shop: 'super' });
for (const d of DISHES) ITEMS.set(d.id, { id: d.id, icon: d.icon, en: d.en, ja: d.ja, fill: d.fill, shop: 'kitchen', dish: true });
export const RECIPES = new Map(DISHES.map((d) => [d.id, d]));

// キッチンで つくる：ざいりょうを 1 こずつ つかって りょうりを 1 こ。
export function cook(f, dishId) {
  const d = RECIPES.get(String(dishId || ''));
  if (!d) throw new FoodError('no such recipe');
  const missing = d.needs.filter((id) => !(f.bag[id] > 0));
  if (missing.length) { const e = new FoodError('missing'); e.missing = missing; throw e; }
  if ((f.bag[d.id] || 0) >= BAG_MAX) throw new FoodError('bag full');
  for (const id of d.needs) { f.bag[id] -= 1; if (f.bag[id] <= 0) delete f.bag[id]; }
  f.bag[d.id] = (f.bag[d.id] || 0) + 1;
  return d;
}
export function recipesPayload() {
  return DISHES.map((d) => ({ id: d.id, icon: d.icon, en: d.en, ja: d.ja, fill: d.fill, needs: d.needs.map((id) => { const it = ITEMS.get(id); return { id, icon: it.icon, en: it.en, ja: it.ja }; }) }));
}
// パンやの 場所：U-Speak島（willow）の Sunny Bakery の 戸口（client/dist/buildings.js の bakery と 同じ）と その 中（in:bakery）。
export const BAKERY_DOOR = { island: 'willow', x: -12, z: -0.85, reach: 4, inside: 'in:bakery' };

// U-Speak島の 会話で 正しく 言えた 文（例「I'd like a croissant, please.」）から、おぼえた 品を ひろう。
// 名前が 文に 出て くれば よい（lesson-data.js の 書きかえに 強い ように 文の 形は 見ない）。
export function learnFromPhrase(f, text) {
  const said = String(text || '').toLowerCase();
  const got = [];
  for (const it of BAKERY.items) {
    if (!it.learn || (f.learned || []).includes(it.id)) continue;
    if (new RegExp(`\\b${it.en}s?\\b`).test(said)) { f.learned = [...(f.learned || []), it.id]; got.push(it.id); }
  }
  return got;
}
export const knows = (f, id) => (f.learned || []).includes(id);

// 屋台の場所は メインの島の データ（main_island.json の island.spots の kind "food_shop"）。部屋は そこに立っているかを見る。
export function loadStalls(file = new URL(`../../../client/dist/${MAIN_FILE}`, import.meta.url)) {
  const island = JSON.parse(readFileSync(file, 'utf8')).island;
  if (!island) throw new Error('main_island.json: no island');
  const stalls = new Map();
  const shops = new Map();      // ほかの お店（wear_shop / block_shop / land_shop）。部屋が 位置を 見るのに使う
  for (const sp of island.spots) {
    if ((/_shop$/.test(sp.kind) && sp.kind !== 'food_shop') || sp.kind === 'fish_buy') shops.set(sp.kind, { ...sp, wx: island.x + sp.x, wz: island.z + sp.z });
    if (sp.kind !== 'food_shop') continue;
    if (!SHOPS[sp.shop]) throw new Error(`main_island.json: unknown food shop ${sp.shop}`);
    stalls.set(sp.shop, { ...sp, wx: island.x + sp.x, wz: island.z + sp.z });
  }
  for (const shop of Object.keys(SHOPS)) if (!stalls.has(shop)) throw new Error(`main_island.json: no stall for ${shop}`);
  return { island: { id: island.id, x: island.x, z: island.z, radius: island.radius ?? 5 }, stalls, shops };
}
export const STALLS = loadStalls();

const clampInt = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.floor(Number(v) || 0)));

// はじめての 子は りんごを 2 こ もって くる（おなかが へっても すぐ たべられる）。
// STARTER_FOOD は どの 住民の にがてな ものにも しない（villager-talk.js の dislikeOf）＝さいしょの 2 こは かならず ❤ が ふえる。
export const STARTER_FOOD = 'apple';
export function blankFood() { return { h: MAX, at: 0, bag: { [STARTER_FOOD]: 2 }, friends: {} }; }

// 保存から読む。`at` は保存しない（つながった ときに 動きはじめる）。
export function sanitizeFood(raw) {
  const f = blankFood();
  if (!raw || typeof raw !== 'object') return f;
  if (Number.isFinite(Number(raw.h))) f.h = Math.max(0, Math.min(MAX, Number(raw.h)));
  if (raw.bag && typeof raw.bag === 'object') {
    for (const [id, n] of Object.entries(raw.bag)) if (ITEMS.has(id)) { const k = clampInt(n, 0, BAG_MAX); if (k) f.bag[id] = k; }
  }
  // おぼえた 品（会話で れんしゅうした 文の 品・パンやで 買える）。
  if (Array.isArray(raw.learned)) f.learned = [...new Set(raw.learned.filter((id) => ITEMS.get(id)?.learn))];
  // なかよし（住民に たべものを あげた 点）。古い 保存には ない ＝ からの まま。
  if (raw.friends && typeof raw.friends === 'object') {
    for (const [key, v] of Object.entries(raw.friends).slice(0, FRIENDS_MAX)) {
      if (!FRIEND_KEY.test(key) || !v || typeof v !== 'object') continue;
      const p = clampInt(v.p, 0, FRIEND_CAP);
      const n = clampInt(v.n, 0, GIFTS_PER_DAY);
      if (!p && !n) continue;
      f.friends[key] = { p, d: typeof v.d === 'string' && /^\d{4}-\d\d-\d\d$/.test(v.d) ? v.d : '', n, ...(v.f ? { f: 1 } : {}) };
    }
  }
  return f;
}

export function hungerNow(f, now = Date.now()) {
  if (!f.at) return f.h;
  return Math.max(0, f.h - (now - f.at) / RATE_MS);
}
// 減っている時間を 止める（きれたとき）・動かす（つながったとき）。
export function pause(f, now = Date.now()) { f.h = hungerNow(f, now); f.at = 0; return f; }
export function resume(f, now = Date.now()) { if (!HUNGER_ON) { f.h = MAX; return f; } if (!f.at) f.at = now; return f; }
export const forSave = (f, now = Date.now()) => ({ h: Math.round(hungerNow(f, now) * 100) / 100, bag: f.bag, friends: f.friends || {}, ...(f.learned?.length ? { learned: f.learned } : {}) });

// qty：いちどに 1〜3 こ（英語で「Two apples, please.」と たのむ・shop-order.js）。
export function buy(f, shop, id, coins, qty = 1) {
  const s = ALL_SHOPS[shop];
  if (!s) throw new FoodError('no such shop');
  const it = s.items.find((x) => x.id === id);
  if (!it) throw new FoodError('not sold here');
  if (it.learn && !knows(f, id)) throw new FoodError('not learned');
  if ((f.bag[id] || 0) + qty > BAG_MAX) throw new FoodError('bag full');
  if (coins < it.price * qty) throw new FoodError('not enough coins');
  return it;
}
export function addToBag(f, id) { f.bag[id] = Math.min(BAG_MAX, (f.bag[id] || 0) + 1); }

export function eat(f, id, now = Date.now()) {
  const it = ITEMS.get(id);
  if (!it) throw new FoodError('no such food');
  if (!f.bag[id]) throw new FoodError('none left');
  const before = hungerNow(f, now);
  if (HUNGER_ON && before >= MAX - 0.01) throw new FoodError('full');
  f.bag[id] -= 1;
  if (!f.bag[id]) delete f.bag[id];
  f.h = Math.min(MAX, before + it.fill);
  if (f.at) f.at = now;
  return { item: it, before, after: f.h };
}

// ---- 住民に たべものを あげる（なかよし）--------------------------------------------------
// 持っている たべものを 1 こ わたすと、その 住民（`島:場所`）との 点が 1 ふえる（❤ の 1/3）。すきな たべものなら ❤ 1 こぶん（3 点）。
// 2026-11：「食べ物 あげても ハート ふえない」— 1 こ 1 点・3 点で ❤ 1 こ・1 日 3 こ なので、はじめの 2 こでは ❤ の 数が かわらなかった
// （はじめての 子の かばんは りんご 2 こ）。画面は ❤ の 1/3 ずつ ぬる（npc-talk.js・food-give.js）・すきな ものは まるごと ❤ 1 こ。
// 3 点で ❤ 1 こ、❤ は 10 こまで。コインも XP も うごかない。1 秒に 1 回・1 人に 1 日（日本の 日づけ）3 回まで。
// 住民の そばに いるかは 見ない（島ごとに 形が ちがう）。見るのは 名前の 形と、その たべものを 持っているか だけ。
export const HEARTS_MAX = 10;
export const POINTS_PER_HEART = 3;
export const FRIEND_CAP = HEARTS_MAX * POINTS_PER_HEART;
// 検査だけ ふやせる（ブラウザの 検査で ❤ 3 こまで あげる ため。FOOD_RATE_MS と 同じ 考えかた）。ふだんは 3。
export const GIFTS_PER_DAY = Math.max(1, Math.min(99, Math.floor(Number(process.env.FOOD_GIFTS_PER_DAY)) || 3));
// ❤ が この 数に なると、その 住民の いえに よんで もらえる（npc-home.js）。きめるのは ここ（部屋の home:visit）。
export const INVITE_HEARTS = 3;
// すきな たべものの 点（まるごと ❤ 1 こ）。
export const FAVOURITE_POINTS = POINTS_PER_HEART;
export const GIFT_GAP_MS = 1000;
const FRIENDS_MAX = 300;
const FRIEND_KEY = /^[a-z0-9_]{1,24}:[a-z0-9_-]{1,40}$/;
const giftDay = (now) => new Date(now + 9 * 3600e3).toISOString().slice(0, 10);

export const friendKey = (island, spot) => {
  const key = `${typeof island === 'string' ? island : ''}:${typeof spot === 'string' ? spot : ''}`;
  if (!FRIEND_KEY.test(key)) throw new FoodError('no such villager');
  return key;
};
// その 住民の だいすきな たべもの：名前の ハッシュで きまる（いつも 同じ・データは ふやさない）。
export function favouriteOf(key) {
  let h = 2166136261;
  for (let i = 0; i < key.length; i += 1) { h ^= key.charCodeAt(i); h = Math.imul(h, 16777619); }
  const ids = STALL_ITEMS.map(([id]) => id);   // 屋台の 9 しゅるい（パンやの 品を 足しても すきな ものが かわらない ように）
  return ids[(h >>> 0) % ids.length];
}
const heartsOf = (p) => Math.floor(p / POINTS_PER_HEART);

export function give(f, island, spot, id, now = Date.now()) {
  const key = friendKey(island, spot);
  const it = ITEMS.get(id);
  if (!it) throw new FoodError('no such food');
  if (!f.bag[id]) throw new FoodError('none left');
  if (f.gaveAt && now - f.gaveAt < GIFT_GAP_MS) throw new FoodError('too fast');
  if (!f.friends) f.friends = {};
  const today = giftDay(now);
  const cur = f.friends[key] || { p: 0, d: today, n: 0 };
  if (cur.d !== today) { cur.d = today; cur.n = 0; }
  if (cur.p >= FRIEND_CAP) throw new FoodError('best friends');
  if (cur.n >= GIFTS_PER_DAY) throw new FoodError('enough today');
  if (!f.friends[key] && Object.keys(f.friends).length >= FRIENDS_MAX) throw new FoodError('too many friends');
  const favourite = favouriteOf(key) === id;
  const before = cur.p;
  cur.p = Math.min(FRIEND_CAP, cur.p + (favourite ? FAVOURITE_POINTS : it.dish ? DISH_GIFT_POINTS : 1));   // てりょうりは 2
  cur.n += 1;
  if (favourite) cur.f = 1;
  f.friends[key] = cur;
  f.bag[id] -= 1;
  if (!f.bag[id]) delete f.bag[id];
  f.gaveAt = now;
  return { key, item: it, favourite, gained: cur.p - before, points: cur.p, hearts: heartsOf(cur.p), heartUp: heartsOf(cur.p) > heartsOf(before), left: GIFTS_PER_DAY - cur.n };
}

// 画面に わたす なかよしの 表。だいすきな たべものは、1 回 あてた あとだけ 教える。
export function friendsPayload(f, now = Date.now()) {
  const today = giftDay(now);
  const out = {};
  for (const [key, v] of Object.entries(f.friends || {})) {
    out[key] = { points: v.p, hearts: heartsOf(v.p), left: v.d === today ? Math.max(0, GIFTS_PER_DAY - v.n) : GIFTS_PER_DAY, ...(v.f ? { favourite: favouriteOf(key) } : {}), ...(heartsOf(v.p) >= INVITE_HEARTS ? { invited: true } : {}) };
  }
  return out;
}

// いえに あそびに いく：❤ が INVITE_HEARTS こ 以上の 住民だけ。何も へらない・何も ふえない（コインも XP も）。1 秒に 1 回。
export function visitHome(f, key, now = Date.now()) {
  if (typeof key !== 'string' || !FRIEND_KEY.test(key)) throw new FoodError('no such villager');
  if (f.visitAt && now - f.visitAt < GIFT_GAP_MS) throw new FoodError('too fast');
  f.visitAt = now;
  const hearts = heartsOf(f.friends?.[key]?.p || 0);
  if (hearts < INVITE_HEARTS) throw new FoodError('not friends yet');
  return { key, hearts };
}

export function foodPayload(f, now = Date.now()) {
  return {
    friends: friendsPayload(f, now), friendRules: { max: HEARTS_MAX, per: POINTS_PER_HEART, perDay: GIFTS_PER_DAY, invite: INVITE_HEARTS },
    hunger: Math.round(hungerNow(f, now) * 100) / 100, max: MAX, rateMs: f.at ? RATE_MS : 0, slow: SLOW, hungerOn: HUNGER_ON,
    bag: Object.entries(f.bag).map(([id, n]) => { const it = ITEMS.get(id); return { id, n, icon: it.icon, en: it.en, ja: it.ja, fill: it.fill }; }),
  };
}

export function menuPayload(shop, f = null) {
  const s = ALL_SHOPS[shop];
  // learn の 品：まだ れんしゅう して いない 子には locked（カードは 見せる＝「Oliver と れんしゅう しよう」）。
  return { shop, en: s.en, ja: s.ja, icon: s.icon, items: s.items.map((it) => ({ ...it, ...(it.learn ? { locked: !(f && knows(f, it.id)) } : {}) })) };
}
