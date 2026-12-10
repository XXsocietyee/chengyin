'use strict'
// 2026-12-09 中英双语运行时(docs/cloud-1209/mp-i18n-contract.md):语言来源、取词、页面挂载、格式化、请求标语言。
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { createRequestClient } = require('../../utils/transport/request-client.js')

const ROOT = path.resolve(__dirname, '../..')

function fakeWx(opts) {
  const store = Object.assign({}, opts.store)
  const tabs = []
  return {
    store, tabs,
    getStorageSync: (k) => (k in store ? store[k] : ''),
    setStorageSync: (k, v) => { store[k] = v },
    removeStorageSync: (k) => { delete store[k] },
    getAppBaseInfo: () => ({ language: opts.language }),
    setTabBarItem: (o) => { tabs.push(o) }
  }
}

function load(opts) {
  global.wx = fakeWx(opts || {})
  global.Behavior = (def) => def
  delete require.cache[require.resolve('../../utils/i18n.js')]
  const i18n = require('../../utils/i18n.js')
  i18n._reset()
  // 生产里英文主包词典由 require.async 拉;单测直接登记
  i18n.register('common', { en: require('../../pages/shezhi/i18n/main-en.js').common })
  return i18n
}

function fakePage() {
  return { data: {}, setData(patch) { Object.assign(this.data, patch) } }
}

test('语言来源:用户选择优先,否则微信语言 zh* → zh、其余 → en、读不出 → zh', () => {
  assert.equal(load({ language: 'zh_CN' }).lang(), 'zh')
  assert.equal(load({ language: 'zh_HK' }).lang(), 'zh')
  assert.equal(load({ language: 'en' }).lang(), 'en')
  assert.equal(load({ language: 'fr' }).lang(), 'en')
  assert.equal(load({ language: '' }).lang(), 'zh')
  assert.equal(load({ language: 'zh_CN', store: { 'cy.lang': 'en' } }).lang(), 'en')
  assert.equal(load({ language: 'en', store: { 'cy.lang': 'zh' } }).lang(), 'zh')
  assert.equal(load({ language: 'en', store: { 'cy.lang': 'xx' } }).lang(), 'en', '存了坏值按未选择')
})

test('setLang 存 cy.lang;传空 = 跟随微信并清掉存储;切换后同步底栏文案', () => {
  const i18n = load({ language: 'zh_CN' })
  assert.equal(i18n.choice(), '')
  assert.equal(i18n.setLang('en'), 'en')
  assert.equal(wx.store['cy.lang'], 'en')
  assert.deepEqual(wx.tabs.map((x) => x.text), ['Home', 'Roam', 'Create', 'Clubs', 'Me'])
  assert.equal(i18n.setLang(''), 'zh')
  assert.equal('cy.lang' in wx.store, false)
  assert.equal(wx.tabs.slice(5).map((x) => x.text).join(), '首页,漫游,发布,俱乐部,我的')
})

test('t:占位符、英文复数、英文缺键回落中文、缺词回键名', () => {
  const i18n = load({ language: 'en' })
  i18n.register('x', {
    zh: { hi: '你好 {name}', stops: '{count} 站', onlyZh: '仅中文' },
    en: { hi: 'Hi {name}', 'stops.one': '{count} stop', 'stops.other': '{count} stops' }
  })
  assert.equal(i18n.t('x', 'hi', { name: 'Ann' }), 'Hi Ann')
  assert.equal(i18n.t('x', 'stops', { count: 1 }), '1 stop')
  assert.equal(i18n.t('x', 'stops', { count: 3 }), '3 stops')
  assert.equal(i18n.t('x', 'onlyZh'), '仅中文')
  assert.equal(i18n.t('x', 'missing'), 'missing')
  i18n.setLang('zh')
  assert.equal(i18n.t('x', 'stops', { count: 3 }), '3 站')
  assert.equal(i18n.t('x', 'hi', {}), '你好 {name}', '没给的参数保留占位符')
})

test('attach:L 为当前语言平铺词典,切语言 / 补登英文时重设,卸载后不再更新', () => {
  const i18n = load({ language: 'zh_CN' })
  i18n.register('p', { zh: { title: '设置', save: '保存' } })
  const page = fakePage()
  const seen = []
  page.onUnload = () => seen.push('own')
  i18n.attach(page, 'p', { onLang: (l) => seen.push(l) })
  assert.deepEqual(page.data.L, { title: '设置', save: '保存' })
  assert.equal(page.data.lang, 'zh')
  i18n.setLang('en')
  assert.equal(page.data.lang, 'en')
  assert.equal(page.data.L.title, '设置', '英文词典还没到 → 先回落中文')
  i18n.register('p', { en: { title: 'Settings' } })
  assert.deepEqual(page.data.L, { title: 'Settings', save: '保存' })
  assert.deepEqual(seen, ['en'])
  page.onUnload()
  assert.deepEqual(seen, ['en', 'own'], '原 onUnload 照常执行')
  i18n.setLang('zh')
  assert.equal(page.data.L.title, 'Settings', '卸载后不再 setData')
})

test('attach 无关命名空间补登不触发 setData', () => {
  const i18n = load({ language: 'en' })
  i18n.register('a', { zh: { k: '甲' }, en: { k: 'A' } })
  const page = fakePage()
  let n = 0
  const set = page.setData
  page.setData = function (p) { n += 1; set.call(this, p) }
  i18n.attach(page, 'a')
  i18n.register('b', { en: { k: 'B' } })
  assert.equal(n, 1)
})

test('loadEn:只在英文下拉,拉到后补登并刷新;中文不拉', async () => {
  let calls = 0
  const loader = () => { calls += 1; return Promise.resolve({ en: { t: 'Title' } }) }
  const zh = load({ language: 'zh_CN' })
  zh.register('m', { zh: { t: '标题' } })
  await zh.loadEn('m', loader)
  assert.equal(calls, 0)
  const en = load({ language: 'en' })
  en.register('m', { zh: { t: '标题' } })
  const page = fakePage()
  en.attach(page, 'm')
  assert.equal(page.data.L.t, '标题')
  await en.loadEn('m', loader)
  assert.equal(page.data.L.t, 'Title')
  await en.loadEn('m', loader)
  assert.equal(calls, 1, '拉过不再拉')
  await en.loadEn('bad', () => Promise.reject(new Error('net')))
})

test('格式化:日期、距离、计数、金额(¥ 两种语言都用)', () => {
  const now = new Date(2026, 11, 10).getTime()
  let i18n = load({ language: 'zh_CN' })
  assert.equal(i18n.fmtDate(new Date(2026, 0, 5).getTime(), now), '1月5日')
  assert.equal(i18n.fmtDate('2025-12-31 23:00:00', now), '2025年12月31日')
  assert.equal(i18n.fmtDate('bad', now), '')
  assert.equal(i18n.fmtDistance(850.4), '850米')
  assert.equal(i18n.fmtDistance(1250), '1.3公里')
  assert.equal(i18n.fmtDistance(2000), '2公里')
  assert.equal(i18n.fmtCount(3, 'people'), '3人')
  assert.equal(i18n.fmtMoney(2990), '¥29.9')
  i18n = load({ language: 'en' })
  assert.equal(i18n.fmtDate(new Date(2026, 0, 5).getTime(), now), 'Jan 5')
  assert.equal(i18n.fmtDate('2025-12-31 23:00:00', now), 'Dec 31, 2025')
  assert.equal(i18n.fmtDistance(850.4), '850 m')
  assert.equal(i18n.fmtDistance(1250), '1.3 km')
  assert.equal(i18n.fmtCount(1, 'people'), '1 person')
  assert.equal(i18n.fmtCount(4, 'stop'), '4 stops')
  assert.equal(i18n.fmtMoney(1200), '¥12')
  assert.equal(i18n.fmtMoney(''), '')
})

test('i18n.wxs:单 / 双占位符与英文复数', () => {
  const src = fs.readFileSync(path.join(ROOT, 'utils/i18n.wxs'), 'utf8')
  const mod = { exports: {} }
  new Function('module', src)(mod)
  const w = mod.exports
  assert.equal(w.f('Hi {name}', 'name', 'Ann'), 'Hi Ann')
  assert.equal(w.f2('{a}–{b}', 'a', 1, 'b', 2), '1–2')
  assert.equal(w.f(undefined, 'a', 1), '')
  const L = { 'n.one': '{count} stop', 'n.other': '{count} stops', z: '{count}站' }
  assert.equal(w.p(L, 'n', 1, 'en'), '1 stop')
  assert.equal(w.p(L, 'n', 2, 'en'), '2 stops')
  assert.equal(w.p(L, 'z', 2, 'zh'), '2站')
})

function client(lang) {
  const calls = []
  const c = createRequestClient({
    wxRequest: (o) => calls.push(o),
    getBaseUrl: () => 'https://base',
    getLang: () => lang
  })
  return { c, calls }
}

test('请求:英文带 Accept-Language: en 与 lang=en;中文 / 未接线时请求逐字不变', () => {
  let r = client('en')
  r.c.send({ url: '/api/topic/list', method: 'GET' })
  r.c.send({ url: '/api/topic/detail?id=3', method: 'POST' })
  r.c.send({ url: '/api/x?lang=zh', method: 'GET' })
  assert.equal(r.calls[0].url, 'https://base/api/topic/list?lang=en')
  assert.equal(r.calls[0].header['Accept-Language'], 'en')
  assert.equal(r.calls[1].url, 'https://base/api/topic/detail?id=3&lang=en')
  assert.equal(r.calls[1].header['content-type'], 'application/x-www-form-urlencoded;')
  assert.equal(r.calls[2].url, 'https://base/api/x?lang=zh', '调用方显式带 lang 不覆盖')
  r = client('zh')
  r.c.send({ url: '/api/topic/list', method: 'GET' })
  assert.equal(r.calls[0].url, 'https://base/api/topic/list')
  assert.equal('Accept-Language' in r.calls[0].header, false)
  const bare = []
  createRequestClient({ wxRequest: (o) => bare.push(o), getBaseUrl: () => 'https://base' }).send({ url: '/api/a' })
  assert.equal(bare[0].url, 'https://base/api/a')
})

test('app.js 把 i18n.lang 接进请求通道;主包只放中文词典,英文在设置分包按需拉', () => {
  const app = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8')
  assert.match(app, /getLang: function \(\) \{ return i18n\.lang\(\); \}/)
  const src = fs.readFileSync(path.join(ROOT, 'utils/i18n.js'), 'utf8')
  assert.match(src, /require\.async\('\.\.\/pages\/shezhi\/i18n\/main-en\.js'\)/)
  for (const f of fs.readdirSync(path.join(ROOT, 'i18n'))) {
    assert.deepEqual(Object.keys(require(path.join(ROOT, 'i18n', f))), ['zh'], 'i18n/' + f + ' 只放中文')
  }
})

test('loadMainEn:英文下拉一次设置分包词典并登记;中文不拉', async () => {
  const i18n = load({ language: 'en' })
  let n = 0
  const loader = () => { n += 1; return Promise.resolve({ home: { hi: 'Hi' } }) }
  await i18n.loadMainEn(loader)
  await i18n.loadMainEn(loader)
  assert.equal(n, 1)
  assert.equal(i18n.t('home', 'hi'), 'Hi')
  const zh = load({ language: 'zh_CN' })
  await zh.loadMainEn(loader)
  assert.equal(n, 1)
})
