const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const js = fs.readFileSync(path.join(__dirname, '../../pages/index/index.js'), 'utf8')
const wxml = require('../helpers/i18n-zh-wxml.js').read(path.join(__dirname, '../../pages/index/index.wxml'))

test('首页每一块整整一屏，推荐主题紧跟首屏且附近活动保持后继可达', () => {
  // 2026-12-08 业主首页改版(参考 Fotografiska):每一块 .hx-page 高 = 屏幕高,滑动停下约 1.5 秒贴到最近一块。
  assert.match(js, /scrollH: Math\.round\(winH\)/)
  assert.equal((wxml.match(/class="hx-page[^"]*"[^>]*style="height:\{\{scrollH\}\}px;"/g) || []).length, 7) // 首屏 + 推荐主题 + 附近活动 + 俱乐部 + 商家 + 发布 + 圣诞颂歌
  assert.match(js, /HOME_SNAP_DELAY_MS = 1500/)
  assert.ok(wxml.indexOf('id="sec-reco"') > wxml.indexOf('id="sec-hero"'))
  assert.ok(wxml.indexOf('id="sec-reco"') < wxml.indexOf('id="sec-nearby"'))
})

// 2026-09-02:首图换成纯展示的品牌封面后，role 与 label 都按 item.route 分叉——
// 可点的仍念「打开 X」，不可点的念 X 本身而不是冒充按钮。两支都必须有名字。
test('首页 hero 可点击项有可读名称，不能只靠图片暗示', () => {
  // 2026-12-08 首页改版:首屏是文字菜单 + 两个大号入口,每一项都是带名字的按钮
  assert.match(wxml, /class="hx-mi"[^>]*bindtap="onHomeMenuTap"[^>]*aria-role="button" aria-label="\{\{item\.k \? L\[item\.k\] : item\.zh\}\}"/)
  assert.match(wxml, /class="hx-cta" bindtap="goRoam" aria-role="button" aria-label="开始探索"/)
  assert.match(wxml, /class="hx-cta" bindtap="goTickets" aria-role="button" aria-label="我的票夹"/)
})
