'use strict';
// r16-perf-skyline Step 1(2026-12-20 业主):pages/play 按官方迁移指引切 Skyline 的骨架。
// 文档:developers.weixin.qq.com/miniprogram/dev/framework/runtime/skyline/migration/(必要配置项)、
//       …/skyline/migration/best-practice.html(按需注入 / 全局样式重置)、…/ability/lazyload.html(按需注入)。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '../..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

test('pages/play 按迁移指引开 Skyline:页面 renderer skyline + glass-easel,app 按需注入 + rendererOptions.skyline 五项', () => {
  const page = JSON.parse(read('pages/play/index.json'));
  assert.equal(page.renderer, 'skyline');
  assert.equal(page.componentFramework, 'glass-easel');
  const app = JSON.parse(read('app.json'));
  assert.equal(app.lazyCodeLoading, 'requiredComponents');
  assert.notEqual(app.renderer, 'skyline', '只在 pages/play 开,其他页仍是 WebView(渐进式迁移)');
  assert.deepEqual(app.rendererOptions.skyline, { defaultDisplayBlock: true, defaultContentBox: true, tagNameStyleIsolation: 'legacy', enableScrollViewAutoSize: true, keyframeStyleIsolation: 'legacy', disableABTest: true, sdkVersionBegin: '3.1.0', sdkVersionEnd: '15.255.255' });   // 业主 12-20 全量 Skyline:官方 migration/release.html「不经 AB 实验而默认打开」;End 填最大值
});

test('pages/play 不同步 require 别的分包(playkit 还没下载时整页 module is not defined;DevTools Skyline 骨架首跑即报)', () => {
  const offenders = [];
  (function walk(dir) {
    for (const e of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
      const rel = dir + '/' + e.name;
      if (e.isDirectory()) { walk(rel); continue; }
      if (!/\.js$/.test(e.name)) continue;
      const src = read(rel).replace(/require\.async\([^)]*\)/g, '');
      const re = /require\(\s*'([^']+)'\s*\)/g; let m;
      while ((m = re.exec(src))) {
        const target = path.posix.normalize(path.posix.join(path.posix.dirname(rel), m[1]));
        if (/^pages\/(?!play\/)/.test(target)) offenders.push(rel + ' → ' + target);
      }
    }
  })('pages/play');
  assert.deepEqual(offenders, []);
});

test('罗盘开关计数:pages/play 与 pages/playkit 两份 compass-ref 共用同一个 wx 上的计数(谁关都不掐另一个)', () => {
  assert.equal(read('pages/play/utils/compass-ref.js'), read('pages/playkit/utils/compass-ref.js'));
  const A = require('../../pages/play/utils/compass-ref.js');
  const B = require('../../pages/playkit/utils/compass-ref.js');
  assert.notStrictEqual(A, B, '两份是不同模块');
  let starts = 0; let stops = 0;
  const w = { startCompass(o) { starts++; if (o && o.success) o.success({}); if (o && o.complete) o.complete({}); }, stopCompass(o) { stops++; if (o && o.success) o.success({}); if (o && o.complete) o.complete({}); } };
  A.start(w, () => {}); B.start(w, () => {});
  assert.equal(starts, 1, '第二个用的人不再真开');
  assert.equal(A._count(w), 2); assert.equal(B._count(w), 2);
  A.stop(w); assert.equal(stops, 0, '还有人在用:不真关');
  B.stop(w); assert.equal(stops, 1);
});
