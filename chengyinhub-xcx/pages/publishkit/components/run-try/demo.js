'use strict';
// 每个状态的假数据:component + props,单测和截图用。例子只用《最后一件失物》。不进小程序包。
const form = require('./form.js');

const pics = ['录音机', '挂钟', '明信片', '录音带', '柜台'].map((alt, i) => ({ url: '/images/lost-' + (i + 1) + '.jpg', alt }));
const endings = [{ code: 'e1', name: '她自己来拿' }, { code: 'e2', name: '你送过了河' }];
const story = { kind: 'story', kit: 'branch', config: { enabled: true, startStepId: 's1', steps: [
  { id: 's1', body: '前两样是一把椅子，一盏灯。第三样叫墨点盖住了，墨点是脚印的形状。{pet}抬头看着你。', terminal: false, options: [{ id: 'a', label: '在墨点旁边写上「{pet}」', nextStepId: 's2' }, { id: 'b', label: '蹲下来，问它想不想留下', nextStepId: 's3' }] },
  { id: 's2', body: '它把纸条看了三遍，然后坐得端端正正。', terminal: true, outcomeCode: 's2', options: [] },
  { id: 's3', body: '它没有回答，只把尾巴搭在了你的鞋上。', terminal: true, outcomeCode: 's3', options: [] },
] }, hints: ['两句都可以写。'] };
const label = (id, list) => list.map((t, i) => ({ id: id + (i + 1), label: t }));
const questions = {
  story,
  spell: { kind: 'spell', kit: 'hangman', config: { enabled: true, answer: '渡口', inputMode: 'pool', pool: Array.from('渡口山上桥头车站') }, q: '捡到的地方：□□，末班船，靠窗的座位。', ok: '渡口。末班船停了十一年，那儿早就没有船了。', no: '船从哪儿开？', hints: ['船停靠的地方。', '「渡」字开头。'] },
  order: { kind: 'order', kit: 'sort', config: { enabled: true, prompt: '四截声音，先后是什么？', items: label('item_', ['姑娘坐下来，按了录音', '船笛响了，她跑下船去', '座位空了，带子还在转', '有人捡起它，送到这儿']), answerOrder: ['item_1', 'item_2', 'item_3', 'item_4'], word: '末班船' }, ok: '她下船太急，把它忘在了座位上。', no: '有一处接不上，再听一遍。' },
  match: { kind: 'match', kit: 'match', config: { enabled: true, prompt: '他们各丢了什么？', left: label('left_', ['屋里太安静了', '夜里看不成书', '信写好了，寄不出去', '那句话只录过一遍']), right: label('right_', ['收音机', '台灯', '邮票', '录音带']), pairs: [1, 2, 3, 4].map(n => ['left_' + n, 'right_' + n]), extra: label('extra_', ['雨伞']) }, ok: '最后一个就是她。', no: '再看看他少了什么。' },
  sorting: { kind: 'sorting', kit: 'classify', config: { enabled: true, prompt: '哪些还找得到主人？', bins: label('bin_', ['找得到', '找不到']), items: label('item_', ['写着名字的课本', '磨花了的硬币', '绣着地址的手帕', '单只的旧手套']), answer: { item_1: 'bin_1', item_2: 'bin_2', item_3: 'bin_1', item_4: 'bin_2' } }, ok: '手帕上绣的是阿禾的地址：河对岸，十七号。', no: '有一件放错了边。' },
  choice: { kind: 'choice', kit: 'qa', config: { enabled: true, mode: 'PICK', title: '她就住在对岸，为什么一直没来拿？', options: label('opt_', ['她早就忘了这件事', '她找不到这间屋子', '她以为带子没送到', '她已经不住那儿了']).map((o, i) => Object.assign(o, { fb: i === 2 ? '那天她早来了一个钟头。' : '对岸的灯还亮着。', correct: i === 2 })) } },
  image: { kind: 'image', kit: 'qa', config: { enabled: true, mode: 'PICK', title: '有两只圆盘，还在自己转。是哪一件？', options: [1, 0, 3, 2].map((n, i) => ({ id: 'opt_' + (i + 1), label: pics[n].alt, img: pics[n].url, alt: pics[n].alt, fb: n === 3 ? '里面有人说了一句：「喂，听得见吗？」' : '它没有圆盘。', correct: n === 3 })) } },
};
const rules = {
  enabled: true, startNeed: 11, midNeed: 16, endNeed: 22, afterStop: 3, afterLine: 1, afterChapter: '', afterKey: '',
  lead: '', sayStart: '', sayMid: '砸到我了！要不要看看写的什么？', sayEnd: '',
  clue: '录音机底下压着半张船票，日期是十一年前的今天。', miss: '{pet}把纸条顶在头上走了两步，一阵风从门缝里进来，纸条飘进了柜子底下。',
  side: { title: '纸条上的规矩', lines: ['纸条是上一任看店的人留的，写给接班的人：', '「有三样东西，不用等人来领，你自己留着。」'], gift: '你在登记簿上添了一行：{pet}，已领走。', question: story },
  win: ['后来那间屋子改成了早餐铺。窗台上留着一台录音机，每天七点五十，有人在里面说一句：「听得见。」'],
  bad: [{ endingId: 'e1', lines: ['八点，车来了，她还没到。', '你把录音机放在门口的台阶上，底下压着登记簿，翻在她那一页。', '车开出去很远，{pet}还趴在后窗上看。'] }],
  heal: { hp: 2, sta: 3, hits: 3 }, staStops: null, luckStops: null, itemStops: null, safeStops: [], quietStops: [], noBallStops: [],
};
const full = n => '这一句特别长'.repeat(200).slice(0, n);
/** 每一栏都写到上限 */
function longest(kind) {
  const q = JSON.parse(JSON.stringify(questions[kind])), c = q.config;
  q.hints = [full(60), full(60)];
  if (c.title) c.title = full(120);
  if (c.prompt) c.prompt = full(200);
  (c.options || []).forEach(o => { o.label = full(32); o.fb = full(120); });
  if (c.extra) c.extra = label('extra_', ['', '', '']);
  if (q.ok) { q.ok = full(300); q.no = full(60); }
  if (q.q) q.q = full(60);
  ['items', 'left', 'right', 'bins', 'extra'].forEach(k => (c[k] || []).forEach(x => { x.label = full(40); }));
  (c.steps || []).forEach(s => { s.body = full(1000); s.options.forEach(o => { o.label = full(80); }); });
  if (kind === 'spell') { c.answer = Array.from({ length: 30 }, (_, i) => String.fromCharCode(0x4e00 + i)).join(''); c.pool = Array.from(c.answer); }
  return q;
}
const scene = (value, more) => ({ component: true, props: Object.assign({ value, rules, look: 'stardust', pal: 'default', pet: 'peng', pics, endings, readonly: false }, more) });

const scenes = { none: scene(null), readonly: scene(story, { readonly: true }), thin: scene(form.setText(form.create('spell'), 'pool', '走')) };
form.KINDS.forEach(k => { scenes[k.kind] = scene(questions[k.kind]); scenes[k.kind + '-long'] = scene(longest(k.kind)); });
// 真画面的截图:scripts/dice-shot 的 shot.js / pair.js。点开试玩,走到要看的那一步;proto 是网页那边的同一步
const go = step => ({ call: ['onTry', { currentTarget: { dataset: { step } } }] });
const CAST = { drag: [195, 560, 195, 330], ms: 160 }, OK = { call: ['onDice', { currentTarget: { dataset: { key: 'ok' } } }] };
const live = (value, step, proto, steps) => Object.assign(scene(value), { proto, steps: [OK, go(step)].concat(steps, { shot: '1' }) });
Object.assign(scenes, {
  '真-开局': live(story, 'start', { go: ['start', '18'], wait: 3000 }, [{ wait: 3000 }]),
  '真-线索': live(story, 'start', { go: ['start', '18'], cast: true, wait: 9000 }, [{ wait: 3000 }, CAST, { wait: 9000 }]),
  '真-分点': live(story, 'start', { go: ['start', '18'], cast: true, steps: [{ wait: 14000 }, { tap: [195, 780] }], wait: 5000 }, [{ wait: 3000 }, CAST, { wait: 9000 }, { tap: [195, 746] }, { wait: 4000 }]),
  '真-路上': live(story, 'mid', { go: ['mid', '18'], wait: 2500 }, [{ wait: 2500 }]),
  '真-较量': live(story, 'mid', { go: ['mid', '18'], wait: 3000 }, [{ wait: 2000 }, { tap: '.sd__hit' }, { wait: 3000 }]),
  '真-支线': live(story, 'side', { go: ['side'], wait: 3000 }, [{ wait: 2500 }]),
  '真-归零': live(story, 'zero', { go: ['zero'], wait: 9000 }, [{ wait: 3500 }]),
  '真-结尾': live(story, 'end', { go: ['end', '18'], wait: 3000 }, [{ wait: 2500 }, { tap: '.sd__hit' }, { wait: 3000 }]),
  '真-结局': live(story, 'end', { go: ['fin'], wait: 3000 }, [{ wait: 2500 }, { tap: '.sd__hit' }, { wait: 3000 }, CAST, { wait: 9000 }, { call: ['onGo'] }, { wait: 4000 }, { tap: '.se__take' }, { wait: 4000 }]),
});
form.KINDS.forEach(k => { scenes['真-题-' + k.kind] = live(questions[k.kind], 'side', { q: k.kind, wait: 3500 }, [{ wait: 2000 }, { call: ['_ask'] }, { wait: 3500 }]); });
module.exports = { scenes, questions, rules, pics, endings };
