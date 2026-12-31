const modal = require('../../utils/modal.js'); const pageMotion = require('../../utils/page-motion.js');
const cyLoading = require('../../utils/loading.js'); const imageUrl = require('../../utils/image-url.js'); const imgFade = require('../../utils/img-fade.js');
const cyToast = require('../../utils/toast.js'); function openAddress() { return require('../../utils/open-address.js') }
const { readPageStyle } = require('../../utils/font-scale.js');
const { toTimestamp } = require('../../utils/datetime');
const app = getApp();
const { applyTheme } = require('../../utils/theme.js');
const policy = require('../../utils/identity/identity-policy.js');
const roleGuard = require('../../utils/roleGuard.js');
const indexFormat = require('../../utils/index/index-format.js');
const { decorateFeedCards } = require('../../utils/index/feed-card.js');
const { buildHomeActionBanners } = require('../../utils/index/home-action-banner.js');
const heroConfig = require('../../utils/config.js');
const homeXmas = require('../../utils/index/home-xmas.js');
const { isCarol } = require('../../utils/xmas-gate.js');
const railSnap = require('../../utils/rail-snap.js'); // 2026-12-14 业主:横滑停手吸到首张卡的位置 // 2026-12-14 业主:底部主题 / 活动不放圣诞颂歌(它有自己的圣诞屏)

function envVersion() {
  try { return (wx.getAccountInfoSync().miniProgram || {}).envVersion || ''; } catch (e) { return ''; }
}
function todayKey() { const d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
// 开屏四条连放。2026-12-14 业主:每条要放完再换下一条 —— 以视频播完(ended)为准;读到时长后按「时长 + 2 秒」兜底(最多 30 秒)
// 2026-12-14 审计:读到时长之前只等 10 秒(弱网 4 条不再占屏约 2 分钟)
const SPLASH_CAP_MS = 30000, SPLASH_WAIT_MS = 10000;
function countLaunch() {
  let n = 0;
  try { n = (Number(wx.getStorageSync('home_launches')) || 0) + 1; wx.setStorageSync('home_launches', n); } catch (e) {}
  return n;
}
function onceToday(key) {
  try {
    if (wx.getStorageSync(key) === todayKey()) return false;
    wx.setStorageSync(key, todayKey());
  } catch (e) {}
  return true;
}
const XMAS_ON = homeXmas.isXmasOn(new Date(), envVersion());
const HOME_MENU = [
  { zh: '推荐主题', en: "EDITOR'S PICKS", to: 'sec-reco' },
  { zh: '附近活动', en: 'NEARBY', to: 'sec-nearby' },
  { zh: '成为俱乐部', en: 'CLUBS', to: 'sec-club' },
  { zh: '成为商家', en: 'MERCHANTS', to: 'sec-shop' },
  XMAS_ON ? { zh: '圣诞颂歌', en: 'CHRISTMAS CAROL', to: 'sec-xmas' } : { zh: '漫游', en: 'MISTWALK', to: 'roam' },
];
// 首屏短片轮播,段间淡出到下一段海报
const HERO_CLIPS = XMAS_ON ? homeXmas.CLIPS : buildHomeActionBanners().map((b) => ({ src: b.videoSrc, poster: b.poster }));
const HERO_SLOW_NETWORKS = ['2g', '3g', 'none', 'unknown'];
const { readReducedMotion } = require('../../utils/motion-preference.js');
const { openScene } = require('../../utils/scene-entry.js');
const { parsePlayerScene, parseDoorScene, parseTopicScene, parseActivityScene, parseShopScene, parseTeamScene, rcPath, pathForScanEntry } = require('../../utils/game-door-entry.js');

const { buildActivityShare } = require('../../utils/activity-share.js'); const { ROAM_SHARE_COVER } = require('../../utils/roam-menu-share.js');
const { appendByIndex } = require('../../utils/list-append.js');
const { isRecordList } = require('../../utils/response-shape.js');
const identitySync = require('../../utils/identity-sync.js');
const { normalizeMerchantAccess } = require('../../utils/merchant-access-policy.js');
const { avatarSrc } = identitySync;
const { VERSIONS } = require('../../utils/compliance/usage-consent.js');

function isHomeCityAgreement(row) {
  return !!row && row.docType === 'privacy_policy' && row.scene === 'home_city_location'
    && row.docVersion === VERSIONS.privacy_policy && row.eventType === 'AGREE'
    && typeof row.requestId === 'string' && !!row.requestId.trim()
    && row.scopeType == null && row.scopeId == null;
}

// A-01:邀请落地参数兼容两种键 —— 分享端现有两处都产 ?inviter=
// 老卡片仍在外面流通;读取端两个都认(只改分享端会让存量卡片继续丢邀请关系)
function readInviterId(options) {
  if (!options) return '';
  return options.inviter || options.id || '';
}

// L10-124(业主 2026-11-24 默认项 A)
// 不再自己读 storage 拼一份;三处分流(data 初始化/onLoad/onShow)仍同源。
function isMerchantView() {
  return roleGuard.isMerchantView();
}

const MERCHANT_HOME = '/pages/merchant/index/index';

// 跳商家首页的唯一出口
// /api/user/info 兜底)共用:路由字符串只写一处
// 都没有 fail 回调,导航被框架丢掉时零信号。这条日志同时是诊断闸
// 修完仍复现,它能分清是「没判出商家」还是「判出了却没跳成」。
function goMerchantHome() {
  wx.redirectTo({
    url: MERCHANT_HOME,
    fail() { console.error('[identity] 跳转商家首页失败'); },
  });
}

function normalizeMemberId(memberId) {
  return memberId || '';
}

// 第一次记下账号不算变更。之后换了账号，活动分栏正在显示才重拉底部活动信息流
function homeAccountChanged(page, memberId) {
  const normalized = normalizeMemberId(memberId);
  const previous = page._homeFeedMemberId;
  page._homeFeedMemberId = normalized;
  return previous !== undefined && previous !== normalized;
}

function clearPrivateDisplay(page) {
  page.setData({
    userInfo: { avatar: '', nickname: '', point: '0' },
  });
}

// 问候区只用头像、昵称、积分。资料接口里的手机号等其余字段不进 setData
function visibleHomeUser(raw, avatar) {
  const source = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const point = source.point == null || source.point === '' ? '0' : String(source.point);
  return {
    avatar: avatar || '',
    nickname: source.nickname ? String(source.nickname) : '',
    point: point,
  };
}

function capturePrivateRequest(page, memberId) {
  const normalizedMemberId = normalizeMemberId(memberId);
  if (page._privateDataMemberId !== normalizedMemberId) {
    page._privateDataMemberId = normalizedMemberId;
    page._privateDataEpoch = (page._privateDataEpoch || 0) + 1;
    clearPrivateDisplay(page);
  }
  return page._privateDataEpoch || 0;
}

function isCurrentPrivateRequest(page, memberId, requestEpoch) {
  const currentMemberId = normalizeMemberId(app.getUserID());
  if (page._privateDataMemberId !== currentMemberId) {
    capturePrivateRequest(page, currentMemberId);
  }
  return (page._privateDataEpoch || 0) === requestEpoch
    && currentMemberId === normalizeMemberId(memberId);
}

function invalidatePrivateRequests(page, clearDisplay = true) {
  page._privateDataEpoch = (page._privateDataEpoch || 0) + 1;
  if (clearDisplay) clearPrivateDisplay(page);
}

function captureLocationRequest(page) {
  const scope = {
    epoch: (page._locationEpoch || 0) + 1,
    memberId: normalizeMemberId(app.getUserID()),
    authorization: (app.globalData || {}).authorization || '',
  };
  page._locationEpoch = scope.epoch;
  return scope;
}

function isCurrentLocationRequest(page, scope) {
  return !!scope
    && !page._unloaded && !page._homeLocationHidden
    && scope.epoch === (page._locationEpoch || 0)
    && scope.memberId === normalizeMemberId(app.getUserID())
    && scope.authorization === ((app.globalData || {}).authorization || '');
}

const homeCity = require('../../utils/index/home-city-location.js');
const homeCityLists = require('../../utils/index/home-city-lists.js');
const { priceFrom } = require('../../utils/topic-price.js');
const { decimalText } = require('../../utils/money-format.js');
const COUNTDOWN_INTERVAL_MS = 60000; // 即将上线倒计时每分钟刷新一次
/** D-72:没有历史定位/识别失败时的统一收口 —— 有玩家自己的城市就用，没有就露选择器，不再冒充上海。 */
function applyCityFallback(page) {
  const city = homeCity.fallbackCity();
  if (city) page.setData({ city, cityManual: false });
  else page.setData({ city: '', cityManual: true });
  page._loadCityLists();
}
function showHomeCityLocationError(page, scope, kind) {
  hideLocationLoading(page, scope);
  if (!isCurrentLocationRequest(page, scope)) return;
  endHomeLocationRequest(page, scope);
  // V-01:自动定位失败不提示,保留上次城市;只有主动点定位才提示。
  if (scope.userInitiated) cyToast(homeCity.message(kind));
  else if (!page.data.city) applyCityFallback(page);
}

function hideLocationLoading(page, scope) {
  if (!scope || page._locationLoadingEpoch !== scope.epoch) return;
  page._locationLoadingEpoch = null;
  cyLoading.hide();
}

// 定位请求从读同意开始算在途，直到成功、拒绝、失败或页面把这一轮作废
function beginHomeLocationRequest(page, opts) {
  const scope = captureLocationRequest(page);
  scope.userInitiated = !!(opts && opts.userInitiated);
  scope.gateCoversLocation = !!(opts && opts.gateCoversLocation);
  page._locationRequestInFlight = true;
  page._resumeHomeLocation = false;
  page._locationResumeOpts = {
    userInitiated: scope.userInitiated,
    gateCoversLocation: scope.gateCoversLocation,
  };
  return scope;
}

function endHomeLocationRequest(page, scope) {
  if (!scope || scope.epoch !== (page._locationEpoch || 0)) return;
  page._locationRequestInFlight = false;
}

// 地点只留场馆名,与 utils/wxs/place.wxs 同规则
const shortPlace = (raw) => String(raw || '').split('·').pop().replace(/[（(].*$/, '').replace(/^.{0,4}?[省市].{0,6}?[区县]/, '').trim() || raw || '';
const HOME_FEED_PAGE_SIZE = 20;
const HOME_SNAP_DELAY_MS = 1500; // 业主 2026-12-08:滑动停下约 1.5 秒后再贴
const HOME_MOTION_TIMERS = [
  '_pm_recommendedTopicListTimer',
  '_pm_nearbyActivityListTimer',
  '_pm_upcomingActivityListTimer',
  '_pmFeedTimer',
];

function clearHomePageTimers(page) {
  if (page._snapTimer) {
    clearTimeout(page._snapTimer);
    page._snapTimer = null;
  }
  if (page._snapReleaseTimer) {
    clearTimeout(page._snapReleaseTimer);
    page._snapReleaseTimer = null;
  }
  page._isSnapping = false;
  if (page._confTimer) clearTimeout(page._confTimer);
  if (page._pacTimer) clearInterval(page._pacTimer);
  page._confTimer = null;
  page._pacTimer = null;
  if (page._splashTimer) {
    clearTimeout(page._splashTimer);
    page._splashTimer = null;
  }
  clearTimeout(page._heroFadeTimer);
  page._heroXfade = false;
  if (page._onShowRefreshTimer) {
    clearTimeout(page._onShowRefreshTimer);
    page._onShowRefreshTimer = null;
  }
  if (page._refreshEndTimer) {
    clearTimeout(page._refreshEndTimer);
    page._refreshEndTimer = null;
  }
  const pmUnstuck = {};
  HOME_MOTION_TIMERS.forEach(function (key) {
    if (!page[key]) return;
    clearTimeout(page[key]);
    page[key] = null;
    const dataKey = key.replace(/^_/, '').replace(/Timer$/, '');
    if (page.data && page.data[dataKey] === 1) pmUnstuck[dataKey] = 2;
  });
  if (!page._unloaded && Object.keys(pmUnstuck).length) page.setData(pmUnstuck);
  if (page._countdownTimer) {
    clearInterval(page._countdownTimer);
    page._countdownTimer = null;
  }
  if (!page._unloaded && page.data && page.data.refreshing) page.setData({ refreshing: false });
}

// page-motion 计时器切走首页(onHide)也要停,免得隐藏页 setData。
function enterHomeListMotion(page, key) {
  if (!page || page._unloaded || page._homeLocationHidden) return;
  pageMotion.enter(page, key, { once: true });
}

// L10-122:距离徽标只代表这次请求测出来的距离。经纬度要同时在范围内才算测过
function coordinateIncluded(value, limit) {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return false;
    value = Number(trimmed);
  }
  return typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= limit;
}

function requestIncludedCoordinates(params) {
  return !!params && coordinateIncluded(params.latitude, 90) && coordinateIncluded(params.longitude, 180);
}

function distanceTextFromMeters(distance) {
  if (distance == null || distance === '') return '';
  const meters = typeof distance === 'number' ? distance : Number(String(distance).trim());
  // 缺距离、非数字、0 和负数都不是这次测出来的距离,徽标留空。
  if (!Number.isFinite(meters) || meters <= 0) return '';
  return (meters / 1000).toFixed(2) + 'km';
}

// 即将上线倒计时:还剩N天 / 还剩N小时 / 已开始(j1 F23 不用英文单位)
function fmtRemain(startDateStr) {
  if (!startDateStr) return { remainingTime: '', started: false };
  const diff = toTimestamp(String(startDateStr)) - Date.now();
  if (diff <= 0) return { remainingTime: '已开始', started: true };
  const days = Math.floor(diff / 86400000);
  if (days >= 1) return { remainingTime: `还剩${days}天`, started: false };
  const hours = Math.max(1, Math.floor(diff / 3600000));
  return { remainingTime: `还剩${hours}小时`, started: false };
}

function claimColdStartPrivate(page, showEpoch) {
  if (page._bootstrapPrivateEpoch !== 0) return;
  page._bootstrapPrivateEpoch = showEpoch;
  if (page._accessFetchEpoch === 0) page._accessFetchEpoch = showEpoch;
  if (page._userFetchEpoch === 0) page._userFetchEpoch = showEpoch;
}

function markColdStartPrivate(page) {
  if (!page._showEpoch) page._bootstrapPrivateEpoch = 0;
}

function decorateImgs(list) {
  // 首页五类列表共用这条图片消费者链：
  // 统一拆分逗号/分号格式，避免整串落成一个坏 URL；
  // 统一补全后端相对路径，附近活动不再出现有数据无图；
  // feed 只拿前四张，并保留真实总数计算 +N；
  // nearby/upcoming 都从同一个 cover 取首图；
  // `decorateFeedCards` 无 wx 依赖，契约测试可直接驱动。
  const normalizeImage = function (src) {
    return app.getImgUrl(src);
  };

  // 页面入口只注入 URL 规则，不复制纯函数里的卡片判定。
  return decorateFeedCards(
    list,
    normalizeImage,
  );
}

Page({
  /**
   * 页面的初始数据
   */
  data: {
    imgOn: {}, // 2026-11-21:卡片封面在占位底色上淡入(utils/img-fade.js)
    imgCtx: null, // 2026-11-21:卡片封面按槽位出缩略图(img.wxs fit;utils/image-url.js wxsContext)
    locationPrompt: null,
    // 下拉刷新转圈态(scroll-view refresher)
    refreshing: false,
    privacyGateShow: false,
    // 身份分流：商户在首页 tab 渲染前直接跳商户首页，避免玩家首页闪一帧
    // debug_user_view='user' 强制使用普通用户视角（调试用）
    _needsRedirect: isMerchantView(),
    city: '', cityManual: false, manualCityOptions: homeCity.CITY_OPTIONS,
    cityPicker: false, cityPickerIndex: -1, // Round5 #8:游客点城市走现有选城下拉(不定位、不上传位置)
    isAppReady: false,
    userInfo: {
      avatar: '',
      nickname: '',
      point: '0',
    },

    // 列表加载失败标记(按 listName 索引)。错误与空态必须分开:
    // 失败时列表停在 [],光判 length 会渲染成「本来就没有」甚至「正在加载」
    listErr: {},
    // 首次加载和重试都必须立即给反馈；否则网络慢时用户点“重试”看起来完全没生效
    listLoading: {}, listLoaded: {}, // H-03b:listLoaded = 该区已落地过一次;此后刷新不回骨架、不重挂区块,页面高度不跳

    // 分页相关数据。页码和 pageSize 只在逻辑里用，不进视图。
    hasMoreBottomTopic: false,
    hasMoreBottomActivity: false,
    isBottomLoading: false,
    // A-14-2:底部信息流加载失败的行内重试。存「失败的是第几页」,0 = 无错误;
    // wxml 据此在列表底部渲染 cy-inline-error,重试沿用失败页而不是从头再拉。
    bottomTopicFailedPage: 0,
    bottomActivityFailedPage: 0,
    
    // 倒计时相关
    
    // 其他数据保持不变
    recommendedTopicList: [],
    nearbyActivityList: [],
    upcomingActivityList: [],
    bottomTopicList: [],
    bottomActivityList: [],
    _navUp: false,  // 底部导航:首屏隐藏,向下滑动升起
    // 顶栏对齐胶囊 + 滚动区高度
    capsuleTop: 0,   // 状态栏高度(px),品牌行 padding-top → 和胶囊同高
    heroActionsTop: 52,
    heroActionsRight: 16,
    scrollH: 0,      // 主滚动区高度(px) = 全屏可视高
    heroVideoOn: false, // 横幅实拍视频:减弱动态 / 弱网 / 地址不受信 / 加载失败 → 只显示包内海报
    heroVisible: true,  // 页面隐藏时卸掉视频,不在后台解码
    xmasOn: XMAS_ON,
    xmasPopSpan: homeXmas.POP_SPAN,
    homeMenu: HOME_MENU,
    heroPoster: HERO_CLIPS[0].poster,
    // 两层视频交替:下一段在另一层先起播,快结束前交叉淡入
    heroSlots: [
      { id: '0', src: HERO_CLIPS[0].src, poster: HERO_CLIPS[0].poster, top: true },
      { id: 'b', src: '', poster: '', top: false },
    ],
    ads: homeXmas.ADS,
    snow: XMAS_ON ? homeXmas.snowFlakes(30) : [],
    splashOn: false,
    splashIdx: 0,
    splashVideo: false,
    popOn: false,
    popOut: false,
    splashOut: false,
    xmasCities: homeXmas.CITIES,
    xmasDots: [0].concat(homeXmas.CITIES.map((c) => c.id)),
    xmasPage: 0,
    knitSrc: '',
    homeArtDone: false,
    confDots: [],
    confOn: false,
    pacBase: '',
    pacSprites: [],
    pacDots: homeXmas.PAC_DOTS,
    pacStep: -1,
    pacAt: '',
    snapScrollTop: 0,
    reducedMotion: false,  // 读玩家路径共享的动效偏好;true 时 hero 入场不播
    recoHero: null,
    recoCards: [],
    heroValue: '城市剧情定向 · 边走边解谜',
    activeTab: '0',
  },

  // 隐私授权闸:app.js 优先调这里(真弹窗)
  showPrivacyGate() {
    this.setData({ privacyGateShow: true });
  },
  onPrivacyGateSettled(event) {
    this.setData({ privacyGateShow: false });
    const authorization = (app.globalData || {}).authorization || '';
    if (!event || !event.detail || event.detail.event !== 'agree'
        || this._unloaded || this._homeLocationHidden
        || !app.getUsageConsent || !app.getUsageConsent().granted()
        || !(Number(app.getUserID()) > 0) || !authorization || authorization === 'dev-token') return;
    if (isMerchantView()) {
      this.setData({ _needsRedirect: true });
      goMerchantHome();
      return;
    }
    this.data.isAppReady = true;
    this.setData({ _needsRedirect: false });
    this.loadPageData();
    markColdStartPrivate(this);
    this.getHomeCityLocation({ gateCoversLocation: event.detail.location === true }); // P-38:隐私闸已一并征得首页城市定位同意,直接进定位,不再弹「首页城市定位」
  },

  /**
   * 生命周期函数--监听页面加载
   */
  t9Choose() { require('../../utils/t9').choose(this) },
  onLoad(options) {
    this.setData({ t9: require('../../utils/t9').read() })
    if (app._playRestart) {
      const restart = require('../../utils/play-restart.js');
      if (isMerchantView() || restart.external({ query: options }, app._playRestart)) restart.cancel(app, wx);
      else if (restart.forward(app, wx)) { this._resumingPlay = true; return; }
    }
    this.setData({ imgCtx: imageUrl.wxsContext() });
    const that = this;
    this._unloaded = false;
    // V-15 / G-5:个人资料换头像、改昵称保存成功即换掉问候区,不等 onShow 回读
    this._offIdentity = identitySync.onIdentityChange(function (evt) {
      if (evt.scope !== 'member' || that._unloaded) return;
      const userInfo = Object.assign({}, that.data.userInfo);
      if (evt.patch.avatar) userInfo.avatar = avatarSrc(evt.patch.avatar, app.getImgUrl && app.getImgUrl.bind(app), evt.version);
      if (evt.patch.nickname) userInfo.nickname = evt.patch.nickname;
      that.setData({ userInfo: userInfo });
    });

    // 门口游戏码优先：没报名去买主题，已报名进游玩。不能先被商家分流吃掉 scene
    const poster = parsePlayerScene(options && options.scene) || app.pendingPlayerInvite;
    app.pendingPlayerInvite = '';
    if (this.consumeDoorScene(options)) return;

    // 身份分流：商户直接跳商户首页，不渲染玩家首页
    // 实时判断商家视图(不用模块加载时求值的 _needsRedirect)
    if (isMerchantView()) {
      goMerchantHome();
      return;
    }
    if (XMAS_ON) app.sendRequest({ url: '/api/festival/calendar', method: 'GET', hideLoading: true, autoErrorToast: false, success: (r) => { if (!that._unloaded && ((r && r.data) || r || {}).xmasRetired === true) that.setData({ xmasOn: false }); }, fail() {}, successStatusAbnormal() {} });   // r17-L16 §1:服务端判圣诞退役才收起;读不到 / 报错都保持原样(fail-open),不给首页叠 toast
    if (XMAS_ON && typeof homeXmas.loadRemoteCities === 'function') {
      homeXmas.loadRemoteCities((remote) => {
        if (!remote || that._unloaded) return;
        that.setData({ xmasCities: remote.cities, xmasDots: remote.dots });
      });
    }

    // data 初值可能在旧角色快照下创建；玩家分支必须显式解除隐藏闸，
    // 否则从商家切回玩家时根节点仍停留在 wx:if="{{!_needsRedirect}}" 的黑空页。
    that.setData({ _needsRedirect: false });

    // 能力模型(2026-06-27):不再因 isClubLeader 自动跳转到俱乐部管理台。
    // 主理人默认仍是玩家首页;管理台由首页底Tab/入口按钮主动进入。

    // 处理分享链接中的邀请人ID:先存下,等 appReady(登录落地)后再发一次。
    // 典型被邀请人=新用户,onLoad 时还没有会话;当场调用会被 handleInviter 的登录闸挡掉,
    // 且此后无人重试 → 邀请关系永久丢失(A-01)。
    const inviterId = poster || readInviterId(options);
    if (inviterId) { that._pendingInviter = inviterId; try { wx.setStorageSync('pending_inviter', { id: String(inviterId), at: Date.now() }); } catch (e) { /* 存不下只是这次不跨启动 */ } }

    app.waitForAppReady().then(() => {
      // 登录落地后才知道真实身份
      // (restore() 拿不到、登录是异步的)
      // 2026-08-10 用户真机(体验版)实测的正是这个
      // 之前,否则商家先被弹一次定位授权框再被跳走。
      // 本页已不是栈顶(用户自己切走了)就别抢导航。
      if (that._unloaded) return;
      if (isMerchantView()) {
        const stack = getCurrentPages();
        if (stack[stack.length - 1] === that) {
          that.setData({ _needsRedirect: true });
          goMerchantHome();
          return;
        }
      }
      that.data.isAppReady = true;
      that.loadOperatorAccess();
      that.loadPageData();
      markColdStartPrivate(that);
      that.getHomeCityLocation();
      that.retryPendingInviter();
    }).catch(err => {
      if (that._unloaded) return;
      console.error('等待app初始化失败');
    });

    // 初始化关键位置（只执行一次）
    that._layoutChrome();   // 胶囊对齐 + 分屏高度(同步,首屏即正确)
    that.setData({ reducedMotion: readReducedMotion() });
    that._initHeroVideo();
    that._launches = countLaunch();
    if (onceToday('home_splash_day')) {
      that.setData({ splashOn: true, splashIdx: 0, splashVideo: !that.data.reducedMotion });
      that._armSplash();
      if (!that.data.reducedMotion) that._checkSplashNetwork();
    } else if (XMAS_ON) {
      that._maybeXmasPop();
    }

    // 启动倒计时定时器
    that.startCountdownTimer();
  },

  consumeDoorScene(options) {
    // 主办方「本主题二维码」
    const topicId = parseTopicScene(options && options.scene) || parseTopicScene(app.pendingDoorScene);
    if (topicId) {
      app.pendingDoorScene = null;
      const path = '/pages/topic/index/index?id=' + topicId;
      wx.redirectTo({ url: path, fail() { wx.reLaunch({ url: path }); } });
      return true;
    }
    const activityId = parseActivityScene(options && options.scene) || parseActivityScene(app.pendingDoorScene); // 2026-10-31 P-8:活动分享卡的码 → 官方活动详情
    const shopId = !activityId && (parseShopScene(options && options.scene) || parseShopScene(app.pendingDoorScene)); const teamInvite = !activityId && !shopId && (parseTeamScene(options && options.scene) || parseTeamScene(app.pendingDoorScene)); // 第九轮 m1-9:店铺码 → 商家主页;l-misc:队伍码 → 加入页(能否加入由 /api/team/info、/join 裁决)
    if (activityId || shopId || teamInvite) {
      app.pendingDoorScene = null;
      const path = activityId ? '/pages/activity/official-detail/index?id=' + activityId : (shopId ? '/pages/userinfo/userinfo?userId=' + shopId + '&tab=about' : '/pages/team/join/index?code=' + encodeURIComponent(teamInvite));
      wx.redirectTo({ url: path, fail() { wx.reLaunch({ url: path }); } });
      return true;
    }
    const rc = rcPath(options && options.scene) || rcPath(app.pendingDoorScene); // P0-3:招商码 → 招商位置页
    if (rc) {
      app.pendingDoorScene = null;
      wx.redirectTo({ url: rc, fail() { wx.reLaunch({ url: rc }); } });
      return true;
    }
    const code = parseDoorScene(options && options.scene) || parseDoorScene(app.pendingDoorScene);
    app.pendingDoorScene = null;
    if (!code) return false;
    if (this._doorSceneLast === code) return !!this._doorSceneInFlight;
    this._doorSceneLast = code;
    this._doorSceneInFlight = true;
    const that = this;
    this.setData({ _needsRedirect: true });
    app.waitForAppReady().then(() => {
      if (that._unloaded) return;
      app.sendRequest({
        url: '/api/play/scan-entry',
        method: 'POST',
        data: { code },
        hideLoading: true,
        // 2026-10-24 游客可浏览:扫门口码 = 开始游玩
        write: true, loginReason: 'play',
        success(res) {
          const path = pathForScanEntry(res && res.data);
          if ((res.code == 200 || res.code == '200') && path) {
            that._doorSceneInFlight = false;
            wx.redirectTo({
              url: path,
              fail() { wx.reLaunch({ url: path }); },
            });
            return;
          }
          cyToast((res && res.msg) || '这张码无法打开');
          that.finishDoorSceneFallback();
        },
        fail(res, status) {
          // 游客在登录弹窗里点了「暂不登录」:不报「码无法打开」,直接回到可浏览的首页
          if (!(Number(status) === 401 && !app.getUserID())) cyToast('这张码无法打开');
          that.finishDoorSceneFallback();
        },
      });
    }).catch(() => {
      if (that._unloaded) return;
      cyToast('这张码无法打开');
      that.finishDoorSceneFallback();
    });
    return true;
  },

  finishDoorSceneFallback() {
    this._doorSceneInFlight = false;
    if (this._unloaded) return;
    if (isMerchantView()) {
      goMerchantHome();
      return;
    }
    this.data.isAppReady = true;
    this.setData({ _needsRedirect: false });
    this.loadPageData();
    markColdStartPrivate(this);
    this.getHomeCityLocation();
  },

  // A-01:登录落地后补发一次邀请关系(onLoad 时新用户还没有 currentUserId)。
  retryPendingInviter() {
    // r17-L24 c8 P2-3:内存里没有时读存储(游客没登录就退出,下次启动登录后仍补发),7 天后作废
    let saved = null;
    try { saved = wx.getStorageSync('pending_inviter'); } catch (e) { saved = null; }
    if (saved && !(Date.now() - Number(saved.at) < 7 * 864e5)) { saved = null; try { wx.removeStorageSync('pending_inviter'); } catch (e) { /* ignore */ } }
    const inviterId = this._pendingInviter || (saved && saved.id) || '';
    if (!inviterId || this._unloaded) return;
    // 2026-10-24 游客可浏览:打开不再建号
    // 没身份时留着 pending,回到首页 onShow 再补发
    if (!app.getUserID()) return;
    this._pendingInviter = '';
    try { wx.removeStorageSync('pending_inviter'); } catch (e) { /* ignore */ }
    this.handleInviter(inviterId);
  },

  /**
   * 处理邀请人逻辑
   */
  handleInviter: function(inviterId) {
    const that = this;
    const hasInviter = wx.getStorageSync('has_inviter');
    const currentUserId = app.getUserID();
    
    // r16 B33: numeric id or signed p1.* code; newness: server
    const rawInviter = String(inviterId == null ? '' : inviterId).trim();
    if (!/^[1-9][0-9]{0,18}$/.test(rawInviter) && !/^p1\.[1-9a-z][0-9a-z]{0,12}\.[A-Za-z0-9_-]{12}$/.test(rawInviter)) return;
    // 分享 path 的 id 是字符串,归一化后才能判出「点自己的卡片」
    if (currentUserId && !hasInviter && String(inviterId).trim() !== String(currentUserId)) {
      app.sendRequest({
        url: '/api/user/setInviter',
        method: "POST",
        data: { inviter_id: String(inviterId).trim() },
        success: function (res) {
          if (res.code == "200" && String(currentUserId) === String(app.getUserID())) {
            wx.setStorageSync('has_inviter', true);
          }
        }
      });
    }
  },

  /**
   * 启动倒计时定时器
   */
  startCountdownTimer: function() {
    const that = this;
    
    // 清除已有的定时器
    if (that._countdownTimer) clearInterval(that._countdownTimer);
    that._countdownTimer = null;
    // 每60秒更新一次倒计时(L10-120:定时器句柄是实例字段
    // 人已经离开首页就不要再挂。晚到的即将上线回包会从这里把计时器重新拉起来
    if (that._unloaded || that._homeLocationHidden) return;
    that._countdownTimer = setInterval(() => {
      that.updateUpcomingActivitiesCountdown();
    }, COUNTDOWN_INTERVAL_MS);
  },

  /**
   * 更新即将上线活动的倒计时
   */
  updateUpcomingActivitiesCountdown: function() {
    const that = this;
    if (that._unloaded || that._homeLocationHidden) return;
    const upcomingList = that.data.upcomingActivityList;
    
    if (!upcomingList || upcomingList.length === 0) {
      return;
    }
    
    let updated = false;

    // 更新倒计时
    const updatedList = upcomingList.map(item => {
      if (!item.startDate) return item;
      const r = fmtRemain(item.startDate);
      if (item.remainingTime !== r.remainingTime || item.started !== r.started) {
        updated = true;
      }
      return Object.assign({}, item, { remainingTime: r.remainingTime, started: r.started });
    });
    
    // 如果有更新，则设置数据。计算过程中人可能已经离开，离开后不再 setData
    if (updated && !that._unloaded && !that._homeLocationHidden) {
      that.setData({
        upcomingActivityList: updatedList
      });
    }
  },

  /**
   * 确保倒计时定时器正在运行
   */
  ensureCountdownTimerRunning: function() {
    const that = this;
    if (that._unloaded || that._homeLocationHidden) return;
    
    if (!that._countdownTimer) {
      that.startCountdownTimer();
    }
  },

  /**
   * 页面显示时 - 修复返回页面时的问题
   */
  onReady() {
    if (this._resumingPlay) return;
    // 1.06(业主录屏:进「我的」/ 票夹 / 游戏前都黑屏「正在加载」几秒):首页出来 2.5 秒后后台把常用分包拉下来(require.async 不占 2M 预下载额度)
    if (typeof require.async === 'function') setTimeout(() => {
      require.async('../../subpackageMember/utils/pay-fail-text.js').catch(() => {});
      require.async('../topic/utils/code-text.js').catch(() => {});   // 主题详情分包(原来只在 Wi-Fi 预下载,流量下点进主题要等「正在加载」)
      require.async('../play/utils/reading-motion.js').catch(() => {});
      require.async('../topic/utils/dice-ahead.js').then((m) => { if (!this._unloaded) m.ticketAhead(app); }).catch(() => {});   // 有还没开局的掷骰票,先把进场要的取下来
    }, 2500);
    this._startHomeCanvases();
  },

  onShow() {
    if (this._resumingPlay) return;
    this.setData({ fontScaleStyle: readPageStyle(), heroVisible: true });
    if (this._splashPaused) this._resumeSplash();
    // L10-002:切回首页不是定位动作;离开时定位仍在途才续读同意并取城市。
    const resumeHomeLocation = this._resumeHomeLocation === true;
    const resumeOpts = this._locationResumeOpts;
    const locationEpochAtShow = this._locationEpoch || 0;
    this._homeLocationHidden = false;
    this._startHomeCanvases();
    wx.hideTabBar();

    const that = this;

    // 2026-10-24:游客在别处登录后回到首页,补发一次待发的邀请关系(A-01)。
    const poster = app.pendingPlayerInvite;
    app.pendingPlayerInvite = '';
    if (poster && !isMerchantView()) this._pendingInviter = poster;
    this.retryPendingInviter();
    // 热启动扫小程序码只在 App.onShow 收下 pending。这里消费一次就清掉。
    if (this.consumeDoorScene()) {
      this._bootstrapPrivateEpoch = null;
      return;
    }
    if (this._doorSceneInFlight) {
      this._bootstrapPrivateEpoch = null;
      return;
    }

    // 身份分流：每次进首页 tab 都同步检查一次身份
    // (冷启动时登录可能还在途、此处判不出商家
    if (isMerchantView()) {
      this._bootstrapPrivateEpoch = null;
      this.setData({ _needsRedirect: true });
      goMerchantHome();
      return;
    }

    // onShow 也要复位旧快照留下的隐藏闸，确保角色切换后页面可见。
    const showEpoch = this._showEpoch = (this._showEpoch || 0) + 1;
    claimColdStartPrivate(this, showEpoch);
    this.setData({ _needsRedirect: false });
    // L10-020:同一轮展示只发一次
    if (this.data.isAppReady && this._accessFetchEpoch !== showEpoch) this.loadOperatorAccess();

    // 确认留在首页后,保持深色:状态栏/导航切深色(白字)
    applyTheme('dark');

    // 2026-12-03 走查2:改头像/昵称后回首页立即同步
    const latestMember = identitySync.latestIdentity('member');
    const latestAvatarRaw = (latestMember && latestMember.avatar)
      || (typeof app.getAvatar === 'function' ? app.getAvatar() : (app.globalData && app.globalData.avatar) || '');
    const latestAvatar = avatarSrc(latestAvatarRaw, app.getImgUrl && app.getImgUrl.bind(app));
    const latestNick = (latestMember && latestMember.nickname) || '';
    const curUser = this.data.userInfo || {};
    if ((latestAvatar && latestAvatar !== curUser.avatar) || (latestNick && latestNick !== curUser.nickname)) {
      const nextUser = Object.assign({}, curUser);
      if (latestAvatar) nextUser.avatar = latestAvatar;
      if (latestNick) nextUser.nickname = latestNick;
      this.setData({ userInfo: nextUser });
    }

    // L10-019:同一轮展示只走 getUserData 一次

    if (this._onShowRefreshTimer) clearTimeout(this._onShowRefreshTimer);
    this._onShowRefreshTimer = setTimeout(() => {
      this._onShowRefreshTimer = null;
      if (showEpoch !== that._showEpoch || that._unloaded) return;
      if (that.data.isAppReady) {
        if (that._userFetchEpoch !== showEpoch) that.getUserData();
        if (resumeHomeLocation && (that._locationEpoch || 0) === locationEpochAtShow) that.getHomeCityLocation(resumeOpts || undefined);
      }

      // 重新启动倒计时定时器
      if (that.data.upcomingActivityList && that.data.upcomingActivityList.length > 0) {
        that.startCountdownTimer();
      }
    }, 100);
  },

  loadOperatorAccess() {
    const memberId = normalizeMemberId(app.getUserID());
    const requestEpoch = capturePrivateRequest(this, memberId);
    const accessEpoch = this._operatorAccessEpoch = (this._operatorAccessEpoch || 0) + 1;
    if (!memberId || wx.getStorageSync('debug_user_view') === 'user') return;
    this._accessFetchEpoch = this._showEpoch || 0;
    app.sendRequest({
      hideLoading: true,
      url: '/api/merchant/access/me',
      method: 'POST',
      success: (res) => {
        if (this._unloaded || this._homeLocationHidden || accessEpoch !== this._operatorAccessEpoch
            || !isCurrentPrivateRequest(this, memberId, requestEpoch)
            || wx.getStorageSync('debug_user_view') === 'user') return;
        const access = normalizeMerchantAccess(res && res.code == '200' ? res.data : null);
        const stack = getCurrentPages();
        if (access.active && access.canVerify && stack[stack.length - 1] === this) {
          this.setData({ _needsRedirect: true });
          goMerchantHome();
        }
      },
    });
  },

  /**
   * 页面隐藏时
   */
  onHide() {
    if (this.data.heroVisible) this.setData({ heroVisible: false });
    // 后台不保证 transitionend:淡出途中离开就直接收尾
    if (this.data.splashOut) this._finishSplash();
    if (this.data.popOut) this.setData({ popOn: false, popOut: false });
    if (this.data.splashOn) {
      this._splashPaused = true;
      this.setData({ splashVideo: false });
    }
    // 在途定位被这次离开打断时才续；普通切 tab 不记续跑。
    this._resumeHomeLocation = this._locationRequestInFlight === true || this._resumeHomeLocation === true;
    if (!this._resumeHomeLocation) this._locationResumeOpts = null;
    this._locationRequestInFlight = false;
    this._homeLocationHidden = true;
    this._operatorAccessEpoch = (this._operatorAccessEpoch || 0) + 1;
    this._locationEpoch = (this._locationEpoch || 0) + 1;
    this._locationPromptScope = null;
    if (this._locationLoadingEpoch != null) {
      this._locationLoadingEpoch = null;
      cyLoading.hide();
    }
    if (this.data.locationPrompt) this.setData({ locationPrompt: null });
    // 全站暗色默认:离开首页保持深色导航/状态栏(后续页同为暗底)。
    applyTheme('dark');
    clearHomePageTimers(this);
  },

  /**
   * 页面卸载时 - 清除计时器
   */
  onUnload() {
    railSnap.clear(this);
    this._unloaded = true;
    (this._artObs || []).forEach((ob) => ob.disconnect());
    if (this._offIdentity) { this._offIdentity(); this._offIdentity = null; }
    this._locationEpoch = (this._locationEpoch || 0) + 1;
    this._locationRequestInFlight = false;
    this._resumeHomeLocation = false;
    this._locationResumeOpts = null;
    if (this._locationLoadingEpoch != null) {
      this._locationLoadingEpoch = null;
      cyLoading.hide();
    }
    clearHomePageTimers(this);
    invalidatePrivateRequests(this, false);
    const listControls = this._listControls || {};
    // 先让全部旧回调失效，再 abort。微信 abort 可能同步触发 fail/complete；
    // 顺序反过来会在页面卸载过程中继续 setData。
    this._listEpoch = Object.create(null);
    this._bannerEpoch = (this._bannerEpoch || 0) + 1;
    Object.keys(listControls).forEach(function (key) {
      const control = listControls[key];
      if (control && typeof control.abort === 'function') control.abort();
    });
    this._listControls = Object.create(null);
  },

  /**
   * 切换标签页
   */
  switchTab(e) {
    const index = e.detail.key;
    const that = this;
    
    
    // 更新activeTab
    that.setData({ activeTab: index });
    
    if (index === '0') {
      // 回到主题不重拉底部活动信息流。主题列表空了才补拉一次。
      if (that.data.bottomTopicList.length === 0) {
        that._bottomTopicPageNo = 1;
        that.setData({
          hasMoreBottomTopic: false,
          bottomTopicList: []
        }, () => {
          that.loadBottomTopicList(1, true);
        });
      }
    } else if (index === '1') {
      // L10-021:每次打开活动分栏都拉底部活动信息流，包括再次打开。
      that._bottomActivityPageNo = 1;
      that.loadBottomActivityList(1, true);
    }
  },

  goUser(e){
    wx.switchTab({
      url: '/pages/member/index/index',
    })
  },

  /* ⚠️ 首页主体是整屏 <scroll-view style="height:{{scrollH}}px"> */
  onRefresh: function () {
    if (this.data.refreshing) return;
    this.setData({ refreshing: true });
    this.loadPageData();
    if (this._refreshEndTimer) clearTimeout(this._refreshEndTimer);
    this._refreshEndTimer = setTimeout(() => {
      this._refreshEndTimer = null;
      if (this._unloaded || this._homeLocationHidden) return;
      this.setData({ refreshing: false });
    }, 800);
  },

  loadPageData: function () {
    const that = this;

    // 这一轮自己会按当前分栏拉底部列表，getUserData 里的换账号重拉不要再发一次
    that._loadingPageData = true;
    try {
      that.getUserData();
    } finally {
      that._loadingPageData = false;
    }


    // 固定行动 Banner 不再请求后台随机图。


    // 编辑精选与附近活动按城市取(见 home-city-lists.js)
    that._loadCityLists(true);

    // 即将上线
    that.getListData('upcomingActivityList', '/api/activity/list', {
      is_my:2,
      status: 2,
      pageNum: 1,
      pageSize: 4,
      sort_type: 2,
    });

    // L10-021:只加载当前分栏的底部列表。主题首屏不请求底部活动信息流。
    // 活动分栏由 switchTab 重拉;回主题不重拉
    if (that.data.activeTab === '1') {
      that._bottomActivityPageNo = 1;
      that.setData({ hasMoreBottomActivity: false, bottomTopicList: [] }, () => {
        that.loadBottomActivityList(1, true);
      });
    } else {
      // 底部主题 - 初始化第一页
      that._bottomTopicPageNo = 1;
      that.setData({
        hasMoreBottomTopic: false,
        bottomActivityList: []
        // H-03:刷新时旧行留在屏上,新一页到了整体替换,高度与滚动不跳
      }, () => {
        that.loadBottomTopicList(1, true);
      });
    }

  },

  // 首页定位仅用于确定城市，不把精确坐标用于排序
  _loadCityLists(force) {
    const key = homeCityLists.cityForLists(this.data.city).key;
    if (!force && this._cityListsKey === key) return;
    this._cityListsKey = key;
    this.getListData('recommendedTopicList', '/api/topic/list', homeCityLists.recommendedParams(this.data.city), homeCityLists.rankCityThemes);
    // 业主 2026-12-09:「附近活动」= 所在城市的主题
    this.getListData('nearbyActivityList', '/api/topic/list', homeCityLists.nearbyParams(this.data.city));
  },
  
  // 计算固定顶栏对齐胶囊 + 滚动区高度
  _layoutChrome() {
    const sys = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
    const winW = sys.windowWidth || 375;
    let capsuleTop = sys.statusBarHeight || 20;
    let heroActionsTop = 52;
    let heroActionsRight = 16;
    try {
      const cap = wx.getMenuButtonBoundingClientRect();
      if (cap && cap.top) {
        capsuleTop = cap.top;
        heroActionsTop = Math.round(cap.top + cap.height + 16);
        heroActionsRight = Math.max(16, Math.round(winW - cap.right));
      }
    } catch (e) {}
    const winH = sys.screenHeight || sys.windowHeight;
    this.setData({
      capsuleTop,
      heroActionsTop,
      heroActionsRight,
      scrollH: Math.round(winH),
    });
  },

  // is_recommend 返回编辑精选，不代表个人兴趣或当前参加资格。
  _buildRecoHero() {
    const rawItems = (this.data.recommendedTopicList || []).slice(0, 10);
    const items = rawItems.slice(0, 5);
    // r17-L24 c8 P1-1:首屏一句话说清是什么 + 真实起价(推荐里最低的正票价/自玩价;读不到就不写价)
    const from = rawItems.reduce(function (m, it) { [it.minAmout, it.selfPlayPrice].forEach(function (v) { v = Number(v); if (v > 0 && (!m || v < m)) m = v; }); return m; }, 0);
    this.setData({ heroValue: '城市剧情定向 · 边走边解谜' + (from ? ' · ¥' + (Math.round(from * 100) / 100) + ' 起' : '') });
    if (!items.length) {
      this.setData({
        recoHero: null,
        recoCards: [],
      });
      return;
    }
    const cards = items.map(function (item) {
      const productType = Number(item.productType);
      const typeTag = productType === 1 ? '城市定向' : (productType === 2 ? '自由探索' : '');
      const rawTags = (item.sysCategoryList || [])
        .map(function (t) { return t && t.categoryName ? String(t.categoryName).trim() : ''; })
        .filter(function (name) { return name && name !== '城市漫步'; });
      const tags = typeTag ? [typeTag] : rawTags;
      const enroll = item.signupCount || item.enrollCount || item.joinCount || item.signUpCount;
      const price = priceFrom(item);
      const metaParts = [];
      if (enroll) metaParts.push('🔥 ' + enroll + ' 人已参与');
      if (item.formattedDateTime) metaParts.push(item.formattedDateTime);
      return {
        id: item.id,
        name: item.name,
        cover: item.cover || item.imgUrl,
        tags: tags,
        clubLabel: item.clubName || item.merchantName || '',
        clubAvatar: item.clubAvatar || item.merchantAvatar || item.cover,
        statusLabel: '',
        betaFlag: item.betaFlag == 1 ? 1 : 0,
        metaLine: [metaParts.join(' · ') || shortPlace(item.addressName), price > 0 ? '¥' + decimalText(price) + ' 起' : ''].filter(Boolean).join(' · '),
      };
    });
    this.setData({
      recoHero: cards[0],
      recoCards: cards,
    });
  },

  _initHeroVideo() {
    if (this.data.reducedMotion) return;
    if (!heroConfig.isTrustedAssetUrl(this.data.heroSlots[0].src)) return;
    if (typeof wx.getNetworkType !== 'function') return;
    wx.getNetworkType({
      success: (res) => {
        if (this._unloaded) return;
        if (HERO_SLOW_NETWORKS.indexOf(res && res.networkType) < 0) this.setData({ heroVideoOn: true });
      },
    });
  },

  // 当前这层快播完(剩不到 1 秒)就让下一段在另一层起播并交叉淡入
  onHeroTime(e) {
    const slot = this.data.heroSlots[e.currentTarget.dataset.i];
    const d = e.detail || {};
    if (slot && slot.top && d.duration > 0 && d.duration - d.currentTime < 1) this._heroNext();
  },
  onHeroEnded(e) {
    const slot = this.data.heroSlots[e.currentTarget.dataset.i];
    if (slot && slot.top) this._heroNext();
  },

  // 加载失败跳下一段;整组都失败才退回海报
  onHeroVideoError() {
    this._heroFails = (this._heroFails || 0) + 1;
    this._heroXfade = false;
    if (this._heroFails < HERO_CLIPS.length) this._heroNext();
    else if (this.data.heroVideoOn) this.setData({ heroVideoOn: false });
  },

  _heroNext() {
    if (this._heroXfade || this._unloaded) return;
    this._heroXfade = true;
    const cur = this.data.heroSlots[0].top ? 0 : 1;
    const nxt = 1 - cur;
    this._heroIdx = ((this._heroIdx || 0) + 1) % HERO_CLIPS.length;
    const clip = HERO_CLIPS[this._heroIdx];
    this._heroSeq = (this._heroSeq || 0) + 1;
    // 先在下面那层建好下一段(海报垫底,起播),下一拍再把它换到上面
    this.setData({ ['heroSlots[' + nxt + ']']: { id: String(this._heroSeq), src: clip.src, poster: clip.poster, top: false } });
    clearTimeout(this._heroFadeTimer);
    this._heroFadeTimer = setTimeout(() => {
      if (this._unloaded) return;
      this._heroFails = 0;
      this.setData({ ['heroSlots[' + nxt + '].top']: true, ['heroSlots[' + cur + '].top']: false, heroPoster: clip.poster });
      this._heroFadeTimer = setTimeout(() => { this._heroXfade = false; }, 1200);
    }, 150);
  },

  // 主滚动区
  onMainScroll(e) {
    const top = (e.detail && e.detail.scrollTop) || 0;
    this._lastTop = top;
    const navUp = top > 120;
    if (navUp !== this.data._navUp) this.setData({ _navUp: navUp });
    if (!this._isSnapping && !this.data.reducedMotion) {
      this._scheduleHomeSnap(top);
    }
  },

  // 整屏磁吸:停下 1.5 秒贴最近一块 .hx-page,Feed 不吸
  _scheduleHomeSnap(scrollTop) {
    if (this._snapTimer) clearTimeout(this._snapTimer);
    this._snapTimer = setTimeout(() => {
      this._snapTimer = null;
      if (this._unloaded || this._homeLocationHidden || this._isSnapping || this.data.reducedMotion) return;
      if (typeof wx.createSelectorQuery !== 'function') return;
      const currentTop = Number(this._lastTop);
      if (!Number.isFinite(currentTop) || currentTop < 0) return;
      const query = wx.createSelectorQuery().in(this);
      query.select('.v3-scroll-inner').boundingClientRect();
      query.selectAll('.hx-page').boundingClientRect();
      query.exec((res) => {
        if (this._unloaded || this._homeLocationHidden || this._isSnapping || !Array.isArray(res)) return;
        const innerRect = res[0];
        const pages = res[1] || [];
        if (!innerRect || !pages.length) return;
        const baseTop = innerRect.top;
        const anchors = pages.map((p) => Math.max(0, Math.round(p.top - baseTop)));
        const maxAnchor = anchors[anchors.length - 1];
        if (currentTop > maxAnchor + 80) return;
        let nearest = anchors[0];
        let minDist = Math.abs(currentTop - nearest);
        for (let i = 1; i < anchors.length; i += 1) {
          const dist = Math.abs(currentTop - anchors[i]);
          if (dist < minDist) {
            minDist = dist;
            nearest = anchors[i];
          }
        }
        if (minDist <= 12) return;
        this._isSnapping = true;
        this.setData({ snapScrollTop: nearest });
        if (this._snapReleaseTimer) clearTimeout(this._snapReleaseTimer);
        this._snapReleaseTimer = setTimeout(() => {
          this._snapReleaseTimer = null;
          this._isSnapping = false;
        }, 450);
      });
    }, HOME_SNAP_DELAY_MS);
  },

  noop() {},

  onHomeMenuTap(e) {
    const to = e.currentTarget.dataset.to;
    if (to === 'roam') { this.goRoam(); return; }
    this._scrollToSection(to);
  },

  _scrollToSection(id) {
    const query = wx.createSelectorQuery().in(this);
    query.select('.v3-scroll-inner').boundingClientRect();
    query.select('#' + id).boundingClientRect();
    query.exec((res) => {
      if (this._unloaded || !res || !res[0] || !res[1]) return;
      if (this._snapTimer) { clearTimeout(this._snapTimer); this._snapTimer = null; }
      this._isSnapping = true;
      this.setData({ snapScrollTop: Math.max(0, Math.round(res[1].top - res[0].top)) });
      if (this._snapReleaseTimer) clearTimeout(this._snapReleaseTimer);
      this._snapReleaseTimer = setTimeout(() => { this._snapReleaseTimer = null; this._isSnapping = false; }, 600);
    });
  },

  goRoam() { wx.switchTab({ url: '/pages/roam/index' }); },
  goClubs() { wx.switchTab({ url: '/pages/talent/list/index' }); },
  goMerchantApply() { wx.navigateTo({ url: '/pages/merchant/apply/index' }); },
  goPublish() { wx.switchTab({ url: '/pages/template/index' }); },
  openXmasHub() { wx.navigateTo({ url: '/subpackageJourney/pages/xmas/index' }); },
  openXmasCity(e) {
    const id = e.currentTarget.dataset.id;
    const k = { sh: 0, hk: 1, mo: 5, bj: 8, sz: 9, gz: 11, cd: 12, qd: 13, tj: 14, xa: 15 }[id];
    if (k >= 0) wx.navigateTo(cyLoading.nav({ url: '/pages/topic/index/index?id=' + (9920001 + 100 * k) }));
    else if (id) wx.navigateTo(cyLoading.nav({ url: '/subpackageJourney/pages/xmas/city/index?city=' + encodeURIComponent(id) })); // review-1221 P1-11
  },
  // 横滑磁吸:步长写在 WXML 的 data-snap(推荐主题 662+27、附近活动 408+46、圣诞 577+27 rpx);首页 data-snap-ms 慢一代
  onRail(e) { railSnap.on(this, e); },
  onXmasRail(e) {
    railSnap.on(this, e);
    const left = (e.detail && e.detail.scrollLeft) || 0;
    const step = (this._rpx || 0.5) * (577 + 27);
    const page = Math.max(0, Math.min(this.data.xmasDots.length - 1, Math.round(left / step)));
    if (page !== this.data.xmasPage) this.setData({ xmasPage: page });
  },

  nextSplash() {
    if (!this.data.splashOn || this.data.splashOut) return;
    const next = this.data.splashIdx + 1;
    if (next >= this.data.ads.length) { this.endSplash(); return; }
    this.setData({ splashIdx: next });
    this._armSplash();
  },
  _armSplash(ms) {
    if (this._splashTimer) clearTimeout(this._splashTimer);
    this._splashTimer = setTimeout(() => this.nextSplash(), this.data.reducedMotion ? 1000 : (ms || SPLASH_WAIT_MS));
  },
  onSplashMeta(e) { const d = e && e.detail && Number(e.detail.duration); if (this.data.splashOn && d > 0) this._armSplash(Math.min(SPLASH_CAP_MS, Math.round(d * 1000) + 2000)); },
  // 开屏结束先整层淡出再卸(transitionend 收尾);减弱动效直接卸
  endSplash() {
    if (this._splashTimer) { clearTimeout(this._splashTimer); this._splashTimer = null; }
    if (!this.data.splashOn || this.data.splashOut) return;
    if (this.data.reducedMotion) this._finishSplash();
    else this.setData({ splashOut: true, splashVideo: false });
  },
  onSplashFaded(e) { if (this.data.splashOut && e && e.target && e.target.id === 'hxSplash') this._finishSplash(); },
  _finishSplash() {
    this.setData({ splashOn: false, splashVideo: false, splashOut: false }, () => {
      this._startHomeCanvases();
      if (XMAS_ON) this._maybeXmasPop();
    });
    this._maybeXmasPop();
  },
  onSplashVideoError() { this.nextSplash(); },
  _resumeSplash() {
    this._splashPaused = false;
    if (!this.data.splashOn) return;
    this._armSplash();
    if (!this.data.reducedMotion) this.setData({ splashVideo: true });
  },
  _checkSplashNetwork() {
    if (wx.getNetworkType) wx.getNetworkType({ success: r => { if (HERO_SLOW_NETWORKS.indexOf(r.networkType) >= 0) this.endSplash(); } });
  },

  _maybeXmasPop() {
    if (XMAS_ON && this._launches > 1 && onceToday('home_xmas_pop_day')) this.setData({ popOn: true });
  },
  closeXmasPop() {
    if (!this.data.popOn || this.data.popOut) return;
    if (this.data.reducedMotion) this.setData({ popOn: false });
    else this.setData({ popOut: true });
  },
  onPopFaded(e) { if (this.data.popOut && e && e.target && e.target.id === 'hxPop') this.setData({ popOn: false, popOut: false }); },
  openXmasFromPop() {
    this.closeXmasPop();
    this._scrollToSection('sec-xmas');
  },

  // 屏外 canvas 依次画点阵/吃豆人/针织底,导出成图后移除;动画都是 view
  _startHomeCanvases() {
    if (this._unloaded || this.data.splashOn) return;
    this._watchHomeArt();
    if (this._homeArtBusy || this.data.homeArtDone || typeof wx.createSelectorQuery !== 'function') return;
    this._homeArtBusy = true;
    const sys = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
    const dpr = Math.min(sys.pixelRatio || 2, 2);
    const query = wx.createSelectorQuery().in(this);
    query.select('#hxOff').fields({ node: true, size: true });
    query.select('#sec-pub .hx-kt').boundingClientRect();
    query.select('.hx-xc--pac').boundingClientRect();
    query.exec((res) => {
      const off = res && res[0];
      if (this._unloaded || !off || !off.node) { this._homeArtBusy = false; return; }
      const c = off.node;
      const ctx = c.getContext('2d');
      const size = (w, h) => { c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); };
      const save = (type) => new Promise((ok) => wx.canvasToTempFilePath({
        canvas: c, fileType: type, quality: 0.9,
        success: (r) => ok(r.tempFilePath), fail: () => ok(''),
      }));
      const out = {};
      const kt = res[1];
      if (kt && kt.width) {
        size(kt.width * dpr, kt.height * dpr);
        const pts = homeXmas.sampleText(ctx, c.width, c.height, ['城市', '主题'], Math.round(c.width / 40));
        out.confDots = homeXmas.confettiDots(pts.map((q) => [q[0] / dpr, q[1] / dpr]), kt.width, kt.height);
      }
      const pacCard = this.data.xmasOn && res[2];
      const s = pacCard && pacCard.width ? Math.ceil(pacCard.width * dpr / homeXmas.PAC_W) : 0;
      let chain = Promise.resolve();
      if (s) {
        chain = chain
          .then(() => { size(homeXmas.PAC_W * s, homeXmas.PAC_H * s); homeXmas.drawPacBase(ctx, s); return save('png'); })
          .then((src) => { out.pacBase = src; size(7 * s, 7 * s); homeXmas.drawPacSprite(ctx, s, 0, 0, 0); return save('png'); })
          .then((src) => { out.pacSprites = [src]; size(7 * s, 7 * s); homeXmas.drawPacSprite(ctx, s, 1, 0, 0); return save('png'); })
          .then((src) => { out.pacSprites.push(src); });
      }
      if (this.data.xmasOn) {
        chain = chain.then(() => {
          size(off.width * dpr, off.height * dpr);
          ctx.scale(dpr, dpr);
          homeXmas.drawKnit(ctx, off.width, off.height);
          return save('jpg');
        }).then((src) => { out.knitSrc = src; });
      }
      chain.then(() => {
        this._homeArtBusy = false;
        if (this._unloaded) return;
        this.setData({
          homeArtDone: true, confDots: out.confDots || [], pacBase: out.pacBase || '',
          pacSprites: out.pacSprites || [], knitSrc: out.knitSrc || '',
        }, () => this._homeArtTick());
      });
    });
  },

  _watchHomeArt() {
    if (this._artObs || typeof this.createIntersectionObserver !== 'function') return;
    this._artObs = [['#sec-pub', '_pubVis'], ['#sec-xmas', '_xmasVis']].map((pair) => {
      const ob = this.createIntersectionObserver();
      ob.relativeToViewport().observe(pair[0], (r) => { this[pair[1]] = r.intersectionRatio > 0; this._homeArtTick(); });
      return ob;
    });
  },

  _homeArtTick() {
    if (this._unloaded || this._homeLocationHidden || !this.data.homeArtDone) return;
    if (this.data.reducedMotion) {
      if (!this.data.confOn) this.setData({ confOn: true });
      return;
    }
    if (this._pubVis && !this._confTimer) {
      const flip = () => {
        const on = !this.data.confOn;
        this.setData({ confOn: on });
        this._confTimer = this._pubVis && !this._homeLocationHidden ? setTimeout(flip, on ? 3600 : 1600) : null;
      };
      this._confTimer = setTimeout(flip, 60);
    }
    if (this._xmasVis && !this._pacTimer && this.data.pacBase) {
      this._pacTimer = setInterval(() => {
        if (!this._xmasVis || this._homeLocationHidden) { clearInterval(this._pacTimer); this._pacTimer = null; return; }
        const step = (this.data.pacStep + 1) % homeXmas.PAC_STEPS;
        this.setData({ pacStep: step, pacAt: homeXmas.pacStyle(step) });
      }, 140);
    }
  },

  // 滚动容器触底 → feed 分页加载
  onPagerLower() {
    this.onReachBottom();
  },

  // ========== /整屏分页 ==========

  onShareAppMessage: function (res) {
    if (res.from === 'button') {
      const dataset = res.target.dataset;
      const shareType = dataset.type;
      const id = dataset.id;
      const name = dataset.name;
      const imageUrl = dataset.img;
      
      let path = '';
      let title = '';
      
      if (shareType === 'topic') {
        path = `/pages/topic/index/index?id=${id}`;
        title = name ? `推荐路线：${name}` : '';
      } else if (shareType === 'activity') {
        const activityShare = buildActivityShare({ id, name: name ? `推荐场次：${name}` : '', imgUrl: imageUrl });
        path = activityShare.path;
        title = activityShare.title;
      }
      
      // r17-L24 c8 P2-4:当前基础库不再回调 success / fail,删掉不会触发的「分享成功」提示
      return { title: title || '城瘾 · 城市剧情定向，边走边解谜', path: path || '/pages/index/index', imageUrl: imageUrl };   // r17 分享标题不留空(空标题微信只写小程序名)
    }
    // 第七轮 C 第 3 项:固定卡片图,不让微信截首页;r17-L24:标题说清是什么(不附任何分享奖励)
    return { title: '城瘾 · 城市剧情定向，边走边解谜', path: '/pages/index/index', imageUrl: ROAM_SHARE_COVER };
  },

  goActivity: function (e) {
    const id = e.currentTarget.dataset.id;
    if (id) openScene('play-activity-detail', { id });
  },

  onImgFadeLoad(e) { imgFade.onImgFadeLoad.call(this, e) },
  onImgRenditionError(e) { imageUrl.onImgRenditionError.call(this, e) }, // 缩略图出错退回原图一次 + 会话熔断
  goTickets() { if (this._goT) return; this._goT = 1; cyLoading.show(); const end = () => { this._goT = 0; cyLoading.hide(); }; wx.navigateTo({ url: '/subpackageMember/signup/index', success: end, fail: () => { end(); cyToast('网络不好，再点一次'); } }); }, // 先给加载
  goTopic: function (e) {
    wx.navigateTo({
      url: '/pages/topic/index/index?id=' + e.currentTarget.dataset.id,
    })
  },

  getUserData: function () {
    const that = this;
    const memberId = normalizeMemberId(app.getUserID());
    // L10-021:人在活动分栏时换了账号，重拉这一栏
    if (homeAccountChanged(that, memberId) && String(that.data.activeTab) === '1' && !that._loadingPageData) {
      that._bottomActivityPageNo = 1;
      that.loadBottomActivityList(1, true);
    }
    const requestEpoch = capturePrivateRequest(that, memberId);
    if (!that._getUserDataRetryCount) that._getUserDataRetryCount = 0;
    if (!memberId) {
      // 游客是合法状态,不能误报成过期。
      that._getUserDataRetryCount = 0;
      return;
    }
    that._userFetchEpoch = that._showEpoch || 0;
    app.sendRequest({
      hideLoading: true,
      url: '/api/user/info',
      data: { member_id: memberId },
      method: "POST",
      success: function (res) {
        if (!isCurrentPrivateRequest(that, memberId, requestEpoch)) return;
        if (res && res.code == "200" && res.data && typeof res.data === 'object' && !Array.isArray(res.data)) {
          that._getUserDataRetryCount = 0;  // 成功后重置,避免下次调用从陈旧计数开始
          // 兜底：覆盖跨设备升级商户的场景(原 onShow 里单独再发一次 /api/user/
          if (res.data.role && wx.getStorageSync('debug_user_view') !== 'user') {
            app.setUserRole(res.data); // 回填含能力快照(role+isClubLeader...)
            // 能力模型:不再因 isClubLeader 自动跳管理台;主理人仍走首页。
            if (policy.isMerchantView({ role: res.data.role, userType: res.data.userType })) {
              app.setUserType(2);
              goMerchantHome();
              return;
            }
          }
          // F-L5C-04/F-W1-14:首页不主动索取手机号。
          // V-15:头像过 getImgUrl;本会话刚改过头像/昵称时不让旧 /api/user/info 倒灌
          const latestMember = identitySync.latestIdentity('member');
          const effectiveAvatarRaw = (latestMember && latestMember.avatar) || res.data.avatar;
          const userInfo = visibleHomeUser(res.data, avatarSrc(effectiveAvatarRaw, app.getImgUrl && app.getImgUrl.bind(app)));
          if (latestMember && latestMember.nickname) userInfo.nickname = latestMember.nickname;
          that.setData({ userInfo: userInfo });
        } else if (res && res.code == "401") {
          // L10-023:页面层最多再重登一次,仍 401 就停在游客态。
          if (that._getUserDataRetryCount < 1) { that._getUserDataRetryCount += 1; that.firstLogin(); }
        } else {
          // L10-022:不再 setOpenID(null),免得推高会话 revision 误判登录变更。
          app.tips((res && res.msg) || '用户信息加载失败');
        }
      },
      fail: function (res) {
        if (!isCurrentPrivateRequest(that, memberId, requestEpoch)) return;
      }
    })
  },
  
  firstLogin: function (e) {
    // 委托单航班登录管理器(与 app.reLogin/sendRequest 401 共享在途锁),
    // 由 session-manager 统一解析双层 data 并对「无 data」做空值
    var that = this;
    invalidatePrivateRequests(that);
    app.reLogin(function (ok) {
      if (ok) {
        that.loadPageData();
      }
    });
  },

  // 重试:cy-error 的 retry 事件带 data-list=<listName>,回放该列表最后一次请求。
  retryList: function (e) {
    const listName = e.currentTarget.dataset.list;
    const req = this._listReq && this._listReq[listName];
    if (!req) return;
    this.getListData(listName, req.url, req.params, req.processor);
  },

  getListData: function (listName, url, params, dataProcessor = null) {
    const that = this;
    // 记下请求参数,失败后 cy-error 的重试才有的可重放
    that._listReq = that._listReq || {};
    that._listReq[listName] = { url: url, params: params, processor: dataProcessor };
    that._listControls = that._listControls || Object.create(null);
    that._listEpoch = that._listEpoch || Object.create(null);
    const requestEpoch = (that._listEpoch[listName] || 0) + 1;
    that._listEpoch[listName] = requestEpoch;
    const isCurrent = function () { return that._listEpoch[listName] === requestEpoch; };
    const previous = that._listControls[listName];
    if (previous && typeof previous.abort === 'function') previous.abort();
    delete that._listControls[listName];
    that.setData({
      ['listLoading.' + listName]: true,
      ['listErr.' + listName]: !!((that.data.listLoaded || {})[listName] && (that.data.listErr || {})[listName]), // H-03b:落地过的区刷新时留着原错误态,等结果再换
    });

    // 失败标记:发起新请求时先清掉旧错误并显示 loading
    const markErr = function (why) {
      if (!isCurrent()) return;
      console.error('[index] 列表加载失败');
      that.setData({ ['listErr.' + listName]: true });
    };

    let settled = false;
    const control = app.sendRequest({
      hideLoading: true,
      url: url,
      method: "POST",
      auth: false,
      data: params,
      success: function (res) {
        if (!isCurrent()) return;
        if (res && res.code == "200" && res.data && isRecordList(res.data.rows)) {
          let list = res.data.rows;
          
          // L10-121:日期整形只在 index-format 一处
          indexFormat.shapeListDates(list, true);
          // L10-122:没传坐标不展示距离;只留正数实测值。
          const measuredDistance = requestIncludedCoordinates(params);
          for (let i = 0; i < list.length; i++) {
            if (list[i]['startDate']) {
              // 初始化倒计时
              const r = fmtRemain(list[i]['startDate']);
              list[i]['remainingTime'] = r.remainingTime;
              list[i]['started'] = r.started;
            }
            list[i]['distance'] = measuredDistance ? distanceTextFromMeters(list[i]['distance']) : '';
          }
          
          if (dataProcessor && typeof dataProcessor === 'function') {
            list = dataProcessor(list);
          }

          // 2026-12-02 业主:所在城市无内容时回落全国列表
          if ((listName === 'recommendedTopicList' && !list.length && params && params.city_keyword)
            || (listName === 'nearbyActivityList' && !list.length && params && params.city_keyword)) {
            const fallbackParams = Object.assign({}, params);
            delete fallbackParams.city_keyword;
            that.getListData(listName, url, fallbackParams, dataProcessor);
            return;
          }
  
          list = decorateImgs(list);   // 多图拆分 imgArr → imgList/cover

          const dataObj = {};
          // 编辑精选只喂给 _buildRecoHero，模板不渲染 recommendedTopicList 本身。
          if (listName === 'recommendedTopicList') that.data.recommendedTopicList = list;
          else dataObj[listName] = list;
          dataObj['listErr.' + listName] = false; enterHomeListMotion(that, 'pm_' + listName); // 2026-10-23:列表到达时依次浮上来(H-02:只在首屏入场一次,下拉刷新不再藏起来重播)
          that.setData(dataObj, function () {
            if (listName === 'recommendedTopicList') that._buildRecoHero();
          });

          // 如果是即将上线列表，确保定时器正在运行
          if (listName === 'upcomingActivityList' && list.length > 0) {
            that.ensureCountdownTimerRunning();
          }
        } else {
          // 非 200 也是失败:原码直接落地不管
          markErr(res && res.msg ? res.msg : '列表加载失败，请下拉刷新');
        }
      },
      // 原为空 fail:{} —— 列表停在 [] 且无任何标记,wxml 于是渲染
      // 「正在你周围搜寻可点亮的节点…」/「正在为你匹配专属主题…」,
      // 断网时页面永久假装自己在加载,既不报错也不给重试。
      fail: function (res) {
        markErr(res && res.errMsg);
      },
      complete: function () {
        settled = true;
        if (!isCurrent()) return;
        delete that._listControls[listName];
        const loaded = Object.assign({}, that.data.listLoaded); loaded[listName] = true; that.setData({ ['listLoading.' + listName]: false, listLoaded: loaded });
      },
    });
    if (!settled && isCurrent() && control && typeof control.abort === 'function') {
      that._listControls[listName] = control;
    }
  },

  // 日期展示统一走 utils/index/index-format.js。
  // 加载底部主题列表
loadBottomTopicList: function(pageNo, isRefresh = false) {
  const that = this;
  
  if (that.data.isBottomLoading && !isRefresh) return;
  // 只认最后一次刷新,更早回来的作废。
  const requestEpoch = (that._bottomTopicEpoch || 0) + 1;
  that._bottomTopicEpoch = requestEpoch;
  const isCurrent = function () { return that._bottomTopicEpoch === requestEpoch; };
  
  that.setData({ isBottomLoading: true });
  
  app.sendRequest({
    hideLoading: isRefresh,
    url: '/api/topic/list',
    method: "POST",
    auth: false,
    data: {
      pageNum: pageNo,
      pageSize: HOME_FEED_PAGE_SIZE,
      sort_type: 1,
    },
    success: function (res) {
      if (!isCurrent()) return;
      if (!(res && res.code == "200" && res.data && isRecordList(res.data.rows))) {
        // A-14-2:原来只弹一次 toast,信息流底部仍是空的、用户没有任何重试入口。
        // 失败落「失败页」标记,由列表底部的 cy-inline-error 承接并可原地重试。
        that.setData({ isBottomLoading: false, bottomTopicFailedPage: pageNo });
        return;
      }
      {
        let list = res.data.rows.filter((row) => !isCarol(row && row.id));
        const total = res.data.total || 0;
        
        
        // L10-121
        indexFormat.shapeListDates(list);
        
        // 计算总页数
        const totalPages = Math.ceil(total / HOME_FEED_PAGE_SIZE);
        that._bottomTopicPageNo = pageNo;
        // 这一页全是圣诞颂歌:接着取下一页,别让列表停在空白
        if (!list.length && totalPages > pageNo) {
          that.setData({ isBottomLoading: false });
          that.loadBottomTopicList(pageNo + 1, isRefresh);
          return;
        }
        
        if (isRefresh) {
          enterHomeListMotion(that, 'pmFeed'); // 刷新时替换数据(2026-10-23:新的一页依次浮上来;H-02 只首屏一次)
          that.setData({
            bottomTopicList: decorateImgs(list),
            hasMoreBottomTopic: totalPages > pageNo
          });
        } else {
          // 加载更多只按数组路径回传新增行(P0-4)
          that.setData(Object.assign(
            {
              hasMoreBottomTopic: totalPages > pageNo
            },
            appendByIndex('bottomTopicList', that.data.bottomTopicList.length, decorateImgs(list))
          ));
        }
      }
      that.setData({ isBottomLoading: false, bottomTopicFailedPage: 0, 'listLoaded.bottomTopicList': true });
    },
    fail: function (res) {
      if (!isCurrent()) return;
      // A-14-2:网络失败同样落行内重试,不再只弹一次 toast。
      that.setData({ isBottomLoading: false, bottomTopicFailedPage: pageNo });
    }
  })
},
// 加载底部活动列表
loadBottomActivityList: function(pageNo, isRefresh = false) {
  const that = this;
  
  if (that.data.isBottomLoading && !isRefresh) return;
  const requestEpoch = (that._bottomActivityEpoch || 0) + 1;
  that._bottomActivityEpoch = requestEpoch;
  const isCurrent = function () { return that._bottomActivityEpoch === requestEpoch; };
  
  that.setData({ isBottomLoading: true });
  
  app.sendRequest({
    hideLoading: isRefresh,
    url: '/api/activity/list',
    method: "POST",
    auth: false,
    data: {
      is_my: 0,
      pageNum: pageNo,
      pageSize: HOME_FEED_PAGE_SIZE,
      sort_type: 1,
      status: 1,
    },
    success: function (res) {
      if (!isCurrent()) return;
      if (!(res && res.code == "200" && res.data && isRecordList(res.data.rows))) {
        // A-14-2:同主题列表,失败落行内重试。
        that.setData({ isBottomLoading: false, bottomActivityFailedPage: pageNo });
        return;
      }
      {
        let list = res.data.rows.filter((row) => !isCarol(row && row.topicId));
        const total = res.data.total || 0;
        
        
        // L10-121
        indexFormat.shapeListDates(list);
        
        // 计算总页数
        const totalPages = Math.ceil(total / HOME_FEED_PAGE_SIZE);
        that._bottomActivityPageNo = pageNo;
        // 这一页全是圣诞颂歌:接着取下一页,别让列表停在空白
        if (!list.length && totalPages > pageNo) {
          that.setData({ isBottomLoading: false });
          that.loadBottomActivityList(pageNo + 1, isRefresh);
          return;
        }
        
        if (isRefresh) {
          enterHomeListMotion(that, 'pmFeed'); // 刷新时替换数据(2026-10-23:新的一页依次浮上来;H-02 只首屏一次)
          that.setData({
            bottomActivityList: decorateImgs(list),
            hasMoreBottomActivity: totalPages > pageNo
          });
        } else {
          // 加载更多只按数组路径回传新增行(P0-4)
          that.setData(Object.assign(
            {
              hasMoreBottomActivity: totalPages > pageNo
            },
            appendByIndex('bottomActivityList', that.data.bottomActivityList.length, decorateImgs(list))
          ));
        }
      }
      that.setData({ isBottomLoading: false, bottomActivityFailedPage: 0, 'listLoaded.bottomActivityList': true });
    },
    fail: function (res) {
      if (!isCurrent()) return;
      // A-14-2:网络失败同样落行内重试,不再只弹一次 toast。
      that.setData({ isBottomLoading: false, bottomActivityFailedPage: pageNo });
    }
  })
},
  /**
   * 页面上拉触底事件的处理函数
   */
  onReachBottom() {
    const that = this;

    
    if (that.data.activeTab === '0') {
      // 主题列表触底
      if (that.data.hasMoreBottomTopic && !that.data.isBottomLoading) {
        const nextPage = (that._bottomTopicPageNo || 1) + 1;
        that.loadBottomTopicList(nextPage);
      } else {
        // 只在确实没有更多数据时显示提示
        if (!that.data.hasMoreBottomTopic && that.data.bottomTopicList.length > 0) {
          cyToast('没有更多了', { duration: 1500 });
        }
      }
    } else if (that.data.activeTab === '1') {
      // 活动列表触底
      if (that.data.hasMoreBottomActivity && !that.data.isBottomLoading) {
        const nextPage = (that._bottomActivityPageNo || 1) + 1;
        that.loadBottomActivityList(nextPage);
      } else {
        // 只在确实没有更多数据时显示提示
        if (!that.data.hasMoreBottomActivity && that.data.bottomActivityList.length > 0) {
          cyToast('没有更多了', { duration: 1500 });
        }
      }
    }
  },

  // A-14-2:底部信息流行内重试。按失败页原样重来
  // 第 N 页失败按翻页口径续拉(追加),不改变既有分页语义。
  retryBottomTopic() {
    const failedPage = this.data.bottomTopicFailedPage || 1;
    this.loadBottomTopicList(failedPage, failedPage === 1);
  },

  retryBottomActivity() {
    const failedPage = this.data.bottomActivityFailedPage || 1;
    this.loadBottomActivityList(failedPage, failedPage === 1);
  },

  getHomeCityLocation(opts) {
    if (this._unloaded || this._homeLocationHidden) return;
    const scope = beginHomeLocationRequest(this, opts);
    if (!(Number(scope.memberId) > 0) || !scope.authorization || scope.authorization === 'dev-token') {
      endHomeLocationRequest(this, scope);
      const guestCity = this.data.city || homeCity.readLastCity();
      this.setData({ city: guestCity, cityManual: false, cityPicker: true, cityPickerIndex: homeCity.CITY_OPTIONS.indexOf(guestCity) });
      this._loadCityLists();
      return;
    }
    const that = this;
    this.setData({ city: this.data.city || homeCity.readLastCity(), cityManual: false, cityPicker: false });
    this._loadCityLists();
    // Round5 #7:记过「暂不定位」就到此为止,等用户点城市再问
    if (!scope.userInitiated && homeCity.readLocationDeclined()) {
      endHomeLocationRequest(this, scope);
      if (!this.data.city) applyCityFallback(this);
      return;
    }
    app.sendRequest({
      url: '/api/compliance/consents/latest',
      method: 'POST',
      data: JSON.stringify({ docType: 'privacy_policy', scene: 'home_city_location' }),
      header: { 'Content-Type': 'application/json' },
      hideLoading: true,
      autoErrorToast: false,
      success(res) {
        if (!isCurrentLocationRequest(that, scope)) return;
        if (!res || Number(res.code) !== 200) { showHomeCityLocationError(that, scope, 'consent'); return; }
        const previous = res.data;
        if (previous && previous.docType === 'privacy_policy' && previous.scene === 'home_city_location'
            && previous.eventType === 'REVOKE') { endHomeLocationRequest(that, scope); return; }
        if (isHomeCityAgreement(res.data)) {
          scope.consentRequestId = res.data.requestId;
          that.executeHomeCityLocation(scope);
        } else {
          that.requestHomeCityConsent(scope);
        }
      },
      successStatusAbnormal() { showHomeCityLocationError(that, scope, 'consent'); },
      fail() { showHomeCityLocationError(that, scope, 'consent'); }
    });
  },

  requestHomeCityConsent(scope) {
    if (!isCurrentLocationRequest(this, scope)) return;
    if (this.data.privacyGateShow || (app.getUsageConsent && !app.getUsageConsent().granted())) { endHomeLocationRequest(this, scope); return; } // P-38:隐私闸未关不叠定位弹窗,同意后 onPrivacyGateSettled 会重新发起
    if (scope.gateCoversLocation) { this.recordHomeCityConsent(scope); return; } // P-38:隐私闸已一并同意定位
    // x-fix6 L2-1:不再用居中弹窗盖住 feed
    this._locationPromptScope = scope;
    this.setData({ locationPrompt: {
      title: '首页城市定位',
      content: '精确位置会发送给城瘾以确定首页城市，之后自动定位，不用于附近排序。',
      confirmText: '同意定位',
      cancelText: '暂不定位'
    } });
  },

  onLocationPromptAgree() { this.settleLocationPrompt(true); },
  onLocationPromptDecline() { this.settleLocationPrompt(false); },
  settleLocationPrompt(confirm) {
    const scope = this._locationPromptScope;
    this._locationPromptScope = null;
    if (this.data.locationPrompt) this.setData({ locationPrompt: null });
    if (!scope || !isCurrentLocationRequest(this, scope)) return;
    homeCity.saveLocationDeclined(!confirm);
    if (!confirm) { endHomeLocationRequest(this, scope); if (!this.data.city) applyCityFallback(this); return; }
    this.recordHomeCityConsent(scope);
  },

  recordHomeCityConsent(scope) {
    const that = this;
    Promise.resolve().then(() => {
      if (!isCurrentLocationRequest(that, scope)) return null;
      return app.recordConsent({ docType: 'privacy_policy', scene: 'home_city_location', eventType: 'AGREE' });
    }).then(saved => {
      if (!isCurrentLocationRequest(that, scope)) return;
      const row = saved && saved.response && saved.response.data;
      if (!saved || !saved.response || Number(saved.response.code) !== 200
          || saved.requestId !== (row && row.requestId) || !isHomeCityAgreement(row)) {
        throw new Error('城市定位同意记录未完成');
      }
      scope.consentRequestId = row.requestId;
      that.executeHomeCityLocation(scope);
    }).catch(() => {
      if (!isCurrentLocationRequest(that, scope)) return;
      endHomeLocationRequest(that, scope);
      cyToast('定位同意记录未保存，请重试');
    });
  },

  executeHomeCityLocation(scope) {
    if (!isCurrentLocationRequest(this, scope)) return;
    if (!scope.consentRequestId) { endHomeLocationRequest(this, scope); return; }
    if (typeof wx.getLocation !== 'function') { showHomeCityLocationError(this, scope, 'device'); return; }
    const that = this;
    cyLoading.show('确定城市中...');
    this._locationLoadingEpoch = scope.epoch;
    wx.getLocation({
      type: 'gcj02',
      success(res) {
        hideLocationLoading(that, scope);
        if (!isCurrentLocationRequest(that, scope)) return;
        const latitude = res && res.latitude;
        const longitude = res && res.longitude;
        if (!Number.isFinite(latitude) || !Number.isFinite(longitude)
            || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) {
          showHomeCityLocationError(that, scope, 'device'); return;
        }
        that.reverseGeocode(latitude, longitude, scope);
      },
      fail(err) {
        const msg = String((err && err.errMsg) || '');
        if (/auth deny|authorize|permission|system permission|location service|频繁/i.test(msg)) offerLocationSettings(that, scope);
        else showHomeCityLocationError(that, scope, 'device');
      }
    });
  },

  reverseGeocode(latitude, longitude, scope) {
    const that = this;
    if (!isCurrentLocationRequest(this, scope) || !scope.consentRequestId) return;
    app.sendRequest({
      url: '/api/map/reverse-geocode',
      method: 'POST',
      hideLoading: true,
      autoErrorToast: false,
      data: { latitude: latitude, longitude: longitude },
      success(res) {
        if (!isCurrentLocationRequest(that, scope)) return;
        const data = res && Number(res.code) === 200 && res.data;
        const city = data && data.city;
        if (typeof city === 'string' && city.trim()) { endHomeLocationRequest(that, scope); that._homeCityResolved = true; that.setData({ city: city.trim(), cityManual: false }); homeCity.saveLastCity(city.trim()); that._loadCityLists(); return; }
        if (data && data.manualInputRequired) { offerManualCity(that, scope, data.reason); return; }
        showHomeCityLocationError(that, scope, 'empty');
      },
      successStatusAbnormal() { showHomeCityLocationError(that, scope, 'network'); },
      fail() { showHomeCityLocationError(that, scope, 'network'); }
    });
  },

  // 手动选择城市:仅本地展示,不上传位置、不写同意记录。
  onManualCityChange(e) {
    const idx = Number(e && e.detail && e.detail.value);
    const city = String(homeCity.CITY_OPTIONS[idx] || '').trim();
    if (!city) return;
    this._homeCityResolved = true;
    this._locationEpoch = (this._locationEpoch || 0) + 1;
    this._locationRequestInFlight = false;
    this._resumeHomeLocation = false;
    this._locationResumeOpts = null;
    if (this._locationLoadingEpoch != null) {
      this._locationLoadingEpoch = null;
      cyLoading.hide();
    }
    this.setData({ city: city, cityManual: false, cityPickerIndex: idx });
    homeCity.saveLastCity(city);
    this._loadCityLists();
  },

  // V-01:用户主动点城市重新定位，失败时才提示。
  onTapHomeCity() {
    this.getHomeCityLocation({ userInitiated: true });
  },

  // 第九轮 m1-9:卡上「地点」一点开地图;没有地点照旧进详情(放文件尾
  onAddressTap: function (e) {
    const d = e.currentTarget.dataset;
    if (d.address) openAddress().openFromEvent(e);
    else if (d.kind === 'topic') this.goTopic(e);
    else this.goActivity(e);
  },
})

// 服务端 MAP_UNAVAILABLE / MAP_RATE_LIMITED:不再死胡同,露出手动选城市入口。
function offerManualCity(page, scope, reason) {
  hideLocationLoading(page, scope);
  if (!isCurrentLocationRequest(page, scope)) return;
  endHomeLocationRequest(page, scope);
  if (!page.data.city) applyCityFallback(page);
  if (scope.userInitiated) cyToast(reason === 'MAP_RATE_LIMITED' ? '定位请求较频繁，请手动选择城市' : '暂时无法自动识别城市，请手动选择');
}

// 权限被拒/系统定位关闭:只引导打开设置一次(本页面实例内)。
function offerLocationSettings(page, scope) {
  hideLocationLoading(page, scope);
  if (!isCurrentLocationRequest(page, scope)) return;
  endHomeLocationRequest(page, scope);
  if (!scope.userInitiated) { if (!page.data.city) applyCityFallback(page); return; }
  if (page._locationSettingsOffered) { cyToast(homeCity.message('device')); return; }
  page._locationSettingsOffered = true;
  modal.show({
    title: '需要定位权限',
    content: '无法获取位置。请确认已开启手机定位，并在设置中允许小程序使用位置信息。',
    confirmText: '去设置',
    cancelText: '暂不',
    success(result) {
      if (!result.confirm || !isCurrentLocationRequest(page, scope) || typeof wx.openSetting !== 'function') return;
      wx.openSetting({
        success(setting) {
          const granted = setting && setting.authSetting && setting.authSetting['scope.userLocation'];
          if (granted && isCurrentLocationRequest(page, scope)) page.getHomeCityLocation();
        }
      });
    }
  });
}
