const test = require('node:test')
const assert = require('node:assert/strict')
const { chooseD342 } = require('../../../subpackagePass/play/utils/theme-backpack-ops').methods({})

test('D342 只给末世和星尘 WebView 体验和开发版，每次都替换上一组', t => {
  const old = global.wx
  t.after(() => { global.wx = old })
  let envVersion = 'release', sheet
  global.wx = {
    getAccountInfoSync: () => ({ miniProgram: { envVersion } }),
    showActionSheet: options => { sheet = options }, showToast() {},
  }
  const data = { dice: { on: true, look: 'survival' } }
  const page = { data, renderer: 'webview', setData: patch => Object.assign(data, patch) }
  chooseD342.call(page)
  envVersion = 'trial'
  chooseD342.call({ ...page, renderer: 'skyline' })
  data.dice.look = 'paper'
  chooseD342.call(page)
  assert.equal(sheet, undefined)
  data.dice.look = 'stardust'
  chooseD342.call(page)
  assert.deepEqual(sheet.itemList.map((_, tapIndex) => {
    sheet.success({ tapIndex })
    return data.d342
  }), ['d342v d342s d342o', 'd342v d342s', 'd342o', 'd342v', 'd342s', ''])
})
