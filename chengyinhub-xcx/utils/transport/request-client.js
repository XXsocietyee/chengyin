// Phase 1.3 统一请求通道(app.js sendRequest 的唯一实现)。认证头自动注入:
//   - 默认带 Authorization;公共请求必须显式 param.auth===false;已显式带的不覆盖。
//   - POST 且无 param.header → urlencoded;其余默认 application/json。
// 依赖由 app.js 注入(单测可替换);reLogin(cb) 是单航班静默重登,isPlayerView 缺省不过滤。

var sanitizeResponseMessage = require('./safe-user-message.js').sanitizeResponseMessage;
var normalizeClientVersion = require('../client-version.js').normalizeClientVersion;
var roleViewFilter = require('./role-view-filter.js');

// #472-2(owner 2026-10-23):同意留痕接口回 CONSENT_REQUEST_CONFLICT = requestId 已属于另一条同意事件,
// 换新号重发**恰好一次**,再冲突就交给调用方。只认这一个端点 + 错误码,别的 409 原样返回。
// 按路径比对(不是发起调用):写成正则,query 不影响判定。
var CONSENT_ENDPOINT = /^\/api\/agreement\/consent(?:\?|$)/;
var CONSENT_REQUEST_CONFLICT = 'CONSENT_REQUEST_CONFLICT';

function defaultConsentRequestId() {
  return 'consent-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
}

function isConsentRequestConflict(param, res, bodyCode) {
  var body = res && res.data;
  return CONSENT_ENDPOINT.test(String(param.url || '')) && !!body && typeof body === 'object'
    && body.errorCode === CONSENT_REQUEST_CONFLICT && (res.statusCode == 409 || bodyCode == 409);
}

/** 换上新 requestId 的请求参数;原请求没带 requestId(或读不出来)就返回 null,不重发。 */
function withFreshConsentRequestId(param, newRequestId) {
  var raw = param.data;
  var asString = typeof raw === 'string';
  var data = raw;
  if (asString) {
    try { data = JSON.parse(raw); } catch (notJson) { return null; }
  }
  if (!data || typeof data !== 'object' || !data.requestId) return null;
  var fresh = String(newRequestId() || '');
  if (!fresh || fresh === String(data.requestId) || fresh.length > 64) return null;
  var next = Object.assign({}, data, { requestId: fresh });
  return Object.assign({}, param, { data: asString ? JSON.stringify(next) : next });
}

// owner 2026-10-24「游客可浏览,写入时弹窗登录」:游客请求被 401 拦下不静默建号。
//   - 写 → deps.promptLogin(param);登录成功用新身份重发恰好一次,取消/失败照常 fail。
//   - 读 → 不弹窗、不 toast,按 401 交给 fail。
// 判定:param.write 优先;GET 读;PUT/PATCH/DELETE 写;POST 末段含写动词即写(L10-128),例外见 READ_EXCEPTIONS。
var WRITE_TOKENS = ['add', 'create', 'save', 'update', 'edit', 'delete', 'remove', 'join', 'apply', 'quit',
  'signup', 'enroll', 'pay', 'checkout', 'order', 'submit', 'publish', 'like', 'unlike', 'favorite', 'bookmark',
  'follow', 'unfollow', 'action', 'report', 'comment', 'reply', 'use', 'start', 'finish', 'arrive', 'checkin',
  'reveal', 'discover', 'visit', 'claim', 'redeem', 'invite', 'accept', 'reject', 'respond', 'cancel',
  'withdraw', 'transfer', 'register', 'set', 'toggle', 'send', 'draft', 'vote', 'rate', 'posts', 'comments',
  'replies', 'reports', 'team', 'teams', 'remix', 'copy', 'appeal',
  // OR-037:通行证建单(POST …/orders)、虚拟支付回查确认(…/confirm)、退出登录(/api/logout)都是写
  'confirm', 'orders', 'logout',
  // L10-128:绑定/解绑收款人、结算
  'bind', 'unbind', 'settle'];

function pathTokens(url) {
  var path = String(url || '').split('?')[0].replace(/\/+$/, '');
  var last = path.slice(path.lastIndexOf('/') + 1);
  return last.replace(/([a-z])([A-Z])/g, '$1-$2').toLowerCase().split(/[-_.]+/).filter(Boolean);
}

// L10-128:末段同时含写动词和读名词的一律算写。例外只收这份逐条审过的读接口,
// 由 tests/unit/owner-dec-f10-1124.test.js 复核。不写 /api 前缀(避免被静态台账当成本文件发出的请求)
var READ_EXCEPTIONS = ['topic/author-edit-detail', 'topic/edit-detail',
  'activity/cancel_preview', 'topic/cancel_preview',
  'merchant/finance/public-transfer-batch-detail', 'topic/free-explore/visit-config',
  'topic/like_list', 'topic/publish-check', 'user/invite_list'];

function isWriteRequest(param, method) {
  if (param && typeof param.write === 'boolean') return param.write;
  if (method === 'GET') return false;
  if (method !== 'POST') return true;
  var url = String((param && param.url) || '').split('?')[0].replace(/\/+$/, '');
  if (READ_EXCEPTIONS.some(function (p) { return url.slice(-p.length - 1) === '/' + p; })) return false;
  var tokens = pathTokens(url);
  if (tokens.some(function (t) { return WRITE_TOKENS.indexOf(t) >= 0; })) return true;
  return false;
}

function clientBuildType(value) {
  value = String(value || '');
  return value === 'release' || value === 'trial' || value === 'develop' ? value : '';
}

function createRequestClient(deps) {
  deps = deps || {};
  var wxRequest = deps.wxRequest;
  var getBaseUrl = deps.getBaseUrl;
  var getAuthorization = deps.getAuthorization || function () { return ''; };
  var getClientVersion = deps.getClientVersion || function () { return ''; };
  var getBuildType = deps.getBuildType || function () { return ''; };
  var upgradePrompted = false;
  var getUserID = deps.getUserID || function () { return ''; };
  var getSessionRevision = deps.getSessionRevision || function () { return 0; };
  var reLogin = deps.reLogin || function (cb) { cb(false); };
  var promptLogin = deps.promptLogin || function () { return Promise.resolve(false); };
  // 会员写请求 401:续不上时先报失败(onExpiring),会话清空后弹登录窗(promptExpired)
  var onExpiring = deps.onExpiring || function () {};
  var promptExpired = deps.promptExpired || function () {};
  var showToast = deps.showToast || function () {};
  var hideToast = deps.hideToast || function () {};
  var getErrorMessage = deps.getErrorMessage || function (res, fb) { return fb; };
  var shouldAutoToast = deps.shouldAutoToast || function () { return false; };
  var scheduleRetry = deps.scheduleRetry || function (fn, ms) { setTimeout(fn, ms); };
  var newRequestId = deps.newRequestId || defaultConsentRequestId;
  var defaultTimeoutMs = Math.max(1000, Number(deps.defaultTimeoutMs) || 12000);
  var isPlayerView = deps.isPlayerView || function () { return false; };
  function playerView() {
    try { return !!isPlayerView(); } catch (unavailable) { return false; }
  }

  var ownRenewals = {};

  if (!wxRequest || !getBaseUrl) {
    throw new Error('request-client: 缺少 wxRequest/getBaseUrl 依赖');
  }

  // 解析最终请求头:复刻旧行为 + 认证自动注入。
  function buildHeader(param, method) {
    var header = param.header;
    if (!header) {
      header = method === 'POST'
        ? { 'content-type': 'application/x-www-form-urlencoded;' }
        : { 'content-type': 'application/json' };
    }
    // 所有方法默认补认证(不覆盖已显式带的,param.auth===false 才可关闭)。
    if (param.auth !== false && header.Authorization === undefined) {
      header = Object.assign({}, header, { 'Authorization': getAuthorization() });
    }
    var version = '';
    try { version = normalizeClientVersion(getClientVersion()); } catch (unavailable) {}
    if (version) {
      header = Object.assign({}, header, { 'X-Mini-Program-Version': version });
    }
    // B3:开发版/体验版沿用生产接口,每个请求标出构建类型供报表排除。
    var buildType = '';
    try { buildType = clientBuildType(getBuildType()); } catch (unavailable) {}
    if (buildType) header = Object.assign({}, header, { 'X-Client-Env': buildType });
    return header;
  }

  function requestControl(state) {
    if (state.control) return state.control;
    state.control = {
      isAuthenticatedContinuationCurrent: function () {
        if (state.aborted || state.sessionChanged || typeof state.renewalCurrent !== 'function'
            || state.owner !== String(getUserID() || '') || state.authorization !== getAuthorization()
            || state.sessionRevision !== getSessionRevision()) return false;
        try { return state.renewalCurrent() === true; } catch (error) { return false; }
      },
      abort: function () {
        if (state.aborted || state.sessionChanged) return;
        state.aborted = true;
        if (state.task && typeof state.task.abort === 'function') state.task.abort();
      }
    };
    return state.control;
  }

  function send(param, customSiteUrl, _state) {
    var method = (param.method || 'GET').toUpperCase();
    var requestUrl = (customSiteUrl || getBaseUrl()) + param.url;
    var header = buildHeader(param, method);
    // 重试守卫存于内部 state(不污染调用方 param;复用同一 param 的多次请求各自独立重登)。
    // task/aborted 让调用方能取消当前尝试和静默重登后的下一跳；同一个 state 只暴露一个 control。
    var state = _state || { retried: false, aborted: false, task: null, attempt: 0, transportRetryAttempt: 0, owner: String(getUserID() || ''), authorization: getAuthorization(), sessionRevision: getSessionRevision() };
    var control = requestControl(state);
    if (state.aborted || state.sessionChanged) return control;
    function ownerChanged() { return state.owner !== String(getUserID() || ''); }
    // L10-025:同一会员的静默续登只是换新 token,进行中或刚结束时,在途请求照原响应收尾;
    // 换会员、退出、或不是本客户端的这次续登,仍按登录状态已变更停止。
    function sameMemberTokenRefresh() {
      if (ownerChanged() || !state.owner || !getAuthorization()) return false;
      var renewal = ownRenewals[state.sessionRevision];
      if (!renewal || renewal.owner !== state.owner) return false;
      if (renewal.pending) return true;
      try {
        // 只认这次续登刚刚落地的那一份。之后又被外部换成别的 token，不再算同一次续登。
        return renewal.revision === getSessionRevision() && renewal.authorization === getAuthorization()
          && renewal.current() === true;
      } catch (stale) { return false; }
    }
    function sessionChanged() {
      if (sameMemberTokenRefresh()) return false;
      return ownerChanged() || state.sessionRevision !== getSessionRevision()
        || (param.auth !== false && state.authorization !== getAuthorization());
    }
    function stopForSessionChange() {
      state.sessionChanged = true;
      var failure = { reason: 'sessionChanged', msg: '登录状态已变更，请重试' };
      typeof param.fail == 'function' && param.fail(failure);
      typeof param.complete == 'function' && param.complete(failure);
    }
    if (sessionChanged()) { stopForSessionChange(); return control; }
    // G-4:玩家视角不发商家工作台接口,异步按 403 静默失败。
    if (!state.attempt && playerView() && roleViewFilter.isMerchantOnlyUrl(param.url)) {
      Promise.resolve().then(function () {
        if (state.aborted || state.sessionChanged) return;
        var blocked = roleViewFilter.blockedBody();
        if (typeof param.successStatusAbnormal == 'function') param.successStatusAbnormal(blocked, 403);
        else if (typeof param.fail == 'function') param.fail(blocked, 403);
        typeof param.complete == 'function' && param.complete(blocked);
      });
      return control;
    }
    var attempt = (state.attempt || 0) + 1;
    state.attempt = attempt;
    // 静默重登窗口内抑制 complete,改由最终一跳或重登失败分支触发一次。
    var suppressComplete = false;
    var responseObserved = false;

    var requestOptions = {
      url: requestUrl,
      data: param.data || {},
      method: method,
      header: header,
      success: function (res) {
        if (state.aborted || state.sessionChanged) return;
        if (sessionChanged()) {
          stopForSessionChange();
          var lateCode = res && res.data && res.data.code;
          if (res && (res.statusCode == 401 || lateCode == 401 || lateCode == 2) && isWriteRequest(param, method)) promptExpired(state.owner);
          return;
        }
        responseObserved = true;
        if (res && res.data && typeof res.data === 'object') sanitizeResponseMessage(res.data, '操作失败');
        // G-4:玩家视角收到商家身份报错 ⇒ 清文案、打标记、不 toast。
        var roleViewSuppressed = playerView() && roleViewFilter.isMerchantDenial(res && res.data, res && res.statusCode);
        if (roleViewSuppressed) roleViewFilter.suppress(res.data);
        // 登录态失效(HTTP 401、RuoYi 业务 code=401 或历史 code=2)→ 静默重登并重试一次(内部 state.retried 防死循环)。
        var bodyCode = res.data && (res.data.code == null ? null : Number(res.data.code));
        if (res.statusCode == 426 || (res.statusCode == 200 && bodyCode == 426)) {
          hideToast();
          if (!upgradePrompted) {
            upgradePrompted = true;
            showToast('版本需更新，请保存后重开');
          }
          if (typeof param.successStatusAbnormal == 'function') param.successStatusAbnormal(res.data, 426);
          else if (typeof param.fail == 'function') param.fail(res.data, 426);
          return;
        }
        var needReLogin = res.statusCode == 401 || bodyCode == 401 || bodyCode == 2;
        if (needReLogin && !state.retried) {
          state.retried = true;
          suppressComplete = true; // 本次被重试/重登失败接管,complete 不在此处双触发
          if (ownerChanged()) { stopForSessionChange(); return; }
          // 游客:不静默建号。写 → 弹登录窗,登录成功用新身份重发一次;读 → 安静地按 401 失败。
          if (!state.owner && !state.authorization && !getUserID() && !getAuthorization()) {
            var failAsGuest = function () {
              hideToast();
              if (typeof param.fail == 'function') param.fail(res.data, res && res.statusCode == 401 ? 401 : bodyCode);
              typeof param.complete == 'function' && param.complete(res && res.data ? res.data : res);
            };
            if (!isWriteRequest(param, method)) { failAsGuest(); return; }
            Promise.resolve().then(function () { return promptLogin(param); }).then(function (ok) {
              if (state.aborted || state.sessionChanged) return;
              var owner = String(getUserID() || '');
              if (ok && owner && getAuthorization()) {
                state.owner = owner;
                state.authorization = getAuthorization();
                state.sessionRevision = getSessionRevision();
                send(param, customSiteUrl, state);
                return;
              }
              failAsGuest();
            }, function () { if (!state.aborted && !state.sessionChanged) failAsGuest(); });
            return;
          }
          var revisionBeforeRenewal = state.sessionRevision;
          // 快照会在回调之前推进版本并换上新 token。先记下进行中的续登,在途请求才不会被误判为换登录。
          if (state.owner) {
            var trackedRenewal = ownRenewals[revisionBeforeRenewal];
            if (!trackedRenewal || trackedRenewal.owner !== state.owner || trackedRenewal.pending) {
              ownRenewals[revisionBeforeRenewal] = { owner: state.owner, pending: true };
            }
          }
          if (state.owner && isWriteRequest(param, method)) onExpiring(function () {
            if (state.aborted || state.sessionChanged || state.expired) return;
            state.expired = true;
            if (typeof param.fail == 'function') param.fail(res.data, res.statusCode == 401 ? 401 : bodyCode);
            typeof param.complete == 'function' && param.complete(res.data || res);
            hideToast(); // 由登录窗说明,不叠提示
          });
          reLogin(function (ok, result) {
            var finishedSameMember = false;
            try {
              finishedSameMember = !!(ok && result && typeof result.isCurrentSession === 'function'
                && result.isCurrentSession() && state.owner && state.owner === String(getUserID() || ''));
            } catch (stale) { finishedSameMember = false; }
            if (finishedSameMember) {
              // L10-025:记下「本客户端自己完成的同账号续登」:旧版本号 → 新版本号
              ownRenewals[revisionBeforeRenewal] = { owner: state.owner, revision: getSessionRevision(),
                authorization: getAuthorization(),
                current: function () { return result.isCurrentSession(); } };
            } else {
              var tracked = ownRenewals[revisionBeforeRenewal];
              if (tracked && tracked.pending && tracked.owner === state.owner) delete ownRenewals[revisionBeforeRenewal];
            }
            if (state.aborted || state.sessionChanged) return;
            if (state.expired) { promptExpired(state.owner); return; }
            // 只有自己完成的首登可把匿名请求绑定到新身份，外部换号不能冒充首登。
            if (!state.owner && ok && result && typeof result.isCurrentSession === 'function' && result.isCurrentSession()) {
              state.owner = String(getUserID() || '');
            }
            var ownSessionCleared = !ok && result && result.sessionCleared && !getUserID() && !getAuthorization();
            if (((ownerChanged() || !ok && state.sessionRevision !== getSessionRevision()) && !ownSessionCleared)
                || (result && result.reason === 'sessionChanged')) { stopForSessionChange(); return; }
            if (ok) {
              if (result && typeof result.isCurrentSession === 'function' && !result.isCurrentSession()) { stopForSessionChange(); return; }
              state.authorization = getAuthorization();
              state.sessionRevision = getSessionRevision();
              state.renewalCurrent = result && typeof result.isCurrentSession === 'function'
                ? function () { return result.isCurrentSession(); } : null;
              send(param, customSiteUrl, state); // 用新 token 重试原请求(共享 state 防二次重登)
            } else {
              hideToast();
              if (typeof param.fail == 'function') {
                // HTTP 401 保留 HTTP status；HTTP 200 包裹业务 code=401/2 时保留业务鉴权码。
                // 若一律传外层 200，权限页会把重登失败误判为普通业务失败并保留旧敏感快照。
                var authFailureStatus = res && res.statusCode == 401
                  ? 401
                  : bodyCode;
                param.fail(res.data, authFailureStatus);
              } else if (!param.silentError) {
                showToast('登录已过期，请重新进入');
              }
              // 无重试:在此触发本次被抑制的 complete(一次),保证 fail 先于 complete。
              typeof param.complete == 'function' && param.complete(res && res.data ? res.data : res);
            }
          });
          return;
        }
        // #472-2:同意接口 requestId 冲突 → 换新号重发恰好一次(共享 state.consentRetried,第二次冲突不再重发)。
        if (!state.consentRetried && isConsentRequestConflict(param, res, bodyCode)) {
          var freshParam = withFreshConsentRequestId(param, newRequestId);
          if (freshParam) {
            state.consentRetried = true;
            suppressComplete = true; // 本次交给重发那一跳收尾,complete 只触发一次
            send(freshParam, customSiteUrl, state);
            return;
          }
        }
        // HTTP 状态码异常(非可重试 401)。
        if (res.statusCode && res.statusCode != 200) {
          hideToast();
          if (typeof param.successStatusAbnormal == 'function') {
            // 第二个参数是 HTTP 状态码:调用方靠它区分「4xx 明确失败」与「5xx/408 结果未知」(P0-2)。
            param.successStatusAbnormal(res.data, res.statusCode);
          } else if (typeof param.fail == 'function') {
            // 没挂 successStatusAbnormal 时回落到 fail:否则两个回调都不触发,
            // 调用方的「解锁提交态」永远不执行(baoming 补报价曾因此锁死 isPaying)。
            param.fail(res.data, res.statusCode);
          } else if (!param.silentError && !roleViewSuppressed) {
            // HTTP 异常也必须经过统一错误映射，禁止把后端内部 API 路径透传到用户界面。
            showToast(getErrorMessage(res.data, '请求失败（' + res.statusCode + '）'));
          }
          return;
        }
        var body = res.data || {};
        if (!roleViewSuppressed && shouldAutoToast(param, body)) {
          showToast(getErrorMessage(body, '操作失败'));
        }
        typeof param.success == 'function' && param.success(body);
      },
      fail: function (res) {
        if (state.aborted || state.sessionChanged) return;
        if (sessionChanged()) { stopForSessionChange(); return; }
        responseObserved = true;
        // 传输层失败(断网/超时)可以原样重发:调用方显式声明 retry 才重试,
        // 而且只在这一支重试 —— code!=200 是业务结论,重试只会把同一个错误再问一遍。
        // ⚠️ 仅供只读请求声明。写请求重发 = 可能重复下单/重复核销。
        var left = Number(param.retry);
        if (Number.isFinite(left) && left > 0) {
          var next = Object.assign({}, param, { retry: left - 1 });
          state.transportRetryAttempt += 1;
          var attemptIndex = state.transportRetryAttempt;
          suppressComplete = true; // 这次失败交给重试那一跳收尾,complete 只在最后一跳触发一次
          scheduleRetry(function () {
            if (state.aborted || state.sessionChanged) return;
            send(next, customSiteUrl, state);
          }, 400 * attemptIndex);
          return;
        }
        hideToast();
        var failData = res && res.data ? res.data : res;
        if (failData && typeof failData === 'object') sanitizeResponseMessage(failData, '网络异常，请稍后重试');
        if (typeof param.fail == 'function') {
          param.fail(failData);
        } else {
          showToast(getErrorMessage(failData, '网络异常，请稍后重试'));
        }
      },
      complete: function (res) {
        if (state.aborted || state.sessionChanged) return;
        if (suppressComplete) return; // 被重登重试/失败分支接管,避免 complete 双触发或早于 fail
        if (!responseObserved && sessionChanged()) { stopForSessionChange(); return; }
        typeof param.complete == 'function' && param.complete(res && res.data ? res.data : res);
      }
    };
    requestOptions.timeout = param.timeout != null ? param.timeout : defaultTimeoutMs;
    var task = wxRequest(requestOptions);
    // reLogin 在测试或某些实现里可能同步重入 send()；只让当前尝试登记自己的 task，
    // 避免外层同步返回后把重试那一跳的 RequestTask 覆盖掉。
    if (!state.aborted && state.attempt === attempt) state.task = task;
    return control;
  }

  return { send: send };
}

module.exports = { clientBuildType: clientBuildType, createRequestClient: createRequestClient, isWriteRequest: isWriteRequest, WRITE_TOKENS: WRITE_TOKENS, READ_EXCEPTIONS: READ_EXCEPTIONS };
