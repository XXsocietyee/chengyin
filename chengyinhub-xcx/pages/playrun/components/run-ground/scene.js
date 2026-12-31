/* 地面加上站在上面的宠物：全部行为都在这里，不碰 wx。index.js 只管画布、setData 和手指。
   const s = createScene({ base 毫秒钟, make(w,h) 离屏画布, sheets(clock) 取图, W, H, pet, look, pal, mode, reduced, data, onView, emit });
   s.frame() → 要不要重画；s.paint(ctx) 画这一帧（ctx 已按清晰度缩放，原点是组件左上角）
   所有等待走自己的钟：页面隐藏就停，回来接着走；收场时一起清掉，没走完的 Promise 都会 resolve。 */
const { freeImage } = require('../../core/canvas.js');
const { createClock } = require('../run-pet/core.js');
const { createActor } = require('../run-pet/actor.js');
const { createBody, calm } = require('../run-pet/body.js');
const { createMover } = require('../run-pet/mover.js');
const { ready: readyPad, paint: paintPet, boxOf, PIN } = require('../run-pet/painter.js');
const { warp } = require('../run-pet/mesh.js'), { boxOf: cellOf, gridOf } = require('../run-pet/clips.js');
const { createLines, FUR, idOf, sizeOf, zoneOf } = require('../run-pet/pets.js');
const { petLine } = require('../../core/pet.js');
const { view: viewOf, toScreen, heading } = require('../run-pet/space.js');
const { create, homeLight, S0 } = require('./ground.js');
const { createFx } = require('./fx.js');
const { createThings } = require('./things.js');
const { theme, rgba, WHITE, LAND } = require('./themes.js');
const { bubble } = require('./talk.js'), { read } = require('../../core/lines.js');
const { createPic } = require('./pic.js'), { wet: wetOf } = require('../scene-pic/scene.js');
const L = require('./lens.js');
const VEIL = [120, 230];
const WAIT = '……';   // 等回答：交出去还是「…」，index.wxml 画成三个点；照两个省略号量，宽正好
const WATER = '#7fb0dc';   // ds-ok 溅起来的水花，照原型 grabs
const SHIFT = 500, ease = u => 1 - Math.pow(1 - u, 3);   // 镜头换挡走多久、怎么走；scene-pic/index.wxss 的 .sp__cam 照这两样写，图和宠物才一起动
const CARD = { tall: .34, flat: .26 };
const BAKE = 9, RISE = 360, LATE = 1500, AMB = 33, CELL_FOOT = 38 / 508;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
/* 不说站哪时站的地方，照原型：掷骰在骰子后面偏左，宠物模式在正前方，到站时让到左边 */
function homeOf(mode, v) { if (mode === 'duel') return { x: -.2, near: (200 + (v.h - 350) * .4 - v.hor) / (v.foot - v.hor) }; return mode === 'arrive' ? { x: -.42, near: 1 } : { x: 0, near: 1 }; }

function createScene(o) {
  const clock = createClock(o.base || Date.now), now = clock.now, sheets = o.sheets ? o.sheets(now) : null, make = o.make;
  let W = o.W, H = o.H, look = o.look, pal = o.pal, mode = o.mode || 'duel', reduced = !!o.reduced, scale = o.scale || 1;
  const cut = m => (m === 'duel' ? 0 : null);   // 掷骰那一场网页换动作是直接换，别处叠化
  const petMode = () => o.scene && mode !== 'duel';
  let typing = false, speed = 0;
  const actor = createActor({ clock: now, sheets, idleFirst: petMode(), standIn: petMode(), reduced, fade: cut(mode) }), body = createBody({ clock: now, reduced }), line = createLines(o.pet), fx = createFx(make), pic = createPic(make), things = createThings(o.load, now);
  let flat = 0, lift = 0, liftV = 0, held = true, card = null;   // 拎起来离地几个身高；头上带的那张纸
  const size = sizeOf(o.pet), pin = PIN * size.top, crown = size.top / .98;   // 这一只的个头
  let grip = null, toss = null, swing = 0, swingV = 0; const pad = { make, c: null, k: scale, get limit() { return Math.floor(Math.min(W, H) * scale); } };   // 手里拎着它、把它扔出去了、晃了多少
  const seat = () => { const q = viewOf(typing && petMode() ? 'chat' : mode, W, H, petMode()), t = mode === 'duel' && o.data && o.data.tall; return t ? { ...q, tall: t } : q; };   // data.tall：掷骰时站在最近处有多高
  let goal = seat(), v = { ...goal }, T = theme(look, pal, mode, o.scene), old = null; const pos = (o.data && o.data.pos) || homeOf(mode, goal), mover = createMover({ view: goal, at: pos, clock: now, reduced });
  let ground = create(make), born = null, cam = { s: S0, to: S0 }, lag = 0, lagV = 0, tint = { dark: 0, rim: 0, color: WHITE }, light = null, off = null, away = false, sink = 0;
  let jobs = [], wait = {}, bub = null, lt = now(), last = '', buf = null, was = null, ver = 0, stepped = null;

  let quiet = false;   // 聊天时地上什么都不画
  let dice = [], rolled = '', focus = null, dip = 0;   // 台上的骰子，场景图上的影、光、倒影照它画
  let eye = null;   // 镜头往前压 dz、往旁边挪 dx

  /* ---- 钟 ---- */
  const after = (tag, ms, fn) => { jobs.push({ tag, t: now() + ms, fn }); };
  const cancel = tag => { jobs = jobs.filter(j => j.tag !== tag); };
  const settle = (k, r) => { const f = wait[k]; if (f) { delete wait[k]; f(r); } };
  const promise = k => { settle(k, false); return new Promise(r => { wait[k] = r; }); };
  const ready = (tag, name, fn) => { const t = now() + LATE, see = () => (!sheets || sheets.ready(name) || sheets.failed(name) || now() >= t ? fn() : after(tag, 30, see)); see(); };
  ground.prepare(goal, T, scale);

  /* ---- 站在哪 ---- */
  /* 镜头往前走时它先落在后面，再追上来：lag 是还差多远 */
  function spot() { const p = mover.at(), ahead = cam.to - cam.s; if (!lag && !ahead) return p; const q = L.toLand(v, p), d = Math.max(6, q.d + ahead - lag); return L.toPos(v, { X: q.X, d }); }
  const floatUp = () => !T.float ? 0 : (flat ? 0 : .7) + (reduced ? 0 : (flat ? 0 : Math.sin(now() / 700) * .22) - Math.sin(now() / 1900) * .25);
  function rect() { const p = spot(), r = toScreen(v, { x: p.x, near: p.near, max: lag ? 3 : 0 }), u = L.pxAt(v, L.dOfNear(v, p.near)); return { ...r, y: r.y + sink * r.tall, up: floatUp() * u / r.tall + lift, near: p.near }; }
  /* 手指在身上哪儿：x 往右 y 往上，按身高算，脚底正中是 0 */
  const local = (px, py) => { const b = box(), t = b.h / size.top; return { x: (px - b.x) / t, y: (b.bottom - py) / t, t }; };
  /* 一个身高在地面上有多长；离地多高也用它换 */
  const puOf = d => { const p = L.toPos(v, { X: 0, d }); return toScreen(v, p).tall / L.pxAt(v, d); };
  /* 拎着：跟着手指走，身子在后面甩；扔出去：照抛物线飞，落地才算完。数值照原型 play3d.js */
  const pull = () => (T.kind === 'space' ? 18 : 34);   // 掉下来的快慢，太空慢一半
  function carryOn(dt) {
    if (!grip && !toss) { if (swing || swingV) { [swing, swingV] = calm(swing, swingV, dt); if (Math.abs(swing) < .002 && Math.abs(swingV) < .02) swing = swingV = 0; } return; }
    const l = L.toLand(v, mover.at()), PU = puOf(l.d);
    if (grip) {
      const f = L.focal(v.h), X = (grip.x - W / 2) * l.d / f, y = Math.max(0, L.EYE - (grip.y - v.hor) * l.d / f - PU * pin), k = reduced ? 1 : 1 - Math.exp(-dt * 16), nx = l.X + (X - l.X) * k;
      if (dt && !reduced) { swingV += (-swing * 60 - swingV * 3.4 - (nx - l.X) / dt * 2.2) * dt; swing = clamp(swing + swingV * dt, -.7, .7); }
      lift = (lift * PU + (y - lift * PU) * k) / PU; mover.place(L.toPos(v, { X: nx, d: l.d })); return;
    }
    swingV += (-swing * 120 - swingV * 9) * dt; swing = clamp(swing + swingV * dt, -.7, .7);
    let y = lift * PU; const d = l.d + toss.vf * dt, X = l.X + toss.vx * dt; toss.v -= pull() * dt; y = Math.max(0, y + toss.v * dt); toss.hi = Math.max(toss.hi, y); mover.place(L.toPos(v, { X, d })); lift = y / puOf(d); if (!y) land();
  }
  function land() {
    const t = toss; toss = null; lift = liftV = swingV = 0; held = true; const l = L.toLand(v, mover.at()), h = L.toLand(v, homeOf(mode, v)), far = Math.hypot(l.X - h.X, l.d - h.d) > 5; body.squash(-7); if (!reduced && T.kind !== 'space') fx.puff({ X: l.X, s: cam.s + l.d }, 6); settle('toss', far ? 'fly' : t.hi > 6 ? 'drop' : 'land');
  }
  const box = () => { const r = rect(); return boxOf(r, body.step().hop + r.up, size); };

  /* 头上顶着的那张：竖的高 .34 个身高，横的高 .26；正中对着头顶，下半截插在头后面。跟着跳、跟着歪。照原型 props.js 的 paper() */
  function cardBox(r) { const im = card && (card.img || things.pic(card.src)); if (!im || !im.width) return null; const h = (im.height > im.width ? CARD.tall : CARD.flat) * r.tall, w = h * im.width / im.height; return { im, w, h, x: r.x, y: r.y - ((s.body.hop || 0) + r.up + (size.paper || size.top)) * r.tall }; }

  /* ---- 气泡 ---- */
  let leap = { up: 0, end: 0 }, roof = o.roof || 0, wall = 0;   // wall：气泡右边只到这里（到站时的摆件左沿）   // 这一跳有多高、什么时候落地；气泡最高到哪
  let high = 0;   // 手里举着东西：气泡让到它上面，几个身高
  const put1 = (text, keep) => { const b = box(), r = rect(), cap = cardBox(r), top = mode === 'duel' ? b.top - Math.max(cap ? cap.h * .5 : 0, high * b.h / .98) : r.y - (bub.up /* 不跟着跳：一起跳就让出整个高度，等说完 */ + r.up + (high ? (1 + high) * crown : card ? size.top + .26 /* 图还没到也按有信算，到了不跳一下 */ : crown)) * r.tall, at = { x: b.x, top, body: b.h, W, H, kind: bub.kind, keep, roof }, q = bubble(text, wall ? { ...at, W: wall } : at); if (!wall || q.top + q.h <= top + b.h * .05) return q; wall = 0; /* 让开摆件就盖到脸：不让 */ return bubble(text, { ...at, keep: null }); };
  /* 量少了是框往上、往右变大，不是字被切 */
  function lay() { if (!bub) return; const q = put1(bub.text, bub.fit), cut = q.rest && !bub.rest; bub.fit = q; bub.text = q.text; bub.rest = q.rest + bub.rest; q.rest = '';
    if (bub.floor) q.top = Math.min(q.top, Math.max(roof, Math.floor(bub.floor - q.h)));
    const s = `left:${q.left}px;bottom:${H - q.top - q.h}px;min-width:${q.w}px;min-height:${q.h}px;font-size:${q.size}px`; if (cut) hold(); if (s === bub.css) return; bub.css = s; o.onView({ line: bub.text === WAIT ? '…' : bub.text, more: !!bub.rest, lines: q.lines, say: s, tail: `left:${q.tail}px`, at: { box: [q.w, q.h, q.size].join(), l: q.left, b: H - q.top - q.h, tail: q.tail }, tag: bub.tag, tap: bub.tap, kind: bub.kind && 'is-' + bub.kind }); }
  /* 放不下的拆成几句：前一句停够读完的时间再换，点一下提前换 */
  function hold() { cancel('say'); if (bub.rest) after('say', read(bub.text), turn); else if (bub.ms !== 0) after('say', bub.ms || 1600 + bub.text.length * 110, hush); }
  function turn() { if (!bub || !bub.rest) return false; bub.text = bub.rest; bub.rest = ''; bub.fit = null; bub.css = ''; lay(); hold(); return true; }
  const late = () => { let n = 0, r = bub.rest; if (r) n = read(bub.text); while (r) { const q = put1(r); r = q.rest; if (r) n += read(q.text); } return n; };
  function hush() { cancel('say'); if (bub) { bub = null; o.onView({ line: '', lines: [] }); } }
  function say(text, x) { hush(); if (!text || away) return 0; bub = { text: text === '…' && mode !== 'duel' ? WAIT : petLine(text, o.pet), rest: '', ms: x && x.ms, floor: x && x.floor, tap: !!(x && x.tap), tag: x && x.tag || '', kind: mode === 'duel' ? '' : x && x.small ? 'small' : 'pop', up: now() < leap.end ? leap.up : 0 }; lay(); hold(); return late(); }

  /* ---- 走 ---- */
  function stopWalk() { cancel('move'); settle('move', false); if (/^walk/.test(actor.want || '')) actor.act('idle'); }
  function to(q, x) {
    cancel('move'); settle('move', false); if (away) return Promise.resolve(false); off = null;
    return mover.to(q, x).then(ok => { if (ok && !(x && x.chase) /* 追着球：碰上了也不停下来站着 */ && !mover.moving && !lag && /^walk/.test(actor.want || '')) actor.act('idle'); return ok; });
  }
  const outside = side => ({ x: (side === 'left' ? -1 : 1) * (1 + v.tall * mover.at().near * .8 / (W / 2)), near: mover.at().near });
  function slide(from, dest, ms, end) { off = { from, to: dest, ms, t: now(), end }; }
  function enter(x) {
    const side = (x && x.from) || 'right', p = promise('move'), home = mover.at(); hush(); away = false;
    const done = () => { sink = 0; actor.act('idle'); o.emit('done', {}); settle('move', true); }; if (reduced) { mover.place(home); done(); return p; }
    if (side === 'bottom') { sink = 1.4; ready('move', 'idle', () => slide(1.4, 0, 500, done)); return p; }
    mover.place(outside(side)); actor.act(side === 'left' ? 'walkr' : 'walk'); const go = wait.move; ready('move', side === 'left' ? 'walkr' : 'walk', () => mover.to(home, { run: true }).then(ok => { if (wait.move !== go) return; if (ok) done(); else settle('move', false); })); return p;
  }
  function leave(x) {
    const side = (x && x.to) || 'right', p = promise('move'); cancel('move'); hush(); const home = mover.at(), done = () => { away = true; sink = 0; mover.place(home); o.emit('done', {}); settle('move', true); };
    if (reduced || away) { done(); return p; } if (side === 'bottom') { slide(0, 1.4, 420, done); return p; }
    const go = wait.move; mover.to(outside(side), { run: true }).then(ok => { if (wait.move !== go) return; if (ok) done(); else settle('move', false); }); return p;
  }

  // 两层都到齐才烘光照。旧回调即使已出队，也不能在收场后重建画布。
  let lighting = null;
  function dropLight() {
    const imgs = lighting;
    lighting = null;
    if (imgs) imgs.forEach(freeImage);
  }
  /* ---- 换主题、换镜头 ---- */
  function dress() {
    const n = theme(look, pal, mode, o.scene); if (n === T) return; dropLight(); if (old) old.g.free(); old = null; if (reduced || !ground.ready) ground.free(); else old = { g: ground, T, t: now() }; if (n.key !== T.key) { fx.free(); pic.free(); } T = n; ground = create(make); ground.prepare(goal, T, scale); born = null; ver++;
  }
  /* 镜头抬高压低要半秒，这半秒里地平线、脚一起挪，东西在地上的位置和大小不跟着变 */
  let shift = null; function turnTo(n) { const a = v.foot - v.hor, b = n.foot - n.hor; goal = n; if (Math.abs(a - b) > .5) v = { ...v, foot: v.hor + b, tall: v.tall * b / a }; shift = { v, t: now() }; }
  function setMode(m) { if (m === mode) return; mode = m; actor.setFade(cut(m)); turnTo(seat()); if (reduced) { v = { ...goal }; shift = null; } light = null; dress(); const h = homeOf(m, goal); /* 小游戏里站哪由玩法说了算，自己不走 */ if (!away && !/^play/.test(m)) { if (reduced) mover.place(h); else mover.to(h).then(() => { if (!mover.moving && /^walk/.test(actor.want || '')) actor.act('idle'); }); } mover.setView(goal); }

  /* ---- 每帧一次 ---- */
  function frame() {
    const t = now(), dt = clamp((t - lt) / 1000, 0, .09); lt = t;
    for (let g = 0; g < 50; g++) { let k = -1; jobs.forEach((j, i) => { if (j.t <= t && (k < 0 || j.t < jobs[k].t)) k = i; }); if (k < 0) break; jobs.splice(k, 1)[0].fn(); }
    if (off) { const u = clamp((t - off.t) / off.ms, 0, 1), e = 1 - Math.pow(1 - u, 3); sink = off.from + (off.to - off.from) * e; if (u >= 1) { const f = off.end; off = null; f(); } }
    if (born == null && ground.work(BAKE)) { born = t; ver++; readyPad(pad, goal.tall * 1.15); fx.ready(T, FUR[idOf(o.pet)], ...(T.kind === 'pic' && LAND[T.look] ? [LAND[T.look].g1 || LAND[T.look].lit] : []), ...(o.scene ? [WATER] : [])); }
    const moving = !!shift; if (moving) { const u = Math.min(1, (t - shift.t) / SHIFT); if (u < 1) v = L.mixView(shift.v, goal, ease(u)); else { v = { ...goal }; shift = null; } }
    if (!held && lift > 0) { const PU = puOf(L.toLand(v, mover.at()).d); liftV += pull() * dt; lift = Math.max(0, lift - liftV * dt / PU); if (!lift) { body.squash(-liftV * .22); liftV = 0; } }
    /* 镜头往前 */
    if (cam.to !== cam.s) { const d = cam.to - cam.s, ds = reduced || d < .02 ? d : d * (1 - Math.exp(-dt * 1.9)); cam.s += ds; }
    if (lag) { /* 最多落到镜头前 6，再落后就拉回镜头脚下正中，从底下钻过去；到站时最快 24。往前追和往旁边走是同一条直线，都同网页 */
      const g = mover.goal, a = L.toLand(v, mover.at()), b = g ? L.toLand(v, g) : a, far = a.d + cam.to - cam.s - 6; let X = a.X; if (lag > far) { lag = Math.max(0, far); X = 0; } lag = Math.max(0, lag + b.d - a.d);
      const dx = b.X - X, D = Math.hypot(dx, lag); lagV += (Math.min(mode === 'arrive' ? 24 : Math.max(20, D * 2.6), D * 3.4 + 1) - lagV) * (1 - Math.exp(-dt * 7)); const k = D ? Math.max(0, 1 - lagV * dt / D) : 0; lag *= k; X = b.X - dx * k;
      const end = D * k < .4; /* 差 .4 就停，剩下那一点留着，不跳过去 */ mover.carry(L.toPos(v, { X, d: end ? b.d - lag : b.d }), lagV, t); if (end) { lag = lagV = 0; if (/^walk/.test(actor.want || '') && !mover.moving) actor.act('idle'); }
    }
    carryOn(dt);
    const m = lag && mover.moving ? { moving: true, ...heading(L.toLand(v, mover.goal).X - L.toLand(v, mover.at()).X, -lag) } : mover.step(t); if (m.moving) { if (actor.want !== m.act || actor.wantFlip !== m.flip) { if (stepped !== m.act + m.flip) { actor.act(m.act, 0, { flip: m.flip }); stepped = m.act + m.flip; } } } else { stepped = null; if (lag > .3 && actor.want !== 'walkb') actor.act('walkb'); }
    if (!T.duel) body.world(puOf(14), T.kind === 'space' ? 18 : 34); const st = actor.step(t), b = body.step(t), p = spot(), land = L.toLand(v, p), q = { X: land.X, s: cam.s + land.d };
    speed = 0;
    if (was && !away && !reduced) {
      const dx = q.X - was.X, ds = q.s - was.s, L0 = Math.hypot(dx, ds);
      if ((m.moving || lag > .3 || /^play/.test(mode) && /^walk/.test(actor.want || '') && !actor.posed) && L0 > 1e-4 && L0 < 6) {
        if (petMode()) {
          speed = dt ? L0 / dt : 0;
          const color = speed > 13 && T.kind !== 'space' && (T.look === 'survival' ? WHITE : T.look === 'cyber' ? [140, 140, 140] : LAND[T.look].g1);
          if (!quiet) fx.walked(q, dx, ds, L0, { color });
        } else {
          if (!quiet) fx.walked(q, dx, ds, L0);
          if (T.kind !== 'space' && dt && L0 / dt > 13 && Math.random() < L0 / 1.35) fx.puff(q, 1);
        }
      }
      if (was.hop > .01 && b.hop <= .01 && was.hop0 > .25 && T.kind !== 'space') fx.puff(q, 3);
    }
    was = { ...q, hop: b.hop, hop0: b.hop > .01 ? Math.max(was && was.hop > .01 ? was.hop0 : 0, b.hop) : 0 };
    fx.step(dt, petMode() ? LAND[T.look] : T); fx.dt = (fx.dt || 0) + dt; if (old && t - old.t > RISE) { old.g.free(); old = null; }
    lay();
    const lively = petMode() && T.kind === 'space' || !reduced && (T.dust || T.kind === 'space' || T.kind === 'snow' || T.live), rising = !reduced && (old || born == null || t - born < RISE);
    const key = [away ? '' : actor.key(), b.hop.toFixed(3), [].concat(b.squash).map(n => n.toFixed(3)), b.lean.toFixed(3), b.soft ? [b.soft.x, b.soft.y, b.soft.dx, b.soft.dy].map(n => n.toFixed(4)) : '', swing.toFixed(3), p.x.toFixed(4), p.near.toFixed(4), sink.toFixed(3), lift.toFixed(3), card ? card.src || 1 : '', card && !reduced ? t >> 5 : '', v.hor.toFixed(1), v.tall.toFixed(1), cam.s.toFixed(3), things.ver, ver, tint.dark, tint.rim, tint.color, tint.gain ? tint.gain.key : '', fx.live || rising ? t : lively ? Math.floor(t / AMB) : ''].join();
    if (key === last || (st.name && sheets && !sheets.get(st.name))) return false; last = key; s.st = st; s.body = { ...b, swing }; return true;
  }

  /* ---- 画 ---- */
  const imK = name => { const im = s.sheets.get(name), [c, r] = gridOf(name), w = im.width / c; return w / cellOf(w, im.height / r).w * 330; };   // 这张图里身子有多少像素高
  function petBuf(r) { // 要压暗、描边或者有倒影时，先单独画在一张小画布上
    const w = r.tall * 1.7, h = r.tall * 1.7, k = Math.min(scale, 1.2 * imK(s.st.name) / r.tall, 1300 / w), pw = Math.ceil(w * k), ph = Math.ceil(h * k), fy = h - r.tall * .2; if (!buf || buf.w !== pw || buf.h !== ph) { if (!buf) buf = { c: make(pw, ph), t: null }; else { buf.c.width = pw; buf.c.height = ph; } buf.w = pw; buf.h = ph; buf.key = ''; buf.x = buf.c.getContext('2d'); } const x = buf.x, key = [actor.key(), k, r.tall, s.body.squash, s.body.lean, s.body.swing, s.body.soft && Object.values(s.body.soft), tint.dark, tint.rim, tint.color].join(); if (buf.key === key) return { c: buf.c, k, w, h, fy }; buf.key = key; x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, pw, ph); x.setTransform(k, 0, 0, k, 0, 0); const ok = paintPet(x, s.st, sheets, { x: w / 2, y: fy, tall: r.tall }, { squash: s.body.squash, lean: s.body.lean, soft: s.body.soft, swing: s.body.swing, pin, pad });
    if (ok && (tint.dark || tint.rim)) { /* 从骰子那边照过来：右下亮，左上暗，和原型 PET_FS 一个方向 */
      if (!buf.t || buf.t.width !== pw || buf.t.height !== ph) { if (buf.t) { buf.t.width = pw; buf.t.height = ph; } else buf.t = make(pw, ph); } const e = buf.t.getContext('2d'), cw = r.tall * 480 / 330, ch = r.tall * 508 / 330, d = [cw * .0154, ch * .0132]; e.setTransform(1, 0, 0, 1, 0, 0); e.globalCompositeOperation = 'source-over'; e.clearRect(0, 0, pw, ph); if (tint.rim) { e.drawImage(buf.c, 0, 0); e.globalCompositeOperation = 'source-in'; e.fillStyle = tint.color; e.fillRect(0, 0, pw, ph); e.globalCompositeOperation = 'destination-out'; e.drawImage(buf.c, -d[0] * k, -d[1] * k); e.globalCompositeOperation = 'source-over'; }
      const cx = w / 2, cy = fy - ch * (.5 - CELL_FOOT), g = x.createLinearGradient(cx - .7 * cw * .6, cy - .6 * ch * .6, cx + .7 * cw * .6, cy + .6 * ch * .6), li = x.createLinearGradient(cx - .7 * cw * .6, cy - .6 * ch * .6, cx + .7 * cw * .6, cy + .6 * ch * .6); for (let i = 0; i <= 4; i++) { const u = clamp(.55 + (i / 4 - .5) * 1.0, 0, 1); g.addColorStop(i / 4, 'rgba(0,0,0,' + (tint.dark * (1 - clamp(tint.rim * u, 0, 1))).toFixed(3) + ')'); li.addColorStop(i / 4, rgba(tint.color, tint.rim * u * .22)); }
      x.globalCompositeOperation = 'source-atop'; x.fillStyle = g; x.fillRect(0, 0, w, h); if (tint.rim) { x.fillStyle = li; x.fillRect(0, 0, w, h); } x.globalCompositeOperation = 'source-over'; if (tint.rim) { x.globalAlpha = Math.min(1, tint.rim * .9); x.drawImage(buf.t, 0, 0, w, h); x.globalAlpha = 1; } }
    return ok && { c: buf.c, k, w, h, fy };
  }
  /* 灯照得比原图还亮的那一份：自己再叠一层在自己上面，叠几成由 gain 说（run-win 每刻算好）。x y 是照原图那么高算的，脚底正中是 0，往上为正；r 有就是一圈一圈的，没有就从 (x, y) 到 (x1, y1) */
  let glow = null; function gainBuf(m, r) {
    const q = tint.gain, key = buf.key + q.key; if (!glow || glow.c.width !== buf.w || glow.c.height !== buf.h) { if (glow) glow.c.width = glow.c.height = 1; const c = make(buf.w, buf.h); glow = { c, x: c.getContext('2d'), key: '' }; } if (glow.key === key) return glow.c; glow.key = key;
    const x = glow.x, X = v => m.w / 2 + v * r.tall, Y = v => m.fy - v * r.tall, g = q.r ? x.createRadialGradient(X(q.x), Y(q.y), 0, X(q.x), Y(q.y), q.r * r.tall) : x.createLinearGradient(X(q.x), Y(q.y), X(q.x1), Y(q.y1)); q.at.forEach((a, i) => g.addColorStop(i / (q.at.length - 1), 'rgba(0,0,0,' + a + ')'));
    x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'copy'; x.drawImage(m.c, 0, 0); x.globalCompositeOperation = 'destination-in'; x.setTransform(m.k, 0, 0, m.k, 0, 0); x.fillStyle = g; x.fillRect(0, 0, m.w, m.h); return glow.c;
  }
  const castBuf = r => { const m = s.st && s.st.name && petBuf(r); return m ? { ...m, key: buf.key } : null; };
  const wetPic = () => { if (!T.wet) return null; const im = things.pic(wetOf(T.look)); return im && im.width ? im : null; };
  function paint(x) {
    const t = now(), sec = t / 1000 % 900, rise = born == null ? 0 : reduced ? 1 : clamp((t - born) / RISE, 0, 1), r = rect(), bob = petMode() ? (reduced ? 0 : T.kind === 'space' ? Math.sin(t / 1900) * .25 : Math.abs(Math.sin(t / 300)) * clamp(speed / 13, 0, 1) * .16) : T.duel || reduced || !(cam.to - cam.s) ? 0 : Math.abs(Math.sin(t / 300)) * clamp((cam.to - cam.s) / 8, 0, 1) * .16 + dip, C = { s: cam.s, top: s.top, light, still: reduced, alpha: rise };
    
    if (old) { if (!old.T.duel) { x.globalAlpha = 1; x.fillStyle = old.T.sky; x.globalAlpha = T.duel ? 1 - rise : 1; x.fillRect(0, 0, W, H); x.globalAlpha = 1; } old.g.paintGround(x, v, old.T, sec, { ...C, alpha: T.duel ? 1 - rise : 1 }); }
    if (!T.duel) { x.globalAlpha = old && old.T.duel ? rise : 1; if (!old || old.T.duel) { x.fillStyle = T.sky; x.fillRect(0, 0, W, H); } else { x.globalAlpha = rise; x.fillStyle = T.sky; x.fillRect(0, 0, W, H); } x.globalAlpha = 1; }
    if (T.kind === 'space') fx.stars(x, v, reduced && !petMode() ? 0 : sec, rise);
    if (T.floor) {
      const top = v.hor - H * .08, g = x.createLinearGradient(0, top, 0, H);
      g.addColorStop(0, rgba(T.floor[0], 0)); g.addColorStop(.1, rgba(T.floor[0], rise * .45));
      g.addColorStop(.22, rgba(T.floor[0], rise)); g.addColorStop(1, rgba(T.floor[1], rise));
      x.fillStyle = g; x.fillRect(0, top, W, H - top);
    }
    // 场景图沿用原来的光影；脚印和雾只取宠物地面的参数。
    const land = petMode() && T.kind === 'pic' && LAND[T.look];
    const tracks = land ? { ...T, sh: land.sh, step: land.step, life: land.life } : T;
    x.save(); /* 走路时镜头一起一伏，照网页整个画面都动：地面绕地平线拉一点，立着的东西和宠物按远近各挪一点 */ const up = bob / L.EYE; if (up) { r.y += (r.y - v.hor) * up; x.translate(0, v.hor); x.scale(1, 1 + up); x.translate(0, -v.hor); } ground.paintGround(x, v, T, sec, C); if (T.kind === 'pic') pic.shine(x, v, T, dice, eye, rise); fx.low(x, v, tracks, sec, cam, rise, reduced, T.duel ? light : null);
    const vs = { ...v, tall: goal.tall }, vt = { ...vs, foot: v.foot + (v.foot - v.hor) * up }; /* 别的东西大小按镜头停下来以后算：网页里只有宠物会跟着变大变小 */ things.shadows(x, vs, land || T, T.kind === 'pic' ? { make, shadow: (c, w, l, d, rx, rz, q, a, e) => pic.stand(c, w, T, l, rx, e.h, a) } : fx, 1);
    const part = things.split(grip || toss ? 99 : r.near); if (!away && (!petMode() || s.st?.name)) { const p = spot(), q = L.toLand(v, p), h = s.body.hop + r.up, k = clamp(1 - h * 5 / 9, .45, 1) * r.tall / L.pxAt(v, q.d); if (T.kind === 'pic') { if (!sink) pic.tread(x, v, T, { x: r.x, y: r.y, tall: r.tall, up: h }, q, castBuf(r), rise); } else if ((T.kind !== 'space' || T.floor) && !sink) fx.shadow(x, v, q, q.d, .62 * k, .27 * k, T, .55); }
    x.restore();
    const need = !away && s.st && s.st.name && (T.wet > .3 || tint.dark || tint.rim || tint.gain), m = need && petBuf(r); if (m && T.kind === 'pic') pic.mirror(x, v, T, r, s.body.hop + r.up, m, wetPic(), scale, reduced ? 0 : sec, eye, rise);
    if (focus) pic.gather(x, v, focus.x, focus.y, focus.r, focus.g, rise);
    if (T.kind === 'pic' && dice.length) pic.dice(x, v, T, dice, wetPic(), scale, reduced ? 0 : sec, eye, rise);
    if (T.live && !reduced) pic.live(x, v, T, sec, rise);
    things.paint(x, vt, part.back, 1);
    /* 网页的宠物是一张朝着镜头转的面片：站在边上时，靠外的脚低一点。头上的纸一起斜 */
    x.save(); if (!T.duel) { const q = L.toLand(v, spot()), a = Math.atan2(q.X, q.d), sk = (L.EYE - r.tall / L.pxAt(v, q.d) * .4) * Math.sin(a) * Math.cos(a) / q.d; x.transform(1, sk, 0, 1, 0, -sk * r.x); }
    /* 纸插在头后面，照原型 */
    const cap = !away && (!petMode() || s.st?.name) && !sink && cardBox(r); if (cap) { const n = warp(s.body.soft, s.body.lean)(0, size.top), sw = s.body.swing || 0; x.save(); x.translate(cap.x, cap.y); if (sw) { const y = (size.top - pin) * r.tall; x.translate(y * -Math.sin(sw), y * (1 - Math.cos(sw))); x.rotate(-sw); } x.translate(n[0] * r.tall, (size.top - n[1]) * r.tall); x.rotate(sw * .3); x.drawImage(cap.im, -cap.w / 2, -cap.h / 2, cap.w, cap.h); x.restore(); }
    if (!away && s.st && s.st.name) { const hop = s.body.hop + r.up; if (m && (tint.dark || tint.rim)) x.drawImage(m.c, r.x - m.w / 2, r.y - hop * r.tall - m.fy, m.w, m.h); else paintPet(x, s.st, sheets, r, { ...s.body, hop, shadow: 0, pin, pad });
      const g = m && tint.gain && gainBuf(m, r); if (g) { x.globalCompositeOperation = 'lighter'; x.drawImage(g, r.x - m.w / 2, r.y - hop * r.tall - m.fy, m.w, m.h); x.globalCompositeOperation = 'source-over'; } } x.restore();
    things.paint(x, vt, part.front, 1); fx.high(x, v, T, sec, fx.dt || 0, cam, rise, reduced); fx.dt = 0;
    /* 最上面一截淡进天色，照网页 .pm__3d 的遮罩：120 以上全是天，230 以下全露出来 */
    if (!T.duel) { const g = x.createLinearGradient(0, VEIL[0], 0, VEIL[1]); g.addColorStop(0, rgba(T.sky, rise)); g.addColorStop(1, rgba(T.sky, 0)); x.fillStyle = g; x.fillRect(0, 0, W, VEIL[1]); }
  }

  const s = {
    top: 0, st: null, body: { hop: 0, squash: 0, lean: 0 }, frame, paint, to, enter, leave, say, hush, box,
    act(n, ms, x) { if (away) return; stopWalk(); mover.stop(); actor.act(n, ms, x); }, pose(n, f, x) { if (away) return; stopWalk(); mover.stop(); actor.pose(n, f, x); },
    put(q) { off = null; sink = 0; const had = mover.moving; mover.place(q); if (had && /^walk/.test(actor.want || '')) actor.act('idle'); }, at: () => spot(),
    shade(q) { tint = { dark: clamp((q && q.dark) || 0, 0, 1), rim: clamp((q && q.rim) || 0, 0, 1), color: (q && q.color) || WHITE, gain: (q && q.gain) || null }; },
    /* ---- 手指。位置都是组件里的 css px ---- */
    /* 按住：手指下面那一块陷下去；挪：毛跟着歪；松手：弹回来。不在身上返回 false */
    /* 接下来多半要用的那张图先取着（点 → poke，摸 → sleep，松手 → cheer），换动作才不会慢半拍 */
    press(px, py) { if (away) return false; const q = local(px, py); body.press(q.x, q.y); actor.warm(['poke']); return true; },
    stroke(px, py, dx, dy, still) { const q = local(px, py); if (away || q.y > size.top + .07 || q.y < -.05 || Math.abs(q.x) > .6) { if (!still) body.slip(); return false; } body.drag(q.x, q.y, dx / q.t, -dy / q.t, still); if (!still) actor.warm([actor.want === 'sleep' ? 'cheer' : 'sleep']); return true; },
    loose() { body.loose(); actor.warm([]); },
    /* 点一下：头顶往下按，肚子往旁边推，脚不变形。返回点到了哪儿 */
    prod(px, py) { const q = local(px, py), d = q.x > 0 ? -1 : 1, z = zoneOf(o.pet, q.y); if (z === 'head') { body.kick(0, -5, q.x, q.y); body.squash(-3.4); return 'head'; } if (z === 'foot') { body.kick(0, 0, q.x, q.y); return z; } body.kick(d * 4, 0, q.x, q.y); body.lean(d * 2.2 / 2.4); body.squash(-1.6); return 'belly'; },
    /* 从手指那里飘一撮毛 */
    tuft(px, py) { if (reduced || away) return; const q = local(px, py), l = L.toLand(v, mover.at()), PU = puOf(l.d); fx.puff({ X: l.X + q.x * PU, s: cam.s + l.d - .3 }, 1, FUR[idOf(o.pet)], (q.y + rect().up + s.body.hop) * PU); },
    /* 拎着跟手指走；松手给手指的快慢（px/秒，y 往上为正），落地才回：fly 飞远了 / drop 从高处摔下来 / land 站稳了 */
    hold(px, py) { if (away) return; if (!grip) { stopWalk(); mover.stop(); toss = null; settle('toss', false); held = true; body.squash(4); grip = {}; } grip.x = px; grip.y = py; },
    fling(vx, vy) {
      const p = promise('toss'), g = grip; grip = null; body.loose(); if (!g) { settle('toss', false); return p; }
      const k = 1 / L.pxAt(v, L.toLand(v, homeOf(mode, v)).d); toss = { vx: clamp(vx * k, -14, 14), vf: clamp(vy * k * .9, 0, 26), v: clamp(vy * k * .7, -4, 22), hi: lift * puOf(L.toLand(v, mover.at()).d) }; if (reduced) for (let i = 0; i < 600 && toss; i++) carryOn(1 / 60);   /* 不演过程，结果照样算 */ return p;
    },
    /* 离地多高，地面单位 */
    get high() { return lift * puOf(L.toLand(v, mover.at()).d); },
    get flying() { return !!toss; },
    hop(n) { body.hop(n); const r = body.rise(n); leap = { up: r.up, end: now() + r.ms }; if (bub && r.up > bub.up) { bub.up = r.up; bub.fit = null; /* 头顶矮了一截，重排一次 */ lay(); } }, squash: n => body.squash(n), lean: n => body.lean(n), tuck() {},
    good(x) { const p = promise('quiz'); cancel('quiz'); x = x || {}; const one = x.first !== false; s.act(one ? 'cheer' : 'talk', one ? 2600 : 1700); if (one) { body.hop(2); after('quiz', 620, () => body.hop(1)); } const more = say(x.line || line(one ? 'ok' : 'ok2')); after('quiz', reduced ? 0 : (one ? 2600 : 2200) + more, () => settle('quiz', true)); return p; },
    bad(x) { const p = promise('quiz'); cancel('quiz'); x = x || {}; s.act('sad', 2600); const more = say(x.line || line(x.hint ? 'hint' : x.hp === 1 ? 'one' : 'bad'), { ms: x.hint ? 6000 : 2200, tap: x.hint }); if (bub) bub.hint = !!x.hint; after('quiz', reduced ? 0 : (x.hint ? 6000 : 2700) + more, () => settle('quiz', true)); return p; },
    gone() { jobs = []; settle('quiz', false); settle('move', false); hush(); mover.stop(); body.reset(); off = null; sink = 0; lift = liftV = swing = swingV = 0; grip = toss = null; settle('toss', false); if (!away) actor.act('idle'); },
    /* 点到了什么：气泡、宠物、东西的 id */
    tap(px, py) { const b = box(); if (!away && py > b.top - 6 && py < b.bottom + 8 && Math.abs(px - b.x) < Math.max(26, b.w)) { o.emit('feel', { name: 'press' }); o.emit('act', { type: 'pet.tap' }); return 'pet'; } return ''; },
    room(k) { high = k || 0; lay(); }, roof(y) { roof = y || 0; lay(); }, wall(x) { wall = x || 0; },
    bubble() { if (turn() || !bub || !bub.tap) return; const h = bub.hint; o.emit('feel', { name: 'press' }); hush(); if (h) { o.emit('act', { type: 'pet.hint' }); cancel('quiz'); settle('quiz', true); } else o.emit('act', { type: 'pet.say.tap' }); },
    /* 地面自己的几样 */
    things(a) { things.set(a); }, warm(a) { things.warm(a); },
    /* 离地几个身高。给 0 就松手，自己掉下来，落地压一下；减弱动态直接落地 */
    raise(h, f) { flat = f; h = Math.max(0, h || 0); if (h) { held = true; lift = h; liftV = 0; } else { held = false; if (reduced) lift = liftV = 0; } },
    /* 头上顶一张图；不给就拿掉 */
    carry(src) { card = src ? (typeof src === 'string' ? { src } : { img: src }) : null; ver++; }, road(n, at) { if (at != null) cam.s = cam.to = at; n = Math.max(0, n || 0); cam.to += n; if (reduced) cam.s = cam.to; else lag += n; },
    ripple(q) { if (reduced || quiet) return; const l = L.toLand(v, q); fx.ring({ X: l.X, s: cam.s + l.d }, q.v); }, puff(q) { const c = q.wet ? WATER : q.color; if (reduced || T.kind === 'space' && !c) return; const l = L.toLand(v, q); fx.puff({ X: l.X, s: cam.s + l.d }, q.n || 3, c, (q.up || 0) * toScreen(v, q).tall / L.pxAt(v, l.d)); },
    halo(q) { if (quiet || reduced && !q.tap) return; const l = L.toLand(v, q); fx.halo({ X: l.X, s: cam.s + l.d }, q.big); },
    glow(q) { if (!q) { light = null; } else { const h = homeLight(goal), a = q.die && L.toLand(goal, q.die), b = q.pet && L.toLand(goal, q.pet); light = { die: a || h.die, pet: b || h.pet, dc: q.dc, da: q.da || 0 }; } ver++; },
    /* 镜头动了多少，地面单位。只有纸本掷骰的地跟着动 */
    gaze(q) { const a = q && (q.dz || q.dx) ? { dz: q.dz || 0, dx: q.dx || 0 } : null; if (a && eye ? Math.abs(a.dz - eye.dz) + Math.abs(a.dx - eye.dx) < .002 : a === eye) return; eye = a; if (T.kind === 'pic') ver++; },
    tidy(on, chat) {
      if (petMode() && typing !== !!chat) {
        typing = !!chat;
        turnTo(seat());
        if (reduced) { v = { ...goal }; shift = null; }
        mover.setView(goal);
        ver++;
      }
      on = !!on; if (on === quiet) return; quiet = on; if (on) { fx.clear(); ver++; } },
    slim() {},
    /* 台上现在有哪几颗骰子、压在哪、多亮，见 pic.js。只有场景图用 */
    /* 场景图换上了、台上静着：把远骰子照亮的那片路做好。它站的地方是定的（run-duel/engine/stage.js 的 rx、Rd）。srcs 是中、近两层在手机里的地址 */
    gild(srcs) {
      if (mode !== 'duel' || !T.sunAt || !T.sunAt.far || pic.gilt || !o.load) return;
      dropLight();
      const ims = lighting = srcs.map(() => o.load());
      if (ims.some(im => !im)) { dropLight(); return; }
      let left = ims.length;
      ims.forEach((im, i) => {
        if (lighting !== ims) return;
        im.onerror = () => { if (lighting === ims) dropLight(); };
        im.onload = () => {
          if (lighting !== ims || --left) return;
          try {
            const d = homeLight(goal).pet.d - 5, U = L.pxAt(goal, d);
            pic.gild(goal, T, { x: W * .75, y: L.yOfD(goal, d), r: 2.75 * U }, ims);
            ver++;
          } finally { dropLight(); }
        };
        im.src = srcs[i];
      });
    },
    /* 灯收到骰子周围：{x, y, r, g}，g 是 0 就不收 */
    focus(q) { const g = q && q.g > .01 ? q : null; if (!g && !focus || g && focus && Math.abs(g.g - focus.g) + Math.abs(g.x - focus.x) + Math.abs(g.y - focus.y) < .004) return; focus = g; ver++; },
    /* 骰子砸地那一下，地和宠物跟着镜头一沉。n 和骰子那块画布的 view.bob 是同一个数 */
    dip(n) { if (n === dip) return; dip = n; ver++; },
    /* 屏上这一点的地有多湿，0～1：骰子砸在水里还是干地上 */
    damp(X, Y) { const im = T.kind === 'pic' && T.wet && wetPic(); return im ? pic.damp(v, T, im, eye, X, Y) : 0; },
    dice(a) { if (T.kind !== 'pic') return; const k = a.map(q => [q.x, q.y, q.cy, q.r].map(n => n.toFixed(1)) + ',' + q.up.toFixed(2) + ',' + q.lit.toFixed(2) + ',' + (q.brk || 0).toFixed(2) + ',' + (q.k == null ? '' : q.k.toFixed(2)) + ',' + q.c + q.q.map(n => n.toFixed(2)) + q.t).join('|'); if (k === rolled) return; rolled = k; dice = a; ver++; },
    skin(l, p) { look = l; pal = p; dress(); }, setMode, setScale(k) { if (k === scale) return; scale = pad.k = k; ground.prepare(goal, T, scale); born = null; ver++; },
    setReduced(b) { reduced = !!b; actor.setReduced(b); body.setReduced(b); mover.setReduced(b); if (b) { fx.clear(); cam.s = cam.to; lag = lagV = 0; v = { ...goal }; shift = null; if (off) { const f = off.end; off = null; f(); } } ver++; },
    resize(w, h) { if (w === W && h === H) return; W = w; H = h; goal = seat(); v = { ...goal }; shift = null; mover.setView(goal); light = null; fx.free(); ground.prepare(goal, T, scale); born = null; ver++; lay(); },
    repaint() { last = ''; }, pause() { clock.pause(); if (sheets) sheets.clear(); }, resume() { if (clock.paused) { clock.resume(); lt = now(); last = ''; if (!ground.ready) { ground.prepare(goal, T, scale); } } },
    /* 隔一帧再做 */
    soon(fn) { after('soon', 34, fn); },
    /* 气泡淡掉用多久，见 index.wxss 的 is-bye */
    fade(fn) { cancel('fade'); after('fade', 250, fn); },
    stop() { dropLight(); s.gone(); clock.pause(); if (sheets) sheets.clear(); if (old) old.g.free(); old = null; ground.free(); born = null; fx.free(); pic.free(); things.clear(); card = null; if (pad.c) { pad.c.width = pad.c.height = 1; pad.c = pad.x = null; } if (buf) { buf.c.width = buf.c.height = 1; if (buf.t) buf.t.width = buf.t.height = 1; buf = null; } if (glow) { glow.c.width = glow.c.height = 1; glow = null; } last = ''; },
    /* 它有没有得画了；图取不到也算，免得一直等 */
    seen() { return !!actor.state.name || sheets && sheets.failed('idle'); },
    sheets, actor, get view() { return v; }, get ready() { return ground.ready && born != null; }, get pending() { return Object.keys(wait).length; }, get jobs() { return jobs.length; }, get cam() { return cam; }, get theme() { return T; }, get pics() { return things.size; }
  };
  actor.act('idle'); return s;
}
module.exports = { createScene };
