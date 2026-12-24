'use strict';
/* 真机又拍到的三处：小纸条四行都在、数字让开；答错时脸露全、话停够、点一下提前收；宠物说话处没有「…」截断 */
const test = require('node:test'), A = require('node:assert/strict'), fs = require('fs'), path = require('path'), C = path.join(__dirname, '../../../pages/playrun/components/');
const { slip } = require(C + 'run-duel/engine/bubble.js'), { createPet, TALL } = require(C + 'run-pet/core.js'), { sizeOf, PETS } = require(C + 'run-pet/pets.js'), { createUi } = require(C + 'run-duel/engine/ui.js');
test('小纸条随字撑高：不超过四行，每一行都在纸里；样式里没有写死的高，也不裁', () => {
  for (const t of ['录音机底下压着半张船票，日期是十一年前的今天。', '一把钥匙。', '字'.repeat(60), 'a letter from the old lighthouse keeper, never sent']) { const q = slip(t), n = q.text.split('\n').length, k = +/scale\(([\d.]+)/.exec(q.ink)[1], h = +/height:([\d.]+)/.exec(q.box)[1], w = +/width:([\d.]+)/.exec(q.ink)[1]; A.ok(n <= 4); A.equal(q.text.replace(/\s/g, ''), t.replace(/\s/g, '')); A.ok(h >= n * 49 * k + 4.4 && h <= 44, `${h}`); A.ok(Math.abs(w * k - 46) < 0.2, String(w * k)); }
  const css = fs.readFileSync(C + 'run-duel/index.wxss', 'utf8'), rule = /\.dz__slip \{([^}]*)\}/.exec(css)[1]; A.ok(!/height|overflow/.test(rule), rule); A.match(css, /\.dz__b\.is-clue \{ width: 84px/);
});
function pet(id, safe, H) { let T = 0; const v = {}, ev = []; const p = createPet({ base: () => T, W: 390, H, safe, pet: id, mode: 'quiz', reduced: false, data: {}, onView: q => Object.assign(v, q), emit: (n, e) => ev.push([n, e]) }); return { p, v, ev, go: async ms => { for (let t = 0; t < ms; t += 16) { T += 16; p.step(); await null; } } }; }
test('只剩一颗心：五只的整张脸都露在安全区上面，气泡离底也有安全区', async () => {
  for (const id of Object.keys(PETS)) for (const safe of [0, 34]) { const x = pet(id, safe, 844); x.p.bad({ hp: 1, nth: 1 }); await x.go(2000); const b = x.p.box(), foot = b.bottom, mouth = foot - TALL * 0.9 * sizeOf(id).top * 0.54; A.ok(mouth <= 844 - safe - 5, `${id} ${safe} 嘴在 ${mouth}`); A.ok(+/bottom:([\d.]+)/.exec(x.v.say)[1] >= 12 + safe); x.p.stop(); }
});
test('答错的话至少停 3 秒、一个字 0.18 秒；点一下提前收，不当成要提示', async () => {
  const x = pet('peng', 34, 844); let end = 0; x.p.bad({ hp: 1, nth: 1 }).then(() => { end = 1; }); await x.go(1500); A.equal(x.v.line, 'HP 只剩 1 了，慢慢来。'); await x.go(2000); A.ok(x.v.line, '三秒没到就收了'); await x.go(1500); A.equal(x.v.line, ''); A.equal(end, 1);
  const long = pet('peng', 34, 844), t = '那边好像有东西，要不要看看？灯一亮一灭的，像在等人。'; long.p.bad({ hp: 3, nth: 1, line: t }); await long.go(600 + [...t].length * 180 - 500); A.ok(long.v.line);
  const y = pet('peng', 34, 844); let got = 0; y.p.bad({ hp: 1, nth: 1 }).then(() => { got = 1; }); await y.go(1500); A.ok(y.v.more && !y.v.tap); y.p.bubble(); A.equal(y.v.line, ''); await y.go(600); A.equal(got, 1); A.ok(!y.ev.some(e => e[0] === 'act'));
});
test('掷骰：放不下的话拆开，前一句停够才换，点一下马上换；拼起来是原句', () => {
  let T = 0; const v = {}, clock = { now: () => T }, ui = createUi({ W: 390, H: 844, safe: 0, top: 20, look: 'paper', clock, set: q => Object.assign(v, q), icons: () => '' }), step = ms => { for (let t = 0; t < ms; t += 16) { T += 16; ui.step(16, { x: 180, top: 120 }, null); ui.flush(); } }, S = '那年冬天你把录音机借给我，说里面有一首没唱完的歌。今天我替你把它一字不差地唱完了。';
  for (const tap of [false, true]) { ui.say(S, 0); let all = ''; for (let i = 0; i < 9; i++) { step(64); const now = ui.bub.text, more = v.bubMore; all += v.bubLines.replace(/\n/g, ''); if (!more) break; if (tap) ui.next(); else { step(2800); A.equal(ui.bub.text, now, '没停够'); step([...now].length * 180 - 2800 + 100); } } A.equal(all, S); step(20000); A.ok(v.bubOn, '最后一句该留着'); }
});
test('宠物说话处没有把话截成「…」的写法', () => { for (const f of ['run-pet/bubble.js', 'run-pet/core.js', 'run-duel/engine/bubble.js', 'run-duel/engine/ui.js', 'run-ground/talk.js', 'run-ground/scene.js', 'run-ball/engine/layout.js', '../core/lines.js']) A.ok(!/\+ '…'|ellipsis|line-clamp/.test(fs.readFileSync(C + f, 'utf8')), f); for (const f of ['run-pet', 'run-duel', 'run-ground', 'run-ball']) for (const m of fs.readFileSync(C + f + '/index.wxss', 'utf8').matchAll(/\.(?:rp__say|rp__line|dz__bub|dz__say|rg__say|rg__line|rb__bub)[^{]*\{([^}]*)\}/g)) A.ok(!/overflow|ellipsis|nowrap|[^-]height: \d+px/.test(m[1]), m[0]); });
