const api = require('../../utils/journey-api.js');
const view = require('../../utils/journey-view.js');
const shareCard = require('../../utils/share-card.js');
const motion = require('../../../utils/motion.js');
const { countIn } = require('../../../utils/page-motion.js');
const { readReducedMotion } = require('../../../utils/motion-preference.js');
const { ticketWalletUrl } = require('../../utils/ticket-wallet-url.js');
const finishOffer = require('../../utils/finish-offer.js');
const analytics = require('../../../utils/analytics.js');
const { isMerchantView } = require('../../../utils/roleGuard.js');
const toast = require('../../../utils/toast.js');
const modal = require('../../../utils/modal.js');
const settlePublic = require('../../utils/settle-public.js');
const app = getApp();

function queryText(value) {
  if (!value) return '';
  try { return decodeURIComponent(String(value)); } catch (e) { return ''; }
}

/* r2-finish 结算流程 → l-after(2026-11-10)按业主批准的原型改:整局走完后 总览 → 排行榜(导航栏以下的近全屏弹层,只有 全体 / 队内)
 * → 评价(五星 + 标签片 + 一句话,可跳过)→ 分享(帖文 / 故事卡,底部一行 分享 + 完成)。
 * 只读服务端事实:战报 /api/play/player-journey/report;评价走既有 /api/comment/add(owner_type 1 主题 / 2 场次)。
 * 微信分享卡片图仍用隐藏画布按同一版式画(onShareAppMessage imageUrl);「保存图片 / 分享视频」按业主「底部只有一行:分享 + 完成」撤掉。 */

const STEPS = ['overview', 'rate', 'share', 'rank'];
const MAX_REVIEW = 500;
// 评价标签片(proto st-rate):点中的随文字一起提交,提交时写在正文前面
const TAGS = ['故事好', '地点选得好', '谜题有意思', '路太远', '提示不够', '太难了'];
const DEFAULT_DIMS = [
  { key: 'story', label: '故事氛围', value: 0 },
  { key: 'play', label: '互动玩法', value: 0 },
  { key: 'route', label: '路线实景', value: 0 },
];
const ENTER_MS = 34;
const SCORE_COUNT_AT = 1100;

function landingPath(token) {
  return '/subpackageJourney/pages/landing/index?k=r&t=' + encodeURIComponent(token);
}

function navTopPx() {
  const g = (app && app.globalData) || {};
  return (g.statusBarHeight || 20) + (g.navBarHeight || 44);
}

Page({
  data: {
    state: 'loading', stateKind: 'loading', stateTitle: '加载中', stateCta: '',
    step: 'overview', stepIndex: 0, steps: STEPS, navTop: 64, reduced: false,
    report: null, offer: null, topicName: '', heroMedalSrc: '', medalImgBroken: false, ovOn: false, soK: null, rankOn: false,
    stars: 0, starList: [1, 2, 3, 4, 5], dimRatings: DEFAULT_DIMS.map(d => Object.assign({}, d)), spoiler: false, tags: TAGS.map(label => ({ label, on: false })), review: '', reviewMax: MAX_REVIEW, rateBusy: false, rateError: '', thanks: false,
    shareImage: '', shareKind: 'post', shareTabs: [{ key: 'post', label: '帖文' }, { key: 'story', label: '故事' }], saveBusy: false,
    privacyGateShow: false
  },

  onLoad(options) {
    if (typeof wx !== 'undefined' && typeof wx.showShareMenu === 'function') {
      try { wx.showShareMenu({ menus: ['shareAppMessage', 'shareTimeline'] }); } catch (e) {}
    }
    const o = options || {};
    this._query = {
      activityId: view.isId(o.activityId) ? o.activityId : '',
      topicId: view.isId(o.topicId) ? o.topicId : '',
      runId: view.isId(o.runId) ? o.runId : ''
    };
    this._open = STEPS.indexOf(o.step) > 0 ? o.step : '';   // z54:完成面板直达某一步,返回回完成面板
    this.setData({ topicName: queryText(o.topicName), navTop: navTopPx(), reduced: !!readReducedMotion() });
    // r17-L05 ①:朋友圈卡(pub=1)或单页模式不读需要登录的战报:单页显示公开纪念卡,完整模式转到公开详情页
    if (settlePublic.isPublicOpen(o)) { this._openPublic(o); return; }
    if (!this._query.activityId && !this._query.topicId) {
      this.setData({ state: 'missing', stateKind: 'missing-param', stateTitle: '链接已失效', stateCta: '返回' });
      return;
    }
    // L09-159:只有战报页刚交来的同一局结束战报才直接用;直链没有交接时仍去读。
    if (this._applyReportHandoff(o)) return;
    this.reload();
  },

  _openPublic(o) {
    const url = settlePublic.publicTarget(o);
    if (!url) { this.setData({ state: 'missing', stateKind: 'missing-param', stateTitle: '链接已失效', stateCta: '返回' }); return; }
    if (!settlePublic.isSinglePage()) { wx.redirectTo({ url }); return; }
    const c = settlePublic.publicCard(this.data.topicName);
    this.setData({ state: 'public', stateKind: 'success', stateTitle: c.title, stateSub: c.sub });
  },

  /** 分享步骤进场时要一次推广凭据,朋友圈卡(同步 query)和好友卡共用;失败就是普通分享 */
  _ensureShareRef() {
    const r = this.data.report || {}, id = r.activityId || r.topicId;
    if (!this._refAsk && view.isId(id) && app.getUserID && app.getUserID()) {
      this._refAsk = api.issueReferral(app, r.activityId ? 2 : 1, id).then((res) => {
        if (api.ok(res) && res.data && res.data.token) this._shareRef = String(res.data.token); else this._refAsk = null;
        return res;
      }, () => { this._refAsk = null; });
    }
    return this._refAsk || Promise.resolve(null);
  },

  _applyReportHandoff(options) {
    if (!options || String(options.handed) !== '1') return false;
    const hand = this._takeReportHandoff();
    if (!hand) return false;
    if (hand.topicName && !this.data.topicName) this.setData({ topicName: hand.topicName });
    this._showReport(hand.report);
    return true;
  },

  _takeReportHandoff() {
    let pages = [];
    try { pages = getCurrentPages() || []; } catch (e) { return null; }
    const candidates = [];
    if (pages.length >= 2) candidates.push(pages[pages.length - 2]);
    if (pages.length >= 1) candidates.push(pages[pages.length - 1]);
    const q = this._query || {};
    const same = (a, b) => String(a || '') === String(b || '');
    for (let i = 0; i < candidates.length; i++) {
      const page = candidates[i];
      if (!page || page === this || !page._settleHandoff) continue;
      const route = page.route || page.__route__ || '';
      if (route && route.indexOf('pages/report/index') < 0) continue;
      const hand = page._settleHandoff;
      if (!hand.report || hand.report.finished !== true) { page._settleHandoff = null; continue; }
      const reportRun = hand.report.runId ? String(hand.report.runId) : '';
      if (!same(hand.activityId, q.activityId) || !same(hand.topicId, q.topicId) || !same(hand.runId, q.runId) || !same(reportRun, q.runId)) continue;
      page._settleHandoff = null;
      return hand;
    }
    return null;
  },

  onUnload() { this._gone = true; this._unloaded = true; this._clearTimers(); this._freeCard(); },
  /** BUG-17b:分享卡画布(×dpr)与解出的勋章 / 字标图在逻辑层原生堆,页面卸了不等 GC */
  _freeCard() {
    [this._medalCache, this._logo].forEach((im) => { try { if (im) { im.onload = im.onerror = null; im.src = ''; } } catch (e) { /* 已释放 */ } });
    try { if (this._cv) { this._cv.width = 0; this._cv.height = 0; } } catch (e) { /* 已释放 */ }
    this._medalCache = this._logo = this._cv = null;
  },
  _clearTimers() { (this._timers || []).forEach(clearTimeout); this._timers = []; },
  _later(fn, ms) {
    if (typeof setTimeout !== 'function') { fn(); return; }
    this._timers = this._timers || [];
    this._timers.push(setTimeout(() => { if (!this._gone) fn(); }, ms));
  },

  reload() {
    const epoch = this._epoch = (this._epoch || 0) + 1;
    this.setData({ state: 'loading', stateKind: 'loading', stateTitle: '加载中', stateCta: '' });
    api.report(app, this._query).then(res => {
      if (epoch !== this._epoch || this._gone) return;
      const code = res && (res.httpStatus === 401 || res.code == 401) ? 401 : Number(res && res.code);
      if (code === 401) { this.setData({ state: 'auth', stateKind: 'no-permission', stateTitle: '登录后查看结算', stateCta: '登录' }); return; }
      if (!api.ok(res) || !res.data) {
        const gone = res && (res.reasonCode === 'RUN_NOT_FOUND');
        this.setData({ state: 'error', stateKind: gone ? 'not-found' : 'data', stateTitle: gone ? '这一局不存在或无权查看' : '结算暂未加载', stateCta: gone ? '' : '重新加载' });
        return;
      }
      const report = view.reportView(res.data);
      if (report && report.medalImg && app && typeof app.getImgUrl === 'function') {
        report.medalImg = app.getImgUrl(report.medalImg);
      }
      if (this._query.runId && report.runId && report.runId !== String(this._query.runId)) {
        this.setData({ state: 'error', stateKind: 'not-found', stateTitle: '这一局不存在或无权查看', stateCta: '' }); return;
      }
      // 结算只给结束的局;进行中不出结算(去战报看进度)。
      if (!report.finished) { this.setData({ state: 'error', stateKind: 'not-started', stateTitle: '这一局还没结束', stateCta: '' }); return; }
      this._showReport(report);
    });
  },

  _showReport(report) {
    this.setData({ state: 'ready', report, heroMedalSrc: report.medalImg || '', medalImgBroken: false });
    this._resolveHeroMedal(report.medalImg);
    this._enterOverview();
    if (this._open) this._go(this._open);
    this._paintCard();
    this._fillTopicName(report.topicId || this._query.topicId);
    this._loadOffer(report.topicId || this._query.topicId);
  },

  // R4 完局优惠卡:通行证概览 + 在售商品两条只读接口;任一失败只当没有,两样都没有整卡不出。
  _loadOffer(topicId) {
    if (this._offerAsked) return;
    let merchant = false;
    try { merchant = !!isMerchantView(); } catch (e) { merchant = false; }
    if (merchant) return;
    this._offerAsked = true;
    const facts = res => (api.ok(res) && res.data ? res.data : null);
    Promise.all([api.platformPass(app), api.sellableProducts(app)]).then(([pass, products]) => {
      if (this._gone) return;
      const offer = finishOffer.finishOffer({ pass: facts(pass), products: facts(products), topicId });
      if (!offer) return;
      this._offerTopicId = topicId;
      this.setData({ offer }, () => {
        if (!this._gone) analytics.track('finish_offer_shown', finishOffer.trackPayload(offer, topicId));
      });
    });
  },
  openOffer() {
    const offer = this.data.offer;
    if (!offer || this._navigating) return;
    analytics.track('finish_offer_click', finishOffer.trackPayload(offer, this._offerTopicId));
    this._navigating = true;
    wx.navigateTo({ url: offer.url, complete: () => { this._navigating = false; } });
  },

  // x-fix4 N-9 + Wave4: 从战报/直链进来缺 topicName 或 3D 勋章图/名时，统一从 /api/topic/info-to-user 补全
  // L09-159:名字和勋章都齐了就不再请求;这一页只补一次。
  _fillTopicName(topicId) {
    const cur = this.data.report;
    const needName = !this.data.topicName;
    const needMedal = !!(cur && (!cur.medalImg || !cur.medalName));
    if ((!needName && !needMedal) || !view.isId(topicId) || this._topicNameAsked) return;
    this._topicNameAsked = true;
    app.sendRequest({ url: '/api/topic/info-to-user', method: 'POST', data: { id: topicId }, hideLoading: true, autoErrorToast: false,
      success: res => {
        const d = res && String(res.code) === '200' && res.data;
        if (!d || this._gone) return;
        const r = this.data.report || {};
        const nextName = this.data.topicName || d.name || '';
        const rawImg = d.finishMedalImg || d.medalImg || '';
        const fetchedImg = rawImg ? (app && typeof app.getImgUrl === 'function' ? app.getImgUrl(rawImg) : rawImg) : '';
        const nextImg = r.medalImg || fetchedImg;
        const nextMedalName = r.medalName || d.finishMedalName || d.medalName || '';
        if (nextName === this.data.topicName && nextImg === (r.medalImg || '') && nextMedalName === (r.medalName || '')) return;
        const imgChanged = !!(nextImg && nextImg !== (r.medalImg || ''));
        this.setData({
          topicName: nextName,
          'report.medalImg': nextImg,
          'report.medalName': nextMedalName,
          heroMedalSrc: imgChanged ? nextImg : this.data.heroMedalSrc,
          medalImgBroken: imgChanged ? false : this.data.medalImgBroken,
        }, () => {
          if (nextImg) this._resolveHeroMedal(nextImg);
          this._paintCard();
        });
      } });
  },

  _resolveHeroMedal(src) {
    if (!src) return;
    this._heroMedalReq = src;
    if (typeof wx === 'undefined' || typeof wx.getImageInfo !== 'function' || !/^https?:\/\//i.test(src)) return;
    wx.getImageInfo({
      src,
      success: info => {
        if (this._gone || this._heroMedalReq !== src) return;
        if (info && info.path) this.setData({ heroMedalSrc: info.path, medalImgBroken: false });
      },
      fail: () => {},
    });
  },
  onMedalImgError() {
    if (this._gone) return;
    this.setData({ medalImgBroken: true });
  },

  // 总览进场:插图先落,字与两格依次升起;分数在卡落定后数上来(只在第一次拿到战报时)
  _enterOverview() {
    if (this.data.reduced) { this.setData({ ovOn: true }); return; }
    this.setData({ ovOn: false });
    this._later(() => this.setData({ ovOn: true }), ENTER_MS);
    if (this.data.report && this.data.report.scored && !this._counted) {
      this._counted = true;
      this._later(() => countIn(this, 'soK'), SCORE_COUNT_AT);
    }
  },

  onStateCta() {
    if (this.data.state === 'missing') { this._leave(); return; }
    if (this.data.state === 'auth') { app.requireLogin({ reason: '登录后查看结算' }).then(ok => { if (ok) this.reload(); }); return; }
    this.reload();
  },

  _go(step) {
    const i = STEPS.indexOf(step);
    if (i < 0) return;
    // L09-059:评价已被受理后,去分享再返回仍是「谢谢」。清掉就会露出原表单,像还能再交一次。
    this.setData({ step, stepIndex: i, thanks: !!this._rated });
    if (step === 'overview') this._enterOverview();
    if (step === 'rank') {
      // 近全屏弹层从下方升起
      this.setData({ rankOn: this.data.reduced });
      if (!this.data.reduced) this._later(() => this.setData({ rankOn: true }), ENTER_MS);
    }
    if (step === 'share') { this._paintCard(); this._ensureShareRef(); }
  },
  // 导航返回:流程内退一步;第一步退出页面。
  onBack() {
    if (this.data.stepIndex > 0 && !this._open) { this._go(STEPS[this.data.stepIndex - 1]); return; }
    this._leave();
  },
  done() { this._leave(); },
  // 结算可由分享 / 卡片直接打开(页栈只有本页):没有上一页时回票夹,不留死胡同(同 play 的 goBackDetail)
  _leave() {
    if (this._leaving) return;   // audit AU-B4:连点「完成」/ 返回只退一页
    this._leaving = true;
    setTimeout(() => { this._leaving = false; }, 800);
    if (getCurrentPages().length > 1) wx.navigateBack({ delta: 1 });
    else wx.reLaunch({ url: ticketWalletUrl((this.data.report && this.data.report.topicId) || this._query.topicId) });
  },
  goRank() { this._go('rank'); },
  goRate() { this._go('rate'); },

  // ——— 评价 ———
  pickStar(e) {
    const n = Number(e.currentTarget.dataset.n) || 0;
    this._rateEdited();
    const dims = (this.data.dimRatings || []).map(d => (d.value > 0 ? d : Object.assign({}, d, { value: n })));
    this.setData({ stars: n, dimRatings: dims, rateError: '' });
    motion.haptic({ type: 'light' });
  },
  pickDimStar(e) {
    const ds = (e && e.currentTarget && e.currentTarget.dataset) || {};
    const n = Number(ds.n) || 0;
    const key = String(ds.key || '');
    if (!key || !n) return;
    this._rateEdited();
    const dims = (this.data.dimRatings || []).map(d => (d.key === key ? Object.assign({}, d, { value: n }) : d));
    this.setData({ dimRatings: dims, rateError: '' });
    motion.haptic({ type: 'light' });
  },
  toggleSpoiler() {
    this._rateEdited();
    this.setData({ spoiler: !this.data.spoiler, rateError: '' });
  },
  toggleTag(e) {
    const i = Number(e.currentTarget.dataset.i);
    if (!this.data.tags[i]) return;
    this._rateEdited();
    this.setData({ ['tags[' + i + '].on']: !this.data.tags[i].on, rateError: '' });
  },
  onReview(e) { this._rateEdited(); this.setData({ review: String((e.detail && e.detail.value) || '').slice(0, MAX_REVIEW), rateError: '' }); },
  skipRate() { this._go('share'); },
  _reviewText() {
    const picked = this.data.tags.filter(t => t.on).map(t => t.label);
    const text = this.data.review.trim();
    const main = [picked.join('，'), text].filter(Boolean).join('。');
    if (!main) return '';
    const prefix = [];
    if (this.data.spoiler) prefix.push('[剧透]');
    const dims = this.data.dimRatings || [];
    const byKey = {};
    dims.forEach(d => { byKey[d.key] = d.value || 0; });
    if (byKey.story > 0 && byKey.play > 0 && byKey.route > 0) {
      prefix.push('[氛围' + byKey.story + '/玩法' + byKey.play + '/实景' + byKey.route + ']');
    }
    return prefix.concat([main]).join(' ').slice(0, MAX_REVIEW);
  },
  // L09-059:失败后改了星级/标签/文字 = 新的评价意图,换新 request_id(旧 id 对应的是旧内容)
  _rateEdited() { if (!this.data.rateBusy) this._rateReqId = ''; },
  submitRate() {
    // L09-059:本局评价已被受理 ⇒ 从分享退回评价步再点「提交」不再发第二条
    if (this._rated) { this.setData({ thanks: true }); return; }
    const report = this.data.report || {};
    const text = this._reviewText();
    if (!this.data.stars) { this.setData({ rateError: '先选星级' }); return; }
    if (!text) { this.setData({ rateError: '写一句再提交' }); return; }
    if (this.data.rateBusy) return;
    const q = this._query || {};
    const topicId = report.topicId || q.topicId || '';
    const activityId = report.activityId || q.activityId || '';
    const ownerType = topicId ? 1 : (activityId ? 2 : 1);
    const ownerId = topicId || activityId;
    if (!view.isId(ownerId)) { this.setData({ rateError: '这一局暂时不能评价' }); return; }
    this.setData({ rateBusy: true, rateError: '' });
    // E-B13:同一次评价意图复用同一个 request_id,网络失败后重试服务端只落一条;成功后清掉,下一次是新意图。
    if (!this._rateReqId) this._rateReqId = 'req_' + Date.now() + '_' + Math.random().toString(36).slice(2, 10);
    const extra = {};
    if (view.isId(topicId)) extra.topicId = topicId;
    if (view.isId(activityId)) extra.activityId = activityId;
    const submitFn = typeof api.rateWithMeta === 'function'
      ? api.rateWithMeta(app, ownerType, ownerId, this.data.stars, text, this._rateReqId, extra)
      : api.rate(app, ownerType, ownerId, this.data.stars, text, this._rateReqId);
    submitFn.then(res => {
      if (this._gone) return;
      if (api.ok(res)) { this._rateReqId = ''; this._rated = true; this.setData({ rateBusy: false, thanks: true }); motion.haptic({ type: 'medium' }); return; }
      // 服务端原文(内容安全、频控等)照原样显示在字段下面。
      this.setData({ rateBusy: false, rateError: (res && res.msg) || (res && res.netFail ? '网络异常，星级和文字已保留，请重试' : '评价暂时无法提交') });
    });
  },
  goShare() { this._go('share'); },

  // ——— 分享卡 ———
  onShareKind(e) { this.setData({ shareKind: e.detail.key }, () => this._paintCard()); },
  _card() {
    const base = shareCard.cardLines(this.data.report, this.data.topicName);
    return this._medalImg ? Object.assign({}, base, { medalImage: this._medalImg }) : base;
  },
  // 微信分享卡片图:隐藏画布按同一版式画一张(帖文 / 故事尺寸),onShareAppMessage 用它做 imageUrl
  // L09-155
  // 业主默认 A:画完立刻导出同一张图给预览用,预览与发出去的是同一张(红色卡 + 路线 + 金章)
  _paintCard() {
    const kind = this.data.shareKind;
    this._cardImage = '';
    this.setData({ shareImage: '' });
    wx.nextTick(() => {
      this.createSelectorQuery().select('#share-cv').fields({ node: true, size: true }).exec(res => {
        const item = res && res[0];
        if (!item || !item.node || this._gone) return;
        const size = shareCard.SIZES[kind];
        const dpr = 2;
        const cv = item.node;
        cv.width = size.w * dpr; cv.height = size.h * dpr;
        const ctx = cv.getContext('2d');
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        this._cv = cv;
        // r3-share + Wave4: 徽标与 3D 金属勋章并发加载; 任一缺失均有优雅兜底
        Promise.all([this._loadLogo(cv), this._loadMedal(cv)]).then(([logo, medal]) => {
          if (this._gone || this._cv !== cv) return;
          this._medalImg = medal || null;
          shareCard.draw(ctx, size.w, size.h, this._card(), 1, logo);
          this._cardPainted = true;
          this._cardImageUrl().then(path => {
            if (!path || this._gone || this._cv !== cv || this.data.shareKind !== kind) return;
            this.setData({ shareImage: path });
          });
        });
      });
    });
  },
  _loadMedal(cv) {
    const src = this.data.report && this.data.report.medalImg;
    if (!src) return Promise.resolve(null);
    if (this._medalCache && this._medalCacheSrc === src && this._medalCacheCv === cv) {
      return Promise.resolve(this._medalCache);
    }
    const resolveLocal = (typeof wx !== 'undefined' && typeof wx.getImageInfo === 'function' && /^https?:\/\//i.test(src))
      ? new Promise(resolve => {
        wx.getImageInfo({ src, success: info => resolve((info && info.path) || src), fail: () => resolve(src) });
      })
      : Promise.resolve(src);
    return resolveLocal.then(localSrc => new Promise(resolve => {
      let img;
      try { img = cv.createImage(); } catch (e) { resolve(null); return; }
      const timer = setTimeout(() => resolve(null), 5000);
      img.onload = () => { clearTimeout(timer); this._medalCache = img; this._medalCacheSrc = src; this._medalCacheCv = cv; resolve(img); };
      img.onerror = () => { clearTimeout(timer); resolve(null); };
      img.src = localSrc;
    }));
  },
  _loadLogo(cv) {
    if (this._logo && this._logoCv === cv) return Promise.resolve(this._logo);
    return new Promise(resolve => {
      let img;
      try { img = cv.createImage(); } catch (e) { resolve(null); return; }
      img.onload = () => { this._logo = img; this._logoCv = cv; resolve(img); };
      img.onerror = () => resolve(null);
      img.src = shareCard.LOGO;
    });
  },
  _cardImageUrl() {
    if (this._cardImage) return Promise.resolve(this._cardImage);
    if (!this._cv || !this._cardPainted) return Promise.resolve('');
    return new Promise(resolve => {
      wx.canvasToTempFilePath({ canvas: this._cv, success: r => { this._cardImage = r.tempFilePath; resolve(r.tempFilePath); }, fail: () => resolve('') }, this);
    });
  },
  saveSharePoster() {
    if (this.data.saveBusy || this._gone) return;
    this.setData({ saveBusy: true });
    this._cardImageUrl().then(path => {
      if (this._gone) return;
      if (!path) {
        this.setData({ saveBusy: false });
        toast('海报生成中，请稍候');
        return;
      }
      this._savePosterPath(path);
    });
  },
  _savePosterPath(path) {
    wx.saveImageToPhotosAlbum({
      filePath: path,
      success: () => {
        if (this._gone) return;
        this.setData({ saveBusy: false });
        toast.success('已保存到相册');
      },
      fail: err => {
        if (this._gone) return;
        this.setData({ saveBusy: false });
        const msg = String((err && err.errMsg) || '');
        if (msg.indexOf('cancel') >= 0) return;
        if (msg.indexOf('auth') >= 0 || msg.indexOf('deny') >= 0) {
          modal.show({
            title: '需要相册权限',
            content: '保存纪念海报需要相册权限，请在设置里打开「保存到相册」，回来会自动保存。',
            confirmText: '去设置',
            cancelText: '暂不',
            success: r => {
              if (!r || !r.confirm || this._gone) return;
              wx.openSetting({
                success: s => {
                  if (!this._gone && s && s.authSetting && s.authSetting['scope.writePhotosAlbum'] === true) {
                    this.setData({ saveBusy: true });
                    this._savePosterPath(path);
                  }
                }
              });
            }
          });
          return;
        }
        toast('保存失败，请重试');
      }
    });
  },
  showPrivacyGate() { this.setData({ privacyGateShow: true }); },
  onPrivacyGateSettled() { this.setData({ privacyGateShow: false }); },

  onShareTimeline() {
    const report = this.data.report || {};
    const title = (this.data.topicName ? this.data.topicName + ' · ' : '') + (report.shareTitle || '城瘾探索纪念');
    const q = this._query || {};
    // r17-L05 ①:朋友圈卡打开公开纪念 / 详情页,不带分享人自己的 runId(那一页要登录)
    const out = { title, query: settlePublic.timelineQuery({
      activityId: report.activityId || q.activityId, topicId: report.topicId || q.topicId,
      topicName: this.data.topicName, ref: this._shareRef }) };
    const img = this._cardImage || this.data.shareImage;
    if (img) out.imageUrl = img;
    return out;
  },

  onShareAppMessage() {
    const report = this.data.report || {};
    const title = (this.data.topicName ? this.data.topicName + ' · ' : '') + (report.shareTitle || '一起来玩');
    const targetId = report.activityId || report.topicId;
    // L09-156:战报还没读到(菜单分享先于数据)⇒ 没有有效 id 时只分享首页,不签发推广凭据、不拼 id=undefined
    if (!view.isId(targetId)) return { title, path: '/pages/index/index' };
    const fallback = view.isId(report.topicId) ? '/pages/topic/index/index?id=' + report.topicId : '/pages/index/index';
    return {
      title, path: fallback,
      promise: Promise.all([this._ensureShareRef(), this._cardImageUrl()]).then(([res, imageUrl]) => {
        const out = { title, path: api.ok(res) && res.data && res.data.token ? landingPath(res.data.token) : fallback };
        if (imageUrl) out.imageUrl = imageUrl;
        return out;
      })
    };
  }
});
