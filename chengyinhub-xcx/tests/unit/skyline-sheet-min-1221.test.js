'use strict'
/* 真机 z39 Q84b(乐队重聚 st4):「照片模型处理」同意弹窗「在取景面板后面,只露标题和 ✕」、「⋯」菜单看不见 ——
 * 实测不是压层:去掉玩法照样塌。cy-modal 卡片 max-height:min(…) 在 Skyline 被当成 0(类型支持表只列 calc()),卡片 22.9px、正文 0;
 * cy-sheet 面板同理 16.7px。证据 docs/delivery/skyline-evidence/sky-c-1221-q84b.md。
 * 修法:Skyline 根节点挂 mo--sky / sh--sky / ss--sky,文件末尾按档位 token 覆盖(WebView 仍走原 min());
 * Skyline 下弹窗正文用 view(scroll-view 自动撑开要微信 8.0.54+,低版本 / 开发者工具高 0,同意正文看不见)。 */
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('fs')
const path = require('path')
const { execFileSync } = require('child_process')

const ROOT = path.resolve(__dirname, '../..')
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8')
const css = (p) => read(p).replace(/\/\*[\s\S]*?\*\//g, '')

test('cy-modal:Skyline 类 + 卡片上限 token;Skyline 正文是 view,WebView 仍是 scroll-view', () => {
  const wxml = read('components/cy/modal/index.wxml')
  assert.match(wxml, /<view class="mo \{\{_sky \? 'mo--sky' : ''\}\}/)
  assert.match(css('components/cy/modal/index.wxss'), /\.mo--sky \.mo__card \{ max-height: var\(--cy-comp-sheet-half\); \}/)
  assert.match(css('components/cy/modal/index.wxss'), /\.mo__card \{[^}]*max-height: min\(var\(--cy-comp-sheet-half\), var\(--cy-comp-sheet-max-height\)\);/, 'WebView 原句不动')
  assert.match(wxml, /<scroll-view wx:if="\{\{!_sky\}\}" class="mo__content"[^>]*type="list">\s*<text wx:if="\{\{content\}\}">\{\{content\}\}<\/text>\s*<slot wx:else><\/slot>\s*<\/scroll-view>/)
  assert.match(wxml, /<view wx:else class="mo__content"><text wx:if="\{\{content\}\}">\{\{content\}\}<\/text><slot wx:else><\/slot><\/view>/)
})

test('cy-sheet / cy-scene-sheet:Skyline 类 + 每处 min() 都有档位 token 覆盖', () => {
  assert.match(read('components/cy/sheet/index.wxml'), /<view class="sh sh--\{\{variant\}\} \{\{_sky \? 'sh--sky' : ''\}\} /)
  const sh = css('components/cy/sheet/index.wxss')
  assert.match(sh, /\.sh\.sh--sky \.sh__panel \{ max-height: var\(--cy-comp-sheet-full\); --sh-page-h: var\(--cy-comp-sheet-full\); \}/)
  assert.match(sh, /\.sh--sky\.sh--full \.sh__panel, \.sh--sky\.sh--fixed-full \.sh__panel \{ height: var\(--cy-comp-sheet-full\); \}/)
  assert.match(sh, /\.sh--sky\.sh--fixed-peek \.sh__panel \{ height: var\(--cy-comp-sheet-peek\); \}/)
  assert.match(sh, /\.sh--sky\.sh--fixed-half \.sh__panel \{ height: var\(--cy-comp-sheet-half\); \}/)
  assert.match(read('components/cy/scene-sheet/index.wxml'), /class="ss ss--\{\{variant\}\} \{\{_sky \? 'ss--sky' : ''\}\} /)
  const ss = css('components/cy/scene-sheet/index.wxss')
  assert.match(ss, /\.ss--sky \.ss__panel \{ max-height: var\(--cy-comp-sheet-full\); \}/)
  assert.match(ss, /\.ss--sky\.ss--full \.ss__panel \{ height: var\(--cy-comp-sheet-full\); \}/)
  // 覆盖写在文件末尾(同特异度时后写的赢)
  for (const [f, last] of [['components/cy/sheet/index.wxss', '.sh--sky.sh--fixed-half'], ['components/cy/scene-sheet/index.wxss', '.ss--sky.ss--full'], ['components/cy/modal/index.wxss', '.mo--sky .mo__card']]) {
    const s = css(f).trim(); assert.ok(s.lastIndexOf(last) > s.lastIndexOf('min('), f)
  }
})

test('_sky 都来自 reduced-motion behavior(renderer === skyline 才置真)', () => {
  for (const c of ['modal', 'sheet', 'scene-sheet']) assert.match(read(`components/cy/${c}/index.js`), /reducedMotionBehavior/, c)
})

test('扫描器:min() / max() 规则在,@supports 里的不算;components/cy 里没有未处理的行', () => {
  const src = read('scripts/skyline-inventory.js')
  assert.match(src, /function scanMinMax\(/)
  assert.match(src, /scanMinMax\(f, out\)/)
  const items = JSON.parse(String(execFileSync(process.execPath, [path.join(ROOT, 'scripts/skyline-inventory.js'), '--json'], { cwd: ROOT, maxBuffer: 64 << 20 }))).items
  const rows = items.filter((r) => r.what === 'min() / max()')
  assert.ok(rows.length > 10)
  const cy = rows.filter((r) => /^components\/cy\/(modal|sheet|scene-sheet)\//.test(r.file) && !r.ok)
  // 这三处的 min() 仍在(WebView 用),由 Skyline 类覆盖 —— 核过入 skyline-allow.json
  assert.deepEqual(cy, [])
})
