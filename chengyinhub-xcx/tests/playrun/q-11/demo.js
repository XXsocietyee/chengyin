'use strict';
// look.js 拍改前改后用（先跑 node tests/playrun/m5-0/gen.js，改以前那一份也要跑）。字都是《最后一件失物》的样例。
const { open } = require('../m5-0/stage.js');
const LONG = '门没有锁。录音机放在窗台上，带子走到头，又自己倒了回去。\n阿蓬趴在门槛上，替你听着脚步声。\n天快亮的时候，对岸亮起一盏灯。\n她提着箱子走下第一班船，站了很久，才抬手敲门。\n那句只录过一遍的话，终于有人听见了。\n她说：我以为带子没有送到。\n你说：送到了。\n两个人在门口站着，谁也没有先进去。\n阿蓬先进去了。\n簿子翻到最后一页。\n上面写着她的名字。\n阿禾。\n天亮了。\n门开着。\n灯也开着。';
const story = { at: [0], mount(env) { const P = open(env, { name: 'story', walk: true, kit: { title: '还有十分钟', body: '搬东西的车就要到了。', options: [{ id: 'o1', t: '敲门' }, { id: 'o2', t: '推门' }] } }); return P; } };
module.exports = { scenes: { storypet: story }, LONG };
