'use strict';
// 真的 pages/play 从 onLoad 走起,数它按先后发了哪些请求。时间是假的,每条请求 400 毫秒回来。
// 环境(wx)借 route-playthrough-page 的,页面方法一个都不换。
const path = require('node:path');
const Module = require('node:module');
const XCX = process.env.NET_XCX || path.join(__dirname, '../..');
const H = require(path.join(XCX, 'tests/helpers/route-playthrough-page.js'));
const SECRETS = /pages\/play\/|pages\/playkit\/|pages\/playrun\//;

// 分包异步加载:给页面这边的文件补上 require.async
const compile = Module.prototype._compile;
Module.prototype._compile = function (src, file) {
  if (!SECRETS.test(file) || /[\\/]test[s]?[\\/]/.test(file)) return compile.call(this, src, file);
  return compile.call(this, 'require.async=require.async||((id)=>Promise.resolve().then(()=>require(id)));' + src, file);
};

function open(o) {
  o = Object.assign({ rtt: 400, dice: false, sessionId: '51', mode: 1, activityId: '', attributes: [{ key: 'counter.observe', label: '观察', value: 3 }] }, o);
  let now = 0, seq = 0, timers = [];
  const real = { setTimeout: global.setTimeout, clearTimeout: global.clearTimeout, setInterval: global.setInterval, clearInterval: global.clearInterval, now: Date.now };
  const base = Date.UTC(2026, 11, 24, 4);
  const add = (fn, ms, every) => { timers.push({ id: ++seq, at: now + Math.max(0, Number(ms) || 0), fn, every }); return seq; };
  const drop = (id) => { timers = timers.filter((t) => t.id !== id); };
  global.setTimeout = (fn, ms, ...a) => add(() => fn(...a), ms); global.clearTimeout = drop;
  global.setInterval = (fn, ms) => add(fn, ms, Math.max(1, ms)); global.clearInterval = drop;
  Date.now = () => base + now;
  const breathe = () => new Promise((r) => setImmediate(r));
  const w = { log: [], live: 0, most: 0, sets: 0, bytes: 0, user: 7, auth: 'T', get now() { return now; } };
  w.wait = async (ms) => {
    const end = now + ms;
    for (let guard = 0; guard < 200000; guard += 1) {
      await breathe(); await breathe();
      const t = timers.filter((x) => x.at <= end).sort((a, b) => a.at - b.at || a.id - b.id)[0];
      if (!t) break;
      now = Math.max(now, t.at);
      if (t.every) t.at = now + t.every; else drop(t.id);
      t.fn();
    }
    now = end; await breathe();
  };
  H.installGlobals();
  Object.assign(global.wx, { onError() {}, offError() {}, onNetworkStatusChange() {}, offNetworkStatusChange() {}, getSetting: ({ success }) => success && success({ authSetting: {} }) }, o.wx);
  global.getCurrentPages = () => [{}, w.page || {}];
  w.done = o.done || new Set();
  const nodesBody = () => {
    const chapters = [[1, 2], [3, 4]].map((ids, i) => ({ chapterId: 701 + i, name: '第' + (i + 1) + '章', sortId: i, blocks: [{ type: 'text', key: 'o' + i, content: '开头。' }].concat(...ids.map((n) => [{ type: 'node', nodeId: 9000 + n }, { type: 'text', key: 't' + n, content: '走过了。' }])) }));
    const nodes = [1, 2, 3, 4].map((n) => ({ nodeId: 9000 + n, chapterId: n < 3 ? 701 : 702, sortId: n, name: '第' + n + '站', done: w.done.has(n), hookText: '', validationMethod: 1, latitude: 31.2, longitude: 121.4, question: '几个字?', advancedConfigJson: null }));
    const next = nodes.find((n) => !n.done);
    const d = { mode: o.mode, topicId: 17, topicName: '最后一件失物', city: '上海市', productType: 2, registered: true, playable: true, chapters, nodes, look: null,
      routeState: { routeMode: 'LINEAR', status: next ? 'ACTIVE' : 'COMPLETED', sessionId: o.sessionId, version: w.done.size + 1, configVersion: '3', attributes: o.attributes,
        currentNodeId: next ? next.nodeId : null, recommendedNodeId: next ? next.nodeId : null, nodeStates: Object.fromEntries(nodes.map((n) => [n.nodeId, n.done ? 'COMPLETED' : 'PLAYABLE'])), thoughts: [], opening: null } };
    if (o.dice) d.diceRun = { enabled: true, v: 1 };
    if (o.body) o.body(d);
    return { code: 200, data: d };
  };
  const app = { globalData: { siteBaseUrl: 'https://base', features: {} }, isDevEnv: () => false, getAuthorization: () => w.auth, getUserID: () => w.user, getRequestErrorMessage: (r, m) => m, _loginEpoch: 0,
    sendRequest: (r) => {
      const row = { at: now, method: r.method || 'GET', url: r.url.replace(/\/\d+(?=\/|$)/g, '/N'), raw: r.url, data: r.data, r };
      w.log.push(row); w.live += 1; w.most = Math.max(w.most, w.live);
      row.back = (fn) => { if (row.over) return; row.over = true; row.end = now; w.live -= 1; fn(); };
      if (o.hold && o.hold(row)) return undefined;
      add(() => row.back(() => {
        const own = o.serve && o.serve(row);
        if (own) return r.success(own);
        if (r.url === '/api/play/nodes') return r.success(nodesBody());
        if (r.url === '/api/analytics/events/batch') return r.success({ code: 200, data: { accepted: r.data.events.length, rejected: [] } });
        if (/orient\/scoring/.test(r.url)) return r.success({ code: 500, msg: '城市定向计分暂未开放', errorCode: 'ORIENT_SCORING_DISABLED' });
        return r.success({ code: 200, data: null });
      }), o.rtt);
      return undefined;
    } };
  w.app = app; global.getApp = () => app;
  for (const k of Object.keys(require.cache)) if (SECRETS.test(k) || /utils[\\/]analytics\.js$/.test(k)) delete require.cache[k];
  const config = H.loadPageConfig();
  const page = w.page = Object.assign({}, config);
  page.data = JSON.parse(JSON.stringify(config.data));
  page.route = 'pages/play/index';
  page.setData = function (patch, cb) {
    w.sets += 1; w.bytes += Buffer.byteLength(JSON.stringify(patch) || '');
    for (const [k, v] of Object.entries(patch || {})) { const keys = k.replace(/\[(\d+)\]/g, '.$1').split('.'); let at = page.data; for (const x of keys.slice(0, -1)) { if (at[x] == null) at[x] = {}; at = at[x]; } at[keys[keys.length - 1]] = v; }
    if (cb) cb.call(page);
  };
  page.selectComponent = () => null;
  page.createSelectorQuery = () => global.wx.createSelectorQuery();
  page.createIntersectionObserver = () => ({ relativeToViewport() { return this; }, relativeTo() { return this; }, observe() {}, disconnect() {} });
  w.names = () => w.log.map((x) => x.method + ' ' + x.url);
  w.close = () => { try { page.onUnload(); } catch (e) { /* 假环境缺件 */ } Object.assign(global, { setTimeout: real.setTimeout, clearTimeout: real.clearTimeout, setInterval: real.setInterval, clearInterval: real.clearInterval }); Date.now = real.now; timers = []; };
  page.onLoad(Object.assign({ topicId: '17' }, o.activityId ? { activityId: o.activityId } : {}, o.options));
  if (o.show !== false) page.onShow();
  return w;
}
module.exports = { open };
