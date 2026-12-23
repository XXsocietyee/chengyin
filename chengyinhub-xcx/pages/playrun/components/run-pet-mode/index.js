/* 宠物模式：盖在故事页上面的一屏。属性、事件、怎么接看 HOOK.md。
   这里只管三件事：把手势交给纯逻辑（leg / games / ball / reward），把结果摆到画面上，把该问外面的事用 act 发出去。
   不定位，不发请求，不加幸运也不加提示。所有定时都在 this.k 里，收起时一次清干净。 */
const base = require('../../core/base-behavior.js'), { petOf, petLine } = require('../../core/pet.js'), { lookOf } = require('../../core/look.js'), K = require('./ink.js');
const C = require('./cam.js'), T = require('./things.js'), L = require('./leg.js'), W = require('./lines.js'), G = require('./games/index.js'), R = require('./reward.js'), B = require('./ball.js'), I = require('./icons.js'), art = require('./art.js'), { createClock } = require('./clock.js');
const FRAME = 33, HOME = { free: { x: 0, near: .99 }, arrive: { x: -.42, near: .99 } }, IDLE = 5000, SNACK = 3;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), n1 = v => Math.round(v * 10) / 10;
const place = (b, more) => 'transform:translate3d(' + n1(b.left) + 'px,' + n1(b.top) + 'px,0)' + (more || '') + ';width:' + n1(b.w) + 'px;height:' + n1(b.h) + 'px';

Component({
  behaviors: [base],
  data: {
    on: false, vars: '', skinCls: '', face: 'road', mode: 'free', home: { pos: HOME.free }, top: 96, name: '', ic: {}, cue: {},
    prop: null, held: null, part: null, asks: [], snack: SNACK, ballOut: false, ballDrag: '', ckDrag: '', demo: '', ping: null, ball: null, bite: null,
    things: [], marks: [], dial: null, hint: null, prog: null, bar: null, btn: null, finder: false, log: [], dots: false, options: [], pick: false, flash: 0, stamp: null, end: null, gift: null
  },
  lifetimes: { attached() { this.up = 1; if (this.data.show) this.open(); }, detached() { this.shut(); this.up = 0; } },
  pageLifetimes: { show() { if (this.k) this.k.resume(); }, hide() { this.lift0(); if (this.k) this.k.pause(); } },
  observers: {
    show(v) { if (this.up) { if (v) this.open(); else this.shut(); } },
    'look, pet, reduced'() { if (this.data.on) this.paint(); },
    data() { if (this.data.on) this.road(); },
    run(v) { if (this.data.on && this.rw) this.pay(R.onRun(this.rw, v)); }
  },
  methods: {
    noop() {},
    /* ---------- 进来、出去 ---------- */
    open() {
      if (this.data.on) return; const d = this.data.data || {}, w = this.size();
      this.k = createClock(); this.seq = this.seq || {}; this.mem = this.mem || L.create(); this.rw = this.rw || R.create(); this.w = w.w; this.h = w.h; this.job = 0; this.touchAt = 0; this.taps = 0; this.gs = null; this.playing = this.digging = this.waitNext = this.busyTill = this.humAt = this.roamAt = this.slept = 0; this.demoAt = -1e9; this.todo = []; this.lateOff = null; this.rw = R.onRun(this.rw, this.data.run).mem;
      if (this.snack == null) this.snack = d.snack == null ? SNACK : d.snack;
      this.setData({ on: true, top: w.top, snack: this.snack, face: 'road', ballOut: false, end: null }, () => {
        if (!this.data.on) return; this.paint(); const met = this.met; this.met = 1; this.tell('act', 'talk', 1900); this.road(1); this.busyTill = this.k.now() + 900; if (this.data.face === 'road') this.say(met ? 'back' : 'hello');
        this.last = this.k.now() - IDLE + 900; this.k.every(1000, () => this.tick());
      });
    },
    shut() {
      if (!this.k) return; this.job++; this.k.clear(); this.k = null; this.gs = null; this.g = null; this.touch = null; this.drag = null; this.flying = null; this.fxAt = 0;
      if (this.digging || (this.todo || []).some(e => e.k === 'dig')) delete this.mem.said.dig;   // 还没刨出来就收了，下次再刨
      this.digging = 0; this.todo = [];
      const p = this.selectComponent && this.selectComponent('#pet'); if (p && p.stop) p.stop();
      if (this.up) this.setData({ on: false, things: [], marks: [], dial: null, hint: null, prog: null, bar: null, btn: null, log: [], dots: false, options: [], stamp: null, end: null, gift: null, ball: null, bite: null, ping: null, finder: false });
    },
    /* 回到故事：锚点原样还回去 */
    close() { if (!this.k) return; const a = (this.data.data || {}).anchor; this.shut(); this.fireDone({ anchor: a, snack: this.snack }); },
    size() {
      const w = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync(), m = wx.getMenuButtonBoundingClientRect ? wx.getMenuButtonBoundingClientRect() : null;
      return { w: w.windowWidth || 390, h: w.windowHeight || 844, top: Math.round((m && m.bottom ? m.bottom : (w.statusBarHeight || 44) + 40) + 10) };
    },
    paint() {
      const k = lookOf(this.data.look), c = K.ink(k);
      this.ground = k; this.setData({ vars: K.vars(k), skinCls: 'rm--' + k, name: petOf(this.petId()).name, ic: { close: I.close(c.ink), retry: I.retry(c.ink) }, cue: { turn: I.cue('turn', I.CUE[k]), tap: I.cue('tap', I.CUE[k]), up: I.cue('up', I.CUE[k]), side: I.cue('side', I.CUE[k]) } });
    },
    petId() { const r = this.data.run; return r && r.pet || this.data.pet; },
    /* 叫宠物做事。方法名见 run-pet/API.md */
    tell(m, a, b, c) { const p = this.selectComponent('#pet'); return p && p[m] ? p[m](a, b, c) : undefined; },
    say(key, line) { this.speak([line || W.pick(this.seq, key)]); },
    speak(lines) { const id = this.talk = (this.talk || 0) + 1, go = i => { if (!this.k || this.talk !== id || i >= lines.length) return; const t = petLine(lines[i], this.petId()), ms = 1700 + t.length * 90; this.tell('say', t, { ms }); if (lines[i + 1]) this.k.after(ms, () => go(i + 1)); }; go(0); },
    tone(hz, sec, vol) { this.triggerEvent('feel', { name: 'pet.tone', hz, ms: Math.round(sec * 1000), vol }); },
    leg() { const d = this.data.data || {}; return L.has(d.leg) ? d.leg : null; },
    /* 自己先记一笔，外面的 leg 还没更新也不会重复 */
    mine() { const k = this.mem.key; return this.my && this.my.key === k ? this.my : (this.my = { key: k, got: 0, done: 0, part: '' }); },
    got() { const l = this.leg(); return !!(l && (l.got || !l.part || this.mine().got)); },
    won() { const l = this.leg(); return !!(l && (l.done || this.mine().done)); },

    /* ---------- 路上 ---------- */
    road(first) {
      const l = this.leg(), was = this.mem.key, r = L.update(this.mem, l && this.mine0(l)); this.mem = r.mem;
      if (was !== r.mem.key && was != null) { if (this.gs) this.leave(); this.my = null; this.digging = 0; this.job++; this.playing = 0; this.todo = []; this.setData({ held: null, end: null, gift: null, stamp: null, face: 'none' }); }
      if (this.gs || this.data.face === 'end') return;
      const at = !!(l && L.here(l)), face = at ? 'arrive' : 'road', turned = face !== this.data.face;
      this.setData({ face, mode: at ? 'arrive' : 'free', home: { pos: at ? HOME.arrive : HOME.free } }); if (turned || first) this.tell('put', at ? HOME.arrive : HOME.free);
      const u0 = this.wayU == null || was !== r.mem.key || first ? r.mem.u : this.wayU; this.wayU = r.mem.u; if (r.mem.u > u0) this.tell('road', L.ROAD * (r.mem.u - u0));   // 地往后退，和东西走近是同一段路
      this.scene(); this.tray(); (this.todo = first ? [] : this.todo || []).push(...r.events); this.next();
    },
    mine0(l) { const m = this.my, k = L.keyOf(l); return m && m.key === k && m.got && !l.got ? Object.assign({}, l, { got: true }) : l; },
    /* 立着的东西：走近一米它就近一米 */
    scene() {
      const l = this.leg(); if (!l || !(l.thing || l.word)) return this.setData({ prop: null });
      const c = C.make(this.w, this.h, this.data.mode), o = T.of(l), d = L.away(this.mem.u), x = Math.min(2.4, Math.max(0, 9.2 - o.w * o.k * .56)), b = C.box(c, C.put(c, d, x, 0, o.w * o.k, o.h * o.k));
      this.propBox = b; this.setData({ prop: { src: art.src((this.data.data || {}).art, l.thing ? 'o:' + l.thing : ''), text: l.thing ? '' : l.word, st: place(b) + ';font-size:' + n1(b.h / 1.16) + 'px', far: this.mem.u < 1 } });
    },
    tray() {
      const l = this.leg(), a = (this.data.data || {}).art, at = this.data.face === 'arrive', play = !!l && G.can(l), show = play && this.got() && !this.won() && (l.part || at);
      this.setData({ part: show ? { src: art.src(a, l.part ? 'p:' + l.part : l.thing ? 'o:' + l.thing : ''), text: l.part || l.thing ? '' : l.word || '', now: at, label: at ? W.VERB[l.play] || '' : W.PN[l.part] || '' } : null, todoGame: at && play && !this.won(), asks: at ? [] : W.asks(this.ctx()), snack: this.snack });
    },
    ctx() { const l = this.leg(), d = this.data.data || {}; return { m: l ? (l.m == null ? l.m0 : l.m) : null, arrived: !!(l && L.here(l)), thing: l ? W.ON[l.thing] || l.word || '' : '', verb: l && G.can(l) ? W.VERB[l.play] : '', voice: d.voice || '' }; },
    /* 一件一件演，不挤在一起 */
    next() {
      if (!this.k || this.playing || this.gs || !this.todo || !this.todo.length) return; const now = this.k.now(); if (now < (this.busyTill || 0) || this.touch) { if (!this.waitNext) { this.waitNext = 1; this.k.after(300, () => { this.waitNext = 0; this.next(); }); } return; }
      const e = this.todo.shift(), k = this.k; if (e.k === 'dig') { this.dig(); return; }
      if (e.k === 'chat') { this.tell('act', 'talk', 1900); this.say('chat'); } else if (e.k === 'near') { this.tell('act', 'sniff', 3200); this.say('near', e.line); } else { this.tell('act', 'cheer', 1500); this.fireFeel('win'); this.say('here'); }
      this.busyTill = now + (this.data.reduced ? 300 : 2200); k.after(100, () => this.next());
    },
    async dig() {
      const id = ++this.job, k = this.k, fast = this.data.reduced, live = () => this.k === k && this.job === id; this.playing = this.digging = 1; const at = this.data.face === 'arrive' ? { x: -.3, near: .84 } : { x: .5, near: .84 };
      await this.tell('to', at); if (!live()) { this.playing = 0; return; }
      this.tell('act', 'sniff'); for (let i = 0; i < 6 && live(); i++) { this.tell('squash', -1.4); this.tone(130 + i * 11, .05, .08); this.fireFeel('tick'); if (!await k.wait(fast ? 10 : 210)) break; }
      this.playing = 0; if (!live()) return; this.digging = 0; const l = this.leg(); if (!l) return;
      this.setData({ held: { src: art.src((this.data.data || {}).art, 'p:' + l.part), st: '' } }); this.tell('hop', 2); this.say('dig'); this.fireFeel('hit'); this.tone(784, .3, .14); this.tell('pose', 'cheer', 5); this.last = k.now() - IDLE; this.demoAt = -1e9;
      await this.tell('to', HOME[this.data.mode]); if (live() && this.data.held) { this.tell('pose', 'cheer', 5); this.onHead(); } this.busyTill = k.now() + 600; this.next();
    },
    /* 顶在头上的那块，位置跟着身子走 */
    onHead() { const b = this.body(), s = 66; if (this.data.held) this.setData({ 'held.st': 'transform:translate3d(' + n1(b.x - s / 2) + 'px,' + n1(b.top - s - 6) + 'px,0)' }); },
    body() { const b = this.tell('box'); if (b && b.h) return b; const c = C.make(this.w, this.h, this.data.mode), p = this.tell('at') || HOME.free, t = c.tall * p.near, y = c.hor + (c.foot - c.hor) * p.near; return { x: c.w / 2 * (1 + p.x), top: y - t * .98, bottom: y, w: t * .55, h: t * .98 }; },
    take() {
      const l = this.leg(); if (!this.data.held || !l) return; const m = this.mine(); m.got = 1; this.setData({ held: null }); this.tell('act', 'poke', 700); this.fireFeel('hit'); this.tone(659, .2, .14); this.tone(880, .2, .14); this.last = this.k.now();
      this.fireAct('pet.take', { stop: l.stop, part: l.part }); this.tray();
    },
    tapHeld() { this.take(); },
    /* 每秒看一眼：停手五秒再示范；四十秒睡着；偶尔自己走两步；越近那东西的声音越响 */
    tick() {
      const k = this.k; if (!k || this.gs) return; const now = k.now(), rest = now - this.last, l = this.leg(), free = !this.playing && !this.touch && now > (this.busyTill || 0);
      const what = this.data.face !== 'road' ? '' : this.data.held ? 'held' : 'ball'; if (this.data.reduced) { if (this.data.demo !== what) this.setData({ demo: what }); } else if (what && rest >= IDLE - 200 && now - (this.demoAt || -1e9) >= IDLE - 200 && free) { this.demoAt = now; this.setData({ demo: what }); k.after(1500, () => this.setData({ demo: '' })); }
      if (l && now >= (this.humAt || 0)) { const m = l.m == null ? 999 : l.m; if (L.here(l) || m < 140) { this.humAt = now + 3600; this.tone(l.play === 'strike' ? 196 : l.play === 'code' ? 660 : 392, l.play === 'strike' ? 1.4 : .16, .015 + .075 * (1 - clamp(m / 140, 0, 1))); } }
      if (!free || this.data.held || this.data.reduced) return; if (rest > 40000) { if (!this.slept) { this.slept = 1; this.tell('act', 'sleep'); } return; }
      if (this.data.face === 'road' && rest > 9000 && now > (this.roamAt || 0)) { this.roamAt = now + 12000; this.walk({ x: (Math.random() - .5) * 1.1, near: .5 + Math.random() * .35 }); }
    },
    wake() { this.last = this.k.now(); this.demoAt = this.last; if (this.data.demo && !this.data.reduced) this.setData({ demo: '' }); if (this.slept) { this.slept = 0; this.tell('act', 'idle'); this.say('wake'); } },
    /* 走过去闻一闻再回来 */
    async walk(p) { const id = ++this.job, k = this.k, live = () => this.k === k && this.job === id; this.playing = 1; await this.tell('to', p); if (live()) { this.tell('act', 'sniff', 1300); await k.wait(this.data.reduced ? 20 : 1500); } if (live()) await this.tell('to', HOME[this.data.mode]); if (this.job === id) { this.playing = 0; this.next(); } },

    /* ---------- 问答：只点，不打字 ---------- */
    ask(e) {
      if (!this.k) return; this.wake(); const r = W.answer(e.currentTarget.dataset.id, this.ctx()); if (!r || this.playing && this.digging) return; this.job++; this.playing = 0; const d = r.do || {};
      this.fireFeel('tap'); this.speak(r.lines); if (this.data.held) return; this.tell('act', d.act || 'talk', d.ms || clamp(r.lines.join('').length * 130, 1200, 3600)); if (d.hop) this.tell('hop', d.hop); if (d.story) this.fireAct('pet.story', { do: d.story }); this.busyTill = this.k.now() + Math.min(3200, d.ms || 1800);
    },

    /* ---------- 摸、戳、拎、点地 ---------- */
    pt(e) { const t = e.touches && e.touches[0] || e.changedTouches && e.changedTouches[0] || {}; return { x: t.clientX == null ? t.x || 0 : t.clientX, y: t.clientY == null ? t.y || 0 : t.clientY, t: e.timeStamp || 0 }; },
    onDown(e) {
      if (!this.k) return; const p = this.pt(e); if (this.gs) { this.feed('down', p); return; } if (this.data.face === 'end') return; this.wake();
      const b = this.body(), on = p.y > b.top - 6 && p.y < b.bottom + 8 && Math.abs(p.x - b.x) < Math.max(26, b.w) && !this.flying; this.touch = { p, l: p, on, mv: 0, rub: 0, h: [p] };
      if (on && !this.data.held && !this.digging) this.touch.off = this.k.after(330, () => { const t = this.touch; if (t && t.mv < 10 && !t.rubbing) this.lift(t); });
    },
    onMove(e) {
      if (!this.k) return; const p = this.pt(e); if (this.gs) { this.feed('move', p); return; } const t = this.touch; if (!t) return;
      const d = Math.hypot(p.x - t.l.x, p.y - t.l.y); t.mv = Math.max(t.mv, Math.hypot(p.x - t.p.x, p.y - t.p.y)); t.h.push(p); if (t.h.length > 6) t.h.shift(); t.l = p; if (!t.on || this.data.held || this.digging) return;
      if (t.up) { const c = C.make(this.w, this.h, this.data.mode), b = this.body(), up = clamp((b.bottom - p.y) / c.tall - .8, 0, 1.6); this.high = up; this.tell('put', { x: clamp(p.x / (this.w / 2) - 1, -1, 1), near: .99 }); this.tell('raise', up); this.tell('lean', clamp(d / 60, 0, 1) * (p.x > t.h[0].x ? -.4 : .4)); return; }
      const b = this.body(); if (p.y < b.top - 10 || p.y > b.bottom + 10 || Math.abs(p.x - b.x) > b.w) return; t.rub += d;
      if (t.rub > 90 && !t.rubbing) { t.rubbing = 1; this.job++; this.playing = 0; this.tell('act', 'sleep'); } if (t.rub > (t.nx || 200)) { t.nx = t.rub + 150; this.fireFeel('tick'); } if (t.rub > 620 && !t.said) { t.said = 1; this.say('rub'); }
    },
    onUp(e) {
      if (!this.k) return; const p = this.pt(e); if (this.gs) { this.feed('up', p); return; } const t = this.touch; this.touch = null; if (!t) return; if (t.off) t.off();
      if (t.up) return this.drop(t, p); if (t.rubbing) { this.tell('act', 'cheer', 1100); this.tell('hop', 1); this.busyTill = this.k.now() + 1200; return; }
      if (t.mv > 12) return; if (this.data.held && t.on) return this.take(); if (this.digging) return; if (t.on) return this.poke(p); this.tapGround(p);
    },
    onCancel() { if (this.gs) { this.feed('cancel', { x: 0, y: 0 }); return; } this.lift0(); },
    lift0() { const t = this.touch; this.touch = null; if (t && t.off) t.off(); if (t && t.up) this.drop(t, t.l); },
    poke(p) {
      const b = this.body(), y = (b.bottom - p.y) / b.h, now = this.k.now(); this.taps = now - this.touchAt < 1600 ? this.taps + 1 : 1; this.touchAt = now; this.job++; this.playing = 0;
      if (y > .74) { this.tell('squash', -3.4); this.say('head'); } else if (y < .2) { this.tell('hop', 2); this.say('foot'); } else { this.tell('lean', p.x > b.x ? -.9 : .9); this.tell('squash', -1.6); this.tell('act', 'poke', 1000); this.tell('hop', this.taps > 2 ? 3 : 0); this.say(this.taps === 1 ? 'poke' : this.taps < 4 ? 'again' : 'lots'); }
      this.fireFeel('tap'); this.tone(300 + y * 260, .12, .1); this.busyTill = now + 1300;
    },
    lift(t) { t.up = 1; this.job++; this.playing = 0; this.high = 0; this.tell('pose', 'cheer', 5); this.tell('squash', 4); this.fireFeel('hit'); this.tone(520, .16, .1); this.say('lift'); },
    async drop(t, p) {
      const a = t.h[0], T0 = Math.max(30, p.t - a.t), vx = (p.x - a.x) / T0, vy = (a.y - p.y) / T0, far = Math.hypot(vx, vy) > .55, hi = this.high > .6, id = ++this.job, k = this.k; this.tell('raise', 0); this.playing = 1;
      if (far && vy > .1) await this.tell('to', { x: clamp(vx * .9, -1, 1), near: clamp(.8 - vy * .28, .25, .9) }, { run: true }); if (this.k !== k || this.job !== id) return; this.tell('squash', -7); this.fireFeel('hit'); this.tone(120, .2, .22);
      if (hi && !far) { this.tell('act', 'sad', 1100); this.say('drop'); } else { this.tell('act', 'poke', 900); this.say(far ? 'fly' : 'land'); } this.busyTill = k.now() + 1000; await k.wait(this.data.reduced ? 20 : 1000); if (this.k === k && this.job === id) { await this.tell('to', HOME[this.data.mode]); if (this.job === id) this.playing = 0; }
    },
    tapGround(p) {
      const b = this.propBox, l = this.leg(); if (l && b && this.data.prop) { const w = Math.max(30, b.w / 2), mid = b.left + b.w / 2; if (Math.abs(p.x - mid) < w && p.y > b.top - 12 && p.y < b.top + b.h + 14) { this.fireFeel('tap'); if (L.here(l)) return this.start(); this.say('far'); return; } }
      const c = C.make(this.w, this.h, this.data.mode); if (p.y < c.hor + 16 || this.playing) return; const near = clamp((p.y - c.hor) / (c.foot - c.hor), .25, 1); this.setData({ ping: { n: (this.pn = (this.pn || 0) + 1), st: 'left:' + n1(p.x) + 'px;top:' + n1(p.y) + 'px' } }); this.tone(440, .1, .07); this.walk({ x: clamp(p.x / (this.w / 2) - 1, -1, 1), near });
    },

    /* ---------- 球和饼干 ---------- */
    dragDown(e) { if (!this.k || this.gs) return; this.wake(); const p = this.pt(e); this.drag = { k: e.currentTarget.dataset.k, p, h: [p], mv: 0 }; if (this.drag.k === 'ck' && !this.playing && !this.data.held) this.tell('act', 'sniff'); },
    dragMove(e) { const d = this.drag; if (!d) return; const p = this.pt(e), x = p.x - d.p.x, y = p.y - d.p.y; d.mv = Math.max(d.mv, Math.hypot(x, y)); d.h.push(p); if (d.h.length > 6) d.h.shift(); this.setData({ [d.k === 'ball' ? 'ballDrag' : 'ckDrag']: 'transform:translate3d(' + n1(x) + 'px,' + n1(y) + 'px,0) scale(1.12);transition:none' }); },
    dragUp(e) {
      const d = this.drag; this.drag = null; if (!d || !this.k) return; const p = this.pt(e), a = d.h[0], dt = Math.max(16, p.t - a.t), tap = d.mv < 8, up = d.p.y - p.y; this.setData({ ballDrag: '', ckDrag: '' }); if (e.type === 'touchcancel') return this.tell('act', 'idle');
      if (d.k === 'ball') { if (tap || up > 40) this.throwBall(tap ? 0 : (p.x - a.x) / dt, tap ? 1.1 : Math.max(.5, (a.y - p.y) / dt)); return; }
      const b = this.body(); if (tap || (Math.abs(p.x - b.x) < b.w * 1.3 && p.y > b.top - 30 && p.y < b.bottom + 40)) this.eat(); else if (!this.playing && !this.data.held) this.tell('act', 'idle');
    },
    async throwBall(vx, vy) {
      if (this.data.ballOut || this.data.held || this.digging || this.gs || !this.k) return; const id = ++this.job, k = this.k, c = C.make(this.w, this.h, this.data.mode), live = () => this.k === k && this.job === id; this.playing = 1; let b = B.start(vx, vy, this.ground === 'stardust'); const end = B.rest(b), at = C.at(c, end.d, end.x), to = { x: clamp(at.x, -1, 1), near: clamp(at.near, .12, 1) };
      this.setData({ ballOut: true }); this.fireFeel('tap'); const back = () => { off(); this.flying = null; if (this.k === k) this.setData({ ball: null, ballOut: false }); };
      const show = (x, y, r) => this.setData({ ball: { st: 'transform:translate3d(' + n1(x - 26) + 'px,' + n1(y - 26) + 'px,0) scale(' + (r / 26).toFixed(3) + ')' } }); let hold = 0, lt = k.now();
      const off = k.every(FRAME, () => { const n = k.now(), dt = Math.min(100, n - lt); lt = n; if (this.job !== id) return back(); if (hold) { const q = this.body(); return show(q.x + q.w * .1, q.bottom - q.h * .45, q.h * .13); } b = B.step(b, dt); if (b.hit) this.tone(200, .07, .12); const s = C.px(c, b.d, b.x, b.y); show(s.x, s.y, B.R * c.f / b.d); }); this.flying = off;
      if (this.data.reduced) b = B.step(b, 4000); else await k.wait(350); if (!live()) return; await this.tell('to', to, { run: true }); if (!live()) return; hold = 1; this.tell('hop', 1); this.fireFeel('tick'); await this.tell('to', HOME[this.data.mode], { run: true }); if (!live()) return;
      back(); this.tell('act', 'cheer', 1500); this.say('fetch'); this.busyTill = k.now() + 1600; this.playing = 0; this.last = k.now(); this.next();
    },
    eat() {
      if (!this.k || this.gs || this.data.held || this.digging) return; if (!(this.snack > 0)) { this.say('full'); this.setData({ demo: 'none' }); this.k.after(500, () => this.setData({ demo: '' })); return; }
      this.job++; this.playing = 0; this.snack--; const b = this.body(), k = this.k; this.setData({ snack: this.snack, bite: { st: 'left:' + n1(b.x - 23) + 'px;top:' + n1(b.top + b.h * .3) + 'px' } }); this.tell('hop', 2); this.tell('act', 'poke', 1100); this.fireFeel('tap'); this.busyTill = k.now() + 1800;
      [520, 700, 880].forEach((t, i) => k.after(t, () => { this.tell('squash', -2.4); this.tone(240 - i * 20, .06, .16); this.fireFeel('tick'); })); k.after(900, () => this.say('eat')); k.after(1000, () => this.setData({ bite: null }));
    },

    /* ---------- 小游戏：手势喂进去，view 画出来 ---------- */
    tapPart() { if (!this.k) return; this.fireFeel('tap'); if (this.data.face === 'arrive') this.start(); else this.say('far'); },
    start() {
      const l = this.leg(); if (!this.k || this.gs || !l || !L.here(l) || !G.can(l)) return; this.job++; this.playing = 0; this.todo = []; if (this.data.held) this.take(); else if (!this.got()) { this.mine().got = 1; this.fireAct('pet.take', { stop: l.stop, part: l.part }); }
      this.digging = 0; this.touch = null; this.tell('hush'); const g = this.g = G.get(l.play), d = this.data.data || {}; this.fxAt = 0; this.petKey = '';
      this.gs = g.start({ seed: d.seed == null ? Math.floor(Math.random() * 1e9) : d.seed, w: this.w, h: this.h, lv: d.lv || 0, leg: l, reduced: this.data.reduced });
      this.setData({ face: 'play', mode: C.PLAY, held: null, prop: null, part: null, asks: [], end: null, stamp: null, gift: null, demo: '', ball: null, ballOut: false }, () => { if (!this.gs) return; this.draw(); let t = this.k.now(); this.loop = this.k.every(FRAME, () => { const n = this.k.now(), ms = Math.min(120, n - t); t = n; this.gs = this.g.step(this.gs, ms); this.draw(); }); });
    },
    feed(type, p) { if (this.gs.over) return; this.gs = this.g.input(this.gs, Object.assign({ type }, p)); },
    tapBtn() { if (this.gs && !(this.data.btn || {}).hold) { this.fireFeel('tap'); this.gs = this.g.input(this.gs, { type: 'btn' }); } },
    holdOn() { if (this.gs) this.gs = this.g.input(this.gs, { type: 'hold', on: true }); }, holdOff() { if (this.gs) this.gs = this.g.input(this.gs, { type: 'hold', on: false }); },
    draw() {
      const v = this.g.view(this.gs), c = C.make(this.w, this.h), a = (this.data.data || {}).art, p = v.pet || {};
      const key = (p.pose ? p.pose.join() : p.act) + (p.flip ? 'f' : '') + (p.n || 0); if (key !== this.petKey) { this.petKey = key; if (p.pose) this.tell('pose', p.pose[0], p.pose[1], { flip: p.flip }); else this.tell('act', p.act, 0, { flip: p.flip }); } if (p.pos) this.tell('put', p.pos); if ((p.lift || 0) !== (this.up0 || 0)) { this.up0 = p.lift || 0; this.tell('raise', this.up0); }
      (v.fx || []).forEach(f => { if (f.i <= this.fxAt) return; this.fxAt = f.i; if (f.k === 'tone') this.triggerEvent('feel', { name: 'pet.tone', hz: f.hz, ms: f.ms, vol: f.vol }); else if (f.k === 'feel') this.fireFeel(f.name); else if (f.k === 'say') this.say(f.say); else if (f.k === 'flash') this.setData({ flash: this.data.flash + 1 }); else this.tell(f.k, f.n == null ? f.v : f.n); });
      const st = o => { const b = C.box(c, o), z = o.bump || o.press ? ' scale(' + (1 + (o.bump || 0) * .08).toFixed(3) + ',' + (1 - (o.bump || 0) * .1 - (o.press ? .03 : 0)).toFixed(3) + ')' : ''; return place(b, (o.rot ? ' rotate(' + o.rot + 'rad)' : '') + z) + (o.alpha != null ? ';opacity:' + o.alpha : '') + (o.text ? ';font-size:' + n1(b.h / 1.16) + 'px' : ''); };
      const h = v.hint, hs = h && { kind: h.kind, still: !!h.still, at: h.at.map(q => { const b = C.box(c, q); return 'left:' + n1(b.x) + 'px;top:' + n1(b.y) + 'px'; }) }, o = this.data, set = {}, put = (k, x) => { if (JSON.stringify(o[k]) !== JSON.stringify(x)) set[k] = x; };
      put('things', (v.things || []).map(q => this.thing(q, st(q), a)));
      put('marks', (v.marks || []).map((q, i) => ({ id: i, st: place(C.box(c, q)), cls: (q.on ? 'is-on' + q.on : '') + (q.bad ? ' is-bad' : '') + (q.now ? ' is-now' : '') })));
      put('dial', v.dial ? { st: place(C.box(c, v.dial)), a: (v.dial.a * 57.2958).toFixed(1), hot: !!v.dial.hot, last: v.dial.last } : null); put('hint', hs && hs.at.length ? hs : null);
      put('prog', v.prog ? { on: v.prog.n, of: v.prog.of, need: v.prog.need || 0, him: v.prog.him == null ? -1 : v.prog.him, dots: Array.from({ length: v.prog.of }, (_, i) => i) } : null); put('bar', v.bar == null ? null : +v.bar.toFixed(3)); put('btn', v.btn ? { text: v.btn.text, hold: !!v.btn.hold, cls: (v.btn.on ? 'is-down ' : '') + (v.btn.wait ? 'is-wait ' : '') + (h && (h.kind === 'btn' || h.kind === 'hold') ? 'is-hint' : '') } : null); put('log', (v.log || []).map((q, i) => ({ id: i, me: q.me, t: petLine(q.t, this.petId()) }))); put('dots', !!v.dots); put('options', (v.options || []).map(t => petLine(t, this.petId()))); put('pick', !!(h && h.kind === 'pick')); put('finder', !!v.finder);
      if (Object.keys(set).length) this.setData(set); if (v.over) this.over(v.over);
    },
    /* x: 开头的没有图，这里自己画：垫子、骰子、影子、相片 */
    thing(q, st, a) {
      const x = /^x:(pad|die6|die20|ghost|shot)$/.exec(q.img || ''), k = x ? x[1] : '', mid = q.id !== 'prop' && !/^c\d/.test(q.id), pic = q.pic || {};
      return { id: q.id, k, src: k ? '' : art.src(a, this.swap(q.img)), text: /^die/.test(k) ? String(q.face) : q.text || '', st: st + (k === 'pad' ? ';opacity:' + (.35 + .65 * (q.on || 0)).toFixed(2) : ''), cell: k === 'ghost' ? art.cell(a, this.petId(), q.act, 0) : k === 'shot' ? art.cell(a, this.petId(), pic.act, pic.frame, pic.ms) : null,
        cls: (q.shadow ? 'has-sh ' : '') + (mid ? 'is-mid ' : '') + (k ? 'is-' + k + ' ' : '') + (q.pick ? 'is-' + q.pick + ' ' : '') + (q.on && k !== 'pad' ? 'is-hot ' : '') + (q.down ? 'is-fall' : '') };
    },
    tapOption(e) { if (this.gs) { this.gs = this.g.input(this.gs, { type: 'pick', i: +e.currentTarget.dataset.i }); this.draw(); } },
    /* 柱子的图没有就换成树：「藏」总得有东西可躲 */
    swap(id) { return id === 'o:column' && this.noCol ? 'o:tree' : id; },
    onArtFail(e) { if (/column/.test(e.currentTarget.dataset.src || '')) this.noCol = 1; },
    /* 不玩了 */
    leave() { if (this.loop) this.loop(); this.loop = null; this.gs = null; this.g = null; this.tell('raise', 0); this.setData({ face: 'none', things: [], marks: [], dial: null, hint: null, prog: null, bar: null, btn: null, log: [], dots: false, options: [], finder: false, stamp: null, end: null, gift: null }); },
    quit() { if (!this.k || !this.gs) return; this.fireFeel('tap'); this.leave(); this.road(1); },
    over(r) {
      const l = this.leg() || {}, prize = this.g.prize !== false && r.prize !== false, play = this.gs.id, k = this.k, win = !!r.win, d = this.data.data || {}, paper = win && l.carry; this.leave(); this.job++; const id = this.job; this.setData({ face: 'end' }); this.tell('put', { x: 0, near: .95 });
      if (win) { this.mine().done = 1; if (prize) this.snack++; this.tell('act', 'cheer', 3600); this.tell('hop', 3); [523, 659, 784].forEach((q, i) => k.after(i * 110, () => this.tone(q, .25, .15))); this.fireFeel('win'); } else { this.tell('act', 'sad', 2600); this.tone(220, .3, .15); this.fireFeel('bad'); }
      this.setData({ prop: null }); if (!paper) this.scene(); if (paper) this.setData({ stamp: { src: art.src(d.art, 'c:' + l.carry), n: l.stop == null ? '' : l.stop } });
      k.after(paper && !this.data.reduced ? 850 : 30, () => { if (this.job !== id) return; if (paper) { this.fireFeel('hit'); this.tone(95, .3, .34); this.tell('squash', -4); } if (win) this.say('done'); this.setData({ end: { win, prize }, snack: this.snack }); });
      if (prize) this.pay(R.finish(this.rw, { play, win, stop: l.stop }, this.data.run));
    },
    /* 等服务器回话：没回来是等着的样子，久了能再点一次，回来了才演 */
    pay(r) {
      const was = this.rw.st; this.rw = r.mem; if (r.send) this.fireAct('pet.play', r.send); const m = r.mem, show = this.data.face === 'end';
      if (m.st === 'wait' && (r.send || was !== 'wait')) { const load = m.load; if (this.lateOff) this.lateOff(); this.lateOff = this.k.after(R.LATE, () => { if (this.rw.load === load) this.pay(R.late(this.rw)); }); }
      if (m.st === 'done' && was !== 'done' && m.gift && show) { this.fireFeel('win'); this.tell('hop', 2); this.tone(988, .3, .14); }
      this.setData({ gift: show && m.st !== 'none' && (m.st !== 'done' || m.gift) ? { st: m.st, text: m.gift } : null });
    },
    tapGift() { if (this.k) this.pay(R.again(this.rw)); },
    again() { if (!this.k || this.gs || this.data.face !== 'end') return; this.fireFeel('tap'); this.start(); },
    onPetAct(e) { const d = e.detail || {}; if (d.type && d.type !== 'pet.tap') this.triggerEvent('act', d); },
    onPetFeel(e) { this.triggerEvent('feel', e.detail); }
  }
});
