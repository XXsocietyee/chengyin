const { forget } = require('../../core/lifetime.js');
/* 宠物模式：盖在故事页上面的一屏。属性、事件、怎么接看 HOOK.md。
   东西都画在地面那块画布里（stage / draw → lay）；骰子、示范、按钮、进度是 wxml。手势交给纯逻辑（leg / games / ball / reward），要问外面的用 act 发出去。
   不定位，不发请求，不加幸运也不加提示。定时都在 this.k 里，收起时一次清干净。 */
const { readBig, width } = require('../../core/measure.js'), base = require('../../core/base-behavior.js'), { PETS, petLine } = require('../../core/pet.js'), { speakAs } = require('../run-pet/pets.js'), { lookOf } = require('../../core/look.js'), K = require('./ink.js');
const C = require('./cam.js'), T = require('./things.js'), { PARTS, RATIO, HELD } = require('./parts.js'), M = require('./move.js'), { createSprites } = require('./sprites.js'), { createWords } = require('./words.js'), { boxOf } = require('../run-ground/things.js'), space = require('../run-pet/space.js'), LENS = require('../run-ground/lens.js'), L = require('./leg.js'), W = require('./lines.js'), G = require('./games/index.js'), R = require('./reward.js'), B = require('./ball.js'), S = require('../scene-pic/scene.js'), I = require('./icons.js'), art = require('./art.js'), Q = require('./asks.js'), { createClock } = require('./clock.js'), { createDie, cube } = require('./die.js'), { FLY } = require('./games/_kit.js'), { skin } = require('../../skins/index.js'), { pickCanvas, moveScale, stillScale } = require('../../core/canvas.js'), { TAG } = require('./ai.js');
const chat = require('./chat.js');
const sound = require('../../core/sound.js');
const haptic = require('../../core/haptic.js');
const tone = (hz, long = .14, loud = .08) => sound.play('petTone', { hz, long, loud });
let askRound = 0;
const FRAME = 33, FAST = 16 /* 玩的时候每帧都算，和网页一样跟手；平时两帧一次 */, COME = 6000, HOME = { free: { x: 0, near: .99 }, arrive: { x: -.42, near: 1.02 /* 网页停在这 */ } }, IDLE = 5000, SNACK = 3, CRUMB = '#c98a45' /* ds-ok 饼干的颜色，照原型 pet.js 的 eat() */, FREE = /^(hello|back|chat|near|here|end|eat|full|done)$/;   // 这几句随时说；手碰出来的那些 700 毫秒里只说第一句，照网页
const LAMP = { paper: 230, survival: 255 };   // 钟面的光偏黄：蓝的这一路原来多亮，它照样吃雾；夜里那两种没有，是白的
const SPIN = 900, thin = a => { const c = Math.cos(a); return Math.abs(c) < .12 ? c < 0 ? -.12 : .12 : c; };   // 举着的零件转 1 弧度多少毫秒；侧过来时最窄多窄
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), n1 = v => Math.round(v * 10) / 10;
const place = (b, more) => 'transform:translate3d(' + n1(b.left) + 'px,' + n1(b.top) + 'px,0)' + (more || '') + ';width:' + n1(b.w) + 'px;height:' + n1(b.h) + 'px';

/* 新挂上去的先摆好那一帧；示范扔球，各段的毫秒数照网页；没有饼干时原地缩一下，不左右 */
const NAMES = Object.keys(PETS).reduce((o, k) => { o[k] = PETS[k].name; return o; }, {});   // 念给读屏听的名字
const RISE = 34, TOSS = [[168, 'translateY(6px) scale(1.06,.92)'], [532, 'translate3d(46px,-120px,0) scale(.62)'], [350, 'translate3d(30px,-60px,0) scale(.8)'], [350, 'none']].map(q => [...q, 'ease-in-out']);
const DIP = [[120, 'scale(.88)', 'ease-out'], [180, 'none', 'ease-out']];
Component({
  behaviors: [base, require('./toy.js'), require('./pluck.js').behavior, chat],
  data: {
    fur: require('../run-pet/pets.js').FUR,
    on: false, vars: '', skinCls: '', face: 'road', mode: 'free', home: { pos: HOME.free }, top: 96, logTop: 470, names: NAMES, ic: {}, cue: {},
    held: null, got: '', star: null, starPic: '', starDrag: '', part: null, asks: [], askPx: 14, toy: {}, snack: SNACK, ballOut: false, ballDrag: '', ckDrag: '', demo: '', toss: '', shake: '',
    things: [], hint: null, cueOn: false, prog: null, bar: null, btn: null, finder: false, log: [], options: [], pick: '', flash: 0, flashGo: 0, end: null, wonPre: false, gift: null, bump: false, toast: '', routeToast: false, toastPre: false, way: null, fin: false, tail: false, dieOn: false, hit: '', away: false, ice: false, rest: false, beat: 0
  },
  lifetimes: { attached() { this.up = 1; G.load().catch(() => {}); if (this.data.show) this.open(); }, detached() { this.shut(); this.up = 0; } },
  pageLifetimes: {
    show() { this.bg = 0; this.setData({ away: false }); this.flow(); },
    hide() {
      this.chatDrop(); this.chatFold(); this.bg = 1;
      if (this.pk && this.pk.got) this.pkEnd();
      this.flow();
      // 游戏时钟停了，音频节点和已经排队的震动还在走。只收尾，不改音频开关。
      if (this.k) { sound.hush(); haptic.stop(); }
      if (this.partBeat) { this.partBeat(); this.partBeat = null; }
      this.setData({ away: true });
    }
  },
  observers: {
    face(v) { if (v !== 'road' && v !== 'arrive') this._tied = 0; },   // 托盘拆了，下次重新绑
    'top, sink'(top, sink) { if (this.data.on) this.tell('roof', top + 52 + sink); },   // 气泡最高只到「往哪走」那一排下面
    show(v) { if (this.up) { if (v) this.open(); else this.shut(); } },
    'look, pal, pet, reduced'() { if (this.data.on) { if (this.ground && this.ground !== lookOf(this.data.look)) this.quit(); this.paint(); } },
    data(d) { this.syncAsk(); this.pkFail((d || {}).touchFail); if (this.data.on && !this.coming) this.road(); },
    'run, pet'() {
      const id = this.petId();
      if (this.k && this.speaker && this.speaker !== id) {
        // 换了这一局的伙伴，旧请求和已经排好还没说的后半句一起撤掉。
        if (this.tk) this.tk.drop();
        this.talk = (this.talk || 0) + 1; this.tell('hush');
      }
      this.speaker = id;
    },
    run(v) {
      this.syncAsk();
      this.gifted(v); if (this.data.on && this.rw) this.pay(R.onRun(this.rw, v)); if (this.data.on && this.k) this.pkSee(v);
    }
  },
  methods: {
    /* 上面盖着设置、背包：停在这一格，收起来接着走。切后台也停，两样都没了才走 */
    freeze(on) { if (!this.k || this.data.ice === !!on) return; this.setData({ ice: !!on }); this.flow(); },
    flow() {
      const paused = !!(this.bg || this.data.ice);
      if (this.k) this.tell('freeze', paused);
      if (paused) { this.lift0(); if (this.dz) this.dz.stop(); if (this.k) this.k.pause(); } else { if (this.k) this.k.resume(); if (this.dz) this.dz.start(); } },
    /* ---------- 进来、出去 ---------- */
    open() {
      if (this.data.on) return; const d = this.data.data || {}, w = this.size();
      this.coming = 1; this.hereAt = this.pace = null; this.k = createClock(); this.sp = createSprites((w, h) => wx.createOffscreenCanvas({ type: '2d', width: w, height: h }), () => { this.sig = this.cap = ''; }); this.w3 = createWords((w, h) => wx.createOffscreenCanvas({ type: '2d', width: w, height: h })); this.mv = M.create(); this.sig = this.cap = ''; this.pr = this.pi = this.fly = this.bite = this.seal = this.bp = null; this.ft = this.k.now(); this.seq = this.seq || {}; this.seen = this.seen || {}; this.mem = this.mem || L.create(); this.rw = this.rw || R.create(); this.w = w.w; this.h = w.h; this.askKey = ''; this.r = stillScale(300, 300); this.job = 0; this.eating = 0; this.touchAt = 0; this.taps = 0; this.gs = null; this.playing = this.digging = this.waitNext = this.busyTill = this.slept = 0; this.demoAt = -1e9; this.todo = []; this.rw = R.onRun(this.rw, this.data.run).mem;
      if (this.snack == null) this.snack = d.snack == null ? SNACK : d.snack;
      const opening = this.k;
      if (this.bg) opening.pause();
      this.setData({ on: true, quick: false, top: w.top, snack: this.snack, askPx: n1(14 * w.big), logTop: w.h <= 660 ? 340 : w.h <= 770 ? 400 : 470, face: 'none', ballOut: false, end: null }, () => {
        if (!this.data.on || opening !== this.k) return;
        if (this.bg || this.data.ice) this.tell('freeze', true);
        this.paint(); this.pkStar(); this.tell('roof', this.data.top + 52); this.tell('act', 'talk'); this.coming = this.k.now() + COME; this.come();
      });
    },
    /* 故事中的托盘不等动作图；单独打开时等它到场，最多等 COME。 */
    come() {
      if (!this.data.data?.inStory && !this.tell('seen') && this.k.now() < this.coming) { this.k.after(FRAME, () => this.come()); return; }
      this.coming = 0; this.ft = this.k.now(); const met = this.met; this.met = 1; this.tell('act', 'talk', 1900); this.road(1); this.busyTill = this.k.now() + 900; if (this.data.face === 'road' && !this.data.fin) this.say(met ? 'back' : 'hello');
      this.last = this.k.now() - IDLE + 900; this.k.every(1000, () => this.tick()); this.k.every(FAST, () => this.frame()); this.k.every(1500, () => this.knock());
      if (this.data.data?.inStory) this.k.every(200, () => this.advance());
    },
    /* 到站那颗圆钮：没碰过就 1.5 秒跳一下 */
    knock() {
      const d = this.data; if (d.face !== 'arrive' || d.reduced || d.typing) return;
      if (d.part && !d.rest) this.setData({ beat: d.beat === 1 ? 2 : 1 });
    },
    shut() {
      if (!this.k) return; this.chatDrop(); this.chatFold(); this.job++; this.wish = null; this.k.clear(); this.partBeat = null; this.k = null; this.dieOff(); this.keep = null; this.sp.free(); this.w3.clear(); this.gs = null; this.g = null; this.touch = null; this.drag = null; this.flying = null; this.fxAt = 0; this.pk = this.pw = this.pkOff = null; this.pkFree();
      if (this.probes) {
        this.probes.forEach(im => { im.onload = im.onerror = null; im.src = ''; });
        this.probes.clear();
      }
      this.probes = this.rc = this.rd = this.dot1 = this.sp = this.w3 = this.calls = null;
      if (this.digging === 1 || (this.todo || []).some(e => e.k === 'dig')) delete this.mem.said.dig;   // 还没刨出来就收了，下次再刨
      this.digging = 0; this.todo = [];
      const p = this.selectComponent && this.selectComponent('#pet'); if (p && p.stop) p.stop();
      if (this.up) { this.setData({ on: false, ice: false, toast: '', toastPre: false, wonPre: false, bump: false, toss: '', shake: '', fin: false, hit: '', star: null, got: '', starDrag: '' }); this.bare(); }
    },
    /* 回到故事：锚点原样还回去。这一章走完了就带上 end，故事翻到最后 */
    close(more) { if (!this.k) return; const a = (this.data.data || {}).anchor, end = this.data.fin; this.shut(); this.fireDone(Object.assign({ anchor: a, snack: this.snack }, end ? { end } : {}, more)); },
    /* 带上这一站，故事滚到它；只有从收尾按钮回去才接着开题，到站和权限仍由故事页核验 */
    tapClose() { if (!this.k) return; const l = this.leg(), d = this.data; this.fireFeel('press'); this.close(l && l.stop != null ? { go: l.stop, quiz: d.face === 'end' && !!d.end } : {}); },
    size() {
      const w = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync(), m = wx.getMenuButtonBoundingClientRect ? wx.getMenuButtonBoundingClientRect() : null;
      this.bottomInset = w.safeArea && w.screenHeight ? Math.max(0, w.screenHeight - w.safeArea.bottom) : 0;
      return { big: readBig(), r: w.pixelRatio || 2, w: w.windowWidth || 390, h: w.windowHeight || 844, top: Math.round((m && m.bottom ? m.bottom : (w.statusBarHeight || 44) + 40) + 10) };
    },
    paint() {
      const k = lookOf(this.data.look), pal = this.data.pal, c = K.ink(k, pal);
      this.ground = k; const z = readBig(); width('1', 16, 600);   /* 量字的那块画布先开好，玩的时候不再开 */ this.setData({ ink: c, vars: K.vars(k, pal, k === 'stardust' ? [4, 5, 11] /* 星空的天色 */ : S.tones(k, pal).top) + `;--say:${16 * z}px;--say-w:${Math.min(270 * z, this.w - 40)}px;--opt:${15 * z}px`, skinCls: 'rm--' + k + (this.w <= 340 ? ' is-slim' : ''), toy: { ball: this.src('x:ball-' + k), ck: this.src('x:cookie') }, ic: { close: I.close(c.ink), retry: I.retry(c.ink), arrow: I.arrow(c.ink) }, cue: { turn: I.cue('turn', I.CUE[k]), tap: I.cue('tap', I.CUE[k]), up: I.cue('up', I.CUE[k]), side: I.cue('side', I.CUE[k]) } }); this.pkPaint();
    },
    petId() { const r = this.data.run; return r && r.pet || this.data.pet; },
    /* 叫宠物做事。方法名见 run-pet/API.md */
    tell(m, ...a) { const p = this.selectComponent('#pet'); return p && p[m] ? p[m](...a) : undefined; },
    say(key, line) { const now = this.k ? this.k.now() : 0; if (!FREE.test(key)) { if (key !== 'lift' && now - (this.sayAt || 0) < 700) return; this.sayAt = now; } this.speak([line || W.pick(this.seq, key)]); },
    speak(lines, o) { const id = this.talk = (this.talk || 0) + 1, go = i => { if (!this.k || this.talk !== id || i >= lines.length) return; const t = o && o.tag ? lines[i] : speakAs(lines[i], this.petId()), ms = o && o.ms || 1700 + t.length * 90;
        // 比大小的两边点数在同一深度，给立起、弹跳和气泡尖角留空。只移动这一句。
        const s = this.gs, floor = s && s.id === 'dice' && s.st === 'show' ? C.px(s.cam, s.D + 14, 0, 11).y - 12 : 0;
        this.tell('wall', this.data.face === 'arrive' && !this.gs ? this.wallX : 0); const more = this.tell('say', this.data.data?.inStory && !o?.tag ? require('../run-pet/spoken.js')(t) : t, { ms, small: !!this.gs || this.data.face === 'end', tag: o && o.tag, floor }) || 0; if (lines[i + 1]) this.k.after(ms + more, () => go(i + 1)); }; go(0); },
    /* 到了就不再退，定位抖一下、后来才量出米数都一样，照网页；关掉再开重新算。只管这一面，不是到站 */
    leg() {
      const d = this.data.data || {}, raw = !d.over && L.has(d.leg) ? d.leg : null, key = L.keyOf(raw);
      if (!raw || !d.inStory || this.pace?.key !== key) this.pace = null;
      if (this.hereAt !== key) this.hereAt = null;
      const l = this.pace && this.pace.m < raw.m ? { ...raw, m: this.pace.m } : raw;
      if (!l || this.hereAt !== key && !L.here(l)) return l;
      this.hereAt = key;
      return l.arrived ? l : { ...l, arrived: true };
    },
    // 只推进宠物这一面的镜头和读数。定位、出示资格和故事的到站记录仍由外面决定。
    advance() {
      if (this.data.face !== 'road' || !this.data.data?.inStory || this.gs) return;
      const l = this.leg();
      if (!l || l.m == null || !(l.m0 > 0) || L.here(l)) return;
      if (!this.pace || this.pace.m !== l.m || this.pace.total !== l.m0) {
        this.pace = { key: L.keyOf(l), start: l.m, total: l.m0, ticks: 0 };
      }
      const p = this.pace, m = p.m = Math.max(0, p.start - ++p.ticks * p.total / 850);
      const next = L.update(this.mem, this.mine0({ ...l, m }));
      if (m <= L.HERE || next.events.length || next.mem.u !== this.mem.u) this.road();
      else if (this.data.way && Math.round(m) !== this.data.way.m) this.setData({ way: { ...this.data.way, m: Math.round(m) } });
    },
    /* 自己先记一笔，外面的 leg 还没更新也不会重复 */
    mine() { const k = this.mem.key; return this.my && this.my.key === k ? this.my : (this.my = { key: k, got: 0, done: 0, part: '' }); },
    got() { const l = this.leg(); return !!(l && (l.got || !l.part || this.mine().got)); },
    won() { const l = this.leg(); return !!(l && (l.done || this.mine().done)); },

    /* ---------- 路上 ---------- */
    road(first) {
      const l = this.leg(), was = this.mem.key, r = L.update(this.mem, l && this.mine0(l)); this.mem = r.mem;
      if (was !== r.mem.key && was != null) { this.wish = null; if (this.gs) this.leave(); this.pkEnd(1); this.my = null; this.digging = 0; this.job++; this.playing = 0; this.todo = []; this.owe = null; this.setData({ held: null, end: null, gift: null, face: 'none' }); this.pr = null; }
      if (this.gs || this.data.face === 'end') return;
      const at = !!(l && L.here(l)), face = at ? 'arrive' : 'road', turned = face !== this.data.face;
      this.setData({ face, mode: at ? 'arrive' : 'free', home: { pos: at ? HOME.arrive : HOME.free } }); if (first) this.tell('put', at && this.data.reduced ? HOME.arrive : HOME.free); if (at && first || turned && !first) this.out = 1;   // 走过去，一打开就到站也一样，同网页
      this.closer(r.mem.u, first || was !== r.mem.key, at);
      this.setData({ way: l && !at && l.m != null ? { m: Math.round(l.m), a: l.turn == null ? null : Math.round(l.turn) } : null }); if (first) this.pr = null; this.scene(); this.tray(); (this.todo = first ? [] : this.todo || []).push(...r.events); this.next();
      const fin = !l && !!(this.data.data || {}).over, now = fin && (first || !this.data.fin); if (fin !== this.data.fin) { this.setData({ fin }); this.tray(); } if (now) { this.tell('act', 'cheer', 2800); this.fireFeel('arrive'); this.say('end'); this.busyTill = this.k.now() + 2800; }   // 这一章走完了
    },
    /* 站在场景图上：图不往后退，走一截镜头就压近一点，它自己往前走几步再回来。从打开时的 0 算起，图晚到也不跳 */
    closer(u, first, at) {
      const e = this.eye; if (first || !e) { this.eye = { u0: u, u, v: 0, to: 0 }; this.tell('gaze', { dz: 0, dx: 0 }); return; } if (u <= e.u) return; e.u = u; e.to = 1.2 * (u - e.u0) / Math.max(.01, 1 - e.u0);
      if (!at && !this.data.reduced && !this.playing && !this.touch && !this.drag && !this.air && !this.data.held && this.k.now() > (this.busyTill || 0)) this.walk(this.land(LENS.toLand(this.view(), HOME.free).d + 4, 0));
    },
    push(ms) { const e = this.eye; if (!e || e.v === e.to) return; e.v = this.data.reduced || e.to - e.v < .004 ? e.to : e.v + (e.to - e.v) * (1 - Math.exp(-ms / 1000 * 1.9)); this.tell('gaze', { dz: e.v, dx: 0 }); },
    mine0(l) { const m = this.my, k = L.keyOf(l); return m && m.key === k && m.got && !l.got ? Object.assign({}, l, { got: true }) : l; },
    /* 立着的东西：走近一米它就近一米。this.pr 是它眼下在哪，慢慢挪到 to */
    scene() {
      const l = this.leg(), o = T.of(l); if (!l || !(l.thing || l.word)) { this.pr = null; return; }
      const end = this.data.face === 'end', away = L.away(this.mem.u), x0 = Math.min(2.4, Math.max(0, 9.2 - o.w * o.k * .56)), cam = this.cam(), to = end ? [30, -o.dx * o.k, 1] : this.data.mode === 'arrive' ? [Math.max(away, C.EYE * cam.f / (cam.tray - 24)) /* 矮屏上再退一点，脚不压在问话底下 */, ...C.room(cam, cam.w / 2 * (1 + HOME.arrive.x) + cam.tall * .47, away, x0, o.w * o.k, o.dx * o.k)] : [away, x0, 1]; if (!this.pr || this.data.reduced) this.pr = { d: to[0], x: to[1], k: to[2] }; this.pr.to = to; this.pr.v = end || this.pr.back ? 7 : 1.9;
      const b = C.box(cam, C.put(cam, to[0], to[1], 0, o.w * o.k * to[2], o.h * o.k * to[2])); this.word = l.thing ? null : b; this.wallX = b.left >= 130 ? b.left + 8 : 0;   /* 气泡不盖住它；太窄就不让了 */
      if (l.thing) this.tell('warm', ['p:' + l.part, 'c:' + l.carry].filter(q => RATIO[q]).concat('x:ball-' + this.ground, 'x:cookie').map(q => this.src(q)).concat(L.here(l) ? this.turns(l) : []));
    },
    /* 到了站先取好开玩、玩完和中间那几个角度；躲猫猫是三根柱子 */
    turns(l) { const n = l.thing, a = !T.VIEW[0][n] ? [] : [...new Set([T.faceOf(l.play), 0, ...(T.VIEW[15][n].l.length < 6 ? [15] : [])])].filter(v => v !== T.ROAD).reduce((s, v) => s.concat(this.faces(n, v)), []), c = T.VIEW[0][l.cover] ? l.cover : 'column', all = l.play === 'hide' ? [0, 'l', 'r'].reduce((s, v) => T.VIEW[v][c] ? s.concat(this.faces(c, v)) : s, a) : a; this.ready(all); return all; },
    cam() { const m = this.gs ? this.gs.cam.mode : this.data.face === 'end' ? C.END : this.data.mode; return C.make(this.w, this.h, m); },
    src(id, set) { return art.src((this.data.data || {}).art, id, set || this.ground || 'paper'); },
    /* 小东西的图和宽高比；tag: 是吊牌 */
    pic(id, fall) { if (id.slice(0, 2) === 't:') return this.pkPic(id.slice(2)); const t = W.tagOf(id); return t ? { r: 1.5, o: { img: this.sp.tag(t, fall && this.ground === 'cyber' ? 'lit' : this.ground) } } : { r: RATIO[id] || 1, o: { src: this.src(id) } }; },
    /* 屏幕上的一块（正中 x、y，宽 w，高 h）→ things 的一条。near 只管谁在谁前面 */
    spot(id, x, y, w, h, near, more) { const c = this.cam(), t = c.tall * near; return Object.assign({ id, x: x / (c.w / 2) - 1, near, scale: h / t, up: (c.hor + (c.foot - c.hor) * near - y - h / 2) / t, shadow: 0 }, more); },
    /* 一样大件某个角度的图到齐了没有：没到就先不转 */
    faces(name, v) { return ['', ...T.VIEW[v][name].l.map(q => '-' + (q[0] === 'reel2' ? 'reel' : q[0]))].map(n => this.src('o:' + name + n + '@' + v)); },
    ready(list) {
      const r = this.rd = this.rd || {}, now = Date.now();
      const probes = this.probes || (this.probes = new Set());
      return list.map(u => {
        if (!u || r[u] === 1) return 1;
        if (r[u] > now) return 0;
        r[u] = now + 8000;
        const im = (this.rc = this.rc || wx.createOffscreenCanvas({ type: '2d', width: 1, height: 1 })).createImage();
        probes.add(im);
        const end = v => {
          if (!probes.delete(im)) return;
          r[u] = v;
          im.onload = im.onerror = null;
          im.src = '';
        };
        im.onload = () => end(1);
        im.onerror = () => end(Date.now() + 5000);
        im.src = u;
        return 0;
      }).every(Boolean);
    },
    /* 现在斜多少（百分之一弧度）→ {a 从哪一套, b 到哪一套, u 走了多少}。每秒 7 倍，同网页；图没到齐就停着 */
    turnTo(name, ms) {
      const to = this.gs ? T.faceOf(this.gs.id) : this.data.face === 'end' ? 0 : T.ROAD, w = this.vw && this.vw.name === name ? this.vw : (this.vw = { name, y: T.ROAD, key: T.ROAD, to: T.ROAD }), flat = { a: to, b: to, u: 0 };
      if (w.to !== to) { if (to === w.key) w.key = w.to; w.to = to; w.go = 0; }   /* 转到一半又要转回去：起点换成刚才要去的那头 */ if (w.y === to) return flat;
      if (!w.go) { if (!this.ready(this.faces(name, to))) return w.y === w.key || w.u == null ? { a: w.key, b: w.key, u: 0 } : { a: w.a, b: w.b, u: w.u }; w.go = 1; w.mid = to !== 12 /* 「问」退得远，中间不过近处那一套 */ && Math.abs(w.y - to) > 15 && T.VIEW[15][name].l.length < 6 && this.ready(this.faces(name, 15)); }
      w.y += (to - w.y) * (1 - Math.exp(-ms / 1000 * 7)); if (this.data.reduced || Math.abs(w.y - to) < .6) { w.y = w.key = to; return flat; }
      const k = w.mid ? [30, 15, 0] : [Math.max(w.key, to), Math.min(w.key, to)], n = k.findIndex((q, i) => w.y <= q && w.y >= k[i + 1]), hi = k[Math.max(0, n)], lo = k[Math.max(0, n) + 1], down = to < w.y;
      w.a = down ? hi : lo; w.b = down ? lo : hi; w.u = clamp((w.y - w.a) / (w.b - w.a), 0, 1); return { a: w.a, b: w.b, u: w.u };
    },
    /* 一样大件：底图加会动的层，绕脚底歪。q 的位置是按路上那一套图算的，这里换成眼下这个角度的。
       转的时候两套图放在同一个框里，都按眼下的角度斜好（sk），走到一半直接换，不叠着 */
    whole(name, q, mv, ms) {
      const prop = q.id === 'prop', m = prop ? this.mv : M.create(), still = this.data.reduced || !!q.fixed, c = this.cam(), t = this.k.now() / 1000; if (prop) M.step(m, mv, ms / 1000);
      const { a, b, u } = !T.VIEW[0][name] ? { a: T.ROAD, b: T.ROAD, u: 0 } : prop ? this.turnTo(name, ms) : (v => ({ a: v, b: v, u: 0 }))(T.VIEW[q.side] && T.VIEW[q.side][name] && this.ready(this.faces(name, q.side)) ? q.side : 0) /* 两边的图没到先用正面的 */, o = T.O[name], f = T.fit(o, name), fa = T.fit(o, name, a), fb = T.fit(o, name, b), mix = k => fa[k] + (fb[k] - fa[k]) * u, w = mix('w'), h = mix('h'), dx = mix('dx'), z = q.scale / f.h, tall = c.tall * q.near;
      const late = u > .5, main = late ? b : a, fm = late ? fb : fa, slope = y => (C.EYE - h * z * tall * c.d1 / q.near / c.f / 2) / (c.d1 / q.near) * Math.tan(y / 100), sk = a === b ? 0 : slope(this.vw.y) - slope(main), date = new Date(Math.floor(Date.now() / 1000) * 1000), draw = v => M.draw(name, m, mv, { t, still, date, view: v }), d = draw(main), pics = (l, v) => l.map(e => Object.assign(e, { src: this.src(e.pic + '@' + v) }));
      const rot = (q.rot || 0) + d.rot, bump = still ? 0 : q.bump || 0, press = q.press && !d.layers.length ? .03 : 0, up = (q.lift || 0) + (mix('y') - f.y) * z, layers = pics(d.layers, main);
      return { id: q.id, src: this.src('o:' + name + '@' + main), x: q.x + (dx - f.dx) * z * tall / (c.w / 2) + Math.sin(rot) * h * z * tall / c.w, near: q.near, scale: h * z, up, rot, sk, sx: d.k * (1 + bump * .08) * (w / h) / (fm.w / fm.h), sy: d.k * (1 - bump * .1 - press), shadow: q.shadow ? [(q.shadow[0] || .62 * o.w) / h, (q.shadow[1] || 3.6) / h, -dx / h] : 0, alpha: q.alpha, layers, lamp: o.lamp && main === T.ROAD ? o.lamp.concat(LAMP[this.ground] || 0) : 0 };
    },
    blank() { return this.dot1 = this.dot1 || wx.createOffscreenCanvas({ type: '2d', width: 1, height: 1 }); },
    /* 小游戏里的一样 → things 的几条 */
    item(q, ms) {
      const id = q.img, c = this.cam(), sp = this.sp, g = this.ground, b = C.box(c, q), box = (img, near, more) => this.spot(q.id, b.x, b.top + b.h / 2, b.w, b.h, near, Object.assign({ img, alpha: q.alpha, rot: q.rot }, more)); if (id.slice(0, 2) === 'o:') return [this.whole(id.slice(2), q, q.mv || {}, ms)];
      if (id === 'x:pad') return [{ id: q.id, x: 0, near: .2, shadow: 0, ph: q.on, draw: sp.pad(g, q, c.f) }];
      if (id === 'x:bar') return [{ id: q.id, x: 0, near: 1.15, shadow: 0, ph: [q.on, q.r, q.X], draw: sp.bar(g, q, c.f, this.data.pal) }];
      if (id === 'x:ghost') { const h = b.h * 508 / 330; return [this.spot(q.id, b.x, b.y + b.h * 38 / 330 - h / 2, h * 480 / 508, h, .2, { img: sp.ghost(g, this.petId(), q.act, this.data.pal), alpha: q.alpha })]; }
      if (id === 'x:die') { const z = this.dz || this.dzWait, h = this.dz && this.dz.up ? this.dz.high : -1; /* 还在高处：地上先有一小块影子，快落地就交给骰子自己那摊 */ if (z) return h > 1.5 ? [{ id: 'dsh', x: q.x, near: q.near, scale: 1 / c.pu, img: this.blank(), shadow: [cube.blob({ p: [0, h + 2] }), cube.blob({ p: [0, h + 2] }), 0], alpha: Math.min(1, (h - 1.5) / 3), ph: +h.toFixed(2), draw() {} }] : []; return [box(sp.die(q.face, skin(g, this.data.pal).die), q.near, { shadow: 1 })]; }
      /* 影子按地面长度给：一格高的一张空图，半径 blob 格 */
      if (id === 'x:cube') return [{ id: q.id, x: q.x, near: q.near, scale: 1 / c.pu, img: this.blank(), shadow: [q.blob, q.blob, 0], ph: q.die, draw: cube.draw(q.die, g, c.f) }];
      if (id === 'x:shot') return [box(sp.shot(g, this.petId(), q.key, q.pic), 1.15)]; if (id === 'x:dot') return [box(sp.dot(), q.near)];
      const p = this.pic(id, 1), hi = q.lit && !/cy|st/.test(g) && this.src(id, 'pic'), r = p.r; if (hi && this.ready([hi])) p.o.src = hi; /* 仰着的纸更亮，用按钮那套 */ const z = Math.min(q.scale, q.wide / r); return [{ id: q.id, ...p.o, x: q.x, near: q.near, scale: z, up: (q.lift || 0) + (q.scale - z * (q.sy == null ? 1 : q.sy)) / 2, rot: q.rot, sx: q.sx, sy: q.sy, alpha: q.alpha, shadow: q.shadow ? 1 : 0 }];
    },
    /* 和上一次一样就不重画 */
    lay(list) { const s = JSON.stringify(list, (k, v) => k === 'img' && v && v.getContext ? v.width : v); if (s === this.sig) return; this.sig = s; this.tell('things', list); },
    frame() { if (!this.k) return; const n = this.k.now(); const quick = this.gs || this.bp /* 球在外面 */ || this.data.face === 'end'; if (!quick && n - this.ft < FRAME - 4) return; const ms = Math.min(120, n - this.ft); this.ft = n; this.push(ms); { const d = this.data, t = this.tk; this.tell('tidy', !!(d.typing || d.log.length || t && t.busy || n - (this.askAt || -1e9) < 5000), !!d.typing); } /* 聊天、等它回话的时候，地上不画脚印圈 */ if (this.gs) { this.gs = this.g.step(this.gs, ms); this.draw(ms); } else { this.brain(ms); this.stage(ms); } if (quick) this.tell('flush'); },
    /* 不在小游戏里的时候：立着的、刨到的、球、饼干、盖章的那张纸 */
    stage(ms) {
      const l = this.leg(), p = this.pr, c = this.cam(), a = [], now = this.k.now(), still = this.data.reduced, b = this.body(), near = Math.min(1.15, (this.tell('at') || HOME.free).near + .01), front = near + .12 /* 往回跑时算的比画的旧，多留些 */, small = (id, img, x, y, s, n, more) => { const g = this.pic(img), r = g.r; a.push(this.spot(id, x, y, s * Math.min(1, r), s / Math.max(1, r), n, Object.assign(g.o, more))); };
      if (p && l) { const e = still ? 1 : 1 - Math.exp(-ms / 1000 * p.v); p.d += (p.to[0] - p.d) * e; p.x += (p.to[1] - p.x) * e; p.k += (p.to[2] - p.k) * e; if (Math.abs(p.d - p.to[0]) < .02) { p.d = p.to[0]; p.x = p.to[1]; p.k = p.to[2]; }
        if (l.thing) { const o = T.of(l), f = T.fit(o, l.thing), z = o.k * p.k; this.pi = this.whole(l.thing, Object.assign({ id: 'prop', shadow: 1 }, this.dent(still), C.put(c, p.d, p.x + f.dx * z, f.y * z, f.w * z, f.h * z)), {}, ms); if (PARTS[l.thing]) a.push(this.pi); } }
      if (this.keep && this.data.face === 'end') this.keep.forEach(q => a.push(...this.item(q, ms)));   // 拍的那几张留着
      const h = this.data.held; let room = h ? .62 : 0;
      if (h && l) {   /* 举在头顶正中，跟着身子走；原型：中心在 1.22 个身高，冒出来那一下先大一点 */
        const g = this.pic('p:' + l.part), t = b.h / .98, u = still ? 1 : Math.min(1, (now - this.heldAt) / 350), H = (HELD[l.part] || HELD.tag) * t * u * (2.4 - 1.4 * u), T = still ? 0 : now - this.heldAt, y = b.bottom - t * (1.12 + (.5 + Math.sin(T / 380) * .12) / c.pu), s = thin(T / SPIN);
        this.hold = { x: b.x, y, s: H * Math.max(1, g.r), a: T / SPIN }; a.push(this.spot('part', b.x, y, H * g.r, H, near, Object.assign(g.o, { sx: W.tagOf(l.part) ? Math.abs(s) : s /* 吊牌上有字，不翻过去 */ })));
      }
      this.pkDraw(small, front);
      /* 收下的那块打着转飞进托盘，照原型 part.st 'fly' */
      const f = this.fly; if (f) { const T = now - f.t, u = Math.min(1, T / 550), e = u * u * (3 - 2 * u), s = thin(f.a + T / 1000 * 12); if (u >= 1 || still) this.fly = null; else small('part', f.img, f.x + (f.to[0] - f.x) * e, f.y + (f.to[1] - f.y) * e - Math.sin(u * Math.PI) * c.h * .06, f.s * (1 - e * .7) * .957 * f.d / (12 - e * 3), 1.15, { sx: s }); }
      /* 嘴边那一处：比身子靠前 .7 格，所以在屏幕上低一点、大一点。up 是比嘴高多少格 */
      const mouth = up => { const d = LENS.toLand(this.view(), this.tell('at') || HOME.free).d, z = d / Math.max(1, d - .7), H = b.h / .98; return { H: H * z, y: c.hor + (b.bottom - H * (.45 + up / c.pu) - c.hor) * z }; };
      const g = this.bp; if (g) { const m = g.hold && mouth(0), q = m ? { x: b.x, y: m.y } : C.px(c, g.d, g.x, g.y), r = m ? B.R / c.pu * m.H : B.R * c.f / g.d; small('ball', 'x:ball-' + this.ground, q.x, q.y, r * 2, m ? front : Math.min(1.15, C.nearOf(c, g.d)), { rot: g.rot, shadow: m ? 0 : 1 }); }
      /* 饼干翻着跟头送到嘴边，照原型 eat() */
      if (this.bite) { const T = now - this.bite, u = Math.min(1, T / 500), z = T < 500 ? 1 : 1 - (T - 500) / 500, m = mouth(Math.sin(u * Math.PI) * 2.4), s = m.H * .28 * z, sy = Math.abs(Math.sin(1.6 + u * 5)) + .17 * Math.abs(Math.cos(1.6 + u * 5)); if (z <= 0 || still) this.bite = null; else small('cookie', 'x:cookie', b.x, m.y - s * (1 - sy) / 2, s, front, { sy }); }
      if (this.seal) { const t = still ? 9 : (now - this.seal) / 1000, e = 1 - Math.pow(1 - Math.min(1, t / .55), 3), hit = t >= .85, k = hit && t < 1.2 ? Math.exp((.85 - t) * 14) : 0, id = 'c:' + l.carry, r = RATIO[id] || 1, z = (.8 + 1.5 * e) * (1 - .1 * k), H = (r < 1 ? 1.7 : 1.3) * z, q = C.px(c, 12 - 3 * e, 0, 4.2 + 3.3 * e), s = c.f / (12 - 3 * e); q.y += e * (b.bottom - b.h - c.tall * .1 - H * s / 2 - q.y); /* 停在举起的手上面，跳起来也跟着走，矮屏、高个子都不盖住脸 */ room = Math.round(((b.h + c.tall * .1 + (r < 1 ? 1.7 : 1.3) * 2.3 * c.f / 9 + 8) / (b.h / .98) - 1) * 100) / 100; /* 话说在纸的上面，不压着字 */ a.push(this.spot('paper', q.x, q.y, H * r * s, H * s, 1.15, Object.assign({ rot: .05 + .12 * k }, hit ? { img: this.stamp() } : { src: this.src(id) }))); }
      if (room !== (this.high || 0)) this.tell('room', this.high = room);
      this.lay(a.concat(this.words3(p && l && !l.thing && l.word ? { words: [{ id: 'prop', text: l.word, d: p.d, x: p.x, u: l.word.length > 2 ? 4.6 : 6.4 }], walk: L.ROAD + L.REST - p.d } : null, ms))); this.wear(l);
    },
    stamp() { const l = this.leg(); return this.sp.stamp(this.src('c:' + l.carry), RATIO['c:' + l.carry] < 1, l.stop == null ? '' : l.stop, this.cam().f / 603 * this.r); },
    /* 头上顶着的那张：手里有东西、在玩、在盖章的时候不顶；做成过的带着章 */
    wear(l) { const on = l && l.carry && !this.gs && !this.data.held && !this.seal && /road|arrive|end/.test(this.data.face), k = on ? l.carry + (this.won() && !this.keep ? '*' : '') : '-'; if (k === this.cap) return; this.cap = k; this.tell('carry', on ? this.won() && !this.keep && this.src('c:' + l.carry) ? this.stamp() : this.src('c:' + l.carry) : ''); },
    /* 它在屏幕上占哪一块，和画的用同一份 */
    propBox() { const l = this.leg(), p = this.pi; if (!l) return null; if (!l.thing) return this.word; if (!p || !this.pr) return null; const o = T.of(l), k = o.k * this.pr.k, f = T.fit(o, l.thing), a = boxOf(this.view(), { ...p, src: '', img: { width: f.w, height: f.h } }), b = C.box(this.cam(), C.put(this.cam(), this.pr.d, this.pr.x + o.dx * k, 0, o.w * k, o.h * k)), x = Math.min(a.x, b.left), y = Math.min(a.y, b.top); return { left: x, top: y, w: Math.max(a.x + a.w, b.left + b.w) - x, h: Math.max(a.y + a.h, b.top + b.h) - y }; },
    tray(out) {
      const l = this.leg(), at = this.data.face === 'arrive', play = !!l && G.can(l), show = play && this.got() && !this.won() && (l.part || at), tag = show ? W.tagOf(l.part) || (l.part || l.thing ? '' : l.word || '') : '';
      this.setData({ part: show ? { src: tag ? this.sp.tagUrl(tag) : this.src(l.part ? 'p:' + l.part : 'o:' + l.thing + (PARTS[l.thing] && PARTS[l.thing].l.length ? '-all' : ''), 'pic'), text: tag, now: at, fit: T.picFit(tag ? 'tag' : l.part), label: this.partName(l, at) } : null, asks: this.asking(out), snack: this.snack });
    },
    /* 底下那几句。能问的没变就不重排，走一步不会跳；out 是刚问过的那句，换成还没问过的 */
    asking(out) {
      const { data, face, fin, askPx } = this.data, n = this.askCounts = this.askCounts || {};
      if (out) n[out] = (n[out] || 0) + 1;
      const list = W.asks(this.ctx()).sort((a, b) => (n[a.id] || 0) - (n[b.id] || 0));
      if (data && (data.chat || data.inStory)) list.push({ id: Q.CHAT, q: '说点别的' });
      const key = [face, fin, ...list.map(q => q.id).sort()].join();
      const old = key === this.askKey && this.askRows;
      this.askKey = key;
      this.askRows = Q.pack(list, { w: this.w - 32, px: askPx, rows: 1, old, out, n });
      return this.askRows.map(l => ({ l }));
    },
    ctx() { const l = this.leg(), d = this.data.data || {}; return { m: l ? (l.m == null ? l.m0 : l.m) : null, arrived: !!(l && L.here(l)), thing: l ? W.ON[l.thing] || l.word || '' : '', verb: l && G.can(l) ? W.VERB[l.play] : '', voice: d.voice || '', end: !l && !!d.over }; },
    /* 手上这一样没演完：页面的「获得」先等着 */
    busy() { return !!(this.k && (this.pk || this.data.held || this.data.toast || this.seal && this.k.now() - this.seal < 1200)); },
    /* 一件一件演，不挤在一起 */
    next() {
      if (!this.k || this.playing || this.gs || this.data.ballOut || !this.todo || !this.todo.length) return; const now = this.k.now(); if (now < (this.busyTill || 0) || this.touch || this.data.typing || this.todo[0].k === 'chat' && now - (this.askAt || 0) < 6000) { if (!this.waitNext) { this.waitNext = 1; this.k.after(300, () => { this.waitNext = 0; this.next(); }); } return; }
      const e = this.todo.shift(); if (e.k === 'dig') this.dig(); else this.react(e);
    },
    /* 话先说，人先站回家门口再做动作，照原型 brain() 里的 pend */
    async react(e) {
      // 故事页到站由托盘接手。独立试玩沿用原来的欢呼时长和点物件入口。
      const inStory = (this.data.data || {}).inStory;
      const id = ++this.job, k = this.k, live = () => this.k === k && this.job === id, [act, ms] = { chat: ['talk', 1900], near: ['sniff', 2200], here: ['cheer', inStory ? 1500 : 2800] }[e.k];
      this.playing = 1; if (e.k === 'here') { this.fireFeel('arrive'); this.talk++; this.tell('hush'); } else this.say(e.k, e.line); { const q = HOME[this.data.mode], p = this.pr; if (this.off(q) > 1.6 || p && p.d !== p.to[0]) await this.reach(q, 24, live); } if (!live()) return;
      this.playing = 0; if (this.data.held) { this.owe = [act, ms]; this.tell('pose', 'cheer', 5); this.onHead(); } else this.tell('act', act, ms); this.busyTill = k.now() + (this.data.reduced ? 300 : e.k === 'here' ? ms : 2200); k.after(100, () => this.next());
    },
    /* 离 q 多远，地面单位 */
    off(q) { const v = this.view(), a = LENS.toLand(v, this.tell('at') || q), b = LENS.toLand(v, q); return Math.hypot(a.X - b.X, a.d - b.d); },
    /* 走到 q，真到了才算完；最多等四秒 */
    async reach(q, max, live) { const k = this.k, end = k.now() + 4000; this.out = 0; await this.tell('to', q, { land: 1, max, tol: .05 }); while (live() && this.off(q) > .45 /* 追上来差 .4 就停 */ && k.now() < end) if (!await k.wait(FRAME)) return; },
    async dig() {
      const id = ++this.job, k = this.k, fast = this.data.reduced, live = () => this.k === k && this.job === id; this.playing = this.digging = 1; const d = LENS.toLand(this.view(), HOME.free).d + 2.4, X = this.data.face === 'arrive' ? -1.4 : 2.8, soil = Object.assign(this.land(d - .4, X + .6), { n: 2, up: .02 });   // 往前两格多、往边上挪一点，土从脚边扬起来，都照原型
      await this.reach(this.land(d, X), 22, live); if (!live()) { this.playing = 0; return; }
      for (let i = 0; i < 7 && live(); i++) { this.tell('act', 'sniff'); this.tell('squash', -1.4); this.tell('puff', soil); if (!fast || !i) sound.play('dig'); this.fireFeel('tick'); if (!await k.wait(fast ? 10 : i < 6 ? 195 : 130)) break; }
      if (!live()) { this.playing = 0; return; } this.digging = 0; const l = this.leg(); if (!l) { this.playing = 0; return; }
      this.hold = null; this.heldAt = k.now(); this.setData({ held: { st: '' } }); this.tell('hop', 2); this.say('dig'); sound.play('found'); this.fireFeel('hit'); this.last = k.now() - IDLE; this.demoAt = -1e9;
      await this.tell('to', HOME[this.data.mode], { land: 1, max: 22, tol: 1.65 });   // 离家门口还有一格半就停下举起来，照网页；再远一点 brain 会当它没到家
      if (!live()) return; this.playing = 0; if (this.data.held) { this.tell('pose', 'cheer', 5); this.onHead(); } this.busyTill = k.now() + 600; this.next();
    },
    /* 回到脚下的位置时可能还在跳，收下的圆钮要对准落地后的零件。 */
    onHead() {
      if (!this.data.held) return;
      const p = space.toScreen(this.view(), this.tell('at') || HOME.free);
      this.setData({ 'held.st': 'transform:translate3d(' + n1(p.x - 33) + 'px,' + n1(p.y - p.tall * (1.12 + .5 / this.cam().pu) - 33) + 'px,0)' });
    },
    body() { const b = this.tell('box'); if (b && b.h) return b; const end = this.data.face === 'end', c = end ? this.cam() : C.make(this.w, this.h, this.data.mode), p = this.tell('at') || (end ? { x: 0, near: 1 } : HOME.free), t = c.tall * p.near, y = c.hor + (c.foot - c.hor) * p.near; return { x: c.w / 2 * (1 + p.x), top: y - t * .98, bottom: y, w: t * .55, h: t * .98 }; },
    take() {
      const l = this.leg(); if (this.bg || !this.data.held || !l) return;
      this.mine().got = 1; if (this.hold) { const now = this.k.now(), c = this.cam(); this.fly = { img: 'p:' + l.part, t: now, x: this.hold.x, y: this.hold.y, s: this.hold.s, a: this.hold.a, d: LENS.toLand(this.view(), this.tell('at') || HOME.free).d, to: [c.w - 48, c.h - 104 - this.bottomInset] }; } this.setData({ held: null }); const w = this.owe; this.owe = null; if (w) { this.tell('act', ...w); this.busyTill = this.k.now() + w[1] + 200; } else this.tell('act', 'poke', 700); sound.play('takePart'); this.fireFeel('press'); this.partBeat = this.k.after(45, () => { this.partBeat = null; this.fireFeel('hit'); }); this.last = this.k.now();
      if (!l.localPart) this.fireAct('pet.take', { stop: l.stop, part: l.part, art: this.partArt(l) });
      this.tray();
    },
    /* 收进来的那件的图：「获得」由页面统一提示，和背包得的排一队 */
    partArt(l) { const t = W.tagOf(l.part); return (t ? this.sp.tagUrl(t) : this.src('p:' + l.part, 'pic')) || ''; },
    tapHeld() { if (this.pk) this.pkTake(); else this.take(); },
    /* 一段一段地动：每一段交给过渡去走，走完再给下一段 */
    async play(list, live, put) { const k = this.k; for (const [ms, to, how] of list) { if (this.k !== k || !live()) break; put('transform:' + to + ';transition:transform ' + ms + 'ms ' + how); await k.wait(ms); } if (this.k === k) put(''); },
    /* 新挂上去的隔一帧再放开，过渡才会播 */
    soon(fn) { const k = this.k; k.after(RISE, () => { if (this.k === k) fn(); }); },
    /* 上面飘一句 */
    tip(t, routeToast = false) {
      const n = this.tn = (this.tn || 0) + 1;
      this.setData({ toast: t, routeToast, toastPre: !this.data.reduced });
      this.soon(() => this.setData({ toastPre: false }));
      this.k.after(2400, () => { if (this.tn === n) this.setData({ toast: '', routeToast: false }); });
    },
    /* 每秒看一眼：停手五秒再示范。扔球、收下各最多两次，碰过就再也不出 */
    tick() {
      const k = this.k; if (!k || this.gs) return; const now = k.now(), rest = now - this.last, l = this.leg(), free = !this.playing && !this.touch && now > (this.busyTill || 0);
      const what = this.data.face !== 'road' ? '' : this.data.held ? 'held' : 'ball'; if (this.data.reduced) { if (this.data.demo !== what) this.setData({ demo: what }); } else if (what && rest >= IDLE - 200 && now - (this.demoAt || -1e9) >= IDLE - 200 && free && (this.seen[what] || 0) < 2) { this.demoAt = now; this.seen[what] = (this.seen[what] || 0) + 1; this.setData({ demo: what }); if (what === 'ball') this.play(TOSS, () => this.data.demo === 'ball', toss => this.setData({ toss })); k.after(1500, () => this.setData({ demo: '' })); }
    },
    /* 没人管它的时候自己拿主意，照网页的 brain()：不在家就回家；路上闲过五秒，平均八秒溜达一趟；四十秒没人碰就睡，手离开了才醒 */
    brain(ms) {
      if (this.grip && !(this.touch && this.touch.up)) this.drop(this.grip, 0);   // 第二根手指按下来，原来那根的松手就收不到了：放下它
      const road = this.data.face === 'road', now = this.k.now(); if (this.bk !== this.k) { this.bk = this.k; this.born = now + 1900; } const rest = now - Math.max(this.last, this.born); /* last 会为了示范往前拨，刚进来那声招呼说完才算闲着 */ if (this.playing || this.air) { this.out = 1; return; }
      if (this.touch || this.data.typing || this.data.held || !road && this.data.face !== 'arrive' || now < (this.eating || 0) /* 站着吃完 */) return; if (this.out) { if (!this.near()) return this.home(); this.out = 0; }
      if (this.slept && !(road && rest > 40000)) { this.slept = 0; this.tell('act', 'idle', 0, { from: 'sleep' }); } if (!road || now < (this.busyTill || 0)) return;
      if (!this.slept && rest > 40000) { this.slept = 1; this.tell('act', 'sleep'); }
      if (!this.slept && rest > IDLE && !this.drag && !this.data.reduced && Math.random() < ms / 1000 * .12) this.walk(this.land(LENS.toLand(this.view(), HOME.free).d + 3 + Math.random() * 12, (Math.random() - .5) * 9));
    },
    view() { return space.view(this.data.mode, this.w, this.h, true); },
    land(d, X) { return LENS.toPos(this.view(), { X, d }); },
    /* 离家不到 1.6 就算在家 */
    near() { const v = this.view(), a = LENS.toLand(v, this.tell('at') || HOME.free), b = LENS.toLand(v, HOME[this.data.mode]); return Math.hypot(a.X - b.X, a.d - b.d) <= 1.61; },
    async home() { const id = ++this.job, k = this.k; this.playing = 1; const ok = await this.tell('to', HOME[this.data.mode], { land: 1, home: 1 }); if (this.k !== k || this.job !== id) return false; this.playing = 0; if (ok !== false) this.out = 0; this.next(); return true; },
    wake() { this.last = this.k.now(); this.demoAt = this.last; if (this.data.face === 'road') this.seen[this.data.held ? 'held' : 'ball'] = 2; else if (this.data.face === 'arrive' && !this.data.rest) this.setData({ rest: true }); if (this.data.demo && !this.data.reduced) this.setData({ demo: '' }); },
    /* 走过去再回来（回来归 brain）；就在家门口的才闻一闻 */
    async walk(p) { const id = ++this.job, k = this.k, live = () => this.k === k && this.job === id; this.playing = 1; this.slept = 0; await this.tell('to', p, { land: 1, max: 24, tol: .7 }); if (!live()) return; const v = this.view(), a = LENS.toLand(v, p), b = LENS.toLand(v, HOME.free), by = Math.hypot(a.X - b.X, a.d - b.d) <= 1.6; if (by || this.data.reduced) { this.tell('act', 'sniff', 1300); if (by) this.busyTill = k.now() + 1500; else await k.wait(1300); } if (live()) { this.playing = 0; this.out = 1; this.brain(0); } },

    /* ---------- 问答：只点，不打字 ---------- */
    ask(e) {
      if (!this.k) return; this.wake(); const k = this.k, now = k.now(), id = e.currentTarget.dataset.id; if (id === Q.CHAT) return this.chatOpen(); const r = W.answer(id, this.ctx()); if (!r || this.playing && this.digging === 1 || now - (this.askAt || 0) < 450) return; const d = r.do || {}, ms = d.ms || clamp(r.lines.join('').length * 130, 1200, 3600);
      this.chatDrop(); this.askAt = now; this.fireFeel('press'); this.speak(['…']); const speaker = this.petId(); k.after(this.data.reduced ? 0 : 450, () => { if (this.petId() === speaker && !this.gs && this.data.face !== 'end') { this.tray(id); this.reply(r, d, ms); } });
    },
    /* 在外面就先回来再答 */
    async reply(r, d, ms) {
      this.speak(r.lines, r.ai && { tag: TAG }); if (this.data.held || this.digging || this.touch) return; if (this.out && !await this.home()) return; this.job++; this.playing = 0; this.last = this.k.now() + ms; this.tell('act', d.act || 'talk', ms); if (d.hop) this.tell('hop', d.hop); if (d.story) this.fireAct('pet.story', { do: d.story }); this.busyTill = this.k.now() + Math.min(3200, d.ms || 1800);
    },

    /* ---------- 按下去的样子、读屏念什么 ---------- */
    /* 按到了什么：宠物、立着的东西；空地是空的 */
    onProp(p) {
      const b = this.propBox();
      return b && Math.abs(p.x - (b.left + b.w / 2)) < Math.max(30, b.w / 2) && p.y > b.top - 12 && p.y < b.top + b.h + 14;
    },
    hitOn(p, pet) { const hit = pet ? 'pet' : !this.digging && this.onProp(p) ? 'prop' : ''; if (hit !== this.data.hit) this.setData({ hit }); },
    hitOff() { if (this.data.hit) this.setData({ hit: '' }); },
    /* 画布里那样东西：按着就压扁一点，松开弹回；减弱动态时只变淡 */
    dent(still) { const on = this.data.hit === 'prop', d = this.dip = Math.max(0, Math.min(1, (this.dip || 0) + (on ? .4 : -.25))); return still ? on ? { alpha: .75 } : {} : { bump: d * .5 }; },
    /* 托盘右边那块，照网页 pet.js 134 行 */
    partName(l, at) { const n = W.partName(l.part), t = W.ON[l.thing] || l.word; return l.play === 'ask' && t ? '跟' + t + '聊聊' : !at ? n || '' : n ? '把' + n + '装上去' : W.VERB[l.play] || ''; },

    /* ---------- 摸、戳、拎、点地 ---------- */
    pt(e) { const t = e.touches && e.touches[0] || e.changedTouches && e.changedTouches[0] || {}; return { x: t.clientX == null ? t.x || 0 : t.clientX, y: t.clientY == null ? t.y || 0 : t.clientY, t: e.timeStamp || 0 }; },
    onDown(e) {
      if (this.coming || this.bg) return;
      if (!this.k) return; const p = this.pt(e); if (this.gs) { this.feed('down', p); if (this.gs.id === 'fit') this.draw(0); return; } if (this.data.face === 'end') return; this.wake();
      const b = this.body(), on = p.y > b.top - 6 && p.y < b.bottom + 8 && Math.abs(p.x - b.x) < Math.max(26, b.w) && !this.flying; this.touch = { p, l: p, on, mv: 0, rub: 0, h: [p] }; this.hitOn(p, on);
      if (on && !this.digging) { this.tell('press', p.x, p.y); this.touch.off = this.k.after(330, () => { const t = this.touch; if (!t || t.mv >= 10 || t.rubbing) return; if (this.data.held) this.take(); this.lift(t); }); }
    },
    onMove(e) {
      if (this.bg || !this.k) return; const p = this.pt(e); if (this.gs) { this.feed('move', p); return; } const t = this.touch; if (!t) return;
      const d = Math.hypot(p.x - t.l.x, p.y - t.l.y); t.mv = Math.max(t.mv, Math.hypot(p.x - t.p.x, p.y - t.p.y)); t.h.push(p); if (t.h.length > 6) t.h.shift(); t.l = p; if (!t.on || this.digging) return;
      if (t.up) return this.tell('hold', p.x, p.y);
      const a = t.h[t.h.length - 2] || p; if (!this.tell('stroke', p.x, p.y, p.x - a.x, p.y - a.y, t.mv < 10)) return; t.rub += d;
      if (t.rub > 90 && !t.rubbing) { t.rubbing = 1; if (!this.data.held) { this.job++; this.playing = 0; } this.tell('act', 'sleep'); } if (t.rub > (t.nx || 200)) { t.nx = t.rub + 150; sound.play('rub'); this.fireFeel('tick'); this.tell('tuft', p.x, p.y); } if (t.rub > 620 && !t.said) { t.said = 1; this.say('rub'); }
    },
    onUp(e) {
      if (this.bg || !this.k) return; this.hitOff(); const p = this.pt(e); if (this.gs) { this.feed('up', p); return; } const t = this.touch; this.touch = null; if (!t) return; if (t.off) t.off(); if (!t.up) this.tell('loose');
      if (t.up) return this.drop(t, p); if (t.rubbing) { if (this.data.held) this.tell('pose', 'cheer', 5); else this.tell('act', 'cheer', 1100); this.tell('hop', 1); this.busyTill = this.k.now() + 1200; return; }
      if (t.on) { if (t.mv >= 12) return; if (this.data.held) return this.take(); if (!this.digging) this.poke(p); return; } if (t.mv <= 10 && !this.digging) this.tapGround(p);
    },
    onCancel() { if (this.gs) { this.feed('cancel', { x: 0, y: 0 }); return; } this.lift0(); },
    lift0() { this.hitOff(); const t = this.touch; this.touch = null; if (t && t.off) t.off(); if (t && t.up) this.drop(t, 0); else if (t) this.tell('loose'); },
    poke(p) {
      const b = this.body(), hz = 320 + 480 * clamp((b.bottom - p.y) / b.h, 0, 1);
      if (!this.taps || this.k.now() - this.touchAt >= 140 || Math.abs(hz - this.pokeHz) > 24) {
        tone(hz); this.pokeHz = hz;
      }
      const z = this.tell('prod', p.x, p.y), now = this.k.now(); this.taps = now - this.touchAt < 1600 ? this.taps + 1 : 1; this.touchAt = now; this.job++; this.playing = 0;
      if (z === 'head') this.say('head'); else if (z === 'foot') { this.tell('hop', 2); this.say('foot'); } else { this.tell('act', 'poke', 1000); this.tell('hop', this.taps > 2 ? 3 : 0); this.say(this.taps === 1 ? 'poke' : this.taps < 4 ? 'again' : 'lots'); }
      this.fireFeel('press'); this.busyTill = now + 1300;
    },
    lift(t) { sound.play('lift'); t.up = 1; this.grip = t; this.air = 0; this.want = null; this.job++; this.playing = 0; this.tell('pose', 'cheer', 5); this.tell('hold', t.l.x, t.l.y); this.fireFeel('hit'); this.say('lift'); },
    /* 松手：照手指最后那一下的快慢飞出去，落地了才知道是摔了（drop）、飞远了（fly）还是站稳了（land）。p 是 0 就直直放下。
       只看松手前 0.1 秒：手停稳了再松就直着落下（网页会甩出去，那是毛病）。飞着时 this.air 有值，戳它、点地都不打断；最多六秒 */
    async drop(t, p) {
      this.grip = null;
      const h = p ? t.h.filter(q => p.t - q.t < 100) : [], a = h[0] || t.l, b = h[h.length - 1] || t.l, T0 = p ? Math.max(.03, (b.t - a.t) / 1000) : Infinity, k = this.k, id = this.air = this.airs = (this.airs || 0) + 1; this.job++; this.playing = 1; let off;
      const r = await Promise.race([this.tell('fling', (b.x - a.x) / T0, (a.y - b.y) / T0), new Promise(go => { off = k.after(6000, go); })]); off(); if (this.air !== id) return;
      const to = this.want; this.air = this.playing = 0; this.want = null; this.out = 1; if (!r || this.k !== k || this.gs || this.data.face === 'end') return;
      sound.play('land'); this.fireFeel('hit'); this.tell('act', r === 'drop' ? 'sad' : 'poke', r === 'drop' ? 1100 : 900); this.say(r); this.last = this.busyTill = k.now() + 1000; if (to) this.walk(to); else this.brain(0);
    },
    tapGround(p) {
      if (this.onProp(p)) {
        this.fireFeel('press');
        if (L.here(this.leg())) {
          if (!(this.data.data || {}).inStory) this.start();
          return;
        }
        this.say('far');
      }
      const v = this.view(), f = LENS.focal(this.h), kx = (p.x - this.w / 2) / f, ky = (p.y - v.hor) / f, r = Math.hypot(1, kx); if (ky <= .01 || this.data.face !== 'road' || this.digging || this.data.held || this.data.ballOut) return;
      sound.play('ground');
      const d = clamp(LENS.EYE / ky * r, 9, 60) / r, to = this.land(d, kx * d); this.tell('halo', Object.assign({ big: this.data.reduced ? 2 : 1 /* 它一下就站上去了，圈大一点才露得出来 */, tap: 1 }, to)); if (this.air) this.want = to; else this.walk(to);
    },

    /* ---------- 球和饼干 ---------- */
    dragDown(e) { if (this.bg || !this.k || this.gs) return; this.wake(); const p = this.pt(e); const kind = e.currentTarget.dataset.k; if (kind === 'ball' ? this.data.ballOut : kind === 'star' && (!this.data.star || this.data.star.out)) return; this.drag = { k: kind, p, h: [p], mv: 0 }; this.fireFeel('tick'); this.drag.sky = this.toyDown(kind, p); if (!this.drag.sky) this.toySet(kind, 0, 0); if (this.drag.k === 'ck' && !this.playing && !this.data.held) this.tell('act', 'sniff'); },
    dragMove(e) { const d = this.drag; if (!d) return; const p = this.pt(e), x = p.x - d.p.x, y = p.y - d.p.y; d.mv = Math.max(d.mv, Math.hypot(x, y)); d.h.push(p); if (d.h.length > 6) d.h.shift(); if (d.sky) this.toyMove(x, y); else this.toySet(d.k, x, y); },
    toySet(kind, x, y) { const st = 'transform:translate3d(' + n1(x) + 'px,' + n1(y) + 'px,0) scale(1.12);transition:none'; if (kind === 'ball') this.setData({ ballDrag: st }); else if (kind === 'star') this.setData({ starDrag: st }); else this.setData({ ckDrag: st }); },
    dragUp(e, late) {
      const d = this.drag; if (d && d.cut && !late || d && d.sky && !late && e.type === 'touchcancel' && this.toyCut(e)) return; this.drag = null; if (d && d.sky) this.toyUp(); if (this.bg || !d || !this.k) return; const p = this.pt(e), a = d.h[0], z = d.h[d.h.length - 1], dt = Math.max(16, z.t - a.t), tap = d.mv < (d.k === 'ck' ? 24 /* 宠物跑远了身子很小，拖不到它身上，手指抖一下也算点 */ : 8), up = d.p.y - p.y; if (!d.sky) this.setData({ ballDrag: '', ckDrag: '', starDrag: '' }); if (e.type === 'touchcancel') return this.pk ? 0 : this.tell('act', 'idle');
      if (d.k === 'ball') { if (tap || up > 40) this.throwBall(tap ? 0 : (z.x - a.x) / dt, tap ? 1.1 : Math.max(.5, (a.y - z.y) / dt)); /* 快慢只看手指挪动的那几下，和网页一样 */ return; }
      const b = this.body(); if (tap || (Math.abs(p.x - b.x) < b.w * 1.3 && p.y > b.top - 30 && p.y < b.bottom + 40)) { if (d.k === 'star') this.pkGo(p, d.p); else this.eat(); } else if (!this.playing && !this.data.held) this.tell('act', 'idle');
    },
    /* 扔出去它就追，叼住了跑回来；拎起来、摸着它、开始玩了，球就回托盘。照原型 brain() 的 fetch / back */
    throwBall(vx, vy) {
      if (this.data.ballOut || this.data.held || this.digging || this.gs || !this.k) return; const k = this.k, home = () => HOME[this.data.mode]; this.job++; sound.play('throwBall'); if (this.data.reduced) { this.tell('put', home()); this.fireFeel('press'); this.fetched(); return; }
      this.playing = 1; const s = B.start(vx, vy, this.ground === 'stardust'); this.bp = B.step(this.data.face === 'arrive' ? B.aim(s, this.side()) : s, FAST) /* 画比算早一拍，先走一步补上 */; this.setData({ ballOut: true }); this.fireFeel('press');
      const back = this.calls = () => { off(); this.calls = null; if (this.k !== k) return; this.flying = this.bp = null; this.setData({ ballOut: false }); };
      let lt = k.now(); const off = k.every(FAST, () => {
        const n = k.now(), dt = Math.min(100, n - lt), t = this.touch; lt = n; if (this.gs || this.air || t && (t.up || t.rubbing)) return back(); this.playing = 1;
        if (this.bp.hold) { if (this.off(home()) < 1) { back(); return this.fetched(); } return this.tell('to', home(), { land: 1, max: 26, tol: .7 }); }
        const b = this.bp = B.step(this.bp, dt), at = this.land(b.d, b.x); if (b.hit) { sound.play('ballFloor'); this.tell('puff', Object.assign({ n: 1 }, at)); } this.tell('to', at, { land: 1, max: 30, tol: .25, chase: 1 });
        if (b.y < 4.5 && this.off(at) < .8) { this.bp = this.flying = { hold: 1, rot: b.rot }; sound.play('catchBall'); this.tell('hop', 1); this.fireFeel('tick'); }
      });
    },
    /* 到站：球最后停在它站的那一侧、立着的东西前面。x 不出屏幕，也不越过它 */
    side() { const c = this.cam(), h = LENS.toLand(this.view(), HOME.arrive), to = Math.min(this.pr ? this.pr.d : 99, L.REST) - 3; return { d: [Math.min(h.d + 2, to), to], x: [C.toX(c, 24, to), h.X] }; },
    fetched() { this.playing = 0; this.tell('act', 'cheer', 1500); this.say('fetch'); this.last = this.k.now(); this.busyTill = this.last + 1600; this.next(); },
    eat() {
      if (!this.k || this.gs || this.air || this.k.now() < this.eating) return; if (!(this.snack > 0)) { this.say('full'); if (!this.data.reduced && !this.data.shake) this.play(DIP, () => !this.gs, shake => this.setData({ shake })); return; }
      /* 球还在外面就收回托盘，停下来吃；举着的先收下；正刨着就放下，吃完再刨 */
      if (this.calls) this.calls(); if (this.data.held) this.take(); if (this.digging === 1) { this.digging = 0; (this.todo = this.todo || []).unshift({ k: 'dig' }); }
      this.job++; this.playing = this.pk ? 1 : 0; this.out = 1; this.snack--; const k = this.k; this.bite = k.now(); this.setData({ snack: this.snack }); this.tell('hop', 2); this.tell('act', 'poke', 1100); this.fireFeel('press'); this.busyTill = this.eating = k.now() + 1100;
      [520, 700, 880].forEach((t, i) => k.after(t, () => { tone(240 - i * 40, .1); this.tell('squash', -2.4); this.fireFeel('tick'); this.tell('puff', Object.assign({}, this.tell('at') || HOME.free, { n: 2, color: CRUMB, up: .4 })); })); k.after(900, () => this.say('eat')); this.next();
    },

    /* ---------- 小游戏：手势喂进去，view 画出来 ---------- */
    tapPart() { if (this.bg || !this.k) return; this.fireFeel('press'); if (this.data.face === 'arrive') this.start(); else this.say('far'); },
    start() {
      const l = this.leg(); if (!this.k || this.gs || !l || !L.here(l) || !G.can(l)) return;
      if (!G.get(l.play)) { const k = this.k; G.load().then(() => { if (this.up && this.k === k && !this.gs) this.start(); }, () => {}); return; }
      this.chatDrop(); this.chatFold(); this.pkEnd(1); this.job++; this.playing = 0; this.todo = [];
      if (this.data.held) this.take();
      else if (!this.got()) {
        this.mine().got = 1;
        if (!l.localPart) this.fireAct('pet.take', { stop: l.stop, part: l.part, art: this.partArt(l) });
      }
      if (this.keep) { this.keep = null; this.sp.free(); } this.digging = 0; this.touch = this.fly = this.bite = this.seal = this.bp = null; this.mv = M.create(); this.ft = this.k.now(); this.tell('hush'); const g = this.g = G.get(l.play), d = this.data.data || {}; this.fxAt = this.dieK = 0; this.petKey = ''; this.pr0 = this.pr;
      this.gs = g.start({ seed: d.seed == null ? Math.floor(Math.random() * 1e9) : d.seed, w: this.w, h: this.h, lv: d.lv || 0, leg: l, from: this.pr, reduced: this.data.reduced });
      this.syncAsk(true);
      const session = this.k, job = this.job;
      this.setData({ face: 'play', mode: this.gs.cam.mode, held: null, part: null, asks: [], end: null, gift: null, demo: '', ballOut: false }, () => { if (session === this.k && job === this.job && this.gs && this.g.view(this.gs).die) this.dieIn(); }); this.draw(0);   // 点下去这一下就换好，不等下一帧
    },
    feed(type, p) { if (this.gs.over) return; this.gs = this.g.input(this.gs, Object.assign({ type }, p)); },
    tapBtn() { if (!this.bg && this.gs && !(this.data.btn || {}).hold) { this.fireFeel('press'); this.gs = this.g.input(this.gs, { type: 'btn' }); this.draw(0); } },
    holdOn() { if (this.bg) return; this.fireFeel('press'); this.holding(true); }, holdOff() { this.holding(false); }, holding(on) { if (!this.gs) { if (!on && this.data.tail && this.data.btn) this.setData({ 'btn.cls': this.data.btn.cls.replace('is-down ', '') }); return; } { this.gs = this.g.input(this.gs, { type: 'hold', on }); this.draw(0); } },
    draw(ms) {
      if (!this.k) return; const v = this.g.view(this.gs), c = this.cam(), p = v.pet || {};
      const key = (p.pose ? p.pose.join() : p.act) + (p.flip ? 'f' : '') + (p.n || 0); if (key !== this.petKey) { this.petKey = key; if (p.pose) this.tell('pose', p.pose[0], p.pose[1], { flip: p.flip }); else this.tell('act', p.act, 0, { flip: p.flip }); } if (p.pos) this.tell('put', p.pos); { const up = p.lift || 0, flat = /hop|ask|light/.test(this.gs.id); if (up !== this.up0) this.tell('raise', this.up0 = up, flat); }
      (v.fx || []).forEach(f => { if (f.i <= this.fxAt) return; this.fxAt = f.i;
        if (f.k === 'tone') sound.play('petTone', f);
        else if (f.k === 'feel') { if (f.name === 'bounce') sound.play('dieFloor'); this.fireFeel(f.name); }
        else if (f.k === 'say') this.say(f.say); else if (f.k === 'flash') { const n = this.data.flash + 1; this.setData({ flash: n }); this.soon(() => this.setData({ flashGo: n })); } else this.tell(f.k, f.n == null ? f.v : f.n); });
      if (v.die) this.dieGo(v.die);
      const game = this.gs;
      if (game.id === 'fit' && v.hint) v.hint = { ...v.hint, kind: 'side', pull: null };
      if (game.id === 'watch') v.prog = { n: game.st === 'show' ? 1 : 0, of: 1 };
      if (game.id === 'ask') v.prog = { n: game.items.length - game.left.length, of: game.items.length };
      const st = o => { const b = C.box(c, o), z = o.bump ? ' scale(' + (1 + o.bump * .08).toFixed(3) + ',' + (1 - o.bump * .1).toFixed(3) + ')' : ''; return place(b, (o.rot ? ' rotate(' + o.rot + 'rad)' : '') + z) + (o.alpha != null ? ';opacity:' + o.alpha : '') + (o.text ? ';font-size:' + n1(b.h / 1.16) + 'px' : ''); };
      const all = v.things || [], pic = q => q.img;
      const layers = all.filter(pic).reduce((l, q) => l.concat(this.item(q, ms || 0)), this.words3(v, ms).concat(this.ring(v.dial)));
      // 无转轴仍沿用进场换角度，圈心跟随实际显示的那一帧。
      if (v.hint && game.id === 'turn' && all[0].fixed) {
        const prop = layers.find(q => q.id === 'prop');
        if (prop) Object.assign(v.hint.at[0], { x: prop.x, lift: prop.up + prop.scale / 2 });
      }
      /* 示范的大小照网页的 cue；出来那一下记住走到哪，动画从那里接着走 */
      const h = v.hint, z = h && { turn: [128, 128], tap: [120, 120], up: [62, 62], side: [116, 58] }[h.kind] || [76, 76], pull = h && (h.pull || h.rise && [0, -h.rise]), up = pull && !h.still ? ';animation:none;opacity:' + Math.sin(h.u * Math.PI).toFixed(2) + ';transform:translate(' + n1(pull[0] * h.u) + 'px,' + n1(pull[1] * h.u) + 'px)' : '', go = h && h.ms && !h.still && (this.data.hint && this.data.hint.kind === h.kind && !this.data.hint.still ? this.cueGo : this.cueGo = ';animation-delay:-' + Math.round(h.u * h.ms) + 'ms') || '', hs = h && { kind: h.kind, still: !!h.still, at: h.at.map((q, i) => { const b = C.box(c, q), w = n1(z[0] * (q.far || 1)), e = n1(z[1] * (q.far || 1)); return { i, st: 'left:' + n1(b.x) + 'px;top:' + n1(b.y) + 'px;width:' + w + 'px;height:' + e + 'px;margin:' + -e / 2 + 'px 0 0 ' + -w / 2 + 'px' + (up || go + (h.kind === 'side' ? ';--sway:' + q.sway + 'px' : '')) }; }) }, o = this.data, set = {}, put = (k, x) => { if (JSON.stringify(o[k]) !== JSON.stringify(x)) set[k] = x; };
      this.lay(layers); const l = this.leg(), hat = l && l.carry ? l.carry + (this.won() ? '*' : '') : '-'; if (hat !== this.cap) { this.cap = hat; this.tell('carry', hat === '-' ? '' : this.won() && this.src('c:' + l.carry) ? this.stamp() : this.src('c:' + l.carry)); } put('things', all.filter(q => !pic(q)).map(q => this.thing(q, st(q))));
      /* 示范淡进 0.33 秒，淡出 0.2 秒 */
      const cue = hs && hs.at.length && z[0] !== 76; if (cue || !this.cueOff) this.cueOff = cue || game.id === 'fit' ? 0 : o.hint && o.cueOn ? this.gs.t : 0; if (hs && hs.at.length || !this.cueOff || this.gs.t - this.cueOff > 200) { put('hint', hs && hs.at.length ? hs : null); if (!cue) this.cueOff = 0; } put('cueOn', !!(cue && o.hint && this.gs.t > 50));
      put('prog', v.prog ? { on: v.prog.n, of: v.prog.of, need: v.prog.need || 0, him: v.prog.him == null ? -1 : v.prog.him, dots: Array.from({ length: v.prog.of }, (_, i) => ({ i })) } : null); put('bar', v.bar == null ? null : Math.round(v.bar * 40) / 40); put('btn', v.btn ? { text: v.btn.text, hold: !!v.btn.hold, cls: (v.btn.hold ? 'is-ink is-hold ' : '') + (v.btn.on ? 'is-down ' : '') + (v.btn.wait ? 'is-wait ' : '') + (h && (h.kind === 'btn' || h.kind === 'hold') ? 'is-hint' + (h.still ? ' is-rest' : '') : '') } : null);
      if (v.log) {
        const pet = this.petId(), turn = this.round + ':' + this.gs.next;
        put('log', v.log.map(q => ({ ...q, t: petLine(q.t, pet) })));
        const picked = game.back && this.answers[game.source || game.question];
        const choices = game.bag ? [] : v.options.map((t, i) => ({ i, t: petLine(t, pet), fin: !!v.fin, picked: !!picked && picked.i === i && picked.t === t, turn }));
        for (const { i, label, t, img } of this.g.menu(this.gs, this.askList)) choices.push({ i, t: label || t, img: img || '', turn });
        put('options', choices);
        put('pick', h ? 'is-hint' + (h.still ? ' is-rest' : '') : '');
      }
      put('finder', !!v.finder);
      if (v.over) delete set.btn; /* 按钮留给收场那一段去收 */ if (Object.keys(set).length) this.setData(set); if (v.over) this.over(v.over);
    },
    /* 骰子的画布：掷骰时才有；拿不到、丢了就换成画好的那张 */
    dieIn() {
      this.dieOff();
      const g = this.gs, k = this.k, turn = this.dieTurn = {};
      const same = () => this.dieTurn === turn && this.k === k && this.gs && this.gs.id === g.id && this.data.dieOn;
      this.dieK = 0; this.dzWait = 1; k.after(1200, () => { if (same() && !this.dz) this.dzWait = 0; });
      this.setData({ dieOn: true }, () => same() && pickCanvas(this, '#die').then(q => {
        this._canvasNode = null;
        if (!same() || this.dz) return; const c = q && q.canvas, W = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
        this.dz = c && createDie({ canvas: c, W: this.w, H: this.h, dpr: W.pixelRatio || 2, hor: this.cam().hor, look: this.ground, pal: this.data.pal, reduced: this.data.reduced, clock: { now: () => k.now(), raf: f => c.requestAnimationFrame(f), caf: i => c.cancelAnimationFrame(i) }, canvas2d: (width, height) => wx.createOffscreenCanvas({ type: '2d', width, height }), onLost: () => this.dieLost(), onHit: h => { sound.play('dieFloor'); this.fireFeel('bounce'); this.tell('puff', Object.assign(C.at(this.cam(), h.d, h.x), { n: 1 })); } }) || null;
        if (!this.dz) this.dzWait = 0;
      }));
    },
    dieOff() { forget(this); this.dieTurn = this._canvasNode = this.roll = null; if (this.dz) this.dz.free(); this.dz = null; this.dzWait = 0; if (this.data.dieOn) this.setData({ dieOn: false }); },
    dieLost() {
      const roll = this.roll;
      this.dieOff();
      if (roll && this.gs && this.gs.die.on) {
        this.roll = roll;
        this.dieLand(Math.max(0, FLY - (this.gs.t - this.gs.die.t0)));
      }
    },
    /* 过 ms 毫秒告诉小游戏：停稳了 */
    dieLand(ms) {
      const roll = this.roll;
      this.k.after(ms, () => {
        if (!this.gs || !roll || this.roll !== roll || !this.gs.die.on) return;
        if (!this.dz && !this.data.reduced) sound.play('dieFloor');
        this.gs = this.g.input(this.gs, { type: 'land' });
      });
    },
    dieGo(d) {
      let z = this.dz; if (z && !z.up && !d.on && !z.put(d)) { this.dieOff(); z = null; }
      if (d.k !== this.dieK) {
        this.dieK = d.k;
        const roll = this.roll = {};
        if (z && z.up) z.roll(d.n).then(ok => { if (ok && this.k && this.roll === roll) this.dieLand(0); });
        else this.dieLand(this.data.reduced ? 200 : FLY);
      }
      if (z && z.up && !z.rolling) z.glow(d.glow);
    },
    /* 地上立着的字。一局完了没倒的跟着倒下去 */
    /* 正点那一圈：盖在东西前面，照网页的 dial */
    ring(q) {
      if (!q || q.own) return []; const c = this.cam(), k = c.f / q.d, p = C.px(c, q.d, q.x, q.y), n = K.ink(this.data.look, this.data.pal), r = q.r * k, a = q.a - Math.PI / 2;
      return [{ id: 'dial', x: 0, near: 1.15, shadow: 0, ph: q.a, draw: (x, v, al) => { x.save(); x.strokeStyle = x.fillStyle = n.face; x.globalAlpha = al * .3; x.lineWidth = .24 * k; x.beginPath(); x.arc(p.x, p.y, r, 0, 7); x.stroke(); x.globalAlpha = al * .9; x.strokeStyle = n.lit; x.lineWidth = .6 * k; x.beginPath(); x.arc(p.x, p.y, r, -Math.PI / 2 - q.tol, -Math.PI / 2 + q.tol); x.stroke(); x.globalAlpha = al; x.beginPath(); x.arc(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r, .62 * k, 0, 7); x.fill(); x.restore(); } }];
    },
    words3(v, ms) { const w = this.w3; if (v) this.gone = v.walk || 0; if (!w || (!v && !w.list.length)) return []; w.sync((v && v.words) || [], { look: K.turned(this.ground, this.data.pal) || this.ground, walk: this.gone, dt: (ms || 0) / 1000, still: this.data.reduced, quick: !this.gs, puff: (d, x) => this.tell('puff', Object.assign(C.at(this.cam(), d, x), { n: 3 })) }); const items = w.items(this.cam(), this.tell('zoom') || moveScale(this.w, this.h));
      if (!this.gs && this.pr && this.pr.d > 70) {
        const alpha = 1 - require('../run-ground/fx.js').fog(this.pr.d);
        items.forEach(q => { q.alpha = alpha; });
      }
      return items;
    },
    thing(q, st) { return { id: q.id, text: q.text || '', st, cls: q.shadow ? 'has-sh' : '' }; },
    // 仅认本轮主问题新回的开路凭据。送物、支线和重进时已有的路线都不算。
    watchUnlock({ stop, i }) {
      const before = this.data.run, round = this.round;
      if (!before?.sessionId || before.road?.now !== stop || this.gs?.id !== 'ask' ||
          this.askStop !== stop || !Number.isInteger(i) || i < 0) return;
      const active = () => this.k && !this.bg && !this.data.ice && this.gs?.id === 'ask' &&
        this.round === round && this.data.run?.sessionId === before.sessionId && this.leg()?.stop === stop;
      return run => {
        const q = run?.askUnlock;
        if (!active() || !q || run.enabled !== true || run.sessionId !== before.sessionId ||
            run.road?.now !== stop || run.road.over || run.leg?.stop !== stop || run.leg.play !== 'ask' ||
            q.stop !== stop || q.i !== i ||
            !Number.isInteger(run.stateVersion) || !(run.stateVersion > before.stateVersion) ||
            typeof q.receiptId !== 'string' || !q.receiptId.trim() || q.receiptId === before.askUnlock?.receiptId ||
            q.receiptId === this.lastUnlock || typeof q.routeName !== 'string' || !q.routeName.trim()) return;
        this.lastUnlock = q.receiptId;
        const show = () => {
          if (!active() || this.lastUnlock !== q.receiptId) return;
          this.tip('多了一条路 ' + q.routeName.trim(), true);
          this.tell('act', 'cheer', 1500);
          this.fireFeel('cheer');
        };
        if (this.data.toast) this.k.after(2400, show); else show();
      };
    },
    /* 问了哪一句告诉外面（合同的 ask）；送的东西在回来的 run.items 里，演一次 */
    gifted(run) {
      const q = this.wish && L.given(run, this.wish);
      if (!q) return;
      this.wish = null;
      if (!this.data.on || !this.k || !q.name) return;
      const a = Array.from(q.name);
      this.fireFeel('win'); this.tell('hop', 2);
      this.tip((q.in === 'wait' ? '待领取：' : '拿到') + (a.length > 6 ? a.slice(0, 5).join('') + '…' : q.name));
    },
    // run 先于故事页投影到达时，旧行也必须仍在当前背包里。
    syncAsk(start) {
      const s = this.gs;
      if (!s || s.id !== 'ask') return;
      const { run, data } = this.data, offer = data && data.offer, session = run && run.sessionId;
      if (start) {
        if (!this.answers || this.askSession !== session || this.askStop !== s.leg.stop) this.answers = {};
        this.askSession = session; this.askStop = s.leg.stop; this.round = session + ':' + ++askRound;
      } else if (this.askSession !== session) { this.wish = null; return this.quit(); }
      const same = offer && session && offer.session === String(session) && offer.stop === s.leg.stop;
      this.askList = !same ? [] : offer.items.map(q => {
        if (q.i === 'clue') return q.say === run.clue && q;
        if (q.i === 'side') return run.side && run.side.done === true && q.say === run.side.gift && q;
        if (!q.label) return offer.themeVersion >= run.stateVersion && q;
        const item = Array.isArray(run.items) && run.items.find(x => x && x.in === 'bag' && !x.pending &&
          q.key === JSON.stringify([x.stop, x.from, x.id, x.name, x.stat, x.d]));
        if (!item) return null;
        const img = item.img || (item.from === 'part' && RATIO['p:' + item.id] ? this.src('p:' + item.id, 'pic') : '');
        return { ...q, img };
      }).filter(Boolean);
      if (s.source) this.gs = this.g.refresh(s, this.askList, same && offer.waiting);
      this.hiddenAsk();
    },
    hiddenAsk() {
      const s = this.gs;
      s.hidden = this.askList.some(q => (q.label || q.img) && q.back && q.back.length && !s.shown.includes(q.key));
    },
    tapOption(e) {
      const g = this.gs, { i, turn } = e.currentTarget.dataset, { run } = this.data;
      if (this.bg || !g || g.id !== 'ask' || g.st !== 'you' || turn && turn !== this.round + ':' + g.next) return;
      this.feed('pick', { i, list: this.askList });
      this.hiddenAsk();
      if ((g.bag !== this.gs.bag && this.gs.st === 'you') || this.gs.over) this.fireFeel('press');
      if (g.back && this.gs.st === 'think') this.answers[g.source || g.question] = { i, t: g.back[i].t };
      // 只有真正消费了一条主问题才上报。出示、追问、收起和结束都不算。
      const stop = g.leg.stop;
      if (this.gs.left.length < g.left.length && Number.isInteger(stop) && stop > 0) {
        if (!L.given(run, stop)) this.wish = stop;
        this.fireAct('pet.ask', { stop, i: L.asked(g.leg, g.left[i]) });
      }
      this.draw();
    },
    /* 不玩了 */
    leave() {
      if (this.data.routeToast) this.setData({ toast: '', routeToast: false });
      const q = this.gs && this.gs.prop; if (q) this.pr = q.on ? { d: q.d, x: q.x, k: q.z * q.g / T.of(this.leg()).k } : this.gs.id !== 'light' && this.pr0 ? Object.assign({}, this.pr0) : null; /* 玩的时候没露面的，从原来站的地方走过来 */ if (this.pr) this.pr.back = 1; this.gs = null; this.g = null; this.seal = null; this.mv = M.create(); this.dieOff(); if (!this.keep) this.sp.free(); this.sig = this.cap = ''; this.tell('raise', 0); this.up0 = null; this.setData({ face: 'none' }); this.bare();
    },
    bare() { this.setData({ things: [], hint: null, cueOn: false, prog: null, bar: null, btn: null, log: [], options: [], finder: false, end: null, gift: null, tail: false }); },
    /* 返回键：页面先调它。开着就先回故事，返回 true */
    /* 说点别的：按钮都在这里接，做事的在 chat.js */
    quickAsk() { if (this.k && !this.data.typing) this.setData({ quick: true }); },
    chatOpen() { this.openChat(); },
    chatFold() { return this.foldChat(); },
    chatInput(e) { this.typeChat(e); },
    chatSend() { this.sendChat(); },
    chatKeys(e) { this.liftChat(e); },
    noop() {},
    back() { if (!this.k) return false; if (this.chatFold()) return true; this.close(); return true; },
    quit() { if (!this.k || !this.gs && this.data.face !== 'end') return; this.fireFeel('press'); this.job++; this.playing = 0; this.busyTill = 0; this.seal = this.keep = null; this.leave(); this.tell('act', 'idle'); this.road(); },
    over(r) {
      const l = this.leg() || {}, play = this.gs.id, k = this.k, win = !!r.win, paper = win && l.carry && !r.keep; if (r.keep) this.keep = this.g.view(this.gs).things.filter(q => q.img === 'x:shot'); const late = paper && !this.data.reduced, { prog, btn } = this.data; this.leave(); this.job++; this.overAt = k.now(); const id = this.job; this.setData({ face: 'end', mode: C.END }); if (late) this.setData({ prog, btn, tail: true });   // 章盖下去以前，按钮和进度点还在，同网页
       this.tell('put', { x: 0, near: 1.01 });   // 原型 near2：Y(.97)

      sound.play(win ? 'petWin' : 'petLoss');
      // 星空重力小，举纸时轻跳，850 ms 落章时别把纸顶进天幕。
      if (win) { this.mine().done = 1; this.snack++; this.tell('act', 'cheer'); this.tell('hop', paper && this.ground === 'stardust' ? 0 : 3); this.fireFeel('cheer'); } else this.tell('act', 'sad');   // 网页在玩完那一屏一直做着，不回待机
      this.scene(); if (paper) { this.seal = k.now(); if (this.src('c:' + l.carry)) this.stamp(); }
      if (paper) k.after(late ? 850 : 0, () => {
        if (this.job !== id) return;
        this.stage(0); sound.play('stamp'); this.fireFeel('win'); this.tell('squash', -4);
      });
      k.after(late ? 1000 : 30, () => { if (this.job !== id) return; if (win) this.say('done'); this.setData({ tail: false, prog: null, btn: null, end: { win, ask: play === 'ask' }, wonPre: win && !this.data.reduced, snack: this.snack }); this.soon(() => this.setData({ wonPre: false })); });
      this.pay(R.finish(this.rw, { play, win, stop: l.stop }, this.data.run));
    },
    /* 等服务器回话：久了能再点一次，回来了才演；人不在那一屏了就在上面飘一下 */
    pay(r) {
      this.rw = r.mem; if (r.send) { this.fireAct('pet.play', r.send); const k = this.rw.cur; this.k.after(R.LATE, () => this.pay(R.late(this.rw, k))); }
      const g = r.got, end = this.data.face === 'end'; if (g && g.text) { this.fireFeel('win'); if (!end || (this.k.now() - (this.overAt || 0) > 900 && !(this.seal && this.ground === 'stardust'))) this.tell('hop', 2); /* 星空举着章时，迟到的奖励不再把它顶上去 */ if (!end || !R.view(this.rw)) this.tip(g.text); }
      const gift = end ? R.view(this.rw) : null, got = gift && gift.st === 'done' && !(this.data.gift && this.data.gift.st === 'done'); this.setData({ gift, bump: false });
      if (got && !this.data.reduced) this.soon(() => { this.setData({ bump: true }); this.k.after(200, () => this.setData({ bump: false })); });
    },
    tapGift() { if (this.k) this.pay(R.again(this.rw)); },
    again() { if (!this.k || this.gs || this.data.face !== 'end') return; this.fireFeel('press'); this.start(); },
    onPetAct(e) { const d = e.detail || {}; if (d.type && d.type !== 'pet.tap') this.triggerEvent('act', d); },
    onPetFeel(e) { this.triggerEvent('feel', e.detail); }
  }
});
