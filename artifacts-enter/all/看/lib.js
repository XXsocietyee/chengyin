'use strict'
// 开一台验收台。用法见 walk.js。素材目录（宠物图、封面）由环境变量 ENTER_ART 给：里面要有 pet/idle.webp、talk.webp……（finale 分支 proto/run/site 那份）
const fs = require('fs'), path = require('path'), os = require('os')
const { build, X } = require('./build.js')
const { launch, openPage } = require(path.join(X, 'scripts/dice-shot/browser.js'))
const CT = path.join(__dirname, '../../../contract/dice-run'), mock = require(path.join(CT, 'mock-server.js'))
const LOOKS = { star: 'STARDUST', cyber: 'CYBER', paper: 'PAPER', surv: 'SURVIVAL' }
let ready = null, users = 0

/** 影子目录、网页、缩好的宠物图：一次就够 */
function site() {
  if (ready) return ready
  const dir = process.env.ENTER_SITE || fs.mkdtempSync(path.join(os.tmpdir(), 'enter-')), art = process.env.ENTER_ART
  if (process.env.ENTER_SITE && fs.existsSync(path.join(dir, 'page.html'))) return (ready = { dir, html: fs.readFileSync(path.join(dir, 'page.html'), 'utf8') })
  const { html } = build(dir), img = path.join(dir, 'img')
  fs.mkdirSync(img)
  require('child_process').execFileSync('python3', [path.join(__dirname, 'art.py'), art, img])
  fs.cpSync(path.join(__dirname, '../../surv/online'), path.join(img, 'enter'), { recursive: true })
  fs.writeFileSync(path.join(dir, 'page.html'), html)
  return (ready = { dir, html })
}

const nodesBody = (o, run) => {
  const CH = [[1, 2], [3, 4], [5, 6], [7, 8]], TEXT = ['今晚是失物招领处的最后一夜。\n明早八点，搬东西的车就到。', '你只要做一件事：天亮以前，把架子上的东西送走。']
  const chapters = CH.map((ids, i) => ({ chapterId: 701 + i, name: i ? '第' + (i + 1) + '章' : '最后一夜', sortId: i, blocks: [].concat(TEXT.map((content, k) => ({ type: 'text', key: 'o' + i + k, content })), ...ids.map((n) => [{ type: 'node', nodeId: 9000 + n }, { type: 'text', key: 't' + n, content: '走过第' + n + '站。' }])) }))
  const nodes = [].concat(...CH.map((ids, i) => ids.map((n) => ({ nodeId: 9000 + n, chapterId: 701 + i, sortId: n, name: '第' + n + '站', done: false, hookText: '', advancedConfigJson: null }))))
  const d = { mode: 1, topicId: o.topic, topicName: '最后一件失物', productType: 2, registered: true, playable: true, chapters, nodes, look: { style: LOOKS[o.look], palette: o.pal.toUpperCase() },
    routeState: { routeMode: 'LINEAR', status: 'ACTIVE', sessionId: 's1', version: 1, currentNodeId: 9001, recommendedNodeId: 9001, nodeStates: Object.fromEntries(nodes.map((n) => [n.nodeId, 'PLAYABLE'])), thoughts: [], opening: null } }
  if (o.dice) d.diceRun = { enabled: true, v: 1 }
  return { code: 200, data: d }
}
const tickets = (o) => ({ code: 200, data: { total: 3, rows: [['最后一件失物', 1], ['夜航船', 2], ['旧书街', 3]].map(([name, i]) => ({ id: 100 + i, registrationStatus: o.unpaid ? 1 : 2, paymentStatus: o.unpaid ? 1 : 2, ownerType: 1, ownerId: o.carol && i === 1 ? o.carol : i,
  cmsTopic: Object.assign({ id: o.carol && i === 1 ? o.carol : i, name, subtitle: '城市定向', imgUrl: '/img/cover' + i + '.jpg', productType: 1 }, o.ticketDice === false ? {} : { diceOn: true, lookJson: JSON.stringify({ style: LOOKS[o.look], palette: o.pal.toUpperCase() }) }) })) } })

/** o：init 网页自己的代码之前先跑的脚本；look pal w h scale，slow（接口慢几毫秒），off()、noPet、noGl……见 walk.js */
async function open(o) {
  o = Object.assign({ look: 'star', pal: 'default', w: 390, h: 844, scale: 1, topic: 1, dice: true }, o)
  const { dir, html } = site(), user = 'enter' + process.pid + (++users), b = o.browser || await launch(), log = [], state = { off: false }
  const P = await openPage(b, { w: o.w, h: o.h, scale: o.scale, mounts: { '/fs': '/', '/': html } }), pg = P.page
  const say = (m, u, q) => mock.call(user, m, u, Object.fromEntries(Object.entries(q || {}).filter(([, v]) => v !== undefined).map(([k, v]) => [k, String(v)])))
  say('POST', '/dev/dice', { n: '15' })
  await pg.exposeFunction('CALL', (r) => {
    log.push(r.method + ' ' + r.url)
    const data = typeof r.data === 'string' ? JSON.parse(r.data || '{}') : r.data
    if (r.url === '/api/registration/list') return Number(data.owner_type) === 1 ? tickets(o) : { code: 200, data: { total: 0, rows: [] } }
    if (r.url === '/api/play/nodes') return nodesBody(o)
    if (r.url.startsWith('/api/play/check/run/')) return say(r.method, r.url, data)
    return { code: 200, data: null }
  })
  await pg.addInitScript((c) => {
    window.STATE = { off: false }; window.CFG = { slow: c.slow, stuck: c.stuck, off: () => window.STATE.off }
    // 软件显卡一帧几百毫秒：window.SKIP 开着的时候只走逻辑，不真画；要截的那一格关掉再走一步
    // 往小贴图里画的照画（宠物换格）：跳过了，后面真画的那一格会用到旧的
    const small = (g) => !!g.getParameter(g.FRAMEBUFFER_BINDING) && g.getParameter(g.VIEWPORT)[2] <= 560
    ;['drawArrays', 'drawElements'].forEach((k) => { const f = WebGLRenderingContext.prototype[k]; WebGLRenderingContext.prototype[k] = function (...a) { if (!window.SKIP || small(this) || (window.SKIP === 'enter' && !(this.canvas.closest && this.canvas.closest('.enter, .enter-in')))) f.apply(this, a) } })
    if (c.noGl) { const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, q) { if (/webgl/.test(t) && window.NOGL && window.NOGL(this)) return null; return g.call(this, t, q) } }
    const get = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (t, q) { return get.call(this, t, /webgl/.test(t) ? Object.assign({}, q, { preserveDrawingBuffer: true }) : q) }
  }, { slow: o.slow, stuck: o.stuck, noGl: o.noGl })
  if (o.init) await pg.addInitScript({ path: o.init })
  await pg.goto('http://dice.shot/'); if (P.errors.length) throw new Error(P.errors.join('\n').slice(0, 1500))
  if (o.before) await pg.evaluate(o.before)
  await pg.evaluate((c) => window.SHOT.open({ scene: 'site', w: c.w, h: c.h, look: 'stardust', pal: 'default' }), { w: o.w, h: o.h })
  const T = {
    pg, log, say, errors: P.errors, lost: P.lost, o,
    run: (ms) => pg.evaluate((n) => window.SHOT.run(n), ms),
    async go(url, keep) { await pg.evaluate(([u, k]) => { const wx = window.WX; if (!wx.PAGES.length) wx.PAGES.push({ route: 'pages/index/index', options: {} }); wx.navigateTo({ url: u, keep: k }) }, [url, keep]) },
    /** 页面现在的数据 */
    page: (f, a) => pg.evaluate(([s, q]) => { const p = window.WX.PAGES[window.WX.PAGES.length - 1].self; return p ? new Function('p', 'd', 'a', 'return (' + s + ')')(p, p.data, q) : null }, [f, a]),
    tap: async (x, y) => { await pg.evaluate(([a, b]) => { window.SHOT.live.step && 0; return 0 }, [x, y]); await pg.evaluate((q) => window.SHOT.live.step({ tap: q }), [x, y]) },
    skip: (on) => pg.evaluate((v) => { window.SKIP = v }, on === 'enter' ? on : !!on),
    /** 按「开始游戏」 */
    start: () => pg.evaluate(() => window.SHOT.live.step({ tap: '.wl-start' })),
    shot: async (f) => { const a = await pg.screenshot({ type: 'png' }); if (f) fs.writeFileSync(f, a); return a },
    gone: () => pg.evaluate(() => window.GONE),
    now: () => pg.evaluate(() => window.SHOT.vt.now()),
    async until(f, why, ms = 12000, step = 50) { for (let t = 0; t < ms; t += step) { if (await T.page(f)) return t; await T.run(step) } throw new Error('等不到：' + why) },
    report: () => pg.evaluate(() => window.SHOT.report()),
    close: async () => { await P.close(); if (!o.browser) await b.close() },
  }
  return T
}
module.exports = { open, site, launch, LOOKS, X }
