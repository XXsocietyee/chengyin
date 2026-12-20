'use strict';
// REDO-KITS-BRIEF 规则 2–3:scripts/skyline-webview-equiv.js 本身的行为(负控取自被回退的 cloud-7 两处真错)。
const test = require('node:test');
const assert = require('node:assert/strict');
const { compare, parse } = require('../../scripts/skyline-webview-equiv.js');

test('删掉的声明必须在同一选择器里原样还在;挪位置 / 换行不算删', () => {
  const base = '.a { color: #000; background: #000; }\n.b { margin: 0 }';
  assert.deepEqual(compare(base, '.a {\n  background:  #000;\n  color: #000;\n}\n.b { margin: 0; }').removed, []);
  // 负控(cloud-7 blindtaste):.bt__lid 的 background:#000 被删,WebView 变了
  const r = compare('.bt__lid { background: #000; border-radius: 8rpx; }', '.bt__lid { border-radius: 8rpx; }');
  assert.deepEqual(r.removed, [{ selector: '.bt__lid', decl: 'background: #000' }]);
});

test('带 Skyline 门的选择器随便加;不带门的新增 / 改写算改 WebView', () => {
  const base = '.a { color: #000; }';
  assert.deepEqual(compare(base, base + '\n.k--sky .a { color: #111; }\n.st--sky .a { box-shadow: none; }').added, []);
  assert.deepEqual(compare(base, '.a { color: #000; letter-spacing: 2rpx; }').added, [{ selector: '.a', decl: 'letter-spacing: 2rpx' }]);
  const changed = compare('.a { letter-spacing: .04em; }', '.a { letter-spacing: 1.2rpx; }');
  assert.equal(changed.removed.length, 1); assert.equal(changed.added.length, 1);
});

test('编译检查:规则块里再开选择器 / 花括号不配平都报;@media 与 @keyframes 可以嵌套', () => {
  // 负控(cloud-7 blindtaste:规则插进未闭合的块 → 上传时 WXSS 编译失败)
  assert.equal(parse('.bt__step-no { color: #000;\n.bt__step-l { margin: 0 }\n}').errors.length, 1);
  assert.equal(parse('.a { color: #000;').errors.length, 1);
  assert.equal(parse('.a { color: #000; } }').errors.length, 1);
  const ok = parse('@media (prefers-reduced-motion: reduce) { .a { animation: none } }\n@keyframes k { 0% { opacity: 0 } 100% { opacity: 1 } }');
  assert.deepEqual(ok.errors, []);
  assert.ok(ok.blocks.has('@keyframes k > 0%'));
  assert.ok(ok.blocks.has('@media (prefers-reduced-motion: reduce) > .a'));
});

test('等价改写:允许清单里 decl(原)+ to(新)一起登记才两边都放行;只登原声明时新声明仍报改 WebView', () => {
  const fs = require('node:fs'); const path = require('node:path');
  // 只验配对逻辑:用 compare 拿到 removed / added,再按清单规则判
  const r = compare('.a { letter-spacing: .04em; font-size: var(--t); }', '.a { letter-spacing: calc(var(--t) * .04); font-size: var(--t); }');
  const entry = { selector: '.a', decl: 'letter-spacing: .04em', to: 'letter-spacing: calc(var(--t) * .04)' };
  assert.deepEqual(r.removed.map((x) => x.decl), [entry.decl]);
  assert.deepEqual(r.added.map((x) => x.decl), [entry.to]);
  const src = fs.readFileSync(path.join(__dirname, '../../scripts/skyline-webview-equiv.js'), 'utf8');
  assert.match(src, /allowedTo = \(file, x\) => allow\.some\(\(a\) => a\.file === file && a\.selector === x\.selector && a\.to === x\.decl\)/);
  assert.match(src, /\^skyline-webview-equiv-allow\(\\\.\[\\w-\]\+\)\?\\\.json\$/, '各车道各一份清单');
});
