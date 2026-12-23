'use strict';
/* 验收自己的一份假数据：照任务书写的形状，不靠各组件的 demo.js。只用样例主题《最后一件失物》。 */
const LOOKS = ['stardust', 'paper', 'survival', 'cyber'], PALS = ['default', 'red', 'yellow', 'blue', 'white'];
const SIZES = [[320, 568], [360, 640], [375, 667], [390, 844], [430, 932]];
const PETS = [['peng', '阿蓬'], ['douya', '豆芽'], ['gudu', '咕嘟'], ['mashu', '麻薯'], ['mian', '绵绵']];
const NAMES = ['story-pic', 'story-echo', 'story-side', 'story-ending', 'run-card', 'story-die'];
const ID = { 'story-pic': 'm7-a', 'story-echo': 'm7-b', 'story-side': 'm7-b', 'story-ending': 'm7-c', 'run-card': 'm7-d', 'story-die': 'm7-e' };
const IMG = 'https://img.test/';
const said = (text) => ({ text });
const SAID = said('把门留着，等她自己来拿'), SAID40 = said('抱上录音机，绕三公里的桥，趁天还没亮，给她送过河去，顺便告诉她带子一直都在这里');
/* 骰子按 contract/dice-run 的样子给全；开局没有加成，n 就是 total；另外两颗 n 比 total 小 2 */
const die = (kind, total, need, ok, lucky) => ({ kind, n: kind === 'start' ? total : Math.max(1, Math.min(19, total - 2)), total, need, ok, crit: false, lucky: !!lucky, luck: 2, bonus: [], canReroll: false, rerolled: false, final: true });
const NM = '阿蓬', put = (l, n) => l.map((t) => t.replace(/\{pet\}/g, n || NM));   // 宠物名服务器已经换好
const D3 = [die('start', 12, 11, true), die('mid', 20, 16, true), die('end', 21, 22, false)];
const WHOLE = ['七点五十，有人推门进来，头发还是湿的，手里攥着一张十一年前的船票。', '她看了一眼录音机，先蹲下去，摸了摸{pet}的脑袋，很久没有说话。', '后来那间屋子改成了早餐铺，窗台上一直留着一台没有签的录音机。', '每天七点五十，有人在里面说一句：「听得见。」', '登记簿的最后一行，是她自己签的名。'];
const REGRET = ['八点，车来了，她还没到，对岸的灯一直没有再亮起来。', '你把录音机放在门口的台阶上，底下压着登记簿，翻在她那一页。', '车开出去很远，{pet}还趴在后窗上看，尾巴一动也不动。', '簿子上那一行还空着，风把纸角翻过来，又翻过去。', '你补上了那张签：「阿禾的，不急。」'];
const SECRET = { whole: '圆满版暗号甲乙丙', regret: '遗憾版暗号丁戊己' };
const TAKE = '收下最后一张签';
const ACTIONS = [{ type: 'share', text: '生成分享卡' }, { type: 'again', text: '再走一条线' }, { type: 'record', text: '看这一趟的记录' }];

const props = (o) => Object.assign({ show: true, look: 'stardust', pal: 'default', run: null, reduced: false, pet: 'peng', petName: '阿蓬', data: null }, o);
const pic = (o) => Object.assign({ id: 'c1', src: IMG + 'counter.jpg', alt: '柜台上的录音机', seen: false, h: 220 }, o);
const echo = (o, n) => Object.assign({ station: '天亮以前', kind: 'said', img: '', answer: '', said: [{ text: SAID.text, after: put(['你没有锁门。{pet}趴在门槛上，替你听着脚步声。'], n) }] }, o);
const side = (o, n) => Object.assign({ title: '纸条上的规矩', lines: ['纸条是上一任看店的人留的，写给接班的人。', '「有三样东西，不用等人来领，你自己留着。」'], gift: put(['你在登记簿上添了一行：{pet}，已领走。'], n)[0], state: 'idle', said: null, way: null }, o);
const way = (kind, title) => ({ title: '', lines: [], gift: '', state: 'idle', said: null, way: { kind, k: '第二章', title } });
const ending = (version, o, n) => Object.assign({ said: SAID40, name: '她自己来拿', lines: put(version === 'regret' ? REGRET : WHOLE, n), version, die: version ? die('end', version === 'whole' ? 23 : 14, 22, version === 'whole') : null, take: TAKE }, o);
const card = (o) => Object.assign({ title: '最后一件失物', place: '白塔渡口', date: '2026.12.23', endingName: '她自己来拿', serial: '失物 2101', photo: IMG + 'counter.jpg', said: SAID, sideSaid: said('在墨点旁边写上名字'), closing: '登记簿的最后一行，是她自己签的名。', dice: D3, actions: ACTIONS, pet: { id: 'peng', name: '阿蓬', img: IMG + 'pet-peng.png', mood: 'cheer' } }, o);
const dot = (o, n) => Object.assign({ kind: 'mid', text: put(['架子顶上轻轻响了一声，有张纸条飘下来，落在{pet}头上'], n)[0], state: 'idle', die: null, miss: '一阵风从门缝里进来，纸条飘进了柜子底下。' }, o);
/* 每个组件分到多少字节（任务书 12-23 更新） */
const KB = { 'story-pic': 8, 'story-echo': 26, 'story-side': 9, 'story-die': 7, 'story-ending': 12, 'run-card': 18 };
module.exports = { KB, LOOKS, PALS, SIZES, PETS, NAMES, ID, IMG, SAID, SAID40, D3, WHOLE, REGRET, SECRET, TAKE, ACTIONS, die, said, props, pic, echo, side, way, ending, card, dot };
