'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')

test('加入队伍：只接受标准时间串的环境仍显示邀请期限，由回包决定失效', t => {
  const native = Date
  // 禁用实现自选的斜线、空格和 GMT 混合格式，保留标准 ISO 解析。
  const old = { Date, Page: global.Page, getApp: global.getApp, wx: global.wx }
  let page, request
  t.after(() => { page?.onUnload(); Object.assign(global, old) })
  global.Date = class extends native {
    constructor(...args) {
      if (typeof args[0] === 'string' && /[\/ ]/.test(args[0])) args[0] = NaN
      super(...args)
    }
  }
  const app = { globalData: {}, sendRequest(r) { request = r } }
  global.wx = {}
  global.getApp = () => app
  global.Page = def => { page = { ...def, setData(patch) { Object.assign(this.data, patch) } } }
  require('../../pages/team/join/index.js')
  assert.match(fs.readFileSync(require.resolve('../../pages/team/join/index.wxml'), 'utf8'), /<text[^>]*>{{inviteText}}<\/text>/)
  const expires = new native('2026-11-12T13:01:53Z')
  const pad = n => String(n).padStart(2, '0')
  const expected = (expires.getMonth() + 1) + '月' + expires.getDate() + '日 ' +
    pad(expires.getHours()) + ':' + pad(expires.getMinutes()) + ' 到期'
  const day = new native('2026-11-12T23:15:00-05:00')
  const next = (day.getMonth() + 1) + '月' + day.getDate() + '日 ' +
    pad(day.getHours()) + ':' + pad(day.getMinutes()) + ' 到期'
  let previous
  page.onLoad({ code: 'sample' })
  for (const [expiresAt, expired, display] of [
    ['2026-11-12T21:01:53.000+08:00', false, expected],
    ['2026-11-12T08:01:53-05:00', false, expected],
    ['2026-11-12 13:01:53Z', false, expected],
    [expires.getTime(), false, expected],
    ['2026-11-12 21:01:53', false, '11月12日 21:01 到期'],
    ['2026-11-12T21:01:53+0800', false, expected],
    ['2026/11/12 21:01:53', false, '11月12日 21:01 到期'],
    ['2026-11-12', false, '11月12日 00:00 到期'],
    ['2026-11-12T23:15:00-0500', false, next],
    ['bad', false, ''], [expires.getTime(), true, '邀请已失效']
  ]) {
    assert.notEqual(request, previous)
    previous = request
    assert.equal(request.url, '/api/team/info')
    request.success({ code: 200, data: { team: { id: 1 }, invite: { expiresAt, expired } } })
    assert.equal(page.data.inviteText, display, String(expiresAt))
    if (!expired) { page.onHide(); page.onShow() }
  }
})
