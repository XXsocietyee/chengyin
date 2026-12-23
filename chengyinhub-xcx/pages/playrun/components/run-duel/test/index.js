/* 新版 node 的 `node --test test/` 只认目录里的 index.js，由它带起全部测试。落点那四份各开一个进程一起跑，不然太久 */
const { spawnSync } = require('child_process'), test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path'), env = Object.assign({}, process.env); delete env.NODE_TEST_CONTEXT;
const all = fs.readdirSync(__dirname).filter(f => /\.test\.js$/.test(f)); all.filter(f => !/^land/.test(f)).forEach(f => require('./' + f));
test('落点四份', () => { const r = spawnSync(process.execPath, ['--test', ...all.filter(f => /^land/.test(f)).map(f => path.join(__dirname, f))], { env, encoding: 'utf8' }); assert.equal(r.status, 0, r.stdout.split('\n').filter(l => /not ok|error|晚|重掷/.test(l)).slice(0, 12).join('\n')); });
