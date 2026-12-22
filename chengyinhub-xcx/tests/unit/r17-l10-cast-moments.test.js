'use strict';
// r17-L10 #15 角色一体化(D7=B):反应规则只用服务端事实、Cast 为唯一真源、正文外交付、四外观各一套 class、不仿系统来电。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const cm = Object.assign({}, require('../../pages/playkit/utils/cast-moment-rules.js'), { methods: require('../../pages/play/utils/cast-moments.js').methods });
const RULES = require('../../pages/playkit/utils/cast-moment-rules.js');

const ROOT = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const T = { id: 7, lat: 31.2304, lng: 121.4737, done: false };
const FROM = { lat: 31.2200, lng: 121.4737 };
const at = (dLat, dLng) => ({ lat: T.lat + dLat, lng: T.lng + (dLng || 0) });

test('外观 class:四种 + 回落', () => {
  assert.equal(cm.lookClass('PAPER'), 'cm--paper');
  assert.equal(cm.lookClass('CYBER'), 'cm--cyber');
  assert.equal(cm.lookClass(''), 'cm--stardust');
  const wxss = read('pages/playkit/components/cast-moment/index.wxss');
  for (const k of ['stardust', 'paper', 'survival', 'cyber']) assert.match(wxss, new RegExp('\\.cm--' + k + '\\{'));
});

test('接近站点 150m 只说一次;站上停留 90s 说一次;已完成的站不说', () => {
  const st = { seen: {} };
  assert.equal(cm.reactionFor(st, at(-0.002), T, FROM, 0), '');            // ~222m,在路线上
  assert.equal(cm.reactionFor(st, at(-0.0012), T, FROM, 1000), 'near');    // ~133m
  assert.equal(cm.reactionFor(st, at(-0.001), T, FROM, 2000), '');
  assert.equal(cm.reactionFor(st, at(0), T, FROM, 10000), '');
  assert.equal(cm.reactionFor(st, at(0), T, FROM, 99000), '');
  assert.equal(cm.reactionFor(st, at(0), T, FROM, 100000), 'dwell');
  assert.equal(cm.reactionFor(st, at(0), T, FROM, 300000), '');
  assert.equal(cm.reactionFor({ seen: {} }, at(-0.0012), Object.assign({}, T, { done: true }), FROM, 0), '');
});

test('离路线 >200m 才算走偏,5 分钟冷却', () => {
  const st = { seen: {} };
  assert.equal(cm.reactionFor(st, at(-0.005, 0.0015), T, FROM, 0), '');     // ~140m 偏
  assert.equal(cm.reactionFor(st, at(-0.005, 0.003), T, FROM, 1000), 'offroute');   // ~285m 偏
  assert.equal(cm.reactionFor(st, at(-0.005, 0.003), T, FROM, 200000), '');
  assert.equal(cm.reactionFor(st, at(-0.005, 0.003), T, FROM, 302000), 'offroute');
  assert.ok(Math.abs(cm.offRouteM(at(-0.005, 0.003), FROM, T) - 285) < 15);
});

test('答错只在第 1 / 2 次插话', () => {
  assert.equal(cm.wrongEvent(1), 'wrong1');
  assert.equal(cm.wrongEvent(2), 'wrong2');
  assert.equal(cm.wrongEvent(3), '');
  assert.equal(cm.wrongEvent(0), '');
});

test('momentOf:Cast 唯一真源(名字 / 颜色 / 头像),call 只在有音频时;空台词不出', () => {
  const cast = { cast: [{ id: 'c_abc123', name: '沈青', color: '#3D8BFD', avatarUrl: 'https://x/a.png' }] };
  const m = cm.momentOf(cast, { line: '快到了,注意左边那扇绿门', castId: 'c_abc123', speaker: '别名' }, 'PAPER');
  assert.equal(m.name, '沈青'); assert.equal(m.color, '#3D8BFD'); assert.equal(m.kind, 'msg'); assert.equal(m.look, 'cm--paper');
  assert.equal(cm.momentOf(cast, { line: 'x', castId: 'c_abc123', as: 'call' }).kind, 'msg', '没音频不弹留言卡');
  assert.equal(cm.momentOf(cast, { line: 'x', castId: 'c_abc123', as: 'call', audioUrl: 'https://x/v.mp3', ai: true }).kind, 'call');
  assert.equal(cm.momentOf(cast, { line: '  ' }), null);
  assert.equal(cm.momentOf(cast, { line: 'x', castId: 'c_gone99' }).castId, '', '角色删了:不崩,不带头像');
});

test('纯规则在 playkit 分包,游玩页只 require.async(不同步跨包 require)', () => {
  const src = read('pages/play/utils/cast-moments.js');
  assert.match(src, /require\.async\('\.\.\/\.\.\/playkit\/utils\/cast-moment-rules\.js'\)/);
  assert.doesNotMatch(src, /require\('\.\.\/\.\.\/playkit/);
  assert.match(read('pages/play/index.json'), /"cy-cast-moment": "view"/, '跨分包组件要占位');
});

test('页面接线:正文之外渲染、不仿系统来电、反应挂在服务端事实上', () => {
  const js = read('pages/play/index.js');
  const wxml = read('pages/play/index.wxml');
  const comp = read('pages/playkit/components/cast-moment/index.wxml');
  assert.match(wxml, /<cy-cast-moment wx:if="\{\{castMoment\.show\}\}"/);
  // 不在故事流 .chfull 里:组件在页面最外层(字幕胶囊之后)
  const chfull = wxml.indexOf('<view class="chfull ');
  assert.ok(wxml.indexOf('<cy-cast-moment') > wxml.indexOf('<view class="corridor-cue"') && wxml.indexOf('<cy-cast-moment') > chfull);
  assert.doesNotMatch(comp, /接听|挂断|来电|phone|call-icon/i);
  assert.match(js, /if \(answerWrong\) that\._momentWrong\(wc, g\.nodeId\)/);
  assert.match(js, /this\._momentTrust\(view\.trustChanged/);
  assert.match(js, /_onWalkingLocation\(loc\) \{\n    this\._momentTick\(loc\);/);
  assert.match(js, /r\.data\.castId && that\._momentShow && that\._momentShow\(r\.data\)/);
});

function page(extra) {
  const reqs = [];
  const p = Object.assign({}, cm.methods((url, method, params) => { reqs.push({ url, params }); return new Promise(() => {}); }), {
    data: { nav: { active: true, targetNodeId: 7 }, nodes: [{ nodeId: 6, done: true, lat: 31.22, lng: 121.4737 }, { nodeId: 7, lat: T.lat, lng: T.lng }], topicId: 8 },
    _cast: { cast: [] }, _cmMod: RULES, _sessionParams: () => ({ topicId: 8 }), _sessionKey: () => 't:8', _isPlayAccountCurrent: () => true,
    setData(d) { Object.assign(this.data, d); },
  }, extra || {});
  return { p, reqs };
}

test('反应请求:带 event / nodeId / castId,全局 60s 只说一句;没 Cast 的主题不请求', () => {
  const { p, reqs } = page();
  p._momentTick({ latitude: T.lat - 0.0012, longitude: T.lng });
  assert.deepEqual(reqs[0].params, { event: 'near', topicId: 8, nodeId: 7 });
  p._momentWrong(1, 7);
  assert.equal(reqs.length, 1, '60s 内不连说');
  p._momentAt = 0; p._momentTrust(['c_abc123'], 7);
  assert.deepEqual(reqs[1].params, { event: 'trust', topicId: 8, nodeId: 7, castId: 'c_abc123' });
  const none = page({ _cast: null });
  none.p._momentWrong(1, 7);
  assert.equal(none.reqs.length, 0);
});

test('沿途语音:目标站作用域 + 旁白在念时排队(busy)', () => {
  const { p } = page({ _storyNarration: { playing: () => 'c1|a' } });
  const fix = p._lvFix();
  assert.equal(fix.targetNodeId, '7'); assert.deepEqual(fix.doneNodeIds, ['6']); assert.equal(fix.busy, true);
  p._storyNarration = { playing: () => 'corridor:x' };
  assert.equal(p._lvFix().busy, false, '自己那条沿途语音不算占用');
  p.data.nav = { active: false };
  assert.equal(p._lvFix().targetNodeId, '7', '没开导航:取第一个没做完的站');
});
