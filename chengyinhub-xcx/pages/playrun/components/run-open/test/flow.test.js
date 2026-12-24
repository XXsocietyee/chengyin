const handoff = require('../engine/handoff.js');
const test = require('node:test'), A = require('node:assert'), path = require('path');
const { fakeClock } = require('./kit/clock.js'), { world, NONE } = require('./kit/mount.js');
const { createOpen, leadSize, balance } = require('../engine/flow.js');
const { createDuel } = require('./kit/duel.js'), { run, STATES, LONG, CLUE } = require('../demo.js');

function rig(state, over) {
  const clock = fakeClock(), o = Object.assign({ W: 390, H: 844, look: 'stardust', reduced: false }, over), log = [], feels = [], dones = [], says = [];
  const s = STATES[state] || state, n = (s.run.start || { n: 11 }).n, duel = createDuel({ W: o.W, H: o.H, n });
  let bad = 0;
  const f = createOpen({ clock, io: { ui: q => { if (/NaN|undefined|Infinity/.test(JSON.stringify(q))) bad++; }, cue: (w, a, g) => { log.push([clock.now(), w, a, g]); if (a === 'say') says.push(g[0]); duel.cue(w, a, g); }, feel: x => feels.push(x), done: d => dones.push([clock.now(), d]), measure: fn => fn({ w: Math.min(334, o.W - 48), h: 111 }) } });
  const props = Object.assign({ show: true, run: s.run, data: s.data, pet: 'peng', geo: duel.geo() }, o);
  f.update(props);
  return { f, clock, log, feels, dones, says, duel, props, bad: () => bad, t0: 1000 };
}

test('开场两行大字；出手以后退下去', () => {
  const r = rig('请你掷');
  A.equal(r.f.ui.lead.length, 2); A.equal(r.f.ui.leadText, '跟我摇骰子，决定你的点数');
  r.f.update({ data: { step: 'roll' } }); A.equal(r.f.ui.bye, true);
  r.clock.run(400); A.equal(r.f.ui.mode, ''); A.equal(r.dones.length, 0);
});
test('手一按上骰子，两行大字马上退，引导接着出；拆掉以后喊了也没事', () => {
  const t = require('../engine/touched.js'), r = rig('请你掷'); r.clock.run(300); A.equal(r.f.ui.bye, false); t.fire(); A.equal(r.f.ui.bye, true); r.clock.run(220); A.equal(r.f.ui.mode, ''); A.ok(r.log.some(q => q[1] === 'guide' && q[2] === 'open')); r.f.free(); t.fire(); A.equal(r.f.state, 'free');
});
test('骰子还没停就拿到回执：不提前露出输赢', () => {
  const r = rig('请你掷'); r.f.update({ data: { step: 'roll' }, run: STATES['赢了给线索'].run }); r.clock.run(3000);
  A.equal(r.f.ui.mode, ''); A.equal(r.says.length, 0); A.ok(!r.log.length);
});
test('赢了：线索推到手里，点一下收起，再点没用', () => {
  const r = rig('赢了给线索'); r.clock.run(1500);
  A.equal(r.f.state, 'read'); A.equal(r.f.ui.paper.text, CLUE.replace('，', '，\n')); A.equal(r.f.ui.btn, '收进背包'); A.deepEqual(r.says, ['……拿去吧。']);
  r.f.keep(); r.f.keep(); r.f.keep(); r.clock.run(1700);      // 纸 600 毫秒掉完，宠物还要走回去
  A.equal(r.dones.length, 1); A.equal(r.dones[0][1].clue, true); A.equal(r.f.ui.mode, ''); A.equal(r.f.busy, 0);
});
test('推纸条到能点收下 ≤ 1350 毫秒；快进更快，一步不少', () => {
  const r = rig('赢了给线索'); while (r.f.state !== 'read') r.clock.run(16); const slow = r.clock.now() - 1000; A.ok(slow <= 1350, slow);
  const q = rig('赢了给线索'); q.f.hurry(); while (q.f.state !== 'read') q.clock.run(16); A.ok(q.clock.now() - 1000 < slow / 2);
  A.deepEqual(q.says, r.says); A.deepEqual(q.feels, r.feels);
});
test('一来就示范，五秒没动，纸条自己再示范一次；收下以后不再示范', () => {
  const r = rig('赢了给线索'); r.clock.run(1300); r.clock.run(1500); const at = r.f.ui.paper.css; let moved = 0, hot = 0;
  for (let i = 0; i < 400; i++) { r.clock.run(16); if (r.f.ui.paper.css !== at) moved++; if (r.f.ui.hot) hot++; }
  A.ok(moved > 20 && hot > 20); r.f.keep(); r.clock.run(1000); const n = r.log.length; r.clock.run(12000); A.equal(r.log.length, n); A.equal(r.clock.size(), 0);
});
test('输了：纸举起来再塞回去，发布者没写就不说话；没掷过也没线索的，只说一句', () => {
  const r = rig('输了收回去'); r.clock.run(300); A.equal(r.f.ui.mode, 'tuck'); r.clock.run(1700); A.deepEqual(r.says, []); A.equal(r.dones.length, 1); A.equal(r.dones[0][1].clue, false); A.ok(r.dones[0][0] - 1000 < 800); A.equal(r.f.ui.mode, '');
  const q = rig('输了本来就没线索'); q.clock.run(2000); A.deepEqual(q.says, ['没事，路上还有机会。']); A.equal(q.dones.length, 1);
});
test('输了：纸条举起来左右晃两下，摆正了再塞；一共还是 520 加 220', () => {
  const r = rig('输了收回去'), rot = []; let end = 0; for (let t = 0; t < 900; t += 16) { r.clock.run(16); const p = r.f.ui.paper, m = p && /rotate\((-?[\d.]+)deg\)/.exec(p.css); if (m) rot.push([r.clock.now() - 1000, +m[1]]); else if (rot.length && !end) end = r.clock.now() - 1000; }
  const w = rot.filter(q => q[0] < 530), side = []; w.forEach(q => { const k = Math.abs(q[1]) > 8 ? Math.sign(q[1]) : 0; if (k && k !== side[side.length - 1]) side.push(k); });
  A.equal(side.length >= 4, true, '来回 ' + side); A.ok(Math.abs(w[w.length - 1][1]) < 6, '没摆正就塞 ' + w[w.length - 1]); A.ok(end <= 800, String(end));
});
test('补几点只认回执：1～5 都补到 6，数字一点一点涨', () => {
  for (let n = 1; n < 6; n++) for (const look of ['stardust', 'paper', 'survival', 'cyber']) {
    const r = rig({ run: run({ n, ok: false }), data: { step: 'after' } }, { look }); r.clock.run(3000);
    A.deepEqual(r.log.filter(e => e[2] === 'face').map(e => e[3][0]), Array.from({ length: 6 - n }, (_, i) => String(n + 1 + i)));
    A.equal(r.says[0], `我分你 ${6 - n} 点。`); A.equal(r.feels.length, 6 - n); A.equal(r.dones.length, 1); A.equal(r.bad(), 0); A.ok(r.dones[0][0] - 1000 <= 1450, r.dones[0][0]);
  }
  // 点数小，但服务器说不用补：就不补
  const s = run({ n: 4, ok: false }); s.start.extra = 0; const r = rig({ run: s, data: { step: 'after' } }); r.clock.run(3000); A.ok(!r.log.some(e => e[2] === 'face'));
});
test('线索给不给只认回执：说赢了但没下发，就不出纸条', () => {
  const r = rig('赢了没线索'); r.clock.run(500); A.equal(r.f.ui.mode, ''); A.equal(r.dones.length, 1); A.equal(r.says.length, 0);
});
test('同一份回执来两次、迟到的旧状态：都不再演', () => {
  const r = rig('补到 6'); r.clock.run(400); r.f.update({ run: { ...STATES['补到 6'].run } }); r.clock.run(3000); r.f.update({ run: { ...STATES['补到 6'].run } }); r.clock.run(3000);
  A.equal(r.dones.length, 1); A.equal(r.says.length, 1);
  r.f.update({ run: run({ n: 14, ver: 0 }) }); r.clock.run(3000); A.equal(r.dones.length, 1);
});
test('减弱动态：步骤、话、震动一样不少，每步 ≤ 120 毫秒', () => {
  for (const k of ['赢了给线索', '输了收回去', '补到 6', '赢了没线索']) {
    const a = rig(k), b = rig(k, { reduced: true }); a.clock.run(2000); b.clock.run(1000); if (k === '赢了给线索') { a.f.keep(); b.f.keep(); a.clock.run(1000); b.clock.run(100); }
    A.equal(b.dones.length, 1, k); A.deepEqual(b.dones[0][1], a.dones[0][1]); A.deepEqual(b.says, a.says); A.deepEqual(b.feels, a.feels, k);
    if (k !== '赢了给线索') A.ok(b.dones[0][0] - 1000 <= 2 * 120 + 32, k + (b.dones[0][0] - 1000));
  }
});
test('中途藏起来、拆掉：不留定时器，不再发事件', () => {
  for (const k of Object.keys(STATES)) for (const how of ['hide', 'free']) { const r = rig(k); r.clock.run(200); how === 'hide' ? r.f.update({ show: false }) : r.f.free(); const d = r.dones.length, n = r.log.length; r.clock.run(9000); A.equal(r.clock.size(), 0, k + how); A.equal(r.dones.length, d); A.equal(r.log.length, n); }
});
test('五只宠物：名字不写死；没开掷骰什么都不出现', () => {
  const r = rig({ run: STATES['输了收回去'].run, data: { step: 'after', keep: '{pet}先收着。' } }, { pet: 'mashu', petName: '' }); A.deepEqual(r.says, ['麻薯先收着。']);
  const q = rig({ run: { v: 1, enabled: false }, data: { step: 'lead' } }); A.ok(!q.f.ui.mode);
});
test('四种宽度：纸条停的位置不出界、不压按钮；退镜头以后两颗骰子都在纸条上面', () => {
  for (const [W, H] of [[320, 568], [360, 740], [390, 844], [430, 932]]) {
    const r = rig('赢了给线索', { W, H }); r.clock.run(1500); r.duel.settle();
    const [, x, y] = r.f.ui.paper.css.match(/translate\(([\d.]+)px,([\d.]+)px\)/).map(Number), w = Math.min(334, W - 48);
    A.ok(x - w / 2 >= 20 && x + w / 2 <= W - 20); A.ok(y + 55.5 <= H - 88 - 10, 'btn'); A.equal(r.bad(), 0);
    const g = r.duel.geo(); A.ok(g.die.y + g.die.r <= y - 55 && g.rival.y + g.rival.r <= y - 55, `${W} die ${g.die.y}+${g.die.r} / ${y - 55}`);
    A.ok(leadSize(['跟我摇骰子', '决定你的点数'], W) * 6 <= W - 48); A.ok(leadSize(['一二三四五六七八九十一二'], W) >= 20);
  }
});
test('纸条断行：两行的断在标点后，多行的匀开，标点不在行首，外文按单词断', () => {
  A.equal(balance(CLUE, 21, 390), '录音机底下压着半张船票，\n日期是十一年前的今天。'); A.equal(balance('短的。', 21, 390), '短的。'); A.equal(balance(CLUE, 21, 320), '录音机底下压着\n半张船票，日期是\n十一年前的今天。');      // 数和量词不拆开；网页 320 宽一样
  for (const W of [320, 360, 390, 430]) for (const [t, z] of [[LONG, 18], [LONG + LONG, 16], [CLUE, 21], ['一二三四五六七八九十'.repeat(3), 21]]) {
    const n = Math.floor((Math.min(334, W - 48) - 44) / z), l = balance(t, z, W).split('\n'); A.equal(l.join(''), t); A.ok(l.every(x => [...x].length <= n && !/^[，。；：]/.test(x)), W + JSON.stringify(l)); A.ok([...l[l.length - 1]].length >= 3);
  }
  A.equal(balance('Meet me by the old window seat tonight, and bring the tape.', 21, 390), 'Meet me by the old\nwindow seat tonight,\nand bring the tape.');
});
test('矮屏：大字、数字都不压骰子；正常屏幕开场不动镜头', () => {
  for (const [W, H] of [[320, 568], [360, 640], [360, 740], [390, 844], [430, 932]]) {
    const r = rig('请你掷', { W, H }); if (H >= 844) A.ok(!r.log.length); r.duel.die.d = r.duel.view.near; r.duel.die.x = 0; r.duel.settle();
    const g = r.duel.geo().die, top = H - 44 - 2 * 1.24 * r.f.ui.leadSize; A.ok(g.y + g.r <= top + 3, `${W}x${H} ${g.y + g.r} / ${top}`);
  }
});
test('真组件：属性进、事件出；长线索字会收小；纸掉完才说演完', () => {
  const w = world(), m = w.mount(path.join(__dirname, '..'), { show: true, run: run({ n: 12, clue: LONG }), data: { step: 'after' }, look: 'paper', pal: 'yellow' });
  w.T.run(1600); A.equal(m.data.btn, '收进背包'); A.equal(m.data.paper.size, 18); m.call('onKeep'); A.equal(m.data.btn, ''); A.equal(m.of('done').length, 0, '纸还没收完'); w.T.run(700); A.equal(m.of('done').length, 1); A.equal(m.data.mode, ''); w.T.run(1300);
  A.ok(m.of('cue').every(c => c.who && c.do && Array.isArray(c.args))); A.ok(m.data.vars.includes('--pr-ink:#2E2416')); A.deepEqual(w.left(), NONE);
  m.detach(); w.T.run(9000); A.deepEqual(w.left(), NONE); w.end();
});
test('真组件：切到后台停在那一刻，回来接着演；做到一半收起、拆掉，什么都不剩', () => {
  const w = world(), dir = path.join(__dirname, '..');
  for (const k of Object.keys(STATES)) for (const t of [0, 200, 700, 1100, 3000]) {
    const m = w.mount(dir, { show: true, ...STATES[k] }); w.T.run(t); m.hide(); A.deepEqual(w.left(), NONE, k); const n = m.c.sets; w.T.run(60000); A.equal(m.c.sets, n);
    m.show(); w.T.run(100); m.set({ show: false }); w.T.run(700); A.deepEqual(w.left(), NONE, k + t); m.set({ show: true }); w.T.run(300); m.detach(); w.T.run(9000); A.deepEqual(w.left(), NONE); A.equal(m.c.late, undefined);
  }
  const m = w.mount(dir, { show: true, ...STATES['掷出 1'] }); w.T.run(400); m.hide(); w.T.run(60000); m.show(); A.equal(m.of('done').length, 0); w.T.run(1200); A.equal(m.of('done').length, 1); w.end();
});

test('递完纸条它自己走回老地方：看着不动走完；马上收下、走到一半收下，站在哪交给分点；位置不跳', () => {
  for (const at of [0, 300, 900, 4000]) {
    const r = rig('赢了给线索'); while (r.f.state !== 'read') r.clock.run(16);
    r.clock.run(at); r.f.keep(); r.clock.run(2200);
    const p = r.log.filter(q => q[1] === 'pet' && q[2] === 'place').map(q => q[3][0]), end = p[p.length - 1], home = r.duel.view.home;
    const now = handoff.stand('9000001:14'); A.ok(at < 4000 || (Math.abs(end.d - home.d) < 1e-6 && Math.abs(end.x - home.x) < 1e-6), at + ' 没走到'); A.deepEqual([now.d, now.x], [end.d, end.x]); A.ok(p.slice(1).every((q, i) => Math.hypot(q.d - p[i].d, q.x - p[i].x) < 2.2), at + ' 跳了一下'); A.equal(r.f.busy, 0); if (at === 4000) A.equal(r.duel.pet.act, 'sad');
  }
});
test('起步用的是这一格的站位，不是上一步留下的', () => {
  for (const k of ['赢了给线索', '输了收回去']) {
    const r = rig(k), g = r.duel.geo(); g.pet.x -= 30; r.f.update({ geo: g }); r.clock.run(40);
    if (k === '赢了给线索') { const p = r.log.find(q => q[2] === 'place')[3][0], x = 195 + p.x * r.duel.view.f / p.d; A.ok(Math.abs(x - g.pet.x) < 4, x + ' / ' + g.pet.x); }
    if (k === '输了收回去') { const x = +r.f.ui.paper.css.match(/translate\(([\d.-]+)px/)[1]; A.ok(Math.abs(x - (g.pet.x - 4.9 * r.duel.view.f / (r.duel.view.home.d - 1.2))) < 6, String(x)); }
  }
});
test('险胜：从 run-duel 说演完到「收进背包」不超过 1264（它按这个数留时间）', () => {
  const r = rig('赢了给线索'); let t = 0; while (!r.f.ui.btn && t < 3000) { r.clock.run(1); t++; } A.ok(t <= 1264, String(t));
});
test('收回去的纸：插进身子那几格越来越窄，不淡掉', () => {
  const r = rig('输了收回去'); r.clock.run(560); const s = []; while (r.f.ui.mode || s.length < 2) { r.clock.run(16); if (r.f.ui.paper) { s.push(r.f.ui.paper.wide); A.ok(!/opacity/.test(r.f.ui.paper.css)); } if (s.length > 80) break; }
  A.ok(s.some(w => w > 0 && w < s[0] * .85), s.join()); A.equal(s[s.length - 1], 0);
});
test('收纸条、塞纸条：都收完了才说演完；说完以后屏上没有纸、没有按钮', () => {
  for (const k of ['赢了给线索', '输了收回去']) {
    const r = rig(k); let left = 0; while (!r.dones.length && left < 6000) { r.clock.run(16); left += 16; if (r.f.state === 'read') { r.f.keep(); A.equal(r.f.ui.btn, ''); A.equal(r.dones.length, 0); r.clock.run(260); A.equal(r.dones.length, 0, k); } }
    A.equal(r.dones.length, 1, k); A.equal(r.f.ui.paper, null, k); A.ok(!r.f.ui.btn, k);
  }
});
