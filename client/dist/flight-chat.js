// ひこうきの となりの せき（2026-11）：ワープの あいだ、となりに 島の 人（VRoid の 顔）が すわって いて、着くまで 英語で 雑談。
// rpg.js の fly() が uspeak:flight {phase:'start', to, name}、finishFlight() が {phase:'end'} を 出す。
// 会話は 3〜4 往復：となりの 人が きく → 子どもが 英語の こたえを 2〜3 から えらぶ（🔊）→ ひとこと かえす。判定・コイン・記録は なし（雑談）。
// 顔は faces/png@2x/<id>_<mood>.png（会話の 画面と 同じ VRoid の 絵）。
import { playVoice, stopVoice } from './speech.js';

const SEATMATES = ['emma', 'oliver', 'luna', 'finn', 'mika', 'sota', 'hana', 'ken', 'yui', 'gen', 'daichi', 'riko', 'tae', 'nobu', 'sakura', 'leo', 'mari', 'tom'];
const nameOf = (id) => id[0].toUpperCase() + id.slice(1);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const shuffle = (a) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };

// 1 つの やりとり：q（きく）・a（こたえの 候補）・r（こたえごとの へんじ。なければ 共通）
const OPEN = (me, dest) => ({ mood: 'happy', q: [`Hi! I'm ${me}. Are you going to ${dest} too?`, `こんにちは！ ${me} だよ。きみも ${dest} に いくの？`],
  a: [['Yes, I am!', 'うん、いくよ！'], ['Yes! Nice to meet you.', 'うん！ よろしくね。']], r: [["Me too! Let's have fun.", 'わたしも！ たのしもうね。'], 'happy'] });
const MIDDLE = [
  { mood: 'smile', q: ['What do you like to do?', 'なにを するのが すき？'],
    a: [['I like fishing.', 'つりが すき。'], ['I like reading.', 'よむのが すき。'], ['I like games.', 'ゲームが すき。']], r: [['Cool! Me too.', 'いいね！ わたしも。'], 'happy'] },
  { mood: 'surprised', q: ['Look out the window! What can you see?', 'まどの そとを 見て！ なにが 見える？'],
    a: [['I can see clouds.', 'くもが 見える。'], ['I can see the sea.', 'うみが 見える。'], ['I can see an island.', 'しまが 見える。']], r: [['Wow, so pretty!', 'わあ、きれい！'], 'love'] },
  { mood: 'smile', q: ['What is your favorite food?', 'すきな たべものは なに？'],
    a: [['I like pizza.', 'ピザが すき。'], ['I like curry.', 'カレーが すき。'], ['I like cake.', 'ケーキが すき。']], r: [['Yummy! I like it too.', 'おいしいよね！ わたしも すき。'], 'happy'] },
  { mood: 'happy', q: ['Do you like airplanes?', 'ひこうきは すき？'],
    a: [['Yes, I do!', 'うん、すき！'], ['A little.', 'ちょっとだけ。']], r: [["Flying is fun, isn't it?", 'とぶって たのしいね。'], 'smile'] },
  { mood: 'sleepy', q: ["I'm a little sleepy. Are you sleepy?", 'ちょっと ねむいな。きみも ねむい？'],
    a: [["No, I'm not.", 'ううん、ねむくない。'], ['Yes, I am.', 'うん、ねむい。']], r: [['Ha ha! We are almost there.', 'あはは！ もうすぐ つくよ。'], 'happy'] },
  { mood: 'smile', q: ['How are you today?', 'きょうは げんき？'],
    a: [["I'm great!", 'すごく げんき！'], ["I'm good, thanks.", 'げんきだよ、ありがとう。'], ["I'm hungry.", 'おなかが すいた。']], r: [['Nice! Me too.', 'いいね！ わたしも。'], 'happy'] },
  { mood: 'surprised', q: ['What color do you like?', 'なにいろが すき？'],
    a: [['I like blue.', 'あおが すき。'], ['I like red.', 'あかが すき。'], ['I like green.', 'みどりが すき。']], r: [['That is a nice color!', 'すてきな いろだね！'], 'love'] },
];
const BYE = (dest) => ({ mood: 'happy', q: [`We're landing at ${dest} soon. Have a nice day!`, `もうすぐ ${dest} に つくよ。いい 一日を！`],
  a: [['You too! Bye!', 'きみもね！ バイバイ！'], ['Thank you! See you!', 'ありがとう！ またね！']], r: [['Bye-bye! ✈', 'バイバイ！ ✈'], 'love'] });

export function createFlightChat({ isMuted = () => false } = {}) {
  const el = document.createElement('div');
  el.id = 'flight-chat'; el.hidden = true; el.setAttribute('translate', 'no');
  document.body.append(el);
  let run = null;   // いまの ひこう

  const say = (en) => { if (!isMuted()) { try { playVoice(en, { japanese: false }); } catch { /* 声が なくても 文は 出る */ } } };
  const face = (mood) => `faces/png@2x/${encodeURIComponent(run.id)}_${encodeURIComponent(mood)}.png`;

  function paint() {
    if (!run) return;
    const s = run.steps[run.i];
    const line = run.reply ? run.reply : s.q;
    const mood = run.reply ? run.replyMood : s.mood;
    el.innerHTML = `<div class="fc-window"><img class="fc-face" src="${face(mood)}" alt="" onerror="this.style.visibility='hidden'"><span class="fc-cloud c1"></span><span class="fc-cloud c2"></span></div>
      <div class="fc-talk"><p class="fc-name">💺 ${esc(run.name)} <small>となりの せき</small></p>
        <p class="fc-line"><b>${esc(line[0])}</b><span>${esc(line[1])}</span><button type="button" class="fc-say" aria-label="もう いちど">🔊</button></p>
        ${run.reply ? '' : `<div class="fc-answers">${run.choices.map((c, k) => `<button type="button" class="fc-ans" data-k="${k}"><b>${esc(c[0])}</b><span>${esc(c[1])}</span></button>`).join('')}</div>`}
      </div>`;
    el.querySelector('.fc-say').onclick = () => say(line[0]);
    for (const b of el.querySelectorAll('.fc-ans')) b.onclick = () => answer(Number(b.dataset.k));
  }
  function ask() {
    if (!run) return;
    const s = run.steps[run.i];
    run.reply = null; run.choices = shuffle(s.a);
    paint(); say(s.q[0]);
  }
  function answer(k) {
    if (!run || run.reply) return;
    const s = run.steps[run.i], c = run.choices[k];
    say(c[0]);
    const r = s.r;
    run.reply = r[0]; run.replyMood = r[1];
    setTimeout(() => { if (!run) return; paint(); say(run.reply[0]); }, 1100);
    clearTimeout(run.next);
    run.next = setTimeout(() => { if (!run) return; run.i += 1; if (run.i < run.steps.length) ask(); }, 3600);
  }

  addEventListener('uspeak:flight', (e) => {
    const d = e.detail || {};
    if (d.phase === 'start') {
      const id = pick(SEATMATES), dest = String(d.name || 'the island').replace(/\s*Island$/i, ' Island');
      run = { id, name: nameOf(id), i: 0, steps: [OPEN(nameOf(id), d.en || dest), ...shuffle(MIDDLE).slice(0, 2), BYE(d.en || dest)], reply: null, choices: [], next: 0 };
      el.hidden = false; el.classList.remove('bye');
      setTimeout(ask, 900);
    } else if (d.phase === 'end') {
      if (run) clearTimeout(run.next);
      run = null; stopVoice?.();
      el.hidden = true; el.innerHTML = '';
    }
  });
  return { get open() { return !!run; } };
}
