'use strict'
// 左网页右小程序的并排图：同一句话、同一份停顿，在故事、结局（写到一半、写完）、纪念卡正反面。
// 用法：node tests/playrun/m7-j/shots.js <proto/dice-run 的检出目录>。小程序这边跑的是组件的真 js / wxml / wxss，数据走 ink-memory + place。
const fs = require('fs'), path = require('path'), http = require('http'), { chromium } = require('playwright')
const X = path.join(__dirname, '../../..'), RUN = path.join(X, 'pages/playrun'), OUT = path.join(__dirname, 'shots'), PROTO = path.resolve(process.argv[2] || '../proto'), SITE = path.join(PROTO, 'proto/run/site')
const { createInkMemory } = require(path.join(RUN, 'story/ink-memory.js')), place = require(path.join(RUN, 'story/place.js')), { SAID, SIDE, makeRun, store } = require('./sample.js')
const card = require('../m7-d/harness.js'), demo = require(path.join(RUN, 'components/run-card/demo.js')).states
const LOOKS = ['stardust', 'paper', 'survival', 'cyber'], palOf = (l) => (l === 'paper' ? 'yellow' : 'default'), wait = (ms) => new Promise((r) => setTimeout(r, ms)), read = (f) => fs.readFileSync(path.join(X, f), 'utf8')
const D = 2, MARKS = [[null, null], [1, false], [3, false], [9, false], [0, true]]

/* ---------- 两边吃同一份 ---------- */
const mem = createInkMemory(() => ({ user: '1', topic: 1 }), store()), run = makeRun()
mem.put(run, 8, [SAID]); mem.put(run, 0, [SIDE])
const inks = place.inksOf(run, mem.all(run)), echoData = place.echoOf(run, { nodeId: 9008, name: '天亮以前' }, mem.all(run))
const regret = makeRun({ end: { ...run.end, n: 3, total: 10, ok: false }, ending: { ...run.ending, version: 'regret' } })

const files = {}
;(function walk(d) { fs.readdirSync(d, { withFileTypes: true }).forEach((e) => { const f = path.join(d, e.name); if (e.isDirectory()) { if (!/^(test|stub|assets)$/.test(e.name)) walk(f) } else if (/\.(js|json|wxml|wxss)$/.test(e.name)) files[path.relative(X, f)] = fs.readFileSync(f, 'utf8') }) })(RUN)
const need = (re) => Object.fromEntries(Object.entries(files).filter(([k]) => re.test(k)))
const FONT = '@font-face{font-family:Rub;src:url(/assets/fonts/mashan.woff2)}@font-face{font-family:CyWenKai;font-weight:400 700;src:url(/assets/fonts/wenkai-sub.woff2)}'
const rpx = (s) => s.replace(/(-?[\d.]+)rpx/g, (_, n) => (n * 390) / 750 + 'px'), js = (o) => JSON.stringify(o).replace(/</g, '\\u003c')
const echoPage = () => `<!doctype html><meta charset=utf8><style>${FONT}${rpx(read('style/tokens.wxss').replace(/(^|[\s,}])page(?=[\s,{])/g, '$1:root') + read('pages/play/look-tokens.wxss') + files['pages/playrun/components/story-echo/index.wxss'])}html,body{margin:0}.play{min-height:100vh;background:var(--lk-bg);font-family:-apple-system,"PingFang SC","Noto Sans SC",sans-serif}canvas{display:block}</style><div class=play id=page></div><script>window.W=390;window.FILES=${js(need(/story-echo|\/skins\/|\/core\//))}</script><script>${read('tests/playrun/m7-b/runtime.js')}</script>`
const endPage = () => `<!doctype html><meta charset=utf8><style>${FONT}body{margin:0;font-family:-apple-system,"PingFang SC","Noto Sans SC",sans-serif}wx-view{display:block}${files['pages/playrun/components/story-ending/index.wxss']}</style><div id=app></div><script>${read('tests/playrun/m7-c/host.js')}</script><script>
const F=${js(need(/story-ending|story-echo\/ink|run-card\/(die-mini|tint)|\/skins\/|\/core\//))},M={};let spec;window.Component=(s)=>{spec=s};
window.wx={getWindowInfo:()=>({windowWidth:390,windowHeight:844,pixelRatio:${D},statusBarHeight:51,screenHeight:844,safeArea:{bottom:810}}),getMenuButtonBoundingClientRect:()=>({bottom:87}),createOffscreenCanvas:(o)=>Object.assign(document.createElement('canvas'),{width:o.width,height:o.height})};
window.req=(p)=>{if(M[p])return M[p].exports;const m=M[p]={exports:{}};new Function('module','exports','require',F[p])(m,m.exports,(q)=>{const a=p.split('/').slice(0,-1);q.split('/').forEach((s)=>{if(s==='..')a.pop();else if(s!=='.')a.push(s)});return req(a.join('/'))});return m.exports};
const C='pages/playrun/components/story-ending/';window.boot=(props,bg)=>{document.body.style.background=bg;req(C+'index.js');const t=HOST.compile(F[C+'index.wxml']),box=document.querySelector('#app');window.inst=HOST.mount(spec,props,{render:(i)=>HOST.render(t,i,box),canvas:(s)=>document.querySelector(s)});HOST.render(t,inst,box)};</script>`
const cardPage = () => card.page({ safe: { bar: 47, top: 90, bottom: 34 } }).replace('var SRC={', () => 'var SRC={' + js('story-echo/ink.js') + ':' + js(files['pages/playrun/components/story-echo/ink.js']) + ',' + ['skins/color.js', 'skins/die.js', 'skins/material.js', 'skins/choice.js'].map((f) => js('@' + f) + ':' + js(files['pages/playrun/' + f]) + ',').join('')).replace('<style>', '<style>' + FONT)

function serve() {
  const made = { '/_echo': echoPage(), '/_end': endPage(), '/_card': cardPage() }, TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }
  const s = http.createServer((q, r) => {
    const u = decodeURIComponent(q.url.split('?')[0]); if (made[u]) { r.setHeader('content-type', 'text/html;charset=utf8'); r.end(made[u]); return }
    const pet = /^\/sample\/pet\/\w+-(cheer|sad)\.webp$/.exec(u), pic = /^\/sample\/(\w+\.jpg)$/.exec(u), f = path.join(SITE, pet ? 'pet/' + pet[1] + '.webp' : pic ? 'assets/sample/' + pic[1] : u === '/fonts/mashan.woff2' ? 'assets' + u : u === '/' ? 'index.html' : u)
    if (!f.startsWith(SITE) || !fs.existsSync(f)) { r.statusCode = 404; r.end(); return }
    r.setHeader('content-type', TYPE[path.extname(f)] || 'application/octet-stream'); r.end(fs.readFileSync(f))
  })
  return new Promise((ok) => s.listen(0, '127.0.0.1', () => ok({ url: 'http://127.0.0.1:' + s.address().port, close: () => s.close() })))
}

/* ---------- 网页 ---------- */
/* global RP, S, SCR, ECHO, DOT, JN, RUN, openChapter, finale, h, ph */
async function web(b, url, look) {
  const o = {}, p = await b.newPage({ viewport: { width: 1300, height: 950 }, deviceScaleFactor: D })
  // 能把画面冻住：写到一半的那一刻停下来拍
  await p.addInitScript(() => { const raf = window.requestAnimationFrame.bind(window), q = []; window.__hold = false; window.requestAnimationFrame = (f) => raf((t) => { if (window.__hold) q.push(f); else f(t) }); window.__go = () => { window.__hold = false; q.splice(0).forEach((f) => window.requestAnimationFrame(f)) } })
  await p.goto(url + '/'); await p.waitForFunction(() => typeof RP !== 'undefined' && typeof S !== 'undefined' && S); await wait(600)
  const phone = () => p.locator('#ph').screenshot()
  const setup = (d) => p.evaluate(([look, pal, a, s]) => {
    const tr = (f) => { try { f() } catch (e) { /* 看稿面板缺别的路线，不影响手机里 */ } }; tr(() => RP.set(0, look, pal)); tr(() => RP.go('fin', ''))
    const last = S.stops[S.stops.length - 1]; last.result = '你送过了河'; last.done = true; S.run.side = 1; S.run.res = '写上名字'; S.ending = S.g.chapters.filter((c) => c.end)[1]
    const rec = (q) => [{ t: q.text, b: q.after.join('\n'), fs: q.fs, ls: q.lines, dw: q.dwell }]; ECHO.put(last, rec(a)); ECHO.put({ i: -1 }, rec(s))
  }, [look, palOf(look), d, SIDE])
  await setup(SAID)
  // 结局：写到一半、写完。圆满一遍，遗憾一遍（最后几个字没写成）
  for (const ok of [true, false]) {
    await setup(SAID)
    await p.evaluate((ok) => { window.__hold = false; S.run.end = { n: 16, total: ok ? 23 : 10, ok }; const e = S.g.chapters.filter((c) => c.end)[1]; S.ending = RUN.tail(e, ok); S.inEnding = true; try { openChapter() } catch (e) { /* 同上 */ } }, ok)
    if (ok) { o.at = await p.evaluate(() => new Promise((done, no) => { const t0 = performance.now(), f = () => { const z = JN.story.z(), r = z && z.m && z.m.o && z.m.o[0]; if (SCR.querySelector('.ec-solo') && r && r.s >= r.L * 0.5 && r.s < r.L) { window.__hold = true; done(r.s / r.L); return } if (performance.now() - t0 > 25000) no(new Error('网页没写到一半')); else setTimeout(f, 8) }; f() })); await wait(120); o.half = await phone(); await p.evaluate(() => window.__go()) }
    else await p.waitForFunction(() => { const z = JN.story.z(), r = z && z.m && z.m.o && z.m.o[0]; return SCR.querySelector('.ec-solo') && r && r.s > 0 && r.s < r.L }, null, { timeout: 25000 })
    // 往下滑一段它就一口气写完，再滑回来拍写完的样子
    await p.evaluate(() => { const r = SCR.querySelector('.rd'); r.dispatchEvent(new Event('pointerdown')); r.scrollTop = 420 }); await wait(700); await p.evaluate(() => { SCR.querySelector('.rd').scrollTop = 0 }); await wait(600); o[ok ? 'full' : 'cut'] = await phone()
  }
  // 纪念卡正反
  await p.evaluate(() => { S.run.start = { n: 12, total: 12, ok: true }; S.run.mid = { n: 14, total: 20, ok: true }; S.run.end = { n: 16, total: 23, ok: true }; document.querySelectorAll('#ph .scr').forEach((e) => e.remove()); finale() }); await wait(3600); o.front = await phone()
  const c = await p.evaluate(() => { const q = document.querySelector('.sc').getBoundingClientRect(); return [q.x + q.width / 2, q.y + q.height / 2] }); await p.mouse.click(c[0], c[1]); await wait(2200); o.back = await phone()
  // 故事里的回声和圆记号：用网页自己的 settle，喂同一份
  await p.evaluate(() => { try { RP.go('side', '') } catch (e) { /* 同上 */ } }); await wait(900)
  o.marks = await p.evaluate((ms) => { const w = S.wrong, st = S.stops, r = ms.map(([n, c]) => { S.wrong = n || 0; S.stops = c ? [{ n: { _jn: { k: 'x' } }, done: true }] : []; return DOT.face(4.5).toDataURL() }); S.wrong = w; S.stops = st; return r }, MARKS)
  const echo = (rec) => p.evaluate((q) => {
    const rd = SCR.querySelector('.rd__in'); rd.replaceChildren(); [...SCR.children].forEach((e) => { if (!e.contains(rd)) e.style.visibility = 'hidden' }); document.querySelectorAll('#ph .pet,#ph .buddy,#ph .sb,#ph .cap').forEach((e) => { e.style.visibility = 'hidden' })
    const s = { a0: { t: '', b: '', o: [[q.text, 'a1']] }, a1: { t: '', b: '', e: 1, o: [] } }, st = { i: 100, done: true, result: '', n: { name: '', _jn: { k: 'story', a: 'a0', s } } }; ECHO.put(st, [{ t: q.text, b: q.after.join('\n'), fs: q.fs, ls: q.lines, dw: q.dwell }])
    const el = h('div', { class: 'nx done' }, h('div', { class: 'nx__b' }, h('div', { class: 'nx__r' }))), w = S.wrong, all = S.stops; S.wrong = 0; S.stops = [{ n: { _jn: { k: 'x' } }, done: true }]; rd.append(el); ECHO.settle(el, st); S.wrong = w; S.stops = all; SCR.querySelector('.rd').scrollTop = 0
  }, rec)
  await echo(SAID); await wait(1800); o.echo = await phone(); o.echoY = await p.evaluate(() => SCR.querySelector('.nx .nx__r').getBoundingClientRect().top - ph().getBoundingClientRect().top)
  await p.close(); return o
}

/* ---------- 小程序 ---------- */
async function mini(b, url, look, at) {
  const o = {}, pal = palOf(look), page = async (u) => { const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: D }); p.on('pageerror', (e) => o.err.push(u + ' ' + e.message)); await p.goto(url + u); await p.evaluate(() => Promise.all([document.fonts.load('30px Rub', '抱'), document.fonts.load('20px CyWenKai', '后')])); return p }
  o.err = []
  await Promise.all([(async () => {
    const p = await page('/_echo'), put = async (data) => { await p.evaluate(([l, c, d]) => { if (window.MM) window.MM.kill(); const P = document.getElementById('page'); P.className = 'play look--' + l + ' look-palette--' + c; P.innerHTML = '<div style="height:120px"></div><div id=h></div>'; window.MM = window.mount('story-echo', document.getElementById('h'), { show: true, look: l, pal: c, font: 'Rub', data: d }) }, [look, pal, data]); await wait(700) }
    await put(echoData); o.echo = await p.screenshot(); o.echoY = 120
    await put({ ...echoData, said: [{ text: SAID.text, after: SAID.after }] }); o.plainEcho = await p.screenshot()
    o.marks = []; for (const [misses, clean] of MARKS) { await put({ kind: 'text', answer: '渡口', misses, clean }); o.marks.push(await p.evaluate(() => document.querySelector('.ec__face').src)) }
    o.bg = await p.evaluate(() => getComputedStyle(document.getElementById('page')).backgroundColor); await p.close()
  })(), (async () => {
    const p = await page('/_end'), bg = require(path.join(RUN, 'skins/index.js')).skin(look, pal).bg
    const go = async (r, reach, note) => {
      await p.evaluate(([l, c, r, i, bg]) => { if (window.inst) window.inst.detach(); document.querySelector('#app').replaceChildren(); window.boot({ show: true, look: l, pal: c, run: r, page: { name: '最后一件失物', inks: i, font: 'Rub' }, reduced: false, data: null, pet: 'peng', petName: '', part: 'solo' }, bg) }, [look, pal, r, note, bg]); await wait(700)
      await p.evaluate((want) => { const f = inst._flow, ink = req('pages/playrun/components/story-echo/ink.js'), l = inst._ink.l; f.touch(Date.now()); inst._stopInk(); let q = 1; if (want < 1) for (q = 0; q < 1 && ink.reach(l, q) / l.L < want;) q += 0.002; inst._drawInk(q) }, reach); await wait(120)
      return p.screenshot()
    }
    o.half = await go(run, at, inks); o.full = await go(run, 1, inks); o.cut = await go(regret, 1, inks); o.plainFull = await go(run, 1, {}); await p.close()
  })(), (async () => {
    const p = await page('/_card'), data = { ...demo.圆满.data, said: run.echo[1], sideSaid: run.echo[0], inks, font: 'Rub', endingName: '你送过了河', dice: [run.start, run.mid, run.end] }
    await p.evaluate(([l, c, d]) => { const w = LOAD('turn.wxs'), sk = LOAD('face.js').cardBase(l, c); document.body.style.background = sk.bg; window.C = MOUNT(document.getElementById('host'), '', { show: true, look: l, pal: c, reduced: true, data: d, pet: 'peng', petName: '' }, { turn: w }) }, [look, pal, data]); await wait(900); o.front = await p.screenshot()
    await p.evaluate(() => { const e = document.querySelector('.rc__card');['touchstart', 'touchend'].forEach((t) => { const q = new Event(t); q.touches = t === 'touchend' ? [] : [{ clientX: 150, clientY: 300 }]; e.dispatchEvent(q) }) }); await wait(500); o.back = await p.screenshot(); await p.close()
  })()])
  return o
}

/* ---------- 拼图：每格是整屏图里截的一块，单位是 390 宽时的像素 ---------- */
const src = (b) => (typeof b === 'string' ? b : 'data:image/png;base64,' + b.toString('base64'))
async function sheet(b, name, rows, k) {
  const p = await b.newPage({ viewport: { width: 200, height: 200 }, deviceScaleFactor: D })
  const cell = (c) => (typeof c === 'string' ? `<td class=t>${c}</td>` : `<td><p>${c.t}</p>${c.many ? c.many.map((s) => `<img src="${src(s)}" style="width:44px;height:44px;background:${c.bg};padding:6px">`).join('') : `<i style="width:${c.w * k}px;height:${c.h * k}px"><img src="${src(c.s)}" style="width:${390 * k}px;margin:${-c.y * k}px 0 0 ${-c.x * k}px"></i>`}</td>`)
  await p.setContent(`<style>body{margin:0;display:inline-block;padding:8px;background:#6f7176;font:12px sans-serif;color:#fff}td{padding:4px;vertical-align:top}p{margin:0 0 3px}i{display:block;overflow:hidden}img{display:inline-block;vertical-align:top}.t{vertical-align:middle}td{white-space:nowrap}</style><table>${rows.map((r) => `<tr>${r.map(cell).join('')}</tr>`).join('')}</table>`); await wait(200)
  const z = await p.evaluate(() => [document.body.scrollWidth, document.body.scrollHeight]); await p.setViewportSize({ width: z[0], height: z[1] })
  let q = 88, j; do { j = await p.screenshot({ type: 'jpeg', quality: q, fullPage: true }); q -= 8 } while (j.length > 198e3 && q > 20); fs.writeFileSync(path.join(OUT, name + '.jpg'), j); console.log(name + '.jpg', Math.round(j.length / 1024) + 'KB'); await p.close()
}

;(async () => {
  fs.mkdirSync(OUT, { recursive: true }); const s = await serve(), b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'] }), all = {}, looks = process.env.LOOK ? [process.env.LOOK] : LOOKS; let bad = 0
  await Promise.all(looks.map(async (l) => { const w = await web(b, s.url, l), m = await mini(b, s.url, l, w.at); all[l] = [w, m]; console.log(l, '网页停在', w.at.toFixed(3)); if (m.err.length) { bad++; console.log(l, m.err) } }))
  const two = (l, k, t, x, y, w, h) => [{ t: '网页 · ' + t, s: all[l][0][k], x, y, w, h }, { t: '小程序 · ' + t, s: all[l][1][k], x, y, w, h }]
  for (const l of looks) {
    const [w, m] = all[l], e = (o, t) => ({ t, s: o.echo, x: 0, y: Math.max(0, o.echoY - 12), w: 390, h: 230 })
    await sheet(b, l + '-故事和结局', [[e(w, '网页 · 故事里的回声'), e(m, '小程序 · 故事里的回声')], two(l, 'half', '结局写到一半', 0, 250, 390, 300), two(l, 'full', '结局写完', 0, 250, 390, 300), two(l, 'cut', '遗憾版写完（最后几个字没写成）', 0, 250, 390, 300)], 0.9)
    await sheet(b, l + '-纪念卡', [[...two(l, 'front', '正面', 30, 100, 330, 515), ...two(l, 'back', '背面', 30, 100, 330, 515)]], 0.9)
  }
  await sheet(b, '圆记号', looks.map((l) => [l, { t: '网页：素圆 / 错 1 / 错 3 / 错 9 / 一次答对', many: all[l][0].marks, bg: all[l][1].bg }, { t: '小程序：没给 / 错 1 / 错 3 / 错 9 / 一次答对', many: all[l][1].marks, bg: all[l][1].bg }]), 1)
  await sheet(b, '换手机只有字', looks.map((l) => [l, { t: '回声', s: all[l][1].plainEcho, x: 0, y: 108, w: 390, h: 200 }, { t: '结局', s: all[l][1].plainFull, x: 0, y: 280, w: 390, h: 200 }]), 0.8)
  await b.close(); s.close(); process.exit(bad ? 1 : 0)
})().catch((e) => { console.error(e); process.exit(1) })
