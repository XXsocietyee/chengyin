'use strict'
// 截图:真的 index.wxml / wxss / wxs / js 放进无头浏览器(小程序 API 用最小替身),和原型同一状态并排。
// 用法:node shots.js <原型 site 目录> [1,2,…]。输出 shots/<n>-<状态>.jpg:上排原型,下排组件;从左到右 星尘、纸本、末世、城市。
const fs = require('node:fs'), path = require('node:path'), http = require('node:http')
const { chromium } = require('playwright')
const SITE = path.resolve(process.argv[2] || ''), DIR = path.join(__dirname, '../../../pages/playrun/components/story-pic'), OUT = path.join(__dirname, 'shots')
const ONLY = process.argv[3] ? process.argv[3].split(',') : null   // 只出第几张
const demo = require(path.join(DIR, 'demo.js')), { skin } = require(path.join(DIR, '../../skins/index.js'))
const read = (f) => fs.readFileSync(path.join(DIR, f), 'utf8')
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml' }

// ---- 跑在页面里 ----
function boot({ files, rt, css, wxml, wxs, state, bg }) {
  (0, eval)(rt)
  const cache = {}
  const req = (f) => { f = /skins\/index/.test(f) ? 'skin.js' : f.split('/').pop(); if (!cache[f]) { const m = cache[f] = { exports: {} }; new Function('module', 'require', 'Component', files[f])(m, req, (d) => { window.DEF = d }) } return cache[f].exports }
  window.wx = { getWindowInfo: () => ({ windowHeight: innerHeight }) }
  document.body.innerHTML = '<style>html,body{margin:0;height:100%;overflow:hidden;background:' + bg + '}.st{position:absolute;inset:0;overflow-y:scroll}' + css + '</style><div class="st"><div style="height:900px"></div><div id="pic"></div><div style="height:1400px"></div></div>'
  const st = document.querySelector('.st'), host = document.getElementById('pic')
  // 最小 WXML:wx:if / wx:for / {{ }} / 事件,按位置复用节点
  const tpl = new DOMParser().parseFromString('<r xmlns:wx="w" xmlns:change="c">' + wxml.replace(/<wxs[^>]*><\/wxs>/, '').replace(/&&/g, '&amp;&amp;') + '</r>', 'text/xml').documentElement
  if (tpl.querySelector('parsererror')) throw new Error(tpl.textContent)
  const m = { exports: {} }; new Function('module', 'getDate', wxs)(m, () => new Date()); const rv = m.exports
  const ev = (s, d) => { const f = (e) => new Function('d', 'with(d){return (' + e + ')}')(d); const one = /^\{\{([^}]*)\}\}$/.exec(s); return one ? f(one[1]) : s.replace(/\{\{([^}]*)\}\}/g, (_, e) => f(e)) }
  const wrap = (el) => el._w || (el._w = { el, s: {}, getState() { return this.s }, getDataset: () => el.dataset, getBoundingClientRect: () => el.getBoundingClientRect(), setStyle(o) { window.WRITES = (window.WRITES || 0) + 1; el._o = o; Object.assign(el.style, o) } })
  const owner = { selectAllComponents: (s) => [...host.querySelectorAll(s)].map(wrap), requestAnimationFrame: (f) => requestAnimationFrame(f), callMethod: (n) => window.C[n]() }
  const flat = (nodes, d, out) => { for (const n of nodes) { if (n.nodeType !== 1) continue; const a = n.getAttribute.bind(n)
    if (a('wx:if') && !ev(a('wx:if'), d)) continue
    if (a('wx:for')) { ev(a('wx:for'), d).forEach((item, index) => out.push([n, Object.assign({}, d, { item, index })])); continue }
    if (n.tagName === 'block') flat(n.children, d, out); else out.push([n, d]) } return out }
  const patch = (par, nodes, d, c) => { const want = flat(nodes, d, []); want.forEach(([n, dd], i) => {
    const key = n.getAttribute('class'); let el = par.children[i]
    if (!el || el._k !== key) { el = document.createElement(n.tagName === 'image' ? 'img' : 'div'); el._k = key; par.insertBefore(el, par.children[i] || null); if (n.tagName === 'image') { el.style.objectFit = 'cover'; el.onload = () => c.onLoad(); el.onerror = () => c.onError() } }
    let go
    for (const at of n.attributes) { if (/^wx:|^bind|^mode|^webp|^lazy/.test(at.name)) continue; if (at.name.startsWith('change:')) { go = 1; continue } if (at.name === 'go') continue
      const v = String(ev(at.value, dd)), name = at.name.replace('aria-role', 'role'); if (el.getAttribute('_' + name) !== v) { el.setAttribute('_' + name, v); el.setAttribute(name, v); if (name === 'style' && el._o) Object.assign(el.style, el._o) } }
    patch(el, n.children, dd, c)
    if (go) { const v = ev(n.getAttribute('go'), dd), ov = el._go; if (v !== ov) { el._go = v; Promise.resolve().then(() => rv.go(v, ov, owner, wrap(el))) } } })
    while (par.children.length > want.length) par.lastChild.remove() }
  const q = (root, rootEl) => () => { let r; const x = { select: (s) => { r = rootEl || root.querySelector(s); return x }, boundingClientRect: () => x, fields: () => x, exec: (cb) => setTimeout(() => { const b = r.getBoundingClientRect(); cb([{ top: b.top, height: b.height, scrollTop: r.scrollTop }]) }) }; return x }
  req('index.js')
  const c = window.C = window.RT.make(window.DEF, { render: (k) => patch(host, tpl.children, Object.assign({ rv }, k.data), k), host: {
    createSelectorQuery: q(host),
    createIntersectionObserver: () => { let o, mg; return { relativeToViewport(v) { mg = v; return this }, observe(s, cb) { o = new IntersectionObserver((l) => l.forEach((e) => cb({ intersectionRatio: e.intersectionRatio })), { threshold: [0, 0.01], rootMargin: mg.top + 'px 0px ' + mg.bottom + 'px 0px', root: st }); o.observe(host.querySelector(s)) }, disconnect() { o.disconnect() } } } } })
  const { at, ...props } = state
  c.set(props); c.attach()
  // this.animate 的滚动时间线 → Web Animations(替身)
  const page = { createSelectorQuery: q(document, st), clearAnimation() {}, animate: (sel, kf, ms, o) => { const an = host.querySelector(sel.split('>>> ')[1]).animate(kf.map((k) => ({ transform: 'translateY(' + k.translateY + 'px)' })), { duration: 1000, fill: 'both' }); an.pause(); const f = () => { an.currentTime = Math.max(0, Math.min(1, (st.scrollTop - o.startScrollOffset) / (o.endScrollOffset - o.startScrollOffset))) * 1000 }; f(); st.addEventListener('scroll', f) } }
  c.link({ host: page, scroll: '.st' })
  window.GO = (r) => { st.scrollTop = 900 - r * st.clientHeight }
}

;(async () => {
  fs.mkdirSync(OUT, { recursive: true })
  const srv = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]); if (u === '/__me') { r.setHeader('content-type', 'text/html'); r.end('<!doctype html><meta charset=utf-8><body>'); return } fs.readFile(path.join(SITE, u === '/' ? 'index.html' : u), (e, b) => { if (e) { r.statusCode = 404; r.end(); return } r.setHeader('content-type', TYPE[path.extname(u) || '.html'] || 'application/octet-stream'); r.end(b) }) }).listen(0, '127.0.0.1')
  await new Promise((k) => srv.once('listening', k))
  const base = 'http://127.0.0.1:' + srv.address().port, br = await chromium.launch(), files = {}
  fs.readdirSync(DIR).filter((f) => f.endsWith('.js')).forEach((f) => { files[f] = read(f) })
  files['skin.js'] = read('../../skins/index.js'); files['table.js'] = read('../../skins/table.js'); files['look.js'] = read('../../core/look.js')
  const code = { files, rt: fs.readFileSync(path.join(__dirname, 'runtime.js'), 'utf8'), css: read('index.wxss'), wxml: read('index.wxml'), wxs: read('reveal.wxs') }
  const names = Object.keys(demo.states), cells = {}, report = []
  // 原型:开一次页面,按顺序停在几个位置各截一张
  async function proto(look, list, o) {
    const pc = await br.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: o.reduced ? 'reduce' : 'no-preference', deviceScaleFactor: 1 }), pp = await pc.newPage()
    if (o.fail) await pp.route('**/assets/sample/counter.jpg', (r) => r.abort())
    // 原型会自己滚一段给人看,截图时不让它滚
    await pp.addInitScript(() => { const P = window.NATIVE = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollTop'); Object.defineProperty(Element.prototype, 'scrollTop', { configurable: true, get() { return P.get.call(this) }, set(v) { if (!this.matches('.rd')) P.set.call(this, v) } }) })
    await pp.goto(base + '/', { waitUntil: 'domcontentloaded' }); await pp.waitForFunction(() => window.RP)
    await pp.addStyleTag({ content: '#ph .rd .hero{margin-top:900px!important}' })   // 原型的图紧挨页首,滚不到「未到 / 一半」:只在它前面垫一段空
    // 右侧审阅栏排按钮时会抛(精简样例只剩一个主题),和手机画面无关
    await pp.evaluate((l) => { try { RP.set(0, l, 'default') } catch (e) { /* 审阅栏 */ } try { RP.go('pic', '') } catch (e) { /* 审阅栏 */ } }, look)
    await pp.waitForSelector('#ph .rd .hero')
    await pp.evaluate(async () => {
      const P = window.NATIVE, wait = (t) => new Promise((k) => setTimeout(k, t)), rd = () => document.querySelector('#ph .rd'), hero = () => rd().querySelector('.hero'), k = () => rd().getBoundingClientRect().height / rd().clientHeight
      const pos = () => (hero().getBoundingClientRect().top - rd().getBoundingClientRect().top) / k()
      let was = null; for (let i = 0, same = 0; i < 60 && same < 8; i += 1) { await wait(150); const y = pos(); same = y === was && i > 16 ? same + 1 : 0; was = y }   // 等进场动画走完
      window.AT = async (v) => { P.set.call(rd(), P.get.call(rd()) + pos() - v * rd().clientHeight); const to = Math.max(0, Math.min(1, (0.84 - v) / 0.36)); for (let i = 0; i < 50; i += 1) { await wait(100); if (i > 5 && (hero().querySelector('.lens')._p || 0) >= to - 0.005) break } const b = document.querySelector('#ph').getBoundingClientRect(); return { clip: { x: b.x, y: b.y, width: b.width, height: b.height }, y: pos() / rd().clientHeight, p: hero().querySelector('.lens')._p } }
    })
    for (const name of list) { const r = await pp.evaluate((v) => window.AT(v), demo.states[name].at); cells[name + look + 'a'] = await pp.screenshot({ clip: r.clip }); cells[name + look + 't'] = '原型 p=' + (r.p == null ? '-' : r.p.toFixed(2)) + ' y=' + r.y.toFixed(2) }
    await pc.close()
  }
  async function mine(look, name) {
    const s = demo.states[name], mc = await br.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 }), mp = await mc.newPage(), err = []
    mp.on('pageerror', (x) => err.push(String(x)))
    await mp.goto(base + '/__me')
    await mp.evaluate(boot, { ...code, state: { ...s, look }, bg: skin(look, 'default').bg })
    const seq = [1.3, 1.1, 0.95].filter((v) => v > s.at)
    if (name === '揭完') seq.push(0.8, 0.7, 0.6, 0.55)
    for (const v of seq.concat(s.at)) { await mp.evaluate((r) => window.GO(r), v); await mp.waitForTimeout(150) }
    cells[name + look + 'b'] = await mp.screenshot()
    const info = await mp.evaluate(async () => { const h = () => document.querySelector('.sp').getBoundingClientRect().height, h0 = h(), w = window.WRITES || 0, sd = window.C.log.setData, open = window.C.data.open; if (open) for (let i = 0; i < 200; i++) { window.GO(i % 2 ? 1.1 : -0.1); await new Promise(requestAnimationFrame) } return { open, 写样式: w, 再滚200次多写: (window.WRITES || 0) - w, 再滚200次setData: window.C.log.setData - sd, 事件: window.C.log.events.map((e) => e[1].type || e[0]).join(','), 框高: h0 === h() ? '不变' : '变了', 读屏: document.querySelector('.sp').getAttribute('aria-label') } })
    cells[name + look + 'i'] = JSON.stringify(info) + ' ' + (err.join('|') || '无报错')
    await mc.close()
  }
  const live = names.slice(0, 4).filter((x) => !ONLY || ONLY.includes(String(names.indexOf(x) + 1))), rest = names.slice(4).filter((x) => !ONLY || ONLY.includes(String(names.indexOf(x) + 1)))
  const jobs = []
  for (const look of demo.looks) { if (live.length) jobs.push(() => proto(look, live, {})); for (const x of rest) jobs.push(() => proto(look, [x], { reduced: demo.states[x].reduced, fail: x === '加载失败' })); jobs.push(async () => { await Promise.all(live.concat(rest).map((x) => mine(look, x))) }) }
  await Promise.all([0, 1, 2, 3].map(async () => { while (jobs.length) await jobs.shift()() }))
  for (const name of live.concat(rest)) {
    const sp = await br.newPage({ viewport: { width: 1200, height: 1310 }, deviceScaleFactor: 1 }), img = (b) => '<img src="data:image/png;base64,' + b.toString('base64') + '" style="width:287px;height:621px;object-fit:cover;object-position:top">'
    await sp.setContent('<body style="margin:10px;background:#777;display:grid;grid-template-columns:repeat(4,287px);gap:10px">' + ['a', 'b'].map((r) => demo.looks.map((l) => img(cells[name + l + r])).join('')).join(''))
    await sp.screenshot({ path: path.join(OUT, (names.indexOf(name) + 1) + '-' + name + '.jpg'), type: 'jpeg', quality: 72 }); await sp.close()
    demo.looks.forEach((l) => report.push([name, l, cells[name + l + 't'], cells[name + l + 'i']].join(' · ')))
  }
  await br.close(); srv.close(); console.log(report.join('\n'))
})().catch((e) => { console.error(e); process.exit(1) })
