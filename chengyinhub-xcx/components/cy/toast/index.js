// cy-toast · 轻提示(替代 wx.showToast)。一页一个实例 id="cy-toast",utils/toast.js 经栈顶页 selectComponent 找到。
// 例外:可撤销提示条(toast.undo),4 秒内没点「撤销」才 onCommit;被顶掉或页面卸载时未决的立即提交。
const reducedMotionBehavior = require('../../../behaviors/reduced-motion.js');

const DEFAULT_MS = 2000;
const MAX_MS = 6000;
const UNDO_MS = 4000;

Component({
  behaviors: [reducedMotionBehavior],
  properties: {
    // C-03(2026-11-02):页面底部有整宽主键时(play 开场「开始游戏」、集合屏「我到了」)抬到主键之上,不压按钮。
    lift: { type: Boolean, value: false },
    // 原型 core.js:70:ms 默认时长,plain 无图标,stacked 每条各自计时叠放
    ms: { type: Number, value: 0 },
    plain: { type: Boolean, value: false },
    stacked: { type: Boolean, value: false },
  },
  data: {
    visible: false,
    entered: false,   // 挂上后下一拍置 true,让 transition 有起点
    title: '',
    kind: 'info',       // info | success | error
    glyph: '',
    actionText: '', // 非空 = 可撤销提示条:可点,右侧一个文字按钮
    items: [],
  },
  lifetimes: {
    detached() { this._clearTimers(); this._clearStack(); this._flushCommit(); },
  },
  // 页面被盖住 / 小程序切到后台:未决的撤销条立即提交。后台可能被系统回收,等不到 4 秒到期,
  // 而用户没点撤销 = 同意 —— 不能让「已移出」的成员因为切了后台又回来。
  pageLifetimes: {
    hide() { if (this._onCommit) this.hide(); },
  },
  methods: {
    // show({ title, kind, duration }) —— 同一实例连续 show 时直接换文案并重置计时,不排队叠层
    show(options) {
      const opts = options || {};
      const title = String(opts.title == null ? '' : opts.title).trim();
      if (!title) return;
      const kind = opts.kind === 'success' || opts.kind === 'error' ? opts.kind : 'info';
      const actionText = String(opts.actionText || '').trim();
      const duration = Math.min(MAX_MS, Math.max(800, Number(opts.duration) || (actionText ? UNDO_MS : (this.data.ms > 0 ? this.data.ms : DEFAULT_MS))));
      if (this.data.stacked && !actionText) { this._pushStack(title, duration); return; }
      this._clearTimers();
      // 上一条可撤销提示还没到期就被顶掉:用户没点撤销,按同意处理,立即提交
      this._flushCommit();
      this._onAction = actionText && typeof opts.onAction === 'function' ? opts.onAction : null;
      this._onCommit = actionText && typeof opts.onCommit === 'function' ? opts.onCommit : null;
      const glyph = this.data.plain ? '' : (kind === 'success' ? 'check' : (kind === 'error' ? 'warning' : ''));
      if (this.data.visible || this.data.reducedMotion) {
        this.setData({ visible: true, entered: true, title, kind, glyph, actionText });
      } else {
        this.setData({ visible: true, entered: false, title, kind, glyph, actionText });
        this._enterTimer = setTimeout(() => { this._enterTimer = null; this.setData({ entered: true }); }, 20);
      }
      this._hideTimer = setTimeout(() => this.hide(), duration);
    },
    hide() {
      this._clearTimers();
      this._flushCommit();
      if (!this.data.visible) return;
      if (this.data.reducedMotion) { this.setData({ visible: false, entered: false }); return; }
      this.setData({ entered: false });
      // 150ms = --cy-motion-toast-out 的 JS 镜像(WXSS 变量 JS 读不到),与 .ct 收起那条 transition 时长一致
      this._exitTimer = setTimeout(() => { this._exitTimer = null; this.setData({ visible: false }); }, 150);
    },
    // 点「撤销」:不提交,交回调用方恢复界面
    onAction() {
      const undo = this._onAction;
      this._onAction = null;
      this._onCommit = null;
      this.hide();
      if (undo) { try { undo(); } catch (e) { /* 调用方异常不该卡住提示条 */ } }
    },
    _flushCommit() {
      const commit = this._onCommit;
      this._onAction = null;
      this._onCommit = null;
      if (commit) { try { commit(); } catch (e) { /* 同上 */ } }
    },
    _pushStack(title, ms) {
      const id = (this._sq = (this._sq || 0) + 1), t = this._st = this._st || {}, rm = !!this.data.reducedMotion;
      const set = (f) => this.setData({ items: f(this.data.items || []) });
      set((a) => a.concat([{ id, title, on: rm }]));
      if (!rm) t['i' + id] = setTimeout(() => { delete t['i' + id]; set((a) => a.map((x) => (x.id === id ? Object.assign({}, x, { on: true }) : x))); }, 20);
      t['o' + id] = setTimeout(() => { delete t['o' + id]; set((a) => a.filter((x) => x.id !== id)); }, ms);
    },
    _clearStack() { const t = this._st || {}; Object.keys(t).forEach((k) => clearTimeout(t[k])); this._st = {}; },
    _clearTimers() {
      if (this._enterTimer) { clearTimeout(this._enterTimer); this._enterTimer = null; }
      if (this._hideTimer) { clearTimeout(this._hideTimer); this._hideTimer = null; }
      if (this._exitTimer) { clearTimeout(this._exitTimer); this._exitTimer = null; }
    },
  },
});
