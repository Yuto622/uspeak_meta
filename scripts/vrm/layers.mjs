// VRoid の テクスチャ編集に 読みこむ 服の 絵（2026-11）。VRoid で 書き出した VRM（Documents/VRoid/uspeak/<id>.vrm）の
// トップス・ボトムス・くつの テクスチャに、style.mjs と 同じ 色と 柄を 描いて PNG で 出す。
// VRoid の「テクスチャを編集」→ その 服の「レイヤー」の 画像の 追加 で 読みこむと、服の 色と 柄が VRoid の モデルそのものに 入る。
//   node scripts/vrm/layers.mjs <id> [出力フォルダ]   … 既定は Documents/VRoid/uspeak/layers/
// 出力：<id>_tops.png / <id>_bottoms.png / <id>_shoes.png（その 人に ある ものだけ）。ディスクが 少ないので 1 人ずつ 作って、読みこんだら 消す。
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { residents, paintPng, SLOTS } from './style.mjs';

const [id, outArg] = process.argv.slice(2);
if (!id || !residents[id]) { console.error('usage: node scripts/vrm/layers.mjs <id> [outDir]'); process.exit(1); }
const vroidDir = 'C:/Users/yukim/Documents/VRoid/uspeak';
const out = outArg || join(vroidDir, 'layers');
mkdirSync(out, { recursive: true });

const glb = readFileSync(join(vroidDir, `${id}.vrm`));
const jsonLen = glb.readUInt32LE(12);
const json = JSON.parse(glb.subarray(20, 20 + jsonLen).toString('utf8'));
const binStart = 20 + jsonLen + 8;
const bin = glb.subarray(binStart, binStart + glb.readUInt32LE(20 + jsonLen));
const done = new Set();
for (const m of json.materials) {
  const slot = SLOTS.find(([, re]) => re.test(m.name));
  if (!slot || !residents[id][slot[0]] || done.has(slot[0])) continue;
  const tex = m.pbrMetallicRoughness?.baseColorTexture;
  if (!tex) continue;
  const img = json.images[json.textures[tex.index].source];
  const v = json.bufferViews[img.bufferView];
  const png = paintPng(bin.subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength), residents[id][slot[0]]);
  const file = join(out, `${id}_${slot[0]}.png`).replace(/\//g, '\\');
  writeFileSync(file, png);
  done.add(slot[0]);
  console.log(file);
}
