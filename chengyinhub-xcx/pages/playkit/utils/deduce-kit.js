'use strict';
/* r17 推理 kit 家族共用行为(卷宗 / 证言 / 街道序列):开局、判定回执、冷却、提交失败解锁、收起。
   各组件只写 _paint(kit, first) 与 _okText / 自己的按钮。判定永远在服务端,这里只看回执里的 attempts / passed / lastCorrect。 */
const gkResult = require('./gk-result.js');
const { startCooldown, clearCooldown } = require('./mistake-cooldown.js');

module.exports = (typeof Behavior === 'function' ? Behavior : (o) => o)({
  properties: {
    inline: { type: Boolean, value: false },
    show: { type: Boolean, value: false },
    kit: { type: null, value: null },   // 服务端视图原样(playkit-view.js 已搬好),答案从不在里面
    hintOn: { type: Boolean, value: false },   // 这一站有提示阶梯:卡里出「要个提示」(同其它 kit,分发器转 hint → 页面开提示弹层)
  },
  data: { k: {}, busy: false, cooldownLeft: 0, cooldownPct: 0, gres: null, gkWon: '', gkFlash: false },
  observers: {
    'show, kit'(show, kit) {
      if (!show || !kit) { this._halt(); this._seen = null; return; }
      if (kit !== this._kit) { this._kit = kit; this._busy = false; }   // 新的服务端视图 = 回执到了(追问 / 判定 / 提交失败 failureSeq)
      const first = this._seen == null;
      const n = kit.attempts || 0;
      if (first) {
        this._seen = n;
        gkResult.reset(this);
        if (kit.passed) gkResult.ok(this, this._okText(kit), { silent: true });
        const stage = this.selectComponent('#cy-play-stage');
        if (stage) stage.begin();
      }
      this.setData({ k: kit });
      this._paint(kit, first);
      if (!first && n !== this._seen) { this._seen = n; this._busy = false; this._verdict(kit); }
    },
  },
  lifetimes: { detached() { this._halt(); } },
  pageLifetimes: { hide() { if (this._stop) this._stop(); } },
  methods: {
    _verdict(kit) {
      if (kit.lastCorrect || kit.passed) { clearCooldown(this); gkResult.ok(this, this._okText(kit)); return; }
      gkResult.bad(this, (kit.lastRestart ? '证言重新开始。' : '') + (kit.lastFeedback || (kit.finished ? '结束了' : '还不对')), { stay: true });
      if (!kit.finished) startCooldown(this, kit.mistakeCooldownSec);
    },
    _ready() { return !this._busy && !this.data.cooldownLeft && !this.data.k.finished && !this.data.k.passed; },
    _send(name, detail) { this._busy = true; this.triggerEvent(name, detail); },
    _halt() { if (this._stop) this._stop(); clearCooldown(this); gkResult.clearTimers(this); },
    _close() { this._halt(); this._seen = null; this.triggerEvent('close'); },   // 各组件 onClose 转到这里(台账要在组件自己的文件里找到 bind 的处理函数)
    _hint() { this.triggerEvent('hint'); },   // r17 L14:各组件 onHint 转到这里(同 _close)
  },
});
