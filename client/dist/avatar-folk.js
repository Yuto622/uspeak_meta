// 「島の なかま」56 人を すがたに する（2026-11）。体は 町を 歩く まるい 体と 同じ 作り（villager.js の buildVillager の 住民の 道）。
// avatars.js の buildAvatar と 同じ 約束で 返す：userData.limbs（左あし・右あし・左うで・右うで）・anchors（head・face・chest・back・hand）・worn。
// skin・shirt は すがた えらびで かえた 色（あれば）。
import * as THREE from './three.module.js';
import { chibiMaker, chibiBody, CHIBI_ARM as ARM } from './island-cast.js';
import { RESIDENT_LOOKS, TOWNSFOLK_LOOKS, dressResident } from './resident-looks.js';
import { isFolkAvatar } from './avatar-folk-list.js';
import { registerFolkBody } from './avatar-vrm-game.js';

export { isFolkAvatar };

export function folkLook(id) {
  const key = String(id || '').replace(/^f-/, '');
  return RESIDENT_LOOKS[key] || TOWNSFOLK_LOOKS[key] || null;
}

export function buildFolkAvatar(id, { skin, shirt } = {}) {
  let R = folkLook(id);
  if (!R) return null;
  if (Number.isInteger(shirt)) R = { ...R, top: shirt, coat: R.coat ? shirt : R.coat };
  const group = new THREE.Group();
  const add = chibiMaker(group);
  const c = { skin: Number.isInteger(skin) ? skin : R.skin, hair: R.hair, style: R.style, top: R.top, pants: R.pants, shoe: R.shoe, accent: R.accent ?? R.top, coat: R.coat || false, eyeColor: R.eye, eye: R.sleepy ? 'smile' : undefined };
  const limbs = chibiBody(add, c, group);
  dressResident(add, c, R);
  // きせかえの 品を のせる 場所（avatar-chibi.js と 同じ 位置）。帽子の ある 人も 同じ（きせかえの ぼうしは 上に かさなる）。
  const anchors = {};
  for (const [name, x, y, z, k] of [['head', 0, 2.22, -0.02, 1.5], ['face', 0, 1.72, 0.58, 1.25], ['chest', 0, 1.0, 0.37, 1], ['back', 0, 1.05, -0.4, 1.1]]) {
    const a = new THREE.Group(); a.position.set(x, y, z); a.scale.setScalar(k); anchors[name] = a; group.add(a);
  }
  anchors.hand = new THREE.Group(); anchors.hand.position.set(0.63 - ARM.x, 0.74 - ARM.y, 0.04); limbs[3].add(anchors.hand);
  group.userData.limbs = limbs; group.userData.anchors = anchors; group.userData.worn = new Map();
  registerFolkBody(group, String(id).replace(/^f-/, ''));   // 島で 近くに いると VRoid の 体に なる（avatar-vrm-game.js）
  return group;
}
