'use strict';
// node chengyinhub-xcx/tests/playrun/m5-0/fit.js [出图目录]：真的字、真的题组件，320×568 和 390×844 各开一遍，量字框。只开一个浏览器。
// 一样一张小图：两行提示、五行提示、答对后的长回复。量不过就报错
const fs = require('fs'), path = require('path'), os = require('os');
const { buildPage } = require('../../../scripts/dice-shot/page.js'), XCX = path.resolve(__dirname, '../../..');
const SHELL = path.join(XCX, 'pages/playrun/components/q-shell'), SIZE = [[320, 568], [390, 844]], LOOK = { choice: 'paper', order: 'survival', match: 'survival', image: 'stardust', spell: 'cyber', sorting: 'paper' };

/** 在页面里跑。o = {kind, look, W, H, what: 'two' | 'five' | 'reply'} → {bad: [哪里不对], …量到的} */
const MEASURE = async (o) => {
  const Z = '她把那盏灯留在窗边等了很久', z = (n) => Z.repeat(20).slice(0, n), bad = [], per = Math.floor((o.W - (o.W < 350 ? 40 : 56)) / 14.5);
  await SHOT.open({ scene: 'walk-' + o.kind, look: o.look, pal: 'default', pet: 'peng', w: o.W, h: o.H }); for (let i = 0; i < 40 && !(SHOT.live.s.data.kind && SHOT.live.s.data.area); i += 1) await SHOT.to(SHOT.t + 100); await SHOT.to(SHOT.t + 600);
  if (SHOT.live.s.data.kind !== o.kind) throw new Error('开出来的是 ' + SHOT.live.s.data.kind);
  const P = SHOT.live, ph = document.getElementById('phone').getBoundingClientRect(), all = (c) => [...document.querySelectorAll('.' + c)].filter((e) => e.isConnected), box = (e) => { const r = e.getBoundingClientRect(); return { x: r.left - ph.left, y: r.top - ph.top, w: r.width, h: r.height, b: r.bottom - ph.top, r: r.right - ph.left }; };
  if (Math.abs(ph.width - o.W) > 0.5) throw new Error('手机宽是 ' + ph.width);
  const glyphs = (e) => { const g = document.createRange(), L = []; const w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT); while (w.nextNode()) { g.selectNodeContents(w.currentNode); L.push(...[...g.getClientRects()].map((r) => ({ y: r.top - ph.top, b: r.bottom - ph.top, r: r.right - ph.left }))); } return L; };
  const still = () => document.getAnimations().forEach((a) => { try { a.finish(); } catch (_) { /* 循环的收不了 */ } });   // 样式过渡走真时间，直接到头再量
  if (o.what !== 'reply') {
    P.hints.push(z(o.what === 'two' ? per + 4 : per * 4 + 5)); P.put(); await SHOT.to(SHOT.t + 500); still();
    const s = P.s.data.st, m = box(all('qs__say')[0]), g = glyphs(all('qs__words')[0]), own = { order: 38, image: 8, sorting: 10 }[o.kind] || 0, see = P.s.data.area.top + own + s.push, kid = box(all('qs__kid')[0]);
    if (!s.plate) bad.push('没铺底'); g.forEach((r) => { if (r.y < m.y - 1 || r.b > m.b + 1 || r.r > m.r + 1) bad.push('字出了底板'); });
    if ((s.long || o.W < 390) && m.b > see + 0.5) bad.push(`底板到 ${m.b}，题从 ${see} 起`); if (Math.abs(kid.y - s.push) > 0.6) bad.push(`题该让 ${s.push}，实际 ${kid.y}`);
    const rows = all('qc__row').concat(all('qc__line')).map(box); if (rows[0] && rows[0].y < m.b - 0.5 && o.W < 390) bad.push(`第一个选项 ${rows[0].y}，底板到 ${m.b}`);
    return { bad, rows: new Set(g.map((r) => Math.round(r.y))).size, plate: [m.y, m.b], see, push: s.push };
  }
  const LONG = [z(150), z(120), z(90)].join('\n'), c = document.createElement('canvas'); c.width = 280; c.height = 200; Object.assign(c.getContext('2d'), { fillStyle: '#888' }).fillRect(0, 0, 280, 200); /* ds-ok 测试用的假图 */ const at = { x: 20, y: 200, w: o.W - 40, h: 200 }; P.answer(o.right); await SHOT.to(SHOT.t + 200);
  P.judge(); P.set({ ...P.kit, feedback: LONG }); P.settle({ image: c.toDataURL(), at }); for (let i = 0; i < 60 && !P.s.data.view.show; i += 1) await SHOT.to(SHOT.t + 100); 
  if (!all('qs__go')[0]) { P.judge(); P.set({ ...P.kit, feedback: LONG }); }   // 逐项判的，整份还要再交一次
  await SHOT.to(SHOT.t + 1500); still();
  if (!P.s.data.view.show) throw new Error('没读到回复：' + JSON.stringify([P.s.data.phase, P.s.data.st]));
  const v = P.s.data.view, r = box(all('qs__r')[0]), go = box(all('qs__go')[0]), pet = all('qs__pet')[0], g = glyphs(all('qs__text')[0]), cut = g.filter((x) => x.y < r.b - 6 && x.b > r.b + 6);
  if (!v.more) bad.push('没认出放不下'); if (cut.length) bad.push('最底下一行被横着切了'); if (r.b > go.y) bad.push('回复压到按钮');
  const cv = pet && [...pet.querySelectorAll('canvas')].map(box).filter((b) => b.w > 20)[0]; const line = P.s.selectComponent('.qs__pet').data.line || ''; if (line) bad.push('站在按钮右边还说话：' + line);
  return { bad, reply: [r.y, r.b], go: [go.x, go.r], pet: cv && [cv.x, cv.r], max: v.max };
};

async function main() {
  const { launch } = require('../../../scripts/dice-shot/browser.js'), out = process.argv[2] || path.join(__dirname, 'shots/fit'), b = await launch(), file = path.join(os.tmpdir(), `fit-${process.pid}.html`), { KITS } = require('./kits.js'); let n = 0;
  fs.mkdirSync(out, { recursive: true }); fs.writeFileSync(file, buildPage(SHELL).html);
  for (const [W, H] of SIZE) { const p = await b.newPage({ viewport: { width: W, height: H } }); await p.goto('file://' + file); for (const kind of Object.keys(LOOK)) for (const what of ['two', 'five'].concat(['choice', 'order'].includes(kind) ? ['reply'] : [])) { const r = await p.evaluate(MEASURE, { kind, look: LOOK[kind], W, H, what, right: KITS[kind].right }); console.log(r.bad.length ? '✗' : '✓', W, kind, what, JSON.stringify(r)); n += r.bad.length; await p.screenshot({ path: path.join(out, `${W}-${kind}-${what}.jpg`), type: 'jpeg', quality: 70 }); } await p.close(); }
  await b.close(); fs.unlinkSync(file); if (n) { console.error(n + ' 处不对'); process.exit(1); } console.log('全过');
}
if (require.main === module) main().catch((e) => { console.error(e); process.exit(1); });
module.exports = { MEASURE, LOOK, SIZE };
