'use strict';
// 进场那几行字用故事自己的字体：node chengyinhub-xcx/tests/playrun/cmp-image/from.test.js
const assert = require('node:assert');
const live = require('../../../pages/playrun/story/quiz.js').methods({});
const { chars } = require('../../../pages/playrun/components/q-kit/entry.js');
const { colors } = require('../../../pages/playrun/components/q-kit/colors.js');

const take = (style) => new Promise((ok) => {
  let asked = null;
  const q = { selectAll: () => q, fields: (o) => { asked = o; return q; }, exec: (f) => {
    // 手机只回问过的那几样
    const css = Object.fromEntries(Object.entries({ fontSize: '17px', lineHeight: '33px', fontWeight: '400', color: '#222', opacity: '1', ...style }).filter(([k]) => asked.computedStyle.includes(k)));
    f([[{ left: 28, top: 430, width: 334, height: 33, dataset: {}, ...css }, { left: 28, top: 500, width: 334, height: 60, dataset: {} }]]);
  } };
  global.wx = { getWindowInfo: () => ({ windowHeight: 844 }) };
  live._quizFrom.call({ _quizOwn: live._quizOwn, _quizNode: () => 'n1', data: { chapterFull: true, chapterParas: [{ kind: 'text', text: '只有最里头那一件，没有。' }, { kind: 'kit', nodeId: 'n1' }] }, createSelectorQuery: () => q }, ok);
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
  console.log('全过');
})().catch((e) => { console.error(e); process.exit(1); });
