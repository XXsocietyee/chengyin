'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const gen = require('../../scripts/gen-look-palettes.js');
const ROOT = path.resolve(__dirname, '../..');
// r17 #8(c4 P1-1 / P1-2):浅底配色不止白档;白字与「答对了」绿在每一档浅底上都要可读。

test('every light palette gets status success / danger >= 4.5:1 on its ground and card', () => {
  const css = fs.readFileSync(path.join(ROOT, 'pages/play/look-tokens.wxss'), 'utf8');
  const lights = gen.all().filter((p) => p.light);
  assert.ok(lights.length >= 5, '纸本四档 + 星尘白 + 末世雾');
  for (const p of lights) {
    const st = p.style.toLowerCase(), k = p.key.toLowerCase();
    const m = css.match(new RegExp('\\.look--' + st + ' \\.atmosphere--' + k + '\\{--cy-color-status-success:(#[0-9A-F]{6});--cy-color-status-danger:(#[0-9A-F]{6})\\}'));
    assert.ok(m, p.style + '·' + p.key + ' 缺浅底判定色');
    for (const c of [m[1], m[2]]) for (const g of [p.bg, p.card]) {
      assert.ok(gen.contrast(c, g) >= 4.5, p.label + ' ' + c + ' on ' + g + ' = ' + gen.contrast(c, g).toFixed(2));
    }
  }
});

test('story-flow and gp2 white-text fixes apply to every atmosphere, not only the white one', () => {
  const css = fs.readFileSync(path.join(ROOT, 'pages/play/index.wxss'), 'utf8');
  assert.doesNotMatch(css, /\.(gp2|chfull)\.atmosphere--white /, '不能只给白档翻色');
  for (const sel of ['.gp2.has-atmo .gp2__input', '.gp2.has-atmo .gp2__back', '.gp2.has-atmo .gp2__cta', '.chfull.has-atmo .chfull__thought-t', '.chfull.has-atmo .chfull__thought-orb']) {
    assert.ok(css.includes(sel), sel);
  }
});
