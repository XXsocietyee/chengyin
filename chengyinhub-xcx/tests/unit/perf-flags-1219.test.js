'use strict';
// routes16-1219 perf 第三轮:阅读面效果构建期开关(真机 A/B)。off: [] = 现状;每一项在调用处都有闸。
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '../..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const FILE = path.join(ROOT, 'pages/play/utils/perf-flags.js');

function load(off) {
  delete require.cache[FILE];
  const src = fs.readFileSync(FILE, 'utf8').replace('module.exports = { off: [] }', 'module.exports = { off: ' + JSON.stringify(off) + ' }');
  const m = { exports: {} };
  // eslint-disable-next-line no-new-func
  new Function('module', 'exports', 'require', src)(m, m.exports, require);
  return m.exports;
}

test('默认 off: [] = 现状:什么都不关', () => {
  const PF = require(FILE);
  assert.deepEqual(PF.off, []);
  assert.deepEqual(PF.data, { pf: {}, pfOff: ',,', pfCls: '' });
  assert.equal(PF.has('hero'), false);
});

test('写进 off 的名字:has / 模板 pf / wxs 用的 pfOff / 根节点类', () => {
  const PF = load(['hero', 'blur', 'cards', 'nope']);
  assert.equal(PF.has('hero'), true); assert.equal(PF.has('wfx'), false); assert.equal(PF.has('nope'), false);
  assert.deepEqual(PF.data.pf, { hero: true, blur: true, cards: true });
  assert.equal(PF.data.pfOff, ',hero,blur,cards,');
  assert.equal(PF.data.pfCls, 'pf-off-blur pf-off-cards');
});

test('每一项在调用处都有闸', () => {
  const wxs = read('pages/play/utils/wxs/story-lines.wxs');
  assert.match(wxs, /PF = ds\.pf \|\| '';/);
  assert.match(wxs, /lines\(host, ins, !!ds\.star && !off\('lines'\)\)/);
  assert.match(wxs, /if \(!H \|\| off\('hero'\)\) return;/);
  assert.match(wxs, /if \(!off\('bgfx'\)\) surfaces\(/);
  assert.match(wxs, /if \(off\('bgfx'\)\) return;/);
  assert.match(wxs, /!FX\.on && !off\('wfx'\)/);
  const wxml = read('pages/play/index.wxml');
  assert.match(wxml, /data-pf="\{\{pfOff\}\}"/);
  assert.match(wxml, /<view class="chfull \{\{pfCls\}\} /);
  assert.match(read('pages/play/index.js'), /\.\.\.perfFlags\.data,/);
  assert.match(read('pages/play/utils/tilt.js'), /if \(PF\.has\('tilt'\)\) return\n/);
  const look = read('pages/play/utils/play-look.js');
  assert.match(look, /PF\.has\('textfx'\)\) return \{\};/);
  assert.match(look, /if \(PF\.has\('bgfx'\)\) return;/);
  assert.match(look, /lookCityVideo: PF\.has\('bgfx'\) \? '' : cityBg\.cityVideoFor\(look\)/);
  assert.match(look, /wfxKind: PF\.has\('wfx'\) \? '' : protoWorld\.particlesFor/);
  assert.match(look, /if \(PF\.has\('wfx'\)\) return;\n\s*this\.setData\(\{ wfxKind: kind/);
  const top = read('pages/play/utils/play-topbar.js');
  assert.match(top, /if \(PF\.has\('radar'\)\) on = false;/);
  assert.match(top, /PF\.has\('hud'\)\) return;/);
  assert.match(read('pages/play/utils/flow-walk.js'), /if \(PF\.has\('hud'\) && this\.data\.chapterFull\) return/);
  const css = read('pages/play/flow.wxss');
  assert.match(css, /\.chfull\.pf-off-blur view[^{]*\{ -webkit-backdrop-filter:none !important; backdrop-filter:none !important; \}/);
  assert.match(css, /\.chfull\.pf-off-cards \.lk-card[^{]*\{ box-shadow:none !important;/);
});
