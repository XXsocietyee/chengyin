const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const ROOT = path.resolve(__dirname, '../..')
const src = fs.readFileSync(path.join(ROOT, 'subpackageMember/components/cy/profile/index.js'), 'utf8')

// WXML 的文本插值把 null 原样打印成字面「null」。metricNumber() 缺值就返回 null,
// 所以凡是「metricNumber 的结果直接进 setData、又在 wxml 里裸插值」的字段,都必须有具体值兜底。
// 2026-09-18 UI-04 用户拍板:兜底值从「—」改成 0(数字统计没取到就显示 0)。
// 2026-12-04:#46(bc8da555)移除「好友」栏后 friendNum 不再展示也不再 setData(U4 死字段),只剩关注/粉丝。
test('关注/粉丝两个计数缺字段时兜底成 0,不许把 null 打到屏幕上', () => {
  ;['followNum', 'fansNum'].forEach((key) => {
    const re = new RegExp(`${key}:\\s*${key}\\s*==\\s*null\\s*\\?\\s*0\\s*:\\s*${key}`)
    assert.match(src, re, `${key} 缺保底 —— 接口不返这个字段时屏幕上会出现字面 null`)
  })
  assert.doesNotMatch(src, /friendNum:/, '好友栏已按 #46 移除,friendNum 不得再写进 data')
})

test('兜底只在展示层:ready/error 判定仍用数值原值,不能被兜底值污染', () => {
  assert.match(src, /var userSignals = \[followNum, fansNum, topicNum, activityNum, likeNum\]/,
    '信号数组必须用 metricNumber 的原值；换成打过保底的字符串会让 error 态永远判不出来')
  assert.match(src, /userSourceReady = userSignals\.every\(function \(value\) \{ return value != null; \}\)/)
})

test('metricNumber 的契约没变:缺值返回 null(这正是要兜底的原因)', () => {
  assert.match(src, /function metricNumber\(value\) \{\s*if \(value === null \|\| value === undefined \|\| value === ''\) return null;/)
})

test('他人主页获赞和粉丝缺字段显示「—」,不把省略写成 0', () => {
  const wxml = fs.readFileSync(path.join(ROOT, 'subpackageMember/components/cy/profile/index.wxml'), 'utf8')
  assert.match(wxml, /num\.n\(userInfo\.likeNum\)/)
  assert.match(wxml, /num\.n\(userInfo\.fansNum\)/)
  assert.doesNotMatch(wxml, /userInfo\.likeNum \|\| 0/)
  assert.doesNotMatch(wxml, /userInfo\.fansNum \|\| 0/)
})
