#!/usr/bin/env node
'use strict'
/* 照 r11-zi/pair.js 改的：--pets 给「宠物/动作.webp」那一层，每张图宽不对就报错停下；退场曲线的变量带上；清单多认 pet、corner；多报两边的暗场和骰子位置。
   --fast 1：滚着的时候一帧不画，停稳那一帧补画一次（拍停稳前那几张时不起作用）；--gl 换显卡那一层；--only 名字后面加 $ 是整个名字对上才算。
   照 jia-page/pair.js 改的，多了：滚着不画（gl.js）、--scale、--side web|mini、--jobs 文件、--mask 多拍一张遮罩。连续帧见 film.js。
   对照图：网页、小程序同一主题、同一落点、同一毫秒，各出一张原尺寸 png（三倍）。
   node pair.js --site <proto/run/site> --pets <pet-art/peng> --out <目录> [--only 名字,名字] [--xcx <打了 r7-jia-ball.patch 的 chengyinhub-xcx>]
   产品代码一个字不动，只在截图时换三样：随机数两边同一颗种子；小程序最后停的位置挪到网页停的位置（用它自己 plan.shift 那条路，慢慢摊进去；第 6 条两边都指定停在最靠边的地方）；像素比改成 3。
   小程序故事页的底图用网页故事页同一毫秒的底图；时间和胶囊是系统的，也用网页那一份。 */
const fs = require('node:fs'), path = require('node:path')
const o = {}; for (let a = process.argv.slice(2), i = 0; i < a.length; i += 2) o[a[i].slice(2)] = a[i + 1]
const XCX = path.resolve(o.xcx || path.join(path.join(__dirname, '../../../../../chengyinhub-xcx'))), SHOT = path.join(XCX, 'scripts/dice-shot')
const { SITE, launch, openPage } = require(path.join(SHOT, 'browser.js')), { buildPage } = require(path.join(SHOT, 'page.js')), { rng } = require(path.join(XCX, 'pages/playrun/components/run-ball/engine/sim.js'))
const MAN = require(path.join(XCX, 'pages/playrun/skins/assets-manifest.js')), JOBS = require(path.resolve(o.jobs || path.join(XCX, 'pages/playrun/components/run-win/test/pair-jobs.js'))), Z = +o.scale || 3, GLJ = `(${require(o.gl ? path.resolve(o.gl) : '../r11-zi/gl.js')})();`, F = 1000 / 60 + 1e-7
const back = (j, n) => !!j.back && n * F >= j.back - 0.1 && (n - 1) * F < j.back - 0.1   // 第几毫秒按返回
const hand = (j, n) => { const t = n * F; if (!j.hand || t < j.hand) return null; const u = t - j.hand; if (u > j.hold) return u - F <= j.hold ? ['up', 0] : null; return [u < F ? 'down' : 'move', Math.sin(Math.min(1, u / 260) * Math.PI / 2) * j.far] }

/* 停稳前那一段：滚着的时候先都拍下来，停稳了只留最后 j.pre 张，按离停稳还有几毫秒改名 */
const keepPre = (j, k, side, roll) => { if (!j.pre) return; const l = fs.readdirSync(o.out).filter((f) => f.startsWith(k)).sort(); l.forEach((f, i) => { const p = path.join(o.out, f); if (i < l.length - j.pre) fs.unlinkSync(p); else fs.renameSync(p, path.join(o.out, `${j.name}-${side}-${j.label}${(+f.slice(2, -4) - 1000) * F - roll - 0.05}毫秒.png`)) }) }

async function web(b, j) {
  const { page, errors, close } = await openPage(b, { w: 1440, h: 1000, scale: Z, mounts: { '/': path.resolve(o.site) } })
  await page.route(/\/run\.js(\?|$)/, (r) => { const src = fs.readFileSync(path.join(o.site, 'run.js'), 'utf8'), a = 'me.landed = now(); pose.ln = 0;'; const b = 'log.tried = S.tried; if (!b) return;'; if (!src.includes(a) || !src.includes(b)) throw new Error('网页源码变了'); r.fulfill({ contentType: 'text/javascript; charset=utf-8', body: src.replace(b, b + ' if (window.__want) { const e = (b.n - 1) * 3; b.shift[0] = __want[0] - b.P[e]; b.shift[2] = __want[1] - b.P[e + 2]; }').replace(a, a + ' { const q = local(K.pos); (window.__landed = window.__landed || []).push([q[1], -q[0]]); }') }) })   // 只记下停在哪
  await page.addInitScript(GLJ)
  await page.addInitScript(() => { const all = document.getAnimations.bind(document); document.getAnimations = () => all().filter((x) => !x.timeline || x.timeline instanceof DocumentTimeline) })
  await page.addInitScript(`${fs.readFileSync(path.join(SHOT, 'vtime.js'), 'utf8')};window.__vt=makeVTime(true);window.__rng=${rng.toString()};`)
  if (j.pre) await page.exposeFunction('__shot', (i) => page.screenshot({ path: path.join(o.out, `_w${1000 + i}.png`), clip: page.__clip }))
  await page.goto(`${SITE}/index.html`); await page.waitForFunction(() => window.RP && document.fonts.status === 'loaded', null, { polling: 50, timeout: 20000 })
  await page.evaluate(async (j) => {
    const s = document.createElement('style'); s.textContent = `#ph{width:${j.w}px!important;height:${j.h}px!important;border-radius:0!important;-webkit-mask-image:none!important;mask-image:none!important;box-shadow:none!important}
      .k-bg *,.k-sys *{transition:none!important}.k-bg :is(.dz,.bb,.dz-back,.sb,.cap,.rd,.pt,.jn,.hud2,.seals,.gauge,.lamp,.walkpill,.eggb,.fl,.tophd){opacity:0!important}.k-bg canvas.world{translate:none!important;scale:none!important}
      .k-clear,.k-clear body,.k-clear #ph{background:transparent!important}.k-clear body *{visibility:hidden!important}.k-clear #ph>:is(.sb,.cap),.k-clear #ph>:is(.sb,.cap) *{visibility:visible!important}`; document.head.append(s)
    while (GAMES.length < 5) GAMES.push(GAMES[0]); await __vt.adv(64, 32); RP.set(0, j.look, j.pal); Math.random = __rng(j.seed || 5)
    if (j.ball) { RP.go('snd'); await __vt.adv(2600, 60); document.querySelectorAll('.swal2-container').forEach((e) => e.remove()); Object.assign(ST(), { hp: 5, sta: 9, luck: 4 }, { [j.ball]: 0 }); RUNS[S.g.id].ball = { hp: 2, sta: 3, hits: 3 }; HEAL.open(j.ball); window.__me = HEAL.cur; window.__t0 = performance.now(); return }
    if (j.kind === 'mid') { RP.go('snd'); await __vt.adv(2600, 60); Object.assign(ST(), { hp: 5, sta: 9, luck: 4 }); DICE.force = j.n; DICE.open({ need: 16, say: j.say, bonus: Array.from({ length: 5 }, () => ({ k: 'hp', n: 1, t: '一颗心，加 1' })) }) } else { RP.go('start', String(j.n)) }
    for (let i = 0; i < 400 && !(DICE.cur && DICE.cur.st === 'wait'); i++) await __vt.adv(16, 16); if (DICE.cur.st !== 'wait') throw new Error('没轮到掷'); window.__t0 = performance.now(); window.__mute = !!j.throw
  }, j)
  page.__clip = await page.locator('#ph').boundingBox()
  if (j.throw) {
    await page.evaluate(async (j) => { await __vt.adv(900, 30); Math.random = __rng(j.seed || 5); DICE.force = j.n; window.__want = j.want || null; DICE.cur.cast(j.throw); window.__t0 = performance.now() }, j)
    if (j.from === 'land') await page.evaluate(async ([F, j]) => { for (let i = 0; i < 400 && DICE.cur.st === 'roll'; i++) { if (j.pre && i % 2 && DICE.cur.die.log && DICE.cur.die.log.slow) await __shot(i); window.__mute = j.fast || !(DICE.cur.die.log && DICE.cur.die.log.slow); await __vt.adv(F, F) } window.__mute = false; if (j.fast) await __vt.adv(.01, .01); window.__roll = performance.now() - __t0; window.__t0 = performance.now() }, [F, { pre: j.pre, fast: j.fast }])
  }
  keepPre(j, '_w', '网页', await page.evaluate(() => window.__roll)); const box = await page.locator('#ph').boundingBox(), out = { shots: [], info: {} }
  let n = 0; for (const at of j.at) {
    for (; (n + 1) * F <= at + 0.1; n++) { const ev = hand(j, n); await page.evaluate(async ([ev, F, r, last, bk]) => { if (ev && __me.el.isConnected) __me.el.dispatchEvent(new PointerEvent('pointer' + ev[0], { bubbles: true, cancelable: true, pointerId: 1, clientX: r.x + r.width / 2 + ev[1], clientY: r.y + 420 })); window.__mute = !last; if (bk) DICE.cur.back(); await __vt.adv(F, F) }, [ev, F, box, (n + 2) * F > at + 0.1, back(j, n)]) }
    const file = (q) => path.join(o.out, q === 'web' || q === 'mask' ? `${j.name}-网页-${j.label}${at}毫秒${q === 'mask' ? '-遮罩' : ''}.png` : `_${j.name}-${at}-${q}.png`), clip = { x: box.x, y: box.y, width: j.w, height: j.h }
    ;(out.lamp = out.lamp || []).push(await page.evaluate(() => { const g = typeof WIN !== 'undefined' && WIN.stage, k = DICE.cur && DICE.cur.die; const z = k && k.at(); return [g ? +g.U.dim.value.toFixed(3) : 0, g ? +g.U.t.value.toFixed(3) : 0, z && +z.x.toFixed(1), z && +z.y.toFixed(1), z && +z.r.toFixed(1)] })); const snap = async (q, cls, clear) => { await page.evaluate(([c, k]) => { if (c) ph().classList.add(c); if (k) document.documentElement.classList.add('k-clear'); return __vt.paint() }, [cls, clear]); await page.screenshot({ path: file(q), clip, omitBackground: !!clear }); await page.evaluate((c) => { if (c) ph().classList.remove(c); document.documentElement.classList.remove('k-clear') }, cls) }
    if (o.side !== 'mini') await snap('web'); if (o.mask) { await page.evaluate(async () => { __mask = true; await __vt.adv(.01, .01) }); await snap('mask'); await page.evaluate(() => { __mask = false }) } if (o.side !== 'web') { await snap('bg', 'k-bg'); await snap('sys', 'k-sys', true) } out.shots.push({ at, web: file('web'), bg: file('bg'), sys: file('sys') })
  }
  out.info = await page.evaluate(() => ({ roll: window.__roll, st: DICE.cur && DICE.cur.st, foot: DICE.cur && DICE.cur.g3.petBox(), die: DICE.cur && DICE.cur.die.at() }))
  out.land = await page.evaluate(() => window.__landed || null)
  await close(); if (errors.length) console.log('网页报错', j.name, [...new Set(errors)].slice(0, 2).map((e) => (e.match(/ERROR[^\n]*/) || [e.slice(0, 200)])[0])); return out
}

async function mini(b, j, w, html) {
  const { page, errors, lost, close } = await openPage(b, { w: j.w, h: j.h, scale: Z, mounts: { '/page.html': html, '/fs': '/', ['/fs' + XCX + '/__pets']: o.stage, '/__pets': o.stage, '/__bg': path.resolve(o.out), '/__pets2': o.stage, ['/fs' + XCX + '/__pets2']: o.stage, '/fonts': path.join(path.resolve(o.site), 'assets/fonts') } })
  await page.addInitScript(GLJ)
  if (j.pre) await page.exposeFunction('__shot', (i) => page.locator('#phone').screenshot({ path: path.join(o.out, `_m${1000 + i}.png`) }))
  await page.goto(`${SITE}/page.html`)
  await page.addStyleTag({ content: ':root{' + (fs.readFileSync(path.join(XCX, 'style/tokens.wxss'), 'utf8').match(/--cy-ease[\w-]*:[^;]+;/g) || []).join('') + '}' })
  await page.evaluate(async ([j, land, land0]) => {
    const f = (n, u) => { const q = new FontFace(n, `url(/fonts/${u})`); document.fonts.add(q); return q.load() }; await Promise.all([f('CyWenKai', 'wenkai-sub.woff2'), f('CyMaShan', 'mashan.woff2')])
    window.__land = land; window.__corner = j.corner; await SHOT.open({ scene: j.scene, look: j.look, pal: j.pal, pet: j.pet || 'peng', reduced: false, force: [], w: j.w, h: j.h }); Math.random = __rng(j.seed || 5)
    const find = (f) => { for (const e of document.querySelectorAll('#phone *')) { const i = e.inst; if (!i) continue; for (const c of [i, ...Object.values(i)]) if (c && typeof c === 'object' && f(c)) return c } return null }
    const until = async (f, n) => { for (let i = 0; i < n; i++) { const q = f(); if (q) return q; await SHOT.vt.adv(j.ball ? 4 : 8, 8) } throw new Error('没等到') }
    if (j.ball) { window.__b = await until(() => find((c) => c._game && c._game.sim), 300); return }
    const d = window.__d = await until(() => find((c) => c._s && c._s.flow && c._s.flow.st === 'wait'), 600)
    if (!j.throw) return; window.__mute = true
    await SHOT.vt.adv(900, 30); if (j.pre) for (const [sel, u] of land0) { const im = new Image(); im.src = u; await im.decode(); document.querySelector(sel).style.backgroundImage = `url(${u})` }   // 停稳前那一段的底图用停稳那一格的
    Math.random = __rng(j.seed || 5); d._s.flow.cast(j.throw)
    if (j.from === 'land') { const F = 1000 / 60 + 1e-7; let t = 0; for (let i = 0; i < 500 && /^(net|roll)$/.test(d._s.flow.st); i++) { if (j.pre && i % 2 && d._s.die.body.U.dimN > .02) await __shot(i); window.__mute = j.fast || !(d._s.die.body.U.dimN > .02); await SHOT.vt.adv(F, F); t += F; } window.__mute = false; if (j.fast) await SHOT.vt.adv(.01, .01); window.__roll = t; window.__at = [d._s.die.pos, d._s.geo().cam] }
  }, [j, w.land, w.shots.length ? [['.pg__bg', '/__bg/' + encodeURIComponent(path.basename(w.shots[0].bg))], ['.pg__sys', '/__bg/' + encodeURIComponent(path.basename(w.shots[0].sys))]] : []])
  keepPre(j, '_m', '小程序', await page.evaluate(() => window.__roll))
  let n = 0; for (const s of w.shots) {
    for (; (n + 1) * F <= s.at + 0.1; n++) { const ev = hand(j, n); await page.evaluate(async ([ev, F, W, last, bk]) => { const b = window.__b; if (ev && b._game) { const p = { clientX: W / 2 + ev[1], clientY: 420 }; if (ev[0] === 'up') b.onUp({ touches: [], changedTouches: [p] }); else b[ev[0] === 'down' ? 'onDown' : 'onMove']({ touches: [p], changedTouches: [p] }) } window.__mute = !last; if (bk) window.__d._back(null, window.__corner); await SHOT.vt.adv(F, F) }, [ev, F, j.w, (n + 2) * F > s.at + 0.1, back(j, n)]) }
    await page.evaluate(async (q) => { for (const [sel, u] of q) { const im = new Image(); im.src = u; await im.decode(); document.querySelector(sel).style.backgroundImage = `url(${u})` } await SHOT.vt.paint() }, [['.pg__bg', '/__bg/' + encodeURIComponent(path.basename(s.bg))], ['.pg__sys', '/__bg/' + encodeURIComponent(path.basename(s.sys))]])
    ;(w.lm = w.lm || []).push(await page.evaluate(() => { const S = window.__d && window.__d._s; if (!S) return 0; const z = S.die.at(), u = S.lamp && S.lamp(); return [u ? +u.dim.toFixed(3) : 0, u ? +u.t.toFixed(3) : 0, +z.x.toFixed(1), +z.y.toFixed(1), +z.r.toFixed(1)] })); s.mini = path.join(o.out, `${j.name}-小程序-${j.label}${s.at}毫秒.png`); await page.locator('#phone').screenshot({ path: s.mini }); if (o.mask) { await page.evaluate(async () => { __mask = true; await SHOT.vt.adv(.01, .01); await SHOT.vt.paint() }); await page.locator('#phone').screenshot({ path: s.mini.replace('.png', '-遮罩.png') }); await page.evaluate(() => { __mask = false }) } fs.unlinkSync(s.bg); fs.unlinkSync(s.sys)
  }
  const info = await page.evaluate(() => { const s = window.__d && window.__d._s; return s ? { roll: window.__roll, at: window.__at, st: s.flow.st, k: s.die.at(), pos: s.die.pos, cam: s.geo().cam, lens: window.__d.data.lens, bub: window.__d.data.bubLines } : {} }), rep = await page.evaluate(() => SHOT.report()); await close()
  const bad = [...new Set([...errors, ...rep.errors, ...[...lost].map((u) => '没取到 ' + u)])]; if (bad.length) console.log('小程序报错', j.name, bad.slice(0, 6)); return info
}
;(async () => {
  fs.mkdirSync(o.out, { recursive: true }); o.stage = path.join(path.dirname(path.resolve(o.out)), '_pets')
  const wide = (f) => { const d = fs.readFileSync(f), t = d.toString('latin1', 12, 16); return t === 'VP8X' ? 1 + d.readUIntLE(24, 3) : t === 'VP8L' ? 1 + (d.readUInt16LE(21) & 0x3fff) : d.readUInt16LE(26) & 0x3fff }
  for (const pet of fs.readdirSync(o.pets)) { const dir = path.join(o.pets, pet); if (!fs.statSync(dir).isDirectory()) continue; fs.mkdirSync(path.join(o.stage, pet), { recursive: true }); fs.readdirSync(dir).filter((f) => f.endsWith('.webp') && !/still/.test(f)).forEach((f) => { const w = wide(path.join(dir, f)); const need = MAN.petArt(pet, f.replace('.webp', ''), 'stage').w * 8; if (w !== need) throw new Error('宠物图不是正式的，宽 ' + w + '：' + pet + '/' + f); for (const z of ['small', 'stage']) fs.copyFileSync(path.join(dir, f), path.join(o.stage, pet, f.replace('.webp', '@' + z + '.webp'))) }) }
  const dir = o.xcx ? path.join(XCX, '../docs/delivery/dice-run/tools/jia-page')   : path.join(__dirname, '../r11-zi'), page = buildPage(dir, true), swap = (s, a, b) => { if (!s.includes(a)) throw new Error('源码变了：' + a); return s.split(a).join(b) }
  let html = page.html.replace('<script>', () => `<script>window.__rng=${rng.toString()};</script><script>`)
  html = swap(html, 'pixelRatio: 2', 'pixelRatio: ' + Z); html = swap(html, "PET_BASE.replace('pets5-1', 'pets5-2')", 'PET_BASE'); html = swap(html, 'const hitAt = b.hit[0][0], f = NUMF[b.face], N = b.n, T = b.turn; plan = b;', 'const hitAt = b.hit[0][0], f = NUMF[b.face], N = b.n, T = b.turn; plan = b; if (globalThis.__land && globalThis.__land.length) { const [lx, lz] = globalThis.__land.shift(), e = (N - 1) * 3; b.shift[0] = lx - b.P[e]; b.shift[2] = lz - b.P[e + 2]; }')
  html = swap(html, 'p[0] += plan.shift[0] * c; p[2] += plan.shift[2] * c; }', 'p[0] += (plan.shift[0] - (globalThis.__land ? V.dx : 0)) * c; p[2] += (plan.shift[2] + (globalThis.__land ? V.dz : 0)) * c; }')   // 落点按镜头原来的位置算，两边同一个数
  html = swap(html, 'top: safe.top + 4, bottom: safe.top + 36', 'top: 54, bottom: 86')   // 胶囊的位置照网页那张图
  const b = await launch(), only = o.only && o.only.split(',')
  const list = JOBS.filter((j) => !only || only.some((q) => q.endsWith('$') ? j.name + '$' === q : j.name.startsWith(q)))
  try { await Promise.all(Array.from({ length: +o.jobn || 4 }, async () => { while (list.length) { const j = { w: 390, h: 844, pal: 'default', label: '', ...list.shift() }; j.fast = !!o.fast && !j.pre; try { const t0 = Date.now(), w = await web(b, j), t1 = Date.now(), m = o.side === 'web' ? null : await mini(b, j, w, html); console.log(j.name, `网页 ${t1 - t0} 小程序 ${Date.now() - t1}`, JSON.stringify({ webLamp: w.lamp, miniLamp: w.lm, web: w.info, land: w.land, mini: m })) } catch (e) { console.log(j.name, '没拍成', e.message.split('\n').slice(0, 3).join(' | ')); process.exitCode = 1 } } })) } finally { await b.close() }
})().catch((e) => { console.error(e); process.exitCode = 1 })
