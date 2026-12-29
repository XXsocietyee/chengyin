const toast = require('../../utils/toast.js');
const imgFade = require('../../utils/img-fade.js'); // motion-1118 v2:票卡封面在占位色上淡入
const QR_REFRESH_LEAD_MS = 30000; // 到期前 30 秒续签
const QR_MIN_REFRESH_MS = 5000;
const QR_RETRY_MS = 5000;
const WALLET_MAX_PAGES = 10; // L09-004:票夹逐页读完的上限(10 页 × pageSize)
const { passExpiryText, passDaysLeft } = require('../../utils/ticket-expiry.js');
const { isLoginRequired, retryLogin } = require('../../utils/session/login-reload.js');
const app = getApp();
// L09-114
// 改用共享实现(原为本页内联副本)
const { readReducedMotion } = require('../../utils/motion-preference.js');
const { exploreProgressOf } = require('../../utils/order-status.js');
const { activityHasGame } = require('../utils/ticket-game.js');
const { haptic } = require('../../utils/motion.js');
const soundPrefs = require('../../utils/sound-prefs.js');
const xmasGate = require('../../utils/xmas-gate.js');
let clockSkew = 0;   // 1.05 carol-taps A14:服务端时刻 − 手机时刻(票夹列表行带 serverNow);开放闸 / 倒计时按服务端时间,手机时间错了也不卡
const walletNow = () => Date.now() + clockSkew;
const { GlassDeck } = require('./glass-deck.js'); // 业主 2026-12-13:票夹改玻璃卡带(参考 rit3zh/expo-glass-carousel),WebGL 画;不支持或减动效时回到下面的 WXML 卡带
// 票夹 peek 卡带:屏幕两侧的镜面玻璃条(业主批准)。要撤掉只把这里改成 false
const DECK_STRIPS = true;
// 第一次打开有 2 张以上票的票夹:卡落定 0.6s 后整排左探 48rpx 再弹回,提示能左右滑;只做一次
const DECK_NUDGE_KEY = 'wallet_peek_nudged';
// 换票后这段时间里落到卡上的 tap 不算点(拖动 / 弹簧尾巴上的那一下)
const DECK_TAP_QUIET_MS = 350;
const GLASS_NODE_MS = 5000, GLASS_IMG_MS = 20000; // 画布节点、单张封面等平台回调的上限
const HAND_MS = 8000; // 护照交过来的票(getApp().globalData.walletHand),放久了的不要
function walletOwner() { return typeof app.getUserID === 'function' ? String(app.getUserID() || '') : ''; }
/* 同一条线路、同一个场次 */
function routeOf(t) { return (t.kind === 'activity' ? 'a' + ((t.cmsActivity || {}).id || t.ownerId) : 't' + ((t.cmsTopic || {}).id || t.ownerId)); }
function rowId(key, row) { return String(key === '_seat' ? row.invitationId : row.id); }
function matches(t, target) { return t && target && t.wKey === target.wKey && (!target.route || routeOf(t) === target.route); }
function exactRegistrationId(value) {
  if (typeof value === 'number') return Number.isSafeInteger(value) && value > 0 ? String(value) : '';
  if (typeof value !== 'string' || !/^\d+$/.test(value)) return '';
  const digits = value.replace(/^0+/, '');
  return digits && (digits.length < 19 || (digits.length === 19 && digits <= '9223372036854775807')) ? digits : '';
}
// UI-17 返修(2026-09-18):cy-nav-bar 是 fixed(fixed 导航不占文档流),页面正文必须自己让出
// 导航实高,否则卡片顶端会钻到导航底下被截掉一截(总控截图实证)。拿不到 globalData 时用兜底值。
const appGlobal = (app && app.globalData) || {};

Page({

  /**
   * 页面的初始数据
   */
  data: {
    /* 路线票 / 场次票两条支线的原始列表、加载状态、错误文案都挂在实例上(_topic / _activity),
       不进 data:合并成一条 ticketList 之后,wxml 渲染的只有合成结果,把原料也 setData
       一遍等于每次都往视图层多传两份没人渲染的表 —— U4 死数据字段门禁判的正是这个。
       ⚠️ 两条支线各留一份状态与错误文案:onLoad 处两个请求并发发出,共用一个字段会让
          后写的消息串到另一条支线下,也没法只重试挂掉的那一条。 */

    // UI-17 返修:导航实高 = 状态栏 + 标题栏。ready 态主容器用它做 padding-top,
    // 让整张票卡(从上到下)完整落在导航以下的安全区里。
    navTop: (appGlobal.statusBarHeight || 20) + (appGlobal.navBarHeight || 44),

    // 队伍数据来自 /api/team/my(ApiPlayTeamController:127,一次拉全量),本页由
    // loadMyTeams 按 ownerType:ownerId 与票对齐 —— 票夹会拉队伍。(2026-09-04 判定表
    // 记的「全仓零调用」已过时,别再照抄。)
    // ⚠️ 只在**这张票真有队伍**时出这一行;拉不到队伍列表就当没有,不摆一个点进去是空的入口。
    // 索引本身只有 js 读(渲染的是 currentTeam),所以挂 this._myTeams 不进 data ——
    // 进 data 等于每次都往视图层传一份没人渲染的表(U4 死数据字段门禁判的正是这个)。
    currentTeam: null,    // 当前这张票对应的队伍(没有就是 null)

    /* 2026-09-09 用户裁决:票夹不分「路线 / 场次」两个 tab,全部放一起。
       两种票在**后端**确实是两类(ownerType 1=路线票 2=场次票,走两个接口),
       但那是数据模型的区分,不是用户要做的选择 —— 用户打开票夹只想看「我有哪些票」。
       所以两个接口照旧各拉各的,只在渲染层合成一条 ticketList,每张票带 kind 决定点开跳哪。
       ⚠️ 不要为了「合并」去动后端:两类票的字段和落点本来就不同,合到一个接口只会把
          差异塞进 if,还丢掉各自的分页。 */
    ticketList: [],
    coverAttempt: {},
    imgOn: {}, imgBad: {}, currentSwiperTicket: 0, deckCmd: '', deckStrips: DECK_STRIPS, wbg: ['', ''], wbgOn: 0, navH: appGlobal.navBarHeight || 44, // peek 卡带(位姿在 deck.wxs,不进 data)/ 两层模糊背景;F13 删掉「票夹 ▾」筛选,一个列表
    flipped: false, qrState: 'idle', qrUrl: '', entering: false, startLit: false, reduced: false, // 2026-10-28 翻面入场码 + 开始游戏
    handPic: '', handPicOut: false, handTone: '', // 护照最后那一格,盖着等画布
    glassWant: false, glassWait: false, glassOn: false, glassAway: true, glassTop: 0, glassBandTop: 0, glassBandH: 0, gbgA: '', gbgB: '', gbgMix: 0, enterWant: false, enterOn: false, enterShow: false, enterDim: false, enterPic: '', enterCut: false, enterGo: null, enterFar: false, enterWait: '', enterBar: 0, enterBox: null, enterAgain: false, // 进场(只有开了掷骰的票):挂上画布 / 换上来演 / 盖黑淡入。玻璃卡带:挂上画布 / 画布已接管(此后隐藏 WXML 卡带)/ 画布移出屏(未接管或翻到背面)
    walletState: 'loading', // loading | ready | error | login | empty —— 由两条支线的状态合成
    walletErrorMsg: '',
    focusState: '',
    focusError: '',
    slides: [],
    indicatorDots: true,
    vertical: false,
    autoplay: false,
    interval: 2000,
    duration: 500,
    // topicBg 已退役:v13 票夹背景由 wbg 两层交替承担,原字段无人读取(2026-10-23)
    walletList: [{
      pic: app.getImgUrl('zt1.jpg'),
    }, {
      pic: app.getImgUrl('zt1.jpg'),
    }, {
      pic: app.getImgUrl('zt1.jpg'),
    }, {
      pic: app.getImgUrl('zt1.jpg'),
    }],
  },

  /**
   * 生命周期函数--监听页面加载
   */
  onLoad(options) {
    const that = this;
    that._unloaded = false;
    that._refreshOnShow = false;
    that._walletOwner = walletOwner();
    const focus = options && options.focusId;
    that._explicitFocus = !!focus; that._arrive = !!(options && String(options.arrive) === '1') && !readReducedMotion();
    that._focusId = exactRegistrationId(focus);
    that._wantTopicId = /^[1-9]\d{0,18}$/.test(String((options && options.topicId) || '')) ? String(options.topicId) : '';
    that._wantRegId = exactRegistrationId(options && options.regId);
    if (!focus && that._wantRegId) that._pin = that._won = { key: '_topic', wKey: 'topic-' + that._wantRegId, route: that._wantTopicId && 't' + that._wantTopicId };
    that.setData({ focusState: focus ? (that._focusId ? 'loading' : 'missing') : '',
      focusError: focus && !that._focusId ? '原报名编号无效，请返回参与记录重新打开' : '' });
    // 两条支线的原料。data 里没有它们,所以在这里立好,别让后面的 concat 撞上 undefined
    that._topic = { list: [], state: 'loading', err: '' };
    that._activity = { list: [], state: 'loading', err: '' };
    that.setData({ reduced: readReducedMotion() });
    if (options && String(options.enterBack) === '1' && !that.data.reduced) {
      const was = appGlobal.enter;
      appGlobal.enter = null;
      if (was && was.pic) { // 进场中途返回才接着倒放，交接图丢了直接露出票夹
        const home = that._enterHome = {};
        that.setData({ enterDim: true, enterPic: was.pic });
        // 继续、查看记录也会预取进场分包，只有原票真的接手倒放才交出撤图责任。
        that._dimTimer = setTimeout(() => {
          if (that._enterHome !== home) return;
          that._enterHome = false;
          if (!that._unloaded && !that._hidden && that.data.enterDim && !that.data.enterCut) that.setData({ enterDim: false });
        }, 2500);
      }
    }

    that.takeHand(true);
    that.getActivityList()
    that.getTopicList()
    that.getSeatTickets()
    that.loadMyTeams()

    if (that._focusId) that._tryFocusTicket();
  },

  onShow() {
    this._hidden = false;
    if (this._glass) {
      this._glass.resume();
      if (!this.data.glassOn && this.data.glassWait) this._glassReveal();
    } else if (this._glassDeferred) { this._glassDeferred = false; this._glassInit(); }
    if (!this._unloaded && !this._coverOff && app.networkStatus) {
      let offline = false; // 订阅时回放当前状态，只有离线转在线才补取
      this._coverOff = app.networkStatus.subscribe(next => {
        if (offline && !next) this._retryCover();
        offline = next;
      });
    }
    if (this.data.carolStage === 4) { clearTimeout(this._goTimer); this.setData({ entering: false, carolStage: 0 }); }   // 从游戏回来:收起片尾黑幕
    this._playedIntro = false;
    this._lightStart();
    const rm = readReducedMotion();
    if (this.data.reduced !== rm) { this.setData({ reduced: rm }); this._glassSync(); }
    // onLoad 已发首批请求；只有隐藏后返回才重读服务端票状态。
    const ownerChanged = this._walletOwner !== walletOwner();
    if ((!this._refreshOnShow && !ownerChanged) || this._unloaded) return;
    if (ownerChanged) {
      this._pin = this._won = this._hand = this._seat = null;
      this._wantTopicId = this._wantRegId = this._focusId = '';
      this._topic.list = []; this._activity.list = [];
      this.setData({ ticketList: [], currentSwiperTicket: 0, currentTeam: null });
    }
    this._walletOwner = walletOwner();
    this._refreshOnShow = false;
    const handed = this.takeHand() || !!this._hand && Date.now() - this._hand.at < HAND_MS && !ownerChanged;
    if (!handed) this._hand = null;
    else this._drawOnScreen();
    if (this._pin && this._pin.key === '_seat') this._seat = { owner: this._walletOwner, list: [], read: false };
    const current = !handed && !this._pin && (this.data.ticketList || [])[this.data.currentSwiperTicket];
    if (current && !this._focusId && !ownerChanged) this._focusId = exactRegistrationId(current.id);
    if (ownerChanged && this.data.focusState) this.setData({ focusState: 'missing', focusError: '账号已变更，请从当前账号的参与记录重新打开凭证' });
    else if (this._focusId && this._explicitFocus) this.setData({ focusState: 'loading', focusError: '' });
    this._focusTries = 0;
    this._topic = { list: [], state: 'loading', err: '' };
    this._activity = { list: [], state: 'loading', err: '' };
    this._myTeams = {};
    if (!handed && !this._pin) this.setData({ currentSwiperTicket: 0, currentTeam: null });
    this.getActivityList();
    this.getTopicList();
    this.getSeatTickets();
    this.loadMyTeams();
  },

  /* 护照演完交过来的那张票(pages/playrun/story/wallet.js 的 hand):一次用完。先拿它摆着,每一条支线读到了真的就换真的;读失败也先摆着它。
     票夹本来就在下面:原来那几张跟着留着,别的票不会先没了再出来。没有交接的,_hand 一直是空的 */
  takeHand(initial) {
    const h = appGlobal.walletHand || this._leftHand();
    appGlobal.enterTicket = appGlobal.walletHand = null;
    if (!h || !h.row || h.owner !== walletOwner() || Date.now() - h.at > HAND_MS) return false;
    const key = h.key, row = h.row, prefix = { _topic: 'topic-', _activity: 'activity-', _seat: 'seat-' }[key];
    const id = rowId(key, row), wKey = prefix + id;
    const act = key === '_activity' || (key === '_seat' && Number(row.ownerType) === 2);
    const route = routeOf({ ...row, kind: act ? 'activity' : 'topic' });
    if (!prefix || key !== '_seat' && row.ownerType && Number(row.ownerType) !== (act ? 2 : 1)) return false;
    if (initial && (this._explicitFocus || this._wantRegId && wKey !== 'topic-' + this._wantRegId
        || this._wantTopicId && !act && route !== 't' + this._wantTopicId)) return false;
    const rows = {}, same = r => rowId(key, r) === id;
    ['_topic', '_activity', '_seat'].forEach((k) => { rows[k] = this._walletOwner === h.owner && (this[k] || {}).list || []; });
    rows[key] = rows[key].some(same) ? rows[key].map(r => same(r) ? Object.assign({}, r, row) : r) : rows[key].concat([row]);
    this._hand = { rows, at: h.at, wKey, go: true };
    this._won = { key, route, wKey, over: row.topicCompleted === true || row.clearState === 'CLEARED' };
    this._pin = wKey === 'seat-0' ? null : this._won;
    this._topic = { list: [], state: 'loading', err: '' }; this._activity = { list: [], state: 'loading', err: '' };
    this._seat = { list: [], owner: h.owner, read: false };   // 旧席位已合入 rows，不能再用旧状态覆盖交接的第一格
    this._wantTopicId = this._wantRegId = this._focusId = ''; this._explicitFocus = false; this._entered = true;
    this.setData({ focusState: '', focusError: '', ['imgOn.' + this._hand.wKey]: true });   // 封面护照刚画过,不再淡入一次
    this._nudged = true;   // 刚落稳的票不再往旁边探一下,下次进来再探
    this._picOn(h);
    this.rebuildTicketList();
    this._fromBook = true;
    if (this._glass && this._glass.home) this._glass.home(this.data.currentSwiperTicket);
    const t = (this.data.ticketList || [])[this.data.currentSwiperTicket], mine = this._hand;
    if (mine && t && t.wKey === mine.wKey) {   // 从现在起屏上就是这一张,等真的来了再换
      mine.show = { route, id: exactRegistrationId(t.id), img: t.wImg || '', type: row.type || '' };
      this._won.img = mine.show.img;
      // 超时只放弃等封面，迟到的列表仍要按原票交接。
      this._handTimer = setTimeout(() => { if (!this._unloaded && this._hand === mine && mine.show) { mine.show.img = ''; this.rebuildTicketList(); } }, HAND_MS);
    }
    return true;
  },
  /* 护照最后那一格的图(run-passport/index.js 的 _poster)盖着票夹:画布、左右两张票在底下好了再淡掉,看不出换过。
     手一碰、点了按钮马上撤;最多盖 HAND_MS */
  _picOn(h) {
    const p = appGlobal.walletPic; appGlobal.walletPic = null;
    const name = ((h.row.cmsTopic || {}).name) || h.row.topicName;
    if (!p || p.title !== name || Date.now() - p.at > HAND_MS || this.data.reduced) return;
    const by = Date.now() + HAND_MS; let calm = 0;
    this.setData({ handPic: p.path, handPicOut: false, handTone: p.tone ? this._toneOf(p.tone) : '' });
    if (this._picTimer) clearTimeout(this._picTimer);
    const look = () => {
      if (this._unloaded || !this.data.handPic) return;
      const g = this._glass, set = this.data.glassOn && !this.data.glassWait && g && !g.dead && g.drawn !== false && !g.pending && !g.raf && !(this._hand && this._hand.show) && (this._topic || {}).state !== 'loading' && (this._activity || {}).state !== 'loading';
      calm = set ? calm + 1 : 0;
      if (calm > 2 || Date.now() > by || this._glassFailed) { this._picOff(); return; }
      this._picTimer = setTimeout(look, 60);
    };
    this._picTimer = setTimeout(look, 60);
  },
  /* 垫着的那张票下半截压什么颜色:照护照算好的,和画布画出来的一样,换上去不先暗一下 */
  _toneOf(c) { const at = (a, p) => 'rgba(' + c.join() + ',' + a + ') ' + p + '%', g = 'linear-gradient(180deg,' + [at(0, 0), at(0, 40), at(0.5, 64), at(0.92, 100)].join() + ')'; return 'background:' + g + ';backdrop-filter:none;-webkit-backdrop-filter:none;mask-image:none;-webkit-mask-image:none'; }, /* ds-ok: 颜色从封面算出来 */
  _picOff(now) {
    if (!this.data.handPic || (this.data.handPicOut && !now)) return;
    clearTimeout(this._picTimer);
    if (now) { this.setData({ handPic: '', handPicOut: false }); return; }
    this.setData({ handPicOut: true });
    this._picTimer = setTimeout(() => { if (!this._unloaded) this.setData({ handPic: '', handPicOut: false }); }, 340);
  },
  /* 演着进去、半路退出来的:票夹当时关了,现在是新开的一张。进去以前那张票还在内存里(subpackagePass/enter/wallet.js leave),先摆它,不出灰壳;断网也还是它。
     这一趟走完了才退的,按走完的写 */
  _leftHand() {
    const e = appGlobal.enterTicket;
    if (!e || !this._wantTopicId || String(e.topicId) !== this._wantTopicId) return null;
    const d = (appGlobal.playPage || {}).data || {};
    const over = e.record === true || (d.allDone === true && String(d.topicId) === this._wantTopicId && e.key !== '_seat'
      && (!d.regId || String(d.regId) === String((e.row || {}).id)));
    return { key: e.key, row: over ? Object.assign({}, e.row, { topicCompleted: true, clearState: 'CLEARED' }) : e.row, owner: e.owner, at: Date.now() };
  },
  /* 真的列表能换上来了没有:里头有同一条线路(场次)的票、封面也取到了;或者三路都有了结果、就是没有它。
     先对报名号;落下的是同伴席位就等同伴席位;护照没问到是哪一种的再对线路,自己的在前。没到时候就给 false,屏上还是交接的那张,位置不动 */
  _handOver(real) {
    const h = this._hand, s = h.show, same = real.filter(t => routeOf(t) === s.route);
    const own = this._topic || {}, more = own.state === 'loading' || (own.state === 'ready' && own.more);   // 自己的票还没读完:先到的同伴席位、别的单不顶掉屏上这张
    const sat = h.wKey.startsWith('seat-') && h.wKey !== 'seat-0', seat = this._seat || { read: true };
    if (sat && !seat.read) { if (!seat.miss || more) return false; h.to = h.wKey; return true; }   // 同伴席位没读成:还摆着落下的那张
    const branch = h.wKey.startsWith('activity-') ? this._activity : own;
    // 没读成功不等于这张票不存在。重试前由 _branch 保留交过来的原票。
    if (s.id && branch.state === 'error' && !branch.login) return true;
    const t = same.find(x => x.wKey === h.wKey) || h.wKey === 'seat-0' && !more && (same.find(x => !x.wSeat) || same[0]);
    if (t) {
      if (t.wImg && s.img && t.wImg !== s.img && h.pic !== t.wImg && typeof wx.getImageInfo === 'function') {   // 换了一张封面:先取下来
        if (h.ask !== t.wImg) { h.ask = t.wImg; const done = () => { if (this._hand === h && h.ask === t.wImg && !this._unloaded) { h.pic = t.wImg; this.rebuildTicketList(); } }; wx.getImageInfo({ src: t.wImg, success: done }); }
        return false;
      }
      h.to = t.wKey;
      if (this._won && h.wKey === 'seat-0') this._won.wKey = t.wKey;
      if (t.wSeat && s.type && this._won) this._won.as = { wKey: t.wKey, type: s.type };   // 护照上印的是什么,这一趟就还写什么
      return true;
    }
    if (sat || s.id && (branch.state === 'empty' || branch.state === 'ready' && !branch.more)) return true;
    const busy = (b) => !b || b.state === 'loading' || (b.state === 'ready' && b.more) || (b.login && this._handLogin());
    return !busy(this._topic) && !busy(this._activity) && !(this._seat && !this._seat.read && !this._seat.miss);
  },
  _handLogin() { try { return !!(app._sessionManager && app._sessionManager.isLoggingIn()); } catch (e) { return false; } },
  /* 一条支线现在拿什么排:没有交接就是它自己;有交接、真的还没到(或没读成),垫着交接的 */
  _branch(key) {
    const b = this[key] || { list: [] }, h = this._hand;
    if (!h || !h.rows[key]) return b;
    let busy = false;
    if (b.login) { try { busy = !!(app._sessionManager && app._sessionManager.isLoggingIn()); } catch (e) { busy = false; } if (busy) this._waitLogin(); }
    if (key === '_seat' ? b.read : b.state === 'empty' || (b.state === 'ready' && !b.more) || (b.login && !busy)) {
      delete h.rows[key];
      if (!Object.keys(h.rows).length) this._hand = null;
      return b;
    }
    const no = r => rowId(key, r), has = b.list.map(no);
    return { list: b.list.concat(h.rows[key].filter((r) => !has.includes(no(r)))), state: 'ready', err: '' };
  },

  _invalidateWalletRequests() {
    this._seatRequestSeq = (this._seatRequestSeq || 0) + 1;
    this._topicRequestSeq = (this._topicRequestSeq || 0) + 1;
    this._activityRequestSeq = (this._activityRequestSeq || 0) + 1;
    this._teamsRequestSeq = (this._teamsRequestSeq || 0) + 1;
    this._focusLookupSeq = (this._focusLookupSeq || 0) + 1;
    this._focusLookupPending = null;
  },

  onHide() {
    if (this._glass) this._glass.interrupt();
    if (this._glass && this._glass.pause) this._glass.pause();
    this._glassRevealing = false;
    this._hidden = true; this._hand = null; this._fromBook = false;
    this._stopCover();
    if (!this._pin) this._won = null;
    if (this._handTimer) clearTimeout(this._handTimer);
    this._refreshOnShow = true;
    this._invalidateWalletRequests();
    this._gateTick(false); this._clearQrTimer(); this._qrFor = ''; if (this._goTimer) clearTimeout(this._goTimer); if (this._litTimer && typeof clearTimeout === 'function') clearTimeout(this._litTimer);
    this._carolTicket = null; this._enterStop();
    if (this.data.flipped || this.data.entering) { this.setData({ flipped: false, entering: false, carolStage: 0, qrState: 'idle' }); this._glassFlip(); }
  },

  // 圣诞颂歌倒计时:每 30 秒改一次按钮上的字;到点重排一次,按钮自己亮起来
  _gateTick(on) {
    if (this._gateTimer) { clearInterval(this._gateTimer); this._gateTimer = null; }
    if (!on || typeof setInterval !== 'function') return;
    this._gateTimer = setInterval(() => {
      if (this._unloaded) return;
      const text = xmasGate.countdown(walletNow());
      if (!text) { this.rebuildTicketList(); return; }
      this.setData({ ticketList: (this.data.ticketList || []).map(t => (t.wGate ? Object.assign({}, t, { wGateText: text }) : t)) });
    }, 30000);
  },

  // 「开始游戏」每次进页扫一道光:先归位再在下一拍点亮,transition 走一次;减动效不扫
  _lightStart() {
    if (this.data.reduced || typeof setTimeout !== 'function') return;
    if (this.data.startLit) this.setData({ startLit: false });
    this._litTimer = setTimeout(() => { if (!this._unloaded) this.setData({ startLit: true }); }, 700);
  },

  onUnload() {
    this._unloaded = true; if (this._picTimer) clearTimeout(this._picTimer);
    this._stopCover();
    this._invalidateWalletRequests();
    this._gateTick(false); this._clearQrTimer(); if (this._goTimer) clearTimeout(this._goTimer); if (this._litTimer && typeof clearTimeout === 'function') clearTimeout(this._litTimer);
    if (this._glassAwayTimer) clearTimeout(this._glassAwayTimer); if (this._glassWaitTimer) clearTimeout(this._glassWaitTimer);
    this._enterStop();
    this._glassDown();
  },

  // 首屏未命中时使用已有本人报名详情接口，不轮询内存或依赖分页 total。
  _tryFocusTicket() {
    if (this._unloaded || this._refreshOnShow || this._walletOwner !== walletOwner()) return;
    const fid = exactRegistrationId(this._focusId);
    if (!fid) return;
    const list = this.data.ticketList || [];
    const i = list.findIndex(x => exactRegistrationId(x.id) === fid);
    if (i >= 0) {
      this._focusId = '';
      this._focusLookupSeq = (this._focusLookupSeq || 0) + 1;
      this._focusLookupPending = null;
      this.setData({ currentSwiperTicket: i,
        focusState: this._explicitFocus ? 'ready' : '', focusError: '' }); this._showQrIfNoGame(); this._glassSync();
      this.syncCurrentTeam();
      return;
    }
    if (this.data.focusState === 'missing' || (this._topic || {}).state === 'loading'
        || (this._activity || {}).state === 'loading') return;
    if (!this._explicitFocus) { this._focusId = ''; return; }
    this._readFocusTicket();
  },

  _readFocusTicket() {
    if (this._unloaded || this._refreshOnShow || this._walletOwner !== walletOwner() || this._focusLookupPending) return;
    const fid = exactRegistrationId(this._focusId);
    if (!fid) return;
    const owner = walletOwner();
    const seq = this._focusLookupSeq = (this._focusLookupSeq || 0) + 1;
    this._focusLookupPending = { seq };
    const current = () => !this._unloaded && !this._refreshOnShow && owner === walletOwner()
      && seq === this._focusLookupSeq && exactRegistrationId(this._focusId) === fid;
    const missing = () => {
      if (!current()) return;
      this._focusLookupPending = null;
      this.setData({ focusState: 'missing', focusError: '未定位到原报名凭证，请返回参与记录确认或重试', currentTeam: null });
    };
    app.sendRequest({
      url: '/api/registration/info', method: 'POST', hideLoading: true,
      data: { id: this._focusId },
      success: res => {
        if (!current()) return;
        const row = res && res.data;
        if (!res || ![200, '200'].includes(res.code) || !row || Array.isArray(row)
            || exactRegistrationId(row.id) !== fid || ![1, '1', 2, '2'].includes(row.ownerType)
            || ![2, '2'].includes(row.registrationStatus)
            || (row.memberId != null && String(row.memberId) !== owner)) { missing(); return; }
        const key = row.ownerType === 1 || row.ownerType === '1' ? '_topic' : '_activity';
        const branch = this[key] || { list: [] };
        this[key] = { list: branch.list.filter(item => exactRegistrationId(item.id) !== fid).concat([row]), state: 'ready', err: '' };
        this._focusLookupPending = null;
        this.rebuildTicketList();
        this._tryFocusTicket();
      },
      fail: missing, successStatusAbnormal: missing,
    });
  },
  retryFocus() {
    if (!exactRegistrationId(this._focusId)) return;
    if (this._unloaded || this._refreshOnShow || this._walletOwner !== walletOwner()) return;
    this.setData({ focusState: 'loading', focusError: '' });
    this._readFocusTicket();
  },

  /* 这张票点下去去哪:{ url } 能进,{ msg } 要先告诉玩家,{ silent } 页面此刻不该动。
     动画路径在黑场之前先问一遍,过期/取消不用先看完 900ms 黑场才被告知。 */
  _ticketTarget(item, kind) {
    // 1.06(业主录屏:先进票夹时还没登录完,之后点「开始游戏」一直没反应):开页时未登录('')、现在登上了 —— 不是换号,认下当前账号
    if (!this._walletOwner && walletOwner()) this._walletOwner = walletOwner();
    if (this._unloaded || this._refreshOnShow || this._walletOwner !== walletOwner()
        || this.data.focusState === 'loading' || this.data.focusState === 'missing') return { silent: true };
    if (item && item.wLocked) return { silent: true };
    if (!item || !item.id) return { msg: '跳转失败' };
    const status = Number(item.registrationStatus);
    /* 2026-09-10 用户定的方向:**票夹点进去就是开始玩**。订单有订单的页面,
       而且这条路是单向的 —— 只有订单页能来票夹(scene-member-order-detail 的「查看票夹」),
       票夹不回订单。
       ⚠️ 待支付是唯一还会落到订单页的一档:它还不是一张票,是一笔没付完的单,
          付款就在那一页上,没有第二个地方能付。文案也照实写成「去支付」,不写「查看详情」。 */
    if (status === 1) {
      return { url: '/subpackageMember/orderinfo/orderinfo?id=' + item.id };
    }
    if (status === 3 || status === 4) return { msg: status === 4 ? '票已过期' : '票已取消' };
    if (status !== 2 || Number(item.paymentStatus) !== 2) return { msg: '票状态待确认' };
    const ownerId = kind === 'activity'
      ? ((item.cmsActivity && item.cmsActivity.id) || item.ownerId)
      : ((item.cmsTopic && item.cmsTopic.id) || item.ownerId);
    if (!ownerId) return { msg: '场次信息待同步' };
    const query = kind === 'activity'
      ? ('activityId=' + ownerId)
      : ('topicId=' + ownerId);
    const ticketName = item.wTitle ? '&topicName=' + encodeURIComponent(item.wTitle) : '';
    // DEC-F12 B:同伴席位不带购票人的原单号,准入由游玩页按受让人已领席位向服务端核验
    if (item.wSeat) return { url: '/pages/play/index?' + query + (kind === 'activity' && item.topicId ? '&topicId=' + item.topicId : '') + '&entry=ticket' + ticketName };
    // 所有票一律进通用 play:主题名不是路由依据(2026-09-22 拆除按 /^预制人生/ 换轨到专用分包)。
    return { url: '/pages/play/index?' + query + '&registrationId=' + item.id + '&entry=ticket' + ticketName };
  },

  /* 双击只进一次:navigateTo 在途及落地后的 600ms 内再点直接忽略(减动效路径没有 entering 锁) */
  _openTicket(item, kind) {
    if (this._navigating) return;
    const target = this._ticketTarget(item, kind);
    if (target.msg) { toast(target.msg); return; }
    if (!target.url) return;
    if (appGlobal._firstClock && !item.wCarol) appGlobal._firstClock.mark('navigate');
    this._navigating = true;
    wx.navigateTo(require('../../utils/loading.js').nav({ url: target.url, complete: () => { setTimeout(() => { this._navigating = false; }, 600); },
      fail: () => { this._playedIntro = false; } }));
  },

  // FE-19 票夹直连 play(主题/城市路线 ownerType=1):带 topicId + registrationId(供 play 出示入场码)
  // FE-19 票夹直连 play(活动/场次 ownerType=2):带 activityId + registrationId(供 play 出示入场码)
  /* 把两条支线合成一条给界面用。
     ★ 状态合成规则(顺序有意义):
       两边都还在 loading → loading;
       两边都 error      → error(只有一边 error 时,能拿到的那部分照常显示,不把整页判死);
       合起来有票        → ready;
       否则              → empty。
     这样「场次接口挂了但路线票还在」不会变成一片空白 —— 那是最容易被读成「我的票没了」的假象。 */

  /* 三路的票排成一列。刚走完、护照交过来的那条线路:服务端还没记上也写「查看记录」,不倒回「开始游戏」 */
  _ticketsOf(topic, activity, seat) {
    const topics = ((topic || {}).list || []).map(function (item) {
      const t = item.cmsTopic || {};
      return Object.assign({}, item, {
        kind: 'topic',
        wKey: 'topic-' + item.id,
        wTitle: t.name || '—',
        // 1.06 安卓走查:一城一张圣诞颂歌票,几张卡面一模一样 —— 卡面类型行带上城市(取主题副标题第一段)
        wImg: ticketCover(t), wType: Number(t.productType) === 2 ? '自由探索' : ((xmasGate.isCarol(t.id || item.ownerId) && String(t.subtitle || '').split(' · ')[0]) ? String(t.subtitle).split(' · ')[0] + ' · 城市定向' : '城市定向'), wColor: Number(t.productType) === 2 ? '#7CF0A0' : '#E8C66A', wUntil: item.usableUntil !== undefined ? (item.usableUntil || '') : (item.expiresAt || t.endDate || ''), // ds-ok v13 类型色;F13 到期口径以服务端 usableUntil 为准
      });
    });
    const activities = ((activity || {}).list || []).map(function (item) {
      const a = item.cmsActivity || {};
      return Object.assign({}, item, {
        kind: 'activity',
        wKey: 'activity-' + item.id,
        wTitle: a.name || '—',
        wImg: ticketCover(a), // 第十二轮 k8 F13:没封面就不出图,不拿通用路线示意图(假路线 + 灰条)充数
        wType: '场次', wColor: '#E8B86B', wUntil: item.usableUntil !== undefined ? (item.usableUntil || '') : (a.endTime || a.endDate || ''), wProgress: exploreProgressOf(item), wNoGame: !activityHasGame(item.cmsActivity), // ds-ok v13 卡角色;k2 j1 N1 没有游戏的票直接出码
      });
    });
    const seats = ((seat || {}).list || []).filter(s => s && s.invitationId && s.ownerId).map(function (s) {
      const act = Number(s.ownerType) === 2;
      return {
        id: 'seat-' + s.invitationId, kind: act ? 'activity' : 'topic', wSeat: true,
        registrationStatus: 2, paymentStatus: 2, ownerId: s.ownerId, topicId: s.topicId, topicCompleted: s.topicCompleted === true, clearState: s.clearState,   // 老服务器没有后两格:照旧不写
        cmsTopic: act ? null : { id: s.ownerId, name: s.topicName || '', imgUrl: s.topicCover || '', diceOn: s.diceOn === true, lookJson: s.lookJson || '' },
        cmsActivity: act ? { id: s.ownerId } : null,
        wKey: 'seat-' + s.invitationId, wTitle: s.topicName || '—', wImg: s.topicCover || '',
        wType: s.type || '同伴席位', wColor: '#5AA9FF', wUntil: s.usableUntil || '' // ds-ok v13 类型色(同城市定向)
      };
    });
    const seen = new Set();
    const all = topics.concat(activities).concat(seats).filter(item => {
      const id = exactRegistrationId(item.id);
      if (!id) return true;
      if (seen.has(id)) return false;
      seen.add(id); return true;
    }).map(item => { const at = picOf(item.wImg); return at === item.wImg ? item : Object.assign({}, item, { wImg: at }); }).map(item => {
      if (this._explicitFocus && this._focusId && exactRegistrationId(item.id) === this._focusId && !matches(item, this._won)) {
        this._won = { wKey: item.wKey, route: routeOf(item) };
      }
      const won = this._won;
      if (!matches(item, won)) return item;
      const more = {};
      if (item.topicCompleted === true || item.clearState === 'CLEARED') won.over = true;
      if (won.over) Object.assign(more, { topicCompleted: true, clearState: item.clearState === 'NONE' ? 'NONE' : 'CLEARED' });
      if (won.as && won.as.wKey === item.wKey) more.wType = won.as.type;
      if (!item.wImg && won.img) more.wImg = won.img;   // 真的那条没带封面:接着用交过来的,不变成灰票
      return Object.assign({}, item, more);
    }).map(walletCard);
    // F13(OR-011 / OR-012=B):一个列表 —— 可用的在前(快过期的先),即将开始的置灰排后;已通关/未通关是标签不是筛选;过期票不进票夹
    return walletOrder(all.filter(usableTicket));
  },

  rebuildTicketList() {
    const hold = this._hand;
    if (hold && hold.show) {
      if (!this._handOver(this._ticketsOf(this._topic, this._activity, this._seat && this._seat.read ? this._seat : null))) { if ((this._topic || {}).login || (this._activity || {}).login) this._waitLogin(); return; }
      hold.show = null;
    }
    const topic = this._branch('_topic'), activity = this._branch('_activity'), list = this._ticketsOf(topic, activity, this._branch('_seat'));
    if (hold && hold.to && !list.some(t => t.wKey === hold.wKey && t.wKey !== hold.to)) hold.wKey = hold.to;
    const ts = topic.state;
    const as = activity.state;
    let state;
    if (this._hand && list.length) state = 'ready';
    else if (ts === 'loading' && as === 'loading') state = 'loading';
    else if (ts === 'error' && as === 'error') state = 'error';
    else if (list.length > 0) state = 'ready';
    else if (ts === 'loading' || as === 'loading') state = 'loading';
    else if (ts === 'error' || as === 'error') state = 'error';
    else state = 'empty';
    // PR10 F-W1-12:读失败是因为未登录(无会话 / 401)⇒ 登录引导,不是留白的加载失败
    if (state === 'error' && ((this._topic || {}).login || (this._activity || {}).login)) state = 'login';
    // 1.06(业主录屏:进票夹先闪「登录后查看票夹」两秒再出票):登录还在途时继续显示加载,不出登录引导
    if (state === 'login') { try { if (app._sessionManager && app._sessionManager.isLoggingIn()) { state = 'loading'; this._waitLogin(); } } catch (e) { /* 取不到按原样 */ } }
    const previous = (this.data.ticketList || [])[this.data.currentSwiperTicket];
    const pin = this._pin;
    const want = !pin && this._wantTopicId && ts !== 'loading' ? topicTicketIndex(list, this._wantTopicId, this._wantRegId) : -2;
    if (want > -2 || pin) this._wantTopicId = this._wantRegId = '';
    if (want === -1 && state === 'ready' && !this._arrive) toast('票夹里没有这条路线的票');
    const handKey = hold && (hold.to || hold.go && hold.wKey);
    if (hold) { hold.to = ''; hold.go = false; }
    let currentIndex = pin ? list.findIndex(t => matches(t, pin)) : handKey ? list.findIndex(t => t.wKey === handKey) : want;
    if (!pin && currentIndex < 0 && previous) currentIndex = list.findIndex(t => t.wKey === previous.wKey);
    const cards = list.map(ticketView);
    if (pin && currentIndex < 0) {
      // 同线路的另一张票不能接替原票。重取期间只留锁定的原卡面，不能进场、翻码或进入队伍。
      const branch = this[pin.key] || {};
      const pending = pin.key === '_seat' ? !branch.read && !branch.miss : branch.state === 'loading' || branch.more;
      const waiting = hold && (this._topic.state === 'loading' || this._activity.state === 'loading' || this._seat && !this._seat.read && !this._seat.miss);
      const conflict = t => !pin.route || routeOf(t) === pin.route || t.wKey === pin.wKey;
      if (matches(previous, pin) && (pending || waiting || cards.some(conflict))) {
        const duplicate = cards.findIndex(t => t.wKey === pin.wKey);
        if (duplicate >= 0) cards.splice(duplicate, 1);
        cards.unshift({ ...previous, wLocked: true, wEnter: '', wSoft: '' });
        currentIndex = 0;
        if (state !== 'login') state = 'ready';
      } else if (cards.some(conflict) || pending) {
        currentIndex = cards.findIndex(t => !conflict(t));
        if (currentIndex < 0) {
          cards.length = 0;
          if (state !== 'login') state = pending ? 'loading' : 'error';
        }
      }
    }
    currentIndex = Math.max(0, currentIndex);
    const cur = cards[currentIndex] || {};
    if (pin && (cur.wLocked || previous && cur.wKey !== previous.wKey)) {
      this._clearQrTimer(); this._qrFor = ''; this._qrToken = (this._qrToken || 0) + 1;
      this.setData({ flipped: false, qrState: 'idle', qrUrl: '', currentTeam: null });
    }
    this.setData({
      ticketList: cards,
      currentSwiperTicket: currentIndex,
      // (原 topicBg 字段已退役,见 data 注释)
      walletState: state,
      walletErrorMsg: (this._topic || {}).err || (this._activity || {}).err || (pin && state === 'error' ? '未定位到原报名凭证，请返回参与记录确认或重试' : ''),
    });
    if (this._enter && this._enter.check) this._enter.check();
    this._gateTick(list.some(x => x.wGate));
    if (state === 'ready') this._prefetchPlay(list);   // 1.06:票夹一就绪就预取圣诞开场片与游玩分包,点「开始游戏」立刻有画面、进游玩页不再黑屏转圈
    this._bgTo(cur.wImg); // 卡位由 deck.wxs 跟着 currentSwiperTicket / 票数落位(入场途中重排也一样),这里不再排位
    this._showQrIfNoGame(); this._glassSync(); if (this._focusId) this._tryFocusTicket(); if (state === 'ready' && this._arrive) { this._arrive = false; this._entered = true; this._playArrive(); } else if (state === 'ready' && !this._entered) { this._entered = true; this._playEnter(false); } else if (state === 'ready' && this._entered) this._deckNudge();
  },

  /* 点开一张票。两种票的落点不同,由 kind 分流 —— 这就是合并列表之后
     唯一还需要区分两类票的地方。 */
  goTicket(e) {
    this._picOff(true);
    const ds = e.currentTarget.dataset;
    const item = (this.data.ticketList || [])[ds.index];
    if (!item || this.data.entering || item.wLocked) return; // F13:即将开始 / 退款中的票不能点
    if (item.wGate) { toast(xmasGate.OPEN_DAY + '开放，到时这里就能开始'); return; }
    const kind = item.kind === 'activity' ? 'activity' : 'topic';
    if ((item.wEnter || item.wSoft) && ds.go && typeof setTimeout === 'function') { this._enterGo(item, kind); return; } // 开了掷骰的主题走进场;没开的照旧往下
    if (ds.go && kind === 'topic' && !this._navigating && wx.getAccountInfoSync && !xmasGate.isCarol(item.ownerId)) require('../../utils/first-open.js').start('wallet');
    // 2026-10-28「开始游戏」(data-go):按钮填满 → 票卡往前冲出 → 黑色铺满,再进游戏;减动效直接进
    if (!ds.go || this.data.reduced || typeof setTimeout !== 'function') { this._openTicket(item, kind); return; }
    if (this._navigating) return;
    const target = this._ticketTarget(item, kind);
    if (target.msg) { toast(target.msg); return; }
    if (!target.url) return;
    if (item.wCarol && Number(item.registrationStatus) === 2) {
      this._carolTicket = item;
      this.setData({ flipped: false, entering: true, carolStage: 1, skyReady: false, skyPaused: false,
        skyMuted: !soundPrefs.read(this._walletOwner).voiceOn });
      this._glassFlip();
      this._skyWatch();
      return;
    }
    this.setData({ flipped: false, entering: true }); this._glassFlip();
    this._goTimer = setTimeout(() => {
      if (this._unloaded) return;
      this._openTicket(item, kind);
      this._goTimer = setTimeout(() => { if (!this._unloaded) this.setData({ entering: false }); }, 400);
    }, 900);
  },

  /** 1.06(业主 12-17 录屏:点「开始游戏」没反应、片后黑屏「正在加载」7 秒):开场片下到本机,游玩 / 玩法分包提前下载 */
  _prefetchPlay(list) {
    const dice = (list || []).some((x) => ((x && x.cmsTopic) || {}).diceOn === true);
    if (!this._playPre && typeof require.async === 'function') {
      this._playPre = true;   // 小程序没有 wx.loadSubpackage;require.async 分包里任一文件即触发整个分包下载
      require.async('../../pages/play/utils/reading-motion.js').catch(() => {});
      require.async('../../pages/playkit/utils/reading-motion.js').catch(() => {});
    }
    // 有开了掷骰的票才取骰子的分包(约 1.6 MB,preloadRule 放不下;wx.preDownloadSubpackage 在小程序里只管 worker 分包)
    if (!this._dicePre && typeof require.async === 'function' && dice) {
      this._dicePre = true;
      require.async('../../pages/playrun/entry.js').catch(() => {});   // 没取到不要紧,进了游戏还会再取
    }
    const t = (list || []).find((x) => x && x.wCarol);
    if (!t || this._skyFetch || typeof wx.downloadFile !== 'function') return;
    const url = t.wCarol + 'opening-v2.mp4';
    this._skyFetch = url;
    wx.downloadFile({ url, success: (r) => { if (!this._unloaded && r && r.statusCode === 200 && r.tempFilePath) this.setData({ skyLocal: r.tempFilePath }); }, fail: () => { this._skyFetch = ''; } });
  },

  /* 1.05 carol-taps A13:片子还没起来(弱网)时 5 秒就进游戏,暂停键要等片子起来才出,不会清掉这个计时 */
  _skyWatch() {
    clearTimeout(this._goTimer);
    if (!this.data.skyPaused || !this.data.skyReady) this._goTimer = setTimeout(() => this.finishCarol(), this.data.skyReady ? 12000 : 5000);
  },
  onSkyTime(e) {
    if (!this._carolTicket || this.data.skyPaused) return;
    const t = e.detail.currentTime;
    const stage = t >= 4.1 ? 3 : t >= 3 ? 2 : 1;
    if (!this.data.skyReady || stage !== this.data.carolStage) this.setData({ skyReady: true, carolStage: stage });
    this._skyWatch();
  },
  toggleCarol(e) {
    if (!this._carolTicket || !this.data.skyReady) return;
    const paused = e.type === 'pause' || !this.data.skyPaused;
    this.setData({ skyPaused: paused });
    this._skyWatch();
    if (e.type !== 'pause') wx.createVideoContext('skyFilm', this)[paused ? 'pause' : 'play']();
  },
  finishCarol(e) {
    const item = this._carolTicket;
    if (!item || this._unloaded) return;
    this._carolTicket = null;
    clearTimeout(this._goTimer);
    this.setData({ carolStage: 4 }, () => {
      if (!this.data.entering || this._unloaded || this._walletOwner !== walletOwner()) return;
      this._playedIntro = !!e && e.type === 'ended' && !this.data.skyMuted;
      this._openTicket(item, 'topic');
      // 1.06(业主录屏:片子放完先闪回票夹再进游戏):黑幕留到游玩页真正盖上来(onHide / 回来时 onShow 复位);进不去 4 秒兜底收回
      this._goTimer = setTimeout(() => {
        if (!this._unloaded && !this._hidden) this.setData({ entering: false, carolStage: 0 });
      }, 4000);
    });
  },

  /* 2026-10-28 业主:点卡片 = 翻到背面看入场码,再点翻回。点露出的邻卡 = 把它换到中间(deck.wxs 弹过去再回调 onDeckIndex);
     刚换完票的那一下 tap 不算点(拖动 / 弹簧尾巴上落下的手指)。 */
  // 第十二轮 k2(j1 N1):没有游戏的票,票面就是入场码 —— 落到它时直接翻到码面,不需要玩家先猜「点一下」
  _showQrIfNoGame() {
    const item = (this.data.ticketList || [])[this.data.currentSwiperTicket];
    if (!item || !item.wNoGame || item.wLocked || this.data.flipped) return;
    this.setData({ flipped: true }); this._glassFlip();
    if (String(item.id) !== this._qrFor || !(this._qrExpiresAt > Date.now() + QR_REFRESH_LEAD_MS)) this._loadQr(item);
  },
  _stopCover() {
    if (this._coverOff) this._coverOff();
    this._coverOff = null;
    this._checkCover();
  },
  _coverCard() {
    const d = this.data;
    if (this._hidden || this._unloaded || this._walletOwner !== walletOwner() ||
        d.walletState !== 'ready' || (d.focusState && d.focusState !== 'ready')) return;
    return d.ticketList[d.currentSwiperTicket];
  },
  _checkCover(cancel) {
    const a = this._coverRetry;
    if (!a) return;
    const t = this._coverCard();
    if (!cancel && t && t.wKey === a.key && t.wImg === a.src && this._glass === a.deck) return true;
    this._coverRetry = null;
    if (!a.deck && !this._unloaded) { this._imgTry[a.key] = 4; this.setData({ ['imgBad.' + a.key]: true }); } // 取消不消耗机会
  },
  _finishCover(a) {
    if (this._coverRetry !== a || !this._checkCover()) return false;
    this._coverRetry = null;
    return true;
  },
  _retryCover() {
    const t = this._coverCard();
    if (!t || !t.wImg || this._checkCover()) return;
    const a = { key: t.wKey, src: t.wImg, deck: this._glass };
    if (a.deck) {
      this._coverRetry = a;
      if (!a.deck.retryCover(t, () => this._finishCover(a))) this._coverRetry = null;
    } else if (!this.data.glassWant && this.data.imgBad[a.key] && this._imgTry && this._imgTry[a.key] === 4) {
      this._coverRetry = a;
      this._imgTry[a.key] = 'online';
      a.id = this._coverSeq = (this._coverSeq || 0) + 1;
      this.setData({ ['coverAttempt.' + a.key]: a.id, ['imgBad.' + a.key]: false });
    }
  },
  _coverEventKey(e) {
    const k = imgFade.fadeKey(e);
    if (!k || this._unloaded || this.data.imgBad[k]) return;
    if (this._imgTry && this._imgTry[k] === 'online') {
      // 补取编号只挂在正面，镜面和上次挂载的回调都不能结算这次补取。
      const a = this._coverRetry, ds = e.currentTarget.dataset;
      if (!a || a.deck || a.key !== k || a.id !== Number(ds.coverId) || a.src !== ds.coverSrc || !this._finishCover(a)) return;
    }
    return k;
  },
  onCoverLoad(e) { if (this._coverEventKey(e)) this.onImgFadeLoad(e); },
  onImgFadeLoad(e) { imgFade.onImgFadeLoad.call(this, e) },
  // z25 冒牌货:封面图加载失败时卡面原来停在黑色占位,改落票夹插画(与没封面同一张)
  onCardImgErr(e) { const k = this._coverEventKey(e); if (!k) return; this.setData({ ['imgBad.' + k]: true });
    const n = (this._imgTry = this._imgTry || {})[k] || 0;
    if (n === 'online') { this._imgTry[k] = 4; return; } // 本次不再试，下一次断网恢复再补
    this._imgTry[k] = n + 1; // 第四次失败才算耗尽，不能抢在 8 秒重试之前
    if (n < 3) setTimeout(() => { if (!this._unloaded) this.setData({ ['imgBad.' + k]: false }); }, [1000, 3000, 8000][n]);
  },

  onCardTap(e) {
    if (this.data.entering || Date.now() - (this._deckAt || 0) < DECK_TAP_QUIET_MS) return;
    const index = Number(e.currentTarget.dataset.index);
    if (index !== this.data.currentSwiperTicket) {
      if (!this.data.flipped && index >= 0 && index < (this.data.ticketList || []).length) this._deckSend('go', index);
      return;
    }
    if (((this.data.ticketList || [])[index] || {}).wLocked) return; // F13:置灰的票不翻面、不出码
    if (((this.data.ticketList || [])[index] || {}).wSeat) return; // DEC-F12 B:同伴席位的入场码属于购票人原单,这里不出
    const flipped = !this.data.flipped;
    this.setData({ flipped }); this._glassFlip();
    const item = (this.data.ticketList || [])[index];
    if (!flipped || !item || item.topicCompleted === true) return;
    if (String(item.id) !== this._qrFor || !(this._qrExpiresAt > Date.now() + QR_REFRESH_LEAD_MS)) this._loadQr(item);
    else if (!this._qrTimer) this._scheduleQrRefresh(item, this._qrExpiresAt - Date.now() - QR_REFRESH_LEAD_MS);
  },
  retryQr() {
    const item = (this.data.ticketList || [])[this.data.currentSwiperTicket];
    if (item && !item.wLocked) this._loadQr(item);
  },
  // V-02:动态码到期前在后台静默续签，不给玩家显示倒计时；续签期间旧码照常出示，真过期了才落错误态。
  _loadQr(item, silent) {
    const registrationId = exactRegistrationId(item.id);
    const token = this._qrToken = (this._qrToken || 0) + 1;
    this._clearQrTimer();
    if (!silent) this._qrFor = '';
    if (!registrationId) { this.setData({ qrState: 'error', qrUrl: '' }); return; }
    if (!silent) this.setData({ qrState: 'loading', qrUrl: '' });
    // 静默续签失败而旧码还没到期:旧码继续出示,稍后再续
    const keepOld = () => {
      if (!(silent && this._qrExpiresAt > Date.now() + QR_RETRY_MS)) return false;
      this._scheduleQrRefresh(item, QR_RETRY_MS); return true;
    };
    app.sendRequest({
      url: '/api/verify/dyncode/issue', method: 'POST', data: { registrationId }, hideLoading: true, silentError: true,
      success: (res) => {
        if (this._unloaded || token !== this._qrToken) return;
        const payload = res && (res.code === 200 || res.code === '200') && res.data;
        const raw = payload && payload.expiresAt;
        const expiresAt = typeof raw === 'number' && Number.isFinite(raw) ? (raw < 100000000000 ? raw * 1000 : raw) : 0;
        if (!payload || !payload.qrcodeUrl || !(expiresAt > Date.now())) {
          if (!keepOld()) { this._qrFor = ''; this.setData({ qrState: 'error', qrUrl: '' }); }
          return;
        }
        this._qrFor = registrationId; this._qrExpiresAt = expiresAt;
        this.setData({ qrState: 'ready', qrUrl: payload.qrcodeUrl });
        this._scheduleQrRefresh(item, Math.max(QR_MIN_REFRESH_MS, expiresAt - Date.now() - QR_REFRESH_LEAD_MS));
      },
      fail: () => { if (this._unloaded || token !== this._qrToken || keepOld()) return; this._qrFor = ''; this.setData({ qrState: 'error', qrUrl: '' }); },
      successStatusAbnormal: () => { if (this._unloaded || token !== this._qrToken || keepOld()) return; this._qrFor = ''; this.setData({ qrState: 'error', qrUrl: '' }); },
    });
  },
  _scheduleQrRefresh(item, delay) {
    this._clearQrTimer();
    this._qrTimer = setTimeout(() => {
      this._qrTimer = null;
      if (this._unloaded || !this.data.flipped) return;
      this._loadQr(item, true);
    }, delay);
  },
  _clearQrTimer() { if (this._qrTimer) { clearTimeout(this._qrTimer); this._qrTimer = null; } },

  /** 1.06:登录已在途(不是我们发起的)时等它落地再重拉,不自己触发登录(游客不静默登录) */
  _waitLogin(n) {
    n = n || 0;
    if (this._loginWaitT || this._unloaded) return;
    this._loginWaitT = setTimeout(() => {
      this._loginWaitT = null;
      if (this._unloaded) return;
      let busy = false;
      try { busy = !!(app._sessionManager && app._sessionManager.isLoggingIn()); } catch (e) { busy = false; }
      if (busy && n < 40) { this._waitLogin(n + 1); return; }
      this.retryWallet();
    }, 500);
  },

  /* 重试。哪条支线错了就重拉哪条;两条都错就都拉。 */
  retryWallet() {
    const pin = this._pin;
    const retry = pin && !this._unloaded && !this._refreshOnShow && this._walletOwner === walletOwner();
    const missing = retry && !(this.data.ticketList || []).some(t => matches(t, pin) && !t.wLocked);
    if ((this._topic || {}).state === 'error' || missing && pin.key === '_topic') this.retryTopic();
    if ((this._activity || {}).state === 'error' || missing && pin.key === '_activity') this.retryActivity();
    if (retry && pin.key === '_seat' && (this._seat.miss || missing && this._seat.read)) this.getSeatTickets();
  },

  /* 登录引导「登录」:重登成功后重拉失败的支线 */
  loginWallet() {
    retryLogin(this, app, this.retryWallet);
  },

  /* 我的队伍。票夹一次拉全量,再按 ownerType:ownerId 落到具体那张票上 ——
     每张票各发一次请求会把一屏刷成 N 个请求。
     silentError:队伍拉不到只是这一行不出,不该拿一个全局 toast 盖在票夹上说「出错了」。 */
  loadMyTeams() {
    const that = this;
    const owner = walletOwner();
    const requestSeq = this._teamsRequestSeq = (this._teamsRequestSeq || 0) + 1;
    app.sendRequest({
      url: '/api/team/my', method: 'POST', hideLoading: true, silentError: true,
      data: {},
      success(res) {
        if (that._unloaded || that._refreshOnShow || owner !== walletOwner() || requestSeq !== that._teamsRequestSeq) return;
        const rows = res && res.code == '200' && Array.isArray(res.data) ? res.data : null;
        if (!rows) return;            // 读不到 ≠ 没有队伍,保持这一行不出,不写一个空态
        const index = {};
        for (let i = 0; i < rows.length; i++) {
          const t = rows[i];
          if (!t || !t.id || !t.ownerId) continue;
          // 已结束 / 已解散的队伍不给入口:点进去只会看到一个死队伍
          if (Number(t.status) === 3 || Number(t.status) === 4) continue;
          index[Number(t.ownerType) + ':' + Number(t.ownerId)] = {
            id: t.id,
            title: String(t.title || '').trim(),
            joinedCount: t.joinedCount == null ? null : Number(t.joinedCount),
            maxMembers: t.maxMembers == null ? null : Number(t.maxMembers),
          };
        }
        that._myTeams = index;
        that.syncCurrentTeam();
      },
    });
  },

  /* 票 → 队伍。ownerType 1=路线票 / 2=场次票,取 id 的口径与 _openTicket 同源。 */
  teamOf(item, kind) {
    if (!item) return null;
    const ownerId = kind === 'activity'
      ? ((item.cmsActivity && item.cmsActivity.id) || item.ownerId)
      : ((item.cmsTopic && item.cmsTopic.id) || item.ownerId);
    if (!ownerId) return null;
    return (this._myTeams || {})[(kind === 'activity' ? 2 : 1) + ':' + Number(ownerId)] || null;
  },

  /* 队伍列表比票列表晚到时,把当前那张票的队伍补上 */
  syncCurrentTeam() {
    const item = (this.data.ticketList || [])[this.data.currentSwiperTicket];
    if (!item || item.wLocked) { this.setData({ currentTeam: null }); return; }
    this.setData({ currentTeam: this.teamOf(item, item.kind === 'activity' ? 'activity' : 'topic') });
  },

  goMyTeam() {
    const team = this.data.currentTeam;
    if (!team || !team.id) return;
    wx.navigateTo({ url: '/pages/team/detail/index?teamId=' + team.id });
  },

  // 主题swiper切换
  // 活动swiper切换


  /* DEC-F12 B:同伴按手机号转赠的席位 —— 先按账号已验证手机号静默领取(幂等),再读本人已领席位并进同一副牌。
     只读服务端事实:原单退款即从列表消失;卡上不出入场码(码属于购票人的原单)。读失败只是不出这几张。 */
  getSeatTickets: function () {
    const that = this;
    const owner = walletOwner();
    const seq = that._seatRequestSeq = (that._seatRequestSeq || 0) + 1;
    const stale = () => that._unloaded || owner !== walletOwner() || seq !== that._seatRequestSeq;
    if (!that._seat || that._seat.owner !== owner) that._seat = { list: [], owner }; that._seat.read = that._seat.miss = false; // 换账号 / 退出:上一账号的同伴席位不留
    const read = () => {
      if (stale()) return;
      app.sendRequest({ url: '/api/play/seat-invitations/mine', method: 'GET', hideLoading: true, autoErrorToast: false,
        success: function (res) {
          if (stale()) return;
          if (!(res && res.code == '200' && Array.isArray(res.data))) { that._seat.miss = true; if (that._hand) that.rebuildTicketList(); return; }
          that._seat = { list: res.data, owner, read: true };
          that.rebuildTicketList();
        },
        // 读不到只是同伴卡这次不出(两类票照常),下次打开票夹重读;不弹全局提示盖在票夹上
        fail: function () { if (stale()) return; that._seat = that._seat || { list: [], owner }; that._seat.miss = true; if (that._hand) that.rebuildTicketList(); } });
    };
    if (!app.getUserID || !app.getUserID()) return;
    app.sendRequest({ url: '/api/play/seat-invitations/claim-phone', method: 'POST', header: { 'content-type': 'application/json' }, data: {},
      hideLoading: true, autoErrorToast: false, success: read, fail: read }); // 领取失败也照读已领的,不挡票夹
  },

  getTopicList: function (pageNo) {
    var that = this;
    const owner = walletOwner();
    const page = pageNo > 1 ? pageNo : 1;
    const requestSeq = that._topicRequestSeq = (that._topicRequestSeq || 0) + 1;
    if (page === 1) {
      that._topic = { list: (that._topic && that._topic.list) || [], state: 'loading', err: '' };
      that.rebuildTicketList();
    }
    app.sendRequest({
      hideLoading: true,
      autoErrorToast: false,   // 两路都失败 = walletState error → auto-back 半屏;只挂一路时另一路的票照常显示(F-R2U-01)
      url: '/api/registration/list',
      method: "POST",
      data: {
        owner_type: 1,
        pageNum: page,
        pageSize: app.getPageSize(),
      },
      success: function (res) {
        if (that._unloaded || that._refreshOnShow || owner !== walletOwner() || requestSeq !== that._topicRequestSeq) return;
        const payload = res && res.data;
        if (!(res && res.code == "200" && payload && Array.isArray(payload.rows))) {
          that._topic = { list: that._topic.list, state: 'error',
            err: app.getRequestErrorMessage(res, '路线票加载失败') };
          that.rebuildTicketList();
          return;
        }
        const nextTopicList = page === 1 ? payload.rows : that._topic.list.concat(payload.rows);
        that._topic = { list: nextTopicList, state: nextTopicList.length > 0 ? 'ready' : 'empty', err: '' };
        // L09-004:接口按页给全部报名(含过期 / 退款 / 未付),可用票在前端筛 ⇒ 只读第 1 页会漏掉老的可用票。
        // 同一序号内把剩下的页读完:本页读满且 total 说还有才续读,封顶 WALLET_MAX_PAGES 页(不单凭 total)。
        const more = payload.rows.length >= app.getPageSize() && page < WALLET_MAX_PAGES
          && app.getTotalPage(payload.total, app.getPageSize()) > page;
        that._topic.more = more;
        // 背景图跟着当前那张票走,由 rebuildTicketList 统一写(它知道现在停在哪一张)
        that.rebuildTicketList();
        that.syncCurrentTeam();
        if (that._focusId) that._tryFocusTicket();
        if (more) that.getTopicList(page + 1);
      },
      fail: function (err, statusCode) {
        if (that._unloaded || that._refreshOnShow || owner !== walletOwner() || requestSeq !== that._topicRequestSeq) return;
        // 原为空函数:请求失败被整个吞掉,列表停在 [] ⇒ 页面显示「还没有票!」= 错误伪装成空态
        that._topic = { list: that._topic.list, state: 'error',
          err: (err && err.errMsg) || '网络异常，请重试', login: isLoginRequired(app, err, statusCode) };
        that.rebuildTicketList();
      }
    })
  },

  // 错误态重试(cy-error 的 retry 事件)
  retryTopic() {
    this._topic = { list: [], state: 'loading', err: '' };
    this.getTopicList();
  },
  retryActivity() {
    this._activity = { list: [], state: 'loading', err: '' };
    this.getActivityList();
  },

  getActivityList: function (pageNo) {
    var that = this;
    const owner = walletOwner();
    const page = pageNo > 1 ? pageNo : 1;
    const requestSeq = that._activityRequestSeq = (that._activityRequestSeq || 0) + 1;
    if (page === 1) {
      that._activity = { list: (that._activity && that._activity.list) || [], state: 'loading', err: '' };
      that.rebuildTicketList();
    }
    app.sendRequest({
      hideLoading: true,
      autoErrorToast: false,   // 两路都失败 = walletState error → auto-back 半屏;只挂一路时另一路的票照常显示(F-R2U-01)
      url: '/api/registration/list',
      method: "POST",
      data: {
        owner_type: 2,
        pageNum: page,
        pageSize: app.getPageSize(),
      },
      success: function (res) {
        if (that._unloaded || that._refreshOnShow || owner !== walletOwner() || requestSeq !== that._activityRequestSeq) return;
        const payload = res && res.data;
        if (!(res && res.code == "200" && payload && Array.isArray(payload.rows))) {
          that._activity = { list: that._activity.list, state: 'error',
            err: app.getRequestErrorMessage(res, '活动票加载失败') };
          that.rebuildTicketList();
          return;
        }
        const nextActivityList = page === 1 ? payload.rows : that._activity.list.concat(payload.rows);
        that._activity = { list: nextActivityList,
          state: nextActivityList.length > 0 ? 'ready' : 'empty', err: '' };
        // L09-004:接口按页给全部报名(含过期 / 退款 / 未付),可用票在前端筛 ⇒ 只读第 1 页会漏掉老的可用票。
        // 同一序号内把剩下的页读完:本页读满且 total 说还有才续读,封顶 WALLET_MAX_PAGES 页(不单凭 total)。
        const more = payload.rows.length >= app.getPageSize() && page < WALLET_MAX_PAGES
          && app.getTotalPage(payload.total, app.getPageSize()) > page;
        that._activity.more = more;
        that.rebuildTicketList();
        that.syncCurrentTeam();
        if (that._focusId) that._tryFocusTicket();
        if (more) that.getActivityList(page + 1);
      },
      fail: function (err, statusCode) {
        if (that._unloaded || that._refreshOnShow || owner !== walletOwner() || requestSeq !== that._activityRequestSeq) return;
        // 原为空函数:请求失败被整个吞掉,列表停在 [] ⇒ 页面显示「还没有票!」= 错误伪装成空态
        that._activity = { list: that._activity.list, state: 'error',
          err: (err && err.errMsg) || '网络异常，请重试', login: isLoginRequired(app, err, statusCode) };
        that.rebuildTicketList();
      }
    })
  },

  /* ===== 票夹 peek 卡带 =====
     拖动 / 逐卡位姿 / 松手弹簧都在视图层 deck.wxs(只写 transform / opacity,拖动途中不 setData)。
     页面只做两件事:用 deckCmd 给视图层发指令(进场 / 左探 / 点邻卡),换票时收一次 onDeckIndex。 */
  _deckSend(kind, a, b) {
    this._deckSeq = (this._deckSeq || 0) + 1;
    this.setData({ deckCmd: kind + ',' + (a === undefined ? '' : a) + ',' + (b === undefined ? '' : b) + ',' + this._deckSeq });
    if (this._glass) this._glass.cmd(kind, a, b);
  },

  /* ===== 玻璃卡带(WebGL,glass-deck.js) =====
     第一次有票时挂上画布;图读完、第一格真的画好了才让它接管,在那之前摆着一张照它的样子排的卡(.wt,位置大小同一套数)。
     减动效、没有 WebGL、着色器编不过 ⇒ 不再尝试,留在 WXML 卡带。 */
  _glassSync() {
    if (this._unloaded) return;
    this._checkCover();
    if (this.data.reduced) { this._glassDown(); return; }
    const ready = this.data.walletState === 'ready' && (!this.data.focusState || this.data.focusState === 'ready') && (this.data.ticketList || []).length > 0;
    if (!ready) { if (this.data.glassOn) this.setData({ glassOn: false, glassAway: true, glassWait: true }); return; }
    if (this._glass) {
      this._glass.setCards(this.data.ticketList, this.data.currentSwiperTicket);
      this._glass.setFlipped(this.data.flipped, false);
      if (!this.data.glassOn) this._glassReveal(); else this._enterArm();
      return;
    }
    if (this._glassFailed || this.data.glassWant || typeof wx === 'undefined' || typeof wx.createSelectorQuery !== 'function' || typeof wx.createOffscreenCanvas !== 'function') return; // 卡面文字要离屏 2D 画布
    // 画布只占卡带那一条(卡上下各留约 40px:透镜把两侧的卡拉高,入场也要一点余量),标题 / 队伍行 / 开始游戏都在条外:
    // 开发者工具把 WebGL 画布当原生层画在最上面,条外的东西才不会被盖住
    let info = {};
    try { info = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync(); } catch (e) { info = {}; }
    const W = info.windowWidth || 375, H = info.windowHeight || 812, rpx = W / 750;
    const cardY = Math.max(H / 2 - 414 * rpx, 290 * rpx);
    this._glassScreen = { W, H, rpx, cardY, dpr: Math.min(info.pixelRatio || 2, 2) };
    this.setData({ glassWant: true, glassWait: true, glassAway: true, glassTop: cardY, glassBandTop: cardY - 40, glassBandH: 865 * rpx + 88 }, () => this._glassInit());
  },
  _glassInit() {
    let done = false;
    // 查询一直不回：和拿不到节点一样，退回 WXML 卡带。页面藏着时到点就再等一轮
    const late = () => {
      if (done || this._unloaded) return;
      if (this._hidden) { this._glassNodeTimer = setTimeout(late, GLASS_NODE_MS); return; }
      done = true; this._glassFail();
    };
    clearTimeout(this._glassNodeTimer);
    this._glassNodeTimer = setTimeout(late, GLASS_NODE_MS);
    wx.createSelectorQuery().in(this).select('#gdeck').fields({ node: true, size: true }).exec(res => {
      if (done) return;
      done = true; clearTimeout(this._glassNodeTimer);
      if (this._unloaded) return;
      if (this._hidden) { this._glassDeferred = true; return; }
      const box = res && res[0];
      const canvas = box && box.node;
      if (!canvas || !(box.width > 0)) { this._glassFail(); return; }
      const sc = this._glassScreen, W = box.width, H = box.height, dpr = sc.dpr, rpx = sc.rpx;
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      let gl = null;
      try { gl = canvas.getContext('webgl', { alpha: true, antialias: false, premultipliedAlpha: true }); } catch (e) { gl = null; }
      if (!gl) { this._glassFail(); return; }
      // 卡位与 .deck / .wc 同一套:屏宽 750rpx,卡 577×865 居中,顶 = max(50vh - 414rpx, 290rpx);这里换成条带内坐标
      const card = { x: 86.5 * rpx, y: sc.cardY - this.data.glassBandTop, w: 577 * rpx, h: 865 * rpx, r: 54 * rpx };
      try {
        this._glass = new GlassDeck({
          gl, width: W, height: H, dpr, card, gap: 24 * rpx, band: { top: this.data.glassBandTop, height: H, screen: sc.H },
          loadImage: (src, cb) => {
            const img = canvas.createImage();
            let open = true;
            const done = v => { if (!open) return; open = false; clearTimeout(late); cb(v); };
            const late = setTimeout(done, GLASS_IMG_MS, null); // 两个回调都不来按取图失败算，交给原有的重试
            img.onload = () => done(img); img.onerror = () => done(null); img.src = src;
          },
          makeCanvas: (w, h) => wx.createOffscreenCanvas({ type: '2d', width: w, height: h }),
          requestFrame: fn => canvas.requestAnimationFrame(fn),
          now: () => Date.now(),
          onIndex: i => this.onDeckIndex({ index: i }),
          onBg: (lo, hi, mix) => this._glassBg(lo, hi, mix),
          onTap: where => { if (where === 'center') this.onCardTap({ currentTarget: { dataset: { index: this.data.currentSwiperTicket } } }); }
        });
      } catch (e) { this._glassFail(); return; }
      this._glassSync();
    });
  },
  /* 背景两层:A = 手指左边那张的封面,B = 右边那张,B 的不透明度跟着拖动走 */
  _glassBg(lo, hi, mix) {
    const list = this.data.ticketList || [];
    const a = (list[lo] && list[lo].wImg) || '', b = (list[hi] && list[hi].wImg) || '';
    const m = a === b ? 0 : Math.round(mix * 100) / 100, d = this.data;   // 两张同一封面(圣诞票都是)不用渐变;没变就不过桥
    if (d.gbgA !== a || d.gbgB !== b || d.gbgMix !== m) this.setData({ gbgA: a, gbgB: b, gbgMix: m });
  },
  _glassReveal() {
    if (this._hidden || this._glassRevealing) return;
    const t0 = Date.now();
    const wait = () => {
      if (this._glassRevealing !== wait) return;
      if (this._unloaded || !this._glass) { this._glassRevealing = false; return; }
      const cur = (this.data.ticketList || [])[this.data.currentSwiperTicket] || {}, ms = Date.now() - t0;
      // 2026-12-14 业主:进票夹不能空等,封面最多等 0.6 秒,没到的先用底色;摆着的那张已经有图了就多等一会,别换成没图的
      if ((this._glass.pending > 0 || this._glass.drawn === false) && ms < (this.data.imgOn[cur.wKey] ? 3000 : 600)) { setTimeout(wait, 60); return; }
      this._glassRevealing = false;
      if (this.data.walletState === 'ready') {
        this.setData({ glassOn: true, glassAway: !!this.data.flipped, glassWait: !this.data.flipped }, () => this._drawOnScreen()); this._enterArm();
        if (this._glassWaitTimer) clearTimeout(this._glassWaitTimer);
        this._glassWaitTimer = setTimeout(() => { if (!this._unloaded && this.data.glassOn) this.setData({ glassWait: false }); }, 160);   // 画布盖上来那一下底下还垫着
      }
    };
    this._glassRevealing = wait;
    wait();
  },
  /* 护照回来的:画布是在屏外画的那一格,挪上屏以后没人动就一直停在那儿(真机上要划一下才出来)。挪上来再画一格 */
  _drawOnScreen() {
    if (!this._fromBook) return;
    setTimeout(() => { const g = this._glass; if (!this._unloaded && g && g.kick) g.kick(); }, 32);
  },
  _glassFail() {
    this._glassFailed = true;
    this._glassDown();
  },
  _glassDown() {
    this._glassDeferred = this._glassRevealing = false;
    if (this._glassNodeTimer) clearTimeout(this._glassNodeTimer);
    if (this._glass) { this._glass.destroy(); this._glass = null; }
    if (this.data.glassWant || this.data.glassOn) this.setData({ glassWant: false, glassWait: false, glassOn: false, glassAway: true });
  },
  /* 翻面:画布上的正面转到 90°(.18s)后把画布移出屏,下面的 WXML 背面接着转进来;翻回时画布立刻回位,正面等背面转走再转回 */
  _glassFlip() {
    if (!this._glass) return;
    const on = !!this.data.flipped, animate = !this.data.reduced;
    this._glass.setFlipped(on, animate);
    if (this._glassAwayTimer) { clearTimeout(this._glassAwayTimer); this._glassAwayTimer = null; }
    if (!on) { if (this.data.glassAway && this.data.glassOn) this.setData({ glassAway: false }); return; }
    if (!animate || typeof setTimeout !== 'function') { this.setData({ glassAway: true }); return; }
    this._glassAwayTimer = setTimeout(() => { this._glassAwayTimer = null; if (!this._unloaded && this.data.flipped) this.setData({ glassAway: true }); }, 180);
  },
  _glassPt(e) {
    const t = (e.touches && e.touches[0]) || (e.changedTouches && e.changedTouches[0]);
    return t ? { x: t.x !== undefined ? t.x : t.clientX, y: t.y !== undefined ? t.y : t.clientY } : null;
  },
  onGlassStart(e) { this._picOff(true); if (this._glass && e.touches && e.touches.length > 1) { this._glass.interrupt(); return; } const p = this._glassPt(e); if (p && this._glass && !this.data.entering) this._glass.touchStart(p.x, p.y, e.timeStamp); },
  onGlassMove(e) { const p = this._glassPt(e); if (p && this._glass) this._glass.touchMove(p.x, p.y, e.timeStamp); },
  onGlassEnd(e) { const p = this._glassPt(e); if (this._glass) this._glass.touchEnd(p ? p.x : 0, p ? p.y : 0, e.timeStamp, e.type === 'touchcancel'); },
  _bgTo(src) {
    if (!src || src === this.data.wbg[this.data.wbgOn]) return;
    const on = 1 - this.data.wbgOn;
    this.setData({ ['wbg[' + on + ']']: src, wbgOn: on });
  },

  /* ===== 进场(只有开了掷骰的主题) =====
     代码在 subpackagePass/enter/wallet.js,停着时备好,点「开始游戏」才演。没备好就停在票夹这一格等;画不了、减弱动态:拿票夹这张图盖着换页。哪条路都不盖黑。 */
  _enterArm() {
    const t = (this.data.ticketList || [])[this.data.currentSwiperTicket];
    // 倒放还在备图时换了票，停备并等原兜底撤图，不能用新票接着演。
    if (this._homeView && this.data.enterDim && !this.data.enterCut && !matches(t, this._homeView.target)) {
      if (!this._enter.busy) this._enter.off();
      return;
    }
    if (this._enter && this._enter.check) this._enter.check();   // 等着的时候换了票:放下来
    if (this.data.enterAgain && (!t || t.wKey !== this._enterKey)) this.setData({ enterAgain: false });
    if (t && t.wSoft && !this._enter && !this._softAsk && typeof require.async === 'function') { this._softAsk = true; this._enterLoad().then(() => this._enter && this._enter.peek && this._enter.peek(), () => { this._softAsk = false; }); } else if (t && t.wSoft && this._enter && this._enter.peek) this._enter.peek();   // 继续游戏、查看记录:换页那几句先取下来,点了不用现等
    if (!t || !t.wEnter || this.data.reduced || this._enterBad) { if (this._enter && !this._enter.busy) this._enter.off(); return; }
    if (this._enter) { this._enter.arm(); return; }
    if (this._enterAsk || typeof require.async !== 'function') return;
    this._enterAsk = true;
    const home = this._enterHome;
    this._enterLoad(home, t).then(() => {
      if (this._unloaded || this._hidden) return;
      this._enterArm();
    }).catch(() => { this._enterAsk = false; });
  },
  _enterLoad(home, ticket) {
    const get = () => require.async('../../subpackagePass/enter/wallet.js');   // 新装的手机第一次可能没取到,隔一秒自己再取一次
    return this._enter ? Promise.resolve() : get().catch(() => new Promise(f => setTimeout(f, 1000)).then(get)).then(m => {
      if (this._unloaded || this._enter) return;
      const now = (this.data.ticketList || [])[this.data.currentSwiperTicket];
      if (!home || home !== this._enterHome || this._hidden || !this.data.enterDim || this.data.enterCut ||
          !now || now.wLocked || now.wKey !== ticket.wKey || now.wEnter !== ticket.wEnter ||
          routeOf(now) !== routeOf(ticket) || this._walletOwner !== walletOwner()) {
        this._enter = m.create(this);
        return;
      }
      // home() 的兜底计时在分包内，off() 不会取消它。只让它操作本次返场。
      const view = this._homeView = Object.create(this);
      view.target = { wKey: now.wKey, route: routeOf(now) };
      for (const key of ['setData', '_enterLift', '_enterBar', '_enterDrop']) view[key] = this[key].bind(this);
      Object.defineProperty(view, '_enterBad', { get: () => this._enterBad, set: value => { this._enterBad = value; } });
      this._enter = m.create(view);
      this._enterHome = false;
      this._enter.home();
    });
  },
  _enterGo(item, kind) {
    if (this._navigating || this.data.enterDim || this._enterGoing || (this._enter && this._enter.busy)) return;
    const target = this._ticketTarget(item, kind);
    if (target.msg) { toast(target.msg); return; }
    if (!target.url) return;
    if (this.data.flipped) { this.setData({ flipped: false }); this._glassFlip(); }
    const clock = wx.getAccountInfoSync && require('../../utils/first-open.js').start('wallet');
    this._enterKey = item.wKey;
    const valid = () => {
      const t = (this.data.ticketList || [])[this.data.currentSwiperTicket];
      return !this._unloaded && !this._hidden && t && t.wKey === item.wKey && t.wGo === item.wGo
        && !t.wLocked && this._ticketTarget(t, kind).url === target.url;
    };
    const plain = () => { this._enterGoing = false; if (valid()) this._openTicket(item, kind); };
    const go = () => {
      this._enterGoing = false;
      if (!valid()) { this._enterDrop(); return; }
      if (clock) clock.mark('passReady');
      this._enter.go(target.url, plain);
    };
    if (this._enter) { go(); return; }
    if (typeof require.async !== 'function') { plain(); return; }
    const request = this._enterGoing = {};
    this._enterLift();   // 进场的分包还在路上:票先浮起来等
    const retry = () => { if (this._enterGoing === request) { this._enterGoing = false; this._enterDrop(true); } };
    const late = setTimeout(retry, 20000);
    this._enterLoad().then(() => { clearTimeout(late); if (this._enterGoing === request) go(); }, () => { clearTimeout(late); retry(); });
  },
  /* 点了、还在等:票浮起来轻轻上下(rise 一下子起来,然后 dn / up 来回),按钮换成一根走着的条。不等的时候这几样都不在页面上 */
  _enterLift() {
    if (this.data.enterWait && this.data.enterWait !== 'set') return;
    clearTimeout(this._liftTimer);
    const c = this._glass && !this._glass.dead && this.data.glassOn && this._glass.card, d = this.data;
    this.setData({ enterWait: 'rise', enterBar: 4, enterAgain: false, enterBox: c ? { x: c.x, y: c.y + d.glassBandTop, w: c.w, h: c.h } : null });
    const sway = (to) => { this._liftTimer = setTimeout(() => { if (this._unloaded || !this.data.enterWait) return; this.setData({ enterWait: to }); sway(to === 'dn' ? 'up' : 'dn'); }, to === 'dn' && this.data.enterWait === 'rise' ? 160 : 900); };
    sway('dn');
  },
  /* 条走到百分之几:只往前 */
  _enterBar(n) { if (this.data.enterWait && n > this.data.enterBar) this.setData({ enterBar: n }); },
  /* 往下一沉,落回原处。again:没等到,按钮写「再试一次」。落稳了才 then */
  _enterDrop(again) {
    clearTimeout(this._liftTimer);
    if (this._unloaded) return Promise.resolve();
    if (!this.data.enterWait) { if (again) this.setData({ enterAgain: true }); return Promise.resolve(); }
    this.setData({ enterWait: 'set', enterAgain: !!again });
    return new Promise(f => { this._liftTimer = setTimeout(() => { if (!this._unloaded) this.setData({ enterWait: '', enterBar: 0, enterBox: null }); f(); }, 240); });
  },
  _enterStop() {
    if (this._liftTimer) clearTimeout(this._liftTimer);
    this._enterGoing = false;
    if (this.data.enterWait && !this._unloaded) this.setData({ enterWait: '', enterBar: 0, enterBox: null });
    if (this._dimTimer) clearTimeout(this._dimTimer);
    this._enterHome = false;
    if (this._enter) this._enter.off();
    if (this._homeView) {
      this._homeView._unloaded = true;
      this._homeView = this._enter = null;
      this._enterAsk = this._softAsk = false;
    }
    if (this.data.enterDim && !this._unloaded) this.setData({ enterDim: false, enterCut: false });
  },
  onEnterTap(e) { const p = this._glassPt(e); if (p && this._enter) this._enter.tap(p.x, p.y); },
  onEnterMove(e) { const p = this._glassPt(e); if (p && this._enter) this._enter.drag(p.x, p.y); },
  onEnterUp(e) { if (this._enter) this._enter.lift(e.type === 'touchcancel'); },

  /* 进页:卡带从下面升上来;新卡到账(arrive):从右上方斜着落进来。减动效不播 */
  _playEnter(arrive) {
    const n = (this.data.ticketList || []).length;
    if (!n || this.data.reduced || readReducedMotion()) return;
    this._deckSend('enter', arrive ? 1 : 0, this._takeNudge() ? 1 : 0);
  },
  _playArrive() { this._playEnter(true); },
  /* 首次左探:2 张以上、没减动效、本机没探过 ⇒ 记下并只给一次 */
  _takeNudge() {
    if (this._nudged || this.data.reduced || readReducedMotion() || (this.data.ticketList || []).length < 2) return false;
    this._nudged = true;
    let seen = false;
    try { seen = !!wx.getStorageSync(DECK_NUDGE_KEY); } catch (e) { seen = false; }
    if (seen) return false;
    try { wx.setStorageSync(DECK_NUDGE_KEY, 1); } catch (e) { /* 写不进也只是下次再探一次 */ }
    return true;
  },
  /* 进场时只有一张票、第二路票单回来才凑够两张:那时再探 */
  _deckNudge() { if (this._takeNudge()) this._deckSend('nudge'); },

  /* deck.wxs 换票后回调一次(拖动翻过去 / 点邻卡):翻回正面、清入场码与续签计时、换背景、同步队伍行、轻震一下 */
  onDeckIndex(e) {
    const list = this.data.ticketList || [], n = list.length;
    const next = Number(e && e.index);
    if (!(next >= 0 && next < n) || next === this.data.currentSwiperTicket) return;
    this._checkCover(true);
    // 手选只改变定位目标，通关依据仍属于交接的票。
    const card = list[next];
    if (this._pin) this._pin = { key: card.wSeat ? '_seat' : '_' + card.kind, wKey: card.wKey, route: routeOf(card) };
    if (this._hand) { this._hand.show = null; this._hand.go = false; }
    this._wantTopicId = this._wantRegId = '';
    this._deckAt = Date.now();
    this._clearQrTimer(); this._qrFor = '';
    this.setData({ currentSwiperTicket: next, flipped: false, qrState: 'idle', qrUrl: '' }); this._glassFlip(); this._showQrIfNoGame();
    this._bgTo(list[next] && list[next].wImg);
    this.syncCurrentTeam(); this._enterArm();
    haptic({ type: 'light', reducedMotion: this.data.reduced });
  },
  /** c1-P2-11:「去找路线」回首页推荐区(本城路线目录是新页,待业主批准,见 docs/delivery/r17/L17.md) */
  goExplore() { wx.switchTab({ url: '/pages/index/index' }); },
})


/* 卡面文字:类型 · 剩几天(有到期日才写),状态不是待使用时写状态;tab 归类 */
/* L09-040:setData 不带整行报名(cmsTopic / cmsActivity 的介绍、章节、封面数组)。
   模板读 w* / topicCompleted;点票、入场码、队伍读 id、kind、状态、ownerId、席位。
   ownerId 与 _ticketTarget / teamOf 同一口径:cms*.id 优先,没有才用报名上的 ownerId。 */
function ticketView(item) {
  const nested = item.kind === 'activity' ? item.cmsActivity : item.cmsTopic;
  const ownerId = (nested && nested.id) || item.ownerId;
  const view = {
    id: item.id,
    kind: item.kind,
    wKey: item.wKey,
    wTitle: item.wTitle,
    wSub: item.wSub,
    wImg: item.wImg || '',
    wColor: item.wColor,
    wTag: item.wTag || '',
    wLocked: !!item.wLocked,
    wExpiry: item.wExpiry || '',
    wGo: item.wGo || '开始游戏',
    topicCompleted: item.topicCompleted === true,
    registrationStatus: item.registrationStatus,
    paymentStatus: item.paymentStatus,
  };
  if (ownerId) view.ownerId = ownerId;
  if (item.kind === 'topic' && xmasGate.isCarol(ownerId) && !view.topicCompleted) view.wCarol = xmasGate.MEDIA;
  if (item.kind === 'topic' && nested && nested.diceOn === true && !xmasGate.isCarol(ownerId) && !view.topicCompleted && view.wGo === '开始游戏' && Number(item.registrationStatus) !== 1) { view.wEnter = lookStyle(nested.lookJson); view.wLook = nested.lookJson || ''; } // 只有开了掷骰、还没开局的才带
  else if (item.kind === 'topic' && nested && nested.diceOn === true && !xmasGate.isCarol(ownerId) && Number(item.registrationStatus) === 2) view.wSoft = lookStyle(nested.lookJson); // 继续游戏、查看记录:不演,拿票夹这张图盖着换页,不走黑场
  if (item.wGate) { view.wGate = true; view.wGateText = item.wGateText || ''; } // 只有圣诞票开放前才带
  if (Object.prototype.hasOwnProperty.call(item, 'wNoGame')) view.wNoGame = item.wNoGame === true;
  if (item.wSeat) {
    view.wSeat = true;
    if (item.topicId) view.topicId = item.topicId;
  }
  return view;
}
/* 与订单详情一致：没有主封面时只取本票轮播图，不把整组图片传给卡面。 */
function ticketCover(source) {
  const main = typeof source.imgUrl === 'string' ? source.imgUrl.trim() : '';
  if (main) return main;
  let list = source.imgArr;
  if (typeof list === 'string') {
    if (list.trim().startsWith('[')) {
      try { list = JSON.parse(list); } catch (e) { return ''; }
    } else list = list.split(/[,;]/);
  }
  if (!Array.isArray(list)) return '';
  for (const value of list) {
    const src = typeof value === 'string' ? value.trim() : '';
    if (!src || /^(null|undefined)$/i.test(src)) continue;
    const url = app.getImgUrl(src);
    if (url) return url;
  }
  return '';
}
/* 护照先取到手机里的那张封面(playrun/story/wallet.js):同一个地址就用手机里那份,第一格就有图 */
function picOf(url) { const p = appGlobal.ticketPic; return p && url && p.url === url ? p.path : url; }
/* 外观:look_json 的 style;没配、读不懂是星尘(与 pages/play/utils/theme-look.js 同一口径) */
function lookStyle(json) {
  let style = '';
  try { style = String((JSON.parse(json || '{}') || {}).style || '').toUpperCase(); } catch (e) { style = ''; }
  return ['STARDUST', 'PAPER', 'SURVIVAL', 'CYBER'].indexOf(style) >= 0 ? style : 'STARDUST';
}
/* 主题票在票夹里的位置:票是 ownerType=1 的主题票,主题号取 cmsTopic.id,缺了才取 ownerId */
function topicTicketIndex(list, topicId, regId) {
  const want = String(topicId || '');
  if (!want) return -1;
  const exact = regId ? (list || []).findIndex(item => item && item.kind === 'topic' && String(item.id) === String(regId)) : -1;
  if (exact >= 0) return exact;
  return (list || []).findIndex(item => item && item.kind === 'topic'
    && String((item.cmsTopic && item.cmsTopic.id) || item.ownerId || '') === want);
}

function walletCard(item) {
  // 卡面「剩 N 天」与背面「N 天内过期」同一套自然日算法(原来卡面按 24 小时向上取整,同一张票两面差一天)
  const days = passDaysLeft(item.wUntil);
  const progress = item.wProgress ? ' · 已核销 ' + item.wProgress.redeemed + '/' + item.wProgress.required + ' 家' : '';
  // P-27:场次票卡面写「几点 · 在哪」,到期留在背面(wExpiry);读不到开场时间才回落「场次 · 剩几天」
  const session = item.kind === 'activity' ? sessionLine(item.cmsActivity) : '';
  const upcoming = item.usableState === 'UPCOMING';
  const refunding = refundingTicket(item);
  const head = upcoming ? item.wType : (session || (days === null ? item.wType : item.wType + (days === 0 ? ' · 今天过期' : ' · 剩 ' + days + ' 天')));
  // F12:亲子票卡面写「1 大 1 小同享」
  const party = item.party && Number(item.party.childCount) > 0 ? ' · ' + item.party.adultCount + ' 大 ' + item.party.childCount + ' 小同享' : '';
  // F13:标签 —— 即将开始写「M月D日开始」;退款中写「退款中」;可用的城市定向写「已通关 / 未通关」,其余不写
  const tag = upcoming ? startTag(item.usableFrom) : refunding ? '退款中'
    : item.clearState === 'CLEARED' ? '已通关' : item.clearState === 'NOT_CLEARED' ? '未通关'
    : !item.clearState && item.topicCompleted === true ? '已通关' : ''; // 旧响应没有 clearState 时按 topicCompleted 兜底
  // review-1221 P1-2:没通关、本机记得走过几站 → 「进行中 · 已走 N 站」,按钮写「继续游戏」
  const going = !upcoming && !refunding && item.kind === 'topic' && !item.topicCompleted && item.clearState !== 'CLEARED' && runDone(item.id);
  // 第十二轮 k4(j2 F-22):已通关的票不再出入场码,也不写「今天过期」
  // 业主 2026-12-13:圣诞颂歌票先卖,游戏到开放日才开 —— 票照常在票夹里,「开始游戏」置灰写倒计时
  if (Number(item.serverNow) > 0) clockSkew = Number(item.serverNow) - Date.now();
  const gate = item.kind === 'topic' && !upcoming && !refunding && xmasGate.closed((item.cmsTopic && item.cmsTopic.id) || item.ownerId, walletNow());
  return Object.assign(item, { wSub: head + progress + party, wTag: gate ? xmasGate.OPEN_DAY + '开始' : going ? '进行中 · 已走 ' + going + ' 站' : tag, wLocked: upcoming || refunding,
    wGo: item.topicCompleted === true ? '查看记录' : going ? '继续游戏' : '开始游戏',
    wGate: gate, wGateText: gate ? xmasGate.countdown(walletNow()) : '',
    wExpiry: item.topicCompleted === true || upcoming ? '' : passExpiryText(item.wUntil) });
}
/* review-1221 P1-2:游玩页按报名号记在本机的已走站数(pages/play/utils/run-progress.js 写,键同 KEY);读不到当 0 */
function runDone(id) {
  try { return Number((wx.getStorageSync('cy_run_progress') || {})[id]) || 0; } catch (e) { return 0; }
}
/* F13:服务端 usableFrom(yyyy-MM-dd HH:mm:ss,北京时间)→「M月D日开始」 */
function startTag(usableFrom) {
  const m = String(usableFrom || '').match(/^\d{4}-(\d{2})-(\d{2})/);
  return m ? Number(m[1]) + '月' + Number(m[2]) + '日开始' : '即将开始';
}
/* 退款在途(审核中 / 正在退款 / 人工售后):卡留在票夹里写「退款中」,不能点;钱已退回(payout 1/4)的不进票夹 */
function refundedTicket(item) {
  const r = item && item.refundApplication;
  return !!r && (Number(r.payoutStatus) === 1 || Number(r.payoutStatus) === 4);
}
function refundingTicket(item) {
  const r = item && item.refundApplication;
  if (item && item.manualRefundCaseStatus) return true;
  if (!r || refundedTicket(item)) return false;
  if (r.status !== undefined && r.status !== null && r.status !== '' && Number(r.status) === 2) return false; // 驳回:票照常可用
  return !(r.refundAmount !== undefined && r.refundAmount !== null && !(Number(r.refundAmount) > 0));
}
/* 场次开场时间(服务端 yyyy-MM-dd HH:mm:ss,北京时间)+ 地点;缺开场时间返回空串 */
function sessionLine(a) {
  const m = String((a && a.startDate) || '').match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/);
  if (!m) return '';
  const place = String((a && (a.addressName || a.address)) || '').trim();
  return Number(m[2]) + '月' + Number(m[3]) + '日 ' + m[4] + ':' + m[5] + (place ? ' · ' + place : '');
}
/* F13 能进票夹的票:已报名已付款、没退款、没过 usableUntil。
   已核销 / 已通关不再剔除 —— 我们不限游玩次数,通关是标签(OR-011);能不能再进游戏由 play 端 run 权限决定。
   过期判断用服务端 usableState(与订单详情「已过期，票夹不再显示」同一口径),旧响应没有时才按 wUntil 兜底。 */
function usableTicket(item) {
  if (Number(item.registrationStatus) !== 2 || Number(item.paymentStatus) !== 2 || refundedTicket(item)) return false;
  if (item.usableState) return item.usableState !== 'EXPIRED';
  const until = item.wUntil ? new Date(String(item.wUntil).replace(/-/g, '/')) : null;
  return !(until && !isNaN(until.getTime()) && until.getTime() < Date.now());
}
/* F13 排序:可用的在前,按 usableUntil 升序(快过期的在前,没有到期日的排可用组最后);即将开始的在后,按 usableFrom 升序 */
function walletOrder(list) {
  const ts = (v) => { const d = v ? new Date(String(v).replace(/-/g, '/')) : null; return d && !isNaN(d.getTime()) ? d.getTime() : Infinity; };
  return (list || []).map((item, i) => ({ item, i })).sort((a, b) => {
    const ua = a.item.usableState === 'UPCOMING' ? 1 : 0, ub = b.item.usableState === 'UPCOMING' ? 1 : 0;
    if (ua !== ub) return ua - ub;
    const ka = ua ? ts(a.item.usableFrom) : ts(a.item.wUntil), kb = ub ? ts(b.item.usableFrom) : ts(b.item.wUntil);
    return ka !== kb ? (ka < kb ? -1 : 1) : a.i - b.i;
  }).map(x => x.item);
}

if (typeof module !== 'undefined') module.exports = { topicTicketIndex, usableTicket, walletOrder, walletCard };
