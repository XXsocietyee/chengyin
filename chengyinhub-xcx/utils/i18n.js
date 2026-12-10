'use strict'
// 小程序界面语言(2026-12-09 中英双语,合同见 docs/TRANSLATION.md)。
// lang():用户在 设置 → 语言 选过就用它(storage cy.lang),否则看微信语言,zh* → zh,其余 → en。
// register(ns, { zh, en }):各包把自己的词典登记进来(可多次登记,同语言按键合并)。
// t(ns, key, params):取词并填 {name};params.count 在英文下取 key.one / key.other。
// attach(page, ns):page.data.L = 当前语言的 ns 词典,语言切换或词典补登时重设。
// 主包页面的英文词典放在分包里、按需 require.async 进来:中文用户不为英文付包体积。
const { yuan } = require('./money-format.js')

const STORAGE_KEY = 'cy.lang'
const EVENT = 'cy:lang'
const LANGS = ['zh', 'en']
const dicts = {}
const listeners = []
let current = null
let mainEnState = null

function storedChoice() {
  try {
    const v = wx.getStorageSync(STORAGE_KEY)
    return LANGS.indexOf(v) >= 0 ? v : ''
  } catch (e) {
    return ''
  }
}

function systemLang() {
  let language = ''
  try {
    const info = typeof wx.getAppBaseInfo === 'function' ? wx.getAppBaseInfo() : wx.getSystemInfoSync()
    language = String((info && info.language) || '')
  } catch (e) {
    language = ''
  }
  // 读不出来按中文:微信用户默认中文
  return !language || language.toLowerCase().indexOf('zh') === 0 ? 'zh' : 'en'
}

function lang() {
  if (!current) current = storedChoice() || systemLang()
  return current
}

// 设置页的三态:'' = 跟随微信,'zh','en'
function choice() {
  return storedChoice()
}

function emit(detail) {
  listeners.slice().forEach((fn) => {
    try { fn(detail) } catch (e) { console.error('[i18n] listener failed') }
  })
}

function on(fn) {
  listeners.push(fn)
  return () => off(fn)
}

function off(fn) {
  const i = listeners.indexOf(fn)
  if (i >= 0) listeners.splice(i, 1)
}

function setLang(value) {
  const next = LANGS.indexOf(value) >= 0 ? value : ''
  const prev = lang()
  try {
    if (next) wx.setStorageSync(STORAGE_KEY, next)
    else wx.removeStorageSync(STORAGE_KEY)
  } catch (e) { /* 存不进去也照样切本次会话 */ }
  current = next || systemLang()
  if (current !== prev) {
    syncTabBar()
    loadMainEn()
    emit({ type: EVENT, lang: current })
  }
  return current
}

function register(ns, table) {
  if (!ns || !table) return
  const slot = dicts[ns] || (dicts[ns] = {})
  let touched = false
  LANGS.forEach((l) => {
    if (!table[l]) return
    slot[l] = Object.assign(slot[l] || {}, table[l])
    if (l === lang()) touched = true
  })
  if (touched) emit({ type: 'register', ns, lang: lang() })
}

// 英文词典按需拉:loader 返回 Promise(require.async)或词典对象;只在英文下调用
function loadEn(ns, loader) {
  if (lang() !== 'en' || (dicts[ns] && dicts[ns].en) || typeof loader !== 'function') return Promise.resolve()
  return Promise.resolve()
    .then(loader)
    .then((mod) => { if (mod) register(ns, { en: mod.en || mod }) })
    .catch((e) => { console.error('[i18n] dictionary load failed') })
}

// 主包页面与主包组件的英文词典全在设置分包的一份文件里({ ns: {...} }),英文用户首次进来拉一次
function loadMainEn(loader) {
  if (lang() !== 'en' || mainEnState) return mainEnState || Promise.resolve()
  const pull = loader || (typeof require.async === 'function' ? () => require.async('../pages/shezhi/i18n/main-en.js') : null)
  if (!pull) return Promise.resolve()
  mainEnState = Promise.resolve().then(pull)
    .then((mod) => { Object.keys(mod || {}).forEach((ns) => register(ns, { en: mod[ns] })) })
    .catch((e) => { mainEnState = null; console.error('[i18n] main-en load failed') })
  return mainEnState
}

// 当前语言的平铺词典;英文缺的键回落中文,不会出现空白
function table(ns, l) {
  const slot = dicts[ns] || {}
  const which = l || lang()
  if (which === 'zh') return slot.zh || {}
  return Object.assign({}, slot.zh || {}, slot.en || {})
}

function fill(text, params) {
  if (!params) return text
  return String(text).replace(/\{(\w+)\}/g, (m, k) => (params[k] === undefined || params[k] === null ? m : String(params[k])))
}

function t(ns, key, params) {
  const dict = table(ns)
  let text
  if (params && typeof params.count === 'number' && lang() === 'en') {
    text = dict[key + (params.count === 1 ? '.one' : '.other')]
  }
  if (text === undefined) text = dict[key]
  if (text === undefined) text = dict[key + '.other']
  if (text === undefined) return key
  return fill(text, params)
}

// 页面 / 组件:this.data.L 跟随语言;卸载时自动退订
function attach(host, ns, opts) {
  if (!host || typeof host.setData !== 'function') return () => {}
  const names = Array.isArray(ns) ? ns : [ns]
  const apply = () => {
    const L = {}
    names.forEach((n) => Object.assign(L, table(n)))
    host.setData({ L, lang: lang() })
  }
  const listener = (detail) => {
    if (detail.type === 'register' && names.indexOf(detail.ns) < 0) return
    apply()
    if (detail.type === EVENT && opts && typeof opts.onLang === 'function') opts.onLang.call(host, detail.lang)
  }
  apply()
  on(listener)
  const detach = () => off(listener)
  ;['onUnload', 'detached'].forEach((hook) => {
    const prev = host[hook]
    if (typeof prev === 'function' || hook === 'onUnload') {
      host[hook] = function () {
        detach()
        return typeof prev === 'function' ? prev.apply(this, arguments) : undefined
      }
    }
  })
  return detach
}

// 组件用:behaviors: [i18n.behavior('common')]
function behavior(ns) {
  const def = {
    data: { L: table(ns), lang: lang() },
    lifetimes: {
      attached() { this.__i18nOff = attach(this, ns) },
      detached() { if (this.__i18nOff) this.__i18nOff() }
    }
  }
  return typeof Behavior === 'function' ? Behavior(def) : def
}

// 原生 tabBar 文案(app.json 为 custom,真实底栏是页内组件;这里保持系统层文案与语言一致)
const TAB_TEXT = {
  zh: ['首页', '漫游', '发布', '俱乐部', '我的'],
  en: ['Home', 'Roam', 'Create', 'Clubs', 'Me']
}
let tabBarLang = ''
function syncTabBar() {
  const l = lang()
  if (tabBarLang === l || typeof wx.setTabBarItem !== 'function') return
  tabBarLang = l
  TAB_TEXT[l].forEach((text, index) => {
    try { wx.setTabBarItem({ index, text, fail() { tabBarLang = '' } }) } catch (e) { tabBarLang = '' }
  })
}

// —— 格式化(规则同 docs/TRANSLATION.md)——
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

function toDate(ts) {
  if (ts instanceof Date) return ts
  // iOS 不认 2026-12-10 10:00:00,换成 2026/12/10 10:00:00
  if (typeof ts === 'string' && /^\d{4}-\d{1,2}-\d{1,2}/.test(ts)) return new Date(ts.replace(/-/g, '/').replace('T', ' ').replace(/\.\d+/, ''))
  return new Date(Number(ts))
}

// 同年省年份:zh 12月10日 / en Dec 10;跨年:2025年12月10日 / Dec 10, 2025
function fmtDate(ts, now) {
  const d = toDate(ts)
  if (isNaN(d.getTime())) return ''
  const y = d.getFullYear()
  const m = d.getMonth()
  const day = d.getDate()
  const sameYear = y === (now ? toDate(now) : new Date()).getFullYear()
  if (lang() === 'en') return MONTHS[m] + ' ' + day + (sameYear ? '' : ', ' + y)
  return (sameYear ? '' : y + '年') + (m + 1) + '月' + day + '日'
}

// 米:< 1000 取整米,否则一位小数公里(整数不带 .0)
function fmtDistance(m) {
  const n = Number(m)
  if (!isFinite(n) || n < 0) return ''
  const en = lang() === 'en'
  if (n < 1000) return Math.round(n) + (en ? ' m' : '米')
  const km = Math.round(n / 100) / 10
  return (km % 1 === 0 ? String(km) : km.toFixed(1)) + (en ? ' km' : '公里')
}

// 计数 + 单位,单位词在 common 词典里:unit.<key>(中文)/ unit.<key>.one|other(英文)
function fmtCount(n, unitKey) {
  const count = Number(n) || 0
  const key = 'unit.' + unitKey
  const text = t('common', key, { count })
  // 英文单位自带 {count}(已填好);中文只是量词,拼在数字后
  return lang() === 'en' && text !== key ? text : count + t('common', key)
}

// 分 → ¥,两种语言都用 ¥,规则同 utils/money-format.js
function fmtMoney(cents) {
  if (cents === null || cents === undefined || cents === '') return ''
  const n = Number(cents)
  return isFinite(n) ? yuan(n / 100) : ''
}

// 通用词(组件、单位、底栏)。主包只放这一份小词典。
register('common', require('../i18n/common.js'))
loadMainEn()

module.exports = {
  STORAGE_KEY, EVENT, lang, choice, setLang, register, loadEn, loadMainEn, table, t, fill, attach, behavior, on, off,
  syncTabBar, fmtDate, fmtDistance, fmtCount, fmtMoney,
  _reset() { current = null; tabBarLang = ''; mainEnState = null; listeners.length = 0 }
}
