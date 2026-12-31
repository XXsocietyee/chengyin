'use strict'
// 由 DiceNetworkMySqlIT 启动。只有 wx.request 的传输换成标准输入输出，响应全由 MockMvc 返回。
const assert = require('node:assert/strict')
const { createInterface } = require('node:readline')
const { createRequestClient } = require('../../../utils/transport/request-client.js')
const { createRunApi } = require('../../../pages/playrun/core/run-api.js')
const wire = require('../../../pages/playrun/components/run-stage/engine/wire.js')
const [scene, topicId, sessionId] = process.argv.slice(2)
const op = ({ end: 'roll', ball: 'heal' })[scene] || scene
const lines = createInterface({ input: process.stdin })
const queue = []
lines.on('line', line => queue.shift()(JSON.parse(line)))
function exchange({ method, url, data }) {
  return new Promise(resolve => {
    queue.push(resolve)
    process.stdout.write(JSON.stringify({ method, url, data }) + '\n')
  })
}

async function main() {
  let writes = 0
  const receipts = []
  const client = createRequestClient({
    getBaseUrl: () => '',
    wxRequest(r) {
      async function deliver() {
        const first = await exchange(r)
        assert.equal(first.code, 200, first.errorCode || first.msg)
        if (r.method === 'POST') {
          writes++
          // 微信只发了一次，同一个包送达两次。两份响应都丢掉。
          const duplicate = await exchange(r)
          assert.deepEqual(duplicate, first)
          receipts.push(first.data)
          const failure = { errMsg: 'request:fail timeout' }
          r.fail(failure)
          r.complete(failure)
        } else {
          const response = { data: first, statusCode: 200 }
          r.success(response)
          r.complete(response)
        }
      }
      deliver().catch(fail)
    }
  })
  const open = () => createRunApi({
    topicId, sessionId,
    send: (url, method, data) => new Promise((resolve, reject) => {
      client.send({ url, method, data, success: resolve, fail: reject, successStatusAbnormal: reject })
    })
  })
  const api = open()
  const before = await api.state()
  assert.equal(String(before.sessionId), sessionId)
  const args = op === 'heal' ? { what: 'sta', ball: scene === 'ball' ? 1 : 2 }
    : { at: scene === 'end' ? 'end' : 'mid' }
  const tap = () => wire.run(api, { op, args })
  const results = await Promise.all([tap(), tap()])
  assert.equal(writes, 1)
  for (const result of results) {
    assert.equal(result.ok, true, result.why)
    assert.deepEqual(result.run, receipts[0])
  }
  assert.equal(api.pending(), '')
  api.free()
  const reopened = open()
  const after = await reopened.state()
  assert.deepEqual(after, receipts[0])
  assert.equal(after.stateVersion, before.stateVersion + 1)
  if (scene === 'roll') assert.equal(after.mid.n, 8)
  if (scene === 'end') {
    assert.equal(after.end.n, 20)
    assert.equal(after.phase, 'DONE')
    assert.match(after.card.serial, /^[0-9]{6}$/)
  }
  if (op === 'reroll') {
    assert.equal(after.mid.n, 19)
    assert.equal(after.stat.sta, before.stat.sta - 1)
    assert.equal(after.mid.rerolls, before.mid.rerolls + 1)
  }
  if (op === 'accept') {
    assert.equal(after.mid.final, true)
    assert.equal(after.mid.n, before.mid.n)
  }
  if (op === 'nudge') {
    assert.equal(after.mid.nudges, before.mid.nudges + 1)
    assert.equal(after.stat.luck, before.stat.luck - 1)
  }
  if (op === 'heal') {
    assert.equal(after.heals.sta, before.heals.sta + 1)
    assert.equal(after.stat.sta, before.stat.sta + before.healTo.ball.n)
  }
  assert.equal(writes, 1)
  reopened.free()
}
function fail(error) {
  console.error(error)
  process.exit(1)
}
main().then(() => { lines.close(); process.stdin.pause() }, fail)
