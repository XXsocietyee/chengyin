// ease-q 走查：开着减弱动态，真故事页里只点读屏按钮走完七种题。挂在 tests/playrun/m7-q/shoot.js 上跑。
//   M7N=<dice/m7-n 检出>/chengyinhub-xcx/tests/playrun/m7-n  OUT=<目录>  [NOTEXT=1 只画底不画字，量对比用]
//   node tests/playrun/m7-q/shoot.js --tool $M7N --more ../docs/dice-audit/ease-q/walk.js --proto <原型>/proto --only mini --look all --state 走-choice,... --out <图目录> [--pal red]
'use strict'
const fs = require('node:fs'), path = require('node:path')
const OUT = process.env.OUT, NOTEXT = !!process.env.NOTEXT, QUICK = !!process.env.QUICK
exports.H = 844
// 减弱动态 = 玩家在游玩工具里开了那个开关
exports.patch = (X) => ({ [path.join(X, 'utils/motion-preference.js')]: [['function readReducedMotion(storage, options) {', 'function readReducedMotion(storage, options) { return true;']] })
exports.states = (STATES, z) => {
  const KINDS = ['image', 'spell', 'order', 'match', 'sorting', 'choice', 'dot', 'story']
  // 掷骰局里这四种逐项判，答案认合同假服务器那一份：题面和手都换成它那套
  const K = require(path.join(process.cwd(), 'tests/playrun/m7-q/server.js')).KINDS
  for (const k of ['spell', 'order', 'match', 'sorting']) z.DEFS[k] = K[k]
  z.DEFS.story.right = z.DEFS.story.wrong = { index: 0 }
  const prep = (kind) => (srv) => {
    z.prep(kind, true)(srv)
    const n = z.STOP[kind], was = srv.answer
    srv.answer = (r) => {
      const q = typeof r.data === 'string' ? JSON.parse(r.data) : r.data || {}
      if (r.url === '/api/play/arrive') { const at = Number(q.nodeId) - 9000; srv.arrived = (srv.arrived || []).concat(at); if (srv.done.has(at - 1) || at === 1) srv.stop(at, kind === 'dot' ? 'choice' : kind); return { code: 200, intentTerminal: true, data: { nodeId: Number(q.nodeId), done: srv.done.size, firstTime: true, completionMode: 'SOLVED', routeState: srv.answer({ method: 'GET', url: '/api/play/nodes' }).data.routeState } } }
      if (r.url === '/api/play/action-context') return { code: 200, data: { routeSessionId: srv.answer({ method: 'GET', url: '/api/play/nodes' }).data.routeState.sessionId, expectedRouteVersion: srv.done.size + 1 } }
      const res = was(r)
      // 下一站要走到：故事里出「下一站」那张卡
      if (r.url === '/api/play/nodes') res.data.nodes.forEach((x, i) => { if (i === n) Object.assign(x, { latitude: 31.2, longitude: 121.4 }); })
      if (r.url === '/api/play/nodes') res.data.chapters.forEach((c) => c.blocks.forEach((b) => { if (b.type === 'node' && b.nodeId === 9001 + n) b.locationRequired = true }))
      return res
    }
  }
  const walk = (kind) => async (m) => {
    const look = process.argv[process.argv.indexOf('--look') + 1], id = 9000 + z.STOP[kind]
    const L = m.lookName, rows = []
    await m.page.evaluate((notext) => {
      let s = 7; Math.random = () => (s = (s * 48271) % 2147483647) / 2147483647
      if (!notext) return
      const P = CanvasRenderingContext2D.prototype; P.fillText = () => {}; P.strokeText = () => {}
      const st = document.createElement('style'); st.textContent = '#phone *,#phone *::before,#phone *::after{-webkit-text-fill-color:transparent!important;-webkit-text-stroke-color:transparent!important;text-shadow:none!important;caret-color:transparent!important}'; document.head.appendChild(st)
    }, NOTEXT)
    const theme = look
    const PH = () => m.ev((s) => new Function('M', 'return ' + s)(window.M7N), z.PH)
    const shot = async (f) => { await m.ev(() => window.SHOT.run(0)); await m.page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))); return m.page.screenshot(f ? { path: f } : {}) }
    /** 读屏树：能点的、有名字的、会自己念的，加上屏上的字 */
    const tree = () => m.page.evaluate(() => {
      const all = [], text = [], T = (e) => ((e.on || []).find((x) => x[1] === 'tap') || [])[2] || ''
      const vis = (e) => { let v = 1; for (let x = e; x && x.id !== 'phone'; x = x.parentElement) { const c = getComputedStyle(x); v *= +c.opacity; if (c.visibility === 'hidden' || c.display === 'none' || x.getAttribute('aria-hidden') === 'true') return 0 } return v }
      const box = (r) => [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)]
      const off = (r) => r.bottom <= 0 || r.top >= innerHeight || r.right <= 0 || r.left >= innerWidth
      document.querySelectorAll('#phone *').forEach((e) => {
        const tap = T(e), lab = e.getAttribute('aria-label'), role = e.getAttribute('role'), live = e.getAttribute('aria-live')
        const r = e.getBoundingClientRect()
        if ((tap || lab || role || live) && (live || (r.width && r.height && !off(r) && (tap || vis(e) > 0.05) && getComputedStyle(e).visibility !== 'hidden'))) all.push({ cls: e.getAttribute('class'), tap: tap || '', role: role || '', label: lab, live: live || '', dis: e.getAttribute('aria-disabled'), t: (e.textContent || '').trim().slice(0, 60), box: box(r) })
        const own = [...e.childNodes].filter((n) => n.nodeType === 3 && n.nodeValue.trim())
        if (own.length && vis(e) > 0.05) { const g = document.createRange(); own.forEach((n) => { g.selectNodeContents(n); const cs = getComputedStyle(e); [...g.getClientRects()].forEach((q) => { if (q.width > 1 && !off(q)) text.push({ cls: e.getAttribute('class') || e.parentElement.getAttribute('class'), t: n.nodeValue.trim().slice(0, 30), box: box(q), px: parseFloat(cs.fontSize), bold: +cs.fontWeight >= 600, color: cs.color, op: Math.round(vis(e) * 100) / 100 }) }) }) }
      })
      return { all, text }
    })
    const diff = (a, b) => m.page.evaluate(async ([a, b]) => {
      const load = async (s) => { const i = new Image(); i.src = 'data:image/png;base64,' + s; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const x = c.getContext('2d'); x.drawImage(i, 0, 0); return x.getImageData(0, 0, c.width, c.height) }
      const A = await load(a), B = await load(b), W = A.width, H = A.height, cell = 24, hit = {}; let n = 0
      for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) { const k = (y * W + x) * 4; if (Math.max(Math.abs(A.data[k] - B.data[k]), Math.abs(A.data[k + 1] - B.data[k + 1]), Math.abs(A.data[k + 2] - B.data[k + 2])) > 20) { n += 1; const c = (Math.floor(x / cell)) + ',' + Math.floor(y / cell); hit[c] = (hit[c] || 0) + 1 } }
      // 连着的格子并成一块
      const left = new Set(Object.keys(hit)), blocks = []
      while (left.size) { const q = [left.values().next().value]; left.delete(q[0]); let x0 = 1e9, y0 = 1e9, x1 = 0, y1 = 0, px = 0; while (q.length) { const c = q.pop(), [cx, cy] = c.split(',').map(Number); x0 = Math.min(x0, cx); y0 = Math.min(y0, cy); x1 = Math.max(x1, cx); y1 = Math.max(y1, cy); px += hit[c]; for (let i = -1; i <= 1; i += 1) for (let j = -1; j <= 1; j += 1) { const d = (cx + i) + ',' + (cy + j); if (left.has(d)) { left.delete(d); q.push(d) } } } blocks.push({ box: [x0 * 12, y0 * 12, (x1 - x0 + 1) * 12, (y1 - y0 + 1) * 12], px }) }
      return { n, blocks: blocks.sort((p, q) => q.px - p.px).slice(0, 8) }
    }, [a.toString('base64'), b.toString('base64')])
    /** 一个停下来的时刻：图、读屏树、有没有还在动的 */
    const still = async (name) => {
      const file = path.join(OUT, `${kind}-${theme}-${pal}-${name}${NOTEXT ? '-bg' : ''}.png`)
      const a = await shot(file), row = { name, ph: await PH(), ...(await tree()) }
      if (!NOTEXT && !QUICK) {
        await m.adv(400, 32); const b = await shot(); await m.adv(1300, 32); const c = await shot(); await m.adv(3800, 64); const d = await shot(); await m.adv(500, 32); const e = await shot()
        row.move = { '0-0.4s': await diff(a, b), '0.4-1.7s': await diff(b, c), '1.7-5.5s': await diff(c, d), '5.5-6s': await diff(d, e) }
        await m.adv(14000, 64); const f = await shot(); await m.adv(700, 32); const g = await shot(); await m.adv(900, 32); const h = await shot(); row.move['late-a'] = await diff(f, g); row.move['late-b'] = await diff(g, h)
        row.loops = await m.page.evaluate(() => document.getAnimations().filter((x) => x.effect && x.effect.getTiming().iterations === Infinity && x.effect.target).map((x) => x.animationName + ' @ ' + x.effect.target.getAttribute('class')))
        if (process.env.FRAMES) [a, b, c, d, e, f, g, h].forEach((x, i) => fs.writeFileSync(path.join(OUT, `f-${kind}-${theme}-${name}-${i}.png`), x))
      } else await m.adv(6200, 64)
      rows.push(row)
    }
    /** 读屏代点：叫它自己绑的那个方法，不经过坐标 */
    const press = async (re, why, i = 0) => {
      const got = await m.page.evaluate(([src, i]) => { const re = new RegExp(src); const T = (e) => (((e && e.on) || []).find((x) => x[1] === 'tap') || [])[2]; const hit = [...document.querySelectorAll('#phone *')].filter((e) => { if (!T(e)) return false; const r = e.getBoundingClientRect(); if (!r.width) return false; return re.test(e.getAttribute('aria-label') === null ? (e.textContent || '').trim() : e.getAttribute('aria-label')) }); const e = hit[i]; if (!e) return false; e.owner.self[T(e)].call(e.owner.self, { type: 'tap', currentTarget: { dataset: e.ds, id: e.id }, target: { dataset: e.ds, id: e.id }, detail: {} }); return true }, [re, i])
      if (!got) throw new Error('读屏点不到：' + (why || re) + ' 现有 ' + JSON.stringify((await tree()).all.filter((x) => x.tap).map((x) => x.label === null ? x.t : x.label)))
      await m.adv(500, 32)
    }
    const has = (re) => m.page.evaluate((src) => { const re = new RegExp(src); const T = (e) => (((e && e.on) || []).find((x) => x[1] === 'tap') || [])[2]; return [...document.querySelectorAll('#phone *')].some((e) => { return T(e) && e.getBoundingClientRect().width && re.test(e.getAttribute('aria-label') === null ? (e.textContent || '').trim() : e.getAttribute('aria-label')) }) }, re)
    const waitPh = async (p, why) => { for (let t = 0; t < 20000; t += 200) { const v = await PH(); if (p.includes(v)) return v; await m.adv(200, 32) } throw new Error('卡住：' + why + '，停在 ' + await PH() + ' ' + JSON.stringify((await tree()).all.map((x) => x.label || x.t))) }
    const D = z.DEFS[kind], face = D.face(), esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const lab = (list, i) => list.find((x) => x.id === i).label
    const submit = async () => { await m.adv(600, 32); if (await PH() === 'play' && await m.page.evaluate(() => !!document.querySelector('#phone .qs__go.is-now:not(.is-wait)'))) { rows.push({ name: '可交', ph: 'play', ...(await tree()) }); await m.page.evaluate(() => { const e = document.querySelector('#phone .qs__go.is-now'); e.owner.self[((e.on || []).find((x) => x[1] === 'tap') || [])[2]].call(e.owner.self, { currentTarget: { dataset: e.ds }, detail: {} }) }); await m.adv(300, 32) } }
    const answer = async (ok) => {
      const a = D[ok ? 'right' : 'wrong']
      if (kind === 'image') { await press('圈第 ' + (a.index + 1) + ' 张', '图' + a.index); await submit() }
      else if (kind === 'choice' || kind === 'dot') { await press('^' + esc(face.options[a.index].label), '选项'); await submit() }
      else if (kind === 'spell') { const want = ok ? ['等', '她', '来'] : ['灯', '海', '来']; for (let i = 0; i < 6; i += 1) { if (!await has('已放上')) break; await press('已放上', '拿回来') } for (let i = 0; i < want.length; i += 1) { await press('^第 ' + (i + 1) + ' 个空', '空' + i); await press('^' + want[i] + '，点一下放进空里', want[i]) } await submit() }
      else if (kind === 'order') {
        const want = (ok ? D.right : D.wrong).order.map((x) => lab(face.items, x))
        for (let s = 0; s < want.length; s += 1) { if (await has(`^第 ${s + 1} 条：${esc(want[s])}`)) continue; await press(`第 \\d 条：${esc(want[s])}|现在是：${esc(want[s])}`, '拿' + want[s]); await press(`(^第 ${s + 1} 条：)|(放到第 ${s + 1} 条)`, '放到' + (s + 1)); await m.adv(600, 32); if (await PH() !== 'play') break }
        await submit(); if (await PH() === 'play' && await has('从头捋到尾')) await press('从头捋到尾'); await submit()
      } else if (kind === 'match') {
        const pairs = ok ? D.right.pairs : [[face.left[0].id, D.right.pairs[1][1]]]
        for (const [l, r] of pairs) { const li = face.left.findIndex((x) => x.id === l); if (await has(`第 ${li + 1} 行：.*，连着`)) continue; await press('^' + esc(lab(face.right, r)) + '(，拿着)?$', '右 ' + r); await press(`^第 ${li + 1} 行：`, '左 ' + l); await m.adv(3500, 32); await submit() }
      } else if (kind === 'sorting') {
        for (let round = 0; round < 6; round += 1) {
          if (await PH() !== 'play') break
          const t = (await tree()).all.filter((x) => /qso__hit/.test(x.cls)); if (!t.length) break
          const head = t[0].label, mm = /^左边(.+)，右边(.+)$/.exec(head)
          if (mm) {
            const k = face.bins.findIndex((b) => b.label === mm[1])
            for (const it of face.items) {
              const cur = (await tree()).all.find((x) => /qso__hit/.test(x.cls) && x.label && x.label.split('，')[0] === it.label); if (!cur) continue
              let want = face.bins.findIndex((b) => b.id === D.right.placement[it.id]) === k ? mm[1] : mm[2]
              if (!ok && it.id === 'a') want = want === mm[1] ? mm[2] : mm[1]
              for (let i = 0; i < 3; i += 1) { const now = (await tree()).all.find((x) => /qso__hit/.test(x.cls) && x.label.split('，')[0] === it.label); if (!now || now.label === it.label + '，' + want) break; await press('^' + esc(it.label) + '(，|$)', it.label) }
            }
            rows.push({ name: '分好', ph: await PH(), ...(await tree()) })
          }
          await press('^分开$', '分开'); await m.adv(4500, 32); if (!ok) break
        }
        await submit()
      } else if (kind === 'story') { const t = face.currentStep.options[a.index].label; await press('^(写完，)?' + esc(t) + '$', t); await m.adv(900, 32); if (await PH() === 'play') { rows.push({ name: '点了一下', ph: 'play', ...(await tree()) }); await press('^(写完，)?' + esc(t) + '$', t + ' 第二下') } }
    }
    const pal = process.argv.includes('--pal') ? process.argv[process.argv.indexOf('--pal') + 1] : 'default'
    const save = (bad) => fs.writeFileSync(path.join(OUT, `${kind}-${theme}-${pal}${NOTEXT ? '-bg' : ''}.json`), JSON.stringify({ kind, theme, pal, bad: bad || '', arrived: m.srv.arrived || [], done: [...m.srv.done], rows }, null, 1))
    try {
      await m.until('d.storyIntro.show || d.chapterParas.length', '进故事'); if (await m.is('d.storyIntro.show')) await press('开始游戏|看路线')
      await m.until("d.chapterFull && d.chapterParas.some((p) => String(p.nodeId) === '" + id + "' && /^(game|kit)$/.test(p.kind))", '出字到这一站')
      await m.adv(2600, 32); if (await m.ev(() => window.M7N.self.data.chapterGate.show)) { rows.push({ name: '章门', ...(await tree()) }); await m.tap('.cf__go'); await m.until('!d.chapterGate.show', '翻开这一章'); await m.adv(1200, 32) }
      await m.adv(3000, 64); await still('1故事')
      if (await PH() !== 'play') await m.ev((n) => { const p = window.M7N.self; if (p._autoInlined) delete p._autoInlined[n]; if (p._quizDid) delete p._quizDid[n]; p._autoInline(n) }, id); await waitPh(['play'], '题没打开'); await m.adv(2600, 32)
      if (process.env.REST) { await m.adv(3000, 32); await still('2题面'); save(); return }   // 等第一次示范演完再拍，量选项
      await still('2题面')
      if (kind !== 'story') {
        await answer(false); await m.adv(2500, 32); rows.push({ name: '错0', ph: await PH(), ...(await tree()) }); await still('3错'); await waitPh(['play'], '错了以后回不到能答')
      }
      await answer(true); await waitPh(['read'], '答对以后到不了回复'); await m.adv(2500, 32); await still('4对')
      await m.page.evaluate(() => 0); for (let t = 0; t < 12000 && !await m.page.evaluate(() => !!document.querySelector('#phone .qs__go.is-next')); t += 200) await m.adv(200, 32)
      rows.push({ name: '继续钮', ...(await tree()) })
      await m.page.evaluate(() => { const e = document.querySelector('#phone .qs__go.is-next'); if (!e) throw new Error('没有继续钮'); e.owner.self[((e.on || []).find((x) => x[1] === 'tap') || [])[2]].call(e.owner.self, { currentTarget: { dataset: e.ds }, detail: {} }) })
      await m.until('!d.quiz.veil && !d.playKit.quiz', '故事没回来'); await m.adv(6000, 64); await still('5回故事')
      // 下一站
      for (let i = 0; i < 40 && !await has('^(我到了|到了|我已到达.*)$'); i += 1) { if (await m.is('d.chapterGate.show')) { await m.tap('.cf__go'); } if (await has('进入下一章|下一章')) await press('进入下一章|下一章'); await m.ev(() => { const e = document.querySelector('#phone .chfull__scroll'); if (e) { e.scrollTop = e.scrollHeight; e.dispatchEvent(new Event('scroll')) } }); await m.adv(600, 64) }
      await still('6下一站')
      save()
    } catch (e) { rows.push({ name: '断在这', ph: await PH().catch(() => ''), ...(await tree()) }); save(e.message.split('\n')[0]); throw e }
  }
  KINDS.forEach((k) => { STATES['走-' + k] = { prep: prep(k), mini: walk(k) } })
}
