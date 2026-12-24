const { isValidMobile } = require('./form-state.js');

const STORAGE_KEY = 'p3_analytics_queue_v1';
const MAX_QUEUE = 100;
const MAX_BATCH = 50;
// r17-L04 自检:发布顺序无关。客户端先于服务端上线时,老服务端会整批拒收新事件名(code 500「不支持的埋点事件：X」),
// 或接口缺失(HTTP 4xx)。这类「服务端明确不收」的批次按条计次,满 MAX_REFUSED_TRIES 次丢弃;
// 认出的不支持事件名本进程内整类丢弃、不再排队;超过服务端时间窗(14 天)的事件也丢。网络失败 / 5xx 不计次。
const MAX_TRIES = 3, MAX_AGE = 12096e5, dropped = {};
// 攒着发:第一条进来才开一只 30 秒的表,到点、切后台一起发;买票付款这一路马上发。玩家动作在路上(hold)就再等,最多 10 秒。
const GAP = 3e4, HOLD_MAX = 1e4, URGENT = /^(signup_submit|payment_success|solo_ticket_purchase|code_redeem_success|checkout_.+|pay_.+)$/;
let timer = 0, late = 0, held = 0, away = false;
// 自动幂等键的进程内序号：同一毫秒的不同事件不能因随机后缀碰撞被同键去重误吞。
let generatedKeySeq = 0;
const SENSITIVE_PROPERTY_KEY = /(phone|mobile|bank|card|identity|idcard|realname|name|email|address|location|latitude|longitude|openid|unionid|session|token|keyword|content|comment|message|reply|input|output|text|title|description)/i;
const EMAIL_VALUE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const LONG_DIGITS_VALUE = /^\d{15,19}$/;

const ALLOWED_EVENTS = {
  search_submit: true,
  content_view: true,
  content_like: true,
  content_favorite: true,
  content_share: true,
  signup_submit: true,
  payment_success: true,
  topic_publish_success: true,
  activity_publish_success: true,
  template_reuse: true,
  coupon_verify: true,
  withdrawal_submit: true,
  // M9 埋点与学习飞轮:自玩/游玩/掉落/点亮/轨迹/XP/转化 事件(彩蛋 2026-09-09 整条下线)
  solo_ticket_purchase: true,
  play_arrive_success: true,
  play_arrive_fallback: true,
  node_abandon: true,
  drop_shown: true,
  citymap_view: true,
  citymap_share: true,
  track_record_start: true,
  track_record_finish: true,
  track_to_topic: true,
  xp_alloc_done: true,
  become_leader_cta: true,
  // P0 自由定向推荐条:换一个 / 采纳(完成即推荐节点)
  play_rec_swap: true,
  play_rec_accept: true,
  // 1.06 体验版真机自报(pages/play/utils/perf-probe.js,只在体验版 / 开发版发)
  client_perf: true,
  // CG-01-P2-9 / CG-09-P2-6 玩法站过程(后端 #866 ApiAnalyticsController 同名白名单):进站 / 开提示 / 跳过 /
  // 辅助完成 / 答错 / 玩家报问题(issueKind) / 看资料图。bizType=topic_node、bizId=站 id,只记枚举码
  stage_enter: true,
  hint_open: true,
  stage_skip: true,
  assisted_complete: true,
  wrong_answer: true,
  stage_issue_report: true,
  material_view: true,
  // 完赛结算页附近路线卡：曝光 → 点击购票详情，两段组成一跳灰度漏斗。
  finish_route_recommendation_shown: true,
  finish_route_recommendation_click: true,
  // P2 漫游 roam Core Loop:开始 / 发现 POI / 结束结算
  roam_start: true,
  roam_poi_found: true,
  roam_finish: true,
  // 无形陪伴 V1：只记录表面是否真实展示/关闭，不记录话术、地点坐标或足迹内容。
  roam_route_story_shown: true,
  roam_poi_meaning_shown: true,
  roam_footprint_hint_shown: true,
  roam_footprint_hint_dismissed: true,
  // P0-1 首次发现商家二选一卡:领券/做任务点击(变现钩子转化)
  roam_discover_reward_click: true,
  roam_exploreday_reco_shown: true,
  roam_exploreday_reco_click: true,
  roam_share_channel: true,
  // U-171 分享回执(漫游 / 广场):只放渠道码、结果码与业务 id
  roam_share_complete: true,
  roam_share_fail: true,
  square_share_complete: true,
  square_share_fail: true,
  // P1-021 章节块流形状不对、故事流回落 description:只放章节 id 与原因码
  chapter_blocks_parse_failed: true,
  // 漫游 NPC Event 轨:profile 到货 / 气泡真实展示(properties 无原文无坐标)
  npc_profile_loaded: true,
  npc_bubble_impression: true,
  npc_chat_open: true,
  npc_chat_submit: true,
  npc_chat_complete: true,
  npc_chat_cancel: true,
  // 2026-11-22 路线购买漏斗(biz/checkout-1122;服务端白名单同名由 biz/funnel-1122 加):
  // content_view → checkout_open → checkout_profile_done(how) → pay_start(channel) → pay_cancel / pay_fail(reason)
  // → solo_ticket_purchase(以上两个已在前面声明)。bizType=topic、bizId=主题 id,properties 只放枚举码。
  checkout_open: true,
  checkout_profile_done: true,
  pay_start: true,
  pay_cancel: true,
  pay_fail: true,
  // R4 完局优惠卡(结算总览):卡真实出现 / 点击;只放卡种、商品 id、主题 id(服务端白名单由 biz/funnel-1122 承接)
  finish_offer_shown: true,
  finish_offer_click: true,
  // 平台兑换码:打开兑换页 / 首次兑换成功(重放不再记);只放 bizType 与作品数,不放码与会员
  code_redeem_open: true,
  code_redeem_success: true,
  // r17-L04 让「卡住」看得见(pages/play/utils/chapter-events.js、play-boot.js;chein-app 同名同字段)
  chapter_enter: true,
  chapter_end_shown: true,
  chapter_continue_tap: true,
  tap_dead: true,
  kit_fail: true,
  // 服务端逐条拒收的计数(只带拒收码与条数)
  analytics_reject: true,
  // r17-L22 反馈闭环(服务端同名白名单):开局 / 完局主漏斗两端、局后一题满意度、切后台、判定久等、故事流死胡同、前端异常计数
  play_start: true,
  route_finish: true,
  route_survey: true,
  play_hide: true,
  verdict_wait: true,
  flow_dead_end: true,
  client_error: true
};

let sessionContext = {
  sessionId: '',
  source: 'wechat_miniprogram'
};
let sessionAccountId = '';
let accountGeneration = 0;

function nowSessionId() {
  return 's_' + Date.now() + '_' + Math.floor(Math.random() * 100000);
}

function getAppSafe() {
  try {
    return getApp();
  } catch (e) {
    return null;
  }
}

function currentAccountId() {
  const app = getAppSafe();
  if (!app || typeof app.getUserID !== 'function') return 'anonymous';
  const id = app.getUserID();
  return id === null || id === undefined || id === '' ? 'anonymous' : String(id);
}

function currentAuthorization() {
  const app = getAppSafe();
  try { return app && typeof app.getAuthorization === 'function' ? app.getAuthorization() : ''; }
  catch (e) { return null; }
}

function queueKey(accountId) {
  return STORAGE_KEY + ':' + (accountId || currentAccountId());
}

function discardLegacyQueue() {
  try { wx.removeStorageSync(STORAGE_KEY); } catch (e) {}
}

// 未落盘的变化仅保留在本进程，落盘成功以前不能投递或确认。
const pendingQueues = Object.create(null);
function copyQueue(queue) { return JSON.parse(JSON.stringify(queue)); }
// 计次字段 _tries 只在本地队列里,不上送、不参与「同一条事件」的比对。
const wireEvent = ({ _tries, ...e }) => e;
const ident = (e) => JSON.stringify(wireEvent(e));
const pruneQueue = (q) => q.filter((e) => e && !dropped[e.eventName] && !(e._tries >= MAX_TRIES) && !(Date.parse(e.occurredAt) < Date.now() - MAX_AGE));

function getQueue(accountId) {
  if (pendingQueues[accountId]) return copyQueue(pendingQueues[accountId]);
  try {
    discardLegacyQueue();
    const queue = wx.getStorageSync(queueKey(accountId));
    if (queue && !Array.isArray(queue)) return null;
    return copyQueue(queue || []);
  } catch (e) {
    return null; // 读取失败不等于空队列，不能覆盖原记录。
  }
}

function setQueue(queue, accountId) {
  try {
    wx.setStorageSync(queueKey(accountId), copyQueue(queue));
    delete pendingQueues[accountId];
    return true;
  } catch (e) {
    pendingQueues[accountId] = copyQueue(queue);
    return false;
  }
}

function ensureAccountContext() {
  const accountId = currentAccountId();
  if (sessionAccountId !== accountId) {
    accountGeneration++;
    sessionAccountId = accountId;
    sessionContext = { sessionId: nowSessionId(), source: 'wechat_miniprogram' };
  } else if (!sessionContext.sessionId) {
    sessionContext.sessionId = nowSessionId();
  }
  return accountId;
}

function currentPagePath() {
  try {
    const pages = getCurrentPages();
    const page = pages && pages.length ? pages[pages.length - 1] : null;
    return page && page.route ? '/' + page.route : '';
  } catch (e) {
    return '';
  }
}

function sanitizeProperties(properties) {
  const source = properties && typeof properties === 'object' && !Array.isArray(properties) ? properties : {};
  const sanitized = {};
  Object.keys(source).forEach((key) => {
    const value = source[key], type = typeof value;
    // 只留有限数字、布尔与 ≤64 字且不像手机号 / 邮箱 / 卡号的字符串(null / undefined / 对象一律丢)。
    if (!SENSITIVE_PROPERTY_KEY.test(key) && (type === 'number' ? Number.isFinite(value) : type === 'boolean'
        || type === 'string' && value.length <= 64 && !isValidMobile(value) && !EMAIL_VALUE.test(value) && !LONG_DIGITS_VALUE.test(value))) {
      sanitized[key] = value;
    }
  });
  return sanitized;
}

function sanitizePropertiesJson(payload) {
  let properties = payload && payload.properties;
  if ((!properties || typeof properties !== 'object') && payload && payload.propertiesJson) {
    try {
      properties = JSON.parse(payload.propertiesJson);
    } catch (e) {
      properties = {};
    }
  }
  return JSON.stringify(sanitizeProperties(properties));
}

function normalizePayload(eventName, payload) {
  ensureAccountContext();
  const data = payload || {};
  return {
    eventName: eventName,
    // 身份归因由服务端认证用户处理，不把 openid 等稳定标识写入埋点队列。
    anonymousId: '',
    actorScope: 'member:' + sessionAccountId,
    sessionId: data.sessionId || sessionContext.sessionId,
    source: data.source || sessionContext.source,
    pagePath: data.pagePath || currentPagePath(),
    bizType: data.bizType || '',
    bizId: data.bizId || null,
    cityCode: data.cityCode || '',
    propertiesJson: sanitizePropertiesJson(data),
    idempotencyKey: data.idempotencyKey || data.eventKey
      || eventName + '_' + Date.now() + '_' + (++generatedKeySeq) + '_' + Math.floor(Math.random() * 10000),
    occurredAt: new Date().toISOString()
  };
}

// r17-L04:服务端逐条校验。accepted + rejected[] = 批大小 → 整批已有结论(落库或明确拒收),整批出队,被拒的不再重试;
// 否则(含老服务端短确认)= 未知,整批留在队列下次再试。被拒的另记一条 analytics_reject(只带拒收码与条数,自身被拒不再派生)。
function settledBatch(body, size) {
  const data = body && body.code === 200 && body.data || {}, rejected = data.rejected || [];
  return Number.isInteger(data.accepted) && data.accepted + rejected.length === size && rejected;
}

// 服务端回了话却没给出逐条结论 = 明确不收(老服务端整批拒收 / 短确认)。能认出事件名时带上,便于整类丢弃。
const refusedBatch = (body) => ({ refused: (/^不支持的埋点事件[：:]\s*(\w+)$/.exec(body && body.msg) || [, 1])[1] });

function postBatch(events, onDone) {
  const app = getAppSafe(), no = () => onDone(false);
  if (!app || !app.sendRequest || !app.globalData || !app.globalData.siteBaseUrl) return no();
  // 走统一请求通道(Phase 1.3):认证由 request-client 自动注入,不再手拼 Authorization。
  // 埋点全程静默:silentError 关业务错误 toast、successStatusAbnormal 吞 HTTP 异常,均归一为投递失败。
  try {
    app.sendRequest({
      url: '/api/analytics/events/batch',
      method: 'POST',
      header: { 'content-type': 'application/json' },
      // r17-L04:clientNowAtSend 让服务端按差值校正手机时钟,不再因手机快 5 分钟整条拒收
      data: { events: events.map(wireEvent), clientNowAtSend: Date.now() },
      silentError: true,
      success: (body) => onDone(settledBatch(body, events.length) || refusedBatch(body)),
      // 4xx(接口不存在 / 老服务端不认)= 明确不收,按条计次;5xx / 超时 / 网络失败 = 结果未知,只留待下次。
      successStatusAbnormal: (res, status) => onDone(status >= 400 && status < 500 && ![401, 408, 429].includes(+status) && { refused: 1 }),
      fail: no
    });
  } catch (e) {
    no();
  }
}

function setSessionContext(ctx) {
  const accountId = currentAccountId();
  if (sessionAccountId !== accountId) {
    accountGeneration++;
    sessionAccountId = accountId;
    sessionContext = { sessionId: '', source: 'wechat_miniprogram' };
  }
  sessionContext = Object.assign({}, sessionContext, ctx || {});
  if (!sessionContext.sessionId) {
    sessionContext.sessionId = nowSessionId();
  }
}

// 投递锁:同一时刻只允许一个批次在途,避免并发 flush 重复投递同一队头(契约#35)。
let flushing = false;

function arm(ms, fn) {
  const t = setTimeout(fn, ms);
  if (t && t.unref) t.unref();   // 单测进程不为这只表多等;小程序里是数字
  return t;
}

function due() {
  timer = 0;
  if (held > 0) { if (!late) late = arm(HOLD_MAX, flush); } else flush();
}

function later() {
  if (away) flush();
  else if (!timer && !late) timer = arm(GAP, due);
}

/** 玩家的动作发出去时调;回来了调返回的那个(多调不算) */
function hold() {
  let on = true;
  held++;
  return () => { if (on) { on = false; if (!--held && late) flush(); } };
}

/** 切后台 true:马上发、停表;回前台 false。后台里才记下的也马上发(小程序随时会被挂起) */
function background(on) {
  away = !!on;
  if (away) flush();
}

function flush() {
  clearTimeout(timer); clearTimeout(late); timer = late = 0;
  if (flushing) return;
  const accountId = ensureAccountContext();
  const queue = getQueue(accountId);
  if (!queue || !queue.length || accountId === 'anonymous') return;
  if (pendingQueues[accountId] && !setQueue(queue, accountId)) return;
  const generation = accountGeneration;
  const authorization = currentAuthorization(); // 仅内存快照，不落盘/埋点。
  const attempted = [];
  flushing = true;
  function accountChanged() {
    return currentAccountId() !== accountId || generation !== accountGeneration
      || currentAuthorization() !== authorization;
  }

  function drain() {
    if (accountChanged()) {
      flushing = false;
      // 旧代响应不写任一账号队列，新账号可自行排空原身份队列。
      flush();
      return;
    }
    const stored = getQueue(accountId);
    if (!stored) { flushing = false; return; }
    const latest = pruneQueue(stored);
    if ((pendingQueues[accountId] || latest.length !== stored.length) && !setQueue(latest, accountId)) { flushing = false; return; }
    const batch = copyQueue(latest.filter((e) => attempted.indexOf(ident(e)) < 0).slice(0, MAX_BATCH));
    if (!batch.length) { flushing = false; return; }
    const snapshots = batch.map(ident);
    attempted.push(...snapshots);
    let settled = false;
    postBatch(batch, (ok) => {
      if (settled) return;
      settled = true;
      if (accountChanged()) {
        flushing = false;
        flush();
        return;
      }
      if (ok) {
        // ok = rejected[](逐条已有结论,整批出队)或 { refused }(服务端明确不收:按条计次;认出的事件名整类丢弃)。
        const name = ok.refused, own = name ? [] : ok.filter((r) => r && r.eventName !== 'analytics_reject');
        if (own.length) track('analytics_reject', { properties: { n: own.length, code: Array.from(new Set(own.map((r) => r.code))).join().slice(0, 64) } });
        const current = getQueue(accountId);
        if (!current) { flushing = false; return; }
        if (batch.some((e) => e.eventName === name)) {
          // 同批其余事件不计次、本轮立即重发(每次至少丢一类,必然收敛)。
          dropped[name] = 1;
          attempted.splice(attempted.length - snapshots.length);
        }
        const remaining = pruneQueue(current.map((e) => {
          const i = snapshots.indexOf(ident(e));
          if (i < 0 || dropped[name]) return e;
          snapshots.splice(i, 1);
          return name && Object.assign({}, e, { _tries: (e._tries || 0) + 1 });
        }));
        // 出队落盘失败保留原已确认事件，重试仍用原身份；不忙循环。
        if (!setQueue(remaining, accountId)) {
          pendingQueues[accountId] = current;
          flushing = false;
          return;
        }
      }
      // 本轮每个原对象至多尝试一次；单批失败不阻断后批，也不盲重发未知原批。
      drain();
    });
  }
  drain();
}

function track(eventName, payload) {
  if (!ALLOWED_EVENTS[eventName] || dropped[eventName]) return false;
  const accountId = ensureAccountContext();
  const stored = getQueue(accountId);
  const queue = stored && pruneQueue(stored);
  if (!queue || queue.length >= MAX_QUEUE) return false;
  const event = normalizePayload(eventName, payload);
  // 同键重试沿用原内容与时间；异内容不替换已经排队的请求。
  if (queue.some((e) => e.eventName === event.eventName && e.idempotencyKey === event.idempotencyKey)) { later(); return false; }
  queue.push(event);
  const persisted = setQueue(queue, accountId);
  if (persisted) URGENT.test(eventName) ? flush() : later();
  return persisted;
}

module.exports = {
  track: track,
  flush: flush,
  hold: hold,
  background: background,
  setSessionContext: setSessionContext,
  sanitizeProperties: sanitizeProperties,
  settledBatch: settledBatch
};
