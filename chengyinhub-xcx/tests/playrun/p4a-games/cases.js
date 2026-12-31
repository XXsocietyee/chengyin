'use strict'
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { pickPlayKit } = require('../../../pages/play/utils/playkit-view')
const root = path.resolve(__dirname, '../../..')
const rows = labels => labels.map((label, i) => ({ id: 'c' + i, key: 'c' + i, label }))
const options = rows(['蓝色', '白色', '橙色'])
const photo = { title: '拍下蓝色的物品', shotNote: '让物品完整入镜', maxTries: 3 }
const steps = { todaySteps: 1850, goal: 3000 }
const segments = {
  mixer: ['mixer', { title: '哪一轨消失了？', captionBefore: '风声、钟声、雨声', captionAfter: '风声、雨声', tracks: rows(['风声', '钟声', '雨声']), maxTries: 3 }],
  note: ['note', { title: '留下一个颜色', prompt: '写下你看到的颜色', presets: ['蓝色', '白色'] }],
  objectcard: ['photoCheck', { ...photo, mode: 'CARD' }],
  photocheck: ['photoCheck', { ...photo, mode: 'RECORD' }],
  predict: ['predict', { question: '哪种颜色会胜出？', options, closeAtHour: 18, revealHour: 20, revealDays: 0 }],
  pricepair: ['pricePair', { title: '哪一张是时钟？', items: [{ id: 'a', name: '礼物', imageUrl: '/images/cards/gift.svg' }, { id: 'b', name: '时钟', imageUrl: '/images/cards/clock.svg' }], maxTries: 3 }],
  profile: ['profile', { title: '选出你的颜色', questions: [{ key: 'color', label: '喜欢什么颜色？', kind: 'pick', options }] }],
  qa: ['qa', { mode: 'TYPE', title: '蓝色和黄色调出什么颜色？', maxTries: 3 }],
  quiethold: ['quietHold', { kicker: '保持安静', seconds: 8 }],
  random: ['random', { deckName: '抽一张色卡', drawCount: 1, drawn: [] }],
  reaction: ['reaction', { kicker: '变绿就点', rounds: 3, goalMs: 350 }],
  scan: ['scan', { title: '扫描色卡上的码', kind: 'TEXT' }],
  shout: ['shout', { kicker: '一起喊出颜色', seconds: 5 }],
  sort: ['sort', { prompt: '按从早到晚排序', items: rows(['中午', '夜晚', '清晨']), maxTries: 3 }],
  steps: ['steps', steps],
  stopwatch: ['stopwatch', { kicker: '在五秒时停下', targetSeconds: 5, toleranceMs: 300, tries: 3 }],
  streetseq: ['streetSeq', { prompt: '依次向左、向前、向右', mode: 'heading', length: 3, directions: 4, holdSeconds: 1, sensorFallback: 'tap' }],
  testimony: ['testimony', { prompt: '找出与色卡矛盾的话', statements: [{ id: 's1', text: '只有白色。' }, { id: 's2', text: '我看到了蓝色。' }], evidence: [{ id: 'e1', label: '白色卡片', owned: true }, { id: 'e2', label: '蓝色卡片', owned: true }], credibility: 3, credibilityMax: 3 }],
  timewindow: ['timeWindow', { title: '午后开放', openFrom: '14:00', openTo: '18:00' }],
  typein: ['typeIn', { title: '照着输入颜色', target: '蓝色', seconds: 20, tries: 3 }],
  walk: ['steps', steps],
}
const names = Object.keys(segments)
assert.deepEqual(names, fs.readdirSync(path.join(root, 'pages/playkit/components')).sort()
  .filter(n => n >= 'playkit-mixer' && n <= 'playkit-walk').map(n => n.slice(8)))

function props(name, patch = {}, sessionId = 700) {
  const [key, seg] = segments[name]
  const inline = name === 'steps'
  const kit = pickPlayKit({ sessionId, version: 1, present: inline ? 'inline' : 'fullscreen', playKit: { [key]: { ...seg, ...patch } } }, new Date('2026-12-31T04:00:00Z'))
  assert.ok(kit?.type, name)
  return { show: true, modern: true, dice: true, inline, kit }
}
module.exports = { names, root, props, segments }
