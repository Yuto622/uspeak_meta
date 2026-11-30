// きせかえの店 — try it on, then buy it.
//
// The layout is the reference's (DreaMagic): the avatar stands on the left, the items are
// a grid of cards each with its price on a coin badge, and the slots are a rail of icons
// down the side. Two things about it are deliberate and worth keeping:
//
//   * Tapping an item TRIES IT ON, whether or not the child owns it. Wanting a thing you
//     can see on yourself is most of what a shop is for, and a seven-year-old should not
//     have to imagine it.
//   * A locked item still shows its price and what unlocks it. "あと 60 コイン" and
//     "レベル 6 から" are two different answers and a child can act on both.
//
// Nothing here decides anything: what is owned, what is worn and what it costs all come
// from the room, and buying is a request the room can refuse.
import * as THREE from './three.module.js';
import { buildAvatar, dressAvatar, bodyConfig } from './avatars.js';
import { FOLK } from './avatar-folk-list.js';
import { preloadVroid } from './wardrobe-vroid.js';
import { folkVrm } from './avatar-vrm-preview.js';
import { showFolkNear } from './avatar-vrm-game.js';
// すがたの タブの さいしょに 島の なかま 56 人（ただ・2026-11）。VRoid で 作った そのままの 体を ステージに 出し、
// 「きる」で すがた えらびと 同じ ように 体が かわる（買った すがたを きて いれば それを ぬいで から）。
const FOLK_ITEMS = FOLK.map((p) => ({ id: p.id, slot: 'avatar', folk: true, ja: p.ja, en: p.en, role: p.role }));
import { wearTabShots } from './wear-real.js';
import { itemModel } from './wardrobe-models.js';
import { loadWardrobe } from './wardrobe-data.js';
import { askOrder } from './shop-order.js';

const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function createWardrobe({ send, isOnline, toast, avatars }) {
  const dialog = document.createElement('dialog');
  dialog.id = 'wear-dialog';
  dialog.innerHTML = `
    <button class="close" id="wear-close" aria-label="閉じる">×</button>
    <div class="wear-head">
      <div class="wear-title"><span class="wear-logo" aria-hidden="true">👕</span><div><span class="wear-eyebrow">DRESS UP</span><h2>きせかえ</h2></div></div>
      <div class="wear-coins"><i class="coin-face" aria-hidden="true"></i><b id="wear-coins">0</b></div>
    </div>
    <div class="wear-body">
      <section class="wear-stage">
        <div class="wear-spot">
          <i class="wear-rays" aria-hidden="true"></i><i class="wear-floor" aria-hidden="true"></i>
          <canvas id="wear-canvas" aria-label="きせかえのプレビュー"></canvas>
          <span class="wear-turn" aria-hidden="true">↔ まわせるよ</span>
        </div>
        <p id="wear-fallback" hidden>3Dプレビューを ひょうじ できません。かうことは できます。</p>
        <p class="wear-caption" id="wear-caption"></p>
      </section>
      <section class="wear-pick">
        <nav class="wear-slots" id="wear-slots" aria-label="きせかえのしゅるい"></nav>
        <div class="wear-grid" id="wear-grid"></div>
      </section>
    </div>`;
  document.body.append(dialog);
  $('#wear-close', dialog).onclick = () => dialog.close();
  dialog.addEventListener('cancel', (e) => { e.preventDefault(); dialog.close(); });

  let table = null;
  let shop = null;
  let slot = 'hat';
  let trying = null;          // the item being previewed but not worn

  // ---- the little stage ----------------------------------------------------------------
  let renderer = null;
  let failed = false;
  const scene = new THREE.Scene();
  scene.background = null; // ステージの 絵は CSS（.wear-spot）。ここは 人だけ えがく
  scene.add(new THREE.HemisphereLight(0xdff0ff, 0x35545c, 2.6));
  const key = new THREE.DirectionalLight(0xfff0cf, 2.6);
  key.position.set(-3, 6, 5);
  scene.add(key);
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 40);
  // 頭の 上（ぼうし）から 足もとまで 入る 位置。前は 腰から 下が 切れて いた。
  camera.position.set(0, 1.25, 7.4);
  camera.lookAt(0, 1.02, 0);
  // 足もとの 影（ステージの 上に 立って 見える ように）。
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.95, 40), new THREE.MeshBasicMaterial({ color: 0x1b3a2f, transparent: true, opacity: 0.22 }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.01; shadow.scale.z = 0.55;
  scene.add(shadow);
  let turn = 0; let dragX = null; // 指・マウスで まわした ぶん
  let fitted = null; // カメラを あわせた からだ
  let model = null;
  let spin = 0;
  let spinning = false;
  let wearing = '';       // the avatar the stage's body was built from

  function ensureStage() {
    if (renderer || failed) return;
    try {
      renderer = new THREE.WebGLRenderer({ canvas: $('#wear-canvas', dialog), antialias: true, alpha: true });
      renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
      renderer.outputColorSpace = THREE.SRGBColorSpace;
    } catch {
      failed = true;
      $('#wear-canvas', dialog).hidden = true;
      $('#wear-fallback', dialog).hidden = false;
    }
  }

  // One loop at a time, and only while the shop is open — the world is drawing behind
  // this dialog and a second frame loop on an iPad is half of somebody's frame rate.
  // `spinning` is what says the loop has stopped: without it the second visit to the shop
  // gets a frozen avatar, because `draw` returns on a closed dialog and nothing starts it
  // again.
  function draw() {
    if (!renderer || !dialog.open) { spinning = false; return; }
    const c = $('#wear-canvas', dialog);
    const w = c.clientWidth || 240;
    const h = c.clientHeight || 300;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    if (model) {
      // からだの 大きさに カメラを あわせる（ぼうしの 上から 足もとまで）。からだを 作りなおした ときだけ はかる。
      if (fitted !== model) {
        fitted = model; model.rotation.y = 0;
        const box = new THREE.Box3().setFromObject(model); const size = box.getSize(new THREE.Vector3()); const mid = box.getCenter(new THREE.Vector3());
        const tall = Math.max(size.y, 1) * 1.34; // 上に ぼうし・下に 影の ぶんの よゆう
        const dist = (tall / 2) / Math.tan((camera.fov * Math.PI) / 360);
        camera.position.set(mid.x, mid.y + size.y * 0.08, mid.z + dist);
        camera.lookAt(mid.x, mid.y + size.y * 0.02, mid.z);
        shadow.position.set(mid.x, box.min.y + 0.01, mid.z);
      }
      if (dragX === null) spin += 0.008; model.rotation.y = Math.sin(spin) * 0.5 + turn;
    }
    renderer.render(scene, camera);
    requestAnimationFrame(draw);
  }
  // 指・マウスで 左右に なぞると まわる（はなすと ゆっくり ゆれに もどる）。
  {
    const c = $('#wear-canvas', dialog);
    c.addEventListener('pointerdown', (e) => { dragX = e.clientX; try { c.setPointerCapture(e.pointerId); } catch { /* */ } });
    c.addEventListener('pointermove', (e) => { if (dragX === null) return; turn += (e.clientX - dragX) * 0.012; dragX = e.clientX; });
    const up = () => { dragX = null; };
    c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
  }
  function spinUp() { if (renderer && dialog.open && !spinning) { spinning = true; draw(); } }

  // ---- the picture on each card --------------------------------------------------------
  //
  // Every card shows the real model, not a colour. Forty cards cannot each have a canvas —
  // that is forty WebGL contexts, which Safari will not give you and an iPad cannot afford
  // — so the ONE renderer the stage already owns draws each item once into an offscreen
  // target, the pixels are read back into an ordinary image, and the card shows that. Baked
  // once per item per session; after that a card costs nothing.
  const THUMB = 384;                  // 大きく 描いて、カードには 192px に ちぢめて のせる（ふちが なめらかに なる）
  const SHOT = 192;
  let mannequin = null;               // かおの 品を のせて 見せる 頭（ほっぺ・そばかす・めがねは 顔に ないと 何か 分からない）
  const shots = new Map();            // item id -> data URL
  let target = null;
  let pixels = null;
  let small = null;
  let flat = null;                    // the 2D canvas the pixels are painted into
  const shotScene = new THREE.Scene();
  shotScene.add(new THREE.HemisphereLight(0xffffff, 0x6b7d88, 2.5));
  const shotKey = new THREE.DirectionalLight(0xfff3dc, 2.7);
  shotKey.position.set(-2.4, 3.2, 4);
  shotScene.add(shotKey);
  const shotCam = new THREE.PerspectiveCamera(30, 1, 0.05, 24);

  function bake(item) {
    if (shots.has(item.id)) return shots.get(item.id);
    ensureStage();
    if (!renderer) return null;
    const model = itemModel(item);
    if (!model) { shots.set(item.id, null); return null; }
    if (!target) {
      target = new THREE.WebGLRenderTarget(THUMB, THUMB);
      pixels = new Uint8Array(THUMB * THUMB * 4);
      flat = document.createElement('canvas');
      flat.width = THUMB;
      flat.height = THUMB;
      small = document.createElement('canvas'); small.width = small.height = SHOT;
    }
    // Turned a little before it is framed, so flat things — a cape, a badge, a pair of
    // glasses — show an edge instead of reading as a coloured rectangle.
    const whole = item.slot === 'avatar'; // すがたは 体ごと：顔と むねを 大きく
    const onFace = item.slot === 'face';  // かおの 品は 頭に のせて、顔を 大きく
    let shown = model;
    if (onFace) {
      try {
        if (!mannequin) mannequin = buildAvatar({ id: 'noa' });
        dressAvatar(mannequin, [item], () => model);
        mannequin.rotation.set(0, -0.3, 0);
        shown = mannequin;
      } catch { shown = model; }
    }
    if (shown === model) model.rotation.set(whole ? 0 : 0.1, whole ? -0.42 : -0.52, 0);
    shown.updateMatrixWorld(true);
    shotScene.add(shown);
    // Frame whatever it is. A wizard hat is a metre tall and a badge is two centimetres;
    // one fixed camera would show the badge as a dot and crop the hat.
    const bounds = new THREE.Box3().setFromObject(model);
    const size = bounds.getSize(new THREE.Vector3());
    const mid = bounds.getCenter(new THREE.Vector3());
    const reach = Math.max(size.x, size.y, size.z, 0.2);
    const away = reach * 2.2;
    if (shown !== model) { const look = shown.userData.anchors.face.getWorldPosition(new THREE.Vector3()); look.y -= 0.02; shotCam.position.set(look.x + 0.25, look.y + 0.18, look.z + 2.7); shotCam.lookAt(look); }
    else if (whole) { const look = new THREE.Vector3(mid.x, bounds.min.y + size.y * 0.68, mid.z); const far = size.y * 1.4; shotCam.position.set(look.x + far * 0.18, look.y + far * 0.12, look.z + far); shotCam.lookAt(look); }
    else { shotCam.position.set(mid.x + away * 0.5, mid.y + away * 0.42, mid.z + away * 0.88); shotCam.lookAt(mid); }
    shotCam.updateProjectionMatrix();

    // The stage is mid-render behind this dialog; put back everything we touch.
    const wasTarget = renderer.getRenderTarget();
    const wasClear = renderer.getClearColor(new THREE.Color());
    const wasAlpha = renderer.getClearAlpha();
    let url = null;
    try {
      renderer.setRenderTarget(target);
      renderer.setClearColor(0x000000, 0);
      renderer.clear();
      renderer.render(shotScene, shotCam);
      renderer.readRenderTargetPixels(target, 0, 0, THUMB, THUMB, pixels);
      // GL reads bottom-up and a canvas is top-down, so the rows go back in reverse.
      const ctx = flat.getContext('2d');
      const image = ctx.createImageData(THUMB, THUMB);
      const row = THUMB * 4;
      for (let y = 0; y < THUMB; y += 1) {
        image.data.set(pixels.subarray((THUMB - 1 - y) * row, (THUMB - y) * row), y * row);
      }
      ctx.clearRect(0, 0, THUMB, THUMB);
      ctx.putImageData(image, 0, 0);
      const sc = small.getContext('2d'); sc.clearRect(0, 0, SHOT, SHOT); sc.imageSmoothingQuality = 'high'; sc.drawImage(flat, 0, 0, SHOT, SHOT);
      url = small.toDataURL('image/png');
    } catch {
      url = null;                     // no picture today; the colour swatch stands in
    }
    renderer.setClearColor(wasClear, wasAlpha);
    renderer.setRenderTarget(wasTarget);
    shotScene.remove(shown);
    if (shown !== model) dressAvatar(shown, [], () => null);
    shots.set(item.id, url);
    return url;
  }

  // Bake the slot the child is looking at, a few at a time, so opening the shop does not
  // stall on a tablet drawing forty models before it shows anything.
  let baking = 0;
  let vroidReady = false;
  function bakeVisible() {
    const run = ++baking;
    const todo = [...dialog.querySelectorAll('[data-shot]')].filter((el) => !shots.has(el.dataset.shot));
    // VRoid で 作った 品（wardrobe-vroid.js）は 形を 読んでから 焼く（読む 前に 焼くと からの 絵に なる）
    if (!vroidReady && todo.some((el) => table?.byId.get(el.dataset.shot)?.kind === 'vroid')) { preloadVroid().then(() => { vroidReady = true; if (run === baking) bakeVisible(); }); return; }
    const step = () => {
      if (run !== baking || !dialog.open) return;
      for (let i = 0; i < 3 && todo.length; i += 1) {
        const el = todo.shift();
        const item = table?.byId.get(el.dataset.shot);
        const url = item ? bake(item) : null;
        if (url && el.isConnected) { el.src = url; el.hidden = false; el.parentElement?.classList.add('shot'); }
      }
      if (todo.length) requestAnimationFrame(step);
    };
    // Anything already baked goes on immediately; only the new ones wait for a frame.
    for (const el of dialog.querySelectorAll('[data-shot]')) {
      const url = shots.get(el.dataset.shot);
      if (url) { el.src = url; el.hidden = false; el.parentElement?.classList.add('shot'); }
    }
    if (todo.length) requestAnimationFrame(step);
  }

  // What the body is wearing right now on screen: everything worn, plus whatever is being
  // tried on (which replaces the worn thing in that slot).
  function previewList() {
    if (!table || !shop) return [];
    const on = (shop.worn || []).map((id) => table.byId.get(id)).filter(Boolean);
    if (!trying) return on;
    return [...on.filter((i) => i.slot !== trying.slot), trying];
  }

  let folkShown = '';
  function redress() {
    if (failed) return;
    ensureStage();
    if (trying?.folk) {
      const want = trying.id;
      if (folkShown === want && model) { spinUp(); return; }
      folkVrm(want.slice(2)).then((m) => {
        if (trying?.id !== want || !dialog.open) return;
        if (model) scene.remove(model);
        m.position.y = -1.15; model = m; folkShown = want; wearing = 'folk:' + want; scene.add(m); spinUp();
      }).catch(() => {});
      return;
    }
    if (folkShown) { if (model) scene.remove(model); model = null; folkShown = ''; }
    // Rebuilt when the child changes face or colour, so the shop shows who they are now
    // rather than who they were when they first opened it.
    // ためして いる・きて いる「すがた」が あれば 体は それ。
    const body = bodyConfig(avatars.config, previewList());
    const who = JSON.stringify(body);
    if (model && who !== wearing) { scene.remove(model); model = null; }
    if (!model) {
      wearing = who;
      model = buildAvatar(body);
      model.position.y = -1.15;
      scene.add(model);
      // 島の なかまの すがたは 店でも VRoid の 体（読めるまでは まるい 体）
      const m = model;
      if (m.userData.folk) showFolkNear(m).then(() => { if (model === m && dialog.open) dressAvatar(m, previewList(), itemModel); }).catch(() => {});
    }
    spinUp();
    dressAvatar(model, previewList(), itemModel);
  }

  // ---- the cards -------------------------------------------------------------------------
  // タブの 絵：リアルな 3D（wear-real.js）。1 回 作って おぼえる。まだの あいだ・作れない 端末は 絵文字。
  let tabPics = null, tabAsked = false;
  function render() {
    if (!shop) return;
    if (!tabAsked) { tabAsked = true; wearTabShots().then((p) => { if (p) { tabPics = p; if (dialog.open) render(); } }); }
    $('#wear-coins', dialog).textContent = (shop.coins || 0).toLocaleString();
    $('#wear-slots', dialog).innerHTML = (shop.slots || []).map((s) => `
      <button type="button" data-slot="${esc(s.id)}" class="${s.id === slot ? 'on' : ''}" aria-pressed="${s.id === slot}">
        <span class="wear-tab-pic" data-tab="${esc(s.id)}">${tabPics?.[s.id] ? `<img src="${tabPics[s.id]}" alt="" draggable="false">` : esc(s.icon)}</span><b>${esc(s.ja)}</b>
      </button>`).join('');
    dialog.querySelectorAll('[data-slot]').forEach((b) => {
      b.onclick = () => { slot = b.dataset.slot; trying = null; render(); redress(); };
    });

    const items = (shop.items || []).filter((i) => i.slot === slot);
    const shopBody = (shop.items || []).some((i) => i.slot === 'avatar' && i.worn);
    const folkCards = slot !== 'avatar' ? '' : `<h4 class="wear-group">島の なかま（ただ）</h4>` + FOLK_ITEMS.map((p) => {
      const worn = !shopBody && avatars.config.id === p.id;
      return `
        <button type="button" class="wear-card folk owned ${worn ? 'worn' : ''} ${trying && trying.id === p.id ? 'trying' : ''}" data-folk="${esc(p.id)}">
          ${worn ? '<u class="wear-flag">✓ きているよ</u>' : ''}
          <i class="wear-swatch shot"><img src="faces/thumb/${esc(p.id.slice(2))}.png" alt="" loading="lazy" decoding="async"></i>
          <b>${esc(p.ja)}</b>
          <small>${esc(p.role)}</small>
          <span class="wear-price owned">ただ</span>
        </button>`;
    }).join('') + '<h4 class="wear-group">おみせの すがた</h4>';
    // 色ちがいは 1 まいの カードに まとめ、下に 色の まる（2026-11・フォートナイトの スタイル・Roblox の 色ちがいの ように）。
    // カードに 出すのは ためして いる → きて いる → もって いる → さいしょ の 色。買うのは 色ごと（サーバーは そのまま）。
    const groups = []; const byKey = new Map();
    for (const it of items) {
      const key = it.kind && it.kind !== 'vroid' && slot !== 'avatar' ? `k:${it.kind}` : `i:${it.id}`;
      if (!byKey.has(key)) { const g = []; byKey.set(key, g); groups.push(g); }
      byKey.get(key).push(it);
    }
    const shown = groups.map((g) => g.find((x) => trying && trying.id === x.id) || g.find((x) => x.worn) || g.find((x) => x.owned) || g[0]);
    const dots = (g, cur) => (g.length < 2 ? '' : `<span class="wear-dots">${g.map((x) => `<span class="wear-dot ${x.id === cur.id ? 'on' : ''} ${x.owned ? 'owned' : ''}" role="button" tabindex="0" data-variant="${esc(x.id)}" style="--c:#${esc(x.colour)}" title="${esc(x.ja)}" aria-label="${esc(x.ja)}"></span>`).join('')}</span>`);
    $('#wear-grid', dialog).innerHTML = folkCards + shown.map((i, gi) => {
      const state = i.worn ? '' : i.owned ? 'もっている' : i.locked ? `レベル ${i.level} から`
        : i.afford ? '' : `あと ${(i.price - shop.coins).toLocaleString()} コイン`;
      return `
        <button type="button" class="wear-card ${i.worn ? 'worn' : ''} ${i.owned ? 'owned' : ''} ${i.locked ? 'locked' : ''} ${trying && trying.id === i.id ? 'trying' : ''}" data-item="${esc(i.id)}">
          ${i.worn ? '<u class="wear-flag">✓ きているよ</u>' : i.locked ? '<u class="wear-flag lock">🔒</u>' : ''}
          <i class="wear-swatch" style="--c:#${esc(i.colour)}"><img data-shot="${esc(i.id)}" alt="" hidden></i>
          <b>${esc(i.ja)}</b>
          <small>${esc(i.en)}</small>
          ${dots(groups[gi], i)}
          <span class="wear-price ${i.owned ? 'owned' : ''}">${i.owned ? '✓' : `<i class="coin-face"></i>${i.price}`}</span>
          ${state ? `<em>${esc(state)}</em>` : ''}
        </button>`;
    }).join('') || '<p class="wear-empty">この しゅるいは まだ ありません。</p>';

    dialog.querySelectorAll('[data-item]').forEach((b) => { b.onclick = () => pick(b.dataset.item); });
    dialog.querySelectorAll('[data-variant]').forEach((d) => {
      const go = (e) => { e.stopPropagation(); e.preventDefault(); const id = d.dataset.variant; trying = table.byId.get(id) || null; render(); redress(); };
      d.onclick = go; d.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') go(e); };
    });
    dialog.querySelectorAll('[data-folk]').forEach((b) => { b.onclick = () => { const p = FOLK_ITEMS.find((x) => x.id === b.dataset.folk); trying = trying?.id === p.id ? null : p; render(); redress(); }; });
    caption();
    bakeVisible();
  }

  function caption() {
    const el = $('#wear-caption', dialog);
    if (trying?.folk) {
      const shopBody = (shop?.items || []).find((i) => i.slot === 'avatar' && i.worn);
      const worn = !shopBody && avatars.config.id === trying.id;
      el.innerHTML = `<b>${esc(trying.ja)}</b>${worn ? '<span>✓ きているよ</span>' : '<button type="button" id="wear-do" class="wear-do">きる（ただ）</button>'}`;
      const go = $('#wear-do', dialog);
      if (go) go.onclick = () => {
        if (shopBody) send('wear:put', { id: shopBody.id, off: true });   // 買った すがたを ぬいで から
        if (avatars.choose?.(trying.id)) { toast(`${trying.ja} に なったよ！`); render(); }
      };
      return;
    }
    const item = trying || (shop?.items || []).find((i) => i.worn && i.slot === slot);
    if (!item) { el.innerHTML = '<span>なにも つけていません</span>'; return; }
    const own = shop.items.find((i) => i.id === item.id) || item;
    el.innerHTML = own.owned
      ? `<b>${esc(item.ja)}</b><button type="button" id="wear-do" class="wear-do">${own.worn ? 'ぬぐ' : 'きる'}</button>`
      : own.locked
        ? `<b>${esc(item.ja)}</b><span class="wear-locked">レベル ${own.level} から かえます</span>`
        : `<b>${esc(item.ja)}</b><button type="button" id="wear-do" class="wear-do buy" ${own.afford ? '' : 'disabled'}>
             ${own.afford ? `<i class="coin-face"></i> ${own.price} で かう` : `あと ${(own.price - shop.coins).toLocaleString()} コイン`}
           </button>`;
    const go = $('#wear-do', dialog);
    if (go) {
      go.onclick = () => {
        // 買うのは 英語で たのんでから（shop-order.js）。「I'd like the red cap, please.」
        if (!own.owned) { if (!askOrder({ shop: 'wear', id: item.id, icon: '👕' })) send('wear:buy', { id: item.id }); }
        else send('wear:put', { id: item.id, off: !!own.worn });
      };
    }
  }

  // Tapping a card tries it on. Buying is a second, deliberate tap — a child should never
  // spend coins by browsing.
  function pick(id) {
    const item = (shop?.items || []).find((i) => i.id === id);
    if (!item) return;
    trying = trying?.id === id ? null : table.byId.get(id);
    render();
    redress();
  }

  return {
    // `slot` opens the shop already showing one kind of thing: きせかえ島 has a shop per
    // slot, and a child who walked into the hat shop should be looking at hats.
    async open({ slot: want = '' } = {}) {
      if (!isOnline()) { toast('きせかえは オンラインで つかえます。'); return; }
      if (!table) {
        try { table = await loadWardrobe(); } catch { toast('きせかえを よみこめませんでした。'); return; }
      }
      if (want && table.slots.some((s) => s.id === want)) { slot = want; trying = null; }
      if (!dialog.open) dialog.showModal();
      if (!shop) $('#wear-grid', dialog).innerHTML = '<p class="wear-empty">よみこみ中…</p>';
      send('wear:list', {});
      redress();
    },
    onShop(m) {
      shop = m;
      trying = null;
      render();
      redress();
    },
    // Bought: the room has taken the coins and put the thing on. The list that follows
    // refreshes the cards, so this only has to say something nice.
    onBought(m) {
      const item = table?.byId.get(m.id);
      if (item) toast(`${item.ja} を かいました！`);
    },
    onWorn(m) {
      if (!shop) return;
      shop.worn = m.worn || [];
      for (const i of shop.items) { i.owned = (m.owned || []).includes(i.id); i.worn = shop.worn.includes(i.id); }
      trying = null;
      render();
      redress();
    },
    onError(m) {
      toast({
        'no such item': 'その アイテムは ありません。',
        'already owned': 'すでに もっています。',
        'level too low': 'レベルが たりません。',
        'not enough coins': 'コインが たりません。',
        'not yours': 'まだ もっていません。',
        'english first': 'えいごで たのんでね。',
      }[m?.reason] || 'きせかえが できませんでした。');
    },
    get isOpen() { return dialog.open; },
    get dialog() { return dialog; },
    get table() { return table; },
  };
}
