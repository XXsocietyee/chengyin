const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const dir = path.join(__dirname, '../../../pages/playrun/components/story-die');
const M = require(path.join(dir, 'model.js'));
const draw = require(path.join(dir, 'draw.js'));
const { states, RUN } = require(path.join(dir, 'demo.js'));
const { contrast } = require('../../../pages/playrun/skins/index.js');
const { LOOKS, PALS } = require('../../../pages/playrun/core/look.js');
const mini = require('./mini-wx.js');
const wxml = fs.readFileSync(path.join(dir, 'index.wxml'), 'utf8');

const rigs = [];
/* 示范是一直转的计时器：每条跑完都让组件离开，进程才退得掉 */
test.afterEach(() => { rigs.splice(0).forEach((r) => r.life('detached')); });
/* 跑真的 index.js；观察器和量位置由测试手动给 */
function rig(given, rect) {
  global.Behavior = (b) => b;
  const def = mini.load((C) => { global.Component = C; delete require.cache[require.resolve(path.join(dir, 'index.js'))]; require(path.join(dir, 'index.js')); });
  const live = [];
  const env = {
    io(c, o) { const x = { o, on: true, relativeToViewport(m) { x.m = m; return x; }, observe(sel, cb) { x.sel = sel; x.cb = cb; }, disconnect() { x.on = false; } }; live.push(x); return x; },
    query() { const q = { select: () => q, boundingClientRect: (cb) => { q.cb = cb; return q; }, exec: () => q.cb(rect === undefined ? { left: 100, top: 300, width: 34 } : rect) }; return q; },
  };
  const r = mini.create(def, env);
  Object.assign(r.c.data, given);
  r.life('attached');
  r.life('ready');
  r.acts = () => r.c.events.filter((e) => e[0] === 'act').map((e) => e[1]);
  r.count = (type) => r.acts().filter((a) => a.type === type).length;
  r.done = () => r.c.events.filter((e) => e[0] === 'done').length;
  r.see = (near, any) => live.filter((x) => x.on).forEach((x) => x.cb({ intersectionRatio: x.m ? near : any === undefined ? near : any }));
  r.html = () => JSON.stringify(mini.expand(mini.parse(wxml), r.c.data, []));
  r.live = live;
  rigs.push(r);
  return r;
}
const text = (l) => l.head.map((p) => (p.br ? '\n' : p.t)).join('') + l.tail;

/* ---------- 排版 ---------- */
test('句尾：句号让位给骰子，引号、叹号、问号、省略号留着，骰子和前一个字绑在一起', () => {
  const tail = (t) => M.layout(t, true).tail;
  assert.equal(tail('落在阿蓬头上。'), '上');
  assert.equal(tail('落在阿蓬头上。 '), '上');
  assert.equal(tail('「听得见。」'), '见。」');
  assert.equal(tail('别走！'), '走！');
  assert.equal(tail('是谁？！'), '谁？！');
  assert.equal(tail('后来……'), '来……');
  assert.equal(tail('他说：“好！”'), '“好！”');
  assert.equal(tail('好。'), '好');
  assert.equal(tail('OK.'), 'OK.');
});
test('句尾只有标点也有地方放骰子；空文字不报错', () => {
  assert.equal(M.layout('。', true).tail, '');
  assert.deepEqual(M.layout('', true), { head: [], tail: '' });
  assert.deepEqual(M.layout(null, false).head, []);
});
test('行首不出现收尾标点，行尾不出现左引号；字一个不丢', () => {
  ['架子顶上轻轻响了一声，有张纸条飘下来，落在阿蓬头上。', '她说：「放这儿吧。我每天都把它擦一遍。」', 'It says "hello, world" to 阿禾 at 7:50, 十七号。', '他（她）走了——再也没回来……', '甲'.repeat(80) + '！！！！'].forEach((s) => {
    const p = M.pieces(s);
    assert.equal(p.map((x) => x.t).join(''), s);
    p.forEach((x) => {
      assert.ok(!/^[，。、；：！？”’」』）》…—,.!?)]/.test(x.t), '行首标点 ' + x.t);
      assert.ok(!/[“‘「『（《(]$/.test(x.t), '行尾左括号 ' + x.t);
      assert.ok(Array.from(x.t).length <= 12);
    });
  });
});
test('表情不拆开，换行照旧', () => {
  assert.deepEqual(M.pieces('👩‍🚀好👍🏽').map((x) => x.t), ['👩‍🚀', '好', '👍🏽']);
  assert.deepEqual(M.pieces('一\n二').map((x) => x.br), [false, true, false]);
});
test('入口、藏住、点数三种样子，正文那几格一模一样', () => {
  const at = (s) => { const r = rig({ show: true, data: { ...states['mid-lose'].data, state: s } }); const v = r.c.data.v; return JSON.stringify([v.head, v.tail]); };
  assert.equal(at('idle'), at('opening'));
  assert.equal(at('idle'), at('done'));
});

/* ---------- 服务器状态 ---------- */
test('fromRun：能掷才是入口；没定不给点数；定了给点数；没轮到、没开掷骰都没有', () => {
  const f = (k, kind) => M.fromRun(RUN[k], { kind: kind || 'mid', text: '甲。' });
  assert.equal(f('路上可以掷').state, 'idle');
  assert.equal(f('没轮到'), null);
  assert.equal(M.fromRun({ enabled: false }, {}), null);
  assert.equal(M.fromRun(null, {}), null);
  const ask = f('路上没过，问要不要重掷');
  assert.equal(ask.state, 'opening');
  assert.equal(ask.die, null);
  assert.equal(f('没有幸运，没过就定了').miss, RUN['没有幸运，没过就定了'].miss);
  assert.equal(f('路上可以掷', 'end'), null);
  assert.equal(f('结尾可以掷', 'end').state, 'idle');
  assert.equal(f('遗憾', 'end').miss, '');
});
test('输赢只认 die.ok：点数再高，服务器说没过就是没过；缺了 ok 两样都不接', () => {
  const lose = { kind: 'mid', state: 'done', text: '甲。', die: { kind: 'mid', total: 99, need: 1, ok: false }, miss: '没找着。' };
  const r = rig({ show: true, data: lose });
  assert.deepEqual(r.c.data.v.miss.map((l) => l.t), ['没找着。']);
  assert.equal(r.count('side-ready'), 0);
  const q = rig({ show: true, data: { ...lose, die: { kind: 'mid', total: 99 } } });
  assert.deepEqual(q.c.data.v.miss.map((l) => l.t), []);
  assert.equal(q.count('side-ready'), 0);
  assert.equal(rig({ show: true, data: { ...lose, die: null } }).c.data.v.slot, '');
});
test('没轮到的那一段是普通正文，句号还在', () => {
  const r = rig(states['mid-none']);
  assert.equal(text(r.c.data.v), states['mid-none'].data.text);
  assert.ok(!r.html().includes('sd__die'));
  assert.equal(rig({ show: false, data: states['mid-idle'].data }).c.data.v, null);
});
test('放在第几段：从 1 数，超了落在最后一段', () => {
  assert.deepEqual([[3, 1], [3, 3], [3, 9], [3, 0], [3, null], [0, 1]].map((a) => M.lineIndex(...a)), [0, 2, 2, 0, 0, -1]);
});

/* ---------- 点 ---------- */
test('连点十次只发一次，带位置；页面改回 idle 才能再点', () => {
  const r = rig(states['mid-idle']);
  for (let i = 0; i < 10; i += 1) r.c.onOpen();
  assert.equal(r.count('open-roll'), 1);
  assert.deepEqual(r.acts()[0], { type: 'open-roll', payload: { kind: 'mid', from: { x: 100, y: 300, w: 34 } } });
  assert.deepEqual(r.c.events.filter((e) => e[0] === 'feel').map((e) => e[1].name), ['press']);
  const idle = states['mid-idle'].data;
  r.c.give({ data: { ...idle } });   // 页面因为别的事刷了一次，还是 idle：不解锁
  r.c.onOpen();
  assert.equal(r.count('open-roll'), 1);
  r.c.give({ data: { ...idle, state: 'opening' } });
  r.c.onOpen();
  assert.equal(r.count('open-roll'), 1);
  assert.ok(r.html().includes('is-hole') && !r.html().includes('sd__hit'));
  r.c.give({ data: { ...idle, state: 'idle' } });
  r.c.onOpen();
  assert.equal(r.count('open-roll'), 2);
});
test('量不到位置照样发，from 为空不编', () => {
  const r = rig(states['mid-idle'], null);
  r.c.onOpen();
  assert.equal(r.acts()[0].payload.from, null);
});
test('结尾：点一下和滑到底停稳，合起来只发一次', () => {
  const r = rig(states['end-idle']);
  r.c.arrive(); r.c.onOpen(); r.c.arrive();
  assert.deepEqual(r.acts().map((a) => a.payload.kind), ['end']);
  const m = rig(states['mid-idle']);
  m.c.arrive();
  assert.equal(m.count('open-roll'), 0);
});
test('掷完的、藏着的都点不动', () => {
  ['mid-opening', 'mid-win', 'mid-lose', 'end-win'].forEach((k) => { const r = rig(states[k]); r.c.onOpen(); r.c.arrive(); assert.equal(r.count('open-roll'), 0, k); });
});

/* ---------- 露出来 ---------- */
test('露出来只发一次 mid-seen；重复进出、刷新都不再发；掷过的不发', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const r = rig(states['mid-idle']);
  assert.deepEqual(r.live[0].m, { top: -130, bottom: -220 });
  r.see(0.5, 1); assert.equal(r.count('mid-seen'), 0);
  r.see(1); t.mock.timers.tick(M.SEEN - 1); assert.equal(r.count('mid-seen'), 0); t.mock.timers.tick(1); assert.equal(r.count('mid-seen'), 1);
  r.see(0); r.see(1);
  r.c.give({ data: { ...states['mid-idle'].data } });
  r.pageLife('hide'); r.pageLife('show'); r.see(1); t.mock.timers.tick(5000);
  assert.equal(r.count('mid-seen'), 1);
  const d = rig(states['mid-lose']); d.see(1); t.mock.timers.tick(5000); assert.equal(d.count('mid-seen'), 0);
});

/* ---------- 掷完 ---------- */
test('眼前掷完没过：点数、没过时那句长出来，演完发一次 done', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const r = rig(states['mid-idle']);
  r.c.onOpen();
  r.c.give({ data: { ...states['mid-idle'].data, state: 'opening' } });
  r.c.give({ data: states['mid-lose'].data });
  assert.equal(r.c.data.v.num, 9);
  assert.equal(r.c.data.grown, false);
  t.mock.timers.tick(32); assert.equal(r.c.data.grown, true); assert.equal(r.done(), 0);
  t.mock.timers.tick(770); assert.equal(r.done(), 1);
  r.c.give({ data: { ...states['mid-lose'].data } }); t.mock.timers.tick(2000);
  assert.equal(r.done(), 1);
});
test('过了：放一次支线；重进页面直接是点数，事件一个不少', () => {
  ['mid-win', 'mid-crit', 'mid-lucky'].forEach((k) => {
    const r = rig(states[k]);
    assert.equal(r.c.data.v.num, states[k].data.die.total);
    assert.equal(r.count('side-ready'), 1); assert.equal(r.done(), 1);
    r.c.give({ data: { ...states[k].data } });
    assert.equal(r.count('side-ready'), 1); assert.equal(r.done(), 1);
  });
  const e = rig(states['end-win']); assert.equal(e.count('side-ready'), 0); assert.equal(e.done(), 1);
});
test('重进页面没过的：点数和那句都在，不再长一遍', () => {
  const r = rig(states['mid-lose']);
  assert.equal(r.c.data.grown, true); assert.equal(r.done(), 1); assert.ok(r.html().includes('柜子底下'));
});
test('减弱动态：不示范、不生长、事件一个不少', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const r = rig({ ...states['mid-idle'], reduced: true });
  r.see(1); t.mock.timers.tick(20000);
  assert.ok(r.c.sets.every((s) => !s.rot)); assert.equal(r.count('mid-seen'), 1);
  r.c.onOpen(); assert.equal(r.count('open-roll'), 1);
  r.c.give({ data: states['mid-lose'].data }); assert.equal(r.done(), 1); assert.equal(r.c.data.grown, true);
  const e = rig({ ...states['end-idle'], reduced: true }); assert.deepEqual(e.c.data.way, M.rolled(1));
});
test('离开页面：计时器和观察器都停', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const r = rig(states['mid-idle']); r.see(1); r.life('detached');
  const n = r.c.sets.length; t.mock.timers.tick(30000);
  assert.equal(r.c.sets.length, n); assert.ok(r.live.every((x) => !x.on));
});

/* ---------- 示范 ---------- */
test('示范的时刻：露出来 2.38 秒，之后每隔 2.38 秒（网页 3.4 秒一轮，前七成不动）；看不见、点过了、减弱动态都没有', () => {
  assert.equal(M.hintAt({ on: 1000, last: null }, 'idle', false), 3380);
  assert.equal(M.hintAt({ on: 1000, last: 3000 }, 'idle', false), 5380);
  assert.equal(M.hintAt({ on: 9000, last: 3000 }, 'idle', false), 9000);
  assert.equal(M.hintAt({ on: null, last: 3000 }, 'idle', false), null);
  ['busy', 'hole', 'done', ''].forEach((s) => assert.equal(M.hintAt({ on: 1, last: null }, s, false), null));
  assert.equal(M.hintAt({ on: 1, last: null }, 'idle', true), null);
});
test('示范真的动：歪过去、落回来，没点再来；一碰就停，重新数；离屏不动', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const r = rig(states['mid-idle']);
  const wags = () => r.c.sets.filter((s) => s.rot === -16).length;
  r.see(1); t.mock.timers.tick(2379); assert.equal(wags(), 0);
  t.mock.timers.tick(1); assert.equal(wags(), 1); assert.equal(r.c.data.rot, -16);
  for (let i = 0; i < 4; i += 1) t.mock.timers.tick(272);
  assert.equal(r.c.data.rot, 0);
  t.mock.timers.tick(2280); assert.equal(wags(), 1);
  t.mock.timers.tick(200); assert.equal(wags(), 2);
  r.c.onTouch(); assert.equal(r.c.data.rot, 0);
  t.mock.timers.tick(2280); assert.equal(wags(), 2);
  t.mock.timers.tick(200); assert.equal(wags(), 3);
  r.see(0); t.mock.timers.tick(30000); assert.equal(wags(), 3); assert.equal(r.c.data.rot, 0);
});
test('结尾骰子跟着手指滚进来，两头对得上原型', () => {
  assert.deepEqual(M.rolled(0), { x: -270, rot: -480, op: 0.25 });
  assert.deepEqual(M.rolled(1), { x: 0, rot: 0, op: 1 });
  const r = rig(states['end-idle']); r.see(0.5); assert.deepEqual(r.c.data.way, { x: -135, rot: -240, op: 0.63 });
});

/* ---------- 颜色 ---------- */
test('点数对它压到的每个面 ≥ 3:1（四主题 × 五配色 × 赢输幸运）', () => {
  let n = 0; let low = 99;
  LOOKS.forEach((l) => PALS.forEach((p) => ['mid-win', 'mid-lose', 'mid-lucky'].forEach((k) => {
    const f = draw.face(l, p, states[k].data.die);
    f.grounds.forEach((g) => { const c = contrast(f.num, g); low = Math.min(low, c); n += 1; assert.ok(c >= 3, [l, p, k, c.toFixed(2)].join(' ')); });
  })));
  assert.equal(n, 120);
  console.log('点数对比度最低 ' + low.toFixed(2) + ':1，共 ' + n + ' 处');
});
test('赢、输、幸运三种颜色各不相同；图里没有数字', () => {
  LOOKS.forEach((l) => PALS.forEach((p) => {
    const f = ['mid-win', 'mid-lose', 'mid-lucky'].map((k) => draw.face(l, p, states[k].data.die));
    assert.equal(new Set(f.map((x) => x.edge)).size, 3, l + p + ' 边');
    // 浅的骰子点数自己变绿变红；深的点数留本色，看边
    assert.ok(f[0].num !== f[1].num || f.slice(0, 2).every((x) => contrast(x.edge, x.grounds[0]) >= 2), l + p + ' 输赢看不出来');
    f.forEach((x) => assert.ok(!decodeURIComponent(x.bg).includes('<text')));
  }));
});

/* ---------- 规矩 ---------- */
test('组件不发请求、不直接震动、不写死宠物；换宠物名字跟着换', () => {
  const src = ['index.js', 'model.js', 'draw.js', 'index.wxml'].map((f) => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n');
  assert.ok(!/wx\.(request|vibrate)|阿蓬|peng|示例文字|@keyframes/.test(src));
  const r = rig({ show: true, pet: 'mian', data: { ...states['mid-lose'].data, text: '落在{pet}头上。', miss: '{pet}绕了一圈回来。' } });
  const two = rig({ show: true, pet: 'mian', data: { ...states['mid-lose'].data, miss: '纸条飘走了。\n{pet}把伞拖到亮处。' } });
  assert.deepEqual(two.c.data.v.miss.map((l) => l.t), ['纸条飘走了。', '绵绵把伞拖到亮处。']); assert.equal(two.html().split('sd__miss').length - 1, 2, '一行一段');
  assert.ok(r.html().includes('落在绵绵头上')); assert.deepEqual(r.c.data.v.miss.map((l) => l.t), ['绵绵绕了一圈回来。']);
});
test('点按区 ≥ 44px（按最窄的 320 宽算）', () => {
  const css = fs.readFileSync(path.join(dir, 'index.wxss'), 'utf8');
  const hit = /\.sd__hit\{[^}]*width:(\d+)rpx; height:(\d+)rpx/.exec(css);
  assert.ok(+hit[1] * 320 / 750 >= 44, hit[1] + 'rpx'); assert.ok(+hit[2] * 320 / 750 >= 44);
});

/* ---------- 合同样例 ---------- */
test('合同里每一份样例都接得住：入口只跟 canRoll 走，点数只跟定了的那颗走', () => {
  const all = JSON.parse(fs.readFileSync(path.join(__dirname, '../../../../contract/dice-run/samples.json'), 'utf8'));
  const names = Object.keys(all);
  assert.ok(names.length >= 21);
  names.forEach((k) => ['mid', 'end'].forEach((kind) => {
    const run = all[k].data || all[k];
    const d = M.fromRun(run, { kind, text: '甲。' });
    const die = run[kind];
    const want = run.enabled === false ? null : die ? (die.final ? 'done' : 'opening') : run.canRoll === kind ? 'idle' : null;
    assert.equal(d && d.state, want, k + kind);
    const r = rig({ show: true, data: d || { kind, text: '甲。' } });
    if (want === 'done') assert.equal(r.c.data.v.num, die.total, k);
    else assert.ok(!r.c.data.v || r.c.data.v.num === null, k);
  }));
});

test('跟过来的那句挂在不是正文的一段后面：说了要自己让边，就带上 sd-lone；跟在正文里的不带', () => {
  const v = (lone) => { const r = rig({ show: true, look: 'paper', pal: 'red', data: { kind: 'mid', state: 'idle', text: '留言条的背面还有一行字', lone } }); return r.c.data.v.lone }
  assert.equal(v(true), true); assert.equal(v(undefined), false)
})
