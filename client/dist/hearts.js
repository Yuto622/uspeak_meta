// なかよしの ❤ の 見せかた（会話の 画面 npc-talk.js と、あげる パネル・カード food-give.js が 同じ ものを 使う）。
//
// 2026-11：「食べ物 あげても ハート ふえない」。点は 1 こ 1 点・3 点で ❤ 1 こ（server/src/game/food.js）なので、
// ❤ の 数だけ 出して いると 1 こ・2 こ あげても 何も かわらない ように 見えた。**❤ の 1/3 ずつ ぬる**（つぎの ❤ が
// 左から うまる）＋ 小さな「1/3」＋ あげた ときの「+1/3 ❤」で、1 こ ごとに かならず うごく。
// rules：部屋の friendRules（{ max, per }）。なければ 10 と 3。

export function heartParts(points = 0, rules = null) {
  const max = Math.max(1, Number(rules?.max) || 10);
  const per = Math.max(1, Number(rules?.per) || 3);
  const p = Math.max(0, Math.min(max * per, Math.floor(Number(points) || 0)));
  const hearts = Math.min(max, Math.floor(p / per));
  const inPart = hearts >= max ? 0 : p % per;
  return { max, per, points: p, hearts, inPart, part: inPart / per, full: hearts >= max };
}

// `<b>❤❤</b><em>（ぬりかけの ❤）</em><i>♡♡…</i>`。aria-label は「❤ の 数 / max」（npc-portrait.css が 先頭の 数を 見る）。
export function heartRowHtml(points, rules, cls = 'ntk-h') {
  const h = heartParts(points, rules);
  const empty = h.max - h.hearts - (h.inPart ? 1 : 0);
  const partial = h.inPart ? `<em class="hr-part" style="--hp:${Math.round(h.part * 100)}%" aria-hidden="true">♡</em>` : '';
  const frac = h.inPart ? `<small class="hr-frac" aria-hidden="true">${h.inPart}/${h.per}</small>` : '';
  return `<span class="${cls}" aria-label="${h.hearts} / ${h.max}" data-points="${h.points}"><b>${'❤'.repeat(h.hearts)}</b>${partial}<i>${'♡'.repeat(Math.max(0, empty))}</i>${frac}</span>`;
}

// あげた 点 → 「+1/3 ❤」「+1 ❤」「+1 2/3 ❤」「−1/3 ❤」「±0」。
export function heartDelta(gained = 0, rules = null) {
  const per = Math.max(1, Number(rules?.per) || 3);
  const g = Math.trunc(Number(gained) || 0);
  if (!g) return '±0';
  const sign = g > 0 ? '+' : '−';
  const a = Math.abs(g); const whole = Math.floor(a / per); const rest = a % per;
  const txt = whole && rest ? `${whole} ${rest}/${per}` : whole ? `${whole}` : `${rest}/${per}`;
  return `${sign}${txt} ❤`;
}
