// すがた えらびの カード用の 小さな 顔（2026-11）。faces/png@2x/<id>_smile.png（800×960）を 200×240 に 縮めて
// client/dist/faces/thumb/<id>.png に 置く（1 まい 数十KB。56 まいを 一度に 出しても 教室の タブレットで 重く ならない）。
//   node scripts/vrm/thumbs.mjs        … characters.json の 全員
// 顔の 絵を 作りなおしたら（faces.mjs の あと）これも 回す。
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PNG } from 'pngjs';

const here = dirname(fileURLToPath(import.meta.url));
const faces = join(here, '..', '..', 'client', 'dist', 'faces');
const out = join(faces, 'thumb');
mkdirSync(out, { recursive: true });
const ids = Object.keys(JSON.parse(readFileSync(join(faces, 'characters.json'), 'utf8')).residents);
const W = 200, H = 240;
let n = 0;
for (const id of ids) {
  const src = join(faces, 'png@2x', `${id}_smile.png`);
  if (!existsSync(src)) continue;
  const p = PNG.sync.read(readFileSync(src));
  const t = new PNG({ width: W, height: H });
  const sx = p.width / W, sy = p.height / H;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    // 箱の 平均（アルファで 重みを つける：ふちが 黒く ならない）
    let r = 0, g = 0, b = 0, a = 0, cnt = 0;
    for (let yy = Math.floor(y * sy); yy < Math.floor((y + 1) * sy); yy++) for (let xx = Math.floor(x * sx); xx < Math.floor((x + 1) * sx); xx++) {
      const i = (yy * p.width + xx) * 4, al = p.data[i + 3];
      r += p.data[i] * al; g += p.data[i + 1] * al; b += p.data[i + 2] * al; a += al; cnt++;
    }
    const o = (y * W + x) * 4;
    t.data[o] = a ? r / a : 0; t.data[o + 1] = a ? g / a : 0; t.data[o + 2] = a ? b / a : 0; t.data[o + 3] = cnt ? a / cnt : 0;
  }
  writeFileSync(join(out, `${id}.png`), PNG.sync.write(t, { deflateLevel: 9 }));
  n++;
}
console.log(`wrote ${n} thumbs to faces/thumb/`);
