// cy-playkit-compass · 罗盘指向(原型真源:模板编辑页 v2 · playkit compass)
//
// ★ 做过就算,没有对错、不限次数 —— 与估数/预测同口径(现场感契约 §3.4)。
// ★ 判「对准并保持」不判「扫过」:手抖、边走边看会在某一帧正好压进容差区,
//   只认瞬间值等于送分。holdSeconds 就是商家要人站在那儿的那几秒。
// ★ 针角必须走**连续**轨道:朝向从 359° 回到 1° 时针只该转 2°,
//   直接拿 (target-heading) mod 360 会让针每次过正北都倒着绕一大圈。
// ★ 判定在服务端复核(容差同样验一遍),客户端只做呈现,不做裁决。
// ★ 禁止当到店凭证或有金额的完成条件 —— 罗盘读数在室内偏几十度是常事,
//   拿它换真金白银的东西,第一周就会做成一个没人能赢的活动。
//
// 2026-12-07 业主:与 HTML 原型一致(kitsC · games.js KIT.compass / games.css .cp*):240px 表盘、N/E/S/W 方位字随朝向反转、
// 红针朝上、目标圆点、对准时一圈绿;「朝向 N° · …」一行。交上去的方位永远是罗盘真实读数(不提供手动转向)。
// 2026-12-08 kitsB(原型 games.js gameApi.ok):服务端记下对准(done)后出结果行 —— 点阵勾 +「对准了，就是这个方向」+「继续」,
// 这一局里刚交上去的那次同时震一下、台面亮判定圈;重开时已是 done 就安静地摆着。内嵌 750ms 后收成「眉题 + 罗盘对准 + 结果行」。
// 原型的「◀ 左转 / 右转 ▶」是网页上代替罗盘的手动转向:手动拨出来的方位交给服务端复核就是造假读数,所以不交。
// 2026-12-09 r7 评审(照原型):没有「开始」,卡一出来就读罗盘;「◀ 左转 / 右转 ▶」+ 拖动表盘照搬 ——
// 手机报不出方向(没罗盘 / 读取失败)时由它们转盘面看方位(manual),对准只亮绿圈,不交方位;罗盘在读时它们压暗。
// 「已经看到它了」常驻:服务端放行跳过(P-23)就跳;还没放行时,读不到方向就再读一次,读得到就提示转身。

const motion = require('../../../../utils/motion.js');
// L02-162: 和其他玩法同一个减少动态效果来源(随系统设置变化,不只在挂载时读一次)
const reducedMotionBehavior = require('../../../../behaviors/reduced-motion.js');
const cyToast = require('../../../../utils/toast.js');
// C1:罗盘方位是本机自报,奖励上限只听服务端;有服务端发的挑战身份就随方位一起交
const { withAttempt, freshAttempt, rewardNote } = require('../../utils/sensor-contract.js');
const gkResult = require('../../utils/gk-result.js');
// 真机 1219 R4:罗盘开关和顶栏雷达共用一个计数 —— 谁 stop 都不再掐掉另一个的读数,另一个开着时不再撞「already started」
const compassRef = require('../../utils/compass-ref.js');

/* r17-L18:锁定轻震。两次至少隔 LOCK_TICK_GAP_MS,读数在容差边缘抖动时不连震;
   走 motion.haptic,减动效下不震(自检:不许裸调震动接口) */
const LOCK_TICK_GAP_MS = 1200;
function lockOnTick(host) {
  const now = Date.now();
  if (host._lockTickAt && now - host._lockTickAt < LOCK_TICK_GAP_MS) return false;
  host._lockTickAt = now;
  return motion.haptic({ type: 'light', reducedMotion: !!(host.data && host.data.reducedMotion) });
}

const OK_TEXT = '对准了，就是这个方向';   // 原型 api.ok(msg)
const WON_TEXT = '罗盘对准';               // 原型 api.ok(…, result)

const TICK_MS = 100;
/* 真机 1219(K2):安卓手持不动时罗盘回调会被限频到 1s 上下,原来 500ms 没来一帧就判「读不到」、永久转手动。
   首帧从开读(runAt)起算,不从开局倒数前算 —— 倒数本身就要 3 秒,原来第一帧一到就已经超时。 */
const FIRST_FRAME_MS = 5000;
const FRAME_GAP_MS = 1500;
const EMA_ALPHA = 0.35;
const EMA_SNAP_DEG = 45;
const GRACE_MS = 350;
const DRIFT_FALLBACK_MS = 20000;
const MANUAL_START_OFF = 110;   // 原型开局朝向 200°、目标 90°:手动盘面从偏 110° 开始
const SPIN_MS = 33;             // 原型按住连转 1.6°/帧(60fps)≈ 96°/s
const SPIN_STEP = 3.2;
const TAP_STEP = 15;            // 原型点一下 15°
const DRAG_K = .8;              // 原型拖动 0.8°/px

/** 两方位角的最小夹角。与服务端 angleDiff 同口径:359° 与 1° 相差 2° 而不是 358°。 */
function angleDiff(a, b) {
  const raw = Math.abs((((a - b) % 360) + 360) % 360);
  return Math.min(raw, 360 - raw);
}

/** 归一到 0-359(提交前用,服务端门禁认这个区间)。 */
function normalize(deg) {
  return ((Math.round(deg) % 360) + 360) % 360;
}

/** 连续针角:在等价角度里挑离上一帧最近的那个,针就永远走短弧。 */
function continuous(target, prev) {
  let deg = ((target % 360) + 360) % 360;
  if (prev == null) return deg;
  while (deg - prev > 180) deg -= 360;
  while (deg - prev < -180) deg += 360;
  return deg;
}

/** 目标相对当前朝向的带符号夹角,落在 [-180, 180):正 = 目标在右手边(往右转朝向变大)。 */
function signedDelta(target, heading) {
  return ((((target - heading) % 360) + 540) % 360) - 180;
}

/** 轻量环形 EMA 平滑:小幅磁场抖动(<45°)滤平防单帧跳变,大幅转向(≥45°)直接跟手不滞后。 */
function smoothHeading(raw, prev) {
  const dir = ((raw % 360) + 360) % 360;
  if (typeof prev !== 'number' || !Number.isFinite(prev)) return dir;
  const delta = signedDelta(dir, prev);
  if (Math.abs(delta) >= EMA_SNAP_DEG) return dir;
  return (((prev + EMA_ALPHA * delta) % 360) + 360) % 360;
}

/** 读数不稳:Android 给枚举串;iOS 的 accuracy 是相对磁北的偏角、不表精度,不据此判 */
const LOW_ACCURACY = ['low', 'unreliable', 'no-contact'];
function isLowAccuracy(accuracy) {
  return typeof accuracy === 'string' && LOW_ACCURACY.indexOf(accuracy) !== -1;
}

Component({
  behaviors: [reducedMotionBehavior],
  properties: {
    show: { type: Boolean, value: false },
    kicker: { type: String, value: '' },
    target: { type: Number, value: 0 },        // 商家选定的目标方位角 0-359
    tolerance: { type: Number, value: 15 },
    holdSeconds: { type: Number, value: 3 },
    hint: { type: String, value: '' },
    done: { type: Boolean, value: false },     // 进来就对准过:只读状态,不再收
    // C1:服务端发的挑战身份(0 = 没有,照旧只交方位)与奖励上限(空 = 服务端没说,不承诺)
    attemptId: { type: Number, value: 0 },
    rewardCeiling: { type: String, value: '' },
    // P-23:服务端说本人能跳过(读取失败两次 + 作者允许或队长放行);skipped = 这一站是跳过的
    canSkip: { type: Boolean, value: false },
    skipped: { type: Boolean, value: false },
  },
  data: {
    stageKeys: [0],
    phase: 'idle',       // idle = 还没开始 / run = 表在走
    heading: 0,          // 当前朝向(「朝向 N°」)
    needleDeg: 0,        // 目标圆点的连续转角(目标 - 朝向),transform 用它
    aligned: false,
    noData: false,
    waiting: false, // 罗盘开起来了还没来第一帧(安卓放着不动只在变化时回调):「正在读方向… 转一转手机」,不说读不到
    stale: false,   // 读到过方向、这会儿没新读数(手机放着不动):留着最后的朝向,提示转一转
    roseDeg: 0,          // 方位字反转角(连续轨道,同上)
    hasHeading: false,   // 拿到过朝向才画目标圆点,没朝向时它的位置是假的
    lowAccuracy: false,
    driftHint: false,
    rewardNote: '',
    reported: false,     // 本机保持满了、方位已交上去,服务端还没记下:只说「交上去了」,不先摆对勾
    gres: null,          // 结果行(utils/gk-result.js)
    gkWon: '',
    gkFlash: false,
  },
  observers: {
    rewardCeiling(value) { this.setData({ rewardNote: rewardNote(value) }); },
    // L02-035
    show(v) {
      if (!v) { this._awaitDone = false; if (!this.data.done) this._sent = false; this._abort(); return; }
      this._closed = false;
      // 原型没有「开始」:卡一出来就读罗盘;第一帧先摆手动盘面,不露端正的 N/E/S/W
      // 页面每回写一次 kit 这条都会再跑(同值也跑):已经在读罗盘就别再把盘面拽回手动
      if (!this.data.done && !this._manual && !this._attempt && !this._awaitDone) this._enterManual();
      // 真机 1219:上一行刚把 manual 置真,这里原来又要求 !manual —— 卡一出来从不自动读罗盘,只剩「读不到方向」
      if (typeof wx.nextTick === 'function') wx.nextTick(() => { if (this.data.show && !this.data.done && !this._attempt && !this._sent && !this.data.noData) this.onStart({ auto: true }); });
    },
    done(v) {
      if (!v) this._setVerdict('');
      else if (this._attempt) this._abort();
    },
    skipped(v) { if (v) { this._awaitDone = false; this._setVerdict(''); } },
    // 结果行只跟服务端的 done 走(本机保持满了只是把方位交上去,不算数)
    'show, done, skipped': function (show, done, skipped) {
      if (!(show && done && !skipped)) { gkResult.reset(this); return; }
      this._setVerdict('win');
      if (this._awaitDone) {
        this._awaitDone = false;
        this.triggerEvent('verdict', { kind: 'win' });
      }
      if (this.data.gres && this.data.gres.ok) return;
      const fresh = this._sent === true;   // 这一局里刚交上去的那次被记下了
      gkResult.ok(this, OK_TEXT, { silent: !fresh, won: WON_TEXT });
    },
  },
  lifetimes: {
    attached() {
      const owner = this.selectOwnerComponent && this.selectOwnerComponent();
      const d = owner && owner.data || {};
      const page = owner && owner.selectOwnerComponent && owner.selectOwnerComponent();
      const host = d.lookClass != null ? d : page && page.data || {};
      const full = !this.data.inline && !d.inline && !d.carol && !host.carol;
      const look = host.lookClass || '';
      const baseLook = !look || (/\blook--stardust\b/.test(look) && !/\blook-palette--(?!default\b)/.test(look));
      this.setData({ full, baseLook });
    },
    ready() {
      if (this.data.show && this.data.done && !this.data.skipped) this._setVerdict('win');
    },
    detached() { this._detached = true; this._abort(); this._spinStop(); gkResult.clearTimers(this); },
  },
  // 切后台停表:罗盘事件在后台会被限频,回来那一帧的间隔可能好几秒 ——
  // 不夹住的话等于「揣兜里那半分钟」白赚保持时长(与 quiethold 同一条)
  pageLifetimes: {
    hide() {
      this._hidden = true;
      if (!this.data.full || (!this.data.done && !this._awaitDone)) this._abort();
    },
    show() {
      this._hidden = false;
      if (this.data.full && this.data.show && !this.data.done && !this.data.skipped && !this._sent && !this._attempt) {
        this.onStart({ auto: true });
      }
    },
  },
  methods: {
    _angleDiff: angleDiff,       // 纯算法出口,供单测
    _normalize: normalize,
    _continuous: continuous,
    _signedDelta: signedDelta,
    _isLowAccuracy: isLowAccuracy,

    _current(attempt) {
      return !!attempt && this._attempt === attempt && !this._hidden && !this._closed
        && !this._detached && this.data.show;
    },
    _eventAttempt(e) {
      const attempt = this._attempt;
      return this._current(attempt) && e && e.currentTarget && e.currentTarget.dataset
        && String(e.currentTarget.dataset.stageKey) === String(attempt.key) ? attempt : null;
    },
    _stop() {
      if (this._timer) clearInterval(this._timer);
      if (this._watchdog) clearTimeout(this._watchdog);
      this._timer = null; this._watchdog = null;
    },
    _stopCompass() {
      const cb = this._cb;
      this._cb = null;
      if (!this._listening) return;
      this._listening = false;
      try { if (cb && wx.offCompassChange) wx.offCompassChange(cb); } catch (e) { /* invalidated callback is inert */ }
      if (this._compassOn) { this._compassOn = false; compassRef.stop(wx); }
    },
    _abort() {
      if (this._skipT) { clearTimeout(this._skipT); this._skipT = null; }
      this._spinStop(); this._dragX = null;
      const stage = this._attempt ? this._attempt.stage : this.selectComponent('#cy-play-stage');
      this._attempt = null;
      this._stop(); this._stopCompass();
      this._heading = null; this._held = 0;
      if (stage) stage._stopAll();
      this._retiredStage = stage;
      this.setData({
        // L02-035: 只有服务端记下了才停在 done。交出去但没记上，收起后仍是待命，可以再交。
        stageKeys: [this.data.stageKeys[0] + (this.data.show && this.data.done ? 0 : 1)], phase: this._sent && this.data.done ? 'done' : 'idle',
        aligned: false, noData: false, waiting: false, stale: false, hasHeading: false, lowAccuracy: false, driftHint: false, reported: false,
      });
      this._manual = false;
    },
    _failed(attempt, unsupported) {
      if (!this._current(attempt) || attempt.phase === 'reporting' || attempt.phase === 'done') return;
      if (attempt.frames > 0) return;   // 真机 1219 R4:读数来过就是开起来了,不管 startCompass 怎么回
      this._abort();
      this.setData({ noData: !this._everHeading });   // K-R2-2:这张卡上读到过方向就不说「读不到」,停在「正在读方向…」
      this._enterManual();
      // 卡一出来自动读的那次失败不弹(弹出来会压住左转 / 右转):盘面已交给手动,两颗按钮亮起来就是信号;玩家自己点的重试才明说
      if (!attempt.auto) cyToast('方向读取失败，请重试或退出');
      // P-23:失败次数由服务端记,够两次后它才会给出「跳过这一站」
      this.triggerEvent('readfail', unsupported ? { unsupported: true } : {});
    },
    /* 真机 1219 R4:startCompass 回 fail 不立刻判读不到 —— 有的机型罗盘已被别处(顶栏雷达)开着时回 fail 或不回,读数其实照来。
       等一小会儿:有读数就照常开读(cb 里把读数当成功),没有才判失败 */
    _startFail(attempt) {
      if (!this._current(attempt) || attempt.frames > 0) return;
      attempt.succeeded = false;
      this._armWatchdog(attempt, FRAME_GAP_MS);
    },
    _armWatchdog(attempt, ms) {
      if (this._watchdog) clearTimeout(this._watchdog);
      this._watchdog = setTimeout(() => { this._watchdog = null; this._noFrame(attempt); }, ms);
    },
    /* 真机 1219 R3:到点还没有第一帧。startCompass 自己没回成功(失败 / 悬着)才算读不到;
       开成功了只是还没读数(安卓罗盘只在变化时回调,手机放着不动第一帧可以很久)⇒ 留在「正在读方向… 转一转手机」,
       卡不收、罗盘不停,读数一到照常接。仍报一次 readfail,服务端照旧累计「跳过这一站」的门槛。 */
    _noFrame(attempt) {
      if (!this._current(attempt) || attempt.phase === 'reporting' || attempt.phase === 'done') return;
      if (!attempt.succeeded) { this._failed(attempt); return; }
      if (attempt.frames > 0 || attempt.noFrameNotified) return;
      attempt.noFrameNotified = true;
      if (!this.data.waiting) this.setData({ waiting: true });
      this.triggerEvent('readfail', {});
    },
    _fresh(attempt) {
      return this._current(attempt) && typeof attempt.lastFrame === 'number'
        && Number.isFinite(attempt.lastFrame) && Date.now() - attempt.lastFrame < FRAME_GAP_MS;
    },

    onStart(opts) {
      if (this._hidden || this._closed || this._detached || !this.data.show || this.data.done || this.data.skipped) return;
      // L02-035: 上一发没被服务端记下（网络或冲突）。锁只挡同一次保持里的连交，不挡再来一次。
      if (this._sent && !this._attempt) this._sent = false;
      if (this._sent || this._attempt) return;
      const stage = this.selectComponent('#cy-play-stage');
      if (!stage || stage === this._retiredStage) return;
      const attempt = this._attempt = { stage, key: this.data.stageKeys[0], phase: 'starting',
        startedAt: Date.now(), runAt: 0, lastFrame: null, frames: 0, lastAligned: false, unalignedSince: null, driftNotified: false, startReturned: false, succeeded: false,
        auto: !!(opts && opts.auto === true) };
      this._heading = null; this._held = 0; this._lowAccuracy = false;
      this._prevNeedle = null; this._prevRose = null;
      this._spinStop();
      this.setData({ phase: 'idle', hasHeading: false, noData: false, waiting: false, stale: false, aligned: false, lowAccuracy: false, driftHint: false, reported: false });
      // 原型一打开就是转过去的表盘 + 目标点 +「朝向 N° · 按住左转 / 右转…」:第一帧罗盘读数到之前先摆手动盘面(只看不交),读数一到 _tick 收掉 manual
      this._enterManual();
      if (typeof wx.startCompass !== 'function' || typeof wx.onCompassChange !== 'function'
        || typeof wx.offCompassChange !== 'function' || typeof wx.stopCompass !== 'function'
        || typeof this.data.target !== 'number' || !Number.isFinite(this.data.target)) {
        // 这台设备根本没有罗盘接口:再读也是零,和「拒绝授权」同口径一次就够门槛
        this._failed(attempt, typeof wx.startCompass !== 'function' || typeof wx.onCompassChange !== 'function'
          || typeof wx.offCompassChange !== 'function' || typeof wx.stopCompass !== 'function'); return;
      }
      this._target = ((this.data.target % 360) + 360) % 360;
      const accept = () => {
        if (!this._current(attempt) || !attempt.startReturned || !attempt.succeeded || attempt.phase !== 'starting') return;
        attempt.phase = 'preparing';
        stage.begin();
        // 真机 1219 R3:开表靠台面回一声 run(onRun)。内嵌在故事流里时那一声没回来,phase 停在 preparing,
        // 每一帧读数都被丢掉、5 秒后判「读不到方向」。罗盘不倒数不校准:startCompass 成功就直接开读,run 晚到了 onRun 自己让开
        if (this._current(attempt) && attempt.phase === 'preparing') this._runAttempt(attempt);
      };
      const cb = (res) => {
        if (!this._current(attempt)) return;
        // 真机 1219 R4:收到有效读数就是罗盘开起来了 —— startCompass 回没回成功(另一处开着时可能回 fail 或不回)都照常开读
        if ((attempt.phase === 'starting' || attempt.phase === 'preparing') && res && typeof res.direction === 'number' && Number.isFinite(res.direction)) {
          attempt.succeeded = true; attempt.startReturned = true;
          if (attempt.phase === 'starting') accept(); else this._runAttempt(attempt);
        }
        if (!this._current(attempt) || attempt.phase !== 'run') return;
        if (!res || typeof res.direction !== 'number' || !Number.isFinite(res.direction)) {
          attempt.lastAligned = false; this._held = 0;
          this.setData({ aligned: false, hasHeading: false });
          return;
        }
        const now = Date.now();
        const gap = now - (attempt.lastFrame === null ? (attempt.runAt || attempt.startedAt) : attempt.lastFrame);
        // 真机 1219 R2 / R3:安卓手机放着不动就不再回调;第一帧来得晚、或停了一会儿再来的那一帧都照常收,不判「读不到」
        if (attempt.lastFrame !== null && gap >= FRAME_GAP_MS) { this._held = 0; attempt.lastAligned = false; attempt.unalignedSince = null; }   // 停过之后保持从头算:静默那段不算「保持住」
        const rawDirection = ((res.direction % 360) + 360) % 360;
        const direction = smoothHeading(rawDirection, this._heading);
        const tol = this._tolerance();
        const diff = angleDiff(direction, this._target);
        const aligned = diff <= tol;
        // Only measured sample pairs earn time. Repeating a timer against one sample earns none.
        // 350ms 容错窗:容差边缘单帧磁场抖动暂停累加不立即清零;超过 350ms 或明显转离(diff > 2*tol)立即清零。
        if (aligned) {
          attempt.unalignedSince = null;
          if (attempt.lastFrame !== null && (attempt.lastAligned || this._held > 0)) {
            this._held += Math.max(0, Math.min(0.1, gap / 1000));
          }
        } else if (diff <= tol * 2 && this._held > 0) {
          if (attempt.unalignedSince === null) attempt.unalignedSince = now;
          if (now - attempt.unalignedSince >= GRACE_MS) {
            this._held = 0;
            attempt.unalignedSince = null;
          }
        } else {
          this._held = 0;
          attempt.unalignedSince = null;
        }
        attempt.lastFrame = now; attempt.lastAligned = aligned; attempt.frames += 1; this._everHeading = true;
        this._heading = direction; this._lowAccuracy = isLowAccuracy(res.accuracy);
        if (this._watchdog) { clearTimeout(this._watchdog); this._watchdog = null; }   // 有过读数:之后的静默只提示「转一转手机」,不再判失败
        if (this.data.stale || this.data.waiting || this.data.noData) this.setData({ stale: false, waiting: false, noData: false });
      };
      this._cb = cb; this._listening = true;
      this._armWatchdog(attempt, FIRST_FRAME_MS);
      try {
        wx.onCompassChange(cb);
        if (!this._current(attempt)) return;
        this._compassOn = true;
        compassRef.start(wx, {
          success: () => { if (attempt.frames === 0 || !attempt.succeeded) { attempt.succeeded = true; accept(); } },
          fail: () => this._startFail(attempt),
        });
        attempt.startReturned = true;
      } catch (error) { this._failed(attempt); return; }
      accept();
    },

    onRun(e) {
      const attempt = this._eventAttempt(e);
      if (!attempt || attempt.phase !== 'preparing' || this._sent || this.data.done) return;
      this._runAttempt(attempt);
    },
    _runAttempt(attempt) {
      if (!attempt || attempt.phase !== 'preparing' || this._sent || this.data.done) return;
      attempt.phase = 'run';
      attempt.runAt = Date.now();
      attempt.driftNotified = false;
      attempt.unalignedSince = null;
      this.setData({ phase: 'run', aligned: false, noData: false, stale: false,
        hasHeading: false, lowAccuracy: false, driftHint: false });
      this._armWatchdog(attempt, FIRST_FRAME_MS);   // 首帧看门狗从开读这一刻重新起算
      this._timer = setInterval(() => { if (this._current(attempt)) this._tick(); }, TICK_MS);
      // 罗盘不计时,开表只为领服务端这一次的挑战身份;开表那一刻手里的号是上一次的,不算
      attempt.attemptAtRun = this.data.attemptId;
      this.triggerEvent('start');
    },
    _tolerance() {
      const t = this.data.tolerance;
      return typeof t === 'number' && Number.isFinite(t) && t > 0 ? t : 15;
    },

    _holdTotal() {
      const h = this.data.holdSeconds;
      return typeof h === 'number' && Number.isFinite(h) && h > 0 ? h : 1;
    },

    _tick() {
      const attempt = this._attempt;
      if (!this._current(attempt) || this._sent || attempt.phase !== 'run' || this.data.phase !== 'run') return;
      const now = Date.now();
      if (attempt.lastFrame === null) {
        if (now - (attempt.runAt || attempt.startedAt) >= FIRST_FRAME_MS) this._noFrame(attempt);
        return;
      }
      // 读到过方向:停在最后那个朝向上,提示转一转(K-R2-2);保持只认真读数,静默不累计
      const stale = !this._fresh(attempt);
      if (stale !== !!this.data.stale) this.setData({ stale });
      if (attempt.unalignedSince !== null && now - attempt.unalignedSince >= GRACE_MS) {
        this._held = 0;
        attempt.unalignedSince = null;
      }
      if (!attempt.driftNotified && attempt.runAt > 0 && now - attempt.runAt >= DRIFT_FALLBACK_MS) {
        attempt.driftNotified = true;
        this.setData({ driftHint: true });
        this.triggerEvent('readfail', { drift: true });
      }
      const target = this._target;
      const eff = this._heading;
      const aligned = (!this.data.full || !stale) && angleDiff(eff, target) <= this._tolerance();
      const needle = continuous(target - eff, this._prevNeedle);
      this._prevNeedle = needle;
      const rose = continuous(-eff, this._prevRose);
      this._prevRose = rose;

      if (aligned && this._held >= this._holdTotal() && attempt.frames >= 2) { this._finish(); return; }
      // r17-L18(G2 honourable):刚压进容差的那一帧轻震一下(锁定感),出圈再进才会再震;不是判对,判对的触感仍跟服务端结果行
      if (aligned && !this.data.aligned) lockOnTick(this);

      const d = this.data;
      const heading = normalize(eff);
      // L02-143: 每 100ms 只有目标圆点和方位字一定在转;其余几项没变就不跟着过桥
      const cur = [heading, true, aligned, this._lowAccuracy];
      if (cur.every((v, i) => v === [d.heading, d.hasHeading, d.aligned, d.lowAccuracy][i])) {
        if (needle !== d.needleDeg || rose !== d.roseDeg) this.setData({ needleDeg: needle, roseDeg: rose });
        return;
      }
      this._manual = false;   // 罗盘读数接手,手动盘面让位
      this.setData({
        heading,
        needleDeg: needle,
        roseDeg: rose,
        hasHeading: true,
        aligned,
        lowAccuracy: this._lowAccuracy,
      });
    },

    _finish() {
      const attempt = this._attempt;
      if (!this._fresh(attempt) || attempt.phase !== 'run' || this._sent || attempt.frames < 2
        || this._held < this._holdTotal() || typeof this._heading !== 'number' || !Number.isFinite(this._heading)
        || angleDiff(this._heading, this._target) > this._tolerance()) return;
      const bearing = normalize(this._heading);
      this._stop(); this._stopCompass();
      this._sent = true; attempt.phase = 'reporting';
      // 本地保持满了先报上去。服务端还没把这一站记成 done 时，不能停在 done 上让人交不了第二次。
      const recorded = this.data.done === true;
      this.setData({ phase: recorded ? 'done' : 'idle', reported: true, heading: bearing, hasHeading: true,
        needleDeg: continuous(this._target - this._heading, this._prevNeedle), roseDeg: continuous(-this._heading, this._prevRose) });
      // 这一下不震:判对的触感跟着结果行(服务端 done 到了才出,原型 api.ok),不在本地保持满的这一刻
      const stage = attempt.stage;
      if (!this.data.full || recorded) {
        if (stage && typeof stage.win === 'function') stage.win('对准了，保持了 ' + this._holdTotal() + ' 秒', { noHaptic: true });
        this._setVerdict('win', stage);
      } else this._awaitDone = true;   // 整屏的事件与反馈一起等 done 回执。
      attempt.phase = 'done';
      if (this._current(attempt)) this.triggerEvent('submit', withAttempt({ bearing },
        { attemptId: freshAttempt(this.data.attemptId, attempt.attemptAtRun) }));
      if (!this.data.done && this._attempt === attempt) {
        if (stage && stage._stopAll) stage._stopAll();
        this._attempt = null;
      }
    },

    /* P-23:跳过由服务端判(次数、作者开关或队长放行都在服务端),这里只发请求。
       原型「已经看到它了」常驻:还没放行时,读不到方向就再读一次,读得到就提示转身 */
    onSkip() {
      if (!this.data.done && this._sent && !this._attempt) this._sent = false;
      if (this.data.done || this.data.skipped || this._sent || this._skipping) return;
      if (!this.data.canSkip) {
        if (this._manual || !this._attempt) this.onStart();
        else cyToast('转身对准它就行');
        return;
      }
      if (this._attempt) this._abort();
      this._skipping = true;
      if (this._skipT) clearTimeout(this._skipT);
      this._skipT = setTimeout(() => { this._skipT = null; this._skipping = false; }, 1500);
      this.triggerEvent('skip');
    },

    /* ---- 手动盘面(原型 hd / spin / dragX):只在手机报不出方向时转,只看不交 ---- */
    _enterManual() {
      if (this.data.done || !this.data.show) return;
      const target = Number.isFinite(this.data.target) ? this.data.target : 0;
      this._target = ((target % 360) + 360) % 360;
      if (this.data.full) {
        this.setData({ roseDeg: 0, needleDeg: 0, aligned: false });
        return;
      }
      this._manualHd = normalize(this._target + MANUAL_START_OFF);
      this._prevNeedle = null; this._prevRose = null;
      this._paintManual(true);
    },
    _paintManual(enter) {
      if (enter) this._manual = true;   // 手机报不出方向:手动盘面(只看不交)
      const hd = this._manualHd;
      const needle = continuous(this._target - hd, this._prevNeedle);
      const rose = continuous(-hd, this._prevRose);
      this._prevNeedle = needle; this._prevRose = rose;
      // hasHeading 只指罗盘真读数,手动盘面另走 manual
      this.setData({ heading: normalize(hd), needleDeg: needle, roseDeg: rose,
        aligned: angleDiff(hd, this._target) <= this._tolerance() });
    },
    _turn(deg) {
      if (!this._manual) return;
      this._manualHd = ((this._manualHd + deg) % 360 + 360) % 360;
      this._paintManual();
    },
    _spinStop() { if (this._spinT) clearInterval(this._spinT); this._spinT = null; },
    // 2026-12-10 业主:罗盘不要左转 / 右转按钮,也不拖表盘 —— 对应的 6 个手势处理已删,只跟手机罗盘走

    _setVerdict(next, targetStage) {
      const stage = targetStage || (typeof this.selectComponent === 'function' ? this.selectComponent('#cy-play-stage') : null);
      if (stage && typeof stage.setData === 'function' && (stage.data || {}).verdict !== next) stage.setData({ verdict: next });
    },
    onVerdict(e) {
      const attempt = this._eventAttempt(e);
      if (attempt && attempt.phase === 'reporting') this.triggerEvent('verdict', e.detail);
    },
    onClose(e) {
      if (e && (!e.currentTarget || !e.currentTarget.dataset
        || String(e.currentTarget.dataset.stageKey) !== String(this.data.stageKeys[0]))) return;
      this._closed = true; this._awaitDone = false; this._setVerdict(''); this._abort(); this.triggerEvent('close');
    },
  },
});
