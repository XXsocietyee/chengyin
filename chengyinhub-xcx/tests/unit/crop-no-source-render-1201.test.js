'use strict';
// A-02(12-01 验收):直开裁剪页(无图源)冻住模拟器。无源三态不能挂在带 WXS 观察器 / catchtouch 手势的舞台上,
// 手势舞台只在 ready 时挂载;直开时同步落到无源空态,不挂 3s 等图定时器。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createRequire } = require('node:module');

const DIR = path.resolve(__dirname, '../../pages/crop');
const wxml = fs.readFileSync(path.join(DIR, 'index.wxml'), 'utf8');

function stageTags() {
  return wxml.match(/<view\b[^>]*class="crop__stage\b[^>]*>/g) || [];
}

test('无源/读图失败/等图三态所在舞台不挂 WXS 观察器和手势', () => {
  const tags = stageTags();
  assert.equal(tags.length, 2, '无图舞台与手势舞台各一个');
  const [empty, gesture] = tags;
  assert.match(empty, /wx:if="\{\{sourceState !== 'ready'\}\}"/);
  assert.doesNotMatch(empty, /change:pose|cg\.|catchtouch/);
  assert.match(gesture, /wx:else/);
  assert.match(gesture, /change:pose="\{\{cg\.syncPose\}\}"/);
  assert.match(gesture, /catchtouchstart="\{\{cg\.start\}\}"/);
  const emptyBody = wxml.slice(wxml.indexOf(empty), wxml.indexOf(gesture));
  assert.match(emptyBody, /kind="missing-param" title="\{\{L\.noImage\}\}"/);
  assert.equal(require('../../pages/crop/i18n/crop.js').zh.noImage, '没有可裁剪的图片');
  assert.match(emptyBody, /sourceState === 'error'/);
  assert.match(emptyBody, /sourceState === 'waiting'/);
});

test('没有 opener 通道直开:同步进无源态,不挂定时器', () => {
  const FILE = path.join(DIR, 'index.js');
  let def;
  const timers = [];
  vm.runInNewContext(fs.readFileSync(FILE, 'utf8'), {
    Page: (v) => { def = v; },
    getApp: () => ({ globalData: {} }),
    wx: { getWindowInfo: () => ({ windowWidth: 375, windowHeight: 667, statusBarHeight: 20, screenHeight: 667, safeArea: { bottom: 667 } }) },
    require: createRequire(FILE),
    console,
    setTimeout(fn) { timers.push(fn); return timers.length; },
    clearTimeout() {},
  }, { filename: FILE });
  const page = Object.assign({}, def, {
    data: JSON.parse(JSON.stringify(def.data)),
    setData(patch) { Object.assign(this.data, patch); },
    getOpenerEventChannel: () => null,
  });
  page.onLoad();
  assert.equal(page.data.sourceState, 'missing');
  assert.equal(page.data.ready, false);
  assert.equal(timers.length, 0);
});
