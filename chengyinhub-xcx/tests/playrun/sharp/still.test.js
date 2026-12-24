'use strict';
// 停稳以后清楚、换的时候不跳。开浏览器跑真的外壳和题。
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path');
const { launch, open } = require('./open.js'), { pair, COMPARE } = require('./words.js');
const X = path.resolve(__dirname, '../../..'), S = require(path.join(X, 'utils/canvas-scale.js')), { stage } = require(path.join(X, 'pages/playrun/components/q-kit/stage.js'));
const with1 = async (f) => { const b = await launch(); try { await f(b); } finally { await b.close(); } };

test('画布：在动 2.4 倍，停稳 3 倍；跟不上降到 2，还是同一块地方；不许比给的倍数大', () => {
  S.forget(); global.wx = { getWindowInfo: () => ({ pixelRatio: 3 }), getDeviceInfo: () => ({ memorySize: 8192 }), getStorageSync: () => '', setStorageSync() {} };
  const set = [], cv = { width: 0, height: 0, getContext: () => ({ setTransform: (...a) => set.push(a[0]) }) }, st = stage(cv, { w: 390, h: 600, dpr: 3 });
  assert.deepEqual([st.dpr, st.still, cv.width], [2.4, 3, 936]);
  assert.equal(st.rest(), true); assert.deepEqual([st.dpr, cv.width, cv.height, set.at(-1)], [3, 1170, 1800, 3]); assert.equal(st.rest(), false);
  let t = 0; assert.deepEqual([st.move(t += 0.017), st.move(t += 0.017), st.dpr], [false, false, 3], '刚按下去的两格不换大小'); for (let i = 0; i < 160; i += 1) st.move(t += st.dpr > 2 ? 0.026 : 0.017);
  assert.deepEqual([st.dpr, cv.width, cv.height, set.at(-1), st.w, st.h], [2, 780, 1200, 2, 390, 600]);
  assert.equal(st.idle(t += 0.017), false, '量出来慢的手机，呼吸的时候不升上去'); assert.equal(st.rest(), true); assert.equal(st.dpr, 3);
  const low = stage({ getContext: () => ({ setTransform() {} }) }, { w: 390, h: 600, dpr: 2 }); assert.deepEqual([low.dpr, low.still], [2, 2]); delete global.wx; S.forget();
});

test('倍数从 2 换到 3，着色器收到的单位不变', () => with1(async (b) => {
  // 真的跟画布像素走的只有这几个；别的一个数都不许变。时间走到同一刻，画的格数也一样
  const MAY = { sorting: ['uV'], story: ['one'] };
  for (const [kind, look] of [['choice', 'paper'], ['match', 'survival'], ['sorting', 'survival'], ['spell', 'paper'], ['story', 'cyber'], ['story', 'paper']]) {
    const got = []; for (const dpr of [2, 3]) { const s = await open(b, { kind, look, dpr }); await s.go(900, true); got.push(await s.ask(() => Object.fromEntries(Object.entries(UNI).map(([k, v]) => [k, [...v].sort()])))); assert.deepEqual(s.errs, []); await s.page.close(); }
    const [p, q] = got; assert.ok(Object.keys(p).length > 5, `${kind} 没收到数`);
    Object.keys(p).filter((k) => !(MAY[kind] || []).includes(k)).forEach((k) => assert.deepEqual(q[k], p[k], `${kind} ${look} 的 ${k} 跟着倍数变了`));
  }
}));

test('停稳以后字交给页面：错开不到半个像素，颜色看不出来，画布里不再有同一个字；手一碰就换回去', () => with1(async (b) => {
  for (const [kind, look] of [['choice', 'stardust'], ['choice', 'paper'], ['order', 'survival'], ['match', 'paper'], ['sorting', 'stardust']]) {
    const r = await pair(b, kind, look, {}), at = `${kind} ${look}`; assert.ok(r.rows && r.rows.length > 3, `${at} 没盖上`);
    r.rows.forEach((x) => { assert.ok(Math.abs(x.dx) <= 0.5 && Math.abs(x.dy) <= 0.5, `${at}「${x.t}」错开 ${x.dx},${x.dy}`); x.a.forEach((v, i) => assert.ok(Math.abs(v - x.b[i]) <= 12, `${at}「${x.t}」颜色 ${x.a} → ${x.b}`)); });
    const pg = await b.newPage(), ink = await pg.evaluate(async ([a, c, L, k]) => { const px = async (s) => { const i = new Image(); i.src = 'data:image/png;base64,' + s; await i.decode(); const n = document.createElement('canvas'); n.width = i.width; n.height = i.height; const x = n.getContext('2d'); x.drawImage(i, 0, 0); return x; }, A = await px(a), C = await px(c); return L.map((q) => [A, C].map((x) => { const d = x.getImageData(q.x * k, q.y * k, q.w * k, q.h * k).data, v = []; for (let i = 0; i < d.length; i += 4) v.push(d[i] + d[i + 1] + d[i + 2]); const m = v.slice().sort((e, f) => e - f)[v.length >> 1]; return v.filter((e) => Math.abs(e - m) > 180).length; })); }, [r.before.toString('base64'), r.bare.toString('base64'), r.L, 3]); await pg.close();
    ink.forEach(([was, now], i) => assert.ok(was > 200 && now < was * 0.05, `${at}「${r.L[i].t}」画布里还写着：${was} → ${now}`));
  }
  const s = await open(b, { kind: 'order', look: 'paper' }); await s.rest(); const on = () => s.ask(() => [!!document.querySelector('.qw.is-on'), (() => { const c = document.querySelector('.qs__kid canvas'); return Math.round(c.width / c.clientWidth * 10) / 10; })(), !!document.querySelector('.qw').getAttribute('aria-hidden') || SHOT.live.kid().selectComponent('#words').data.on]);
  assert.deepEqual((await on()).slice(0, 2), [true, 3]); await s.down([150, 420]); await s.go(16); assert.deepEqual((await on()).slice(0, 2), [false, 3]); await s.move([150, 450], 48); assert.deepEqual((await on()).slice(0, 2), [false, 2.4]);
}));

test('降一档以后画面还在原处', () => with1(async (b) => {
  const s = await open(b, { kind: 'match', look: 'paper' }); await s.rest(); const L = await s.ask(() => { const o = document.querySelector('#phone').getBoundingClientRect(); return [...document.querySelectorAll('.qw__line')].map((e) => { const r = e.getBoundingClientRect(); return { t: e.textContent, x: r.left - o.left, y: r.top - o.top, w: r.width, h: r.height }; }); }); assert.ok(L.length > 3);
  const at = (d) => s.ask((k) => { const c = SHOT.live.kid(), { st } = c; c.selectComponent('#words').lift(); const { canvas } = st; canvas.width = Math.floor(st.w * k); canvas.height = Math.floor(st.h * k); c.selectComponent('#words').put = () => {}; st.dpr = k; st.rest = () => false; st.idle = () => false; c.r.kick(); }, d).then(() => s.go(40)).then(() => s.pic());
  const a = await at(2.4), c = await at(2), rows = await s.page.evaluate(COMPARE, [a.toString('base64'), c.toString('base64'), L, 3]); rows.forEach((x) => assert.ok(Math.abs(x.dx) <= 0.5 && Math.abs(x.dy) <= 0.5, `「${x.t}」跳了 ${x.dx},${x.dy}`));
}));
