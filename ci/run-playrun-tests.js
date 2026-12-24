#!/usr/bin/env node
'use strict'
// 用法:node ci/run-playrun-tests.js <node|browser> <第几片> <共几片>。跑哪些由 .ci-impact.json 定(整套、影响面同一份)。
const fs = require('node:fs')
const path = require('node:path')
const cp = require('node:child_process')
const { matrix, slice } = require('./playrun-manifest')
const root = path.resolve(__dirname, '..')

const [kind, shard, of] = [process.argv[2], Number(process.argv[3]), Number(process.argv[4])]
const rows = JSON.parse(fs.readFileSync(path.join(root, '.ci-impact.json'), 'utf8')).playrun
if (!matrix(rows).some(row => row.kind === kind && row.shard === shard && row.of === of)) throw new Error('invalid playrun partition')
const files = slice(rows, { kind, shard, of })
console.log(`playrun ${kind} ${shard}/${of}: ${files.length} files`)
const child = cp.spawn(process.execPath, ['--test', `--test-timeout=${kind === 'browser' ? 240000 : 180000}`,
  ...files.map(file => path.join(root, file))], { cwd: path.join(root, 'chengyinhub-xcx'), stdio: 'inherit' })
// 和 run-mini-tests.js 一样:模块初始化卡住、句柄没关,Node 自己的计时管不到
const timer = setTimeout(() => {
  console.error('playrun partition exceeded 10 minutes')
  child.kill('SIGKILL')
}, 10 * 60 * 1000)
child.on('error', error => { clearTimeout(timer); console.error(error); process.exitCode = 1 })
child.on('exit', (code, signal) => { clearTimeout(timer); process.exitCode = signal ? 1 : code })
