// 分点数：骰子里的光一点一点漏下来，落成一条横杠；两个把手拨开三份；出发。
// 状态：pour（光在漏）→ free（可以拨）→ sent（等服务器）→ done
const { createLine } = require('../../run-open/engine/line.js');
const { createView, back, restGeo } = require('../../run-open/engine/view.js');
const { read } = require('../../run-open/engine/fields.js');
const { line } = require('../../run-open/engine/say.js');
const { createNudge } = require('../../../core/nudge.js');
const handoff = require('../../run-open/engine/handoff.js');
const D = require('./deal.js');
const { BACK, FADE } = require('../../run-duel/engine/ease.js');

const ease = u => u * u * (3 - 2 * u);
const n2 = v => Math.round(v * 100) / 100;
const WAIT = 8000, BOX = 156;    // BOX：数字、横杠这一块多高（原型 .dz__pts）

/** io: {ui(patch), cue(who, do, args), feel(name), act(type, payload), done(detail)} */
function createPoints(o) {
  const { clock, io } = o;
  let p = { look: 'stardust', data: {} }, view = null, st = '', key = '', seen = 0, N = 0, caps = null, v = null, lay = null, hold = null, off = [], stop = null, nudge = null, ui = {}, patch = null;
  const L = createLine(clock, () => !!p.reduced);
  const set = q => { Object.assign(ui, q); patch = Object.assign(patch || {}, q); };
  const flush = () => { if (patch) { const q = patch; patch = null; io.ui(q); } };
  L.frame(flush);
  const cue = (who, act, ...args) => io.cue(who, act, args);
  const words = k => line(k, p.data, { pet: p.pet, petName: p.petName });
  const kind = i => i < v.hp ? 'hp' : i < v.hp + v.sta ? 'sta' : 'luck';
  const cells = () => Array.from({ length: N }, (_, i) => { const c = lay.cell(i); return { id: i, k: kind(i), left: n2(c.x), w: n2(c.w), css: (off[i] && off[i].css) || '', air: !!(off[i] && off[i].air) }; });
  const knobs = d => { const q = lay.knobs(v), m = d || [0, 0]; return [n2(q[0] + m[0]), n2(q[1] + m[1])]; };
  const can = k => !D.same(v, D.add(v, k, caps));
  const cols = q => D.KS.map(k => ({ k, name: words(k), n: q[k], max: !can(k) }));
  /* 幸运有几颗，台上那颗就有几个数变暖；转过来给你看，拖满就是金的 */
  const lucky = (n, ms) => { cue('die', 'luck', n, { ms }); cue('die', 'turn', n, { ms: ms + 90 }); };
  const draw = () => set({ cells: cells(), cols: cols(v), knobs: knobs() });

  function begin(r) {
    const kept = p.data && p.data.kept;      // 上次按返回时拨到哪：同一局、同一掷、加起来还对得上才用
    N = r.start.base; caps = r.caps; v = kept && kept.at === r.id + ':' + r.start.n && D.fits(kept, N, caps) ? { hp: kept.hp, sta: kept.sta, luck: kept.luck } : D.first(r.suggest, N, caps); lay = D.layout(N, view.W);
    hold = null; off = [];
    const slip = handoff.take(r.id + ':' + r.start.n);      // 刚收下的那张纸：从 run-open 手里接过来，接着掉
    if (slip && slip.stow) { L.tween(handoff.STOW, u => set({ fold: slip.stow(u) }), () => { set({ fold: null }); handoff.sit(cue, io.feel, L, slip.at, q => set({ dust: q })); }); }
    else if (slip && !p.reduced) { const paper = u => set({ paper: { text: slip.text, size: slip.size, css: handoff.fall(slip, u) } }); L.tween(handoff.FALL, paper, () => set({ paper: null })); }
    if (slip && slip.trip && !p.reduced) handoff.stroll(L, cue, slip.trip);      // 它还在往回走
    const safe = p.safe || 0, g = p.geo || {}, die = g.die || restGeo(view).die, w = view.die(die);
    // 递纸条时退过的那段先扣掉，从原来的地方重新算退多远：多半会再走近一点，骰子变大
    const was = handoff.camera(r.id + ':' + r.start.n), cz = back(view, w.d + was.dz, view.H - 34 - 64 - safe - BOX, 0);
    if (cz || was.dz || was.dx) cue('cam', 'to', { dz: -cz, dx: was.dx });
    cue('die', 'glow', null);
    set({ on: true, gone: false, w: lay.w, go: words('go'), sent: false, hint: false, knobOn: false, ready: false });
    if (p.reduced) { set({ ready: true }); cue('die', 'heat', 0.1); draw(); lucky(v.luck, 1); D.KS.forEach(() => io.feel('tick')); set({ knobOn: true }); return free(); }
    /* 光漏完，骰子就暗了 */
    st = 'pour'; set({ ready: true });      // 「出发」一出来就是亮的、能点，和网页一样
    const bx = (view.W - lay.w) / 2, by = view.H - 34 - 64 - safe - 18 - 56 + 28, cnt = { hp: 0, sta: 0, luck: 0 };
    let n = 0;
    cue('die', 'heat', 1);
    off = Array.from({ length: N }, () => ({ css: 'opacity:0' }));
    draw(); set({ cols: cols(cnt) });
    for (let i = 0; i < N; i++) {
      const dx = die.x - (bx + lay.l + (i + 0.5) * lay.u), dy = die.y - by, k = kind(i);
      L.later(60 + 560 * Math.pow(i / N, 0.72), () => L.tween(330, t => {
        const m = ease(t), q = 1 - m;
        off[i] = { air: true, css: `transform:translate(${n2(dx * q + Math.sin(t * Math.PI) * (dx > 0 ? 22 : -22))}px,${n2(dy * (1 - t * t))}px) scale(${n2(1 + q * (12 / Math.max(6, lay.u - 2) - 1))},${n2(1 - q * 0.57)})` };
        set({ cells: cells() });
      }, () => {
        off[i] = null; n++; cnt[k]++;
        set({ cells: cells(), cols: cols(cnt) });
        if (k === 'luck') lucky(cnt.luck, 150);
        cue('die', 'heat', 1 - 0.92 * n / N); io.feel('tick');
        if (n === N) { draw(); set({ knobOn: true }); free(); }
      }));
    }
  }

  /* 光还没落完就点了「出发」：直接到落完的样子，马上走 */
  function land() { L.clear(); off = []; draw(); set({ knobOn: true, paper: null, fold: null, dust: [] }); cue('die', 'heat', 0.08); lucky(v.luck, 150); }

  function free() {
    st = 'free'; L.calm();
    set({ ready: true, sent: false });
    calm();
    nudge = createNudge({ clock, reduced: !!p.reduced, play: wiggle, still: on => { if (st !== 'free') return; set(loose().length ? { hint: on } : { hot: on }); flush(); } });
    nudge.start();
  }
  const calm = () => { if (nudge) nudge.free(); nudge = null; };
  /* 哪个把手还动得了。二十点只有一种分法，两个都动不了：直接指着「出发」 */
  const loose = () => [0, 1].filter(j => [-1, 1].some(q => !D.same(v, D.move(v, j, (j ? v.hp + v.sta : v.hp) + q, caps))));
  /* 分界自己左右滑一下给你看。点数不变，只是把手在动 */
  function wiggle(u) {
    if (st !== 'free' || hold) return;
    const ks = loose();
    if (!ks.length) set({ hot: u > 0 });
    else {
      const m = [0, 0], one = 1 / ks.length, far = Math.min(22, lay.u * 0.9);
      ks.forEach((j, i) => { const t = Math.max(0, Math.min(1, (u - i * one) / one)); m[j] = Math.sin(t * Math.PI * 2) * far * Math.sin(t * Math.PI); });
      set({ knobs: knobs(m) });
    }
    flush();
  }
  const touched = () => { if (nudge) nudge.touch(); set({ hot: false, hint: false, knobs: knobs() }); };

  function change(q) {
    const w = v;
    if (D.same(w, q)) return false;
    v = q; io.feel('drag'); draw();
    if (w.luck !== v.luck) lucky(v.luck, 170);
    return true;
  }
  function send() {
    touched(); calm(); st = 'sent';
    set({ sent: true });
    io.feel('press');
    io.act('points', { hp: v.hp, sta: v.sta, luck: v.luck });
    stop = L.later(WAIT, () => { if (st === 'sent') { io.act('refresh', {}); free(); } }, true);   // 太久没回来：分好的还在，能再点
  }
  function finish(r) {
    if (stop) stop();
    stop = null; hold = null; calm();
    if (st === 'pour') { L.clear(); off = []; set({ knobOn: true, paper: null, fold: null, dust: [] }); }
    // 以服务器记下的为准（另一台手机先交了，就显示那一份）
    if (D.fits(r.stat, N, caps) && !D.same(r.stat, v)) { v = { hp: r.stat.hp, sta: r.stat.sta, luck: r.stat.luck }; lucky(v.luck, 170); }
    st = 'done'; draw(); set({ sent: false, gone: true, ready: false });
    cue('pet', 'act', 'poke', 900); cue('pet', 'hop', 1);
    L.later(260, () => { flush(); io.done({ hp: v.hp, sta: v.sta, luck: v.luck }); });
  }

  /* 按了返回：拨到哪先报出去，手上的都停，数字、横杠、按钮往下退掉（样式 .is-back）。已经交出去的不再交 */
  function quit() {
    if (st === 'back') return;
    if (v && /^(pour|free|sent)$/.test(st)) io.act('keep', { part: 'points', state: { at: key.split(':').slice(0, 2).join(':'), hp: v.hp, sta: v.sta, luck: v.luck } });
    st = 'back'; hold = stop = null; L.clear(); calm(); handoff.reset();
    set({ back: true, grab: -1, hot: false, hint: false, dust: [] });
    L.later(p.reduced ? FADE : BACK, () => set({ on: false, paper: null, fold: null }), true);
  }

  return {
    get state() { return st; }, get value() { return v && Object.assign({}, v); }, get ui() { return ui; }, get busy() { return L.busy; },
    update(props) {
      const was = p; p = Object.assign({}, p, props);
      const W = p.W || 390, H = p.H || 844;
      if (!view || view.W !== W || view.H !== H || was.geo !== p.geo) view = createView({ W, H, view: p.geo && p.geo.view });
      const r = read(p.run);
      if (!r.on || !p.show) { if (st) this.stop(); return flush(); }
      if (p.data && p.data.back) { quit(); return flush(); }
      if (st === 'back') this.stop();      // 没拆就又打开了：从头来
      if (!r.start || !r.start.base) return flush();
      const id = r.id + ':' + r.start.n + ':' + r.start.base;
      if (id === key && r.ver < seen) return flush();            // 迟到的旧状态，丢掉
      seen = r.ver;
      if (r.phase === 'POINTS') { if (id !== key) { L.clear(); key = id; begin(r); } else if (was.W !== p.W && st === 'free') { lay = D.layout(N, W); set({ w: lay.w }); draw(); } }
      else if (id === key && r.stat && st !== 'done' && st) finish(r);
      flush();
    },
    /** 手指：x 是离横杠左边多远 */
    down(x) {
      if (st === 'pour') { L.hurry(); return; }
      if (st !== 'free') return;
      touched();
      const q = lay.knobs(v); let j = Math.abs(x - q[0]) <= Math.abs(x - q[1]) ? 0 : 1;
      if (q[1] - q[0] <= 26.01 && Math.abs(x - q[0]) < 26 && Math.abs(x - q[1]) < 26) j = x < (q[0] + q[1]) / 2 ? 0 : 1;
      hold = { j, x, far: 0, on: Math.min(Math.abs(x - q[0]), Math.abs(x - q[1])) <= 14 };
      set({ grab: j }); flush();
    },
    move(x) {
      if (!hold || st !== 'free') return;
      hold.far = Math.max(hold.far, Math.abs(x - hold.x));
      if (hold.far < 4) return;
      change(D.move(v, hold.j, lay.at(x), caps)); flush();
    },
    up(cancel) {
      if (!hold) return;
      const h = hold; hold = null; set({ grab: -1 });
      if (st === 'free') { if (!cancel && h.far < 4 && !h.on) { const i = Math.floor(lay.at(h.x)); if (i >= 0 && i < N) change(D.add(v, kind(i), caps)); } if (nudge) nudge.touch(); }
      flush();
    },
    add(k) { if (st === 'pour') return L.hurry(); if (st !== 'free' || !D.KS.includes(k)) return; touched(); change(D.add(v, k, caps)); flush(); },
    go() { if (st === 'pour') land(); else if (st !== 'free') return; send(); flush(); },
    hurry() { if (st === 'pour') L.hurry(); },
    /** 页面知道这次没交上去（断网、报错）：马上让玩家能再点，不用等满八秒 */
    fail() { if (st === 'sent') { if (stop) stop(); stop = null; free(); flush(); } },
    stop() { L.clear(); calm(); st = ''; key = ''; seen = 0; hold = null; stop = null; ui = {}; set({ back: false, grab: -1, on: false, cells: [], cols: [], sent: false, ready: false, gone: false, hot: false, hint: false, paper: null, fold: null, dust: [] }); flush(); },
    free() { L.free(); calm(); st = 'free!'; },
  };
}

module.exports = { createPoints, WAIT, BOX };
