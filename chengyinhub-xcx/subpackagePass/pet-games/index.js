/* 小游戏的登记处。每个玩法一个文件，写法和 view 里每一项的意思见 README.md */
const G = {};
[require('./turn.js'), require('./code.js'), require('./strike.js'), require('./catch.js'), require('./hide.js'), require('./toss.js'), require('./hop.js'), require('./pose.js'), require('./fit.js'), require('./light.js'), require('./watch.js'), require('./dice.js'), require('./d20.js'), require('./ask.js')].forEach(g => { G[g.id] = g; });
const has = id => !!G[id], get = id => G[id] || null, list = () => Object.keys(G);
/* 这一段能不能玩：有代号；玩法自己说不行（例如 ask 没有传句子）也不出入口 */
const can = leg => { const g = leg && G[leg.play]; return !!(g && (!g.can || g.can(leg))); };
const { bind } = require('./_kit.js');
module.exports = { bind, has, get, list, can };
