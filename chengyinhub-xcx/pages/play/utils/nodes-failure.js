'use strict'

const routeCache = require('./route-offline-cache.js')
const freeCache = require('./fe-story-cache.js')
const { isCarol } = require('../../../utils/xmas-gate.js')
const { toTimestamp } = require('../../../utils/datetime.js')
const { id } = require('./orient-score-view.js')
const { normalizeLook, lookClass } = require('./theme-look.js')
const { applyRouteStateToNodes, resolveNextRouteNode } = require('./play-route-state.js')
const { chapterReadState } = require('./chapter-trail.js')
const { chapterItems } = require('./story-continuous.js')
const print = require('./story-print.js')
const outages = [408, 500, 502, 503, 504]
const refusals = [2, 401, 402, 403, 410]
const denied = d => d && (d.registered === false || d.playable === false || d.leadSpectator === true)

// 只给节点读保留 HTTP 状态。登录失败也走 fail，不能一概当成断网。
function failed(url, result, body, status) {
  if (url !== '/api/play/nodes') return result
  const b = body || {}
  if (!status && !b.code && !b.reason && !b.errorCode && !b.err && !denied(b.data) && !b.msg && !b.message && result.netFail) return result
  return { ...result, netFail: false, status: Number(status || 0), upstreamCode: b.code,
    errorCode: b.errorCode || b.err || b.reason, refused: !!denied(b.data), msg: b.msg || b.message || result.msg }
}

function temporary(r) {
  if (r.code == 200 || denied(r.data) || r.refused || r.errorCode || r.err || r.reason || r.obsolete) return false
  const code = Number(r.upstreamCode || r.code)
  if (r.netFail && !r.status && !r.httpFail) return (r.code === 'fail' || r.code == null) && !r.upstreamCode
  if (r.code !== 'fail' && !outages.includes(Number(r.code))) return false
  if (r.status && !outages.includes(r.status)) return false
  if (r.upstreamCode != null && r.upstreamCode !== '' && !outages.includes(code)) return false
  return !!(r.status || r.httpFail || outages.includes(code)) &&
    /^(服务暂不可用|服务暂时不可用|服务异常|Bad Gateway|Service Unavailable|Gateway Timeout|Internal Server Error|Request Timeout)([，,。 ]*请稍后重试)?$/i.test(String(r.msg || '').trim())
}

function matches(page, scope, d) {
  if (!d || !id(scope.memberId) || !id(d.topicId) || d.carol || isCarol(d.topicId) || denied(d)) return false
  if (scope.activityId && !id(scope.activityId)) return false
  if (scope.topicId && id(d.topicId) !== id(scope.topicId)) return false
  if (d.activityId && id(d.activityId) !== id(scope.activityId)) return false
  if (d.expiresAt && !(toTimestamp(d.expiresAt) > Date.now())) return false
  const opt = page.options || {}
  const run = (d.routeState || {}).sessionId || d.runKey || d.runId
  const expected = [scope.routeSessionId, page.data.routeSessionId, page._serverRunKey, opt.routeSessionId, opt.sessionId, opt.runKey]
  if (!id(run) && !(d.readOnly && run === 'history')) return false
  if (d.runKey && (!id(d.runKey) || id(d.runKey) !== id(run))) return false
  return expected.every(v => v == null || v === '' || (id(v) && id(v) === id(run)))
}

// 只交给阅读面已解锁的文字。沿用章节与站点的截断规则，不把副本交给在线开局流程。
function paragraphs(d) {
  const state = d.routeState || {}
  const nodes = applyRouteStateToNodes(d.nodes, state).filter(n => n && !n.locked && !n.storyLocked &&
    !['HIDDEN', 'DISCOVERED_LOCKED'].includes(n.routeNodeState) &&
    !['HIDDEN', 'DISCOVERED_LOCKED'].includes((state.nodeStates || {})[n.nodeId])).map(n => {
    const status = (state.nodeStates || {})[n.nodeId]
    return { ...n, done: status ? status === 'COMPLETED' : n.done === true }
  })
  const next = resolveNextRouteNode(nodes, state)
  const result = []
  const format = d.diceRun && d.diceRun.enabled ? print.text : s => s
  for (const c of d.chapters || []) {
    if (!c || c.locked || c.chapterLocked || c.ending) continue
    const card = { ...c, id: c.chapterId == null ? c.id : c.chapterId }
    if (card.blocks && !Array.isArray(card.blocks)) continue
    const access = chapterReadState(card, nodes)
    if (access !== 'completed' && !(access === 'available' && (card.opening || next && String(next.chapterId) === String(card.id)))) continue
    const cut = (card.blocks || []).findIndex(b => b && (b.type === 'branch' || b.locked || b.storyLocked))
    if (cut >= 0) card.blocks = card.blocks.slice(0, cut).filter(b => b && !(b.type === 'cap' && b.cap === 'end'))
    if (cut >= 0 && !card.blocks.length) break
    const lines = chapterItems(card, nodes, null, null, false, null, true)
      .filter(it => it.kind === 'text').map(it => format(it.text))
    if (lines.length) result.push({ id: card.id, name: format(c.name || ''), text: lines.join('\n\n') })
    if (cut >= 0 || access !== 'completed') break
  }
  return result
}

function forgetFree(page) {
  const key = freeCache.keyOf(page._runSessionScope())
  if (key) try { wx.removeStorageSync(key) } catch (_) {}
}

function receive(page, r) {
  const d = page.data
  if (d.isPreview || d.isMock || d.carol || isCarol(d.topicId) || r.offlineCopy) return false
  if (!temporary(r)) {
    if (d.nodeFailure) page.setData({ nodeFailure: null })
    if (refusals.includes(Number(r.status || r.code)) || refusals.includes(Number(r.upstreamCode)) ||
      denied(r.data) || r.refused || /无权限|无权访问|禁止访问|未报名|权限不足/.test(r.msg || '')) {
      const scope = page._runSessionScope()
      routeCache.forget(scope)
      // 票过期（402）先留着：过期的集章册要靠它认出锁着的章，只读历史也读不到时页面再叫 forgetFree
      if (Number(r.code) !== 402 || temporary(r)) forgetFree(page)
    }
    if (r.netFail) {
      page.setData({ loading: false, emptyTip: '加载失败，请重试', emptyKind: 'error' })
      return true
    }
    return false
  }
  if (page._keepShownOnNetFail({ netFail: true })) {
    if (d.storyGate && !d.storyExpired) page.setData({ storyOffline: true })
    return true
  }
  const scope = page._runSessionScope()
  const ticket = ((getApp() || {}).globalData || {}).enterTicket
  const topic = ticket && id(ticket.owner) && id(ticket.owner) === id(scope.memberId) && id(ticket.topicId) === id(scope.topicId)
    ? (ticket.row || {}).cmsTopic : null
  let copy, chapters = []
  try {
    const free = freeCache.read(scope)
    const route = routeCache.read(scope)
    const mode = Number(d.serverMode || (topic && topic.productType))
    const hasFree = mode !== 1 && matches(page, scope, free) && Number(free.mode) === 2
    const hasRoute = mode !== 2 && matches(page, scope, route) && Number(route.mode) === 1
    if (hasFree && !hasRoute) {
      const book = freeCache.snapshot(free)
      if (book) {
        if (topic && topic.lookJson) page._applyLook(topic.lookJson)
        return page._applyFeStoryBook(book, { offline: true, expired: book.readOnly })
      }
    }
    if (hasRoute && !hasFree) {
      copy = route
      chapters = paragraphs(route)
    }
  } catch (_) { /* 损坏的本地副本不可读 */ }
  const raw = (topic && topic.lookJson) || (copy && copy.look)
  const theme = raw ? lookClass(normalizeLook(raw)) + ((copy && copy.diceRun || {}).enabled || topic && topic.diceOn ? ' look-dice' : '') : d.lookClass
  page._routeOfflineCopy = !!chapters.length
  page.setData({ loading: false, emptyKind: 'error', emptyTip: r.netFail ? '网络异常，请重试' : '服务暂不可用',
    lookClass: theme, nodeFailure: { chapters }, routeCopy: false, routeCopyAt: '' })
  if (page._skyIco) page._skyIco()
  return true
}

// 处理回包时抛错不代表断网。已收到的拒绝和失效身份都不能回落到缓存。
function rejected(page, err, received) {
  if (page.data.carol || isCarol(page.data.topicId)) return false
  if (!received && err && (err.netFail || err.httpFail) && receive(page, err)) return true
  page.setData({ loading: false, nodeFailure: null, emptyTip: '加载失败，请重试', emptyKind: 'error' })
  return true
}

module.exports = { forgetFree, failed, receive, rejected }
