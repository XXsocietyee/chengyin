// 逐毫秒并排图：左网页原型，右小程序真的 pages/play。运行环境是 M7-n 的 shoot.js，题面和现有玩法的假服务器是 M7-q 的 shoot.js，这里只加几个时刻。
// 用法：node shots.js --tool <M7-n 那份检出>/chengyinhub-xcx/tests/playrun/m7-n --state 掉心 --look stardust --proto <原型检出> --out 目录      然后 node shots.js --sheet 目录
// 每个时刻的第 0 毫秒：掉心、来球 = 那一排心刚出来（两边都是抖、红边、出排同一刻）；得星 = 那一排星刚出来；补完 = 题露出来的那一格。
'use strict'
const fs = require('node:fs'), path = require('node:path'), Module = require('node:module')
const Q = path.join(__dirname, '../m7-q/shoot.js'), X = path.join(__dirname, '../../..')
const CN = { stardust: '星尘', paper: '纸本', survival: '末世', cyber: '城市' }

const AT = { 抖: [48, 96, 144, 208, 304, 592], 掉心: [160, 320, 464, 640, 960, 1440], 剩一颗: [1808, 1888, 1936, 2096], 满五颗: [16, 96, 208, 352, 1200, 1696], 故事来球: [1600, 1760, 1856, 2000, 2304, 3200], 得星: [96, 352, 656, 848, 1040, 1600], 来球: [2608, 2784, 2896, 3040, 3328, 4000], 补完: [-400, -16, 32, 160, 320, 640] }
// 题壳按主题挑：星尘、末世是圆形句号，纸本、城市是竹简；网页也开同一种、同一道
const KIND = /stardust|survival/.test(process.argv[process.argv.indexOf('--look') + 1]) ? 'dot' : 'choice'

function states({ STATES, prep, enter, give, web, DEFS, STOP }) {
  const n = STOP[KIND], dir = path.resolve(process.argv[process.argv.indexOf('--out') + 1]); fs.mkdirSync(dir + '/raw', { recursive: true })
  const look = () => process.argv[process.argv.indexOf('--look') + 1]
  const save = async (page, clip, name, side, ms) => { await page.evaluate(() => (window.__vt ? window.__vt.paint() : new Promise((r) => { requestAnimationFrame(() => requestAnimationFrame(r)) }))); fs.writeFileSync(`${dir}/raw/${name}-${look()}-${side}-${ms}.png`, await page.screenshot(clip ? { clip } : {})) }
  /** 服务器：照网页的点数 5、8、2，再扣到剩 hp 颗；交错了替现有接口扣一颗 */
  const ready = (hp, luck = 2) => (srv) => {
    const op = srv.op; srv.op = (k, q) => op(k, k === 'points' ? { hp: 5, sta: 10 - luck, luck, seq: 0 } : q)
    const stop = srv.stop; srv.stop = (m) => { stop.call(srv, m); }
    prep(KIND, true)(srv)
    const st = () => srv.run().stat; for (let i = 0; st().hp > hp && i < 9; i += 1) srv.call('GET', '/dev/wrong', { stop: 1, kind: 'image' })
    const was = srv.answer; srv.answer = (r) => { const a = was(r); if (/advanced\/action$/.test(r.url)) { const k = a && a.data && a.data.playKit && a.data.playKit.qa; if (k && k.lastCorrect === false) srv.call('GET', '/dev/wrong', { stop: n, kind: 'choice' }) } return a }
  }
  const R = "document.querySelector('#phone .rf__row')", W = "document.querySelector('#ph .fl')"
  const fine = async (is, adv, why) => { for (let i = 0; i < 900; i += 1) { if (await is()) return; await adv(16) } throw new Error('等不到：' + why) }
  const film = async (name, side, page, clip, adv, t0 = 0) => { let t = t0; for (const ms of AT[name]) { if (ms > t) { await adv(ms - t); t = ms } await save(page, clip, name, side, ms) } }
  const mini = (name, hp, ok, more) => async (m) => {
    await enter(KIND)(m); await m.ev(() => { const p = window.M7N.self; if (p.data.chapterGate && p.data.chapterGate.show) p.setData({ chapterGate: { show: false } }) }); await m.adv(400, 32)
    // 手按题组件自己的按钮：竹简按一下，句号点中再点一下；后面交、判、坏掉全是真的
    const press = () => m.ev(([i, k]) => { const q = window.M7N.stage().selectComponent('#q-shell').selectComponent('.qs__kid'); if (k === 'dot') q.scene.tap(i); else q.onPick({ currentTarget: { dataset: { i } } }) }, [DEFS[KIND][ok ? 'right' : 'wrong'].index, KIND])
    await press(); if (KIND === 'dot') { await m.adv(900, 16); await press() }
    const adv = (ms) => m.adv(ms, 16)
    await fine(() => m.is(R), adv, '那一排出来');
    if (more) await more(m, adv, name); else await film(name, 'mini', m.page, null, adv)
  }
  const site = (name, hp, ok, more) => async (w) => {
    await web(KIND)(w); await w.page.evaluate((h) => (0, eval)('Object.assign(ST(),{hp:' + h + ',sta:8,luck:2})'), hp)
    await w.page.evaluate((a) => { (0, eval)('QUIZ').play(a) }, ok); const adv = (ms) => w.page.evaluate((x) => window.__vt.adv(x, 16), ms), clip = await w.box()
    await fine(() => w.page.evaluate((c) => !!new Function('return ' + c)(), W), adv, '那一排出来')
    if (more) await more(w, adv, name, clip); else await film(name, 'web', w.page, clip, adv)
  }
  const add = (name, hp, ok, m, s) => { STATES[name] = { prep: ready(hp), mini: mini(name, hp, ok, m), web: site(name, hp, ok, s) } }
  add('抖', 4, false); add('掉心', 4, false); add('剩一颗', 2, false); add('得星', 4, true); add('来球', 1, false)
  add('满五颗', 4, true); STATES.满五颗.prep = ready(4, 5); { const w0 = STATES.满五颗.web; STATES.满五颗.web = (w) => { const ev = w.page.evaluate.bind(w.page); w.page.evaluate = (f, a) => (a === 4 ? ev((h) => (0, eval)('Object.assign(ST(),{hp:' + h + ',sta:5,luck:5})'), 4) : ev(f, a)); return w0(w) } }
  // 体力没了：站在故事里，第 0 毫秒 = 服务器说归零（网页 HEAL.due）
  STATES.故事来球 = { prep: ready(4, 3), async mini(m) {
    await m.until('d.storyIntro.show', '出发页'); await m.tap('.st-intro__go'); await m.until("d.dice.scene === 'story' && d.chapterFull", '故事'); await m.ev(() => { const p = window.M7N.self; if (p.data.chapterGate && p.data.chapterGate.show) p.setData({ chapterGate: { show: false } }) }); await m.adv(1500, 32)
    for (let i = 0; i < 9 && m.srv.run().stat.sta > 0; i += 1) m.srv.call('GET', '/dev/stop', { kind: 'story' }); await m.ev(() => window.M7N.stage().tell('stopped'))
    const adv = (ms) => m.adv(ms, 16); await fine(() => m.is("M.stage()._s.run.zero.length"), adv, '归零'); await film('故事来球', 'mini', m.page, null, adv)
  }, async web(w) {
    await w.go('mid'); await w.adv(2600); await w.page.evaluate(() => (0, eval)("Object.assign(ST(),{hp:4,sta:1,luck:2});statAdd('sta',-1,'走累了');HEAL.due('sta')")); await film('故事来球', 'web', w.page, await w.box(), (ms) => w.page.evaluate((x) => window.__vt.adv(x, 16), ms))
  } }
  // 球自己朝空心撞，不等手：两边都把球放到空心边上推过去
  const PUSH = (b, T, hits) => { const q = T.find((x) => x.n < hits); if (q) { b.x = q.x; b.y = q.y - 90; b.vx = 0; b.vy = 700 } }
  const back = async (page, clip, side, adv, on, push) => {
    await fine(async () => !(await on()), adv, '球出来'); await adv(900); let t = 0; const shots = []
    // 先跑到补完那一格，量出是第几毫秒；前面两张每一格都留着
    for (let i = 0; i < 1500; i += 1) { if (i % 12 === 0) await push(); await adv(16); shots.push(await page.screenshot(clip ? { clip } : {})); if (shots.length > 27) shots.shift(); if (await on()) break; if (i === 1499) throw new Error('补不完') }
    const keep = (ms) => fs.writeFileSync(`${dir}/raw/补完-${look()}-${side}-${ms}.png`, shots[shots.length - 1 + Math.round(ms / 16)])
    keep(-400); keep(-16); for (const ms of AT.补完.filter((x) => x > 0)) { await adv(ms - t); t = ms; await save(page, clip, '补完', side, ms) }
  }
  add('补完', 1, false,
    (m, adv) => back(m.page, null, 'mini', adv, () => m.is("M.stage().data.under === false"), () => m.ev((f) => { const c = window.M7N.part('run-ball'); if (c && c._game && c._game.phase === 'play') new Function('return ' + f)()(c._game.sim.b, c._game.sim.T, 3) }, PUSH.toString())),
    (w, adv, _, clip) => back(w.page, clip, 'web', adv, () => w.page.evaluate(() => !document.getElementById('ph').classList.contains('bb-on')), () => w.page.evaluate((f) => { const c = (0, eval)('HEAL').cur; if (c) (0, eval)('(' + f + ')')(c.b, c.T, 3) }, PUSH.toString())))
}

const RUNTIME = path.join(X, 'scripts/dice-shot/runtime.js')
async function run() {
  // 截图工具没有组件的 this.animate：照文档补上（只在内存里），题面让字要用。圆形句号那个组件往 this.id 上写自己的记号，工具里 id 只能读，也放开
  const swap = (s, a, b) => { if (!s.includes(a)) throw new Error('找不到：' + a.slice(0, 60)); return s.replace(a, () => b) }
  const read = fs.readFileSync; fs.readFileSync = (f, ...a) => (f === RUNTIME ? swap(swap(read(f, 'utf8'), '    Object.assign(self, def.methods);', "    self.animate = (sel, fr, ms) => { find(inst, sel).forEach((e) => { e.animate(fr.map((k) => ({ offset: k.offset, opacity: k.opacity, easing: k.ease })), { duration: ms }); }); }; self.clearAnimation = () => {};\n    Object.assign(self, def.methods);"), '      get id() { return el.id; },', '      get id() { return this.__id === undefined ? el.id : this.__id; }, set id(v) { this.__id = v; },') : read(f, ...a))
  const src = swap(read(Q, 'utf8'), "put_(path.join(TOOL, 'states.js'), STATES)", "module.more({ STATES, prep, enter, give, web, DEFS, STOP, SHELL, PH }); put_(path.join(TOOL, 'states.js'), STATES)")
  const m = new Module(Q, module); m.filename = Q; m.paths = module.paths; m.more = states; m._compile(src, Q)
}

/** 拼图：一格一格，左网页右小程序，上面写第几毫秒。top 只留上面多少（1 = 整屏） */
async function sheets(dir) {
  const { launch } = require(path.join(X, 'scripts/dice-shot/browser.js')), br = await launch(), sets = {}
  fs.readdirSync(dir + '/raw').forEach((f) => { const m = /^(.+)-(\w+)-(web|mini)-(-?\d+)\.png$/.exec(f); if (m) ((sets[m[1] + '-' + m[2]] = sets[m[1] + '-' + m[2]] || {})[m[4]] = {})[m[3]] = 1 })
  for (const [id, list] of Object.entries(sets)) {
    const [name, look] = id.split('-'), ms = Object.keys(list).map(Number).sort((a, b) => a - b), img = (s, t) => { const f = `${dir}/raw/${id}-${s}-${t}.png`; return fs.existsSync(f) ? `<img src="data:image/png;base64,${fs.readFileSync(f).toString('base64')}" style="width:195px;display:block">` : '<i style="width:195px">没出来</i>' }
    const p = await br.newPage({ viewport: { width: 1300, height: 200 }, deviceScaleFactor: 1 })
    await p.setContent(`<body style="margin:0;background:#555;color:#fff;font:14px sans-serif"><div id="a" style="display:inline-block;padding:8px"><b>${name} · ${CN[look]}：每一格左网页、右小程序</b><div style="display:grid;grid-template-columns:repeat(3,392px);gap:12px 14px;margin-top:6px">${ms.map((t) => `<div>第 ${t} 毫秒<div style="display:flex;gap:2px">${img('web', t)}${img('mini', t)}</div></div>`).join('')}</div></div>`)
    await p.waitForFunction(() => [...document.images].every((i) => i.complete)); const to = `${dir}/${id}.jpg`; for (let q = 82; q > 20; q -= 6) { await p.locator('#a').screenshot({ path: to, type: 'jpeg', quality: q }); if (fs.statSync(to).size <= 100 * 1000) break } console.log(to, fs.statSync(to).size); await p.close()
  }
  await br.close()
}
const s = process.argv.indexOf('--sheet'); (s > 0 ? sheets(path.resolve(process.argv[s + 1])) : run()).catch((e) => { console.error(e); process.exit(1) })
