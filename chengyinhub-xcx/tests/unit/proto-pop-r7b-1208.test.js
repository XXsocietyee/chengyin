'use strict'
// proto/pop-r7b-1208:其余弹层对齐原型 mp.html(确认弹窗小标、提示弹窗)。
const test = require('node:test')
const { zhSource } = require('../helpers/i18n-zh-source.js')
const assert = require('node:assert')
const fs = require('fs')
const path = require('path')
const read = (p) => zhSource(path.join(__dirname, '../..', p))

test('确认弹窗:原型 pop() 的小标(leaveConfirm k=暂停)经 modal-host 传到按外观换皮的 proto-pop', () => {
  assert.match(read('components/cy/modal-host/index.wxml'), /<proto-pop wx:if="\{\{look\}\}"[^>]* kicker="\{\{kicker\}\}"/)
  assert.match(read('components/cy/modal-host/index.js'), /kicker: look && opts\.kicker \? String\(opts\.kicker\) : ''/)
  assert.match(read('pages/play/components/tools-sheet/index.js'), /modal\.show\(\{ kicker: '暂停', title: '回到主题列表？'/)
})

test('提示:是原型 hintPop —— proto-pop(k=提示, t=站名, 回去答题),行是 .hl__row 卡,处理函数不变', () => {
  const w = read('pages/play/play-help.wxml')
  assert.match(w, /<proto-pop show="\{\{helpPanel\.show\}\}" look="\{\{lookClass\}\}" kicker="提示" title="\{\{helpPanel\.title\}\}" acts="\{\{\[\{ text: '回去答题', value: 1 \}\]\}\}"[^>]*bind:action="closeHelpPanel" bind:close="closeHelpPanel">/)
  const blk = w.slice(w.indexOf('<proto-pop'), w.indexOf('</proto-pop>'))
  for (const h of ['tapHelpRow', 'tapHintChargeOrb', 'cancelHintCharge', 'toggleHelpReceipt', 'tapHelpSkip', 'reportStageIssue']) assert.ok(blk.includes('bindtap="' + h + '"'), h)
  for (const c of ['跳过这一站', '这一站有问题', "'已解锁'", '不想花分？点六下给它充能，也能解锁下一条。']) assert.ok(blk.includes(c), c)
  const css = read('pages/play/play-help.wxss')
  assert.match(css, /\.hl__row \{ padding: 23rpx 27rpx; border-radius: 35rpx; background: rgba\(127,127,127,\.12\);/)
  assert.match(css, /\.hl__row\.is-off \{ opacity: \.55; \}/)
  assert.doesNotMatch(w, /wx:if="\{\{helpPanel\.show/, '旧居中提示面板已退场,不留两套')
  assert.match(blk, /aria-label="取消充能" hover-class=/)
})

test('页面根(.play {{lookClass}})之外的居中弹窗自带外观类:纸本浅纸上是深墨字、印泥红主钮(--lk-* 由 .look--x.look-palette--y 给)', () => {
  const w = read('pages/play/index.wxml')
  assert.match(w, /<proto-pop class="\{\{lookClass\}\}" wx:if="\{\{leavePop\.show \|\| leavePop\.keep\}\}"/)
  assert.match(w, /<proto-pop id="chpick" class="\{\{lookClass\}\}"/)
  assert.match(w, /<proto-pop class="\{\{lookClass\}\}" show="\{\{briefGreet\.show\}\}"/)
  // 配色变量选择器不挂 .play 前缀,挂在弹窗宿主上同样生效
  assert.match(read('pages/play/look-tokens.wxss'), /^\.look--paper\.look-palette--red, /m)
})

test('提示弹窗标题是这一站的站名(原型 hintPop t = st.n.name),拍图脚本有 hintFixture 能走到这一态', () => {
  assert.match(read('pages/play/utils/play-help-panel.js'), /title: \(stop && stop\.name\) \|\| ''/)
  const h = read('scripts/_shot_states.js')
  assert.match(h, /hintPop: R\.concat\(\['hintFixture', \['await', 'helpPanel\.show'\]/)
  assert.match(h, /case 'hintFixture':[\s\S]{0,900}p\.openHelpPanel\(\)/)
})

test('工具卡第三行照原型是「暂停这一局 / 继续这一局」;还没开始过时先开一局再立即停下(队伍同意门拦下时不补停)', () => {
  const w = read('pages/play/index.wxml')
  assert.match(w, /<text class="dt">\{\{runState === 'paused' \? '继续这一局' : '暂停这一局'\}\}<\/text>/)
  assert.doesNotMatch(w, /'开始这一局'/)
  assert.match(read('pages/play/index.js'), /const idle = this\.data\.runState === 'idle';\s*this\.onRunToggle\(\);\s*if \(idle && this\.data\.runState === 'running'\) this\.onRunToggle\(\);/)
})

test('自己负责的弹层 WXML 不用 {{arr.length}}(DevTools r7:视图层取不到),件数与有无在 JS 里算好', () => {
  for (const f of ['pages/playkit/components/proto-bag/index.wxml', 'components/proto-pop/index.wxml']) assert.doesNotMatch(read(f), /\.length/, f)
  assert.match(read('pages/playkit/components/proto-bag/index.js'), /counts: \{ items: items\.length, pending: pendingN, stamps:/)
})
