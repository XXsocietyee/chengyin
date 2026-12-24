/* 把手每一帧跟手：两种渲染各走一遍真组件，手指每动一下都量把手在哪，再数 setData。
   标准答案按 engine/deal.js 一步步算，渲染层那两份式子（drag.wxs、sky.js）都要和它一样 */
const test = require('node:test'), A = require('node:assert'), fs = require('fs'), path = require('path');
const { world, NONE } = require('../../run-open/test/kit/mount.js'), D = require('../engine/deal.js'), { run } = require('../demo.js'), { createDuel } = require('../../run-open/test/kit/duel.js'), DIR = path.join(__dirname, '..');
const CAPS = { hp: 5, sta: 10, luck: 5 }, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), at = s => +/translate[XY]\(([-\d.]+)px\)/.exec(s)[1];
let seed = 20261224; const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
const wxs = () => { const m = { exports: {} }; new Function('module', fs.readFileSync(path.join(DIR, 'drag.wxs'), 'utf8'))(m); return m.exports; };
/* 只取式子那一份：sky.js 顶上要 Behavior，借一下就还 */
const sky = () => { const f = require.resolve('../sky.js'), was = globalThis.Behavior; delete require.cache[f]; globalThis.Behavior = d => d; try { return require(f).spot; } finally { globalThis.Behavior = was; delete require.cache[f]; } };
const finger = (...x) => ({ touches: x.map(clientX => ({ clientX })), changedTouches: x.map(clientX => ({ clientX })) });

/** 一台手机：kind 是 'page'（wxs）或 'sky'（worklet）。knobs() 是屏上两个把手此刻的位置；nums 是送到界面的每一次 */
function phone(kind, props, o = {}) {
  let bind = [], c = null; const drag = wxs(), style = {}, state = {}, seen = [], w = world({ W: o.W || 390, wx: kind === 'sky' ? { worklet: { shared: value => ({ value }), runOnJS: f => (...a) => f(...a), timing: v => v, Easing: { bezier() {} } } } : {}, wire(x) { c = x; if (kind === 'sky') { x.renderer = 'skyline'; x.applyAnimatedStyle = (k, f) => { bind = bind.filter(b => b[0] !== k).concat([[k, f]]); }; } } });
  delete require.cache[require.resolve('../sky.js')];
  const m = w.mount(DIR, { show: true, run: run({ n: 14 }), data: {}, ...props }), owner = { getState: () => state, callMethod: (n, a) => c[n](a), selectComponent: k => ({ setStyle: s => { style[k] = s; } }) };
  let was = ''; const look = () => { if (c.data.grip !== was) { const old = was; was = c.data.grip; drag.grip(was, old, owner); } }, set = c.setData;
  c.setData = (q, f) => { seen.push(Object.keys(q)); set(q, () => { if (f) f(); }); look(); }; look();
  const flow = () => m.c._flow;
  return {
    w, m, c, seen, flow, pan: (state, x) => c.onPan({ state, absoluteX: x }),
    async ready() { await w.T.go(2400); seen.length = 0; return this; },
    down: (...x) => drag.down({ type: 'touchstart', ...finger(...x) }, owner), move: (...x) => drag.move({ type: 'touchmove', ...finger(...x) }, owner),
    up: (type = 'touchend', ...rest) => drag.up({ type, touches: finger(...rest).touches, changedTouches: [{ clientX: 0 }] }, owner),
    knobs: () => (kind === 'sky' ? ['.rp__h0', '.rp__h1'].map(k => at(bind.find(b => b[0] === k)[1]().transform)) : [at(style['.rp__h0'].transform), at(style['.rp__h1'].transform)]),
    /* 渲染层此刻的三列（离左边多远、宽、数字、淡不淡）和四个箭头 */
    face() { const q = k => (kind === 'sky' ? bind.find(b => b[0] === k)[1]() : style[k]); return [0, 1, 2].map(i => { const c = q('.rp__col' + i); return [at(c.transform), +c.width.replace('px', ''), Math.round(at(q('.rp__reel' + i).transform) / -52), +c.opacity]; }).concat([0, 1, 2, 3].map(i => +q('.rp__ar' + i).opacity)); },
    x: q => (c._win.W - c.data.w) / 2 + q, end() { m.detach(); A.deepEqual(w.left(), NONE); w.end(); },
  };
}
/* 到头只让 4 像素，不然大半格 */
function give(lay, v, j, a, caps) { const k = lay.knobs(v), m = a !== k[j] && D.same(v, D.move(v, j, (j ? v.hp + v.sta : v.hp) + Math.sign(a - k[j]), caps)) ? 4 : lay.u * 0.62; k[j] = clamp(a, k[j] - m, k[j] + m); return k; }
/* 三列和箭头该是什么样 */
function want(N, W, v, caps) { return D.layout(N, W).heads(v).map((q, i) => [q.c - q.w / 2, q.w, v[D.KS[i]], v[D.KS[i]] ? 1 : 0.45]).concat([0, 1].flatMap(j => [-1, 1].map(d => (D.same(v, D.move(v, j, (j ? v.hp + v.sta : v.hp) + d, caps)) ? 0.65 : 1)))); }
const flat = (a, b, t) => a.flat().forEach((x, i) => A.ok(Math.abs(x - b.flat()[i]) < 0.011, `${t}：${JSON.stringify(a)} 应是 ${JSON.stringify(b)}`));
/** 标准答案：照以前每动一下就算一遍的那几行 */
function answer(N, W, v, j, off) {
  const lay = D.layout(N, W); return { get v() { return v; }, go(x) { const a = clamp(x - off, 0, lay.w); v = D.move(v, j, lay.cut(j, a), CAPS); return give(lay, v, j, a, CAPS); } };
}
const near = (a, b, t) => a.forEach((x, i) => A.ok(Math.abs(x - b[i]) < 0.011, `${t}：${a} 应是 ${b}`));

test('算法三份一样：每个点数、四种宽度，随便拖，格子和位置都和 engine 对得上', async () => {
  const two = [wxs().spot, sky()], { cols, free } = wxs();
  for (const W of [320, 360, 390, 430]) for (let N = 6; N <= 20; N++) for (const caps of [CAPS, { hp: 8, sta: 8, luck: 8 }]) for (const j of [0, 1]) {
    let v = D.first(null, N, caps); const L = D.layout(N, W), r = [(W - L.w) / 2, L.w, L.u, N, caps.hp, caps.sta, caps.luck, L.heads(v)[0].d, L.size], off = rnd() * 50 - 25;
    for (let i = 0; i < 40; i++) {
      const x = rnd() * (W + 120) - 60, a = clamp(x - r[0] - off, 0, L.w), n = D.move(v, j, L.cut(j, a), caps), k = give(L, n, j, a, caps);
      for (const f of two) { const q = f(r, j, off, v.hp, v.hp + v.sta, x); A.deepEqual(q.slice(0, 2), [n.hp, n.hp + n.sta]); A.ok(Math.abs(q[2] - k[0]) + Math.abs(q[3] - k[1]) < 1e-9, JSON.stringify([q, k])); }
      const q = cols(r, n.hp, n.hp + n.sta), y = want(N, W, n, caps); flat(q, y.slice(0, 3).map(c => c.slice(0, 3)), '三列'); [0, 1, 2, 3].forEach(i => A.equal(free(r, i >> 1, n.hp, n.hp + n.sta, i % 2 ? 1 : -1), y[3 + i] === 1));
      v = n;
    }
  }
});
for (const kind of ['page', 'sky']) for (const reduced of [false, true]) {
  const name = (kind === 'sky' ? 'Skyline' : '普通页面') + (reduced ? '（减弱动态）' : '');
  test(name + '：一次拖动 60 下，把手下下都到位，数字当下就翻，setData 不超过 3 次，每一下算不到 4 毫秒，松手的数和以前一样', async () => {
    for (const W of [320, 390]) for (const j of [0, 1]) {
      const p = await phone(kind, { reduced }, { W }).ready(), x0 = p.x(p.m.data.knobs[j].x) + 3, q = answer(14, W, p.flow().value, j, 3); let over = 0, slow = [], last = JSON.stringify(q.v), spots = new Set(), all = new Set(); p.down(x0); near(p.knobs(), q.go(x0 - p.x(0)), name + ' 按下');
      if (kind === 'sky') p.pan(0, x0);
      for (let i = 1; i <= 60; i++) {
        const x = x0 + (j ? 1 : -1) * (25 + Math.sin(i * 0.23) * 38); if (kind === 'sky' && i > 4) { p.pan(i === 5 ? 1 : 2, x); near(p.knobs(), answer(14, W, p.flow().value, j, 3).go(x - p.x(0)), '逻辑层还没收到'); }
        const t0 = process.hrtime.bigint(); p.move(x); slow.push(Number(process.hrtime.bigint() - t0) / 1e6); const k = q.go(x - p.x(0)); near(p.knobs(), k, name + ' 第 ' + i + ' 下'); spots.add(p.knobs()[j]); all.add(k[j].toFixed(2));
        if (JSON.stringify(q.v) !== last) { over++; last = JSON.stringify(q.v); } flat(p.face(), want(14, W, q.v, CAPS), name + ' 第 ' + i + ' 下的数字'); p.w.T.run(16);
      }
      if (kind === 'sky') p.pan(3, x0); p.up(); const n = p.seen.length; A.ok(over > 6, '没过几次线 ' + over); A.ok(spots.size > 25 && spots.size >= all.size - 1, '把手没在动 ' + spots.size); A.equal(p.m.data.flat, false); A.ok(n <= 3, `${n} 次 ` + JSON.stringify(p.seen)); slow.sort((a, b) => a - b); A.ok(slow[56] < 4, '每一下 ' + slow.slice(-4).join()); A.deepEqual(p.m.data.cols.map(c => c.n), [q.v.hp, q.v.sta, q.v.luck]);
      A.deepEqual(p.flow().value, q.v); near(p.knobs(), D.layout(14, W).knobs(q.v), '松手'); A.equal(p.m.data.grab, -1);
      p.w.T.run(500); p.m.call('onGo'); A.deepEqual(p.m.of('act').filter(a => a.type === 'points').map(a => a.payload), [q.v]); p.end();
    }
  });
  test(name + '：第二根手指、拖出屏幕、没到能拖、切后台、按返回，都照旧', async () => {
    const p = phone(kind, { reduced, geo: createDuel({ W: 390, H: 844, n: 14 }).geo() }); const early = () => { p.w.T.run(300); p.down(150); p.move(260); A.equal(p.flow().state, 'pour'); A.equal(p.flow().grip, null); p.up(); }; if (!reduced) early(); await p.ready();
    const k0 = () => p.x(p.m.data.knobs[0].x); let x = k0(), rest = p.knobs();
    p.down(x); if (kind === 'sky') p.pan(1, x - 8); p.move(x - 8); p.down(x - 8, 300); if (kind === 'sky') p.pan(2, 250); near(p.knobs(), rest, '第二根手指一落，从第一根那儿重新拿起'); p.up('touchend', x - 8);
    const v = p.flow().value; near(p.knobs(), D.layout(14, 390).knobs(v), '抬起一根就放下'); p.move(x - 60); if (kind === 'sky') p.pan(2, x - 60); A.deepEqual(p.flow().value, v); near(p.knobs(), D.layout(14, 390).knobs(v), '放下以后不再跟'); if (kind === 'sky') p.pan(3, x);
    p.down(k0()); p.move(-400); A.equal(p.flow().value.hp, 1); p.move(900); A.equal(p.flow().value.hp, 5); p.up('touchcancel'); p.w.T.run(100); A.equal(p.flow().grip[0], -1); near(p.knobs(), D.layout(14, 390).knobs(p.flow().value), '系统收走');
    p.down(k0()); p.move(k0() - 30); p.m.hide(); p.w.T.run(5000); p.up('touchcancel'); p.w.T.run(100); p.m.show(); A.equal(p.flow().grip[0], -1); near(p.knobs(), D.layout(14, 390).knobs(p.flow().value), '切后台');
    p.m.call('onAdd', { currentTarget: { dataset: { k: 'luck' } } }); near(p.knobs(), D.layout(14, 390).knobs(p.flow().value), '加减钮');
    p.down(k0()); p.move(k0() - 12); p.m.set({ data: { back: true } }); const b = p.knobs(); near(b, D.layout(14, 390).knobs(p.flow().value), '返回'); p.move(300); near(p.knobs(), b, '返回以后不动'); p.w.T.run(900); A.equal(p.m.data.on, false);
    p.m.set({ data: {} }); await p.ready(); p.down(k0()); p.move(k0() + 9); A.ok(Math.abs(p.knobs()[0] - p.m.data.knobs[0].x - 9) < 0.02, '再打开还能拖'); p.up(); p.end();
  });
}
test('Skyline：手势生效时普通触摸被收走，拖动不断；手势一直没动静，就用普通触摸的位置', async () => {
  for (const late of [false, true]) {
    const p = await phone('sky', {}).ready(), x = p.x(p.m.data.knobs[0].x), q = answer(14, 390, p.flow().value, 0, 0); p.down(x); if (late) { p.up('touchcancel'); p.pan(1, x + 5); } else { p.pan(1, x + 5); p.up('touchcancel'); }
    for (let i = 1; i < 30; i++) { p.w.T.run(16); p.pan(2, x - i * 2); near(p.knobs(), q.go(x - i * 2 - p.x(0)), '断了'); } A.deepEqual(p.flow().value, q.v); p.pan(3, x); A.equal(p.flow().grip[0], -1); A.equal(p.m.of('act').filter(a => a.type === 'keep').length, 1); p.end();
  }
  const p = await phone('sky', {}).ready(), x = p.x(p.m.data.knobs[0].x); p.down(x); p.pan(1, x + 2); for (let i = 1; i <= 14; i++) p.move(x - i * 3); near([p.knobs()[0]], [answer(14, 390, { hp: 4, sta: 6, luck: 4 }, 0, 0).go(x - 42 - p.x(0))[0]], '卡住了'); p.up(); p.end();
});
test('示范时整条自己晃，不送位置；wxml 接的是渲染层那几个', async () => {
  for (const kind of ['page', 'sky']) { const p = await phone(kind, { geo: createDuel({ W: 390, H: 844, n: 14 }).geo() }).ready(), k = p.knobs().join(); let n = 0, on = 0; for (let i = 0; i < 300; i++) { p.w.T.run(16); if (p.knobs().join() !== k) n++; if (p.m.data.sway) on++; } A.equal(n, 0); A.ok(on > 30 && on < 80, '晃了 ' + on); p.end(); }
  const x = fs.readFileSync(path.join(DIR, 'index.wxml'), 'utf8'); A.match(x, /<pan-gesture-handler worklet:ongesture="onPan">\s*<view class="rp__bar /); A.match(x, /grip="\{\{grip\}\}" change:grip="\{\{drag\.grip\}\}" catchtouchstart="\{\{drag\.down\}\}" catchtouchmove="\{\{drag\.move\}\}" catchtouchend="\{\{drag\.up\}\}" catchtouchcancel="\{\{drag\.up\}\}"/); for (const k of ['h', 'col', 'reel']) A.ok(x.includes(`rp__${k} rp__${k}{{index}}`), k); A.ok(x.includes('rp__ar{{index * 2}}') && x.includes('rp__ar{{index * 2 + 1}}'));
});
test('没有画布也一样：把手照样每下到位，过了线才送一次', async () => {
  const w = world({ noCanvas: true }), m = w.mount(DIR, { show: true, run: run({ n: 14 }) }); await w.T.go(2400); A.equal(m.data.flat, true); const e = c => ({ touches: [{ clientX: 24 + c }] }), k = m.data.knobs[0].x, n0 = m.c.sets; let over = 0, was = m.c._flow.value.hp;
  m.call('onDown', e(k)); for (let i = 1; i <= 60; i++) { m.call('onMove', e(k - 60 * Math.sin(i / 60 * Math.PI))); await w.T.go(16); const h = m.c._flow.value.hp; if (h !== was) { was = h; over++; } } A.ok(over > 3 && m.c.sets - n0 <= over + 2, `${m.c.sets - n0} 次，过线 ${over} 次`); m.call('onUp'); m.detach(); w.end();
});
