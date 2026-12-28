// cy-playkit-barter · 以物换物(交换规划)
//
// 点一张交换卡只是**预演**:背包和目标就地更新,「撤回上一步」退回去;什么都不交。
// 只有底部那一枚「就这样换」把整串顺序交给服务端(SUBMIT_BARTER {order}),由服务端从开局背包重放判定。
// 预演算法在 utils/barter-plan.js(纯函数,单测钉住);这里只管点击、回执与台面。
//
// 回执:服务端给 lastOrder / failedGoals / lastFeedback。目标只有在「交上去的那份计划 == 眼前的预演」时才标红,
// 玩家一动卡片,红就退回未达成的灰 —— 那已经是另一份计划了。判对走 stage.win(绿「通过」章)。

const reducedMotionBehavior = require('../../../../behaviors/reduced-motion.js');
const gkResult = require('../../utils/gk-result.js');
const cyToast = require('../../../../utils/toast.js');
const plan = require('../../utils/barter-plan.js');
const itemArt = require('./item-art.js');
const { toList } = require('../../utils/kit-list.js');
const { startCooldown, clearCooldown } = require('../../utils/mistake-cooldown.js');

function showHint(msg) {
  if ((typeof getCurrentPages === 'function' && getCurrentPages().length)
    || (typeof wx !== 'undefined' && typeof wx.showToast === 'function')) {
    cyToast(msg);
  }
}

function config(data) {
  // 属性数组可能以 {0:…} 对象进来:先拉平,预演算法和 WXML 都只认真数组
  return { items: toList(data.items), start: toList(data.start), goals: toList(data.goals), offers: toList(data.offers) };
}

/** 服务端回执那几项(不是写回 data,只是喂给预演视图) */
function receipt(data) {
  return { lastOrder: toList(data.lastOrder), failedGoals: toList(data.failedGoals), lastFeedback: data.lastFeedback, passed: data.passed };
}

Component({
  behaviors: [reducedMotionBehavior],
  properties: {
    art: String,
    hintOn: { type: Boolean, value: false },
    inline: { type: Boolean, value: false },
    show: { type: Boolean, value: false },
    title: { type: String, value: '' },
    items: { type: null, value: [] },   /* type:null:页面按点路径更新 playKit.kit.* 时 Array 型属性会被重置成 [](#298 / #314 / 守卫 sweep-1211);读的地方都过 toList */
    start: { type: null, value: [] },   /* type:null:页面按点路径更新 playKit.kit.* 时 Array 型属性会被重置成 [](#298 / #314 / 守卫 sweep-1211);读的地方都过 toList */
    goals: { type: null, value: [] },   /* type:null:页面按点路径更新 playKit.kit.* 时 Array 型属性会被重置成 [](#298 / #314 / 守卫 sweep-1211);读的地方都过 toList */
    offers: { type: null, value: [] },   /* type:null:页面按点路径更新 playKit.kit.* 时 Array 型属性会被重置成 [](#298 / #314 / 守卫 sweep-1211);读的地方都过 toList */
    maxTries: { type: Number, value: 0 },     // 0 = 不限;台面上那排「还能错几次」的点
    attempts: { type: Number, value: 0 },
    passed: { type: Boolean, value: false },
    finished: { type: Boolean, value: false },
    lastCorrect: { type: Boolean, value: false },
    lastOrder: { type: null, value: [] },   /* type:null:页面按点路径更新 playKit.kit.* 时 Array 型属性会被重置成 [](#298 / #314 / 守卫 sweep-1211);读的地方都过 toList */
    lastFeedback: { type: String, value: '' },
    failedGoals: { type: null, value: [] },   /* type:null:页面按点路径更新 playKit.kit.* 时 Array 型属性会被重置成 [](#298 / #314 / 守卫 sweep-1211);读的地方都过 toList */
    failureSeq: { type: Number, value: 0 },
    mistakeCooldownSec: { type: Number, value: 0 },
  },
  data: {
    goalText: '',   // 原型「换到了 X」里的 X:目标名(题面配置,不是服务端反馈)
    v: { goals: [], goalCount: 0, bag: [], offers: [], lostKeep: '', allMet: false, wrongLine: '', canUndo: false, canSubmit: false },
    submitting: false,
    cooldownLeft: 0,
    cooldownPct: 0,
    gres: null,
  },
  observers: {
    art(value) {
      if (value && this.data.show && this._signature && !this.data.v.pictures) {
        this._render(this._order || []);
      }
    },
    failureSeq(value) {
      if ((this.data.art && value === this._failure) || !value || this.data.passed || this.data.finished) return;
      this._submittedAt = 0;
      if (this.data.submitting) this.setData({ submitting: false });
    },
    'show, items, start, goals, offers': function (show) {
      if (!show) {
        this._signature = '';
        this._submittedAt = 0;
        clearCooldown(this);
        if (this.data.submitting || this.data.cooldownLeft) this.setData({ submitting: false, cooldownLeft: 0, cooldownPct: 0 });
        return;
      }
      const signature = JSON.stringify(config(this.data));
      if (signature === this._signature) return;
      this._signature = signature;
      this._seenAttempts = this.data.attempts;
      this._submittedAt = 0;
      if (this.data.submitting) this.setData({ submitting: false });
      // 重进页面:服务端记着上一份交过的计划,按它摆回去(通过了就是那份赢的计划,错了就接着改)
      const kept = toList(this.data.lastOrder).length && this.data.attempts > 0 ? toList(this.data.lastOrder).slice() : [];
      gkResult.reset(this);
      this._render(kept);
      const stage = this.selectComponent('#cy-play-stage');
      if (stage) stage.begin();
    },
    // 回执来了才判。attempts 没变说明不是新的一次提交
    'attempts, passed, lastFeedback, failedGoals': function (attempts, passed) {
      if (!(attempts > 0) || attempts === this._seenAttempts) return;
      this._seenAttempts = attempts;
      const mine = this._submittedAt > 0 || this.data.submitting;
      this._submittedAt = 0;
      if (this.data.submitting) this.setData({ submitting: false });
      this._render(this._order || []);
      const stage = mine ? this.selectComponent('#cy-play-stage') : null;
      if (passed) {
        clearCooldown(this);
        if (this.data.cooldownLeft) this.setData({ cooldownLeft: 0, cooldownPct: 0 });
        // 原型 barter api.ok('换到了' + d.goal):判定屏那一句写换到了什么(目标名来自题面,不是服务端反馈)
        const goal = ((this.data.v && this.data.v.goals) || []).map((g) => g.label).filter(Boolean).join('、');
        if (stage) {
          gkResult.judge(this, false);
          // 新版整屏由分发器按同一份回执交给台面，不能再发一次 verdict。
          if (!this.data.art || this.data.inline) stage.win(goal ? '换到了' + goal : '');
        }
      } else {
        // 原型 api.bad:✗ + 一句,2.2s 淡、2.7s 收(以前这一行一直挂着)。自己交的才震 + 波;重进 / 别处来的回执只摆字
        const line = (this.data.v && this.data.v.wrongLine) || this.data.lastFeedback || '';
        if (line) gkResult.bad(this, line, { silent: !stage, stay: true }); else if (stage) gkResult.judge(this, true);
        if (!this.data.finished) startCooldown(this, this.data.mistakeCooldownSec);
      }
    },
  },
  lifetimes: { detached() { clearCooldown(this); gkResult.clearTimers(this); } },
  methods: {
    _render(order) {
      const cfg = config(this.data);
      const v = plan.view(cfg, order, receipt(this.data));
      if (this.data.art) {
        const find = id => cfg.items.find(t => t.id === id);
        v.pictures = true;
        v.bag.forEach(b => { b.pic = itemArt(find(b.id) || b); });
        v.offers.forEach(o => { o.pic = itemArt(find(o.get) || { name: o.getName }); });
        v.goals.forEach((g, i) => {
          const goal = cfg.goals[i];
          const item = find(goal.need || goal.keep);
          if (!g.label) g.label = item?.name || '';
          g.pic = itemArt(item || g);
        });
      }
      if (this.data.art && this.data.passed && v.goalCount === 1) {
        // 只在已通过的单目标交换中，把实际交出去的物品摆到对面。
        const trade = v.offers.find(o => o.used && o.get === cfg.goals[0].need);
        if (trade) { v.given = trade.giveName; v.givenPic = itemArt(cfg.items.find(t => t.id === trade.give) || { name: v.given }); }
      }
      // 预演顺序只是组件内部状态(界面渲染的是 v),不走 setData
      this._order = order;
      this.setData({ v, goalText: (v.goals || []).map((g) => g.label).filter(Boolean).join('、') });
    },
    /* 过了 / 次数用完就不再动;提交在途优先由 failureSeq / 回执解锁,1.5 秒兜底防宿主未接 failureSeq 时卡死。 */
    _locked() {
      if (this.data.passed || this.data.finished) return true;
      if (this.data.submitting) {
        if (this.data.art) return true;
        if (this._submittedAt > 0 && Date.now() - this._submittedAt >= 1500) {
          this._submittedAt = 0;
          this.setData({ submitting: false });
          return false;
        }
        return true;
      }
      return this._submittedAt > 0 && Date.now() - this._submittedAt < 1500;
    },

    onPick(e) {
      if (this._locked()) return;
      const id = e.currentTarget.dataset.id;
      const next = plan.pick(config(this.data), (this._order || []), id);
      if (next === (this._order || [])) {
        const offer = ((this.data.v && this.data.v.offers) || []).find((o) => o.id === id);
        if (offer) showHint(offer.used ? '这一步已经换过了' : ('背包里还没有「' + (offer.giveName || '所需物品') + '」'));
        return;
      }
      this._render(next);
    },
    /** 原型「重来」:bag = d.start.slice() —— 整份预演清空,背包回到开局(不是只退一步) */
    onUndo() {
      if (this._locked() || !(this._order || []).length) return;
      this._render([]);
    },
    onSubmit() {
      const d = this.data;
      if (d.art && (!d.show || !this._signature || !d.v.canSubmit || (d.v.goalCount && !d.v.allMet))) return;
      if (this._locked() || !(this._order || []).length || this.data.cooldownLeft > 0) return;
      this._failure = d.failureSeq;
      this._submittedAt = Date.now();
      this.setData({ submitting: true });
      this.triggerEvent('submit', { order: (this._order || []).slice() });
    },
    onHint() { this.triggerEvent('hint'); },
    onClose() { this._signature = ''; this.triggerEvent('close'); },
  },
});
