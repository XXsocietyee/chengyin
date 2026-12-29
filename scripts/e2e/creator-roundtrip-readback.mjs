// 只读。/nodes 会建局，进度只核协调人已有的合成响应。
import http from 'node:http'
import { isIPv4 } from 'node:net'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

class Failure extends Error {}
function check(ok, message) {
  if (!ok) throw new Failure(message)
}
function id(x) {
  check((typeof x === 'string' || Number.isSafeInteger(x)) && /^[1-9]\d*$/.test(x), '无效标识')
  return String(x)
}
function target(env) {
  const raw = env.K7_TEST_ORIGIN
  const denied = '拒绝目标，请核实测试机与批准的回环端口'
  check(env.K7_TARGET === 'isolated-test-vps' && raw && raw === env.K7_APPROVED_TEST_ORIGIN, denied)
  const url = new URL(raw)
  check(raw === url.origin && url.protocol === 'http:' && isIPv4(url.hostname) &&
    url.hostname.split('.')[0] === '127' && Number(url.port) >= 1024, denied)
  return url
}
function request({ url, token, path, method, body }) {
  return new Promise((resolve, reject) => {
    const headers = { Authorization: ['Bearer', token].join(' '), Accept: 'application/json' }
    if (body) headers['Content-Type'] = 'application/x-www-form-urlencoded'
    const req = http.request({ hostname: url.hostname, port: url.port, method, path, agent:false, headers,
      signal: AbortSignal.timeout(12000) }, res => {
      if (res.statusCode !== 200) {
        res.destroy()
        return reject(new Failure('HTTP 失败，拒绝跳转，检查鉴权和测试服务'))
      }
      let data = ''
      res.setEncoding('utf8')
      res.on('error', reject)
      res.on('data', part => {
        data += part
        if (data.length > 8 * 1024 * 1024) res.destroy(new Failure('响应过大'))
      })
      res.on('end', () => {
        try { resolve(JSON.parse(data)) } catch { reject(new Failure('响应不是 JSON')) }
      })
    })
    req.on('error', reject)
    req.end(body)
  })
}

// 对象逐键比对，数组顺序、长度都必须一致。允许额外的服务端对象字段。
function compare(actual, wanted, label) {
  if (wanted === null || typeof wanted !== 'object') return check(actual === wanted, label)
  check(actual && typeof actual === 'object' && Array.isArray(actual) === Array.isArray(wanted), label)
  if (Array.isArray(wanted)) check(actual.length === wanted.length, label)
  for (const [key, value] of Object.entries(wanted)) {
    check(Object.hasOwn(actual,key), label)
    compare(actual[key], value, label)
  }
}
function stations(rows) {
  check(Array.isArray(rows) && rows.length, '缺站表')
  const ids = new Map()
  for (const r of rows) {
    const key = id(r.nodeId)
    check(!ids.has(key), '重复站')
    ids.set(key, id(r.chapterId))
  }
  return ids
}
function progress(data, expected, frozen, topic) {
  const label = '旧局进度或站章关联不符'
  check(data && id(data.topicId) === topic, label)
  const route = data.routeState
  const current = id(expected.currentNodeId)
  check(id(route.sessionId) === id(expected.sessionId) && id(route.currentNodeId) === current, label)
  const visible = stations(data.nodes)
  for (const [node, chapter] of visible) check(frozen.get(node) === chapter, label)
  check(visible.has(current) && route.nodeStates[current] === 'PLAYABLE', label)
  const done = expected.done.map(id).sort()
  check(!done.includes(current), label)
  compare(data.nodes.filter(n => n.done === true).map(n => id(n.nodeId)).sort(), done, label)
  compare(Object.keys(route.nodeStates).filter(k => route.nodeStates[k] === 'COMPLETED').sort(), done, label)
  if (expected.fields) compare(data, expected.fields, '玩家附加字段不符')
}

export async function verify({ env, spec, capture, send = request }) {
  const url = target(env)
  const topic = id(spec.topicId)
  const draft = spec.author?.isDraft
  check(typeof draft === 'boolean' && typeof spec.dice === 'boolean' && spec.author.chapters?.length,
    '缺草稿状态、骰子开关或章节预期')
  const tokens = draft ? [env.K7_AUTHOR] : [env.K7_AUTHOR, env.K7_NEW, env.K7_OLD]
  check(tokens.every(t => t && !/\s/.test(t)) && new Set(tokens).size === tokens.length, '需不同且有效的测试凭据')
  check(!!spec.progress === !!capture && !(draft && capture), '进度预期与回包文件需成对提供，仅限发布态')
  async function read(token, path, body) {
    const reply = await send({ url, token, method: body ? 'POST' : 'GET', path, body })
    check(reply?.code === 200 && reply.data, '读取被拒，请核作者权限、登录状态和玩家通行证')
    return reply.data
  }
  const author = await read(env.K7_AUTHOR, '/api/topic/author-saved-detail', 'id=' + topic)
  check(id(author.topic.id) === topic, '作者主题不符')
  for (const field of ['journeyRules','journeyStory','castConfig','themeRuntimeConfig']) {
    if (typeof author[field] === 'string' && author[field]) author[field] = JSON.parse(author[field])
  }
  check((author.journeyRules?.diceRun?.enabled === true) === spec.dice, '骰子开关不符')
  compare(author, spec.author, '作者稿字段、顺序或发布状态不符')
  if (draft) return '仅作者草稿核对通过'
  const path = '/api/play/content-manifest?topicId=' + topic
  for (const [token, status, expected] of [
    [env.K7_NEW,'REVISION',spec.current], [env.K7_OLD,'RUN_SNAPSHOT',spec.old]
  ]) {
    const m = await read(token,path)
    check(id(m.topicId) === topic && m.status === status, '主题或清单来源不符，核对旧局快照和新局准入')
    const map = stations(m.stations)
    stations(expected.stations)
    compare(m, expected, status + ' 修订或站序不符')
    if (status === 'REVISION') {
      id(expected.contentRevisionId)
      const nodes = author.chapters.flatMap(c => c.cmsTopicNodeList.map(n => ({nodeId:n.id, chapterId:c.id})))
      const saved = stations(nodes)
      check(saved.size === map.size && [...map].every(([k,v]) => saved.get(k) === v), '作者与新修订站章不对应')
    } else if (capture) progress(capture, spec.progress, map, topic)
  }
  return '作者稿、新修订、旧局快照通过。' + (capture ? '已核本地进度回包' : '未核玩家进度')
}
export async function main(args, log = console.log) {
  try {
    const env = process.env
    const file = name => JSON.parse(readFileSync(name, 'utf8'))
    log(await verify(args ?? { env, spec:file(env.K7_SPEC), capture:env.K7_CAPTURE ? file(env.K7_CAPTURE) : null }))
    return 0
  } catch (e) {
    log(e instanceof Failure ? e.message : '读取失败，请检查测试环境、文件格式、响应结构及超时')
    return 1
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exitCode = await main()
