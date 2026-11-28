// ほんものの ような 星空（2026-11：「これを 超リアルの 星空に」）。
//
// ・前は 空の シェーダーの 四角い 点（まばら）と、内装の PointsMaterial（四角）だった。
// ・ここは **Points 1 つ ＋ 天の川の 球 1 つ＝描画 2 回**。光も 後処理も 足さない。
//   - 星：等級の 分布は ほんものと 同じ（暗い 星が たくさん・明るい 星は 少し＝ 1 等級 明るく なると 数が 約 1/3）。
//     色は 星の 温度（青白 → 白 → 黄 → オレンジ）。まるく やわらかい 点（gl_PointCoord）。大きさは 画面の ピクセル。
//     またたきは 頂点シェーダーの sin 2 つ（地平線に 近いほど 強い）。1.6px より 小さい 星は 大きさを とめて うすく する。
//   - 明るい 星と 星座（32：オリオン・しし・こと・ペガスス…・季節ごと）は **ほんものの 位置**（赤経・赤緯・J2000）。
//   - 天の川：銀河の 座標で 星を こく まく ＋ canvas の 絵（もや・暗い 帯）。canvas が ない（Node の テスト）ときは 星だけ。
// ・座標：天の 北極が +Y。`tilt`（緯度）と `spin`（恒星時）で 空を まわす（`setSky`）。北は -Z。
// ・使う ところ：atmosphere.js（外の 夜空）・cosmic-kit.js の addStars（内装）・planetarium.js（ドーム）。
import * as THREE from './three.module.js';

const DEG = Math.PI / 180;
// 赤経（時）・赤緯（度）→ むき（北極＝+Y。中から 見て 赤経は 左＝東へ ふえる）。
export function starVector(raHours, decDeg, out = new THREE.Vector3()) {
  const a = raHours * 15 * DEG, d = decDeg * DEG;
  return out.set(Math.cos(d) * Math.cos(a), Math.sin(d), -Math.cos(d) * Math.sin(a));
}

// 星座（学ぶ 中身＝英語と 日本語を いつも 両方 見せる。lang.json には 入れない）。2026-11 に 5 → 32 に ふやした（「星座の種類さらに増やす」）。
// 日本から 夜に 見える よく 知られた 星座を 季節（夜 8 時ごろ 見やすい ころ）で わけた：season＝spring / summer / autumn / winter。
// stars＝[赤経 h, 赤緯 °, 等級, 色（0＝青白 … 1＝オレンジ）, 点を 出すか（false＝となりの 星座と 同じ 星＝線だけ・点は あちらで 1 つ）]。
// 位置は J2000（明るい 星の カタログの 値・小数 2〜4 けた）。lines＝stars の 番号の 組。nick＝英語の 意味（子ども むけ・画面だけ）。
export const CONSTELLATIONS = [
  // ── ふゆ ──
  { id: 'orion', season: 'winter', en: 'Orion', nick: 'the Hunter', ja: 'オリオン ざ',
    stars: [[5.919, 7.41, 0.5, 0.95], [5.242, -8.2, 0.13, 0.05], [5.419, 6.35, 1.64, 0.1], [5.796, -9.67, 2.06, 0.1], [5.679, -1.94, 1.77, 0.08], [5.604, -1.2, 1.69, 0.08], [5.533, -0.3, 2.23, 0.08], [5.585, 9.93, 3.4, 0.1]],
    lines: [[0, 2], [0, 4], [2, 6], [4, 5], [5, 6], [4, 3], [6, 1], [3, 1], [7, 0], [7, 2]] },
  { id: 'taurus', season: 'winter', en: 'Taurus', nick: 'the Bull', ja: 'おうし ざ',
    // アルデバラン・エルナト・ヒアデス（V の 字）と すばる（プレアデス：6 つ・線は つながない）
    stars: [[4.5987, 16.509, 0.86, 0.95], [5.4382, 28.6075, 1.65, 0.08], [5.6274, 21.1425, 3.0, 0.08], [4.4776, 15.8709, 3.4, 0.2], [4.3297, 15.6276, 3.65, 0.8], [4.382, 17.5425, 3.76, 0.8], [4.4769, 19.1804, 3.53, 0.8], [4.011, 12.4903, 3.4, 0.08],
      [3.7914, 24.1051, 2.87, 0.08], [3.8193, 24.0534, 3.62, 0.08], [3.7479, 24.1133, 3.7, 0.08], [3.7636, 24.3678, 3.87, 0.08], [3.7721, 23.9484, 4.18, 0.08], [3.7535, 24.4672, 4.3, 0.08]],
    lines: [[4, 5], [5, 6], [6, 1], [4, 3], [3, 0], [0, 2], [4, 7]] },
  { id: 'gemini', season: 'winter', en: 'Gemini', nick: 'the Twins', ja: 'ふたご ざ',
    stars: [[7.5767, 31.8883, 1.58, 0.2], [7.7553, 28.0262, 1.14, 0.8], [6.6285, 16.3993, 1.93, 0.18], [6.3827, 22.5136, 2.87, 1.0], [6.2479, 22.5068, 3.3, 1.0], [6.7322, 25.1311, 2.98, 0.75], [7.3354, 21.9823, 3.53, 0.35],
      [7.0685, 20.5703, 3.9, 0.6], [7.1857, 30.2452, 4.4, 0.8], [6.7548, 12.8956, 3.35, 0.35], [7.7408, 24.398, 3.57, 0.7], [7.4287, 27.798, 3.79, 0.8], [7.301, 16.5404, 3.58, 0.22]],
    lines: [[0, 8], [8, 5], [5, 3], [3, 4], [8, 11], [11, 1], [1, 6], [6, 7], [7, 2], [6, 12], [12, 9], [1, 10]] },
  { id: 'canis_major', season: 'winter', en: 'Canis Major', nick: 'the Big Dog', ja: 'おおいぬ ざ',
    // シリウス（いちばん 明るい 星）
    stars: [[6.7525, -16.7161, -1.46, 0.2], [6.3783, -17.9559, 1.98, 0.05], [7.1399, -26.3932, 1.83, 0.45], [6.9771, -28.9721, 1.5, 0.05], [7.4016, -29.3031, 2.45, 0.06], [6.3386, -30.0634, 3.02, 0.05], [7.0627, -15.6333, 4.1, 0.08], [6.9033, -12.0386, 4.07, 0.9]],
    lines: [[0, 1], [0, 6], [6, 7], [0, 2], [2, 3], [3, 5], [2, 4]] },
  { id: 'canis_minor', season: 'winter', en: 'Canis Minor', nick: 'the Little Dog', ja: 'こいぬ ざ',
    stars: [[7.655, 5.225, 0.34, 0.4], [7.4525, 8.2893, 2.9, 0.08]],
    lines: [[0, 1]] },
  { id: 'auriga', season: 'winter', en: 'Auriga', nick: 'the Charioteer', ja: 'ぎょしゃ ざ',
    // 5 かくけいの 1 つは おうし ざの エルナト（線だけ）
    stars: [[5.2782, 45.998, 0.08, 0.6], [5.9921, 44.9474, 1.9, 0.2], [5.9954, 37.2126, 2.62, 0.18], [5.4382, 28.6075, 1.65, 0.08, false], [4.9499, 33.1661, 2.69, 0.85], [5.0328, 43.8233, 2.99, 0.35], [5.1086, 41.2345, 3.17, 0.08], [5.0415, 41.0758, 3.75, 0.85]],
    lines: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 0], [0, 5], [5, 7], [7, 6], [6, 0]] },
  // ── はる ──
  { id: 'big_dipper', season: 'spring', en: 'Big Dipper', nick: 'the Great Bear', ja: 'ほくと しちせい',
    stars: [[11.062, 61.75, 1.79, 0.7], [11.031, 56.38, 2.37, 0.3], [11.897, 53.69, 2.44, 0.3], [12.257, 57.03, 3.31, 0.32], [12.9, 55.96, 1.77, 0.3], [13.399, 54.93, 2.27, 0.3], [13.792, 49.31, 1.86, 0.12]],
    lines: [[0, 1], [1, 2], [2, 3], [3, 0], [3, 4], [4, 5], [5, 6]] },
  { id: 'ursa_minor', season: 'spring', en: 'Ursa Minor', nick: 'the Little Bear', ja: 'こぐま ざ',
    // ほっきょくせい（ポラリス）
    stars: [[2.5303, 89.2641, 1.98, 0.45], [17.5369, 86.5865, 4.36, 0.2], [16.766, 82.0373, 4.21, 0.6], [15.7343, 77.7945, 4.29, 0.2], [14.8451, 74.1555, 2.08, 0.9], [15.3455, 71.834, 3.05, 0.2], [16.2918, 75.7553, 4.95, 0.35]],
    lines: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 3]] },
  { id: 'leo', season: 'spring', en: 'Leo', nick: 'the Lion', ja: 'しし ざ',
    // レグルス・デネボラ・「はてな」の かたちの たてがみ
    stars: [[10.1395, 11.9672, 1.35, 0.08], [11.8177, 14.5721, 2.13, 0.22], [10.3329, 19.8415, 2.08, 0.8], [11.2351, 20.5237, 2.56, 0.22], [11.2373, 15.4296, 3.33, 0.2], [10.1222, 16.7627, 3.48, 0.2], [10.2782, 23.4173, 3.43, 0.35], [9.8794, 26.007, 3.88, 0.8], [9.7642, 23.7743, 2.98, 0.55]],
    lines: [[0, 5], [5, 2], [2, 6], [6, 7], [7, 8], [2, 3], [3, 1], [1, 4], [4, 0], [3, 4]] },
  { id: 'cancer', season: 'spring', en: 'Cancer', nick: 'the Crab', ja: 'かに ざ',
    stars: [[8.2753, 9.1856, 3.5, 0.9], [8.7448, 18.1543, 3.94, 0.8], [8.7212, 21.4685, 4.66, 0.2], [8.7781, 28.76, 4.02, 0.7], [8.9748, 11.8577, 4.25, 0.22]],
    lines: [[0, 1], [1, 2], [2, 3], [1, 4]] },
  { id: 'virgo', season: 'spring', en: 'Virgo', nick: 'the Maiden', ja: 'おとめ ざ',
    // スピカ
    stars: [[13.4199, -11.1613, 0.97, 0.05], [12.6943, -1.4494, 2.74, 0.35], [13.0363, 10.9591, 2.83, 0.75], [12.9267, 3.3975, 3.38, 1.0], [13.5783, -0.5958, 3.37, 0.2], [11.8448, 1.7647, 3.61, 0.45], [12.3317, -0.6668, 3.89, 0.2], [13.1658, -5.539, 4.38, 0.2]],
    lines: [[5, 6], [6, 1], [1, 3], [3, 2], [1, 7], [7, 0], [3, 4], [4, 0]] },
  { id: 'bootes', season: 'spring', en: 'Boötes', nick: 'the Herdsman', ja: 'うしかい ざ',
    // アークトゥルス（たこの かたち）
    stars: [[14.261, 19.1824, -0.05, 0.85], [14.7498, 27.0742, 2.37, 0.75], [15.0324, 40.3906, 3.5, 0.65], [14.5346, 38.3083, 3.03, 0.25], [15.2584, 33.3148, 3.47, 0.7], [14.5302, 30.3714, 3.58, 0.85], [13.9114, 18.3977, 2.68, 0.5], [14.6853, 13.7283, 3.78, 0.2]],
    lines: [[0, 1], [1, 4], [4, 2], [2, 3], [3, 5], [5, 0], [0, 6], [0, 7]] },
  { id: 'corvus', season: 'spring', en: 'Corvus', nick: 'the Crow', ja: 'からす ざ',
    stars: [[12.2634, -17.5419, 2.59, 0.08], [12.5731, -23.3968, 2.65, 0.6], [12.4977, -16.5154, 2.95, 0.1], [12.1688, -22.6198, 3.0, 0.85], [12.1399, -24.7289, 4.0, 0.35]],
    lines: [[0, 2], [2, 1], [1, 3], [3, 0], [3, 4]] },
  // ── なつ ──
  { id: 'lyra', season: 'summer', en: 'Lyra', nick: 'the Harp', ja: 'こと ざ',
    // ベガ（おりひめ）
    stars: [[18.6156, 38.7837, 0.03, 0.18], [18.7392, 39.67, 4.67, 0.2], [18.7462, 37.6051, 4.34, 0.2], [18.8347, 33.3627, 3.52, 0.08], [18.9824, 32.6896, 3.25, 0.1], [18.9084, 36.8986, 4.3, 1.0]],
    lines: [[0, 1], [0, 2], [1, 2], [2, 3], [3, 4], [4, 5], [5, 2]] },
  { id: 'aquila', season: 'summer', en: 'Aquila', nick: 'the Eagle', ja: 'わし ざ',
    // アルタイル（ひこぼし）
    stars: [[19.8464, 8.8683, 0.76, 0.25], [19.771, 10.6133, 2.72, 0.85], [19.9219, 6.4068, 3.71, 0.65], [19.0902, 13.8635, 2.99, 0.18], [19.4249, 3.1148, 3.36, 0.35], [19.1041, -4.8826, 3.43, 0.18], [20.1884, -0.8215, 3.26, 0.1], [19.8745, 1.0057, 3.9, 0.45]],
    lines: [[3, 1], [1, 0], [0, 2], [0, 4], [4, 5], [4, 7], [7, 6]] },
  { id: 'cygnus', season: 'summer', en: 'Cygnus', nick: 'the Swan', ja: 'はくちょう ざ',
    stars: [[20.69, 45.28, 1.25, 0.3], [20.37, 40.26, 2.2, 0.55], [20.77, 33.97, 2.46, 0.75], [19.75, 45.13, 2.87, 0.25], [19.512, 27.96, 3.08, 0.8], [19.938, 35.08, 3.89, 0.75], [21.216, 30.23, 3.2, 0.7], [19.495, 51.73, 3.79, 0.3], [19.285, 53.37, 3.77, 0.7]],
    lines: [[0, 1], [1, 5], [5, 4], [3, 1], [1, 2], [2, 6], [3, 7], [7, 8]] },
  { id: 'scorpius', season: 'summer', en: 'Scorpius', nick: 'the Scorpion', ja: 'さそり ざ',
    stars: [[16.49, -26.43, 0.96, 1], [16.091, -19.81, 2.62, 0.1], [16.006, -22.62, 2.32, 0.1], [15.981, -26.11, 2.89, 0.1], [16.353, -25.59, 2.89, 0.1], [16.598, -28.22, 2.82, 0.1],
      [16.836, -34.29, 2.29, 0.75], [16.864, -38.05, 3.04, 0.1], [16.91, -42.36, 3.62, 0.8], [17.203, -43.24, 3.33, 0.5], [17.622, -43.0, 1.87, 0.5], [17.793, -40.13, 3.03, 0.5], [17.708, -39.03, 2.41, 0.1], [17.56, -37.1, 1.63, 0.1], [17.513, -37.3, 2.69, 0.1]],
    lines: [[1, 2], [2, 3], [2, 4], [4, 0], [0, 5], [5, 6], [6, 7], [7, 8], [8, 9], [9, 10], [10, 11], [11, 12], [12, 13], [13, 14]] },
  { id: 'sagittarius', season: 'summer', en: 'Sagittarius', nick: 'the Archer', ja: 'いて ざ',
    // ティーポットの かたち（南斗六星も この 中）
    stars: [[18.4029, -34.3846, 1.85, 0.1], [18.9211, -26.2967, 2.05, 0.05], [19.0435, -29.8801, 2.6, 0.2], [18.3499, -29.8281, 2.7, 0.85], [18.4662, -25.4217, 2.81, 0.8], [18.0968, -30.4241, 2.99, 0.8], [18.7609, -26.9908, 3.17, 0.08], [19.1157, -27.6704, 3.32, 0.85], [18.2938, -36.7617, 3.11, 1.0]],
    lines: [[5, 3], [5, 0], [3, 0], [0, 2], [2, 6], [6, 3], [3, 4], [4, 6], [6, 1], [1, 7], [7, 2], [0, 8]] },
  { id: 'hercules', season: 'summer', en: 'Hercules', nick: 'the Hero', ja: 'ヘルクレス ざ',
    stars: [[16.6881, 31.6027, 2.81, 0.5], [16.7149, 38.9223, 3.48, 0.7], [17.2508, 36.8092, 3.16, 0.9], [17.0047, 30.9264, 3.92, 0.2], [16.5037, 21.4896, 2.78, 0.65], [17.2441, 14.3903, 3.1, 1.0], [17.2505, 24.8392, 3.14, 0.2],
      [17.7746, 27.7207, 3.42, 0.55], [17.9375, 37.2505, 3.86, 0.85], [17.6575, 46.0063, 3.8, 0.08], [16.5684, 42.437, 4.2, 0.1], [16.3297, 46.3134, 3.89, 0.08]],
    lines: [[0, 1], [1, 2], [2, 3], [3, 0], [0, 4], [3, 6], [6, 5], [6, 7], [2, 8], [8, 9], [1, 10], [10, 11]] },
  { id: 'corona_borealis', season: 'summer', en: 'Corona Borealis', nick: 'the Northern Crown', ja: 'かんむり ざ',
    stars: [[15.5781, 26.7147, 2.23, 0.18], [15.4638, 29.1057, 3.68, 0.35], [15.5488, 31.3592, 4.14, 0.08], [15.7124, 26.2956, 3.84, 0.18], [15.8267, 26.0684, 4.59, 0.6], [15.9598, 26.8779, 4.15, 0.85], [16.0237, 29.851, 4.98, 0.2]],
    lines: [[2, 1], [1, 0], [0, 3], [3, 4], [4, 5], [5, 6]] },
  { id: 'libra', season: 'summer', en: 'Libra', nick: 'the Scales', ja: 'てんびん ざ',
    stars: [[14.848, -16.0418, 2.75, 0.22], [15.2834, -9.383, 2.61, 0.1], [15.0679, -25.282, 3.29, 1.0], [15.5921, -14.7895, 3.91, 0.8], [15.6168, -28.135, 3.58, 0.85], [15.6448, -29.7778, 3.66, 0.05]],
    lines: [[0, 1], [1, 3], [3, 0], [0, 2], [3, 4], [4, 5]] },
  { id: 'draco', season: 'summer', en: 'Draco', nick: 'the Dragon', ja: 'りゅう ざ',
    stars: [[17.9434, 51.4889, 2.24, 0.95], [17.5072, 52.3014, 2.79, 0.55], [17.5367, 55.1842, 4.87, 0.2], [17.8921, 56.8727, 3.75, 0.8], [19.2093, 67.6615, 3.07, 0.7], [19.8028, 70.2679, 3.83, 0.6], [18.3509, 72.7328, 3.55, 0.4],
      [17.1464, 65.7147, 3.17, 0.08], [16.3999, 61.5142, 2.73, 0.7], [16.0315, 58.5653, 4.0, 0.4], [15.4155, 58.9661, 3.29, 0.85], [14.0731, 64.3758, 3.65, 0.18], [12.558, 69.7882, 3.87, 0.08], [11.5235, 69.3311, 3.84, 1.0]],
    lines: [[0, 1], [1, 2], [2, 3], [3, 0], [3, 4], [4, 5], [5, 6], [6, 7], [7, 8], [8, 9], [9, 10], [10, 11], [11, 12], [12, 13]] },
  { id: 'delphinus', season: 'summer', en: 'Delphinus', nick: 'the Dolphin', ja: 'いるか ざ',
    stars: [[20.5535, 11.3033, 4.03, 0.08], [20.6258, 14.5951, 3.63, 0.35], [20.6606, 15.9121, 3.77, 0.1], [20.7774, 16.1241, 4.27, 0.8], [20.7243, 15.0746, 4.43, 0.25]],
    lines: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 1]] },
  // ── あき ──
  { id: 'pegasus', season: 'autumn', en: 'Pegasus', nick: 'the Winged Horse', ja: 'ペガスス ざ',
    // ペガススの 大四辺形（1 つの かどは アンドロメダ ざの アルフェラッツ＝線だけ）
    stars: [[23.0793, 15.2053, 2.49, 0.18], [23.0629, 28.0828, 2.42, 1.0], [0.2206, 15.1836, 2.83, 0.05], [0.1398, 29.0904, 2.06, 0.1, false], [21.7364, 9.875, 2.38, 0.85], [22.691, 10.8314, 3.4, 0.08], [22.17, 6.1979, 3.53, 0.2],
      [22.7167, 30.2212, 2.94, 0.55], [22.8335, 24.6016, 3.48, 0.8], [22.7755, 23.5657, 3.95, 0.75]],
    lines: [[0, 1], [1, 3], [3, 2], [2, 0], [0, 5], [5, 6], [6, 4], [1, 7], [1, 8], [8, 9]] },
  { id: 'andromeda', season: 'autumn', en: 'Andromeda', nick: 'the Princess', ja: 'アンドロメダ ざ',
    stars: [[0.1398, 29.0904, 2.06, 0.1], [0.6555, 30.8612, 3.27, 0.85], [1.1622, 35.6206, 2.05, 1.0], [2.065, 42.3297, 2.1, 0.85], [0.9458, 38.4993, 3.86, 0.22], [0.8302, 41.0789, 4.53, 0.08], [0.6146, 33.7193, 4.36, 0.08], [0.6427, 29.3118, 4.37, 0.6]],
    lines: [[0, 1], [1, 2], [2, 3], [2, 4], [4, 5], [1, 6], [1, 7]] },
  { id: 'cassiopeia', season: 'autumn', en: 'Cassiopeia', nick: 'the Queen', ja: 'カシオペヤ ざ',
    stars: [[0.153, 59.15, 2.27, 0.45], [0.675, 56.54, 2.23, 0.75], [0.945, 60.72, 2.47, 0.1], [1.43, 60.24, 2.68, 0.35], [1.907, 63.67, 3.38, 0.12]],
    lines: [[0, 1], [1, 2], [2, 3], [3, 4]] },
  { id: 'perseus', season: 'autumn', en: 'Perseus', nick: 'the Hero', ja: 'ペルセウス ざ',
    stars: [[3.4054, 49.8612, 1.79, 0.4], [3.1361, 40.9556, 2.1, 0.08], [3.0799, 53.5064, 2.93, 0.7], [3.7154, 47.7876, 3.01, 0.08], [3.9642, 40.0102, 2.89, 0.05], [3.9022, 31.8836, 2.85, 0.05], [2.8449, 55.8955, 3.76, 0.9], [3.1582, 44.8574, 3.8, 0.8], [3.7385, 32.2882, 3.83, 0.05], [3.7536, 42.5785, 3.77, 0.4]],
    lines: [[6, 2], [2, 0], [0, 3], [3, 9], [9, 4], [4, 8], [8, 5], [0, 7], [7, 1]] },
  { id: 'cepheus', season: 'autumn', en: 'Cepheus', nick: 'the King', ja: 'ケフェウス ざ',
    stars: [[21.3096, 62.5856, 2.45, 0.25], [21.4777, 70.5607, 3.23, 0.05], [23.6558, 77.6323, 3.21, 0.85], [22.8281, 66.2004, 3.52, 0.8], [22.1809, 58.2013, 3.35, 0.85], [22.4862, 58.4152, 4.07, 0.45]],
    lines: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 0], [1, 3], [4, 5]] },
  { id: 'aries', season: 'autumn', en: 'Aries', nick: 'the Ram', ja: 'おひつじ ざ',
    stars: [[2.1196, 23.4624, 2.0, 0.85], [1.9107, 20.808, 2.64, 0.22], [1.8922, 19.2939, 3.88, 0.2], [2.833, 27.2605, 3.63, 0.08]],
    lines: [[3, 0], [0, 1], [1, 2]] },
  { id: 'pisces', season: 'autumn', en: 'Pisces', nick: 'the Fish', ja: 'うお ざ',
    stars: [[2.0341, 2.7638, 3.82, 0.22], [1.5248, 15.3458, 3.62, 0.7], [23.2861, 3.282, 3.69, 0.75], [23.9885, 6.8633, 4.03, 0.4], [23.6658, 5.6263, 4.13, 0.4], [23.4662, 6.3789, 4.27, 0.8], [23.4489, 1.2556, 4.94, 0.2],
      [23.7004, 1.78, 4.49, 0.25], [0.8113, 7.5851, 4.43, 0.9], [1.0491, 7.8901, 4.27, 0.8], [1.7565, 9.1577, 4.26, 0.8], [1.1944, 30.0896, 4.51, 0.8], [1.3245, 27.2641, 4.74, 0.2], [1.2291, 24.5837, 4.65, 0.8]],
    lines: [[2, 5], [5, 4], [4, 7], [7, 6], [6, 2], [4, 3], [3, 8], [8, 9], [9, 0], [0, 10], [10, 1], [1, 13], [13, 11], [11, 12], [12, 13]] },
  { id: 'aquarius', season: 'autumn', en: 'Aquarius', nick: 'the Water Bearer', ja: 'みずがめ ざ',
    stars: [[21.526, -5.5712, 2.87, 0.55], [22.0964, -0.3198, 2.94, 0.6], [22.9108, -15.8208, 3.27, 0.2], [22.3609, -1.3874, 3.84, 0.1], [22.4805, -0.02, 3.65, 0.35], [22.5893, -0.1175, 4.02, 0.1], [22.4211, 1.3774, 4.66, 0.05],
      [22.8769, -7.5796, 3.74, 1.0], [20.7946, -9.4958, 3.77, 0.2], [22.2806, -7.7833, 4.16, 0.7], [22.8265, -13.5925, 4.0, 1.0], [23.1574, -21.1724, 3.66, 0.85]],
    lines: [[8, 0], [0, 1], [1, 3], [3, 4], [4, 5], [4, 6], [1, 9], [9, 7], [7, 10], [10, 2], [2, 11]] },
  { id: 'capricornus', season: 'autumn', en: 'Capricornus', nick: 'the Sea Goat', ja: 'やぎ ざ',
    stars: [[21.784, -16.1273, 2.87, 0.22], [20.3502, -14.7814, 3.05, 0.75], [20.3001, -12.5449, 3.57, 0.8], [21.6681, -16.6623, 3.69, 0.25], [21.4442, -22.4113, 3.74, 0.6], [21.0991, -17.2329, 4.07, 0.2], [20.8635, -26.9191, 4.12, 1.0], [20.7682, -25.2709, 4.13, 0.4], [21.3707, -16.8345, 4.28, 0.7]],
    lines: [[2, 1], [1, 7], [7, 6], [6, 4], [4, 0], [0, 3], [3, 8], [8, 5], [5, 1]] },
];
// 季節（えらぶ 画面の タブ）。
export const SEASONS = [
  { id: 'spring', icon: '🌸', en: 'Spring', ja: 'はる' },
  { id: 'summer', icon: '🌻', en: 'Summer', ja: 'なつ' },
  { id: 'autumn', icon: '🍁', en: 'Autumn', ja: 'あき' },
  { id: 'winter', icon: '⛄', en: 'Winter', ja: 'ふゆ' },
];
// 星座に 入って いない 明るい 星（カノープス・フォーマルハウト・アケルナル）。
// シリウス・ベガ・アークトゥルスなどは 2026-11 から 星座の 中（同じ 星を 2 つ 描かない）。
const BRIGHT = [[6.399, -52.7, -0.74, 0.35], [22.961, -29.62, 1.16, 0.25], [1.629, -57.24, 0.46, 0.05]];

// 星の 色（0＝青白 … 1＝オレンジ）。
const TINT = [[0.66, 0.78, 1.0], [0.86, 0.91, 1.0], [1.0, 0.98, 0.94], [1.0, 0.9, 0.72], [1.0, 0.74, 0.5]];
function tint(t, out, o) {
  const f = Math.max(0, Math.min(0.9999, t)) * (TINT.length - 1), i = Math.floor(f), k = f - i, a = TINT[i], b = TINT[i + 1];
  out[o] = a[0] + (b[0] - a[0]) * k; out[o + 1] = a[1] + (b[1] - a[1]) * k; out[o + 2] = a[2] + (b[2] - a[2]) * k;
}
// 等級 → 画面の 大きさ（px）と 明るさ。
function look(mag) {
  const v = Math.max(0, Math.min(1, (6.6 - mag) / 8));
  return [1.05 + 6.2 * v ** 1.7, 0.42 + 0.58 * v ** 0.75];
}

// 銀河の 座標 → 赤道の 座標（銀河の 北極と 中心の むき）。
const GZ = starVector(12.857, 27.128).normalize();
const GX = starVector(17.761, -28.936); GX.addScaledVector(GZ, -GX.dot(GZ)).normalize();
const GY = new THREE.Vector3().crossVectors(GZ, GX).normalize();
const galactic = (l, b, out) => out.set(0, 0, 0).addScaledVector(GX, Math.cos(b) * Math.cos(l)).addScaledVector(GY, Math.cos(b) * Math.sin(l)).addScaledVector(GZ, Math.sin(b));

const VERT = `
attribute vec4 aStar;   // 大きさ(px)・明るさ・またたきの たね・星座の 番号（-1＝なし）
attribute vec3 aTint;
uniform float uTime, uFade, uPx, uScale, uTwinkle, uHi, uHiK, uGain;
uniform vec2 uHorizon;
varying vec3 vTint; varying float vAlpha;
void main(){
  vec3 dir = normalize(mat3(modelMatrix) * position);
  float up = smoothstep(uHorizon.x, uHorizon.y, dir.y);
  float low = 1. - clamp(dir.y, 0., 1.);
  float tw = sin(uTime * (1.7 + aStar.z * 2.6) + aStar.z * 61.) * .6 + sin(uTime * (4.3 + aStar.z * 3.1) + aStar.z * 17.) * .4;
  float flick = 1. + uTwinkle * (.16 + .34 * low * low) * tw;
  float hi = uHiK * step(abs(aStar.w - uHi), .5);
  float s = aStar.x * uScale * (1. + hi * .7);
  float k = min(1., s / 1.6);
  vAlpha = min(1.6, aStar.y * uGain * (1. + hi * .8)) * k * k * flick * up * uFade;
  vTint = mix(aTint, vec3(1.), .25 * aStar.y);
  gl_PointSize = max(s, 1.6) * uPx;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
}`;
const FRAG = `
precision mediump float;
varying vec3 vTint; varying float vAlpha;
void main(){
  float d = length(gl_PointCoord - .5) * 2.;
  float a = exp(-d * d * 4.2) * smoothstep(1., .72, d);   // まるい しん ＋ やわらかい ふち
  if (a * vAlpha < .004) discard;
  gl_FragColor = vec4(vTint * a * vAlpha, 1.);
}`;

const MW_VERT = `varying vec3 vLocal; varying float vUp; uniform vec2 uHorizon;
void main(){ vLocal = position; vec3 dir = normalize(mat3(modelMatrix) * position); vUp = smoothstep(uHorizon.x, uHorizon.y + .1, dir.y);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`;
const MW_FRAG = `precision highp float;
varying vec3 vLocal; varying float vUp; uniform sampler2D uMap; uniform mat3 uGal; uniform float uFade, uGain;
void main(){
  vec3 g = uGal * normalize(vLocal);
  float b = asin(clamp(g.z, -1., 1.));
  float v = b / 1.5708 + .5;                       // 銀緯 ±45° が 絵の 上下
  if (v < 0. || v > 1.) discard;
  float u = atan(g.y, g.x) / 6.2831853 + .5;
  vec3 c = texture2D(uMap, vec2(u, v)).rgb;
  gl_FragColor = vec4(c * uGain * uFade * vUp, 1.);
}`;

// 天の川の 絵（銀河の 座標：よこ＝銀経 360°・まんなかが 銀河の 中心、たて＝銀緯 ±45°）。
function milkyTexture(seed, size) {
  try {
    const W = size, H = size / 4, c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d'); if (!g || !g.createRadialGradient) return null;
    let s = seed; const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
    const gauss = () => (rnd() + rnd() + rnd() + rnd() - 2) * 0.87;
    g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
    const blob = (x, y, r, rgb, a) => {
      for (const ox of [0, W, -W]) {
        if (x + ox + r < 0 || x + ox - r > W) continue;
        const gr = g.createRadialGradient(x + ox, y, 0, x + ox, y, r);
        gr.addColorStop(0, `rgba(${rgb},${a})`); gr.addColorStop(1, `rgba(${rgb},0)`);
        g.fillStyle = gr; g.fillRect(x + ox - r, y - r, r * 2, r * 2);
      }
    };
    g.globalCompositeOperation = 'lighter';
    // うすい 光の 帯（ぜんたい）＋ 中心の ふくらみ ＋ 星の 雲。
    for (let i = 0; i < 420; i += 1) blob(rnd() * W, H / 2 + gauss() * H * 0.085, H * (0.1 + rnd() * 0.16), '150,165,205', 0.035);
    for (let i = 0; i < 260; i += 1) { const x = W / 2 + gauss() * W * 0.13; blob(x, H / 2 + gauss() * H * 0.1, H * (0.08 + rnd() * 0.2), '255,226,186', 0.022); }
    for (let i = 0; i < 520; i += 1) {
      const x = W / 2 + gauss() * W * 0.3, near = Math.exp(-(((x - W / 2) / (W * 0.2)) ** 2));
      blob(x, H / 2 + gauss() * H * (0.045 + 0.03 * near), H * (0.03 + rnd() * 0.07), near > 0.5 ? '255,236,206' : '206,218,255', 0.045 + 0.012 * near);
    }
    // 暗い 帯（ちりの 雲）：まんなかを うねって 走る。
    g.globalCompositeOperation = 'source-over';
    for (let i = 0; i < 300; i += 1) {
      const t = rnd(), x = W * (0.28 + t * 0.5), y = H / 2 + Math.sin(t * 9 + 1.3) * H * 0.022 + Math.sin(t * 23) * H * 0.012 + gauss() * H * 0.012;
      blob(x, y, H * (0.012 + rnd() * 0.04), '0,0,0', 0.12 + rnd() * 0.2);
    }
    for (let i = 0; i < 70; i += 1) blob(rnd() * W, H / 2 + gauss() * H * 0.06, H * (0.02 + rnd() * 0.05), '0,0,0', 0.25);
    // うすい 色を かさねた 絵は 8 ビットの だんだん（輪の もよう）が 出る：1/4 に ちぢめて なめらかに する（メモリも 1/16）。
    const small = document.createElement('canvas'); small.width = W / 4; small.height = H / 4;
    const sg = small.getContext('2d'); sg.imageSmoothingEnabled = true; sg.imageSmoothingQuality = 'high';
    sg.drawImage(c, 0, 0, W, H, 0, 0, W / 4, H / 4);
    const t = new THREE.CanvasTexture(small);
    t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.magFilter = THREE.LinearFilter;
    return t;
  } catch { return null; }
}

/**
 * 星空を 作る。
 *   count＝ちらばる 星の 数、band＝天の川に そって まく 星の 数、radius＝球の 半径、
 *   catalog＝ほんものの 明るい 星と 星座を 入れる、milkyWay＝天の川の 絵（canvas）、
 *   horizon＝[消える 高さ, 見える 高さ]（むきの y。地平線の かすみ）、scale＝星の 大きさ、gain＝明るさ、twinkle＝またたき、
 *   auto＝描く たびに 時計を 自分で すすめる（update を 呼ばない 内装むけ）。
 * 返す：{ group, points, milky, uniforms, update(t), setFade(n), setSky(緯度°, 恒星時 h), highlight(番号, 強さ) }
 */
export function createStarfield({ count = 5200, band = 3200, radius = 200, seed = 11, catalog = true, milkyWay = true, milkySize = 2048,
  horizon = [0.015, 0.2], scale = 1, gain = 1, milkyGain = 0.2, twinkle = 1, auto = false } = {}) {
  let s = seed; const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  const gauss = () => (rnd() + rnd() + rnd() + rnd() - 2) * 0.87;
  const named = catalog ? CONSTELLATIONS.reduce((n, c) => n + c.stars.filter((st) => st[4] !== false).length, 0) + BRIGHT.length : 0;
  const n = count + band + named;
  const pos = new Float32Array(n * 3), star = new Float32Array(n * 4), col = new Float32Array(n * 3);
  const v = new THREE.Vector3();
  let i = 0;
  const put = (mag, t, group = -1) => {
    pos[i * 3] = v.x * radius; pos[i * 3 + 1] = v.y * radius; pos[i * 3 + 2] = v.z * radius;
    const [size, alpha] = look(mag);
    star[i * 4] = size; star[i * 4 + 1] = alpha; star[i * 4 + 2] = rnd(); star[i * 4 + 3] = group;
    tint(t, col, i * 3); i += 1;
  };
  // 色の 分布：白〜黄が 多く、青白と オレンジは 少し。
  const anyTint = () => { const r = rnd(); return r < 0.16 ? rnd() * 0.22 : r < 0.3 ? 0.78 + rnd() * 0.22 : 0.3 + rnd() * 0.42; };
  // ちらばる 星：等級 m より 明るい 星の 数は 10^(0.5 m) に 比例（ほんものの 空と 同じ かたむき）。
  for (let k = 0; k < count; k += 1) {
    const y = rnd() * 2 - 1, a = rnd() * Math.PI * 2, r = Math.sqrt(1 - y * y);
    v.set(Math.cos(a) * r, y, Math.sin(a) * r);
    put(Math.max(catalog ? 2.3 : 0.6, 6.6 + 2 * Math.log10(Math.max(1e-6, rnd()))), anyTint());
  }
  // 天の川：銀河の 面に そって、中心（いて座の ほう）ほど こく。暗い 星が ほとんど。
  for (let k = 0; k < band; k += 1) {
    const core = rnd() < 0.45;
    const l = core ? gauss() * 0.75 : rnd() * Math.PI * 2;
    const b = gauss() * (core ? 0.12 : 0.1) * (rnd() < 0.25 ? 2.2 : 1);
    galactic(l, b, v).normalize();
    put(Math.max(3.4, 7.4 + 2 * Math.log10(Math.max(1e-6, rnd()))), core ? 0.45 + rnd() * 0.4 : anyTint());
  }
  if (catalog) {
    CONSTELLATIONS.forEach((c, ci) => { for (const [ra, dec, mag, t, dot] of c.stars) { if (dot === false) continue; starVector(ra, dec, v); put(mag, t, ci); } });
    for (const [ra, dec, mag, t] of BRIGHT) { starVector(ra, dec, v); put(mag, t); }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aStar', new THREE.BufferAttribute(star, 4));
  geo.setAttribute('aTint', new THREE.BufferAttribute(col, 3));
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), radius * 1.01);
  const uniforms = {
    uTime: { value: 0 }, uFade: { value: 1 }, uPx: { value: 1 }, uScale: { value: scale }, uTwinkle: { value: twinkle }, uGain: { value: gain },
    uHi: { value: -9 }, uHiK: { value: 0 }, uHorizon: { value: new THREE.Vector2(horizon[0], horizon[1]) },
  };
  const points = new THREE.Points(geo, new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  points.frustumCulled = false; points.renderOrder = -2; points.name = 'stars';
  // 画面の ピクセルの 比（iPad は 2）と、update を 呼ばない ところの 時計。
  points.onBeforeRender = (renderer) => {
    try { uniforms.uPx.value = renderer.getPixelRatio(); } catch { /* */ }
    if (auto) uniforms.uTime.value = (globalThis.performance?.now?.() || 0) / 1000;
  };
  const group = new THREE.Group(); group.name = 'starfield';
  let milky = null;
  const map = milkyWay ? milkyTexture(seed + 5, milkySize) : null;
  if (map) {
    const mu = { uMap: { value: map }, uFade: uniforms.uFade, uGain: { value: milkyGain }, uHorizon: uniforms.uHorizon,
      uGal: { value: new THREE.Matrix3().set(GX.x, GX.y, GX.z, GY.x, GY.y, GY.z, GZ.x, GZ.y, GZ.z) } };
    milky = new THREE.Mesh(new THREE.SphereGeometry(radius * 1.004, 40, 20),
      new THREE.ShaderMaterial({ uniforms: mu, vertexShader: MW_VERT, fragmentShader: MW_FRAG, side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    milky.frustumCulled = false; milky.renderOrder = -3; milky.name = 'milky-way';
    group.add(milky);
  }
  group.add(points);

  const qTilt = new THREE.Quaternion(), qSpin = new THREE.Quaternion(), X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0);
  // 緯度（°）と 恒星時（h）から 空の むき。恒星時と 同じ 赤経の 星が 南の 空の まんなかに 来る。
  function skyQuaternion(latitude, siderealHours, out = new THREE.Quaternion()) {
    qTilt.setFromAxisAngle(X, (latitude - 90) * DEG);
    qSpin.setFromAxisAngle(Y, -(Math.PI / 2 + siderealHours * 15 * DEG));
    return out.copy(qTilt).multiply(qSpin);
  }
  return {
    group, points, milky, uniforms, skyQuaternion,
    update(t) { uniforms.uTime.value = t; },
    setFade(k) { uniforms.uFade.value = k; group.visible = k > 0.004; },
    setSky(latitude, siderealHours) { skyQuaternion(latitude, siderealHours, group.quaternion); },
    highlight(index, k = 1) { uniforms.uHi.value = index; uniforms.uHiK.value = k; },
  };
}
