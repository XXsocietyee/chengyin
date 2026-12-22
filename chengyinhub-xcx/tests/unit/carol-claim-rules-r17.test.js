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

test('活动规则 = 业主 12-18 口径 + 12-22 确认的条款,逐条在;不写未确认的内容', () => {
  const all = read(RULES)
  const shown = [...all.matchAll(/<text class="cr__r">([^<]*)<\/text>/g)].map((m) => m[1]).join('')
  for (const k of ['主办方：', '奖品：', '参与资格：', '参与方式：', '抽奖凭证：', '开奖：', '通知与领奖：']) assert.ok(shown.includes(k), k)
  assert.match(shown, /主办方：城瘾。/)
  assert.match(shown, /现金 1000 元，共 1 名；税费由城瘾承担，中奖者实得 1000 元/)
  assert.match(shown, /拍 5 棵圣诞树、走完全程；每人一次/)
  assert.match(shown, /截图圣诞树合集，小红书私信「城瘾」参加；2027 年 1 月 3 日前（不含当日）的私信有效/)
  assert.match(shown, /分享给朋友不是参与条件，也不增加中奖机会/)
  assert.match(shown, /2027 年 1 月 3 日，从有效参与者中随机抽出 1 位/)
  assert.match(shown, /开奖后 3 天内，由城瘾小红书账号回复私信通知中奖者；中奖者确认后 7 个工作日内转账/)
  assert.match(shown, /本活动与微信、苹果公司无关/)
  // 业主 12-22:平实写参与方式,不引导离开微信、不放外链
  assert.ok(!/https?:|xhslink|打开小红书|下载|跳转|复制链接/.test(all.replace(/<!--[\s\S]*?-->/, '')), '规则页不放外链、不引导打开其他应用')
})

test('规则里说的凭证步骤与代码一致:领取后清掉旧图,再保存的合集图带凭证号', () => {
  const js = read('pages/playkit/components/carol-end/index.js')
  assert.match(js, /this\._img = null;\s*this\.setData\(\{ code: r\.code, redeemed/)
  assert.match(js, /if \(ticket\) \{[\s\S]{0,400}fillText\('抽奖凭证 ' \+ ticket/)
  const w = read('pages/playkit/components/carol-end/index.wxml')
  assert.ok(w.includes("'领取抽奖凭证'") && w.includes('>保存图片<'))
})

test('12-18 口径与业主迁移原话一致', () => {
  const all = read(RULES)
  // 每个确认口径都能在业主迁移里找到原话
  const mig = fs.readFileSync(path.join(ROOT, '../chengyinhub-admin/sql/migration_20261218_xmas_draw_xhs.sql'), 'utf8')
  for (const k of ['拍 5 棵圣诞树、走完全程', '截图圣诞树合集，小红书私信「城瘾」参加千元抽奖', '1 月 3 日抽出 1 位，每人一次']) assert.ok(mig.includes(k), k)
  assert.match(all, /<view class="cr__b" catchtap="toggleRules"[^>]*>返回</)
})

test('次要「分享给朋友」按钮(Skyline / WebView 同一份):两级选择器压过内置 wx-button:not([size=mini]) 并显式复位 v2 默认样式', () => {
  const css = read('pages/playkit/components/carol-end/index.wxss').replace(/\/\*[\s\S]*?\*\//g, '')
  const rule = (sel) => { const m = css.match(new RegExp('(?:^|[}\\n])\\s*' + sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*\\{([^}]*)\\}')); return m && m[1] }
  assert.equal(rule('.ce-x__share'), null, '不许只用单个类(0,1,0):内置 (0,1,1) 的 width:184px / margin auto 会压过它')
  const r = rule('.ce-x__row .ce-x__share')
  assert.ok(r, '两级选择器 (0,2,0)')
  for (const d of ['width: auto', 'margin: 0', 'padding: 0', 'border-radius: 0', 'background-color: transparent', 'color: var(--xp-ink)', 'font-size: var(--xe-f14)', 'font-weight: 600']) assert.ok(r.includes(d), d)
  assert.match(rule('.ce-x__row .ce-x__share::after'), /border: none/)
  assert.ok(!/\b(min|max)\(/.test(r), 'Skyline 不用 min()/max() 定尺寸')
  const w = read('pages/playkit/components/carol-end/index.wxml')
  assert.ok(!/root-portal/.test(w), 'Skyline:可点元素不进 root-portal')
  assert.match(w, /<view class="ce-x__row">\s*<view class="ce-x__action ce-nudge" catchtap="share"[^>]*>保存图片<\/view>\s*<button class="ce-x__action ce-x__share ce-nudge" open-type="share"/, '分享钮在 .ce-x__row 里,两级选择器才生效')
})

test('Skyline/WebView 等价:新样式都在本车道的允许清单里写明理由(skyline-webview-equiv --base origin/r16-z25)', () => {
  const allow = JSON.parse(read('scripts/skyline-webview-equiv-allow.r17-L03.json'))
  const sels = new Set(allow.map((x) => x.file + ' ' + x.selector))
  for (const s of ['.cr-p', '.cr', '.cr__t', '.cr__r', '.cr__b', '.cr__l']) assert.ok(sels.has('pages/playkit/components/carol-end/rules.wxss ' + s), s)
  for (const s of ['.ce-x__row .ce-x__share', '.ce-x__row .ce-x__share::after']) assert.ok(sels.has('pages/playkit/components/carol-end/index.wxss ' + s), s)
  for (const x of allow) assert.ok(x.reason && x.reason.length > 20, x.selector)
  const shared = read('scripts/skyline-webview-equiv-allow.json')
  assert.ok(!shared.includes('carol-end'), '车道条目放在自己的清单里,免得和其他车道合并冲突')
})

test('规则在一个地方:两张卡 import 同一份模板与样式(相对路径)', () => {
  assert.match(read('pages/playkit/components/carol-end/index.wxml'), /^<import src="rules\.wxml" \/>/)
  assert.match(read('pages/playkit/components/xmas-finale/index.wxml'), /^<import src="\.\.\/carol-end\/rules\.wxml" \/>/)
  assert.match(read('pages/playkit/components/carol-end/index.wxss'), /^@import "rules\.wxss";/)
  assert.match(read('pages/playkit/components/xmas-finale/index.wxss'), /^@import "\.\.\/carol-end\/rules\.wxss";/)
})

// Round-2 (3):Skyline 下没有定宽的容器里 block text 不按卡宽折行
test('规则页 .cr / .cr__r 显式 width:100%(.cr 带 border-box),Skyline 按卡宽折行;不用 min()/max()', () => {
  const css = read('pages/playkit/components/carol-end/rules.wxss')
  const body = (sel) => { const m = css.match(new RegExp('(^|\\})' + sel.replace(/[.]/g, '\\.') + '\\{([^}]*)\\}')); return m ? m[2] : '' }
  assert.match(body('.cr'), /(^|;)width:100%/)
  assert.match(body('.cr'), /box-sizing:border-box/)
  assert.match(body('.cr__r'), /(^|;)width:100%/)
  assert.ok(!/\b(min|max)\(/.test(css))
})
