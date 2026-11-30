// 動かない 部品を まとめて 描く（2026-11：見た目は かえずに 軽く）。
// ある Group（や シーン）の すぐ 下の Mesh で、同じ 形（geometry）・同じ 材質（material）・同じ 影の 設定の ものを
// 1 つの InstancedMesh に する。位置・向き・大きさは そのまま（行列を うつす）＝見た目は 1 ピクセルも かわらない。
// テーマパークは 1 つの 箱の 形に 約 300 こ、U-Speak島は 約 900 この 部品が 1 つずつ 描かれて いた。
// ・skip に 入れた もの（うごかす 部品：U-Speak島の なみの あわ・テーマパークの ふんすい など）は さわらない。
// ・念の ため しばらく 見て、うごいた・消えた 部品は まとめない（watch 秒）。
import * as THREE from './three.module.js';

const snap = (m) => `${m.position.x},${m.position.y},${m.position.z},${m.rotation.x},${m.rotation.y},${m.rotation.z},${m.scale.x},${m.scale.y},${m.scale.z},${m.visible}`;

export function batchStatic(root, { skip = [], watch = 2, min = 3 } = {}) {
  const no = new Set(skip);
  const pick = () => root.children.filter((m) => m.isMesh && !m.isInstancedMesh && !m.isSkinnedMesh && !m.children.length && !no.has(m)
    && !m.morphTargetInfluences && !Array.isArray(m.material) && m.visible && !m.userData.noBatch && m.userData.lodCast === undefined && m.layers.mask === 1);
  const first = new Map(pick().map((m) => [m, snap(m)]));
  return new Promise((done) => setTimeout(() => {
    try {
      const groups = new Map();
      for (const m of pick()) {
        if (first.get(m) !== snap(m)) continue;   // うごいて いる
        const k = `${m.geometry.uuid}|${m.material.uuid}|${m.castShadow}|${m.receiveShadow}|${m.renderOrder}|${m.frustumCulled}`;
        if (!groups.has(k)) groups.set(k, []);
        groups.get(k).push(m);
      }
      let removed = 0, added = 0;
      for (const list of groups.values()) {
        if (list.length < min) continue;
        const a = list[0];
        const inst = new THREE.InstancedMesh(a.geometry, a.material, list.length);
        inst.castShadow = a.castShadow; inst.receiveShadow = a.receiveShadow; inst.renderOrder = a.renderOrder;
        inst.userData.batched = true;
        list.forEach((m, i) => { m.updateMatrix(); inst.setMatrixAt(i, m.matrix); });
        inst.instanceMatrix.needsUpdate = true;
        inst.computeBoundingSphere(); inst.computeBoundingBox?.();
        for (const m of list) root.remove(m);
        root.add(inst);
        removed += list.length; added += 1;
      }
      done({ removed, added });
    } catch (err) { console.warn('[batch] まとめられない', err); done(null); }
  }, watch * 1000));
}
