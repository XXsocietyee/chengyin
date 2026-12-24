'use strict';
// 真外壳里：选字填满没擦的示范、句号题停稳的样子。film.js 用（先跑 node tests/playrun/m5-0/gen.js）。
const { open } = require('../m5-0/stage.js');
const M = require('../m5-0/kits.js');

const TEXT = ['窗边的灯', '半张船票', '带子里的那句话', '登记簿', '绣着地址的手帕', '修表的人'];
const mount = (o, go) => ({ at: [0], mount(env) { const P = open(env, o); env.root.P = P; if (go) go(P); return P; } });
const scenes = {
  spell: mount({ name: 'spell', walk: true }),
  // 三个空：封皮上补字
  spell3: mount({ name: 'spell', walk: true, kit: { type: 'hangman', inputMode: 'pool', title: '登记簿封皮上写着什么？', slots: Array.from('失物招领处').map((c, i) => ({ i, kind: [1, 3, 4].includes(i) ? 'BLANK' : 'PREFILLED', ch: [1, 3, 4].includes(i) ? '' : c })), pool: ['物', '领', '处', '牌', '人', '头'], letterPool: null } }),
};
[3, 4, 5, 6].forEach((n) => { scenes[`dot${n}`] = mount({ name: 'choice-dot', kit: { options: TEXT.slice(0, n).map((t, i) => ({ id: `o${i + 1}`, t })) } }); });
// 竹简三行字；星尘、末世同一道题是句号
['choice', 'choice-dot'].forEach((name) => { scenes[`three-${name}`] = mount({ name, walk: true, kit: { title: '她为什么一直没来拿？', options: ['她早就忘了这件事', '她找不到这间屋子', '她以为带子没送到'].map((t, i) => ({ id: `o${i + 1}`, t })) } }); });
module.exports = { scenes, M };
