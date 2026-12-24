'use strict'
// 从票夹按「开始游戏」走到能掷骰，动的那几段里一次都不许：读回画布、解图、传图、编着色器、开离屏画布、发 2 KB 以上的 setData。四套各走一条。
// 真的票夹页、故事页、掷骰屏在无头浏览器里跑（artifacts-enter/all/看/lib.js），换页、登录、接口是假的，时间是假的；进场那两块画布不真画，掷骰屏照真画。
//   node --test tests/playrun/enter-smooth/enter.test.js
//   ENTER_XCX=别的那份 chengyinhub-xcx 就能拿老代码跑（12-24 进场 c1481aef：星尘 178、城市 224、纸本 308、末世 270 次，全红）；ENTER_ART=真图目录，不给就造几张假的
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path')
let has = true
try { require('playwright') } catch (e) { has = false }
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'enter-smooth-'))
if (!process.env.ENTER_ART) { process.env.ENTER_ART = path.join(TMP, 'art'); if (has) require('node:child_process').execFileSync('python3', [path.join(__dirname, 'art.py'), process.env.ENTER_ART]) }
if (!process.env.ENTER_SITE) process.env.ENTER_SITE = path.join(TMP, 'site')
const L = require('../../../../artifacts-enter/all/看/lib.js')
test.after(() => fs.rmSync(TMP, { recursive: true, force: true }))

const say = (hits) => { const g = {}; hits.forEach((h) => { const k = `${h.k} ${h.what} ← ${h.who}`; g[k] = g[k] || [0, h.size]; g[k][0] += 1 }); return Object.entries(g).sort((a, b) => b[1][0] - a[1][0]).slice(0, 12).map(([k, [n, s]]) => `${n} 次（${s}）${k}`).join('\n') }

test('动的时候不解图、不烘图、不编着色器、不读回画布', { skip: has ? false : '没有 playwright', concurrency: 4 }, async (t) => {
  if (!has) return
  L.site()
  await Promise.all(Object.keys(L.LOOKS).map((look) => t.test(look, async () => {
    const T = await L.open({ look, init: path.join(__dirname, 'count.js') })
    try {
      await T.pg.evaluate(() => window.HOOK())
      await T.go('/subpackageMember/signup/index'); await T.until('p._enter && p._enter.ready', '备好', 30000); await T.run(300)
      await T.skip('enter'); await T.start()
      await T.until("p.route.startsWith('pages')", '换页', 9000, 32)
      await T.until("d.order === 'dice' && d.enterIn && !d.enterIn.on", '到掷骰', 15000, 32)
      const { hits, still } = await T.pg.evaluate(() => window.MOVED), tape = (await T.pg.evaluate(() => window.TAPE)).map((x) => JSON.parse(x))
      assert.ok(still > 100, '计数没装上')
      assert.equal(hits.length, 0, `${look} 动的时候做了 ${hits.length} 次：\n${say(hits)}`)
      // 打点齐、先后对：备齐了才起步，不是等到点硬走的
      const at = Object.fromEntries(tape.map((x) => [x.step, x])), order = ['press', 'first', 'turn', 'page', 'alive', 'go', 'land', 'off']
      order.forEach((k, i) => { assert.ok(at[k], `没打点 ${k}`); if (i) assert.ok(at[k].ms >= at[order[i - 1]].ms, k) })
      assert.ok(at.set.ms <= at.go.ms && !at.set.late, '没等备齐就走了'); assert.ok(at.turn.n > 60 && 'longest' in at.off && 'over50' in at.off)
      assert.deepEqual(T.errors, [])
    } finally { await T.close() }
  })))
})
