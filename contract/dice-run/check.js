/* 一条命令：node contract/dice-run/check.js  →  参考实现过一遍共用考题。各端照着写自己的一份。 */
'use strict'
const assert = require('node:assert/strict'), path = require('node:path'), R = require('./rules.js')
const C = require(process.argv[2] ? path.resolve(process.argv[2]) : './dice-run-cases.json')
let bad = 0, all = 0
const t = (id, f) => { all++; try { f(); console.log('过  ' + id) } catch (e) { bad++; console.log('没过 ' + id + '\n   ' + String(e.message).split('\n').slice(0, 12).join('\n   ')) } }
/** 只比考题写了的字段；数组和 null 要完全一样 */
const sub = (got, want, at) => { if (want === null || typeof want !== 'object' || Array.isArray(want)) return assert.deepEqual(got, want, at + '：得到 ' + JSON.stringify(got) + '，应是 ' + JSON.stringify(want)); assert.ok(got && typeof got === 'object', at + ' 没有'); for (const k in want) sub(got[k], want[k], at + '.' + k) }
C.suggest.forEach(c => t('分点建议 ' + c.n, () => { assert.equal(R.base(c.n), c.base); assert.deepEqual(R.suggest(c.base), c.suggest); assert.ok(R.pointsOk(c.base, c.suggest)) }))
C.points.forEach(c => t('分点 ' + c.id, () => assert.equal(R.pointsOk(c.base, c.points), c.ok)))
C.bonus.forEach(c => t('加成 ' + c.id, () => { const b = R.bonus(c.at, c); assert.deepEqual(b, c.list); assert.equal(b.reduce((s, x) => s + x.n, 0), c.sum) }))
C.cap.forEach(c => t('封顶 ' + c.id, () => { const b = R.cap(JSON.parse(JSON.stringify(c.list)), c.max); assert.deepEqual(b, c.want); if (c.max) assert.ok(b.reduce((s, x) => s + x.n, 0) <= c.max) }))
C.judge.forEach(c => t('输赢 ' + c.id, () => assert.deepEqual(R.judge(c.n, c.need, c.plus, c.luck), c.want)))
C.flows.forEach(c => t('流程 ' + c.id, () => {
  const r = R.create(c.config, c.stops), q = c.dice.slice()
  const die = () => { assert.ok(q.length, '多掷了一次'); return q.shift() }
  c.steps.forEach((s, i) => {
    const at = '第 ' + (i + 1) + ' 步 ' + s.op, before = JSON.stringify(r); let code = ''
    try { R.step(r, s, die) } catch (e) { if (!e.code || !/^DR_/.test(e.code)) throw e; code = e.code }
    assert.equal(code, s.error || '', at + '：错误码得到「' + code + '」，应是「' + (s.error || '') + '」')
    if (s.error || s.same) assert.equal(JSON.stringify(r), before, at + '：不该改变任何东西')
    if (s.want) sub(R.view(r), s.want, at)
    ;(s.bare || []).forEach(f => assert.ok(!(f in R.view(r)), at + '：不该有 ' + f))
    if (s.op !== 'story') for (const [k, own] of [['tags', 'tags'], ['vars1', 'vars'], ['trust1', 'trust']]) if (s[k]) assert.deepEqual(r.story[own], s[k], at + '：本局的 ' + own)
    for (const k in s.none || {}) s.none[k].forEach(f => assert.ok(!(f in R.view(r)[k]), at + '：' + k + ' 里不该有 ' + f))
  })
  assert.equal(q.length, 0, '还剩骰子没掷，次数不对')
}))
console.log('\n' + all + ' 条，' + (all - bad) + ' 过，' + bad + ' 没过'); process.exit(bad ? 1 : 0)
