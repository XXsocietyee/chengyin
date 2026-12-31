'use strict';
// 用法见 docs/delivery/dice-run/proto-pop.md
const reducedMotionBehavior = require('../../behaviors/reduced-motion.js');
const { motionScale } = require('../../utils/motion-scale.js');
const { tearUrl, rough, lookKind, lookPal, isDice } = require('./deckle.js');
const { pressOrigin, openCmd, closeCmd, pressOriginBehavior } = require('./origin.js');

const OUT_MS = 250;
const IN_FALLBACK_MS = 400;

function clearTimers(vm) {
  if (vm._outTimer) clearTimeout(vm._outTimer);
  if (vm._inTimer) clearTimeout(vm._inTimer);
  vm._outTimer = vm._inTimer = null;
}

Component({
  behaviors: [reducedMotionBehavior, pressOriginBehavior],
  options: { multipleSlots: false },
  properties: {
    show: { type: Boolean, value: false },
    look: { type: String, value: '' },
    kicker: { type: String, value: '' },
    title: { type: String, value: '' },
    body: { type: String, value: '' },
    acts: { type: null, value: [] }, // 路径更新可能传来类数组
    closable: { type: Boolean, value: true },
    list: { type: Boolean, value: false },
    modal: { type: Boolean, value: false },
    origin: { type: Object, value: null },
    backGuard: { type: Boolean, value: true },
    hosted: { type: Boolean, value: false },
  },
  data: { _on: false, _in: false, _out: false, _ms: 1, _cmd: '', _kind: 'base', _pal: 'default', _tear: '', _rough: [], _acts: [], _has: false },
  observers: {
    acts(v) { const a = Array.isArray(v) ? v : Object.values(v || {}); this.setData({ _acts: a, _has: a.length > 0 }); },

    show(v) { if (!this._attached || !!v === !!this._shown) return; this._shown = !!v; if (v) this._open(); else this._close(); },
    look(v) { this.setData({ _kind: lookKind(v), _pal: lookPal(v), _dice: isDice(v) }); },
  },
  lifetimes: {
    attached() { this._attached = true; this._shown = !!this.data.show; if (this.data.show) this._open(); },
    detached() { this._attached = false; this._shown = false; this._seq = (this._seq || 0) + 1; clearTimers(this); },
  },
  methods: {
    noop() {},
    _open() {
      clearTimers(this);
      const seq = this._seq = (this._seq || 0) + 1;
      // Skyline 和减弱动态不跑形变，首笔就显示整张卡。测量只为补纸边。
      const direct = !!(this.data.hosted || this.data._sky || this.data.reducedMotion);
      const kind = lookKind(this.data.look);
      const acts = this.data._acts || [];
      const seed = this._seed || (this._seed = 1 + Math.floor(Math.random() * 1e9));
      this.setData({ _on: true, _in: direct, _out: false, _cmd: '', _tear: '', _ms: motionScale(), _kind: kind, _pal: lookPal(this.data.look), _dice: isDice(this.data.look), _rough: kind === 'paper' ? acts.map((a, i) => rough(seed + i + 1)) : [] }, () => {
        if (seq !== this._seq || !this.data._on || this.data._out || (direct && kind !== 'paper')) return;
        const from = !direct && (this.data.origin || pressOrigin(this));
        const show = (r) => {
          if (seq !== this._seq || !this.data._on || this.data._out) return;
          if (direct) {
            if (r && r.width) this.setData({ _tear: tearUrl(r.width, r.height, seed) });
            return;
          }
          if (this.data._in) return;
          if (this._inTimer) { clearTimeout(this._inTimer); this._inTimer = null; }
          this.setData({ _in: true, _cmd: openCmd(seq, from), _tear: kind === 'paper' && r && r.width ? tearUrl(r.width, r.height, seed) : '' });
        };
        if (!direct) this._inTimer = setTimeout(() => { this._inTimer = null; show(null); }, IN_FALLBACK_MS * (this.data._ms || 1));
        this.createSelectorQuery().select('.pp').boundingClientRect(show).exec();
      });
    },
    _close() {
      if (!this.data._on || this._outTimer) return;
      const seq = this._seq;
      this.setData({ _in: false, _out: true, _cmd: closeCmd(seq) });
      if (this.data.reducedMotion) { this.setData({ _on: false, _out: false }); return; }
      this._outTimer = setTimeout(() => { this._outTimer = null; if (seq === this._seq && !this.data.show) this.setData({ _on: false, _out: false }); }, OUT_MS * this.data._ms);
    },

    onMask(e) { if (this.data.modal || (e && e.target && e.target.id !== 'ppMask')) return; this.triggerEvent('close', {}); },
    onBack() { this.triggerEvent('close', { back: true }); },
    onX() { this.triggerEvent('close', {}); },
    onAct(e) {
      const i = Number(e.currentTarget.dataset.i);
      const a = (this.data._acts || [])[i];
      if (!a || a.disabled) return;
      this.triggerEvent('action', { value: a.value, index: i });
    },
  },
});
