// ゲームの 中で 歩く 体の VRM（2026-11）。lite.mjs が 書いた client/dist/faces/vrm-lite/<id>.vrm（1 人 約 2.6MB）から
//  ・かみと 体の ポリゴンを へらす（meshoptimizer。材質の さかいめは うごかさない＝ほつれない。顔は そのまま）
//  ・テクスチャを 256px まで 縮める・法線マップと サムネイルを すてる
//  ・どこからも 使われない データを すてる
// して client/dist/faces/vrm-game/<id>.vrm に 書く。島で 30 人が 歩いても 重く ならない ための 体。
//   node scripts/vrm/game.mjs            … vrm-lite の 全員
//   node scripts/vrm/game.mjs emma ken   … えらんだ 人だけ
import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PNG } from 'pngjs';
import { MeshoptSimplifier } from 'meshoptimizer';

const here = dirname(fileURLToPath(import.meta.url));
const faces = join(here, '..', '..', 'client', 'dist', 'faces');
const src = join(faces, 'vrm-lite'), out = join(faces, 'vrm-game');
mkdirSync(out, { recursive: true });
const MAX = 256;
// のこす 三角の 割合（メッシュの 名前で）。顔は 目・まゆ・口が こまかいので さわらない。
const KEEP = [[/^Face/i, 1], [/^Hair/i, 0.3], [/^Body/i, 0.45], [/.*/, 0.5]];

const SIZE = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };
const NUM = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };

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

async function game(id) {
  await MeshoptSimplifier.ready;
  const glb = readFileSync(join(src, `${id}.vrm`));
  const jsonLen = glb.readUInt32LE(12);
  const json = JSON.parse(glb.subarray(20, 20 + jsonLen).toString('utf8'));
  const binStart = 20 + jsonLen + 8;
  const bin = glb.subarray(binStart, binStart + glb.readUInt32LE(20 + jsonLen));
  const views = json.bufferViews.map((v) => Buffer.from(bin.subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength)));
  const elemBytes = (a) => SIZE[a.componentType] * NUM[a.type];
  const accBytes = (i) => {
    const a = json.accessors[i], v = json.bufferViews[a.bufferView];
    if (v.byteStride && v.byteStride !== elemBytes(a)) throw new Error(`${id}: interleaved accessor ${i}`);
    return views[a.bufferView].subarray(a.byteOffset || 0, (a.byteOffset || 0) + a.count * elemBytes(a));
  };
  const addView = (buf, target) => { json.bufferViews.push({ buffer: 0, byteLength: buf.length, ...(target ? { target } : {}) }); views.push(buf); return json.bufferViews.length - 1; };
  const readIdx = (i) => {
    const a = json.accessors[i], b = accBytes(i), n = a.count, r = new Uint32Array(n);
    for (let k = 0; k < n; k++) r[k] = a.componentType === 5125 ? b.readUInt32LE(k * 4) : a.componentType === 5123 ? b.readUInt16LE(k * 2) : b[k];
    return r;
  };

  let before = 0, after = 0;
  for (const mesh of json.meshes || []) {
    const keep = KEEP.find(([re]) => re.test(mesh.name || ''))[1];
    const prims = mesh.primitives;
    const attrs = prims[0].attributes;
    // VRoid は 1 つの メッシュの 材質どうしで 頂点を 共有する。ちがう ときは さわらない。
    if (prims.some((p) => JSON.stringify(p.attributes) !== JSON.stringify(attrs))) continue;
    const pos = accBytes(attrs.POSITION);
    const count = json.accessors[attrs.POSITION].count;
    const positions = new Float32Array(pos.buffer.slice(pos.byteOffset, pos.byteOffset + pos.length));
    const newIdx = prims.map((p) => {
      const idx = readIdx(p.indices);
      before += idx.length / 3;
      if (keep >= 1 || idx.length < 300) return idx;
      const target = Math.max(3, Math.floor(idx.length * keep / 3) * 3);
      const [res] = MeshoptSimplifier.simplify(idx, positions, 3, target, 0.02, ['LockBorder']);
      return res;
    });
    // つかう 頂点だけ のこして 番号を つけなおす
    const remap = new Int32Array(count).fill(-1); let n = 0;
    for (const idx of newIdx) for (const v of idx) if (remap[v] < 0) remap[v] = n++;
    const newAttrs = {};
    for (const [name, ai] of Object.entries(attrs)) {
      const a = json.accessors[ai], eb = elemBytes(a), b = accBytes(ai), o = Buffer.alloc(n * eb);
      for (let v = 0; v < count; v++) if (remap[v] >= 0) b.copy(o, remap[v] * eb, v * eb, v * eb + eb);
      const acc = { bufferView: addView(o, 34962), componentType: a.componentType, count: n, type: a.type };
      if (a.normalized) acc.normalized = true;
      if (name === 'POSITION') {
        const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
        for (let v = 0; v < n; v++) for (let c = 0; c < 3; c++) { const x = o.readFloatLE((v * 3 + c) * 4); if (x < min[c]) min[c] = x; if (x > max[c]) max[c] = x; }
        acc.min = min; acc.max = max;
      }
      json.accessors.push(acc); newAttrs[name] = json.accessors.length - 1;
    }
    prims.forEach((p, i) => {
      const idx = newIdx[i]; after += idx.length / 3;
      const big = n > 65535, o = Buffer.alloc(idx.length * (big ? 4 : 2));
      idx.forEach((v, k) => big ? o.writeUInt32LE(remap[v], k * 4) : o.writeUInt16LE(remap[v], k * 2));
      json.accessors.push({ bufferView: addView(o, 34963), componentType: big ? 5125 : 5123, count: idx.length, type: 'SCALAR' });
      p.attributes = { ...newAttrs }; p.indices = json.accessors.length - 1;
    });
  }

  // 法線マップは すてる（256px では 見えない。MToon は なくても 同じ 色）
  for (const m of json.materials || []) {
    delete m.normalTexture;
    const mt = m.extensions?.VRMC_materials_mtoon;
    if (mt) { mt.outlineWidthMode = 'none'; mt.outlineWidthFactor = 0; delete mt.matcapTexture; delete mt.rimMultiplyTexture; delete mt.outlineWidthMultiplyTexture; delete mt.uvAnimationMaskTexture; mt.matcapFactor = [0, 0, 0]; mt.parametricRimColorFactor = [0, 0, 0]; }
  }
  const vrmExt = json.extensions?.VRMC_vrm;
  if (vrmExt?.meta) delete vrmExt.meta.thumbnailImage;

  // 使って いる texture・image だけ のこす
  const usedTex = new Set();
  const walk = (o) => { if (!o || typeof o !== 'object') return; for (const [k, v] of Object.entries(o)) { if (/Texture$/.test(k) && v && typeof v.index === 'number') usedTex.add(v.index); else walk(v); } };
  walk(json.materials);
  const texMap = new Map(); const textures = [];
  (json.textures || []).forEach((t, i) => { if (usedTex.has(i)) { texMap.set(i, textures.length); textures.push(t); } });
  const fix = (o) => { if (!o || typeof o !== 'object') return; for (const [k, v] of Object.entries(o)) { if (/Texture$/.test(k) && v && typeof v.index === 'number') v.index = texMap.get(v.index); else fix(v); } };
  fix(json.materials); json.textures = textures;
  const usedImg = new Set(textures.map((t) => t.source));
  const imgMap = new Map(); const images = [];
  (json.images || []).forEach((im, i) => { if (usedImg.has(i)) { imgMap.set(i, images.length); images.push(im); } });
  for (const t of textures) t.source = imgMap.get(t.source);
  json.images = images;

  // 使って いる accessor だけ
  const usedAcc = new Set();
  for (const m of json.meshes || []) for (const p of m.primitives) { for (const a of Object.values(p.attributes)) usedAcc.add(a); if (p.indices !== undefined) usedAcc.add(p.indices); }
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

  // 使って いる bufferView だけ（画像は 縮めて）
  const usedView = new Set();
  for (const a of json.accessors) if (a.bufferView !== undefined) usedView.add(a.bufferView);
  for (const im of json.images) if (im.bufferView !== undefined) { usedView.add(im.bufferView); if (im.mimeType === 'image/png') views[im.bufferView] = shrinkPng(views[im.bufferView]); }
  const viewMap = new Map(); const bufferViews = [], datas = [];
  json.bufferViews.forEach((v, i) => { if (usedView.has(i)) { viewMap.set(i, bufferViews.length); const nv = { ...v }; delete nv.byteStride; bufferViews.push(nv); datas.push(views[i]); } });
  for (const a of json.accessors) { if (a.bufferView !== undefined) a.bufferView = viewMap.get(a.bufferView); delete a.byteOffset; }
  for (const im of json.images) if (im.bufferView !== undefined) im.bufferView = viewMap.get(im.bufferView);
  json.bufferViews = bufferViews;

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
  return { bytes: file.length, before, after };
}

const args = process.argv.slice(2);
const ids = args.length ? args : readdirSync(src).filter((f) => f.endsWith('.vrm')).map((f) => f.slice(0, -4));
let total = 0;
for (const id of ids) {
  if (!existsSync(join(src, `${id}.vrm`))) { console.warn(`skip ${id}: vrm-lite/${id}.vrm が ない（lite.mjs を 先に）`); continue; }
  const r = await game(id); total += r.bytes;
  console.log(`  ${id}.vrm  ${(r.bytes / 1e6).toFixed(2)}MB  三角 ${r.before} → ${r.after}`);
}
console.log(`wrote ${ids.length} → faces/vrm-game/  合計 ${(total / 1e6).toFixed(1)}MB`);
