#!/usr/bin/env node
'use strict'
// 有测试文件没被任何工作流收走就红。收没收走,照 .github/workflows 里真正执行的命令算:
// 顺着 run: 走进它调用的 .sh、npm 脚本和分片跑法;这里不另写名单,也没有豁免。
// 「收走」= 有一条命令会执行它,不管那条命令要手动开还是碰到才跑。
const fs = require('node:fs')
const path = require('node:path')
const cp = require('node:child_process')
const ROOT = path.resolve(__dirname, '..')

const isTest = file => /\.test\.[cm]?js$/.test(file) || /(^|\/)test_[^/]+\.(py|sh|js)$/.test(file)
const tracked = root => cp.execFileSync('git', ['ls-files', '-co', '--exclude-standard', '-z'],
  { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }).split('\0').filter(Boolean)

/** 分片跑法自己发现文件,所以直接问它用的那份清单 */
const RUNNERS = {
  'ci/run-mini-tests.js': root => require('./xcx-unit-manifest').discoverUnitTests(path.join(root, 'chengyinhub-xcx')).map(file => 'chengyinhub-xcx/' + file),
  'ci/run-playrun-tests.js': root => require('./playrun-manifest').discover(root).map(row => row.file),
}

/** 一份工作流里所有 run: 的正文。只认 step 里的 run:,paths 过滤和注释里提到文件名不算跑过 */
function runBlocks(yaml) {
  const lines = yaml.split('\n'), out = []
  for (let i = 0; i < lines.length; i++) {
    const m = /^(\s*)(- )?run:\s*(.*)$/.exec(lines[i])
    if (!m) continue
    const indent = m[1].length + (m[2] ? 2 : 0)
    let text = m[3]
    if (/^[|>][-+]?\s*$/.test(text)) {
      text = ''
      while (i + 1 < lines.length && (!lines[i + 1].trim() || lines[i + 1].search(/\S/) > indent)) text += lines[++i] + '\n'
    }
    let cwd = ''
    // 同一个 step 里的 working-directory,写在 run 前面后面都算
    for (const step of [-1, 1]) for (let j = i + (step > 0 ? 1 : 0); j >= 0 && j < lines.length; j += step) {
      const line = lines[j], at = line.search(/\S/)
      if (at >= 0 && at < indent) { if (step > 0 || !/^\s*- /.test(line)) break }
      const w = /^\s*(?:- )?working-directory:\s*(\S+)/.exec(line)
      if (w && line.replace('- ', '  ').search(/\S/) === indent) cwd = w[1].replace(/^['"]|['"]$/g, '')
      if (/^\s*- /.test(line) && at === indent - 2) break
    }
    out.push({ text, cwd })
  }
  return out
}

/** actions/checkout 把本仓检出到子目录:命令里的那一截前缀要去掉。钉死某个提交的不算,跑的是旧的那一份 */
function checkouts(yaml) {
  return yaml.split(/\n(?=\s*- )/).filter(step => /uses:\s*actions\/checkout@/.test(step) && !/^\s*ref:\s*[0-9a-f]{40}\s*$/m.test(step))
    .map(step => (/^\s*path:\s*(\S+)\s*$/m.exec(step) || [])[1]).filter(Boolean)
}

/** 去注释、接续行、拆成一条条命令 */
const commands = text => text.replace(/\\\n/g, ' ').split('\n').map(line => line.replace(/(^|\s)#.*$/, ''))
  .flatMap(line => line.split(/&&|\|\||;|\||\bthen\b|\bdo\b/)).map(line => line.trim()).filter(Boolean)
const words = line => (line.match(/"[^"]*"|'[^']*'|\S+/g) || []).map(word => word.replace(/^['"]|['"]$/g, ''))
const toRegex = glob => new RegExp('^' + glob.replace(/[.+^${}()|[\]\\]/g, '\\$&')
  .replace(/\\\{([^{}]*)\\\}/g, (_, list) => '(?:' + list.replace(/,/g, '|') + ')')
  .replace(/\*\*\//g, '\0').replace(/\*/g, '[^/]*').replace(/\?(?!:)/g, '[^/]').replace(/\0/g, '(?:.*/)?') + '$')

function collected(root, files, workflows) {
  const known = new Set(files), hits = new Map(), seen = new Set()
  let mounts = []
  const read = file => fs.readFileSync(path.join(root, file), 'utf8')
  const add = (file, by) => { if (known.has(file)) hits.set(file, (hits.get(file) || new Set()).add(by)) }
  const rel = (cwd, file) => {
    const full = path.posix.normalize(path.posix.join(cwd || '.', file.replace(/^(?:\$PWD|\$ROOT|\$\{?GITHUB_WORKSPACE\}?|\$\{\{ github\.workspace \}\})\//, '')))
    const mount = mounts.find(dir => full === dir || full.startsWith(dir + '/'))
    return mount ? full.slice(mount.length + 1) || '.' : full
  }
  const matching = (cwd, glob) => { const re = toRegex(rel(cwd, glob)); return files.filter(file => re.test(file)) }

  function text(source, cwd, by) {
    for (const line of commands(source)) command(words(line), cwd, by)
  }
  function script(file, by) {
    if (!known.has(file) || seen.has(by + '\0' + file)) return
    seen.add(by + '\0' + file)
    text(read(file), '', by)
  }
  function npm(dir, name, by) {
    const pkg = rel(dir, 'package.json')
    if (!known.has(pkg)) return
    const scripts = JSON.parse(read(pkg)).scripts || {}
    for (const key of ['pre' + name, name, 'post' + name]) {
      if (scripts[key] && !seen.has([by, dir, key].join('\0'))) { seen.add([by, dir, key].join('\0')); text(scripts[key], dir, by) }
    }
  }
  function command(all, cwd, by) {
    // 去掉 if / ! / 环境变量,留下真正的命令
    let at = all.findIndex(word => /^(?:\S*\/)?(?:node|python3?|bash|sh|npm|npx)$/.test(word) || /\.sh$/.test(word))
    if (at < 0) return
    const tool = path.basename(all[at]), args = all.slice(at + 1)
    if (/\.sh$/.test(tool)) { script(rel(cwd, all[at]), by); return }
    if (tool === 'bash' || tool === 'sh') {
      const file = args.find(arg => !arg.startsWith('-'))
      if (file && file.endsWith('.sh')) { add(rel(cwd, file), by); script(rel(cwd, file), by) }
      return
    }
    if (tool === 'npm') {
      const prefix = args.indexOf('--prefix'), dir = prefix >= 0 ? rel(cwd, args[prefix + 1]) : cwd
      const run = args.indexOf('run')
      if (run >= 0) npm(dir, args[run + 1], by)
      else if (args.includes('test')) npm(dir, 'test', by)
      return
    }
    if (tool === 'npx') {
      const config = args[0] === 'playwright' && args[1] === 'test' && args.find(arg => arg.startsWith('--config='))
      if (!config) return
      const file = rel(cwd, config.slice(9)), match = /testMatch:\s*'([^']+)'/.exec(read(file))
      if (match) for (const hit of matching(path.posix.dirname(file), match[1])) add(hit, by)
      return
    }
    if (tool === 'node') {
      const file = args.find(arg => !arg.startsWith('-'))
      if (!file) return
      if (args.includes('--test')) {
        for (const arg of args.filter(arg => !arg.startsWith('-'))) for (const hit of matching(cwd, arg)) add(hit, by)
        return
      }
      const runner = RUNNERS[rel(cwd, file)]
      if (runner) for (const hit of runner(root)) add(hit, by)
      add(rel(cwd, file), by)
      return
    }
    // python:直接跑一份 / unittest 点名(文件或模块.类)/ unittest discover
    const m = args.indexOf('-m')
    if (m < 0) { const file = args.find(arg => !arg.startsWith('-')); if (file) add(rel(cwd, file), by); return }
    if (args[m + 1] !== 'unittest') return
    const rest = args.slice(m + 2)
    if (rest[0] === 'discover') {
      const value = flag => { const i = rest.indexOf(flag); return i < 0 ? null : rest[i + 1] }
      const dir = rel(cwd, value('-s') || '.'), like = toRegex(value('-p') || 'test*.py')
      for (const file of files) if (path.posix.dirname(file) === dir && like.test(path.posix.basename(file))) add(file, by)
      return
    }
    for (const arg of rest.filter(arg => !arg.startsWith('-'))) {
      if (arg.endsWith('.py')) add(rel(cwd, arg), by)
      else {
        const parts = arg.split('.')
        for (let n = parts.length; n > 0; n--) { const file = rel(cwd, parts.slice(0, n).join('/') + '.py'); if (known.has(file)) { add(file, by); break } }
      }
    }
  }
  for (const flow of workflows) {
    const yaml = read(flow)
    mounts = checkouts(yaml)
    for (const { text: source, cwd } of runBlocks(yaml)) text(source, cwd, path.basename(flow))
  }
  return hits
}

function audit(root = ROOT, files = tracked(root)) {
  const tests = files.filter(isTest).sort()
  const hits = collected(root, files, files.filter(file => /^\.github\/workflows\/[^/]+\.ya?ml$/.test(file)))
  return { tests, hits, missed: tests.filter(file => !hits.has(file)) }
}

if (require.main === module) {
  const { tests, hits, missed } = audit()
  const by = {}
  for (const names of hits.values()) for (const name of names) by[name] = (by[name] || 0) + 1
  console.log(`测试文件 ${tests.length} 份`)
  for (const [name, n] of Object.entries(by).sort((a, b) => b[1] - a[1])) console.log(`  ${name} 收走 ${n} 份`)
  if (missed.length) {
    console.error(`✗ ${missed.length} 份没有任何工作流会跑:`)
    for (const file of missed) console.error('  ' + file)
    process.exitCode = 1
  } else console.log('✓ 每一份都有工作流会跑')
}
module.exports = { audit, collected, commands, isTest, runBlocks }
