// 主题画面风格的转场层（pages/play/utils/theme-look.js 的 TRANSITIONS）。
// 全部是两段式：盖上 → 在完全盖住的那一刻换内容（run 的回调）→ 揭开。
// 只用 CSS transition（仓库 keyframes 有只减不增的棘轮）：is-pre 起点 → is-in 盖住 → is-out 揭开后的终点。
// 减动效时直接换内容，不出这一层。
// 业主定「和 HTML 一样」优先于 2026-11-21 的 350ms 上限。盖上 560 / 揭开 660 是压进 350 之前那一档
// (整段约 1.25s):光圈、翻页、百叶、风刮、故障各自走完,而不是一起闪一下。
// PRE 只留一帧,让 is-pre 的起点先落地,再开始过渡。错峰延迟加在各自动画上,总和不超过 COVER / REVEAL。
const PRE_MS = 40;
const COVER_MS = 560;
const REVEAL_MS = 660;

// 像素块的出现顺序：固定伪随机，避免每次 setData 都重排。延迟铺在盖上 / 揭开的窗口里,不超出上面两段。
const TILES = Array.from({ length: 48 }, (_, i) => ({ k: i, d: Math.round((i * 37) % 48 * 8) }));
const SLATS = Array.from({ length: 8 }, (_, i) => ({ k: i, d: i * 32 }));
const BANDS = Array.from({ length: 6 }, (_, i) => ({ k: i, d: ((i * 5) % 6) * 40 }));

Component({
  properties: {
    kind: { type: String, value: 'IRIS' },
    reducedMotion: { type: Boolean, value: false },
  },
  data: { phase: '', k: 'iris', tiles: TILES, slats: SLATS, bands: BANDS },
  lifetimes: {
    detached() { this._clear(); },
  },
  methods: {
    _clear() { clearTimeout(this._t0); clearTimeout(this._t1); clearTimeout(this._t2); },
    /** 盖上 → swap() → 揭开。重复调用时上一轮的回调立即执行，不丢换内容这一步。 */
    run(swap) {
      const go = typeof swap === 'function' ? swap : () => {};
      if (this.properties.reducedMotion) { go(); return; }
      if (this._pending) { this._clear(); const prev = this._pending; this._pending = null; prev(); }
      this._pending = go;
      this.setData({ phase: 'is-pre', k: String(this.properties.kind || 'IRIS').toLowerCase() });
      this._t0 = setTimeout(() => this.setData({ phase: 'is-in' }), PRE_MS);
      this._t1 = setTimeout(() => {
        const fn = this._pending; this._pending = null;
        if (fn) fn();
        this.setData({ phase: 'is-out' });
        this._t2 = setTimeout(() => this.setData({ phase: '' }), REVEAL_MS);
      }, PRE_MS + COVER_MS);
    },
    noop() {},
  },
});
