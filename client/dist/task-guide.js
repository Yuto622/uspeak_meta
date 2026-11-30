// 光の道：左の カードの いちばん 上の タスクへ、足もとから 光の つぶを 流す（Fable III・Roblox の Beam と 同じ 考え）。
// 行き先は 部屋が 決めて 送る（tasks:state の go = { island, spot? }）。ここは 見せるだけ。
//
// 出す とき（docs の 調べもの：道しるべは「なれたら いらなく なる」のが よい・出しすぎると じゃま）：
//   1 章（はじめの 10こ）は いつも。2 章からは いちばん 上の タスクが 30 秒 すすまない ときだけ。
//   カードの「🧭 みちを けす」で 消せる（この 端末に 覚える）。「🧭 みちを 出す」で すぐ 出る。
// 道は メインの島の 道（main_island.json の roads）に そって まがる。ほかの 島が 行き先なら
// 「しまの ちず」の ボタンを 光らせる（島へは とぶので 道は 引けない）。
import * as THREE from './three.module.js';
import { MAIN_FILE } from './main-layout.js';   // メインの島の データ（配置 v1／v2）

const KEY = 'uspeak-task-guide-v1';
const STUCK_MS = 30000;
const GAP = 1.7;             // つぶの 間かく（m）
const MAX = 150;
const ARRIVE = 3;            // ここまで 来たら 道は 消す（光の柱は のこる）

export function createTaskGuide({ scene, player, rpg }) {
  let enabled = true;
  try { enabled = localStorage.getItem(KEY) !== 'off'; } catch { /* private mode */ }
  let data = null;
  let stamp = performance.now();
  let lastKey = '';
  let forced = false;
  let beaconOn = '';
  let route = [];
  let routeAt = 0;
  let isle = null;              // { roads, hills, spots: Map }

  fetch(MAIN_FILE).then((r) => r.json()).then((j) => {
    const i = j.island;
    isle = { roads: i.roads || [], hills: i.hills || [], dock: i.dock || null, spots: new Map(i.spots.map((s) => [s.id, { x: s.x, z: s.z }])) };
  }).catch(() => {});

  // 矢じるし（＞）。子どもには まるより「どっちへ」が 分かる。まわりに やわらかい 光の わ。
  const chevron = new THREE.Shape();
  chevron.moveTo(-0.42, -0.3); chevron.lineTo(0, 0.18); chevron.lineTo(0.42, -0.3);
  chevron.lineTo(0.42, -0.06); chevron.lineTo(0, 0.42); chevron.lineTo(-0.42, -0.06); chevron.closePath();
  const geo = new THREE.ShapeGeometry(chevron).rotateX(Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({ color: 0xffc928, transparent: true, opacity: 1, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
  const dots = new THREE.InstancedMesh(geo, mat, MAX);
  const haloGeo = new THREE.CircleGeometry(0.55, 20).rotateX(-Math.PI / 2);
  const haloMat = new THREE.MeshBasicMaterial({ color: 0xfff2a8, transparent: true, opacity: 0.2, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending });
  const halo = new THREE.InstancedMesh(haloGeo, haloMat, MAX);
  for (const mesh of [dots, halo]) {
    mesh.count = 0;
    mesh.frustumCulled = false;
    mesh.renderOrder = 3;
    mesh.visible = false;
    scene.add(mesh);
  }
  const UP = new THREE.Vector3(0, 1, 0);
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const v = new THREE.Vector3();
  const sc = new THREE.Vector3();

  const first = () => data?.tasks?.[0] || null;
  const go = () => first()?.go || null;

  // 出すか どうか（カードの ボタンの 文も これで きまる）。
  function wanted() {
    if (!enabled || !go()) return false;
    if (forced || (data?.chapter?.n || 1) <= 1) return true;
    return performance.now() - stamp > STUCK_MS;
  }

  // ---- 道の 形（メインの島の 中の 座標） -------------------------------------
  const lift = (x, z) => {
    let h = 0;
    for (const hill of isle?.hills || []) {
      const d = Math.hypot(x - hill.x, z - hill.z) / hill.r;
      if (d < 1) h = Math.max(h, Math.cos(d * Math.PI / 2) * 2.2);
    }
    return Math.round(h * 2) / 2;
  };
  const onRoad = (p) => {
    let best = null;
    for (const r of isle?.roads || []) {
      const pt = r.z !== undefined
        ? { x: Math.max(Math.min(r.x0, r.x1), Math.min(Math.max(r.x0, r.x1), p.x)), z: r.z }
        : { x: r.x, z: Math.max(Math.min(r.z0, r.z1), Math.min(Math.max(r.z0, r.z1), p.z)) };
      const d = Math.hypot(pt.x - p.x, pt.z - p.z);
      if (!best || d < best.d) best = { road: r, pt, d };
    }
    return best;
  };
  const cross = (a, b) => {
    const h = a.z !== undefined ? a : b.z !== undefined ? b : null;
    const w = a.x !== undefined && a.z === undefined ? a : b.x !== undefined && b.z === undefined ? b : null;
    return h && w ? { x: w.x, z: h.z } : null;
  };
  function plan(P, T) {
    const straight = Math.hypot(T.x - P.x, T.z - P.z);
    if (straight < 9 || !isle?.roads?.length) return [P, T];
    const a = onRoad(P); const b = onRoad(T);
    if (!a || !b) return [P, T];
    let pts = [P, a.pt];
    if (a.road !== b.road) { const i = cross(a.road, b.road); if (i) pts.push(i); }
    pts.push(b.pt, T);
    pts = pts.filter((p, i) => i === 0 || Math.hypot(p.x - pts[i - 1].x, p.z - pts[i - 1].z) > 0.6);
    // 道を まわるのが まっすぐの 3 倍より 長いなら、まっすぐ（島の 中は 歩ける）。
    let len = 0; for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
    return len > straight * 3 ? [P, T] : pts;
  }

  function setBeacon(spot, at = null) {
    if (beaconOn === spot) return;
    beaconOn = spot;
    try { rpg.main?.setTarget?.(spot || '', at); } catch { /* the island is still building */ }
  }
  // 画面の ボタンを おす タスク（go.ui）：道の かわりに その ボタンを 光らせる。名前は 部屋の engine.js の GO_RULES と そろえる。
  const UI = {
    worldmap: '#mapbtn, #flight-button, #rail-toggle', wordbook: '#journal', fishdex: '.fw-dexdock, #fishing-button, .pc-menu-toggle', fishing: '#fishing-button, .pc-menu-toggle',
    bag: '#hunger', ranking: '#rank-button, .pc-menu-toggle', dash: '#record-button, #me-button', buddy: '#rpg-buddy-button, #rpg-seek, .pc-menu-toggle',
  };
  let uiOn = '';
  function glowUi(name) {
    if (name === uiOn) return;
    if (uiOn) for (const el of document.querySelectorAll(UI[uiOn] || 'x-none')) el.classList.remove('task-glow');
    uiOn = name || '';
    if (uiOn) for (const el of document.querySelectorAll(UI[uiOn] || 'x-none')) el.classList.add('task-glow');
  }
  function glowMap(on) {
    if (uiOn === 'worldmap') return;
    for (const el of document.querySelectorAll('#flight-button, #mapbtn, #rail-toggle')) el.classList.toggle('task-glow', on);
  }

  function hide() { dots.visible = halo.visible = false; dots.count = halo.count = 0; route = []; }

  // じどうで あるく（2026-11：「歩き方が わからない 子も いる。ボタンを おせば とことこ 歩いて くれる」）。
  // 光の 道の つぎの 角へ むかう 向きを 返すだけ（歩かせるのは game.js＝当たり判定も いつもの まま）。
  // 自分で うごかす・ついた・道が きえた・3 秒 すすまない で 止まる。ほかの 島が 行き先なら ひこうきで とぶ。
  let auto = false; let autoAt = { x: 0, z: 0, t: 0 }; let arrived = null;
  let closeBy = false;          // 行き先の すぐ そば（道は 消えて いる）＝ ついた
  let pending = null;           // とんで いる あいだ おぼえて おく「ついたら 歩く」
  let routeO = { x: 0, z: 0 };  // いまの 道の 原点（メインの島は 島の 位置、ほかの 島は 世界の 座標）
  let isleOn = '';              // 光の柱を 立てた ほかの 島
  // ほかの 島での 行き先：タスクの 場所、なければ その 島の はじめの 建物（世界の 座標）。
  function isleSpot(here, g) {
    if (!g || here !== g.island || here === 'main' || here === 'willow') return null;
    const d = rpg[here]?.data; const s = d?.spots && (d.spots.find((x) => x.id === g.spot) || d.spots[0]);
    return s && Number.isFinite(d.x + s.x) ? { x: d.x + s.x, z: d.z + s.z, id: s.id } : null;
  }
  function setIsleBeacon(here, id) {
    const key = id ? `${here}:${id}` : '';
    if (key === isleOn) return;
    // おつかい島・ぼくじょう島は じぶんで 光の柱を うごかす（とりあわない）。
    if (isleOn) { try { rpg[isleOn.split(':')[0]]?.setTarget?.(''); } catch { /* 島が まだ ない */ } }
    isleOn = (here === 'errand' || here === 'farm') ? '' : key;
    if (isleOn) { try { rpg[here]?.setTarget?.(id); } catch { /* 島が まだ ない */ } }
  }
  function stopWalk() { auto = false; }
  function walk() {
    if (auto) { stopWalk(); return 'stop'; }
    const g = go(); const here = rpg.state?.current;
    if (!g) return 'none';
    // ボタンを おす タスク：かわりに おして あげる（見えて いる さいしょの 1 つ）。
    if (g.ui) { const el = [...document.querySelectorAll(UI[g.ui] || 'x-none')].find((e) => e.getClientRects().length); el?.click(); return 'ui'; }
    const neighbours = (g.island === 'willow' && here === 'main') || (g.island === 'main' && here === 'willow');
    // ほかの 島：ひこうきで とび、ついたら そのまま 入口まで 歩く（40 秒 まつ）。
    if (g.island !== here && !neighbours) { try { rpg.fly?.(g.island); pending = { island: g.island, until: performance.now() + 40000 }; } catch { /* 行けない 島 */ } return 'fly'; }
    if (here !== 'main' && !isleSpot(here, g)) return 'none';
    enabled = true; forced = true; auto = true; autoAt = { x: player.position.x, z: player.position.z, t: performance.now() };
    return 'walk';
  }
  function steer() {
    if (!auto) return null;
    // 画面が ひらいた（つりば・お店に ついた）・家に 入った ＝ ついた。
    if (document.querySelector('dialog[open]') || rpg.insideBuilding || rpg.interiorScene) { auto = false; return null; }
    if (rpg.state?.mode === 'flight') return null;
    // 道が まだ 引けて いない（おした ばかり・島を 読んで いる）：すこし 待つ。「ついたよ」とは 言わない。
    if (route.length < 2) { if (closeBy) { auto = false; arrived?.(); } else if (performance.now() - autoAt.t > 6000) auto = false; return null; }
    const o = routeO;
    const P = { x: player.position.x - o.x, z: player.position.z - o.z };
    // つぎの 角。近ければ その つぎ。
    let i = 1; while (i < route.length - 1 && Math.hypot(route[i].x - P.x, route[i].z - P.z) < 1.2) i += 1;
    const T = route[i]; const d = Math.hypot(T.x - P.x, T.z - P.z);
    // じどうで あるく ときは 戸口の まん前まで（3 m 手前で 止まると お店の 画面が ひらかない ことが あった）。
    if (i === route.length - 1 && d < 1.4) { auto = false; arrived?.(); return null; }
    const now = performance.now();
    if (Math.hypot(player.position.x - autoAt.x, player.position.z - autoAt.z) > 0.6) autoAt = { x: player.position.x, z: player.position.z, t: now };
    const stuck = now - autoAt.t;
    let ux = (T.x - P.x) / (d || 1); let uz = (T.z - P.z) / (d || 1);
    // 引っかかった：まず よこに よける（1.2 秒ごとに 右・左）。それでも 4.5 秒 すすまなければ、つぎの 角まで はこぶ
    //（かならず つく ことの ほうが、歩く 見た目より 大事：歩けない 子の ための ボタン）。
    if (stuck > 4500) { player.position.x = T.x + o.x; player.position.z = T.z + o.z; autoAt = { x: player.position.x, z: player.position.z, t: now }; return null; }
    if (stuck > 900) { const side = Math.floor(stuck / 1200) % 2 ? 1 : -1; const px = -uz * side; const pz = ux * side; ux = ux * 0.35 + px; uz = uz * 0.35 + pz; const l = Math.hypot(ux, uz) || 1; ux /= l; uz /= l; }
    return { x: ux, z: uz };
  }

  function update(t) {
    closeBy = false;
    const g = go();
    const show = wanted();
    glowUi(show && g?.ui ? g.ui : '');
    if (g?.ui) { setBeacon(''); setIsleBeacon('', ''); hide(); return; }
    const here = rpg.state?.current;
    const walking = rpg.state?.mode !== 'flight' && !rpg.insideBuilding && !rpg.interiorScene;
    // U-Speak島 と メインの島は 橋で つながっている：その あいだは 飛ばずに 歩く（✈ は 光らせない）。
    const neighbours = (g?.island === 'willow' && here === 'main') || (g?.island === 'main' && here === 'willow');
    glowMap(!!(show && g && g.island !== here && !neighbours && walking));
    const bridgeEnd = isle && { x: isle.dock?.x ?? 31, z: isle.dock?.z ?? 37, bridge: true };
    const onMain = here === 'main';
    const far = show && !onMain ? isleSpot(here, g) : null;
    const target = far || (show && onMain && (g?.island === 'willow' ? bridgeEnd : (g?.spot && g.island === 'main' && isle?.spots.get(g.spot))));
    setBeacon(target && !far ? (target.bridge ? 'bridge' : g.spot) : '', target?.bridge ? target : null);
    setIsleBeacon(here, far && walking ? far.id : '');
    // とんで ついた：そのまま 歩きはじめる。
    if (pending) { if (performance.now() > pending.until) pending = null; else if (here === pending.island && walking && far) { pending = null; enabled = true; forced = true; auto = true; autoAt = { x: player.position.x, z: player.position.z, t: performance.now() }; } }
    if (!target || !walking) { hide(); return; }
    const o = far ? { x: 0, z: 0 } : rpg.main.origin();
    routeO = o;
    const P = { x: player.position.x - o.x, z: player.position.z - o.z };
    if (Math.hypot(target.x - P.x, target.z - P.z) < (auto ? 1.1 : ARRIVE)) { hide(); closeBy = true; return; }
    const now = performance.now();
    if (!route.length || now - routeAt > 400) { route = far ? [P, target] : plan(P, target); routeAt = now; } else route[0] = P;
    // 線の 長さ と、つぶを ながす（行き先の ほうへ 動いて 見える）
    const segs = [];
    let total = 0;
    for (let i = 1; i < route.length; i++) { const l = Math.hypot(route[i].x - route[i - 1].x, route[i].z - route[i - 1].z); segs.push(l); total += l; }
    const shift = (t * 1.6) % GAP;
    let n = 0; let si = 0; let acc = 0;
    for (let s = 0.9 + shift; s < total - 0.8 && n < MAX; s += GAP) {
      while (si < segs.length - 1 && s > acc + segs[si]) { acc += segs[si]; si += 1; }
      const k = segs[si] ? (s - acc) / segs[si] : 0;
      const a = route[si]; const b = route[si + 1];
      const x = a.x + (b.x - a.x) * k; const z = a.z + (b.z - a.z) * k;
      // はじめと おわりは 小さく、まんなかは 光が 波うつ
      const fade = Math.min(1, (s - 0.5) / 1.2, (total - s) / 2);
      const pulse = 1.15 + 0.3 * Math.sin(s * 0.9 - t * 5);
      sc.setScalar(Math.max(0.2, fade) * pulse);
      v.set(x + o.x, (far ? 0 : lift(x, z)) + 0.4, z + o.z);
      // 矢じるしの 先（+z の 形）を 進む 向き（a → b）に むける
      q.setFromAxisAngle(UP, Math.atan2(b.x - a.x, b.z - a.z));
      m4.compose(v, q, sc);
      dots.setMatrixAt(n, m4);
      v.y -= 0.02;
      m4.compose(v, q, sc);
      halo.setMatrixAt(n, m4);
      n += 1;
    }
    dots.count = halo.count = n;
    dots.instanceMatrix.needsUpdate = halo.instanceMatrix.needsUpdate = true;
    dots.visible = halo.visible = n > 0;
  }

  return {
    set(payload) {
      data = payload || null;
      const f = first();
      const key = f ? `${f.id}:${f.have}` : '';
      if (key !== lastKey) {
        if (!f || !lastKey.startsWith(`${f.id}:`)) forced = false;
        lastKey = key; stamp = performance.now();
      }
      if (!data) { hide(); setBeacon(''); setIsleBeacon('', ''); glowMap(false); glowUi(''); }
    },
    update,
    walk, steer, stopWalk,
    get walking() { return auto; },
    set onArrive(fn) { arrived = fn; },
    get shown() { return wanted(); },
    get task() { return first(); },
    get available() { return !!go(); },
    toggle() {
      if (wanted()) { enabled = false; forced = false; } else { enabled = true; forced = true; }
      try { localStorage.setItem(KEY, enabled ? 'on' : 'off'); } catch { /* private mode */ }
    },
  };
}
