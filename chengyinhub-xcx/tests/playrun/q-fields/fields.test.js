'use strict';
// 只用合成题。挂真正的题壳、选图宿主和表单，把事件交给原有的请求转换函数。
const test = require('node:test');
const A = require('node:assert/strict');
const { load } = require('../m5-0/load.js');
const { world } = require('../m5-0/wx.js');
const C = require('../../../pages/playrun/components/q-shell/contract.js');
const { pickPlayKit, serverAction, serverPayload } = require('../../../pages/play/utils/playkit-view.js');
const { methods } = require('../../../pages/play/utils/play-quiz.js');

const kit = (type, value, sessionId) => pickPlayKit({
  nodeId: 'demo', sessionId, version: 1, playKit: { [type]: value },
}, new Date());
const qa = (value, id) => kit('qa', { mode: 'TYPE', title: '输入示例', ...value }, id);
const pictures = Array.from({ length: 6 }, (_, i) => ({ id: 'p' + i, img: '/demo/' + i + '.png', alt: '图形' + i }));
const input = value => ({ detail: { value } });
const wait = () => new Promise(resolve => setTimeout(resolve, 10));

function open(t, k, look = 'paper', run = null, node = 'demo') {
  const env = world({ load, measure: () => ({ width: 320, height: 38 }) });
  const data = { kit: k, node, petOff: true, hints: [] }, actions = [];
  const shell = env.mount('pages/playrun/components/q-shell',
    { look, reduced: true, show: true, data, run }, { act: e => actions.push(e.detail) });
  t.after(() => shell.detach());
  const field = shell._kid();
  A.ok(field && field.data.plain);
  A.ok(field.data.area.bottom < shell.data.f.goTop);
  const tap = (name, i) => A.ok(env.tap(field, n => n.at.bindtap === name && (i == null || n.at['data-i'] === i)));
  const submit = () => { A.ok(env.tap(shell, 'qs__go')); shell.onGo(); };
  const sent = () => actions.filter(x => x.type === 'kitaction').map(({ payload: p }) =>
    [serverAction(p.type, p.action), serverPayload(p.type, p.action, p.detail)]);
  const update = patch => shell.setProps({ data: { ...data, kit: { ...k, ...patch } } });
  return { shell, field, env, actions, sent, tap, submit, update };
}

for (const look of ['paper', 'stardust', 'survival', 'cyber']) {
  test(look + ' 自由填写，关闭恢复、不跨局、错答保留、只确认一次', async t => {
    const k = qa({}, look);
    const before = open(t, k, look);
    before.field.onInput(input('  '));
    A.equal(before.shell.data.go, '');
    before.field.onInput(input(' 例 𠮷 '));
    before.shell.setProps({ show: false });
    A.deepEqual(before.sent(), []);
    A.equal(open(t, qa({}, look + '-other'), look).field.data.text, '');
    const q = open(t, k, look, { v: 1 });
    A.equal(q.field.data.text, ' 例 𠮷 ');
    A.deepEqual(q.sent(), []);
    q.submit();
    A.deepEqual(q.sent(), [['SUBMIT_QA', { input: ' 例 𠮷 ' }]]);
    q.field.onInput(input('迟到'));
    q.update({ version: 2, attempts: 1, feedback: '重试' });
    await wait();
    A.equal(q.shell.data.phase, 'play');
    A.equal(q.field.data.text, ' 例 𠮷 ');
    q.field.onInput(input('修改'));
    q.submit();
    q.update({ version: 3, attempts: 2, passed: true });
    await wait();
    A.equal(q.shell.data.st.read, true);
    A.equal(q.sent().length, 2);
    A.equal(q.shell.data.go, '');
    q.shell.onNext();
    A.equal(open(t, k, look).field.data.text, '');
  });
}

test('键盘逐格填空过滤空格，按码点计数，预填与分隔符不交', t => {
  const k = kit('hangman', { inputMode: 'keyboard', slots: [
    { i: 0, kind: 'PREFILLED', ch: '甲' }, { i: 2, kind: 'BLANK' },
    { i: 4, kind: 'SEPARATOR', ch: '-' }, { i: 5, kind: 'FILLED', ch: '乙' },
  ] }, 'gap');
  const q = open(t, k, 'cyber', { v: 1 });
  q.field.onInput(input('甲乙丙'));
  A.equal(q.shell.data.go, '');
  q.field.onInput(input(' 𠮷 '));
  A.deepEqual(q.field.data.cells.map(s => s.ch), ['甲', '𠮷', '-', '乙']);
  A.deepEqual(q.sent(), []);
  q.submit();
  A.deepEqual(q.sent(), [['SUBMIT_HANGMAN', { slots: { 2: '𠮷', 5: '乙' } }]]);
});

test('同局同题干的不同站分别恢复，空分隔符也能提交', t => {
  const k = kit('hangman', { inputMode: 'keyboard', slots: [
    { kind: 'BLANK' }, { kind: 'SEPARATOR' }, { kind: 'BLANK' },
  ] }, 'two');
  for (const node of ['a', 'b']) {
    const q = open(t, k, 'paper', null, node);
    A.equal(q.field.data.text, '');
    q.field.onInput(input(node));
    q.shell.setProps({ show: false });
  }
  const again = open(t, k, 'cyber', null, 'a');
  A.equal(again.field.data.text, 'a');
  again.field.onInput(input('ab'));
  again.submit();
  A.deepEqual(again.sent(), [['SUBMIT_HANGMAN', { slots: { 0: 'a', 2: 'b' } }]]);
});

test('带图排序沿用逐项判，回执解决后才补整份，普通局可恢复最后顺序', t => {
  const k = kit('sort', { items: pictures.slice(0, 3), lastOrder: ['p1', 'p2', 'p0'] }, 'sort');
  const q = open(t, k, 'paper', { v: 1 });
  A.equal(q.field.data.rows[0].img, pictures[1].img);
  A.ok(q.env.tap(q.field, n => n.at['data-by'] === '1' && n.at['data-i'] === 0));
  A.deepEqual(q.sent(), []);
  const order = ['p2', 'p1', 'p0'];
  q.submit();
  A.deepEqual(q.actions.filter(x => x.type === 'check').map(x => x.payload), [{ nodeId: 'demo', payload: { order } }]);
  A.deepEqual(q.sent(), []);
  q.shell.setProps({ run: { v: 1, judges: { demo: { kind: 'order', result: 'solved', seq: 1, done: { order } } } } });
  A.deepEqual(q.sent(), [['SUBMIT_SORT', { order }]]);
  const plain = open(t, k);
  plain.submit();
  A.deepEqual(plain.sent(), [['SUBMIT_SORT', { order: k.lastOrder }]]);
});

test('六图单选可改选，放大和资料图都不交卷，断网后原样重试', t => {
  const k = qa({ mode: 'PICK', options: pictures, referenceImage: '/demo/ref.png' }, 'six');
  const q = open(t, k);
  const seen = [];
  const old = wx.previewImage;
  wx.previewImage = o => seen.push(o.current);
  t.after(() => { wx.previewImage = old; });
  A.ok(q.env.tap(q.shell, n => n.at['aria-label'] === '查看资料图'));
  q.tap('onZoom');
  A.deepEqual(seen, [k.referenceUrl, pictures[0].img]);
  q.tap('onPick', 1);
  q.tap('onPick', 5);
  A.deepEqual(q.sent(), []);
  q.submit();
  q.update({ failureSeq: 1 });
  A.equal(q.shell.data.phase, 'off');
  q.shell.onRetry();
  A.deepEqual(q.sent(), Array(2).fill(['SUBMIT_QA', { optionId: 'p5' }]));
});

test('混排图片和文字，多选按原选项顺序交，坏图保留替代文字', t => {
  const k = qa({ mode: 'PICK', options: [pictures[0], { id: 'txt', label: '文字' }, pictures[1]], multi: true }, 'mix');
  const q = open(t, k);
  q.field.onError({ currentTarget: { dataset: { id: 'p0' } } });
  A.equal(q.field.data.rows[0].label, pictures[0].alt);
  q.tap('onPick', 1);
  q.tap('onPick', 0);
  A.deepEqual(q.sent(), []);
  q.submit();
  A.deepEqual(q.sent(), [['SUBMIT_QA', { optionIds: ['p0', 'txt'] }]]);
});

test('未支持的音频、拍照、题干媒体保留旧 kit，掷骰整章也有可操作的面板', () => {
  for (const value of [{ mode: 'SHOT' }, { audioUrl: '/sample.mp3' }, { imageUrl: '/sample.png' }]) {
    const k = qa(value, 'fallback');
    A.equal(C.question(k, 'paper'), null);
    const page = Object.assign(methods(), { _quizC: C, _quizPics() {}, data: {
      advancedPlay: { node: { nodeId: 'demo' } }, chapterFull: true, dice: { on: true },
    } });
    const result = page._quizTake({ kit: k, show: false });
    A.equal(result.kit, k);
    A.equal(result.show, true);
    A.ok(!result.quiz);
  }
  A.ok(!C.question(qa({ mode: 'PICK', options: pictures.slice(0, 4) }, 'four'), 'paper').form);
});

test('资料图按下只反馈，取消、拖动和连点都不交已选的答案', t => {
  const k = qa({ mode: 'PICK', options: pictures, referenceImage: '/demo/ref.png' }, 'press');
  const q = open(t, k, 'paper', { enabled: true });
  const seen = [], old = wx.previewImage;
  wx.previewImage = o => seen.push(o.current);
  t.after(() => { wx.previewImage = old; });
  const presses = () => q.env.log.filter(([ev, d]) => ev === 'feel' && d.name === 'press').length;
  q.tap('onPick', 2);
  A.equal(presses(), 1);
  const ref = n => n.at['aria-label'] === '查看资料图';
  const { n, up } = q.env.find(q.shell, ref)[0];
  A.equal(n.at['hover-class'], 'is-press');
  // 微信取消或滑动不会发 tap。按真实绑定派发触摸，包含冒泡到题壳的处理。
  for (const type of ['touchstart', 'touchcancel', 'touchstart', 'touchmove', 'touchend']) {
    for (const node of [n, ...up]) {
      const h = node.on[type];
      if (h) q.shell[h.fn]({ type, currentTarget: { dataset: node.data } });
      if (h && h.stop) break;
    }
  }
  A.equal(presses(), 3);
  A.deepEqual(seen, []);
  for (let i = 0; i < 3; i++) A.ok(q.env.tap(q.shell, ref));
  A.equal(presses(), 6);
  A.equal(seen[0], k.referenceUrl);
  q.tap('onZoom');
  A.equal(presses(), 7);
  A.equal(seen.at(-1), pictures[0].img);
  A.ok(!q.actions.some(x => ['check', 'kitaction', 'side'].includes(x.type)));
  q.submit();
  A.deepEqual(q.sent(), [['SUBMIT_QA', { optionId: 'p2' }]]);
});

test('排序只在可移动的方向反馈，正文和首尾禁用方向不响应', t => {
  const q = open(t, kit('sort', { items: pictures.slice(0, 3) }, 'arrows'), 'paper', { enabled: true });
  const presses = () => q.env.log.filter(([ev, d]) => ev === 'feel' && d.name === 'press').length;
  const move = (i, by, hover) => {
    const hit = n => n.at['data-i'] === i && n.at['data-by'] === by;
    A.equal(q.env.find(q.field, hit)[0].n.at['hover-class'], hover);
    A.ok(q.env.tap(q.field, hit));
  };
  q.tap('onPick', 0);
  move(0, '-1', 'none');
  move(2, '1', 'none');
  A.equal(presses(), 0);
  move(0, '1', 'is-press');
  move(1, '-1', 'is-press');
  A.equal(presses(), 2);
  A.deepEqual(q.field.data.rows.map(r => r.id), ['p0', 'p1', 'p2']);
  A.ok(!q.actions.some(x => ['check', 'kitaction', 'side'].includes(x.type)));
});
