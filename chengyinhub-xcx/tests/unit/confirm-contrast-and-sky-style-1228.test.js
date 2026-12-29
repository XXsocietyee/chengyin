'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { contrast } = require('../../pages/playrun/skins/index.js');
const { colors } = require('../../pages/playrun/components/q-kit/colors.js');

const ROOT = path.join(__dirname, '../..');
const hex2rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const comp = (fg, bg, a) => {
  const f = hex2rgb(fg), b = hex2rgb(bg);
  return '#' + f.map((v, i) => Math.round(v * a + b[i] * (1 - a)).toString(16).padStart(2, '0')).join('');
};

test('灰确认按钮不再用整颗 opacity 冲淡字和底，且四套外观合成对比度均 ≥ 4.5', () => {
  const wxss = fs.readFileSync(path.join(ROOT, 'pages/playrun/components/q-shell/index.wxss'), 'utf8');
  const rule = wxss.match(/\.qs\s+\.qs__go\.is-confirm\.is-muted\s*\{([^}]*)\}/);
  assert.ok(rule, '应找到 .qs .qs__go.is-confirm.is-muted 规则');
  assert.match(rule[1], /background\s*:\s*var\(--qs-k-dim\)/);
  assert.match(rule[1], /color\s*:\s*var\(--qs-ink-dim\)/);
  assert.ok(!/opacity\s*:\s*0?\.[0-8]/.test(rule[1]), '不得用整颗按钮低 opacity 冲淡字和底');

  const js = fs.readFileSync(path.join(ROOT, 'pages/playrun/components/q-shell/index.js'), 'utf8');
  const bgA = Number((js.match(/--qs-k-dim:\$\{rgba\(c\.k,\s*([\d.]+)\)\}/) || [])[1]);
  const fgA = Number((js.match(/--qs-ink-dim:\$\{rgba\(c\.ink,\s*([\d.]+)\)\}/) || [])[1]);
  assert.ok(bgA > 0 && bgA < 0.3, `背景透明度应体现未就绪 (${bgA})`);
  assert.ok(fgA >= 0.6 && fgA <= 0.95, `文字透明度应清晰可读 (${fgA})`);

  for (const look of ['stardust', 'paper', 'survival', 'cyber']) {
    const c = colors(look, 'default', true);
    for (const [label, backdrop] of [['纯底', c.bg], ['纸纹亮底', '#42403a']]) {
      const effBg = comp(c.k, backdrop, bgA);
      const effText = comp(c.ink, effBg, fgA);
      const cr = contrast(effText, effBg);
      assert.ok(cr >= 4.5, `${look} (${label}): 合成对比度=${cr.toFixed(2)} < 4.5 (effBg=${effBg}, effText=${effText})`);
    }
  }
});

test('Skyline 下 .plift / .pcurl--t / .pcurl--b 不再写冲突的行内 opacity/transform', () => {
  const wxml = fs.readFileSync(path.join(ROOT, 'pages/play/index.wxml'), 'utf8');
  for (const cls of ['plift', 'pcurl pcurl--t', 'pcurl pcurl--b']) {
    const m = wxml.match(new RegExp(`<view class="${cls}"[^>]*style="([^"]*)"`));
    assert.ok(m, `应找到 .${cls}`);
    assert.match(m[1], /sky\s*\?\s*''\s*:/, `.${cls} 在 Skyline 下应让位给 applyAnimatedStyle`);
  }
});
