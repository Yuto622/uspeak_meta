// 共通の問題画面（Roblox の USpeakFormatUI の見た目と操作）。
//
// `renderFormat(host, fmt, opts)` が 1 問を描く。ヘッダーは形式ごとの色（formats-core の
// FORMAT_META）、右上に ✕、下に 🔊 と ①② の手順つきの吹き出しと「✅ Check / こたえあわせ」。
// 答えはここには無い：`opts.onCheck(answer)` で送り、`ctl.showResult(...)` で○×を描く。
//
// 学習の中身（英単語・日本語の意味）は `.fmt-learn` の中に置き、`translate="no"` を付ける
// （画面ぜんぶを訳す層が触らない。i18n-dom.js の LEARNING）。
import { t as tr, isJa } from './i18n.js';
import { FORMAT_META } from './formats-core.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const KEY_ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
const HOWTO = {
  mc: [['👀', 'えいごを よむ', 'Read the word'], ['👆', 'いみを えらぶ', 'Tap the meaning']],
  match: [['👆', 'えいごを おす', 'Tap a word'], ['🎨', 'おなじ いみを おす（ひっぱって つないでも いいよ）', 'Tap its meaning (or drag to join)']],
  spell: [['👆', 'もじを じゅんばんに おす', 'Tap the letters in order'], ['↩', 'まちがえたら おして もどす', 'Tap a letter to take it back']],
  type: [['⌨', 'もじを うつ', 'Type the letters'], ['⏎', 'Enter で こたえる', 'Press Enter to answer']],
  order: [['👆', 'ことばを じゅんばんに おす', 'Tap the words in order'], ['↩', 'まちがえたら おして もどす', 'Tap a word to take it back']],
  fill: [['👆', 'カードを おすと はいる', 'Tap a card to fill the blank'], ['✅', 'Check を おす', 'Then press Check']],
  listen: [['🔊', 'おとを きく', 'Listen'], ['👆', 'えいごを えらぶ', 'Tap the word']],
  picture: [['🔊', 'おとを きく', 'Listen'], ['👆', 'えを おす', 'Tap the picture']],
  // 文の あなに あう ことば（mc で prompt が ある とき）
  mcPrompt: [['🔊', 'ぶんを きく', 'Listen to the sentence'], ['👆', 'あう ことばを えらぶ', 'Tap the word that fits']],
};

// 英語だけを読み上げる（日本語や記号は読まない）。
const englishOnly = (s) => String(s ?? '').replace(/[^A-Za-z0-9' ,.?!-]+/g, ' ').replace(/\s+/g, ' ').trim();

// 問題文を読むときは 空欄（____）と 日本語のヒント「(月曜)」を落とす（英語の声のまま 読ませる）。
const spoken = (s) => String(s || '').replace(/[（(][^)）]*[\u3040-\u30ff\u4e00-\u9fff][^)）]*[)）]/g, '').replace(/_{2,}/g, ' ').replace(/\s+/g, ' ').trim();

// 上の「いま する こと」の 1 行と すすんだ 数（せんつなぎと 同じ 見た目）。中は translate="no" なので 言語は ここで えらぶ。
const GUIDE = '<div class="fmt-mguide"><p class="fmt-mstep"></p><span class="fmt-mcount"></span></div>';
const L = (ja, en) => (isJa() ? ja : en);
function setGuide(body, step, done = null, total = null) {
  const g = body.querySelector('.fmt-mstep'); if (g) g.innerHTML = step;
  const c = body.querySelector('.fmt-mcount'); if (!c) return;
  c.innerHTML = total ? `${'<i class="on"></i>'.repeat(done)}${'<i></i>'.repeat(Math.max(0, total - done))}<b>${done} / ${total}</b>` : '';
}

// おしたまま ひっぱって おく（つづり・ならべかえ・あなうめ）。タップの 動きは そのまま（ひっぱった ときだけ click を すてる）。
// 入れ物の 中の どこに 描きなおされても 効く ように、入れ物に 1 つだけ つける。ゴーストは 入れ物の 中に absolute で
// （ダイアログの top layer や transform の 下でも ずれない）。
function dragDrop(box, { from, to, onDrop, locked }) {
  let d = null; let skip = false;
  box.addEventListener('click', (e) => { if (skip) { e.stopPropagation(); e.preventDefault(); skip = false; } }, true);
  const targetAt = (x, y) => { const el = document.elementFromPoint(x, y)?.closest?.(to); return el && box.contains(el) ? el : null; };
  const clear = () => box.querySelectorAll('.fmt-over').forEach((x) => x.classList.remove('fmt-over'));
  box.addEventListener('pointerdown', (e) => {
    if (locked() || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const src = e.target.closest?.(from);
    if (!src || src.disabled || !box.contains(src)) return;
    d = { src, id: e.pointerId, x0: e.clientX, y0: e.clientY, ghost: null };
  });
  box.addEventListener('pointermove', (e) => {
    if (!d || e.pointerId !== d.id) return;
    if (!d.ghost) {
      if (Math.hypot(e.clientX - d.x0, e.clientY - d.y0) < 10) return;
      try { box.setPointerCapture(e.pointerId); } catch { /* 古い 端末 */ }
      const r = d.src.getBoundingClientRect(); const b = box.getBoundingClientRect();
      const g = d.src.cloneNode(true);
      g.classList.add('fmt-ghost'); g.removeAttribute('data-i'); g.removeAttribute('data-pos');
      Object.assign(g.style, { position: 'absolute', left: `${r.left - b.left}px`, top: `${r.top - b.top}px`, width: `${r.width}px`, height: `${r.height}px`, margin: '0', pointerEvents: 'none', zIndex: '20' });
      box.append(g);
      d.ghost = g; d.dx = e.clientX - r.left; d.dy = e.clientY - r.top;
      d.src.classList.add('fmt-dragging');
    }
    e.preventDefault();
    const b = box.getBoundingClientRect();
    d.ghost.style.left = `${e.clientX - d.dx - b.left}px`;
    d.ghost.style.top = `${e.clientY - d.dy - b.top}px`;
    clear();
    targetAt(e.clientX, e.clientY)?.classList.add('fmt-over');
  });
  const end = (e) => {
    if (!d || e.pointerId !== d.id) return;
    const cur = d; d = null;
    clear();
    if (!cur.ghost) return; // ふつうの タップ
    cur.ghost.remove(); cur.src.classList.remove('fmt-dragging');
    skip = true; setTimeout(() => { skip = false; }, 0); // はなした 直後の click だけ すてる
    if (e.type === 'pointerup' && !locked()) onDrop(cur.src, targetAt(e.clientX, e.clientY));
  };
  box.addEventListener('pointerup', end);
  box.addEventListener('pointercancel', end);
}

export function renderFormat(host, fmt, { speak = null, onCheck, onQuit, onAnswer = null } = {}) {
  const meta = FORMAT_META[fmt.kind] || FORMAT_META.mc;
  const attempt = fmt.attempt || 1;
  let locked = false, wasRight = false;   // wasRight：○× の あと（せんつなぎの 見出しを「せいかい」に）
  let answer = null;
  const say = (text) => { const en = englishOnly(text); if (en && speak) speak(en, { japanese: false, rate: 0.85 }); };

  host.innerHTML = `<section class="fmt" data-kind="${esc(fmt.kind)}">
    <header class="fmt-head" style="background:${meta.color}">
      <span class="fmt-icon">${meta.icon}</span>
      <div class="fmt-title"><b>${esc(meta.en)}</b><small>${esc(meta.ja)}</small></div>
      ${attempt >= 2 ? `<span class="fmt-again" data-t="もういちど！">もういちど！</span>` : ''}
      <button type="button" class="fmt-quit" aria-label="やめる" data-t-label="やめる">✕</button>
    </header>
    <div class="fmt-body fmt-learn" translate="no"></div>
    <div class="fmt-feedback" role="status" hidden></div>
    <footer class="fmt-foot">
      <button type="button" class="fmt-speak" aria-label="よみあげる" data-t-label="よみあげる">🔊</button>
      <div class="fmt-howto">${(HOWTO[fmt.kind === 'mc' && fmt.prompt ? 'mcPrompt' : fmt.kind] || []).map(([ic, ja, en], i) => `<span><i>${i + 1}</i>${ic} ${isJa() ? esc(ja) : esc(en)}</span>`).join('')}</div>
      <button type="button" class="fmt-check primary"><b>✅ Check</b><small data-t="こたえあわせ">こたえあわせ</small></button>
    </footer>
  </section>`;
  const root = host.querySelector('.fmt');
  const body = root.querySelector('.fmt-body');
  const feedback = root.querySelector('.fmt-feedback');
  const checkBtn = root.querySelector('.fmt-check');
  root.querySelector('.fmt-quit').onclick = () => onQuit?.();
  root.querySelector('.fmt-speak').onclick = () => say(spoken(fmt.prompt) || fmt.word || fmt.say || '');
  // つづり・タイピングは 聞いて 書く（日本語だけを 見て ローマ字に しない）。
  if ((fmt.kind === 'spell' || fmt.kind === 'type') && fmt.say) setTimeout(() => say(fmt.say), 300);

  const submit = () => { if (locked || answer === null || answer === undefined) return; locked = true; checkBtn.disabled = true; onCheck?.(answer); };
  checkBtn.onclick = submit;

  // ---- 形式ごとの中身 ----
  if (fmt.kind === 'mc') {
    checkBtn.hidden = true;
    body.innerHTML = `${GUIDE}${fmt.prompt ? `<h3 class="fmt-q fmt-prompt">${esc(fmt.prompt)}</h3>` : `<h3 class="fmt-q">What is "<span class="fmt-word">${esc(fmt.word)}</span>"?</h3>`}
      <div class="fmt-choices">${fmt.choices.map((c) => `<button type="button" class="fmt-choice" data-v="${esc(c)}">${esc(c)}</button>`).join('')}</div>`;
    setGuide(body, fmt.prompt ? L('👆 ＿＿ に あう ことばを 1つ えらぼう', '👆 Tap the word that fits the blank') : L(`👆 「<b>${esc(fmt.word)}</b>」の いみを 1つ えらぼう`, `👆 Tap the meaning of “<b>${esc(fmt.word)}</b>”`));
    body.querySelectorAll('.fmt-choice').forEach((b) => { b.onclick = () => { if (locked) return; answer = b.dataset.v; b.classList.add('picked'); submit(); }; });
    say(spoken(fmt.prompt) || fmt.word);
  } else if (fmt.kind === 'listen') {
    checkBtn.hidden = true;
    body.innerHTML = `${GUIDE}<button type="button" class="fmt-ear" aria-label="きく"><span class="fmt-ring"></span>🔊</button>
      <div class="fmt-choices fmt-en">${fmt.choices.map((c) => `<button type="button" class="fmt-choice" data-v="${esc(c)}">${esc(c)}</button>`).join('')}</div>`;
    setGuide(body, L('🔊 きいて、おなじ えいごを 1つ えらぼう <em>（🔊 を おすと もう いちど）</em>', '🔊 Listen and tap the same word <em>(tap 🔊 to hear again)</em>'));
    body.querySelector('.fmt-ear').onclick = () => say(fmt.word);
    body.querySelectorAll('.fmt-choice').forEach((b) => { b.onclick = () => { if (locked) return; answer = b.dataset.v; b.classList.add('picked'); submit(); }; });
    say(fmt.word);
  } else if (fmt.kind === 'picture') {
    // 1 年生の いちばん はじめ：きいて、絵を おす。字は いらない。
    checkBtn.hidden = true;
    body.innerHTML = `${GUIDE}<button type="button" class="fmt-ear" aria-label="きく"><span class="fmt-ring"></span>🔊</button>
      <div class="fmt-choices fmt-pics">${fmt.choices.map((c) => `<button type="button" class="fmt-choice fmt-pic" data-v="${esc(c)}">${esc(c)}</button>`).join('')}</div>`;
    setGuide(body, L('🔊 きいて、その えを おそう <em>（🔊 を おすと もう いちど）</em>', '🔊 Listen and tap the picture <em>(tap 🔊 to hear again)</em>'));
    body.querySelector('.fmt-ear').onclick = () => say(fmt.word);
    body.querySelectorAll('.fmt-choice').forEach((b) => { b.onclick = () => { if (locked) return; answer = b.dataset.v; b.classList.add('picked'); submit(); }; });
    say(fmt.word);
  } else if (fmt.kind === 'match') {
    // えいごを おして、おなじ いみを おす → 2まいが おなじ いろに なって せんで つながる（どちらから おしてもよい）。
    // つないだ カードを もう一度 おすと はずれる。ぜんぶ つながると Check が光る。
    const PAIR = ['#e27a2d', '#3f8fd6', '#9b5fd0', '#2fa37a', '#d9668d', '#c9a227'];
    // 上に「いま する こと」を 1 行（えらんだ ことばを 入れて）と つないだ 数。カードの 内がわに つなぐ まる（プラグ）、
    // つないだ 2 まいは 同じ 色・同じ 番号（線が 見えにくい 小さい 画面でも わかる）。
    const cardHtml = (side, i, text) => `<button type="button" class="fmt-card" data-side="${side}" data-i="${i}"><span class="fmt-num"></span><span class="fmt-ctext">${esc(text)}</span><i class="fmt-plug"></i></button>`;
    body.innerHTML = `<div class="fmt-mguide"><p class="fmt-mstep"></p><span class="fmt-mcount"></span></div>
      <div class="fmt-match"><div class="fmt-col fmt-left">${fmt.left.map((en, i) => cardHtml('l', i, en)).join('')}</div>
      <svg class="fmt-lines" aria-hidden="true"></svg>
      <div class="fmt-col fmt-right">${fmt.right.map((ja, i) => cardHtml('r', i, ja)).join('')}</div></div>`;
    const links = new Map(); // left index -> right index
    const colorOf = new Map(); // left index -> pair colour (stays with the word while it is linked)
    let picked = null; // { side, i }
    const svg = body.querySelector('.fmt-lines');
    const card = (side, i) => body.querySelector(`[data-side=${side}][data-i="${i}"]`);
    const draw = (colors = null) => {
      const box = body.querySelector('.fmt-match').getBoundingClientRect();
      svg.setAttribute('viewBox', `0 0 ${box.width} ${box.height}`);
      const mid = (el) => { const q = el.querySelector('.fmt-plug').getBoundingClientRect(); return [q.left + q.width / 2 - box.left, q.top + q.height / 2 - box.top]; };
      svg.innerHTML = [...links.entries()].map(([l, r]) => {
        const [x1, y1] = mid(card('l', l));
        const [x2, y2] = mid(card('r', r));
        const stroke = colors ? colors[l] : colorOf.get(l);
        const dx = (x2 - x1) / 2;
        return `<path d="M${x1} ${y1} C${x1 + dx} ${y1} ${x2 - dx} ${y2} ${x2} ${y2}" fill="none" stroke="${stroke}" stroke-width="5" stroke-linecap="round"/>`;
      }).join('') + '<path class="fmt-temp" fill="none" stroke="#ffb800" stroke-width="5" stroke-linecap="round" stroke-dasharray="2 9"/>';
      answer = links.size === fmt.left.length ? fmt.left.map((_, i) => fmt.right[links.get(i)]) : null;
      checkBtn.disabled = !answer;
      checkBtn.classList.toggle('ready', !!answer && !locked);
      body.querySelectorAll('.fmt-card').forEach((c) => {
        const i = Number(c.dataset.i);
        const l = c.dataset.side === 'l' ? (links.has(i) ? i : null) : [...links.entries()].find(([, r]) => r === i)?.[0] ?? null;
        c.classList.toggle('linked', l !== null);
        c.style.setProperty('--pair', l !== null ? (colors ? colors[l] : colorOf.get(l)) : '');
        c.classList.toggle('picked', !!picked && picked.side === c.dataset.side && picked.i === i);
        c.querySelector('.fmt-num').textContent = l !== null ? String((order.indexOf(l) + 1) || l + 1) : '';
      });
      body.querySelector('.fmt-match').dataset.waiting = picked ? (picked.side === 'l' ? 'r' : 'l') : (links.size < fmt.left.length ? 'l' : '');
      // いま する こと（えらんだ ことばを 入れる）
      const n = fmt.left.length; const done = links.size;
      const ja = isJa();
      let step;
      if (locked) step = wasRight ? (ja ? '🎉 せいかい！' : '🎉 Correct!') : (ja ? '👀 こたえを みてね' : '👀 Look at the answer');
      else if (picked?.side === 'l') step = ja ? `「<b>${esc(fmt.left[picked.i])}</b>」の いみは どれ？ <em>みぎから えらぼう 👉</em>` : `What does “<b>${esc(fmt.left[picked.i])}</b>” mean? <em>Tap it on the right 👉</em>`;
      else if (picked?.side === 'r') step = ja ? `「<b>${esc(fmt.right[picked.i])}</b>」は えいごで どれ？ <em>👈 ひだりから えらぼう</em>` : `Which English word is “<b>${esc(fmt.right[picked.i])}</b>”? <em>👈 Tap it on the left</em>`;
      else if (done === n) step = ja ? '✅ ぜんぶ つないだね！ <em>した の Check を おそう</em>' : '✅ All joined! <em>Press Check below</em>';
      else if (done === 0) step = ja ? '👆 ひだりの えいごを 1つ えらぼう' : '👆 Tap an English word on the left';
      else step = ja ? '👆 つぎの えいごを えらぼう <em>（つないだ カードを おすと はずれるよ）</em>' : '👆 Tap the next word <em>(tap a joined card to undo)</em>';
      body.querySelector('.fmt-mstep').innerHTML = step;
      body.querySelector('.fmt-mcount').innerHTML = `${'<i class="on"></i>'.repeat(done)}${'<i></i>'.repeat(n - done)}<b>${done} / ${n}</b>`;
    };
    const nextColor = () => PAIR.find((c) => ![...colorOf.values()].includes(c)) || PAIR[0];
    const order = []; // つないだ 順（番号に つかう）
    const forget = (k) => { links.delete(k); colorOf.delete(k); const at = order.indexOf(k); if (at >= 0) order.splice(at, 1); };
    const connect = (l, r) => {
      for (const [k, v] of links) if (v === r) forget(k);
      if (!links.has(l)) { colorOf.set(l, nextColor()); order.push(l); }
      links.set(l, r);
      picked = null;
      say(fmt.left[l]);
      draw();
    };
    const unlink = (side, i) => {
      const l = side === 'l' ? i : [...links.entries()].find(([, r]) => r === i)?.[0];
      if (l === undefined || !links.has(l)) return false;
      forget(l); picked = null; draw();
      return true;
    };
    const tap = (side, i) => {
      if (locked) return;
      if (picked && picked.side !== side) { connect(side === 'r' ? picked.i : i, side === 'r' ? i : picked.i); return; }
      if (picked && picked.side === side && picked.i === i) { picked = null; draw(); return; }
      if (!picked && unlink(side, i)) return;
      picked = { side, i };
      if (side === 'l') say(fmt.left[i]);
      draw();
    };
    // おして つなぐ（タップ 2 回）と、おしたまま ひっぱって つなぐ（ドラッグ）の どちらでも よい。
    // ひっぱって いる あいだ、まるから 指まで 点線が のびる。はなした ところが 反対の 列の カードなら つなぐ。
    let drag = null; // { side, i, id, x0, y0, moved }
    let skipClick = false;
    const tempLine = (x, y) => {
      const t = svg.querySelector('.fmt-temp'); if (!t) return;
      if (!drag?.moved) { t.setAttribute('d', ''); return; }
      const box = body.querySelector('.fmt-match').getBoundingClientRect();
      const q = card(drag.side, drag.i).querySelector('.fmt-plug').getBoundingClientRect();
      const x1 = q.left + q.width / 2 - box.left; const y1 = q.top + q.height / 2 - box.top;
      const x2 = x - box.left; const y2 = y - box.top; const dx = (x2 - x1) / 2;
      t.setAttribute('d', `M${x1} ${y1} C${x1 + dx} ${y1} ${x2 - dx} ${y2} ${x2} ${y2}`);
    };
    const cardAt = (x, y) => document.elementFromPoint(x, y)?.closest?.('.fmt-match .fmt-card');
    body.querySelectorAll('.fmt-card').forEach((c) => {
      c.onclick = () => { if (skipClick) { skipClick = false; return; } tap(c.dataset.side, Number(c.dataset.i)); };
      c.addEventListener('pointerdown', (e) => {
        if (locked || (e.pointerType === 'mouse' && e.button !== 0)) return;
        drag = { side: c.dataset.side, i: Number(c.dataset.i), id: e.pointerId, x0: e.clientX, y0: e.clientY, moved: false };
        try { c.setPointerCapture(e.pointerId); } catch { /* 古い 端末 */ }
      });
      c.addEventListener('pointermove', (e) => {
        if (!drag || e.pointerId !== drag.id) return;
        if (!drag.moved && Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < 10) return;
        if (!drag.moved) { drag.moved = true; picked = { side: drag.side, i: drag.i }; if (drag.side === 'l') say(fmt.left[drag.i]); draw(); }
        e.preventDefault();
        tempLine(e.clientX, e.clientY);
        body.querySelectorAll('.fmt-card.hover').forEach((h) => h.classList.remove('hover'));
        const over = cardAt(e.clientX, e.clientY);
        if (over && over.dataset.side !== drag.side) over.classList.add('hover');
      });
      const end = (e) => {
        if (!drag || e.pointerId !== drag.id) return;
        const d = drag; drag = null;
        body.querySelectorAll('.fmt-card.hover').forEach((h) => h.classList.remove('hover'));
        tempLine(0, 0);
        if (!d.moved) return; // ふつうの タップ（click が うごく）
        skipClick = true; setTimeout(() => { skipClick = false; }, 0);
        const over = e.type === 'pointerup' ? cardAt(e.clientX, e.clientY) : null;
        if (over && over.dataset.side !== d.side && !locked) {
          const j = Number(over.dataset.i);
          connect(d.side === 'l' ? d.i : j, d.side === 'l' ? j : d.i);
        } else draw(); // とちゅうで はなした：えらんだ まま（つぎに タップで つなげる）
      };
      c.addEventListener('pointerup', end);
      c.addEventListener('pointercancel', end);
    });
    checkBtn.disabled = true;
    requestAnimationFrame(() => draw());
    window.addEventListener('resize', () => draw(), { once: false });
    root._drawLines = draw;
    root._links = links;
  } else if (fmt.kind === 'spell' || fmt.kind === 'order') {
    // 下の カードを じゅんばんに おすと、上の こたえの ならびに 入る。入れた カードを おすと 下に もどる。
    // （前は「2まい おして いれかえ」だったが、何を すればいいか 分からない子が 多かった。）
    const items = fmt.kind === 'spell' ? fmt.letters : fmt.words;
    const n = items.length;
    body.innerHTML = `${GUIDE}${fmt.ja ? `<p class="fmt-ja">${esc(fmt.ja)}</p>` : ''}
      <div class="fmt-build" aria-label="${isJa() ? 'こたえ' : 'Your answer'}"></div>
      <div class="fmt-bank"></div>
      <div class="fmt-tools"><button type="button" class="fmt-undo">↩ <span>${isJa() ? 'ひとつ もどす' : 'Undo'}</span></button><button type="button" class="fmt-clear">🧹 <span>${isJa() ? 'ぜんぶ もどす' : 'Clear'}</span></button></div>`;
    const build = body.querySelector('.fmt-build');
    const bank = body.querySelector('.fmt-bank');
    const placed = [];
    const paint = (states = null) => {
      build.innerHTML = Array.from({ length: n }, (_, pos) => {
        const idx = placed[pos];
        if (idx === undefined) return `<span class="fmt-slot${pos === placed.length ? ' next' : ''}" data-pos="${pos}"><i>${pos + 1}</i></span>`;
        return `<button type="button" class="fmt-slot filled ${states ? states[pos] || '' : ''}" data-pos="${pos}">${esc(items[idx])}</button>`;
      }).join('');
      bank.innerHTML = items.map((it, i) => `<button type="button" class="fmt-tile${placed.includes(i) ? ' used' : ''}" data-i="${i}" ${placed.includes(i) ? 'disabled' : ''}>${esc(it)}</button>`).join('');
      answer = placed.length === n ? placed.map((i) => items[i]) : null;
      checkBtn.disabled = !answer;
      checkBtn.classList.toggle('ready', !!answer && !locked);
      const what = fmt.kind === 'spell' ? L('もじ', 'letters') : L('ことば', 'words');
      if (!locked) setGuide(body, placed.length === n ? L('✅ ならべたね！ <em>した の Check を おそう（カードを おすと もどせるよ）</em>', '✅ Done! <em>Press Check below (tap a card to take it back)</em>')
          : placed.length === 0 ? L(`👆 したの ${what}を じゅんばんに おそう <em>（ひっぱって ならべても いいよ）</em>`, `👆 Tap the ${what} in order <em>(or drag them up)</em>`)
            : L(`👆 ${placed.length + 1} ばんめの ${what}を えらぼう <em>（ひっぱって いれかえも できるよ）</em>`, `👆 Pick ${what === 'letters' ? 'letter' : 'word'} no. ${placed.length + 1} <em>(drag to swap)</em>`), placed.length, n);
      build.querySelectorAll('.fmt-slot.filled').forEach((el) => { el.onclick = () => { if (locked) return; placed.splice(Number(el.dataset.pos), 1); paint(); }; });
      bank.querySelectorAll('.fmt-tile:not(.used)').forEach((el) => { el.onclick = () => { if (locked || placed.length >= n) return; placed.push(Number(el.dataset.i)); if (fmt.kind === 'order') say(items[Number(el.dataset.i)]); paint(); }; });
    };
    // ひっぱって おく：下の カード → 上の わく（おいた 場所に はいる）、上の カード → べつの わく（いれかえ）・下（もどす）。
    dragDrop(body, {
      from: '.fmt-tile:not(.used), .fmt-slot.filled', to: '.fmt-slot, .fmt-build, .fmt-bank', locked: () => locked,
      onDrop: (src, target) => {
        if (!target) return;
        const at = target.dataset.pos !== undefined ? Math.min(Number(target.dataset.pos), placed.length) : placed.length;
        if (src.classList.contains('fmt-tile')) {
          if (target.closest('.fmt-bank') || placed.length >= n) return;
          const i = Number(src.dataset.i);
          placed.splice(at, 0, i);
          if (fmt.kind === 'order') say(items[i]);
        } else {
          const from = Number(src.dataset.pos); const [i] = placed.splice(from, 1);
          if (!target.closest('.fmt-bank')) placed.splice(Math.min(at, placed.length), 0, i);
        }
        paint();
      },
    });
    body.querySelector('.fmt-undo').onclick = () => { if (!locked && placed.length) { placed.pop(); paint(); } };
    body.querySelector('.fmt-clear').onclick = () => { if (!locked) { placed.length = 0; paint(); } };
    paint();
    root._paintTiles = (states) => paint(states);
  } else if (fmt.kind === 'fill') {
    body.innerHTML = `${GUIDE}${fmt.ja ? `<p class="fmt-ja">${esc(fmt.ja)}</p>` : ''}
      <p class="fmt-sentence fmt-en"><span>${esc(fmt.before)}</span> <span class="fmt-blank" data-v=""></span> <span>${esc(fmt.after)}</span></p>
      <div class="fmt-choices fmt-en fmt-cards">${fmt.cards.map((c) => `<button type="button" class="fmt-choice" data-v="${esc(c)}">${esc(c)}</button>`).join('')}</div>`;
    const blank = body.querySelector('.fmt-blank');
    const set = (v) => {
      answer = v || null;
      blank.textContent = v || '';
      blank.dataset.v = v || '';
      blank.classList.toggle('filled', !!v);
      body.querySelectorAll('.fmt-cards .fmt-choice').forEach((b) => { b.classList.toggle('used', b.dataset.v === v); });
      checkBtn.disabled = !answer;
      checkBtn.classList.toggle('ready', !!answer && !locked);
      setGuide(body, answer ? L(`✅ 「<b>${esc(answer)}</b>」を いれたね <em>した の Check を おそう（□ を おすと もどせるよ）</em>`, `✅ You put in “<b>${esc(answer)}</b>” <em>Press Check below (tap the box to undo)</em>`)
        : L('👆 □ に はいる カードを えらぼう <em>（ひっぱって いれても いいよ）</em>', '👆 Pick the card for the box <em>(or drag it in)</em>'));
    };
    dragDrop(body, { from: '.fmt-cards .fmt-choice', to: '.fmt-blank, .fmt-sentence', locked: () => locked, onDrop: (src, target) => { if (target) set(src.dataset.v); } });
    body.querySelectorAll('.fmt-cards .fmt-choice').forEach((b) => { b.onclick = () => { if (locked) return; set(b.dataset.v === answer ? '' : b.dataset.v); }; });
    blank.onclick = () => { if (!locked) set(''); };
    set('');
    say(`${fmt.before} ${fmt.after}`);
  } else if (fmt.kind === 'type') {
    const n = fmt.length;
    let typed = '';
    body.innerHTML = `${GUIDE}<p class="fmt-ja">${esc(fmt.ja)}</p>
      <div class="fmt-boxes">${Array.from({ length: n }, (_, i) => `<span class="fmt-box" data-i="${i}"></span>`).join('')}</div>
      ${fmt.hint ? `<p class="fmt-hint">💡 ${isJa() ? 'ヒント：さいしょの もじは' : 'Hint: the first letter is'}「 <b>${esc(fmt.hint)}</b> 」</p>` : ''}
      <div class="fmt-keys">${KEY_ROWS.map((row, r) => `<div class="fmt-keyrow">${r === 2 ? '<button type="button" class="fmt-key fmt-key-del" data-k="⌫"><b>⌫</b><small>けす</small></button>' : ''}${[...row].map((k) => `<button type="button" class="fmt-key" data-k="${k}">${k}</button>`).join('')}${r === 2 ? '<button type="button" class="fmt-key fmt-key-enter" data-k="⏎" disabled><b>Enter ⏎</b></button>' : ''}</div>`).join('')}</div>`;
    const boxes = [...body.querySelectorAll('.fmt-box')];
    const enter = body.querySelector('.fmt-key-enter');
    const paint = () => {
      boxes.forEach((b, i) => { b.textContent = typed[i] || ''; b.classList.toggle('filled', !!typed[i]); b.classList.toggle('next', i === typed.length && !locked); });
      enter.disabled = typed.length < n; answer = typed.length === n ? typed : null; checkBtn.disabled = !answer;
      if (!locked) setGuide(body, typed.length === n ? L('✅ うてたね！ <em>Enter か Check を おそう</em>', '✅ Done! <em>Press Enter or Check</em>')
          : L(`⌨ えいごで うとう <em>（あと ${n - typed.length} もじ・まちがえたら ⌫）</em>`, `⌨ Type it in English <em>(${n - typed.length} more · ⌫ to fix)</em>`), typed.length, n);
    };
    const press = (k) => {
      if (locked) return;
      if (k === '⌫') typed = typed.slice(0, -1);
      else if (k === '⏎') { if (typed.length === n) submit(); return; }
      else if (/^[a-z]$/i.test(k) && typed.length < n) typed += k;
      paint();
    };
    body.querySelectorAll('.fmt-key').forEach((b) => { b.onclick = () => press(b.dataset.k); });
    root._onKey = (e) => {
      if (locked) return;
      if (e.key === 'Backspace') { press('⌫'); e.preventDefault(); } else if (e.key === 'Enter') { press('⏎'); e.preventDefault(); } else if (/^[a-zA-Z]$/.test(e.key)) { press(e.key); e.preventDefault(); }
    };
    window.addEventListener('keydown', root._onKey);
    paint();
    root._paintBoxes = (states) => boxes.forEach((b, i) => { b.classList.remove('ok', 'ng'); if (states?.[i]) b.classList.add(states[i]); });
    root._reveal = (word) => { typed = String(word); paint(); boxes.forEach((b) => { b.classList.remove('ng'); b.classList.add('ok'); }); };
  }

  // ---- ○× ----
  // pic … こたえの 絵（サーバーが こたえの あとに だけ 送る。問題の 前に 見せると 答えに なる：「🥛 I drink ____」）。
  function showResult(correct, { diff = null, reveal = null, escaped = false, pic = '' } = {}) {
    locked = true; wasRight = !!correct;
    if (fmt.kind !== 'match') setGuide(body, correct ? L('🎉 せいかい！', '🎉 Correct!') : L('👀 こたえを みてね', '👀 Look at the answer'));
    feedback.hidden = false;
    feedback.className = `fmt-feedback ${correct ? 'ok' : 'ng'}`;
    if (correct) {
      feedback.innerHTML = `<b>🎉 Correct!</b><small data-t="せいかい！">せいかい！</small>`;
      confetti(root);
    } else {
      feedback.innerHTML = escaped ? `<b>Not quite…</b><small data-t="こたえは こちら">こたえは こちら</small>` : `<b>Not quite…</b><small data-t="もういちど！">もういちど！</small>`;
    }
    if (pic) feedback.insertAdjacentHTML('afterbegin', `<span class="fmt-picans" aria-hidden="true">${esc(pic)}</span>`);
    if (fmt.kind === 'mc' || fmt.kind === 'listen' || fmt.kind === 'fill' || fmt.kind === 'picture') {
      const want = reveal?.answer;
      body.querySelectorAll('.fmt-choice').forEach((b) => {
        if (b.classList.contains('picked') || (fmt.kind === 'fill' && b.classList.contains('used'))) b.classList.add(correct ? 'right' : 'wrong');
        if (!correct && want && b.dataset.v === want) b.classList.add('right');
      });
      if (fmt.kind === 'fill' && !correct && want) { const blank = body.querySelector('.fmt-blank'); blank.textContent = want; blank.classList.add('right'); }
    }
    if (fmt.kind === 'match') {
      const colors = correct ? fmt.left.map(() => '#2f8f5b') : (diff || []).map((d) => (d === 'ok' ? '#2f8f5b' : '#c43d2e'));
      root._drawLines(colors);
      if (!correct && reveal?.pairs) {
        setTimeout(() => {
          root._links.clear();
          for (const p of reveal.pairs) root._links.set(fmt.left.indexOf(p.en), fmt.right.indexOf(p.ja));
          root._drawLines(fmt.left.map(() => '#2f8f5b'));
        }, 900);
      }
    }
    if (fmt.kind === 'spell' || fmt.kind === 'order') {
      root._paintTiles(correct ? answer.map(() => 'ok') : (diff || []));
      if (!correct && reveal) {
        const text = reveal.sentence || reveal.answer || '';
        body.insertAdjacentHTML('beforeend', `<p class="fmt-answer">Answer: <b>${esc(text)}</b></p>`);
      }
    }
    // まちがえたら 正しい 英語を 声でも きかせる（読めない 子にも 答えが とどく）。
    if (!correct && reveal) {
      const en = fmt.kind === 'picture' ? fmt.word : (reveal.sentence || reveal.answer || (reveal.pairs ? '' : fmt.word) || '');
      if (/[A-Za-z]/.test(en)) setTimeout(() => say(en), 350);
    }
    if (fmt.kind === 'type') {
      if (correct) root._paintBoxes(answer.split('').map(() => 'ok'));
      else if (reveal?.answer) root._reveal(reveal.answer);
      else root._paintBoxes(diff || []);
    }
  }

  function destroy() { if (root._onKey) window.removeEventListener('keydown', root._onKey); }

  return { showResult, destroy, get answer() { return answer; } };
}

// 紙吹雪。CSS だけで散って消える 24 枚。
export function confetti(root) {
  const box = document.createElement('div');
  box.className = 'fmt-confetti';
  box.setAttribute('aria-hidden', 'true');
  const colors = ['#e27a2d', '#ffd246', '#58a0dc', '#78c882', '#b27aff', '#ff963c'];
  box.innerHTML = Array.from({ length: 24 }, (_, i) => `<i style="left:${(i / 24) * 100}%;background:${colors[i % colors.length]};animation-delay:${(i % 6) * 60}ms;animation-duration:${900 + (i % 5) * 120}ms"></i>`).join('');
  root.append(box);
  setTimeout(() => box.remove(), 1800);
}

// 「もういちど」のための小さな一言。
export const RETRY_WORD = { ja: 'もういちど！', en: 'One more time!' };
export const tr2 = tr;
