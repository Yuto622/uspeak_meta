// 左の「つぎに やること」（/admin/tasks の はじめの100）。
// 中身は ぜんぶ 部屋が 決める（tasks:state）。ここは ならべるだけで、すんだかどうかも コインも 決めない。
// ページにしか 分からない こと（画面を ひらいた・はなしかけた）は task:ui で 名前だけ 言う（部屋が 一覧と てらす）。
//
// 置き場所は 左の クエストの 入れ物（.quest-panel）の いちばん 上。U-Speak島では 島の クエストの 上に、
// ほかの 島（.on-errand-island で 入れ物が 消える 島）では 入れ物ごと 出して カードだけ 見せる（tasks.css）。
import { isJa, onLangChange, t as tr } from './i18n.js';

const FOLD_KEY = 'uspeak-tasks-fold-v2';   // v2（2026-11）：パソコンも はじめは たたむ（いまの 1 つだけ 1 行）
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function createTaskCard({ send = () => {}, isOnline = () => false, guide = null, openHomework = null } = {}) {
  const panel = document.querySelector('.quest-panel');
  const card = document.createElement('section');
  card.id = 'task-card';
  card.hidden = true;
  card.setAttribute('aria-live', 'polite');
  if (panel) panel.prepend(card); else document.body.append(card);

  let data = null;
  let cheer = null;
  let cheerTimer = 0;
  let asking = '';       // 「スキップする？」と きいて いる タスク
  let askTimer = 0;
  // スマホの 横もちは 画面が せまいので、はじめは たたんで 札だけ（ひらけば そのまま 覚える）。
  // スマホの 横もちは 保存を 読まず いつも たたんで はじめる（PC で ひらいた 覚えが スマホに 効くと 画面の 半分が カードに なる）。
  const phone = () => matchMedia('(pointer: coarse) and (orientation: landscape) and (max-height: 1100px)').matches;
  // 2026-11：パソコンも はじめは たたむ（原神・ゼルダの ように いまの 目的 1 行だけ。ひらいた 子は 覚える）。
  let folded = true;
  if (!phone()) { try { const saved = localStorage.getItem(FOLD_KEY); if (saved !== null) folded = saved === '1'; } catch { /* private mode */ } }

  const text = (task) => (isJa() ? task.ja : (task.en || task.ja));

  // 先生が くばった 宿題（部屋が いちばん いそぐ 1 つを 送る。のこって いない 日は なし）。
  const dueText = (hw) => {
    if (hw.daysLeft === null || hw.daysLeft === undefined) return '';
    if (hw.overdue) return tr('しめきり すぎ');
    if (hw.daysLeft === 0) return tr('きょう まで');
    if (hw.daysLeft === 1) return tr('あした まで');
    return tr('あと {0}にち', [hw.daysLeft]);
  };

  function render() {
    try { dispatchEvent(new CustomEvent('uspeak:tasks', { detail: data })); } catch { /* 古い ブラウザ */ }   // 島の ものがたり（island-story.js）
    const hw = data?.homework || null;
    const on = !!data && isOnline() && (!data.all || !!hw || data.skipped > 0);
    // 光の 道は 宿題が あれば しゅくだいの いえへ（1 わくめ と 同じ）。
    guide?.set(on ? (hw ? { ...data, tasks: [{ id: `hw:${hw.id}`, have: hw.answered, go: hw.go }, ...(data.tasks || [])] } : data) : null);
    card.hidden = !on;
    panel?.classList.toggle('has-tasks', on);
    if (!on) return;
    const ch = data.chapter || null;
    const pct = hw ? Math.round((hw.answered / Math.max(1, hw.total)) * 100) : (ch ? Math.round((ch.done / Math.max(1, ch.size)) * 100) : 100);
    // スキップ：かくす だけ（すんだ ことには ならない・コインも 出ない）。2 回 おして きめる（まちがえて おさない ように）。
    const skipBtn = (task) => `<button type="button" class="task-skip-btn" data-skip="${esc(task.id)}">${asking === task.id ? `⏭ ${tr('スキップする？ もう いちど おす')}` : `⏭ ${tr('スキップ')}`}</button>`;
    const count = !ch ? '' : data.framing === 'left'
      ? tr('あと {0}こ', [ch.size - ch.done])
      : tr('{0}こ できた', [ch.done]);
    // 宿題が ある ときは 宿題が「いまの 1 つ」、アクティビティは 下の 小さい 一覧に。
    const [first, ...rest] = hw ? [null, ...data.tasks] : data.tasks;
    const meter = (task) => (task.need > 1
      ? `<span class="task-meter"><i style="width:${Math.round((task.have / task.need) * 100)}%"></i></span><b class="task-count">${task.have} / ${task.need}</b>`
      : '');
    const reward = (task) => (task.coins > 0 ? `<span class="task-coins">🪙 ${task.coins}</span>` : (task.xp > 0 ? `<span class="task-coins">✧ ${task.xp} XP</span>` : ''));
    card.classList.toggle('folded', folded);
    panel?.classList.toggle('tasks-folded', folded);
    card.innerHTML = `
      <button type="button" class="task-head" aria-expanded="${!folded}">
        <span class="task-eyebrow">${tr('つぎに やること')}</span>
        <span class="task-chapter">${hw
          ? `📝 ${tr('しゅくだい')} ${hw.answered} / ${hw.total}${dueText(hw) ? ` · ${esc(dueText(hw))}` : ''}`
          : (ch ? `${esc(isJa() && ch.name ? ch.name : tr('しょう {0}', [ch.n]))} · ${count}` : tr('スキップした タスクが あるよ'))}</span>
        <span class="task-fold" aria-hidden="true">${folded ? '▾' : '▴'}</span>
      </button>
      <div class="task-bar" aria-hidden="true"><i style="width:${pct}%"></i></div>
      <button type="button" class="task-story-btn">📖 ${tr('しまの ものがたり')}</button>
      ${folded && (hw || first) ? `<div class="task-mini">
        <span class="task-mini-text">${hw ? `📝 ${esc(hw.title)}` : `🎯 ${esc(text(first))}`}</span>
        ${hw ? `<b>${hw.answered}/${hw.total}</b>` : (first.need > 1 ? `<b>${first.have}/${first.need}</b>` : '')}
        ${guide?.available ? `<button type="button" class="task-walk-btn task-mini-walk" aria-pressed="${!!guide.walking}" aria-label="${guide.walking ? tr('あるくのを とめる') : tr('じどうで あるく')}" title="${guide.walking ? tr('あるくのを とめる') : tr('じどうで あるく')}">${guide.walking ? '⏹' : guide.task?.go?.ui ? '👆' : '🚶'}</button>` : ''}
      </div>` : ''}

      ${cheer ? `<div class="task-cheer">✓ ${esc(cheer)}</div>` : ''}
      ${hw ? `<div class="task-now task-hw${hw.overdue ? ' late' : ''}">
        <span class="task-hw-tag">📝 ${tr('しゅくだい')}${dueText(hw) ? ` · ${esc(dueText(hw))}` : ''}</span>
        <strong translate="no">${esc(hw.title)}</strong>
        <div class="task-row"><span class="task-meter"><i style="width:${pct}%"></i></span><b class="task-count">${hw.answered} / ${hw.total}</b></div>
        ${openHomework ? `<button type="button" class="task-hw-go">▶ ${tr('しゅくだいを する')}</button>` : ''}
        ${hw.more > 0 ? `<small>${tr('ほかに {0}こ', [hw.more])}</small>` : ''}
        ${guide?.available ? `<button type="button" class="task-walk-btn" aria-pressed="${!!guide.walking}">${guide.walking ? `⏹ ${tr('あるくのを とめる')}` : guide.task?.go?.ui ? `👆 ${tr('かわりに おして もらう')}` : `🚶 ${tr('じどうで あるく')}`}</button>` : ''}
        ${guide?.available ? `<button type="button" class="task-guide-btn" aria-pressed="${guide.shown}">🧭 ${guide.shown ? tr('みちを けす') : tr('みちを 出す')}</button>` : ''}
      </div>` : ''}
      ${first ? `<div class="task-now">
        <strong>${esc(text(first))}</strong>
        ${first.where && isJa() ? `<small>📍 ${esc(first.where)}</small>` : ''}
        <div class="task-row">${meter(first)}${reward(first)}</div>
        ${guide?.available ? `<button type="button" class="task-walk-btn" aria-pressed="${!!guide.walking}">${guide.walking ? `⏹ ${tr('あるくのを とめる')}` : guide.task?.go?.ui ? `👆 ${tr('かわりに おして もらう')}` : `🚶 ${tr('じどうで あるく')}`}</button>` : ''}
        ${guide?.available ? `<button type="button" class="task-guide-btn" aria-pressed="${guide.shown}">🧭 ${guide.shown ? tr('みちを けす') : tr('みちを 出す')}</button>` : ''}
        ${skipBtn(first)}
      </div>` : ''}
      ${rest.length ? `<ol class="task-next">${rest.map((task) => `<li><span>${esc(text(task))}</span>${task.need > 1 ? `<b>${task.have}/${task.need}</b>` : ''}</li>`).join('')}</ol>` : ''}
      ${ch && ch.reward > 0 ? `<p class="task-goal">${tr('この しょうを おえると 🪙 {0}', [ch.reward])}</p>` : ''}
      ${data.skipped > 0 ? `<button type="button" class="task-unskip-btn">↩ ${tr('スキップした {0}こ を もどす', [data.skipped])}</button>` : ''}`;
  }

  addEventListener('uspeak:task-walk', () => { if (!guide?.walking) guide?.walk(); render(); });   // 📖 しまの ものがたりの「つぎの やることへ」
  card.addEventListener('click', (e) => {
    if (e.target.closest('.task-story-btn')) { dispatchEvent(new CustomEvent('uspeak:story-open')); return; }
    if (e.target.closest('.task-walk-btn')) { guide?.walk(); render(); return; }
    if (e.target.closest('.task-guide-btn')) { guide?.toggle(); render(); return; }
    if (e.target.closest('.task-hw-go')) { openHomework?.(); return; }
    const sk = e.target.closest('.task-skip-btn');
    if (sk) {
      const id = sk.dataset.skip;
      if (asking !== id) { asking = id; clearTimeout(askTimer); askTimer = setTimeout(() => { asking = ''; render(); }, 4000); render(); return; }
      asking = ''; clearTimeout(askTimer);
      send('task:skip', { id });
      return;
    }
    if (e.target.closest('.task-unskip-btn')) { send('task:unskip', {}); return; }
    if (!e.target.closest('.task-head')) return;
    folded = !folded;
    if (!phone()) { try { localStorage.setItem(FOLD_KEY, folded ? '1' : '0'); } catch { /* private mode */ } }
    render();
  });
  // スマホの 横もち：カードの そとを さわったら たたむ（島を 見るのが 先）。
  document.addEventListener('pointerdown', (e) => {
    if (folded || !phone() || card.hidden || card.contains(e.target)) return;
    folded = true; render();
  }, { capture: true, passive: true });

  onLangChange(render);

  // ---- ページにしか 分からない こと ---------------------------------------------
  const sent = new Set();
  const ui = (name, once = true) => {
    if (!isOnline()) return;
    if (once && sent.has(name)) return;
    sent.add(name);
    send('task:ui', { name });
  };
  document.addEventListener('click', (e) => {
    const el = e.target.closest?.('button, a, [data-quest], .mi-poi');
    if (!el) return;
    if (el.matches('#journal')) ui('wordbook');
    // 2D の 地図は 出なく した（2026-11）：「しまの ちず」も 🌍 せかいを えらぶ、「お店を おす」は その カード。
    else if (el.matches('#mapbtn, #flight-button')) { ui('worldmap'); ui('homemap'); }
    else if (el.closest('#rpg-dialog .wm-card, #mini-pick .mp-card')) ui('homemap_poi');
    else if (el.matches('[data-fish-tab="book"], [data-fw-tab="dex"], .fw-dexdock, .fw-dexdock *')) ui('fishdex');
    else if (el.matches('#rank-button')) ui('ranking');
    else if (el.matches('[data-ride]')) ui('ride');
    else if (el.closest('#fishing-content') && el.matches('[data-item]')) ui('equip');
    else if (el.closest('#main-island') && el.closest('.mi-poi, .mi-sheet-card, .wm-card, .mi-list button')) ui('homemap_poi');
    else if (el.matches('#interact')) {
      if (/Emma/i.test(el.textContent || '')) ui('emma');
      ui('talk', false);
    }
  }, true);

  // 画面の ようすを 見る（ひらいた・かわった）。
  const body = document.body;
  let lastArcade = '';
  let lastBuddies = -1;
  let lastQuests = -1;
  const watch = () => {
    // おつかいの 道しるべ（#errand-hud）が 出ている 間は そちらが 左の 主役。
    body.classList.toggle('errand-busy', !!document.querySelector('#errand-hud:not([hidden])'));
    if (body.dataset.main || document.querySelector('#rpg-dialog[open][data-page="map"]')) ui('homemap');
    if (document.querySelector('#bag-dialog[open]')) ui('bag');
    const arcade = body.dataset.arcade || '';
    if (arcade && arcade !== lastArcade) ui(arcade === 'blockwild' ? 'blockwild' : 'minigame', false);
    lastArcade = arcade;
    const buddies = parseInt(document.querySelector('#rpg-count')?.textContent || '', 10);
    if (Number.isFinite(buddies)) {
      if (lastBuddies >= 0 && buddies > lastBuddies) ui('buddy', false);
      lastBuddies = buddies;
    }
    const quests = parseInt(document.querySelector('#count')?.textContent || '', 10);
    if (Number.isFinite(quests)) {
      if (lastQuests >= 0 && quests > lastQuests) ui('quest', false);
      lastQuests = quests;
    }
  };
  setInterval(watch, 700);
  // 30 秒 すすまないと 道が 出る。ボタンの 文も それに あわせる。
  let lastShown = null;
  setInterval(() => { const now = `${!!guide?.shown}:${!!guide?.walking}`; if (now !== lastShown) { lastShown = now; if (data) render(); } }, 1000);

  return {
    set(payload) { data = payload || null; render(); },
    // 部屋が すませた。カードの 上に ちいさく 出してから つぎへ（コインは coin-hud が 降らせる）。
    done(msg) {
      const first = msg?.tasks?.[0];
      const chapter = msg?.chapters?.[0];
      if (!first && !chapter) return;
      cheer = chapter ? tr('「{0}」 クリア！', [chapter.name || chapter.n]) : text(first);
      card.classList.remove('pop'); void card.offsetWidth; card.classList.add('pop');
      clearTimeout(cheerTimer);
      cheerTimer = setTimeout(() => { cheer = null; render(); }, 2600);
      render();
    },
    refresh: render,
    element: card,
  };
}
