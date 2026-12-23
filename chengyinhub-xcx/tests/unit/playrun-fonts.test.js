'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const RUN = path.resolve(__dirname, '../../pages/playrun');
let asked = [];
let ok = true;
let renderer = 'skyline';
global.getCurrentPages = () => [{ renderer }];
global.wx = {
  loadFontFace: (o) => { asked.push(o); if (ok) o.success(); else o.fail(); },
  downloadFile: (o) => (ok ? o.success({ tempFilePath: 'tmp' }) : o.fail()),
  getFileSystemManager: () => ({ readFile: (o) => o.success({ data: 'QUJD' }) }),
};
const { loadFonts } = require(path.join(RUN, 'core/fonts.js'));
const idle = () => new Promise((r) => { setImmediate(r); });
const scopes = () => asked.map((o) => `${o.family} ${o.scopes.join('+')}`).sort();

test('下不到给 null，下一次还会再试', async () => {
  ok = false;
  assert.deepEqual(await loadFonts('stardust'), [null]);
  await idle();
  ok = true;
  asked = [];
  assert.deepEqual(await loadFonts('stardust'), ['CyMaShan']);
  await idle();
  assert.deepEqual(scopes(), ['CyMaShan native', 'CyMaShan webview+skyline']);
});

test('画布用网址，普通文字用读成代码的', () => {
  const by = (s) => asked.find((o) => o.scopes.includes(s)).source;
  assert.match(by('native'), /^url\("https:\/\/[^"]+\/fonts-1\/ma-shan-zheng\.woff2"\)$/);
  assert.equal(by('skyline'), 'url("data:font/woff2;base64,QUJD")');
});

test('文楷只有纸本下；装过的不再下', async () => {
  asked = [];
  assert.deepEqual(await loadFonts('paper'), ['CyMaShan', 'CyWenKai']);
  await idle();
  assert.deepEqual(scopes(), ['CyWenKai native', 'CyWenKai webview+skyline']);
  await loadFonts('paper');
  await idle();
  assert.equal(asked.length, 2);
});

test('普通页面不写 skyline；画布那份不重下', async () => {
  asked = [];
  renderer = 'webview';
  await loadFonts('stardust');
  await idle();
  assert.deepEqual(scopes(), ['CyMaShan webview']);
});
