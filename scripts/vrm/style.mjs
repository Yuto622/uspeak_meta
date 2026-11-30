// VRoid で 書き出した VRM（服は 白・ズボンは 黒の まま）に、住民ごとの 服の 色と 柄を 描いて 置く。
//   node scripts/vrm/style.mjs <id> <入力.vrm> [出力.vrm]
//   node scripts/vrm/style.mjs --all <入力フォルダ>        … residents.json の 全員
// 出力の 既定は client/dist/faces/vrm/<id>.vrm。色と 柄は residents.json。
// しくみ: トップス・ボトムス・くつの テクスチャを 描きなおす。元の 明るさ（しわ・影）は のこし、
// 色だけ 置きかえる（黒い ズボンでも 塗れる）。柄は テクスチャの 上で 描く（stripe/dot/check/camo/border）。
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { PNG } from 'pngjs';

const here = dirname(fileURLToPath(import.meta.url));
// 18 人（residents.json）＋ メインの島の お店・ゲートの 人（townsfolk.json）
export const residents = { ...JSON.parse(readFileSync(join(here, 'residents.json'), 'utf8')), ...JSON.parse(readFileSync(join(here, 'townsfolk.json'), 'utf8')) };
const outDir = join(here, '..', '..', 'client', 'dist', 'faces', 'vrm');

const hex = (h) => [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

// 柄: u,v は 0..1（テクスチャの 上）。base と accent を どれだけ まぜるかを 返す（0..1）。
export function patternAmount(kind, u, v, scale) {
  const s = scale || 1;
  switch (kind) {
    case 'stripe': { // よこじま
      const n = 22 / s;
      return Math.floor(v * n) % 2 === 0 ? 1 : 0;
    }
    case 'border': { // ところどころに 太めの ライン 2本
      const p = (v * 4 / s) % 1;
      return (p > 0.06 && p < 0.1) || (p > 0.13 && p < 0.15) ? 1 : 0;
    }
    case 'dot': { // 水玉（1段ごとに ずらす）
      const n = 18 / s;
      const row = Math.floor(v * n);
      const x = u * n + (row % 2 ? 0.5 : 0);
      const dx = (x % 1) - 0.5, dy = ((v * n) % 1) - 0.5;
      return dx * dx + dy * dy < 0.07 ? 1 : 0;
    }
    case 'check': { // ギンガムチェック
      const n = 16 / s;
      const a = Math.floor(u * n) % 2, b = Math.floor(v * n) % 2;
      return a && b ? 1 : a || b ? 0.5 : 0;
    }
    case 'camo': { // まだら（かんたんな ノイズ）
      const f = (x, y) => Math.sin(x * 12.9898 + y * 78.233) * 43758.5453 % 1;
      const n = 6 / s, x = u * n, y = v * n;
      const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
      const sm = (t) => t * t * (3 - 2 * t);
      const r = (a, b) => Math.abs(f(a, b));
      const val = mix([r(xi, yi)], [r(xi + 1, yi)], sm(xf))[0] * (1 - sm(yf)) + mix([r(xi, yi + 1)], [r(xi + 1, yi + 1)], sm(xf))[0] * sm(yf);
      return val > 0.55 ? 1 : 0;
    }
    default:
      return 0;
  }
}

export function paintPng(buf, spec) {
  const png = PNG.sync.read(buf);
  const { width: w, height: h, data } = png;
  // 元の 明るさの 基準（不透明な 画素の 95% 点）
  const lum = new Float32Array(w * h);
  const opaque = [];
  for (let i = 0; i < w * h; i++) {
    const r = data[i * 4], g = data[i * 4 + 1], b = data[i * 4 + 2];
    lum[i] = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    if (data[i * 4 + 3] > 8) opaque.push(lum[i]);
  }
  opaque.sort((a, b) => a - b);
  const ref = opaque.length ? opaque[Math.floor(opaque.length * 0.95)] : 1;
  const dark = ref < 0.25;
  const base = hex(spec.color);
  const accent = hex(spec.accent || spec.color);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (data[i * 4 + 3] === 0) continue;
      const shade = dark ? 0.9 + 0.1 * Math.min(1, lum[i] / (ref || 1)) : Math.max(0.55, Math.min(1.05, lum[i] / ref));
      const t = spec.pattern ? patternAmount(spec.pattern, x / w, y / h, spec.scale) : 0;
      const c = mix(base, accent, t);
      data[i * 4] = Math.round(Math.min(255, c[0] * shade));
      data[i * 4 + 1] = Math.round(Math.min(255, c[1] * shade));
      data[i * 4 + 2] = Math.round(Math.min(255, c[2] * shade));
    }
  }
  return PNG.sync.write(png);
}

export const SLOTS = [
  ['tops', /_Tops_\d+_CLOTH/],
  ['bottoms', /_Bottoms_\d+_CLOTH/],
  ['shoes', /_Shoes_\d+_CLOTH/],
  ['hair', /_HAIR( \(Instance\))?$/],   // 髪の 色を かえる 人だけ（ほかの 人の 書き出しから 作る とき）
];

function styleVrm(id, input, output) {
  const r = residents[id];
  if (!r) throw new Error(`unknown resident: ${id}`);
  // VRoid の 中で 服を 作った 人（vroidMade.clothes）は もう 色と 柄が 入って いる＝ぬらずに そのまま うつす
  if (r.vroidMade?.clothes) { mkdirSync(dirname(output), { recursive: true }); writeFileSync(output, readFileSync(input)); console.log(`copied ${output} (VRoid で 作った 服)`); return; }
  const glb = readFileSync(input);
  if (glb.readUInt32LE(0) !== 0x46546c67) throw new Error('not a GLB/VRM file');
  const jsonLen = glb.readUInt32LE(12);
  const json = JSON.parse(glb.subarray(20, 20 + jsonLen).toString('utf8'));
  const binStart = 20 + jsonLen + 8;
  const bin = glb.subarray(binStart, binStart + glb.readUInt32LE(20 + jsonLen));

  const views = json.bufferViews.map((v) => bin.subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength));
  const done = new Set();
  for (const m of json.materials) {
    const slot = SLOTS.find(([, re]) => re.test(m.name));
    if (!slot || !r[slot[0]]) continue;
    const spec = r[slot[0]];
    const tex = m.pbrMetallicRoughness.baseColorTexture;
    if (tex) {
      const img = json.images[json.textures[tex.index].source];
      if (img.mimeType === 'image/png' && !done.has(img.bufferView)) {
        views[img.bufferView] = paintPng(views[img.bufferView], spec);
        done.add(img.bufferView);
      }
    }
    m.pbrMetallicRoughness.baseColorFactor = [1, 1, 1, m.pbrMetallicRoughness.baseColorFactor?.[3] ?? 1];
    const mtoon = m.extensions?.VRMC_materials_mtoon;
    if (mtoon) mtoon.shadeColorFactor = [0.74, 0.72, 0.8];
    console.log(`  ${id}: ${m.name.replace(' (Instance)', '')} -> #${spec.color}${spec.pattern ? ' ' + spec.pattern : ''}`);
  }

  // BIN を 詰めなおす（画像の 大きさが 変わるので）
  const parts = [];
  let off = 0;
  json.bufferViews.forEach((v, i) => {
    const pad = (4 - (off % 4)) % 4;
    if (pad) { parts.push(Buffer.alloc(pad)); off += pad; }
    v.byteOffset = off;
    v.byteLength = views[i].length;
    parts.push(views[i]);
    off += views[i].length;
  });
  const tail = (4 - (off % 4)) % 4;
  if (tail) { parts.push(Buffer.alloc(tail)); off += tail; }
  json.buffers[0].byteLength = off;
  const newBin = Buffer.concat(parts);

  let text = JSON.stringify(json);
  while (Buffer.byteLength(text) % 4) text += ' ';
  const jsonBuf = Buffer.from(text, 'utf8');
  const head = Buffer.alloc(12);
  head.writeUInt32LE(0x46546c67, 0);
  head.writeUInt32LE(2, 4);
  head.writeUInt32LE(12 + 8 + jsonBuf.length + 8 + newBin.length, 8);
  const jh = Buffer.alloc(8); jh.writeUInt32LE(jsonBuf.length, 0); jh.writeUInt32LE(0x4e4f534a, 4);
  const bh = Buffer.alloc(8); bh.writeUInt32LE(newBin.length, 0); bh.writeUInt32LE(0x004e4942, 4);
  mkdirSync(dirname(output), { recursive: true });
  writeFileSync(output, Buffer.concat([head, jh, jsonBuf, bh, newBin]));
  console.log(`wrote ${output}`);
}

// layers.mjs から 部品として 読む ときは 何も しない（そのまま 走らせた ときだけ）
const direct = !!process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
const args = direct ? process.argv.slice(2) : [];
if (!direct) { /* 部品として 読まれた */ } else if (args[0] === '--all') {
  const dir = args[1];
  for (const id of Object.keys(residents).filter((k) => !k.startsWith('_'))) {
    const src = join(dir, `${id}.vrm`);
    if (!existsSync(src)) { console.warn(`skip ${id}: ${src} がない`); continue; }
    styleVrm(id, src, join(outDir, `${id}.vrm`));
  }
} else {
  const [id, input, output] = args;
  if (!id || !input) {
    console.error('usage: node scripts/vrm/style.mjs <id> <input.vrm> [output.vrm] | --all <dir>');
    process.exit(1);
  }
  styleVrm(id, input, output || join(outDir, `${id}.vrm`));
}
