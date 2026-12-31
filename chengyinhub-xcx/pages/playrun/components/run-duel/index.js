/* run-duel 较量：掷骰画面里唯一一块 WebGL 画布和它的场景归这里，骰子、光路、输赢都画在上面。
   演什么由 engine/flow.js 说了算，怎么演在 engine/stage.js；这个文件只管画布、手指、属性和事件。
   自己不发请求、不掷点数、不算输赢。kind（first | mid | end）、from、icons 从 data 来。 */
'use strict';
const parts = require('./parts.js');
const film = require('../run-die-film/engine/film.js');
const { src: propUrl } = require('../run-pet-mode/art.js'), { PARTS } = require('../run-pet-mode/parts.js'), { store } = require('../run-pet/store.js');
const { createStage } = require('./engine/stage.js');
const { relay } = require('./engine/relay.js');
const { dieLook, skin, mix } = require('../../skins/index.js');
const { art, flatArt, how } = require('./engine/art.js'), story = require('../story-die/draw.js');
const { tint, readable } = require('./engine/tint.js');
const small = (w, h) => wx.createOffscreenCanvas({ type: '2d', width: w, height: h });
const { readBig } = require('../../core/measure.js');
const { nameOf } = require('./engine/pets.js'), { BACK, FADE, HAND } = require('./engine/ease.js');
const { canvasClock } = require('../../core/clock.js'), { freeCanvas } = require('../../core/canvas.js');
const { holdAccelerometer } = require('../../../../utils/play-shake.js'), { G } = require('./engine/guide.js'), { low } = require('../run-open/engine/tone.js');
const sound = require('../../core/sound.js'), SOUND = { slam: 'snap', tick: 'snap', leap: 'snap', win: 'done', big: 'done', close: 'done', luck: 'done' };   // 落定一声，加成一条比一条高，赢了响三下；输了不响
let heard = false;   // 这次打开小程序以来收到过读数：以后不会再弹隐私说明，轮到你就能听
const letter = require('../run-win/engine/letter.js'), { paleOf, dressed, textOf, SIZE } = require('../run-win/engine/word.js');
const base = require('../../core/base-behavior.js'), { petOf } = require('../../core/pet.js');
const SLOT = { first: 'start', mid: 'mid', end: 'end' }, RETRY = 2, WAIT = 1500;   // WAIT：从打开算起，这么久还没有能用的画布，就出平面的那两颗
const GROUND = 2500;
/* 每次打开时画面上的东西都从这儿开始 */
const blank = () => ({ lens: '', bubStyle: '', tip: '', arrowStyle: '', dotStyle: '', packed: false, tiles: [], dimmed: false, returning: false, drift: [], wake: [], fly: [], starFly: [], flatA: {}, flatB: {}, used: [], bits: [], hand: false, arrow: false, sr: false, bubOn: false, bubLines: '', bubMore: false, ask: 0, many: false, askHint: '', stars: [], dotOn: false, dotCls: '', dotNum: '', guide: false, guideText: '', phone: false, swing: '', nudge: 0, spark: false, why: [], whyAt: [], whyOn: false, whyStyle: '', whySize: '', icon: 0, more: '', flatC: {} });
/* 宠物站在最近处有多高：网页站在老地方（离地平线 .3 / .86）时，平常 186 像素，结尾 204；屏矮就跟着小，气泡才压不到眼睛和标题（dice.js 的 g.pu） */
const tallOf = (kind, H) => (kind === 'end' ? 204 : 186) * 0.86 / 0.3 * Math.max(0.62, Math.min(1.05, H / 844));
/* 「再掷」外面那一圈：平时收着，示范一次就用 1.2 秒扩开、淡掉。不动的那一种归样式表 */
const RING = { off: 'box-shadow:0 0 0 0 var(--ink)', go: 'box-shadow:0 0 0 8px rgba(127,127,127,0);transition:box-shadow 1.2s ease-out' };   /* ds-ok 光圈只走 8：离旁边那颗 10 */
const REST = 1500;   // 挂好以后这么久，宠物也画出来了，它那边的循环也停
const OFTEN = ['swing', 'lens', 'bubStyle', 'tip', 'arrowStyle', 'dotStyle', 'drift', 'wake', 'fly', 'starFly', 'flatA', 'flatB', 'flatC'], SELDOM = Object.keys(blank()).filter(k => !OFTEN.includes(k));   // 加了新的一样，下面 _put 里两处也要写上

Component({
  options: { virtualHost: true },
  behaviors: [base],
  properties: {
    hosted: Boolean,
    result: { type: Object, value: null }, petName: { type: String, value: '' },
    park: { type: Boolean, value: false },   // 真：挂好、画好、停着，看不见也点不到；改成假的那一下（同时给 data.from）马上开演
    hold: { type: Boolean, value: false }   // 真：照常淡入，但还不轮到玩家（故事那一页倒下去的 560 毫秒）
  },
  data: {
    moreAt: '', big: null, wait: false, sky: '', art2: [], low: false, thin: false, ring: RING, starOn: false, live: false, away: false, out: false, slow: false, swift: false, back: false, none: false, walk: false, dotSrc: '', dotInk: '', flat: false, film: false, cvs: [], cv: '', ink: '', art: {}, safe: 0, who: '', need: '', body: null, ...blank()
  },
  observers: {
    show(v) { if (v) this._open(); else if (this.properties.hosted) this._free(); else this._leave(); },
    park(v) { if (!v) this._go(); },
    run(v) { if (this._parked) { if (this._key(v) !== this._parked) this._again(); } else if (!this._s) { if (this.properties.show) this._open(); } else if (v) this._s.flow.receive(v); },
    result(v) { if (v && this._s && !this._parked) this._s.flow.receive(v); },
    data(d) { if (this._out && !this._backed && d && d.tale && d.tale !== this._tale) this._fade(d.tale); if (d && d.back) this._back(d.from, d.corner); else if (this._backed) { this._backed = false; if (this._out) this._free(); if (this.properties.show && !this._s) this._open(); } },
    hold(v) { if (this._s) this._s.hold(v); },
    'look, pal': function (l, p) { this._dress(l, p); }
  },
  lifetimes: { created() { this._timers = []; }, attached() { this._timers = this._timers || []; if (this.properties.show) this._open(); }, detached() { this._free(); } },
  pageLifetimes: {
    hide() {
      if (this._hid) return;
      this._hid = true;
      // 还在等节点或分包时没有场景可暂停。作废这一轮，回来再量，不让超时分支在后台开演。
      if (this._opening) {
        this._resumeOpen = true; this._opening = false; this._token++;
        this._timers.splice(0).forEach(clearTimeout);
        this.setData({ cvs: [] });
      }
      if (this._cancelPulse) this._cancelPulse();
      if (this._s && !this._bare) this._s.stop();
      this.setData({ away: true });
    },
    show() {
      this._hid = false;
      if (this._resumeOpen && this.properties.show) this._open();
      if (this._resumeDress) {
        this._resumeDress = false;
        this._dress(this.properties.look, this.properties.pal);
      }
      if (this._s && !this._bare) {
        if (this._parked && !this.properties.park) this._go();
        else if (!this._parked) this._s.start();
        if (this._resumeMount) this._resumeMount();
        if (this._resumePulse && !this._cancelPulse && !this._out) this._resumePulse();
        if (this._resumeWarm) this._warm();
        if (this._resumeLetters) this._letters();
      }
      this.setData({ away: false });
    }
  },
  methods: {
    _dress(l, p) {
      if (!this._s || this._backed || this._bare) return;
      if (this._hid) { this._resumeDress = true; return; }
      if (this._parked) { this._again(); return; }
      const c = this._paint(l, p);
      this.setData({ art: c.art, ink: c.ink, sky: this.data.sky && skin(l, p).bg });
      this._s.dress(l, p, this._cv);
      if (this._lit) this._warm();
      this._letters();
    },
    _paint(look, pal) {
      const s = tint(look, pal), light = !!skin(look, pal).light, warm = readable(s.d2, '#ff9c4a') === '#ff9c4a' ? '#ff9c4a' : '#c2500a', v = { ink: s.ink, how: how(look, s.ink, light), popc: s.popc, acc: s.acc, dn: readable(s.d2, s.dn), warm, dyn: s.dyn, dxn: s.dxn, low: `rgba(8,14,24,${low(look, pal)})` }; /* ds-ok 骰子上幸运数字的颜色 */
      // 纸本小图还没解好时，先用同一套纸色铺出地面。
      if (look === 'paper') v.floor = mix(s.bg, s.ink, light ? .14 : .52);
      this._stone = flatArt(look, dieLook(look, pal));
      return { art: art(look, s, light), ink: Object.keys(v).map(k => `--${k}:${v[k]}`).join(';') };
    },
    _kind(run) { const d = this.properties.data || {}; return SLOT[d.kind] ? d.kind : run.phase === 'START' || run.phase === 'POINTS' ? 'first' : run.canRoll === 'end' || (run.end && run.end.n && !run.end.final) ? 'end' : 'mid'; },
    /* 挂着的那一份还能不能用：这几样都没变才能直接演 */
    _key(run) { const p = this.properties, k = run && this._kind(run); return run ? JSON.stringify([k, run.need && run.need[SLOT[k]], run.stat && run.stat.luck, run.clue || '', p.pet, !!p.reduced]) : ''; },
    _again() { this._free(); this._open(); },
    _go() {
      if (!this._parked || this._hid) return; const p = this.properties, same = this._key(p.run) === this._parked, s = this._s; if (!same) { this._again(); return; }
      this._parked = ''; const g = this.selectComponent('#pet'); if (g && g.rest) g.rest(false); s.open({ run: p.run, from: (p.data || {}).from }); if (this._s === s && !this._hid) s.start();
    },
    /* 做成过的那几件的图（run.made），掷之前先下到手机里；没有图、没下来的用爪印 */
    _things(run) {
      const got = this._thing || (this._thing = {});
      (run.made || []).slice(-3).forEach(m => { const url = m.part || m.thing ? propUrl(null, m.part ? 'p:' + m.part : 'o:' + m.thing + (PARTS[m.thing] && PARTS[m.thing].l.length ? '-all' : ''), 'pic') : ''; if (url) store.get(url).then(path => { if (path) got[m.stop] = path; }); });
    },
    _open() {
      const p = this.properties, run = p.run; if (this._s || this._opening || !run || (p.data && p.data.back)) return;
      const kind = this._kind(run);
      if (run.enabled === false) { this.triggerEvent('done', { kind, off: true }); return; }
      if (this._hid) { this._resumeOpen = true; return; }
      this._things(run); this._opening = true;
      if (!this._resumeOpen || !this._said) this._said = [];
      this._resumeOpen = false; this._asked = this._numb = false;   /* 画布还没到时别人叫它做的事：先记着，建好了按次序补上 */
      this._token = (this._token || 0) + 1; this._lost = 0; const token = this._token, win = wx.getWindowInfo(), sa = win.safeArea, safe = sa ? Math.max(0, win.screenHeight - sa.bottom) : 0;
      const d = p.data || {}, pick = this._pick = d.film ? parts.createPick({ store: { get: k => wx.getStorageSync(k), set: (k, v) => wx.setStorageSync(k, v) } }) : null;   // 图在哪：data.film = {manifest, base}
      const c = this._paint(p.look, p.pal); this._v = blank(); this._pics = null;
      const wait = p.look === 'paper'; if (wait) this._later(() => this.onGround(), GROUND);   // 纸本小图几乎全黑，等场景图
      this.setData({ borrow: !!p.hosted && kind === 'first' && !pick, wait, art2: [], sky: kind === 'first' ? skin(p.look, p.pal).bg : '', body: { tall: tallOf(kind, win.windowHeight) }, live: true, starOn: false, out: false, slow: false, swift: false, back: false, none: false, walk: false, dotSrc: '', dotInk: '', flat: false, film: !!pick && pick.kind === 'film', cvs: [{ id: `c${token}` }], cv: '', safe, low: win.windowHeight < 620, thin: win.windowWidth < 350, art: c.art, ink: c.ink, who: nameOf(p.pet, p.petName), need: run.need ? run.need[SLOT[kind]] : '' });
      const all = { left: 0, top: 0, width: win.windowWidth, height: win.windowHeight }, mine = () => token === this._token && this._opening; let box = null; this._due = Date.now() + WAIT; this._via = 'own'; this._attempts = 0; this._rollKind = kind;
      /* 模拟器的 Skyline 里查画布一直不回话：不能干等。晚到的那块还掉，不再换上来 */
      const ready = pick && film.load();
      this._later(() => {
        if (!mine()) return;
        if (ready) film.expire(ready);
        this._begin(kind, run, box || all, null, win, safe);
      }, WAIT);
      const own = () => {
        if (!mine()) return;
        this.createSelectorQuery().select('.dz__cv').fields({ node: true }).exec(r => {
          const c = r?.[0]?.node;
          if (!mine()) { if (c && c !== this._cv) freeCanvas(c); return; }
          if (!c && this._attempts && this._via !== 'own-empty') {
            this._via = 'own-empty'; this._later(own, 48); return;
          }
          this._begin(kind, run, box || all, c || null, win, safe);
        });
      };
      // 插槽和题壳可能晚于首掷挂载。共用节点没回话也要留时间给独立 WebGL。
      const borrowing = () => mine() && this.data.borrow;
      const borrow = () => {
        if (!borrowing()) return;
        this._attempts++;
        const shell = this.selectOwnerComponent?.()?.selectComponent?.('#q-shell');
        if (!shell?._ready || !shell.data.rolling) {
          this._via = shell ? 'not-ready' : 'no-shell';
          this._later(borrow, 32); return;
        }
        if (this._attempts === 1) this._via = 'query';
        require('../q-kit/board').acquire(shell, () => borrowing() && shell.data.rolling, why => { this._via = why; }).then(s => {
          if (!borrowing()) return;
          if (s) this._begin(kind, run, box || all, s.canvas, win, safe);
          else this._later(borrow, 32);
        });
      };
      const query = () => {
        if (!mine()) return;
        this.createSelectorQuery().select('.dz').boundingClientRect().exec(r => {
          if (r?.[0]?.width && r[0].height) box = r[0];
        });
        if (!this.data.borrow) return own();
        this._later(() => {
          if (borrowing()) this.setData({ borrow: false }, own);
        }, 400);
        borrow();
      };
      this._show(this._v, () => {
        if (!ready) return query();
        ready.then(ok => {
          if (!mine()) return;
          if (ok) return query();
          // 本次按没有清单走，下一次打开可重试。
          this._pick = null;
          if (this.data.film) this.setData({ film: false }, query);
          else query();
        });
      });
    },
    /* 有画布的起不来就出平面的；平面的也起不来，收干净、说一声现在掷不了，再把错原样抛出去（总控靠 wx.onError 认出是谁坏了） */
    _begin(kind, run, box, canvas, win, safe) {
      try {
        if (!canvas) this.setData({ cvs: [], film: false });
        this._start(kind, run, box, canvas, win, safe);
        if (this._s && !this._s.flat) this._route(this._s.scene.film ? 'film' : 'webgl');
        if (canvas) this._pulse(() => this._begin(kind, run, box, null, win, safe));
      } catch (e) {
        this._via = 'start-error'; this._drop(); freeCanvas(canvas); if (canvas) { this._begin(kind, run, box, null, win, safe); return; }
        this._free(); this.setData({ live: false, cvs: [] }); this.fireDone({ kind, blocked: true, broken: true }); throw e;
      }
    },
    /* 画布给了，可是一帧都不走：也算不能用。切到后台本来就不走，回来再数 */
    _pulse(flat) {
      const s = this._s, clock = this._clock;
      if (!s) return;
      const check = ms => {
        const id = clock.raf(() => { this._said = this._resumePulse = null; cancel(); });
        const timer = setTimeout(() => {
          cancel();
          if (this._s !== s || this._out) return;
          const c = this._cv; this._via = 'no-frame'; this._drop(); freeCanvas(c); flat();
        }, ms);
        const cancel = () => { clearTimeout(timer); clock.caf(id); this._cancelPulse = null; };
        this._cancelPulse = cancel;
        this._resumePulse = () => check(WAIT);
      };
      check(Math.max(300, this._due - Date.now()));
    },
    _drop() {
      this._lettersOut?.forEach(d => d.free());
      this._lettersOut?.clear();
      if (this._cancelPulse) this._cancelPulse();
      this._resumePulse = this._resumeMount = null;
      this._resumeDress = this._resumeLetters = this._resumeWarm = false;
      const s = this._s, c = this._clock;
      this._s = this._clock = this._cv = null; this._parked = '';
      if (this._lit) { this._lit.free(); this._lit = null; }
      if (s) s.free();
      if (c) c.free();
    },
    _route(mode) {
      console.info('[dice-render]', this._rollKind, mode, this.data.borrow ? 'shared' : 'own', this._via, this._attempts, this._cv?.width || 0, this._cv?.height || 0, Date.now() + WAIT - this._due);
    },
    _start(kind, run, box, canvas, win, safe) {
      const p = this.properties, d = p.data || {}, icons = d.icons || {}; this._box = box; this._cv = canvas || null;
      readBig(); const clock = this._clock = relay(canvasClock(canvas)); let cap = null; try { const m = wx.getMenuButtonBoundingClientRect(); if (m && m.width) cap = { left: m.left - box.left, bottom: m.bottom - box.top }; } catch (e) { cap = null; }
      const stage = this._s = createStage({
        parts: parts.withCanvas(small), surface: this.data.borrow && require('../q-kit/board').surfaces.get(canvas), canvas: this._cv, clock, kind, run, look: p.look, pal: p.pal, reduced: p.reduced, hold: p.hold, park: p.park, who: petOf(p.pet).id, from: d.from || null, W: box.width, H: box.height, safe, top: Math.max((win.statusBarHeight || 0) - box.top + 4, cap ? cap.bottom + 6 : 4),   /* 气泡不盖住返回和标题那一行 */ cap, dpr: win.pixelRatio || 2, crop: (top, h, then) => this.setData({ cv: `top:${top}px;height:${h}px` }, then), pet: this.selectComponent('#pet'), tall: tallOf(kind, win.windowHeight), film: canvas && this._pick && { pick: this._pick, manifest: d.film.manifest, base: d.film.base },
        canvas2d: small, shake: !this._numb && typeof wx.startAccelerometer === 'function' && typeof wx.onAccelerometerChange === 'function', known: heard, listen: on => (on ? this._listen() : this._deaf()),
        icons: b => (b.k === 'hp' ? this.data.art.heart : b.k === 'deed' && this._thing[b.stop] || this.data.art[{ touch: 'luck2', luck: 'luck2', thought: 'thought', mod: 'mod', rest: 'mod' }[b.k]] || (b.k === 'deed' ? this.data.art.paw : icons[b.k] || (b.k === 'clue' ? this.data.art.mod : this.data.art.paw))),
        set: (q, then) => { ['flatA', 'flatB', 'flatC'].forEach(k => { if (q[k] !== undefined) q[k] = this._flat(q[k], k); }); Object.assign(this._v, q); this._show(q, then); },
        act: (type, payload) => this.fireAct(type, payload), feel: (name, step) => { this.fireFeel(name, step); if (SOUND[name] && (name !== 'tick' || step !== undefined) /* 赢了推光也发 tick，那些不响 */) sound.play(SOUND[name], { step }); },
        flat: drawing => { this._route(drawing ? 'flat-pen' : this._cv ? 'flat-gl' : 'flat-no-canvas'); this.setData({ flat: true }); if (!drawing) this._remount(); }, solid: () => { this._route(this._pick?.kind === 'film' ? 'film' : 'webgl'); this.setData({ flat: false }); this._later(() => this._warm(), 60); },
        onThrow: () => this._later(() => this._letters(), 60),
        prize: d.prize === true, intro: d.kind === 'first' && d.prize == null,
        home: () => this.triggerEvent('cue', { who: 'page', do: 'home', args: [] }),
        done: r => { this.fireDone(r); if (r.off || r.blocked || r.kind !== 'first') this._leave(); }
      });
      this._opening = false; if (this._veil) this._cover();
      if (p.park) { this._parked = this._key(run); stage.ready(() => { this._warm(); this._letters(); if (stage.scene.film) stage.scene.draw(); }); this._later(() => { const g = this._parked && this.selectComponent('#pet'); if (g && g.rest) g.rest(true); }, REST); if (this._key(p.run) !== this._parked) this._again(); return; }
      if (p.run !== run && p.run) stage.flow.receive(p.run);
      stage.open(); if (this._s === stage) { stage.start(); (this._said || []).forEach(q => stage.cue(...q)); if (!canvas) this._said = null; } this._later(() => this._warm(), 200);
      if (kind !== 'first' || run.start) this._later(() => this._letters(), 700);
    },
    /* 输赢两个大字的材质：等你掷的时候就画好、取好，赢一张输一张。画不出来、没取到就还是原来的白字 */
    _letters(i) {
      if (!this._s || this._out) return;
      this._resumeLetters = !!this._hid;
      if (this._hid) return;
      const p = this.properties, look = p.look, pal = p.pal, k = ['win', 'lose'][i || 0]; if (!i) { this._pics = {}; this.setData({ art2: [] }); } if (!k || !letter.has(look)) return;
      const mine = this._pics, next = () => { if (this._pics === mine && this._s && !this._out) this._later(() => { if (this._pics === mine) this._letters((i || 0) + 1); }, 60); }; let d = null;
      try { d = letter.draw({ look, ok: !i, light: paleOf(look, pal), text: textOf({ ok: !i, total: 0, need: 0 }).w, px: SIZE(this._box.height), make: small }); } catch (e) { d = null; } if (!d) return next();
      const pending = this._lettersOut || (this._lettersOut = new Set());
      pending.add(d);
      const px = SIZE(this._box.height), end = src => {
        if (!pending.delete(d)) return;
        d.free();
        if (this._pics !== mine || !this._s || this._out) return;
        if (this._hid) { this._resumeLetters = true; return; }
        if (src) this.setData({ art2: this.data.art2.concat({ k, src, W: d.W, H: d.H, px }) });
        next();
      };
      try { wx.canvasToTempFilePath({ canvas: d.canvas, fileType: 'png', success: r => end(r.tempFilePath), fail: () => end('') }); } catch (e) { end(''); }
    },
    onGround() { if (this.data.wait) this.setData({ wait: false }); },
    onLetter(e) { const q = this.data.art2.find(a => a.k === e.currentTarget.dataset.k); if (q && this._pics) this._pics[q.k] = q; },
    /* 放图的骰子：输赢要用的小图先画好，分出高下那一刻不卡。立体的那一套由 stage 自己备 */
    _warm() {
      if (!this._s || this._out) return;
      this._resumeWarm = !!this._hid;
      if (this._hid) return;
      const S = this._s && this._s.scene, was = this._lit, p = this.properties; this._lit = null;
      if (S && S.film) try { this._lit = parts.withCanvas(small).prepareWin({ scene: S, look: S.look, pal: S.pal, who: petOf(p.pet).id }); } catch (e) { this._lit = null; }
      if (was) was.free();
    },
    /* 画布画不了了（显卡丢了）：平面的先顶着，换一块新的，等手上没动静再变回立体的。试两次还不行就一直用平面的 */
    _remount() {
      if (!this._clock || !this._cv || this._lost >= RETRY) return; this._lost++; this._clock.use(canvasClock(null)); this._cv = null; const token = this._token;
      const current = () => this._token === token && this._s && !this._out;
      const mount = () => {
        this._resumeMount = null;
        if (!current()) return;
        if (this._hid) { this._resumeMount = mount; return; }
        this.setData({ borrow: false, film: !!this._pick && this._pick.kind === 'film', cvs: [{ id: `c${token}-${this._lost}` }] }, () => {
          if (!current()) return;
          this.createSelectorQuery().select('.dz__cv').fields({ node: true }).exec(r => {
            const c = r && r[0] && r[0].node;
            if (!current() || this._hid) {
              if (c && c !== this._cv) freeCanvas(c);
              if (current()) this._resumeMount = mount;
              return;
            }
            if (c) { this._cv = c; this._clock.use(canvasClock(c)); this._s.revive(c); }
          });
        });
      };
      this._later(mount, 0);
    },
    /* 画面上会变的分两拨：每帧都可能动的位置，和偶尔才换的内容。哪一拨变了就发哪一拨 */
    _show(q, then) {
      if ('big' in q) {
        const g = q.big, was = this.data.big, k = g && !(/ off/.test(g.cls) && was && !was.src) && this._pics ? this._pics[/^win/.test(g.cls) ? 'win' : 'lose'] : null, b = g && dressed(g, k) /* 出来的时候是什么就一直是什么，退下去的时候不换 */, up = !!b && !b.still && !this.data.reduced && !/ off/.test(b.cls) && (!was || / off/.test(was.cls));   // 新出来的：先摆好起步的样子，下一拍放开，自己过渡进来
        this.setData({ big: up ? Object.assign({}, b, { cls: b.cls + ' pre' }) : b }); if (up) this._later(() => { if (this.data.big && this.data.big.cls === b.cls + ' pre') this.setData({ 'big.cls': b.cls }); }, 20);
      }
      const v = this._v; if ('moreAt' in q) this.setData({ moreAt: q.moreAt });
      const often = OFTEN.some(k => k in q);
      if (SELDOM.some(k => k in q)) this.setData({ packed: v.packed, tiles: v.tiles, dimmed: v.dimmed, returning: v.returning, used: v.used, bits: v.bits, hand: v.hand, arrow: v.arrow, sr: v.sr, bubOn: v.bubOn, bubLines: v.bubLines, bubMore: v.bubMore, ask: v.ask, many: v.many, askHint: v.askHint, stars: v.stars, dotOn: v.dotOn, dotCls: v.dotCls, dotNum: v.dotNum, guide: v.guide, guideText: v.guideText, phone: v.phone, nudge: v.nudge, spark: v.spark, why: v.why, whyAt: v.whyAt, whyOn: v.whyOn, whyStyle: v.whyStyle, whySize: v.whySize, icon: v.icon, more: v.more }, often ? undefined : then);
      if (often) this.setData({ swing: v.swing, lens: v.lens, bubStyle: v.bubStyle, tip: v.tip, arrowStyle: v.arrowStyle, dotStyle: v.dotStyle, drift: v.drift, wake: v.wake, fly: v.fly, starFly: v.starFly, flatA: v.flatA, flatB: v.flatB, flatC: v.flatC }, then);
    },
    _flat(v, id) { if (!v) return { id, on: false }; const [cls, num, s] = v.split('|'); const f = this._stone[cls] || this._stone.cut; return { id, on: true, cls, num, s, src: f[0], ink: 'color:' + f[1] }; },
    /* 按了返回：骰子缩回正文，别的淡掉。只收一次；再按、再点、晚到的回执都不算。还没开起来就直接收掉 */
    _back(to, corner) {
      if (this._backed && to && this._s && this._s.aim(to)) this.setData({ none: false }); if (this._backed) this._stroll(corner); if (this._backed || this._parked) return; this._backed = true; if (this._out) return;
      const s = this._s; if (!s) { this._free(); if (this.data.live) this.setData({ live: false, cvs: [] }); return; }
      this._out = true;
      /* 缩到位时换成正文里那张图：没掷是空的，点数定了就是点数 */
      const p = this.properties, k = this._kind(p.run), d = k !== 'first' && p.run[SLOT[k]], die = d && d.final ? d : null, f = story.face(p.look, p.pal, die, k === 'end');
      this.setData({ back: true, none: !to, dotSrc: f.bg.slice(5, -2), dotInk: die ? 'color:' + f.num : '' }); s.back(to || null, { num: die ? String(story.value(die)) : '', end: k === 'end' }); this._end = this._later(() => this._free(), (this.properties.reduced ? FADE : BACK) + 60); this._stroll(corner);
    },
    /* 台上这只走到右下角那只那儿、变小。走到了发一声 home，那边就露出来；这边多留一会儿再收，中间不会空一格 */
    _stroll(q) {
      if (!q || this.data.walk || !this._s || !this._s.walk(q)) return; clearTimeout(this._end); this.setData({ walk: true }); this._end = this._later(() => this._free(), HAND + 80);
    },
    /* 收场：路上那颗先飞回去，整屏淡掉，然后什么都不留 */
    _leave() {
      const s = this._s;
      if (!s) { if (this._opening || this._resumeOpen || this.data.live) this._free(); return; }
      if (this._parked) { this._free(); return; } if (this._out) return; this._out = true; s.leave(() => {}); this._fade((this.properties.data || {}).tale || '');
    },
    /* 后面接什么（总控的 tale）：wait 还没备好，宠物和骰子留着慢慢暗，不先黑；ink、last 这一套还没淡完那一屏就要写字，大骰子先走，走了把画布让给它；别的照常 */
    _fade(tale) {
      const swift = tale === 'ink' || tale === 'last'; this._tale = tale; clearTimeout(this._end); this.setData({ out: true, slow: tale === 'wait', swift }); if (tale === 'wait') return;
      if (swift) { if (this._s) this._s.ebb(200); this._later(() => this._strip(), 200); } this._end = this._later(() => this._free(), 460);
    },
    _strip() {
      const s = this._s, c = this._cv;
      if (!s || this._bare) return;
      this._bare = true;
      if (this._cancelPulse) this._cancelPulse();
      this._resumeMount = this._resumePulse = null;
      s.bare(); this._clock.free(); this._cv = null;
      if (this._lit) { this._lit.free(); this._lit = null; }
      this.setData({ cvs: [], flat: false });
      if (c && (c.width !== 1 || c.height !== 1)) freeCanvas(c);
      this.fireAct('die-canvas-freed');
    },
    _free() {
      this._resumeOpen = this._opening = false; this._said = null; this._token = (this._token || 0) + 1; (this._timers || []).splice(0).forEach(clearTimeout);
      this._out = this._bare = false; this._tale = ''; this._drop();
      this._pics = this._thing = this._stone = this._pick = this._v = this._box = null;
      if (this.data.live) this.setData({ live: false, borrow: false, body: null, lens: '', sky: '', out: false, back: false, cvs: [], art2: [], art: {}, big: null, dotSrc: '', why: [], flatA: {}, flatB: {}, flatC: {} });
      if (this.onFree) this.onFree();   // 同 die-canvas-freed，直接叫：拆掉的时候发事件不一定到
    },
    _later(f, ms) { const id = setTimeout(() => { const i = this._timers.indexOf(id); if (i >= 0) this._timers.splice(i, 1); f(); }, ms); this._timers.push(id); return id; },

    /* 摇手机。先 start 再挂监听都在 holdAccelerometer 里（安卓反了会读不到），全小程序共用一份，读数只给最后开的那个。
       拒绝、没有设备、一直没读数：换成往上划，这一次打开期间不再问。弹着说明的时候也没读数，所以先不放手，同意以后读数来了就换回来 */
    _listen() {
      if (this._ears || this._numb) return; const ears = this._ears = {}, mine = () => this._ears === ears, able = v => this._s && this._s.shake.able(v), numb = () => { if (!mine()) return; this._numb = true; this._deaf(); able(false); };
      const go = () => {
        if (!mine()) return; this._asked = true;
        const free = holdAccelerometer(wx, a => { if (!mine()) return; if (!ears.ok) { ears.ok = heard = true; able(true); } if (this._s) this._s.shake.feed(a, Date.now()); }, numb);
        if (!free) { numb(); return; } if (!mine()) { free(); return; } ears.free = free; this._later(() => { if (mine() && !ears.ok) able(false); }, G.mute);
      };
      if (!this._asked || heard) go(); else if (wx.getPrivacySetting) wx.getPrivacySetting({ success: r => (r.needAuthorization ? numb() : go()), fail: numb }); else numb();   // 问过、还没答就走开了：回来只在已经同意时接着听
    },
    _deaf() { const e = this._ears; this._ears = null; if (e && e.free) e.free(); },

    _at(e) { const t = (e.touches && e.touches[0]) || (e.changedTouches && e.changedTouches[0]) || {}; return { x: t.clientX - this._box.left, y: t.clientY - this._box.top }; },
    onDown(e) { if (this._s && !this._out) this._s.hand.down(this._at(e)); }, onMove(e) { if (this._s && !this._out) this._s.hand.move(this._at(e)); },
    onUp() { if (this._s && !this._out) this._s.hand.up(false); }, onCancel() { if (this._s && !this._out) this._s.hand.up(true); },
    onBub() { if (this._s) this._s.ui.next(); }, onCast() { if (this._s) this._s.flow.cast(); }, onAgain() { if (this._s) this._s.flow.again(); }, onAccept() { if (this._s) this._s.flow.accept(); }, onNudge() { if (this._s) this._s.flow.nudge(); },
    /* 按住「再掷」：它自己那一跳先停，不然按下去缩的那一下显不出来 */
    onStar(e) { this.setData({ starOn: e.type === 'touchstart' }); },
    /* 物件图没加载出来：换成爪印 */
    onLostPic(e) { const i = e.currentTarget.dataset.i, b = this.data.why[i]; if (this._s && b && b.src !== this.data.art.paw) this._s.ui.lost(i, this.data.art.paw); },

    /* 给盖在上面的组件用 */
    geo() { return this._s && !this._bare ? this._s.geo() : null; },
    cue(who, what, args) {
      const q = this._said; if (q) { const i = what === 'by' ? -1 : q.findIndex(k => k[0] === who && k[1] === what); if (i >= 0) q.splice(i, 1); q.push([who, what, args]); }
      return this._s ? this._s.cue(who, what, args) : undefined;
    },
    /* 整屏被进场盖着：地、宠物、骰子照样往前走，只是不画。进场让开以前叫 veil(false)，补上那一格 */
    veil(on) { on = !!on; if (!!this._veil === on) return; this._veil = on; this._cover(); },
    _cover() { const g = this.selectComponent('#pet'); if (this._s && this._s.veil) this._s.veil(this._veil); if (g && g.veil) g.veil(this._veil); },
    /* 没拿到回执：断网、DR_CONFLICT、别的错误码。也可以把 {errorCode} 放进 result */
    fail(code) { if (this._s) this._s.flow.fail(code || 'NET'); }
  }
});
