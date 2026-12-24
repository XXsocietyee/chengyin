'use strict'
// 七种题 × 四套，真的 pages/play 走一遍：故事里点「我到了」→ 题出来 → 先错一次 → 再对 → 回故事 → 下一站能开。
// 另有：开题时断网再连上、照片全取不到、减少动态。运行环境是 m7-q/shoot.js + dice/m7-n 的整页截图台。
// 用法（在 chengyinhub-xcx 下）：
//   SEVEN_OUT=<放图和记录的目录> node tests/playrun/m7-q/shoot.js --tool <dice/m7-n 检出>/chengyinhub-xcx/tests/playrun/m7-n --proto <proto/dice-run 检出>/proto \
//     --more $PWD/tests/playrun/seven-10/walk.js --state 走-选字,走-选图 --look all --only mini --out <台子自己的图>
const fs = require('node:fs'), path = require('node:path')
const { server } = require('../m7-q/server.js')
const ph_H = 800
const OUT = path.resolve(process.env.SEVEN_OUT || 'seven-out')

function states(STATES, z) {
  const { DEFS, SHELL, PH } = z
  const S = DEFS.sorting.face(), put = DEFS.sorting.right.placement, pairs = DEFS.match.right.pairs
  // 掷骰的局里逐项判的答案在合同的假服务器里：换成样例这份的
  global.__ANSWER = { match: pairs, sorting: { cats: S.bins.map((b) => b.id), placement: put }, order: DEFS.order.right.order, spell: DEFS.spell.text.join('') }
  const prep = (kind, o) => (srv) => {
    const other = (k) => (k === 'choice' ? 'image' : 'choice'), ORDER = ['choice', kind, other(kind), 'choice', 'image', 'choice', 'choice', 'story']
    const adv = server({ kinds: ORDER, defs: DEFS, hints: [{ type: 'TEXT', text: '船停靠的地方。' }] }), old = srv.answer.bind(srv)
    srv.dice(15); srv.op('start', { pet: 'peng', seq: 0 }); let r = srv.run(); if (r.start && !r.start.final) srv.op('accept', { at: 'start', seq: 1 }); r = srv.run(); srv.op('points', Object.assign({ seq: 0 }, r.suggest)); srv.stop(1, 'choice')
    srv.sv = { adv, down: false, log: [], ORDER }
    const rs = () => old({ method: 'GET', url: '/api/play/nodes' }).data.routeState
    srv.answer = (q) => {
      if (srv.sv.down) { srv.sv.log.push('断网丢了 ' + q.url); return null }
      srv.sv.log.push(q.method + ' ' + q.url)
      if (/^\/api\/play\/(advanced|help)/.test(q.url)) { let out = null; adv.serve({ method: q.method, url: q.url, data: q.data, success: (x) => { out = x }, fail() {}, successStatusAbnormal: (x) => { out = x } }); return out }
      if (q.url === '/api/play/route-state') return { code: 200, data: { routeState: rs() } }
      if (q.url === '/api/play/action-context') return { code: 200, data: { routeSessionId: rs().sessionId, expectedRouteVersion: srv.done.size + 1 } }
      if (q.url === '/api/play/arrive') { const b = typeof q.data === 'string' ? JSON.parse(q.data) : q.data, n = Number(b.nodeId) - 9000; srv.stop(n, ORDER[n - 1] === 'dot' ? 'choice' : ORDER[n - 1]); return { code: 200, intentTerminal: true, data: { nodeId: Number(b.nodeId), done: srv.done.size, firstTime: true, completionMode: 'SOLVED', routeState: rs() } } }
      const res = old(q)
      if (q.url === '/api/play/check/run/check' && res && res.data && res.data.judge && res.data.judge.text && DEFS[kind].no) res.data.judge.text = DEFS[kind].no
      if (q.url === '/api/play/nodes') {
        res.data.chapters.forEach((c) => c.blocks.forEach((b) => { if (b.type === 'node') b.locationRequired = true }))
        res.data.nodes.forEach((x, i) => { const k = ORDER[i]; x.advancedConfigJson = JSON.stringify({ [DEFS[k].seg]: { enabled: true } }); x.latitude = 31.2; x.longitude = 121.4; x.address = '中山东一路 12 号'; if (k === 'spell') x.question = '登记簿上，捡到的地方是哪里？' })
      }
      return res
    }
  }

  const walk = (kind, mode) => ({ prep: (srv) => { if (mode === 'nopic') { const f = DEFS.image.face; DEFS.image.face = () => { const v = f(); v.options.forEach((x, i) => { x.img = x.imageUrl = 'https://shot.test/nope/' + i + '.jpg' }); return v } } prep(kind, mode)(srv) }, async mini(m) {
    const look = await (async () => null)(), rec = { kind, mode: mode || 'walk', steps: [], shots: [], done: false, stuck: '' }, name = `${mode || 'walk'}-${kind}`
    let tag = look
    const lookNow = () => m.ev(() => (/look--(\w+)/.exec(window.M7N.self.data.lookClass) || [])[1] || '')
    const probe = () => m.ev((sh) => {
      const M = window.M7N, d = M.self.data, q = new Function('M', 'return ' + sh)(M), v = q && q._m.view(), box = document.querySelector('#phone .chfull__scroll'), ph = document.getElementById('phone').getBoundingClientRect()
      const cv = [...document.querySelectorAll('#phone canvas')].map((c) => [c.width, c.height, /qs|qi|qc|qd|qm|qo|qsp|qst|qy/.test((c.getAttribute('class') || '') + ' ' + (c.closest('[class]') || { className: '' }).className)])
      // 屏上九个点落在谁身上：回到故事以后还有没有盖着整屏的东西
      const hits = []; for (const fx of [0.15, 0.5, 0.85]) for (const fy of [0.3, 0.5, 0.7]) { const e = document.elementFromPoint(ph.left + ph.width * fx, ph.top + ph.height * fy); hits.push(e && box && box.contains(e) ? '' : String((e && (e.getAttribute('class') || e.tagName)) || 'none').slice(0, 40)) }
      let scroll = null; if (box) { const cs = getComputedStyle(box), was = box.scrollTop; box.scrollTop = was > 20 ? was - 20 : was + 20; const moved = box.scrollTop !== was; box.scrollTop = was; scroll = { overflow: cs.overflowY, room: box.scrollHeight - box.clientHeight, moved, pointer: cs.pointerEvents } }
      const rr = (sel) => { const e = document.querySelector('#phone ' + sel); if (!e) return null; const r = e.getBoundingClientRect(); return [Math.round(r.top - ph.top), Math.round(r.height)] }
      return { seatBox: rr('#nextSeat'), cardBox: rr('.nc'), petBox: rr('.rp__hit'), top: box ? Math.round(box.scrollTop) : null, ph: v ? v.ph : '', veil: !!(d.quiz && d.quiz.veil), scene: d.dice.scene, kit: (q && q._m.view().kind) || '', full: d.chapterFull, gate: d.chapterGate.show, seat: d.dice.seat ? d.dice.seat.id : null, done: d.nodes.filter((n) => n.done).map((n) => n.nodeId), scroll, cover: hits.filter(Boolean), cv, kinds: d.chapterParas.slice(-4).map((p) => p.kind + (p.nodeId || '')) }
    }, SHELL)
    const note = async (step) => { const p = await probe(); rec.steps.push(Object.assign({ step }, p)); return p }
    const shot = async (label) => { await m.page.evaluate(() => window.SHOT.run(0)); await m.page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))); const f = `${name}-${tag}-${rec.shots.length}-${label}.png`; fs.writeFileSync(path.join(OUT, f), await m.page.screenshot()); rec.shots.push(f) }
    const save = () => { fs.writeFileSync(path.join(OUT, `${name}-${tag}.json`), JSON.stringify(Object.assign(rec, { requests: m.srv.sv.log }), null, 1)) }
    const bottom = () => m.ev(() => { const e = document.querySelector('#phone .chfull__scroll'); if (e) { e.scrollTop = 1e6; e.dispatchEvent(new Event('scroll')) } })
    /** 屏上那个字是它自己的按钮，点它的中心。被别的东西挡着算没露出来。没有回 false */
    const press = async (texts) => {
      const look = () => m.ev((l) => { const ph = document.getElementById('phone').getBoundingClientRect(); for (const e of document.querySelectorAll('#phone *')) { if (e.children.length || !l.includes(e.textContent.trim())) continue; const r = e.getBoundingClientRect(); if (!r.width || getComputedStyle(e).visibility === 'hidden') continue; const h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return { t: e.textContent.trim(), x: r.left + r.width / 2 - ph.left, y: r.top + r.height / 2 - ph.top, free: !!h && (h === e || e.parentElement.contains(h) || h.contains(e)), over: h && h.getAttribute('class') } } return null }, texts)
      let at = await look()
      if (!at || !at.free || at.y > ph_H) { await bottom(); await m.adv(1500, 32); at = await look() }
      if (!at) return false
      if (!at.free) rec.covered = `「${at.t}」在 y=${Math.round(at.y)}，上面盖着 ${at.over}`
      try { await m.tap([at.x, at.y]) } catch (e) { rec.tapErr = e.message.split('\n')[0] } return at.t
    }
    const openQuiz = async (label) => {
      await m.adv(1500, 32); const t = await press(['我到了', '到了', '我已到达']); if (!t) throw new Error(label + '：故事里没有「我到了 / 我已到达」')
      rec.button = rec.button || t
      for (let i = 0; i < 90; i += 1) { await m.adv(200, 32); if (await m.is(PH + " === 'play'")) return }
      throw new Error(label + '：点了「' + t + '」18 秒题没开' + (rec.covered ? '（' + rec.covered + '）' : ''))
    }
    /** 题组件自己的点按入口（读屏点的那几个透明按钮走的就是它们），手势拖动没有演 */
    const hand = (ok) => m.ev(([sh, kind, ok, D]) => {
      const q = new Function('M', 'return ' + sh)(window.M7N), k = q.selectComponent('.qs__kid'), at = (i, more) => ({ currentTarget: { dataset: Object.assign({ i }, more) } })
      if (!k) return '没有题组件'
      const data = k.data.data || k.data.q || {}
      if (kind === 'image' || kind === 'choice') { const i = D[ok ? 'right' : 'wrong'].index; (k.onPick || k.onTap).call(k, at(i)); return '' }
      if (kind === 'story') { (k.onTap || k.onPick).call(k, at(1)); return '' }
      if (kind === 'spell') { const tiles = k.data.tiles; for (const t of ['上', '山'].map((c) => tiles.find((x) => x.t === c && x.label.includes('已放上'))).filter(Boolean)) { /* 倒着拿回：后空出来的缺口先填 */ k.handled = 0; k.onTile({ currentTarget: { dataset: { k: t.k } } }) } for (const c of ok ? D.word : ['山', '上']) { const t = k.data.tiles.find((x) => x.t === c); if (!t) return '没有字块 ' + c; k.handled = 0; k.onTile({ currentTarget: { dataset: { k: t.k } } }) } return '' }
      if (kind === 'order') {
        if (ok) { const want = D.right.order.map(String); for (let s = 0; s < want.length; s += 1) { const cur = k.game.model.order().map(String), from = cur.indexOf(want[s]); if (from !== s) { k.onKey(at(0, { slot: from })); k.onKey(at(0, { slot: s })) } } }
        k.onRun(); return ''
      }
      if (kind === 'sorting') {
        const M = k._e.model, rows = () => M.G.L.rows
        for (let i = 0; i < rows().length; i += 1) { let want = D.right.placement[rows()[i].id] === 'x' ? 1 : -1; if (!ok && i === 0) want = -want; for (let n = 0; n < 3 && rows()[i].side !== want; n += 1) k.onTap(at(i)) }
        k.onTap(at(-1)); return rows().map((r) => r.id + ':' + r.side).join()
      }
      return '不认识 ' + kind
    }, [SHELL, kind, ok, { right: DEFS[kind].right, wrong: DEFS[kind].wrong, word: DEFS[kind].text }])
    const judged = async (ok, was, what) => { for (let k = 0; ; k += 1) { if (k > 90) throw new Error((ok ? '答对' : '答错') + what + '：18 秒没有判回来'); await m.adv(200, 32); if (await m.is(`(() => { const q = ${SHELL}; if (!q) return true; const v = q._m.view(); return v.receipt.seq > ${was} && v.ph !== 'judging' || v.ph === 'read' || v.ph === 'right' })()`)) return } }
    const seq = () => m.ev((sh) => new Function('M', 'return ' + sh)(window.M7N)._m.view().receipt.seq, SHELL)
    const answer = async (ok) => {
      if (kind !== 'match') { const was = await seq(), r = await hand(ok); rec.hand = (rec.hand || []).concat(r); await judged(ok, was, ''); return }
      // 连线一对一对来：点右边一条，再点左边一行
      const list = ok ? DEFS.match.right.pairs : [[DEFS.match.right.pairs[0][0], DEFS.match.right.pairs[1][1]]]
      for (let i = 0; i < list.length; i += 1) {
        const was = await seq()
        await m.ev(([sh, p]) => { const k = new Function('M', 'return ' + sh)(window.M7N).selectComponent('.qs__kid'), d = k.data.data; const L = d.left.findIndex((x) => String(x.id) === p[0]), R = d.right.findIndex((x) => String(x.id) === p[1]); k.onKey({ currentTarget: { dataset: { i: R } } }); k.onKey({ currentTarget: { dataset: { i: L, left: true } } }) }, [SHELL, list[i]])
        await judged(ok, was, '第 ' + (i + 1) + ' 对'); if (i < list.length - 1) await m.adv(2000, 32)
      }
    }
    try {
      fs.mkdirSync(OUT, { recursive: true })
      await m.until('d.storyIntro.show || d.dice.on && d.chapterParas.length', '出发页或故事'); if (await m.is('d.storyIntro.show')) await m.tap('.st-intro__go')
      await m.adv(5000, 32); if (await m.is('d.chapterGate.show')) { await m.tap('.cf__go'); await m.until('!d.chapterGate.show', '翻开这一章'); await m.adv(3000, 32) }
      if (mode === 'reduced') { await m.ev(() => window.M7N.self.setData({ reducedMotion: true })); await m.adv(500, 32) }
      tag = await lookNow(); await note('进故事')
      if (mode === 'offline') {
        m.srv.sv.down = true; await m.adv(1500, 32); await press(['我到了', '到了', '我已到达']); await m.adv(1200, 32); await note('断网点了以后 1 秒'); await shot('断网1秒'); await m.adv(7800, 64); await note('断网点了以后 9 秒'); await shot('断网')
        m.srv.sv.down = false; await m.adv(6000, 64); const p = await note('连上 6 秒后'); await shot('连上')
        rec.selfOpened = p.ph === 'play'
        if (p.ph !== 'play') { await bottom(); await m.adv(2500, 32); await shot('滚到卡'); rec.retry = await press(['再试一次', '重试', '我到了', '到了', '我已到达']); for (let i = 0; i < 60; i += 1) { await m.adv(250, 32); if (await m.is(PH + " === 'play'")) break } if (!await m.is(PH + " === 'play'")) { await shot('点完'); await m.adv(1500, 32); await press(['再试一次', '我到了']); for (let i = 0; i < 40; i += 1) { await m.adv(250, 32); if (await m.is(PH + " === 'play'")) break } rec.twice = true } await note('再点一次以后') ; await shot('再点') ; if (!await m.is(PH + " === 'play'")) throw new Error('连上以后再点「' + rec.retry + '」题还是没开') }
      } else await openQuiz('这一站')
      await m.adv(2600, 32); await note('题出来'); await shot('刚出来')
      if (kind !== 'story') { await answer(false); await m.adv(500, 32); await shot('答错'); await m.adv(3500, 32); const p = await note('答错以后'); if (p.ph !== 'play') rec.afterWrong = p.ph }
      await answer(true); await m.adv(600, 32); await shot('答对'); await note('答对那一下')
      await m.until(`(() => { const q = ${SHELL}; return !q || q._m.view().ph === 'read' && q._m.view().ready })()`, '能点继续', 20000); await m.adv(800, 32); await note('读回复')
      await m.ev((sh) => { const q = new Function('M', 'return ' + sh)(window.M7N); if (q) q.onNext() }, SHELL)
      await m.until("!d.quiz.veil && d.nodes.filter((n) => n.done).length >= 2", '回到故事、这一站记下', 20000); await m.adv(4000, 32); await bottom(); await m.adv(1200, 32); await note('回到故事'); await shot('回故事')
      await openQuiz('下一站'); await m.adv(1500, 32); await note('下一站开了')
      rec.done = true
    } catch (e) { rec.stuck = e.message.split('\n')[0].slice(0, 300); await note('停下时').catch(() => {}); await shot('停下').catch(() => {}); save(); throw e }
    save()
  } })

  const CN = { spell: '选字', image: '选图', choice: '选择', order: '排序', match: '连线', sorting: '分类', story: '剧情' }
  Object.entries(CN).forEach(([k, v]) => { STATES['走-' + v] = walk(k); STATES['静-' + v] = walk(k, 'reduced') })
  STATES['断网-选择'] = walk('choice', 'offline'); STATES['缺图-选图'] = walk('image', 'nopic')
}
const STORE = "getStorageSync: (k) => (window.__st && k in window.__st ? JSON.parse(window.__st[k]) : ''), setStorageSync: (k, v) => { (window.__st = window.__st || {})[k] = JSON.stringify(v) }, removeStorageSync: (k) => { delete (window.__st || {})[k] }, "
module.exports = { states, H: 844, wx: STORE + 'getLocation: (o) => reply(o, 1, { latitude: 31.2, longitude: 121.4, accuracy: 10 })',
  patch: (X) => ({ [path.join(X, '../contract/dice-run/mock-server.js')]: [['const ANSWER = ', 'const ANSWER = global.__ANSWER || ']] }) }
