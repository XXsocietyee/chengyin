'use strict';
// 剧情选择 · 接着写。只做接线：手和状态在 engine/model.js，画在 engine/draw.js。接口见 ../q-shell/API.md
const base = require('../../core/base-behavior.js');
const { pickCanvas } = require('../../core/canvas.js');
const { canvasClock } = require('../../core/clock.js');
const { Clock } = require('../q-kit/clock.js');
const { stage } = require('../q-kit/stage.js');
const { colors } = require('../q-kit/colors.js');
const hand = require('../q-kit/pen.js');
const { shot } = require('../q-kit/shot.js');
const { point, edge } = require('../q-kit/touch.js');
const { hold } = require('../../core/fonts.js');
const { lines: snap, SMALL } = require('../q-kit/break.js');
const { readFontScale } = require('../../../../utils/font-scale.js');
const { toList } = require('../q-shell/contract.js');
const { Model, pad, lines } = require('./engine/model.js');
const { createDraw, hintInk } = require('./engine/draw.js');

const BIG = 36, MID = 32;      // 标题和选项、正文的字号，rpx，和 index.wxss 用的两个变量一样大
const SLOW = 0.6, BEAT = 0.32;     // 交了以后这么久还没回，三个点才出；隔这么久亮下一个，秒
const UP = 26;     // 画布比字的上下各多出这么多，放光和晕
const norm = (d) => ({ modern: d.modern, q: d.q || '', body: d.body || '', stepId: String(d.stepId || ''), options: toList(d.options), hints: toList(d.hints) });

Component({
  behaviors: [base],
  properties: {
    phase: { type: String, value: 'play' },
    receipt: { type: null, value: null },
    area: { type: null, value: null },
    dice: { type: Boolean, value: true },   // 这一局开没开掷骰，末世的主色跟着变
    keep: { type: Object, value: null },    // 上次写到一半就返回，save() 给的那份
  },
  data: { on: false, plain: false, cv: '', win: '', ink: '', keys: [], live: '', step: null, armed: -1, sent: -1, hint: '', into: '', dots: null },
  observers: { 'show, look, pal, dice, reduced, area, data.**, receipt, phase': function sync() { this.sync(); } },
  lifetimes: {
    attached() { this.ready = true; this.path = []; this.sync(); },
    detached() { this.ready = false; this.close(); },
  },
  pageLifetimes: { hide() { this.onCancel(); }, show() { this.kick(); } },
  methods: edge({
    sync() {
      const { show, look, pal, dice, reduced, area: a, data: d, receipt } = this.properties;
      if (!this.ready) return;
      if (!show || !d || !a || !a.w) { this.close(); this.path = []; this.first = this.wrote = ''; return; }
      const q = norm(d);
      const r = receipt || {};
      const key = [look, pal, dice, reduced, a.w, a.h, a.top, a.bottom, hold(`${this.first || (this.first = q.stepId + q.q)}`, look, () => this.sync())].join('|');
      if (key !== this.key) { this.close(); this.key = key; this.open(q, a, r); return; }
      if (!this.m && !this.data.plain) { this.q = q; this.seen = r; return; }   // 画布还在拿
      const was = this.seen;
      this.seen = r;
      if (r.all && !was.all || q.stepId !== this.q.stepId || (r.fail || 0) > (was.fail || 0)) this.dots(false);
      if (r.all && !was.all) this.end(r);
      else if (q.stepId !== this.q.stepId) { this.q = q; this.told = q.hints.length; if (this.data.hint) this.setData({ hint: '' }); this.next(q); } else if ((r.fail || 0) > (was.fail || 0)) this.back();
      const h = q.hints[q.hints.length - 1] || '';
      if (q.hints.length > this.told) { this.told = q.hints.length; this.setData({ hint: this.fold(h, MID) }, () => { if (this.data.plain) this.jump('qst-hint'); }); if (this.m) this.m.hint(h); }
    },
    open(q, a, r) {
      const { look, pal, dice, reduced } = this.properties;
      const C = colors(look, pal, dice);
      const roomy = a.h > 700;
      const TOP = a.top + (roomy ? 10 : 4);      // 844 高的屏上正好是网页的 122～800
      const BOT = a.bottom - (roomy ? 6 : 0);
      const side = pad(a.w, dice);
      const y0 = Math.max(0, TOP - UP);
      const y1 = Math.min(a.h, BOT + UP);
      const key = this.key;
      this.q = q;
      this.seen = r;
      this.told = q.hints.length;
      this.setData({ on: true, plain: false, cv: `top:${y0}px;height:${y1 - y0}px`, ink: `font-family:${C.face};color:${C.ink};--qst-ink:${C.ink};--qst-acc:${C.acc};--qst-hint:${hintInk(look, pal, C, dice)};padding:${TOP - a.top}px ${side.r}px ${Math.max(60, a.h - BOT)}px ${side.l}px`, win: `top:${a.top}px;height:${a.h - a.top}px`, keys: [], live: '', hint: this.fold(q.hints[q.hints.length - 1], MID) }, () => {
        pickCanvas(this, '.qst__cv').then((c) => {
          if (this.key !== key || this.m) return;
          let st = null;
          let draw = null;
          if (c) {
            st = stage(c.canvas, { w: a.w, h: y1 - y0, dpr: Math.min(2, a.dpr || 2), type: 'webgl' });
            try { if (st.gl) draw = createDraw({ gl: st.gl, make2d: st.make2d, look, pal, dice, W: a.w, top: y0, H: y1, k: st.dpr }); } catch (_) { draw = null; }
          }
          if (!draw) { if (st) st.free(); this.toPlain(this.q); return; }
          const pen = st.make2d(1, 1).ctx;
          this.st = st;
          this.pen = draw;
          this.y0 = y0;
          this.tick = canvasClock(c.canvas);
          this.clk = Clock({ clock: this.tick, reduced });
          this.m = Model({
            W: a.w, H: a.h, top: TOP, bottom: BOT, look, dice, reduced, data: this.q, kept: this.properties.keep, now: this.clk.now, on: (n, x) => this.on(n, x),
            measure: (t, z, wt) => hand.width(pen, t, `${wt} ${z}px ${C.face}`),
          });
          if (this.wrote === this.first && this.m.z.st === 'in') this.m.z.ti -= 9;   // 字体到了重新排字：故事已经在屏上，不再淡进来一遍
          this.wrote = this.first;
          if (!this.m.z.fits) { this.toPlain(this.q); return; }
          this.kick();
          if (this.seen.all) this.end(this.seen);
        });
      });
    },
    close() {
      if (!this.key) return;
      this.key = '';
      this.free();
      if (this.ready) this.setData({ on: false, plain: false, step: null, keys: [], armed: -1, sent: -1 });
    },
    free() {
      this.dots(false);
      if (this.clk) { this.clk.stop(); this.tick.free(); }
      if (this.pen) this.pen.free();
      if (this.st) this.st.free(!this.ready);
      this.clk = null; this.tick = null; this.pen = null; this.st = null; this.m = null; this.finger = null;
      this.busy(false);
    },
    kick() {
      if (!this.m || !this.clk) return;
      if (!this.loop) this.loop = (dt, now) => {
        const { m, pen } = this;
        if (!m || !pen) return false;
        const go = m.step(dt, now);
        if (this.m === m && m.z.st !== 'over') pen.paint(m.z, now);
        return go && this.m === m;
      };
      this.clk.kick(this.loop);
    },
    on(name, x) {
      if (name === 'wake') this.kick();
      else if (name === 'answer') { this.busy(false); this.dots(true); this.triggerEvent('answer', { answer: x }); } else if (name === 'step') this.triggerEvent('step', { n: x.n, total: x.n });
      else if (name === 'feel') this.fireFeel(x);
      else if (name === 'say') this.setData({ live: x });
      else if (name === 'keys') this.setData({ keys: x });
      else if (name === 'plain') { this.path = this.m.z.path; this.toPlain(this.q); } else if (name === 'over') this.over(x);
    },
    // 成品图：画完的同一刻取，隔一帧画面就没了
    over(x) {
      const { m, st } = this;
      const seq = this.seen.seq;
      if (!x.at) { this.triggerEvent('settle', { seq, image: '', at: null, said: x.said }); return; }
      const y = Math.max(this.y0, x.at.y + 4);
      const at = { x: 0, y, w: this.properties.area.w, h: x.at.y + x.at.h - 4 - y };   // 整屏宽、上下各留 12，缩多少、飞回去多大才和网页一样
      if (x.mine) at.crop = { y: x.mine.y, h: x.mine.h + 24 };   // 只有一步：没写的那几句也淡淡地在图上，这是写的那句占的一条
      this.pen.paint(m.z, this.clk.now(), true);
      shot(st, { x: at.x, y: at.y - this.y0, w: at.w, h: at.h }).then((image) => { if (this.m === m) this.triggerEvent('settle', { seq, image, at, said: x.said }); });
    },
    next(q) {
      if (this.m) { this.m.next(q); this.kick(); return; }
      const last = this.path[this.path.length - 1];
      if (last) last.after = lines(q.body);
      this.toPlain(q);
    },
    end(r) {
      const text = typeof r.body === 'string' ? r.body : r.text;
      this.setData({ live: text || '选好了' });   // 读屏：别停在「在等结果」
      if (this.m) { this.m.end(text); this.kick(); return; }
      const last = this.path[this.path.length - 1];
      if (last) last.after = lines(text);
      this.triggerEvent('settle', { seq: r.seq, image: '', at: null, said: this.path });
    },
    back() {
      if (this.m) { this.m.back(); return; }
      this.path.pop();
      this.setData({ armed: this.data.sent, sent: -1, live: '没交上，点一下再交' });
    },

    // 拿不到 webgl，或者字多到一屏放不下：换成能滚的普通文字，点一下选中，再点一下定
    // 从「返回」那一行下面滑起；上一步写的那句放在最上头；来了提示就滑到提示，几句话跟在它下面
    toPlain(q) {
      const last = this.path[this.path.length - 1];
      this.free();
      this.setData({ plain: true, step: { prev: last ? this.fold(last.text, BIG) : '', q: this.fold(q.q, BIG), body: lines(q.body).map((x, k) => ({ k, t: this.fold(x, MID) })), options: q.options.map((x, k) => ({ k, t: this.fold(x.label, BIG) })) }, armed: -1, sent: -1, keys: [] }, () => this.jump('qst-top'));
    },
    jump(into) { if (this.ready) this.setData({ into: '' }, () => { if (this.ready) this.setData({ into }); }); },
    // 小屏上普通文字也按词断行。这里没有画布可量，汉字按一个字高算，拉丁字母算宽一点
    fold(t, rpx) {
      const { w } = this.properties.area || {};
      if (!t || !w || w >= SMALL) return t || '';
      const z = rpx * w / 750 * readFontScale();
      const p = pad(w, this.properties.dice);
      return snap(t, w - p.l - p.r - 2, (c) => (c < '\u2000' ? z * 0.62 : z), { line: 4, even: 8 }).L.join('\n');
    },
    onPick(e) {
      const i = Number(e.currentTarget.dataset.i);
      if (this.data.sent >= 0) return;
      if (!this.q.modern && this.data.armed !== i) { this.setData({ armed: i, live: '再点一下就定了' }); this.fireFeel('touch'); return; }
      this.path.push({ text: this.q.options[i].label, fs: 0, lines: [], dwell: '', after: [] });
      this.setData({ sent: i, live: '在等结果' });
      this.fireFeel('snap');
      this.dots(true);
      this.triggerEvent('answer', { answer: { index: i } });
    },

    /** 等结果：描满的那一条后面三个点轮着亮。掷骰的外壳不画，这里画；减弱动态时只停在那里 */
    dots(on) {
      const n = this.beat = (this.beat || 0) + 1, z = this.m && this.m.z;
      if (this.ready && this.data.dots) this.setData({ dots: null });
      if (!on || !this.properties.dice) return;
      const later = (s, f) => { const go = () => { if (this.ready && this.beat === n) f(); }; if (this.clk) this.clk.after(s, go); else setTimeout(go, s * 1000); };
      const turn = (k) => { this.setData({ 'dots.k': k }); if (!this.properties.reduced) later(BEAT, () => turn((k + 1) % 3)); };
      later(SLOW, () => {
        const c = z && z.cur, l = c && c.lines[c.lines.length - 1], w = this.properties.area.w, x = l ? l.x + l.w + 12 : 0, tight = x + 44 > w - 12;
        this.setData({ dots: { k: 0, at: l ? `left:${Math.round(tight ? l.x : x)}px;top:${Math.round(tight ? c.y + c.h : l.y + c.lh / 2 - 4)}px` : '' } });
        if (!this.properties.reduced) later(BEAT, () => turn(1));
      });
    },
    busy(on) { if (!!this.held !== on) { this.held = on; if (this.ready) this.triggerEvent('busy', { on }); } },
    at(t) { return point({ touches: [t] }, { left: 0, top: 0 }); },
    find(e) { return toList(e.changedTouches).find((t) => t.identifier === this.finger); },
    onDown(e) {
      const t = e.changedTouches[0];
      if (!this.m || (this.finger != null && e.touches && e.touches.length > 1)) return false;
      if (this.finger != null) this.onCancel();   // 上一下没收到松手
      const took = this.m.down(this.at(t));
      if (took) { this.finger = t.identifier; this.busy(true); }
      return took;
    },
    onMove(e) { const t = this.m && this.find(e); if (t) this.m.move(this.at(t)); },
    onUp(e) { if (this.m && this.find(e)) { this.finger = null; this.m.up(); this.busy(false); } },
    onCancel() { this.finger = null; if (this.m) this.m.up(true); this.busy(false); },
    onTap(e) { if (this.m) this.m.tap(Number(e.currentTarget.dataset.i)); },

    /** 玩家按了返回，外壳来要：停笔，回写到哪。画布还没拿到就把上次那份原样还回去 */
    save() { return this.m ? this.m.save() : this.data.plain ? null : this.properties.keep; },
    demo() { return !!this.m && this.m.demo(); },
    skip() { if (this.m) this.m.skip(); },
  }, ['onDown', 'onMove', 'onUp', 'onCancel']),
});
