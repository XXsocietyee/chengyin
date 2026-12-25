'use strict';
// 进场那几行字用故事自己的字体：node chengyinhub-xcx/tests/playrun/cmp-image/from.test.js
const assert = require('node:assert');
const live = require('../../../pages/playrun/story/quiz.js').methods({});
const { chars } = require('../../../pages/playrun/components/q-kit/entry.js');
const { colors } = require('../../../pages/playrun/components/q-kit/colors.js');

const take = (style, look = '') => new Promise((ok) => {
  let asked = null;
  const q = { select: (x) => { assert.equal(x, '#chapter-block-0', '只问这一站自己那一段'); return q; }, fields: (o) => { asked = o; return q; }, exec: (f) => {
    // 手机只回问过的那几样
    const css = Object.fromEntries(Object.entries({ fontSize: '17px', lineHeight: '33px', fontWeight: '400', color: '#222', opacity: '1', ...style }).filter(([k]) => asked.computedStyle.includes(k)));
    f([{ left: 28, top: 430, width: 334, height: 33, ...css }]);
  } };
  global.wx = { getWindowInfo: () => ({ windowHeight: 844, windowWidth: 390 }) };
  live._quizFrom.call({ _quizOwn: live._quizOwn, _quizNode: () => 'n1', data: { chapterFull: true, lookClass: look, chapterParas: [{ i: 0, kind: 'text', text: '只有最里头那一件，没有。' }, { kind: 'kit', nodeId: 'n1' }] }, createSelectorQuery: () => q }, ok);
});
const ctx = { save() {}, restore() {}, measureText: (t) => ({ width: [...t].length * 17 }) };
const face = async (look, fontFamily) => { const from = await take({ fontFamily }), r = chars(ctx, from, colors(look, 'default')); assert.equal(r.length, 12); return r[0].f; };

(async () => {
  const KAI = '"CyWenKai", "Kaiti SC", "STKaiti", "Songti SC", "Noto Serif SC", serif', SONG = '"Songti SC", "STSong", "Noto Serif SC", serif', HEI = '-apple-system, "PingFang SC", "Noto Sans SC", sans-serif';
  assert.equal(await face('paper', KAI), `400 17px ${KAI}`, '纸本跟随风格是楷体');
  assert.equal(await face('paper', SONG), `400 17px ${SONG}`, '作者选了宋体，进场不变成楷体');
  assert.equal(await face('stardust', SONG), `400 17px ${SONG}`);
  assert.equal(await face('cyber', HEI), `400 17px ${HEI}`);
  assert.match(await face('paper', undefined), /^400 17px CyWenKai,/, '手机没给字体名就用主题自己的');
  // 手机回来的样式全是空字串：字要看得见，大小、行高照样式表
  const bare = { fontSize: '', lineHeight: '', fontWeight: '', fontFamily: '', color: '', opacity: '', letterSpacing: '' };
  for (const [look, z, lh, a] of [['look--stardust', 31, 1.9, 0.86], ['look--paper', 35, 1.95, 1], ['look--survival look-palette--white', 31, 1.9, 1], ['look--survival look-palette--default', 31, 1.9, 0.86], ['look--cyber', 31, 1.9, 0.86]]) {
    const [p] = await take(bare, look), px = z * 390 / 750;
    assert.ok(Math.abs(p.z - px) < 0.01, look + ' 字号'); assert.ok(Math.abs(p.lh - px * lh) < 0.01, look + ' 行高'); assert.equal(p.a, a, look + ' 第一帧和正文浓淡不一样'); assert.equal(p.ls, null);
    const r = chars(ctx, [p], colors(look.split(' ')[0].slice(6), 'default')); assert.equal(r.length, 12); assert.ok(r.every((q) => q.a > 0.8 && q.col));
  }
  // 手机上只问位置，不带字样：带了要等满一秒。普通页面照旧问
  for (const sky of [true, false]) {
    let f = null; const o = { select: () => o, fields: (x) => { f = x; return o; }, exec: (cb) => cb([{ left: 28, top: 430, width: 334, height: 33 }]) };
    live._quizFrom.call({ _quizOwn: live._quizOwn, _quizNode: () => 'n1', data: { sky, chapterFull: true, lookClass: 'look--stardust', chapterParas: [{ i: 0, kind: 'text', text: '一' }, { kind: 'kit', nodeId: 'n1' }] }, createSelectorQuery: () => o }, () => {});
    assert.equal(!!f.computedStyle, !sky, '手机上又带着字样问了'); assert.ok(f.rect && f.size);
  }
  // 屏外的那段很久才回：屏上的照样演，不等它；一段都没回，200 毫秒放手；都回了马上走，不多等
  // 一行都没量到：不许报「哪几行会飞」，不然正文那几行一下子没了、又没有字飞过来
  for (const [top, lo] of [[430, 0], [-300, undefined]]) {
    const now = {}, o = { select: () => o, fields: () => o, exec: (cb) => cb([{ left: 28, top, width: 334, height: 33 }]) };
    live._quizFrom.call({ _quizNow: now, _quizOwn: live._quizOwn, _quizNode: () => 'n1', data: { sky: true, chapterFull: true, lookClass: '', chapterParas: [{ i: 0, kind: 'text', text: '一' }, { kind: 'kit', nodeId: 'n1' }] }, createSelectorQuery: () => o }, () => {});
    assert.equal(now.lo, lo); assert.equal(now.hi, lo);
  }
  const many = (waits, tops) => new Promise((ok) => {
    const t0 = Date.now(), ps = waits.map((_, i) => ({ i, blk: 1, kind: 'text', text: '第' + i + '段' }));
    const ask = () => { let id = -1; const q = { select: (x) => { id = Number(x.replace('#chapter-block-', '')); return q; }, fields: () => q, exec: (f) => setTimeout(() => f([{ left: 28, top: tops[id], width: 334, height: 33 }]), waits[id]).unref() }; return q; };
    live._quizFrom.call({ _quizOwn: live._quizOwn, _quizNode: () => 'n1', data: { chapterFull: true, lookClass: '', chapterParas: [...ps, { kind: 'kit', nodeId: 'n1' }] }, createSelectorQuery: ask }, (r) => ok({ t: r.map((x) => x.text).join(), ms: Date.now() - t0 }));
  });
  const a = await many([1000, 15, 5], [-300, 200, 300]); assert.equal(a.t, '第1段,第2段', '次序照正文'); assert.ok(a.ms < 150, '屏外那段拖住了进场 ' + a.ms);
  const b = await many([1000, 1000], [200, 300]); assert.equal(b.t, ''); assert.ok(b.ms >= 190 && b.ms < 400);
  const c = await many([5, 5], [200, 300]); assert.equal(c.t, '第0段,第1段'); assert.ok(c.ms < 40, '都回了还在等 ' + c.ms);
  console.log('全过');
})().catch((e) => { console.error(e); process.exit(1); });
