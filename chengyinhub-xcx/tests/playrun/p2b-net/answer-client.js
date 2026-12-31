'use strict'
// DiceNetworkMySqlIT 在独立进程中取真实组件连点后的第一个请求，重复投递给判题接口。
const assert = require('node:assert/strict')
const { createRequestClient } = require('../../../utils/transport/request-client.js')
const [member, topicId, nodeId, sessionId] = process.argv.slice(2)
const outgoing = []
const client = createRequestClient({ getBaseUrl: () => '', getUserID: () => member,
  wxRequest: r => outgoing.push(r) })
const app = { globalData: {}, getUserID: () => member, sendRequest: r => client.send(r) }
global.getApp = () => app
global.wx = { setStorageSync() {} }
let game
global.Component = config => {
  game = { ...config.methods, setData(patch) { Object.assign(this.data, patch) },
    data: { ...config.data, topicId, activityId: 0, node: { nodeId },
      state: { sessionId, nodeId, version: 0, ownerId: member, ownerType: 1 } } }
}
require('../../../pages/play/components/advanced-game/index.js')
game.action('SUBMIT_QA', { optionId: 'a' })
game.action('SUBMIT_QA', { optionId: 'a' })
assert.equal(outgoing.length, 1)
assert.equal(outgoing[0].method, 'POST')
assert.equal(outgoing[0].url, '/api/play/advanced/action')
assert.ok(JSON.parse(outgoing[0].data).idempotencyKey)
process.stdout.write(outgoing[0].data)
