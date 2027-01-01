'use strict'
// 漏网检查自己的对照:放一份假的漏网文件,它必须红;各种真跑法必须认得出,只是提到文件名的不算。
const test = require('node:test')
const assert = require('node:assert/strict')
const cp = require('node:child_process')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { audit } = require('./test-inventory')
const { discover, matrix, slice, passesFor } = require('./playrun-manifest')

function repo(t, files) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'inventory-'))
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  for (const [file, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true })
    fs.writeFileSync(path.join(root, file), text)
  }
  return { root, missed: () => audit(root, Object.keys(files)).missed }
}
const flow = steps => 'jobs:\n  a:\n    steps:\n' + steps

test('真仓库里放一份假的漏网文件:命令退出 1,报出文件名', t => {
  const root = path.resolve(__dirname, '..')
  const stray = 'docs/stray-' + process.pid + '.test.js'
  fs.mkdirSync(path.join(root, 'docs'), { recursive: true })
  fs.writeFileSync(path.join(root, stray), '')
  t.after(() => fs.rmSync(path.join(root, stray), { force: true }))
  const run = cp.spawnSync(process.execPath, [path.join(__dirname, 'test-inventory.js')], { encoding: 'utf8' })
  assert.equal(run.status, 1)
  assert.match(run.stderr, new RegExp('^  ' + stray.replace(/\./g, '\\.') + '$', 'm'))
})

test('照命令收:node 通配、npm 脚本、sh 里面、unittest 点名和 discover、working-directory、检出到子目录', t => {
  const r = repo(t, {
    '.github/workflows/a.yml': flow(`      - run: node --test "a/**/*.test.{js,cjs}" b/one.test.mjs
      - run: |
          set -e
          if ! bash ci/all.sh; then exit 1; fi
          npm --prefix ui run unit
      - name: 目录写在 run 后面
        run: python3 -m unittest -v test_here.py
        working-directory: tools
      - uses: actions/checkout@v4
        with:
          path: gate
      - run: python3 gate/ci/test_mounted.py
`),
    'a/x/1.test.js': '', 'a/2.test.cjs': '', 'b/one.test.mjs': '', 'tools/test_here.py': '', 'ci/test_mounted.py': '',
    'ci/all.sh': 'python3 -m unittest \\\n  ci.test_mod.Case \\\n  || exit 1\npython3 -m unittest discover -s d -p \'test_*.py\'\nbash ci/test_shell.sh\n',
    'ci/test_mod.py': '', 'd/test_found.py': '', 'ci/test_shell.sh': '',
    'ui/package.json': JSON.stringify({ scripts: { preunit: 'node --test pre.test.js', unit: 'node --test "t/*.test.js"' } }),
    'ui/pre.test.js': '', 'ui/t/3.test.js': '',
  })
  assert.deepEqual(r.missed(), [])
})

test('只提到文件名不算跑:注释、paths 过滤、钉死旧提交的检出、没人调用的脚本', t => {
  const r = repo(t, {
    '.github/workflows/a.yml': "on:\n  push:\n    paths:\n      - 'a.test.js'\n" + flow(`      # run: node b.test.js
      - run: |
          # node c.test.js
          echo ok
      - uses: actions/checkout@v4
        with:
          ref: ${'a'.repeat(40)}
          path: old
      - run: python3 old/ci/test_pinned.py
`),
    'a.test.js': '', 'b.test.js': '', 'c.test.js': '', 'ci/test_pinned.py': '',
    'ci/unused.sh': 'bash ci/test_shell.sh\n', 'ci/test_shell.sh': '',
  })
  assert.deepEqual(r.missed(), ['a.test.js', 'b.test.js', 'c.test.js', 'ci/test_pinned.py', 'ci/test_shell.sh'])
})

test('playrun 分片:一份不漏、一份不重,要浏览器的单独切,不超过 20 片;新目录不用登记', t => {
  const rows = discover()
  const parts = matrix(rows)
  assert.ok(parts.length <= 20)
  assert.deepEqual(parts.flatMap(part => slice(rows, part)).sort(), rows.map(row => row.file))
  for (const part of parts) assert.ok(slice(rows, part).length > 0)
  assert.ok(rows.some(row => row.browser) && rows.some(row => !row.browser))
  const many = Array.from({ length: 900 }, (_, i) => ({ file: 'f' + i, browser: i % 3 === 0 }))
  assert.ok(matrix(many).length <= 20)
  const r = repo(t, {
    'chengyinhub-xcx/pages/new/test/a.test.js': "require('./b')", 'chengyinhub-xcx/pages/new/test/b.js': "require('playwright')",
    'chengyinhub-xcx/pages/new/test/c.test.js': "require('./c')", 'chengyinhub-xcx/pages/new/test/c.js': '',
    'chengyinhub-xcx/tests/unit/u.test.js': '',
  })
  assert.deepEqual(discover(r.root).map(row => row.browser), [true, false])
})

test('浏览器每轮错开起点，等间隔的慢文件不会全挤在一片', () => {
  const rows = Array.from({ length: 64 }, (_, i) => ({ file: String(i), browser: true }))
  for (const part of matrix(rows)) {
    const files = slice(rows, part)
    assert.equal(files.length, 8)
    assert.equal(files.filter(file => Number(file) % 8 === 1).length, 1)
  }
})

test('两份结局路线图与开场计时各自独跑，分片文件不增不减', () => {
  const root = 'chengyinhub-xcx/tests/playrun/'
  const timed = ['fly-film/map-done.test.js', 'last-roll/soon.test.js', 'story-open/open.test.js'].map(f => root + f)
  const other = ['fly-film/map-size.test.js', 'last-roll/last-g.test.js'].map(f => root + f)
  const files = [other[0], ...timed, other[1]]
  assert.deepEqual(passesFor(files), [other, ...timed.map(f => [f])])
  assert.deepEqual(passesFor(timed), timed.map(f => [f]))
  const rows = discover()
  for (const part of matrix(rows)) {
    const selected = slice(rows, part)
    assert.deepEqual(passesFor(selected).flat().sort(), selected.sort())
  }
})
