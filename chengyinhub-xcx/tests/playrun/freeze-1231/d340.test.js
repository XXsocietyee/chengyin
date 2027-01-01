const test = require('node:test')
const assert = require('node:assert/strict')
const { chooseD340 } = require('../../../subpackagePass/play/utils/theme-backpack-ops').methods({})

test('D340 只给末世 WebView 体验和开发版，每次都替换上一组', t => {
  const old = global.wx
  t.after(() => { global.wx = old })
  let envVersion = 'release', sheet
  global.wx = {
    getAccountInfoSync: () => ({ miniProgram: { envVersion } }),
    showActionSheet: options => { sheet = options }, showToast() {},
  }
  const data = { dice: { on: true, look: 'survival' } }
  const page = { data, renderer: 'webview', setData: patch => Object.assign(data, patch) }
  chooseD340.call(page)
  envVersion = 'trial'
  chooseD340.call({ ...page, renderer: 'skyline' })
  data.dice.look = 'stardust'
  chooseD340.call(page)
  assert.equal(sheet, undefined)
  data.dice.look = 'survival'
  chooseD340.call(page)
  assert.deepEqual(sheet.itemList.map((_, tapIndex) => {
    sheet.success({ tapIndex })
    const { air, bg, cls } = data.d340
    return [air, bg, cls]
  }), [
    [true, true, ''], [true, false, ''], [false, true, ''],
    [false, false, 'pf-off-blur d340f d340s'], [false, false, 'd340s'], [false, false, 'd340m'],
  ])
})
