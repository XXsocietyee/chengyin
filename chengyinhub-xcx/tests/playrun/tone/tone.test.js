'use strict';
// node chengyinhub-xcx/tests/playrun/tone/tone.test.js
// 末世：开了掷骰用网页的橙，没开用故事页原来的主色，一局里不出现两种。星尘、城市开不开都一样；纸本只有蓝不一样：开了照网页换成浅的牛皮纸，没开的照故事页原来的（skins/row.js）。
const assert = require('assert'), fs = require('fs'), path = require('path'), eq = assert.deepStrictEqual;
const P = path.resolve(__dirname, '../../../pages/playrun'), { skin, skinVars } = require(P + '/skins/index.js'), { colors } = require(P + '/components/q-kit/colors.js'), { pack } = require(P + '/components/q-kit/pack.js');
let n = 0; const t = (name, f) => { f(); n += 1; console.log('✓ ' + name); };
const LOOK = ['stardust', 'paper', 'survival', 'cyber'], PAL = ['default', 'white', 'blue', 'red', 'yellow'], TILE = { true: '#d9480f', false: '#ff6b1a' };
const S = (l, p, d) => { const s = pack(colors(l, p, d), l, 2); return { pal: s.pal, bl: s.bl, hot: s.hot }; }, all = (l, p, d) => (JSON.stringify([skinVars(l, p, d), colors(l, p, d), S(l, p, d)])).toLowerCase();
const lum = (h) => { const v = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)); return v[0] * 0.2126 + v[1] * 0.7152 + v[2] * 0.0722; }, ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

t('星尘、纸本、城市：开不开掷骰，颜色逐个一样，纸本蓝除外', () => ['stardust', 'paper', 'cyber'].forEach((l) => PAL.forEach((p) => { if (l + p === 'paperblue') return; eq(all(l, p, false).replace(/"calm":\w+,?/, ''), all(l, p, true).replace(/"calm":\w+,?/, ''), l + p); })));
t('纸本蓝：开了是网页那张牛皮纸，没开的还是原来的', () => [[true, '#d2b286', '#8e2a1e'], [false, '#b08c62', '#521811']].forEach(([d, bg, acc]) => { const c = colors('paper', 'blue', d); eq([c.bg.toLowerCase(), c.acc.toLowerCase()], [bg, acc]); }));
t('末世：五种配色，两种局各用各的主色，另一种一个都没有', () => PAL.forEach((p) => {
  const on = skin('survival', p, true).acc.toLowerCase(), off = skin('survival', p, false).acc.toLowerCase(), lt = skin('survival', p).light;
  assert.ok(all('survival', p, true).includes(on), p); assert.ok(all('survival', p, false).includes(off), p);
  if (on !== off) { assert.ok(!all('survival', p, true).includes(off), p + ' 开了还有 ' + off); assert.ok(!all('survival', p, false).includes(on), p + ' 没开还有 ' + on); }
  assert.ok(!all('survival', p, false).includes(TILE[lt]), p + ' 没开还有喷漆橙'); assert.ok(S('survival', p, true).pal.join().toLowerCase().includes(TILE[lt]), p);
}));
t('不传就是掷骰的：和以前一个样', () => LOOK.forEach((l) => PAL.forEach((p) => eq(colors(l, p), colors(l, p, true)))));
t('句号题色块上的字看得清（不低于 4.5）', () => PAL.forEach((p) => S('survival', p, false).bl.filter((x) => /^#[0-9a-f]{6}$/i.test(x[1])).forEach(([b, f], i) => { if (i === 1 || i === 5) assert.ok(ratio(b, f) >= 4.5, `${p} ${b} ${f} ${ratio(b, f).toFixed(2)}`); })));
t('用到主色的地方都认这个开关；外壳只在一处判断', () => {
  const C = P + '/components', js = (d) => fs.readdirSync(d, { withFileTypes: true }).reduce((r, e) => r.concat(e.isDirectory() ? (['test', 'ph', 'pet-ph'].includes(e.name) ? [] : js(d + '/' + e.name)) : /\.js$/.test(e.name) && e.name !== 'demo.js' ? [d + '/' + e.name] : []), []);
  fs.readdirSync(C).filter((d) => /^q-/.test(d)).forEach((d) => js(C + '/' + d).forEach((f) => { const s = fs.readFileSync(f, 'utf8'); if (!/\bC\.acc\b|pack\(colors/.test(s)) return; (s.match(/\bcolors\([^()]*\)/g) || []).filter((x) => !/^colors\(look, pal, dice\)$/.test(x)).forEach((x) => assert.ok(/dice/.test(x) || /order|strips/.test(f), `${path.relative(C, f)} ${x} 没传 dice`)); }));
  const x = fs.readFileSync(C + '/q-shell/index.wxml', 'utf8'); ['q-image', 'q-match', 'q-dot', 'q-story'].forEach((k) => assert.ok(new RegExp(`<${k} [^>]*dice="{{dice}}"`).test(x), k));
  eq((fs.readFileSync(C + '/q-shell/index.js', 'utf8').match(/run\.enabled/g) || []).length, 1);
});
console.log(n + ' 项全过');
