// 结局按顺序展示留言、结尾与收下按钮。
const model = require('./model.js');
const flow = require('./flow.js');
const draw = require('./draw.js');
const { plan } = require('./reveal.js');
const { skin, mix } = require('./deps.js');
const { lookOf } = require('../../core/look.js');
const { screenOf } = require('./screen.js');

const reset = { took: false, at: '', cut: false, go: false, move: '', nudge: false, plain: false };
const FRAME = 33;       // 写字三十帧够用，省安卓的画布
const NUDGE_MS = 420;
const THRU = 500;      // 上一屏点过来以后这么久里的，算同一阵连点
const SHOW_MS = 40;    // 先摆好还没出来的样子，下一拍再开始出，不然过渡会被并掉
const PEN = 'CyMaShan'; // 手写字：总控开局就用 core/fonts.js 装好了，页面没给名字就用它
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
    show: Boolean,
    flight: String,
    look: { type: String, value: 'stardust' },
    pal: { type: String, value: 'default' },
    run: { type: null, value: null },
    reduced: Boolean,
    page: { type: null, value: null },   // 故事页手里的东西，见 model.fromRun；页面跨分包引不到 model，所以由组件来换算
    data: { type: null, value: null },   // 直接给就不看 run 和 page
    pet: { type: String, value: 'peng' },
    petName: String,
    part: { type: String, value: 'all' },   // all 两屏连着 | solo 只有那句话 | last 只有最后一屏；同一个实例可以从 solo 换到 last
  },
  data: { ...reset, take: model.TAKE, on: false, skin: 'stardust', root: '', solo: null, last: null, lost: false },
  observers: {
    'show, data, run, page, look, pal, reduced, pet, petName, part'() { if (this._live) this._sync(); },
  },
  lifetimes: {
    attached() { this._pending = {}; this._live = true; this._sync(); },
    detached() { this._live = false; this._drop(); },
  },
  pageLifetimes: {
    resize() { if (this._live && this._m) { this._lay(); if (this._flow) this._paintAll(); } },
    hide() { this._slept = Date.now(); clearTimeout(this._timer); this._releaseCanvases(); },
    show() { const at = this._slept; this._slept = 0; if (this._live && this._flow) { if (at) this._flow.nap(Date.now() - at); this._run([]); if (at && this._flow) this._paintAll(); else this._startInk(); } },
  },
  methods: {
    _sync() {
      const p = this.properties, m = model.normalize(p.data || model.fromRun(p.run, p.page), p);
      const key = model.keyOf(m), face = [p.look, p.pal, p.part].join();
      // 页面按路径更新时会把同一份数据再传一遍：没换内容就不重演
      if (key !== this._key || p.part !== this._part) {
        this._drop(); this._part = p.part;
        if (key !== this._key) { this._key = key; this._m = m; this._told = this._face = ''; }
      }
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
      const c = this._tone = skin.tone(look, p.pal), lost = m.version === 'regret';
      const height = 'height:' + px(s.H), paper = look === 'paper';
      const root = `${height};--se-ink:${c.ink};--cta:${c.ink};--cta-ink:${c.bg};--cta-down:${mix(c.ink, c.bg, 0.2)}` + (paper ? wetInk(c.ink) : '');
      let solo = null, last = null;
      if (m.said && p.part !== 'last') {
        const box = model.soloBox(s), b = this._ink = draw.inkBox(m.said, box, lost, draw.ruler(m.font || PEN, look));
        const edge = 'linear-gradient(transparent ' + px(box.top + 67) + ',#000 ' + px(box.top + 101) + ')'; /* ds-ok 遮罩只看深浅 */
        solo = { fade: height + ';-webkit-mask-image:' + edge + ';mask-image:' + edge, text: b.l.lines.map((l) => l.text).join('\n'), label: '你写的：' + m.said.text, box: height + ';padding-bottom:' + px(60 * s.H / 844) + ';', canvas: 'width:' + px(b.w) + ';height:' + px(b.h), plain: 'font-size:' + px(b.l.fs) + ';line-height:1.42' };
      } else this._ink = null;
      const { lines, version, die } = m, fit = model.last({ ...s, lines, version, die, look });
      const text = fit.head.join(''), l = p.part !== 'solo' && fit;
      // 只演那句话的时候就先说：等最后一屏挂上来，故事流已经读完了
      if (text && text !== this._told) { this._told = text; this.triggerEvent('overflow', { text, lines: fit.head }); }
      let reveal = 0;
      this._die = 0;
      if (l) {
        const show = plan(look, l.paras.map((q) => ({ rows: q.rows, text: q.text + (q.die ? die.total : '') })));
        reveal = show.ms;
        if (die && l.paras.length) this._die = l.paras[l.paras.length - 1].die;
        last = {
          box: height, body: 'left:' + px(l.side) + ';right:' + px(l.side) + ';top:' + px(l.y) + ';transform-origin:50% ' + px(s.H / 2 - l.y) + ';',
          paras: l.paras.map((q, i) => this._para(q, i, show.paras[i], l.ls, paper)),
        };
      }
      const { ms: write, stop } = this._ink || {};
      this._tl = flow.timeline({ soon: !!(p.page || {}).soon, solo: !!solo, write, stop, reveal, reduced: p.reduced });
      this.setData({ skin: look, lost, solo, last, root });
    },
    /** 一句话：断好的几行。星尘按行出，其余三套按字出。 */
    _para(q, i, how, ls, pen) {
      const { fs, lh, die } = q, gap = (lh - die) / 2, shift = fs * 0.09;
      const rows = q.rows.map((t, j) => {
        const w = how.rows[j], die = !!q.die && j === q.rows.length - 1;
        if (!w.chars) return { j, die, text: t, style: 'transition-delay:' + ms(w.at) };
        let was = '';
        return { j, die, text: '', chars: w.chars.map((c, k) => { const near = pen && model.paired(was, c[0]); was = c[0]; return { k, c: c[0], s: (near ? 'margin-left:-.55em;' : '') + 'transition-delay:' + ms(c[1]) + (pen ? ';transition-duration:' + ms(c[2]) + ',700ms,700ms' : '') }; }) };
      });
      return { i, rows, label: q.text + (q.die ? '，' + draw.dieLabel(this._m.die) : ''),
        style: `margin-top:${px(q.mt)};font-size:${px(fs)};line-height:${px(lh)};letter-spacing:${px(ls * fs)}`,
        rowStyle: 'height:' + px(lh), dieStyle: `width:${px(die)};height:${px(die)};margin:${px(gap + shift)} 0 ${px(gap - shift)} 8px` };
    },
    /** 那句话现在在哪：没动 / 跟着手指 / 自己往上走 */
    _move() {
      const s = this._flow.s, by = this._screen.H;
      const solo = s.at === 'solo', f = flow.follow(solo ? s.y : flow.OUT, by);
      const far = `transform:translateY(${px(f.dy)});opacity:${solo ? f.a.toFixed(3) : 0}`;
      if (solo || s.cut || !s.ms) return far;
      const wait = Math.max(0, Math.min(s.ms, flow.FADE_AT - (flow.AWAY - s.ms)));
      return far + `;transition:transform ${ms(s.ms)} ${flow.MOVE},opacity ${ms(s.ms - wait)} ${flow.FADE} ${ms(wait)}`;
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
        if (s.at === 'last' && !d.go) { this._show(cut ? 0 : was === 'solo' ? s.ms : SHOW_MS); }
      }
      if (this._gone() && d.on) { this._releaseCanvases(); this.setData({ on: false }); }   // 那句话已经让开，别挡着下面的故事
      if (s.at !== 'solo') this._stopInk();
      if (s.wrote) this._drawInk(1);
      clearTimeout(this._timer);
      const due = f.due();
      if (due !== null && !this._slept) this._timer = setTimeout(() => this._run([]), Math.max(0, due - Date.now()));
      all.forEach((e) => this._tell(e));
    },
    _tell(e) {
      if (e === 'done') this.triggerEvent('done');
      else {
        if (e === 'memento') this.triggerEvent('feel', { name: 'press' });
        this.triggerEvent('act', { type: e });
      }
    },

    onTouchStart(e) {
      const t = e.touches && e.touches[0], f = this._flow;
      this._from = t && f && { x: t.clientX, y: t.clientY, at: f.s.y };
      if (!f) return;
      this._armed = f.s.at === 'last'; clearTimeout(this._nt);
      if (this.data.nudge) this.setData({ nudge: false });
      this._run(f.touch(Date.now()));
    },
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
    /** 字还在出也能收下，排除上一屏传来的连点。 */
    onTake() {
      const { tap } = this.properties.page || {}, f = this._flow, now = Date.now();
      if (!f || f.s.took || f.s.at !== 'last' || this._armed === false || (tap && now - tap < THRU)) return;
      this.setData({ took: true }); this._run(f.take(now));
    },

    _canvas(id, w, h, done) {
      const pending = this._pending;
      clearTimeout(pending[id]);
      const finish = (r) => {
        if (pending !== this._pending || pending[id] !== timer) return;
        delete pending[id];
        clearTimeout(timer);
        const cv = r && r[0] && r[0].node;
        if (!cv) return done(null);
        const scale = draw.scaleFor(w, h, this._screen.dpr);
        try {
          const nodes = this._cvs || (this._cvs = {}), old = nodes[id];
          if (old && old !== cv) old.width = old.height = 1;
          nodes[id] = cv;
          cv.width = Math.ceil(w * scale); cv.height = Math.ceil(h * scale);
          done(cv, cv.getContext('2d'), scale);
        } catch (e) { done(null); }
      };
      const timer = pending[id] = setTimeout(finish, 800); // 取不到画布也要能读到那句话
      try { this.createSelectorQuery().select(id).fields({ node: true }).exec(finish); } catch (e) { finish(); }
    },
    _paintAll() {
      if (!this._live || !this._flow || this._slept || this._gone()) return;
      const b = this._ink, size = this._die;
      this._stopInk(); this._cv = null;
      if (b) this._canvas('#se-ink', b.w, b.h, (cv, ctx, scale) => { if (!ctx) { this.setData({ plain: true }); return; } this._cv = { cv, ctx, scale }; this._startInk(); });
      if (size) this._canvas('#se-die', size, size, (cv, ctx, scale) => { if (ctx) draw.paintDie(ctx, size, scale, this._m.die, skin.dieBase(this.data.skin, this.properties.pal)); });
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
      if (!f || !this._cv || this._slept) return;
      const step = () => {
        const at = f.ink(Date.now());
        this._drawInk(at);
        this._ink_t = at < 1 && f.s.at === 'solo' && this._cv ? setTimeout(step, FRAME) : 0;
      };
      step();
    },
    _stopInk() { clearTimeout(this._ink_t); this._ink_t = 0; },
    // 先让旧查询失效。隐藏只还画布，回来按暂停时的进度重画。
    _releaseCanvases() {
      Object.values(this._pending).forEach(clearTimeout);
      this._pending = {}; this._stopInk();
      Object.values(this._cvs || {}).forEach((c) => { c.width = c.height = 1; });
      this._cvs = this._cv = null;
    },
    _drop() {
      [this._timer, this._nt, this._gt].forEach(clearTimeout);
      this._releaseCanvases();
      this._flow = this._from = null; this._armed = undefined;
      if (this._live) this.setData({ ...reset });
    },
  },
});
