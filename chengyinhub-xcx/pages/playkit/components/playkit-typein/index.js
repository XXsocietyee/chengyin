// cy-playkit-typein · 限时打字(契约 §2.5)
//
// ★ 必须先开表:开始那一刻先发 START_CHALLENGE,服务端拿服务器时间记起点,
//   提交时的 elapsedMs 只是客户端读数、供核对用 —— 设备时钟玩家改得动。
// ★ 限时交给 cy-play-stage:它那条截止时刻是单独 setTimeout 钉死的,切后台也会到点判负;
//   组件自己再数一遍秒只负责显示,不参与判定。
// ★ 判定在服务端:内容相等 + 用时 <= seconds 都在后端算,组件只报原始输入。
const keyboard = require('./keyboard.js');
const reducedMotionBehavior = require('../../../../behaviors/reduced-motion.js');
const replayMotionBehavior = require('../../behaviors/replay-motion.js');
const motion = require('../../../../utils/motion.js');

/** E-A6:终端键盘只有 a-z 与空格;目标里的数字、标点、中文、(区分大小写时的)大写字母按目标补一行键,
 *  否则这些字符永远打不出来。区分大小写才补大写字母;不区分时大小写按小写键比较。 */
function extraKeysFor(target, caseSensitive) {
  const seen = {};
  const keys = [];
  Array.from(String(target || '')).forEach((ch) => {
    if (ch === ' ' || seen[ch]) return;
    if (/[a-z]/.test(ch) || (!caseSensitive && /[A-Z]/.test(ch))) return;
    seen[ch] = true;
    keys.push(ch);
  });
  return keys;
}

const SUBMIT_WAIT_MS = 12000;  // L02-050
Component({
  behaviors: [reducedMotionBehavior, replayMotionBehavior],
  properties: {
    show: { type: Boolean, value: false },
    title: { type: String, value: '' },
    target: { type: String, value: '' },
    seconds: { type: Number, value: 10 },
    r5: { type: Boolean, value: false },
    deadlineAt: { type: Number, value: 0 },
    caseSensitive: { type: Boolean, value: false },
    tries: { type: Number, value: 0 },        // 0 = 不限
    attempts: { type: Number, value: 0 },
    passed: { type: Boolean, value: false },
    startConfirmed: { type: Boolean, value: false },
    startFailureSeq: { type: Number, value: 0 },
    terminalSkin: { type: Boolean, value: false },   // 终端样式(原型 hello world 开机)
    wrongFeedback: { type: String, value: '' },      // F02 判错后服务端回的那句话
  },
  data: {
    phase: 'intro',                            // intro | run
    extraKeys: [],                             // 目标里键盘上没有的字符
    keyRows: ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'].map((s, r) => ({ r, keys: s.split('') })),   // 真机 Q107c:行带位次 r 作 wx:key;键是不重的字母,用 *this
    ghost: '',
    nextKey: '',
    mistyped: false,
    typed: '',
    attemptLabel: '',
    locked: false,
    submitting: false,
    off: '',                                    // 终端打对后「关机」:off → gone
    barOn: false,                               // 原型 typeIn 那条随时间退的条(只显示,限时判定仍归 cy-play-stage)
    barScale: 1,
    barDur: 0,                                  // 退条过渡时长(秒);0 = 不过渡
    res: null,                                  // 结果行(原型 .gres):{ ok, t, fade }
    won: '',                                    // 内嵌判对后收成一条时的那一句(原型 .gk-won__a)
    timedOut: false,                            // 上一轮是到点没打完(原型 api.bad('超时了')),不是打错
  },
  observers: {
    startFailureSeq(seq) {
      if (!seq || this.data.phase !== 'arming') return;
      this._firstKey = null;
      this._t0 = 0;
      this.setData({ phase: 'intro', typed: '', submitting: false });
    },
    startConfirmed(confirmed) {
      if (!confirmed || this.data.phase !== 'arming') return;
      const stage = this.selectComponent('#cy-play-stage');
      if (stage) stage.begin({ immediate: true }); else this.onRun();   // 原型 G:235 渲染即开跑,不数 3-2-1
    },
    /* 同一类型换到下一个 typein 节点时,playkit 的 wx:elif 分支不变、组件不重建,
       .ti__target 只是原地改字 —— 不重播的话目标文本直接跳变。
       首次挂载 prev 是 undefined,不走(那时节点本来就是新建的)。 */
    target(value) {
      const prev = this._seenTarget;
      this._seenTarget = value;
      if (prev !== undefined && prev !== value) this.replayMotion();
    },
    'show, attempts, passed, target': function (show, attempts, passed, target) {
      if (!show) {
        if (this.data.full) keyboard.clear(this);
        (this._offTimers || []).forEach(clearTimeout);
        clearTimeout(this._submitGuard); this._submitGuard = null;
        this._stopBar();
        this._roundSignature = ''; this._firstKey = null; this._clearRes();
        this._seenPassed = this._seenAttempts = undefined;
        this._timedOut = false;
        this._setVerdict('');
        if (this.data.res || this.data.won) this.setData({ res: null, won: '' });
        return;
      }
      const signature = JSON.stringify([attempts, passed, target]);
      if (signature === this._roundSignature) return;
      (this._offTimers || []).forEach(clearTimeout);
      if (this.data.full) keyboard.clear(this);
      this._roundSignature = signature;
      clearTimeout(this._submitGuard); this._submitGuard = null;
      this._stopBar();
      const sameTarget = this._roundTarget === target;
      this._roundTarget = target;
      /* 没打对整块台面抖一下 —— 与原版问答答错同一条(cy-play-stage 的 nudge,
         原型 .phone.shake:.28s cubic-bezier(.36,.07,.19,.97))。
         判据是「次数涨了但仍没过」:判定在服务端,客户端只认回流的这两个属性。
         ⚠️ 首次进屏(_seenAttempts 还没有)不抖,否则重进一次就平白抖一下。 */
      const seen = this._seenAttempts;
      const now = Number(attempts) || 0;
      const missed = sameTarget && seen != null && now > seen && !passed;
      if (missed) {
        const stage = this.selectComponent('#cy-play-stage');
        if (stage && stage.nudge) stage.nudge();
      }
      this._seenAttempts = now;

      this._t0 = 0;
      this._firstKey = null;
      const tries = Number(this.data.tries) || 0;
      this.setData({
        extraKeys: extraKeysFor(target, this.data.caseSensitive),
        phase: 'intro',
        typed: sameTarget && (passed || (this.data.full && missed && !this.data.terminalSkin)) ? this.data.typed : '',
        ghost: target || '',
        nextKey: (target || '').charAt(0),
        mistyped: false,
        off: '',
        submitting: false,
        timedOut: !!this._timedOut && !passed,
        res: null, won: '',
        attemptLabel: tries > 0 ? ('第 ' + Math.min(tries, (Number(attempts) || 0) + 1) + ' / ' + tries + ' 次') : '',
        // 打对了就锁住:服务端也不会再收
        locked: !!passed || (tries > 0 && attempts >= tries),
      });
      this._clearRes();
      const timedOut = !!this._timedOut && !passed;
      this._timedOut = false;
      const stage = this.selectComponent('#cy-play-stage');
      // 终端样式刚打对:先像老电视关机一样压成一条亮线再收掉,再出判定(原型 bootout);重进直接出判定
      const justPassed = !!passed && this._seenPassed === false;
      this._seenPassed = !!passed;
      if (stage) {
        if (typeof stage._stopAll === 'function') stage._stopAll();
        if (passed && justPassed && this.data.terminalSkin && !this.data.reducedMotion) this._powerOff(stage);
        else if (passed) { if (typeof stage.win === 'function') stage.win('一字不差'); this._setVerdict('win', stage); }
        else if (tries > 0 && attempts >= tries) { if (typeof stage.fail === 'function') stage.fail(false); this._setVerdict('fail', stage); }
        else if (missed) this._setVerdict('fail', stage);
      }
      // 原型 gameApi:一字不差 = 勾 + 一句 + 「继续」;到点没打完 = 红叉「超时了」。终端样式仍走台面判定屏
      if (!this.data.terminalSkin) {
        if (passed) this._result(stage, true, '一字不差', '输入完成');
        else if (timedOut) this._result(stage, false, '超时了', '');
      }
    },
  },
  pageLifetimes: { resize: keyboard.resize, hide() { if (this.data.full) keyboard.clear(this); } },
  lifetimes: {
    attached() {
      const owner = this.selectOwnerComponent && this.selectOwnerComponent();
      const d = owner && owner.data || {};
      const page = owner && owner.selectOwnerComponent && owner.selectOwnerComponent();
      const host = d.lookClass != null ? d : page && page.data || {};
      const full = !this.data.inline && !d.inline && !d.carol && !host.carol;
      const look = host.lookClass || '';
      const baseLook = !look || (/\blook--stardust\b/.test(look) && !/\blook-palette--(?!default\b)/.test(look));
      if (full) this._window = keyboard.windowHeight();
      this.setData({ full, baseLook });
    },
    detached() { clearTimeout(this._blurTimer); this._detached = true; (this._offTimers || []).forEach(clearTimeout); clearTimeout(this._submitGuard); this._stopBar(); this._clearRes(); },
  },
  methods: {
    ...keyboard.methods,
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
    _powerOff(stage) {
      (this._offTimers || []).forEach(clearTimeout);
      this.setData({ off: 'off' });
      this._offTimers = [
        setTimeout(() => this.setData({ off: 'gone' }), 480),
        setTimeout(() => { if (stage && typeof stage.win === 'function') stage.win('一字不差'); this._setVerdict('win', stage); }, 820),
      ];
    },
    /** 「开始」→ 服务端确认开局 → 台面直接开跑(原型 G:235 不数 3-2-1),bind:run 回到这儿 */
    onStart() {
      if ((this.data.full && !this.data.show) || this.data.locked || this.data.phase !== 'intro') return;
      this._setVerdict('');
      this.setData({ phase: 'arming', typed: '' });
      if (this.data.r5 && this.data.startConfirmed) {
        const stage = this.selectComponent('#cy-play-stage');
        if (stage) stage.begin({ immediate: true }); else this.onRun();   // 原型 G:235 渲染即开跑,不数 3-2-1
        return;
      }
      this.triggerEvent('start');
    },

    /** 原型 typeIn 的时间条:开跑时满格,随后一条线性 transform 过渡退到 0(时长 = 剩余秒数),不逐帧 setData。
     *  减弱动效时不走过渡,每秒按剩余时间退一拍。只显示 —— 超时判负仍由 cy-play-stage 那条钉死的截止时刻出。 */
    _startBar() {
      this._stopBar();
      if (this.data.terminalSkin) return;   // 终端样式没有这条(原型 hello world 开机屏)
      const now = Date.now();
      const end = this.data.r5 ? (Number(this.data.deadlineAt) || 0) : (this.data.seconds > 0 ? now + this.data.seconds * 1000 : 0);
      const total = end - now;
      if (!(total > 0)) { this.setData({ barOn: false }); return; }
      this.setData({ barOn: true, barScale: 1, barDur: 0 });
      const step = () => {
        const left = Math.max(0, end - Date.now());
        if (!this.data.reducedMotion) { this.setData({ barScale: 0, barDur: Math.round(left) / 1000 }); this._barTimer = null; return; }
        this.setData({ barScale: Math.round(left / total * 1000) / 1000, barDur: 0 });
        this._barTimer = left > 0 ? setTimeout(step, 1000) : null;
      };
      this._barTimer = setTimeout(step, 50);
    },
    /** 撤掉还没走的那一拍(换轮 / 交卷 / 卸载);已经起跑的过渡随台面一起收掉 */
    _stopBar() {
      if (this._barTimer) { clearTimeout(this._barTimer); this._barTimer = null; }
    },

    onRun() {
      if (this.data.full && (!this.data.show || this.data.phase !== 'arming' || this.data.locked)) return;
      this._t0 = Date.now();
      this._timedOut = false;
      this.setData({ phase: 'run', typed: '', mistyped: false });
      this._startBar();
      // 服务端确认开表后才启动本地计时，网络等待不计入玩家输入时间。
      if (this._firstKey != null) {
        const key = this._firstKey;
        this._firstKey = null;
        this._terminalInput(key);
      }
    },

    onKey(e) {
      if (this.data.locked || this.data.submitting || this.data.phase === 'arming') return;
      const key = e.currentTarget.dataset.key;
      if (key !== 'back' && !/^[a-zA-Z ]$/.test(key || '') && (this.data.extraKeys || []).indexOf(key) < 0) return;
      if (this.data.phase !== 'run') {
        if (key === 'back') return;
        this._firstKey = key;
        this.onStart();
        return;
      }
      this._terminalInput(key);
    },

    _terminalInput(key) {
      const typed = key === 'back' ? Array.from(this.data.typed).slice(0, -1).join('') : this.data.typed + key;
      const target = this.data.target || '';
      if (typed.length > target.length) return;
      const same = this.data.caseSensitive ? typed : typed.toLowerCase();
      const expected = this.data.caseSensitive ? target : target.toLowerCase();
      this.setData({ typed, ghost: target.slice(typed.length), nextKey: target.charAt(typed.length),
        mistyped: same !== expected.slice(0, typed.length) });
      if (target && same === expected) this.onSubmit();
    },

    /** 打偏描红。整屏由键盘完成或确认提交，内嵌沿用自动交卷。 */
    onInput(e) {
      if (!this.data.show || this.data.phase !== 'run' || this.data.submitting || this.data.locked) return;
      const typed = e.detail.value == null ? '' : String(e.detail.value);
      const target = this.data.target || '';
      const same = this.data.caseSensitive ? typed : typed.toLowerCase();
      const expected = this.data.caseSensitive ? target : target.toLowerCase();
      this.setData({ typed, mistyped: expected.indexOf(same) !== 0 });
      if (!this.data.full && target && same === expected) this.onSubmit();
    },

    // 输入法的完成事件可能比最后一帧 input 先到，和屏幕确认共用同一把提交锁。
    onConfirm(e) {
      if (!this.data.full || !this.data.show || this.data.terminalSkin || this.data.phase !== 'run' ||
          this.data.submitting || this.data.locked) return;
      if (e && e.detail && typeof e.detail.value === 'string') this.onInput(e);
      if (this.data.target && this.data.typed.length === this.data.target.length) this.onSubmit();
    },

    onSubmit() {
      if (this.data.locked || this.data.submitting || this.data.phase !== 'run' || !(this._forceSubmit || String(this.data.typed || '').trim())) return;
      // 交卷不可撤销 —— 与作答同一档触感。提交中锁住按钮:幂等键能兜住重复,但连点两次
      // 会多发一次请求,等回读那段时间里按钮看着还能点
      this.setData({ submitting: true });
      if (this.data.full && !this.data.terminalSkin) keyboard.dismiss(this);
      this._stopBar();
      // L02-050
      clearTimeout(this._submitGuard);
      this._submitGuard = setTimeout(() => {
        this._submitGuard = null;
        if (this.data.submitting) this.setData({ submitting: false });
      }, SUBMIT_WAIT_MS);
      const stage = this.selectComponent('#cy-play-stage');
      if (stage) stage._stopAll();
      // 交卷这一下不震(原型没有):判对 / 超时的触感在结果落下那一刻,由台面 win / fail 给
      this.triggerEvent('submit', {
        text: this.data.typed,
        elapsedMs: this._t0 ? Date.now() - this._t0 : 0,
      });
    },

    onVerdict(e) {
      if (this.data.r5) return;
      if (!e.detail || !e.detail.timedOut || this.data.phase !== 'run' || this.data.submitting) return;
      // 超时也交给宿主结算本次尝试；作者预览与正式游玩共用同一反馈链。
      this._timedOut = true;
      this._forceSubmit = true;
      this.onSubmit();
      this._forceSubmit = false;
    },

    onDeadline() { if (this.data.r5) this.triggerEvent('refresh'); },

    _setVerdict(next, targetStage) {
      const stage = targetStage || (typeof this.selectComponent === 'function' ? this.selectComponent('#cy-play-stage') : null);
      if (stage && typeof stage.setData === 'function' && (stage.data || {}).verdict !== next) stage.setData({ verdict: next });
    },
    onClose() { if (this.data.full) keyboard.dismiss(this); this._setVerdict(''); this.triggerEvent('close'); },
  },
});
