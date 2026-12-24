'use strict';
// node tests/playrun/q-small/off.js <出图目录> [主题,…]：「还没回来」和「再交一次」都在屏上时，真的外壳、真的题组件，量三样东西在哪。
// 提示条是 run-stage 的 .rs__note，和题壳不在一个组件里：这里照它的 wxss 原样摆一条（rpx 换成 px，top 和手机上是同一个数）。
const fs = require('fs'), path = require('path'), os = require('os');
const { launch } = require('../../../scripts/dice-shot/browser.js'), { buildPage } = require('../../../scripts/dice-shot/page.js'), { KITS } = require('../m5-0/kits.js'), { back } = require('../m5-0/back.js');
const XCX = path.resolve(__dirname, '../../..'), RUN = path.join(XCX, 'pages/playrun/components'), SHELL = path.join(RUN, 'q-shell');
const SIZE = [[390, 867], [320, 693]], KINDS = ['choice', 'order', 'match', 'image', 'spell', 'sorting', 'table'], LOOKS = ['stardust', 'paper', 'survival', 'cyber'];
const TABLE = { type: 'qa', mode: 'pick', sessionId: 's1', version: 1, attempts: 0, passed: false, finished: false, feedback: '', failureSeq: 0, mistakeCooldownSec: 0, title: '哪一班船是她坐的？', options: ['a', 'b', 'c'].map((id, i) => ({ id, t: `第${i + 1}班` })), table: { columns: ['船', '几点', '谁在'], rows: [['头班', '六点', '船工'], ['午班', '一点', '学生'], ['末班', '十点', '姑娘']].map((cells, i) => ({ id: 'abc'[i], cells })) }, rules: [] };
const LONG = '她把那盏灯留在窗边等了很久，后来的先后是什么？';
// 每种题填到作者能填的最多：题从最高处开始，最容易被压
const id = (p, n, t) => Array.from({ length: n }, (_, i) => ({ id: p + (i + 1), label: t + (i + 1) }));
const FULL = { order: { items: id('a', 8, '船笛响了，她跑下船去') }, match: { left: id('l', 6, '屋里太安静了'), right: id('r', 7, '收音机') }, sorting: { items: id('i', 10, '写着名字的课本') }, choice: { options: id('o', 8, '她以为带子没送到，就没有再来问').map((x) => ({ id: x.id, t: x.label })) }, spell: { letterPool: { chars: Array.from('渡口山上桥头车站水边灯下船来人去'), answerLength: 8 } }, image: {} };
const FULL_ANS = { order: { order: id('a', 8, '').map((x) => x.id) }, sorting: { bin: 'b1', rows: id('i', 10, '').map((x) => x.id), in: ['i1'] }, spell: { picks: Object.fromEntries(Array.from('渡口山上桥头车站').map((c, i) => [i, c])) } };
const css = (w) => fs.readFileSync(path.join(RUN, 'run-stage/index.wxss'), 'utf8').split('\n').filter((l) => /^\.rs__(note|say) /.test(l)).join('\n').replace(/([\d.]+)rpx/g, (_, n) => `${n * w / 750}px`);
/** 在页面里跑：开一道题，交了没回来 */
const OFF = async (o) => {
  await SHOT.open({ scene: o.kind === 'table' ? 'walk-choice' : 'walk-' + o.kind, look: o.look, pal: 'default', pet: 'peng', w: o.W, h: o.H });
  BACK(document.getElementById('phone')); const P = SHOT.live, go = async (ms) => SHOT.to(SHOT.t + ms), at = P.kit.prompt ? 'prompt' : 'title';
  if (o.full) P.set({ ...P.kit, ...o.full }); if (o.kit) P.set(o.kit); else if (o.two) P.set({ ...P.kit, [at]: o.two });
  for (let i = 0; i < 60 && !(P.s.data.kind && P.s.data.area && P.s.data.phase === 'play'); i += 1) await go(100);
  await go(1200); const calm = P.s.data.st.push || 0;
  P.answer(o.right); await go(200); if (!P.acts.length) throw new Error('没交出去 ' + o.kind); P.fail(); await go(900);
  const st = document.createElement('style'), n = document.createElement('div'), f = P.s.data.f; st.textContent = o.css; n.className = 'rs__note'; n.style.cssText = `top:${o.top}px;box-sizing:content-box`; n.innerHTML = '<div class="rs__say">还没回来</div>';
  const host = document.querySelector('.qs').parentNode; host.appendChild(st); host.appendChild(n); const v = document.querySelector('.qs'); n.style.setProperty('--x', ''); ['--pr-card', '--pr-ink'].forEach((k) => n.style.setProperty(k, getComputedStyle(v).getPropertyValue(k))); n.style.setProperty('--cy-radius-pill', '999px'); n.style.setProperty('--cy-type-button', '15px');
  document.getAnimations().forEach((a) => { try { a.finish(); } catch (_) { /* 没有头的不管 */ } });
  const ph = document.getElementById('phone').getBoundingClientRect(), box = (s) => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return [r.left - ph.left, r.top - ph.top, r.right - ph.left, r.bottom - ph.top].map((x) => Math.round(x * 10) / 10); };
  return { ph: P.s.data.phase, kind: P.s.data.kind, note: box('.rs__note'), retry: box('.qs__retry'), area: P.s.data.area.top, bottom: P.s.data.area.bottom, st: P.s.data.st.push, zoom: P.s.data.st.zoom, squeeze: P.s.data.squeeze, calm };
};
async function each(looks, sizes, kinds, fn, sets = ['', LONG]) {
  const file = path.join(os.tmpdir(), `q-small-${process.pid}.html`); fs.writeFileSync(file, buildPage(SHELL).html);
  const { resolveMenuChrome } = require('../../../utils/nav-safe-area.js');
  try {
    await Promise.all(looks.map(async (look) => { const b = await launch(); try { for (const [W, H] of sizes) { const p = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: Number(process.env.DPR) || 1 }); await p.goto('file://' + file); await p.evaluate(back(look, 'default'));
      const t = H > 700 ? 51 : 24, top = resolveMenuChrome({ windowWidth: W, statusBarHeight: H > 700 ? 47 : 20 }, { left: W - 94, top: t, bottom: t + 32, right: W - 7 }).contentTop;
      for (const kind of kinds.filter((k) => k !== 'choice' || look === 'paper' || look === 'cyber')) for (const two of sets) {   // 星尘、末世的选项题是句号，自己画，没有这颗按钮
        const r = await p.evaluate(OFF, { kind, look, W, H, full: two === 'full' ? FULL[kind] || {} : null, css: css(W), top, two: two === 'full' ? '' : two, kit: kind === 'table' ? Object.assign({}, TABLE, two && two !== 'full' ? { title: two } : {}) : null, right: two === 'full' && FULL_ANS[kind] ? FULL_ANS[kind] : kind === 'table' ? { index: 2 } : kind === 'match' ? { pairs: [['l1', 'r1']] } : kind === 'sorting' ? { bin: 'b1', rows: ['i1', 'i3', 'i2', 'i4'], in: ['i1', 'i3'] } : KITS[kind].right }); await fn(p, Object.assign({ look, W, H, kind: kind, rows: two === 'full' ? 'full' : two ? 2 : 1 }, r)); } await p.close(); } } finally { await b.close(); } }));
  } finally { fs.unlinkSync(file); }
}
module.exports = { each, SIZE, KINDS, LOOKS };
if (require.main === module) (async () => {
  const out = process.argv[2], looks = (process.argv[3] || LOOKS.join()).split(','), sets = process.argv[4] ? process.argv[4].split(',').map((x) => (x === '2' ? LONG : x === '1' ? '' : x)) : undefined, kinds = process.argv[5] ? process.argv[5].split(',') : KINDS; fs.mkdirSync(out, { recursive: true });
  await each(looks, SIZE, kinds, async (p, r) => { const f = path.join(out, `${r.W}-${r.kind}-${r.rows}-${r.look}`), hide = (s, v) => p.evaluate(([a, b]) => document.querySelectorAll(a).forEach((e) => { e.style.visibility = b; }), [s, v]);
    await p.screenshot({ path: f + '.png' }); await hide('.rs__note,.qs__m,.qs__pet', 'hidden'); await p.screenshot({ path: f + '.k.png' }); await hide('.qs__kid,.qs__kid *', 'hidden'); await p.screenshot({ path: f + '.n.png' }); fs.writeFileSync(f + '.json', JSON.stringify(r)); }, sets);
})().catch((e) => { console.error(e); process.exit(1); });
