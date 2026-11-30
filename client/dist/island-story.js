// 島の ものがたり（2026-11）：「はじめの100」の 9 章を、あらしで こわれた メインの島を なおす 物語として 見せる。
// 人気ゲームの しくみ（どうぶつの森の 島の 開発・朝の 島内放送、ポケモンGO の スペシャルリサーチの 本、
// スターデューの コミュニティセンター の 完成の 演出）を まねるが、見た目と 文は U-Speak の オリジナル。
//  ・章を おえると：カメラが その 場所へ とび、キラッと 光って「こうじちゅう」→ 完成。しまの ほし ★ が 1 つ ふえる。
//    そのあと 案内人（キャプテン・マリン）が 話して、つぎの 章を おしえる。
//  ・まだの 場所は「こうじちゅう」（足場・さく・コーン・🚧 の 札）。
//  ・📖 しまの ものがたり：章ごとの 見開き（物語・いまの やること・ごほうび）。
//  ・朝の しまニュース：その 日 はじめて 入った とき、案内人が ひとこと＋つぎの 章。
// 章の 数と すすみは 部屋の タスク（task:state の chapter.n / all）。見た目の 変化は その 子の 画面だけ（あつ森の 島と 同じ）。
// 期限・カウントダウン・取りのがしは ない（子ども向けの きまり）。
import * as THREE from './three.module.js';
import { registerSign } from './sign-fit.js';

const SEEN_KEY = 'uspeak-island-story-v1';   // { seen: 見た 章の 数, news: 'YYYY-MM-DD' }

// 9 章（場所は メインの島の 中の 座標）。en が 主役・ja は 小さく（会話と 同じ）。
export const STORY = [
  { n: 1, icon: '⛩️', at: [3.5, -3], place: { en: 'Welcome Arch', ja: 'ようこその アーチ' },
    start: [{ en: 'A big storm broke our island!', ja: 'おおきな あらしで しまが こわれちゃった！' }, { en: "Let's fix it together with English!", ja: 'えいごの ちからで いっしょに なおそう！' }],
    done: { en: 'The welcome arch is back! Welcome home!', ja: 'ようこその アーチが なおった！ おかえり！' } },
  { n: 2, icon: '🏮', at: [28, 29.5], place: { en: 'Market Lights', ja: 'おみせの とおりの あかり' },
    start: [{ en: 'The market lights went out.', ja: 'おみせの とおりの あかりが きえちゃった。' }, { en: 'Shop in English and help the stalls!', ja: 'えいごで かいものして おみせを たすけよう！' }],
    done: { en: 'The market is bright again!', ja: 'おみせの とおりが あかるく なった！' } },
  { n: 3, icon: '🔤', at: [30, -26], place: { en: 'Word Street Lamps', ja: 'えいたんご とおりの かんばん' },
    start: [{ en: 'Word Street lost its signs.', ja: 'えいたんご とおりの かんばんが なくなっちゃった。' }, { en: 'Learn new words to make new signs!', ja: 'ことばを おぼえて かんばんを つくろう！' }],
    done: { en: 'New signs on Word Street!', ja: 'えいたんご とおりに かんばんが ついた！' } },
  { n: 4, icon: '💎', at: [-19, -8], place: { en: 'Gate Crystals', ja: 'ゲートの クリスタル' },
    start: [{ en: 'The gates lost their power.', ja: 'ゲートの ちからが なくなっちゃった。' }, { en: 'Visit the islands to charge them!', ja: 'いろんな しまに いって ちからを あつめよう！' }],
    done: { en: 'The gate crystals are glowing!', ja: 'ゲートの クリスタルが ひかった！' } },
  { n: 5, icon: '⛲', at: [71, 16], place: { en: 'Plaza Fountain', ja: 'ひろばの ふんすい' },
    start: [{ en: 'The plaza fountain is dry.', ja: 'ひろばの ふんすいが かれちゃった。' }, { en: 'Talk with friends to bring the water back!', ja: 'みんなと はなして みずを とりもどそう！' }],
    done: { en: 'The fountain is dancing again!', ja: 'ふんすいが また おどりだした！' } },
  { n: 6, icon: '🌷', at: [-14, 21.5], place: { en: 'Home Gardens', ja: 'いえの まわりの はなばたけ' },
    start: [{ en: "Let's plant flowers around our homes.", ja: 'いえの まわりに はなを うえよう。' }, { en: 'Live on the island and help it grow!', ja: 'しまで くらして はなを そだてよう！' }],
    done: { en: 'Flowers everywhere!', ja: 'はなが いっぱい さいた！' } },
  { n: 7, icon: '🗼', at: [47, 36], place: { en: 'Lighthouse', ja: 'とうだい' },
    start: [{ en: "Ships can't find our island at night.", ja: 'よる ふねが しまを みつけられない。' }, { en: 'Try the Eiken islands to light the lighthouse!', ja: 'えいけんの しまで ちからを ためて とうだいに あかりを！' }],
    done: { en: 'The lighthouse is shining!', ja: 'とうだいが ひかった！' } },
  { n: 8, icon: '🔔', at: [74.5, 4.2], place: { en: 'Island Bell', ja: 'しまの かね' },
    start: [{ en: 'The island bell is quiet.', ja: 'しまの かねが ならない。' }, { en: 'Come back every day and it will ring!', ja: 'まいにち きて くれたら かねが なるよ！' }],
    done: { en: 'Ding dong! The bell rings for you!', ja: 'カーン！ かねが なった！' } },
  { n: 9, icon: '🎆', at: [9, -21], big: true, place: { en: 'Island Festival', ja: 'しまの おまつり' },
    start: [{ en: "Let's get ready for the island festival!", ja: 'しまの おまつりの じゅんびを しよう！' }, { en: 'Become an island master!', ja: 'しまの マスターに なろう！' }],
    done: { en: 'Welcome to the U-Speak Festival!', ja: 'ユースピーク まつりの はじまり！' } },
];
export const STORY_COUNT = STORY.length;

// ---- 形の 部品 ----
const mats = new Map();
const mat = (c, o = {}) => { const k = c + JSON.stringify(o); if (!mats.has(k)) mats.set(k, new THREE.MeshStandardMaterial({ color: c, roughness: 0.7, ...o })); return mats.get(k); };
const glow = (c, i = 1.2) => mat(c, { emissive: c, emissiveIntensity: i, roughness: 0.4 });
function part(g, geo, m, x, y, z, ry = 0) { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.y = ry; o.castShadow = true; g.add(o); return o; }
const box = (g, w, h, d, m, x, y, z, ry = 0) => part(g, new THREE.BoxGeometry(w, h, d), m, x, y, z, ry);
const cyl = (g, rt, rb, h, m, x, y, z, seg = 14) => part(g, new THREE.CylinderGeometry(rt, rb, h, seg), m, x, y, z);
const ball = (g, r, m, x, y, z) => part(g, new THREE.SphereGeometry(r, 14, 10), m, x, y, z);

function signSprite(text) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 96;
  const x = c.getContext('2d');
  if (x?.fillText) {
    x.fillStyle = '#f2b01e'; x.beginPath(); x.roundRect?.(4, 4, 504, 88, 16); x.fill();
    x.fillStyle = '#1b1b1b'; for (let i = -1; i < 12; i++) { x.beginPath(); x.moveTo(i * 48, 92); x.lineTo(i * 48 + 24, 92); x.lineTo(i * 48 + 48, 4); x.lineTo(i * 48 + 24, 4); x.closePath(); x.globalAlpha = 0.18; x.fill(); }
    x.globalAlpha = 1; x.fillStyle = '#1b1b1b'; x.font = '800 44px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, 256, 50, 480);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true }));
  s.scale.set(4.2, 0.79, 1);
  return s;
}

// こうじちゅう：足場・しましまの さく・コーン・🚧 の 札（どの 場所も 同じ）
function construction(w = 4, h = 3.2) {
  const g = new THREE.Group();
  const pole = mat(0x8c8f93, { metalness: 0.5 }), plank = mat(0xb98450);
  for (const sx of [-w / 2, w / 2]) for (const sz of [-0.6, 0.6]) cyl(g, 0.06, 0.06, h, pole, sx, h / 2, sz, 6);
  for (const y of [h * 0.45, h * 0.9]) { box(g, w + 0.2, 0.1, 1.4, plank, 0, y, 0); box(g, w, 0.06, 0.06, pole, 0, y + 0.5, 0.6); }
  for (const [x, a] of [[-w / 4, 0.7], [w / 4, -0.7]]) { const d = box(g, w / 1.6, 0.06, 0.06, pole, x, h * 0.45 / 2, 0.62); d.rotation.z = a; }
  // しましまの さく
  for (let i = 0; i < 4; i++) { const x = -w / 2 + 0.3 + i * (w - 0.6) / 3; cyl(g, 0.05, 0.05, 0.9, mat(0xf4f1e6), x, 0.45, 1.4, 6); }
  const tape = box(g, w, 0.18, 0.04, mat(0xf2b01e), 0, 0.75, 1.4); void tape;
  for (let i = 0; i < 6; i++) box(g, 0.18, 0.18, 0.05, mat(0x1b1b1b), -w / 2 + 0.4 + i * (w - 0.8) / 5, 0.75, 1.42).rotation.z = 0.7;
  for (const x of [-w / 2 - 0.5, w / 2 + 0.5]) { const c = part(g, new THREE.ConeGeometry(0.24, 0.62, 12), mat(0xe27a2d), x, 0.31, 1.3); c.castShadow = false; box(g, 0.48, 0.05, 0.48, mat(0xe27a2d), x, 0.025, 1.3); }
  const s = signSprite('🚧 こうじちゅう'); s.position.set(0, h + 0.7, 0.6); g.add(s); registerSign(s);
  return g;
}

// 大きな 工事（2026-11：BLOCKWILD の 入口が ゲートの 列へ うつって あいた 柵の 土地）。
// タワークレーン（うでが ゆっくり まわる・荷が ゆれる）・2 かいだての 足場・ミキサー車（ドラムが まわる）・ショベル・資材・
// 回転灯・「なにが できるかな？」の 大かんばん。何が できるかは ひみつ（しょう 9 の おまつり会場）。
function bigSite() {
  const g = new THREE.Group();
  const yellow = mat(0xf2b01e, { roughness: 0.5 }), steel = mat(0x8c8f93, { metalness: 0.5 }), dark = mat(0x2b2b30), plank = mat(0xb98450), concrete = mat(0xb8b4aa), orange = mat(0xe27a2d);
  box(g, 7, 0.4, 5, concrete, -1, 0.2, 0.5);
  for (let i = 0; i < 6; i++) for (let k = 0; k < 4; k++) cyl(g, 0.04, 0.04, 1.4, mat(0x8a4b2a), -3.8 + i * 1.1, 1.1, -1.2 + k * 1.1, 5);
  const W = 6, H = 5.2, sx = -1, sz = -1.6;
  for (const x of [-W / 2, 0, W / 2]) for (const z of [-0.6, 0.6]) cyl(g, 0.07, 0.07, H, steel, sx + x, H / 2, sz + z, 6);
  for (const y of [1.8, 3.6, 5.1]) { box(g, W + 0.3, 0.1, 1.5, plank, sx, y, sz); box(g, W, 0.06, 0.06, yellow, sx, y + 0.55, sz + 0.65); }
  const net = new THREE.Mesh(new THREE.PlaneGeometry(W, H - 0.4), new THREE.MeshStandardMaterial({ color: 0x3f8f5a, transparent: true, opacity: 0.45, side: THREE.DoubleSide })); net.position.set(sx, H / 2 + 0.2, sz - 0.75); g.add(net);
  const cx = 4.2, cz = -2.6, mastH = 11;
  box(g, 1.4, 0.4, 1.4, concrete, cx, 0.2, cz);
  for (const [a, b] of [[-0.35, -0.35], [0.35, -0.35], [-0.35, 0.35], [0.35, 0.35]]) cyl(g, 0.06, 0.06, mastH, yellow, cx + a, mastH / 2, cz + b, 6);
  for (let y = 0.6; y < mastH; y += 1) { box(g, 0.75, 0.05, 0.05, yellow, cx, y, cz - 0.35); box(g, 0.75, 0.05, 0.05, yellow, cx, y, cz + 0.35); const d1 = box(g, 1.0, 0.04, 0.04, yellow, cx, y + 0.5, cz - 0.35); d1.rotation.z = 0.9; }
  const top = new THREE.Group(); top.position.set(cx, mastH, cz); g.add(top); top.userData.crane = true;
  box(top, 1.0, 0.9, 1.0, yellow, 0, 0.45, 0);
  box(top, 0.7, 0.5, 0.05, mat(0x9fd3ff, { roughness: 0.1 }), 0, 0.55, 0.52);
  box(top, 9, 0.35, 0.5, yellow, -3.4, 1.1, 0);
  box(top, 3, 0.35, 0.5, yellow, 2.4, 1.1, 0);
  box(top, 1.2, 1.0, 1.0, mat(0x6a6e74), 3.4, 0.6, 0);
  box(top, 0.3, 1.8, 0.3, yellow, 0, 2.0, 0);
  const hook = new THREE.Group(); hook.position.set(-6.5, 1.0, 0); top.add(hook); hook.userData.swing = true;
  cyl(hook, 0.025, 0.025, 4.2, dark, 0, -2.1, 0, 5);
  box(hook, 1.4, 0.6, 0.9, mat(0xd9483b), 0, -4.5, 0);
  for (let i = 0; i < 3; i++) box(hook, 1.5, 0.12, 0.12, plank, 0, -4.1, -0.3 + i * 0.3);
  const lamp = ball(top, 0.15, glow(0xff3b30, 2), -7.8, 1.35, 0); lamp.userData.blink = 0;
  const mx = -5.2, mz = 3.2;
  box(g, 3.2, 0.9, 1.5, mat(0xf4f1ea), mx, 0.85, mz); box(g, 1.1, 1.0, 1.4, mat(0x3f6f8f), mx + 2.0, 1.25, mz);
  box(g, 0.6, 0.5, 1.3, mat(0x9fd3ff, { roughness: 0.1 }), mx + 2.3, 1.5, mz);
  for (const wx of [-1, 0.2, 2]) for (const wz of [-0.8, 0.8]) { const w = cyl(g, 0.38, 0.38, 0.3, dark, mx + wx, 0.38, mz + wz, 12); w.rotation.x = Math.PI / 2; }
  const drum = new THREE.Group(); drum.position.set(mx - 0.3, 1.95, mz); drum.rotation.z = 1.25; g.add(drum);
  const spin = new THREE.Group(); drum.add(spin); spin.userData.drum = true;
  cyl(spin, 0.5, 0.85, 2.4, orange, 0, 0, 0, 14);
  for (let i = 0; i < 4; i++) { const st = box(spin, 0.12, 2.2, 0.06, mat(0xf4f1ea), Math.cos(i * Math.PI / 2) * 0.72, 0, Math.sin(i * Math.PI / 2) * 0.72); st.rotation.y = i * Math.PI / 2; }
  const ex = 3.2, ez = 3.0;
  box(g, 2.2, 0.5, 1.6, dark, ex, 0.3, ez); box(g, 1.8, 1.0, 1.4, yellow, ex, 1.05, ez); box(g, 0.8, 0.8, 0.9, mat(0x9fd3ff, { roughness: 0.1 }), ex + 0.4, 1.7, ez);
  const arm = new THREE.Group(); arm.position.set(ex - 0.8, 1.4, ez); g.add(arm); arm.userData.arm = true;
  const a1 = box(arm, 2.2, 0.3, 0.3, yellow, -1.0, 0.6, 0); a1.rotation.z = -0.55; const a2 = box(arm, 1.6, 0.25, 0.25, yellow, -2.1, 0.4, 0); a2.rotation.z = 0.9;
  box(arm, 0.6, 0.5, 0.7, steel, -2.5, -0.3, 0);
  for (let i = 0; i < 9; i++) box(g, 0.5, 0.25, 0.25, mat(0xb5603a), -5.6 + (i % 3) * 0.52, 0.13 + Math.floor(i / 3) * 0.26, -3.6);
  for (let i = 0; i < 5; i++) { const p = cyl(g, 0.16, 0.16, 3, steel, -2.5, 0.18 + (i % 2) * 0.28, -4.3 + (i - 2) * 0.33, 10); p.rotation.z = Math.PI / 2; }
  for (const [x, z] of [[-6.4, -0.6], [-6.4, 1.2], [6.2, 0.6], [6.2, -0.8]]) { part(g, new THREE.ConeGeometry(0.26, 0.7, 12), orange, x, 0.35, z); box(g, 0.5, 0.05, 0.5, orange, x, 0.025, z); }
  for (const x of [-6.4, 6.2]) { box(g, 0.2, 1.4, 0.2, steel, x, 0.7, 4.6); const l = ball(g, 0.2, glow(0xffa21a, 2), x, 1.55, 4.6); l.userData.blink = x > 0 ? 0.5 : 0; }
  const bc = document.createElement('canvas'); bc.width = 768; bc.height = 384; const x2 = bc.getContext('2d');
  if (x2?.fillText) {
    x2.fillStyle = '#1b3a2f'; x2.fillRect(0, 0, 768, 384); x2.fillStyle = '#f2b01e'; x2.fillRect(0, 0, 768, 70); x2.fillRect(0, 314, 768, 70);
    x2.fillStyle = '#1b1b1b';
    for (let i = -2; i < 18; i++) { x2.beginPath(); x2.moveTo(i * 48, 70); x2.lineTo(i * 48 + 24, 70); x2.lineTo(i * 48 + 48, 0); x2.lineTo(i * 48 + 24, 0); x2.fill(); x2.beginPath(); x2.moveTo(i * 48, 384); x2.lineTo(i * 48 + 24, 384); x2.lineTo(i * 48 + 48, 314); x2.lineTo(i * 48 + 24, 314); x2.fill(); }
    x2.fillStyle = '#fff4d6'; x2.textAlign = 'center'; x2.textBaseline = 'middle'; x2.font = '900 64px sans-serif'; x2.fillText('\u{1F6A7} ひみつの こうじ', 384, 150, 720);
    x2.fillStyle = '#ffb066'; x2.font = '800 50px sans-serif'; x2.fillText('なにが できるかな？', 384, 240, 720);
  }
  const bt = new THREE.CanvasTexture(bc); bt.colorSpace = THREE.SRGBColorSpace;
  const board = new THREE.Mesh(new THREE.PlaneGeometry(6, 3), new THREE.MeshStandardMaterial({ map: bt, roughness: 0.8 })); board.position.set(0, 3.0, 5.12); g.add(board);
  for (const x of [-2.6, 2.6]) box(g, 0.2, 4.4, 0.2, plank, x, 2.2, 5.0);
  box(g, 6.1, 3.1, 0.08, dark, 0, 3.0, 5.05);
  return g;
}
function animateSite(g, t) {
  // うごく ものの 一覧は 1 回だけ 作る（まいフレーム 全部を たどらない）
  const list = g.userData.moving ||= (() => { const a = []; g.traverse((o) => { const u = o.userData; if (u.crane || u.swing || u.drum || u.arm || u.blink !== undefined) a.push(o); }); return a; })();
  list.forEach((o) => {
    if (o.userData.crane) o.rotation.y = Math.sin(t * 0.18) * 1.1;
    if (o.userData.swing) o.rotation.x = Math.sin(t * 1.3) * 0.08;
    if (o.userData.drum) o.rotation.y = t * 2.2;
    if (o.userData.arm) o.rotation.z = Math.sin(t * 0.7) * 0.25;
    if (o.userData.blink !== undefined) o.visible = ((t + o.userData.blink) % 1) < 0.55;
  });
}

// ---- 完成した 形（章ごと）----
const BUILT = {
  1(g) { // ようこその アーチ
    const wood = mat(0x8a5a34), red = mat(0xd9483b);
    for (const x of [-2.6, 2.6]) { cyl(g, 0.22, 0.26, 4.2, wood, x, 2.1, 0); ball(g, 0.3, glow(0xffd36a, 0.8), x, 4.45, 0); }
    const top = part(g, new THREE.TorusGeometry(2.6, 0.18, 10, 32, Math.PI), red, 0, 4.1, 0); top.rotation.z = 0;
    box(g, 3.6, 0.8, 0.14, mat(0xfff4d6), 0, 3.4, 0.05);
    const s = signSprite('WELCOME  ようこそ'); s.material.map.needsUpdate = true; s.position.set(0, 3.4, 0.2); s.scale.set(3.4, 0.64, 1); g.add(s);
    for (let i = 0; i < 9; i++) { const a = Math.PI * (i + 0.5) / 9; ball(g, 0.14, glow([0xff6f91, 0xffd36a, 0x8ff0c8][i % 3], 1), Math.cos(a) * 2.6, 4.1 + Math.sin(a) * 2.6, 0.2); }
  },
  2(g) { // おみせの とおりの あかり：柱と ちょうちんの ひも
    const wood = mat(0x7a5230);
    const xs = [-13, -6.5, 0, 6.5, 13];
    for (const x of xs) cyl(g, 0.1, 0.12, 3.4, wood, x, 1.7, 0, 8);
    for (let k = 0; k < xs.length - 1; k++) for (let i = 1; i < 6; i++) {
      const u = i / 6, x = xs[k] + (xs[k + 1] - xs[k]) * u, y = 3.3 - Math.sin(u * Math.PI) * 0.6;
      const l = part(g, new THREE.CapsuleGeometry(0.16, 0.18, 4, 10), glow([0xff7a4a, 0xffd36a, 0xff6f91][(k + i) % 3], 1.1), x, y - 0.3, 0); l.castShadow = false;
    }
  },
  3(g) { // えいたんご とおりの かんばん（ABC の 札の 街灯）
    const metal = mat(0x2f3a40, { metalness: 0.6 });
    [-15, -5, 5, 15].forEach((x, i) => {
      cyl(g, 0.09, 0.12, 3.6, metal, x, 1.8, 0, 8);
      box(g, 0.9, 0.08, 0.08, metal, x + 0.45, 3.5, 0);
      ball(g, 0.22, glow(0xffe2a0, 1.2), x, 3.75, 0);
      box(g, 1.1, 0.7, 0.08, mat(['#e27a2d', '#3f6f8f', '#5aa572', '#c9643c'].map((c) => parseInt(c.slice(1), 16))[i]), x + 0.9, 3.05, 0);
      const s = signSprite(['ABC', 'WORDS', 'READ', 'SPELL'][i]); s.position.set(x + 0.9, 3.05, 0.08); s.scale.set(1.1, 0.21, 1); g.add(s);
    });
  },
  4(g) { // ゲートの クリスタル
    for (const z of [-11, 0, 11]) {
      cyl(g, 0.5, 0.7, 0.5, mat(0x6f6a66), 0, 0.25, z, 10);
      const c = part(g, new THREE.OctahedronGeometry(0.55, 0), glow(0x8ff0e8, 1.6), 0, 1.6, z); c.scale.set(1, 1.8, 1); c.userData.spin = true;
      const r = part(g, new THREE.TorusGeometry(0.9, 0.05, 6, 24), glow(0xc9a8ff, 1.3), 0, 1.6, z); r.rotation.x = Math.PI / 2; r.userData.spin = true;
    }
  },
  5(g) { // ふんすいの まわりの 水の アーチと はな
    for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; ball(g, 0.28, mat([0xff6f91, 0xffd36a, 0xffffff][i % 3]), Math.cos(a) * 4.4, 0.25, Math.sin(a) * 4.4); }
    const n = 180; const pos = new Float32Array(n * 3);
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const pts = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0x9fe0ff, size: 0.16, transparent: true, opacity: 0.85, depthWrite: false }));
    pts.userData.water = { n, pos }; g.add(pts);
  },
  6(g) { // はなばたけ（いえの みちの 左右）
    for (const x of [-4, 4]) {
      box(g, 5.5, 0.3, 1.6, mat(0x7a5230), x, 0.15, 0);
      box(g, 5.3, 0.08, 1.4, mat(0x5a3d24), x, 0.32, 0);
      for (let i = 0; i < 14; i++) { const fx = x - 2.4 + (i % 7) * 0.8, fz = i < 7 ? -0.35 : 0.35; cyl(g, 0.025, 0.025, 0.5, mat(0x3f8a3a), fx, 0.55, fz, 5); ball(g, 0.16, mat([0xff6f91, 0xffd36a, 0xc9a8ff, 0xff7a4a, 0xffffff][i % 5]), fx, 0.84, fz); }
    }
  },
  7(g) { // とうだい
    const white = mat(0xf4f1e6), red = mat(0xd9483b);
    cyl(g, 1.6, 1.8, 0.6, mat(0x8c8f93), 0, 0.3, 0, 16);
    for (let i = 0; i < 4; i++) cyl(g, 1.15 - i * 0.12, 1.25 - i * 0.12, 1.8, i % 2 ? red : white, 0, 1.5 + i * 1.8, 0, 16);
    cyl(g, 0.9, 0.9, 0.2, mat(0x2f3a40), 0, 8.2, 0, 16);
    const lamp = ball(g, 0.55, glow(0xfff1a8, 2.2), 0, 8.8, 0); lamp.castShadow = false;
    part(g, new THREE.ConeGeometry(0.95, 0.9, 16), red, 0, 9.65, 0);
    const beam = part(g, new THREE.ConeGeometry(1.6, 9, 20, 1, true), new THREE.MeshBasicMaterial({ color: 0xfff1a8, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide }), 4.5, 8.8, 0);
    beam.rotation.z = Math.PI / 2; beam.castShadow = false; beam.userData.beam = true;
  },
  8(g) { // しまの かね（金の かねの やぐら）
    const wood = mat(0x7a5230);
    for (const x of [-1.2, 1.2]) cyl(g, 0.14, 0.16, 4, wood, x, 2, 0, 8);
    box(g, 3.2, 0.25, 0.9, mat(0x5a3d24), 0, 4.1, 0);
    part(g, new THREE.ConeGeometry(2.0, 1.0, 4), mat(0xb5483b), 0, 4.75, 0, Math.PI / 4);
    const bell = part(g, new THREE.CylinderGeometry(0.35, 0.75, 1.1, 18, 1, true), mat(0xd6b25e, { metalness: 0.8, roughness: 0.25, side: THREE.DoubleSide }), 0, 3.35, 0);
    bell.userData.bell = true;
  },
  9(g) { // おまつり：ちょうちん・ふうせん・はなび
    for (const [x, z] of [[-6, -5], [6, -5], [-6, 5], [6, 5]]) { cyl(g, 0.08, 0.1, 4.2, mat(0x7a5230), x, 2.1, z, 8); }
    for (const [a, b] of [[[-6, -5], [6, -5]], [[-6, 5], [6, 5]], [[-6, -5], [-6, 5]], [[6, -5], [6, 5]]]) for (let i = 1; i < 7; i++) {
      const u = i / 7; const l = part(g, new THREE.SphereGeometry(0.2, 10, 8), glow([0xff6f91, 0xffd36a, 0x8ff0c8, 0xff7a4a][i % 4], 1.2), a[0] + (b[0] - a[0]) * u, 4.0 - Math.sin(u * Math.PI) * 0.5, a[1] + (b[1] - a[1]) * u); l.castShadow = false;
    }
    for (let i = 0; i < 6; i++) { const x = -4.5 + i * 1.8; cyl(g, 0.008, 0.008, 2.4, mat(0xffffff), x, 2.2 + (i % 2) * 0.3, -6.3, 4); const b = ball(g, 0.38, mat([0xff6f91, 0xffd36a, 0x8ff0c8, 0xc9a8ff, 0xff7a4a, 0x6fb7ff][i]), x, 3.6 + (i % 2) * 0.3, -6.3); b.scale.y = 1.2; b.userData.bob = i; }
    const s = signSprite('🎉 U-SPEAK まつり'); s.position.set(0, 4.8, -5); g.add(s);
    const n = 240; const pos = new Float32Array(n * 3); const col = new Float32Array(n * 3);
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const fw = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.32, vertexColors: true, transparent: true, opacity: 0.95, depthWrite: false }));
    fw.userData.fireworks = { n, pos, col }; g.add(fw);
  },
};

// ---- きらきら（完成の 演出）----
function sparkle(parent, x, y, z) {
  const n = 120; const pos = new Float32Array(n * 3); const vel = [];
  for (let i = 0; i < n; i++) { pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z; const a = Math.random() * Math.PI * 2, u = Math.random() * 2 - 1, s = 3 + Math.random() * 4; vel.push([Math.cos(a) * Math.sqrt(1 - u * u) * s, Math.abs(u) * s + 2, Math.sin(a) * Math.sqrt(1 - u * u) * s]); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const p = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xffe08a, size: 0.35, transparent: true, depthWrite: false }));
  p.userData.burst = { vel, age: 0 }; parent.add(p); return p;
}

export function createIslandStory({ scene, rpg, player, talk = null, toast = () => {}, onOpenBook = null }) {
  const sites = new Map();   // n → { root, before, after }
  let built = false, island = null;
  let data = null;            // さいごに とどいた タスクの ようす
  let done = null;            // おえた 章の 数（わからない あいだは null）
  let saved = { seen: -1, news: '' };
  try { saved = { ...saved, ...JSON.parse(localStorage.getItem(SEEN_KEY) || '{}') }; } catch { /* private */ }
  const save = () => { try { localStorage.setItem(SEEN_KEY, JSON.stringify(saved)); } catch { /* private */ } };
  const queue = [];           // まだ 見せて いない 完成
  let cut = null;             // いまの 演出
  let newsShown = false;
  const bursts = [];

  function build() {
    island = rpg?.main;
    if (!island?.origin || !island.data) return;
    const o = island.origin();
    for (const ch of STORY) {
      const root = new THREE.Group(); root.position.set(o.x + ch.at[0], 0, o.z + ch.at[1]);
      if (ch.n === 4) root.rotation.y = 0;
      const before = ch.big ? bigSite() : construction(ch.n === 2 ? 6 : ch.n === 7 ? 3 : 4, ch.n === 7 ? 5 : 3.2);
      const after = new THREE.Group(); BUILT[ch.n](after);
      after.visible = false; before.visible = false;
      root.add(before, after); scene.add(root);
      sites.set(ch.n, { root, before, after, big: !!ch.big });
    }
    built = true;
    paint();
  }
  // 見た目：おえた 章は 完成、いまの 章（と その 先）は こうじちゅう。わからない あいだは どちらも 出さない。
  function paint(skip = 0) {
    if (!built) return;
    for (const ch of STORY) {
      const s = sites.get(ch.n);
      const shown = done === null ? null : ch.n <= done - skip;
      s.after.visible = shown === true;
      s.before.visible = shown === false;
    }
  }

  // tasks.js が タスクの ようすを くばる（uspeak:tasks）
  let dataAt = 0;   // はじめて タスクが とどいた とき（入った ときの「せかいを えらぼう」が 先に 出る ので、ニュースは その あと）
  function onTasks(d) {
    data = d || null;
    if (d && !dataAt) dataAt = performance.now();
    if (!d || (!d.chapter && !d.all)) return;
    const now = d.all ? STORY.length : Math.max(0, Math.min(STORY.length, (d.chapter?.n || 1) - 1));
    const first = saved.seen < 0;
    if (first) { saved.seen = now; save(); }
    else if (now > saved.seen) { for (let n = saved.seen + 1; n <= now; n++) if (!queue.includes(n)) queue.push(n); }
    else if (now < saved.seen) { saved.seen = now; save(); }   // 先生が タスクを もどした など
    done = now;
    paint(queue.length);
  }
  addEventListener('uspeak:tasks', (e) => onTasks(e.detail));

  const free = () => rpg?.state?.current === 'main' && rpg.state.mode !== 'flight' && !rpg.insideBuilding && !rpg.interiorScene && !rpg.inRoom
    && !document.querySelector('dialog[open]') && !document.body.dataset.npcTalk && !document.body.dataset.warp && player?.visible !== false;

  // ---- 完成の 演出 ----
  const camFrom = new THREE.Vector3(), camTo = new THREE.Vector3(), look = new THREE.Vector3(), lookTo = new THREE.Vector3();
  function startCut(n) {
    const s = sites.get(n); if (!s) return false;
    const p = s.root.position;
    const far = n === 7 ? 1.6 : n === 2 || n === 9 ? 1.5 : 1.15;   // 大きい ものは すこし はなれて
    camTo.set(p.x + 8 * far, 7.5 * far, p.z + 12 * far); lookTo.set(p.x, n === 7 ? 5 : 2.6, p.z);
    cut = { n, t: 0, swapped: false, from: null };
    document.body.dataset.story = '1';
    return true;
  }
  function endCut() {
    const n = cut.n; cut = null; delete document.body.dataset.story;
    saved.seen = Math.max(saved.seen, n); save();
    banner(null);
    const ch = STORY[n - 1], next = STORY[n];
    const lines = [{ en: ch.done.en, ja: ch.done.ja, mood: 'happy' }, { en: `Island stars: ${n} / ${STORY.length}!`, ja: `しまの ほし ${n} / ${STORY.length} こ！`, mood: 'love' }];
    if (next) lines.push(...next.start.map((l) => ({ ...l, mood: 'smile' })), { en: `Next: ${next.place.en}.`, ja: `つぎは「${next.place.ja}」だよ。`, mood: 'smile' });
    else lines.push({ en: 'You are an island master. Thank you!', ja: 'きみは しまの マスター！ ありがとう！', mood: 'love' });
    narrate(lines);
  }
  // カメラ（game.js が 毎フレーム たずねる）：演出の 間だけ true
  function chase(camera) {
    if (!cut) return false;
    // 時計は 本当の 時間（ゲームの dt は 0.04 で きられる ので、おそい iPad では 演出が 何倍も ながく なる）
    const now = performance.now() / 1000; const dt = Math.min(0.5, now - (cut.wall ?? now)); cut.wall = now; cut.t += dt;
    if (!cut.from) { camFrom.copy(camera.position); look.copy(lookTo).lerp(player.position, 0.4); cut.from = true; }
    const u = Math.min(1, cut.t / 1.6), e = u * u * (3 - 2 * u);
    camera.position.lerpVectors(camFrom, camTo, e);
    look.lerp(lookTo, 1 - Math.exp(-dt * 4));
    camera.lookAt(look);
    const s = sites.get(cut.n);
    if (!cut.swapped && cut.t > 1.9 && s) {
      cut.swapped = true;
      s.before.visible = false; s.after.visible = true; s.after.scale.setScalar(0.01);
      bursts.push(sparkle(scene, s.root.position.x, cut.n === 7 ? 6 : 2.2, s.root.position.z));
      banner(cut.n);
      try { globalThis.uspeak?.ambience?.door?.(true); } catch { /* 音なし */ }
    }
    if (cut.swapped && s) { const k = Math.min(1, (cut.t - 1.9) / 0.45); const pop = k < 1 ? 1 + Math.sin(k * Math.PI) * 0.18 : 1; s.after.scale.setScalar(Math.max(0.01, k * pop)); }
    if (cut.t > 5.4) endCut();
    return true;
  }

  // ---- 画面の 札（完成の バナー）----
  let bannerEl = null;
  function banner(n) {
    if (!bannerEl) { bannerEl = document.createElement('div'); bannerEl.className = 'story-banner'; bannerEl.setAttribute('translate', 'no'); bannerEl.hidden = true; document.body.appendChild(bannerEl); }
    if (!n) { bannerEl.hidden = true; return; }
    const ch = STORY[n - 1];
    bannerEl.innerHTML = `<small>${'CHAPTER ' + n} · しょう ${n}</small><b>${ch.icon} ${ch.done.ja.split('！')[0]}！</b><span class="en">${ch.done.en}</span>
      <i class="story-stars">${STORY.map((c) => `<em class="${c.n <= n ? 'on' : ''}${c.n === n ? ' new' : ''}">★</em>`).join('')}</i>`;
    bannerEl.hidden = false;
  }

  // 案内人（キャプテン・マリン）の ことば：いつもの 会話の 画面（npc-talk.js の mode 'story'）
  function narrate(lines) {
    if (!talk?.open) { toast(lines[0]?.ja || ''); return; }
    talk.open({ key: 'story:captain', seed: 'captain-marine', name: { en: 'Captain Marine', ja: 'キャプテン・マリン' }, cast: 'main', personality: 'cheerful', mode: 'story', lines, noReply: true });
  }

  // ---- 朝の しまニュース ----
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  let readyAt = 0;
  function news() {
    if (newsShown || saved.news === today() || done === null || queue.length) return;
    newsShown = true; saved.news = today(); save();
    const cur = STORY[done] || null;
    const hour = new Date().getHours();
    const hi = hour < 11 ? { en: 'Good morning!', ja: 'おはよう！' } : hour < 17 ? { en: 'Hello!', ja: 'こんにちは！' } : { en: 'Good evening!', ja: 'こんばんは！' };
    const lines = [{ ...hi, mood: 'happy' }, { en: "Here is today's island news.", ja: 'きょうの しまニュースだよ。', mood: 'smile' }];
    if (cur) {
      const left = data?.chapter ? Math.max(0, (data.chapter.size || 0) - (data.chapter.done || 0)) : null;
      lines.push({ en: `We are fixing the ${cur.place.en}.`, ja: `いまは「${cur.place.ja}」を なおして いるよ。`, mood: 'smile' });
      if (left !== null) lines.push({ en: `${left} more to go. You can do it!`, ja: `あと ${left} こ！ きみなら できる！`, mood: 'happy' });
    } else lines.push({ en: 'The whole island is fixed. Thank you, master!', ja: 'しまは ぜんぶ なおったよ。ありがとう、マスター！', mood: 'love' });
    lines.push({ en: `Island stars: ${done} / ${STORY.length}.`, ja: `しまの ほし ${done} / ${STORY.length} こ。`, mood: 'smile' });
    narrate(lines);
  }

  // ---- 毎フレーム ----
  function update(t, dt) {
    if (!built) { if (rpg?.main?.data) build(); return; }
    const onMain = !!island?.visible;
    for (const s of sites.values()) s.root.visible = onMain;
    if (onMain) animate(t);
    hintTick(onMain);
    for (let i = bursts.length - 1; i >= 0; i--) {
      const b = bursts[i], st = b.userData.burst; st.age += dt;
      const a = b.geometry.attributes.position;
      for (let k = 0; k < st.vel.length; k++) { const v = st.vel[k]; v[1] -= 6 * dt; a.array[k * 3] += v[0] * dt; a.array[k * 3 + 1] += v[1] * dt; a.array[k * 3 + 2] += v[2] * dt; }
      a.needsUpdate = true; b.material.opacity = Math.max(0, 1 - st.age / 1.8);
      if (st.age > 1.8) { scene.remove(b); b.geometry.dispose(); b.material.dispose(); bursts.splice(i, 1); }
    }
    if (cut) return;
    if (!free()) { readyAt = t + 3.5; return; }   // 入った ときの「せかいを えらぼう」など が おわって 3.5 びょう 何も ない ときだけ
    if (t < readyAt) return;
    if (queue.length) { const n = queue.shift(); if (!startCut(n)) paint(); return; }
    if (dataAt && performance.now() - dataAt > 8000) news();
  }
  function animate(t) {
    for (const s of sites.values()) {
      if (s.big && s.before.visible) animateSite(s.before, t);
      if (!s.after.visible) continue;
      const moving = s.after.userData.moving ||= (() => { const a = []; s.after.traverse((o) => { const u = o.userData; if (u.spin || u.beam || u.bell || u.bob !== undefined || u.water || u.fireworks) a.push(o); }); return a; })();
      moving.forEach((o) => {
        if (o.userData.spin) o.rotation.y = t * 0.8;
        if (o.userData.beam) { o.parent.rotation.y = t * 0.6; }
        if (o.userData.bell) o.rotation.z = Math.sin(t * 2.2) * 0.12;
        if (o.userData.bob !== undefined) o.position.y = 3.6 + (o.userData.bob % 2) * 0.3 + Math.sin(t * 1.5 + o.userData.bob) * 0.15;
        if (o.userData.water) { const w = o.userData.water; for (let i = 0; i < w.n; i++) { const a = i / w.n * Math.PI * 2 * 6, ph = (t * 0.7 + i / w.n * 6) % 1; const r = 1.2 + ph * 2.6; w.pos[i * 3] = Math.cos(a) * r; w.pos[i * 3 + 1] = 0.3 + Math.sin(ph * Math.PI) * 2.2; w.pos[i * 3 + 2] = Math.sin(a) * r; } o.geometry.attributes.position.needsUpdate = true; }
        if (o.userData.fireworks) {
          const f = o.userData.fireworks; const per = f.n / 4;
          for (let b = 0; b < 4; b++) {
            const ph = (t * 0.35 + b * 0.25) % 1; const cx = (b - 1.5) * 4, cy = 9 + (b % 2) * 2, cz = -8;
            const hue = [[1, 0.45, 0.6], [1, 0.85, 0.4], [0.55, 0.95, 0.85], [0.8, 0.65, 1]][b];
            for (let i = 0; i < per; i++) {
              const k = b * per + i, a = i / per * Math.PI * 2, el = ((i * 37) % per) / per * Math.PI - Math.PI / 2, r = ph * 3.2;
              f.pos[k * 3] = cx + Math.cos(a) * Math.cos(el) * r; f.pos[k * 3 + 1] = cy + Math.sin(el) * r - ph * ph * 1.5; f.pos[k * 3 + 2] = cz + Math.sin(a) * Math.cos(el) * r;
              const fade = 1 - ph; f.col[k * 3] = hue[0] * fade; f.col[k * 3 + 1] = hue[1] * fade; f.col[k * 3 + 2] = hue[2] * fade;
            }
          }
          o.geometry.attributes.position.needsUpdate = true; o.geometry.attributes.color.needsUpdate = true;
        }
      });
    }
  }

  // ---- 工事中の 場所に 近づくと「なにを すれば いい？」（2026-11） ----
  // いちばん 近い こうじちゅうの 場所（6m 以内）。いまの 章なら その 章の やること、先の 章なら「まえの しょうを おえてね」。
  let hint = null, hintN = 0, hintKey = '';
  function hintTick(onMain) {
    let near = 0;
    if (onMain && !cut && free() && player) {
      let best = Infinity;
      for (const ch of STORY) {
        const s = sites.get(ch.n); if (!s?.before.visible) continue;
        const d = Math.hypot(player.position.x - s.root.position.x, player.position.z - s.root.position.z) - (ch.big ? 10 : 6);
        if (d > 0) continue;
        if (d < best) { best = d; near = ch.n; }
      }
    }
    const key = near ? `${near}:${done}:${JSON.stringify(data?.tasks?.map((x) => x.have) || [])}` : '';
    if (key === hintKey) return;
    hintKey = key; hintN = near;
    if (!near) { if (hint) hint.hidden = true; return; }
    if (!hint) {
      hint = document.createElement('div'); hint.className = 'story-hint'; hint.setAttribute('translate', 'no'); hint.setAttribute('role', 'status');
      hint.addEventListener('click', (e) => {
        const b = e.target.closest('[data-sh]'); if (!b) return;
        if (b.dataset.sh === 'book') openBook(hintN - 1);
        if (b.dataset.sh === 'go') onOpenBook?.('walk');
      });
      document.body.append(hint);
    }
    const ch = STORY[near - 1], now = near === (done ?? 0) + 1;
    const tasks = now && data?.tasks?.length ? data.tasks : [];
    hint.innerHTML = `<div class="sh-top"><span class="sh-ic">🚧</span><div><small>CHAPTER ${ch.n} ・ しょう ${ch.n}</small><b>${escapeHtml(ch.place.ja)}</b><i>${escapeHtml(ch.place.en)}</i></div></div>
      <p class="sh-q">${now ? 'ここを なおすには…' : 'もう すこし あとで はじまるよ'}</p>
      ${now ? (tasks.length ? `<ul class="sh-tasks">${tasks.map((x) => `<li class="${x.have >= x.need ? 'ok' : ''}"><span>${x.have >= x.need ? '✅' : '⬜'}</span>${escapeHtml(x.ja)}<em>${Math.min(x.have, x.need)}/${x.need}</em></li>`).join('')}</ul>` : `<p class="sh-line">${escapeHtml(ch.start[1].ja)}</p>`)
        : `<p class="sh-line">${ch.big ? 'なにが できるかは おたのしみ！ ' : ''}しょう ${ch.n - 1} まで おえると、ここの こうじが はじまるよ。</p>`}
      <div class="sh-row">${now ? '<button type="button" class="sh-go" data-sh="go">▶ つぎの やることへ</button>' : ''}<button type="button" class="sh-book" data-sh="book">📖 ものがたり</button></div>`;
    hint.hidden = false;
  }

  // ---- 📖 しまの ものがたり ----
  let book = null, page = 0;
  function openBook(at = null) {
    if (!book) {
      book = document.createElement('dialog'); book.id = 'story-dialog'; book.setAttribute('translate', 'no');
      document.body.appendChild(book);
      book.addEventListener('click', (e) => {
        if (e.target === book) { book.close(); return; }
        const b = e.target.closest('[data-story]'); if (!b) return;
        if (b.dataset.story === 'close') book.close();
        if (b.dataset.story === 'prev') { if (page > 0) { page -= 1; flip = 'flip-prev'; paintBook(); } }
        if (b.dataset.story === 'next') { if (page < STORY.length - 1) { page += 1; flip = 'flip-next'; paintBook(); } }
        if (b.dataset.story === 'go') { book.close(); onOpenBook?.('walk'); }
        if (b.dataset.story.startsWith('p') && b.dataset.story !== 'prev') { const to = Number(b.dataset.story.slice(1)); flip = to > page ? 'flip-next' : to < page ? 'flip-prev' : ''; page = to; paintBook(); }
      });
    }
    page = at ?? Math.min(STORY.length - 1, done ?? 0);
    paintBook();
    if (!book.open) book.showModal();
  }
  // 本の 絵：完成した 場所の 3D を 1 回だけ 絵に（先の 章は シルエット・いまの 章は 工事の 足場を かさねる）。
  const shots = {};
  let shotsAsked = false;
  function askShots() {
    if (shotsAsked) return; shotsAsked = true;
    import('./food-real.js').then(({ renderShots, fitUnit }) => renderShots(STORY.map((c) => `c${c.n}`), (key) => {
      const g = new THREE.Group(); BUILT[Number(key.slice(1))](g);
      const out = fitUnit(g); out.traverse = () => {};   // 島の 形と 材質を 共有 して いるので 捨てさせない
      return out;
    }, { size: 420, look: 0.42, turn: -0.45 })).then((s) => { if (s) { Object.assign(shots, s); if (book?.open) paintBook(true); } }).catch(() => {});
  }
  function paintBook(keep = false) {
    askShots();
    const ch = STORY[page]; const d = done ?? 0;
    const state = ch.n <= d ? 'done' : ch.n === d + 1 ? 'now' : 'later';
    const c = data?.chapter;
    const pct = state === 'done' ? 100 : state === 'now' && c ? Math.round(((c.done || 0) / Math.max(1, c.size || 1)) * 100) : 0;
    const img = shots[`c${ch.n}`];
    const pic = img ? `<img src="${img}" alt="" draggable="false">` : `<span class="sb2-emo">${ch.icon}</span>`;
    const stamp = state === 'done' ? '<span class="sb2-stamp ok">COMPLETE<br><small>かんせい！</small></span>' : state === 'now' ? '<span class="sb2-stamp now">UNDER<br>REPAIR<br><small>こうじちゅう</small></span>' : '<span class="sb2-stamp lock">🔒</span>';
    const lines = state === 'later' ? '' : (state === 'done' ? [...ch.start, ch.done] : ch.start).map((l, i) => `<p class="sb2-line${i === 0 ? ' first' : ''}"><b>${escapeHtml(l.en)}</b><span>${escapeHtml(l.ja)}</span></p>`).join('');
    const tasks = state === 'now' && data?.tasks?.length ? `<div class="sb2-todo"><h4>やること <small>TO DO</small></h4><ul>${data.tasks.map((x) => `<li class="${x.have >= x.need ? 'ok' : ''}"><i>${x.have >= x.need ? '✔' : ''}</i><span>${escapeHtml(x.ja)}</span><em>${Math.min(x.have, x.need)}/${x.need}</em></li>`).join('')}</ul></div>` : '';
    const prog = state === 'later' ? '' : `<div class="sb2-prog"><div class="sb2-bar"><i style="width:${pct}%"></i></div><span>${state === 'done' ? '★ CLEAR' : `${pct}%`}</span>${state === 'now' && c ? `<b class="sb2-reward">🪙 ${c.reward || 0}</b>` : ''}</div>`;
    const old = book.querySelector('.sb2-spread');
    book.innerHTML = `
      <div class="sb2-book ${state}">
        <header class="sb2-head">
          <div class="sb2-title"><small>ISLAND STORY</small><h2>しまの ものがたり</h2></div>
          <div class="sb2-medals" aria-label="しまの ほし ${d} / ${STORY.length}">${STORY.map((x) => `<em class="${x.n <= d ? 'on' : ''}">★</em>`).join('')}</div>
          <button type="button" class="sb2-x" data-story="close" aria-label="とじる">✕</button>
        </header>
        <div class="sb2-body">
          <span class="sb2-ribbon" aria-hidden="true"></span>
          <div class="sb2-spread ${keep ? '' : flip}">
            ${!keep && flip ? `<div class="sb2-leafturn ${flip}" aria-hidden="true"></div>` : ''}
            <i class="sb2-corner tl"></i><i class="sb2-corner tr"></i><i class="sb2-corner bl"></i><i class="sb2-corner br"></i>
            <section class="sb2-leaf sb2-left">
              <p class="sb2-chap">CHAPTER <b>${ch.n}</b></p>
              <div class="sb2-frame ${state}"><div class="sb2-photo">${pic}${state === 'done' ? '<span class="sb2-shine"></span>' : ''}</div>${stamp}${state === 'done' ? '<span class="sb2-seal" aria-hidden="true">★</span>' : ''}</div>
              <p class="sb2-place">${state === 'later' ? '？？？' : escapeHtml(ch.place.en)}</p>
            </section>
            <section class="sb2-leaf sb2-right">
              <p class="sb2-kicker">しょう ${ch.n}</p>
              <h3>${state === 'later' ? 'まだ ひみつ' : escapeHtml(ch.place.ja)}</h3>
              <p class="sb2-orn" aria-hidden="true">✦ ❦ ✦</p>
              ${state === 'later' ? `<p class="sb2-lock">🔒 しょう ${ch.n - 1} まで おえると、この ページが ひらくよ。</p><p class="sb2-tease"><small>ヒント</small>${escapeHtml(ch.start[0].ja)}</p>` : lines}
              ${prog}${tasks}
              ${state === 'now' ? '<button type="button" class="sb2-go" data-story="go">▶ つぎの やることへ</button>' : ''}
              <span class="sb2-folio">${page + 1}</span>
            </section>
          </div>
          <nav class="sb2-tabs" aria-label="しょう">${STORY.map((x, i) => `<button type="button" data-story="p${i}" class="${i === page ? 'on' : ''} ${x.n <= d ? 'done' : x.n === d + 1 ? 'now' : 'later'}" aria-label="しょう ${x.n}"><span>${x.n <= d || x.n === d + 1 ? x.icon : '🔒'}</span></button>`).join('')}</nav>
        </div>
        <footer class="sb2-foot">
          <button type="button" class="sb2-turn prev" data-story="prev" ${page === 0 ? 'disabled' : ''} aria-label="まえの ページ">‹</button>
          <span class="sb2-dots">${STORY.map((x, i) => `<i class="${i === page ? 'on' : ''}"></i>`).join('')}</span>
          <button type="button" class="sb2-turn next" data-story="next" ${page === STORY.length - 1 ? 'disabled' : ''} aria-label="つぎの ページ">›</button>
        </footer>
      </div>`;
    void old; flip = '';
  }
  let flip = '';
  const escapeHtml = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  addEventListener('uspeak:story-open', () => openBook());

  return {
    update, chase, openBook,
    get done() { return done; },
    get busy() { return !!cut; },
    get cutState() { return cut ? { n: cut.n, t: +cut.t.toFixed(2), swapped: cut.swapped } : null; },
    // 検査・しらべもの用：n 章 おえた ことに して 演出を 見る（保存は かえない）
    preview(n) { if (!built) return false; queue.push(n); done = Math.max(done ?? 0, n); paint(queue.length); return true; },
  };
}
