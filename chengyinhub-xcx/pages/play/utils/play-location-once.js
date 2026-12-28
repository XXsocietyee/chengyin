// a1-v3-21(2026-11-10 业主「开启定位最好进入游戏就提示 后面就不需要提示了 而且最好有提示怎么打开」):
//   · 定位说明一局只弹一次。N3(2026-11-21)起不在进页 / 开场时弹,只在点「我已到达」或首站开局闸(_locateThen)时弹;
//     之后任何入口再调都不再弹,拒绝后只走扫码，点「开启定位」后才可恢复读取。
//   · 系统拒绝(微信不会再弹授权框)时给一张「怎么打开」:去设置 → 位置信息;打开后回来静默开始定位。
//   · 问过且没开定位时,站点卡的主按钮是「扫码到达」(直接绑原有 onScanArrive);别的入口点到达只给一句轻提示,不再回到定位说明。
// index.js 的 UI 门禁基线按行号登记,这里放方法,index.js 只在原行上挂钩(不增删行)。
const cyModal = require('../../../utils/modal.js');
const cyToast = require('../../../utils/toast.js');
const cyLoading = require('../../../utils/loading.js');
const arrivalReading = require('./arrival-reading.js');
const storyResume = require('./story-resume.js');
const locStart = require('../../../utils/location/play-start.js');
const playAccuracy = require('./play-accuracy.js');
const motion = require('../../../utils/motion.js');
const { ARRIVAL_RADIUS_METERS } = require('./arrival-radius.js');
const { stripNo } = require('./flow-walk.js');

/** 开局定位读数超过这个年纪就先重取一次再判 300 米(站着不动的玩家,最近一次定位事件可能是几分钟前) */
const STALE_FIX_MS = 45000;
const NEED_FIX_CODES = ['ARRIVE_LOCATION_MISSING', 'ARRIVE_ACCURACY_MISSING', 'ARRIVE_LOCATION_INVALID', 'ARRIVE_LOCATION_STALE'];
const START_REFUSAL_CODES = ['ARRIVE_TOO_FAR', 'ARRIVE_LOCATION_STALE'];

function codesOf(r) {
  return r ? [r.reasonCode, r.reason, r.errorCode].filter((c) => typeof c === 'string') : [];
}
/** 服务端因为「没带定位 / 定位过期 / 定位无效」拒绝:重新定位后原样重试即可 */
function needsFreshFix(r) { return codesOf(r).some((c) => NEED_FIX_CODES.includes(c)); }
/** 开局拒绝(太远 / 定位过期):同一个「重新定位」弹窗 */
function isStartRefusal(r) { return codesOf(r).some((c) => START_REFUSAL_CODES.includes(c)); }
/** 读数是否过期;重取失败后给 failedAt,短时间内不再重复重取 */
function isStaleFix(loc, now, failedAt) {
  if (!loc) return false;
  const at = Number(loc.capturedAt);
  if (!Number.isFinite(at) || at <= 0) return false;
  const t = now == null ? Date.now() : now;
  if (failedAt && t - failedAt < STALE_FIX_MS) return false;
  return t - at > STALE_FIX_MS;
}

/** 微信里拒绝授权的 errMsg(手机定位关 / 隐私指引另算,见 utils/location/play-start.js) */
function deniedBySystem(err) { return locStart.failKind(err) === 'denied'; }

function methods() {
  const api = {
    /** requestPlayLocation 的前置:返回 true = 这一局已经问过,不再弹说明 */
    _locationAskedOnce() {
      if (this._locSilent) return false;
      const scope = this._runSessionScope && this._runSessionScope();
      const key = scope && scope.routeSessionId ? JSON.stringify(scope) : '';
      if (key && this._locationPromptScope !== key) {
        this._locationPromptScope = key;
        this._locAsked = false; this._locConsent = false;
        this._playLocationDeclined = storyResume.read(scope).locationDeclined === true;
      }
      if (this._playLocationDeclined) {
        this._locAsked = true;
        this.setData({ locAsked: !this._freeStart() && this._hasStationCodes(), gpsOk: false, gpsHint: this._hasStationCodes() ? '定位未开启 · 可扫码完成到达' : '定位未开启' });
        if (this._pendingStart) { this._pendingStart = null; this._locationDeclinedToast(); }   // 有被拦下的动作在等:第一次点按就给反馈
        return true;
      }
      if (!this._locAsked) { this._locAsked = true; this.setData({ locAsked: !this._freeStart() && this._hasStationCodes() }); return false; }   // locAsked 只管站点卡的「扫码到达」兜底,圣诞颂歌不给
      this._recheckLocationSetting();
      return true;
    },
    /** z54 Q111d:重进这一局、本页还没问过 → 先把上次存下的「暂不开启」读出来再分路,否则第一次点按只在 requestPlayLocation 里读到就返回,什么都不出现 */
    _savedDecline() {
      if (!this._locAsked && this._runSessionScope && storyResume.read(this._runSessionScope()).locationDeclined === true) this._locationAskedOnce();
    },
    /** 系统里已经授权(例如玩家从「···→设置」回来)而本页还没定位:静默取一次;没授权就放掉等着的开局动作 */
    _recheckLocationSetting(toastIfOff) {
      if (this._playLocationDeclined) { this._pendingStart = null; if (toastIfOff) this._locationDeclinedToast(); return; }
      if (this._locationRequesting) return;
      const next = (this.data.dice || {}).on ? this._pendingStart : null;   // 开了掷骰的:换个方式开局以后接着做被拦下的那一步
      if (!this._locConsent) { this._locWait = -Math.abs(this._locWait); if (toastIfOff) { this._locAsked = false; this.requestPlayLocation(); } return; }   // z53:问过没回答,微信授权过也不静默读;负号 = 切过后台又回来了
      if (typeof wx.getSetting !== 'function') { if (toastIfOff) this._locationDeclinedToast(); return; }
      wx.getSetting({
        success: (r) => {
          const granted = !!(r && r.authSetting && r.authSetting['scope.userLocation'] === true);
          if (granted && !this.data.gpsOk) this._relocateSilently();
          else if (!granted) { this._pendingStart = null; if (toastIfOff) this._locationDeclinedToast(next); }
        },
        fail() { if (toastIfOff) this._locationDeclinedToast(); },
      });
    },
    /** z53:说明开着时切过后台,回前台后的回答照样算 */
    _lateLocAnswer(r, epoch, key) {
      if (this._locWait === -epoch && key === this._sessionKey() && !this.data.gpsOk) this._answerLoc(r);
    },
    /** requestPlayLocation 同步调 cyModal.show:只顶替这一次,直接按给定的回答往下走;后面再弹的照常弹 */
    _answerLoc(r) {
      const show = cyModal.show, restore = () => { cyModal.show = show; this._locSilent = false; };
      this._locSilent = true;
      cyModal.show = (o) => { restore(); o.success(r); };
      try { this.requestPlayLocation(); } finally { restore(); }
    },
    /** 开局动作(开游戏 / 到达 / 提交)缺定位时先挂起,定位拿到后自动接着做;换局就作废 */
    _setPendingStart(resume) {
      const key = this._sessionKey(); this._switchAsk = ''; this._fromSwitch = false;   // r17g:这一次是开局动作在问,不是抽屉开关
      this._pendingStart = () => { if (key === this._sessionKey()) resume(); };
    },
    _runPendingStart() {
      const run = this._pendingStart;
      this._pendingStart = null;
      if (typeof run === 'function') run();
    },
    /** 站点卡「开启定位」:系统已拒绝 → 去设置;从没问过系统 → 重新给一次用途说明 */
    onEnableLocation() {
      if (this._isPlayAccountCurrent && !this._isPlayAccountCurrent()) return;
      this._playLocationDeclined = false; this._locConsent = true; this._switchAsk = ''; this._fromSwitch = false;
      if (this._runSessionScope) storyResume.patch(this._runSessionScope(), { locationDeclined: false });
      if (typeof wx.getSetting !== 'function') return;
      wx.getSetting({
        success: (r) => {
          const auth = (r && r.authSetting) || {};
          if (auth['scope.userLocation'] === true) { this._relocateSilently(); return; }
          if (auth['scope.userLocation'] === false && typeof wx.openSetting === 'function') {
            wx.openSetting({
              success: (s) => { if (s && s.authSetting && s.authSetting['scope.userLocation']) this._relocateSilently(); },
              fail() {},
            });
            return;
          }
          this._locAsked = false;
          this.requestPlayLocation();
        },
        fail() {},
      });
    },
    /* ---- r17g 抽屉两行开关。data.trailOff / remindOff = 玩家关掉的那一行(存在本局里);显示开着 = gpsOk 且没关 ---- */
    /** 换到哪一局就用哪一局存下的开关;局号还没到时点过的带过来 */
    _loadSwitches() {
      const scope = this._runSessionScope ? this._runSessionScope() : null;
      const run = String((scope && scope.routeSessionId) || '');
      if (this._switchRun === run) return;
      const carry = this._switchRun === '' && (this.data.trailOff || this.data.remindOff);
      this._switchRun = run;
      if (carry) { this._setSwitches({}); return; }
      const s = storyResume.read(scope);
      this.setData({ trailOff: s.trailOff === true, remindOff: s.remindOff === true });
    },
    _setSwitches(patch) {
      const v = Object.assign({ trailOff: this.data.trailOff, remindOff: this.data.remindOff }, patch);
      this.setData(v);
      if (this._runSessionScope) storyResume.patch(this._runSessionScope(), v);
    },
    /** 两行都关着 = 没有用处还需要持续定位。自由探索没有「到点提醒」那一行,只看足迹 */
    _switchesOff() {
      this._loadSwitches();
      return this.data.trailOff && (Number(this.data.mode) === 2 || this.data.remindOff);
    },
    /** 点某一行:没开定位 → 问,同意后只开这一行;开着 → 当场关;另一行开着时 → 直接开这一行 */
    _locationSwitch(row) {
      if (this._locationRequesting) return;
      this._loadSwitches();
      if (!this.data.gpsOk) { this._askAgain(); this._switchAsk = row; this._fromSwitch = true; this.requestPlayLocation(); return; }
      const key = row + 'Off', off = !this.data[key];
      this._setSwitches({ [key]: off });
      if (!off) { if (!this.data.allDone && this.data.runState !== 'paused') this.watchLocation(); return; }
      if (this._switchesOff()) this._turnLocationOff();
    },
    /** 答应了「开启定位」:从哪一行点进来就只开哪一行,另一行保持关着 */
    _switchAgreed() {
      const row = this._switchAsk; this._switchAsk = '';
      this._loadSwitches();
      if (row) this._setSwitches({ trailOff: row !== 'trail', remindOff: row !== 'remind' && Number(this.data.mode) !== 2 });
    },
    /** 最后一行也关了:停掉持续定位,这一局按「暂不开启」算 —— 回前台、开局、到达都不再自己读,要用再问 */
    _turnLocationOff() {
      this._stopTracking();
      if (this._teamTrail) this._teamTrail.pause();
      this._playLocationDeclined = this._locAsked = true;
      this._locConsent = false; this._loc = this._lastNavPushLat = this._lastNavPushLng = null;
      if (this._runSessionScope) storyResume.patch(this._runSessionScope(), { locationDeclined: true });
      const codes = this._hasStationCodes();
      this.setData({ locAsked: !this._freeStart() && codes, gpsOk: false, gpsLowAcc: false, nearNodeId: null, gpsHint: codes ? '定位未开启 · 可扫码完成到达' : '定位未开启' });
      this.rebuild();   // 距离、自己的位置一起收掉
      if (this._onFlowLocation) this._onFlowLocation();
    },
    /** 抽屉里「自动记录足迹 / 到点提醒」:点过「暂不开启」的也重新出「开启定位」,不留一行按下去没反应的 */
    _askAgain() {
      if (this._locationRequesting) return;
      this._locAsked = this._locConsent = this._playLocationDeclined = false;
      if (this._runSessionScope) storyResume.patch(this._runSessionScope(), { locationDeclined: false });
    },
    /** 开局动作缺定位:没问过就问;问过没开就查一次系统设置,已授权接着做,否则轻提示 */
    _locateThen(resume) {
      this._setPendingStart(resume);
      if (!this._locAsked) { this.requestPlayLocation(); return; }
      this._recheckLocationSetting(true);
    },
    /** 开局读数过期(或还没有首次读数)就先重取一次再接着做;重取失败照旧用旧读数(服务端再判)。回调前换局 / 页面卸载就丢弃 */
    _freshStartFix(done) {
      if (this._playLocationDeclined) { done(); return; }
      if (this._loc && !isStaleFix(this._loc, Date.now(), this._staleFixFailedAt) || typeof wx.getLocation !== 'function') { done(); return; }
      const key = this._sessionKey();
      this._fixing = true;
      if (!this._going) cyLoading.show('正在定位');   // routes16 N3:重取期间有反馈,高精度最多等 8 秒。掷骰的卡上自己在等
      wx.getLocation({
        type: 'gcj02', isHighAccuracy: true, highAccuracyExpireTime: 8000,
        success: (loc) => {
          cyLoading.hide(); this._fixing = false;
          if (key !== this._sessionKey() || this._playDisposed) return;
          this._loc = arrivalReading.stamp({ longitude: loc.longitude, latitude: loc.latitude, accuracy: loc.accuracy });
          this._updateNear(); done();
        },
        fail: () => { cyLoading.hide(); this._fixing = false; if (key !== this._sessionKey() || this._playDisposed) return; this._staleFixFailedAt = Date.now(); done(); },
      });
    },
    /** 首站开局前要不要先问定位。2026-11-23 业主「题目已经打开了,「开启定位」才盖在题上」:原来只看「本局有没有完成站」,
     *  而开局前先做完的不带坐标的故事玩法也算完成站 → 闸被跳过,题目打开后服务端按开局校验拒绝(E-C6)才弹定位。
     *  改成:还没有任何带坐标的站完成,或服务端刚因缺定位拒过(_forceStartFix),都在打开题目之前问。之后各站照旧不问。 */
    _startAskNeeded() {
      if (this._startLocationNeeded() || this._forceStartFix === true) return true;
      return !(this.data.nodes || []).some((n) => n && n.done && n.lat && n.lng && (this._runStartedFact === true || !(n.skipped || /^SKIPPED$/i.test(String(n.completionMode || '')))));   // 业主 12-22:跳过的站不算开局(服务端判已开局的除外)
    },
    /** 开局闸:在打开首站玩法之前就判定位 / 距离,不让玩家答完才被拒。返回 true = 已拦下(resume 会在条件满足后接着做) */
    _startGate(node, resume) { return !!node && this._advancedReadyNodeId !== node.nodeId && this._startAsk(node, resume); },
    /** 上面那道关本身。开了掷骰的,点站和到达(onArriveTap)都走这一份,条件一样:点站时问过,答完就不再问;没有坐标的站也在点站时问 */
    _startAsk(node, resume) {
      const dice = !!(this.data.dice || {}).on, placed = !!(node && node.lat && node.lng);
      if (!node || node.done || !placed && !dice || Number(this.data.mode) !== 1 || this.data.isPreview || this.data.isMock
        || this._freeStart() || !(placed ? this._startAskNeeded() : this._startLocationNeeded()) || this._isStoryGame(node)) return false;
      if (dice) { this._savedStart(); if (this._deskStart()) return false; }
      // 开题前已经带着定位过了这道关:持续定位后来断了、人走开了,都不再问,旧读数悄悄重取一次,到没到交服务端判
      if (dice && this._advancedReadyNodeId === node.nodeId && this._startPassed === this._sessionKey() + ':' + node.nodeId) {
        if (!isStaleFix(this._loc, Date.now(), this._staleFixFailedAt)) return false;
        this._freshStartFix(resume); return true;
      }
      if (dice && this._chosenStartMode()) {   // 替代站也要定位:没开就先开再做题
        if (!this.data.gpsOk) { this._setPendingStart(resume); this.onEnableLocation(); return true; }
        this._startPassed = this._sessionKey() + ':' + node.nodeId;
      }
      // CG-ALL-11:选了替代站 / 桌面完成开局,距离与定位由到达请求带 startMode 交服务端判
      if (typeof this._chosenStartMode === 'function' && this._chosenStartMode()) return false;
      if (!this.data.gpsOk) {
        this._savedDecline();
        if (dice && this._locAsked && this._startLocationNeeded()) {   // 问过没开:都在开题之前拦下,不留到答完
          if (!this._declinedDesk(resume) && !(this._playLocationDeclined && this._offerStartModes(resume))) this._locateThen(resume);
          return true;
        }
        if (this._locAsked) return typeof this._declinedDesk === 'function' && this._declinedDesk(resume);   // 问过没开:有站点码走扫码到达;没码可扫 = 先问「按桌面完成?」再开玩法(z49 Q107c,原来玩完才在到达时问)
        this._locateThen(resume); return true;
      }
      const key = this._sessionKey();   // cloud-3 P2:首次读数按局只取一次,走 _freshStartFix(核局号 / 页面卸载)
      if (!this._loc && this._firstFixTried !== key) { this._firstFixTried = key; this._freshStartFix(resume); return true; }   // routes16 五轮(模拟器):定位开着但还没拿到第一次读数,_startTooFar 判不了 → 先取一次再开玩法,不让答完才「还没到起点」
      if (isStaleFix(this._loc, Date.now(), this._staleFixFailedAt)) { this._freshStartFix(resume); return true; }
      const tooFar = this._startTooFar(node);
      if (tooFar) { this._startRefusal(tooFar, resume); return true; }
      if (dice) this._startPassed = this._sessionKey() + ':' + node.nodeId;
      return false;
    },
    /** 系统里已授权时静默取一次 */
    _relocateSilently() { if (!this._playLocationDeclined) this._answerLoc({ confirm: true, cancel: false }); },
    /** 问过、没开定位时点「到达」:不再弹说明,只给一句轻提示;站点卡的主按钮此时已是「扫码到达」 */
    _locationDeclinedToast(resume) {
      // CG-ALL-11:本局还没开局时,给「换个方式开局」(替代站 / 桌面完成),而不只是一句提示
      if (resume && this._offerStartModes(resume)) return;
      if (typeof this._offerStartModes === 'function' && this._offerStartModes()) return;
      cyToast(this._freeStart() || !this._hasStationCodes() ? '定位未开启' : '定位未开启，可扫码到达');
    },
    /** 定位说明里点「扫站点码」:有要到的站就直接打开扫码到达(扫的是站点码);到达规则不变 */
    _scanInstead() {
      if (this._fromSwitch || this._locSilent || this._playDisposed || this._themeHidden || this._freeStart() || !this._hasStationCodes() || typeof this.onScanArrive !== 'function') return;
      const node = typeof this._arriveTarget === 'function' ? this._arriveTarget() : null;
      if (node && !node.done) this.onScanArrive();
    },
    /** 取位置失败一律有反馈(2026-12-14 业主「点开启定位没有任何反馈」):手机定位关 / 隐私 / 超时各给提示,微信里拒绝给「怎么打开」 */
    _locationGuide(err) { return locStart.guide(this, err); },
    /** 圣诞颂歌:开局不卡定位、没有站点码(2026-12-14 业主) */
    _freeStart() { return locStart.freeStart(this.data.topicId); },
    _locAsk() { const a = locStart.ask(this.data.topicId); if (this._fromSwitch) a.content = locStart.SWITCH_WHY; if (this._fromSwitch || !this._hasStationCodes()) a.cancel = '暂不开启'; return a; },   // routes16 N2:没有站点码的路线取消键不写「扫站点码」
    /** routes16 N2:现场有能扫的站点码 = 路线里有合作商家站(店内静态码 / 商家出示的一次性码);城市街面路线没有,不给「扫站点码 / 扫码到达」 */
    _hasStationCodes() { return Number(this.data.merchantCount) > 0; },
    /** 50 米内点亮「我已到达」(F08:只点亮,不自动到达)。routes16 五轮(模拟器 9914001:每秒推定位、人在站上,nearNodeId 一直是 null):
     *  原来只写在持续定位的回调里;一次性取位(首次读数 / 重新定位 / 开局重取 / 开启定位)不算。抽出来,凡是拿到新读数都调。哪些站能点亮照旧 */
    _updateNear() {
      const loc = this._loc;
      if (!loc || (this._hu && this._hu.paused()) || !playAccuracy.canAutoArrive(loc.accuracy)) return;   // r17-L16 §8:车速过快暂停到站点亮
      // nav 陪伴态下自动到达也要盯 nav.targetNodeId(玩家可能在导航非推荐站的节点);非 nav 时(含 mode1)走 nextNode
      const nav = this.data.nav || {}, nx = this.data.nextNode, nodes = this.data.nodes || [];
      const primary = (nav.active && this._nodeById(nav.targetNodeId)) || (nx && nodes.find((n) => n.nodeId === nx.nodeId));
      /* 第十三轮 m1 P1:互斥组的另一站不是「下一站」,玩家站在那儿也要能到达 —— 任务局里还差到达的站一并盯着 */
      for (const node of [primary].concat(this._questArrivalCandidates(primary))) {
        if (!node || !node.lng || !node.lat || node.done) continue;
        // 只有「到点即完成(vm0)/GPS 到达(vm5)」与「玩法过了再到达收尾(8/9/10)」的站点亮;0/5 配了玩法要先过玩法
        const arrivesHere = ((node.vm === 0 || node.vm === 5) && (!node.hasAdvanced || this._advancedReadyNodeId === node.nodeId || this._questAwaitsArrival(node.nodeId)))
          || (([8, 9, 10].includes(node.vm) || this._arrivesWithoutPhoto(node)) && this._advancedReadyNodeId === node.nodeId);
        if (arrivesHere && this.haversine(loc.latitude, loc.longitude, node.lat, node.lng) <= ARRIVAL_RADIUS_METERS) {
          if (this.data.nearNodeId !== node.nodeId) { this.setData({ nearNodeId: node.nodeId }); if (typeof this._arriveCue === 'function') this._arriveCue(node); }
          return;
        }
      }
    },
    /** r17 #6(g3#8 / c1):进入 50 米点亮区那一下 —— 震一下 + 顶部提示「你到了：X」4 秒(全站提示出口 cy-toast;包体棘轮只剩 1KB,
     *  不另做一条横幅组件)。本页每站一次;试玩不出;只是反馈,不自动到达(F08 / 到达政策不变:开局 300–500 米 + 「我已到达」) */
    _arriveCue(node) {
      const cued = this._cued = this._cued || {};
      if (this.data.isPreview || this.data.isMock || this.data.remindOff || cued[node.nodeId]) return;   // r17g:关了「到点提醒」不震不提示,「我已到达」照样点亮
      cued[node.nodeId] = 1;
      motion.haptic({ type: 'heavy', reducedMotion: this.data.reducedMotion });   // 减弱动效不震(全仓触感统一出口)
      cyToast('你到了：' + stripNo(node.name), { duration: 4000 });   // 站名去序号(与去起点卡 / 拦截弹窗同一份)
    },
    /** r17-L16 §8 抬头安全层(pages/playkit/utils/heads-up-safety.js):持续定位每次读数喂速度;连续两次 > 25 km/h 暂停点亮「我已到达」并问一次 */
    _huSample(loc) {
      const hu = this._hu;
      if (!hu) {   // 状态机在玩法分包(heads-up-safety.js),第一次读数时按需取
        if (!this._huAsked && typeof require.async === 'function') { this._huAsked = true; require.async('../../playkit/utils/heads-up-safety.js').then((m) => { this._hu = this._hu || m.create(); }, () => { this._huAsked = false; }); }
        return;
      }
      if (hu.sample({ speed: loc && loc.speed, ts: Date.now() }) !== 'ask') return;
      if (this.data.nearNodeId != null) this.setData({ nearNodeId: null });
      cyModal.show({ title: '你是乘客吗？', confirmText: '我是乘客', cancelText: '不是', success: (r) => hu.answer(!!(r && r.confirm)) });
    },
    /** 点屏(press.wxs 交来的按下):走路中只提示一次 */
    _huTap() {
      const t = this._hu && this._hu.tap(Date.now());
      if (t) cyToast(t);
    },
    /** 1.05 carol-taps A1:到达因缺定位被拒 → 取位置后接着到达 */
    _arriveRefix(r) { return needsFreshFix(r) && locStart.refix(this, () => this.onArriveTap()); },
  };
  return api;
}

const data = { locAsked: false, trailOff: false, remindOff: false };

module.exports = { data, methods, deniedBySystem, failKind: locStart.failKind, GUIDE: locStart.GUIDE, STALE_FIX_MS, needsFreshFix, isStartRefusal, isStaleFix };
