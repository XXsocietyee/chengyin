'use strict';
// run-feel/engine/plan.js 给出去的每一样都有人用（组件或测试）。node chengyinhub-xcx/tests/playrun/feel/plan.test.js
const { test } = require('node:test'), A = require('node:assert/strict'), fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../../pages/playrun'), FILE = path.join(ROOT, 'components/run-feel/engine/plan.js');
const all = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? all(path.join(d, e.name)) : /\.js$/.test(e.name) ? [path.join(d, e.name)] : []));
test('plan.js 没有没人用的导出', () => {
  const text = all(ROOT).concat(all(path.resolve(__dirname, '..'))).filter((f) => f !== FILE && f !== __filename && /plan\.js/.test(fs.readFileSync(f, 'utf8'))).map((f) => fs.readFileSync(f, 'utf8')).join('\n');
  const own = fs.readFileSync(FILE, 'utf8');   // 自己里面除了定义和导出还用到的，也算有人用
  A.deepEqual(Object.keys(require(FILE)).filter((k) => own.split(new RegExp(`\\b${k}\\b`)).length <= 3 && !new RegExp(`\\b${k}\\b`).test(text)), []);
});
