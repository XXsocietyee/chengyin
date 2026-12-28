'use strict'
// 没开掷骰的主题：题用新画面做，正文沿用 master 逐节点对照，站卡核对同站、同结果和回看权限，四套外观各一次。
// 对照在 plain-done.master.json：master fd13c067 的 pages/play/index.wxml 用同一份页面数据展开录的。重录：MASTER_WXML=<那份 index.wxml> node plain-done.test.js
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const { open, sleep } = require('./kit.js'), { page, pick } = require('../../lib/wxml-nodes.js'), { playWxml } = require('../../lib/play-wxml.js')
const FILE = path.join(__dirname, 'plain-done.master.json'), FROM = process.env.MASTER_WXML, LOOKS = { 星尘: 'STARDUST', 纸本: 'PAPER', 末世: 'SURVIVAL', 城市: 'CYBER' }
const now = page(playWxml()), old = FROM ? page(fs.readFileSync(FROM, 'utf8')) : null, saved = FROM ? {} : JSON.parse(fs.readFileSync(FILE, 'utf8'))
/** 正文的每一段、翻回的前几章里的每一样。外面那层列表壳是别的改动带的，不比 */
const story = (nodes) => JSON.parse(JSON.stringify({ 正文: pick(nodes, 'chfull__para'), 前几章: pick(nodes, 'chprior__w') }))

// WXML 对空的 seat 取属性返回 undefined，测试展开器直接取会使整条显示条件失败。
const render = d => now({ ...d, dice: { ...d.dice, seat: d.dice.seat || {} } })
function one(rows, cls) {
  const found = pick(rows, cls)
  assert.equal(found.length, 1, cls)
  return found[0]
}

const words = (l) => (Array.isArray(l) ? l.map((q) => (Array.isArray(q) && typeof q[0] === 'string' && q.length === 3 ? words(q[2]) : words(q))).join('') : typeof l === 'string' ? l.trim() : '')

function checkStory(p, key) {
  const d = p.data, actual = story(render(d)), before = saved[key]
  assert.equal(typeof p.onDoneStopTap, 'function')
  for (const section of ['正文', '前几章']) {
    assert.equal(actual[section].length, before[section].length, key)
    before[section].forEach(([tag, attrs, children], i) => {
      const [current, props, rows] = actual[section][i]
      const done = pick(children, 'nxd').length, game = pick(children, 'chfull__game-cue').length
      const cls = section === '前几章' ? attrs.class + ' dc-wide'
        : attrs.class.replace('st-line', done || game ? 'st-line dc-wide' : 'st-line dc-body')
      assert.deepEqual([current, props], [tag, { ...attrs, class: cls }], key)
      if (!done && !game) return assert.equal(words(rows).replace(/。/g, ''), words(children).replace(/。/g, ''), key)   // 段末最后一个句号按业主的规定不印
      const oldCard = one(children, done ? 'nxd' : 'chfull__game-cue')[1]
      const id = oldCard['data-nodeid'], node = d.nodes.find(n => n.nodeId === id)
      assert.equal(rows.length, 1)
      assert.equal(rows[0][0], 'story-stop')
      const card = one(rows, 'dc-plain')
      assert.deepEqual(one(rows, 'dc-title')[2], [node.name])
      assert.ok(oldCard['aria-label'].includes(node.name))
      assert.equal(pick(rows, 'dc-done').length, done)
      assert.equal(pick(rows, 'dc-action').length, game)
      if (game) {
        const action = one(rows, 'dc-action')[1]
        assert.equal(action['data-nodeid'], id)
        assert.equal(action.catchtap, 'onSeatGo')
        assert.equal(action['aria-role'], 'button')
        assert.ok(action['aria-label'].includes(node.name))
        return
      }
      const answer = one(children, 'nxd__l')[2].at(-1)[2]
      assert.equal(rows[0][1].id, 'echo-' + id)
      assert.deepEqual(one(rows, 'dc-result')[2], answer)
      assert.equal(card[1]['aria-label'], [node.name, ...answer].join(' '))
      assert.equal(card[1].catchtap, "{{m.review ? 'onDoneStopTap' : 'noop'}}")
      assert.equal(card[1]['aria-role'], 'group', '无回看凭据不能点开')
      assert.equal(card[1]['data-nodeid'], undefined)
    })
  }
}

async function solve(w, n) {
  await w.at(n)
  const p = w.page, button = one(render(p.data), 'dc-action')[1]
  assert.equal(button['data-nodeid'], p.data.nextNode.nodeId)
  assert.equal(button.catchtap, 'onSeatGo')
  p[button.catchtap]({ currentTarget: { dataset: { nodeid: button['data-nodeid'], ch: button['data-ch'] } } })
  await w.until(() => w.ph === 'play', '点站卡开题')
  await w.give('choice', true); await w.until(() => w.ph === 'read', '读回复'); await w.go()
  await w.until(() => w.page.data.r5Verdict.show, '配图那一屏'); w.page.closeR5Verdict(); await w.until(() => w.done.has(n), '走完')
}
for (const [name, style] of Object.entries(LOOKS)) test(name + '：从站卡开题，做完和翻回时正文、站序与结果不变', async (t) => {
  const w = await open({ r5: true, look: { style, palette: 'DEFAULT' } }), p = w.page, luck = Math.random; t.after(() => { Math.random = luck; w.close() }); Math.random = () => 0.5; await w.enter()   // 逐字入场的散落是随机的，固定住才比得了
  assert.match(p.data.lookClass, new RegExp('look--' + style.toLowerCase())); assert.equal(p.data.dice.on, false)
  const same = (at) => { const k = name + ' ' + at; if (old) saved[k] = story(old(p.data)); checkStory(p, k) }
  await solve(w, 1); await w.at(2); await sleep(900); same('做完第 1 站')
  await solve(w, 2); await sleep(300); if (p._chapterTrailNext) p.onStoryDone(); await w.at(3); await sleep(900)
  const back = p.data.chapterPrior[0]; assert.ok(back, '没有前一章'); if (back.fold) { p.onPriorUnfold({ currentTarget: { dataset: { id: back.id } } }); await sleep(200) }
  assert.equal(pick(render(p.data), 'dc-done').length, 2); same('翻回第一章')
})
if (FROM) process.on('exit', () => fs.writeFileSync(FILE, JSON.stringify(saved, null, 1) + '\n'))

test('没开掷骰：成品图收进完成卡上的勾，缩到勾那么宽', async (t) => {
  const w = await open({}), p = w.page; t.after(() => w.close()); await w.enter(); await w.start(1); await w.give('choice', true)
  const q = p.createSelectorQuery, box = { top: 0, left: 0, width: 390, height: 844, scrollTop: 0, node: { scrollTo() {} } }
  p.createSelectorQuery = () => { const r = []; let s = ''; const a = { in: () => a, select: (x) => { s = x; return a }, selectAll: (x) => { s = x; return a }, scrollOffset: () => a, exec(cb) { setImmediate(() => cb(r)) },
    fields() { r.push(s === '.nxd' ? [{ dataset: { nodeid: 9009 }, top: 20, height: 90, width: 340, left: 25 }, { dataset: { nodeid: 9001 }, top: 220, height: 90, width: 340, left: 25 }] : s === '.chfull__scroll' ? box : []); return a },
    boundingClientRect() { r.push(s === '.nxd__ok' ? [{ top: 60, left: 41, width: 21, height: 21 }, { top: 265, left: 41, width: 21, height: 21 }] : null); return a } }; return a }
  t.after(() => { p.createSelectorQuery = q })
  await w.until(() => (p._quizNow || {}).read, '读回复')   // 外壳自己那条先到（这里没有画布，它报不出位置），再补一条带位置的
  p.onQuizAct({ detail: { type: 'read', payload: { text: '', at: { x: 0, y: 0, w: 210, h: 105 } } } })
  await w.until(() => w.shell.data.data.home, '量好落点'); assert.deepEqual(w.shell.data.data.home, { x: 51.5 - 10.5, y: 275.5 - 5.25, w: 21 })
})
