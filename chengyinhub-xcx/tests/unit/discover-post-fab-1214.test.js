'use strict'
// 2026-12-14 业主(1.03 真机):发现页帖文流「发帖钮一直在、不带加号、略透明」。
// 走全站统一的全屏发帖弹窗 cy-post-compose(社区模式),不新增页面;出不出与「我的」帖文 tab 同一判定。
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const ROOT = path.resolve(__dirname, '../..')
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8')
const rule = (css, sel) => (new RegExp(sel.replace(/[.]/g, '\\.') + ' \\{([^}]*)\\}').exec(css) || [])[1] || ''
const decl = (body, prop) => (new RegExp('(?:^|[;\\s])' + prop + ':\\s*([^;]+);').exec(body) || [])[1]

test('发现页挂同一个 cy-post-compose(跨分包带占位),药丸只在玩家的帖文 tab 出', () => {
  const json = JSON.parse(read('pages/talent/list/index.json'))
  assert.equal(json.usingComponents['cy-post-compose'], '/pages/square/components/cy/post-compose/index')
  assert.equal(json.componentPlaceholder['cy-post-compose'], 'view', '主包页引用分包组件必须带占位')
  const wxml = read('pages/talent/list/index.wxml')
  assert.match(wxml, /<view class="post-fab" wx:if="\{\{activeTopTab === 'feed' && canCompose && !isMerchantViewer\}\}" bindtap="openComposer" aria-role="button" aria-label="发帖" hover-class="cy-pressed" hover-stay-time="80"><text class="post-fab__t">发帖<\/text><\/view>/)
  assert.doesNotMatch(wxml.slice(wxml.indexOf('class="post-fab"'), wxml.indexOf('<tabBar')), /cy-icon/, '不带加号')
  assert.match(wxml, /<cy-post-compose wx:if="\{\{!isMerchantViewer\}\}" show="\{\{composerOpen\}\}" bind:close="closeComposer" bind:published="onComposePublished" \/>/)
})

test('药丸与模板页「发布」钮同位置、同大小、同样略透明;不跟底栏一起沉', () => {
  const fab = rule(read('pages/talent/list/index.wxss'), '.post-fab')
  const pub = rule(read('components/tabBar/index.wxss'), '.tabbar__publish')
  for (const prop of ['position', 'right', 'bottom', 'z-index', 'height', 'padding', 'border-radius', 'color', 'background', 'backdrop-filter']) {
    assert.ok(decl(pub, prop), 'tabBar 发布钮缺 ' + prop)
    assert.equal(decl(fab, prop), decl(pub, prop), prop)
  }
  assert.match(decl(fab, 'background'), /rgba\(248, 248, 248, \.82\)/)
  assert.doesNotMatch(read('pages/talent/list/index.wxml'), /post-fab[^"]*\{\{[^}]*tabBarRaised/, '药丸不读 tabBarRaised')
})

test('出不出:游客出(点了先登录),已登录只认服务端 communityPostWrite;发布成功回读帖文流', () => {
  const js = read('pages/talent/list/index.js')
  assert.match(js, /const can = !app\.getUserID\(\) \|\| \(typeof app\.canUseCommunity === 'function' && app\.canUseCommunity\(true\)\);/)
  const open = js.slice(js.indexOf('  openComposer() {'), js.indexOf('  closeComposer() {'))
  assert.match(open, /if \(!app\.ensureLoginFor\('post', \(\) => this\.openComposer\(\), \{ owner: this, target: \(\) => \[this\.data\.activeTopTab\] \}\)\) return;/)
  assert.match(open, /if \(this\.data\.canCompose\) this\.setData\(\{ composerOpen: true \}\);\s*else toast\('当前身份不能发帖'\);/)
  assert.match(js, /onComposePublished\(\) \{\s*this\.setData\(\{ composerOpen: false \}\);\s*this\.loadFeed\(\);\s*\}/)
})
