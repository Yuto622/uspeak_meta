// さいきん 出した 問題の 記おく（1 人ずつ・クイズの 出どころ ぜんぶで 使う）。
//
// 「同じ問題がすぐまた出る：つりで確認しました」（2026-11）。どの あそびも 毎回 ランダムに 1 問 引いていた ので、
// 20 語の 池でも 2〜3 投げで 同じ ことばが もどって きた。ここが きめる こと：
//   - おなじ 問題（おなじ 出どころの おなじ ことば／問題）は さいきんの N 問の 中では 出さない。
//     N ＝ min(30, その とき 引ける 数の 60%)。8 語しか ない ゾーンでも うごく（N ＝ 4・それでも だめなら いちばん 前に 出た もの）。
//   - 出して いない もの → いちばん 前に 出した もの の 順に えらぶ（小さい ゾーンは ぜんぶ 1 回ずつ 出てから くりかえす）。
//   - まちがえた ことばは すぐ 出さない。ほかの 問題を WRONG_GAP（8）問 はさんでから、ほかより 先に もう いちど（間をあけた くりかえし）。
//
// 出どころ（stream）ごとに 数を 数える（つり島の いけ・英単語ハウスの EASY …）。キーは 問題の id を みじかい ハッシュに した もの。
// 部屋の priv.recent に もち、記録の `recent_json` に かるく 保存する（入りなおしても わすれない）。
// 1 つの stream に のこすのは KEEP こ、stream は MAX_STREAMS こ まで（さいきん つかった 順）。
export const MAX_WINDOW = 30;
export const WINDOW_SHARE = 0.6;
export const WRONG_GAP = 8;
export const KEEP = 48;
export const MAX_WRONG = 16;
export const MAX_STREAMS = 16;

export const windowFor = (size) => Math.max(0, Math.min(MAX_WINDOW, Math.floor(Number(size) * WINDOW_SHARE) || 0));

// FNV-1a 32bit → 36 進。ぶつかっても「おなじ 問題と みなす」だけ（こまらない）。
export function hashId(id) {
  let h = 0x811c9dc5;
  const s = String(id ?? '');
  for (let i = 0; i < s.length; i += 1) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(36);
}

export const blankRecent = () => ({ tick: 0, s: {} });

const STREAM_RE = /^[A-Za-z0-9:_-]{1,24}$/;
const KEY_RE = /^[0-9a-z]{1,8}$/;

function stream(mem, name) {
  if (!mem || typeof mem !== 'object') return null;
  if (!mem.s || typeof mem.s !== 'object') mem.s = {};
  const n = STREAM_RE.test(name) ? name : 'misc';
  if (!mem.s[n]) mem.s[n] = { n: 0, t: 0, h: {}, w: {} };
  return mem.s[n];
}

// えらぶ。list の 中から 1 つ（list が 空なら undefined）。
//   idOf(item)   … 問題の id（おなじ 問題なら おなじ 文字）
//   avoid        … この 回（1 セット）で もう つかった id の Set（えらべる ものが ほかに あれば さける）
//   rng          … 0〜1 の 乱数
// **これは えらぶ だけ。** 出したら noteAsked、こたえが きまったら noteResult。
export function pickRecent(mem, name, list, idOf, { avoid = null, rng = Math.random } = {}) {
  if (!Array.isArray(list) || !list.length) return undefined;
  const st = stream(mem, name);
  if (!st) return list[Math.floor(rng() * list.length)];
  const win = windowFor(list.length);
  const info = list.map((item) => {
    const id = String(idOf(item));
    const k = hashId(id);
    const last = st.h[k];
    return { item, id, age: last === undefined ? Infinity : st.n - last, wrong: st.w[k] };
  });
  const usable = avoid ? info.filter((x) => !avoid.has(x.id)) : info;
  const pool = usable.length ? usable : info;
  // 1) まちがえて、8 問 はさんだ もの（いちばん 前に まちがえた もの から）。
  const due = pool.filter((x) => x.wrong !== undefined && x.age >= WRONG_GAP).sort((a, b) => a.wrong - b.wrong);
  if (due.length) return due[0].item;
  // まちがえた ばかりの ものは まつ（ほかに 出せる ものが あれば）。
  const waiting = pool.filter((x) => x.wrong === undefined || x.age >= WRONG_GAP);
  const base = waiting.length ? waiting : pool;
  // 2) さいきんの N 問に 出て いない もの：出した ことの ない もの → 古い ほう半分から。
  const fresh = base.filter((x) => x.age >= win);
  if (fresh.length) {
    const unseen = fresh.filter((x) => x.age === Infinity);
    if (unseen.length) return unseen[Math.floor(rng() * unseen.length)].item;
    fresh.sort((a, b) => b.age - a.age);
    const head = fresh.slice(0, Math.max(1, Math.ceil(fresh.length / 2)));
    return head[Math.floor(rng() * head.length)].item;
  }
  // 3) 小さすぎる ときは いちばん 前に 出した もの。
  let best = base[0];
  for (const x of base) if (x.age > best.age) best = x;
  return best.item;
}

// 出した。
export function noteAsked(mem, name, id) {
  const st = stream(mem, name);
  if (!st) return;
  st.n += 1;
  mem.tick = (Number(mem.tick) || 0) + 1;
  st.t = mem.tick;
  st.h[hashId(id)] = st.n;
  const keys = Object.keys(st.h);
  if (keys.length > KEEP * 2) trimStream(st);
}

// こたえが きまった（1 回目で せいかい → right=true。1 回でも まちがえたら false）。
export function noteResult(mem, name, id, right) {
  const st = stream(mem, name);
  if (!st) return;
  const k = hashId(id);
  if (right) { delete st.w[k]; return; }
  st.w[k] = st.n;
  const keys = Object.keys(st.w);
  if (keys.length > MAX_WRONG) { keys.sort((a, b) => st.w[a] - st.w[b]); for (const x of keys.slice(0, keys.length - MAX_WRONG)) delete st.w[x]; }
}

// pickRecent ＋ noteAsked（いちばん よく 使う 形）。
export function takeRecent(mem, name, list, idOf, opts = {}) {
  const item = pickRecent(mem, name, list, idOf, opts);
  if (item !== undefined) noteAsked(mem, name, idOf(item));
  return item;
}

function trimStream(st) {
  const keys = Object.keys(st.h).sort((a, b) => st.h[b] - st.h[a]);
  for (const k of keys.slice(KEEP)) delete st.h[k];
}

// 保存の 形：{ s: { name: "n|t|k.age,k.age|k.age" } }（age ＝ n − 出した 番号。まちがいは n − まちがえた 番号）。
export function recentForSave(mem) {
  const out = {};
  const names = Object.keys(mem?.s || {}).sort((a, b) => (mem.s[b].t || 0) - (mem.s[a].t || 0)).slice(0, MAX_STREAMS);
  for (const name of names) {
    const st = mem.s[name];
    const h = Object.entries(st.h).sort((a, b) => b[1] - a[1]).slice(0, KEEP).map(([k, v]) => `${k}.${st.n - v}`).join(',');
    const w = Object.entries(st.w).slice(-MAX_WRONG).map(([k, v]) => `${k}.${st.n - v}`).join(',');
    out[name] = `${st.n}|${st.t || 0}|${h}|${w}`;
  }
  return { s: out };
}

export function sanitizeRecent(raw) {
  const mem = blankRecent();
  let data = raw;
  if (typeof data === 'string') { try { data = data ? JSON.parse(data) : null; } catch { data = null; } }
  if (!data || typeof data !== 'object' || !data.s || typeof data.s !== 'object') return mem;
  let tick = 0;
  for (const [name, line] of Object.entries(data.s).slice(0, MAX_STREAMS)) {
    if (!STREAM_RE.test(name) || typeof line !== 'string' || line.length > 2000) continue;
    const [nRaw, tRaw, hRaw = '', wRaw = ''] = line.split('|');
    const n = Math.max(0, Math.min(1e9, Math.floor(Number(nRaw)) || 0));
    const t = Math.max(0, Math.floor(Number(tRaw)) || 0);
    const st = { n, t, h: {}, w: {} };
    const read = (text, into, max) => {
      for (const part of text.split(',').slice(0, max)) {
        const [k, a] = part.split('.');
        const age = Math.floor(Number(a));
        if (KEY_RE.test(k || '') && Number.isFinite(age) && age >= 0 && age <= n) into[k] = n - age;
      }
    };
    read(hRaw, st.h, KEEP);
    read(wRaw, st.w, MAX_WRONG);
    mem.s[name] = st;
    tick = Math.max(tick, t);
  }
  mem.tick = tick;
  return mem;
}
