'use strict';
// routes16 cloud-3 review (2026-12-20) — P0 proof.
// WeChat subpackage rule: "packageA 无法 require packageB JS 文件，但可以 require 主包、packageA 内的 JS 文件；
// 使用分包异步化时不受此条限制" (developers.weixin.qq.com/miniprogram/dev/framework/subpackages/basic.html,
// .../subpackages/async.html — cross-subpackage JS only via require.async / require(path, cb)).
// A synchronous require from one ordinary subpackage into another fails at module evaluation time when the
// target subpackage has not been injected yet ("module ... is not defined"), so the requiring Page never registers.
// This test scans every subpackage for literal synchronous require() calls that resolve into a different subpackage.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');
const app = JSON.parse(fs.readFileSync(path.join(ROOT, 'app.json'), 'utf8'));
const roots = (app.subPackages || app.subpackages || []).map((s) => String(s.root).replace(/\/+$/, ''));

function walk(dir, out) {
  if (!fs.existsSync(dir)) return out;
  for (const name of fs.readdirSync(dir)) {
    if (name === 'node_modules' || name === 'miniprogram_npm') continue;
    const p = path.join(dir, name);
    const st = fs.statSync(p);
    if (st.isDirectory()) walk(p, out);
    else if (name.endsWith('.js')) out.push(p);
  }
  return out;
}
function stripComments(src) {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"\\])\/\/.*$/gm, '$1');
}
function ownerRoot(rel) {
  let best = '';
  for (const r of roots) if ((rel === r || rel.startsWith(r + '/')) && r.length > best.length) best = r;
  return best;   // '' = main package
}

function violations(onlyRoots) {
  const found = [];
  for (const r of roots) {
    if (onlyRoots && !onlyRoots.includes(r)) continue;
    for (const file of walk(path.join(ROOT, r), [])) {
      const src = stripComments(fs.readFileSync(file, 'utf8'));
      const re = /(^|[^.\w$])require\(\s*(['"])([^'"]+)\2\s*\)/g;   // require.async(...) does not match
      let m;
      while ((m = re.exec(src))) {
        const spec = m[3];
        if (!spec.startsWith('.') && !spec.startsWith('/')) continue;
        const abs = spec.startsWith('/') ? path.join(ROOT, spec) : path.resolve(path.dirname(file), spec);
        const rel = path.relative(ROOT, abs).split(path.sep).join('/');
        const target = ownerRoot(rel);
        if (target && target !== r) found.push(path.relative(ROOT, file) + ' -> ' + rel);
      }
    }
  }
  return found;
}

test('pages/play and pages/playkit never synchronously require each other (WeChat subpackage rule)', () => {
  const bad = violations(['pages/play', 'pages/playkit']);
  // Fails on fix/routes16-1219: pages/play/utils/play-topbar.js -> pages/playkit/utils/compass-ref.js
  assert.deepStrictEqual(bad, [], 'cross-subpackage synchronous require:\n' + bad.join('\n'));
});
