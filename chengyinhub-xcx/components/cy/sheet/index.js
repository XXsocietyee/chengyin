const reducedMotionBehavior = require('../../../behaviors/reduced-motion.js');
const exitMotion = require('../../../behaviors/exit-motion.js');
const morphEntrance = require('../../../behaviors/morph-entrance.js');
const sheetDepth = require('../../../behaviors/sheet-depth.js');
const { contentFit, popupRelations } = require('../../../behaviors/content-fit.js');
const { resolveMenuChrome, cachedWindowInfo } = require('../../../utils/nav-safe-area.js');
const { withNativeBackGuard, onBackGuardLeave } = require('../../../utils/native-back-guard.js');
const { haptic } = require('../../../utils/motion.js');
const app = getApp();

/* ——— 拖拽(qx-u1,2026-11-10 业主定参数) ———
 * 跟手在视图层跑:抓手和头部挂 utils/wxs/gesture.wxs 的 sheet* 处理器,位移只写面板行内 transform,
 * 不经 setData。阈值 / 阻尼 / 吸附的数学见 utils/gesture-physics.js(WXS 内有镜像,parity 单测比对):
 *   跟随 —— 1:1 跟手;越过最高档往上拽只走 25% 并弹回(减动效下顶住不动)
 *   阈值 —— 松手「速度 > 0.5 px/ms」或「位移 > 面板高 30%」任一满足即关
 *   吸附 —— 没过阈值落回最近的档(standard 档 ease-out;减动效直接到位)
 * 不许随手关(maskClosable=false)或有脏输入时,过了阈值也只弹回 —— 和点遮罩同一条闸,脏输入照样上报 requestclose。
 * 正文 scroll-view 不起拖,内容照常滚动。
 *
 * ——— 弹簧(sheet-spring,2026-12-05 业主批准原型 §6) ———
 * 升起不再播 keyframes:挂载时根上带 sh--spring-in(面板在屏外、遮罩透明),量完档位后发 _springCmd 'o…',
 * 视图层(gesture.wxs sheetSpring)用 k260 / c26 / m1 的解析解弹簧逐帧把面板拉上来,遮罩透明度跟着位置走,
 * 途中可被手指接住、甩回去。停稳后回调 _onSpringSettled 摘掉进场类,再发 's…' 让视图层撤掉行内值。
 * 减动效:只淡入 150ms,不位移、不震。morph 进场(传了 anchor-selector)不走弹簧,原样保留。
 * 松手:每次真拖拽结束(吸附 / 甩关 / 被拦)震一下轻触觉,拖拽途中不震。 */
const DISMISS_FALLBACK_MS = 400; // 宿主没接这次关闭时,多久把落下去的面板拉回来
const DRAG_OUT_EXIT_MS = 360;    // 甩关的临界阻尼弹簧落到屏外要的时长(k260 临界:~350ms 落进 1% 以内)
const SPRING_SAFETY_MS = 1500;   // 视图层没回报停稳(旧基础库 / WXS 异常)时,多久强制摘掉进场类
/* 2026-10-23 业主定:按档位定速。退场计时器是 wxss 里 --cy-motion-sheet-*-out 的 JS 镜像
 * (peek 200 / half 250 / full 280),sheet-motion-levels 契约从 tokens 反解比对。 */
const LEVEL_EXIT_MS = { peek: 200, half: 250, full: 280 };
const LEVEL_RATIO = { peek: 0.30, half: 0.60 };

/* G-2(2026-10-27):物理返回 / 侧滑先落在弹层上。full 有上一步就退一步;有脏输入只发 requestclose 交给宿主;
 * 其余与用户能点到的出口一致 —— 遮罩可关或有 ✕ 才关,两者都没有的弹层只吞掉返回键,不替宿主关。 */
function onNativeBack(vm) {
  if (vm.data._closing) return;
  if (vm.data.variant === 'full' && vm.data.canBack) { vm.onBack(); return; }
  if (vm.data.dirty) { vm.triggerEvent('requestclose', { reason: 'back' }); return; }
  const hasClose = vm.data.closable && (vm.data.title || vm.data.navTitle || vm.data.variant === 'full');
  if (vm.data.maskClosable || hasClose) vm._requestClose('back');
}

const cyI18n = require('../cy-i18n.js');
Component(withNativeBackGuard({
  options: { multipleSlots: true },
  behaviors: [reducedMotionBehavior, exitMotion(250), morphEntrance({ shellSelector: '.sh__panel' }), sheetDepth, contentFit, cyI18n.behavior],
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

    /* ——— 2026-07-31 新增:全屏变体(弹窗规范类型 B) ———
     * variant='full' 用于"依附发起页的连续多步任务"(商家入驻、发起官方活动等)。
     * bottom 是默认值,既有 20 处调用不传 variant,行为完全不变。 */
    inset: { type: Boolean, value: false }, // 仅短提示/短操作菜单留左右和底部边距
    variant:  { type: String,  value: 'bottom' }, // bottom | full
    /* navTitle:full 变体的可选标题；未传时复用 title，避免标题层级重复。 */
    navTitle: { type: String,  value: '' },
    canBack: { type: Boolean, value: false },     // full:是否显示内部返回(首步不显示)
    steps:   { type: Number,  value: 0 },         // full:总步数(>1 才画进度)
    current: { type: Number,  value: 0 },         // full:当前步(0-based)
    footer:  { type: Boolean, value: false },     // 是否有底部固定 CTA(命名 slot="footer")
    /* dirty:有未保存输入。为 true 时遮罩不再直接关闭,只发 requestclose,
     * 由父页面决定"保存草稿/放弃"。组件自己不清业务状态(状态所有权留在发起页)。 */
    dirty:   { type: Boolean, value: false },
    /* fixed:打开后内容会变(搜索 / 加载 / 分页签 / 多步)时固定在某档高度,不随内容跳。
     * '' = 贴内容高(默认,上限 full 80%);'peek' | 'half' | 'full' = 30% / 60% / 80%。
     * 大编辑器与筛选弹窗一律 fixed="full"(2026-10-23 业主定)。 */
    fixed:   { type: String,  value: '' },

    /* ——— 悬浮卡 · 分页 · 长成整页(业主 2026-12-05 第二条:「带切换的弹窗都长这样」) ———
     * float:悬浮卡外观(三边等距离屏、上圆角小、下圆角跟屏幕圆角)。不传 = 自动:里面有 cy-tabs / cy-pane / 分页就开;
     *        传 true / false 强制。只对 bottom 变体生效。
     * pages / page:分页弹层。pages>1 时正文后面渲染命名 slot page0 … page5,横向切换、跟手、高度按进度插值
     *        (utils/wxs/fit.wxs pg*)。page 是当前页,宿主用页签 / 按钮改它;滑动换页后发 pagechange { index }。
     * grow / expanded:往上拉卡片会长成整页(插边距收到 0、下圆角变屏幕圆角、遮罩再压暗),往下拉还原;
     *        expanded 让按钮也能做同一件事;落定后发 growchange { expanded }。 */
    float:    { type: String, optionalTypes: [Boolean], value: '' },
    pages:    { type: Number, value: 0 },
    page:     { type: Number, value: 0 },
    grow:     { type: Boolean, value: false },
    expanded: { type: Boolean, value: false },
  },
  data: {
    stepList: [],
    closeLabel: cyI18n.t('modal.closePanel'),
    /* full 变体的面板顶:按胶囊实测几何下发(见 attached),拿不到时 wxss 退回安全区 token。
     * ⚠️ CU-M-163 改法:这里原来是 navTop + navRight —— 拿「把 ✕ 往左推约 100px」躲胶囊,
     *   结果右上角关闭停在面板中部偏右,和 bottom 档贴弹层右缘的 ✕ 长得不一样。
     *   顶边让开之后不再需要让位:用户统一规则是应用弹层不占微信导航区。 */
    fullMaxH: '',
    /* 拖拽:_dragOut 面板已被甩出屏外(退场不再从 0 播 sh-down)· _gestureCmd 变一次 = 让视图层撤掉行内位移
     * 窗口高由 WXS 起拖时量遮罩(data-whsel),不走 setData */
    _dragOut: false,
    _gestureCmd: 0,
    /* 档位(peek | half | full):决定升起 / 落下用哪一档时长。full 变体与 fixed 档直接知道;
     * 贴内容高的弹窗挂载时先 _measuring(面板与遮罩不动、不可见),量完高度再起跑 —— 只多一帧。 */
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
      this.setData({ closeLabel: label ? cyI18n.t('modal.closeX', { name: label }) : cyI18n.t('modal.closePanel') });
    },
    steps(n) {
      this.setData({ stepList: Array.from({ length: Math.max(0, n) }, (_, i) => i) });
    },
    'float, pages, variant'() { this._syncFloat(); },
    // 关着的时候宿主改了 page:下次打开直接停在那一页(打开着的由视图层接手 pgto)
    page(p) {
      if (!this.data._render) this.setData({ _pageOn: this._clampPage(p) });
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
        closeLabel: (this.data.navTitle || this.data.title) ? cyI18n.t('modal.closeX', { name: this.data.navTitle || this.data.title }) : cyI18n.t('modal.closePanel'),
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


    /* ——— 拖拽松手(WXS sheetEnd 回调) ———
     * dismiss:面板已在视图层往下落,这里走和 ✕ 同一条关闭出口;宿主没接(show 仍为 true)就拉回来。
     * blocked:过了阈值但不许关 —— 面板已在视图层弹回;脏输入照样上报 requestclose 让父页面决定。 */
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
      const spring = { _springIn: !this.data.anchorSelector || this.data.reducedMotion === true, _springCmd: '' };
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
    /* 视图层换页落定(滑动 / 页签 / 按钮都走这里):占位页换成新页,page 跟着对齐(宿主不接 pagechange 也不卡),
     * 每次完成的切换震一下轻触觉(减动效不震;拖动途中从不震)。 */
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
