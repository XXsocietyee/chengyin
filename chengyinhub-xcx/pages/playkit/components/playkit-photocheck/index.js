// cy-playkit-photocheck · 拍照审核(契约 §2.2,2026-09-17 改版:接真视觉模型)
//
// 两步走,与 qa 拍照题同一条路:**先选/拍一张 → 页面把它传上去拿地址 → 再提交**。
// 组件这里只做前一半:选完就把临时路径抛给页面,**本组件不发任何请求、也不再读像素**。
//
// ★ 判定全在服务端(契约 §2.2):照片交给视觉模型按作者写的 requirement 判,
//   客户端只报原始输入。原先「本地算亮区/边缘/清晰度 → 随图上报 score」那套整段删除 ——
//   客户端报的分可伪造,也判不了「有没有拍到『新』字招牌」这种语义要求。
//
// 服务端可能给降级态(degraded:模型不可用/超时/解析失败):这时**不判死也不假装通过**,
// 这一屏只说清「这次没能审」,不许出现「审核通过 / 不通过」这类假结论。

const reducedMotionBehavior = require('../../../../behaviors/reduced-motion.js');
const replayMotionBehavior = require('../../behaviors/replay-motion.js');
const motion = require('../../../../utils/motion.js');
const judgeHaptic = require('../../utils/judge-haptic.js');
const cyToast = require('../../../../utils/toast.js');
const mediaDenied = require('../../utils/media-denied.js');
const { tidyText } = require('../../utils/keep-numerals.js');
const { photoReason } = require('../../utils/photo-reason.js');
// C1:核验说明只认服务端 photoVerified=true;兜底放行另有一句,不说「这张过了」
const { PHOTO_VERIFIED_NOTE, PHOTO_FALLBACK_VERDICT, rewardNote } = require('../../utils/sensor-contract.js');
const { darkFrame, canCheck } = require('../../utils/dark-frame.js');   // 1219 R6 BUG-15:与识物卡同一道本机快检
const liveCam = require('../../utils/live-cam.js');
const { shrinkPhoto } = require('../../utils/photo-shrink.js');   // review-1221 #7:长边缩到 1280 再传

/* 2026-12-08 kitsB(原型 games.js KIT.photoCheck):
   LEAVE_MS  关掉时取景卡 .36s 滑回去,原型 380ms 后才真的拆层;
   RESULT_MS 绿退场开始后 420ms 结果才出来(dither.js liquidWash 的 setTimeout(res, 420));
   SEND_MS   「交出去了、还没轮到服务端判」(上传中)最长等这么久:页面每条失败路都会回 photoFailSeq,这只是兜底,免得两颗压暗的钮卡死。 */
const LEAVE_MS = 380;
const RESULT_MS = 420;
const SEND_MS = 30000;
/* 2026-12-09 proto/camera-r7:取景卡落稳(pop.wxs drop 的弹簧约半秒)才挂原生相机,与拍物成卡 VF_IN_MS 同一拍 */
const CAM_IN_MS = 540;

/** 取景层顶边避开微信胶囊(与 playkit-objectcard 同一条算式):优先胶囊底 + 8px,次选状态栏 + 52px,兜底 96px。 */
function capsuleSafeTop() {
  let topSafe = 96;
  try {
    const sys = typeof wx !== 'undefined' && (wx.getWindowInfo ? wx.getWindowInfo() : (wx.getSystemInfoSync && wx.getSystemInfoSync()));
    const menu = typeof wx !== 'undefined' && wx.getMenuButtonBoundingClientRect && wx.getMenuButtonBoundingClientRect();
    if (menu && menu.bottom > 0) topSafe = Math.round(menu.bottom + 8);
    else if (sys && sys.statusBarHeight > 0) topSafe = Math.round(sys.statusBarHeight + 52);
  } catch (e) { /* 拿不到就用默认值 96 */ }
  return topSafe;
}

Component({
  behaviors: [reducedMotionBehavior, replayMotionBehavior],
  properties: {
    show: { type: Boolean, value: false },
    title: { type: String, value: '' },
    shotNote: { type: String, value: '' },
    maxTries: { type: Number, value: 0 },
    fallback: { type: String, value: 'retake' },
    tries: { type: Number, value: 0 },
    passed: { type: Boolean, value: false },
    flagged: { type: Boolean, value: false },
    // 模型不可用等降级态 + 服务端给的那句不过的理由(契约 §2.2 state.photoCheck)
    degraded: { type: Boolean, value: false },
    lastReason: { type: String, value: '' },
    lastUrl: { type: String, value: '' },
    // C1:服务端 photoVerified(视觉模型当场真判 PASS)与奖励上限;缺失时不说核验、不承诺奖励
    photoVerified: { type: Boolean, value: false },
    rewardCeiling: { type: String, value: '' },
    // 内嵌呈现(故事流里就地玩)。只影响取不取景,不影响判定 —— 见 onShoot 的说明
    inline: { type: Boolean, value: false },
    // 取景轮廓(S1):作者给的半透明轮廓，玩家把实物套进去再按快门。没配则整块取景逻辑不启动
    frameUrl: { type: String, value: '' },
    frameOpacity: { type: Number, value: 40 },
    // 拍物成卡:判过时服务端随本次回包带回来的那张卡(契约 §10.2)。null = 这一屏没有卡。
    card: { type: Object, value: null },
    // P-24:页面上传失败一次就 +1(单调递增);组件只认比见过的大,屏上写「上传失败，请重拍」
    photoFailSeq: { type: Number, value: 0 },
    // 失败发生在哪一步:'submit' = 照片已传上去、提交没成(保留地址,可重新提交);其它 = 上传失败
    photoFailKind: { type: String, value: '' },
    // 页面正等服务端视觉判分
    judging: { type: Boolean, value: false },
    // CG-ALL-12 只记录(photoCheck.mode=RECORD):不审、不判对错,拍了就记(页面发 SUBMIT_PHOTO_RECORD);
    // 服务端没下发 mode 时为 false,行为与今天相同。相机被拒时可文字确认「不拍照，继续」
    recordOnly: { type: Boolean, value: false },
    // 只记录站上本局是文字确认继续的(服务端 state.photoCheck.textConfirmed),不是拍了照
    textConfirmed: { type: Boolean, value: false },
    // 真机 1219(K1 / N8):作者开了 allowSkip 的审核站也给「不拍照，继续」(同一条 textconfirm,服务端收 textConfirmed)
    allowSkip: { type: Boolean, value: false },
    // 2026-12-07:服务端回执里的 AI 参考分 { score, comment, note };没给就是 null,屏上不出分(不造占位分)
    aiScore: { type: Object, value: null },
    // camera-r7b:旧版拍照题 / 站点照片凭证 / 到场拍照的宿主没有自己的上传 —— 提交时组件照原路 app.chooseImage(paths 直传、不裁剪)上传,抛 uploaded {urls}
    uploadDirect: { type: Boolean, value: false },
    // 2026-12-17 上海寻树支线:只许现场拍,藏掉「从相册选」(别的拍照站不受影响)
    cameraOnly: { type: Boolean, value: false },
  },
  data: {
    moreShow: false, moreItems: [],   // 整屏取景右下 ⋯ 的底部菜单
    busy: false,
    veiled: false,   // 真机 z39 Q84b:页面问照片单独同意时把这一层藏起来(Skyline 上它总压在弹窗上面)
    darkNote: false,   // 1219 R6 BUG-15:「太暗了，再拍一张」常驻到下一张
    uploadFail: '',
    resubmit: false,
    triesLabel: '',
    verdict: '',
    verdictKind: '',
    reason: '',
    verifiedNote: '',
    rewardNote: '',
    // 轮廓图没加载出来:只把那条线藏掉，取景与提交照常
    outlineFailed: false,
    // CG-ALL-29:拍完先在框里预览,玩家点「提交这张」才交给页面上传;没提交就不上传
    pendingPath: '',
    // 2026-12-07 kitsC:刚交出去的那张(本地临时路径)。原型提交后卡里还是这张照片(糊开等绿色液体),
    // 不能一提交就退回空取景框;上传失败(要重拍)或换了新的一张就清掉。只用来显示,不再上传。
    sentPath: '',
    // 只记录站上相机被拒后才亮出「不拍照，继续」
    skipOffer: false,
    // 取景层顶部安全位置(px),避让状态栏与微信胶囊
    viewfinderTop: 96,
    // 2026-12-08 kitsB:交出去了、页面还在上传(judging 之前)。原型按下「提交」后 重拍 / 提交 两颗都在、都压暗,不退回快门
    sending: false,
    // 正在收起(取景卡滑回去、遮罩淡出),LEAVE_MS 后才抛 close
    leaving: false,
    // 刚等完一轮判(绿退场中):结果晚 RESULT_MS 出来
    washed: false,
    // 照片闪亮缩回那一下(pop.wxs snap):换一个正数播一次;时长跟 washed 走:450ms = 拍下,600ms = 审完
    snapSeq: 0,
    // 2026-12-09 proto/camera-r7:取景卡里挂着实时相机(原型卡里是满框实景)。开发者工具 / 权限被拒 / 相机报错时为 false,卡里回落到占位图标
    liveCam: false,
    // 上一张(lastUrl)已判过没过,玩家按快门要重拍:先把卡里换回实时取景,再按一下才拍
    aim: false,
  },
  lifetimes: {
    attached() {
      const owner = this.selectOwnerComponent && this.selectOwnerComponent();
      const host = owner && owner.data;
      if (host && host.kit && host.kit.type === 'photocheck' && !host.carol && !host.inline && !this.data.inline && !this.data.uploadDirect) {
        this.setData({ fullPlay: true });
      }
      const top = capsuleSafeTop();
      if (top !== this.data.viewfinderTop) this.setData({ viewfinderTop: top });
      this._seenFailSeq = Number(this.data.photoFailSeq) || 0;   // 挂上之前的失败序号不再报(同拍物成卡 _failSeen)
      if (this.data.show) this._armCam();
    },
    ready() {
      const d = this.data;
      if (d.show && d.fullPlay && d.verdictKind) this._setVerdict(d.verdictKind === 'ok' ? 'win' : 'fail');
    },
    detached() { this._capture = null; this._clearSend(); this._clearCam(); clearTimeout(this._shotT); clearTimeout(this._resT); if (this._leaveT) { clearTimeout(this._leaveT); this._leaveT = null; } },
  },
  observers: {
    'photoFailSeq, photoFailKind': function (seq, kind) {
      const n = Number(seq) || 0;
      if (n <= (this._seenFailSeq || 0)) return;
      this._seenFailSeq = n;
      const submit = kind === 'submit';
      if (typeof this._clearSend === 'function') this._clearSend();
      // 业主 1221:拒绝了照片识别 —— 不是上传失败;给「不拍照，继续」,也可以再拍一张重新同意
      if (kind === 'consent') { this.setData({ uploadFail: '没有同意照片识别，可以不拍照继续', resubmit: false, skipOffer: true, busy: false, sending: false, washed: false, sentPath: '' }); return; }
      this.setData({ uploadFail: submit ? '提交失败，照片已保留' : '上传失败，请重拍', resubmit: submit, busy: false, sending: false, washed: false, sentPath: submit ? this.data.sentPath : '' });
    },
    show: function (on) {
      // 1.06(业主真机):第一次之后再开取景卡一直黑 / 占位 —— 上一次的相机报错把 _camErr 永久置上了;每次打开重新来
      if (on) { this._camErr = false; this._camRetried = false; this._camRetryOnce = false; this._shutterFails = 0; if (typeof this._armCam === 'function') this._armCam(); return; }
      if (typeof this._clearCam === 'function') this._clearCam();
      this._capture = null;
      clearTimeout(this._shotT); this._shotT = null;
      clearTimeout(this._resT); this._resT = null;
      if (this.data.liveCam || this.data.aim || this.data.busy) this.setData({ liveCam: false, aim: false, busy: false });
      if (typeof this._clearSend === 'function') this._clearSend();
      if (this._leaveT) { clearTimeout(this._leaveT); this._leaveT = null; }
      if (this.data.sentPath || this.data.sending || this.data.leaving || this.data.washed) this.setData({ sentPath: '', sending: false, leaving: false, washed: false });
    },
    judging: function (on) {
      if (on) {
        if (typeof this._clearSend === 'function') this._clearSend();
        this._wasJudging = true;
        this.setData({ uploadFail: '', resubmit: false, sending: false, washed: false });
        return;
      }
      // 判完:绿退场,照片闪亮缩回(原型 .washed .pv img 的 pvSnap .6s),结果晚 RESULT_MS 出来;内嵌没有绿层,不走这一段
      if (!this._wasJudging) return;
      this._wasJudging = false;
      if (this.data.inline || this.data.reducedMotion) return;
      this.setData({ washed: true, snapSeq: (this.data.snapSeq || 0) + 1 });
    },
    // 判过的那一下(原型 api.ok:vibrate([15,40,25]) + ditherWave):只在这一屏开着、passed 从假翻真时给;重进一个早就判过的站不给
    'show, passed': function (show, passed) {
      const was = this._seenPassed;
      this._seenPassed = !!passed;
      if (!show) { this._seenPassed = undefined; return; }
      if (!passed || was !== false) return;
      const fire = () => {
        if (!this.data.show || !this.data.passed) return;
        judgeHaptic.ok(this);
        const stage = typeof this.selectComponent === 'function' ? this.selectComponent('#cy-play-stage') : null;
        if (stage && typeof stage.ring === 'function') stage.ring(false);
      };
      if (this.data.washed || this.data.judging) { clearTimeout(this._resT); this._resT = setTimeout(fire, RESULT_MS); } else fire();
    },
    'photoVerified, rewardCeiling, passed': function (photoVerified, rewardCeiling, passed) {
      if (passed && this.data.sending) { if (typeof this._clearSend === 'function') this._clearSend(); this.setData({ sending: false }); }
      this.setData({
        uploadFail: passed ? '' : this.data.uploadFail,   // 过了就不再留着上一次的失败提示
        verifiedNote: passed && photoVerified === true ? PHOTO_VERIFIED_NOTE : '',
        rewardNote: passed && !this.data.cameraOnly ? rewardNote(rewardCeiling) : '',   // 圣诞颂歌(只能现场拍)本来就不发券,不写这句
      });
    },
    'show, tries, maxTries, passed, flagged, degraded, fallback, lastReason': function (show, tries, maxTries, passed, flagged, degraded, fallback, lastReason) {
      if (!show) { this._setVerdict(''); return; }
      const total = Number(maxTries) || 0;
      const used = Number(tries) || 0;
      const left = total > 0 ? Math.max(0, total - used) : 0;
      let verdict = '';
      let verdictKind = '';
      let reason = '';
      if (degraded) {
        /* 降级:这次没有结论。不许说「通过 / 不通过」。R11 g1 F3:跟服务端走 ——
           还有机会就重拍(服务端 passed=false),机会用完服务端放行(passed=true)才说先往下走。 */
        verdict = passed ? '这次没能审，先往下走' : '这次没能审，再拍一张';
        verdictKind = '';
        if (!passed) reason = tidyText(String(lastReason || '').trim());
      } else if (passed && (this.data.recordOnly || this.data.textConfirmed)) {   // 拒了照片处理同意、文字确认继续的审核站同一句
        // 只记录:没有对错,拍了就是记下了;没拍、文字确认继续的另说一句
        verdict = this.data.textConfirmed ? '没拍照，已继续' : '已记录';
        verdictKind = 'ok';
      } else if (passed && flagged) {
        // 次数用尽兜底放行:服务端 passed 与 flagged 同时为真。这张是「先算过」,不是「过了」
        verdict = PHOTO_FALLBACK_VERDICT;
        verdictKind = 'ok';
      } else if (passed) {
        verdict = '通过审核，照片收进证据卡';   // 原型 photoCheck api.ok
        verdictKind = 'ok';
      } else if (used > 0) {
        verdictKind = 'no';
        // 真实理由(服务端给的),有就摆给玩家看,别只丢一句「再拍一张」
        reason = photoReason(lastReason);
        verdict = /需要打开定位/.test(reason) ? '需要打开定位' : /找树区域/.test(reason) ? '不在找树区域' : '还差一点，再拍一张';   // 1.06 安卓走查:位置不对不是「差一点」
      }
      /* 第二次判定要重播。`wx:if="{{verdict}}"` 一旦为真就恒真,节点复用 ——
         连「这张过了」都不播,判定像是本来就在那。
         判据带上 used:再拍一张仍没过时文案一模一样,只看文案会漏掉这一次。
         首次出判定时 wx:if 由假转真、节点是新建的,prevVerdict 为空不走这里。 */
      const prevVerdict = this.data.verdict;
      const prevUsed = this._seenUsed;
      this._seenUsed = used;
      this.setData({
        triesLabel: total > 0 && !this.data.recordOnly ? ('还能重拍 ' + left + ' 次') : '',
        verdict,
        verdictKind,
        reason,
      });
      if (typeof this._setVerdict === 'function') this._setVerdict(verdictKind === 'ok' ? 'win' : (verdictKind === 'no' ? 'fail' : ''));
      if (prevVerdict && verdict && (verdict !== prevVerdict || used !== prevUsed)) this.replayMotion();
      /* FEEDBACK 1210-A:服务端判「还差一点」的那一下与判过那一下要分得开 —— 原型每个判错都是 gameApi.bad(vibrate(60) + 红波);
         原来这里只换一句红字,不震、不闪。只在这一屏亲眼看着次数涨上去时给;挂上时已有的次数(重进)不给。 */
      if (verdictKind === 'no' && prevUsed != null && used > prevUsed) {
        judgeHaptic.bad(this);
        const stage = typeof this.selectComponent === 'function' ? this.selectComponent('#cy-play-stage') : null;
        if (stage && typeof stage.nudge === 'function') stage.nudge();
      }
    },
  },
  methods: {
    veil(on) { this.setData({ veiled: on }); },

    /** 整屏打开时:能用就在取景卡里挂实时相机(卡落稳后才挂);内嵌、开发者工具、权限已拒、相机报过错都不挂,卡里留占位图标。 */
    _armCam(now, tapped) {
      this._clearCam();
      // Skyline 只在按快门时挂(z34 Q73)
      if (this.data.inline || this._camErr || this.data.liveCam || (this.renderer === 'skyline' && !tapped)) return;
      const seq = (this._camSeq = (this._camSeq || 0) + 1);
      liveCam.checkLiveCam((ok) => {
        if (!ok || seq !== this._camSeq || !this.data.show || this.data.inline || this._camErr) return;
        const on = () => { this._camT = null; if (seq === this._camSeq && this.data.show) this.setData({ liveCam: true }); };
        if (now || this.data.reducedMotion) on(); else this._camT = setTimeout(on, CAM_IN_MS);
      });
    },
    _clearCam() { this._camSeq = (this._camSeq || 0) + 1; if (this._camT) { clearTimeout(this._camT); this._camT = null; } if (this._camRetryT) { clearTimeout(this._camRetryT); this._camRetryT = null; } },
    /** 卡里此刻是不是实时取景(与 wxml 里挂 <camera> 的条件同一条) */
    _camShown() {
      const d = this.data;
      return !!(d.liveCam && !d.passed && !d.pendingPath && !d.sentPath && (d.aim || !d.lastUrl));
    },
    /** 取景卡里的相机起不来(权限被拒 / 设备不支持 / 被占):回落到占位图标,快门照旧走系统相机 / 相册 */
    onCamError() {
      this._clearCam();
      if (this.data.liveCam) this.setData({ liveCam: false });
      // 1.06:上一台相机还没释放完(微信一页只给一台)时新相机会报错 —— 先等 800ms 再挂一次,还不行才落到占位 + 相册
      if (!this._camRetryOnce && this.data.show && !this.data.inline) {
        this._camRetryOnce = true;
        this._camRetryT = setTimeout(() => { this._camRetryT = null; if (this.data.show) this._armCam(true); }, 800);
        return;
      }
      this._camErr = true;
    },
    /**
     * 拍一张 → 预览 → 「提交」才抛给页面走「上传再提交」两步;判定全在服务端。
     *
     * <p>2026-12-09 proto/camera-r7b(业主「拍照格式还不对,原格式是上半屏取景框」):所有拍照站只有原型 .pvpop 这一种 ——
     * 上半屏圆角取景卡里是实时相机,快门从这台相机拍(CameraContext.takePhoto);卡里正摆着上一张(没过)时先换回实时取景再拍。
     * 不再有整屏系统相机(chooseMedia camera)、整屏取景层(原 .pcv)。作者配的取景轮廓直接浮在取景卡里。
     * 卡里没挂上相机(开发者工具 / 权限没给 / 相机报错)时,快门先要一次相机权限再把相机挂回卡里;要不到就引导去设置,
     * 「从相册选」始终在。⚠️ 轮廓是取景辅助,不是判定条件。
     */
    onShoot() {
      // R11 g1 F3:只认服务端 passed。flagged 是留给商家的痕迹,不是「这一站定了」
      if (this.data.busy || this.data.judging || this.data.sending || this.data.passed) return;
      if (!this.data.cameraOnly && this.data.verdictKind === 'no') this._setVerdict('');
      if (this.data.pendingPath) { this._submitPending(); return; }
      if (this.data.resubmit) { this.setData({ uploadFail: '', resubmit: false }); this.triggerEvent('resubmit'); return; }
      if (this.data.uploadFail) this.setData({ uploadFail: '' });
      if (this.data.liveCam && !this._camErr) {
        if (!this._camShown()) { this.setData({ aim: true, sentPath: '' }); return; }
        this._takeLive();
        return;
      }
      this._askCam();
    },

    /** 卡里没有实时相机时按快门:开发者工具里直接开相册;真机先要一次相机权限,给了就把相机挂回卡里(再按一下拍),不给就引导去设置。
        只记录站被拒时亮出「不拍照，继续」。永远不开整屏系统相机。 */
    _askCam() {
      if (liveCam.isDevtools() || typeof wx.authorize !== 'function') { this.chooseViaMedia(); return; }
      const seq = this._camSeq;
      wx.authorize({
        scope: 'scope.camera',
        success: () => {
          if (seq !== this._camSeq) return;
          if (this._camErr && this._camRetried) { cyToast(this.data.cameraOnly ? '相机打不开，请稍后再试' : '相机打不开，可以从相册选一张'); return; }
          this._camRetried = !!this._camErr;
          this._camErr = false;
          this._armCam(true, true);
        },
        fail: (err) => {
          if (seq !== this._camSeq) return;
          if (this.data.recordOnly) { this.setData({ skipOffer: true }); return; }
          if (!mediaDenied.guideIfDenied(err || { errMsg: 'authorize:fail auth deny' })) cyToast(this.data.cameraOnly ? '相机打不开，请稍后再试' : '相机打不开，可以从相册选一张');
        },
      });
    },

    /** 2026-12-07 底栏「从相册选」(原型 pv__bar 的 从相册选):直接开相册,同样只是拿一张图,判定照旧在服务端 */
    /** 整屏取景右下 ⋯:从相册选 / 跳过拍照(只记录站相机被拒后才有),用系统底部菜单 */
    onMore() {
      const d = this.data, acts = [];
      if (!d.cameraOnly && !d.judging && !d.busy && !d.resubmit && !d.pendingPath) acts.push(['从相册选', 'onPickAlbum']);
      if ((d.allowSkip || d.skipOffer) && !d.passed && !d.judging) acts.push(['不拍照，继续', 'onTextConfirm']);
      if (!acts.length) return;
      this._moreActs = acts;
      this.setData({ moreShow: true, moreItems: acts.map((a) => a[0]) });
    },
    onMoreSelect(e) {
      const a = (this._moreActs || [])[e.detail.index];
      this.setData({ moreShow: false });
      if (a) this[a[1]]();
    },
    onMoreCancel() { this.setData({ moreShow: false }); },
    onPickAlbum() {
      if (this.data.cameraOnly || this.data.busy || this.data.judging || this.data.sending || this.data.passed || this.data.pendingPath) return;
      if (this.data.uploadFail) this.setData({ uploadFail: '', resubmit: false });
      this.chooseViaMedia();
    },

    /** 从相册选一张(底栏「从相册选」,以及开发者工具里的快门)。只开相册,不开整屏系统相机。 */
    chooseViaMedia() {
      // busy 与改版前一致:选图期间按钮压住，连点不会起第二个选择器
      this.setData({ busy: true });
      const capture = this._capture = {};
      wx.chooseMedia({
        count: 1, mediaType: ['image'], sourceType: ['album'], sizeType: ['compressed'],
        success: (res) => {
          if (capture !== this._capture) return;
          const file = (res && res.tempFiles && res.tempFiles[0]) || {};
          this._emitShot(file.tempFilePath || '', file.size, !res);
        },
        fail: (err) => {
          if (capture !== this._capture) return;
          this.setData({ busy: false });
          const msg = String((err && err.errMsg) || '');
          // 只记录站:相机 / 相册被拒(不是主动取消)时亮出「不拍照，继续」,不再弹去设置的引导
          if (this.data.recordOnly && !/cancel/i.test(msg)) { this.setData({ skipOffer: true }); return; }
          mediaDenied.guideIfDenied(err);
        },
      });
    },

    /** CG-ALL-29:预览里点「提交这张」才把临时路径交给页面去上传 + 提交。 */
    _submitPending() {
      const path = this.data.pendingPath;
      this.setData({ pendingPath: '', sentPath: path || '', sending: !!path, washed: false });
      if (!path) return;
      this._clearSend();
      this._sendT = setTimeout(() => { this._sendT = null; if (this.data.sending) this.setData({ sending: false }); }, SEND_MS);
      if (this._sendT && typeof this._sendT.unref === 'function') this._sendT.unref();   // 单测进程不为这只兜底表多等;小程序里是数字,没有这一步
      // 提交这一下不震(原型:震在拍下那一下 vibrate(12) 与判过那一下 [15,40,25],见 _emitShot 与 'show, passed')
      if (this.data.uploadDirect) {
        getApp().chooseImage((urls) => this.triggerEvent('uploaded', { urls: urls || [] }), 1, { paths: [path], skipCrop: true,
          onUploadDone: (r) => { if (!(r && r.ok)) { this._clearSend(); this.setData({ uploadFail: '上传失败，请重拍', sending: false, sentPath: '' }); } return false; } });
        return;
      }
      const size = this._pendingSize;
      shrinkPhoto(path, (p) => this.triggerEvent('shoot', { tempFilePath: p, size: p === path ? size : undefined }));
    },
    _clearSend() { if (this._sendT) { clearTimeout(this._sendT); this._sendT = null; } },
    /** 预览里「重拍」:丢掉这张(本来就没传),回到拍照。 */
    onRetake() {
      if (this.data.busy || this.data.judging || this.data.sending) return;
      // 卡里有实时相机:丢掉这张就回到取景,再按快门才拍(原型 重拍 → 回到取景中)
      this.setData({ pendingPath: '', aim: true });
    },
    /** 「不拍照，继续」:文字确认后页面发 SUBMIT_PHOTO_RECORD {textConfirmed:true},服务端记这一站没拍、照常完成。 */
    onTextConfirm() {
      if (this.data.fullPlay && this.data.sending) return;
      if (!(this.data.allowSkip || this.data.recordOnly || this.data.skipOffer) || this.data.busy || this.data.judging || this.data.passed) return;
      // 1219 R6 BUG-16:以前先弹「不拍照，继续？」确认框 —— 框画在页面上、压着原生相机,安卓上点哪都被相机吃掉,玩家卡死只能返回。
      // 照识物卡:链接字本身就说清了,点了就走
      if (this.data.fullPlay) {
        const now = Date.now();
        if (now < this._skipUntil) return;
        this._skipUntil = now + 600;
      }
      this.triggerEvent('textconfirm');
    },

    /** 取景卡里的实时相机按快门:连着两次拍不上(相机被占 / 机型不兼容,都不触发 binderror)就收掉相机,留占位与「从相册选」。 */
    _takeLive() {
      if (this.data.busy) return;
      this.setData({ busy: true });
      // 1.06 安卓真机:takePhoto 偶尔不回调,busy 卡死后快门全失灵 —— 6 秒没回就放开
      clearTimeout(this._shotT);
      // 超时可以重拍。旧快门返回时不能撤掉下一次的计时或替换预览。
      const capture = this._capture = {};
      this._shotT = setTimeout(() => { this._shotT = null; if (this.data.busy) { this._capture = null; this.setData({ busy: false }); cyToast('这张没拍上，再按一次'); } }, 6000);
      wx.createCameraContext(this).takePhoto({
        quality: 'high',
        success: (res) => { if (capture !== this._capture) return; clearTimeout(this._shotT); this._shotT = null; this._shutterFails = 0; if (this.renderer === 'skyline') this.setData({ liveCam: false, aim: false }); this._emitShot(res && res.tempImagePath, undefined, false); },
        fail: () => {
          if (capture !== this._capture) return;
          clearTimeout(this._shotT); this._shotT = null;
          this.setData({ busy: false });
          this._shutterFails = (this._shutterFails || 0) + 1;
          if (this._shutterFails >= 2) {
            this.onCamError();
            cyToast(this.data.cameraOnly ? '相机拍不出来，再按一次快门' : '相机拍不出来，可以从相册选一张');
            return;
          }
          cyToast('这张没拍上，再按一次');
        },
      });
    },

    /** 一张照片到手:退出取景，没路径就说清，有路径才抖一下并抛给页面。 */
    _emitShot(tempFilePath, size, aborted) {
      this.setData({ busy: false, uploadFail: '', resubmit: false });   // 新一次尝试开始:清掉上一次的失败提示
      if (!tempFilePath) {
        if (!aborted) cyToast('没拿到照片');
        return;
      }
      // 1219 R6 BUG-15:全黑 / 一片纯色先在本机拦下(同识物卡),那一句常驻到下一张
      if (this.data.darkNote) this.setData({ darkNote: false });
      if (!canCheck()) { this._keepShot(tempFilePath, size); return; }
      this.setData({ busy: true });
      const capture = this._capture;
      darkFrame(tempFilePath).then((dark) => {
        if (capture !== this._capture || !this.data.show) return;
        // 真机 z37 Q77d:本机只拦第一张黑照,再黑也交给服务端判、记次数(本机拦下的不算次数,一直拦就到不了 maxTries / fallback)
        if (dark && !this._darkSeen) { this._darkSeen = true; this.setData({ busy: false, darkNote: true }); return; }
        this.setData({ busy: false });
        this._keepShot(tempFilePath, size);
      });
    },
    _keepShot(tempFilePath, size) {
      // CG-ALL-29:先预览,不上传;玩家点「提交这张」才交出去
      if (!this.data.cameraOnly && this.data.verdictKind === 'no') this._setVerdict('');
      this._pendingSize = size;
      // 拍下那一下:轻震 + 照片闪亮缩回(原型 take:vibrate(12) + .pv.taken img 的 pvSnap .45s)
      motion.haptic({ reducedMotion: this.data.reducedMotion, type: 'light' });
      this.setData({ pendingPath: tempFilePath, sentPath: '', aim: false, skipOffer: false, washed: false, snapSeq: (this.data.snapSeq || 0) + 1 });
    },

    /** 轮廓图自身加载失败:只藏掉那条线，取景与快门照常。 */
    onOutlineError() { this.setData({ outlineFailed: true }); },

    _setVerdict(next) {
      const stage = typeof this.selectComponent === 'function' ? this.selectComponent('#cy-play-stage') : null;
      if (stage && typeof stage.setData === 'function' && (stage.data || {}).verdict !== next) stage.setData({ verdict: next });
    },
    /** 关掉(✕ / 继续 / 台面返回):整屏时先把取景卡滑回去、遮罩淡出(原型 close():.36s,380ms 后拆层),再抛 close;
        内嵌、减少动态效果时当场抛。连点只认第一下。 */
    onClose() {
      if (this.data.leaving) return;
      this._setVerdict('');
      if (this.data.inline || this.data.reducedMotion || !this.data.show) { this.triggerEvent('close'); return; }
      this.setData({ leaving: true });
      this._leaveT = setTimeout(() => {
        this._leaveT = null;
        this.triggerEvent('close');
        // 页面没把这一屏关掉(极少:它另有话说)就别停在收起的样子上
        this._leaveT = setTimeout(() => { this._leaveT = null; if (this.data.show && this.data.leaving) this.setData({ leaving: false }); }, LEAVE_MS);
      }, LEAVE_MS);
    },
  },
});
