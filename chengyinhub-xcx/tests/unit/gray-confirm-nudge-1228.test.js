'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createModel } = require('../../pages/playrun/components/q-match/engine/model.js');

const ROOT = path.join(__dirname, '../..');

test('q-shell 灰确认按钮不再 pointer-events:none，且 onGo 在现代题未就绪时调用子组件 nudge', () => {
  const wxss = fs.readFileSync(path.join(ROOT, 'pages/playrun/components/q-shell/index.wxss'), 'utf8');
  const mutedLine = wxss.match(/\.qs\s+\.qs__go\.is-confirm\.is-muted\s*\{[^}]*\}/);
  assert.ok(mutedLine, '应找到 .qs .qs__go.is-confirm.is-muted 规则');
  assert.ok(!/pointer-events\s*:\s*none/.test(mutedLine[0]), '灰确认按钮不能用 pointer-events:none 吞掉点击');

  const js = fs.readFileSync(path.join(ROOT, 'pages/playrun/components/q-shell/index.js'), 'utf8');
  const onGoMatch = js.match(/onGo\(\)\s*\{[\s\S]*?\n    \},/);
  assert.ok(onGoMatch, '应找到 q-shell onGo()');
  assert.ok(/q\.nudge/.test(onGoMatch[0]), 'onGo() 灰态时应调用子组件 nudge()');
});

test('q-match draft 模式有一行未合上时点灰确认：只 nudge 未合上的那一块，不判对错不提交', () => {
  const events = { answer: 0, all: 0, feel: [] };
  const m = createModel({
    mat: 'paper',
    N: 4,
    SN: 4,
    H: 80,
    xs: 180,
    sw: 320,
    y: 0,
    step: 'draft',
    dice: true,
    reduced: false,
    rand: () => 0.5,
    kick() {},
    bite() { events.answer += 1; },
    all() { events.all += 1; },
    settle() {},
    feel(name) { events.feel.push(name); },
    busy() {},
    count() {},
    moved() {},
  });
  m.restore({ pairs: [], wait: [[0, 0, false], [1, 1, false], [2, 2, false]] });
  m.g.split = true;
  m.g.S.forEach((s) => { s.x = 12; s.hold = 0; });
  m.step(0.016, 1.0);
  const startX = m.g.S[3].x;
  assert.equal(typeof m.nudge, 'function', 'q-match model 应暴露 nudge()');
  assert.equal(m.nudge(), true, '存在未合上行时 nudge() 应返回 true');
  for (let i = 0; i < 12; i += 1) m.step(0.016, 1.016 + i * 0.016);
  assert.ok(m.g.S[3].x < startX, `未合上的第 4 块应向左靠向对应行（startX=${startX}, cur=${m.g.S[3].x}）`);
  // 0.4s 过后应自动弹回原位
  for (let i = 0; i < 40; i += 1) m.step(0.016, 1.21 + i * 0.016);
  assert.ok(m.g.S[3].x > 1, `松开后应弹回裂口位置（cur=${m.g.S[3].x}）`);
  assert.equal(events.answer, 0, 'nudge 不应触发逐对提交');
  assert.equal(events.all, 0, 'nudge 不应触发整份提交');
});

test('q-match 减弱动态模式下 nudge() 不滑动只高亮未合上行的边缘', () => {
  const m = createModel({
    mat: 'paper',
    N: 2,
    SN: 2,
    H: 80,
    xs: 180,
    sw: 320,
    y: 0,
    step: 'draft',
    dice: true,
    reduced: true,
    rand: () => 0.5,
    kick() {},
    bite() {},
    all() {},
    settle() {},
    feel() {},
    busy() {},
    count() {},
    moved() {},
  });
  m.restore({ pairs: [], wait: [[0, 0, false]] });
  m.g.split = true;
  m.step(0.016, 1.0);
  const startX = m.g.S[1].x;
  assert.equal(m.nudge(), true);
  m.step(0.016, 1.016);
  assert.equal(m.g.S[1].x, startX, '减弱动态下不应产生位移');
  assert.ok(m.look(m.g.R[1]).near > 0, '减弱动态下应高亮未合上行的边缘 near > 0');
});

test('所有带确认按钮的现代题组件都暴露 nudge() 方法', () => {
  const kinds = ['q-match', 'q-spell', 'q-order', 'q-sorting', 'q-choice', 'q-image', 'q-dot', 'q-table'];
  for (const k of kinds) {
    const src = fs.readFileSync(path.join(ROOT, `pages/playrun/components/${k}/index.js`), 'utf8');
    assert.ok(/\bnudge\s*\(/.test(src), `${k}/index.js 应暴露 nudge() 方法`);
  }
});
