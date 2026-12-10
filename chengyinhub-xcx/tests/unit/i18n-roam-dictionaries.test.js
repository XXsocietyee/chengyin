'use strict';
/* mp-i18n-roam(2026-12-10):漫游/会员/工具/成长/私信/俱乐部玩家页的中英字典与接线一致性。
 * 契约 docs/cloud-1209/mp-i18n-contract.md。约定:WXML 写 {{L.key || '中文原文'}},只被 WXML 用的 key 只需 en;
 * JS 经 t(ns, key) 取的 key 中英都要有。 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');
const PACKAGES = ['subpackageRoam', 'subpackageMember', 'subpackageTools', 'subpackageP3', 'subpackageB', 'pages/club'];

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (e.name !== 'node_modules') walk(p, out); } else out.push(p);
  }
  return out;
}
const rel = (p) => path.relative(ROOT, p).split(path.sep).join('/');

function loadDictionaries() {
  const prev = global.wx;
  global.wx = { getStorageSync: () => '', getAppBaseInfo: () => ({ language: 'zh_CN' }) };
  const all = {};
  try {
    const i18n = require(path.join(ROOT, 'utils/i18n.js'));
    for (const pkg of PACKAGES) {
      const dir = path.join(ROOT, pkg, 'i18n');
      if (!fs.existsSync(dir)) continue;
      for (const f of fs.readdirSync(dir).filter((n) => n.endsWith('.js'))) {
        const src = fs.readFileSync(path.join(dir, f), 'utf8');
        const m = src.match(/register\(\s*'([^']+)'/);
        assert.ok(m, `${pkg}/i18n/${f} 必须调用 i18n.register('<ns>', …)`);
        const table = require(path.join(dir, f));
        all[m[1]] = { pkg, file: `${pkg}/i18n/${f}`, zh: table.zh || {}, en: table.en || {} };
        void i18n;
      }
    }
  } finally {
    global.wx = prev;
  }
  return all;
}

const dicts = loadDictionaries();

test('字典:每个 ns 都有 en,且 en.isEn === true;zh 有的 key en 都有', () => {
  assert.ok(Object.keys(dicts).length > 0, '至少有一个字典');
  for (const [ns, d] of Object.entries(dicts)) {
    assert.equal(d.en.isEn, true, `${d.file} en.isEn`);
    for (const k of Object.keys(d.zh)) {
      const ok = k in d.en || (k + '.other') in d.en;
      assert.ok(ok, `${d.file}: zh 有 ${k},en 缺`);
    }
    for (const [k, v] of Object.entries(d.en)) {
      if (k === 'isEn') continue;
      assert.equal(typeof v, 'string', `${d.file}: en.${k} 必须是字符串`);
      assert.ok(v.length > 0, `${d.file}: en.${k} 不能为空串(空串会回落到中文)`);
      assert.doesNotMatch(v, /[一-鿿]/, `${d.file}: en.${k} 含中文`);
    }
    void ns;
  }
});

test('字典只放在各自分包内(不进主包)', () => {
  for (const d of Object.values(dicts)) {
    assert.ok(PACKAGES.some((p) => d.file.startsWith(p + '/i18n/')), d.file);
  }
});

function attachedNs(src) {
  return [...src.matchAll(/attach\(\s*this\s*,\s*'([^']+)'\s*\)/g)].map((m) => m[1]);
}

test('WXML 里用到的 L.key 在所挂 ns 的 en 里都有,且 WXML 带中文回落', () => {
  const problems = [];
  for (const pkg of PACKAGES) {
    const pkgEn = Object.assign({}, ...Object.values(dicts).filter((d) => d.pkg === pkg).map((d) => d.en));
    for (const file of walk(path.join(ROOT, pkg)).filter((f) => f.endsWith('.wxml'))) {
      const wxml = fs.readFileSync(file, 'utf8');
      const keys = [...new Set([...wxml.matchAll(/\bL\.([A-Za-z_$][\w$]*)/g)].map((m) => m[1]))];
      if (!keys.length) continue;
      const js = file.replace(/\.wxml$/, '.js');
      const ns = fs.existsSync(js) ? attachedNs(fs.readFileSync(js, 'utf8')) : [];
      const en = ns.length ? Object.assign({}, ...ns.map((n) => (dicts[n] || {}).en || {})) : pkgEn;
      for (const k of keys) if (!(k in en)) problems.push(`${rel(file)}: L.${k} 不在 ${ns.join('/') || pkg} 的 en 里`);
      // 除 L.isEn 外,每处 L.key 后面都要跟 || 中文回落(zh 用户看到的仍是原文,首帧也不空)
      for (const m of wxml.matchAll(/\bL\.([A-Za-z_$][\w$]*)(\s*\|\|)?/g)) if (m[1] !== 'isEn' && !m[2]) problems.push(`${rel(file)}: L.${m[1]} 没有 || 中文回落`);

    }
  }
  assert.deepEqual(problems, []);
});

test('JS 里 t(ns, key) 的 key 在 zh 和 en 里都有', () => {
  const problems = [];
  for (const pkg of PACKAGES) {
    for (const file of walk(path.join(ROOT, pkg)).filter((f) => f.endsWith('.js') && !f.includes('/i18n/'))) {
      const src = fs.readFileSync(file, 'utf8');
      const calls = [...src.matchAll(/i18n\.t\(\s*'([^']+)'\s*,\s*'([^']+)'\s*[,)]/g)].map((m) => [m[1], m[2]]);
      const alias = src.match(/const\s+(\w+)\s*=\s*\([^)]*\)\s*=>\s*i18n\.t\(\s*'([^']+)'/) || src.match(/const\s+(\w+)\s*=\s*\w+\s*=>\s*i18n\.t\(\s*'([^']+)'/);
      if (alias) {
        const re = new RegExp('\\b' + alias[1] + "\\(\\s*'([^']+)'\\s*[,)]", 'g');
        for (const m of src.matchAll(re)) calls.push([alias[2], m[1]]);
      }
      for (const [ns, key] of calls) {
        const d = dicts[ns];
        if (!d) { problems.push(`${rel(file)}: 未注册的 ns ${ns}`); continue; }
        if (!(key in d.zh)) problems.push(`${rel(file)}: ${ns}.${key} zh 缺`);
        if (!(key in d.en) && !((key + '.other') in d.en)) problems.push(`${rel(file)}: ${ns}.${key} en 缺`);
      }
    }
  }
  assert.deepEqual(problems, []);
});

test('页面/组件 JS attach 的 ns 都已注册,且同目录 require 了对应字典', () => {
  const problems = [];
  for (const pkg of PACKAGES) {
    for (const file of walk(path.join(ROOT, pkg)).filter((f) => f.endsWith('.js') && !f.includes('/i18n/'))) {
      const src = fs.readFileSync(file, 'utf8');
      for (const ns of attachedNs(src)) {
        if (!dicts[ns]) { problems.push(`${rel(file)}: attach 了未注册的 ns ${ns}`); continue; }
        const dictFile = path.basename(dicts[ns].file, '.js');
        if (!new RegExp(`require\\([^)]*i18n/${dictFile}['"]`).test(src)) problems.push(`${rel(file)}: 没 require ${dicts[ns].file}`);
      }
    }
  }
  assert.deepEqual(problems, []);
});
