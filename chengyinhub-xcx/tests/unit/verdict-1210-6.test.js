'use strict';
// 车道 VERDICT 1210 · 6(lead 第 12 批):判对后玩法卡不再收成一条 —— 题、选项 / 作答、✓ 与结果一句都留着(玩完能回看);
// 逐字猜词「补全了：」后面一定有词;内嵌卡的内容列不再是滚动框(判错的 ✗ 一行不被卡底裁掉)。
const { test } = require('node:test');
const { zhSource } = require('../helpers/i18n-zh-source.js');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const KIT = 'pages/playkit/components/';
const read = (p) => zhSource(path.join(ROOT, p));

function load(rel) {
  let def = null;
  const prevC = global.Component, prevB = global.Behavior;
  global.Behavior = (b) => b; global.Component = (d) => { def = d; };
  const file = path.join(ROOT, rel);
  delete require.cache[require.resolve(file)];
  try { require(file); } finally { global.Component = prevC; global.Behavior = prevB; }
  return def;
}
function timers() {
  const real = { s: global.setTimeout, c: global.clearTimeout };
  const q = [];
  global.setTimeout = (fn, ms) => { q.push({ fn, ms: ms || 0 }); return q.length; };
  global.clearTimeout = (id) => { if (q[id - 1]) q[id - 1].off = true; };
  return { q, flush() { q.filter((t) => !t.off).forEach((t) => { t.off = true; t.fn(); }); }, restore() { global.setTimeout = real.s; global.clearTimeout = real.c; } };
}
function inst(def, data) {
  return Object.assign({
    data: Object.assign({}, def.data, data),
    setData(p) { Object.assign(this.data, p); },
    selectComponent() { return null; },
    triggerEvent() {},
  }, def.methods);
}

test('选项问答判对:不收卡(won 一直是假),不挂 750ms 定时器', () => {
  const def = load(KIT + 'playkit-qa/index.js');
  const t = timers();
  try {
    const c = inst(def, { mode: 'pick', inline: true, reducedMotion: false, options: [{ id: 'a', text: '永嘉路' }] });
    c._qaSawUnpassed = true;
    def.observers['passed, show'].call(c, true, true);
    t.flush();
    assert.equal(c.data.won, false);
    assert.equal(t.q.filter((x) => x.ms === 750).length, 0);
  } finally { t.restore(); }
});

test('逐字猜词判对:不收卡;「补全了：」用服务端 display,没有就按字格拼出整词', () => {
  const def = load(KIT + 'playkit-hangman/index.js');
  const t = timers();
  try {
    const c = inst(def, { inline: true, reducedMotion: false });
    c._hmSawOpen = true;
    def.observers['solved, show'].call(c, true, true);
    t.flush();
    assert.equal(c.data.won, false);
    const groups = [{ k: 'g0', cells: [{ ch: '霞' }, { ch: '飞' }, { ch: '路' }] }];
    const word = def.observers['solved, display, groups'];
    word.call(c, true, '', groups);
    assert.equal(c.data.doneWord, '霞飞路');
    word.call(c, true, '霞飞路 ', groups);
    assert.equal(c.data.doneWord, '霞飞路 ');
    word.call(c, false, '霞飞路', groups);
    assert.equal(c.data.doneWord, '');
    word.call(c, true, '', [{ k: 'g0', cells: [{ ch: '南' }, { ch: '京' }] }, { k: 's2', sep: '·', cells: [] }, { k: 'g3', cells: [{ ch: '路' }] }]);
    assert.equal(c.data.doneWord, '南京·路');
  } finally { t.restore(); }
  const wxml = read(KIT + 'playkit-hangman/index.wxml');
  assert.match(wxml, /补全了：\{\{doneWord\}\}/);
  assert.doesNotMatch(wxml, /hm__won-a/);
});

test('结果行公用件:判对只闪一下,不再写 gkWon(卡不收成「眉标 + 一行」)', () => {
  const t = timers();
  const prevWx = global.wx;
  global.wx = { createSelectorQuery: () => ({ in() { return this; }, select() { return this; }, fields(_f, cb) { this._cb = cb; return this; }, exec() { this._cb({ position: 'relative' }); } }) };
  try {
    const gk = require('../../pages/playkit/utils/gk-result.js');
    const c = { data: { reducedMotion: false, gres: null, gkWon: '' }, setData(p) { Object.assign(this.data, p); }, selectComponent() { return null; } };
    gk.ok(c, '就是这里', { silent: true, won: '猜图正确' });
    t.flush();
    assert.equal(c.data.gres.ok, true);
    assert.equal(c.data.gkWon, '');
  } finally { t.restore(); global.wx = prevWx; }
});

test('排序 / 连线:判对后不再留一颗压暗的「确认」;喊一声 / 安静 / 输入挑战的收卡是空操作', () => {
  assert.match(read(KIT + 'playkit-sort/index.wxml'), /<view wx:if="\{\{verdict !== 'ok' && !finished\}\}" class="g-btn gk-btn/);
  assert.match(read(KIT + 'playkit-match/index.wxml'), /<view wx:if="\{\{verdict !== 'ok'\}\}" class="g-btn gk-btn/);
  for (const name of ['shout', 'quiethold', 'typein']) {
    const def = load(KIT + 'playkit-' + name + '/index.js');
    const c = inst(def, { res: { ok: true }, won: '' });
    def.methods._collapse.call(c, '喊满 3 秒');
    assert.equal(c.data.won, '', name);
  }
});

test('内嵌卡(故事流与发布预览)的内容列不是滚动框:判定那一行撑高卡,不被卡底裁掉', () => {
  const page = read('pages/play/index.wxss').match(/\.chfull__kit\s*\{[^}]*\}/)[0];
  const preview = read('pages/publish/temp/index.wxss').match(/\.cg-pv-inline-kit\s*\{[^}]*\}/)[0];
  assert.match(page, /--pk-col-overflow:visible;/);
  assert.match(preview, /--pk-col-overflow:visible;/);
  assert.match(read('pages/playkit/style/play-surface.wxss'), /overflow-y: var\(--pk-col-overflow, auto\);/, '整屏缺省仍可纵滚');
});
