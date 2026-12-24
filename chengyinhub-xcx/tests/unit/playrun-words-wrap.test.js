'use strict';
// 断行按词：词不拆开，末行不剩一两个字，两行长短接近。结局那几屏和护照上的名字
const test = require('node:test');
const assert = require('node:assert');
const model = require('../../pages/playrun/components/story-ending/model.js');
const { nameRows } = require('../../subpackagePass/run-passport/kit.js');

const SAY = ['走到桥上，天就亮了。', '「阿禾的。不急，等你回来拿。」', '十七号的灯灭了，门上挂着锁。', '你把录音机放在门口，补上了那张一直没写的签：', '回去的路上，它走得很慢，一直在听。',
  '后来那间屋子改成了早餐铺。', '把门留着，灯也留着，等她回来。', '她没有回来，可是窗台上的灯还亮着。', '天亮以前，我们一起回到旧书店门口。', '明天晚上还在这个地方，不要忘了。'];
const WORDS = ['回来', '回去', '录音机', '门口', '一直', '地方', '我们', '一起', '旧书店', '窗台', '早餐', '晚上', '天亮', '可是', '没有', '这个'];
const han = (s) => [...s].filter((c) => /[\u4e00-\u9fff]/.test(c)).length;

test('结局：十句话在 390、320 两种宽、几档字号下，词不拆开、末行不剩一两个字、不把「等」单撂在上一行', () => {
  const bad = [];
  for (const W of [390, 320]) for (const fs of [16, 18.5, 21, 23, 27]) for (const t of SAY) {
    const rows = model.wrap(t, fs, model.dims({ W }).inner, { ls: 0.02 });
    assert.equal(rows.join(''), t);
    if (rows.length < 2) continue;
    let at = 0; const cuts = rows.slice(0, -1).map((r) => (at += r.length));
    for (const w of WORDS) for (let i = t.indexOf(w); i >= 0; i = t.indexOf(w, i + 1)) if (cuts.some((c) => c > i && c < i + w.length)) bad.push(`${W}/${fs} 拆了「${w}」 ${rows.join(' / ')}`);
    if (han(rows[rows.length - 1]) < 3) bad.push(`${W}/${fs} 末行太短 ${rows.join(' / ')}`);
    if (rows.some((r) => /，等$/.test(r))) bad.push(`${W}/${fs} 等单撂着 ${rows.join(' / ')}`);
  }
  assert.deepEqual(bad.slice(0, 6), []);
});

test('结局一整屏：里面、改成、数字这些也不拆开，为了不拆词多出来的行靠收字号收回去', () => {
  const lines = ['后来那间屋子改成了早餐铺。窗台上留着一台录音机，每天七点五十，有人在里面说一句：「听得见。」'], bad = [];
  for (const [W, H] of [[320, 568], [360, 640], [375, 667], [390, 844], [430, 932]]) for (const look of ['stardust', 'paper', 'survival', 'cyber']) for (const t of [lines, ['回去的路上，阿蓬走得很慢，一直在听。']]) {
    for (const q of model.last({ W, H, look, version: 'whole', lines: t }).paras) {
      let at = 0; const cuts = q.rows.slice(0, -1).map((r) => (at += r.length));
      for (const w of ['改成', '里面', '一句', '一台', '七点五十', '走得', '录音机']) { const i = q.text.indexOf(w); if (i >= 0 && cuts.some((c) => c > i && c < i + w.length)) bad.push(`${W}/${q.fs} 拆了「${w}」 ${q.rows.join(' / ')}`); }
      const need = model.wrap(q.text, q.fs, model.dims({ W }).inner, { ls: look === 'stardust' ? 0.01 : 0.02, squeeze: look === 'paper' ? 0.55 : 0, line: 100 }).length;
      if (q.rows.length > need) bad.push(`${W}/${q.fs} 多折了一行 ${q.rows.join(' / ')}`);
    }
  }
  assert.deepEqual(bad.slice(0, 6), []);
});

test('护照名字分两行按词断', () => {
  const x = { measureText: (s) => ({ width: [...s].length * 100 }) };
  for (const [name, two] of [['守信的人', '守信/的人'], ['守信的人们', '守信的/人们'], ['旧书店的老板', '旧书店/的老板'], ['雨夜里归来的旅人', '雨夜里/归来的旅人'], ['在旧书店门口等雨停的那人', '在旧书店门口/等雨停的那人'], ['等你回来拿', '等你/回来拿'], ['老邮局门口的长椅', '老邮局门口的/长椅']]) {
    const got = nameRows(x, name, 'a', 2.5 * [...name].length, 100, 10, 8, 1.2).L.join('/');
    if (name === '老邮局门口的长椅') assert.notEqual(got.split('/')[1].length < 3, true, got); else assert.equal(got, two);
  }
});
