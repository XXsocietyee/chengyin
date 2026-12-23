/* run-pet 的全部行为，不碰 wx。index.js 只管画布、setData 和手指。
   所有等待都走自己的钟：页面隐藏时钟停住，回来接着走；收场时一起清掉，不留定时器和悬着的 Promise。 */
const { createActor } = require('./actor.js');
const { createMover } = require('./mover.js');
const { createBody, bezier } = require('./body.js');
const { createLines } = require('./pets.js');
const { petLine } = require('../../core/pet.js');
const { layout } = require('./bubble.js');
const { boxOf } = require('./painter.js');
const { sizeOf } = require('./pets.js');
const { toScreen, toGround } = require('./space.js');

/* 原型里它的格子是 150×159；画布四周多留一点，跳起来、歪一下都不出边 */
const CELL = { w: 150, h: 159 }, TALL = 330 * 159 / 508, LIFT = 38 * 159 / 508;
const BOX = { w: 198, h: 205, x: 99, y: 191 };
const EASE = { linear: [0, 0, 1, 1], up: [.2, 1.2, .4, 1], down: [.5, 0, .8, .6], tuck: [.3, 1.2, .4, 1], walk: [.35, 0, .3, 1] };
const FN = Object.keys(EASE).reduce((o, k) => { o[k] = k === 'linear' ? u => u : bezier(...EASE[k]); return o; }, {});
const SLEEP = 22000, PAINT = 34, LATE = 1500, AGAIN = 5000;
const jump = up => [{ at: 0 }, { at: .16, sx: 1.08, sy: .9 }, { at: .48, up: up / TALL, sx: .95, sy: 1.06 }, { at: .82, sx: 1.07, sy: .92 }, { at: 1 }];

function createClock(base) {
  let off = 0, held = null;
  return { now: () => (held == null ? base() - off : held), pause() { if (held == null) held = base() - off; }, resume() { if (held != null) { off = base() - held; held = null; } }, get paused() { return held != null; } };
}

/* o: { base 毫秒钟, sheets(clock)→取图, W, H, pet, mode, reduced, data, onView(patch), emit(name, detail) } */
function createPet(o) {
  const clock = createClock(o.base || Date.now), now = clock.now, sheets = o.sheets ? o.sheets(now) : null;
  const actor = createActor({ clock: now, sheets, reduced: o.reduced }), body = createBody({ clock: now, reduced: o.reduced });
  const line = createLines(o.pet), quiz = o.mode === 'quiz', data = o.data || {};
  let W = o.W, H = o.H, reduced = !!o.reduced, tucked = !!data.tucked, away = quiz, used = now();
  let jobs = [], wait = {}, P = null, tw = null, scene = '', bub = null, onTap = null, nudge = 0, tint = { dark: 0, rim: 0, color: '#ffffff' };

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
  const home = () => seat(-6, 10, .9);
  /* 收起来：往右推 92，绕右下角歪 16 度 */
  function tuckSeat() {
    const p = home(), a = -16 * Math.PI / 180, fx = -CELL.w * .38 * p.s, fy = -LIFT * p.s;
    return { ...p, x: p.x - fx + fx * Math.cos(a) - fy * Math.sin(a) + 92 * p.s, y: p.y - fy + fx * Math.sin(a) + fy * Math.cos(a), r: -16 };
  }
  const floor = () => { const h = home(); return { w: W, h: H, hor: h.y - 150, foot: h.y, tall: TALL * h.s }; };
  const ground = q => { const g = toScreen(floor(), q); return { x: g.x, y: g.y, s: g.tall / TALL, r: 0 }; };
  function where() {
    if (!tw) return P; const u = (now() - tw.t) / tw.ms; if (u >= 1) { tw = null; return P; }
    const e = FN[tw.ease](u), m = k => tw.from[k] + (P[k] - tw.from[k]) * e; return { x: m('x'), y: m('y'), s: m('s'), r: m('r') };
  }
  function go(p, ms, ease) {
    const from = P && where(), n = v => +v.toFixed(2); P = p; tw = ms && !reduced && from ? { from, t: now(), ms, ease } : null;
    o.onView({ move: `transform:translate(${n(p.x)}px,${n(p.y)}px) rotate(${n(p.r)}deg) scale(${+p.s.toFixed(4)});transition:${tw ? `transform ${Math.round(ms)}ms cubic-bezier(${EASE[ease].join(',')})` : 'none'}` });
  }

  /* ---- 气泡 ---- */
  function lay() {
    if (!bub) return; const p = bub.at || P, b = layout(bub.text, { x: p.x, y: p.y, tall: TALL * p.s, W, H, place: bub.place, act: actor.want });
    o.onView({ line: bub.text, lines: b.lines, say: `left:${b.left}px;bottom:${b.bottom}px;width:${b.w}px;height:${b.h}px;font-size:${b.size}px;padding-top:${b.py}px`, tail: b.tail, tap: !!bub.tap }); bub.act = actor.want;
  }
  function hush() { cancel('say'); cancel('nudge'); onTap = null; if (bub) { bub = null; o.onView({ line: '', nudge: '' }); } }
  function speak(text, ms, x) {
    hush(); if (!text || tucked || away) return; bub = { text: petLine(text, o.pet), tap: !!(x && x.onTap), at: x && x.at, place: (x && x.place) || (quiz ? 'side' : 'head') }; onTap = (x && x.onTap) || null; lay(); after('say', ms || 2800, hush);
  }
  /* 等着被点：自己先动一下，五秒没人点再动一下；减弱动态时改成一圈不动的亮边 */
  function show(first) {
    const beat = () => { if (reduced) return o.onView({ nudge: 'still' }); nudge ^= 1; o.onView({ nudge: nudge ? 'a' : 'b' }); body.play(jump(8), 520); after('nudge', AGAIN, beat); };
    after('nudge', reduced ? 0 : first, beat);
  }

  function park() { away = true; scene = ''; actor.rest(); actor.warm(quiz && !tucked ? ['walk', 'sad'] : []); }
  function start() {
    if (quiz) { go(shift(seat(4, 0, .9), 0, 170), 0); park(); } else { go(tucked ? tuckSeat() : data.pos ? ground(data.pos) : home(), 0); actor.act('idle'); }
    o.onView({ tucked, line: '', nudge: '' });
  }
  /* 收住正在走的：停在走到的地方 */
  function halt() { cancel('move'); if (wait.move) { const p = where(); go(p, 0); if (/^walk/.test(actor.want || '')) actor.act('idle'); settle('move', false); } }
  const off = () => { jobs = []; settle('quiz', false); settle('move', false); hush(); };

  /* ---- 做题 ---- */
  function good(x) {
    x = x || {}; const p = promise('quiz'), first = x.first !== false; cancel('quiz'); used = now();
    if (tucked) { settle('quiz', false); return p; }
    hush(); body.reset();
    if (!quiz) { actor.act('cheer', 2800); speak(x.line || line(first ? 'ok' : 'ok2')); after('quiz', 2800, () => settle('quiz', true)); return p; }
    const by = x.by == null ? .92 : x.by, low = by <= .7, sp = seat(x.right == null ? 4 : x.right, x.bottom == null ? (low ? 40 : 96 - by * 9) : x.bottom, by);
    const act = () => {
      if (first) { actor.act('cheer', 2600); body.play(jump(low ? 10 : 34), 520); after('quiz', 620, () => body.play(jump(low ? 6 : 20), 520)); } else actor.act('talk', 1700);
      speak(x.line || line(first ? 'ok' : 'ok2'), first ? 2600 : 2200, { place: low ? 'low' : 'side' });
      after('quiz', first ? 2600 : 2200, () => { actor.warm([]); settle('quiz', true); });
    };
    const run = () => ready('quiz', 'walk', () => {
      const far = Math.max(190 * by, W + TALL * by * .65 - sp.x), ms = 620 * far / (190 * by);
      away = false; scene = 'good'; actor.rest(); actor.warm([first ? 'cheer' : 'talk']); if (reduced) { go(sp, 0); return act(); }
      go({ ...sp, x: sp.x + far }, 0); actor.act('walk', ms + 80);
      after('quiz', PAINT, () => go(sp, ms, 'linear')); after('quiz', ms + 20 + PAINT, act);
    });
    if (scene === 'bad' && !reduced) { go({ ...P, y: H + CELL.h * P.s }, 180, 'down'); after('quiz', 200, run); } else run();
    return p;
  }
  function bad(x) {
    x = x || {}; const p = promise('quiz'); cancel('quiz'); used = now();
    if (tucked || (x.hp != null && x.hp < 1)) { if (scene === 'bad') gone(); settle('quiz', false); return p; }
    const text = x.line || (x.hint ? line('hint') : x.hp === 1 ? line('one') : line('bad')), hold = x.hint ? 7000 : 2700;
    const say = () => { speak(!x.hint && x.hp === 1 ? line('one') : text, x.hint ? hold - 300 : hold - 500, { at: up, onTap: x.hint ? take : null }); if (x.hint) show(700); };
    if (!quiz) { actor.act('sad', 2600); const ms = x.hint ? 6000 : 2800; speak(text, ms, x.hint ? { onTap: () => { o.emit('act', { type: 'pet.hint' }); cancel('quiz'); settle('quiz', true); } } : null); if (x.hint) show(700); after('quiz', ms, () => settle('quiz', true)); return p; }
    const by = x.by == null ? .9 : x.by, sp = seat(x.right == null ? 4 : x.right, x.bottom || 0, by), up = shift(sp, 0, 46), down = shift(sp, 0, 170);
    const back = () => { hush(); go(down, 420, 'down'); scene = 'back'; after('quiz', reduced ? 0 : 430, () => { park(); settle('quiz', true); }); };
    /* 点了提示：交出去，嗅两下，缩回去 */
    function take() { o.emit('act', { type: 'pet.hint' }); cancel('quiz'); actor.act('sniff', 1500); after('quiz', 1300, back); }
    after('quiz', reduced ? 0 : x.wait == null ? 520 : x.wait, () => ready('quiz', 'sad', () => {
      const here = scene === 'bad' || scene === 'back'; if (!here) { actor.rest(); go(down, 0); }
      away = false; scene = 'bad'; actor.warm(x.hint ? ['sniff'] : []); actor.act('sad', x.hint ? 7000 : 3200);
      if (here || reduced) go(up, 500, 'up'); else after('quiz', PAINT, () => go(up, 500, 'up'));
      say(); after('quiz', hold, back);
    }));
    return p;
  }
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
    if (tucked) { tucked = false; o.onView({ tucked }); } used = now(); away = false; scene = 'in';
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
    on = !!on; if (quiz || on === tucked) return; halt(); cancel('quiz'); settle('quiz', false); hush(); used = now(); tucked = on; o.onView({ tucked });
    if (away) { away = false; actor.act('idle'); } go(on ? tuckSeat() : home(), 450, 'tuck');
  }

  /* ---- 手指 ---- */
  function wake() { const s = actor.want === 'sleep'; used = now(); if (s) { actor.act('idle'); speak(line('wake')); } return s; }
  function tap() {
    if (away) return; if (onTap) return bubble();
    if (quiz) return; o.emit('feel', { name: 'tap' });
    if (tucked) { tuck(false); actor.act('poke', 1100); return speak(line('on')); }
    wake(); o.emit('act', { type: 'pet.tap' });
  }
  function bubble() { if (!onTap) return; const f = onTap; o.emit('feel', { name: 'tap' }); hush(); f(); }

  start();
  return {
    act(name, ms, x) { if (away) return; used = now(); halt(); actor.act(name, ms, x); lay(); },
    pose(name, frame, x) { if (away) return; used = now(); halt(); actor.pose(name, frame, x); lay(); },
    to, put, enter, leave, tuck, good, bad, gone, hush, tap, bubble,
    at() { const p = where(), g = toGround(floor(), p.x, p.y); return { x: g.x, near: g.near }; },
    box() { const p = where(); return boxOf({ x: p.x, y: p.y, tall: TALL * p.s }, body.step().hop, sizeOf(o.pet)); },
    say(text, x) { used = now(); speak(text, x && x.ms, x && x.tap ? { onTap: () => o.emit('act', { type: 'pet.say.tap' }) } : null); },
    hop(n) { const up = 10 + Math.min(n == null ? 1 : n, 4) * 6; body.play([{ at: 0 }, { at: .18, sx: 1.06, sy: .92 }, { at: .5, up: up / TALL, sx: .96, sy: 1.05 }, { at: .82, sx: 1.05, sy: .94 }, { at: 1 }], 520); },
    shade(q) { const n = v => Math.max(0, Math.min(1, v || 0)); tint = { dark: n(q && q.dark), rim: n(q && q.rim), color: (q && q.color) || '#ffffff' }; },
    squash: v => body.squash(v), lean: v => body.lean(v),
    /* 每帧一次。返回给 painter 的东西；key 没变就不用画 */
    step() {
      for (let g = 0; g < 50; g++) { const t = now(); let k = -1; jobs.forEach((j, i) => { if (j.t <= t && (k < 0 || j.t < jobs[k].t)) k = i; }); if (k < 0) break; jobs.splice(k, 1)[0].fn(); }
      if (!quiz && !away && !tw && actor.want === 'idle' && !actor.posed && now() - used > SLEEP) actor.act('sleep');
      const st = actor.step(), b = body.step(); if (bub && bub.act !== actor.want) lay();
      return { st, body: b, tint, key: actor.key() + '|' + [tint.dark, tint.rim, tint.color] + '|' + b.hop.toFixed(3) + [].concat(b.squash).map(v => v.toFixed(3)) + b.lean.toFixed(3) };
    },
    resize(w, h) { if (w === W && h === H) return; const a = P, moving = wait.move; if (quiz && scene) { P = null; go({ ...a, x: a.x + w - W, y: a.y + h - H }, 0); W = w; H = h; } else { W = w; H = h; if (moving) halt(); if (quiz) go(shift(seat(4, 0, .9), 0, 170), 0); else if (!away) go(tucked ? tuckSeat() : data.pos ? ground(data.pos) : home(), 0); } lay(); },
    setReduced(v) { reduced = !!v; actor.setReduced(v); body.setReduced(v); if (v && P) go(P, 0); },
    pause() { clock.pause(); if (sheets) sheets.clear(); }, resume() { clock.resume(); },
    /* 停钟、放图、把没走完的都收掉；之后再调任何方法都重新来 */
    stop() { if (quiz) gone(); else { off(); go(where(), 0); if (/^walk/.test(actor.want || '')) actor.act('idle'); } clock.pause(); if (sheets) sheets.clear(); },
    sheets, actor,
    get pending() { return Object.keys(wait).length; }, get jobs() { return jobs.length; }, get tucked() { return tucked; }, get away() { return away; }, get paused() { return clock.paused; }
  };
}
module.exports = { createPet, createClock, BOX, TALL };
