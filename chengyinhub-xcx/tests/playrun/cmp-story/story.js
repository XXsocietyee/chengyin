'use strict';
// 对照用的三段剧情，两边同一份。字全部来自样例主题《最后一件失物》。
const OPEN = 'go';
const S = {
  go: { t: '还有十分钟', b: '搬东西的车就要到了。录音机还放在窗台上，你打算怎么办？', o: [['把门留着，灯也留着，等她自己来拿', 's1'], ['抱上录音机，给她送过河去', 's1']] },
  s1: { t: '写上名字', b: '它把纸条看了三遍，然后坐得端端正正。', o: [['在墨点旁边写上名字', 'e1'], ['蹲下来，问它想不想留下', 'e1']] },
  e1: { t: '结局 · 她自己来拿', b: '你没有锁门。门槛上趴着一个影子，替你听着脚步声。', o: [] },
};
/** 网页要的样子 */
const TREE = { k: 'story', q: '', ok: '', no: '', h: ['两句都可以写。'], a: OPEN, s: Object.fromEntries(Object.entries(S).map(([k, v]) => [k, { ...v, e: v.o.length ? 0 : 1 }])) };
/** 服务器一段一段给的样子 */
const STEPS = Object.fromEntries(Object.entries(S).map(([k, v]) => [k, { stepId: k, title: v.t, body: v.b, ended: !v.o.length, options: v.o.map(([t], i) => ({ id: k + i, t })), to: v.o.map((x) => x[1]) }]));
module.exports = { OPEN, TREE, STEPS };
