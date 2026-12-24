'use strict';
// 宠物气泡：四套材质只写在 skins/bubble.wxss；字看得清、底是实的、和后面分得开；没开掷骰的一处不变。不开浏览器。
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path');
const RUN = path.join(__dirname, '../../../pages/playrun'), C = path.join(RUN, 'components'), read = (f) => fs.readFileSync(path.join(RUN, f), 'utf8'), bare = (s) => s.replace(/\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->/g, '');
const { skin, contrast } = require(path.join(RUN, 'skins/index.js')), { DUEL, LAND } = require(path.join(C, 'run-ground/themes.js'));
const css = bare(read('skins/bubble.wxss')), LOOKS = Object.keys(DUEL), body = (sel) => { const m = new RegExp('(?:^|\\n)' + sel.replace(/\./g, '\\.') + ' \\{([^}]*)\\}').exec(css); assert.ok(m, sel); return m[1]; };
const rule = (look) => (look === 'stardust' ? body('.bub') : body('.bub') + ';' + body('.bub--' + look)), one = (s, k) => s.match(new RegExp(k + ':\\s*([^;]+)', 'g')).pop().split(/:\s*/)[1];
const hex = (v) => '#' + v.map((x) => Math.round(x).toString(16).padStart(2, '0')).join(''), num = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), over = (a, k, b) => num(b).map((x, i) => x + (a[i] - x) * k);
/* 底上会出现的每一种颜色：实底的两头，再把每一层半透明的盖上去 */
function plates(look) {
  const bg = rule(look).match(/background:\s*([^;]+)/g).pop(), solid = [...new Set(bg.match(/#[0-9a-f]{6}/g))], veil = [...bg.matchAll(/rgba\((\d+),(\d+),(\d+),([\d.]+)\)/g)].map((m) => [[+m[1], +m[2], +m[3]], +m[4]]);
  return solid.concat(solid.flatMap((s) => veil.map(([c, k]) => hex(over(c, k, s)))));
}
const behind = (look) => { const p = Object.keys(DUEL[look]); return p.flatMap((k) => [skin(look, k).bg, hex(DUEL[look][k].low)]).concat(LAND[look].sky, LAND[look].g1, LAND[look].g2); };

test('字、数字、玩家自己说的，和底的对比都不低于 4.5；底最下面一层是实的，所以后面多亮多暗都一样', () => {
  LOOKS.forEach((l) => {
    const r = rule(l), last = r.match(/background:\s*([^;]+)/g).pop().split('linear-gradient').pop(); assert.ok(!/rgba|transparent/.test(last), l + ' 底是透的');
    plates(l).forEach((p) => ['--bub-ink', '--bub-n'].forEach((k) => assert.ok(contrast(one(r, k), p) >= 4.5, `${l} ${k} 在 ${p} 上 ${contrast(one(r, k), p).toFixed(2)}`)));
    assert.ok(contrast(one(r, '--bub-mt'), one(r, '--bub-me')) >= 4.5, l + ' 玩家那边');
  });
});
test('和后面分得开：五种配色、实地的天和地，底或边至少一样有 2 倍以上的差', () => {
  LOOKS.forEach((l) => behind(l).forEach((b) => { const r = rule(l), k = Math.max(contrast(one(r, '--bub-rim'), b), contrast(one(r, '--bub-lo'), b)); assert.ok(k >= 2, `${l} 在 ${b} 前 ${k.toFixed(2)}`); }));
});
test('尖角和底同一个颜色：底的最后一段就是 --bub-lo', () => LOOKS.forEach((l) => { const r = rule(l), lo = one(r, '--bub-lo'); assert.match(r.match(/background:\s*([^;]+)/g).pop(), new RegExp(lo + ' calc\\(100% - 13px\\)\\)$')); }));
test('能点的有箭头、换了边；不能点的两样都没有；一排里挑的边画在里面', () => {
  assert.match(css, /\.bub--act::after \{ content/); assert.match(body('.bub--act'), /--bub-rim: var\(--bub-n\)/); assert.ok(!/\.bub::after|\.bub--(paper|survival|cyber)::after/.test(css)); assert.match(body('.bub--pick'), /border: 1\.5px solid var\(--bub-mr\)/);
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
test('只用 Skyline 认的写法；小图加起来不到 1.5 KB', () => {
  assert.ok(!/clip-path|blend-mode|mask|filter|position:\s*fixed|inset|border-image|currentColor/.test(css)); const n = css.match(/base64,[^"]+/g).join('').length; assert.ok(n < 1500, String(n));
});
test('一句话切成字和数字，拼回去一字不差', () => {
  const m = { exports: {} }; new Function('module', fs.readFileSync(path.join(C, 'run-pet/num.wxs'), 'utf8'))(m); const cut = m.exports.cut;
  assert.deepEqual(cut('掷到 12 就赢').map((x) => [x.t, x.n]), [['掷到 ', false], ['12', true], [' 就赢', false]]);
  ['', '没有数字', '7', '12比11', '第一行 3\n第二行 45！', null].forEach((s) => assert.equal(cut(s).map((x) => x.t).join(''), s || ''));
});
