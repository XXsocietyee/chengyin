'use strict';
// 2026-12-09 主包瘦身:只被分包用到的模块下沉成各分包 <根>/shared/<原路径> 的副本。
// 副本必须逐字一致(改一份就要改全部),否则两个分包的行为会悄悄分叉。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');
const app = JSON.parse(fs.readFileSync(path.join(ROOT, 'app.json'), 'utf8'));
const roots = (app.subPackages || app.subpackages || []).map((s) => s.root.replace(/\/$/, ''));

test('各分包 shared/ 里同名副本逐字一致', () => {
  const groups = new Map();
  for (const r of roots) {
    const base = path.join(ROOT, r, 'shared');
    if (!fs.existsSync(base)) continue;
    (function walk(dir) {
      for (const name of fs.readdirSync(dir)) {
        const abs = path.join(dir, name);
        if (fs.statSync(abs).isDirectory()) { walk(abs); continue; }
        const key = path.relative(base, abs);
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(abs);
      }
    })(base);
  }
  assert.ok(groups.size > 0);
  const drift = [];
  for (const [key, list] of groups) {
    const norm = (p) => fs.readFileSync(p, 'utf8').replace(/require\('[^']*'\)/g, "require('…')").replace(/@import\s+'[^']*'/g, "@import '…'");
    const first = norm(list[0]);
    for (const p of list.slice(1)) if (norm(p) !== first) drift.push(key + ' ≠ ' + path.relative(ROOT, p));
  }
  assert.deepEqual(drift, [], '副本分叉了:改一份就同步改全部');
});
