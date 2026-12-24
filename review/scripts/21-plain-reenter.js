'use strict'
// 没开掷骰的主题：停在第一章开场退出再进，屏上依次是哪一层。ROOT=<检出目录> KIT=<有 order.js 的检出> node review/scripts/21-plain-reenter.js
const path = require('node:path'), X = path.join(path.resolve(process.env.ROOT), 'chengyinhub-xcx'), { open, sleep } = require(path.join(X, 'tests/playrun/story-page/kit.js'))
const layer = (d) => (d.storyIntro.show ? '出发页' : d.routeFly.show ? '路线飞一遍' : d.chapterGate.show ? '第一章开场' : d.chapterFull && (d.chapterParas || []).length ? '正文' : '空底')
async function door(o) { const w = await open(Object.assign({ stay: true, dice: false, topic: 9 }, o)), p = w.page; p.data.lookOn = true; p._flyLayout = { path: [[0, 0], [1, 1]], stopPts: [[0, 0], [1, 1]] }; const sel = p.selectComponent; p.selectComponent = (s) => (s === '#routeFly' ? { seek() {} } : sel(s)); w.seen = []; const brief = () => { if (p.data.storyIntro.show && !p.data.storyIntro.brief) p.data.storyIntro.brief = true }; const set = p.setData; p.setData = (a, b) => { set(a, b); brief(); const l = layer(p.data); if (w.seen[w.seen.length - 1] !== l) w.seen.push(l) }; p.loadData(true); await w.until(() => p.data.storyIntro.show || p.data.chapterFull || p.data.routeFly.show, '进来', 9000); return w }
;(async () => {
  const a = await door({}); a.page.startStoryIntro(); for (let i = 0; i < 60 && !a.page.data.chapterGate.show; i++) { await sleep(50); if (a.page.data.routeFly.show && i > 5) a.page.onRouteFlyGo() }
  console.log('第一次进：' + a.seen.join(' → ')); if (!a.page.data.chapterGate.show) { console.log('坏　没走到第一章开场'); process.exit(1) }
  const store = a.kept(); a.close(); const b = await door({ user: a.user, store }); await sleep(700); console.log('再进来　：' + b.seen.join(' → ') + '；停在 ' + layer(b.page.data)); if (b.page.data.chapterGate.show) { b.page.continueChapterGate(); await sleep(500); console.log('再点一下：停在 ' + layer(b.page.data)) } b.close(); process.exit(0)
})().catch((e) => { console.log(e.stack.slice(0, 400)); process.exit(1) })
