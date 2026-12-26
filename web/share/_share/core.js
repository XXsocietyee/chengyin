/*
 * 城瘾分享落地页的纯逻辑：路径路由、id 校验、接口请求、字段投影、文本清洗、时间格式。
 * 不碰 DOM，浏览器里挂到 window.CheinShareCore，node 测试里直接 require。
 * 不读写 cookie / storage，不打日志，不上报。链接里的邀请码、inviter 等查询值一律不读、不显示、不外发。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CheinShareCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // 有游客接口的详情页。endpoint 与证明见 docs/delivery/share-pages/RELEASE.md「游客接口」。
  var DETAIL = {
    '/pages/topic/index/index': 'topic',
    '/pages/square/detail/index': 'post',
    '/pages/activity/detail/index': 'activity',
    '/pages/activity/official-detail/index': 'official',
    '/pages/club/detail/index': 'club'
  };

  // 其余 App 链接文件声明的路径和 App 会拼出的路径：只给通用落地页，不发请求。
  var LANDING_EXACT = [
    '/door', '/team/join', '/pages/team/join/index', '/pages/index/index', '/badge', '/merchant/team',
    '/catalog', '/catalog/list', '/catalog/filters', '/catalog/info',
    '/pages/templatedetail/templatedetail', '/subpackageRoam/poi-detail/index', '/subpackageRoam/session/index',
    '/pages/activity/list/index', '/pages/userinfo/userinfo', '/pages/templatedetail/topic-detail/index',
    '/subpackageRoam/official-route/index', '/pages/play/index',
    '/subpackageA/pages/infomationdetail/infomationdetail', '/subpackageA/pages/video-bounty/index',
    '/subpackageMember/market/passes/index', '/subpackageMember/market/pass/index',
    '/subpackageMember/market/gift/index', '/subpackageMember/market/membership/index',
    '/subpackageMember/market/library/index', '/subpackagePass/reveal/index',
    '/subpackageJourney/pages/landing/index', '/subpackageJourney/pages/seats/index',
    '/subpackageJourney/pages/promo/index', '/subpackageJourney/pages/report/index',
    '/subpackageJourney/pages/settle/index',
    // App 会拼、但 App 链接文件未声明的路径（见 RELEASE.md「未声明路径」）。
    '/share', '/pages/merchant/apply/index'
  ];
  // 前缀：App 链接文件里的 /app/*、/merchant/public-home/*，以及 App 拼的 /e/<id>、/t/<code>、/g/<room>。
  var LANDING_PREFIX = ['/app/', '/merchant/public-home/', '/e/', '/t/', '/g/'];

  var ID_RE = /^[1-9][0-9]{0,15}$/;

  /** 一个正整数（十进制规范写法、不超过 2^53-1）；其他一律 null。 */
  function parseId(raw) {
    if (typeof raw !== 'string' || !ID_RE.test(raw)) return null;
    var n = Number(raw);
    return Number.isSafeInteger(n) ? n : null;
  }

  /** 只取唯一的 id 查询值；出现零次或多次都算无效。其他查询值不读。 */
  function readId(search) {
    var query = typeof search === 'string' ? search.replace(/^\?/, '') : '';
    var found = [];
    query.split('&').forEach(function (pair) {
      var eq = pair.indexOf('=');
      var key = eq < 0 ? pair : pair.slice(0, eq);
      if (key === 'id') found.push(eq < 0 ? '' : pair.slice(eq + 1));
    });
    return found.length === 1 ? parseId(found[0]) : null;
  }

  /**
   * 路径 → { kind, id }。kind 为 topic/post/activity/official/club 且 id 有效时才会请求；
   * 其余（未知路径、缺 id、坏 id）都是 { kind: 'landing' }。
   */
  function route(pathname, search) {
    var path = typeof pathname === 'string' ? pathname : '';
    var kind = Object.prototype.hasOwnProperty.call(DETAIL, path) ? DETAIL[path] : null;
    if (kind) {
      var id = readId(search);
      return id ? { kind: kind, id: id, path: path } : { kind: 'landing', path: path };
    }
    return { kind: 'landing', path: path };
  }

  /** 这个路径是否由分享页接管（详情或落地页）。 */
  function claims(pathname) {
    if (Object.prototype.hasOwnProperty.call(DETAIL, pathname)) return true;
    if (LANDING_EXACT.indexOf(pathname) >= 0) return true;
    return LANDING_PREFIX.some(function (p) { return pathname.indexOf(p) === 0 && pathname.length > p.length; });
  }

  // ---------- 文本 ----------

  var ENTITIES = { '&nbsp;': ' ', '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&apos;': "'" };

  /** 服务端文本 → 一行纯文本：去标签、解常见实体、去控制字符、合并空白。结果只经 textContent 上屏。 */
  function plainText(value) {
    if (typeof value !== 'string') return '';
    return value
      .replace(/<(script|style)[^>]*>[\s\S]*?<\/\1\s*>/gi, ' ')
      .replace(/<[^>]*>/g, ' ')
      .replace(/&(nbsp|amp|lt|gt|quot|#39|apos);/g, function (m) { return ENTITIES[m]; })
      .replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  /** 截到 max 个字符（按码点），超出加省略号。 */
  function clip(text, max) {
    var chars = Array.from(text || '');
    return chars.length <= max ? chars.join('') : chars.slice(0, max - 1).join('').trimEnd() + '…';
  }

  // ---------- 图片 ----------

  /** 只放行配置里的 https 主机；这两个自有主机的 明文 http 地址升级为 https（与 App PlayStationImage.secured 一致）。 */
  function safeImage(value, hosts) {
    if (typeof value !== 'string') return null;
    var first = value.split(/[,;]/)[0].trim();
    if (!first) return null;
    var url;
    try { url = new URL(first); } catch (e) { return null; }
    var host = url.hostname.toLowerCase();
    if ((hosts || []).indexOf(host) < 0) return null;
    if (url.protocol === 'http:') url.protocol = 'https:';
    if (url.protocol !== 'https:' || url.username || url.password || url.port) return null;
    return url.href;
  }

  // ---------- 时间 ----------

  function validZone(zone) {
    if (typeof zone !== 'string' || !zone || zone.length > 64) return false;
    try { new Intl.DateTimeFormat('en', { timeZone: zone }); return true; } catch (e) { return false; }
  }

  function toInstant(value) {
    if (typeof value === 'number' && isFinite(value)) return new Date(value);
    if (typeof value !== 'string' || !value) return null;
    // 只认带时区标记的 ISO 时刻（Z 或 ±hh:mm），无标记的本地串不当 UTC 猜。
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})$/.test(value)) return null;
    var d = new Date(value);
    return isNaN(d.getTime()) ? null : d;
  }

  function locale(lang) { return lang === 'en' ? 'en-US' : 'zh-CN'; }

  function parts(date, zone, lang) {
    var fmt = new Intl.DateTimeFormat(locale(lang), {
      timeZone: zone, year: 'numeric', month: lang === 'en' ? 'short' : 'numeric', day: 'numeric',
      weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZoneName: 'short'
    });
    var out = {};
    fmt.formatToParts(date).forEach(function (p) { out[p.type] = p.value; });
    return out;
  }

  function dayText(p, lang) {
    return lang === 'en'
      ? p.weekday + ', ' + p.month + ' ' + p.day + ', ' + p.year
      : p.year + '年' + p.month + '月' + p.day + '日 ' + p.weekday;
  }

  /**
   * 活动时间：服务端同时给了 IANA 时区和带时区标记的开始时刻时，按活动自己的时区写，并带时区缩写；
   * 否则用服务端给的本地时间串原样（去掉秒），不做换算；该串是中国时间（localIsChina）时英文页注明。都没有返回 ''。
   */
  function eventTime(input, lang) {
    var zone = input && input.timezone;
    var start = input && toInstant(input.startUtc);
    if (start && validZone(zone)) {
      var a = parts(start, zone, lang);
      var text = dayText(a, lang) + ' ' + a.hour + ':' + a.minute;
      var end = toInstant(input.endUtc);
      if (end && end > start) {
        var b = parts(end, zone, lang);
        text += dayText(b, lang) === dayText(a, lang)
          ? '–' + b.hour + ':' + b.minute
          : ' – ' + dayText(b, lang) + ' ' + b.hour + ':' + b.minute;
      }
      return text + ' ' + a.timeZoneName;
    }
    var local = localText(input && input.startLocal);
    if (!local) return '';
    var endLocal = localText(input && input.endLocal);
    var plain = endLocal && endLocal !== local ? local + ' – ' + endLocal : local;
    return lang === 'en' && input.localIsChina ? plain + ' (China time)' : plain;
  }

  function localText(value) {
    if (typeof value !== 'string') return '';
    var m = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})(:\d{2})?$/.exec(value.trim());
    return m ? m[1] + ' ' + m[2] : '';
  }

  // ---------- 接口 ----------

  /**
   * 每类页面的游客接口：只带 id 一个参数。不带 cookie、不带 referrer、不跟随跳转。
   * 证明（为何是游客接口、为何不出私有/未审内容）写在 RELEASE.md，并在这里逐条点名。
   */
  var ENDPOINTS = {
    // ApiTopicController#topicInfo：@Anonymous，游客 memberId=0 只过公开闸（CmsTopicMapper.xml status=1 and user_status=1）。
    // 评价预览最少 1 条（resolveTopicCommentLimit），页面不读。
    topic: function (id) { return { method: 'POST', path: 'api/topic/info-to-user', form: { id: String(id), commentLimit: '1' } }; },
    // ApiCommunityPostController#detail：@Anonymous，visibilityPolicy 只给 PUBLISHED + PUBLIC；媒体只给 review_state=PASS。
    // 旧的 POST /api/creativesquare/info 已停用（410）。
    post: function (id) { return { method: 'GET', path: 'api/v1/community/posts/' + id }; },
    // ApiActivityController#activityInfo：@Anonymous，ActivityGuestProjection（status=1 且 publishStatus=1，去名单/评价）。
    activity: function (id) { return { method: 'POST', path: 'api/activity/info', form: { id: String(id) } }; },
    // ApiOfficialEventController#detail：SecurityConfig 只放行 GET；草稿(0)、下架(9) 不出；游客无本人态。
    official: function (id) { return { method: 'GET', path: 'api/official/events/' + id }; },
    // ApiClubController#detail：@Anonymous，@RequestBody JSON；游客走 guestCanViewClub（status=1 且公开可见），
    // 否则 error「这个俱乐部只对成员开放」；出参 PublicClubVO 白名单，游客不下发欢迎语、公开可见开关。
    club: function (id) { return { method: 'POST', path: 'api/club/detail', json: { id: id } }; }
  };

  function request(kind, id, config) {
    var spec = ENDPOINTS[kind](id);
    var base = String(config.apiBase || '/prod-api/');
    if (base.charAt(0) !== '/' || base.charAt(1) === '/') throw new Error('apiBase must be a relative path');
    if (base.slice(-1) !== '/') base += '/';
    var init = {
      method: spec.method, credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store',
      redirect: 'error', mode: 'same-origin', headers: { Accept: 'application/json' }
    };
    if (spec.form) {
      init.headers['Content-Type'] = 'application/x-www-form-urlencoded;charset=UTF-8';
      init.body = Object.keys(spec.form).map(function (k) {
        return encodeURIComponent(k) + '=' + encodeURIComponent(spec.form[k]);
      }).join('&');
    }
    if (spec.json) {
      init.headers['Content-Type'] = 'application/json;charset=UTF-8';
      init.body = JSON.stringify(spec.json);
    }
    return { url: base + spec.path, init: init };
  }

  /**
   * 拉取并投影。返回 { state: 'ready', view } | { state: 'missing' } | { state: 'offline' }。
   * offline：网络错误、超时、5xx、非 JSON —— 可重试。missing：其余一切（含 4xx、业务码非 200、关键字段缺）。
   */
  function load(routeInfo, deps) {
    var config = deps.config;
    var req = request(routeInfo.kind, routeInfo.id, config);
    var controller = typeof AbortController === 'function' ? new AbortController() : null;
    if (controller) req.init.signal = controller.signal;
    var timer = controller ? setTimeout(function () { controller.abort(); }, config.requestTimeoutMs || 10000) : null;
    function done(result) { if (timer) clearTimeout(timer); return result; }
    return Promise.resolve()
      .then(function () { return deps.fetch(req.url, req.init); })
      .then(function (res) {
        if (!res || res.status >= 500 || res.status === 0) return { offline: true };
        if (!res.ok) return { missing: true };
        return res.json().then(function (body) { return { body: body }; }, function () { return { offline: true }; });
      }, function () { return { offline: true }; })
      .then(function (r) {
        if (r.offline) return done({ state: 'offline' });
        if (r.missing) return done({ state: 'missing' });
        var view = project(routeInfo, r.body, config);
        return done(view ? { state: 'ready', view: view } : { state: 'missing' });
      });
  }

  function okData(body) {
    if (!body || typeof body !== 'object' || body.code !== 200) return null;
    var data = body.data;
    return data && typeof data === 'object' && !Array.isArray(data) ? data : null;
  }

  function str(obj, key) { return obj && typeof obj[key] === 'string' ? obj[key] : ''; }

  /** 服务端答复 → 页面只需要的几项；拿不到名字就当不可见。 */
  function project(routeInfo, body, config) {
    var hosts = config.imageHosts || [];
    var data = okData(body);
    if (!data) return null;
    var view = { kind: routeInfo.kind, id: routeInfo.id, path: routeInfo.path, name: '', summary: '', cover: null, when: null, place: '', members: null, noindex: false };
    var pick = PROJECT[routeInfo.kind];
    if (!pick(view, data, hosts)) return null;
    view.name = clip(plainText(view.name), 60);
    view.summary = clip(plainText(view.summary), 120);
    view.place = clip(plainText(view.place), 80);
    return view.name ? view : null;
  }

  function firstImage(media, hosts) {
    if (!Array.isArray(media)) return null;
    for (var i = 0; i < media.length; i++) {
      var m = media[i];
      if (m && m.media_type === 'IMAGE') {
        var url = safeImage(str(m, 'derived_object_key'), hosts);
        if (url) return url;
      }
    }
    return null;
  }

  var PROJECT = {
    // TopicInfoVO：name / description / imgUrl / addressName；startDate 为中国时间文本，timezone + startAtUtc 为同一时刻。
    topic: function (view, d, hosts) {
      view.name = str(d, 'name');
      view.summary = str(d, 'description');
      view.cover = safeImage(str(d, 'imgUrl'), hosts);
      view.when = { timezone: str(d, 'timezone'), startUtc: d.startAtUtc, endUtc: d.endAtUtc, startLocal: str(d, 'startDate'), endLocal: str(d, 'endDate'), localIsChina: true };
      view.place = str(d, 'addressName');
      return true;
    },
    // data = { post: { title, body, ... }, media: [{ media_type, derived_object_key（短时签名地址） }] }。作者信息不上屏。
    post: function (view, d, hosts) {
      var post = d.post && typeof d.post === 'object' ? d.post : null;
      if (!post) return false;
      var title = plainText(str(post, 'title'));
      var body = plainText(str(post, 'body'));
      view.name = clip(title || body, 30);
      view.summary = title ? clip(body, 80) : (Array.from(body).length > 30 ? clip(body, 80) : '');
      view.cover = firstImage(d.media, hosts);
      view.noindex = true;
      return true;
    },
    // ActivityInfoVO。俱乐部活动对非成员只回 { gate: true, ... }：按不可看处理，不显示门卡里的名字。
    activity: function (view, d, hosts) {
      if (d.gate) return false;
      view.name = str(d, 'name');
      view.summary = str(d, 'description');
      view.cover = safeImage(str(d, 'imgUrl'), hosts);
      view.when = { timezone: str(d, 'timezone'), startUtc: d.startAtUtc, endUtc: d.endAtUtc, startLocal: str(d, 'startDate'), endLocal: str(d, 'endDate'), localIsChina: true };
      view.place = str(d, 'addressName') || str(d, 'address');
      return true;
    },
    // OfficialEventServiceImpl.baseVo / OfficialEventV2ServiceImpl.eventBase：title / subtitle / coverImg / city / activityStart。
    // 服务端能定出时区时另给 timezone + startAtUtc / endAtUtc（OfficialEventServiceImpl.attachEventTimes），按活动时区写；
    // 没给时与小程序 official-detail 的 chinaParts 一致按中国时间写。
    official: function (view, d, hosts) {
      view.name = str(d, 'title');
      view.summary = str(d, 'subtitle');
      view.cover = safeImage(str(d, 'coverImg'), hosts);
      var zone = str(d, 'timezone');
      view.when = validZone(zone) && toInstant(d.startAtUtc)
        ? { timezone: zone, startUtc: d.startAtUtc, endUtc: d.endAtUtc }
        : { timezone: 'Asia/Shanghai', startUtc: d.activityStart, endUtc: d.activityEnd };
      view.place = str(d, 'city');
      return true;
    },
    // PublicClubVO：name / cover（没有用 logo）/ description / city / memberCount。
    // 主理人 memberId、leaderName、标签、价格、本人态等一律不读。
    club: function (view, d, hosts) {
      view.name = str(d, 'name');
      view.summary = str(d, 'description');
      view.cover = safeImage(str(d, 'cover'), hosts) || safeImage(str(d, 'logo'), hosts);
      view.place = str(d, 'city');
      var n = d.memberCount;
      view.members = typeof n === 'number' && Number.isSafeInteger(n) && n > 0 ? n : null;
      return true;
    }
  };

  /** 成员人数：「12 人」/「12 members」；没有返回 ''。 */
  function memberText(n, lang) {
    if (typeof n !== 'number' || !Number.isSafeInteger(n) || n <= 0) return '';
    var num = new Intl.NumberFormat(locale(lang)).format(n);
    return lang === 'en' ? num + (n === 1 ? ' member' : ' members') : num + ' 人';
  }

  // ---------- 文案 ----------

  var COPY = {
    zh: {
      brand: '城瘾', line: '城瘾 · 城市游玩', loading: '正在加载', missing: '这个内容现在无法查看。',
      offline: '没有加载出来，请检查网络后重试。', retry: '重试', open: '在城瘾中打开', inBrowser: '点右上角 ···，选择在浏览器中打开', get: '获取城瘾 App',
      mini: '微信小程序', miniAlt: '城瘾微信小程序码', time: '时间', place: '地点', city: '城市', members: '成员', cover: '封面', title: '城瘾'
    },
    en: {
      brand: 'Chein', line: 'Chein · city play', loading: 'Loading', missing: 'This is not available right now.',
      offline: 'This did not load. Check your connection and try again.', retry: 'Try again', open: 'Open in Chein', inBrowser: 'Tap ··· at the top right and open in your browser',
      get: 'Get the Chein app', mini: 'WeChat mini program', miniAlt: 'Chein WeChat mini program code',
      time: 'Time', place: 'Place', city: 'City', members: 'Members', cover: 'Cover', title: 'Chein'
    }
  };

  /** 中文默认；浏览器首选语言明确不是中文时用英文。 */
  function pickLang(languages) {
    var list = Array.isArray(languages) ? languages : [];
    var first = typeof list[0] === 'string' ? list[0].toLowerCase() : '';
    if (!first) return 'zh';
    return first === 'zh' || first.indexOf('zh-') === 0 ? 'zh' : 'en';
  }

  /** 「在城瘾中打开」：App 的 chein://mp/<页面>?id=<id>，只带 id。 */
  function appLink(view, config) {
    var scheme = typeof config.appLinkBase === 'string' ? config.appLinkBase : '';
    if (!/^chein:\/\/mp\/$/.test(scheme) || !view || !parseId(String(view.id))) return '';
    return scheme + view.path.slice(1) + '?id=' + view.id;
  }

  /**
   * 「在城瘾中打开」在这台设备上怎么走：
   * 'app' = iPhone / iPad 的浏览器，显示按钮；'browser' = iPhone / iPad 的微信内（拦截自定义协议），显示一句指引；
   * 'none' = Android、电脑等没有城瘾 App 的设备，两样都不显示。iPadOS 自报 Macintosh，用触点数区分。
   */
  function openWay(nav) {
    var ua = nav && typeof nav.userAgent === 'string' ? nav.userAgent : '';
    var ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && Number(nav.maxTouchPoints) > 1);
    if (!ios) return 'none';
    return /MicroMessenger/i.test(ua) ? 'browser' : 'app';
  }

  /** 获取 App：只认 https://apps.apple.com/ 地址；空或别的都不显示按钮。 */
  function storeLink(config) {
    var raw = typeof config.appStoreUrl === 'string' ? config.appStoreUrl.trim() : '';
    if (!raw) return '';
    try {
      var url = new URL(raw);
      return url.protocol === 'https:' && url.hostname === 'apps.apple.com' && !url.username && !url.search ? url.href : '';
    } catch (e) { return ''; }
  }

  /** 小程序码：同源相对路径的图片；空则不显示。 */
  function miniCode(config) {
    var raw = typeof config.miniProgramCodeUrl === 'string' ? config.miniProgramCodeUrl.trim() : '';
    return /^\/[A-Za-z0-9._\-\/]+\.(png|jpg|jpeg|webp)$/.test(raw) && raw.indexOf('..') < 0 && raw.indexOf('//') !== 0 ? raw : '';
  }

  return {
    DETAIL: DETAIL, LANDING_EXACT: LANDING_EXACT, LANDING_PREFIX: LANDING_PREFIX, ENDPOINTS: ENDPOINTS, COPY: COPY,
    parseId: parseId, readId: readId, route: route, claims: claims, plainText: plainText, clip: clip,
    safeImage: safeImage, eventTime: eventTime, memberText: memberText, request: request, load: load, project: project,
    pickLang: pickLang, appLink: appLink, openWay: openWay, storeLink: storeLink, miniCode: miniCode
  };
});
