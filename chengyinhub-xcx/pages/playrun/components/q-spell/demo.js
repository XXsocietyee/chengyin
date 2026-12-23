'use strict';
// 每个状态一个 scene，给 scripts/dice-shot/shot.js 和 tests/playrun/m5-10/side.js 用。题只用样例《最后一件失物》和造的长字。
const { Clock } = require('../q-kit/clock.js');
const { Play } = require('./draw.js');
const contract = require('../q-shell/contract.js');
const judge = require('../../../../tests/playrun/m5/fake-judge.js');

const KEY = '渡口';
const KIT = { type: 'qa', mode: 'type', prompt: '捡到的地方：□□，末班船，靠窗的座位。', letterPool: { chars: ['渡', '口', '山', '上', '桥', '头', '车', '站'], answerLength: 2 } };
const slotsOf = (text, miss) => Array.from(text).map((c, i) => ({ i, kind: miss.indexOf(i) >= 0 ? 'BLANK' : /[\s·]/.test(c) ? 'SEPARATOR' : 'PREFILLED', ch: miss.indexOf(i) >= 0 ? '' : c }));
const BOARD = { type: 'hangman', inputMode: 'pool', title: '登记簿封皮上写着什么？', slots: slotsOf('失物招领处', [1, 3]), pool: ['物', '领', '人', '牌', '令', '勿', '头', '票'] };
const LONG = { type: 'hangman', inputMode: 'pool', title: '把登记簿上的这一行补完整，缺的字都在下面，一个字只能用一次，顺序别弄错了。', slots: slotsOf('末班船停了十一年·座位上的录音机还在转', [1, 4, 6, 9, 13, 16]), pool: Array.from('班了一座音还船停末位录机在转桥头车站山上口') };
const MAX = { type: 'hangman', inputMode: 'pool', title: LONG.title, slots: slotsOf('末班船停了十一年·座位上的录音机还在转·她在对岸等着有人把带子送过河去·听得见吗', [1, 4, 13]), pool: Array.from('班了的船停末位录机在转桥头车站山上口河对岸等着有人把带子') };
// 服务器带了残笔的：没有 stub 的那几份就是老题
const { stubs } = require('../../../../tests/playrun/spell-2/stubs.js');
const PORT = stubs({ type: 'hangman', inputMode: 'pool', title: KIT.prompt, slots: slotsOf('渡口', [0, 1]), pool: KIT.letterPool.chars }, '渡口');
const BOARD2 = stubs(BOARD, '失物招领处');
const V3 = require('../../../../tests/playrun/v-3/scenes.js'); // 键盘来字
const RUN = { enabled: true, judge: null };

/** 一张桌子：外壳那几件事（题面、判题、状态）在这里用最少的代码替一下 */
function table(env, kit, opt) {
  const o = Object.assign({ key: KEY, delay: 0.25 }, opt), W = env.W, H = env.H;
  const kai = env.look === 'paper' ? 'CyWenKai,"Kaiti SC",STKaiti,serif' : '-apple-system,"PingFang SC","Noto Sans SC",sans-serif';
  const say = env.text('', `left:28px;right:28px;font:500 14.5px/1.5 ${kai}`);
  const q = env.text(kit.prompt || kit.title, `left:28px;right:28px;top:122px;font:500 20px/1.62 ${kai}`);
  const y0 = Math.ceil(q.offsetTop + q.offsetHeight);
  say.style.top = `${y0 + 10}px`;
  let state = { run: RUN, stop: 2 }, fail = 0, phase = 'play', play = null;
  const data = () => contract.question(kit, env.look, state);
  const area = { w: W, h: H, top: y0 + 46, bottom: H - 40, dpr: env.dpr };
  const el = {}, clock = Clock({ clock: env.clock, reduced: env.reduced });
  const node = (k, css) => { if (!el[k]) { el[k] = env.root.ownerDocument.createElement('div'); env.root.appendChild(el[k]); } el[k].style.cssText = `position:absolute;${css}`; return el[k]; };
  const FONT = 'text-align:center;font-family:CyMaShan,STKaiti,"Kaiti SC",KaiTi,serif;';
  const out = {
    set(p) {
      if ('tray' in p) node('tray', p.tray);
      if (p.tiles) el.tray.innerHTML = p.tiles.map((t) => `<div style='position:absolute;${FONT}${t.style.replace(/'/g, '"')}'>${t.t}</div>`).join('');
      if (p.gaps) node('gaps', '').innerHTML = p.gaps.map((g) => `<div style='position:absolute;${g.style}'></div>`).join('');
      if ('pad' in p) node('pad', `left:0;top:0;border-radius:50%;z-index:3;${p.pad}`);
      if ('ghost' in p) { const g = node('ghost', p.ghost ? `z-index:4;${FONT}${p.ghost.style}` : 'display:none'); g.textContent = p.ghost ? p.ghost.t : ''; }
    },
    fire(name, d) {
      if (name === 'settle' && !contract.receipt(kit, data(), state).all) say.textContent = '船从哪儿开？';
      if (name === 'settle' && d.at) out.image = d;
      if (name !== 'answer') return;
      phase = 'judging';
      push();
      if (o.hang) return;
      clock.after(o.delay, () => {
        if (o.off) { fail += 1; phase = 'off'; say.textContent = '没交上'; push(); return; }
        const s = contract.submit(data(), d.answer);
        if (s.via === 'kit') { // 打字题：整份交
          const ok = s.detail.input.trim() === o.key;
          kit = Object.assign({}, kit, { attempts: (kit.attempts || 0) + 1, passed: ok });
          phase = ok ? 'right' : 'wrong';
          push();
          return;
        }
        state = judge.check(state, s.payload, o.key);
        phase = contract.receipt(kit, data(), state).all ? 'right' : 'wrong';
        push();
      });
    },
  };
  const push = () => play.apply(phase, contract.receipt(kit, data(), Object.assign({ fail }, state)));
  const cv = env.canvas(10, 10, 0, 0);
  cv.style.transition = 'none';
  play = Play({ canvas: cv, webgl: !o.flat, data: data(), area, look: env.look, pal: env.pal, reduced: env.reduced, clock, out });
  const { B } = play.state();
  cv.style.cssText = `position:absolute;left:${B.x}px;top:${B.y}px;width:${B.W}px;height:${B.H}px`;
  push();
  const me = {
    play,
    B,
    clock,
    wait: (s, fn) => clock.after(s, fn),
    /** 点下面的字块 */
    pick: (t) => { say.textContent = ''; play.tiles.tap(play.model.tiles.findIndex((b) => b.t === t && !b.v)); },
    back: (n) => play.tapGap(n),
    rubTo(k) { // 从左往右只抹到一半
      const v = play.model.vs[0], { B: b } = play.state();
      play.board.down(b.x + v.x / 2, b.y + v.y / 2);
      for (let j = 0; j <= 60; j += 1) play.board.move(b.x + (v.x + b.cw * k * j / 60) / 2, b.y + (v.y + b.ch * (j % 8 < 4 ? j % 4 : 4 - j % 4) / 4) / 2);
      play.board.up();
    },
    rub(n) { // 手指在第 n 个缺口上来回抹
      const v = play.model.vs[n], P = (j) => [B.x + (v.x + B.cw * (j % 2 ? 0.97 : 0.03)) / 2, B.y + (v.y + B.ch * (0.04 + 0.92 * j / 8)) / 2];
      play.board.down(...P(0));
      for (let j = 1; j <= 8; j += 1) { const a = P(j - 1), b = P(j); for (let k = 1; k <= 12; k += 1) play.board.move(a[0] + (b[0] - a[0]) * k / 12, a[1] + (b[1] - a[1]) * k / 12); }
      play.board.up();
    },
    sync: (kit2) => { kit = kit2; play.sync(data()); },
    free: () => play.free(),
  };
  return me;
}
/** 按时间排的一串动作 */
function script(kit, opt, steps) {
  return (env) => { const t = table(env, kit, opt); t.play.demo(); steps.forEach(([sec, fn]) => t.wait(sec, () => fn(t))); return t; };
}
const answer = (a, b, at) => [[at, (t) => t.pick(a)], [at + 0.2, (t) => t.pick(b)], [at + 0.5, (t) => t.rub(0)], [at + 0.7, (t) => t.rub(1)]];
const BAD = answer('渡', '头', 2.2), GOOD = answer('渡', '口', 2.2);

module.exports = {
  table,
  KIT, BOARD, LONG, MAX, PORT, BOARD2,
  scenes: {
    open: { at: [1900], mount: script(KIT, {}, []), proto: { at: 1900 } },
    board: { at: [2050, 2900], mount: script(BOARD, { key: '失物招领处' }, []) },
    boardRight: { at: [7600], mount: script(BOARD, { key: '失物招领处' }, answer('物', '领', 2.8)) },
    half: { at: [3000], mount: script(KIT, {}, [[2.2, (t) => t.pick('渡')], [2.5, (t) => t.rub(0)]]), proto: { js: "JN.test.spell.put('渡',0);JN.test.spell.scrub(0)", at: 800 } },
    filled: { at: [2900], mount: script(KIT, {}, [[2.2, (t) => t.pick('渡')], [2.4, (t) => t.pick('头')]]) },
    waiting: { at: [5200], mount: script(KIT, { hang: true }, GOOD) },
    wrong: { at: [3700, 4400, 5600], mount: script(KIT, {}, BAD), proto: { js: "JN.test.spell.put('渡',0);JN.test.spell.put('头',1);JN.test.spell.scrub(0);JN.test.spell.scrub(1)", at: { 3700: 700, 4400: 1300, 5600: 2400 } } },
    fixed: { at: [9000], mount: script(KIT, {}, BAD.concat([[6, (t) => t.back(1)], [6.3, (t) => t.pick('口')], [6.6, (t) => t.rub(1)]])) },
    right: { at: [7000], mount: script(KIT, {}, GOOD), proto: { js: "JN.test.spell.put('渡',0);JN.test.spell.put('口',1);JN.test.spell.scrub(0);JN.test.spell.scrub(1)", at: 2350 } },
    offline: { at: [5600], mount: script(KIT, { off: true }, GOOD) },
    long: { at: [2400], mount: script(LONG, {}, [[2.1, (t) => t.pick('班')], [2.2, (t) => t.pick('了')]]) },
    max: { at: [2400], mount: script(MAX, {}, []) },
    stub: { at: [1900], mount: script(PORT, {}, []), proto: { at: 1900 } },
    stubHalf: { at: [3000], mount: script(PORT, {}, [[2.2, (t) => t.pick('渡')], [2.5, (t) => t.rub(0)]]), proto: { js: "JN.test.spell.put('渡',0);JN.test.spell.scrub(0)", at: 800 } },
    stubWrong: { at: [4400], mount: script(PORT, {}, BAD), proto: { js: "JN.test.spell.put('渡',0);JN.test.spell.put('头',1);JN.test.spell.scrub(0);JN.test.spell.scrub(1)", at: 1300 } },
    stubBack: { at: [6400], mount: script(PORT, {}, BAD.concat([[6, (t) => t.back(1)]])) },
    stubRight: { at: [7000], mount: script(PORT, {}, GOOD), proto: { js: "JN.test.spell.put('渡',0);JN.test.spell.put('口',1);JN.test.spell.scrub(0);JN.test.spell.scrub(1)", at: 2350 } },
    stubBoard: { at: [2900], mount: script(BOARD2, { key: '失物招领处' }, []) },
    stubBoardWrong: { at: [6400], mount: script(BOARD2, { key: '失物招领处' }, answer('人', '领', 2.8)) },
    stubFlat: { at: [4400, 7000], mount: script(PORT, { flat: true }, GOOD) },
    // 键盘来字：格子数定了的，和不知道几个字的
    keyOpen: { at: [1900], mount: script(V3.ANY, {}, []) },
    keyTyping: { at: [3100], mount: script(V3.ANY, {}, V3.typing('渡口', 2.2, true)) },
    keyDone: { at: [3300], mount: script(V3.ANY, {}, V3.typing('渡口', 2.2)) },
    keyHalf: { at: [4100], mount: script(V3.ANY, {}, V3.typing('渡口边上', 2.2).concat([[3.6, (t) => t.rubTo(0.55)]])) },
    keyWrong: { at: [5600], mount: script(V3.ANY, {}, V3.typing('桥头', 2.2).concat([[3.4, (t) => t.rub(0)]])) },
    keyRight: { at: [4600, 7600], mount: script(V3.ANY, {}, V3.typing('渡口', 2.2).concat([[3.4, (t) => t.rub(0)]])) },
    keyLong: { at: [3400], mount: script(V3.ANY, {}, V3.paste(V3.LONG, 2.2).concat([[2.9, (t) => t.rub(0)]])) },
    keyEn: { at: [3400], mount: script(V3.ANY, {}, V3.paste(V3.EN, 2.2).concat([[2.9, (t) => t.rub(0)]])) },
    keyOff: { at: [5200], mount: script(V3.ANY, { off: true }, V3.typing('渡口', 2.2).concat([[3.4, (t) => t.rub(0)]])) },
    slotOpen: { at: [1900], mount: script(V3.BOARD, { key: '失物招领处' }, []) },
    slotTyping: { at: [2900], mount: script(V3.BOARD, { key: '失物招领处' }, V3.typing('物', 2.2, true)) },
    slotWrong: { at: [5900], mount: script(V3.BOARD, { key: '失物招领处' }, V3.typing('主领', 2.2).concat([[3.4, (t) => t.rub(0)], [3.6, (t) => t.rub(1)]])) },
    slotRight: { at: [7900], mount: script(V3.BOARD, { key: '失物招领处' }, V3.typing('物领', 2.2).concat([[3.4, (t) => t.rub(0)], [3.6, (t) => t.rub(1)]])) },
    slotMax: { at: [3200], mount: script(V3.MAX, {}, V3.paste('班了还岸', 2.2)) },
    keyFlat: { at: [3100, 7600], mount: script(V3.ANY, { flat: true }, V3.typing('渡口', 2.2).concat([[3.4, (t) => t.rub(0)]])) },
    flat: { at: [3000, 7000], mount: script(KIT, { flat: true }, GOOD) },
  },
};
