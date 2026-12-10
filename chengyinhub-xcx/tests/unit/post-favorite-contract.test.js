'use strict'
const __zhView = require('../helpers/i18n-zh-view.js') // 2026-12-09 中英双语:按中文词典还原模板再断言

const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const test = require('node:test')

const ROOT = path.resolve(__dirname, '../..')
// 2026-12-09 中英双语:WXML 里的 {{L[…]}} 换回中文词典原文再断言
const read = (file) => require('../helpers/i18n-zh-wxml.js').read(path.join(ROOT, file))

test('帖文收藏在详情、个人主页和我的收藏中共用同一接口(2026-10-29 广场列表页已删)', () => {
  const componentJs = read('components/cy/post-card/index.js')
  const componentWxml = read('components/cy/post-card/index.wxml')
  const detailJs = __zhView.zhJs('pages/square/detail/index.js')
  const profileJs = read('subpackageMember/components/cy/profile/index.js')
  const mylikeJs = read('pages/mylike/mylike.js')

  // 2026-10-29 业主:动作行第三位换成转发,收藏挪进「···」菜单(行为与接口不变);广场列表页已删(L2)
  assert.doesNotMatch(componentJs, /showFavorite|emitFavorite/)
  assert.doesNotMatch(componentWxml, /emitFavorite|isBookmarked/)
  assert.match(read('pages/mylike/mylike.wxml'), /show-more[^>]*bind:more="onPostMore"/)
  assert.match(detailJs, /favoriteClick\(\)[\s\S]*\/api\/creativesquare\/bookmark/)
  assert.match(profileJs, /favoriteClick[\s\S]*\/api\/creativesquare\/bookmark/)
  assert.match(mylikeJs, /favorite_only:\s*1[\s\S]*\/api\/creativesquare\/bookmark/)
})

test('分享使用产品箭头且点赞不再播放扩散圆环', () => {
  const componentWxml = read('components/cy/post-card/index.wxml')
  const detailWxml = __zhView('pages/square/detail/index.wxml')
  const detailWxss = read('pages/square/detail/index.wxss')

  // 卡片里「转发」现在是站内转发;分享到微信的按钮改叫「分享到微信」,图标不变
  assert.match(componentWxml, /aria-label="分享到微信"[\s\S]*icon_share\.png/)
  assert.match(detailWxml, /aria-label="转发帖文"[\s\S]*icon_share\.png/)
  assert.doesNotMatch(detailWxss, /cy-like-ring|is-bursting::after/)
})
