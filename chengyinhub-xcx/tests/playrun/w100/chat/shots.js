'use strict'
// 聊天、答题、恢复球、下一站提示：真组件放进无头浏览器，390×844、2 倍。台子借 ../../bubble/shots.js，不是真机。
// PET_PROTO=<原型 site 目录> node shots.js [放哪]    改前：ROOT=<改之前的检出>/chengyinhub-xcx NAME=before- node shots.js <放哪>
const fs = require('fs'), path = require('path')
const ROOT = process.env.ROOT || path.resolve(__dirname, '../../../..'), B = require(path.join(ROOT, 'tests/playrun/bubble/shots.js'))
const OUT = path.resolve(process.argv[2] || 'out'), N = process.env.NAME || ''
const ASK = { open: '我叫阿蓬，跟我走！', items: [{ q: '前面是什么？', say: '收音机！到了咱俩一起摇。' }, { q: '你会唱歌吗？', say: '嗯，我听着呢。' }, { q: '还有多远？', say: '快了。' }, { q: '转个圈', say: '好嘞。' }] }
Object.assign(B.SCENES, {
  chat: { c: 'run-pet-mode', p: { data: { leg: { play: 'ask', thing: 'radio', part: 'knob', stop: 3, carry: 'card', m: 0, m0: 400, arrived: true, got: true, done: false, ask: ASK }, anchor: 1, seed: 7, art: { base: '/props/' } }, run: {} }, at: 1500, click: '装上|聊|part', go: 2600 },
  type: { c: 'run-pet-mode', p: { data: { leg: { play: 'ask', thing: 'radio', m: 325, m0: 400 }, chat: true, anchor: 1, seed: 7, art: { base: '/props/' } }, run: {} }, at: 4400 },
  quiz: { c: 'run-pet', p: { mode: 'quiz' }, at: 400, call: ['good', [{ first: true, line: '一次就答对，加 2 点！' }]], go: 1500 },
  next: { c: 'run-pet', p: { mode: 'corner' }, at: 500, call: ['say', ['就是这儿！', { ms: 9000, tap: true }]], go: 900 },
})
;(async () => {
  fs.mkdirSync(OUT, { recursive: true })
  const s = await B.serve(B.page()), br = await require('playwright').chromium.launch()
  const p = await br.newPage({ viewport: { width: 400, height: 900 }, deviceScaleFactor: 2 }), errs = []
  p.on('pageerror', (e) => errs.push(e.message))
  for (const k of (process.env.ONLY || 'chat,quiz,ball,next').split(',')) {
    const cells = []
    for (const look of Object.keys(B.LOOKS)) {
      await p.goto('http://127.0.0.1:' + s.address().port + '/mini')
      await B.mount(p, look, 'default', k === 'ball' ? '恢复球' : k, 390, 844)
      if (k === 'chat') await p.evaluate(async () => { for (let i = 0; i < 2; i++) { globalThis.CUR.self.tapOption({ currentTarget: { dataset: { i: 0 } } }); await globalThis.PET.go(3600) } })
      if (k === 'type') await p.evaluate(async () => { globalThis.CUR.self.chatOpen(); await globalThis.PET.go(1600) })
      cells.push((await p.locator('#phone').screenshot({ type: 'jpeg', quality: 90 })).toString('base64'))
    }
    const q = await br.newPage({ viewport: { width: 1620, height: 852 }, deviceScaleFactor: 1 })
    await q.setContent('<body style="margin:0;background:#777;display:flex;gap:16px;padding:4px 6px">' + cells.map((c) => `<img width="390" height="844" src="data:image/jpeg;base64,${c}">`).join(''))
    await q.screenshot({ path: path.join(OUT, N + k + '.jpg'), type: 'jpeg', quality: 80 }); await q.close()
  }
  await br.close(); s.close()
  if (errs.length) console.log([...new Set(errs)].join('\n'))
  console.log('完', OUT)
})().catch((e) => { console.error(e); process.exit(1) })
