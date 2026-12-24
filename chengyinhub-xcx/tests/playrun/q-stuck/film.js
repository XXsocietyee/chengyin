'use strict'
// 连续帧：点「继续」（36、43）、滑到章底（41）前后各 4 秒，每 100 毫秒一格，20 格一行。真 index.wxml、真组件的数据和样式，浏览器里画；画布、过渡没有，滚到哪按台子的盒子对那一行。
// 用法：node film.js back|end stardust|paper|survival|cyber 出图.jpg
const nowMs = Date.now, wait = setTimeout, path = require('node:path'), fs = require('node:fs'), { spawnSync } = require('node:child_process')
const { start } = require('./kit.js'), draw = require('../story-page/film-draw.js')
const [what, look, out] = process.argv.slice(2), X = draw.X, W = 390, H = 867, N = 80, ms = (n) => new Promise((r) => wait(r, n))
const real = () => { const a = Date.now(), b = nowMs(); global.setTimeout = wait; Date.now = () => a + nowMs() - b }   // 录的时候不快进，钟接着走
;(async () => {
  const w = await start({ kinds: [what === 'back' ? 'sorting' : 'choice'], jump: true, cut: true, present: what === 'back' ? 'fullscreen' : 'inline', look: { style: look.toUpperCase(), palette: 'DEFAULT' }, lookClass: 'look--' + look + ' look-dice' }), p = w.page, kind = what === 'back' ? 'sorting' : 'choice', at = what === 'back' ? 3 : 2
  await w.opening(); w.clear(); w.jumpy = true
  for (let n = 1; n <= at; n += 1) {
    await w.start(n); await w.give(kind, true); await w.until(() => w.shell && w.ph === 'read' && w.shell._m.view().ready, '能点继续', 6000)
    if (n < at || what === 'end') { w.shell.onNext(); await w.until(() => w.done.has(n), '走完'); await ms(200) }
    if (n < at && p._chapterTrailNext) { p.onStoryDone(); await w.until(() => !p._chapterTrailNext, '下一章'); await w.door() }
  }
  const snap = () => { const kid = (n) => (n.tag === 'run-stage' ? w.stage.c : n.tag === 'story-echo' ? null : n.tag === 'story-side' ? (/dice\.way/.test(n.attrs.data || '') ? w.side.c : null) : null), id = what === 'back' ? 9003 : 9002, row = w.box.rows().find((r) => String(r.p.nodeId) === String(id)), last = w.box.rows()
    return { v: JSON.parse(JSON.stringify(draw.tree(draw.PLAY, p.data, kid))), id, top: row ? w.box.rect(row).top : null, zero: w.box.top < 1, low: w.box.most() > 0 && w.box.top >= w.box.most() - 1 } }
  await w.door(); real(); w.lag = 1100; const shots = [], t0 = nowMs()
  for (let i = 0; i < N; i += 1) {
    while (nowMs() - t0 < i * 100) await ms(2)
    if (i === 40 && what === 'back') w.shell.onNext()
    if (what === 'end' && i >= 32 && i < 42) w.box.swipe(140)
    shots.push(snap())
  }
  const { chromium } = require('playwright'), br = await chromium.launch(), pg = await (await br.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2 })).newPage()
  const pic = '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="100"><rect width="80" height="100" fill="#456"/></svg>'
  await pg.route('**/*', (r) => { const u = new URL(r.request().url()), f = path.join(X, decodeURIComponent(u.pathname)); if (u.pathname === '/__film') return r.fulfill({ contentType: 'text/html', body: '<!doctype html><meta charset=utf-8><body><div id=app></div>' }); if (u.hostname === 'film' && fs.existsSync(f) && fs.statSync(f).isFile()) return r.fulfill({ path: f }); return r.request().resourceType() === 'image' ? r.fulfill({ contentType: 'image/svg+xml', body: pic }) : r.abort() })
  await pg.goto('http://film/__film')
  const all = new Set(), add = (f) => { if (all.has(f) || !fs.existsSync(f + '.wxss')) return; all.add(f); Object.values(draw.load(f).using).forEach(add) }; ['pages/playrun/components/run-stage/index', 'pages/playrun/components/story-side/index'].forEach((b) => add(path.join(X, b)))
  await pg.addStyleTag({ content: draw.BASE + draw.style([...all]) + '*{transition:none!important;animation:none!important}' }); await pg.evaluate('(' + draw.browser + ')()')
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'qs-')); let k = 0
  for (const s of shots) {
    await pg.evaluate(([v, id, top, zero, low]) => { window.PATCH(v, {}); const b = document.querySelector('.chfull__scroll'), r = document.getElementById('chapter-game-' + id); if (!b) return; if (zero) b.scrollTop = 0; else if (low) b.scrollTop = 1e6; else if (r && top != null) b.scrollTop += r.getBoundingClientRect().top - top }, [s.v, s.id, s.top, s.zero, s.low])
    await pg.evaluate(() => document.querySelectorAll('[id^="echo-"]').forEach((e) => { if (!e._t) { e._t = 1; e.style.cssText = 'display:block;height:40px'; e.textContent = '● 做完的那一行' } }))
    await pg.screenshot({ path: path.join(dir, String(k++).padStart(3, '0') + '.png') })
  }
  await br.close(); spawnSync('ffmpeg', ['-y', '-v', 'error', '-i', path.join(dir, '%03d.png'), '-vf', 'scale=150:-2:flags=area,tile=20x4:padding=4:color=gray', '-frames:v', '1', '-q:v', '7', out], { stdio: 'inherit' }); fs.rmSync(dir, { recursive: true }); w.close(); process.exit(0)
})().catch((e) => { console.error(e); process.exit(1) })
