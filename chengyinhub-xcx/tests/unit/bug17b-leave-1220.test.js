'use strict';
// BUG-17b(真机 z26 Q50:回首页能放掉 ~1 GB,但每条路线仍在进程里留下 +375–750 MB)。
// 自己的开发者工具副本(9514)里跑过两条路线 × 2 遍(出发前 → 飞越 → 章节门 → 正文 → 通关页)再回首页:
// 游玩页实例全部被回收(FinalizationRegistry 计数 4/4),JS 堆持平 —— 不是页面实例被挂住。
// 剩下能由代码释放的是逻辑层 canvas Image / 画布的原生位图(JS 侧只是小对象,GC 不急着收):
// 官方「运行时内存」developers.weixin.qq.com/miniprogram/dev/framework/performance/tips/runtime_memory.html
// (unload 时释放持有的对象;wx.onMemoryWarning 时释放暂时不用的对象)。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '../..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

/** 从源码里取一个对象方法(签名一行起,到同缩进的「},」止),当真函数用 */
function method(file, sig, indent) {
  const src = read(file);
  const at = src.indexOf(indent + sig);
  assert.ok(at >= 0, sig + ' 不在 ' + file);
  const end = src.indexOf('\n' + indent + '},', at);
  const oneLine = src.indexOf('\n', at);
  const body = src.slice(at + indent.length, src.slice(at, oneLine).trim().endsWith('},') ? oneLine - 1 : end + indent.length + 2);
  return new Function('return ({' + body + '})')()[sig.replace(/\(.*$/, '')];
}
const fakeImg = () => ({ src: 'wxfile://tmp/a.jpg', onload() {}, onerror() {} });

test('游玩页 onUnload:先 _flyFree 再摘 _flatImgObj(原来先置 null,解出的飞越底图放不到)', () => {
  const js = read('pages/play/index.js');
  assert.match(js, /if \(this\._flyFree\) this\._flyFree\(\); this\._flatImgObj = null;/);
  assert.doesNotMatch(js, /this\._flatImgObj = null; if \(this\._flyFree\) this\._flyFree\(\);/);
  // 真调一次:按卸载这一行的顺序,底图的 src 被清、画布缩到 0
  const PF = require('../../pages/play/utils/play-fly.js');
  const img = fakeImg(), cv = { width: 1, height: 1 }, routeCv = { width: 750, height: 1000 };
  const page = Object.assign({}, PF.methods(), { _flatImgObj: { img, cv, src: 'x' }, _routeCv: routeCv });
  if (page._flyFree) page._flyFree(); page._flatImgObj = null;
  assert.equal(img.src, ''); assert.equal(cv.width, 0); assert.equal(routeCv.width, 0);
});

test('结算页 onUnload:分享卡画布缩 0、勋章 / 字标图清 src', () => {
  assert.match(read('subpackageJourney/pages/settle/index.js'), /onUnload\(\) \{ this\._gone = true; this\._unloaded = true; this\._clearTimers\(\); this\._freeCard\(\); \}/);
  const freeCard = method('subpackageJourney/pages/settle/index.js', '_freeCard() {', '  ');
  const medal = fakeImg(), logo = fakeImg(), cv = { width: 1125, height: 2001 };
  const page = { _medalCache: medal, _logo: logo, _cv: cv };
  freeCard.call(page);
  assert.equal(medal.src, ''); assert.equal(logo.src, ''); assert.equal(medal.onload, null);
  assert.equal(cv.width, 0); assert.equal(cv.height, 0);
  assert.equal(page._cv, null); assert.equal(page._medalCache, null);
  freeCard.call({});   // 没画过卡也不抛
});

test('物品卡揭晓:整张相机原图与抠图演完 / 收起就清 src', () => {
  const f = 'pages/playkit/components/playkit-objectcard/index.js';
  const src = read(f);
  assert.match(src, /_animate\(stage, photo, cut, box\) \{\n {6}this\._imgs = \[photo, cut\];/);
  assert.match(src, /this\._loop = null;\n {10}this\._dropImgs\(\);/, '定格那一帧之后放');
  assert.match(src, /_stopAll\(\) \{\n {6}this\._dropImgs\(\);/, '收起 / 卸载时放');
  const drop = method(f, '_dropImgs() {', '    ');
  const a = fakeImg(), b = fakeImg(); const host = { _imgs: [a, b] };
  drop.call(host); drop.call(host);
  assert.equal(a.src, ''); assert.equal(b.src, ''); assert.equal(host._imgs, null);
});

test('圣诞通关卡 / 颂歌合集图:导出后放照片解码并缩画布', () => {
  assert.match(read('pages/playkit/components/xmas-finale/index.js'), /complete: \(\) => \{ ims\.forEach\(\(im\) => \{ if \(im\) im\.src = ''; \}\); canvas\.width = canvas\.height = 0; \}/);
  assert.match(read('pages/playkit/components/carol-end/index.js'), /complete: \(\) => \{ \[logo\]\.concat\(ims\)\.forEach\(\(im\) => \{ if \(im\) im\.src = ''; \}\); cv\.width = cv\.height = 0; \}/);
});

test('泄漏体检:认得连写置 0、createImage 要清 src、覆盖结算 / 战报;随包文件里没有可疑项', () => {
  const out = require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'scripts/play-leak-audit.js'), '--json'], { encoding: 'utf8' });
  const r = JSON.parse(out);
  assert.ok(r.rows.some((x) => /subpackageJourney\/pages\/settle/.test(x.file) && x.what === 'createImage'));
  const bad = r.rows.filter((x) => x.ok === false).map((x) => x.file);
  // 剩下的两处都不随包(包体图里不可达):album-glass 无人引用,weather-live 自 BUG-17 起无调用方
  assert.deepEqual([...new Set(bad)].sort(), ['pages/playkit/components/album-glass/index.js', 'pages/playkit/utils/weather-live.js']);
});
