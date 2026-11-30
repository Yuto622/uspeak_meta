// キッチンで りょうり（2026-11：増築すると キッチンが できる → りょうりが できる → 住民に あげられる）。
// じぶんの へやの キッチンの まえで「🍳 りょうりを する」（room-world.js が uspeak:cook-open を 出す）→ この 画面。
// ① レシピを えらぶ（3D の 絵・もって いる 数）→ ② 英語で「Put in the egg!」→ 絵から えらんで なべへ（3 つ）→ ③ できた！
// ざいりょうが あるか・へらす・できた りょうりを かばんに 入れるのは 部屋（food:cook）。ここは 見せるだけ。
import { onLangChange } from './i18n.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const bi = (en, ja) => `<span class="en">${en}</span><span class="ja">${ja}</span>`;
const shuffle = (a) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
const art = (id) => (/^[aeiou]/.test(id) ? 'an' : 'a');

export function createCook({ food, send, toast, speak = null, isOnline = () => true }) {
  const state = { recipes: null, dish: null, step: 0, busy: false, pics: {}, view: 'list' };
  const dialog = document.createElement('dialog');
  dialog.id = 'cook-dialog';
  dialog.setAttribute('translate', 'no');
  document.body.append(dialog);
  dialog.addEventListener('close', () => { state.view = 'list'; state.dish = null; state.busy = false; });
  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });

  const have = (id) => food.state.bag.find((b) => b.id === id)?.n || 0;
  const pic = (id, icon) => state.pics[id] ? `<img src="${state.pics[id]}" alt="">` : `<span class="ck-emo">${icon}</span>`;
  const say = (t) => speak?.(t, { japanese: false, rate: 0.9 });

  // 3D の 絵（りょうりと ざいりょう）を 1 回だけ 焼く。焼けるまでは 絵文字。
  function bake() {
    if (!state.recipes) return;
    const ids = [...new Set(state.recipes.flatMap((r) => [r.id, ...r.needs.map((n) => n.id)]))].filter((id) => !state.pics[id]);
    if (!ids.length) return;
    import('./food-real.js').then(({ foodShots }) => foodShots(ids))
      .then((s) => { if (s) { Object.assign(state.pics, s); if (dialog.open) paint(); } }).catch(() => {});
  }

  function open() {
    if (!isOnline()) { toast('クラスに はいって いる ときだけ りょうり できるよ。'); return; }
    state.view = 'list'; state.dish = null;
    if (!state.recipes) send('food:recipes', {});
    paint();
    if (!dialog.open) dialog.showModal();
  }

  function paint() {
    if (state.view === 'steps') return paintSteps();
    if (state.view === 'done') return paintDone();
    const list = state.recipes;
    dialog.innerHTML = `<div class="ck-head"><span class="ck-hat" aria-hidden="true">👩‍🍳</span><div><small>${bi('MY KITCHEN', 'じぶんの キッチン')}</small><h2>${bi('What shall we cook?', 'なにを つくる？')}</h2></div><button type="button" class="ck-x" aria-label="とじる">✕</button></div>
      <p class="ck-tip">${bi('Buy ingredients at the 🛒 Supermarket. Give your dishes to friends — they love it! (♥×2)', 'ざいりょうは 🛒 スーパーで かえるよ。つくった りょうりを 住民に あげると、なかよしが 2 ばい！')}</p>
      <div class="ck-grid">${list ? list.map((r) => {
        const ok = r.needs.every((n) => have(n.id) > 0);
        return `<button type="button" class="ck-card${ok ? ' ok' : ''}" data-id="${r.id}">
          <span class="ck-pic">${pic(r.id, r.icon)}</span><b class="ck-name">${esc(r.en)}</b><small class="ck-ja">${esc(r.ja)}</small>
          <span class="ck-needs">${r.needs.map((n) => `<i class="${have(n.id) ? 'got' : 'no'}" title="${esc(n.en)}">${pic(n.id, n.icon)}<em>${have(n.id) ? '✓' : '×'}</em></i>`).join('')}</span>
          <span class="ck-go">${ok ? bi('Cook!', 'つくる！') : bi('Need more', 'ざいりょうが たりない')}</span></button>`;
      }).join('') : `<p class="ck-wait">…</p>`}</div>`;
    dialog.querySelector('.ck-x').onclick = () => dialog.close();
    for (const b of dialog.querySelectorAll('.ck-card')) b.onclick = () => pick(b.dataset.id);
    bake();
  }

  function pick(id) {
    const r = state.recipes?.find((x) => x.id === id);
    if (!r) return;
    const lack = r.needs.filter((n) => !have(n.id));
    if (lack.length) {
      toast(`🛒 ${lack.map((n) => n.icon + ' ' + n.ja).join('・')} を スーパーで かってね`);
      say(`We need ${lack.map((n) => `${art(n.en)} ${n.en}`).join(' and ')}.`);
      return;
    }
    state.dish = r; state.step = 0; state.view = 'steps';
    say(`Let's make ${r.en}!`);
    paint();
  }

  // ② なべに いれる：英語の 指示を きいて、4 まいの 絵から えらぶ。
  function paintSteps() {
    const r = state.dish, n = r.needs[state.step];
    const pool = state.recipes.flatMap((x) => x.needs).filter((x, i, a) => a.findIndex((y) => y.id === x.id) === i && x.id !== n.id);
    const choices = shuffle([n, ...shuffle(pool).slice(0, 3)]);
    const line = `Put in the ${n.en}!`;
    dialog.innerHTML = `<div class="ck-head"><span class="ck-hat" aria-hidden="true">🍳</span><div><small>${bi(`STEP ${state.step + 1} / ${r.needs.length}`, `ステップ ${state.step + 1} / ${r.needs.length}`)}</small><h2>${esc(r.en)}</h2></div><button type="button" class="ck-x" aria-label="とじる">✕</button></div>
      <div class="ck-stage"><div class="ck-pot"><span class="ck-steam" aria-hidden="true"></span>${r.needs.slice(0, state.step).map((x) => `<i>${pic(x.id, x.icon)}</i>`).join('')}</div>
        <div class="ck-order"><b>${esc(line)}</b><small>${esc(n.ja)} を いれよう</small><button type="button" class="ck-say">🔊</button></div></div>
      <div class="ck-choices">${choices.map((c) => `<button type="button" class="ck-ch" data-id="${c.id}">${pic(c.id, c.icon)}</button>`).join('')}</div>
      <button type="button" class="ck-back">${bi('← Recipes', '← レシピに もどる')}</button>`;
    dialog.querySelector('.ck-x').onclick = () => dialog.close();
    dialog.querySelector('.ck-say').onclick = () => say(line);
    dialog.querySelector('.ck-back').onclick = () => { state.view = 'list'; paint(); };
    say(line);
    for (const b of dialog.querySelectorAll('.ck-ch')) b.onclick = () => {
      if (state.busy) return;
      if (b.dataset.id !== n.id) { b.classList.remove('bad'); void b.offsetWidth; b.classList.add('bad'); import('./sfx.js').then((m) => m.sfx?.judge?.(false)).catch(() => {}); return; }
      import('./sfx.js').then((m) => m.sfx?.judge?.(true)).catch(() => {});
      b.classList.add('good'); state.busy = true;
      setTimeout(() => {
        state.busy = false; state.step += 1;
        if (state.step < r.needs.length) paintSteps();
        else { state.busy = true; send('food:cook', { id: r.id }); dialog.querySelector('.ck-order b').textContent = 'Mix, mix, mix…'; dialog.querySelector('.ck-pot').classList.add('mix'); }
      }, 520);
    };
  }

  function paintDone() {
    const r = state.dish;
    dialog.innerHTML = `<div class="ck-done"><span class="ck-burst" aria-hidden="true"></span><span class="ck-pic big">${pic(r.id, r.icon)}</span>
      <h2>${esc(`You made ${r.en}!`)}</h2><p>${esc(r.ja)} が できた！ かばんに 入ったよ。</p>
      <p class="ck-gift">🎁 ${bi('Give it to a friend on the island — it counts double!', '島の 住民に あげよう。なかよしが 2 ばい！')}</p>
      <div class="ck-row"><button type="button" class="ck-more">${bi('Cook more', 'もっと つくる')}</button><button type="button" class="ck-close">${bi('Done', 'おわる')}</button></div></div>`;
    dialog.querySelector('.ck-more').onclick = () => { state.view = 'list'; paint(); };
    dialog.querySelector('.ck-close').onclick = () => dialog.close();
  }

  function onRecipes(m) { state.recipes = Array.isArray(m?.recipes) ? m.recipes : []; if (dialog.open) paint(); }
  function onCooked(m) {
    food.apply(m);
    state.busy = false;
    if (!state.dish || state.dish.id !== m.id) state.dish = state.recipes?.find((x) => x.id === m.id) || { id: m.id, en: m.en, ja: m.ja, icon: m.icon, needs: [] };
    state.view = 'done';
    say(`Yummy! You made ${m.en}!`);
    if (dialog.open) paint(); else toast(`${m.icon} ${m.ja} が できた！`);
  }
  // 部屋が ことわった（ざいりょうが ない・キッチンが ない・かばんが いっぱい）。
  function onError(m) {
    state.busy = false;
    const why = { 'no kitchen': 'へやを ひろげると キッチンが できるよ（だいくの Ken さんへ）。', missing: 'ざいりょうが たりないよ。🛒 スーパーで かってね。', 'bag full': 'かばんが いっぱい（1 しゅるい 9 こ まで）。', 'not in room': 'じぶんの へやの キッチンで つくってね。', 'too fast': 'ちょっと まってね。' }[m?.reason] || m?.reason;
    toast(why);
    state.view = 'list';
    if (dialog.open) paint();
  }
  onLangChange(() => { if (dialog.open) paint(); });
  addEventListener('uspeak:cook-open', open);
  return { open, onRecipes, onCooked, onError, get busy() { return dialog.open; }, dialog };
}
