'use strict';
// 截图用：在 q-try 目录临时放一个 demo.js，写 module.exports = require('../../../../tests/playrun/ed-play/scenes.js')，再跑 scripts/dice-shot/pair.js。
// 编辑页里填的一段 → 试玩的 kit → q-try，走的就是编辑页那条路；判题也用编辑页自己的。样例《最后一件失物》。
const cfg = require('../../../pages/publish/utils/publish/advanced-game-config.js');
const preview = require('../../../pages/publish/utils/publish/advanced-game-preview.js');
const tryer = require('../../../pages/publish/temp/question-try.js');

const id = (p, a) => a.map((label, i) => ({ id: p + (i + 1), label }));
const opt = (a, ok, x) => a.map((label, i) => Object.assign({ id: 'o' + (i + 1), label, fb: '', correct: i === ok }, x && x(i)));
const SAMPLE = 'https://sample.test/', PET = 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/xfer-20261223/pets5-1/peng/';   // 图放在 ./sample/，不进仓库
const FORM = {
  choice: { qa: { mode: 'PICK', title: '她就住在对岸，为什么一直没来拿？', options: opt(['她早就忘了这件事', '她找不到这间屋子', '她以为带子没送到', '她已经不住那儿了'], 2) } },
  dot: { qa: { mode: 'PICK', title: '哪一样，只有她认得？', options: opt(['带子里的那句话', '阿蓬的尾巴', '窗边的灯', '登记簿'], 0) } },
  image: { qa: { mode: 'PICK', title: '有两只圆盘，还在自己转。是哪一件？', options: opt(['钟', '收音机', '录音机', '明信片'], 2, (i) => ({ img: SAMPLE + ['clock', 'radio', 'tape-a', 'postcard'][i] + '.jpg' })) } },
  spell: { hangman: { prompt: '捡到的地方：□□，末班船，靠窗的座位。', answer: '渡口', format: ['_', '_'], inputMode: 'pool', pool: ['渡', '口', '山', '上', '桥', '头', '车', '站'] } },
  order: { sort: { prompt: '四截声音，先后是什么？', items: id('a', ['姑娘坐下来，按了录音', '船笛响了，她跑下船去', '座位空了，带子还在转', '有人捡起它，送到这儿']), answerOrder: ['a1', 'a2', 'a3', 'a4'], word: '末班船' } },
  match: { match: { prompt: '他们各丢了什么？', left: id('l', ['屋里太安静了', '夜里看不成书', '信写好了，寄不出去', '那句话只录过一遍']), right: id('r', ['收音机', '台灯', '邮票', '录音带']), pairs: [['l1', 'r1'], ['l2', 'r2'], ['l3', 'r3'], ['l4', 'r4']] } },
  sorting: { classify: { prompt: '哪些还找得到主人？', bins: id('b', ['找得到', '找不到']), items: id('i', ['写着名字的课本', '磨花了的硬币', '绣着地址的手帕', '单只的旧手套']), answer: { i1: 'b1', i2: 'b2', i3: 'b1', i4: 'b2' } } },
  story: { branch: { startStepId: 'go', steps: [{ id: 'go', title: '还有十分钟', body: '搬东西的车就要到了。录音机还放在窗台上，你打算怎么办？', options: [{ id: 'o1', label: '把门留着，等她自己来拿', nextStepId: 'end' }, { id: 'o2', label: '抱上录音机，给她送过河去', nextStepId: 'end' }] }, { id: 'end', title: '门开着', body: '灯一直亮到天亮。', terminal: true, options: [] }] } },
};
const props = (name) => ({ look, pal }) => {
  const config = cfg.defaultConfig();
  Object.keys(FORM[name]).forEach((k) => { config[k] = Object.assign({ enabled: true }, FORM[name][k]); });
  config.outcomeRules = Object.assign({}, config.outcomeRules, { pass: { reply: '' }, fail: { reply: '对岸的灯还亮着。' } });
  const kit = tryer.dress(preview.buildPreviewKit(config), config, { hint1: '她来问过一次，那天带子还没到。' }, { look, pal });
  return { kit, hints: kit.fresh.hints, answer: kit.fresh.answer };
};
const PROTO = { dot: 'choice-dot' };
const scenes = {};
Object.keys(FORM).forEach((name) => {
  scenes[name] = { component: true, props: props(name), at: [4000], assets: { [SAMPLE]: './sample/', [PET]: './sample/' }, wx: { loadFontFace: (o) => o.success && o.success(), checkIsOpenAccessibility: (o) => o.success && o.success({ open: false }), setNavigationBarColor: (o) => o.success && o.success() }, proto: { q: PROTO[name] || name, wait: 3000 } };
});
module.exports = { scenes };
