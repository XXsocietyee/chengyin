// 按返回的连续帧：真的 pages/play、真的总控和子组件，时间一格一格走。原尺寸（390×844 三倍），一刻一张 png，不拼不缩。
// node back-shots.js --tool <dice/m7-n 那份检出>/chengyinhub-xcx/tests/playrun/m7-n --root <合好 back-guard 的检出>/chengyinhub-xcx --out 目录 --case 路上-等你扔 --look stardust [--at 0,100,…] [--reduced]
'use strict'
const fs = require('node:fs'), path = require('node:path'), Module = require('node:module')
const RAW = process.argv.slice(), ARG = (k, d) => { const i = RAW.indexOf('--' + k); return i < 0 ? d : RAW[i + 1] }, opt = ARG, TOOL = path.resolve(opt('tool')), ROOT = path.resolve(opt('root')), OUT = path.resolve(opt('out')), REDUCED = process.argv.includes('--reduced'), SCALE = +opt('scale', 3)
const CASES = {
  '路上-等你扔': { st: '路上骰子等着掷' },
  '路上-手里拖着': { st: '路上骰子等着掷', async then(m) { await m.page.evaluate(async () => { const c = window.M7N.part('run-duel'), g = c.geo().die, e = (x, y) => ({ touches: [{ clientX: x, clientY: y }], changedTouches: [{ clientX: x, clientY: y }] }); c.onDown(e(g.x, g.y)); await window.M7N.adv(64); c.onMove(e(g.x + 60, g.y - 190)); await window.M7N.adv(260) }) } },
  '路上-滚着': { st: '路上骰子等着掷', async then(m) { m.srv.dice(14); await m.drag([195, 610, 195, 330], 240); await m.adv(500, 16) } },
  '路上-点数定了': { st: '路上骰子等着掷', async then(m) { m.srv.dice(14); await m.drag([195, 610, 195, 330], 240); await m.until("M.part('run-duel') && /show|sum/.test(M.part('run-duel')._s.flow.st)", '点数出来'); await m.adv(500, 16) } },
  '路上-问你': { st: '路上骰子等着掷', async then(m) { m.srv.dice(6); await m.drag([195, 610, 195, 330], 240); await m.until("M.part('run-duel').data.ask", '问要不要再掷'); await m.adv(900, 16) } },
  '开局-等你扔': { st: '开局等着掷' },
  '开局-滚着': { st: '开局等着掷', prep: (s) => s.dice(15), async then(m) { await m.drag([195, 610, 195, 330], 240); await m.adv(500, 16) } },
  '开局-递纸条': { st: '领线索' }, '分点': { st: '分点' },
  '分点-拨过': { st: '分点', async then(m) { await m.page.evaluate(() => { const c = window.M7N.part('run-points'); c.onAdd({ currentTarget: { dataset: { k: 'hp' } } }) }); await m.adv(300) } },
  '结尾-等你扔': { st: '结尾骰子' },
  '恢复球': { st: '读正文带角落宠物', async then(m) { await m.page.evaluate(() => { const M = window.M7N, s = M.stage(), r = JSON.parse(JSON.stringify(s._s.run)); r.stateVersion += 1; r.stat.hp = 0; r.zero = ['hp']; r.healTo = Object.assign({ hp: 2, sta: 3, hits: 3 }, r.healTo); s._go({ type: 'run', run: r }) }); await m.until("d.dice.scene === 'ball' && M.part('run-ball').data.vis", '恢复球'); await m.adv(2200, 16) } },
}
process.argv = process.argv.slice(0, 2).concat('--root', ROOT)
const file = path.join(TOOL, 'shoot.js'), src = fs.readFileSync(file, 'utf8'), cut = src.indexOf(';(async () => {'); if (cut < 0) throw new Error('截图工具变了')
const mod = new Module(file, module); mod.filename = file; mod.paths = Module._nodeModulePaths(TOOL); mod._compile(src.slice(0, cut) + '\nmodule.exports = { build, SHOT, SITE, launch, openPage, STATES, proto, story, server, pets }', file)
const T = mod.exports
/** 走到那一刻，按下返回，逐帧拍 */
async function run(br, ctx, name, look) {
  const C = CASES[name], st = T.STATES[C.st]; if (!st) throw new Error('没有状态 ' + C.st + '，有：' + Object.keys(T.STATES).join('、')); const srv = T.server(ctx.story, look, 'default', 'r7-' + name + look), v = await T.openPage(br, { w: 390, h: 844, scale: SCALE, mounts: { '/page.html': ctx.html, '/fs': '/', '/site': path.join(ctx.proto, 'run/site'), '/pets': ctx.pets } }), { page, errors } = v
  if (st.prep) st.prep(srv); if (C.prep) C.prep(srv)
  await page.exposeFunction('__srv', (r) => srv.answer(r)); await page.goto(T.SITE + '/page.html')
  if (REDUCED) await page.evaluate(() => { const mk = window.makeWx; window.makeWx = (R, q) => { const w = mk(R, q); w.setStorageSync('play_reduced_motion', true); return w } })
  await page.evaluate((q) => window.M7N.open(q), { look, pal: 'default', w: 390, h: 844, query: { topicId: '1' }, assets: { ['https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/xfer-20261223/pets5-1/']: T.SITE + '/pets/' } })
  const is = (c) => page.evaluate((x) => { const M = window.M7N, d = M.self.data; return !!new Function('M', 'd', 'return (' + x + ')')(M, d) }, c)
  const m = { srv, page, ev: (f, a) => page.evaluate(f, a), is, adv: (ms, step) => page.evaluate(([a, b]) => window.M7N.adv(a, b), [ms, step]), now: () => page.evaluate(() => window.M7N.now()), tap: (s) => page.evaluate((x) => window.SHOT.live.step({ tap: x }), s), drag: (a, ms) => page.evaluate(([d, t]) => window.SHOT.live.step({ drag: d, ms: t }), [a, ms]),
    async stop() { const n = srv.done.size + 1; srv.stop(n); await page.evaluate(() => { window.M7N.self.loadData() }); await m.adv(900, 64) },
    async scroll(sel, y) { const ok = await page.evaluate(([s, t]) => { const e = document.querySelector('#phone ' + s), r = document.querySelector('#phone .chfull__scroll'); if (!e || !r) return false; r.scrollTop += e.getBoundingClientRect().top - (s === '.sd-end' ? 95 : t); r.dispatchEvent(new Event('scroll')); return true }, [sel, y]); if (!ok) throw new Error('正文里没有 ' + sel); await m.adv(64) },
    async until(c, why, ms = 20000) { for (let t = 0; t <= ms; t += 128) { if (await is(c)) return; await m.adv(128, 64) } throw new Error('等不到：' + why + ' 现在 ' + JSON.stringify(await m.now())) } }
  const snap = async (tag) => { await page.evaluate(() => window.SHOT.run(0)); await page.evaluate(() => new Promise((r) => { requestAnimationFrame(() => requestAnimationFrame(r)) })); const f = path.join(OUT, `${name}-${look}${REDUCED ? '-减弱动态' : ''}-${tag}.png`); await page.screenshot({ path: f }); return f }
  /** 骰子现在在屏幕上哪、多大；正文里那颗在哪 */
  const where = () => page.evaluate(() => { const M = window.M7N, c = M.part('run-duel'), s = c && c._s, g = s && s.gone, k = 66 / 140, L = g && c.data.lens, z = L ? +/scale\(([\d.]+)/.exec(L)[1] : 1, q = g && g.die && { x: g.n.x, y: g.n.y, r: g.a.r * g.n.s * z / (1 - 0.15 * Math.min(1, (1 - g.n.s) / 0.7)) }, e = document.querySelector('#phone .sd__die'), r = e && e.getBoundingClientRect(); return { 大: q && [q.x, q.y, q.r * 140 / 66].map((x) => +x.toFixed(1)), 小: r && [r.left + r.width / 2, r.top + r.height / 2, r.width].map((x) => +x.toFixed(1)), 样子: e && e.className, 场: M.self.data.dice.scene } })
  try {
    await st.mini(m); if (C.then) await C.then(m); await page.evaluate(() => window.M7N.vt.paint()); if (opt2.before) await snap('按之前')
    if (ARG('loop')) {   // 真页面上进出很多次，数画布、定时器、逐帧
      await page.evaluate(() => { const v = window.M7N.vt, T = window.LIVE = { t: new Set(), f: new Set() }, st = v.setTimeout, si = v.setInterval, cl = v.clear, rf = v.raf, cf = v.caf; v.setTimeout = (f, ms, ...a) => { const id = st((...b) => { T.t.delete(id); f(...b) }, ms, ...a); T.t.add(id); return id }; v.setInterval = (...a) => { const id = si(...a); T.t.add(id); return id }; v.clear = (id) => { T.t.delete(id); cl(id) }; v.raf = (f) => { const id = rf((t) => { T.f.delete(id); f(t) }); T.f.add(id); return id }; v.caf = (id) => { T.f.delete(id); cf(id) } })
      const seen = []; for (let i = 0; i < +ARG('loop'); i++) {
        await page.evaluate(() => { window.M7N.self.openLeaveConfirm() }); await m.adv(1000, 50); seen.push(await page.evaluate(() => [document.querySelectorAll('#phone canvas').length, window.LIVE.t.size, window.LIVE.f.size]))
        if (await page.evaluate(() => !!document.querySelector('#phone .sd__hit'))) await m.tap('.sd__hit'); else throw new Error('第 ' + (i + 1) + ' 次回来没有能点的那颗'); await m.adv([300, 900, 1700][i % 3], 50)
        if (await is("d.dice.scene === 'story'")) throw new Error('第 ' + (i + 1) + ' 次没点开')
      }
      console.log(name + ' 进出 ' + seen.length + ' 次，回到故事时 [画布, 定时器, 逐帧]：' + JSON.stringify(seen)); await v.close(); return
    }
    let t = 0; const log = []; await page.evaluate(async () => { window.M7N.self.openLeaveConfirm(); await window.M7N.vt.settle() })   // settle：把刚起步的过渡钉在 0
    for (const at of opt2.at) { if (at > t) { await m.adv(at - t, 16); t = at; if (RAW.includes('--again') && at < 600) await page.evaluate(() => { window.M7N.self.openLeaveConfirm(); const c = window.M7N.part('run-duel'); if (c) { c.onCast(); c.onAgain() } }) } if (at < 0) continue; await snap(String(at).padStart(3, '0')); log.push(at + ' ' + JSON.stringify(await where())) }
    console.log(name + ' · ' + look + '\n  ' + log.join('\n  '))
    if (RAW.includes('--again')) {   // 收的时候又按一次、又点；一落地马上再点那颗
      const st = () => page.evaluate(() => { const M = window.M7N, c = M.part('run-duel'), p = M.part('run-points'), b = M.part('run-ball'), k = document.querySelectorAll('#phone canvas'); return JSON.stringify({ 场: M.self.data.dice.scene, 问离开: M.self.data.leavePop.show, 较量: c && c._s && c._s.flow.st, 问: c && c.data.ask, 分点: p && p.data.cols.map((x) => x.n), 球: b && b._game && b._game.hits, 掷过: M.stage()._s.run.start && M.stage()._s.run.start.n, 画布: k.length }) })
      console.log('  落地 ' + await st()); if (await page.evaluate(() => !!document.querySelector('#phone .sd__hit'))) { await m.tap('.sd__hit'); await m.adv(3400, 32); console.log('  再点开 ' + await st()); await snap('再点开') } else console.log('  没有能点的那颗')
      const t0 = srv.log.filter((x) => /roll|start|points|heal|accept/.test(x)); console.log('  问过服务器 ' + JSON.stringify(t0.slice(-6)))
    }
  } catch (e) { console.log(name + ' · ' + look + ' 没走成：' + e.message.split('\n    at')[0]); await snap('坏了').catch(() => {}); process.exitCode = 1 }
  const bad = [...new Set(errors.concat(await page.evaluate(() => window.M7N.err.concat(window.SHOT.report().errors))))].filter((x) => !/：Skyline /.test(x)); if (bad.length) { console.log('  报错：' + bad.slice(0, 5).join('\n  ')); process.exitCode = 1 } await v.close()
}
const opt2 = { at: ARG('at', '0,100,200,300,400,500,600').split(',').map(Number), before: RAW.includes('--before') }
;(async () => {
  fs.mkdirSync(OUT, { recursive: true }); const ctx = { proto: T.proto() }; ctx.story = T.story(ctx.proto); ctx.html = T.build().html; const br = await T.launch(); ctx.pets = await T.pets(ctx.proto, br)
  for (const c of ARG('case').split(',')) for (const l of ARG('look', 'stardust').split(',')) await run(br, ctx, c, l)   // 一个一个来：假服务器的点数是一条队
  await br.close(); process.exit(process.exitCode || 0)
})().catch((e) => { console.error(e); process.exit(1) })
