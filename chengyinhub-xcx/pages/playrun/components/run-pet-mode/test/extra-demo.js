/* 八个小游戏的样例和自测。
   样例：require 它，frames() 给出每个游戏每个状态的 view；ASK 是「问」要的句子样子。
   自测：node extra-demo.js。每个赢一局、输一局（问是走完一遍），重放、退出、没有时限、三种屏、减弱动态、示范都过一遍。 */
const G = require('../games/index.js'), C = require('../cam.js'), { SAY } = require('../lines.js'), { CLIP } = require('../../run-pet/clips.js');
const ASK = { open: '想问什么就问。', more: '讲完了，你自己再看看。', items: [
  { q: '你在这儿多久了？', say: '久到我自己也数不清。' },
  { q: '你最喜欢什么天？', say: '有风的天。你呢？', back: [{ t: '我也是', say: '那咱们一样。' }, { t: '我喜欢下雨', say: '下雨也好，安静。' }] },
  { q: '{pet}吵不吵？', say: '不吵，就是爱掉毛。' }
] };
const LEG = { hop: { thing: 'gate', part: 'key' }, pose: { thing: 'camera', part: 'film' }, fit: { thing: 'frame', part: 'lens' }, light: { thing: 'tree' }, watch: { thing: 'clock' }, dice: { thing: 'crate' }, d20: { thing: 'safe', part: 'coin' }, ask: { thing: 'radio', ask: ASK } }, IDS = Object.keys(LEG);
const SCREENS = [[390, 844], [320, 568], [430, 932]], BTN = { type: 'btn' };
/* 会玩的和不会玩的：看着 state 给出这一刻的手势，没有就不动。「对」和「问」不会输，没有不会玩的 */
const pad = (s, i) => { const p = s.pads[i], q = C.px(s.cam, p[0], p[1], .4); return { type: 'down', x: q.x, y: q.y }; }, hold = (s, on) => !s.hold === !on ? null : { type: 'hold', on };
const land = s => s.die.on && s.t - s.die.t0 >= 1700 ? { type: 'land' } : null;   // 组件那颗骰子停稳了
const GOOD = {
  hop: s => s.st === 'you' && !s.fly ? pad(s, s.seq[s.k]) : null, pose: s => s.st === 'yes' ? BTN : null,
  fit: s => { if (s.st !== 'go' || s.to) return null; const q = C.px(s.cam, s.gd, s.gx, 0); return { type: 'down', x: q.x, y: q.y - 46 }; },
  light: s => hold(s, s.st === 'count'), watch: s => s.st === 'wait' || s.st === 'run' && s.t - s.t0 >= s.goal * 1000 ? BTN : null,
  dice: s => s.st === 'you' ? BTN : null, d20: s => s.st === 'wait' ? BTN : land(s), ask: s => s.st === 'you' ? { type: 'pick', i: 0 } : null
};
const POOR = {
  hop: s => s.st === 'you' && !s.fly ? pad(s, (s.seq[s.k] + 1) % 4) : null, pose: s => s.st === 'mess' ? BTN : null, fit: null, light: s => hold(s, true),
  watch: s => s.st === 'wait' || s.st === 'run' && s.t - s.t0 >= 8000 ? BTN : null, dice: GOOD.dice, d20: GOOD.d20, ask: null
};
const start = (id, seed, o) => G.get(id).start(Object.assign({ seed, w: 390, h: 844, leg: Object.assign({ play: id }, LEG[id]) }, o));
/* 玩一局。each 每一步看得到 state 和 view；tape 记下手势，能原样重放 */
function play(id, bot, seed, o, each) {
  const g = G.get(id), tape = []; let s = start(id, seed, o);
  while (!s.over) { if (s.t > 300000) throw new Error(id + ' 五分钟没玩完'); if (each) each(s, g.view(s)); const ev = bot(s); if (ev) { tape.push([s.t, ev]); s = g.input(s, ev); } s = g.step(s, 32); }
  if (each) each(s, g.view(s)); return { s, tape };
}
function replay(id, tape, seed) { const g = G.get(id); let s = start(id, seed), i = 0; while (!s.over) { while (i < tape.length && tape[i][0] === s.t) s = g.input(s, tape[i++][1]); s = g.step(s, 32); } return s; }
const seedFor = (id, bot, win) => { if (id !== 'dice' && id !== 'd20') return 3; let k = 1; while (k < 200 && play(id, bot, k).s.over.win !== win) k++; return k; };   // 看运气的：找一个这样收场的种子
/* 每个状态第一次出现时的样子：{游戏: {状态: view}} */
function frames(o) {
  const out = {};
  IDS.forEach(id => { const f = out[id] = {}; [[GOOD[id], 'win'], [POOR[id], 'lose']].forEach(([bot, end]) => bot && play(id, bot, seedFor(id, bot, end === 'win'), o, (s, v) => { const k = s.over ? end : s.st; if (!f[k]) f[k] = v; })); });
  return out;
}
module.exports = { ASK, LEG, GOOD, POOR, start, play, replay, frames };

function test() {
  let bad = 0; const ok = (v, t) => { if (!v) { bad++; console.log('  不对：' + t); } }, json = JSON.stringify, num = v => typeof v === 'number' && isFinite(v);
  const freeze = o => { if (o && typeof o === 'object') { Object.freeze(o); Object.keys(o).forEach(k => freeze(o[k])); } return o; };
  IDS.forEach(id => {
    const g = G.get(id), luck = id === 'dice' || id === 'd20', a = seedFor(id, GOOD[id], true), b = POOR[id] && seedFor(id, POOR[id], false);
    ok(g && g.id === id && G.can(start(id, 1).leg), id + ' 没登记上');
    const see = (s, v) => {
      const p = v.pet; ok(p.hide || CLIP[p.act || p.pose[0]], id + ' 没有这个动作 ' + json(p)); ok(Math.abs(p.pos.x) <= 1 && p.pos.near > 0 && p.pos.near <= 1.15, id + ' 宠物站到画面外 ' + json(p));
      v.things.forEach(q => ok(['x', 'near', 'scale', 'wide', 'lift'].every(k => num(q[k])) && (q.img || q.text), id + ' 东西 ' + json(q))); ok(new Set(v.things.map(q => q.id)).size === v.things.length, id + ' 东西的 id 重了');
      ok(v.fx.every((q, i) => !i || q.i > v.fx[i - 1].i) && v.fx.every(q => q.k !== 'say' || SAY[q.say]), id + ' 的 fx'); ok(!/null,null|NaN/.test(json(v)), id + ' 有坏数'); if (v.over) ok(!v.btn && !v.hint, id + ' 收场了还留着按钮');
    };
    const w = play(id, GOOD[id], a, null, see), l = POOR[id] && play(id, POOR[id], b, null, see);
    ok(w.s.over.win === true, id + ' 没赢下来'); if (l) { ok(l.s.over.win === false, id + ' 没输掉'); ok(l.s.fx.some(q => q.k === 'feel' && q.name === 'stomp'), id + ' 输了没震'); }
    ok(json(replay(id, w.tape, a)) === json(w.s) && (!l || json(replay(id, l.tape, b)) === json(l.s)), id + ' 重放不一样');
    SCREENS.forEach(([W, H], z) => { for (let k = 1; k <= 10; k++) for (const reduced of [false, true]) { const r = play(id, GOOD[id], k * 991 + z, { w: W, h: H, reduced }, k === 1 ? see : null).s; ok(luck ? r.over : r.over.win, id + ' 屏 ' + W + ' 种子 ' + k + (reduced ? ' 减弱动态' : '') + ' ' + json(r.over)); } });
    /* 没有时限：五分钟没人玩也不结束，一直有示范（跳是从头再跳一遍，木头人是数的时候） */
    let s = start(id, 5), top = 0; while (!s.over && s.t < 300000) { if (g.view(s).hint && s.t > 240000 || id === 'hop' && s.t > 240000 && s.st === 'show') top++; s = g.step(s, 100); } ok(!s.over, id + ' 没人玩自己结束了 ' + s.t); ok(top, id + ' 等久了没有示范');
    /* 不改传进来的；中途丢下不管，再开一局和新的一样 */
    let q = freeze(start(id, a)); for (let i = 0; i < 60 && !q.over; i++) { const ev = GOOD[id](q); if (ev) q = freeze(g.input(q, ev)); q = freeze(g.step(q, 50)); } ok(json(play(id, GOOD[id], a).s) === json(w.s), id + ' 退出后再开一局不一样');
    ok(g.step(w.s, 50) === w.s && g.input(w.s, BTN) === w.s, id + ' 收场了还能动');
    console.log(id.padEnd(6) + '赢 ' + (w.s.t / 1000).toFixed(1) + ' 秒  ' + (l ? '输 ' + (l.s.t / 1000).toFixed(1) + ' 秒' : '不会输') + '  五分钟不动还在  ' + json(w.s.over));
  });
  /* 各自的规矩 */
  const until = (g, s, f) => { while (!s.over && !f(s)) s = g.step(s, 16); return s; }, hop = G.get('hop'), light = G.get('light'), dice = G.get('dice'), d20 = G.get('d20'), ask = G.get('ask'), watch = G.get('watch');
  let h = until(hop, start('hop', 3), s => s.st === 'you'); const n = h.seq.length; h = hop.step(h, 5100); ok(h.st === 'show' && h.seq.length === n, 'hop 停手五秒没有再跳一遍');
  let k = until(light, light.input(start('light', 3), { type: 'hold', on: true }), s => s.st === 'watch'); k = light.step(k, 150); ok(!k.miss, 'light 回头那一下没留反应时间'); k = light.step(k, 64); ok(k.miss === 1, 'light 没抓到');
  const NAMES = require('../../../core/haptic.js').TABLE; IDS.forEach(id => [GOOD[id], POOR[id]].forEach(bot => bot && play(id, bot, 3, null, s => s.fx.forEach(q => ok(q.k !== 'feel' || NAMES[q.name], id + ' 震动名字表里没有：' + q.name)))));
  let w = start('watch', 3); w = watch.input(w, BTN); w = watch.step(w, 120000); ok(!w.over && w.st === 'run', 'watch 没按停就替他停了');
  let a = until(ask, start('ask', 3), s => s.st === 'you'); const c0 = C.px(a.cam, a.prop.d, a.prop.x, a.prop.top / 2); a = ask.input(a, { type: 'down', x: c0.x, y: c0.y }); ok(a.prop.hop === 1 && a.st === 'you', 'ask 点那样东西没抖');
  let ties = 0; for (let i = 1; i <= 60; i++) play('dice', GOOD.dice, i, null, s => { if (s.a && s.a === s.b) ties++; }); ok(!ties, 'dice 打平了');
  const hit = new Set(); for (let i = 1; i <= 400; i++) { const r = play('d20', GOOD.d20, i, { leg: { dc: 11 } }).s.over; hit.add(r.n); ok(r.win === r.n >= 11, 'd20 门槛'); } ok(hit.size === 20, 'd20 有的面掷不到');
  { const a = d20.input(start('d20', 3), BTN); ok(d20.step(a, 5900).die.on && !d20.step(a, 6100).die.on, 'd20 骰子一直没停时没有自己往下走'); }
  { const a = dice.input(start('dice', 3), BTN); ok(dice.step(a, 1650).die.on && !dice.step(a, 1650).a, 'dice 没停稳就出数了'); const b = dice.step(a, 1760); ok(!b.die.on && b.a === b.die.n && b.a >= 1 && b.a <= 6, 'dice 1.7 秒没停稳'); }
  let d = start('d20', 1); const p = C.px(d.cam, d.D, d.dx, 2); d = d20.input(d, { type: 'down', x: p.x, y: p.y }); ok(d.st === 'roll', 'd20 点骰子没反应');
  ok(!ask.can({}) && !ask.can({ ask: { items: [] } }) && ask.start({}).over, 'ask 没有句子还开着'); const log = play('ask', GOOD.ask, 1).s.log; ok(log.length === 10 && log[9].t === ASK.more, 'ask 没走完');
  const f = frames(); console.log('样例画面 ' + IDS.map(g => g + ' ' + Object.keys(f[g]).join('/')).join('；')); console.log(bad ? bad + ' 处不对' : '全部通过');
  if (bad) throw new Error('自测没过');
}
if (typeof require === 'function' && require.main === module) test();
