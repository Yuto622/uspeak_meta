// 使用履歴（/admin/usage）を 本番に 近い 形で：ファイルの 置き場（STORE_BACKEND=file）・NODE_ENV=production・
// 本物の クラスコード（大文字まじり）と 日本語の 名前・ページの CSP（インラインの script が うごく こと）・
// 再起動の あとも のこる こと・Roblox で あそんだ 時間と 回答も 入る こと。
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, existsSync, readFileSync } from 'node:fs';
import { join as pathJoin } from 'node:path';
import { tmpdir } from 'node:os';

const dir = mkdtempSync(pathJoin(tmpdir(), 'usage-prod-'));
process.env.NODE_ENV = 'production';
process.env.STORE_BACKEND = 'file';
process.env.DATA_DIR = dir;
process.env.CORS_ORIGINS = 'http://127.0.0.1';
process.env.ADMIN_KEY = 'throwaway-usage-prod-key';
process.env.REPORT_SECRET = 'usage-prod-report-secret-0123';
process.env.LOG_LEVEL = 'error';
process.env.TASKS = 'off';
delete process.env.ACCESS_MODE;
delete process.env.TEACHER_KEY;

const { startServer } = await import('../src/index.js');
const { UsageStore } = await import('../src/usage/store.js');
const { createUsageService } = await import('../src/usage/service.js');
const { robloxDays } = await import('../src/usage/usage.js');
const { Client } = await import('colyseus.js');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let server; let http; let ws; let cookie = '';
before(async () => {
  server = await startServer({ port: 0 });
  const port = server.server.address().port;
  http = `http://127.0.0.1:${port}`; ws = `ws://127.0.0.1:${port}`;
  const ok = await fetch(`${http}/admin/login`, { method: 'POST', body: new URLSearchParams({ password: process.env.ADMIN_KEY }), redirect: 'manual' });
  cookie = (ok.headers.get('set-cookie') || '').split(';')[0];
});
after(async () => { await server?.shutdown('test'); });
const api = (p) => fetch(`${http}/admin/api${p}`, { headers: { cookie } });

test('the page is allowed to run its inline script and styles (CSP), and is linked from /admin', async () => {
  const r = await fetch(`${http}/admin/usage`, { headers: { cookie } });
  assert.equal(r.status, 200);
  const csp = r.headers.get('content-security-policy') || '';
  const html = await r.text();
  assert.match(html, /<script>/, 'the page uses an inline script');
  const directive = (name) => (csp.split(';').map((s) => s.trim()).find((s) => s.startsWith(`${name} `)) || csp.split(';').map((s) => s.trim()).find((s) => s.startsWith('default-src ')) || '');
  assert.match(directive('script-src'), /'unsafe-inline'/, 'inline <script> must be allowed or the page is blank');
  assert.match(directive('style-src'), /'unsafe-inline'/, 'inline <style> and style="" must be allowed');
  assert.match(directive('connect-src') || "'self'", /'self'/, 'the page fetches /admin/api');
  assert.match(await (await fetch(`${http}/admin`, { headers: { cookie } })).text(), /href="\/admin\/usage"/);
});

test('a real class code (upper case) and a Japanese name: recorded, listed, opened, written to DATA_DIR and read back', async () => {
  const room = await new Client(ws).joinOrCreate('class', { classCode: 'Sakura-1', name: 'たろう' });
  await sleep(2600);
  // 部屋の 中の クラスは 小文字（ClassRoom.sanitizeClassCode）
  const st = server.usage.peek('sakura-1', 'たろう');
  assert.ok(st, 'the tick writes usage in production mode with the file store');
  const o = await (await api('/usage/overview?days=7')).json();
  assert.equal(o.ok, true); assert.ok(o.kpi.users >= 1); assert.ok(o.classes.includes('sakura-1'));
  assert.ok(o.trackingSince, 'the page can say since when web usage is tracked');
  const c = await (await api('/usage/class?days=7&class=Sakura-1')).json();
  assert.equal(c.ok, true, 'an upper-case class code from the URL is accepted');
  assert.ok(c.rows.some((r) => r.name === 'たろう' && r.class === 'sakura-1'));
  const s = await api(`/usage/student?days=7&class=sakura-1&name=${encodeURIComponent('たろう')}`);
  assert.equal(s.status, 200, 'a Japanese name opens the student page');
  const d = await s.json(); assert.equal(d.name, 'たろう'); assert.equal(d.tracking, true);
  const csv = await api(`/usage/student.csv?days=7&class=sakura-1&name=${encodeURIComponent('たろう')}`);
  assert.equal(csv.status, 200);
  await room.leave(true);
  await sleep(300);
  // 閉じると usage.json が DATA_DIR に 書かれ、つぎの 起動で 読みもどせる
  await server.usage.save();
  const file = pathJoin(dir, 'usage.json');
  assert.ok(existsSync(file), 'usage.json is written to DATA_DIR (the Fly volume)');
  assert.ok(JSON.parse(readFileSync(file, 'utf8')).students['sakura-1|たろう']);
  const again = await new UsageStore(file).init({ autosave: false });
  const back = again.peek('sakura-1', 'たろう');
  assert.ok(back && Object.values(back.d)[0].on >= 2, 'read back after a restart');
  assert.equal(back.s.length, 1);
});

test('Roblox play (roblox_events) shows up: minutes, logins, answers, worlds; web events are not counted twice', async () => {
  const now = Date.parse('2026-11-25T18:00:00+09:00');
  const usage = await new UsageStore(null, { now: () => now }).init({ autosave: false });
  // Web の 子（同じ 子が Roblox でも あそぶ）
  usage.join('w1', 'iac1', 'Hana', { device: 'tablet', now: now - 120e3 });
  for (let i = 0; i < 60; i += 1) usage.sample('w1', 'iac1', 'Hana', { active: true, space: 'main', now: now - 120e3 + i * 1000 });
  const ev = (id, type, username, data, ts, extra = {}) => ({ id, type, username, ts, world: 'fishing', place_id: '139', class_code: '', data_json: JSON.stringify(data), ...extra });
  const events = [
    ev('a', 'session', 'rbx_hana', { seconds: 600, coinsEarned: 5 }, now - 3600e3),
    ev('b', 'quiz', 'rbx_hana', { correct: true }, now - 3500e3),
    ev('c', 'quiz', 'rbx_hana', { correct: false }, now - 3400e3),
    ev('d', 'quiz', 'rbx_hana', { correct: true, retry: true }, now - 3300e3),
    ev('e', 'session', 'Ken', { seconds: 300 }, now - 86400e3, { class_code: 'IAC1', world: 'hut' }),
    ev('f', 'quiz', 'Hana', { correct: true, source: 'web' }, now - 100e3, { place_id: 'web', source: 'web', class_code: 'iac1' }),
    ev('g', 'session', 'nobody', { seconds: 999 }, now - 3600e3),
  ];
  const store = {
    listClassCodes: () => ['iac1'],
    listClass: (c) => (c === 'iac1' ? [{ class: 'iac1', name: 'Hana', role: 'student' }] : []),
    loadPlayer: async (c, n) => (c === 'iac1' && n === 'Hana' ? { class: 'iac1', name: 'Hana', level: 2 } : null),
    listRobloxEvents: async ({ since = 0, username = '' } = {}) => events.filter((e) => e.ts >= since && (!username || e.username.toLowerCase() === username.toLowerCase())),
  };
  const roblox = { childFor: (u) => (u === 'rbx_hana' ? { class: '*', name: 'Hana' } : null), usernameFor: (c, n) => (n === 'Hana' ? 'rbx_hana' : n) };
  const service = createUsageService({ usage, store, roblox, now: () => now, cacheMs: 0 });
  const o = await service.overview({ days: 7 });
  assert.equal(o.kpi.users, 2, 'Hana (web + Roblox) and Ken (Roblox only); unknown class is skipped');
  assert.equal(o.kpi.onMin, 1 + 10 + 5);
  assert.equal(o.kpi.answers, 2, 'first answers from Roblox only (retry and web rows are not counted again)');
  assert.ok(o.spaces.some((s) => s.key === 'roblox:fishing'));
  assert.equal(o.labels['roblox:fishing'], 'Roblox・さかなつり');
  const rows = await service.rows({ days: 7 });
  assert.deepEqual(rows.map((r) => `${r.class}|${r.name}`).sort(), ['iac1|Hana', 'iac1|Ken']);
  const hana = rows.find((r) => r.name === 'Hana');
  assert.equal(hana.onMin, 11); assert.equal(hana.answers, 2); assert.equal(hana.accuracy, 50);
  const d = await service.student({ cls: 'iac1', name: 'Hana', days: 7 });
  assert.equal(d.tracking, true); assert.equal(d.roblox, true);
  assert.ok(d.sessions.some((s) => s.device === 'roblox'));
  const ken = await service.student({ cls: 'iac1', name: 'Ken', days: 7 });
  assert.ok(ken, 'a Roblox-only child opens'); assert.equal(ken.tracking, false); assert.equal(ken.roblox, true);
  usage.join('w2', 'iac1', 'Web', { now: now - 5000 }); usage.sample('w2', 'iac1', 'Web', { now: now - 4000 });
  assert.equal((await service.student({ cls: 'iac1', name: 'Web', days: 7 })).roblox, false, 'a web-only child is not labelled as Roblox');
  assert.equal(ken.totals.onMin, 5); assert.equal(ken.totals.logins, 1);
  // 保存は しない（Roblox の 行は store に ある）
  assert.equal(usage.peek('iac1', 'Ken'), null);
  const [big] = robloxDays([{ source: 'roblox', ts: now, type: 'session', data: { seconds: 1e9 } }], { childOf: () => ({ key: 'x|y', c: 'x', n: 'y' }), now });
  assert.equal(Object.values(big.d)[0].on, 6 * 3600, 'one session is capped at 6 hours');
});
