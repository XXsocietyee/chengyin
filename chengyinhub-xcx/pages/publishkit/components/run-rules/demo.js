'use strict';
// 每个状态的假数据:component + props,截图工具和单测直接用。例子只用《最后一件失物》。不进小程序包。
const stops = [
  { name: '失物招领处', lines: [{ chapter: 'c1', key: 'b1', text: '柜台后面没有人，只有一台还在转的录音机。' }] },
  { name: '旧书店', lines: [{ chapter: 'c2', key: 'b2', text: '老板说，那本书昨天刚被人借走。' }, { chapter: 'c2', key: 'b3', text: '借书卡上只写了一个字。' }] },
  { name: '钟表铺', lines: [{ chapter: 'c3', key: 'b4', text: '所有的钟都停在同一刻。\n只有墙角那只还在走。' }, { chapter: 'c3', key: 'b5', text: '你听见楼上有脚步声。' }] },
  { name: '邮局', lines: [{ chapter: 'c4', key: 'b6', text: '明信片寄出去十一年，又被退了回来。' }] },
  { name: '码头', end: true, lines: [] },
];
const endings = [{ code: 'keep', name: '留下它' }, { code: 'return', name: '还给她' }];
const full = {
  enabled: true, startNeed: 11, midNeed: 16, endNeed: 22,
  afterStop: 3, afterLine: 2, afterChapter: 'c3', afterKey: 'b5',
  lead: '', sayStart: '', sayMid: '砸到我了！要不要看看写的什么？', sayEnd: '',
  clue: '录音机底下压着半张船票，日期是十一年前的今天。', miss: '',
  side: { title: '楼上的脚步声', lines: ['楼梯很窄，只能一个人走。', '门缝里透出一点光。'], gift: '你口袋里多了一把小钥匙。',
    question: { kind: 'story', kit: 'branch', config: {} } },
  win: ['船开的时候，她回头看了一眼。'], lose: ['船已经开了。'],
  bad: [{ endingId: 'return', lines: ['你把它放在长椅上。', '没有人来。'] }],
  heal: { hp: 2, sta: 3, hits: 3 },
  staStops: null, luckStops: [1, 2], itemStops: null, safeStops: [1], quietStops: [], noBallStops: [4],
};
const long = '这一句特别长'.repeat(100);
const scene = (value, more) => ({ component: true, props: Object.assign({ value, stops, endings, readonly: false }, more) });

module.exports = {
  scenes: {
    off: scene(null),
    fresh: scene({ enabled: true }),
    full: scene(full),
    readonly: scene(full, { readonly: true }),
    order: scene(Object.assign({}, full, { side: Object.assign({}, full.side, { question: { kind: 'order', kit: 'sort', config: { word: '开门' } } }) })),
    wrong: scene(Object.assign({}, full, {
      startNeed: 40, afterKey: '没有这一段', side: { title: '', lines: [], gift: '一把钥匙' },
      bad: [{ endingId: 'gone', lines: ['以前写的。'] }], safeStops: [9], heal: { hp: 9, sta: 3, hits: 3 },
    })),
    long: scene(Object.assign({}, full, { lead: long, clue: long, win: [long], bad: [{ endingId: 'keep', lines: [long] }], side: { title: long.slice(0, 40), lines: [long], gift: long }, afterKey: 'z' }), {
      stops: stops.map((s, i) => (i === 2 ? { name: long.slice(0, 40), lines: [{ chapter: 'c3', key: 'z', text: long }] } : s)),
      endings: [{ code: 'keep', name: long.slice(0, 40) }],
    }),
  },
};
