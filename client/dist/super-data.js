// スーパーの 品（2026-11）。部屋（server/src/game/food.js の SUPER）と お店の たな（shop-rooms.js の super）が 同じ ものを 読む。
// 値段を かえる ときは ここ 1 か所。りょうり（DISHES）は 部屋だけ（food:recipes で ページへ）。
export const SUPER_ITEMS = [
  { id: 'egg', icon: '🥚', en: 'egg', ja: 'たまご', price: 4, fill: 1 },
  { id: 'flour', icon: '🌾', en: 'flour', ja: 'こむぎこ', price: 4, fill: 0 },
  { id: 'rice', icon: '🍚', en: 'rice', ja: 'おこめ', price: 5, fill: 2 },
  { id: 'tomato', icon: '🍅', en: 'tomato', ja: 'トマト', price: 4, fill: 1 },
  { id: 'cheese', icon: '🧀', en: 'cheese', ja: 'チーズ', price: 6, fill: 2 },
  { id: 'lettuce', icon: '🥬', en: 'lettuce', ja: 'レタス', price: 4, fill: 1 },
  { id: 'carrot', icon: '🥕', en: 'carrot', ja: 'にんじん', price: 3, fill: 1 },
  { id: 'potato', icon: '🥔', en: 'potato', ja: 'じゃがいも', price: 3, fill: 1 },
  { id: 'bread', icon: '🍞', en: 'bread', ja: 'しょくパン', price: 6, fill: 3, unit: 'loaf' },
  { id: 'milk', icon: '🥛', en: 'milk', ja: 'ぎゅうにゅう', price: 5, fill: 2 },
];
