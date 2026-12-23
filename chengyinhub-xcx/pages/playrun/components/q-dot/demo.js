// 截图和自测用，不进小程序包。判题走 tests/playrun/m5/fake-judge.js，题面是样例主题《最后一件失物》
const { Scene } = require('./engine/scene.js');
const C = require('../q-shell/contract.js');
const { kit: judge } = require('../../../../tests/playrun/m5/fake-judge.js');

const KEY = { id: 'a' };
const kitOf = (x) => Object.assign({ type: 'qa', mode: 'pick', prompt: '哪一样，只有她认得？', attempts: 0, options: [{ id: 'a', t: '带子里的那句话' }, { id: 'b', t: '{pet}的尾巴' }, { id: 'c', t: '窗边的灯' }, { id: 'd', t: '登记簿' }] }, x);
const LONG = {
  prompt: '登记簿最后一页夹着半张船票、一枚纽扣和一张没有寄出的明信片。上一任看店的人在旁边写了一句话：「她每次来都只看，不说自己丢了什么，走的时候却总要回头看一眼窗台上的录音机。」这几样东西里，哪一样能证明她就是来找那盘带子的人，而不是路过躲雨的客人？',
  options: [{ id: 'b', t: '半张船票，日期是十一年前的今天，座位号正好靠着窗，背面还有水印' }, { id: 'c', t: '那枚掉了漆的纽扣（和她大衣上缺的那一颗颜色一样，线头还在上面）' }, { id: 'a', t: '明信片上的字，和录音机底下压着的那张纸条，是同一个人写的，一笔不差' }, { id: 'd', t: '登记簿' }],
};
const FB = '纽扣的颜色对得上，可是线头是新的，说明是前几天才掉的。她十一年前来的那一次，穿的不是这件大衣。再看看还有哪一样东西，能把十一年前的那一天和今天连在一起，而且除了她，别人都说不出它是怎么来的，也不会专门跑回来找。';

// steps：[毫秒, (s) => {…}]。s.drag(id, 停在路上多少) 走的是和真手一样的入口
function play(steps, opt) {
  const o = opt || {};
  return {
    at: o.at,
    proto: o.proto,
    mount(env) {
      const pet = (v) => JSON.parse(JSON.stringify(v).replace(/\{pet\}/g, '阿蓬'));
      const s = { kit: pet(kitOf(o.kit)), log: [] };
      const say = o.say || '这个谁都认得。';
      const k = env.W / 390;
      const canvas = env.canvas(env.W, env.H, 0, 0);
      const box = env.text('', 'inset:0;pointer-events:none');
      const data = () => C.question(s.kit, env.look, { hints: s.hints });
      const rec = (x) => Object.assign(C.receipt(s.kit, data(), { fail: s.fail || 0 }), x);
      s.scene = Scene({
        canvas, look: env.look, pal: env.pal, reduced: env.reduced, clock: env.clock, data: data(), receipt: rec(),
        area: { w: env.W, h: env.H, top: (o.top || 112) * Math.min(k, env.H / 844), bottom: env.H - 34, dpr: env.dpr },
        on(name, x, then) {
          s.log.push([name, x]);
          if (name === 'tone') env.root.style.background = x.bg || env.skin.bg;
          if (name === 'answer') s.sent = C.submit(data(), x);
          if (name === 'words') {
            box.innerHTML = '';
            if (x) x.forEach((w) => { const d = env.text(w.t, `white-space:nowrap;left:${w.x}px;top:${w.y}px;font:${s.scene ? s.scene.S.w : 600} ${w.z}px/${w.lh}px ${s.scene.S.ff};color:${w.col};-webkit-text-stroke:${w.sw}px ${w.col}`); box.appendChild(d); });
            if (then) then();
          }
        },
      });
      const { scene } = s;
      const g = scene.g;
      const px = (a) => [(195 + Math.cos(a) * g.RH) * k, (g.C + Math.sin(a) * g.RH) * k];
      s.back = () => { s.kit = judge(s.kit, s.sent.detail, KEY); scene.receipt(rec({ text: s.kit.passed ? '' : say }), s.kit.passed ? 'right' : 'wrong'); };
      s.lose = () => { s.fail = (s.fail || 0) + 1; scene.receipt(rec(), 'off'); };
      s.hint = (t) => { s.hints = (s.hints || []).concat(t); scene.update(data()); };
      const todo = [];
      s.drag = (id, part) => {
        const q = g.o.find((x) => x.id === id);
        const n = Math.atan2(Math.sin(g.need(q) - g.rot.x), Math.cos(g.need(q) - g.rot.x));
        const a0 = q.a0 + g.rot.x;
        const t0 = env.clock.now();
        const len = 260 + Math.abs(n) * 260;
        scene.down(px(a0));
        todo.push(() => { const u = Math.min(1, (env.clock.now() - t0) / len); const e = u * u * (3 - 2 * u); scene.move(px(a0 + n * e * (part || 1))); if (u >= 1 && !part) scene.up(); return u < 1; });
      };
      const list = steps.slice();
      let live = true;
      const loop = () => {
        if (!live) return;
        while (list.length && env.clock.now() >= list[0][0]) list.shift()[1](s);
        for (let i = todo.length - 1; i >= 0; i -= 1) if (!todo[i]()) todo.splice(i, 1);
        env.clock.raf(loop);
      };
      loop();
      return { free() { live = false; scene.free(); }, s };
    },
  };
}
const drag = (id, part) => (s) => s.drag(id, part);
const back = (s) => s.back();
const lose = (s) => s.lose();

module.exports = {
  scenes: {
    open: play([], { at: [300, 600, 1400], proto: { from: 'enter', at: { 300: 1280, 600: 1580, 1400: 2400 } } }),
    demo: play([[1300, (s) => s.scene.demo()]], { at: [1700, 2000, 2400, 3200] }),
    half: play([[1300, drag('a', 0.6)]], { at: [2300] }),
    bottom: play([[1300, (s) => { s.drag('a', 1.001); }]], { at: [2300] }),
    wait: play([[1300, drag('a')]], { at: [2000, 3300, 4200] }),
    wrong: play([[1300, drag('b')], [3600, back]], { at: [3680, 3900, 4250, 4400, 6000], proto: { play: false } }),
    again: play([[1300, drag('b')], [3600, back], [6200, drag('a')], [8600, back]], { at: [8900, 12000] }),
    right: play([[1300, drag('a')], [3600, back]], { at: [3900, 4150, 4300, 4700, 5700, 6800], proto: { play: true } }),
    lost: play([[1300, drag('a')], [3600, lose]], { at: [4600] }),
    tap: play([[1300, (s) => s.scene.tap(3)]], { at: [2300] }),
    hint: play([[1300, (s) => s.hint('是听的，不是看的。')]], { at: [2600] }),
    two: play([[1300, drag('b')], [3600, back]], { kit: { options: [{ id: 'a', t: '回去' }, { id: 'b', t: '留在这里，等天亮' }] }, at: [1250, 6000] }),
    six: play([], { kit: { options: ['带子里的那句话', '窗边的灯', '登记簿', '（阁楼上的）箱子', '半张船票', '她自己（阿禾）'].map((t, i) => ({ id: 'abcdef'[i], t })) }, at: [1400] }),
    long: play([[1300, drag('c')], [3600, back]], { kit: LONG, say: FB, at: [1290, 6000] }),
    longRight: play([[1300, drag('a')], [3600, back]], { kit: LONG, at: [5000, 7200] }),
    solved: play([], { kit: { passed: true, attempts: 1, lastOptionId: 'a' }, at: [100] }),
  },
};
