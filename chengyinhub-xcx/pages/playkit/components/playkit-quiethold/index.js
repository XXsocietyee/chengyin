// 安静挑战：只比较本机相对 PCM 振幅；录音不上传、不落盘。
const TICK_MS = 100;
const FIRST_FRAME_MS = 3000;
const FRAME_GAP_MS = 500;
const reducedMotionBehavior = require('../../../../behaviors/reduced-motion.js');
const motion = require('../../../../utils/motion.js');
const judgeHaptic = require('../../utils/judge-haptic.js');
const cyToast = require('../../../../utils/toast.js');
const { baseline, thresholds, bandOf, peakOf, pcmPeak, denied } = require('../../utils/play-audio-level.js');
// C1:挑战身份与奖励上限只搬服务端的;阈值说的是相对振幅,不是分贝
const { withAttempt, freshAttempt, rewardNote } = require('../../utils/sensor-contract.js');

Component({
  behaviors: [reducedMotionBehavior],
  properties: {
    show: { type: Boolean, value: false },
    kicker: { type: String, value: '别出声' },
    sub: { type: String, value: '' },
    seconds: { type: Number, value: 15 },
    // C1:服务端开表发的挑战身份(0 = 没有)与奖励上限(空 = 服务端没说,什么都不承诺)
    attemptId: { type: Number, value: 0 },
    rewardCeiling: { type: String, value: '' },
    // 第十一轮 i1:读不出声音或拒了麦克风时的出路,与罗盘同口径 —— 能不能跳、是不是跳过的,都只听服务端
    canSkip: { type: Boolean, value: false },
    skipped: { type: Boolean, value: false },
  },
  data: { full: false, left: '15.0', band: 'ok', running: false, preparing: false, stageKeys: [0],
    level: 0,   // 电平条 0–1(相对红线,满格 = 过线);只用于显示,不参与判定
    // calibration: '' 未校准 / 'calibrating' 正在听环境音 / 'calibrated' 已校准(切走、重开即作废)
    calibration: '', rewardNote: '', micDenied: false,
    res: null, won: '' },   // 结果行(原型 .gres)与内嵌判对后的那一句(原型 .gk-won__a)
  observers: {
    rewardCeiling(value) { this.setData({ rewardNote: rewardNote(value) }); },
    'show, seconds': function (show, seconds) {
      if (!show) { this._abort(); this._configSignature = ''; return; }
      // 开表后服务端回流会把同值属性再赋一遍:配置没变就不重置台面(与 typein 的 _roundSignature 同口径)
      const signature = String(seconds);
      if (signature === this._configSignature && !this._closed) return;
      this._configSignature = signature;
      this._abort();
      this._closed = false;
    },
  },
  lifetimes: {
    attached() {
      const host = this.selectOwnerComponent && this.selectOwnerComponent();
      const full = !this.data.inline && !this.data.gkInl && !(host && host.data && (host.data.inline || host.data.carol));
      this.setData({ full });
    },
    detached() { this._detached = true; this._abort(); } },
  pageLifetimes: {
    hide() { this._hidden = true; this._abort(); },
    show() { this._hidden = false; },
  },
  methods: {
    _baseline: baseline,
    _thresholds: thresholds,
    _bandOf: bandOf,
    _peakOf: peakOf,
    /** 电平条读数:峰值相对红线(没校准时相对上限),量化到 1/40 格、100ms 节流;没变就给 null。只给人看,不参与判定 */
    _level(peak, now) {
      const top = this._hot > 0 ? this._hot : 0.72;
      const level = Math.round(Math.min(1, Math.max(0, peak / top)) * 40) / 40;
      if (level === this.data.level || now - (this._levelAt || 0) < 100) return null;
      this._levelAt = now;
      return level;
    },
    _total() {
      const value = this.data.seconds;
      return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 15;
    },
    _current(attempt) {
      return !!attempt && this._attempt === attempt && this.data.show
        && !this._hidden && !this._closed && !this._detached;
    },
    _eventAttempt(e) {
      const attempt = this._attempt;
      return this._current(attempt) && e && e.currentTarget && e.currentTarget.dataset
        && String(e.currentTarget.dataset.stageKey) === String(attempt.key) ? attempt : null;
    },
    _stop() {
      if (this._timer) clearInterval(this._timer);
      if (this._watchdog) clearTimeout(this._watchdog);
      if (this._skipT) clearTimeout(this._skipT);
      this._timer = null; this._watchdog = null; this._skipT = null;
      this._clearRes();
    },
    /* ---- 结果行(2026-12-08 kitsB,原型 games.js gameApi ok / bad)----
     * 对 = 记号 + 一句 + 「继续」,内嵌 750ms 后收成一条(原型 .gk-won);错 = 记号 + 一句,2.2s 开始淡、2.7s 收掉。
     * 只是把台面已经记下的判定摆出来(台面 self-result 不再盖判定屏);判定圈走 stage.ring。 */
    _clearRes() { if (this._resT) clearTimeout(this._resT); this._resT = null; },
    _result(stage, ok, text, won) {
      this._clearRes();
      this.setData({ res: { ok, t: text, fade: false }, won: '' });
      // 判错同 gk-result.bad:台面 nudge = 红点阵波 + 红圈 + 淡红一闪(原型 api.bad 的 ditherWave(…, true));判对只扫彩波 + 圈
      if (stage && !ok && typeof stage.nudge === 'function') stage.nudge(); else if (stage && typeof stage.ring === 'function') stage.ring(!ok);
      if (ok) {   // 量不了布局的宿主(没有选择器)不收,也不挂这一拍
        if (won && typeof wx !== 'undefined' && typeof wx.createSelectorQuery === 'function') this._resT = setTimeout(() => { this._resT = null; this._collapse(won); }, 750);
        return;
      }
      this._resT = setTimeout(() => {
        if (this.data.res && !this.data.res.ok) this.setData({ res: { ok: false, t: text, fade: true } });
        this._resT = setTimeout(() => { this._resT = null; if (this.data.res && !this.data.res.ok) this.setData({ res: null }); }, 500);
      }, 2200);
    },
    /** 内嵌才收:量根节点的 position(内嵌 relative / 整屏 absolute,见 wxss)。量不到就不收。 */
    // VERDICT 1210-6(lead b12):判对后卡不收(量表 / 输入和结果一句都留着,玩完能回看)
    _collapse() {},

    _stopMic(attempt) {
      const owner = attempt || this._attempt;
      if (!owner || !owner.rec) return;
      const rec = owner.rec;
      owner.rec = null;
      if (this._rec === rec) this._rec = null;
      // Remove exact owned callbacks before stop() can synchronously emit onStop/error.
      for (const name of ['Start', 'Stop', 'Error', 'FrameRecorded']) {
        try { rec['off' + name](owner.handlers[name]); } catch (error) { /* invalidated callback remains inert */ }
      }
      try { rec.stop(); } catch (error) { /* already stopped */ }
    },
    _abort(after) {
      const attempt = this._attempt;
      const stage = attempt ? attempt.stage : this.selectComponent('#cy-play-stage');
      this._attempt = null;
      this._stop(); this._stopMic(attempt);
      this._samples = []; this._peak = null; this._held = 0;
      // L02-191: 台面只在真开过一局时才停掉换新(打开 / 关闭 / 切后台没开局就不白白重挂)
      if (attempt) { if (stage) stage._stopAll(); this._retiredStage = stage; }
      const key = this.data.stageKeys[0] + (attempt ? 1 : 0);
      this.setData({ running: false, preparing: false, band: 'ok', left: this._total().toFixed(1),
        calibration: '', level: 0, res: null, won: '',
        stageKeys: [key] }, () => { if (after && this.data.stageKeys[0] === key && !this._detached) after(); });
    },
    /** 第十二轮 k8(k2 第 5 项遗留):麦克风被拒时屏上写出原因(与计步「需要授权微信运动才能计步」同口径),
     *  失败次数照旧报给服务端,够了才出「跳过这一站」。重新开始时这句清掉。 */
    _micDenied() {
      this.setData({ micDenied: true });
      this.triggerEvent('micdenied');
    },
    _micFailure(attempt, error) {
      if (!this._current(attempt) || attempt.phase === 'finished') return;
      this._abort();
      const key = this.data.stageKeys[0];
      const canReport = () => !this._attempt && this.data.stageKeys[0] === key && this.data.show
        && !this._hidden && !this._closed && !this._detached;
      if (denied(error)) { if (canReport()) this._micDenied(); return; }
      cyToast('声音读取失败，请重试或退出');
      // 失败次数由服务端记,够两次后它才会给出「跳过这一站」
      if (canReport()) this.triggerEvent('readfail');
      if (typeof wx.getSetting === 'function') {
        try { wx.getSetting({
          success: (res) => {
            if (canReport() && res && res.authSetting && res.authSetting['scope.record'] === false) this._micDenied();
          },
          fail() { /* failure is already visible; unknown permission is not denial */ },
        }); } catch (settingError) { /* permission remains unknown; failure is already visible */ }
      }
    },
    _watch(attempt, ms) {
      if (this._watchdog) clearTimeout(this._watchdog);
      this._watchdog = setTimeout(() => this._micFailure(attempt), ms);
    },
    _fresh(attempt) {
      return attempt.lastFrame !== null && Number.isFinite(attempt.lastFrame)
        && Date.now() - attempt.lastFrame < FRAME_GAP_MS;
    },
    onStart() {
      if (this.data.skipped) return;   // 第十一轮 i1:跳过的站不再开局(服务端也拒)
      if (this.data.micDenied) this.setData({ micDenied: false });   // 第十二轮 k8:重新开始时清掉上一次的拒绝原因
      if (!this.data.show || this._hidden || this._closed || this._detached) return;
      if (this._attempt && this._attempt.phase === 'finished') { this._abort(() => this.onStart()); return; }
      if (this._attempt) return;
      const stage = this.selectComponent('#cy-play-stage');
      if (!stage || stage === this._retiredStage) return;
      const attempt = { stage, key: this.data.stageKeys[0], phase: 'starting', lastFrame: null,
        runFrame: null, serial: 0, sampled: 0, startReturned: false, started: false };
      this._attempt = attempt;
      this._samples = []; this._peak = null; this._held = 0;
      this.setData({ preparing: true, running: false, band: 'ok', left: this._total().toFixed(1) });
      this._startMic(attempt);
    },
    _startMic(attempt) {
      try {
        if (typeof wx.getRecorderManager !== 'function') throw Error('unavailable');
        const rec = wx.getRecorderManager();
        if (!rec || typeof rec.start !== 'function' || typeof rec.stop !== 'function'
          || ['Start', 'Stop', 'Error', 'FrameRecorded'].some(name => typeof rec['on' + name] !== 'function' || typeof rec['off' + name] !== 'function')) throw Error('unavailable');
        attempt.rec = rec; this._rec = rec;
        attempt.handlers = {
          Start: () => {
            if (!this._current(attempt) || attempt.phase !== 'starting') return;
            attempt.started = true;
            this._beginStage(attempt);
          },
          Stop: () => {
            // Singleton recorder may broadcast a queued previous stop to newly registered listeners.
            // Stop does not certify any samples; the frame watchdog detects a current interruption.
          },
          Error: error => this._micFailure(attempt, error),
          FrameRecorded: res => this._onFrame(attempt, res),
        };
        this._watch(attempt, FIRST_FRAME_MS);
        for (const name of ['Start', 'Stop', 'Error', 'FrameRecorded']) {
          rec['on' + name](attempt.handlers[name]);
          if (!this._current(attempt)) return;
        }
        rec.start({ duration: 600000, sampleRate: 16000, numberOfChannels: 1, format: 'PCM', frameSize: 1 });
        if (!this._current(attempt)) return;
        attempt.startReturned = true;
        this._beginStage(attempt);
      } catch (error) { this._micFailure(attempt, error); }
    },
    _beginStage(attempt) {
      if (!this._current(attempt) || attempt.phase !== 'starting' || !attempt.started || !attempt.startReturned) return;
      attempt.phase = 'calibrating';
      this.setData({ calibration: 'calibrating' });
      this._watch(attempt, attempt.lastFrame === null ? FIRST_FRAME_MS : FRAME_GAP_MS);
      attempt.stage.begin();
    },
    _onFrame(attempt, res) {
      if (!this._current(attempt) || !['calibrating', 'ready', 'running'].includes(attempt.phase)) return;
      const peak = pcmPeak(res && res.frameBuffer);
      if (peak === null) {
        if (attempt.phase === 'running') {
          attempt.runFrame = null; this._held = 0;
          this.setData({ left: this._total().toFixed(1) });
        }
        return;
      }
      const now = Date.now();
      if (attempt.lastFrame !== null && now - attempt.lastFrame >= FRAME_GAP_MS) { this._micFailure(attempt); return; }
      attempt.lastFrame = now; attempt.serial += 1; this._peak = peak;
      this._watch(attempt, FRAME_GAP_MS);
      const level = this._level(peak, now);
      if (attempt.phase !== 'running') { if (level !== null) this.setData({ level }); return; }
      const previous = attempt.runFrame;
      attempt.runFrame = now;
      const band = bandOf(peak, this._mid, this._hot);
      if (band === 'hot') { this.setData({ band, level: 1 }); this._finish(false); return; }
      // Only consecutive real PCM frames establish a measured interval; timers never add time.
      const dt = previous === null ? 0 : Math.max(0, Math.min(TICK_MS / 1000, (now - previous) / 1000));
      this._held += dt;
      const left = Math.max(0, this._total() - this._held).toFixed(1);
      // L02-048:没变的帧不发 setData;电平条按 100ms 节流并入同一次
      if (band !== this.data.band || left !== this.data.left || level !== null) {
        this.setData({ band, left, level: level === null ? this.data.level : level });
      }
      if (this._held >= this._total()) this._finish(true);
    },
    onSample(e) {
      const attempt = this._eventAttempt(e);
      if (!attempt || attempt.phase !== 'calibrating' || !this._fresh(attempt) || attempt.serial === attempt.sampled) return;
      this._samples.push(this._peak); attempt.sampled = attempt.serial;
    },
    onCalibrated(e) {
      const attempt = this._eventAttempt(e);
      if (!attempt || attempt.phase !== 'calibrating') return;
      if (!this._fresh(attempt)) { this._micFailure(attempt); return; }
      if (!this._samples.length) this._samples.push(this._peak);
      const t = thresholds(baseline(this._samples));
      this._mid = t.mid; this._hot = t.hot;
      attempt.phase = 'ready';
      this.setData({ calibration: 'calibrated' });
    },
    onRun(e) {
      const attempt = this._eventAttempt(e);
      if (!attempt || attempt.phase !== 'ready') return;
      if (!this._fresh(attempt)) { this._micFailure(attempt); return; }
      attempt.phase = 'running'; attempt.runFrame = null;
      // 开局那一刻手里的号是上一次的;只有这一局开表后服务端新发的号才随成绩交
      attempt.attemptAtRun = this.data.attemptId;
      this._held = 0;
      this.setData({ running: true, preparing: false, left: this._total().toFixed(1), band: 'ok' });
      this.triggerEvent('start');
      if (!this._current(attempt)) return;
      this._timer = setInterval(() => {
        if (this._current(attempt) && attempt.phase === 'running' && !this._fresh(attempt)) this._micFailure(attempt);
      }, TICK_MS);
    },
    _finish(won) {
      const attempt = this._attempt;
      if (!this._current(attempt) || attempt.phase !== 'running') return;
      if (!this._fresh(attempt) || attempt.runFrame === null || !Number.isFinite(this._held)
        || this._held < 0 || won && this._held < this._total()) { this._micFailure(attempt); return; }
      attempt.phase = 'finished';
      const heldSeconds = Math.round(this._held);
      this._stop(); this._stopMic(attempt);
      this.setData({ running: false, preparing: false });
      if (won) judgeHaptic.ok(this); else judgeHaptic.bad(this);   // 原型 api.ok [15,40,25] / api.bad 60,各一次(台面 win / fail 那一下并进同一次)
      attempt.reporting = true;
      if (won) {
        if (attempt.stage && typeof attempt.stage.win === 'function') attempt.stage.win('安静地撑过了 ' + this._total() + ' 秒');
        this._setVerdict('win', attempt.stage);
      } else {
        if (attempt.stage && typeof attempt.stage.fail === 'function') attempt.stage.fail(false);
        this._setVerdict('fail', attempt.stage);
      }
      attempt.reporting = false;
      if (this._current(attempt)) this._result(attempt.stage, !!won, won ? '够安静' : '太吵了，再来一次', won ? '安静 ' + this._total() + ' 秒' : '');
      if (this._current(attempt)) this.triggerEvent('submit', withAttempt({ heldSeconds, passed: !!won },
        { attemptId: freshAttempt(this.data.attemptId, attempt.attemptAtRun) }));
    },
    _setVerdict(next, targetStage) {
      const stage = targetStage || (typeof this.selectComponent === 'function' ? this.selectComponent('#cy-play-stage') : null);
      if (stage && typeof stage.setData === 'function' && (stage.data || {}).verdict !== next) stage.setData({ verdict: next });
    },
    onVerdict(e) {
      const attempt = this._eventAttempt(e);
      if (attempt && attempt.reporting) this.triggerEvent('verdict', e.detail);
    },
    /* 跳过由服务端判(次数、拒权限、作者开关或队长放行都在服务端),这里只发请求 */
    onSkip() {
      if (!this.data.canSkip || this.data.skipped || this.data.running || this.data.preparing
        || this._attempt || this._skipping) return;
      this._skipping = true;
      if (this._skipT) clearTimeout(this._skipT);
      this._skipT = setTimeout(() => { this._skipT = null; this._skipping = false; }, 1500);
      this.triggerEvent('skip');
    },
    onClose(e) {
      if (e && (!e.currentTarget || !e.currentTarget.dataset || String(e.currentTarget.dataset.stageKey) !== String(this.data.stageKeys[0]))) return;
      this._closed = true; this._setVerdict(''); this._abort(); this.triggerEvent('close');
    },
  },
});
