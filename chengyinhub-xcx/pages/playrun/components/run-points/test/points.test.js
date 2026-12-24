const test = require('node:test'), A = require('node:assert'), path = require('path');
const { fakeClock } = require('../../run-open/test/kit/clock.js'), { world, NONE } = require('../../run-open/test/kit/mount.js');
const { createPoints } = require('../engine/flow.js'), D = require('../engine/deal.js'), { run, STATES } = require('../demo.js'), { createDuel } = require('../../run-open/test/kit/duel.js');
const CAPS = { hp: 5, sta: 10, luck: 5 };
let seed = 20261223; const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };

function rig(r, over) {
  const clock = fakeClock(), o = Object.assign({ W: 390, H: 844, reduced: false }, over), acts = [], cues = [], feels = [], dones = [], duel = createDuel({ W: o.W, H: o.H, n: r.start.n }); let bad = 0;
  const f = createPoints({ clock, io: { ui: q => { if (/NaN|undefined|Infinity/.test(JSON.stringify(q))) bad++; }, cue: (w, a, g) => cues.push([w, a, g]), feel: x => feels.push(x), act: (t, p) => acts.push([t, p]), done: d => dones.push([clock.now(), d]) } });
  f.update(Object.assign({ show: true, run: r, data: {}, geo: duel.geo() }, o));
  return { f, clock, acts, cues, feels, dones, bad: () => bad };
}
const ok = (v, N) => A.ok(D.fits(v, N, CAPS), `${N}: ${JSON.stringify(v)}`);

test('6～20 每个点数，随机拖 200 次、随机点 200 次：和不变，不超上限，没有负数和小数', () => {
  for (let N = 6; N <= 20; N++) {
    let v = D.first(null, N, CAPS); ok(v, N);
    for (let i = 0; i < 200; i++) { v = D.move(v, i % 2, (rnd() * 40 - 10), CAPS); ok(v, N); v = D.add(v, D.KS[Math.floor(rnd() * 3)], CAPS); ok(v, N); }
    ok(D.move(v, 0, NaN, CAPS), N); ok(D.move(v, 1, Infinity, CAPS), N);
  }
});
test('每一种合规的分法都拖得到', () => {
  for (let N = 6; N <= 20; N++) for (let h = 1; h <= 5; h++) for (let l = 0; l <= 5; l++) { const t = { hp: h, sta: N - h - l, luck: l }; if (!D.fits(t, N, CAPS)) continue; let v = D.first(null, N, CAPS); for (let i = 0; i < 4; i++) { v = D.move(v, 0, h, CAPS); v = D.move(v, 1, N - l, CAPS); } A.deepEqual(v, t); }
});
test('默认分法用服务器的；对不上才自己摆', () => {
  A.deepEqual(D.first({ hp: 1, sta: 10, luck: 3 }, 14, CAPS), { hp: 1, sta: 10, luck: 3 }); A.deepEqual(D.first({ hp: 9, sta: 1, luck: 4 }, 14, CAPS), { hp: 4, sta: 6, luck: 4 });
  for (let N = 6; N <= 20; N++) A.deepEqual(D.first(null, N, CAPS), run({ n: N }).suggest, String(N));
});
test('「出发」一出来就是亮的，和网页一样：漏的时候点它，直接到落完的样子，马上交', () => {
  const r = rig(run({ n: 14 })); A.equal(r.f.state, 'pour'); A.equal(r.f.ui.ready, true); r.clock.run(200); r.f.go(); A.equal(r.f.state, 'sent'); A.equal(r.acts.length, 1); A.ok(r.f.ui.cells.every(c => !c.css && !c.air)); A.deepEqual(r.f.ui.cols.map(c => c.n), ['hp', 'sta', 'luck'].map(k => run({ n: 14 }).suggest[k])); A.equal(r.f.ui.knobOn, true); r.f.go(); A.equal(r.acts.length, 1);
  const h = rig(run({ n: 14 })); h.f.hurry(); h.clock.run(600); A.equal(h.f.state, 'free'); A.equal(h.acts.length, 0); A.equal(h.feels.filter(x => x === 'tick').length, 14);
  const q = rig(run({ n: 20 })); while (q.f.state !== 'free') q.clock.run(16); A.ok(q.clock.now() - 1000 <= 1000, q.clock.now()); A.deepEqual(q.f.ui.cols.map(c => c.n), [5, 10, 5]);
});
test('手指拖满全程 × 四种宽度：把手不出界，数对得上', () => {
  for (const W of [320, 360, 390, 430]) for (let N = 6; N <= 20; N++) {
    const r = rig(run({ n: N }), { W }); r.clock.run(1500);
    for (let k = 0; k < 12; k++) { const x0 = rnd() * r.f.ui.w; r.f.down(x0); for (let i = 0; i < 6; i++) r.f.move(rnd() * (W + 80) - 40); r.f.up(); const v = r.f.value; ok(v, N); A.deepEqual(r.f.ui.cols.map(c => c.n), [v.hp, v.sta, v.luck]); A.ok(r.f.ui.knobs[0] >= -1 && r.f.ui.knobs[1] <= r.f.ui.w + 1 && r.f.ui.knobs[1] - r.f.ui.knobs[0] >= 25.9); const c = r.f.ui.cells; A.equal(c.length, N); A.ok(c[0].left >= 0 && c[N - 1].left + c[N - 1].w <= r.f.ui.w); }
    A.equal(r.bad(), 0);
  }
});
test('点某一份加一：点数字、点横杠上那一段都行；满了不动', () => {
  const r = rig(run({ n: 14 })); r.clock.run(1500); r.f.add('hp'); A.deepEqual(r.f.value, { hp: 5, sta: 5, luck: 4 }); r.f.add('hp'); A.deepEqual(r.f.value, { hp: 5, sta: 5, luck: 4 });
  const c = r.f.ui.cells[13]; r.f.down(c.left + c.w / 2); r.f.up(); A.equal(r.f.value.luck, 5);
});
test('幸运变了，骰子跟着变暖、转过来', () => {
  const r = rig(run({ n: 14 })); r.clock.run(1500); r.cues.length = 0; r.f.add('luck'); A.deepEqual(r.cues.map(c => [c[1], c[2][0]]), [['luck', 5], ['turn', 5]]); r.cues.length = 0; r.f.add('hp'); A.ok(!r.cues.length || r.f.value.luck !== 5);
});
test('把手自己滑一下示范，五秒没动再来；数不变；碰了就停', () => {
  const r = rig(run({ n: 14 })); while (r.f.state !== 'free') r.clock.run(16); const v = r.f.value, k = r.f.ui.knobs.join(); let runs = 0, on = false;
  for (let i = 0; i < 1100; i++) { r.clock.run(16); const m = r.f.ui.knobs.join() !== k; if (m && !on) runs++; on = m; } A.ok(runs >= 2, String(runs)); A.deepEqual(r.f.value, v);
  r.f.down(5); A.equal(r.f.ui.knobs.join(), k); r.f.up(true); const q = rig(run({ n: 20 })); let hot = 0; for (let i = 0; i < 300; i++) { q.clock.run(16); if (q.f.ui.hot) hot++; } A.ok(hot > 10);
});
test('连点十次只交一次；回执到了收场；同一份再来不重演', () => {
  const r = rig(run({ n: 14 })); r.clock.run(1500); r.f.add('hp'); for (let i = 0; i < 10; i++) r.f.go(); A.deepEqual(r.acts, [['points', { hp: 5, sta: 5, luck: 4 }]]);
  r.f.add('luck'); r.f.down(100); r.f.move(200); r.f.up(); A.deepEqual(r.f.value, { hp: 5, sta: 5, luck: 4 });
  const back = run({ n: 14, phase: 'PLAY', ver: 2, stat: { hp: 5, sta: 5, luck: 4 } }); r.clock.run(300); r.f.update({ run: back }); r.f.update({ run: { ...back } }); r.clock.run(1000); r.f.update({ run: { ...back } }); r.clock.run(9000);
  A.equal(r.dones.length, 1); A.deepEqual(r.dones[0][1], { hp: 5, sta: 5, luck: 4 }); A.equal(r.acts.length, 1); A.equal(r.clock.size(), 0);
});
test('断网：八秒没回来，分好的数不丢，让页面重读，再点交同一份；报错马上放开', () => {
  const r = rig(run({ n: 14 })); r.clock.run(1500); r.f.add('hp'); r.f.go(); r.clock.run(7900); A.equal(r.f.state, 'sent'); r.clock.run(200); A.equal(r.f.state, 'free'); A.deepEqual(r.acts[1], ['refresh', {}]);
  r.f.update({ run: run({ n: 14 }) }); A.deepEqual(r.f.value, { hp: 5, sta: 5, luck: 4 }); r.f.go(); A.deepEqual(r.acts[2], r.acts[0]); r.f.fail(); A.equal(r.f.state, 'free'); r.f.go(); A.deepEqual(r.acts[3], r.acts[0]);
  // 其实第一次就交上了：重读回来直接收场
  const q = rig(run({ n: 14 })); q.clock.run(1500); q.f.go(); q.clock.run(8200); q.f.update({ run: STATES['交上去了'].run }); q.clock.run(500); A.equal(q.dones.length, 1); A.equal(q.acts.filter(a => a[0] === 'points').length, 1);
});
test('另一台手机先交了：显示服务器那一份；迟到的旧状态丢掉', () => {
  const r = rig(run({ n: 14, ver: 3 })); r.clock.run(1500); r.f.update({ run: run({ n: 14, ver: 2, phase: 'PLAY', stat: { hp: 1, sta: 10, luck: 3 } }) }); A.equal(r.f.state, 'free');
  r.f.update({ run: run({ n: 14, ver: 4, phase: 'PLAY', stat: { hp: 1, sta: 10, luck: 3 } }) }); r.clock.run(500); A.deepEqual(r.dones[0][1], { hp: 1, sta: 10, luck: 3 });
});
test('减弱动态：直接摆好，震动一样多，示范换成不动的箭头', () => {
  const a = rig(run({ n: 14 })), b = rig(run({ n: 14 }), { reduced: true }); a.clock.run(1500); b.clock.run(32); A.equal(b.f.state, 'free'); A.equal(b.f.ui.hint, true); A.deepEqual(b.f.ui.cols, a.f.ui.cols);
  A.equal(b.f.ui.cells.some(c => c.css), false); b.f.go(); b.f.update({ run: STATES['交上去了'].run }); b.clock.run(130); A.equal(b.dones.length, 1);
});
test('藏起来、拆掉：不留定时器', () => {
  for (const t of [0, 300, 900, 3000]) for (const how of ['hide', 'free']) { const r = rig(run({ n: 14 })); r.clock.run(t); how === 'hide' ? r.f.update({ show: false }) : r.f.free(); r.clock.run(9000); A.equal(r.clock.size(), 0); A.equal(r.dones.length, 0); }
});
test('真组件：手指事件进，act 出', () => {
  const w = world(), m = w.mount(path.join(__dirname, '..'), { show: true, run: run({ n: 14 }), look: 'cyber' }); w.T.run(1500);
  const x = m.data.knobs[0].x, e = c => ({ touches: [{ clientX: 24 + c }] }); m.call('onDown', e(x)); m.call('onMove', e(lay(m, 2))); m.call('onUp'); A.deepEqual(m.data.cols.map(c => c.n), [2, 8, 4]);
  m.call('onAdd', { currentTarget: { dataset: { k: 'hp' } } }); m.call('onGo'); A.deepEqual(m.of('act'), [{ type: 'points', payload: { hp: 3, sta: 7, luck: 4 } }]); m.detach(); w.T.run(9000); A.deepEqual(w.left(), NONE); w.end();
});
const lay = (m, i) => { const c = m.data.cells; return c[0].left - 1 + (c[1].left - c[0].left) * i; };
test('真组件：切后台再回来、收起、拆掉，什么都不剩，分好的不丢', () => {
  const w = world(), dir = path.join(__dirname, '..');
  for (const t of [0, 100, 400, 1500, 7000]) { const m = w.mount(dir, { show: true, run: run({ n: 14 }) }); w.T.run(t); m.hide(); A.deepEqual(w.left(), NONE); w.T.run(60000); m.show(); w.T.run(1500); A.equal(m.data.ready, true); m.call('onAdd', { currentTarget: { dataset: { k: 'hp' } } }); m.hide(); w.T.run(60000); m.show(); A.equal(m.data.cols[0].n, 5); m.set({ show: false }); w.T.run(50); A.deepEqual(w.left(), NONE); m.detach(); w.T.run(9000); A.equal(m.c.late, undefined); }
  w.end();
});
test('从收下纸条到格子填满：每一刻屏幕上都有东西，纸不跳', () => {
  for (const [W, H] of [[320, 568], [390, 844]]) for (const swap of ['换组件', '两个都留着', '晚 100 毫秒才换']) {
    const w = world({ W, H }), R = run({ n: 14 }), O = w.mount(path.join(__dirname, '../../run-open'), { show: true, run: R, data: { step: 'after' } }); let Q = null;
    O.c.on = n => { if (n !== 'done') return; const go = () => { if (swap === '换组件') O.detach(); Q = w.mount(path.join(__dirname, '..'), { show: true, run: R }); if (swap !== '换组件') O.set({ show: false }); }; if (/晚/.test(swap)) setTimeout(go, 100); else go(); };
    w.T.run(1600); O.call('onKeep'); let y0 = null, both = 0;
    for (let i = 0; i < 70; i++) {
      const papers = [O.c.gone ? null : O.data.mode && O.data.paper, Q && Q.data.paper].filter(Boolean), foot = !!(Q && Q.data.on) || (!O.c.gone && !!O.data.btn);
      A.ok(foot, swap + ' 底下空了 ' + i); if (papers.length > 1) both++;
      if (papers.length) { const y = +papers[0].css.match(/px,([\d.]+)px/)[1]; if (y0 != null) A.ok(y >= y0 - 0.1 && y - y0 < 45, swap + ' 纸跳了 ' + y0 + '→' + y); y0 = y; }
      w.T.run(16);
    }
    A.equal(both, 0); A.equal(Q.data.ready, true); A.equal(Q.data.paper, null); A.equal(Q.data.cells.length, 14); A.ok(Q.data.cells.every(c => !c.css)); w.end();
  }
});
test('宽 320～430：骰子整颗都在数字上面，横杠、按钮不出界', () => {
  for (const [W, H] of [[320, 568], [360, 640], [360, 740], [390, 844], [430, 932]]) for (const n of [6, 14, 20]) {
    const duel = createDuel({ W, H, n }), f = createPoints({ clock: fakeClock(), io: { ui() {}, cue: (a, b, g) => duel.cue(a, b, g), feel() {}, act() {}, done() {} } }); f.update({ show: true, run: run({ n }), data: {}, geo: duel.geo(), W, H }); duel.settle();
    const g = duel.geo(), top = H - 34 - 64 - 156; A.ok(g.die.y + g.die.r <= top, `${W}x${H} 骰子 ${g.die.y + g.die.r} 数字 ${top}`); A.ok(g.rival.y + g.rival.r <= top); A.ok(f.ui.w <= W - 48);
  }
});
test('递完纸条没走完的路由分点接着走：到老地方、不跳、难过；点「出发」以后三个数还在，只有按钮先没', () => {
  for (const at of [0, 700, 1000]) for (const swap of [0, 100]) {
    const w = world(), R = run({ n: 14 }), O = w.mount(path.join(__dirname, '../../run-open'), { show: true, run: R, data: { step: 'after' } }), road = []; let Q = null;
    const keep = (n, d) => { if (n === 'cue' && d.who === 'pet') road.push(d); };
    O.c.on = (n, d) => { keep(n, d); if (n !== 'done') return; const go = () => { O.detach(); Q = w.mount(path.join(__dirname, '..'), { show: true, run: R }); Q.c.on = keep; }; if (swap) setTimeout(go, swap); else go(); };
    for (let i = 0; i < 200 && !O.data.btn; i++) w.T.run(16);
    w.T.run(at); O.call('onKeep'); w.T.run(2400);
    const p = road.filter(q => q.do === 'place').map(q => q.args[0]), home = require('../../run-open/engine/view.js').createView({ W: 390, H: 844 }).home, end = p[p.length - 1];
    A.ok(Math.hypot(end.d - home.d, end.x - home.x) < 1e-6, `${at} ${swap} 没走到`); A.ok(p.slice(1).every((q, i) => Math.hypot(q.d - p[i].d, q.x - p[i].x) < 2.4), `${at} ${swap} 跳了`); A.equal(road.filter(q => q.do === 'act').pop().args[0], 'sad');
    Q.call('onGo'); Q.set({ run: run({ n: 14, phase: 'PLAY', ver: 2, stat: { hp: 4, sta: 6, luck: 4 } }) }); w.T.run(100); A.equal(Q.data.gone, true); A.equal(Q.data.on, true); A.equal(Q.data.cols[0].n, 4); w.T.run(300); A.equal(Q.of('done').length, 1); w.end();
  }
});
test('没过：折纸塞完那一下坐扁、扬尘，尘从脚边往外飘，六百毫秒散干净；没人接手 run-open 自己也演', () => {
  for (const swap of [true, false]) {
    const w = world(), R = run({ n: 8, ok: false }), O = w.mount(path.join(__dirname, '../../run-open'), { show: true, run: R, data: { step: 'after' } }); let Q = null, most = 0, sat = 0, wide = 0;
    O.c.on = (n, d) => { if (n === 'cue' && d.do === 'squash' && d.args[0] === -8) sat++; if (n === 'done' && swap) { O.detach(); Q = w.mount(path.join(__dirname, '..'), { show: true, run: R }); Q.c.on = O.c.on; } };
    for (let i = 0; i < 130; i++) { w.T.run(16); const d = (Q || O).data.dust; if (d.length) { most = Math.max(most, d.length); const x = d.map(q => +q.css.match(/translate\(([\d.-]+)px/)[1]); wide = Math.max(wide, Math.max(...x) - Math.min(...x)); } }
    A.equal(sat, 1); A.equal(most, 4); A.ok(wide > 160 && wide < 280, String(wide)); A.deepEqual((Q || O).data.dust, []); w.end();
  }
});
