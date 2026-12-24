// 截图用：每个状态一个 scene。判题走 fake-judge（和服务器同一套判法），手指走玩家自己也会走的那条路。
const { createEngine, boxOf } = require('./engine.js');
const C = require('../q-shell/contract.js');
const J = require('../../../../tests/playrun/m5/fake-judge.js');

const row = (t, i) => ({ id: `i${i}`, label: t });
const bin = (t, i) => ({ id: `b${i}`, label: t });
const make = (q, bins, items, ok, no) => ({
  kit: { type: 'classify', prompt: q, attempts: 0, passed: false, bins: bins.map(bin), items: items.map((x, i) => row(x[0], i)) },
  key: { cats: bins.map((_, i) => `b${i}`), placement: Object.fromEntries(items.map((x, i) => [`i${i}`, `b${x[1]}`])) },
  ok, no,
});
const TWO = make('哪些还找得到主人？', ['找得到', '找不到'], [['写着名字的课本', 0], ['磨花了的硬币', 1], ['绣着地址的手帕', 0], ['单只的旧手套', 1]], '手帕上绣的是阿禾的地址：河对岸，十七号。', '有一件放错了边。');
const THREE = make('架子上的东西，各放哪一格？', ['会响的', '会亮的', '能写字的'], [['没有签的录音机', 0], ['柜台上的台灯', 1], ['盖花了的明信片', 2], ['门口的铜铃', 0], ['窗边的手电', 1], ['登记簿', 2]], '都放好了。', '有一件放错了格。');
const FOUR = make('四格，一样一样放。', ['会响的', '会亮的', '能写字的', '穿戴的'], [['录音机', 0], ['台灯', 1], ['明信片', 2], ['旧手套', 3], ['铜铃', 0], ['手电', 1], ['登记簿', 2], ['一顶帽子', 3]], '都放好了。', '有一件放错了格。');
const L40 = '失物招领处最后一夜还没有人来领走的那件东西，签上写着捡到的日子和靠窗的座位号码在这里';
const cut = (n, k) => Array.from(`第${'一二三四五六七八九十'[k]}件：${L40}`).slice(0, n).join('');
// 后端上限：题面 200 字，2～4 箱、2～10 条，每个名字 40 字
const LONG = make(Array.from('今晚是失物招领处的最后一夜，明早八点搬东西的车就到。'.repeat(8)).slice(0, 200).join(''), [cut(40, 0), cut(40, 1), cut(40, 2), cut(40, 3)], Array.from({ length: 10 }, (_, i) => [cut(40, i), i % 4]), '都分好了。', '有一件放错了。');

const sm = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

function start(env, set, opt) {
  const o = Object.assign({ step: true, lag: 160, hand: [] }, opt);
  const kit0 = set.kit;
  const long = kit0.prompt.length > 40;
  const qh = long ? env.H * 0.3 : 32;
  const top = Math.round((env.H > 700 ? 122 : 96) + qh + 52);
  const area = { w: env.W, h: env.H, top, bottom: env.H - 16, dpr: 2 };
  const face = env.look === 'paper' ? 'CyWenKai,Kaiti SC,serif' : 'PingFang SC,sans-serif';
  const side = env.W < 350 ? 20 : 28;
  env.text(kit0.prompt, `left:${side}px;right:${side}px;top:${top - 52 - qh}px;max-height:${qh}px;overflow:hidden;font:500 ${long ? 15 : 20}px/${long ? 1.5 : 1.62} ${face}`);
  const msg = env.text('', `left:${side}px;right:${side}px;top:${top - 42}px;font:500 14.5px/1.5 ${face}`);
  let st = { run: { enabled: true, judges: o.judge ? { 5: o.judge } : {} }, stop: 5 };
  let kit = kit0;
  let fail = 0;
  const data = () => C.question(kit, env.look, o.step ? st : {});
  const rec = () => C.receipt(kit, data(), Object.assign({ fail }, o.step ? st : {}));
  const b = boxOf(area);
  const cv = env.canvas(b.w, b.h, b.x, b.y);
  const log = [];
  let gone = false;
  const later = (ms, fn) => env.clock.wait(ms).then(fn);
  const E = createEngine({
    canvas: cv, clock: env.clock, area, look: env.look, pal: env.pal, reduced: env.reduced, data: data(), receipt: rec(), flat: o.flat,
    on: {
      answer(a) {
        log.push(['answer', a]);
        msg.textContent = '';
        if (o.lag === Infinity) return;
        later(o.lag, () => {
          if (o.off) fail += 1;
          else {
            const s = C.submit(data(), a);
            if (s.via === 'check') st = J.check(st, s.payload, set.key);
            else {
              const right = kit.items.every((q) => a.placement[q.id] === set.key.placement[q.id]);
              kit = Object.assign({}, kit, right ? { passed: true } : { attempts: kit.attempts + 1 });
            }
          }
          E.model.receive(rec());
        });
      },
      settle(s) {
        log.push(['settle', s]);
        if (!s.final && !rec().ok) msg.textContent = set.no;
      },
    },
  });
  const m = E.model;
  // 纸很长时上沿那条箱名，和 index.wxml 的 qso__pins 一样
  const pin = env.text('', 'display:none');
  const pins = () => {
    const p = m.pins();
    if (!p) { pin.style.display = 'none'; return; }
    const t = E.view.tones;
    const col = (a, r) => `<div style="width:46%;text-align:${r ? 'right' : 'left'}">${a.map((x) => `<div style="overflow:hidden;white-space:nowrap;text-overflow:ellipsis">${x}</div>`).join('')}</div>`;
    pin.style.cssText = `position:absolute;left:24px;right:24px;top:${b.y}px;display:flex;justify-content:space-between;box-sizing:border-box;padding:14px 14px 8px;font:600 12px/17px sans-serif;background:${t.pin ? t.pin[0] : t.cp};color:${t.pin ? t.pin[1] : t.ck}`;
    pin.innerHTML = col(p.left) + col(p.right, true);
  };
  // 截图时软件显卡很慢：中间的帧不真画，浏览器要出图时才画最新的那一帧
  const win = env.root && env.root.ownerDocument && env.root.ownerDocument.defaultView;
  if (win) {
    const real = E.view.paint;
    E.view.keep = () => ({ image: Promise.resolve('') }); // 存图要用 wx，截图不需要
    let asked = 0;
    E.view.paint = () => {
      if (!asked) asked = win.requestAnimationFrame(() => { asked = 0; if (!gone) { real(m.G); pins(); } });
    };
  }
  /* 手指：沿一串点走，时间由 clock 走，和原型 quiz.js 的 drag 同一条曲线 */
  const drag = async (P, ms) => {
    const S = [0];
    for (let i = 1; i < P.length; i += 1) S[i] = S[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]);
    const n = P.length - 1;
    m.down(P[0]);
    const t0 = env.clock.now();
    for (let u = 0; u < 1;) {
      await env.clock.wait(16);
      u = Math.min(1, (env.clock.now() - t0) / ms);
      const s = sm(u) * S[n];
      let i = 1;
      while (i < n && S[i] < s) i += 1;
      const k = S[i] > S[i - 1] ? (s - S[i - 1]) / (S[i] - S[i - 1]) : 1;
      m.move([P[i - 1][0] + (P[i][0] - P[i - 1][0]) * k, P[i - 1][1] + (P[i][1] - P[i - 1][1]) * k]);
    }
    if (!o.keep) m.up();
  };
  const want = () => m.G.L.rows.map((r) => (set.key.placement[r.id] === `b${m.G.round}` ? 1 : -1));
  const draw = async (V, upto) => {
    const { G } = m;
    const R = G.L.rows;
    const end = upto || R.length;
    const y = G.lock ? R[G.lock - 1].y1 + 9 : G.L.top + G.L.hh;
    const P = [[G.tip[0], Math.min(G.tip[1], G.L.bot)]];
    if (P[0][1] > y + 8) P.push([G.tip[0], y]);
    for (let i = G.lock; i < end; i += 1) {
      const r = R[i];
      const half = r.w / 2;
      const w = Math.min(62, env.W / 2 - 41 - half);
      const x = r.cx + V[i] * Math.max(56, Math.min(155, half - w + 25));
      P.push([x, r.y0 - 9], [x, r.y1 + 6]);
    }
    if (end === R.length) P.push([P[P.length - 1][0], R[end - 1].y1 + 22]);
    await drag(P.map((q) => [q[0], q[1] - G.scroll]), 500 + 380 * (end - G.lock));
  };
  const pull = async () => {
    const { G } = m;
    const far = 32 * (G.L.rows.length + 1 - G.k) + 40;
    const y0 = G.L.top + 40;
    await drag([[env.W / 2 + 17, y0], [env.W - 18, y0 + Math.sqrt(Math.max(0, far * far - 25600))]], 1300);
  };
  const H = {
    m, E, set, want, draw, pull, log,
    wait: (ms) => env.clock.wait(ms),
    calm: async () => { while (m.G.ph !== 'draw' && m.G.ph !== 'pull' && m.G.ph !== 'final') await env.clock.wait(40); },
    flipOne: (V, i) => V.map((v, k) => (k === i ? -v : v)),
    all: async () => {
      while (m.G.ph !== 'final') {
        await H.calm();
        if (m.G.ph === 'final') return;
        if (m.G.ph === 'draw') {
          await H.draw(H.want());
          await H.wait(260);
        }
        const g = m.G;
        await H.pull();
        while (m.G === g && g.ph !== 'final') await env.clock.wait(40);
        await H.wait(500);
      }
    },
  };
  env.root.engine = E;
  env.root.hand = H;
  env.root.log = log;
  if (o.go) H.wait(540).then(() => o.go(H));
  return { free: () => { gone = true; E.free(); } };
}

const scene = (set, opt, at, proto) => ({ at, proto, mount: (env) => start(env, set, opt) });
const wrongLast = async (h) => {
  await h.draw(h.flipOne(h.want(), h.want().length - 1));
  await h.wait(260);
  await h.pull();
};
const right = async (h) => {
  await h.draw(h.want());
  await h.wait(260);
  await h.pull();
};
// 原型那边不用演示手指（它走真时间，慢机器上会停在半路），用它自带的 JN.test.sorting 摆到同一状态
const proto = (V, pull, at) => ({ at, js: `(async()=>{const T=JN.test.sorting,w=()=>new Promise(r=>setTimeout(r,20));T.draw(${V});JN.adv(1);await w();${pull ? `T.pull(${pull});` : ''}JN.adv(.05);await w()})()` });
const DONE = { stop: 5, kind: 'sorting', seq: 3, result: 'solved', bad: [], done: { placement: TWO.key.placement } };

module.exports = {
  scenes: {
    open: scene(TWO, {}, [600], { play: null }),
    demo: scene(TWO, { go: (h) => h.m.demo() }, [1700, 4200]),
    half: scene(TWO, { go: (h) => h.draw(h.want(), 2) }, [2400]),
    ready: scene(TWO, { go: (h) => h.draw(h.want()) }, [3600], proto('T.right()', 0, 300)),
    tug: scene(TWO, { go: (h) => h.draw(h.want()) }, [4000, 4600, 4800, 5000, 5200, 5400, 5600, 5900]),   // 划完停着没撕：自己拉开一小截再合上
    judging: scene(TWO, { lag: Infinity, go: right }, [4600]),
    wrong: scene(TWO, { go: wrongLast }, [4350, 6200], { at: { 4350: 20, 6200: 1500 }, js: proto('T.wrong(3)', 170).js }),
    back1: scene(TWO, { go: wrongLast }, [6200], proto('T.wrong(3)', 300, 1000)),
    'wrong-right': scene(TWO, { go: async (h) => { await wrongLast(h); await h.wait(1600); await h.all(); } }, [11500]),
    right: scene(TWO, { go: right }, [4000, 7200], proto('T.right()', 400, 1800)),
    off: scene(TWO, { off: true, go: right }, [6500]),
    three: scene(THREE, { go: (h) => h.all() }, [600, 6200, 14500]),
    four: scene(FOUR, { go: (h) => h.all() }, [600, 26000]),
    whole: scene(TWO, { step: false, go: wrongLast }, [4300, 6500]),
    'whole-three': scene(THREE, { step: false, go: (h) => h.all() }, [14500]),
    long: scene(LONG, { go: async (h) => { await h.wait(2600); await h.draw(h.want()); } }, [500, 5200, 9000]),
    back: scene(TWO, { judge: DONE }, [400]),
    flat: scene(TWO, { flat: true, go: right }, [500, 3600, 4200, 7200]),
  },
};
