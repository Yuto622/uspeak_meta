// 話せる 人の 頭の 上に 💬（2026-11）。人気ゲーム（どうぶつの森・ゼルダ・Roblox の ProximityPrompt）の ように、
// 「だれと 話すか」を その 人の そばで 見せる。おすと いつもの「はなす」（#interact）と 同じ。
// 下の「Enter ○○ と はなす」は キーボードの ための 小さな ヒントとして のこす（body.near-bubble）。
// 出すのは 島の 上で、#near が 出て いて、近くに 島の 住人（island-kit の spot の 人）が いる とき だけ。
import * as THREE from './three.module.js';

const at = new THREE.Vector3();

export function createTalkBubble() {
  const el = document.createElement('button');
  el.type = 'button';
  el.className = 'talk-bubble';
  el.hidden = true;
  el.innerHTML = '<span aria-hidden="true">💬</span><b></b>';
  el.addEventListener('click', (e) => { e.stopPropagation(); document.querySelector('#interact')?.click(); });
  for (const ev of ['pointerdown', 'touchstart', 'mousedown']) el.addEventListener(ev, (e) => e.stopPropagation());
  document.body.appendChild(el);
  let lastText = '';

  function hide() { if (!el.hidden) { el.hidden = true; document.body.classList.remove('near-bubble'); } }

  // camera＝いまの カメラ、rpg＝島の いれもの。毎フレーム。
  function update(camera, rpg) {
    const near = document.querySelector('#near');
    const shown = near && near.style.display === 'block' && !document.querySelector('dialog[open]') && !document.body.dataset.npcTalk;
    const isl = shown && rpg && !rpg.insideBuilding && !rpg.interiorScene && !rpg.inRoom ? rpg[rpg.state?.current] : null;
    const npc = isl?.nearPerson || null;
    if (!npc) { hide(); return; }
    npc.getWorldPosition(at); at.y += 3.1;
    at.project(camera);
    if (at.z > 1 || Math.abs(at.x) > 1.05 || Math.abs(at.y) > 1.05) { hide(); return; }
    const x = (at.x + 1) / 2 * innerWidth, y = (1 - at.y) / 2 * innerHeight;
    el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px) translate(-50%, -100%)`;
    const text = (document.querySelector('#interact span')?.textContent || '').replace(/^💬\s*/, '');
    if (text !== lastText) { lastText = text; el.querySelector('b').textContent = text; }
    if (el.hidden) { el.hidden = false; document.body.classList.add('near-bubble'); }
  }
  return { update, hide };
}
