'use strict';
// 验收台里假的那一半：登录、请求、换页。globalThis.CFG 由 run.js 给
if (typeof wx !== 'undefined') globalThis.WX = wx;
module.exports = { scenes: { site: { component: true, at: [0], props: {}, app: {}, wx: {} } } };
const C = globalThis.CFG, s = module.exports.scenes.site, vt = () => globalThis.SHOT.vt, G = { statusBarHeight: 47, navBarHeight: 44 }, SLIDE = 300;
globalThis.SAID = []; globalThis.DONE = 0; globalThis.WENT = 0;
const topic = (id, name) => ({ id, name, imgUrl: 'https://sample/' + C.look + '.jpg', productType: 1, subtitle: '', ...(C.dice ? { diceOn: true, lookJson: JSON.stringify({ style: C.look.toUpperCase() }) } : {}) }), base = { ownerType: 1, registrationStatus: 2, paymentStatus: 2, usableState: 'USABLE', usableUntil: null };
const mine = () => ({ ...base, id: 1, ownerId: C.carol || 4, clearState: globalThis.OVER ? 'CLEARED' : 'NOT_CLEARED', topicCompleted: !!globalThis.OVER, cmsTopic: topic(C.carol || 4, '样例路线') });
const rows = () => (C.seat ? [] : [mine()]).concat(C.many ? [2, 3].map((i) => ({ ...base, id: i, ownerId: 10 + i, clearState: 'NOT_CLEARED', topicCompleted: false, cmsTopic: topic(10 + i, '样例路线之' + i) })) : []);
const seat = { invitationId: 9, ownerType: 1, ownerId: 4, topicName: '样例路线', topicCover: 'https://sample/' + C.look + '.jpg' };
const send = (o) => {
  const wallet = /registration\/list|seat-inv|team/.test(o.url) && globalThis.WENT, wait = wallet ? C.slow || 60 : 60;
  setTimeout(() => {
    if ((wallet && C.fail) || C.off) { if (o.fail) o.fail({ errMsg: 'request:fail 样例' }, 0); if (o.complete) o.complete({}); return; }
    const data = /registration\/list/.test(o.url) ? (o.data.owner_type === 1 ? { rows: rows(), total: rows().length } : { rows: [], total: 0 }) : /registration\/info/.test(o.url) ? mine() : /seat-invitations\/mine/.test(o.url) ? (C.seat ? [seat] : []) : [];
    const r = { code: 200, data }; if (o.success) o.success(r); if (o.complete) o.complete(r);
  }, wait);
  return { abort() {} };
};
s.assets = { 'https://sample/': '/img/' };
s.app = { globalData: G, getUserID: () => '7', getImgUrl: (v) => v, getPageSize: () => 10, getTotalPage: () => 1, getRequestErrorMessage: (r, m) => m, networkStatus: { subscribe: () => () => {}, isOnline: () => true, connected: true }, _sessionManager: { isLoggingIn: () => false }, sendRequest: send };
// 换页：新的一页在底下起来（或者露出底下原来那页），旧的一页当场收到 onUnload，但还看得见 SLIDE 毫秒——真机上换页动画就是这么长，露馅都在这一段
// 票夹的分包：C.pack 毫秒以后才到，C.cut 开着就取不到。没到就换页，像微信那样盖一层灰罩（#mask），到了才换
let came = 0; const here = () => !C.pack && !C.cut || (came && vt().now() >= came && !C.cut);
globalThis.PACKAGE = (f) => { if (!/subpackageMember\//.test(String(f)) || here()) return Promise.resolve(); if (C.cut) return new Promise((_, no) => setTimeout(() => no(new Error('loadSubpackage:fail')), 200)); came = came || vt().now() + C.pack; return new Promise((ok) => setTimeout(ok, came - vt().now() + 1)); };
const mask = () => { const d = globalThis.document.createElement('div'); d.id = 'mask'; d.style.cssText = 'position:fixed;left:0;top:0;right:0;bottom:0;z-index:99999;background:rgba(0,0,0,.6)'; globalThis.document.body.appendChild(d); return d; };
let bad = C.first || 0;   // 头几次换页报错
let seq = 0;
// lateGl：画布晚这么久才备好（真机上就是票空着的那 0.7 秒）
const late = (p) => { let me; Object.defineProperty(p, 'self', { get: () => me, set(v) { me = v; if (C.lateGl && v._glassInit) { const go = v._glassInit.bind(v); v._glassInit = () => setTimeout(go, C.lateGl); } } }); return p; };
const parse = (url) => { const u = url.split('?'); return late({ route: u[0].replace(/^\//, ''), options: Object.fromEntries((u[1] || '').split('&').filter(Boolean).map((q) => q.split('='))), k: (seq += 1) }); };
const list = () => WX.PAGES.filter((p) => p.k).map((p) => ({ k: p.k, w: /signup/.test(p.route) }));
const leave = (old, o) => { globalThis.WENT = globalThis.WENT || vt().now(); old.self.onUnload(); setTimeout(() => o.success && o.success({}), 0); setTimeout(() => { WX.SITE.setData({ p: [], top: '' }); }, SLIDE); };
const fresh = (o) => { if (bad > 0) { bad -= 1; setTimeout(() => o.fail({ errMsg: 'fail' }), 30); return; } if (!here()) { const m = mask(); if (C.cut) { setTimeout(() => { m.remove(); o.fail({ errMsg: 'fail' }); }, 1000); return; } globalThis.PACKAGE('/subpackageMember/x').then(() => { m.remove(); fresh(o); }); return; } if (C.stuck) { setTimeout(() => o.fail({ errMsg: 'fail' }), 30); return; } const old = WX.PAGES.pop(); if (/reLaunch/.test(o.kind)) WX.PAGES.length = 0; WX.PAGES.push(parse(o.url)); WX.SITE.setData({ w: list() }); leave(old, o); };
const soon = (f) => (o) => { setTimeout(() => f(o), 100); };   // 叫了换页到真的开始换，隔一会儿
s.wx = {
  PAGES: [], app: s.app, redirectTo: soon(fresh), reLaunch: soon((o) => fresh({ ...o, kind: 'reLaunch' })),
  navigateBack: soon((o) => { if (C.stuck) { setTimeout(() => o.fail({ errMsg: 'fail' }), 30); return; } const old = WX.PAGES.pop(), up = WX.PAGES[WX.PAGES.length - 1]; up.self.onShow(); leave(old, o); }),
  onError() {}, offError() {}, onNetworkStatusChange() {}, offNetworkStatusChange() {}, loadFontFace: (o) => o.fail && o.fail({}), getFileSystemManager: () => ({ access: (o) => o.fail && o.fail({}), readFile: (o) => o.fail && o.fail({}), mkdir: (o) => o.fail && o.fail({}), unlink: (o) => o.fail && o.fail({}), readdir: (o) => o.fail && o.fail({}), copyFile: (o) => o.fail && o.fail({}) }),
  downloadFile: (o) => o.fail && o.fail({}), getAccountInfoSync: () => ({ miniProgram: { envVersion: 'release' } }), setNavigationBarColor() {},
};
/** 开场：票夹在不在下面 */
globalThis.OPEN = async () => {
  const wx = globalThis.WX; wx.PAGES.length = 0;
  if (C.under) { wx.PAGES.push(parse('/subpackageMember/signup/index')); wx.SITE.setData({ w: list() }); } else if (!C.share) wx.PAGES.push({ route: 'pages/index/index', options: {} });
};
globalThis.PLAY = () => { const wx = globalThis.WX, low = wx.PAGES[wx.PAGES.length - 1]; if (low && low.self) low.self.onHide(); wx.PAGES.push(parse('/pages/play/index')); wx.SITE.setData({ p: [{ k: seq }] }); };
s.wx.navUp = (url) => { WX.PAGES.push(parse(url)); WX.SITE.setData({ w: list() }); };
