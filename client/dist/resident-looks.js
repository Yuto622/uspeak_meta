// 住民 18 人の「まるい 体」の 見た目（2026-11）。会話画面の VRoid の かお（faces/png@2x）と 同じ 子に 見える ように、
// 髪の 色と 形・目の 色・はだ・服の 色と 柄・ズボン・くつ・目印の 小物を 1 人ずつ 決める。
// ・色は VRoid の 服を 塗った 表（scripts/vrm/residents.json）と 住民VRoid作成指示書 v1.0 に そろえる。かえる ときは 両方。
// ・`villager.js` の buildVillager が、たね（seed）が 住民の id（ひろばの 人は plaza_<id>）の とき この 表を 使う。
//   ほかの 住人は いままでどおり たねから きまる 見た目。
// ・形は island-cast の 部品（球・カプセル・円柱…）と avatar-chibi の FEAT だけ。モデルの ファイルは 読まない（軽い）。
import { FEAT } from './avatar-chibi.js';

const W = 0xffffff, GOLD = 0xf2c14e, INK = 0x2a2320;

// style：island-cast の かみがた（short long bob twin bun buns up pony curly side spiky none）
// top/accent/pattern：服（pattern は stripe dot check border camo）。coat：すその ひろがり（色 or true）。
// wear：上に 着る もの（hoodie cardigan coat）。gear：目印の 小物（下の GEAR の 名前）。
export const RESIDENT_LOOKS = {
  mika:   { skin: 0xf1c9a2, hair: 0x73604b, style: 'buns', eye: 0x3f7fc4, top: 0xf2994a, accent: 0xfff3df, pattern: 'border', pants: 0xd9534f, coat: 0xd9534f, shoe: 0xd9534f, gear: ['starPin', 'scarfRed', 'ahoge'] },
  sota:   { skin: 0xe8c39a, hair: 0xc3c9cb, style: 'short', eye: 0x5a8a3c, top: 0x4fae6b, accent: 0xf2b04a, pattern: 'stripe', pants: 0x3b5a80, shoe: 0xf2b04a, wear: 'hoodie', gear: ['ahoge', 'cheekBandage', 'bowtie'] },
  hana:   { skin: 0xf1c9a2, hair: 0xa9744a, style: 'long', eye: 0x9a5a3a, top: 0xe86fa0, pants: 0xefe4d2, shoe: 0x8a5a3a, wear: 'cardigan', gear: ['flowerPin', 'earrings', 'mole'] },
  ken:    { skin: 0xdba57e, hair: 0x8a3b2a, style: 'short', eye: 0x6a4a2a, top: 0x3d6fb0, pants: 0x8c8f96, shoe: 0x6a4a2a, wear: 'cardigan', gear: ['glasses', 'pencil'] },
  yui:    { skin: 0xe8c39a, hair: 0xa9744a, style: 'bob', eye: 0x7a5a9a, top: 0xb48cff, accent: 0xf4eeff, pattern: 'dot', pants: 0xf3ead8, shoe: 0xb48cff, gear: ['ribbonPurple', 'apron'] },
  gen:    { skin: 0xdba57e, hair: 0x39445e, style: 'long', eye: 0x4a5a7a, sleepy: true, top: 0x7a9a5a, accent: 0xc9dba8, pattern: 'stripe', pants: 0x5a5f66, shoe: 0x2f8f5b, wear: 'hoodie', gear: ['leafTop'] },
  daichi: { skin: 0xa9714d, hair: 0xd9b36a, style: 'short', eye: 0x5a3a1a, top: 0xd9483b, accent: 0xf2b04a, pattern: 'dot', pants: 0x7a5230, shoe: 0xf5f1e8, gear: ['beanieYellow', 'riceGrain'] },
  riko:   { skin: 0xe8c39a, hair: 0x2b2622, style: 'bun', eye: 0x3a3a5a, top: 0x2f9e8f, pants: 0x2f4270, shoe: 0x2b2622, gear: ['kanzashi', 'satchel'] },
  tae:    { skin: 0xdba57e, hair: 0xa9744a, style: 'bob', eye: 0x7a4a2a, top: 0xe0a526, accent: 0xfff3cf, pattern: 'check', pants: 0x7a4a2a, shoe: 0xf2b04a, gear: ['bandana'] },
  nobu:   { skin: 0xa9714d, hair: 0x39445e, style: 'spiky', eye: 0x3a2a5a, top: 0x6b4c9c, accent: 0xd4af37, pattern: 'border', pants: 0x2a2433, coat: 0x6b4c9c, shoe: 0xd4af37, wear: 'coat', gear: ['feather', 'goldStuds'] },
  sakura: { skin: 0xe8c39a, hair: 0xa9744a, style: 'bob', eye: 0xc0507a, top: 0xf08fb0, accent: 0xffffff, pattern: 'dot', pants: 0x7a5aa8, shoe: 0xffffff, gear: ['sakuraPin', 'ahoge'] },
  leo:    { skin: 0xdba57e, hair: 0x8a3b2a, style: 'pony', eye: 0x3a6a5a, sleepy: true, top: 0x5a7fb0, pants: 0xd8c8a8, shoe: 0x8a5a3a, wear: 'cardigan', gear: ['pencil', 'hairTieRed'] },
  mari:   { skin: 0xe8c39a, hair: 0x8a3b2a, style: 'bob', eye: 0x2f6a4a, top: 0x2f8f5b, pants: 0x8a3b2a, shoe: 0x4a3426, gear: ['beanieOrange', 'glasses', 'scarfYellow'] },
  tom:    { skin: 0xf1c9a2, hair: 0x4a3426, style: 'spiky', eye: 0x4a6aa0, top: 0xc8553d, accent: 0xffffff, pattern: 'stripe', pants: 0xb8a57a, shoe: 0xd9534f, wear: 'hoodie', gear: ['capRed', 'headphones'] },
  emma:   { skin: 0xf1c9a2, hair: 0xd9b36a, style: 'twin', eye: 0x3f7fc4, top: 0xf5efe2, accent: 0x3f7fc4, pattern: 'stripe', pants: 0x3f6fa8, shoe: 0x3f7fc4, gear: ['ribbonBlue', 'scarfBlue', 'ahoge'] },
  oliver: { skin: 0xe8c39a, hair: 0x4a3426, style: 'short', eye: 0x5a3a1a, top: 0xf3f1e6, pants: 0x3a3a3a, coat: 0xf3f1e6, shoe: 0x2b2622, wear: 'coat', gear: ['chefHat', 'flour'] },
  luna:   { skin: 0xf1c9a2, hair: 0xc3c9cb, style: 'long', eye: 0x4a7aa0, top: 0x649fb0, accent: 0x2f4270, pattern: 'border', pants: 0x2f4270, shoe: 0x2b2622, gear: ['moonPin', 'starEarrings', 'sailorCollar'] },
  finn:   { skin: 0xdba57e, hair: 0x8a3b2a, style: 'spiky', eye: 0x4a7a3a, top: 0x788b53, accent: 0x4f5e35, pattern: 'camo', pants: 0xa9744a, shoe: 0x6a4a2a, wear: 'hoodie', gear: ['leafSide', 'noseBandage', 'strap'] },
};

// 住民の id（ひろばの 人は plaza_ を 外す）→ 見た目。なければ null。
export function residentLookOf(seed) {
  const id = String(seed || '').split(':').pop().replace(/^plaza_/, '');
  return RESIDENT_LOOKS[id] || null;
}

// ---- 服の 柄（体の まんなかの 球＝中心 0,0.92,0・半径 0.44/0.48/0.36 の 上に 小さな 部品を のせる）----
const TOP = { y: 0.92, rx: 0.44, ry: 0.48, rz: 0.36 };
function onTop(theta, phi, out = 1.0) {   // theta: 0＝前（+z）、phi: 上下（-1..1）
  const cy = Math.sqrt(Math.max(0, 1 - phi * phi));
  return [Math.sin(theta) * TOP.rx * cy * out, TOP.y + phi * TOP.ry * out, Math.cos(theta) * TOP.rz * cy * out];
}
function ring(add, col, phi, h = 0.07) {   // よこの 帯（球を その 高さで 少し ふくらませた 輪）
  const cy = Math.sqrt(1 - phi * phi);
  add('C', col, [0, TOP.y + phi * TOP.ry, 0], [TOP.rx * 2 * cy * 1.03, h, TOP.rz * 2 * cy * 1.03]);
}
export function topPattern(add, look) {
  const col = look.accent ?? W;
  if (look.pattern === 'stripe') for (const phi of [-0.66, -0.33, 0, 0.33, 0.62]) ring(add, col, phi, 0.085);
  else if (look.pattern === 'border') { ring(add, col, -0.62, 0.06); ring(add, col, -0.48, 0.035); }
  else if (look.pattern === 'check') {
    for (const phi of [-0.55, -0.15, 0.25, 0.6]) ring(add, col, phi, 0.07);
    for (const x of [-0.3, -0.1, 0.1, 0.3]) add('S', col, [x, TOP.y, 0], [0.055, TOP.ry * 1.9, TOP.rz * 2.04]);
  } else if (look.pattern === 'dot') {
    for (const [t, p] of [[0, 0.1], [0.55, -0.35], [-0.55, -0.3], [0.5, 0.45], [-0.45, 0.5], [0, -0.55], [1.2, 0.05], [-1.2, 0.1], [2.2, 0.2], [-2.2, -0.2], [3.1, 0.3]])
      add('S', col, onTop(t, p, 1.0), [0.13, 0.13, 0.07]);
  } else if (look.pattern === 'camo') {
    for (const [t, p, s] of [[0.2, 0.2, 0.2], [-0.5, -0.3, 0.17], [0.7, -0.45, 0.15], [-0.9, 0.4, 0.16], [1.6, 0, 0.18], [-1.7, -0.1, 0.17], [2.8, 0.3, 0.19]])
      add('S', col, onTop(t, p, 0.99), [s, s * 0.8, s * 0.6]);
  }
}

// ---- 上に 着る もの ----
function wearOn(add, look) {
  if (look.wear === 'hoodie') {
    add('S', look.top, [0, 1.28, -0.3], [0.62, 0.3, 0.36]);                            // せなかの フード
    for (const s of [-1, 1]) add('C', W, [s * 0.1, 1.08, 0.37], [0.025, 0.26, 0.025]);  // ひも
  } else if (look.wear === 'cardigan') {
    add('B', W, [0, 0.98, 0.33], [0.26, 0.74, 0.06]);                                   // 中の 白い シャツ
    for (const y of [1.14, 0.94, 0.74]) add('S', 0xf3e6c8, [0.17, y, 0.36], [0.06, 0.06, 0.04]);   // ボタン
  } else if (look.wear === 'coat') {
    add('B', look.pattern === 'border' ? W : 0xe9e4d4, [0, 1.0, 0.33], [0.22, 0.7, 0.06]);
    for (const s of [-1, 1]) add('K', look.top, [s * 0.2, 1.3, 0.2], [0.26, 0.3, 0.12], [0.3, 0, s * 0.5]);   // えり
  }
}

// ---- 目印の 小物 ----
const GEAR = {
  ahoge: (a, c) => a('K', c.hair, [0.04, 2.46, 0.12], [0.1, 0.38, 0.08], [0.5, 0, 0.5]),
  starPin: (a) => { a('O', 0xf6c945, [0.46, 2.2, 0.38], [0.2, 0.2, 0.07], null, 0.25); a('O', 0xffe58a, [0.3, 2.34, 0.36], [0.12, 0.12, 0.05], null, 0.25); },
  scarfRed: (a, c) => FEAT.scarf(a, c, 0xd9534f),
  scarfYellow: (a, c) => FEAT.scarf(a, c, 0xf2b04a),
  scarfBlue: (a, c) => FEAT.scarf(a, c, 0x3f7fc4),
  cheekBandage: (a) => { a('B', 0xfbf3e6, [-0.34, 1.57, 0.5], [0.24, 0.08, 0.03], [0, -0.45, 0.35]); a('B', 0xe9a77c, [-0.34, 1.57, 0.515], [0.08, 0.07, 0.02], [0, -0.45, 0.35]); },
  noseBandage: (a) => { a('B', 0xfbf3e6, [0, 1.63, 0.58], [0.24, 0.07, 0.03]); a('B', 0xe9a77c, [0, 1.63, 0.595], [0.07, 0.065, 0.02]); },
  bowtie: (a) => { for (const s of [-1, 1]) a('K', 0xf2b04a, [s * 0.11, 1.3, 0.38], [0.16, 0.2, 0.08], [0, 0, s * Math.PI / 2]); a('S', 0xf2b04a, [0, 1.3, 0.4], [0.08, 0.08, 0.06]); },
  flowerPin: (a, c) => FEAT.flower(a, c, 0xff9cc2),
  sakuraPin: (a) => { for (let i = 0; i < 5; i += 1) { const t = (i / 5) * 6.283; a('S', 0xffb7cf, [-0.42 + Math.cos(t) * 0.1, 2.24 + Math.sin(t) * 0.1, 0.22], [0.13, 0.13, 0.07]); } a('S', 0xe8608f, [-0.42, 2.24, 0.26], [0.08, 0.08, 0.05]); },
  earrings: (a) => { for (const s of [-1, 1]) a('S', GOLD, [s * 0.63, 1.52, 0.02], [0.08, 0.08, 0.08], null, 0.2); },
  goldStuds: (a) => { for (const s of [-1, 1]) a('S', 0xd4af37, [s * 0.63, 1.56, 0.02], [0.07, 0.07, 0.07], null, 0.3); },
  starEarrings: (a) => { for (const s of [-1, 1]) a('O', 0xf6c945, [s * 0.64, 1.5, 0.02], [0.1, 0.1, 0.04], null, 0.3); },
  mole: (a) => a('S', 0x4a3426, [0.3, 1.6, 0.53], [0.03, 0.03, 0.02]),
  glasses: (a, c) => FEAT.glasses(a, c, INK),
  pencil: (a) => { a('C', 0xf2b04a, [0.62, 1.96, -0.02], [0.06, 0.6, 0.06], [0.2, 0, 0.5]); a('K', 0xf1d9b0, [0.76, 1.71, 0.03], [0.06, 0.12, 0.06], [0.2 + Math.PI, 0, 0.5]); },
  ribbonPurple: (a, c) => FEAT.bow(a, c, 0x9a6ee0),
  ribbonBlue: (a, c) => { for (const s of [-1, 1]) a('K', 0x3f7fc4, [s * 0.2, 2.42, -0.2], [0.3, 0.34, 0.16], [0, 0, s * Math.PI / 2]); a('S', 0x3f7fc4, [0, 2.42, -0.18], [0.14, 0.14, 0.12]); },
  apron: (a) => { a('B', 0xfbf7ef, [0, 0.82, 0.34], [0.6, 0.72, 0.06]); a('B', 0xe6d9bd, [0, 0.74, 0.38], [0.26, 0.18, 0.03]); },
  leafTop: (a) => { a('S', 0x7ab648, [0.1, 2.5, 0.02], [0.18, 0.42, 0.06], [0, 0, -0.4]); a('C', 0x5a7a2a, [0.02, 2.3, 0.02], [0.03, 0.16, 0.03]); },
  leafSide: (a) => a('S', 0x7ab648, [0.42, 2.3, 0.2], [0.16, 0.36, 0.06], [0.3, 0, -0.9]),
  feather: (a) => a('S', 0xf7f3ea, [-0.48, 2.24, 0.18], [0.14, 0.44, 0.05], [0.1, 0, 0.7]),
  beanieYellow: (a, c) => beanie(a, 0xf2b04a),
  beanieOrange: (a, c) => { beanie(a, 0xe8892e); a('B', 0x2f6aa0, [0.34, 2.12, 0.5], [0.2, 0.16, 0.04], [0, 0.35, 0]); },
  riceGrain: (a) => a('S', W, [0.36, 1.55, 0.49], [0.05, 0.035, 0.03]),
  flour: (a) => a('S', 0xfffaf0, [-0.36, 1.56, 0.49], [0.18, 0.08, 0.03], [0, -0.4, 0]),
  kanzashi: (a) => { a('C', 0xb0413e, [0.18, 2.5, -0.2], [0.035, 0.7, 0.035], [0, 0, 1.1]); a('S', 0x2f8f5b, [0.48, 2.64, -0.2], [0.1, 0.1, 0.1]); },
  satchel: (a, c) => FEAT.bag(a, c, 0x7a5230),
  strap: (a) => a('B', 0x6a4a2a, [0, 1.0, 0.33], [1.0, 0.07, 0.05], [0, 0, 0.55]),
  bandana: (a) => { a('C', 0xf2b04a, [0, 2.06, -0.02], [1.3, 0.14, 1.2]); for (const s of [-1, 1]) a('K', 0xf2b04a, [0.62 + s * 0.06, 2.0, -0.4], [0.14, 0.24, 0.06], [0, 0, s * 0.9]); },
  hairTieRed: (a) => a('T', 0xd9534f, [0, 1.98, -0.66], [0.22, 0.22, 0.22], [0.5, 0, 0]),
  capRed: (a, c) => FEAT.cap(a, c, 0xd9534f, W),
  headphones: (a) => { a('T', 0x2b2622, [0, 1.3, -0.02], [0.78, 0.7, 0.45], [Math.PI / 2 - 0.25, 0, 0]); for (const s of [-1, 1]) a('C', 0xd9534f, [s * 0.36, 1.24, 0.2], [0.24, 0.12, 0.24], [0, 0, Math.PI / 2]); },
  chefHat: (a, c) => FEAT.chef(a, c),
  moonPin: (a) => a('A', 0xf6c945, [0.44, 2.22, 0.36], [0.24, 0.24, 0.24], [0, 0.5, 0.8], 0.25),
  sailorCollar: (a) => { a('B', 0x2f4270, [0, 1.3, -0.24], [0.66, 0.34, 0.08], [0.25, 0, 0]); for (const s of [-1, 1]) a('B', 0x2f4270, [s * 0.18, 1.24, 0.3], [0.08, 0.28, 0.05], [0, 0, s * 0.5]); for (const s of [-1, 1]) a('K', 0xd9534f, [s * 0.08, 1.16, 0.37], [0.12, 0.16, 0.06], [0, 0, s * Math.PI / 2]); },
};
function beanie(a, col) {
  a('D', col, [0, 2.12, -0.04], [1.36, 0.82, 1.3]);
  a('C', col, [0, 2.14, -0.04], [1.4, 0.16, 1.34]);
  a('S', col, [0, 2.56, -0.04], [0.3, 0.3, 0.3]);
}

// buildVillager から 呼ぶ：体を 作った あとに 柄・上着・小物を のせる。
export function dressResident(add, c, look) {
  topPattern(add, look);
  wearOn(add, look);
  for (const name of look.gear || []) { try { GEAR[name]?.(add, c); } catch { /* 1 つ かけても 体は 出す */ } }
}
