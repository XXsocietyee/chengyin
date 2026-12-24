// 开局这一屏：两行大字 → 掷完以后，宠物把线索推过来 / 收回去 / 分你几点光。
// 只演，不判断：赢没赢、补几点、有没有线索，全看服务器给的那一份。
const { createLine } = require('./line.js');
const { createView, back, clearOf, restGeo } = require('./view.js');
const { read } = require('./fields.js');
const { line } = require('./say.js');
const { path } = require('./path.js');
const { createNudge } = require('../../../core/nudge.js');
const handoff = require('./handoff.js');
const touched = require('./touched.js');
const { lines: wrap } = require('../../run-duel/engine/bubble.js');
const { home, BACK, FADE, keep } = require('../../run-duel/engine/ease.js');

const ease = u => u * u * (3 - 2 * u);
const n2 = n => Math.round(n * 100) / 100;
const px = n => (Math.round(n * 100) / 100) + 'px';
const TILT = 63, READ = 1200;   // READ：两行大字出齐以后留多久，再让位给「摇一摇手机」（run-duel/engine/guide.js）

/** 大字多大：按最长那一行撑满，最大 34 */
function leadSize(lines, W) {
  const n = Math.max(1, ...lines.map(l => [...l].length));
  return Math.max(20, Math.min(34, Math.floor((W - 48) / n)));
}
/** 纸条的字：两行以内 21，长了往下收 */
function clueSize(t) { const n = [...t].length; return n <= 30 ? 21 : n <= 60 ? 18 : 16; }

/** 纸条断成几行：和气泡、大字同一套规则 */
const balance = (t, size, W) => wrap(t, (Math.min(334, W - 48) - 44) / size).join('\n');

/**
 * io: {ui(patch), cue(who, do, args), feel(name), done(detail), measure(fn({w, h}))}
 */
function createOpen(o) {
  const { clock, io } = o;
  let p = { look: 'stardust', data: {} }, view = null, played = '', seen = 0, st = '', bag = null, nid = 1, sid = '', nudge = null, undo = null;
  const L = createLine(clock, () => !!p.reduced);
  let ui = {}, patch = null;
  const set = q => { Object.assign(ui, q); patch = Object.assign(patch || {}, q); };
  const flush = () => { if (patch) { const q = patch; patch = null; io.ui(q); } };
  L.frame(flush);

  const cue = (who, act, ...args) => io.cue(who, act, args);
  const geo = () => { const g = p.geo || {}, r = restGeo(view); return { die: g.die || r.die, rival: g.rival || r.rival, pet: g.pet || r.pet }; };
  const words = (k, n) => line(k, p.data, { pet: p.pet, petName: p.petName, n });
  const say = (k, ms, n) => cue('pet', 'say', words(k, n), { ms });
  const done = d => { flush(); io.done(d); };
  const calm = () => { if (nudge) nudge.free(); nudge = null; };

  function lead(r) {
    const text = (p.data && p.data.lead) || r.lead || words('lead');
    let lines = text.split('\n').map(s => s.trim()).filter(Boolean), i = 0;
    st = 'lead';
    const size = leadSize(lines, view.W); lines = wrap(lines.join('\n'), (view.W - 48) / size); const c = clearOf(view, view.near, view.H - (p.safe || 0) - (view.H < 620 ? 26 : 44) - 42 - lines.length * size * 0.62);
    if (c) cue('cam', 'to', { dz: -c, dx: 0 });      // 矮屏：镜头退一点，大字不压骰子
    set({ mode: 'lead', low: view.H < 620, bye: false, leadText: lines.join('，'), leadSize: size,
      lead: lines.map((l, j) => ({ id: j, all: lines.join('，'), chars: [...l].map((t, k) => ({ id: i++, t, ms: Math.round(450 + (k + j * 5) * 42) })) })) });
    const full = p.reduced ? 900 : Math.max(0, ...ui.lead.map(l => l.chars.length ? l.chars[l.chars.length - 1].ms + 960 : 0));
    L.later(full + READ, () => { if (st === 'lead') bye(() => cue('guide', 'open')); }, true);
  }
  function bye(then) {
    if (st !== 'lead') return;
    st = 'roll';
    set({ bye: true });
    L.later(200, () => { if (st === 'roll') set({ mode: '', lead: [] }); if (then) then(); });
  }

  /* ---------- 掷完以后 ---------- */
  function after(r) {
    const s = r.start, key = r.id + ':' + s.n;
    if (played === key) return;                    // 同一份回执来两次，第二次不再演
    played = key;
    L.clear(); calm();
    undo = null; set({ mode: '', lead: [], bye: false, sparks: [], trails: [], hot: false });
    if (s.ok && r.clue) return clue(r);
    if (s.extra > 0) return share(r);
    const hasClue = !(p.data && p.data.hasClue === false);
    if (!s.ok && hasClue) return tuck(r);
    if (!s.ok) say('none', 1500);
    st = 'pass';
    L.later(s.ok ? 120 : 700, () => { st = 'done'; done({ clue: false }); });
  }

  /* 赢了：不情愿地把纸条从自己脚边推过来。走两步，停下来舍不得，再走两步，最后一把推到你手里 */
  function clue(r) {
    st = 'clue';
    const size = clueSize(r.clue), text = balance(r.clue, size, view.W), W = Math.min(334, view.W - 48);
    let H = 44 + size * 1.6 * text.split('\n').reduce((n, t) => n + Math.max(1, Math.ceil([...t].length / Math.floor((W - 44) / size))), 0), late = null;
    set({ mode: 'clue', paper: { text, size, css: 'visibility:hidden', mine: false }, btn: '', hot: false });
    flush();
    // 高度先按字数算着就开演，不等量；量出来不一样再挪
    io.measure(box => { if (box && box.h && Math.abs(box.h - H) > 1) { H = box.h; if (late) late(); } });
    // 下一格再起步：这一刻外面给的 geo 还是上一步的，宠物和骰子已经不在那儿了
    L.later(0, () => {
      if (st !== 'clue') return;
      const mx = view.W / 2, safe = p.safe || 0, g = geo(), eye = (p.geo && p.geo.cam) || { dz: 0, dx: 0 }, off = q => ({ d: q.d + eye.dz, x: q.x + eye.dx }), die = off(view.die(g.die));      // 镜头刚把骰子带回来过：都换成从原来的地方算
      let endY = 0, cz = 0, pan = 0, trip = null;
      const fit = () => { endY = view.H - 106 - safe - H / 2; cz = back(view, die.d, endY - H / 2, 4); };
      fit();
      const paper = q => set({ paper: Object.assign({}, ui.paper, q) });
      const at = (dy, rot, tail) => `transform:translate(${px(mx)},${px(endY + dy)}) translate(-50%,-50%) rotate(${rot}deg)${tail || ''}`;
      const offer = () => { st = 'read'; paper({ mine: true }); set({ btn: words('clue') }); };
      const ready = () => {
        if (st === 'clue') offer();
        paper({ css: at(0, -1.2) });
        // 纸条自己往背包那边探一下，按钮跟着亮一下。最多两次
        let shown = 0;
        nudge = createNudge({
          clock, reduced: !!p.reduced,
          play: u => { if (st !== 'read') return; set({ hot: u > 0 }); paper({ css: at(Math.sin(u * Math.PI) * 9, -1.2) }); if (!u && ++shown >= 2) nudge.done(); flush(); },
          still: on => { if (st === 'read') { set({ hot: on }); flush(); } },
        });
        nudge.start();
      };
      bag = () => {
        if (st !== 'read') return;
        st = 'stow'; bag = undo = null;
        L.clear(); calm();
        io.feel('clue');
        const clean = { mode: '', paper: null, btn: '', hot: false }, id = r.id + ':' + r.start.n, q = { x: Math.round(mx * 100) / 100, y: endY };
        const end = () => { L.clear(); st = 'done'; if (trip) handoff.leave(id, trip.now || { d: trip.d, x: trip.clear(trip.d, trip.x) }); set(clean); done({ clue: true }); };
        if (p.reduced) return end();
        // 先收走，骰子才碎：按钮马上没，纸掉完了才说演完
        if (trip) { trip.wait = Math.max(0, trip.due - clock.now()); handoff.stroll(L, cue, trip); }
        set({ btn: '', hot: false });
        L.tween(handoff.FALL, u => paper({ css: handoff.fall(q, u) }), end);
      };
      const look = x => { const dx = pan = keep(view.W, view.f, die.d, die.x, -cz, x); cue('cam', 'to', { dz: -cz, dx }); };
      late = () => { const z = cz; fit(); if (z !== cz) look(pan); if (st === 'read') { paper({ css: at(0, -1.2) }); flush(); } };
      if (p.reduced) { look(0); io.feel('clue'); say('give', 1300); cue('pet', 'act', 'sad'); return ready(); }

      /* 纸条总从左边推过来，它自己那颗在右边，谁也不挡谁。骰子太靠左、过不去，镜头就往左挪一点 */
      const f = view.f, foot = off(view.feet(g.pet)), D1 = view.home.d - 12, R = 1.63;
      const gap = z => 3.2 * f / (z + cz) + R * 1.2 * f / (die.d + cz) + 10;
      const k1 = f / (D1 - 3.2 + cz), dx = Math.max(mx + die.x * f / (die.d + cz), gap(D1 - 3.2) + 2.7 * k1);
      look(Math.min(0, die.x - (dx - mx) * (die.d + cz) / f));
      const side = (z, s) => Math.min(s, (dx - gap(z) - mx) * (z + cz) / f + pan), X1 = side(D1 - 3.2, 9) + 0.5;
      /* 宠物不许走到自己那颗前面挡住它 */
      const rv = view.rival, clear = (d, x) => { if (d > rv.d + 2) return x; const k = Math.min(1, (rv.d + 2 - d) / 2), m = pan + (d + cz) * (rv.x - rv.r - 0.4 - pan) / (rv.d + cz) - 6.6; return x > m ? x + (m - x) * k : x; };
      let d = foot.d, sx = foot.x, push = 0;
      const lay = () => {
        const q = view.proj(d - 3.2, side(d - 3.2, sx - 0.5), 0, { dz: -cz, dx: pan }), s = q.k * 6.4 / W, u = push;
        const cx = q.x + (mx - q.x) * u * u, cy = q.y + (endY - q.y) * u, k = s + (1 - s) * u * u;
        paper({ css: `transform:translate(${px(cx)},${px(cy)}) translate(-50%,-50%) perspective(900px) rotateX(${(TILT * (1 - u)).toFixed(2)}deg) rotate(${(-7 * (1 - u) - 1.2 * u).toFixed(2)}deg) scale(${k.toFixed(4)})` });
      };
      undo = () => { const from = push; return e => { push = from * (1 - e); lay(); }; };      // 按了返回：从现在这儿原路缩回它脚边
      const walk = (d0, x0, ms, fn) => {
        const a = d, b = sx; let n = 0;
        cue('pet', 'act', 'walkf');
        L.tween(ms, u => {
          const k = 1 - Math.pow(1 - u, 1.4);
          d = a + (d0 - a) * k; sx = b + (x0 - b) * k;
          cue('pet', 'place', { d, x: clear(d, sx) });
          lay();
          if (u * 4 > n) { n++; cue('pet', 'squash', -1.7); }
        }, fn);
      };
      lay();
      walk(D1 + 6.5, (sx + X1) / 2, 350, () => {
        cue('pet', 'pose', 'walkr', 1); cue('pet', 'lean', 2.4);   // 停下来，侧过身，舍不得
        L.later(170, () => walk(D1, X1, 270, () => {
          cue('pet', 'act', 'sad', 260); say('give', 1300);
          L.later(110, () => {
            cue('pet', 'act', 'poke', 900); cue('pet', 'squash', -5); io.feel('clue');
            trip = { d, x: sx, to: view.home, clear, due: clock.now() + 340 + 620, u: 0 };
            // 推到四分之三已经到手边了（还差几个像素），按钮这时候就给，不让手干等
            L.tween(340, u => { push = Math.min(0.999, 1 - Math.pow(1 - u, 2.6)); lay(); if (u >= 0.75 && st === 'clue') offer(); }, () => {
              ready(); L.calm();
              // 推完它自己走回去；玩家不用等，点了「收进背包」也照样走完
              trip.wait = 620; handoff.stroll(L, cue, trip);
            });
          });
        }));
      });
    });
  }

  /* 输了：它把那张纸举到你眼前，再塞回屁股底下。东西还在它那儿，路上还能赢回来 */
  function tuck(r) {
    st = 'tuck';
    say('keep', p.reduced ? 1400 : 1900);
    if (p.reduced) { io.feel('clue'); return L.later(120, () => { st = 'done'; done({ clue: false }); }); }
    cue('pet', 'act', 'talk', 900);
    L.later(0, () => wave(r));      // 下一格再摆纸：这一刻外面给的 geo 还是上一步的，宠物已经不在那儿了
  }
  function wave(r) {
    const foot = view.feet(geo().pet);
    cue('pet', 'hop', 1);
    /* a、b：左边、右边各被身子吃掉几成 */
    const card = (d, x, y, rot, s, a, b) => {
      const q = view.proj(foot.d + d, foot.x + x, y), w = 4.6 * q.k, l = w * (a || 0), wide = Math.max(0, w * (1 - (b || 0)) - l);
      return { w: n2(w), h: n2(3.2 * q.k), l: n2(l), wide: n2(wide), line: n2(Math.max(1, 0.07 * q.k)), mid: n2(w / 2 - l), css: `transform:translate(${px(q.x)},${px(q.y)}) translate(-50%,-50%) rotate(${(-rot * 57.3).toFixed(2)}deg) scale(${s.toFixed(3)})` };
    };
    const put = (...a) => set({ mode: 'tuck', paper: card(...a) });
    // 塞到身子后面：原型是真的插进身子里，两三格之内从左边吃到只剩一角，再全没。普通视图挡不住，就照样把纸裁窄，不淡
    const stow = u => { const k = ease(u), c = Math.max(0, Math.min(1, (k - 0.36) / 0.18)); return card(-1.2 + 2.6 * k, -4.9 + 4.7 * k, 6.4 - 5 * k, k * 1.1, 1 - 0.35 * k, c * 0.7, c * 0.3); };
    L.tween(520, u => { const k = 1 - Math.pow(1 - Math.min(1, u * 1.6), 3); put(-1.2, -4.9, 5 + 1.4 * k, 0.16 * (1 - k), Math.max(0.01, Math.min(1, u * 5))); }, () => {   // 举到眼前停住，不来回晃
      cue('pet', 'act', 'sniff', 500);
      // 塞完、坐扁了，才分点；扬起的尘交给 run-points 接着散，没人接就自己散完
      L.tween(handoff.STOW, u => set({ paper: stow(u) }), () => {
        const id = r.id + ':' + r.start.n, q = view.proj(foot.d, foot.x, 0), at = { x: q.x, y: q.y, k: q.k };
        st = 'done'; set({ paper: null }); handoff.sit(cue, io.feel);
        handoff.give({ key: id, at, taken: () => { if (st !== 'done') return; L.clear(); set({ mode: '', dust: [] }); flush(); } });
        handoff.drift(L, at, 0, d => set(d.length ? { dust: d } : { mode: '', dust: d }));
        done({ clue: false });
      });
    });
  }

  /* 太少了走不动：从它那颗里分几点光给你，它的暗下去，你的数字涨上来 */
  function share(r) {
    const k = r.start.extra;
    st = 'share';
    set({ mode: 'share', sparks: [], trails: [] });
    say('share', 1900, k); cue('pet', 'act', 'poke', 1000);
    let a = null;
    L.later(0, () => { a = geo().rival; });      // 晚一格再看：这一刻外面给的 geo 还是上一步的
    let n = r.start.base - k, left = k;
    const P = path(p.look);
    for (let i = 0; i < k; i++) L.later(260 + i * 130, () => {
      const id = nid++; let j = 0;
      cue('pet', 'squash', -2.4); cue('rival', 'heat', 0.8 - 0.5 * (i + 1) / k);
      const q = geo().die, dx = q.x - a.x, dy = q.y - a.y;      // 镜头还在往回收，骰子还在动：出发那一刻再看它在哪
      L.tween(300, u => {
        const m = P(u, dx, dy), s = 1 + Math.sin(u * Math.PI) * 0.22 - 0.5 * u * u * u, css = `transform:translate(${px(a.x + m[0])},${px(a.y + m[1])}) rotate(${m[2].toFixed(1)}deg) scale(${s.toFixed(3)})`;
        set({ sparks: ui.sparks.filter(e => e.id !== id).concat({ id, css }) });
        if (u * 7 > j && u < 0.9 && !p.reduced) { j++; const t = nid++; set({ trails: ui.trails.concat({ id: t, css: `left:${px(a.x + m[0])};top:${px(a.y + m[1])}` }) }); L.later(320, () => set({ trails: ui.trails.filter(e => e.id !== t) })); }
      }, () => {
        set({ sparks: ui.sparks.filter(e => e.id !== id) });
        n++; left--;
        cue('die', 'face', String(n), { ms: 90 }); cue('die', 'heat', 1); io.feel('tick');
        if (!left) L.later(260, () => { st = 'done'; set({ mode: '', sparks: [], trails: [] }); done({ clue: false }); });
      });
    });
  }

  /* 按了返回：手上的都停，只收一次。纸条原路缩回去，大字、按钮往下退掉（样式 .is-back），收完什么都不留 */
  function quit() {
    if (st === 'back') return;
    const go = undo && undo(); st = 'back'; bag = undo = null; L.clear(); calm(); handoff.reset();
    set({ back: true, sparks: [], trails: [], dust: [], hot: false });
    if (go && !p.reduced) L.tween(BACK, u => go(home(u)));
    L.later(p.reduced ? FADE : BACK, () => set({ mode: '', lead: [], paper: null, btn: '' }), true);
  }

  const deaf = touched.on(() => { if (st === 'lead') { bye(() => cue('guide', 'open')); flush(); } });
  return {
    get state() { return st; },
    get ui() { return ui; },
    get busy() { return L.busy; },
    /** 外面的属性变了就整份交进来，重复交没有副作用 */
    update(props) {
      const was = p; p = Object.assign({}, p, props);
      const W = p.W || 390, H = p.H || 844;
      if (!view || view.W !== W || view.H !== H || was.geo !== p.geo) view = createView({ W, H, view: p.geo && p.geo.view });
      const r = read(p.run);
      if (!r.on) { if (st) this.stop(); return flush(); }
      if (!p.show) { if (st && st !== 'done') this.stop(); return flush(); }
      if (p.data && p.data.back) { quit(); return flush(); }
      if (st === 'back') this.stop();                           // 没拆就又打开了：从头来
      if (r.ver < seen && r.id === sid) return flush();        // 迟到的旧状态，丢掉
      seen = r.ver; sid = r.id;
      const step = (p.data && p.data.step) || (r.phase === 'START' ? 'lead' : r.start ? 'after' : '');
      if (step === 'lead') { if (!st || (st === 'done' && r.phase === 'START')) lead(r); }
      else if (step === 'roll') { if (st === 'lead') bye(); }
      else if (step === 'after' && r.start) { if (r.phase === 'POINTS' || !r.phase) after(r); }
      flush();
    },
    /** 收下线索：点按钮、点纸条都算 */
    keep() { if (bag) bag(); flush(); },
    /** 点一下快进：还在演就赶到下一个落点 */
    hurry() { if (/^(clue|stow|share|tuck)$/.test(st)) L.hurry(); },
    stop() { L.clear(); calm(); st = ''; bag = undo = null; played = ''; seen = 0; ui = {}; set({ back: false, mode: '', lead: [], bye: false, paper: null, dust: [], sparks: [], trails: [], btn: '', hot: false }); flush(); },
    free() { deaf(); L.free(); calm(); bag = undo = null; st = 'free'; },
  };
}

module.exports = { createOpen, leadSize, clueSize, balance };
