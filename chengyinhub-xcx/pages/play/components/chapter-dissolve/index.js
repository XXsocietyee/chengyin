// 章末溶解层:原型 mp.html dissolveText 的底色幕(.chveil)+ 本外观的粒子。时刻全由 utils/chapter-dissolve.js 的 plan 给出(已经过慢放)。
// 只用 transition(keyframes 有只减不增的棘轮):is-pre 起点 → is-on 粒子散开、幕升起 → is-fade 粒子淡尽 → is-off 揭幕。
Component({
  data: { phase: '', kind: '', rm: false, dots: [], vs: '' },
  lifetimes: { detached() { this._clear(); } },
  methods: {
    _clear() { clearTimeout(this._t0); clearTimeout(this._t1); clearTimeout(this._t2); },
    /** 盖上:p = plan(…)。 */
    play(p) {
      this._clear();
      this._liftMs = p.lift;
      this.setData({ phase: 'is-pre', kind: p.kind || '', rm: !!p.reduced, dots: p.dots || [],
        vs: '--vm:' + p.veilMs + 'ms;--vd:' + p.veilDelay + 'ms;--di:' + p.dotIn + 'ms;--do:' + p.dotOut + 'ms;--lift:' + p.lift + 'ms' });
      this._t0 = setTimeout(() => this.setData({ phase: 'is-on' }), p.pre);
      if (p.dots && p.dots.length) this._t1 = setTimeout(() => this.setData({ phase: 'is-on is-fade' }), p.fadeAt);
    },
    /** 揭幕:新一章已经铺在幕下(或章节门已盖在上面)。 */
    lift(done) {
      this._clear();
      const end = () => { this.setData({ phase: '', dots: [] }); if (typeof done === 'function') done(); };
      if (!this.data.phase) { end(); return; }
      this.setData({ phase: 'is-off' });
      this._t2 = setTimeout(end, this._liftMs || 0);
    },
  },
});
