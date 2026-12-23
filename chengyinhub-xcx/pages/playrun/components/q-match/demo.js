'use strict';
// 截图用。每个状态一个 scene，判题走 tests/playrun/m5/fake-judge.js。样例主题《最后一件失物》。
const { stage } = require('../q-kit/stage.js');
const { Clock } = require('../q-kit/clock.js');
const { colors } = require('../q-kit/colors.js');
const { open, ROOM } = require('./engine/run.js');
const F = require('../../../../tests/playrun/m5/fake-judge.js');
const C = require('../q-shell/contract.js');

// 和原型的样例同一份：右边先乱好，多一条谁也不配
const PAIRS = [['铜钥匙', '看门的老周'], ['断了弦的琴', '二楼的林老师'], ['半张车票', '没回来的人']];
const LONG = [
  ['一把铜钥匙，齿已经磨平了', '看门的老周，他说这门早就不用锁了'], ['断了弦的琴，琴箱里塞着一封没寄出去的信', '二楼的林老师，搬走那天谁也没告诉'],
  ['半张车票，日期被水泡花了', '没回来的人'], ['一只左脚的红雨鞋', '总在桥下等船的小姑娘，她只记得那天下雨'],
  ['停在四点十分的座钟', '修表铺的学徒'], ['写着「别打开」的饼干盒', '自己偷偷打开过的那个人，后来再也不提这件事'],
];
const MIX = { 4: [3, 2, 0, 1], 3: [2, 0, 1], 6: [4, 2, 5, 0, 3, 1], 7: [4, 2, 6, 5, 0, 3, 1] };
const OUT = '送报的小孩';

// opt: { list 几对, out 多一条, act 做什么, whole 不逐项判, lag 多久回来, flat }
function scene(at, opt, proto) {
  const x = Object.assign({ list: PAIRS, out: true, lag: 60 }, opt);
  return {
    at,
    proto: Object.assign({ kind: 'match' }, proto),
    async mount(env) {
      const { W, clock } = env;
      const N = x.list.length;
      const c = colors(env.look, env.pal);
      const top = x.top || 208;
      env.text('这几样东西，原来各是谁的？', `left:28px;right:28px;top:122px;font:500 20px/1.62 ${c.face};color:${c.ink}`);
      env.root.ownerDocument.defaultView.HTMLCanvasElement.prototype.toTempFilePath = function (o) { o.success({ tempFilePath: this.toDataURL() }); };
      const all = x.list.map((p, i) => ({ id: `r${i}`, label: p[1] })).concat(x.out ? [{ id: 'rx', label: OUT }] : []);
      const right = MIX[all.length].map((i) => all[i]);
      const kit = { type: 'match', left: x.list.map((p, i) => ({ id: `l${i}`, label: p[0] })), right };
      const truth = x.list.map((_, i) => [`l${i}`, `r${i}`]);
      let state = { run: { enabled: true, judges: {} }, stop: 1 };
      const data = C.question(kit, env.look, state);
      data.step = !x.whole;
      const y0 = top - ROOM;
      const spot = (i) => right.findIndex((r) => r.id === `r${i}`);
      let r;
      let st;
      const busy = [];
      let on = false;
      const next = () => {
        if (on || !busy.length) return;
        on = true;
        const p = busy.shift();
        clock.wait(x.lag).then(() => {
          on = false;
          if (x.act === 'off') { r.m.back(); return; }
          if (x.whole) { r.m.receive({ ok: p.every(([k, i]) => right[i].id === `r${k}`), rows: null }); return; }
          const [k, i] = p[p.length - 1];
          state = F.check(state, { pair: [`l${k}`, right[i].id] }, truth);
          r.m.receive({ ok: state.run.judge.result !== 'wrong', rows: [k] });
          next();
        });
      };
      const cv = env.canvas(W, env.H - y0, 0, y0);
      st = stage(cv, { w: W, h: env.H - y0, dpr: Math.min(2, env.dpr), type: x.flat ? '2d' : 'webgl' });
      const clk = Clock({ clock, reduced: env.reduced });
      r = open({
        st, clock: clk, look: env.look, pal: env.pal, reduced: env.reduced, step: data.step, W, H: env.H - 16 - y0, rand: () => 0.4,
        left: data.left.map((q) => q.label), right: data.right.map((q) => q.label),
        answer(p) { if (x.act === 'wait') return; busy.push(p); next(); },
        settle(d) {
          if (x.act !== 'keep' || !d.image) return;
          d.image.then((src) => {
            cv.remove();
            const im = env.root.ownerDocument.createElement('img');
            im.src = src;
            im.style.cssText = `position:absolute;left:${d.at.x}px;top:${y0 + d.at.y}px;width:${d.at.w}px;height:${d.at.h}px;outline:1px dashed`;
            env.root.appendChild(im);
          });
        },
        feel() {}, busy() {}, count() {}, moved() {},
      });
      const { m } = r;
      const { H } = m.g;
      const xs = r.boxes().right[0].x;
      const later = (ms, f) => clock.wait(ms).then(f);
      // 假手：抓住第 i 条，挪到第 k 行，往左推；keep 不松手，part 只推一半
      const push = (t0, i, k, o) => {
        const q = Object.assign({ ms: 500 }, o);
        for (let n = 0; n <= 20; n += 1) {
          later(t0 + (q.ms * n) / 20, () => {
            const s = m.g.S[spot(i)];
            if (!n) { push.a = [xs + 90, (s.slot + 0.5) * H]; m.down(1, push.a); }
            const u = Math.min(1, n / 12);
            const v = Math.max(0, (n - 12) / 8);
            m.move(1, [push.a[0] - v * (q.part ? 9 : 34), push.a[1] + ((k + 0.5) * H - push.a[1]) * u]);
            if (n === 20 && !q.keep) later(200, () => m.up(1));
          });
        }
      };
      const a = x.act;
      if (a === 'near') push(800, 0, 0, { keep: true, part: true });
      if (a === 'lift') push(800, 0, 1, { keep: true, part: true, ms: 760 });
      if (['one', 'wait', 'off'].includes(a) && !x.whole) push(800, 0, 0);
      if (a === 'wrong') push(800, 1, 0);
      if (a === 'hold') push(800, 1, 0, { keep: true });
      if (a === 'queue') { push(800, 0, 0); push(1700, 1, 1); }
      if (a === 'right' || a === 'keep' || x.whole) x.list.forEach((_, i) => push(800 + i * 900, a === 'miss' ? (i + 1) % N : i, i));
      if (a === 'restore') m.restore({ pairs: x.list.map((_, i) => [i, spot(i)]).slice(0, x.some || N) });
      if (a === 'tap') { later(800, () => m.tap(spot(1))); }
      if (a === 'nudge') later(1200, () => m.demo());
      return { free() { r.free(); st.free(); }, m };
    },
  };
}

module.exports = {
  scenes: {
    open: scene([1300]),
    near: scene([1500], { act: 'near' }),
    lift: scene([1120], { act: 'lift' }),
    tap: scene([1300], { act: 'tap' }),
    wait: scene([2600], { act: 'wait' }),
    one: scene([3400], { act: 'one' }),
    wrong: scene([1800, 2100], { act: 'wrong' }),
    hold: scene([2100], { act: 'hold' }),
    off: scene([2600], { act: 'off' }),
    queue: scene([2900], { act: 'queue', lag: 1500 }),
    right: scene([4200, 7000], { act: 'right' }),
    keep: scene([7200], { act: 'keep' }),
    restore: scene([300], { act: 'restore' }),
    some: scene([1300], { act: 'restore', some: 1 }),
    whole: scene([3600], { whole: true, act: 'wait' }),
    wholeno: scene([4000], { whole: true, act: 'miss' }),
    wholeyes: scene([4000], { whole: true, act: 'yes' }),
    nudge: scene([1450], { act: 'nudge' }),
    long: scene([1300], { list: LONG, out: false }),
    seven: scene([1300], { list: LONG }),
    longright: scene([10500], { list: LONG, act: 'right' }),
    flat: scene([1300], { flat: true }),
    flatone: scene([3400], { flat: true, act: 'one' }),
    flatright: scene([7000], { flat: true, act: 'right' }),
  },
};
