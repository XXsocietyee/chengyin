'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const RUN = path.resolve(__dirname, '../../pages/playrun');
let asked = [];
let ok = true;
let renderer = 'skyline';
global.getCurrentPages = () => [{ renderer }];
const { fonts } = require(path.join(RUN, 'skins/assets-manifest.js'));
const SIZE = Object.fromEntries(fonts.map((f) => [f.files[0].file.split('/').pop(), f.files[0].bytes]));
const file = (bytes, head = 'wOF2') => { const b = Buffer.alloc(bytes); b.write(head); return b; };
const disk = new Map(); // 手机里的文件
let down = []; // 下了几次
let reply = (name) => ({ statusCode: 200, body: file(SIZE[name]) });
let full = false; // 手机存不下
const fs = {
  readFile: (o) => (disk.has(o.filePath) ? o.success({ data: disk.get(o.filePath).toString('base64') }) : o.fail()),
  mkdir: (o) => o.success(),
  copyFile: (o) => { if (full) { disk.set(o.destPath, file(9)); o.fail(); } else { disk.set(o.destPath, disk.get(o.srcPath)); o.success(); } },
  unlink: (o) => { disk.delete(o.filePath); o.success(); },
};
global.wx = {
  env: { USER_DATA_PATH: 'wxfile://usr' },
  loadFontFace: (o) => { asked.push(o); if (ok) o.success(); else o.fail(); },
  downloadFile: (o) => {
    const name = o.url.split('/').pop();
    down.push(name);
    if (!ok) { o.fail(); return; }
    const r = reply(name);
    const tempFilePath = `tmp-${name}`;
    disk.set(tempFilePath, r.body);
    o.success({ statusCode: r.statusCode, tempFilePath });
  },
  getFileSystemManager: () => fs,
};
const kept = () => [...disk.keys()].filter((k) => !k.startsWith('tmp'));
const { loadFonts } = require(path.join(RUN, 'core/fonts.js'));
// 换一个新开的小程序：装过的都忘了，手机里的文件还在
const reopen = () => {
  ['core/fonts.js', 'core/assets.js'].forEach((p) => { delete require.cache[path.join(RUN, p)]; });
  asked = [];
  down = [];
  return require(path.join(RUN, 'core/fonts.js')).loadFonts;
};
const idle = async () => { for (let i = 0; i < 20; i += 1) await new Promise((r) => { setImmediate(r); }); };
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
  assert.ok(by('skyline').startsWith('url("data:font/woff2;base64,d09GM'));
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

test('下好的存在手机里，下次打开直接读，不再下', async () => {
  assert.equal(kept().length, 2);
  await reopen()('paper');
  await idle();
  assert.deepEqual(down, []);
  assert.deepEqual(scopes(), ['CyMaShan native', 'CyMaShan webview', 'CyWenKai native', 'CyWenKai webview']);
});

test('不是 200、少了一截、不是字体：不用，也不存，下次再下', async () => {
  const bad = [
    (n) => ({ statusCode: 404, body: file(SIZE[n]) }),
    (n) => ({ statusCode: 200, body: file(SIZE[n] - 1) }),
    (n) => ({ statusCode: 200, body: file(SIZE[n], '<htm') }),
  ];
  const good = reply;
  for (const r of bad) {
    disk.clear();
    reply = r;
    const load = reopen();
    await load('stardust');
    await idle();
    assert.deepEqual(kept(), []);
    assert.deepEqual(scopes(), ['CyMaShan native']);
    reply = good;
    await load('stardust');
    await idle();
    assert.equal(kept().length, 1);
    assert.deepEqual(scopes(), ['CyMaShan native', 'CyMaShan webview']);
  }
});

test('手机里那份坏了就重下；存不下照样装，半份不留', async () => {
  const [name] = kept();
  disk.set(name, file(10));
  await reopen()('stardust');
  await idle();
  assert.equal(down.length, 1);
  assert.equal(disk.get(name).length, SIZE['ma-shan-zheng.woff2']);
  disk.clear();
  full = true;
  await reopen()('stardust');
  await idle();
  full = false;
  assert.deepEqual(scopes(), ['CyMaShan native', 'CyMaShan webview']);
  assert.deepEqual(kept(), []);
});

test('出发页叫过，故事页再叫：还是只下一次', async () => {
  disk.clear();
  const load = reopen();
  await Promise.all([load('paper'), load('paper')]);
  await idle();
  await load('paper');
  await idle();
  assert.equal(down.length, 2);
  assert.equal(asked.length, 4);
});
