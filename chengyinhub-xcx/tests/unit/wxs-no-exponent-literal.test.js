'use strict';

// 2026-12-01:pages/crop/crop-gesture.wxs 里的 1e308 让微信上传编译失败(WXS 不认指数字面量)。
// 本地单测与开发者工具预览都不报，只有上传时的服务端编译才报，所以在这里静态挡住。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '../..');

function wxsFiles(dir, out = []) {
  for (const name of fs.readdirSync(dir)) {
    if (name === 'node_modules' || name === 'miniprogram_npm' || name.startsWith('.')) continue;
    const full = path.join(dir, name);
    const stat = fs.statSync(full);
    if (stat.isDirectory()) wxsFiles(full, out);
    else if (name.endsWith('.wxs')) out.push(full);
  }
  return out;
}

test('WXS 不用指数字面量(如 1e308):微信上传编译不认', () => {
  const bad = [];
  for (const file of wxsFiles(ROOT)) {
    const code = fs.readFileSync(file, 'utf8').replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
    if (/(^|[^\w.$])\d+(\.\d+)?[eE][+-]?\d+/.test(code)) bad.push(path.relative(ROOT, file));
  }
  assert.deepEqual(bad, []);
});
