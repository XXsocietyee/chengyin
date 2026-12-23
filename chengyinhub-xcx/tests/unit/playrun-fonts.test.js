'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const RUN = path.resolve(__dirname, '../../pages/playrun');
const asked = [];
let ok = true;
global.wx = { loadFontFace: (o) => { asked.push(o); if (ok) o.success(); else o.fail(); } };
const { loadFonts } = require(path.join(RUN, 'core/fonts.js'));

test('下不到给 null，下一次还会再试', async () => {
  ok = false;
  assert.deepEqual(await loadFonts('stardust'), [null]);
  ok = true;
  assert.deepEqual(await loadFonts('stardust'), ['CyMaShan']);
  assert.equal(asked.length, 2);
});

test('画布也能用，地址是绝对的', () => {
  assert.deepEqual(asked[1].scopes, ['webview', 'native']);
  assert.match(asked[1].source, /^url\("https:\/\/[^"]+\/fonts-1\/ma-shan-zheng\.woff2"\)$/);
});

test('文楷只有纸本下；装过的不再下', async () => {
  assert.deepEqual(await loadFonts('paper'), ['CyMaShan', 'CyWenKai']);
  assert.equal(asked.length, 3);
  await loadFonts('paper');
  assert.equal(asked.length, 3);
});
