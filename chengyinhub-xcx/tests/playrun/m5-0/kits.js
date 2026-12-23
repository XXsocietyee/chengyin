'use strict';
// 自测和截图共用的题：全部来自样例主题《最后一件失物》，字段和 playkit-view.js 产出的一样。
const id = (p, a) => a.map((label, i) => ({ id: p + (i + 1), label }));
const opt = (a) => a.map((t, i) => ({ id: 'o' + (i + 1), t }));
const PIC = 'data:image/gif;base64,R0lGODlhAQABAIAAAAUEBAAAACwAAAAAAQABAAACAkQBADs=';
const QA = { type: 'qa', sessionId: 's1', version: 1, attempts: 0, passed: false, finished: false, feedback: '', failureSeq: 0, mistakeCooldownSec: 0 };
const L = ['屋里太安静了', '夜里看不成书', '信写好了，寄不出去', '那句话只录过一遍'], R = ['收音机', '台灯', '邮票', '录音带'];
const KITS = {
  choice: { kit: { ...QA, mode: 'pick', title: '她就住在对岸，为什么一直没来拿？', options: opt(['她早就忘了这件事', '她找不到这间屋子', '她以为带子没送到', '她已经不住那儿了']) }, key: { id: 'o3' }, right: { index: 2 }, wrong: { index: 0 }, look: 'paper', ok: '那天她早来了一个钟头。后来再也没有人告诉她，带子到了。', no: '对岸的灯还亮着。' },
  'choice-dot': { kit: { ...QA, mode: 'pick', title: '哪一样，只有她认得？', options: opt(['带子里的那句话', '阿蓬的尾巴', '窗边的灯', '登记簿']) }, key: { id: 'o1' }, right: { index: 0 }, wrong: { index: 2 }, look: 'stardust', ok: '「喂，听得见吗？」\n十一年前她自己的声音，从窗口飘了出去。', no: '这个谁都认得。' },
  image: { kit: { ...QA, mode: 'pick', title: '有两只圆盘，还在自己转。是哪一件？', options: opt(['钟', '收音机', '录音机', '明信片']).map((o) => ({ ...o, img: PIC, alt: o.t })) }, key: { id: 'o3' }, right: { index: 2 }, wrong: { index: 0 }, look: 'paper', ok: '带子走到头，又自己倒了回去。\n里面有人说了一句：「喂，听得见吗？」', no: '它没有圆盘。' },
  spell: { kit: { ...QA, mode: 'type', title: '捡到的地方：□□，末班船，靠窗的座位。', letterPool: { chars: ['渡', '口', '山', '上', '桥', '头', '车', '站'], answerLength: 2 } }, key: { chars: { 0: '渡', 1: '口' } }, right: { picks: { 0: '渡', 1: '口' } }, wrong: { picks: { 0: '渡', 1: '头' } }, look: 'paper', ok: '渡口。末班船停了十一年，那儿早就没有船了。', no: '船从哪儿开？' },
  hangman: { kit: { type: 'hangman', sessionId: 's1', version: 1, inputMode: 'pool', title: '捡到的地方：□□', slots: [{ i: 0, kind: 'BLANK', ch: '' }, { i: 1, kind: 'BLANK', ch: '' }], pool: ['渡', '口', '山', '头'], solved: false, feedback: '', wrongFeedback: '', failureSeq: 0, mistakeCooldownSec: 0 }, key: { chars: { 0: '渡', 1: '口' } }, right: { picks: { 0: '渡', 1: '口' } }, wrong: { picks: { 0: '渡', 1: '山' } }, look: 'paper', ok: '渡口。', no: '船从哪儿开？' },
  order: { kit: { type: 'sort', sessionId: 's1', version: 1, prompt: '四截声音，先后是什么？', items: [2, 0, 3, 1].map((i) => id('a', ['姑娘坐下来，按了录音', '船笛响了，她跑下船去', '座位空了，带子还在转', '有人捡起它，送到这儿'])[i]), attempts: 0, passed: false, finished: false, lastOrder: [], feedback: '', failureSeq: 0, mistakeCooldownSec: 0 }, key: { order: ['a1', 'a2', 'a3', 'a4'] }, right: { order: ['a1', 'a2', 'a3', 'a4'] }, wrong: { order: ['a2', 'a1', 'a3', 'a4'] }, look: 'paper', ok: '她下船太急，把它忘在了座位上。', no: '有一处接不上，再听一遍。' },
  match: { kit: { type: 'match', stepJudge: true, sessionId: 's1', version: 1, prompt: '他们各丢了什么？', left: id('l', L), right: id('r', R), attempts: 0, passed: false, feedback: '', failureSeq: 0, mistakeCooldownSec: 0 }, key: { pairs: { l1: 'r1', l2: 'r2', l3: 'r3', l4: 'r4' } }, look: 'paper', ok: '最后一个就是她。簿子上记着名字：阿禾。', no: '再看看他少了什么。' },
  sorting: { kit: { type: 'classify', stepJudge: true, sessionId: 's1', version: 1, prompt: '哪些还找得到主人？', bins: id('b', ['找得到', '找不到', '说不准']), items: id('i', ['写着名字的课本', '磨花了的硬币', '绣着地址的手帕', '单只的旧手套']), attempts: 0, passed: false, feedback: '', failureSeq: 0, mistakeCooldownSec: 0 }, key: { placement: { i1: 'b1', i2: 'b2', i3: 'b1', i4: 'b3' } }, look: 'paper', ok: '手帕上绣的是阿禾的地址：河对岸，十七号。', no: '有一件放错了边。' },
  story: { kit: { type: 'branch', sessionId: 's1', version: 1, title: '还有十分钟', body: '搬东西的车就要到了。录音机还放在窗台上，你打算怎么办？', options: opt(['把门留着，等她自己来拿', '抱上录音机，给她送过河去']), stepId: 'go', ended: false, failureSeq: 0 }, right: { index: 0 }, look: 'paper' },
};
const clone = (x) => JSON.parse(JSON.stringify(x));
/** 服务器回来的 kit：判完的字段补上回复那句话 */
function after(name, kit, ok) {
  const q = KITS[name], n = { ...kit, version: (kit.version || 0) + 1 };
  if (kit.type === 'hangman') Object.assign(n, kit.solved ? { feedback: q.ok } : { wrongFeedback: ok ? '' : q.no }); else n.feedback = n.passed ? q.ok : ok ? '' : q.no;
  return n;
}
module.exports = { KITS, clone, after, PIC };
