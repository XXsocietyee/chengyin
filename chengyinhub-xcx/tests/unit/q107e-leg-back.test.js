'use strict';
/* 真机 Q107e(Android Skyline z49):第一章完成卡 → 第二章章间路线卡(开始第二章 / 腾讯地图)上,
 * 左上 ‹ 与安卓返回都没反应,vConsole 只有 [page-container] beforeleave / afterleave / back。
 * 根因:上一章最后一站的玩法(advancedPlay / playKit)还挂在路线卡底下 ——
 *   ① 返回键落在玩法 / 过关屏的守卫上 → _passBackContinue「过关屏返回 = 继续故事」,骑行中(_legHold)是空操作;
 *   ② 左上 ‹ 的 openLeaveConfirm 先走同一条 _passBackContinue,同样吞掉。
 * 修:路线卡自己挂一层 priority 1 的返回守卫;openLeaveConfirm 在路线卡在屏时直接出暂停确认(原型 vmLeg 返回 → 暂停确认)。
 * 另:章间 routeFly 缺 video → 「property "video" received type-incompatible value」告警,改给 {}。
 * 官方:page-container https://developers.weixin.qq.com/miniprogram/dev/component/page-container.html(返回时离开的是容器)。 */
const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const { openLeaveConfirm } = require('../../pages/play/utils/play-look.js').methods();

function host(routeFly) {
  const calls = [];
  return {
    calls,
    data: { carol: false, chapterFull: true, routeFly, playKit: { show: true, card: true, kit: {}, readyForBase: true }, advancedPlay: { show: true, node: { nodeId: 1 } } },
    _passBackContinue() { calls.push('passBack'); return true; },
    closePlayKit() { calls.push('closePlayKit'); },
    setData(patch) { calls.push(patch); },
  };
}

test('Q107e 章间路线卡在屏:返回 / ‹ 直接出暂停确认,不走「过关屏返回 = 继续故事」', () => {
  const h = host({ show: true, card: { leg: true } });
  openLeaveConfirm.call(h);
  assert.deepEqual(h.calls, [{ 'leavePop.show': true, 'leavePop.keep': true }]);
});

test('Q107e 没有章间路线卡(开场飞越 / 无路线):原有顺序不变', () => {
  for (const rf of [{ show: false }, { show: true, card: { leg: false } }, undefined]) {
    const h = host(rf);
    openLeaveConfirm.call(h);
    assert.deepEqual(h.calls, ['passBack']);
  }
});

test('Q107e 路线卡自带 priority 1 返回守卫,确认框开着 / 正在离开时让位', () => {
  const page = read('pages/play/index.wxml');
  assert.ok(page.includes('<cy-back-guard show="{{routeFly.show && routeFly.card.leg && !leavePop.show && !leavePop.leaving}}" priority="{{1}}" bind:back="openLeaveConfirm" />'));
  assert.match(page, /<proto-pop class="\{\{lookClass\}\}" wx:if="\{\{leavePop\.show \|\| leavePop\.keep\}\}" style="position:relative;z-index:135"/, '确认框仍压在路线(133)之上');
});

test('Q107e 章间 routeFly 带 video:{}(属性是 Object)', () => {
  const src = read('pages/play/utils/play-fly.js');
  const i = src.indexOf('_legStart(L) {');
  const block = src.slice(i, src.indexOf('return true;', i));
  assert.ok(i > 0 && /routeFly: \{[\s\S]*video: \{\},[\s\S]*leg: true/.test(block));
});

/* 真机 Q108f(z50 安卓 Skyline):第二章完成 → 第三章路线卡,‹ / 返回仍「没反应」,vConsole 只记一次 back。
 * 确认框其实开了,但在 Skyline 上压在路线飞越底下;第二次返回落在看不见的确认框上。
 * 修:Skyline 下开确认框前先收起路线卡(状态存着),关确认框(取消 / 返回)时原样放回,路线卡的返回守卫随 show 重挂。 */
const { closeLeaveConfirm } = require('../../pages/play/utils/play-look.js').methods();
function skyHost(routeFly) {
  const h = host(routeFly);
  h.data.sky = true;
  h.data.leavePop = { show: false };
  h.setData = function (patch) { h.calls.push(patch); Object.keys(patch).forEach((k) => { const p = k.split('.'); let o = h.data; while (p.length > 1) { const s = p.shift(); o = o[s] = o[s] || {}; } o[p[0]] = patch[k]; }); };
  return h;
}

test('Q108f Skyline 路线卡在屏:先收起路线卡再出确认框,取消后原样放回', () => {
  const rf = { show: true, card: { leg: true, a: 3, b: 4 }, video: {} };
  const h = skyHost(rf);
  openLeaveConfirm.call(h);
  assert.deepEqual(h.calls, [{ 'routeFly.show': false, 'leavePop.show': true, 'leavePop.keep': true }]);
  assert.deepEqual(h._legStash, { show: true, card: { leg: true, a: 3, b: 4 }, video: {} }, '存副本:setData 改 routeFly.show 会就地改原对象');
  h.calls.length = 0;
  closeLeaveConfirm.call(h);
  assert.deepEqual(h.calls, [{ 'leavePop.show': false, 'leavePop.keep': false, routeFly: { show: true, card: { leg: true, a: 3, b: 4 }, video: {} } }]);
  assert.equal(h._legStash, null);
  assert.equal(h.data.routeFly.show, true, '路线卡回来 → 它的返回守卫(show 跟 routeFly.show)重挂,第二次返回照样有人接');
});

test('Q108f WebView 不变:路线卡留着,确认框照旧盖在上面', () => {
  const h = host({ show: true, card: { leg: true } });
  h.data.sky = false;
  openLeaveConfirm.call(h);
  assert.deepEqual(h.calls, [{ 'leavePop.show': true, 'leavePop.keep': true }]);
  assert.equal(h._legStash, undefined);
});

test('Q108f 路线卡守卫在路线卡收起时不挂,放回后再挂(show 绑 routeFly.show)', () => {
  const page = read('pages/play/index.wxml');
  assert.ok(page.includes('show="{{routeFly.show && routeFly.card.leg && !leavePop.show && !leavePop.leaving}}" priority="{{1}}" bind:back="openLeaveConfirm"'));
  assert.match(page, /<cy-route-fly id="routeFly"[^>]*wx:if="\{\{routeFly\.show \|\| routeFly\.hold\}\}"/);
});
