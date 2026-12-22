'use strict';
// 写前登录闸(owner 2026-10-24):游客能浏览,写入动作才弹窗要求登录;也是微信审核要求。全仓写入口统一走这里。
// requireLogin({ reason }) → Promise<boolean>:已有会话直接 true;游客弹「登录后继续」,
//   「微信登录」= app.firstLogin()(账号这一刻才创建),「暂不登录」/失败 = false。并发共用一个窗。
// withLogin(options, action):登录成功后把原动作**恢复执行一次**;取消则什么都不做。
const modal = require('../modal.js');
const singlePage = require('../single-page-mode.js');
const toast = require('../toast.js');
const loading = require('../loading.js');

const TITLE = '登录后继续';
const CANCEL_TEXT = '暂不登录';
const CONFIRM_TEXT = '微信登录';
const DEFAULT_REASON = '登录后即可报名、加入俱乐部和发帖';
// 动作名 → 正文一句话。传 reason 原文也行(以「登录后」开头的中文短句)。
const REASONS = {
  signup: '登录后即可报名参加',
  checkout: '登录后即可购票和支付',
  club: '登录后即可加入俱乐部',
  post: '登录后即可发帖和评论',
  like: '登录后即可点赞、收藏和关注',
  team: '登录后即可创建或加入队伍',
  roam: '登录后即可开始漫游并保存足迹',
  play: '登录后即可开始游玩并保存进度',
  publish: '登录后即可发布作品',
  report: '登录后即可举报',
  expired: '登录已过期，填写的内容还在',
};

function resolveReason(options) {
  const reason = options && options.reason;
  if (typeof reason === 'string' && REASONS[reason]) return REASONS[reason];
  if (typeof reason === 'string' && /^登录后/.test(reason) && reason.length <= 30) return reason;
  return DEFAULT_REASON;
}

function hasSession(app) {
  if (!app || typeof app.getUserID !== 'function' || typeof app.getAuthorization !== 'function') return false;
  const id = String(app.getUserID() || '');
  const token = app.getAuthorization();
  return Number(id) > 0 && !!token && token !== app.DEV_TOKEN;
}

function createRequireLogin(deps) {
  deps = deps || {};
  const getAppRef = deps.getApp || function () { try { return getApp(); } catch (e) { return null; } };
  const show = deps.show || function (opts) { return modal.show(opts); };
  const getPages = deps.getPages || function () { return typeof getCurrentPages === 'function' ? getCurrentPages() : null; };
  // 朋友圈单页模式没有登录能力:不弹「登录后继续」(点了微信登录也必然失败),直接提示去完整小程序。
  const isSinglePage = deps.isSinglePage || function () { return singlePage.isSinglePageMode(); };
  const notifySinglePage = deps.notifySinglePage || singlePage.createNotifier(function (text) { toast(text); });
  let pending = null;
  let expiry = null; // 续期失败后:{ owner, asked }
  let expiring = []; // 等续期的写请求:续不上时,趁会话还在先向页面报失败

  function sessionStamp(app) {
    try {
      const session = typeof app.getSession === 'function' ? app.getSession() : null;
      return { owner: String(app.getUserID() || ''), token: app.getAuthorization(),
        revision: session && typeof session.getRevision === 'function' ? session.getRevision() : null };
    } catch (e) { return null; }
  }
  function sameSession(app, original) {
    const now = sessionStamp(app);
    return !!original && !!now && original.owner === now.owner && original.token === now.token
      && original.revision === now.revision;
  }
  function resultFor(app) {
    const original = sessionStamp(app);
    return { ok: !!original && hasSession(app), current: () => sameSession(app, original) };
  }
  function continuation(options) {
    options = options || {};
    try {
      const pages = getPages(), page = pages && pages[pages.length - 1];
      const owner = options.owner || page;
      const epoch = owner && (owner._loginContinuationEpoch || 0);
      const pageEpoch = page && (page._loginContinuationEpoch || 0);
      const target = () => {
        const values = options.target ? options.target() : [];
        if (!Array.isArray(values) || values.some(value => value != null
          && !['string', 'number', 'boolean'].includes(typeof value))) throw Error('登录续接目标无法确认');
        return JSON.stringify(values.map(value => value == null ? '' : String(value)));
      };
      const original = target();
      return () => {
        try {
          const currentPages = getPages();
          return (!pages || !!page && !!currentPages && currentPages[currentPages.length - 1] === page)
            && (!owner || !(owner._unloaded || owner._destroyed || owner._disposed || owner._attached === false)
              && (owner._loginContinuationEpoch || 0) === epoch)
            && (!page || (page._loginContinuationEpoch || 0) === pageEpoch)
            && target() === original;
        } catch (e) { return false; }
      };
    } catch (e) { return () => false; }
  }

  function ask(content) {
    return new Promise(function (resolve) {
      try {
        show({
          title: TITLE, content: content, showCancel: true,
          cancelText: CANCEL_TEXT, confirmText: CONFIRM_TEXT,
          success: function (res) { resolve(!!(res && res.confirm)); },
          fail: function () { resolve(false); },
        });
      } catch (e) { resolve(false); }
    });
  }

  function loginResult(options) {
    const app = getAppRef();
    if (hasSession(app)) return Promise.resolve(resultFor(app));
    if (!app || typeof app.firstLogin !== 'function') return Promise.resolve({ ok: false });
    if (isSinglePage()) { notifySinglePage(); return Promise.resolve({ ok: false }); }
    if (pending) return pending.promise;
    const original = sessionStamp(app), attempt = {};
    pending = attempt;
    const expired = expiry && expiry.owner;
    attempt.promise = ask(resolveReason(expired ? { reason: 'expired' } : options)).then(function (confirmed) {
      if (!confirmed || !sameSession(app, original)) return { ok: false };
      // firstLogin 自带失败 toast(微信登录失败/网络异常),这里不再重复提示。
      return Promise.resolve(app.firstLogin()).then(function (r) {
        if (!r || !r.ok || expired && expired !== String(app.getUserID() || '') || typeof r.isCurrentSession === 'function' && !r.isCurrentSession()) return { ok: false };
        return Object.assign(resultFor(app), { expired: !!expired });
      }, function () { return { ok: false }; });
    }).then(function (result) { if (pending === attempt) pending = null; return result; },
      function () { if (pending === attempt) pending = null; return { ok: false }; });
    return attempt.promise;
  }

  function requireLogin(options) {
    // 过期后登录:原动作和原请求(resend)都不续,由本人再点一次
    return loginResult(options).then(result => !!result.ok && result.current() && !(result.expired && options && options.resend));
  }

  function withLogin(options, action) {
    // Capture before either the modal or login Promise; never recapture a replacement page/target/account.
    const current = continuation(options);
    if (!current()) return Promise.resolve(false);
    return loginResult(options).then(function (result) {
      const ok = !!result.ok && !result.expired && result.current() && current();
      if (ok && typeof action === 'function') action();
      return ok;
    });
  }

  // 清会话之前调用:页面核对会员号和 token 此刻还对得上,能解锁按钮
  function markExpired(owner) {
    expiring.splice(0).forEach(fn => { try { fn(); } catch (e) { console.error('expired callback failed'); } });
    if (Number(owner) > 0) expiry = { owner: String(owner), asked: false };
  }
  // 会话清空后调用:每次过期只自动弹一次,不重发
  function promptExpired(owner) {
    if (!expiry || expiry.asked || owner !== expiry.owner || hasSession(getAppRef())) return;
    expiry.asked = true;
    loading.reset();
    loginResult();
  }
  // 登录或续期成功后调用。换了账号就关掉全部页面,前一个账号填的内容不给他看
  function loggedIn(previous) {
    const owner = String(previous || expiry && expiry.owner || '');
    expiry = null; expiring = [];
    if (owner && owner !== String(getAppRef().getUserID() || '')) wx.reLaunch({ url: '/pages/index/index' });
  }

  return { onExpiring: fn => { expiring.push(fn); }, markExpired, promptExpired, loggedIn, requireLogin: requireLogin, withLogin: withLogin, isPending: function () { return !!pending; } };
}

// L10-129(业主 2026-11-24 默认项 A):全仓只有一套登录窗。页面直接 require 本模块与 app.requireLogin /
// 请求层 401 的 promptLogin 共用 app.getLoginGuard() 这一个实例(同一把「在途」锁),同一时刻只弹一个;
// 拿不到 app(单测/启动前)时才退回模块内实例。
let shared = null;
function instance() {
  try {
    const app = typeof getApp === 'function' ? getApp() : null;
    if (app && typeof app.getLoginGuard === 'function') return app.getLoginGuard();
  } catch (e) { /* 启动前 getApp 不可用 */ }
  if (!shared) shared = createRequireLogin();
  return shared;
}

module.exports = {
  createRequireLogin: createRequireLogin,
  requireLogin: function (options) { return instance().requireLogin(options); },
  withLogin: function (options, action) { return instance().withLogin(options, action); },
  hasSession: hasSession,
  resolveReason: resolveReason,
  REASONS: REASONS,
  TITLE: TITLE, CANCEL_TEXT: CANCEL_TEXT, CONFIRM_TEXT: CONFIRM_TEXT, DEFAULT_REASON: DEFAULT_REASON,
};
