'use strict'
// 没开掷骰的主题：和没有掷骰代码以前（BASE）走同一串，比请求、页面字段、正文。
// ROOT=<被审> BASE=<没有掷骰的旧提交检出> node review/scripts/6-plain-theme.js
const path = require('node:path'), { execFileSync } = require('node:child_process')
const CH = [[1, 2], [3, 4], [5, 6], [7, 8]]
async function walk(root) {
  const H = require(path.join(root, 'chengyinhub-xcx/tests/helpers/route-playthrough-page.js')), sleep = (n) => new Promise((r) => setTimeout(r, n)), log = [], done = new Set(), out = []
  const body = () => { const nodes = [].concat(...CH.map((ids, i) => ids.map((n) => ({ nodeId: 9000 + n, chapterId: 701 + i, sortId: n, name: '第' + n + '站', done: done.has(n), hookText: '', advancedConfigJson: null })))), next = nodes.find((n) => !n.done)
    return { code: 200, data: { mode: 1, topicId: 9, topicName: '旧主题', productType: 2, registered: true, playable: true, look: null, nodes, chapters: CH.map((ids, i) => ({ chapterId: 701 + i, name: '第' + (i + 1) + '章', sortId: i, blocks: [{ type: 'text', key: 'o' + i, content: '第' + (i + 1) + '章开头。' }].concat(...ids.map((n) => [{ type: 'node', nodeId: 9000 + n }, { type: 'text', key: 't' + n, content: '走过第' + n + '站。' }])) })),
      routeState: { routeMode: 'LINEAR', status: next ? 'ACTIVE' : 'COMPLETED', sessionId: 's1', version: done.size + 1, currentNodeId: next ? next.nodeId : null, recommendedNodeId: next ? next.nodeId : null, nodeStates: Object.fromEntries(nodes.map((n) => [n.nodeId, n.done ? 'COMPLETED' : 'PLAYABLE'])), thoughts: [], opening: null } } } }
  H.installGlobals(); Object.assign(global.wx, { onError() {}, offError() {}, onNetworkStatusChange() {}, offNetworkStatusChange() {} }); global.getCurrentPages = () => []
  const app = { globalData: {}, getAuthorization: () => 't', getUserID: () => 1, getRequestErrorMessage: (r, m) => m, sendRequest: (r) => { log.push(r.method + ' ' + r.url + ' ' + JSON.stringify(r.data || {}).replace(/"[0-9a-f-]{36}"/g, '"uuid"').replace(/\d{13}/g, 'time')); setImmediate(() => r.success(r.url === '/api/play/nodes' ? body() : { code: 200, data: null })) } }
  global.getApp = () => app; const cfg = H.loadPageConfig(), page = H.makePage(cfg, { topicId: 9, kind: 'x' })
  page._fbRunStart = page._restoreRunSession = page.loadTeamProgress = page._loadPlayerGameModule = page.refreshThemeBackpack = page.loadHudCharacter = page.loadSessionStats = () => {}
  const snap = (at) => out.push({ at, keys: Object.keys(page.data).sort(), paras: (page.data.chapterParas || []).map((p) => Object.keys(p).sort().join() + '｜' + p.kind + '｜' + (p.text || p.name || '')), chapter: (page.data.chapter || {}).id, prior: (page.data.chapterPrior || []).map((c) => c.id), finish: !!page.data.showFinish, screen: page.data.screen, full: !!page.data.chapterFull, intro: !!(page.data.storyIntro || {}).show })
  page.loadData(true); await sleep(60); snap('进来'); if (page.data.storyIntro && page.data.storyIntro.show) { page.startStoryIntro(); await sleep(900) } else page.openChapterFull(); await sleep(200); if (page.data.chapterGate.show) page.continueChapterGate(); await sleep(1500); snap('读')   // 照玩家那样点「出发」、过章节门
  for (let n = 1; n <= 8; n++) { if (page._chapterTrailNext) { page.onStoryDone(); await sleep(120) } done.add(n); page.loadData(); page.loadData(); await sleep(220); snap('走完' + n) }
  page.onStoryDone(); page.onStoryDone(); await sleep(200); snap('通关'); return { log, out }
}
if (process.argv[2] === 'one') walk(process.argv[3]).then((r) => { process.stdout.write('@@' + JSON.stringify(r)); process.exit(0) }, (e) => { console.error(e); process.exit(1) })
else {
  const get = (d) => JSON.parse(execFileSync(process.execPath, [__filename, 'one', path.resolve(d)], { maxBuffer: 1 << 28, encoding: 'utf8' }).split('@@').pop())
  const a = get(process.env.BASE), b = get(process.env.ROOT); let bad = 0; const say = (ok, t) => { if (!ok) bad += 1; console.log((ok ? '好　' : '坏　') + t) }
  const d = (x, y) => y.filter((k) => !x.includes(k))
  say(JSON.stringify(a.log) === JSON.stringify(b.log), '请求逐条一样：旧 ' + a.log.length + ' 条，新 ' + b.log.length + ' 条' + (JSON.stringify(a.log) === JSON.stringify(b.log) ? '' : '；多的 ' + d(a.log, b.log).slice(0, 5) + '；少的 ' + d(b.log, a.log).slice(0, 5)))
  const more = d(a.out[0].keys, b.out[0].keys), less = d(b.out[0].keys, a.out[0].keys); console.log('页面初始字段：多 ' + (more.join() || '没有') + '；少 ' + (less.join() || '没有'))
  a.out.forEach((x, i) => { const y = b.out[i], f = (q) => JSON.stringify(Object.assign({}, q, { keys: 0 })); say(f(x) === f(y), x.at + '：正文 ' + y.paras.length + ' 段、章 ' + y.chapter + '、通关 ' + y.finish + (f(x) === f(y) ? '，一样' : '，不一样 ' + f(x).slice(0, 300) + ' ← → ' + f(y).slice(0, 300))) })
  console.log(bad ? '—— ' + bad + ' 条不对' : '—— 全过'); process.exit(bad ? 1 : 0)
}
