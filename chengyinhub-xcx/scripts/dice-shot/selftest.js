#!/usr/bin/env node
'use strict';
// 一条命令测完截图工具：node scripts/dice-shot/selftest.js。只用 sample/，不依赖别的组。
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { SITE, launch, openPage } = require('./browser.js');
const { buildPage } = require('./page.js');
const { shoot, args } = require('./shot.js');
const { compose, gridOf, readShots } = require('./sheet.js');
const { pair } = require('./pair.js');
const { checkDecl, compileWxss } = require('./wxss.js');
const { compileExpr } = require('./wxml.js');

const CARD = path.join(__dirname, 'sample/card');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'dice-selftest-'));
const tests = [];
const test = (name, fn) => tests.push([name, fn]);
let browser;

// 开一页，返回 ev(fn)：在网页里跑，self 是组件的 this
async function stage(dir, scene, opt = {}) {
  const { page, errors, close } = await openPage(browser, { w: 390, h: 844, scale: 1, mounts: { '/page.html': buildPage(dir).html, '/fs': '/' } });
  await page.goto(`${SITE}/page.html`);
  await page.evaluate((q) => window.SHOT.open(q), { scene, look: 'paper', pal: 'default', w: 390, h: 844, ...opt });
  const ev = (fn, a) => page.evaluate(`(async()=>{const self=document.querySelector('wx-host').inst.self;const step=(s)=>SHOT.live.step(s);const $=(s)=>document.querySelector(s);const a=${JSON.stringify(a === undefined ? null : a)};return (${fn})({self,step,$,a});})()`);
  return { page, errors, ev, close };
}
// 现写一个小组件
let made = 0;
function little({ wxml = '<view></view>', wxss = '', js = 'Component({})', scene = '{}', json = '{"component":true}' }) {
  made += 1;
  const dir = path.join(TMP, `c${made}`);
  fs.mkdirSync(dir);
  Object.entries({ 'index.wxml': wxml, 'index.wxss': wxss, 'index.js': js, 'index.json': json, 'demo.js': `module.exports={scenes:{a:Object.assign({component:true},${scene})}}` }).forEach(([f, t]) => fs.writeFileSync(path.join(dir, f), t));
  return dir;
}

test('模板：条件、循环、模板、插槽、子组件、wxs、rpx、样式隔离', async () => {
  const { ev, errors, close } = await stage(CARD, 'idle');
  const r = await ev(({ $ }) => {
    const all = (s) => [...document.querySelectorAll(s)];
    return {
      title: $('.title').textContent, state: all('.state').map((e) => e.textContent), rows: all('.row').map((e) => e.textContent), grid: all('.gi').map((e) => e.textContent),
      chips: all('.chip').map((e) => e.textContent), lead: $('.chip').firstElementChild.className, top: $('.card').getBoundingClientRect().top, titleSize: getComputedStyle($('.title')).fontSize,
      color: getComputedStyle($('.title')).color, hostGap: getComputedStyle($('.c0')).marginRight, dot: getComputedStyle($('.dot')).backgroundColor, sv: $('.sv').scrollTop,
    };
  });
  assert.equal(r.title, '最后一件失物 · peng · 6');
  assert.deepEqual(r.state, ['等']);
  assert.deepEqual(r.rows, ['1. 门铃响了。', '2. 灯灭了。', '3. 有人来。']);
  assert.deepEqual(r.grid, ['10', '11', '20', '21']);
  assert.deepEqual(r.chips, ['甲0', '乙0']);
  assert.equal(r.lead, 'dot');
  assert.equal(r.top, 52);
  assert.equal(r.titleSize, '18.72px', '@supports 要丢掉，rpx 要换算');
  assert.notEqual(r.color, 'rgb(255, 0, 255)', '子组件的样式漏出来了');
  assert.equal(r.hostGap, '10.4px');
  assert.equal(r.dot, 'rgb(255, 204, 0)', '插槽里的节点要用外面的样式');
  assert.equal(r.sv, 40);
  assert.deepEqual(errors, []);
  await close();
});

test('生命周期、Behavior、observers、setData 路径、属性类型、selectComponent', async () => {
  const { ev, close } = await stage(CARD, 'idle');
  const r = await ev(async ({ self, step }) => {
    const out = { order: self.order.slice(), hi: self.hi(), beh: self.data.fromBehavior, size: self.size, pic: self.pic, deep0: self.deepN || 0 };
    const row = document.querySelector('.row');
    self.addOne();
    out.rows = document.querySelectorAll('.row').length;
    out.deep = self.deepN - out.deep0;
    self.swap();
    out.kept = document.querySelectorAll('.row')[1] === row;
    await step({ props: { run: { n: 9 } } });
    out.n = self.lastN;
    out.chip = self.selectComponent('.c1').data.label;
    out.many = self.selectAllComponents('.c0, .c1').length;
    out.owner = self.selectComponent('.c1').selectOwnerComponent() === self;
    await step({ props: { show: false } });
    out.empty = !document.querySelector('.card');
    return out;
  });
  assert.deepEqual(r.order, ['created', 'behavior', 'attached', 'show', 'ready']);
  assert.deepEqual([r.hi, r.beh, r.size, r.pic], ['hi', 1, [400, 120], [40, 20]]);
  assert.deepEqual([r.rows, r.deep, r.kept, r.n], [4, 1, true, 9]);
  assert.deepEqual([r.chip, r.many, r.owner, r.empty], ['乙', 2, true, true]);
  await close();
});

test('手指：点、catch、冒泡、mut-bind、按住的样子、拖、打字、被挡住要报错', async () => {
  const { ev, close } = await stage(CARD, 'idle');
  const r = await ev(async ({ self, step, $ }) => {
    const out = {};
    await step({ tap: '.go' });
    out.went = self.went; out.card = self.cardTaps || 0; out.state = $('.state').textContent; out.sum = self.data.sum; out.armed = $('.knob').style.opacity;
    await step({ expect: 'act', type: 'roll' });
    await step({ tap: '.c1 .chip' });
    out.picked = self.data.picked; out.hot = document.querySelectorAll('.is-hot').length; out.card2 = self.cardTaps;
    await step({ tap: '.mut2' });
    out.muts = self.muts;
    await step({ down: '.go' }); await step({ wait: 100 });
    out.down = $('.go').classList.contains('is-down');
    await step({ up: true }); await step({ wait: 500 });
    out.up = $('.go').classList.contains('is-down');
    const k = $('.knob').getBoundingClientRect();
    await step({ drag: [k.left + 10, k.top + 10, k.left + 130, k.top + 10], ms: 160 });
    out.x = Math.round(self.data.x); out.moves = self.moves;
    await step({ expect: 'feel' });
    await step({ input: '.say', text: '开门' });
    out.word = self.data.word;
    out.none = await step({ tap: '.nobody' }).catch((e) => e.message);
    const lid = document.createElement('wx-view'); lid.owner = $('.card').owner; lid.style.cssText = 'position:fixed;left:0;top:0;width:100%;height:100%'; $('#phone').appendChild(lid);
    out.lid = await step({ tap: '.go' }).catch((e) => e.message);
    out.miss = await step({ expect: 'done' }).catch((e) => e.message);
    return out;
  });
  assert.deepEqual(r.went, { kind: 'roll', nUp: 7 });
  assert.deepEqual([r.card, r.state, r.sum, r.armed], [0, '一', 9, '0.5']);
  assert.deepEqual([r.picked, r.hot, r.card2, r.muts], [1, 1, 1, 1]);
  assert.deepEqual([r.down, r.up, r.x, r.moves, r.word], [true, false, 120, 10, '开门']);
  assert.match(r.none, /画面上没有/);
  assert.match(r.lid, /点不到 \.go.*挡住/);
  assert.match(r.miss, /没等到事件 done/);
  await close();
});

test('root-portal：切换位置保留节点、查询和冒泡，父级卸载无残留', async () => {
  const dir = little({
    wxml: '<view wx:if="{{show}}" class="clip" bindtap="hit"><root-portal enable="{{!!data.kit}}"><view id="mark" class="mark" /></root-portal><view id="tail" /></view>',
    wxss: '.clip{height:1px;overflow:hidden;transform:translateY(100px)} .mark{position:fixed;top:20px;left:20px;width:40px;height:40px}',
    js: 'Component({data:{show:true,data:{}},methods:{hit(){this.hits=(this.hits||0)+1}}})',
  });
  const { ev, errors, close } = await stage(dir, 'a');
  try {
    const result = await ev(async ({ self, step, $ }) => {
      const mark = $('#mark'), clip = $('.clip');
      const inline = clip.contains(mark);
      self.setData({ data: { kit: true } });
      const root = mark.parentElement.parentElement === $('#phone');
      const found = await new Promise(resolve => self.createSelectorQuery().select('#mark').boundingClientRect(resolve).exec());
      await step({ tap: '#mark' });
      self.setData({ data: {} });
      const back = clip.contains(mark) && clip.lastElementChild === $('#tail');
      self.setData({ data: { kit: true } });
      const same = mark === $('#mark');
      self.setData({ show: false });
      return [inline, root, found.top, self.hits, back, same, $('wx-root-portal'), $('#mark')];
    });
    assert.deepEqual(result, [true, true, 20, 1, true, true, null, null]);
    assert.deepEqual(errors, []);
  } finally { await close(); }
});

test('slider：步长、上下界、禁用、拖动和无障碍调整', async () => {
  const dir = little({
    wxml: '<slider id="range" min="{{lo}}" max="{{hi}}" step="2" value="{{v}}" disabled="{{lock}}" data-j="1" aria-label="分点" bindchanging="move" bindchange="end" />',
    js: `Component({
      data: { lo: 2, hi: 10, v: 4, lock: false },
      methods: {
        move(e) { this.moving = e.detail.value; },
        end(e) { this.count = (this.count || 0) + 1; this.last = [e.currentTarget.dataset.j, e.detail.value]; },
      }
    })`,
  });
  const { ev, errors, close } = await stage(dir, 'a');
  try {
    const r = await ev(async ({ self, step, $ }) => {
      const input = $('#range input'), box = input.getBoundingClientRect();
      const start = [input.type, input.getAttribute('aria-label'), input.valueAsNumber];
      await step({ drag: [box.left + box.width / 4, box.top + 8, box.right + 2, box.top + 8], ms: 100 });
      const dragged = [self.moving, self.count, self.last];
      self.setData({ lo: 12, hi: 20, v: 16, lock: true });
      await step({ tap: '#range' });
      const locked = [input.disabled, input.valueAsNumber, self.count];
      self.setData({ lock: false });
      input.stepDown();
      input.dispatchEvent(new Event('change'));
      return [start, dragged, locked, self.count, self.last];
    });
    assert.deepEqual(r, [['range', '分点', 4], [10, 1, ['1', 10]], [true, 16, 1], 2, ['1', 14]]);
    assert.deepEqual(errors, []);
  } finally { await close(); }
});

test('时间：定时器、CSS 动画、过渡结束、画布逐帧都跟着假时间走', async () => {
  const { ev, close } = await stage(CARD, 'idle');
  const r = await ev(async ({ self, step, $ }) => {
    const x = () => new DOMMatrix(getComputedStyle($('.row')).transform).e;
    const out = { a: x() };
    self.later(); self.fade();
    await new Promise((ok) => { setTimeout(ok, 120); });
    out.b = x(); out.still = self.data.step;
    await step({ wait: 480 });
    out.c = x(); out.gone = self.goneAt; out.s1 = self.data.step;
    await step({ wait: 540 });
    out.d = x(); out.s2 = self.data.step;
    const p = document.querySelector('canvas').getContext('2d').getImageData(180, 20, 40, 1).data;
    out.px = [p[0], p[39 * 4 + 3]];
    return out;
  });
  assert.ok(Math.abs(r.a - 100) < 0.01 && Math.abs(r.b - 100) < 0.01, '没推时间就不该动');
  assert.ok(Math.abs(r.c - 52) < 3, `480 毫秒时应在一半附近，现在 ${r.c}`);
  assert.ok(r.gone >= 400 && r.gone <= 440, `过渡结束在 ${r.gone}`);
  assert.deepEqual([r.still, r.s1, r.s2, r.d], [0, 0, 5, 0]);
  assert.deepEqual(r.px, [255, 0]);
  await close();
});

test('没实现的 wx 接口、内联样式、wxss、wxml 都报错写清名字', async () => {
  const a = await stage(CARD, 'idle');
  const r = await a.ev(async ({ self, step }) => { await step({ call: ['ask'] }); return { log: SHOT.report().errors, wx: self.data.word }; });
  assert.match(r.log.join(), /wx\.chooseLocation 截图工具没实现/);
  await a.close();
  const run = (dir) => shoot(browser, args([dir, '--look', 'paper', '--at', '0', '--out', path.join(TMP, 'bad')]));
  const swallowed = await run(little({ js: 'Component({attached(){try{wx.request({})}catch(e){}}})' }));
  assert.match(swallowed.errors.join(), /不许自己发请求/, '被 try 吞掉也要算失败');
  const inline = await run(little({ wxml: '<view style="{{s}}">字</view>', js: 'Component({data:{s:"clip-path:circle(5px)"}})' }));
  assert.match(inline.errors.join(), /clip-path/);
  const boom = await run(little({ js: 'Component({attached(){this.nope()}})' }));
  assert.match(boom.errors.join(), /nope is not a function/);
  const flat = await run(little({ wxml: '<canvas type="2d" style="height:0px"></canvas>' }));
  assert.match(flat.notes.join(), /画布没有大小/);
  const full = await stage(little({ wxml: '<view class="a"></view>', wxss: '.a{height:100%}' }), 'a');
  assert.equal(await full.ev(({ $ }) => $('.a').clientHeight), 844);
  await full.close();
  const doc = await run(little({ js: 'Component({attached(){document.title="x"}})' }));
  assert.ok(doc.errors.length, '小程序里没有 document');
  assert.throws(() => buildPage(little({ wxss: '.a{\n  clip-path: circle(5px);\n}\n.b{mix-blend-mode:screen}' })), /index\.wxss:2 clip-path[\s\S]*index\.wxss:4 mix-blend-mode/);
  assert.throws(() => buildPage(little({ wxml: '<swiper></swiper>' })), /<swiper> 没在 index\.json/);
  assert.throws(() => buildPage(little({ wxml: '<view>\n<text></view>' })), /index\.wxml:2 .*<\/view> 对不上/);
  assert.throws(() => buildPage(little({ wxml: '<view wx:else></view>' })), /前面没有 wx:if/);
  assert.throws(() => buildPage(little({ wxml: '<canvas></canvas>' })), /type=/);
  assert.throws(() => buildPage(little({ json: '{"component":true,"usingComponents":{"x":"./none"}}' })), /组件缺文件/);
  assert.throws(() => buildPage(little({ scene: '{},x=require("lodash")' })), /非相对路径/);
});

test('Skyline 不认的样式逐条查', async () => {
  const bad = [['clip-path', 'circle(1px)'], ['mix-blend-mode', 'screen'], ['display', 'grid'], ['position', 'sticky'], ['overflow-x', 'hidden'], ['overflow', 'auto'], ['background-image', 'linear-gradient(red,blue), url(a.png)'], ['mask-image', 'url(a), url(b)'], ['filter', 'drop-shadow(0 0 1px red)'], ['width', '2em'], ['color', 'currentColor'], ['height', 'min(1px, 2px)'], ['backdrop-filter', 'blur(2px) saturate(2)'], ['float', 'left'], ['background', 'repeating-linear-gradient(red, blue 2px)'], ['background', 'linear-gradient(red 2rpx, blue)'], ['-webkit-line-clamp', '2']];
  bad.forEach(([p, v]) => assert.ok(checkDecl(p, v).some((x) => x[0] === 'error'), `${p}:${v} 该报错`));
  const good = [['display', 'flex'], ['overflow', 'hidden'], ['background', 'linear-gradient(rgba(0,0,0,.1), red)'], ['mask-image', 'linear-gradient(red, blue)'], ['backdrop-filter', 'blur(2px)'], ['width', 'calc(100% - 20rpx)'], ['transform', 'perspective(100px) rotateX(2deg)'], ['--x', '2em'], ['font-family', '"Gemini"']];
  good.forEach(([p, v]) => assert.deepEqual(checkDecl(p, v), [], `${p}:${v} 不该报`));
  assert.ok(compileWxss('* { color: red }', 'x').issues.length && compileWxss('.a[b] { color: red }', 'x').issues.length && compileWxss('.a:hover { color: red }', 'x').issues.length && compileWxss('view.a { color: red }', 'x').issues.length);
  assert.deepEqual(compileWxss('.a:first-child > .b::after, :host { color: red }', 'x').issues, []);
});

test('表达式', async () => {
  const G = (s, k) => s[k];
  const M = (o, k) => (o === null || o === undefined ? undefined : o[k]);
  const run = (src, s) => new Function('s', 'G', 'M', `return ${compileExpr(src, (m) => { throw new Error(m); })}`)(s, G, M);
  assert.equal(run('a.b.c', {}), undefined);
  assert.equal(run('1 + 2 * 3 - 4 / 2', {}), 5);
  assert.equal(run('a ? b ? 1 : 2 : 3', { a: 1, b: 0 }), 2);
  assert.equal(run('!a && b[0]["x-y"] === 1', { b: [{ 'x-y': 1 }] }), true);
  assert.equal(run("'it\\'s' + (10 - 2 - 3)", {}), "it's5");
  assert.deepEqual(run('{a, b: 2, ...c}', { a: 1, c: { d: 3 } }), { a: 1, b: 2, d: 3 });
  assert.throws(() => run('a => a', {}), /不能写/);
  assert.throws(() => run('a = 1', {}), /不能写/);
  assert.throws(() => run('a?.b', {}), /不能写/);
});

test('一串动作、截图、每次一样、mount 老写法、拼大图', async () => {
  const out = path.join(TMP, 'roll');
  const o = args([CARD, '--scene', 'roll', '--look', 'stardust,paper', '--out', out]);
  const r = await shoot(browser, o);
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.shots.map((s) => `${s.look}/${s.shot}`), ['stardust/进来', 'stardust/掷完', 'paper/进来', 'paper/掷完']);
  assert.deepEqual(r.logs[0].events.map((e) => e.name), ['act', 'feel']);
  const first = r.shots.map((s) => fs.readFileSync(s.file));
  assert.ok(!first[0].equals(first[1]), '前后两张应该不同');
  const again = await shoot(browser, { ...o, out: path.join(TMP, 'roll2') });
  again.shots.forEach((s, i) => assert.ok(fs.readFileSync(s.file).equals(first[i]), `${s.shot} 两次不一样`));
  const grid = gridOf(readShots(out), 'look');
  assert.deepEqual(grid.cols, ['星尘 stardust', '纸本 paper']);
  assert.deepEqual(grid.rows.map((x) => x.label), ['roll · 进来', 'roll · 掷完']);
  await compose(browser, grid, path.join(out, 'sheet.png'), 100);
  const png = fs.readFileSync(path.join(out, 'sheet.png'));
  assert.ok(png.readUInt32BE(16) > 400 && png.readUInt32BE(20) > 600, '大图太小');
  const old = path.join(TMP, 'old');
  fs.mkdirSync(old);
  fs.writeFileSync(path.join(old, 'demo.js'), 'module.exports={scenes:{a:{at:[0,320],mount(env){const d=env.text("0","left:0;top:0");const f=()=>{d.textContent=String(env.clock.now());env.clock.raf(f)};f();const c=env.canvas(10,10);if(!c.getContext("webgl"))throw new Error("没有 webgl");}}}}');
  const m = await shoot(browser, args([old, '--look', 'cyber', '--out', path.join(TMP, 'oldout')]));
  assert.deepEqual([m.errors, m.shots.length], [[], 2]);
});

test('和原型左右对照', async () => {
  const o = args([CARD, '--look', 'stardust', '--out', path.join(TMP, 'pair')]);
  const r = await pair(browser, { ...o, how: {}, proto: path.join(__dirname, 'sample/site') });
  assert.deepEqual(r.errors, []);
  assert.ok(fs.statSync(r.file).size > 5000);
  const web = fs.readFileSync(path.join(TMP, 'pair', 'web-idle-stardust-default.png'));
  assert.equal(web.readUInt32BE(16), 780);
  assert.ok(!web.equals(fs.readFileSync(path.join(TMP, 'pair', 'web-roll-stardust-default.png'))));
  const lost = await pair(browser, { ...o, how: { go: ['x'], el: '#none' }, scenes: ['idle'], proto: path.join(__dirname, 'sample/site') });
  assert.match(lost.errors.join(), /网页：/);
});

(async () => {
  const t0 = Date.now();
  browser = await launch();
  let bad = 0;
  const lines = await Promise.all(tests.map(async ([name, fn]) => {
    const t = Date.now();
    try { await fn(); return `过  ${name}（${((Date.now() - t) / 1000).toFixed(1)} 秒）`; } catch (e) { bad += 1; return `没过 ${name}\n    ${(e.stack || e.message).split('\n').slice(0, 14).join('\n    ')}`; }
  }));
  await browser.close();
  fs.rmSync(TMP, { recursive: true, force: true });
  console.log(lines.join('\n'));
  console.log(`${tests.length - bad} / ${tests.length} 过，${((Date.now() - t0) / 1000).toFixed(1)} 秒`);
  if (bad) process.exitCode = 1;
})().catch((e) => { console.error(e); process.exitCode = 1; });
