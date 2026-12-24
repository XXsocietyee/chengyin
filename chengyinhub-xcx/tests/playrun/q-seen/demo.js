'use strict';
// 真外壳里的几屏，look.js 拍改前改后用（先跑 node tests/playrun/m5-0/gen.js，改以前那一份也要跑）。字都是《最后一件失物》的样例。
const { open } = require('../m5-0/stage.js');
const PICS = require('../m5-4/pics.json');
const opt = (a) => a.map((t, i) => ({ id: `o${i + 1}`, t })), id = (p, a) => a.map((label, i) => ({ id: p + (i + 1), label }));
const mount = (o) => ({ at: [0], mount(env) { const P = open(env, o); env.root.P = P; return P; } });
const story = (a, body) => mount({ name: 'story', walk: true, kit: { title: '门关着', body: body || '里面有人说话，声音很轻。', options: opt(a) } });
const sorting = (bins, items) => mount({ name: 'sorting', walk: true, answer: { cats: ['b1', 'b2'], placement: Object.fromEntries(items.map((t, i) => [`i${i + 1}`, i % 2 ? 'b2' : 'b1'])) }, kit: { bins: id('b', bins), items: id('i', items) } });
const order = (items) => mount({ name: 'order', walk: true, kit: { items: id('a', items) } });
const match = (l, r) => mount({ name: 'match', walk: true, kit: { left: id('l', l), right: id('r', r) } });
// 照片：真的样例图。没取到的给一个永远不回来的地址
const P4 = (Array.isArray(PICS) ? PICS : Object.values(PICS)).slice(0, 4), NAMES = ['钟', '收音机', '录音机', '明信片'];
// 横的、竖的换着来
const pic = (i, w, h) => { const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = w; c.height = h; const g = x.createLinearGradient(0, 0, w, h); g.addColorStop(0, ['#b9845a', '#6f93a8', '#8fa06b', '#a87a9a'][i]); g.addColorStop(1, '#2b2a33'); x.fillStyle = g; x.fillRect(0, 0, w, h); x.fillStyle = '#f0e6d0'; x.beginPath(); x.arc(w * 0.5, h * 0.5, Math.min(w, h) * 0.28, 0, 7); x.fill(); return c.toDataURL('image/jpeg'); };
const shapes = (L) => ({ at: [0], mount(env) { const P = open(env, { name: 'image', walk: true, kit: { options: opt(NAMES.slice(0, L.length)).map((o, i) => ({ ...o, img: pic(i, L[i][0], L[i][1]), alt: o.t })) } }); env.root.P = P; return P; } });
const image = (n, lost) => mount({ name: 'image', walk: true, kit: { options: opt(NAMES.slice(0, n)).map((o, i) => ({ ...o, img: lost && lost.includes(i) ? `https://never.test/${i}.jpg` : P4[i], alt: o.t })) } });
module.exports = { scenes: {
  story2: story(['敲门', '推门']), story3: story(['敲门', '推门', '先找钥匙']), story8: story(['把信封塞进门缝里', '坐早班车去对岸']),
  storylong: story(['把门留着，等她自己来拿', '抱上录音机，给她送过河去']),
  sort4: sorting(['找得到', '找不到'], ['钥匙', '伞', '帽子', '早班车票']),
  sortlong: sorting(['写着名字能找到主人', '什么记号也没有的东西'], ['写着名字的课本', '磨花了的硬币', '绣着地址的手帕', '单只的旧手套']),
  sort8: sorting(['找得到', '找不到'], ['写着名字的课本', '磨花了的硬币', '绣着地址的手帕', '单只的旧手套', '早班车票', '没有寄出去的信封', '发卡', '一把很旧的黑雨伞']),
  order3: order(['车票', '伞', '帽子']), order4: order(['拿出钥匙', '推门', '戴上帽子', '坐早班车']),
  orderlong: order(['姑娘坐下来，按了录音', '船笛响了，她跑下船去', '座位空了，带子还在转', '有人捡起它，送到这儿']),
  order8: order(['第一班船靠岸，她提着箱子走下来', '姑娘坐下来，按了录音', '船笛响了，她跑下船去', '座位空了，带子还在转', '有人捡起它，送到这儿', '看店的人把它登记进簿子', '簿子翻到最后一页', '她回来了']),
  match3: match(['下雨', '锁门', '寄信'], ['伞', '钥匙', '信封']), match35: match(['下雨', '锁门', '寄信'], ['伞', '钥匙', '信封', '发卡', '帽子']),
  matchlong: mount({ name: 'match', walk: true }),
  imagewide: shapes([[800, 600], [800, 600], [800, 600]]), imagemix: shapes([[800, 600], [600, 800], [800, 600], [600, 800]]),
  image2: image(2), image3: image(3), image4: image(4), imagelost: image(3, [1]), imagewait: image(3, [0, 1, 2]),
} };
