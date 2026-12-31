// 主题画面风格的转场层（pages/play/utils/theme-look.js 的 TRANSITIONS）。
// 全部是两段式：盖上 → 在完全盖住的那一刻换内容（run 的回调）→ 揭开。
// 只用 CSS transition（仓库 keyframes 有只减不增的棘轮）：is-pre 起点 → is-in 盖住 → is-out 揭开后的终点。
// 减动效时不出盖布 / 翻页,只做一次短的淡入淡出(rm)。
// 业主定「和 HTML 一样」优先于 2026-11-21 的 350ms 上限。盖上 560 / 揭开 660 是压进 350 之前那一档
// (整段约 1.25s):光圈、翻页、百叶、风刮、故障各自走完,而不是一起闪一下。
// PRE 只留一帧,让 is-pre 的起点先落地,再开始过渡。错峰延迟加在各自动画上,总和不超过 COVER / REVEAL。
const PRE_MS = 40;
const COVER_MS = 560;
const REVEAL_MS = 660;
// 2026-12-10 业主「纸本要有翻页的感觉,天气和星空可以渐隐渐现」:按转场各自的盖上 / 揭开时长(其余仍走上面一档)。
//   page = 纸页 0.3s 落下盖住 → 换内容 → 从右缘掀起、绕左侧书脊翻过去 0.7s;fade = 世界层和内容一起 0.45s 淡出、0.6s 淡回(原型换屏 .chveil / fadeIn .6s)。
//   减弱动态:不翻、不飞,只做一次短的淡入淡出(rm)。
const DUR = { page: [300, 700], fade: [450, 600], rm: [200, 240] };
// 慢放钩子 getApp().globalData.motionScale(MOTION-POP 车道),线上恒为 1;CSS 时长同乘(--ms)
const motionK = () => { let k = 1; try { k = Number(getApp().globalData.motionScale); } catch (e) {} return k > 0 && k <= 50 ? k : 1; };

// 像素块的出现顺序：固定伪随机，避免每次 setData 都重排。延迟铺在盖上 / 揭开的窗口里,不超出上面两段。
const TILES = Array.from({ length: 48 }, (_, i) => ({ k: i, d: Math.round((i * 37) % 48 * 8) }));
const SLATS = Array.from({ length: 8 }, (_, i) => ({ k: i, d: i * 32 }));
const BANDS = Array.from({ length: 6 }, (_, i) => ({ k: i, d: ((i * 5) % 6) * 40 }));

Component({
  properties: {
    kind: { type: String, value: 'IRIS' },
    reducedMotion: { type: Boolean, value: false },
    tex: { type: String, value: '' },   // 纸本翻页:纸页正反面用阅读面同一张纸纹(页面的 worldBg)
  },
  data: { phase: '', k: 'iris', ms: '', tiles: TILES, slats: SLATS, bands: BANDS },
  lifetimes: {
    detached() { this._clear(); },
  },
  methods: {
    _clear() { clearTimeout(this._t0); clearTimeout(this._t1); clearTimeout(this._t2); },
    /** 盖上 → swap() → 揭开。重复调用时上一轮的回调立即执行，不丢换内容这一步。 */
    run(swap) {
      const go = typeof swap === 'function' ? swap : () => {};
      // 上一轮换内容失败时仍让它按时揭幕。新一轮接手后再撤旧定时器。
      if (this._pending) { const prev = this._pending; this._pending = null; prev(); }
      this._clear();
      this._pending = go;
      const k = this.properties.reducedMotion ? 'rm' : String(this.properties.kind || 'IRIS').toLowerCase();
      const d = DUR[k] || [COVER_MS, REVEAL_MS], m = motionK();
      this.setData({ phase: 'is-pre', k, ms: m === 1 ? '' : '--ms:' + m + ';' });
      this._t0 = setTimeout(() => this.setData({ phase: 'is-in' }), PRE_MS * m);
      this._t1 = setTimeout(() => {
        const fn = this._pending; this._pending = null;
        try { if (fn) fn(); } finally {
          if (!this._pending) {
            this.setData({ phase: 'is-out' });
            this._t2 = setTimeout(() => this.setData({ phase: '' }), d[1] * m);
          }
        }
      }, (PRE_MS + d[0]) * m);
    },
    noop() {},
  },
});
