// 正文里的骰子：路上那一掷的入口、掷完的点数、最后一章尽头的入口。只做接线，规则在 model.js，画法在 draw.js。
const base = require('../../core/base-behavior.js');
const { petLine } = require('../../core/pet.js');
const draw = require('./draw.js');
const M = require('./model.js');

const RATIOS = Array.from({ length: 21 }, (_, i) => i / 20);

Component({
  behaviors: [base],
  properties: {
    run: { type: null, value: null },
    data: { type: null, value: null },
  },
  data: { v: null, rot: 0, rotMs: 0, way: M.rolled(0), grown: true },
  lifetimes: {
    attached() { this._live = true; this._hint = { on: null, last: null }; this._sync(); },
    ready() { this._ready = true; this._watch(); },
    detached() { this._live = false; this._unwatch(); clearTimeout(this._hintT); clearTimeout(this._doneT); clearTimeout(this._growT); clearTimeout(this._seenT); },
  },
  pageLifetimes: {
    hide() { this._hidden = true; this._unwatch(); this._seeDie(false); },
    show() { this._hidden = false; if (this._live && this._ready) this._watch(true); },
  },
  observers: {
    'show, look, pal, pet, reduced, data'() { if (this._live) this._sync(); },
  },
  methods: {
    _sync() {
      const d = M.norm(this.data.data);
      const { look, pal, pet, reduced } = this.data;
      const was = this._state;
      if (M.unlocks(was, d.state) || d.state === 'done') this._lock = false;
      const slot = this.data.show ? M.slotOf(d, this._lock) : '';
      const face = slot ? draw.face(look, pal, slot === 'done' ? d.die : null, d.kind === 'end') : null;
      const out = this.data.show ? M.outcome(d, was === 'idle' || was === 'opening', reduced) : null;
      if (this.data.show) this._state = d.state;
      const text = petLine(d.text, pet);
      const v = !this.data.show || (d.kind === 'end' && !slot) ? null : {
        kind: d.kind, slot, lone: d.kind === 'mid' && (d.lone || !d.text), text: slot ? M.dropStop(text) : text, ...M.layout(text, !!slot),
        bg: face ? face.bg : '', ink: face ? face.num : '',
        num: slot === 'done' ? draw.value(d.die) : null,
        review: d.kind === 'end' && slot === 'done' && !!this.data.data.review,
        say: slot === 'done' ? draw.label(d.die) : petLine(d.ask, pet) || (d.kind === 'end' ? '掷最后一次' : '掷骰子'),
        miss: out && out.miss ? petLine(out.miss, pet).split('\n').map((t, k) => ({ k, t })) : [],
        still: reduced,
      };
      const first = !!out && !this._told;
      if (!out) { this._told = false; clearTimeout(this._doneT); clearTimeout(this._growT); }
      const calm = slot !== 'idle' || reduced;
      this.setData({
        v,
        way: reduced && d.kind === 'end' ? M.rolled(1) : this.data.way,
        rot: calm ? 0 : this.data.rot,
        rotMs: calm ? 0 : this.data.rotMs,
        grown: first && out.grow ? false : out ? this.data.grown : true,
      });
      if (first) this._tell(out);
      const key = v ? v.kind + (slot ? 1 : 0) : '';
      if (key !== this._key) { this._key = key; if (this._ready) this._watch(); }
      this._plan();
    },
    _tell(out) {
      this._told = true;
      if (out.side) this.fireAct('side-ready');
      if (!out.wait) { this.fireDone({ kind: this.data.v.kind }); return; }
      this._growT = setTimeout(() => this.setData({ grown: true }), 32);   // 先落一帧藏着的样子，过渡才起得来
      this._doneT = setTimeout(() => this.fireDone({ kind: this.data.v.kind }), 32 + out.wait);
    },

    /* ---------- 看得见没有 ---------- */
    _watch(again) {
      this._unwatch();
      const v = this.data.v;
      if (this._hidden || !v || !v.slot) return;
      // disconnect 前排队的回调也可能晚到，不能留住旧组件、重启示范。
      const eye = this._eye = { owner: this };
      if (again) this._hint.on = null;
      if (v.kind === 'end') {
        const io = this.createIntersectionObserver({ thresholds: RATIOS });
        io.relativeToViewport().observe('.sd-end__run', (r) => eye.owner?._roll(r.intersectionRatio));
        this._ios = [io];
        return;
      }
      const near = this.createIntersectionObserver({ thresholds: [0, 1] });
      near.relativeToViewport({ top: -130, bottom: -220 }).observe('.sd__die', (r) => { if (r.intersectionRatio > 0.98) eye.owner?._seen(); });
      const any = this.createIntersectionObserver({ thresholds: [0, 1] });
      any.relativeToViewport().observe('.sd__die', (r) => eye.owner?._seeDie(r.intersectionRatio > 0.98));
      this._ios = [near, any];
    },
    _unwatch() {
      if (this._eye) this._eye.owner = null;
      this._eye = null;
      (this._ios || []).forEach((io) => io.disconnect()); this._ios = null;
    },
    _seen() {
      if (this._told1 || !this.data.v || this.data.v.slot !== 'idle') return;
      this._told1 = true;
      // 网页 run.js:54：露出来以后再等 700 毫秒，还在、还没掷才说
      this._seenT = setTimeout(() => { if (this._live && this.data.v && this.data.v.slot === 'idle') this.fireAct('mid-seen'); }, M.SEEN);
    },
    _seeDie(on) {
      const h = this._hint;
      if (!h || on === (h.on !== null)) return;
      h.on = on ? Date.now() : null;
      this._plan();
    },
    _roll(p) {
      if (!this._live) return;
      if (!this.data.reduced) this.setData({ way: M.rolled(p) });
      this._seeDie(p > 0.98);
    },

    /* ---------- 示范 ---------- */
    _plan() {
      clearTimeout(this._hintT);
      const v = this.data.v;
      const at = M.hintAt(this._hint, v ? v.slot : '', this.data.reduced);
      if (at === null) { if (this.data.rot) this.setData({ rot: 0, rotMs: 0 }); return; }
      this._hintT = setTimeout(() => this._wag(0), Math.max(0, at - Date.now()));
    },
    _wag(i) {
      const k = M.HINT.steps[i];
      if (!k) { this._hint.last = Date.now(); this._plan(); return; }
      this.setData({ rot: k[0], rotMs: k[1] });
      this._hintT = setTimeout(() => this._wag(i + 1), k[1]);
    },
    onTouch() {
      this._hint.last = Date.now();
      if (this.data.rot) this.setData({ rot: 0, rotMs: 120 });
      this._plan();
    },

    /* ---------- 点 ---------- */
    onOpen() {
      if (this.data.v && this.data.v.review) {
        if (this._lock) return;
        this._lock = true;
        this.fireFeel('press');
        this.fireAct('book');
        return;
      }
      this._open();
    },
    /* 滑到底停稳时由页面调，和点一下一样，只认一次 */
    arrive() { if (this.data.v && this.data.v.kind === 'end') this._open(); },
    _open() {
      const v = this.data.v;
      if (!v || v.slot !== 'idle' || this._lock) return;
      this._lock = true;
      this.fireFeel('press');
      clearTimeout(this._hintT);
      this.setData({ 'v.slot': 'busy', rot: 0, rotMs: 0 });
      this.createSelectorQuery().select('.sd__die').boundingClientRect((r) => {
        if (!this._live) return;
        this.fireAct('open-roll', { kind: v.kind, from: r && r.width ? { x: r.left, y: r.top, w: r.width } : null });
      }).exec();
    },
  },
});
