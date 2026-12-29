'use strict';
// 按下去就有反应、等服务器不像死了、手动着不 setData。真的外壳加真的题组件，假时钟（../feel/phone.js）。node --test tests/playrun/q-quick/quick.test.js
const test = require('node:test'), A = require('node:assert'), fs = require('fs'), path = require('path');
const { ready } = require('../feel/phone.js'), { ONE, SEND } = require('./hands.js'), W = require('../m5-0/wx.js');
const { Wait } = require('../../../pages/playrun/components/q-shell/wait.js');
const Q = path.join(__dirname, '../../../pages/playrun/components'), KINDS = Object.keys(ONE);
const on = async (name, fn, more) => { const P = await ready(name, ONE[name], 16, more); try { return await fn(P); } finally { P.free(); } };
const sent = (P) => P.acts.filter((a) => a[1].type === 'check' || a[1].type === 'kitaction' || a[1].type === 'side');
const send = async (P, name) => { await SEND[name]({ kid: P.kid, go: P.go, dn: (p) => P.down(p), mv: (p) => P.move(p), up: (p) => P.up(p) }); for (let i = 0; i < 300 && !P.asked(); i += 1) await P.go(16); A.ok(P.asked(), `${name} 没交出去`); };
const see = (P, cls) => P.env.find(P.s, (n) => (` ${n.at.class || ''} `).includes(` ${cls} `));
const lose = (P, same) => { if (P.asked()[1].type === 'check') P.lost = (P.lost || 0) + 1; else P.kit = Object.assign({}, P.kit, { failureSeq: P.kit.failureSeq + 1 }); const p = P.props(); if (same) p.data.same = P.kit.failureSeq; P.s.setProps(p); };
const read = (f) => fs.readFileSync(path.join(Q, f), 'utf8');

/* ---------- 一、能点的都有按下样子 ---------- */
test('外壳每颗按钮：落下就变（不等 50 毫秒）、落下就震', () => {
  const all = []; const go = (L) => L.forEach((n) => { if (n.at && (n.at.bindtap || n.at.catchtap)) all.push(n); if (n.kids) go(n.kids); }); go(W.parse(read('q-shell/index.wxml')));
  A.ok(all.length >= 8, `只找到 ${all.length} 颗`);
  all.forEach((n) => { const s = `${n.at.bindtap || n.at.catchtap} ${n.at.class}`; A.strictEqual(n.at['hover-class'], 'is-press', s); A.match(String(n.at['hover-start-time']), /^(0|\{\{dice \? 0 : 50\}\})$/, s); A.strictEqual(n.at.bindtouchstart, 'onPress', s); });
  const css = read('q-shell/index.wxss'), press = /([^{}]*is-press[^{}]*)\{([^}]*)\}/.exec(css); A.match(press[2], /opacity:\.6/); A.doesNotMatch(press[2], /transform/);
  ['qs__back', 'qs__hint', 'qs__retry', 'qs__go', 'qs__tip'].forEach((c) => A.ok(press[1].includes(c), c));
});
KINDS.forEach((name) => test(`${name}：手一落下就震，震一下，不等服务器；减弱动态也有明暗`, async () => {
  for (const reduced of [false, true]) await on(name, async (P) => {
    const L = P.keys(), k = name === 'spell' ? L.find((x) => /放进空里/.test(x.name)) : L[0]; P.feels.length = 0; P.take(); const t0 = P.now();
    P.down([k.w ? k.x : 195, k.y], name === 'spell' ? { k: 0 } : null); A.deepStrictEqual(P.feels, [[t0, 'touch']]);
    let ink = P.take(); await P.go(64); ink += P.take(); A.ok(ink.length, `${name} 按下去画面没变`);
    if (reduced && ['choice', 'match', 'story'].includes(name)) A.match(ink, /"nod":"soft"/);
  }, { reduced });
}));
test('返回、提示、继续：落下那一刻震，点成了不再震第二下', async () => {
  await on('choice', async (P) => {
    P.feels.length = 0; P.env.tap(P.s, 'qs__back'); P.env.tap(P.s, 'qs__hint'); A.deepStrictEqual(P.feels.map((x) => x[1]), ['press', 'press']);
    P.kid().onPick({ currentTarget: { dataset: { i: 2 } } }); await P.go(600); P.judge(); await P.go(6000); A.strictEqual(P.s._m.view().ph, 'read');
    P.feels.length = 0; P.env.tap(P.s, 'qs__go'); A.deepStrictEqual(P.feels.map((x) => x[1]), ['next']); A.ok(P.done);
  });
});

/* ---------- 二、三、等服务器 ---------- */
KINDS.forEach((name) => test(`${name}：等的时候连点五下只发一次，每一下都有回应；0.6 秒才算在等；8 秒给「再交一次」，连点也只再发一次`, async () => on(name, async (P) => {
  await send(P, name); const t0 = P.asked()[0], n = sent(P).length; let quiet = 0;
  while (P.now() - t0 < 1500) { if (!quiet && P.s.data.st.wait) quiet = P.now() - t0; await P.go(16); }
  A.ok(quiet >= 590 && quiet <= 625, `${quiet}`); A.strictEqual(see(P, 'qs__wait').length, 0, '不出三个点');
  const r = name === 'match' && P.kid().r.boxes().right[0], p = r ? [r.x + r.w / 2, P.kid().top + r.y + r.h / 2] : [195, 420];   // 连线别的条还能拿：点正在等的那一条
  for (let i = 0; i < 5; i += 1) { const f = P.feels.length; P.take(); P.down(p, name === 'spell' ? { k: 2 } : null); P.up(p); A.ok(P.feels.length > f && /"nod":"down"/.test(P.take()), `第 ${i + 1} 下没回应`); await P.go(120); }
  // 题组件就算又报了同一份，外壳也不再发
  const d = sent(P)[n - 1][1].payload, same = { choice: { index: 0 }, 'choice-dot': { index: 2 }, image: { index: 0 }, story: { index: 0 } }[name] || d.payload || d.detail;
  for (let i = 0; i < 5; i += 1) P.s.onAnswer({ detail: { answer: same } });
  A.strictEqual(sent(P).length, n);
  while (P.now() - t0 < 7950) await P.go(16); A.strictEqual(see(P, 'qs__retry').length, 0);
  await P.go(100); A.strictEqual(see(P, 'qs__retry').length, 1); const was = JSON.stringify(sent(P)[n - 1][1]);
  for (let i = 0; i < 5; i += 1) { P.env.tap(P.s, 'qs__retry'); await P.go(100); } await P.go(1500);
  A.strictEqual(sent(P).length, n + 1); A.strictEqual(JSON.stringify(sent(P)[n][1]), was, '再交的和原来一样');
  A.strictEqual(see(P, 'is-wait').length, 1, '按钮停在按下的样子');
})));
KINDS.forEach((name) => test(`${name}：没发出去，服务器认得同一次的自己再来一回，只一回；认不准的不自己发`, async () => {
  await on(name, async (P) => {
    await send(P, name); const n = sent(P).length; await P.go(50); lose(P, true); A.strictEqual(P.s._m.view().ph, 'judging'); await P.go(700); A.strictEqual(sent(P).length, n);
    await P.go(200); A.strictEqual(sent(P).length, n + 1); A.strictEqual(JSON.stringify(sent(P)[n][1]), JSON.stringify(sent(P)[n - 1][1]));
    lose(P, true); await P.go(50); A.strictEqual(P.s._m.view().ph, 'off'); A.strictEqual(see(P, 'qs__retry').length, 1); await P.go(3000); A.strictEqual(sent(P).length, n + 1);
  });
  await on(name, async (P) => { await send(P, name); if (P.asked()[1].type === 'check') return; const n = sent(P).length; await P.go(50); lose(P, false); await P.go(3000); A.strictEqual(sent(P).length, n); A.strictEqual(P.s._m.view().ph, 'off'); });
}));
test('Wait：三个口。自己再发的那一回算在同一个 8 秒里；快到点了不再自己发', () => {
  const w = Wait(); w.start(100); w.start(500); A.ok(!w.quiet(699) && w.quiet(700)); A.strictEqual(w.due(100), 700); A.ok(w.lost(900, true)); A.ok(w.on()); w.start(1700); A.ok(w.late(8100)); A.ok(!w.lost(1800, true)); A.ok(!w.on());
  w.start(0); A.ok(!w.lost(100, false)); w.start(0); A.ok(!w.lost(7500, true)); w.start(0); w.back(); A.ok(!w.quiet(9999) && !w.due(5));
});
test('提示：点了还没回来，按钮停在按下的样子，再点不多发；回来就松开', async () => on('order', async (P) => {
  const n = () => P.acts.filter((a) => a[1].type === 'hint').length; P.env.tap(P.s, 'qs__hint'); await P.go(700); A.strictEqual(see(P, 'is-wait').length, 1); P.env.tap(P.s, 'qs__hint'); A.strictEqual(n(), 1);
  const p = P.props(); p.data.hints = ['看看纸上的线。']; P.s.setProps(p); await P.go(50); A.strictEqual(see(P, 'is-wait').length, 0); A.strictEqual(P.s.data.st.msg, '看看纸上的线。');
}));

/* ---------- 六、手指动的时候不 setData ---------- */
const DRAG = { choice: 0, 'choice-dot': 0, image: 0, spell: 2, order: 0, sorting: 1, match: 4, story: 0 };
KINDS.forEach((name) => test(`${name}：手指动 60 下，一次 setData 都没有`, async () => on(name, async (P) => {
  const k = P.keys()[DRAG[name]], x = k.w ? k.x : 195; P.down([x, k.y], name === 'spell' ? { k: 0 } : null); await P.go(32); P.trips.length = 0;
  for (let i = 1; i <= 60; i += 1) { P.move([x + Math.sin(i / 9) * 30, k.y + i * 4]); await P.go(16); }
  A.deepStrictEqual(P.trips.filter((t) => t[0] === 'setData').map((t) => t[2]), []);
})));
test('排序：捋着的时候判定回来，只送判定那一次，别的等手停', async () => on('order', async (P) => {
  const t = P.kid().data.toolKey, y = t.y + 40; P.down([334, y]); let told = false; P.trips.length = 0;
  for (let i = 1; i <= 90; i += 1) { P.move([334, y + i * 3]); await P.go(16); if (!told && P.asked()) { told = true; P.judge(); } }
  A.ok(told); const L = P.trips.filter((x) => x[0] === 'setData').map((x) => x[2].join()); A.ok(L.length <= 2 && L.every((x) => /receipt/.test(x)), L.join(' | '));
}));
test('选字：在匾上来回摸，也不 setData', async () => on('spell', async (P) => {
  const k = P.keys()[0]; P.down([k.x - 60, k.y]); await P.go(32); P.trips.length = 0; for (let i = 1; i <= 60; i += 1) { P.move([k.x - 60 + i * 3, k.y + Math.sin(i / 4) * 50]); await P.go(16); }
  A.deepStrictEqual(P.trips.filter((t) => t[0] === 'setData').map((t) => t[2]), []);
}));
test('选字在普通页面：渲染层自己挪那块字，手指照样报给逻辑层', () => {
  const w = W.wxs(read('q-spell/drag.wxs')), st = {}, told = [], put = [], own = { getState: () => st, callMethod: (n, e) => told.push([n, e.touches[0].clientX]), selectComponent: (s) => ({ setStyle: (o) => put.push([s, o.transform]) }) };
  const mv = (x, y) => w.move({ type: 'touchmove', timeStamp: 1, touches: [{ identifier: 1, clientX: x, clientY: y }], changedTouches: [{ identifier: 1, clientX: x, clientY: y }] }, own);
  w.grip('100,600', '', own); mv(103, 602); A.strictEqual(put.length, 0); mv(110, 560); A.deepStrictEqual(put, [['.qs__h', 'translate(10.0px,-66.0px) scale(1.12)']]); w.grip('', '100,600', own); mv(150, 500); A.strictEqual(put.length, 1); A.deepStrictEqual(told.map((x) => x[1]), [103, 110, 150]);
  A.match(read('q-spell/index.wxml'), /change:grip="\{\{drag\.grip\}\}"[\s\S]*catchtouchmove="\{\{drag\.move\}\}"/);
});
test('选字在 Skyline：拿着的那块字走共享变量，也不 setData', () => {
  const now = [], at = require(path.join(Q, 'q-spell/sky.js'))({ shared: (value) => ({ value }), timing: (v) => v }), c = { renderer: 'skyline', applyAnimatedStyle: (s, f) => { now.push([s, f]); } };
  A.ok(at.ok(c)); A.ok(!at.ok({ renderer: 'webview' })); at.bind(c); A.strictEqual(now[0][1]().transform, 'translate(0.0px,0.0px) scale(0.950)'); at.to(c, 12, -30, 1.12); A.strictEqual(now[0][1]().transform, 'translate(12.0px,-30.0px) scale(1.120)'); at.rest(c); A.strictEqual(now[0][1]().transform, 'translate(0.0px,0.0px) scale(0.950)');
});
