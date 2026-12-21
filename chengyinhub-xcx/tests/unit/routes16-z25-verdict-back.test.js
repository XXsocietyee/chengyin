'use strict';
// z24 真机复测(theme-pass-1219 REPORT「z24 re-tests」,android/t18s.png):震惊体 st1 判定屏(绿勾 + 回执 +「继续故事」)按安卓返回没反应。
// 那是 cy-play-verdict(r5 结果),不是 z23 修的玩法面板 / 整屏玩法过关屏;它没有自带返回守卫,返回落到下面的玩法守卫或整页守卫,
// 收起玩法 / 「回到主题列表？」都被判定屏盖住 = 看着没反应。page-container:返回操作含安卓物理返回键,当前页面最多只有 1 个容器
// (developers.weixin.qq.com/miniprogram/dev/component/page-container.html)—— 走共用登记表,最上层的守卫接。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('z25 判定屏按返回 = closeR5Verdict(与点屏同一条),守卫在判定屏之后挂', () => {
  const wxml = read('pages/play/index.wxml');
  const verdict = wxml.indexOf('<cy-play-verdict ');
  const guard = wxml.indexOf('<cy-back-guard show="{{r5Verdict.show}}" priority="{{1}}" bind:back="closeR5Verdict" />');
  assert.ok(verdict > 0 && guard > verdict, '判定屏要有自己的返回守卫');
  assert.doesNotMatch(read('pages/play/components/play-verdict/index.wxml'), /page-container|cy-back-guard/, '组件自身不另挂容器');
  const js = read('pages/play/index.js');
  assert.match(js, /closeR5Verdict\(\) \{[\s\S]*?if \(this\.data\.chapterFull && this\.data\.advancedPlay\.show && this\.data\.playKit\.readyForBase\) this\.continueStoryGame\(\);/);
});

test('z25 判定屏盖在玩法上时,它的守卫成为最上层:返回落到判定屏出口,不落到下面的玩法', async () => {
  const GUARD = path.join(ROOT, 'utils/native-back-guard.js');
  global.getCurrentPages = () => [{}, {}];
  delete require.cache[GUARD];
  const guard = require(GUARD); guard._reset();
  const hits = [];
  const def = (name) => guard.withNativeBackGuard({ properties: { show: { type: Boolean, value: false } }, data: {} }, () => hits.push(name));
  const mount = (d) => {
    const vm = Object.assign({}, d.methods, { data: Object.assign({}, d.data, { show: false, backGuard: true }) });
    vm.setData = (p, cb) => { Object.assign(vm.data, p); if (cb) cb(); };
    vm.set = (p) => { Object.assign(vm.data, p); d.observers['show, backGuard'].call(vm, vm.data.show, vm.data.backGuard); };
    d.lifetimes.attached.call(vm);
    return vm;
  };
  const tick = () => new Promise((r) => setTimeout(r, guard.LEAVE_SETTLE_MS + 20));
  const kit = mount(def('kit')), verdict = mount(def('verdict'));
  kit.set({ show: true }); await tick();
  verdict.set({ show: true }); await tick();
  assert.equal(verdict.data._backGuard, true);
  assert.equal(kit.data._backGuard, false);
  verdict._onBackGuardLeave(); await tick();
  assert.deepEqual(hits, ['verdict']);
  guard._reset();
});
