/* i18n.js — 小程序中英双语运行时(契约:docs/cloud-1209/mp-i18n-contract.md)
 *
 * ⚠️ 这是 mp-i18n-roam 分支里的最小垫片(shim):正式实现由 mp-i18n-core 车道提供,
 * 合并时以 core 的版本为准。这里只实现契约里的 API,保证 roam 车道的字典与接线可以先跑起来。
 *
 *   lang()                         → 'zh' | 'en'
 *   setLang(v)                     → v: 'zh' | 'en' | '' (''=跟随微信)
 *   register(ns, { zh, en })       → 注册命名空间字典(字典文件放在各自分包的 i18n/<ns>.js)
 *   t(ns, key, params?)            → 字符串;{name} 占位;en 下 {count} 选 key.one / key.other
 *   attach(page, ns)               → page.data.L = 当前语言的扁平字典,语言切换(事件 cy:lang)时重设
 *   fmtDate / fmtDistance / fmtCount / fmtMoney
 */
'use strict';

const STORAGE_KEY = 'cy.lang';
const EVENT = 'cy:lang';
const dicts = Object.create(null);
const listeners = [];

function safeWx() { return typeof wx === 'undefined' ? null : wx; }

function lang() {
  const w = safeWx();
  if (!w) return 'zh';
  try {
    const chosen = w.getStorageSync && w.getStorageSync(STORAGE_KEY);
    if (chosen === 'zh' || chosen === 'en') return chosen;
  } catch (e) { /* 读不到偏好就按系统语言 */ }
  try {
    const info = w.getAppBaseInfo ? w.getAppBaseInfo() : null;
    const sys = info && info.language;
    if (typeof sys === 'string' && sys) return /^zh/i.test(sys) ? 'zh' : 'en';
  } catch (e) { /* 拿不到系统语言 → 中文 */ }
  return 'zh';
}

function on(fn) { listeners.push(fn); return () => off(fn); }
function off(fn) { const i = listeners.indexOf(fn); if (i >= 0) listeners.splice(i, 1); }
function emit() {
  const cur = lang();
  listeners.slice().forEach((fn) => { try { fn(cur); } catch (e) { /* 单个监听失败不影响其它页面 */ } });
}

function setLang(v) {
  const w = safeWx();
  try {
    if (v === 'zh' || v === 'en') w && w.setStorageSync(STORAGE_KEY, v);
    else w && w.removeStorageSync(STORAGE_KEY);
  } catch (e) { /* 存储失败时本次仍然广播 */ }
  emit();
}

function register(ns, table) {
  const cur = dicts[ns] || (dicts[ns] = { zh: {}, en: {} });
  Object.assign(cur.zh, (table && table.zh) || {});
  Object.assign(cur.en, (table && table.en) || {});
  return cur;
}

function dict(ns, l) {
  const d = dicts[ns];
  return (d && d[l || lang()]) || {};
}

function fill(s, params) {
  if (!params) return s;
  return String(s).replace(/\{(\w+)\}/g, (m, k) => (params[k] == null ? m : String(params[k])));
}

function t(ns, key, params) {
  const l = lang();
  const d = dict(ns, l);
  let s;
  if (params && typeof params.count === 'number' && l === 'en') {
    s = d[key + (params.count === 1 ? '.one' : '.other')];
  }
  if (s == null) s = d[key];
  if (s == null) s = dict(ns, 'zh')[key];
  if (s == null) s = key;
  return fill(s, params);
}

function attach(page, ns) {
  if (!page || typeof page.setData !== 'function') return;
  const apply = () => { try { page.setData({ L: dict(ns) }); } catch (e) { /* 页面已卸载 */ } };
  apply();
  const fn = () => apply();
  on(fn);
  const wrap = (name) => {
    const orig = page[name];
    page[name] = function () { off(fn); return typeof orig === 'function' ? orig.apply(this, arguments) : undefined; };
  };
  wrap('onUnload');
  wrap('detached');
}

const pad = (n) => (n < 10 ? '0' : '') + n;
function fmtDate(ts) {
  const d = new Date(typeof ts === 'string' && /^\d+$/.test(ts) ? Number(ts) : ts);
  if (isNaN(d.getTime())) return '';
  if (lang() === 'en') {
    const M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return M[d.getMonth()] + ' ' + d.getDate() + ', ' + d.getFullYear();
  }
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
}
function fmtDistance(m) {
  const n = Number(m);
  if (!isFinite(n) || n < 0) return '';
  if (n < 1000) return Math.round(n) + (lang() === 'en' ? ' m' : '米');
  const km = (n / 1000).toFixed(n < 10000 ? 1 : 0);
  return km + (lang() === 'en' ? ' km' : '公里');
}
function fmtCount(n, unitKey) {
  const c = Number(n) || 0;
  const zhUnit = { place: '个地点', route: '条路线', stamp: '枚', badge: '枚', time: '次', person: '人', day: '天' }[unitKey] || '';
  if (lang() === 'en') return c + ' ' + (unitKey || '') + (c === 1 || !unitKey ? '' : 's');
  return c + zhUnit;
}
function fmtMoney(cents) {
  const n = Number(cents) || 0;
  return '¥' + (n / 100).toFixed(2);
}

module.exports = { STORAGE_KEY, EVENT, lang, setLang, register, t, attach, on, off, fmtDate, fmtDistance, fmtCount, fmtMoney };
