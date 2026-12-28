// 本机相对 PCM 峰值持续过线。录音帧仅在内存读取，不上传、不保存文件。
const motion = require('../../../../utils/motion.js');
const judgeHaptic = require('../../utils/judge-haptic.js');
const { readReducedMotion } = require('../../../../utils/motion-preference.js');
const toast = require('../../../../utils/toast.js');
const { baseline, thresholds, bandOf, pcmPeak, denied } = require('../../utils/play-audio-level.js');
const { withAttempt, freshAttempt, rewardNote } = require('../../utils/sensor-contract.js');
const TICK_MS = 100;
const FIRST_FRAME_MS = 3000;
const GAP_MS = 500;


Component({
  properties: {
    show: { type: Boolean, value: false },
    kicker: { type: String, value: '喊出来' },
    seconds: { type: Number, value: 5 },
    // C1:服务端开表发的挑战身份(0 = 没有)与奖励上限(空 = 服务端没说,什么都不承诺)
    attemptId: { type: Number, value: 0 },
    rewardCeiling: { type: String, value: '' },
    // 第十一轮 i1:读不出声音或拒了麦克风时的出路,与罗盘同口径 —— 能不能跳、是不是跳过的,都只听服务端
    canSkip: { type: Boolean, value: false },
    skipped: { type: Boolean, value: false },
  },
  // level:电平条 0–1(相对过线那条线,满格 = 够响);只用于显示,不参与判定。reducedMotion:减弱动效(给样式用)
  data: { left: '5.0', loud: false, running: false, preparing: false, pressing: false, stageKeys: [0], rewardNote: '', micDenied: false, level: 0, reducedMotion: false,
    res: null, won: '' },   // 结果行(原型 .gres)与内嵌判对后的那一句(原型 .gk-won__a)
  observers: {
    rewardCeiling(value) { this.setData({ rewardNote: rewardNote(value) }); },
    'show, seconds': function (show, seconds) {
      if (!show) { this._abort(); this._closed = true; this._configSignature = ''; return; }
      // 开表后服务端回流会把同值属性再赋一遍:配置没变就不重置台面(与 typein 的 _roundSignature 同口径)
      const signature = String(seconds);
      if (signature === this._configSignature && !this._closed) return;
      this._configSignature = signature;
      this._abort();
      this._closed = false;
      this.setData({ left: this._total().toFixed(1) });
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
      this._rm = readReducedMotion();
      if (this._rm || this.renderer === 'skyline') this.setData({ reducedMotion: this._rm, _sky: this.renderer === 'skyline' });
    },
    detached() { this._detached = true; this._abort(); },
  },
  pageLifetimes: {
    hide() {
      this._hidden = true;
      if (!this.data.full || !this._attempt || this._attempt.phase !== 'finished') this._abort();
    },
    show() { this._hidden = false; },
  },
  methods: {
    /** 电平条读数:峰值相对过线那条线(没校准时相对上限),量化到 1/40 格、100ms 节流;没变就给 null。只给人看,不参与判定 */
    _level(peak, now) {
      const top = this._hot > 0 ? this._hot : 0.72;
      const level = Math.round(Math.min(1, Math.max(0, peak / top)) * 40) / 40;
      if (level === this.data.level || now - (this._levelAt || 0) < 100) return null;
      this._levelAt = now;
      return level;
    },
    _total() { const n = this.data.seconds; return typeof n === 'number' && Number.isFinite(n) && n > 0 ? n : 5; },
    _current(attempt) { return !!attempt && this._attempt === attempt && this.data.show && !this._hidden && !this._closed && !this._detached; },
    _stageAttempt(e) {
      const a = this._attempt;
      return this._current(a) && e && e.currentTarget && e.currentTarget.dataset
        && String(e.currentTarget.dataset.stageKey) === String(a.key) ? a : null;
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
      if (stage && typeof stage.ring === 'function') stage.ring(!ok);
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
      const a = attempt || this._attempt;
      if (!a || !a.rec) return;
      const rec = a.rec; a.rec = null;
      for (const [name, callback] of a.listeners || []) {
        try { rec['off' + name](callback); } catch (error) { /* stale owned callback is guarded */ }
      }
      try { rec.stop(); } catch (error) { /* already stopped */ }
    },
    _abort(after) {
      const a = this._attempt;
      const stage = a ? a.stage : this.selectComponent('#cy-play-stage');
      this._attempt = null;
      this._stop(); this._stopMic(a);
      this._samples = []; this._peak = null; this._held = 0;
      // L02-191: 台面只在真开过一局时才停掉换新(打开 / 关闭 / 切后台没开局就不白白重挂)
      if (a) { if (stage) stage._stopAll(); this._retiredStage = stage; }
      const key = this.data.stageKeys[0] + (a ? 1 : 0);
      this.setData({ running: false, preparing: false, loud: false, level: 0, res: null, won: '',
        left: this._total().toFixed(1), stageKeys: [key] }, () => {
        if (after && this.data.stageKeys[0] === key && this.data.show && !this._hidden && !this._closed && !this._detached) after();
      });
    },
    /** 第十二轮 k8(k2 第 5 项遗留):麦克风被拒时屏上写出原因(与计步「需要授权微信运动才能计步」同口径),
     *  失败次数照旧报给服务端,够了才出「跳过这一站」。重新开始时这句清掉。 */
    _micDenied() {
      this.setData({ micDenied: true });
      this.triggerEvent('micdenied');
    },
    _failure(a, error) {
      if (!this._current(a) || a.phase === 'reporting' || a.phase === 'finished') return;
      this._abort();
      const key = this.data.stageKeys[0];
      if (denied(error)) { this._micDenied(); return; }
      toast('声音读取中断，可重试或退出');
      // 失败次数由服务端记,够两次后它才会给出「跳过这一站」
      this.triggerEvent('readfail');
      // Unknown device/busy errors are not a permission denial. Only read the actual scope flag.
      if (typeof wx.getSetting === 'function') {
        try { wx.getSetting({ success: result => {
          if (this._attempt || this.data.stageKeys[0] !== key || !this.data.show || this._hidden || this._closed || this._detached) return;
          if (result && result.authSetting && result.authSetting['scope.record'] === false) this._micDenied();
        }, fail() {} }); } catch (error) { /* generic retry message already visible */ }
      }
    },
    _armWatchdog(a, ms) {
      if (this._watchdog) clearTimeout(this._watchdog);
      this._watchdog = setTimeout(() => this._failure(a), ms);
    },
    _beginStage(a) {
      if (!this._current(a) || !a.returned || !a.started || a.phase !== 'starting') return;
      a.phase = 'calibrating';
      this._armWatchdog(a, FIRST_FRAME_MS);
      a.stage.begin();
    },
    onStart() {
      if (this.data.skipped) return;   // 第十一轮 i1:跳过的站不再开局(服务端也拒)
      if (this.data.micDenied) this.setData({ micDenied: false });   // 第十二轮 k8:重新开始时清掉上一次的拒绝原因
      if (this._hidden || this._closed || this._detached || !this.data.show) return;
      if (this._attempt) {
        if (this._attempt.phase === 'finished') this._abort(() => this.onStart());
        return;
      }
      const stage = this.selectComponent('#cy-play-stage');
      if (!stage || stage === this._retiredStage) return;
      const a = this._attempt = { stage, key: this.data.stageKeys[0], phase: 'starting', rec: null,
        started: false, returned: false, frameAt: null, frameSeq: 0, sampledSeq: 0,
        runAt: null, runLoud: false, samples: 0, listeners: [] };
      this._samples = []; this._peak = null; this._held = 0;
      this._pressing = true;   // 开局就是按下去的那一下(onHoldDown)
      this.setData({ preparing: true, running: false, loud: false, pressing: true });
      this._startMic(a);
    },
    _startMic(a) {
      try {
        if (typeof wx.getRecorderManager !== 'function') throw Error('unsupported');
        const rec = wx.getRecorderManager();
        const names = ['FrameRecorded', 'Error', 'Start', 'Stop'];
        if (!rec || typeof rec.start !== 'function' || typeof rec.stop !== 'function'
          || names.some(name => typeof rec['on' + name] !== 'function' || typeof rec['off' + name] !== 'function')) throw Error('unsupported');
        a.rec = rec;
        const onFrame = result => {
          if (!this._current(a) || !a.started || !['calibrating', 'ready', 'running'].includes(a.phase)) return;
          const peak = pcmPeak(result && result.frameBuffer);
          if (peak === null) {
            if (a.phase === 'running') {
              a.runAt = null; a.runLoud = false; this._held = 0;
              this.setData({ loud: false, left: this._total().toFixed(1) });
            }
            return;
          }
          const now = Date.now();
          if (a.frameAt !== null && now - a.frameAt >= GAP_MS) { this._failure(a); return; }
          a.frameAt = now; a.frameSeq += 1; this._peak = peak;
          this._armWatchdog(a, GAP_MS);
          const level = this._level(peak, now);
          if (a.phase !== 'running') { if (level !== null) this.setData({ level }); return; }
          // 原型 G:197-199 按住喊:手按着且够响才攒;松手或不够响按 2 倍速往回退(不清零)
          const loud = !!this._pressing && bandOf(peak, this._mid, this._hot) === 'hot';
          const dt = a.runAt === null ? 0 : Math.min(0.1, Math.max(0, (now - a.runAt) / 1000));
          if (a.runAt !== null && a.runLoud && loud) this._held += dt;
          else this._held = Math.max(0, this._held - 2 * dt);
          a.runAt = now; a.runLoud = loud; a.samples += 1;
          const left = Math.max(0, this._total() - this._held).toFixed(1);
          if (loud !== this.data.loud || left !== this.data.left || level !== null) {  // L02-048
            this.setData({ loud, left, level: level === null ? this.data.level : level });
          }
          if (this._held >= this._total()) this._finish();
        };
        const onError = error => this._failure(a, error);
        const onStart = () => { if (this._current(a)) { a.started = true; this._beginStage(a); } };
        // RecorderManager is a singleton: a queued old native stop can reach new listeners.
        // It cannot identify a recording, so loss of current frames is owned by the watchdog.
        const onStop = () => { if (!this._current(a)) return; };
        a.listeners = [['FrameRecorded', onFrame], ['Error', onError], ['Start', onStart], ['Stop', onStop]];
        for (const [name, fn] of a.listeners) { rec['on' + name](fn); if (!this._current(a)) return; }
        this._armWatchdog(a, FIRST_FRAME_MS);
        rec.start({ duration: 600000, sampleRate: 16000, numberOfChannels: 1, format: 'PCM', frameSize: 1 });
        if (!this._current(a)) return;
        a.returned = true;
        this._beginStage(a);
      } catch (error) { this._failure(a, error); }
    },
    /** 原型 .hold:按下开局 / 接着喊,松手只停攒秒(不断这一局) */
    onHoldDown() {
      if (this.data.skipped) return;
      if (this.data.full && this.data.res) return;
      if (this._attempt && this._attempt.phase !== 'finished') {
        this._pressing = true;
        if (!this.data.pressing) this.setData({ pressing: true });
        return;
      }
      this.onStart();
    },
    onHoldUp() {
      this._pressing = false;
      if (this.data.pressing) this.setData({ pressing: false, loud: false });
    },
    onSample(e) {
      const a = this._stageAttempt(e);
      if (!a || a.phase !== 'calibrating' || a.frameAt === null || Date.now() - a.frameAt >= GAP_MS || a.sampledSeq === a.frameSeq) return;
      a.sampledSeq = a.frameSeq; this._samples.push(this._peak);
    },
    onCalibrated(e) {
      const a = this._stageAttempt(e);
      if (!a || a.phase !== 'calibrating') return;
      if (a.frameAt === null || Date.now() - a.frameAt >= GAP_MS || !this._samples.length) { this._failure(a); return; }
      const t = thresholds(baseline(this._samples));
      this._mid = t.mid; this._hot = t.hot; a.phase = 'ready';
    },
    onRun(e) {
      const a = this._stageAttempt(e);
      if (!a || a.phase !== 'ready') return;
      if (a.frameAt === null || Date.now() - a.frameAt >= GAP_MS) { this._failure(a); return; }
      a.phase = 'running'; a.runAt = null; a.runLoud = false; a.samples = 0;
      // 开局那一刻手里的号是上一次的;只有这一局开表后服务端新发的号才随成绩交
      a.attemptAtRun = this.data.attemptId;
      this._held = 0; this._last = Date.now();
      this.setData({ preparing: false, running: true, left: this._total().toFixed(1), loud: false });
      this.triggerEvent('start');
      if (!this._current(a)) return;
      this._timer = setInterval(() => {
        if (!this._current(a) || a.phase !== 'running') return;
        const now = Date.now();
        if (a.frameAt === null || now - a.frameAt >= GAP_MS) this._failure(a);
      }, TICK_MS);
    },
    _finish() {
      const a = this._attempt;
      if (!this._current(a) || a.phase !== 'running') return;
      if (a.runAt === null || a.samples < 2 || Date.now() - a.runAt >= GAP_MS
        || !Number.isFinite(this._held) || this._held < this._total() || !a.runLoud) { this._failure(a); return; }
      a.phase = 'reporting';
      const heldMs = Math.round(this._held * 1000);
      this._stop(); this._stopMic(a);
      this._pressing = false;
      this.setData({ running: false, preparing: false, pressing: false, loud: false });
      judgeHaptic.ok(!!this._rm);   // 原型 api.ok [15,40,25] 一次(台面 win 那一下并进同一次)
      if (a.stage && typeof a.stage.win === 'function') a.stage.win('喊满 ' + this._total() + ' 秒');
      this._setVerdict('win', a.stage);
      if (!this._current(a)) return;
      a.phase = 'finished';
      this._result(a.stage, true, '够响！', '喊满 ' + this._total() + ' 秒');
      this.triggerEvent('submit', withAttempt({ heldMs }, { attemptId: freshAttempt(this.data.attemptId, a.attemptAtRun) }));
    },
    _setVerdict(next, targetStage) {
      const stage = targetStage || (typeof this.selectComponent === 'function' ? this.selectComponent('#cy-play-stage') : null);
      if (stage && typeof stage.setData === 'function' && (stage.data || {}).verdict !== next) stage.setData({ verdict: next });
    },
    onVerdict(e) { const a = this._stageAttempt(e); if (a && a.phase === 'reporting') this.triggerEvent('verdict', e.detail); },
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
