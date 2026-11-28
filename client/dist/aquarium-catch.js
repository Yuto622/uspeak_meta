// すいぞくかんの さかな（2026-11）：**その 子が これまでに つった さかな**は 写真の 色で、まだの しゅるいは くらい かげ＋？で およぐ
// （「水族館の 魚は 自分が 釣った ものしか 泳いでない」→「まだ つって ないのは、フォルムは 見えるが はてなで 見えない ように」）。
//
// つった 記録は 2 つ ある：
//   ① U-Speak島の つり（fish-1〜fish-100）：さいふの `dex`（オンラインは 部屋が 送る `wallet.dex`・なければ この ページの `discovered`）。
//   ② つり島・メインの島の つり場（fishworld.json の 70 しゅるい・英語の 名前）：部屋の `fw.dex`（`fw:peek` → `fw:dex`、`fw:state` の `have`）。
// どちらも 写真（assets/fish/<photo>.jpg）を もつので、**写真ごとに 1 しゅるい**に まとめる（同じ 写真の オオメダカ と メダカは 1 つ）。
// 「もの」（ながぐつ・あきカン・たからばこ…＝fish-species.js の `item: true`・つり島の treasure / trash）は およがない。
// うみ（sea）は まるい まどの 大水そう、いけ・かわ（pond / river）は 西の かべの 水そう（fresh）。写真の しゅるいの zone が 先、なければ つった 場所。
import { FISH } from './fishing-data.js';
import { SPECIES_BY_ID } from './fish-species.js';

let fwTable = null;
// つり島の さかなの 表（fishworld.json）。1 回だけ 読む（読めなければ ① だけ）。
function fishworldTable() {
  if (!fwTable) {
    fwTable = fetch('fishworld.json').then((r) => (r.ok ? r.json() : null)).then((d) => {
      const m = new Map();
      for (const f of d?.fish || []) if (f?.en && f?.photo) m.set(String(f.en).toLowerCase(), f);
      return m;
    }).catch(() => { fwTable = null; return new Map(); });
  }
  return fwTable;
}

const freshZone = (z) => z === 'pond' || z === 'river';

/**
 * すいぞくかんで およぐ しゅるい ぜんぶ（写真ごと）と、つったか どうか。
 * 2026-11「まだ つって ないのは、フォルムは 見えるが はてなで 見えない ように」：まだの しゅるいも かげ（＋？）で およぐ。
 *   walletDex：fish-1〜fish-100 の id、fwDex：つり島の 英語の 名前、fwFish：英語の 名前（小文字）→ fishworld.json の 1 行。
 * かえす：[{ photo, fresh, en, caught }]（写真の 名前の じゅん）。
 */
export function catchList({ walletDex = [], fwDex = [], fwFish = null } = {}) {
  const out = new Map();
  const add = (photo, zone, en, caught) => {
    if (!photo) return;
    const had = out.get(photo);
    if (had) { had.caught = had.caught || caught; return; }
    const sp = SPECIES_BY_ID[photo];
    if (sp?.item) return;                                     // もの は およがない
    const z = sp && sp.zone !== 'any' ? sp.zone : zone;
    out.set(photo, { photo, fresh: freshZone(z), en: en || sp?.en || photo, caught });
  };
  const mine = new Set(walletDex || []), mineFw = new Set((fwDex || []).map((en) => String(en).toLowerCase()));
  for (const f of FISH) if (f?.photo) add(f.photo, f.zone, f.en, mine.has(f.id));
  for (const [key, f] of fwFish || []) {
    if (f.kind !== 'creature') continue;                      // treasure / trash は およがない
    add(f.photo, f.zone === 1 ? 'pond' : f.zone === 2 ? 'river' : 'sea', f.en, mineFw.has(key));
  }
  return [...out.values()].sort((a, b) => (a.photo < b.photo ? -1 : 1));
}

// ページの 記録から 一覧を つくる（Promise：つり島の 表を 読む ため）。
export async function aquariumCatches({ walletDex = [], fwDex = [] } = {}) {
  return catchList({ walletDex, fwDex, fwFish: await fishworldTable() });
}
