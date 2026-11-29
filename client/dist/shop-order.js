// お店で 英語を つかって 買う（2026-11）。「Two apples, please.」を えらぶか 言うと 買える。
//
// お店の 画面（屋台・きせかえ・ブロックや・かぐ屋・ぶきや・じてんしゃや）は「かう」を おすと askOrder() を よぶ。
// ここは 1 まいの 小さな 画面：お店の 人が「What would you like?」（🔊）→ 英語の 3 つから えらぶ／🎤 で 言う。
// 問題を つくるのも 正解を きめるのも 部屋（server/src/game/shop-order.js・order:*）。ページは 送られた 文を ならべて、
// えらんだ 番号か マイクが 聞きとった 文字だけを 送る。正解なら 部屋が いつもの 買いもの（food:bought など）を 通す。
// 英語の 文と いみは 学習の 中身（translate="no"・lang.json には 入れない）。ボタンの 名前は bi()（.en / .ja）。
import { t as tr, isJa } from './i18n.js';

const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const bi = (en, ja) => `<b class="en">${en}</b><i class="ja">${ja}</i>`;

const cfg = { send: null, speak: null, toast: null, isOnline: () => false, beforeSend: null, visiting: null };
let ui = null;
let cur = null;   // { ask, resolve, tries, showJa, busy, picked }

// net-client.js が 1 回 よぶ。
export function configureShopOrder(opts) { Object.assign(cfg, opts); }

// お店の 画面から：オンラインなら 英語の 注文を はじめて Promise（買えたら true・やめたら false）。
// オフラインなら null（よぶ 側は 前の ように その場で 買う）。
export function askOrder({ shop, id, qty = 1, stall, icon = '', picture = '' } = {}) {
  if (!cfg.send || !cfg.isOnline()) return null;
  // 店員さんと 話して 来店中（shop-clerk.js）：品ごとの 注文は とばして そのまま 買う（部屋も 来店を たしかめる・わりびきも 部屋）。
  let visit = null; try { visit = cfg.visiting?.(shop, stall); } catch { visit = null; }
  if (visit) {
    const direct = { food: ['food:buy', { shop: stall, id, qty }], wear: ['wear:buy', { id }], block: ['block:buy', { id }], prop: ['prop:buy', { id }], weapon: ['economy', { op: 'buy', id }], bike: ['economy', { op: 'buy', id }] }[shop];
    if (direct) { cfg.beforeSend?.(); cfg.send(direct[0], direct[1]); return new Promise((resolve) => setTimeout(() => resolve(true), 700)); }
  }
  if (cur) finish(false);
  build();
  return new Promise((resolve) => {
    cur = { req: { shop, id, qty, stall }, icon, picture, resolve, ask: null, tries: 0, showJa: false, busy: true };
    paintWaiting();
    if (!ui.dialog.open) ui.dialog.showModal();
    cfg.beforeSend?.();
    cfg.send('order:start', { shop, id, qty, ...(stall ? { stall } : {}) });
  });
}
export const orderOpen = () => !!cur;

function say(text, opts = {}) { try { cfg.speak?.(text, { japanese: false, rate: 0.9, ...opts }); } catch { /* 声が ない 端末 */ } }
// お店の 人の 声（voices.js）：お店（と 屋台）ごとに いつも 同じ 声。子どもの 注文の 文は いつもの ナレーターの 声。
const clerk = () => (cur?.req ? { id: `shop:${cur.req.shop || ''}:${cur.req.stall || ''}` } : null);
const clerkSay = (text) => say(text, { speaker: clerk() });

function build() {
  if (ui) return;
  const dialog = document.createElement('dialog');
  dialog.id = 'order-dialog';
  dialog.setAttribute('aria-labelledby', 'so-ask');
  dialog.innerHTML = `
    <button type="button" class="so-x" aria-label="やめる" data-t-label="やめる">✕</button>
    <div class="so-top">
      <span class="so-clerk" aria-hidden="true">🧑‍🍳</span>
      <div class="so-bubble" translate="no">
        <button type="button" class="so-say so-ask-say" aria-label="もう いちど きく" data-t-label="もう いちど きく">🔊</button>
        <div><b id="so-ask" class="so-ask-en"></b><small class="so-mean so-ask-ja"></small></div>
      </div>
      <div class="so-item" translate="no"><span class="so-pic"></span><b class="so-qty"></b><span class="so-total"></span></div>
    </div>
    <p class="so-status" role="status" aria-live="polite"></p>
    <div class="so-choices"></div>
    <div class="so-tools">
      <button type="button" class="so-mic">${bi('🎤 Say it', '🎤 いって みる')}</button>
      <button type="button" class="so-ja-btn" aria-pressed="false">${bi('🇯🇵 Meaning', '🇯🇵 いみ')}</button>
    </div>`;
  document.body.append(dialog);
  const close = () => finish(false);
  $('.so-x', dialog).onclick = close;
  dialog.addEventListener('cancel', (e) => { e.preventDefault(); close(); });
  $('.so-ask-say', dialog).onclick = () => { if (cur?.ask) clerkSay(cur.ask.ask.en); };
  $('.so-ja-btn', dialog).onclick = () => { if (!cur) return; cur.showJa = !cur.showJa; paintJa(); };
  $('.so-mic', dialog).onclick = () => listen();
  ui = { dialog };
}

function finish(ok) {
  if (!cur) return;
  const c = cur; cur = null;
  stopListening();
  if (!ok) cfg.send?.('order:quit', {});
  if (ui?.dialog.open) ui.dialog.close();
  c.resolve(ok);
}

function paintWaiting() {
  const d = ui.dialog;
  d.classList.remove('done', 'show-ja');
  $('.so-ask-en', d).textContent = 'What would you like?';
  $('.so-ask-ja', d).textContent = 'なにに しますか？';
  $('.so-pic', d).innerHTML = cur.picture || esc(cur.icon || '🛍️');
  $('.so-qty', d).textContent = ''; $('.so-total', d).textContent = '';
  $('.so-choices', d).innerHTML = '<p class="so-wait">…</p>';
  $('.so-status', d).textContent = '';
  $('.so-mic', d).hidden = true;
}

function paintJa() {
  const d = ui.dialog;
  d.classList.toggle('show-ja', !!cur?.showJa);
  $('.so-ja-btn', d).setAttribute('aria-pressed', cur?.showJa ? 'true' : 'false');
}

function paintAsk() {
  const d = ui.dialog; const a = cur.ask;
  $('.so-ask-en', d).textContent = a.ask.en;
  $('.so-ask-ja', d).textContent = a.ask.ja;
  if (!cur.picture) $('.so-pic', d).textContent = a.icon || cur.icon || '🛍️';
  $('.so-qty', d).textContent = a.shop === 'food' ? `× ${a.qty}` : '';
  $('.so-total', d).innerHTML = `◈ ${Number(a.total).toLocaleString()}`;
  $('.so-choices', d).innerHTML = a.choices.map((c, i) => `
    <div class="so-choice" data-i="${i}">
      <button type="button" class="so-pick" data-pick="${i}" translate="no"><b>${esc(c.en)}</b><small class="so-mean">${esc(c.ja)}</small></button>
      <button type="button" class="so-say" data-say="${i}" aria-label="きく" data-t-label="きく">🔊</button>
    </div>`).join('');
  d.querySelectorAll('[data-pick]').forEach((b) => { b.onclick = () => pick(Number(b.dataset.pick)); });
  d.querySelectorAll('[data-say]').forEach((b) => { b.onclick = () => say(a.choices[Number(b.dataset.say)].en); });
  const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
  $('.so-mic', d).hidden = !Speech;
  status(bi('Choose or say it in English!', 'えいごで えらぶか、いって みよう！'));
  paintJa();
}

function status(html, kind = '') {
  const el = $('.so-status', ui.dialog);
  el.className = `so-status ${kind}`;
  el.innerHTML = html;
}

function pick(i) {
  if (!cur?.ask || cur.busy) return;
  cur.busy = true; cur.picked = i;
  ui.dialog.querySelectorAll('.so-choice').forEach((el) => el.classList.remove('wrong', 'right'));
  ui.dialog.querySelector(`.so-choice[data-i="${i}"]`)?.classList.add('picked');
  say(cur.ask.choices[i].en);
  cfg.send('order:answer', { token: cur.ask.token, choice: i });
}

// ---- 🎤（はなす）：聞きとった 文字だけ 送る。正解か どうかは 部屋 ---------------------------------
let rec = null;
function stopListening() { try { rec?.abort(); } catch { /* */ } rec = null; ui?.dialog.classList.remove('listening'); }
function listen() {
  if (!cur?.ask || cur.busy) return;
  const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Speech) { status(bi('No microphone here. Choose one!', 'マイクが つかえないよ。えらんでね。')); return; }
  if (rec) { stopListening(); return; }
  try {
    rec = new Speech();
    rec.lang = 'en-US'; rec.interimResults = false; rec.maxAlternatives = 1;
    ui.dialog.classList.add('listening');
    status(bi('Listening… say it now!', 'きいてるよ… いって みて！'));
    rec.onresult = (e) => {
      const text = String(e.results?.[0]?.[0]?.transcript || '').trim();
      stopListening();
      if (!text || !cur?.ask) return;
      cur.busy = true; cur.heard = text;
      status(`<span translate="no">🎤 “${esc(text)}”</span>`);
      cfg.send('order:answer', { token: cur.ask.token, heard: text.slice(0, 200) });
    };
    rec.onerror = (e) => {
      stopListening();
      status(e?.error === 'not-allowed' ? bi('The microphone is off. Choose one!', 'マイクが つかえないよ。えらんでね。') : bi("I couldn't hear you. Try again!", 'きこえなかったよ。もう いちど！'));
    };
    rec.onend = () => { if (rec) stopListening(); };
    rec.start();
  } catch { stopListening(); status(bi('No microphone here. Choose one!', 'マイクが つかえないよ。えらんでね。')); }
}

// ---- 部屋からの へんじ -------------------------------------------------------------------------
export function onOrderAsk(m) {
  if (!cur || !ui) return;
  cur.ask = m; cur.busy = false; cur.tries = 0; cur.showJa = false;
  paintAsk();
  clerkSay(m.ask.en);
}

export function onOrderRetry(m) {
  if (!cur?.ask || m.token !== cur.ask.token) return;
  cur.busy = false; cur.tries = m.tries;
  if (m.showJa) cur.showJa = true;
  const d = ui.dialog;
  d.querySelectorAll('.so-choice').forEach((el) => el.classList.remove('picked', 'wrong'));
  if (Number.isInteger(cur.picked)) d.querySelector(`.so-choice[data-i="${cur.picked}"]`)?.classList.add('wrong');
  cur.picked = null;
  const hint = m.showJa ? bi('Look at the meaning (Japanese) and try again.', 'にほんごの いみを 見て、もう いちど！') : '';
  status(`<span translate="no" class="so-retry"><b>${esc(m.say?.en || 'Hmm? Say it again, please.')}</b><small class="so-mean">${esc(m.say?.ja || '')}</small></span>${hint ? `<span class="so-hint">${hint}</span>` : ''}`, 'oops');
  // ゆれて しらせる（やさしく）
  const box = $('.so-choices', d); box.classList.remove('shake'); void box.offsetWidth; box.classList.add('shake');
  paintJa();
  setTimeout(() => clerkSay(m.say?.en || 'Hmm? Say it again, please.'), 700);
}

export function onOrderDone(m) {
  if (!cur?.ask || m.token !== cur.ask.token) return;
  const d = ui.dialog; const c = cur;
  d.classList.add('done');
  const i = c.ask.choices.findIndex((x) => x.en === m.said);
  d.querySelectorAll('.so-choice').forEach((el) => el.classList.toggle('right', Number(el.dataset.i) === i));
  status(`<span translate="no" class="so-reply"><b>${esc(m.reply.en)}</b><small class="so-mean">${esc(m.reply.ja)}</small></span>`, 'yay');
  c.showJa = true; paintJa();
  clerkSay(m.reply.en);
  c.busy = true;
  setTimeout(() => { if (cur === c) finish(true); }, 2200);
}

export function onOrderError(m) {
  if (!cur) return;
  if (m.keep && cur.ask) { cur.busy = false; return; }   // まだ つづけられる（はやすぎ など）
  const why = {
    'too far': 'おみせの まえに たってね。', 'not enough coins': 'コインが たりないよ。', 'bag full': 'かばんが いっぱい（1しゅるい 9こ まで）。',
    'already owned': 'もう もっているよ。', 'already yours': 'もう もっているよ。', 'level too low': 'レベルが たりないよ。',
    expired: 'じかんが すぎたよ。もう いちど えらんでね。', 'too fast': 'ちょっと まってね。', failed: 'かえなかったよ。',
  }[m.reason];
  if (why) cfg.toast?.(tr(why));
  finish(false);
}

// テストと e2e の ため（いま ひらいて いる 注文）。
export const orderState = () => (cur ? { ask: cur.ask, tries: cur.tries, showJa: cur.showJa } : null);
export { isJa };
