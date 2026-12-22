// r17-L03(路线图 #3 ① / c8-P0-1):圣诞颂歌兑奖去掉「分享给朋友」步骤、领取改主按钮、加活动规则。
// 《微信小程序平台运营规范》禁止诱导分享(含暗示奖励取决于分享);有奖销售要写清奖品、名额、开奖时间与方式。
// D5:剧本 / 旁白一字不动 —— 这里只动兑奖卡的按钮、步骤和规则页。
const assert = require('node:assert/strict')
const { test } = require('node:test')
const fs = require('node:fs')
const path = require('node:path')

const ROOT = path.join(__dirname, '../..')
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8')
const RULES = 'pages/playkit/components/carol-end/rules.wxml'

test('照片卡步骤里没有「分享给朋友」,只剩保存图片 › 凭领取码联系客服;卡里有活动规则入口', () => {
  const w = read('pages/playkit/components/xmas-finale/index.wxml')
  const steps = w.match(/<view class="xp-steps">([\s\S]*?)<\/view>\n/)[1]
  assert.ok(!steps.includes('分享'), steps)
  assert.ok(steps.includes('保存图片') && steps.includes('凭领取码联系客服'))
  assert.match(w, /class="cr__l" bindtap="toggleRules"[^>]*>活动规则</)
  assert.match(w, /<block wx:if="\{\{rulesOn\}\}"><template is="carolRules" \/><\/block>/)
  const js = read('pages/playkit/components/xmas-finale/index.js')
  assert.match(js, /toggleRules\(\) \{ this\.setData\(\{ rulesOn: !this\.data\.rulesOn \}\); \}/)
  assert.match(js, /lotShow: true, lotOut: false, saveNotice: false, nightSeen: true, rulesOn: false/, '每次打开抽奖卡回到卡面')
})

test('圣诞礼物卡:领取抽奖凭证是主按钮,分享降为次要文字钮,分享不在领取之前', () => {
  const w = read('pages/playkit/components/carol-end/index.wxml')
  assert.ok(!/<button class="ce-x__go[^"]*" open-type="share"/.test(w), '分享不再是主按钮')
  const claimAt = w.indexOf('catchtap="claim"')
  const shareAt = w.indexOf('open-type="share"')
  assert.ok(claimAt > 0 && shareAt > claimAt, '领取在前,分享在后')
  assert.match(w, /<view wx:if="\{\{!code\}\}" class="ce-x__go ce-nudge[^"]*" catchtap="claim"/)
  assert.match(w, /<button class="ce-x__action ce-x__share ce-nudge" open-type="share"/)
  assert.match(w, /class="cr__l" catchtap="toggleRules"[^>]*>活动规则</)
  const js = read('pages/playkit/components/carol-end/index.js')
  assert.match(js, /shareShow: false, shareOut: false, rulesOn: false/, '收起礼物卡时规则页一起复位')
  assert.ok(!/才能分享/.test(js), '锁着时提示「才能保存」,不暗示分享是奖励')
})

test('活动规则写清主办方、奖品与名额、资格、是否需购买、开奖时间与方式、通知领奖、与分享无关、与微信 / 苹果无关', () => {
  const all = read(RULES)
  for (const k of ['主办方：', '奖品：', '参与资格：', '参与方式：', '开奖：']) assert.ok(all.includes(k), k)
  assert.match(all, /抽出 1 位/)
  assert.match(all, /2027 年 1 月 3 日/)
  assert.match(all, /随机抽取/)
  assert.match(all, /此前私信有效/)
  assert.match(all, /购买并走完/)
  assert.match(all, /每人限一次/)
  assert.match(all, /分享给朋友不是参与条件/)
  assert.match(all, /私信通知中奖者/)
  assert.match(all, /与微信、苹果公司无关/)
  assert.match(all, /<view class="cr__b" catchtap="toggleRules"[^>]*>返回</)
})

test('规则在一个地方:两张卡 import 同一份模板与样式(相对路径)', () => {
  assert.match(read('pages/playkit/components/carol-end/index.wxml'), /^<import src="rules\.wxml" \/>/)
  assert.match(read('pages/playkit/components/xmas-finale/index.wxml'), /^<import src="\.\.\/carol-end\/rules\.wxml" \/>/)
  assert.match(read('pages/playkit/components/carol-end/index.wxss'), /^@import "rules\.wxss";/)
  assert.match(read('pages/playkit/components/xmas-finale/index.wxss'), /^@import "\.\.\/carol-end\/rules\.wxss";/)
})
