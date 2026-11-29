// VRoid で 作った きせかえの 品（2026-11）。ぼうし・かお・せなか の 3 つの タブ（むねは VRoid に ない）。
// 形は scripts/vrm/items.mjs が VRoid の 書き出しから 切り出して、タブごとに 1 つの GLB に まとめた もの（wear-vroid/<slot>.glb・品は id の node）。
// wardrobe.json の 品は kind "vroid"。itemModel（wardrobe-models.js）が ここを よぶ：
//  ・読んで あれば その 形の コピーを すぐ 返す
//  ・まだなら からの Group を 返して、読めたら 中に 入れる（はじめての ときだけ 少し おくれて 出る）
// お店の カードの 絵は preloadVroid() を まってから 焼く（wardrobe.js）。
import * as THREE from './three.module.js';

const SLOTS = ['hat', 'face', 'back'];
const protos = new Map();     // id → THREE.Object3D
const waiting = new Map();    // id → [Group…]（読めたら 入れる）
let loading = null;

// 品を 足したら VERSION を 上げる（ブラウザの キャッシュ）
export const VERSION = 1;
export function preloadVroid(bust = '') {
  loading ||= Promise.all([import('./vendor/vrm/GLTFLoader.js')]).then(async ([{ GLTFLoader }]) => {
    const loader = new GLTFLoader();
    await Promise.all(SLOTS.map(async (slot) => {
      try {
        const gltf = await loader.loadAsync(`wear-vroid/${slot}.glb?v=${VERSION}${bust}`);
        for (const node of gltf.scene.children) {
          node.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.material.side = THREE.DoubleSide; } });
          node.position.set(0, 0, 0);
          node.userData.slot = slot;
          protos.set(node.name, node);
          for (const g of waiting.get(node.name) || []) g.add(node.clone());
          waiting.delete(node.name);
        }
      } catch { /* その タブの 品が まだ ない */ }
    }));
  }).catch(() => {});
  return loading;
}

export function vroidModel(item) {
  const g = new THREE.Group();
  g.userData.itemId = item?.id;
  const p = protos.get(item?.id);
  if (p) g.add(p.clone());
  else { if (!waiting.has(item?.id)) waiting.set(item?.id, []); waiting.get(item.id).push(g); preloadVroid(); }
  return g;
}

// 読めた 品の 一覧（見た目の たしかめ：dev-wear.html?vroid=1）
export const vroidLoaded = () => [...protos.entries()].map(([id, n]) => ({ id, slot: n.userData.slot, kind: 'vroid', price: 0 }));
