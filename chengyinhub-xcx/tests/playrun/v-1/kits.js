'use strict';
// 多选和证据表的题。样例主题《最后一件失物》，字段和 playkit-view.js 产出的一样。judge() 照服务器的判法（AdvancedActionJudgement）。
const QA = { type: 'qa', mode: 'pick', sessionId: 's1', nodeId: 'n1', version: 1, attempts: 0, passed: false, finished: false, judge: true, multi: false, reveal: false, answerId: '', answerIds: [], lastOptionId: '', lastOptionIds: [], table: null, rules: [], lastRule: 0, feedback: '', failureSeq: 0, mistakeCooldownSec: 0 };
const opt = (a) => a.map((t, i) => ({ id: 'o' + (i + 1), t }));
const T = { columns: ['来的人', '哪天', '说丢了什么'], rows: [['守桥人', '周一', '一只手套'], ['卖花的', '周三', '半张船票'], ['画家', '周四', '一把伞'], ['阿禾', '周六', '一盘录音带'], ['送信的', '周日', '一枚邮票']].map((cells, i) => ({ id: 'r' + (i + 1), cells })) };
const KITS = {
  multi: { kit: { ...QA, multi: true, title: '这几件里，哪些真的是她落下的？', options: opt(['那盘录音带', '一只旧手套', '半张末班船票', '登记簿']) }, key: ['o1', 'o3'], right: [0, 2], wrong: [0, 1], ok: '带子和船票，都压在同一个座位底下。', no: '有一样不是她的。' },
  pics: { kit: { ...QA, multi: true, title: '哪几件，还能发出声音？', options: opt(['钟', '收音机', '录音机', '明信片']).map((o, i) => ({ ...o, alt: o.t, img: 'https://sample.test/' + ['clock', 'radio', 'tape-a', 'postcard'][i] + '.jpg' })) }, key: ['o2', 'o3'], right: [1, 2], wrong: [0, 2], ok: '拧到最响，它们说的是同一句话。', no: '有一件早就停了。' },
  table: { kit: { ...QA, title: '簿子上哪一行，写的是她？', table: T, rules: [{ k: '①', t: '周一闭馆，没人来过' }, { k: '②', t: '她坐的是周六的末班船' }, { k: '③', t: '她丢的东西会出声' }], options: T.rows.map((r) => ({ id: r.id, t: r.cells[0] })) }, key: 'r4', bad: { r1: 1, r2: 2, r3: 2, r5: 3 }, right: 3, wrong: 1, ok: '周六，一盘录音带。\n名字写得很轻：阿禾。', no: '那天没有船。' },
};
// 同一道题的单选，只为和多选并排看像不像一家
KITS.one = { ...KITS.multi, kit: { ...KITS.multi.kit, multi: false }, key: 'o1', right: [0, 0] };
KITS.onepic = { ...KITS.pics, kit: { ...KITS.pics.kit, multi: false }, key: 'o2', right: [1] };
// 最长：后端 QaEvidenceTableSupport 的上限 5 列 12 行、列名 12 字、格子 24 字、规则 6 条各 30 字；多选 4 项
const S = '那天夜里最后一班船靠岸的时候码头上只剩下一个抱着录音机等人的姑娘灯还亮着没有人答应';
const cut = (n, k) => Array.from({ length: n }, (_, i) => S[(i + k) % S.length]).join('');
const LONG = {
  table: { ...KITS.table.kit, title: cut(60, 0), table: { columns: [0, 1, 2, 3, 4].map((i) => cut(12, i * 3)), rows: Array.from({ length: 12 }, (_, r) => ({ id: 'r' + (r + 1), cells: [0, 1, 2, 3, 4].map((i) => cut(24, r * 5 + i * 7)) })) }, rules: Array.from({ length: 6 }, (_, i) => ({ k: `规${i + 1}`, t: cut(30, i * 4) })), options: Array.from({ length: 12 }, (_, r) => ({ id: 'r' + (r + 1), t: 'x' })) },
  multi: { ...KITS.multi.kit, title: cut(60, 0), options: opt([0, 1, 2, 3].map((i) => cut(40, i * 9))) },
};
LONG.pics = { ...KITS.pics.kit, title: cut(60, 0) };
/** 服务器判一次。x = {tries 还剩几次用完, reveal} */
function judge(name, kit, detail, x) {
  const q = KITS[name], n = { ...kit, version: kit.version + 1, attempts: kit.attempts + 1 }, multi = Array.isArray(detail.optionIds);
  const ok = multi ? [...detail.optionIds].sort().join() === [...q.key].sort().join() : detail.optionId === q.key;
  if (multi) n.lastOptionIds = detail.optionIds.slice(); else { n.lastOptionId = detail.optionId; n.lastRule = ok ? 0 : (q.bad || {})[detail.optionId] || 0; }
  Object.assign(n, { passed: ok, finished: ok, feedback: ok ? q.ok : q.no });
  if (!ok && x && n.attempts >= x.tries) Object.assign(n, { finished: true }, x.reveal ? { reveal: true, answerIds: multi ? q.key : [], answerId: multi ? '' : q.key } : null);
  return n;
}
module.exports = { KITS, LONG, judge, cut };
