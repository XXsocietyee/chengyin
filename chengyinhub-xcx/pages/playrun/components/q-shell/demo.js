'use strict';
// 给截图工具用：node scripts/dice-shot/shot.js pages/playrun/components/q-shell。跑的是真的 index.js 和 wxml，题组件没到时里面是占位题。
const { open, product, KITS } = require('../../../../tests/playrun/m5-0/stage.js');
const lookKind = (env) => (env.look === 'stardust' || env.look === 'survival' ? 'choice-dot' : 'choice');
const scene = (at, fn, proto) => ({ at, proto, mount(env) { return fn(env, lookKind(env)); } });
const START = 40;   // 进场不演时，几十毫秒后就能动
const ask = (env, k, o) => open(env, Object.assign({ name: k }, o));
const wrong = (P, k, t) => { P.at(t, () => P.answer(KITS[k].wrong)); P.at(t + 200, () => P.judge()); };
const right = (P, k, t, d) => { P.at(t, () => P.answer(KITS[k].right)); P.at(t + 200, () => { P.judge(); if (d) P.settle(d); }); P.at(t + 260, () => { if (P.acts[P.acts.length - 1].type === 'kitaction' && !P.kit.passed) P.judge(); }); };
const FOUR = ['姑娘坐下来，按了录音', '船笛响了，她跑下船去', '座位空了，带子还在转', '有人捡起它，送到这儿'];
const Q200 = '四截声音，先后是什么？'.repeat(19).slice(0, 200), T40 = '那天夜里最后一班船靠岸的时候，码头上只剩下一个抱着录音机等人的姑娘，灯还亮着。'.slice(0, 40);

// 整道题从头走到尾，手和时刻由 tests/playrun/m5-0/walk.js 给，和原型同一刻并排
const WALK = {}, two = { kit: { bins: KITS.sorting.kit.bins.slice(0, 2) }, answer: { cats: ['b1', 'b2'], placement: { i1: 'b1', i2: 'b2', i3: 'b1', i4: 'b2' } } };
const pics = { kit: { options: KITS.image.kit.options.map((o, i) => Object.assign({}, o, { img: 'https://sample.test/' + ['clock', 'radio', 'tape-a', 'postcard'][i] + '.jpg' })) } };   // 图由 walk.js 换成原型那四张
const again = (s) => ({ kit: { items: s.map((i) => KITS.order.kit.items.find((x) => x.id === 'a' + (i + 1))) } });   // 和原型打乱成一样的顺序
Object.keys(KITS).forEach((k) => { WALK['walk-' + k] = scene([0], (env) => ask(env, k, Object.assign({ entry: true, walk: true, word: k === 'order' ? '末班船' : '' }, k === 'sorting' ? two : k === 'image' ? pics : k === 'order' && env.root.ownerDocument.defaultView.WALK_SLOTS ? again(env.root.ownerDocument.defaultView.WALK_SLOTS) : null))); });

module.exports = {
  scenes: Object.assign({
    enter: scene([0, 300, 600, 900], (env, k) => ask(env, k, { entry: true }), { kind: 'choice', from: 'enter' }),
    open: scene([START], (env, k) => ask(env, k), { kind: 'choice', at: 1500 }),
    half: scene([400], (env) => { const P = ask(env, 'match'); P.at(START, () => P.answer({ pairs: [['l1', 'r1']] })); P.at(200, () => P.judge()); return P; }),
    wait: scene([1200], (env, k) => { const P = ask(env, k); P.at(START, () => P.answer(KITS[k].right)); return P; }),
    wrong: scene([1300], (env, k) => { const P = ask(env, k); wrong(P, k, START); return P; }, { kind: 'choice', play: false, at: 16000 }),
    fixed: scene([3200], (env, k) => { const P = ask(env, k); wrong(P, k, START); right(P, k, 1600); return P; }),
    right: scene([1200], (env) => { const P = ask(env, 'order', { word: '末班船' }), w = env.W - 40; right(P, 'order', START, { image: product(env, FOUR, w, 300), at: { x: 20, y: 300, w, h: 300 } }); return P; }, { kind: 'order', play: true, at: 14000 }),
    // 真的走一遍：点题组件自己的读屏按钮（竹简要连点两次）
    hand: scene([1400, 3800], (env, k) => { const P = ask(env, k); [900, 1150].forEach((t) => P.at(t, () => P.tapAt(KITS[k].wrong.index))); P.at(2000, () => P.judge()); return P; }, { kind: 'choice', play: false, at: 16000 }),
    handok: scene([5200], (env, k) => { const P = ask(env, k); [900, 1150].forEach((t) => P.at(t, () => P.tapAt(KITS[k].right.index))); P.at(2000, () => P.judge()); return P; }),
    off: scene([600], (env, k) => { const P = ask(env, k); P.at(START, () => P.answer(KITS[k].right)); P.at(300, () => P.fail()); return P; }),
    hint: scene([400], (env, k) => ask(env, k, { hints: ['她来问过一次，那天带子还没到。'] })),
    long: scene([400], (env) => ask(env, 'order', { kit: { prompt: Q200, items: Array.from({ length: 8 }, (_, i) => ({ id: 'a' + i, label: T40 })) } })),
    longwrong: scene([1300], (env) => { const P = ask(env, 'order', { kit: { prompt: Q200 } }); P.at(START, () => P.answer(KITS.order.wrong)); P.at(200, () => { P.judge(); P.set({ ...P.kit, feedback: Q200 }); }); P.at(500, () => P.settle({})); return P; }),
    longread: scene([1200], (env) => { const P = ask(env, 'order'), w = env.W - 40; P.at(START, () => P.answer(KITS.order.right)); P.at(200, () => { P.set({ ...P.kit, passed: true, attempts: 1, feedback: Q200 + Q200 }); P.settle({ image: product(env, FOUR, w, 300), at: { x: 20, y: 300, w, h: 300 } }); }); return P; }),
  }, WALK),
};
