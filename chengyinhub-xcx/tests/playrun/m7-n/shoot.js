// 整屏对照图：左网页原型、右小程序真的 pages/play（正文、顶栏、背景、run-stage 和子组件全是真的，数据走 contract/dice-run/mock-server.js）。
// 用法：node shoot.js --state 开局等着掷 --look stardust    不写 --state 就全出；--look all 或 paper,cyber；--pal red；--out 目录（默认 shots/）；--list 列状态；--only mini|web；--raw 多打印；--eval 式子 拍完在页面里算一下打出来（M、d = 页面数据）；--proto 原型目录；--with 分支,分支 在 origin/dice/story-real 上先合好这几个再拍（写 all = 题、宠物、骰子、总分支四组；不动你的检出）；--root 另一份检出的 chengyinhub-xcx
// 要先有 origin/proto/dice-run（git fetch origin proto/dice-run:refs/remotes/origin/proto/dice-run），没给 --proto 就自己从那里取。报错会返回 1，图照留。
'use strict'
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), vm = require('node:vm'), { execFileSync } = require('node:child_process')
if (process.argv.includes('--with')) process.argv.push('--root', merged(process.argv[process.argv.indexOf('--with') + 1]))
const { build, X } = require('./pack.js'), SHOT = path.join(X, 'scripts/dice-shot'), { SITE, launch, openPage } = require(path.join(SHOT, 'browser.js'))
const mock = require(path.join(X, '../contract/dice-run/mock-server.js')), STATES = require('./states.js')
const CN = { stardust: '星尘', paper: '纸本', survival: '末世', cyber: '城市' }, W = 390, H = 844

/** story-real 加上几个分支合出来的一份，放临时目录：只算出一棵树，不动检出、不留分支。合不上就停 */
function merged(list) {
  const git = (...a) => execFileSync('git', a, { cwd: __dirname, encoding: 'utf8', maxBuffer: 1 << 30 }).trim(), ref = (b) => git('rev-parse', 'origin/' + b), all = ['feat/dice-run', 'dice/questions-integ', 'dice/pet-integ', 'dice/dice-integ']
  const names = list === 'all' ? all : list.split(','), shas = ['dice/story-real', ...names].map(ref), to = path.join(os.tmpdir(), 'm7n-with-' + require('node:crypto').createHash('sha1').update(shas.join()).digest('hex').slice(0, 10))
  console.log('拍的是：story-real ' + shas[0].slice(0, 9) + names.map((n, i) => ' + ' + n + ' ' + shas[i + 1].slice(0, 9)).join(''))
  if (!fs.existsSync(to + '/ok')) {
    let at = shas[0]; shas.slice(1).forEach((s, i) => {
      let out; try { out = git('merge-tree', '--write-tree', '--name-only', at, s) } catch (e) { out = String(e.stdout); const hit = out.split('\n\n')[0].split('\n').slice(1).filter(Boolean), real = hit.filter((f) => !/\.md$|\.test\.js$|\/tests?\//.test(f)); if (!hit.length || real.length) throw new Error('合不上 ' + names[i] + '：\n' + (real.join('\n') || out.slice(0, 600))); console.log(names[i] + ' 有冲突，都在说明和测试里，画面用不到，照拍：' + hit.join('、')) }
      at = git('-c', 'user.name=m7n', '-c', 'user.email=m7n@localhost', 'commit-tree', out.split('\n')[0], '-p', at, '-p', s, '-m', 'm7n')
    })
    fs.mkdirSync(to, { recursive: true }); execFileSync('tar', ['x', '-C', to], { input: execFileSync('git', ['archive', at, 'chengyinhub-xcx', 'contract'], { cwd: path.join(git('rev-parse', '--show-toplevel')), maxBuffer: 1 << 30 }) }); fs.writeFileSync(to + '/ok', '')
  }
  return to + '/chengyinhub-xcx'
}

function args(v) { const o = { looks: Object.keys(CN), pal: 'default', out: path.join(__dirname, 'shots'), states: Object.keys(STATES), only: '' }
  for (let i = 0; i < v.length; i += 1) { const k = v[i], n = () => v[i += 1]
    if (k === '--look') { const l = n(); if (l !== 'all') o.looks = l.split(',') } else if (k === '--state') o.states = n().split(','); else if (k === '--pal') o.pal = n(); else if (k === '--out') o.out = path.resolve(n()); else if (k === '--proto') o.proto = path.resolve(n()); else if (k === '--only') o.only = n(); else if (k === '--root' || k === '--with') n(); else if (k === '--raw') o.raw = true; else if (k === '--eval') o.eval = n(); else if (k === '--list') { console.log(Object.keys(STATES).join('\n')); process.exit(0) } else throw new Error('不认识 ' + k) }
  o.states.forEach((s) => { if (!STATES[s]) throw new Error('没有状态 ' + s + '，有：' + Object.keys(STATES).join('、')) }); o.looks.forEach((l) => { if (!CN[l]) throw new Error('没有主题 ' + l) }); return o }

/** 原型：给的目录，或者从分支取一份放到临时目录 */
function proto(dir) {
  if (dir) return [dir, path.join(dir, 'proto'), path.join(dir, '..')].find((d) => fs.existsSync(path.join(d, 'run/site/index.html'))) || (() => { throw new Error('原型目录里没有 run/site') })()
  const sha = execFileSync('git', ['rev-parse', 'origin/proto/dice-run'], { cwd: __dirname, encoding: 'utf8' }).trim(), to = path.join(os.tmpdir(), 'm7n-proto-' + sha.slice(0, 10))
  if (!fs.existsSync(to + '/proto/run/site/index.html')) { fs.mkdirSync(to, { recursive: true }); execFileSync('tar', ['x', '-C', to], { input: execFileSync('git', ['archive', sha, 'proto/run'], { cwd: path.join(__dirname, '../../../..'), maxBuffer: 1 << 30 }) }) }
  return to + '/proto'
}
/** 正文用原型那份《最后一件失物》，两边一字不差 */
function story(P) { const box = { GAMES: [], EXTRA: {}, THEME_REWARD: {}, LEGS: { R: {} }, RUNS: {} }; vm.runInNewContext(fs.readFileSync(path.join(P, 'run/src/mock.js'), 'utf8'), box); return box.GAMES[0] }

/** 假服务器：掷骰的走合同那份，页面别的接口给最少的 */
function server(g, look, pal, user) {
  const done = new Set(), topic = 1, call = (m, u, q) => mock.call(user, m, u, Object.assign({ topicId: topic }, Object.fromEntries(Object.entries(q || {}).filter(([, v]) => v !== undefined && v !== null).map(([k, v]) => [k, String(v)]))))
  const pic = (p) => (p ? SITE + '/site/' + p : '')   // 章首图用原型那几张
  const stops = []; const chapters = g.chapters.filter((c) => !c.end).map((c, i) => ({ chapterId: 701 + i, name: c.name, description: c.desc, cover: pic(c.img), sortId: i, blocks: c.blocks.map((b, j) => { if (b.k === 'text') return { type: 'text', key: 'c' + i + 'b' + j, content: b.text }; const q = g.nodes[b.id]; stops.push({ nodeId: 9001 + stops.length, chapterId: 701 + i, sortId: stops.length + 1, name: q.name, address: q.addr, hookText: '', advancedConfigJson: null }); return { type: 'node', nodeId: stops[stops.length - 1].nodeId } }) }))
  const nodes = () => { const list = stops.map((n) => Object.assign({ done: done.has(n.sortId) }, n)), next = list.find((n) => !n.done); return { code: 200, data: { mode: 1, topicId: topic, topicName: g.name, topicDesc: g.subtitle, topicCover: pic(g.cover), city: g.city, totalTime: g.mins * 60, totalMileage: g.km, productType: 2, registered: true, playable: true, chapters, nodes: list, look: { style: look.toUpperCase(), palette: pal.toUpperCase() }, diceRun: { enabled: true, v: 1 },
    routeState: { routeMode: 'LINEAR', status: next ? 'ACTIVE' : 'COMPLETED', sessionId: call('GET', '/api/play/check/run/state').data.sessionId || '', version: done.size + 1, currentNodeId: next ? next.nodeId : null, recommendedNodeId: next ? next.nodeId : null, nodeStates: Object.fromEntries(list.map((n) => [n.nodeId, n.done ? 'COMPLETED' : 'PLAYABLE'])), thoughts: [], opening: null } } } }
  const end = g.chapters.find((c) => c.end), fix = (r) => { if (r && r.data && r.data.road) { const n = stops.find((s) => String(s.nodeId) === r.data.road.nodeId); if (n) r.data.road.chapterId = String(n.chapterId) } return r }   // 假服务器按两站一章算，这条路线是 3、3、2
  const log = []
  return { done, call, log, run: () => call('GET', '/api/play/check/run/state').data,
    stop(n, kind) { for (let i = done.size + 1; i <= n; i += 1) { call('GET', '/dev/stop', { stop: i, kind: kind || ['image', 'spell', 'order', 'match', 'sorting', 'choice', 'choice', 'story'][i - 1] }); done.add(i); const z = this.run().zero; if (z.length) z.forEach((what) => call('POST', '/api/play/check/run/heal', { what, seq: this.run().heals[what] })) } },
    op: (name, q) => call('POST', '/api/play/check/run/' + name, q), dice: (...n) => call('GET', '/dev/dice', { n: n.join(',') }),
    answer({ method, url, data }) { log.push(method + ' ' + url); if (url === '/api/play/nodes') return nodes(); if (url === '/api/play/journey/ending') return { code: 200, data: { title: '结局', chapter: { id: 900, name: end.name, blocks: end.blocks.map((b, i) => ({ type: 'text', key: 'z' + i, content: b.text })) } } }; if (url.startsWith('/api/play/check/run/')) { const r = fix(call(method, url, data)); return r.drop ? null : r } return { code: 200, data: null } } }
}

/** 宠物图：线上是 240 宽一格的小图和 360 的大图，这里从原型那份 480 的缩出来（只有阿蓬） */
async function pets(P, br) {
  const dir = path.join(os.tmpdir(), 'm7n-pets'); if (fs.existsSync(dir + '/ok')) return dir; fs.mkdirSync(dir + '/peng', { recursive: true })
  const p = await br.newPage(), src = path.join(P, 'run/site/pet')
  for (const f of fs.readdirSync(src)) for (const [size, w, h] of [['small', 240, 254], ['stage', 360, 381]]) for (const one of f === 'idle.webp' ? [0, 1] : [0]) {
    if (one && size !== 'small') continue
    const b64 = await p.evaluate(async ([d, w, h, one]) => { const i = new Image(); i.src = d; await i.decode(); const rows = Math.round(i.naturalHeight / 508), c = document.createElement('canvas'); c.width = one ? w : w * 8; c.height = one ? h : h * rows; c.getContext('2d').drawImage(i, 0, 0, one ? 480 : i.naturalWidth, one ? 508 : i.naturalHeight, 0, 0, c.width, c.height); return c.toDataURL('image/webp', 0.92).split(',')[1] }, ['data:image/webp;base64,' + fs.readFileSync(path.join(src, f)).toString('base64'), w, h, one])
    fs.writeFileSync(path.join(dir, 'peng', one ? 'still@small.webp' : f.replace('.webp', '') + '@' + size + '.webp'), Buffer.from(b64, 'base64'))
  }
  await p.close(); fs.writeFileSync(dir + '/ok', ''); return dir
}

async function mini(br, ctx, name, look, o) {
  const st = STATES[name], srv = server(ctx.story, look, o.pal, 'm7n-' + name + look + Math.random()), v = await openPage(br, { w: W, h: H, mounts: { '/page.html': ctx.html, '/fs': '/', '/site': path.join(ctx.proto, 'run/site'), '/pets': ctx.pets } })
  const { page, errors, lost } = v
  try {
    if (st.prep) st.prep(srv)
    await page.exposeFunction('__srv', (r) => srv.answer(r)); await page.goto(SITE + '/page.html')
    const oss = 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/xfer-20261223/'
    await page.evaluate((q) => window.M7N.open(q), { look, pal: o.pal, w: W, h: H, query: { topicId: '1' }, assets: { [oss + 'pets5-1/']: SITE + '/pets/' } })
    const m = { srv, page, ev: (f, a) => page.evaluate(f, a), adv: (ms, step) => page.evaluate(([a, b]) => window.M7N.adv(a, b), [ms, step]), now: () => page.evaluate(() => window.M7N.now()),
      tap: (sel) => page.evaluate((s) => window.SHOT.live.step({ tap: s }), sel), drag: (a, ms) => page.evaluate(([d, t]) => window.SHOT.live.step({ drag: d, ms: t }), [a, ms]),
      /** 在真页面上走完下一站：服务器先记下，页面照答完题那样重读 */
      async stop() { const n = srv.done.size + 1; srv.stop(n); await page.evaluate(() => { window.M7N.self.loadData() }); await page.evaluate(() => window.M7N.vt.adv(900, 64)) },
      /** 把正文滚到这个东西离屏幕顶 y 的地方 */
      async scroll(sel, y) { const ok = await page.evaluate(([s, t]) => { const e = document.querySelector('#phone ' + s), r = document.querySelector('#phone .chfull__scroll'); if (!e || !r) return false; r.scrollTop += e.getBoundingClientRect().top - t; r.dispatchEvent(new Event('scroll')); return true }, [sel, y]); if (!ok) throw new Error('正文里没有 ' + sel); await m.adv(64) },
      is: (cond) => page.evaluate((c) => { const M = window.M7N, d = M.self.data; return !!new Function('M', 'd', 'return (' + c + ')')(M, d) }, cond),
      /** 走时间直到条件成立；条件是在网页里跑的字符串，M = M7N，d = 页面数据 */
      async until(cond, why, ms = 20000) { for (let t = 0; t <= ms; t += 128) { if (await m.is(cond)) return; await m.adv(128, 64) } throw new Error('等不到：' + (why || cond) + ' 现在 ' + JSON.stringify(await m.now())) } }
    await st.mini(m); if (o.eval) console.log(JSON.stringify(await page.evaluate((c) => new Function('M', 'd', 'return (' + c + ')')(window.M7N, window.M7N.self.data), o.eval), null, 1))
    await page.evaluate(() => window.SHOT.run(0)); await page.evaluate(() => new Promise((r) => { requestAnimationFrame(() => requestAnimationFrame(r)) }))
    return { png: await page.screenshot(), notes: { lost: [...lost], errors: [...new Set(errors)], rep: await page.evaluate(() => ({ err: window.M7N.err, e: window.SHOT.report().errors, misses: Object.keys(window.M7N.misses), fonts: window.M7N.fonts })) } }
  } catch (e) { const png = await page.screenshot().catch(() => null); return { png, bad: e.message.split('\n    at')[0], notes: { lost: [...lost], errors: [...new Set(errors)], rep: await page.evaluate(() => ({ now: window.M7N.self && window.M7N.now(), err: window.M7N.err, e: window.SHOT.report().errors, misses: Object.keys(window.M7N.misses) })).catch((x) => x.message) } } } finally { await v.close() }
}

async function web(br, ctx, name, look, o) {
  const st = STATES[name], v = await openPage(br, { w: 1440, h: 1000, mounts: { '/': path.join(ctx.proto, 'run/site') } }), { page, errors } = v
  try {
    // 跟着滚动走的动画没有时间，截图工具的假时间推不了它，交给浏览器自己
    await page.addInitScript(() => { const all = document.getAnimations.bind(document); document.getAnimations = () => all().filter((a) => !a.timeline || a.timeline instanceof DocumentTimeline) })
    await page.addInitScript(`${fs.readFileSync(path.join(SHOT, 'vtime.js'), 'utf8')};window.__vt=makeVTime(true);`)
    await page.goto(SITE + '/index.html'); await page.waitForFunction(() => window.RP && document.fonts.status === 'loaded', null, { polling: 50, timeout: 20000 })
    const w = { page, ev: (f, a) => page.evaluate(f, a), adv: (ms, step) => page.evaluate(async ([n, s]) => { if (n > 600) await window.__vt.adv(n - 400, s || 80); await window.__vt.adv(Math.min(n, 400), 32) }, [ms, step]),
      box: () => page.locator('#ph').boundingBox(), async tap(sel) { if (Array.isArray(sel)) { const b = await w.box(); await page.mouse.click(b.x + sel[0], b.y + sel[1]) } else { const b = await page.locator('#ph ' + sel).first().boundingBox({ timeout: 2000 }); await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2) } await w.adv(16) },
      async until(cond, why, ms = 20000) { for (let t = 0; t <= ms; t += 160) { if (await page.evaluate((c) => !!new Function('return (' + c + ')')(), cond)) return; await w.adv(160) } throw new Error('网页等不到：' + (why || cond)) },
      async scroll(sel, y) { await page.evaluate(([s, t]) => { const r = document.querySelector('#ph .rd'), e = r.querySelector(s), k = r.getBoundingClientRect().height / r.clientHeight; r.scrollTop += (e.getBoundingClientRect().top - r.getBoundingClientRect().top) / k - t }, [sel, y]); await w.adv(64) },
      async go(step, n) { await page.evaluate(([s, f]) => window.RP.go(s, f), [step, n === undefined ? '' : String(n)]) } }
    await page.evaluate(() => { while (GAMES.length < 5) GAMES.push(GAMES[0]) }); await w.adv(64); errors.length = 0   // 原型分支只留了一条路线，审阅栏按五条画
    await page.evaluate(([l, p]) => window.RP.set(0, l, p), [look, o.pal]); await st.web(w)
    await page.evaluate(async () => { await window.__vt.paint(); await window.__vt.paint() })
    return { png: await page.screenshot({ clip: await w.box() }), notes: { errors: [...new Set(errors)] } }
  } catch (e) { return { png: await page.screenshot({ clip: await page.locator('#ph').boundingBox() }).catch(() => null), bad: e.message.split('\n    at')[0], notes: { errors } } } finally { await v.close() }
}

async function sheet(br, file, title, cells) {
  const p = await br.newPage({ viewport: { width: 200, height: 200 }, deviceScaleFactor: 1 }), w = 480
  await p.setContent(`<body style="margin:0;background:#555;color:#fff;font:15px sans-serif"><div id="a" style="display:inline-block;padding:10px"><div style="display:flex;gap:10px">${cells.map(([t, b]) => `<div><div style="padding:0 0 6px">${t} · ${title}</div>${b ? `<img style="width:${w}px;display:block" src="data:image/png;base64,${b.toString('base64')}">` : '<div style="width:' + w + 'px;height:300px">没出来</div>'}</div>`).join('')}</div>${cells.some(([t]) => t === '小程序') ? '<div style="padding:6px 0 0;font-size:13px">截图画不出：手机状态栏、右上角胶囊（都是微信自己画的，网页那边是画上去的）</div>' : ''}</div>`)
  await p.waitForFunction(() => [...document.images].every((i) => i.complete)); for (let q = 84; q > 24; q -= 8) { await p.locator('#a').screenshot({ path: file, type: 'jpeg', quality: q }); if (fs.statSync(file).size <= 100 * 1000) break } await p.close()
}

;(async () => {
  const o = args(process.argv.slice(2)), ctx = { proto: proto(o.proto) }; fs.mkdirSync(o.out, { recursive: true }); ctx.story = story(ctx.proto)
  const r = build(), br = await launch(); ctx.html = r.html; r.notes.filter((n) => /^空着/.test(n)).forEach((n) => { if (o.raw) console.log(n) }); ctx.pets = await pets(ctx.proto, br)
  let bad = 0; const say = (who, s, l, x) => { const n = x.notes, e = [x.bad].concat(n.errors || [], n.rep && n.rep.e || [], n.rep && n.rep.err || []).filter((t) => t && (o.raw || !/：Skyline /.test(t))); if (e.length) bad += 1; console.log(`${who} ${s} · ${CN[l]} ${e.length ? '报错：\n  ' + [...new Set(e)].slice(0, 6).join('\n  ') : '好'}`); if (o.raw) console.log(JSON.stringify(n, null, 1)) }
  for (const s of o.states) for (const l of o.looks) {   // 一张对照一张对照地来，同时最多开两页
    const [a, b] = await Promise.all([o.only === 'mini' || !STATES[s].web ? null : web(br, ctx, s, l, o), o.only === 'web' ? null : mini(br, ctx, s, l, o)])
    if (a) say('网页', s, l, a); if (b) say('小程序', s, l, b)
    await sheet(br, path.join(o.out, `${String(Object.keys(STATES).indexOf(s) + 1).padStart(2, '0')}-${s}-${l}.jpg`), s + ' · ' + CN[l], [a && ['网页', a.png], b && ['小程序', b.png]].filter(Boolean))
  }
  await br.close(); process.exit(bad ? 1 : 0)
})().catch((e) => { console.error(e); process.exit(1) })
