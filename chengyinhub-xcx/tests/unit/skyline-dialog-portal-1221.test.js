'use strict'
/* 1222 撤回 c78d5a43 的 root-portal:iPhone 上 Skyline root-portal 里的节点点不动(app 车道拾得卡,578e970f 已撤)。
 * z38/z39「同意弹窗在取景面板后面」的真因是 min() 在 Skyline 被当成 0(63f5cdf0:mo--sky / sh--sky 覆盖),层叠由玩法收相机处理。
 * 钉住:cy-modal-host / cy-sheet / cy-option-sheet 不再包 root-portal;min() 的 Skyline 覆盖还在。 */
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('fs')
const path = require('path')
const read = (p) => fs.readFileSync(path.join(__dirname, '../..', p), 'utf8')

test('弹窗宿主 / 底部面板不包 root-portal(iPhone Skyline 上点不动)', () => {
  for (const c of ['modal-host', 'sheet', 'option-sheet']) {
    assert.doesNotMatch(read(`components/cy/${c}/index.wxml`).replace(/<!--[\s\S]*?-->/g, ''), /<root-portal\b/, c)
  }
  assert.doesNotMatch(read('components/cy/modal-host/index.js'), /_sky/, 'modal-host 的 _sky 只为 portal 存在,一起删')
})

test('min() 的 Skyline 覆盖保留', () => {
  assert.match(read('components/cy/modal/index.wxss'), /\.mo--sky \.mo__card \{ max-height: var\(--cy-comp-sheet-half\); \}/)
  assert.match(read('components/cy/sheet/index.wxss'), /\.sh\.sh--sky \.sh__panel \{ max-height: var\(--cy-comp-sheet-full\);/)
  assert.match(read('components/cy/sheet/index.wxml'), /\{\{_sky \? 'sh--sky' : ''\}\}/)
})
