/* v13 通关勋章页。order = 当前从前到后的勋章下标;poses 由 order 与拖动量算出。
   统计数字进场时从 0 数上去(减少动效时直接给终值)。 */
const POSE = [{ y: 0, s: 1, b: 1, o: 1 }, { y: -18, s: 0.86, b: 0.6, o: 1 }, { y: -32, s: 0.74, b: 0.4, o: 1 }, { y: -42, s: 0.66, b: 0.3, o: 1 }, { y: -42, s: 0.66, b: 0.3, o: 0 }];
const SPARKS = [[60, 160, 14, 0], [310, 180, 20, 0.6], [80, 300, 10, 1.1], [300, 300, 12, 0.3], [200, 110, 16, 0.9], [130, 240, 8, 1.5]];

function poseStyle(depth, n) {
  if (depth === 0) return 'z-index:' + (n + 1) + ';transform:translate(0,0) rotate(0deg);';
  const p = POSE[Math.min(depth, POSE.length - 1)];
  return 'z-index:' + (n - depth) + ';opacity:' + p.o + ';filter:brightness(' + p.b + ');transform:translate(0,' + p.y + 'px) scale(' + p.s + ');';
}

/* 数字从 0 数到终值;「2:46:12」这种时长按秒数,「5/5」只数分子,其余按小数位数 */
function frame(v, k) {
  const s = String(v);
  let m = s.match(/^(\d+):(\d{2}):(\d{2})$/);
  if (m) { const t = Math.round((+m[1] * 3600 + +m[2] * 60 + +m[3]) * k); return Math.floor(t / 3600) + ':' + String(Math.floor(t / 60) % 60).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0'); }
  m = s.match(/^(\d+):(\d{2})$/);
  if (m) { const t = Math.round((+m[1] * 60 + +m[2]) * k); return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); }
  m = s.match(/^(\d+)\/(\d+)$/);
  if (m) return Math.round(+m[1] * k) + '/' + m[2];
  m = s.match(/^(\d+)(\.(\d+))?$/);
  if (m) { const d = m[3] ? m[3].length : 0; return (+s * k).toFixed(d); }
  return s;
}

Component({
  options: { styleIsolation: 'isolated' },
  properties: {
    show: { type: Boolean, value: false },
    items: { type: null, value: [] }, /* #298/#314 */
    title: { type: String, value: '' },
    sub: { type: String, value: '' },
    stats: { type: null, value: [] }, /* #298/#314 */
    record: { type: null, value: null },
    primaryText: { type: String, value: '分享战报' },
    secondaryText: { type: String, value: '查看记录' },
    backTop: { type: Number, value: 48 },
    reducedMotion: { type: Boolean, value: false },
  },
  data: { on: false, dropped: false, idleRest: false, order: [], poses: [], shown: [], sparks: [] },
  observers: {
    'items, stats'(i, s) { Array.isArray(i) && Array.isArray(s) || this.setData({ items: Object.values(i || {}), stats: Object.values(s || {}) }); },
    'show, items'(show, list) {
      this._clearMotion();
      if (!show) { this.setData({ on: false }); return; }
      this._order = Object.values(list || {}).map((_, i) => i);
      this._paint();
      this.setData({
        on: false, dropped: !!this.data.reducedMotion, shown: [],
        sparks: SPARKS.map((s) => 'left:' + (s[0] / 390 * 100).toFixed(1) + '%;top:' + (s[1] * 750 / 390).toFixed(0) + 'rpx;width:' + (s[2] * 750 / 390).toFixed(0) + 'rpx;height:' + (s[2] * 750 / 390).toFixed(0) + 'rpx;animation-delay:' + s[3] + 's;'),
      });
      this._dropTimer = setTimeout(() => { if (!this._gone && this.data.show) this.setData({ dropped: true }); }, 40);
      // 2026-11-21 阅读面提速:原 500 + 每枚 300ms(3 枚 = 1.4s 才出字和按钮),现 180 + 每枚 40ms、封顶 600;点一下立即落定(onTap)
      const wait = this.data.reducedMotion ? 0 : Math.min(600, 180 + (list || []).length * 40);
      this._onTimer = setTimeout(() => { if (this._gone || !this.data.show) return; this.setData({ on: true }); this._countUp(); this.onIdleWake(); }, wait);
    },
  },
  lifetimes: {
    attached() { if (this.renderer === 'skyline') this.setData({ _sky: true }); },   // Skyline:返回钮 ‹ 换居中 92% 填色(index.wxss .md__back.is-sky)
    detached() { this._gone = true; this._clearMotion(); },
  },
  // r17-L07(c5 P1-5):落勋章 / 读数滚动途中切后台 = 直接落定终态,不在后台继续跑计时。官方自定义组件 pageLifetimes(developers.weixin.qq.com/miniprogram/dev/framework/custom-component/lifetimes.html)
  pageLifetimes: {
    hide() { clearTimeout(this._idleT); this._idleT = null; if (!this.data.idleRest) this.setData({ idleRest: true }); if (!this._gone && this.data.show && (this._onTimer || this._dropTimer || this._countTimer)) this._settle(); },
    show() { if (!this._gone && this.data.show) this.onIdleWake(); },
  },
  methods: {
    noop() {},
    onIdleWake() {
      clearTimeout(this._idleT);
      if (this.data.idleRest) this.setData({ idleRest: false });
      this._idleT = setTimeout(() => { this._idleT = null; if (!this._gone && !this.data.idleRest) this.setData({ idleRest: true }); }, 12000);
    },
    _clearMotion() {
      clearTimeout(this._idleT); this._idleT = null;
      clearTimeout(this._onTimer); this._onTimer = 0;
      clearTimeout(this._dropTimer); this._dropTimer = 0;
      clearInterval(this._countTimer); this._countTimer = 0;
    },
    _paint() {
      const order = this._order || [];
      const poses = [];
      order.forEach((idx, depth) => { poses[idx] = poseStyle(depth, order.length); });
      this.setData({ order: order.slice(), poses });
    },
    _next() {
      const order = this._order || [];
      if (order.length < 2) return this._paint();
      order.push(order.shift());
      this._paint();
    },
    _prev() {
      const order = this._order || [];
      if (order.length < 2) return;
      order.unshift(order.pop());
      this._paint();
    },
    _countUp() {
      clearInterval(this._countTimer);
      const stats = this.data.stats || [];
      if (this.data.reducedMotion || !stats.length) { this.setData({ shown: stats.map((s) => String(s.v)) }); return; }
      const t0 = Date.now(), dur = 600;   // 原 1400
      this._countTimer = setInterval(() => {
        if (this._gone || !this.data.show) { clearInterval(this._countTimer); this._countTimer = 0; return; }
        const k0 = Math.min(1, (Date.now() - t0) / dur), k = k0 < 0.5 ? 2 * k0 * k0 : 1 - Math.pow(-2 * k0 + 2, 2) / 2;
        this.setData({ shown: stats.map((s) => frame(s.v, k)) });
        if (k0 >= 1) { clearInterval(this._countTimer); this._countTimer = 0; }
      }, 40);
    },
    onTap() {
      if (!this.data.on) { this._settle(); return; }   // 勋章还在落 / 字还没出:点一下直接落定,不切下一枚
      this._next();
    },
    /** 点一下即走完:勋章落位、文字与按钮出现、读数直接给终值。 */
    _settle() {
      clearTimeout(this._onTimer); clearTimeout(this._dropTimer); clearInterval(this._countTimer);
      this.setData({ dropped: true, on: true, shown: (this.data.stats || []).map((s) => String(s.v)) });
    },
    /* 2026-12-07 业主规则「按钮,不要滑动」:勋章堆不再左右拖,两侧 上一枚 / 下一枚 两颗按钮 */
    onPrev() { if (!this.data.on) { this._settle(); return; } this._prev(); },
    onNext() { if (!this.data.on) { this._settle(); return; } this._next(); },
    onClose() { this.triggerEvent('close'); },
    onPrimary() { this.triggerEvent('primary'); },
    onSecondary() { this.triggerEvent('secondary'); },
  },
});
