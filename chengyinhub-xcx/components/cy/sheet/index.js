const reducedMotionBehavior = require('../../../behaviors/reduced-motion.js');
const exitMotion = require('../../../behaviors/exit-motion.js');
const morphEntrance = require('../../../behaviors/morph-entrance.js');
const sheetDepth = require('../../../behaviors/sheet-depth.js');
const { contentFit, popupRelations } = require('../../../behaviors/content-fit.js');
const { resolveMenuChrome, cachedWindowInfo } = require('../../../utils/nav-safe-area.js');
const { withNativeBackGuard, onBackGuardLeave } = require('../../../utils/native-back-guard.js');
const { haptic } = require('../../../utils/motion.js');
const app = getApp();
// 拖拽、弹簧、分页和返回约定见 docs/delivery/dice-run/cy-sheet.md。


const DISMISS_FALLBACK_MS = 400; // 宿主没接这次关闭时,多久把落下去的面板拉回来
const DRAG_OUT_EXIT_MS = 360;    // 甩关的临界阻尼弹簧落到屏外要的时长(k260 临界:~350ms 落进 1% 以内)
const SPRING_SAFETY_MS = 1500;   // 视图层没回报停稳(旧基础库 / WXS 异常)时,多久强制摘掉进场类
/* 2026-10-23 业主定:按档位定速。退场计时器是 wxss 里 --cy-motion-sheet-*-out 的 JS 镜像
 * (peek 200 / half 250 / full 280),sheet-motion-levels 契约从 tokens 反解比对。 */
const LEVEL_EXIT_MS = { peek: 200, half: 250, full: 280 };
const LEVEL_RATIO = { peek: 0.30, half: 0.60 };


function onNativeBack(vm) {
  if (vm.data._closing) return;
  if (vm.data.variant === 'full' && vm.data.canBack) { vm.onBack(); return; }
  if (vm.data.dirty) { vm.triggerEvent('requestclose', { reason: 'back' }); return; }
  const hasClose = vm.data.closable && (vm.data.title || vm.data.navTitle || vm.data.variant === 'full');
  if (vm.data.maskClosable || hasClose) vm._requestClose('back');
}

Component(withNativeBackGuard({
  options: { multipleSlots: true },
  behaviors: [reducedMotionBehavior, exitMotion(250), morphEntrance({ shellSelector: '.sh__panel' }), sheetDepth, contentFit],
  /* 高度跟内容走(behaviors/content-fit.js):弹层里的 cy-tabs 切换时自己通知,cy-pane 负责内容滑入 */
  relations: popupRelations(),
  properties: {
    // G-2:页面已有自己的 page-container 覆盖这个弹层时传 false 让位(一页只能有一个容器)
    backGuard: { type: Boolean, value: true },
    // 叠层景深由 behaviors/sheet-depth.js 按打开顺序自动算(_under);stacked 只留给旧调用显式指定
    stacked: { type: Boolean, value: false },
    // 嵌在另一层弹层面板里的弹层(如 scene 组件内的半屏表单)传 true:不进叠层登记,否则外层被压暗并 pointer-events:none,连同里面这层一起点不动
    noDepth: { type: Boolean, value: false },
    closeIcon: {type:String,value:'close-sm'},
    closeIconSize: {type:Number,value:44},
    show:         { type: Boolean, value: false },
    title:        { type: String,  value: '' },   // 头部标题(可选)
    handle:       { type: Boolean, value: false }, // 顶部拖拽抓手(仅 bottom)
    closable:     { type: Boolean, value: true },  // 有 title 时头部 × 关闭
    maskClosable: { type: Boolean, value: true },  // 点遮罩关闭(sheet 默认可)

    inset: { type: Boolean, value: false }, // 仅短提示/短操作菜单留左右和底部边距
    variant:  { type: String,  value: 'bottom' }, // bottom | full
    /* navTitle:full 变体的可选标题；未传时复用 title，避免标题层级重复。 */
    navTitle: { type: String,  value: '' },
    canBack: { type: Boolean, value: false },     // full:是否显示内部返回(首步不显示)
    steps:   { type: Number,  value: 0 },         // full:总步数(>1 才画进度)
    current: { type: Number,  value: 0 },         // full:当前步(0-based)
    footer:  { type: Boolean, value: false },     // 是否有底部固定 CTA(命名 slot="footer")
    dirty:   { type: Boolean, value: false },
    fixed:   { type: String,  value: '' },

    float:    { type: String, optionalTypes: [Boolean], value: '' },
    pages:    { type: Number, value: 0 },
    page:     { type: Number, value: 0 },
    grow:     { type: Boolean, value: false },
    expanded: { type: Boolean, value: false },
  },
  data: {
    stepList: [],
    closeLabel: '关闭当前面板',
    fullMaxH: '',
    _dragOut: false,
    _gestureCmd: 0,
    _lv: '',
    _measuring: false,
    /* 弹簧进场:_springIn 挂 sh--spring-in(面板在屏外 / 减动效下透明),_springCmd 是发给视图层的指令串 */
    _springIn: false,
    _springCmd: '',
    /* 悬浮卡 / 分页 / 长成整页 */
    _float: false,
    _pageOn: 0,
    _grown: false,
  },
  observers: {
    'title, navTitle'(title, navTitle) {
      const label = navTitle || title;
      this.setData({ closeLabel: label ? '关闭' + label : '关闭当前面板' });
    },
    steps(n) {
      this.setData({ stepList: Array.from({ length: Math.max(0, n) }, (_, i) => i) });
    },
    'float, pages, variant'() { this._syncFloat(); },
    // 关着的时候宿主改了 page:下次打开直接停在那一页(打开着的由视图层接手 pgto)
    page(p) {
      if (!this.data._render || this.renderer === 'skyline') this.setData({ _pageOn: this._clampPage(p) });
    },
    // 宿主改 expanded(按钮):开着就交给视图层用弹簧长过去;关着就直接记下
    expanded(v) {
      if (!this.data._render || this.data.reducedMotion) { if (!!v !== this.data._grown) this.setData({ _grown: !!v }); }
    },
    // 甩出去之后又被打开:退场途中重开(节点还在)⇒ 发 gcmd 把面板从屏外接回来;
    // 已卸载后重开 ⇒ 只清标记、gcmd 归零(新节点挂载时视图层不该再收到一条回拉指令)
    show(v) {
      if (!v || !this.data._dragOut) return;
      this.setData({ _dragOut: false, _gestureCmd: this.data._render ? this.data._gestureCmd + 1 : 0 });
    },
  },
  lifetimes: {
    attached() {
      const g = (app && app.globalData) || {};
      // L10-165:一次启动读一次,不是每个实例同步读
      const w = cachedWindowInfo(wx);
      // 胶囊底 +5 是全站弹窗的统一顶线(用户 2026-08-10 定);拿不到胶囊信息时
      // resolver 自己退化成「状态栏 + 导航行 + 5」,不会退回压胶囊的满屏。
      const sheetTop = resolveMenuChrome(w, g.menuButtonInfo).sheetTop;
      this.setData({
        // 值是字符串拼出来的:wxml 侧只做一次三元拼接,不在模板里算几何。
        fullMaxH: `--cy-comp-sheet-max-h: calc(100vh - ${sheetTop}px);`,
        _pageOn: this._clampPage(this.data.page),
        closeLabel: (this.data.navTitle || this.data.title) ? '关闭' + (this.data.navTitle || this.data.title) : '关闭当前面板',
      });
    },
    detached() {
      this._dead = true;
      if (this._dragOutTimer) { clearTimeout(this._dragOutTimer); this._dragOutTimer = null; }
      if (this._springTimer) { clearTimeout(this._springTimer); this._springTimer = null; }
    },
  },
  methods: {
    // G-2 返回守卫 page-container 的 afterleave(判定逻辑在 utils/native-back-guard.js)
    _onBackGuardLeave() { onBackGuardLeave(this); },
    /* 内部步骤返回 —— 只退一步,不是退出任务,所以单独发 back,不发 requestclose */
    onBack() {
      if (this.data._closing) return;
      this.triggerEvent('back');
    },
    onClose() {
      if (this.data._closing) return;
      this._requestClose('close');
    },
    onMask() {
      if (this.data._closing) return;
      // 有脏输入时遮罩不直接关(防误触丢数据),但仍上报让父页面决定
      if (this.data.dirty) { this.triggerEvent('requestclose', { reason: 'mask' }); return; }
      if (!this.data.maskClosable) return;
      this._requestClose('mask');
    },
    _requestClose(reason) {
      if (this.data._closing) return;
      this.triggerEvent('requestclose', { reason });
      /* 向后兼容:既有 20 处调用监听的是 bind:close。干净状态下照常发 close,
       * 旧页面零改动;脏状态只发 requestclose,强制父页面显式处理。 */
      if (!this.data.dirty) this.triggerEvent('close', { reason });
    },


    _onGestureRelease(detail) {
      const action = detail && detail.action;
      // 拖拽松手的唯一一下轻触觉(吸附 / 甩关 / 被拦都算一次拖拽结束);减动效下 haptic() 自己不震
      if (action === 'snap' || action === 'blocked' || action === 'dismiss') haptic({ reducedMotion: this.data.reducedMotion === true });
      if (action === 'blocked') {
        if (this.data.dirty) this.triggerEvent('requestclose', { reason: 'drag' });
        return;
      }
      if (action !== 'dismiss' || this.data._closing) return;
      this.setData({ _dragOut: true });
      // 甩关由视图层的临界阻尼弹簧落到屏外,比普通退场关键帧长一点;卸载等它落完
      if (!this.data.reducedMotion) this._exitMs = Math.max(this._exitMs || 0, DRAG_OUT_EXIT_MS);
      this._requestClose('drag');
      if (this._dragOutTimer) clearTimeout(this._dragOutTimer);
      this._dragOutTimer = setTimeout(() => {
        this._dragOutTimer = null;
        if (this._dead) return;
        if (this.data.show && !this.data._closing) {
          this.setData({ _dragOut: false, _gestureCmd: this.data._gestureCmd + 1 });
        }
      }, DISMISS_FALLBACK_MS);
    },

    /* ——— 按档位定速(exit-motion 的两个钩子) ——— */
    _knownLevel() {
      if (this.data.variant === 'full') return 'full';
      if (this.data.fixed) return this.data.fixed;
      // morph 进场有自己的量测与起点,不再插一帧量高;按 half 档定速
      if (this.data.anchorSelector) return 'half';
      return '';
    },
    _enterData() {
      const lv = this._knownLevel();
      // 每次打开都是卡片(参照稿:先以内容高升起,再由用户拉成整页);上次停在整页也一并复位
      const paging = { _pageOn: this._clampPage(this.data.page), _grown: false, expanded: false };
      this._exitMs = LEVEL_EXIT_MS[lv || 'half'];
      // morph 进场保留原样(从触发元素长出来);减动效下 morph 也改走弹簧通道的 150ms 淡入
      const spring = { _springIn: this.renderer !== 'skyline' && (!this.data.anchorSelector || this.data.reducedMotion === true), _springCmd: '' };
      return Object.assign(lv ? { _lv: lv, _measuring: false } : { _lv: '', _measuring: !this.data.reducedMotion }, spring, paging);
    },
    _afterEnter() {
      if (!this.data._measuring) { this._armSpring(); return; }
      const done = (lv) => {
        this._exitMs = LEVEL_EXIT_MS[lv];
        this.setData({ _lv: lv, _measuring: false, _springCmd: this._springArmCmd() });
      };
      const w = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
      const H = (w && (w.windowHeight || w.screenHeight)) || 0;
      this.createSelectorQuery().select('.sh__panel').boundingClientRect((r) => {
        if (this._dead) return;
        if (!r || !r.height || !H) { done('half'); return; }
        // +1px 容差:贴着档位线的面板算进这一档
        done(r.height <= H * LEVEL_RATIO.peek + 1 ? 'peek' : (r.height <= H * LEVEL_RATIO.half + 1 ? 'half' : 'full'));
      }).exec();
    },

    /* ——— 弹簧进场(视图层 gesture.wxs sheetSpring) ——— */
    // 进场指令串;不走弹簧(morph)时返回 '' —— 视图层收到空串什么都不做
    _springArmCmd() {
      if (!this.data._springIn) return '';
      this._springSeq = (this._springSeq || 0) + 1;
      const seq = this._springSeq;
      if (this._springTimer) clearTimeout(this._springTimer);
      this._springTimer = setTimeout(() => {
        this._springTimer = null;
        if (!this._dead && this._springSeq === seq && this.data._springIn) this._onSpringSettled();
      }, SPRING_SAFETY_MS);
      return 'o' + seq + (this.data.reducedMotion ? 'r' : '') + (this.data._handoffIn ? 'h' : '');
    },
    _armSpring() {
      const cmd = this._springArmCmd();
      if (cmd) this.setData({ _springCmd: cmd });
    },
    _onSpringSettled() {
      if (this._dead || !this.data._springIn) return;
      if (this._springTimer) { clearTimeout(this._springTimer); this._springTimer = null; }
      this.setData({ _springIn: false, _springCmd: 's' + (this._springSeq || 0) });
    },

    /* ——— 悬浮卡 / 分页 / 长成整页 ——— */
    // 里面有几个 cy-tabs / cy-pane(relations 计数,不走 setData)
    _noteSwitch(d) {
      this._switchKids = Math.max(0, (this._switchKids || 0) + d);
      this._syncFloat();
    },
    _syncFloat() {
      const { float, pages, variant } = this.data;
      const on = float === true || float === 'true' ||
        ((float === '' || float === undefined || float === null) && (pages > 1 || this._switchKids > 0));
      const v = on && variant !== 'full';
      if (v !== this.data._float) this.setData({ _float: v });
    },
    _clampPage(p) {
      const n = this.data.pages || 0;
      const i = Math.floor(Number(p) || 0);
      return n > 1 ? Math.min(Math.max(i, 0), n - 1) : 0;
    },
    _onPageSettled(detail) {
      const index = this._clampPage(detail && detail.index);
      if (this._dead) return;
      if (index === this.data._pageOn) { this.setData({ _pageOn: index }); return; }
      this.setData({ _pageOn: index, page: index });
      haptic({ reducedMotion: this.data.reducedMotion === true });
      this.triggerEvent('pagechange', { index, source: detail && detail.swipe ? 'swipe' : 'tap' });
    },
    /* 视图层长成整页 / 收回卡片落定 */
    _onGrowSettled(detail) {
      const grown = !!(detail && detail.expanded);
      if (this._dead) return;
      const changed = grown !== this.data._grown;
      this.setData({ _grown: grown, expanded: grown });
      if (changed) {
        haptic({ reducedMotion: this.data.reducedMotion === true });
        this.triggerEvent('growchange', { expanded: grown });
      }
    },
    noop() {},
  },
}, onNativeBack));
