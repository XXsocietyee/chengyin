'use strict'
// 并完以后四套外观各拍一条：故事开头、揭图三格、出字三格、开题、答对、回故事、下一站。真 pages/play 在浏览器里跑，假时间。Skyline 和真机没有验。
// 用法：W=390 H=844 node ../m7-q/shoot.js --more shots.js --tool <dice/m7-n 那份检出>/chengyinhub-xcx/tests/playrun/m7-n --proto <proto/dice-run 的 proto> --state 一条 --look all --only mini --out <放哪>
//       W=320 H=568 的只拍开题和下一站：--state 小屏
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), { spawnSync } = require('node:child_process'), W = +(process.env.W || 390), H = +(process.env.H || 844), read = fs.readFileSync
fs.readFileSync = (f, ...a) => { const s = read(f, ...a); return typeof s === 'string' && /m7-n[\\/]shoot\.js$/.test(String(f)) ? s.replace('W = 390', 'W = ' + W) : s }   // 截图台的宽写死了 390
const PIC = 'https://shot.test/assets/'
const TEXT = '今晚是失物招领处的最后一夜。墙上的架子空了大半，只剩一排没人来认的旧东西，每一件上都系着一张手写的牌子。'

function states(STATES, z) {
  const OUT = path.resolve(process.argv[process.argv.indexOf('--out') + 1])
  const prep = (srv) => {
    z.prep('image', true)(srv); const old = srv.answer, rs = () => old({ method: 'GET', url: '/api/play/nodes' }).data.routeState
    srv.answer = (r) => {
      if (r.url === '/api/play/route-state') return { code: 200, data: { routeState: rs() } }
      if (r.url === '/api/play/action-context') return { code: 200, data: { routeSessionId: rs().sessionId, expectedRouteVersion: srv.done.size + 1 } }
      if (r.url === '/api/play/arrive') { const q = typeof r.data === 'string' ? JSON.parse(r.data) : r.data; srv.stop(Number(q.nodeId) - 9000, 'image'); return { code: 200, intentTerminal: true, data: { nodeId: Number(q.nodeId), done: srv.done.size, firstTime: true, completionMode: 'SOLVED', routeState: rs() } } }
      const res = old(r)
      if (r.url === '/api/play/nodes') {
        const c = res.data.chapters[0], at = c.blocks.findIndex((b) => b.type === 'node')
        c.cover = PIC + 'sample/counter.jpg'; c.blocks.splice(at, 0, { type: 'text', key: 'x1', content: TEXT }, { type: 'image', key: 'p1', url: PIC + 'sample/postcard.jpg', altText: '柜台上的照片' }, { type: 'text', key: 'x2', content: '照片背面有一行铅笔字。' })
        res.data.nodes.forEach((x) => { x.address = x.address || '中山东一路 12 号' }); c.blocks.filter((b) => b.type === 'node').forEach((b, i) => { b.locationRequired = i > 0 })
      }
      return res
    }
  }
  const strip = (name, shots, cols, w) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pack-9c-')); shots.forEach(([, b], i) => fs.writeFileSync(path.join(dir, String(i).padStart(3, '0') + '.png'), b)); fs.mkdirSync(OUT, { recursive: true })
    const mark = shots.map(([t], i) => `drawtext=fontfile=/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc:text='${t}':enable='eq(n,${i})':x=6:y=h-24:fontsize=16:fontcolor=yellow:box=1:boxcolor=black@0.7`).join(',')
    const r = spawnSync('ffmpeg', ['-y', '-v', 'error', '-framerate', '10', '-i', path.join(dir, '%03d.png'), '-vf', `scale=${w}:-2,${mark},tile=${cols}x${Math.ceil(shots.length / cols)}:padding=6:color=gray`, '-frames:v', '1', '-q:v', '4', path.join(OUT, name + '.jpg')]); if (r.status) throw new Error(String(r.stderr).slice(0, 400)); fs.rmSync(dir, { recursive: true })
  }
  const look = (m) => m.ev(() => (/look--(\w+)/.exec(window.M7N.self.data.lookClass) || [])[1])
  const ready = (m) => m.page.evaluate(() => { window.SHOT.run(0); return Promise.all([...document.images].map((i) => i.decode().catch(() => {}))) })
  const roll = async (m, to, ms) => { const from = await m.ev(() => document.querySelector('#phone .chfull__scroll').scrollTop), n = Math.round(ms / 16); for (let i = 1; i <= n; i += 1) { await m.ev((t) => { const e = document.querySelector('#phone .chfull__scroll'); e.scrollTop = t; e.dispatchEvent(new Event('scroll')) }, from + (to - from) * i / n); await m.adv(16, 16) } }
  const topOf = (m, sel, i) => m.ev(([s, k]) => { const r = document.querySelector('#phone .chfull__scroll'), e = document.querySelectorAll('#phone ' + s)[k].getBoundingClientRect(); return { y: r.scrollTop + e.top - r.getBoundingClientRect().top, h: r.clientHeight } }, [sel, i])
  const run = (small) => ({ prep, async mini(m) {
    const shots = [], cut = async (t) => { await ready(m); await m.adv(16, 16); await ready(m); shots.push([t, await m.page.screenshot({ type: 'png' })]); fs.mkdirSync(OUT + '/raw', { recursive: true }); fs.writeFileSync(`${OUT}/raw/${await look(m)}-${W}-${String(shots.length).padStart(2, '0')}-${t}.png`, shots[shots.length - 1][1]) }
    await m.until("d.dice.scene === 'story' && d.chapterFull && d.chapterParas.length", '进故事'); if (await m.is('d.chapterGate.show')) await m.ev(() => window.M7N.self.continueChapterGate())
    await m.until("!d.chapterGate.show && (!d.order || d.order === 'read')", '翻开这一章')
    if (!small) {
      // 出字：第一段从头写到干
      await m.until("d.chapterParas.some((p) => p.in && p.ink)", '开始写'); const i = await m.ev(() => window.M7N.self.data.chapterParas.findIndex((p) => p.in && p.ink))
      await m.adv(600, 16); await cut('出字 0.6 秒'); await m.adv(900, 16); await cut('出字 1.5 秒'); await m.until(`!d.chapterParas[${i}].chars`, '写完换回整段'); await m.adv(200, 16); await cut('出字 写完')
      await m.adv(2000, 32); await m.ev(() => { document.querySelector('#phone .chfull__scroll').scrollTop = 0 }); await m.adv(1200, 32); await cut('故事开头')
      // 揭图：跟手到一半停住，自己合完
      const n = await m.ev(() => document.querySelectorAll('#phone .sp').length); if (n < 2) throw new Error('图少了 ' + n)
      const { y, h } = await topOf(m, '.sp', n - 1); await roll(m, y - 0.9 * h, 320); await roll(m, y - 0.72 * h, 160); await cut('揭图 手还在动'); await roll(m, y - 0.64 * h, 96); await cut('揭图 刚停'); await m.adv(620, 16); await cut('揭图 停手 0.6 秒')
    }
    await m.adv(3000, 32); await m.ev(() => { window.M7N.self.setData({ paraLimit: 99 }); window.M7N.self._autoInline(9001) }); await m.until(z.PH + " === 'play'", '题打开', 14000); await m.adv(2600, 32); await cut('开题')
    await z.give(m, 'image', true); await m.until(z.PH + " === 'read'", '读回复', 16000); await m.adv(3500, 32); if (!small) await cut('答对')
    await m.until(z.SHELL.replace(/^/, '!!') + ` && ${z.SHELL}._m.view().ready`, '能点继续', 16000); await m.ev((s) => { const M = window.M7N; new Function('M', 'return ' + s)(M).onNext() }, z.SHELL)
    await m.until('d.nodes[0].done && !d.quiz.veil', '回故事', 20000); await m.adv(3500, 32); if (!small) await cut('回故事')
    await m.adv(6000, 32); await roll(m, 1e5, 600); await m.adv(2500, 32); await cut('下一站')
    console.log(await look(m), W, JSON.stringify(await m.ev(() => { const d = window.M7N.self.data, e = document.querySelector('#phone .chfull__scroll'); return { next: d.dice.next && d.dice.next.mode, way: !!d.dice.way, tail: d.tail, top: e.scrollTop, all: e.scrollHeight, paras: d.chapterParas.slice(-3).map((p) => p.kind) } })))
    strip(`${small ? '小屏' : '一条'}-${await look(m)}`, shots, small ? 2 : 5, small ? 320 : 300)
  } })
  STATES.一条 = run(false); STATES.小屏 = run(true)
}
module.exports = { states, H, wx: 'getFileSystemManager: () => null, getLocation: (o) => reply(o, 1, { latitude: 31.2, longitude: 121.4, accuracy: 10 })' }
