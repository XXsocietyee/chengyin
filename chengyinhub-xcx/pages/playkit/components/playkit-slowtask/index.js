// cy-playkit-slowtask · 跨日慢任务(Figma「🌙 低压游戏循环 UX」)
//
// 三态由服务端的 started / claimed / daysLeft 决定,组件自己不推算日期 ——
// 客户端算"隔天"就等于改手机日期即可提前解锁(判定在服务端,见 claimSlowTask)。
const motion = require('../../../../utils/motion.js');
const reducedMotionBehavior = require('../../../../behaviors/reduced-motion.js');
const { lookClassOfHost, gkLookClass } = require('../../utils/gk-look-host.js');
const judgeHaptic = require('../../utils/judge-haptic.js');
const { ms } = require('../../utils/motion-scale.js');
/* 原型 api.ok(就地):内嵌卡 750ms 后一圈绿闪(gkFlash 峰值 225ms;VERDICT 1210-6 卡不收) */
const WON_MS = 750;
const FLASH_MS = 225;
Component({
  behaviors: [reducedMotionBehavior],
  properties: {
    inline: { type: Boolean, value: false }, // 故事流内嵌:不出半屏,原位渲染
    show:        { type: Boolean, value: false },
    eyebrow:     { type: String,  value: '慢一点 · 跨日任务' },
    title:       { type: String,  value: '' },
    startHint:   { type: String,  value: '现在开个头，剩下的交给时间。' },
    startLabel:  { type: String,  value: '就这么定了' },
    waitHint:    { type: String,  value: '' },
    waitCta:     { type: String,  value: '明天再来' },
    unlockLabel: { type: String,  value: '看看留下了什么' },
    unlockText:  { type: String,  value: '' },
    started:     { type: Boolean, value: false },
    claimed:     { type: Boolean, value: false },
    daysLeft:    { type: Number,  value: 0 },
  },
  data: { gkLook: '', revealed: false, flash: false },   // revealed:刮开了 → 原型 api.ok('', …, true) 就地一颗「继续」   // 内嵌时的卡面外观类(r7:原型 .gk--inline × data-look);半屏不带
  lifetimes: {
    attached() {
      const gkLook = this.data.inline ? gkLookClass(lookClassOfHost(this)) : '';
      if (gkLook !== this.data.gkLook) this.setData({ gkLook });
    },
    detached() { clearTimeout(this._wonT); clearTimeout(this._flashT); },
  },
  methods: {
    onStart() { this.triggerEvent('start'); },
    onClaim() {
      // 跨日等待的兑现点,领了就没了 → medium。开头那下(onStart)只是定意图,不震。
      motion.haptic({ reducedMotion: this.data.reducedMotion, type: 'medium' });
      this.triggerEvent('claim');
    },
    /** 原型 slowtask scratch onReveal → api.ok(就地,不摆勾):成功触感一下 + 「继续」 */
    onRevealed() {
      if (this.data.revealed) return;
      judgeHaptic.ok(this);
      this.setData({ revealed: true });
      if (!this.data.inline || this.data.reducedMotion) return;
      this._wonT = setTimeout(() => {
        this.setData({ flash: true });
        this._flashT = setTimeout(() => this.setData({ flash: false }), ms(FLASH_MS));
      }, ms(WON_MS));
    },
    onClose() { this.triggerEvent('close'); },
  },
});
