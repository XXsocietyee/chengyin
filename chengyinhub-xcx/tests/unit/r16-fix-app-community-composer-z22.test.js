'use strict';
// z22 community composer / 发现 feed:
//  - location button hidden while the feature is closed (G-08); an existing chip can still be removed
//  - image × uses a single class placed after .cmp-chip-x (descendant selector lost on device, p73s)
//  - 发现 feed reloads on return after an edit (pre-edit text of post 89)
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ROOT = path.resolve(__dirname, '../..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const DIR = 'pages/square/components/cy/post-compose/';

test('z22: location tool hidden while closed; the chip and its × stay so an old draft can drop it', () => {
  const wxml = read(DIR + 'index.wxml');
  assert.match(wxml, /<view class="cmp-tool" wx:if="\{\{!clubId && locationOpen\}\}" bindtap="onPickLocation"/);
  assert.match(wxml, /<view class="cmp-chip" wx:if="\{\{address\}\}"/);
  assert.match(read(DIR + 'index.js'), /\n    locationOpen: false,\n/);
});

test('z22: image × is a single class rule after the base chip × rule', () => {
  const wxml = read(DIR + 'index.wxml');
  assert.match(wxml, /class="cmp-chip-x cmp-pic-x" catchtap="onClearPic"/);
  const wxss = read(DIR + 'index.wxss');
  assert.doesNotMatch(wxss, /\.cmp-pic \.cmp-chip-x/);
  const base = wxss.indexOf('.cmp-chip-x {');
  const pic = wxss.indexOf('.cmp-pic-x {');
  assert.ok(base >= 0 && pic > base, 'same specificity, so it must come later');
  assert.match(wxss.slice(pic, wxss.indexOf('}', pic)), /position: absolute;[\s\S]*top: var\(--cy-space-1\);[\s\S]*right: var\(--cy-space-1\);/);
});

test('z22: 发现 feed reloads on show when the feed version moved, and accepts the detail page dirty hook', () => {
  const js = read('pages/talent/list/index.js');
  assert.match(js, /markSquareListDirty\(\) \{ this\._feedSeen = -1; \}/);
  assert.match(js, /this\._feedSeen = app\.globalData\.squareListDirtyVersion \|\| 0;/);
  assert.match(js, /else if \(this\.data\.activeTopTab === 'feed' && this\._feedSeen != null && this\._feedSeen !== \(app\.globalData\.squareListDirtyVersion \|\| 0\)\) this\.loadFeed\(\);/);
});
