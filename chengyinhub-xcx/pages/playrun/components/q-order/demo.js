// 给截图用，不进小程序包。判题走 tests/playrun/m5/fake-judge.js，题是样例主题《最后一件失物》。
const { createOrder } = require('./draw.js');
const contract = require('../q-shell/contract.js');
const { check } = require('../../../../tests/playrun/m5/fake-judge.js');

const ANSWER = ['a', 'b', 'c', 'd'];
const WORD = '末班船';
const TEXT = { a: '姑娘坐下来，按了录音', b: '船笛响了，她跑下船去', c: '座位空了，带子还在转', d: '有人捡起它，送到这儿' };
const kitOf = (ids, text) => ({ type: 'sort', prompt: '四截声音，先后是什么？', items: ids.map((id) => ({ id, label: text[id] })) });
const START = ['d', 'b', 'a', 'c'];
const LONG = '她把录音机抱到窗台上，喇叭朝着河，等对岸的灯灭了又亮，才按下去，一直听到天快亮为止';

// steps(api) 排好每一步什么时候做；api 里有 at(秒, fn)
function scene(at, steps, over) {
  return {
    at,
    mount(env) {
      const o = Object.assign({ ids: START, text: TEXT, answer: ANSWER, word: WORD, wait: 0.25 }, over);
      const kit = kitOf(o.ids, o.text);
      if (o.pics) kit.items.forEach((x) => { if (o.pics[x.id]) x.img = o.pics[x.id]; });
      let state = { run: { enabled: true, words: [] }, stop: 3 };
      if (o.done) state.run.judges = { 3: { stop: 3, kind: 'order', seq: 1, result: 'solved', bad: [], done: { order: o.answer } } };
      if (o.done) state.run.words = [{ stop: 3, text: o.word }];
      // 服务器答错以后会带 peek；假判题器还没有这个字段，在这里补上
      const peek = () => {
        const j = state.run.judges[3];
        if (o.peek !== false && j.result === 'wrong') j.peek = { text: o.word, at: Object.fromEntries(o.answer.map((id, i) => [id, i])) };
      };
      if (o.missed) {
        state = check(state, { order: o.ids }, o.answer);
        peek();
      }
      const data = contract.question(kit, env.look, state);
      const top = o.top || 179;
      const area = { w: env.W, h: env.H, top, bottom: env.H - 40, dpr: env.dpr };
      const cv = env.canvas(area.w, area.h - area.top, 0, top);
      const wait = (s, fn) => env.clock.wait(s * 1000).then(fn);
      env.text(o.ids.length === 4 ? kit.prompt : '几件事，先后是什么？', 'left:28px;right:28px;top:122px;font-size:20px;line-height:1.62;font-weight:500');
      let game;
      let tries = 0;
      const on = (name, d) => {
        if (name !== 'answer') return;
        tries += 1;
        if (o.never) return;
        if (o.offline && tries === 1) {
          wait(o.wait, () => { game.model.fail(); game.kick(); });
          return;
        }
        wait(o.wait, () => {
          const s = contract.submit(data, d);
          state = check(state, s.payload, o.answer);
          peek();
          const r = contract.receipt(kit, data, state);
          if (r.all) state.run.words = [{ stop: 3, text: o.word }];
          const now = contract.question(kit, env.look, state);
          game.receipt(r);
          if (r.all) game.setWord(now.word);
          else game.setPeek(now.peek);
        });
      };
      game = createOrder({
        canvas: cv, clock: env.clock, look: env.look, pal: env.pal, reduced: env.reduced, area, on, solved: !!o.done,
        order: data.done.order, data,
      });
      const { model } = game;
      const L = game.layout;
      const X = 16 + L.cx;
      steps({
        game,
        model,
        at: (s, fn) => wait(s, () => { fn(); game.kick(); }),
        // 一根手指从 a 拖到 b
        drag: (t0, a, b, sec, keep) => {
          wait(t0, () => { model.down(a); game.kick(); });
          for (let i = 1; i <= 20; i += 1) wait(t0 + (sec * i) / 20, () => { model.drag([a[0] + ((b[0] - a[0]) * i) / 20, a[1] + ((b[1] - a[1]) * i) / 20]); game.kick(); });
          if (!keep) wait(t0 + sec + 0.02, () => { model.up(); game.kick(); });
        },
        row: (k) => [120, L.top + (k + 0.5) * L.h],
        tool: [X, L.top + 20],
        foot: [X, L.top + L.H + 30],
        sort: () => { model.g.s.forEach((s) => { s.slot = o.answer.indexOf(s.id); }); model.g.moved = true; },
      });
      return { free: () => game.free() };
    },
  };
}
const GO = 2.4; // 开场演完
const eight = 'abcdefgh'.split('');
const EVENTS = ['姑娘推门进来', '她坐下来，按了录音', '说完一句，停了很久', '船笛响了', '她跑下船去', '座位空了，带子还在转', '有人捡起它', '送到了失物招领处'];
const plain = Object.fromEntries(eight.map((id, i) => [id, EVENTS[i]]));
const many = (ids) => scene([2300, 9500], (s) => {
  s.at(GO, s.sort);
  s.at(3, () => s.model.run());
}, { ids, text: plain, answer: eight.slice(0, ids.length) });
const longText = Object.fromEntries(eight.map((id, i) => [id, `${i + 1}${LONG}`.slice(0, 40)]));

// 带图：样例主题的四张，图由 tests/playrun/v-3/shot.js 塞进网页；有的条有、有的没有、有的坏了
const P = (k) => (typeof window !== 'undefined' && window.V3_PICS ? window.V3_PICS[k] : '');
const PICS = { get a() { return P('tape-a'); }, get b() { return P('postcard'); }, get d() { return P('counter'); } };
const BROKEN = { get a() { return P('tape-a'); }, b: 'data:image/png;base64,AAAA', get d() { return P('radio'); } };

module.exports = {
  scenes: {
    pic: scene([2300], () => {}, { pics: PICS }),
    picHeld: scene([3300], (s) => s.drag(GO, s.row(0), s.row(2.6), 0.8, true), { pics: PICS }),
    picWrong: scene([5600], (s) => s.at(GO, () => s.model.run()), { pics: PICS }),
    picRight: scene([4500, 6100, 9000], (s) => { s.at(GO, s.sort); s.drag(3, s.tool, s.foot, 1, false); }, { pics: PICS }),
    picBroken: scene([2300], () => {}, { pics: BROKEN }),
    picLong: scene([2300], () => {}, { pics: { get a() { return P('clock'); }, get h() { return P('radio'); }, get b() { return P('tape-a'); }, get g() { return P('postcard'); } }, ids: ['h', 'c', 'a', 'f', 'b', 'g', 'e', 'd'], text: longText, answer: eight }),
    open: scene([400, 1300, 2300], () => {}),
    demo: scene([3300], (s) => s.at(GO, () => s.model.demo())),
    ready: scene([5300, 6100], (s) => {
      s.drag(GO, s.row(0), s.row(2), 0.6);
      s.at(5.3, () => s.model.demo());
    }),
    held: scene([3300], (s) => s.drag(GO, s.row(0), s.row(2.6), 0.8, true)),
    waiting: scene([4200], (s) => s.drag(GO, s.tool, s.foot, 0.9, true), { never: true }),
    wrong: scene([3500, 5600], (s) => s.drag(GO, s.tool, s.foot, 1, false)),
    // 一条一条露出来 · 手一动条就散
    peek: scene([2900, 3100, 3300, 3700, 4300], (s) => s.drag(GO, s.tool, s.foot, 1, false)),
    scatter: scene([5500, 5700, 6100], (s) => {
      s.drag(GO, s.tool, s.foot, 1, false);
      s.drag(5.6, s.row(0), s.row(1.4), 0.4, true);
    }),
    // 换了顺序再错，字跟着条走
    wrong2: scene([5600, 10000], (s) => {
      s.drag(GO, s.tool, s.foot, 1, false);
      s.drag(6, s.row(0), s.row(3), 0.6);
      s.at(7.2, () => s.model.run());
    }),
    // 上次答错过，重进再捋
    back: scene([2300, 5600], (s) => s.drag(GO, s.tool, s.foot, 1, false), { missed: true }),
    // 服务器没给字：只有材料的痕迹
    nopeek: scene([5600], (s) => s.drag(GO, s.tool, s.foot, 1, false), { peek: false }),
    // 网很慢，痕迹早就定住了，字照样浮出来
    slow: scene([8000, 12000], (s) => s.drag(GO, s.tool, s.foot, 1, false), { wait: 6 }),
    skip: scene([3900], (s) => {
      s.drag(GO, s.tool, s.foot, 0.6, false);
      s.at(3.3, () => s.game.skip());
    }),
    right: scene([3500, 5300, 6200, 9000], (s) => {
      s.at(GO, s.sort);
      s.drag(3, s.tool, s.foot, 1, false);
    }),
    retry: scene([5500, 6600, 12500], (s) => {
      s.drag(GO, s.tool, s.foot, 1, false);
      s.at(6, () => { s.model.down(s.row(1)); s.model.up(); });
      s.at(6.5, s.sort);
      s.at(7.2, () => s.model.run());
    }),
    offline: scene([2900, 4200], (s) => s.drag(GO, s.tool, s.foot, 0.8, true), { offline: true }),
    again: scene([200], () => {}, { done: true }),
    noword: scene([9000], (s) => {
      s.at(GO, s.sort);
      s.at(3, () => s.model.run());
    }, { word: '' }),
    long: scene([2300, 9500], (s) => {
      s.at(GO, s.sort);
      s.at(3, () => s.model.run());
    }, { ids: ['h', 'c', 'a', 'f', 'b', 'g', 'e', 'd'], text: longText, answer: eight, word: '听得见的声音' }),
    seven: many(['g', 'c', 'a', 'f', 'b', 'e', 'd']),
    eight: many(['h', 'c', 'a', 'f', 'b', 'g', 'e', 'd']),
    two: scene([2300, 8000], (s) => {
      s.at(GO, s.sort);
      s.at(3, () => s.model.run());
    }, { ids: ['b', 'a'], answer: ['a', 'b'], word: '渡口' }),
  },
};
