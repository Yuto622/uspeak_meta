// お店の 前の 店員さんと 話す（2026-11）。話しかける → 右に 店員さんの 顔・ふきだしで あいさつ → クイズ 1 問 → お店。
// 1 つの 会話に した（前は「はなす」と「かう」が べつの ボタンで、クイズは やらされる もの、買いものは ごほうび に わかれて いた）。
//
// ・画面は npc-talk.js（住民と 同じ 会話の 画面）。クイズの 行は へんじの 行（talk-choice.js）を そのまま 使う。
// ・クイズと 正解・わりびき・おまけは 部屋（server/src/game/clerk.js・clerk:*）。ページは 絵と 文を ならべて、えらんだ 番号だけ 送る。
// ・1 回目で 正解：この 来店（10 分）は 2 わり びき（かいとりやは 2 わり 高く かいとる）＋ おまけ（その お店で 1 日 1 回）。
//   まちがえても もう いちど えらべる（定価）。スキップも 定価。
// ・会話の さいごの「🛒 おみせを みる」で いつもの お店の 画面を ひらき、上に 店員さんの 顔と ひとこと（.clerk-strip）を うめこむ。
// ・来店の あいだは 品ごとの 英語の 注文（shop-order.js）を とばす（visiting() を shop-order.js が 見る）。
// ・釣り場は ここに 入れない（釣りは アクションが たのしい）。英会話の お店 5 けんも そのまま。
import { isJa } from './i18n.js';
import { portraitShots } from './npc-talk.js';

const L = (en, ja) => (isJa() ? ja : en);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// spot の id → お店の 名前（部屋の clerk.js の CLERKS と 同じ）と 店員さんの あいさつ・口ぐせ。
export const CLERK_SHOPS = {
  shop_food0: { channel: 'food', stall: 'fruit', greet: ['Welcome! Fresh fruit today!', 'いらっしゃい！ きょうの くだもの、しんせんだよ！'], nice: ['Yummy choice!', 'おいしい えらびかた！'] },
  shop_food2: { channel: 'food', stall: 'sweets', greet: ['Hello! Something sweet for you?', 'こんにちは！ あまい もの いかが？'], nice: ['Sweet!', 'あまくて おいしいよ！'] },
  shop_food3: { channel: 'food', stall: 'drinks', greet: ['Hi there! Are you thirsty?', 'やあ！ のど かわいた？'], nice: ['Cheers!', 'かんぱい！'] },
  fish_buy: { channel: 'fish', sell: true, greet: ['Ahoy! Got any fish for me?', 'よう！ さかな、もって きた？'], nice: ['What a catch!', 'いい さかなだね！'] },
  clothes: { channel: 'wear', greet: ["Welcome! Let's find your style!", 'いらっしゃいませ！ きみに にあう ふくを さがそう！'], nice: ['You look great!', 'にあってるよ！'] },
  blocks: { channel: 'block', greet: ['Hey, builder! Need some blocks?', 'やあ、けんちくか さん！ ブロック いる？'], nice: ['Build something big!', 'おおきな ものを つくってね！'] },
  mansion: { channel: 'land', greet: ['Good day! Looking for a new home?', 'こんにちは！ あたらしい いえを おさがしですか？'], nice: ['A wonderful home!', 'すてきな いえですね！'] },
  weapons: { channel: 'weapon', greet: ['Welcome, brave hero!', 'ようこそ、ゆうしゃ どの！'], nice: ['Strong choice!', 'つよい えらびかた！'] },
  bike_shop: { channel: 'bike', greet: ['Hi! Ready to ride?', 'やあ！ のりに いく？'], nice: ['Ride safe!', 'きを つけて のってね！'] },
};
export const isClerkSpot = (island, spot) => island === 'main' && !!CLERK_SHOPS[spot?.id];

// ゲートの 前の 人：「この ゲートは ○○ に つながって いるよ。ワープ する？」（いく／やめておく）。クイズは ない。
export const GATE_TALK = {
  fishworld: ["Let's catch some big fish!", 'おおきな さかなを つろう！'],
  park: ['Fun rides are waiting for you!', 'たのしい のりものが まってるよ！'],
  ride: ['Ready, set, go!', 'よーい、どん！'],
  town: ["Let's build something together!", 'いっしょに なにか つくろう！'],
  meadow: ['A big adventure is waiting!', 'おおきな ぼうけんが まってるよ！'],
};
export const isGateSpot = (island, spot) => island === 'main' && spot?.kind === 'gate';

// 英単語ハウスの 前の 先生：あいさつ → 「クイズ する？」［はじめる］→ いつもの 英単語ハウスの 画面（上に 先生の 顔）。
export const HOUSE_TALK = {
  hut_easy: { greet: ["Hi! Let's learn some easy words together!", 'やあ！ いっしょに かんたんな ことばを おぼえよう！'], nice: ['You can do it!', 'きみなら できるよ！'] },
  hut_medium: { greet: ['Welcome! Ready for a little challenge?', 'ようこそ！ ちょっと むずかしいのに ちょうせん する？'], nice: ['Good luck!', 'がんばって！'] },
  hut_hard: { greet: ['Welcome, word master! Hard words are waiting.', 'ようこそ、ことばの たつじん！ むずかしい ことばが まってるよ。'], nice: ['Show me your best!', 'ほんきを みせて！'] },
};
// 話しかけられる 人（お店・ゲート・英単語ハウス）：島の「はなす」ボタンは 出さず、下の 1 つの ボタンから 会話（main-island.js の walkIn）。
export const isTalkSpot = (island, spot) => island === 'main' && (!!CLERK_SHOPS[spot?.id] || spot?.kind === 'gate' || !!HOUSE_TALK[spot?.id]);

const line = ([en, ja], mood = 'smile') => ({ en, ja, mood });

export function createShopClerk({ send, social, isOnline = () => false, toast = () => {}, onFood = null, onWallet = null }) {
  const waits = new Map();     // 'ask' | 'result' → { resolve, timer }
  const visits = new Map();    // channel(:stall) → { exp, discount, sellBonus, spot }
  let strip = null; let stripTimer = 0;

  const wait = (kind, ms = 5000) => new Promise((resolve) => {
    waits.get(kind)?.resolve(null);
    const timer = setTimeout(() => { waits.delete(kind); resolve(null); }, ms);
    waits.set(kind, { resolve, timer });
  });
  const settle = (kind, m) => { const w = waits.get(kind); if (!w) return; waits.delete(kind); clearTimeout(w.timer); w.resolve(m); };

  const visitKey = (channel, stall = '') => (channel === 'food' ? `food:${stall}` : channel);
  function remember(spot, m) {
    const c = CLERK_SHOPS[spot]; if (!c) return;
    visits.set(visitKey(c.channel, c.stall), { spot, exp: Date.now() + (Number(m?.left) || 0), discount: Number(m?.discount) || 0, sellBonus: Number(m?.sellBonus) || 0 });
  }
  // shop-order.js が 見る：来店中なら 品ごとの 注文を とばす（部屋も 同じ ことを たしかめる）
  function visiting(channel, stall = '') {
    const v = visits.get(visitKey(channel, stall));
    return v && Date.now() < v.exp ? v : null;
  }

  // 店員さんの 会話を はじめる。openShop：さいごの「🛒 おみせを みる」で ひらく いつもの お店の 画面。
  function start(spot, openShop) {
    const c = CLERK_SHOPS[spot?.id];
    if (!c || !social?.talk) return false;
    if (!isOnline()) { openShop?.(); return true; }
    const info = social.residentInfo('main', spot);
    const talk = social.talk;
    const opened = talk.open({
      ...info, mode: 'clerk',
      lines: [line(c.greet, 'happy')],
      clerk: {
        spot: spot.id, shopLabel: shopLabel(c),
        ask: async () => {
          const got = wait('ask');
          send('clerk:start', { spot: spot.id });
          const m = await got;
          if (!m || m.error) return { error: m?.reason || 'offline' };
          if (m.visiting) { remember(spot.id, m); return { visiting: true, lines: [line(['Welcome back! Take a look!', 'また きてくれたね！ ゆっくり 見てね！'], 'happy')] }; }
          const intro = c.sell
            ? line(['Quiz time! Get it right the first time, and I pay 20% more!', 'クイズ だよ！ 1かいで せいかい なら 2わり たかく かうよ！'])
            : line(['Quiz time! Get it right the first time for 20% off and a gift!', 'クイズ だよ！ 1かいで せいかい なら 2わりびき ＋ おまけ！']);
          return { intro, ask: { say: m.say, ja: m.ja, options: m.options } };
        },
        answer: async (p) => {
          const got = wait('result');
          send('clerk:answer', { spot: spot.id, ...p });
          const m = await got;
          if (!m || m.error) return { ok: false };
          if (m.correct || m.skipped) remember(spot.id, m);
          return { ok: true, ...m };
        },
        after: (r) => afterLines(c, r),
        openShop: () => { openShop?.(); setTimeout(() => embed(info, c, spot.id), 60); },
      },
    });
    if (!opened) { openShop?.(); return true; }
    return true;
  }

  function shopLabel(c) {
    if (c.sell) return ['🐟 Sell fish', '🐟 さかなを うる'];
    return ['🛒 Look at the shop', '🛒 おみせを みる'];
  }

  function afterLines(c, r) {
    const out = [];
    if (r?.skipped) out.push(line(["OK! Come on in!", 'いいよ！ どうぞ 見てね！']));
    else if (r?.first) {
      out.push(line(c.sell ? ['Great! Today I pay 20% more for your fish!', 'すごい！ きょうは さかなを 2わり たかく かうよ！'] : ['Great! You get 20% off today!', 'すごい！ きょうは 2わりびき だよ！'], 'happy'));
      if (r.bonus?.food) out.push(line([`Here's a little gift: ${r.bonus.icon} ${r.bonus.en}!`, `おまけ だよ：${r.bonus.icon} ${r.bonus.ja}！`], 'love'));
      else if (r.bonus?.coins) out.push(line([`Here's a little gift: ${r.bonus.coins} coins!`, `おまけ だよ：${r.bonus.coins} コイン！`], 'love'));
    } else out.push(line(['Nice try! That\'s right. Normal price today.', 'おしい！ せいかい！ きょうは ていか だよ。'], 'smile'));
    out.push(line(c.nice, 'happy'));
    return out;
  }

  // いつもの お店の 画面の 上に 店員さんの 顔と ひとこと（わりびきの のこり 時間も）を うめこむ。
  function embed(info, c, spotId) {
    const dlg = [...document.querySelectorAll('dialog[open]')].pop();
    if (!dlg) return;
    dlg.querySelector('.clerk-strip')?.remove();
    const v = visiting(c.channel, c.stall);
    strip = document.createElement('div');
    strip.className = 'clerk-strip'; strip.setAttribute('translate', 'no');
    const deal = v?.discount ? L(`20% off · ${mins(v)} min left`, `2わりびき · のこり ${mins(v)}ふん`) : v?.sellBonus ? L(`I pay 20% more · ${mins(v)} min left`, `2わり たかく かうよ · のこり ${mins(v)}ふん`) : '';
    strip.innerHTML = `<span class="clerk-face"><img alt="" hidden></span><div class="clerk-say"><b>${esc(info.name?.en || '')}</b><span lang="en">${esc(c.nice[0])}</span>${deal ? `<em>${esc(deal)}</em>` : ''}</div>`;
    dlg.prepend(strip);
    portraitShots({ ...info }).then((p) => { const img = strip?.querySelector('img'); if (img && p?.smile) { img.src = p.smile; img.hidden = false; } }).catch(() => {});
    const mine = strip;
    clearInterval(stripTimer);
    stripTimer = setInterval(() => {
      if (!mine.isConnected || !dlg.open) { mine.remove(); clearInterval(stripTimer); return; }
      const em = mine.querySelector('em'); const now = visiting(c.channel, c.stall);
      if (em) { if (!now) em.remove(); else em.textContent = now.discount ? L(`20% off · ${mins(now)} min left`, `2わりびき · のこり ${mins(now)}ふん`) : L(`I pay 20% more · ${mins(now)} min left`, `2わり たかく かうよ · のこり ${mins(now)}ふん`); }
    }, 15000);
  }
  const mins = (v) => Math.max(1, Math.ceil((v.exp - Date.now()) / 60000));

  // ゲートの 前の 人と 話す。go：ワープ（main-island.js の goWorld）。
  function gate(spot, go) {
    if (!social?.talk) return false;
    const info = social.residentInfo('main', spot);
    const destEn = String(spot.en || '').replace(/^Gate to /i, '') || 'a new world';
    const destJa = String(spot.ja || '').replace(/への ゲート$/, '') || 'べつの せかい';
    const extra = GATE_TALK[spot.to] || ['Have a nice trip!', 'いってらっしゃい！'];
    return social.talk.open({
      ...info, mode: 'gate',
      lines: [line([`Hello! This gate goes to ${destEn}.`, `こんにちは！ この ゲートは ${destJa} に つながって いるよ。`], 'happy'), line(extra, 'smile'), line(['Do you want to warp?', 'ワープ する？'], 'smile')],
      gate: { go },
    });
  }

  // 英単語ハウスの 先生と 話す。open：英単語ハウスの 画面（main-island.js の wordhouse.open）。
  function house(spot, open) {
    const h = HOUSE_TALK[spot?.id];
    if (!h || !social?.talk) return false;
    const info = social.residentInfo('main', spot);
    return social.talk.open({
      ...info, mode: 'gate',
      lines: [line(h.greet, 'happy'), line(['Shall we do a word quiz?', 'ことばの クイズ、やって みる？'], 'smile')],
      gate: { label: ['📖 Start!', '📖 はじめる'], go: () => { open(); setTimeout(() => embed(info, { nice: h.nice }), 60); } },
    });
  }

  return {
    start, visiting, gate, house, isClerk: (at) => isClerkSpot(at?.island, at?.spot), isTalk: (at) => isTalkSpot(at?.island, at?.spot),
    onAsk: (m) => settle('ask', m),
    onResult: (m) => { if (m?.wallet) onWallet?.(m.wallet); if (m?.bag) onFood?.(m); settle('result', m); },
    onError: (m) => { if (m?.keep) return; if (m?.reason === 'too far') toast(L('Go to the shop first.', 'おみせの まえで はなしてね。')); settle('ask', { error: true, reason: m?.reason }); settle('result', { error: true, reason: m?.reason }); },
  };
}

