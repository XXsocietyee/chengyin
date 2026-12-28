// cy-playkit-ballshake · 弹球
// 2026-12-07 业主:与 HTML 原型一致(kitsC · games.js KIT.shake / games.css .bs .bs__btns .bs__btn):
// 题目在上;一块 320×400 的圆角场地(墙 = 场地四条边),球是白到强调色的径向渐变;底下一行
// 「倾斜手机，或点下面的方向键 · 0 / N」→「撞到边缘 H / N」;再下面 ◀ ▲ ▼ ▶ 四颗方向键给球一推。
// 倾斜传感器 / 摇一摇 / 校准 / 服务端复核一律照旧。
// 2026-12-08 kitsB:本机撞够了照原型 api.ok('撞够了 N 次') —— 方向键下面绿勾 + 一句 +「继续」,不弹整屏判定;
// 限时到点、本队挑战由服务端确认完成(原型没有这两态)仍走台面判定屏。
//
// 倾斜手机让球撞够场地四条边。2026-12-09 MOTION-GAMES:物理照原型 games.js KIT.shake 逐项搬
// (原型以 320px 场地、每帧 1/60s 为单位,这里按场地实际宽度 s = 宽/320 折算):
//   · 倾斜 GR:每帧向读数(25° = 满偏 ±1)靠 .06;加速度 GR × .6,另有一点向下的重力 .05;
//   · 摩擦:每帧速度 × .99;撞墙反弹 × −.7(不加随机);
//   · 记一次撞击:距上一次 > 250ms 且反弹后速度 > 1.5 —— 球贴着底边蹭不算,轻震一下(原型 vibrate(10))。
// 慢放:getApp().globalData.motionScale(utils/motion-scale.js)把每一步的时间按倍数缩短。

// ★ 零点必须校准:人举着手机是三十几度不是平的。把开局那一刻的姿势记成「水平」,
// 之后只按相对偏移给力 —— 不然一撒手球就一直往下滚。校准由 cy-play-stage 统一出屏。
//
// ★ 撞击数报服务端复核:后端按 MAX_SHAKE_HITS_PER_SECOND(12)乘真实经过时间算上限,
// 超了就是伪造。设备可以谎报次数,谎报不了时间。

const STEP_MS = 16;
const SENSOR_GAP_MS = 3500;
const R = 31;                  // 球半径,rpx(原型 16px)。换算见下面 _r(按 750rpx 基准折成 px)
const FIELD_W_RPX = 615;       // 场地 320px,与 index.wxss 的 .bl__field 同值
const FIELD_H_RPX = 769;       // 场地 400px
const PROTO_W = 320;           // 原型场地宽(px):下面的数都以它为单位,按实际宽度折算
const NUDGE = 7;               // 原型 nudge:vx += ax * 7
const GR_LERP = 0.06;          // 原型 fx.js tickGrav:GR 每帧向 TILT 靠 .06
const TILT_FULL = Math.sin(25 * Math.PI / 180);   // 原型 TILT = gamma / 25°:偏 25° 就是满偏
const TILT_ACCEL = 0.6;        // 原型 b.vx += GR.x * .6
const GRAVITY = 0.05;          // 原型 b.vy += … + .05:一点向下的重力
const FRICTION = 0.99;         // 原型 b.vx *= .99
const RESTITUTION = 0.7;       // 原型撞墙 v *= -.7
const HIT_GAP_MS = 250;        // 原型两次撞击至少隔 250ms
const HIT_MIN_SPEED = 1.5;     // 原型反弹后速度 > 1.5 才算一次

const reducedMotionBehavior = require('../../../../behaviors/reduced-motion.js');
const { motionScale } = require('../../utils/motion-scale.js');
const motion = require('../../../../utils/motion.js');
const cyToast = require('../../../../utils/toast.js');
// C1:有服务端为这一局新发的挑战身份就随撞击数交(与 stopwatch/shout 同一口径)
const { withAttempt, freshAttempt } = require('../../utils/sensor-contract.js');
/* a1-v3-10-53(2026-11-10 业主「我晃动手机并没有反应」):与抛硬币 / 掷骰子同一个摇一摇识别器(同阈值、同防抖)。
   没开局时摇一下 = 开始;球在跑时摇一下 = 给球一脚(冲量 + 震动)。 */
const { createShakeDetector, holdAccelerometer } = require('../../utils/play-shake.js');
// 结果行(原型 gameApi ok):绿勾 + 一句 +「继续」;触感由台面 stage.win 给,结果行静音
const gkResult = require('../../utils/gk-result.js');
const KICK = 9;               // 摇一下给球的冲量,px/帧;方向随机,撞击数照旧由服务端按时间封顶复核
const KICK_GAP_MS = 250;      // 跑动中两脚之间至少隔这么久

/** 相对零点的倾斜 → 这一帧的加速度。零点没量过时不给力,球不动。 */
function finiteTilt(value) {
  return !!value && typeof value.x === 'number' && Number.isFinite(value.x)
    && typeof value.y === 'number' && Number.isFinite(value.y);
}

/** 相对零点的倾斜 → 目标 GR(−1…1,原型 TILT)。零点没量过时为 0。 */
function tiltAccel(acc, zero) {
  if (!finiteTilt(acc) || !finiteTilt(zero)) return { gx: 0, gy: 0 };
  const c = (v) => Math.max(-1, Math.min(1, v / TILT_FULL));
  return {
    gx: c(-(acc.x - zero.x)),
    gy: c(acc.y - zero.y),
  };
}

Component({
  behaviors: [reducedMotionBehavior],
  properties: {
    inline: { type: Boolean, value: false }, // 故事流内嵌(分发器统一传)
    show: { type: Boolean, value: false },
    kicker: { type: String, value: '撞够 30 次' },
    goal: { type: Number, value: 30 },
    timed: { type: Boolean, value: false },
    seconds: { type: Number, value: 12 },
    challenge: { type: Object, value: null },
    sharedChallenge: { type: Boolean, value: false },
    // C1:服务端发的挑战身份(0 = 没有,照旧只交撞击数)
    attemptId: { type: Number, value: 0 },
    // 第十一轮 i1:读不出动作时的出路,与罗盘同口径 —— 能不能跳、是不是跳过的,都只听服务端
    canSkip: { type: Boolean, value: false },
    skipped: { type: Boolean, value: false },
  },
  data: { full: false, caption: '',
    stageKeys: [0],
    trail: [], edge: '',
    hits: 0,
    running: false,
    awaitingResult: false,
    localNotice: '',
    ball: { x: 0, y: 0 },
    gres: null,          // 撞够了的结果行 { ok, t }(utils/gk-result.js)
  },
  observers: {
    // 目标由计数器显示，时限由本局配置显示。只去掉重复的标准短句，保留作者自己的话。
    kicker(value) {
      const caption = String(value || '')
        .replace(/(^|[，,。·、\n])\s*(撞够\s*\d+\s*次|\d+\s*秒内撞满|不限时|撞满为止)\s*(?=[，,。·、\n]|$)/g, '')
        .replace(/^[，,。·、\s]+/, '').trim();
      if (caption !== this.data.caption) this.setData({ caption });
    },
    challenge: function (challenge) {
      if (!challenge) return;
      // 刚交上去、等着的这一局被判成 = 原型 api.ok(触感 + 彩波 + 圈);重进时早就成了的只安静摆着(FEEDBACK 1210-d)
      const fresh = !!this.data.awaitingResult;
      const stage = this.selectComponent('#cy-play-stage');
      if (!fresh && challenge.success === true && stage && stage.data && stage.data.verdict === 'win') return;
      this.setData({ awaitingResult: false });
      if (challenge.success === true || challenge.disabledReason) {
        this._interrupt(() => {
          const stage = this.selectComponent('#cy-play-stage');
          if (!(challenge.success === true && stage && !this._hidden && !this._detached)) return;
          if (typeof stage.win === 'function') stage.win('挑战已完成', fresh ? undefined : { noHaptic: true });
          if (fresh && typeof stage.ring === 'function') stage.ring(false);
          this._setVerdict('win', stage);
        }, '');
      }
    },
    show: function (show) {
      if (!show) { this._opened = false; this._offIdleShake(); this._interrupt(); gkResult.reset(this); return; }
      /* 真机 z28 Q56:页面每次会话回包(开表 START_CHALLENGE、报读不到 readfail…)都整块重设 playKit,show 同值再来一遍;
         官方:数据监听器「即使这些数据字段的值没有发生变化,依然会被触发」。原来这里每次都 running:false、球回中心,
         这一局却还在跑 —— 方向键全落空。只在真打开(假 → 真 / 关掉后再开)时重置台面 */
      if (this._opened) return;
      this._opened = true;
      this._closed = false;
      this._measure();
      this.setData({ hits: 0, running: false, trail: [], edge: '',
        ball: { x: Math.round(this._w / 2), y: Math.round(this._h * (this.data.inline ? .5 : .35)) } });
      this._armIdleShake();
    },
  },
  lifetimes: {
    attached() {
      const host = this.selectOwnerComponent && this.selectOwnerComponent();
      const full = !this.data.inline && !this.data.gkInl && !(host && host.data && (host.data.inline || host.data.carol));
      this.setData({ full });
      this._idleShake = createShakeDetector(() => this._onIdleShake());
      this._runShake = createShakeDetector(() => this._kick(), { gapMs: KICK_GAP_MS });
    },
    detached() { this._detached = true; this._offIdleShake(); this._interrupt(); gkResult.clearTimers(this); },
  },
  pageLifetimes: {
    hide() { this._hidden = true; this._offIdleShake(); this._interrupt(); },
    show() { this._hidden = false; this._armIdleShake(); },
  },
  methods: {
    _tiltAccel: tiltAccel,

    /** 没开局时听摇一摇:只在整屏露着、没在跑、没在等结果、这一站还能玩时开传感器 */
    _armIdleShake() {
      const c = this.data.challenge;
      if (this.data.gres && this.data.gres.ok) return;
      if (this._idleOn || this._hidden || this._detached || !this.data.show || this.data.running || this.data.awaitingResult
        || this.data.skipped || (c && (c.success || c.disabledReason)) || this._attempt && this._attempt.phase !== 'finished') return;
      // 四个传感器接口缺一个就不听(关不掉的监听不能留);中断后不自动再开,露出整屏(show / 页面回前台)时才开
      if (!this._idleShake || typeof wx.startAccelerometer !== 'function' || typeof wx.onAccelerometerChange !== 'function'
        || typeof wx.offAccelerometerChange !== 'function' || typeof wx.stopAccelerometer !== 'function') return;
      const feed = this._idleShake;
      const listener = (res) => { if (this._idleTick === listener && this._idleOn && feed) feed(res); };
      // L02-031:传感器走共用的 holdAccelerometer —— 故事流里的内嵌硬币 / 骰子还握着它时,这里放手不会把它关死
      const release = holdAccelerometer(wx, listener);
      if (!release) return;
      this._idleTick = listener; this._idleOn = true; this._idleRelease = release;
    },
    _offIdleShake() {
      if (!this._idleOn) return;
      const release = this._idleRelease;
      this._idleOn = false; this._idleTick = null; this._idleRelease = null;
      if (release) release();
    },
    _onIdleShake() {
      if (!this._idleOn) return;
      motion.haptic({ reducedMotion: this.data.reducedMotion, type: 'medium' });
      this.onStart();
    },
    /** 跑动中摇一下:球被踢一脚(随机方向的冲量)+ 震动。只改速度,撞击仍由撞边判定 */
    _kick(rand) {
      if (!this._attempt || this._attempt.phase !== 'running' || !this.data.running) return false;
      const r = typeof rand === 'function' ? rand : Math.random;
      const a = r() * Math.PI * 2;
      this._vx = (this._vx || 0) + Math.cos(a) * KICK;
      this._vy = (this._vy || 0) + Math.sin(a) * KICK;
      motion.haptic({ reducedMotion: this.data.reducedMotion, type: 'medium' });
      return true;
    },

    /** ◀ ▲ ▼ ▶:给球一推(原型 b.vx += ax * 7; vibrate(6))。只改速度,撞击仍由撞边判定、服务端按时间封顶复核 */
    onNudge(e) {
      // r7 评审(原型没有「开始」):没在跑时按方向键就是开局;已经撞够了的不再开
      if (!this._attempt || this._attempt.phase !== 'running' || !this.data.running) {
        if (!(this.data.gres && this.data.gres.ok)) this.onStart();
        return;
      }
      const d = (e && e.currentTarget && e.currentTarget.dataset) || {};
      const k = NUDGE * ((this._w || 320) / 320);
      this._vx = (this._vx || 0) + (Number(d.ax) || 0) * k;
      this._vy = (this._vy || 0) + (Number(d.ay) || 0) * k;
      motion.haptic({ reducedMotion: this.data.reducedMotion, type: 'light' });   // 原型 vibrate(6)
    },

    _stop() {
      if (this._timer) clearInterval(this._timer);
      if (this._watchdog) clearTimeout(this._watchdog);
      if (this._skipT) clearTimeout(this._skipT);
      this._timer = null; this._watchdog = null; this._skipT = null;
    },
    _offTilt() {
      // Relinquish ownership before calling platform APIs: they may fail synchronously.
      const release = this._tiltRelease;
      this._onTilt = null; this._tiltRelease = null;
      if (!this._tiltOn) return;
      this._tiltOn = false;
      if (release) release();   // L02-031:共用传感器,最后一个放手的才真正关
    },
    _interrupt(after, notice) {
      const interrupted = this._attempt && (this._attempt.phase === 'preparing' || this._attempt.phase === 'running');
      const stage = this._attempt ? this._attempt.stage : this.selectComponent('#cy-play-stage');
      this._attempt = null; // invalidate before cleanup or any reentrant callback
      this._stop(); this._offTilt();
      this._gx = 0; this._gy = 0; this._vx = 0; this._vy = 0; this._zero = null;
      if (stage) stage._stopAll();
      this._retiredStage = stage;
      // Keyed replacement isolates even an already queued child calibration/deadline callback.
      // It must never run against the stage used by the next attempt.
      const key = this.data.stageKeys[0] + 1;
      this.setData({ running: false, stageKeys: [key],
        localNotice: notice !== undefined ? notice : (interrupted ? '本次已中断，重新开始会重新校准。' : this.data.localNotice) }, () => {
        if (this.data.stageKeys[0] !== key || this._detached) return;
        const host = this.selectOwnerComponent && this.selectOwnerComponent();
        if (this.data.show && !this._closed && host && host._syncOutcome) host._syncOutcome(true, host.data.kit);
        if (after) after();
      });
    },
    _current(attempt) {
      return !!attempt && this._attempt === attempt && !this._hidden && !this._detached
        && !this._closed && this.data.show;
    },
    _eventAttempt(e) {
      const attempt = this._attempt;
      return this._current(attempt) && e && e.currentTarget && e.currentTarget.dataset
        && String(e.currentTarget.dataset.stageKey) === String(attempt.key) ? attempt : null;
    },
    /* 真机 1219 z24:读不到倾斜(开不起来 / 没读数 / 读数断了)不再中断这一局 —— 放掉传感器、倾斜归零,
       接着用 ◀ ▲ ▼ ▶ 推球(原型「倾斜手机，或点下面的方向键」,方向键本来就是一条完整的玩法)。
       撞击数照旧由服务端按真实经过时间封顶复核;读不到仍报 readfail,跳过与否听服务端。 */
    _sensorFailed(attempt) {
      if (!this._current(attempt) || attempt.phase !== 'running' || attempt.buttons) return;
      attempt.buttons = true;
      if (this._watchdog) clearTimeout(this._watchdog);
      this._watchdog = null; this._offTilt();
      this._tx = 0; this._ty = 0; this._zero = null;
      this.setData({ localNotice: '读不到手机倾斜，用方向键推球。' });
      cyToast('读不到手机倾斜，改用方向键');
      this.triggerEvent('readfail');
    },
    /* 跳过由服务端判(次数、作者开关或队长放行都在服务端),这里只发请求 */
    onSkip() {
      if (!this.data.canSkip || this.data.skipped || this.data.running || this.data.awaitingResult
        || this._attempt && this._attempt.phase !== 'finished' || this._skipping) return;
      this._skipping = true;
      if (this._skipT) clearTimeout(this._skipT);
      this._skipT = setTimeout(() => { this._skipT = null; this._skipping = false; }, 1500);
      this.triggerEvent('skip');
    },
    _armWatchdog(attempt) {
      if (this._watchdog) clearTimeout(this._watchdog);
      this._watchdog = setTimeout(() => this._sensorFailed(attempt), SENSOR_GAP_MS);   // 只在还读着倾斜时看门
    },

    _measure() {
      let info = null;
      try { info = wx.getWindowInfo ? wx.getWindowInfo() : (wx.getSystemInfoSync ? wx.getSystemInfoSync() : null); } catch (e) { info = null; }
      info = info || { windowWidth: 375, windowHeight: 700 };
      // 整屏用窗口四边，内嵌沿用 .bl__field 的尺寸
      this._w = this.data.inline ? FIELD_W_RPX * info.windowWidth / 750 : info.windowWidth;
      this._h = this.data.inline ? FIELD_H_RPX * info.windowWidth / 750 : info.windowHeight || 700;
      /* rpx → px:750rpx = 屏宽,所以 1rpx = windowWidth/750 px。
         写死 R/2 只在 375pt 的屏上对,窄屏球会偏大、宽屏偏小 —— 而这一屏
         的判定是「球撞到边几次」,球的大小直接改变难度。 */
      this._r = (this.data.inline ? R : 25) * (info.windowWidth / 750);
    },

    onStart() {
      if (this.data.skipped) return;   // 第十一轮 i1:跳过的站不再开局(服务端也拒)
      if (this._hidden || this._detached || this._closed || !this.data.show || this._attempt && this._attempt.phase !== 'finished'
        || this.data.running || this.data.awaitingResult
        || this.data.challenge && (this.data.challenge.success || this.data.challenge.disabledReason)) return;
      if (this._attempt && this._attempt.phase === 'finished') {
        this._interrupt(() => this.onStart()); return;
      }
      const stage = this.selectComponent('#cy-play-stage');
      if (!stage || stage === this._retiredStage) return;
      this._offIdleShake();   // 校准 / 开跑要独占传感器
      if (this.data.gres) gkResult.reset(this);   // 再开一局:上一局那行结果收掉
      this._closed = false;
      this.setData({ localNotice: '' });
      this._zero = null;
      this._attempt = { stage, key: this.data.stageKeys[0], phase: 'preparing', lastFrame: null };
      stage.begin();
    },

    /** Only this keyed stage's calibration/countdown may start its sensor. */
    onRun(e) {
      const attempt = this._eventAttempt(e);
      if (!attempt || attempt.phase !== 'preparing') return;
      attempt.phase = 'running';
      attempt.startedAt = Date.now();
      this._measure();
      this._x = this._w / 2; this._y = this._h * (this.data.inline ? .5 : .35);
      this._vx = 0; this._vy = 0; this._gx = 0; this._gy = 0; this._tx = 0; this._ty = 0; this._lastHit = 0;
      this._hits = 0; this._submitted = false;
      this.setData({ hits: 0, running: true, trail: [], edge: '', ball: { x: this._x, y: this._y } });
      if (typeof wx.startAccelerometer !== 'function' || typeof wx.onAccelerometerChange !== 'function'
        || typeof wx.offAccelerometerChange !== 'function' || typeof wx.stopAccelerometer !== 'function') {
        this._sensorFailed(attempt);
      }
      const listener = (res) => {
        if (!this._current(attempt) || attempt.phase !== 'running' || attempt.buttons || !finiteTilt(res)) return;
        const now = Date.now();
        const previous = attempt.lastFrame === null ? attempt.startedAt : attempt.lastFrame;
        if (now - previous >= SENSOR_GAP_MS) { this._sensorFailed(attempt); return; }
        attempt.lastFrame = now;
        this._armWatchdog(attempt);
        if (!this._zero) { this._zero = { x: res.x, y: res.y }; return; }
        if (this._runShake) this._runShake(res);
        const a = tiltAccel(res, this._zero);
        this._tx = a.gx; this._ty = a.gy;
      };
      if (!attempt.buttons) {
        // Own the exact listener before registration/start can call a synchronous failure.
        this._onTilt = listener; this._tiltOn = true;
        // L02-031:走共用的 holdAccelerometer(读数只给最上面那个持有者);开不起来 = 改用方向键,看门狗兜住没有读数
        const release = holdAccelerometer(wx, listener, () => this._sensorFailed(attempt));
        if (!release) { this._tiltOn = false; this._onTilt = null; this._sensorFailed(attempt); }
        else if (attempt.buttons) release();   // 同步回 fail:已经放过手,这里幂等
        else this._tiltRelease = release;
      }
      if (!this._current(attempt)) return;
      /* Preserve the existing server start/submit protocol. No result is sent on interruption. */
      // 开表那一刻手里的号是上一局的;只有这次开表后服务端新发的号才随成绩交
      attempt.attemptAtRun = this.data.attemptId;
      this.triggerEvent('start');
      if (!this._current(attempt)) return;
      if (!attempt.buttons) this._armWatchdog(attempt);
      this._timer = setInterval(() => { if (this._current(attempt)) this._step(); }, STEP_MS);
    },

    _step() {
      const attempt = this._attempt;
      if (!this._current(attempt) || !this.data.running) return;
      // 读数断了(看门狗还没轮到)也先改用方向键;没读到第一帧时倾斜为 0,方向键照样推得动球
      const previous = attempt.lastFrame === null ? attempt.startedAt : attempt.lastFrame;
      if (!attempt.buttons && Date.now() - previous >= SENSOR_GAP_MS) this._sensorFailed(attempt);
      // 原型一帧 = 1/60s;慢放时每一步只走 1/motionScale 帧
      const f = 1 / motionScale();
      const s = (this._w || PROTO_W) / PROTO_W;
      const lerp = 1 - Math.pow(1 - GR_LERP, f);
      this._gx += ((this._tx || 0) - (this._gx || 0)) * lerp;
      this._gy += ((this._ty || 0) - (this._gy || 0)) * lerp;
      this._vx += this._gx * TILT_ACCEL * s * f;
      const full = !this.data.inline;
      // 团队按撞击数累计进度，沿用原重力、阻尼和反弹系数
      const free = full && !(this.data.sharedChallenge && this.data.challenge);
      this._vy += (this._gy * TILT_ACCEL + (free ? 0 : GRAVITY)) * s * f;
      const fr = Math.pow(free ? .999 : FRICTION, f);
      this._vx *= fr; this._vy *= fr;
      this._x += this._vx * f; this._y += this._vy * f;

      const r = this._r;
      const bounce = v => free ? -v * .98 + (Math.random() - .5) * .5 : -v * RESTITUTION;
      let wall = false;
      if (this._x < r || this._x > this._w - r) { this._x = Math.max(r, Math.min(this._w - r, this._x)); this._vx = bounce(this._vx); wall = this._x === r ? 'left' : 'right'; }
      if (this._y < r || this._y > this._h - r) { this._y = Math.max(r, Math.min(this._h - r, this._y)); this._vy = bounce(this._vy); wall = this._y === r ? 'top' : 'bottom'; }
      const now = Date.now();
      const hit = wall && now - (this._lastHit || 0) > HIT_GAP_MS * motionScale()
        && Math.hypot(this._vx, this._vy) > HIT_MIN_SPEED * s;
      if (hit) { this._lastHit = now; this._edge = wall; }

      const bx = Math.round(this._x), by = Math.round(this._y);
      const was = this.data.ball || {};
      // L02-030:球没挪动一个像素、也没撞边,这一跳什么都不发(原来每 16ms 必发一次)
      if (!hit && was.x === bx && was.y === by && !this.data.edge) return;
      const trail = full && !this.data.reducedMotion
        ? [was].concat(this.data.trail).slice(0, 4).map((p, i) => ({ i, x: p.x, y: p.y })) : [];
      const edge = trail.length && this._lastHit && now - this._lastHit < (this.data.full ? 420 : 130) ? this._edge : '';

      if (hit) {
        this._hits += 1;
        motion.haptic({ reducedMotion: this.data.reducedMotion, type: 'light' });   // 原型 vibrate(10)
        /* 字段写死成字面量,不拼 patch 对象:UI-GATE-0 认不出动态 setData 写了哪些顶层字段 */
        this.setData({ ball: { x: bx, y: by }, hits: this._hits, trail, edge });
      } else {
        // 没撞边:撞击数没变,不带
        this.setData({ ball: { x: bx, y: by }, trail, edge });
      }

      if (hit && this._hits >= this.data.goal) this._finish(true);
    },

    _finish(won) {
      const attempt = this._attempt;
      if (!this._current(attempt) || attempt.phase !== 'running' || this._submitted) return;
      // 方向键也是正经玩法:交的只是撞击数,真伪由服务端按经过时间封顶(上面 ★),不再要求最后一帧是新鲜读数
      this._submitted = true;
      attempt.phase = 'reporting';
      this._stop(); this._offTilt();
      this.setData({ running: false, edge: '', awaitingResult: !!this.data.challenge });
      const stage = this.selectComponent('#cy-play-stage');
      if (this.data.challenge) { if (stage) stage._stopAll(); } // 本机目标和超时都不是团队成功事实。
      else if (won) {
        // 原型 api.ok('撞够了 N 次'):先摆结果行(台面 self-result 跟着它变真),再让台面记判定 ——
        // 限时停表、触感、verdict、角标填满、点阵波都还是台面那一套,只是不盖判定屏
        gkResult.ok(this, '撞够了 ' + this.data.goal + ' 次', { silent: true });
        if (stage && typeof stage.win === 'function') stage.win('撞够了 ' + this.data.goal + ' 次');
        if (stage && typeof stage.ring === 'function') stage.ring(false);
        this._setVerdict('win', stage);
      } else {
        if (stage && typeof stage.fail === 'function') stage.fail(true);
        this._setVerdict('fail', stage);
      }
      attempt.phase = 'finished';
      // L02-160: 只报撞墙次数;过没过由服务端判,本机结论不上交
      this.triggerEvent('submit', withAttempt({ hits: this._hits || 0 },
        { attemptId: freshAttempt(this.data.attemptId, attempt.attemptAtRun) }));
    },
    _setVerdict(next, targetStage) {
      const stage = targetStage || (typeof this.selectComponent === 'function' ? this.selectComponent('#cy-play-stage') : null);
      if (stage && typeof stage.setData === 'function' && (stage.data || {}).verdict !== next) stage.setData({ verdict: next });
    },
    onSubmitHits() { if (this.data.running && this.data.sharedChallenge) this._finish(false); },

    onVerdict(e) {
      const attempt = this._eventAttempt(e);
      if (!attempt || attempt.phase === 'finished') return;
      // 到点也提交本次部分撞击；去重和全队累计由服务端完成。
      if (e.detail && e.detail.kind === 'fail') this._finish(false);
      if (this._current(attempt)) this.triggerEvent('verdict', e.detail);
    },
    /** 结果行的「继续」:收起(与台面判定屏点一下同一条路) */
    onContinue() { this._closed = true; this._opened = false; this._setVerdict(''); this._interrupt(); gkResult.reset(this); this.triggerEvent('close'); },
    onClose(e) {
      if (e && (!e.currentTarget || !e.currentTarget.dataset
        || String(e.currentTarget.dataset.stageKey) !== String(this.data.stageKeys[0]))) return;
      this._closed = true; this._opened = false; this._setVerdict(''); this._interrupt(); gkResult.reset(this); this.triggerEvent('close');
    },
  },
});
