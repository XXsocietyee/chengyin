'use strict'
// 点一站前后的连续帧：真故事页在浏览器里跑，题的画布也真画。假时间每 100 毫秒走一步拍一张，拼成一条；390×867，2 倍。
// 用法：node ../m7-q/shoot.js --more shots.js --tool <dice/m7-n 那份检出>/chengyinhub-xcx/tests/playrun/m7-n --state 点站,定位 --look all --only mini --out <放哪>
//       改前的：在旧代码的检出里跑，前面加 BEFORE=1，多替玩家点一下站点卡上的「开始任务」
// 站照真路线：点站那条有坐标，定位那条没有（手机上答完才问的就是这种）；不写 locationRequired:false、整屏呈现（真机的 Skyline 把内嵌都改成整屏）。浏览器画的，Skyline 和真机没有验。
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), { spawnSync } = require('node:child_process')
const H = 867, STEP = 100, BEFORE = !!process.env.BEFORE, KIND = 'dot'

function states(STATES, z) {
  const OUT = path.resolve(process.argv[process.argv.indexOf('--out') + 1]), PRESS = z.SHELL + '._m'
  const film = (what) => ({
    prep(srv) {
      z.prep(KIND, true)(srv); const old = srv.answer, n = z.STOP[KIND]
      srv.answer = (r) => {
        if (r.url === '/api/play/action-context') return { code: 200, data: { routeSessionId: '71', expectedRouteVersion: n } }
        if (r.url === '/api/play/arrive') { const q = typeof r.data === 'string' ? JSON.parse(r.data) : r.data; srv.stop(n); const next = n + 1; return { code: 200, intentTerminal: true, data: { nodeId: Number(q.nodeId), done: srv.done.size, firstTime: true, completionMode: 'SOLVED', routeState: { routeMode: 'LINEAR', status: 'ACTIVE', sessionId: '71', version: n + 9, currentNodeId: 9000 + next, recommendedNodeId: 9000 + next, nodeStates: Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8].map((i) => [9000 + i, i <= n ? 'COMPLETED' : 'PLAYABLE'])), thoughts: [], opening: null } } } }
        const res = old(r)
        if (r.url === '/api/play/nodes') { res.data.chapters.forEach((c) => c.blocks.forEach((b) => { delete b.locationRequired })); res.data.nodes.forEach((x) => { if (what === '点站') { x.latitude = 31.2; x.longitude = 121.4 } x.present = 'fullscreen' }); if (what === '定位') res.data.nodes.forEach((x) => { if (x.done) x.completionMode = 'SKIPPED' }) }   // 前面几站算跳过的：这一局还没开局
        if (/^\/api\/play\/advanced/.test(r.url) && res && res.data && res.data.playKit) res.data.present = 'fullscreen'
        return res
      }
    },
    async mini(m) {
      await m.until("d.dice.scene === 'story' && d.chapterFull && d.nextNode", '进故事'); await m.adv(2600, 32); if (await m.is('d.chapterGate.show')) await m.ev(() => window.M7N.self.continueChapterGate()); await m.until('!d.chapterGate.show && d.order === \'read\'', '翻开这一章：' + JSON.stringify(await m.ev(() => { const d = window.M7N.self.data; return [d.order, d.chapterGate.show, d.routeFly.show] }))); await m.adv(3600, 32)
      const look = await m.ev(() => (/look--(\w+)/.exec(window.M7N.self.data.lookClass) || [])[1])
      // 截图台的 setData 会另存一份，页面拿「是不是同一个对象」认玩法收没收好就认不出来：放回原来那个对象，和微信一样
      await m.ev(() => { const s = window.M7N.self, set = s.setData; s.setData = function (p, cb) { const keep = p && p.advancedPlay, back = () => { if (keep && s.data.advancedPlay && s.data.advancedPlay.show === keep.show) s.data.advancedPlay = keep }; set.call(s, p, function () { back(); if (cb) cb.call(s) }); back() } })
      if (what === '点站') await m.ev(() => { const s = window.M7N.self; s.setData({ gpsOk: true }); s._locAsked = true; s._loc = { latitude: 31.2, longitude: 121.4, accuracy: 10, capturedAt: Date.now() } })   // 只看点站这一下，定位已经开着
      await m.ev(() => { const M = window.M7N, e = document.querySelector('#phone .chfull__scroll'); M.self.setData({ paraLimit: 99 }); e.scrollTop = 1e6 }); await m.adv(600, 32)
      const shots = []; let t = -2000
      const seen = () => m.ev(() => { const d = window.M7N.self.data, h = window.M7N.self.selectComponent('#cy-modal-host'); return [d.sheet.show ? 'card' : '', h && h.data.show ? 'ask' : ''].join('') })
      const roll = async (ms, till) => { for (const end = t + ms; t < end; t += STEP) { await m.ev(() => window.SHOT.run(0)); shots.push([t, await m.page.screenshot({ type: 'jpeg', quality: 82 }), await seen()]); if (till && await till()) return true; await m.adv(STEP, 25) } return !till }
      const on = (c) => () => m.is(c), must = async (c, why, ms = 9000) => { if (!await roll(ms, on(c))) throw new Error('等不到 ' + why) }
      const yes = async () => { await must("M.self.selectComponent('#cy-modal-host').data.show", '弹窗'); await roll(700); await m.ev(() => window.M7N.self.selectComponent('#cy-modal-host').onPopAction({ detail: { value: 1 } })) }
      const card = async () => { await must('d.sheet.show', '站点卡'); await roll(900); await m.ev(() => window.M7N.self.openKitStart({ currentTarget: { dataset: { origin: 'sheet' } } })) }
      const PLAY = z.PH + " === 'play'", tap = () => m.ev(() => window.M7N.self.onStoryDone())
      await roll(2000); await tap(); if (BEFORE) await card(); else if (what === '定位') await yes()
      await must(PLAY, '题'); await roll(what === '点站' ? 2000 : 600)
      if (what === '定位') {
        await z.give(m, KIND, true); await m.until(z.PH + " === 'read'", '读回复', 16000); await m.adv(3500, 32); t += 100; await roll(500)
        await m.ev((s) => { const c = new Function('M', 'return ' + s)(window.M7N); c._m.next(c._clk.now()); c._flush() }, z.SHELL); if (BEFORE) await yes(); await must('d.nodes[' + (z.STOP[KIND] - 1) + '].done', '到站'); await roll(2000)
      }
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'story-in-')), cols = 10, name = what + '-' + look + (BEFORE ? '-改前' : '')
      shots.forEach((s, i) => fs.writeFileSync(path.join(dir, String(i).padStart(3, '0') + '.jpg'), s[1]))
      const mark = shots.map((s, i) => `drawtext=text='${s[0]}':enable='eq(n,${i})':x=6:y=h-24:fontsize=18:fontcolor=yellow:box=1:boxcolor=black@0.7`).join(',')
      fs.mkdirSync(OUT, { recursive: true }); const r = spawnSync('ffmpeg', ['-y', '-v', 'error', '-framerate', '10', '-i', path.join(dir, '%03d.jpg'), '-vf', `scale=190:-2,${mark},tile=${cols}x${Math.ceil(shots.length / cols)}:padding=3:color=gray`, '-frames:v', '1', '-q:v', '8', path.join(OUT, name + '.jpg')]); if (r.status) throw new Error(String(r.stderr).slice(0, 400))
      fs.rmSync(dir, { recursive: true }); console.log(name + '：' + shots.length + ' 张，有站点卡的 ' + shots.filter((s) => /card/.test(s[2])).length + ' 张')
    },
  })
  STATES.点站 = film('点站'); STATES.定位 = film('定位')
}
// 截图台没有 page-container，带它的组件都空着：说明弹窗那两个只把接返回键的那一行、用不到的输入框拿掉，看得见的一样不动
const patch = (X) => { const host = path.join(X, 'components/cy/modal-host/index.wxml'), pop = path.join(X, 'components/proto-pop/index.wxml'), w = fs.readFileSync(host, 'utf8'), g = /<cy-back-guard[^>]*\/>/.exec(fs.readFileSync(pop, 'utf8'))[0]
  return { [host]: [[w.slice(w.indexOf('<cy-modal wx:else')), '']], [host.replace('wxml', 'json')]: [['"cy-modal": "/components/cy/modal/index",', ''], ['"proto-pop": "/components/proto-pop/index",', '"proto-pop": "/components/proto-pop/index"'], ['"cy-danger-confirm": "/components/cy/danger-confirm/index",', ''], ['"cy-inline-error": "/components/cy/inline-error/index"', '']], [pop]: [[g, '']], [pop.replace('wxml', 'json')]: [['"cy-back-guard": "/components/cy/back-guard/index",', '']] } }
module.exports = { states, patch, H, wx: 'getLocation: (o) => reply(o, 1, { latitude: 31.2, longitude: 121.4, accuracy: 10 })' }
