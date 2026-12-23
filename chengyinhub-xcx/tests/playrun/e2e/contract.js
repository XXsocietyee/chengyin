'use strict'
// 找合同目录：DICE_CONTRACT 指定的 → 仓库里的 → 从 origin/dice/m2-contract 取到临时目录（还没合进来以前）
const fs = require('fs'), os = require('os'), path = require('path'), { execFileSync } = require('child_process')
const ROOT = path.resolve(__dirname, '../../../..')
const FILES = ['mock-server.js', 'rules.js', 'samples.json']
const full = (d) => FILES.every((f) => fs.existsSync(path.join(d, f)))

function find() {
  const env = process.env.DICE_CONTRACT
  if (env) { if (full(path.resolve(env))) return path.resolve(env); throw new Error('DICE_CONTRACT 里缺文件：' + env) }
  const own = path.join(ROOT, 'contract/dice-run')
  if (full(own)) return own
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'dice-contract-'))
  FILES.forEach((f) => fs.writeFileSync(path.join(tmp, f), execFileSync('git', ['show', 'origin/dice/m2-contract:contract/dice-run/' + f], { cwd: ROOT, maxBuffer: 1 << 24 })))
  return tmp
}
/** 每次一台干净的假服务器：它的状态放在模块里，所以重新载入 */
function boot(dir) {
  const f = path.join(dir, 'mock-server.js')
  delete require.cache[require.resolve(f)]
  return require(f).call
}
module.exports = { ROOT, find, boot }
