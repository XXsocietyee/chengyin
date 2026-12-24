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

// 减包 size-h(2026-12-24):登记在 shared-copies.json 里「只留用到的部分」的那几份,比「由规范源重新生成一遍」;
// 规范源必须是同名的另一份 shared/ 副本。没登记裁剪的照旧逐字比。
const manifest = require('../../scripts/shared-copies.json');
const gen = require('../../scripts/gen-shared-copies.js');
const TRIMMED = new Map(manifest.families.flatMap((f) => Object.entries(f.trim || {}).flatMap(([dir, rules]) => Object.keys(rules)
  .map((file) => [path.posix.join(dir, file), path.posix.join(f.source, file)]))));

test('各分包 shared/ 里同名副本逐字一致;裁过的那几份由规范源生成', () => {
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
    const rel = (p) => path.relative(ROOT, p).split(path.sep).join('/');
    for (const p of list.filter((x) => TRIMMED.has(rel(x)))) {
      const source = TRIMMED.get(rel(p));
      assert.ok(list.some((x) => rel(x) === source) && !TRIMMED.has(source), rel(p) + ' 的规范源要是没裁过的同名副本');
      if (fs.readFileSync(p, 'utf8') !== gen.expectedCopy(rel(p), source)) drift.push(key + ' ≠ ' + rel(p));
    }
    const full = list.filter((x) => !TRIMMED.has(rel(x)));
    const first = norm(full[0]);
    for (const p of full.slice(1)) if (norm(p) !== first) drift.push(key + ' ≠ ' + path.relative(ROOT, p));
  }
  assert.deepEqual(drift, [], '副本分叉了:改一份就同步改全部');
});

test('副本里引用的文件都在:清单漏登一份,那个分包一加载就断', () => {
  const lost = [], has = (t) => [t, t + '.js', t + '/index.js', t + '.json'].some((x) => fs.existsSync(x) && fs.statSync(x).isFile());
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : e.name.endsWith('.js') ? [path.join(d, e.name)] : []));
  const dirs = new Set(manifest.families.flatMap((f) => f.copies || []).map((d) => path.join(ROOT, d)).filter((d) => fs.existsSync(d) && fs.statSync(d).isDirectory()));
  for (const d of dirs) for (const f of walk(d)) for (const m of fs.readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\/|(^|\s)\/\/.*$/gm, '').matchAll(/\brequire\(\s*['"](\.[^'"]+)['"]\s*\)/g)) if (!has(path.join(path.dirname(f), m[1]))) lost.push(path.relative(ROOT, f) + ' → ' + m[1]);
  assert.deepEqual(lost, []);
});
