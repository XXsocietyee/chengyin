// cy-playkit-steps · 计步挑战(2026-12-08 kitsB:照 HTML 原型 KIT.steps 重排;原 Figma v5.1 node 48:270 半屏撤掉)
//
// 步数来源是微信运动(wx.getWeRunData),取数与解密归页面/服务端;组件只负责画。
// 「刷新步数」发事件而不是自己拉:授权弹窗要挂在页面的用户手势上下文里。

const { groupThousands } = require('../../utils/group-thousands.js');
// 原型 G:172 步数直接打原数(600 / 6000),不加千分位
function rawCount(n) { const v = Math.floor(Number(n)); return String(v > 0 ? v : 0); }

/** 纯函数:已走/目标 → 百分比(封顶 100,超额不画成两圈) */
function stepPercent(steps, goal) {
  if (!(goal > 0)) return 0;
  const s = steps > 0 ? steps : 0;
  return s >= goal ? 100 : Math.min(99, Math.round((s / goal) * 100));
}

const reducedMotionBehavior = require('../../../../behaviors/reduced-motion.js');
const motion = require('../../../../utils/motion.js');
const judgeHaptic = require('../../utils/judge-haptic.js');

// 2026-08-27 触感:这一壳里「做成了一件事」不是点刷新,是**步数达标**。
// 所以手感落在 percent 从 <100 跨到 100 的那一刻,而不是刷新按钮上 ——
// 刷新只是去取数,取回来还是没达标的话震一下就是骗人。
Component({
  behaviors: [reducedMotionBehavior],
  properties: {
    inline: { type: Boolean, value: false }, // 故事流内嵌:台面画成原型 .gk--inline 卡,走够后收成一条
    show:       { type: Boolean, value: false },
    eyebrow:    { type: String,  value: '低碳行动 · 今日步数' },   // 眉标照原型固定写「计步挑战」,这个属性不再画(分发器照旧传)
    // 原型的题目(「在这条路上走够 600 步」);宿主没给就按目标写一句
    title:      { type: String,  value: '' },
    steps:      { type: Number,  value: 0 },
    goal:       { type: Number,  value: 0 },
    // 减排 / 还差两行原型里没有,不再画;属性留着,分发器照旧传,不报未声明
    co2Label:   { type: String,  value: '' },
    remainLabel:{ type: String,  value: '' },
    refreshing: { type: Boolean, value: false },
  },
  data: {
    percent: 0,
    reached: false,        // 走够了:出结果行(原型 api.ok('走够了'))
    won: '',               // 内嵌走够后收成一条时的那一句(原型 .gk-won__a「N 步」)
    stepsLabel: '0',
    goalLabel: '0',
  },
  observers: {
    'show, reached': function (show, reached) {
      this._syncVerdict(show && reached);
    },
    'steps, goal': function (steps, goal) {
      const percent = stepPercent(steps, goal);
      // ⚠️ 只在「从没达标 → 达标」这条边上震一次:
      //   · 首次落数据不震(_reachedGoal 还是 undefined,打开时已达标不该凭空震一下);
      //   · 已达标之后再刷新也不震(percent 一直是 100,不是新发生的事)。
      if (this._reachedGoal !== undefined && !this._reachedGoal && percent >= 100) {
        judgeHaptic.ok(this);   // 原型 api.ok('走够了') 的 [15,40,25]
      }
      const crossed = this._reachedGoal === false && percent >= 100;
      this._reachedGoal = percent >= 100;
      const reached = percent >= 100;
      if (this._wonT) { clearTimeout(this._wonT); this._wonT = null; }
      const lcd = { goal: groupThousands(goal), left: groupThousands(goal - steps), steps: groupThousands(steps), percent,
        meters: groupThousands(Math.round(Math.max(0, steps) * .7)) };
      this.setData({
        percent: percent,
        stepsLabel: rawCount(steps),
        lcd,
        goalLabel: rawCount(goal),
        reached: reached,
        won: '',   // VERDICT 1210-6(lead b12):走够后卡不收
      });
      if (!crossed) return;
      const stage = this.selectComponent('#cy-play-stage');
      if (stage && typeof stage.ring === 'function') stage.ring(false);   // 原型判对的那一圈
    },
  },
  lifetimes: {
    attached() {
      const owner = this.selectOwnerComponent && this.selectOwnerComponent();
      const d = owner && owner.data || {};
      this.setData({ full: !this.data.inline && !d.inline && !d.carol });
    },
    ready() { this._syncVerdict(this.data.show && this.data.reached); },
    detached() { if (this._wonT) { clearTimeout(this._wonT); this._wonT = null; } },
  },
  methods: {
    _groupThousands: groupThousands,   // 纯算法出口,供单测
    _rawCount: rawCount,
    _stepPercent: stepPercent,

    _syncVerdict(reached) {
      const stage = typeof this.selectComponent === 'function' && this.selectComponent('#cy-play-stage');
      const verdict = reached ? 'win' : '';
      if (stage && stage.setData && (stage.data || {}).verdict !== verdict) stage.setData({ verdict });
    },
    onRefresh() {
      if (this.data.refreshing || this.data.reached) return;
      if (this.data.full && this._refreshAt && Date.now() - this._refreshAt < 500) return;
      this._refreshAt = Date.now();
      this.triggerEvent('refresh');
    },
    onClose() { this._syncVerdict(false); this.triggerEvent('close'); },
  },
});
