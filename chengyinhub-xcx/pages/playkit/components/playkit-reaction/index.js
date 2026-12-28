// cy-playkit-reaction · 变色就点(原型真源:模板编辑页 v2 · playkit react)
//
// 这个玩法**没有** 3-2-1:它测的就是突然性,先数三下等于预告。
// 原型里 countIn 挂在限时条里,而变色就点没有限时开关 —— 天然不数,不是漏了。
//
// ★ 抢跑要单独判。不判的话所有人都会在变色前狂点,这游戏就没了 ——
// 能靠乱点赢的规则等于没有规则。
//
// ★ 等待时长随机(1.4–4.2 秒)。这里只显示本机从变绿到点击的时间差，
// 按既有协议提交，最终结果仍由服务端处理。
//
// 2026-12-07 业主:与 HTML 原型一致(kitsC · games.js KIT.react):题目在上、底部一块 300px 圆角色块就是按钮;
// 等待「等它变色…」→ 变色「点！」→「N 毫秒」,隔 900ms 自动进下一轮。
//
// 2026-12-08 kitsB(原型 games.js KIT.react 的 api.bad / api.ok):
//   · 抢跑 = api.bad('太早了'); arm() —— 色块下面一行红叉 + 一句(2.2s 淡出),色块**立刻**回到「等它变色…」重新等,不再把字写在色块上停 900ms;
//   · 全部轮次完成且达标 = api.ok('最快 N 毫秒') —— 绿勾 + 一句 +「继续」(收起),色块留着最后一轮的读数;不再弹整屏判定
//     (台面 self-result:stage.win 照常记判定 / 震一下 / 抛 verdict / 扫点阵波,只是不盖判定屏)。
//   · 没达标(goalMs 是线上才有的规则,原型没有这一态)仍走台面的失败屏。

const WAIT_MIN_MS = 900;       // 原型 KIT.react:900 + random × 1800(MOTION-GAMES 1209 对齐;后端只校验 ≥ 120ms,不管等待)
const WAIT_MAX_MS = 2700;
const MIN_HUMAN_MS = 120;      // 与后端 AdvancedGameRuntimeServiceImpl 同值
const NEXT_MS = 900;           // 原型 setTimeout(arm, 900):一轮成绩 / 抢跑之后自动回到等待

const reducedMotionBehavior = require('../../../../behaviors/reduced-motion.js');
const motion = require('../../../../utils/motion.js');
const judgeHaptic = require('../../utils/judge-haptic.js');
// C1:有服务端为这一局新发的挑战身份就随成绩交(与 stopwatch/shout 同一口径)
const { withAttempt, freshAttempt } = require('../../utils/sensor-contract.js');
// 结果行(原型 gameApi ok / bad):绿勾 + 一句 +「继续」/ 红叉 + 一句 2.2s 淡出;触感在这边给(对 medium / 错 heavy),结果行静音
const gkResult = require('../../utils/gk-result.js');
// 慢放(MOTION-GAMES):gk-result.slowMs;单测替身没有它时原样
const slow = (n) => (gkResult && typeof gkResult.slowMs === 'function' ? gkResult.slowMs(n) : n);

/** 随机等待时长。固定间隔的话第二轮就能背下来,测的就不是反应了。 */
function pickWait(rand) {
  const r = typeof rand === 'function' ? rand() : Math.random();
  return Math.round(WAIT_MIN_MS + r * (WAIT_MAX_MS - WAIT_MIN_MS));
}

/** 配置轮数中取最快。空数组给 0,由调用方判「还没有成绩」。 */
function bestOf(times) {
  const list = (times || []).filter((n) => n > 0);
  return list.length ? Math.min.apply(null, list) : 0;
}

/** 达标 = 最快那次低于商家设的 goalMs,且没有一轮抢跑。 */
function passed(times, goalMs) {
  const best = bestOf(times);
  return best > 0 && best <= goalMs;
}

Component({
  behaviors: [reducedMotionBehavior, require('../../utils/gk-inline.js')],
  properties: {
    // 打开就开始等变色(原型 KIT.react);false = 等玩家点第一下(恢复类单测钉的旧开局)
    autoArm: { type: Boolean, value: true },
    show: { type: Boolean, value: false },
    kicker: { type: String, value: '变绿就点' },
    rounds: { type: Number, value: 3 },
    goalMs: { type: Number, value: 320 },
    // C1:服务端发的挑战身份(0 = 没有,照旧只交成绩)
    attemptId: { type: Number, value: 0 },
  },
  data: {
    full: false,
    phase: 'idle',        // idle | wait | go | done
    big: '—',
    unit: '',
    gres: null,           // 结果行 { ok, t, fade }(utils/gk-result.js)
    roundText: '',
    badN: 0,              // 第几次抢跑:记号换号重显(原型 api.bad 先删旧行再追加,✗ 每次都重新显出)
  },
  observers: {
    'show, rounds': function (show, rounds) {
      if (!show) { this._abortRound(); gkResult.reset(this); this._closed = true; this._configSignature = ''; return; }
      // 开表后服务端回流会把同值属性再赋一遍:配置没变就不重置台面(与 typein 的 _roundSignature 同口径)
      const signature = String(rounds);
      if (signature === this._configSignature && !this._closed) return;
      this._configSignature = signature;
      this._abortRound();
      gkResult.reset(this);
      this._closed = false;
      this._manual = this.data.gkInl === false;
      this._sub = ''; this.setData({ phase: 'idle', big: '—', unit: '', roundText: '' });
      // 变色就点没有限时或倒数。重开仅重置台面，不提交旧测量。
      const stage = this.selectComponent('#cy-play-stage');
      if (stage && !this._hidden && !this._detached) stage.begin();
      // 2026-12-08 kitsB(lead games-r1):原型 KIT.react 一打开就 arm() —— 红「等它变色…」,随后自己转绿;不再停在「点一下开始」等第一下。
      // 切后台 / 被打断回来仍是「点一下开始」(_abortRound):那时人不一定在看屏,不替玩家开表。
      if (!this._manual && this.data.autoArm && !this._hidden && !this._detached) this._arm();
    },
  },
  lifetimes: {
    attached() {
      const owner = this.selectOwnerComponent && this.selectOwnerComponent();
      if (owner && owner.data.kit && !owner.data.inline && !owner.data.carol) this.setData({ full: true });
    },
    detached() { this._detached = true; this._abortRound(); gkResult.clearTimers(this); } },
  pageLifetimes: {
    hide() { this._hidden = true; this._abortRound(); },
    show() { this._hidden = false; },
  },
  methods: {
    _passed: passed,

    _stop() { if (this._timer) { clearTimeout(this._timer); this._timer = null; } },

    /** 原型的 setTimeout(arm, 900):一轮读数停 900ms 后自动回到等待;期间点了不算(见 onTap)。 */
    _later(phase) {
      const epoch = this._roundEpoch;
      this._stop();
      this._timer = setTimeout(() => {
        if (!this._active(epoch) || this.data.phase !== phase) return;
        this._timer = null;
        this._arm();
      }, slow(NEXT_MS));   // 只放慢读数后的停拍;等待变色不动(计的是真反应时间)
    },

    _active(epoch) {
      return !this._hidden && !this._closed && !this._detached && this.data.show
        && (epoch === undefined || epoch === this._roundEpoch);
    },
    _abortRound() {
      this._roundEpoch = (this._roundEpoch || 0) + 1;
      this._stop();
      this._times = []; this._armed = false; this._goAt = null; this._reporting = false;
      const done = this.data.phase === 'done';
      this._sub = done ? '这一局结束了' : '';
      if (!done || !this._manual) this.setData({ phase: done ? 'done' : 'idle', big: '—', unit: '', roundText: '' });
    },

    /** 抢跑(原型 api.bad('太早了'); arm()):红叉一行 + 重触感 + 台面淡红一闪,色块当下重新等。这一轮作废,不判整局输。 */
    _early() {
      this._stop(); this._goAt = null;
      judgeHaptic.bad(this);   // 原型 api.bad 的 vibrate(60)
      this.setData({ badN: this.data.badN + 1 });
      if (!this._manual) gkResult.bad(this, '太早了', { silent: true });
      const stage = this.selectComponent('#cy-play-stage');
      if (stage && typeof stage.nudge === 'function') stage.nudge();
      if (this._manual) {
        this._roundEpoch++;
        this.setData({ phase: 'early', big: '抢跑', unit: '', roundText: '点一下重开这一轮' });
      } else this._arm();
    },

    /** 进入等待:红屏,随机若干毫秒后转绿。 */
    _arm() {
      if (!this._active()) return;
      const epoch = this._roundEpoch = (this._roundEpoch || 0) + 1;
      this._goAt = null;
      if (this._manual) gkResult.reset(this);
      this._sub = ''; this.setData({ phase: 'wait', big: this._manual ? '等它变绿' : '等它变色…', unit: '', roundText: '' });
      /* 开表要报给服务端:成绩按服务器时间复核,不先开表提交会被判成「还没开始」。
         第一轮报一次就够,服务端记的是这一局的起点。 */
      // 开表那一刻手里的号是上一局的;只有这次开表后服务端新发的号才随成绩交
      if (!this._armed) { this._armed = true; this._attemptAtRun = this.data.attemptId; this.triggerEvent('start'); }
      if (!this._active(epoch)) return;
      this._stop();
      this._timer = setTimeout(() => {
        if (!this._active(epoch) || this.data.phase !== 'wait') return;
        this._timer = null;
        this._clock = this._manual && typeof wx !== 'undefined' && wx.getPerformance ? wx.getPerformance() : null;
        if (!this._clock || typeof this._clock.now !== 'function') this._clock = null;
        this._goAt = this._clock ? this._clock.now() : Date.now();
        this._sub = ''; this.setData({ phase: 'go', big: '点！', unit: '' });
      }, this._manual ? Math.round(1400 + Math.random() * 2800) : pickWait());
    },

    onTap() {
      if (!this._active()) return;
      const phase = this.data.phase;

      // 一轮读数停着的那 900ms 不接点(原型 if (state !== 'go') return;到点自己回到等待)
      if (phase === 'early') { this._arm(); return; }
      if (phase === 'idle') { if (this._timer) return; this._arm(); return; }

      // 抢跑:这一轮作废,但不判整局输 —— 抢跑是操作失误,不是答错
      if (phase === 'wait') { this._early(); return; }

      if (phase !== 'go') return;

      const ms = Math.round((this._clock ? this._clock.now() : Date.now()) - this._goAt);
      this._goAt = null;
      // 低于人类反应下限的不收:那是提前按住不放蹭出来的,后端也会判抢跑
      if (ms < MIN_HUMAN_MS) { this._early(); return; }

      this._times.push(ms);
      const doneCount = this._times.length;

      // 中间几轮不震(原型只在 api.ok / api.bad 那一下震);整局的「做成了」落在最后的结果行
      if (doneCount < (this.data.rounds || 3)) {
        this._sub = doneCount + '/' + (this.data.rounds || 3) + ' 轮';   // 轮次进度只留在实例上(原型色块上只有读数)
        this.setData({ phase: 'idle', big: ms + '', unit: '毫秒' });
        if (this._manual) this.setData({ roundText: '第 ' + doneCount + ' 轮 · 点一下开下一轮' });
        else this._later('idle');
        return;
      }

      const epoch = this._roundEpoch;
      const times = this._times.slice();
      const best = bestOf(times);
      const ok = passed(this._times, this.data.goalMs);
      // 色块留最后一轮的读数(原型 pad.textContent = ms + ' 毫秒'),最快那次写在结果行里
      this._sub = doneCount + ' 轮里最快 ' + best + ' 毫秒';
      this.setData({ phase: 'done', big: String(this._manual ? best : ms), unit: '毫秒',
        roundText: '平均 ' + Math.round(times.reduce((sum, t) => sum + t, 0) / doneCount) + ' 毫秒' });
      // 达标:原型 api.ok 的结果行(绿勾 + 一句 +「继续」),不弹整屏判定;没达标(线上规则)仍由台面出失败屏
      const stage = this.selectComponent('#cy-play-stage');
      this._reporting = true;
      if (ok) {
        // 先摆结果行(台面 self-result 跟着它变真),再让台面记判定:触感、verdict、角标填满、点阵波都还是台面那一套,只是不盖判定屏
        gkResult.ok(this, '最快 ' + best + ' 毫秒', { silent: true });
        if (stage && typeof stage.win === 'function') stage.win('最快 ' + best + ' 毫秒');
        if (stage && typeof stage.ring === 'function') stage.ring(false);
        this._setVerdict('win');
      } else {
        if (stage && typeof stage.fail === 'function') stage.fail(false);
        this._setVerdict('fail');
      }
      this._reporting = false;
      // 成绩报服务端,由它拿真实墙钟复核 —— 本地这几个数只是显示
      if (this._active(epoch)) this.triggerEvent('submit', withAttempt({ times: times, bestMs: best, passed: ok },
        { attemptId: freshAttempt(this.data.attemptId, this._attemptAtRun) }));
    },

    _setVerdict(next) {
      const stage = typeof this.selectComponent === 'function' ? this.selectComponent('#cy-play-stage') : null;
      if (stage && typeof stage.setData === 'function' && (stage.data || {}).verdict !== next) stage.setData({ verdict: next });
    },
    onVerdict(e) { if (this._active() && this._reporting) this.triggerEvent('verdict', e.detail); },
    onClose() { this._closed = true; this._abortRound(); gkResult.reset(this); this._setVerdict(''); this.triggerEvent('close'); },
  },
});
