'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');
const TARGETS = [
  'pages/play/dice-card.wxss',
  'pages/playkit/components/playkit/craft.wxss',
  'pages/playrun/components/q-shell/index.wxss',
];

function stripComments(css) {
  return css.replace(/\/\*[\s\S]*?\*\//g, '');
}

test('craft / q-shell / dice-card 每个动画都有真实的 @keyframes 起止帧，且减弱动态不会藏成 opacity:0', () => {
  const expected = {
    'pages/play/dice-card.wxss': ['dcLeadJump'],
    'pages/playkit/components/playkit/craft.wxss': ['scatter', 'dip', 'lift', 'sweep', 'bloom', 'flip', 'cy-spin'],
    'pages/playrun/components/q-shell/index.wxss': ['qs-pass', 'qs-lift', 'qs-sink', 'qs-fade', 'qs-fall'],
  };
  for (const rel of TARGETS) {
    const css = stripComments(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
    let source = css;
    if (rel.endsWith('/craft.wxss')) {
      assert.ok(css.includes('@import "../../../../style/spin.wxss";'));
      source += stripComments(fs.readFileSync(path.join(ROOT, 'style/spin.wxss'), 'utf8'));
    }
    const defs = new Map();
    for (const m of source.matchAll(/@keyframes\s+([\w-]+)\s*\{((?:[^{}]|\{[^{}]*\})*)\}/g)) {
      defs.set(m[1], m[2]);
    }
    for (const name of expected[rel]) {
      assert.ok(defs.has(name), `${rel} 缺少 @keyframes ${name}`);
      const body = defs.get(name);
      const hasKeyframeStops = /\b(from|to|\d+%)\s*\{/.test(body);
      assert.ok(hasKeyframeStops, `${rel} @keyframes ${name} 缺少起止帧`);
      assert.match(css, new RegExp(`animation\\s*:[^;]*\\b${name}\\b`), `${rel} 未引用 @keyframes ${name}`);
    }
    // 减弱动态规则不得把元素藏成 opacity: 0
    for (const m of css.matchAll(/([^{}]*(?:reduced-motion|is-still|\.still\b)[^{}]*)\{([^{}]*)\}/g)) {
      assert.doesNotMatch(m[2], /opacity\s*:\s*0(?![.\d])/, `${rel} 减弱动态规则 ${m[1].trim()} 不应藏成 opacity:0`);
    }
  }
});
