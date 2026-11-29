// 住民（VRoid の VRM）に、ひとりずつの 目印の 小物を three.js で つける。
// VRoid に ない 小物は 作らずに おき、ここで あとから つける（住民VRoid作成指示書 v1.0）。
// 使い方: addAccessories(THREE, vrm, id) … 頭・首・胸の ほねに 小物を 足す（顔の PNG を 書き出す 道具が 使う）。
// 大きさは モデルの 頭の 大きさ（R）から きめるので、頭身を かえても ずれない。

export function addAccessories(THREE, vrm, id) {
  const build = BUILDERS[id];
  if (!build) return [];
  vrm.scene.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(vrm.scene);
  const bone = (n) => vrm.humanoid.getRawBoneNode(n) || vrm.humanoid.getNormalizedBoneNode(n);
  const wp = (n) => { const v = new THREE.Vector3(); const b = bone(n); if (b) b.getWorldPosition(v); return v; };
  const head = wp('head');
  const R = (box.max.y - head.y) * 0.5; // 頭の 半径くらい
  const C = new THREE.Vector3(0, head.y + R * 0.95, 0); // 頭の まんなか
  const neck = wp('neck');
  const chest = bone('upperChest') ? wp('upperChest') : wp('chest');
  const shoulderX = Math.abs(wp('leftUpperArm').x - wp('rightUpperArm').x) / 2;
  // 顔の 小物（ほお・はな・ほくろ）は 目の ほねから きめる（髪の 多い 子でも 頭の 大きさだけでは 顔の 高さが ずれる）
  const le = bone('leftEye') && wp('leftEye'), re = bone('rightEye') && wp('rightEye');
  const eyeD = le && re ? le.distanceTo(re) : R * 0.6;
  const E = le && re ? le.clone().add(re).multiplyScalar(0.5) : C.clone().add(new THREE.Vector3(0, -0.12 * R, 0.75 * R));
  // 顔の 表面を さがす（前から 光線を あてて 最初に 当たる ところ）。小物を つける 前に 1 回だけ。
  const ray = new THREE.Raycaster();
  const surface = (p) => {
    ray.set(new THREE.Vector3(p.x, p.y, p.z + 5), new THREE.Vector3(0, 0, -1));
    const hit = ray.intersectObject(vrm.scene, true).find((h) => h.object.isMesh && h.object.visible);
    return hit ? hit.point : p;
  };
  const ctx = { THREE, R, C, E, eyeD, surface, neck, chest, shoulderX, mat: makeMat(THREE) };
  const parts = build(ctx);
  const added = [];
  for (const { obj, at } of parts) {
    vrm.scene.add(obj);
    obj.updateMatrixWorld(true);
    const b = bone(at);
    if (b) b.attach(obj); // 見た目の 位置は そのまま、ほねに ついて うごく
    added.push(obj);
  }
  return added;
}

function makeMat(THREE) {
  const cache = new Map();
  return (hex, opts = {}) => {
    const key = hex + JSON.stringify(opts);
    if (!cache.has(key)) cache.set(key, new THREE.MeshToonMaterial({ color: new THREE.Color('#' + hex), ...opts }));
    return cache.get(key);
  };
}

// ---- 形の 部品 ----
const P = {
  // 頭の まんなかからの 向き（x: 右+, y: 上+, z: 前+）× R の 位置
  at(ctx, x, y, z) { return ctx.C.clone().add(new ctx.THREE.Vector3(x * ctx.R, y * ctx.R, z * ctx.R)); },
  // 目の ほねの まんなかからの 位置 × 目の ほねの あいだ（x: 右+, y: 下が −）。VRoid の 目の ほねは 絵の 目より 内がわ・少し 上
  // （絵の 目の あいだ ≒ ほねの 2.6 倍）。顔の 表面に 当てて、lift だけ 前に 出す。
  face(ctx, x, y, lift = 0.06) {
    const p = ctx.surface(ctx.E.clone().add(new ctx.THREE.Vector3(x * ctx.eyeD, y * ctx.eyeD, 0)));
    return p.add(new ctx.THREE.Vector3(0, 0, lift * ctx.eyeD));
  },
  mesh(ctx, geo, hex, pos, rot = [0, 0, 0], opts) {
    const m = new ctx.THREE.Mesh(geo, ctx.mat(hex, opts));
    m.position.copy(pos);
    m.rotation.set(...rot);
    return m;
  },
  group(ctx, children, pos) {
    const g = new ctx.THREE.Group();
    children.forEach((c) => g.add(c));
    if (pos) g.position.copy(pos);
    return g;
  },
  star(ctx, size, hex, pos, rot) {
    const s = new ctx.THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const r = (i % 2 ? 0.45 : 1) * size, a = Math.PI / 2 + (i * Math.PI) / 5;
      i ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    const geo = new ctx.THREE.ExtrudeGeometry(s, { depth: size * 0.35, bevelEnabled: false });
    geo.center();
    return P.mesh(ctx, geo, hex, pos, rot);
  },
  flower(ctx, size, petalHex, centerHex, pos, rot = [0, 0, 0], petals = 5) {
    const T = ctx.THREE, parts = [];
    for (let i = 0; i < petals; i++) {
      const a = (i / petals) * Math.PI * 2;
      const p = new T.Mesh(new T.SphereGeometry(size * 0.55, 12, 8), ctx.mat(petalHex));
      p.scale.set(1, 1, 0.35);
      p.position.set(Math.cos(a) * size * 0.6, Math.sin(a) * size * 0.6, 0);
      parts.push(p);
    }
    parts.push(new T.Mesh(new T.SphereGeometry(size * 0.35, 12, 8), ctx.mat(centerHex)));
    const g = P.group(ctx, parts, pos);
    g.rotation.set(...rot);
    return g;
  },
  ribbon(ctx, size, hex, pos, rot = [0, 0, 0]) {
    const T = ctx.THREE;
    const wing = (side) => {
      const m = new T.Mesh(new T.ConeGeometry(size * 0.55, size * 1.1, 4), ctx.mat(hex));
      m.rotation.z = side * Math.PI / 2;
      m.position.x = -side * size * 0.55;
      m.scale.z = 0.4;
      return m;
    };
    const knot = new T.Mesh(new T.SphereGeometry(size * 0.28, 10, 8), ctx.mat(hex));
    const g = P.group(ctx, [wing(1), wing(-1), knot], pos);
    g.rotation.set(...rot);
    return g;
  },
  leaf(ctx, size, hex, pos, rot = [0, 0, 0]) {
    const T = ctx.THREE;
    const blade = new T.Mesh(new T.SphereGeometry(size, 12, 8), ctx.mat(hex));
    blade.scale.set(0.45, 1, 0.12);
    const stem = new T.Mesh(new T.CylinderGeometry(size * 0.06, size * 0.06, size * 0.6), ctx.mat('5a7a2a'));
    stem.position.y = -size * 1.1;
    const g = P.group(ctx, [blade, stem], pos);
    g.rotation.set(...rot);
    return g;
  },
  bandage(ctx, w, hex, pos, rot = [0, 0, 0]) {
    const T = ctx.THREE;
    const g = new T.Group();
    const strip = new T.Mesh(new T.BoxGeometry(w, w * 0.34, w * 0.04), ctx.mat(hex));
    const pad = new T.Mesh(new T.BoxGeometry(w * 0.32, w * 0.3, w * 0.05), ctx.mat('e9a77c'));
    pad.position.z = w * 0.01;
    g.add(strip, pad);
    g.position.copy(pos);
    g.rotation.set(...rot);
    return g;
  },
  glasses(ctx, hex) {
    const T = ctx.THREE, R = ctx.R, parts = [];
    const ring = (x) => {
      const m = new T.Mesh(new T.TorusGeometry(R * 0.2, R * 0.022, 8, 28), ctx.mat(hex));
      m.position.set(x * R, -0.12 * R, 0.98 * R);
      return m;
    };
    parts.push(ring(-0.3), ring(0.3));
    const bridge = new T.Mesh(new T.CylinderGeometry(R * 0.018, R * 0.018, R * 0.2), ctx.mat(hex));
    bridge.rotation.z = Math.PI / 2;
    bridge.position.set(0, -0.08 * R, 1.0 * R);
    parts.push(bridge);
    for (const s of [-1, 1]) {
      const arm = new T.Mesh(new T.CylinderGeometry(R * 0.018, R * 0.018, R * 0.8), ctx.mat(hex));
      arm.rotation.x = Math.PI / 2;
      arm.position.set(s * 0.52 * R, -0.1 * R, 0.6 * R);
      parts.push(arm);
    }
    return P.group(ctx, parts, ctx.C);
  },
  knitHat(ctx, hex, pinHex) {
    const T = ctx.THREE, R = ctx.R, parts = [];
    const dome = new T.Mesh(new T.SphereGeometry(R * 1.12, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.52), ctx.mat(hex));
    dome.position.set(0, 0.4 * R, -0.05 * R);
    const cuff = new T.Mesh(new T.TorusGeometry(R * 1.1, R * 0.16, 10, 36), ctx.mat(hex));
    cuff.rotation.x = Math.PI / 2;
    cuff.position.set(0, 0.43 * R, -0.05 * R);
    cuff.scale.set(1, 1.02, 1);
    const pom = new T.Mesh(new T.SphereGeometry(R * 0.28, 14, 10), ctx.mat(hex));
    pom.position.set(0, 1.5 * R, -0.05 * R);
    parts.push(dome, cuff, pom);
    if (pinHex) {
      const pin = new T.Mesh(new T.BoxGeometry(R * 0.28, R * 0.2, R * 0.05), ctx.mat(pinHex));
      pin.position.set(0.45 * R, 0.72 * R, 0.95 * R);
      pin.rotation.y = 0.35;
      parts.push(pin);
    }
    return P.group(ctx, parts, ctx.C);
  },
  scarf(ctx, hex, tailHex) {
    const T = ctx.THREE;
    const r = ctx.shoulderX * 0.42;
    const ring = new T.Mesh(new T.TorusGeometry(r, r * 0.32, 10, 30), ctx.mat(hex));
    ring.rotation.x = Math.PI / 2;
    const tail = new T.Mesh(new T.BoxGeometry(r * 0.55, r * 1.5, r * 0.25), ctx.mat(tailHex || hex));
    tail.position.set(r * 0.45, -r * 0.8, r * 0.85);
    tail.rotation.z = 0.15;
    const g = P.group(ctx, [ring, tail], ctx.neck.clone().add(new T.Vector3(0, -r * 0.15, r * 0.05)));
    return g;
  },
  pencil(ctx, side) {
    const T = ctx.THREE, R = ctx.R;
    const body = new T.Mesh(new T.CylinderGeometry(R * 0.06, R * 0.06, R * 0.9, 6), ctx.mat('f2b04a'));
    const tip = new T.Mesh(new T.ConeGeometry(R * 0.06, R * 0.18, 6), ctx.mat('f1d9b0'));
    tip.position.y = -R * 0.54;
    const eraser = new T.Mesh(new T.CylinderGeometry(R * 0.062, R * 0.062, R * 0.12, 6), ctx.mat('e86fa0'));
    eraser.position.y = R * 0.5;
    const g = P.group(ctx, [body, tip, eraser], P.at(ctx, side * 1.02, 0.05, -0.05));
    g.rotation.set(0.2, 0, side * 0.5);
    return g;
  },
};

const head = (obj) => ({ obj, at: 'head' });
const neck = (obj) => ({ obj, at: 'neck' });
const chest = (obj) => ({ obj, at: 'upperChest' });

// ---- 住民ごとの 小物 ----
const BUILDERS = {
  // げんき：星のヘアピン・赤いマフラー
  mika: (c) => [
    head(P.star(c, c.R * 0.18, 'f6c945', P.at(c, 0.72, 0.55, 0.62), [0, 0.5, 0.3])),
    head(P.star(c, c.R * 0.1, 'ffe58a', P.at(c, 0.55, 0.78, 0.5), [0, 0.4, -0.2])),
    neck(P.scarf(c, 'd9534f', 'b63f3c')),
  ],
  // いたずら：ほっぺのばんそうこう・黄色の蝶ネクタイ
  sota: (c) => [
    head(P.bandage(c, c.R * 0.36, 'fbf3e6', P.face(c, -1.6, -1.15), [0, -0.4, 0.4])),
    neck(P.ribbon(c, c.R * 0.18, 'f2b04a', c.neck.clone().add(new c.THREE.Vector3(0, -c.R * 0.2, c.R * 0.45)))),
  ],
  // おしゃれ：花のヘアピン・イヤリング・泣きぼくろ
  hana: (c) => [
    head(P.flower(c, c.R * 0.2, 'ff9cc2', 'f6c945', P.at(c, 0.74, 0.5, 0.6), [0, 0.6, 0])),
    head(P.mesh(c, new c.THREE.SphereGeometry(c.R * 0.07, 10, 8), 'f6c945', P.at(c, -0.98, -0.42, 0.05))),
    head(P.mesh(c, new c.THREE.SphereGeometry(c.R * 0.07, 10, 8), 'f6c945', P.at(c, 0.98, -0.42, 0.05))),
    head(P.mesh(c, new c.THREE.SphereGeometry(c.R * 0.025, 8, 6), '4a3426', P.face(c, 1.25, -0.8, 0.03))),
  ],
  // ものしり：めがね・耳にかけた鉛筆
  ken: (c) => [head(P.glasses(c, '3a2a1a')), head(P.pencil(c, 1))],
  // てれや：むらさきのリボン・エプロン
  yui: (c) => [
    head(P.ribbon(c, c.R * 0.3, '9a6ee0', P.at(c, -0.62, 0.72, 0.4), [0, -0.5, 0.3])),
    chest(P.mesh(c, new c.THREE.BoxGeometry(c.shoulderX * 1.05, c.R * 1.8, c.R * 0.04), 'fbf7ef', c.chest.clone().add(new c.THREE.Vector3(0, -c.R * 0.75, c.R * 0.5)))),
  ],
  // のんびり：頭の上の葉っぱ
  gen: (c) => [head(P.leaf(c, c.R * 0.32, '7ab648', P.at(c, 0.1, 1.15, 0.05), [0.2, 0, -0.35]))],
  // くいしんぼう：ニット帽・ほっぺのごはんつぶ
  daichi: (c) => [
    head(P.knitHat(c, 'f2b04a')),
    head(P.mesh(c, new c.THREE.SphereGeometry(c.R * 0.05, 8, 6), 'ffffff', P.face(c, 1.5, -1.25))),
  ],
  // しっかり：おだんご＋かんざし・ななめがけのかばん
  riko: (c) => {
    const T = c.THREE;
    const stick = P.mesh(c, new T.CylinderGeometry(c.R * 0.035, c.R * 0.035, c.R * 1.1), 'b0413e', P.at(c, 0.2, 1.05, -0.25), [0, 0, 1.0]);
    const bead = P.mesh(c, new T.SphereGeometry(c.R * 0.1, 10, 8), '2f8f5b', P.at(c, 0.62, 1.32, -0.25));
    const strap = P.mesh(c, new T.BoxGeometry(c.R * 0.12, c.shoulderX * 2.4, c.R * 0.05), '7a5230', c.chest.clone().add(new T.Vector3(0, -c.R * 0.3, c.R * 0.55)), [0, 0, 0.75]);
    const bag = P.mesh(c, new T.BoxGeometry(c.R * 0.6, c.R * 0.5, c.R * 0.22), '7a5230', c.chest.clone().add(new T.Vector3(c.shoulderX * 0.75, -c.R * 1.4, c.R * 0.45)));
    return [head(stick), head(bead), chest(strap), chest(bag)];
  },
  // くいしんぼう：くだものやのバンダナ
  tae: (c) => {
    const T = c.THREE;
    const band = P.mesh(c, new T.TorusGeometry(c.R * 1.03, c.R * 0.1, 8, 36), 'f2b04a', P.at(c, 0, 0.5, -0.02), [Math.PI / 2 - 0.2, 0, 0]);
    const knot = P.ribbon(c, c.R * 0.18, 'f2b04a', P.at(c, 0.85, 0.52, -0.45), [0, 1.2, 0]);
    return [head(band), head(knot)];
  },
  // おしゃれ：羽根のピン・金のピアス
  nobu: (c) => [
    head(P.leaf(c, c.R * 0.3, 'f7f3ea', P.at(c, -0.78, 0.62, 0.3), [0.1, 0, 0.7])),
    head(P.mesh(c, new c.THREE.SphereGeometry(c.R * 0.06, 10, 8), 'd4af37', P.at(c, -0.99, -0.36, 0.05))),
    head(P.mesh(c, new c.THREE.SphereGeometry(c.R * 0.06, 10, 8), 'd4af37', P.at(c, 0.99, -0.36, 0.05))),
  ],
  // げんき：桜のヘアピン
  sakura: (c) => [
    head(P.flower(c, c.R * 0.18, 'ffb7cf', 'e8608f', P.at(c, -0.72, 0.6, 0.6), [0, -0.6, 0])),
    head(P.flower(c, c.R * 0.12, 'ffd3e1', 'e8608f', P.at(c, -0.5, 0.85, 0.55), [0, -0.4, 0.4])),
  ],
  // のんびり：耳にかけた鉛筆・赤い髪ゴム
  leo: (c) => [
    head(P.pencil(c, -1)),
    head(P.mesh(c, new c.THREE.TorusGeometry(c.R * 0.12, c.R * 0.05, 8, 18), 'd9534f', P.at(c, 0.85, -0.2, -0.55), [0, 1.2, 0])),
  ],
  // ものしり：ニット帽の本のピン・めがね
  mari: (c) => [head(P.knitHat(c, 'e8892e', '2f6aa0')), head(P.glasses(c, '6a3a2a')), neck(P.scarf(c, 'f2b04a'))],
  // いたずら：キャップ・ヘッドホン
  tom: (c) => {
    const T = c.THREE, R = c.R;
    const crown = P.mesh(c, new T.SphereGeometry(R * 1.1, 28, 14, 0, Math.PI * 2, 0, Math.PI * 0.5), 'd9534f', P.at(c, 0, 0.42, -0.05));
    const brim = P.mesh(c, new T.CylinderGeometry(R * 0.65, R * 0.65, R * 0.05, 24, 1, false, -Math.PI / 2, Math.PI), 'd9534f', P.at(c, 0, 0.46, 0.78), [0.1, 0, 0]);
    const logo = P.mesh(c, new T.BoxGeometry(R * 0.3, R * 0.3, R * 0.03), 'ffffff', P.at(c, 0, 0.9, 0.86), [-0.6, 0, 0]);
    const band = P.mesh(c, new T.TorusGeometry(c.shoulderX * 0.45, R * 0.06, 8, 30, Math.PI), '2b2622', c.neck.clone().add(new T.Vector3(0, -R * 0.1, 0)), [Math.PI / 2, 0, 0]);
    const cups = [-1, 1].map((s) => P.mesh(c, new T.CylinderGeometry(R * 0.22, R * 0.22, R * 0.14, 18), 'd9534f', c.neck.clone().add(new T.Vector3(s * c.shoulderX * 0.45, -R * 0.1, R * 0.15)), [0, 0, Math.PI / 2]));
    return [head(crown), head(brim), head(logo), neck(band), ...cups.map(neck)];
  },
  // げんき：青いリボン・青いマフラー
  emma: (c) => [
    head(P.ribbon(c, c.R * 0.3, '3f7fc4', P.at(c, 0.0, 1.0, -0.55), [0.3, 0, 0])),
    neck(P.scarf(c, '3f7fc4', '2f63a0')),
  ],
  // しっかり：コック帽・ほっぺの小麦粉
  oliver: (c) => {
    const T = c.THREE, R = c.R;
    const band = P.mesh(c, new T.CylinderGeometry(R * 1.02, R * 1.02, R * 0.4, 28, 1, true), 'ffffff', P.at(c, 0, 1.0, -0.02), [0, 0, 0], { side: T.DoubleSide });
    const puffs = [];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      puffs.push(P.mesh(c, new T.SphereGeometry(R * 0.55, 14, 10), 'ffffff', P.at(c, Math.cos(a) * 0.55, 1.7, Math.sin(a) * 0.55 - 0.02)));
    }
    puffs.push(P.mesh(c, new T.SphereGeometry(R * 0.6, 14, 10), 'ffffff', P.at(c, 0, 1.85, 0)));
    const flour = P.mesh(c, new T.SphereGeometry(R * 0.12, 10, 8), 'fffaf0', P.face(c, -1.5, -1.2, 0.02));
    flour.scale.set(1.3, 0.6, 0.3);
    return [head(band), ...puffs.map(head), head(flour)];
  },
  // ものしり：月のヘアピン・星のイヤリング・セーラーえり
  luna: (c) => {
    const T = c.THREE, R = c.R;
    const moon = P.mesh(c, new T.TorusGeometry(R * 0.16, R * 0.06, 8, 20, Math.PI * 1.3), 'f6c945', P.at(c, 0.72, 0.55, 0.6), [0, 0.6, 0.6]);
    const stars = [-1, 1].map((s) => P.star(c, R * 0.09, 'f6c945', P.at(c, s * 0.99, -0.5, 0.05), [0, s * Math.PI / 2, 0]));
    const collar = P.mesh(c, new T.CylinderGeometry(c.shoulderX * 0.55, c.shoulderX * 0.85, R * 0.08, 4, 1), '2f4270', c.chest.clone().add(new T.Vector3(0, R * 0.25, -R * 0.1)), [0, Math.PI / 4, 0]);
    const tie = P.ribbon(c, R * 0.2, 'd9534f', c.neck.clone().add(new T.Vector3(0, -R * 0.35, R * 0.45)));
    return [head(moon), ...stars.map(head), chest(collar), neck(tie)];
  },
  // いたずら：髪の葉っぱ・鼻のばんそうこう
  finn: (c) => [
    head(P.leaf(c, c.R * 0.26, '7ab648', P.at(c, 0.62, 0.82, 0.35), [0.3, 0, -0.9])),
    head(P.bandage(c, c.R * 0.34, 'fbf3e6', P.face(c, 0, -1.3, 0.1), [0, 0, 0.1])),
    chest(P.mesh(c, new c.THREE.BoxGeometry(c.R * 0.12, c.shoulderX * 2.4, c.R * 0.05), '6a4a2a', c.chest.clone().add(new c.THREE.Vector3(0, -c.R * 0.3, c.R * 0.55)), [0, 0, -0.75])),
  ],
};
