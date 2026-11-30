// 島を 歩く 体も VRoid で 作った そのままに（2026-11）。でも 重く しない ための きまり：
//  ・みんな VRoid の 体。近くの 何人か だけ こまかい 体（faces/vrm-game/<id>.vrm・1 人 約 1.2MB・scripts/vrm/game.mjs）、
//    ほかは 遠く用の 粗い 体（faces/vrm-far/<id>.vrm・1 人 約 200KB・三角 約 3,000・絵 1 まい＝1 人 1 回で 描ける・scripts/vrm/far.mjs）。
//    前は 遠くが まるい 体で、近づくと とつぜん VRoid に なって 不自然だった（2026-11）。いまは 同じ 人の こまかさが かわる だけ。
//  ・こまかい 体に なるのは じぶん と 近い 順に（プレイヤーも NPC の 住民・お店の 人も いっしょ）。え：きれい＝じぶん＋7 人・え：かるい＝じぶん＋3 人。
//    いれかわりが 行ったり 来たり しない ように、いま こまかい 人は 少し ひいき。
//  ・かみの ゆれ（spring bone）は じぶん と いちばん 近い 2 人だけ（え：かるい は じぶん だけ）。遠く用には ない。
//  ・遠くの 人の 手足の うごきは 間引く（20m より 先は 3 フレームに 1 回・40m より 先は 止める）。
//  ・読みこみは 1 人ずつ（近い 人から）。読みこむ まで・読めない ときは まるい 体の まま。
// まるい 体（avatar-folk.js・villager.js）の Group の 中に VRoid の 体を 入れて、まるい 体の メッシュを かくす。
// 歩く うごきは まるい 体の 手足の 角度（userData.limbs）を そのまま VRM の 骨へ うつす＝avatars.js・remote-players.js は かえない。
// きせかえの 品の 場所（anchors）も VRM の 頭・むね に あわせて うごかし、まるい 体に もどす ときは もとへ。
import * as THREE from './three.module.js';
import { vrmLoader, calmToon } from './avatar-vrm-preview.js';
import { addAccessories } from './resident-accessories.js';

const HEIGHT = 2.7;              // まるい 体と 同じ 高さ（すがた えらびと 同じ）
const live = new Set();          // VRoid に なれる 体（buildFolkAvatar・buildVillager が 入れる）
const files = new Map();         // 'lod:key' → Promise<ArrayBuffer>（同じ 人が 何人 いても 1 回だけ 落とす）
const DIR = { near: 'faces/vrm-game', far: 'faces/vrm-far' };
let loading = false;
let frame = 0;

// メインの島 いがいの 島の 人（つり島・おつかい島…の 住民と 島の あんない役）も VRoid の 体に（2026-11）。
// きまった 人（RESIDENT_LOOKS の 18 人）とは かぶらない 町の 人・お店の 人の 体から、たね（seed）で 1 人 きめる＝同じ 人は いつも 同じ 体。
export const VROID_POOL = ['aquarium', 'bike_shop', 'blocks', 'books', 'boutique', 'build_gate', 'burger', 'clothes', 'electronics', 'fish_buy', 'fishing_pier', 'furniture', 'gate_build', 'gate_fishing', 'gate_park', 'gate_race', 'gate_rpg', 'hut_easy', 'hut_hard', 'hut_medium', 'land_boat', 'level_sign', 'library', 'mall', 'mansion', 'my_home', 'phones', 'pier_g2', 'pier_g3', 'pier_g4', 'pier_g5', 'pier_gp1', 'pier_gp2', 'pizza', 'planetarium', 'shop_food0', 'shop_food2', 'shop_food3', 'weapons'];
export function vroidKeyFor(seed) {
  let h = 2166136261; for (const ch of String(seed || '')) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619) >>> 0; }
  return VROID_POOL[h % VROID_POOL.length];
}

export function registerFolkBody(group, key) {
  group.userData.folk = { key, lod: { near: null, far: null }, failed: { near: false, far: false }, mode: 'round', idle: 0, hidden: [], anchorHome: null, handHome: null };
  live.add(group);
}

// 島の 外（きせかえの 店の プレビュー など）で、いますぐ ちかくの VRoid の 体に する。
export async function showFolkNear(group) {
  const f = group?.userData?.folk;
  if (!f) return false;
  live.delete(group);   // 島の 見はり（近い・遠い）からは はずす
  if (!f.lod.near) await loadInto(group, 'near');
  setMode(group, 'near');
  thaw(group);
  return true;
}

function file(lod, key) {
  const id = `${lod}:${key}`;
  if (!files.has(id)) {
    files.set(id, fetch(`${DIR[lod]}/${encodeURIComponent(key)}.vrm`).then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }));
    while (files.size > 80) files.delete(files.keys().next().value);
  }
  return files.get(id);
}

// 遠く用：小物（ぼうし など）を 1 つの メッシュに まとめる（遠くでは 頭も ほとんど うごかない）＝描く 回数を ふやさない
function mergeAccessories(vrm, added) {
  const geos = [];
  vrm.scene.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(vrm.scene.matrixWorld).invert();
  for (const obj of added || []) {
    obj.updateMatrixWorld(true);
    obj.traverse((o) => {
      if (!o.isMesh || !o.geometry?.attributes?.position) return;
      let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
      for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
      if (!g.attributes.normal) g.computeVertexNormals();
      g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
      const c = (Array.isArray(o.material) ? o.material[0] : o.material)?.color || new THREE.Color(0xffffff);
      const n = g.attributes.position.count, col = new Float32Array(n * 3);
      for (let i = 0; i < n; i += 1) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      geos.push(g);
    });
    obj.parent?.remove(obj);
  }
  if (!geos.length) return;
  let total = 0; for (const g of geos) total += g.attributes.position.count;
  const pos = new Float32Array(total * 3), nrm = new Float32Array(total * 3), col = new Float32Array(total * 3);
  let o = 0;
  for (const g of geos) { pos.set(g.attributes.position.array, o * 3); nrm.set(g.attributes.normal.array, o * 3); col.set(g.attributes.color.array, o * 3); o += g.attributes.position.count; g.dispose(); }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  merged.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const mesh = new THREE.Mesh(merged, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }));
  mesh.frustumCulled = false;
  vrm.scene.add(mesh);
}

async function loadInto(group, lod) {
  const f = group.userData.folk;
  const { loader, VRMUtils } = await vrmLoader();
  const buf = await file(lod, f.key);
  const gltf = await loader.parseAsync(buf.slice(0), '');
  const vrm = gltf.userData.vrm;
  VRMUtils.rotateVRM0(vrm);
  vrm.scene.traverse((o) => { if (o.isMesh) { o.frustumCulled = false; o.castShadow = false; o.receiveShadow = lod === 'near'; } });
  calmToon(vrm.scene);
  for (const [bone, z] of [['leftUpperArm', -1.2], ['rightUpperArm', 1.2]]) { const b = vrm.humanoid.getNormalizedBoneNode(bone); if (b) b.rotation.z = z; }
  vrm.update(0);
  let added = [];
  try { added = addAccessories(THREE, vrm, f.key) || []; } catch { /* 小物が なくても 体は 出す */ }
  if (lod === 'far') mergeAccessories(vrm, added);
  vrm.scene.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(vrm.scene);
  const wrap = new THREE.Group();
  wrap.add(vrm.scene);
  const s = HEIGHT / Math.max(0.01, box.max.y - box.min.y);
  wrap.scale.setScalar(s);
  vrm.scene.position.y = -box.min.y;
  wrap.visible = false;
  wrap.updateMatrixWorld(true);
  freezable(wrap, vrm);
  // きせかえの 品の 場所（体の Group の 中の 位置。VRoid の 頭は まるい 体より 小さい）
  const local = (name) => { const b = vrm.humanoid.getRawBoneNode(name); const v = new THREE.Vector3(); if (b) { b.getWorldPosition(v); wrap.worldToLocal(v); v.multiplyScalar(s); } return v; };
  const head = local('head'), chest = local('upperChest').y ? local('upperChest') : local('chest');
  const top = (box.max.y - box.min.y) * s;
  const R = (top - head.y) * 0.5;
  const L = {
    vrm, wrap,
    anchorAt: { head: [0, top - R * 0.55, 0, 0.8], face: [0, head.y + R * 0.75, R * 0.95, 0.7], chest: [0, chest.y, R * 0.75, 0.75], back: [0, chest.y, -R * 0.8, 0.8] },
    bones: Object.fromEntries(['leftUpperLeg', 'rightUpperLeg', 'leftLowerLeg', 'rightLowerLeg', 'leftUpperArm', 'rightUpperArm', 'leftLowerArm', 'rightLowerArm'].map((n) => [n, vrm.humanoid.getNormalizedBoneNode(n)])),
  };
  f.lod[lod] = L;
  group.add(wrap);
}

// まるい 体の メッシュを かくす／もどす・きせかえの 場所を うごかす
function roundHidden(group, hide, L) {
  const f = group.userData.folk;
  const anchors = group.userData.anchors || {};
  if (hide && !f.hidden.length) {
    const anchorSet = new Set(Object.values(anchors));
    const wraps = new Set([f.lod.near?.wrap, f.lod.far?.wrap].filter(Boolean));
    const skip = (o) => { for (let p = o; p && p !== group; p = p.parent) if (anchorSet.has(p) || wraps.has(p)) return true; return false; };
    group.traverse((o) => { if (o.isMesh && o.visible && !skip(o)) { o.visible = false; f.hidden.push(o); } });
  } else if (!hide) {
    for (const o of f.hidden) o.visible = true;
    f.hidden = [];
  }
  // きせかえの 場所：さいしょの 位置を 覚えて、いまの 体に あわせる
  if (!f.anchorHome) { f.anchorHome = {}; for (const name of ['head', 'face', 'chest', 'back']) { const a = anchors[name]; if (a) f.anchorHome[name] = [a.position.clone(), a.scale.x]; } }
  for (const [name, [p, k]] of Object.entries(f.anchorHome)) {
    const a = anchors[name]; if (!a) continue;
    if (L) { const [x, y, z, kk] = L.anchorAt[name]; a.position.set(x, y, z); a.scale.setScalar(kk); } else { a.position.copy(p); a.scale.setScalar(k); }
  }
  // 手の 品：VRoid の 右手へ（体が かわったら つけかえ）
  const hand = anchors.hand;
  if (hand) {
    if (!f.handHome) f.handHome = [hand.parent, hand.position.clone(), hand.scale.x];
    const bone = L?.vrm.humanoid.getRawBoneNode('rightHand');
    if (bone) { if (hand.parent !== bone) { bone.add(hand); hand.position.set(0, 0, 0); hand.scale.setScalar(0.7 / L.wrap.scale.x); } } else { const [parent, p, k] = f.handHome; if (hand.parent !== parent) { parent.add(hand); hand.position.copy(p); hand.scale.setScalar(k); } }
  }
}

function setMode(group, mode) {
  const f = group.userData.folk;
  if (f.mode === mode) return;
  f.mode = mode;
  if (f.lod.near) f.lod.near.wrap.visible = mode === 'near';
  if (f.lod.far) f.lod.far.wrap.visible = mode === 'far';
  roundHidden(group, mode !== 'round', mode === 'round' ? null : f.lod[mode]);
}

function dropLod(group, lod) {
  const f = group.userData.folk;
  const L = f.lod[lod];
  if (!L) return;
  if (f.mode === lod) setMode(group, 'round');
  group.remove(L.wrap);
  L.wrap.traverse((o) => { if (o.isMesh) { o.geometry?.dispose?.(); for (const m of [].concat(o.material || [])) { for (const v of Object.values(m)) if (v?.isTexture) v.dispose(); m.dispose?.(); } } });
  f.lod[lod] = null;
}

function rootOf(o) { while (o.parent) o = o.parent; return o; }

function pose(L, g) {
  // まるい 体の 手足の 角度を VRoid の 骨へ
  const Lm = g.userData.limbs || [], B = L.bones;
  const lx = Lm[0]?.rotation.x || 0, rx = Lm[1]?.rotation.x || 0, la = Lm[2]?.rotation.x || 0, ra = Lm[3]?.rotation.x || 0;
  if (B.leftUpperLeg) B.leftUpperLeg.rotation.x = lx;
  if (B.rightUpperLeg) B.rightUpperLeg.rotation.x = rx;
  if (B.leftLowerLeg) B.leftLowerLeg.rotation.x = Math.max(0, -lx) * 1.1;
  if (B.rightLowerLeg) B.rightLowerLeg.rotation.x = Math.max(0, -rx) * 1.1;
  if (B.leftUpperArm) B.leftUpperArm.rotation.set(la, 0, -1.2);
  if (B.rightUpperArm) B.rightUpperArm.rotation.set(ra, 0, 1.2);
  if (B.leftLowerArm) B.leftLowerArm.rotation.set(0, -Math.abs(la) * 0.6, 0);
  if (B.rightLowerArm) B.rightLowerArm.rotation.set(0, Math.abs(ra) * 0.6, 0);
  L.vrm.humanoid.update();
}

// 軽く する（見た目は かわらない）：ポーズが かわらない フレームは ほね（約 250 こ）の 計算を しない。
// 体が ゆれたり 歩いたり しても、メッシュの 位置は いつもどおり 計算し、こおらせた ときの ほねを
// メッシュに たいして 固定する（bindMatrixInverse を その ときの ものに とめる）＝体ごと いっしょに うごく。
function freezable(wrap, vrm) {
  const bones = [], skinned = [];
  for (const c of vrm.scene.children) { let hasBone = false; c.traverse((o) => { if (o.isBone) hasBone = true; }); if (hasBone && !c.isMesh) bones.push(c); }
  vrm.scene.traverse((o) => { if (o.isSkinnedMesh) skinned.push(o); });
  if (!bones.length) return;
  const st = { frozen: false };
  for (const b of bones) {
    b.updateMatrixWorld = function (force) { if (!st.frozen) THREE.Object3D.prototype.updateMatrixWorld.call(this, force); };
    // getWorldPosition など（中の ほねから 親を たどる）でも、こおって いる 間は 動かさない＝メッシュと ずれない
    b.updateWorldMatrix = function (parents, children) { if (!st.frozen) THREE.Object3D.prototype.updateWorldMatrix.call(this, parents, children); };
  }
  for (const m of skinned) {
    m.updateMatrixWorld = function (force) {
      THREE.Object3D.prototype.updateMatrixWorld.call(this, force);
      if (!st.frozen) { if (this.bindMode === 'attached') this.bindMatrixInverse.copy(this.matrixWorld).invert(); else this.bindMatrixInverse.copy(this.bindMatrix).invert(); }
    };
  }
  // ほねが こおって いる 間は 骨の 行列（GPU へ 送る テクスチャ）も 同じ＝作りなおさない・送りなおさない
  const skeletons = new Set(skinned.map((m) => m.skeleton).filter(Boolean));
  for (const sk of skeletons) { const up = sk.update.bind(sk); let fresh = false; sk.update = () => { if (st.frozen && fresh) return; up(); fresh = st.frozen; }; }
  wrap.userData.freeze = (on) => { st.frozen = !!on; };
}

function freeze(L, on) { L?.wrap.userData.freeze?.(on); }
function thaw(g) { const f = g.userData.folk; freeze(f.lod.near, false); freeze(f.lod.far, false); }

// game.js が 毎フレーム 呼ぶ。scene＝島の シーン、center＝じぶんの 位置、own＝じぶんの 体の Group、light＝え：かるい
export function tickFolkBodies(dt, { scene, center, own, light }) {
  if (!live.size) return;
  frame += 1;
  const nearMax = light ? 4 : 8, springs = light ? 1 : 3;
  const here = [], world = new THREE.Vector3();
  for (const g of live) {
    const r = rootOf(g);
    if (r !== scene && !(g === own && r?.isScene)) {   // じぶんの 体は 建物の 中（べつの シーン）でも VRoid
      // シーンから 外れた 体（作りなおし・出て いった 子）。すがた えらびの プレビューは べつの シーンなので さわらない
      thaw(g);
      if (!r.isScene && !g.parent) { g.userData.folk.idle += dt; if (g.userData.folk.idle > 2) { dropLod(g, 'near'); dropLod(g, 'far'); live.delete(g); } }
      continue;
    }
    g.userData.folk.idle = 0;
    g.getWorldPosition(world);
    const dist = g === own ? 0 : center.distanceTo(world);
    let d = g === own ? -1 : dist;
    if (g.userData.folk.mode === 'near') d *= 0.8;   // いま こまかい 人を すこし ひいき（いれかわりの ちらつきを ふせぐ）
    if (!g.visible) d = Infinity;
    here.push([d, g, dist]);
  }
  here.sort((a, b) => a[0] - b[0]);
  // 読みこみ：近い 人の こまかい 体 → まだ 体の ない 人の 遠く用（近い 順）
  if (!loading) {
    let job = null;
    for (let i = 0; i < here.length && !job; i += 1) { const [d, g] = here[i]; const f = g.userData.folk; if (i < nearMax && d < 40 && !f.lod.near && !f.failed.near) job = [g, 'near']; }
    for (let i = 0; i < here.length && !job; i += 1) { const [d, g] = here[i]; const f = g.userData.folk; if (d !== Infinity && !f.lod.far && !f.failed.far) job = [g, 'far']; }
    if (job) {
      const [g, lod] = job; loading = true;
      loadInto(g, lod).catch(() => { g.userData.folk.failed[lod] = true; }).finally(() => { loading = false; });
    }
  }
  here.forEach(([d, g, dist], i) => {
    const f = g.userData.folk;
    const wantNear = i < nearMax && d < 40;
    const mode = wantNear && f.lod.near ? 'near' : f.lod.far ? 'far' : f.lod.near ? 'near' : 'round';
    const switched = f.mode !== mode;
    setMode(g, mode);
    // とても 遠い 人の こまかい 体は すてる（メモリ）
    if (!wantNear && f.lod.near && f.lod.far && dist > 60) dropLod(g, 'near');
    // 見えて いない ほうの 体は いつも こおらせる
    for (const k of ['near', 'far']) if (f.lod[k] && k !== mode) freeze(f.lod[k], true);
    if (mode === 'round') return;
    const L = f.lod[mode];
    // 遠くの 人の うごきは 間引く（ポーズを かえない フレームは ほねの 計算も しない。手に もの を もつ 体は のぞく）
    if (mode === 'far' && (dist > 40 || (dist > 20 && (frame + i) % 3))) { freeze(L, !switched && !g.userData.anchors?.hand?.children.length); return; }
    freeze(L, false);
    pose(L, g);
    if (mode === 'near' && i < springs && L.vrm.springBoneManager) { g.updateMatrixWorld(true); L.vrm.springBoneManager.update(Math.min(dt, 1 / 20)); }
  });
}
