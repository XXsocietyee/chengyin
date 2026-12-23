'use strict';
// 自测和截图用的指认：人和话都是自己编的。段的样子照服务端回包，kit 由故事页真的那份 pickPlayKit 产出
const { pickPlayKit } = require('../../../pages/play/utils/playkit-view.js');
const PEOPLE = [
  ['p1', '周管理员', '夜里值班的人，仓库的三把钥匙都挂在他腰上。那天他说自己九点就睡下了，可窗台上的茶到十一点还是热的，杯底压着半张撕开的船票。', '我没有出过这间屋子。'],
  ['p2', '小满', '修钟表的学徒，左手食指总缠着一圈胶布。她来借过两次梯子，都说是去够高处的挂钟，还回来的时候梯脚上沾着码头那边才有的红泥。', '梯子我第二天就还了。'],
  ['p3', '老贺', '最后一班船的船工，耳朵不太好，说话声音很大。他记得每一位乘客坐在哪里，唯独说不上来那只箱子是谁提下船的，只说提的人走得很急。', '我只听见有人在喊。'],
  ['p4', '阿蓉', '对岸面馆的老板娘，每晚收摊以后从后门倒水。她说那天看见仓库的灯亮了又灭，灭了又亮，一共三回，第三回亮的时候门口站着两个人。', '灯亮了三回，我数过。'],
  ['p5', '邮差', '一个月来两趟。', ''],
  ['p6', '船长', '那天没有上船。', ''],
];
const INTRO = '箱子是在十点到十一点之间不见的。那段时间里进过仓库的人都在这儿了，每个人都说了话，可是有一个人的话和东西对不上。';
const URL = (id) => `https://sample.test/${id}.svg`;
/** 服务端 view.accusation、qa 段、线索 */
function view(n, o = {}) {
  return {
    accusation: { enabled: true, suspects: PEOPLE.slice(0, n).map(([id, name, identity, t], i) => ({ id, name, identity, avatar: (o.bad || []).includes(i) ? 'media-asset:12' : URL(id), testimony: t ? [{ key: 'k' + i, text: t }] : [] })), introScreens: [{ body: INTRO }], corkboardImage: { img: URL('board'), alt: '仓库的平面图' }, result: o.result, screen: o.screen, slots: o.slots, teamVote: o.teamVote },
    clues: [{ id: 1, name: '半张船票', sources: [{ blocks: [{ text: '压在茶杯底下，日期就是那天。' }] }] }, { id: 2, name: '红泥', sources: [{ blocks: [{ text: '梯子脚上的，干了，一碰就掉。', images: [URL('mud')] }] }] }],
  };
}
const WIN = '他把钥匙放在桌上，一把一把排好。\n「茶是给她留的。」他说，「船票也是。」', LOSE = '天亮了，人一个一个走出门去。\n箱子始终没有找到。', NO = '她还梯子的时候，箱子还在。';
/** 判到哪一步：'' 还没交 | wrong | pending | solved | early | failed */
function make(n, st, o = {}) {
  const R = { wrong: { verdict: 'WRONG', canRetry: true }, solved: { verdict: 'CORRECT', terminal: true }, early: { verdict: 'CORRECT', early: true, terminal: true }, failed: { verdict: 'FAILED', terminal: true } }[st];
  const over = ['solved', 'early', 'failed'].includes(st), v = view(n, { ...o, result: R, screen: { solved: WIN, early: WIN, failed: LOSE }[st] });
  const qa = { enabled: true, mode: 'PICK', title: '箱子是谁拿走的？', options: v.accusation.suspects.map((s) => ({ id: s.id, label: s.name })), attempts: st ? 1 : 0, finished: over || st === 'pending', passed: ['solved', 'early', 'pending'].includes(st), lastFeedback: st === 'wrong' ? NO : '', lastOptionId: st ? o.pick || 'p2' : '' };
  return pickPlayKit({ ...v, nodeId: 7, sessionId: 's1', version: o.version || 1, status: st === 'failed' ? 'FAILED' : over ? 'COMPLETED' : 'ACTIVE', playKit: { qa } });
}
module.exports = { make, view, PEOPLE, INTRO, WIN, LOSE, NO, URL };
