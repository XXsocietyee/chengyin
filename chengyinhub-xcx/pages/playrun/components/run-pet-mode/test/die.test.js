/* 骰子、光圈、饼干渣、本章走完、相片、气泡：node test/die.test.js */
const assert = require('assert'), path = require('path'), fs = require('fs'), F = require('../../run-die/test/fake.js'), { shown, flush } = require('../../run-die/test/help.js');
const { createDie, cube } = require('../die.js'), { other } = require('../../../../../subpackagePass/pet-games/dice.js'), { shine } = require('../sprites.js'), { qv, VX, FC } = require('../../run-die/engine/geom.js'), G = require('../games/index.js'), C = require('../cam.js'), { LEG } = require('./extra-demo.js'), { bubble } = require('../../run-ground/talk.js'), { createFx } = require('../../run-ground/fx.js');
const XCX = path.resolve(__dirname, '../../../../..'), LIB = process.env.PET_LIB || path.join(XCX, 'tests/playrun/pet/lib'), DIR = 'pages/playrun/components/run-pet-mode/index';
const list = [], it = (n, f) => list.push([n, f]), pen = (w, h) => ({ width: w, height: h, getContext: () => null });
const die = o => { const cam = C.make(o.W || 390, o.H || 844), canvas = F.canvas(), hits = [], D = createDie(Object.assign({ canvas, W: 390, H: 844, dpr: 2, hor: cam.hor, look: 'paper', pal: 'red', clock: F.clock(), canvas2d: () => null, onHit: h => hits.push(h) }, o)); return { D, cam, canvas, hits }; };
const run = async (D, p, max = 9000) => { let r, t = 0; p.then(v => { r = v; }); await flush(); while (r === undefined && t < max) { D.scene.tick(1000 / 60); t += 1000 / 60; await flush(); } assert.notStrictEqual(r, undefined, '没停'); return t; };

const { toScreen } = require('../../run-pet/space.js');

// 430×932 纸本实绘，脚点 (84,630)，身高 136，眉眼到嘴约 x=64..105、y=518..554，四周再留 2px。
// 按钮和关闭键取 index.wxml / index.wxss 的触区，胶囊下沿 83，底部安全区取 0 和 34。
function targets(state, pet, W, H) {
  const { x, y, tall: h } = toScreen(state.cam, pet.pos);
  return {
    脸: [x - h * .17, y - h * .84, x + h * .17, y - h * .54],
    掷骰: [16, H - 34 - 20 - 50, W - 16, H - 20],
    关闭: [W - 60, 83 + 10 + 103, W - 16, 83 + 10 + 103 + 44],
  };
}

function checkLanding(body, view, boxes, label) {
  const mid = body.mid;
  assert.strictEqual(body.near, 0, '停稳使用场景镜头');
  const points = VX.map(v => view.proj(...qv(body.q, v).map((n, i) => mid[i] + n * body.R * body.size)));
  const xs = points.map(p => p.x), ys = points.map(p => p.y);
  const l = Math.min(...xs), r = Math.max(...xs), t = Math.min(...ys), b = Math.max(...ys);
  assert(l > 0 && r < view.W && t > 0 && b < view.H, label + ' 出屏 ' + [l, t, r, b]);
  // 包围框相碰时，仍可能只碰到空角。沿投影棱的法向量再查分离轴。
  for (const [name, [left, top, right, bottom]] of Object.entries(boxes)) {
    if (r <= left || l >= right || b <= top || t >= bottom) continue;
    const apart = FC.some(({ v }) => v.some((id, i) => {
      const a = points[id], c = points[v[(i + 1) % 3]];
      const dot = (x, y) => x * (c.y - a.y) - y * (c.x - a.x);
      const dice = points.map(p => dot(p.x, p.y));
      const rect = [dot(left, top), dot(left, bottom), dot(right, top), dot(right, bottom)];
      return Math.max(...dice) <= Math.min(...rect) || Math.max(...rect) <= Math.min(...dice);
    }));
    assert(apart, label + ' 盖住' + name);
  }
}

it('二十个数、三种屏：停稳朝人、没出屏，投影避开阿蓬的脸、掷骰和关闭键', async () => {
  const now = Date.now;
  try {
    for (const [W, H] of [[390, 844], [320, 568], [430, 932]]) {
      const g = G.get('d20'), state = g.start({ seed: 3, w: W, h: H, leg: { play: 'd20', ...LEG.d20 } });
      const { die: v, pet } = g.view(state), boxes = targets(state, pet, W, H);
      assert.strictEqual(v.r, 2.35);
      for (const seed of [76, 5, 1, 42]) {
        // 与复拍同序。5 模拟计算吃紧，每次读计算时钟走 10ms，动画仍按 60Hz。
        let k = seed, time = 0;
        Date.now = () => time += seed === 5 ? 10 : 0;
        const random = () => ((k = (Math.imul(1664525, k) + 1013904223) >>> 0) / 4294967296);
        const { D, hits, canvas } = die({ W, H, random });
        assert(D.put(v));
        for (let n = 1; n <= 20; n++) {
          const label = 'd20 ' + W + ' 种子 ' + seed + ' 掷 ' + n;
          const ms = await run(D, D.roll(n)), s = D.look(), view = D.scene.view;
          assert.strictEqual(shown(s.body, view).num, n, label);
          assert(Math.hypot(s.x - v.x, s.d - v.d) < 8, label + ' 滚太远');
          assert(ms < 4600, label + ' 滚太久 ' + ms);
          checkLanding(s.body, view, boxes, label);
          if (seed === 76 && n === 1) {
            const p = view.proj(...s.body.mid);
            for (const name of Object.keys(boxes)) {
              const over = [p.x - 1, p.y - 1, p.x + 1, p.y + 1];
              assert.throws(() => checkLanding(s.body, view, { [name]: over }, label), new RegExp('盖住' + name));
            }
          }
        }
        assert(hits.length > 20, '没有磕地');
        D.free();
        Object.keys(canvas.live).forEach(key => assert.strictEqual(canvas.live[key], 0, key + ' 没收'));
      }
    }
  } finally { Date.now = now; }
});
it('六面骰的机会：三十六种情形逐个算，你每把赢 0.4775，永远不打平，换成的点在那一边里平均', () => {
  let win = 0; for (let n = 1; n <= 6; n++) for (let m = 1; m <= 6; m++) {
    if (m !== n) { for (const a of [0, .29, .5, .999]) assert.strictEqual(other(n, m, a, a), m, '没撞上也换了'); win += n > m ? 1 : 0; continue; }
    /* 撞上了：把 a、b 切成一万份、每一边的份数，逐份数，等于精确算 */
    const cnt = {}, A = 10000, B = 60; for (let i = 0; i < A; i++) for (let j = 0; j < B; j++) { const k = other(n, m, (i + .5) / A, (j + .5) / B); assert(k !== n && k >= 1 && k <= 6 && Number.isInteger(k), n + ' 换成 ' + k); cnt[k] = (cnt[k] || 0) + 1 / A / B; }
    const low = Object.keys(cnt).filter(k => k < n).reduce((s, k) => s + cnt[k], 0); assert(Math.abs(low - (n === 1 ? 0 : n === 6 ? 1 : .2975)) < 1e-9, n + ' 换小的机会 ' + low);
    for (let k = 1; k <= 6; k++) if (k !== n) { const want = k < n ? low / (n - 1) : (1 - low) / (6 - n); assert(Math.abs((cnt[k] || 0) - want) < 1e-9, n + ' 换成 ' + k + ' 不平均'); } win += low;
  }
  assert(Math.abs(win / 36 - 191 / 400) < .001, '每把 ' + win / 36);
});
it('六面骰真的玩一千局：两边都在 1 到 6，掷出来就不改，从不打平，每把赢的机会对得上', () => {
  const g = G.get('dice'); let win = 0, all = 0; for (let i = 1; i <= 1000; i++) { let s = g.start({ seed: i * 7919, w: 390, h: 844, reduced: true, leg: { play: 'dice', thing: 'crate' } }), a = 0; while (!s.over) { if (s.st === 'you') s = g.input(s, { type: 'btn' }); s = g.step(s, 100); if (s.a && a && s.a !== a) assert.fail('亮出来又改了'); a = s.a; if (s.st === 'show' && !s.seen) { s.seen = 1; assert(s.a !== s.b && s.a >= 1 && s.a <= 6 && s.b >= 1 && s.b <= 6, s.a + ':' + s.b); assert.strictEqual(s.b, s.die.n); all++; if (s.a > s.b) win++; } else if (s.st !== 'show') s.seen = 0; } }
  assert(Math.abs(win / all - .4775) < .03, win / all);
});
it('六面骰停下来朝天的就是那个数，三种屏都在画里；对面相加是 7；光照网页的灯算', () => {
  cube.SIDE.forEach(([n, N]) => assert.strictEqual(cube.SIDE.find(q => q[1].every((v, i) => v === -N[i] || v + N[i] === 0))[0], 7 - n)); let sd = 5; const rnd = () => (sd = sd * 16807 % 2147483647) / 2147483647;
  for (const [W, H] of [[390, 844], [320, 568], [430, 932]]) { const cam = C.make(W, H, C.playOf(4.2)), D = C.distRow(cam, .72), c = cube.spawn(D, 0); for (let k = 0; k < 60; k++) { const n = k % 6 + 1; cube.roll(c, n, rnd); let t = 0, hit = 0, r; do { r = cube.step(c, .016); t += 16; if (r === 'hit') hit++; } while (r !== 'done' && t < 3000); assert(t > 1690 && t < 1730, '停在 ' + t); assert(hit >= 2, '没磕地');
    const up = cube.SIDE.map(([m, N]) => [m, qv(c.q, N)[1]]).sort((a, b) => b[1] - a[1])[0]; assert.strictEqual(up[0], n); assert(up[1] > .99999); assert.strictEqual(c.p[1], 1.5); const x = C.px(cam, -c.p[2], c.p[0], 0).x; assert(x > 30 && x < W - 30, '出屏 ' + x); assert(cube.faces(c).some(f => f.n === n), '朝天那面没画'); } }
  assert.strictEqual(shine('paper', 0, [0, 1, 0], '#fbf4e2'), 'rgb(' + [251, 244, 226].map(v => Math.min(255, Math.round(v * (.95 + .55 * 2 / Math.sqrt(6))))).join() + ')');
});
it('没有 WebGL、着色器编不过、减弱动态：该退的退，该停的马上停', async () => {
  assert.strictEqual(die({ canvas: { getContext: () => null } }).D, null); assert.strictEqual(die({ canvas: { getContext: () => { throw new Error('x'); } } }).D, null);
  const c = F.canvas(), gl = c.getContext(), bad = new Proxy(gl, { get: (o, k) => k === 'getShaderParameter' ? () => false : gl[k] }), D = die({ canvas: Object.assign(c, { getContext: () => bad }) }).D; assert(D); assert.strictEqual(D.put({ n: 20, d: 22, x: 0, r: 2 }), false); assert(!D.up);
  const s = die({ reduced: true }).D; s.put({ n: 20, d: 22, x: 0, r: 2, drop: 1 }); let ok; s.roll(7).then(v => { ok = v; }); await flush(); assert.strictEqual(ok, true); s.glow(true); s.free();
});
it('颜色跟着二十种配色走', () => { const seen = new Set(); for (const look of ['stardust', 'paper', 'survival', 'cyber']) for (const pal of ['default', 'blue', 'red', 'yellow', 'white']) { const D = die({ look, pal }).D; seen.add(D.scene.skin.base + D.scene.skin.ink); D.free(); } assert.strictEqual(seen.size, 20); });
it('气泡：宠物模式最宽 250、不高过 188；玩的时候字小一号；掷骰的不变', () => {
  const o = { x: 195, top: 420, body: 230, W: 390, H: 844 }, t = '或者拨 12356，有人会听你说，还可以坐到有人的地方去。'; const p = bubble(t, { ...o, kind: 'pop' }), q = bubble('痒！', { ...o, kind: 'pop' }), s = bubble('痒！', { ...o, kind: 'small' }), d = bubble(t, o);
  assert(p.w <= 250 && d.w <= 270 && s.size === 15 && q.size === 16, [p.w, d.w, s.size, q.size].join()); assert.strictEqual(p.top + p.h + 10, 420); assert.strictEqual(d.top + d.h + 12, 420); assert.strictEqual(bubble('痒！', { ...o, top: 200, body: 40, kind: 'pop', x: 40 }).top, 188);
});
it('光圈：内外半径差一成多，0.6 秒扩完就没', () => { const fx = createFx(pen); fx.halo({ X: 0, s: 27 }, 4); assert(fx.live); const E = []; const x = new Proxy({}, { get: (o, k) => k === 'ellipse' ? (...a) => E.push(a[2]) : () => {}, set: () => true }), v = { w: 390, h: 844, hor: 299 }; fx.low(x, v, { kind: 'paper', acc: '#ae3826', life: 6 }, 0, { s: 0 }, 1); assert.strictEqual(E.length, 2); assert(Math.abs(E[1] / E[0] - .8) < .01); fx.step(.3, { life: 6 }); fx.low(x, v, { kind: 'paper', acc: '#ae3826', life: 6 }, 0, { s: 0 }, 1); assert(E[2] > E[0] * 2); fx.step(.31, { life: 6 }); assert(!fx.live); });

if (fs.existsSync(path.join(LIB, 'host.js'))) {
  const { createEnv } = require(path.join(LIB, 'host.js')), RUN = { v: 1, enabled: true, deeds: [], gifts: [], pet: 'mian' };
  const open = (d, p, o) => { const e = createEnv(Object.assign({ root: XCX }, o)), i = e.make(DIR, Object.assign({ show: true, look: 'paper', pal: 'default', run: RUN, data: Object.assign({ leg: null, anchor: 1, seed: 5, art: { base: 'x' } }, d) }, p)), x = { e, i, told: [], drawn: [] }, tell = i.self.tell; i.self.tell = function (m, a, ...r) { x.told.push([m, a, e.clock.now]); if (m === 'things') x.drawn = a; return tell.call(this, m, a, ...r); }; x.cls = c => i.find(n => String(n.at.class || '').split(/\s+/).includes(c)); x.of = m => x.told.filter(q => q[0] === m); return x; };
  const clean = x => assert(!x.e.errors.length, x.e.errors.map(q => q.stack || q).join('\n')), leg = (play, o) => Object.assign({ play, stop: 3, m: 0, m0: 300, arrived: true, got: true, carry: 'card' }, LEG[play] || { thing: 'clock', part: 'hand' }, o);
  it('到了：脚下没有彩色的圈，只有踩实的影', async () => {
    for (const look of ['stardust', 'paper', 'survival', 'cyber']) { const x = open({ leg: leg('turn') }, { look }); await x.e.clock.wait(7000); assert(!x.of('halo').length, look); const p = x.drawn.find(q => q.id === 'prop'); assert(p && Array.isArray(p.shadow), look + ' 没有影子'); clean(x); }
  });
  it('敲中：东西脚下扩一圈大的', async () => { const x = open({ leg: leg('strike') }); await x.e.clock.wait(1500); x.i.self.start(); x.told.length = 0; for (let k = 0; k < 400 && !x.of('halo').length; k++) { const d = x.i.self.gs && x.i.self.g.view(x.i.self.gs).dial; if (d && d.hot && x.i.self.gs.wait <= 0) x.i.self.feed('down', { x: 200, y: 300 }); await x.e.clock.tick(33); } assert.strictEqual(x.of('halo')[0][1].big, 4); clean(x); });
  it('吃饼干：嚼三下，每下掉两粒，饼干色', async () => { const x = open({ leg: null }); await x.e.clock.wait(1500); x.told.length = 0; x.i.self.eat(); await x.e.clock.wait(1500); const p = x.of('puff').filter(q => q[1].color); assert.strictEqual(p.length, 3); assert(p.every(q => q[1].n === 2 && q[1].up > 0)); assert.strictEqual(p[1][2] - p[0][2] >= 160, true); clean(x); });
  it('本章走完：欢呼、说一句、出「回到故事」，回去时带上 end；没走完的不出', async () => {
    const x = open({ over: true }), said = []; const g = x.i.self.speak; x.i.self.speak = function (l) { said.push(...l); return g.call(this, l); }; await x.e.clock.wait(600); assert(x.i.self.data.fin); assert.deepStrictEqual(said, ['走完啦，歇会儿？']); assert(x.of('act').some(q => q[1] === 'cheer')); const b = x.cls('rm__btn'); assert.strictEqual(b.length, 1); assert(x.cls('rm__ball').length, '还能接着玩'); x.i.tap(b[0]); const d = x.i.events.filter(q => q.n === 'done'); assert.strictEqual(d.length, 1); assert.strictEqual(d[0].d.end, true); clean(x);
    const y = open({}); await y.e.clock.wait(600); assert(!y.cls('rm__btn').length); const z = open({ leg: leg('strike', { arrived: false, m: 30 }) }); await z.e.clock.wait(600); z.i.props({ data: { leg: null, over: true, anchor: 1 } }); await z.e.clock.wait(300); assert(z.i.self.data.fin); assert.strictEqual(z.cls('rm__btn').length, 1); clean(z);
  });
  it('拍照赢了：三张留着，不盖章；再来一次就收掉', async () => {
    const x = open({ leg: leg('pose') }); await x.e.clock.wait(1500); x.i.self.start(); for (let k = 0; k < 2000 && x.i.self.gs; k++) { if (x.i.self.gs.st === 'yes') x.i.self.tapBtn(); await x.e.clock.tick(33); } await x.e.clock.wait(1500);
    assert(x.i.self.data.end && x.i.self.data.end.win); const n = x.drawn.filter(q => /^s\d/.test(q.id)).length; assert(n >= 3, '相片 ' + n); assert(!x.drawn.some(q => q.id === 'paper'), '盖章了'); x.i.self.again(); await x.e.clock.wait(200); assert(!x.i.self.keep && !x.drawn.some(q => /^s\d/.test(q.id))); clean(x);
  });
  it('比大小：不开第二块画布，骰子和宠物画在一起，磕地扬尘会震', async () => {
    for (const reduced of [false, true]) { const x = open({ leg: leg('dice'), seed: 9 }, { reduced }); let feel = 0; const f = x.i.self.fireFeel; x.i.self.fireFeel = function (n) { if (n === 'bounce') feel++; return f.call(this, n); }; await x.e.clock.wait(1500); x.i.self.start(); await x.e.clock.wait(600); assert(!x.i.self.data.dieOn && !x.i.self.dz); assert(x.drawn.some(q => q.id === 'die' && q.draw && q.shadow)); let k = 0; for (; k < 1500 && x.i.self.gs; k++) { if (x.i.self.data.btn) x.i.self.tapBtn(); await x.e.clock.tick(33); } assert(!x.i.self.gs, '没玩完'); assert(x.e.wmax <= 1, '画布 ' + x.e.wmax); if (!reduced) { assert(feel >= 4, '震 ' + feel); assert(x.of('puff').length >= 4); } await x.e.clock.wait(1500); clean(x); x.i.self.close(); assert.strictEqual(x.e.clock.count(), 0); }
  });
  it('玩二十面骰：最多两块画布，玩完收掉；画布起不来也玩得完，赢了给饼干', async () => {
    for (const id of ['d20']) for (const gl of [0, 1]) for (const reduced of [false, true]) {
      const x = open({ leg: leg(id, id === 'd20' ? { dc: 2 } : {}), seed: 9 }, { reduced }); if (gl) { const cv = x.i.canvas; x.i.canvas = n => { const c = cv(n); if (n.at.id === 'die' && !c.gl) { c.gl = F.canvas(); c.getContext = () => c.gl.getContext(); } return c; }; }
      await x.e.clock.wait(1500); const snack = x.i.self.snack; x.i.self.start(); await x.e.clock.wait(1500); assert.strictEqual(!!(x.i.self.dz && x.i.self.dz.up), !!gl, id + ' 骰子 ' + gl); assert.strictEqual(x.drawn.some(q => q.id === 'die'), !gl, id + ' 顶着的那张 ' + gl);
      const live = gl && x.i.self.dz; let k = 0; for (; k < 1500 && x.i.self.gs; k++) { if (x.i.self.data.btn) x.i.self.tapBtn(); await x.e.clock.tick(33); await flush(); } assert(!x.i.self.gs, id + ' 没玩完'); await x.e.clock.wait(1500); assert(x.e.wmax <= 2, '画布 ' + x.e.wmax); assert(!x.i.self.data.dieOn && !x.i.self.dz); if (live) assert.strictEqual(live.scene.size.owned, 0);
      if (x.i.self.data.end.win) assert.strictEqual(x.i.self.snack, snack + 1); clean(x); x.i.self.close(); assert.strictEqual(x.e.clock.count(), 0, '还有计时器');
    }
  });
  it('掷到一半显卡丢了、页面藏起来、中途退出：都不卡住', async () => {
    const x = open({ leg: leg('d20') }), cv = x.i.canvas; let lost = false; x.i.canvas = n => { const c = cv(n); if (n.at.id === 'die' && !c.gl) { c.gl = F.canvas(); const g = c.gl.getContext(), p = new Proxy(g, { get: (o, k) => k === 'isContextLost' ? () => lost : g[k] }); c.getContext = () => p; } return c; };
    await x.e.clock.wait(1500); x.i.self.start(); await x.e.clock.wait(1500); assert(x.i.self.dz.up); x.i.self.tapBtn(); await x.e.clock.wait(400); lost = true; await x.e.clock.wait(100); assert(!x.i.self.dz); await x.e.clock.wait(4000); assert(x.i.self.data.end, '卡住了'); clean(x); lost = false;
    x.i.self.again(); await x.e.clock.wait(1500); x.i.self.tapBtn(); await x.e.clock.wait(300); x.i.page('hide'); assert.strictEqual(x.e.clock.count(), 0); x.i.page('show'); await x.e.clock.wait(200); x.i.self.quit(); await x.e.clock.wait(100); assert(!x.i.self.dz && !x.i.self.data.dieOn); clean(x);
  });
} else console.log('组件那几项没跑：还没有 ' + LIB);
(async () => { await G.load(); let bad = 0; for (const [n, f] of list) { try { await f(); console.log('过\t' + n); } catch (e) { bad++; console.log('没过\t' + n + '\t' + String(e.stack || e).split('\n').slice(0, 4).join(' | ')); } } process.exit(bad ? 1 : 0); })();
