'use strict';
// sky-wp-d:wx.onMemoryWarning 时游玩页让出可重建资源(pages/play/utils/play-memory.js)。
const test = require('node:test');
const assert = require('node:assert/strict');
const PM = require('../../pages/playkit/utils/play-memory.js');
const SC = require('../../pages/play/utils/story-continuous.js');

function playPage(extra) {
  const sets = [];
  const page = Object.assign({ route: 'pages/play/index', data: { storyIntro: { show: false, bg: 'data:image/jpeg;base64,xx' },
    chapterPrior: [{ items: [{ kind: 'text', text: 'a' }, { kind: 'image', url: 'p1.jpg', h: 300 }] }, { items: [{ kind: 'image', url: 'p2.jpg' }] }] },
  setData(o) { sets.push(o); for (const k of Object.keys(o)) { if (k.indexOf('.') < 0 && k.indexOf('[') < 0) this.data[k] = o[k]; } } }, SC.methods, extra || {});
  page._sets = sets;
  return page;
}

test('install 只注册一次 wx.onMemoryWarning;_reset 用 offMemoryWarning 摘掉同一个函数', () => {
  const on = []; const off = [];
  const w = { onMemoryWarning(f) { on.push(f); }, offMemoryWarning(f) { off.push(f); } };
  PM._reset(w);
  assert.equal(PM.install(w), true); assert.equal(PM.install(w), false);
  assert.equal(on.length, 1);
  PM._reset(w); assert.deepEqual(off, on);
});

test('在屏上的游玩页:平面图画布缩 0、解出的底图放掉、雷达下次重建;level ≥ 10 前几章的图走 _imgFar 校验路径卸掉', () => {
  const cv = { width: 300, height: 300 }; const img = { src: 'x' };
  const page = playPage({ _flatImgObj: { cv, img }, _radarKey: 'k', _flyLocal: '/tmp/a.jpg' });
  const did = PM.relieve(page, 10, true);
  assert.equal(cv.width, 0); assert.equal(img.src, ''); assert.equal(page._flatImgObj, null); assert.equal(page._radarKey, ''); assert.equal(page._flyLocal, '');
  assert.ok(did.includes('introBg'));
  assert.ok(did.includes('prior:2'));
  const far = page._sets.filter((o) => Object.keys(o).some((k) => /\.far$/.test(k)));
  assert.deepEqual(far.map((o) => Object.keys(o)[0]), ['chapterPrior[0].items[1].far', 'chapterPrior[1].items[0].far']);
});

test('level 5(安卓 MODERATE)只放画布 / 缓存,不动正文图;被盖住的游玩页全卸正文图(onShow 已有 _imgSleep(false) 装回)', () => {
  const p1 = playPage(); PM.relieve(p1, 5, true);
  assert.ok(!p1._sets.some((o) => Object.keys(o).some((k) => /\.far$/.test(k))));
  const p2 = playPage(); const did = PM.relieve(p2, 5, false);
  assert.ok(did.includes('sleep')); assert.equal(p2.data.imgOff, true);
});

test('onWarn 只处理页面栈里的游玩页,卸载过的不碰;写 globalData.memWarn 供测试员读', () => {
  const g = { globalData: {} };
  const other = { route: 'pages/index/index', setData() { throw new Error('不该碰'); } };
  const dead = playPage({ _playDisposed: true, setData() { throw new Error('不该碰'); } });
  const live = playPage();
  global.getCurrentPages = () => [other, dead, live]; global.getApp = () => g;
  const info = console.info; console.info = () => {};
  try { PM.onWarn({ level: 15 }); } finally { console.info = info; delete global.getCurrentPages; delete global.getApp; }
  assert.equal(g.globalData.memWarn.n, 1); assert.equal(g.globalData.memWarn.level, 15); assert.equal(g.globalData.memWarn.plays, 2);
  assert.ok(live._sets.length > 0);
});
