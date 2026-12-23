// 四套主题 × 五种配色，字和它底下的颜色差多少。大字 ≥ 3，正文 ≥ 4.5。单独跑会列表：node contrast.test.js
const test = require('node:test'), A = require('node:assert');
const G = require('./kit/ground.js'), { skin, veilOf } = require('../engine/tone.js'), { LOOKS, PALS } = require('../../../core/look.js');
const rgb = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
const lum = c => { const q = c.map(v => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * q[0] + 0.7152 * q[1] + 0.0722 * q[2]; };
const con = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const over = (g, v) => v ? g.map((c, i) => c + (v[i] - c) * v[3]) : g;
const rows = [];
for (const look of LOOKS) for (const pal of PALS) {
  const k = Object.assign({}, skin(look, pal), { veil: veilOf(look, pal) }), ink = rgb(k.ink), g = G[look][pal].map(rgb), worst = v => Math.min(...g.map(c => con(ink, over(c, v))));
  rows.push({ look, pal, 大字: worst(null), 数字: worst(k.veil), 小字: worst(k.veil), 按钮: con(rgb(k.bg), ink), 纸条: con(rgb('#241a10'), rgb('#fbf4e2')) });
}
test('二十套配色都看得清', () => rows.forEach(r => { A.ok(r.大字 >= 3, `${r.look}/${r.pal} 大字 ${r.大字}`); A.ok(r.数字 >= 3); A.ok(r.小字 >= 4.5, `${r.look}/${r.pal} 小字 ${r.小字}`); A.ok(r.按钮 >= 4.5, `${r.look}/${r.pal} 按钮 ${r.按钮}`); A.ok(r.纸条 >= 4.5); }));
if (require.main === module) { console.log('| 主题 | 配色 | 开场大字 | 分点数字和名字 | 按钮 | 纸条 |\n|---|---|---|---|---|---|'); rows.forEach(r => console.log(`| ${r.look} | ${r.pal} | ${[r.大字, r.小字, r.按钮, r.纸条].map(v => v.toFixed(1)).join(' | ')} |`)); }
