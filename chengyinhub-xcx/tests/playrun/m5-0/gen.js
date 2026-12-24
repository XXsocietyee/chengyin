#!/usr/bin/env node
'use strict';
// 把外壳和它用到的组件的 wxml / wxss 收成 src.gen.js，demo.js 在浏览器里要用：node tests/playrun/m5-0/gen.js
const fs = require('fs'), path = require('path');
const XCX = path.resolve(__dirname, '../../..'), OUT = path.join(__dirname, 'src.gen.js'), SH = 'pages/playrun/components/q-shell';
const css = (f) => fs.readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\/|@import\s+["']([^"']+)["'];/g, (all, p) => (p ? css(path.join(path.dirname(f), p)) : all));   // 注释里写的 @import 是用法说明，不算
function make(top = SH, from = '../../../', said = 'm5-0/gen.js') {
  const o = {}, eat = (dir) => {
    if (o[dir]) return; const f = path.join(XCX, dir), using = {}, r = (n) => fs.readFileSync(path.join(f, n), 'utf8'); o[dir] = { wxml: r('index.wxml'), wxss: css(path.join(f, 'index.wxss')), wxs: Object.fromEntries([...r('index.wxml').matchAll(/<wxs [^>]*src="([^"]+)"/g)].map((m) => [m[1], r(m[1])])), using };
    const u = JSON.parse(r('index.json')).usingComponents || {}; Object.keys(u).forEach((k) => { using[k] = path.relative(XCX, u[k][0] === '/' ? path.join(XCX, u[k]) : path.join(f, u[k])).replace(/\/index$/, ''); eat(using[k]); });
  };
  eat(top); const dirs = Object.keys(o);
  return "'use strict';\n// 自动生成，别手改：node chengyinhub-xcx/tests/playrun/" + said + "\n" + dirs.map((d) => `exports[${JSON.stringify(d)}] = ${JSON.stringify(o[d])};`).join('\n') + '\nexports.js = {\n' + dirs.map((d) => `  ${JSON.stringify(d)}: () => require('${from}${d}/index.js'),`).join('\n') + '\n};\n';
}
if (require.main === module) { fs.writeFileSync(OUT, make()); console.log('写好 src.gen.js'); }
module.exports = { make, fresh: () => fs.existsSync(OUT) && fs.readFileSync(OUT, 'utf8') === make() };
