'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const Module = require('node:module')
const scan = require('../../scripts/lib/xcx-scan')
const script = require.resolve('../../scripts/uiaudit/build-action-ledger')

// 同一依赖、不同入口和导出。用独立构建作对照，不能复用上一个控件的目标或上轮源码。
function fixture(t, parallel = false) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ledger-build-'))
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  const pages = ['pages/a', 'pages/b']
  const rel = parallel ? scan.rel : f => path.relative(root, f)
  const routes = pages.map(page => ({ pagePath: rel(path.join(root, page)), role: 'player' }))
  const helper = path.join(root, 'api.js')
  fs.mkdirSync(path.join(root, 'pages'))
  fs.writeFileSync(path.join(root, 'app.json'), JSON.stringify({ pages }))
  fs.writeFileSync(helper, `function first() { app.sendRequest({url:'/api/fixture/first',method:'POST'}) }
function second() { app.sendRequest({url:'/api/fixture/second',method:'POST'}) }
module.exports = { first, second }`)
  for (const page of pages) {
    fs.writeFileSync(path.join(root, page + '.js'), parallel
      ? 'Page({ act() { this.setData({active: true}) } })'
      : `const api = require('../api.js')
Page({ act() { api.${page.endsWith('a') ? 'first' : 'second'}() } })`)
    fs.writeFileSync(path.join(root, page + '.wxml'), '<button bindtap="act"/>\n<button bindtap="act"/>')
  }
  const files = new Set()
  let owners, reads, parses, templateReads
  const reader = {
    ...fs,
    existsSync: f => f.endsWith('/route-matrix.json') || fs.existsSync(f),
    readFileSync(f, ...args) {
      if (f.endsWith('/route-matrix.json')) return JSON.stringify(routes)
      files.add(path.relative(root, f))
      if (f === helper) reads++
      if (f.endsWith('/components/cy/error/index.wxml')) templateReads++
      return fs.readFileSync(f, ...args)
    },
  }
  const scanner = {
    ...scan, ROOT: root, rel,
    buildJsToWxmlMap: () => ({ map: new Map(owners.map(p =>
      [path.join(root, p + '.js'), [path.join(root, p + '.wxml')]])) }),
    parseJavaScript(source) {
      if (source.includes('function first()')) parses++
      return scan.parseJavaScript(source)
    },
  }
  const mod = new Module(script, module)
  mod.filename = script
  const workers = []
  const load = mod.require.bind(mod)
  mod.require = id => {
    if (id === 'node:worker_threads') {
      const threads = load(id)
      return { ...threads, Worker: class extends threads.Worker {
        constructor(...args) {
          super(...args)
          workers.push(this)
        }
      } }
    }
    if (id === 'fs') return reader
    if (id === '../lib/xcx-scan') return scanner
    if (id === './build-route-matrix') return { readAppRoutes: () => routes }
    return load(id)
  }
  mod._compile(fs.readFileSync(script, 'utf8') + '\nmodule.exports.serialized = serialized', script)
  function run(selected = pages) {
    owners = selected
    files.clear()
    reads = parses = templateReads = 0
    const ledger = mod.exports.buildLedger()
    return { ledger, files: [...files].sort(), reads, parses, templateReads }
  }
  return { helper, pages, root, workers, serialized: mod.exports.serialized, run }
}

function equivalent(expected, actual) {
  assert.deepEqual(actual.files, expected.files)
  assert.deepEqual(actual.ledger.controls.map(c => [c.id, c.requiredBranches]), expected.ledger.controls.map(c => [c.id, c.requiredBranches]))
  assert.equal(JSON.stringify(actual.ledger, null, 2), JSON.stringify(expected.ledger, null, 2))
}

test('合并生成与逐页生成逐字节相等，输入、分支及顺序不能变化', t => {
  const { pages, run } = fixture(t)
  const parts = pages.map(page => run([page]))
  const controls = parts.flatMap(p => p.ledger.controls)
  assert.equal(controls.length, 4)
  assert.deepEqual(controls.map(c => c.targets.primaryApis), ['first', 'first', 'second', 'second'].map(name => ['/api/fixture/' + name]))
  const expected = {
    ledger: { ...parts[0].ledger, controlCount: controls.length, controls },
    files: [...new Set(parts.flatMap(p => p.files))].sort(),
  }
  const actual = run([...pages].reverse())
  equivalent(expected, actual)
  for (const mutate of [
    a => { a.ledger.controls[0].control.handler = 'Act' },
    a => a.files.pop(),
    a => a.ledger.controls[0].requiredBranches.pop(),
  ]) {
    const changed = structuredClone(actual)
    mutate(changed)
    assert.throws(() => equivalent(expected, changed), assert.AssertionError)
  }
})

test('一轮只读和解析一次共享依赖，下一轮必须重新读取和判定', t => {
  const { run, helper } = fixture(t)
  const a = run()
  assert.deepEqual([a.reads, a.parses], [1, 1])
  fs.writeFileSync(helper, fs.readFileSync(helper, 'utf8').replace('/api/fixture/first', '/api/fixture/changed'))
  const b = run()
  assert.deepEqual([b.reads, b.parses], [1, 1])
  assert.deepEqual(b.ledger.controls[0].targets.primaryApis, ['/api/fixture/changed'])
})

test('循环、重复调用保留换行和顺序，只有能力探测跟随模块调用', () => {
  const { expandHandlerBody, inferEffectClasses } = require(script)
  const slices = new Map([
    ['a', 'this.b(); that.b(); api.fire();'],
    ['b', 'self.a(); /* this.unused() */'],
    ['api.fire', 'wx.chooseLocation()'],
    ['unused', 'wx.scanCode()'],
  ])
  const expected = [slices.get('a'), slices.get('b'), '', ''].join('\n')
  assert.equal(expandHandlerBody('a', slices), expected)
  assert.equal(expandHandlerBody('a', slices, null, { modules: true }), expected + '\nwx.chooseLocation()')
  const helpers = new Map([['saveNow$', 'app.sendRequest({})']])
  for (const call of ['app. saveNow$()', 'getApp().\nsaveNow$ ()']) {
    assert.deepEqual(inferEffectClasses('act', call, helpers), ['write'])
  }
  assert.deepEqual(inferEffectClasses('act', 'notapp.saveNow$()', helpers), ['other'])
})

test('并行输出与同步构建逐字节相等，子线程漏读文件必须使整次生成失败', async t => {
  const { run, workers, serialized, root } = fixture(t, true)
  const expected = run().ledger
  assert.equal(expected.controlCount, 4)
  assert.equal(await serialized(), JSON.stringify(expected, null, 2) + '\n')
  assert.equal(workers.length, 1)
  fs.unlinkSync(path.join(root, 'pages/a.wxml'))
  await assert.rejects(serialized(), /ENOENT/)
})

test('共享错误模板只读一次，每处绑定仍独立判定可见性', t => {
  const { root, pages, run } = fixture(t)
  const component = 'components/cy/error/index'
  fs.mkdirSync(path.dirname(path.join(root, component)), { recursive: true })
  fs.writeFileSync(path.join(root, component + '.json'), '{}')
  fs.writeFileSync(path.join(root, component + '.wxml'), '<view wx:if="{{loadFailure}}" aria-hidden="true"/>')
  for (const page of pages) {
    fs.writeFileSync(path.join(root, page + '.json'), JSON.stringify({ usingComponents: { error: '/' + component } }))
    fs.writeFileSync(path.join(root, page + '.wxml'), '<error load-failure="true" bindtap="act"/>\n<error bindtap="act"/>')
  }
  const { ledger, templateReads } = run()
  assert.deepEqual(ledger.controls.map(c => [c.route, c.control.line]), [['pages/a', 2], ['pages/b', 2]])
  assert.equal(templateReads, 1)
})
