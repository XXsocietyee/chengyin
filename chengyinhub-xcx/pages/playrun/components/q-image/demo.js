'use strict';
// 截图用。每个状态一个 scene，判题走 tests/playrun/m5/fake-judge.js。样例主题《最后一件失物》，图是原型里那几张样例的小图。
const { stage } = require('../q-kit/stage.js');
const { Clock } = require('../q-kit/clock.js');
const { colors } = require('../q-kit/colors.js');
const { open, ROOM } = require('./engine/run.js');
const S = require('./engine/shape.js');
const F = require('../../../../tests/playrun/m5/fake-judge.js');
const C = require('../q-shell/contract.js');
const PICS = require('../../../../tests/playrun/m5-4/pics.json');

const NAMES = ['clock', 'radio', 'tape-a', 'postcard'];
const ALT = ['一只座钟', '一台收音机', '一盘录音带', '一张明信片'];
const LONG = '柜台最里头那台旧收音机，旋钮磨得发亮，天线用胶布缠过两道，底下还压着一张票';   // 32 字以上，比编辑器允许的还长

// opt: { n 几张, act 做什么, hold 图多久不到, miss 哪几张取不到, flat 平的画法, q 题面, ok 回复 }
function scene(at, opt, proto) {
  const x = Object.assign({ n: 4 }, opt);
  return {
    at,
    proto: Object.assign({ kind: 'image' }, proto),
    async mount(env) {
      const q = x.q || '有两只圆盘，还在自己转。是哪一件？';
      const top = x.top || 208;
      const bottom = env.H - 16;
      const { W, clock } = env;
      const c = colors(env.look, env.pal);
      env.text(q, `left:28px;right:28px;top:122px;font:500 20px/1.62 ${c.face};color:${c.ink}`);
      const pic = (i) => ((x.miss || []).includes(i) ? 'data:image/png;base64,xx' : PICS[NAMES[i]]);
      let kit = { type: 'qa', mode: 'pick', title: q, options: NAMES.slice(0, x.n).map((k, i) => ({ id: `o${i}`, t: '', img: pic(i), alt: x.long ? LONG : ALT[i] })) };
      const data = C.question(kit, env.look);
      const y0 = top - ROOM;
      const H = bottom - y0;
      // 网页里没有存图的接口，补一个
      env.root.ownerDocument.defaultView.HTMLCanvasElement.prototype.toTempFilePath = function (o) { o.success({ tempFilePath: this.toDataURL() }); };
      let made;
      let st;
      let r;
      const start = (flat) => {
        const cv = env.canvas(W, H, 0, y0);
        st = stage(cv, { w: W, h: H, dpr: Math.min(2, env.dpr), type: flat ? '2d' : 'webgl' });
        if (x.hold) { const real = st.image; st.image = (u) => new Promise((ok, no) => clock.wait(x.hold).then(() => real(u).then(ok, no))); }
        const clk = Clock({ clock, reduced: env.reduced });
        r = open({
          st, clock: clk, look: env.look, pal: env.pal, reduced: env.reduced, options: data.options, W, H, seed: 0,
          say: () => (x.ok ? 100 : 0),
          flat() { r.free(); st.free(); cv.remove(); start(true); },
          answer(i) {
            if (x.act === 'wait') return;
            if (x.act === 'off') { clock.wait(900).then(() => r.m.receive({ kind: 'back' })); return; }
            kit = F.kit(kit, C.submit(data, { index: i }).detail, { id: 'o2' });
            const v = C.receipt(kit, data);
            clock.wait(60).then(() => r.m.receive(v.all ? { kind: 'win', pick: i } : { kind: 'wrong' }));
          },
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
          feel() {}, busy() {}, step() {}, loaded() { made(); },
        });
      };
      const ready = new Promise((ok) => { made = ok; });
      start(!!x.flat);
      const { m } = { get m() { return r.m; } };
      const later = (ms, f) => clock.wait(ms).then(f);
      // 假手：沿着一串点走，ms 走完；keep 不松手
      const draw = (at0, P, ms, keep) => P.forEach((p, i) => later(at0 + (ms * i) / P.length, () => { if (!i) r.m.down(1, p); else r.m.move(1, p); if (i === P.length - 1 && !keep) r.m.up(1); }));
      const loop = (i) => S.ring(r.m.g.R[i], i, 60, r.m.g.m).map((p) => [p[0], p[1]]);
      if (!x.hold) await ready;
      const R = r.m.home();
      const a = x.act;
      if (a === 'demo') r.m.demo();
      if (a === 'look') draw(200, [[R[1].x - R[1].w * 0.4, R[1].y], ...Array.from({ length: 24 }, (_, i) => [R[1].x - R[1].w * (0.4 - i * 0.03), R[1].y + Math.sin(i / 4) * 14])], 700, true);
      if (a === 'half') draw(200, loop(2).slice(0, 38), 800, true);
      if (a === 'short') draw(200, loop(2).slice(0, 34), 800);
      if (a === 'two') { const [p, q2] = [R[0], R[1]]; const big = { x: (p.x + q2.x) / 2, y: (p.y + q2.y) / 2, w: Math.abs(p.x - q2.x) / 2 + Math.max(p.w, q2.w), h: Math.abs(p.y - q2.y) / 2 + Math.max(p.h, q2.h), a: 0 }; draw(200, S.ring(big, 0, 80, 0).map((v) => [v[0], v[1]]), 1000); }
      if (['right', 'wait', 'off', 'keep'].includes(a)) draw(140, loop(2), 1300);
      if (a === 'wrong') draw(140, loop(3 % x.n), 1300);
      if (a === 'again') { draw(140, loop(1), 900); later(3200, () => 0).then(() => draw(0, loop(2), 900)); }
      if (a === 'restore') r.m.restore({ right: 2 });
      return { free() { r.free(); st.free(); }, m };
    },
  };
}

module.exports = {
  scenes: {
    open: scene([600], {}, {}),
    demo: scene([1000, 2600], { act: 'demo' }, { at: { 1000: 1550, 2600: 3100 } }),
    look: scene([900], { act: 'look' }),
    half: scene([1050], { act: 'half' }),
    short: scene([1300], { act: 'short' }),
    two: scene([1700], { act: 'two' }),
    wait: scene([2300], { act: 'wait' }),
    wrong: scene([1900, 2500, 3400], { act: 'wrong' }, { play: false }),
    again: scene([7000], { act: 'again' }),
    right: scene([2100, 4600], { act: 'right' }, { play: true }),
    off: scene([3000], { act: 'off' }),
    keep: scene([5000], { act: 'keep' }),
    restore: scene([100], { act: 'restore' }),
    loading: scene([900], { hold: 60000 }),
    miss: scene([600], { miss: [1], long: true }),
    late: scene([1600], { hold: 900 }),
    pair: scene([600], { n: 2 }),
    three: scene([600], { n: 3 }),
    flat: scene([600], { flat: true }),
    flatlook: scene([900], { flat: true, act: 'look' }),
    flatright: scene([4600], { flat: true, act: 'right' }),
    long: scene([4600], { act: 'right', ok: true, top: 330, q: '架子最里头那几件都没有签。管理员说其中一件每到半夜会自己转起来，转到头，又自己倒回去，还有人在里面说话。你把它们一件一件拿到灯下看，有两只圆盘，还在自己转的，是哪一件？' }),
  },
};
