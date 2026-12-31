// 七种题的外壳：只做接线。什么时候变成什么样在 machine.js，尺寸在 layout.js，宠物在 cue.js。
const base = require('../../core/base-behavior.js');
const { readBig } = require('../../core/measure.js');
const { skinVars } = require('../../skins/index.js');
const { colors: palette } = require('../q-kit/colors.js');
const { createNudge } = require('../../core/nudge.js');
const { resolveMenuChrome, cachedWindowInfo } = require('../../../../utils/nav-safe-area.js');
const { forget, afterFrames } = require('../../core/lifetime.js');
const { pickCanvas, sizeCanvas, freeCanvas } = require('../../core/canvas.js');
const { canvasClock, drew } = require('../../core/clock.js');
const { Machine, keyOf } = require('./machine.js');
const { petOf } = require('./kinds.js');
const { opening } = require('./entry.js');
const { loadFonts } = require('../../core/fonts.js');
const C = require('./contract.js');
const L = require('./layout.js');
const cue = require('./cue.js');
const { SAY } = require('../run-pet/pets.js');
const { warm } = require('../q-kit/u.js');

// 题的底子要一张噪声图，手机上算要几百毫秒：外壳的代码一到（玩家还在读故事）就一小段一小段算好，点题时现成
const soon = (ms) => (fn) => { const id = setTimeout(fn, ms); if (id && id.unref) id.unref(); };
soon(800)(() => warm(soon(16)));

const HOLD = 300;   // 成品图最多等这么久，还没装好就让题的画布先照同一个位移走
const real = { now: () => Date.now(), after(ms, fn) { const id = setTimeout(fn, Math.max(0, ms)); return () => clearTimeout(id); }, frames: canvasClock };
const same = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);

// 返回按钮的底：网页是半透明的，纸本浅底偏白、深底偏褐，城市另有切角方块
const PACE = { 'choice-dot': [3400, 5200], sorting: [2400, 7800, 5000], match: [0, 5000] };   // 示范：能动以后多久第一次、隔多久再来，毫秒，照网页。没写的一进来就演，停手五秒再来。写了第一次的，碰过以后也等那么久；第三个数是真做了一步以后等多久
const STOP = 3000, DOT = 2000;   // 开着掷骰的：手停这么久就示范下一步，隔多久再来照 PACE。句号的圆要长一秒才好，早一秒叫，也是能动以后 3 秒内
const TRY = 260;                 // 按钮自己按一下：按下、松开各多久
const disc = (look, lt) => (look !== 'paper' ? 'var(--pr-glass)' : lt ? 'rgba(255,252,244,.7)' : 'rgba(62,57,51,.82)');   /* ds-ok 原型 .cb 的值 */
const rgba = (hex, a) => `rgba(${parseInt(hex.slice(1, 3), 16)},${parseInt(hex.slice(3, 5), 16)},${parseInt(hex.slice(5, 7), 16)},${a})`;
const vars = (look, pal, dice) => { const c = palette(look, pal, dice); return `${skinVars(look, pal, dice)};--qs-k:${c.k};--qs-k-dim:${rgba(c.k, 0.14)};--qs-ink-dim:${rgba(c.ink, 0.85)};--qs-veil:${c.veil};--qs-disc:${disc(look, c.lt)}${look === 'paper' ? ';font-family:var(--pr-face)' : ''}`; };

// 开着掷骰的：按下去 0.1 秒内一定有反应，等服务器时只有明暗。没开的一处不变
const NOD = 90, BREATH = 800, STILL = 120;   // 等着时又点：暗一下多久；一明一暗半程多久（和 index.wxss 的过渡一样长）；手停下这么久才发不急的 setData

// 揭晓成对的那一刻就把「提示」收掉的题；别的题等到读回复
const SHY = ['choice', 'spell', 'sorting'];

const AGAIN = {
  order: (q) => { if (!q.onRun) return false; q.onRun(); return true; },
  choice: (q, d) => { if (!q.onPick || d.index == null) return false; q.onPick({ currentTarget: { dataset: { i: d.index } } }); return true; },
};
// 自己画整屏的两种
// 减弱动态时自己按下去看不出变化的几种：外面替它暗一下
const DULL = ['choice', 'match', 'story'];
// 手在动的时候也得马上给题组件的几样
const NOW = ['on', 'kind', 'q', 'phase', 'receipt', 'keep', 'dice'];
const BARE = (kind) => kind === 'choice-dot' || kind === 'story';
// 宠物站哪要看题画到多低的题：settle 里带 box，等它来了再叫宠物
const BOXED = ['order', 'match', 'image', 'sorting'];

// 没做完就回故事：做到哪按题记着，再点开还给题。整个小程序记着，外壳重建也在；只留最近 12 道
const drafts = require('./draft.js');
const KEPT = new Map();
const hold = (k, s) => { KEPT.delete(k); if (s) KEPT.set(k, s); if (KEPT.size > 12) KEPT.delete(KEPT.keys().next().value); };
const DRAW = 2500, LATE = 1300;   // 开题这么久还没画出一格就换回原来的画面；进场演得慢，也至少留 LATE 给题
const drawn = (q) => { const d = q.data || {}; return drew(q._canvasNode) || d.plain === true || typeof d.plain === 'string' && d.gl === false; };   // 后两种：剧情、选择自己换成一列句子，不用画布，照样能做完
const IN_MS = 1400;            // 进场最多等这么久（最慢的一种 1.02 秒就该出题）：画布一直不回话，题也照出
const BACK = 600, WHOLE = (kind) => (kind === 'choice-dot' ? 1.01 : 0.99);   // 倒着收回去演多久；从进场的第几秒往回倒（那一刻字刚好全变成题）

Component({
  behaviors: [base],
  properties: { modern: Boolean, still: Object },
  data: { retired: false, squeeze: { k: 1, y: 0 }, thin: false, leaving: false, keep: null, on: false, kind: '', q: null, phase: 'play', receipt: null, area: null, st: {}, img: null, reply: [], pets: false, f: {}, stem: {}, roll: false, view: {}, vars: '', dice: false, msgTop: 0, beat: 0, bare: false, go: '', goWait: false, press: '', nod: '', low: false, ink: '', under: '', entering: false, inky: false, entry: false, won: false, wonce: false, shut: false },
  observers: { 'show, look, pal, reduced, run.**, data.**': function () { this.sync(); } },
  lifetimes: {
    created() { this._clk = this._qsClock || real; this._m = Machine(); this._offs = {}; this._home = null; },
    attached() {
      const { still, look, pal } = this.properties;
      if (still) {
        const { fs, lh } = L.stem(still.text, '', {});
        const dice = !!still.dice;
        this.setData({ dice, vars: vars(look, pal, dice), stem: { fs, lh } });
        return;
      }
      this._ready = true; this.sync(); this._font();
    },
    detached() { if (this.properties.still) return; this._ready = false; this._canvasClosed = true; if (this._nudge) { this._nudge.free(); this._nudge = null; } this._toneBack(); this._drop(); this._m.close(); },
  },
  pageLifetimes: { hide() { if (this.properties.still) return this.triggerEvent('close', { hidden: true }); this._snapshot(); this._off('alive'); this._busy(false); if (this._nudge) this._nudge.pause(); }, show() { if (this.properties.still) return; const v = this._m.view(); if (v.open && v.ph !== 'enter' && !this._drawn) { this._openAt = this._clk.now(); this._alive(this._due()); } this._aim(v); }, resize() { if (this.properties.still) return; this._f = null; this.sync(); } },
  methods: {
    closeFrame() { if (this.properties.still) this.triggerEvent('close'); },
    /* ---------- 页面 → 状态机 ---------- */
    sync() { this._sync(); const x = this._more; if (x) { this._more = null; const d = this.data, or = (k) => (k in x ? x[k] : d[k]); this.setData({ f: or('f'), dice: or('dice'), vars: or('vars') }); } },   // _pre 只会放这三样
    _sync() {
      if (!this._ready) return;
      const p = this.properties, d = p.data || {}, m = this._m, now = this._clk.now();
      const dice = !!(p.run && p.run.enabled) || !!d.dice;   // 开没开掷骰只在这里认一次，题跟着。开了的主题也有不归掷骰局的题，看 d.dice
      if (!this._f) this._measure(dice); else if (dice !== this._by) { this._by = dice; if (this._mid) { this._f = Object.assign({}, this._f, { rowTop: this._f.rowTop + (dice ? L.ROW : -L.ROW) }); this._pre({ f: this._f }); } }   // 量的时候按哪种量的记在 _by；不和 data.dice 比，题没开时 data 还是旧的
      const show = p.show && !d.back;                                 // data.back：玩家按了返回，倒着收回去，外面到时间再拆
      // 刚按返回就再打开，等旧题真正拆完。相同 kind 不能复用已经归还画笔的组件。
      if (this._back) { if (!show) return; this._gone(); }
      if (show && (this._closing || this._reopen)) { this._reopen = true; return; }
      const lk = [p.look, p.pal, dice].join('|'); if (lk !== this._lk) { this._lk = lk; this._pre({ dice, vars: vars(p.look, p.pal, dice) }); }
      const ph = m.view().ph, x = Object.assign({}, d, { look: p.look, reduced: p.reduced, run: p.run, dice });
      this._home = d.home || null;
      if (!show) { this._doneKey = ''; if (ph === 'closed' || ph === 'fly') return; if (ph !== 'done') { this._leave(); return; } m.close(now); } else if (ph === 'closed' || ph === 'done') {
        const q = C.question(d.kit, p.look, { run: p.run, stop: d.stop, node: d.node, name: d.name, stem: d.stem }), k = q ? keyOf(d.kit, q, d.stop) : '';
        if (!k && !this._doneKey && d.stop === 0 && d.kit && !d.kit.ended) this.fireAct('fallback');   // 支线的题新画面不接
        if (!k || k === this._doneKey) return;                     // 刚做完的这一道，等页面收走
        this._cancelHandoff();
        if (this.data.retired) this.setData({ retired: false });
        this._draft = drafts.open(d, q.kind, p.run);
        this._doneKey = ''; this._key = k; this._petBox = null; this._up = this._drawn = this._hand = this._went = false; this._openAt = now; this._off('alive'); this._stem = ''; m.open(x, now);   // 关和开可能挤在同一拍，上一道的记号在这里清
      } else m.update(x, now);
      this._flush();
    },
    // 手写字体整个小程序只装一次。题先出来、字体后到的，各题自己等、自己补字（core/fonts.js hold），这里不重开
    _font() { loadFonts(this.properties.look); },
    // 题组件真的出来了就告诉故事页；到点还没有、或者出来了却一格都没画，就请它换回原来的画面
    _alive(by) {
      const v = this._m.view(), q = v.open && this._kid();
      if (this._drawn || !v.open) return;
      if (q && !this._up) { this._up = true; this.fireAct('up'); }
      if (q && (drawn(q) || v.phase === 'right' || v.over)) { this._drawn = true; return; }
      if (this._clk.now() < by) { this._later('alive', 100, () => this._alive(by)); return; }
      if (q) this.onDead(); else this.fireAct('fallback');
    },
    _due() { const now = this._clk.now(); return Math.max((this._openAt || now) + DRAW, now + LATE); },
    // 题组件说画布起不来
    onDead() { if (this._m.view().open) this.fireAct('fallback'); },
    // 开题前要给的，和第一屏并成一次 setData；这一次没有第一屏就自己发
    _pre(x) { this._more = Object.assign(this._more || {}, x); },
    _measure(dice) {
      const w = cachedWindowInfo() || {}; let menu = null;
      try { menu = wx.getMenuButtonBoundingClientRect(); } catch (_) { menu = null; }
      const W = w.windowWidth || 375, H = w.windowHeight || 667, safe = w.safeArea && w.screenHeight ? Math.max(0, w.screenHeight - w.safeArea.bottom) : 0; this._by = dice; this._mid = !!(menu && menu.height > 0);
      this._f = L.frame({ w: W, h: H, dpr: w.pixelRatio || 2, safe }, Object.assign(resolveMenuChrome(w, menu), this._mid ? { mid: menu.top + menu.height / 2 + (dice ? L.ROW : 0) } : null)); this._qh = 0;
      this._pre({ f: this._f });
    },

    /* ---------- 状态机 → 画面 ---------- */
    _flush() {
      if (this._back) return;
      const m = this._m, f = this._f, d = this.data, n = this._more || {}, put = (k, x) => { if (!same(d[k], x)) n[k] = x; };
      let v = m.view();
      // 保护计时器先于亮光结束。保留同一回执已交来的图，不延长动画或推迟继续。
      if (this._litShot && (v.ph !== 'right' || this._lit !== v.receipt)) {
        const shot = this._litShot;
        this._litShot = null;
        if (v.ph === 'read' && this._lit === v.receipt && !v.image) {
          m.settle(shot, this._clk.now());
          v = m.view();
        }
      }
      // 无成品图或减弱动态会跳过 fly，先归还仍活着的节点再收整棵子树。
      if (!v.open && d.on) {
        if (this._closing) return;
        const kid = this._kid(), pet = this.selectComponent('.qs__pet');
        const cv = kid && kid._canvasNode || pet && pet._cv;
        if (kid && kid.retireCanvas) kid.retireCanvas();
        if (pet && pet.retireCanvas) pet.retireCanvas();
        if (cv) {
          this._closing = afterFrames(this._clk, cv, 2, () => {
            this._closing = null;
            if (this._ready) this._flush();
          });
          // 只延后撤节点。无图或减弱动态仍在点继续这一拍把完成回执交回故事。
          if (v.ph === 'done') this._doneKey = this._key;
          m.drain().forEach(x => this._do(x));
          return;
        }
      }
      if ((d.shine || this._offs.shine) && (v.ph !== 'right' || this._lit !== v.receipt)) {
        this._off('shine');
        this.setData({ shine: null });
      }
      const was = this._ph;
      // 判错重试或逐项判完回到可答状态时，新稿要跟随刚到的回执序号。
      if (v.ph === 'play' && this._draft && this._draft.sent) {
        this._draft = drafts.open(this.properties.data, v.kind, this.properties.run);
      }
      if (v.ph === 'right' && was !== 'right') this._rightAt = this._clk.now();
      this._ph = v.ph; this._more = null;
      const on = d.dice || n.dice, busy = v.ph === 'judging'; if (v.ph !== 'judging' && v.ph !== 'off') this._re = false;
      const back = on && !busy && this._goNext != null; put('goWait', !!on && busy && !!d.go && this._goNext != null);
      if (v.open && !d.on && ('dice' in n ? n.dice : d.dice) && !this.properties.reduced) { put('thin', true); this._later('thin', 16, () => this.setData({ thin: false })); }   // 压暗那一层 .4 秒慢慢上来（网页 .jn::before），不是一下子
      put('on', v.open); put('phase', v.phase); put('receipt', v.receipt); put('q', v.kind === 'choice-dot' && v.data.body ? Object.assign({}, v.data, { q: `${v.data.q}\n${v.data.body}` }) : v.data);   // 句号自己画题面，题前说明接在标题后面
      if (d.modern && v.data && v.kind !== 'table') {
        const q = { ...(n.q || d.q), modern: true };
        if (typeof q.multi === 'boolean') q.multi = q.multi ? 'many' : 'one';
        if (same(q, d.q)) delete n.q; else n.q = q;
        if (v.receipt && v.receipt.pick && q.multi === 'one') put('receipt', { ...v.receipt, picks: [v.receipt.pick] });
      }
      put('leaving', false); put('keep', v.open ? (this._draft ? this._draft.keep : KEPT.get(this._key) || (this._fresh !== this._key && (this.properties.data || {}).kept)) || null : null); put('kind', v.open && v.ph !== 'enter' ? v.kind : ''); if (v.ph === 'enter') this._bareIn = !C.toList((this.properties.data || {}).from).length; put('entering', v.ph === 'enter' || !!this._bareIn); put('inky', v.ph === 'enter' && !this._bareIn);   // 有字飞进来才挂那块整屏画布：没字的挂上又马上拆，白占内存
      if (d.modern && v.data) {
        const src = this.properties.data || {}, key = keyOf(src.kit, v.data, src.stop);
        if (v.ph === 'off' || this._key !== key) put('go', '');
        this._key = key;
      }
      if (d.tip && ['play', 'wrong', 'judging', 'off'].indexOf(v.ph) < 0) put('tip', '');
      if (v.ph !== 'right' && v.ph !== 'read' && v.ph !== 'fly') { if (!(v.kind === 'sorting' && v.ph === 'judging')) put('won', false); put('shut', false); }
      const said = L.tail(v.msg || (v.ph === 'wrong' && this._soon && v.receipt ? v.receipt.text : ''), f.w - f.side * 2, 14.5), bad = v.bad || (!v.msg && !!said), own = bad && v.kind === 'choice' && !(v.data && v.data.multi), r = v.reply;
      if (said !== this._words) { this._words = said; this._rows = 0; }
      const spell = v.kind === 'spell', sheet = spell && petOf('spell').sheet(d.area);
      const note = said && !own ? L.note(said, f, this._qh || 0, v.kind, this._rows, ((v.data || {}).right || []).length, spell ? (d.modern ? { tray: true } : sheet) : v.kind === 'match' && this._kid() && this._kid().seat ? this._kid().seat() : null) : {};
      const plaque = d.modern && sheet && (v.wrongs || v.ph === 'right') && v.ph !== 'read' && v.ph !== 'fly' && L.clearSheet(sheet, f, note);
      put('squeeze', plaque || (note.fit && !this._held && v.ph !== 'right' && v.ph !== 'read' ? note.fit : { k: 1, y: (d.squeeze || {}).y || 0 }));
      put('st', { read: v.ph === 'read', fly: v.ph === 'fly', msg: said, bad, own, wait: v.wait, off: v.off, re: !!on && !!this._re && busy, want: v.want, ask: v.ask, breath: !!on && !this.properties.reduced && (busy && v.wait || v.wantSlow || v.askSlow), plate: !!note.plate, long: !!note.long, noteH: note.h || 0, top: note.top || 0, push: this._held || v.ph === 'right' || v.ph === 'read' ? 0 : note.push || 0, zoom: note.zoom || 1, from: note.from || 0, ready: v.ready, time: v.secs == null ? '' : `限时 ${v.secs}s`, redo: v.redo, redoOff: v.redoOff, btn: v.btn, end: v.over || v.ph === 'read' ? r : '', over: v.over && !BARE(v.kind) });
      put('bare', BARE(v.kind));   // 圆形句号、剧情选择自己画题面、反馈和等待的样子
      put('pets', v.open && v.ph !== 'enter' && !this._entry && !this._entryWait && (!(this.properties.data || {}).petOff || d.modern && spell && !v.instant && !v.over && v.phase === 'right'));       // 同屏最多两块画布：进场那块收掉，宠物再出来
      if (v.data) { const z = L.stem(v.data.q, v.data.body, f), w = f.w - f.side * 2; put('stem', Object.assign(z, { q: L.tail(v.data.q, w, z.fs) })); }
      const paras = String(r || '').split('\n').filter(Boolean).map((t, i) => ({ k: i, t: L.tail(t, f.w - f.side * 2, 16.5), d: (0.45 + i * 0.28).toFixed(2) })); put('reply', paras);
      if (v.ph === 'closed' || v.ph === 'done' || v.ph === 'enter') { this._goNext = null; put('go', ''); put('wonce', false); } if (v.ph === 'closed' || v.ph === 'done') { put('img', null); put('view', {}); if (was !== v.ph && v.ph === 'done') { this._doneKey = this._key; KEPT.delete(this._key); if (was === 'fly') this.fireAct('gone'); } this._drop(); this._toneBack(); }
      const go = () => { this._after(was, v); if (this._bareIn && v.ph !== 'enter') { this._bareIn = false; this._later('bareIn', 16, () => this.setData({ entering: false })); } };   // 没有字飞进来的，题面和「提示」也要淡进来
      if (on && this._moving()) { Object.keys(n).forEach((k) => { if (NOW.indexOf(k) < 0 || (k === 'phase' && n.phase === 'judging')) delete n[k]; }); this._later('calm', STILL, () => this._flush()); }   // 手正在动：只送判定，别的等手停
      if (Object.keys(n).length) this._send(n, go); else go();
      if (back && this._goNext != null) { const g = this._goNext; this._goNext = null; this.setData({ go: g }); }   // 题组件收到「回来了」以后才说按钮该写什么，等它说完
      if (v.over) this._toneBack();                                  // 收了：句号那块底没了，返回和胶囊换回主题的颜色
      m.drain().forEach((x) => this._do(x));
      this._arm(); this._beat(this._dots(v) && !this.properties.reduced); this._breath(); this._aim(v);
    },
    // 只发变了的。题组件要的几样同一次发，不拆开：先收到「判对」后收到回执，它会照旧的回执演。其余的合成一帧画
    _send(n, done) {
      const d = this.data, or = (k) => (k in n ? n[k] : d[k]), has = (...ks) => ks.some((k) => k in n), L = [];
      if (has('f', 'vars')) L.push((cb) => this.setData({ f: or('f'), vars: or('vars') }, cb));
      if (has('on', 'thin', 'kind', 'keep', 'q', 'dice')) L.push((cb) => this.setData({ on: or('on'), thin: or('thin'), kind: or('kind'), keep: or('keep'), dice: or('dice'), q: or('q'), phase: or('phase'), receipt: or('receipt') }, cb));
      else if (has('phase', 'receipt')) L.push((cb) => this.setData({ phase: or('phase'), receipt: or('receipt') }, cb));
      if (has('squeeze')) L.push((cb) => this.setData({ squeeze: n.squeeze }, cb));
      if (has('st')) L.push((cb) => this.setData({ st: n.st }, cb));
      if (has('stem')) L.push((cb) => this.setData({ stem: n.stem }, cb));
      if (has('reply')) L.push((cb) => this.setData({ reply: n.reply }, cb));
      if (has('img', 'view')) L.push((cb) => this.setData({ img: or('img'), view: or('view') }, cb));
      if (has('tip')) L.push((cb) => this.setData({ tip: n.tip }, cb));
      if (!L.length || !d.dice || has('leaving', 'entering', 'inky', 'bare', 'pets', 'won', 'wonce', 'shut', 'go', 'goWait')) L.push((cb) => this.setData({ leaving: or('leaving'), entering: or('entering'), inky: or('inky'), bare: or('bare'), pets: or('pets'), won: or('won'), wonce: or('wonce'), shut: or('shut'), go: or('go'), goWait: or('goWait') }, cb));
      const all = () => L.forEach((f, i) => f(i === L.length - 1 ? done : undefined));
      if (this.groupSetData) this.groupSetData(all); else all();
    },
    // 手指这会儿是不是正在动
    _moving() {
      const q = this._held && this._kid(); if (!q) return false;
      if (q.moves !== this._moves) { this._moves = q.moves; this._movedAt = Date.now(); }
      return !!q.moves && Date.now() - this._movedAt < STILL;
    },
    // 等久了：按着的那颗按钮慢慢明暗，不挪位置。没有按钮的题自己在画布里明暗；减弱动态时题停着，由外面这层明暗
    _breath() {
      if (this.data.st.breath) { if (!this._offs.breath) this._later('breath', 16, () => this._inhale()); return; }
      this._off('breath'); if (this.data.low) this.setData({ low: false });
    },
    _inhale() { if (!this._moving()) this.setData({ low: !this.data.low }); this._later('breath', BREATH, () => this._inhale()); },
    // 在等：三个点轮着亮。不用 @keyframes
    _dots(v) { return (v.wait && !this.data.dice) || (v.ph === 'read' && !v.ready); },
    _beat(on) {
      if (!on) { this._off('beat'); return; } if (this._offs.beat) return;
      this._later('beat', 320, () => { this.setData({ beat: ((this.data.beat || 0) + 1) % 3 }); this._beat(this._dots(this._m.view())); });
    },
    // 现在该做什么：能动就数五秒，不能动就停。示范的样子由题组件演
    _aim(v) {
      if (this.data.q && this.data.q.modern) return;
      if (!v.open || v.ph === 'enter') { if (this._nudge && !v.open) { this._nudge.free(); this._nudge = null; } return; }
      const on = this.data.dice, [web, every, went] = PACE[v.kind] || [0, 6400], first = on && v.kind === 'choice-dot' ? DOT : web, rest = on ? STOP : (this._went && went) || first || every - 1400;
      this._calm = v.idle ? rest : 0;
      if (!v.idle) { if (this._nudge) this._nudge.pause(); return; }
      if (this._nudge) { this._nudge.start(rest); return; }
      let up = false; const demo = () => { if (this.data.dice && this.data.go && !this.data.goWait) { this._try(); return; } const q = this._kid(); if (q && q.demo) q.demo(); };
      this._nudge = createNudge({ delay: every - 1400, clock: { now: () => this._clk.now(), raf: (fn) => this._later('nudge', 60, fn) }, reduced: this.properties.reduced,
        play: (p) => { if (p > 0 && !up) { up = true; demo(); } else if (p === 0) up = false; }, still: (on) => { if (on) demo(); } });
      this._nudge.start(first);
    },
    // 选好了还没提交：按钮自己按两下，一次停手最多两遍，手一碰就松开。只是样子，不交
    _try() {
      if ((this._tries = (this._tries || 0) + 1) > 2) return;
      const L = ['down', 'up', 'down', 'up', ''], step = (i) => { this.setData({ press: L[i] }); if (i < 4) this._later('press', TRY, () => step(i + 1)); }; step(0);
    },
    _poke() { this._tries = 0; if (this._offs.press) { this._off('press'); this.setData({ press: '' }); } this._hand = true; const n = this._nudge; if (n && this._calm) { n.pause(); n.start(this._calm); } },
    _after(was, v) {
      if (!this._ready || this._ph !== v.ph) return;
      if (!v.open) {
        this._up = this._drawn = this._hand = false;
        if (this._reopen) this._later('reopen', 16, () => { this._reopen = false; this.sync(); });
      } else if (v.ph !== 'enter' && !this._up && !this._offs.alive) this._alive(this._due());
      const stemKey = v.data ? v.kind + v.data.q + v.data.body + this._f.w + (this.data.modern && v.kind === 'spell' ? ':' + v.data.pool.length : '') : ''; if (v.open && stemKey !== this._stem) { this._stem = stemKey; this._stemBox(); }
      if (this.data.st.msg && !this.data.st.own && !this.data.bare && this._seen !== this._words) { this._seen = this._words; this._box('.qs__words', (b) => { const n = Math.round(b.height / 21.75); if (n > 0 && n !== this._rows && this._words) { this._rows = n; this._flush(); } }); } else if (!this._words) this._seen = '';   // 几行先估、再量
      if (was !== v.ph) { this._soon = false; this._off('soon'); if (v.ph === 'wrong' && v.kind === 'image') this._later('soon', this.properties.reduced ? 200 : 850, () => { this._soon = true; this._flush(); }); }   // 选图坏掉那一圈要 1.65 秒，话先出来。减弱动态网页只等 0.2 秒
      if (was === v.ph) {
        if (v.ph === 'read' && this._said !== v.reply) this._read(v);
        // 保护期已到、读回复期间才拿到成品。只补图，不重发 read 或重演奖励。
        else if (v.ph === 'read' && v.image && !this._readImage) this._read(v, true);
        return;
      }
      if (v.ph === 'enter') this._enter();
      // 匾合好要等几秒，宠物从判对这一拍就入场。直接进回看的题不演。
      if (v.ph === 'right' && this.data.modern && v.kind === 'spell' && !v.instant && !v.over) {
        const pet = this.selectComponent('.qs__pet');
        if (pet && !(pet.tucked && pet.tucked())) {
          this._spellGood = v.receipt;
          const a = cue.good(petOf('spell'), { pet: this.properties.pet, first: v.first, stand: L.buddy(this._f, true) });
          pet.good({ ...a, first: true, at: this.properties.reduced ? 0 : a.at });   // 重试也跳，但说重试的那句
        }
      }
      if (v.ph === 'read') this._read(v);
      if (v.ph === 'read' && v.said && (this.properties.data || {}).stop === 0) this.fireAct('written', { said: v.said });   // 支线：故事趁盖着先把这句摆好，量好位置，飞回去才落得准
      if (v.ph === 'read' && this.data.modern && v.kind === 'story' && !v.over) this._later('story', 0, () => { if (this._m.view().receipt === v.receipt) this.onNext(); });
      if (v.ph === 'fly') this._fly(v);
    },
    _box(sel, fn) { this.createSelectorQuery().select(sel).boundingClientRect((r) => { if (this._ready && r) fn(r); }).exec(); },
    // 题面真正占多高，量出来再把下面那块地方给题组件
    _stemBox() { this._box('.qs__stem', (r) => {
      const f = this._f, q = this.data.q;
      const max = q && q.modern && q.kind === 'spell' ? require('../q-spell/model.js').stemMax(f, q.pool.length) : f.qMax;
      this._qh = Math.min(r.height, max);
      this.setData({ f: { ...f, qMax: max }, roll: r.height > max + 1, msgTop: L.msgTop(f, this._qh), area: L.under(this.data.bare ? L.whole(f) : L.area(f, this._qh, this._m.view().kind, this.data.dice), f, this.data.q) }, () => { if (this._words) this._flush(); }); }); },
    _arm() { this._off('due'); const at = this._m.due(); if (at) this._later('due', at - this._clk.now(), () => { this._m.tick(this._clk.now()); this._flush(); }); },
    _later(k, ms, fn) { this._off(k); this._offs[k] = this._clk.after(ms, () => { delete this._offs[k]; if (this._ready) fn(); }); },
    _off(k) { if (this._offs[k]) { this._offs[k](); delete this._offs[k]; } },
    _cancelHandoff() {
      if (this._closing) this._closing();
      this._closing = null;
      if (this._entryWait) this._entryWait();
      if (this._kidWait) this._kidWait();
      this._entryWait = this._kidWait = null;
    },
    _retireKid() {
      const kid = this._kid();
      if (!kid || !kid.retireCanvas || kid._canvasClosed) return;
      const cv = kid._canvasNode;
      kid.retireCanvas();
      this._kidWait = afterFrames(this._clk, cv, 2, () => {
        this._kidWait = null;
        if (this._ready && this._kid() === kid) this.setData({ retired: true });
      });
    },
    _drop() { this._litShot = null; this._cancelHandoff(); forget(this); this._run = null; Object.keys(this._offs).forEach((k) => this._off(k)); if (this._entry) { this._entry(); this._entry = null; } this._stem = ''; },

    /* ---------- 进场：故事里的字变成题 ---------- */
    // 进场那块画布：拿好、定好大小，draw(秒) 画那一刻
    _paper(c, v, from) {
      const p = this.properties, ctx = c && c.canvas.getContext('2d'); if (!ctx) return null;
      const f = this._f, k = sizeCanvas(c.canvas, f.w, f.h, f.dpr), clk = this._clk.frames(c.canvas);
      const draw = opening({ kind: v.kind, look: p.look, C: palette(p.look, p.pal, this.data.dice), dice: this.data.dice, from, w: f.w, h: f.h, y0: f.qTop + this._qh, dpr: k, ctx, avoid: v.data.pool ? v.data.pool.join('') : '', n: (v.data.options || []).length, foot: v.data.multi ? f.h - f.goTop + 14 : 0 });
      return { clk, draw: (t) => { ctx.setTransform(k, 0, 0, k, 0, 0); return draw(t); }, free() { clk.free(); freeCanvas(c.canvas); } };
    },
    _enter() {
      const from = C.toList((this.properties.data || {}).from), v = this._m.view(), done = () => { this._m.entered(this._clk.now()); this._flush(); };
      if (!from.length) { done(); return; }
      this._later('in', IN_MS, () => { if (this._ph !== 'enter' || this._back) return; if (this._entry) this._entry(); done(); });
      pickCanvas(this, '.qs__entry').then((c) => {
        if (!this._ready || this._ph !== 'enter' || this._back) return;
        const o = this._paper(c, v, from); if (!o) { done(); return; }
        const { clk } = o, t0 = clk.now(); let open = false;
        const end = () => {
          if (this._entry !== end) return;
          this._entry = null;
          forget(this);
          o.free();
          if (!this._ready || this._back || !this._m.view().open) return;
          this._entryWait = afterFrames(this._clk, c.canvas, 2, () => {
            this.setData({ entry: false }, () => {
              if (!this._entryWait || !this._ready || this._back) return;
              this._entryWait = afterFrames(this._clk, null, 1, () => {
                this._entryWait = null;
                this._flush();
              });
            });
          });
        };
        this._entry = end; this.setData({ entry: true });
        const step = () => { if (this._entry !== end) return; this._ent = (clk.now() - t0) / 1000; const r = o.draw(this._ent); if (r >= 1 && !open) { open = true; done(); } if (r >= 2) end(); else clk.raf(step); };
        step(); if (this._ready && this._entry === end) this.fireAct('ink');   // 第一帧马上画，不闪空；画好才叫故事页收字
      });
    },
    /* ---------- 没做完就回故事：进来那一段倒着演，题收回成那几行字 ---------- */
    // 在子组件更新完选择后取快照，避免拖动过程中逐帧写入。系统切后台时立即落盘。
    _snapshot() {
      if (!this._draft || this._back || this._ph !== 'play') return;
      const kid = this._kid();
      if (kid && kid.save) this._draft.save(kid.save(true));
    },
    _changed() {
      if (this._draft && this._ph === 'play') this._later('draft', 0, () => this._snapshot());
    },
    _leave() {
      const from = C.toList((this.properties.data || {}).from), still = this.properties.reduced, v = this._m.view(), kid = this._kid();
      if (kid && kid.save && v.phase !== 'right' && !v.over) {
        const s = kid.save();
        if (!this._draft) hold(this._key, s);
        else if (v.ph === 'play') this._draft.save(s);
        if (s) this.fireAct('keep', { state: s });
      }
      const at = Math.min(WHOLE(v.kind), this._entry ? this._ent : v.ph === 'enter' ? 0 : 9), end = () => this._gone();   // 进到一半就按返回，从那一刻往回倒
      Object.keys(this._offs).forEach((k) => this._off(k)); if (this._nudge) this._nudge.pause(); this._back = true; this._cancelHandoff(); if (this._entry) this._entry();
      const pet = this.selectComponent('.qs__pet');
      const cv = pet && pet._cv;
      if (pet && pet.retireCanvas) pet.retireCanvas();
      this.setData({ leaving: true });
      this._later('retire', 160, () => { if (this._back) this._retireKid(); });
      const reverse = () => {
        if (!this._ready || !this._back) return;
        this.setData({ entry: !!from.length && !still });
        if (from.length && !still) this._reverse(v, from, at, end);
      };
      const remove = () => this.setData({ pets: false }, () => {
        if (this._ready && this._back) this._entryWait = afterFrames(this._clk, null, 1, reverse);
      });
      if (cv) this._entryWait = afterFrames(this._clk, cv, 2, remove);
      else if (pet) remove();
      else reverse();
      this._later('gone', from.length && !still ? 900 : 240, end);   // 没有字的位置、减弱动态：淡掉就走。画布一直不来也要走
      this._later('tone', from.length && !still ? 300 : 120, () => this._toneBack());   // 底色退到一半，胶囊跟着换回来
    },
    _reverse(v, from, at, end) {
      pickCanvas(this, '.qs__entry').then((c) => {
        if (!this._back) return;
        const o = this._paper(c, v, from); if (!o) return;
        const { clk } = o, t0 = clk.now(), ms = BACK * at / WHOLE(v.kind), free = () => { if (this._ready) o.draw(99); o.free(); this._entry = null; };
        this._entry = free;
        const step = () => { if (this._entry !== free) return; const u = ms > 0 ? Math.min(1, (clk.now() - t0) / ms) : 1; o.draw(at * (0.5 + 0.5 * Math.cos(Math.PI * u))); if (u < 1) clk.raf(step); else end(); };
        step();
      });
    },
    // 字都回到原位：同一拍请故事把正文放出来，外壳拆掉
    _gone() { if (!this._back) return; this._back = false; this.fireAct('gone'); this._m.close(this._clk.now()); this._flush(); },

    /* ---------- 答对以后 ---------- */
    _read(v, late) {
      const turn = this._readTurn = (this._readTurn || 0) + 1;
      this._readImage = !!v.image;
      const paras = this.data.reply.length; this._said = v.reply;
      if (!late) this.fireAct('read', Object.assign({ image: v.image, at: v.at, text: v.reply }, v.said ? { said: v.said } : null));
      this._stand = null; const t0 = this._clk.now();
      const buddy = this.data.q.modern && v.kind !== 'story' && !v.over && this.selectComponent('.qs__pet');
      const reserve = buddy && !(buddy.tucked && buddy.tucked());
      const lay = (th, ps) => {
        const f = this._f, r = L.read(reserve ? { ...f, goTop: f.goTop - 132 } : f, v.at, th, this.data.st.over ? this.data.area.top : 0), cut = ps ? L.whole28(ps, r.textMax) : null, more = !!cut, max = cut || r.textMax, story = v.kind === 'story', ink = !story ? null : more || !ps && paras ? [[0, f.w, r.textTop, r.textTop + max]] : ps ? L.inkOf(f, this.data.reply.map((x) => x.t), ps, r.textTop, max, 16.5, 28) : [], at = v.at;   // 能滚的字会动、量不到行的：整块都算挡着
        if (ink && v.image && r.img) ink.push([at.x + r.img.x, at.x + r.img.x + at.w * r.img.k, at.y + r.img.y, at.y + r.img.y + at.h * r.img.k]);   // 写好的那张也算挡着
        const s = reserve ? L.buddy(f) : L.stand(f, Math.min(r.textBottom, r.textTop + max), story, ink);
        const moved = this.data.img && this.data.img.move; if (moved) { this._stand = s; this.setData({ 'img.lag': 0, 'img.move': L.move(r.img), 'img.tow': this.data.img.hold ? L.tow(at, r.img, 0) : '', view: { top: r.textTop, max, more, right: this.data.view.right, show: true } }); return; }
        const img = v.image && r.img ? { id: this._shotId = (this._shotId || 0) + 1, src: v.image, box: `left:${at.x}px;top:${at.y}px;width:${at.w}px;height:${at.h}px`, h: at.h, crop: null, move: '', lag: 0, hold: !!this.data.dice || !!(this.data.q && this.data.q.modern), tow: '' } : null;
        this._stand = s; this._run = null; this.setData({ img, view: { top: r.textTop, max, more, right: f.side, show: !img, retiring: !img && v.kind === 'choice-dot' } }, () => {
          if (!img && !v.over && v.kind === 'choice-dot' && this._ready && this._ph === 'read' && !this.data.img) this._retireKid();
        });
        // 开着掷骰的：图先叠在画布上面装，装好那一刻两样对换，中间没有空的一帧。挪动从对换那一刻起，只补刚才那一两帧，不一下跳过去
        if (img && img.hold) {
          this._run = (ok) => { this._run = null; this._off('img'); const lag = -Math.min(34, Math.round(this._clk.now() - t0)); this.setData({ 'img.lag': lag, 'img.move': L.move(r.img), 'view.show': true, 'view.retiring': ok, 'img.hold': !ok, 'img.tow': ok ? '' : L.tow(at, r.img, lag) }, () => { if (ok) this._swapped(img.id); }); };
          this._later('img', HOLD, () => this._run && this._run(false)); return;
        }
        if (img) this._later('img', 16, /* 摆上、量好才能动，已经晚了一两帧：过渡从那么多毫秒以后接着走，和网页同一刻到同一处 */ () => this.setData({ 'img.lag': -Math.min(200, Math.round(this._clk.now() - t0)), 'img.move': L.move(r.img), 'view.show': true }));
      };
      // 回复刚放进去、还没画出来时量不到：下一帧再量，几次都没有也要把字和按钮放出来。站位照原型把最后一段的 9 像素也算进去；能不能拖按真的字算
      const ask = (n) => this.createSelectorQuery().selectAll('.qs__p').boundingClientRect((a) => {
        if (!this._ready || this._ph !== 'read' || this._readTurn !== turn) return;
        if (!a || !a.length) { if (n) this._later('lay', 16, () => ask(n - 1)); else lay(0); return; }
        const y = a[0].top, ps = a.map((b) => ({ top: b.top - y, height: b.height })), z = ps[ps.length - 1]; lay(z.top + z.height + 9, ps);
      }).exec();
      if (paras) ask(6); else lay(0);
    },
    // 成品图装好了、装不出来。摆上去还不到一帧的，下一帧再动，不然没有过渡
    _swapped(id) {
      const img = this.data.img;
      if (this._ready && img && id === img.id && !img.hold && !this.data.st.over) this._retireKid();
    },
    onPic(e) {
      const { img } = this.data, ok = e.type !== 'error'; const id = e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.shot;
      if (!this._ready || !img || !img.hold || (id != null && +id !== img.id)) return;
      if (this._run) this._later('img', 16, () => this.data.img && this.data.img.id === img.id && this._run && this._run(ok)); else if (ok) this.setData({ 'view.retiring': true, 'img.hold': false, 'img.tow': '' }, () => this._swapped(img.id));
    },
    _fly(v) {
      // 继续的淡出已结束，再释放仍作兜底的题板、题宠。原来的 620ms 飞行动画照走。
      this._later('retire', 300, () => {
        if (this._ph !== 'fly') return;
        this._retireKid();
        const pet = this.selectComponent('.qs__pet');
        if (pet && pet.retireCanvas) pet.retireCanvas();
      });
      if (!v.image || !v.at) return;
      // done 已经发出去了，故事正把那颗小记号摆好、量位置。等到了再飞；一直不给就原地淡掉，不飞去空地方
      const cut = () => ((this.properties.data || {}).stop === 0 || (this._home || {}).whole) && v.at.crop, near = (h) => (cut() ? Object.assign({}, h, { y: h.y - cut().y }) : h);   // 剧情选择只带走写的那一句（网页 echo.js landed）
      const go = (n) => { if (this._ph !== 'fly') return; if (this._home) { this._m.flew(this._clk.now()); this._arm(); this.setData({ 'img.lag': 0, 'img.crop': cut() || null, 'img.move': L.move(L.home(v.at, near(this._home))) }); } else if (n) this._later('fly', 16, () => go(n - 1)); else this.setData({ 'img.lost': true }); };
      if (this.data.dice && this._home) go(0); else this._later('fly', 16, () => go(18));   // 开着掷骰的，落点早就量好了：点下去就起飞
    },

    /* ---------- 往外做的事 ---------- */
    /* ---------- 按下去 ---------- */
    // 手指落下那一刻，题组件先收到，再冒到这里。它接住了、自己没震，就在这里轻震一下；没接住又正在等，整道题暗一下算回应，不再发一次
    _press(q) {
      const now = Date.now(), took = !!q && !!q.took; if (q) q.took = false;
      this._owe = false; if (!this.data.dice) return;
      if (this._btnAt != null && now - this._btnAt < 16) { this._btnAt = null; return; }
      const v = this._m.view();
      if (took) {
        if (!(now - this._feltAt < 16)) { this.fireFeel('touch'); this._owe = true; }
        if (this.properties.reduced && DULL.indexOf(v.kind) >= 0) { this.setData({ nod: 'soft' }); this._later('nod', 160, () => this.setData({ nod: '' })); }
        if (v.ph !== 'judging' || v.kind !== 'sorting') return;     // 分类交了还能接着拉，可是没判以前拉不动：也回应一下
        this._nod(); return;
      }
      if (v.ph === 'judging' || v.ph === 'wrong') { this.fireFeel('touch'); this._nod(); }
    },
    _nod() {
      this._later('nod', NOD, () => { this.setData({ nod: 'up' }); this._later('nod', 240, () => this.setData({ nod: '' })); }); if (this.data.nod !== 'down') this.setData({ nod: 'down' });
    },
    // 外壳自己的按钮：手指落下就震，样子由 hover-class 立刻变，都不等服务器
    onPress(e) {
      if (!this.data.dice) return; const k = ((e.currentTarget || {}).dataset || {}).k; this._btnAt = Date.now();
      if (k === 'next' && !this.data.st.want) { this._nextAt = this._btnAt; this.fireFeel('next'); } else this.fireFeel('press');
    },
    _do(x) {
      if (x.t === 'act') {
        if (this._draft && ['kitaction', 'check', 'side'].includes(x.type)) {
          this._off('draft');
          this._draft.save(null);
          this._draft.keep = null;
          this._draft.sent = true;
        }
        this.fireAct(x.type, x.payload);
      }
      else if (x.t === 'feel') { if (x.name === 'next' && Date.now() - this._nextAt < 1000) this._nextAt = 0; else this.fireFeel(x.name); }   // 按下去已经震过
      else if (x.t === 'hurt') { const q = this._kid(); this.onFeel({ detail: { name: 'wrong', box: q && q.where && q.game ? q.where() : null } }); }
      else if (x.t === 'done') this.fireDone(x.detail);
      else if (x.t === 'skip') this._later(x.t, 0, () => { const q = this._kid(); if (q && q[x.t]) q[x.t](); });
      else if (x.t === 'redo') { if (x.fresh) { KEPT.delete(this._key); this._fresh = this._key; } this._later('redo', 0, () => { const k = this.data.kind; if (k) this.setData({ kind: '' }, () => this._flush()); }); }   // fresh：从头做，上一轮做到哪不要了
      else if (x.t === 'pet' && x.m === 'bad') { this._bad = x; if (this._hurt) this._badNow(); } else if (x.t === 'pet') { this._bad = this._hold = null; this._hurt = false; this._pet(x); }
    },
    _kid() { return this.selectComponent('.qs__kid'); },
    // 站位要的东西由题组件在 settle 里带 box；选字只要知道有几个候选字
    _boxFor(kind) { const d = this.data.q || {}; return this._petBox || (kind === 'spell' ? { H: this._f.h, n: (d.pool || []).length } : null); },
    // 判错的消息可能比东西坏掉早很多（排序捋第一下就问了）。各题的 wait.bad 从坏掉那一刻数；没报坏掉的，从演完数
    _badNow() { const x = this._bad; this._bad = null; this._hurt = false; if (x) this._pet(x); },
    _pet(x, ms) {
      const kind = this.data.kind || this._m.view().kind, c = petOf(kind, this.data.q), p = this.properties, still = p.reduced, ph = () => this._m.view().ph;
      this._off('pet'); const who = () => this.selectComponent('.qs__pet');
      if (x.m === 'gone') { const q = who(); if (q) q.gone(); return; }
      if (x.m === 'good' && kind === 'spell' && this._spellGood && this._spellGood === this._m.view().receipt) return;
      if (x.m === 'good') { this._good(x, kind, c, still); return; }
      this._later('pet', ms == null ? cue.delay(c, still) : ms, () => {
        const q = who(), st = (p.run && p.run.stat) || {}; if (!q || (q.tucked && q.tucked())) return;
        if (['play', 'wrong', 'judging', 'off'].indexOf(ph()) < 0) return;
        if (BOXED.indexOf(kind) >= 0 && !this._petBox) { this._hold = x; return; }   /* 站哪、缩不缩要看题画到多低，等它 settle 带来 */
        const modern = this.data.q.modern;
        const seat = modern ? { ...c, spot: () => ({ ...L.buddy(this._f, kind === 'spell'), slide: { ...c.slide, up: 0, x: 300, ease: 'glide' } }) } : c;
        const a = cue.bad(seat, { pet: p.pet, area: this.data.area, box: this._boxFor(kind), nth: x.nth, hp: st.hp, hintOn: (p.data || {}).hintLeft != null ? p.data.hintLeft : (p.data || {}).hintOn });
        if (!a) return;
        this._tip(a.tip); delete a.tip;
        q.bad(a);
        this._sad = kind === 'order' && !a.tight ? this._clk.now() + (a.hint ? 7000 : 3500) : 0;
      });
    },
    // 一答对它就从边上走进来。站哪要等回复排好（_read 量完放在 _stand）
    _good(x, kind, c, still) {
      const p = this.properties, story = kind === 'story', t0 = this._clk.now(), live = p.modern && !this._m.view().instant;
      const come = () => {
        const q = this.selectComponent('.qs__pet'), s = this._stand; if (this._m.view().ph !== 'read' || (q && q.tucked && q.tucked())) return;   // 收着的不来，按钮也不给它让位
        if (!s || !q) { if (this._clk.now() - t0 < 600 && (q || this.data.pets)) this._later('pet', 16, come); return; }
        if (story) {                                               // 没有对错，不欢呼、不说话：慢慢走来，闻一闻，坐下
          if (s.low) return;
          q.good({ first: false, line: '', by: s.by, right: s.right, bottom: s.bottom, slow: c.slow, late: this._clk.now() - t0 - cue.storyDelay(this.data.reply.length, still), then: { act: 'sniff', ms: c.sniff } });
          return;
        }
        const a = cue.good(c, { pet: p.pet, first: x.first || live && kind === 'spell', stand: s, box: this._petBox });
        a.late = this._clk.now() - t0; a.at = still ? 0 : Math.max(0, a.at - a.late); if (s.low) this.setData({ 'view.right': s.goRight });
        q.good(a); const b = cue.after(c, x.first); if (b && !still) this._later('turn', a.at + b.at, () => { if (this._m.view().ph === 'read' && q.act) q.act(b.act, b.ms); });
      };
      if (live && !still && !story && kind !== 'spell') { this._later('pet', (this.dataset || {}).part === 'q-shell' ? 800 : 540, come); return; }
      if (story) this._later('pet', cue.storyDelay(this.data.reply.length, still), come); else come();
    },

    /* ---------- 题组件和手 ---------- */
    _busy(on) { if (on && !this._held) { const q = this._kid(); this._moves = q && q.moves; this._movedAt = 0; } this._held = !!on; this._poke(); this._m.busy(on, this._clk.now()); this._flush(); },
    // 排序现在发的是 {order}，没包 answer 那一层（API.md 是 {answer}）；两种都认，它改好以后这里可以收回去
    onAnswer(e) {
      const d = e.detail || {}, a = d.answer || d;
      this._hurt = false;
      this._poke();
      this._m.answer(this.data.q && this.data.q.multi === 'one' && a.indexes ? { index: a.indexes[0] } : a, this._clk.now());
      this._flush();
    },
    onStep(e) {
      this._changed();
      if (this.data.modern && this.data.kind === 'spell') this.onReady({ detail: { on: e.detail.n === e.detail.total } });
      if (this.data.modern && 'ready' in e.detail) return this.onReady({ detail: { on: e.detail.ready } });
      this._went = true; this._aim(this._m.view()); this._poke(); this._m.step(e.detail, this._clk.now()); this._flush(); },
    onSettle(e) {
      const v = this._m.view(), at = (e.detail || {}).at;
      if (this.data.q && this.data.q.modern && !this.data.reduced && !v.instant && v.ph === 'right' && v.kind !== 'story' && at && e.detail.seq === v.receipt.seq) {
        if (this._offs.shine) return;
        this._lit = v.receipt;
        this._litShot = e.detail.image ? e.detail : null;
        // 题自己收场用掉的时间也算在半秒里。重进和减弱动态不等。
        const show = () => {
          this.setData({ shine: at });
          this._later('shine', 620, () => {
            this._litShot = null;
            this.setData({ shine: null });
            if (this._m.view().receipt === v.receipt) this._finish(e);
          });
        };
        const wait = 500 - (this._clk.now() - this._rightAt);
        if (wait > 0) this._later('shine', wait, show); else show();
      } else this._finish(e);
    },
    _finish(e) { if ((e.detail || {}).box) this._petBox = e.detail.box; this._m.settle(e.detail, this._clk.now()); this._flush(); if (this._bad) this._badNow(); if (this._hold && this._petBox) { const x = this._hold; this._hold = null; this._pet(x, 0); } },
    onFeel(e) {
      const k = (e.detail || {}).name, kind = this._m.view().kind; this._feltAt = Date.now();
      if (k === 'snap' && (kind === 'choice' || kind === 'choice-dot')) this._changed();
      if (k === 'touch' && this._owe) { this._owe = false; if (!e.detail.pass) return; }   // 落下那一刻外壳替它震过了；竹简落下本来不发，压过第一句那下照震
      if (e.detail && e.detail.quiet) this.triggerEvent('feel', { name: k, quiet: true }); else this.fireFeel(k);   // quiet：排序裂开时震过了，捋到底不再震。「错」也报：故事页从这一刻掉心、抖、让题面暗下去，外壳自己不做，免得做两遍
      if (k === 'right') { if (SHY.indexOf(kind) >= 0) this.setData({ won: true, wonce: true }); if (kind === 'image') { this._later('shut', 500, () => this.setData({ shut: true })); this._off('pet'); this._bad = this._hold = null; const q = this.selectComponent('.qs__pet'); if (q && q.calm) q.calm(); } }   // 又圈对了：垂着头的宠物马上缩回去
      if (k === 'wrong') { if (e.detail.box) this._petBox = e.detail.box; if (this._bad) this._badNow(); else this._hurt = true; }   // 站哪要看题画到多低的题，跟着「错」就把 box 带来：减弱动态时宠物这一刻就站出来，不等演完
    },
    onBusy(e) {
      const on = !!(e.detail || {}).on, q = on && this._sad > this._clk.now() && this._m.view().ph === 'play' ? this.selectComponent('.qs__pet') : null;
      if (q && q.act) { this._sad = 0; q.act('idle', 1500); }        // 又拿起工具来捋了，它就不垂头了，抬起来看着
      if (!on) this._changed();
      this._busy(on);
    },
    /* 手在回复上：是要看、要滑，不收它。这里不能用 catch，手机上会把里面的滑动一起吃掉 */
    onSay() { this._onSay = true; },
    onTouch() { if (this._onSay) { this._onSay = false; return; } this._press(this._kid()); this._poke(); this._m.touch(this._clk.now()); this._flush(); },
    onHint() { if (this._m.view().ask) this._nod(); this._poke(); this._m.hint(this._clk.now()); this._flush(); },
    // 竹简、排序没交上时手已经收回去：按一下它们自己的读屏按钮，从头演一遍，发出来的还是原来那份（状态机会比对）。按了没动静就由外壳直接再交
    onRetry() {
      if (this.data.dice) { if (this._offs.again || this.data.st.re) { this._nod(); return; } this._re = true; }
      const v = this._m.view(), q = this._kid(), f = v.again && q && AGAIN[v.kind]; let ok = false;
      const send = () => { if (this._m.view().ph === 'off') { this._m.retry(this._clk.now()); this._flush(); } };
      if (f && !this.data.modern) ok = f(q, v.again); if (ok) this._later('again', 600, send); else send();
    },
    onRoll(e) { const d = e.detail || {}, v = this.data.view, end = d.scrollTop + v.max >= d.scrollHeight - 2; if (v.more && end !== !!v.end) this.setData({ 'view.end': end }); },
    onAgain() { this._m.again(this._clk.now()); this._flush(); },
    // 多选、证据表：选好了题组件报 ready {on, label}，这里出按钮；按了叫它的 submit()
    onReady(e) {
      this._changed();
      const d = e.detail || {}, go = d.on ? d.label || '提交' : '';
      if (this.data.q && this.data.q.modern) {
        if (this._ph === 'off' || !!go === !!this.data.go) return;
        this.setData({ go: d.on ? '确认' : '' });
        return;
      }
      if (this.data.dice && (this._going || this._goNext != null)) { this._goNext = go; return; }   // 交出去了：按钮留着，按下的样子，等在它身上
      if (go !== this.data.go) this.setData({ go });
    },
    onGo() {
      if (this.data.q && this.data.q.modern && (!this.data.go || this._ph !== 'play' || this._moving())) {
        if (!this.data.go && this._ph === 'play' && !this._moving()) {
          const q = this._kid();
          if (q && q.nudge) q.nudge();
        }
        return;
      }
      if (this.data.goWait) { this._nod(); return; }
      const q = this._kid(); this._poke(); this._going = true; if (q && q.submit) q.submit(); this._going = false; if (this._goNext != null) this._flush();
    },
    onNext() { if (this.data.st.want) this._nod(); this._m.next(this._clk.now()); this._flush(); },
    onClose() { this.fireAct('close'); },
    // 底下没地方说话时，那条线索放在「提示」旁边，七秒后自己走。照原型 kinds/order/pet.js 的 .od-tip
    _tip(on) { this._off('tip'); if (!on) { if (this.data.tip) this.setData({ tip: '' }); return; } this.setData({ tip: SAY.hint[0], tipPx: 14 * readBig(), tipIn: false }, () => this._later('tip', 30, () => { this.setData({ tipIn: true }); this._later('tip', 7000, () => this.setData({ tip: '' })); })); },
    onTip() { this._tip(false); this.onHint(); },
    onPetAct(e) { if ((e.detail || {}).type === 'pet.hint') this.onHint(); },
    /* 圆形句号整屏翻色：胶囊和时间跟着换。dark = 这时的底是深的，字用白。bg 是空 = 收尾了，底还给故事，返回按钮的圆底也回来 */
    onTone(e) { const t = e.detail || {}; if (this._m.view().over) return; this._toned = true; this._bar(!!t.dark); this.setData({ ink: t.bg === '' ? '' : t.ink || '', under: t.bg || '' }); },
    _toneBack() { if (this._toned) { this._toned = false; this.setData({ ink: '', under: '' }); this._bar(!palette(this.properties.look, this.properties.pal).lt); } },
    // 和页面自己换色那一次同一种写法（play-look.js _syncStatusBar）：不带 animation。没换成就再试一次
    _bar(dark, again) { this._dark = dark; if (typeof wx.setNavigationBarColor === 'function') wx.setNavigationBarColor({ frontColor: dark ? '#ffffff' : '#000000', backgroundColor: dark ? '#000000' : '#ffffff', fail: () => { if (!again) setTimeout(() => { if (this._dark === dark) this._bar(dark, true); }, 300); } }); },   /* ds-ok 微信 API 只收这两个字面色 */
    noop() {},
  },
});
