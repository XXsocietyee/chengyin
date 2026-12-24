'use strict'
// 连续帧：答对一站点「继续」，从前 200 毫秒到后 2500 毫秒，每 100 毫秒一格，服务器慢一秒。真 index.wxml、真组件的数据和样式，浏览器里画；淡入淡出按时间一格格推。
// 遮罩图、上好色的图都当作慢 300 毫秒才到：遮罩图没到的露出底色，底图没到的什么都没有。画布没有，滚到哪按台子的盒子对那一行。
// 用法：node film.js stardust|paper|survival|cyber 出图.png     （在哪一份代码里跑就拍哪一份；并排用 sheet.sh）
const nowMs = Date.now, wait = setTimeout, path = require('node:path'), fs = require('node:fs'), os = require('node:os'), { spawnSync } = require('node:child_process')
const { road, draw, X } = require('./kit.js'), [look, out] = process.argv.slice(2), W = 390, H = 867, STEP = 100, FROM = -200, TO = 2500, ms = (n) => new Promise((r) => wait(r, n))
const real = () => { const a = Date.now(), b = nowMs(); global.setTimeout = wait; Date.now = () => a + nowMs() - b }   // 录的时候不快进
;(async () => {
  const w = await road({ look: { style: look.toUpperCase(), palette: 'DEFAULT' }, lookClass: 'look--' + look + ' look-dice' }), p = w.page
  await w.go(); await w.give('choice', true); await w.read()
  const kid = (n) => (n.tag === 'cy-icon' ? { data: { name: n.attrs.name, size: Number(/\d+/.exec(n.attrs.size)[0]) }, kids: {} } : n.tag === 'run-stage' ? w.stage.c : n.tag === 'story-side' ? (/dice\.way/.test(n.attrs.data || '') ? w.side.c : null) : null)
  const snap = () => { const last = w.box.rows().filter((r) => !r.old && r.p.kind !== 'game').pop(); return { v: JSON.parse(JSON.stringify(draw.tree(draw.PLAY, p.data, kid))), id: last ? 'chapter-block-' + last.i : '', nid: last && last.p.nodeId ? 'chapter-game-' + last.p.nodeId : '', top: last ? w.box.rect(last).top : null } }
  await ms(100); real(); clearTimeout(p._quizG);   // 改前那一份：读回复时起的钟还是快十倍的，拆掉
  w.lag = 1000; const shots = [], t0 = nowMs() - FROM; let hit = false
  for (let at = FROM; at <= TO; at += STEP) { while (nowMs() - t0 < at) await ms(2); if (!hit && at >= 0) { hit = true; w.shell.onNext(); await ms(1) } shots.push(snap()) }
  const { chromium } = require('playwright'), br = await chromium.launch(), pg = await (await br.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2 })).newPage()
  await pg.route('**/*', (r) => { const u = new URL(r.request().url()), f = path.join(X, decodeURIComponent(u.pathname)); if (u.pathname === '/__film') return r.fulfill({ contentType: 'text/html', body: '<!doctype html><meta charset=utf-8><body><div id=app></div>' }); if (u.hostname === 'film' && fs.existsSync(f) && fs.statSync(f).isFile()) return r.fulfill({ path: f }); return r.request().resourceType() === 'image' ? r.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="100"><rect width="80" height="100" fill="#456"/></svg>' }) : r.abort() })
  await pg.goto('http://film/__film')
  const all = new Set(), add = (f) => { if (all.has(f) || !fs.existsSync(f + '.wxss')) return; all.add(f); Object.values(draw.load(f).using).forEach(add) }; ['pages/playrun/components/run-stage/index', 'pages/playrun/components/story-side/index', 'components/cy/icon/index'].forEach((b) => add(path.join(X, b)))
  const icons = fs.readFileSync(path.join(X, 'components/cy/icon/icons.wxss'), 'utf8').replace(/@supports[^{]*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, '')
  await pg.addStyleTag({ content: draw.BASE + draw.style([...all]) + icons + '.cyi{display:block}.cyi::before{content:"";display:block;width:100%;height:100%;background:currentColor;-webkit-mask:var(--cyi-m) center/contain no-repeat}.is-late-pic.cyi::before{-webkit-mask:none}img.is-late-pic{visibility:hidden}' }); await pg.evaluate('(' + draw.browser + ')()')
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sl-')); let k = 0
  for (const s of shots) {
    await pg.evaluate(([v, id, nid, top, first, step]) => {
      window.PATCH(v, {}); const b = document.querySelector('.chfull__scroll'), r = document.getElementById(nid) || document.getElementById(id)
      document.querySelectorAll('.cyi, .fx-story__hd img, .ch-route img').forEach((e) => { if (e._age === undefined) e._age = first ? 1e4 : 0; else e._age += step; e.classList.toggle('is-late-pic', e._age < 300) })
      document.querySelectorAll('[id^="echo-"]').forEach((e) => { if (!e._t) { e._t = 1; e.style.cssText = 'display:block;height:40px;padding-left:28px'; e.textContent = '● 做完的那一行' } })
      if (b && r && top != null) b.scrollTop += r.getBoundingClientRect().top - top
      document.body.offsetWidth; document.getAnimations().forEach((a) => { if (first) { a.finish(); return } a.pause(); if (a._on) a.currentTime = Number(a.currentTime) + step; a._on = 1; const e = a.effect.getComputedTiming().endTime; if (a.currentTime >= e) a.finish() })
    }, [s.v, s.id, s.nid, s.top, k === 0, STEP])
    await pg.screenshot({ path: path.join(dir, String(k++).padStart(3, '0') + '.png') })
  }
  await br.close(); const n = shots.length
  spawnSync('ffmpeg', ['-y', '-v', 'error', '-i', path.join(dir, '%03d.png'), '-vf', `scale=130:-2:flags=area,tile=14x2:padding=4:color=gray`, '-frames:v', '1', out], { stdio: 'inherit' })
  spawnSync('ffmpeg', ['-y', '-v', 'error', '-i', path.join(dir, '%03d.png'), '-vf', `select='eq(n,1)+eq(n,2)+eq(n,3)+eq(n,4)+eq(n,8)+eq(n,14)+eq(n,20)+eq(n,26)',crop=780:330:0:80,scale=300:-2:flags=area,tile=8x1:padding=4:color=gray`, '-vsync', '0', '-frames:v', '1', out.replace(/\.png$/, '-top.png')], { stdio: 'inherit' })
  fs.rmSync(dir, { recursive: true }); w.close(); process.exit(0)
})().catch((e) => { console.error(e); process.exit(1) })
