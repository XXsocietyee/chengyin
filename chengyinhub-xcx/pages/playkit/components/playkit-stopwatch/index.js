// cy-playkit-stopwatch · 精准停表
// 2026-12-07 业主:与 HTML 原型一致(kitsC · games.js KIT.stopwatch + games.css .swt / .hold / .sw__b):
// 题目在上,72px 读数 0.00,3 秒后读数模糊成「?.??」;一颗 150px 圆钮「开始 / 停 / 再来一次」;
// 底下一行「目标 N 秒 · 3 秒后数字会藏起来」。没有 3-2-1,按「开始」当下就走。
//
// 盲停:表一走起来,走动的数字就藏了 —— 目标不藏,它是规则,不是答案。
// 不藏数字的话这题是「读秒」不是「估时」,谁都满分。
//
// ★ 容差在这个玩法里**不是**秘密,要下发:玩家得先知道才谈得上瞄准。
// 这一点与猜数字相反 —— 那边容差能反推出答案区间,所以那边藏。
//
// 判定仍在服务端:客户端报的毫秒数是设备时钟算的,而设备时钟玩家改得动。
// 后端用 START_CHALLENGE 的服务端经过时间检查上报值的合理性上界，
// 命中仍按本机上报的停表毫秒数计算，不是服务端精确测量。

const TICK_MS = 50;
const HIDE_AFTER_MS = 3000;         // 原型 s < 3 ? s.toFixed(2) : '?.??'
const MASK = '?.??';

/** 走动读数:秒,两位小数。原型 s.toFixed(2)。 */
const secs = (ms) => (Math.max(0, ms) / 1000).toFixed(2);

/** 差多少秒。早停与晚停一视同仁,取绝对值。 */
const diffSeconds = (elapsedMs, targetSeconds) =>
  Math.abs(Math.max(0, elapsedMs) / 1000 - targetSeconds);

/** 结果行里的偏差(原型 diff.toFixed(2)):两位小数;只有两位会把「判没中」写得像中了(或反过来)时才给三位 ——
 *  容差是 ±0.300 秒,「差了 0.30 秒」却判没中会让人以为判错了(第十二轮 k7 N9)。 */
function diffText(diff, tolSeconds) {
  const two = diff.toFixed(2);
  return (Number(two) <= tolSeconds) === (diff <= tolSeconds) ? two : diff.toFixed(3);
}

const reducedMotionBehavior = require('../../../../behaviors/reduced-motion.js');
const motion = require('../../../../utils/motion.js');
const judgeHaptic = require('../../utils/judge-haptic.js');
// C1:停表毫秒是本机自报;挑战身份与奖励上限只搬服务端的
const { withAttempt, freshAttempt, rewardNote } = require('../../utils/sensor-contract.js');
// 结果行(原型 gameApi ok / bad):绿勾 + 一句 +「继续」/ 红叉 + 一句 2.2s 淡出;触感在这边给(对 medium / 错 heavy),结果行静音
const gkResult = require('../../utils/gk-result.js');

Component({
  behaviors: [reducedMotionBehavior],
  properties: {
    show: { type: Boolean, value: false },
    // 题目(原型 .gk__t);商家没填就用原型那句「心里默数，在第 N 秒停下」
    kicker: { type: String, value: '' },
    targetSeconds: { type: Number, value: 10 },
    toleranceMs: { type: Number, value: 300 },
    tries: { type: Number, value: 0 },      // 0 = 不限
    used: { type: Number, value: 0 },       // 第十二轮 k8 N9:服务端已记的失手次数(重进不从满格算)
    // C1:服务端开表发的挑战身份(0 = 没有)与奖励上限(空 = 服务端没说,什么都不承诺)
    attemptId: { type: Number, value: 0 },
    rewardCeiling: { type: String, value: '' },
  },
  data: {
    full: false,
    goal: '', marginText: '', tone: '', deviation: '',
    phase: 'intro',                          // intro | run | over
    big: '0.00',
    hidden: false,
    blur: '',                                // 模糊那层写的字:藏起来时「?.??」,停表那一下换成成绩再淡出
    gres: null,                              // 结果行 { ok, t, fade }(utils/gk-result.js)
    badN: 0,                                 // 第几次没停准:记号换号重显(原型 api.bad 先删旧行再追加)
    targetText: '10.000',
    rewardNote: '',
  },
  /* ⚠️ 这里监听的四个全是**属性**,组件内部一个都不许写(targetText 才是
     内部那份)。observer 监听它、内部又写它,会自己触发自己,死循环把运行时打挂,
     而且一条错都不报 —— 掷骰子那屏踩过一次,查了很久才发现不是环境的问题。 */
  observers: {
    rewardCeiling(value) { this.setData({ rewardNote: rewardNote(value) }); },
    'show, kicker, targetSeconds, toleranceMs, tries': function (show, kicker, target, tol, tries) {
      if (!show) { this._stop(); gkResult.reset(this); this._configSignature = ''; return; }
      // 开表后服务端回流会把同值属性再赋一遍:配置没变就不重置台面(与 typein 的 _roundSignature 同口径)
      const signature = JSON.stringify([kicker, target, tol, tries]);
      if (signature === this._configSignature) return;
      this._configSignature = signature;
      this._stop();
      this._settled = false;
      gkResult.reset(this);
      this.setData({
        phase: 'intro', big: '0.00', hidden: false, blur: '',
        goal: Number(target || 0).toFixed(3).replace(/(\.\d\d)0$/, '$1'),
        marginText: (Number(tol || 0) / 1000).toFixed(3).replace(/(\.\d\d)0$/, '$1'),
        tone: '', deviation: '',
        targetText: Number(target || 0).toFixed(3),
      });
    },
  },
  lifetimes: {
    attached() {
      const owner = this.selectOwnerComponent && this.selectOwnerComponent();
      if (owner && owner.data.kit && !owner.data.inline && !owner.data.carol) this.setData({ full: true });
    },
    detached() { this._stop(); gkResult.clearTimers(this); } },
  // 切后台这一轮作废:回来时表还在走,那个成绩不是估出来的
  pageLifetimes: { hide() { this._abort(); } },
  methods: {
    _stop() { if (this._timer) { clearInterval(this._timer); this._timer = null; } },

    _abort() {
      // 已经落定的一局(停准了的结果行 / 次数用完的失败屏)没有可作废的东西:切后台回来结果还在
      if (this.data.phase === 'intro' || this._settled) return;
      this._stop();
      this.setData({ phase: 'intro', big: '0.00', hidden: false, blur: '', tone: '', deviation: '' });
    },

    /** 圆钮一颗管三件事(原型 .sw__b):开始 → 停 → 没停准时「再来一次」 */
    onSurface() {
      if (this.data.phase === 'run' && Date.now() - this._t0 >= 100) this.onBtn();
    },
    onBtn() {
      if (this.data.full && (!this.data.show || this._settled || Date.now() - this._lastTap < 100)) return;
      this._lastTap = Date.now();
      if (this.data.phase === 'intro') this.onStart(); else this.onStop();
    },

    /** 「开始」→ 台面 begin(停表不数 3-2-1,原型按下就走)→ bind:run 回到这儿真正开跑 */
    onStart() {
      const stage = this.selectComponent('#cy-play-stage');
      if (stage) stage.begin(); else this.onRun();
    },

    onRun() {
      this._settled = false;
      this._t0 = Date.now();
      // 开局那一刻手里的号是上一局的;只有这一局开表后服务端新发的号才随成绩交
      this._attemptAtRun = this.data.attemptId;
      if (this.data.gres && this.data.gres.ok) gkResult.reset(this);
      this.setData({ tone: '', deviation: '', phase: 'run', big: '0.00', hidden: false, blur: '' });
      this._stop();
      this._timer = setInterval(() => this._tick(), TICK_MS);
      // 开表要报给服务端，用于检查本机上报用时的合理性上界；
      // 不先开表,SUBMIT_STOPWATCH 会被判成「还没开始」
      this.triggerEvent('start');
    },

    _tick() {
      const ms = Date.now() - this._t0;
      // 忘了停也不能永远走下去:超目标 30 秒当这局没发生
      if (ms > (this.data.targetSeconds + 30) * 1000) { this._abort(); return; }
      if (ms >= (this.data.full ? 1000 : HIDE_AFTER_MS)) {
        // 藏起来之后每拍再 setData 一次是白刷:屏上那两处已经不动了
        if (!this.data.hidden) this.setData({ hidden: true, big: MASK, blur: MASK });
        return;
      }
      const big = secs(ms);
      if (big !== this.data.big) this.setData({ big });
    },

    onStop() {
      // 停完还有次数时停在这一屏,读数留着;再点一下开下一局(原型那颗「再来一局」)
      if (this.data.phase === 'over') { this.onRun(); return; }
      if (this.data.phase !== 'run' || this._settled) return;  // L02-175
      this._stop();
      const elapsed = Date.now() - this._t0;
      const tol = this.data.toleranceMs / 1000;
      const diff = diffSeconds(elapsed, this.data.targetSeconds);
      const hit = diff <= tol;
      const late = elapsed / 1000 > this.data.targetSeconds;
      // 第十二轮 k7 N9:偏差按判定的精度写(容差是 ±0.300 秒),「早 0.30 秒」却判没中会让人以为判错了
      const detail = diff < 0.0005 ? '正好命中' : (late ? '晚 ' : '早 ') + diff.toFixed(3) + ' 秒';


      // 次数记账在台面:十九个玩法共用同一套「还能错几次」,不各存一份
      const stage = this.selectComponent('#cy-play-stage');
      const exhausted = !hit && stage ? stage.miss() : false;

      this._settled = !!(hit || exhausted);
      this.setData({
        tone: hit ? 'win' : 'lose', deviation: detail,
        phase: hit || exhausted ? 'run' : 'over',
        big: secs(elapsed), hidden: false, blur: secs(elapsed),
      });
      // 偏差与剩余次数只留在实例上:屏上是结果行那一句,次数是台面右上角那排点
      this._dev = detail; this._left = stage ? stage.data.triesLeft : 0;
      // 结果照原型:停准 api.ok('差 X 秒')、没停准 api.bad('差了 X 秒') + 圆钮「再来一次」,都是读数下面的一行,不弹整屏判定。
      // 答错不算通关:没停准且次数用完(线上规则,原型没有这一态)就是失败,仍由台面出失败屏
      // 触感只在结果落下那一刻(原型 api.ok vibrate([15, 40, 25]) / api.bad vibrate(60));停准与失败屏的那一下由台面给
      if (hit) {
        // 先摆结果行(台面 self-result 跟着它变真),再让台面记判定:触感、verdict、角标填满、点阵波都还是台面那一套,只是不盖判定屏
        gkResult.ok(this, '差 ' + diffText(diff, tol) + ' 秒', { silent: true });
        if (stage && typeof stage.win === 'function') stage.win('差 ' + diffText(diff, tol) + ' 秒');
        if (stage && typeof stage.ring === 'function') stage.ring(false);
        this._setVerdict('win');
      } else if (exhausted) {
        if (stage && typeof stage.fail === 'function') stage.fail(false);
        this._setVerdict('fail');
      } else {
        judgeHaptic.bad(this);
        this.setData({ badN: this.data.badN + 1 });
        gkResult.bad(this, '差了 ' + diffText(diff, tol) + ' 秒', { silent: true, stay: true });
        if (stage && typeof stage.nudge === 'function') stage.nudge();
      }
      this.triggerEvent('submit', withAttempt({ elapsedMs: elapsed, deviationMs: diff * 1000, hit: hit },
        { attemptId: freshAttempt(this.data.attemptId, this._attemptAtRun) }));
    },

    _setVerdict(next) {
      const stage = typeof this.selectComponent === 'function' ? this.selectComponent('#cy-play-stage') : null;
      if (stage && typeof stage.setData === 'function' && (stage.data || {}).verdict !== next) stage.setData({ verdict: next });
    },
    onVerdict(e) { this.triggerEvent('verdict', e.detail); },
    onClose() { this._stop(); gkResult.reset(this); this._configSignature = ''; this._setVerdict(''); this.triggerEvent('close'); },
  },
});
