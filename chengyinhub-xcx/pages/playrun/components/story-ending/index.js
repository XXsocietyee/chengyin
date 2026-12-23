// 结局：先把玩家写过的最后一句单独还给他，再给结局最后几行、结尾那颗骰子、收下纪念。只接线，算法都在 model / flow / draw。
const model = require('./model.js');
const flow = require('./flow.js');
const draw = require('./draw.js');
const { skin } = require('./deps.js');
const { lookOf } = require('../../core/look.js');

const FRAME = 33;       // 写字三十帧够用，省安卓的画布
const NUDGE_MS = 420;
const px = (n) => Math.round(n * 100) / 100 + 'px';

function screenOf() {
  let w = {}, cap = null;
  try { w = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync(); } catch (e) { w = {}; }
  try { cap = wx.getMenuButtonBoundingClientRect(); } catch (e) { cap = null; }
  const H = w.windowHeight || 844, safe = w.safeArea;
  return { W: w.windowWidth || 390, H, dpr: w.pixelRatio || 2, top: (cap && cap.bottom) || (w.statusBarHeight || 0) + 36, bottom: safe && safe.bottom ? Math.max(0, (w.screenHeight || H) - safe.bottom) : 0 };
}

Component({
  properties: {
    show: { type: Boolean, value: false },
    look: { type: String, value: 'stardust' },
    pal: { type: String, value: 'default' },
    run: { type: null, value: null },
    reduced: { type: Boolean, value: false },
    page: { type: null, value: null },   // 故事页手里的东西，见 model.fromRun；页面跨分包引不到 model，所以由组件来换算
    data: { type: null, value: null },   // 直接给就不看 run 和 page
    pet: { type: String, value: 'peng' },
    petName: { type: String, value: '' },
    part: { type: String, value: 'all' },   // all 两屏连着 | solo 只有那句话 | last 只有最后一屏，放在故事流里
  },
  data: { on: false, skin: 'stardust', flow: false, cut: false, root: '', solo: null, last: null, lost: false, plain: false, at: '', nudge: '' },
  observers: {
    'show, data, run, page, look, pal, reduced, pet, petName, part'() { if (this._live) this._sync(); },
  },
  lifetimes: {
    attached() { this._live = true; this._sync(); },
    detached() { this._live = false; this._drop(); },
  },
  pageLifetimes: {
    resize() { if (this._live && this._m) { this._lay(); this._paintAll(); } },
    hide() { clearTimeout(this._timer); this._stopInk(); },
    show() { if (this._live && this._flow) { this._run([]); this._startInk(); } },
  },
  methods: {
    _sync() {
      const p = this.properties, m = model.normalize(p.data || model.fromRun(p.run, p.page), { pet: p.pet, petName: p.petName });
      const key = model.keyOf(m), face = [p.look, p.pal, p.part].join();
      // 页面按路径更新时会把同一份数据再传一遍：没换内容就不重演
      if (key !== this._key) { this._drop(); this._key = key; this._m = m; this._told = ''; this._face = ''; }
      if (!m) { if (this.data.on) this.setData({ on: false }); return; }
      if (p.part !== this._part) { if (this._flow) this._drop(); this._part = p.part; }   // 作者整段换掉：同一个组件从那句话接着出最后几行，要重新开演
      if (face !== this._face) { this._face = face; this._lay(); if (this._flow) this._paintAll(); }
      if (!p.show && this._flow) this._drop();
      const on = p.part === 'last' || (p.show && !this._gone());
      if (on !== this.data.on) this.setData({ on });
      if (p.show && !this._flow && !this._io) this._wait();
    },
    /** 排版：两屏各自算好，写成行内样式。 */
    _lay() {
      const p = this.properties, m = this._m, s = this._screen = screenOf(), look = lookOf(p.look);
      const c = this._tone = skin.tone(look, p.pal), out = { skin: look, flow: p.part === 'last', lost: m.version === 'regret', solo: null, last: null };
      out.root = 'height:' + px(s.H) + ';--se-ink:' + c.ink;
      const hasSolo = !!m.said && p.part !== 'last', hasLast = p.part !== 'solo';
      if (hasSolo) {
        const box = model.soloBox(s), b = this._ink = draw.inkBox(m.said, box, m.version === 'regret', draw.ruler(m.font, look));
        out.solo = { text: b.l.lines.map((l) => l.text).join('\n'), label: '你写的：' + m.said.text, box: 'height:' + px(s.H) + ';padding:' + px(box.top) + ' 0 ' + px(box.bottom + box.top * 1.2), canvas: 'width:' + px(b.w) + ';height:' + px(b.h), plain: 'font-size:' + px(b.l.fs) + ';line-height:1.42' };
      } else this._ink = null;
      const l = hasLast ? model.last(Object.assign({}, s, { lines: m.lines, version: m.version, die: m.die, take: m.take })) : null;
      this._tl = flow.timeline({ solo: hasSolo, chars: hasSolo ? Array.from(m.said.text).length : 0, lines: l ? l.paras.length : 0, reduced: p.reduced });
      this._die = l && l.paras.length && m.die ? l.paras[l.paras.length - 1].die : 0;
      if (l) {
        out.last = {
          box: 'height:' + px(s.H) + ';padding:' + px(l.top) + ' ' + px(l.side) + ' ' + px(l.base),
          paras: l.paras.map((q, i) => ({ i, head: q.head, end: q.end, die: q.die, label: q.text + (q.die ? '，' + draw.dieLabel(m.die) : ''), style: 'margin-top:' + px(q.mt) + ';font-size:' + px(q.fs) + ';line-height:' + px(q.lh) + ';transition-delay:' + this._tl.line[i] + 'ms', endStyle: 'height:' + px(q.endH), dieStyle: 'width:' + px(q.die) + ';height:' + px(q.die) })),
          take: 'height:' + px(l.take.h) + ';margin-top:20px;font-size:' + px(l.take.fs) + ';line-height:' + px(l.take.lh) + ';transition-delay:' + this._tl.take + 'ms',
          takeText: l.take.text, takeShow: l.take.show,
        };
        const text = l.head.join('');
        if (text && text !== this._told) { this._told = text; this.triggerEvent('overflow', { text, lines: l.head }); }
      }
      this.setData({ skin: out.skin, flow: out.flow, lost: out.lost, root: out.root, solo: out.solo, last: out.last });
    },
    /** 放在故事流里的那一屏：滑到它露出来才开始。 */
    _wait() {
      if (this.properties.part !== 'last' || typeof this.createIntersectionObserver !== 'function') { this._begin(); return; }
      this._io = this.createIntersectionObserver({ thresholds: [0.35, 0.98] }).relativeToViewport();
      this._io.observe('.se', (r) => { this._full = r.intersectionRatio >= 0.97; if (r.intersectionRatio >= 0.35 && !this._flow) this._begin(); });
    },
    _begin() {
      const m = this._m, p = this.properties;
      this._flow = flow.create({ tl: this._tl, solo: !!this._ink, last: p.part !== 'solo', still: m.still });
      this.setData({ cut: !!p.reduced || m.still });
      this._run(this._flow.start(Date.now()));
      this._paintAll();
    },
    _gone() { const s = this._flow && this._flow.s; return !!s && s.at === 'gone' && s.ready; },
    /** 状态机往前走一步：把样子写出去，把事件发出去，定好下一次看表的时间。 */
    _run(ev) {
      const f = this._flow;
      if (!f) return;
      const s = f.s, hint = s.hint;
      const all = ev.concat(f.tick(Date.now())), d = this.data;
      if (s.hint !== hint && !this.properties.reduced) { this.setData({ nudge: s.at }); clearTimeout(this._nt); this._nt = setTimeout(() => this.setData({ nudge: '' }), NUDGE_MS); }
      if (s.at !== d.at || (s.cut && !d.cut)) this.setData({ at: s.at, cut: s.cut || d.cut });
      if (this._gone() && d.on) this.setData({ on: false });   // 那句话已经让开，别挡着下面的故事
      if (s.at !== 'solo') this._stopInk();
      if (s.wrote) this._drawInk(1);
      clearTimeout(this._timer);
      const due = f.due();
      if (due !== null) this._timer = setTimeout(() => this._run([]), Math.max(0, due - Date.now()));
      all.forEach((e) => this._tell(e));
    },
    _tell(e) {
      if (e === 'done') this.triggerEvent('done');
      else if (e === 'drift') this.triggerEvent('act', { type: 'drift' });
      else if (e === 'memento') { this.triggerEvent('feel', { name: 'press' }); this.triggerEvent('act', { type: 'memento' }); }
    },

    onTouchStart(e) { const t = e.touches && e.touches[0]; this._from = t ? { x: t.clientX, y: t.clientY } : null; if (this._flow) { this._armed = this._flow.s.ready; clearTimeout(this._nt); if (this.data.nudge) this.setData({ nudge: '' }); this._run(this._flow.touch(Date.now())); } },
    onTouchEnd(e) {
      const a = this._from, t = e.changedTouches && e.changedTouches[0], f = this._flow;
      this._from = null;
      if (!a || !t || !f) return;
      const dx = t.clientX - a.x, dy = t.clientY - a.y, now = Date.now();
      if (Math.abs(dx) < 10 && Math.abs(dy) < 10) { if (!f.s.ready || f.s.at === 'solo') this._run(f.tap(now)); return; }
      if (Math.abs(dy) < 40 || Math.abs(dy) < Math.abs(dx)) return;
      if (this.properties.part === 'last' && f.s.ready && !this._full) return;   // 还在故事流里滑，不算收下
      this._run(f.swipe(dy < 0, now));
    },
    onTouchCancel() { this._from = null; },
    /** 演到一半点一下只是快进；那一下就算落在这行字上，也不算收下。 */
    onTake() { if (this._armed !== false && this._flow && this._flow.s.at === 'last') this._run(this._flow.take(Date.now())); },

    _canvas(id, w, h, done) {
      const n = this._flow;
      this.createSelectorQuery().select(id).fields({ node: true }).exec((r) => {
        const cv = r && r[0] && r[0].node;
        if (!this._live || this._flow !== n) return;
        if (!cv) { done(null); return; }
        const scale = draw.scaleFor(w, h, this._screen.dpr);
        cv.width = Math.ceil(w * scale); cv.height = Math.ceil(h * scale);
        done(cv, cv.getContext('2d'), scale);
      });
    },
    _paintAll() {
      const b = this._ink, p = this.properties, m = this._m;
      this._stopInk(); this._cv = null;
      if (b) this._canvas('#se-ink', b.w, b.h, (cv, ctx, scale) => { if (!ctx) { this.setData({ plain: true }); return; } this._cv = { cv, ctx, scale }; this._startInk(); });
      if (this._die) this._canvas('#se-die', this._die, this._die, (cv, ctx, scale) => { if (ctx) draw.paintDie(ctx, this._die, scale, m.die, skin.dieBase(this.data.skin, p.pal)); });
    },
    _drawInk(at) {
      const c = this._cv, m = this._m;
      if (!c || !this._ink || c.at === at) return;
      c.at = at;
      try { draw.paintInk(c.ctx, this._ink, { look: this.data.skin, pal: this.properties.pal, colors: this._tone, p: at, cut: m.version === 'regret', font: m.font, scale: c.scale }); } catch (e) { this._cv = null; this.setData({ plain: true }); }
    },
    _startInk() {
      const f = this._flow;
      this._stopInk();
      if (!f || !this._cv) return;
      const step = () => {
        const at = f.ink(Date.now());
        this._drawInk(at);
        this._ink_t = at < 1 && f.s.at === 'solo' && this._cv ? setTimeout(step, FRAME) : 0;
      };
      step();
    },
    _stopInk() { clearTimeout(this._ink_t); this._ink_t = 0; },
    _drop() {
      clearTimeout(this._timer); clearTimeout(this._nt); this._stopInk();
      if (this._io) this._io.disconnect();
      this._io = null; this._flow = null; this._cv = null; this._from = null; this._full = false;
      if (this._live) this.setData({ at: '', cut: false, nudge: '', plain: false });
    },
  },
});
