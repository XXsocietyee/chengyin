'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const ROOT = path.join(__dirname, '..');
const XCX = process.env.PROBE_XCX || path.join(ROOT, '../..');
const DIE = process.env.PROBE_DIE || path.join(XCX, 'pages/playrun/components/run-die');
const out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'probe-')), 'app');
execFileSync('node', [path.join(ROOT, 'build.js'), out, DIE, XCX]);

const node = () => ({
  width: 0, height: 0, getContext: () => null,
  requestAnimationFrame: (f) => setTimeout(f, 16), cancelAnimationFrame: clearTimeout,
});

test('拼出来的工程文件齐全，引用的页面和组件都在', () => {
  const app = JSON.parse(fs.readFileSync(path.join(out, 'app.json'), 'utf8'));
  [...app.pages, 'pkg/blank', 'components/stack/index', 'components/ask/index', 'pkg/box/index'].forEach((p) => {
    ['.js', '.json', '.wxml'].forEach((e) => assert.ok(fs.existsSync(path.join(out, p + e)), p + e));
  });
  assert.match(JSON.parse(fs.readFileSync(path.join(out, 'project.config.json'), 'utf8')).appid, /^wx/);
});

test('不会清掉别人的目录', () => {
  const other = fs.mkdtempSync(path.join(os.tmpdir(), 'other-'));
  fs.writeFileSync(path.join(other, 'a.txt'), '1');
  assert.throws(() => execFileSync('node', [path.join(ROOT, 'build.js'), other, DIE, XCX], { stdio: 'pipe' }));
  assert.ok(fs.existsSync(path.join(other, 'a.txt')));
});

test('帧数算得对', () => {
  const { frames } = require(path.join(out, 'lib/stats.js'));
  assert.deepEqual(frames([20, 20, 20, 20, 420]), { fps: 10, worst: 420, p95: 20, stall: 1, n: 5 });
});

test('真骰子能连着滚两次，滚完能收', async () => {
  global.wx = { createOffscreenCanvas: () => ({ getContext: () => null }) };
  const { openDie, rollMany, meter } = require(path.join(out, 'lib/kit.js'));
  const c = node();
  const m = meter(c);
  const d = openDie(c, 390, 844, { dpr: 1 });
  await new Promise((r) => { setTimeout(r, 900); });
  await rollMany(d.die, 2);
  d.scene.free();
  assert.ok(m.stop().length > 50);
});

test('每一项出错都接着跑下一项；跑到一半没了，下次记成闪退并接着跑', async () => {
  const store = { 'probe-run-1': { rows: [], cur: 'size' } };
  const pages = [];
  Object.assign(global, { Page: (p) => { pages.push(p); } });
  let opened = '';
  const no = () => { throw new Error('这里没有'); };
  global.wx = new Proxy({
    getStorageSync: (k) => store[k], setStorageSync: (k, v) => { store[k] = JSON.parse(JSON.stringify(v)); }, setKeepScreenOn() {},
    getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844, pixelRatio: 3 }), getDeviceInfo: () => ({}), getAppBaseInfo: () => ({}),
    navigateTo: ({ url }) => { opened = url; }, navigateBack() {},
  }, { get: (t, k) => t[k] || no });
  require(path.join(out, 'pages/index/index.js'));
  require(path.join(out, 'pages/run/index.js'));
  const [page, run] = pages;
  for (const p of pages) {
    p.data = { ...p.data };
    p.setData = function set(o, cb) { Object.assign(this.data, o); if (cb) cb(); };
    p.createSelectorQuery = () => ({ select: () => ({ fields() {} }), exec: (f) => f([null]) });
  }
  page.onLoad();
  assert.equal(page.data.again, '画布能多大');
  await page.start();
  assert.equal(opened, '/pages/run/index');
  await run.onLoad();
  page.onShow();
  assert.equal(page.data.step, 'look');
  const { suite } = require(path.join(out, 'lib/suite.js'));
  assert.equal(run.log.rows.length, suite.length + 2);
  assert.match(run.log.rows.find((r) => r.id === 'size').text, /闪退/);
  assert.match(run.log.rows.find((r) => r.id === 'die2').text, /没跑成/);
});

test('Skyline 不回话时，5 秒就换页', async () => {
  const { nodes } = require(path.join(out, 'lib/kit.js'));
  const t = Date.now();
  await assert.rejects(nodes({ createSelectorQuery: () => ({ select: () => ({ fields() {} }), exec() {} }) }, ['a']), /拿不到画布/);
  assert.ok(Date.now() - t < 5500);
});
