// 住民の 顔の 2D の 立ち絵（2026-11・設計書「住民の 顔：牧場物語風の 2D の 絵に する」）。
//
// ・会話の はこ（npc-talk.js）の 右に 出す 胸から 上の 絵。**島を 歩く 3D の 体は そのまま**（会話の ときだけ この 絵）。
// ・まねるのは「見せ方」だけ（大きな 目と 光・ほおの 赤み・やわらかい 色の ふち線・はこに 少し 重なる）。髪型・服・顔は U-Speak の オリジナル。
// ・**ぜんぶ その場で 作る SVG**（絵の ファイルなし・WebGL なし・Node でも 文字列が できる）。乱数は 使わない＝同じ 人は いつも 同じ 絵。
//   たね（villager.js の villagerSeed）→ はだ・かみの 色・ぼうし・めがね などは 島の 3D の 体と 同じ（villagerLook）。
//   せいかく 8 つ（npc-lines.js）→ 髪型・目の 形・目の 色・服の 形・こもの。服の 色は データの 色（3D と 同じ）。
// ・ひょうじょうは 8 まい：smile（ふつう）・happy（うれしい）・love（だいすき）・surprised（びっくり）・shy（てれる）・sleepy（ねむい）・sad（かなしい）・angry（おこる）。
//   いまの ことば（npc-lines.js）の mood は smile・happy・love・surprised・shy・sleepy。sad・angry は これからの 返事（I don't like carrots.）よう。
// ・作った 絵は 人＋ひょうじょう ごとに おぼえる（`cache`）。
// ・**まだ 本番では 出さない**（持ち主が 見てから）：`?portraits=1`（または localStorage `uspeak-portraits-v1` = '1'）の ときだけ npc-talk.js が この 絵を つかう。
//   見本の ページは /dev-faces.html（ぜんいん × ぜんぶの ひょうじょう）。
import { villagerLook } from './villager.js';
import { personalityOf } from './npc-lines.js';

export const PORTRAIT_MOODS = ['smile', 'happy', 'love', 'surprised', 'shy', 'sleepy', 'sad', 'angry'];
export const MOOD_LABEL = {
  smile: ['ふつう', 'smile'], happy: ['うれしい', 'happy'], love: ['だいすき', 'love'], surprised: ['びっくり', 'surprised'],
  shy: ['てれる', 'shy'], sleepy: ['ねむい', 'sleepy'], sad: ['かなしい', 'sad'], angry: ['おこる', 'angry'],
};
const FLAG_KEY = 'uspeak-portraits-v1';
// 本番の スイッチ。持ち主が OK したら true に する（または ?portraits=0 で 切る）。
export const PORTRAITS_ON = false;
export function portraitsEnabled() {
  try {
    const q = new URLSearchParams(location.search).get('portraits');
    if (q === '1' || q === '0') { try { localStorage.setItem(FLAG_KEY, q); } catch { /* private */ } return q === '1'; }
    const s = localStorage.getItem(FLAG_KEY);
    if (s === '1' || s === '0') return s === '1';
  } catch { /* Node */ }
  return PORTRAITS_ON;
}

// ---- 色 ---------------------------------------------------------------------------------
const rgb = (n) => [(n >> 16) & 255, (n >> 8) & 255, n & 255];
const mix = (a, b, t) => { const A = rgb(a), B = rgb(b); return (Math.round(A[0] + (B[0] - A[0]) * t) << 16) | (Math.round(A[1] + (B[1] - A[1]) * t) << 8) | Math.round(A[2] + (B[2] - A[2]) * t); };
const hx = (n) => `#${((n >>> 0) & 0xffffff).toString(16).padStart(6, '0')}`;
const lum = (n) => { const [r, g, b] = rgb(n); return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255; };
// かげは 黒ではなく 少し むらさきに よせる（アニメの セル かげ）。ふち線は もっと こく・同じ 色あい。
const shade = (c, k = 0.22) => mix(mix(c, 0x000000, k * 0.55), 0x5b3a78, k * 0.42);
const line = (c, k = 0.55) => mix(mix(c, 0x1d1226, k), c, 0.08);
const tint = (c, k = 0.3) => mix(c, 0xffffff, k);
function hash(text) { let h = 2166136261; for (const ch of String(text)) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }

// ---- せいかく → 見た目 ------------------------------------------------------------------------
// hair：髪型 ／ eye：目の 形 ／ iris：目の 色 ／ outfit：服の 形 ／ acc：こもの ／ accent：さし色（かみどめ・リボン・ネクタイ）
export const LOOKS = {
  cheerful: { hair: 'sporty', eye: 'round', iris: 0xe58a1f, outfit: 'hoodie', acc: ['starclip'], accent: 0xffb21e },
  relaxed: { hair: 'wavy', eye: 'droop', iris: 0x4f9a5c, outfit: 'cardigan', acc: ['leafpin'], accent: 0x8cc06a },
  shy: { hair: 'bob', eye: 'soft', iris: 0xc4588a, outfit: 'sailor', acc: ['hairbow'], accent: 0xe85a7a },
  bookish: { hair: 'sidepart', eye: 'calm', iris: 0x3d6fc4, outfit: 'shirt', acc: ['glasses'], accent: 0x2f5aa8 },
  foodie: { hair: 'buns', eye: 'round', iris: 0xb0602a, outfit: 'apron', acc: ['bunties'], accent: 0xf06a4a },
  stylish: { hair: 'sidepony', eye: 'sharp', iris: 0x8a55d6, outfit: 'jacket', acc: ['earrings', 'mole'], accent: 0xff6fae },
  earnest: { hair: 'straight', eye: 'sharp', iris: 0x2a8f8c, outfit: 'blazer', acc: ['headband'], accent: 0x1f6f6a },
  playful: { hair: 'messy', eye: 'cat', iris: 0x7fae2a, outfit: 'stripes', acc: ['bandage', 'fang'], accent: 0xffd23c },
};

// 島の キャラクター（island-cast.js の CAST）の 色。島に 立つ 子が 会話の はこに 出る ときの 絵（いまは ゆぴちゃん だけ）。
const CAST_LOOK = {
  yupi: { skin: 0xffdfe8, hair: 0xef5a94, hair2: 0xff8fb6, hairStyle: 'bob', iris: 0xc23a78, top: 0xff9cc2, outfit: 'yupi', accent: 0xff4f8b, eye: 'round', acc: ['rabbit', 'heartclip'], personality: 'shy' },
  main: { skin: 0xf1c9a2, hair: 0x3a2a22, hairStyle: 'sidepart', iris: 0x3d6fc4, top: 0x1f4e79, outfit: 'blazer', accent: 0xf2c14e, eye: 'calm', acc: ['captain'], personality: 'earnest' },
  willow: { skin: 0xe8c39a, hair: 0x7a4a2a, hairStyle: 'twin', iris: 0x4f9a5c, top: 0xf6c63c, outfit: 'hoodie', accent: 0xe5533d, eye: 'round', acc: ['strawhat'], personality: 'cheerful' },
  errand: { skin: 0xdba57e, hair: 0x2b2622, hairStyle: 'sporty', iris: 0xb0602a, top: 0xd9453a, outfit: 'stripes', accent: 0xfff4d6, eye: 'round', acc: ['postcap'], personality: 'cheerful' },
  school: { skin: 0xf1c9a2, hair: 0xc9ccd2, hairStyle: 'sidepart', iris: 0x2a8f8c, top: 0x3d7a5a, outfit: 'shirt', accent: 0xf2c14e, eye: 'calm', acc: ['glasses', 'mustache'], personality: 'bookish' },
  arena: { skin: 0xdba57e, hair: 0xd9453a, hairStyle: 'sidepony', iris: 0xe58a1f, top: 0x5a6f8f, outfit: 'jacket', accent: 0xf2c14e, eye: 'sharp', acc: [], personality: 'earnest' },
  pet: { skin: 0xf1c9a2, hair: 0x8a5a3a, hairStyle: 'bob', iris: 0xb0602a, top: 0xf0a060, outfit: 'hoodie', accent: 0xfff4d6, eye: 'round', acc: ['bearhood'], personality: 'relaxed' },
  talk: { skin: 0xe8c39a, hair: 0x3a3f8f, hairStyle: 'bob', iris: 0x2a8f8c, top: 0x8fe0c8, outfit: 'jacket', accent: 0xff7fa8, eye: 'round', acc: ['headphones'], personality: 'cheerful' },
  wear: { skin: 0xf1c9a2, hair: 0xf0b6c8, hairStyle: 'wavy', iris: 0x8a55d6, top: 0xff8fb4, outfit: 'jacket', accent: 0x7a4ab0, eye: 'sharp', acc: ['beret'], personality: 'stylish' },
  mini: { skin: 0xdba57e, hair: 0xf2b04a, hairStyle: 'messy', iris: 0x7fae2a, top: 0x6a5acd, outfit: 'stripes', accent: 0xffd84a, eye: 'cat', acc: ['bandage', 'fang'], personality: 'playful' },
  homework: { skin: 0xf1c9a2, hair: 0x4a3426, hairStyle: 'bob', iris: 0x3d6fc4, top: 0xfff4d6, outfit: 'sailor', accent: 0xf2b04a, eye: 'soft', acc: [], personality: 'earnest' },
  reading: { skin: 0xc68d65, hair: 0x2b2622, hairStyle: 'buns', iris: 0x8a55d6, top: 0x7a4ab0, outfit: 'cardigan', accent: 0xffd84a, eye: 'calm', acc: ['glasses'], personality: 'bookish' },
  abc: { skin: 0xe8c39a, hair: 0xf2b04a, hairStyle: 'buns', iris: 0x3d6fc4, top: 0x4aa3ff, outfit: 'apron', accent: 0xe5533d, eye: 'round', acc: [], personality: 'cheerful' },
  farm: { skin: 0xdba57e, hair: 0xc9703a, hairStyle: 'twin', iris: 0x4f9a5c, top: 0xf4efe2, outfit: 'apron', accent: 0x5a8f4a, eye: 'round', acc: ['strawhat'], personality: 'foodie' },
  land: { skin: 0xf1c9a2, hair: 0x4a3426, hairStyle: 'sidepart', iris: 0x2a8f8c, top: 0x2f4a3f, outfit: 'blazer', accent: 0xe27a2d, eye: 'calm', acc: ['mustache'], personality: 'earnest' },
  fishworld: { skin: 0xc68d65, hair: 0xf0f0f0, hairStyle: 'sporty', iris: 0x3d6fc4, top: 0x2f6f8f, outfit: 'hoodie', accent: 0xf2b04a, eye: 'droop', acc: ['beard', 'postcap'], personality: 'relaxed' },
  conv: { skin: 0xa9714d, hair: 0x2b2622, hairStyle: 'messy', iris: 0xb0602a, top: 0xfff4d6, outfit: 'apron', accent: 0x8a5a3a, eye: 'round', acc: [], personality: 'relaxed' },
  eiken: { skin: 0xf1c9a2, hair: 0x2b2622, hairStyle: 'buns', iris: 0xc4588a, top: 0xf4efe2, outfit: 'blazer', accent: 0xf0b6c8, eye: 'sharp', acc: [], personality: 'earnest' },
  park: { skin: 0xe8c39a, hair: 0xe27a2d, hairStyle: 'messy', iris: 0x3d6fc4, top: 0xe5533d, outfit: 'jacket', accent: 0xf2c14e, eye: 'cat', acc: [], personality: 'playful' },
};

// 3D の かみの 色は くらい 色が 多い。2D では 黒を「青みの こい はいいろ」に もちあげて、ひかりと かげが 見えるように する。
function hairBase(c) {
  const l = lum(c);
  if (l < 0.12) return mix(c, 0x4b4a6e, 0.55);
  if (l < 0.2) return mix(c, 0x6a5068, 0.3);
  return c;
}

// who → 絵の 設計（色と 形）。who：{ seed, color, personality?, cast?, name? }
export function portraitSpec(who = {}) {
  const castId = who.cast && CAST_LOOK[who.cast] ? who.cast : null;
  if (castId) {
    const c = CAST_LOOK[castId];
    return { key: `cast:${castId}`, cast: castId, skin: c.skin, hair: hairBase(c.hair), hair2: c.hair2 || null, hairStyle: c.hairStyle, eye: c.eye, iris: c.iris, top: c.top, outfit: c.outfit, accent: c.accent, acc: c.acc.slice(), hat: null, extra: 'none', personality: c.personality, ahoge: false };
  }
  const seed = String(who.seed ?? who.key ?? 'villager');
  const L = villagerLook(seed);
  const personality = personalityOf(seed, who.personality);
  const P = LOOKS[personality] || LOOKS.cheerful;
  const h = hash(`${seed}#face`);
  const acc = P.acc.slice();
  // 3D の 体と 同じ こもの（めがね・マフラー・エプロン・ひげ・かばん・リボン・ほお）。
  const extra = L.extra;
  if (extra === 'glasses' && !acc.includes('glasses')) acc.push('glasses');
  if (extra === 'beard') acc.push('beard');
  if (extra === 'scarf') acc.push('scarf');
  if (extra === 'bag') acc.push('strap');
  if (extra === 'bow') acc.push('collarbow');
  if (extra === 'apron' && ['hoodie', 'stripes', 'cardigan'].includes(P.outfit)) acc.push('apronbib');
  if (extra === 'blush') acc.push('freckles');
  const hat = { cap: 'cap', straw: 'straw', beanie: 'beanie' }[L.style] || null;
  // 目の 色は せいかくの 色を 少し ずらす（同じ せいかくでも 人ごとに ちがう）。
  const iris = mix(P.iris, [0x3d6fc4, 0x4f9a5c, 0xb0602a, 0x8a55d6, 0x2a8f8c][h % 5], 0.18);
  return {
    key: `v:${seed}|${who.color}|${personality}`, cast: null, skin: L.skin, hair: hairBase(L.hair), hair2: null, hairStyle: P.hair, eye: P.eye, iris,
    top: Number(who.color) || 0xcbbb95, outfit: P.outfit, accent: P.accent, acc, hat, hatColor: L.hat, extra, personality, ahoge: personality === 'cheerful' || (h >>> 8) % 4 === 0,
  };
}

// ---- 形 -----------------------------------------------------------------------------------
// 絵の 大きさ 400×460。かおの まんなか x=200。目は y=208。
const W = 400, H = 460;
const CX = 200, EYE_Y = 210;
const FACE = 'M117,182 C117,112 156,80 200,80 C244,80 283,112 283,182 C283,228 268,262 239,287 C225,298 212,304 200,304 C188,304 175,298 161,287 C132,262 117,228 117,182 Z';
const NECK = 'M176,272 L176,330 C186,338 214,338 224,330 L224,272 Z';
const BODY = 'M38,462 C42,412 60,384 104,370 C138,359 166,350 178,326 L222,326 C234,350 262,359 296,370 C340,384 358,412 362,462 Z';
const P = (x, y) => `${x.toFixed(1)},${y.toFixed(1)}`;

// かみの 毛先：pts（右から 左へ）を、毛束が 同じ むきに しなる 曲線で つなぐ。
function strands(pts, bend = 0.18) {
  let d = '';
  for (let i = 1; i < pts.length; i += 1) {
    const [ax, ay] = pts[i - 1], [bx, by] = pts[i];
    const mx = (ax + bx) / 2, my = (ay + by) / 2, dx = bx - ax, dy = by - ay;
    const k = Array.isArray(bend) ? bend[(i - 1) % bend.length] : bend;
    d += ` Q${P(mx - dy * k, my + dx * k)} ${P(bx, by)}`;
  }
  return d;
}
const DOME = 'M98,232 C82,150 112,52 202,50 C290,52 320,150 302,232';

// 髪型：back（頭の うしろ・体より 先に かく）／ front（前がみ・頭の 上）／ lock（体の 前に たれる 毛・front と 同じ 色）
// shadeLines（前がみの 中の 毛すじ）。
const HAIR = {
  sporty: {
    back: 'M112,236 C96,170 116,86 200,80 C284,86 304,170 288,236 C276,262 252,276 200,276 C148,276 124,262 112,236 Z',
    front: `${DOME} L296,236${strands([[300, 258], [288, 192], [276, 196], [262, 146], [246, 186], [232, 142], [214, 182], [198, 140], [180, 188], [164, 146], [148, 186], [132, 160], [118, 200], [100, 258]], 0.16)} Z`,
  },
  wavy: {
    back: 'M104,200 C86,110 132,60 200,60 C268,60 314,110 296,200 C300,260 318,300 334,350 C344,384 330,410 316,430 C326,400 314,384 296,372 C306,340 286,320 280,296 L120,296 C114,320 94,340 104,372 C86,384 74,400 84,430 C70,410 56,384 66,350 C82,300 100,260 104,200 Z',
    front: `${DOME} L300,250${strands([[300, 250], [286, 176], [266, 196], [250, 132], [232, 180], [206, 122], [176, 176], [168, 140], [148, 186], [132, 156], [112, 252]], [0.22, 0.12])} Z`,
    lock: 'M108,236 C96,284 112,330 96,388 C92,404 102,418 116,420 C108,400 122,384 126,360 C134,320 120,290 128,250 Z M292,236 C304,284 288,330 304,388 C308,404 298,418 284,420 C292,400 278,384 274,360 C266,320 280,290 272,250 Z',
  },
  bob: {
    back: 'M100,214 C88,120 132,62 200,62 C268,62 312,120 300,214 C304,250 310,280 300,300 C290,312 270,312 256,300 L144,300 C130,312 110,312 100,300 C90,280 96,250 100,214 Z',
    front: `${DOME} C312,262 308,292 296,304 C288,294 286,270 284,248 L280,176${strands([[280, 176], [262, 172], [246, 178], [228, 172], [210, 178], [192, 172], [174, 178], [156, 172], [138, 178], [120, 176]], 0.12)} L116,248 C114,270 112,294 104,304 C92,292 88,262 98,232 Z`,
  },
  sidepart: {
    back: 'M110,238 C96,170 118,84 200,78 C282,84 304,170 290,238 C278,262 252,274 200,274 C148,274 122,262 110,238 Z',
    front: `${DOME} L298,232 C292,206 290,186 286,168 C276,146 256,118 238,104 C236,128 226,150 204,162 C184,174 158,176 136,170 C128,184 120,206 110,236 L102,232 Z`,
    sweep: 'M238,104 C232,140 206,166 160,176 C176,180 200,178 216,170 C236,158 248,130 244,106 Z',
  },
  buns: {
    back: 'M110,236 C96,170 116,86 200,80 C284,86 304,170 290,236 C278,262 252,276 200,276 C148,276 122,262 110,236 Z',
    front: `${DOME} L298,236 C294,212 290,192 284,172${strands([[284, 172], [264, 160], [246, 176], [224, 150], [204, 170], [184, 148], [164, 174], [144, 156], [122, 174]], 0.2)} C116,190 112,212 106,238 Z`,
    buns: [[124, 78], [276, 78]],
  },
  sidepony: {
    back: 'M110,236 C96,170 116,86 200,80 C284,86 304,170 290,236 C278,262 252,276 200,276 C148,276 122,262 110,236 Z',
    tail: 'M112,128 C70,128 46,170 52,232 C58,300 40,350 66,404 C74,420 92,428 104,424 C88,404 92,380 100,356 C118,300 102,254 116,200 C120,180 124,158 132,142 Z',
    front: `${DOME} L302,262 C296,244 292,220 288,200 C284,180 278,160 268,146 C250,154 236,176 224,198 C218,170 206,150 188,140 C176,156 158,170 138,176 C128,188 118,210 110,236 L100,232 Z`,
    sweep: 'M268,146 C278,196 300,240 304,290 C306,310 300,326 292,336 C294,300 286,262 274,236 C266,214 262,182 268,146 Z',
  },
  straight: {
    back: 'M104,200 C90,116 132,60 200,60 C268,60 310,116 296,200 L310,462 L90,462 Z',
    front: `${DOME} L302,240${strands([[302, 240], [286, 176], [270, 172], [252, 178], [234, 170], [214, 178], [202, 164]], 0.1)}${strands([[202, 164], [194, 178], [174, 170], [156, 178], [138, 172], [118, 178], [98, 240]], 0.1)} Z`,
    lock: 'M104,214 C98,270 108,330 100,392 C98,412 106,428 118,436 C114,414 122,398 124,380 C128,400 136,414 142,420 C134,396 136,350 132,300 C130,270 128,240 128,222 Z M296,214 C302,270 292,330 300,392 C302,412 294,428 282,436 C286,414 278,398 276,380 C272,400 264,414 258,420 C266,396 264,350 268,300 C270,270 272,240 272,222 Z',
  },
  messy: {
    back: 'M108,240 C90,170 110,82 200,76 C290,82 310,170 292,240 C280,266 254,278 200,278 C146,278 120,266 108,240 Z',
    front: `M98,236 Q86,214 92,198 Q80,176 88,156 Q84,128 100,118 Q96,88 120,84 Q126,58 156,64 Q168,40 198,52 Q220,32 238,58 Q264,44 274,70 Q304,72 302,100 Q324,116 310,140 Q326,166 308,184 Q318,208 304,240${strands([[304, 240], [282, 172], [274, 196], [262, 136], [246, 184], [232, 128], [214, 170], [196, 126], [178, 180], [160, 132], [144, 178], [128, 146], [116, 196], [106, 240]], [0.22, -0.08])} Z`,
  },
  twin: {
    back: 'M100,214 C88,120 132,62 200,62 C268,62 312,120 300,214 C304,250 296,280 280,292 L120,292 C104,280 96,250 100,214 Z',
    tails: 'M104,150 C64,150 40,200 46,262 C52,320 40,368 62,410 C70,424 86,430 98,426 C84,406 88,384 94,360 C108,306 96,260 110,210 Z M296,150 C336,150 360,200 354,262 C348,320 360,368 338,410 C330,424 314,430 302,426 C316,406 312,384 306,360 C292,306 304,260 290,210 Z',
    front: `${DOME} L298,236${strands([[298, 236], [284, 174], [268, 192], [254, 138], [238, 178], [220, 132], [202, 172], [186, 130], [168, 176], [152, 138], [136, 186], [122, 160], [102, 236]], 0.16)} Z`,
  },
};

// ---- 目 -------------------------------------------------------------------------------------
// o：外がわの むき（左目 -1・右目 +1）。cfg：lid（上まぶたが 下がる）・tilt（目じりが 上がる）・gaze（黒目の ずれ）・irisK（黒目の 大きさ）
function eyeOpen(cx, o, cfg, S, id) {
  const lid = cfg.lid || 0, tilt = cfg.tilt || 0, inDy = cfg.inDy || 0;
  const cy = EYE_Y;
  const I = [cx - o * 22, cy - 2 + inDy];
  const O = [cx + o * 27, cy - 8 - tilt];
  const c1 = [cx - o * 16, cy - 30 + lid + inDy * 0.6];
  const c2 = [cx + o * 16, cy - 34 + lid - tilt * 0.4];
  const B1 = [cx + o * 28, cy + 12 - tilt * 0.3], B2 = [cx + o * 14, cy + 26], B3 = [cx, cy + 26], B4 = [cx - o * 14, cy + 26], B5 = [cx - o * 23, cy + 12];
  const top = `M${P(...I)} C${P(...c1)} ${P(...c2)} ${P(...O)}`;
  const shape = `${top} C${P(...B1)} ${P(...B2)} ${P(...B3)} C${P(...B4)} ${P(...B5)} ${P(...I)} Z`;
  const k = cfg.irisK || 1;
  const gx = (cfg.gaze?.[0] || 0) - o * 1.5, gy = (cfg.gaze?.[1] || 0);
  const ix = cx + gx, iy = cy + 5 + gy;
  const rx = 18.5 * k, ry = 23.5 * k;
  const irisDark = line(S.iris, 0.5), irisMid = S.iris, irisLight = tint(S.iris, 0.55);
  let out = `<clipPath id="${id}"><path d="${shape}"/></clipPath>`;
  out += `<path d="${shape}" fill="#fffdfa"/>`;
  out += `<g clip-path="url(#${id})">`;
  // 黒目：上が こく 下が あかるい・ふちは こい 色・下に 光の 三日月
  out += `<ellipse cx="${ix}" cy="${iy}" rx="${rx}" ry="${ry}" fill="url(#iris)"/>`;
  out += `<ellipse cx="${ix}" cy="${iy}" rx="${rx}" ry="${ry}" fill="none" stroke="${hx(irisDark)}" stroke-width="2.6"/>`;
  out += `<path d="M${P(ix - rx * 0.72, iy + ry * 0.28)} Q${P(ix, iy + ry * 1.02)} ${P(ix + rx * 0.72, iy + ry * 0.28)} Q${P(ix, iy + ry * 0.62)} ${P(ix - rx * 0.72, iy + ry * 0.28)} Z" fill="${hx(irisLight)}" opacity=".85"/>`;
  out += `<ellipse cx="${ix}" cy="${iy + 1}" rx="${rx * 0.62}" ry="${ry * 0.62}" fill="none" stroke="${hx(tint(S.iris, 0.3))}" stroke-width="2" opacity=".45"/>`;
  if (cfg.pupil !== false) out += `<ellipse cx="${ix}" cy="${iy - 1}" rx="${(cfg.cat ? 4.5 : 8.5) * k}" ry="${12 * k}" fill="${hx(line(S.iris, 0.72))}"/>`;
  // 上まぶたの かげ（まつげの 下）
  out += `<path d="${top} L${P(O[0], O[1] + 12)} C${P(c2[0], c2[1] + 13)} ${P(c1[0], c1[1] + 12)} ${P(I[0], I[1] + 10)} Z" fill="${hx(shade(irisMid, 0.5))}" opacity=".32"/>`;
  // 光：大きな 光（左上）・小さな 光（右下）・きらり。ふたつの 目で 同じ むき（光は 左上から）。
  if (cfg.hearts) {
    out += heartPath(ix - 6.5 * k, iy - 9 * k, 7.5 * k, '#ffffff', 0.98) + heartPath(ix + 7 * k, iy + 9 * k, 3.6 * k, '#ffe6f0', 0.95);
  } else if (cfg.stars) {
    out += starPath(ix - 6 * k, iy - 8 * k, 7.5 * k, '#ffffff');
  } else {
    out += `<ellipse cx="${ix - 6.5 * k}" cy="${iy - 9.5 * k}" rx="${6.6 * k}" ry="${8.2 * k}" fill="#fff" transform="rotate(-20 ${ix - 6.5 * k} ${iy - 9.5 * k})"/>`;
    out += `<circle cx="${ix + 7.5 * k}" cy="${iy + 9 * k}" r="${3.4 * k}" fill="#fff" opacity=".95"/>`;
    out += `<circle cx="${ix + 9 * k}" cy="${iy - 12 * k}" r="${1.7 * k}" fill="#fff" opacity=".9"/>`;
  }
  if (cfg.tears) out += `<path d="M${P(cx - o * 18, cy + 20)} Q${P(cx, cy + 30)} ${P(cx + o * 22, cy + 16)} L${P(cx + o * 22, cy + 10)} Q${P(cx, cy + 22)} ${P(cx - o * 18, cy + 14)} Z" fill="#bfe6ff" opacity=".85"/>`;
  out += '</g>';
  // ふち：まつげ（目じりに 向かって 太く・はねる）
  const lash = hx(S.lashC);
  const F = [cx + o * (35 + (cfg.lashX || 0)), cy - 17 - tilt - (cfg.lashUp || 0)];
  out += `<path d="${top} L${P(...F)} L${P(O[0] - o * 2, O[1] + 7)} C${P(c2[0], c2[1] + 6.5)} ${P(c1[0], c1[1] + 5.5)} ${P(I[0] + o * 1, I[1] + 2.5)} Z" fill="${lash}" stroke="${lash}" stroke-width="2" stroke-linejoin="round"/>`;
  if (cfg.lashes) { // まつげを 2 本 足す（おしゃれ・しっかり）：上まぶたの 線の 上から 外へ はねる
    const bz = (t) => { const u = 1 - t; return [u * u * u * I[0] + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t * t * t * O[0], u * u * u * I[1] + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t * t * t * O[1]]; };
    const a = bz(0.62), b = bz(0.8);
    out += `<path d="M${P(a[0], a[1] + 1)} q${o * 5},-7 ${o * 12},-9 M${P(b[0], b[1] + 1)} q${o * 6},-5 ${o * 13},-5" stroke="${lash}" stroke-width="3" stroke-linecap="round" fill="none"/>`;
  }
  // 下まつげ・目の 下の 線
  out += `<path d="M${P(cx + o * 26, cy + 4 - tilt * 0.4)} Q${P(cx + o * 22, cy + 22)} ${P(cx + o * 6, cy + 27)}" stroke="${lash}" stroke-width="2.2" stroke-linecap="round" fill="none" opacity=".75"/>`;
  out += `<path d="M${P(cx - o * 8, cy + 28)} L${P(cx - o * 14, cy + 26)}" stroke="${lash}" stroke-width="1.6" stroke-linecap="round" opacity=".45"/>`;
  // ふたえの 線
  out += `<path d="M${P(cx - o * 10, cy - 36 + lid)} Q${P(cx + o * 10, cy - 43 + lid)} ${P(cx + o * 26, cy - 28 - tilt)}" stroke="${hx(S.skinLine)}" stroke-width="1.7" stroke-linecap="round" fill="none" opacity=".55"/>`;
  return out;
}
// とじた 目：smile（∩）・down（ねむい ⌒の 下むき）・tight（ぎゅっ ＞＜）
function eyeClosed(cx, o, kind, S) {
  const cy = EYE_Y + 4, lash = hx(S.lashC);
  if (kind === 'smile') {
    return `<path d="M${P(cx - o * 22, cy + 6)} Q${P(cx, cy - 22)} ${P(cx + o * 24, cy + 4)}" stroke="${lash}" stroke-width="6" stroke-linecap="round" fill="none"/>`
      + `<path d="M${P(cx + o * 22, cy)} l${o * 9},-5" stroke="${lash}" stroke-width="3" stroke-linecap="round"/>`;
  }
  if (kind === 'tight') {
    return `<path d="M${P(cx - o * 20, cy - 12)} L${P(cx + o * 14, cy)} L${P(cx - o * 20, cy + 10)}" stroke="${lash}" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`;
  }
  return `<path d="M${P(cx - o * 22, cy - 2)} Q${P(cx, cy + 12)} ${P(cx + o * 25, cy - 4)}" stroke="${lash}" stroke-width="5.5" stroke-linecap="round" fill="none"/>`
    + `<path d="M${P(cx + o * 10, cy + 4)} l${o * 3},7 M${P(cx + o * 18, cy + 1)} l${o * 5},6" stroke="${lash}" stroke-width="2.2" stroke-linecap="round" opacity=".8"/>`;
}
// まゆ：inY / outY（内がわ・外がわの 上下）・arch（山）
function brow(cx, o, b, S) {
  const by = EYE_Y - 50 + (b.y || 0);
  const I = [cx - o * 16, by + (b.inY || 0)], O = [cx + o * 27, by + (b.outY || 0) + 4], C = [cx + o * 6, by - 8 + (b.arch || 0)];
  const c = hx(S.browC);
  return `<path d="M${P(...I)} Q${P(...C)} ${P(...O)} Q${P(C[0], C[1] + 5.5)} ${P(I[0], I[1] + 5)} Z" fill="${c}" stroke="${c}" stroke-width="1.6" stroke-linejoin="round"/>`;
}
function heartPath(x, y, r, fill, op = 1) {
  return `<path d="M${P(x, y + r * 0.9)} C${P(x - r * 1.3, y)} ${P(x - r * 0.9, y - r * 1.05)} ${P(x, y - r * 0.4)} C${P(x + r * 0.9, y - r * 1.05)} ${P(x + r * 1.3, y)} ${P(x, y + r * 0.9)} Z" fill="${fill}" opacity="${op}"/>`;
}
function starPath(x, y, r, fill, stroke = '') {
  let d = '';
  for (let i = 0; i < 10; i += 1) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r; d += `${i ? 'L' : 'M'}${P(x + Math.cos(a) * rr, y + Math.sin(a) * rr)}`; }
  return `<path d="${d}Z" fill="${fill}"${stroke ? ` stroke="${stroke}" stroke-width="2" stroke-linejoin="round"` : ''}/>`;
}

// ひょうじょう → 目・まゆ・口・ほお・しるし
function moodParts(mood, S) {
  const base = { round: { lid: 0, tilt: 0 }, droop: { lid: 7, tilt: -6 }, soft: { lid: 3, tilt: -2, gaze: [0, 2] }, calm: { lid: 2, tilt: 1 }, sharp: { lid: 2, tilt: 6, lashes: true, lashUp: 3 }, cat: { lid: 0, tilt: 5, lashUp: 2 } }[S.eye] || {};
  const brows = { round: { arch: -1 }, droop: { inY: 0, outY: 6 }, soft: { inY: -3, outY: 4 }, calm: { y: 1 }, sharp: { inY: 2, outY: -2 }, cat: { inY: 2, outY: -3, arch: -2 } }[S.eye] || {};
  const m = { eyes: { kind: 'open', cfg: { ...base } }, brow: { ...brows }, mouth: 'smile', blush: 1, mark: '' };
  switch (mood) {
    case 'happy': m.eyes = { kind: 'smile' }; m.brow = { ...brows, y: -6, arch: -3 }; m.mouth = 'open'; m.blush = 1.25; m.mark = 'note'; break;
    case 'love': m.eyes = { kind: 'open', cfg: { ...base, hearts: true, lid: (base.lid || 0) + 2 } }; m.brow = { ...brows, y: -5, inY: -3 }; m.mouth = 'open'; m.blush = 1.6; m.mark = 'hearts'; break;
    case 'surprised': m.eyes = { kind: 'open', cfg: { ...base, lid: -5, tilt: (base.tilt || 0) * 0.4, irisK: 0.8 } }; m.brow = { y: -13, arch: -6, inY: -2 }; m.mouth = 'o'; m.blush = 0.8; m.mark = 'burst'; break;
    case 'shy': m.eyes = { kind: 'open', cfg: { ...base, lid: (base.lid || 0) + 9, gaze: [-7, 5] } }; m.brow = { y: -2, inY: -8, outY: 5 }; m.mouth = 'wavy'; m.blush = 2.2; m.mark = 'sweat'; break;
    case 'sleepy': m.eyes = { kind: 'down' }; m.brow = { y: 2, inY: 1, outY: 6 }; m.mouth = 'tiny'; m.blush = 0.9; m.mark = 'zzz'; break;
    case 'sad': m.eyes = { kind: 'open', cfg: { ...base, lid: (base.lid || 0) + 5, inDy: -4, tilt: (base.tilt || 0) - 6, tears: true, gaze: [0, 4] } }; m.brow = { y: -2, inY: -11, outY: 7 }; m.mouth = 'frown'; m.blush = 0.7; m.mark = 'tear'; break;
    case 'angry': m.eyes = { kind: 'open', cfg: { ...base, lid: (base.lid || 0) + 8, inDy: 6, tilt: (base.tilt || 0) + 4, irisK: 0.92 } }; m.brow = { y: 2, inY: 11, outY: -7, arch: 2 }; m.mouth = 'pout'; m.blush = 1.1; m.mark = 'vein'; break;
    default: break;
  }
  if (S.eye === 'cat' && m.eyes.cfg) m.eyes.cfg.cat = false;
  return m;
}

function mouthSvg(kind, S) {
  const y = 272, ink = hx(S.mouthLine), inside = '#8e2f3c', tongue = '#f4848c';
  switch (kind) {
    case 'open': return `<clipPath id="mclip"><path d="M180,264 Q200,268 220,264 Q218,294 200,296 Q182,294 180,264 Z"/></clipPath>`
      + `<path d="M180,264 Q200,268 220,264 Q218,294 200,296 Q182,294 180,264 Z" fill="${inside}"/>`
      + `<g clip-path="url(#mclip)"><path d="M178,262 Q200,267 222,262 L222,270 Q200,275 178,270 Z" fill="#fff"/><ellipse cx="200" cy="292" rx="13" ry="8" fill="${tongue}"/></g>`
      + `<path d="M180,264 Q200,268 220,264 Q218,294 200,296 Q182,294 180,264 Z" fill="none" stroke="${ink}" stroke-width="2.6" stroke-linejoin="round"/>`
      + (S.fang ? '<path d="M207,267 L211,276 L214,267 Z" fill="#fff" stroke="#c9a6a6" stroke-width="1"/>' : '');
    case 'o': return `<ellipse cx="200" cy="${y + 6}" rx="9" ry="11" fill="${inside}" stroke="${ink}" stroke-width="2.6"/><ellipse cx="200" cy="${y + 12}" rx="6" ry="4" fill="${tongue}"/>`;
    case 'wavy': return `<path d="M186,${y + 2} q4,-5 7,0 q3.5,5 7,0 q3.5,-5 7,0 q3,4 6,0" stroke="${ink}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`;
    case 'tiny': return `<ellipse cx="203" cy="${y + 2}" rx="5" ry="3.6" fill="${inside}" stroke="${ink}" stroke-width="2"/>`;
    case 'frown': return `<path d="M188,${y + 6} Q200,${y - 4} 212,${y + 6}" stroke="${ink}" stroke-width="3" stroke-linecap="round" fill="none"/>`;
    case 'pout': return `<path d="M187,${y + 6} Q193,${y - 2} 200,${y + 1} Q207,${y - 2} 213,${y + 6}" stroke="${ink}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`;
    default: return `<path d="M185,${y - 2} Q200,${y + 11} 215,${y - 2}" stroke="${ink}" stroke-width="3" stroke-linecap="round" fill="none"/>`
      + `<path d="M193,${y + 7} Q200,${y + 9} 207,${y + 7}" stroke="${ink}" stroke-width="1.6" stroke-linecap="round" fill="none" opacity=".35"/>`
      + (S.fang ? `<path d="M206,${y + 3} L209,${y + 10} L212,${y + 2} Z" fill="#fff" stroke="#c9a6a6" stroke-width="1"/>` : '');
  }
}

// ---- 服 ---------------------------------------------------------------------------------
function outfitSvg(S) {
  const c = S.top, sh = hx(shade(c, 0.3)), ln = hx(line(c, 0.5)), base = hx(c), hl = hx(tint(c, 0.25)), acc = hx(S.accent), accLn = hx(line(S.accent, 0.45));
  const white = '#fffaf2', whiteSh = '#e6dbe6', whiteLn = '#bdaebf';
  let o = '';
  // 体（服の 色）・右がわの かげ（光は 左上）・しわ
  o += `<path d="${BODY}" fill="${base}"/>`;
  o += `<g clip-path="url(#bodyclip)"><path d="M262,346 C300,360 330,392 340,462 L250,462 C266,420 270,380 262,346 Z" fill="${sh}" opacity=".9"/>`
    + `<path d="M70,400 C96,376 120,364 146,356 C122,372 104,390 96,420 Z" fill="${hl}" opacity=".7"/>`
    + `<path d="M128,462 C134,430 142,404 150,388 M276,462 C270,432 262,410 252,394" stroke="${sh}" stroke-width="3" stroke-linecap="round" fill="none" opacity=".7"/></g>`;
  switch (S.outfit) {
    case 'hoodie':
      o += `<path d="M132,350 C150,322 170,312 200,312 C230,312 250,322 268,350 C252,342 236,338 222,340 L200,372 L178,340 C164,338 148,342 132,350 Z" fill="${hx(shade(c, 0.12))}" stroke="${ln}" stroke-width="3" stroke-linejoin="round"/>`;
      o += `<path d="M178,340 L200,372 L222,340" fill="none" stroke="${ln}" stroke-width="2.6" stroke-linejoin="round"/>`;
      o += `<path d="M186,352 C184,376 186,396 182,414 M214,352 C216,376 214,396 218,414" stroke="${white}" stroke-width="4" stroke-linecap="round" fill="none"/>`;
      o += `<rect x="177" y="410" width="10" height="16" rx="3" fill="${acc}" stroke="${accLn}" stroke-width="1.6"/><rect x="213" y="410" width="10" height="16" rx="3" fill="${acc}" stroke="${accLn}" stroke-width="1.6"/>`;
      break;
    case 'cardigan':
      o += `<path d="M176,326 C186,336 214,336 224,326 L236,346 L214,462 L186,462 L164,346 Z" fill="${white}" stroke="${whiteLn}" stroke-width="2.4" stroke-linejoin="round"/>`;
      o += `<path d="M176,326 C186,340 214,340 224,326" fill="none" stroke="${whiteLn}" stroke-width="2.4"/>`;
      o += `<path d="M164,344 L190,462 M236,344 L210,462" stroke="${ln}" stroke-width="3" fill="none"/>`;
      o += `<path d="M158,346 L184,462 L168,462 L146,352 Z M242,346 L216,462 L232,462 L254,352 Z" fill="${hl}" opacity=".55"/>`;
      for (const y of [384, 420, 454]) o += `<circle cx="${178 + (y - 384) * 0.12}" cy="${y}" r="5" fill="${acc}" stroke="${accLn}" stroke-width="1.6"/>`;
      break;
    case 'sailor':
      o += `<path d="M120,352 C142,334 166,326 178,324 L200,392 L222,324 C234,326 258,334 280,352 C276,378 262,396 246,404 L200,420 L154,404 C138,396 124,378 120,352 Z" fill="${white}" stroke="${whiteLn}" stroke-width="2.6" stroke-linejoin="round"/>`;
      o += `<path d="M134,356 C150,344 166,338 176,336 L200,404 M266,356 C250,344 234,338 224,336 L200,404" stroke="${acc}" stroke-width="4" fill="none" stroke-linecap="round"/>`;
      o += `<path d="M200,392 L184,382 C176,378 170,396 178,402 L196,398 L186,428 L200,414 L214,428 L204,398 L222,402 C230,396 224,378 216,382 Z" fill="${acc}" stroke="${accLn}" stroke-width="2.2" stroke-linejoin="round"/>`;
      o += `<circle cx="200" cy="396" r="6" fill="${hx(tint(S.accent, 0.15))}" stroke="${accLn}" stroke-width="2"/>`;
      break;
    case 'shirt':
      o += `<path d="M176,326 C186,336 214,336 224,326 L246,350 L216,462 L184,462 L154,350 Z" fill="${white}" stroke="${whiteLn}" stroke-width="2.4" stroke-linejoin="round"/>`;
      o += `<path d="M176,324 L160,356 L194,346 Z M224,324 L240,356 L206,346 Z" fill="${white}" stroke="${whiteLn}" stroke-width="2.4" stroke-linejoin="round"/>`;
      o += `<path d="M193,346 L207,346 L204,360 L214,438 L200,456 L186,438 L196,360 Z" fill="${acc}" stroke="${accLn}" stroke-width="2.2" stroke-linejoin="round"/>`;
      o += `<path d="M190,400 L210,384 M188,426 L212,406" stroke="${hx(tint(S.accent, 0.35))}" stroke-width="3" opacity=".8"/>`;
      // ベスト（服の 色）
      o += `<path d="M120,366 C140,352 156,348 164,350 L188,462 L110,462 C110,420 112,390 120,366 Z M280,366 C260,352 244,348 236,350 L212,462 L290,462 C290,420 288,390 280,366 Z" fill="${base}" stroke="${ln}" stroke-width="2.6" stroke-linejoin="round"/>`;
      break;
    case 'apron':
      o += `<path d="M176,326 C186,338 214,338 224,326" fill="none" stroke="${ln}" stroke-width="3"/>`;
      o += `<path d="M156,382 C170,378 230,378 244,382 L252,462 L148,462 Z" fill="#fff4e0" stroke="#d6c3a2" stroke-width="2.6" stroke-linejoin="round"/>`;
      o += `<path d="M156,382 L136,344 M244,382 L264,344" stroke="#fff4e0" stroke-width="10" stroke-linecap="round"/><path d="M156,382 L136,344 M244,382 L264,344" stroke="#d6c3a2" stroke-width="2" stroke-linecap="round" opacity=".7"/>`;
      o += `<path d="M178,414 L222,414 L220,444 Q200,452 180,444 Z" fill="${hx(tint(S.accent, 0.55))}" stroke="${accLn}" stroke-width="2" stroke-linejoin="round"/>`;
      o += heartPath(200, 428, 7, acc);
      break;
    case 'jacket':
      o += `<path d="M178,326 C186,334 214,334 222,326 L230,462 L170,462 Z" fill="#2f2b3a"/>`;
      o += `<path d="M178,324 L148,350 L166,372 L156,388 L186,462 L170,462 Z M222,324 L252,350 L234,372 L244,388 L214,462 L230,462 Z" fill="${hx(shade(c, 0.12))}" stroke="${ln}" stroke-width="2.6" stroke-linejoin="round"/>`;
      o += `<path d="M184,334 Q200,372 216,334" fill="none" stroke="#f6d36b" stroke-width="2.2"/>`;
      o += starPath(200, 376, 9, '#ffd84a', '#c9971f');
      break;
    case 'blazer':
      o += `<path d="M176,326 C186,336 214,336 224,326 L236,350 L200,420 L164,350 Z" fill="${white}" stroke="${whiteLn}" stroke-width="2.4" stroke-linejoin="round"/>`;
      o += `<path d="M178,324 L144,354 L164,378 L152,392 L196,462 L150,462 L118,380 Z M222,324 L256,354 L236,378 L248,392 L204,462 L250,462 L282,380 Z" fill="${hx(shade(c, 0.1))}" stroke="${ln}" stroke-width="2.6" stroke-linejoin="round"/>`;
      o += `<path d="M200,350 L184,342 C176,340 174,356 182,358 L198,356 Z M200,350 L216,342 C224,340 226,356 218,358 L202,356 Z" fill="${acc}" stroke="${accLn}" stroke-width="2" stroke-linejoin="round"/><circle cx="200" cy="352" r="5" fill="${acc}" stroke="${accLn}" stroke-width="2"/>`;
      o += `<path d="M196,360 L190,392 M204,360 L210,392" stroke="${acc}" stroke-width="5" stroke-linecap="round"/>`;
      o += `<path d="M252,404 L276,404 L274,424 Q264,432 254,424 Z" fill="#f2c14e" stroke="#b8902a" stroke-width="2"/>`;
      o += `<circle cx="200" cy="440" r="4.5" fill="${hx(line(c, 0.35))}"/>`;
      break;
    case 'stripes': {
      o += `<g clip-path="url(#bodyclip)">`;
      for (const y of [362, 392, 422, 452]) o += `<path d="M30,${y} C120,${y - 10} 280,${y - 10} 370,${y}" stroke="${hx(tint(c, 0.55))}" stroke-width="12" fill="none" opacity=".9"/>`;
      o += '</g>';
      o += `<path d="M176,326 C186,342 214,342 224,326" fill="none" stroke="${acc}" stroke-width="7" stroke-linecap="round"/>`;
      o += `<circle cx="252" cy="394" r="14" fill="${acc}" stroke="${accLn}" stroke-width="2.4"/>` + starPath(252, 394, 7, '#fff');
      break;
    }
    case 'yupi':
      o += `<path d="M164,330 C176,344 190,350 200,350 C210,350 224,344 236,330 C248,338 252,356 236,366 C220,374 208,368 200,360 C192,368 180,374 164,366 C148,356 152,338 164,330 Z" fill="#fff6fa" stroke="#e7b3c8" stroke-width="2.6" stroke-linejoin="round"/>`;
      o += heartPath(200, 400, 16, '#ff4f8b') + heartPath(195, 394, 5, '#ffd0e0', 0.9);
      break;
    default: break;
  }
  o += `<path d="${BODY}" fill="none" stroke="${ln}" stroke-width="3" stroke-linejoin="round"/>`;
  return o;
}

// ---- 1 まい -------------------------------------------------------------------------------
export function renderPortrait(spec, mood = 'smile') {
  const S = { ...spec };
  // 2D の はだは 3D より 少し あかるく あたたかく（アニメの はだ）。かげは あかみの ある 色・ふち線は こげ茶。
  const skin = mix(S.skin, 0xffe2cf, 0.18 + lum(S.skin) * 0.14), hair = S.hair;
  S.skin = skin; S.skinSh = mix(skin, 0xd27a68, 0.3); S.skinLine = mix(skin, 0x7a3428, 0.6); S.mouthLine = mix(line(skin, 0.6), 0x8e2f3c, 0.35);
  S.lashC = mix(line(hair, 0.62), 0x2a1830, 0.45); S.browC = mix(line(hair, 0.35), S.lashC, 0.3);
  S.fang = S.acc.includes('fang');
  const hairSh = hx(shade(hair, 0.32)), hairLn = hx(line(hair, 0.5)), hairHl = hx(mix(hair, lum(hair) > 0.6 ? 0xffffff : 0xfff0d8, lum(hair) > 0.6 ? 0.55 : 0.4)), hairB = 'url(#hairG)';
  const hs = HAIR[S.hairStyle] || HAIR.sporty;
  const m = moodParts(mood, S);
  const blushK = m.blush * (lum(skin) < 0.45 ? 0.75 : 1);
  let g = '';
  // うしろの もの：ポニーテール・ツインテール・うしろ髪・うさぎの 耳・おだんご
  const hairShape = (d, extra = '') => `<path d="${d}" fill="${hairB}" stroke="${hairLn}" stroke-width="3" stroke-linejoin="round"${extra}/>`;
  const hairFlat = hx(hair);
  if (S.acc.includes('rabbit')) {
    const ear = (s) => `<path d="M${200 + s * 38},96 C${200 + s * 40},40 ${200 + s * 64},-6 ${200 + s * 92},4 C${200 + s * 112},14 ${200 + s * 92},64 ${200 + s * 72},104 Z" fill="${hx(skin)}" stroke="${hx(S.skinLine)}" stroke-width="3" stroke-linejoin="round"/>`
      + `<path d="M${200 + s * 50},92 C${200 + s * 54},50 ${200 + s * 70},18 ${200 + s * 88},20 C${200 + s * 98},30 ${200 + s * 84},66 ${200 + s * 70},96 Z" fill="#ff9cbf" opacity=".85"/>`;
    g += ear(-1) + ear(1);
  }
  if (hs.tail) g += hairShape(hs.tail) + `<path d="M70,240 C66,300 74,350 88,396" stroke="${hairSh}" stroke-width="6" fill="none" stroke-linecap="round" opacity=".6"/>`;
  if (hs.tails) g += hairShape(hs.tails) + `<path d="M64,250 C62,310 72,356 84,398 M336,250 C338,310 328,356 316,398" stroke="${hairSh}" stroke-width="6" fill="none" stroke-linecap="round" opacity=".6"/>`;
  g += hairShape(hs.back);
  g += `<path d="${hs.back}" fill="${hairSh}" opacity=".45"/>`;
  // 首・体
  g += `<path d="${NECK}" fill="${hx(S.skinSh)}" stroke="${hx(S.skinLine)}" stroke-width="2.6"/>`;
  g += `<path d="M176,300 Q200,326 224,300 L224,316 Q200,336 176,316 Z" fill="${hx(shade(skin, 0.38))}" opacity=".5"/>`;
  g += outfitSvg(S);
  // 体の 前の こもの：マフラー・かばんの ひも・リボン・エプロン
  if (S.acc.includes('strap')) g += `<path d="M126,350 L300,462" stroke="#b08850" stroke-width="13" stroke-linecap="round"/><path d="M126,350 L300,462" stroke="#8a6638" stroke-width="2" stroke-dasharray="7 6" opacity=".7"/>`;
  if (S.acc.includes('apronbib')) g += `<path d="M162,390 C176,386 224,386 238,390 L244,462 L156,462 Z" fill="#fff4e0" stroke="#d6c3a2" stroke-width="2.4"/>`;
  if (S.acc.includes('collarbow')) g += `<path d="M200,336 L178,324 C168,320 164,346 176,348 Z M200,336 L222,324 C232,320 236,346 224,348 Z" fill="#d9534f" stroke="#9e3431" stroke-width="2"/><circle cx="200" cy="336" r="6" fill="#e86460" stroke="#9e3431" stroke-width="2"/>`;
  if (S.acc.includes('scarf')) { const sc = S.hatColor ?? 0xd9534f; g += `<path d="M164,316 C180,334 220,334 236,316 C248,322 252,338 240,348 C220,360 180,360 160,348 C148,338 152,322 164,316 Z" fill="${hx(sc)}" stroke="${hx(line(sc))}" stroke-width="2.6"/><path d="M214,350 L222,400 L244,396 L232,346 Z" fill="${hx(shade(sc, 0.15))}" stroke="${hx(line(sc))}" stroke-width="2.6" stroke-linejoin="round"/><path d="M176,344 L224,344" stroke="${hx(tint(sc, 0.4))}" stroke-width="3" stroke-dasharray="4 6"/>`; }
  // 耳
  for (const s of [-1, 1]) g += `<ellipse cx="${200 + s * 84}" cy="214" rx="13" ry="19" fill="${hx(skin)}" stroke="${hx(S.skinLine)}" stroke-width="2.6"/><path d="M${200 + s * 86},204 q${s * 5},8 0,18" stroke="${hx(S.skinSh)}" stroke-width="3" fill="none" stroke-linecap="round"/>`;
  if (S.acc.includes('earrings')) for (const s of [-1, 1]) g += `<circle cx="${200 + s * 86}" cy="236" r="4" fill="#ffd84a" stroke="#c9971f" stroke-width="1.5"/>` + starPath(200 + s * 86, 250, 7, '#ffd84a', '#c9971f');
  // かお：はだ・右がわと あごの かげ（セル）・ふち
  g += `<path d="${FACE}" fill="${hx(S.skinSh)}"/>`;
  g += `<g clip-path="url(#faceclip)"><path d="${FACE}" fill="${hx(skin)}" transform="translate(-7,-6)"/>`;
  // 前がみの かげ（おでこに おちる）
  g += `<path d="${hs.front}" fill="${hx(S.skinSh)}" transform="translate(4,10)" opacity=".75"/>`;
  g += '</g>';
  g += `<path d="${FACE}" fill="none" stroke="${hx(S.skinLine)}" stroke-width="3" stroke-linejoin="round"/>`;
  // ほお
  const bl = S.acc.includes('rabbit') ? '#ff7fa8' : '#ff8f9c';
  if (blushK > 0) {
    for (const s of [-1, 1]) {
      g += `<ellipse cx="${200 + s * 52}" cy="246" rx="${21 * Math.min(1.25, 0.8 + blushK * 0.2)}" ry="${10.5 * Math.min(1.3, 0.8 + blushK * 0.2)}" fill="url(#blush)" opacity="${Math.min(1, 0.55 + blushK * 0.22).toFixed(2)}"/>`;
      if (blushK > 1.4) g += `<path d="M${200 + s * 52 - 12},250 l6,-9 M${200 + s * 52 - 3},251 l6,-9 M${200 + s * 52 + 6},250 l6,-9" stroke="${hx(mix(0xff6f84, skin, 0.2))}" stroke-width="2.2" stroke-linecap="round" opacity=".8"/>`;
    }
  }
  if (S.acc.includes('freckles')) for (const s of [-1, 1]) for (const [dx, dy] of [[-8, -4], [2, -6], [8, 2], [-2, 4]]) g += `<circle cx="${200 + s * 54 + dx}" cy="${240 + dy}" r="1.8" fill="${hx(shade(skin, 0.4))}" opacity=".6"/>`;
  // 目・まゆ・はな・口
  for (const [cx, o] of [[156, -1], [244, 1]]) {
    if (m.eyes.kind === 'open') g += eyeOpen(cx, o, m.eyes.cfg, S, `eye${o < 0 ? 'L' : 'R'}`);
    else g += eyeClosed(cx, o, m.eyes.kind, S);
  }
  g += `<path d="M203,240 Q207,249 201,252" stroke="${hx(S.skinLine)}" stroke-width="2.2" stroke-linecap="round" fill="none" opacity=".55"/><circle cx="199" cy="243" r="1.8" fill="#fff" opacity=".7"/>`;
  g += mouthSvg(m.mouth, S);
  if (S.acc.includes('mole')) g += `<circle cx="262" cy="262" r="2.2" fill="${hx(line(skin, 0.5))}"/>`;
  if (S.acc.includes('bandage')) g += `<g transform="rotate(-18 136 254)"><rect x="118" y="246" width="36" height="15" rx="6" fill="#fde2b8" stroke="#c99a6a" stroke-width="2"/><rect x="130" y="248" width="12" height="11" rx="2" fill="#f3c99a"/><circle cx="133" cy="251" r="1" fill="#c99a6a"/><circle cx="139" cy="256" r="1" fill="#c99a6a"/></g>`;
  if (S.acc.includes('beard')) g += `<path d="M140,252 C150,294 176,316 200,316 C224,316 250,294 260,252 C252,280 236,294 220,300 C212,303 188,303 180,300 C164,294 148,280 140,252 Z" fill="${hairB}" stroke="${hairLn}" stroke-width="2.4" stroke-linejoin="round"/><path d="M190,312 l2,-6 M206,312 l-1,-6" stroke="${hairLn}" stroke-width="1.6" stroke-linecap="round" opacity=".5"/>`;
  if (S.acc.includes('mustache')) g += `<path d="M200,256 C190,248 172,250 166,262 C178,258 188,264 200,262 C212,264 222,258 234,262 C228,250 210,248 200,256 Z" fill="${hairB}" stroke="${hairLn}" stroke-width="2"/>`;
  // 前がみ（光の わ・毛すじ）
  if (hs.buns && !S.hat) for (const [x, y] of hs.buns) g += `<circle cx="${x}" cy="${y}" r="36" fill="${hairB}" stroke="${hairLn}" stroke-width="3"/><path d="M${x - 22},${y - 6} Q${x},${y - 30} ${x + 22},${y - 8}" stroke="${hairHl}" stroke-width="6" fill="none" stroke-linecap="round" opacity=".8"/><path d="M${x - 18},${y + 14} Q${x},${y + 4} ${x + 20},${y + 16}" stroke="${hairSh}" stroke-width="4" fill="none" stroke-linecap="round" opacity=".7"/>`;
  if (hs.buns && !S.hat && S.acc.includes('bunties')) for (const [x, y] of hs.buns) g += `<path d="M${x - 26},${y + 22} Q${x},${y + 34} ${x + 26},${y + 22}" stroke="${hx(S.accent)}" stroke-width="7" fill="none" stroke-linecap="round"/><circle cx="${x + (x < 200 ? 24 : -24)}" cy="${y + 26}" r="7" fill="${hx(tint(S.accent, 0.2))}" stroke="${hx(line(S.accent))}" stroke-width="2"/>`;
  if (hs.lock) g += hairShape(hs.lock) + `<path d="M116,280 C120,320 112,360 110,400 M284,280 C280,320 288,360 290,400" stroke="${hairSh}" stroke-width="4" fill="none" stroke-linecap="round" opacity=".6"/>`;
  g += `<clipPath id="hairclip"><path d="${hs.front}"/></clipPath>`;
  g += hairShape(hs.front);
  g += `<g clip-path="url(#hairclip)">`;
  // 頭の 上の かげ（右がわ）と 毛先の かげ
  g += `<path d="M236,50 C300,66 320,150 306,240 L330,240 L330,40 Z" fill="${hairSh}" opacity=".75"/>`;
  g += `<path d="${hs.front}" fill="none" stroke="${hairSh}" stroke-width="16" opacity=".35" transform="translate(0,-6)"/>`;
  // 光の わ（天使の わ）：ぎざぎざの 帯
  g += `<path d="M118,112 C140,90 172,80 202,80 C234,80 264,90 286,112 L281,121 L273,113 L266,124 L257,112 L248,123 L238,110 L228,121 L216,108 L204,119 L192,108 L180,121 L169,110 L159,123 L150,112 L141,124 L133,113 L124,122 Z" fill="${hairHl}" opacity=".62"/>`
    + `<path d="M150,94 L156,104 M232,92 L226,102 M190,86 L192,96" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".55"/>`;
  g += `<path d="M146,70 C162,62 180,58 196,58" stroke="#ffffff" stroke-width="5" stroke-linecap="round" fill="none" opacity=".45"/>`;
  g += '</g>';
  if (hs.sweep) g += hairShape(hs.sweep) + `<path d="${hs.sweep}" fill="${hairHl}" opacity=".25"/>`;
  if (hs.tufts) g += hairShape(hs.tufts);
  // 毛すじ（前がみの 中の 細い 線）
  g += `<g clip-path="url(#hairclip)" stroke="${hairLn}" stroke-width="2" fill="none" stroke-linecap="round" opacity=".33">${[118, 140, 162, 184, 206, 228, 250, 272].map((x, i) => `<path d="M${x + (i % 2 ? 3 : -2)},${150 + (i % 3) * 8} Q${(x + 200) / 2 + (x - 200) * 0.25},${110} ${200 + (x - 200) * 0.35},${74 + (i % 2) * 6}"/>`).join('')}</g>`;
  if (S.ahoge && !S.hat) g += `<path d="M198,54 C188,26 206,10 226,18 C210,20 204,34 208,54 Z" fill="${hairB}" stroke="${hairLn}" stroke-width="2.6" stroke-linejoin="round"/>`;
  // まゆ（かみの 上に かく）
  for (const [cx, o] of [[156, -1], [244, 1]]) g += brow(cx, o, m.brow, S);
  // めがね（まゆより 上）
  if (S.acc.includes('glasses')) for (const cx of [156, 244]) g += `<rect x="${cx - 33}" y="${EYE_Y - 30}" width="66" height="58" rx="24" fill="#cfe6ff" fill-opacity=".14" stroke="${hx(mix(S.lashC, 0x6a4a3a, 0.4))}" stroke-width="3.6"/>`;
  if (S.acc.includes('glasses')) g += `<path d="M189,${EYE_Y - 4} Q200,${EYE_Y - 10} 211,${EYE_Y - 4}" stroke="${hx(mix(S.lashC, 0x6a4a3a, 0.4))}" stroke-width="3.4" fill="none"/><path d="M${132},${EYE_Y - 18} l12,-6" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".7"/>`;
  // かみどめ・ぼうし
  g += headAccessories(S, hairLn);
  // 気もちの しるし
  g += markSvg(m.mark, S);
  const defs = `<defs><linearGradient id="iris" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${hx(line(S.iris, 0.45))}"/><stop offset=".45" stop-color="${hx(S.iris)}"/><stop offset="1" stop-color="${hx(tint(S.iris, 0.45))}"/></linearGradient>`
    + `<radialGradient id="blush"><stop offset="0" stop-color="${bl}" stop-opacity=".95"/><stop offset=".6" stop-color="${bl}" stop-opacity=".55"/><stop offset="1" stop-color="${bl}" stop-opacity="0"/></radialGradient>`
    + `<linearGradient id="hairG" x1="0" x2="0" gradientUnits="userSpaceOnUse" y1="40" y2="440"><stop offset="0" stop-color="${hx(tint(hair, 0.12))}"/><stop offset=".35" stop-color="${hx(hair)}"/><stop offset=".6" stop-color="${hx(shade(hair, 0.16))}"/><stop offset="1" stop-color="${hx(shade(hair, 0.28))}"/></linearGradient>`
    + `<clipPath id="faceclip"><path d="${FACE}"/></clipPath><clipPath id="bodyclip"><path d="${BODY}"/></clipPath></defs>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${defs}${g}</svg>`;
}

function headAccessories(S, hairLn) {
  let o = '';
  const acc = hx(S.accent), accLn = hx(line(S.accent, 0.45));
  if (S.acc.includes('starclip')) o += starPath(262, 136, 15, acc, accLn) + `<circle cx="258" cy="131" r="3" fill="#fff" opacity=".8"/>`;
  if (S.acc.includes('leafpin')) o += `<path d="M252,124 C268,104 292,110 296,118 C284,132 264,138 252,124 Z" fill="${acc}" stroke="${accLn}" stroke-width="2.2"/><path d="M256,124 Q274,118 292,118" stroke="${accLn}" stroke-width="1.6" fill="none"/><circle cx="246" cy="132" r="7" fill="#fff4d6" stroke="#d6b36a" stroke-width="2"/><circle cx="246" cy="132" r="3" fill="#f2b04a"/>`;
  if (S.acc.includes('hairbow')) o += `<path d="M262,120 L240,104 C230,98 226,126 238,128 Z M262,120 L286,108 C298,104 298,132 286,132 Z" fill="${acc}" stroke="${accLn}" stroke-width="2.4" stroke-linejoin="round"/><circle cx="262" cy="120" r="7" fill="${hx(tint(S.accent, 0.2))}" stroke="${accLn}" stroke-width="2.2"/>`;
  if (S.acc.includes('heartclip')) o += heartPath(268, 124, 14, acc) + heartPath(264, 118, 4, '#ffd0e0', 0.9);
  if (S.acc.includes('pencil')) o += `<g transform="rotate(-62 296 150)"><rect x="268" y="144" width="52" height="10" rx="2" fill="#f2b04a" stroke="#b8802a" stroke-width="1.8"/><path d="M320,144 L332,149 L320,154 Z" fill="#f4d9b0" stroke="#b8802a" stroke-width="1.6"/><rect x="262" y="144" width="8" height="10" fill="#f08a8a"/></g>`;
  if (S.acc.includes('headband')) o += `<path d="M110,150 C120,92 160,62 200,62 C240,62 280,92 290,150" stroke="${acc}" stroke-width="12" fill="none" stroke-linecap="round"/><path d="M118,138 C130,96 164,70 200,70" stroke="${hx(tint(S.accent, 0.45))}" stroke-width="3" fill="none" stroke-linecap="round"/>`;
  if (S.acc.includes('headphones')) o += `<path d="M104,200 C96,90 140,46 200,46 C260,46 304,90 296,200" stroke="#2a2a2e" stroke-width="12" fill="none" stroke-linecap="round"/><rect x="88" y="184" width="30" height="50" rx="12" fill="${acc}" stroke="${accLn}" stroke-width="2.6"/><rect x="282" y="184" width="30" height="50" rx="12" fill="${acc}" stroke="${accLn}" stroke-width="2.6"/>`;
  if (S.acc.includes('bearhood')) { const c = hx(S.top), l = hx(line(S.top)); o += `<circle cx="120" cy="66" r="26" fill="${c}" stroke="${l}" stroke-width="3"/><circle cx="280" cy="66" r="26" fill="${c}" stroke="${l}" stroke-width="3"/><circle cx="120" cy="66" r="13" fill="#fff4d6"/><circle cx="280" cy="66" r="13" fill="#fff4d6"/>`; }
  const hat = S.hat || (S.acc.includes('strawhat') ? 'straw' : S.acc.includes('postcap') ? 'cap' : S.acc.includes('captain') ? 'captain' : S.acc.includes('beret') ? 'beret' : null);
  const hc = S.cast ? S.accent : (S.hatColor ?? 0xd9534f);
  if (hat === 'cap') o += `<path d="M104,140 C100,74 146,40 200,40 C254,40 300,74 296,140 C260,126 140,126 104,140 Z" fill="${hx(hc)}" stroke="${hx(line(hc))}" stroke-width="3" stroke-linejoin="round"/><path d="M110,140 C150,124 250,124 290,140 C300,150 296,160 282,160 C240,148 160,148 118,160 C104,160 100,150 110,140 Z" fill="${hx(shade(hc, 0.2))}" stroke="${hx(line(hc))}" stroke-width="3"/><circle cx="200" cy="44" r="7" fill="${hx(shade(hc, 0.2))}"/><path d="M140,70 Q170,52 200,50" stroke="#fff" stroke-width="5" opacity=".35" fill="none" stroke-linecap="round"/>`;
  if (hat === 'straw') o += `<ellipse cx="200" cy="122" rx="150" ry="30" fill="#e9cf86" stroke="#b8963e" stroke-width="3"/><path d="M118,122 C116,60 150,36 200,36 C250,36 284,60 282,122 Z" fill="#efd894" stroke="#b8963e" stroke-width="3"/><path d="M120,104 C160,94 240,94 280,104 L282,122 C240,112 160,112 118,122 Z" fill="${hx(hc)}" stroke="${hx(line(hc))}" stroke-width="2"/><path d="M80,124 C130,112 270,112 320,124" stroke="#c9a752" stroke-width="2" fill="none" stroke-dasharray="5 7"/>`;
  if (hat === 'beanie') o += `<path d="M102,150 C96,70 146,34 200,34 C254,34 304,70 298,150 Z" fill="${hx(hc)}" stroke="${hx(line(hc))}" stroke-width="3"/><path d="M98,132 C150,118 250,118 302,132 L304,160 C250,146 150,146 96,160 Z" fill="${hx(tint(hc, 0.3))}" stroke="${hx(line(hc))}" stroke-width="3"/><circle cx="200" cy="30" r="20" fill="#fffaf2" stroke="#d6cbbf" stroke-width="3"/>${[130, 160, 190, 220, 250, 280].map((x) => `<path d="M${x},${126 + Math.abs(x - 200) * 0.05} l0,26" stroke="${hx(line(hc, 0.3))}" stroke-width="2" opacity=".5"/>`).join('')}`;
  if (hat === 'captain') o += `<path d="M108,130 C100,64 150,34 200,34 C250,34 300,64 292,130 Z" fill="#fffaf2" stroke="#c9c0b6" stroke-width="3"/><path d="M104,130 L296,130 L300,150 L100,150 Z" fill="#16324f" stroke="#0e2238" stroke-width="3"/><path d="M130,150 C160,172 240,172 270,150 Z" fill="#16324f"/><path d="M200,70 L212,92 L200,112 L188,92 Z" fill="#f2c14e" stroke="#b8902a" stroke-width="2"/>`;
  if (hat === 'beret') o += `<path d="M96,118 C90,62 170,36 236,48 C300,58 316,100 296,126 C240,110 150,110 96,118 Z" fill="${hx(hc)}" stroke="${hx(line(hc))}" stroke-width="3"/><circle cx="214" cy="42" r="6" fill="${hx(hc)}"/>`;
  return o;
}

function markSvg(mark, S) {
  switch (mark) {
    case 'hearts': return heartPath(334, 92, 20, '#ff5d8f') + heartPath(328, 86, 6, '#ffd0e0', 0.9) + heartPath(70, 120, 12, '#ff8fb0') + heartPath(358, 160, 9, '#ffb0c8');
    case 'note': return `<path d="M326,60 L326,104 M326,60 L352,54 L352,96" stroke="#e27a2d" stroke-width="5" fill="none" stroke-linecap="round" stroke-linejoin="round"/><ellipse cx="318" cy="106" rx="10" ry="8" fill="#e27a2d"/><ellipse cx="344" cy="98" rx="10" ry="8" fill="#e27a2d"/>`;
    case 'burst': return `<path d="M318,92 L338,74 M326,112 L352,108 M312,74 L318,50" stroke="#e27a2d" stroke-width="6" stroke-linecap="round"/><path d="M82,92 L62,74 M74,112 L48,108 M88,74 L82,50" stroke="#e27a2d" stroke-width="6" stroke-linecap="round"/>`;
    case 'sweat': return `<path d="M306,138 C296,156 296,170 306,174 C316,170 316,156 306,138 Z" fill="#9fd8ff" stroke="#4f9ad0" stroke-width="2.4"/><path d="M303,160 q2,6 6,7" stroke="#fff" stroke-width="2" fill="none" stroke-linecap="round"/>`;
    case 'zzz': { const z = (x, y, s) => `<path d="M${x},${y} l${s},0 l${-s},${s} l${s},0" stroke="#5a7ab0" stroke-width="${Math.max(3, s / 5)}" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`; return z(316, 92, 22) + z(346, 58, 16) + z(366, 34, 11); }
    case 'tear': return `<path d="M120,236 C112,252 112,264 120,268 C128,264 128,252 120,236 Z" fill="#9fd8ff" stroke="#4f9ad0" stroke-width="2.2"/>` + `<path d="M74,100 C88,80 106,84 110,96 M64,124 C78,112 92,116 96,124" stroke="#7a8fb0" stroke-width="4" fill="none" stroke-linecap="round" opacity=".7"/>`;
    case 'vein': return `<g transform="translate(316 96)" stroke="#e5433d" stroke-width="6" stroke-linecap="round" fill="none"><path d="M-14,-4 Q-4,-4 -4,-14 M4,-14 Q4,-4 14,-4 M14,4 Q4,4 4,14 M-4,14 Q-4,4 -14,4"/></g>`;
    default: return '';
  }
}

// ---- おぼえて おく ------------------------------------------------------------------------
const cache = new Map();     // spec.key|mood → data URL
export function portraitUrl(who, mood = 'smile') {
  const spec = portraitSpec(who);
  const k = `${spec.key}|${mood}`;
  let url = cache.get(k);
  if (!url) {
    url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(renderPortrait(spec, mood))}`;
    cache.set(k, url);
    if (cache.size > 400) cache.delete(cache.keys().next().value);
  }
  return url;
}
// npc-talk.js の state.pics と 同じ 形：{ smile: url, happy: url, … }（ぜんぶの ひょうじょう）。
export function portraitSet(who) {
  try {
    const out = {};
    for (const m of PORTRAIT_MOODS) out[m] = portraitUrl(who, m);
    return out;
  } catch (err) { try { console.warn('[npc-portrait] かけない', err); } catch { /* */ } return null; }
}
