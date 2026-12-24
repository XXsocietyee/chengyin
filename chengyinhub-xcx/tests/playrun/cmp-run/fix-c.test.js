'use strict';
// 答错那一刻：题坏掉和掉心同一刻，心只掉一次；减弱动态的选图照网页的时刻。node chengyinhub-xcx/tests/playrun/cmp-run/fix-c.test.js
const test = require('node:test'), assert = require('node:assert/strict');
const flow = require('../../../pages/playrun/components/run-stage/engine/flow.js');
const { phone } = require('../feel/phone.js');
const clone = (v) => JSON.parse(JSON.stringify(v));

const RUN = { enabled: true, sessionId: 's1', stateVersion: 5, phase: 'PLAY', pet: 'peng', caps: { hp: 5, sta: 10, luck: 5 }, stat: { hp: 5, sta: 5, luck: 1 }, zero: [], canRoll: '', heals: { hp: 0, sta: 0 }, items: [], echo: [], say: {}, side: null, place: { quiet: [3], noBall: [] }, road: { now: 3, over: false } };
const at = (hp, ver) => Object.assign(clone(RUN), { stat: { hp, sta: 5, luck: 1 }, stateVersion: ver });
const KIT = { type: 'qa', mode: 'PICK', attempts: 0 }, BAD = { type: 'qa', mode: 'PICK', attempts: 1, passed: false };
/** 一局开着题。asks 是问出去的，loses 是真的演出来的掉心 */
function table(run = RUN) {
  const t = { s: flow.create({}), asks: [], loses: [] };
  t.go = (e) => { const r = flow.next(t.s, e); t.s = r.state; t.v = r.view; if (r.ask) t.asks.push(r.ask); const f = t.feel(); if (f && f.type === 'lose' && !t.loses.includes(f.id)) t.loses.push(f.id); return t; };
  t.feel = () => ((t.v.parts.find((p) => p.name === 'run-feel') || { data: {} }).data || {}).event;
  t.kit = () => t.v.parts.find((p) => p.name === 'q-shell').data.kit;
  t.back = (r, ok = true) => t.go({ type: 'answer', id: t.asks[t.asks.length - 1].id, res: ok ? { ok: true, run: r } : { ok: false, why: 'net' } });
  t.page = (name, payload) => t.go({ type: 'page', name, payload });
  t.broke = () => t.go({ type: 'seen', what: 'wrong' });
  t.over = () => { const f = t.feel(); if (f) t.go({ type: 'done', part: 'run-feel', detail: { id: f.id } }); return t; };
  t.go({ type: 'begin' }).back(clone(run)); t.page('question', { stop: 3, kit: KIT }); t.go({ type: 'act', name: 'kitaction', payload: {} });
  return t;
}

test('整份交判错：马上去读，心到了题才坏，两样一起给', () => {
  const t = table(), n = t.asks.length; t.page('question-update', { kit: BAD });
  assert.equal(t.asks.length, n + 1, '判完没有马上读'); assert.equal(t.asks[n].op, 'state');
  assert.equal(t.kit().attempts, 0, '心还没到，题先坏了');
  t.back(at(4, 6)); assert.equal(t.kit().attempts, 1); assert.equal(t.loses.length, 0, '题还没坏先掉心');
  t.broke(); assert.equal(t.loses.length, 1); assert.deepEqual([t.feel().from, t.feel().to], [5, 4]);
});

test('等着心：故事页那 120 毫秒的重读晚一步也回来了，心只掉一次', () => {
  const t = table(); t.page('question-update', { kit: BAD }); t.back(at(4, 6)); t.broke(); t.over();
  for (let i = 0; i < 2; i += 1) { t.page('stopped'); t.back(at(4, 6)); t.broke(); }
  assert.equal(t.loses.length, 1); assert.equal(t.feel(), null); assert.equal(t.s.feels.length, 0);
});

test('等不到：300 毫秒照演，心晚到当场掉，只掉一次', () => {
  const t = table(); t.page('question-update', { kit: BAD }); const h = t.v.timers.find((x) => x.do === 'hold');
  assert.equal(h && h.ms, 300); t.page('question-update', { kit: Object.assign({}, BAD) }); assert.equal(t.v.timers.find((x) => x.do === 'hold').key, h.key, '同一份又来一遍，不能重新数');
  t.go({ type: 'tick', key: h.key }); assert.equal(t.kit().attempts, 1); t.broke(); assert.equal(t.loses.length, 0);
  t.back(at(4, 6)); assert.equal(t.loses.length, 1); t.over(); t.page('stopped'); t.back(at(4, 6)); assert.equal(t.loses.length, 1); assert.equal(t.kit().attempts, 1);
});

test('不扣心的站、没读到：回来就放行，不干等；答对的不等', () => {
  const a = table(); a.page('question-update', { kit: BAD }); a.back(at(5, 6)); assert.equal(a.kit().attempts, 1); a.broke(); assert.equal(a.loses.length, 0);
  const b = table(); b.page('question-update', { kit: BAD }); b.back(null, false); assert.equal(b.kit().attempts, 1);
  const c = table(); c.page('question-update', { kit: Object.assign({}, BAD, { passed: true }) }); assert.equal(c.kit().passed, true); assert.ok(!c.v.timers.some((x) => x.do === 'hold'));
});

test('判完以前就在路上的那次重读不算数；心比判定先到就不等', () => {
  const t = table(); t.page('stopped'); const old = t.asks[t.asks.length - 1]; t.page('question-update', { kit: BAD });
  t.go({ type: 'answer', id: old.id, res: { ok: true, run: at(5, 5) } }); assert.equal(t.kit().attempts, 0, '旧的那一份把题放掉了'); assert.notEqual(t.asks[t.asks.length - 1].id, old.id); t.back(at(4, 6)); assert.equal(t.kit().attempts, 1); t.broke(); assert.equal(t.loses.length, 1);
  const b = table(); b.go({ type: 'run', run: at(4, 6) }); b.page('question-update', { kit: BAD }); assert.equal(b.kit().attempts, 1); b.broke(); assert.equal(b.loses.length, 1);
});

test('以后判题回话直接带心：带整份（有版本号）只掉一次；只带一个数，旧的重读会让它再掉一次', () => {
  const t = table(); t.page('stopped'); t.go({ type: 'run', run: at(4, 6) }); t.page('question-update', { kit: BAD }); t.broke(); t.over();
  t.back(at(5, 5)); t.page('stopped'); t.back(at(4, 6)); assert.equal(t.loses.length, 1); assert.equal(t.s.run.stat.hp, 4);
  const b = table(); b.page('stopped'); b.go({ type: 'run', run: at(4, 5) }); b.page('question-update', { kit: BAD }); b.broke(); b.over();   // 没有新版本号
  b.back(at(5, 5)); b.over(); b.page('stopped'); b.back(at(4, 6)); assert.equal(b.loses.length, 2, '所以后端要给整份，不能只给 hp');
});

/** 真的外壳和题。late：判完的题晚多少毫秒才给它，就是等心的那一段 */
async function broke(name, look, { late = 0, reduced = false } = {}) {
  const P = phone(16), m = P.env.mount; P.env.mount = (c, p, on) => m(c, Object.assign({}, p, { reduced }), on);
  try {
    P.open(name, null, look); const p0 = P.props; P.props = () => Object.assign(p0(), { reduced });
    for (let i = 0; i < 80 && !P.s.data.kind; i += 1) await P.go(50); await P.go(3600);
    const pet = []; const find = P.s.selectComponent; P.s.selectComponent = (q) => (q === '.qs__pet' ? { bad: (a) => pet.push([P.now(), a]), gone() {}, act() {}, good() {} } : find.call(P.s, q));
    if (name === 'choice-dot') P.kid().onTap({ currentTarget: { dataset: { i: 2 } } }); else P.kid().onPick({ currentTarget: { dataset: { i: 0 } } });
    for (let i = 0; i < 200 && !P.asked(); i += 1) await P.go(4);
    const t0 = P.asked()[0]; await P.go(late); const n = P.feels.length; P.judge(); let words = 0;
    for (let i = 0; i < 700 && !(words && pet.length); i += 1) { await P.go(4); if (!words && P.s.data.st.msg) words = P.now(); }
    await P.go(1500); const bad = P.feels.slice(n).find((x) => x[1] === 'wrong')[0];
    return { bad: bad - t0, words: words - bad, pet: pet.map((x) => x[0] - bad), spot: pet.map((x) => x[1]) };
  } finally { P.free(); }
}

test('竹简、句号等心不变慢：一僵一胀从交上去那一刻就在走', async () => {
  for (const [name, look] of [['choice', 'paper'], ['choice', 'cyber'], ['choice-dot', 'stardust']]) { const a = await broke(name, look), b = await broke(name, look, { late: 300 }); assert.ok(Math.abs(a.bad - b.bad) <= 16, `${name} ${look}：${a.bad} 变成 ${b.bad}`); }
});

test('减弱动态的选图：话 200 毫秒出来，宠物当场来，只来一次，站位和演完再来的一样', async () => {
  for (const look of ['stardust', 'paper', 'survival', 'cyber']) {
    const a = await broke('image', look, { reduced: true }), b = await broke('image', look);
    assert.ok(Math.abs(a.words - 200) <= 34, `${look} 话 ${a.words}`); assert.equal(a.pet.length, 1); assert.ok(a.pet[0] <= 34, `${look} 宠物 ${a.pet[0]}`);
    assert.deepEqual([a.spot[0].bottom, a.spot[0].slide, a.spot[0].bub], [b.spot[0].bottom, b.spot[0].slide, b.spot[0].bub]);
    assert.ok(Math.abs(b.words - 850) <= 34, `动效开着的不动 ${b.words}`); assert.ok(b.pet[0] >= 1640 && b.pet[0] <= 1720, `${b.pet[0]}`);
  }
});
