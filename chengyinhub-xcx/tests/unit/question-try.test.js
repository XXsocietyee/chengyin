/* 编辑页试玩用玩家那套题面:造题、判题、逐项判、外壳的进出和退回。样例是《最后一件失物》。 */
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ROOT = path.join(__dirname, '../..')
const cfg = require('../../pages/publish/utils/publish/advanced-game-config.js')
const preview = require('../../pages/publish/utils/publish/advanced-game-preview.js')
const verdict = require('../../pages/publish/temp/preview-verdict.js')
const tryer = require('../../pages/publish/temp/question-try.js')
const contract = require('../../pages/playrun/components/q-shell/contract.js')
const skins = require('../../pages/playrun/skins/index.js')
const steps = require('../../pages/publishkit/components/q-try/steps.js')
const rules = require('../../../contract/dice-run/rules.js')

const rows = (p, list) => list.map((label, i) => ({ id: p + (i + 1), label }))
const SEG = {
  choice: { qa: { mode: 'PICK', title: '伞是谁的？', options: [{ id: 'a', label: '老人的', fb: '伞柄上刻着他的姓。', correct: true }, { id: 'b', label: '店主的', fb: '', correct: false }] } },
  image: { qa: { mode: 'PICK', title: '哪一把是他丢的？', options: [{ id: 'a', label: '黑伞', img: '/images/a.png', correct: false }, { id: 'b', label: '蓝伞', img: '/images/b.png', correct: true }] } },
  spell: { hangman: { prompt: '牌子上少了两个字', answer: '老渡口', format: ['老', '_', '_'], inputMode: 'pool', pool: ['渡', '口', '桥', '岸'] } },
  order: { sort: { prompt: '伞走过的路', items: rows('s', ['车站', '茶馆', '渡口']), answerOrder: ['s1', 's2', 's3'], word: '回家' } },
  match: { match: { prompt: '谁丢了什么', left: rows('l', ['老人', '学生']), right: rows('r', ['伞', '书包']), extra: [{ id: 'x1', label: '钥匙' }], pairs: [['l1', 'r1'], ['l2', 'r2']] } },
  sorting: { classify: { prompt: '哪些能还回去', bins: rows('b', ['还', '留']), items: rows('i', ['伞', '信', '旧票']), answer: { i1: 'b1', i2: 'b1', i3: 'b2' } } },
  story: { branch: { startStepId: 'p1', steps: [{ id: 'p0', title: '不该看见', options: [] }, { id: 'p1', title: '他问你', body: '伞是你捡的吗？', options: [{ id: 'o1', label: '是我', nextStepId: 'p2' }, { id: 'o2', label: '不是', nextStepId: 'p3' }] },
    { id: 'p2', title: '他接过伞', body: '他把伞抱在怀里。', terminal: true, options: [] }, { id: 'p3', title: '他等着', body: '', options: [{ id: 'o3', label: '说实话', nextStepId: 'p2' }, { id: 'o4', label: '走开', nextStepId: 'p2' }] }] } },
}
const make = (kind) => {
  const c = cfg.defaultConfig()
  Object.keys(SEG[kind]).forEach((k) => { c[k] = Object.assign({ enabled: true }, JSON.parse(JSON.stringify(SEG[kind][k]))) })
  c.outcomeRules = Object.assign({}, c.outcomeRules, { pass: { reply: '找到了。' }, fail: { reply: '再看看伞柄。' } })
  return c
}
const RIGHT = { choice: ['submit', { mode: 'pick', index: 0, optionId: 'a' }], image: ['submit', { mode: 'pick', index: 1, optionId: 'b' }], spell: ['submit', { slots: { 1: '渡', 2: '口' } }], order: ['submit', { order: ['s1', 's2', 's3'] }], match: ['submit', { pairs: [['l2', 'r2'], ['l1', 'r1']] }], sorting: ['submit', { placement: { i1: 'b1', i2: 'b1', i3: 'b2' } }] }
const WRONG = { choice: ['submit', { mode: 'pick', index: 1, optionId: 'b' }], image: ['submit', { mode: 'pick', index: 0, optionId: 'a' }], spell: ['submit', { slots: { 1: '桥', 2: '口' } }], order: ['submit', { order: ['s2', 's1', 's3'] }], match: ['submit', { pairs: [['l1', 'x1'], ['l2', 'r2']] }], sorting: ['submit', { placement: { i1: 'b2', i2: 'b1', i3: 'b2' } }] }
const KINDS = Object.keys(SEG)

test('七种题造出来的 kit,玩家那边都认;选择题的样子跟主题走', () => {
  for (const look of ['paper', 'stardust', 'survival', 'cyber']) for (const kind of KINDS) {
    const kit = preview.buildPreviewKit(make(kind))
    assert.equal(contract.kindOf(kit, look), kind === 'choice' && ['stardust', 'survival'].includes(look) ? 'choice-dot' : kind, look + ' ' + kind)
  }
})

test('题面里没有答案:选字的候选字换过次序,排序和连线右边挪过,剧情从作者定的那一段开始', () => {
  const spell = preview.buildPreviewKit(make('spell'))
  assert.deepEqual(spell.slots.map((s) => s.ch), ['老', '', ''])
  assert.deepEqual(spell.pool.slice().sort(), ['渡', '口', '桥', '岸'].sort())
  assert.equal(spell.title, '牌子上少了两个字')
  assert.equal(preview.buildPreviewKit(make('match')).right.length, 3, '多出来的那条也在')
  const story = preview.buildPreviewKit(make('story'))
  assert.equal(story.stepId, 'p1')
  assert.deepEqual(story.options.map((o) => o.id), ['o1', 'o2'])
})

test('答对答错:话是刚填的那句,选项自己的话先说', () => {
  for (const kind of Object.keys(RIGHT)) {
    const c = make(kind), kit = preview.buildPreviewKit(c), data = contract.question(kit, 'paper', {})
    const no = verdict.next(c, kit, ...WRONG[kind]), r1 = contract.receipt(no, data, {})
    assert.deepEqual([r1.seq, r1.ok, r1.all, r1.text], [1, false, false, '再看看伞柄。'], kind + ' 错')
    const yes = verdict.next(c, no, ...RIGHT[kind]), r2 = contract.receipt(yes, data, {})
    assert.deepEqual([r2.seq, r2.all, r2.text], [2, true, kind === 'choice' ? '伞柄上刻着他的姓。' : '找到了。'], kind + ' 对')
  }
})

test('剧情选择一步一步走到头;不存在的选项不动', () => {
  const c = make('story')
  let kit = preview.buildPreviewKit(c)
  assert.equal(verdict.next(c, kit, 'choose', { optionId: 'nope' }), null)
  kit = verdict.next(c, kit, 'choose', { optionId: 'o2' })
  assert.deepEqual([kit.stepId, kit.ended, contract.kindOf(kit, 'paper')], ['p3', false, 'story'])
  kit = verdict.next(c, kit, 'choose', { optionId: 'o3' })
  assert.deepEqual([kit.stepId, kit.ended, kit.body], ['p2', true, '他把伞抱在怀里。'])
})

test('剧情走到只剩一个选项的段,还是新题面,点了能往下走', () => {
  const c = make('story')
  c.branch.steps[2].terminal = false
  c.branch.steps[2].options = [{ id: 'o5', label: '道别', nextStepId: 'p3' }]
  let kit = verdict.next(c, preview.buildPreviewKit(c), 'choose', { optionId: 'o1' })
  assert.deepEqual([kit.stepId, kit.options.length], ['p2', 1])
  for (const look of ['paper', 'stardust', 'survival', 'cyber']) assert.equal(contract.kindOf(kit, look), 'story', look)
  kit = verdict.next(c, kit, 'choose', { optionId: 'o5' })
  assert.deepEqual([kit.stepId, kit.ended], ['p3', false])
})

test('逐项判和合同的参考实现一步不差', () => {
  const key = { match: { pairs: [['l1', 'r1'], ['l2', 'r2']], extra: ['x1'] }, sorting: { cats: ['b1', 'b2'], placement: SEG.sorting.classify.answer }, order: ['s1', 's2', 's3'], spell: '老渡口' }
  const walk = {
    match: [{ pair: ['l1', 'x1'] }, { pair: ['l1', 'r1'] }, { pair: ['l2', 'r2'] }],
    sorting: [{ cat: 'b1', rows: ['i3', 'i1', 'i2'], in: ['i1'] }, { cat: 'b1', rows: ['i3', 'i1', 'i2'], in: ['i1', 'i2'] }],
    order: [{ order: ['s2', 's1', 's3'] }, { order: ['s1', 's2', 's3'] }], spell: [{ text: '老桥口' }, { text: '老渡口' }],
  }
  const empty = { match: { pairs: [] }, sorting: { placement: {}, cats: {} }, order: { order: [] }, spell: { text: '' } }
  for (const kind of Object.keys(walk)) {
    let j = null
    const done = empty[kind]
    walk[kind].forEach((p, i) => {
      j = steps.check({ kind, config: make(kind)[{ match: 'match', sorting: 'classify', order: 'sort', spell: 'hangman' }[kind]] }, j, 1, p)
      const v = rules.JUDGE[kind](key[kind], done, p)
      assert.deepEqual([j.seq, j.bad, j.result], [i + 1, v.bad, v.bad.length ? 'wrong' : v.solved ? 'solved' : 'step'], kind + ' 第 ' + (i + 1) + ' 步')
    })
    assert.equal(j.result, 'solved', kind)
    assert.equal(steps.check({ kind, config: {} }, j, 1, {}).seq, j.seq, '判完了再问,不再判')
  }
})

test('外观、配色取自下面那层主题编辑页;没有主题就用默认', () => {
  const page = (look) => [{ route: 'pages/publish/fabu/index', data: { formData: { look } } }, { route: 'pages/publish/temp/index', data: {} }]
  assert.deepEqual(tryer.themeOf(page('{"style":"PAPER","palette":"RED"}')), { look: 'paper', pal: 'red' })
  assert.deepEqual(tryer.themeOf(page({ style: 'CYBER' })), { look: 'cyber', pal: 'default' })
  assert.deepEqual(tryer.themeOf([{ route: 'pages/publish/temp/index', data: {} }]), { look: 'stardust', pal: 'default' })
})

test('只给七种题挂新题面;打字、多选、别的玩法照旧;排着的下一道也挂上', () => {
  const theme = { look: 'paper', pal: 'default' }, form = { hint1: '看伞柄', hint2: '' }
  const dress = (c) => tryer.dress(preview.buildPreviewKit(c), c, form, theme)
  assert.deepEqual(dress(make('choice')).fresh, { look: 'paper', pal: 'default', hints: ['看伞柄'], stem: '', answer: null })
  assert.equal(dress(make('order')).fresh.answer.no, '再看看伞柄。')
  const typed = make('choice'); typed.qa.mode = 'TYPE'
  assert.equal(dress(typed).fresh, undefined)
  const multi = make('choice'); multi.qa.multi = true
  assert.equal(dress(multi).fresh, undefined)
  const two = make('choice'); Object.assign(two, { sort: make('order').sort })
  const kit = dress(two)
  assert.ok(kit.fresh && kit.queue[0].fresh)
  const ladder = make('choice'); ladder.hintLadder = [{ level: 1, type: 'TEXT', payload: '伞柄有字' }, { level: 2, type: 'IMAGE', payload: 'x' }]
  assert.deepEqual(dress(ladder).fresh.hints, ['伞柄有字'])
})

test('题里没写题目,标题和玩家那边一样用站点题干;写了就用写的', async () => {
  const bare = make('spell'); bare.hangman.prompt = ''
  const seen = async (c) => {
    const kit = tryer.dress(preview.buildPreviewKit(c), c, { questionName: ' 这把伞该还给谁？ ' }, { look: 'paper', pal: 'default' }), h = host()
    await h.open(kit, { stem: kit.fresh.stem })
    const p = h.c.data.pack
    return contract.question(p.kit, 'paper', { stem: p.stem }).q
  }
  assert.equal(await seen(bare), '这把伞该还给谁？')
  assert.equal(await seen(make('spell')), '牌子上少了两个字')
  assert.match(fs.readFileSync(path.join(ROOT, 'pages/publish/temp/index.wxml'), 'utf8'), /<cy-q-try [^>]*stem="\{\{pvKit\.fresh\.stem\}\}"/)
})

test('带候选字的打字题也是选字:题面、逐项判、整份交都接得上;没有候选字的照旧', () => {
  const c = make('choice')
  c.qa = { enabled: true, mode: 'TYPE', title: '伞是在哪儿捡的？', answerText: '渡 口、码头', letterPool: { enabled: true, chars: ['渡', '口', '码', '头', '桥'] } }
  c.answerPolicy = { acceptedAliases: ['河边'] }
  const kit = tryer.dress(preview.buildPreviewKit(c), c, {}, { look: 'paper', pal: 'default' })
  assert.equal(contract.kindOf(kit, 'paper'), 'spell')
  assert.deepEqual([kit.letterPool.answerLength, kit.letterPool.chars.slice().sort()], [2, ['渡', '口', '码', '头', '桥'].sort()])
  const ask = (text) => steps.check({ kind: 'spell', config: kit.fresh.answer.config }, null, 1, { text })
  assert.deepEqual([ask('渡口').result, ask('码头').result, ask('河边').result], ['solved', 'solved', 'solved'])
  assert.deepEqual(ask('码桥').bad, [1], '按差得最少的写法说错在哪')
  assert.equal(verdict.next(c, kit, 'submit', { mode: 'type', input: '渡口' }).passed, true)
  c.qa.letterPool.enabled = false
  assert.equal(tryer.dress(preview.buildPreviewKit(c), c, {}, { look: 'paper', pal: 'default' }).fresh, undefined)
})

test('猜词的别的写法也算对,间隔符占格、写成什么都行', () => {
  const ask = (text) => steps.check({ kind: 'spell', config: { answer: '老·渡口', aliases: ['旧码头'] } }, null, 1, { text })
  assert.deepEqual([ask('老 渡口').result, ask('旧·码头').result], ['solved', 'solved'])
  assert.deepEqual(ask('旧·码口').bad, [3])
})

test('填了大词的排序,排错给一眼,只说每一截头一条该在第几;排对、没填都没有', () => {
  const q = (word) => ({ kind: 'order', config: { answerOrder: ['a', 'b', 'c', 'd'], word } })
  const j = steps.check(q('末班船'), null, 1, { order: ['c', 'd', 'a', 'b'] })
  assert.deepEqual(j.peek, { text: '末班船', at: { c: 2, a: 0 } })
  assert.equal('peek' in steps.check(q('末班船'), j, 1, { order: ['a', 'b', 'c', 'd'] }), false)
  assert.equal('peek' in steps.check(q(''), null, 1, { order: ['c', 'd', 'a', 'b'] }), false)
})

test('一道题错几步只算一次:错的那次记一次,只给一次机会的就结束', () => {
  const c = make('order'); c.sort.maxAttempts = 1
  const kit = verdict.next(c, preview.buildPreviewKit(c), 'miss', {})
  assert.deepEqual([kit.attempts, kit.passed, kit.finished], [1, false, true])
  const free = make('match'), one = verdict.next(free, preview.buildPreviewKit(free), 'miss', {}), done = verdict.next(free, one, ...RIGHT.match)
  assert.deepEqual([one.attempts, one.finished, done.attempts, done.passed], [1, false, 2, true])
})

/* ---------- 外壳 q-try ---------- */
function host({ pack = 'ok', canvas = true, shell = true, back = 'ok' } = {}) {
  let def = null, clock = 0, id = 0
  const timers = new Map(), events = [], log = [], sets = []
  const file = path.join(ROOT, 'pages/publishkit/components/q-try/index.js')
  const req = (p) => require(path.resolve(path.dirname(file), p))
  const bake = { backdrop: (look, pal) => { sets.push({ bake: look + '.' + pal }); return back === 'wait' ? new Promise(() => {}) : Promise.resolve(back === 'ok' ? { img: 'a.jpg' } : null) } }
  req.async = (p) => (p.includes('backdrop') ? Promise.resolve(bake) : pack === 'ok' ? Promise.resolve(p.includes('contract') ? contract : skins) : pack === 'fail' ? Promise.reject(new Error('no pack')) : new Promise(() => {}))
  const node = { width: 9, height: 9, getContext: () => ({}) }
  new Function('Component', 'require', 'wx', 'setTimeout', 'clearTimeout', fs.readFileSync(file, 'utf8'))((d) => { def = d }, req, { getWindowInfo: () => ({ statusBarHeight: 44 }) },
    (fn, ms) => { timers.set(++id, { at: clock + ms, fn }); return id }, (x) => timers.delete(x))
  const c = Object.assign({ data: JSON.parse(JSON.stringify(def.data)) }, def.methods)
  Object.keys(def.properties).forEach((k) => { c.data[k] = def.properties[k].value })
  c.setData = (p, cb) => { sets.push(p); Object.assign(c.data, p); if ('on' in p) log.push(p.on); if (cb) cb() }
  c.triggerEvent = (name, detail) => { sets.push({ event: name }); events.push([name, detail]) }
  c.selectComponent = () => (shell && c.data.on ? { data: { on: true } } : null)
  c.createSelectorQuery = () => ({ select: () => ({ fields: () => ({ exec: (cb) => cb([canvas ? { node } : null]) }) }) })
  const settle = async () => { for (let i = 0; i < 8; i += 1) await Promise.resolve() }
  return { c, events, log, sets, timers, settle,
    async set(p) {
      Object.assign(c.data, p)
      Object.keys(def.observers).forEach((k) => { if (k.split(', ').some((x) => x in p)) def.observers[k].call(c) })
      await settle()
    },
    async tick(ms) { clock += ms; for (const [k, t] of Array.from(timers)) if (t.at <= clock && timers.has(k)) { timers.delete(k); t.fn() } await settle() },
    async open(kit, more) { Object.assign(c.data, { show: true, kit, look: 'paper' }, more); def.lifetimes.attached.call(c); await settle() },
    drop() { def.lifetimes.detached.call(c) } }
}
const kitOf = (kind) => preview.buildPreviewKit(make(kind))

test('新题面请出来:底色跟主题,试过的画布收掉,题面原样给外壳', async () => {
  const h = host()
  await h.open(kitOf('choice'))
  assert.equal(h.c.data.on, true)
  assert.equal(h.c.data.probe, false)
  assert.equal(h.c.data.paint, 'background:' + skins.skin('paper', 'default').bg)
  assert.equal(h.c.data.pack.stop, 1)
  await h.tick(5000)
  assert.deepEqual(h.events, [])
})

test('底下的背景:先烘好再请题面,没烘成、太久就只留底色;关掉时飘的先停再拆', async () => {
  for (const [back, ms, want] of [['ok', 0, true], ['none', 0, false], ['wait', 1500, false]]) {
    const h = host({ back })
    await h.open(kitOf('choice'), { pal: 'red' })
    if (ms) { assert.equal(h.c.data.on, false); await h.tick(ms) }
    assert.deepEqual([h.c.data.on, h.c.data.back], [true, want], back)
    const baked = h.sets.findIndex((x) => x.bake)
    assert.equal(h.sets[baked].bake, 'paper.red')
    assert.ok(baked < h.sets.findIndex((x) => x.on), '题面在背景之后')
    h.c.onAct({ detail: { type: 'close' } })
    const out = h.sets.findIndex((x) => x.event === 'close')
    assert.equal(h.sets[out - 1].open, false)
    await h.set({ show: false })
    assert.deepEqual([h.c.data.back, h.timers.size], [false, 0])
  }
  const wxml = fs.readFileSync(path.join(ROOT, 'pages/publishkit/components/q-try/index.wxml'), 'utf8')
  assert.match(wxml, /<run-backdrop wx:if="{{back}}"[^>]*reduced="{{reduced \|\| !open}}"/)
})

test('分包没下到、等太久、画布起不来、外壳没换上、不是这七种:都退回现有画面,只退一次', async () => {
  const cases = [[{ pack: 'fail' }, 'choice', 'pack'], [{ pack: 'wait' }, 'choice', 'pack'], [{ canvas: false }, 'choice', 'canvas'], [{ shell: false }, 'choice', 'pack']]
  for (const [opt, kind, why] of cases) {
    const h = host(opt)
    await h.open(kitOf(kind))
    await h.tick(5000)
    await h.tick(5000)
    assert.deepEqual(h.events, [['fall', { why }]], JSON.stringify(opt))
    assert.equal(h.c.data.on || h.c.data.probe, false)
  }
  const h = host()
  await h.open({ type: 'match', left: [{ id: 'a', label: '一' }], right: [] })
  assert.deepEqual(h.events, [['fall', { why: 'kind' }]])
})

test('连点开关二十次、换题型:同时只有一个外壳,换题先拆旧的;拆掉以后没有表还在走', async () => {
  const h = host()
  await h.open(kitOf('choice'))
  for (let i = 0; i < 20; i += 1) await h.set({ show: i % 2 === 1 })
  assert.equal(h.c.data.on, true)
  h.log.length = 0
  await h.set({ kit: kitOf('order') })
  assert.deepEqual(h.log, [false, true])
  await h.set({ show: false })
  assert.deepEqual([h.c.data.on, h.c.data.probe, h.c.data.pack], [false, false, null])
  assert.equal(h.timers.size, 0)
  await h.set({ show: true })
  h.drop()
  assert.equal(h.timers.size, 0)
  assert.deepEqual(h.events, [])
})

test('打开还没好就关掉:晚到的分包不会把画布再请出来', async () => {
  const h = host()
  Object.assign(h.c.data, { show: true, kit: kitOf('choice'), look: 'paper' })
  h.c._live = true; h.c._sync()
  h.c.data.show = false; h.c._sync()
  await h.settle()
  assert.equal(h.c.data.on, false)
  assert.deepEqual(h.log.filter(Boolean), [])
})

test('判完换 kit 不重开外壳;剧情走到头还留着外壳念完', async () => {
  const c = make('story'), h = host()
  let kit = kitOf('story')
  await h.open(kit)
  h.log.length = 0
  kit = verdict.next(c, kit, 'choose', { optionId: 'o1' })
  await h.set({ kit })
  assert.deepEqual(h.log, [])
  assert.equal(h.c.data.pack.kit.ended, true)
})

test('逐项判:错了出作者那句,全对以后整份再交,排序的词这时才给', async () => {
  const c = make('order'), h = host()
  await h.open(kitOf('order'), { answer: { config: c.sort, no: '再看看伞柄。' } })
  const send = (order) => h.c.onAct({ detail: { type: 'check', payload: { stop: 1, payload: { order } } } })
  assert.equal(contract.question(h.c.data.pack.kit, 'paper', { run: h.c.data.game, stop: 1 }).step, true)
  send(['s2', 's1', 's3'])
  assert.equal(h.c.data.game.judges[1].result, 'wrong')
  assert.equal(h.c.data.pack.kit.feedback, '再看看伞柄。')
  assert.deepEqual(h.c.data.game.words, [])
  send(['s3', 's2', 's1'])
  send(['s1', 's2', 's3'])
  assert.equal(h.c.data.game.judges[1].result, 'solved')
  assert.deepEqual(h.c.data.game.words, [{ stop: 1, text: '回家' }])
  h.c.onAct({ detail: { type: 'kitaction', payload: { type: 'sort', action: 'submit', detail: { order: ['s1', 's2', 's3'] } } } })
  assert.deepEqual(h.events.map((e) => [e[0], e[1].action]), [['kitaction', 'miss'], ['kitaction', 'submit']], '错两步只算一次')
})

test('提示一次给一条,给完就没有「提示」;支线的事件原样转出;看完只报一次', async () => {
  const h = host()
  await h.open(kitOf('choice'), { hints: ['看伞柄', '刻了字'] })
  const see = () => [h.c.data.pack.hintOn, h.c.data.pack.hints]
  assert.deepEqual(see(), [true, []])
  h.c.onAct({ detail: { type: 'hint' } }); h.c.onAct({ detail: { type: 'hint' } })
  assert.deepEqual(see(), [false, ['看伞柄', '刻了字']])
  h.c.onDone({ detail: { kind: 'choice' } }); h.c.onDone({ detail: { kind: 'choice' } })
  await h.tick(800)
  assert.deepEqual(h.events.map((e) => e[0]), ['done'])
  const side = host()
  await side.open(kitOf('order'), { run: { enabled: true, judges: {} }, stop: 0 })
  side.c.onAct({ detail: { type: 'check', payload: { stop: 0, payload: {} } } })
  assert.deepEqual(side.events.map((e) => e[0]), ['act'])
})
