'use strict'
// 宠物挖到的零件进背包：拿合同自带的假服务器走一遍，回来的和合同样例一样。
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path')
const { find, boot } = require('../e2e/contract.js')
const DIR = find(), SAMPLES = require(path.join(DIR, 'samples.json'))

/** 开好局、分好点，停在第 1 站。topicId=9 配了宠物模式 */
function open(topicId) {
  const call = boot(DIR), at = (op, p) => call('me', op === 'state' ? 'GET' : 'POST', '/api/play/check/run/' + op, Object.assign({ topicId }, p)), dev = (op, p) => call('me', 'GET', '/dev/' + op, Object.assign({ topicId }, p))
  dev('dice', { n: '15' }); at('start', { pet: 'peng' }); at('points', { hp: '4', sta: '9', luck: '2' })
  return { at, stop: (clean) => dev('stop', { kind: 'choice', clean }), call }
}

test('挖到零件：服务器说是哪件就是哪件，重发一份不多，走过去以后重发也不报错', () => {
  const g = open('9'), before = g.at('state').data, got = g.at('take', { stop: '1', id: 'coin', name: '金子', img: 'x.png' })
  assert.deepEqual(got.data, SAMPLES['挖到零件'])
  assert.deepEqual(got.data.stat, before.stat)
  assert.deepEqual(got.data.log, before.log)
  assert.deepEqual(g.at('take', { stop: '1' }).data, got.data)
  g.stop('0')
  assert.deepEqual(g.at('take', { stop: '1' }).data, g.at('state').data)
})

test('零件丢不掉、用不了，和同一站别的东西分开认', () => {
  const g = open('9'); g.at('take', { stop: '1' }); g.stop('1')
  for (const what of ['use', 'drop']) assert.equal(g.at('item', { do: what, stop: '1', from: 'part' }).errorCode, 'DR_ORDER')
  assert.deepEqual(g.at('item', { do: 'drop', stop: '1' }).data.items.map((i) => i.id), ['stamp'])
})

test('背包满了先等着，腾出一格再装', () => {
  const g = open('9'); g.at('take', { stop: '1' }); g.stop('1'); g.at('ask', { stop: '2', i: '1' }); g.stop('1'); g.at('take', { stop: '3' }); g.stop('1'); g.stop('0')
  const full = g.at('take', { stop: '5' }).data, last = (r) => r.data.items[r.data.items.length - 1]
  assert.deepEqual(full, SAMPLES['背包满进待领取'])
  assert.equal(full.items.filter((i) => i.in === 'bag').length, 6)
  assert.equal(g.at('item', { do: 'take', stop: '5', from: 'part' }).errorCode, 'DR_BAG_FULL')
  g.at('item', { do: 'drop', stop: '1' })
  const put = last(g.at('item', { do: 'take', stop: '5', from: 'part' }))
  assert.ok(put.part && put.in === 'bag' && !('pending' in put))
})

test('别的站、没配零件的站、安静的站、没配宠物模式的主题、别人的局都不收', () => {
  const g = open('9'), no = (stop, code) => assert.equal(g.at('take', { stop }).errorCode, code)
  no('3', 'DR_ORDER'); no('99', 'DR_BAD_REQUEST'); no(undefined, 'DR_BAD_REQUEST'); g.stop('0'); no('1', 'DR_ORDER'); no('2', 'DR_BAD_REQUEST'); g.stop('0'); g.stop('0'); no('4', 'DR_BAD_REQUEST')
  const id = g.at('state').data.sessionId
  assert.equal(g.call('other', 'POST', '/api/play/check/run/take', { topicId: '9', stop: '4', sessionId: id }).errorCode, 'DR_NOT_YOURS')
  assert.equal(open('1').at('take', { stop: '1' }).errorCode, 'DR_BAD_REQUEST')
  assert.equal(open('0').at('take', { stop: '1' }).errorCode, 'DR_OFF')
})
