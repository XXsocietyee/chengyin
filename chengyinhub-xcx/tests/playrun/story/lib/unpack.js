'use strict';
/* 夹具都带 .txt 后缀存着，免得仓库的门禁把它们当成真组件；用之前去掉后缀展开到 out/ 下面 */
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
/* 变成一个小仓库：起点里只有 pages/play，其余都算新加的，和真仓库的情形一样 */
function init(d) { const g = (...a) => execFileSync('git', ['-C', d, '-c', 'user.name=t', '-c', 'user.email=t@example.invalid', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null', ...a], { stdio: 'ignore' }); fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(path.join(d, 'base.txt'), ''); g('init', '-q'); g('add', 'base.txt'); if (fs.existsSync(path.join(d, 'chengyinhub-xcx/pages/play'))) g('add', 'chengyinhub-xcx/pages/play'); g('commit', '-qm', 'base'); return d; }
function unpack(to) { const from = path.join(__dirname, '../fixtures/good'); fs.rmSync(to, { recursive: true, force: true }); (function go(d) { fs.readdirSync(path.join(from, d), { withFileTypes: true }).forEach((e) => { const r = path.join(d, e.name); if (e.isDirectory()) return go(r); const f = path.join(to, r.replace(/\.txt$/, '')); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.copyFileSync(path.join(from, r), f); }); })(''); return to; }
module.exports = { unpack, init };
