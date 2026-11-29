// 島を 歩く 体も VRoid で 作った そのままに（2026-11）。でも 重く しない ための きまり：
//  ・読むのは ゲーム用の 軽い VRM（faces/vrm-game/<id>.vrm・1 人 約 1.2MB・三角は 半分・256px・りんかく線 なし。作りかたは scripts/vrm/game.mjs）
//  ・VRoid の 体に なるのは じぶん と 近くの 何人か だけ（プレイヤーも NPC の 住民・お店の 人も いっしょに 近い 順。え：きれい＝じぶん＋7 人・え：かるい＝じぶん＋3 人）。ほかは いつもの まるい 体
//  ・かみの ゆれ（spring bone）は じぶん と いちばん 近い 2 人（え：かるい は じぶん だけ）
//  ・読みこみは 1 人ずつ。読みこむ まで・読めない とき・WebGL の 力が たりない ときは まるい 体の まま
// まるい 体（avatar-folk.js）の Group の 中に VRoid の 体を 入れて、まるい 体の メッシュを かくす。
// 歩く うごきは まるい 体の 手足の 角度（userData.limbs）を そのまま VRM の 骨へ うつす＝avatars.js・remote-players.js は かえない。
// きせかえの 品の 場所（anchors）も VRM の 頭・むね に あわせて うごかし、まるい 体に もどす ときは もとへ。
import * as THREE from './three.module.js';
import { vrmLoader } from './avatar-vrm-preview.js';
import { addAccessories } from './resident-accessories.js';

const HEIGHT = 2.7;              // まるい 体と 同じ 高さ（すがた えらびと 同じ）
const live = new Set();          // VRoid に なれる 体（buildFolkAvatar が 入れる）
const files = new Map();         // key → Promise<ArrayBuffer>（同じ 人が 何人 いても 1 回だけ 落とす）
let loading = false;

export function registerFolkBody(group, key) {
  group.userData.folk = { key, vrm: null, wrap: null, want: false, failed: false, idle: 0, hidden: [], anchorHome: null };
  live.add(group);
}

function file(key) {
  if (!files.has(key)) {
    files.set(key, fetch(`faces/vrm-game/${encodeURIComponent(key)}.vrm`).then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }));
    while (files.size > 12) files.delete(files.keys().next().value);
  }
  return files.get(key);
}

async function loadInto(group) {
  const f = group.userData.folk;
  const { loader, VRMUtils } = await vrmLoader();
  const buf = await file(f.key);
  const gltf = await loader.parseAsync(buf.slice(0), '');
  const vrm = gltf.userData.vrm;
  VRMUtils.rotateVRM0(vrm);
  vrm.scene.traverse((o) => { if (o.isMesh) { o.frustumCulled = false; o.castShadow = false; o.receiveShadow = true; } });
  for (const [bone, z] of [['leftUpperArm', -1.2], ['rightUpperArm', 1.2]]) { const b = vrm.humanoid.getNormalizedBoneNode(bone); if (b) b.rotation.z = z; }
  vrm.update(0);
  try { addAccessories(THREE, vrm, f.key); } catch { /* 小物が なくても 体は 出す */ }
  vrm.scene.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(vrm.scene);
  const wrap = new THREE.Group();
  wrap.add(vrm.scene);
  const s = HEIGHT / Math.max(0.01, box.max.y - box.min.y);
  wrap.scale.setScalar(s);
  vrm.scene.position.y = -box.min.y;
  wrap.visible = false;
  wrap.updateMatrixWorld(true);
  // きせかえの 品の 場所（体の Group の 中の 位置。VRoid の 頭は まるい 体より 小さい）
  const local = (name) => { const b = vrm.humanoid.getRawBoneNode(name); const v = new THREE.Vector3(); if (b) { b.getWorldPosition(v); wrap.worldToLocal(v); v.multiplyScalar(s); v.y += 0; } return v; };
  const head = local('head'), chest = local('upperChest').y ? local('upperChest') : local('chest');
  const top = (box.max.y - box.min.y) * s;
  const R = (top - head.y) * 0.5;
  f.anchorAt = {
    head: [0, top - R * 0.55, 0, 0.8],
    face: [0, head.y + R * 0.75, R * 0.95, 0.7],
    chest: [0, chest.y, R * 0.75, 0.75],
    back: [0, chest.y, -R * 0.8, 0.8],
  };
  f.vrm = vrm; f.wrap = wrap;
  f.bones = Object.fromEntries(['leftUpperLeg', 'rightUpperLeg', 'leftLowerLeg', 'rightLowerLeg', 'leftUpperArm', 'rightUpperArm', 'leftLowerArm', 'rightLowerArm', 'spine'].map((n) => [n, vrm.humanoid.getNormalizedBoneNode(n)]));
  group.add(wrap);
}

function show(group, on) {
  const f = group.userData.folk;
  if (!f.wrap || f.wrap.visible === on) return;
  const anchors = group.userData.anchors || {};
  const anchorSet = new Set(Object.values(anchors));
  if (on) {
    f.hidden = [];
    const skip = (o) => { for (let p = o; p && p !== group; p = p.parent) if (anchorSet.has(p) || p === f.wrap) return true; return false; };
    group.traverse((o) => { if (o.isMesh && o.visible && !skip(o)) { o.visible = false; f.hidden.push(o); } });
    f.anchorHome = {};
    for (const [name, [x, y, z, k]] of Object.entries(f.anchorAt)) {
      const a = anchors[name]; if (!a) continue;
      f.anchorHome[name] = [a.position.clone(), a.scale.x];
      a.position.set(x, y, z); a.scale.setScalar(k);
    }
    // 手の 品は VRoid の 右手へ
    const hand = anchors.hand, bone = f.vrm.humanoid.getRawBoneNode('rightHand');
    if (hand && bone) { f.handHome = [hand.parent, hand.position.clone(), hand.scale.x]; bone.add(hand); hand.position.set(0, 0, 0); hand.scale.setScalar(0.7 / f.wrap.scale.x); }
  } else {
    for (const o of f.hidden) o.visible = true;
    f.hidden = [];
    for (const [name, [p, k]] of Object.entries(f.anchorHome || {})) { const a = anchors[name]; if (a) { a.position.copy(p); a.scale.setScalar(k); } }
    if (f.handHome && anchors.hand) { const [parent, p, k] = f.handHome; parent.add(anchors.hand); anchors.hand.position.copy(p); anchors.hand.scale.setScalar(k); f.handHome = null; }
  }
  f.wrap.visible = on;
}

function drop(group) {
  const f = group.userData.folk;
  if (f.wrap) {
    show(group, false);
    group.remove(f.wrap);
    f.wrap.traverse((o) => { if (o.isMesh) { o.geometry?.dispose?.(); for (const m of [].concat(o.material || [])) { for (const v of Object.values(m)) if (v?.isTexture) v.dispose(); m.dispose?.(); } } });
  }
  f.vrm = null; f.wrap = null;
}

function rootOf(o) { while (o.parent) o = o.parent; return o; }

// game.js が 毎フレーム 呼ぶ。scene＝島の シーン、center＝じぶんの 位置、own＝じぶんの 体の Group、light＝え：かるい
export function tickFolkBodies(dt, { scene, center, own, light }) {
  if (!live.size) return;
  // プレイヤーも NPC（島の 住民・お店の 人）も 同じ わく：近い 順に（じぶんは いつも 1 ばん）。
  const max = light ? 4 : 8, springs = light ? 1 : 3;
  const here = [], world = new THREE.Vector3();
  for (const g of live) {
    const r = rootOf(g);
    if (r !== scene) {
      // シーンから 外れた 体（作りなおし・出て いった 子）。すがた えらびの プレビューは べつの シーンなので さわらない
      if (!r.isScene && !g.parent) { g.userData.folk.idle += dt; if (g.userData.folk.idle > 2) { drop(g); live.delete(g); } }
      continue;
    }
    g.userData.folk.idle = 0;
    g.getWorldPosition(world);
    let d = g === own ? -1 : center.distanceTo(world);
    if (g.userData.folk.wrap?.visible) d *= 0.85;   // いま VRoid の 子を すこし ひいき（入れかわりの ちらつきを ふせぐ）
    if (!g.visible) d = Infinity;
    here.push([d, g]);
  }
  here.sort((a, b) => a[0] - b[0]);
  here.forEach(([d, g], i) => {
    const f = g.userData.folk;
    f.want = i < max && d < 40 && !f.failed;
    if (f.want && !f.vrm && !loading) {
      loading = true;
      loadInto(g).catch(() => { f.failed = true; }).finally(() => { loading = false; });
    }
    show(g, f.want && !!f.vrm);
    if (!f.wrap?.visible) return;
    // まるい 体の 手足の 角度を VRoid の 骨へ
    const L = g.userData.limbs || [], B = f.bones;
    const lx = L[0]?.rotation.x || 0, rx = L[1]?.rotation.x || 0, la = L[2]?.rotation.x || 0, ra = L[3]?.rotation.x || 0;
    if (B.leftUpperLeg) B.leftUpperLeg.rotation.x = lx;
    if (B.rightUpperLeg) B.rightUpperLeg.rotation.x = rx;
    if (B.leftLowerLeg) B.leftLowerLeg.rotation.x = Math.max(0, -lx) * 1.1;
    if (B.rightLowerLeg) B.rightLowerLeg.rotation.x = Math.max(0, -rx) * 1.1;
    if (B.leftUpperArm) B.leftUpperArm.rotation.set(la, 0, -1.2);
    if (B.rightUpperArm) B.rightUpperArm.rotation.set(ra, 0, 1.2);
    if (B.leftLowerArm) B.leftLowerArm.rotation.set(0, -Math.abs(la) * 0.6, 0);
    if (B.rightLowerArm) B.rightLowerArm.rotation.set(0, Math.abs(ra) * 0.6, 0);
    f.vrm.humanoid.update();
    if (i < springs && f.vrm.springBoneManager) { g.updateMatrixWorld(true); f.vrm.springBoneManager.update(Math.min(dt, 1 / 20)); }
  });
}
