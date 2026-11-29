// すがた えらびの 3D 用の 軽い VRM（2026-11）。style.mjs が 書いた client/dist/faces/vrm/<id>.vrm（1 人 約 14MB）から
//  ・表情の 形（モーフ）を すてる（えらぶ 画面は ふつうの 顔 1 つで いい。いちばん 重い 部分）
//  ・テクスチャを 512px まで 縮める
//  ・どこからも 使われない データを すてる
// して client/dist/faces/vrm-lite/<id>.vrm に 書く。
//   node scripts/vrm/lite.mjs            … characters.json の 全員
//   node scripts/vrm/lite.mjs emma ken   … えらんだ 人だけ
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PNG } from 'pngjs';

const here = dirname(fileURLToPath(import.meta.url));
const faces = join(here, '..', '..', 'client', 'dist', 'faces');
const src = join(faces, 'vrm'), out = join(faces, 'vrm-lite');
mkdirSync(out, { recursive: true });
const MAX = 512;

function shrinkPng(buf) {
  const p = PNG.sync.read(buf);
  const k = Math.ceil(Math.max(p.width, p.height) / MAX);
  if (k <= 1) return buf;
  const W = Math.floor(p.width / k), H = Math.floor(p.height / k);
  const t = new PNG({ width: W, height: H });
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const acc = [0, 0, 0, 0];
    for (let yy = 0; yy < k; yy++) for (let xx = 0; xx < k; xx++) {
      const i = ((y * k + yy) * p.width + x * k + xx) * 4;
      for (let c = 0; c < 4; c++) acc[c] += p.data[i + c];
    }
    const o = (y * W + x) * 4;
    for (let c = 0; c < 4; c++) t.data[o + c] = Math.round(acc[c] / (k * k));
  }
  return PNG.sync.write(t, { deflateLevel: 9 });
}

function lite(id) {
  const glb = readFileSync(join(src, `${id}.vrm`));
  const jsonLen = glb.readUInt32LE(12);
  const json = JSON.parse(glb.subarray(20, 20 + jsonLen).toString('utf8'));
  const binStart = 20 + jsonLen + 8;
  const bin = glb.subarray(binStart, binStart + glb.readUInt32LE(20 + jsonLen));

  // 1) 表情の 形を すてる
  for (const m of json.meshes || []) {
    delete m.weights;
    if (m.extras) delete m.extras.targetNames;
    for (const p of m.primitives) { delete p.targets; if (p.extras) delete p.extras.targetNames; }
  }
  const vrm = json.extensions?.VRMC_vrm;
  if (vrm?.expressions) vrm.expressions = { preset: {}, custom: {} };

  // 2) 使って いる accessor だけ 残して 番号を つけなおす
  const usedAcc = new Set();
  for (const m of json.meshes || []) for (const p of m.primitives) {
    for (const a of Object.values(p.attributes)) usedAcc.add(a);
    if (p.indices !== undefined) usedAcc.add(p.indices);
  }
  for (const s of json.skins || []) if (s.inverseBindMatrices !== undefined) usedAcc.add(s.inverseBindMatrices);
  for (const an of json.animations || []) for (const sm of an.samplers) { usedAcc.add(sm.input); usedAcc.add(sm.output); }
  const accMap = new Map(); const accessors = [];
  json.accessors.forEach((a, i) => { if (usedAcc.has(i)) { accMap.set(i, accessors.length); accessors.push(a); } });
  json.accessors = accessors;
  for (const m of json.meshes || []) for (const p of m.primitives) {
    for (const k of Object.keys(p.attributes)) p.attributes[k] = accMap.get(p.attributes[k]);
    if (p.indices !== undefined) p.indices = accMap.get(p.indices);
  }
  for (const s of json.skins || []) if (s.inverseBindMatrices !== undefined) s.inverseBindMatrices = accMap.get(s.inverseBindMatrices);
  for (const an of json.animations || []) for (const sm of an.samplers) { sm.input = accMap.get(sm.input); sm.output = accMap.get(sm.output); }

  // 3) 使って いる bufferView だけ（画像は 縮めて）
  const views = json.bufferViews.map((v) => bin.subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength));
  const usedView = new Set();
  for (const a of json.accessors) if (a.bufferView !== undefined) usedView.add(a.bufferView);
  for (const im of json.images || []) if (im.bufferView !== undefined) { usedView.add(im.bufferView); if (im.mimeType === 'image/png') views[im.bufferView] = shrinkPng(views[im.bufferView]); }
  const viewMap = new Map(); const bufferViews = [], datas = [];
  json.bufferViews.forEach((v, i) => { if (usedView.has(i)) { viewMap.set(i, bufferViews.length); bufferViews.push({ ...v }); datas.push(views[i]); } });
  for (const a of json.accessors) if (a.bufferView !== undefined) a.bufferView = viewMap.get(a.bufferView);
  for (const im of json.images || []) if (im.bufferView !== undefined) im.bufferView = viewMap.get(im.bufferView);
  json.bufferViews = bufferViews;

  // 4) BIN を 詰めなおして 書く（style.mjs と 同じ）
  const parts = []; let off = 0;
  bufferViews.forEach((v, i) => {
    const pad = (4 - (off % 4)) % 4; if (pad) { parts.push(Buffer.alloc(pad)); off += pad; }
    v.byteOffset = off; v.byteLength = datas[i].length; parts.push(datas[i]); off += datas[i].length;
  });
  const tail = (4 - (off % 4)) % 4; if (tail) { parts.push(Buffer.alloc(tail)); off += tail; }
  json.buffers = [{ byteLength: off }];
  const newBin = Buffer.concat(parts);
  let text = JSON.stringify(json); while (Buffer.byteLength(text) % 4) text += ' ';
  const jsonBuf = Buffer.from(text, 'utf8');
  const head = Buffer.alloc(12); head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + 8 + jsonBuf.length + 8 + newBin.length, 8);
  const jh = Buffer.alloc(8); jh.writeUInt32LE(jsonBuf.length, 0); jh.writeUInt32LE(0x4e4f534a, 4);
  const bh = Buffer.alloc(8); bh.writeUInt32LE(newBin.length, 0); bh.writeUInt32LE(0x004e4942, 4);
  const file = Buffer.concat([head, jh, jsonBuf, bh, newBin]);
  writeFileSync(join(out, `${id}.vrm`), file);
  return file.length;
}

const args = process.argv.slice(2);
const ids = args.length ? args : Object.keys(JSON.parse(readFileSync(join(faces, 'characters.json'), 'utf8')).residents);
let total = 0;
for (const id of ids) {
  if (!existsSync(join(src, `${id}.vrm`))) { console.warn(`skip ${id}: faces/vrm/${id}.vrm が ない（style.mjs を 先に）`); continue; }
  const n = lite(id); total += n;
  console.log(`  ${id}.vrm  ${(n / 1e6).toFixed(2)}MB`);
}
console.log(`wrote ${ids.length} → faces/vrm-lite/  合計 ${(total / 1e6).toFixed(1)}MB`);
