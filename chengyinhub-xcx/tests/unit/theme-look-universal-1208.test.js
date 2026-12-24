'use strict';
// proto-1208 theme 车道:主题外观的每一个选项,对「玩家自建主题」(不是官方主题 id)都真的走到游玩页的渲染代码里。
// 逐项走 theme-look.js 的目录 → 规范化 → 游玩页实际消费它的那一处(组件 / 工具函数 / 样式),不是只看存没存下来。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
global.wx = global.wx || {};
const themeLook = require('../../pages/play/utils/theme-look.js');
const gates = require('../../pages/play/utils/flip-gates.js');
const deckle = require('../../components/proto-pop/deckle.js');
const protoWorld = require('../../pages/play/utils/proto-world.js');
const companion = require('../../pages/play/utils/play-companion.js');
const mapStyle = require('../../utils/map-style.js');
const playLook = require('../../pages/play/utils/play-look.js');

const PLAYER_TOPIC = 123456789;   // 不是任何官方主题 id
const SKIN_KEYS = themeLook.SKINS.map((s) => s.key);
const STYLES = themeLook.STYLES.map((s) => s.value);
const look = (o) => themeLook.normalizeLook(Object.assign({ style: 'CYBER' }, o));

/** 用 Component 桩把组件定义拿出来(不跑小程序运行时) */
function componentDef(rel) {
  let def = null;
  const prev = global.Component;
  global.Component = (d) => { def = d; };
  try { delete require.cache[require.resolve(path.join(ROOT, rel))]; require(path.join(ROOT, rel)); } finally { global.Component = prev; }
  return def;
}
function fakePage(data) {
  const page = Object.assign({ data: Object.assign({ reducedMotion: false }, data || {}) }, playLook.methods());
  page.setData = function (patch, cb) { Object.assign(this.data, patch); if (cb) cb(); };
  return page;
}

test('目录:每一项都能存、能读回、与后端 ThemeLook.java 同一套取值', () => {
  const java = read('../chengyinhub-system/src/main/java/com/chengyinhub/business/util/ThemeLook.java');
  for (const sk of themeLook.SKINS) for (const [v] of sk.options) {
    const n = look({ [sk.key]: v });
    assert.equal(n[sk.key], v, sk.key + '=' + v);
    assert.equal(themeLook.normalizeLook(themeLook.serializeLook(n))[sk.key], v, '存了能读回');
    assert.ok(STYLES.includes(v), '外观项的每一款都是一种风格');
  }
  for (const [key, list] of [['weather', themeLook.WEATHERS], ['tod', themeLook.TIMES], ['press', themeLook.PRESS], ['intro', themeLook.INTRO], ['companion', themeLook.COMPANIONS]]) {
    for (const [v] of list) assert.equal(look({ [key]: v })[key], v, key + '=' + v);
    assert.match(java, new RegExp('set\\(' + list.map(([v]) => '"' + v + '"').join(', ') + '\\)'), key + ' 与后端同口径');
  }
  // 每章天气 / 时段:任何风格都收
  for (const style of STYLES) {
    const n = themeLook.normalizeLook({ style, times: ['dawn', '', 'night'], weathers: ['', 'snow'] });
    assert.deepEqual(n.times, ['DAWN', '', 'NIGHT'], style + ' 每章时段');
    assert.deepEqual(n.weathers, ['', 'SNOW'], style + ' 每章天气');
  }
  assert.match(java, /"companion", "weathers"\);/, '后端收 weathers');
});

test('章节开场:选哪一款,章节门就是哪一款(与风格无关)', () => {
  const want = { STARDUST: 'pyramid', PAPER: 'brush', SURVIVAL: 'fog', CYBER: 'board' };
  for (const style of STYLES) for (const gate of STYLES) {
    const n = look({ style, gate });
    // 游玩页传给 chapter-flip 的就是这几项(index.js chapterGate.look)
    assert.equal(gates.variantFor({ style: n.style, palette: n.palette || '', gate: n.gate || '', legacy: false }), want[gate], style + ' + 开场 ' + gate);
  }
  assert.match(read('pages/play/utils/play-fly.js'), /gate: this\._look\.gate \|\| '', legacy: !!this\._look\.legacy \}/);   // routes16 五轮:外观在 _gateLook
});

test('弹窗:选哪一款,居中弹窗与工具底卡就用哪一款材质', () => {
  for (const style of STYLES) for (const pop of STYLES) {
    assert.equal(deckle.lookKind(themeLook.lookClass(look({ style, pop }))), pop.toLowerCase(), style + ' + 弹窗 ' + pop);
    assert.equal(deckle.lookKind(themeLook.lookClass(look({ style, pop }))), themeLook.skinOf(look({ style, pop }), 'pop').toLowerCase(), '与 skinOf 同口径');
  }
  assert.equal(deckle.lookKind(themeLook.lookClass(look({ style: 'PAPER' }))), 'paper', '不设 = 跟随风格');
  // audit PR #116 起弹层里的按钮不再挂 press 弹簧(只有整页委托),所以「按压」只管玩家页根节点(见下一条)
  assert.ok(!/press\.down/.test(read('components/proto-pop/sheet/index.wxml')));
});

test('背包:选哪一款,背包的外壳与收藏就是哪一款;背包不跟弹窗款式走', () => {
  const def = componentDef('pages/playkit/components/proto-bag/index.js');
  const obs = def.observers['bag, lookClass, nodes, city'];
  for (const style of STYLES) for (const bag of STYLES) {
    const self = { ...def.methods, data: { detail: null }, setData(p) { Object.assign(this.data, p); } };
    obs.call(self, {}, themeLook.lookClass(look({ style, bag, pop: style === 'PAPER' ? 'CYBER' : 'PAPER' })), [], '');
    assert.equal(deckle.lookKind(self.data.sheetLook), bag.toLowerCase(), style + ' + 背包 ' + bag);
  }
  const self = { ...def.methods, data: { detail: null }, setData(p) { Object.assign(this.data, p); } };
  obs.call(self, {}, themeLook.lookClass(look({ style: 'SURVIVAL', pop: 'PAPER' })), [], '');
  assert.equal(deckle.lookKind(self.data.sheetLook), 'survival', '背包不设 = 跟随风格,不借弹窗款式');
  assert.match(read('pages/playkit/components/proto-bag/index.wxml'), /<proto-sheet show="\{\{sheetOn\}\}" out="\{\{sheetOut\}\}" look="\{\{sheetLook\}\}"/);
});

test('答对记号:选哪一款,题目里的答对记号就是哪一款(玩家页根节点上的类压过风格默认)', () => {
  const flow = read('pages/play/flow.wxss');
  for (const style of STYLES) for (const answer of STYLES) {
    const cls = themeLook.lookClass(look({ style, answer }));
    assert.ok(cls.split(' ').includes('look-answer--' + answer.toLowerCase()));
  }
  for (const k of STYLES.map((s) => s.toLowerCase())) {
    const base = new RegExp('^\\.look--' + k + '\\{ (--pk-ans-r:[^}]+)\\}', 'm').exec(flow);
    const own = new RegExp('^\\.play\\.look-answer--' + k + '\\{ (--pk-ans-r:[^}]+)\\}', 'm').exec(flow);
    assert.ok(base && own, k);
    assert.equal(own[1], base[1], k + ' 与风格默认同一套值');
    assert.ok(flow.indexOf(own[0]) > flow.indexOf(base[0]), '写在风格默认之后才压得过');
  }
});

test('天气与时段:主题级与每章都生效,任何风格都有;晴 / 雾 / 雨 / 雪 / 雷暴各有画法', () => {
  const page = fakePage();
  for (const style of STYLES) {
    page._look = Object.assign(look({ style, weather: style === 'SURVIVAL' ? '' : 'RAIN', tod: 'DUSK', times: ['', 'DAWN'], weathers: ['', 'SNOW'] }), {});
    const c0 = page._chapterTime(0), c1 = page._chapterTime(1);
    assert.match(c0, /look-time--dusk/, style + ' 主题时段');
    assert.match(c1, /look-time--dawn/, style + ' 每章时段压过主题时段');
    assert.match(c1, /look-wx--snow/, style + ' 每章天气');
    if (style !== 'SURVIVAL') assert.match(c0, /look-wx--rain/, style + ' 主题天气');
  }
  page._look = Object.assign(look({}), { legacy: true });
  assert.equal(page._chapterTime(0), '', '老主题不加');
  const kinds = { SNOW: 'snow', RAIN: 'rain', STORM: 'pour' };
  for (const style of STYLES) for (const [w] of themeLook.WEATHERS) {
    const k = protoWorld.particlesFor(look({ style }), w);
    if (kinds[w]) assert.equal(k, kinds[w], style + ' ' + w);
    else assert.equal(k, style === 'STARDUST' && w === 'CLEAR' ? 'star' : '', style + ' ' + w);
  }
  assert.equal(protoWorld.particlesFor(look({ style: 'STARDUST', palette: 'XMAS' }), 'RAIN'), 'xmas', '圣诞的雪不被换掉');
  const wxss = read('pages/play/index.wxss');
  for (const [t] of themeLook.TIMES) for (const st of STYLES) assert.match(wxss, new RegExp('\\.look--' + st.toLowerCase() + ' \\.look-time--' + t.toLowerCase() + ' \\.look-tint, \\.look--' + st.toLowerCase() + ' \\.fx-story\\.look-time--' + t.toLowerCase() + '[,{]'), st + ' ' + t);
  assert.match(wxss, /\.look-wx--fog \.look-tint::after\{/);
  assert.match(wxss, /^\.wfx--rain \.wfx__p, \.wfx--pour \.wfx__p \{/m, '雨丝样式不再只限末世');
  assert.match(read('pages/play/index.wxml'), /<view class="look-tex[^"]*"[^>]*><\/view><view class="look-tint" aria-hidden="true"><\/view><view class="wfx wfx--/);
  // 换章:字后漂浮物跟着本章天气换;夜城(不走原型 World)也让雨雪落
  const p2 = fakePage({ chapter: { atmosphereClass: 'atmosphere--default look-wx--storm' }, wfxKind: '' });
  p2._look = look({ style: 'CYBER' });
  p2._syncChapterWx(10000);
  assert.equal(p2.data.wfxKind, 'pour');
  assert.ok(p2.data.wfxDots.length > 0);
  assert.match(read('pages/play/index.js'), /if \(this\._look && !this\._look\.legacy\) \{ this\._wxSyncAt = 0; this\._syncChapterWx\(Date\.now\(\)\); \}/);   // 1.06 去掉画布循环后,开页 / 换章时同步
  // 末世:本章天气换天色
  const w = protoWorld.create(look({ style: 'SURVIVAL', palette: 'DEFAULT' }), 10, 10, { weather: 'CLEAR' });
  assert.equal(w.weather, 'clear');
});

test('按压 / 开场云层 / 陪伴角色:对玩家自建主题照样生效', () => {
  const page = fakePage();
  page._applyMapLook = () => {};
  page._applyLook(JSON.stringify({ style: 'PAPER', press: 'PLAIN' }));
  assert.equal(page.data.lookPlain, true);
  page._applyLook(JSON.stringify({ style: 'PAPER' }));
  assert.equal(page.data.lookPlain, false);
  assert.match(read('pages/play/index.wxml').split('\n')[0], /data-press-rm="\{\{reducedMotion \|\| lookPlain\}\}"/);

  assert.equal((read('pages/play/utils/play-fly.js').match(/noClouds: look\.intro === 'OFF'/g) || []).length, 2);
  assert.match(read('pages/play/index.wxml'), /no-clouds="\{\{routeFly\.noClouds\}\}"/);
  // fly video 2026-12-10:开场改放原型预渲染视频时(vmode)不叠动画的云;退回动画时外观「开场云层」照旧生效
  assert.match(read('pages/playkit/components/route-fly/index.wxml'), /<view class="m3cloud \{\{cloudGo \? 'go' : ''\}\}" wx:if="\{\{!leg && !reducedMotion && !noClouds && !vmode\}\}">/);

  for (const [v] of themeLook.COMPANIONS) {
    const n = look({ companion: v, story: { guide: '阿青', open: '跟我来。' } });
    const info = companion.companionOf(PLAYER_TOPIC, null, n);
    if (v === 'NONE') { assert.equal(info, null); continue; }
    assert.equal(info.kind, v.toLowerCase());
    assert.equal(info.name, '阿青', '名字取外观的领路角色');
    assert.equal(info.open, '跟我来。');
  }
  assert.equal(companion.companionOf(PLAYER_TOPIC, null, look({ companion: 'CAT' })).name, '猫', '没写名字用默认名');
  assert.equal(companion.companionOf(PLAYER_TOPIC, null, look({})), null, '不设 = 跟随主题(自建主题没有就不硬塞)');
  assert.equal(companion.companionOf(9914601, null, look({ companion: 'NONE' })), null, '官方主题也可以关掉');
});

test('其余项:风格参数 / 配色 / 字体 / 文字动效 / 转场 / 底图 都进了玩家页的类或读数', () => {
  for (const st of themeLook.STYLES) for (const p of st.params) for (const [v] of p.options) {
    assert.ok(themeLook.lookClass({ style: st.value, params: { [p.key]: v } }).includes('look-' + p.key + '--' + v.toLowerCase()));
  }
  for (const [v] of themeLook.PALETTES) assert.ok(themeLook.lookClass({ style: 'CYBER', palette: v }).includes('look-palette--' + v.toLowerCase()));
  for (const [v] of themeLook.STORY_FONTS) assert.ok(themeLook.lookClass({ style: 'CYBER', storyFont: v }).includes('story-font--' + v.toLowerCase()));
  for (const [v] of themeLook.TEXT_FX) assert.equal(themeLook.textFxFor({ style: 'CYBER', textFx: v }, 3), v);
  for (const [v] of themeLook.TRANSITIONS) if (v !== 'AUTO') assert.equal(themeLook.resolveTransition({ style: 'CYBER', transition: v }), v);
  for (const [v] of themeLook.MAPS) assert.equal(mapStyle.kindForLook(look({ map: v })), v);
});

test('audit AU-X1 / X3 / X9 / X11:各组件读的款式与 skinOf 同口径;只选星尘也存;城市 / 松绿;故事读数与后端同口径', () => {
  // AU-X1:章节开场 / 背包 / 弹窗的消费方拿到的是 lookClass 字符串或 look 对象,结果逐一等于 themeLook.skinOf
  const def = componentDef('pages/playkit/components/proto-bag/index.js');
  const want = { STARDUST: 'pyramid', PAPER: 'brush', SURVIVAL: 'fog', CYBER: 'board' };
  for (const style of STYLES) for (const k of STYLES) {
    const n = look({ style, gate: k, bag: k, pop: k });
    assert.equal(gates.variantFor(n), want[themeLook.skinOf(n, 'gate')]);
    assert.equal(deckle.lookKind(themeLook.lookClass(n)), themeLook.skinOf(n, 'pop').toLowerCase());
    const self = { ...def.methods, data: { detail: null }, setData(p) { Object.assign(this.data, p); } };
    def.observers['bag, lookClass, nodes, city'].call(self, {}, themeLook.lookClass(n), [], '');
    assert.equal(deckle.lookKind(self.data.sheetLook), themeLook.skinOf(n, 'bag').toLowerCase());
  }
  // AU-X3:作者明确选了星尘(默认值)也存下来,玩家页不会把它当没配外观的老主题
  assert.notEqual(themeLook.serializeLook({ style: 'STARDUST' }), '');
  assert.equal(themeLook.serializeLook(null), '');
  assert.equal(themeLook.serializeLook({}), '');
  // AU-X9:原型的名字
  assert.equal(themeLook.styleOf('CYBER').label, '城市');
  assert.equal(themeLook.paletteLabel('STARDUST', 'BLUE'), '松绿');
  // AU-X11:与 ThemeLookTest.storyTruncatesLikeTheClient 同一组输入、同一结果
  assert.deepEqual(themeLook.normalizeLook({ style: 'STARDUST', story: { guide: ' 一二三四五六七八九十一二三 ', povs: ['甲', '一二三四五六七八九', ' ', '丙', '丁', '戊', '己'] } }).story,
    { guide: '一二三四五六七八九十一二', povs: ['甲', '一二三四五六七八', '丙', '丁', '戊'] });
  assert.equal(themeLook.normalizeLook({ style: 'STARDUST', story: { guide: ' ', povs: [] } }).story, undefined);
  // proto/finale-r7:通关页「收下……」与纪念卡印记,同 ThemeLookTest 输入
  assert.deepEqual(themeLook.normalizeLook({ style: 'PAPER', story: { keep: ' 收下这封终于送到的信 ', mark: '一二三四五六七' } }).story, { keep: '收下这封终于送到的信', mark: '一二三四五六' });
  const java = read('../chengyinhub-admin/src/test/java/com/chengyinhub/business/util/ThemeLookTest.java');
  assert.match(java, /void storyTruncatesLikeTheClient\(\)/);
});
