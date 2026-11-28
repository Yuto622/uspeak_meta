// 検査の 手つだい：お店で 英語で たのんで 買う（shop-order.js）。
// order:start → order:ask を まって、正しい 文を「言った」ことに して order:answer を 送る。
// 返すのは order:ask（問題）と order:done（お店の 人の へんじ）。買いものの へんじ（food:bought など）は よぶ 側で まつ。
const NUM = ['', 'one', 'two', 'three'];

const once = (room, type, ms = 3000) => new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error(`no ${type}`)), ms);
  const off = room.onMessage(type, (m) => { clearTimeout(timer); off(); resolve(m); });
});

// 言う 文（item の 英語の 名前から）。たべものは「two apple please」でも 通る（単数・複数は 見ない）。
export const sayFor = (ask) => (ask.shop === 'food' ? `${NUM[ask.qty]} ${ask.name.en} please` : `the ${ask.name.en} please`);

export async function askOrder(room, { shop, id, qty = 1, stall } = {}) {
  const got = Promise.race([once(room, 'order:ask'), once(room, 'order:error').then((e) => { throw Object.assign(new Error(`order:error ${e.reason}`), { reason: e.reason }); })]);
  room.send('order:start', { shop, id, qty, ...(stall ? { stall } : {}) });
  return got;
}

export async function buyInEnglish(room, opts) {
  const ask = await askOrder(room, opts);
  const done = once(room, 'order:done');
  room.send('order:answer', { token: ask.token, heard: sayFor(ask) });
  return { ask, done: await done };
}
