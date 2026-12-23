'use strict';
// r7 第 4 / 8 项:开场飞越在开发者工具里整屏黑(黑幕只靠每帧 CSS 变量撤、底图没烘到就只有底色);旧物罢工出发前图源署名压在「先听…说两句」上。
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '../..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const RF = require('../../pages/play/utils/route-fly.js');
require('../../pages/playkit/components/route-fly/parts.js').take(RF, require('../../pages/play/utils/fly-video.js'));   // 组件在 playkit 分包,这两份由页面递进去

function fakeCanvas() {
  const calls = [];
  const ctx = new Proxy({ calls }, {
    get(o, k) { if (k in o) return o[k]; return (...a) => { calls.push([k, o.fillStyle, ...a]); }; },
    set(o, k, v) { o[k] = v; return true; },
  });
  return { calls, getContext: () => ctx, toDataURL: () => 'data:image/jpeg;base64,AAAA' };
}
const LAYOUT = RF.layoutFromCoords([[121.43, 31.21], [121.432, 31.212], [121.435, 31.211], [121.437, 31.214], [121.44, 31.215]]);

test('没有烘好的底图:按原型 VMPAL 现画街区,先铺底色再画楼和路', () => {
  const street = require('../../pages/playkit/utils/fly-street.js');
  const cv = fakeCanvas();
  assert.match(street.bake(LAYOUT, 'dark', { canvas: cv }), /^data:image\/jpeg/);
  const first = cv.calls.find((c) => c[0] === 'fillRect');
  assert.equal(first[1], '#0b1220');
  assert.ok(cv.calls.filter((c) => c[0] === 'stroke').length > 10, '画了街');
  assert.ok(cv.calls.filter((c) => c[0] === 'fill').length > 20, '画了楼块');
  assert.equal(street.bake(null, 'dark', { canvas: cv }), '');
  assert.equal(street.PAL.light.bg, '#eeeeec');
});

const realSetInterval = global.setInterval;
function mountFly(props) {
  let def;
  global.Component = (d) => { def = d; };
  global.wx = { getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844 }), nextTick: (f) => f(), vibrateShort() {}, createOffscreenCanvas: () => fakeCanvas() };
  delete require.cache[require.resolve('../../pages/playkit/components/route-fly/index.js')];
  require('../../pages/playkit/components/route-fly/index.js');
  const inst = {
    data: Object.assign({}, def.data, { layout: LAYOUT, img: '', kind: 'dark', glow: '#5AB8FF', me: '我', card: { city: '上海', name: '旧物罢工', stats: [], chs: [] }, look: 'cyber', pal: 'default', reducedMotion: false }, props),
    setData(o, cb) { Object.assign(this.data, o); if (cb) cb(); },
    createSelectorQuery() { return { select() { return { boundingClientRect() { return { exec() {} }; } }; } }; },
    triggerEvent() {},
  };
  Object.assign(inst, def.methods); inst._autoplay = false; inst._sp = Promise.resolve(require('../../pages/playkit/utils/fly-street.js'));
  def.lifetimes.attached.call(inst);
  if (global.setInterval === realSetInterval) clearInterval(inst._wd);   // 看门狗只在专门那条测试里用假时钟跑
  return inst;
}

test('飞越:没底图也有画面;黑幕退完由类收尾;一帧出错也撤黑幕', async () => {
  const fly = mountFly();
  await new Promise((r) => setImmediate(r));
  assert.match(fly.data.src, /^data:image\/jpeg/, '现画的街区当底图');
  assert.match(fly.data.persp, /;$/, '--glowa 后面要有分号,不然吞掉下一条 --s');
  fly.seek(0); assert.equal(fly.data.blackOff, false);
  fly.seek(3000); assert.equal(fly.data.blackOff, true);
  fly.seek(10000); assert.equal(fly.data.cardOn, true);
  const bad = mountFly();
  bad._render = () => { throw new Error('boom'); };
  bad.seek(3000); assert.equal(bad.data.blackOff, true);
  const withImg = mountFly({ img: 'https://x/9914301-dark.jpg' });
  assert.equal(withImg.data.src, 'https://x/9914301-dark.jpg');
  withImg.onImgErr();
  await new Promise((r) => setImmediate(r));
  assert.match(withImg.data.src, /^data:image\/jpeg/, '烘图加载失败换成现画的街区');
});

test('街区按需从 playkit 分包异步载入,不进 pages/play', () => {
  assert.match(read('pages/playkit/components/route-fly/index.js'), /require\.async\('\.\.\/\.\.\/utils\/fly-street\.js'\)/);
});

test('模板与样式:黑幕 off 类、卡片缺省落在定格态', () => {
  const wxml = read('pages/playkit/components/route-fly/index.wxml');
  assert.match(wxml, /class="op2__black \{\{blackOff \? 'off' : ''\}\}"/);
  assert.match(wxml, /<image class="m3__img" src="\{\{src\}\}"[^>]*binderror="onImgErr"/);
  const wxss = read('pages/playkit/components/route-fly/index.wxss');
  assert.match(wxss, /\.op2__black\.off \{ opacity:0; \}/);
  assert.match(wxss, /opacity:var\(--co, 1\); transform:translateY\(var\(--cy, 0px\)\) scale\(var\(--cs, 1\)\)/);
});

test('出发前图源署名:贴底 22px,不加安全区(与按钮组同一基准,不压「先听…说两句」)', () => {
  const css = read('pages/play/index.wxss');
  const line = css.split('\n').find((l) => l.startsWith('.st-intro__credit{'));
  assert.match(line, /bottom:22px;/);
  assert.doesNotMatch(line, /safe-area/);
});

test('初始化不靠图、不靠 observer:没布局先挂上、出错下一拍再试;看门狗 4.5s 撤黑幕、15s 出卡', () => {
  let tick = null;
  const realSI = global.setInterval; const realCI = global.clearInterval;
  global.setInterval = (fn) => { tick = fn; return 1; };
  global.clearInterval = () => { tick = null; };
  try {
    // 布局晚到:挂上时没有,看门狗下一拍补建
    const late = mountFly({ layout: null });
    assert.equal(late.data.ready, false);
    late.data.layout = LAYOUT; tick();
    assert.equal(late.data.ready, true, '布局到了就建好');
    // 建的时候抛错:记在 _err,下一拍再试
    const flaky = mountFly({ layout: null });
    const build = flaky._build; let fails = 1;
    flaky._build = function (L) { if (fails-- > 0) throw new Error('boom'); return build.call(this, L); };
    flaky.data.layout = LAYOUT; tick();
    assert.equal(flaky.data.ready, false); assert.match(String(flaky._err), /boom/);
    tick(); assert.equal(flaky.data.ready, true);
    // 什么都建不起来:黑幕 4.5s 撤、15s 直接出卡
    const dead = mountFly({ layout: null });
    for (let i = 0; i < 15; i++) tick();
    assert.equal(dead.data.blackOff, true);
    assert.equal(dead.data.cardOn, false);
    for (let i = 15; i < 50; i++) tick();
    assert.equal(dead.data.cardOn, true);
    assert.equal(dead.data.vars, '', '清掉每帧变量,卡片落回定格态缺省');
  } finally { global.setInterval = realSI; global.clearInterval = realCI; }
});

test('截图脚本:MAP_BASE 下的烘图清单由 Node 先取好,wx.request 的 mock 直接回(开发者工具校验域名时 127.0.0.1 请求会 fail)', async () => {
  const { mapsTable } = require('../../scripts/_shot_states.js');
  const seen = [];
  const got = await mapsTable('http://127.0.0.1:8765/oss/maps/', ['9914301', '404'], async (u) => { seen.push(u); if (u.endsWith('404.json')) throw new Error('404'); return { path: [[0, 0], [1, 1]] }; });
  assert.deepEqual(seen, ['http://127.0.0.1:8765/oss/maps/9914301.json', 'http://127.0.0.1:8765/oss/maps/404.json']);
  assert.deepEqual(Object.keys(got), ['http://127.0.0.1:8765/oss/maps/9914301.json']);
  assert.deepEqual(await mapsTable('', ['1'], async () => ({ path: [] })), {});
  const src = read('scripts/_shot_states.js');
  assert.match(src, /guardNetwork\(mp, maps\)/);
  assert.match(src, /const hit = tbl && tbl\[u\];/);
});
