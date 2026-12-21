const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

function client(request, env = {}, hostname = '127.0.0.1') {
  const source = fs.readFileSync(path.join(__dirname, '../../src/api/business/studioTest.js'), 'utf8')
    .replace(/^import .*$/gm, '').replace(/^export /gm, '')
  return new Function('request', 'process', 'location', source + '\nreturn {studioRead, studioWrite}')(
    request, { env: { NODE_ENV: 'development', VUE_APP_STUDIO_TEST_PORT: '8099', VUE_APP_BASE_API: '/dev-api', ...env } }, { hostname })
}

test('运营台仅在本机指定 TEST 转发和对应的读写路径工作', async () => {
  const calls = []
  const request = async config => { calls.push(config); return {code: 200, data: {items: []}} }
  for (const env of [{NODE_ENV:'production'}, {VUE_APP_STUDIO_TEST_PORT:''}, {VUE_APP_BASE_API:'/prod-api'}]) {
    await assert.rejects(client(request, env).studioRead('submission-review/queue'))
  }
  await assert.rejects(client(request, {}, 'example.invalid').studioWrite('public-review/decide', {}))
  const board = client(request)
  for (const path of ['constructor/status','trial/seal','trial/status?x=1','trial/status/extra','../audit']) {
    await assert.rejects(board.studioRead(path))
  }
  await assert.rejects(board.studioWrite('publisher-review/queue', {}))
  assert.deepEqual(await board.studioRead('submission-review/queue'), {items:[]})
  assert.equal(calls.length, 1)
  assert.equal(calls[0].url, '/business/studio/submission-review/queue')
})

test('不持久化审核正文，不并发重复提交，不把空回执报成成功', async () => {
  let finish
  const board = client(config => {
    assert.equal(config.headers.repeatSubmit, false)
    return new Promise(resolve => { finish = resolve })
  })
  const first = board.studioWrite('trial/seal', {})
  await assert.rejects(board.studioWrite('trial/seal', {}))
  finish({code:200})
  await assert.rejects(first)
  const retry = board.studioWrite('trial/seal', {})
  finish({code:200,data:{result:{stage:'SEALED'}}})
  assert.equal((await retry).result.stage, 'SEALED')
})
