'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const read = file => fs.readFileSync(path.join(__dirname, '../../pages/publish', file), 'utf8')

for (const [page, title] of [['fabu', '登录后创建主题'], ['temp', '登录后编辑玩法模板']]) {
  test(page + ' 未登录时标题和登录按钮在导航下方的安全区一起居中', () => {
    const xml = read(page + '/index.wxml')
    const gate = xml.match(/<view wx:if="\{\{creatorLoginRequired\}\}" class="creator-login"[^>]*>\s*(<cy-empty [^>]+\/>)\s*<\/view>\s*<(?:block wx:else>|view class="cg-load-state" wx:elif="\{\{editorLoading\}\}">)/)
    assert.ok(gate, '仅在登录分支包裹空态，保留编辑器条件链')
    assert.match(gate[0], /top: \{\{statusBarHeight \+ navBarHeight\}\}px/)
    assert.ok(gate[1].includes('title="' + title + '"'))
    assert.match(gate[1], /cta="去登录" bind:cta="onCreatorLogin"/)
    assert.doesNotMatch(gate[0], /catchtap|disabled/)
    const css = read(page + '/index.wxss').match(/\.creator-login\s*\{([^}]+)\}/)[1]
    assert.match(css, /position:\s*fixed;/)
    for (const edge of ['left', 'right', 'bottom']) {
      assert.ok(css.includes(edge + ': env(safe-area-inset-' + edge + ')'))
    }
    assert.match(css, /display:\s*flex;/)
    assert.match(css, /align-items:\s*center;/)
    assert.match(css, /justify-content:\s*center;/)
    assert.doesNotMatch(css, /pointer-events:\s*none/)
  })
}

test('模板登录时不显示编辑底栏和提交重试条', () => {
  const xml = read('temp/index.wxml')
  for (const name of ['cg-bottombar', 'cg-submit-error']) {
    assert.ok(xml.includes('class="' + name + '" wx:if="{{!creatorLoginRequired && '))
  }
})
