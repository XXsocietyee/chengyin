// 顶栏和角落宠物的并排图：左网页原型、右真的 pages/play。用 dice/m7-n 的整屏截图工具（shoot.js、pack.js、inpage.js），这里只加状态、连着拍几张、五只的图。
// 先 git fetch origin dice/m7-n dice/pet-art dice/pet-integ proto/dice-run（各带 :refs/remotes/origin/…）。用法：node shots.js [状态,状态] [主题,主题] [输出目录]；--list 列状态
'use strict'
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), Module = require('node:module'), { execFileSync } = require('node:child_process')
const X = path.join(__dirname, '../../..'), git = (...a) => execFileSync('git', a, { cwd: path.join(X, '..'), maxBuffer: 1 << 30 }), T = fs.mkdtempSync(path.join(os.tmpdir(), 'm7k-'))
process.on('exit', () => fs.rmSync(T, { recursive: true, force: true }))
const CN = { stardust: '星尘', paper: '纸本', survival: '末世', cyber: '城市' }, OSS = 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/xfer-20261223/'
const [want, looks, out] = process.argv.slice(2).filter((a) => a[0] !== '-')
const swap = (s, a, b) => { if (!s.includes(a)) throw new Error('dice/m7-n 的工具变了，找不到：' + a.slice(0, 60)); return s.replace(a, () => b) }
for (const f of ['shoot.js', 'pack.js', 'inpage.js']) fs.writeFileSync(path.join(T, f), git('show', 'origin/dice/m7-n:chengyinhub-xcx/tests/playrun/m7-n/' + f))
fs.writeFileSync(path.join(T, 'states.js'), 'module.exports = {}')
execFileSync('tar', ['x', '-C', T], { input: git('archive', 'origin/dice/pet-art', 'pet-art') }); execFileSync('tar', ['x', '-C', T], { input: git('archive', 'origin/dice/pet-integ', 'tools/run-assets/pet-props/pic') })

/* ---------- 状态 ---------- */
const go = async (m) => { await m.until('d.storyIntro.show && d.dice.ready', '出发页'); await m.tap('.st-intro__go'); await m.until("d.dice.scene === 'story'", '进故事') }
const gate = async (m) => { await m.until('d.chapterGate.show', '章首的门'); await m.adv(2600, 64); await m.tap('.cf__go'); await m.until('!d.chapterGate.show', '进正文') }
const ready = async (m) => { await go(m); await gate(m); await m.until("d.dice.fade === '' && M.part('run-pet') && !d.chEnter", '它走进来'); await m.adv(5200, 64) }   // 走进来、招呼说完
const start = (s, pet) => { s.dice(15); s.op('start', { pet: pet || 'peng' }); s.op('points', { hp: 5, sta: 8, luck: 2 }) }
const story = async (w) => { await w.go('snd'); await w.adv(4600) }
const frames = async (h, list, step = 16) => { let t = 0; await h.adv(16, 16); for (const ms of list) { if (ms > t) await h.adv(ms - t, step); t = ms; await h.snap() } }
const page = (m, f) => m.ev('(' + f + ')(window.M7N.self)')
const petIn = async (m) => { await page(m, "(p) => p.onDicePet({ currentTarget: { dataset: { do: 'open' } } })") }
const FADE = [0, 120, 260, 420, 900]
const at = (m, meters) => page(m, `(p) => { p.setData({ nextNode: Object.assign({}, p.data.nextNode, { lat: 31.2, lng: 121.4 }) }); p._loc = { latitude: 31.2 + ${meters} / 111195, longitude: 121.4 }; p._dicePet.locate() }`)
const STATES = {
  故事里: { prep: start, async mini(m) { await ready(m) }, web: story },
  收起: { one: 1, prep: start, async mini(m) { await ready(m); await m.ev(() => window.M7N.part('run-pet').onFold()); await frames(m, [0, 200, 500, 900, 1500]) }, async web(w) { await story(w); await w.ev(() => document.querySelector('.pt__fold').click()); await frames(w, [0, 200, 500, 900, 1500]) } },
  快到站: { one: 1, prep: start, async mini(m) { await ready(m); await at(m, 300); await m.adv(400); await at(m, 60); await frames(m, [400, 1400, 3000, 6000]) }, async web(w) { await story(w); await w.ev(() => { S._readP = 0; const n = S.next(); n.m = 60 }); await frames(w, [400, 1400, 3000, 6000]) } },
  睡着点醒: { one: 1, prep: start, async mini(m) { await ready(m); await m.adv(24000, 160); await m.snap(); await page(m, '(p) => p.onDicePet({ type: "touchstart", currentTarget: { dataset: {} }, touches: [{ clientX: 100, clientY: 400 }] })'); await frames(m, [100, 400, 1200]) }, async web(w) { await story(w); await w.adv(24000, 160); await w.snap(); await w.ev(() => document.querySelector('.rd').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))); await frames(w, [100, 400, 1200]) } },
  进宠物模式: { prep: start, async mini(m) { await ready(m); await petIn(m); await frames(m, FADE) }, async web(w) { await story(w); await w.ev(() => openWalk({ pet: true, play: false })); await frames(w, FADE) } },
  宠物模式: { prep: start, async mini(m) { await ready(m); await at(m, 300); await petIn(m); await m.adv(6000, 48) }, async web(w) { await story(w); await w.ev(() => openWalk({ pet: true, play: false })); await w.adv(6000) } },
  回故事: { one: 1, prep: start, async mini(m) { await ready(m); await petIn(m); await m.adv(4000, 48); await page(m, '(p) => p.openLeaveConfirm()'); await frames(m, [0, 200, 440, 620, 1000]) }, async web(w) { await story(w); await w.ev(() => openWalk({ pet: true, play: false })); await w.adv(4000); await w.ev(() => PET.w.close()); await frames(w, [0, 200, 440, 620, 1000]) } },
  得到零件: { one: 1, prep: start, async mini(m) { await ready(m); await petIn(m); await m.adv(3000, 48); await page(m, "(p) => p.onDicePage({ detail: { type: 'pet.take', payload: { stop: 1, part: 'key' } } })"); await frames(m, [120, 700, 2500, 3300]) }, async web(w) { await story(w); await w.ev(() => openWalk({ pet: true, play: false })); await w.adv(3000); await w.ev(() => { ITEMS.leg0 = { n: '铜钥匙', g: '铜', fx: '第 1 站用', c: '#e9dcc0', img: '' }; itemGive('leg0', '路上') }); await frames(w, [120, 700, 2500, 3300]) } },
  掷骰的顶栏: { async mini(m) { await m.until('d.storyIntro.show && d.dice.ready', '出发页'); await m.tap('.st-intro__go'); await m.until("d.dice.scene === 'open'", '开局'); await m.adv(5200, 48) }, async web(w) { await w.go('start'); await w.adv(5200) } },
  下一站卡片: { props: 1, prep: start, async mini(m) { await ready(m); await page(m, "(p) => p._dicePet.run(Object.assign({}, p._dice && p.data.dice.run, { sessionId: 's1', road: { now: 1, over: false }, deeds: [], leg: { stop: 1, thing: 'radio' } }))"); await m.adv(300); await m.ev(() => { const e = [...document.querySelectorAll('.dice-obj')].find((x) => x.getBoundingClientRect().width); e.scrollIntoView({ block: 'center' }) }); await m.adv(1500, 48) }, async web(w) { await story(w); await w.ev(() => document.querySelector('.rd .nx__obj').scrollIntoView({ block: 'center' })); await w.adv(1500) } },
}
for (const id of ['douya', 'gudu', 'mashu', 'mian']) STATES['换成' + id] = { mine: 1, one: 1, prep: (s) => start(s, id), async mini(m) { await ready(m); await m.snap(); await petIn(m); await m.adv(4000, 48); await m.snap() } }
if (process.argv.includes('--list')) { console.log(Object.keys(STATES).join('\n')); process.exit(0) }

/* ---------- 工具上改几处：能连着拍、五只的图、下一站那样东西的图 ---------- */
let s = fs.readFileSync(path.join(T, 'shoot.js'), 'utf8')
s = s.slice(0, s.indexOf('\n;(async () => {')) + '\nmodule.exports = { proto, story, build, launch, pets, mini, web }\n'
s = swap(s, "STATES = require('./states.js')", 'STATES = global.STATES')
s = swap(s, "'/pets': ctx.pets", "'/pets': ctx.pets, '/ground': ctx.ground"); s = swap(s, "SITE + '/pets/' }", "SITE + '/pets/', [oss + 'ground-1/']: SITE + '/ground/' }")
s = swap(s, "'/page.html': ctx.html", "'/page.html': st.props ? ctx.html2 : ctx.html")
s = swap(s, 'await st.mini(m)', 'const shots = []; m.snap = async () => { await page.evaluate(() => window.SHOT.run(0)); await page.evaluate(() => new Promise((r) => { requestAnimationFrame(() => requestAnimationFrame(r)) })); shots.push(await page.screenshot()) }\n    await st.mini(m)')
s = swap(s, 'return { png: await page.screenshot(), notes', 'if (!shots.length) await m.snap(); return { png: shots, notes')
s = swap(s, '; await st.web(w)', '; const shots = []; w.snap = async () => { await page.evaluate(async () => { await window.__vt.paint(); await window.__vt.paint() }); shots.push(await page.screenshot({ clip: await w.box() })) }; await st.web(w)')
s = swap(s, 'return { png: await page.screenshot({ clip: await w.box() }), notes', 'if (!shots.length) await w.snap(); return { png: shots, notes')
// 网页里跟着滚动走的动画没有时间可拨，跳过
s = swap(s, "fs.readFileSync(path.join(SHOT, 'vtime.js'), 'utf8')", "fs.readFileSync(path.join(SHOT, 'vtime.js'), 'utf8').replace(\"if (a.playState !== 'running') return;\", \"if (a.playState !== 'running' || a.timeline !== document.timeline) return;\")")
// 写在 style 里的网址工具不换，这里接住
s = swap(s, 'if (st.prep) st.prep(srv)', `await page.route('${OSS}pets5-1/**', (r) => { const f = path.join(ctx.pets, new URL(r.request().url()).pathname.split('/pets5-1/')[1]); return fs.existsSync(f) ? r.fulfill({ contentType: 'image/webp', body: fs.readFileSync(f) }) : r.abort() }); if (st.prep) st.prep(srv)`)
fs.writeFileSync(path.join(T, 'shoot.js'), s)
const pk = path.join(T, 'pack.js'), man = path.join(X, 'pages/playrun/skins/assets-manifest.js')
fs.writeFileSync(pk, swap(fs.readFileSync(pk, 'utf8'), 'const r = buildPage(PLAY, true)', `if (global.WITH_PROPS) over.set(${JSON.stringify(man)}, raw(${JSON.stringify(man)}) + '\\nmodule.exports.PROP_BASE = "${OSS}ground-1/";'); const r = buildPage(PLAY, true)`))
// 返回守卫用了工具没有的 page-container，抽屉（「获得」那张卡在里面）就整个空着；它不画东西，换成 view
fs.writeFileSync(pk, swap(fs.readFileSync(pk, 'utf8'), '(over.has(f) ? over.get(f) : read(f, ...a))', "(over.has(f) ? over.get(f) : /back-guard.index\\.wxml$/.test(String(f)) ? shim(read(f, 'utf8')) : read(f, ...a))"))
global.STATES = STATES; process.argv.push('--root', X)
const tool = require(path.join(T, 'shoot.js'))

/** 另外四只：线上一格 240 和 360 宽，这里从 dice/pet-art 的原图缩；那边没有正着走，用侧着走的顶 */
async function more(br, from) {
  const dir = path.join(T, 'pets'); fs.cpSync(from, dir, { recursive: true }); const p = await br.newPage()
  for (const id of ['douya', 'gudu', 'mashu', 'mian']) for (const [name, src] of [['idle', 'idle'], ['walk', 'walkr'], ['poke', 'poke']]) for (const [size, w, h] of [['small', 240, 254], ['stage', 360, 381]]) {
    const b = fs.readFileSync(path.join(T, 'pet-art', id, src + '.webp')).toString('base64')
    const r = await p.evaluate(async ([d, w, h]) => { const i = new Image(); i.src = 'data:image/webp;base64,' + d; await i.decode(); const c = document.createElement('canvas'), rows = Math.round(i.naturalHeight / (i.naturalWidth / 8 * h / w)); c.width = w * 8; c.height = h * rows; c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); return c.toDataURL('image/webp', 0.9).split(',')[1] }, [b, w, h])
    fs.mkdirSync(path.join(dir, id), { recursive: true }); fs.writeFileSync(path.join(dir, id, name + '@' + size + '.webp'), Buffer.from(r, 'base64'))
  }
  await p.close(); return dir
}

/** 一张图 ≤ 100 KB。一行一个主题：左边网页几张、右边小程序几张 */
async function sheet(br, file, rows, w) {
  const p = await br.newPage({ viewport: { width: 200, height: 200 }, deviceScaleFactor: 1 }), im = (b) => `<img style="width:${w}px;display:block" src="data:image/png;base64,${b.toString('base64')}">`
  await p.setContent(`<body style="margin:0;background:#555;color:#fff;font:14px sans-serif"><div id="a" style="display:inline-grid;grid-template-columns:repeat(${rows[0].cols},auto);gap:14px;padding:8px">${rows.map((r) => r.cells.map(([t, l]) => `<div><div style="padding:0 0 4px">${t}</div><div style="display:flex;gap:4px">${l && l.length ? l.map(im).join('') : '没出来'}</div></div>`).join('')).join('')}</div>`)
  await p.waitForFunction(() => [...document.images].every((i) => i.complete)); let q = 82; for (; q > 20; q -= 6) { await p.locator('#a').screenshot({ path: file, type: 'jpeg', quality: q }); if (fs.statSync(file).size <= 100 * 1000) break } await p.close(); return q
}

;(async () => {
  const dir = path.resolve(out || path.join(__dirname, 'shots')), list = want && want !== 'all' ? want.split(',') : Object.keys(STATES), ls = looks && looks !== 'all' ? looks.split(',') : Object.keys(CN)
  fs.mkdirSync(dir, { recursive: true }); const root = tool.proto(), ctx = { proto: root, story: tool.story(root), ground: path.join(T, 'tools/run-assets/pet-props') }
  ctx.html = tool.build().html; if (list.some((n) => STATES[n].props)) { global.WITH_PROPS = 1; ctx.html2 = tool.build().html }
  const br = await tool.launch(); ctx.pets = await more(br, await tool.pets(root, br)); let bad = 0
  for (const n of list) {
    const st = STATES[n], rows = []
    for (const l of st.one && !(looks && looks !== 'all') ? ['stardust'] : ls) {
      const o = { pal: 'default' }, [a, b] = await Promise.all([st.mine ? null : tool.web(br, ctx, n, l, o), tool.mini(br, ctx, n, l, o)])
      for (const [who, r] of [['网页', a], ['小程序', b]]) if (r) { const rep = r.notes.rep || {}, e = [r.bad, ...(r.notes.errors || []), ...(rep.e || []), ...(rep.err || [])].filter((t) => t && !/：Skyline |chapter-flip/.test(t)); if (e.length) bad = 1; console.log(who, n, CN[l], e.length ? '报错：' + [...new Set(e)].slice(0, 4).join(' | ') : '好') }
      const arr = (r) => (r && r.png ? [].concat(r.png) : []); rows.push({ cells: [a && ['网页 · ' + n + ' · ' + CN[l], arr(a)], ['小程序 · ' + n + ' · ' + CN[l], arr(b)]].filter(Boolean) })
    }
    const k = Math.max(...rows.map((r) => Math.max(...r.cells.map((c) => c[1].length)))), many = rows.length > 1 && k === 1
    // 连续的一套主题一张，不连续的四套拼一张
    for (const part of k > 1 ? rows.map((x) => [x]) : [rows]) { part[0].cols = (many ? 2 : 1) * part[0].cells.length; const f = path.join(dir, n + (part === rows || rows.length === 1 ? '' : '-' + ls[rows.indexOf(part[0])]) + '.jpg'), q = await sheet(br, f, part, k > 1 ? 170 : many ? 260 : 390); console.log(f, Math.round(fs.statSync(f).size / 1000) + ' KB', 'q' + q) }
  }
  await br.close(); process.exit(bad)
})().catch((e) => { console.error(e); process.exit(1) })
