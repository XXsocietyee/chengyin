'use strict';
// node chengyinhub-xcx/tests/playrun/guard/rules.test.js —— 题开着的时候手机自己的手势不捣乱：查写法和公用入口，不开浏览器。真的用手指走在 hands.test.js。
// XCX=别处的 chengyinhub-xcx：拿那一份代码跑同一套
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path');
const X = path.resolve(process.env.XCX || path.join(__dirname, '../../..')), C = path.join(X, 'pages/playrun/components');
const { parse } = require('../m5-0/wx.js');
const KIDS = ['choice', 'dot', 'image', 'match', 'order', 'sorting', 'spell', 'story', 'table'].map((k) => `q-${k}`), ALL = KIDS.concat('q-shell', 'run-pet');
const BOOK = path.join(X, 'subpackagePass/run-passport'), read = (d, f) => fs.readFileSync(path.join(d === 'run-passport' ? BOOK : path.join(C, d), f), 'utf8');   // 护照住在另一个分包
const nodes = (d) => { const L = [], go = (list, up) => list.forEach((n) => { if (!n.tag) return; L.push({ n, up }); go(n.kids, up.concat(n)); }); go(parse(read(d, 'index.wxml')), []); return L; };
const cls = (n) => String(n.at.class || '');

/* ---------- 1 长按不弹菜单 ---------- */
test('图片、文字、画布都没开长按菜单和选中（本来就对）', () => {
  ALL.forEach((d) => {
    nodes(d).forEach(({ n }) => ['show-menu-by-longpress', 'user-select', 'selectable', 'decode-menu'].forEach((k) => assert.ok(!(k in n.at), `${d} <${n.tag}> 有 ${k}`)));
    nodes(d).forEach(({ n }) => Object.keys(n.at).forEach((k) => assert.ok(!/longpress|longtap/.test(k), `${d} 接了 ${k}`)));
    assert.ok(!/user-select\s*:\s*(text|all|auto)/.test(read(d, 'index.wxss')), `${d} 的样式让文字能选中`);
  });
});

/* ---------- 2 一次只认一根手指 ---------- */
const { edge } = require(path.join(C, 'q-kit/touch.js'));
const N = ['d', 'm', 'u', 'c'], T = (id, x) => ({ identifier: id, clientX: x == null ? 200 : x, clientY: 300 }), ev = (ch, all) => ({ timeStamp: 100, changedTouches: ch, touches: all || ch });
const make = () => { const log = [], o = { t() { log.push('t'); } }; N.forEach((n) => { o[n] = (e) => log.push(n + ((e && e.changedTouches) || []).map((t) => t.identifier).join('') + (e && e.touches && e.touches.length > 1 ? '!' : '')); }); return Object.assign(edge(o, N, ['t']), { log }); };
test('第二根落下：手里的那一下被打断，只打断一次；两根都不再送进去', () => {
  const o = make(); o.d(ev([T(1)])); o.m(ev([T(1)])); o.d(ev([T(2)], [T(1), T(2)])); o.m(ev([T(1), T(2)])); o.u(ev([T(2)], [T(1)])); o.m(ev([T(1)])); o.u(ev([T(1)], []));
  assert.deepEqual(o.log, ['d1', 'm1', 'c1']);
});
test('两根同时落下：都不算；第三根也不算；全抬起来再按照常', () => {
  const o = make(); o.d(ev([T(1), T(2)])); o.d(ev([T(3)], [T(1), T(2), T(3)])); o.m(ev([T(3)], [T(1), T(2), T(3)])); assert.deepEqual(o.log, []);
  o.u(ev([T(1), T(2), T(3)], [])); o.d(ev([T(1)])); o.u(ev([T(1)], [])); assert.deepEqual(o.log, ['d1', 'u1']);
});
test('抬起一根，另一根还搭着：再按的那根照常，搭着的不算（编号会重用）', () => {
  const o = make(); o.d(ev([T(0)])); o.d(ev([T(1)], [T(0), T(1)])); o.u(ev([T(1)], [T(0)])); o.d(ev([T(1)], [T(0), T(1)])); o.m(ev([T(0), T(1)])); o.u(ev([T(1)], [T(0)]));
  assert.deepEqual(o.log, ['d0', 'c0', 'd1', 'm1', 'u1']);
});
test('第二根落在题外面：下一次动、或者松手的时候就认出来；一开始就搭在外面的不管', () => {
  let o = make(); o.d(ev([T(1)])); o.m(ev([T(1)], [T(1), T(9)])); o.u(ev([T(1)], [T(9)])); assert.deepEqual(o.log, ['d1', 'c1']);
  o = make(); o.d(ev([T(1)])); o.u(ev([T(1)], [T(9)])); assert.deepEqual(o.log, ['d1', 'c1']);
  o = make(); o.d(ev([T(1)], [T(9), T(1)])); o.m(ev([T(1)], [T(9), T(1)])); o.u(ev([T(1)], [T(9)])); assert.deepEqual(o.log, ['d1', 'm1', 'u1']);
});
test('作废的手指抬起来，微信补的那个 tap 不算；读屏直接来的 tap 照常', () => {
  const o = make(); o.t({ timeStamp: 120 }); o.d(ev([T(1)])); o.d(ev([T(2)], [T(1), T(2)])); o.u(ev([T(2)], [T(1)])); o.t({ timeStamp: 120 }); assert.deepEqual(o.log, ['t', 'd1', 'c1']);
  o.d(ev([T(2)], [T(1), T(2)])); o.u(ev([T(2)], [T(1)])); o.t({ timeStamp: 120 }); assert.deepEqual(o.log.slice(3), ['d2', 'u2', 't']);
});
test('切出去时组件自己叫「被打断」，不带事件：不报错，那根手指后面的都不算', () => {
  const o = make(); o.d(ev([T(1)])); o.c(); o.m(ev([T(1)])); o.u(ev([T(1)], [])); assert.deepEqual(o.log, ['d1', 'c']);
});
test('每一块手势都有自己的「被打断」，不和松手共用一个', () => {
  KIDS.forEach((d) => nodes(d).forEach(({ n }) => { const at = n.at, end = at.bindtouchend, off = at.bindtouchcancel; if (!end) return; assert.ok(off, `${d} 没接 touchcancel`); assert.notEqual(end, off, `${d} 被打断当成松手`); }));
  KIDS.forEach((d) => { const m = /\bhide\(\) \{([^}]*)/.exec(read(d, 'index.js')); assert.ok(m && !/onUp|onTileUp|_lift/.test(m[1]), `${d} 切出去当成松手`); });
});
test('选字：最后一下摸满的时候被打断，不交；手再碰一下才交', () => {
  const { fakeCanvas } = require('../m5-1/fake-canvas.js');
  const was = global.wx; global.wx = { createOffscreenCanvas: (o) => fakeCanvas(o.width, o.height), canvasToTempFilePath: (o) => o.success({ tempFilePath: 'x' }) };
  const Q = require(path.join(C, 'q-shell/contract.js')), { Clock } = require(path.join(C, 'q-kit/clock.js')), { Play } = require(path.join(C, 'q-spell/draw.js')), demo = require(path.join(C, 'q-spell/demo.js'));
  const run = (end) => {
    const x = { run: { enabled: true, judge: null }, stop: 2 }, data = Q.question(demo.PORT, 'paper', x), log = [], pads = [], clock = Clock();
    const play = Play({ canvas: fakeCanvas(10, 10), webgl: false, data, area: { w: 390, h: 844, top: 230, bottom: 804, dpr: 2 }, look: 'paper', pal: 'default', reduced: false, clock, out: { set: (p) => { if (p.pad) pads.push(p.pad); }, fire: (n) => log.push(n) } });
    play.apply('play', Q.receipt(demo.PORT, data, x)); clock.adv(1); [0, 1].forEach((k) => play.tiles.tap(k)); clock.adv(1);
    const { B } = play.state(), P = []; play.model.vs.forEach((v) => { for (let r = 0; r < 60; r += 1) P.push([B.x + (v.x + B.cw * (r % 2 ? 0.98 : 0.02)) / 2, B.y + (v.y + B.ch * (0.02 + 0.96 * r / 60)) / 2]); });
    play.board.down(...P[0]); P.slice(1).forEach((p) => play.board.move(...p)); play.board[end](); clock.adv(2); const n = () => log.filter((e) => e === 'answer').length, first = n();
    pads.length = 0; play.demo(); clock.adv(2); const shown = pads.length > 0;
    play.board.down(...P[0]); play.board.move(P[1][0], P[1][1]); play.board.up(); clock.adv(2); const r = [first, shown, n()]; play.free(); return r;
  };
  assert.deepEqual(run('up'), [1, false, 1]); assert.deepEqual(run('cancel'), [0, false, 1]);   // 碰过就不再示范（2026-12-24） global.wx = was;
});

/* ---------- 3 下拉不露底 ---------- */
test('外壳根上接住拖动，题里每一处拖动都到这里为止（本来就对）', () => {
  assert.equal(nodes('q-shell')[0].n.at.catchtouchmove, 'noop');
  KIDS.concat('run-pet').forEach((d) => nodes(d).forEach(({ n }) => assert.ok(!('capture-bind:touchmove' in n.at), d)));
});
test('Skyline 不靠 catchtouchmove：题开着时故事那条 scroll-view 自己关掉滚动，题也不在它里面（本来就对）', () => {
  const w = fs.readFileSync(path.join(X, 'pages/play/index.wxml'), 'utf8'), body = /<scroll-view class="chfull__scroll[^>]*>/.exec(w)[0];
  assert.match(body, /scroll-y="\{\{dice\.slip \|\| !dice\.lock && !\(quiz\.lock && playKit\.quiz && playKit\.show\)\}\}"/);
  const at = w.indexOf('<q-shell '), open = (w.slice(0, at).replace(/<!--[\s\S]*?-->/g, '').match(/<scroll-view\b/g) || []).length, close = (w.slice(0, at).replace(/<!--[\s\S]*?-->/g, '').match(/<\/scroll-view>/g) || []).length;
  assert.equal(open, close, '外壳被包在滚动区里');
});
test('题里能滚的每一块：不回弹，Skyline 要的 type 也写了', () => {
  let n = 0; KIDS.concat('q-shell').forEach((d) => nodes(d).forEach(({ n: x }) => { if (x.tag !== 'scroll-view') return; n += 1; assert.ok(x.at.enhanced, `${d} ${cls(x)} 没开 enhanced`); assert.equal(x.at.bounces, '{{false}}', `${d} ${cls(x)} 会回弹`); assert.equal(x.at.type, 'list', `${d} ${cls(x)} 没写 type`); }));
  assert.equal(n, 5);
});

/* ---------- 4 宠物不接手势 ---------- */
test('做题时宠物身上没有接手的一块，气泡只有能点的时候接；故事角落照旧能点', () => {
  const ss = read('run-pet', 'index.wxss'), L = nodes('run-pet'), hit = L.find((x) => /rp__hit/.test(cls(x.n))).n, say = L.find((x) => /rp__say/.test(cls(x.n))).n;
  assert.equal(hit.at['wx:if'], "{{mode === 'corner'}}"); assert.match(cls(say), /tap \? 'is-act'/);
  ['rp', 'rp__pet', 'rp__body', 'rp__cv', 'rp__say'].forEach((c) => assert.match(new RegExp(`\\.${c} \\{([^}]*)\\}`).exec(ss)[1], /pointer-events: none/, c));   // Skyline 里不指望从外面那层继承
  assert.match(ss, /\.rp__say\.is-act \{[^}]*pointer-events: auto/);
  assert.match(read('q-shell', 'index.wxss'), /\.qs__pet\{[^}]*pointer-events:none/);
  L.forEach(({ n }) => Object.keys(n.at).forEach((k) => assert.ok(!/^catch:?touch/.test(k), `宠物 ${cls(n)} 吃掉了 ${k}`)));
});

/* ---------- 手机的 Skyline：骰子那几层不许被故事页盖住、不许被裁没（12-24 真机） ---------- */
const layers = require('./layers.js'), parse2 = require('../story/lib/wxml.js').parse;
// 整屏小游戏开着时的扣心那一层例外：小游戏挂在页面根上，它要跳到同一层才看得见
test('playrun 的组件里没有 fixed：它会跳到页面根上比层级，骰子整层就看不见了', () => {
  [C, BOOK].flatMap((d) => layers.walk(d, /\.(wxss|wxml)$/)).forEach((f) => assert.ok(!/position\s*:\s*fixed/.test(fs.readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->/g, '').replace("data.kit ? 'position:fixed;z-index:var(--cy-z-popover,850)' : ''", '')), path.relative(X, f) + ' 用了 fixed，改 absolute'));
});
test('playrun 里没有「外层没高度、里面全是绝对定位」：它在手机上会把里面裁没', () => {
  [path.join(X, 'pages/playrun'), BOOK].flatMap((d) => layers.walk(d, /\.wxml$/)).forEach((f) => assert.deepEqual(layers.scan(f), [], path.relative(X, f)));
  // 当时出事的那两处，查得出来
  const css = layers.sheet('.a { position: absolute; top: 0; bottom: 0; } .on { position: absolute; top: 0; bottom: 0; } .rs { color: red; }'), look = (x) => layers.flat(parse2(x), css, (t) => (t === 'run-pet' ? ['position: absolute'] : null)).length;
  assert.equal(look("<view class=\"{{over ? 'on' : ''}}\"><run-pet /></view>"), 1); assert.equal(look('<view class="on"><run-pet /></view>'), 0);
  assert.equal(look('<view class="rs"><view class="a">字</view><run-pet wx:if="{{x}}" /></view>'), 1); assert.equal(look('<view class="rs"><view class="a" /><text>字</text></view>'), 0);
});
test('总控里直接挂着、自己写了层级的组件都开 virtualHost：不开的话层级出不了自己的外壳，会被掷骰那层压住、按不动', () => {
  const stage = read('run-stage', 'index.wxml'), parts = [...new Set([...stage.matchAll(/<((?:run|story|q)-[\w-]+)/g)].map((m) => m[1]))].filter((d) => !['run-pet', 'q-shell'].includes(d));   // 这两个外面有自己的一层，层级写在那层上
  assert.ok(parts.includes('run-duel') && parts.includes('run-open'));
  parts.forEach((d) => {
    if (d === 'run-map') return;   // 住在 pages/playkit，下面单查
    const css = layers.sheet(read(d, 'index.wxss')), root = parse2(read(d, 'index.wxml')).filter((n) => n.tag && n.tag !== 'wxs')[0], top = String(root.attrs.class).split(/[\s{]/)[0];
    if (/z-index/.test(css[top] || '')) assert.match(read(d, 'index.js'), /virtualHost: true/, d);
  });
  assert.match(fs.readFileSync(path.join(X, 'pages/playkit/components/run-map/index.js'), 'utf8'), /virtualHost: true/);
});

/* ---------- 故事页（pages/play）里掷骰加的那几层：按名单查，线上原来的层不归这里管 ---------- */
const PLAY = path.join(X, 'pages/play'), PAGE = require('../../lib/play-wxml.js').playWxml().replace(/<include src="dice-plain\.wxml" \/>/g, () => fs.readFileSync(path.join(PLAY, 'dice-plain.wxml'), 'utf8'));
const pageCss = ['play-topbar.wxss', 'index.wxss', 'theme-backpack.wxss'].map((f) => fs.readFileSync(path.join(PLAY, f), 'utf8')).join('\n'), PCSS = layers.sheet(pageCss), { last, pin } = layers;
const ROOT = ['dice-stage', 'dice-ghost', 'dice-bar'], TOP = 'dice-lost', IN = ['dice-veil', 'dice-air', 'dice-shade', 'dice-front', 'dice-obj'], FLOW = ['dice-cover', 'dice-side'];
const L = []; (function go(list, up) { list.forEach((n) => { if (!n.tag) return; const block = n.tag === 'block'; if (!block) L.push({ n, up, d: layers.declOf(n, PCSS) }); go(n.kids, block ? up : up.concat(n)); }); })(parse2(PAGE), []);
const has = (n, c) => layers.bare(n.attrs.class).split(/\s+/).includes(c), named = (c) => L.filter((x) => has(x.n, c));
const fixed = (n) => last(layers.declOf(n, PCSS), 'position') === 'fixed';
test('故事页里掷骰的层：名单上的都在，新加的层要写进名单', () => {
  const list = ROOT.concat(TOP, IN, FLOW), all = new Set(L.flatMap((x) => String(x.n.attrs.class || '').split(/[\s'"{}?:]+/)).filter((c) => /^dice-/.test(c)));
  assert.deepEqual([...all].sort(), list.concat('dice-ic').sort());   // 最后一个是里面的小图，不是层
});
test('故事页里掷骰的层：里面的东西不会被裁没', () => {
  const bad = (src) => layers.scan(path.join(PLAY, 'index.wxml'), src.replace('{{dice.bar}};', ''))   // 那一串只有颜色，没有高度
    .filter((b) => /\b(dice-|dplain)/.test(b.cls));
  assert.deepEqual(bad(PAGE), []);
  const was = PAGE.replace(/background:none;position:relative;pointer-events:none/g, 'background:none'); assert.notEqual(was, PAGE);
  assert.equal(bad(was).filter((b) => /dice-bar/.test(b.cls)).length, 2, '顶栏那两条原来就是这样没的，要查得出来');
  // 组件外壳自己写了 absolute 的：四边钉住，不然外壳没有大小
  const hosts = L.filter((x) => /^story-/.test(x.n.tag) && last(x.d, 'position') === 'absolute'); assert.ok(hosts.length >= 3);
  // 接手指的那两张（罗盘、正文里的卡）反过来：外壳写了 none，手机上里面谁都点不到。大小由 dice-next.js 的 box 给，普通页面才整屏加 none
  const hand = hosts.filter((x) => x.n.tag === 'story-next'); assert.equal(hand.length, 2);
  hand.forEach((x) => { const real = x.n.attrs.style.replace("{{dice.next.box ? '' : ';pointer-events:none'}}", ''); assert.doesNotMatch(real, /pointer-events/); ['left', 'top', 'right', 'bottom'].forEach((k) => assert.match(real, new RegExp('(^|;)' + k + ':0'))); });
  assert.match(PAGE, /<view wx:if="\{\{dice\.next\}\}" style="position:absolute;z-index:4;\{\{dice\.next\.box \|\| 'left:0;top:0;right:0;bottom:0;pointer-events:none'\}\}" data-card="diceNav" class="kit-tapsurface" hover-class="none" bindtouchstart="onNextDown" catchtap="onNextTap" aria-role="button" aria-label="下一站的卡">/);
  hosts.filter((x) => !hand.includes(x)).forEach((x) => { ['left', 'top', 'right', 'bottom'].forEach((k) => assert.ok(pin(x.d, k), `${x.n.tag}:${x.n.line} 没钉 ${k}`)); assert.match(x.d, /pointer-events:\s*none/, x.n.tag); });
  assert.match(read('story-side', 'index.wxml'), /m\.fly \? 'position:absolute;left:0;top:0;right:0;bottom:0;pointer-events:none'/);
});
test('故事页里掷骰的层：层级写死的数，fixed 不套 fixed，盖在总控上面的挂在页面根上', () => {
  ROOT.concat(TOP, IN).forEach((c) => named(c).forEach((x) => { const z = last(x.d, 'z-index'); assert.ok(!z || /^\d+$/.test(z), `${c} 的层级 ${z}：手机不认变量`); }));
  ROOT.forEach((c) => named(c).forEach((x) => { assert.equal(x.up.length, 0, c + ' 要直接挂在页面根上'); assert.ok(fixed(x.n), c); }));
  const lost = named(TOP); assert.equal(lost.length, 1); assert.deepEqual(lost[0].up.map((n) => n.attrs.class.split(' ')[0]), ['play'], '挂到根上就会压住章节门、背包'); assert.ok(fixed(lost[0].n));
  IN.concat(FLOW).forEach((c) => named(c).forEach((x) => { assert.ok(!fixed(x.n), c); assert.ok(x.up.some((n) => has(n, 'chfull')), c + ' 在故事页里面'); }));
  const z = (c) => +last(PCSS[c], 'z-index'), got = L.find((x) => x.n.tag === 'proto-sheets' && !x.up.length);
  assert.ok(z('dice-lost') > z('chfull') && z('dice-bar') > z('dice-stage'));
  assert.ok(+last(got.d, 'z-index') > z('dice-stage'), '「获得」小卡的外壳要高过总控：写在组件里面的层级出不来');
});
test('.play 里面的弹层压不过根上的总控：手机上它们开着时总控要让开', () => {
  const stage = named('dice-stage').find((x) => x.n.kids.some((k) => k.tag === 'run-stage')), hid = /\{\{storyMap \|\| sky && \(((?:[^()])*)\)/.exec(stage.n.attrs.class); assert.ok(hid);
  const over = hid[1].split('||').map((s) => s.trim());
  // 会盖在故事页上面的：章节门、路线图、各张半屏和弹窗。新加一种，这里和页面上都要加
  ['pSheet', 'themeBackpackOpen', 'routeFly.show', 'chapterGate.show', 'sessionToolsOpen', 'sheet.show', 'mapPopup.show', 'storyTasks.show', 'kitStart.show', 'casebook.show', 'journeyRewards.show', 'clueDrawer.show', 'evidence.show', 'cast.bill.show', 'cast.card.show', 'charOv.show', 'scoreOv.show', 'playKit.show && playKit.pop'].forEach((k) => assert.ok(over.includes(k), k + ' 开着时总控没让开'));
});
