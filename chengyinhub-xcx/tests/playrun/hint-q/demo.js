'use strict';
// 真外壳里的几屏，look.js 用（先跑 node tests/playrun/m5-0/gen.js，改以前那一份也要跑）。字都是《最后一件失物》的样例。
const { open } = require('../m5-0/stage.js');
const PICS = require('../m5-4/pics.json');
const opt = (a) => a.map((t, i) => ({ id: `o${i + 1}`, t })), id = (p, a) => a.map((label, i) => ({ id: p + (i + 1), label }));
const mount = (o) => ({ at: [0], mount(env) { const P = open(env, typeof o === 'function' ? o(env) : o); env.root.P = P; return P; } });
// 选择：星尘、末世是圆点，纸本、城市是竹简
const pick = (labels, more) => mount((env) => ({ name: /stardust|survival/.test(env.look) ? 'choice-dot' : 'choice', walk: true, kit: { title: '她为什么一直没来拿？', options: opt(labels), ...more } }));
const P4 = (Array.isArray(PICS) ? PICS : Object.values(PICS)).slice(0, 4), NAMES = ['钟', '收音机', '录音机', '明信片'];
const image = (n, more) => mount({ name: 'image', walk: true, kit: { title: '是哪一件？', options: opt(NAMES.slice(0, n)).map((o, i) => ({ ...o, img: P4[i], alt: o.t })), ...more } });
const spell = (word, holes, pool) => mount({ name: 'spell', walk: true, answer: word, kit: { type: 'hangman', inputMode: 'pool', title: '捡到的地方？', slots: Array.from(word).map((c, i) => ({ i, kind: holes.includes(i) ? 'BLANK' : 'PREFILLED', ch: holes.includes(i) ? '' : c })), pool, letterPool: null } });
const order = (items) => mount({ name: 'order', walk: true, answer: items.map((_, i) => `a${i + 1}`), kit: { prompt: '先后是什么？', items: id('a', items) } });
const match = (l, r) => mount({ name: 'match', walk: true, kit: { prompt: '各丢了什么？', left: id('l', l), right: id('r', r) } });
const sorting = (items) => mount({ name: 'sorting', walk: true, answer: { cats: ['b1', 'b2'], placement: Object.fromEntries(items.map((t, i) => [`i${i + 1}`, i % 2 ? 'b2' : 'b1'])) }, kit: { prompt: '还找得到主人吗？', bins: id('b', ['找得到', '找不到']), items: id('i', items) } });
const story = (a) => mount({ name: 'story', walk: true, kit: { title: '门关着', body: '里面有人说话，声音很轻。', options: opt(a) } });
const MULTI = { multi: true, judge: true, answerIds: [], lastOptionIds: [] };
const { stubs } = require('../spell-2/stubs.js');
// 服务器给了残笔的那种（线上就是这种），错字接不上
const torn = mount({ name: 'spell', walk: true, answer: '渡口', kit: stubs({ type: 'hangman', inputMode: 'pool', title: '捡到的地方？', slots: [0, 1].map((i) => ({ i, kind: 'BLANK', ch: '' })), pool: ['渡', '口', '山', '头'], letterPool: null }, '渡口') });
module.exports = { scenes: { spell2w: torn,
  pick2: pick(['忘了', '迷路了']), pick4: pick(['她早就忘了这件事', '她找不到这间屋子', '她以为带子没送到', '她已经不住那儿了']),
  multi2: pick(['车票', '手套'], MULTI), multi4: pick(['那盘录音带', '一只旧手套', '半张末班船票', '登记簿'], MULTI),
  image2: image(2), image4: image(4), images2: image(2, MULTI),
  spell2: spell('渡口', [0, 1], ['渡', '口', '山', '头']), spell3: spell('老渡口', [1, 2], ['渡', '口', '山', '头']), spell5: spell('失物招领处', [1, 3, 4], ['物', '领', '处', '牌', '人', '头']),
  order3: order(['车票', '伞', '帽子']), order2: order(['推门', '敲门']), match2: match(['下雨', '锁门'], ['伞', '钥匙']), match4: match(['屋里太安静了', '夜里看不成书', '信写好了，寄不出去', '那句话只录过一遍'], ['收音机', '台灯', '邮票', '录音带']),
  sort2: sorting(['钥匙', '伞']), sort4: sorting(['钥匙', '伞', '帽子', '早班车票']), story2: story(['敲门', '推门']),
} };
