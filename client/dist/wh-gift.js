// 英単語ハウスの ごほうびの 見せ方（報酬の 設計書 v1.1 の 2.1・4 章：つりと 同じ 形）。
//
//   正解ごとに 小さく 1 秒の「GET!」カード（3D の 絵・英語 大きく・日本語 小さく・🔊）→
//   10 問 おわったら 大きく「きょう もらった もの」→ ハウスを 出ると いちばん めずらしい 物を 頭の 上に かかげる。
// なにを もらうかは 部屋（server/src/game/wordhouse-gifts.js）。ここは 見せる だけ。
// 絵は いまの 3D モデル（food-real / furniture-real / wardrobe-models）を 1 回だけ 小さな 画像に 焼いて とっておく。
import * as THREE from './three.module.js';
import { renderShots, fitUnit, realFood } from './food-real.js';
import { furnitureModel } from './furniture-real.js';
import { itemModel } from './wardrobe-models.js';
import { isJa } from './i18n.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const L = (en, ja) => (isJa() ? ja : en);
const cap = (s) => String(s || '').replace(/^./, (c) => c.toUpperCase());

// どこに 入ったか（カードの 下の 札）。
export const WHERE = {
  food: ['Into your bag!', 'かばんに 入った！'],
  prop: ['Sent to your room!', 'マイルームに とどいた！'],
  wear: ['Into your wardrobe!', 'きせかえに 入った！'],
  card: ['Into your word book!', 'たんごちょうに 入った！'],
};

// 3D の 形（共有の 形・材質は 写して から：焼いた あと 捨てるので 見本を こわさない）。
function own(obj) {
  obj.traverse((o) => { if (o.geometry) o.geometry = o.geometry.clone(); if (o.material) o.material = Array.isArray(o.material) ? o.material.map((m) => m.clone()) : o.material.clone(); });
  return obj;
}
export function giftModel(g) {
  try {
    if (g?.kind === 'food') { const m = realFood(g.id); return m ? own(m) : null; }
    if (g?.kind === 'prop' && g.model) { const m = furnitureModel(g.model); return m ? own(m) : null; }
    if (g?.kind === 'wear') { const m = itemModel({ id: g.id, kind: g.wearKind, colour: g.colour }); return m ? own(m) : null; }
  } catch { /* 絵が かけない ときは 絵文字 */ }
  return null;
}

const shots = new Map();   // id → Promise<data URL | null>（1 回だけ 焼く）
export function giftShot(g) {
  if (!g || g.kind === 'card') return Promise.resolve(null);
  if (!shots.has(g.id)) {
    shots.set(g.id, renderShots([g.id], (id, env) => { const m = giftModel(g); return m ? fitUnit(m, env) : null; }, { size: 192 })
      .then((out) => out?.[g.id] || null).catch(() => null));
  }
  return shots.get(g.id);
}

// 絵の 入る まる（焼けたら img に かわる）。
export function picHtml(g, cls = '') {
  const fallback = g.kind === 'card' ? (g.pic || '🔤') : (g.icon || { prop: '🛋️', wear: '👕', food: '🍽️' }[g.kind] || '🎁');
  return `<span class="whg-pic ${cls}" data-gift="${esc(g.id)}"><i aria-hidden="true">${esc(fallback)}</i></span>`;
}
export function fillPics(root, gifts) {
  for (const g of gifts || []) {
    giftShot(g).then((url) => {
      if (!url) return;
      root.querySelectorAll(`.whg-pic[data-gift="${CSS.escape(g.id)}"]`).forEach((el) => { el.innerHTML = `<img src="${url}" alt="">`; });
    });
  }
}

// 小さく 1 秒の GET!（ダイアログの 上に かさねる）。
export function showGet(host, g, { speak, ms = 1100 } = {}) {
  host.querySelector('.whg-get')?.remove();
  const el = document.createElement('div');
  el.className = `whg-get${g.rare ? ' rare' : ''}`;
  el.setAttribute('role', 'status');
  const where = WHERE[g.kind] || WHERE.card;
  el.innerHTML = `<div class="whg-card" translate="no">
      <b class="whg-title">GET!<small>ゲット！</small></b>
      ${picHtml(g, 'big')}
      <b class="whg-en">${esc(cap(g.en))}</b><i class="whg-ja">${esc(g.ja)}</i>
      <p class="whg-tags"><span class="star">★ ${esc(L('Right first time!', '1 回で せいかい！'))}</span><span>${esc(L(...where))}</span></p>
      <button type="button" class="whg-say" aria-label="きく">🔊</button>
    </div>`;
  host.append(el);
  el.querySelector('.whg-say').onclick = (e) => { e.stopPropagation(); speak?.(g.en); };
  fillPics(el, [g]);
  setTimeout(() => el.classList.add('out'), ms);
  setTimeout(() => el.remove(), ms + 400);
  return el;
}

// 10 問 おわったときの「きょう もらった もの」（中身の HTML）。
export function summaryHtml(d) {
  const gifts = d.gifts || [];
  const list = gifts.filter((g) => !g.bonus);
  return `<section class="whg-sum" translate="no">
    <h3>${L("Today's prizes", 'きょう もらった もの')}</h3>
    <p class="whg-sub">${esc(L(`${d.firstTry} of ${d.n} right first time`, `${d.n} もん中 ${d.firstTry} もん 1 回で せいかい`))}</p>
    ${list.length ? `<div class="whg-grid">${list.map((g) => `<div class="whg-cell${g.rare ? ' rare' : ''}">${picHtml(g)}<b>${esc(cap(g.en))}</b><i>${esc(g.ja)}</i></div>`).join('')}</div>`
      : `<p class="whg-none">${esc(L('Answer right the first time to win the thing itself!', '1 回で せいかい すると、その ものが もらえるよ！'))}</p>`}
    ${d.theme ? `<p class="whg-bonus">★ ${esc(L('All right bonus:', 'ぜんもん せいかい ボーナス：'))} ${picHtml(d.theme, 'mini')} <b>${esc(cap(d.theme.en))}</b> <i>${esc(d.theme.ja)}</i></p>` : ''}
  </section>`;
}

// ---- 頭の 上に かかげる（つりで 釣った 魚と 同じ）---------------------------------------------
// じぶんの 画面だけ（つりの しぶきと 同じ）。player の 子に つけて 数秒で はずす。
let held = null;
export function holdOverhead(player, g, ms = 4000) {
  if (!player || !g) return false;
  if (held) { held.removeFromParent(); held = null; }
  let model = giftModel(g);
  if (!model) {
    // 絵文字の カード（単語カード）は 板に かく
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const x = c.getContext('2d'); x.fillStyle = '#fffdf5'; x.fillRect(0, 0, 128, 128); x.font = '84px serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(g.pic || '🔤', 64, 70);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    model = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex }));
    model.scale.set(0.9, 0.9, 0.9);
  } else {
    model = fitUnit(model);
    model.scale.multiplyScalar(0.8);
  }
  const root = new THREE.Group();
  root.name = 'wh-held';
  root.add(model);
  root.position.y = 2.7;
  player.add(root);
  held = root;
  const born = performance.now();
  const spin = () => {
    if (held !== root) return;
    const t = (performance.now() - born) / 1000;
    root.rotation.y = t * 1.6;
    root.position.y = 2.7 + Math.sin(Math.min(1, t * 2) * Math.PI / 2) * 0.25;
    if (t * 1000 < ms) requestAnimationFrame(spin);
    else { root.removeFromParent(); held = null; }
  };
  requestAnimationFrame(spin);
  return true;
}
