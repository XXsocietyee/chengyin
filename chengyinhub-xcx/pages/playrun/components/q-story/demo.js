'use strict';
// 截图用，不进小程序包。样例主题《最后一件失物》。
const { Model } = require('./engine/model.js');
const { createDraw } = require('./engine/draw.js');
const { stage } = require('../q-kit/stage.js');

const S = (stepId, q, body, ...o) => ({ stepId, q, body, options: o.map((label, i) => ({ id: `${stepId}${i}`, label })), hints: [] });
const DAWN = S('go', '还有十分钟', '搬东西的车就要到了。录音机还放在窗台上，你打算怎么办？', '把门留着，等她自己来拿', '抱上录音机，给她送过河去');
const SIDE = S('s1', '', '前两样是一把椅子，一盏灯。第三样叫墨点盖住了，墨点是脚印的形状。', '在墨点旁边写上名字', '蹲下来，问它想不想留下');
const NEXT = S('s2', '写上名字', '它把纸条看了三遍，然后坐得端端正正。', '把纸条折好，放回登记簿里', '念出声来，让对岸也听见', '什么也不说，把灯留着');
const LONG = S('l', '登记簿翻到最后一页，窗外的雨停了', '她每次来都只看，不说自己丢了什么，走的时候却总要回头看一眼窗台上的录音机。上一任看店的人把这句话写在了页边，字很小，像是怕谁看见。搬东西的车已经拐过街角，车灯照进来，照在那盘带子上。',
  '把录音机抱到门口，按下播放，让整条街都听见她十一年前说过的那句话', '在登记簿上补一行字：带子还在，等你回来拿，不急', '关上灯，坐在黑里等，等到听见脚步声再开口', '什么也不做');

function scene(steps, act, at, x) {
  return {
    at,
    mount(env) {
      const { W, H } = env;
      const top = Math.round(108 * Math.min(1, H / 844)) + (H > 700 ? 14 : 4);
      const bottom = H - 38;
      const y0 = top - 26;
      const y1 = Math.min(H, bottom + 26);
      const cv = env.canvas(W, y1 - y0, 0, y0);
      const st = stage(cv, { w: W, h: y1 - y0, dpr: 2, type: 'webgl', attrs: { preserveDrawingBuffer: true } });
      const draw = createDraw({ gl: st.gl, make2d: st.make2d, look: env.look, pal: env.pal, W, top: y0, H: y1, k: st.dpr });
      const pen = st.make2d(1, 1).ctx;
      const now = () => env.clock.now() / 1000;
      const later = (ms, f) => env.clock.wait(ms).then(f);
      let n = 0;
      let failed = false;
      const log = [];
      const m = Model({
        W, H, top, bottom, look: env.look, reduced: env.reduced, data: steps[0], now, measure: (t, z, wt) => { pen.font = `${wt} ${z}px ${draw.C.face}`; return pen.measureText(t).width; },
        on(name, v) {
          log.push([name, v]);
          if (name !== 'answer' || act === 'wait') return;
          if (act === 'off' && !failed) { failed = true; later(600, () => m.back()); return; }
          later(120, () => { n += 1; if (steps[n]) m.next(steps[n]); else m.end('你没有锁门。门槛上趴着一个影子，替你听着脚步声。'); });
        },
      });
      let last = now();
      const loop = () => { const t = now(); m.step(Math.min(0.05, t - last), t); last = t; draw.paint(m.z, t); env.clock.raf(loop); };
      loop();
      // 假手：顺着第 i 句写到 to（0～1）。慢 = 写到一半停一会儿
      const hand = (i, to, slow, keep) => {
        const r = m.z.m.o[i];
        const path = [];
        r.lines.forEach((l) => { for (let d = 0; d <= l.w + 6; d += 4) if (l.a0 + d <= r.L * to + 6) path.push([l.x + d, l.y + r.lh / 2]); });
        if (to === 1) for (let j = 0; j < 30; j += 1) path.push(path[path.length - 1]);
        const pts = [];
        path.forEach((p, k) => { pts.push(p); if (slow && k === Math.floor(path.length * 0.55)) for (let j = 0; j < 60; j += 1) pts.push(p); });
        m.down(pts[0]);
        const go = (k) => { if (k < pts.length && m.z.dn) { m.move(pts[k]); env.clock.raf(() => go(k + 1)); } else if (!keep) m.up(); };
        go(1);
      };
      if (act === 'half') later(1600, () => hand(0, 0.62, false, true));
      if (act === 'slow') later(1600, () => hand(0, 0.9, true, true));
      if (act === 'release') later(1600, () => hand(0, 0.6));
      if (act === 'write' || act === 'wait' || act === 'off') { later(1600, () => hand(x && x.i ? x.i : 0, 1, true)); if (steps[1]) later(7600, () => hand(1, 1, true)); }
      if (act === 'again') later(1600, () => hand(0, 1, true));
      if (act === 'tap') later(1600, () => m.tap(1));
      if (act === 'hint') later(1600, () => m.hint('两句都可以写'));
      env.root.model = m;
      env.root.log = log;
      return { free() { draw.free(); st.free(); } };
    },
  };
}

// 字太多，换成能滑的普通文字：真组件，看滑动区从哪开始、上一步那句在不在、来了提示选项够不够得着
const T320 = require('../../../../tests/playrun/fit-320/cases.js').STORY;
const kitData = (k, hints) => ({ q: k.title, body: k.body, stepId: k.stepId, hints: hints || [], options: k.options.map((x) => ({ id: x.id, label: x.t })) });
const plain = {
  component: true,
  props: ({ W, H }) => ({ show: true, area: { w: W, h: H, top: H > 700 ? 108 : 68, bottom: H - (H > 700 ? 38 : 16), dpr: 2 }, data: kitData(T320.b), phase: 'play', receipt: { seq: 0, fail: 0, all: false } }),
  steps: [{ wait: 900 }, { shot: '长' }, { props: { data: kitData(T320.b, ['她来问过一次，那天带子还没有送到。']) } }, { wait: 300 }, { shot: '提示' }, { tap: '.qst__o' }, { tap: '.qst__o' }, { wait: 200 }, { expect: 'answer' },
    { props: { data: Object.assign(kitData(T320.b), { stepId: 'b2', q: '门开了' }), receipt: { seq: 1, fail: 0, all: false } } }, { wait: 300 }, { shot: '下一段' }],
};

module.exports = {
  scenes: {
    plain,
    open: scene([DAWN], '', [250, 700, 1500]),
    demo: scene([DAWN], '', [2500]),
    half: scene([DAWN], 'half', [2500]),
    slow: scene([DAWN], 'slow', [3500]),
    release: scene([DAWN], 'release', [3800]),
    wait: scene([DAWN], 'wait', [5200]),
    end: scene([DAWN], 'write', [3600, 4100, 5600]),
    steps: scene([SIDE, NEXT], 'write', [4400, 5200, 6500, 11500]),
    off: scene([DAWN], 'off', [5600]),
    tap: scene([DAWN], 'tap', [2600]),
    hint: scene([DAWN], 'hint', [2400]),
    long: scene([LONG], '', [2200]),
    longhalf: scene([LONG], 'slow', [5200]),
    longend: scene([LONG], 'write', [9000]),
  },
};
