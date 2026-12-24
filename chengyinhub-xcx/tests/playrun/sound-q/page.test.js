'use strict';
// 真页面：开了掷骰的才有声音；连着答对往上升；关「音频」、离开这一页都马上没声；没开掷骰的一声不出、一个文件都不多取
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path'), fs = require('node:fs');
const { open, fetched, X } = require('../m7-q/kit.js'), { fake } = require('./fake.js');
const quiz = require('../../../pages/playrun/story/quiz-sound.js'), first = require('../../../pages/playrun/core/sound.js'), { TABLE } = require('../../../pages/playrun/core/haptic.js');

/** 记下叫了什么；真的往下叫。真页面那台每开一次都重新取一遍文件，所以开了以后再取它手里的那一份 */
const fresh = () => require('../../../pages/playrun/core/sound.js');
function ear(t, sound = fresh()) {
  const F = fake(), log = [], was = sound.play; global.wx = global.wx || {}; global.wx.createWebAudioContext = F.wx.createWebAudioContext;
  sound.play = (n, o) => { F.now += 1; const ok = was(n, o); if (ok) log.push(n + ((o || {}).step ? '+' + o.step : '')); return ok; };
  t.after(() => { sound.play = was; sound.free(); if (global.wx) delete global.wx.createWebAudioContext; });
  return { F, log, take: () => log.splice(0) };
}
const say = (...names) => names.forEach((n) => quiz.hear(typeof n === 'string' ? { name: n } : n));
const bare = (o) => Object.assign({ data: { topicId: 1, themeBgmOn: true, dice: { look: 'paper' } }, _routeState: { sessionId: 'a' } }, o);

test('连着答对一站升一级；错一次回到原位；剧情选择不算；重进、换一局、换外观从头数', (t) => {
  const E = ear(t, first), p = bare(); quiz.into(p);
  const win = () => { say('right', 'end'); return E.take(); };
  assert.deepEqual([win(), win(), win()], [['right', 'done'], ['right+1', 'done'], ['right+2', 'done']]);
  say('snap', 'end'); assert.deepEqual(E.take(), ['snap', 'done']); assert.deepEqual(win(), ['right+3', 'done']);
  say('wrong', 'touch', 'right', 'end'); assert.deepEqual(E.take(), ['wrong', 'touch', 'right', 'done2']); assert.deepEqual(win(), ['right+1', 'done']);
  say('seam', { name: 'wrong', quiet: true }); assert.deepEqual(E.take(), ['wrong'], '排序裂开和捋到底只算一次'); assert.deepEqual(win(), ['right', 'done2']);
  win(); p.data.dice.look = 'cyber'; assert.deepEqual(win(), ['right', 'done']); win(); p._routeState.sessionId = 'b'; assert.deepEqual(win(), ['right', 'done']); win();
  quiz.left(p); assert.deepEqual(win(), []); const q = bare({ _routeState: { sessionId: 'b' } }); quiz.into(q); assert.deepEqual(win(), ['right', 'done']);
  say('nope', 'toString', undefined, 'cheer'); assert.deepEqual(E.take(), []); quiz.left(q);
});
test('一站里对好几次（分类三类）：同一个高度，只算一站', (t) => { const E = ear(t, first), p = bare(); quiz.into(p); say('right', 'end', 'right', 'right', 'end', 'right'); assert.deepEqual(E.take(), ['right', 'done', 'right+1', 'right+1', 'done', 'right+2']); quiz.left(p); });
test('先开的那一页后走：关不掉后开的那一页', (t) => { const E = ear(t, first), a = bare(), b = bare(); quiz.into(a); say('touch'); quiz.into(b); assert.equal(E.F.closed, 1); say('touch'); quiz.left(a); assert.equal(E.F.closed, 1); say('touch'); assert.equal(E.take().length, 3); quiz.left(b); assert.equal(E.F.closed, 2); });
test('外壳会发的名字震动表里都有；「完成」只轻轻一下', () => { ['touch', 'snap', 'drag', 'right', 'wrong', 'seam', 'end', 'cheer', 'press', 'next'].forEach((n) => assert.ok(TABLE[n], n)); assert.deepEqual(TABLE.end, [{ type: 'light', at: 0 }]); });

test('掷骰的真页面：题里的声音走总控那条线，也走页面根上那条；念旁白压低；关「音频」、离开都停', async (t) => {
  const w = await open({ kinds: ['choice'], dice: true, rolls: [15] }), E = ear(t); let shut = false; t.after(() => { if (!shut) w.close(); });
  await w.opening(); await w.start(1); E.take(); const { hear } = w.page._diceKit.quizSound;
  w.shell.triggerEvent('feel', { name: 'touch' }); assert.deepEqual(E.take(), ['touch']);
  w.page.onQuizFeel({ detail: { name: 'snap' } }); assert.deepEqual(E.take(), ['snap']);
  w.stage.c.onFeel({ detail: { name: 'touch' }, currentTarget: { dataset: { part: 'run-pet' } } }); assert.deepEqual(E.take(), [], '别的组件的震动不归这里');
  await w.give('choice', false); await w.give('choice', true); await w.go(); assert.ok(E.log.includes('done') || E.log.includes('done2'), '做完没响'); E.take();
  const loud = () => { E.F.starts.length = 0; w.page.onQuizFeel({ detail: { name: 'right' } }); return Math.max(...E.F.notes().map((x) => x.v)); }, v = loud();
  w.page._storyNarration = Object.assign({}, w.page._storyNarration, { playing: () => 'p1', setOn() {}, stop() {}, destroy() {}, hide() {}, sync() {} }); assert.ok(Math.abs(loud() / v - 0.3) < 1e-9); w.page._storyNarration = null; E.take();
  E.F.starts.length = 0; w.page.onQuizFeel({ detail: { name: 'right' } }); const now = E.F.now; if (w.page.data.themeBgmOn) w.page.toggleSound(); assert.equal(w.page.data.themeBgmOn, false);
  assert.ok(E.F.notes().every((x) => x.to <= now + 0.011), '关了还在响'); E.take(); w.page.onQuizFeel({ detail: { name: 'right' } }); assert.deepEqual(E.take(), []);
  w.page.toggleSound(); w.page.onQuizFeel({ detail: { name: 'touch' } }); assert.deepEqual(E.take(), ['touch']); assert.equal(E.F.made, 1, '整个小程序只开一个');
  shut = true; w.close(); w.page._diceFree(); assert.equal(E.F.closed, 1); hear({ name: 'touch' }); assert.deepEqual(E.take(), []); assert.equal(E.F.made, 1);
});

test('没开掷骰：题照样做完，一声不出，不碰声音接口，掷骰的分包也没取', async (t) => {
  const n = fetched.length, w = await open({ kinds: ['choice'] }), E = ear(t); t.after(() => w.close());
  await w.enter(); await w.start(1); await w.give('choice', false); await w.give('choice', true); await w.go();
  ['touch', 'right', 'wrong', 'end'].forEach((name) => w.page.onQuizFeel({ detail: { name } }));
  assert.deepEqual(E.log, []); assert.equal(E.F.made, 0); const got = fetched.slice(n).map(String); assert.ok(!got.some((x) => /playrun\/entry|sound/.test(x)), got.join());
});
test('没开掷骰会取的那几个文件，顺着 require 走不到声音', () => {
  const seen = new Set(), walk = (f) => { const hit = [f, f + '.js', path.join(f, 'index.js')].find((p) => fs.existsSync(p) && fs.statSync(p).isFile()); if (!hit || seen.has(hit)) return; seen.add(hit); for (const [, r] of fs.readFileSync(hit, 'utf8').matchAll(/(?<!\.)require\(\s*'(\.[^']+)'\s*\)/g)) walk(path.resolve(path.dirname(hit), r)); };
  const P = path.join(X, 'pages/playrun'); ['components/q-shell/contract.js', 'components/q-shell/index.js', 'story/quiz.js', 'core/haptic.js'].forEach((f) => walk(path.join(P, f)));
  ['choice', 'dot', 'image', 'spell', 'order', 'match', 'sorting', 'story', 'table'].forEach((k) => walk(path.join(P, 'components/q-' + k, 'index.js')));
  assert.ok(seen.size > 40, String(seen.size)); assert.ok(![...seen].some((f) => /sound\.js$/.test(f)));
});
