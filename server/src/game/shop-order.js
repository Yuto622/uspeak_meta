// お店で 英語を つかって 買う（2026-11）。「Two apples, please.」を えらぶか 言うと 買える。
//
// ・お店の 人が「What would you like?」と きく → 子どもは 英語の 3 つから 1 つ えらぶ（または 🎤 で 言う）。
//   3 つは どれも 正しい 英語。ちがうのは 意味だけ（ちがう 品・ちがう 数）。正解の 場所は まいかい ばらばら。
// ・きめるのは 部屋（ClassRoom の order:*）。ページに わたすのは 文と 日本語の 意味だけで、どれが 正解かは 送らない。
// ・正解の あと、部屋が いつもの 買いもの（food:buy・wear:buy・block:buy・prop:buy・economy buy）を 1 回だけ 通す
//   （みじかい 「とおって いい」券＝pass。ページから 直接 買いものを 頼んでも、券が なければ ことわる）。
// ・言った 文の 判定は 意味で 見る：品の 名前と 数が 合って いて、ていねいな 言いかた（please / Can I have / I'd like）なら 正解。
//   ふだんの 音声判定（eiken.js の normalise・distance）と 同じ ゆるさで 1 語の 聞きまちがいは ゆるす。
//   文ぜんたいの 編集距離だけで 見ると「Can I have three apples」が「two apples」の 1 語ちがいで 通って しまう＝数と 品は 名ざしで 見る。
import { randomBytes } from 'node:crypto';
import { normalise, distance } from './eiken.js';

export class OrderError extends Error {}

export const ORDER_TTL_MS = 10 * 60_000;  // 注文の 問題は さいごに 答えてから 10 分で きれる（ひらいた まま 放って おいた とき）
export const PASS_TTL_MS = 10_000;        // 正解から 買いものまでの 券（部屋の 中で すぐ つかう）
export const QTY_MAX = 3;
export const NUMBER_WORDS = ['', 'one', 'two', 'three'];
const NUMBER_JA = ['', '1つ', '2つ', '3つ'];

// ていねいな 3 つの 言いかた。1 問の 3 つの 選択肢は 同じ 言いかたで そろえる（ちがいは 意味だけ）。
export const TEMPLATES = [
  { id: 'please', en: (np) => `${cap(np)}, please.`, ja: (j) => `${j} ください。` },
  { id: 'can', en: (np) => `Can I have ${np}, please?`, ja: (j) => `${j} もらえますか？` },
  { id: 'like', en: (np) => `I'd like ${np}, please.`, ja: (j) => `${j} おねがいします。` },
];

export const ASK = { en: 'What would you like?', ja: 'なにに しますか？' };
export const RETRY = { en: 'Hmm? Say it again, please.', ja: 'あれ？ もう いちど いってね。' };
export const POLITE = { en: 'Say "please", too!', ja: '「please」も つけて いってね。' };

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
// 名前は 文の 中なので 小文字に（BMX のような 大文字だけの 語は そのまま）。
export const lowerName = (en) => String(en || '').split(' ').map((w) => (/^[A-Z0-9]{2,}/.test(w) ? w : w.toLowerCase())).join(' ').trim();
const vowel = (s) => /^[aeiou]/i.test(s) && !/^(uni|use|euro|one)/i.test(s);
const IRREGULAR = { loaf: 'loaves' };
const plural = (w) => (IRREGULAR[w] || null) ?? (/(s|x|z|ch|sh)$/.test(w) ? `${w}es` : /[^aeiou]y$/.test(w) ? `${w.slice(0, -1)}ies` : `${w}s`);

// 品の 名前の 形。
//   count：数える 品（たべもの）。a / an / two / three ＋ 複数形。
//   unit ：数えにくい のみもの（milk）は「a glass of milk / two glasses of milk」。
//   one  ：1 こだけ もつ 品（ふく・ブロック・かぐ・ぶき・じてんしゃ）。「the red cap」。
export function nounPhrase(noun, qty) {
  const name = lowerName(noun.en);
  if (noun.form === 'one') return `the ${name}`;
  if (noun.unit) {
    const unit = qty === 1 ? noun.unit : plural(noun.unit);
    return `${qty === 1 ? (vowel(noun.unit) ? 'an' : 'a') : NUMBER_WORDS[qty]} ${unit} of ${name}`;
  }
  const words = name.split(' ');
  if (qty !== 1) words[words.length - 1] = noun.plural || plural(words[words.length - 1]);
  return `${qty === 1 ? (vowel(name) ? 'an' : 'a') : NUMBER_WORDS[qty]} ${words.join(' ')}`;
}
export function jaPhrase(noun, qty) {
  if (noun.form === 'one') return `${noun.ja}を`;
  const COUNTER = { glass: ['', '1ぱい', '2はい', '3ばい'], loaf: ['', '1きん', '2きん', '3きん'] };
  return `${noun.ja}を ${(COUNTER[noun.unit] || NUMBER_JA)[qty]}`;
}
export function sentence(noun, qty, template) {
  return { en: template.en(nounPhrase(noun, qty)), ja: template.ja(jaPhrase(noun, qty)) };
}

// のみものの うつわ（数えにくい もの）。
const UNITS = { milk: 'glass' };

// 屋台の 品 → 名前の 形。
export const foodNoun = (it) => ({ id: it.id, en: it.en, ja: it.ja, form: 'count', ...(it.unit || UNITS[it.id] ? { unit: it.unit || UNITS[it.id] } : {}) });
export const oneNoun = (id, en, ja) => ({ id, en: String(en || id), ja: String(ja || en || id), form: 'one' });

const shuffle = (arr, random) => { for (let i = arr.length - 1; i > 0; i -= 1) { const j = Math.floor(random() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; } return arr; };

// 1 問を つくる。target＝買いたい 品（noun）、qty、pool＝おなじ お店の ほかの 品（noun の 列・ちがう 品の 選択肢に つかう）。
// 返すのは 3 つの 選択肢と 正解の 場所（部屋だけが もつ）。
//   数える 品：1 つは ちがう 品（同じ 数）、1 つは ちがう 数（同じ 品）。
//   1 こだけの 品：2 つとも ちがう 品。
// template：言いかたを きめる とき（会話で れんしゅう した「I'd like …」）。なければ 3 つから ばらばら。
export function makeChallenge({ target, qty = 1, pool = [], random = Math.random, template: fixed = '' }) {
  if (!target) throw new OrderError('no item');
  const q = target.form === 'one' ? 1 : Math.max(1, Math.min(QTY_MAX, Math.floor(Number(qty) || 1)));
  const template = TEMPLATES.find((t) => t.id === fixed) || TEMPLATES[Math.floor(random() * TEMPLATES.length)];
  const others = shuffle(pool.filter((n) => n.id !== target.id && lowerName(n.en) !== lowerName(target.en)), random);
  const picks = [{ noun: target, qty: q }];
  const seen = new Set([lowerName(target.en)]);
  const take = (n) => { if (!n || seen.has(lowerName(n.en))) return false; seen.add(lowerName(n.en)); picks.push({ noun: n, qty: n.form === 'one' ? 1 : q }); return true; };
  if (target.form !== 'one') {
    // ちがう 数：ほかの 2 つの 数から 1 つ。
    const nums = [1, 2, 3].filter((n) => n !== q);
    picks.push({ noun: target, qty: nums[Math.floor(random() * nums.length)] });
    for (const n of others) if (take(n)) break;
    // ちがう 品が ない お店（1 しゅるいだけ）なら、のこりの 数で うめる。
    if (picks.length < 3) picks.push({ noun: target, qty: [1, 2, 3].find((n) => n !== q && n !== picks[1].qty) });
  } else {
    for (const n of others) { if (picks.length >= 3) break; take(n); }
  }
  if (picks.length < 3) throw new OrderError('not enough items');
  const order = shuffle([0, 1, 2], random);
  const choices = order.map((i) => ({ ...sentence(picks[i].noun, picks[i].qty, template), id: picks[i].noun.id, qty: picks[i].qty }));
  return { target, qty: q, template: template.id, choices, correct: order.indexOf(0) };
}

// ---- 言った 文の 判定 ------------------------------------------------------------------

const DIGITS = { 1: 1, 2: 2, 3: 3, one: 1, two: 2, three: 3 };
const SOUNDALIKE = { to: 2, too: 2, tree: 3 };   // 「two apples」が「to apples」と 聞こえる。品の すぐ 前の ときだけ 数に する
const POLITE_RE = /\bplease\b|\b(?:can|could|may) i (?:have|get|buy)\b|\bi'?d like\b|\bi would like\b|\bid like\b|\bi want\b/;

const tokensOf = (en) => normalise(lowerName(en)).split(' ').filter((w) => w && !['the', 'a', 'an', 'of'].includes(w));
const singular = (w) => (/ies$/.test(w) ? `${w.slice(0, -3)}y` : /(ch|sh|x|z|ss)es$/.test(w) ? w.slice(0, -2) : /s$/.test(w) && !/ss$/.test(w) ? w.slice(0, -1) : w);
const close = (a, b) => a === b || singular(a) === singular(b) || (a.length >= 4 && distance([...singular(a)], [...singular(b)]) <= Math.floor(a.length / 4));

// 名前の 語が ぜんぶ 聞こえたか。点（ぴったり 2・にている 1。1 語でも 聞こえなければ -1）と、さいしょの 語の 位置。
// 「water melon」の ような 2 語の 聞こえかたも ゆるす。
// 品の 名前と まちがえない ことば（「have」は「cake」に にて いる）。にている かの 見くらべは これ いがいの 語で。
const FILLER = new Set(['can', 'could', 'may', 'i', "i'd", 'id', 'have', 'get', 'buy', 'please', 'like', 'would', 'want', 'the', 'a', 'an', 'of', 'some', 'one', 'two', 'three', 'to', 'too', 'and', 'yes', 'um', 'uh']);
const formsOf = (t) => new Set([t, plural(t), `${t}s`, singular(t)]);
function matchName(tokens, words0) {
  const words = words0.map((w) => (FILLER.has(w) ? '' : w));
  const joined = words.map((w, i) => (i + 1 < words.length && w && words[i + 1] ? w + words[i + 1] : ''));
  let first = -1; let score = 0;
  for (const t of tokens) {
    const forms = formsOf(t);
    const exact = (w) => !!w && (forms.has(w) || singular(w) === singular(t));
    let at = words.findIndex(exact); let pts = 2;
    if (at < 0) at = joined.findIndex((w) => w && exact(w));
    if (at < 0) { at = words.findIndex((w) => w && close(t, w)); pts = 1; }
    if (at < 0) at = joined.findIndex((w) => w && close(t, w));
    if (at < 0) return { score: -1, at: -1 };
    score += pts;
    if (first < 0 || at < first) first = at;
  }
  return { score, at: first };
}

// heard：マイクが 聞きとった 文字。target・qty：買いたい もの。others：おなじ お店の ほかの 品（まちがいを 見わける）。
// 返すのは { correct, why }。why は 'item'（品が ちがう・聞こえない）/ 'number'（数が ちがう）/ 'polite'（please が ない）/ 'empty'。
export function judgeOrder({ heard, target, qty = 1, others = [] }) {
  const said = normalise(String(heard ?? '').slice(0, 200)).replace(/\bi d\b/g, "i'd");
  const words = said.split(' ').filter(Boolean);
  if (!words.length) return { correct: false, why: 'empty' };
  const want = tokensOf(target.en);
  const mine = matchName(want, words);
  if (mine.score < 0) return { correct: false, why: 'item' };
  const at = mine.at;
  // もっと ぴったり 合う ほかの 品が あれば（「red cap」と 言って、品は「cap」）、それを 言った ことに する。
  for (const o of others) {
    if (o.id === target.id || lowerName(o.en) === lowerName(target.en)) continue;
    const ot = tokensOf(o.en);
    const m = matchName(ot, words);
    if (m.score > mine.score || (m.score === mine.score && m.score > 0 && ot.length > want.length)) return { correct: false, why: 'item' };
  }
  if (target.form !== 'one') {
    const nums = new Set();
    words.forEach((w, i) => {
      if (DIGITS[w]) nums.add(DIGITS[w]);
      else if (SOUNDALIKE[w] && i + 1 < words.length && (i + 1 === at || (target.unit && words[i + 1].startsWith(target.unit.slice(0, 4))))) nums.add(SOUNDALIKE[w]);
    });
    if (nums.size === 0 && words.some((w) => w === 'a' || w === 'an')) nums.add(1);
    if (nums.size > 1) return { correct: false, why: 'number' };
    const n = nums.size ? [...nums][0] : 1;
    if (n !== qty) return { correct: false, why: 'number' };
  }
  if (!POLITE_RE.test(said)) return { correct: false, why: 'polite' };
  return { correct: true, why: '' };
}

// ---- 注文の 券（1 人 1 つ）-------------------------------------------------------------

export const newToken = () => randomBytes(6).toString('hex');

// 部屋に のこす 注文。ページに 送る 形（publicOrder）には 正解の 場所を 入れない。
export function openOrder({ shop, stall = '', target, qty, pool, price, icon = '', template = '', random = Math.random, now = Date.now() }) {
  const ch = makeChallenge({ target, qty, pool, random, template });
  return {
    token: newToken(), shop, stall, id: target.id, qty: ch.qty, price, total: price * ch.qty, icon,
    target, pool, choices: ch.choices, correct: ch.correct, template: ch.template, tries: 0, exp: now + ORDER_TTL_MS,
  };
}
export function publicOrder(o) {
  return {
    token: o.token, shop: o.shop, stall: o.stall, id: o.id, qty: o.qty, price: o.price, total: o.total, icon: o.icon,
    name: { en: o.target.en, ja: o.target.ja },
    ask: ASK, retry: RETRY,
    choices: o.choices.map((c) => ({ en: c.en, ja: c.ja })),
  };
}

// 答える。choice（番号）か heard（言った 文字）。まちがいは tries を ふやす。
export function answerOrder(o, { choice, heard } = {}, now = Date.now()) {
  if (!o) throw new OrderError('no order');
  if (now > o.exp) throw new OrderError('expired');
  let correct; let why = '';
  let mode;
  if (typeof heard === 'string') {
    mode = 'shop-say';
    const res = judgeOrder({ heard, target: o.target, qty: o.qty, others: o.pool });
    correct = res.correct; why = res.why;
  } else {
    mode = 'shop-pick';
    const i = Number(choice);
    if (!Number.isInteger(i) || i < 0 || i >= o.choices.length) throw new OrderError('invalid choice');
    correct = i === o.correct;
    if (!correct) why = o.choices[i].id !== o.id ? 'item' : 'number';
  }
  if (!correct) { o.tries += 1; o.exp = now + ORDER_TTL_MS; }   // まちがえても まだ たのんで いる：のこり時間を のばす
  return { correct, why, mode, tries: o.tries, showJa: o.tries >= 2, answer: o.choices[o.correct].en };
}

export function replyFor(o) {
  const coins = o.total === 1 ? 'coin' : 'coins';
  return o.total > 0
    ? { en: `Here you are! That's ${o.total} ${coins}.`, ja: `はい、どうぞ！ ${o.total} コインです。` }
    : { en: 'Here you are! It\'s free.', ja: 'はい、どうぞ！ ただです。' };
}
