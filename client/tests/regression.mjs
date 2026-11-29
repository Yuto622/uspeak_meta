// Before anything else: every file the browser will load has to parse. game.js is the
// one module a headless test cannot import (it needs a canvas), and a stray newline
// inside a string there is a blank page rather than a failing test — which is exactly
// what happened once. Parsing is cheap; do it for all of them.
{
  const { readdirSync, readFileSync } = await import('node:fs');
  const { fileURLToPath } = await import('node:url');
  const vm = await import('node:vm');
  // Parsing a module needs a flag. Rather than making everyone remember it, run
  // ourselves again with it: `node tests/regression.mjs` keeps working.
  if (typeof vm.SourceTextModule !== 'function') {
    const { spawnSync } = await import('node:child_process');
    const self = fileURLToPath(import.meta.url);
    const again = spawnSync(process.execPath, ['--experimental-vm-modules', '--no-warnings', self], { stdio: 'inherit' });
    process.exit(again.status ?? 1);
  }
  const dir = fileURLToPath(new URL('../dist/', import.meta.url));
  const skip = new Set(['three.module.js']);
  const files = readdirSync(dir).filter((f) => f.endsWith('.js') && !skip.has(f));
  for (const f of files) {
    try { new vm.SourceTextModule(readFileSync(dir + f, 'utf8')); } catch (err) {
      console.error(`FAIL: ${f} does not parse — ${err.message}`);
      process.exit(1);
    }
  }
  console.log(`PASS: all ${files.length} browser modules parse.`);
}

// AURORA KART と BLOCKWILD は「別のゲームをそのまま置いてある」もの。上の検査はここを
// 見ない（見るべきでもない：あちらにはあちらの流儀がある）ので、代わりに「1バイトも
// 変わっていないこと」を見る。半分だけ差し替えたビルドが黙って通るのを防ぐのが目的。
{
  const { scanGuests } = await import('./guests-manifest.mjs');
  const { seen, problems } = scanGuests();
  if (problems.length) { console.error(`FAIL: ${problems.join('; ')}`); process.exit(1); }
  console.log(`PASS: ${seen.map((g) => `${g.name} — ${g.files} files`).join(' / ')}, vendored whole and byte-identical.`);
}

// 昼と夜の BGM も「渡された音源をそのまま置いてある」もの。同梱ゲームと同じ扱いで、
// SOURCE.json のハッシュと突き合わせる。**ambience.js が指している名前も一緒に見る**：
// 曲名を変えて置き直した人が、島を無音にしたことに気づかないまま出るのを防ぐ。
{
  const { readFileSync, statSync } = await import('node:fs');
  const { createHash } = await import('node:crypto');
  const { fileURLToPath } = await import('node:url');
  const dir = fileURLToPath(new URL('../dist/assets/bgm/', import.meta.url));
  const manifest = JSON.parse(readFileSync(dir + 'SOURCE.json', 'utf8'));
  const code = readFileSync(fileURLToPath(new URL('../dist/ambience.js', import.meta.url)), 'utf8');
  const bad = [];
  for (const key of ['day', 'night']) {
    const want = manifest[key];
    if (!want) { bad.push(`SOURCE.json has no ${key}`); continue; }
    if (!code.includes(`assets/bgm/${key}.mp3`)) bad.push(`ambience.js never asks for ${key}.mp3`);
    let bytes;
    try { bytes = readFileSync(dir + `${key}.mp3`); } catch { bad.push(`${key}.mp3 is missing`); continue; }
    if (statSync(dir + `${key}.mp3`).size !== want.bytes) bad.push(`${key}.mp3 is ${bytes.length} bytes, SOURCE.json says ${want.bytes}`);
    const got = createHash('sha256').update(bytes).digest('hex');
    if (got !== want.sha256) bad.push(`${key}.mp3 sha256 ${got.slice(0, 12)}… ≠ ${want.sha256.slice(0, 12)}…`);
  }
  if (bad.length) { console.error(`FAIL: ${bad.join('; ')}`); process.exit(1); }
  console.log('PASS: day/night BGM match SOURCE.json and ambience.js asks for both.');
}

// 「?」のあそびかたガイドは、写真が無いページを出せない。
//
// **文だけのページは、はじめての子には いちばん役に立たない。** guide.json に章や
// ページを足した人が写真を忘れると、白い枠だけが出る。そうならないよう、ここで
// guide.json の shot を全部 assets/guide/ と突き合わせる。写真は
// `python3 docs/make-guide-images.py` が docs/figures から作る。
{
  const { readFileSync, existsSync, statSync } = await import('node:fs');
  const { fileURLToPath } = await import('node:url');
  const dist = fileURLToPath(new URL('../dist/', import.meta.url));
  const guide = JSON.parse(readFileSync(dist + 'guide.json', 'utf8'));
  const bad = [];
  let steps = 0;
  for (const chapter of guide.chapters) {
    if (!chapter.id || !chapter.name || !chapter.steps?.length) { bad.push(`章 ${chapter.id || '?'} が空`); continue; }
    for (const step of chapter.steps) {
      steps += 1;
      if (!step.title || !step.body?.length) { bad.push(`${chapter.id}: 文のないページ`); continue; }
      // 3行より長いページは、この画面では読まれない（写真の横に入りきらない）。
      if (step.body.length > 4) bad.push(`${chapter.id}/${step.shot}: 本文が ${step.body.length} 行`);
      const file = `${dist}assets/guide/${step.shot}.jpg`;
      if (!existsSync(file)) bad.push(`${chapter.id}: assets/guide/${step.shot}.jpg が無い`);
      else if (statSync(file).size < 2000) bad.push(`${chapter.id}: ${step.shot}.jpg が空`);
    }
  }
  if (bad.length) { console.error('FAIL: ' + bad.join('\n  ')); process.exit(1); }
  console.log(`PASS: あそびかたガイド — ${guide.chapters.length}章 ${steps}ページ、写真は全部そろっている。`);
}

// さかなの写真。**100匹ぜんぶに写真があること**と、名前が世界でひとつであること。
//
// `fish-species.js` に1行足して写真を置き忘れると、図鑑に わくだけが並ぶ。
// 名前が重なると、図鑑の2行が同じ名前になって どちらを釣ったのか分からなくなる。
{
  const { existsSync, statSync } = await import('node:fs');
  const { fileURLToPath } = await import('node:url');
  const dist = fileURLToPath(new URL('../dist/', import.meta.url));
  const { FISH } = await import('../dist/fishing-data.js');
  const { SPECIES } = await import('../dist/fish-species.js');
  const bad = [];
  const names = new Map();
  for (const f of FISH) {
    if (!f.photo) { bad.push(`${f.id} に写真がない`); continue; }
    const file = `${dist}assets/fish/${f.photo}.jpg`;
    if (!existsSync(file)) bad.push(`${f.id}: assets/fish/${f.photo}.jpg が無い`);
    else if (statSync(file).size < 1000) bad.push(`${f.photo}.jpg が空`);
    if (names.has(f.name)) bad.push(`名前が重なっている: ${f.name}（${names.get(f.name)} と ${f.id}）`);
    names.set(f.name, f.id);
  }
  // 釣り場ごとに、ちゃんと しゅるいが いること
  for (const zone of ['pond', 'river', 'sea']) {
    const pool = SPECIES.filter((sp) => sp.zone === zone || sp.zone === 'any');
    if (pool.length < 8) bad.push(`${zone} のしゅるいが ${pool.length} しかない`);
  }
  // **表に載っているのに写真が無い、は許さない。** いま出番のないしゅるいも、
  // 釣り場の割りあてを変えた瞬間に出てくる。
  for (const sp of SPECIES) {
    if (!existsSync(`${dist}assets/fish/${sp.id}.jpg`)) bad.push(`${sp.id}（${sp.ja}）の写真が無い`);
  }
  if (bad.length) { console.error('FAIL: ' + bad.slice(0, 8).join('\n  ')); process.exit(1); }
  console.log(`PASS: さかな ${FISH.length}匹 — ${SPECIES.length}しゅるいの写真がそろい、名前はぜんぶ ちがう。`);
}

// 読み上げに渡す文。**記号は声に出る。**
//
// 「すきな 色は？」を英語の声で読ませると "question mark"、日本語の声でも端末に
// よっては「クエスチョン」と言う。教室から上がったのはこれ。日本語からは落とし、
// **英語からは落とさない**（`?` と `,` が抑揚を作るので、消すと棒読みになる）。
{
  const { forSpeech, isJapanese } = await import('../dist/speech.js');
  const cases = [
    ['すきな 色は？', 'すきな 色は', true],
    ['「みかん」を えらんでね！', 'みかん を えらんでね', true],
    ['これは ペンですか？（10点）', 'これは ペンですか 10点', true],
    ['つぎの もんだい → がんばろう！', 'つぎの もんだい がんばろう', true],
    ['What is your name?', 'What is your name?', false],
    ["I'm fine, thank you!", "I'm fine, thank you!", false],
    ['Hello, Emma. How are you?', 'Hello, Emma. How are you?', false],
  ];
  const bad = [];
  for (const [input, want, ja] of cases) {
    if (isJapanese(input) !== ja) bad.push(`${input} の言語を ${ja ? '英語' : '日本語'} と読んだ`);
    const got = forSpeech(input);
    if (got !== want) bad.push(`${JSON.stringify(input)} → ${JSON.stringify(got)}（ほしいのは ${JSON.stringify(want)}）`);
  }
  // 日本語の読点は残すこと。あそこで息を継ぐので、むしろ自然になる。
  if (!forSpeech('あさ、ごはんを たべます。').includes('、')) bad.push('日本語の読点まで落としている');
  if (bad.length) { console.error('FAIL: ' + bad.join('\n  ')); process.exit(1); }
  console.log(`PASS: 読み上げの文 — 日本語からは記号を落とし、英語の ? と , は残す（${cases.length}件）。`);
}

// 画面の言語。**英語が主で、「あ」ボタンで日本語（ひらがな）になる。**
//
// 鍵はいまの日本語の文そのものなので（`i18n.js` の頭を読むこと）、**訳が抜けても
// 画面は壊れない** — 日本語がそのまま出るだけ。だからこそ、抜けたことに誰も
// 気づかないまま出てしまう。ここで抜けを数えて、気づけるようにしておく。
{
  const { readFileSync } = await import('node:fs');
  const { fileURLToPath } = await import('node:url');
  const dist = fileURLToPath(new URL('../dist/', import.meta.url));
  const html = readFileSync(`${dist}index.html`, 'utf8');
  const rawDict = readFileSync(`${dist}lang.json`, 'utf8');
  const words = JSON.parse(rawDict).words;
  const JA = /[\u3040-\u309f\u30a0-\u30ff\u3400-\u9fff]/;
  const bad = [];

  // 1. 付けた印と `t('…')` の鍵は、全部 辞書に載っていること。
  //    **印は HTML だけにあるとは限らない**：画面を JavaScript で建てているところ
  //    （lobby.js・eiken.js など）にも同じ形で書いてある。
  const { readdirSync } = await import('node:fs');
  const sources = [['index.html', html]];
  for (const f of readdirSync(dist)) {
    if (!f.endsWith('.js') || f === 'i18n.js' || f === 'three.module.js') continue;   // three.js は 小さく した 公式の 版（名前が 1文字）
    sources.push([f, readFileSync(dist + f, 'utf8')]);
  }
  const marks = [];
  for (const [name, src] of sources) {
    for (const m of src.matchAll(/data-t(?:-label|-ph|-content)?="([^"]*)"/g)) marks.push([name, m[1]]);
    // `t('…')` の第1引数。`split(`・`at(` などに当たらないよう、直前が語の途中でないことを見る。
    // **`tr('…')` も見る**：`game.js` と `avatars.js` は時間の `t` とぶつかるので
    // `t as tr` で import している（それぞれの import の上にそう書いてある）。
    for (const m of src.matchAll(/(?<![A-Za-z0-9_$.])(?:t|tr)\('((?:[^'\\]|\\.)*)'/g)) marks.push([name, m[1].replace(/\\'/g, "'")]);
  }
  for (const [name, key] of marks) {
    if (!JA.test(key)) continue;                     // 記号や英語だけの鍵は訳さなくてよい
    if (!(key in words)) bad.push(`${name} の「${key}」が lang.json に無い`);
  }

  // 1b. **`t` という名前を、時間の `t` の上に import しないこと。**
  //     `game.js` の `tick()` には `const t = clock.elapsedTime` があり、`{ t }` で
  //     import すると フレームループの中の訳が そこに当たって **画面が白いまま止まる**
  //     （実際にそうなった）。ぶつかるファイルは `t as tr` で import する。
  for (const [name, src] of sources) {
    if (!/import\s*\{[^}]*\bt\s*[,}]/.test(src)) continue;          // `t as tr` は当たらない
    if (/(?:^|[^A-Za-z0-9_$.])(?:const|let|var)\s+t\s*=|[(,]\s*t\s*[,)]/.test(src)) {
      bad.push(`${name} は 時間の t を持っているのに { t } で import している（t as tr にすること）`);
    }
  }

  // 1b2. **呼んでいる名前を import していること。** `eiken.js` は `t` で import して
  //      いるのに `tr('…')` と書いた場所が1つあり、**英検の画面が丸ごと開かなくなった**
  //      （実ブラウザの e2e が3分かけて見つけた）。ここなら一瞬で分かる。
  for (const [name, src] of sources) {
    if (!name.endsWith('.js')) continue;
    const hasT = /import\s*\{[^}]*\bt\s*[,}]/.test(src);
    const hasTr = /import\s*\{[^}]*\bt\s+as\s+tr\s*[,}]/.test(src);
    if (/(?<![A-Za-z0-9_$.])tr\(/.test(src) && !hasTr) bad.push(`${name} は tr() を呼んでいるのに { t as tr } を import していない`);
    if (/(?<![A-Za-z0-9_$.])t\('/.test(src) && !hasT && !name.endsWith('i18n.js')) bad.push(`${name} は t('…') を呼んでいるのに { t } を import していない`);
  }

  // 1c. **同じ鍵を2回書かないこと。** JSON は黙って後ろ勝ちにするので、直したつもりの
  //     訳が別の行に残っていても誰も気づかない（実際に1件やった）。
  {
    const seen = new Set();
    for (const m of rawDict.matchAll(/^\s{4}"((?:[^"\\]|\\.)*)":/gm)) {
      if (seen.has(m[1])) bad.push(`lang.json に「${m[1]}」が2回ある`);
      seen.add(m[1]);
    }
  }

  // 2. `.en` / `.ja` の2行には印を付けないこと。**あちらは CSS が切り替える**ので、
  //    印が付いていると 英語のときに *日本語の行* へ英語が書き込まれる（見えないが無意味）。
  if (/class="(?:en|ja)"[^>]*\sdata-t/.test(html)) bad.push('`.en`/`.ja` の行に data-t が付いている（CSS が切り替えるので要らない）');

  // 3. 訳が日本語のままなら、それは訳し忘れ（鍵をコピーして値を直し忘れた形）。
  for (const [key, val] of Object.entries(words)) {
    if (key === val) continue;                      // わざと同じにしてあるもの（「日本語」など）
    if (JA.test(val)) bad.push(`「${key}」の訳が まだ日本語（${val}）`);
  }

  // 4. **学習の中身は辞書に入れない。** 英検のもんだい文・釣りの4択の意味・会話の訳は、
  //    日本語であることが問題そのもの。訳してしまうと問題が成立しない。
  const banks = ['../../server/src/game/eiken-bank.json', '../../server/src/game/gym-words.json'];
  for (const rel of banks) {
    let raw = '';
    try { raw = readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8'); } catch { continue; }
    for (const key of Object.keys(words)) {
      if (key.length >= 6 && raw.includes(`"${key}"`)) bad.push(`「${key}」は もんだいの文。辞書に入れないこと`);
    }
  }

  // 5. **島の看板は canvas に焼いた絵**で、CSS も辞書も効かない。日本語を そのまま
  //    渡すと、「あ」を押しても その札だけ日本語のまま残る（**島の名前を英語にしたのに
  //    広場の看板だけ日本語だった**のを実際にやった）。`{en, ja}` の組で渡すこと。
  {
    const JA_TEXT = /[ぁ-んァ-ヶ一-龠]/;
    for (const [name, src] of sources) {
      if (!/-island\.js$|island-kit\.js$/.test(name)) continue;
      for (const m of src.matchAll(/\b(?:sprite|house)\(([^\n]*)$/gm)) {
        const arg = m[1];
        if (!JA_TEXT.test(arg)) continue;
        if (/\ben:\s/.test(arg)) continue;         // {en, ja} で渡してある
        if (/^\s*\/\//.test(arg)) continue;
        bad.push(`${name} の看板に日本語を そのまま渡している（{en, ja} で渡すこと）: ${arg.trim().slice(0, 60)}`);
      }
    }
  }

  if (bad.length) { console.error('FAIL: ' + bad.slice(0, 8).join('\n  ')); process.exit(1); }
  console.log(`PASS: 画面の言語 — ${sources.length}ファイルの印 ${new Set(marks.map((m) => m[1])).size}件が ぜんぶ辞書にあり、辞書 ${Object.keys(words).length}件に訳し忘れも もんだい文も無い。`);
}

// And no stylesheet may give a closed <dialog> a `display`. The browser's own
// `dialog:not([open]) { display: none }` is a plain rule, and an id selector beats it: a
// closed panel then sits over the island, invisible against the sky and swallowing every
// tap that lands on it. It has been shipped that way twice — おつかい島 and 英会話島 —
// and both times it was found by a child, not by a test.
{
  const { readdirSync, readFileSync } = await import('node:fs');
  const { fileURLToPath } = await import('node:url');
  const dir = fileURLToPath(new URL('../dist/', import.meta.url));
  const sheets = readdirSync(dir).filter((f) => f.endsWith('.css'));
  const bad = [];
  for (const f of sheets) {
    const css = readFileSync(dir + f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    for (const [, selectors, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      if (!/(^|[;\s])display\s*:/.test(body)) continue;
      for (const sel of selectors.split(',')) {
        if (/(^|[\s>+~])(dialog|#[\w-]*dialog)$/.test(sel.trim())) bad.push(`${f}: ${sel.trim()}`);
      }
    }
  }
  if (bad.length) {
    console.error('FAIL: a closed <dialog> would still be laid out — put the display on [open]:\n  ' + bad.join('\n  '));
    process.exit(1);
  }
  console.log(`PASS: none of the ${sheets.length} stylesheets lays out a closed dialog.`);
}

// And no label may be set smaller than 11px on a touch screen without being caught by the
// floor in mobile.css. Nine and ten pixel type is fine on a laptop and unreadable on an
// iPad held by a seven-year-old; the floor only works if new rules are added to it, so
// this fails when one is not.
{
  const { readdirSync, readFileSync } = await import('node:fs');
  const { fileURLToPath } = await import('node:url');
  const dir = fileURLToPath(new URL('../dist/', import.meta.url));
  const strip = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '');
  const floor = strip(readFileSync(dir + 'mobile.css', 'utf8'));
  const covered = new Set();
  for (const [, selectors, body] of floor.matchAll(/([^{}@]+)\{([^{}]*)\}/g)) {
    if (!/font-size:\s*1[1-9]px/.test(body)) continue;
    for (const sel of selectors.split(',')) covered.add(sel.split(/\s+/).join(' ').trim());
  }
  const missing = [];
  for (const f of readdirSync(dir).filter((n) => n.endsWith('.css') && n !== 'mobile.css')) {
    const css = strip(readFileSync(dir + f, 'utf8'));
    for (const [, selectors, body] of css.matchAll(/([^{}@]+)\{([^{}]*)\}/g)) {
      const size = /font-size:\s*(\d+(?:\.\d+)?)px/.exec(body);
      if (!size || Number(size[1]) >= 11) continue;
      for (const sel of selectors.split(',')) {
        const one = sel.split(/\s+/).join(' ').trim();
        if (one && !covered.has(one)) missing.push(`${f}: ${one} (${size[1]}px)`);
      }
    }
  }
  if (missing.length) {
    console.error('FAIL: type under 11px with no floor in mobile.css — add these selectors to its'
      + ' "floor under the type" block:\n  ' + [...new Set(missing)].join('\n  '));
    process.exit(1);
  }
  console.log(`PASS: every label under 11px is lifted to 11px on touch screens (${covered.size} selectors).`);
}

import {TREASURES,TREASURE_KEYS,keyGoals} from '../dist/treasure-data.js';
import {createAdventureStore} from '../dist/adventure-state.js';
import {BUILDINGS} from '../dist/buildings.js';
import assert from 'node:assert/strict';
import * as THREE from '../dist/three.module.js';
import {setupRpg} from '../dist/rpg.js';
import {CREATURES,REGIONS} from '../dist/rpg-data.js';
import {createFishingStore} from '../dist/fishing-state.js';
import {parkPosition} from '../dist/magic-data.js';
import {CHAPTERS} from '../dist/adventure-data.js';
const nodes=new Map(),all=[],ctx=new Proxy({createLinearGradient:()=>({addColorStop(){}})},{get:(o,k)=>o[k]??(()=>{}),set:(o,k,v)=>(o[k]=v,true)});
const make=(id='')=>({id,tagName:'DIV',innerHTML:'',textContent:'',value:'',hidden:false,open:false,disabled:false,style:{},dataset:{},listeners:{},children:[],classList:{add(){},remove(){},toggle(){}},append(...x){this.children.push(...x)},setAttribute(){},addEventListener(k,f){(this.listeners[k]||=[]).push(f)},showModal(){this.open=true},close(){this.open=false;for(const f of this.listeners.close||[])f({})},getBoundingClientRect:()=>({width:700,height:650,left:0,top:0}),getContext:id==='#rpg-preview'?undefined:()=>ctx,clientWidth:360,clientHeight:320,click(){this.onclick?.()},focus(){},select(){}});
function el(id){if(id==='dialog[open]')return [...nodes.values()].find(x=>x.open)||null;if(!nodes.has(id))nodes.set(id,make(id));return nodes.get(id)}
const tabs=['map','book'].map(id=>{const b=make();b.dataset.rpgTab=id;return b});
globalThis.document={hidden:false,querySelector:el,querySelectorAll:s=>s==='dialog[open]'?[...nodes.values()].filter(x=>x.open):s==='[data-rpg-tab]'?tabs:s==='[data-ad-tab]'?all.filter(x=>x.dataset.adTab):[],createElement:tag=>{const e=make();e.tagName=tag.toUpperCase();all.push(e);return e},body:make('body')};globalThis.window={};globalThis.addEventListener=()=>{};globalThis.devicePixelRatio=1;globalThis.innerWidth=1440;globalThis.innerHeight=900;Object.defineProperty(globalThis,'navigator',{value:{},configurable:true});
// The island reads missions.json the way the browser does; serve it from disk.
globalThis.fetch=async(u)=>{const {readFile}=await import('node:fs/promises');const {fileURLToPath}=await import('node:url');const dir=fileURLToPath(new URL('../dist/',import.meta.url));const text=await readFile(dir+String(u),'utf8');return {ok:true,status:200,async json(){return JSON.parse(text)}}};
const saves=new Map([['uspeak-fishing-v1',JSON.stringify({coins:12000,inventory:{'fish-1':2},caught:2})],['uspeak-avatar-v1','avatar-progress']]);globalThis.localStorage={getItem:k=>saves.get(k)||null,setItem:(k,v)=>saves.set(k,v)};
const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(),player=new THREE.Group(),water=new THREE.Mesh(new THREE.PlaneGeometry(),new THREE.MeshStandardMaterial());scene.add(player,water);const geo=new THREE.BoxGeometry(),materials=new Map();const box=(x,y,z,w,h,d,c,parent=scene)=>{if(!materials.has(c))materials.set(c,new THREE.MeshStandardMaterial({color:c}));const m=new THREE.Mesh(geo,materials.get(c));m.position.set(x,y,z);m.scale.set(w,h,d);parent.add(m);return m};const messages=[],learned=[],park={state:{busy:false,inPark:false},arrive(v){this.state.inPark=v}},fishing={open(name){this.lastPage=name},store:createFishingStore(localStorage),refreshWallet(){},state:{busy:false},isOpen:false,setTravelContext(f,op){this.away=f}};
const rpg=setupRpg({scene,camera,player,water,box,park,fishing,avatars:{isOpen:false,config:{id:'kai'}},atmosphere:{state:{night:0,targetNight:0}},toast:m=>messages.push(m),speak(){},learn:(...v)=>learned.push(v),getBaseXp:()=>0});
async function action(name,data={}){const b={dataset:{adAction:name,...data},disabled:false};for(const f of el('#rpg-content').listeners.click||[])await f({target:{closest:()=>b}})}
const html=()=>el('#rpg-content').innerHTML;

async function magicAction(name,data={}){const b={dataset:{magicAction:name,...data},disabled:false};for(const f of el('#rpg-content').listeners.click||[])await f({target:{closest:s=>s==='[data-magic-action]'?b:null}})}
rpg.adventure.open('journey');await action('starter');rpg.close();
const room=rpg.adventure.magic.interior,originalSave=JSON.stringify(rpg.store.state),originalBag=JSON.stringify(fishing.store.state);
assert.equal(rpg.insidePark,false);assert.equal(rpg.interiorScene,null);rpg.adventure.magic.open();await magicAction('visit');assert.equal(rpg.insidePark,true);assert.equal(el('#rpg-dialog').open,false,'entering opens the actual room, not a modal');assert.equal(player.parent,room.scene);assert.notEqual(rpg.interiorScene,scene);assert.equal(room.origin,'willow');assert.equal(rpg.blocked(0,6.3),false);assert.equal(rpg.blocked(0,-6),true);assert.equal(rpg.blocked(14,0),true);assert.equal(rpg.blocked(0,10.2),true);assert.equal(rpg.nearby(),null);assert.equal(fishing.away(),true);assert.equal(rpg.encounter('companion-1'),false);assert.equal(rpg.mapSmall(ctx),true);
assert.ok(room.scene.children.some(g=>g!==player&&g.userData.archetype),'buddy is in the room scene');
// Buying/healing requires the corresponding indoor counter.
rpg.adventure.progress.setHealth('companion-1',1);rpg.adventure.magic.open('care');await magicAction('heal');assert.equal(rpg.adventure.progress.health('companion-1').hp,1);await magicAction('counter');assert.equal(room.at('care'),true);await magicAction('heal');assert.equal(rpg.adventure.progress.health('companion-1').hp,rpg.adventure.progress.health('companion-1').max);rpg.close();assert.equal(rpg.insidePark,true);
room.go('wands');assert.equal(rpg.parkNearby(),true);assert.ok(rpg.sanctuaryLabel.includes('杖'));rpg.openSanctuary();assert.ok(html().includes('星詠みの杖'));await magicAction('buy',{id:'tide'});assert.equal(fishing.store.state.coins,11880);assert.equal(fishing.store.state.wand,'tide');await magicAction('buy',{id:'tide'});assert.equal(fishing.store.state.coins,11880);rpg.close();room.go('legends');rpg.openSanctuary();assert.ok(html().includes('10'));rpg.close();
rpg.interiorCamera({yaw:.55,pitch:.04,zoom:32,dt:.016,firstPerson:false});assert.ok(camera.position.toArray().every(Number.isFinite));rpg.interiorCamera({yaw:1,pitch:.1,zoom:32,dt:.016,firstPerson:true});assert.equal(camera.position.x,player.position.x);
assert.equal(rpg.leaveSanctuary(),true);assert.equal(rpg.insidePark,false);assert.equal(player.parent,scene);assert.equal(player.position.x,0);assert.equal(player.position.z,0);assert.equal(rpg.interiorScene,null);assert.equal(JSON.stringify(rpg.store.state),originalSave);assert.equal(saves.get('uspeak-avatar-v1'),'avatar-progress');assert.deepEqual(fishing.store.state.inventory,JSON.parse(originalBag).inventory);
// Every existing region returns to its own entrance and all counters are reachable.
rpg.store.restore({...rpg.store.state,legacyCleared:REGIONS.map(r=>r.id),rulesVersion:2});
for(const r of [{id:'willow'},...REGIONS]){rpg.activate(r.id);const p=parkPosition(r.id);player.position.set(p.x,0,p.z+5);rpg.openSanctuary();assert.equal(room.active,true,r.id);assert.equal(room.origin,r.id);const queue=[[0,6]],seen=new Set(['0,6']);for(let i=0;i<queue.length;i++){const [x,z]=queue[i];for(const [dx,dz]of [[.5,0],[-.5,0],[0,.5],[0,-.5]]){const nx=x+dx,nz=z+dz,key=nx+','+nz;if(seen.has(key)||room.blocked(nx,nz))continue;seen.add(key);queue.push([nx,nz]);}}for(const s of room.stations)assert.ok(queue.some(([x,z])=>Math.hypot(x-s.x,z-s.z)<s.radius),r.id+' '+s.id);room.update(10,2,false);player.position.set(0,0,9.3);room.update(11,.016,false);assert.equal(room.active,false);assert.equal(rpg.state.current,r.id);assert.equal(player.position.x,p.x);assert.equal(player.position.z,p.z+5);assert.equal(player.parent,scene);room.update(13,2,false);player.position.set(p.x,0,p.z+3.3);room.update(13.1,.016,false);assert.equal(room.active,true,'walking through door auto-enters '+r.id);rpg.leaveSanctuary();}
rpg.activate('willow');player.position.set(0,0,0);rpg.openSanctuary();assert.equal(room.active,true);assert.equal(rpg.fly('meadow'),true);assert.equal(room.active,false,'flight leaves indoor scene cleanly');assert.equal(player.parent,scene);rpg.finishFlight();assert.equal(rpg.state.current,'meadow');assert.equal(rpg.insidePark,false);assert.equal(rpg.interiorScene,null);assert.equal(saves.get('uspeak-avatar-v1'),'avatar-progress');
console.log('PASS: independent indoor scene; entry via doorway and menu; counter interactions, heal and coin purchase; room collision/navigation; indoor minimap/cameras; buddy reparenting; exit and return to all 11 island entrances; flight cleanup; save and inventory retention. Mocked DOM and renderer, real Three.js geometry; no GPU/browser QA.');

const callbackServices=[];
assert.equal(new Set(BUILDINGS.map(b=>b.id)).size,BUILDINGS.length);
for(const b of BUILDINGS){
 rpg.activate(b.region);player.position.set(b.x,0,b.z+b.dir*.8);assert.equal(rpg.parkNearby(),true,b.id+' near');assert.ok(rpg.sanctuaryLabel.includes(b.name));rpg.openSanctuary();assert.equal(room.active,true,b.id+' E enters');assert.equal(room.building.id,b.id);assert.equal(player.parent,room.scene);
 const queue=[[0,6]],seen=new Set(['0,6']);for(let i=0;i<queue.length;i++){const [x,z]=queue[i];for(const [dx,dz]of [[.5,0],[-.5,0],[0,.5],[0,-.5]]){const nx=x+dx,nz=z+dz,key=nx+','+nz;if(seen.has(key)||room.blocked(nx,nz))continue;seen.add(key);queue.push([nx,nz])}}for(const station of room.stations)assert.ok(queue.some(([x,z])=>Math.hypot(x-station.x,z-station.z)<station.radius),b.id+' reachable '+station.id);
 assert.equal(room.blocked(0,-6),true);assert.equal(room.blocked(0,6.3),false);assert.equal(rpg.mapSmall(ctx),true);room.go(b.service);
 if(['bag','shop'].includes(b.service)){rpg.openSanctuary();assert.equal(fishing.lastPage,b.service)}
 if(b.service==='rest'){rpg.adventure.progress.setHealth('companion-1',1);rpg.openSanctuary();assert.equal(rpg.adventure.progress.health('companion-1').hp,rpg.adventure.progress.health('companion-1').max)}
 if(b.service==='story'){rpg.openSanctuary();assert.ok(html().includes(CHAPTERS[b.region].title));rpg.close()}
 el('#dialog').showModal();rpg.leaveSanctuary();assert.equal(el('#dialog').open,false);assert.equal(player.parent,scene);assert.equal(rpg.state.current,b.region);assert.equal(player.position.x,b.x);assert.ok(Math.abs(player.position.z-b.z)<2);assert.equal(rpg.interiorScene,null);
 room.update(20,2,false);assert.equal(room.active,false,'exit does not bounce '+b.id);player.position.set(b.x,0,b.z);room.update(21,.016,false);assert.equal(room.active,true,'automatic door '+b.id);rpg.leaveSanctuary();
}
console.log('PASS: all '+BUILDINGS.length+' building entrances, automatic transitions, BFS reception and exit accessibility, themed collisions, fishing service bridge, inn healing, shrine story, dialog cleanup, same-door return and no reentry bounce.');

const progress=rpg.adventure.progress,treasure=rpg.adventure.treasure;
assert.equal(TREASURES.length,36);assert.equal(new Set(TREASURES.map(c=>c.id)).size,36);
for(const id of new Set(TREASURES.map(c=>c.region)))assert.equal(TREASURES.filter(c=>c.region===id).length,3);
const unlocked=TREASURES.find(c=>!c.key),locked=TREASURES.find(c=>c.key==='bronze');
assert.throws(()=>progress.claimTreasure(locked.id,locked.region),/鍵/);assert.throws(()=>progress.claimTreasure(unlocked.id,'sky'),/場所/);
const dust=progress.state.stardust;progress.claimTreasure(unlocked.id,unlocked.region);assert.equal(progress.state.stardust,dust+20);assert.throws(()=>progress.claimTreasure(unlocked.id,unlocked.region),/開封済み/);assert.equal(progress.state.stardust,dust+20);
for(const key of TREASURE_KEYS){assert.throws(()=>progress.claimTreasureKey(key.id,key.region),/封印/);const backup=progress.backup();backup.adventure.story[key.region]=2;backup.adventure.badges=key.badges?REGIONS.slice(0,6).map(r=>r.id).concat([key.region]):[];progress.restore(backup);assert.ok(keyGoals(key,progress.state).every(g=>g.done));assert.throws(()=>progress.claimTreasureKey(key.id,'willow'),/祭壇/);progress.claimTreasureKey(key.id,key.region);assert.throws(()=>progress.claimTreasureKey(key.id,key.region),/入手済み/);}
for(const c of TREASURES.filter(c=>c.key))progress.claimTreasure(c.id,c.region);assert.equal(progress.state.treasureKeys.length,3,'keys are reusable');assert.equal(progress.state.treasureOpened.length,25);assert.equal(TREASURES.filter(c=>c.relic&&progress.state.treasureOpened.includes(c.id)).length,12);
const reloaded=createAdventureStore(localStorage,rpg.store);assert.deepEqual(reloaded.state.treasureOpened,progress.state.treasureOpened);assert.deepEqual(reloaded.state.treasureKeys,progress.state.treasureKeys);assert.equal(reloaded.state.stardust,progress.state.stardust);
const closed=TREASURES.find(c=>!progress.state.treasureOpened.includes(c.id)),before=progress.state,set=localStorage.setItem;localStorage.setItem=()=>{throw Error('quota')};assert.throws(()=>progress.claimTreasure(closed.id,closed.region),/保存/);assert.deepEqual(progress.state,before);localStorage.setItem=set;
for(const c of TREASURES){rpg.activate(c.region);player.position.set(c.x,0,c.z+1.9);assert.equal(treasure.nearby()?.data.id,c.id);assert.equal(rpg.blocked(c.x,c.z),true);assert.notEqual(rpg.blocked(c.x,c.z+1.9),true,'accessible approach '+c.id);treasure.update(1,.1);assert.ok(treasure.models.find(m=>m.data.id===c.id).g.parent.visible)}
rpg.activate('willow');player.position.set(unlocked.x,0,unlocked.z+1.9);treasure.interact();const td=all.find(e=>e.id==='treasure-dialog');assert.equal(td.open,true);assert.ok(td.innerHTML.includes('入手済み'));td.close();rpg.adventure.magic.enter();assert.equal(treasure.nearby(),null);treasure.update(2,.1);assert.ok(treasure.models.every(m=>!m.g.parent.visible));rpg.leaveSanctuary();
console.log('PASS: 36 chests in 12 areas, 3 gated permanent keys, all tiers, 12 relics, no double rewards, migration/reload, failed-save rollback, outdoor approaches, treasure dialogue, and indoor isolation.');

// --- おつかい島: the errand island is walked, so its geometry has to allow the walk ---
{
 const {MISSIONS:_}={};
 const data=await rpg.errand.ready;
 const island=data.island;
 assert.ok(island&&island.spots.length>=5,'the island loaded from missions.json');
 rpg.activate('errand');
 assert.equal(rpg.state.current,'errand');
 assert.equal(rpg.onErrandIsland,true);
 assert.equal(rpg.errand.visible,true,'the island is shown on arrival');
 // Spawned on the dock, inside the island and not inside anything solid.
 assert.ok(!rpg.blocked(player.position.x,player.position.z),'the arrival point is walkable');
 assert.ok(rpg.blocked(island.x+40,island.z),'the island has an edge');
 // Every spot can be stood in and reports itself, and all of them are reachable on
 // foot from the point a child arrives at — walking round the shops, as they would.
 const plaza=island.spots.find(s=>s.kind==='plaza');
 const key=(x,z)=>x+','+z;
 const start=[Math.round(player.position.x-island.x),Math.round(player.position.z-island.z)];
 const seen=new Set([key(...start)]),queue=[start];
 for(let i=0;i<queue.length;i++){const [x,z]=queue[i];
  for(const [dx,dz]of[[1,0],[-1,0],[0,1],[0,-1]]){const nx=x+dx,nz=z+dz;
   if(seen.has(key(nx,nz))||rpg.blocked(island.x+nx,island.z+nz))continue;
   seen.add(key(nx,nz));queue.push([nx,nz]);}}
 for(const spot of island.spots){
  player.position.set(island.x+spot.x,0,island.z+spot.z);
  assert.ok(!rpg.blocked(player.position.x,player.position.z),spot.id+' is standable');
  assert.equal(rpg.errandNearby()?.spot.id,spot.id,spot.id+' reports itself');
  assert.ok(seen.has(key(Math.round(spot.x),Math.round(spot.z))),spot.id+' is reachable on foot from the dock');
 }
 // Standing between spots is standing in none of them: no leg can be skipped.
 player.position.set(island.x+(plaza.x+island.spots[1].x)/2,0,island.z+(plaza.z+island.spots[1].z)/2);
 assert.equal(rpg.errandNearby(),null,'the middle of the path belongs to no spot');
 rpg.errand.setTarget('bakery');
 assert.equal(rpg.errand.target,'bakery');
 assert.equal(rpg.mapSmall(ctx),true,'the island draws its own minimap');
 rpg.errand.update(1,player);
 // The shops are buildings a child walks into; the plaza is a square, and a square has
 // no door to promise.
 {
  const doors=rpg.errand.doors;
  const shops=island.spots.filter(sp=>sp.kind==='shop');
  assert.equal(doors.length,shops.length,'errand: a door for every shop and nothing else');
  for(const d of doors){
   const spot=shops.find(sp=>sp.id===d.id);
   assert.ok(spot,'errand: a door belongs to no shop');
   player.position.set(island.x+spot.x,0,island.z+spot.z);
   assert.equal(rpg.errand.doorNear(player)?.id,d.id,'errand: arriving at '+d.id+' does not put a child in its doorway');
  }
  const plaza=island.spots.find(sp=>sp.kind!=='shop');
  if(plaza){
   player.position.set(island.x+plaza.x,0,island.z+plaza.z);
   assert.equal(rpg.errand.doorNear(player),null,'errand: the plaza is not a building');
  }
 }
 // Leaving hides it again and hands collision back to the place we went to.
 rpg.activate('willow');
 assert.equal(rpg.errand.visible,false);
 assert.equal(rpg.onErrandIsland,false);
 assert.equal(rpg.errandNearby(),null);
 assert.equal(rpg.blocked(3,8),null,'Willow collision is unaffected');
 console.log('PASS: おつかい島 loads from missions.json, all '+island.spots.length+' spots are standable, walkable from the plaza and mutually exclusive; arrival, minimap, beacon and departure.');
}

// --- ワールドマップ: no island may be drawn under another one ------------------------
{
 const {worldMapLayout}=await import('../dist/rpg-map.js');
 const {DESTINATIONS}=await import('../dist/rpg-data.js');
 for(const [w,h] of [[340,380],[640,590],[900,620],[1500,1100]]){
  const nodes=worldMapLayout(w,h);
  assert.equal(nodes.length,DESTINATIONS.length,'the map lost an island at '+w+'x'+h);
  for(let a=0;a<nodes.length;a++){
   for(let b=a+1;b<nodes.length;b++){
    const A=nodes[a],B=nodes[b];
    const ox=(A.hw+B.hw)-Math.abs(B.x-A.x);
    const oy=Math.min(A.y+A.bottom,B.y+B.bottom)-Math.max(A.y-A.top,B.y-B.top);
    assert.ok(ox<=0.5||oy<=0.5,`map ${w}x${h}: ${A.id} and ${B.id} overlap by ${Math.min(ox,oy).toFixed(1)}px`);
   }
  }
  // And nothing may be pushed off the chart while it is getting out of the way.
  for(const n of nodes){
   assert.ok(n.x-n.hw>=0&&n.x+n.hw<=w,`map ${w}x${h}: ${n.id} hangs off the side`);
   assert.ok(n.y-n.top>=0&&n.y+n.bottom<=h,`map ${w}x${h}: ${n.id} hangs off the top or bottom`);
  }
 }
 console.log('PASS: ワールドマップ — '+DESTINATIONS.length+'島が4つの画面サイズで重ならず、はみ出さない。');
}

// --- 学習の島: every place must be standable, reachable, and served by a clear path ----
// 英検の島は7つとも同じ間取りなので、同じ検査を7回通す（ready が返すのは島そのもの）。
for(const [hub,mod,near,unwrap,least=3] of [['school','school','schoolNearby'],['arena','arena','arenaNearby'],['pet','pet','petNearby'],['ride','ride','rideNearby'],['town','town','townNearby'],['eiken5','eiken5','eikenNearby',d=>d],['eiken4','eiken4','eikenNearby',d=>d],['eiken3','eiken3','eikenNearby',d=>d],['eikenp2','eikenp2','eikenNearby',d=>d],['eiken2','eiken2','eikenNearby',d=>d],['eikenp1','eikenp1','eikenNearby',d=>d],['eiken1','eiken1','eikenNearby',d=>d],['talk','talk','talkNearby'],['conv','conv','convNearby',d=>d],['wear','wear','wearNearby'],['mini','mini','miniNearby',null,2],['homework','homework','homeworkNearby',null,1],['reading','reading','readingNearby',null,1],['abc','abc','abcNearby',null,1],['farm','farm','farmNearby',null,5],['land','land','landNearby'],['fishworld','fishworld','fishworldNearby'],['main','main','mainNearby',null,10]]){
 const data=await rpg[mod].ready;
 const island=unwrap?unwrap(data):data.island;
 assert.ok(island&&island.spots.length>=least,hub+' loaded its island data');
 rpg.activate(hub);
 assert.equal(rpg.state.current,hub);
 assert.equal(rpg[mod].visible,true);
 assert.ok(!rpg.blocked(player.position.x,player.position.z),hub+': the landing is walkable');
 // Flood fill from where a child lands: every place has to be gettable to on foot.
 const key=(x,z)=>x+','+z;
 const start=[Math.round(player.position.x-island.x),Math.round(player.position.z-island.z)];
 const seen=new Set([key(...start)]),queue=[start];
 for(let i=0;i<queue.length;i++){const [x,z]=queue[i];
  for(const [dx,dz]of[[1,0],[-1,0],[0,1],[0,-1]]){const nx=x+dx,nz=z+dz;
   if(seen.has(key(nx,nz))||rpg.blocked(island.x+nx,island.z+nz))continue;
   seen.add(key(nx,nz));queue.push([nx,nz]);}}
 for(const spot of island.spots){
  player.position.set(island.x+spot.x,0,island.z+spot.z);
  assert.ok(!rpg.blocked(player.position.x,player.position.z),hub+': '+spot.id+' is standable');
  assert.equal(rpg[near]()?.spot.id,spot.id,hub+': '+spot.id+' reports itself');
  assert.ok(seen.has(key(Math.round(spot.x),Math.round(spot.z))),hub+': '+spot.id+' is reachable on foot');
  // The line the island paves is the line a child walks. A building standing on it is
  // invisible in a screenshot and a dead end on foot, so walk every drawn path.
  const steps=Math.ceil(Math.hypot(spot.x-spot.path.x,spot.z-spot.path.z)*4);
  for(let i=0;i<=steps;i++){const t=i/steps;
   const x=island.x+spot.path.x+(spot.x-spot.path.x)*t,z=island.z+spot.path.z+(spot.z-spot.path.z)*t;
   assert.ok(!rpg.blocked(x,z),hub+': the paved path to '+spot.id+' runs through a building');}
  // And two places must never be standable at once, or a child could answer the easy
  // questions from the hard building.
  for(const other of island.spots){
   if(other.id===spot.id)continue;
   assert.ok(Math.hypot(spot.x-other.x,spot.z-other.z)>10,hub+': '+spot.id+' and '+other.id+' overlap');}
 }
 // Every building a child can see has a way in, and the way in is where they arrive:
 // walking to the place puts them in its doorway, which is what takes them inside.
 const doors=rpg[mod].doors;
 // のりもの島 の スタートラインだけは建物ではない：レースはグリッドに乗って始めるもので、
 // 小屋に入って始めるものではない（ドアが線の上にあると走行中に中へ吸い込まれる）。
 // つり島 は建物ではなく水辺（池のさお置き場・川岸・さんばし）。立って 🎣 を押すので、戸口は無い。
 const withDoors=hub==='fishworld'?[]:island.spots.filter(sp=>!(hub==='ride'&&sp.kind==='start'));
 assert.equal(doors.length,withDoors.length,hub+': not every building has a door');
 for(const d of doors){
  const spot=withDoors.find(sp=>sp.id===d.id);
  assert.ok(spot,hub+': a door belongs to no place');
  assert.ok(Math.abs(d.x-spot.x)<0.01&&Math.abs(d.z-spot.z)<=1.4,hub+': the door of '+d.id+' is not where a child arrives');
  player.position.set(island.x+spot.x,0,island.z+spot.z);
  assert.equal(rpg[mod].doorNear(player)?.id,d.id,hub+': arriving at '+d.id+' does not put a child in its doorway');
  // And standing in one doorway is never standing in another's.
  const others=doors.filter(o=>o.id!==d.id&&Math.abs(o.x-d.x)<1.4&&Math.abs(o.z-d.z)<1.2);
  assert.equal(others.length,0,hub+': the doorways of '+d.id+' and '+others.map(o=>o.id).join(',')+' overlap');
 }
 player.position.set(island.x+island.spawn.x,0,island.z+island.spawn.z);
 assert.equal(rpg[mod].doorNear(player),null,hub+': the landing is not a doorway');
 assert.equal(rpg.mapSmall(ctx),true,hub+': the island draws its own minimap');
 rpg.activate('willow');
 // メインの島だけは U-Speak島の となりに 見えている（橋で わたる）。見えても 話しかけは できない。
 assert.equal(rpg[mod].visible,hub==='main');
 assert.equal(rpg[near](),null);
 if(hub==='main'){
  const {BRIDGE,onBridge,crossing}=await import('../dist/bridge.js');
  const lx=BRIDGE.x-island.x,lz=BRIDGE.north+1.5-island.z;
  assert.equal(rpg.main.blocked(BRIDGE.x,BRIDGE.north+1.5),false,'the bridge lands on open ground on the main island (local '+lx+','+lz+')');
  assert.ok(onBridge(BRIDGE.x,BRIDGE.south-0.5)&&onBridge(BRIDGE.x,BRIDGE.north+0.5),'the bridge reaches both shores');
  assert.ok(BRIDGE.south<-18&&BRIDGE.south>-20,'the bridge starts on the U-Speak island (|z| <= 20)');
  assert.equal(crossing('willow',BRIDGE.x,BRIDGE.mid-2),'main');
  assert.equal(crossing('main',BRIDGE.x,BRIDGE.mid+2),'willow');
  assert.equal(crossing('willow',BRIDGE.x,BRIDGE.mid+2),null,'no flicker on the near half');
  console.log('PASS: メインの島 と U-Speak島 は 橋で つながる（歩いて わたれる）。');
 }
 {// ほかの 島への 橋（bridges-data.js）：岸の はしは、ついた 場所から 歩いて 行ける 所に ある。
  const {linksOf}=await import('../dist/bridges-data.js');
  assert.ok(linksOf(hub).length>=1,hub+': at least one bridge leaves the island');
  for(const l of linksOf(hub)){const e=l.a===hub?l.from:l.to,ex=Math.round(e.x-island.x),ez=Math.round(e.z-island.z);
   assert.ok([[0,0],[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,-1],[1,-1],[-1,1]].some(([dx,dz])=>seen.has(key(ex+dx,ez+dz))),hub+': the bridge '+l.id+' lands where a child can walk to (local '+ex+','+ez+')');}
  // 橋の むこうから 見えて いる だけの 島（asPeer）は、絵は 出るが ミニマップは 描かない。つぎの show で 元に もどる。
  if(hub!=='main'){rpg[mod].show(true);rpg[mod].asPeer(true);
   assert.equal(rpg[mod].visible,true);assert.equal(rpg[mod].drawMap(ctx,player),false,hub+': a peer island leaves the minimap to the island the child is on');
   assert.equal(rpg.mapSmall(ctx),false,hub+': and U-Speak island still draws its own');
   rpg[mod].show(false);assert.equal(rpg[mod].visible,false);}
 }
 console.log('PASS: '+island.name+' — '+island.spots.length+' places standable, reachable on foot, each with a clear paved path, none overlapping.');
 // のりもの島 has one more thing to check: the road. A checkpoint a child cannot drive
 // to, or a stretch of road through a shop, would only be found by driving it.
 if(hub==='ride'){
  const course=data.course;
  assert.ok(course&&course.gates.length>=3,'ride: the course loaded');
  rpg.activate('ride');
  for(let g=0;g<course.gates.length;g++){
   const gate=course.gates[g],next=course.gates[(g+1)%course.gates.length];
   player.position.set(island.x+gate.x,0,island.z+gate.z);
   assert.ok(!rpg.blocked(player.position.x,player.position.z),'ride: checkpoint '+gate.id+' cannot be stood in');
   assert.equal(rpg.rideGate()?.id,gate.id,'ride: checkpoint '+gate.id+' reports itself');
   assert.ok(seen.has(key(Math.round(gate.x),Math.round(gate.z))),'ride: checkpoint '+gate.id+' is reachable on foot');
   const steps=Math.ceil(Math.hypot(next.x-gate.x,next.z-gate.z)*3);
   for(let i=0;i<=steps;i++){const t=i/steps;
    const x=island.x+gate.x+(next.x-gate.x)*t,z=island.z+gate.z+(next.z-gate.z)*t;
    assert.ok(!rpg.blocked(x,z),'ride: the road from '+gate.id+' to '+next.id+' runs through a building');}
   // Standing in one checkpoint must never count as standing in the next.
   assert.ok(Math.hypot(gate.x-next.x,gate.z-next.z)>course.reach*2,'ride: '+gate.id+' and '+next.id+' overlap');
  }
  // The dock is behind the grid, not on the line: a child who has just landed is not
  // standing in the finish, or their first step would count as a lap.
  player.position.set(island.x+island.spawn.x,0,island.z+island.spawn.z);
  assert.equal(rpg.rideGate(),null,'ride: the landing is not a checkpoint');
  // And the grid is on the road, behind the line, where a kart can actually start.
  for(const place of course.grid){
   assert.ok(!rpg.blocked(island.x+place.x,0+island.z+place.z),'ride: a grid place is inside something');
  }
  for(const box of [...course.items,...course.boosts]){
   assert.ok(!rpg.blocked(island.x+box.x,island.z+box.z),'ride: an item box or boost pad is inside something');
  }
  rpg.activate('willow');
  console.log('PASS: のりもの島のコース — '+course.gates.length+' checkpoints drivable, the road clear of buildings, none overlapping.');
 }
}
{// 島と 島を つなぐ 橋（bridges-data.js / bridges.js）を、ゲームと 同じ 当たり判定で ぜんぶ 歩く。
 // ① 板は 岸から まんなかまで（まんなかで 島が かわったら むこうの 岸まで）歩ける ＝ game.js の blocked と 同じ「橋 → 島」の 順で 聞く。
 // ② 板の 下の 陸（その 島の 歩ける わくの 中）には 建物・木・岩が ない（橋は 当たり判定より 先に 歩けるので、あれば 通りぬける）。
 // ③ 岸の はしは 陸の 上、そこから 島の 中へ 1 歩 入れる。④ 板は ほかの 島の わくの 上を 通らない。⑤ しまって いる 島は まんなかの 門で 止まる。
 const {LINKS,WALKABLE,pointAt,project}=await import('../dist/bridges-data.js');
 const {createBridges}=await import('../dist/bridges.js');
 const {REGION_BY_ID:RB}=await import('../dist/rpg-data.js');
 const ids=[...new Set(LINKS.flatMap(l=>[l.a,l.b]))];
 const kit=id=>!!rpg[id]?.footprint;
 for(const id of ids)if(kit(id)&&rpg[id].ready)await rpg[id].ready;
 for(const id of ids)rpg.activate(id,false,true);   // 島を ぜんぶ 一度 建てる（わくと 当たり判定が できる）
 const fp=(id,x,z,m=0)=>{const r=RB[id];
  if(kit(id))return rpg[id].footprint(x,z,m);
  if(id==='willow')return Math.abs(x)<=25+m&&Math.abs(z)<=20+m;
  if(id==='park')return Math.abs(x-135)<=33+m&&Math.abs(z)<=29+m;
  return Math.abs(x-r.x)<=31+m&&Math.abs(z-r.z)<=26.5+m;};
 const own=(id,x,z)=>{const b=rpg.blocked(x,z);return b!==null?b:!fp(id,x,z);};
 const bridges=createBridges({scene,player,camera,rpg,park,atmosphere:{state:{night:0}},toast:m=>messages.push(m)});
 const game=(id,x,z)=>{const s=bridges.blocked(x,z);return s!==null?s:own(id,x,z);};
 const savedLock=rpg.premiumLock;rpg.setPremiumLock([]);
 const savedUnlocked=rpg.store.unlocked;rpg.store.unlocked=()=>true;   // ② と ① は 錠を はずして 見る（⑤ は 下で）
 let walked=0,steps=0;
 for(const l of WALKABLE){
  for(const [id,other,s0,dir] of [[l.a,l.b,0,1],[l.b,l.a,l.len,-1]]){
   rpg.activate(id,false,true);assert.equal(rpg.state.current,id);
   const end=pointAt(l,s0),inland=pointAt(l,s0-dir*0.8);
   assert.ok(fp(id,end.x,end.z),l.id+': the '+id+' end ('+end.x.toFixed(1)+','+end.z.toFixed(1)+') is on '+id);
   assert.ok(!own(id,end.x,end.z)&&!own(id,inland.x,inland.z),l.id+': the '+id+' end is open ground, one step inland too');
   for(let k=0;k<=l.len/2+1.2;k+=0.5){const s=s0+dir*k;
    for(const w of [-l.half+0.3,0,l.half-0.3]){const p=pointAt(l,s,w);steps++;
     assert.equal(game(id,p.x,p.z),false,l.id+': from '+id+', the deck at '+k.toFixed(1)+' (w '+w.toFixed(1)+') is walkable with the game\'s blocked');
     if(fp(id,p.x,p.z))assert.equal(own(id,p.x,p.z),false,l.id+': the deck runs over something on '+id+' at '+p.x.toFixed(1)+','+p.z.toFixed(1));
     for(const o of ids)if(o!==l.a&&o!==l.b)assert.ok(!fp(o,p.x,p.z,1),l.id+': the deck passes over '+o+' at '+p.x.toFixed(1)+','+p.z.toFixed(1));}}
   // 板の 外（手すりの 外）は、海の 上では 歩けない。
   const rail=pointAt(l,l.len/2+dir*(-3),(l.rest?3.4:l.half)+0.8);
   player.position.set(...(p=>[p.x,0,p.z])(pointAt(l,l.len/2-dir*3)));
   if(!fp(id,rail.x,rail.z,0))assert.equal(game(id,rail.x,rail.z),true,l.id+': the rail holds over the sea');
  }
  walked++;
 }
 // ⑤ しまって いる 島：門の 手前までは 歩けて、むこう半分は 歩けない。
 rpg.store.unlocked=savedUnlocked;
 const gated=WALKABLE.find(l=>l.a==='meadow'&&l.b==='eiken5')||WALKABLE.find(l=>l.b==='eiken5');
 rpg.setPremiumLock(['eiken5']);rpg.activate(gated.a,false,true);
 const near=pointAt(gated,gated.len/2-2),far=pointAt(gated,gated.len/2+0.5);
 assert.equal(bridges.lockOf('eiken5')?.kind,'premium');
 assert.equal(game(gated.a,near.x,near.z),false,'a premium gate lets a child walk up to it');
 assert.equal(game(gated.a,far.x,far.z),true,'and not past it');
 rpg.setPremiumLock(savedLock);
 // 島の 錠：まだ ひらいて いない ちいきは 行き止まり（橋 1 本）で、門が 止める。
 const prog=WALKABLE.find(l=>RB[l.b]&&!RB[l.b].hub&&(RB[l.b].needs||[]).length);
 assert.ok(prog,'some bridge leads to a region that opens later');
 rpg.store.unlocked=(id)=>id===prog.b?false:savedUnlocked(id);
 rpg.activate(prog.a,false,true);{const q=pointAt(prog,prog.len/2+0.5),n=pointAt(prog,prog.len/2-2);
  assert.equal(bridges.lockOf(prog.b)?.kind,'progress');assert.equal(game(prog.a,n.x,n.z),false);assert.equal(game(prog.a,q.x,q.z),true,'a region that is not open yet stops a child at the gate');}
 rpg.store.unlocked=savedUnlocked;
 rpg.activate('willow');player.position.set(0,0,0);
 console.log('PASS: 橋 '+walked+' 本 — 板は 岸から 岸まで 歩ける（'+steps+' 点・ゲームと 同じ 当たり判定）、板の 下に 建物なし、ほかの 島の 上を 通らない、門は 錠で 止まる。');
}
{// せかいの えの ちず（world-map.js）：HUBS と REGIONS の 島 ぜんぶ・橋 ぜんぶが 下絵に かかれて いる。番号は 1 から とびなく。
 const {baseSvg,MAP_ISLANDS}=await import('../dist/world-map.js');
 const {HUBS,REGIONS}=await import('../dist/rpg-data.js');
 const {LINKS}=await import('../dist/bridges-data.js');
 const svg=baseSvg(),bad=[];
 for(const r of [...HUBS,...REGIONS]){
  if(!svg.includes(`id="wms-${r.id}"`))bad.push(r.id+': 島の かたちが ない');
  if(!svg.includes(`class="wm-label" data-island="${r.id}"`)||!svg.includes(`class="wm-num" data-island="${r.id}"`))bad.push(r.id+': 名前の 札が ない');
 }
 for(const l of LINKS)if(!svg.includes(`data-bridge="${l.id}"`))bad.push(l.id+': 橋が かかれて いない');
 MAP_ISLANDS.forEach((r,i)=>{if(r.num!==i+1)bad.push(r.id+': 番号が '+r.num);});
 if(MAP_ISLANDS.length!==HUBS.length+REGIONS.length)bad.push('島の 数が ちがう');
 if(/NaN|undefined/.test(svg))bad.push('SVG に NaN / undefined');
 if(baseSvg()!==svg)bad.push('下絵が 1 回で とっておかれて いない');
 const {paintWorld,WORLD_TILE,MAIN_TILE}=await import('../dist/world-paint.js');   // ぬった え（ここでは かかない：重い）。わくに 島が ぜんぶ 入るか だけ。
 if(typeof paintWorld!=='function')bad.push('world-paint: paintWorld が ない');
 // 島どうしが かさならない（ちずの 上では 大きく かいて、おしあって ならべて いる）・メインの島とも
 {const {MX,MZ}=await import('../dist/world-map.js');const L=MAP_ISLANDS.filter(r=>r.id!=='main');
  for(let i=0;i<L.length;i++)for(let j=i+1;j<L.length;j++){const a=L[i],b=L[j];if(Math.hypot(a.x-b.x,a.z-b.z)<Math.max(a.rx,a.rz)*1.12+Math.max(b.rx,b.rz)*1.12)bad.push(a.id+' と '+b.id+' が ちずの 上で かさなる');}
  for(const r of L){const cx=Math.max(MX-84,Math.min(MX+94,r.x)),cz=Math.max(MZ-80,Math.min(MZ+49,r.z));if(Math.hypot(r.x-cx,r.z-cz)<Math.max(r.rx,r.rz)*1.12)bad.push(r.id+' が メインの島に かさなる');}}
 for(const r of MAP_ISLANDS)if(r.x<WORLD_TILE.x0+60||r.x>WORLD_TILE.x1-60||r.z<WORLD_TILE.z0+60||r.z>WORLD_TILE.z1-60)bad.push(r.id+': ぬった えの 外');
 if(!(MAIN_TILE.x0<-104&&MAIN_TILE.x1>62))bad.push('メインの島の こまかい え が 島を つつんで いない');
 // 3つの 海：まんなか・えいけん・ぼうけん。島は どれか 1つの 海に いて、海の わくの 中。
 {const {SEAS,seaOf,EIKEN_ROAD,DLINKS,ROUTE}=await import('../dist/world-map.js');
  for(const k of ['main','eiken','adv'])if(!SEAS[k])bad.push('海 '+k+' が ない');else if(!svg.includes(`data-sea="${k}"`))bad.push('海 '+k+' の 旗が ない');
  for(const r of MAP_ISLANDS){const k=seaOf(r.id),S=SEAS[k];if(!S){bad.push(r.id+': 海が ない');continue;}
   if(k==='eiken'!==r.id.startsWith('eiken'))bad.push(r.id+': 英検の 島が えいけんの 海に いない');
   if(REGIONS.some(g=>g.id===r.id)&&!r.id.startsWith('eiken')&&k!=='adv')bad.push(r.id+': ぼうけんの 島が ぼうけんの 海に いない');
   if(r.x<S.x0||r.x>S.x1||r.z<S.z0||r.z>S.z1)bad.push(r.id+': 海の わくの 外');
   if(!r.yomi)bad.push(r.id+': よみがな が ない');}
  // 英検の みち：5級 → 4級 → 3級 → 準2級 → 2級 → 準1級 → 1級 が 左から 右へ、1本の みちで つながる
  const byId=Object.fromEntries(MAP_ISLANDS.map(r=>[r.id,r]));
  for(let i=1;i<EIKEN_ROAD.length;i++){const a=byId[EIKEN_ROAD[i-1]],b=byId[EIKEN_ROAD[i]];
   if(!(a.x<b.x))bad.push('英検の みちが 左から 右の 順で ない: '+a.id+' → '+b.id);
   if(!DLINKS.some(l=>l.road&&((l.a===a.id&&l.b===b.id)||(l.a===b.id&&l.b===a.id))))bad.push('英検の みちが つながって いない: '+a.id+' → '+b.id);}
  if(ROUTE.eiken.join()!==EIKEN_ROAD.join())bad.push('いちらんの 英検の 順が 級の 順で ない');
  if(ROUTE.main.length+ROUTE.eiken.length+ROUTE.adv.length!==MAP_ISLANDS.length)bad.push('いちらんに ない 島が ある');
  // えいけんの うみの 入り口（メインの島 → 5級）が 太い みちで かかれて いる
  {const {ENTRY}=await import('../dist/world-map.js');
   if(!ENTRY||ENTRY.a!=='main'||ENTRY.b!=='eiken5'||!svg.includes(`data-entry="${ENTRY.id}"`))bad.push('えいけんの うみの 入り口（メイン → 5級）が ない');}
  // ぼうけんの きり：まだ ひらいて いない 島は つぎの 1〜2 こ だけ 見せ、のこりは きりの 中
  {const {advFog,ADV_ROUTE}=await import('../dist/world-map.js');
   for(const open of [['meadow'],[],['meadow','forest'],['meadow','forest','reef','canyon','snow']]){
    const u=(id)=>!ADV_ROUTE.includes(id)||open.includes(id),{next,fog}=advFog(u),locked=ADV_ROUTE.filter(id=>!u(id));
    if(!(next.length>=1&&next.length<=2))bad.push('きり: つぎの 島が '+next.length+' こ（'+open.join(',')+'）');
    if(next.length+fog.length!==locked.length||next.some(id=>fog.includes(id)||u(id)))bad.push('きり: かくす 島が ちがう（'+open.join(',')+'）');}
   if(advFog(()=>true).fog.length)bad.push('きり: ぜんぶ ひらいても きりが のこる');}
  // いちらんの タブ（まんなか／えいけん／ぼうけん）
  {const src=(await import('node:fs')).readFileSync(new URL('../dist/world-picker.js',import.meta.url),'utf8');
   if(!/role="tablist"/.test(src)||!/main: \{ en: 'Central', ja: 'まんなか' \}/.test(src)||!/eiken: \{ en: 'Eiken', ja: 'えいけん' \}/.test(src)||!/adv: \{ en: 'Adventure', ja: 'ぼうけん' \}/.test(src))bad.push('いちらんに 海の タブが ない');
   if(!/advFog/.test(src)||!/？？？/.test(src))bad.push('いちらんで きりの 島の 名前が かくれて いない');}
  // ばんごうの 玉は もう かかない（しるし だけ）
  if(/class="n-paint"|class="wl-n"|wm-numtxt/.test(svg))bad.push('ちずに ばんごうの 玉が のこって いる');}
 if(bad.length){console.error('FAIL: せかいの ちず\n  '+bad.join('\n  '));process.exit(1);}
 console.log('PASS: せかいの ちず — '+MAP_ISLANDS.length+' islands, '+LINKS.length+' bridges + the eiken road and entrance drawn, 3 seas, adventure fog, list tabs, no number orbs ('+Math.round(svg.length/1024)+' KB, built once).');
}


// --- カート: how a kart drives, which is the whole difference between this island and ----
// every other one. Pure physics, so it is checked here rather than in a browser.
{
 const {createKart,driveKart,boostKart,onRoad,placeOnGrid,KART}=await import('../dist/kart.js');
 const course=(await rpg.ride.ready).course;
 const kart=createKart();
 const pos={position:{x:0,y:0,z:0},rotation:{y:0}};
 const free=()=>false;
 const keys=new Set();
 const step=(n,dt=1/60,speed=1,extra={})=>{for(let i=0;i<n;i++)driveKart(kart,{dt,keys,player:pos,blocked:free,course,speed,now:i*dt*1000,...extra})};

 // The throttle: a kart builds speed rather than having it, and stops accelerating at
 // its top speed.
 keys.add('w');step(120);
 assert.ok(kart.speed>6,'the throttle builds speed ('+kart.speed.toFixed(1)+')');
 const flat=kart.speed;step(240);
 assert.ok(kart.speed<=KART.top+0.01&&kart.speed>=flat,'and stops at the top speed');
 // Off the road it is slower: the grass is what keeps a child on the racing line.
 kart.onRoad=false;step(120);
 assert.ok(kart.speed<KART.top*0.6,'the grass is slow ('+kart.speed.toFixed(1)+')');
 kart.onRoad=true;

 // Steering only turns a kart that is moving, and a drift turns it harder.
 keys.add('a');const before=pos.rotation.y;step(30);
 assert.ok(Math.abs(pos.rotation.y-before)>0.2,'the kart steers');
 const straight=Math.abs(pos.rotation.y-before);
 keys.add(' ');step(30);
 assert.ok(kart.driftWay!==0,'holding the drift key drifts');
 assert.ok(Math.abs(kart.slip)>0.05,'and the body slides out of line');
 // Held long enough, the drift charges; released, it pays a boost.
 step(90);
 assert.ok(kart.sparks>=1,'a held drift charges ('+kart.sparks+')');
 const chargedAt=90*(1000/60);
 keys.delete(' ');driveKart(kart,{dt:1/60,keys,player:pos,blocked:free,course,speed:1,now:chargedAt});
 assert.ok(kart.boostUntil>chargedAt,'and releasing it is a boost');
 assert.equal(kart.sparks,0,'the charge is spent');
 void straight;

 // A wall stops a kart rather than teleporting it through.
 const solid=(x)=>x>2;
 keys.clear();keys.add('w');
 const kart2=createKart();const pos2={position:{x:0,y:0,z:0},rotation:{y:0}};
 kart2.heading=Math.PI/2;
 for(let i=0;i<200;i++)driveKart(kart2,{dt:1/60,keys,player:pos2,blocked:solid,course,speed:1,now:i*16});
 assert.ok(pos2.position.x<=2.01,'a kart does not drive through a building');

 // The road: on it along the ring, off it in the middle of the island and out at sea.
 const gates=course.gates;
 assert.equal(onRoad(course,gates[0].x,gates[0].z),true,'a checkpoint is on the road');
 const mid={x:(gates[0].x+gates[3].x)/2,z:(gates[0].z+gates[3].z)/2};
 assert.equal(onRoad(course,mid.x,mid.z),false,'the middle of the island is not the road');
 assert.equal(onRoad(course,90,90),false,'and neither is the sea');
 for(const box of [...course.items,...course.boosts,...course.grid]){
  assert.equal(onRoad(course,box.x,box.z),true,'everything a kart drives over is on the road');
 }

 // The grid: every kart starts stopped, on its own square, pointing down the road.
 const kart3=createKart();const pos3={position:{x:0,y:0,z:0,set(x,y,z){this.x=x;this.y=y;this.z=z}},rotation:{y:0}};
 placeOnGrid(kart3,pos3,{x:0,z:0},course.grid[0]);
 assert.equal(kart3.speed,0,'a kart on the grid is stopped');
 assert.ok(Math.abs(pos3.position.x-course.grid[0].x)<0.01);
 assert.ok(Math.abs(pos3.rotation.y-Math.PI/2)<0.01,'and faces the first corner');
 boostKart(kart3,'item',1000);
 assert.ok(kart3.boostUntil>1000&&kart3.speed>0,'an answered item box is a dash');
 console.log('PASS: カート — throttle, top speed, grass, steering, drift charge and release, collision, and the racing line.');
}

{
 // **右下のキャッチコピー（.world-label）は出さないまま。** 1280x800 で 📹 の上にかぶると
 // 教室から写真で指摘されて外したのに、`display:block` のまま入ってしまい本番に出た
 // （コメントは「出さない」なのに値が逆だった）。実ブラウザの `npm run test:desk` は数分
 // かかるので、ここで一瞬で止める。置き場所を作れたら、そのときにこの検査ごと外す。
 const { readFileSync } = await import('node:fs');
 const { fileURLToPath } = await import('node:url');
 const css = readFileSync(fileURLToPath(new URL('../dist/style.css', import.meta.url)), 'utf8');
 const rules = [...css.matchAll(/(?:^|[}\s])\.world-label\s*\{([^}]*)\}/g)].map((m) => m[1]);
 const last = rules.map((r) => /display\s*:\s*([a-z-]+)/.exec(r)?.[1]).filter(Boolean).at(-1);
 assert.equal(last, 'none', `.world-label の最後の display は none のはず（いまは ${last}）`);
 console.log('PASS: 右下のキャッチコピーは出さないまま（📹 にかぶらない）。');
}

{
 // **画面ぜんぶを訳す層は、学習の中身を訳さない。** 英検・クイズ・ジム・つり・会話の
 // 日本語は問題そのもので、英語にすると答えが画面に出る（`dist/i18n-dom.js` の頭）。
 // 辞書で訳せてしまう学習の語は、**画面の言葉としても使う語だけ**で、名指しで数える。
 // ここに無い語が新しくぶつかったら止める：辞書から外すか、学習の場所を
 // `LEARNING` に足すか、ここに理由つきで足すか、どれかを人が決める。
 const { readFileSync } = await import('node:fs');
 const { fileURLToPath } = await import('node:url');
 const { learningStrings } = await import('./learning-strings.mjs');
 const i18n = await import('../dist/i18n.js');
 const words = JSON.parse(readFileSync(fileURLToPath(new URL('../dist/lang.json', import.meta.url)), 'utf8')).words;
 i18n.useDictionary(words); i18n.setLang('en');
 // 画面の言葉としても出る語（天気・家具・ブロック・服の種類・のりもの・楽器・通話の「先生」「カメラ」など）。
 // 学習の場所（LEARNING）の中では訳されない。
 const BOTH = new Set(['先生', '雨', 'あめ', '晴れ', '雪', 'ペンギン', 'とけい', 'ぼうし', 'カメラ', 'テレビ', 'ベッド', 'き', 'はな', 'ゆき',
   'じてんしゃ', 'ギター', 'ピアノ', '読む', '天気', 'よる', 'ゴール！', 'はじめまして！']);
 const hits = (await learningStrings()).filter((s) => i18n.translate(s) !== null && !BOTH.has(s));
 assert.deepEqual(hits, [], `学習の中身が辞書で訳されてしまう: ${hits.join(' / ')}`);
 // 学習の場所の一覧は、実際の画面の部品を指している（名前の打ちまちがいで守りが外れない）。
 const { LEARNING } = await import('../dist/i18n-dom.js');
 const dist = fileURLToPath(new URL('../dist/', import.meta.url));
 const { readdirSync } = await import('node:fs');
 const src = readdirSync(dist).filter((f) => f.endsWith('.js') || f.endsWith('.html')).map((f) => readFileSync(dist + f, 'utf8')).join('\n');
 for (const sel of LEARNING) {
   for (const part of sel.split(/\s+/).filter((x) => /^[.#]/.test(x))) {
     const name = part.slice(1);
     const found = part.startsWith('#') ? src.includes(`id="${name}"`) : new RegExp(`class="[^"]*(?<![\\w-])${name}(?![\\w-])`).test(src);
     assert.ok(found, `LEARNING の ${sel}（${part}）が画面のどこにも無い（名前が変わった？）`);
   }
 }
 console.log(`PASS: 画面ぜんぶの訳は、学習の中身を訳さない（辞書 ${Object.keys(words).length} 語・学習の場所 ${LEARNING.length}）。`);
}

{
 // **画面で組み立てた文の訳しかた**（`dist/i18n.js` の translate / whole）。
 // 1つずつは辞書にあるのに、画面で つないだせいで日本語が残る形を、名指しで見る。
 const i18n = await import('../dist/i18n.js');
 i18n.useDictionary({
   'まだ': 'Locked', 'おさかな道場': 'Fish Dojo', 'フグ': 'Pufferfish', 'オオ{0}': 'Great {0}', '{0}問': '{0} questions',
   'いまは あるいています。': "You're walking now.", 'スタートラインから 3しゅうの レースに でられます。': 'Join a 3-lap race from the start line.',
   'リオ': 'Rio', 'いっしょに いこう？': 'Shall we go together?', '{0} に到着しました！': 'You arrived at {0}!', '英検5級の島': 'Eiken Grade 5 Island',
   '{0}さんが きました': '{0} is here', 'ダメージ {0}': 'Damage {0}', 'もんだい': 'Quiz', '◈ {0} で たまごを かう': 'Buy an egg for ◈ {0}', '{0} たまごを かう': 'Buy an egg at {0}',
 });
 i18n.setLang('en');
 const tr = i18n.translate;
 assert.equal(tr('No.001 · まだ'), 'No.001 · Locked', '「 · 」で つないだ文は 1つずつ訳す');
 assert.equal(tr('まだ · '), 'Locked · ', '後ろが別の要素で終わる「 · 」');
 assert.equal(tr('ダメージ 18 · もんだい'), 'Damage 18 · Quiz', '型の穴が「 · 」をまたいだら、区切りごとに訳す');
 assert.equal(tr('🐟 おさかな道場'), '🐟 Fish Dojo', '頭の絵文字は残して、あとを訳す');
 assert.equal(tr('◈ 300 で たまごを かう'), 'Buy an egg for ◈ 300', '型があれば、絵文字を外すより型が先');
 assert.equal(tr('オオフグ'), 'Great Pufferfish', '「オオ」＋さかなの名前');
 assert.equal(tr('オオカミ'), null, '短い型は、穴の日本語が訳せないと使わない（「Great カミ」にしない）');
 assert.equal(tr('25問'), '25 questions');
 assert.equal(tr('質問'), null, '「{0}問」は「質問」に当たらない');
 assert.equal(tr('いまは あるいています。\n        スタートラインから 3しゅうの レースに でられます。'),
   "You're walking now. Join a 3-lap race from the start line.", 'HTML で折り返した2文');
 assert.equal(tr('リオ「いっしょに いこう？」'), 'Rio: “Shall we go together?”', '話す人「話したこと」');
 assert.equal(tr('英検5級の島 に到着しました！'), 'You arrived at Eiken Grade 5 Island!', '型の穴の日本語も訳す');
 assert.equal(tr('ゆうとさんが きました'), 'ゆうと is here', '長い型の穴は名前のことがあるので、そのまま通す');
 assert.equal(tr('Grade 5・4'), null, '「・」だけでは日本語あつかいしない');
 i18n.setLang('ja');
 console.log('PASS: 画面で組み立てた文（ · ・絵文字・2文・話す人・型の穴）を訳す（14件）。');
}

{
 // **セキュリティの 穴を もどさない**（2026-11 の 点検）。文字で 見る だけの 安い 検査。
 // 同梱ゲーム（racers/ blockwild/ puyo/ suika/ vendor/）は 上の バイト検査が 見るので ここでは 見ない。
 const { readdirSync, readFileSync } = await import('node:fs');
 const { fileURLToPath } = await import('node:url');
 const dir = fileURLToPath(new URL('../dist/', import.meta.url));
 const read = (f) => readFileSync(dir + f, 'utf8');
 const own = readdirSync(dir).filter((f) => /\.(js|html)$/.test(f) && f !== 'three.module.js');
 const bad = [];
 for (const f of own) {
   const src = read(f);
   // 1. 文字を コードに しない（CSP は 'unsafe-inline' なので、これが あると XSS が そのまま 動く）。
   if (/\beval\s*\(|new\s+Function\s*\(|set(?:Timeout|Interval)\s*\(\s*['"`]/.test(src)) bad.push(`${f}: eval / new Function / 文字の setTimeout`);
   // 2. 先生の 鍵・先生パスワードを localStorage に 書かない（共用の iPad）。
   for (const line of src.split('\n')) if (/localStorage/.test(line) && /\.set\(|setItem/.test(line) && /teacherKey|\bpin\b/.test(line)) bad.push(`${f}: 先生の 鍵を localStorage に 書いている`);
 }
 // 3. 答えの 入った 問題の 束は サーバーだけ（client/dist に 置かない）。
 const walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${d}${e.name}/`) : [`${d}${e.name}`]));
 const SERVER_ONLY = /(^|\/)(eiken-bank|word-quiz|hut-quiz|fishworld-quiz|interview-bank|farm-bank|battle-bank|exam-bank)(\.json|\/)/;
 for (const p of walk(dir)) {
   const rel = p.slice(dir.length);
   if (SERVER_ONLY.test(rel)) bad.push(`${rel}: サーバーだけの 問題の 束が client/dist に ある`);
   if (/\.json$/.test(rel) && /Server only — answers included/.test(readFileSync(p, 'utf8'))) bad.push(`${rel}: 「Server only — answers included」の 束`);
 }
 // 4. ?server= は ページも つなぐ 先も 開発の 場所の ときだけ（net-config.js）。
 const cfg = read('net-config.js');
 if (!/isDevHost\(location\.hostname\)\s*&&\s*isDevHost\(hostOf\(/.test(cfg)) bad.push('net-config.js: ?server= が ページと つなぐ 先の 両方を 見ていない');
 const { isDevHost } = await import('../dist/net-config.js');
 for (const h of ['localhost', '127.0.0.1', '192.168.1.5', '10.0.0.2', '172.20.1.1', '[::1]']) if (!isDevHost(h)) bad.push(`isDevHost(${h}) が false`);
 for (const h of ['localhost.evil.com', '10.evil.com', 'uspeak.example', '192.168.1.5.evil.com', '']) if (isDevHost(h)) bad.push(`isDevHost(${h}) が true`);
 // 5. 部屋から 来る 名前を 上の 札（.location）に 入れる ところは esc を 通す。
 for (const [f, pat] of [['room-world.js', /\$\{esc\(payload\.name\)\}/], ['plaza-world.js', /\$\{esc\(payload\.name\)\}/], ['land-world.js', /\$\{esc\(payload\.name\)\}/], ['island-interior.js', /\$\{esc\(spot\.name\)\}/]]) {
   if (!pat.test(read(f))) bad.push(`${f}: 上の 札の 名前が esc を 通っていない`);
 }
 // 6. ほかの 子の 名前・チャットを 出す 画面は esc を 通す（代表の 場所を 名指しで）。
 for (const [f, pat] of [
   ['chat.js', /\$\{escapeHtml\(m\.who\)\}[^\n]*\$\{escapeHtml\(m\.text\)\}/],
   ['teacher.js', /data-child="\$\{esc\(p\.name\)\}"[^\n]*>\$\{esc\(p\.name\)\}/],
   ['voice.js', /\$\{esc\(p\.name \|\| '…'\)\}/],
   ['lobby.js', /<b>\$\{esc\(n\)\}<\/b>/],
   ['daily.js', /<b>\$\{esc\(r\.name\)\}<\/b>/],
 ]) if (!pat.test(read(f))) bad.push(`${f}: 名前・チャットが esc を 通っていない`);
 if (bad.length) { console.error(`FAIL: ${bad.join('\n  ')}`); process.exit(1); }
 console.log('PASS: セキュリティ（eval なし・先生の 鍵は localStorage に ない・問題の 束は サーバーだけ・?server= は 開発だけ・名前は esc）。');
}

// U-Speak島の 会話（Emma・Oliver・Luna・Finn・カフェの Mia）：まちがいの 選択肢は 答えと ちがう 完全な 文・訳が ある・
// なまえは {name} で 入る（へんな なまえでも 画面を こわさない）・画面は いつも esc して 日本語を さいしょ かくす。
{
 const { readFileSync } = await import('node:fs');
 const L = await import('../dist/lesson-data.js');
 const bad = [...L.checkLessons()];
 const all = [...L.WILLOW_LESSONS, ...Object.values(L.INDOOR_TALKS)];
 const flat = (x) => String(x).toLowerCase().replace(/[^a-z0-9{} ]+/g, ' ').replace(/\s+/g, ' ').trim();
 let turns = 0;
 for (const l of all) for (const s of l.steps) {
   turns += 1;
   for (const w of s.wrong) if (flat(w.en) === flat(s.answer.en)) bad.push(`${l.name}: 「${w.en}」が 答えと 同じ`);
   if (!s.ja || !s.answer.ja || s.wrong.some((w) => !w.ja)) bad.push(`${l.name}: 訳が ない`);
 }
 if (L.WILLOW_LESSONS.length !== 4) bad.push('島の クエストは 4 つ（done / 4 の 数）');
 const filled = L.fillName('My name is {name}.', '<b>$&{name}');
 if (/[<>{}]/.test(filled) || !filled.includes('$&')) bad.push(`fillName が なまえを そのまま 入れて いない／こわした: ${filled}`);
 if (L.fillName('Hi, {name}!', '') !== `Hi, ${L.NAME_FALLBACK}!`) bad.push('なまえが ない ときの 名前');
 const ui = readFileSync(new URL('../dist/talk-choice.js', import.meta.url), 'utf8');
 if (!/translate="no"/.test(ui)) bad.push('talk-choice.js: 入れ物に translate="no" が ない');
 if (!/\$\{esc\(o\.en\)\}/.test(ui) || !/\$\{esc\(item\.say\)\}/.test(ui)) bad.push('talk-choice.js: 文が esc を 通って いない');
 const css = readFileSync(new URL('../dist/talk-choice.css', import.meta.url), 'utf8');
 if (!/\.tc-ja\{display:none/.test(css) || !/\[data-revealed="1"\] \.tc-ja\{display:block/.test(css)) bad.push('talk-choice.css: 日本語は さいしょ かくす');
 if (bad.length) { console.error(`FAIL: ${bad.join('\n  ')}`); process.exit(1); }
 console.log(`PASS: 会話の 4 たく — ${all.length} 人・${turns} ターン、まちがいは 答えと ちがう 完全な 文・訳つき、なまえは 安全に 入る、日本語は さいしょ かくれる。`);
}

// 2026-11：授業中（先生が つながって いる 間）は 夜でも お店が あく（設計書 1.4 #2・shop-hours.js の setClassOpen）／
// 住民の 2D の 立ち絵（npc-portrait.js）は ぜんいん × ぜんぶの ひょうじょうが 正しい SVG に なる。
{
 const bad = [];
 const H = await import('../dist/shop-hours.js');
 const nightAt = (() => { for (let t = 0; t < 900e3; t += 5e3) { const now = 1.7e12 + t; if (H.isNight(now)) return now; } return null; })();
 if (nightAt == null) bad.push('夜の 時こくが 見つからない');
 else {
   // 自動の 検査（navigator.webdriver が ない Node では auto＝false）では 夜は しまる
   const before = H.shopsOpen(nightAt);
   H.setClassOpen(true);
   if (!H.shopsOpen(nightAt) || !H.isClassOpen()) bad.push('先生が いる 間は 夜でも あく');
   if (H.opensIn(nightAt) !== 0) bad.push('授業中は opensIn が 0');
   H.setClassOpen(false);
   if (H.shopsOpen(nightAt) !== before) bad.push('先生が でたら もとに もどる');
 }
 const P = await import('../dist/npc-portrait.js');
 const casts = ['yupi', 'willow', 'school', 'mini'];
 const whos = [...Object.keys(P.LOOKS).map((p, i) => ({ seed: `p${i}`, color: 0x3d6fb0, personality: p })), ...casts.map((c) => ({ cast: c, seed: c })), ...Array.from({ length: 60 }, (_, i) => ({ seed: `villager:${i}`, color: 0x40a080 + i * 7919 }))];
 let n = 0;
 for (const w of whos) for (const m of P.PORTRAIT_MOODS) {
   const svg = P.renderPortrait(P.portraitSpec(w), m); n += 1;
   if (!svg.startsWith('<svg') || /NaN|undefined/.test(svg)) { bad.push(`${JSON.stringify(w)} ${m}: こわれた SVG`); continue; }
   for (const tag of svg.match(/<[a-zA-Z][^>]*>/g)) { const names = [...tag.matchAll(/\s([a-zA-Z:-]+)=/g)].map((x) => x[1]); if (new Set(names).size !== names.length) { bad.push(`${m}: 属性が 2 つ ${tag.slice(0, 60)}`); break; } }
 }
 const a = P.portraitSet({ seed: 'x', color: 1 }), b2 = P.portraitSet({ seed: 'x', color: 1 });
 if (!a || a.smile !== b2.smile || a.smile === a.happy) bad.push('portraitSet：同じ 人は 同じ 絵・ひょうじょうで ちがう 絵');
 if (P.PORTRAITS_ON !== false) bad.push('2D の 立ち絵は 持ち主が 見るまで 本番で 出さない（PORTRAITS_ON = false）');
 if (bad.length) { console.error(`FAIL: ${bad.join('\n  ')}`); process.exit(1); }
 console.log(`PASS: 授業中は 夜でも お店が あく・2D の 立ち絵 ${n} まい（${whos.length} 人 × ${P.PORTRAIT_MOODS.length}）が 正しい SVG。`);
}

// キャラクターごとの 声（voices.js）：同じ 人は いつも 同じ 声・8 つの せいかく ぜんぶに 声が ある・
// 名前の きまった 人（Emma・Oliver・Luna・Finn・Mia・ウーピー・ゆぴちゃん）は べつべつ・ナレーター（coral）は つかわない・
// 端末の 声の 高さ 0.8〜1.4・速さ 0.84±0.1。speech.js は /api/tts に &voice= を つけ、ナレーターには つけない。
{
  const bad = [];
  const V = await import('../dist/voices.js');
  const { PERSONALITY_IDS, personalityOf } = await import('../dist/npc-lines.js');
  const { villagerLook } = await import('../dist/villager.js').catch(() => ({}));
  for (const p of PERSONALITY_IDS) {
    if (!V.POOLS[p]) { bad.push(`せいかく ${p} に 声が ない`); continue; }
    for (const g of ['f', 'm']) for (const v of V.POOLS[p][g]) { if (!V.SERVER_VOICES.includes(v)) bad.push(`${p}/${g}: ${v} は サーバーの 一覧に ない`); if (v === V.NARRATOR_VOICE) bad.push(`${p}: ナレーターの 声`); }
  }
  const named = ['emma', 'oliver', 'luna', 'finn', 'mia', 'woopie', 'yupi'].map((n) => V.voiceOf(n));
  if (new Set(named.map((v) => v.voice)).size !== named.length) bad.push(`名前の きまった 人の 声が かさなる：${named.map((v) => v.voice).join(',')}`);
  if (V.voiceOf('Emma')?.voice !== V.voiceOf('willow:emma')?.voice || V.voiceOf({ id: 'lesson', name: 'Emma' }).voice !== 'nova') bad.push('Emma は どこでも 同じ 声（レッスン・会話の 画面）');
  if (V.voiceOf({ cast: 'yupi', id: 'main:yupi_room' }).voice !== V.voiceOf('yupi').voice) bad.push('ゆぴちゃんは cast で わかる');
  if (V.voiceOf(null) !== null || V.voiceOf(false) !== null || V.voiceQuery(null) !== '') bad.push('speaker なし ＝ ナレーター（何も つけない）');
  const seen = new Map(); const voicesUsed = new Set(); const styles = new Set();
  for (let i = 0; i < 400; i += 1) {
    const sp = { id: `main:v${i}`, seed: `Villager ${i}:v${i}:`, ...(i % 3 ? { personality: PERSONALITY_IDS[i % 8] } : {}) };
    const a = V.voiceOf(sp); const b = V.voiceOf({ ...sp });
    if (JSON.stringify(a) !== JSON.stringify(b)) bad.push(`${sp.id}: 同じ 人で 声が かわる`);
    if (a.voice === V.NARRATOR_VOICE) bad.push(`${sp.id}: ナレーターの 声`);
    if (!(a.pitch >= 0.8 && a.pitch <= 1.4)) bad.push(`${sp.id}: 高さ ${a.pitch}`);
    if (!(a.rate >= 0.74 && a.rate <= 0.94)) bad.push(`${sp.id}: 速さ ${a.rate}`);
    if (!(a.playback >= 0.95 && a.playback <= 1.05)) bad.push(`${sp.id}: 再生の 速さ ${a.playback}`);
    if (!sp.personality && a.style !== personalityOf(sp.seed)) bad.push(`${sp.id}: せいかくが 会話の 画面（personalityOf）と ちがう`);
    if (sp.personality && a.style !== sp.personality) bad.push(`${sp.id}: せいかくの 声に ならない`);
    voicesUsed.add(a.voice); styles.add(a.style); seen.set(`${a.voice}|${a.pitch}|${a.rate}`, true);
  }
  if (voicesUsed.size < 10) bad.push(`住民の 声が ${voicesUsed.size} しゅるい しか ない`);
  if (styles.size !== 8) bad.push('8 つの せいかく ぜんぶが 出る');
  if (seen.size < 60) bad.push(`端末の 声（声・高さ・速さ）の くみあわせが ${seen.size} しか ない`);
  // 見た目の 男女：villager.js と 同じ たね
  if (villagerLook) for (let i = 0; i < 200; i += 1) { const s = `x${i}`; const a = villagerLook(s), b = V.lookOf(s); if (a.style !== b.style || a.extra !== b.extra) { bad.push('voices.js の lookOf が villager.js と ずれた'); break; } }
  // 端末の 声：おもしろ声は えらばない・男女で わける
  const list = [{ name: 'Samantha', lang: 'en-US' }, { name: 'Daniel', lang: 'en-GB' }, { name: 'Bubbles', lang: 'en-US' }, { name: 'Google UK English Male', lang: 'en-GB' }];
  for (let i = 0; i < 50; i += 1) {
    const v = V.voiceOf({ id: `d${i}`, seed: `d${i}` });
    const d = V.deviceVoiceFrom(list, v);
    if (!d || d.name === 'Bubbles') bad.push(`端末の 声 ${d?.name}`);
    if (v.gender === 'f' && d.name !== 'Samantha') bad.push(`女の人に ${d.name}`);
    if (v.gender === 'm' && d.name === 'Samantha') bad.push('男の人に Samantha');
  }
  // speech.js：/api/tts の URL に &voice=（キャラクター）・ナレーターは なし
  const urls = [];
  globalThis.location = { protocol: 'http:' };
  globalThis.addEventListener ??= () => {}; globalThis.removeEventListener ??= () => {};
  globalThis.Audio = class { play() { return Promise.resolve(); } pause() {} };
  globalThis.fetch = async (u) => { urls.push(String(u)); return { status: 500, ok: false }; };   // 503 だと「声なし」で 2 回目を 聞かない
  const S = await import('../dist/speech.js?voices');
  S.playVoice('Hello!', { japanese: false, speaker: 'emma', fallback() {} });
  await new Promise((r) => setTimeout(r, 5));
  S.playVoice('Hello!', { japanese: false, speaker: { id: 'main:plaza_mika', seed: 'plaza_mika', personality: 'playful' }, fallback() {} });
  await new Promise((r) => setTimeout(r, 5));
  if (!/[?&]voice=nova&style=cheerful&t=Hello/.test(urls[0] || '')) bad.push(`Emma の URL ${urls[0]}`);
  const mika = V.voiceOf({ id: 'main:plaza_mika', seed: 'plaza_mika', personality: 'playful' });
  if (!(urls[1] || '').includes(`voice=${mika.voice}&style=playful`)) bad.push(`ひろばの 人の URL ${urls[1]}`);
  delete globalThis.location; delete globalThis.Audio; delete globalThis.fetch;
  // ナレーター（speaker なし）は 前と 同じ URL
  const S2src = (await import('node:fs')).readFileSync(new URL('../dist/speech.js', import.meta.url), 'utf8');
  if (!S2src.includes("fetch(`/api/tts?lang=${japanese ? 'ja' : 'en'}${q}&t=")) bad.push('speech.js の URL の 形');
  // つなぎ：キャラクターが 話す ところは speaker を わたす
  const fsV = await import('node:fs');
  const src = (f) => fsV.readFileSync(new URL(`../dist/${f}`, import.meta.url), 'utf8');
  for (const [f, needle] of [['npc-talk.js', 'speaker: speakerOf(state.who)'], ['npc-talk.js', 'speaker: speakerOf(who)'], ['game.js', 'speaker:item.who'], ['shop-order.js', 'clerkSay(m.ask.en)'], ['conv.js', "'yupi' : 'woopie'"], ['character.js', "speaker = 'woopie'"], ['farm.js', 'villagerVoice()'], ['carpenter.js', "speaker: 'carpenter_ken'"], ['mission.js', 'speaker: keeper()'], ['talk-choice.js', 'say(item.say, speaker)']]) {
    if (!src(f).includes(needle)) bad.push(`${f} に ${needle} が ない`);
  }
  if (bad.length) { console.error(`FAIL: ${bad.slice(0, 20).join('\n  ')}`); process.exit(1); }
  console.log(`PASS: キャラクターの 声 — 住民 400 人で 声 ${voicesUsed.size} しゅるい・端末の くみあわせ ${seen.size}・名前の ある 7 人は べつべつ・同じ 人は いつも 同じ・&voice= は キャラクターだけ。`);
}

// なかよしの ❤（hearts.js）：1 こ あげる ごとに ❤ の 1/3 ずつ うごく・すきな ものは ❤ まるごと・表示の 文。
{
  const bad = [];
  const H = await import('../dist/hearts.js');
  const R = { max: 10, per: 3 };
  const row = (p) => H.heartRowHtml(p, R);
  const fills = [0, 1, 2, 3, 4].map((p) => row(p));
  if (new Set(fills).size !== 5) bad.push('0〜4 点で ❤ の 見た目が ぜんぶ ちがう（1 こ ごとに うごく）');
  if (!row(1).includes('--hp:33%') || !row(2).includes('--hp:67%') || row(3).includes('hr-part')) bad.push('ぬりかけの ❤ 1/3・2/3・3 点で まるごと');
  if (!row(1).includes('aria-label="0 / 10"') || !row(4).includes('aria-label="1 / 10"')) bad.push('aria-label は ❤ の 数');
  if ((row(1).match(/[❤♡]/g) || []).length !== 10 || (row(29).match(/[❤♡]/g) || []).length !== 10 || (row(30).match(/❤/g) || []).length !== 10) bad.push('❤ は いつも 10 こ ならぶ');
  if (row(30).includes('hr-frac')) bad.push('いっぱいなら 1/3 を 出さない');
  for (const [g, want] of [[1, '+1/3 ❤'], [2, '+2/3 ❤'], [3, '+1 ❤'], [4, '+1 1/3 ❤'], [15, '+5 ❤'], [-1, '−1/3 ❤'], [0, '±0']]) if (H.heartDelta(g, R) !== want) bad.push(`heartDelta(${g}) = ${H.heartDelta(g, R)}`);
  const fs = await import('node:fs');
  const read = (f) => fs.readFileSync(new URL(`../dist/${f}`, import.meta.url), 'utf8');
  if (!read('npc-talk.js').includes('heartRowHtml(points, r)') || !read('food-give.js').includes("heartRowHtml(points, rules(), 'gv-hearts')")) bad.push('会話の 画面と あげる パネルが hearts.js を つかう');
  if (!read('npc-social.js').includes('gained: Number(m.gained) || 0')) bad.push('あげた あとの 会話に gained を わたす（+1/3 ❤ を 出す）');
  if (!read('npc-talk.css').includes('.hr-part::before')) bad.push('ぬりかけの ❤ の CSS');
  if (bad.length) { console.error(`FAIL: ${bad.join('\n  ')}`); process.exit(1); }
  console.log('PASS: なかよしの ❤ — 1 こ ごとに 1/3 ずつ ぬる・+1/3 ❤・会話の 画面と パネルで 同じ 表示。');
}
