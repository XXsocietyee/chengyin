// i18n runtime — SHIM written by lane mp-i18n-play against docs/cloud-1209/mp-i18n-contract.md.
// Lane mp-i18n-core owns the real implementation of this file; when both land, keep core's version.
// Only the contract API is relied on by play-side pages: lang / setLang / register / t / attach.

const STORAGE_KEY = 'cy.lang'
const EVENT = 'cy:lang'

const dictionaries = {}
const listeners = []
let cached = ''

function detect() {
  try {
    const chosen = wx.getStorageSync(STORAGE_KEY)
    if (chosen === 'zh' || chosen === 'en') return chosen
  } catch (e) { /* storage unavailable: fall through to system language */ }
  try {
    const info = (wx.getAppBaseInfo && wx.getAppBaseInfo()) || {}
    const language = String(info.language || 'zh')
    return language.toLowerCase().startsWith('zh') ? 'zh' : 'en'
  } catch (e) {
    return 'zh'
  }
}

function lang() {
  if (!cached) cached = detect()
  return cached
}

function emit(name, value) {
  listeners.slice().forEach((listener) => {
    if (listener.name === name) listener.fn(value)
  })
}

function on(name, fn) {
  const entry = { name, fn }
  listeners.push(entry)
  return () => {
    const index = listeners.indexOf(entry)
    if (index >= 0) listeners.splice(index, 1)
  }
}

function setLang(value) {
  const next = value === 'en' ? 'en' : 'zh'
  try { wx.setStorageSync(STORAGE_KEY, next) } catch (e) { /* keep in-memory choice */ }
  if (next === cached) return
  cached = next
  emit(EVENT, next)
}

// Registering an ns again (e.g. its English table arrived via require.async) re-applies L on attached pages.
function register(ns, dict) {
  const again = Object.prototype.hasOwnProperty.call(dictionaries, ns)
  dictionaries[ns] = { zh: (dict && dict.zh) || {}, en: (dict && dict.en) || {} }
  if (again) emit(EVENT + ':' + ns, ns)
  return dictionaries[ns]
}

// Flat dictionary for the current language; missing English keys fall back to Chinese.
function table(ns, language) {
  const dict = dictionaries[ns]
  if (!dict) return {}
  const current = language || lang()
  return current === 'en' ? Object.assign({}, dict.zh, dict.en) : Object.assign({}, dict.zh)
}

function interpolate(text, params) {
  if (!params) return text
  return String(text).replace(/\{(\w+)\}/g, (match, name) => (
    Object.prototype.hasOwnProperty.call(params, name) ? String(params[name]) : match
  ))
}

function t(ns, key, params) {
  const current = lang()
  const dict = table(ns, current)
  let text
  if (params && typeof params.count === 'number' && current === 'en') {
    text = dict[key + (params.count === 1 ? '.one' : '.other')]
  }
  if (text === undefined) text = dict[key]
  if (text === undefined) text = key
  return interpolate(text, params)
}

function attach(page, ns) {
  const apply = () => page.setData({ L: table(ns) })
  apply()
  const offLang = on(EVENT, apply)
  const offNs = on(EVENT + ':' + ns, apply)
  const off = () => { offLang(); offNs() }
  const unload = page.onUnload
  page.onUnload = function () {
    off()
    if (typeof unload === 'function') return unload.apply(this, arguments)
    return undefined
  }
  return off
}

function pad(n) { return n < 10 ? '0' + n : String(n) }

function fmtDate(ts) {
  const d = new Date(ts)
  if (Number.isNaN(d.getTime())) return ''
  if (lang() === 'en') {
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
    return months[d.getMonth()] + ' ' + d.getDate() + ', ' + d.getFullYear()
  }
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate())
}

function fmtDistance(m) {
  const meters = Number(m) || 0
  if (meters < 1000) return Math.round(meters) + ' m'
  return (meters / 1000).toFixed(1) + ' km'
}

function fmtCount(n, unitKey) {
  const count = Number(n) || 0
  return unitKey ? t('common', unitKey, { count }) : String(count)
}

function fmtMoney(cents) {
  return '¥' + ((Number(cents) || 0) / 100).toFixed(2)
}

module.exports = { lang, setLang, register, t, attach, on, EVENT, STORAGE_KEY, fmtDate, fmtDistance, fmtCount, fmtMoney }
