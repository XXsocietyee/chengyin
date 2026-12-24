'use strict';
// 组件发的震动名都要在 core/haptic.js 的表里，不在就一下都不震，也不报错
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../../pages/playrun/components');
const PASS = path.resolve(__dirname, '../../subpackagePass/run-passport');
const { TABLE } = require('../../pages/playrun/core/haptic.js');
// fireFeel('x')、feel(t, 'x')、buzz(s, 'x')、emit('feel', 'x')、triggerEvent('feel', { name: 'x' })
const CALL = /(?:\b(?:fireFeel|feel|buzz)\(|'feel',)((?:[^()\n]|\([^()\n]*\))*)/g;
const WORD = /(?:^|[,?:]|name:)\s*'([a-z]+)'/g;

function namesIn(source) {
  const code = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '');
  return [...code.matchAll(CALL)].flatMap((m) => [...m[1].split(/[;}]/)[0].matchAll(WORD)].map((w) => w[1]));
}

function files(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) return /^(test|tests|stub)$/.test(e.name) ? [] : files(full);
    return /\.js$/.test(e.name) && !/test|demo/.test(e.name) ? [full] : [];
  });
}

test('认得各种写法', () => {
  assert.deepEqual(namesIn("this.fireFeel('tap'); feel(t + 3, 'slam'); emit('feel', { name: 'oops' });"), ['tap', 'slam', 'oops']);
  assert.deepEqual(namesIn("K.buzz(s, s.face === 20 ? 'win' : ok ? 'hit' : 'bad'); // feel('no')"), ['win', 'hit', 'bad']);
});

test('组件发的震动名都在表里', () => {
  const all = [ROOT, PASS].flatMap(files).flatMap((f) => namesIn(fs.readFileSync(f, 'utf8')).map((name) => ({ f: path.relative(ROOT, f), name })));
  assert.ok(all.length > 40, `只找到 ${all.length} 处`);
  assert.deepEqual(all.filter(({ name }) => !(name in TABLE)), []);
});
