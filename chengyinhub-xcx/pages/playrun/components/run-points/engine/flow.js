// 分点数：骰子碎成光，飞成心、闪电、星三颗图形，各配一个数字；下面一根分三段的条，两个把手拨开三份；出发。
// 状态：pour（还在演）→ free（可以拨；ready 以后按钮才在）→ sent（等服务器）→ done
const { createLine } = require('../../run-open/engine/line.js');
const { createView, restGeo } = require('../../run-open/engine/view.js');
const { read } = require('../../run-open/engine/fields.js');
const { line } = require('../../run-open/engine/say.js');
const handoff = require('../../run-open/engine/handoff.js');
const D = require('./deal.js'), { createDust, BAR } = require('./dust.js'), { words: petSay } = require('../../../core/pet-words.js');
const { BACK, FADE } = require('../../run-duel/engine/ease.js');

const n2 = v => Math.round(v * 100) / 100;
const WAIT = 8000, UNDER = 34 + 64 + 22 + BAR, BOX = 192;    // UNDER：把手那一条的上沿离屏幕底多高；BOX：数字和这一条多高
const SOON = 320, SWAY = 560, IDLE = 4000, SHOWS = 2;      // 能拖以后再等这么久按钮才出来；两根把手一起晃多久、隔多久没人碰再晃、最多晃几次
const CLAP = 930, CHAT = 1300, SAID = 2800;      // 宠物张手拍一下（cheer 正好一遍）、接着看着你说话（talk）、那句话留多久

/** io: {ui(patch), cue(who, do, args), feel(name), act(type, payload), done(detail), paint(dust) 光点变了，画一遍} */
function createPoints(o) {
  const { clock, io } = o;
  let p = { look: 'stardust', data: {} }, view = null, st = '', key = '', seen = 0, N = 0, caps = null, v = null, lay = null, hold = null, stop = null, ui = {}, patch = null, told = null;
  let dust = null, raf = 0, last = 0, hx = 0, touched = false, live0 = 0, rush = 1, odd = 0, count = null, walk = null, stuck = 0;
  const art = {};
  const L = createLine(clock, () => !!p.reduced);
  const set = q => { for (const k in q) { if (ui[k] === q[k] && typeof q[k] !== 'object') continue; ui[k] = q[k]; (patch || (patch = {}))[k] = q[k]; } };      // 没变的不送
  const flush = () => { if (patch) { const q = patch; patch = null; io.ui(q); } };
  L.frame(flush);
  const cue = (who, act, ...args) => io.cue(who, act, args);
  const words = k => line(k, p.data, { pet: p.pet, petName: p.petName });
  const name = k => {
    if (k !== 'hp') return words(k);
    if (p.data && p.data.hpName) return p.data.hpName;
    return /^(生命值?)?$/.test((p.data && p.data.hp) || '') ? 'HP' : words(k);
  };
  /* 第 j 个把手往 d 那边还动不动得了 */
  const free = (j, d) => !D.same(v, D.move(v, j, (j ? v.hp + v.sta : v.hp) + d, caps));
  /* 把手：x 是它的位置，l r 左右还动不动得了。手里拿着的那一根由渲染层挪 */
  const knobs = () => lay.knobs(v).map((x, j) => {
    const at = q => j ? q.hp + q.sta : q.hp;
    return { x: n2(x), l: free(j, -1), r: free(j, 1), value: at(v),
      min: at(D.move(v, j, 0, caps)), max: at(D.move(v, j, N, caps)) };
  });
  /* 画布只要下面 580：骰子炸开、落下来、散掉都在里面，最高的还差 48（test/points.test.js 量着） */
  const room = () => ({ top: Math.max(0, view.H - 580), tall: Math.min(580, view.H) });
  const can = k => !D.same(v, D.add(v, k, caps));
  const cols = q => { const at = lay.heads(v); return D.KS.map((k, i) => ({ k, name: name(k), n: q[k], x: n2(at[i].c), l: n2(at[i].c - at[i].w / 2), w: n2(at[i].w), d: at[i].d, max: !can(k), off: st === 'pour' && !(dust && dust.heads[i].on), zero: st !== 'pour' && !q[k] })); };
  const tell = () => { if (dust) dust.set(v); };
  const draw = () => { set({ cols: cols(count || v), knobs: knobs() }); tell(); if (p.reduced && dust) io.paint(dust); };
  const shape = ready => { dust = createDust({ N, v, lay, W: view.W, top: view.H - UNDER - (p.safe || 0), look: p.look, light: !!p.light, art, ready, still: !!p.reduced, die: (p.geo && p.geo.die) || restGeo(view).die, rand: o.rand, pop, count: add1, all: open }); };

  /* 宠物站正中；矮屏往后让，脚不踩到那排数字 */
  const CAM = { dz: 1.2, dx: 0 }, stand = () => { const q = { d: view.home.d - 0.4, x: 0 }, top = view.H - UNDER - (p.safe || 0) - 94; while (view.proj(q.d, 0, 0, CAM).y > top - 6) q.d += 0.5; return q; };

  function begin(r) {
    const kept = p.data && p.data.kept;      // 上次按返回时拨到哪：同一局、同一掷、加起来还对得上才用
    N = r.start.base; caps = r.caps; v = kept && kept.at === r.id + ':' + r.start.n && D.fits(kept, N, caps) ? { hp: kept.hp, sta: kept.sta, luck: kept.luck } : D.first(r.suggest, N, caps); lay = D.layout(N, view.W);
    hold = told = null; touched = false; rush = 1; count = null; walk = null; stuck = 0; if (raf) clock.caf(raf); raf = 0;
    const id = r.id + ':' + r.start.n, slip = handoff.take(id), stood = handoff.stand(id), from = stood || view.home, mid = stand();
    handoff.leave('');      // 接过来就清掉：直接关掉页面再进来，不能还当成刚走到这儿
    if (slip) handoff.drift(L, slip.at, slip.u, q => set({ dust: q }));      // 刚坐扁扬起来的尘，接着散
    /* 输赢都一样高兴：张手拍一下、跳一下，接着看着你说话。没有拍手的动作，用 cheer 接 talk */
    cue('cam', 'to', { ...CAM }); cue('pet', 'act', 'cheer', p.reduced ? CLAP + CHAT : CLAP); const say = () => { if (st === 'pour' || st === 'free') cue('pet', 'say', (p.data && p.data.deal) || petSay('deal', p.pet), { ms: SAID }); };
    L.later(CLAP, () => { if (!p.reduced) cue('pet', 'act', 'talk', CHAT); say(); }, true);      // 手放下来、站定了才开口，气泡不盖脸
    set({ on: true, gone: false, w: lay.w, size: lay.size, icon: lay.icon, digs: Array.from({ length: Math.max(caps.hp, caps.sta, caps.luck) + 1 }, (_, i) => ({ i })), ...room(), go: words('go'), sent: false, knobOn: false, ready: false, hot: false, sway: false });
    /* 光落完后骰子变暗。重进时若没有骰子的位置，直接摆好。 */
    if (p.reduced || !(slip || stood || (p.geo && p.geo.die))) { cue('die', 'smash'); cue('rival', 'vanish', 0); cue('pet', 'place', mid); shape(true); st = 'free'; draw(); D.KS.forEach(() => io.feel('tick')); set({ knobOn: true, ready: true, hot: !!p.reduced && !loose().length }); if (!p.reduced) { cue('pet', 'hop', 1); live0 = clock.now() + SOON; run(); } return; }
    st = 'pour'; count = { hp: 0, sta: 0, luck: 0 }; walk = { from, mid, t: 0, k: 0 };
    shape(false); draw();
    cue('die', 'heat', 1); cue('rival', 'vanish', 300);
    dust.smash(); cue('pet', 'hop', 1); io.feel('slam');
    run();
  }
  const IDLE_NAP_MS = 12000;
  let lastAct = 0;
  const run = () => { last = lastAct = clock.now(); if (!raf) raf = clock.raf(loop); };
  /* 一颗图形蹦出来；它的数字跟着一下一下数上去 */
  function pop() { io.feel('tick'); set({ cols: cols(count) }); }
  function add1(k) { count[k]++; io.feel('drag'); set({ cols: cols(count) }); }
  /* 全停稳了：能拨，把手晃一下；再过一会儿按钮才浮上来 */
  function open() {
    if (st !== 'pour') return;
    cue('die', 'smash', { dim: true });
    st = 'free'; count = null; rush = 1; L.calm(); live0 = clock.now(); draw(); set({ knobOn: true });
    L.later(SOON, () => { if (st === 'free') set({ ready: true }); });
  }
  /* 哪个把手还动得了。二十点只有一种分法，两个都动不了：直接指着「出发」 */
  const loose = () => [0, 1].filter(j => free(j, -1) || free(j, 1));
  /* 没人动它，两根把手一起左右晃一下给你看。点数不变，碰过就不再晃 */
  function hint() {
    const t = clock.now() - live0, on = st === 'free' && !touched && t > 0 && t < (SWAY + IDLE) * SHOWS && t % (SWAY + IDLE) < SWAY;
    if (loose().length) set({ sway: on }); else if (st === 'free' && ui.ready) set({ hot: on });
  }
  function loop() {
    raf = 0; if (!dust) return;
    const n = clock.now(), dt = Math.min(0.034, (n - last) / 1000); last = n;
    if (walk) {
      walk.t += dt; walk.k += (1 - walk.k) * (1 - Math.exp(-dt * 5)); const q = walk, k = q.t >= 1 ? 1 : q.k;
      if (st !== 'back') cue('pet', 'place', { d: q.from.d + (q.mid.d - q.from.d) * k, x: q.from.x + (q.mid.x - q.from.x) * k }); if (k === 1) walk = null;
    }
    hint(); odd = 1 - odd; const was = !dust.quiet; for (let i = 0; i < rush && dust; i++) dust.step(dt);
    if (dust) {
      if (was || !dust.quiet || odd) io.paint(dust);
      const hintActive = st === 'free' && !touched && (n - live0) < (SWAY + IDLE) * SHOWS;
      const canNap = st === 'free' && dust.quiet && !walk && !hintActive && (n - lastAct) >= IDLE_NAP_MS;
      if (!canNap) raf = clock.raf(loop);
    }      // 只剩三颗自己轻轻动时，隔一格画一次；停着超过 12 秒就停在那一格，碰一下接着动
    flush();
  }
  const rest = () => { if (raf) clock.caf(raf); raf = 0; dust = null; };
  const hurry = () => { if (st === 'pour') { rush = 4; L.hurry(); run(); } };
  const touch = () => { touched = true; set({ hot: false, sway: false }); if (dust && !raf) run(); else lastAct = clock.now(); };

  function change(q) {
    if (D.same(v, q)) return false;
    if (v.luck !== q.luck) cue('die', 'preview', q.luck);
    v = q; io.feel('drag');
    if (dust && !raf) run(); else lastAct = clock.now();
    return true;
  }
  /* 手拿着第 j 个：分界跟着手走，把手最多偏开大半格；到头了只让出一点点，那一段压一下。没过线就不送界面，把手由渲染层挪（同一条式子：drag.wxs、sky.js） */
  function pull(x) {
    const h = hold, at = Math.max(0, Math.min(lay.w, x - h.off)), moved = change(D.move(v, h.j, lay.cut(h.j, at), caps));
    const k = lay.knobs(v)[h.j], d = Math.sign(at - k), wall = d && !free(h.j, d), most = wall ? 4 : lay.u * 0.62; hx = Math.max(k - most, Math.min(k + most, at)); if (moved) draw();
    const now = wall && Math.abs(at - k) > Math.max(6, lay.u * 0.5) ? d : 0; if (now && now !== stuck) dust.full(D.KS[h.j + (d < 0 ? 1 : 0)]); stuck = now;
  }
  function send() {
    touch(); hold = null; st = 'sent'; draw(); bye();
    set({ sent: true, grab: -1 });
    io.feel('press');
    io.act('points', { hp: v.hp, sta: v.sta, luck: v.luck });
    stop = L.later(WAIT, () => { if (st === 'sent') { io.act('refresh', {}); again(); } }, true);   // 太久没回来：分好的还在，能再点
  }
  /* 它收了话、跳一下送你。点下去就演，不等服务器 */
  const bye = () => { cue('pet', 'say', '', { ms: 0 }); cue('pet', 'act', 'poke', 900); cue('pet', 'hop', 1); };
  const again = () => { st = 'free'; set({ sent: false, ready: true, go: '再试一次' }); };      // 没交成：把手、点数都还在原处
  function finish(r) {
    const sent = st === 'sent'; if (stop) stop();
    stop = null; hold = null; touch(); L.clear();
    if (st === 'pour') { count = null; set({ dust: [] }); shape(true); }      // 还没落完就有结果了：直接摆好
    // 以服务器记下的为准（另一台手机先交了，就显示那一份）
    if (D.fits(r.stat, N, caps)) v = { hp: r.stat.hp, sta: r.stat.sta, luck: r.stat.luck };
    st = 'done'; draw(); set({ sent: false, gone: true, ready: false, knobOn: false, grab: -1 });
    if (dust) dust.leave(); if (p.reduced) io.paint(null);
    if (!sent) bye();
    L.later(260, () => { rest(); flush(); io.done({ hp: v.hp, sta: v.sta, luck: v.luck }); });
  }

  /* 拨到哪报出去：松一次手报一次，再进来（关掉小程序也一样）还在那儿 */
  function keep() { if (told === v) return; told = v; io.act('keep', { part: 'points', state: { at: key.split(':').slice(0, 2).join(':'), hp: v.hp, sta: v.sta, luck: v.luck } }); }

  /* 按了返回：拨到哪先报出去，手上的都停，数字、图形、按钮往下退掉（样式 .is-back）。已经交出去的不再交 */
  function quit() {
    if (st === 'back') return;
    if (v && /^(pour|free|sent)$/.test(st)) keep();
    st = 'back'; hold = stop = null; L.clear(); handoff.reset(); if (raf) clock.caf(raf); raf = 0;
    set({ back: true, grab: -1, hot: false, sway: false, dust: [] });
    L.later(p.reduced ? FADE : BACK, () => { rest(); set({ on: false }); }, true);
  }

  return {
    get state() { return st; }, get value() { return v && Object.assign({}, v); }, get ui() { return ui; }, get busy() { return L.busy; }, get dust() { return dust; },
    /** 三列、把手现在的样子，和手里那根的位置；渲染层自己挪要的数：拿着第几个（-1 没拿）、偏多少、两个分界、两个把手、宽、一格多宽、N、三个上限、数字从哪儿开始、字多大 */
    get knobs() { return knobs(); }, get cols() { return cols(v); }, get at() { return hx; },
    get grip() { if (!lay || !v || !/^(free|sent|done|back)$/.test(st)) return null; const k = lay.knobs(v); return [hold ? hold.j : -1, hold ? n2(hold.off) : 0, v.hp, v.hp + v.sta, n2(k[0]), n2(k[1]), lay.w, lay.u, N, caps.hp, caps.sta, caps.luck, lay.heads(v)[0].d, lay.size]; },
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
      if (r.phase === 'POINTS') { if (id !== key) { L.clear(); key = id; begin(r); } else if (dust && st !== 'pour' && (was.W !== p.W || was.H !== p.H || was.light !== p.light || was.look !== p.look)) { hold = null; lay = D.layout(N, W); set({ w: lay.w, size: lay.size, icon: lay.icon, ...room(), grab: -1 }); shape(true); draw(); io.paint(dust); } }
      else if (id === key && r.stat && st !== 'done' && st) finish(r);
      flush();
    },
    /** 手指：x 是离这一条左边多远。按哪儿，近的那个把手就过来 */
    down(x) {
      if (st === 'pour') return hurry();
      if (st !== 'free') return;
      touch();
      const q = lay.knobs(v); let j = Math.abs(x - q[0]) <= Math.abs(x - q[1]) ? 0 : 1;
      if (q[1] - q[0] < D.GAP + 2) j = x < (q[0] + q[1]) / 2 ? 0 : 1;
      stuck = 0; hold = { j, v, off: Math.abs(x - q[j]) < 26 ? n2(x - q[j]) : 0 };
      io.feel('drag'); ui.grab = -1; set({ grab: j }); pull(x); flush();
    },
    move(x) { if (hold && st === 'free') { pull(x); flush(); } },
    up() { if (!hold) return; const was = hold.v; hold = null; set({ grab: -1, knobs: knobs(), cols: cols(v) }); if (st === 'free' && v !== was) keep(); flush(); },
    adjust(j, position) {
      if (st !== 'free' || hold || (j !== 0 && j !== 1) || !Number.isInteger(position)) return;
      touch();
      if (change(D.move(v, j, position, caps))) { keep(); draw(); }
      flush();
    },
    add(k) { if (st === 'pour') return hurry(); if (st !== 'free' || !D.KS.includes(k)) return; touch(); if (change(D.add(v, k, caps))) keep(); draw(); flush(); },
    go() { if (st === 'pour') return hurry(); if (st === 'sent') return io.feel('drag');      // 等的时候再点：不重发，轻轻应一下
      if (st !== 'free' || !ui.ready) return; send(); flush(); },
    hurry,
    /** 页面知道这次没交上去（断网、报错）：马上让玩家能再点，不用等满八秒 */
    fail() { if (st === 'sent') { if (stop) stop(); stop = null; again(); flush(); } },
    /** 画布晚到、换了一块：把现在的样子再画一遍 */
    repaint() { if (dust) { dust.fresh(); io.paint(dust); } },
    stop() { L.clear(); rest(); st = ''; key = ''; seen = 0; hold = stop = null; count = walk = null; ui = {}; set({ back: false, grab: -1, on: false, cols: [], sent: false, ready: false, gone: false, hot: false, sway: false, dust: [] }); flush(); },
    free() { L.free(); rest(); st = 'free!'; },
  };
}

module.exports = { createPoints, WAIT, BOX };
