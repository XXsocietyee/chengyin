// 2026-12-27 G (Story Reader) 首刀:
// 1. 相册照片带关闭自动滚动(autoplay="{{false}}")
// 2. 全屏相册挂载 <cy-album-glass> 且带「合上」按钮绑定 closeAlbum
// 3. 章节背景切换只做 opacity 交叉淡入淡出,并遵循减弱动态
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const wxml = fs.readFileSync(path.resolve(__dirname, '../../pages/play/index.wxml'), 'utf8');
const wxss = fs.readFileSync(path.resolve(__dirname, '../../pages/play/index.wxss'), 'utf8');
const playLook = require('../../pages/play/utils/play-look.js');

test('相册照片带关闭自动滚动(autoplay="{{false}}")', () => {
  const strip = wxml.match(/<swiper class="chfull__album-strip"[^>]*>/);
  assert.ok(strip, '未找到 .chfull__album-strip');
  assert.match(strip[0], /autoplay="\{\{false\}\}"/);
  assert.doesNotMatch(strip[0], /autoplay="\{\{!reducedMotion\}\}"/);
});

test('全屏相册挂载 cy-album-glass 且「合上」按钮绑定 closeAlbum', () => {
  const block = wxml.match(/<view wx:if="\{\{album\.show && !carol\}\}" class="album"[\s\S]*?<\/view>\s*<\/view>/);
  assert.ok(block, '未找到全屏 .album 挂载块');
  assert.match(block[0], /<cy-album-glass\b[^>]*images="\{\{album\.images\}\}"[^>]*cur="\{\{album\.cur\}\}"/);
  assert.match(block[0], /<view[^>]*class="album__close"[^>]*bindtap="closeAlbum"[^>]*>合上<\/view>/);
});

test('章节背景样式只使用 opacity 过渡并在减弱动态时关闭', () => {
  const rule = wxss.match(/\.look-tint,\s*\.look-city,\s*\.pw-bg\s*\{([^}]+)\}/);
  assert.ok(rule, '未找到章节背景过渡样式');
  assert.match(rule[1], /transition:\s*opacity\s+var\(--cy-motion-slow\)\s+ease/);
  assert.doesNotMatch(rule[1], /transform|filter|background/);

  const rmRule = wxss.match(/\.play--reduced-motion\s+\.look-tint,\s*\.play--reduced-motion\s+\.look-city,\s*\.play--reduced-motion\s+\.pw-bg\s*\{([^}]+)\}/);
  assert.ok(rmRule, '未找到减弱动态关闭背景过渡样式');
  assert.match(rmRule[1], /transition:\s*none/);
});

test('play-look._fadeChapterBg 只做 opacity 动画,减弱动态时跳过', () => {
  const api = playLook.methods();
  const anims = [];
  const cleared = [];
  const page = {
    data: { reducedMotion: false },
    renderer: 'webview',
    animate(sel, frames, ms, cb) {
      anims.push({ sel, frames, ms });
      if (cb) cb();
    },
    clearAnimation(sel, props) {
      cleared.push({ sel, props });
    },
  };
  api._fadeChapterBg.call(page, '.look-city');
  assert.equal(anims.length, 1);
  assert.equal(anims[0].sel, '.look-city');
  assert.equal(anims[0].ms, playLook.BG_FADE_MS);
  assert.deepEqual(anims[0].frames, [{ opacity: 0 }, { opacity: 1 }]);
  assert.deepEqual(cleared, [{ sel: '.look-city', props: { opacity: true } }]);

  const rmAnims = [];
  api._fadeChapterBg.call({
    data: { reducedMotion: true },
    renderer: 'webview',
    animate() { rmAnims.push(1); },
  }, '.look-city');
  assert.equal(rmAnims.length, 0);
});

test('play-look._syncCityFrame 切换章节背景时触发 opacity 淡入', () => {
  const api = playLook.methods();
  const faded = [];
  const page = {
    _look: { legacy: false, style: 'CYBER', dice: false },
    _stationImageCtx: null,
    _cityVideoFailed: true,
    data: {
      chapter: { id: 2 },
      chapterCards: [{ id: 1 }, { id: 2 }],
      lookCity: 'old.jpg',
      lookCityCredit: 'old',
      lookCityVideo: '',
      reducedMotion: false,
    },
    setData(patch) { Object.assign(this.data, patch); },
    _fadeChapterBg(sel) { faded.push(sel); },
  };
  api._syncCityFrame.call(page);
  assert.notEqual(page.data.lookCity, 'old.jpg');
  assert.deepEqual(faded, ['.look-city']);
});
