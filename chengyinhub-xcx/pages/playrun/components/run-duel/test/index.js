/* 新版 node 的 `node --test test/` 只认目录里的 index.js，由它带起全部测试。落点那四份各开一个进程，和别的一起跑，不然太久 */
const { spawn } = require('child_process'), test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path'), process = require('process'), env = Object.assign({}, process.env); delete env.NODE_TEST_CONTEXT;
const all = fs.readdirSync(__dirname).filter(f => /\.test\.js$/.test(f)), kid = spawn(process.execPath, ['--test', ...all.filter(f => /^land/.test(f)).map(f => path.join(__dirname, f))], { env }); let out = ''; kid.stdout.on('data', d => { out += d; });
const over = new Promise(r => kid.on('close', r)); all.filter(f => !/^land/.test(f)).forEach(f => require('./' + f));
test('落点四份', async () => { const code = await over; assert.equal(code, 0, out.split('\n').filter(l => /not ok|error|晚|重掷/.test(l)).slice(0, 12).join('\n')); assert.match(out, /# pass 8/); });
