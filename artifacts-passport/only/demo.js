// 走一遍用的假资料：真的 run-stage 组件，从「结局讲完」的最后一屏开始。站名、坐标都是编的
const WHOLE = require('../../contract/dice-run/samples.json')['圆满'];
const wallet = require('../../chengyinhub-xcx/pages/playrun/story/wallet.js');
const NAMES = ['甲站桥头', '乙处', '丙处的灯', '丁处', '戊处', '己处长一点的', '辛处', '庚站渡口'], pic = (n) => `https://sample/photo/${n}.jpg`;
const nodes = (n, photos) => NAMES.slice(0, n).map((name, i) => ({ name: `${i + 1} · ${name}`, latitude: 10 + i / 500, longitude: 20 + (i % 3) / 700, done: true, doneAt: 1000 * (i + 1), picUrl: photos && i === 2 ? pic('waitan-river') : '', imgUrl: photos && i === 4 ? pic('waitan-peace') : '' }));
const row = { ownerType: 1, id: 1, registrationStatus: 2, paymentStatus: 2, clearState: 'CLEARED', topicCompleted: true, usableState: 'USABLE', usableUntil: null, cmsTopic: { id: 4, name: '最后一件失物', imgUrl: pic('waitan-peace'), productType: 1 } };
const { image, ...text } = wallet.words(row, 0);
function scene({ stops = 8, photos = true, go = true, cover = true, seen = false, card = true } = {}) {
  const page = { ending: { name: '最后一件失物' }, passport: { play: { topicName: '最后一件失物', nodes: nodes(stops, photos) }, ticket: { ...text, image: cover ? image : '' } } };
  const send = (url) => (go ? Promise.resolve({ code: 200, data: card ? WHOLE : { ...WHOLE, card: null } }) : Promise.reject(new Error(url)));
  return { component: true, props: { page }, assets: { 'https://sample/': '/@sample/' }, app: { globalData: { statusBarHeight: 47, navBarHeight: 44 }, networkStatus: { subscribe: () => () => {}, isOnline: () => true, connected: true } }, wx: { onError() {}, offError() {}, onNetworkStatusChange() {}, offNetworkStatusChange() {}, getStorageSync: () => '', loadFontFace: (o) => o.fail && o.fail({}), getFileSystemManager: () => ({ access: (o) => o.fail && o.fail({}), readFile: (o) => o.fail && o.fail({}), mkdir: (o) => o.fail && o.fail({}), unlink: (o) => o.fail && o.fail({}), readdir: (o) => o.fail && o.fail({}), copyFile: (o) => o.fail && o.fail({}) }), downloadFile: (o) => o.fail && o.fail({}) }, steps: [{ call: ['start', { send, topicId: 4, passport: !seen }] }] };
}
// 票夹页：一张票，接口按真的样子回
const ask = (o) => { const r = { code: 200, data: o.url.endsWith('/registration/list') ? { rows: o.data.owner_type === 1 ? [row] : [], total: o.data.owner_type === 1 ? 1 : 0 } : [] }; setTimeout(() => o.success && o.success(r), 60); };
const none = () => {}, home = { component: true, props: {}, assets: { 'https://sample/': '/@sample/' }, wx: { ...scene().wx, vibrateShort: none, setStorageSync: none, setNavigationBarColor: none, getSystemInfoSync: undefined, onThemeChange: none, offThemeChange: none },
  app: { globalData: { statusBarHeight: 47, navBarHeight: 44 }, networkStatus: { subscribe: () => none }, getUserID: () => '7', getImgUrl: (v) => v, getPageSize: () => 10, getTotalPage: () => 1, sendRequest: ask, getRequestErrorMessage: () => '', _sessionManager: { isLoggingIn: () => false } }, steps: [] };
delete home.wx.getSystemInfoSync;
module.exports = { row, scenes: { 全: scene(), 没照片: scene({ photos: false, cover: false }), 三站: scene({ stops: 3 }), 再进: scene({ seen: true }), 没到: scene({ seen: true, card: false }), 票夹: home } };
