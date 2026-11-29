// お店の 前の 店員さんと 話す（2026-11）。「話しかける → あいさつ → クイズ 1 問 → お店」を 1 つの 会話に。
//
// ・クイズは 来店 1 回に 1 問。「What's this? 🍎」→ 英語の 3 つから えらぶ（絵は その お店の 品）。
// ・1 回目で 正解：この 来店の あいだ（10 分）お店の 品が 2 わり びき（かいとりやは 2 わり 高く かいとる）。
//   さらに おまけ（たべもの 1 こ）を その お店で 1 日 1 回。
// ・まちがえても もう いちど えらべる（正解まで）。2 回目からの 正解・スキップは 定価で 買える。
// ・来店の あいだは 品ごとの 英語の 注文（shop-order.js）を とばす（「毎回 クイズは つかれる」）。
// ・正解の 場所は 部屋だけが もつ。ページに わたすのは 絵と 文だけ。
export class ClerkError extends Error {}

export const CLERK_DISCOUNT = 0.2;          // 正解の わりびき
export const CLERK_SELL_BONUS = 0.2;        // かいとりやの うる ときの ふえかた
export const CLERK_VISIT_MS = 10 * 60_000;  // 1 回の 来店（この あいだ 定価／わりびきで 買える）
export const CLERK_BONUS_COINS = 5;         // おまけの たべものが かばんに 入らない ときの かわり

// メインの島の お店（spot の id）。channel は 部屋の 買いものの 名前（shop-order.js と 同じ）。
export const CLERKS = {
  shop_food0: { kind: 'food_shop', channel: 'food', stall: 'fruit' },
  shop_food2: { kind: 'food_shop', channel: 'food', stall: 'sweets' },
  shop_food3: { kind: 'food_shop', channel: 'food', stall: 'drinks' },
  fish_buy: { kind: 'fish_buy', channel: 'fish' },
  clothes: { kind: 'wear_shop', channel: 'wear' },
  blocks: { kind: 'block_shop', channel: 'block' },
  mansion: { kind: 'land_shop', channel: 'land' },
  weapons: { kind: 'weapon_shop', channel: 'weapon' },
  bike_shop: { kind: 'bike_shop', channel: 'bike' },
};

// 絵で わかる ことば（英検5級〜4級くらい）。[絵, 英語（冠詞つき）, 日本語]
const W = (icon, en, ja) => ({ icon, en, ja });
const WORDS = {
  fish: [W('🐙', 'an octopus', 'たこ'), W('🦀', 'a crab', 'かに'), W('🦐', 'a shrimp', 'えび'), W('🐳', 'a whale', 'くじら'), W('🦈', 'a shark', 'さめ'), W('🐢', 'a turtle', 'かめ'), W('🦑', 'a squid', 'いか'), W('🐟', 'a fish', 'さかな'), W('🐬', 'a dolphin', 'いるか')],
  wear: [W('🧢', 'a cap', 'ぼうし'), W('👕', 'a T-shirt', 'Tシャツ'), W('👗', 'a dress', 'ワンピース'), W('👟', 'a shoe', 'くつ'), W('🧦', 'a sock', 'くつした'), W('👓', 'glasses', 'めがね'), W('🎒', 'a bag', 'かばん'), W('🧣', 'a scarf', 'マフラー'), W('🧤', 'gloves', 'てぶくろ')],
  block: [W('🧱', 'a brick', 'れんが'), W('🪨', 'a rock', 'いわ'), W('🪵', 'wood', 'き（ざいもく）'), W('💧', 'water', 'みず'), W('🌳', 'a tree', 'き'), W('🏠', 'a house', 'いえ'), W('⭐', 'a star', 'ほし'), W('🌸', 'a flower', 'はな')],
  land: [W('🏠', 'a house', 'いえ'), W('🚪', 'a door', 'ドア'), W('🪟', 'a window', 'まど'), W('🛏️', 'a bed', 'ベッド'), W('🛋️', 'a sofa', 'ソファ'), W('🏝️', 'an island', 'しま'), W('🌳', 'a tree', 'き'), W('🔑', 'a key', 'かぎ')],
  weapon: [W('🗡️', 'a sword', 'けん'), W('🏹', 'a bow', 'ゆみ'), W('🛡️', 'a shield', 'たて'), W('🪓', 'an ax', 'おの'), W('🔨', 'a hammer', 'ハンマー'), W('🪄', 'a magic wand', 'まほうの つえ'), W('👑', 'a crown', 'おうかん'), W('🐉', 'a dragon', 'ドラゴン')],
  bike: [W('🚲', 'a bike', 'じてんしゃ'), W('🛞', 'a wheel', 'タイヤ'), W('🔔', 'a bell', 'ベル'), W('⛑️', 'a helmet', 'ヘルメット'), W('🚗', 'a car', 'くるま'), W('🚌', 'a bus', 'バス'), W('🚂', 'a train', 'でんしゃ'), W('🛴', 'a scooter', 'キックボード')],
};
// 屋台の 品の 英語（数えない のみものは 冠詞なし）
const FOOD_NP = { apple: 'an apple', banana: 'a banana', watermelon: 'a watermelon', cookie: 'a cookie', donut: 'a donut', cake: 'a cake', milk: 'milk', juice: 'orange juice', smoothie: 'a smoothie' };

export function clerkWords(spotId, foodShops = {}) {
  const c = CLERKS[spotId];
  if (!c) throw new ClerkError('no such shop');
  if (c.channel === 'food') {
    const items = foodShops[c.stall]?.items || [];
    const own = items.map((it) => W(it.icon, FOOD_NP[it.id] || `a ${it.en}`, it.ja));
    // 屋台は 3 品だけ：ほかの 屋台の 品も まぜて えらべる 数を ふやす
    const more = Object.entries(foodShops).filter(([k]) => k !== c.stall).flatMap(([, s]) => s.items.map((it) => W(it.icon, FOOD_NP[it.id] || `a ${it.en}`, it.ja)));
    return { own, more };
  }
  return { own: WORDS[c.channel], more: [] };
}

const shuffle = (arr, random) => { for (let i = arr.length - 1; i > 0; i -= 1) { const j = Math.floor(random() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; } return arr; };
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const its = (np) => (/^(glasses|gloves)$/.test(np) ? `They're ${np}.` : `It's ${np}.`);

// 1 問：絵の 品（その お店の 品）と 3 つの 英語。
export function makeClerkQuiz(spotId, foodShops = {}, random = Math.random) {
  const { own, more } = clerkWords(spotId, foodShops);
  if (!own?.length) throw new ClerkError('no words');
  const target = own[Math.floor(random() * own.length)];
  const others = shuffle([...own, ...more].filter((w) => w.en !== target.en && w.icon !== target.icon), random).slice(0, 2);
  const choices = shuffle([target, ...others], random);
  return {
    icon: target.icon,
    say: `What's this? ${target.icon}`, ja: 'これは なに？',
    options: choices.map((w) => ({ en: cap(its(w.en)), ja: `${w.ja}だよ。` })),
    correct: choices.indexOf(target),
    word: target.en.replace(/^(a|an) /, ''),
  };
}
export const publicClerkQuiz = (q) => ({ icon: q.icon, say: q.say, ja: q.ja, options: q.options });

// おまけの たべもの：屋台は その 屋台の いちばん 安い 品、ほかの お店は クッキー。
export function bonusFood(spotId, foodShops = {}) {
  const c = CLERKS[spotId];
  if (c?.channel === 'food') {
    const items = [...(foodShops[c.stall]?.items || [])].sort((a, b) => a.price - b.price);
    if (items[0]) return items[0].id;
  }
  return 'cookie';
}

// わりびきの 返金（買った あとに もどす）。
export const discountOf = (price, rate) => Math.max(0, Math.floor((Number(price) || 0) * (Number(rate) || 0)));
