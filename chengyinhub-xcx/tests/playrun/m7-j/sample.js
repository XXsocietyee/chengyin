'use strict'
// 样例只用《最后一件失物》。run 按合同的样子，只留用得到的字段
const SAID = { text: '抱上录音机，给她送过河去', fs: 26, lines: ['抱上录音机，', '给她送过河去'], dwell: '113112431199', after: ['你把录音机抱在怀里，沿着河走。', '桥上的灯一盏一盏亮着。'] }
const SIDE = { text: '在墨点旁边写上「阿蓬」', fs: 26, lines: ['在墨点旁边写上「阿蓬」'], dwell: '1112229111', after: ['它把纸条看了三遍，然后坐得端端正正。'] }
const die = (kind, n, need, total, ok) => ({ kind, n, need, total, ok, lucky: false, final: true })
const makeRun = (more) => Object.assign({
  enabled: true, sessionId: '9000001', phase: 'DONE',
  answers: [{ stop: 7, nodeId: '9007', kind: 'spell', misses: 3, clean: false }, { stop: 8, nodeId: '9008', kind: 'story', misses: 0, clean: true }],
  echo: [{ stop: 0, text: SIDE.text, after: SIDE.after }, { stop: 8, text: SAID.text, after: SAID.after }],
  side: { title: '纸条上的规矩', lines: ['纸条是上一任看店的人留的。'], done: true, gift: '', misses: 2, clean: false },
  start: die('start', 12, 11, 12, true), mid: die('mid', 14, 16, 20, true), end: die('end', 16, 22, 23, true),
  ending: { version: 'whole', endingId: 'e1', replace: false, lines: ['后来那间屋子改成了早餐铺。窗台上留着一台录音机，每天七点五十，有人在里面说一句：「听得见。」'] },
}, more)
const store = () => { const m = new Map(), log = []; return { m, log, getStorageSync: (k) => { log.push('读 ' + k); return m.has(k) ? JSON.parse(m.get(k)) : '' }, setStorageSync: (k, v) => { log.push('写 ' + k); m.set(k, JSON.stringify(v)) } } }
module.exports = { SAID, SIDE, makeRun, store }
