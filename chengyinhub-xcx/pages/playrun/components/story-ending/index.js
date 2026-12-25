// 结局：先把玩家写过的最后一句单独还给他，再给结局最后几行、结尾那颗骰子、收下护照。只接线，算法都在 model / flow / draw。
const model = require('./model.js');
const flow = require('./flow.js');
const draw = require('./draw.js');
const { plan } = require('./reveal.js');
const { skin, mix } = require('./deps.js');
const { lookOf } = require('../../core/look.js');
const { screenOf } = require('./screen.js');

const FRAME = 33;       // 写字三十帧够用，省安卓的画布
const NUDGE_MS = 420;
const THRU = 500;      // 上一屏点过来以后这么久里的，算同一阵连点
const SHOW_MS = 40;    // 先摆好还没出来的样子，下一拍再开始出，不然过渡会被并掉
const PEN = 'CyMaShan'; // 手写字：总控开局就用 core/fonts.js 装好了，页面没给名字就用它
const down = (c) => mix(c.ink, c.bg, 0.2);   // 按下：往底色靠一点，深浅主题都看得出
const px = (n) => Math.round(n * 100) / 100 + 'px', ms = (n) => Math.round(n) + 'ms';
/* 纸本的墨：湿的时候深一点（浅墨是亮一点），边上洇开 */
function wetInk(hex) {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)), pale = c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11 > 128;
  const w = pale ? [Math.min(255, c[0] + 14), Math.min(255, c[1] + 6), Math.max(0, c[2] - 30)] : c.map((v) => Math.floor(v * 0.55));
  return ';--se-wet:rgb(' + w + ');--se-bleed:rgba(' + c + ',.9);--se-seep:rgba(' + c + ',' + (pale ? 0.35 : 0.28) + ')';
}

Component({
  options: { virtualHost: true },   // 层级和掷骰那层在同一处比：手机上组件外壳会自成一层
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
    part: { type: String, value: 'all' },   // all 两屏连着 | solo 只有那句话 | last 只有最后一屏；同一个实例可以从 solo 换到 last
  },
  data: { take: model.TAKE, took: false, on: false, skin: 'stardust', cut: false, root: '', solo: null, last: null, lost: false, plain: false, at: '', go: false, move: '', nudge: false },
  observers: {
    'show, data, run, page, look, pal, reduced, pet, petName, part'() { if (this._live) this._sync(); },
  },
  lifetimes: {
    attached() { this._live = true; this._sync(); },
    detached() { this._live = false; this._drop(); },
  },
  pageLifetimes: {
    resize() { if (this._live && this._m) { this._lay(); this._paintAll(); } },
    hide() { this._slept = Date.now(); clearTimeout(this._timer); this._stopInk(); },
    show() { const at = this._slept; this._slept = 0; if (this._live && this._flow) { if (at) this._flow.nap(Date.now() - at); this._run([]); this._startInk(); } },
  },
  methods: {
    _sync() {
      const p = this.properties, m = model.normalize(p.data || model.fromRun(p.run, p.page), { pet: p.pet, petName: p.petName });
      const key = model.keyOf(m), face = [p.look, p.pal, p.part].join();
      // 页面按路径更新时会把同一份数据再传一遍：没换内容就不重演
      if (key !== this._key) { this._drop(); this._key = key; this._m = m; this._told = ''; this._face = ''; }
      if (p.part !== this._part) { this._drop(); this._part = p.part; }   // 总控用同一个实例接着演下一段
      if (!m) { if (this.data.on) this.setData({ on: false }); return; }
      if (face !== this._face) { this._face = face; this._lay(); if (this._flow) this._paintAll(); }
      if (!p.show && this._flow) this._drop();
      const on = p.show && !this._gone();
      if (on !== this.data.on) this.setData({ on });
      if (p.show && !this._flow) this._begin();
    },
    /** 排版：两屏各自算好，写成行内样式。 */
    _lay() {
      const p = this.properties, m = this._m, s = this._screen = screenOf(), look = lookOf(p.look);
      const c = this._tone = skin.tone(look, p.pal), out = { skin: look, lost: m.version === 'regret', solo: null, last: null };
      out.root = 'height:' + px(s.H) + ';--se-ink:' + c.ink + ';--cta:' + c.ink + ';--cta-ink:' + c.bg + ';--cta-down:' + down(c) + (look === 'paper' ? wetInk(c.ink) : '');
      const hasSolo = !!m.said && p.part !== 'last', hasLast = p.part !== 'solo';
      if (hasSolo) {
        const box = model.soloBox(s), b = this._ink = draw.inkBox(m.said, box, m.version === 'regret', draw.ruler(m.font || PEN, look));
        const edge = 'linear-gradient(transparent ' + px(box.top + 67) + ',#000 ' + px(box.top + 101) + ')'; /* ds-ok 遮罩只看深浅 */
        out.solo = { fade: 'height:' + px(s.H) + ';-webkit-mask-image:' + edge + ';mask-image:' + edge, text: b.l.lines.map((l) => l.text).join('\n'), label: '你写的：' + m.said.text, box: 'height:' + px(s.H) + ';padding-bottom:' + px(60 * s.H / 844) + ';', canvas: 'width:' + px(b.w) + ';height:' + px(b.h), plain: 'font-size:' + px(b.l.fs) + ';line-height:1.42' };
      } else this._ink = null;
      const fit = model.last(Object.assign({}, s, { lines: m.lines, version: m.version, die: m.die, look })), l = hasLast ? fit : null;
      const text = fit.head.join('');
      // 只演那句话的时候就先说：等最后一屏挂上来，故事流已经读完了
      if (text && text !== this._told) { this._told = text; this.triggerEvent('overflow', { text, lines: fit.head }); }
      const show = l && plan(look, l.paras.map((q) => ({ rows: q.rows, text: q.text + (q.die ? m.die.total : '') })));
      this._tl = flow.timeline({ soon: !!(p.page || {}).soon, solo: hasSolo, write: hasSolo ? this._ink.ms : 0, stop: hasSolo ? this._ink.stop : 0, reveal: show ? show.ms : 0, reduced: p.reduced });
      this._die = l && l.paras.length && m.die ? l.paras[l.paras.length - 1].die : 0;
      if (l) {
        out.last = {
          box: 'height:' + px(s.H), body: 'left:' + px(l.side) + ';right:' + px(l.side) + ';top:' + px(l.y),
          paras: l.paras.map((q, i) => this._para(q, i, show.paras[i], l.ls, look === 'paper')),
        };
      }
      this.setData({ skin: out.skin, lost: out.lost, root: out.root, solo: out.solo, last: out.last });
    },
    /** 一句话：断好的几行。星尘按行出，其余三套按字出。 */
    _para(q, i, how, ls, pen) {
      const rows = q.rows.map((t, j) => {
        const w = how.rows[j], die = !!q.die && j === q.rows.length - 1;
        if (!w.chars) return { j, die, text: t, style: 'transition-delay:' + ms(w.at) };
        let was = '';
        return { j, die, text: '', chars: w.chars.map((c, k) => { const near = pen && model.paired(was, c[0]); was = c[0]; return { k, c: c[0], s: (near ? 'margin-left:-.55em;' : '') + 'transition-delay:' + ms(c[1]) + (pen ? ';transition-duration:' + ms(c[2]) + ',700ms,700ms' : '') }; }) };
      });
      return { i, rows, label: q.text + (q.die ? '，' + draw.dieLabel(this._m.die) : ''),
        style: 'margin-top:' + px(q.mt) + ';font-size:' + px(q.fs) + ';line-height:' + px(q.lh) + ';letter-spacing:' + px(ls * q.fs),
        rowStyle: 'height:' + px(q.lh), dieStyle: 'width:' + px(q.die) + ';height:' + px(q.die) + ';margin:' + px((q.lh - q.die) / 2 + q.fs * 0.09) + ' 0 ' + px((q.lh - q.die) / 2 - q.fs * 0.09) + ' 8px' };
    },
    /** 那句话现在在哪：没动 / 跟着手指 / 自己往上走 */
    _move() {
      const s = this._flow.s, by = this._screen.H;
      if (s.at === 'solo') { const f = flow.follow(s.y, by); return s.y ? 'transform:translateY(' + px(f.dy) + ');opacity:' + f.a.toFixed(3) : 'transform:translateY(0);opacity:1'; }
      const far = 'transform:translateY(' + px(flow.follow(flow.OUT, by).dy) + ');opacity:0';
      if (s.cut || !s.ms) return far;
      const wait = Math.max(0, Math.min(s.ms, flow.FADE_AT - (flow.AWAY - s.ms)));
      return far + ';transition:transform ' + ms(s.ms) + ' ' + flow.MOVE + ',opacity ' + ms(s.ms - wait) + ' ' + flow.FADE + ' ' + ms(wait);
    },
    /** 最后几行开始出：接在那句话后面的，等它走完 */
    _show(wait) { clearTimeout(this._gt); this._gt = setTimeout(() => this.setData({ go: true }), wait); },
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
      const s = f.s, hint = s.hint, was = this.data.at;
      const all = ev.concat(f.tick(Date.now())), d = this.data;
      if (s.hint !== hint && !this.properties.reduced) { this.setData({ nudge: true }); clearTimeout(this._nt); this._nt = setTimeout(() => this.setData({ nudge: false }), NUDGE_MS); }
      if (s.at !== d.at || (s.cut && !d.cut)) {
        const cut = s.cut || d.cut;
        this.setData({ at: s.at, cut, move: this._move() });
        if (s.at === 'last' && !d.go) { if (cut) this._show(0); else this._show(was === 'solo' ? s.ms : SHOW_MS); }
      }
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

    onTouchStart(e) { const t = e.touches && e.touches[0]; this._from = t ? { x: t.clientX, y: t.clientY, at: this._flow ? this._flow.s.y : 0 } : null; if (this._flow) { this._armed = this._flow.s.at === 'last'; clearTimeout(this._nt); if (this.data.nudge) this.setData({ nudge: false }); this._run(this._flow.touch(Date.now())); } },
    /** 那句话跟着手指走 */
    onTouchMove(e) {
      const a = this._from, t = e.touches && e.touches[0], f = this._flow, now = Date.now();
      if (!a || !t || !f || f.s.at !== 'solo') return;
      const ev = f.pull(a.at + a.y - t.clientY, now);
      if (f.s.at !== 'solo') { this._from = null; this._run(ev); return; }
      if (f.s.wrote) this._drawInk(1);
      if (now - (this._moved || 0) < 16) return;
      this._moved = now;
      this.setData({ move: this._move() });
    },
    onTouchEnd(e) {
      const a = this._from, t = e.changedTouches && e.changedTouches[0], f = this._flow;
      this._from = null;
      if (!a || !t || !f) return;
      const dx = t.clientX - a.x, dy = t.clientY - a.y, now = Date.now();
      if (Math.abs(dx) < 10 && Math.abs(dy) < 10) { if (!f.s.ready || f.s.at === 'solo') this._run(f.tap(now)); return; }
      if (Math.abs(dy) < 40 || Math.abs(dy) < Math.abs(dx)) return;
      this._run(f.swipe(dy < 0, now));
    },
    onTouchCancel() { this._from = null; },
    /** 按钮看得见就能按，字还在出也算收下。手指按下时还在那句话上的、上一屏连着点过来的不算（page.tap 是上一屏最后一次点） */
    onTake() { const { tap } = this.properties.page || {}; if (!(tap && Date.now() - tap < THRU) && this._armed !== false && this._flow && this._flow.s.at === 'last') { this.setData({ took: true }); this._run(this._flow.take(Date.now())); } },   // 按下的样子留到换屏

    _canvas(id, w, h, done) {
      const n = this._flow;
      this.createSelectorQuery().select(id).fields({ node: true }).exec((r) => {
        const cv = r && r[0] && r[0].node;
        if (!this._live || this._flow !== n) return;
        if (!cv) { done(null); return; }
        const scale = draw.scaleFor(w, h, this._screen.dpr);
        (this._cvs = this._cvs || []).push(cv);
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
      if (!c || !this._ink || at < 0 || c.at === at) return;
      c.at = at;
      try { draw.paintInk(c.ctx, this._ink, { look: this.data.skin, pal: this.properties.pal, colors: this._tone, p: at, cut: m.version === 'regret', font: m.font || PEN, scale: c.scale }); } catch (e) { this._cv = null; this.setData({ plain: true }); }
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
      clearTimeout(this._timer); clearTimeout(this._nt); clearTimeout(this._gt); this._stopInk();
      (this._cvs || []).forEach((c) => { c.width = c.height = 1; }); this._cvs = null;
      this._flow = null; this._cv = null; this._from = null; this._armed = undefined;
      if (this._live) this.setData({ took: false, at: '', cut: false, go: false, move: '', nudge: false, plain: false });
    },
  },
});
