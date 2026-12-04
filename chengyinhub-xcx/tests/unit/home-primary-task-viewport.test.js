const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const js = fs.readFileSync(path.join(__dirname, '../../pages/index/index.js'), 'utf8')
const wxml = fs.readFileSync(path.join(__dirname, '../../pages/index/index.wxml'), 'utf8')

test('首页品牌 hero 铺满首屏视觉，推荐主题紧跟 Banner 且附近活动保持后继可达', () => {
  // 2026-12-04:横幅几乎铺满,但底栏上方固定露出 96px,下一屏的标题始终在首屏可见(90% 在有底栏时一点都露不出)。
  assert.match(js, /heroBannerH\s*=\s*homeHeroBannerHeight\(sys\)/,
    'hero 高度由 homeHeroBannerHeight 统一算:全屏 - 底栏 - 露出区')
  assert.ok(wxml.indexOf('id="sec-reco"') > wxml.indexOf('id="sec-hero"'))
  assert.ok(wxml.indexOf('id="sec-reco"') < wxml.indexOf('id="sec-nearby"'))
})

// 2026-09-02:首图换成纯展示的品牌封面后，role 与 label 都按 item.route 分叉——
// 可点的仍念「打开 X」，不可点的念 X 本身而不是冒充按钮。两支都必须有名字。
test('首页 hero 可点击项有可读名称，不能只靠图片暗示', () => {
  assert.match(wxml, /<swiper-item[^>]*bindtap="onHeroBannerTap"[\s\S]*?aria-role="\{\{item\.route \? 'button' : 'img'\}\}"/)
  assert.match(wxml, /aria-label="\{\{item\.route \? '打开' : ''\}\}\{\{item\.name \|\| '城瘾精选'\}\}"/)
})
