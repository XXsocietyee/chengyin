'use strict';
// 真外壳里的几屏，look.js 量和拍用（先跑 node tests/playrun/m5-0/gen.js，改以前那一份也要跑）。字是自己编的。
const { open } = require('../m5-0/stage.js');
const opt = (a) => a.map((t, i) => ({ id: `o${i + 1}`, t }));
const mount = (o) => ({ at: [0], mount(env) { const P = open(env, o); env.root.P = P; return P; } });
const slots = (w, b) => Array.from(w).map((c, i) => ({ i, kind: b.includes(i) ? 'BLANK' : 'PREFILLED', ch: b.includes(i) ? '' : c }));
const story = (a) => mount({ name: 'story', walk: true, kit: { title: '雨还没停', body: '屋里只剩一盏灯，你站在门边。', options: opt(a) } });
module.exports = { scenes: {
  long: story(['把门边那把旧伞撑开，走进雨里，去对岸找点灯的人', '留在屋里，把十七封没寄出的信按日期重新排一遍吧']),
  short: story(['敲门', '推门']),
  short3: story(['敲门', '推门', '等一等']),
  spell: mount({ name: 'spell', walk: true }),
  spell8: mount({ name: 'spell', walk: true, kit: { type: 'hangman', inputMode: 'pool', title: '登记簿封皮上写着什么？', slots: slots('失物招领处', [1, 3, 4]), pool: ['物', '领', '处', '牌', '人', '头', '山', '口'], letterPool: null } }),
  choice: mount({ name: 'choice', walk: true }),
} };
