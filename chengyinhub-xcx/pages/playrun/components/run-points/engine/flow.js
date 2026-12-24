// 分点数：骰子碎成光，一个接一个蹦成实心的心、闪电、星，各归各的一段；两个把手拨开三份；出发。
// 状态：pour（图形在蹦）→ free（可以拨；ready 以后按钮才在）→ sent（等服务器）→ done
const { createLine } = require('../../run-open/engine/line.js');
const { createView, restGeo } = require('../../run-open/engine/view.js');
const { read } = require('../../run-open/engine/fields.js');
const { line } = require('../../run-open/engine/say.js');
const handoff = require('../../run-open/engine/handoff.js');
const D = require('./deal.js'), { createDust, BAR } = require('./dust.js'), { words: petSay } = require('../../../core/pet-words.js');
const { BACK, FADE } = require('../../run-duel/engine/ease.js');

const n2 = v => Math.round(v * 100) / 100;
const WAIT = 8000, UNDER = 34 + 64 + 22 + BAR, BOX = 192;    // UNDER：图形那一条的上沿离屏幕底多高；BOX：数字和这一条多高
const CRACK = 130, SOON = 320, SWAY = 900, IDLE = 4000, SWING = 7;      // 骰子亮一下就碎；能拖以后再等这么久按钮才出来；两根把手一起晃多久、隔多久没人碰再晃、晃多宽
const CLAP = 930, CHAT = 1300, SAID = 2800, UP = 110;      // 宠物张手拍一下（cheer 正好一遍）、接着看着你说话（talk）、那句话留多久；数字跳起来多久落回去

/** io: {ui(patch), cue(who, do, args), feel(name), act(type, payload), done(detail), paint(dust) 光点变了，画一遍} */
function createPoints(o) {
  const { clock, io } = o;
  let p = { look: 'stardust', data: {} }, view = null, st = '', key = '', seen = 0, N = 0, caps = null, v = null, lay = null, hold = null, stop = null, ui = {}, patch = null, told = null;
  let dust = null, raf = 0, last = 0, hx = 0, sway = [0, 0], touched = false, live0 = 0, rush = 1, count = null, walk = null, hit = '', got = 0;
  const L = createLine(clock, () => !!p.reduced);
  const set = q => { Object.assign(ui, q); patch = Object.assign(patch || {}, q); };
  const flush = () => { if (patch) { const q = patch; patch = null; io.ui(q); } };
  L.frame(flush);
  const cue = (who, act, ...args) => io.cue(who, act, args);
  const words = k => line(k, p.data, { pet: p.pet, petName: p.petName });
  /* 把手：x 是它的位置，dx 是示范时晃开多少、手里拿着时偏开多少 */
  const knobs = () => lay.knobs(v).map((x, j) => ({ x: n2(x), dx: n2(hold && hold.j === j ? hx - x : sway[j]) }));
  /* 画布只要下半屏：骰子炸开、落下来都在里面，两倍像素也不超过微信的上限 */
  const room = () => ({ top: Math.max(0, view.H - 682), tall: Math.min(682, view.H) });
  const can = k => !D.same(v, D.add(v, k, caps));
  const cols = q => { const at = lay.heads(v); return D.KS.map((k, i) => ({ k, name: words(k), n: q[k], x: n2(at[i]), max: !can(k), off: st === 'pour' && !q[k], zero: st !== 'pour' && !q[k], up: hit === k })); };
  const cells = () => Array.from({ length: N }, (_, i) => ({ id: i, k: i < v.hp ? 'hp' : i < v.hp + v.sta ? 'sta' : 'luck', x: n2(lay.mid(i, v)) }));
  const tell = () => { if (dust) dust.set({ v, hold: hold ? hold.j : null, hx, sway }); };
  const draw = () => { set({ cells: cells(), cols: cols(count || v), knobs: knobs() }); tell(); if (p.reduced && dust) io.paint(dust); };
  const shape = ready => { dust = createDust({ N, v, lay, W: view.W, top: view.H - UNDER - (p.safe || 0), look: p.look, light: !!p.light, ready, still: !!p.reduced, die: (p.geo && p.geo.die) || restGeo(view).die, rand: o.rand, land, all: open }); };

  /* 宠物站正中；矮屏往后让，脚不踩到那排数字 */
  const CAM = { dz: 1.2, dx: 0 }, stand = () => { const q = { d: view.home.d - 0.4, x: 0 }, top = view.H - UNDER - (p.safe || 0) - 94; while (view.proj(q.d, 0, 0, CAM).y > top - 6) q.d += 0.5; return q; };

  function begin(r) {
    const kept = p.data && p.data.kept;      // 上次按返回时拨到哪：同一局、同一掷、加起来还对得上才用
    N = r.start.base; caps = r.caps; v = kept && kept.at === r.id + ':' + r.start.n && D.fits(kept, N, caps) ? { hp: kept.hp, sta: kept.sta, luck: kept.luck } : D.first(r.suggest, N, caps); lay = D.layout(N, view.W);
    hold = told = null; sway = [0, 0]; touched = false; rush = 1; count = null; walk = null; hit = ''; if (raf) clock.caf(raf); raf = 0;
    const id = r.id + ':' + r.start.n, slip = handoff.take(id), stood = handoff.stand(id), from = stood || view.home, mid = stand();
    handoff.leave('');      // 接过来就清掉：直接关掉页面再进来，不能还当成刚走到这儿
    if (slip) handoff.drift(L, slip.at, slip.u, q => set({ dust: q }));      // 刚坐扁扬起来的尘，接着散
    /* 输赢都一样高兴：张手拍一下、跳一下，接着看着你说话。没有拍手的动作，用 cheer 接 talk */
    cue('cam', 'to', { ...CAM }); cue('pet', 'act', 'cheer', p.reduced ? CLAP + CHAT : CLAP); cue('pet', 'say', (p.data && p.data.deal) || petSay('deal', p.pet), { ms: SAID });
    if (!p.reduced) L.later(CLAP, () => cue('pet', 'act', 'talk', CHAT), true);
    set({ on: true, gone: false, w: lay.w, ...room(), go: words('go'), sent: false, knobOn: false, ready: false, hot: false });
    /* 台上只剩它和这一条：你的碎掉，它那颗收走。退出再进来（骰子那边还没有位置）不再碎第二次，直接摆好；网页也是 */
    if (p.reduced || !(slip || stood || (p.geo && p.geo.die))) { cue('die', 'smash'); cue('rival', 'vanish', 0); cue('pet', 'place', mid); shape(true); st = 'free'; draw(); D.KS.forEach(() => io.feel('tick')); set({ knobOn: true, ready: true, hot: !!p.reduced && !loose().length }); if (!p.reduced) { cue('pet', 'hop', 1); live0 = clock.now() + SOON; run(); } return; }
    st = 'pour'; count = { hp: 0, sta: 0, luck: 0 }; walk = { from, mid, t: 0, k: 0 };
    shape(false); draw();
    cue('die', 'heat', 1); cue('rival', 'vanish', 300);
    L.later(CRACK, () => { dust.smash(); cue('die', 'smash'); cue('pet', 'hop', 1); io.feel('slam'); });
    run();
  }
  const run = () => { last = clock.now(); if (!raf) raf = clock.raf(loop); };
  /* 一个图形蹦出来：它那一份加一，数字跳一下 */
  function land(k) {
    if (st !== 'pour') return;
    count[k]++; io.feel('tick'); hit = k; set({ cols: cols(count) });
    const mine = ++got; L.later(UP, () => { if (mine === got && hit) { hit = ''; set({ cols: cols(count || v) }); } });
  }
  /* 全停稳了：能拨，把手晃一下；再过一会儿按钮才浮上来 */
  function open() {
    if (st !== 'pour') return;
    st = 'free'; count = null; hit = ''; rush = 1; L.calm(); live0 = clock.now() + 200; draw(); set({ knobOn: true });
    L.later(SOON, () => { if (st === 'free') set({ ready: true }); });
  }
  /* 哪个把手还动得了。二十点只有一种分法，两个都动不了：直接指着「出发」 */
  const loose = () => [0, 1].filter(j => [-1, 1].some(q => !D.same(v, D.move(v, j, (j ? v.hp + v.sta : v.hp) + q, caps))));
  /* 没人动它，两根把手一起左右晃一下给你看。点数不变，碰过就不再晃 */
  function hint() {
    const t = clock.now() - live0, u = st === 'free' && !touched && t > 0 ? t % (SWAY + IDLE) : SWAY, on = u < SWAY, w = on ? Math.sin(u / SWAY * Math.PI * 2) * SWING * Math.sin(u / SWAY * Math.PI) : 0;
    if (st === 'free' && !loose().length) { if (ui.ready && ui.hot !== on) set({ hot: on }); return; }
    if (w === 0 && !sway[0]) return;
    sway = on ? [w, w] : [0, 0]; set({ knobs: knobs() }); tell();
  }
  function loop() {
    raf = 0; if (!dust) return;
    const n = clock.now(), dt = Math.min(0.034, (n - last) / 1000); last = n;
    if (walk) {
      walk.t += dt; walk.k += (1 - walk.k) * (1 - Math.exp(-dt * 5)); const q = walk, k = q.t >= 1 ? 1 : q.k;
      if (st !== 'back') cue('pet', 'place', { d: q.from.d + (q.mid.d - q.from.d) * k, x: q.from.x + (q.mid.x - q.from.x) * k }); if (k === 1) walk = null;
    }
    hint(); const was = !dust.quiet; for (let i = 0; i < rush && dust; i++) dust.step(dt);
    if (dust) { if (was || !dust.quiet) io.paint(dust); raf = clock.raf(loop); }      // 停稳了就不重画
    flush();
  }
  const rest = () => { if (raf) clock.caf(raf); raf = 0; dust = null; };
  const hurry = () => { if (st === 'pour') { rush = 4; L.hurry(); } };
  const touch = () => { touched = true; sway = [0, 0]; set({ hot: false }); };

  function change(q) {
    if (D.same(v, q)) return false;
    v = q; io.feel('drag');
    return true;
  }
  /* 手拿着第 j 个：分界跟着手走，把手最多偏开大半格 */
  function pull(x) {
    const h = hold, at = Math.max(lay.l, Math.min(lay.w - lay.l, x - h.off));
    change(D.move(v, h.j, lay.cut(h.j, at), caps));
    const k = lay.knobs(v)[h.j]; hx = Math.max(k - lay.u * 0.62, Math.min(k + lay.u * 0.62, at)); draw();
  }
  function send() {
    touch(); hold = null; st = 'sent'; draw();
    set({ sent: true, grab: -1 });
    io.feel('press');
    io.act('points', { hp: v.hp, sta: v.sta, luck: v.luck });
    stop = L.later(WAIT, () => { if (st === 'sent') { io.act('refresh', {}); again(); } }, true);   // 太久没回来：分好的还在，能再点
  }
  const again = () => { st = 'free'; set({ sent: false, ready: true }); };
  function finish(r) {
    if (stop) stop();
    stop = null; hold = null; touch(); L.clear();
    hit = ''; if (st === 'pour') { count = null; set({ dust: [] }); shape(true); }      // 还没落完就有结果了：直接摆好
    // 以服务器记下的为准（另一台手机先交了，就显示那一份）
    if (D.fits(r.stat, N, caps)) v = { hp: r.stat.hp, sta: r.stat.sta, luck: r.stat.luck };
    st = 'done'; draw(); set({ sent: false, gone: true, ready: false, knobOn: false, grab: -1 });
    if (dust) dust.leave(); if (p.reduced) io.paint(null);
    cue('pet', 'say', '', { ms: 0 }); cue('pet', 'act', 'poke', 900); cue('pet', 'hop', 1);
    L.later(260, () => { rest(); flush(); io.done({ hp: v.hp, sta: v.sta, luck: v.luck }); });
  }

  /* 拨到哪报出去：松一次手报一次，再进来（关掉小程序也一样）还在那儿 */
  function keep() { if (told === v) return; told = v; io.act('keep', { part: 'points', state: { at: key.split(':').slice(0, 2).join(':'), hp: v.hp, sta: v.sta, luck: v.luck } }); }

  /* 按了返回：拨到哪先报出去，手上的都停，数字、图形、按钮往下退掉（样式 .is-back）。已经交出去的不再交 */
  function quit() {
    if (st === 'back') return;
    if (v && /^(pour|free|sent)$/.test(st)) keep();
    st = 'back'; hold = stop = null; L.clear(); handoff.reset(); if (raf) clock.caf(raf); raf = 0;
    set({ back: true, grab: -1, hot: false, dust: [] });
    L.later(p.reduced ? FADE : BACK, () => { rest(); set({ on: false }); }, true);
  }

  return {
    get state() { return st; }, get value() { return v && Object.assign({}, v); }, get ui() { return ui; }, get busy() { return L.busy; }, get dust() { return dust; },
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
      if (r.phase === 'POINTS') { if (id !== key) { L.clear(); key = id; begin(r); } else if (dust && st !== 'pour' && (was.W !== p.W || was.H !== p.H || was.light !== p.light || was.look !== p.look)) { hold = null; lay = D.layout(N, W); set({ w: lay.w, ...room(), grab: -1 }); shape(true); draw(); io.paint(dust); } }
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
      hold = { j, v, off: Math.abs(x - q[j]) < 26 ? x - q[j] : 0 };
      set({ grab: j }); pull(x); flush();
    },
    move(x) { if (hold && st === 'free') { pull(x); flush(); } },
    up() { if (!hold) return; const was = hold.v; hold = null; set({ grab: -1 }); if (st === 'free' && v !== was) keep(); draw(); flush(); },
    add(k) { if (st === 'pour') return hurry(); if (st !== 'free' || !D.KS.includes(k)) return; touch(); if (change(D.add(v, k, caps))) keep(); draw(); flush(); },
    go() { if (st === 'pour') return hurry(); if (st !== 'free' || !ui.ready) return; send(); flush(); },
    hurry,
    /** 页面知道这次没交上去（断网、报错）：马上让玩家能再点，不用等满八秒 */
    fail() { if (st === 'sent') { if (stop) stop(); stop = null; again(); flush(); } },
    /** 画布晚到、换了一块：把现在的样子再画一遍 */
    repaint() { if (dust) io.paint(dust); },
    stop() { L.clear(); rest(); st = ''; key = ''; seen = 0; hold = stop = null; count = walk = null; ui = {}; set({ back: false, grab: -1, on: false, cells: [], cols: [], sent: false, ready: false, gone: false, hot: false, dust: [] }); flush(); },
    free() { L.free(); rest(); st = 'free!'; },
  };
}

module.exports = { createPoints, WAIT, BOX };
