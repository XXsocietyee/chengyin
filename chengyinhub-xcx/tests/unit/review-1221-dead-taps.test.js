'use strict'
// review-1221 flow:P0-2 章末「轻点 · 去下一站 / 下一章」点了走不下去不再静默;P0-3 失败 / 超时且不能重试的玩法不再只剩「关闭」
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const test = require('node:test')
const ROOT = path.join(__dirname, '../..')

function loadBlocked() {
  const calls = { toast: [], modal: [] }
  const toastPath = require.resolve(path.join(ROOT, 'utils/toast.js'))
  const modalPath = require.resolve(path.join(ROOT, 'utils/modal.js'))
  const file = require.resolve(path.join(ROOT, 'pages/play/utils/story-next-blocked.js'))
  require.cache[toastPath] = { id: toastPath, filename: toastPath, loaded: true, exports: (t) => calls.toast.push(t) }
  require.cache[modalPath] = { id: modalPath, filename: modalPath, loaded: true, exports: { show: (o) => calls.modal.push(o) } }
  delete require.cache[file]
  const mod = require(file)
  delete require.cache[toastPath]; delete require.cache[modalPath]; delete require.cache[file]
  return { mod, calls }
}

test('P0-2:章节结束写失败 —— 把背包里记下的原因在故事流也说出来;没有原因(上一条未确认 / 主题已结束,那边已 toast)不重复', () => {
  const { mod, calls } = loadBlocked()
  assert.equal(mod.storyNextBlocked({ data: { themeBagError: '操作结果未确认，点击重试' } }, false), '操作结果未确认，点击重试')
  assert.deepEqual(calls.toast, ['操作结果未确认，点击重试'])
  assert.equal(mod.storyNextBlocked({ data: { themeBagError: '' } }, false), '')
  assert.equal(calls.toast.length, 1); assert.equal(calls.modal.length, 0)
})

test('P0-2:写上了但没有下一站 —— 说明原因(暂停 / 只等核销 / 未开放)并给「回到地图」;整条路线走完不弹', () => {
  const { mod, calls } = loadBlocked()
  let closed = 0
  const page = (nodes, extra) => Object.assign({ data: Object.assign({ nodes, fmNodes: [{ lat: 31.2, lng: 121.4 }] }, extra), closeChapterFull() { closed += 1 } })
  assert.match(mod.storyNextBlocked(page([{ done: true }, { done: false, paused: true }]), true), /暂时停用/)
  assert.match(mod.storyNextBlocked(page([{ done: false, gameDone: true }, { done: false, paused: true }]), true), /只等核销/)
  assert.match(mod.storyNextBlocked(page([{ done: false }]), true), /还没开放/)
  assert.equal(calls.modal.length, 3)
  assert.equal(calls.modal[2].title, '下一站还没开放'); assert.equal(calls.modal[2].confirmText, '回到地图')
  const p = page([{ done: false }]); mod.storyNextBlocked(p, true); calls.modal[3].success({ confirm: true }); assert.equal(closed, 1, '回到地图 = 收起故事流')
  calls.modal[3].success({ confirm: false }); assert.equal(closed, 1, '留在这里不动')
  mod.storyNextBlocked(page([{ done: false }], { fmNodes: [{}] }), true); assert.deepEqual([calls.modal[4].confirmText, calls.modal[4].showCancel, calls.modal[4].success], ['留在这里', false, undefined], '站没坐标，没有地图可回')
  assert.equal(mod.storyNextBlocked(page([{ done: true }], { allDone: true }), true), '', '走完交给完成流程')
  assert.equal(mod.storyNextBlocked(Object.assign(page([{ done: false }]), { _playDisposed: true }), true), '', '页面已销毁不弹')
})

test('P0-2:章末续读只在请求仍是当前这一次时提示(旧回包 / 换章 / 换号照旧静默);index.js 只改原有一行', () => {
  const js = fs.readFileSync(path.join(ROOT, 'pages/play/index.js'), 'utf8')
  assert.match(js, /return Promise\.resolve\(this\._endThemeChapter\(\)\)\.then\(ok => \{\n {8}done\(\); if \(\(!ok \|\| !node\) && this\._chapterContinueIntent === context && this\._isPlayAccountCurrent\(\) && this\.data\.chapter === context\.chapter\) require\('\.\/utils\/story-next-blocked\.js'\)\.storyNextBlocked\(this, ok\);/)
})

test('P0-3:队伍局失败 / 超时、自己不能重试 —— 说清楚由队长重开;能重试 / 单人局不加这句', () => {
  const { pickPlayKit } = require(path.join(ROOT, 'pages/play/utils/playkit-view.js'))
  const now = new Date('2026-12-21T12:00:00+08:00')
  for (const status of ['FAILED', 'EXPIRED']) {
    const member = pickPlayKit({ sessionId: 1, version: 3, status, ownerType: 2, canRetry: false, playKit: { qa: { mode: 'PICK', title: '题' } } }, now)
    assert.equal(member.terminal, true); assert.match(member.retryWho, /队长重新开始/)
    const leader = pickPlayKit({ sessionId: 1, version: 3, status, ownerType: 2, canRetry: true, playKit: { qa: { mode: 'PICK', title: '题' } } }, now)
    assert.equal(leader.retryWho, '')
    const solo = pickPlayKit({ sessionId: 1, version: 3, status, ownerType: 1, canRetry: true, playKit: { qa: { mode: 'PICK', title: '题' } } }, now)
    assert.equal(solo.retryWho, '')
  }
  assert.match(fs.readFileSync(path.join(ROOT, 'pages/playkit/components/playkit/index.wxml'), 'utf8'),
    /<text wx:if="\{\{kit\.retryWho\}\}">\{\{kit\.retryWho\}\}<\/text>\n\s*<cy-btn wx:if="\{\{kit\.canRetry === true\}\}"/)
})
