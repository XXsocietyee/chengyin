const base = require('../../core/base-behavior.js');
const { lookOf } = require('../../core/look.js');
const model = require('./model.js');
const { win } = require('./carry.js');

const now = () => Date.now();
const KEEP = 3000;
const session = p => String((p.run || {}).sessionId || '').trim();
// 手机（Skyline）上带着字样问，第 2 次进页起要等满一秒才回（12-24 红米）：只问位置，字样照 index.wxss 的 .sd__p、.sd__title 算
const AT = { rect: true, size: true };
const isSky = c => c.renderer === 'skyline';
const rpx = n => n * (win('Width') || 375) / 750;
let left;   // 刚拆掉的那一块：重铺会把它换成新的，滑没滑过要接着算

const LURE = 15000;
Component({
  behaviors: [base],
  properties: {
    run: { type: null, value: null },
    font: { type: String, value: '' },
    data: { type: null, value: null },
    foot: { type: Number, value: 0 },   // 下一站那张卡下面留多少
  },
  data: { m: null, lk: 'stardust', echo: null, on: true, cut: false, flow: false, tap: false, p: 0, take: null },
  observers: {
    'show, look, pal, data, reduced, run.sessionId'() { this._sync(); },
  },
  pageLifetimes: {
    resize() { this._sync(); },
    hide() { this._stop(); },
    show() { if (this._up && this.data.m) this._watch(this.data.m, this.properties.reduced); },
  },
  lifetimes: {
    created() { this._up = false; this._gate = model.gate(); this._end = model.arrival(); },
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
      if (!m) { this._stop(); this.setData({ m: null }); return; }
      clearTimeout(this._tGate);
      const wait = this._gate.state(m.state, now());
      if (wait > 0) this._tGate = setTimeout(() => this._gate.state('idle', now() + 1), wait);
      // 只接同一局的重铺。没有局号时仅在当前组件内判断，不把滑动交给下一个实例。
      const id = session(p), w = m.way, old = this._way;
      const way = w ? [id, w.kind, w.k, w.title].join('|') : '';
      if (this._slow && w && !w.slow) this._end.again();
      this._slow = !!w && w.slow;
      if (way !== old) {
        if (old && way && old.startsWith(id + '|')) this._end.reset();
        else {
          if (old) this._stop();
          this._end = this._arrival(id && way);
        }
        this._way = way;
      }
      const d = this.data, still = p.reduced, done = m.state === 'done';
      if (d.m && d.m.state !== 'done' && done) this.fireFeel('cheer');   // 眼前做完的才震，网页 run.js:65；重进不震
      const {said,answer,misses,clean}=m;
      const echo = done && (said.length || answer) ? { station: m.title, kind: said.length ? 'said' : 'text', said, answer, misses, clean } : null;
      this.setData({
        m,lk,echo,cut:d.cut||m.out,ps:(p.data||{})._print||m.lines.map((t,k)=>({k,t})),
        take: w && w.kind === 'fin' ? this._takeAt(w.title) : null,
        on: still || (d.m ? d.on : !m.fresh),
        p: still ? 1 : d.p,
      }, () => {
        if (!this._up || this._way !== way) return;
        if (!this.data.on) { clearTimeout(this._tIn); this._tIn = setTimeout(() => this._up && this.setData({ on: true }), 60); }
        this._watch(m, p.reduced);
        if (done && !echo) this.told();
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
      this.createSelectorQuery().select('.sd__end').fields(AT, r => {
        if (!this._up || end !== this._end) return;
        if (!r || r.top >= win('Height')) { end.out(); this._settle(); }
      }).exec();
    },
    _takeAt(title) {
      return model.takeAt(title, win('Width'), win('Height') || 844);
    },
    /* 看得见才动：入口那道线、章末的名字、最底下那条底线 */
    _watch(m, reduced) {
      const line = !!m.title && m.state !== 'done';
      const want = [line && this.data.lk, !!m.way, !!reduced].join('|');
      if (want === this._eyes) return this._settle();
      this._stop();
      this._eyes = want;
      const eyes = this._io;
      const eye = (sel, thresholds, fn) => {
        const io = this.createIntersectionObserver({ thresholds });
        io.relativeToViewport().observe(sel, r => { if (this._io === eyes) fn(r.intersectionRatio); });
        eyes.push(io);
      };
      if (line && !reduced) {
        eye('.sd__go', [0, 0.5], ratio => {
          this._rest();
          if (ratio > 0) this._go();
        });
      }
      if (m.way) {
        eye('.sd__way', model.STEPS, ratio => { const v = Math.round(model.rise(ratio) * 100) / 100; this._farAt(v > 0.12); this._end.peek(v, now()); this._settle(); if (!reduced && v !== this.data.p) this.setData({ p: v }); });
        eye('.sd__end', [0, 0.5, 1], ratio => { this._end.see(ratio > 0, now()); this._settle(); });
        this._below();
      }
    },
    /* 线一直往前走，箭头每 2.6 秒往右点一下，各走各的（网页 echo.css:19-20 的 ecs、ecd）。
       线一口气走 50 秒（十遍的路），走完悄悄回到开头，正好对上同一颗点，看不出接缝 */
    _go() {
      const { TAP: { at, back, every }, FLOW } = model;
      const line = on => {
        this.setData({ flow: on });
        this._tFlow = setTimeout(() => line(!on), on ? FLOW : 34);
      };
      const tap = () => {
        this._tTap = setTimeout(() => {
          this.setData({ tap: true });
          this._tTap = setTimeout(() => {
            this.setData({ tap: false });
            this._tTap = setTimeout(tap, every - back);
          }, back - at);
        }, at);
      };
      if (this.data.lk === 'stardust') line(true);
      tap();
      this._tEnd = setTimeout(() => this._rest(), LURE);   // 招呼过几遍就停住：它一直动，整页每一帧都要重铺；划走再划回来又招呼
    },
    _rest() { clearTimeout(this._tEnd); clearTimeout(this._tFlow); clearTimeout(this._tTap); if (this.data.flow || this.data.tap) this.setData({ flow: false, tap: false }); },
    /* 停稳了就走。弹层开着（way.hold）先不走，关了再数 */
    _settle() {
      clearTimeout(this._tEnd);
      const way = (this.data.m || {}).way;
      if (!way || way.hold || !this._end.waiting) return;
      this._tEnd = setTimeout(() => {
        const w = (this.data.m || {}).way;
        if (!this._up || !w) return;
        if (this._end.due(now(), w.hold, w.slow)) this._leave(); else this._settle();
      }, this._end.left(now(), way.slow) + 10);
    },
    /* 页面愿意的话，滚动时叫一下：手还在动就重新数。不叫也能用 */
    moved() { this._end.move(now()); this._settle(); },
    /* 名字升过一成二，屏上那条「边走边听」让开（网页 echo.js:80、echo.css:32） */
    _farAt(on) { if (on !== !!this._far) { this._far = on; this.fireAct('far', { on }); } },
    _stop() {
      this._farAt(false); this._rest(); clearTimeout(this._tEnd);
      (this._io || []).forEach(io => io.disconnect());
      this._io = []; this._eyes = '';
    },
    open() {
      const m = this.data.m;
      if (!m || m.state !== 'idle' || !this._gate.tap(now())) return;
      this.fireFeel('press');
      this.fireAct('open-question', { where: 'side' });
    },
    go() { if ((this.data.m || {}).way && this._end.tap(now())) this._leave(); },
    /* 名字此刻在哪儿一起报上去，下一页的标题从这里走起（carry.js） */
    _leave() {
      const kind = this.data.m.way.kind, way = this._way, sky = isSky(this);
      this.fireFeel('press');
      this.createSelectorQuery().select('.sd__name').fields(sky ? AT : { ...AT, computedStyle: ['fontSize'] }, r => {
        if (this._up === false || this._way !== way) return;
        const from = r && Number.isFinite(r.left) ? { x: r.left, y: r.top, w: r.width, h: r.height, fs: sky ? (this.data.take ? this.data.take.fs : rpx(46)) : parseFloat(r.fontSize) || 0 } : null;
        this.fireAct('next', { kind, from });
      }).exec();
    },
    /** 前面那几行在屏幕上哪里、多大的字，进题的过场从这些字里长出来（q-shell 的 data.from） */
    lines() {
      const { ps, lk } = this.data, paper = lk === 'paper', sky = isSky(this), z0 = sky && rpx(paper ? 35 : 31);
      return new Promise(ok => this.createSelectorQuery().selectAll('.sd__line').fields(sky ? AT : { ...AT, computedStyle: ['fontSize', 'lineHeight', 'letterSpacing', 'fontWeight', 'color'] }, list => {
        ok(!ps || !list || list.length !== ps.length ? [] : list.map((q, i) => {
          const box = { text: ps[i].t, x: q.left, y: q.top, w: q.width, h: q.height };
          if (sky) return { ...box, z: z0, lh: z0 * (paper ? 1.95 : 1.9), ls: lk === 'stardust' ? 0 : z0 * 0.02, weight: 400, col: '', a: paper ? 1 : 0.86 };
          const z = parseFloat(q.fontSize) || 17;
          return { ...box, z, lh: parseFloat(q.lineHeight) || z * 1.8, ls: parseFloat(q.letterSpacing) || 0, weight: q.fontWeight || 400, col: q.color || '', a: 1 };
        }));
      }).exec());
    },
    /** 写的那句在屏幕上哪里；还没有就是 null */
    where() { const c = this.selectComponent('.sd__echo'); return c ? c.where() : Promise.resolve(null); },
    /** 地图卡说的，原样往上递 */
    pass(e) { if (e.type === 'feel') this.fireFeel(e.detail.name); else this.fireAct(e.detail.type, e.detail.payload); },
    told() { if (this._told) return; this._told = true; this.fireDone(); },
  },
});
