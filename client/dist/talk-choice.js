// 会話の 4 たく（U-Speak島の Emma・Oliver・Luna・Finn と カフェの Mia）の 1 ターンの 画面。
// - さいしょは 英語だけ。🇯🇵 いみ を おすと 日本語（あいての ことばと えらぶ もの）。2 回 まちがえると 自動で 出る。
// - えらぶ もの・あいての ことば には ぜんぶ 🔊。
// - 🎤：マイクで 言う。聞きとった 文字だけ 送り、○× は 部屋（`onSaid`）。SpeechRecognition の ない 端末・
//   部屋に つながって いない ときは ボタンを 出さない。
// - 正しいか どうかは この 画面は 知らない：`onPick(i)` / `onSaid(text)` が { correct, close?, pick? } を 返す。
// 中身は 学習の ことば（訳さない）なので 入れ物は translate="no"。ボタンの 名前は .en / .ja を CSS が えらぶ。
import { quizPic, hasQuizPic } from './quiz-pics.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const bi = (en, ja) => `<b class="en">${en}</b><i class="ja">${ja}</i>`;
export const REVEAL_AFTER = 2;   // この 回数 まちがえたら 日本語を 出す

export function speechRecognitionCtor() {
  return globalThis.SpeechRecognition || globalThis.webkitSpeechRecognition || null;
}

// speaker：あいて（item.say を 言う 人）の 声（voices.js）。こたえの 文（お手本）は いつもの ナレーターの 声。
export function mountTalk(root, item, { speak, onPick, onSaid, onDone, micAllowed = true, sfx, speaker = null } = {}) {
  const state = { wrong: 0, revealed: false, done: false, busy: false, rec: null, peeked: false };
  const Speech = speechRecognitionCtor();
  const mic = !!(micAllowed && Speech && onSaid);
  const letters = 'ABCD';
  // 「What's this? 🧢」の ように 文の おわりの 絵文字は、小さいと なにか わからない（2026-11）。大きな 絵の カードに して 文から 外す。
  const picM = String(item.say || '').match(/\s*((?:\p{Extended_Pictographic}(?:️|‍\p{Extended_Pictographic})*\s*)+)$/u);
  const pic = picM ? picM[1].trim() : '';
  const sayText = pic ? String(item.say).slice(0, picM.index).trim() : item.say;
  root.innerHTML = `<div class="tc" translate="no" data-revealed="0">
    <div class="tc-head"><span class="npc-tag">${esc(item.tag || '')}</span><h2>${esc(item.who || '')}</h2></div>
    <div class="tc-prompt">${pic ? `<div class="tc-pic" aria-hidden="true"><span>${esc(pic)}</span></div>` : ''}<div class="tc-line"><strong class="tc-say">${pic ? `${esc(sayText)}` : `${esc(item.say)}`}</strong>
      <button type="button" class="tc-sp tc-sp-say" aria-label="Listen">🔊</button></div>
      <p class="tc-ja tc-say-ja">${esc(item.ja)}</p></div>
    <div class="tc-tools">
      <button type="button" class="tc-mean" aria-pressed="false">🇯🇵 ${bi('Meaning', 'いみ')}</button>
      ${mic ? `<button type="button" class="tc-mic">🎤 ${bi('Say it', 'こえで こたえる')}</button>` : ''}
    </div>
    <p class="tc-hint">${bi('What do you say?', 'なんて こたえる？ えらぶか、こえで いおう')}</p>
    <ol class="tc-opts">${item.options.map((o, i) => `<li><button type="button" class="tc-opt" data-i="${i}"><b class="tc-letter">${letters[i] || i + 1}</b><span class="tc-text"><span class="tc-en">${esc(o.en)}</span><small class="tc-ja tc-opt-ja">${esc(o.ja)}</small></span></button><button type="button" class="tc-sp" data-say="${i}" aria-label="Listen">🔊</button></li>`).join('')}</ol>
    <p class="tc-feedback" role="status"></p>
    <div class="tc-next"></div>
  </div>`;
  // 3D の 本物の 絵が ある 品は それに かえる（quiz-pics.js）。描けるまでは 大きな 絵文字。
  if (pic) {
    const box = root.querySelector('.tc-pic');
    if (box && hasQuizPic(pic)) { box.classList.add('loading'); quizPic(pic).then((url) => { if (!box.isConnected) return; box.classList.remove('loading'); if (url) { box.innerHTML = `<img src="${url}" alt="">`; box.classList.add('real'); } }); }
  }
  const $ = (s) => root.querySelector(s);
  const box = $('.tc');
  const feedback = $('.tc-feedback');
  const say = (text, who = null) => speak?.(text, who ? { japanese: false, speaker: who } : { japanese: false });

  function reveal(on = true) {
    state.revealed = on;
    box.dataset.revealed = on ? '1' : '0';
    $('.tc-mean').setAttribute('aria-pressed', on ? 'true' : 'false');
  }
  function miss(html) {
    state.wrong += 1;
    sfx?.wrong?.();
    if (state.wrong >= REVEAL_AFTER && !state.revealed) reveal(true);
    feedback.className = 'tc-feedback ng';
    feedback.innerHTML = html;
  }
  function win(i, how) {
    state.done = true;
    sfx?.right?.();
    root.querySelectorAll('.tc-opt').forEach((b) => { b.disabled = true; });
    const btn = root.querySelector(`.tc-opt[data-i="${i}"]`);
    btn?.classList.add('ok');
    if (btn) btn.disabled = false;
    $('.tc-mic')?.setAttribute('disabled', '');
    const o = item.options[i];
    reveal(true);
    feedback.className = 'tc-feedback ok';
    feedback.innerHTML = `✓ ${how === 'mic' ? bi('You said it!', 'こえで いえたね！') : bi('Great!', 'せいかい！')}`;
    if (o) say(o.en);
    onDone?.(o, $('.tc-next'), how);
  }

  // じぶんで いみを 見た（まちがえて 出た ときは ちがう）。部屋に しらせる：住民の おれいは 読まずに 当てた 子には 出ない。
  $('.tc-mean').onclick = () => { if (!state.revealed && !state.done && state.wrong < REVEAL_AFTER) state.peeked = true; reveal(!state.revealed); };
  $('.tc-sp-say').onclick = () => say(item.say, speaker);
  root.querySelectorAll('[data-say]').forEach((b) => { b.onclick = () => say(item.options[+b.dataset.say]?.en || ''); });
  root.querySelectorAll('.tc-opt').forEach((b) => {
    b.onclick = async () => {
      if (state.done || state.busy || b.disabled) return;
      state.busy = true;
      const i = +b.dataset.i;
      let r;
      try { r = await onPick(i); } catch { r = null; }
      state.busy = false;
      if (!r || r.error) { feedback.className = 'tc-feedback'; feedback.innerHTML = bi('Try once more.', 'もう いちど おしてね。'); return; }
      if (r.correct) { win(i, 'pick'); return; }
      b.disabled = true;
      b.classList.add('ng');
      miss(`${bi('Not quite. Listen again!', 'ちがうよ。 もう いちど きいて みよう！')}`);
    };
  });

  const micBtn = $('.tc-mic');
  if (micBtn) {
    micBtn.onclick = () => {
      if (state.done || state.busy) return;
      try { state.rec?.abort?.(); } catch { /* */ }
      let rec;
      try { rec = new Speech(); } catch { micBtn.remove(); return; }
      state.rec = rec;
      rec.lang = 'en-US';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      micBtn.classList.add('on');
      feedback.className = 'tc-feedback';
      feedback.innerHTML = `🎤 ${bi('Listening…', 'きいて いるよ…')}`;
      rec.onresult = async (e) => {
        const text = String(e.results?.[0]?.[0]?.transcript || '').slice(0, 160);
        micBtn.classList.remove('on');
        if (!text || state.done) return;
        state.busy = true;
        let r;
        try { r = await onSaid(text); } catch { r = null; }
        state.busy = false;
        if (!r || r.error) { feedback.className = 'tc-feedback'; feedback.innerHTML = bi('Try once more.', 'もう いちど ためしてね。'); return; }
        const heard = `<span class="tc-heard">“${esc(text)}”</span>`;
        if (r.correct) { win(Number.isInteger(r.pick) ? r.pick : -1, 'mic'); feedback.innerHTML += ` ${heard}`; return; }
        miss(`${r.close ? bi('So close!', 'おしい！') : bi('Not quite.', 'ちがうよ。')} ${bi('I heard', 'きこえた ことば')}: ${heard}`);
      };
      rec.onerror = (e) => {
        micBtn.classList.remove('on');
        feedback.className = 'tc-feedback';
        feedback.innerHTML = e?.error === 'not-allowed'
          ? bi('The mic is off. Pick an answer.', 'マイクが つかえないよ。 えらんで こたえてね。')
          : bi('I could not hear you. Try again.', 'うまく きこえなかったよ。 もう いちど。');
      };
      rec.onend = () => micBtn.classList.remove('on');
      try { rec.start(); } catch { micBtn.classList.remove('on'); }
    };
  }

  return {
    get wrong() { return state.wrong; },
    get revealed() { return state.revealed; },
    get peeked() { return state.peeked; },
    get done() { return state.done; },
    reveal,
    stop() { try { state.rec?.abort?.(); } catch { /* */ } },
  };
}

// ---- 住民の おれい：大きな「GET!」カード（つりの つれた！と 同じ 形）------------------------------
// gift = 部屋が きめた もの { kind: 'food'|'furniture', id, en, ja, icon, item? }。絵は 3D の もけいを 1 回 焼いた もの
// （たべもの＝food-real の foodShots、かぐ＝furniture-real の furnitureShot）。焼けるまでは 絵文字。
export function giftCardHtml(gift, who) {
  if (!gift) return '';
  const where = gift.kind === 'furniture' ? bi('Added to your room things!', 'へやの もちものに 入った！') : bi('Added to your bag!', 'かばんに 入った！');
  return `<div class="tc-gift" translate="no" data-kind="${esc(gift.kind)}">
    <p class="tc-gift-from">🎁 ${bi(`A present from ${esc(who)}!`, `${esc(who)} から おれいの プレゼント！`)}</p>
    <div class="tc-get">GET!<small>ゲット！</small></div>
    <div class="tc-gift-pic"><span class="tc-gift-icon">${esc(gift.icon || '🎁')}</span><img class="tc-gift-img" alt="" hidden></div>
    <div class="tc-gift-name"><strong>${esc(gift.en)}</strong><button type="button" class="tc-sp tc-gift-say" aria-label="Listen">🔊</button></div>
    <small class="tc-gift-ja">${esc(gift.ja)}</small>
    <p class="tc-gift-where">${where}</p>
  </div>`;
}
export function paintGift(root, gift, { speak } = {}) {
  const box = root?.querySelector?.('.tc-gift');
  if (!box || !gift) return;
  const say = () => speak?.(gift.en, { japanese: false });
  box.querySelector('.tc-gift-say').onclick = say;
  say();
  const put = (url) => {
    if (!url || !box.isConnected) return;
    const img = box.querySelector('.tc-gift-img');
    img.src = url; img.hidden = false;
    box.querySelector('.tc-gift-icon').hidden = true;
  };
  try {
    if (gift.kind === 'food') import('./food-real.js').then((m) => m.foodShots([gift.id])).then((s) => put(s?.[gift.id])).catch(() => {});
    else if (gift.kind === 'furniture' && gift.item) import('./furniture-real.js').then((m) => m.furnitureShot(gift.item)).then(put).catch(() => {});
  } catch { /* 絵文字の まま */ }
}
export function thanksNote(thanks, who) {
  if (!thanks || thanks.gift) return '';
  if (thanks.none === 'today') return `<p class="tc-thanks-note">🎁 ${bi(`You got ${esc(who)}'s present today. Come back tomorrow!`, `きょうの ${esc(who)} の おれいは もう もらったよ。 また あしたね！`)}</p>`;
  if (thanks.none === 'slips') return `<p class="tc-thanks-note">🎁 ${bi(`Read carefully and answer with 1 mistake or less to get a present from ${esc(who)}!`, `えいごを よく よんで、まちがい 1 かい までで こたえると ${esc(who)} から プレゼントが もらえるよ！`)}</p>`;
  return '';
}
