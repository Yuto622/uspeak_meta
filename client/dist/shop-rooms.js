// お店の 中（2026-11：「どうぶつの森 みたいに、マネキンとか 見て 買えるように。内装 がちで」）。
// 3 つの お店を 同じ 作りで 建てる（venue.js の load から 呼ぶ）：
//   clothes   … ふくや（メインの島の Mimi）：木の ゆか・みどりの こしかべ・大きな ラグ・みどりの 台の 上の 頭の マネキン（ぼうし・めがね）・
//                トルソー（せなか・むね）・ハンガーラック・ミシンの つくえ・しちゃくしつ（あかい カーテン）・かがみ・カウンターの Mimi。
//   boutique  … MAISON U（こうきゅう）：白と 黒の 大理石・こい あいいろの かべに 金の ふち・シャンデリア・ガラスケースの 中の 頭の マネキン・
//                金の 丸い 台の トルソー・ビロードの カーテン。高い 品だけ。
//   furniture … ROYAL HOME（かぐ）：花もようの じゅうたん・木の かべと たな・かぐの 本物（furniture-real.js）を ゆかに ならべて ねふだ。
// 並べる 品は **本物の 品**（wardrobe.json・town.json＋furniture-data.js）を 日がわりで えらぶ（どうぶつの森の「きょうの おすすめ」）。
// 近づくと venue.js が カードを 出し、「かう」は いつもの 英語の 注文（shop-order.js）→ 部屋が きめる。値段も 持ちものも 部屋。
import * as THREE from './three.module.js';
import { loadWardrobe } from './wardrobe-data.js';
import { itemModel } from './wardrobe-models.js';
import { fullFurniture } from './furniture-data.js';
import { furnitureModel } from './furniture-real.js';
import { buildFolkAvatar } from './avatar-folk.js';
import { realFood } from './food-real.js';
import { SUPER_ITEMS } from './super-data.js';
import { showFolkNear } from './avatar-vrm-game.js';

// へやの 大きさ（venue.js の rooms・exit と そろえる）。前の かべが z = FRONT、戸口は x = 0。
export const SHOP_ROOM = {
  x0: -8, x1: 8, z0: -6.5, front: 6.2, top: 5.2,
  door: { x: 0, z: 6.2, w: 3 },
  entrance: { x: 0, z: 5.3, ry: Math.PI },
};

const THEMES = {
  clothes: {
    floor: ['#a8743f', '#94632f', '#b98450'], wainscot: 0x4f8a5e, trim: 0xf4e6c4, wall: ['#f3e7c9', '#e8d6ae'], wallDot: '#d9b66b',
    rug: ['#e8a85a', '#f6dca4', '#c9643c'], table: 0x3f8a5c, tableTop: 0x5aa572, stand: 0x2d2a2a, metal: 0x9a8a78, clerk: 'f-clothes', clerkName: 'Mimi',
  },
  boutique: {
    floor: ['#f3f0ea', '#24242c', null], wainscot: 0x1f2b4a, trim: 0xd6b25e, wall: ['#2a3a62', '#24345a'], wallDot: '#d6b25e',
    rug: ['#7a1f2e', '#d6b25e', '#4a1420'], table: 0x1d1d24, tableTop: 0xf3f0ea, stand: 0x101016, metal: 0xd6b25e, clerk: 'f-boutique', clerkName: 'Madame Rose',
  },
  super: {
    floor: ['#f4f2ec', '#dcd8cc', null], wainscot: 0x3fa66b, trim: 0xffffff, wall: ['#f7f6ef', '#eef3ea'], wallDot: '#bfe2c8',
    rug: ['#3fa66b', '#f7f6ef', '#2f8a56'], table: 0xd9a86a, tableTop: 0xf4efe2, stand: 0x8a6a45, metal: 0xb8bcc2, clerk: 'f-tom', clerkName: 'Tom',
  },
  furniture: {
    floor: ['#a94a3a', '#c9654e', '#f0c27a'], wainscot: 0x8a5a34, trim: 0xd9a86a, wall: ['#c98b55', '#b97a46'], wallDot: '#8a5a34',
    rug: ['#3f6f8f', '#f3e7c9', '#2b4e66'], table: 0xb98450, tableTop: 0xd9a86a, stand: 0x6a4a2a, metal: 0x8f8f96, clerk: 'f-furniture', clerkName: 'Mr. Royal',
  },
};

// ---- 絵（canvas）----
function tex(w, h, draw, rep = [1, 1]) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); t.anisotropy = 4;
  return t;
}
const rnd = (seed) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

function floorTex(theme) {
  const [a, b, c] = THEMES[theme].floor;
  if (theme === 'boutique') return tex(256, 256, (g, w, h) => { // 白と 黒の 大理石の 市松
    for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) { g.fillStyle = (x + y) % 2 ? b : a; g.fillRect(x * 128, y * 128, 128, 128); }
    const r = rnd(7); g.globalAlpha = 0.18; g.strokeStyle = '#9a9aa6';
    for (let i = 0; i < 14; i++) { g.beginPath(); let px = r() * w, py = r() * h; g.moveTo(px, py); for (let k = 0; k < 4; k++) { px += (r() - 0.5) * 60; py += r() * 40; g.lineTo(px, py); } g.stroke(); }
  }, [8, 6.5]);
  if (theme === 'super') return tex(256, 256, (g, w, h) => { // しろい タイル
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { g.fillStyle = (x + y) % 2 ? b : a; g.fillRect(x * 64, y * 64, 64, 64); }
    g.strokeStyle = '#c9c5b8'; g.lineWidth = 2; for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(i * 64, 0); g.lineTo(i * 64, h); g.moveTo(0, i * 64); g.lineTo(w, i * 64); g.stroke(); }
  }, [8, 6.5]);
  if (theme === 'furniture') return tex(256, 256, (g, w, h) => { // 花もようの じゅうたん（どうぶつの森の かぐやの ゆか）
    g.fillStyle = a; g.fillRect(0, 0, w, h);
    const r = rnd(11);
    for (let i = 0; i < 9; i++) {
      const x = (i % 3) * 86 + 40 + (Math.floor(i / 3) % 2) * 20, y = Math.floor(i / 3) * 86 + 40;
      g.fillStyle = b; for (let p = 0; p < 6; p++) { const an = p / 6 * Math.PI * 2; g.beginPath(); g.ellipse(x + Math.cos(an) * 12, y + Math.sin(an) * 12, 10, 6, an, 0, Math.PI * 2); g.fill(); }
      g.fillStyle = c; g.beginPath(); g.arc(x, y, 6, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#6f2a20'; g.globalAlpha = 0.5; g.beginPath(); g.arc(x + 30 * r(), y + 30 * r(), 14, 0.2, 2.4); g.stroke(); g.globalAlpha = 1;
    }
  }, [5, 4]);
  return tex(256, 256, (g, w, h) => { // 木の いた
    const r = rnd(3);
    for (let i = 0; i < 8; i++) {
      g.fillStyle = [a, b, c][i % 3]; g.fillRect(0, i * 32, w, 32);
      g.fillStyle = '#00000022'; g.fillRect(0, i * 32 + 31, w, 1);
      const cut = Math.floor(r() * w); g.fillRect(cut, i * 32, 2, 32);
      g.strokeStyle = '#00000014'; for (let k = 0; k < 3; k++) { g.beginPath(); g.moveTo(0, i * 32 + 6 + k * 9); g.bezierCurveTo(w * 0.3, i * 32 + 4 + k * 9 + r() * 6, w * 0.6, i * 32 + 8 + k * 9, w, i * 32 + 6 + k * 9); g.stroke(); }
    }
  }, [5, 4]);
}
function wallTex(theme) {
  const t = THEMES[theme];
  return tex(128, 128, (g, w, h) => {
    g.fillStyle = t.wall[0]; g.fillRect(0, 0, w, h);
    g.fillStyle = t.wall[1]; for (let x = 0; x < w; x += 32) g.fillRect(x, 0, 14, h);
    g.fillStyle = t.wallDot; for (let y = 16; y < h; y += 32) for (let x = 23; x < w; x += 32) { g.beginPath(); g.arc(x, y, 3, 0, Math.PI * 2); g.fill(); }
  }, [8, 2]);
}
function rugTex(theme) {
  const [a, b, c] = THEMES[theme].rug;
  return tex(256, 160, (g, w, h) => {
    g.fillStyle = a; g.fillRect(0, 0, w, h);
    g.fillStyle = b; g.fillRect(10, 10, w - 20, h - 20);
    g.fillStyle = a; g.fillRect(18, 18, w - 36, h - 36);
    g.fillStyle = c;
    for (let x = 40; x < w - 30; x += 44) for (let y = 40; y < h - 30; y += 40) { g.beginPath(); g.moveTo(x, y - 14); g.lineTo(x + 14, y); g.lineTo(x, y + 14); g.lineTo(x - 14, y); g.closePath(); g.fill(); }
    g.fillStyle = b; for (let x = 40; x < w - 30; x += 44) for (let y = 40; y < h - 30; y += 40) { g.beginPath(); g.arc(x, y, 4, 0, Math.PI * 2); g.fill(); }
  });
}
function tagSprite(text, sub) {
  const t = tex(256, 96, (g, w, h) => {
    g.fillStyle = '#fffdf6'; g.beginPath(); g.roundRect(4, 4, w - 8, h - 8, 18); g.fill();
    g.strokeStyle = '#e27a2d'; g.lineWidth = 4; g.stroke();
    g.fillStyle = '#1b3a2f'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '700 26px sans-serif'; g.fillText(text, w / 2, 34, w - 24);
    g.fillStyle = '#c0601c'; g.font = '800 28px sans-serif'; g.fillText(sub, w / 2, 68, w - 24);
  });
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false }));
  s.scale.set(1.15, 0.43, 1);
  return s;
}

// その 日の おすすめ（日が かわると かわる）
function daily(list, n, salt) {
  const day = Math.floor(Date.now() / 86400000);
  const r = rnd(day * 131 + salt);
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a.slice(0, n);
}

// 品を 台の 上に のせる（どの 品も 大きさが ちがう ので 箱で はかって あわせる）
const box3 = new THREE.Box3(), size = new THREE.Vector3(), mid = new THREE.Vector3();
function fit(model, want) {
  box3.setFromObject(model); box3.getSize(size);
  const k = want / Math.max(0.001, Math.max(size.x, size.y, size.z));
  model.scale.multiplyScalar(k);
  box3.setFromObject(model); box3.getCenter(mid);
  return { minY: box3.min.y, maxY: box3.max.y, cx: mid.x, cz: mid.z };
}

export async function buildShopRoom(theme = 'clothes') {
  const T = THEMES[theme];
  const R = SHOP_ROOM;
  const group = new THREE.Group();
  const obstacles = [];
  const displays = [];
  const mats = new Map();
  const mat = (c, o = {}) => { const k = c + JSON.stringify(o); if (!mats.has(k)) mats.set(k, new THREE.MeshStandardMaterial({ color: c, roughness: 0.75, ...o })); return mats.get(k); };
  const add = (geo, m, x, y, z, parent = group) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = false; o.receiveShadow = false; parent.add(o); return o; };
  const box = (w, h, d, m, x, y, z, parent) => add(new THREE.BoxGeometry(w, h, d), m, x, y, z, parent);
  const cyl = (rt, rb, h, m, x, y, z, seg = 18, parent) => add(new THREE.CylinderGeometry(rt, rb, h, seg), m, x, y, z, parent);
  const block = (x, z, w, d) => obstacles.push({ x, z, w, d });   // w・d は はんぶんの 大きさ
  const W = R.x1 - R.x0, D = R.front - R.z0, cx = (R.x0 + R.x1) / 2, cz = (R.z0 + R.front) / 2;

  // ゆか・かべ・てんじょう
  const floor = add(new THREE.PlaneGeometry(W, D), new THREE.MeshStandardMaterial({ map: floorTex(theme), roughness: theme === 'boutique' ? 0.35 : 0.85, metalness: theme === 'boutique' ? 0.1 : 0 }), cx, 0, cz);
  floor.rotation.x = -Math.PI / 2;
  const wallM = new THREE.MeshStandardMaterial({ map: wallTex(theme), roughness: 0.9 });
  const lowH = 1.15;
  const walls = [
    { w: W, x: cx, z: R.z0, ry: 0 },
    { w: D, x: R.x0, z: cz, ry: Math.PI / 2 },
    { w: D, x: R.x1, z: cz, ry: -Math.PI / 2 },
  ];
  for (const s of walls) {
    const up = add(new THREE.PlaneGeometry(s.w, R.top - lowH), wallM, s.x, lowH + (R.top - lowH) / 2, s.z); up.rotation.y = s.ry;
    const low = add(new THREE.PlaneGeometry(s.w, lowH), mat(T.wainscot), s.x, lowH / 2, s.z); low.rotation.y = s.ry;
    const tr = box(s.ry ? 0.08 : s.w, 0.1, s.ry ? s.w : 0.08, mat(T.trim), s.x + (s.ry ? Math.sign(-s.x) * 0.04 : 0), lowH, s.z + (s.ry ? 0 : 0.04));
    tr.userData.trim = true;
  }
  // 前の かべ（戸口を あけて 左右）
  for (const side of [-1, 1]) {
    const w = (W - R.door.w) / 2, x = side * (R.door.w / 2 + w / 2);
    const up = add(new THREE.PlaneGeometry(w, R.top - lowH), wallM, x, lowH + (R.top - lowH) / 2, R.front); up.rotation.y = Math.PI;
    const low = add(new THREE.PlaneGeometry(w, lowH), mat(T.wainscot), x, lowH / 2, R.front); low.rotation.y = Math.PI;
  }
  for (const side of [-1, 1]) block(side * (R.door.w / 2 + (W - R.door.w) / 4), R.front + 0.15, (W - R.door.w) / 4, 0.3);   // 前の かべ（戸口の ほかは とおれない）
  const lintel = add(new THREE.PlaneGeometry(R.door.w, R.top - 2.6), wallM, 0, 2.6 + (R.top - 2.6) / 2, R.front); lintel.rotation.y = Math.PI;
  box(R.door.w + 0.3, 0.16, 0.16, mat(T.trim), 0, 2.6, R.front - 0.05);
  const ceil = add(new THREE.PlaneGeometry(W, D), mat(theme === 'boutique' ? 0x1a2238 : 0xf6ecd6), cx, R.top, cz); ceil.rotation.x = Math.PI / 2;
  // 天井の あかり
  const lampM = mat(0xfff1c4, { emissive: 0xffe2a0, emissiveIntensity: 0.9 });
  for (const [x, z] of [[-4, -2.5], [4, -2.5], [-4, 2.2], [4, 2.2]]) {
    if (theme === 'boutique') {
      cyl(0.03, 0.03, 1.1, mat(T.metal, { metalness: 0.8, roughness: 0.3 }), x, R.top - 0.55, z, 6);
      const ring = add(new THREE.TorusGeometry(0.5, 0.04, 8, 28), mat(T.metal, { metalness: 0.8, roughness: 0.3 }), x, R.top - 1.1, z); ring.rotation.x = Math.PI / 2;
      for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; add(new THREE.SphereGeometry(0.07, 10, 8), lampM, x + Math.cos(a) * 0.5, R.top - 1.0, z + Math.sin(a) * 0.5); }
    } else {
      cyl(0.02, 0.02, 0.7, mat(0x3a3a3a), x, R.top - 0.35, z, 6);
      const shade = add(new THREE.ConeGeometry(0.42, 0.34, 20, 1, true), mat(theme === 'furniture' ? 0xc9643c : 0x4f8a5e, { side: THREE.DoubleSide }), x, R.top - 0.75, z);
      shade.userData.shade = true;
      add(new THREE.SphereGeometry(0.13, 12, 10), lampM, x, R.top - 0.86, z);
    }
  }
  const warm = new THREE.PointLight(0xffd8a0, theme === 'boutique' ? 14 : 10, 16, 1.6); warm.position.set(0, R.top - 0.8, -1); group.add(warm);

  // ラグ（まんなか）
  const rug = add(new THREE.PlaneGeometry(9, 5.2), new THREE.MeshStandardMaterial({ map: rugTex(theme), roughness: 1 }), 0, 0.012, -1.1);
  rug.rotation.x = -Math.PI / 2;

  // カウンターと 店員さん（おく 右）
  const counterX = theme === 'furniture' ? 0 : 5.2, counterZ = -5.1;
  box(3.2, 1.0, 0.9, mat(T.table), counterX, 0.5, counterZ);
  box(3.4, 0.08, 1.05, mat(T.tableTop, theme === 'boutique' ? { metalness: 0.2, roughness: 0.25 } : {}), counterX, 1.04, counterZ);
  box(0.4, 0.28, 0.3, mat(0x2b2b30), counterX + 1.0, 1.22, counterZ);   // レジ
  block(counterX, counterZ, 1.75, 0.6);
  const clerk = { x: counterX - 0.6, z: counterZ - 0.85, key: T.clerk, name: T.clerkName, obj: null };
  try {
    const body = buildFolkAvatar(T.clerk);
    if (body) { body.position.set(clerk.x, 0, clerk.z); body.rotation.y = 0; group.add(body); clerk.obj = body; showFolkNear(body).catch(() => {}); }
  } catch { /* 店員さんが いなくても お店は ひらく */ }
  block(clerk.x, clerk.z, 0.4, 0.4);

  // ---- 品を ならべる ----
  const tags = [];
  const tagAt = (label, price, x, y, z) => { const s = tagSprite(label, `◈ ${price}`); s.position.set(x, y, z); group.add(s); tags.push(s); return s; };

  if (theme === 'super') {
    // スーパー：まえに やさいの 木箱、まんなかに たな、おくに れいぞうこ。品は 本物の 3D（food-real.js）を いくつか ならべる。
    const items = SUPER_ITEMS;
    const pile = (id, x, y, z, n, size, spread) => {
      for (let k = 0; k < n; k++) {
        const m = realFood(id); if (!m) return;
        m.scale.setScalar(size); m.position.set(x + ((k % 3) - 1) * spread, y + Math.floor(k / 3) * size * 0.35, z + (Math.floor(k / 3) % 2 ? 0.12 : -0.08));
        m.rotation.y = k * 1.3; group.add(m);
      }
    };
    const crate = (x, z) => { box(1.5, 0.7, 1.0, mat(0xb98450), x, 0.35, z); box(1.6, 0.06, 1.1, mat(0x8a6a45), x, 0.71, z); block(x, z, 0.85, 0.6); };
    const shelf = (x, z, w = 3.2) => {
      for (const sx of [-w / 2, w / 2]) box(0.08, 2.0, 0.7, mat(0xdcdfe3), x + sx, 1.0, z);
      for (const y of [0.25, 0.95, 1.65]) box(w, 0.06, 0.7, mat(0xe8eaed), x, y, z);
      box(w, 2.0, 0.04, mat(0xf4f4f2), x, 1.0, z - 0.33);
      block(x, z, w / 2 + 0.05, 0.42);
    };
    const fridge = (x, z, w = 3.4) => {
      box(w, 2.2, 0.9, mat(0xeef3f6), x, 1.1, z);
      for (const y of [0.55, 1.15, 1.75]) box(w - 0.2, 0.05, 0.75, mat(0xd6dde3), x, y, z + 0.05);
      const glass = box(w - 0.1, 2.0, 0.04, new THREE.MeshPhysicalMaterial({ color: 0xcfe8ff, transparent: true, opacity: 0.18, roughness: 0.05, depthWrite: false }), x, 1.1, z + 0.46); glass.renderOrder = 2;
      box(w, 0.25, 0.92, mat(0x3fa66b), x, 2.3, z);
      block(x, z, w / 2, 0.55);
    };
    const spot = { egg: [-5.6, 'fridge'], milk: [-4.4, 'fridge'], cheese: [-3.2, 'fridge'], bread: [-1.6, 'shelf'], flour: [-0.4, 'shelf'], rice: [0.8, 'shelf'], tomato: [-3.2, 'crate'], lettuce: [-1.2, 'crate'], carrot: [1.2, 'crate'], potato: [3.2, 'crate'] };
    fridge(-4.4, -5.6); shelf(-0.4, -2.6, 3.8);
    for (const x of [-3.2, -1.2, 1.2, 3.2]) crate(x, 1.8);
    for (const it of items) {
      const [x, where] = spot[it.id] || [0, 'shelf'];
      let y, z, size, n, tz;
      if (where === 'fridge') { y = 1.2; z = -5.45; size = 0.42; n = 3; tz = -4.55; }
      else if (where === 'shelf') { y = 1.0; z = -2.55; size = 0.5; n = 3; tz = -1.7; }
      else { y = 0.74; z = 1.8; size = 0.38; n = 6; tz = 2.7; }
      pile(it.id, x, y, z, n, size, where === 'crate' ? 0.4 : 0.32);
      tagAt(it.ja, it.price, x, where === 'crate' ? 1.55 : where === 'fridge' ? 2.0 : 2.25, where === 'crate' ? z + 0.55 : z + 0.5).scale.set(0.78, 0.29, 1);
      displays.push({ x, z: tz, kind: 'food', stall: 'super', id: it.id, ja: it.ja, en: it.en, price: it.price, icon: it.icon });
    }
    // かいものかごの つみかさね（いりぐちの よこ）
    for (let k = 0; k < 4; k++) { box(0.6, 0.3, 0.42, mat(0x3fa66b), -3.4, 0.15 + k * 0.26, R.front - 1.0); }
    block(-3.4, R.front - 1.0, 0.35, 0.3);
  } else if (theme === 'furniture') {
    // 本物の かぐ 12 こ（日がわり・たなごとに 1 つずつ から）
    let all = [];
    try { const raw = await (await fetch('./town.json')).json(); all = fullFurniture(raw.furniture || []).filter((f) => f.price > 0 && (f.w || 1) <= 2 && (f.d || 1) <= 2); } catch { all = []; }
    const cats = [...new Set(all.map((f) => f.cat))];
    const picks = [];
    for (const c of daily(cats, cats.length, 5)) { const one = daily(all.filter((f) => f.cat === c), 1, c.length)[0]; if (one) picks.push(one); }
    for (const f of daily(all, 40, 9)) { if (picks.length >= 12) break; if (!picks.includes(f)) picks.push(f); }
    const spots = [];
    for (const z of [-3.6, -0.9, 1.9]) for (const x of [-6, -3.4, 3.4, 6]) spots.push([x, z]);
    picks.slice(0, spots.length).forEach((f, i) => {
      const [x, z] = spots[i];
      box(2.2, 0.08, 2.2, mat(T.tableTop), x, 0.04, z);   // ひくい 台
      let m = null; try { m = furnitureModel(f); } catch { m = null; }
      if (m) { m.position.set(x, 0.08, z); m.rotation.y = x < 0 ? Math.PI / 6 : -Math.PI / 6; group.add(m); }
      tagAt(f.ja, f.price, x, Math.max(1.4, (f.h || 1) + 0.6), z + 0.9);
      block(x, z, 1.1, 1.1);
      displays.push({ x, z, kind: 'prop', id: f.id, ja: f.ja, en: f.word || f.id, price: f.price, icon: '🛋' });
    });
    // かべの たな（かざり）
    for (const x of [-5.5, -2, 2, 5.5]) {
      box(2.6, 0.08, 0.5, mat(T.tableTop), x, 1.7, R.z0 + 0.3); box(2.6, 0.08, 0.5, mat(T.tableTop), x, 2.5, R.z0 + 0.3);
      const r = rnd(Math.round(x * 10) + 99);
      for (let k = 0; k < 5; k++) box(0.25 + r() * 0.2, 0.3 + r() * 0.3, 0.3, mat([0xe27a2d, 0x3f6f8f, 0xf3e7c9, 0x5aa572, 0xc9643c][k]), x - 1 + k * 0.5, 1.9 + (k % 2) * 0.8, R.z0 + 0.3);
    }
  } else {
    let table = null;
    try { table = await loadWardrobe(); } catch { table = null; }
    // 顔に かく もの（ほっぺ・そばかす・なみだ など）は マネキンでは 見えない ので かざらない（お店の 画面では 買える）。
    const FACE_SHOW = /^(round|mask|shades|monocle|hearts|goggles|stars|cinema|patch|snorkel|vr|visor|stache|beard)$/;
    const items = (table?.items || []).filter((i) => i.kind && i.kind !== 'vroid' && i.slot !== 'avatar' && (i.slot !== 'face' || FACE_SHOW.test(i.kind)));
    const forShop = theme === 'boutique' ? items.filter((i) => i.price >= 110) : items.filter((i) => i.price < 110);
    // 色ちがいは 1 つ（同じ 形が ならばない）
    const oneEach = []; const seenKind = new Set();
    for (const it of daily(forShop, forShop.length, theme === 'boutique' ? 21 : 13)) { if (seenKind.has(it.kind)) continue; seenKind.add(it.kind); oneEach.push(it); }
    const heads = oneEach.filter((i) => i.slot === 'hat' || i.slot === 'face').slice(0, 8);
    const bodies = oneEach.filter((i) => i.slot === 'back' || i.slot === 'chest').slice(0, 4);

    // みどりの 台（ブティックは ガラスケース）2 つ × 頭の マネキン 4 つ
    const tables = [[-2.4, -1.6], [2.4, -1.6]];
    tables.forEach(([tx, tz], ti) => {
      if (theme === 'boutique') {
        box(3.4, 0.8, 1.2, mat(T.table, { roughness: 0.4 }), tx, 0.4, tz);
        box(3.5, 0.06, 1.3, mat(T.metal, { metalness: 0.8, roughness: 0.3 }), tx, 0.83, tz);
        const glass = box(3.4, 1.1, 1.2, new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.16, roughness: 0.05, metalness: 0, depthWrite: false }), tx, 1.41, tz);
        glass.renderOrder = 2;
      } else {
        box(3.4, 0.62, 1.2, mat(T.table), tx, 0.31, tz);
        box(3.5, 0.1, 1.3, mat(T.tableTop), tx, 0.67, tz);
        for (const lx of [-1.55, 1.55]) box(0.12, 0.62, 1.1, mat(0x2f6a46), tx + lx, 0.31, tz);
      }
      block(tx, tz, 1.8, 0.75);
      const topY = theme === 'boutique' ? 0.86 : 0.72;
      for (let k = 0; k < 4; k++) {
        const it = heads[ti * 4 + k]; if (!it) continue;
        const x = tx - 1.2 + k * 0.8, z = tz;
        cyl(0.2, 0.22, 0.05, mat(T.stand), x, topY + 0.025, z);
        cyl(0.03, 0.03, 0.36, mat(T.stand), x, topY + 0.23, z, 8);
        const head = add(new THREE.SphereGeometry(0.29, 20, 16), mat(T.stand, { roughness: 0.5 }), x, topY + 0.68, z);
        head.scale.set(0.9, 1.05, 0.95);
        let m = null; try { m = itemModel(it); } catch { m = null; }
        if (m) {
          group.add(m);
          if (it.slot === 'hat') { const f = fit(m, 0.7); m.position.set(x - f.cx, topY + 0.86 - f.minY, z - f.cz); }
          else { const f = fit(m, 0.6); m.position.set(x - f.cx, topY + 0.72 - (f.minY + f.maxY) / 2, z + 0.3 - f.cz); }
        }
        tagAt(it.ja, it.price, x, topY + 1.45, z + 0.45).scale.set(0.8, 0.3, 1);
        displays.push({ x, z: tz + 0.9, kind: 'wear', id: it.id, ja: it.ja, en: it.en, price: it.price, slot: it.slot, icon: it.slot === 'hat' ? '🎩' : '👓' });
      }
    });

    // トルソー（せなか・むね）：左の かべぞい（ブティックは 金の 丸い 台）
    bodies.forEach((it, i) => {
      const x = -6.4, z = -3 + i * 1.9;
      if (theme === 'boutique') { cyl(0.55, 0.6, 0.14, mat(T.metal, { metalness: 0.8, roughness: 0.3 }), x, 0.07, z, 28); }
      else cyl(0.22, 0.26, 0.06, mat(T.stand), x, 0.03, z);
      cyl(0.03, 0.03, 0.9, mat(T.metal, { metalness: 0.6, roughness: 0.4 }), x, 0.5, z, 8);
      const torso = add(new THREE.CapsuleGeometry(0.26, 0.42, 6, 14), mat(theme === 'boutique' ? 0xf2ede4 : 0xe9dcc2, { roughness: 0.6 }), x, 1.3, z);
      torso.scale.set(1, 1, 0.7);
      add(new THREE.SphereGeometry(0.07, 10, 8), mat(T.metal), x, 1.78, z);
      let m = null; try { m = itemModel(it); } catch { m = null; }
      if (m) {
        group.add(m);
        const f = fit(m, it.slot === 'chest' ? 0.42 : 0.85);
        m.position.set(x - f.cx, 1.32 - (f.minY + f.maxY) / 2, z + 0.32 - f.cz);   // むねの 前（カメラの ほう）
      }
      tagAt(it.ja, it.price, x, 2.15, z + 0.3).scale.set(0.9, 0.34, 1);
      block(x, z, 0.45, 0.45);
      displays.push({ x: x + 1.1, z, kind: 'wear', id: it.id, ja: it.ja, en: it.en, price: it.price, slot: it.slot, icon: it.slot === 'back' ? '🎒' : '🏅' });
    });

    // ハンガーラック（右の かべぞい・かざり）
    for (const [rx, rz] of [[6.2, 0.6], [6.2, 3.2]]) {
      const metal = mat(T.metal, { metalness: 0.7, roughness: 0.35 });
      for (const dz of [-1, 1]) cyl(0.03, 0.03, 1.6, metal, rx, 0.8, rz + dz, 8);
      const bar = cyl(0.025, 0.025, 2.1, metal, rx, 1.6, rz, 8); bar.rotation.x = Math.PI / 2;
      const r = rnd(Math.round(rz * 7) + (theme === 'boutique' ? 5 : 1));
      const colors = theme === 'boutique' ? [0x1d1d24, 0x7a1f2e, 0xf2ede4, 0x2a3a62, 0xd6b25e] : [0xe27a2d, 0x3f6f8f, 0xf3e7c9, 0x5aa572, 0xc9643c, 0xee7fa6];
      for (let k = 0; k < 7; k++) {
        const zz = rz - 0.85 + k * 0.28;
        const shirt = box(0.06, 0.8, 0.5, mat(colors[Math.floor(r() * colors.length)]), rx, 1.15, zz);
        shirt.rotation.y = Math.PI / 2 + (r() - 0.5) * 0.15;
        const hook = add(new THREE.TorusGeometry(0.05, 0.01, 6, 10, Math.PI), metal, rx, 1.6, zz); hook.rotation.y = Math.PI / 2;
      }
      block(rx, rz, 0.35, 1.15);
    }
  }

  // ---- かざり（お店ごと）----
  if (theme === 'clothes') {
    // ミシンの つくえ（おく 左）
    box(2.4, 0.08, 1.0, mat(0xb98450), -5.4, 0.8, -5.5);
    for (const [lx, lz] of [[-1.1, -0.4], [1.1, -0.4], [-1.1, 0.4], [1.1, 0.4]]) box(0.08, 0.8, 0.08, mat(0x7a5230), -5.4 + lx, 0.4, -5.5 + lz);
    box(0.6, 0.32, 0.26, mat(0xf3efe6), -5.6, 1.0, -5.5); box(0.12, 0.22, 0.2, mat(0xf3efe6), -5.85, 1.22, -5.5); box(0.4, 0.1, 0.18, mat(0xf3efe6), -5.6, 1.32, -5.5);
    add(new THREE.CylinderGeometry(0.06, 0.06, 0.2, 10), mat(0xc9643c), -5.0, 0.95, -5.4);
    block(-5.4, -5.5, 1.3, 0.6);
    // しちゃくしつ（右の かべ・あかい カーテン）
    const curtain = box(0.08, 2.4, 1.6, mat(0xc9302c, { roughness: 0.9 }), 7.7, 1.25, -2.6);
    for (let k = 0; k < 6; k++) box(0.1, 2.4, 0.04, mat(0xa52622), 7.66, 1.25, -3.3 + k * 0.28);
    cyl(0.025, 0.025, 1.8, mat(T.metal), 7.7, 2.5, -2.6, 8).rotation.x = Math.PI / 2;
    void curtain;
    // かがみ（右の かべ）
    box(0.06, 1.6, 0.8, mat(0xd6b25e), 7.95, 1.2, 0.9); box(0.03, 1.45, 0.66, mat(0xcfe6f2, { metalness: 0.6, roughness: 0.08 }), 7.9, 1.2, 0.9);
  }
  if (theme === 'boutique') {
    for (const x of [-6, 6]) { box(1.6, 3.6, 0.12, mat(0x7a1f2e, { roughness: 0.95 }), x, 1.9, R.z0 + 0.12); box(1.8, 0.12, 0.2, mat(T.metal, { metalness: 0.8, roughness: 0.3 }), x, 3.75, R.z0 + 0.15); }
    box(2.6, 1.4, 0.06, mat(0xd6b25e, { metalness: 0.8, roughness: 0.25 }), 0, 3.1, R.z0 + 0.05);
    box(2.4, 1.2, 0.04, mat(0x1a2238), 0, 3.1, R.z0 + 0.09);
  }
  // うえき（戸口の よこ）
  for (const x of [-2.3, 2.3]) {
    cyl(0.26, 0.2, 0.5, mat(theme === 'boutique' ? 0x1d1d24 : 0xc9643c), x, 0.25, R.front - 0.5, 16);
    add(new THREE.SphereGeometry(0.42, 14, 12), mat(0x4f8a5e), x, 0.85, R.front - 0.5).scale.set(1, 1.3, 1);
    block(x, R.front - 0.5, 0.32, 0.32);
  }

  let t0 = 0;
  function update(t) {
    t0 = t;
    if (clerk.obj) clerk.obj.position.y = Math.abs(Math.sin(t * 1.6)) * 0.02;
  }
  function setNight() { /* お店の 中は いつも おなじ あかるさ */ }
  void t0;
  return { group, obstacles, displays, clerk, entrance: { ...R.entrance }, door: { ...R.door }, update, setNight, tags };
}
