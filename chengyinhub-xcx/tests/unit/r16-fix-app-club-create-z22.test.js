'use strict';
// z22 device bugs on the club create flow (pages/club/create):
//  c50bs — intro screen top 3/4 blank: the two sibling wizards show a hero image, create had none.
//  c82s  — light page (.theme-merchant) filled inputs rendered dark grey with dark text.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');
const DIR = path.join(ROOT, 'pages/club/create');
const WXML = fs.readFileSync(path.join(DIR, 'index.wxml'), 'utf8');
const WXSS = fs.readFileSync(path.join(DIR, 'index.wxss'), 'utf8');

test('z22 c50bs: intro screen shows a hero image served from OSS', () => {
  const intro = WXML.slice(WXML.indexOf('class="intro '), WXML.indexOf('intro-cta'));
  const m = intro.match(/<image class="cc-hero" src="([^"]+)" mode="aspectFill"/);
  assert.ok(m, 'intro must render the hero image with aspectFill');
  assert.ok(intro.indexOf('cc-hero') < intro.indexOf('intro__title'), 'hero sits above the title');
  const STORE = path.join(__dirname, '../../../docs/delivery/pkg-1223-cdn-upload');
  assert.ok(fs.existsSync(path.join(STORE, m[1].split('/pkg-1/')[1])), 'hero image file must exist: ' + m[1]);
  assert.match(WXSS, /\.cc-hero \{[^}]*flex: 1;[^}]*width: 100%;/, 'hero fills the free space above the title');
});

test('z22 c82s: light create page inputs use the light-scoped input tokens', () => {
  assert.match(WXML, /^<view class="theme-merchant/, 'create page is the light merchant scope');
  assert.doesNotMatch(WXSS, /--cy-color-input-bg-(empty|filled)/,
    'input-bg-* resolve to dark values at page{} and are not re-declared by .theme-merchant');
  for (const sel of ['cc-input', 'cc-textarea']) {
    assert.match(WXSS, new RegExp(`^\\.${sel} \\{[^}]*background: var\\(--cy-color-input-idle-bg\\);[^}]*color: var\\(--cy-color-input-text\\);`, 'm'), sel);
    assert.match(WXSS, new RegExp(`^\\.${sel}\\.is-filled \\{ background: var\\(--cy-color-input-filled-bg\\); \\}`, 'm'), sel + ' filled');
  }
  const tokens = fs.readFileSync(path.join(ROOT, 'style/tokens.wxss'), 'utf8');
  const lightStart = tokens.indexOf('.theme-merchant {');
  assert.ok(lightStart > 0);
  const light = tokens.slice(lightStart, tokens.indexOf('\n}', lightStart));
  for (const t of ['--cy-color-input-idle-bg', '--cy-color-input-filled-bg', '--cy-color-input-text']) {
    assert.ok(light.includes(t + ':'), 'light block re-declares ' + t);
  }
});
