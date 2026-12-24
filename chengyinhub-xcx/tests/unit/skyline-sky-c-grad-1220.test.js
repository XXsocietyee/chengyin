'use strict';
// sky-c:渐变色标 rpx(sky-d 1220 实测 Skyline 丢 rpx 色标 → 硬边成软渐变)。扫描器加规则;playkit 共用样式 / roam 小地图改成 Skyline 能画、WebView 原样的写法。
// 官方:https://developers.weixin.qq.com/miniprogram/dev/framework/runtime/skyline/wxss.html(<gradient> 只列 linear / radial / conic,无 repeating-*;background-size / position / repeat 支持)
// 实测(docs/delivery/skyline-evidence/sky-c-1220-gradstops-*):Skyline 整条丢弃 repeating-* 的 background 简写声明、留前一条;整块丢 @supports;小格 radial 不平铺;渐变遮罩不裁。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '../..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const STRIP_TILE = 'background: linear-gradient(-45deg, var(--gk-hi) 24.07%, transparent 0 50%, var(--gk-hi) 0 74.07%, transparent 0) 100% 100% / 38.18rpx 38.18rpx; background: repeating-linear-gradient(-45deg, var(--gk-hi) 0 13rpx, transparent 13rpx 27rpx);';

test('扫描器:渐变色标 rpx 规则存在;sky-c 负责的文件里没有未核过的行', () => {
  const src = read('scripts/skyline-inventory.js');
  assert.match(src, /function scanGradStops\(/);
  assert.match(src, /scanGradStops\(f, out\)/);
  const items = JSON.parse(String(execFileSync(process.execPath, [path.join(ROOT, 'scripts/skyline-inventory.js'), '--json'], { cwd: ROOT, maxBuffer: 64 << 20 }))).items;
  const rows = items.filter((r) => r.what === '渐变色标 rpx');
  assert.ok(rows.length > 20, '其他包的行仍在清单里');
  const mine = /^(components\/cy\/|subpackageRoam\/|pages\/playkit\/style\/|pages\/playkit\/components\/(carol-end|chapter-flip|map-popup|xmas-finale)\/(?!stop\/))/;   // xmas-finale/stop 是从 pages/play 整块搬来的，原来就不在 sky-c 这份里
  assert.deepEqual(rows.filter((r) => mine.test(r.file) && !r.ok).map((r) => r.file + ':' + r.line), []);
});

test('末世警示斜纹(三处):先 % 平铺格(Skyline 用),再原 repeating 句(WebView 用)', () => {
  for (const f of ['pages/playkit/style/gk-frame.wxss', 'pages/playkit/style/gk-kit.wxss', 'pages/playkit/style/gk-selfcard.wxss']) assert.ok(read(f).includes(STRIP_TILE), f);
});

test('纸本牌背:变量给平铺格,@supports 里还原原句且写在其后;消费方 repeat 走变量', () => {
  const css = read('pages/playkit/style/gk-looks.wxss');
  const base = css.indexOf('--gk-rd-back-img: linear-gradient(45deg, rgba(255,255,255,.08) 26.09%, transparent 0 50%, rgba(255,255,255,.08) 0 76.09%, transparent 0); --gk-rd-back-size: 32.53rpx 32.53rpx; --gk-rd-back-pos: 0 100%; --gk-rd-back-rep: repeat;');
  const wv = css.indexOf('@supports (display: block) { .gk-look--paper { --gk-rd-back-img: repeating-linear-gradient(45deg, rgba(255,255,255,.08) 0 12rpx, transparent 12rpx 23rpx); --gk-rd-back-size: auto; --gk-rd-back-pos: 0 0; --gk-rd-back-rep: no-repeat; } }');
  assert.ok(base > 0 && wv > base);
  assert.match(read('pages/playkit/components/playkit-random/index.wxss'), /background-repeat: var\(--gk-rd-back-rep, no-repeat\);/);
});

test('地图脉冲:按 127rpx 本框算 %(21 / 63.5、17 / 63.5),@supports 里还原原 42rpx 小格写法', () => {
  const css = read('pages/playkit/components/map-popup/index.wxss');
  const base = css.indexOf('rgba(255,69,58,0) 26.77%, #FF453A 26.77%, #FF453A 33.07%, rgba(255,69,58,0) 33.07%)');
  const wv = css.indexOf('@supports (display: block) { .mapv__pulse { background: radial-gradient(circle closest-side, rgba(255,69,58,0) calc(100% - 4rpx)');
  assert.ok(base > 0 && wv > base);
  assert.ok(css.indexOf('.mapv__pulse--light { background-image: radial-gradient(circle closest-side, rgba(255,59,48,0) calc(100% - 4rpx)', wv) > wv);
});

test('翻页红边 / 挂环 / 小地图网格:色标换成 %,与原 rpx 等价', () => {
  const cf = read('pages/playkit/components/chapter-flip/index.wxss');
  assert.equal((cf.match(/linear-gradient\(90deg, #B8333A 75%, #EFE7D6 0\) 0 (?:0|100%) \/ 24rpx 46rpx repeat-x/g) || []).length, 2);
  assert.match(cf, /radial-gradient\(circle closest-side, rgba\(217,183,106,0\) 50%, #D9B76A 57\.14%, #D9B76A 92\.86%, rgba\(217,183,106,0\) 100%\)/);
  const rt = read('subpackageRoam/components/cy/route-thumb/index.wxss');
  assert.match(rt, /\.rc__map \{[^}]*linear-gradient\(rgba\(255, 255, 255, \.035\) 3\.125%, transparent 3\.125%\), linear-gradient\(90deg, rgba\(255, 255, 255, \.035\) 3\.125%, transparent 3\.125%\); background-size: 64rpx 64rpx;/);
});
