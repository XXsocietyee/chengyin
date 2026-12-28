'use strict';
// BUG-17(真机:同一进程玩几条路线后 PSS 从 1.39 GB 涨到 3.4–4.2 GB、Graphics 1.2–1.5 GB):
// 离屏画布 / 画布 Image 的位图在原生堆,JS 这头只是个小对象,GC 不急着收 —— 用完就缩到 0 / 清 src。
// 官方:运行时内存 developers.weixin.qq.com/miniprogram/dev/framework/performance/tips/runtime_memory.html
//   (unload 时释放持有的对象、解绑监听、清定时器;wx.onMemoryWarning 时释放暂时不用的对象)。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '../..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

/** 假离屏画布:记下建了几张、最后尺寸 */
function fakeWx(extra) {
  const made = [];
  const ctx = new Proxy({ getImageData: () => ({ data: new Uint8ClampedArray(16) }), measureText: () => ({ width: 10 }) }, { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => { t[k] = v; return true; } });
  const w = Object.assign({
    made,
    createOffscreenCanvas(o) {
      const imgs = [];
      const cv = { width: o.width, height: o.height, imgs, getContext: () => ctx, toDataURL: () => 'data:image/png;base64,AAA',
        createImage() { const im = { width: 4000, height: 3000, _src: '', set src(v) { this._src = v; if (v && this.onload) setTimeout(() => this.onload(), 0); }, get src() { return this._src; } }; imgs.push(im); return im; } };
      made.push(cv); return cv;
    },
    canvasToTempFilePath(o) { o.success({ tempFilePath: 'wxfile://tmp/x.jpg' }); },
  }, extra || {});
  return w;
}
function withWx(w, fn) { const old = global.wx; global.wx = w; try { return fn(); } finally { global.wx = old; } }

test('flat-map.render(雷达 ≤ 3 s 一张 / 导航弹层每次一张):导出 dataURL 后画布缩到 0', () => {
  const FM = require('../../pages/playkit/utils/flat-map.js')(require('../helpers/route-fly.js'));
  const w = fakeWx();
  const url = withWx(w, () => FM.render(132, 132, 2, () => {}));
  assert.equal(url, 'data:image/png;base64,AAA');
  assert.equal(w.made.length, 1); assert.equal(w.made[0].width, 0); assert.equal(w.made[0].height, 0);
});

test('fly-street.bake:自己建的画布导完缩到 0;调用方递进来的画布不动', () => {
  const FS = require('../../pages/playkit/utils/fly-street.js');
  const L = { W: 800, H: 600, path: [{ x: 10, y: 10 }, { x: 700, y: 500 }] };
  const w = fakeWx();
  withWx(w, () => FS.bake(L, 'dark'));
  assert.equal(w.made.length, 1); assert.equal(w.made[0].width, 0);
  const own = w.createOffscreenCanvas({ width: 50, height: 50 });
  withWx(w, () => FS.bake(L, 'dark', { canvas: own }));
  assert.equal(own.width, 50, '调用方的画布由调用方管');
});

test('proto-world.free:星尘 / 纸本 / 末世的离屏层缩到 0 并摘掉引用', () => {
  const PW = require('../../pages/play/utils/proto-world.js');
  const pw = { neb: { width: 500, height: 900 }, bgc: { width: 390, height: 844 }, glass: null };
  const neb = pw.neb, bgc = pw.bgc;
  PW.free(pw); PW.free(null);
  assert.equal(neb.width, 0); assert.equal(bgc.height, 0); assert.equal(pw.neb, null); assert.equal(pw.bgc, null);
});

test('出发页背景(_briefBg):烘完那一帧就把整屏离屏画布与原型 World 的层放掉', () => {
  const src = read('subpackagePass/play/utils/play-fly-acts.js');
  // r17-L07:导出改成临时文件(异步),画布与 World 的层在导出回调里放掉;没烘出来 / 退回 dataURL 时同样放掉
  assert.match(src, /const finish = \(\) => \{ cv\.width = cv\.height = 0; protoWorld\.free\(pw\); \};/);
  assert.match(src, /if \(!bake\(\)\) \{ finish\(\); return; \}/);
  assert.match(src, /success: \(res\) => \{ if \(res && res\.tempFilePath\) \{ put\(res\.tempFilePath\); finish\(\); \} else viaDataUrl\(\); \}/);
  assert.match(src, /const viaDataUrl = \(\) => \{[^\n]*put\(url\); finish\(\); \};/);
});

test('dark-frame:判完黑帧就清掉整张相机原图并缩画布', async () => {
  const DF = require('../../pages/playkit/utils/dark-frame.js');
  const w = fakeWx();
  const old = global.wx; global.wx = w;
  try { await DF.darkFrame('wxfile://tmp/photo.jpg'); } finally { global.wx = old; }
  const cv = w.made[0];
  assert.equal(cv.width, 0); assert.equal(cv.imgs[0].src, '');
});

test('分享海报 paint / monoPhoto:导出临时图后画布缩 0、照片与码图放掉', async () => {
  const P = require('../../pages/playkit/components/proto-sheets/poster.js');
  const w = fakeWx();
  const old = global.wx; global.wx = w;
  try {
    assert.equal(await P.monoPhoto('wxfile://tmp/a.jpg'), 'wxfile://tmp/x.jpg');
    assert.equal(await P.paint({ photo: 'wxfile://tmp/a.jpg', qr: 'wxfile://tmp/q.png', stats: [] }), 'wxfile://tmp/x.jpg');
  } finally { global.wx = old; }
  assert.equal(w.made.length, 2);
  w.made.forEach((cv) => { assert.equal(cv.width, 0); cv.imgs.forEach((im) => assert.equal(im.src, '')); });
});

test('签到卡 / 码 / 路线卡:用完放位图(源码锚点)', () => {
  assert.match(read('pages/playkit/components/playkit-dailysign/index.js'), /entry\.cv\.width = entry\.cv\.height = 0; if \(photo\) photo\.src = '';/);
  const qr = read('pages/playkit/components/cy/dot-qr/index.js');
  assert.match(qr, /off\.width = off\.height = 0; img\.src = ''/, '取样画布按原图尺寸建,取完矩阵就放');
  assert.match(qr, /detached\(\) \{[^\n]*this\._logo = this\._cv = this\._ctx = null/);
  assert.match(read('pages/play/index.js'), /routeCard\.drawCard\(g, full, 1, img, base, medalImg\); \[img, base, medalImg\]\.forEach\(\(i\) => \{ if \(i\) \{ i\.onload = i\.onerror = null; i\.src = ''; \} \}\);/);
});

test('内存告警模块在 playkit,游玩页 onLoad 用 require.async 装上(不占 pages/play、不同步跨包 require)', () => {
  const js = read('pages/play/index.js');
  assert.match(js, /require\.async\('\.\.\/playkit\/utils\/play-memory\.js'\)\.then\(\(m\) => m\.install\(\), \(\) => \{\}\)/);
  assert.ok(!fs.existsSync(path.join(ROOT, 'pages/play/utils/play-memory.js')));
  assert.doesNotMatch(js, /require\('\.\.\/playkit\//);
});
