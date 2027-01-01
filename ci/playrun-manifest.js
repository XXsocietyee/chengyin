#!/usr/bin/env node
'use strict'
// tests/unit 以外的小程序测试(玩法组件自带的 test/、tests/playrun)和 tools 下的 node 测试。
// 按目录收,不点名:新加一个目录不用来这里登记。影响面、分片跑法、漏网检查都用这一份。
const fs = require('node:fs')
const path = require('node:path')
const ROOT = path.resolve(__dirname, '..')
const GLOBS = ['chengyinhub-xcx/**/*.test.{js,cjs,mjs}', 'tools/**/*.test.{js,cjs,mjs}']
const PER_SHARD = 8     // 一片几份,量过以后定:每片一分钟左右
const MAX_SHARDS = 20

function discover(root = ROOT) {
  const files = new Set(GLOBS.flatMap(glob => fs.globSync(glob, { cwd: root, exclude: name => name === 'node_modules' })))
  return [...files].map(file => file.split(path.sep).join('/'))
    .filter(file => !file.startsWith('chengyinhub-xcx/tests/unit/')).sort()
    .map(file => ({ file, browser: needsBrowser(path.join(root, file)) }))
}

/** 顺着相对 require 走,碰到 playwright 就是要浏览器的 */
function needsBrowser(file, seen = new Set()) {
  if (seen.has(file)) return false
  seen.add(file)
  const source = fs.readFileSync(file, 'utf8')
  if (/['"]playwright(?:-core)?['"]/.test(source)) return true
  for (const [, name] of source.matchAll(/\b(?:require|import)\s*\(\s*['"](\.[^'"]+)['"]\s*\)/g)) {
    const base = path.resolve(path.dirname(file), name)
    const hit = [base, base + '.js', path.join(base, 'index.js')].find(p => fs.existsSync(p) && fs.statSync(p).isFile())
    if (hit && /\.[cm]?js$/.test(hit) && needsBrowser(hit, seen)) return true
  }
  return false
}

/** 分片表:要浏览器的和不要的分开,合起来不超过 20 片 */
function matrix(rows) {
  const cut = (kind, list, most) => {
    const of = Math.min(most, Math.ceil(list.length / PER_SHARD))
    return Array.from({ length: of }, (_, i) => ({ kind, shard: i + 1, of }))
  }
  const browser = cut('browser', rows.filter(row => row.browser), 8)   // 4 片时每片都顶到 10 分钟(2026-12-24 实测)
  return [...cut('node', rows.filter(row => !row.browser), MAX_SHARDS - browser.length), ...browser]
}

/** 某一片跑哪几份 */
const slice = (rows, { kind, shard, of }) => rows.filter(row => row.browser === (kind === 'browser'))
  .filter((_, i) => {
    // 浏览器每发完一轮换下一片起头，拆开排序后等间隔的慢测试。
    const offset = kind === 'browser' ? Math.floor(i / of) : 0
    return (i + offset) % of === shard - 1
  }).map(row => row.file)

// 同片并跑会让开场实测丢帧，也会让结局路线图的软件渲染超时。保留原分片、帧数和时限。
function passesFor(files) {
  const timed = /\/tests\/playrun\/(?:story-open\/|(?:fly-film\/map-done|last-roll\/soon)\.test\.js$)/
  const shared = [], alone = []
  for (const file of files) {
    if (timed.test(file)) alone.push([file])
    else shared.push(file)
  }
  return shared.length ? [shared, ...alone] : alone
}

module.exports = { GLOBS, MAX_SHARDS, discover, matrix, needsBrowser, slice, passesFor }
