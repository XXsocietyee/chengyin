/* 八个小游戏的样例和自测。
   样例：require 它拿 frames，每个状态一份 view；ASK 是「问」要的句子样子。
   自测：node extra-demo.js。每个游戏赢一局、输一局（问是走完一遍），重放、退出、时长上限都过一遍。 */
const GAMES = { hop: require('./hop.js'), pose: require('./pose.js'), fit: require('./fit.js'), light: require('./light.js'), watch: require('./watch.js'), dice: require('./dice.js'), d20: require('./d20.js'), ask: require('./ask.js') };
const ASK = { open: '想问什么就问。', more: '讲完了，你自己再看看。', items: [
  { q: '你在这儿多久了？', say: '久到我自己也数不清。' },
  { q: '你最喜欢什么天？', say: '有风的天。你呢？', back: [{ t: '我也是', say: '那咱们一样。' }, { t: '我喜欢下雨', say: '下雨也好，安静。' }] },
  { q: '{pet}吵不吵？', say: '不吵，就是爱掉毛。' }
] };
const BTN = { type: 'btn' };
/* 会玩的和不会玩的：看着 state，给出这一刻的手势，没有就不动 */
const PAD = [[-.307, .535], [.307, .535], [-.52, .907], [.52, .907]], pad = i => ({ type: 'down', x: PAD[i][0], near: PAD[i][1] });
const holdTo = (s, on) => s.hold === on ? null : { type: 'hold', on };
const GOOD = {
  hop: s => s.st === 'you' && !s.fly ? pad(s.seq[s.k]) : null, pose: s => s.st === 'yes' ? BTN : null,
  fit: (s, v) => { const g = v.items[1]; return s.st === 'go' && !s.to ? { type: 'down', x: g.x, near: g.near - .108 } : null; },
  light: s => holdTo(s, s.st === 'count' || s.st === 'turn' && s.pet.pose !== 'walkr' && s.pet.pose !== 'walkf'),
  watch: s => s.st === 'wait' || s.st === 'run' && s.t - s.t0 >= 5000 ? BTN : null, dice: s => s.st === 'you' ? BTN : null, d20: s => s.st === 'wait' ? BTN : null,
  ask: s => s.st === 'you' ? { type: 'pick', i: 0 } : null
};
const POOR = {
  hop: s => s.st === 'you' && !s.fly ? pad((s.seq[s.k] + 1) % 4) : null, pose: s => s.st === 'mess' ? BTN : null, fit: () => null, light: s => holdTo(s, true),
  watch: s => s.st === 'wait' || s.st === 'run' && s.t - s.t0 >= 8000 ? BTN : null, dice: GOOD.dice, d20: GOOD.d20, ask: () => null
};
const start = (id, seed, o) => GAMES[id].start(Object.assign({ seed, leg: { play: id }, ask: ASK }, o));
/* 玩一局。each 每一步都看得到 state 和 view；tape 记下手势，能原样重放 */
function play(id, bot, seed, o, each) {
  const g = GAMES[id], tape = []; let s = start(id, seed, o);
  while (!s.over) { const v = g.view(s), ev = bot(s, v); if (each) each(s, v); if (ev) { tape.push([s.t, ev]); s = g.input(s, ev); } s = g.step(s, 16); }
  if (each) each(s, g.view(s)); return { s, tape };
}
function replay(id, tape, seed, o) { const g = GAMES[id]; let s = start(id, seed, o), i = 0; while (!s.over) { while (i < tape.length && tape[i][0] === s.t) s = g.input(s, tape[i++][1]); s = g.step(s, 16); } return s; }
const seedFor = (id, bot, win) => { for (let k = 1; k < 200; k++) if (play(id, bot, k).s.over.win === win) return k; return 0; };   // 看运气的：找一个这样收场的种子
/* 每个状态第一次出现时的样子：{游戏: {状态: view}} */
function frames(o) {
  const out = {};
  Object.keys(GAMES).forEach(id => { const f = out[id] = {}; [[GOOD[id], 'win'], [POOR[id], 'lose']].forEach(([bot, end]) => play(id, bot, id === 'dice' || id === 'd20' ? seedFor(id, bot, end === 'win') : 3, o, (s, v) => { const k = s.over ? end : s.st; if (!f[k]) f[k] = v; })); });
  return out;
}
module.exports = { GAMES, ASK, GOOD, POOR, start, play, replay, frames };

function test() {
  let bad = 0; const ok = (v, t) => { if (!v) { bad++; console.log('  不对：' + t); } }, same = (a, b) => JSON.stringify(a) === JSON.stringify(b), num = v => typeof v === 'number' && isFinite(v);
  const freeze = o => { if (o && typeof o === 'object' && !Object.isFrozen(o)) { Object.freeze(o); Object.keys(o).forEach(k => freeze(o[k])); } return o; };
  Object.keys(GAMES).forEach(id => {
    const g = GAMES[id], luck = id === 'dice' || id === 'd20', a = luck ? seedFor(id, GOOD[id], true) : 3, b = luck ? seedFor(id, POOR[id], false) : 3, acts = {};
    ok(g.id === id, id + ' 的 id'); ok(['start', 'input', 'step'].every(k => String(g[k]) === String(GAMES.hop[k])), id + ' 的小内核和别的不一样');
    const see = (s, v) => {
      const p = v.pet; acts[p.pose || p.act] = 1; ok(num(p.pos.x) && num(p.pos.near) && num(p.lift) && Math.abs(p.pos.x) <= 1 && p.pos.near > 0 && p.pos.near < 1.1, id + ' 宠物站到画面外 ' + JSON.stringify(p));
      v.items.forEach(q => ok(q.img && num(q.x) && num(q.near) && num(q.scale) && num(q.rot) && q.near > 0, id + ' 东西的位置 ' + JSON.stringify(q)));
      const id0 = v.fx.map(q => q.id); ok(new Set(id0).size === id0.length, id + ' 的效果编号重了'); if (v.end) ok(!v.btn && !v.hint && v.items[0].img === 'thing', id + ' 收场的样子');
    };
    const w = play(id, GOOD[id], a, null, see), l = play(id, POOR[id], b, null, see);
    ok(w.s.over.win === true, id + ' 没赢下来'); ok(l.s.over.win === false, id + ' 没输掉'); if (id !== 'fit' && id !== 'ask') ok(!l.s.over.late, id + ' 是拖到上限才输的');
    ok(same(replay(id, w.tape, a), w.s) && same(replay(id, l.tape, b), l.s), id + ' 重放不一样');
    for (let k = 1; k <= 40; k++) { const r = play(id, GOOD[id], k).s; ok(luck || r.over.win, id + ' 种子 ' + k + ' 照着玩也赢不了'); ok(r.t <= g.limit, id + ' 超时'); }
    const still = play(id, () => null, 5); ok(still.s.over.late && still.s.t === g.limit, id + ' 不动时没有在上限停下');
    const r = play(id, GOOD[id], a, { reduced: true }); ok(r.s.over.win === true, id + ' 减弱动态时赢不了');
    /* 不改旧的；一步跨很大也不坏；退出以后什么都不剩，再开一局和新的一样 */
    let s = freeze(start(id, a)); for (let i = 0; i < 120 && !s.over; i++) { const ev = GOOD[id](s, g.view(s)); if (ev) s = freeze(g.input(s, ev)); s = freeze(g.step(s, 50)); }
    ok(g.step(start(id, a), 1e9).over, id + ' 一步跨很大没有停下');
    let q = start(id, a); for (let i = 0; i < 40; i++) { const ev = GOOD[id](q, g.view(q)); if (ev) q = g.input(q, ev); q = g.step(q, 16); } q = g.input(q, { type: 'quit' });
    ok(q.over.stop && !q.q.length && !q.fx.length && g.step(q, 5000) === q && g.input(q, BTN) === q, id + ' 退出没退干净'); ok(same(play(id, GOOD[id], a).s, w.s), id + ' 退出后再开一局不一样');
    ok(Object.keys(acts).every(k => CLIP[k]), id + ' 用了动作表里没有的动作 ' + Object.keys(acts));
    /* 示范：一开始有；动过就收；五秒没动又有 */
    let hint = 0, back = 0, t = start(id, 5); for (let i = 0; i < 1500 && !t.over; i++) { if (g.view(t).hint) hint++; t = g.step(t, 16); } ok(hint, id + ' 一开始没有示范');
    if (id !== 'hop') { t = start(id, 5); let n = 0; for (let i = 0; i < 1500 && !t.over; i++) { const v = g.view(t), ev = !n && (id === 'light' ? v.hint && { type: 'hold', on: true } : id === 'fit' ? { type: 'move', x: .9, near: .9 } : GOOD[id](t, v)); if (ev) { t = g.input(t, ev); n = 1; if (id === 'light') t = g.input(t, { type: 'hold', on: false }); ok(!g.view(t).hint, id + ' 动过了示范还在'); } else if (n && v.hint) back = 1; t = g.step(t, 16); } if (id !== 'watch' && id !== 'd20') ok(back, id + ' 五秒没动没有再示范'); }
    console.log(id.padEnd(6) + '赢 ' + (w.s.t / 1000).toFixed(1) + ' 秒（种子 ' + a + '）  输 ' + (l.s.t / 1000).toFixed(1) + ' 秒（种子 ' + b + '）  上限 ' + g.limit / 1000 + ' 秒  ' + JSON.stringify(w.s.over));
  });
  /* 各自的规矩 */
  const { hop, light, dice, d20, ask } = GAMES;
  let h = start('hop', 3); while (h.st !== 'you') h = hop.step(h, 16); const n0 = h.seq.length; h = hop.step(h, 5100); ok(h.st === 'show' && h.seq.length === n0, 'hop 五秒没动没有再跳一遍');
  let k = light.input(start('light', 3), { type: 'hold', on: true }); while (k.st !== 'watch') k = light.step(k, 16); const m = k.miss; k = light.step(k, 150); ok(k.miss === m, 'light 回头那一下没留反应时间'); k = light.step(k, 60); ok(k.miss === m + 1, 'light 没抓到');
  ok(dice.prize === false && d20.prize === false, '骰子不发奖励'); let ties = 0; for (let i = 1; i <= 300; i++) play('dice', GOOD.dice, i, null, s => { if (s.a && s.a === s.b) ties++; }); ok(!ties, 'dice 打平了');
  const hit = new Set(); for (let i = 1; i <= 600; i++) { const r = play('d20', GOOD.d20, i, { leg: { dc: 11 } }).s.over; hit.add(r.n); ok(r.win === r.n >= 11, 'd20 门槛'); } ok(hit.size === 20, 'd20 有的面掷不到 ' + hit.size);
  ok(!ask.can({}) && !ask.can({ ask: { items: [] } }) && ask.can({ ask: ASK }) && ask.start({}).over, 'ask 没有句子还开着'); const talk = play('ask', GOOD.ask, 1).s.log; ok(talk.length === 10 && talk[9].t === ASK.more, 'ask 没走完');
  const f = frames(); console.log('样例画面 ' + Object.keys(f).map(g => g + ' ' + Object.keys(f[g]).join('/')).join('；'));
  console.log(bad ? bad + ' 处不对' : '全部通过'); return bad;
}
const { CLIP } = require('../../run-pet/clips.js');
if (typeof process !== 'undefined' && require.main === module) process.exitCode = test() ? 1 : 0;
