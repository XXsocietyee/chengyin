'use strict'
// 七种题和剧情题各走一遍：打开、答对、「继续」、回故事、下一站。每 200 毫秒一格，12 格一行；390×844。A 打开，Q 能动，R 读回复，N 点了继续。
// 写法照 ../story-back/shots.js，多了题的种类和打开那一段。场景图取不到外网：故事底用包里那张小图，铺法一样。答案直接交给外壳，只有剧情题画手。
// 用法：node ../m7-q/shoot.js --more shots.js --tool <dice/m7-n 那份检出>/chengyinhub-xcx/tests/playrun/m7-n --state 图片,选字,排序,连线,分类,竹简,句号,剧情 --look all --only mini --out <放哪>
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), { spawnSync } = require('node:child_process'), base = require('../story-in/shots.js')
const STEP = 200, KIND = { 图片: "image", 选字: "spell", 排序: "order", 连线: "match", 分类: "sorting", 竹简: "choice", 句号: "dot", 剧情: "story" }

function states(STATES, z) {
  const OUT = path.resolve(process.argv[process.argv.indexOf('--out') + 1]), sh = (m, js, a) => m.ev(([s, j, b]) => new Function('M', 'a', 'const c = ' + s + ';' + j)(window.M7N, b), [z.SHELL, js, a])
  for (const [name, kind] of Object.entries(KIND)) STATES[name] = {
    prep(srv) {
      z.prep(kind, true)(srv); const old = srv.answer, n = z.STOP[kind]
      srv.answer = (r) => {
        if (r.url === '/api/play/action-context') return { code: 200, data: { routeSessionId: '71', expectedRouteVersion: n } }
        if (r.url === '/api/play/arrive') { const q = typeof r.data === 'string' ? JSON.parse(r.data) : r.data, next = n < 8 ? n + 1 : null; srv.stop(n, kind); return { code: 200, intentTerminal: true, data: { nodeId: Number(q.nodeId), done: srv.done.size, firstTime: true, completionMode: 'SOLVED', routeState: { routeMode: 'LINEAR', status: next ? 'ACTIVE' : 'COMPLETED', sessionId: '71', version: n + 1, currentNodeId: next && 9000 + next, recommendedNodeId: next && 9000 + next, nodeStates: Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8].map((i) => [9000 + i, i <= n ? 'COMPLETED' : 'PLAYABLE'])), thoughts: [], opening: null } } } }
        return old(r)
      }
    },
    async mini(m) {
      const look = await m.ev(() => (/look--(\w+)/.exec(window.M7N.self.data.lookClass) || [])[1])
      await m.until("d.dice.scene === 'story' && d.chapterFull", '进故事'); await m.adv(2600, 32); if (await m.is('d.chapterGate.show')) await m.ev(() => window.M7N.self.continueChapterGate())
      await m.until("!d.chapterGate.show && d.order === 'read' && d.chapterParas.some((p) => String(p.nodeId) === '" + (9000 + z.STOP[kind]) + "')", '读到这一站'); await m.adv(4200, 32)
      const shots = [], tags = []; let keep = true, phase = '开'
      const roll = async (ms, till) => { for (let i = 0; i < ms; i += STEP) { if (keep) { await m.ev(() => window.SHOT.run(0)); shots.push(await m.page.screenshot({ type: 'jpeg', quality: 80 })); tags.push(phase + i) } if (till && await till()) return true; await m.adv(STEP, 25) } return !till }
      await m.ev((id) => { const s = window.M7N.self; s.setData({ paraLimit: 99 }); s.openSheet(s.data.nodes.find((n) => n.nodeId === id)) }, 9000 + z.STOP[kind]); await roll(3600); await m.until(z.PH + " === 'play'", '题打开', 14000); await m.adv(1200, 32); phase = '题'; await roll(STEP)
            if (kind === 'story') {   // 真的手：从第一行最左边那个字的左边沿按下
        const at = await sh(m, 'const r = c._kid().m.z.m.o[0], l = r.lines[0]; return { x: l.x + 2, y: l.y + r.lh / 2, end: r.lines.map((q) => [q.x, q.x + q.w, q.y + r.lh / 2]) }'), hand = (n, x, y) => sh(m, 'c._kid()[a.n]({ changedTouches: [{ identifier: 1, clientX: a.x, clientY: a.y }], touches: a.n === "onUp" ? [] : [{ identifier: 1, clientX: a.x, clientY: a.y }] })', { n, x, y })
        console.log(name, look, '起手离左边', Math.round(at.x)); if (at.x < 44) throw new Error('起手离左边不到 44')
        await hand('onDown', at.x, at.y); for (const [a, b, y] of at.end) for (let x = a + 2; x <= b + 10; x += 9) { await hand('onMove', x, y); await m.adv(33, 33) } await m.adv(500, 25); await hand('onUp', at.end[at.end.length - 1][1] + 8, at.at || at.end[at.end.length - 1][2])
      } else {   // 一步一判的两种：一步一份，等判完再交下一份
        const D = z.DEFS[kind], face = D.face(); let list = [D.right]
        if (kind === 'match') list = D.right.pairs.map((p) => ({ pairs: [p] }))
        if (kind === 'sorting') { const at = D.right.placement; let left = face.items.map((x) => x.id); list = face.bins.slice(0, -1).map((b) => { const rows = left, got = rows.filter((id) => at[id] === b.id); left = rows.filter((id) => at[id] !== b.id); return { bin: b.id, rows, in: got } }) }
        for (const a of list) { const seq = await sh(m, 'return c._m.view().receipt.seq'); await sh(m, 'c.onAnswer({ detail: { answer: a } })', a); for (let i = 0; i < 80 && !(await sh(m, 'const v = c._m.view(); return v.receipt.seq > a && v.ph !== "judging"', seq)); i += 1) await m.adv(100, 25); await m.adv(1500, 25) }
      }
      await m.until(z.PH + " === 'read'", '读回复', 24000); keep = true; phase = '读'; await roll(2000); await sh(m, 'c.onNext()'); await m.adv(16, 16); phase = '续'; await roll(5000)   // 截图台里过渡要走一拍才从起点算起
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'story-back-')); shots.forEach((s, i) => fs.writeFileSync(path.join(dir, String(i).padStart(3, '0') + '.jpg'), s))
      const mark = shots.map((_, i) => `drawtext=text='${tags[i].replace('开','A').replace('题','Q').replace('读','R').replace('续','N')}':enable='eq(n,${i})':x=5:y=h-20:fontsize=16:fontcolor=yellow:box=1:boxcolor=black@0.7`).join(',')
      fs.mkdirSync(OUT, { recursive: true }); const r = spawnSync('ffmpeg', ['-y', '-v', 'error', '-framerate', '10', '-i', path.join(dir, '%03d.jpg'), '-vf', `scale=190:-2:flags=area,${mark},tile=12x${Math.ceil(shots.length / 12)}:padding=3:color=gray`, '-frames:v', '1', '-q:v', '7', path.join(OUT, name + '-' + look + '.jpg')], { stdio: 'inherit' }); if (r.status) throw new Error('拼图没成')
      if (process.env.KEEP) fs.cpSync(dir, path.join(process.env.KEEP, name + '-' + look), { recursive: true }); fs.rmSync(dir, { recursive: true }); console.log(name + '-' + look + '：' + shots.length + ' 张')
    },
  }
}
// 逐项判的答案用原型那份《最后一件失物》的（和 m7-types-a/shoot.js 一样），不然分类那一站怎么交都判错
const patch = (X) => {
  const more = {}, tool = process.argv[process.argv.indexOf('--root') + 1] || X, to = "const ANSWER = { match: [['a', '1'], ['b', '2'], ['c', '3'], ['d', '4']], sorting: { cats: ['x', 'y'], placement: { a: 'x', b: 'y', c: 'x', d: 'y' } }, order: ['a', 'b', 'c', 'd'], spell: '渡口' }"
  new Set([X, tool]).forEach((d) => { const f = path.join(d, '../contract/dice-run/mock-server.js'); more[f] = [[/^const ANSWER = [^\n]*/m.exec(fs.readFileSync(f, 'utf8'))[0].replace(/;$/, ''), to]] })
  // 场景图取不到外网：故事底换成包里那张小图，铺法一样
  const sc = path.join(X, 'pages/playrun/components/scene-pic/scene.js'); if (fs.existsSync(sc)) { const bag = path.join(path.dirname(sc), 'bag'), map = {}; for (const f of fs.readdirSync(bag)) if (/-default-s\.webp$/.test(f)) map[f.split('-')[0]] = 'data:image/webp;base64,' + fs.readFileSync(path.join(bag, f)).toString('base64')
    more[sc] = [["store.get(url(look, pal, 'story')) :", 'Promise.resolve(' + JSON.stringify(map) + '[lookOf(look)]) :']] }
  return Object.assign({}, base.patch(X), more)
}
module.exports = { states, patch, H: 844, wx: base.wx }
