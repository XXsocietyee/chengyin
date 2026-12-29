'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

for (const [game, sel] of [
  ['barter', /\.g-btn\.gk-btn\.scale-confirm\s*\{[^}]*env\(safe-area-inset-bottom\)/],
  ['mixer', /\.crafted\s+\.acts\s*\{[^}]*env\(safe-area-inset-bottom\)/],
  ['pricepair', /\.pp__go\s*\{[^}]*env\(safe-area-inset-bottom\)/],
  ['streetseq', /\.crafted\s+\.dk__acts\s*\{[^}]*env\(safe-area-inset-bottom\)/],
]) {
  test(`playkit-${game} 底部按钮留出 env(safe-area-inset-bottom)`, () => {
    const css = read(`pages/playkit/components/playkit-${game}/index.wxss`);
    assert.match(css, sel, `playkit-${game} 应留出底部安全区`);
  });
}

test('playkit-blindtaste 灰「确认」可点，从绑定事件进入后置 nudgeOpts 并挂上渲染类名', () => {
  const wxml = read('pages/playkit/components/playkit-blindtaste/index.wxml');
  const btn = wxml.match(/<view[^>]*class="bt__confirm[^"]*"[^>]*>/);
  assert.ok(btn, '应找到确认按钮');
  const bind = btn[0].match(/\b(?:catchtap|bindtap)="([^"]+)"/);
  assert.ok(bind, '确认按钮须绑定点击事件');
  assert.ok(!/(?<!aria-)\bdisabled\b/.test(btn[0]), '灰确认不得使用 disabled 吞点击');

  const css = read('pages/playkit/components/playkit-blindtaste/index.wxss');
  const offRule = css.match(/\.bt__confirm--off\s*\{([^}]*)\}/);
  assert.ok(offRule && !/pointer-events\s*:\s*none/.test(offRule[1]), '.bt__confirm--off 不得阻断点击');
  assert.match(wxml, /bt__opts--nudge/, 'wxml 应按 nudgeOpts 挂上 bt__opts--nudge');
  assert.match(css, /\.bt__opts--nudge\s+\.bt__opt-k/, 'wxss 应定义 bt__opts--nudge 视觉提示');
  assert.match(css, /\.bt--reduced\s+\.bt__opts--nudge[^}]*transform\s*:\s*none/, '减少动态下不做位移');

  let def;
  const prev = { Component: global.Component, Behavior: global.Behavior };
  global.Behavior = (b) => b;
  global.Component = (c) => { def = c; };
  delete require.cache[require.resolve('../../pages/playkit/components/playkit-blindtaste/index.js')];
  require('../../pages/playkit/components/playkit-blindtaste/index.js');
  Object.assign(global, prev);

  let answered = 0;
  const inst = {
    data: { full: true, gres: null, locked: false, selectedKey: '', stage: 2, answering: false, cooldownLeft: 0, chosenKey: '', nudgeOpts: false },
    setData(p) { Object.assign(this.data, p); },
    triggerEvent(n) { if (n === 'answer') answered += 1; },
  };
  def.methods[bind[1]].call(inst);
  assert.equal(inst.data.nudgeOpts, true, '点灰确认后应置 nudgeOpts=true 挂上 bt__opts--nudge');
  assert.equal(answered, 0, '不应触发 answer 提交');
  clearTimeout(inst._nudgeT);
});

test('playkit-bingo 无确认钮，点未亮格会展示点亮方式说明', () => {
  const js = read('pages/playkit/components/playkit-bingo/index.js');
  assert.match(js, /onCell\(e\)/);
  assert.match(js, /到店扫一下店里的码，这一格就亮了。/);
  assert.match(js, /玩完它才会亮。/);
});
