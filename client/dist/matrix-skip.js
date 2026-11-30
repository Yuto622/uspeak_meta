// 軽く する（見た目は かわらない）：描かれない 物の 位置の 計算を まいフレーム しない。
//
// three.js は 描く 前に シーンの ぜんぶ（メインの島で 約 21,000）の 位置（行列）を 計算しなおす。
// そのうち 約 1/4 は 見えない 物（visible = false）の 中、約 1/4 は 遠くて 描いて いない 小さな まとまり（detail-lod.js）の 中。
//  ・見えない 物（visible = false）の 中は とばす。見えるように なった フレームで 親から 計算される（描く 前）。
//  ・detail-lod が「遠いので 描かない」に した まとまり（userData.lodFar）は、自分の 位置だけ 計算して 中は とばす
//    （detail-lod は まとまりの 位置で 近い・遠いを きめる ので、自分は いつも 正しく）。
// 自分で updateMatrixWorld() を 呼んだ ときは その 物を いつもどおり 計算する（とばすのは 親から たどる ときの 子だけ）。
// getWorldPosition など（updateWorldMatrix）は さわらない＝いつも 正しい 位置が 出る。
import * as THREE from './three.module.js';

THREE.Object3D.prototype.updateMatrixWorld = function updateMatrixWorld(force) {
  if (this.matrixAutoUpdate) this.updateMatrix();
  if (this.matrixWorldNeedsUpdate || force) {
    if (this.parent === null) this.matrixWorld.copy(this.matrix);
    else this.matrixWorld.multiplyMatrices(this.parent.matrixWorld, this.matrix);
    this.matrixWorldNeedsUpdate = false;
    force = true;
  }
  if (this.userData.lodFar === true) return;
  const children = this.children;
  for (let i = 0, l = children.length; i < l; i++) {
    const child = children[i];
    if (child.visible === false) continue;
    if (child.matrixWorldAutoUpdate === true || force === true) child.updateMatrixWorld(force);
  }
};

// 「描かない」に した あとで まとまりに 足された 物（読みこみが おわった VRoid の 体・ふきだし など）は、
// detail-lod が かくして いない＝描かれる。その まとまりは 中を とばすのを やめる（前と 同じ 見え方）。
const add = THREE.Object3D.prototype.add;
THREE.Object3D.prototype.add = function (...objects) {
  for (let p = this; p; p = p.parent) if (p.userData.lodFar === true) p.userData.lodFar = false;
  return add.apply(this, objects);
};
