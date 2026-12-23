/* 新版 node 的 `node --test test/` 只认目录里的 index.js，由它带起全部测试 */
require('fs').readdirSync(__dirname).filter(f => /\.test\.js$/.test(f)).forEach(f => require('./' + f));
