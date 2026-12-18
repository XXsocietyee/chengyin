'use strict'
// PR #69 V3 · CL-24(F-L5C-11/SC-PRIV-04, #69 64956c5f/115162d7):首页隐私弹窗只显示一句用途说明。
// 走真实宿主链:app.js onNeedPrivacyAuthorization → 当前页 pages/index.showPrivacyGate → cy-privacy-gate。
// 弹窗在真机上的样式/微信原生授权仍需真机确认(NEEDS_RUNTIME),这里只做可静态判定的部分。
// 移植到 master(lane H3):#293(d787467d/e724c869)把首屏用途说明再压成一句 pg__lead,
// 隐私页设置态改为分组列表、只有待决策态保留同一句 privacy-lead;断言按 master 现文案对齐,意图不变。
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')

const ROOT = path.resolve(__dirname, '../..')
const read = rel => fs.readFileSync(path.join(ROOT, rel), 'utf8')
const SENTENCE = '我们只在你使用相关功能时处理必要信息。'

function loadIndexPage() {
  let config
  global.getApp = () => ({ globalData: {}, getUserID: () => '', getUserType: () => 0, getImgUrl: v => v, sendRequest() {} })
  global.Page = value => { config = value }
  global.wx = { getStorageSync: () => '', hideTabBar() {}, showToast() {}, showLoading() {}, hideLoading() {}, setNavigationBarColor() {} }
  const file = path.join(ROOT, 'pages/index/index.js')
  delete require.cache[file]
  require(file)
  const page = Object.assign({}, config, { data: JSON.parse(JSON.stringify(config.data)), route: 'pages/index/index' })
  page.setData = function (patch, done) { Object.assign(this.data, patch); if (done) done() }
  return page
}

function mountApp(currentPage) {
  let app, needPrivacy
  const navigations = []
  const wx = { getStorageSync: () => '', setStorageSync() {}, removeStorageSync() {},
    onNeedPrivacyAuthorization: handler => { needPrivacy = handler }, navigateTo: o => navigations.push(o) }
  vm.runInNewContext(read('app.js'), { App: a => { app = a }, wx, console, setTimeout, clearTimeout,
    getCurrentPages: () => [currentPage],
    require: f => f === './utils/toast.js' ? Object.assign(() => {}, { hide() {} }) : require(path.join(ROOT, f)) })
  app.initPrivacyAuthorization()
  return { app, needPrivacy: () => needPrivacy, navigations }
}

// P-38(2026-11-02 业主):首页这一个弹窗同时征得首页城市定位同意 —— 只在宿主声明 location 时多出一条定位用途,
// 其余页面没有这一条。
// 2026-12-04 CI 修复:PR #38(459bad0e)「紧凑隐私弹窗」把单段 pg__lead 改成要点卡 pg__item(每条一行短句),
// 断言改读 pg__item;「短告知、长篇留在指引里、定位用途只给 location 宿主」的意图不变。
function gateItems() {
  // 1.06 业主:回到底部半屏、Revolut 底卡式居中短句 —— 要点改成 pg__line 一行字,意图不变
  return Array.from(read('components/cy/privacy-gate/index.wxml').matchAll(/<text class="pg__line"([^>]*)>([^<]*)<\/text>/g))
    .map(m => ({ location: /wx:if="\{\{location\}\}"/.test(m[1]), text: m[2] }))
}

test('首页需要隐私授权时由页内 cy-privacy-gate 弹出，不跳路由页', () => {
  const page = loadIndexPage()
  const host = mountApp(page)
  assert.equal(typeof host.needPrivacy(), 'function', 'app 必须注册 onNeedPrivacyAuthorization')
  assert.notEqual(page.data.privacyGateShow, true)
  host.needPrivacy()(() => {})
  assert.equal(page.data.privacyGateShow, true)
  assert.equal(host.navigations.length, 0)
  const binding = read('pages/index/index.wxml').match(/<cy-privacy-gate show="\{\{(\w+)\}\}"/)
  assert.ok(binding)
  assert.equal(binding[1], 'privacyGateShow', '首页挂载的闸必须绑定 showPrivacyGate 写入的字段')
  assert.equal(JSON.parse(read('pages/index/index.json')).usingComponents['cy-privacy-gate'], '/components/cy/privacy-gate/index')
  assert.match(read('components/cy/privacy-gate/index.wxml'), /<cy-scene-sheet\s+wx:if="\{\{show\}\}"/)
})

test('首页隐私弹窗正文是紧凑要点，用途说明与隐私页待决策态同义', () => {
  const wxml = read('components/cy/privacy-gate/index.wxml')
  assert.doesNotMatch(wxml, /class="pg__(?:lead|body)"/, '旧的长段正文不得与要点卡并存')
  const items = gateItems()
  const common = items.filter(i => !i.location)
  const located = items.filter(i => i.location)
  assert.ok(common.length >= 1 && common.length <= 3, '要点保持紧凑(1~3 条)')
  assert.equal(located.length, 1, '定位用途只作为 location 宿主的附加一条')
  for (const { text } of items) {
    assert.ok(text.length <= 24, '每条要点一行短句：' + text)
    assert.equal((text.match(/[。！？]/g) || []).length, 0, '要点是短句，不是多句段落：' + text)
    assert.doesNotMatch(text, /DeepSeek|CosyVoice|锁屏|附近用户/, '长篇告知留在隐私指引里，不回到首屏弹窗')
  }
  // 第一条是用途总述，与隐私页待决策态那一句同义(只在使用对应功能时、必要信息)
  assert.match(common[0].text, /使用(?:对应|相关)功能时[\s\S]*必要信息/)
  const privacy = Array.from(read('pages/privacy/index.wxml').matchAll(/<text class="privacy-(?:lead|body)"[^>]*>([^<]*)<\/text>/g)).map(m => m[1])
  assert.deepEqual(privacy, [SENTENCE])
  assert.match(wxml, /catchtap="openPrivacyContract"[^>]*aria-label="查看用户隐私保护指引"[^>]*>《隐私保护指引》/)
})
