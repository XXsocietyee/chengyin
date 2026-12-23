'use strict'
// #637：普通主题（和掷骰主题）的七种题走新题面；退回旧面板以后每种都做得完，次数、交上去的东西一样，不空白，新旧不同时出来
const path = require('node:path')
const { X, run, end, must, sleep } = require('./lib.js')
const K = require(path.join(X, 'tests/playrun/m7-q/kit.js')), C = require(path.join(X, 'pages/playrun/components/q-shell/contract.js')), { KINDS } = K
const ALL = Object.keys(KINDS), dead = () => { const p = Promise.reject(new Error('没下来')); p.catch(() => {}); return p }
const TYPE = { choice: 'qa', image: 'qa', spell: 'hangman', order: 'sort', match: 'match', sorting: 'classify', story: 'branch' }

/** 盯着画面：任何一刻旧面板和新题面都不能同时露；故事收起来了却没有题，算空白 */
function watch(w) {
  const m = { both: 0, blank: 0, longest: 0, pops: 0 }; let t = 0
  const look = () => {
    const k = w.kit, q = w.page.data.quiz || {}, c = w.shell, on = !!(c && c.data.on && c._m.view().ph !== 'closed'), old = !!k.kit && !k.quiz
    if (on && old && c._m.view().ph !== 'fly' && c._m.view().ph !== 'done') m.both += 1
    if (on && ((w.page.data.kitStart || {}).show || (w.page.data.r5Verdict || {}).show)) m.pops += 1
    const blank = q.veil && k.quiz && k.show && !on; if (blank) { if (!t) t = K.now(); m.longest = Math.max(m.longest, K.now() - t) } else t = 0
  }
  m.id = setInterval(look, 4); m.stop = () => { clearInterval(m.id); must(!m.both, '新题面和旧面板同时露出来 ' + m.both + ' 次'); must(!m.pops, '题面上面又弹了旧弹框'); must(m.longest < 120, '故事收着又没有题，空白了 ' + m.longest * 10 + ' 毫秒'); return '没有同时出来，没有空白' }
  return m
}
/** until 的第二个参数到时才算，好看见当时停在哪 */
async function open(o) { const w = await K.open(Object.assign({ rolls: o.dice ? [15] : null }, o)); w.m = watch(w); const old = w.app.sendRequest; if (o.wrap) w.app.sendRequest = (r) => o.wrap(r, () => old.call(w.app, r)); if (o.dice) await w.opening(); else await w.enter(); await w.at(1); return w }
const shut = (w) => { clearInterval(w.m.id); w.close() }
const acts = (w) => w.srv.sent.filter((x) => x[0] === 'action').map((x) => [x[1].action, x[1].payload])
/** 旧面板交一份：形状和现有组件一样（contract.submit 的整份那条就是照它写的） */
async function oldGive(w, kind, ok) {
  const kit = w.kit.kit, d = C.question(kit, 'stardust', {}); must(d, '旧面板拿到的题不对'); const s = C.submit(d, KINDS[kind][ok ? 'right' : 'wrong']), n = acts(w).length
  w.page.onPlayKitAction({ detail: { type: TYPE[kind], action: s.action, detail: s.detail } }); await w.until(() => acts(w).length > n, '旧面板交上', 6000); await sleep(30)
}
const result = (w) => { const g = Object.values(w.srv.sessions)[0]; return JSON.stringify([acts(w), Object.values(g.state).map((s) => [s.attempts, s.passed, s.finished]), w.arrived]) }
async function whole(kind, o, how) {
  const w = await open(Object.assign({ kinds: [kind] }, o)); try {
    if (how === 'new') { await w.start(1); await w.give(kind, false); await w.give(kind, true); await w.go() }
    if (how === 'old') { w.read(1); await w.until(() => w.old(), '旧面板', 6000); await oldGive(w, kind, false); await oldGive(w, kind, true); if (kind === 'story') w.page.continueStoryGame() }
    if (how === 'mid') { await w.start(1); await w.give(kind, false); if (o && o.dice) w.shell.onDead(); else w.shell.fireAct('fallback'); await w.until(() => w.old(), '中途退回旧面板；现在 quiz=' + w.kit.quiz + '，题面还开着 ' + !!w.shell, 6000); must(!w.page.data.quiz.veil, '故事还收着'); await oldGive(w, kind, true); if (kind === 'story') w.page.continueStoryGame() }
    if (how === 'close') { await w.start(1); await w.give(kind, false); w.shell.onClose(); await w.until(() => !w.kit.kit, '收好'); await w.at(1); w.card(1); await w.until(() => w.ph === 'play', '再打开', 6000); await w.give(kind, true); await w.go() }
    await w.until(() => w.done.has(1), '这一站走完', 8000); await w.at(2); await sleep(120); const m = w.m.stop(); return { r: result(w), m }
  } finally { shut(w) }
}
for (const kind of ALL) run('不掷骰 ' + kind + '：新题面 / 旧面板 / 中途退回 / 关了再开，次数和交上去的一样', async () => {
  const a = await whole(kind, {}, 'new'), r = [a.m]; for (const [n, o, how] of [['旧面板', { pack: dead() }, 'old'], ['中途退回', {}, 'mid'], ['关了再开', {}, 'close']]) { const b = await whole(kind, o, how); must(a.r === b.r, n + '不一样：' + a.r.slice(0, 260) + ' ← → ' + b.r.slice(0, 260)); r.push(n + '一样') } return r.join('；') + '；' + a.r.slice(0, 200)
})
for (const kind of ['choice', 'match', 'story']) run('掷骰 ' + kind + '：题开着时画布坏了，退回旧面板', async () => (await whole(kind, { dice: true }, 'mid')).m)
for (const kind of ALL) run('不掷骰 ' + kind + '：断网交题再连上、连点两下、退出重进', async () => {
  let off = false; const w = await open({ kinds: [kind] }); try {
    await w.start(1); w.srv.cut = () => off; off = true; w.answer(KINDS[kind].wrong); w.answer(KINDS[kind].wrong); await w.until(() => w.ph === 'off', '没交上', 8000); off = false; w.shell.onRetry(); w.shell.onRetry()
    await w.until(() => acts(w).length === 1 && w.ph === 'play', '重交；ph=' + w.ph + ' 交了 ' + acts(w).length + ' 说「' + (w.shell && w.shell._m.view().msg) + '」', 8000); w.answer(KINDS[kind].right); w.answer(KINDS[kind].right); await w.until(() => w.ph === 'read' && w.shell._m.view().ready, '答对', 8000); must(acts(w).length === 2, '交了 ' + acts(w).length + ' 次')
    const c = w.shell; c.onNext(); c.onNext(); await w.until(() => w.done.has(1), '走完', 6000); must(w.arrived.length === 1, '到站 ' + w.arrived.length + ' 次'); return '交 2 次，到站 1 次；' + w.m.stop() } finally { shut(w) }
})
const qa = (x) => ({ kinds: ['choice'], face: { choice: x } })
const opts = (n, img) => 'abcdefgh'.slice(0, n).split('').map((id, i) => ({ id, label: '选项' + id, img: img && (img === 'all' || i % 2) ? 'https://x.test/' + id + '.jpg' : '' }))
for (const [n, x] of [['五张图', { options: opts(5, 'all') }], ['一半有图', { options: opts(4, 'half') }], ['有题图', { imageUrl: 'https://x.test/q.jpg' }], ['有声音', { audioUrl: 'https://x.test/q.mp3' }], ['多选', { multi: true }], ['打字', { mode: 'TYPE' }], ['证据表', { table: { cols: ['甲'], rows: [] } }]]) run('新题面不接的（' + n + '）：直接旧面板，不空白', async () => { const w = await open(qa(x)); try { w.read(1); await w.until(() => w.kit.kit, '题到了'); await w.until(() => w.old(), '旧面板；quiz=' + w.kit.quiz, 6000); return w.m.stop() } finally { shut(w) } })
const lost = (n, x, find) => run('旧面板给玩家看的「' + n + '」，新题面里还看得到吗', async () => { const w = await open(qa(x)); try { await w.start(1); await sleep(80); const on = w.shell && JSON.stringify([w.shell.data.q, w.shell.data.stem, w.shell.data.st, w.shell.data.reply]); must(!on || on.includes(find), 'kit 里有，新题面接了这道题，但画面数据里没有'); return on ? '看得到' : '交给旧面板' } finally { shut(w) } })
lost('题前说明 lead', { lead: '先闭上眼睛听十秒，再选。' }, '先闭上眼睛'); lost('资料图 referenceUrl', { referenceUrl: 'https://x.test/ref.jpg', remoteFallbackImage: 'https://x.test/ref.jpg' }, 'ref.jpg')
const timed = (sec) => { let T = 0; return (r, go) => { if (!r.url.startsWith('/api/play/advanced/')) return go(); if (T && Date.now() > T && r.url.endsWith('/action') && !String(r.data && r.data.action || r.data).includes('RETRY')) return setImmediate(() => (r.successStatusAbnormal || r.success)({ code: 409, msg: '本次玩法已结束' }, 409)); const ok = r.success; r.success = (b) => { if (!T) T = Date.now() + sec * 1000; if (b && b.data && b.data.sessionId) { b.data = Object.assign({}, b.data, { deadlineAt: T, serverNow: Date.now() }, Date.now() > T ? { status: 'EXPIRED', canRetry: true } : {}) } ok(b) }; return go() } }
run('限时的题：看得到还剩多少', async () => { const w = await open({ kinds: ['choice'], wrap: timed(90) }); try { await w.start(1); await sleep(100); must(w.kit.kit.limitSeconds > 0, '没有限时'); const s = JSON.stringify(Object.assign({}, w.shell.data, { data: 0, f: 0 })); must(/limit|left|remain|clock/i.test(s), '服务器给了倒计时 ' + w.kit.kit.limitSeconds + ' 秒，新题面接了，画面上没有任何倒计时') } finally { shut(w) } })
run('限时的题：开着题到点了', async () => { const w = await open({ kinds: ['choice'], wrap: timed(25) }); try { await w.start(1); await w.until(() => w.kit.kit && w.kit.kit.terminal, '到点', 9000); await sleep(600); const a = 'quiz=' + w.kit.quiz + ' ph=' + w.ph; if (!w.old()) { w.answer(KINDS.choice.right); await sleep(1200); throw new Error('到点以后题面还开着（' + a + '），没说时间到；再答：ph=' + w.ph + '，说「' + (w.shell && w.shell._m.view().msg) + '」；' + await (async () => { w.shell.onClose(); await sleep(60); await w.at(1); w.card(1); await sleep(700); return '返回再点：quiz=' + w.kit.quiz + ' 旧面板 ' + w.old() + ' 能重试 ' + !!(w.kit.kit || {}).canRetry })()) } return a } finally { shut(w) } })
for (const kinds of [['choice', 'photoCheck'], ['choice', 'match']]) run('一站两道 ' + kinds.join(' + ') + '：第二道出得来', async () => { const w = await open({ kinds: [kinds] }); try { w.read(1); await w.until(() => w.kit.kit, '题'); w.page.onStoryTap({}); await sleep(80); if (w.kit.kit.type === 'qa') { await w.until(() => w.ph === 'play', '第一道', 6000); await w.give('choice', true); await w.go() } else { await w.until(() => w.old(), '拍照'); w.page._submitPlayKitAction('submit', { imageUrl: 'https://x.test/p.jpg' }) } await w.until(() => (kinds.includes('photoCheck') ? w.old() && w.kit.kit.type === 'photocheck' : w.ph === 'play' && w.shell.data.q.kind === kinds[1]), '第二道；现在 ' + (w.kit.kit || {}).type + ' quiz=' + w.kit.quiz, 8000); return w.m.stop() } finally { shut(w) } })
run('不在故事页里开的题（到站半屏）：打得开、做得完', async () => { const w = await open({ kinds: ['choice'], present: 'fullscreen' }); try { w.page.setData({ chapterFull: false }); w.page.startGame(w.page.data.nodes[0]); await w.until(() => w.ph === 'play', '打开；quiz=' + w.kit.quiz, 8000); await w.give('choice', false); await w.give('choice', true); await w.go(); await w.until(() => w.done.has(1) || !w.shell, '走完', 6000); return w.m.stop() } finally { shut(w) } })
run('物理返回键：回到故事，再点还开得了', async () => { const w = await open({ kinds: ['match'] }); try { await w.start(1); w.page.onGameStageBack(); w.page.onGameStageBack(); await w.until(() => !w.kit.kit && !w.page.data.quiz.veil, '回故事'); await w.at(1); w.card(1); await w.until(() => w.ph === 'play', '再打开', 6000); return w.m.stop() } finally { shut(w) } })
end()
