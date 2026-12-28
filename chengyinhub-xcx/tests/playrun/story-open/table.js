'use strict'
// 真手机上报的两条（第 11、15 条）：封面到字中间不空；字第一次看得见就站在最后的位置。真浏览器里每 50 毫秒量一次，量法见 stand.js。
const test = require('node:test'), assert = require('node:assert/strict'), { spawnSync } = require('node:child_process'), path = require('node:path')
const { WAYS } = require('./stand.js')
module.exports = (look) => { for (const way of WAYS) test(`${look} ${way}：不空、不挪`, (t) => {
  // 假服务器是一份全局状态，一段一个进程
  const out = spawnSync(process.execPath, [path.join(__dirname, 'stand.js'), look, way], { encoding: 'utf8', timeout: 90000, env: { ...process.env, OPEN_DIR: path.join(require('node:os').tmpdir(), 'story-open-' + process.pid) } })
  assert.equal(out.status, 0, out.stderr); const r = JSON.parse(out.stdout.slice(out.stdout.indexOf('{'))); t.diagnostic(out.stdout.trim())
  assert.ok(r.seen > 20, '故事页的章名没出来'); assert.ok(r.move <= 1, '章名挪了 ' + r.move + ' 像素'); assert.deepEqual(r.blank, [], '屏上空了：[哪一刻, 多久]'); assert.deepEqual(r.err, [])
  if (['第一章', '第二章', '重进'].includes(way)) assert.ok(r.titleDiff >= 60, '章名像素明暗差太小（可能被遮罩切掉或同色）：' + r.titleDiff)
}) }
