// ゲームの 中で 「もの」を わたす 小さな 手つづき（コインでは ない ごほうび）。わたすか どうかは 呼ぶ がわ（部屋）が きめる。
// ここは「かばんに 入れる」「へやの もちものに 入れる」だけ。保存（persist）と 記録は 呼ぶ がわ。
//   grantFood(priv, id)      … 屋台の たべもの（food.js の ITEMS）を かばんへ 1 こ。
//   grantFurniture(priv, id) … かぐ（town.json の props）を もちものへ。もう もって いれば null（かぐは 1 つずつ）。
// かえす もの：{ kind, id, en, ja, icon, item? }（item は かぐの 形＝ページが 3D の 絵を 焼く）／わたせなければ null。
import { ITEMS as FOOD_ITEMS, addToBag } from './food.js';
import { PROPS } from './town.js';

// かぐの 英語の 名前（town.json は 日本語だけ）。わたす かぐを 足したら ここにも。
export const FURNITURE_EN = { cushion: 'cushion', clock: 'clock', plant: 'plant', vase: 'vase', lamp: 'lamp', rug: 'rug', teddy: 'teddy bear', shelf: 'bookshelf' };

export function grantFood(priv, id) {
  const it = FOOD_ITEMS.get(id);
  if (!it || !priv?.food?.bag) return null;
  addToBag(priv.food, id);
  return { kind: 'food', id, en: it.en, ja: it.ja, icon: it.icon };
}

export function grantFurniture(priv, id) {
  const p = PROPS.get(id);
  if (!p || !FURNITURE_EN[id] || !Array.isArray(priv?.props) || priv.props.includes(id)) return null;
  priv.props.push(id);
  return { kind: 'furniture', id, en: FURNITURE_EN[id], ja: p.ja, icon: '🛋', item: { ...p } };
}

// 'food:apple' / 'furniture:clock' の ならびから、さいしょに わたせる 1 つ。
export function grantFirst(priv, list) {
  for (const s of list || []) {
    const [kind, id] = String(s).split(':');
    const got = kind === 'food' ? grantFood(priv, id) : kind === 'furniture' ? grantFurniture(priv, id) : null;
    if (got) return got;
  }
  return null;
}
