/* run-pet 的全部行为，不碰 wx。index.js 只管画布、setData 和手指。
   所有等待都走自己的钟：页面隐藏时钟停住，回来接着走；收场时一起清掉，不留定时器和悬着的 Promise。 */
const { createActor } = require('./actor.js');
const { createMover } = require('./mover.js');
const { createBody, bezier } = require('./body.js');
const { createLines } = require('./pets.js');
const { petLine } = require('../../core/pet.js');
const { layout, web } = require('./bubble.js'), { read } = require('../../core/lines.js');
const { createTurns } = require('./turns.js');
const { FADE } = require('./clips.js');
const { boxOf } = require('./painter.js');
const { sizeOf } = require('./pets.js');
const { toScreen, toGround } = require('./space.js');

/* 原型里它的格子是 150×159；画布四周多留一点，跳起来、歪一下都不出边 */
const CELL = { w: 150, h: 159 }, TALL = 330 * 159 / 508, LIFT = 38 * 159 / 508;
const BOX = { w: 198, h: 205, x: 99, y: 191 };
const EASE = { linear: [0, 0, 1, 1], up: [.2, 1.2, .4, 1], glide: [.3, .9, .4, 1], down: [.5, 0, .8, .6], tuck: [.3, 1.2, .4, 1], walk: [.35, 0, .3, 1] };
const glide = (ms, ease) => `transform ${Math.round(ms)}ms cubic-bezier(${EASE[ease].join(',')})`;   // 身子和气泡走同一段
const FN = Object.keys(EASE).reduce((o, k) => { o[k] = k === 'linear' ? u => u : bezier(...EASE[k]); return o; }, {});
const SLEEP = 22000, PAINT = 34, LATE = 1500, AGAIN = 5000;
const jump = up => [{ at: 0 }, { at: .16, sx: 1.08, sy: .9 }, { at: .48, up: up / TALL, sx: .95, sy: 1.06 }, { at: .82, sx: 1.07, sy: .92 }, { at: 1 }];

function createClock(base) {
  let off = 0, held = null;
  return { now: () => (held == null ? base() - off : held), pause() { if (held == null) held = base() - off; }, resume() { if (held != null) { off = base() - held; held = null; } }, get paused() { return held != null; } };
}

/* o: { base 毫秒钟, sheets(clock)→取图, W, H, pet, mode, reduced, data, onView(patch), emit(name, detail) } */
/* 没说灯是什么颜色，就是白的 */
const LIGHT = '#ffffff';
/* 拽一下：整段先慢后快再慢，中间几格匀着走，和网页 animate(…, {easing:'ease-in-out'}) 一样 */
const SWAY = bezier(.42, 0, .58, 1);
function tugAt(g, t) {
  const u = (t - g.t) / g.ms; if (!(u > 0 && u < 1)) return 0;
  const e = SWAY(u) * (g.x.length - 1), i = Math.min(g.x.length - 2, Math.floor(e)); return g.x[i] + (g.x[i + 1] - g.x[i]) * (e - i);
}
function createPet(o) {
  const clock = createClock(o.base || Date.now), now = clock.now, sheets = o.sheets ? o.sheets(now) : null, turns = sheets ? createTurns({ sheets }) : null;
  const actor = createActor({ clock: now, sheets, idleFirst: o.mode === 'corner', reduced: o.reduced, fade: o.mode === 'ball' ? 0 : undefined }), body = createBody({ clock: now, reduced: o.reduced });
  const line = createLines(o.pet), quiz = o.mode === 'quiz', data = o.data || {};
  let W = o.W, H = o.H, reduced = !!o.reduced, tucked = !!data.tucked, away = quiz, used = now();
  let jobs = [], wait = {}, P = null, tw = null, scene = '', bub = null, onTap = null, nudge = 0, spin = null, tug = null, tint = { dark: 0, rim: 0, color: LIGHT };

  /* ---- 钟 ---- */
  const after = (tag, ms, fn) => { jobs.push({ tag, t: now() + ms, fn }); };
  const cancel = tag => { jobs = jobs.filter(j => j.tag !== tag); };
  const settle = (k, v) => { const f = wait[k]; if (f) { delete wait[k]; f(v); } };
  const promise = k => { settle(k, false); return new Promise(r => { wait[k] = r; }); };
  /* 图到了再开演，最多等一会儿 */
  const ready = (tag, name, fn) => { const t = now() + LATE, look = () => (!sheets || sheets.ready(name) || sheets.failed(name) || now() >= t ? fn() : after(tag, 30, look)); look(); };

  /* ---- 站位：脚下的点 x y、倍数 s、歪 r ---- */
  const seat = (right, bottom, s) => ({ x: W - right - CELL.w * (1 - .88) * (1 - s) - CELL.w * s / 2, y: H - bottom - LIFT * s, s, r: 0 });
  const shift = (p, dx, dy) => ({ ...p, x: p.x + dx * p.s, y: p.y + dy * p.s });
  /* 恢复球那一场站大一点：格子 160 宽，离右 8，离底 18（网页 run.css 的 .bb__p） */
  const home = () => (o.mode === 'ball' ? seat(9.2, 18, 16 / 15) : o.storyCard ? seat(6, 22, 104 / CELL.w) : seat(-6, 10, .9));
  /* 收起来：往右推 92，绕右下角歪 16 度，露半个头 */
  function tuckSeat() {
    const p = home(), a = -16 * Math.PI / 180, fx = -CELL.w * .38 * p.s, fy = -LIFT * p.s;
    return { ...p, x: p.x - fx + fx * Math.cos(a) - fy * Math.sin(a) + 92, y: p.y - fy + fx * Math.sin(a) + fy * Math.cos(a), r: -16 };
  }
  const floor = () => { const h = home(); return { w: W, h: H, hor: h.y - 150, foot: h.y, tall: TALL * h.s }; };
  const ground = q => { const g = toScreen(floor(), q); return { x: g.x, y: g.y, s: g.tall / TALL, r: 0 }; };
  function where() {
    if (!tw) return P; const u = (now() - tw.t) / tw.ms; if (u >= 1) { tw = null; return P; }
    const e = FN[tw.ease](u), m = k => tw.from[k] + (P[k] - tw.from[k]) * e; return { x: m('x'), y: m('y'), s: m('s'), r: m('r') };
  }
  /* 气泡跟着宠物滑：先摆到宠物现在的地方（差 from-to 那么多），再和它用同样的时间、同样的快慢一起到位 */
  const ride = (from, to, ms, ease) => o.onView({ ride: from ? `transform:translate(${+(from.x - to.x).toFixed(2)}px,${+(from.y - to.y).toFixed(2)}px);transition:none` : `transform:translate(0px,0px);transition:${glide(ms, ease)}` });
  function go(p, ms, ease) {
    const from = P && where(), n = v => +v.toFixed(2); P = p; tw = ms && !reduced && from ? { from, t: now(), ms, ease } : null;
    o.onView({ move: `transform:translate(${n(p.x)}px,${n(p.y)}px) rotate(${n(p.r)}deg) scale(${+p.s.toFixed(4)});transition:${tw ? glide(ms, ease) : 'none'}` });
  }

  /* ---- 气泡 ---- */
  const put1 = text => { const p = bub.at || P; return quiz && bub.place !== 'low' ? web(text, bub.box, { x: p.x, y: p.y, s: p.s, W, H, safe: o.safe, act: bub.tap }) : layout(text, { x: p.x, y: p.y, tall: TALL * p.s, W, H, place: bub.place, inline: o.inline, card: o.storyCard, box: bub.box, size: sizeOf(o.pet) }); };
  function lay() {
    if (!bub) return; const b = put1(bub.text), side = b.pr != null;
    const cut = b.rest && !bub.rest; bub.text = b.text; bub.rest = b.rest + bub.rest; bub.act = actor.want;
    o.onView({ line: b.text, lines: b.lines, continued: !!bub.rest, bubbleHigh: b.bottom + b.h, say: `${b.right == null ? `left:${b.left}` : `right:${b.right}`}px;${b.top == null ? `bottom:${b.bottom}` : `top:${b.top}`}px;min-width:${b.w}px;min-height:${b.h}px;font-size:${b.size}px;padding:${b.py}px ${side ? b.pr : b.px}px ${b.py}px ${b.px}px${side ? `;line-height:${b.lh};text-align:left;--rp-sink:${b.sink}px` : ''}`, tail: b.tail, tap: !!bub.tap, more: !!(bub.rest || bub.skip) });
    if (cut) hold();
  }
  /* 一句放不下的，前一句停够读完的时间再换，点一下提前换；最后一句才按原来的时间收 */
  function hold() { cancel('say'); after('say', bub.rest ? read(bub.text) : bub.ms, bub.rest ? turn : () => hush()); }
  /* 拆成几句的，前面几句一共多说多久 */
  const late = () => { let n = 0, r = bub.rest; if (r) n = read(bub.text); while (r) { const b = put1(r); r = b.rest; if (r) n += read(b.text); } return n; };
  function turn() { if (!bub || !bub.rest) return false; bub.text = bub.rest; bub.rest = ''; lay(); hold(); return true; }
  function hush(cut) { cancel('say'); cancel('nudge'); onTap = null; if (bub || cut) { bub = null; o.onView({ line: '', nudge: '', more: false, cut: !!cut }); } }
  function speak(text, ms, x) {
    hush(); if (text && tucked && !quiz && !away) glint(); if (!text || tucked || away) return 0; bub = { text: petLine(text, o.pet), rest: '', ms: ms || 2800, tap: !!(x && x.onTap), at: x && x.at, box: x && x.box, place: (x && x.place) || (quiz ? 'side' : 'head'), skip: x && x.onSkip }; onTap = (x && x.onTap) || null; lay(); hold(); return late();
  }
  /* 收着的时候有话说：不说，边上亮一下。离上一下不到六秒就算了 */
  let lit = -1e4;
  function glint() { if (now() - lit < 6000) return; lit = now(); o.onView({ lit: true }); if (!reduced) body.play(jump(5), 520); after('lit', 900, () => o.onView({ lit: false })); }
  /* 等着被点：自己先动一下，五秒没人点再动一下，就这两次；减弱动态时改成一圈不动的亮边 */
  function show(first) {
    let n = 0; const beat = () => { if (reduced) return o.onView({ nudge: 'still' }); nudge ^= 1; o.onView({ nudge: nudge ? 'a' : 'b' }); body.play(jump(8), 520); if (++n < 2) after('nudge', AGAIN, beat); };
    after('nudge', reduced ? 0 : first, beat);
  }

  /* ---- 原地转一圈（选图一次答对） ---- */
  const unspin = () => { if (spin) { if (spin.rest && !spin.back) actor.act('idle'); spin = null; } if (turns) turns.free(); };
  function whirl(t) {
    if (!spin) return actor.step(); const u = t - spin.t, L = spin.acts.length * spin.ms;
    if (u < L) { const a = actor.step(), s = turns.at(u, spin); if (!s.prev && a.name && u < FADE) { s.prev = { name: a.name, frame: a.frame, flip: a.flip }; s.mix = u / FADE; } else if (!spin.rest) { spin.rest = 1; actor.rest(); actor.warm(['idle']); } if (spin.rest) actor.step(); return s; }
    const l = { ...turns.at(L - 1, spin), prev: null, mix: 1 }; if (!spin.back) { actor.step(); if (!sheets.ready('idle') && !sheets.failed('idle') && u < L + LATE) return l; spin.back = t; actor.warm([]); actor.act('idle'); }
    const b = actor.step(), m = (t - spin.back) / FADE; if (m >= 1 || !b.name) { if (m >= 1) unspin(); return b.name ? b : l; } return { ...b, prev: { name: l.name, frame: l.frame, flip: l.flip }, mix: m };
  }

  function park() { away = true; scene = ''; actor.rest(); actor.warm(quiz && !tucked ? ['walk', 'sad'] : []); }
  /* 使劲拽：只动身子，气泡不动 */
  const pull = g => { if (g && g.x && g.x.length > 1 && !reduced) tug = { t: now() + (g.delay || 0), x: g.x, turn: g.turn || 0, ms: g.ms || 900 }; };
  function start() {
    if (quiz) { go(shift(seat(4, 0, .9), 0, 170), 0); park(); } else { go(tucked ? tuckSeat() : data.pos ? ground(data.pos) : home(), 0); actor.act('idle'); }
    o.onView({ tucked, line: '', nudge: '' });
  }
  /* 收住正在走的：停在走到的地方 */
  function halt() { cancel('move'); if (wait.move) { const p = where(); go(p, 0); if (/^walk/.test(actor.want || '')) actor.act('idle'); settle('move', false); } }
  const off = () => { unspin(); tug = null; jobs = []; settle('quiz', false); settle('move', false); hush(quiz); };

  /* ---- 做题 ---- */
  function good(x) {
    x = x || {}; const p = promise('quiz'), first = x.first !== false, t0 = now(), words = ok => (x.line == null ? line(ok) : x.line); cancel('quiz'); used = t0; unspin(); tug = null;
    if (tucked) { settle('quiz', false); return p; }
    hush(); body.reset();
    if (!quiz) { actor.act('cheer', 2800); after('quiz', 2800 + speak(words(first ? 'ok' : 'ok2')), () => settle('quiz', true)); return p; }
    const by = x.by == null ? .92 : x.by, low = by <= .7, sp = seat(x.right == null ? 4 : x.right, x.bottom == null ? (low ? 40 : 96 - by * 9) : x.bottom, by);
    const turning = !!(turns && first && x.turns && !reduced && !x.then), act = () => {
      const text = words(first ? 'ok' : 'ok2'), f = first && x.frames, th = x.then, hold = th ? Math.max(th.ms || 0, text ? 2200 : 0) : first ? 2600 : 2200;
      if (th) actor.act(th.act, th.ms); else if (first) {
        actor.act('cheer', 2600); if (f) body.play(f.list.map(k => ({ at: k[0], sx: k[1], sy: k[2], up: Math.abs(k[3] || 0) / TALL, e: k[4] || 'linear' })), f.ms); else body.play(jump(low ? 10 : 34), 520);
        after('quiz', Math.max(620, f ? f.ms : 0), () => body.play(jump(low ? 6 : 20), 520));
        if (turning) after('quiz', x.turns.at == null ? 1250 : x.turns.at, () => { if (turns.ready) spin = { t: now(), acts: x.turns.acts, ms: x.turns.ms || 105, cw: !!x.turns.cw }; else turns.free(); });
      } else if (text) { actor.act('talk', 1700); actor.warm(['idle']); }
      const more = text ? speak(text, hold, { place: low && !x.bub?.pad ? 'low' : 'side', box: x.bub }) : 0;
      after('quiz', hold + more, () => { actor.warm([]); settle('quiz', true); });
    };
    const run = () => ready('quiz', 'walk', () => { o.onView({ ride: '' });
      const far = Math.max(190 * by, W + TALL * by * .65 - sp.x), ms = (x.slow || 620) * far / (190 * by);
      away = false; scene = 'good'; actor.rest(); actor.warm([x.then ? x.then.act : first ? 'cheer' : 'talk']); const late = d => Math.max(d, x.at == null ? 0 : t0 + x.at - now());
      /* 量回复、等一帧都要时间：屏外那一截省掉，走进来的样子和到的时刻不变 */
      const cut = Math.min((x.late || 0) + now() - t0 + PAINT, ms * Math.max(0, 1 - (W + TALL * by * .65 - sp.x) / far));
      if (turning) turns.load(x.turns.acts); if (reduced) { go(sp, 0); return x.at ? after('quiz', late(0), act) : act(); }
      go({ ...sp, x: sp.x + far * (1 - cut / ms) }, 0); actor.act('walk', ms - cut + PAINT + 80);
      after('quiz', PAINT, () => go(sp, ms - cut, 'linear')); after('quiz', late(ms - cut + 20 + PAINT), act);
    });
    if (scene === 'bad' && !reduced) { go({ ...P, y: H + CELL.h * P.s }, 180, 'down'); after('quiz', 200, run); } else run();
    return p;
  }
  let retreat = null;
  function bad(x) {
    x = x || {}; const p = promise('quiz'); cancel('quiz'); used = now(); unspin(); tug = null;
    if (tucked || (x.hp != null && x.hp < 1)) { if (scene === 'bad') gone(); settle('quiz', false); return p; }
    /* 题目自己写了答错的话就先说它，看血那句先欠着，回到故事再说（mood.js）；只剩 1 时题目给的是通用的那句，由看血那句说 */
    const mute = x.line === '', text = x.hint ? x.line || line('hint') : !mute && o.mood && x.hp && (x.hp === 1 || !x.line) && o.mood(x.hp) || (x.hp === 1 ? line(o.mood ? 'bad' : 'one') : x.line || line('bad')), hold = x.hint ? 7000 : read(text) + 500;
    const say = () => { if (mute) { hush(); return 0; } const more = speak(text, x.hint ? hold - 300 : hold - 500, { at: up, box: x.bub, onTap: x.hint ? take : null, onSkip: x.hint ? null : () => { cancel('quiz'); back(); } }); if (x.hint) show(700); return more; };
    if (!quiz) { actor.act('sad', 2600); const ms = x.hint ? 6000 : 2800; const more = speak(mute ? '' : text, ms, x.hint ? { onTap: () => { o.emit('act', { type: 'pet.hint' }); cancel('quiz'); settle('quiz', true); } } : null); if (x.hint) show(700); after('quiz', ms + more, () => settle('quiz', true)); return p; }
    const by = x.by == null ? .9 : x.by, sp = seat(x.right == null ? 4 : x.right, x.bottom || 0, by), sl = x.slide || {}, side = sl.x || 0, face = H - (o.safe == null ? 0 : Math.max(o.safe, 28)) /* 没有安全区的矮屏也要露出脸 */ - 6 + TALL * by * sizeOf(o.pet).top * (x.hp === 1 ? .3 /* 剩一颗心：嘴和话框都在屏里 */ : .54), up0 = shift(sp, 0, sl.up == null ? 46 : sl.up), up = mute ? up0 : { ...up0, y: Math.min(up0.y, face) }, down = shift(sp, side, sl.down == null ? (side ? sl.up || 0 : 170) : sl.down), rise = sl.ms || 500, how = sl.ease || 'up';
    const back = retreat = () => { hush(); go(down, side ? 450 : 420, 'down'); scene = 'back'; after('quiz', reduced ? 0 : side ? 460 : 430, () => { park(); settle('quiz', true); }); };
    /* 点了提示：交出去，嗅两下，缩回去 */
    function take() { o.emit('act', { type: 'pet.hint' }); cancel('quiz'); actor.act('sniff', 1500); after('quiz', 1300, back); }
    after('quiz', reduced ? 0 : x.wait == null ? 520 : x.wait, () => ready('quiz', 'sad', () => {
      const here = scene === 'bad' || scene === 'back'; if (!here) { actor.rest(); go(down, 0); }
      away = false; scene = 'bad'; actor.warm(x.hint ? ['sniff'] : []); actor.act('sad', x.hint ? 7000 : 3200);
      if (here || reduced) { o.onView({ ride: '' }); go(up, rise, how); } else { if (!mute) ride(down, up); after('quiz', PAINT, () => { go(up, rise, how); if (!mute) ride(null, up, rise, how); }); }
      const more = say(); if (x.droop) actor.act('sad', (x.hint ? 7700 : hold + more + 500)); pull(x.tug); after('quiz', hold + more, back);
    }));
    return p;
  }
  /* 垂着头的时候题已经做对了：照原路缩回去 */
  function calm() { if (scene === 'bad' && retreat) { cancel('quiz'); retreat(); } }
  function gone() { off(); body.reset(); if (quiz) { go(shift(seat(4, 0, .9), 0, 170), 0); park(); } else if (!away) actor.act('idle'); }

  /* ---- 走、进、退 ---- */
  function to(q, x) {
    const p = promise('move'); cancel('move'); used = now(); if (tucked || away) { settle('move', false); return p; }
    const a = where(), g = toGround(floor(), a.x, a.y), goal = { x: q.x == null ? g.x : q.x, near: q.near == null ? g.near : q.near };
    if (reduced) { go(ground(goal), 0); lay(); settle('move', true); return p; }
    /* 整段路先走一遍算出要多久、朝哪边，画面交给系统的动画线程 */
    let t = 0; const m = createMover({ view: floor(), at: g, clock: () => t }); m.to(goal, x); let s = m.step(t); do { t += 16; s = m.step(t); } while (s.moving && t < 6000);
    if (t < 40) { go(ground(goal), 0); settle('move', true); return p; }
    actor.act(s.act, 0, { flip: s.flip }); go(a, 0); go(ground(goal), t, 'walk'); lay();
    after('move', t, () => { actor.act('idle'); settle('move', true); }); return p;
  }
  function put(q) {
    if (tucked) return; used = now(); const was = wait.move; cancel('move'); settle('move', false); if (was && /^walk/.test(actor.want || '')) actor.act('idle');
    const g = P && !away ? toGround(floor(), where().x, where().y) : { x: 0, near: 1 }; if (away) { away = false; actor.act('idle'); }
    go(ground({ x: q.x == null ? g.x : q.x, near: q.near == null ? g.near : q.near }), 0); lay();
  }
  const outside = (h, side, leave) => (side === 'left' ? { ...h, x: -TALL * h.s * .7 } : side === 'bottom' ? shift(h, 0, 170) : { ...h, x: Math.max(h.x + (leave ? 160 : 150) * h.s, W + TALL * h.s * .65) });
  const pace = (side, d, leave) => (side === 'bottom' ? (leave ? 420 : 500) : side === 'left' ? Math.max(1400, Math.min(2200, d * 5)) : leave ? 1200 : 1400);
  function enter(x) {
    const side = (x && x.from) || 'right', p = promise('move'), h = quiz ? seat(4, 0, .9) : home(), a = outside(h, side), ms = pace(side, Math.abs(h.x - a.x)); cancel('move'); cancel('quiz'); settle('quiz', false); hush();
    if (tucked) { tucked = false; o.onView({ tucked, lit: false }); } used = now(); away = false; scene = 'in';
    const end = () => { if (quiz) actor.act('idle'); else { actor.act('poke', 1200); speak(line('on')); } o.emit('done', {}); settle('move', true); };
    if (reduced) { go(h, 0); end(); return p; }
    const how = side === 'left' ? 'walkr' : side === 'bottom' ? 'idle' : 'walk'; go(a, 0); actor.rest(); actor.act(how);
    ready('move', how, () => after('move', PAINT, () => { go(h, ms, side === 'bottom' ? 'up' : 'linear'); after('move', ms, end); })); return p;
  }
  function leave(x) {
    const side = (x && x.to) || 'right', p = promise('move'); cancel('move'); cancel('quiz'); settle('quiz', false); hush();
    const end = () => { park(); o.emit('done', {}); settle('move', true); }; if (away) { end(); return p; }
    const a = where(), b = outside(a, side, true), ms = pace(side, Math.abs(a.x - b.x), true); if (reduced) { go(b, 0); end(); return p; }
    if (side !== 'bottom') actor.act(side === 'left' ? 'walk' : 'walkr'); go(b, ms, side === 'bottom' ? 'down' : 'linear'); after('move', ms, end); return p;
  }
  function tuck(on) {
    on = !!on; if (quiz || on === tucked) return; halt(); cancel('quiz'); settle('quiz', false); hush(); used = now(); tucked = on; cancel('lit'); o.onView({ tucked, lit: false }); if (o.onTuck) o.onTuck(on);
    if (away) { away = false; actor.act('idle'); } go(on ? tuckSeat() : home(), 450, 'tuck');
  }

  /* ---- 手指 ---- */
  function wake() { const s = actor.want === 'sleep'; used = now(); if (s) { actor.act('idle'); speak(line('wake')); } return s; }
  function tap() {
    if (away) return; if (onTap || (bub && bub.rest)) return bubble();
    if (quiz) return; o.emit('feel', { name: 'tap' });
    if (tucked) { tuck(false); actor.act('poke', 1100); return speak(line('on')); }
    wake(); o.emit('act', { type: 'pet.tap' });
  }
  function bubble() { if (turn()) return; const s = bub && bub.skip; if (s) return s(); if (!onTap) return; const f = onTap; o.emit('feel', { name: 'tap' }); hush(); f(); }

  start();
  return {
    act(name, ms, x) { if (away) return; used = now(); unspin(); halt(); actor.act(name, ms, x); lay(); },
    pose(name, frame, x) { if (away) return; used = now(); unspin(); halt(); actor.pose(name, frame, x); lay(); },
    inline(value) { if (!!o.inline !== value) { o.inline = value; lay(); } },
    to, put, enter, leave, tuck, good, bad, calm, gone, hush, tap, bubble,
    at() { const p = where(), g = toGround(floor(), p.x, p.y); return { x: g.x, near: g.near }; },
    box() { const p = where(); return boxOf({ x: p.x, y: p.y, tall: TALL * p.s }, body.step().hop, sizeOf(o.pet)); },
    say(text, x) { used = now(); speak(text, x && x.ms, x && x.tap ? { onTap: () => o.emit('act', { type: 'pet.say.tap' }) } : null); },
    hop(n) { const up = 10 + Math.min(n == null ? 1 : n, 4) * 6; body.play([{ at: 0 }, { at: .18, sx: 1.06, sy: .92 }, { at: .5, up: up / TALL, sx: .96, sy: 1.05 }, { at: .82, sx: 1.05, sy: .94 }, { at: 1 }], 520); },
    shade(q) { const n = v => Math.max(0, Math.min(1, v || 0)); tint = { dark: n(q && q.dark), rim: n(q && q.rim), color: (q && q.color) || LIGHT }; },
    /* HP 只剩 1：坐低一点，抬眼看顶上那颗心（待机第 7 帧） */
    low(on) { body.low(on); actor.stare(on ? 7 : 0); },
    squash: v => body.squash(v), lean: v => body.lean(v),
    /* 每帧一次。返回给 painter 的东西；key 没变就不用画 */
    step() {
      for (let g = 0; g < 50; g++) { const t = now(); let k = -1; jobs.forEach((j, i) => { if (j.t <= t && (k < 0 || j.t < jobs[k].t)) k = i; }); if (k < 0) break; jobs.splice(k, 1)[0].fn(); }
      if (!quiz && !away && !tw && actor.want === 'idle' && !actor.posed && now() - used > SLEEP) actor.act('sleep');
      if (turns && (spin || actor.want === 'cheer')) turns.pull();
      const t = now(), turned = !!spin, st = whirl(t), b = body.step(), g = tug, sway = g ? tugAt(g, t) : 0; if (g && t >= g.t + g.ms) tug = null; if (sway) b.tug = { x: sway, r: sway * g.turn }; if (bub && bub.act !== actor.want) lay();
      return { st, body: b, tint, key: (turned ? [st.name, st.frame, st.flip, st.prev ? st.prev.name + st.mix.toFixed(2) : ''].join() : actor.key()) + '|' + [tint.dark, tint.rim, tint.color] + '|' + b.hop.toFixed(3) + [].concat(b.squash).map(v => v.toFixed(3)) + b.lean.toFixed(3) + sway.toFixed(2) };
    },
    resize(w, h) { if (w === W && h === H) return; const a = P, moving = wait.move; if (quiz && scene) { P = null; go({ ...a, x: a.x + w - W, y: a.y + h - H }, 0); W = w; H = h; } else { W = w; H = h; if (moving) halt(); if (quiz) go(shift(seat(4, 0, .9), 0, 170), 0); else if (!away) go(tucked ? tuckSeat() : data.pos ? ground(data.pos) : home(), 0); } lay(); },
    setReduced(v) { reduced = !!v; actor.setReduced(v); body.setReduced(v); if (v && P) go(P, 0); },
    pause() { clock.pause(); if (sheets) sheets.clear(); }, resume() { clock.resume(); },
    /* 停钟、放图、把没走完的都收掉；之后再调任何方法都重新来 */
    stop() { if (quiz) gone(); else { off(); go(where(), 0); if (/^walk/.test(actor.want || '')) actor.act('idle'); } clock.pause(); if (sheets) sheets.clear(); },
    sheets, actor,
    get pending() { return Object.keys(wait).length; }, get jobs() { return jobs.length; }, get free() { return Object.keys(wait).length || tw || spin || tug ? 0 : jobs.reduce((a, j) => Math.min(a, j.t - now()), 1e9); },   // 离下一件事还有多久
    get tucked() { return tucked; }, get away() { return away; }, get paused() { return clock.paused; }
  };
}
module.exports = { createPet, createClock, BOX, TALL };
