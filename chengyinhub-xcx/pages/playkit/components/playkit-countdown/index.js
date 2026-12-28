// cy-playkit-countdown · 倒计时 · 一钟油(原型真源:模板编辑页 v2 · playkit countdown)
//
// 它**不附加玩法**:没有对错、没有次数、没有额外的限时开关 —— 它就是倒计时本身。
// 所以这里没有判定屏,到点只是把商家写的那句话亮出来。
// 2026-12-08 kitsB:亮出来的样子照 HTML 原型 api.ok 的结果行 —— 主按钮下面绿勾 + 那句话 +「继续」(收起);
// 商家没写就写「时间到」。
//
// ★ 后端 SUBMIT_COUNTDOWN **不接受客户端报的数字**,一个都不收:
// 到没到点由服务端拿 START_CHALLENGE 记的时间戳算。这里报的只是「我这边走完了」。
//
// ⚠️ 用 setInterval 钉住,并且每一拍都重新拿 Date.now() 对时,不做 seconds-- 累加:
// 小程序切后台时 timer 会被限频甚至停掉,累加法回来会少算 —— 那等于白送时间。


const reducedMotionBehavior = require('../../../../behaviors/reduced-motion.js');
const motion = require('../../../../utils/motion.js');
const judgeHaptic = require('../../utils/judge-haptic.js');
// 结果行(原型 gameApi ok):绿勾 + 一句 +「继续」;触感在这边给,结果行静音
const gkResult = require('../../utils/gk-result.js');

/** 已过 / 总时长 → 油面退到哪儿(0 = 满,100 = 空)。总时长缺失时不退。 */
function oilPercent(elapsedMs, totalSeconds) {
  if (!(totalSeconds > 0)) return 0;
  const k = elapsedMs / (totalSeconds * 1000);
  return Math.max(0, Math.min(100, Math.round(k * 100)));
}

/** 这一拍要交给过渡的油位:**下一秒**该到的位置(1 = 满,0 = 空)。油位过渡是 1s 线性,
 *  交「现在的位置」会整整慢一秒;交下一秒的,屏上就是连续往下退(原型逐帧 --p)。 */
function oilAhead(elapsedMs, totalSeconds) {
  if (!(totalSeconds > 0)) return 1;
  return Math.max(0, Math.min(1, 1 - (elapsedMs + 1000) / (totalSeconds * 1000)));
}

/** 剩余秒数,向上取整:还剩 0.4 秒时显示 0 会让人以为已经到点了。 */
function remainSeconds(elapsedMs, totalSeconds) {
  if (!(totalSeconds > 0)) return 0;
  return Math.max(0, Math.ceil(totalSeconds - elapsedMs / 1000));
}

function setStageVerdict(comp, verdict) {
  const stage = comp && typeof comp.selectComponent === 'function' ? comp.selectComponent('#cy-play-stage') : null;
  if (!stage || typeof stage.setData !== 'function') return;
  if (stage.data && stage.data.verdict === verdict) return;
  stage.setData({ verdict });
}

Component({
  behaviors: [reducedMotionBehavior, require('../../utils/gk-inline.js')],
  properties: {
    show: { type: Boolean, value: false },
    kicker: { type: String, value: '倒计时' },
    seconds: { type: Number, value: 90 },
    doneText: { type: String, value: '' },
  },
  data: {
    full: false,
    clock: '00:00',
    left: 0,         // 灯上那个数:剩余整秒(原型 .cd b),读屏同读它
    oilK: 1,         // 剩油比例 1→0,灯身用 scaleY 从底缩(不另加数字关键帧)
    running: false,
    finished: false,
    gres: null,      // 到点的结果行 { ok, t }(utils/gk-result.js)
  },
  observers: {
    left(n) {
      this.setData({ clock: String(Math.floor(n / 60)).padStart(2, '0') + ':' + String(n % 60).padStart(2, '0') });
    },
    'show, seconds': function (show, seconds) {
      if (!show) { this._stop(); gkResult.reset(this); setStageVerdict(this, ''); this._configSignature = ''; return; }
      // 开表后服务端回流会把同值属性再赋一遍:配置没变就不重置台面(与 typein 的 _roundSignature 同口径)
      const signature = String(seconds);
      if (signature === this._configSignature) return;
      this._configSignature = signature;
      this._stop();
      gkResult.reset(this);
      setStageVerdict(this, '');
      this.setData({
        left: seconds > 0 ? seconds : 0,
        oilK: 1, running: false, finished: false,
      });
    },
  },
  lifetimes: {
    attached() {
      const owner = this.selectOwnerComponent && this.selectOwnerComponent();
      if (owner && owner.data.kit && !owner.data.inline && !owner.data.carol) this.setData({ full: true });
    },
    detached() { this._stop(); gkResult.clearTimers(this); } },
  // r17-L07(c5 P1-5):后台不跑每秒一拍;时间按墙钟算(_t0),回前台先对一次时(到点了就在这一拍收尾)再接着走。官方自定义组件 pageLifetimes(developers.weixin.qq.com/miniprogram/dev/framework/custom-component/lifetimes.html)
  pageLifetimes: {
    hide() { if (this._timer) { this._stop(); this._hidRunning = true; } },
    show() {
      if (!this._hidRunning) return;
      this._hidRunning = false;
      if (!this.data.running) return;
      this._tick();
      if (this.data.running && !this._timer) this._timer = setInterval(() => this._tick(), 1000);
    },
  },
  methods: {
    _stop() { if (this._timer) { clearInterval(this._timer); this._timer = null; } },

    _tick() {
      if (!this.data.running || !this.data.show || this._hidRunning) return;
      const total = this.data.seconds > 0 ? this.data.seconds : 0;
      const elapsed = Date.now() - this._t0;      // 每拍对时,不累加
      const left = remainSeconds(elapsed, total);
      // 减弱动态没有过渡:交当下的油位;否则交下一秒的(见 oilAhead)
      const oilK = left <= 0 ? 0 : this.data.reducedMotion ? (100 - oilPercent(elapsed, total)) / 100 : oilAhead(elapsed, total);
      if (left !== this.data.left || oilK !== this.data.oilK) this.setData({ left, oilK });
      if (left > 0) return;
      this._stop();
      this.setData({ running: false, finished: true });
      // 「做成了」= 到点那一下。倒计时的全部意义就在这一刻
      judgeHaptic.ok(this);   // 原型 api.ok 的 [15,40,25]
      gkResult.ok(this, this.data.doneText || '时间到', { silent: true });
      // 判对的点阵波(原型 api.ok 的 ditherWave)由台面扫;倒计时没有判定屏,不走 stage.win
      setStageVerdict(this, 'win');
      const stage = this.selectComponent && this.selectComponent('#cy-play-stage');
      if (stage && typeof stage.ring === 'function') stage.ring(false);
      this.triggerEvent('finish');
    },

    onStart() {
      if (this.data.running || this.data.finished || !this.data.show) return;
      const total = this.data.seconds > 0 ? this.data.seconds : 0;
      gkResult.reset(this);
      setStageVerdict(this, '');
      this._stop();
      this._hidRunning = false;
      this._t0 = Date.now();
      this.setData({ running: true, finished: false, left: total,
        oilK: this.data.reducedMotion ? 1 : oilAhead(0, total) });
      this._timer = setInterval(() => this._tick(), 1000);
      this.triggerEvent('start');
    },
    onClose() { this._stop(); this._hidRunning = false; this.setData({ running: false }); gkResult.reset(this); setStageVerdict(this, ''); this._configSignature = ''; this.triggerEvent('close'); },
  },
});
