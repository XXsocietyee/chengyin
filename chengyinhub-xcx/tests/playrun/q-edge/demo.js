'use strict';
// 真外壳里的剧情题、选字题，shots.js 拍改前改后用（先跑 node tests/playrun/m5-0/gen.js，改以前那一份也要跑）。
const { open } = require('../m5-0/stage.js');
const opt = (a) => a.map((t, i) => ({ id: `o${i + 1}`, t }));
const mount = (o) => ({ at: [0], mount(env) { const P = open(env, o); env.root.P = P; return P; } });
const slots = (w, b) => Array.from(w).map((c, i) => ({ i, kind: b.includes(i) ? 'BLANK' : 'PREFILLED', ch: b.includes(i) ? '' : c }));
module.exports = { scenes: {
  story: mount({ name: 'story', walk: true, kit: { title: '门关着', body: '里面有人说话，声音很轻。你站在台阶上，手已经抬起来了。', options: opt(['敲门', '推门']) } }),
  storylong: mount({ name: 'story', walk: true }),
  spell: mount({ name: 'spell', walk: true }),
  spell5: mount({ name: 'spell', walk: true, kit: { type: 'hangman', inputMode: 'pool', title: '登记簿封皮上写着什么？', slots: slots('失物招领处', [1, 3, 4]), pool: ['物', '领', '处', '牌', '人', '头', '山', '口'], letterPool: null } }),
} };
