'use strict';
// 连线。只做接线：手和规则在 engine/model.js，画在 engine/draw.js。接口见 ../q-shell/API.md
const base = require('../../core/base-behavior.js');
const { pick, dead } = require('../q-kit/pick.js');
const { canvasClock } = require('../../core/clock.js');
const { Clock } = require('../q-kit/clock.js');
const { stage } = require('../q-kit/stage.js');
const { edge } = require('../q-kit/touch.js');
const { hold } = require('../../core/fonts.js');
const { open, ROOM } = require('./engine/run.js');

Component(require('../q-kit/frame.js')({
  behaviors: [base],
  properties: {
    dice: { type: Boolean, value: true },
  },
  data: { gl: true, cv: '', keys: [], live: '', reader: false },
  observers: {
    'show, look, pal, dice, reduced, area, data.**': function () { this.open(); },
    'receipt, data': function (r) { this.hear(r); },
    phase(p) { if (this.r && p === 'judging') this.r.m.rejoin(); },   // 外壳的「再交一次」
  },
  lifetimes: {
    attached() {
      this.on = true;
      // 读屏：先点右边一条，再点左边一行。平时直接在画布上拖或点
      if (wx.checkIsOpenAccessibility) wx.checkIsOpenAccessibility({ success: (r) => { if (this.on && r.open) this.setData({ reader: true }); } });
      this.open();
    },
    detached() { this.on = false; this.close(); },
  },
  pageLifetimes: {
    hide() { if (this.r) this.r.m.cancel(); },
    show() { if (this.r) this.r.kick(); },
  },
  methods: edge({
    open() {
      const { show, area: a, look, pal, dice, reduced, data: q } = this.data;
      if (!this.on) return;
      if (!show || !q || !a || !a.w) { this.close(); this.kept = null; return; }
      const ask = JSON.stringify([q.q, q.step, q.left, q.right]);
      const key = [ask, look, pal, dice, reduced, a.w, a.top, a.bottom, this.data.gl, hold(ask, look, () => this.open())].join('|');
      if (key === this.key) return;
      this.kept = ask === this.ask && this.r ? this.r.m.kept() : this.ask === ask ? this.kept : this.ask == null ? this.data.keep : null;   // 转屏、换配色：条在哪还在哪
      this.ask = ask;
      this.close();
      this.key = key;
      const top = Math.max(0, a.top - ROOM);
      this.setData({ cv: `top:${top}px;height:${a.h - top}px`, keys: [], live: '' }, () => {
        if (this.key !== key) return;
        pick(this, this.data.gl ? '.qm__cv--gl' : '.qm__cv--2d', this.data.gl).then((r) => { if (this.on && this.key === key && r) this.start(r.canvas, top); }).catch(() => dead(this));
      });
    },
    start(canvas, top) {
      const { area: a, look, pal, dice, reduced, data: q, gl } = this.data;
      const st = stage(canvas, { w: a.w, h: a.h - top, dpr: Math.min(2, a.dpr || 2), type: gl ? 'webgl' : '2d' });
      const flat = () => { this.close(true); this.setData({ gl: false }, () => this.open()); };
      this.top = top;
      this.st = st;
      this.tick = canvasClock(canvas);
      this.clk = Clock({ clock: this.tick, reduced });
      if (gl && !st.gl) { flat(); return; }
      try {
        this.r = open({
          st, clock: this.clk, look, pal, dice, reduced, step: q.modern ? 'draft' : q.step, W: a.w, H: a.bottom - top, mid: a.h * 0.55 - top, left: q.left.map((x) => x.label), right: q.right.map((x) => x.label),
          answer: (p) => { this.say('在等结果'); this.triggerEvent('answer', { answer: { pairs: p.map(([k, i]) => [q.left[k].id, q.right[i].id]) } }); },
          settle: (d) => this.settled(d),
          feel: (name) => { if (name === 'wrong' && this.r) this.triggerEvent('feel', { name, box: { low: this.top + this.r.low() } }); else this.fireFeel(name); },   // 「错」带上题画到多低：减弱动态的宠物这一刻就来，不等那句话
          busy: (on) => { if (this.on) this.triggerEvent('busy', { on }); },
          count: (n) => { this.say(`连上 ${n} 对`); this.triggerEvent('step', { n, total: q.left.length }); },
          moved: () => this.names(),
        });
      } catch (_) { if (gl) flat(); return; }   // 着色器没编过
      const r = this.data.receipt || {};
      this.seen = { seq: Number(r.seq) || 0, fail: Number(r.fail) || 0 };
      const kept = this.kept || {};
      const pairs = this.pairs();
      // 整份交的题重进时服务器不给连法，只知道过了：没有可摆的，直接交给外壳读回复
      if (r.all && pairs.length < q.left.length && !(kept.wait || []).length) { this.r.m.g.al = 0; this.triggerEvent('settle', { seq: this.seen.seq, image: '', at: null }); this.close(); return; }
      this.r.m.restore({ pairs: r.all && pairs.length < q.left.length ? kept.wait.map((x) => x.slice(0, 2)) : pairs, slots: kept.slots, wait: kept.wait });
      this.kept = null;
      this.names();
      if (this.want && !r.all) this.demo();
    },
    close(discard = !this.on || !this.data.show || !this.data.data) {
      this.key = ''; this.held = this.late = false; this.word = null;
      if (this.r) { this.r.m.cancel(); this.r.free(); }
      if (this.clk) { this.clk.stop(); this.tick.free(); }
      if (this.st) this.st.free(discard);
      this.r = null; this.clk = null; this.tick = null; this.st = null;
    },
    /** 服务器说已经连上的，换成 [第几行, 第几条] */
    pairs() {
      const { left, right, done } = this.data.data;
      return done.pairs.map((p) => [left.findIndex((x) => x.id === p[0]), right.findIndex((x) => x.id === p[1])]).filter((p) => p[0] >= 0 && p[1] >= 0);
    },
    submit() { if (this.r) this.r.m.submit(this.data.data.step); },
    nudge() { return !!(this.r && this.r.m.nudge && this.r.m.nudge()); },
    names() {
      if (!this.on || !this.r) return;
      if (this.held) { this.late = true; return; }                // 手还拖着：读屏的按钮和那句话等放下再换
      const { left, right } = this.data.data;
      const { m } = this.r;
      if (this.data.data.modern) this.triggerEvent('step', { ready: m.g.R.every(r => r.t && !r.off) });
      const b = this.r.boxes();
      const css = (x) => `left:${x.x}px;top:${this.top + x.y}px;width:${x.w}px;height:${x.h}px`;
      const has = (k) => { const s = m.g.S.find((q) => q.done && q.home === k); return s ? `，连着：${right[s.i].label}` : ''; };
      this.setData({
        keys: b.left.map((x, k) => ({ id: `l${k}`, left: true, i: k, name: `第 ${k + 1} 行：${left[k].label}${has(k)}`, box: css(x) }))
          .concat(b.right.map((x, i) => ({ id: `r${i}`, left: false, i, name: `${right[i].label}${x.done ? '，已经连上' : m.sel() && m.sel().i === i ? '，拿着' : ''}`, box: css(x) }))),
      });
    },
    hear(r) {
      if (!this.r || !r) return;
      const { m } = this.r;
      const was = this.seen;
      this.seen = { seq: Number(r.seq) || 0, fail: Number(r.fail) || 0 };
      if (this.seen.fail > was.fail) { this.say('没交上'); m.back(); return; }
      if (!r.all && this.seen.seq <= was.seq) return;
      const { left, step } = this.data.data;
      if (!step) { m.receive({ ok: !!r.all, rows: null }); return; }
      // 逐对判：对的看服务器记下了哪几对，错的看它说的那一行
      const done = this.pairs().map((p) => p[0]);
      const wait = m.g.R.filter((x) => x.t && x.sent && !x.tv && !x.off).sort((a, b) => a.t - b.t).map((x) => x.k);
      if (r.ok || r.all) {
        const hit = wait.filter((k) => done.includes(k));
        m.receive({ ok: true, rows: hit.length ? hit : wait.slice(0, 1) });
      } else {
        const bad = (r.wrong || []).map((id) => left.findIndex((x) => x.id === id)).filter((k) => wait.includes(k));
        m.receive({ ok: false, rows: bad.length ? bad : wait.slice(0, 1) });
      }
      if (this.data.data.modern) {
        if (wait.length && r.ok && !r.all) this.submit();
        return;
      }
      // 没交上时外壳把后面排队的也清了：还贴着在等的，重新报一次，已经在路上的它自己会认出来
      m.g.R.filter((x) => x.t && x.sent && !x.tv && !x.off && !x.hold).forEach((x) => this.triggerEvent('answer', { answer: { pairs: [[left[x.k].id, this.data.data.right[x.s.i].id]] } }));
    },
    /** 外壳要给那几行字让位：整块的顶边、一条多高，页面像素。只有开着掷骰的给 */
    seat() { return this.r && this.data.dice ? { y: this.top + this.r.top, one: this.r.H } : null; },
    settled(d) {
      const { seq } = this.seen;
      const { r, top } = this;
      const box = { low: top + d.low };
      if (!d.ok) { this.say('没咬住'); this.triggerEvent('settle', { seq, box }); return; }
      this.say('全部连上了');
      const at = { x: d.at.x, y: top + d.at.y, w: d.at.w, h: d.at.h };
      d.image.then((image) => { if (this.r === r) this.triggerEvent('settle', { seq, image, at, box }); });
    },
    // 外壳进场就叫、每 5 秒叫一次；网页是能动以后 2.2 秒第一次，再每 5 秒，所以每次都晚 2.2 秒动。碰过以后外壳隔 3.6 秒叫，补到 5 秒；开了掷骰的停 3 秒就叫，不再补
    // 画布还没到、字体到了又重开：记着，开好就演
    demo() {
      this.want = this.data.dice;
      if (!this.r) return;
      const { m } = this.r;
      const n = m.touched();
      if (!m.g.split) { m.demo(); return; }
      this.clk.after(n ? (this.data.dice ? 0 : 1.4) : 2.2, () => { if (this.r && this.r.m === m && m.touched() === n) m.demo(); });
    },
    // 判对可能在「没交上」以后才到：外壳直接叫这里，摆成全连上的样子，再说一声演完
    skip() {
      if (!this.r) return;
      const r = this.data.receipt || {};
      this.hear(r);
      const { m } = this.r;
      const n = this.data.data.left.length;
      const pairs = this.pairs();
      const mine = m.g.R.filter((x) => x.t && x.sent).map((x) => [x.k, x.s.i]);   // 整份交的，服务器不说连法，就是交上去的那份
      m.skip(r.all ? (pairs.length === n ? pairs : mine) : []);
    },
    // 没做完就关：条挪到哪、哪几条先放上了。已经交上去的服务器记着，不带
    save() { if (!this.r) return null; const k = this.r.m.kept(); return { slots: k.slots, wait: k.wait.filter((x) => !x[2]) }; },
    say(live) { if (this.on && this.held) this.word = live; else if (this.on) this.setData({ live }); },
    free() { this.held = false; if (this.late) { this.late = false; this.names(); } if (this.word != null) { this.setData({ live: this.word }); this.word = null; } },

    at(t) { return [t.clientX, t.clientY - this.top - this.r.y]; },
    onDown(e) { const t = e.changedTouches[0]; this.held = !!this.r; this.want = false; return !!this.r && !!this.r.m.down(t.identifier, this.at(t)); },
    onMove(e) { if (this.r) e.changedTouches.forEach((t) => this.r && this.r.m.move(t.identifier, this.at(t))); },
    onUp(e) { if (this.r) e.changedTouches.forEach((t) => this.r && this.r.m.up(t.identifier, false, this.data.data.modern ? this.at(t) : null)); this.free(); },
    onCancel() { if (this.r) this.r.m.cancel(); this.free(); },
    onKey(e) {
      // 普通触摸已在 onUp 处理，拖完补发的 tap 不能再次改变连线。
      if (!this.r || (this.data.data.modern && !this.data.reader)) return;
      const { left, i } = e.currentTarget.dataset;
      this.r.m[left ? 'tapLeft' : 'tap'](Number(i));
    },
  }, ['onDown', 'onMove', 'onUp', 'onCancel']),
}));
