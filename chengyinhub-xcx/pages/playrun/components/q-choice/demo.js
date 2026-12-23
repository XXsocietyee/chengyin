'use strict';
// 截图用。每个状态一个 scene，判题走 tests/playrun/m5/fake-judge.js。样例主题《最后一件失物》。
const { createModel } = require('./engine/model.js');
const { createDraw, palette, fontOf } = require('./engine/draw.js');
const { stage } = require('../q-kit/stage.js');
const F = require('../../../../tests/playrun/m5/fake-judge.js');
const C = require('../q-shell/contract.js');

const T = ['她早就忘了这件事', '她找不到这间屋子', '她以为带子没送到', '她已经不住那儿了'];
const kitOf = (texts, x) => Object.assign({ type: 'qa', mode: 'pick', title: '她就住在对岸，为什么一直没来拿？', options: texts.map((t, i) => ({ id: `o${i}`, t })) }, x);
const LONG = ['她在河边等了一整夜，天亮的时候把船票撕成了两半，一半留给自己，一半丢进了水里', '她把地址写错了一个字，信在两座城之间来回走了十一年', '守门人说，那天没有人来过', '没有人告诉她（她自己也没有问）', '她来过，门关着', '不知道'];

function scene(texts, at, act, x) {
  return {
    at,
    mount(env) {
      const { W } = env;
      const top = 200;
      const bottom = env.H - 36;
      const { face, reply } = palette(env.look, env.pal);
      env.text(kitOf(texts).title, `left:28px;right:28px;top:122px;font:500 20px/1.62 ${face}`);
      const y0 = top - 26;
      const cv = env.canvas(W, env.H - y0, 0, y0);
      const st = stage(cv, { w: W, h: env.H - y0, dpr: Math.min(2, env.dpr), type: 'webgl' });
      const pen = st.make2d(1, 1).ctx;
      const font = fontOf(face);
      const measure = (t, z, big) => { pen.font = font(z, big); return pen.measureText(t).width; };
      let kit = kitOf(texts, x);
      const data = C.question(kit, 'paper');
      const draw = createDraw({ gl: st.gl, make2d: st.make2d, look: env.look, pal: env.pal, W, top: y0, H: env.H, k: st.dpr });
      const m = createModel({
        options: data.options, judge: data.judge, mat: env.look, W, top, bottom, measure, reduced: env.reduced,
        answer(i) {
          if (act === 'wait') return;
          if (act === 'off') { env.clock.wait(900).then(() => m.receive({ kind: 'back' })); return; }
          kit = F.kit(kit, C.submit(data, { index: i }).detail, { id: 'o2' });
          const r = C.receipt(kit, data);
          m.receive(r.all ? { kind: 'win' } : { kind: 'wrong', text: '对岸的灯还亮着。' });
        },
        settle() {},
        feel() {},
        mark(i, text) {
          const q = m.g.rows[i];
          env.text(text, `left:42px;right:42px;top:${q.y0}px;height:${q.H}px;display:flex;align-items:center;font:500 14.5px/1.55 ${face};color:${reply}`);
        },
      });
      draw.ink(m.g);
      let last = env.clock.now();
      const loop = () => { const t = env.clock.now(); m.step(Math.min(0.05, (t - last) / 1000), t / 1000); last = t; draw.paint(m.g, m.height); env.clock.raf(loop); };
      loop();
      const later = (ms, f) => env.clock.wait(ms).then(f);
      // 假手：从上面往下推 d 像素
      const push = (ms, from, d, keep) => later(ms, () => { const y = m.g.rows[from].y + 14; m.down('h', 200, y); for (let i = 1; i <= 12; i += 1) m.move('h', 200, y + d * i / 12); if (!keep) m.up('h'); });
      if (act === 'half') push(1800, 0, 118, true);
      if (act === 'demo') later(1800, () => m.demo());
      if (act === 'right' || act === 'wait' || act === 'off' || act === 'long') later(1800, () => m.choose(act === 'long' ? 1 : 2));
      if (act === 'wrong') later(1800, () => m.choose(0));
      if (act === 'again') { later(1800, () => m.choose(0)); later(5600, () => m.choose(2)); }
      if (act === 'restore') m.restore({ right: 'o2' });
      return { free() { draw.free(); st.free(); } };
    },
  };
}

module.exports = {
  scenes: {
    open: scene(T, [300, 700, 1700], 'open'),
    demo: scene(T, [2075], 'demo'),
    half: scene(T, [2600], 'half'),
    wait: scene(T, [4600], 'wait'),
    wrong: scene(T, [2900, 3300, 5200], 'wrong'),
    again: scene(T, [9500], 'again'),
    right: scene(T, [3300, 5400], 'right'),
    off: scene(T, [6000], 'off'),
    long: scene(LONG, [1700], 'open'),
    longwrong: scene(LONG, [5400], 'long'),
    short: scene(['守门人', '送信的孩子', '住在楼上的画家'], [1700], 'open'),
    restore: scene(T, [600], 'restore'),
  },
};
