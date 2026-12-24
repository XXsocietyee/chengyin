/* 新版 node 的 `node --test 目录/` 把目录当模块找 index.js；老版自己会挑 *.test.js，那时这里什么都不做 */
if (!/index\.js$/.test(require('node:process').argv[1] || '')) require('fs').readdirSync(__dirname).filter(f => /\.test\.js$/.test(f)).forEach(f => require('./' + f));
