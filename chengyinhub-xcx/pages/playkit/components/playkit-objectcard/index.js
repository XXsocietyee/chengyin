// cy-playkit-objectcard · 拍物成卡的当场揭晓(施工文档第四版 §3.1 §3.2,样稿 artifact 9U7HFWDfbinjmt2tppvVGp)
//
// 一张底部面板走完:取景 → 处理中 → 背景碎成点阵散掉、物品留在原位 → 物品上移 + 信息卡。
// 判定与铸卡全在服务端:组件只拍、只报临时路径(bind:shoot),页面上传再提交;
// 结果经 kit 属性回来(tries / passed / card …),下一屏由 utils/object-card-reveal.js 的 outcome 决定。
//
// ⚠️ 不用 Behavior(node 单测环境没有全局 Behavior,会拖垮加载本组件的旧测试);
//    减弱动态效果直接读 motion-preference。不新增 @keyframes:点阵与上移全由 canvas 逐帧画。

const setStageVerdict = require('../../utils/stage-verdict.js');
const motionPreference = require('../../../../utils/motion-preference.js');
const motion = require('../../../../utils/motion.js');
const cyToast = require('../../../../utils/toast.js');
const reveal = require('../../../../utils/object-card-reveal.js');
const liveCam = require('../../utils/live-cam.js');
const mediaDenied = require('../../utils/media-denied.js');
const judgeHaptic = require('../../utils/judge-haptic.js');   // 原型 photoCheck verify → api.ok:✓ 那一行出来时判对触感(轻 + 55ms 后中)
const { photoReason } = require('../../utils/photo-reason.js');

/** 等结果的上限:视觉审核 + 铸卡最坏十来秒,过了这个数还没回来就放玩家回取景,别让他对着转圈干等。 */
const WAIT_MS = 45000;
/** 点阵格子边长(px):样稿 6pt,手机上 7px 点数少一截、看着一样。 */
const CELL = 7;
/** 节奏照样稿:成功字样、点阵散完、停一下、物品上移。 */
const T = { success: 450, dissolve: 1300, hold: 450, move: 650 };
/** 信息态物品框(rpx,面板坐标):中心 427、480×384 —— 与 wxss 的 .oc__obj 同一个框。 */
const OBJ_RPX = { cy: 427, w: 480, h: 384 };
/** 取景框圆角(rpx),与 .oc__vf 的 --oc-vf-r 一致(2026-12-07 原型 .pvpop__card 34px)。 */
const VF_RADIUS_RPX = 65;
/** 取景卡落下的时长(ms),与 wxss .oc__vf.is-in 的过渡同长;落稳才挂相机。 */
const VF_IN_MS = 540;

function loadImage(canvas, src, pending) {
  return new Promise((resolve) => {
    const img = canvas.createImage();
    const finish = (ok) => {
      if (!pending.delete(cancel)) return;
      clearTimeout(timer);
      img.onload = img.onerror = null;
      if (!ok) img.src = '';
      resolve(ok ? img : null);
    };
    const cancel = () => finish(false);
    pending.add(cancel);
    const timer = setTimeout(cancel, 6000);
    img.onload = () => finish(true);
    img.onerror = cancel;
    img.src = src;
  });
}

function roundClip(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
  ctx.clip();
}

const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const clamp01 = (v) => Math.max(0, Math.min(1, v));

const { darkFrame } = require('../../utils/dark-frame.js');   // 本机快检(真机 1219 K1),与拍照审核共用
function buildOutcomeCard(rules) {
  const pass = rules && typeof rules === 'object' && rules.pass && typeof rules.pass === 'object' ? rules.pass : null;
  if (!pass) return null;
  const reply = typeof pass.reply === 'string' ? pass.reply.trim() : '';
  const images = Array.isArray(pass.images) ? pass.images.filter((u) => typeof u === 'string' && u.trim()).slice(0, 3) : [];
  if (!reply && !images.length) return null;
  return { reply, images, hasImages: images.length > 0 };
}

const SPIN_STEPS = 600;  // L02-039
Component({
  properties: {
    show: { type: Boolean, value: false },
    tries: { type: Number, value: 0 },
    maxTries: { type: Number, value: 0 },
    passed: { type: Boolean, value: false },
    flagged: { type: Boolean, value: false },
    degraded: { type: Boolean, value: false },
    fallback: { type: String, value: 'retake' },
    lastReason: { type: String, value: '' },
    // 判过时服务端随回包带回来的那张卡(utils/object-card.js 的 toCard)。null = 没有卡
    card: { type: Object, value: null },
    // 主题名 · 节点名(页面给)
    place: { type: String, value: '' },
    // 页面每失败一次加一(上传没成 / 题目变了):只认比见过的大
    photoFailSeq: { type: Number, value: 0 },
    // 取景卡左上那句题目(原型 .pvpop__ttl = 这一站的题目);没给就用旧句
    title: { type: String, value: '' },
    // 卡下那句要求(原型 d.req || '拍一件东西…'):作者在 photoCheck 里写的拍摄说明
    shotNote: { type: String, value: '' },
    // 编辑页预览:没有会话可提交,按快门只提示,不拍、不上抛
    preview: { type: Boolean, value: false },
    // 真机 1219(K1 / N8):作者开了 allowSkip → 取景栏上给「不拍照，继续」(页面发 SUBMIT_PHOTO_RECORD {textConfirmed})
    allowSkip: { type: Boolean, value: false },
    outcomeRules: { type: Object, value: null },
  },
  data: {
    outcomeCard: null,
    moreShow: false, moreItems: [],   // 整屏取景右下 ⋯ 的底部菜单
    topSafe: 96,
    reducedMotion: false,
    phase: 'cam',        // cam 取景 / taken 已拍下(重拍 · 提交) / proc 处理中 / reveal 点阵与上移 / info 信息 / retry 没过 / note 一句话收尾
    camOn: true,
    camSoft: false,      // 2026-12-09 proto/camera-r7:开发者工具 / 权限早已被拒 → 不挂相机,卡里摆占位图标(不是报错那句)
    vfIn: false,         // 取景卡落下来了(原型 .pvpop.on:卡从 -105% 弹簧落下)
    camGo: false,        // Skyline:按过快门才挂相机(z34 Q73)
    camReady: false,     // 卡落稳才挂原生相机(原生层不跟着 transform 走,落的过程里先是暗底)
    snap: false,         // 拍下那一拍的过曝起点(原型 pvSnap)
    busy: false,
    shot: '',
    shotHidden: false,
    head: '',
    sub: '',
    headOn: true,
    pillReady: false,
    objSrc: '',
    formOn: false,
    // 这一屏自己留一份卡:卡只在判过那一次回包里有,之后的会话视图(回读)都不带,
    // 直接绑 card 的话信息卡会在下一次视图到来时凭空消失
    cardView: null,
    spinStyle: '',
    veiled: false,   // 真机 z39 Q84b:页面问照片单独同意时把这一层藏起来(Skyline 上它总压在弹窗上面)
    darkNote: false,     // 真机 1219 R6:「太暗了，再拍一张」留在卡上直到下一张(以前是 toast,一秒就没,还压在「不拍照，继续」上)
    skipOffer: false,    // 这一张没交上去(拒了照片处理同意 / 上传失败)之后也给「不拍照，继续」,不再只能反复重拍
  },
  lifetimes: {
    attached() {
      const owner = this.selectOwnerComponent && this.selectOwnerComponent();
      const host = owner && owner.data;
      if (host && host.kit && host.kit.type === 'photocheck' && !host.carol && !host.inline) {
        this.setData({ fullPlay: true });
      }
      // 面板顶边避开微信胶囊:与 cy-proto-cam 同一条算式
      let topSafe = 96;
      try {
        const sys = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
        const menu = wx.getMenuButtonBoundingClientRect && wx.getMenuButtonBoundingClientRect();
        if (menu && menu.bottom) topSafe = Math.round(menu.bottom + 8);
        else if (sys && sys.statusBarHeight) topSafe = Math.round(sys.statusBarHeight + 52);
      } catch (e) { /* 拿不到就用默认值 */ }
      this._timers = [];
      this._failSeen = Number(this.data.photoFailSeq) || 0;
      this.setData({ topSafe, reducedMotion: motionPreference.readReducedMotion(), _sky: this.renderer === 'skyline' });
      if (this.data.show) this._enter();
    },
    ready() { this._syncVerdict(); },
    detached() { this._stopAll(); if (this._canvas) this._canvas.width = this._canvas.height = 0; this._canvas = this._ctx = null; },
  },
  observers: {
    // 收起即卸相机(胶囊图标);Skyline 清 camGo(z34 Q73)
    show(v) { if (v) { this._enter(); return; } this._stopAll(); if (this.data._sky) this.setData({ camGo: false }); else if (this.data.camOn && this.data.phase === 'cam') this.setData({ camOn: false }); },
    'show, phase, passed, flagged, degraded': function () { this._syncVerdict(); },
    'tries, passed, flagged, degraded, card': function () { this._maybeResult(); },
    'passed, outcomeRules': function (passed, outcomeRules) {
      const raw = passed ? buildOutcomeCard(outcomeRules) : null;
      const next = raw ? Object.assign({}, raw, { imageRows: (raw.images || []).map((src, i) => ({ i, src })) }) : null;
      if (JSON.stringify(this.data.outcomeCard || null) !== JSON.stringify(next)) this.setData({ outcomeCard: next });
    },
    photoFailSeq(seq) {
      const n = Number(seq) || 0;
      if (n <= (this._failSeen || 0)) return;
      this._failSeen = n;
      if (!this.data.skipOffer) this.setData({ skipOffer: true });
      if (this.data.phase === 'proc') this._openCam();
    },
  },
  methods: {
    veil(on) { this.setData({ veiled: on }); },
    // ---------------- 进出 ----------------
    _enter() {
      if (this._shown) return;
      this._shown = true;
      const d = this.data;
      // 回看:这一段已经判过且有卡 → 直接信息态
      if (d.passed && d.card) { this._showInfo(false); return; }
      // 判过了但手里没卡(回读过 / 铸卡没成):只说过了,不能又打开相机让人重拍一段已经过了的
      if (d.passed) { this._note('这张过了'); return; }
      if (d.flagged) { this._noteFlagged(); return; }
      this._openCam();
      this._dropIn();
      this._probeCam();
    },
    /** 开发者工具里、或相机权限早已被拒:不挂原生相机,卡里回落到占位图标,快门走相册(utils/live-cam.js) */
    _probeCam() {
      const visit = this._visit;
      liveCam.checkLiveCam((ok) => {
        if (ok || visit !== this._visit || !this._shown) return;
        this._camErr = true;
        if (this.data.phase === 'cam') this.setData({ camOn: false, camSoft: true }); else this.setData({ camSoft: true });
      });
    },
    /** 取景卡进场:下一拍挂 is-in(过渡带它落下),落稳后才挂相机。减弱动态直接就位。 */
    _dropIn() {
      if (this.data.reducedMotion) { this.setData({ vfIn: true, camReady: true }); return; }
      this.setData({ vfIn: false, camReady: false });
      this._later(30, () => this.setData({ vfIn: true }));
      this._later(VF_IN_MS, () => this.setData({ camReady: true }));
    },
    _stopAll() {
      this._dropImgs();
      this._visit = null;
      clearTimeout(this._shutter); this._shutter = null;
      if (this._loading) this._loading.forEach(cancel => cancel());
      this._shown = false;
      this._before = null;
      this._pending = null;
      (this._timers || []).forEach(clearTimeout);
      this._timers = [];
      this._stopSpin();
      this._stopLoop();
      this._clearCanvas();
    },
    _later(ms, fn) { this._timers.push(setTimeout(fn, ms)); },

    _openCam() {
      this._visit = {};
      (this._timers || []).forEach(clearTimeout);
      this._timers = [];
      this._stopSpin();
      this._stopLoop();
      this._clearCanvas();
      this._before = null;
      this._pending = null;
      this.setData({
        phase: 'cam', camOn: !this._camErr && !liveCam.isDevtools(), busy: false, shot: '', shotHidden: false, snap: false, vfIn: true, camReady: true,
        head: String(this.data.title || '').trim() || '把物品放进框里', sub: '', headOn: true, pillReady: false, objSrc: '', formOn: false, cardView: null,
      });
    },

    // ---------------- 拍 ----------------
    onShutter() {
      if (this.data.preview) { cyToast('试玩只看样子，不拍照也不判定'); return; }
      if (this.data.busy) return;
      if (this.data.phase === 'retry') { this._openCam(); return; }
      if (this.data.phase !== 'cam') return;
      if (!this.data.camOn) { this.onAlbum(); return; }
      if (this.data._sky && !this.data.camGo) { this.setData({ camGo: true }); return; }   // Skyline:第一下 = 打开相机
      this.setData({ busy: true });
      // 和拍照站一样，原生快门没有回调时也能重试。只接收当次快门的第一个结果。
      const finish = () => {
        if (this._shutter !== timer) return false;
        clearTimeout(timer);
        this._shutter = null;
        return true;
      };
      const fail = () => {
        if (!finish()) return;
        this.setData({ busy: false });
        // 连着两次拍不上:相机被占或机型不兼容,这两种都不触发 binderror —— 改走相册,别把玩家卡在取景器里
        this._shutterFails = (this._shutterFails || 0) + 1;
        if (this._shutterFails >= 2) { this.onCamError(); return; }
        cyToast('这张没拍上，再按一次');
      };
      const timer = this._shutter = setTimeout(fail, 6000);
      wx.createCameraContext(this).takePhoto({
        quality: 'high',
        success: (res) => { if (finish()) this._shoot(res && res.tempImagePath); },
        fail,
      });
    },
    /** 取景卡右下 ⋯:从相册选(系统底部菜单) */
    onMore() {
      const acts = [['从相册选', 'onAlbum']];
      if (this.data.allowSkip || this.data.skipOffer) acts.push(['不拍照，继续', 'onSkip']);
      this._moreActs = acts;
      this.setData({ moreShow: true, moreItems: acts.map((a) => a[0]) });
    },
    /** 「不拍照，继续」:不拍、不上传;页面把 photocheck 的 skip 映射成 SUBMIT_PHOTO_RECORD {textConfirmed:true},服务端照常完成这一站 */
    onSkip() {
      if (this.data.preview) { cyToast('试玩只看样子，不拍照也不判定'); return; }
      if (this.data.busy || this.data.passed || !(this.data.allowSkip || this.data.skipOffer)) return;
      if (this.data.phase !== 'cam' && this.data.phase !== 'taken' && this.data.phase !== 'retry') return;
      this._pending = null;
      if (this.data.fullPlay) {
        const now = Date.now();
        if (now < this._skipUntil) return;
        this._skipUntil = now + 600;
      }
      this.triggerEvent('skip');
    },
    onMoreSelect(e) {
      const a = (this._moreActs || [])[e.detail.index];
      this.setData({ moreShow: false });
      if (a) this[a[1]]();
    },
    onMoreCancel() { this.setData({ moreShow: false }); },
    onAlbum() {
      if (this.data.preview) { cyToast('试玩只看样子，不拍照也不判定'); return; }
      if (this.data.busy || (this.data.phase !== 'cam' && this.data.phase !== 'retry')) return;
      this.setData({ busy: true });
      const visit = this._visit;
      const callbacks = {
        success: (res) => {
          const file = (res && res.tempFiles && res.tempFiles[0]) || {};
          this._shoot(file.tempFilePath, file.size);
        },
        fail: (err) => { this.setData({ busy: false }); mediaDenied.guideIfDenied(err); },   // 相册权限被拒:去设置的引导(同拍照站)
      };
      wx.chooseMedia({
        count: 1, mediaType: ['image'], sourceType: ['album'], sizeType: ['compressed'],
        success: res => { if (visit === this._visit) callbacks.success(res); },
        fail: err => { if (visit === this._visit) callbacks.fail(err); },
      });
    },
    onCamError() {
      this._camErr = true;
      this.setData({ camOn: false });
      cyToast('相机无法打开，可以从相册选一张');
    },
    /** 拍下 / 选好一张:先定格在卡里(原型 .pv.taken:「已拍下」+ 重拍 · 提交),点「提交」才交出去。 */
    _shoot(path, size) {
      if (!path) { this.setData({ busy: false }); cyToast('没拿到照片'); return; }
      this.setData({ busy: true, darkNote: false });
      // 真机 1219(K1):全黑 / 几乎一片纯色的一张先在本机拦下(32×32 取平均亮度与起伏),不上传、不让模型兜底放过
      const visit = this._visit;
      darkFrame(path).then((dark) => {
        if (visit !== this._visit || !this._shown) return;
        // 真机 z37 Q77d(乐队重聚 st4,暗场):本机只拦第一张黑照;再黑也交给服务端 —— 本机拦下的不算次数,
        // 一直拦就永远到不了作者配的 maxTries / fallback(pass),路线卡死。服务端照常判、记次数、用完按 fallback 放行
        if (dark && !this._darkSeen) { this._darkSeen = true; this.setData({ busy: false, darkNote: true }); return; }
        this._keep(path, size);
      });
    },
    _keep(path, size) {
      this._pending = { path, size };
      motion.haptic({ reducedMotion: this.data.reducedMotion, type: 'light' });   // 原型 games.js:220 vibrate(12):拍下那一下,不是提交时
      const snap = !this.data.reducedMotion;
      this.setData({ phase: 'taken', busy: false, camOn: false, shot: path, shotHidden: false, snap });
      if (snap) this._later(40, () => { if (this.data.snap) this.setData({ snap: false }); });
    },
    onRetake() {
      if (this.data.phase !== 'taken') return;
      this._openCam();
    },
    onSubmit() {
      if (this.data.phase !== 'taken' || !this._pending) return;
      const path = this._pending.path;
      const size = this._pending.size;
      this._pending = null;
      this._before = this._snapshot();
      this.setData({
        phase: 'proc', busy: false, camOn: false, shot: path, shotHidden: false,
        head: '处理中…', sub: '背景越干净，效果越好', headOn: true,
      });
      this._startSpin();
      this._later(WAIT_MS, () => {
        if (this.data.phase !== 'proc') return;
        cyToast('这次没等到结果，再拍一次');
        this._openCam();
      });
      this.triggerEvent('shoot', { tempFilePath: path, size: size });
    },
    _snapshot() {
      const d = this.data;
      return { tries: d.tries, passed: d.passed, flagged: d.flagged, degraded: d.degraded, card: d.card };
    },

    // 判完先揭晓，等物品落位再让台面出卡。审核降级没有判定。
    _syncVerdict() {
      const d = this.data;
      let verdict = '';
      if (d.show && !d.degraded) {
        if (d.passed && (d.phase === 'info' || d.phase === 'note')) verdict = 'win';
        else if (!d.passed && (d.phase === 'retry' || (d.phase === 'note' && d.flagged))) verdict = 'fail';
      }
      setStageVerdict(this, verdict);
    },
    // ---------------- 结果 ----------------
    _maybeResult() {
      if (this.data.phase !== 'proc' || !this._before) return;
      const out = reveal.outcome(this._before, this._snapshot());
      if (!out) return;
      this._before = null;
      (this._timers || []).forEach(clearTimeout);
      this._timers = [];
      this._stopSpin();
      if (out === 'dissolve') { this._playDissolve(); return; }
      if (out === 'photo') {
        // 抠图没成:不演粒子,照片直接当卡面(施工文档 §3.2 第 4 条)
        this.setData({ head: '成功！', sub: '' });
        this._later(T.success, () => this._showInfo(true));
        return;
      }
      if (out === 'passedNoCard') { judgeHaptic.ok(this); this._note('这张过了'); return; }
      if (out === 'retry') {
        const why = photoReason(this.data.lastReason);
        // 1.06 安卓走查:位置不对被退回时不是「差一点」—— 标题直说是位置
        const head = /需要打开定位/.test(why) ? '需要打开定位' : /找树区域/.test(why) ? '不在找树区域' : '还差一点，再拍一张';
        const total = Number(this.data.maxTries) || 0;
        const left = total > 0 ? Math.max(0, total - (Number(this.data.tries) || 0)) : 0;
        this.setData({ phase: 'retry', head, sub: [why, left > 0 ? '还能重拍 ' + left + ' 次' : ''].filter(Boolean).join(' · ') });
        return;
      }
      if (out === 'degraded') { this._note('这次没能审，先往下走'); return; }
      this._noteFlagged();
    },
    // 「这张先算过」放到副行:两句挤成两行标题会顶到右上角的「继续」胶囊(实走 A33)
    _noteFlagged() {
      if (this.data.fallback === 'pass') this._note('这张先收下了'); else this._note('机会用完了');
    },
    _note(title, sub) {
      this.setData({ phase: 'note', head: title, sub: sub || '', headOn: true, pillReady: true }, () => this._syncVerdict());
    },
    /** 信息态。fresh = 刚揭晓(保存按钮稍后才亮);回看直接能点「完成」。 */
    _showInfo(fresh) {
      const card = this.data.card || this.data.cardView || {};
      const src = card.cutoutUrl || card.sourceUrl || (card.frames && card.frames[0]) || '';
      this.setData({ phase: 'info', headOn: false, objSrc: src, formOn: true, cardView: card, pillReady: !fresh }, () => this._syncVerdict());
      if (fresh) judgeHaptic.ok(this);   // 回看(fresh=false)不震
      if (fresh) this._later(500, () => this.setData({ pillReady: true }));
    },

    // ---------------- 点阵消散 ----------------
    _playDissolve() {
      if (this.data.reducedMotion) { this._showInfo(true); return; }
      this.setData({ phase: 'reveal', cardView: this.data.card });
      const visit = this._visit;
      const pending = this._loading = new Set();
      this._stage().then((stage) => {
        if (visit !== this._visit) return;
        if (!stage || this.data.phase !== 'reveal') { if (this.data.phase === 'reveal') this._showInfo(true); return; }
        const card = this.data.cardView;
        return Promise.all([
          loadImage(stage.canvas, this.data.shot, pending),
          loadImage(stage.canvas, card.cutoutUrl, pending),
        ]).then(([photo, cut]) => {
          const shut = () => [photo, cut].forEach((im) => { if (im) im.src = ''; });
          if (visit !== this._visit || this.data.phase !== 'reveal') { shut(); return; }
          // 任何一张没加载出来(例如图床域名没进 downloadFile 白名单):不演,直接出结果
          if (!photo || !cut) { shut(); this._showInfo(true); return; }
          this._animate(stage, photo, cut, card.cutoutBox);
        });
      }).catch(() => { if (visit === this._visit && this.data.phase === 'reveal') this._showInfo(true); });
    },
    _stage() {
      const visit = this._visit;
      return new Promise((resolve) => {
        this.createSelectorQuery()
          .select('#ocStage').fields({ node: true, size: true })
          .select('.oc__vf').boundingClientRect()
          .select('.oc__sheet').boundingClientRect()
          .exec((res) => {
            if (visit !== this._visit) { resolve(null); return; }
            const node = res && res[0] && res[0].node;
            const vfRect = res && res[1];
            const sheet = res && res[2];
            if (!node || !vfRect || !sheet) { resolve(null); return; }
            let dpr = 2;
            let winW = 375;
            try { const w = wx.getWindowInfo(); dpr = w.pixelRatio || 2; winW = w.windowWidth || 375; } catch (e) { /* 默认值 */ }
            const W = res[0].width;
            const H = res[0].height;
            node.width = Math.round(W * dpr);
            node.height = Math.round(H * dpr);
            const ctx = node.getContext('2d');
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            this._canvas = node;
            this._ctx = ctx;
            resolve({
              canvas: node, ctx, dpr, W, H, k: winW / 750,
              vf: { x: vfRect.left - sheet.left, y: vfRect.top - sheet.top, w: vfRect.width, h: vfRect.height },
            });
          });
      });
    },
    _animate(stage, photo, cut, box) {
      this._imgs = [photo, cut];   // BUG-17b:整张相机原图 + 抠图,演完 / 收起就放
      const { ctx, canvas, dpr, vf, W, H, k } = stage;
      const radius = VF_RADIUS_RPX * k;
      const drawn = reveal.coverRect(photo.width, photo.height, vf.w, vf.h);
      drawn.x += vf.x;
      drawn.y += vf.y;
      const from = reveal.boxToRect(box, drawn);
      const to = reveal.fitRect(cut.width, cut.height, { cx: W / 2, cy: OBJ_RPX.cy * k, w: OBJ_RPX.w * k, h: OBJ_RPX.h * k });

      // 先取一次颜色与物品遮罩(设备像素坐标),之后逐帧只画不读
      const ix = Math.round(vf.x * dpr);
      const iy = Math.round(vf.y * dpr);
      const iw = Math.round(vf.w * dpr);
      const ih = Math.round(vf.h * dpr);
      let colors;
      let mask;
      try {
        ctx.clearRect(0, 0, W, H);
        ctx.save(); roundClip(ctx, vf.x, vf.y, vf.w, vf.h, radius); ctx.drawImage(photo, drawn.x, drawn.y, drawn.w, drawn.h); ctx.restore();
        colors = ctx.getImageData(ix, iy, iw, ih).data;
        ctx.clearRect(0, 0, W, H);
        ctx.drawImage(cut, from.x, from.y, from.w, from.h);
        mask = ctx.getImageData(ix, iy, iw, ih).data;
        ctx.clearRect(0, 0, W, H);
      } catch (e) { this._showInfo(true); return; }

      const cols = Math.ceil(vf.w / CELL);
      const rows = Math.ceil(vf.h / CELL);
      const cells = [];
      for (let j = 0; j < rows; j++) {
        for (let i = 0; i < cols; i++) {
          const px = Math.min(iw - 1, Math.round((i * CELL + CELL / 2) * dpr));
          const py = Math.min(ih - 1, Math.round((j * CELL + CELL / 2) * dpr));
          const o = (py * iw + px) * 4;
          if (mask[o + 3] > 110) continue;   // 物品本身的格子不碎
          const u = i / cols;
          cells.push({
            x: vf.x + i * CELL, y: vf.y + j * CELL,
            c: 'rgb(' + colors[o] + ',' + colors[o + 1] + ',' + colors[o + 2] + ')',
            pix: u * 380 + Math.random() * 60,              // 先变成点(从左往右扫)
            go: u * 620 + 260 + Math.random() * 260,        // 再飘走
            vx: 0.6 + Math.random() * 2.2, vy: (Math.random() - 0.6) * 1.3,
          });
        }
      }
      const tMove = T.dissolve + T.hold;
      const tEnd = tMove + T.move;
      this._later(T.success, () => this.setData({ head: '成功！', sub: '' }));
      this._later(tMove, () => this.setData({ headOn: false }));
      this._later(tMove + 120, () => this.setData({ formOn: true }));
      this._later(tMove + 620, () => this.setData({ pillReady: true }));

      const t0 = Date.now();
      let first = true;
      const frame = () => {
        const t = Date.now() - t0;
        ctx.clearRect(0, 0, W, H);
        if (t < 520) { // 照片还没全变成点:画照片,抠掉已经变点的格子
          ctx.save(); roundClip(ctx, vf.x, vf.y, vf.w, vf.h, radius);
          ctx.drawImage(photo, drawn.x, drawn.y, drawn.w, drawn.h);
          for (let n = 0; n < cells.length; n++) if (t > cells[n].pix) ctx.clearRect(cells[n].x, cells[n].y, CELL, CELL);
          ctx.restore();
        }
        for (let n = 0; n < cells.length; n++) {
          const c = cells[n];
          if (t <= c.pix) continue;
          const g = t - c.go;
          let s = CELL - clamp01((t - c.pix) / 220) * 3.7;
          let x = c.x + (CELL - s) / 2;
          let y = c.y + (CELL - s) / 2;
          let a = 1;
          if (g > 0) {
            const q = g / 16.7;
            x += c.vx * q + q * q * 0.02;
            y += c.vy * q;
            a = clamp01(1 - g / 700);
            s *= 1 - Math.min(0.6, g / 900);
          }
          if (a <= 0) continue;
          ctx.globalAlpha = a;
          ctx.fillStyle = c.c;
          ctx.fillRect(x, y, s, s);
        }
        ctx.globalAlpha = 1;
        const m = ease(clamp01((t - tMove) / T.move));
        ctx.drawImage(cut, from.x + (to.x - from.x) * m, from.y + (to.y - from.y) * m,
          from.w + (to.w - from.w) * m, from.h + (to.h - from.h) * m);
        if (first) { first = false; this.setData({ shotHidden: true }); }
        if (t >= tEnd) {
          this._loop = null;
          this._dropImgs();
          // 定格:canvas 停在终点,信息态的 <image> 盖在同一个框上,交接不跳
          this.setData({ phase: 'info', objSrc: this.data.cardView.cutoutUrl });
          return;
        }
        this._loop = canvas.requestAnimationFrame(frame);
      };
      this._loop = canvas.requestAnimationFrame(frame);
    },
    _dropImgs() { (this._imgs || []).forEach((im) => { try { if (im) im.src = ''; } catch (e) { /* 已释放 */ } }); this._imgs = null; },
    _stopLoop() {
      if (this._loop && this._canvas) this._canvas.cancelAnimationFrame(this._loop);
      this._loop = null;
    },
    _clearCanvas() {
      if (this._ctx && this._canvas) {
        try { this._ctx.clearRect(0, 0, this._canvas.width, this._canvas.height); } catch (e) { /* 画布已销毁 */ }
      }
    },

    // ---------------- 转圈 ----------------
    _startSpin() {
      this._stopSpin();
      if (this.data.reducedMotion) return;   // 减弱动态效果:辐条静止,只靠「处理中…」三个字
      // L02-039
      this.setData({ spinStyle: 'transform:rotate(0deg);transition:none' });
      this._spinTimer = setTimeout(() => {
        this._spinTimer = null;
        this.setData({ spinStyle: 'transform:rotate(' + SPIN_STEPS * 45 + 'deg);transition:transform ' + SPIN_STEPS / 10 + 's linear' });   // 原型 gspin .8s linear 一圈:600×45° / 60s 同速,匀速不跳格
      }, 30);
    },
    _stopSpin() {
      if (this._spinTimer) clearTimeout(this._spinTimer);
      this._spinTimer = null;
      if (this.data.spinStyle) this.setData({ spinStyle: '' });
    },

    // ---------------- 收尾 ----------------
    onPill() {
      if (!this.data.pillReady) return;
      this.triggerEvent('close');
    },
    onClose() { this.triggerEvent('close'); },
  },
});
