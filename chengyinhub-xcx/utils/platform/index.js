// utils/platform —— 多端应用(Donut,iOS App)适配层 (2026-12-11, donut-compat)
//
// 小程序里每个函数都原样转发给同名 wx.* 接口(同参数、同回调、同返回值),行为不变。
// 只有 isApp() 为真(多端 SDK 运行时)才换成多端接口。依据与逐项状态见 docs/donut/compat-audit.md。
//
// 接入方式:app.js 顶部调 install()。只在 isApp() 时把下面 ADAPTED 里的 wx.* 换成本模块的替身,
// 所以小程序里调用点与运行时都逐字不变;App 里所有调用点(含 typeof wx.openSetting 守卫的)一起生效。
// 新代码也可以直接 require 本模块调 login()/requestPayment() 等,两种用法等价。
//
// isApp():多端运行时 wx.getAppBaseInfo().host.env / wx.getSystemInfoSync().host.env === 'SAAASDK'
//   (多端文档「需适配的 API 汇总 / wx.getAppBaseInfo、wx.getSystemInfo」)。小程序里 host.env 不是这个值。
//
// 约束:
//  - 任何环境登录失败都如实失败;这里不造 code、不造用户(F-W1-01)。
//  - 每次调用时才读全局 wx(测试里会替换 wx),不在 require 时缓存接口引用。
'use strict';

const APP_ENV = 'SAAASDK';

let cachedWx = null;
let cachedIsApp = false;
// install() 前的原始 wx.* 实现:替身在 App 里回落原接口时必须用它,否则自己调自己
let originals = {};
let originalsFor = null;

function hasWx() {
  return typeof wx !== 'undefined' && !!wx;
}

function readHostEnv() {
  const readers = ['getAppBaseInfo', 'getSystemInfoSync'];
  for (let i = 0; i < readers.length; i++) {
    const fn = wx[readers[i]];
    if (typeof fn !== 'function') continue;
    try {
      const info = fn.call(wx);
      const host = info && info.host;
      if (host && typeof host.env === 'string') return host.env;
    } catch (e) {
      // 读不到就看下一个来源;都读不到即按小程序处理
    }
  }
  return '';
}

/** 是否运行在多端应用(App)里。小程序 / 开发者工具小程序模式 → false。 */
function isApp() {
  if (!hasWx()) return false;
  if (cachedWx !== wx) {
    cachedWx = wx;
    cachedIsApp = readHostEnv() === APP_ENV;
  }
  return cachedIsApp;
}

/** 原始 wx[name](install 换掉之前的那个,可能是 undefined);未 install 时即当前 wx[name]。 */
function rawOriginal(name) {
  return originalsFor === wx && Object.prototype.hasOwnProperty.call(originals, name) ? originals[name] : wx[name];
}

function orig(name) {
  return function () { return rawOriginal(name).apply(wx, arguments); };
}

function miniapp() {
  return hasWx() && wx.miniapp ? wx.miniapp : null;
}

// 与真实 wx 接口一致:回调异步触发,调用方在调用之后的同步代码先跑完
function settle(opts, ok, res) {
  const o = opts || {};
  setTimeout(function () {
    try {
      if (ok && typeof o.success === 'function') o.success(res);
      if (!ok && typeof o.fail === 'function') o.fail(res);
    } finally {
      if (typeof o.complete === 'function') o.complete(res);
    }
  }, 0);
}

function failUnsupported(opts, api, reason) {
  settle(opts, false, { errMsg: api + ':fail ' + (reason || 'not supported in app'), errno: -1 });
}

function callbacksOf(opts) {
  const o = opts || {};
  return { success: o.success, fail: o.fail, complete: o.complete };
}

// ---------- 登录 ----------

/**
 * wx.login 的替身。App 里用 wx.getMiniProgramCode:拿到的是**小程序** code,
 * 后端 /api/login/code 的 code2session 无需改动(多端文档「快速接入小程序登录服务」)。
 * 前提:多端应用已开通身份管理并完成「配置小程序登录服务」;否则如实 fail。
 */
function login(opts) {
  if (!isApp()) return orig('login')(opts);
  if (typeof wx.getMiniProgramCode === 'function') {
    return wx.getMiniProgramCode(callbacksOf(opts));
  }
  // app.miniapp.json identityServiceConfig.adaptWxLogin=true 时基础库把 wx.login 自动适配成 getMiniProgramCode
  if (typeof rawOriginal('login') !== 'function' || rawOriginal('login') === login) {
    failUnsupported(opts, 'login', 'getMiniProgramCode unavailable');
    return;
  }
  return orig('login')(opts);
}

/** 苹果登录(App Store 4.8:提供微信登录就要同等位置提供苹果登录)。小程序里不存在,如实 fail。 */
function appleLogin(opts) {
  if (!isApp() || typeof wx.appleLogin !== 'function') {
    failUnsupported(opts, 'appleLogin', 'only available in app');
    return;
  }
  wx.appleLogin(callbacksOf(opts));
}

/** App 里是否装了微信(审核机可能没装:没装就不该展示微信登录)。小程序里恒为 true。 */
function hasWechatInstalled() {
  if (!isApp()) return Promise.resolve(true);
  const m = miniapp();
  if (!m || typeof m.hasWechatInstall !== 'function') return Promise.resolve(false);
  return new Promise(function (resolve) {
    m.hasWechatInstall({
      // 文档未写回包字段名;以真机 vConsole 打印为准后再收紧
      success: function (res) { resolve(!!res && (res.hasWechatInstall === true || res.isInstalled === true || res.installed === true)); },
      fail: function () { resolve(false); },
    });
  });
}

// ---------- 支付 ----------

/**
 * wx.requestPayment 的替身。App 里走 wx.miniapp.requestPayment(移动应用微信支付,V3 签名,
 * 参数 mchId/prepayId/nonceStr/package='Sign=WXPay'/timeStamp/sign)。
 * 小程序的 JSAPI 支付参数(timeStamp/nonceStr/package='prepay_id=…'/signType/paySign)在 App 里不能用,
 * 后端还没有 App 支付下单时如实失败,调用方走原有失败分支。
 */
function requestPayment(opts) {
  if (!isApp()) return orig('requestPayment')(opts);
  const o = opts || {};
  const m = miniapp();
  if (!m || typeof m.requestPayment !== 'function' || !o.prepayId || !o.mchId || !o.sign || !o.nonceStr || !o.timeStamp) {
    failUnsupported(o, 'requestPayment', 'app payment params missing');
    return;
  }
  m.requestPayment(Object.assign({
    mchId: o.mchId,
    prepayId: o.prepayId,
    nonceStr: o.nonceStr,
    package: 'Sign=WXPay',
    timeStamp: String(o.timeStamp),
    sign: o.sign,
  }, callbacksOf(o)));
}

// ---------- 订阅消息 ----------

/**
 * wx.requestSubscribeMessage 的替身。小程序订阅消息在 App 里不可用;App 只有开放平台一次性订阅
 * (模板 id 不同),未接入前如实 fail,调用方按「未订阅」处理。
 */
function requestSubscribeMessage(opts) {
  if (!isApp()) return orig('requestSubscribeMessage')(opts);
  failUnsupported(opts, 'requestSubscribeMessage');
}

// ---------- 分享 ----------

/**
 * wx.showShareImageMenu 的替身。App 里改为 wx.miniapp.shareImageMessage 发给微信好友(scene 0),
 * 缩略图先压一张小图(失败就用原图)。
 */
function showShareImageMenu(opts) {
  if (!isApp()) return orig('showShareImageMenu')(opts);
  const o = opts || {};
  const m = miniapp();
  if (!m || typeof m.shareImageMessage !== 'function' || !o.path) {
    failUnsupported(o, 'showShareImageMenu');
    return;
  }
  const share = function (thumbPath) {
    m.shareImageMessage(Object.assign({ imagePath: o.path, thumbPath: thumbPath, scene: 0 }, callbacksOf(o)));
  };
  if (typeof wx.compressImage !== 'function') { share(o.path); return; }
  wx.compressImage({
    src: o.path,
    quality: 40,
    compressedWidth: 150,
    success: function (res) { share((res && res.tempFilePath) || o.path); },
    fail: function () { share(o.path); },
  });
}

// ---------- 文件 ----------

/**
 * wx.chooseMessageFile 的替身。App 里没有微信会话文件,改为系统文件选择器 wx.miniapp.chooseFile,
 * 回包 tempFiles[].path/name/size 与小程序同形;type/extension 过滤仍由调用方按文件名做。
 */
function chooseMessageFile(opts) {
  if (!isApp()) return orig('chooseMessageFile')(opts);
  const o = opts || {};
  const m = miniapp();
  if (!m || typeof m.chooseFile !== 'function') { failUnsupported(o, 'chooseMessageFile'); return; }
  m.chooseFile(Object.assign({ allowsMultipleSelection: (o.count || 1) > 1 }, callbacksOf(o)));
}

// ---------- 授权与设置 ----------

// wx.getAppAuthorizeSetting 的字段 → 小程序 scope
const APP_AUTH_TO_SCOPE = {
  locationAuthorized: 'scope.userLocation',
  cameraAuthorized: 'scope.camera',
  microphoneAuthorized: 'scope.record',
  albumAuthorized: 'scope.writePhotosAlbum',
};

function appAuthSetting() {
  const out = {};
  if (typeof wx.getAppAuthorizeSetting !== 'function') return out;
  let s = null;
  try { s = wx.getAppAuthorizeSetting(); } catch (e) { s = null; }
  if (!s) return out;
  Object.keys(APP_AUTH_TO_SCOPE).forEach(function (k) {
    // 'not determined' 不写键:与小程序「从没问过」时 authSetting 不含该 scope 一致
    if (s[k] === 'authorized') out[APP_AUTH_TO_SCOPE[k]] = true;
    else if (s[k] === 'denied') out[APP_AUTH_TO_SCOPE[k]] = false;
  });
  return out;
}

/** wx.getSetting 的替身。App 里由系统授权状态(wx.getAppAuthorizeSetting)拼出同形 authSetting。 */
function getSetting(opts) {
  if (!isApp()) return orig('getSetting')(opts);
  settle(opts, true, { authSetting: appAuthSetting(), errMsg: 'getSetting:ok' });
}

/** wx.openSetting 的替身。App 里打开系统设置里本 App 的授权页(wx.openAppAuthorizeSetting)。 */
function openSetting(opts) {
  if (!isApp()) return orig('openSetting')(opts);
  const o = opts || {};
  if (typeof wx.openAppAuthorizeSetting !== 'function') {
    failUnsupported(o, 'openSetting');
    return;
  }
  wx.openAppAuthorizeSetting({
    success: function () { settle(o, true, { authSetting: appAuthSetting(), errMsg: 'openSetting:ok' }); },
    fail: function (err) { settle(o, false, err || { errMsg: 'openSetting:fail' }); },
  });
}

/**
 * wx.authorize 的替身。App 没有「预授权」弹窗:系统弹窗在首次真正调用相机/麦克风/定位时出现。
 * 已拒绝 → fail(auth deny,调用方引导去设置);已允许或未决定 → success,让后续真实调用触发系统弹窗。
 * 没有系统对应项的 scope(如 scope.werun)如实 fail。
 */
function authorize(opts) {
  if (!isApp()) return orig('authorize')(opts);
  const o = opts || {};
  const known = Object.keys(APP_AUTH_TO_SCOPE).some(function (k) { return APP_AUTH_TO_SCOPE[k] === o.scope; });
  if (!known) { failUnsupported(o, 'authorize'); return; }
  const setting = appAuthSetting();
  if (setting[o.scope] === false) settle(o, false, { errMsg: 'authorize:fail auth deny' });
  else settle(o, true, { errMsg: 'authorize:ok' });
}

// install() 在 App 里替换的接口(都是多端文档标「否」或需换新接口的,见 compat-audit.md §2)
const ADAPTED = {
  login, requestPayment, requestSubscribeMessage, showShareImageMenu, chooseMessageFile,
  getSetting, openSetting, authorize,
};

/**
 * 只在多端 App 里把 ADAPTED 换到全局 wx 上;小程序里什么都不做。可重复调用。
 * 返回实际替换了的接口名(小程序里是空数组)。
 */
function install() {
  if (!isApp()) return [];
  if (originalsFor !== wx) { originals = {}; originalsFor = wx; }
  const done = [];
  Object.keys(ADAPTED).forEach(function (name) {
    if (wx[name] === ADAPTED[name]) { done.push(name); return; }
    if (!(name in originals)) originals[name] = wx[name];
    try {
      wx[name] = ADAPTED[name];
    } catch (e) {
      try { Object.defineProperty(wx, name, { value: ADAPTED[name], configurable: true, writable: true }); } catch (e2) { return; }
    }
    if (wx[name] === ADAPTED[name]) done.push(name);
  });
  return done;
}

module.exports = {
  APP_ENV,
  isApp,
  install,
  login,
  appleLogin,
  hasWechatInstalled,
  requestPayment,
  requestSubscribeMessage,
  showShareImageMenu,
  chooseMessageFile,
  getSetting,
  openSetting,
  authorize,
};
