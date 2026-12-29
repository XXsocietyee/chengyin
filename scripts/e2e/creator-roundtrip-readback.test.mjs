import test from 'node:test'
import assert from 'node:assert/strict'
import { verify, main } from './creator-roundtrip-readback.mjs'

function fixture() {
  const origin = 'http:' + '//127.0.0.1:9876'
  const env = { K7_TEST_ORIGIN: origin, K7_APPROVED_TEST_ORIGIN: origin, K7_TARGET: 'isolated-test-vps',
    K7_AUTHOR: 'synthetic-a', K7_OLD: 'synthetic-b', K7_NEW: 'synthetic-c' }
  const station = { chapterId: 3, nodeId: 8, nodeName: '合成乙' }
  const old = { ...station, nodeId: 7, nodeName: '合成甲' }
  const spec = { topicId: 2, dice: false, author: { isDraft: false, chapters: [{ name: '合成章' }] },
    current: { contentRevisionId: 4, stations: [station] }, old: { stations: [old, station] },
    progress: { sessionId: 60, currentNodeId: 8, done: [7] } }
  const saved = { topic: { id: 2 }, isDraft: false, chapters: [{ id: 3, name: '合成章', cmsTopicNodeList: [{ id: 8 }] }] }
  const capture = { topicId: 2, routeState: { sessionId: '60', currentNodeId: 8, nodeStates: {7:'COMPLETED',8:'PLAYABLE'} },
    nodes: [{...old,done:true},{...station,done:false}] }
  const replies = [saved, { topicId:2, status:'REVISION', ...structuredClone(spec.current) },
    { topicId:2, status:'RUN_SNAPSHOT', ...structuredClone(spec.old) }]
  const calls = []
  async function send(r) {
    calls.push(r)
    return { code: 200, data: replies[calls.length-1] }
  }
  return { env, spec, capture, replies, calls, send }
}

for (const dice of [false,true]) test('版本和进度分开读 ' + dice, async () => {
  const f=fixture()
  f.spec.dice=dice
  f.replies[0].journeyRules=JSON.stringify({diceRun:{enabled:dice}})
  await verify(f)
  assert.deepEqual(f.calls.map(r=>[r.method,r.path,r.token]), [
    ['POST','/api/topic/author-saved-detail',f.env.K7_AUTHOR],
    ['GET','/api/play/content-manifest?topicId=2',f.env.K7_NEW],
    ['GET','/api/play/content-manifest?topicId=2',f.env.K7_OLD]])
  assert.equal(f.calls[0].body,'id=2')
})
test('草稿只读作者',async()=>{
  const f=fixture()
  f.replies[0].isDraft=f.spec.author.isDraft=true
  delete f.spec.progress
  delete f.capture
  await verify(f)
  assert.equal(f.calls.length,1)
})
for (const [title,change] of Object.entries({
  '非回环': f=>f.env.K7_TEST_ORIGIN=f.env.K7_APPROVED_TEST_ORIGIN='https:'+'//example.invalid',
  '回环伪装': f=>f.env.K7_TEST_ORIGIN=f.env.K7_APPROVED_TEST_ORIGIN='http:'+'//127.1:9999',
  '非测试': f=>delete f.env.K7_TARGET,
  '批准目标不符': f=>f.env.K7_APPROVED_TEST_ORIGIN+='1',
  '相同玩家': f=>f.env.K7_NEW=f.env.K7_OLD,
  '缺令牌': f=>delete f.env.K7_OLD,
  '参数污染': f=>f.spec.topicId='2&x=1'
})) test(title,async()=>{
  const f=fixture()
  change(f)
  await assert.rejects(verify(f))
  assert.equal(f.calls.length,0)
})
for (const [title,change] of Object.entries({
  '串主题': f=>f.replies[2].topicId=3,
  '错章': f=>f.replies[1].stations[0].chapterId=2,
  '新旧反转': f=>f.replies[2].stations.reverse(),
  '旧局退回在线': f=>f.replies[2].status='ONLINE_LEGACY',
  '重复站': f=>f.replies[2].stations[1]=f.replies[2].stations[0],
  '未发': f=>f.replies[0].isDraft=true,
  '章名丢失': f=>delete f.replies[0].chapters[0].name,
  '进度丢失': f=>f.capture.nodes[0].done=false,
  '换局': f=>f.capture.routeState.sessionId=61,
  '已过站又开放': f=>f.capture.routeState.nodeStates[7]='PLAYABLE',
  '缺进度文件': f=>delete f.capture,
  '失效凭据': f=>f.send=async()=>({code:401,msg:'sensitive'}),
})) test(title,async()=>{
  const f=fixture()
  change(f)
  await assert.rejects(verify(f))
})
test('不打印异常和响应',async()=>{
  const f=fixture()
  const log=[]
  const status=await main({...f,send:async()=>{throw Error('sensitive')}},s=>log.push(s))
  assert.equal(status,1)
  assert.equal(log.length,1)
  assert.doesNotMatch(log[0],/sensitive|synthetic|合成/)
})
test('真实传输适配器拒绝重定向且不重试', async t => {
  const http = (await import('node:http')).default
  const { EventEmitter } = await import('node:events')
  const f = fixture()
  delete f.send
  const request = t.mock.method(http, 'request', (options, cb) => {
    assert.equal(options.path, '/api/topic/author-saved-detail')
    assert.equal(options.agent, false)
    const req = new EventEmitter()
    req.end = () => cb({ statusCode: 302, destroy() {} })
    return req
  })
  await assert.rejects(verify(f), /拒绝跳转/)
  assert.equal(request.mock.callCount(), 1)
})
