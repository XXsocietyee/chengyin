// proto/flow-1210:玩完一站 → 玩法块不塌 → 下一段露出、正文平滑下滚 240px(原型 core.js:316-321 S.resolve);减弱动效不带动画。
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '../..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const flowWalk = require('../../pages/play/utils/flow-walk.js');

function page(data, box) {
  const scrolls = [];
  const p = Object.assign({
    data: Object.assign({ chapterFull: true, reducedMotion: false, flowHold: 0, chapter: { id: 'c1' }, nodes: [], playKit: { kit: { type: 'qa' } } }, data),
    setData(patch) { Object.assign(this.data, patch); },
    createSelectorQuery() {
      const q = { select: () => q, fields: () => q, boundingClientRect: () => q,
        exec: (cb) => cb([Object.assign({ node: { scrollTo: (o) => scrolls.push(o) } }, box)]) };
      return q;
    },
    _quizPin: () => false,   // 新题面的钉住（utils/play-quiz.js），这里没有题
  }, flowWalk.methods({}));
  p.scrolls = scrolls;
  return p;
}
const stops = (n) => [0, 1, 2].map((i) => ({ nodeId: i + 1, chapterId: 'c1', done: i < n }));

test('240px 按屏宽折算', () => {
  assert.equal(flowWalk.flowStep(390), 240);
  assert.equal(flowWalk.flowStep(375), 231);
  assert.equal(flowWalk.flowStep(0), 240);
});

test('本章完成的站多了一个才滚,一次完成重铺两遍只滚一次', () => {
  const p = page({ nodes: stops(0) }, { width: 390, scrollTop: 1000 });
  p._flowAfterDone(true);            // 开章:只记数
  p._flowAfterDone(false);           // 开玩时的重铺:站数没变
  assert.equal(p.scrolls.length, 0);
  p.data.nodes = stops(1);
  p._flowAfterDone(false);
  p._flowAfterDone(false);           // loadData 回来又铺一遍
  assert.deepEqual(p.scrolls, [{ top: 1240, animated: true }]);
});

test('换章 / 新开 / 只读回看不滚;减弱动效滚但不带动画', () => {
  const p = page({ nodes: stops(1) }, { width: 390, scrollTop: 0 });
  p._flowAfterDone(true);
  p.data.chapter = { id: 'c2' };
  p.data.nodes = [{ nodeId: 9, chapterId: 'c2', done: true }];
  p._flowAfterDone(false);
  assert.equal(p.scrolls.length, 0, '换了章不算「刚完成」');
  p.data.nodes = p.data.nodes.concat([{ nodeId: 10, chapterId: 'c2', done: true }]);
  p.data.reducedMotion = true;
  p._flowAfterDone(false);
  assert.deepEqual(p.scrolls, [{ top: 240, animated: false }]);
});

test('继续之前记下内嵌玩法块的高度再往下走;不是内嵌 / 正文没开直接走;量的时候再点不重复继续', () => {
  let went = 0;
  const p = page({ playKit: { kit: { type: 'qa', present: 'inline' } } }, { height: 412.4 });
  p.setData = function (patch, cb) { Object.assign(this.data, patch); if (cb) cb(); };
  p._flowHoldKit(() => { went += 1; });
  assert.equal(p.data.flowHold, 412);
  assert.equal(went, 1);
  const full = page({ playKit: { kit: { type: 'qa', present: 'fullscreen' } } }, { height: 300 });
  full._flowHoldKit(() => { went += 1; });
  assert.equal(full.data.flowHold, 0);
  assert.equal(went, 2);
  const slow = page({ playKit: { kit: { type: 'qa', present: 'inline' } } }, { height: 300 });
  let pending = null;
  slow.createSelectorQuery = () => { const q = { select: () => q, boundingClientRect: () => q, exec: (cb) => { pending = cb; } }; return q; };
  slow.setData = function (patch, cb) { Object.assign(this.data, patch); if (cb) cb(); };
  slow._flowHoldKit(() => { went += 1; });
  slow._flowHoldKit(() => { went += 1; });
  assert.equal(went, 2, '还在量:两次点都没继续');
  pending([{ height: 300 }]);
  assert.equal(went, 3, '量完只继续一次');
});

test('挂钩:继续时撑住、重铺时归零并看要不要下滚;滚动动画跟减弱动效;不给布局属性加过渡', () => {
  const js = read('pages/play/index.js');
  assert.match(js, /if \(game && \(force \|\| this\.data\.playKit\.readyForBase\)\) this\._flowHoldKit\(\(\) => game\.continueBase\(\)\);/);
  assert.match(js, /storyChat: false, flowHold: 0,/);
  assert.match(js, /this\.measureChapter\(\); this\._flowAfterDone\(freshOpen \|\| readOnly\);/);
  const wxml = read('pages/play/index.wxml');
  const anim = /scroll-into-view="\{\{chapterGameAnchor\}\}"(?: scroll-into-view-offset="[^"]*")? scroll-with-animation="\{\{([^"]*)\}\}">/.exec(wxml)[1], on = (d) => new Function('d', 'with(d){return (' + anim + ')}')(Object.assign({ reducedMotion: false, dice: { on: false }, chapterGate: { show: true }, chEnter: 'hold', order: 'gate' }, d));   // eslint-disable-line no-new-func
  assert.equal(on({}), true); assert.equal(on({ reducedMotion: true }), false); assert.equal(on({ dice: { on: true } }), false, '开了掷骰:封面盖着、章名入场时一步到位'); assert.equal(on({ dice: { on: true }, chapterGate: { show: false }, chEnter: '', order: 'read' }), true);
  assert.match(wxml, /class="chfull__kit kit-tapsurface" catchtap="onKitAreaTap" hover-class="none" style="min-height:\{\{flowHold\}\}px">/);
  assert.ok(!/transition:[^;}]*min-height/.test(read('pages/play/index.wxss') + read('pages/play/flow.wxss')));
});
