// 名字只写一处；那颗心按 n 的变化演；没开掷骰的主题一个字不变。
const test = require('node:test'), A = require('node:assert/strict'), fs = require('fs'), path = require('path');
const { world, NONE } = require('../../run-open/test/kit/mount.js'), { hpName, hpLine } = require('../../../core/hp.js'), { width } = require('../size.js'), { rowBox } = require('../../run-feel/engine/plan.js');
const DIR = path.join(__dirname, '..'), RUN = path.join(DIR, '../..'), X = path.join(RUN, '../..'), read = (f) => fs.readFileSync(path.join(X, f), 'utf8');
const put = (w, o) => w.mount(DIR, { n: 4, max: 5, ...o }), one = (m) => m.data.now[0];

test('名字：空着、服务器补的「生命」「生命值」都叫 HP，作者起过的照作者的', () => {
  for (const v of [undefined, null, '', '生命', '生命值', ' 生命值 ']) A.equal(hpName(null, v), 'HP');
  A.equal(hpName(null, '保温储备'), '保温储备'); A.equal(hpName({ hpName: '体温' }), '体温'); A.equal(hpName({}), 'HP'); A.equal(hpName({ hpName: '体温' }, '生命值'), 'HP');
  A.deepEqual(['{hp}归零', '没{hp}了。', '把{hp}撞满'].map((t) => hpLine(t)), ['HP 归零', '没 HP 了。', '把 HP 撞满']); A.equal(hpLine('没{hp}了。', '体温'), '没体温了。');
});
test('少了往下翻、多了往上翻，每变一次重新挂一次；一样的数不动', () => {
  const w = world(), m = put(w); A.deepEqual(one(m), { id: 1, did: '', n: 4, a: 4, b: 4 });
  m.set({ n: 3 }); A.deepEqual(one(m), { id: 2, did: 'lose', n: 3, a: 3, b: 4 }); m.set({ n: 2 }); A.equal(one(m).id, 3); m.set({ n: 2 }); A.equal(one(m).id, 3);
  m.set({ n: 4 }); A.deepEqual(one(m), { id: 4, did: 'gain', n: 4, a: 2, b: 4 }); m.set({ bump: 1 }); A.deepEqual(one(m), { id: 5, did: 'gain', n: 4, a: 4, b: 4 }); w.end();
});
test('心、星、闪电一个写法；换成另一样直接摆好，不演；数一样也换', () => {
  const w = world(), m = put(w, { k: 'luck', n: 2 }), a = m.data.pic; A.equal(m.data.word, '幸运'); m.set({ n: 3 }); A.equal(one(m).did, 'gain'); m.set({ k: 'hp' }); A.equal(one(m).did, ''); A.equal(m.data.word, 'HP'); A.notEqual(m.data.pic, a); m.set({ k: 'sta', n: 7 }); A.deepEqual([one(m).did, one(m).n, m.data.word], ['', 7, '体力']); w.end();
});
test('切后台停、回来接着；拆掉什么都不剩', () => { const w = world(), m = put(w); m.hide(); A.equal(m.data.away, true); m.show(); A.equal(m.data.away, false); m.detach(); A.deepEqual(w.left(), NONE); w.end(); });
test('四套各是各的材质，心整块填满；亮底换深的一份；裂口填背后的底色', () => {
  const w = world(), pics = ['stardust', 'paper', 'survival', 'cyber'].map((look) => put(w, { look }).data.pic); A.equal(new Set(pics).size, 4);
  A.notEqual(put(w, { bg: '#fff8ea', ink: '#14181a' }).data.pic, pics[0]); A.match(put(w, { bg: '#fff8ea' }).data.gap, /%23fff8ea/); A.equal(put(w, { ink: '#14181a' }).data.color, '#14181a'); A.match(put(w, { ink: '#14181a' }).data.gap, /%23ffffff/);
  for (const m of [put(w)]) A.doesNotMatch(m.data.gap + m.data.lit, /stroke/); w.end();
});
test('减弱动态：样式表里每条动画都关掉；平时的样子就是最后的样子', () => {
  const css = fs.readFileSync(path.join(DIR, 'index.wxss'), 'utf8'), on = [...css.matchAll(/^(\.hp__[^{]+?) \{[^}]*animation: hp-/gm)].map((m) => m[1]); A.equal(on.length, 11);
  on.forEach((s) => A.ok(css.includes(`.hp--reduced ${s} { animation: none; }`), s)); A.match(css, /\.hp__lit \{ opacity: 0/); A.match(css, /\.hp__gap \{ opacity: 0/);
});
test('动作不左右晃：没有 translateX，只有星会转、转完回正；胀缩都回到平时的大小', () => { const css = fs.readFileSync(path.join(DIR, 'index.wxss'), 'utf8'); A.doesNotMatch(css, /translateX/); A.equal((css.match(/@keyframes [^\n]*rotate/g) || []).length, 2); A.match(css, /hp-turn [^\n]*100% \{ transform: rotate\(0deg\)/); A.match(css, /hp-spin [^\n]*100% \{ transform: rotate\(0deg\)/); for (const [k, v] of [['beat', '1'], ['last', '1'], ['lose', '.59'], ['gain', '.59']]) A.match(css, new RegExp(`@keyframes hp-${k} .*100% \\{ transform: scale\\(${v}\\); \\} \\}`)); A.match(css, /\.hp__at \{[^}]*scale\(\.59\)/); });
test('摆在题上面：320 到 430 宽都不碰胶囊、不碰返回，名字再长也一样', () => {
  for (const W of [320, 390, 430]) for (const name of ['', '保温储备', '二十个字的名字也只露前面这几个字而已啊']) { const s = W / 390, b = rowBox('hp', { H: 844, right: (94 + 12) / s, top: 58 }, name, 5); A.ok((b.x + b.w) * s <= W - 106 + 0.01); A.ok(b.x * s > 52, `${W} ${name} ${b.x * s}`); }
  A.ok(width('HP', 5) < 110);
});
test('上限照服务器给的；作者的名字、题的底色传得到', () => {
  const w = world(), m = w.mount(path.join(RUN, 'components/run-feel'), { show: true, run: { caps: { hp: 8 } }, data: { hpName: '体温', bg: '#fff8ea', tint: '#14181a', event: { id: 1, type: 'lose', k: 'hp', from: 8, to: 7 } } });
  A.equal(m.data.say, '体温还剩 7'); const { max, name, n, bg, ink } = m.data.row; A.deepEqual([max, name, n, bg, ink], [8, '体温', 8, '#fff8ea', '#14181a']); w.T.run(400); A.equal(m.data.row.n, 7);
  m.set({ data: { event: { id: 2, type: 'gain', k: 'hp', from: 8, to: 8 } } }); w.T.run(3000); A.equal(m.data.bump, 1); m.detach(); w.end();
});
test('掷骰分包里给人看的字没有「生命」「一颗心」；归 run-stage 的写在 hp-patch.md', () => {
  const bad = [], walk = (d) => fs.readdirSync(d, { withFileTypes: true }).forEach((e) => { const f = path.join(d, e.name); if (e.isDirectory()) return /^(test|run-stage)$/.test(e.name) ? 0 : walk(f); if (!/\.(js|wxml)$/.test(f) || e.name === 'demo.js' || f.endsWith('core/hp.js')) return;
    fs.readFileSync(f, 'utf8').replace(/<!--[\s\S]*?-->|\/\*[\s\S]*?\*\//g, '').split('\n').forEach((l, i) => { if (/生命|颗心|没心了/.test(l.replace(/(^|\s)\/\/.*$/, '').replace('/^(生命值?)?$/', ''))) bad.push(path.relative(X, f) + ':' + (i + 1)); }); });
  walk(RUN); A.deepEqual(bad, []);
});
test('L2-062 只剩 1 颗心时周期为 1050ms，模板挂 is-last 且 calm 时不加速', () => {
  const w = world(), m = put(w, { k: 'hp', n: 1, max: 5, calm: false });
  A.equal(one(m).n, 1);
  const wxml = fs.readFileSync(path.join(DIR, 'index.wxml'), 'utf8');
  A.match(wxml, /k === 'hp' && item\.n === 1 && !calm \? 'is-last' : ''/);
  const css = fs.readFileSync(path.join(DIR, 'index.wxss'), 'utf8');
  A.match(css, /\.hp__beat\.is-last\s*\{\s*animation:\s*hp-last\s+1\.05s\s+ease-in-out\s+infinite;\s*\}/);
  w.end();
});
test('没开掷骰的主题一个字不变', () => {
  const gp = require(path.join(X, 'pages/play/utils/theme-gameplay.js')); A.equal(gp.labels({}).hp, '生命值'); A.equal(gp.labels({ hpName: '保温储备' }).hp, '保温储备');
  A.match(read('pages/play/utils/theme-trade.js'), /hpName = '生命值'/); A.match(read('pages/play/utils/play-topbar.js'), /names\.hp \|\| '生命'/); A.match(read('pages/playkit/components/proto-bag/index.js'), /n\.hp \|\| '生命值'/); A.match(read('pages/playkit/components/proto-sheets/build.js'), /s\.hpFull \? '生命值全满'/);
  A.doesNotMatch(read('pages/playkit/components/proto-sheets/build.js') + read('pages/play/utils/theme-gameplay.js'), /core\/hp/);
});
