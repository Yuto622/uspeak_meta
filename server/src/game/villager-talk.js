// 住民との まいにちの 会話（住民の 設計書 v1.0 の 1.3・1.4）：住民が 英語で 1 こと 言い、子どもが 英語で へんじを する。
// きめるのは ぜんぶ 部屋（ここ）。ページは 選んだ 番号か、マイクの 聞きとった 文字だけ 送る。
//
//   ・まいにち：正しく へんじ できたら なかよしの 点が +1（1 人 1 日 1 回・日本の 日づけ）。話す だけでは なにも ふえない。
//   ・この 住民が すきな たべものは 英語の ヒント（"I like red fruit."）で 言う → あげる ことが 読解に なる。
//     あげた ときの 反応も 英語（"Oh, an apple! I love apples. Thank you!" / "Oh… I don't like milk."）。にがてな ものは 点が へる。
//   ・たんじょうび（世界の こよみ＝ぼくじょう島と 同じ）："Happy birthday!" と 言えた 日に あげると 点が 5 ばい。
//   ・ハートイベント：❤ 2・4・6・8 で 1 回だけの みじかい 英語の おはなし（4 行）と さいごに 1 つ えらぶ。
//   ・おぼえて いる：「すきな 色は？」などの こたえを おぼえて、あとで "You like blue, right?" と 言う。
//   ・おまつり：ひろばの ステージの 季節の しらせ（`festivalOf`。いまは しらせだけ）。
// まちがいの 選択肢は 会話の 4 たくと 同じ きまり（文法は 正しく、この 場面では 意味が ちがう・訳つき）。
// なかよしの 点は food.js の friends（{ p, d, n }）を そのまま つかう（たべものを あげるのと 同じ 表）。
import { fillName, cleanName, shuffleOrder } from '../../../client/dist/lesson-data.js';
import { judgeSpoken } from './eiken.js';
import { spokenForm } from './lesson-talk.js';
import { calendarOf, SEASON_DAYS } from './farm.js';
import { ITEMS as FOOD_ITEMS, POINTS_PER_HEART, FRIEND_CAP, favouriteOf, STARTER_FOOD } from './food.js';

export class VillagerTalkError extends Error {}

const A = (en, ja) => ({ en, ja });
const KEY = /^[a-z0-9_]{1,24}:[a-z0-9_-]{1,40}$/;
export const VILLAGERS_MAX = 300;
export const TALK_GAP_MS = 400;
export const BIRTHDAY_TIMES = 5;
export const EVENT_HEARTS = [2, 4, 6, 8];
const jst = (now) => new Date(now + 9 * 3600e3).toISOString().slice(0, 10);
const hash = (s) => { let h = 2166136261; for (const c of String(s)) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const heartsOf = (p) => Math.floor((Number(p) || 0) / POINTS_PER_HEART);

// ---- まいにちの ことば -------------------------------------------------------------------
// { id, say, ja, answer, wrong:[2], accept? }。memory：{ topic, valid:[{en,ja,value}] } は「すきな ○○は？」（どれを えらんでも ○・おぼえる）。
export const DAILY = [
  { id: 'howareyou', say: 'Good morning, {name}! How are you today?', ja: 'おはよう、{name}！ きょうは げんき？', answer: A('I’m fine, thank you.', 'げんき です、ありがとう。'),
    wrong: [A('I’m ten years old.', 'わたしは 10さい です。'), A('It’s on the table.', 'テーブルの 上に あります。')], accept: ['I’m good, thank you.', 'I’m fine.', 'Fine, thank you.', 'I’m great, thank you.'] },
  { id: 'sunny', say: 'It’s a nice day! Do you like sunny days?', ja: 'いい 天気だね！ はれの 日は すき？', answer: A('Yes, I do.', 'うん、すき。'),
    wrong: [A('Yes, it is.', 'うん、そう です。'), A('Yes, I am.', 'うん、わたしは そう です。')], accept: ['Yes, I do!', 'Yes, I like sunny days.'] },
  { id: 'english', say: 'Do you like English, {name}?', ja: '{name}は えいごが すき？', answer: A('Yes, I do.', 'うん、すき。'),
    wrong: [A('Yes, it is.', 'うん、そう です。'), A('Yes, I am.', 'うん、わたしは そう です。')], accept: ['Yes, I do!', 'Yes, I like English.'] },
  { id: 'swim', say: 'I’m going to the beach. Can you swim?', ja: 'うみに いくんだ。 およげる？', answer: A('Yes, I can.', 'うん、およげる。'),
    wrong: [A('Yes, I do.', 'うん、する。'), A('Yes, it is.', 'うん、そう です。')], accept: ['No, I can’t.', 'Yes, I can swim.', 'No, I cannot.'] },
  { id: 'rain', say: 'Oh! Look, it’s raining.', ja: 'あ！ みて、あめが ふって きた。', answer: A('Oh, no! Let’s go inside.', 'たいへん！ なかに はいろう。'),
    wrong: [A('Yes, it’s sunny today.', 'うん、きょうは はれ だね。'), A('Good night! See you.', 'おやすみ！ またね。')], accept: ['Let’s go inside.', 'Oh no, let’s go inside!'] },
  { id: 'hungry', say: 'I’m hungry. It’s twelve o’clock!', ja: 'おなかが すいた。 12じ だよ！', answer: A('Let’s eat lunch!', 'おひるごはんを たべよう！'),
    wrong: [A('Let’s eat breakfast!', 'あさごはんを たべよう！'), A('You’re welcome.', 'どういたしまして。')], accept: ['Let’s have lunch!', 'Let’s eat lunch together!'] },
  { id: 'bye', say: 'Thank you for coming! See you tomorrow.', ja: 'きて くれて ありがとう！ また あしたね。', answer: A('See you tomorrow!', 'また あしたね！'),
    wrong: [A('Nice to meet you.', 'はじめまして。'), A('Good morning!', 'おはよう！')], accept: ['See you!', 'Bye! See you tomorrow!', 'Goodbye! See you tomorrow!'] },
  { id: 'where', say: 'I can’t find my cat. Is it under the table?', ja: 'ねこが いないの。 テーブルの 下に いる？', answer: A('No. It’s on the chair.', 'ううん。 いすの 上に いるよ。'),
    wrong: [A('No. It’s a dog.', 'ううん。 それは いぬ だよ。'), A('Yes, I like cats.', 'うん、ねこが すき。')], accept: ['It’s on the chair.', 'No, it is on the chair.'] },
  // おぼえる 質問（どれを えらんでも ○。えらんだ ものを おぼえる）
  { id: 'colour', say: 'What’s your favorite color, {name}?', ja: '{name}の すきな 色は？', memory: { topic: 'colour', valid: [A('I like blue.', 'あおが すき。'), A('I like red.', 'あかが すき。'), A('I like green.', 'みどりが すき。'), A('I like yellow.', 'きいろが すき。'), A('I like pink.', 'ピンクが すき。')].map((o) => ({ ...o, value: o.en.split(' ')[2].replace('.', '') })) },
    wrong: [A('I’m eight years old.', 'わたしは 8さい です。'), A('It’s Monday.', 'げつようび です。')] },
  { id: 'food', say: 'What food do you like?', ja: 'どんな たべものが すき？', memory: { topic: 'food', valid: [A('I like apples.', 'りんごが すき。'), A('I like cake.', 'ケーキが すき。'), A('I like bananas.', 'バナナが すき。'), A('I like pizza.', 'ピザが すき。')].map((o) => ({ ...o, value: o.en.split(' ')[2].replace('.', '') })) },
    wrong: [A('I’m hungry now.', 'いま おなかが すいて いる。'), A('It’s in the kitchen.', 'だいどころに ある。')] },
  { id: 'animal', say: 'What animal do you like?', ja: 'どんな どうぶつが すき？', memory: { topic: 'animal', valid: [A('I like dogs.', 'いぬが すき。'), A('I like cats.', 'ねこが すき。'), A('I like rabbits.', 'うさぎが すき。'), A('I like pandas.', 'パンダが すき。')].map((o) => ({ ...o, value: o.en.split(' ')[2].replace('.', '') })) },
    wrong: [A('I have a pencil.', 'えんぴつを もって いる。'), A('It’s blue.', 'あお です。')] },
  { id: 'sport', say: 'What sport do you like?', ja: 'どんな スポーツが すき？', memory: { topic: 'sport', valid: [A('I like soccer.', 'サッカーが すき。'), A('I like baseball.', 'やきゅうが すき。'), A('I like swimming.', 'すいえいが すき。'), A('I like tennis.', 'テニスが すき。')].map((o) => ({ ...o, value: o.en.split(' ')[2].replace('.', '') })) },
    wrong: [A('I’m from Japan.', 'にほんから きました。'), A('It’s a ball.', 'それは ボール です。')] },
];
export const DAILY_BY_ID = new Map(DAILY.map((d) => [d.id, d]));
// おぼえた ことを 言う（"You like blue, right?"）。
export const REMEMBER_LINES = {
  colour: (v) => ({ id: 'mem-colour', say: `You like ${v}, right, {name}?`, ja: `{name}は ${v} が すき なんだよね？`, answer: A('Yes, I do!', 'うん、すき！'), wrong: [A('Yes, it is!', 'うん、そう だよ！'), A('Yes, I am!', 'うん、わたしは そう！')], accept: ['Yes, I do.', `Yes, I like ${v}.`] }),
  food: (v) => ({ id: 'mem-food', say: `You like ${v}, right? I like ${v}, too!`, ja: `${v} が すき なんだよね？ わたしも すき！`, answer: A('Me, too! Let’s eat together.', 'わたしも！ いっしょに たべよう。'), wrong: [A('Me, too! Let’s play soccer.', 'わたしも！ サッカーを しよう。'), A('No, it isn’t.', 'ううん、ちがう。')], accept: ['Me too! Let’s eat together!', 'Let’s eat together!'] }),
  animal: (v) => ({ id: 'mem-animal', say: `You like ${v}, right? Look, a picture of ${v}!`, ja: `${v} が すき なんだよね？ みて、${v} の しゃしん！`, answer: A('Wow! They’re so cute!', 'わあ！ とても かわいい！'), wrong: [A('Wow! They’re so hot!', 'わあ！ とても あつい！'), A('Yes, I am!', 'うん、わたしは そう！')], accept: ['Wow, so cute!', 'They are so cute!'] }),
  sport: (v) => ({ id: 'mem-sport', say: `You like ${v}, right? Let’s play ${v} together!`, ja: `${v} が すき なんだよね？ いっしょに しよう！`, answer: A('Yes, let’s!', 'うん、しよう！'), wrong: [A('Yes, I am!', 'うん、わたしは そう！'), A('No, it isn’t.', 'ううん、ちがう。')], accept: ['OK, let’s!', 'Yes, let’s play!', 'Sure, let’s!'] }),
};
const MEM_VALUE = /^[a-z]{2,12}$/;
export const BIRTHDAY_LINE = { id: 'birthday', say: 'Guess what, {name}? Today is my birthday!', ja: 'ねえ {name}、きょうは わたしの たんじょうび なんだ！', answer: A('Happy birthday!', 'おたんじょうび おめでとう！'),
  wrong: [A('Good morning!', 'おはよう！'), A('You’re welcome!', 'どういたしまして！')], accept: ['Happy birthday to you!', 'Oh, happy birthday!'] };

// ---- ハートイベント（❤ 2・4・6・8。1 回だけ）-----------------------------------------------
export const EVENTS = {
  2: { lines: [A('Hi, {name}! You talk to me every day.', 'やあ、{name}！ まいにち はなしかけて くれるね。'), A('I’m very happy.', 'とても うれしいよ。'), A('You are my friend now!', 'もう ともだち だね！'), A('Can I ask you something?', 'ひとつ きいても いい？')],
    say: 'Will you come and see me again tomorrow?', ja: 'あしたも あいに きて くれる？', answer: A('Yes, I will!', 'うん、くるよ！'), wrong: [A('Yes, it is!', 'うん、そう だよ！'), A('No, I’m not.', 'ううん、ちがうよ。')], accept: ['Yes, I will.', 'Sure, I will!', 'Of course!'] },
  4: { lines: [A('{name}, look at this!', '{name}、これ みて！'), A('It’s a picture of my family.', 'かぞくの しゃしん だよ。'), A('This is my mother. She is a teacher.', 'これは おかあさん。 せんせい なんだ。'), A('This is my little brother. He is five.', 'これは おとうと。 5さい だよ。')],
    say: 'How old is my little brother?', ja: 'おとうとは なんさい？', answer: A('He is five.', '5さい です。'), wrong: [A('He is a teacher.', 'せんせい です。'), A('He is my friend.', 'わたしの ともだち です。')], accept: ['He’s five.', 'Five.', 'He is five years old.'] },
  6: { lines: [A('Good news, {name}!', 'いい しらせ だよ、{name}！'), A('I made cookies this morning.', 'けさ クッキーを つくったんだ。'), A('They are for my friends.', 'ともだちの ための クッキー。'), A('And you are my good friend.', 'そして きみは だいじな ともだち。')],
    say: 'Do you want some cookies?', ja: 'クッキー たべる？', answer: A('Yes, please! Thank you!', 'うん、ちょうだい！ ありがとう！'), wrong: [A('Yes, I am. Thank you!', 'うん、わたしは そう。 ありがとう！'), A('No, it isn’t. Thank you!', 'ううん、ちがう。 ありがとう！')], accept: ['Yes, please!', 'Yes, please. Thank you.', 'Yes please, thank you!'] },
  8: { lines: [A('{name}, I have a secret.', '{name}、ひみつが あるの。'), A('I want to be a singer.', 'わたし、かしゅに なりたいんだ。'), A('I sing every night in my room.', 'まいばん へやで うたって いるの。'), A('You are the first friend I told!', 'はなしたのは きみが はじめて！')],
    say: 'Now, what do I want to be?', ja: 'さて、わたしは なにに なりたい？', answer: A('You want to be a singer.', 'かしゅに なりたい。'), wrong: [A('You want to be a teacher.', 'せんせいに なりたい。'), A('You want to be a doctor.', 'いしゃに なりたい。')], accept: ['A singer.', 'A singer!', 'You want to be a singer!'] },
};

// ---- すきな もの・にがてな もの（英語の ヒントと 反応）-------------------------------------
// 名前と、ヒント（どれが すきか 英語で わかる 文）。すきな ものは food.js の favouriteOf（屋台の 9 しゅるい）。
export const FOOD_WORDS = {
  apple: { a: 'an apple', many: 'apples', hint: A('I like red fruit. It’s round and sweet.', 'あかい くだものが すき。まるくて あまいの。') },
  banana: { a: 'a banana', many: 'bananas', hint: A('I like long, yellow fruit.', 'ながくて きいろい くだものが すき。') },
  watermelon: { a: 'a watermelon', many: 'watermelon', hint: A('I like big, green fruit. It’s red inside!', 'おおきくて みどりの くだものが すき。なかは あかいの！') },
  cookie: { a: 'a cookie', many: 'cookies', hint: A('I like small, sweet snacks. They’re crunchy!', 'ちいさくて あまい おやつが すき。カリカリなの！') },
  donut: { a: 'a donut', many: 'donuts', hint: A('I like round, sweet snacks with a hole.', 'あなの あいた まるくて あまい おやつが すき。') },
  cake: { a: 'some cake', many: 'cake', hint: A('I like birthday sweets with cream.', 'クリームの のった たんじょうびの おかしが すき。') },
  milk: { a: 'some milk', many: 'milk', hint: A('I like a white drink from cows.', 'うしから とれる しろい のみものが すき。') },
  juice: { a: 'some orange juice', many: 'orange juice', hint: A('I like an orange drink.', 'オレンジいろの のみものが すき。') },
  smoothie: { a: 'a smoothie', many: 'smoothies', hint: A('I like a cold fruit drink in a big cup.', 'おおきな コップの つめたい くだもの ドリンクが すき。') },
  croissant: { a: 'a croissant', many: 'croissants', hint: null },
  bread: { a: 'some bread', many: 'bread', hint: null },
};
// にがてな もの：すきな もの いがいで、名前の ハッシュで きまる（いつも 同じ）。
// はじめから もって いる りんご（STARTER_FOOD）は にがてに しない：さいしょの プレゼントで ❤ が へると「ふえない」に 見える。
export function dislikeOf(key) {
  const fav = favouriteOf(key);
  const ids = Object.keys(FOOD_WORDS).filter((id) => FOOD_WORDS[id].hint && id !== fav && id !== STARTER_FOOD);
  return ids[hash(`dislike:${key}`) % ids.length];
}
export function reactionFor(key, id, { birthday = false } = {}) {
  const w = FOOD_WORDS[id] || { a: 'this', many: 'it' };
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const ja = FOOD_ITEMS.get(id)?.ja || id;
  if (favouriteOf(key) === id) return { kind: 'love', en: `Oh, ${w.a}! I love ${w.many}. Thank you!${birthday ? ' What a great birthday!' : ''}`, ja: `わあ、${ja}！ だいすき なの。 ありがとう！${birthday ? ' さいこうの たんじょうび！' : ''}` };
  if (dislikeOf(key) === id) return { kind: 'dislike', en: `Oh… ${w.many === 'it' ? 'Hmm.' : `I don’t like ${w.many}.`}`, ja: `あ… ${ja}は にがて なんだ。` };
  return { kind: 'like', en: `${cap(w.a)}? Thank you!${birthday ? ' Happy birthday to me!' : ''}`, ja: `${ja}？ ありがとう！${birthday ? ' うれしい たんじょうび！' : ''}` };
}

// ---- たんじょうび（世界の こよみ）----------------------------------------------------------
const SEASONS = ['spring', 'summer', 'autumn', 'winter'];
export function birthdayOf(key) { const h = hash(`bday:${key}`); return { season: SEASONS[h % 4], day: 1 + (Math.floor(h / 4) % SEASON_DAYS) }; }
export function isBirthday(key, now = Date.now()) { const c = calendarOf(now); const b = birthdayOf(key); return c.season === b.season && c.seasonDay === b.day; }

// ---- おまつり（ひろばの ステージ）：季節の しらせ（いまは しらせだけ）--------------------------
export const FESTIVALS = {
  spring: A('Spring Festival on the plaza stage! Let’s sing “Hello, Spring!”', 'ひろばの ステージで はるの おまつり！「Hello, Spring!」を うたおう！'),
  summer: A('Summer Festival on the plaza stage! Let’s dance together!', 'ひろばの ステージで なつの おまつり！ いっしょに おどろう！'),
  autumn: A('Harvest Festival on the plaza stage! Bring your favorite food!', 'ひろばの ステージで しゅうかくさい！ すきな たべものを もって きてね！'),
  winter: A('Winter Festival on the plaza stage! Let’s sing “Jingle Bells”!', 'ひろばの ステージで ふゆの おまつり！「Jingle Bells」を うたおう！'),
};
export function festivalOf(now = Date.now()) { const c = calendarOf(now); return { season: c.season, ...FESTIVALS[c.season], today: c.seasonDay === 1 || c.seasonDay === c.seasonDays }; }

// ---- 保存（players の villagers_json）-----------------------------------------------------
// { v: { key: { t: 'YYYY-MM-DD'（へんじで ❤ を もらった 日）, e: イベントの ビット, b: 世界の 日（Happy birthday と 言えた 日）, r: 回数 } }, mem: { colour: 'blue', … } }
export const blankVillagers = () => ({ v: {}, mem: {} });
export function sanitizeVillagers(raw) {
  const out = blankVillagers();
  if (!raw || typeof raw !== 'object') return out;
  for (const [k, s] of Object.entries(raw.v || {}).slice(0, VILLAGERS_MAX)) {
    if (!KEY.test(k) || !s || typeof s !== 'object') continue;
    const o = {};
    if (typeof s.t === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s.t)) o.t = s.t;
    if (Number.isInteger(s.e) && s.e >= 0 && s.e < 16) o.e = s.e;
    if (Number.isInteger(s.b) && s.b >= 0) o.b = s.b;
    if (Number.isInteger(s.r) && s.r >= 0) o.r = Math.min(s.r, 1e6);
    out.v[k] = o;
  }
  for (const topic of Object.keys(REMEMBER_LINES)) if (typeof raw.mem?.[topic] === 'string' && MEM_VALUE.test(raw.mem[topic])) out.mem[topic] = raw.mem[topic];
  return out;
}

// ---- 1 回の 会話を 出す ---------------------------------------------------------------------
// friends：food の friends 表（点）。かえす もの：{ ask（ページへ）, turn（部屋が おぼえる：正しい 番号など）}。
export function askTalk(state, friends, key, name, now = Date.now(), random = Math.random) {
  if (typeof key !== 'string' || !KEY.test(key)) throw new VillagerTalkError('no such villager');
  const v = state.v[key] || {};
  const hearts = heartsOf(friends?.[key]?.p);
  const lines = [];
  let line; let kind = 'daily'; let eventAt = 0;
  // 1. まだ 見て いない ハートイベント（いちばん 小さい もの）
  const due = EVENT_HEARTS.find((h, i) => hearts >= h && !((v.e || 0) & (1 << i)));
  if (due) { kind = 'event'; eventAt = due; const ev = EVENTS[due]; lines.push(...ev.lines); line = { id: `event-${due}`, ...ev }; }
  // 2. たんじょうび
  else if (isBirthday(key, now) && v.b !== calendarOf(now).day) { kind = 'birthday'; line = BIRTHDAY_LINE; }
  else {
    // 3. まいにち：まわして 同じ ことばが つづかない ように。おぼえた ことが あれば ときどき それを 言う。
    const r = (v.r || 0) + hash(key) % DAILY.length;
    const memTopics = Object.keys(state.mem).filter((t) => REMEMBER_LINES[t]);
    if (memTopics.length && (v.r || 0) % 3 === 2) line = REMEMBER_LINES[memTopics[(v.r || 0) % memTopics.length]](state.mem[memTopics[(v.r || 0) % memTopics.length]]);
    else line = DAILY[r % DAILY.length];
    // すきな たべものの ヒント（まだ あてて いない ときだけ）
    const fav = favouriteOf(key);
    if (!friends?.[key]?.f && FOOD_WORDS[fav]?.hint) lines.push(FOOD_WORDS[fav].hint);
  }
  // えらぶ もの：ふつうは 答え 1 ＋ まちがい 2。おぼえる 質問は 正しい もの 2 つ（どちらでも ○）＋ まちがい 1。
  let opts;
  if (line.memory) {
    const pool = line.memory.valid.slice();
    const a = pool.splice(Math.floor(random() * pool.length), 1)[0];
    const b = pool.splice(Math.floor(random() * pool.length), 1)[0];
    opts = [{ ...a, ok: true }, { ...b, ok: true }, { ...line.wrong[Math.floor(random() * line.wrong.length)], ok: false }];
  } else opts = [{ ...line.answer, ok: true }, ...line.wrong.map((w) => ({ ...w, ok: false }))];
  opts = opts.map((o) => ({ ...o, en: fillName(o.en, name), ja: fillName(o.ja, name) }));
  const order = shuffleOrder(opts.length, random);
  const shown = order.map((k) => opts[k]);
  const turn = { key, kind, id: line.id, eventAt, ok: shown.map((o) => o.ok), values: shown.map((o) => o.value || ''), at: now, worldDay: calendarOf(now).day, slips: 0 };
  const ask = {
    key, kind, hearts,
    lines: lines.map((l) => ({ en: fillName(l.en, name), ja: fillName(l.ja, name) })),
    say: fillName(line.say, name), ja: fillName(line.ja, name),
    options: shown.map((o) => ({ en: o.en, ja: o.ja })),
    rewarded: v.t === jst(now),     // きょうは もう ❤ を もらった（へんじは できる・ふえない）
    name: cleanName(name),
  };
  return { ask, turn, line, opts: shown };
}

// へんじを はかる。c：ならべた 番号、said：マイク。かえす もの：{ correct, close, pick, heard }。
export function judgeTalk(turn, line, shown, name, { c, said, level = 'normal' } = {}) {
  if (typeof said === 'string') {
    const heard = said.slice(0, 160);
    const cmp = (t) => judgeSpoken(spokenForm(fillName(t, name)), spokenForm(heard), level);
    const rightIdx = shown.map((o, i) => (o.ok ? i : -1)).filter((i) => i >= 0);
    let best = { gap: Infinity, i: -1, correct: false, close: false };
    for (const i of rightIdx) { for (const t of [shown[i].en, ...(line.memory ? [] : line.accept || [])]) { const v = cmp(t); if (v.gap >= 0 && (v.gap < best.gap || (v.correct && !best.correct))) best = { ...v, i }; } }
    // おぼえる 質問：出て いない 色・たべものでも ○（"I like purple." は 文として 正しい）。
    if (line.memory && !best.correct) {
      const m = spokenForm(heard).match(/^(?:i like|my favorite (?:\w+ )?is|i love) ([a-z]+)$/);
      if (m) { best = { correct: true, close: false, gap: 0, i: -1, value: m[1] }; }
    }
    const wrongGap = Math.min(...shown.map((o, i) => (o.ok ? Infinity : (() => { const v = cmp(o.en); return v.gap < 0 ? Infinity : v.gap; })())));
    const correct = best.correct && !(Number.isFinite(wrongGap) && wrongGap <= best.gap);
    return { correct, close: !correct && best.close, pick: correct && best.i >= 0 ? best.i : undefined, heard, value: correct ? (best.value || (best.i >= 0 ? shown[best.i].value : '')) : '' };
  }
  const i = Number(c);
  if (!Number.isInteger(i) || i < 0 || i >= shown.length) throw new VillagerTalkError('invalid choice');
  return { correct: !!shown[i].ok, close: false, pick: i, value: shown[i].ok ? shown[i].value || '' : '' };
}

// 正しい へんじの あと：❤（1 日 1 回）・イベントの しるし・たんじょうびの しるし・おぼえる こと。friends は food の 表（ここで ふやす）。
export function settleTalk(state, friends, turn, line, verdict, now = Date.now()) {
  const key = turn.key;
  if (!state.v[key] && Object.keys(state.v).length >= VILLAGERS_MAX) throw new VillagerTalkError('too many villagers');
  const v = state.v[key] || (state.v[key] = {});
  const out = { gained: 0, rewardedToday: false };
  if (!verdict.correct) return out;
  v.r = (v.r || 0) + 1;
  if (turn.kind === 'event') { const i = EVENT_HEARTS.indexOf(turn.eventAt); if (i >= 0) v.e = (v.e || 0) | (1 << i); out.event = turn.eventAt; }
  if (turn.kind === 'birthday') { v.b = turn.worldDay; out.birthday = true; }
  if (line.memory && verdict.value && MEM_VALUE.test(verdict.value)) { state.mem[line.memory.topic] = verdict.value; out.remembered = { topic: line.memory.topic, value: verdict.value }; }
  const today = jst(now);
  if (v.t === today) { out.rewardedToday = true; return out; }
  v.t = today;
  const cur = friends[key] || { p: 0, d: today, n: 0 };
  const before = cur.p;
  cur.p = Math.min(FRIEND_CAP, cur.p + 1);
  friends[key] = cur;
  out.gained = cur.p - before; out.points = cur.p; out.hearts = heartsOf(cur.p); out.heartUp = heartsOf(cur.p) > heartsOf(before);
  return out;
}

// たべものを あげた あと（food.js の give の けっか）：にがて → へる、たんじょうびに おめでとうを 言えて いれば 5 ばい。
export function adjustGift(state, friends, key, id, gave, now = Date.now()) {
  const cur = friends[key];
  if (!cur) return { reaction: reactionFor(key, id) };
  const v = state.v[key] || {};
  const birthday = isBirthday(key, now) && v.b === calendarOf(now).day;
  const reaction = reactionFor(key, id, { birthday });
  const before = cur.p - (gave.gained || 0);
  if (reaction.kind === 'dislike') cur.p = Math.max(0, before - 1);
  else if (birthday) cur.p = Math.min(FRIEND_CAP, before + (gave.gained || 1) * BIRTHDAY_TIMES);
  return { reaction, birthday, gained: cur.p - before, points: cur.p, hearts: heartsOf(cur.p), heartUp: heartsOf(cur.p) > heartsOf(before) };
}
