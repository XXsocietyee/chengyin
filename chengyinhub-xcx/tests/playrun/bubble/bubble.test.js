'use strict';
// 宠物气泡：四套颜色只写在 skins/bubble.wxss；字看得清、底是实的、和后面分得开；没开掷骰的一处不变。不开浏览器。
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path');
const RUN = path.join(__dirname, '../../../pages/playrun'), C = path.join(RUN, 'components'), read = (f) => fs.readFileSync(path.join(RUN, f), 'utf8'), bare = (s) => s.replace(/\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->/g, '');
const { contrast } = require(path.join(RUN, 'skins/index.js')), { DUEL } = require(path.join(C, 'run-ground/themes.js'));
const css = bare(read('skins/bubble.wxss')), LOOKS = Object.keys(DUEL), body = (sel) => { const m = new RegExp('(?:^|\\n)' + sel.replace(/\./g, '\\.') + ' \\{([^}]*)\\}').exec(css); assert.ok(m, sel); return m[1]; };
const rule = (look) => (look === 'stardust' ? body('.bub') : body('.bub') + ';' + body('.bub--' + look)), one = (s, k) => s.match(new RegExp(k + ':\\s*([^;]+)', 'g')).pop().split(/:\s*/)[1];
const hex = (v) => '#' + v.map((x) => Math.round(x).toString(16).padStart(2, '0')).join(''), num = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), over = (a, k, b) => num(b).map((x, i) => x + (a[i] - x) * k);
test('底是一整块颜色（尖角同色）；宠物说的、玩家说的、可以说的话，字和底的对比都不低于 4.5', () => {
  assert.match(body('.bub'), /background: var\(--bub-lo\)/); assert.match(body('.bub__tip'), /background: var\(--bub-lo\)/);
  LOOKS.forEach((l) => {
    const r = rule(l), ink = (k) => { const v = one(r, k); return v.startsWith('var(') ? v.match(/#[0-9a-f]{6}/)[0] : v; };
    [['--bub-ink', '--bub-lo'], ['--bub-n', '--bub-lo'], ['--bub-mt', '--bub-me'], ['--bub-pt', '--bub-pk']].forEach(([f, g]) => assert.ok(contrast(ink(f), one(r, g)) >= 4.5, `${l} ${f} ${contrast(ink(f), one(r, g)).toFixed(2)}`));
    assert.notEqual(one(r, '--bub-pk'), one(r, '--bub-me'), l + ' 可以说的话和说过的不同色');
  });
});
test('没有描边、发光、小图；能点的只多一个小箭头', () => {
  const dice = css.split('\n').filter((l) => !/bub--plain/.test(l)).join('\n');
  assert.ok(!/box-shadow|border(-(right|bottom))?(-width)?:\s*[1-9a-z]|::before|base64|gradient|--bub-(tube|mr|w:)/.test(dice.replace(/\.bub--act::after[^\n]*/, '')));
  assert.match(css, /\.bub--act::after \{ content/); assert.ok(!/\.bub--act \{/.test(dice));
  const tap = (f) => assert.match(read(f), /\{\{tap \? 'bub--act' : ''\}\}/, f); tap('components/run-ground/index.wxml'); tap('components/run-pet/index.wxml');
});
test('没开掷骰：答题里的宠物和那句线索照旧白底', () => {
  assert.match(body('.bub--plain'), /--bub-ink: #111;.*background: #fff/); const q = read('components/q-shell/index.wxml');
  assert.match(q, /<run-pet [^>]*plain="\{\{!dice\}\}"/); assert.match(q, /qs__tip bub bub--\{\{dice \? look : 'plain'\}\}/); assert.match(read('components/run-pet/index.wxml'), /bub--\{\{plain \? 'plain' : look\}\}/);
});
test('材质只有一处：组件里宠物说话的那几条不写底色和字色，都引了 bubble.wxss', () => {
  const T = { 'run-ground': 'rg__say|rg__tip', 'run-pet': 'rp__say|rp__knob', 'run-ball': 'rb__bub|rb__tip', 'run-duel': 'dz__bub|dz__say|dz__tip', 'q-shell': 'qs__tip', 'run-pet-mode': 'rm__msg|rm__ask' };
  Object.keys(T).forEach((d) => { const s = bare(read(`components/${d}/index.wxss`)); assert.match(s, /@import "\.\.\/\.\.\/skins\/bubble\.wxss"/, d); for (const [, sel, b] of s.replace(/@import[^;]*;/g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)) if (new RegExp(`\\.(${T[d]})\\b(?!.*is-fin)`).test(sel)) assert.ok(!/(^|[;\s])(background|color|box-shadow|text-decoration)\s*:/.test(b), `${d} ${sel.trim()}`); });
  assert.ok(!/#fff|#111/.test(bare(read('skins/base.wxss')).match(/\.pr-bub[^}]*\}/g).join('')));
});
test('只用 Skyline 认的写法', () => {
  assert.ok(!/clip-path|blend-mode|mask|filter|position:\s*fixed|inset|border-image|currentColor/.test(css));
});
test('一句话切成字和数字，拼回去一字不差', () => {
  const m = { exports: {} }; new Function('module', fs.readFileSync(path.join(C, 'run-pet/num.wxs'), 'utf8'))(m); const cut = m.exports.cut;
  assert.deepEqual(cut('掷到 12 就赢').map((x) => [x.t, x.n]), [['掷到 ', false], ['12', true], [' 就赢', false]]);
  ['', '没有数字', '7', '12比11', '第一行 3\n第二行 45！', null].forEach((s) => assert.equal(cut(s).map((x) => x.t).join(''), s || ''));
});
