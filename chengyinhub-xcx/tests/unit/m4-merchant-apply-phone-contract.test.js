const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('fs')
const path = require('path')
const { isValidMobile } = require('../../utils/form-state.js')
const src = fs.readFileSync(path.join(__dirname, '../../pages/merchant/apply/index.js'), 'utf8')

test('商家入驻第一步:手机号不是11位手机号时不能继续,并在栏下写明', () => {
  assert.ok(src.includes('ok = !!(d.name && isValidMobile(d.phone) && d.industryIds.length)'))
  assert.ok(src.includes("else if (!isValidMobile(d.phone)) errors.phone = '请填写11位手机号'"))
  assert.equal(isValidMobile('1380000'), false)
  assert.equal(isValidMobile('13800000009'), true)
})

test('俱乐部申请:置灰的下一步被点时,缺的必填写成栏下红字', () => {
  const dir = path.join(__dirname, '../../pages/club/apply')
  const js = fs.readFileSync(path.join(dir, 'index.js'), 'utf8')
  const wxml = fs.readFileSync(path.join(dir, 'index.wxml'), 'utf8')
  assert.ok(wxml.includes('bind:disabledtap="onNextDisabledTap"'))
  for (const key of ['leaderName', 'phone', 'experience']) {
    assert.ok(wxml.includes(`wx:if="{{fieldErrors.${key}}}" kind="field"`), key)
  }
  assert.ok(js.includes("errors.experience = tt('expRequired')"))
  assert.ok(fs.readFileSync(path.join(dir, '../i18n/clubApply.js'), 'utf8').includes("expRequired: '请选择你带过多少场'"))
})

test('创建俱乐部:置灰的下一步被点时,类型、名称、城市缺什么就在栏下红字写什么', () => {
  const dir = path.join(__dirname, '../../pages/club/create')
  const js = fs.readFileSync(path.join(dir, 'index.js'), 'utf8')
  const wxml = fs.readFileSync(path.join(dir, 'index.wxml'), 'utf8')
  assert.ok(wxml.includes('bind:disabledtap="onNextDisabledTap"'))
  for (const key of ['typeError', 'nameError', 'cityError']) {
    assert.ok(wxml.includes(`wx:if="{{${key}}}" kind="field"`), key)
  }
  assert.ok(js.includes("typeError: tt('typeRequired')") && js.includes("cityError: tt('cityRequired')"))
  const dict = fs.readFileSync(path.join(dir, '../i18n/clubCreate.js'), 'utf8')
  assert.ok(dict.includes("typeRequired: '请选择俱乐部类型'") && dict.includes("cityRequired: '请填写所在城市'"))
})

// L07-159(业主 11-24 默认 B:保持现状):入驻联系电话仍只收 11 位手机号,座机照旧拦下
test('商家入驻联系电话只允许手机号（业主选择保持现状）', () => {
  assert.equal(isValidMobile('021-12345678'), false)
  assert.equal(isValidMobile('02112345678'), false)
  assert.equal(isValidMobile('13800000009'), true)
})
