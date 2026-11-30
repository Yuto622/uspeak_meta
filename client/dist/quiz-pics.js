// 問題の 絵（2026-11：「What's this? 🧢」の 絵文字は わかりにくい）。絵文字を その 品の 本物の 3D の 絵に かえる。
// たべもの（food-real.js）・ぼうし・めがね（wardrobe-real.js）・ぶき（weapon-real.js）・かぐ（furniture-real.js）。
// 3D が ない 絵文字は null（talk-choice.js が 大きな 絵文字の カードの まま 出す）。絵は 1 しゅるい 1 回だけ 描いて おぼえる。
const FOOD = {
  '🍎': 'apple', '🍌': 'banana', '🍉': 'watermelon', '🍪': 'cookie', '🍩': 'donut', '🍰': 'cake', '🥛': 'milk', '🧃': 'juice', '🥤': 'smoothie',
  '🥐': 'croissant', '🍞': 'bread', '🥚': 'egg', '🌾': 'flour', '🍚': 'rice', '🍅': 'tomato', '🧀': 'cheese', '🥬': 'lettuce', '🥕': 'carrot', '🥔': 'potato',
  '🥪': 'sandwich', '🥞': 'pancake', '🍕': 'pizza', '🍛': 'curry', '🥗': 'salad', '🍳': 'omelet',
};
const WEAR = { '🧢': ['cap', 0xd13a43], '👓': ['round', 0x2b2622], '🕶️': ['shades', 0x1b1b1b] };
const WEAPON = { '🗡️': 'sword', '🏹': 'bow', '🛡️': 'shield', '🔨': 'hammer', '🪄': 'wand' };
const FURNITURE = { '🛏️': { shape: 'bed', w: 2, d: 2, h: 1, color: 0x6f9fd8 }, '🛋️': { shape: 'sofa', w: 2, d: 1, h: 1, color: 0xd9668d } };

const norm = (e) => String(e || '').replace(/️/g, '');
const find = (table, e) => { const k = Object.keys(table).find((x) => norm(x) === norm(e)); return k ? table[k] : null; };
const cache = new Map();

export function hasQuizPic(emoji) { return !!(find(FOOD, emoji) || find(WEAR, emoji) || find(WEAPON, emoji) || find(FURNITURE, emoji)); }

export function quizPic(emoji) {
  const key = norm(emoji);
  if (!hasQuizPic(emoji)) return Promise.resolve(null);
  if (!cache.has(key)) cache.set(key, make(emoji).catch(() => null));
  return cache.get(key);
}

async function make(emoji) {
  const { renderShots, foodShots, fitUnit } = await import('./food-real.js');
  const food = find(FOOD, emoji);
  if (food) { const s = await foodShots([food]); return s?.[food] || null; }   // 屋台・かばんと 同じ 絵（1 しゅるい 1 回）
  const wear = find(WEAR, emoji);
  if (wear) {
    const { realModel } = await import('./wardrobe-real.js');
    const s = await renderShots(['w'], (id, env) => { const m = realModel(wear[0], wear[1]); return m ? fitUnit(m, env) : null; }, { size: 256, look: 0.4, turn: -0.5 });
    return s?.w || null;
  }
  const style = find(WEAPON, emoji);
  if (style) {
    const [{ realWeapon }, { NEW_WEAPONS }] = await Promise.all([import('./weapon-real.js'), import('./weapons-data.js')]);
    const item = NEW_WEAPONS.find((w) => w.style === style && w.material === 'iron') || NEW_WEAPONS.find((w) => w.style === style);
    const s = await renderShots(['w'], (id, env) => { const m = realWeapon(item); if (!m) return null; m.rotation.z = style === 'bow' || style === 'shield' ? 0 : -0.7; return fitUnit(m, env); }, { size: 256, look: 0.45, turn: -0.4 });
    return s?.w || null;
  }
  const f = find(FURNITURE, emoji);
  if (f) {
    const { furnitureModel } = await import('./furniture-real.js');
    const s = await renderShots(['f'], (id, env) => { const m = furnitureModel({ id: f.shape, ...f }); return m ? fitUnit(m, env) : null; }, { size: 256, look: 0.35, turn: -0.6 });
    return s?.f || null;
  }
  return null;
}
