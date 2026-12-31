/* 把状态机的指令演出来：两颗骰子、宠物的站位和神气、镜头、普通视图、手势。
   不碰 wx，不碰页面：画布、时钟、宠物组件、setData 都由外面给。全场只有这一个循环，stop() 以后什么都不剩。 */
'use strict';
const { createFlow } = require('./flow.js'), { createUi } = require('./ui.js'), { petPort } = require('./pet-port.js'), { puffs, thuds } = require('./puff.js'), thud = require('./thud.js'), { flatDie, flatRest } = require('./flat.js'), { BEAT, IDLE } = require('./beat.js'), { createLamp } = require('./lamp.js'), { createNudge } = require('../../../core/nudge.js'), { createShaker } = require('./shake.js'), { createGuide, G } = require('./guide.js'), touched = require('../../run-open/engine/touched.js'), { BACK, FLY, OUT, keep, BRING, arrow } = require('./ease.js'), { rivalOf } = require('./fields.js'), { mine: layersOf, shrink, fade } = require('./home.js');
const { qm, qn, qa, capPose } = require('../../run-die/engine/geom.js'), { rgb } = require('../../../skins/index.js'), { sizeOf } = require('../../run-pet/pets.js');
const { createFlat } = require('../../run-die-film/engine/flat.js'), { makeFilm, restFilm } = require('../../run-die-film/engine/film.js');
const { fitScale, freeCanvas } = require('../../../core/canvas.js');
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), soft = (dt, k) => 1 - Math.exp(-dt * k);

/* 只有内存小、画布一边不能太长的老手机用：骰子在手里、飞、停下都在屏幕下面这一段里（九成多的掷法，test/crop.test.js 量着），只盖这一段能画得更清楚 */
const LOW = 0.698, EDGE = 20;   // EDGE：框换好要等一拍，骰子离边还有这么远就先换

function createStage({ canvas: initial, ...o }) {
  const { parts, kind, clock, run, W, H } = o, still = !!o.reduced; let { look, pal, from } = o;
  let hear = null, mate = null, lamp = null, scene, die, rival, dust, grit, view, win = null, past = null, off = false, warming = false, raf = null, last = 0, un = null, out = null, warm = null, frames = 0, spare = null, shared = false, seenDie = o.park ? kind === 'first' : !from, face1 = null, flow = null, nudge = null, wantHold = !!o.hold;
  let seen0 = !from, wiped = false, gone = null, parts3 = [[], []], lensAt = { x: 0, y: 0, z: 1, up: 0 };   // gone：按了返回，正在缩回去
  /* film: {pick, manifest, base}：没有 WebGL、出错、丢了、太慢，换成预先画好的那颗。没给就还是平面的两颗 */
  const pick = o.film && o.film.pick || null, drawn = () => !!pick && pick.kind === 'film'; let bad = false, spot = null; if (pick) pick.hear(() => { bad = true; });
  // 首掷先从上方落下，长屏也要留出落点。只裁顶端安全区，出手后不再反复重建缓冲。
  let waiting = kind === 'first' && !run.start && !o.park;
  const opening = kind === 'first' && !from && H <= 1024 && !!o.crop && fitScale(W, H, o.dpr) >= Math.min(o.dpr, 2);
  const part = Math.round(opening ? H - 96 : H * LOW), tight = opening || !!o.crop && fitScale(W, part, o.dpr) > fitScale(W, H, o.dpr) + 0.01; let low1 = false, turning = false, dark = 0;
  /* 框先换，换好的那一拍里画布跟着改大小、马上画新的一格 */
  const crop = on => { const s = scene, h = on ? part : H; turning = true; o.crop(H - h, h, () => { if (off || scene !== s) return; turning = false; low1 = on; s.crop(h); s.draw(); }); };
  /* 一下都不许切掉：骰子出了这一段、输赢的光（整屏）、往正文里缩，都换回整屏；轮到你扔、停稳了再收回来 */
  const fit = () => {
    if (!tight || turning || !scene.gl) return; const p = die.at(), s = flow.st, out = seenDie && p.y - p.r < H - part + EDGE;
    const whole = !!win || gone || out || !still && /^(net|roll)$/.test(s) && flow.asking !== 'accept' || s === 'done' || clock.now() < dark, calm = !seenDie || (/^(wait|sum|ask)$/.test(s) && !flow.held && die.state !== 'back');
    if (low1 ? whole : !opening && !whole && calm) crop(!low1);
  };
  const open = canvas => {
    if (low1 || turning) { low1 = turning = false; o.crop(0, H, () => {}); }
    const q = { canvas, surface: canvas === initial && o.surface, W, H, initialHeight: opening ? part : H, dpr: o.dpr, look, pal, reduced: still, clock, canvas2d: o.canvas2d, onLost: () => (pick ? pick.lost() : swap(null)) };
    scene = canvas && drawn() ? createFlat(Object.assign(q, { film: o.film })) : parts.createScene(q); view = scene.view;
    if (opening && scene.gl) crop(true);
    if (pick && !scene.film && pick.watch(scene) === 'gl' && plain()) pick.none();
  };
  /* 画不了、或者数字写不出来（纸本的字自带，不怕）：换成平面的两颗，数字由普通文字写 */
  const plain = () => !scene.film && (!scene.gl || (!scene.pen && scene.skin.kind !== 1));
  let board = initial; open(board);   // 手上这块画布
  const need = run && run.need ? run.need[{ first: 'start', mid: 'mid', end: 'end' }[kind]] : 0, theirs0 = rivalOf(need), luck0 = kind === 'first' ? 0 : run && run.stat && run.stat.luck || 0;
  const F = view.dist(view.Y(0.4)), Rd = F - 5, rx = W * Rd / view.f * 0.25;
  const dice = luck => {
    const f = plain(), m = scene.film; [die, parts3[0]] = layersOf(scene, () => (f ? flatDie : m ? makeFilm : parts.makeDie)(scene, { luck, hidden: !seenDie })); [rival, parts3[1]] = layersOf(scene, () => (f ? flatRest : m ? restFilm : parts.restDie)(scene, { n: theirs0.n, d: Rd, x: rx, scale: 1.34 })); dust = puffs(scene, rgb(parts.lightOf(look, pal).g1)); grit = thuds(scene, look, rgb(parts.lightOf(look, pal).g1), pal); if (f && o.flat) o.flat(!!scene.gl);
    if (die.seen && lamp && lamp.read) die.seen();
    un = die.on(hear = (k, d) => { d = d || {}; if (k === 'throw') { air.n = air.hand = air.max = 0; if (flow.toss) flow.toss(d.power); } if (k === 'bounce' || k === 'hit') land(d); if (k === 'slow') { fret = 0; flow.slow(d.near); }
      if (k === 'reach') { air.hand = clock.now() + (d.ms || 0); if (flow.reach) flow.reach(d.ms, [-die.pos.z - HOME[0], die.pos.x - HOME[1]]); } if (k === 'flick') { air.hand = clock.now(); air.n = 0; if (flow.flick) flow.flick(); } });   // toss、reach、flick 是 22 号在 flow.js 里的：镜头让开、宠物走过去、拨完回去；手碰到的那一格归这里
    scene.add({ z: 0.5, step() {}, draw: gl => { if (!f && lamp.probe(gl, view, Object.assign(die.at(), { u: die.size * view.f / Math.max(4, -die.pos.z - view.dz) }), flow.st === 'wait' && !flow.held, more => { const U = die.body.U, t = U.t; U.t = t + more; die.body.layer.draw(gl, view); U.t = t; }, scene.hid)) { wiped = true; if (die.seen) die.seen(); } }, free() {} });
  };
  /* 优势、劣势：再来一颗，两颗一起掷。外面照旧只跟 die 说话（run-die/engine/pair.js） */
  const twin = () => {
    if (die.mate) return; const f = plain(); [mate, parts3[2]] = layersOf(scene, () => (f ? flatDie : scene.film ? makeFilm : parts.makeDie)(scene, { luck: flow.luck, hidden: !seenDie }));
    if (!scene.film && !f) mate.body.q = die.body.q.slice(); if (lamp.read && mate.seen) mate.seen(); un(); parts.pair(scene, die, mate); un = die.on(hear);
  };
  const icons = o.icons || (() => '');
  const ui = createUi({ W, H, safe: o.safe || 0, top: o.top || 0, cap: o.cap, look, clock, reduced: still, set: o.set, icons, edge: () => Math.max(...[die].concat(mate || []).map(k => { const c = k.at(); return c.x + c.r; })) });
  const port = petPort({ get W() { return view.W; }, get dx() { return view.dx; }, get dz() { return view.dz; }, get f() { return view.f; }, proj: (...a) => { const b = view.bob; view.bob = 0; const s = view.proj(...a); view.bob = b; return s; }, Y: q => view.Y(q) }, o.pet, (t, ms) => ui.say(t, ms), sizeOf(o.who).top, o.tall, o.who, () => lensAt, still), pet = port; lamp = createLamp({ pet, ground: parts.groundOf(look, pal), still });
  flow = createFlow({ kind, get from() { return !!from; }, reduced: still, who: o.who, prize: o.prize, intro: o.intro, now: clock.now, tapWin: () => !win || win.tap(), emit: (who, what, ...a) => { if (!off && !gone) (DO[who][what] || DO[who]._)(...a, what); } });

  /* ---------- 宠物：站位用 d（多远）和 x，身子用 sq（拔高、缩）和 ln（歪） ---------- */
  const HOME = [F, -W * F / view.f * 0.1], pose = { d: HOME[0], x: HOME[1], sq: 0, ln: 0, v: 5, eye: false }, at = pet.here; at.d = HOME[0]; at.x = HOME[1];
  let fret = 0, foot = 0, seen = '', busy = 0, shuf = 0, rollAt = 0, theirs = false;
  const see = (k, f) => { const s = k + f; if (seen === s) return; seen = s; pet.pose(k, f); };
  let way = 'walkf'; const eyes = () => { const d = (pose.eye === 'dot' ? ui.dotX : die.at().x) - pet.box().x; way = d < (way === 'walk' ? -22 : -40) ? 'walk' : d > (way === 'walkr' ? 32 : 52) ? 'walkr' : 'walkf'; see(way, foot ? foot > 0 ? 5 : 13 : 1); };   // 转过去和转回来差一截，骰子停在边上时不来回扭头
  /* ---------- 骰子落得重：溅、沉、震、眨眼、抬头。数全在 thud.js ---------- */
  const air = { n: 0, max: 0, up: 0, hand: 0, blink: 0, sunk: -1e9, k: 0, brk: 0, fo: 0, v: 0, x: 0, z: 0 }, REACH = { touch: 3, to: 8, ms: 66 };
  /* 砸地那一格。结果还没到、一直在滚的时候手机不震（老规矩，wait.test.js 守着）。22 号给的是 hit {k}；老的 bounce 只有力气 v，第一下当 1，后面照比例，只许更小 */
  const land = d => {
    const i = d.i || 0, v = d.v || 0, p = die.pos; if (!i) { air.max = v || 1; air.k = 1; } const k = air.k = d.k === undefined ? Math.min(air.k, clamp(v / air.max, 0, 1)) : d.k; flow.bounce(i, k * 0.66); if (d.wall || off || gone || flow.held) return;
    air.n++; const x = d.x === undefined ? p.x : d.x, z = d.z === undefined ? p.z : d.z, s = view.proj(x, 0, z), wet = pet.damp(s.x, s.y) || 0, b = thud.buzz(i, k); if (b && flow.st === 'roll') o.feel(b === 2 ? 'stomp' : 'bounce'); if (still) return;
    grit.hit({ i, k, x, z, wet }); pet.ripple(Object.assign({ v: Math.max(0.12, k) * (0.25 + 0.75 * wet) }, pet.toGround(-z, x))); air.brk = Math.max(air.brk, k * wet); air.sunk = clock.now(); air.sk = k; if (k > 0.3 && (!i || way === 'walkf')) air.blink = clock.now() + 60 + 50 * k;
  };
  const follow = dt => {
    const on = /^(net|roll)$/.test(flow.st) && flow.asking !== 'accept' && !die.flat, now = clock.now(), b = die.body, p = die.pos, h = on && b && b.lift || 0, v = Math.hypot(p.x - air.x, p.z - air.z) / Math.max(dt, 0.004); air.x = p.x; air.z = p.z; air.v += (Math.min(60, v) - air.v) * soft(dt, 22); air.brk = air.brk < 0.004 ? 0 : air.brk * Math.exp(-dt * 6.5);
    const q = on ? thud.gather(h, air.v, air.n) : flow.st === 'sum' ? 1 : 0; air.fo += (q - air.fo) * (still ? 1 : soft(dt, q > air.fo ? 3.2 : 5)); const at1 = view.proj(p.x, 0, p.z); pet.focus(air.fo > 0.01 ? { x: at1.x, y: at1.y, r: here().r, g: air.fo } : null);
    const dip = still ? 0 : thud.sink(now - air.sunk, air.sk); if (dip || view.bob) { view.bob = dip * 0.0175; pet.dip(view.bob); }   // 不走 setData：两块画布自己的镜头一起沉
    const u = Math.min(1, h / 2.8); air.up += ((on ? u * (2 - u) : 0) - air.up) * soft(dt, 16);
    if (on && !theirs) { pet.nod(air.up, clamp((here().x - pet.box().x) / 400, -0.03, 0.03)); air.nod = true; } else if (air.nod) { air.nod = false; pet.nod(null); }
    if (!on) { air.hand = 0; return false; }
    if (air.hand) { const f = REACH.touch + (now - air.hand) / REACH.ms; if (f >= REACH.to) { air.hand = 0; seen = ''; } else if (f >= 0) { see('cheer', Math.floor(f)); return true; } }
    if (now < air.blink) { see('idle', 4); return true; } return false;
  };
  const step = (d, x, v) => { pose.d = d; pose.x = x; pose.v = v || 5; };
  const jolt = v => { if (!still) pet.squash(-3.2 * v); };   // 磕一下只往下一缩，不左右歪
  /* 可以在自己那颗后面、旁边，不许走到前面挡住它：走得比那颗近的时候，身子靠左让开 */
  const clear = (d, x) => { if (d > Rd + 2) return x; const k = Math.min(1, (Rd + 2 - d) / 2), R = rival.body && rival.body.R || 2.75, m = view.dx + (d - view.dz) * (rx - R - 0.4 - view.dx) / (Rd - view.dz) - 6.6; return x > m ? x + (m - x) * k : x; };

  /* 进场：地平线从低处抬上来，地面、宠物、骰子一起动，越来越慢。drop 是现在还低多少 */
  let age = 0, low = still ? 0 : (H - 350) * 0.1;
  let cz = 0, cx = 0, hot = 0.1, hotTo = 0.1, foe = 0, foeTo = kind === 'end' ? 0 : 0.8, finger = null, burnHold = false;
  const here = () => die.at();
  /* 从正文飞来的那颗到了：等它真从屏上没了，亮的这颗再出来。不等的话手机上两颗叠着，灰的盖住金的。最多等 240 毫秒 */
  let wait0 = false; const dock = () => { wait0 = true; const up = () => { if (!wait0) return; wait0 = false; if (seenDie && !off && !gone) die.show(); }; ui.dot(null); ui.flush(up); later(240, up); };
  /* 停稳以后，镜头去哪儿都先看骰子会不会贴边 */
  let landed = false, bring = null; const cam = (z, x) => { cz = z; cx = landed ? keep(W, view.f, -die.pos.z, die.pos.x, z < 0 ? z : Math.max(z, view.dz), x) : x; }, rest = () => { landed = true; cam(cz, cx); if (still) view.dx = cx; else bring = { a: view.dx, t: 0 }; };
  const more = q => { const c = flow.cur; if (c && c.other) { twin(); q.other = c.other; } return q; }; const used = {}; const DO = {
    act: { _: (payload, type) => o.act(type, payload) }, feel: { _: (...a) => o.feel(a.pop(), a[0]) }, done: { _: () => {} },
    cam: { to: (z, x) => cam(z, x) },
    rival: { heat: v => { foeTo = v; }, hop: v => rival.hop(v), _() {} },
    die: {
      gone: () => { broke = true; seenDie = false; show(die, false); melt = { k: 0, ms: 0 }; show(rival, false); lamp.off(); }, heat: v => { hotTo = v; }, show: () => { seenDie = true; if (!wait0) die.show(); }, drop: () => { die.abort(); }, face: (t, q) => { face1 = t; die.face(t, q); }, reset: () => { face1 = null; die.reset(); }, kick: v => { hot = v; if (die.body && die.body.kick) die.body.kick(0.8); },
      throw: (v, q) => { landed = false; rollAt = clock.now(); shuf = 0; fret = still ? 0 : 1; foot = 0; air.n = air.hand = 0; if (!still) busy = 0; face1 = null; die.throw(v, q); },
      pair: () => twin(), tip: () => { if (die.tip) die.tip(); else (die.flat || {}).rot = 60 * (die.body.angle = 0.3); },
      land: (n, q) => (more(q), die).land(n, q).then(r => { if (off || gone) return; grit.calm(); rest(); if (!still && !theirs) pose.x = HOME[1] - 0.95; flow.settled(r); }), abort: () => { const p = die.abort(); if (p && p.then) p.then(() => !off && !gone && flow.back()); },
      /* 早就掷完的：直接摆好，亮着结果 */
      place: (n, text, plainly) => { seenDie = true; const m = more({ tense: 0 }), d = die; d.show(); d.throw([0, -1], { tense: 0 }); const p = d.land(n, m); d.skip(); p.then(() => { if (off || d !== die) return; rest(); d.face(String(text), { ms: 0 }); const c = flow.cur; if (!plainly && c) { d.glow(c.crit ? 'crit' : c.lucky ? 'luck' : c.ok); if (c.ok) rival.glow('off'); } }); },
      _: (...a) => { const m = a.pop(); if (die[m]) die[m](...a); }
    },
    pet: {
      /* ms 只管眼睛什么时候重新盯骰子。动作本身到点不回待机，一直做到下一个动作：原型掷骰时 act.set 是空的（play3d.js:71），就是这样 */
      act: (n, ms) => { if (n === 'idle' && theirs) return; seen = ''; pose.eye = false; busy = ms ? clock.now() + ms : 0; pet.act(n); }, pose: (n, f) => { pose.eye = false; see(n, f); }, watch: dot => { pose.eye = dot ? 'dot' : true; },
      step: (d, x, v) => step(HOME[0] + d, HOME[1] + x, v), nudge: (d, x, v) => step(pose.d + d, pose.x + x, v), home: v => { step(HOME[0], HOME[1], v); pose.sq = pose.ln = 0; theirs = false; },
      close: u => { const r = rival.at(), d1 = (HOME[0] - 5.7) / pet.slim(HOME[0] - 5.7, r.x - r.r), x1 = Math.min(HOME[1], (r.x - r.r - 120 - W / 2) * d1 / view.f); step(HOME[0] + (d1 - HOME[0]) * u, HOME[1] + (x1 - HOME[1]) * u, 4); theirs = false; },
      sq: v => { pose.sq = v; }, ln: v => { pose.ln = v; }, free: () => { pose.eye = false; seen = ''; theirs = true; }, flinch: jolt, squash: v => !still && pet.squash(v), hop: n => !still && pet.hop(n), up: () => !still && pet.drop(7), sit: () => pet.fall(),
      puff: n => { dust.add(at.x, -at.d, n); }, puffAt: n => { const p = die.pos; dust.add(p.x, p.z, n); }, _() {}
    },
    win: {
      play: q => {
        pet.lead(true); ui.calm(); shared = false; if (past) past.free();
        // 首帧可能在 playWin 返回前就交接。等实例和输赢大字就绪，后续帧仍当场交接。
        let w, requested = false;
        const hand = () => { if (!off && win === w) flow.handoff(); };
        const onHand = () => {
          if (requested) return;
          requested = true;
          if (w) hand();
        };
        w = win = past = parts.playWin(Object.assign({
          scene, die, rival, pet, clock, look, pal, who: o.who, canvas2d: o.canvas2d, under: lamp.tint,
          feel: n => { if (!gone) o.feel(n); }, lens: l => { lensAt = l; ui.lens(l); },
          org: [0, -130], onHand   // -130：run-ground 的砖缝从那儿数起
        }, q));
        if (requested) Promise.resolve().then(hand);
        w.promise.then(() => { if (!off && win === w) flow.won(); });
      },
      /* 慢慢收灯；画面一直留到收完 */
      skip: () => win && win.skip(), leave: () => { const w = win; win = null; if (w) { w.leave(); dark = clock.now() + 340; } theirs = false; },   // 收灯 300 毫秒，灯还亮着画布不能收
      /* 灯还亮着，宠物和骰子的亮先还给我：问要不要重掷那一段，它走近、骰子慢慢暗下去 */
      share: () => { shared = true; theirs = false; }
    },
    nudge: {
      /* 示范：骰子自己抬一下，或者那几颗星亮一圈。进来一次，五秒没动再一次 */
      start: who => {
        if (who === 'die' && die.state === 'drop') { later(120, () => flow.st === 'wait' && !nudge && DO.nudge.start(who)); return; }   // 还在地上弹，停稳了再示范
        const key = who === 'ask' ? who : guide.shake ? 'shake' : 'swipe'; if (nudge) nudge.free(); nudge = null; ui.askHint(false); if (used[key] >= G.shows || (who === 'die' && used.hand)) return;   // 最多示范两次，碰过就再也不出
        let up = false; let seen1 = false; const once = p => { if (p > 0) { seen1 = true; return; } if (!seen1) return; seen1 = false; used[key] = (used[key] || 0) + 1; if (used[key] >= G.shows && nudge) nudge.done(); }; nudge = createNudge(Object.assign({ clock, reduced: still }, who === 'ask' ? { length: 1200, play: p => { if (gone) return; if (p > 0 !== up) ui.askHint(p > 0); up = p > 0; once(p); }, still: on => { if (!gone) ui.askHint(on); } } : guide.shake ? { delay: G.rest, length: G.swing, play: p => { if (gone) return; const ok = die.hint(p); const u = Math.sin(Math.PI * p) * Math.sin(Math.PI * 6 * p); guide.swing(p > 0 ? u : 0); if (p > 0 && ok) lull(u); if (p > 0 !== up) { up = p > 0; if (up && !theirs && clock.now() > busy) { seen = ''; see('idle', 8); busy = clock.now() + G.glance; } } once(p); }, still: on => { hotTo = on ? 0.7 : 0.1; } } : { length: 950, play: p => { if (gone) return; die.hint(p); once(p); }, still: on => { hotTo = on ? 0.7 : 0.1; } })); nudge.start(); if (flow.held) nudge.pause(); },
      hold: () => nudge && nudge.pause(), free: () => nudge && nudge.resume(), done: () => { if (nudge) nudge.done(); nudge = null; }
    },
    ui: {
      say: (t, ms) => ui.say(t, ms), big: d => ui.big(d && Object.assign({}, d, { die: here(), rival: rival.at(), look, pal })), fly: (i, ms) => ui.fly(i, ms, here, rival.at()), burn: (n, gap, ms, many) => ui.burn(n, gap, ms, here, many), spark: ms => ui.spark(ms, here),
      arrive: ms => ui.arrive(from, () => { const q = here(); return { x: q.x, y: q.y + low, z: die.size }; }, ms), arrived: dock, regrab: () => { burnHold = false; if (finger) take(finger); },
      cast: () => { if (waiting) { waiting = false; o.onThrow?.(); } ui.calm(); ui.cast(); touched.fire(); }, retry: v => guide.retry(v), _: (...a) => { const m = a.pop(); if (ui[m]) ui[m](...a); }
    }
  };
  /* 示范摇的时候，骰子跟着小手机左右晃。hint 每次都从原位摆起，这里只在它上面加一点横的 */
  const lull = u => { const x = G.sway * u; if (die.flat) die.flat.p.x = die.home.x + x; else [die, mate].forEach(k => { if (k) k.body.p[0] += x; }); };
  const guide = createGuide({ first: kind === 'first', shake: o.shake, known: o.known, put: (k, v) => ui.put(k, v), listen: on => o.listen && o.listen(on) });
  DO.done._ = r => { if (hushed > 600) die.breathe(null); finger = null; out = r; theirs = true; o.done(r); };
  dice(luck0); if (luck0 && !still && !scene.film && !die.flat) die.body.q = capPose(0);   // 进场时花那一头朝着你，轮到你掷了再转到幸运那一面（die.js:216）
  flow.hold(wantHold);

  /* ---------- 手势 ---------- */
  /* 骰子画小了，能按的地方不跟着小：原来那一圈照旧，再加上现在画着的这一圈 */
  const mine = p => [here(), mate ? mate.at() : here(), view.proj(die.pos.x, die.pos.y, die.pos.z)].some(c => Math.hypot(p.x - c.x, p.y - c.y) < 96);
  /* 从骰子下面往上划也算：先记着，真往上走了才拎起来；只点一下、往别处划都不算 */
  const LIFT = 14, under = p => p.y > here().y; let far = null;
  function take(p, shook) { if (!flow.grab()) return; used.hand = true; guide.touch(shook); touched.fire(); finger = p; hist = [[p.x, p.y, clock.now()]]; moved = 0; mark = 40; charge = 0; }
  const glow = () => 0.5 + 0.5 * Math.cos((hushed - 600) / 700); let hushed = 0, taken = false;   // taken：外面叫过镜头，就照外面的
  let hist = [], moved = 0, mark = 40, charge = 0, wave = null;   // wave：正在摇手机，骰子是它拎着的，手指这时候不算
  const drag = p => { const dx = p.x - finger.x, dy = p.y - finger.y, m = Math.hypot(dx, dy); finger = p; if (!flow.held) return false; die.spin(dx, dy); moved += m; charge = Math.min(1.1, charge + m / 620); if (moved > mark) { mark = moved + 46; o.feel('shake'); jolt(0.18); } return true; };
  const hand = {
    down(p) { if (wave) { far = shaker.loose ? p : null; return false; }   /* 只晃了一两下：往上划还算数 */ if (flow.st === 'ask' && flow.more && mine(p)) { finger = p; burnHold = true; flow.again(true); return true; } if (flow.st === 'wait') { if (!flow.held && mine(p)) { take(p); return true; } far = !flow.held && under(p) ? p : null; return false; } if (flow.st === 'net') { o.feel('tick'); if (flow.asking !== 'accept' && die.body && die.body.kick) die.body.kick(0.5); return true; } return flow.tap(); },
    move(p) {if (far) { if (far.y - p.y > LIFT && (!finger || wave) && flow.st === 'wait') { const f = far; far = wave = null; if (flow.held) hist = [[(finger = f).x, f.y, clock.now()]]; else take(f); } else return false; }
      if (!finger || wave || !drag(p)) return;
      hist.push([p.x, p.y, clock.now()]); if (hist.length > 6) hist.shift();
    },
    up(cancel) {
      if (wave) { if (!cancel) return; wave = null; shaker.reset(); } const was = finger; finger = far = null; burnHold = false; if (!was || !flow.held) return; if (cancel) { flow.release(); return; }
      const a = hist[0], b = hist[hist.length - 1], dt = Math.max(16, b[2] - a[2]); flow.cast([(b[0] - a[0]) / dt, (b[1] - a[1]) / dt]);
    }
  };

  /* ---------- 摇手机：读数由外面喂。拎起、跟着晃、掷，走的都是手指那一套 ---------- */
  const shaker = createShaker(), shake = {
    /* 能不能摇：不能就换成往上划那句，马上再示范一次 */
    able(v) { if (guide.able(v) && flow.st === 'wait' && !flow.held) DO.nudge.start('die'); },
    feed(a, now) {
      if (off || gone) return; if (flow.st !== 'wait' || (flow.held && !wave) || (wave && !flow.held)) { if (wave) finger = wave = null; shaker.reset(); return; }
      const e = shaker.feed(a, now); if (!e) return;
      if (e.k === 'on') { const c = here(); take({ x: c.x, y: c.y }, true); wave = flow.held ? { x: c.x, y: c.y - G.lift } : null; } if (!wave) return;
      if (e.k === 'off') { finger = wave = null; flow.release(); return; }
      if (e.k === 'go') { finger = wave = null; flow.cast(e.v); return; }
      const far = v => clamp(v * G.amp, -G.far, G.far); drag({ x: wave.x - far(e.x), y: wave.y + far(e.y) });
    }
  };

  /* 骰子在下面那行字上面，留出 ui.rowTop：放不下就把镜头退一点，掷出去再回来 */
  const shy = (() => { if (kind === 'first') return 0; const D = view.dist(view.Y(0.93)), top = ui.rowTop - 8; let c = 0; while (c < 40 && view.hz + 10.02 * view.f / (D + c) > top) c += 0.25; return c; })(), away = () => (!taken && (/^(in|wait)$/.test(flow.st) || still && flow.st === 'net') ? shy : 0); view.dz = -shy;
  /* 两颗骰子现在压在哪、离地多高、多亮，告诉地面：场景图上的影、光、水里的倒影照这个画（run-ground 的 dice）。看不见的、画成平面的不报 */
  const seat = (k, text) => {
    const b = k && k.body; if (!b || !b.visible || !b.mid || !b.U || !b.screen) return null; const p = b.mid, U = b.U, s = view.proj(p[0], 0, p[2]), c = b.screen();
    return { x: s.x, y: s.y, cy: c.y, r: c.r, up: Math.max(0, p[1] / b.R - 0.8), brk: k === die ? air.brk : 0, lit: Math.round(clamp(U.heat * 0.9 + U.lit * 0.8, 0, 1) * 20) / 20, c: U.glow.map(n => Math.round(n * 255)), q: b.q.slice(), n: U.face, t: text || U.face, ink: U.ink.map(n => Math.round(n * 255)), main: k === rival };
  };
  let leaving = false, ebb = null;   // ebb：收场时大骰子多久淡完，地上的影、光、倒影跟着它淡
  const press = () => { if (o.pet && o.pet.dice) o.pet.dice(gone ? [] : [seat(rival, theirs0.n), seat(mate), !broke && seat(die, face1)].filter(Boolean).map(q => (ebb ? Object.assign(q, { k: clamp(1 - (clock.now() - ebb.t) / ebb.ms, 0, 1) }) : q))); };

  /* ---------- 每一帧 ---------- */
  function frame(ms) {
    if (off) return; if (gone) { press(); goHome(ms); return; } if (bad) { bad = false; swap(null); } const dt = Math.min(0.05, ms / 1000), t = clock.now(); flow.tick(); if (off) return; if (guide.step(ms, flow.st === 'wait', flow.held) && nudge) DO.nudge.start('die');
    if (!waiting && !leaving && ++frames === 3 && scene.gl && !warm) try { warm = parts.prepareWin({ scene, look, pal, who: o.who, slow: true }); warming = !!warm.step; } catch (e) { warm = null; }   // 先把输赢那几个程序编好，分出高下那一刻不卡。一格只做一件，这儿也不卡
    else if (!leaving && warming) try { warming = !!warm && warm.step(); } catch (e) { warming = false; warm = null; }
    if (spare && (drawn() || /^(wait|ask)$/.test(flow.st) || (flow.st === 'done' && kind === 'first')) && (drawn() || !flow.held)) { const c = spare; spare = null; swap(c); }
    if (flow.held && finger) die.carry(finger, dt);
    // 快停时先按退镜的速度回到原位，越过原位后再缓缓前压。
    const returning = !still && flow.st === 'roll' && view.dz < 0;
    view.dz += (cz - away() - view.dz) * soft(dt, cz <= 0 || returning ? 5 : 3.2);
    if (bring) { bring.t += ms / BRING; const u = Math.min(1, bring.t); view.dx = bring.a + (cx - bring.a) * u * u * (3 - 2 * u); if (u === 1) bring = null; } else view.dx += (cx - view.dx) * soft(dt, 5); if (o.pet && o.pet.gaze) o.pet.gaze({ dz: view.dz, dx: view.dx });   // 纸本的地和远处的城跟着镜头动
    charge *= Math.exp(-dt * 1.1); if (flow.held) hotTo = 0.14 + 0.7 * Math.min(1, charge);
    hot += (hotTo - hot) * soft(dt, 13); foe += (foeTo - foe) * soft(dt, 11);
    if ((!win || shared) && flow.st !== 'done') { if (flow.st !== 'roll' && flow.st !== 'net') die.heat(clamp(hot, 0, 1)); const lull0 = hushed > 600; hushed = flow.st === 'net' && (still || flow.asking === 'accept') ? hushed + ms : 0; if (hushed > 600 || lull0) die.breathe(hushed > 600 ? glow() : null);   // 等服务器久了：位置一点不动，只慢慢明暗。减弱动态时掷出去也是这样，停在手里等
      rival.heat(clamp(foe * (flow.st === 'wait' && !still ? 0.9 + Math.sin(t / 420) * 0.1 : 1), 0, 1)); }
    if (!theirs) {
      const back = /^(net|roll)$/.test(flow.st) && !still ? -die.pos.z + 3.6 : 0, td = Math.max(pose.d, back);   // 它走过来拨的时候骰子还在往后滚：一直让在骰子后面一个身位，不等碰上
      const on = fret && !air.hand && (flow.st === 'roll' || flow.st === 'net' && flow.asking !== 'accept' && t - rollAt <= IDLE.calm); if (!on) foot = 0;   // 滚的时候坐不住：来回倒脚，420 毫秒一步，越倒越快，到 220。等久了就不倒了
      if (on && t > shuf) { const e = Math.min(1, (t - rollAt) / 2600); shuf = t + 420 - 200 * e; foot = foot > 0 ? -1 : 1; pet.squash(-0.9 - e); }
      const tx = clear(td, pose.x + (foot && foot * 0.55 - 0.4)), ex = tx - at.x, ed = td - at.d, L = Math.hypot(ex, ed), m = still ? L : Math.min(L, dt * pose.v * (1 + L)); if (L > 0.001) { at.x += ex / L * m; at.d += ed / L * m; } at.d = Math.max(at.d, back - 1);
      pet.place({ x: at.x, d: at.d });
      if (!still) { if (pose.sq) pet.squash(pose.sq * 210 * dt); if (pose.ln) pet.lean(pose.ln * 150 * dt / 2.4); }
      if (!still && flow.st === 'net' && t - rollAt > IDLE.calm && t > shuf) { shuf = t + 900; pet.squash(-0.6); }   // 等久了：站着一缩一缩，不左右晃。刚扔出去那几下只跟着骰子缩，最重那下也只轻轻一缩
      if (!follow(dt) && pose.eye && t > busy) eyes();
    }
    if (theirs) { if (air.nod || air.fo > 0.01) follow(dt); } thaw(ms); age += ms; if (low && age > BEAT.door) { low *= Math.exp(-dt * 4.5); if (low < 0.2) low = 0; ui.sink(low); }
    if (age > BEAT.door || still || !seen0) { if (scene.hid && flow.st === 'wait' && !flow.held && !lamp.read) scene.ink(); scene.tick(ms); } if (off) return; if (wiped) { wiped = false; scene.draw(); } fit(); press(); pet.fit(ms); pet.sync(); pet.next(); lamp.step(dt, die.pos, at); 
    if (!still) pet.step(dt); ui.step(ms, crown(), rise(), beside()); extra(); if (die.flat) ui.flats(trio().map(face)); ui.flush();
  }
  /* 分点那一屏：光点由 run-points 画，落定后收起灯光；它那颗在 ms 里缩没，先等 50 毫秒。照网页 open.js */
  let peek = null, broke = false, melt = null, slept = 0; const show = (k, on) => { (k.flat || k.body).visible = on; }, ACTS = {
    die: {
      smash(options) {
        if (broke) return;
        broke = true; lamp.off(); if (past) past.leave(120, true);
        if (options && options.dim) {
          die.heat(0);
          later(170, () => { if (!peek) show(die, false); });
        } else show(die, false);
      },
      face(t, q) { ui.take(); face1 = t; return die.face(t, q); },
      /* 台上的那颗缩到幸运上方。只换一次投影，连续拨动接着上一次转。 */
      preview(n) {
        if (!broke) return;
        if (!peek) { if (!die.flat) die.reset(); peek = shrink(scene, parts3[0], here(), true); }
        peek.ms = 1000; show(die, true); die.luck(n, { ms: 170 }); die.turn(n);
        if (die.flat) die.flat.tone = n === 5 ? 'luck' : '';
      }
    },
    rival: {
      // 开局分你一点，run-open 每颗出发叫一次 heat，落地叫 face。
      heat(v) { rival.heat(v); if (!still) ui.share(rival.at(), here); },
      vanish(ms) { if (melt) return; melt = { t: 0, ms: still ? 0 : ms || 0, a: rival.at(), k: 1 }; if (melt.ms) melt.w = shrink(scene, parts3[1], melt.a); else { melt.k = 0; show(rival, false); } }
    }
  };
  function thaw(ms) {
    if (peek && peek.ms > 0) {
      const r = Math.min(38, W * .09), t = peek.ms -= ms;
      peek.set(W - r - 16, H - (o.safe || 0) - 308 - r, r / here().r * (still ? 1 : clamp(t / 160, 0, 1)));
      if (die.flat && !still) die.flat.rot = Math.max(0, t - 680) * .5;
      if (t <= 0) show(die, false);
    }
    const q = melt; if (!q || !q.k) return; q.t += ms; const u = clamp((q.t - 50) / q.ms, 0, 1), k = q.k = 1 - u * u * (3 - 2 * u); q.w.set(q.a.x, q.a.y, k); if (k <= 0.01) { q.k = 0; show(rival, false); } }
  /* 按返回以后的每一帧：骰子和影子沿一条弧缩回正文里那颗，它那颗原地淡掉；地面、宠物、字由样式淡掉。没给位置就都不缩，该滚还滚，整层由样式淡掉（index.wxss 的 .none） */
  function goHome(ms) {
    const g = gone; if (g.t >= BACK) { if (pet.walking && pet.stride(ms) && o.home) o.home(); return; } g.t += ms; const S = v => v * v * (3 - 2 * v), u = Math.min(1, g.t / BACK), e = S(Math.min(1, g.t / FLY)), to = g.to, k = g.f, w = Math.min(1, (g.t - k.t) / Math.min(FLY, BACK - k.t)), v = S(w);   // k：从哪儿往那颗缩（晚一点才知道位置，就从当时那儿接着缩）
    if (low) { low = g.low * (1 - e); ui.sink(low); }
    if (g.die) {
      /* 场面可能正放大着、或者还没抬到位：把正文里的位置换成画布上的 */
      const y = to && (low ? to.y - low : (to.y + lensAt.up - lensAt.y) / lensAt.z + lensAt.y), x = to && (to.x - lensAt.x) / lensAt.z + lensAt.x, s = to ? to.r / g.a.r / lensAt.z * (die.flat ? 1 : 0.85) : 0;   // 0.85：立体的那颗画出来比正文里的满一圈
      /* 先往上、贴着边绕开，再收进字里：宠物正从左上往右下走，骰子不从它脸前面过。停在左边的从左边绕，其余从右边绕。照网页 dice.js 的 fly() */
      const W1 = view.W, xm = to && k.x + (x - k.x) * .2, bow = !to || k.t ? 0 : k.x < W1 * .36 ? Math.min(-30, W1 * .12 - xm) : Math.max(40, W1 * .8 - xm), side = Math.sin(w * Math.PI), ex = S(Math.pow(w, 1.8)), ey = 1 - Math.pow(1 - w, 2.2);
      const n = g.n = to ? { x: k.t ? k.x + (x - k.x) * v : clamp(k.x + (x - k.x) * ex + side * bow, Math.min(34, k.x, x), Math.max(W1 - 34, k.x, x)), y: k.t ? k.y + (y - k.y) * v : k.y + (y - k.y) * ey - side * 24, s: k.s + (s - k.s) * v, t: g.t } : { x: g.a.x, y: g.a.y, s: 1, t: g.t }; g.die.set(n.x, n.y, n.s);
      /* 快到了就换成正文里那张图，换场那一刻看不出来 */
      if (to && g.seat) { const o = clamp((w - 0.7) / 0.3, 0, 1), z0 = to.w / 140, j = g.seat.num && !g.seat.end ? to.w / 68 : 0; if (o) ui.dot({ x: (n.x - lensAt.x) * lensAt.z + lensAt.x - 2 * j, y: (low ? n.y + low : (n.y - lensAt.y) * lensAt.z + lensAt.y - lensAt.up) + 6 * j, z: z0 * (j ? 80 / 68 : 1) * n.s / s, r: 0, num: g.seat.num, o }); if (o === 1) parts3[0].forEach(l => { l.draw = l.draw2d = null; }); }
      if (scene.gl && g.q) die.body.q = qn(qm(qa([0, 0, 1], -360 * e * Math.PI / 180), g.q));
    }
    if (to) { g.rival.set(g.fade = 1 - Math.min(1, g.t / OUT)); if (g.mate) g.mate.set(g.fade); }
    scene.tick(ms); if (off) return; fit(); if (pet.walking) { if (pet.stride(ms) && o.home) o.home(); } else { pet.sync(); pet.next(); } ui.step(ms); if (die.flat) ui.flats(trio().map(face)); ui.flush();
    if (u === 1 && !pet.walking) { if (raf !== null) clock.caf(raf); raf = null; }
  }
  /* 从这一刻起你那颗归返回管：停在现在的样子，往正文里缩 */
  const lift = () => { if (!gone.seen) return; gone.a = here(); gone.n = gone.f = { x: gone.a.x, y: gone.a.y, s: 1, t: gone.t }; gone.die = shrink(scene, parts3[0], gone.a); gone.q = die.body.q && die.body.q.slice(); };
  /* 气泡贴着头顶：box() 按每只的个头给到头顶，网页的气泡从再高一点点的地方算（1 / 0.98） */
  let head = null; const crown = () => { const b = pet.box(), q = { x: b.x, top: b.bottom - (b.bottom - b.top) / 0.98 + low - 1 }; return head = flow.st === 'roll' && head && Math.abs(q.x - head.x) + Math.abs(q.top - head.top) < 9 ? head : q; };   // 骰子还在滚：挪够 9 像素气泡才跟一次，不每格 setData
  /* 箭头：在宠物脚下和骰子头顶中间那一段里升，两头都不碰（ease.js 的 arrow） */
  const rise = () => { const k = here(), b = pet.box(); return arrow(k.x, k.y - k.r + low, b.bottom + low); };
  /* 它那颗旁边的「+4」。它输了、灭了，跟着暗；收没了就不写 */
  const extra = () => { if (!theirs0.more) return; const c = flow.cur; ui.more((rival.flat || rival.body).visible ? theirs0.more : '', rival.at(), /^(show|done)$/.test(flow.st) && c && c.ok ? 0.45 : 1, (W - 6 - lensAt.x) / lensAt.z + lensAt.x /* 镜头推近时右边还看得见的地方 */); };
  /* 原因写在你那颗右边：两边的骰子在屏上哪、字最低到哪、离骰子多远 */
  const beside = () => { const f = c => ({ x: (c.x - lensAt.x) * lensAt.z + lensAt.x, y: (c.y - lensAt.y) * lensAt.z + lensAt.y - lensAt.up + low, r: c.r * lensAt.z }); const c = die.at(), p = die.pos; if (mate && scene.gl) Object.assign(c, { x: 0, y: 0 }, view.proj(p.x, p.y, p.z));   // 两颗的停下还要各自站好：按最后站的地方算
    return { die: f(c), foe: f(rival.at()), floor: ui.rowTop, pad: !mate ? 2 : scene.gl ? 6 : 16 }; }, trio = () => [die, rival].concat(mate || []);
  const face = k => { const b = k.flat, w = k === die ? peek || gone && gone.die : k === rival && melt && melt.w || null, o = gone && k !== die && gone.fade < 1 ? gone.fade : k !== rival && hushed > 600 ? 0.76 + 0.24 * glow() : 1, q = w ? w.at(k.at()) : k.at(), z = Math.round(q.r / 66 * 100) / 100; return !b.visible ? '' : `${b.tone || (b.luck && k !== rival && +b.num <= b.luck ? 'warm' : b.lit ? 'lit' : 'cut')}|${b.num}|transform:translate(${Math.round(q.x - 70)}px,${Math.round(q.y - 70)}px) scale(${z}) rotate(${Math.round(b.rot % 360)}deg)${o < 1 ? ';opacity:' + Math.round(o * 100) / 100 : ''}`; };
  const later = (ms, f) => ui.tween(ms, () => {}, f);
  const loop = () => { raf = clock.raf(loop); const n = clock.now(), d = n - last; last = n; if (pick && !gone) pick.count(d); scene.beat(n); frame(clamp(d, 1, 50)); };

  /* 换一套画布接着演。canvas 为空：显卡丢了，先用平面的两颗，步骤一步不停；新画布来了，等到没有东西在动的时候再换回立体的 */
  function drop3d(keep) { if (un) un(); if (win) { win.free(); win = null; } if (past) past.free(); if (warm) warm.free(); warm = past = null; die.free(); mate = null; rival.free(); dust.free(); grit.free(); scene.free(keep); }
  function swap(canvas) {
    if (off || gone || (!canvas && !scene.gl)) return; spare = null; if (scene.gl) spot = Object.assign({}, die.pos); const { dz, dx } = view, st = flow.st, r = flow.cur, text = face1, lit = win ? true : /^(ask|done)$/.test(st), both = mate; drop3d(canvas && canvas === board); open(canvas); board = canvas; view.dz = dz; view.dx = dx; frames = 0; dice(flow.luck); if (both) twin();
    const stay = () => { if (scene.film && spot) die.move(spot); }, go = () => { stay(); die.throw([0, -1], { late: !!scene.film }); };
    if (st === 'net' && flow.asking !== 'accept') go(); else if (st === 'roll') { go(); DO.die.land(r.n, {}); }
    else if (r && st !== 'wait' && st !== 'in') { DO.die.place(r.n, text === null ? r.n : text, !lit); stay(); if (st === 'show') flow.won(); }
    else if (flow.held) { stay(); die.grab(); }
    peek = null; if (broke) show(die, false); if (melt) { melt.k = 0; melt.w = null; show(rival, false); }
    spot = scene.film ? null : spot; if ((scene.film || scene.gl) && !plain() && o.solid) o.solid();
  }

  // 最后一掷可能先交还画布，地面还要淡出。先封住落地、裁切和预热回调，再拆模型。
  function retire() {
    if (off) return;
    off = true;
    if (raf !== null) clock.caf(raf);
    raf = null;
    guide.deaf(); flow.free(); if (nudge) nudge.free();
    if (spare && spare !== board) freeCanvas(spare);
    drop3d(); ui.free();
    parts3.length = 0;
    board = spare = un = die = rival = dust = grit = null;
  }

  return {
    flow, ui, pet, hand, shake, guide, frame, get scene() { return scene; }, get die() { return die; }, get rival() { return rival; }, get grit() { return grit; },
    /* 挂好停着：程序编好、数字画好、先画两帧，然后一帧都不走。每帧只做一样，玩家在读故事 */
    ready(done) {
      const draw = () => { const b = die.body, v = b && b.visible; if (b) b.visible = true; scene.tick(0); if (b) b.visible = v; };
      const jobs = scene.gl ? [draw, () => { try { warm = warm || parts.prepareWin({ scene, look, pal, who: o.who }); } catch (e) { warm = null; } }, draw] : [];
      const step = () => { raf = null; if (off) return; const f = jobs.shift(); if (!f) return done && done(); f(); if (!off) raf = clock.raf(step); }; raf = clock.raf(step);
    },
    /* q：挂着的时候还不知道的，点开才有：{run, from} */
    open(q) {
      if (q) { from = q.from || null; seen0 = !from; if (seen0 && !seenDie) DO.die.show(); if (raf !== null) clock.caf(raf); raf = null; }
      ui.sink(low); flow.open(q && q.run || run); if (look === 'survival' && !still) later(325, () => o.feel('tick')); ui.flush(); },   // 末世：那一页倒平的一下轻震。原型的两圈水纹画在写死的坐标上，镜头早走远了，看不见，这里不画
    start() { if (raf !== null || off || (gone && gone.t >= BACK)) return; last = clock.now(); if (slept) flow.nap(last - slept); slept = 0; scene.nap(false); raf = clock.raf(loop); if (nudge) nudge.resume(); }, stop() { slept = slept || clock.now(); hand.up(true); guide.deaf(); scene.rest(); if (raf !== null) clock.caf(raf); raf = null; if (nudge) nudge.pause(); scene.nap(true); },
    /* 换主题、换配色：同一块画布，颜色全换，演到哪还在哪 */
    dress(l, p, canvas) { if (off || (l === look && p === pal)) return; look = l; pal = p; lamp = createLamp({ pet, ground: parts.groundOf(look, pal), still }); if (canvas && (scene.gl || scene.film)) swap(canvas); },
    /* 整屏被进场盖着：步子照走，不画。骰子亮暗趁盖着量完，掀开就是调好的 */
    veil(on) { if (scene.veil) scene.veil(on); },
    hold(on) { flow.hold(on); }, revive(canvas) { if (!off) spare = canvas; }, get flat() { return !!(die && die.flat); }, get busy() { return raf !== null; }, get gone() { return gone; }, lamp: () => { const w = win || past; return w && w.state; },
    geo() { if (off) return null; const b = pet.box(); return { cam: { dz: view.dz, dx: view.dx }, die: here(), rival: rival.at(), pet: { x: b.x, t: b.top, b: b.bottom, w: b.w, h: b.h } }; },
    /* 盖在上面的组件要谁做什么：只认真有的方法 */
    cue(who, what, args) {
      if (off || gone) return undefined; if (who === 'guide') { guide.open(); return undefined; }
      if (who === 'cam' && !off) { taken = true; const q = args && args[0] || {}; if (what === 'to') cam(q.dz || 0, q.dx || 0); if (what === 'by') cam(cz + (q.dz || 0), cx + (q.dx || 0)); return undefined; }
      const own = !off && ACTS[who] && ACTS[who][what]; if (own) return own(...(args || []));
      const t = { die, rival, pet }[who]; if (off || !t || typeof t[what] !== 'function' || /^(free|on|land|throw|abort)$/.test(what)) return undefined; if (who === 'pet') theirs = true; return t[what](...(args || []));
    },
    /* seat：正文里那颗的样子 {num}，图由外面换。按了返回：q 是正文里那颗在屏上的位置 {x, y, w}，没有就原地缩没。减弱动态不缩，停住，由样式淡掉 */
    back(q, seat) {
      if (peek) show(die, false);
      if (off || gone) return; finger = wave = null; flow.quit(); guide.off(); const to = q && q.w > 0 ? { x: q.x + q.w / 2, y: q.y + q.w / 2, r: q.w * 66 / 140, w: q.w } : null, w = win || past; win = null;
      gone = { t: still ? BACK : 0, to, low, a: here(), b: rival.at() }; gone.seat = seat; gone.n = gone.f = { x: gone.a.x, y: gone.a.y, s: 1, t: 0 }; if (nudge) nudge.free(); nudge = null; if (still) { if (raf !== null) clock.caf(raf); raf = null; return; }
      if (w) w.leave(240, true); const seen = die.flat ? die.flat.visible : die.body.visible; gone.fade = 1; gone.seen = seen; gone.rival = fade(scene, parts3[1], rival); gone.mate = mate && fade(scene, parts3[2], mate); if (to) lift();
      ui.home(!seen && to, BACK); if (raf === null) { last = clock.now(); raf = clock.raf(loop); } goHome(0);
    },
    /* 宠物走回右下角那只那儿：q 是那只的 box()。那边还没量好就晚点再给；走到了叫 o.home() */
    walk(q) {
      if (off || !gone || still || !(q && q.h > 0)) return false; const end = () => ({ x: (q.x - lensAt.x) / lensAt.z + lensAt.x, bottom: low ? q.bottom - low : (q.bottom + lensAt.up - lensAt.y) / lensAt.z + lensAt.y, h: q.h / lensAt.z });
      if (!pet.walk(end, gone.t)) return false; if (raf === null) { last = clock.now(); raf = clock.raf(loop); } return true;
    },
    /* 收到一半才量到正文里那颗在哪（开局时正文刚铺出来）：从现在这儿接着往那边缩，只认第一次 */
    aim(q) { if (off || !gone || gone.to || !gone.seen || gone.t >= BACK || !(q && q.w > 0)) return false; gone.to = { x: q.x + q.w / 2, y: q.y + q.w / 2, r: q.w * 66 / 140, w: q.w }; lift(); return true; },
    /* 交还给故事：路上那颗飞回它原来那个字后面 */
    leave(done) {
      leaving = true;
      // 只交还预热持有的那份，仍在呈现的输赢效果自行收灯。
      if (warm) { warm.free(); warm = null; }
      if (from && out && out.n && !still && kind === 'mid') { const q = here(); eyes(); if (win) { const w = win; win = null; w.leave(140, true); } die.free(); ui.leave(from, q, out, done); } else done(); },
    ebb(ms) { if (!off) ebb = { t: clock.now(), ms }; },
    /* 收场收到一半，画布要让出来：3D 收干净，宠物停在最后那一格接着淡 */
    bare() { if (off) return; if (o.pet && o.pet.dice) o.pet.dice([]); retire(); },
    free() { pet.lead(false); retire(); }
  };
}
module.exports = { createStage, BEAT };
