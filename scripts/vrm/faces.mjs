// 住民の かおの 絵（ひょうじょうごと）を PNG に 書き出す（住民VRoid作成指示書 v1.0 の 4 章・開発の ときに 1 回だけ）。
//   cd scripts/vrm && npm i     （はじめての とき）
//   node scripts/vrm/faces.mjs            … residents.json の 全員 × 6 ひょうじょう
//   node scripts/vrm/faces.mjs mika sota  … 名前を えらぶ
// 読む: client/dist/faces/vrm/<id>.vrm（style.mjs で 服を 塗った もの）と client/dist/resident-accessories.js
// 書く: client/dist/faces/png@2x/<id>_<mood>.png（800×960・背景 透明）と client/dist/faces/characters.json
// ブラウザは この PC の Chrome（なければ Edge）。CHROMIUM_PATH で かえられる。ゲームの 中では VRM を 読まない（PNG だけ）。
import { createServer } from 'node:http';
import { readFileSync, writeFileSync, mkdirSync, existsSync, statSync } from 'node:fs';
import { dirname, join, extname, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { PNG } from 'pngjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..');
const dist = join(root, 'client', 'dist');
const outDir = join(dist, 'faces', 'png@2x');
// 18 人（residents.json）＋ メインの島の お店・ゲートの 人（townsfolk.json）
const townsfolk = JSON.parse(readFileSync(join(here, 'townsfolk.json'), 'utf8'));
const residents = { ...JSON.parse(readFileSync(join(here, 'residents.json'), 'utf8')), ...townsfolk };
const ALL = Object.keys(residents).filter((k) => !k.startsWith('_'));
export const MOODS = ['smile', 'happy', 'surprised', 'shy', 'sleepy', 'love'];
const PROBE = process.argv.includes('--probe');   // 顔の 目じるしの 位置を 出すだけ（調整用）
const names = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const ids = names.length ? names : ALL;
for (const id of ids) if (!ALL.includes(id)) throw new Error(`unknown resident: ${id}`);

// ---- 小さな 配信（このページに いる ものだけ）----
const ROUTES = [
  ['/three/', join(here, 'node_modules', 'three')],
  ['/three-vrm/', join(here, 'node_modules', '@pixiv', 'three-vrm')],
  ['/vrm/', join(dist, 'faces', 'vrm')],
];
const TYPES = { '.js': 'text/javascript', '.html': 'text/html', '.vrm': 'application/octet-stream', '.json': 'application/json' };
const server = createServer((req, res) => {
  const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  let file = null;
  if (url === '/' || url === '/faces.html') file = join(here, 'faces-page.html');
  else if (url === '/acc.js') file = join(dist, 'resident-accessories.js');
  else for (const [pre, dir] of ROUTES) if (url.startsWith(pre)) { file = join(dir, normalize(url.slice(pre.length)).replace(/^([/\\])+/, '')); if (!file.startsWith(dir)) file = null; break; }
  if (!file || !existsSync(file) || !statSync(file).isFile()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream' });
  res.end(readFileSync(file));
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const port = server.address().port;

function browserPath() {
  const list = [process.env.CHROMIUM_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/chromium', '/usr/bin/google-chrome'];
  const hit = list.find((p) => p && existsSync(p));
  if (!hit) throw new Error('ブラウザが 見つからない（CHROMIUM_PATH を 指定）');
  return hit;
}

// 透明な ふちを 切らずに、色の 数だけ へらさず そのまま 保存（pngjs で 1 回 読みなおして 圧縮を 強く）
function savePng(dataUrl, file) {
  const png = PNG.sync.read(Buffer.from(dataUrl.split(',')[1], 'base64'));
  writeFileSync(file, PNG.sync.write(png, { deflateLevel: 9 }));
}

const browser = await chromium.launch({ executablePath: browserPath(), args: ['--use-angle=default', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage({ viewport: { width: 900, height: 1000 } });
  page.on('pageerror', (e) => console.error('page:', e.message));
  await page.goto(`http://127.0.0.1:${port}/faces.html`);
  await page.waitForFunction(() => window.ready === true, null, { timeout: 30000 });
  mkdirSync(outDir, { recursive: true });
  if (PROBE) { for (const id of ids) console.log(id, JSON.stringify(await page.evaluate((i) => window.probe(i), id))); ids.length = 0; }
  for (const id of ids) {
    if (!existsSync(join(dist, 'faces', 'vrm', `${id}.vrm`))) { console.warn(`skip ${id}: VRM が ない`); continue; }
    for (const mood of MOODS) {
      const url = await page.evaluate(([i, m]) => window.renderFace(i, m), [id, mood]);
      const file = join(outDir, `${id}_${mood}.png`);
      savePng(url, file);
      console.log(`  ${id}_${mood}.png  ${(statSync(file).size / 1024).toFixed(0)}KB`);
    }
    await page.evaluate((i) => window.dropFace(i), id);
  }
} finally {
  await browser.close();
  server.close();
}

if (PROBE) process.exit(0);
// 住民と ファイルの 対応（ひろばの 人は plaza_ を 外した 名前）。ある 絵だけ のせる。
const characters = { _note: '住民の かおの 絵（scripts/vrm/faces.mjs が 書く）。key は 住民の id（ひろばの 人は plaza_ を 外した 名前）。island の ある 人（町の 人）は その 島の 会話の ときだけ。', moods: MOODS, residents: {} };
for (const id of ALL) {
  const have = MOODS.filter((m) => existsSync(join(outDir, `${id}_${m}.png`)));
  if (have.length) characters.residents[id] = { style: residents[id].style, ...(townsfolk[id] ? { island: 'main' } : {}), moods: have };
}
writeFileSync(join(dist, 'faces', 'characters.json'), JSON.stringify(characters, null, 2) + '\n');
console.log(`wrote faces/characters.json (${Object.keys(characters.residents).length} 人)`);
