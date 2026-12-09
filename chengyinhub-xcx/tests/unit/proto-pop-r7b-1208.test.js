'use strict'
// proto/pop-r7b-1208:其余弹层对齐原型 mp.html(确认弹窗小标、提示弹窗)。
const test = require('node:test')
const assert = require('node:assert')
const fs = require('fs')
const path = require('path')
const read = (p) => fs.readFileSync(path.join(__dirname, '../..', p), 'utf8')

test('确认弹窗:原型 pop() 的小标(leaveConfirm k=暂停)经 modal-host 传到按外观换皮的 proto-pop', () => {
  assert.match(read('components/cy/modal-host/index.wxml'), /<proto-pop wx:if="\{\{look\}\}"[^>]* kicker="\{\{kicker\}\}"/)
  assert.match(read('components/cy/modal-host/index.js'), /kicker: look && opts\.kicker \? String\(opts\.kicker\) : ''/)
  assert.match(read('pages/play/components/tools-sheet/index.js'), /modal\.show\(\{ kicker: '暂停', title: '回到主题列表？'/)
})

test('提示:是原型 hintPop —— proto-pop(k=提示, t=站名, 回去答题),行是 .hl__row 卡,处理函数不变', () => {
  const w = read('pages/play/play-help.wxml')
  assert.match(w, /<proto-pop show="\{\{helpPanel\.show\}\}" look="\{\{lookClass\}\}" kicker="提示" title="\{\{game\.title\}\}" acts="\{\{\[\{ text: '回去答题', value: 1 \}\]\}\}"[^>]*bind:action="closeHelpPanel" bind:close="closeHelpPanel">/)
  const blk = w.slice(w.indexOf('<proto-pop'), w.indexOf('</proto-pop>'))
  for (const h of ['tapHelpRow', 'tapHintChargeOrb', 'cancelHintCharge', 'toggleHelpReceipt', 'tapHelpSkip', 'reportStageIssue']) assert.ok(blk.includes('bindtap="' + h + '"'), h)
  for (const c of ['跳过这一站', '这一站有问题', "'已解锁'", '不想花分？点六下给它充能，也能解锁下一条。']) assert.ok(blk.includes(c), c)
  const css = read('pages/play/play-help.wxss')
  assert.match(css, /\.hl__row \{ padding: 23rpx 27rpx; border-radius: 35rpx; background: rgba\(127,127,127,\.12\);/)
  assert.match(css, /\.hl__row\.is-off \{ opacity: \.55; \}/)
  assert.doesNotMatch(w, /wx:if="\{\{helpPanel\.show/, '旧居中提示面板已退场,不留两套')
  assert.match(blk, /aria-label="取消充能" hover-class=/)
})
