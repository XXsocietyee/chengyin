const test = require('node:test'), A = require('node:assert'), path = require('path');
const { fakeClock } = require('../../run-open/test/kit/clock.js'), { world, NONE } = require('../../run-open/test/kit/mount.js');
const { createPoints } = require('../engine/flow.js'), D = require('../engine/deal.js'), { run, STATES } = require('../demo.js'), { createDuel } = require('../../run-open/test/kit/duel.js');
const CAPS = { hp: 5, sta: 10, luck: 5 };
let seed = 20261223; const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };

function rig(r, over) {
  const clock = fakeClock(), o = Object.assign({ W: 390, H: 844, reduced: false }, over), acts = [], cues = [], feels = [], dones = [], duel = createDuel({ W: o.W, H: o.H, n: r.start.n }); let bad = 0, paints = 0;
  const f = createPoints({ clock, io: { ui: q => { if (/NaN|undefined|Infinity/.test(JSON.stringify(q))) bad++; }, cue: (w, a, g) => cues.push([w, a, g]), feel: x => feels.push(x), act: (t, p) => { if (t !== 'keep') acts.push([t, p]); }, done: d => dones.push([clock.now(), d]), paint: () => { paints++; } } });
  f.update(Object.assign({ show: true, run: r, data: {}, geo: duel.geo() }, o));
  return { f, clock, acts, cues, feels, dones, bad: () => bad, paints: () => paints };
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
test('全落定、数字停住 0.3 秒以后才有「出发」；落的时候点一下只是快进', () => {
  const r = rig(run({ n: 14 })); A.equal(r.f.state, 'pour'); A.equal(r.f.ui.ready, false); r.f.go(); A.equal(r.acts.length, 0); while (r.f.state !== 'free') r.clock.run(16); A.ok(r.clock.now() - 1000 < 900, '快进 ' + r.clock.now()); A.equal(r.f.ui.ready, false); r.f.go(); A.equal(r.acts.length, 0); A.equal(r.f.state, 'free'); r.clock.run(288); A.equal(r.f.ui.ready, false); r.clock.run(48); A.equal(r.f.ui.ready, true); A.equal(r.feels.filter(x => x === 'tick').length, 3);
  const q = rig(run({ n: 20 })); while (q.f.state !== 'free') q.clock.run(16); A.ok(q.clock.now() - 1000 <= 1700, q.clock.now()); A.deepEqual(q.f.ui.cols.map(c => c.n), [5, 10, 5]);
});
test('手指拖满全程 × 四种宽度：把手不出界，数对得上', () => {
  for (const W of [320, 360, 390, 430]) for (let N = 6; N <= 20; N++) {
    const r = rig(run({ n: N }), { W }); r.clock.run(2400);
    for (let k = 0; k < 12; k++) { const x0 = rnd() * r.f.ui.w; r.f.down(x0); for (let i = 0; i < 6; i++) r.f.move(rnd() * (W + 80) - 40); r.f.up(); const v = r.f.value; ok(v, N); A.deepEqual(r.f.ui.cols.map(c => c.n), [v.hp, v.sta, v.luck]); const [a, b] = r.f.ui.knobs; A.ok(a.x >= 16 && b.x <= r.f.ui.w - 15.9 && b.x - a.x >= 31.9 && !a.dx && !b.dx, JSON.stringify([a, b])); A.equal(r.f.dust.bars.length, N); const h = r.f.ui.cols.map(q => q.x); const q = r.f.ui.cols; A.ok(q[0].l >= -0.1 && q[2].l + q[2].w <= r.f.ui.w + 0.1 && q[1].l - q[0].l - q[0].w >= 13.9 && q[2].l - q[1].l - q[1].w >= 13.9, h.join()); }
    A.equal(r.bad(), 0);
  }
});
test('点数字加一，满了不动；按图形那一条，近的把手过来', () => {
  const r = rig(run({ n: 14 })); r.clock.run(2400); r.f.add('hp'); A.deepEqual(r.f.value, { hp: 5, sta: 5, luck: 4 }); r.f.add('hp'); A.deepEqual(r.f.value, { hp: 5, sta: 5, luck: 4 });
  const k = r.f.ui.knobs[1].x; r.f.down(k - 40); r.f.up(); A.equal(r.f.value.luck, 5); A.equal(r.f.value.hp + r.f.value.sta, 9);
});
test('骰子碎掉、它那颗收走，各叫一次；宠物一步步走到中间；位置没有 NaN', () => {
  for (const reduced of [false, true]) {
    const r = rig(run({ n: 14 }), { reduced }); r.clock.run(2400); const of = (w, a) => r.cues.filter(c => c[0] === w && c[1] === a);
    A.equal(of('die', 'smash').length, 1); A.equal(of('rival', 'vanish').length, 1); A.equal(of('die', 'turn').length, 0); const p = of('pet', 'place').map(c => c[2][0]), end = p[p.length - 1]; A.equal(end.x, 0);
    A.ok(p.slice(1).every((q, i) => Math.hypot(q.d - p[i].d, q.x - p[i].x) < 1), '跳了'); A.ok(r.f.dust.grains.length === 0 && r.f.dust.heads.concat(r.f.dust.bars).every(g => Number.isFinite(g.x)));
  }
});
test('条的每一格都是该是的那样，站在自己的位置；拨过去照样对', () => {
  for (const W of [320, 390, 430]) for (const N of [6, 14, 20]) {
    const r = rig(run({ n: N }), { W }); r.clock.run(2400); const near = () => { const v = r.f.value, L = D.layout(N, W), bx = (W - L.w) / 2; return r.f.dust.bars.every((g, i) => g.k === (i < v.hp ? 'hp' : i < v.hp + v.sta ? 'sta' : 'luck') && Math.abs(g.x - bx - L.mid(i, v)) < 0.01); };
    A.ok(near(), `${W} ${N}`); r.f.down(r.f.ui.knobs[0].x); r.f.move(r.f.ui.knobs[0].x - 60); r.f.up(); r.clock.run(1500); A.ok(near(), `拨过 ${W} ${N}`);
  }
});
test('把手自己滑一下示范，隔四秒再来一次；数不变；碰了就停', () => {
  const r = rig(run({ n: 14 })); while (r.f.state !== 'free') r.clock.run(16); const v = r.f.value, K = () => r.f.ui.knobs.map(q => q.x).join() + r.f.ui.sway, k = K(); let runs = 0, on = false;
  for (let i = 0; i < 1100; i++) { r.clock.run(16); const m = K() !== k; if (m && !on) runs++; on = m; } A.ok(runs >= 2, String(runs)); A.deepEqual(r.f.value, v);
  A.equal(K(), k.replace('true', 'false')); r.f.down(r.f.ui.knobs[0].x); r.f.up(); r.clock.run(9000); A.equal(r.f.ui.sway, false, '碰过就不再示范'); const q = rig(run({ n: 20 })); let hot = 0; for (let i = 0; i < 300; i++) { q.clock.run(16); if (q.f.ui.hot) hot++; } A.ok(hot > 10);
});
test('连点十次只交一次；回执到了收场；同一份再来不重演', () => {
  const r = rig(run({ n: 14 })); r.clock.run(2400); r.f.add('hp'); for (let i = 0; i < 10; i++) r.f.go(); A.deepEqual(r.acts, [['points', { hp: 5, sta: 5, luck: 4 }]]);
  r.f.add('luck'); r.f.down(100); r.f.move(200); r.f.up(); A.deepEqual(r.f.value, { hp: 5, sta: 5, luck: 4 });
  const back = run({ n: 14, phase: 'PLAY', ver: 2, stat: { hp: 5, sta: 5, luck: 4 } }); r.clock.run(300); r.f.update({ run: back }); r.f.update({ run: { ...back } }); r.clock.run(1000); r.f.update({ run: { ...back } }); r.clock.run(9000);
  A.equal(r.dones.length, 1); A.deepEqual(r.dones[0][1], { hp: 5, sta: 5, luck: 4 }); A.equal(r.acts.length, 1); A.equal(r.clock.size(), 0);
});
test('断网：八秒没回来，分好的数不丢，让页面重读，再点交同一份；报错马上放开', () => {
  const r = rig(run({ n: 14 })); r.clock.run(2400); r.f.add('hp'); r.f.go(); r.clock.run(7900); A.equal(r.f.state, 'sent'); r.clock.run(200); A.equal(r.f.state, 'free'); A.deepEqual(r.acts[1], ['refresh', {}]);
  r.f.update({ run: run({ n: 14 }) }); A.deepEqual(r.f.value, { hp: 5, sta: 5, luck: 4 }); r.f.go(); A.deepEqual(r.acts[2], r.acts[0]); r.f.fail(); A.equal(r.f.state, 'free'); r.f.go(); A.deepEqual(r.acts[3], r.acts[0]);
  // 其实第一次就交上了：重读回来直接收场
  const q = rig(run({ n: 14 })); q.clock.run(2400); q.f.go(); q.clock.run(8200); q.f.update({ run: STATES['交上去了'].run }); q.clock.run(500); A.equal(q.dones.length, 1); A.equal(q.acts.filter(a => a[0] === 'points').length, 1);
});
test('另一台手机先交了：显示服务器那一份；迟到的旧状态丢掉', () => {
  const r = rig(run({ n: 14, ver: 3 })); r.clock.run(2400); r.f.update({ run: run({ n: 14, ver: 2, phase: 'PLAY', stat: { hp: 1, sta: 10, luck: 3 } }) }); A.equal(r.f.state, 'free');
  r.f.update({ run: run({ n: 14, ver: 4, phase: 'PLAY', stat: { hp: 1, sta: 10, luck: 3 } }) }); r.clock.run(500); A.deepEqual(r.dones[0][1], { hp: 1, sta: 10, luck: 3 });
});
test('减弱动态：直接摆好，震动一样多，把手不晃', () => {
  const a = rig(run({ n: 14 })), b = rig(run({ n: 14 }), { reduced: true }); a.clock.run(2400); b.clock.run(32); A.equal(b.f.state, 'free'); A.equal(b.f.ui.ready, true); A.deepEqual(b.f.ui.cols, a.f.ui.cols); A.ok(b.paints() > 0); A.equal(b.f.dust.grains.length, 0); const K = JSON.stringify(b.f.ui.knobs); b.clock.run(6000); A.equal(JSON.stringify(b.f.ui.knobs), K);
  b.f.go(); b.f.update({ run: STATES['交上去了'].run }); b.clock.run(130); A.equal(b.dones.length, 1);
});
test('藏起来、拆掉：不留定时器', () => {
  for (const t of [0, 300, 900, 3000]) for (const how of ['hide', 'free']) { const r = rig(run({ n: 14 })); r.clock.run(t); how === 'hide' ? r.f.update({ show: false }) : r.f.free(); r.clock.run(9000); A.equal(r.clock.size(), 0); A.equal(r.dones.length, 0); }
});
test('真组件：手指事件进，act 出', () => {
  const w = world(), m = w.mount(path.join(__dirname, '..'), { show: true, run: run({ n: 14 }), look: 'cyber' }); w.T.run(2400);
  const x = m.data.knobs[0].x, e = c => ({ touches: [{ clientX: (390 - m.data.w) / 2 + c }] }); m.call('onDown', e(x)); m.call('onMove', e(lay(m, 2))); m.call('onUp'); A.deepEqual(m.data.cols.map(c => c.n), [2, 8, 4]);
  m.call('onAdd', { currentTarget: { dataset: { k: 'hp' } } }); m.call('onGo'); A.deepEqual(m.of('act').filter(q => q.type === 'keep').map(q => q.payload.state.hp), [2, 3], '松一次手报一次'); A.deepEqual(m.of('act').filter(q => q.type !== 'keep'), [{ type: 'points', payload: { hp: 3, sta: 7, luck: 4 } }]); m.detach(); w.T.run(9000); A.deepEqual(w.left(), NONE); w.end();
});
const lay = (m, i) => D.layout(14, 390).knobs({ hp: i, sta: 1, luck: 1 })[0];
test('真组件：切后台再回来、收起、拆掉，什么都不剩，分好的不丢', () => {
  const w = world(), dir = path.join(__dirname, '..');
  for (const t of [0, 100, 400, 1500, 7000]) { const m = w.mount(dir, { show: true, run: run({ n: 14 }) }); w.T.run(t); m.hide(); A.deepEqual(w.left(), NONE); w.T.run(60000); m.show(); w.T.run(2400); A.equal(m.data.ready, true); m.call('onAdd', { currentTarget: { dataset: { k: 'hp' } } }); m.hide(); w.T.run(60000); m.show(); A.equal(m.data.cols[0].n, 5); m.set({ show: false }); w.T.run(50); A.deepEqual(w.left(), NONE); m.detach(); w.T.run(9000); A.equal(m.c.late, undefined); }
  w.end();
});
test('收下纸条 → 纸收完 → 才分点 → 全落定 → 按钮：一样接一样，不叠', () => {
  for (const [W, H] of [[320, 568], [390, 844]]) for (const swap of ['换组件', '两个都留着', '晚 100 毫秒才换']) {
    const w = world({ W, H }), R = run({ n: 14 }), O = w.mount(path.join(__dirname, '../../run-open'), { show: true, run: R, data: { step: 'after' } }), seen = []; let Q = null;
    O.c.on = n => { if (n !== 'done') return; const go = () => { if (swap === '换组件') O.detach(); Q = w.mount(path.join(__dirname, '..'), { show: true, run: R }); if (swap !== '换组件') O.set({ show: false }); }; if (/晚/.test(swap)) setTimeout(go, 100); else go(); };
    w.T.run(1600); O.call('onKeep');
    for (let i = 0; i < 180; i++) {
      const paper = !O.c.gone && !!(O.data.mode && O.data.paper), btn = !O.c.gone && !!O.data.btn, pts = !!(Q && Q.data.on), s = paper ? '纸' : !pts ? '空' : Q.data.ready ? '按钮' : Q.data.knobOn ? '停住' : '落';
      A.ok(!btn && !(paper && pts), swap + ' 叠在一起 ' + i); if (seen[seen.length - 1] !== s) seen.push(s); w.T.run(16);
    }
    A.deepEqual(seen.filter(s => s !== '空'), ['纸', '落', '停住', '按钮'], swap); if (!O.c.gone) O.detach(); Q.detach(); w.end();   // 画布的回话在测试收场以后才到，拆掉它才不会再画
  }
});
test('宽 320～430：图形、数字不出界；画布一边不超过 1365', () => {
  for (const [W, H] of [[320, 568], [360, 640], [360, 740], [390, 844], [430, 932]]) for (const n of [6, 14, 20]) {
    const f = rig(run({ n }), { W, H }).f; A.ok(f.ui.w <= W - 48); A.ok(f.ui.top + f.ui.tall === H && f.ui.tall * 2 <= 1365); A.ok(H - 34 - 64 - 22 - 76 > f.ui.top);
  }
});
test('光点从炸开到散掉都在画布里，上下各剩 20', () => {
  const { createDust } = require('../engine/dust.js');
  for (const [W, H, y0, y1] of [[407, 888, 441, 630], [390, 844, 417, 594], [430, 932, 456, 657], [375, 667, 339, 460], [320, 568, 296, 382]]) for (let i = 0; i < 20; i++) {
    let z = i + 7, lo = 1e9, hi = 0; const rand = () => (z = z * 48271 % 2147483647) / 2147483647, r = W * 0.17, u = rig(run({ n: 14 }), { W, H }).f.ui, d = createDust({ N: 6 + i % 15, v: { hp: 2, sta: 2, luck: 2 }, lay: D.layout(6 + i % 15, W), W, top: H - 196, look: 'stardust', light: i % 3 === 0, still: false, die: { x: W / 2, y: i % 2 ? y0 + r : y1 - r, r }, rand, pop() {}, count() {}, all() {} });
    d.smash(); for (let t = 0; t < 200; t++) { if (t === 180) d.leave(); d.step(0.016); for (const g of d.grains) { lo = Math.min(lo, g.y - g.s * 2); hi = Math.max(hi, g.y + g.s * 2); } }
    A.ok(lo >= u.top + 20 && hi <= u.top + u.tall - 20, `${W}×${H} 光点 ${lo.toFixed(0)}～${hi.toFixed(0)}，画布 ${u.top}～${u.top + u.tall}`);
  }
});
test('递完纸条没走完：从走到的地方直接去中间，不跳；点「出发」以后三个数还在，只有按钮先没', () => {
  for (const at of [0, 700, 1000]) for (const swap of [0, 100]) {
    const w = world(), R = run({ n: 14 }), O = w.mount(path.join(__dirname, '../../run-open'), { show: true, run: R, data: { step: 'after' } }), road = []; let Q = null;
    const keep = (n, d) => { if (n === 'cue' && d.who === 'pet') road.push(d); };
    O.c.on = (n, d) => { keep(n, d); if (n !== 'done') return; const go = () => { O.detach(); Q = w.mount(path.join(__dirname, '..'), { show: true, run: R }); Q.c.on = keep; }; if (swap) setTimeout(go, swap); else go(); };
    for (let i = 0; i < 200 && !O.data.btn; i++) w.T.run(16);
    w.T.run(at); O.call('onKeep'); w.T.run(2400);
    const p = road.filter(q => q.do === 'place').map(q => q.args[0]), home = require('../../run-open/engine/view.js').createView({ W: 390, H: 844 }).home, end = p[p.length - 1];
    A.ok(Math.hypot(end.d - home.d + 0.4, end.x) < 1e-6, `${at} ${swap} 没走到`); A.ok(p.slice(1).every((q, i) => Math.hypot(q.d - p[i].d, q.x - p[i].x) < 2.4), `${at} ${swap} 跳了`); 
    Q.call('onGo'); Q.set({ run: run({ n: 14, phase: 'PLAY', ver: 2, stat: { hp: 4, sta: 6, luck: 4 } }) }); w.T.run(100); A.equal(Q.data.gone, true); A.equal(Q.data.on, true); A.equal(Q.data.cols[0].n, 4); w.T.run(300); A.equal(Q.of('done').length, 1); Q.detach(); w.end();
  }
});
test('没过：折纸塞完那一下坐扁、扬尘，尘从脚边往外飘，六百毫秒散干净；没人接手 run-open 自己也演', () => {
  for (const swap of [true, false]) {
    const w = world(), R = run({ n: 8, ok: false }), O = w.mount(path.join(__dirname, '../../run-open'), { show: true, run: R, data: { step: 'after' } }); let Q = null, most = 0, sat = 0, wide = 0;
    O.c.on = (n, d) => { if (n === 'cue' && d.do === 'squash' && d.args[0] === -8) sat++; if (n === 'done' && swap) { O.detach(); Q = w.mount(path.join(__dirname, '..'), { show: true, run: R }); Q.c.on = O.c.on; } };
    for (let i = 0; i < 130; i++) { w.T.run(16); const d = (Q || O).data.dust; if (d.length) { most = Math.max(most, d.length); const x = d.map(q => +q.css.match(/translate\(([\d.-]+)px/)[1]); wide = Math.max(wide, Math.max(...x) - Math.min(...x)); } }
    A.equal(sat, 1); A.equal(most, 4); A.ok(wide > 160 && wide < 280, String(wide)); A.deepEqual((Q || O).data.dust, []); (Q || O).detach(); w.end();
  }
});
test('退出再进来：骰子那边还没有位置，图形直接摆好，不碎第二次，上次拨的还在；正常掷完照样碎', () => {
  const R = run({ n: 14 }), kept = { at: R.sessionId + ':14', hp: 5, sta: 5, luck: 4 }, r = rig(R, { geo: null, data: { kept } });
  A.equal(r.f.state, 'free'); A.deepEqual(r.f.value, { hp: 5, sta: 5, luck: 4 }); A.equal(r.f.ui.ready, true); A.ok(!r.feels.includes('slam'), '又碎了一次');
  A.deepEqual(r.cues.filter(q => q[0] === 'rival').map(q => q.slice(1)), [['vanish', [0]]]); A.equal(r.cues.filter(q => q[0] === 'cam').pop()[2][0].dz, 1.2); r.clock.run(3000); A.equal(r.f.state, 'free'); r.f.go(); A.deepEqual(r.acts, [['points', { hp: 5, sta: 5, luck: 4 }]]);
  const n = rig(R); A.equal(n.f.state, 'pour'); n.clock.run(3000); A.ok(n.feels.includes('slam')); A.equal(n.f.state, 'free');
});
