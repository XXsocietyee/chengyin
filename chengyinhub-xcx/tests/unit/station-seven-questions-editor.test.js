'use strict'
/* 编辑页主线的七种题:备选的字、捋出来的词、多出来的、先后;打开不改再存,内容一个字不变。 */
const test = require('node:test')
const assert = require('node:assert/strict')
const cfg = require('../../pages/publish/utils/publish/advanced-game-config.js')
const pool = require('../../utils/letter-pool.js')
const questo = require('../../pages/publish/temp/questo-author.js')

const get = (o, path) => path.split('.').reduce((v, k) => (v == null ? v : v[k]), o)
function page(advanced) {
  const p = Object.assign({ data: { advanced, r5Editor: {} } }, questo.methods)
  p.setData = (patch) => Object.keys(patch).forEach((path) => {
    const keys = path.split('.'), last = keys.pop()
    keys.reduce((o, k) => (o[k] = o[k] || {}), p.data)[last] = patch[path]
  })
  p._setFormState = (patch) => { p.setData(patch); p._syncQuesto() }
  return p
}
const typing = (value) => ({ detail: { value }, currentTarget: { dataset: {} } })
/** 编辑页里保存走的那两步 */
const save = (advanced, raw) => cfg.serializeChanges(questo.beforeSave(advanced), raw)

const OLD = {
  选择: { qa: { enabled: true, mode: 'PICK', title: '它去了哪儿？', options: [{ id: 'b', label: '还在路上', fb: '再想想。' }, { id: 'a', label: '回家了', correct: true, mine: 1 }] } },
  选图: { qa: { enabled: true, mode: 'PICK', title: '哪一张？', options: ['a', 'b'].map((id, i) => ({ id, label: id, img: 'https://x.test/' + id + '.jpg', alt: id, correct: !i })) } },
  选字键盘: { hangman: { enabled: true, answer: '回家', aliases: ['返家'] } },
  选字备选: { hangman: { enabled: true, answer: '回家', inputMode: 'pool', pool: ['家', '走', '回'], poolShuffle: false } },
  排序: { sort: { enabled: true, prompt: '哪件在前？', items: [{ id: 'b', label: '灯亮了' }, { id: 'a', label: '门铃响了' }], answerOrder: ['a', 'b'] } },
  连线: { match: { enabled: true, prompt: '谁的？', left: [{ id: 'l1', label: '钥匙' }, { id: 'l2', label: '车票' }], right: [{ id: 'r2', label: '孩子' }, { id: 'r1', label: '老周' }], pairs: [['l1', 'r1'], ['l2', 'r2']] } },
  分类: { classify: { enabled: true, prompt: '分开放。', bins: [{ id: 'x', label: '见过' }, { id: 'y', label: '没见过' }], items: [{ id: '1', label: '星' }, { id: '2', label: '信' }], answer: { 2: 'y', 1: 'x' } } },
  剧情选择: { branch: { enabled: true, startStepId: 's', steps: [{ id: 's', body: '它停下来。', options: [{ id: 'o', label: '跟上去', nextStepId: 'e' }] }, { id: 'e', body: '到了。', terminal: true }] } },
}
for (const name of Object.keys(OLD)) {
  test('打开不改再存,一个字不变:' + name, () => {
    const raw = JSON.stringify(Object.assign({ schemaVersion: 1, later: { keep: 1 } }, OLD[name], { hintLadder: [{ level: 1, type: 'TEXT', payload: '看看门口' }] }))
    const p = page(cfg.parse(raw).value)
    p._syncQuesto()
    assert.equal(save(p.data.advanced, raw), raw)
  })
}

test('旧排序和连线的答案不照录入顺序时,改题目不会换掉答案', () => {
  const raw = JSON.stringify(Object.assign({ schemaVersion: 1 }, OLD.排序, OLD.连线))
  const m = cfg.parse(raw).value
  assert.deepEqual(m.sort.items.map((x) => x.id), ['a', 'b'], '画面从上到下就是答案')
  m.sort.prompt = '先后？'
  const out = JSON.parse(save(m, raw))
  assert.deepEqual(out.sort.answerOrder, ['a', 'b'])
  assert.deepEqual(out.match.pairs, [['l1', 'r1'], ['l2', 'r2']])
})

test('备选的字:补齐答案要的字,重复的字留够份数', () => {
  assert.deepEqual(pool.poolOf({ answer: '天天' }, '天 地'), ['天', '地', '天'])
  assert.deepEqual(pool.poolOf({ answer: '回家', format: ['回', '_'] }, '走'), ['走', '家'], '写好的格子不用备')
  assert.equal(pool.thin({ answer: '回家', pool: ['回', '家', '走'] }), 4)
  assert.equal(pool.thin({ answer: '回家', pool: ['回', '家', '走', '开'] }), 0)
})

test('新写选字题带上备选的字;边打边换不攒下半截的字,自己加的干扰字留着', () => {
  const p = page({ hangman: { enabled: true } })
  for (const t of ['h', 'hui', '回', '回家']) p.qzHangmanAnswer(typing(t))
  assert.equal(p.data.advanced.hangman.inputMode, 'pool')
  assert.deepEqual(p.data.advanced.hangman.pool, ['回', '家'])
  assert.equal(p.data.qzPoolThin, 4)
  p.qzHangmanPool(typing('回 家 走 开'))
  p.qzHangmanPoolBlur()
  assert.equal(p.data.qzPoolText, '回 家 走 开')
  p.qzHangmanAnswer(typing('回来'))
  assert.deepEqual(p.data.advanced.hangman.pool, ['回', '来', '走', '开'])
})

test('打字时不改输入框,离开才整理;清空就是键盘作答', () => {
  const p = page({ hangman: { enabled: true, answer: '回家', inputMode: 'pool', pool: ['回', '家'] } })
  p._syncQuesto()
  p.qzHangmanPool(typing('回家走，'))
  assert.equal(p.data.qzPoolText, '回 家')
  p.qzHangmanPoolBlur()
  assert.equal(p.data.qzPoolText, '回 家 走')
  p.qzHangmanPool(typing(' '))
  assert.equal('pool' in p.data.advanced.hangman, false)
  assert.equal('inputMode' in p.data.advanced.hangman, false)
})

test('旧的键盘题改答案还是键盘题', () => {
  const p = page(cfg.parse(JSON.stringify(Object.assign({ schemaVersion: 1 }, OLD.选字键盘))).value)
  p.qzHangmanAnswer(typing('回来'))
  assert.equal('inputMode' in p.data.advanced.hangman, false)
  assert.equal('pool' in p.data.advanced.hangman, false)
})

test('捋出来的词最多 6 个字,空着不写', () => {
  const m = cfg.parse(JSON.stringify(Object.assign({ schemaVersion: 1 }, OLD.排序))).value
  m.sort.word = ' 等她来 '
  assert.equal(JSON.parse(cfg.serialize(m)).sort.word, '等她来')
  m.sort.word = ' '
  assert.equal('word' in JSON.parse(cfg.serialize(m)).sort, false)
  m.sort.word = '一二三四五六七'
  assert.match(cfg.validate(m), /最多 6 个字/)
})

test('连线多出来的:存进 extra,不进答案,右边一共最多 7 条', () => {
  const m = cfg.parse(JSON.stringify(Object.assign({ schemaVersion: 1 }, OLD.连线))).value
  m.match.extra = [{ id: 'e1', label: '送报的' }]
  const out = JSON.parse(cfg.serialize(m)).match
  assert.deepEqual(out.extra, [{ id: 'e1', label: '送报的' }])
  assert.deepEqual(out.pairs, [['l1', 'r1'], ['l2', 'r2']])
  m.match.extra = Array.from({ length: 6 }, (_, i) => ({ id: 'e' + i, label: '多' + i }))
  assert.match(cfg.validate(m), /最多 7 条/)
  m.match.extra = []
  assert.equal('extra' in JSON.parse(cfg.serialize(m)).match, false)
})

test('选择题最多 6 个,带证据表 12 个,开了指认结案 4 个', () => {
  const m = cfg.parse(JSON.stringify(Object.assign({ schemaVersion: 1 }, OLD.选择))).value
  m.qa.options = Array.from({ length: 12 }, (_, i) => ({ id: 'o' + i, label: '第' + i, fb: '', correct: !i }))
  assert.match(cfg.validate(m), /2 至 6 个/)
  m.accusation = { enabled: true }
  assert.match(cfg.validate(m), /2 至 4 个/)
  delete m.accusation
  m.qa.table = { columns: [], rows: [] }
  assert.equal(cfg.validate(m) || '', '')
  m.qa.options.push({ id: 'o12', label: '多一个', fb: '', correct: false })
  assert.match(cfg.validate(m), /2 至 12 个/)
})

test('往前一位:选项、连线两边一起、剧情某一段的选项都换得动,第一个不动', () => {
  const src = require('node:fs').readFileSync(require('node:path').join(__dirname, '../../pages/publish/temp/index.js'), 'utf8')
  const method = (name) => new Function('return function ' + new RegExp('\\n  ' + name + ': function (\\([\\s\\S]*?\\n  \\}),').exec(src)[1])()
  const advanced = { match: { left: [1, 2, 3], right: ['a', 'b', 'c'] }, branch: { steps: [{}, { options: ['x', 'y'] }] } }
  const page = { data: { advanced }, _advancedList: method('_advancedList'), moveRowUp: method('moveRowUp'), patch: null, _setFormState(p) { this.patch = p } }
  const up = (path, index) => { page.patch = null; page.moveRowUp({ currentTarget: { dataset: { path, index } } }); return page.patch }
  assert.deepEqual(up('match.left', 2), { advancedConfigError: '', 'advanced.match.left': [1, 3, 2], 'advanced.match.right': ['a', 'c', 'b'] })
  assert.deepEqual(up('branch.steps[1].options', 1), { advancedConfigError: '', 'advanced.branch.steps[1].options': ['y', 'x'] })
  assert.equal(up('match.left', 0), null)
})

test('选字的题干:写了才存,清掉就没有这个键;选项回话到 300 字', () => {
  const raw = JSON.stringify(Object.assign({ schemaVersion: 1 }, OLD.选字备选))
  const m = cfg.parse(raw).value
  m.hangman.prompt = '捡到的地方？'
  const out = save(m, raw)
  assert.equal(JSON.parse(out).hangman.prompt, '捡到的地方？')
  const again = cfg.parse(out).value
  again.hangman.prompt = ''
  assert.deepEqual(JSON.parse(save(again, out)).hangman, OLD.选字备选.hangman)
  const q = cfg.parse(JSON.stringify(Object.assign({ schemaVersion: 1 }, OLD.选择))).value
  q.qa.options[0].fb = '字'.repeat(300)
  assert.equal(cfg.validate(q) || '', '')
  q.qa.options[0].fb += '字'
  assert.match(cfg.validate(q), /300/)
})

const catalog = require('../../pages/publish/utils/publish/node-game-catalog.js')
const support = require('../../pages/publish/utils/publish/gameplay-support-matrix.js')
const r5 = require('../../pages/publish/temp/r5-editor.js')
const supportTable = require('./fixtures/gameplay-support-matrix.json').data

test('剧情选择在「问答」里选得到,写过成功反馈的题也能换过来', () => {
  const rows = catalog.PICKER_GROUPS.find((g) => g.title === '问答').items
  assert.equal(rows.find((x) => x.gameKey === 'branch').label, '剧情选择')
  const qa = catalog.applyToConfig(cfg.defaultConfig(), 'qaPick')
  qa.outcomeRules = { version: 1, pass: { reply: '对' }, fail: {} }
  const item = r5.view(qa, 0, supportTable, {}).gameGroups.find((g) => g.title === '问答').items.find((x) => x.pickKey === 'branch')
  assert.equal(item.reason, '')
  assert.equal(catalog.applyToConfig(qa, 'branch').outcomeRules, undefined)
})

test('新选剧情选择:第一段带两个选项,没写完有话说,写完能存、再打开一样', () => {
  const m = catalog.applyToConfig(cfg.defaultConfig(), 'branch')
  assert.equal(m.branch.steps.length, 1)
  assert.equal(m.branch.steps[0].options.length, 2)
  assert.equal(cfg.validate(m), '剧情的每个选项都要写字，并选好去哪一段')
  Object.assign(m.branch.steps[0], { title: '还有十分钟', body: '你打算怎么办？' })
  m.branch.steps[0].options.forEach((x, i) => Object.assign(x, { label: '办法' + i, nextStepId: 'e' }))
  m.branch.steps.push({ id: 'e', title: '到了', body: '门开着。', terminal: true, outcomeCode: 'e', outcomeLabel: '完成节点', options: [] })
  assert.equal(cfg.validate(m), '')
  const saved = cfg.serialize(m)
  assert.deepEqual(cfg.parse(saved).value.branch, m.branch)
  assert.deepEqual(catalog.applyToConfig(m, 'branch').branch, m.branch)
})

test('老的剧情选择:打开再存一字不变,不列配置原文,不列用不了的结果反馈', () => {
  const old = { schemaVersion: 1, branch: { enabled: true, startStepId: 's', note: 'keep', steps: [{ id: 's', title: '门口', body: '它停下来。', terminal: false, options: [{ id: 'o', label: '跟上去', nextStepId: 'e', score: 2, opaque: [1] }] }, { id: 'e', title: '到了', body: '到了。', terminal: true, outcomeCode: 'END', outcomeLabel: '到了' }] } }
  const json = JSON.stringify(old), model = cfg.parse(json).value
  assert.equal(cfg.serializeChanges(model, json), json)
  const v = r5.view(model, 0, supportTable, {})
  assert.deepEqual(v.legacyRows, [])
  assert.deepEqual(v.afterRows, [])
})

test('没有分支能力的作者:列表里没有剧情选择', () => {
  const listed = (noBranch) => r5.view(cfg.defaultConfig(), 0, supportTable, {}, '全部', noBranch).gameGroups.some((g) => g.items.some((x) => x.pickKey === 'branch'))
  assert.equal(listed(false), true)
  assert.equal(listed(true), false)
})

test('剧情选择和扣费、限次互相挡住,任务站里也选不了', () => {
  const ALONE = '剧情选择不能和扣费、奖励、限次一起用'
  const reason = (config, ctx) => support.choice(supportTable, 'branch', support.pickAs(config, ctx), ctx)
  const paid = Object.assign(cfg.defaultConfig(), { interactionRules: { hpCost: 1 } })
  assert.equal(reason(paid, {}), ALONE)
  assert.match(reason(cfg.defaultConfig(), { settled: true }), /确认不了，请换一种玩法/)
  assert.equal(reason(cfg.defaultConfig(), {}), '')
  const story = catalog.applyToConfig(cfg.defaultConfig(), 'branch')
  for (const key of ['cost', 'reward', 'clue', 'uses']) assert.equal(support.toolPolicy(supportTable, 'branch', key, story, {}), ALONE, key)
  const row = { validationMethod: 0, advancedConfigJson: Object.assign({}, story, { interactionRules: { hpCost: 1 } }) }
  assert.notEqual(support.validate(supportTable, row), '')
})

test('选择题的「每个结果单独回复」只列写过的', () => {
  const m = catalog.applyToConfig(cfg.defaultConfig(), 'qaPick')
  assert.equal(r5.view(m, 0, supportTable, {}).optionAfterRows.length, 0)
  m.qa.options[1].after = { reply: '换一句' }
  assert.deepEqual(r5.view(m, 0, supportTable, {}).optionAfterRows.map((x) => x.path), ['qa.options.1.after'])
})
