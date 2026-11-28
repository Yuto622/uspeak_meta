// メインの島の 配置の きりかえ（2026-11-28：持ち主の 図「メインの島 整理後の 配置（大通り スタート版）」）。
//
// ★ もどす ときは 下の 1 行を 'v1' に して デプロイする だけ（ページも サーバーも この ファイルを 読む）。
//   v1 … 2026-11-28 より 前の 配置（main_island.layout-v1.json・git の 415d70d／タグ main-layout-before-reorg-2026-11-28）。
//   v2 … 図の 配置（main_island.json）：レベルの かんばんと しゅくだいの いえを 北の 英単語ハウスの 列へ、すいぞくかんを みなと（南東）へ、
//        じぶんの しまへの ボートのりばを みなとへ、ぶきや・じてんしゃやを モールの 前（西の 通り）へ。そのほかは いまの まま。
//
// three も DOM も 使わない（サーバーと 検査が import する）。ここに あるのは 島の JSON に 書けない 数字（建物の 置き場所・土地）だけ。
export const MAIN_LAYOUT = 'v2';

export const LAYOUTS = {
  v1: {
    // 島の データ（spots・roads・deco）。ページは fetch、サーバーは readFileSync で 読む。
    file: 'main_island.layout-v1.json',
    // つき出す 土地（main-plaza.js の PLAZA.annex.also に 足す）。
    land: [],
    // すいぞくかんの 外がわ（main-west.js）：原点は 正面の 地面。rot は y の 回転（π＝北むき）、scale は 大きさ。
    aquarium: { x: -227, z: -46, y: 0.2, rot: 0, scale: 1 },
    aquariumDoor: { x: -227, z: -44.2 },
    // スタートで 向く 向き（player.rotation.y）と カメラの 向き（game.js の yaw）。null ＝ いままでの まま。
    arrival: null,
    // 立てふだ（島の 中の 座標・かざり・当たり判定なし）。
    signs: [],
  },
  v2: {
    file: 'main_island.json',
    // みなとの 南東（すいぞくかんの 土地）。船着き場（31, 37）と U-Speak島への 橋（x 31）より 東。
    land: [{ x0: 43.5, x1: 70, z0: 20, z1: 54, r: 8 }],
    // みなとの すいぞくかん：北（大通り）むき・0.85 倍。戸口は 正面の ひさしの 前（出ると venue.js が 戸口の 2.2 南＝ガラスの 前に 立たせる）。
    aquarium: { x: 56, z: 36, y: 0.2, rot: Math.PI, scale: 0.85 },
    aquariumDoor: { x: 56, z: 32.6 },
    // 着地点は 東（大通りの 先の ふんすい・時計台）を 向く。
    arrival: { ry: Math.PI / 2, yaw: -1.45 },
    signs: [
      { x: 13.5, z: 13.2, en: '→ Plaza · Fountain · Clock Tower', ja: '→ まっすぐ ひろば・ふんすい・とけいだい', y: 3.2, width: 8.6 },
      { x: -25, z: 18.6, en: '💬 English Town ⭐', ja: '💬 えいかいわの まち ⭐', y: 3.4, width: 6.8 },
      { x: -3, z: -15.6, en: '🛍 To the Mall ← (Downtown)', ja: '🛍 モールへ ←（ビルの まち）', y: 3.2, width: 7.4 },
      { x: -61, z: 12, en: '🚲 The Bike Shop moved to the Mall', ja: '🚲 じてんしゃやは モールへ うつったよ', y: 3.0, width: 8.2 },
      { x: -240.5, z: -35.5, en: '🐋 The Aquarium moved to the Harbour', ja: '🐋 すいぞくかんは みなとへ うつったよ', y: 3.0, width: 8.6 },
      { x: 48, z: 18.6, en: '⚓ Harbour · Aquarium · Boats', ja: '⚓ みなと・すいぞくかん・ボート', y: 3.2, width: 7.6 },
    ],
  },
};

export const LAYOUT = LAYOUTS[MAIN_LAYOUT] || LAYOUTS.v2;
// 島の データの ファイル名（client/dist の 中）。
export const MAIN_FILE = LAYOUT.file;
