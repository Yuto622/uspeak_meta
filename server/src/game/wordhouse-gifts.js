// 英単語ハウスの ごほうび：正解した 英単語が、その 物に なる（報酬の 設計書 v1.1 の 2 章・2026-11）。
//
//   食べ物（milk, apple）      → その 食べ物が かばんへ（food.js の addToBag。屋台と 同じ 品・住民に あげられる）
//   家具（bed, chair, clock）  → その 家具が マイルームの 持ち物へ（town.js の props。色ちがい）
//   身につける 物（cap, bag）   → その きせかえへ（wardrobe.json。色ちがい）
//   それ以外（run, happy, dog） → 絵つきの 単語カード（たんごちょう）。どうぶつ（なかまの たまご・牧場の 動物）は あとで。
//
// きまり（配りすぎない：お店で 買う 理由を のこす）：
//   - **1 回で 正解した ときだけ**。2 回目の 正解・まちがいは なにも ない（当てずっぽうより ちゃんと 読む ほうが 得）。
//   - 家具と きせかえは 少し めずらしい 色ちがい（もって いない もの）。全部 もって いれば 単語カード。
//   - 1 つの 単語は 1 日 1 回まで。物（食べ物・家具・きせかえ）は 1 日 ITEM_DAY_CAP こまで。のこりは 単語カード。
//   - 10 問 ぜんぶ 1 回で 正解 → その 家の テーマ家具（イージー＝本だな …）。1 けん 1 日 1 回。
// きめるのは ここ（部屋は これを よんで、持ち物に 入れて 記録する）。日づけは 日本時間。
import { ITEMS as FOOD_ITEMS } from './food.js';
import { PROPS } from './town.js';
import { WARDROBE } from './wardrobe.js';
import { readFileSync } from 'node:fs';

export const ITEM_DAY_CAP = 12;
export const WORD_DAY_CAP = 40;   // 1 日に 記録する 単語の 数（記録が ふくらまない ように）

// 単語 → 物。**ほんとうに 同じ 物が ある 単語だけ**（無い ものは 単語カード）。
const FOOD = { apple: 'apple', banana: 'banana', watermelon: 'watermelon', cookie: 'cookie', donut: 'donut', cake: 'cake', milk: 'milk', juice: 'juice', bread: 'bread', croissant: 'croissant', smoothie: 'smoothie' };
const FURNITURE = {
  chair: 'chair', table: 'table', bed: 'bed', sofa: 'sofa', clock: 'clock', lamp: 'lamp', light: 'lamp', piano: 'piano',
  computer: 'pc', desk: 'pc', television: 'tv', tv: 'tv', rug: 'rug', cushion: 'cushion', vase: 'vase', mirror: 'mirror',
  curtain: 'curtain', bookshelf: 'shelf', shelf: 'shelf', 'teddy bear': 'teddy', plant: 'plant', wardrobe: 'wardrobe',
};
// きせかえ：単語 → 候補（さいしょは ふつう、あとは 色ちがい）。高い 物（200 コインより 上）は 入れない。
const WEAR = {
  cap: ['cap-red', 'cap-navy', 'cap-green', 'cap-yellow', 'cap-pink', 'cap-white', 'cap-orange'],
  hat: ['cap-red', 'cap-navy', 'cap-green', 'cap-yellow', 'straw', 'party'],
  bag: ['backpack', 'backpack-red', 'backpack-blue', 'backpack-pink', 'backpack-yellow'],
  backpack: ['backpack', 'backpack-red', 'backpack-blue', 'backpack-pink', 'backpack-yellow'],
  glasses: ['glasses', 'glasses-red', 'glasses-blue'],
  scarf: ['scarf', 'scarf-blue', 'scarf-green', 'scarf-yellow', 'scarf-white'],
  tie: ['tie', 'tie-red', 'tie-green', 'tie-pink'],
  ribbon: ['bow', 'bow-blue', 'bow-yellow', 'bow-purple'],
  balloon: ['balloon', 'balloon-blue', 'balloon-yellow', 'balloon-green'],
  kite: ['kite'], camera: ['camera'] /* 220 は 高い → 下で はずす */, whistle: ['whistle'], apron: ['apron', 'apron-pink', 'apron-blue'],
  sunglasses: ['shades', 'shades-pink', 'shades-blue'], mask: ['mask', 'mask-pink', 'mask-black'],
};
// 色ちがいの 家具は「ふつうの 木と 色」だけ（金・ロイヤル・ベルベット などは お店で）。
const PROP_STYLES = ['pine', 'oak', 'white', 'red', 'blue', 'mint', 'pink', 'stripe', 'dots', 'check', 'floral', 'sea', 'forest', 'denim', 'candy'];
// 10 問 ぜんぶ 1 回で 正解の テーマ家具。
export const THEME = { hut_easy: 'shelf', hut_medium: 'piano', hut_hard: 'pc' };
const WEAR_MAX_PRICE = 200;

const WEAR_BY_ID = new Map(WARDROBE.items.map((it) => [it.id, it]));
// 単語カードの 絵（ジムの 110 語の 絵文字）。カードは こたえた あとに だけ 出る ので 答えを 教えない。
const CARD_PIC = new Map(JSON.parse(readFileSync(new URL('./gym-words.json', import.meta.url), 'utf8')).words.map((x) => [x.en.toLowerCase(), x.emoji]));
export const norm = (w) => String(w ?? '').trim().toLowerCase();

// どの 種類か（テスト・画面の ため）。
export function kindOfWord(word) {
  const w = norm(word);
  if (FOOD[w] && FOOD_ITEMS.has(FOOD[w])) return 'food';
  if (FURNITURE[w] && PROPS.has(FURNITURE[w])) return 'prop';
  if (WEAR[w]) return 'wear';
  return 'card';
}

// ページが 3D を 作る ための 形（furniture-real.js の furnitureModel にそのまま わたせる カタログの 行。値段は 入れない）。
const propModel = (p) => { const { price, ...rest } = p; return rest; };
const propVariants = (base) => PROP_STYLES.map((s) => `${base}-${s}`).filter((id) => PROPS.has(id));
const pick = (list, rng) => list[Math.floor(rng() * list.length)];

// 1 つの 単語の ごほうびの 中身（まだ 入れない）。owned = { props, wear, bag }。
export function giftFor(word, ja, { props = [], wear = [], bag = {}, rng = Math.random } = {}) {
  const w = norm(word);
  const card = { kind: 'card', id: `card:${w}`, en: w, ja: String(ja || ''), rare: false, ...(CARD_PIC.has(w) ? { pic: CARD_PIC.get(w) } : {}) };
  if (!w || !/^[a-z][a-z '-]*$/.test(w)) return null;
  const kind = kindOfWord(w);
  if (kind === 'food') {
    const it = FOOD_ITEMS.get(FOOD[w]);
    if ((bag[it.id] || 0) >= 9) return card;                     // かばんが いっぱい（BAG_MAX）
    return { kind: 'food', id: it.id, en: it.en, ja: it.ja, icon: it.icon || '', rare: false };
  }
  if (kind === 'prop') {
    const base = FURNITURE[w];
    const left = propVariants(base).filter((id) => !props.includes(id));
    if (!left.length) return card;
    const p = PROPS.get(pick(left, rng));
    return { kind: 'prop', id: p.id, en: p.word, ja: p.ja, base, rare: true, model: propModel(p) };
  }
  if (kind === 'wear') {
    const ids = WEAR[w].filter((id) => WEAR_BY_ID.has(id) && WEAR_BY_ID.get(id).price <= WEAR_MAX_PRICE && !wear.includes(id));
    if (!ids.length) return card;
    // 色ちがい（2 つめから）を 先に。無ければ ふつうの。
    const variants = ids.filter((id) => id !== WEAR[w][0]);
    const it = WEAR_BY_ID.get(pick(variants.length ? variants : ids, rng));
    return { kind: 'wear', id: it.id, en: it.en, ja: it.ja, slot: it.slot, colour: it.colour, wearKind: it.kind, rare: it.id !== WEAR[w][0] };
  }
  return card;
}

// ---- 1 日の 記録（`whgift_json`）--------------------------------------------------------------
export const jstDay = (now = Date.now()) => new Date(now + 9 * 3600 * 1000).toISOString().slice(0, 10);
export const blankLog = (day = '') => ({ day, words: [], items: 0, bonus: [] });
export function sanitizeLog(raw, now = Date.now()) {
  let d = raw;
  if (typeof d === 'string') { try { d = d ? JSON.parse(d) : null; } catch { d = null; } }
  const today = jstDay(now);
  if (!d || typeof d !== 'object' || d.day !== today) return blankLog(today);
  return {
    day: today,
    words: (Array.isArray(d.words) ? d.words : []).map(norm).filter((w) => /^[a-z][a-z '-]{0,29}$/.test(w)).slice(0, WORD_DAY_CAP),
    items: Math.max(0, Math.min(999, Math.floor(Number(d.items)) || 0)),
    bonus: (Array.isArray(d.bonus) ? d.bonus : []).filter((h) => Object.hasOwn(THEME, h)),
  };
}
const today = (log, now) => { const t = jstDay(now); if (log.day !== t) Object.assign(log, blankLog(t)); return log; };

// 1 問の あと：なにを あげるか きめて、記録に つける（持ち物に 入れるのは 部屋）。
// firstTry … 1 回目で 正解したか。返すのは ごほうび か null。
export function grantWord(log, { word, ja = '', firstTry, owned = {}, rng = Math.random, now = Date.now() }) {
  if (!firstTry) return null;
  today(log, now);
  const w = norm(word);
  if (!w || log.words.includes(w) || log.words.length >= WORD_DAY_CAP) return null;
  let gift = giftFor(w, ja, { ...owned, rng });
  if (!gift) return null;
  if (gift.kind !== 'card' && log.items >= ITEM_DAY_CAP) gift = { kind: 'card', id: `card:${w}`, en: w, ja: String(ja || gift.ja || ''), rare: false, ...(CARD_PIC.has(w) ? { pic: CARD_PIC.get(w) } : {}) };
  // 意味の わからない カード（「am」「went」のような 文法の 答え）は 出さない。
  if (gift.kind === 'card' && !gift.ja) return null;
  log.words.push(w);
  if (gift.kind !== 'card') log.items += 1;
  return gift;
}

// 10 問 ぜんぶ 1 回で 正解：その 家の テーマ家具（1 けん 1 日 1 回・もって いない 色）。
export function grantBonus(log, house, { props = [], rng = Math.random, now = Date.now() } = {}) {
  today(log, now);
  const base = THEME[house];
  if (!base || log.bonus.includes(house)) return null;
  const left = propVariants(base).filter((id) => !props.includes(id));
  log.bonus.push(house);
  if (!left.length) return null;
  const p = PROPS.get(pick(left, rng));
  return { kind: 'prop', id: p.id, en: p.word, ja: p.ja, base, rare: true, bonus: true, model: propModel(p) };
}

// いちばん めずらしい もの（ハウスを 出る ときに 頭の 上に かかげる）。テーマ家具 → 家具 → きせかえ → 食べ物 → カード。
const RANK = { prop: 3, wear: 2, food: 1, card: 0 };
export function rarest(gifts) {
  let best = null;
  for (const g of gifts || []) {
    const score = (g.bonus ? 10 : 0) + (RANK[g.kind] || 0) + (g.rare ? 0.5 : 0);
    if (!best || score > best.score) best = { score, g };
  }
  return best?.g || null;
}
