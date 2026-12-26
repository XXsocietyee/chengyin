const base = require('../../core/base-behavior.js');
const { lookOf } = require('../../core/look.js');
const model = require('./model.js');

const now = () => Date.now();
const KEEP = 3000;
const session = (p) => String((p.run || {}).sessionId || '').trim();
// 手机（Skyline）上带着字样问，第 2 次进页起要等满一秒才回（12-24 红米）：只问位置，字样照 index.wxss 的 .sd__p、.sd__title 算
const AT = { rect: true, size: true }, rpx = (n) => (n * ((wx.getWindowInfo ? wx.getWindowInfo() : {}).windowWidth || 375)) / 750;
let left = null;   // 刚拆掉的那一块：重铺会把它换成新的，滑没滑过要接着算

Component({
  behaviors: [base],
  properties: {
    run: { type: null, value: null },
    font: { type: String, value: '' },
    data: { type: null, value: null },
    foot: { type: Number, value: 0 },   // 下一站那张卡下面留多少
  },
  data: { m: null, lk: 'stardust', echo: null, on: true, cut: false, flow: false, tap: false, p: 0, acc: '', take: null },
  observers: {
    'show, look, pal, data, reduced, run.sessionId': function () { this._sync(); },
  },
  pageLifetimes: {
    resize() { this._sync(); },
    hide() { this._stop(); },
    show() { if (this._up && this.data.m) this._watch(this.data.m, this.properties.reduced); },
  },
  lifetimes: {
    created() { this._gate = model.gate(); this._end = model.arrival(); },
    ready() { this._up = true; this._sync(); },
    detached() {
      this._up = false;
      if (this._way) left = session(this.properties) ? { way: this._way, end: this._end, at: now() } : null;
      this._stop(); clearTimeout(this._tGate); clearTimeout(this._tIn);
    },
  },
  methods: {
    _sync() {
      if (!this._up) return;
      const p = this.properties, m = p.show ? model.view(p.data) : null, lk = lookOf(p.look);
      if (!m) { this._stop(); this._eyes = ''; this.setData({ m: null }); return; }
      clearTimeout(this._tGate);
      const wait = this._gate.state(m.state, now());
      if (wait > 0) this._tGate = setTimeout(() => this._gate.state('idle', now() + 1), wait);
      // 只接同一局的重铺。没有局号时仅在当前组件内判断，不把滑动交给下一个实例。
      const id = session(p);
      const way = m.way ? [id, m.way.kind, m.way.k, m.way.title].join('|') : '';
      if (this._slow && m.way && !m.way.slow) this._end.again();
      this._slow = !!m.way && m.way.slow;
      if (way !== this._way) {
        if (this._way && way && this._way.startsWith(id + '|')) this._end.reset();
        else {
          if (this._way) this._stop();
          this._end = this._arrival(id && way);
        }
        this._way = way;
      }
      const first = !this.data.m, still = p.reduced;
      if (!first && this.data.m.state !== 'done' && m.state === 'done') this.fireFeel('cheer');   // 眼前做完的才震，网页 run.js:65；重进不震
      const echo = m.state === 'done' && (m.said.length || m.answer) ? { station: m.title, kind: m.said.length ? 'said' : 'text', said: m.said, answer: m.answer, misses: m.misses, clean: m.clean } : null;
      this.setData({
        m, lk, echo, cut: this.data.cut || m.out, ps: m.lines.map((t, k) => ({ k, t })),
        acc: m.way || m.fly ? model.eyebrow(lk, p.pal) : '',
        take: m.way && m.way.kind === 'fin' ? this._takeAt(m.way.title) : null,
        on: still || (first ? !m.fresh : this.data.on),
        p: still ? 1 : this.data.p,
      }, () => {
        if (!this._up || this._way !== way) return;
        if (!this.data.on) { clearTimeout(this._tIn); this._tIn = setTimeout(() => this._up && this.setData({ on: true }), 60); }
        this._watch(m, p.reduced);
        if (m.state === 'done' && !echo) this.told();
      });
    },
    _arrival(way) {
      const was = left; left = null;
      if (!way || !was || was.way !== way || now() - was.at > KEEP) return model.arrival();
      was.end.keep();
      return was.end;
    },
    /* 一开始底线就在屏幕下面，观察器不回话：自己量一次，不然滑到底也当成一打开就在底部 */
    _below() {
      const end = this._end;
      this.createSelectorQuery().select('.sd__end').fields({ rect: true, size: true }, (r) => {
        if (!this._up || end !== this._end) return;
        if (!r || r.top >= ((wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync()) || {}).windowHeight) { end.out(); this._settle(); }
      }).exec();
    },
    _takeAt(title) {
      const w = (wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync()) || {};
      return model.takeAt(title, w.windowWidth, w.windowHeight);
    },
    /* 看得见才动：入口那道线、章末的名字、最底下那条底线 */
    _watch(m, reduced) {
      const want = [m.title && m.state !== 'done' ? 'line' + this.data.lk : '', m.way ? 'way' : '', reduced ? 'still' : ''].join('|');
      if (want === this._eyes) { this._settle(); return; }
      this._stop();
      this._eyes = want;
      this._io = [];
      const eye = (sel, th, fn) => {
        const io = this.createIntersectionObserver({ thresholds: th });
        const eyes = this._io;
        io.relativeToViewport().observe(sel, (r) => { if (this._io === eyes) fn(r); });
        this._io.push(io);
      };
      if (m.title && m.state !== 'done' && !reduced) {
        eye('.sd__go', [0, 0.5], (r) => {
          this._rest();
          if (r.intersectionRatio > 0) this._go();
        });
      }
      if (m.way) {
        eye('.sd__way', model.STEPS, (r) => { const v = Math.round(model.rise(r.intersectionRatio) * 100) / 100; this._farAt(v > 0.12); if (!reduced && v !== this.data.p) this.setData({ p: v }); });
        eye('.sd__end', [0, 0.5, 1], (r) => { this._end.see(r.intersectionRatio > 0, now()); this._settle(); });
        this._below();
      }
    },
    /* 线一直往前走，箭头每 2.6 秒往右点一下，各走各的（网页 echo.css:19-20 的 ecs、ecd）。
       线一口气走 50 秒（十遍的路），走完悄悄回到开头，正好对上同一颗点，看不出接缝 */
    _go() {
      const { TAP, FLOW } = model, line = () => { this.setData({ flow: true }); this._tFlow = setTimeout(() => { this.setData({ flow: false }); this._tFlow = setTimeout(line, 34); }, FLOW); };
      const tap = () => { this._tTap = setTimeout(() => { this.setData({ tap: true }); this._tTap = setTimeout(() => { this.setData({ tap: false }); this._tTap = setTimeout(tap, TAP.every - TAP.back); }, TAP.back - TAP.at); }, TAP.at); };
      if (this.data.lk === 'stardust') line();
      tap();
    },
    _rest() { clearTimeout(this._tFlow); clearTimeout(this._tTap); if (this.data.flow || this.data.tap) this.setData({ flow: false, tap: false }); },
    /* 停稳了就走。弹层开着（way.hold）先不走，关了再数 */
    _settle() {
      clearTimeout(this._tEnd);
      const m = this.data.m;
      if (!m || !m.way || m.way.hold || !this._end.waiting) return;
      this._tEnd = setTimeout(() => {
        const w = this.data.m && this.data.m.way;
        if (!this._up || !w) return;
        if (this._end.due(now(), w.hold, w.slow)) this._leave(); else if (!w.hold && this._end.waiting) this._settle();
      }, this._end.left(now(), m.way.slow) + 10);
    },
    /* 页面愿意的话，滚动时叫一下：手还在动就重新数。不叫也能用 */
    moved() { this._end.move(now()); this._settle(); },
    /* 名字升过一成二，屏上那条「边走边听」让开（网页 echo.js:80、echo.css:32） */
    _farAt(on) { if (on !== !!this._far) { this._far = on; this.fireAct('far', { on }); } },
    _stop() {
      this._farAt(false); this._rest(); clearTimeout(this._tEnd);
      (this._io || []).forEach((io) => io.disconnect());
      this._io = []; this._eyes = '';
    },
    open() {
      const m = this.data.m;
      if (!m || m.state !== 'idle' || !this._gate.tap(now())) return;
      this.fireFeel('press');
      this.fireAct('open-question', { where: 'side' });
    },
    go() { if (this.data.m && this.data.m.way && this._end.tap(now())) this._leave(); },
    /* 名字此刻在哪儿一起报上去，下一页的标题从这里走起（carry.js） */
    _leave() {
      const kind = this.data.m.way.kind, way = this._way;
      this.fireFeel('press');
      this.createSelectorQuery().select('.sd__name').fields(this._sky() ? AT : { ...AT, computedStyle: ['fontSize'] }, (r) => {
        if (!this._up || this._way !== way) return;
        const from = r && Number.isFinite(r.left) ? { x: r.left, y: r.top, w: r.width, h: r.height, fs: this._sky() ? (this.data.take ? this.data.take.fs : rpx(46)) : parseFloat(r.fontSize) || 0 } : null;
        this.fireAct('next', { kind, from });
      }).exec();
    },
    _sky() { return this.renderer === 'skyline'; },
    /** 前面那几行在屏幕上哪里、多大的字，进题的过场从这些字里长出来（q-shell 的 data.from） */
    lines() {
      const ps = this.data.ps || [], lk = this.data.lk, paper = lk === 'paper', sky = this._sky(), z0 = rpx(paper ? 35 : 31);
      return new Promise((ok) => this.createSelectorQuery().selectAll('.sd__line').fields(sky ? AT : { ...AT, computedStyle: ['fontSize', 'lineHeight', 'letterSpacing', 'fontWeight', 'color'] }, (r) => {
        const list = r || [];
        ok(list.length !== ps.length ? [] : list.map((q, i) => { if (sky) return { text: ps[i].t, x: q.left, y: q.top, w: q.width, h: q.height, z: z0, lh: z0 * (paper ? 1.95 : 1.9), ls: lk === 'stardust' ? 0 : z0 * 0.02, weight: 400, col: '', a: paper ? 1 : 0.86 }; const z = parseFloat(q.fontSize) || 17; return { text: ps[i].t, x: q.left, y: q.top, w: q.width, h: q.height, z, lh: parseFloat(q.lineHeight) || z * 1.8, ls: parseFloat(q.letterSpacing) || 0, weight: q.fontWeight || 400, col: q.color || '', a: 1 }; }));
      }).exec());
    },
    /** 写的那句在屏幕上哪里；还没有就是 null */
    where() { const c = this.selectComponent('.sd__echo'); return c ? c.where() : Promise.resolve(null); },
    /** 地图卡说的，原样往上递 */
    pass(e) { if (e.type === 'feel') this.fireFeel(e.detail.name); else this.fireAct(e.detail.type, e.detail.payload); },
    told() { if (this._told) return; this._told = true; this.fireDone(); },
  },
});
