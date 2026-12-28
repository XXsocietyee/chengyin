'use strict'
// 下一站那样东西的图：地址从公共清单来，名字要和 tools/run-assets/pet-props/pic 里传上去的一样
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path')
const X = path.join(__dirname, '../../..'), { propPic } = require(path.join(X, 'pages/play/utils/dice-pet.js')), { create } = require(path.join(X, 'pages/play/utils/dice-pet.js'))
const PLAY = path.join(X, 'pages/playrun/components')

test('会动的用整张那一份，不会动的用原名', () => {
  assert.equal(propPic('b/', 'radio'), 'b/pic/o-radio-all.webp'); assert.equal(propPic('b/', 'camera'), 'b/pic/o-camera.webp')
})

function rig(base) {
  const d = { dice: { page: {}, pet: 'peng', look: 'paper' }, nextNode: { nodeId: 9001, chapterId: 1 }, chapter: { id: 1 }, flowCompass: { state: 'far', needle: 0 }, walkPill: {} }, page = { data: d, setData() {} }
  const [pets, things, ink, art] = [require(path.join(PLAY, 'run-pet/pets.js')), require(path.join(PLAY, 'run-pet-mode/lines.js')), {}, { ...require(path.join(X, 'pages/playrun/skins/assets-manifest.js')), PROP_BASE: base }]
  return { d, pet: create(page, (p) => Object.assign(d.dice, p), Promise.resolve({ pets, things, ink, art })), run: { sessionId: 's', road: { now: 1 }, deeds: [], leg: { stop: 1, thing: 'radio' } } }
}
test('清单里有地址：卡片右边是这一站的收音机，念得出名字；这一段没有东西就收掉', async () => {
  const r = rig('https://x/g/'); await null; await null; r.pet.run(r.run); await new Promise((f) => setTimeout(f, 560))   // 换站后半秒才换上
  assert.equal(r.d.dice.at, 9001); assert.equal(r.d.dice.obj, 'https://x/g/pic/o-radio-all.webp'); assert.equal(r.d.dice.what, '收音机'); assert.match(r.d.dice.room, /padding-right:104px/)
  r.pet.run({ ...r.run, leg: null }); assert.equal(r.d.dice.at, 0); r.pet.free()
})
test('清单里没有地址：不放图、不留位置；宠物模式也不给空地址，让它用自己的', async () => {
  const r = rig(undefined); r.pet.run(r.run); await new Promise((f) => setTimeout(f, 5)); assert.ok(!r.d.dice.at); assert.ok(!r.d.dice.obj); assert.ok(!('art' in r.d.dice.page.petMode)); r.pet.free()
})
