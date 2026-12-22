'use strict';
// r17-L10 #15 角色一体化(D7=B):反应规则只用服务端事实、台词只走 L13 reactiveLine、正文外交付(Skyline 画在故事流之上)、四外观各一套 class、不仿系统来电。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const cm = Object.assign({}, require('../../pages/playkit/utils/cast-moment-rules.js'), { methods: (req) => Object.assign({}, require('../../pages/play/utils/cast-moments.js').methods(req), require('../../pages/playkit/utils/cast-moment-track.js').methods(req)) });   // 反应在 playkit cast-moment-track(按需载入),这里直接挂真模块
const RULES = require('../../pages/playkit/utils/cast-moment-rules.js');

const ROOT = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const T = { id: 7, lat: 31.2304, lng: 121.4737, done: false };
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
  assert.equal(cm.reactionFor(st, at(-0.002), T, 0), '');            // ~222m,在路线上
  assert.equal(cm.reactionFor(st, at(-0.0012), T, 1000), 'near');    // ~133m
  assert.equal(cm.reactionFor(st, at(-0.001), T, 2000), '');
  assert.equal(cm.reactionFor(st, at(0), T, 10000), '');
  assert.equal(cm.reactionFor(st, at(0), T, 99000), '');
  assert.equal(cm.reactionFor(st, at(0), T, 100000), 'dwell');
  assert.equal(cm.reactionFor(st, at(0), T, 300000), '');
  assert.equal(cm.reactionFor({ seen: {} }, at(-0.0012), Object.assign({}, T, { done: true }), 0), '');
});

test('走偏不再出反应(L13 客户端触发点名单里没有),只有接近 / 停留', () => {
  const st = { seen: {} };
  assert.equal(cm.reactionFor(st, at(-0.005, 0.003), T, 1000), '');
  assert.equal(cm.offRouteM, undefined);
  assert.equal(cm.wrongEvent, undefined, '答错不再由客户端数次数挑档');
});

test('momentOf 读 L13 reactiveLine:speaker 对上 Cast 名字就用 Cast 头像 / 颜色', () => {
  const cast = { cast: [{ id: 'c_abc123', name: '沈青', color: '#3D8BFD', avatarUrl: 'https://x/a.png' }] };
  const m = cm.momentOf(cast, { text: '又见面啦。', speaker: '沈青', channel: 'npc', concept: 'ARRIVE', lineId: 'r/a' }, 'CYBER');
  assert.equal(m.name, '沈青'); assert.equal(m.color, '#3D8BFD'); assert.equal(m.avatar, 'https://x/a.png'); assert.equal(m.text, '又见面啦。'); assert.equal(m.look, 'cm--cyber');
  const loose = cm.momentOf(cast, { text: '再看一眼。', speaker: '老张' });
  assert.equal(loose.name, '老张'); assert.equal(loose.castId, ''); assert.equal(loose.kind, 'msg');
  assert.equal(cm.momentOf(cast, { text: ' ' }), null);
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
  assert.match(src, /require\.async\('\.\.\/\.\.\/playkit\/utils\/cast-moment-track\.js'\)/);
  assert.match(read('pages/playkit/utils/cast-moment-track.js'), /require\('\.\/cast-moment-rules\.js'\)/);
  assert.doesNotMatch(src, /require\('\.\.\/\.\.\/playkit/);
  assert.doesNotMatch(src, /reactive\/line/, '请求逻辑也在 playkit(pages/play 25KB 余量)');
  assert.match(read('pages/playkit/utils/cast-moment-rules.js'), /req\('\/api\/play\/reactive\/line', 'POST'/);
  assert.match(read('pages/play/index.json'), /"cy-cast-moment": "view"/, '跨分包组件要占位');
});

test('页面接线:正文之外渲染、不仿系统来电、反应挂在服务端事实上', () => {
  const js = read('pages/play/index.js');
  const wxml = read('pages/play/index.wxml');
  const comp = read('pages/playkit/components/cast-moment/index.wxml');
  assert.match(wxml, /<view wx:if="\{\{castMoment\.show\}\}" class="cms [^>]*><cy-cast-moment /);
  // 不在故事流 .chfull 里:槽位在页面最外层(字幕胶囊之后)
  const chfull = wxml.indexOf('<view class="chfull ');
  assert.ok(wxml.indexOf('<cy-cast-moment') > wxml.indexOf('<view class="corridor-cue"') && wxml.indexOf('<cy-cast-moment') > chfull);
  assert.doesNotMatch(comp, /接听|挂断|来电|phone|call-icon/i);
  assert.match(js, /if \(answerWrong\) that\._momentWrong\(r\.data\)/);
  assert.doesNotMatch(js, /_momentTrust|trustChanged, placeNode/);
  assert.match(js, /_onWalkingLocation\(loc\) \{\n    this\._momentTick\(loc\);/);
  assert.doesNotMatch(js, /r\.data\.castId && that\._momentShow/, 'companionLine 气泡照 L13 原样显示,不再分流');
});

function page(extra, reply) {
  const reqs = [];
  const p = Object.assign({}, cm.methods((url, method, params, header, silent) => { reqs.push({ url, method, params, silent }); return reply ? reply() : new Promise(() => {}); }), {
    data: { nav: { active: true, targetNodeId: 7 }, nodes: [{ nodeId: 6, done: true, lat: 31.22, lng: 121.4737 }, { nodeId: 7, lat: T.lat, lng: T.lng }], topicId: 8 },
    _cast: { cast: [] }, _cmMod: RULES, _sessionParams: () => ({ topicId: 8 }), _sessionKey: () => 't:8', _isPlayAccountCurrent: () => true,
    setData(d) { Object.assign(this.data, d); },
  }, extra || {});
  return { p, reqs };
}

test('反应请求走 L13 POST /api/play/reactive/line:near→ARRIVE、dwell→IDLE,channel=npc;全局 60s 只说一句;没 Cast 不请求', () => {
  const { p, reqs } = page();
  p._momentTick({ latitude: T.lat - 0.0012, longitude: T.lng });
  assert.equal(reqs[0].url, '/api/play/reactive/line'); assert.equal(reqs[0].method, 'POST'); assert.equal(reqs[0].silent, true);
  assert.deepEqual(reqs[0].params, { concept: 'ARRIVE', channel: 'npc', topicId: 8, nodeId: 7 });
  p._momentReact('dwell', 7);
  assert.equal(reqs.length, 1, '60s 内不连说');
  p._momentAt = 0; p._momentReact('dwell', 7);
  assert.equal(reqs[1].params.concept, 'IDLE');
  p._momentAt = 0; p._momentReact('offroute', 7); p._momentReact('trust', 7);
  assert.equal(reqs.length, 2, '判定类 / 名单外的触发点不报');
  const none = page({ _cast: null });
  none.p._momentReact('near', 7);
  assert.equal(none.reqs.length, 0);
});

test('答错:只显示判定回包里服务端选好的 reactiveLine,客户端不自己请求', async () => {
  const { p, reqs } = page();
  p._momentWrong({ answerWrong: true });
  p._momentWrong({ answerWrong: true, reactiveLine: { text: '再看一眼。', speaker: '老张' } });
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(reqs.length, 0);
  assert.equal(p.data.castMoment.text, '再看一眼。');
});

test('接口失败 / 不在(L13 未合并时 404)不出声、不抛错', async () => {
  const { p } = page({}, () => Promise.reject(new Error('404')));
  p._momentReact('near', 7);
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(p.data.castMoment, undefined);
});

test('Skyline 叠层(.cms 槽位):定位与层级在页面根级槽位上(与故事流祖先互为兄弟),组件内不 fixed、不靠 z-index', () => {
  // Skyline WXSS:z-index 没有层叠上下文、只在兄弟节点间生效(developers.weixin.qq.com/miniprogram/dev/framework/runtime/skyline/wxss.html)
  const wxss = read('pages/play/index.wxss');
  const slot = wxss.match(/\.cms\{([^}]*)\}/);
  assert.ok(slot, '槽位样式在游玩页');
  assert.match(slot[1], /position:fixed/);
  const z = Number((slot[1].match(/z-index:(\d+)/) || [])[1]);
  const chfullZ = Number((wxss.match(/\.chfull\{[^}]*z-index:(\d+)/) || [])[1]);
  assert.ok(z > chfullZ && z >= 850, '高于故事流 .chfull,与字幕胶囊同层');
  assert.doesNotMatch(slot[1], /min\(|max\(|var\(/, '不用 min()/max()/CSS 变量');
  const comp = read('pages/playkit/components/cast-moment/index.wxss');
  assert.doesNotMatch(comp, /position:\s*fixed|z-index/, '卡片走普通文档流');
  // 槽位是页面根级节点:前面的标签全部闭合(不在 .play / scroll-view 里)
  const wxml = read('pages/play/index.wxml').replace(/<!--[\s\S]*?-->/g, '');
  const at = wxml.indexOf('class="cms ');
  const before = wxml.slice(0, wxml.lastIndexOf('<', at));
  const open = (before.match(/<view[\s>]/g) || []).length - (before.match(/<view[^>]*\/>/g) || []).length;
  const close = (before.match(/<\/view>/g) || []).length;
  assert.equal(open, close, '槽位之前的 view 都已闭合 = 页面根级');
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
