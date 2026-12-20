const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('fs')
const path = require('path')

test('r16 B2/B20:俱乐部不存在/链接已失效/只对成员开放时不渲染悬浮「加入」', () => {
  const wxml = fs.readFileSync(path.join(__dirname, '../../pages/club/detail/index.wxml'), 'utf8')
  const m = wxml.match(/<block wx:if="\{\{([^}]*)\}\}">\s*<view class="join-float-space">/)
  assert.ok(m, '找到悬浮加入块')
  for (const guard of ['club', '!clubGoneText', '!notFound', '!loginRequired']) {
    assert.ok(m[1].split('&&').map(s => s.trim()).includes(guard), '悬浮加入需要 ' + guard)
  }
})
