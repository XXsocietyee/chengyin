'use strict';
// node chengyinhub-xcx/tests/playrun/m5-0/fit.test.js
// 长话放进小屏：320×568、375×667、390×844 各量一遍字框。折行按字宽一个个排，不是估的。浏览器里量真字见 fit.js。
const assert = require('assert'), eq = assert.deepStrictEqual;
const { load } = require('./load.js'), { world } = require('./wx.js'), { KITS, clone, whole } = require('./kits.js');
const SH = 'pages/playrun/components/q-shell', L = require('../../../' + SH + '/layout.js');
const { layout: board } = require('../../../pages/playrun/components/q-match/engine/model.js');
const { PET } = require('../../../' + SH + '/kinds.js'); let n = 0; const t = (name, f) => { f(); n += 1; console.log('✓ ' + name); };
const BIG = [[320, 568, 20], [375, 667, 20], [390, 844, 47]], NOTE = ['choice', 'order', 'match', 'image', 'spell', 'sorting'], OWN = { order: 38, image: 8, sorting: 10 }, z = (k) => '她把那盏灯留在窗边等了很久'.repeat(20).slice(0, k), NOH = '，。、；：？！';
const lines = (s, w, fs) => String(s || '').split('\n').reduce((r, p) => { const c = Array.from(p), per = Math.floor(w / fs + 0.01); let a = 0; do { let e = Math.min(c.length, a + per); while (e < c.length && e > a + 1 && NOH.includes(c[e])) e -= 1; r += 1; a = e; } while (a < c.length); return r; }, 0);
function clock() { let now = 0, Q = []; return { now: () => now, after(ms, fn) { const x = { at: now + Math.max(0, ms), fn }; Q.push(x); return () => { Q = Q.filter((y) => y !== x); }; }, go(ms) { const end = now + ms; for (let g = 0; g < 9999; g++) { const x = Q.filter((y) => y.at <= end).sort((a, b) => a.at - b.at)[0]; if (!x) break; Q = Q.filter((y) => y !== x); now = Math.max(now, x.at); x.fn(); } now = end; } }; }

function page(kind, [W, H, bar], o) {
  const clk = clock(), pet = [], q = KITS[kind], w = W - (W < 350 ? 40 : 56), P = { clk, pet, kit: Object.assign(clone(q.kit), (o || {}).kit), hints: [] };
  global.wx = Object.assign(global.wx || {}, { getWindowInfo: () => ({ windowWidth: W, windowHeight: H, statusBarHeight: bar, pixelRatio: 2, screenHeight: H, safeArea: { bottom: bar > 40 ? H - 34 : H } }), getMenuButtonBoundingClientRect: () => ({ left: W - 94, right: W - 7, top: bar + 4, bottom: bar + 36, width: 87, height: 32 }) });
  require('../../../utils/nav-safe-area.js').resetWindowCacheForTest();
  const paras = (i) => { let y = 200; return i.data.reply.map((x) => { const h = lines(x.t, w, 16.5) * 28, r = { left: 0, top: y, width: w, height: h }; y += h + 9; return r; }); };
  const env = world({ load: (d) => load(/\/q-(?!shell)[a-z]+$/.test(d) ? SH + '/ph' : /\/run-pet$/.test(d) ? SH + '/pet-ph' : d), before(i) { i._qsClock = clk; }, all: (i) => paras(i),
    measure: (i, sel) => ({ left: 0, top: 0, width: w, height: sel === '.qs__stem' ? lines(i.data.stem.q, w, i.data.stem.fs) * i.data.stem.lh : sel === '.qs__words' ? lines(i.data.st.msg, w, 14.5) * 21.75 : 90 }) });
  const props = () => ({ show: true, look: q.look, pal: 'default', pet: 'peng', run: { stat: { hp: 5 } }, reduced: false, data: { kit: P.kit, hintOn: true, hints: P.hints, from: [] } }), acts = [];
  const s = env.mount(SH, props(), { act: (e) => acts.push(e.detail), done() {}, feel() {} }); P.s = s; P.env = env; P.d = () => s.data;
  const p = s.selectComponent('.qs__pet'); ['good', 'bad', 'gone', 'hush'].forEach((m) => { p[m] = (a) => { pet.push([m, a]); return Promise.resolve(true); }; });
  P.hint = (x) => { P.hints = [x]; s.setProps(props()); clk.go(50); }; clk.go(50);
  P.right = (text) => { s.onAnswer({ detail: { answer: q.right || { pairs: q.answer } } }); const a = acts.filter((x) => x.type === 'kitaction').pop(); assert.ok(a, kind + ' 没交出去：' + JSON.stringify([s.data.phase, acts, q.right])); P.kit = whole(kind, P.kit, a.payload.detail); P.kit.feedback = text; P.kit.resultText = text; s.setProps(props()); s.onSettle({ detail: { seq: s.data.receipt.seq, image: 'x.png', at: { x: 20, y: 200, w: W - 40, h: 220 } } }); clk.go(1200); };
  P.see = () => s.data.area.top + (OWN[kind] || 0); P.w = w; return P;
}
const each = (f, kinds) => BIG.forEach((b) => (kinds || NOTE).forEach((k) => f(b, k, `${k} ${b[0]}`)));

t('一行：不铺底，不动题', () => each((b, k, m) => { const P = page(k, b); P.hint(z(6)); const s = P.d().st; eq([s.plate, s.top], [false, P.d().msgTop], m); assert.ok(k === 'match' ? s.push <= 6 : s.push === 0, m); }));
t('正好两行：铺底；窄屏上底板和题不沾边，题不用动', () => each((b, k, m) => {
  const P = page(k, b); P.hint(z(Math.floor(P.w / 14.5) + 3)); const s = P.d().st; eq([s.plate, s.long, s.noteH], [true, false, 47.5], m); if (k !== 'match' || b[0] < 390) eq(s.push, 0, m); else assert.ok(s.top + s.noteH < board(4, b[0], P.see(), P.d().area.bottom).y + s.push, m);   // 连线在 390 照原型往下让
  if (b[0] < 390) assert.ok(s.top + s.noteH <= P.see(), `${m} 底板到 ${s.top + s.noteH}，题从 ${P.see()} 起`);
}));
t('三行、六行：题让到底板下面，字一行不少（窄屏连线、排序先保住最下面那条），手一碰就回原位', () => each((b, k, m) => [3, 6].forEach((r) => {
  if (k === 'match' && b[0] >= 390) return;   // 390 的连线照网页，不铺底，见下一条
  const P = page(k, b); P.hint(z(Math.floor(P.w / 14.5) * (r - 1) + 4)); const s = P.d().st, slim = b[0] < 390 && (k === 'match' || k === 'order');
  if (slim) { const a = P.d().area, all = a.bottom - P.see(); assert.ok(s.plate && s.long && s.noteH <= r * 21.75 + 20 && (s.noteH - 20) % 21.75 === 0 && s.noteH >= 63.5, m); assert.ok(P.see() + s.push + all * s.zoom <= b[1] - 7, `${m} ${r} 行：最下面那条出屏了 ${P.see() + s.push + all * s.zoom}`); assert.ok(k !== 'match' || Math.min(126, all / P.kit.right.length) * s.zoom >= 43.9, m + ' 缩得手指按不准'); } else eq([s.plate, s.long, s.noteH], [true, true, r * 21.75 + 20], m);   // 窄屏的连线、排序放不下就少露几行、在里面滚
  assert.ok(s.top + s.noteH + 6 <= P.see() + s.push + 1, `${m} ${r} 行：底板到 ${s.top + s.noteH}，题在 ${P.see() + s.push}`);
  assert.ok(s.top >= P.d().f.headTop + 40, m + ' 不压返回那一行'); P.s.onTouch(); eq([P.d().st.push, P.d().st.msg], [0, ''], m);
})));
t('连线 390：三到六行都不铺底，整张让到字下面 20，底下不够就缩，最小 .7，手一碰回原位', () => [3, 4, 6].forEach((r) => { const P = page('match', BIG[2]); P.hint(z(Math.floor(P.w / 14.5) * (r - 1) + 4)); const s = P.d().st, a = P.d().area, n = P.kit.right.length, one = Math.floor(Math.min(126, (a.bottom - a.top) / n)); eq([s.plate, s.long], [false, false]); assert.ok(Math.abs(s.from + s.push - (s.top + r * 21.75 + 20)) <= 1.5, JSON.stringify(s)); assert.ok(s.zoom >= 0.7 && s.zoom <= 1 && (s.zoom === 0.7 || s.from + s.push + n * one * s.zoom <= 844 - 17), JSON.stringify(s)); P.s.onTouch(); eq(P.d().st.push, 0); }));
t('特别长：底板最高四成屏，整行收边，里面能滚', () => each((b, k, m) => { const P = page(k, b); P.hint(z(230)); const s = P.d().st; assert.ok(s.noteH <= b[1] * 0.4 && (s.noteH - 20) % 21.75 === 0, m); }));
t('分类：底板先往上盖题面，箱名一条不碰', () => BIG.forEach((b) => { const P = page('sorting', b); P.hint(z(Math.floor(P.w / 14.5) * 2 + 4)); const s = P.d().st; assert.ok(s.top < P.d().msgTop - 10 && s.push === 0 && s.top + s.noteH <= P.see(), JSON.stringify([b[0], s.top, s.noteH, s.push, P.see()])); }));
t('手正按着题：话来了题不动', () => { const P = page('match', BIG[0]); P.s.onBusy({ detail: { on: true } }); P.hint(z(80)); eq(P.d().st.push, 0); });
t('390 宽给题的那块地方和原型一样，窄屏才加', () => { const f = (w) => L.frame({ w, h: w === 390 ? 844 : 568, safe: 0 }, { contentTop: 90, actionTop: 50, actionRight: 100 }), top = (w, k) => L.area(f(w), 33, k).top - f(w).qTop - 33; eq(NOTE.map((k) => top(390, k)), [47, 24, 46, 50, 46, 51]); eq(NOTE.map((k) => top(320, k)), [60, 24, 56, 50, 56, 60]);
  const g = L.frame({ w: 390, h: 844, safe: 34 }, { contentTop: 103, actionTop: 51, actionRight: 100 }); eq([L.area(g, 33, 'match').bottom, L.area(g, 33, 'order').bottom, L.area(g, 33, 'image').peak], [812, 806, 112]); });   // 连线离屏底 32；选图推近到 112
t('连线：出一句话，整张让到话下面 20（原型的数）', () => { const f = L.frame({ w: 390, h: 844, safe: 34 }, { contentTop: 103, actionTop: 51, actionRight: 100 }); eq([L.note('没咬住', f, 32, 'match', 1, 5).push, L.note('没咬住', f, 32, 'match', 1, 4).push, L.note('没咬住', f, 32, 'spell', 1, 5).push], [5, 0, 0]); });
t('时间到：题板留在原处、压暗、不接手指；字在它上面，不碰它；剧情和句号整屏的不留', () => { BIG.forEach((b) => [...NOTE, 'story', 'choice-dot'].forEach((k) => {
  const m = k + ' ' + b[0], P = page(k, b, { kit: { limitSeconds: 1 } }), stay = NOTE.includes(k); eq(!!P.d().st.over, false, m); P.clk.go(1200); eq(P.d().st.read, true, m);
  eq([P.d().st.over, P.d().kind], [stay, k], m); if (stay) { const v = P.d().view; assert.ok(v.top + v.max <= Math.max(P.d().area.top, v.top + 56), m + ' 字压到题板'); assert.ok(v.max >= 56, m); }
})); const css = require('fs').readFileSync(__dirname + '/../../../' + SH + '/index.wxss', 'utf8'), i = css.indexOf('.qs.is-over .qs__kid{opacity:.28'); assert.ok(i > css.indexOf('.qs.is-read .qs__kid{opacity:0;pointer-events:none}') && i < css.indexOf('.qs.is-fly .qs__kid'), '压暗要盖过 is-read、让着 is-fly'); });
t('回复放得下：不能拖，也不渐隐', () => each((b, k, m) => { const P = page(k, b); P.right(z(10)); eq([P.d().st.read, !!P.d().view.more], [true, false], m); }, ['choice', 'order', 'match']));
t('回复放不下：收到整行，能拖，拖到底不再渐隐；宠物站按钮右边，不压按钮；回复和按钮之间空得下一条才说话', () => each((b, k, m) => {
  const P = page(k, b); P.right([z(150), z(120), z(90)].join('\n')); const v = P.d().view, f = P.d().f; eq(v.more, true, m);
  let y = 0, hit = false; P.d().reply.forEach((x) => { const c = lines(x.t, P.w, 16.5); for (let i = 1; i <= c; i += 1) if (Math.abs(y + i * 28 - v.max) < 0.01) hit = true; y += c * 28 + 9; }); assert.ok(hit, `${m} 高 ${v.max} 不是整行`); assert.ok(v.top + v.max <= f.goTop - 20, m);
  P.s.onRoll({ detail: { scrollTop: 0, scrollHeight: y - 9 } }); assert.ok(!P.d().view.end); P.s.onRoll({ detail: { scrollTop: y - 9 - v.max, scrollHeight: y - 9 } }); eq(P.d().view.end, true);
  const g = P.pet.filter((x) => x[0] === 'good').pop()[1]; eq([!!g.line, g.by], [f.goTop - v.top - v.max >= 45, 0.5], m); assert.ok(f.w - g.right - 150 * g.by >= f.w - v.right, `${m} 宠物左边 ${f.w - g.right - 150 * g.by}，按钮右边 ${f.w - v.right}`);
}, ['choice', 'order', 'match']));
t('安卓（没有底部安全区）：和网页一样高的屏按网页的比例，iPhone 和矮屏一个数都不变', () => {
  const { resolveMenuChrome } = require('../../../utils/nav-safe-area.js'), f = (w, h, bar, top, safe) => L.frame({ w, h, safe }, resolveMenuChrome({ windowWidth: w, statusBarHeight: bar }, { left: w - 94, top, bottom: top + 32 })), of = (x) => [x.qTop, x.wholeTop, x.readTop, x.goBottom, x.h - x.bottom, x.matchFoot];
  eq(of(f(390, 844, 47, 51, 34)), [122, 112, 112, 44, 38, 32]); eq(of(f(390, 867, 34, 40, 0)), [125, 115, 115, 44, 38, 32]); eq(of(f(407, 904, 36, 42, 0)), [131, 120, 120, 44, 38, 32]); eq(of(f(320, 693, 24, 28, 0)), [90, 82, 87, 20, 16, 16]);
});
t('句号、剧情自己写那句话：外壳不铺底也不推', () => { const f = L.frame({ w: 320, h: 693, safe: 0 }, { contentTop: 80, actionTop: 32, actionRight: 100 }); eq([L.note(z(80), f, 32, 'choice-dot'), L.note(z(80), f, 32, 'story')], [{}, {}]); });
console.log(n + ' 项全过');
