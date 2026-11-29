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

// メインの島の お店・ゲート・さんばしの 前に 立つ 38 人（2026-11）。会話画面の VRoid の かお（faces/png@2x の <spot の id>_<表情>）と
// 同じ 人に 見える ように。色は scripts/vrm/townsfolk.json（VRoid の 作りと 服の 色）から。who＝main_island.json の spot の character。
// gear の 'name:色' は 色つきの 小物（下の GEAR が 色を うけとる）。tall：大人は 少し 大きく。
export const TOWNSFOLK_LOOKS = {
  hut_easy: { who: "Ms. Easy", skin: 0xf1c9a2, hair: 0xa9744a, style: 'bob', eye: 0x4f8a5a, top: 0x4fae6b, pants: 0xefe4d2, shoe: 0x8a5a3a, tall: 1.12, wear: 'cardigan', gear: ['flower:f6c945','bowtie:f2b04a'] },
  hut_medium: { who: "Mr. Medium", skin: 0xe8c39a, hair: 0x4a3426, style: 'short', eye: 0x3f5f9f, top: 0xe08a2c, accent: 0xfff3df, pattern: 'stripe', pants: 0x4a4436, shoe: 0x4a3426, tall: 1.12, gear: ['glasses','bowtie:2f8f5b'] },
  hut_hard: { who: "Dr. Hard", skin: 0xdba57e, hair: 0xc3c9cb, style: 'spiky', eye: 0x3a3a5a, top: 0xf3f1e6, pants: 0x3f6fb8, shoe: 0x2b2622, tall: 1.12, wear: 'coat', coat: 0xf3f1e6, gear: ['mortar:1e2533','glasses'] },
  level_sign: { who: "Level Sign", skin: 0xf1c9a2, hair: 0xe8892e, style: 'twin', eye: 0xc0507a, top: 0x1b3a2f, accent: 0xe27a2d, pattern: 'border', pants: 0xe27a2d, shoe: 0xffffff, gear: ['headband:e8892e','starPin'] },
  fish_buy: { who: "Fishmonger", skin: 0xc68d65, hair: 0x2b2622, style: 'short', eye: 0x4a3426, top: 0x2f9e8f, accent: 0xffffff, pattern: 'stripe', pants: 0x3a3a3a, shoe: 0x2f6a4a, tall: 1.12, gear: ['headband:2f6aa0','apron'] },
  fishing_pier: { who: "Captain", skin: 0xe8c39a, hair: 0xc3c9cb, style: 'short', eye: 0x3f5f9f, top: 0x1f3a6a, accent: 0xd4af37, pattern: 'border', pants: 0x1f3a6a, shoe: 0x2b2622, tall: 1.12, wear: 'coat', coat: 0x1f3a6a, gear: ['captain:1e2533','scarf:2f4270'] },
  pier_g5: { who: "Nana", skin: 0xf1c9a2, hair: 0x73604b, style: 'twin', eye: 0x3e9a5a, top: 0x3e9a5a, accent: 0xffffff, pattern: 'dot', pants: 0xf3ead8, shoe: 0x3e9a5a, wear: 'hoodie', gear: ['fishPin:f2b04a','hairBow:3e9a5a'] },
  pier_g4: { who: "Ken", skin: 0xe8c39a, hair: 0x39445e, style: 'short', eye: 0x2e6eb8, top: 0x2e6eb8, accent: 0xffffff, pattern: 'stripe', pants: 0x3a3a3a, shoe: 0xffffff, gear: ['cap:2e6eb8'] },
  pier_g3: { who: "Sora", skin: 0xf1c9a2, hair: 0x73604b, style: 'bob', eye: 0x7a5cc8, top: 0x7a5cc8, pants: 0x2f4270, shoe: 0x7a5cc8, gear: ['beret:7a5cc8','starPin'] },
  pier_gp2: { who: "Rina", skin: 0xe8c39a, hair: 0x8a3b2a, style: 'buns', eye: 0xe27a2d, top: 0xe27a2d, pants: 0x3a3a3a, shoe: 0x2b2622, wear: 'cardigan', gear: ['flower:e27a2d'] },
  pier_g2: { who: "Taku", skin: 0xdba57e, hair: 0x2b2622, style: 'spiky', eye: 0xd0488a, top: 0xd0488a, accent: 0xffffff, pattern: 'border', pants: 0x3b5a80, shoe: 0xffffff, wear: 'hoodie', gear: ['phones:d0488a'] },
  pier_gp1: { who: "Professor Owl", skin: 0xf1c9a2, hair: 0xf0f0f0, style: 'short', eye: 0xc69448, top: 0x7a5a3a, accent: 0xc69448, pattern: 'border', pants: 0x4a3426, shoe: 0x2b2622, tall: 1.12, wear: 'coat', coat: 0x7a5a3a, gear: ['glasses','feather','bowtie:c69448'] },
  gate_fishing: { who: "Fishing World", skin: 0xf1c9a2, hair: 0xd9b36a, style: 'short', eye: 0x58a0dc, top: 0x58a0dc, accent: 0xffffff, pattern: 'stripe', pants: 0xb8a57a, shoe: 0x58a0dc, gear: ['bucket:58a0dc'] },
  gate_park: { who: "Theme Park", skin: 0xf1c9a2, hair: 0x8a3b2a, style: 'buns', eye: 0xe27a2d, top: 0xe27a2d, accent: 0xffd34d, pattern: 'border', pants: 0x2f4270, shoe: 0xe27a2d, tall: 1.12, wear: 'coat', coat: 0xe27a2d, gear: ['mouseEars'] },
  gate_race: { who: "Racing", skin: 0xe8c39a, hair: 0x2b2622, style: 'spiky', eye: 0xd9534f, top: 0xd9534f, accent: 0x2b2622, pattern: 'check', pants: 0x2b2622, shoe: 0xd9534f, wear: 'hoodie', gear: ['goggles','scarf:ffffff'] },
  gate_build: { who: "Building Garden", skin: 0xdba57e, hair: 0x73604b, style: 'short', eye: 0x8a9a4a, top: 0x8a9a4a, accent: 0xf2b04a, pattern: 'border', pants: 0x3b5a80, shoe: 0x6a4a2a, tall: 1.12, gear: ['hardhat:f6c945','strap'] },
  gate_rpg: { who: "RPG Quest", skin: 0xf1c9a2, hair: 0xd9b36a, style: 'long', eye: 0x7a5cc8, top: 0x7a5cc8, accent: 0xd4af37, pattern: 'border', pants: 0x3a2a5a, shoe: 0x7a5a3a, wear: 'coat', coat: 0x7a5cc8, gear: ['crown','scarf:7a5cc8'] },
  shop_food0: { who: "Fruit Stand", skin: 0xe8c39a, hair: 0x8a3b2a, style: 'bob', eye: 0x4a7a3a, top: 0xd9534f, accent: 0xffffff, pattern: 'check', pants: 0x4a4436, shoe: 0x2b2622, tall: 1.12, gear: ['headband:4a7a3a','apron','leafSide'] },
  shop_food2: { who: "Sweets", skin: 0xf1c9a2, hair: 0xd9b36a, style: 'twin', eye: 0xc0507a, top: 0xe89bb0, accent: 0xffffff, pattern: 'dot', pants: 0xffffff, shoe: 0xe89bb0, tall: 1.12, gear: ['hairBow:c0507a','apron'] },
  shop_food3: { who: "Drinks", skin: 0xdba57e, hair: 0x4a3426, style: 'short', eye: 0x3a6a8a, top: 0x7cc4e0, accent: 0xffffff, pattern: 'stripe', pants: 0x3b5a80, shoe: 0xffffff, gear: ['cap:3a6a8a','apron'] },
  clothes: { who: "Mimi", skin: 0xf1c9a2, hair: 0x2b2622, style: 'long', eye: 0xd9668d, top: 0xd9668d, pants: 0x2b2622, shoe: 0xd9668d, tall: 1.12, wear: 'coat', coat: 0xd9668d, gear: ['flower:d9668d','scarf:f6c945','earrings'] },
  blocks: { who: "Gordo", skin: 0xdba57e, hair: 0x8a3b2a, style: 'short', eye: 0x6b7a40, top: 0x9aa86a, accent: 0x6b7a40, pattern: 'check', pants: 0x3b5a80, shoe: 0x6a4a2a, tall: 1.12, gear: ['goggles','strap'] },
  mansion: { who: "Realtor", skin: 0xe8c39a, hair: 0x2b2622, style: 'short', eye: 0x3f5f9f, top: 0x2f4270, pants: 0x2f4270, shoe: 0x2b2622, tall: 1.12, wear: 'coat', coat: 0x2f4270, gear: ['glasses','tie:3f5f9f'] },
  weapons: { who: "Garo", skin: 0xa9714d, hair: 0x8a3b2a, style: 'spiky', eye: 0x6b4c9c, top: 0x6b4c9c, accent: 0xc0c0c0, pattern: 'border', pants: 0x2b2622, shoe: 0x4a3426, tall: 1.12, wear: 'coat', coat: 0x6b4c9c, gear: ['headband:d9534f','strap'] },
  phones: { who: "Sora", skin: 0xf1c9a2, hair: 0x39445e, style: 'bob', eye: 0x3a6a8a, top: 0xb9d0e0, accent: 0x3f6fb8, pattern: 'border', pants: 0x2f4270, shoe: 0xffffff, tall: 1.12, gear: ['earrings'] },
  electronics: { who: "Ginji", skin: 0xe8c39a, hair: 0x4a4a4a, style: 'spiky', eye: 0x4a4a4a, top: 0x8c8f96, accent: 0xf2d04a, pattern: 'border', pants: 0x3a3a3a, shoe: 0x2b2622, tall: 1.12, wear: 'hoodie', gear: ['phones:2b2622','glasses'] },
  books: { who: "Jiji", skin: 0xf1c9a2, hair: 0xe0e0e0, style: 'short', eye: 0x6a4a2a, top: 0xa88a5a, pants: 0x5a4a3a, shoe: 0x4a3426, tall: 1.12, wear: 'cardigan', gear: ['glasses','bowtie:6a4a2a','pencil'] },
  pizza: { who: "Hibana", skin: 0xe8c39a, hair: 0x8a3b2a, style: 'buns', eye: 0xd9534f, top: 0xe8b070, accent: 0xd9534f, pattern: 'check', pants: 0x3a3a3a, shoe: 0x2b2622, tall: 1.12, gear: ['headband:d9534f','apron'] },
  burger: { who: "Mogumo", skin: 0xf1c9a2, hair: 0xd9b36a, style: 'short', eye: 0x8a5a3a, top: 0xe8c890, accent: 0xd9534f, pattern: 'stripe', pants: 0x4a4436, shoe: 0xd9534f, gear: ['cap:d9534f','apron'] },
  bike_shop: { who: "Rin", skin: 0xdba57e, hair: 0x2b2622, style: 'twin', eye: 0x3a6a5a, top: 0xf2b04a, accent: 0x2b2622, pattern: 'stripe', pants: 0x2b2622, shoe: 0xf2b04a, wear: 'hoodie', gear: ['helmet:3a6a5a'] },
  build_gate: { who: "BLOCKWILD", skin: 0xe8c39a, hair: 0x4a3426, style: 'short', eye: 0xb5603a, top: 0xb5603a, accent: 0x8a4a2a, pattern: 'check', pants: 0x3b5a80, shoe: 0x6a4a2a, wear: 'hoodie', gear: ['goggles','cubePin'] },
  library: { who: "Mr. Page", skin: 0xe8c39a, hair: 0x4a3426, style: 'short', eye: 0x2f5d48, top: 0x2f5d48, pants: 0x8c8f96, shoe: 0x4a3426, tall: 1.12, wear: 'cardigan', gear: ['glasses','tie:2f5d48'] },
  planetarium: { who: "Dr. Stella", skin: 0xf1c9a2, hair: 0x2f4270, style: 'long', eye: 0x2f6f8f, top: 0x2f4270, accent: 0xf6c945, pattern: 'dot', pants: 0x2b2622, shoe: 0x2f4270, tall: 1.12, wear: 'coat', coat: 0x2f4270, gear: ['beret:2f4270','starEarrings'] },
  land_boat: { who: "Captain Nami", skin: 0xdba57e, hair: 0x8a3b2a, style: 'pony', eye: 0x1f8aa6, top: 0x1f8aa6, accent: 0xffffff, pattern: 'border', pants: 0xf3f1e6, shoe: 0x2b2622, tall: 1.12, wear: 'coat', coat: 0x1f8aa6, gear: ['captain:1f8aa6','scarf:1f8aa6'] },
  aquarium: { who: "Captain Marin", skin: 0xe8c39a, hair: 0x39445e, style: 'short', eye: 0x1f8ab6, top: 0x1f8ab6, accent: 0xffffff, pattern: 'stripe', pants: 0x2f4270, shoe: 0x1f8ab6, tall: 1.12, wear: 'hoodie', gear: ['bucket:1f8ab6','strap'] },
  mall: { who: "Ms. Mia", skin: 0xf1c9a2, hair: 0xa9744a, style: 'bob', eye: 0xd9668d, top: 0xf3e6d0, accent: 0xd9668d, pattern: 'border', pants: 0x2b2622, shoe: 0xd9668d, tall: 1.12, wear: 'coat', coat: 0xf3e6d0, gear: ['sunglasses','earrings','scarf:d9668d'] },
  boutique: { who: "Madame Rose", skin: 0xf1c9a2, hair: 0x2b2622, style: 'buns', eye: 0xa8865a, top: 0x7a2a3a, accent: 0xa8865a, pattern: 'border', pants: 0x2b2622, shoe: 0x7a2a3a, tall: 1.12, wear: 'coat', coat: 0x7a2a3a, gear: ['flower:b0413e','pearls','earrings'] },
  furniture: { who: "Mr. Royal", skin: 0xe8c39a, hair: 0x4a3426, style: 'short', eye: 0x3a3a44, top: 0x3a3a44, pants: 0x8c8f96, shoe: 0x2b2622, tall: 1.12, wear: 'cardigan', gear: ['topHat:3a3a44','bowtie:b0413e'] },
};

// たね（villagerSeed＝character:id:name）→ 見た目。なければ null。
// ・住民 18 人：さいごの 区切り（ひろばの 人は plaza_ を 外す）が 住民の id。
// ・町の 人 38 人：character と id の 両方が 合う ときだけ（ほかの 島に 同じ id の spot が ある：town.json の furniture など）。
// VRoid の ファイルの 名前（faces/vrm-game/<key>.vrm）：住民は id、町の 人は spot の id。見た目の きまって いない 人は ''。
export function residentKeyOf(seed) {
  const parts = String(seed || '').split(':');
  const id = parts[parts.length - 1].replace(/^plaza_/, '');
  if (RESIDENT_LOOKS[id]) return id;
  const t = TOWNSFOLK_LOOKS[parts[1]];
  return t && t.who === parts[0] ? parts[1] : '';
}

export function residentLookOf(seed) {
  const parts = String(seed || '').split(':');
  const id = parts[parts.length - 1].replace(/^plaza_/, '');
  if (RESIDENT_LOOKS[id]) return RESIDENT_LOOKS[id];
  const t = TOWNSFOLK_LOOKS[parts[1]];
  return t && t.who === parts[0] ? t : null;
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
// 町の 人の 小物（色を うけとる ものは 'name:rrggbb'）
const hx = (h, d) => (h ? parseInt(h, 16) : d);
Object.assign(GEAR, {
  flower: (a, c, h) => FEAT.flower(a, c, hx(h, 0xff9cc2)),
  hairBow: (a, c, h) => FEAT.bow(a, c, hx(h, 0xd9534f)),
  scarf: (a, c, h) => FEAT.scarf(a, c, hx(h, 0xd9534f)),
  cap: (a, c, h) => FEAT.cap(a, c, hx(h, 0xd9534f), W),
  goggles: (a, c) => FEAT.goggles(a, c),
  bowtie: (a, c, h) => { const col = hx(h, 0xf2b04a); for (const s of [-1, 1]) a('K', col, [s * 0.11, 1.3, 0.38], [0.16, 0.2, 0.08], [0, 0, s * Math.PI / 2]); a('S', col, [0, 1.3, 0.4], [0.08, 0.08, 0.06]); },
  tie: (a, c, h) => { const col = hx(h, 0x3f5f9f); a('B', W, [0, 1.12, 0.34], [0.2, 0.36, 0.05]); a('B', col, [0, 1.24, 0.38], [0.09, 0.08, 0.04]); a('K', col, [0, 1.02, 0.38], [0.11, 0.3, 0.04], [Math.PI, 0, 0]); },
  headband: (a, c, h) => { const col = hx(h, 0xd9534f); a('C', col, [0, 2.06, -0.02], [1.3, 0.14, 1.2]); a('K', col, [0.6, 2.0, -0.42], [0.14, 0.24, 0.06], [0, 0, 0.9]); },
  captain: (a, c, h) => { const band = hx(h, 0x1e2533); a('C', W, [0, 2.42, -0.04], [1.5, 0.3, 1.42]); a('C', band, [0, 2.24, -0.04], [1.32, 0.16, 1.26]); a('C', 0x1e2533, [0, 2.18, 0.5], [0.8, 0.05, 0.5]); a('O', 0xd4af37, [0, 2.26, 0.66], [0.16, 0.16, 0.05], null, 0.3); },
  beret: (a, c, h) => { const col = hx(h, 0x7a5cc8); a('S', col, [0.08, 2.34, -0.06], [1.42, 0.42, 1.34], [0, 0, -0.18]); a('C', col, [0.12, 2.56, -0.06], [0.06, 0.14, 0.06]); },
  bucket: (a, c, h) => { const col = hx(h, 0x58a0dc); a('C', col, [0, 2.3, -0.04], [1.24, 0.42, 1.2]); a('C', col, [0, 2.12, -0.02], [1.8, 0.05, 1.72]); },
  hardhat: (a, c, h) => { const col = hx(h, 0xf6c945); a('D', col, [0, 2.16, -0.04], [1.4, 0.72, 1.34]); a('C', col, [0, 2.14, 0], [1.62, 0.05, 1.56]); a('B', col, [0, 2.5, -0.04], [0.12, 0.2, 1.2]); },
  helmet: (a, c, h) => { const col = hx(h, 0x3a6a5a); a('D', col, [0, 2.12, -0.06], [1.42, 0.8, 1.38]); a('B', 0xf6c945, [0, 2.5, -0.06], [0.18, 0.06, 1.3]); },
  mortar: (a, c, h) => { const col = hx(h, 0x1e2533); a('C', col, [0, 2.36, -0.04], [1.1, 0.3, 1.06]); a('B', col, [0, 2.52, -0.04], [1.6, 0.05, 1.6], [0, Math.PI / 4, 0]); a('C', 0xf6c945, [0.62, 2.32, 0.3], [0.04, 0.4, 0.04]); },
  topHat: (a, c, h) => { const col = hx(h, 0x3a3a44); a('C', col, [0, 2.7, -0.04], [0.92, 0.8, 0.9]); a('C', 0xb0413e, [0, 2.36, -0.04], [0.94, 0.12, 0.92]); a('C', col, [0, 2.3, -0.04], [1.5, 0.05, 1.44]); },
  crown: (a) => { a('C', 0xd4af37, [0, 2.56, -0.04], [0.8, 0.22, 0.78]); for (let i = 0; i < 5; i += 1) { const t = (i / 5) * 6.283; a('K', 0xd4af37, [Math.sin(t) * 0.38, 2.76, Math.cos(t) * 0.38 - 0.04], [0.12, 0.22, 0.12]); } a('S', 0xd9534f, [0, 2.56, 0.36], [0.1, 0.1, 0.06]); },
  mouseEars: (a, c) => { a('C', INK, [0, 2.28, 0], [1.3, 0.06, 0.1]); for (const s of [-1, 1]) a('S', INK, [s * 0.5, 2.62, 0], [0.5, 0.5, 0.16]); FEAT.bow(a, c, 0xd9534f); },
  phones: (a, c, h) => { const col = hx(h, 0x2b2622); a('T', col, [0, 1.98, -0.02], [1.32, 1.32, 0.5]); for (const s of [-1, 1]) a('C', col, [s * 0.66, 1.66, 0], [0.34, 0.16, 0.34], [0, 0, Math.PI / 2]); },
  fishPin: (a, c, h) => { const col = hx(h, 0xf2b04a); a('S', col, [0.46, 2.22, 0.34], [0.22, 0.12, 0.06]); a('K', col, [0.31, 2.22, 0.34], [0.1, 0.12, 0.05], [0, 0, Math.PI / 2]); },
  cubePin: (a) => { a('B', 0x7ab648, [0.46, 2.26, 0.3], [0.16, 0.16, 0.16], [0.4, 0.6, 0]); a('B', 0x8a5a3a, [-0.44, 2.3, 0.28], [0.12, 0.12, 0.12], [0.4, 0.6, 0]); },
  sunglasses: (a) => { a('B', INK, [0, 2.28, 0.36], [0.8, 0.14, 0.08], [-0.5, 0, 0]); },
  pearls: (a) => { for (let i = 0; i < 9; i += 1) { const t = -1.1 + (i / 8) * 2.2; a('S', 0xfdf6e8, [Math.sin(t) * 0.32, 1.2 - Math.cos(t) * 0.08, Math.cos(t) * 0.34], [0.07, 0.07, 0.07]); } },
});

function beanie(a, col) {
  a('D', col, [0, 2.12, -0.04], [1.36, 0.82, 1.3]);
  a('C', col, [0, 2.14, -0.04], [1.4, 0.16, 1.34]);
  a('S', col, [0, 2.56, -0.04], [0.3, 0.3, 0.3]);
}

// buildVillager から 呼ぶ：体を 作った あとに 柄・上着・小物を のせる。
export function dressResident(add, c, look) {
  topPattern(add, look);
  wearOn(add, look);
  for (const g of look.gear || []) {
    const [name, arg] = String(g).split(':');   // 'scarf:d9534f' … 色つきの 小物
    try { GEAR[name]?.(add, c, arg); } catch { /* 1 つ かけても 体は 出す */ }
  }
}
