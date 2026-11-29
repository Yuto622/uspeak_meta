// 遠くの 人の VRoid の 体（2026-11）。faces/vrm-game/<id>.vrm から、遠くで 見る だけの とても 軽い 体を 作る。
//  ・三角を 約 3,000 まで へらす（材質ごとに meshoptimizer・さかいめは うごかさない）
//  ・材質 12 こを 1 まいの 絵（アトラス・1 マス 64px）に まとめて、メッシュも 1 つに（顔・体・かみを 1 つの スキンで）
//    ＝ 1 人 1 回で 描ける（56 人 いても 56 回）
//  ・目の ハイライト（小さな 半透明）は すてる。ほかの 半透明は くりぬき（MASK）に
//  ・かみの ゆれ（spring bone）は すてる（遠くでは 見えない）
// して client/dist/faces/vrm-far/<id>.vrm に 書く。
//   node scripts/vrm/far.mjs            … vrm-game の 全員
//   node scripts/vrm/far.mjs emma ken   … えらんだ 人だけ
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PNG } from 'pngjs';
import { MeshoptSimplifier } from 'meshoptimizer';

const here = dirname(fileURLToPath(import.meta.url));
const faces = join(here, '..', '..', 'client', 'dist', 'faces');
const src = join(faces, 'vrm-game'), out = join(faces, 'vrm-far');
mkdirSync(out, { recursive: true });
const TILE = 64, PAD = 3, COLS = 4;
const KEEP = 0.12;                 // のこす 三角の 割合
const DROP = /EyeHighlight/i;     // すてる 材質

const SIZE = { 5121: 1, 5123: 2, 5125: 4, 5126: 4 };
const NUM = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };

function read(file) {
  const glb = readFileSync(file);
  const jsonLen = glb.readUInt32LE(12);
  const json = JSON.parse(glb.subarray(20, 20 + jsonLen).toString('utf8'));
  const binStart = 20 + jsonLen + 8;
  return { json, bin: glb.subarray(binStart, binStart + glb.readUInt32LE(20 + jsonLen)) };
}
function acc({ json, bin }, i) {
  const a = json.accessors[i], v = json.bufferViews[a.bufferView];
  const n = NUM[a.type], cs = SIZE[a.componentType], stride = v.byteStride || n * cs, base = (v.byteOffset || 0) + (a.byteOffset || 0);
  const outA = new Float64Array(a.count * n);
  for (let k = 0; k < a.count; k += 1) for (let c = 0; c < n; c += 1) {
    const o = base + k * stride + c * cs;
    let x = a.componentType === 5126 ? bin.readFloatLE(o) : a.componentType === 5125 ? bin.readUInt32LE(o) : a.componentType === 5123 ? bin.readUInt16LE(o) : bin[o];
    if (a.normalized && a.componentType === 5121) x /= 255; else if (a.normalized && a.componentType === 5123) x /= 65535;
    outA[k * n + c] = x;
  }
  return { data: outA, n, count: a.count };
}
function imageOf(g, texIndex) {
  const img = g.json.images[g.json.textures[texIndex].source];
  const v = g.json.bufferViews[img.bufferView];
  return PNG.sync.read(g.bin.subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength));
}
// 絵を (TILE-2*PAD) 四方に 縮めて アトラスの マスに おく（まわりは はしの 色を のばす＝にじみ よけ）
function blit(atlas, img, col, row) {
  const inner = TILE - 2 * PAD;
  const sample = (u, v) => {
    const x = Math.min(img.width - 1, Math.max(0, Math.floor(u * img.width)));
    const y = Math.min(img.height - 1, Math.max(0, Math.floor(v * img.height)));
    // 小さな 箱で 平均（縮める ときの ちらつき よけ）
    const r = Math.max(1, Math.floor(img.width / inner / 2));
    const accum = [0, 0, 0, 0]; let n = 0;
    for (let dy = -r; dy <= r; dy += 1) for (let dx = -r; dx <= r; dx += 1) {
      const xx = Math.min(img.width - 1, Math.max(0, x + dx)), yy = Math.min(img.height - 1, Math.max(0, y + dy));
      const i = (yy * img.width + xx) * 4; for (let c = 0; c < 4; c += 1) accum[c] += img.data[i + c]; n += 1;
    }
    return accum.map((s) => Math.round(s / n));
  };
  for (let y = 0; y < TILE; y += 1) for (let x = 0; x < TILE; x += 1) {
    const u = Math.min(1, Math.max(0, (x - PAD + 0.5) / inner)), v = Math.min(1, Math.max(0, (y - PAD + 0.5) / inner));
    const px = sample(u, v);
    const o = ((row * TILE + y) * atlas.width + col * TILE + x) * 4;
    for (let c = 0; c < 4; c += 1) atlas.data[o + c] = px[c];
  }
}

async function far(id) {
  await MeshoptSimplifier.ready;
  const g = read(join(src, `${id}.vrm`));
  const { json } = g;
  // 材質ごとの マス
  const prims = [];
  for (const [mi, m] of json.meshes.entries()) for (const p of m.primitives) {
    const mat = json.materials[p.material];
    if (DROP.test(mat?.name || '')) continue;
    prims.push({ mi, p, mat });
  }
  const rows = Math.ceil(prims.length / COLS);
  const atlas = new PNG({ width: COLS * TILE, height: Math.max(1, 2 ** Math.ceil(Math.log2(rows * TILE))) });
  prims.forEach((q, k) => {
    q.col = k % COLS; q.row = Math.floor(k / COLS);
    const t = q.mat.pbrMetallicRoughness?.baseColorTexture;
    if (t) blit(atlas, imageOf(g, t.index), q.col, q.row);
    else { // 絵の ない 材質は その 色で ぬる
      const f = q.mat.pbrMetallicRoughness?.baseColorFactor || [1, 1, 1, 1];
      for (let y = 0; y < TILE; y += 1) for (let x = 0; x < TILE; x += 1) { const o = ((q.row * TILE + y) * atlas.width + q.col * TILE + x) * 4; f.forEach((c, i) => { atlas.data[o + i] = Math.round(c * 255); }); }
    }
  });
  // メッシュごとの 頂点（材質が 同じ 頂点を 共有して いる）
  const meshCache = new Map();
  const meshData = (mi) => {
    if (!meshCache.has(mi)) {
      const at = json.meshes[mi].primitives[0].attributes;
      const pos = acc(g, at.POSITION);
      meshCache.set(mi, { pos, nrm: acc(g, at.NORMAL), uv: acc(g, at.TEXCOORD_0), jt: acc(g, at.JOINTS_0), wt: acc(g, at.WEIGHTS_0), f32: new Float32Array(pos.data) });
    }
    return meshCache.get(mi);
  };
  const P = [], N = [], U = [], J = [], W = [], I = [];
  let before = 0;
  for (const q of prims) {
    const d = meshData(q.mi);
    const idx = Uint32Array.from(acc(g, q.p.indices).data);
    before += idx.length / 3;
    let use = idx;
    if (idx.length > 300) { const target = Math.max(3, Math.floor(idx.length * KEEP / 3) * 3); [use] = MeshoptSimplifier.simplify(idx, d.f32, 3, target, 0.05, ['LockBorder']); }
    const remap = new Map();
    const u0 = (q.col * TILE + PAD) / atlas.width, v0 = (q.row * TILE + PAD) / atlas.height, us = (TILE - 2 * PAD) / atlas.width, vs = (TILE - 2 * PAD) / atlas.height;
    for (const vtx of use) {
      if (!remap.has(vtx)) {
        remap.set(vtx, P.length / 3);
        for (let c = 0; c < 3; c += 1) { P.push(d.pos.data[vtx * 3 + c]); N.push(d.nrm.data[vtx * 3 + c]); }
        const uu = Math.min(1, Math.max(0, d.uv.data[vtx * 2])), vv = Math.min(1, Math.max(0, d.uv.data[vtx * 2 + 1]));
        U.push(u0 + uu * us, v0 + vv * vs);
        for (let c = 0; c < 4; c += 1) { J.push(d.jt.data[vtx * 4 + c]); W.push(d.wt.data[vtx * 4 + c]); }
      }
      I.push(remap.get(vtx));
    }
  }
  // 新しい JSON：1 メッシュ・1 材質・1 スキン
  const views = [], datas = [];
  const addView = (buf, target) => { views.push({ buffer: 0, byteLength: buf.length, ...(target ? { target } : {}) }); datas.push(buf); return views.length - 1; };
  const accessors = [];
  const f32 = (arr, type, minmax) => { const b = Buffer.alloc(arr.length * 4); arr.forEach((x, k) => b.writeFloatLE(x, k * 4)); const a = { bufferView: addView(b, 34962), componentType: 5126, count: arr.length / NUM[type], type }; if (minmax) { const n = NUM[type]; a.min = Array(n).fill(Infinity); a.max = Array(n).fill(-Infinity); for (let k = 0; k < arr.length; k += 1) { const c = k % n; a.min[c] = Math.min(a.min[c], arr[k]); a.max[c] = Math.max(a.max[c], arr[k]); } } accessors.push(a); return accessors.length - 1; };
  const nv = P.length / 3;
  const aP = f32(P, 'VEC3', true), aN = f32(N, 'VEC3'), aU = f32(U, 'VEC2');
  // ほねの 番号は 1 バイト（ほねは 256 本 より 少ない）、重みも 1 バイト（0..255・合計は 255 に そろえる）＝ファイルを 小さく
  const jb = Buffer.alloc(J.length); J.forEach((x, k) => { jb[k] = x; }); accessors.push({ bufferView: addView(jb, 34962), componentType: 5121, count: nv, type: 'VEC4' }); const aJ = accessors.length - 1;
  const wb = Buffer.alloc(W.length);
  for (let v = 0; v < nv; v += 1) { const w = W.slice(v * 4, v * 4 + 4); const s0 = w.reduce((a, b) => a + b, 0) || 1; const q = w.map((x) => Math.round((x / s0) * 255)); let best = 0; for (let c = 1; c < 4; c += 1) if (q[c] > q[best]) best = c; q[best] += 255 - q.reduce((a, b) => a + b, 0); q.forEach((x, c) => { wb[v * 4 + c] = Math.max(0, Math.min(255, x)); }); }
  accessors.push({ bufferView: addView(wb, 34962), componentType: 5121, normalized: true, count: nv, type: 'VEC4' }); const aW = accessors.length - 1;
  const big = nv > 65535; const ib = Buffer.alloc(I.length * (big ? 4 : 2)); I.forEach((x, k) => (big ? ib.writeUInt32LE(x, k * 4) : ib.writeUInt16LE(x, k * 2)));
  accessors.push({ bufferView: addView(ib, 34963), componentType: big ? 5125 : 5123, count: I.length, type: 'SCALAR' }); const aI = accessors.length - 1;
  // スキンの 逆バインド行列（スキン 0 の もの）
  const ibmSrc = acc(g, json.skins[0].inverseBindMatrices);
  const aIBM = (() => { const b = Buffer.alloc(ibmSrc.data.length * 4); ibmSrc.data.forEach((x, k) => b.writeFloatLE(x, k * 4)); accessors.push({ bufferView: addView(b), componentType: 5126, count: ibmSrc.count, type: 'MAT4' }); return accessors.length - 1; })();
  const png = PNG.sync.write(atlas, { deflateLevel: 9 });
  const images = [{ bufferView: addView(png), mimeType: 'image/png' }];
  // 材質：体の はだの MToon を もとに、絵だけ アトラスに
  const baseMat = (prims.find((q) => /Body_00_SKIN/.test(q.mat.name)) || prims[0]).mat;
  const mt = JSON.parse(JSON.stringify(baseMat.extensions?.VRMC_materials_mtoon || null));
  if (mt) {
    for (const k of Object.keys(mt)) if (/Texture$/.test(k)) delete mt[k];
    mt.shadeMultiplyTexture = { index: 0 };
    mt.shadeColorFactor = [0.78, 0.74, 0.8];
    mt.outlineWidthMode = 'none'; mt.outlineWidthFactor = 0;
    mt.matcapFactor = [0, 0, 0]; mt.parametricRimColorFactor = [0, 0, 0];
  }
  const material = {
    name: 'far_atlas', pbrMetallicRoughness: { baseColorTexture: { index: 0 }, baseColorFactor: [1, 1, 1, 1], metallicFactor: 0, roughnessFactor: 1 },
    alphaMode: 'MASK', alphaCutoff: 0.5, doubleSided: false,
    ...(mt ? { extensions: { VRMC_materials_mtoon: mt } } : {}),
  };
  // ノード：顔の ノードに 1 つの メッシュ、ほかの メッシュの ノードからは メッシュを はずす
  const meshNodes = json.nodes.map((n, i) => (n.mesh !== undefined ? i : -1)).filter((i) => i >= 0);
  meshNodes.forEach((i, k) => { delete json.nodes[i].mesh; delete json.nodes[i].skin; if (k === 0) { json.nodes[i].mesh = 0; json.nodes[i].skin = 0; json.nodes[i].name = 'far'; } });
  json.meshes = [{ name: 'far', primitives: [{ attributes: { POSITION: aP, NORMAL: aN, TEXCOORD_0: aU, JOINTS_0: aJ, WEIGHTS_0: aW }, indices: aI, material: 0 }] }];
  json.skins = [{ ...json.skins[0], inverseBindMatrices: aIBM }];
  json.materials = [material];
  json.textures = [{ source: 0, sampler: 0 }];
  json.samplers = [{ magFilter: 9729, minFilter: 9729, wrapS: 33071, wrapT: 33071 }];
  json.images = images;
  json.accessors = accessors;
  json.bufferViews = views;
  // かみの ゆれと 1 人称の めじるしは すてる（遠くでは いらない・はずした ノードを さす）
  if (json.extensions) delete json.extensions.VRMC_springBone;
  json.extensionsUsed = (json.extensionsUsed || []).filter((e) => e !== 'VRMC_springBone' && e !== 'KHR_texture_transform');
  const vrm = json.extensions?.VRMC_vrm;
  if (vrm?.firstPerson) vrm.firstPerson.meshAnnotations = [{ node: meshNodes[0], type: 'auto' }];
  if (vrm?.meta?.thumbnailImage !== undefined) delete vrm.meta.thumbnailImage;
  delete json.animations;
  // GLB
  const parts = []; let off = 0;
  views.forEach((v, k) => { const pad = (4 - (off % 4)) % 4; if (pad) { parts.push(Buffer.alloc(pad)); off += pad; } v.byteOffset = off; parts.push(datas[k]); off += datas[k].length; });
  const tail = (4 - (off % 4)) % 4; if (tail) { parts.push(Buffer.alloc(tail)); off += tail; }
  json.buffers = [{ byteLength: off }];
  const binOut = Buffer.concat(parts);
  let text = JSON.stringify(json); while (Buffer.byteLength(text) % 4) text += ' ';
  const js = Buffer.from(text);
  const head = Buffer.alloc(12); head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + 8 + js.length + 8 + binOut.length, 8);
  const jh = Buffer.alloc(8); jh.writeUInt32LE(js.length, 0); jh.writeUInt32LE(0x4e4f534a, 4);
  const bh = Buffer.alloc(8); bh.writeUInt32LE(binOut.length, 0); bh.writeUInt32LE(0x004e4942, 4);
  const file = Buffer.concat([head, jh, js, bh, binOut]);
  writeFileSync(join(out, `${id}.vrm`), file);
  return { bytes: file.length, before, after: I.length / 3, mats: prims.length };
}

const args = process.argv.slice(2);
const ids = args.length ? args : readdirSync(src).filter((f) => f.endsWith('.vrm')).map((f) => f.slice(0, -4));
let total = 0;
for (const id of ids) { const r = await far(id); total += r.bytes; console.log(`  ${id}.vrm  ${(r.bytes / 1e3).toFixed(0)}KB  三角 ${r.before} → ${r.after}  材質 ${r.mats}→1`); }
console.log(`wrote ${ids.length} → faces/vrm-far/  合計 ${(total / 1e6).toFixed(1)}MB`);
