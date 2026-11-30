// 上の バーの ボタンに ことばの 札を つける（👕 だけでは 押せると 分からなかった）。
// 札は CSS の ::after が data-cap を 出す。言語を かえたら 書きなおす。ボタンが あとから できても（⏏ は net-client）見る。
import { t as tr, isJa, onLangChange } from './i18n.js';

const CAPS = {
  '#avatar-button': 'すがた',
  '#wear-button': 'きせかえ',
  '#sound': 'おと',
  '#help': 'あそびかた',
  '#logout-button': 'ログアウト',
};

export function labelTopBar() {
  const paint = () => {
    for (const [sel, ja] of Object.entries(CAPS)) {
      const el = document.querySelector(sel);
      if (el) { el.dataset.cap = tr(ja); el.title = tr(ja); }
    }
    const lang = document.querySelector('#lang-toggle');
    if (lang) lang.dataset.cap = isJa() ? 'English' : '日本語';
    const rec = document.querySelector('#record-button');
    if (rec) rec.title = tr('マイページ');
  };
  // 2026-11：マイページの 入口を ロゴの となりに（Roblox・フォートナイトの ように 自分の 顔の まる）。
  // 前は 上の「LV ✧ XP」を おす しか なく、気づかれなかった。中身は いつもの #record-button と 同じ。
  const brand = document.querySelector('header .brand');
  if (brand && !document.getElementById('me-button')) {
    const me = document.createElement('button');
    me.type = 'button'; me.id = 'me-button'; me.className = 'me-button';
    me.innerHTML = '<i class="me-face"><img alt="" hidden><span aria-hidden="true">🙂</span></i><b></b>';
    me.addEventListener('click', () => document.querySelector('#record-button')?.click());
    brand.after(me);
    let face = '';
    const setFace = () => {
      const id = String(globalThis.uspeak?.avatars?.config?.id || '');
      if (id === face) return; face = id;
      const img = me.querySelector('img'), emo = me.querySelector('span');
      if (id.startsWith('f-')) { img.onload = () => { img.hidden = false; emo.hidden = true; }; img.onerror = () => { img.hidden = true; emo.hidden = false; }; img.src = `faces/thumb/${encodeURIComponent(id.slice(2))}.png`; }
      else { img.hidden = true; emo.hidden = false; }
    };
    setInterval(setFace, 1500); setFace();
  }
  const label = () => { const b = document.querySelector('#me-button b'); if (b) b.textContent = tr('マイページ'); const m = document.getElementById('me-button'); if (m) m.title = tr('マイページ'); };
  paint(); label();
  onLangChange(() => { paint(); label(); });
  return { refresh: paint };
}
