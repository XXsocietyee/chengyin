// MOTION-GAMES 1209:按压水滴弹簧(pages/playkit/utils/wxs/press.wxs)逐值对原型 spring.js LIQ_PRESS。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '../..');
const SRC = fs.readFileSync(path.join(ROOT, 'pages/playkit/utils/wxs/press.wxs'), 'utf8');

function load(clock) {
  const module = { exports: {} };
  new Function('module', 'getDate', SRC)(module, () => new Date(clock.t));
  return module.exports;
}
function harness(dataset) {
  const clock = { t: 0 }, frames = [], styles = [];
  const state = {};
  const ins = { getState: () => state, getDataset: () => dataset || {}, setStyle: (s) => styles.push(s) };
  const owner = { requestAnimationFrame: (f) => frames.push(f) };
  const run = (ms) => { const end = clock.t + ms; while (frames.length && clock.t < end) { clock.t += 1000 / 60; frames.shift()(); } };
  return { press: load(clock), ins, owner, styles, run, state, e: { instance: ins } };
}
const scaleOf = (s) => { const m = /scale\(([\d.]+),([\d.]+)\)/.exec(s.transform); return m ? [Number(m[1]), Number(m[2])] : [1, 1]; };

test('按下挤到 .93 × .9(小件),通栏钮 .975 × .96,data-sx / data-sy 可指定', () => {
  for (const [ds, want] of [[{}, [0.93, 0.9]], [{ big: 1 }, [0.975, 0.96]], [{ sx: '.893', sy: '.864' }, [0.893, 0.864]]]) {
    const h = harness(ds); h.press.down(h.e, h.owner); h.run(1500);
    assert.deepEqual(scaleOf(h.styles[h.styles.length - 1]), want);
  }
});

test('松手 k300 / c11:冲过 1 约 2.4%,横竖两根弹簧不同步(水滴形),最后落回 none', () => {
  const h = harness({}); h.press.down(h.e, h.owner); h.run(1500);
  h.styles.length = 0; h.press.up(h.e, h.owner); h.run(3000);
  const xs = h.styles.map(scaleOf);
  const peakX = Math.max(...xs.map((p) => p[0])), peakY = Math.max(...xs.map((p) => p[1]));
  assert.ok(peakX > 1.015 && peakX < 1.035, 'x 过冲 ' + peakX);
  assert.ok(peakY > 1.015 && peakY < 1.04, 'y 过冲 ' + peakY);
  assert.ok(xs.some((p) => Math.abs(p[0] - p[1]) > 0.01), '横竖不同步');
  assert.equal(h.styles[h.styles.length - 1].transform, 'none');
});

test('禁用 / 减少动态不挤;data-tr 保留的过渡照写', () => {
  for (const ds of [{ off: 1 }, { rm: 1 }]) { const h = harness(ds); h.press.down(h.e, h.owner); h.run(500); assert.equal(h.styles.length, 0); }
  const h = harness({ tr: 'background .05s' }); h.press.down(h.e, h.owner); h.run(100);
  assert.equal(h.styles[0].transition, 'background .05s');
});

test('弹球方向键 / 变色就点 / 倒计时 / 停表的按钮都挂上 press.wxs(hover-class 留作兜底)', () => {
  for (const name of ['ballshake', 'reaction', 'countdown', 'stopwatch', 'sort', 'match', 'classify', 'barter']) {
    const wxml = fs.readFileSync(path.join(ROOT, `pages/playkit/components/playkit-${name}/index.wxml`), 'utf8');
    assert.match(wxml, /<wxs module="press" src="..\/..\/utils\/wxs\/press.wxs" \/>/, name);
    assert.match(wxml, /bindtouchstart="\{\{press\.down\}\}" bindtouchend="\{\{press\.up\}\}" bindtouchcancel="\{\{press\.up\}\}"/, name);
  }
});

test('推理组(排序 / 连线 / 分类 / 以物换物):新加的按压属性里不写 .length(本项目视图层渲染成空)', () => {
  for (const name of ['sort', 'match', 'classify', 'barter']) {
    const wxml = fs.readFileSync(path.join(ROOT, `pages/playkit/components/playkit-${name}/index.wxml`), 'utf8');
    for (const m of wxml.matchAll(/data-off="([^"]*)"/g)) assert.doesNotMatch(m[1], /\.length/, name);
  }
  // 连线卡选中时自带 scale(1.03),内联 transform 会盖掉它,所以连线卡不挂弹簧,只挂提交钮
  const ma = fs.readFileSync(path.join(ROOT, 'pages/playkit/components/playkit-match/index.wxml'), 'utf8');
  assert.equal((ma.match(/press\.down/g) || []).length, 1);
});

test('问答组(选项问答 / 逐字猜词 / 分支剧情):播放钮、字池、提交钮挂弹簧;带状态 transform 的不挂', () => {
  const read = (n) => fs.readFileSync(path.join(ROOT, `pages/playkit/components/playkit-${n}/index.wxml`), 'utf8');
  const tagOf = (wxml, cls) => { const i = wxml.indexOf('class="' + cls); return wxml.slice(i, wxml.indexOf('>', wxml.indexOf('hover-class', i))); };
  const qa = read('qa'), hm = read('hangman'), br = read('branch');
  assert.match(tagOf(qa, 'qa__play'), /press\.down/);
  assert.match(tagOf(qa, 'lp__key'), /press\.down/);
  // 选项判完要从 .95 弹回(is-pop / is-back),逐字格点中放大到 1.18(is-pop),分支选项有入场位移(pe):内联 transform 会盖掉,这三种不挂
  assert.doesNotMatch(tagOf(qa, 'qa__opt'), /press\.down/);
  assert.doesNotMatch(tagOf(hm, 'hm__cell'), /press\.down/);
  assert.doesNotMatch(tagOf(br, 'br__opt'), /press\.down/);
  for (const w of [qa, hm, br]) for (const m of w.matchAll(/data-off="([^"]*)"/g)) assert.doesNotMatch(m[1], /\.length/);
});

test('互动组(猜数字 / 猜图 / 找东西 / 预测 / 翻卡 / 建档 / 留言 / 调音台 / 拍物成卡 / 九宫格 / 相册):按钮挂弹簧,带状态 transform 的不挂', () => {
  const read = (n) => fs.readFileSync(path.join(ROOT, `pages/playkit/components/playkit-${n}/index.wxml`), 'utf8');
  for (const n of ['estimate', 'pricepair', 'hidden', 'predict', 'random', 'profile', 'note', 'mixer', 'objectcard', 'bingo', 'album']) {
    const w = read(n);
    assert.match(w, /<wxs module="press" src="..\/..\/utils\/wxs\/press.wxs" \/>/, n);
    for (const m of w.matchAll(/data-off="([^"]*)"/g)) assert.doesNotMatch(m[1], /\.length/, n);
  }
  // 翻卡扇面 / 猜图格用独立 scale 属性且有翻开 / 揭晓位移,预测选项有判后弹回,九宫格点亮会放大,快门有忙态:这些不挂
  const tagOf = (w, cls) => { const i = w.indexOf('class="' + cls); return w.slice(i, w.indexOf('>', w.indexOf('hover-class', i))); };
  assert.doesNotMatch(tagOf(read('random'), 'dk__card'), /press\.down/);
  assert.doesNotMatch(tagOf(read('pricepair'), 'pp__i'), /press\.down/);
  assert.doesNotMatch(tagOf(read('bingo'), 'bg__c'), /press\.down/);
  assert.doesNotMatch(tagOf(read('objectcard'), 'oc__shutter'), /press\.down/);
});

test('挑战 / 决定组:按钮挂弹簧;已有按住手势(罗盘转向、掷骰按住蓄力)的不重复绑 touch', () => {
  const read = (n) => fs.readFileSync(path.join(ROOT, `pages/playkit/components/playkit-${n}/index.wxml`), 'utf8');
  for (const n of ['steps', 'quiethold', 'compass', 'shout', 'typein', 'journey-check', 'coinflip', 'diceroll', 'scan', 'walk']) {
    const w = read(n);
    assert.match(w, /press\.down/, n);
    for (const m of w.matchAll(/<view\b(?:[^>"]|"[^"]*")*>/g)) {
      assert.ok((m[0].match(/\sbindtouchstart=/g) || []).length <= 1, n + ' 同一节点绑了两个 touchstart');
    }
    for (const m of w.matchAll(/data-off="([^"]*)"/g)) assert.doesNotMatch(m[1], /\.length/, n);
  }
  // 喊一嗓子大圆钮已改成按住喊(组件自己绑 touchstart / touchend),同节点不能再挂弹簧
  const sh = read('shout'); const hold = sh.slice(sh.indexOf('class="sh__hold"'), sh.indexOf('>', sh.indexOf('class="sh__hold"')));
  assert.match(hold, /bindtouchstart="onHoldDown"/); assert.doesNotMatch(hold, /press\.down/);
});
