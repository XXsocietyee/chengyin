'use strict'
// 第 10 包拍图：四套（配色 DEFAULT），412×892，两倍。真页面 + 真组件 + 合同里的假服务器，照 ./shots.js 的拍法。
// 用法：node shots10.js 目录 [哪一套]          每套拍全部屏，png 写进目录（不提交）
//       node shots10.js --sheet 目录 [屏号…]   四套横排拼 jpg，写进 docs/delivery/dice-run/shots-10/
// 环境变量 ONLY=1,3,4,6 只拍这几屏（号有 1～9）。一次跑一套，四套并着跑会把内存撑爆。原生地图画不出来，用浅灰代替；画布是组件自己的画法录下来在浏览器里重放。字体是系统字体。真机没有验。
const fs = require('node:fs'), path = require('node:path'), Module = require('node:module'), W = 412, H = 892
const DOCS = path.join(__dirname, '../../../../docs/delivery/dice-run/shots-10'), LOOKS = ['stardust', 'paper', 'survival', 'cyber']
const MENU = { top: 48, height: 32, bottom: 80, left: 318, right: 405, width: 87 }, WIN = { windowWidth: W, windowHeight: H, screenWidth: W, screenHeight: H, statusBarHeight: 44, pixelRatio: 2, safeArea: { top: 44, bottom: H - 34, left: 0, right: W, width: W, height: H - 78 } }
const launch = () => { const { chromium } = require('playwright'), exe = '/opt/pw-browsers/chromium'; return chromium.launch(fs.existsSync(exe) ? { executablePath: exe } : {}) }

/** 只记不画的画布（抄 ../story-page/film-draw.js 的 recorder，多了「是哪一块画布」） */
let ops = [], nth = 0
function recorder() {
  const say = (...o) => ops.push(o), ref = (v) => (v && v.$ ? { $: v.$ } : v), made = (f) => Object.assign(f || {}, { $: 'o' + (++nth) })
  const pen = (of) => { const p = made(); say('pen', p.$, of); return new Proxy(p, { get: (t, k) => (k === '$' ? t.$ : k in t ? t[k] : k === 'measureText' ? (s) => ({ width: String(s).length * 16 }) : k === 'getImageData' || k === 'createImageData' ? (...a) => { const [w, h] = a.slice(-2); return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) } } : k === 'putImageData' ? () => {} : (...a) => { const r = /^create|^getTransform/.test(String(k)) ? made({ addColorStop: (x, c) => say('call', r.$, 'addColorStop', [x, c]) }) : null; say('call', t.$, k, a.map(ref), r && r.$); return r }), set: (t, k, v) => { t[k] = v; say('set', t.$, k, ref(v)); return true } }) }
  const canvas = (id, w, h) => { let X = w, Y = h, c2 = null; return { $: id, get width() { return X }, set width(v) { X = v; say('size', id, 'width', v) }, get height() { return Y }, set height(v) { Y = v; say('size', id, 'height', v) }, getContext: (t) => (t && t !== '2d' ? null : c2 || (c2 = pen(id))), createImage: () => { const m = made({ width: 800, height: 800 }); let s = ''; Object.defineProperty(m, 'src', { get: () => s, set: (v) => { s = v; if (v) { say('img', m.$, v); setTimeout(() => m.onload && m.onload(), 30) } } }); return m }, requestAnimationFrame: (f) => setTimeout(() => f(Date.now()), 33), cancelAnimationFrame: clearTimeout, toDataURL: () => '' } }
  return { canvas, off: (w, h) => { const o = typeof w === 'object' ? w : { width: w, height: h }, c = canvas('o' + (++nth), o.width || 1, o.height || 1); say('new', c.$, o.width || 1, o.height || 1); return c } }
}
/** 浏览器里照录下的笔画一遍 */
async function replay(list) {
  const held = {}, real = (v) => (v && v.$ ? held[v.$] : v), imgs = []
  for (const o of list) if (o[0] === 'img') { const m = new Image(); m.src = o[2]; held[o[1]] = m; imgs.push(m.decode().catch(() => {})) }
  await Promise.all(imgs)
  for (const o of list) try {
    if (o[0] === 'new') { held[o[1]] = document.createElement('canvas'); held[o[1]].width = o[2]; held[o[1]].height = o[3] } else if (o[0] === 'pen') held[o[1]] = (o[2][0] === 'o' ? held[o[2]] : document.querySelector(o[2])).getContext('2d')
    else if (o[0] === 'size') { const c = o[1][0] === 'o' ? held[o[1]] : document.querySelector(o[1]); if (c && c[o[2]] !== Math.floor(o[3])) c[o[2]] = o[3] } else if (o[0] === 'set') held[o[1]][o[2]] = real(o[3]); else if (o[0] === 'call') { const r = held[o[1]][o[2]](...o[3].map(real)); if (o[4]) held[o[4]] = r }
  } catch (e) {}
}

/** 最后一次清屏以前画的东西看不见了，丢掉：恢复球那种一直在画的画布，全录下来重放会撑爆页面 */
function trim(list) {
  const pens = {}, last = {}, KEEP = /^(save|restore|translate|scale|rotate|transform|setTransform|resetTransform|create)/
  list.forEach((o, i) => { if (o[0] === 'pen') pens[o[1]] = o[2]; else if (o[0] === 'call' && o[2] === 'clearRect' && pens[o[1]] && pens[o[1]][0] !== 'o') last[o[1]] = i })
  return list.filter((o, i) => !(o[0] === 'call' && i < (last[o[1]] || 0) && !o[4] && !KEEP.test(o[2])))
}

async function take(out, only) {
  const ms = (n) => new Promise((r) => setTimeout(r, n))   // 页面里的毫秒（时间快十倍）
  const { visit, legs } = require('../story-page/screens.js'), { component } = require('../story-page/mount.js')
  const X = path.join(__dirname, '../../..'), REPO = path.join(X, '..')
  // film-draw 的 rpx 按 390 宽换算，这里要 412：只在内存里换这一个数
  const drawFile = path.join(__dirname, '../story-page/film-draw.js'), dm = new Module(drawFile, module); dm.filename = drawFile; dm.paths = Module._nodeModulePaths(path.dirname(drawFile)); dm._compile(fs.readFileSync(drawFile, 'utf8').replace('390 / 750', W + ' / 750'), drawFile); const draw = dm.exports
  const { icoVars } = require(path.join(X, 'pages/play/utils/story-sky.js')), M = require(path.join(X, 'pages/playrun/components/story-next/move.js'))
  const { resolveMenuChrome } = require(path.join(X, 'utils/nav-safe-area.js')), { kitHeadChrome } = require(path.join(X, 'pages/play/utils/kit-head.js'))
  fs.mkdirSync(out, { recursive: true })

  // 组件要画布时给录像的那种；其余照 mount.js
  let kitBefore = null
  const prep = (k) => {
    if (!k.createIntersectionObserver) k.createIntersectionObserver = () => { const o = { relativeTo: () => o, relativeToViewport: () => o, observe(sel, f) { if (sel === '.sd__way') setImmediate(() => { if (k.live) f({ intersectionRatio: 1 }) }) }, disconnect() {} }; return o }   // 章底那一块：当作已经滑到看得见
    k.createSelectorQuery = () => {
      const res = [], rect = { left: 0, top: 0, right: W, bottom: H, width: W, height: H }
      let sel = ''
      const give = (v, f) => { res.push(v); if (f) f(v) }, q = { select: (s) => { sel = s; return q }, selectAll: (s) => { sel = s; return q }, in: () => q, boundingClientRect(f) { give(Object.assign({}, rect), f); return q }, node(f) { give({ node: recorder().canvas(sel, 0, 0) }, f); return q }, fields(o, f) { give(Object.assign({ node: o && o.node ? recorder().canvas(sel, 0, 0) : null }, rect), f); return q }, exec(f) { setImmediate(() => { if (k.live && f) f(res) }) } }
      return q
    }
  }
  const hook = (name, k) => { if (kitBefore) kitBefore(name, k); prep(k) }
  Object.defineProperty(component, 'before', { configurable: true, get: () => hook, set: (f) => { kitBefore = f } })

  const br = await launch(), pg = await (await br.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2 })).newPage()
  const errs = []; pg.on('pageerror', (e) => errs.push(e.message))
  await pg.route('**/*', (r) => {
    const u = new URL(r.request().url()), name = path.basename(u.pathname), own = path.join(X, decodeURIComponent(u.pathname)), city = path.join(REPO, 'assets/xfer-20261207/city', name)
    if (name === '__shot') return r.fulfill({ contentType: 'text/html', body: '<!doctype html><meta charset=utf-8><body><div id=app></div>' })
    const f = [own, city].find((p) => fs.existsSync(p) && fs.statSync(p).isFile()); return f ? r.fulfill({ path: f }) : (console.log('  缺图', u.pathname), r.abort())
  })
  const P = draw.load(draw.PLAY)
  const calc = (s, d) => { if (s === undefined || s === null) return true; const m = /^\{\{((?:(?!\}\})[\s\S])*)\}\}$/.exec(s); const run = (e) => { try { return new Function('d', 'with(d){return (' + e + ')}')(d) } catch (x) { return undefined } }; return m ? run(m[1]) : s.replace(/\{\{([\s\S]*?)\}\}/g, (_, e) => { const v = run(e); return v == null ? '' : v }) }
  const all = new Set(), add = (b) => { if (all.has(b) || !fs.existsSync(b + '.wxss') || !fs.existsSync(b + '.wxml')) return; all.add(b); Object.values(draw.load(b).using).forEach(add) }
  ;['pages/playrun/components/run-stage/index', 'pages/playrun/components/story-next/index', 'pages/playrun/components/story-side/index', 'pages/playrun/components/story-die/index', 'pages/playrun/components/story-echo/index', 'pages/playrun/components/story-pic/index', 'pages/playrun/components/story-veil/index', 'pages/playrun/components/story-air/index', 'components/cy/icon/index'].forEach((b) => add(path.join(X, b)))
  // app.wxss / index.wxss 里写在 page 上的变量：框进 @scope 以后落不到 body 上，这里在外面再给一遍
  const wxss = (f, seen = new Set()) => (seen.has(f) || !fs.existsSync(f) ? '' : (seen.add(f), fs.readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/@import\s+["']([^"']+)["'];?/g, (_, q) => wxss(q[0] === '/' ? path.join(X, q) : path.join(path.dirname(f), q), seen))))
  const vars = [...(wxss(path.join(X, 'app.wxss')) + wxss(draw.PLAY + '.wxss')).matchAll(/(?:^|\})\s*((?:[^{}@]*,\s*)?page(?:\s*,[^{}]*)?)\s*\{([^{}]*)\}/g)].map((m) => (m[2].match(/--[\w-]+\s*:[^;]+/g) || []).join(';')).filter(Boolean).join(';').replace(/(-?[\d.]+)rpx/g, (_, v) => (v * W / 750).toFixed(3) + 'px')
  // 地图原生画不出来：浅灰顶上
  if (!vars.includes('--cy-page-x')) throw new Error('没取到页面变量')
  const css = 'body{' + vars + '}' + (draw.BASE + draw.style([...all])) + '*,*::before,*::after{transition:none!important;animation:none!important}.story-map__map,.fx-story__radar-map{display:block!important;background:#d9d9d9!important}#cap{position:fixed;z-index:99999;box-sizing:border-box;border:1px solid rgba(128,128,128,.55);border-radius:16px;background:rgba(0,0,0,.28);color:#fff;font:700 14px/28px sans-serif;text-align:center;pointer-events:none}'

  /** 这一刻的画面。先同步把树排好，再进浏览器：页面的定时器不会改到一半 */
  async function shot(w, name, o = {}) {
    const p = w.page, d = p.data; Object.assign(d, { sky: true, skyIco: icoVars(d.lookClass) })
    const mounted = [], styles = [], ours = (n) => (n.tag === 'cy-icon' || /^story-/.test(n.tag) ? P.using[n.tag] : null)
    const kid = (n, scope) => {
      if (n.tag === 'run-stage') return w.stage.c
      const base = ours(n); if (!base) return null
      const props = {}; Object.entries(n.attrs).forEach(([k, v]) => { if (!/^(wx:|bind|catch|class$|style$|id$|aria)/.test(k)) props[k.replace(/-(\w)/g, (_, c) => c.toUpperCase())] = calc(v, scope) })
      const c = component(base, props); mounted.push(c); prep(c)
      if (n.tag === 'story-next') { c.renderer = 'skyline'; c.applyAnimatedStyle = (s, f) => styles.push([s, f]) }
      c.up(); return c
    }
    if (w.stage.c) w.stage.c.setData({ top: d.chrome.contentTop })
    draw.tree(draw.PLAY, d, kid); await ms(600)   // 第一遍只为把组件挂起来：图是异步画的
    const cached = mounted.slice(); let at = 0   // 第二遍同样的顺序取回同一批
    const tree = draw.tree(draw.PLAY, d, (n) => (n.tag === 'run-stage' ? w.stage.c : ours(n) ? cached[at++] || null : null))
    const applied = styles.map(([s, f]) => [s, f()]), list = trim(ops)
    await pg.goto('http://shot/pages/play/__shot'); await pg.addStyleTag({ content: css }); await pg.evaluate('(' + draw.browser + ')()')
    await pg.evaluate((v) => window.PATCH(v, {}), tree)
    await pg.evaluate((l) => { l.forEach(([s, st]) => { const e = document.querySelector(s.startsWith('.nc') ? '.nc-root ' + s : s); if (e) Object.assign(e.style, st) }) }, applied)
    await pg.evaluate(() => document.querySelectorAll('.rs__note .rs__btn').forEach((e) => { const n = [...e.childNodes].find((c) => c.nodeType === 3), b = e.querySelector('[class*="btn"]'); if (n && b) b.append(n) }))
    // 罗盘卡展开着：页面让正文从卡下面开始（dice.edge），这一步平时由量两头的代码叫，这里照 index.wxss 的 is-edge 抠
    if (d.dice.next && d.dice.next.mode === 'open' && p._next) await pg.evaluate((rt) => { document.querySelectorAll('.chfull__scroll').forEach((e) => { e.style.webkitMaskImage = `linear-gradient(transparent 0, transparent ${rt}px, #000 ${rt + 34}px)` }) }, p._next.edge({ top: 0, bottom: 0 }).top)
    await pg.evaluate(replay, list)
    await pg.evaluate((m) => { const e = document.createElement('div'); e.id = 'cap'; e.textContent = '•••  |  ◎'; e.style.cssText = `left:${m.left}px;top:${m.top}px;width:${m.width}px;height:${m.height}px`; document.body.append(e) }, MENU)
    if (o.bottom) await pg.evaluate(() => document.querySelectorAll('.chfull__scroll').forEach((e) => { e.scrollTop = e.scrollHeight }))
    await pg.waitForTimeout(500)
    await pg.screenshot({ path: path.join(out, name + '.png') }); console.log('拍了', name)
    mounted.forEach((c) => c.gone())
  }

  const hasCoord = (d) => { d.nodes.forEach((n, i) => { n.latitude = 31.23 + 0.0021 * i + (i % 2) * 0.0008; n.longitude = 121.47 + 0.0017 * i + (i % 3) * 0.0009 }) }
  async function start(style, rolls) {
    ops = []
    const w = await visit({ style, rolls, body: hasCoord, wx: (wx) => {
      wx.getWindowInfo = () => WIN; wx.getSystemInfoSync = () => Object.assign({ platform: 'devtools' }, WIN); wx.getMenuButtonBoundingClientRect = () => MENU
      wx.createOffscreenCanvas = (a, b) => recorder().off(a, b); wx.canvasToTempFilePath = (o) => o.fail && o.fail({ errMsg: "no canvas export" })
      wx.worklet = { shared: (v) => ({ value: v }), spring: (to) => to, timing: (to) => to, delay: (_, a) => a }
    } }, [])
    const p = w.page
    p._loc = { latitude: 31.2272, longitude: 121.4676, accuracy: 8, at: Date.now() }
    p.setData({ chrome: kitHeadChrome(resolveMenuChrome(WIN, MENU), WIN, MENU), gpsOk: true, fmStyleReady: true, fmPlayer: { lat: 31.2272, lng: 121.4676 } })
    p._flowSync && p._flowSync()
    return w
  }
  const want = (n) => !process.env.ONLY || process.env.ONLY.split(',').includes(String(n))
  const failed = []
  const part = async (style, name, f) => { for (let i = 1; ; i += 1) try { await f(); return } catch (e) { if (i < 3) { console.log('  再来一次', style, name, e.message.slice(0, 80)); continue } failed.push(style + ' ' + name + '：' + e.message.slice(0, 300)); console.error('没拍出来', style, name, e.stack); return } }
  const walkTo = async (w, ok) => { for (let g = 0; !ok(); g += 1) { if (g > 12) throw new Error('走不到'); if (w.page.data.chapterGate.show) { await ms(1500); w.page.continueChapterGate(); await ms(400) } if (w.page.data.routeFly.show) { await ms(2000); w.page.onRouteFlyGo(); await ms(400) } if (w.scene === 'ball') { await ms(2000); if (w.scene === 'ball') await w.tap('run-ball'); await ms(2000); continue } if (ok()) break; await w.stop() }
    await ms(1500); if (w.page.data.chapterGate.show) { w.page.continueChapterGate(); await ms(600) } if (w.page.data.routeFly.show) { await ms(2000); w.page.onRouteFlyGo(); await ms(600) } }   // 章的开场盖着的话先过了它（6 章底不过，见下）
  const act = (w, kind) => w.page.onDiceAct({ detail: { type: 'open-roll', payload: { kind, from: null } } })
  const duel = (w) => w.stage.c && w.stage.c.kids['run-duel']
  const HEAD = ['start', 'open', 'points', 'map', 'gate']

  for (const style of LOOKS) {
    if (only && only !== style) continue
    // 1～6：同一局
    if ([1, 2, 3, 4, 5, 6].some(want)) await part(style, '1-6', async () => {
      const w = await start(style, [15, 19, 18]), p = w.page, next = () => p.data.dice.next
      try {
        await legs(w, HEAD)
        await w.until(() => next() && next().mode === 'open', '罗盘卡弹出来', 20000); if (want(1)) await shot(w, '1-进故事-' + style)
        await w.until(() => next() && next().mode === 'dial', '罗盘收起来', 20000); await ms(600); if (want(2)) await shot(w, '2-收起-' + style)
        await part(style, '3-5 地图', async () => {
          p.onDiceNext({ detail: { type: 'next-dial' } }); await ms(800); if (!p.data.navMap && !p.data.storyMap) throw new Error('点罗盘没出小地图'); if (want(3)) await shot(w, '3-小地图-' + style)
          p.onNavTap(); await w.until(() => p.data.storyMap && p.data.dice.map, '大地图'); await ms(600)
          const m = p.data.dice.map
          console.log('dice.map.lines', style, m.lines.length, '条', JSON.stringify(m.lines.map((l) => { const s = Object.assign({ 点数: l.points.length }, l); delete s.points; return s })), '站点', m.fit.length, JSON.stringify(m.fit.map((q) => [+q.latitude.toFixed(4), +q.longitude.toFixed(4)])))
          if (want(4)) await shot(w, '4-大地图-' + style)
          if (want(5)) {
            const other = p.data.nodes[4].nodeId
            p.onDiceMapPin({ detail: { nodeId: other } }); await ms(500); await shot(w, '5-点别站-' + style)
            p.onDiceMapBlank(); await ms(500); if (p.data.dice.map.picked) throw new Error('点空白没回到下一站'); await shot(w, '5b-点空白-' + style)
          }
          p.closeStoryMap(); p.foldNavMap(); await ms(600)
        })
        if (want(6)) await part(style, '6 章底', async () => { await walkTo(w, () => !!p._chapterTrailNext); await ms(9000); await shot(w, '6-章底-' + style, { bottom: true }) })
      } finally { w.close() }
    })
    // 7、8：结局两种
    for (const [tag, die] of [['圆满', 18], ['遗憾', 7]]) for (const no of [7, 8]) if (want(no)) await part(style, no + ' 结局' + tag, async () => {
      const w = await start(style, [15, 19, die]), p = w.page
      try {
        await legs(w, [...HEAD, 'read', 'mid'])
        await walkTo(w, () => w.run && w.run.canRoll === 'end'); await ms(1500)
        act(w, 'end'); await w.until(() => w.scene === 'duel' && duel(w), '最后一颗', 12000); await ms(1500)
        for (let g = 0; !w.run.end; g += 1) { if (g > 200) throw new Error('掷不出'); duel(w).onCast(); await ms(400) }
        await ms(2800)
        console.log('  结局', tag, JSON.stringify(w.run.end))
        const lost = !w.run.end.final
        if (lost !== (tag === '遗憾')) throw new Error('这一掷的胜负和要拍的不一样')
        if (lost) await w.until(() => duel(w) && duel(w).data.ask, '再掷还是认了那两颗按钮', 12000)
        if (lost) await ms(2500)
        if (no === 7) {
          if (w.scene !== 'duel') throw new Error('点数出来以后那一屏已经走了'); await shot(w, '7-结局骰子-' + tag + '-' + style)
          if (lost) { await w.tap('run-duel', 1); await ms(2800); if (w.scene === 'duel') await shot(w, '7b-认了-遗憾-' + style) }
          return
        }
        if (lost) await w.tap('run-duel', 1)   // 认了。要先认，再点就会当成「再掷」
        if (w.scene === 'duel' && duel(w)) await w.tap('run-duel').catch((e) => { if (w.scene === 'duel') throw e })
        // 那句话 → 结局正文 → 最后一屏。走到最后一屏挂上、按钮出来为止
        const end = () => w.stage.c.kids['story-ending']
        for (let g = 0; !(end() && end().data.at === 'last'); g += 1) {
          if (g > 150) throw new Error('走不到结局最后一屏，停在 ' + w.scene)
          if (end() && end().data.at === 'solo') await w.tap('story-ending'); else if (w.scene === 'read' && p.data.chapterParas.some((x) => x.text === '故事讲完了。')) p.onStoryDone()
          await ms(600)
        }
        if (w.run.ending && (w.run.ending.version === 'regret') !== lost) throw new Error('结局的版本不对：' + w.run.ending.version)
        await ms(9000); await shot(w, '8-结局末屏-' + tag + '-' + style)
      } finally { w.close() }
    })
    // 9：没过、体力 0、恢复球
    if (want(9)) await part(style, '9 体力 0', async () => {
      const w = await start(style, [15].concat(Array(14).fill(7))), p = w.page   // 7 点：加成加满也不够，又大过幸运值，不会被幸运救回来
      try {
        await legs(w, [...HEAD, 'read'])
        await walkTo(w, () => w.run && w.run.canRoll === 'mid'); await ms(1500)
        act(w, 'mid'); await w.until(() => w.scene === 'duel' && duel(w), '路上那颗', 12000); await ms(1500)
        for (let g = 0; !w.run.mid; g += 1) { if (g > 200) throw new Error('掷不出'); duel(w).onCast(); await ms(400) }
        for (let g = 0; duel(w).data.ask !== -1 && !(w.run.mid && w.run.mid.canReroll === false); g += 1) { if (g > 200) throw new Error('体力掷不完'); if (duel(w).data.ask) duel(w).onAgain(); else duel(w).onCast(); await ms(1500) }
        await ms(9000); console.log('  体力', JSON.stringify(w.run.stat), 'ask', duel(w).data.ask)
        await shot(w, '9-体力0-' + style)
        // 读不到加速度计的话恢复球会自己补满、当场收掉：给一台放着不动的，让它停在「摇一摇」
        let ear = null; const still = setInterval(() => ear && ear({ x: 0, y: 0, z: -1 }), 5)
        Object.assign(global.wx, { startAccelerometer() {}, stopAccelerometer() {}, onAccelerometerChange: (f) => { ear = f }, offAccelerometerChange: () => { ear = null } })
        duel(w).onAgain(); await ms(1500)
        if (w.scene !== 'ball') { console.log('  按钮没带到恢复球，直接发 act ball'); w.stage.c.onAct({ detail: { type: 'ball', payload: { what: 'sta' } } }) }
        await w.until(() => w.stage.c.data.d['run-ball'], '恢复球', 12000); await ms(3000); if (!w.stage.c.data.d['run-ball'] || w.run.stat.sta !== 0) throw new Error('恢复球已经收掉了，体力 ' + w.run.stat.sta); await shot(w, '9b-恢复球-' + style); clearInterval(still)
      } finally { w.close() }
    })
  }
  await br.close()
  if (errs.length) console.log('浏览器里的错', errs.slice(0, 5))
  console.log('没拍出来：', failed.length ? '\n  ' + failed.join('\n  ') : '无')
}

/** 每一屏四套横排拼一张 jpg */
async function sheet(dir, nos) {
  fs.mkdirSync(DOCS, { recursive: true })
  const names = fs.readdirSync(dir).filter((f) => f.endsWith('.png')), screens = [...new Set(names.map((f) => f.replace(/-(stardust|paper|survival|cyber)\.png$/, '')))]
  const br = await launch()
  for (const s of screens) {
    if (nos.length && !nos.includes(s.split('-')[0])) continue
    const p = await br.newPage({ viewport: { width: 200, height: 200 }, deviceScaleFactor: 1 })
    const cell = (l) => { const f = path.join(dir, s + '-' + l + '.png'); return `<div style="width:400px"><div style="padding:4px">${l} · ${s}</div>${fs.existsSync(f) ? `<img style="width:400px;display:block" src="data:image/png;base64,${fs.readFileSync(f).toString('base64')}">` : '<div style="height:866px;display:flex;align-items:center;justify-content:center">没拍出来</div>'}</div>` }
    await p.setContent(`<body style="margin:0;background:#777;color:#fff;font:14px sans-serif"><div id="a" style="display:inline-flex;gap:8px;padding:8px">${LOOKS.map(cell).join('')}</div>`)
    await p.waitForFunction(() => [...document.images].every((i) => i.complete)); await p.locator('#a').screenshot({ path: path.join(DOCS, s + '.jpg'), type: 'jpeg', quality: 85 }); await p.close(); console.log('拼了', s)
  }
  await br.close()
}
const [mode, x, ...rest] = process.argv.slice(2)
if (require.main === module) (mode === '--sheet' ? sheet(path.resolve(x), rest) : take(path.resolve(mode), x)).then(() => process.exit(0), (e) => { console.error(e); process.exit(1) })
