'use strict'
// 改前改后并排图。真 pages/play 页面 + 真组件 + 合同里的假服务器，走到那一屏停住，照 ../story-page/film-draw.js 的画法出图（按 Skyline 那一路的类名和图标）。
// 用法：node shots.js 目录              这一份代码各屏各一张，写进目录
//       node shots.js --pair 改前目录 改后目录   拼成 shots/*.jpg
// 改前那一份：git worktree add 别处 <改之前的提交>，把这个文件拷过去跑。真机没有验。
const fs = require('node:fs'), path = require('node:path'), W = 412, H = 892
const PAIRS = [['封面-cyber', '封面-cyber-white', '封面-cyber-red'], ['封面-paper', '封面-stardust', '封面-survival'], ['顶栏-paper', '顶栏-掷骰-paper', '顶栏-paper-red'], ['提示-paper', '提示-cyber']]
const launch = () => require('playwright').chromium.launch()

async function take(out) {
  const ms = (n) => new Promise((r) => setTimeout(r, n))   // 页面里的毫秒
  const { visit, legs } = require('../story-page/screens.js'), { H: help } = require('../story-page/kit.js'), draw = require('../story-page/film-draw.js'), { component } = require('../story-page/mount.js')
  const { icoVars } = require(path.join(draw.X, 'pages/play/utils/story-sky.js')), REPO = path.join(draw.X, '..')
  fs.mkdirSync(out, { recursive: true })
  const br = await launch(), pg = await (await br.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2 })).newPage()
  await pg.route('**/*', (r) => {
    const u = new URL(r.request().url()), name = path.basename(u.pathname), own = path.join(draw.X, decodeURIComponent(u.pathname)), city = path.join(REPO, 'assets/xfer-20261207/city', name)
    if (u.pathname === '/__shot') return r.fulfill({ contentType: 'text/html', body: '<!doctype html><meta charset=utf-8><body><div id=app></div>' })
    const f = [own, city].find((q) => fs.existsSync(q) && fs.statSync(q).isFile()); return f ? r.fulfill({ path: f }) : r.abort()
  })
  const L = draw.load(draw.PLAY); let host = null
  const find = (l) => l.forEach((n) => { if (n.tag === 'cy-chapter-flip') host = n; if (n.kids) find(n.kids) }); find(L.tree)
  const calc = (s, d) => { const m = /^\{\{([\s\S]*)\}\}$/.exec(s); return m ? new Function('d', 'with(d){return (' + m[1] + ')}')(d) : s }
  const bases = [...new Set(['pages/playkit/components/chapter-flip/index', 'pages/playrun/components/run-stage/index'].flatMap((b) => { const f = path.join(draw.X, b); return [f].concat(Object.values(draw.load(f).using).filter((q) => fs.existsSync(q + '.wxss'))) }).concat(Object.values(L.using).filter((q) => fs.existsSync(q + '.wxss'))))]
  const css = (draw.BASE + draw.style(bases)).replace(/ image(?=[ ,{])/g, ' img') + '*,*::before,*::after{transition:none!important;animation:none!important}'
  /** 这一刻的画面 */
  async function shot(w, name) {
    const p = w.page, d = p.data; Object.assign(d, { sky: true, skyIco: icoVars(d.lookClass) })
    let flip = null, ink = null
    if (d.chapterGate.show && d.dice.look === 'cyber') Object.assign(d, { lookCity: 'http://shot/city-' + d.dice.pal + '-0.jpg', lookCityCredit: 'Littlest Tokyo · Glen Fox · CC BY 4.0' })   // 场景图还没到时垫在封面底下的街景
    if (d.chapterGate.show) {
      const props = {}; Object.entries(host.attrs).forEach(([k, v]) => { if (!/^(wx:|bind|class$|style$|id$)/.test(k)) props[k.replace(/-(\w)/g, (_, c) => c.toUpperCase())] = calc(v == null ? '{{true}}' : v, d) })
      flip = component(L.using['cy-chapter-flip'], props); flip.renderer = 'skyline'; flip.data.palCls = 'cf--pal-' + d.dice.pal; ink = []
      const R = draw.recorder((l) => ink.push(...l)), node = R.main(), size = { width: W, height: H }
      flip._off = R.off; flip.createSelectorQuery = () => ({ select: () => ({ fields: () => ({ exec: (cb) => setTimeout(() => cb([{ node, ...size }]), 16) }) }) }); flip.up(); await ms(12000); flip._stopPaint = true; clearTimeout(flip._slowT); flip._loop = () => {}; await ms(500)
    }
    if (w.stage.c) w.stage.c.setData({ top: d.chrome.contentTop })
    await pg.goto('http://shot/__shot'); await pg.addStyleTag({ content: css }); await pg.evaluate('(' + draw.browser + ')()')
    const kid = (n) => (n.tag === 'run-stage' ? w.stage.c : n.tag === 'cy-chapter-flip' ? flip : n.tag === 'cy-icon' ? component(L.using['cy-icon'], { name: n.attrs.name, size: n.attrs.size }) : null)
    await pg.evaluate((v) => window.PATCH(v, {}), draw.tree(draw.PLAY, d, kid)); await pg.evaluate(() => { const cf = document.querySelector('.cf'); if (cf) [...document.querySelectorAll('.cf-host > .look-city, .cf-host > .st-intro__credit')].reverse().forEach((e) => cf.prepend(e)) })   // slot 在门里面、底色上面
    await pg.evaluate(() => document.querySelectorAll('.rs__note .rs__btn').forEach((e) => { const t = [...e.childNodes].find((n) => n.nodeType === 3), b = e.querySelector('[class*="btn"]'); if (t && b) b.append(t) }))   // 按钮的字也是 slot
    if (ink) await pg.evaluate((l) => window.DRAW(l), ink); await pg.waitForTimeout(400)
    await pg.screenshot({ path: path.join(out, name + '.png') }); fs.writeFileSync(path.join(out, name + '.html'), await pg.content()); console.log(name)
    if (flip) flip.gone()
  }
  const looks = [['cyber', 'DEFAULT'], ['cyber', 'WHITE'], ['cyber', 'RED'], ['paper', 'DEFAULT'], ['paper', 'RED'], ['stardust', 'DEFAULT'], ['survival', 'DEFAULT']]
  const only = process.argv[3]
  for (const [style, palette] of looks) {
    const tag = style + (palette === 'DEFAULT' ? '' : '-' + palette.toLowerCase()); if (only && only !== tag) continue
    let off = false
    const w = await visit({ style, look: { style: style.toUpperCase(), palette }, net: () => off, serve: (r) => { if (off && r.url === '/api/play/route-state') { r.fail({ errMsg: 'request:fail timeout' }); return true } return false },
      body: (d) => { ['开门以前', '伞和钥匙', '白手套', '最后一件'].forEach((n, i) => { d.chapters[i].name = n }) },
      at: async (v, name) => {
        if (name === 'gate2') await shot(v, '封面-' + tag)
        if (name === 'duel') await shot(v, '顶栏-掷骰-' + tag)
      } }, [])
    try {
      await legs(w, ['start', 'open', 'points', 'map', 'gate', 'next']); await ms(4000); w.page.setData({ chEnter: '' }); w.page._diceTell('stopped'); await ms(1500); await shot(w, '顶栏-' + tag)
      if (palette === 'DEFAULT') { off = true; w.page._diceTell('stopped'); w.page.refreshRouteState = help.loadPageConfig().refreshRouteState; w.page.refreshRouteState(); await w.until(() => w.stage.c.data.notice && w.page.data.routeNotice, '两条提示', 9000); await ms(300); await shot(w, '提示-' + tag); off = false; w.stage.c.onPress({ currentTarget: { dataset: { on: 'notice', do: 'reread' } } }); await ms(1500); await legs(w, ['mid']) }
    } catch (e) { console.error(tag, e.stack) } finally { w.close() }
  }
  await br.close()
}
async function pair(a, b) {
  const out = path.join(__dirname, 'shots'), br = await launch(); fs.mkdirSync(out, { recursive: true })
  for (const list of PAIRS) {
    const p = await br.newPage({ viewport: { width: 200, height: 200 }, deviceScaleFactor: 2 }), img = (dir, n) => `<img style="width:300px;display:block" src="data:image/png;base64,${fs.readFileSync(path.join(dir, n + '.png')).toString('base64')}">`
    await p.setContent(`<body style="margin:0;background:#777;color:#fff;font:14px sans-serif"><div id="a" style="display:inline-flex;gap:24px;padding:12px">${list.map((n) => `<div><b>${n}</b><div style="display:flex;gap:8px;margin-top:6px"><div>改前${img(a, n)}</div><div>改后${img(b, n)}</div></div></div>`).join('')}</div>`)
    await p.waitForFunction(() => [...document.images].every((i) => i.complete)); await p.locator('#a').screenshot({ path: path.join(out, list[0] + '.jpg'), type: 'jpeg', quality: 78 }); await p.close()
  }
  await br.close()
}
const [mode, x, y] = process.argv.slice(2)
if (require.main === module) (mode === '--pair' ? pair(x, y) : take(path.resolve(mode))).then(() => process.exit(0), (e) => { console.error(e); process.exit(1) })
