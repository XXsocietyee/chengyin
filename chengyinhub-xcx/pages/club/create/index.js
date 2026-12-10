const app = getApp();
const toast = require('../../../utils/toast.js');
const modal = require('../../../utils/modal.js');
const { releaseNativeBackGuards } = require('../../../utils/native-back-guard.js');
const roleGuard = require('../../../utils/roleGuard.js');
const tagLibrary = require('../../../utils/tag-library.js'); // G-8:活动倾向选项与图标只从标签库取
const DIR_OPTIONS = tagLibrary.tagLabels('club', '活动倾向');
const { readReducedMotion } = require('../../../utils/motion-preference.js');
const wizardMorph = require('../shared/utils/wizard-morph.js');
const { bizFailureMessage } = require('../../../utils/response-shape.js');
const { memberId, retryLogin } = require('../../../utils/session/login-reload.js');
const i18n = require('../../../utils/i18n');
require('../i18n/clubCreate');
const tt = (k, p) => i18n.t('clubCreate', k, p);
// 类型的中文值原样提交给后端,只给显示加译名
const TYPE_KEYS = { 校园社团: 'typeCampus', 旅行组织: 'typeTravel', 兴趣社群: 'typeInterest', 商业活动组织方: 'typeBusiness', 内容创作团队: 'typeCreator', 其他: 'typeOther' };

// ⚠️ chip 选中判定必须由 JS 预算好。WXML 表达式**不支持方法调用**,
// 原来的 activityPrefs.indexOf(item) >= 0 恒为假 —— 2026-09-02 截图对稿实测:
// 选满 3 个后底色仍是未选态,稿要求的白底黑字加粗从来没渲染过。
function buildDirList(options, prefs) {
  const icons = tagLibrary.decorateTags(options || [], 'club', tagLibrary.CLUB_ICON_DIR);
  return (options || []).map(function (val, index) {
    return { val: val, icon: (icons[index] || {}).iconSrc || '', on: (prefs || []).indexOf(val) >= 0 ? 1 : 0 };
  });
}

// 创建俱乐部(D18 表单B,轻量·填完即有)。参考 Strava 创建俱乐部向导:类型→方向→资料→城市。
// C-14:后端「俱乐部名称已被使用」类拒绝(409 语义)。
function isNameTaken(msg) {
  return /名称/.test(String(msg || '')) && /已被使用|已存在|重复/.test(String(msg || ''));
}

Page({
  data: {
    statusBarHeight: app.globalData.statusBarHeight,
    navBarHeight: app.globalData.navBarHeight,
    // intro = 四步之前的开场屏(Figma G0);ready 后先落这里,按下 CTA 才进第一步
    introMode: true,
    step: 1,
    dots: [0, 1, 2, 3],
    reducedMotion: false,
    morphing: false,
    morph: null,
    morphRun: false,
    // 单选大类(既是分类,也是自动标签来源)
    typeOptions: [{ val: '校园社团' }, { val: '旅行组织' }, { val: '兴趣社群' }, { val: '商业活动组织方' }, { val: '内容创作团队' }, { val: '其他' }],
    dirOptions: DIR_OPTIONS,
    dirList: buildDirList(DIR_OPTIONS, []),
    // 表单字段
    clubType: '',
    activityPrefs: [],
    name: '',
    // C-14:离开名称框或点「下一步」时查名的结果;非空时名称下方显示红 * 与原因
    nameError: '',
    typeError: '',
    cityError: '',
    logo: '',
    cover: '',
    description: '',
    city: '',
    keywords: '',
    style: '',
    canNext: false,
    bootstrapState: 'checking', // checking | ready | error | redirecting | no-permission | limit
    bootstrapErrorKind: 'data',
    bootstrapError: '',
    submitState: 'idle', // idle | success
    submitting: false,
    submitErrorKind: 'data',
    submitError: '',
    submitNameTaken: false,
    submissionReceipt: null,
    submissionPending: false,
    createdClubId: ''
  },

  onLoad() {
    i18n.attach(this, 'clubCreate');
    this.setData({ typeOptions: this.data.typeOptions.map((o) => ({ val: o.val, label: TYPE_KEYS[o.val] ? tt(TYPE_KEYS[o.val]) : o.val })) });
    this.startBootstrap();
  },

  // 减动效开关在设置页可随时改,每次回到本页重读(与 club/enroll 同写法)
  onShow() {
    const reducedMotion = readReducedMotion();
    if (this.data.reducedMotion !== reducedMotion) this.setData({ reducedMotion });
  },

  onUnload() {
    wizardMorph.cancelIntroMorph(this);
    this._bootstrapEpoch = (this._bootstrapEpoch || 0) + 1;
    this._submitEpoch = (this._submitEpoch || 0) + 1;
    this._redirectEpoch = (this._redirectEpoch || 0) + 1;
    this._bootstrapChecking = false;
    this._submitting = false;
  },

  startBootstrap() {
    if (this._bootstrapChecking) return;
    this._bootstrapChecking = true;
    const epoch = (this._bootstrapEpoch || 0) + 1;
    this._bootstrapEpoch = epoch;
    const gate = { role: false, quota: false };
    this._bootstrapGate = gate;
    this.setData({
      bootstrapState: 'checking',
      bootstrapErrorKind: 'data',
      bootstrapError: '',
    });

    // 进入前预检①:不是主理人就别让他填完四步再被后端拒。
    // 2026-08-08 用户提:原来这条闸只在 /api/club/create 里,四步填完提交才弹
    // 「创建失败 · 请先成为俱乐部主理人」—— 表白填。
    // 闸放这一页而不是各入口:全站有 4 个入口进来(club/workbench、shezhi、profile 两处),
    // 只有 profile.goBecomeTalent 一个做了判断,逐个补必漏,而这里是它们的汇合处。
    // 判据沿用 roleGuard(仓库指定的权限单一事实源),与 goBecomeTalent 同源,不新造标准。
    // 拿不到快照时 fail-closed 并原位重试；资格未知时露出表单会让用户填完才被后端拒绝。
    roleGuard.load((snapshot) => {
      if (epoch !== this._bootstrapEpoch) return;
      if (!snapshot || !roleGuard.hasSnapshot()) {
        this.failBootstrap(epoch, 'data', tt('eligibilityRetry'));
        return;
      }
      if (!roleGuard.isClubLeader()) {
        this._bootstrapChecking = false;
        this._bootstrapEpoch = epoch + 1;
        this.goApply();
        return;
      }
      gate.role = true;
      this.finishBootstrapWhenReady(epoch, gate);
    });

    // 进入前预检②:已达 2 个俱乐部上限则不再让其填表(后端也会拦)
    app.sendRequest({
      url: '/api/club/my', method: 'POST', hideLoading: true, autoErrorToast: false,
      success: (res) => {
        if (epoch !== this._bootstrapEpoch) return;
        if (!isOwnedQuotaPayload(res)) {
          const hasObjectEnvelope = Boolean(res && res.code == '200' && res.data && typeof res.data === 'object');
          this.failBootstrap(
            epoch,
            'data',
            hasObjectEnvelope
              ? tt('quotaRetry')
              : bizFailureMessage(res, tt('quotaFail')),
          );
          return;
        }
        const owned = res.data.owned;
        // 被驳回的俱乐部不占名额(后端同口径),重新提交会改回原来那一条
        const counted = owned.filter((club) => !(club && Number(club.status) === 2));
        if (counted.length >= 2) {
          this._bootstrapChecking = false;
          this._bootstrapEpoch = epoch + 1;
          this.setData({ bootstrapState: 'limit', bootstrapError: '' });
          return;
        }
        gate.quota = true;
        this.finishBootstrapWhenReady(epoch, gate);
      },
      fail: (error) => {
        const network = isTransportFailure(error);
        this.failBootstrap(
          epoch,
          network ? 'network' : 'data',
          network
            ? tt('netRetry')
            : ((error && (error.msg || error.message)) || tt('quotaFail')),
        );
      },
    });
  },

  finishBootstrapWhenReady(epoch, gate) {
    if (epoch !== this._bootstrapEpoch || gate !== this._bootstrapGate) return;
    if (!gate.role || !gate.quota) return;
    this._bootstrapChecking = false;
    // 两条并行预检一旦共同落定，立即作废同一轮里可能迟到的重复回调。
    this._bootstrapEpoch = epoch + 1;
    this.setData({ bootstrapState: 'ready', bootstrapError: '' });
  },

  failBootstrap(epoch, kind, message) {
    if (epoch !== this._bootstrapEpoch) return;
    this._bootstrapChecking = false;
    // 任一预检失败即结束本轮，避免另一条迟到回调把错误态覆盖成 ready。
    this._bootstrapEpoch = epoch + 1;
    // p3 F2:游客没有会话,「重新检查」永远不会成功;与 club/apply 一致给登录,登录后续上。
    if (!memberId(app)) { this.setData({ bootstrapState: 'guest', bootstrapError: '' }); return; }
    this.setData({
      bootstrapState: 'error',
      bootstrapErrorKind: kind,
      bootstrapError: message,
    });
  },

  retryBootstrap() { this.startBootstrap(); },

  loginBootstrap() { retryLogin(this, app, function () { roleGuard.clear(); this.startBootstrap(); }); },

  goApply() {
    const redirectEpoch = (this._redirectEpoch || 0) + 1;
    this._redirectEpoch = redirectEpoch;
    this.setData({ bootstrapState: 'redirecting' });
    wx.redirectTo({
      url: '/pages/club/apply/index',
      fail: () => {
        if (redirectEpoch !== this._redirectEpoch) return;
        this.setData({ bootstrapState: 'no-permission' });
      },
    });
  },

  goManageClub() { wx.redirectTo({ url: '/pages/club/detail/index?owner=1&tab=manage' }); },

  // ===== 步骤导航 =====
  refreshStep(step) {
    // stepIn 先落再抬:问题标题不随 wx:if 重挂,只能靠去掉/加回 .cy-rise-in 重播。
    // 步骤体(.cc-body)本身随 wx:if 重挂自动重播,不需要这里管。
    this.setData({ step: step, stepIn: false }, this.validate);
    var that = this;
    wx.nextTick(function () { that.setData({ stepIn: true }); });
  },

  // 开场屏 → 第一步。那颗 CTA 会飞上去变成进度条,见 utils/wizard-morph.js。
  startForm() {
    if (this.data.bootstrapState !== 'ready') return;
    if (this.data.reducedMotion) {
      this.setData({ introMode: false });
      this.refreshStep(1);
      return;
    }
    var that = this;
    wizardMorph.runIntroMorph(this, {
      segSel: '.cc-seg',
      enterData: { introMode: false },
      afterEnter: function () { that.refreshStep(1); },
    });
  },

  endMorph() { wizardMorph.endIntroMorph(this); },

  onBack() {
    if (this._submitting) return;
    if (this.data.submitState === 'success') { this.exitPage(); return; }
    // 第一步往回退到开场屏,不是直接摔出页面 —— 开场屏才是这条流程的起点
    if (!this.data.introMode && this.data.step === 1) { this.setData({ introMode: true }); return; }
    if (this.data.step === 1) {
      const d = this.data;
      // 已填内容(含已上传的封面、logo)离开前先确认,与系统返回手势同口径
      if (d.clubType || d.name || d.logo || d.cover || d.description || d.city || d.keywords || d.style
        || (d.activityPrefs && d.activityPrefs.length)) this.onBackGesture();
      else this.exitPage();
      return;
    }
    this.refreshStep(this.data.step - 1);
  },

  // F4 P0-2:系统返回手势(安卓返回键 / iOS 侧滑)落在这里。已填内容(含已上传的封面、logo)先确认再离开
  onBackGesture() {
    if (this._submitting) return;
    modal.show({
      title: tt('discardTitle'),
      content: tt('discardBody'),
      confirmText: tt('discard'),
      cancelText: tt('keepFilling'),
      success: (res) => { if (res.confirm) releaseNativeBackGuards(() => this.exitPage()); }
    });
  },

  exitPage() {
    if (getCurrentPages().length > 1) wx.navigateBack();
    else wx.switchTab({ url: '/pages/talent/list/index' });
  },

  onClose() { if (!this._submitting) this.exitPage(); },

  onNext() {
    if (this._submitting || this.data.bootstrapState !== 'ready' || !this.data.canNext) return;
    if (this.data.step === 3) {
      // C-14:进下一步前先查名;被占就停在这一步并显示原因。创建时服务端仍会再查一次。
      var that = this;
      this.checkName(function (free) { if (free && that.data.step === 3) that.refreshStep(4); });
      return;
    }
    if (this.data.step < 4) { this.refreshStep(this.data.step + 1); }
    else { this.submit(); }
  },

  onNameBlur() { this.checkName(); },

  // C-14:只读查名(/api/club/name-check,与创建同一口径)。查不到结果(网络等)不拦人,交给创建时的终检。
  checkName(done) {
    var name = String(this.data.name || '').trim();
    var finish = typeof done === 'function' ? done : function () {};
    if (!name) { finish(false); return; }
    // L08-098:同名已有结论就沿用,改名即作废
    var known = this._nameChecked;
    if (known && known.name === name) { finish(known.free); return; }
    // p3 F1:输入框失焦先发起查名,紧接着的「下一步」不能被吞,挂到同一次查名上等结果。
    if (this._nameCheckPending === name) { this._nameCheckWaiters = (this._nameCheckWaiters || []).concat(finish); return; }
    this._nameCheckPending = name;
    this._nameCheckWaiters = [finish];
    var epoch = (this._nameCheckEpoch || 0) + 1;
    this._nameCheckEpoch = epoch;
    var that = this;
    function settle(reason, definite) {
      if (epoch !== that._nameCheckEpoch) return;
      that._nameCheckPending = '';
      if (String(that.data.name || '').trim() !== name) return;
      that._nameChecked = definite ? { name: name, free: !reason } : null;
      that.setData({ nameError: reason || '' }, that.validate);
      var waiters = that._nameCheckWaiters || [];
      that._nameCheckWaiters = [];
      waiters.forEach(function (fn) { fn(!reason); });
    }
    app.sendRequest({
      url: '/api/club/name-check',
      method: 'POST',
      data: JSON.stringify({ name: name }),
      header: { 'Content-Type': 'application/json' },
      success: function (res) {
        var data = res && res.code == '200' ? res.data : null;
        settle(data && data.available === false ? String(data.reason || tt('nameTaken')) : '', !!(data && typeof data.available === 'boolean'));
      },
      fail: function () { settle(''); },
    });
  },

  // 置灰的「下一步」被点:缺的必填写成栏下红字,不让按钮静默不动
  onNextDisabledTap() {
    var d = this.data;
    if (d.step === 1 && !d.clubType) this.setData({ typeError: tt('typeRequired') });
    else if (d.step === 3 && !d.name) this.setData({ nameError: tt('nameRequired') });
    else if (d.step === 4 && !d.city) this.setData({ cityError: tt('cityRequired') });
  },

  validate() {
    var d = this.data, ok = false;
    if (d.step === 1) ok = !!d.clubType;
    else if (d.step === 2) ok = true;          // 路线方向选填
    else if (d.step === 3) ok = !!d.name && !d.nameError;      // 名称必填,且未被占用(C-14)
    else ok = !!d.city;                        // 城市必填(地理强相关)
    this.setData({ canNext: ok });
  },

  // ===== 输入 =====
  onInput(e) {
    if (this._submitting) return;
    var f = e.currentTarget.dataset.field;
    var value = e.detail.value;
    if (f === 'name') {
      // 改了名就作废上一次查名结果,离开输入框时再查
      this._nameCheckEpoch = (this._nameCheckEpoch || 0) + 1;
      this._nameCheckPending = '';
      this._nameChecked = null;
      // l6:提交时撞名的那条错误,改名即清
      if (this.data.submitNameTaken) this.setData({ name: value, nameError: '', submitError: '', submitNameTaken: false }, this.validate);
      else this.setData({ name: value, nameError: '' }, this.validate);
    }
    else if (f === 'description') this.setData({ description: value }, this.validate);
    else if (f === 'city') this.setData({ city: value, cityError: '' }, this.validate);
    else if (f === 'keywords') this.setData({ keywords: value }, this.validate);
    else if (f === 'style') this.setData({ style: value }, this.validate);
  },

  pickType(e) {
    var val = e.currentTarget.dataset.val;
    this.setData({ clubType: this.data.clubType === val ? '' : val, typeError: '' }, this.validate);
  },

  toggleDir(e) {
    var val = e.currentTarget.dataset.val;
    var arr = this.data.activityPrefs.slice();
    var i = arr.indexOf(val);
    if (i >= 0) arr.splice(i, 1);
    else {
      if (arr.length >= 3) { toast(tt('max3')); return; }
      arr.push(val);
    }
    this.setData({ activityPrefs: arr, dirList: buildDirList(this.data.dirOptions, arr) });
  },

  // ===== 图片 =====
  chooseLogo() {
    var that = this;
    app.chooseImage(function (urls) { if (urls && urls.length) that.setData({ logo: urls[0] }); }, 1, { crop: true, cropScale: '1:1' });
  },
  chooseCover() {
    var that = this;
    app.chooseImage(function (urls) { if (urls && urls.length) that.setData({ cover: urls[0] }); }, 1, { crop: true, cropScale: '16:9' });
  },

  // ===== 提交(填完即有 → /api/club/create) =====
  submit() {
    if (this._submitting || this.data.bootstrapState !== 'ready') return;
    var d = this.data, that = this;
    var missingStep = !String(d.clubType || '').trim() ? 1
      : (!String(d.name || '').trim() ? 3 : (!String(d.city || '').trim() ? 4 : 0));
    if (missingStep) {
      var missingLabel = missingStep === 1 ? tt('missType')
        : (missingStep === 3 ? tt('missName') : tt('missCity'));
      this.setData({
        step: missingStep,
        canNext: false,
        submitErrorKind: 'error',
        submitError: tt('pleaseFirst', { what: missingLabel }),
      });
      this.validate();
      return;
    }
    this._submitting = true;
    var submitEpoch = (this._submitEpoch || 0) + 1;
    this._submitEpoch = submitEpoch;
    this.setData({ submitting: true, submitError: '', submitErrorKind: 'data', submitNameTaken: false });
    var payload = {
      name: d.name,
      logo: d.logo,
      cover: d.cover,
      description: d.description,
      clubType: d.clubType,
      activityPrefs: d.activityPrefs.join(','),
      city: d.city,
      keywords: d.keywords,
      style: d.style
    };
    app.sendRequest({
      url: '/api/club/create',
      method: 'POST',
      data: JSON.stringify(payload),
      header: { 'Content-Type': 'application/json' },
      success: function (res) {
        if (submitEpoch !== that._submitEpoch) return;
        that._submitting = false;
        if (res.code == '200') {
          const clubId = res.data && (res.data.clubId || res.data.id);
          that.data.createdClubId = clubId == null ? '' : String(clubId);
          that.setData({
            submitting: false,
            submitState: 'success',
            submitError: '',
            submissionReceipt: { name: payload.name, city: payload.city },
            submissionPending: Number(res.data && res.data.status) === 0,
          });
        } else {
          var msg = (res && res.msg) || tt('createRetry');
          // L08-098:撞名作废缓存
          if (isNameTaken(msg)) that._nameChecked = null;
          that.setData({
            submitting: false,
            submitErrorKind: 'data',
            submitError: msg,
            // C-14:名称已被占用时重发同一名称没有意义,入口改为回到名称那一步。
            submitNameTaken: isNameTaken(msg),
          });
        }
      },
      fail: function (error) {
        if (submitEpoch !== that._submitEpoch) return;
        var network = isTransportFailure(error);
        // L08-097:create 无幂等号;超时先回读名下俱乐部,已建好就按成功
        if (network) { that.confirmCreatedAfterTimeout(submitEpoch, payload); return; }
        that._submitting = false;
        that.setData({
          submitting: false,
          submitErrorKind: network ? 'network' : 'data',
          submitError: network
            ? tt('netRetry')
            : ((error && (error.msg || error.message)) || tt('createRetry')),
        });
      }
    });
  },

  confirmCreatedAfterTimeout(submitEpoch, payload) {
    var that = this;
    var name = String(payload.name || '').trim();
    function showNetwork() {
      if (submitEpoch !== that._submitEpoch) return;
      that._submitting = false;
      that.setData({ submitting: false, submitErrorKind: 'network', submitError: tt('netRetry') });
    }
    app.sendRequest({
      url: '/api/club/my', method: 'POST', hideLoading: true, autoErrorToast: false,
      success: function (res) {
        if (submitEpoch !== that._submitEpoch) return;
        var owned = isOwnedQuotaPayload(res) ? res.data.owned : [];
        // 只认待审(0)/在营(1):已驳回(2)的同名旧行不是这次建出来的(与服务端重放口径一致)
        var made = owned.filter(function (c) {
          var s = c && Number(c.status);
          return c && (s === 0 || s === 1) && String(c.name || '').trim() === name;
        })[0];
        if (!made) { showNetwork(); return; }
        that._submitting = false;
        that.data.createdClubId = made.id == null ? '' : String(made.id);
        that.setData({
          submitting: false,
          submitState: 'success',
          submitError: '',
          submissionReceipt: { name: payload.name, city: payload.city },
          submissionPending: Number(made.status) === 0,
        });
      },
      fail: function () { showNetwork(); },
      successStatusAbnormal: function () { showNetwork(); },
    });
  },

  retrySubmit() {
    if (this.data.submitNameTaken) { this.refreshStep(3); return; }
    this.submit();
  },

  goCreatedClub() {
    wx.redirectTo({
      url: this.data.createdClubId
        ? '/pages/club/detail/index?id=' + this.data.createdClubId + '&tab=manage'
        : '/pages/club/detail/index?owner=1&tab=manage',
    });
  },
});

function isOwnedQuotaPayload(response) {
  return Boolean(response
    && response.code == '200'
    && response.data
    && typeof response.data === 'object'
    && Object.prototype.hasOwnProperty.call(response.data, 'owned')
    && Array.isArray(response.data.owned));
}

function isTransportFailure(error) {
  return /request:fail|timeout/i.test(String(error && error.errMsg || ''));
}
