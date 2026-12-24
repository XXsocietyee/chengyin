'use strict'
// 题收起、落进故事的前后六格：真故事页、真外壳、真的「做完那一行」的 wxml 和样式，浏览器里画。做法同 story-land/film.js；这里没有画布，写的那句用系统楷体代替手写字，成品图是样例。
// 用法：node tests/playrun/q-seen/film.js image|story stardust|paper|survival|cyber 出图目录        （在哪一份代码里跑就拍哪一份：改以前那一份把这个目录拷过去）
const nowMs = Date.now, wait = setTimeout, path = require('node:path'), fs = require('node:fs')
const { road, draw, X } = require('../story-land/kit.js'), { KINDS } = require('../m7-q/kit.js'), PICS = Object.values(require('../m5-4/pics.json')), E = require(path.join(X, 'pages/playrun/components/story-echo/model.js'))
const [kind, look, out] = process.argv.slice(2), W = 390, H = 844, AT = [-100, 120, 320, 560, 900, 2400], ms = (n) => new Promise((r) => wait(r, n)), NAME = '洇开的两个字'
const real = () => { const a = Date.now(), b = nowMs(); global.setTimeout = wait; Date.now = () => a + nowMs() - b }
const svg = (h, x) => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="390" height="${h}">${x}</svg>`)
;(async () => {
  const w = await road({ kinds: [kind], look: { style: look.toUpperCase(), palette: 'DEFAULT' }, lookClass: 'look--' + look + ' look-dice', body: (d) => { d.nodes.forEach((n) => { n.name = NAME }) } }), p = w.page
  const send = w.app.sendRequest; w.app.sendRequest = (r) => send(/advanced\/(action|state)/.test(r.url) ? Object.assign({}, r, { success: (x) => { const v = JSON.parse(JSON.stringify(x)), s = ((v.data.playKit || {}).branch || {}).currentStep; if (s && s.terminal) { s.title = '门开了'; s.body = '屋里亮着一盏灯。\n钥匙还挂在原处。' } r.success(v) } }) : r)
  const find = p.selectComponent, last = () => w.box.rows().filter((r) => !r.old && r.p.kind === 'stopdone').pop(), top = () => { const r = last(); return r ? w.box.rect(r).top : null }
  p.selectComponent = (q) => (/^#echo-/.test(q) && last() ? { spot: (cb) => cb(top() == null ? null : { left: 10.4, top: top(), width: 12, height: 30.7 }), where: () => Promise.resolve({ top: top(), x: 30, y: top() + 37, w: 330, drawn: true }) } : find(q))
  p.setData({ reducedMotion: false }); await w.go(); const s = w.shell, ink = look === 'paper' ? '#EEE6D2' : '#F2F2F0'
  if (kind === 'story') { await w.give(kind, false); s._kid().end = () => {} }
  w.answer(KINDS[kind].right); await w.until(() => w.ph === 'right', '判对')
  const at = kind === 'story' ? { x: 0, y: 360, w: 390, h: 82 } : { x: 60, y: 190, w: 270, h: 360 }
  s.onSettle({ detail: { seq: s._m.view().receipt.seq, at, image: kind === 'story' ? svg(82, `<text x="76" y="52" font-size="40" fill="${ink}" font-family="STKaiti,KaiTi,Noto Serif CJK SC">敲门</text>`) : PICS[2], ...(kind === 'story' ? { said: [{ text: '敲门', fs: 40, x: 76, lines: ['敲门'], dwell: '11', after: [] }] } : null) } })
  await w.until(() => w.ph === 'read' && s._m.view().ready, '能点继续', 6000)
  s.onPic({ type: 'load', detail: {} }); await ms(20)   // 这里没有真的 <image>，替它说装好了
  const echo = (n, d) => { const e = ((p.data.dice || {}).echo || {})[d.item && d.item.nodeId] || (d.item || {}).echo; if (!e) return null; const m = E.view(Object.assign({}, e, e.kind === 'image' ? { img: PICS[2] } : null)); return { live: true, kids: {}, data: { m, lk: look, pl: 'default', dot: '', bare: true, busy: false, rows: m.said.map((q, k) => ({ k, text: q.text, h: Math.round(q.fs * 1.42), img: '', after: q.after.map((t, i) => ({ k: i, t })) })) } } }
  const kid = (n, d) => (n.tag === 'cy-icon' ? { data: { name: n.attrs.name, size: 40 }, kids: {} } : n.tag === 'run-stage' ? w.stage.c : n.tag === 'story-echo' ? echo(n, d) : null)
  const snap = () => { const r = last(); return { v: JSON.parse(JSON.stringify(draw.tree(draw.PLAY, Object.assign({}, p.data, { reducedMotion: true }), kid))), id: r ? 'chapter-block-' + r.i : '', top: top() } }
  await ms(100); real(); w.lag = 1000; const shots = [], t0 = nowMs() + 100; let hit = false
  for (const t of AT) { while (nowMs() - t0 < t) { await ms(2); if (!hit && nowMs() >= t0) { hit = true; s.onNext(); await ms(1) } } shots.push(snap()) }
  const { chromium } = require('playwright'), br = await chromium.launch(), pg = await (await br.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1.5 })).newPage()
  await pg.route('**/*', (r) => { const u = new URL(r.request().url()), f = path.join(X, decodeURIComponent(u.pathname)); if (u.pathname === '/__film') return r.fulfill({ contentType: 'text/html', body: '<!doctype html><meta charset=utf-8><body><div id=app></div>' }); if (u.hostname === 'film' && fs.existsSync(f) && fs.statSync(f).isFile()) return r.fulfill({ path: f }); return r.abort() })
  await pg.goto('http://film/__film')
  const all = new Set(), add = (f) => { if (all.has(f) || !fs.existsSync(f + '.wxss')) return; all.add(f); Object.values(draw.load(f).using).forEach(add) }; ['pages/playrun/components/run-stage/index', 'pages/playrun/components/story-echo/index', 'components/cy/icon/index'].forEach((b) => add(path.join(X, b)))
  await pg.addStyleTag({ content: draw.BASE + draw.style([...all]) + fs.readFileSync(path.join(X, 'components/cy/icon/icons.wxss'), 'utf8') + '.ec__plain{font-size:40px!important}#storyTail{height:900px!important}.is-ink,.is-ink *{opacity:1!important;color:var(--lk-ink)!important}.qs__pic.is-hold{opacity:1!important;transition:none!important}[data-fit=aspectFill]{object-fit:cover}wx-c{display:block}' }); await pg.evaluate('(' + draw.browser + ')()')
  fs.mkdirSync(out, { recursive: true }); let was = AT[0]
  for (let k = 0; k < shots.length; k += 1) {
    await pg.evaluate(([v, id, y, first, step]) => {
      window.PATCH(v, {}); const b = document.querySelector('.chfull__scroll'), r = (document.getElementById(id) || document).querySelector('.ec'), fix = () => { if (!b || !r || y == null) return; b.style.transform = ''; b.scrollTop += r.getBoundingClientRect().top - y; b.style.transform = `translateY(${y - r.getBoundingClientRect().top}px)` }; fix()   // 样例短，滚不动的那一截整块挪
      document.body.offsetWidth; document.getAnimations().forEach((a) => { const end = a.effect.getComputedTiming().endTime; if (!Number.isFinite(end)) { a.pause(); return } if (first) { a.finish(); return } a.pause(); if (a._on) a.currentTime = Number(a.currentTime) + step; else { a._on = 1; a.currentTime = step } if (a.currentTime >= end) a.finish() }); fix()
    }, [shots[k].v, shots[k].id, shots[k].top, k === 0, AT[k] - was]); was = AT[k]
    await pg.screenshot({ path: path.join(out, `${process.env.SAY || ""}${kind}-${look}-${k}.png`) })
  }
  // 六格一张，一张最多放四屏：前三格、后三格各一张
  for (const [part, from] of [['前', 0], ['后', 3]]) {
    const m = await br.newPage({ viewport: { width: 3 * 398 + 8, height: 900 }, deviceScaleFactor: 1.5 }), who = process.env.SAY || '改后', cell = [0, 1, 2].map((i) => `<div>${who} · 点「继续」${AT[from + i] < 0 ? '前' : '后'} ${Math.abs(AT[from + i])} 毫秒<img src="data:image/png;base64,${fs.readFileSync(path.join(out, `${process.env.SAY || ""}${kind}-${look}-${from + i}.png`)).toString('base64')}"></div>`).join('')
    await m.setContent(`<style>body{margin:0;background:#777;font:14px/22px "Noto Sans CJK SC";color:#fff}main{display:flex;gap:8px;padding:4px 8px}img{display:block;width:390px}</style><main>${cell}</main>`); await m.waitForFunction(() => [...document.images].every((i) => i.complete))
    const f = path.join(out, `落进故事-${kind === 'image' ? '照片' : '剧情'}-${{ stardust: '星尘', paper: '纸本', survival: '末世', cyber: '城市' }[look]}-${who}-${part}三格.jpg`); let q = 88; do { await m.screenshot({ path: f, type: 'jpeg', quality: q, fullPage: true }); q -= 6 } while (fs.statSync(f).size > 480 * 1024 && q > 30)
  }
  for (let k = 0; k < shots.length; k += 1) fs.unlinkSync(path.join(out, `${process.env.SAY || ""}${kind}-${look}-${k}.png`))
  await br.close(); w.close(); process.exit(0)
})().catch((e) => { console.error(e); process.exit(1) })
