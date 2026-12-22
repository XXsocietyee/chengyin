'use strict';
/* r17-L20(c4 P2-5):Skyline / WebView 分歧必须登记。
 * 扫描小程序源码里每一处 renderer === / !== 'skyline',逐文件比对 docs/delivery/skyline-evidence/skyline-divergence-register.md
 * 的「处数」列:新分支没登记(或登记了却已删掉)就判红,评审和 agent 才能分清哪些差异是接受的、哪些是临时的。 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const XCX = path.resolve(__dirname, '../..');
const DOC = path.resolve(XCX, '../docs/delivery/skyline-evidence/skyline-divergence-register.md');
const RE = /renderer\s*[!=]==?\s*'skyline'/g;
const SKIP = new Set(['node_modules', 'tests', 'scripts', 'miniprogram_npm', '.git']);

function walk(dir, out) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP.has(e.name)) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (e.name.endsWith('.js')) {
      const n = (fs.readFileSync(p, 'utf8').match(RE) || []).length;
      if (n) out[path.relative(XCX, p).split(path.sep).join('/')] = n;
    }
  }
  return out;
}

function registered() {
  const out = {};
  for (const line of fs.readFileSync(DOC, 'utf8').split('\n')) {
    const m = /^\| `([^`]+\.js)` \| (\d+) \|/.exec(line);
    if (m) out[m[1]] = Number(m[2]);
  }
  return out;
}

test('每一处 Skyline 分支都在登记表里,处数一致', () => {
  const src = walk(XCX, {}), doc = registered();
  assert.ok(Object.keys(doc).length > 10, '登记表解析不到行(锚点失效)');
  for (const [f, n] of Object.entries(src)) {
    assert.ok(doc[f] !== undefined, `${f} 有 ${n} 处 Skyline 分支,但没登记到 skyline-divergence-register.md`);
    assert.equal(doc[f], n, `${f}:源码 ${n} 处,登记表写 ${doc[f]} 处`);
  }
  for (const f of Object.keys(doc)) assert.ok(src[f], `${f} 已没有 Skyline 分支,请从登记表删掉`);
});
