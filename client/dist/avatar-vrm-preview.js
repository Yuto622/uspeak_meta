// すがた えらびの 3D：島の なかま 56 人は VRoid で 作った そのままの 体（2026-11）。
// 読むのは 軽い VRM（faces/vrm-lite/<id>.vrm・1 人 約 3MB・表情なし。作りかたは scripts/vrm/lite.mjs）。
// えらんだ ときに はじめて 読む（えらぶ 画面を ひらいただけでは 読まない）。最近の 3 人だけ 覚えて、ほかは すてる（タブレットの メモリ）。
// 小物（ぼうし・めがね…）は 顔の 絵と 同じ resident-accessories.js。ローダーと three-vrm は vendor/vrm/（three r160 に 合わせて ある）。
import * as THREE from './three.module.js';
import { addAccessories } from './resident-accessories.js';

const cache = new Map();   // id → Promise<THREE.Group>
let libs = null;

export function vrmLoader() { return load(); }
/* 軽くした VRM は matcap と rim の マスクの 絵を 抜いて ある。絵が ない まま 白い matcap が 足されると、昼の 光で 体ぜんぶが 白く 光る。 */
export function calmToon(root) {
  root.traverse((o) => { if (!o.isMesh) return; for (const m of [].concat(o.material || [])) {
    if (m.matcapFactor && !m.matcapTexture) m.matcapFactor.setRGB(0, 0, 0);
    if (m.parametricRimColorFactor && !m.rimMultiplyTexture) m.parametricRimColorFactor.setRGB(0, 0, 0);
  } });
}

function load() {
  libs ||= Promise.all([import('./vendor/vrm/GLTFLoader.js'), import('./vendor/vrm/three-vrm.module.min.js')])
    .then(([{ GLTFLoader }, { VRMLoaderPlugin, VRMUtils }]) => {
      const loader = new GLTFLoader();
      loader.register((p) => new VRMLoaderPlugin(p));
      return { loader, VRMUtils };
    });
  return libs;
}

// key＝住民の id か spot の id（'f-' なし）。height：すがた えらびの 台に のせる 高さ（ほかの すがたと そろえる）。
export function folkVrm(key, height = 2.7) {
  if (!cache.has(key)) {
    cache.set(key, load().then(async ({ loader, VRMUtils }) => {
      const gltf = await loader.loadAsync(`faces/vrm-lite/${encodeURIComponent(key)}.vrm`);
      const vrm = gltf.userData.vrm;
      VRMUtils.removeUnnecessaryVertices?.(gltf.scene);
      VRMUtils.rotateVRM0(vrm);
      vrm.scene.traverse((o) => { o.frustumCulled = false; }); calmToon(vrm.scene);
      // T の ポーズ から うでを おろす（顔の 絵と 同じ）
      for (const [bone, z] of [['leftUpperArm', -1.2], ['rightUpperArm', 1.2]]) {
        const b = vrm.humanoid.getNormalizedBoneNode(bone);
        if (b) b.rotation.z = z;
      }
      vrm.update(0);
      try { addAccessories(THREE, vrm, key); } catch { /* 小物が なくても 体は 出す */ }
      const box = new THREE.Box3().setFromObject(vrm.scene);
      const wrap = new THREE.Group();
      wrap.add(vrm.scene);
      const s = height / Math.max(0.01, box.max.y - box.min.y);
      wrap.scale.setScalar(s);
      vrm.scene.position.y = -box.min.y;
      vrm.scene.rotation.y = Math.atan2(3, 5.7);   // すがた えらびの カメラ（3, 2.4, 5.7）の ほうを 向く
      wrap.userData.vrm = vrm;
      return wrap;
    }));
    // 古い ものを すてる
    while (cache.size > 3) {
      const [old, p] = cache.entries().next().value;
      cache.delete(old);
      p.then((w) => w.traverse((o) => { o.geometry?.dispose?.(); for (const m of [].concat(o.material || [])) { for (const v of Object.values(m)) if (v?.isTexture) v.dispose(); m.dispose?.(); } })).catch(() => {});
    }
  }
  return cache.get(key);
}
