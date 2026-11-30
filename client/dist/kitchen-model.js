// じぶんの へやの キッチン（2026-11：増築すると キッチンが できる）。room-world.js が おくの かべの 左（4 マス）に 立てる。
// れいぞうこ・ながし・コンロ（なべ）・まな板・うえの とだな・つるした フライパン。形は 箱と 円柱だけ（モデルの ファイルは 読まない）。
import * as THREE from './three.module.js';

const mats = new Map();
const M = (c, o = {}) => { const k = c + JSON.stringify(o); if (!mats.has(k)) mats.set(k, new THREE.MeshStandardMaterial({ color: c, roughness: 0.6, ...o })); return mats.get(k); };
const box = (g, w, h, d, m, x, y, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; g.add(o); return o; };
const cyl = (g, rt, rb, h, m, x, y, z, seg = 20) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m); o.position.set(x, y, z); o.castShadow = true; g.add(o); return o; };

// x0＝左はし（マスの はし）、zBack＝おくの かべ、cells＝はば（マスの 数）
export function buildKitchen({ x0, zBack, cells = 4, wallH = 5 }) {
  const g = new THREE.Group(); g.name = 'kitchen';
  const W = cells, D = 0.95, zc = zBack + D / 2, xc = x0 + W / 2;
  const wood = M(0xd9a86a), white = M(0xf4f1ea), steel = M(0xc9ced4, { metalness: 0.7, roughness: 0.25 }), dark = M(0x2b2b30), top = M(0x3f6f5a, { roughness: 0.35 });
  // 下の とだな と 天板
  box(g, W - 1.0, 0.9, D, wood, xc + 0.5, 0.45, zc);
  for (let i = 0; i < 3; i++) { box(g, 0.02, 0.7, 0.02, M(0x8a6a45), x0 + 1.5 + i * 1.0, 0.5, zc + D / 2 + 0.01); box(g, 0.18, 0.04, 0.04, steel, x0 + 1.3 + i * 1.0, 0.72, zc + D / 2 + 0.03); }
  box(g, W - 0.95, 0.08, D + 0.06, top, xc + 0.5, 0.94, zc + 0.03);
  // れいぞうこ（左はし）
  box(g, 0.95, 2.1, D, white, x0 + 0.5, 1.05, zc);
  box(g, 0.02, 1.9, 0.04, M(0xdde2e6), x0 + 0.5, 1.05, zc + D / 2 + 0.01);
  box(g, 0.04, 0.5, 0.05, steel, x0 + 0.85, 1.4, zc + D / 2 + 0.03); box(g, 0.04, 0.3, 0.05, steel, x0 + 0.85, 0.6, zc + D / 2 + 0.03);
  const magnet = box(g, 0.14, 0.14, 0.02, M(0xe27a2d), x0 + 0.35, 1.6, zc + D / 2 + 0.02); void magnet;
  // ながし
  const sx = x0 + 1.6;
  box(g, 0.7, 0.04, 0.55, steel, sx, 0.97, zc + 0.05);
  cyl(g, 0.025, 0.025, 0.4, steel, sx, 1.17, zBack + 0.15, 10);
  const spout = cyl(g, 0.022, 0.022, 0.3, steel, sx, 1.36, zBack + 0.3, 10); spout.rotation.x = Math.PI / 2;
  // コンロと なべ
  const kx = x0 + 2.75;
  box(g, 0.85, 0.05, 0.62, dark, kx, 0.99, zc + 0.03);
  for (const [dx, dz] of [[-0.2, -0.12], [0.2, -0.12], [-0.2, 0.16], [0.2, 0.16]]) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.012, 6, 18), M(0x555b62, { metalness: 0.6 })); r.rotation.x = Math.PI / 2; r.position.set(kx + dx, 1.025, zc + dz); g.add(r); }
  cyl(g, 0.2, 0.18, 0.24, M(0xd9483b, { roughness: 0.35 }), kx - 0.2, 1.15, zc - 0.12);
  cyl(g, 0.21, 0.21, 0.03, M(0xb5302a), kx - 0.2, 1.285, zc - 0.12);
  cyl(g, 0.03, 0.03, 0.05, dark, kx - 0.2, 1.32, zc - 0.12, 10);
  // まな板と トマト
  box(g, 0.45, 0.03, 0.3, M(0xe8c48a), x0 + 3.55, 0.995, zc + 0.08);
  const tom = new THREE.Mesh(new THREE.SphereGeometry(0.08, 14, 10), M(0xd8331f, { roughness: 0.3 })); tom.position.set(x0 + 3.5, 1.07, zc + 0.08); g.add(tom);
  // うえの とだな
  box(g, W - 1.0, 0.7, 0.45, M(0xf0e2c8), xc + 0.5, 2.3, zBack + 0.23);
  for (let i = 0; i < 3; i++) box(g, 0.02, 0.6, 0.02, M(0x8a6a45), x0 + 1.5 + i * 1.0, 2.3, zBack + 0.46);
  // コンロの うえの フード と つるした フライパン
  box(g, 0.9, 0.18, 0.55, steel, kx, 1.85, zBack + 0.3);
  const pan = cyl(g, 0.16, 0.13, 0.04, dark, x0 + 3.55, 1.55, zBack + 0.08, 18); pan.rotation.x = Math.PI / 2;
  box(g, 0.03, 0.26, 0.03, dark, x0 + 3.55, 1.78, zBack + 0.08);
  // ゆかの マット
  const mat = new THREE.Mesh(new THREE.BoxGeometry(W - 0.6, 0.02, 0.8), M(0xe27a2d, { roughness: 0.95 })); mat.position.set(xc + 0.2, 0.01, zBack + D + 0.5); g.add(mat);
  return g;
}
