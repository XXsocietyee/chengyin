/* 只在 node 里跑：node test/mode.test.js。六个小游戏各赢一局、能输的输一局，路上的事，会说的话。小程序里没有谁引用它。 */
const assert = require('assert'), G = require('../games/index.js'), L = require('../leg.js'), W = require('../lines.js'), C = require('../cam.js'), space = require('../../run-pet/space.js'), { TABLE } = require('../../../core/haptic.js');
const LEG = { turn: { thing: 'gramo', part: 'crank' }, code: { thing: 'telegraph', part: 'knob' }, strike: { thing: 'clock', part: 'hand' }, catch: { thing: 'rail', part: 'rope', count: 7, item: 'card' }, hide: { thing: 'portico', part: 'wing', cover: 'column' }, toss: { thing: 'mailbox', part: 'stamp', count: 7 } };
/* 会玩的和不会玩的。每 32 毫秒看一眼，返回要喂进去的手势 */
const BOT = {
  turn: { win: (s, v, m) => { const p = scr(s, v.hint ? v.hint.at[0] : m.p); m.p = m.p || v.hint.at[0]; m.a = (m.a || 0) + .16; return [{ type: m.on ? 'move' : (m.on = 1, 'down'), x: p.x + Math.cos(m.a) * 60, y: p.y + Math.sin(m.a) * 60 }]; }, lose: null },
  code: { win: (s, v, m) => key(s, m, s.seq[s.k]), lose: (s, v, m) => key(s, m, 1 - s.seq[s.k]) },
  strike: { win: (s, v) => v.dial.hot && s.wait <= 0 ? [{ type: 'down', x: 200, y: 300 }] : [], lose: (s, v) => !v.dial.hot && s.wait <= 0 ? [{ type: 'down', x: 200, y: 300 }] : [] },
  catch: { win: s => { const q = s.its.filter(q => !q.bad && q.y < 15).sort((a, b) => a.y - b.y)[0]; return q ? [{ type: 'move', x: s.cam.w / 2 + q.x * s.cam.f / s.d, y: 600 }] : []; }, lose: (s, v, m) => [{ type: m.on ? 'move' : (m.on = 1, 'down'), x: s.cam.w / 2, y: 600 }] },
  hide: { win: s => s.st === 'pick' ? [{ type: 'down', x: s.cam.w * (s.at + .5) / 3, y: 400 }] : [], lose: s => s.st === 'pick' ? [{ type: 'down', x: s.cam.w * ((s.at + 1) % 3 + .5) / 3, y: 400 }] : [] },
  toss: { win: s => s.cur && !s.fly ? flick(s, 160) : [], lose: s => s.cur && !s.fly ? flick(s, 30) : [] }
};
const scr = (s, p) => ({ x: s.cam.w / 2 * (1 + p.x), y: s.cam.hor + (s.cam.foot - s.cam.hor) * p.near - p.lift * s.cam.tall * p.near });
const key = (s, m, long) => { if (s.st !== 'you') { m.t = 0; return []; } if (!s.t0) { if (s.t < (m.w || 0)) return []; m.t = s.t; return [{ type: 'down', x: 200, y: 300 }]; } if (s.t - m.t < (long ? 330 : 90)) return []; m.w = s.t + 120; return [{ type: 'up', x: 200, y: 300 }]; };
const flick = (s, dy) => [{ type: 'down', x: 195, y: 650, t: 0 }, { type: 'move', x: 195, y: 650 - dy / 2, t: 60 }, { type: 'up', x: 195, y: 650 - dy, t: 100 }];
function play(id, bot, o) {
  const g = G.get(id); let s = g.start(Object.assign({ seed: 7, w: 390, h: 844, leg: Object.assign({ play: id }, LEG[id]) }, o)), n = 0; const m = {}, log = [], feels = []; let fxi = 0;
  while (!s.over && n++ < 6000) { const v = g.view(s), was = JSON.stringify(s); bot(s, v, m).forEach(e => { log.push([s.t, e]); s = g.input(s, e); }); const b = JSON.stringify(s); const nx = g.step(s, 32); assert.strictEqual(JSON.stringify(s), b, id + ' step 改了传进来的状态'); assert(was); s = nx; s.fx.forEach(q => { if (q.i > fxi) { fxi = q.i; if (q.k === 'feel') feels.push(q.name); } });
    const all = JSON.stringify(g.view(s)); assert(!/null,null|NaN|Infinity/.test(all), id + ' view 里有坏数'); }
  return { s, log, feels };
}
const rows = [], checks = [], ok = (name, f) => { checks.push([name, f]); };
Object.keys(BOT).forEach(id => {
  ok(id + ' 赢 / 输 / 重放', () => {
    const a = play(id, BOT[id].win), b = BOT[id].lose && play(id, BOT[id].lose); assert(a.s.over && a.s.over.win, '没赢：' + JSON.stringify(a.s.over)); if (b) { assert(b.s.over && !b.s.over.win, '没输：' + JSON.stringify(b.s.over)); assert(b.s.fx.some(q => q.k === 'feel' && q.name === 'stomp'), '输了没震'); }
    [a, b].forEach(r => r && r.feels.forEach(n => assert(TABLE[n], '震动名字表里没有：' + n)));
    assert.strictEqual(JSON.stringify(play(id, BOT[id].win).s), JSON.stringify(a.s), '重放不一样');
    const g = G.get(id); assert.strictEqual(g.step(a.s, 50), a.s); assert.strictEqual(g.input(a.s, { type: 'down', x: 1, y: 1 }), a.s);
    return '赢 ' + (a.s.t / 1000).toFixed(1) + ' 秒，' + (b ? '输 ' + (b.s.t / 1000).toFixed(1) + ' 秒' : '不会输') + '，震 ' + [...new Set([...a.feels, ...(b ? b.feels : [])])].join(' ');
  });
  ok(id + ' 二十个种子、三种屏都能赢', () => { for (let i = 0; i < 20; i++) { const z = [[390, 844], [320, 568], [430, 932]][i % 3], r = play(id, BOT[id].win, { seed: i * 991, w: z[0], h: z[1] }); assert(r.s.over && r.s.over.win, '种子 ' + i + ' 屏 ' + z + ' 没赢：' + JSON.stringify(r.s.over)); } });
  ok(id + ' 没有时限：五分钟没人玩还停在示范', () => { const g = G.get(id); let s = g.start({ seed: 3, leg: Object.assign({ play: id }, LEG[id]) }), seen = 0, late = 0; while (!s.over && s.t < 300000) { s = g.step(s, 100); if (g.view(s).hint) { seen++; if (s.t > 240000) late++; } } assert(!s.over, '自己结束了 ' + s.t); assert(seen > 3 && late, '没有示范'); const r = g.start({ seed: 3, reduced: true, leg: LEG[id] }); let q = r, h = null; while (q.t < 20000 && !h) { q = g.step(q, 100); h = g.view(q).hint; } assert(h && h.still, 'reduced 时示范没停'); });
});
ok('turn 在屏幕哪儿画圈都算，来回蹭不算', () => { const g = G.get('turn'), go = f => { let s = g.start({ seed: 1, w: 320, h: 568, leg: LEG.turn }); for (let i = 0; i < 1500 && !s.over; i++) { const [x, y] = f(i); s = g.step(g.input(s, { type: i ? 'move' : 'down', x, y }), 32); } return !!s.over && s.over.win; }; [[80, 300], [160, 450], [240, 380]].forEach(c => assert(go(i => [c[0] + 55 * Math.cos(i * .16), c[1] + 55 * Math.sin(i * .16)]), String(c))); assert(!go(i => [100 + i % 8 * 15, 300]), '横着蹭也算了'); assert(!go(i => [160, 300 + (i % 2 ? 40 : 0)]), '上下抖也算了'); });
ok('路上：每件事只发生一次，顺序对', () => {
  let m = L.create(), got = []; for (let d = 400; d >= 0; d -= 3) { const r = L.update(m, { thing: 'gramo', part: 'crank', play: 'turn', m: d, m0: 400, arrived: d <= 0 }); m = r.mem; got.push(...r.events.map(e => e.k)); }
  assert.deepStrictEqual(got, ['chat', 'dig', 'near', 'here']);
  for (let i = 0; i < 30; i++) { const r = L.update(m, { thing: 'gramo', part: 'crank', play: 'turn', m: i % 2 ? 5 : 300, m0: 400 }); m = r.mem; assert.strictEqual(r.events.length, 0); assert.strictEqual(m.u, 1); }
  let j = L.create(); const r = L.update(j, { thing: 'gramo', part: 'crank', play: 'turn', m: 0, m0: 400, arrived: true }); assert.deepStrictEqual(r.events.map(e => e.k), ['dig', 'here']);
  assert.deepStrictEqual(L.update(L.create(), null).events, []); assert.deepStrictEqual(L.update(L.create(), {}).events, []);
  const g = L.update(L.create(), { thing: 'gramo', part: 'crank', play: 'turn', m: 100, m0: 400, got: true }); assert(!g.events.some(e => e.k === 'dig'));
});
ok('会说的话：没有地点名、剧情、示例文字、表情，气泡不过两行', () => {
  /* 「路过包子铺的时候，走慢一点。」是网页原句，业主定了用回它，所以不再拦「包子铺」 */
  const all = W.all(), bad = /示例|车站|咖啡|书店|照相馆|邮局|博物馆|公园|码头|外滩|街|凶手|真相|线索|结局|遗物|失物|阿蓬|豆芽|咕嘟|麻薯|绵绵|\{name\}|[\u{1F000}-\u{1FFFF}\u2600-\u27BF]/u;
  const x = all.filter(t => bad.test(t)); assert(!x.length, x.join(' ')); const long = all.map(t => t.replace('{pet}', '阿蓬')).filter(t => t.length > 28); assert(!long.length, '太长：' + long.join(' ')); return all.length + ' 句，最长「' + all.slice().sort((a, b) => b.length - a.length)[0] + '」';
});
ok('问答：十七条都在，跟当下有关的在前', () => { assert.strictEqual(W.QA.length, 17); const c = { thing: '留声机', verb: '一起摇', m: 200, voice: 'on' }; const a = W.asks(c).map(x => x.id); assert.strictEqual(a[0], 'what'); assert.strictEqual(a[1], 'far'); assert(W.asks({ m: null }).every(x => x.id !== 'far' && x.id !== 'what')); W.QA.forEach(x => assert(W.answer(x.id, c).lines.length)); });
ok('问答和网页 pet.js 的 KNOW 一字不差；走完一章三句都答得上，动作是说话', () => {
  const say = (id, c) => W.answer(id, c).lines.join(''), road = { thing: '留声机', verb: '一起摇', m: 200 }, end = { m: null, thing: '', end: true };
  const WEB = { sad: '先停下来，坐到有人的地方。给信得过的人打个电话，或者拨 12356，有人会听你说。', again: '好，让它再讲一遍。', pause: '好，先不讲。', play: '好，接着讲。', far: '还有 200 米。慢慢走，我不急。', story: '故事在那一页，我只管玩。', what: '留声机！到了咱俩一起摇。', spin: '看好了！', nap: '那我眯一会儿。', smell: '有饼干味。你藏了？', answer: '我知道也不说。到了你自己看。', hungry: '路过包子铺的时候，走慢一点。', tired: '那就坐会儿，我也趴一下。', who: '我叫{pet}。路我熟，就是偶尔会走丢。', cute: '再说一遍？', hi: '在呢，一直在你右边走。', where: '跟着我。' };
  assert.deepStrictEqual(Object.keys(WEB).sort(), W.QA.map(q => q.id).sort()); Object.keys(WEB).forEach(k => assert.strictEqual(say(k, road), WEB[k], k));
  assert.strictEqual(say('far', { m: 150 }), '还有 150 米，我闻到了。'); assert.strictEqual(say('far', { m: 0, arrived: true }), '就是这儿！'); assert.strictEqual(say('what', Object.assign({}, road, { m: 0, arrived: true })), '留声机！来，一起摇。'); assert.strictEqual(say('what', Object.assign({}, road, { verb: '' })), '留声机！到了咱俩看看往哪边走。');
  assert.strictEqual(say('what', end), '这一段走完了，歇会儿？'); ['far', 'where'].forEach(k => assert.strictEqual(say(k, end), '这一章走完啦。')); const ids = W.asks(end).map(q => q.id); ['what', 'far', 'where'].forEach(k => { assert(ids.includes(k), k); assert.strictEqual((W.answer(k, end).do.act || 'talk'), 'talk', k); });
  assert(!W.asks({ m: 0, arrived: true, thing: '大钟' }).some(q => q.id === 'where'));
});
ok('大件怎么动：转侧的钥匙还剩一个圈高，路牌朝人转更宽、背过去换另一面，放映机两层光，减弱动态停在原样', () => {
  const M = require('../move.js'), A = require('assert'), at = (id, mv, o) => M.draw(id, Object.assign(M.create(), o && o.m), mv, { t: 1, date: new Date(0), ...o }).layers, one = (l, n) => l.find(q => q.pic.endsWith('-' + n)), Q = Math.PI / 2;
  A(Math.abs(one(at('robot', { a: Q, v: 3 }), 'key').sy - 1.9 / 3.4) < .01); A(Math.abs(one(at('robot', { a: 0 }), 'key').sy - 1) < .001);
  const rest = one(at('sign', { a: 0 }), 'a').sx, near = one(at('sign', { a: 2 * Math.PI - .1 }), 'a').sx; A(near > .95 && rest > .95, near + ' ' + rest); A(one(at('sign', { a: Math.PI }), 'b') && !one(at('sign', { a: Math.PI }), 'a'));
  A(Math.abs(one(at('projector', {}, { m: { beam: .34 } }), 'beam').alpha - .5644) < .001); A(!one(at('gramo', {}), 'shine') && one(at('gramo', { a: 1, v: 3 }), 'shine')); A.strictEqual(one(at('gramo', { a: 2, v: 3 }, { still: 1 }), 'arm').rot, one(at('gramo', { a: 0 }), 'arm').rot);
});
ok('有图的都有名字，吊牌的名字取得出来', () => { const { PARTS, RATIO } = require('../parts.js'); Object.keys(PARTS).filter(k => k !== 'column').forEach(k => assert(W.ON[k], k)); Object.keys(RATIO).filter(k => k.startsWith('p:')).forEach(k => assert(W.PN[k.slice(2)], k)); assert.strictEqual(W.tagOf('tag:小铃铛'), '小铃铛'); assert.strictEqual(W.tagOf('p:tag:小铃铛'), '小铃铛'); assert.strictEqual(W.tagOf('crank'), ''); assert.strictEqual(W.tagOf(null), ''); assert.strictEqual(W.partName('tag:小铃铛'), '小铃铛'); assert.strictEqual(W.partName('needle'), '唱针'); });
ok('问话：数回原来第几句；只认这一站问话送的那件', () => { const l = { ask: { items: [{ q: '甲', say: '一' }, { q: '乙' }, { q: '丙', say: '三' }] } }; assert.deepStrictEqual([0, 1, 2].map(k => L.asked(l, k)), [0, 2, -1]); assert.strictEqual(L.asked(null, 0), -1); assert.strictEqual(L.asked({}, 0), -1); const r = { items: [{ stop: 2, id: 'a' }, { stop: 3, from: 'ask', id: 'b' }] }; assert.strictEqual(L.given(r, 2), null); assert.strictEqual(L.given(r, '3').id, 'b'); assert.strictEqual(L.given(null, 3), null); assert.strictEqual(L.given({}, 3), null); });
ok('换算和 space.js 一致', () => [[390, 844], [320, 568], [430, 932]].forEach(z => { const c = C.make(z[0], z[1]), v = space.view(space.VIEW.play ? 'play' : 'arrive', z[0], z[1]); [16, 20, 30].forEach(d => { const p = C.put(c, d, 2, 0, 3, 5), a = space.toScreen(v, p), b = C.px(c, d, 2, 0); assert(Math.abs(a.x - b.x) < .01 && Math.abs(a.y - p.lift * a.tall - b.y) < .01, z + ' ' + d); }); }));
module.exports = { play, BOT, LEG, rows };
if (typeof process !== 'undefined' && require.main === module) { G.load().then(() => { checks.forEach(([name, f]) => { try { const r = f(); rows.push([name, '过', r || '']); } catch (e) { rows.push([name, '没过', e.message.split('\n')[0]]); } }); rows.forEach(r => console.log(r[1] + '\t' + r[0] + (r[2] ? '\t' + r[2] : ''))); if (rows.some(r => r[1] !== '过')) process.exit(1); }); }
