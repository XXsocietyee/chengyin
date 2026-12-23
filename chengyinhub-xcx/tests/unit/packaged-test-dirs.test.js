'use strict';
// 2026-12-23 检查脚本按目录名跳过 test/,前提是它们真的不进包、正式代码也不引用它们。
// 哪天有人新建了 test/ 却忘了写进 packOptions.ignore,它会进包又没人扫,这里判红。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '../..');
const SKIP = new Set(['node_modules', 'miniprogram_npm', 'tests', 'scripts']);
const IGNORE = JSON.parse(fs.readFileSync(path.join(ROOT, 'project.config.json'), 'utf8')).packOptions.ignore;

function walk(dir, dirs, files) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name.startsWith('.') || SKIP.has(e.name)) continue;
    const full = path.join(dir, e.name);
    if (!e.isDirectory()) files.push(full);
    else if (e.name === 'test') dirs.push(full);
    else walk(full, dirs, files);
  }
  return { dirs, files };
}

const clean = (value) => value.replace(/^\/|\/$/g, '');
const packed = (file, ignore) => !ignore.some(({ type, value }) => (
  (type === 'file' && clean(value) === file)
  || (type === 'folder' && file.startsWith(`${clean(value)}/`))
  || (type === 'suffix' && file.endsWith(value))
));

function problems(ignore, readFile = (f) => fs.readFileSync(f, 'utf8')) {
  const { dirs, files } = walk(ROOT, [], []);
  const rel = (f) => path.relative(ROOT, f).split(path.sep).join('/');
  const shipped = dirs.map(rel).filter((d) => packed(`${d}/x.js`, ignore)).map((d) => `${d}/ 会进包`);
  const used = [];
  for (const file of files) {
    if (!/\.(js|wxs|json)$/.test(file) || !packed(rel(file), ignore)) continue;
    for (const m of readFile(file).matchAll(/['"](\.{1,2}\/[^'"]*)['"]/g)) {
      if (rel(path.resolve(path.dirname(file), m[1])).split('/').includes('test')) used.push(`${rel(file)} → ${m[1]}`);
    }
  }
  return { count: dirs.length, list: shipped.concat(used) };
}

test('每个 test 目录都不进包，正式代码也不引用它', () => {
  const { count, list } = problems(IGNORE);
  assert.ok(count >= 1, '一个 test 目录都没扫到，检查失效了');
  assert.deepEqual(list, []);
});

test('负控：漏写排除、正式代码引用 test 里的文件，都要判红', () => {
  assert.ok(problems(IGNORE.filter((i) => !/\/test\/?$/.test(i.value))).list.some((x) => x.endsWith('会进包')));
  const victim = path.join(ROOT, 'app.js');
  const read = (f) => (f === victim ? "require('./pages/playrun/core/test/x.js')" : fs.readFileSync(f, 'utf8'));
  assert.deepEqual(problems(IGNORE, read).list, ['app.js → ./pages/playrun/core/test/x.js']);
});
