// VRoid で 作った 小物を きせかえの 品に（2026-11）。
// VRoid の 小物（帽子・メガネ・ケモミミ・しっぽ）は キャラクターの 一部としてしか 書き出せないので、
// 書き出した VRM から 小物（材質の 名前が Accessory_… の 部分）だけを 切り出して、どの アバターにも つけられる 品に する。
//
//   1) 切り出す：node scripts/vrm/items.mjs cut <file.vrm> <slot> <id1,id2,…>
//      VRM の 中の 小物を 材質の 順に id に わりあてて、Documents/VRoid/uspeak/items/<id>.json に のこす
//      （形は VRoid の ままの 座標＋頭・目・腰の 位置。体に あわせる 計算は 2 で する＝あとから 直せる）。
//      VRM（約 15MB）は 切り出したら 消して よい。
//   2) まとめる：node scripts/vrm/items.mjs pack
//      items/ の ぜんぶを タブごとに 1 つの GLB に → client/dist/wear-vroid/<slot>.glb（品は id の 名前の node）。
//      まるい 体の きせかえの 場所（anchors：head・face・back）に あう 大きさと 位置に なおす（FIT）。
import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PNG } from 'pngjs';
import * as THREE from 'three';

const here = dirname(fileURLToPath(import.meta.url));
const STORE = 'C:/Users/yukim/Documents/VRoid/uspeak/items';
const OUT = join(here, '..', '..', 'client', 'dist', 'wear-vroid');
const TEX = 256;

// ---- VRM を 読む --------------------------------------------------------------------
function readGlb(file) {
  const glb = readFileSync(file);
  const jsonLen = glb.readUInt32LE(12);
  const json = JSON.parse(glb.subarray(20, 20 + jsonLen).toString('utf8'));
  const binStart = 20 + jsonLen + 8;
  const bin = glb.subarray(binStart, binStart + glb.readUInt32LE(20 + jsonLen));
  return { json, bin };
}
const SIZE = { 5121: 1, 5123: 2, 5125: 4, 5126: 4 };
const NUM = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
function accessor({ json, bin }, i) {
  const a = json.accessors[i], v = json.bufferViews[a.bufferView];
  const n = NUM[a.type], cs = SIZE[a.componentType], stride = v.byteStride || n * cs;
  const base = (v.byteOffset || 0) + (a.byteOffset || 0);
  const out = new Float64Array(a.count * n);
  for (let k = 0; k < a.count; k += 1) for (let c = 0; c < n; c += 1) {
    const o = base + k * stride + c * cs;
    out[k * n + c] = a.componentType === 5126 ? bin.readFloatLE(o) : a.componentType === 5125 ? bin.readUInt32LE(o) : a.componentType === 5123 ? bin.readUInt16LE(o) : bin[o];
  }
  return { data: out, n, count: a.count };
}
function nodeWorld(json) {
  const parent = new Map();
  json.nodes.forEach((n, i) => (n.children || []).forEach((c) => parent.set(c, i)));
  const cache = new Map();
  const world = (i) => {
    if (cache.has(i)) return cache.get(i);
    const n = json.nodes[i], m = new THREE.Matrix4();
    if (n.matrix) m.fromArray(n.matrix);
    else m.compose(new THREE.Vector3(...(n.translation || [0, 0, 0])), new THREE.Quaternion(...(n.rotation || [0, 0, 0, 1])), new THREE.Vector3(...(n.scale || [1, 1, 1])));
    const p = parent.get(i);
    const w = p === undefined ? m : world(p).clone().multiply(m);
    cache.set(i, w);
    return w;
  };
  return (i) => new THREE.Vector3().setFromMatrixPosition(world(i));
}
function shrinkPng(buf) {
  const p = PNG.sync.read(buf);
  const k = Math.ceil(Math.max(p.width, p.height) / TEX);
  if (k <= 1) return buf;
  const W = Math.floor(p.width / k), H = Math.floor(p.height / k);
  const t = new PNG({ width: W, height: H });
  for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) {
    const acc = [0, 0, 0, 0];
    for (let yy = 0; yy < k; yy += 1) for (let xx = 0; xx < k; xx += 1) { const i = ((y * k + yy) * p.width + x * k + xx) * 4; for (let c = 0; c < 4; c += 1) acc[c] += p.data[i + c]; }
    const o = (y * W + x) * 4; for (let c = 0; c < 4; c += 1) t.data[o + c] = Math.round(acc[c] / (k * k));
  }
  return PNG.sync.write(t, { deflateLevel: 9 });
}

// タブごとの VRoid の 小物の 種類（ほかの 小物が モデルに のって いても 切り出さない）
const KIND_OF = { hat: /Hat|Cap|Ear/i, face: /Glasses(Hi|Low)Frame/i, back: /Tail/i };

// ---- 1) 切り出す ---------------------------------------------------------------------
function cut(file, slot, ids) {
  const g = readGlb(file); const { json } = g;
  const at = nodeWorld(json);
  const hb = json.extensions?.VRMC_vrm?.humanoid?.humanBones || {};
  const bone = (n) => (hb[n] ? at(hb[n].node) : null);
  // 顔の はだの 大きさ（頭の 半径の めやす）
  let faceBox = null;
  for (const m of json.meshes) for (const p of m.primitives) {
    if (!/Face_00_SKIN/.test(json.materials[p.material]?.name || '')) continue;
    const pos = accessor(g, p.attributes.POSITION), idx = accessor(g, p.indices);
    const b = new THREE.Box3();
    for (let k = 0; k < idx.count; k += 1) { const v = idx.data[k] * 3; b.expandByPoint(new THREE.Vector3(pos.data[v], pos.data[v + 1], pos.data[v + 2])); }
    faceBox = b;
  }
  // からだ全体の 高さ
  const all = new THREE.Box3();
  for (const m of json.meshes) for (const p of m.primitives) { const a = json.accessors[p.attributes.POSITION]; all.expandByPoint(new THREE.Vector3(...a.min)); all.expandByPoint(new THREE.Vector3(...a.max)); }
  const eyeL = bone('leftEye'), eyeR = bone('rightEye');
  const ref = {
    head: bone('head')?.toArray(), hips: bone('hips')?.toArray(),
    eyes: eyeL && eyeR ? eyeL.clone().add(eyeR).multiplyScalar(0.5).toArray() : null,
    faceMin: faceBox?.min.toArray(), faceMax: faceBox?.max.toArray(), height: all.max.y - all.min.y, floor: all.min.y,
  };
  // 小物の 部分（材質の 順）
  const parts = [];
  for (const m of json.meshes) for (const p of m.primitives) {
    const mat = json.materials[p.material];
    if (/^Accessory_/.test(mat?.name || '') && KIND_OF[slot].test(mat.name)) parts.push({ p, mat });
  }
  if (parts.length !== ids.length) throw new Error(`${file}: 小物が ${parts.length} こ（${parts.map((x) => x.mat.name).join(', ')}）、id が ${ids.length} こ`);
  mkdirSync(STORE, { recursive: true });
  parts.forEach(({ p, mat }, i) => {
    const pos = accessor(g, p.attributes.POSITION), nrm = accessor(g, p.attributes.NORMAL), uv = accessor(g, p.attributes.TEXCOORD_0), idx = accessor(g, p.indices);
    const remap = new Map(); const P = [], N = [], U = [], I = [];
    for (let k = 0; k < idx.count; k += 1) {
      const v = idx.data[k];
      if (!remap.has(v)) { remap.set(v, P.length / 3); P.push(pos.data[v * 3], pos.data[v * 3 + 1], pos.data[v * 3 + 2]); N.push(nrm.data[v * 3], nrm.data[v * 3 + 1], nrm.data[v * 3 + 2]); U.push(uv.data[v * 2], uv.data[v * 2 + 1]); }
      I.push(remap.get(v));
    }
    let png = null;
    const t = mat.pbrMetallicRoughness?.baseColorTexture;
    if (t) { const img = json.images[json.textures[t.index].source]; const v = json.bufferViews[img.bufferView]; png = shrinkPng(g.bin.subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength)).toString('base64'); }
    const color = mat.pbrMetallicRoughness?.baseColorFactor || [1, 1, 1, 1];
    const rec = { id: ids[i], slot, kind: mat.name.replace(/^Accessory_|_\d+_CLOTH.*$/g, ''), ref, P, N, U, I, png, color, alpha: mat.alphaMode || 'OPAQUE', cutoff: mat.alphaCutoff ?? 0.5 };
    writeFileSync(join(STORE, `${ids[i]}.json`), JSON.stringify(rec));
    console.log(`  ${ids[i]}  ${rec.kind}  ${P.length / 3} 頂点`);
  });
}

// ---- 2) まとめる：まるい 体の 場所に あわせる -------------------------------------------
// きせかえの 場所（avatar-chibi.js / avatar-folk.js の anchors）は 頭 1.5 ばい・顔 1.25 ばい・せなか 1.1 ばい の 箱の 体の 大きさ。
// VRoid の 頭の 半径（顔の はばの 半分）が 品の 頭の 半径（HEAD_R）に なるように のばす。
const HEAD_R = 0.36;
const FIT = {
  // 帽子・ケモミミ：頭の まんなかを 原点に → 品の 原点（頭の 上の めやす）へ
  hat: (r) => ({ s: HEAD_R / r.R, origin: [r.head[0], r.eyeY + r.R * 0.55, r.head[2]], off: [0, -0.12, 0] }),
  // メガネ：目の まんなか
  face: (r) => ({ s: (HEAD_R / r.R) * (1.5 / 1.25), origin: [r.eyes[0], r.eyes[1], r.eyes[2]], off: [0, 0, -0.32] }),
  // しっぽ：腰（体の 高さで のばす）
  back: (r) => ({ s: 2.8 / r.height, origin: [r.hips[0], r.hips[1], r.hips[2]], off: [0, -0.42, 0.3] }),
};
function fitOf(rec) {
  const r = rec.ref;
  const R = (r.faceMax[0] - r.faceMin[0]) / 2;
  return FIT[rec.slot]({ ...r, R, eyeY: r.eyes ? r.eyes[1] : r.head[1] });
}

function pack() {
  if (!existsSync(STORE)) throw new Error('items が ない');
  const recs = readdirSync(STORE).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(join(STORE, f), 'utf8')));
  mkdirSync(OUT, { recursive: true });
  const bySlot = {};
  for (const r of recs) (bySlot[r.slot] ||= []).push(r);
  for (const [slot, list] of Object.entries(bySlot)) {
    list.sort((a, b) => a.id.localeCompare(b.id));
    const gltf = { asset: { version: '2.0', generator: 'U-Speak items.mjs' }, scene: 0, scenes: [{ nodes: [] }], nodes: [], meshes: [], materials: [], textures: [], images: [], samplers: [{ magFilter: 9729, minFilter: 9987 }], accessors: [], bufferViews: [], buffers: [] };
    const chunks = []; let off = 0;
    const view = (buf, target) => { const pad = (4 - (off % 4)) % 4; if (pad) { chunks.push(Buffer.alloc(pad)); off += pad; } gltf.bufferViews.push({ buffer: 0, byteOffset: off, byteLength: buf.length, ...(target ? { target } : {}) }); chunks.push(buf); off += buf.length; return gltf.bufferViews.length - 1; };
    for (const r of list) {
      const f = fitOf(r);
      const n = r.P.length / 3;
      const pos = Buffer.alloc(n * 12), nrm = Buffer.alloc(n * 12), uv = Buffer.alloc(n * 8);
      const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
      for (let k = 0; k < n; k += 1) {
        for (let c = 0; c < 3; c += 1) {
          const v = (r.P[k * 3 + c] - f.origin[c]) * f.s + f.off[c];
          pos.writeFloatLE(v, (k * 3 + c) * 4); if (v < min[c]) min[c] = v; if (v > max[c]) max[c] = v;
          nrm.writeFloatLE(r.N[k * 3 + c], (k * 3 + c) * 4);
        }
        uv.writeFloatLE(r.U[k * 2], k * 8); uv.writeFloatLE(r.U[k * 2 + 1], k * 8 + 4);
      }
      const big = n > 65535, ib = Buffer.alloc(r.I.length * (big ? 4 : 2));
      r.I.forEach((v, k) => (big ? ib.writeUInt32LE(v, k * 4) : ib.writeUInt16LE(v, k * 2)));
      const a0 = gltf.accessors.length;
      gltf.accessors.push({ bufferView: view(pos, 34962), componentType: 5126, count: n, type: 'VEC3', min, max });
      gltf.accessors.push({ bufferView: view(nrm, 34962), componentType: 5126, count: n, type: 'VEC3' });
      gltf.accessors.push({ bufferView: view(uv, 34962), componentType: 5126, count: n, type: 'VEC2' });
      gltf.accessors.push({ bufferView: view(ib, 34963), componentType: big ? 5125 : 5123, count: r.I.length, type: 'SCALAR' });
      const mat = { name: r.id, pbrMetallicRoughness: { baseColorFactor: r.color, metallicFactor: 0, roughnessFactor: 0.85 }, doubleSided: true, ...(r.alpha === 'MASK' ? { alphaMode: 'MASK', alphaCutoff: r.cutoff } : r.alpha === 'BLEND' ? { alphaMode: 'BLEND' } : {}) };
      if (r.png) {
        gltf.images.push({ bufferView: view(Buffer.from(r.png, 'base64')), mimeType: 'image/png' });
        gltf.textures.push({ sampler: 0, source: gltf.images.length - 1 });
        mat.pbrMetallicRoughness.baseColorTexture = { index: gltf.textures.length - 1 };
      }
      gltf.materials.push(mat);
      gltf.meshes.push({ name: r.id, primitives: [{ attributes: { POSITION: a0, NORMAL: a0 + 1, TEXCOORD_0: a0 + 2 }, indices: a0 + 3, material: gltf.materials.length - 1 }] });
      gltf.nodes.push({ name: r.id, mesh: gltf.meshes.length - 1 });
      gltf.scenes[0].nodes.push(gltf.nodes.length - 1);
    }
    const tail = (4 - (off % 4)) % 4; if (tail) { chunks.push(Buffer.alloc(tail)); off += tail; }
    gltf.buffers.push({ byteLength: off });
    if (!gltf.images.length) { delete gltf.images; delete gltf.textures; delete gltf.samplers; }
    const bin = Buffer.concat(chunks);
    let text = JSON.stringify(gltf); while (Buffer.byteLength(text) % 4) text += ' ';
    const js = Buffer.from(text);
    const head = Buffer.alloc(12); head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + 8 + js.length + 8 + bin.length, 8);
    const jh = Buffer.alloc(8); jh.writeUInt32LE(js.length, 0); jh.writeUInt32LE(0x4e4f534a, 4);
    const bh = Buffer.alloc(8); bh.writeUInt32LE(bin.length, 0); bh.writeUInt32LE(0x004e4942, 4);
    const file = Buffer.concat([head, jh, js, bh, bin]);
    writeFileSync(join(OUT, `${slot}.glb`), file);
    console.log(`wear-vroid/${slot}.glb  ${list.length} こ  ${(file.length / 1e6).toFixed(2)}MB`);
  }
}

const [cmd, ...rest] = process.argv.slice(2);
if (cmd === 'cut') { const [file, slot, ids] = rest; if (!FIT[slot]) throw new Error('slot は hat / face / back'); cut(file, slot, ids.split(',')); }
else if (cmd === 'pack') pack();
else console.log('usage: items.mjs cut <file.vrm> <hat|face|back> <id1,id2,…> | pack');
