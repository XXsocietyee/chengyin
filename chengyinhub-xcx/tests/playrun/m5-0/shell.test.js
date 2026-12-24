'use strict';
// node chengyinhub-xcx/tests/playrun/m5-0/shell.test.js
// 真的加载 q-shell 的 index.js / wxml，用占位题点着做完八种题：点的都是有名字的透明按钮，页面只收发 kit。
const assert = require('assert');
const { load } = require('./load.js');
const { world } = require('./wx.js');
const { KITS, clone, whole, run, check } = require('./kits.js');
const { stale } = require('./wire.js');
const eq = assert.deepStrictEqual; let n = 0; const t = (name, f) => { f(); n += 1; console.log('✓ ' + name); };
// 真题组件并进来以后，这份检查仍用占位题：查的是外壳，不是题
const SH = 'pages/playrun/components/q-shell';
const { PET } = require('../../../pages/playrun/components/q-shell/kinds.js'); Object.keys(PET).forEach((k) => delete PET[k]);   // 各题自己的时机不影响这里

function clock() { let now = 0, L = []; return { now: () => now, after(ms, fn) { const x = { at: now + Math.max(0, ms), fn }; L.push(x); return () => { L = L.filter((y) => y !== x); }; }, go(ms) { const end = now + ms; for (let g = 0; g < 9999; g++) { const x = L.filter((y) => y.at <= end).sort((a, b) => a.at - b.at)[0]; if (!x) break; L = L.filter((y) => y !== x); now = Math.max(now, x.at); x.fn(); } now = end; }, left: () => L.length }; }
/** 一页：故事页该做的事都在这里（见 HOOK.md） */
function page(name, opt) {
  const o = opt || {}, q = KITS[name], clk = clock(), pet = [], P = { clk, pet, got: [], st: { run: Object.assign(run(), o.run), stop: o.stop == null ? 3 : o.stop }, bad: 0, kit: Object.assign(clone(q.kit), o.kit), done: [], hints: [] };
  const env = world({ load: (d) => load(/\/q-(?!shell)[a-z]+$/.test(d) ? SH + '/ph' : /\/run-pet$/.test(d) ? SH + '/pet-ph' : d), before(i) { i._qsClock = clk; }, measure: (i, sel) => ({ left: 0, top: 0, width: 334, height: sel === '.qs__stem' ? 64 : sel === '.qs__words' ? 21 : 90 }) });
  P.env = env; const props = () => ({ show: true, look: o.look || q.look, pal: 'default', pet: o.pet || 'peng', run: o.step || o.run ? P.st.run : { stat: { hp: 5 } }, reduced: !!o.reduced, data: { kit: P.kit, stop: o.step ? P.st.stop : undefined, checkFail: P.bad, hintOn: true, hints: P.hints, from: [] } });
  const s = env.mount(SH, props(), { act: (e) => P.got.push(e.detail), done: (e) => P.done.push(e.detail), feel() {} });
  P.s = s; P.put = (x) => { Object.assign(o, x); s.setProps(props()); }; P.set = (kit) => { P.kit = kit; s.setProps(props()); };
  P.acts = () => P.got.filter((x) => x.type === 'kitaction').map((x) => x.payload);
  P.posts = () => P.got.filter((x) => ['hint', 'close', 'up', 'fallback', 'gone', 'keep', 'ink', 'read'].indexOf(x.type) < 0);
  P.judge = () => { const a = P.posts().pop(); if (a.type === 'check') { P.st = check(P.st, a.payload.payload, q.answer); s.setProps(props()); return; } P.set(name === 'story' ? { ...P.kit, version: 2, ended: true, title: '结局', body: '天亮了。', options: [] } : whole(name, P.kit, a.payload.detail)); };
  P.kid = () => s.selectComponent('.qs__kid'); P.row = (label) => env.tap(P.kid(), (x) => x.at['aria-label'] === label); P.see = (c) => env.find(s, (x) => (' ' + (x.at.class || '') + ' ').includes(' ' + c + ' ')).length;
  P.txt = (c) => env.find(s, (x) => (' ' + (x.at.class || '') + ' ').includes(' ' + c + ' ')).map((h) => env.text(h.n)).join('\n');
  const p = s.selectComponent('.qs__pet'); if (p) ['good', 'bad', 'gone'].forEach((m) => { p[m] = (a) => { pet.push([m, a]); return Promise.resolve(true); }; });
  return P;
}
const TAPS = {
  choice: ['她以为带子没送到'], 'choice-dot': ['带子里的那句话'], image: ['录音机'], spell: ['渡', '口'], hangman: ['渡', '口'],
  order: ['姑娘坐下来，按了录音', '船笛响了，她跑下船去', '座位空了，带子还在转', '有人捡起它，送到这儿'],
  match: ['屋里太安静了', '收音机', '夜里看不成书', '台灯', '信写好了，寄不出去', '邮票', '那句话只录过一遍', '录音带'],
  sorting: ['写着名字的课本', '找得到', '磨花了的硬币', '找不到', '绣着地址的手帕', '找得到', '单只的旧手套', '说不准'], story: ['把门留着，等她自己来拿'],
};
const walk = (k, step) => {
  const P = page(k, { step }); eq(P.s.data.phase, 'play'); assert.ok(P.s.data.area.bottom > P.s.data.area.top); let sent = 0;
  TAPS[k].forEach((x) => { P.row(x); while (P.posts().length > sent) { sent += 1; P.judge(); P.clk.go(1); } });
  eq(P.s.data.phase, 'right'); P.clk.go(800); eq(P.see('qs__go'), 1); assert.ok(P.txt('qs__r').length > 1); P.env.tap(P.s, 'qs__go'); eq(P.done.length, 1); eq(P.done[0].first, true); eq(P.done[0].kind, k === 'hangman' ? 'spell' : k);
  eq(P.acts().length, 1); P.clk.go(1000); eq(P.see('qs'), 0); eq(P.clk.left(), 0); P.set({ ...P.kit, version: 77 }); eq(P.see('qs'), 0); return P;
};
Object.keys(TAPS).forEach((k) => t('点着做完，整份交：' + k, () => walk(k, false)));
['spell', 'hangman', 'order', 'match', 'sorting'].forEach((k) => t('点着做完，逐项判：' + k, () => assert.ok(walk(k, true).posts().some((x) => x.type === 'check'))));
t('分类一裂开「提示」就收，交卷以后也不回来；成品图念得出分清几条', () => { const P = page('sorting'); P.s.onFeel({ detail: { name: 'right' } }); eq(P.s.data.won, true); P.s.onAnswer({ detail: { answer: { placement: KITS.sorting.answer.placement } } }); eq([P.s.data.st.read, P.s.data.won], [false, true]); assert.ok(require('fs').readFileSync(__dirname + '/../../../' + SH + '/index.wxml', 'utf8').includes("'答对 · 分清 ' + q.items.length + ' 条'")); });
t('逐项判错：服务器带来的那句话，演完就出来', () => { const P = page('order', { step: true }); TAPS.order.slice().reverse().forEach((x) => P.row(x)); P.st = check(P.st, P.posts().pop().payload.payload, KITS.order.answer); P.st.run.judges[P.st.stop].text = '中间接不上。'; P.put({}); P.s.onSettle({ detail: { seq: P.s.data.receipt.seq } }); P.clk.go(50); eq([P.txt('qs__say'), P.see('qs__say')], ['中间接不上。', 1]); });
t('整份补交没成，「继续」不出来，三个点亮着；成了就出来', () => { const P = page('order', { step: true }); TAPS.order.forEach((x) => P.row(x)); P.judge(); P.clk.go(800); eq([P.see('qs__go'), P.see('qs__late')], [0, 1]); P.set({ ...P.kit, failureSeq: 1 }); P.clk.go(1700); eq(P.acts().length, 2); eq(P.see('qs__retry'), 0); P.judge(); eq([P.see('qs__go'), P.see('qs__late')], [1, 0]); assert.ok(P.txt('qs__r').includes('她下船太急')); });
t('圆形句号换色：胶囊跟着换，关掉换回来', () => { const c = []; global.wx.setNavigationBarColor = (o) => c.push(o.frontColor); const P = page('choice-dot'); eq([P.see('is-bare'), P.see('qs__m')], [1, 0]); eq(P.s.data.area.top, 112);   /* 原型标题的顶 */ P.s.onTone({ detail: { dark: false, ms: 300, ink: '#123456' } }); eq(P.s.data.ink, '#123456'); P.s.onTone({ detail: { dark: true, ms: 200, bg: '', ink: '#ffffff' } }); eq([P.s.data.ink, P.see('is-clear')], ['', 0]); P.s.setProps({ show: false }); P.clk.go(300); eq(c, ['#000000', '#ffffff', '#ffffff']); });
t('等过 0.4 秒才显出在等；断网出「再交一次」，点了逐字节一样', () => {
  const P = page('choice'); P.row('她早就忘了这件事'); P.clk.go(300); eq(P.see('qs__wait'), 0); P.clk.go(150); eq(P.see('qs__wait'), 1); P.set({ ...P.kit, failureSeq: 1 }); eq([P.see('qs__retry'), P.see('qs__wait')], [1, 0]); P.env.tap(P.s, 'qs__retry'); const a = P.acts(); eq(a.length, 2); eq(JSON.stringify(a[0]), JSON.stringify(a[1])); eq(P.see('qs__retry'), 0);
});
t('错：先演完再说那句话，宠物探头；手一碰话就收', () => {
  const P = page('order'); TAPS.order.slice().reverse().forEach((x) => P.row(x)); P.judge(); eq(P.txt('qs__say'), ''); P.clk.go(700); eq(P.txt('qs__say'), KITS.order.no); P.s.onSettle({ detail: { seq: 1, box: { top: 200, h: 80, n: 4 } } }); P.clk.go(600); eq(P.pet.map((x) => x[0]), ['bad']); eq([P.pet[0][1].nth, P.pet[0][1].hp, P.pet[0][1].hint], [1, 5, false]); P.s.onTouch(); eq(P.txt('qs__say'), '');
});
t('竹简自己把那句话写在坏掉的那一项上：外壳不再写一遍，读屏照说，提示照出', () => { const P = page('choice'); P.row('她早就忘了这件事'); P.judge(); P.clk.go(700); eq([P.txt('qs__say'), P.txt('qs__live')], ['', KITS.choice.no]); P.hints = ['有人问过。']; P.put({}); eq(P.txt('qs__say'), '有人问过。'); });
t('宠物：第二次错问要不要提示；只剩一颗心换一句；没心了不来；答对站位；换谁都不写死名字', () => {
  const miss = (P) => { P.row('她早就忘了这件事'); P.judge(); P.clk.go(1500); };
  let P = page('choice'); miss(P); miss(P); eq(P.pet[1][1].hint, true); P.s.onPetAct({ detail: { type: 'pet.hint' } }); eq(P.got.filter((x) => x.type === 'hint').length, 1);
  P = page('choice', { run: { stat: { hp: 1 } } }); miss(P); eq(P.pet[0][1].line, '只剩一颗心了，慢慢来。'); P = page('choice', { run: { stat: { hp: 0 } } }); miss(P); eq(P.pet.length, 0);
  ['peng', 'douya', 'gudu', 'mashu', 'mian'].forEach((pet) => { const Q = page('choice', { pet }); Q.row('她以为带子没送到'); Q.judge(); Q.clk.go(1600); const g = Q.pet.find((x) => x[0] === 'good')[1]; eq(g.first, true); assert.ok(g.by >= 0.5 && g.by <= 0.92); assert.ok(!/阿蓬/.test(JSON.stringify(g))); });
});
t('宠物：站位和时机听各题自己的 pet.js', () => { const cue = require('../../../pages/playrun/components/q-shell/cue.js'), c = { bad: ['甲'], wait: { ok: 1.8, ok2: 0.8, bad: 1.75 }, spot: (a, b) => ({ right: b.n, bottom: 2, by: 0.9, tight: b.tight }) }, o = { nth: 1, hp: 3, area: {}, box: { n: 7 }, pet: 'mian' }; eq(cue.bad(c, o), { nth: 1, hp: 3, hint: false, wait: 0, right: 7, bottom: 2, by: 0.9, tight: undefined, line: '甲' }); eq(cue.bad(c, { ...o, box: { tight: true } }).line, ''); eq([cue.delay(c), cue.delay(c, true), cue.delay({})], [1710, 0, 480]);
  const st = { by: 0.9, right: 4, bottom: 96 }, hop = { once: true, ms: 100, frames: [[0.2, 1.2, 0.6, 0]] }, g = (x, first) => cue.good({ ok: ['甲'], ok2: ['乙'], ...x }, { pet: 'mian', first, stand: st });
  eq([g(c, true).at, g(c, false).at, g({}, true).at], [1800, 800, 640]);   // 一答对就动身，到 wait.ok 才说话、跳
  eq([g({ hop }, true).frames, g({ hop }, false).frames], [{ ms: 100, list: hop.frames }, undefined]);
  const tug = { x: [0, 9, 1], turn: 0.5, ms: 200, delay: 400 }; eq([cue.bad({ ...c, tug }, o).tug, cue.bad({ ...c, tug }, { ...o, hp: 1 }).tug, cue.bad({ ...c, tug }, { ...o, nth: 2, hintOn: true }).tug], [tug, undefined, undefined]); });
t('最后一行不剩一个字；不够一行、夹着英文数字的不动', () => {
  const L = require('../../../pages/playrun/components/q-shell/layout.js'), z = (n) => '字'.repeat(n);
  eq(L.tail(`${z(16)}字？`, 334, 20), `${z(15)}\n字字？`); eq(L.tail(`${z(16)}字字？`, 334, 20), `${z(16)}字字？`); eq(L.tail(z(16), 334, 20), z(16)); eq(L.tail(`${z(20)}A`, 334, 20), `${z(20)}A`); eq(L.tail(z(33), 334, 20), `${z(31)}\n字字`);
});
t('提示：发 hint，页面把字放进来就显示', () => { const P = page('choice'); P.env.tap(P.s, 'qs__hint'); eq(P.got.map((x) => x.type).filter((x) => x !== 'up'), ['hint']); P.hints = ['没有人告诉过她后来的事。']; P.put({}); eq(P.txt('qs__say'), '没有人告诉过她后来的事。'); });
t('返回发 close；页面收走就全放掉', () => { const P = page('choice'); P.env.tap(P.s, 'qs__back'); eq(P.posts().length, 0); eq(P.got.filter((x) => x.type !== 'up')[0].type, 'close'); P.s.setProps({ show: false }); P.clk.go(300); eq(P.got.pop().type, 'gone'); eq(P.see('qs'), 0); eq(P.clk.left(), 0); P.s.setProps({ show: true }); eq([P.see('qs'), P.s.data.phase], [1, 'play']); });
t('五秒没动调 demo，手按着不调', () => { const P = page('choice'), k = P.kid(); let d = 0; k.demo = () => { d += 1; }; P.clk.go(100); eq(d, 1); P.clk.go(1000); d = 0; P.s.onTouch(); P.clk.go(4900); eq(d, 0); P.clk.go(300); eq(d, 1); eq(P.acts().length, 0); P.s.onBusy({ detail: { on: true } }); P.clk.go(9000); eq(d, 1); P.s.onBusy({ detail: { on: false } }); P.clk.go(5200); eq(d, 2); });
t('圆形句号碰过以后再等 3.4 秒示范，不是 3.8 秒；自己演完一次隔 5.2 秒', () => { const P = page('choice-dot'), k = P.kid(), at = []; k.demo = () => { at.push(P.clk.now()); }; P.clk.go(1000); P.s.onTouch(); const t0 = P.clk.now(); P.clk.go(9000); assert.ok(Math.abs(at[0] - t0 - 3400) <= 70 && Math.abs(at[1] - at[0] - 5200) <= 140, at.map((x) => x - t0).join()); });
t('分类：碰一下没划，2.4 秒再示范（照网页）；划过一条以后停手五秒才示范', () => { const P = page('sorting'), k = P.kid(), at = []; k.demo = () => { at.push(P.clk.now()); }; P.clk.go(1000); P.s.onTouch(); let t0 = P.clk.now(); P.clk.go(2600); assert.ok(at.length === 1 && Math.abs(at[0] - t0 - 2400) <= 70, JSON.stringify([t0, at])); at.length = 0; P.s.onStep({ detail: { n: 1, total: 4 } }); t0 = P.clk.now(); P.clk.go(5200); assert.ok(at.length === 1 && Math.abs(at[0] - t0 - 5000) <= 70, JSON.stringify([t0, at])); });
t('宠物站到「继续」右边时，话在按钮上面、回复下面，不压按钮；放不下就不说', () => {
  const lay = require('../../../pages/playrun/components/q-shell/layout.js'), { layout } = require('../../../pages/playrun/components/run-pet/bubble.js'), f = { w: 390, h: 844, goTop: 748, goBottom: 44, side: 28 };
  [660, 690, 702].forEach((end) => { const s = lay.stand(f, end); eq([s.low, s.mute], [true, false]); const b = layout('这回咬紧了。', { x: 350, y: 844 - s.bottom, tall: 103.3 * s.by, W: 390, H: 844, place: 'low', act: 'cheer' }), bot = 844 - b.bottom, top = bot - b.h; assert.ok(bot <= f.goTop - 2 && top >= end + 6, [end, top, bot].join(' ')); });
  eq(lay.stand(f, 710).mute, true); eq(lay.stand(f, 560).low, false);
  // 尖角在右下：平时正对头顶；欢呼举手（手比头高一截）时停在手的左边。320 到 430 宽、最长的一句都不出屏、不碰按钮
  [320, 390, 430].forEach((W) => ['嗯，就是它。', '一次就全认对了！'].forEach((t) => { const x = W - 50, tall = 51.65, y = 804, at = (act) => layout(t, { x, y, tall, W, H: 844, place: 'low', act }), a = at('talk'), b = at('cheer');
    assert.ok(a.left + a.w > x && a.left + a.w < x + tall * 0.25, [W, a.left + a.w, x].join(' ')); assert.ok(b.left + b.w <= x - tall * 0.52 && b.left + b.w > x - tall * 0.8, [W, b.left + b.w, x].join(' ')); [a, b].forEach((q) => { assert.ok(q.left >= 12 && 844 - q.bottom <= 748 - 2); eq([q.tail, q.lines.length], ['r', 1]); }); }));
});
t('掉心等题演出「错」：服务器先说也不抖；题一演就抖，同一刻报给故事页；排序等捋到底；题一直不演 1.5 秒后自己抖', () => {
  const st = (hp) => ({ enabled: true, stat: { hp } }), go = (kind) => { const P = page(kind, { run: st(3) }); P.felt = []; P.s.fireFeel = (n) => { if (n === 'wrong') P.felt.push(n); }; P.clk.go(1000); TAPS[kind].forEach((x) => { if (!P.posts().length) P.row(x); }); eq(P.s._m.view().ph, 'judging'); P.st.run = st(2); P.put({}); P.clk.go(400); eq(P.s.data.jolt, ''); eq(P.s.data.dim, ''); return P; };
  const A = go('match'); A.s.onFeel({ detail: { name: 'wrong' } }); assert.ok(A.s.data.jolt); eq(A.felt, ['wrong']); A.clk.go(1200); A.s.data.jolt = 'x'; A.clk.go(2000); eq(A.s.data.jolt, 'x');   // 只抖一次
  const B = go('order'); B.s.onFeel({ detail: { name: 'wrong' } }); B.clk.go(2000); eq(B.s.data.jolt, ''); eq(B.felt, []); B.s.onStep({ detail: { n: 4, total: 4 } }); assert.ok(B.s.data.jolt); eq(B.felt, ['wrong']);
  const C = go('match'); C.clk.go(1000); eq(C.s.data.jolt, ''); C.clk.go(200); assert.ok(C.s.data.jolt);
  const D = page('match', { run: st(3) }); D.clk.go(1000); D.st.run = st(2); D.put({}); assert.ok(D.s.data.jolt);   // 不是答题掉的，当场抖
});
t('掉心：心飞到题面上碎开的那一段题面暗下去，碎到六成亮回来；没开掷骰、减弱动态不暗', () => {
  const st = (hp, on) => ({ enabled: on, stat: { hp } }), P = page('order', { run: st(3, true) }); P.clk.go(500); const d = () => P.s.data.dim; eq(d(), ''); P.put({ run: 1 }); P.st.run = st(2, true); P.put({}); P.clk.go(560); eq(d(), ''); P.clk.go(60); eq(d(), 'is-dim'); P.clk.go(640); eq(d(), 'is-dim'); P.clk.go(260); eq(d(), 'is-lit'); P.clk.go(300); eq(d(), '');
  [[{ run: st(3, false) }, st(2, false)], [{ run: st(3, true), reduced: true }, st(2, true)]].forEach(([o, to]) => { const Q = page('order', o); Q.clk.go(500); Q.st.run = to; Q.put({}); for (let i = 0; i < 20; i++) { Q.clk.go(100); eq(Q.s.data.dim, ''); eq(Q.s.data.jolt, ''); } }); });
t('掉一颗心：整屏抖 300 毫秒就停，减弱动态不抖', () => {
  const st = (hp) => ({ enabled: true, stat: { hp } }), P = page('order', { run: st(3) }), d = () => P.s.data.jolt; P.clk.go(500); eq(d(), '');
  P.st.run = st(2); P.put({}); P.clk.go(1); eq(d().slice(0, 14), 'translate(-8px'); P.clk.go(40); eq(d().slice(0, 15), 'translate(6.8px'); P.clk.go(140); eq(d().slice(0, 5), 'none;'); P.clk.go(130); eq(d(), ''); });
t('没有字飞进来的，题面和「提示」晚一拍才显，好让它淡进来；分类过一轮「提示」一下就回来', () => { const P = page('choice'); eq(P.s.data.entering, true); P.clk.go(20); eq(P.s.data.entering, false); const Q = page('sorting'); Q.clk.go(20); eq(Q.s.data.wonce, false); Q.s.onFeel({ detail: { name: 'right' } }); eq([Q.s.data.won, Q.s.data.wonce], [true, true]); });
t('重进答对过的题：叫题组件直接摆成完成的样子', () => { const P = page('choice', { kit: { passed: true, attempts: 1, feedback: KITS.choice.ok } }); P.clk.go(50); eq(P.s.data.phase, 'right'); P.clk.go(1600); eq(P.see('qs__go'), 1); });
t('连开连关 30 次不留定时器', () => { const P = page('choice'); for (let i = 0; i < 30; i++) { P.s.setProps({ show: false }); P.s.setProps({ show: true }); } P.s.setProps({ show: false }); P.clk.go(300); eq(P.clk.left(), 0); });
t('同值重复给不多 setData', () => { const P = page('choice'); P.clk.go(20); const a = P.env.sets; for (let i = 0; i < 5; i++) P.set({ ...P.kit, version: 100 + i }); eq(P.env.sets - a, 0); });
t('有名字、够大：能点的都有读屏的话', () => { const P = page('choice'); P.env.find(P.s, (x) => Object.keys(x.on || {}).includes('tap')).forEach((h) => assert.ok(h.n.at['aria-label'] || P.env.text(h.n), JSON.stringify(h.n.at))); });
t('接线是新的（题组件推上来以后要跑 wire.js）', () => eq(stale(), []));
t('截图用的源码副本是新的', () => assert.ok(require('./gen.js').fresh(), '要跑 gen.js'));
t('源码里没有写死的宠物名', () => { const fs = require('fs'), path = require('path'), d = path.resolve(__dirname, '../../../', SH); fs.readdirSync(d).filter((f) => /\.(js|wxml|wxss)$/.test(f) && f !== 'demo.js').forEach((f) => assert.ok(!/阿蓬|豆芽|咕嘟|麻薯|绵绵/.test(fs.readFileSync(path.join(d, f), 'utf8')), f)); });
t('题出来了报一声 up，只报一次；一直没出来报 fallback', () => {
  const P = page('choice'), of = (k) => P.got.filter((x) => x.type === k).length; P.clk.go(1500); eq([of('up'), of('fallback')], [1, 0]); P.clk.go(5000); eq([of('up'), of('fallback')], [1, 0]);
  P.got.length = 0; P.put({}); P.s.setProps({ show: false }); P.s.selectComponent = () => null; P.s.setProps({ show: true }); P.clk.go(2000); eq([of('up'), of('fallback')], [0, 0]); P.clk.go(2500); eq([of('up'), of('fallback')], [0, 1]);
});
t('题组件说画布起不来：报 fallback', () => {
  const P = page('order'); P.clk.go(1500); P.s.onDead(); eq(P.got.filter((x) => x.type === 'fallback').length, 1);
});
console.log(n + ' 项全过'); process.exit(0);
