#!/usr/bin/env node
'use strict';
// 把 q-shell 里的占位换成已经推上来的真组件：node chengyinhub-xcx/tests/playrun/m5-0/wire.js（加 --check 只查不改）
const fs = require('fs'), path = require('path');
const DIR = path.resolve(__dirname, '../../../pages/playrun/components'), SH = path.join(DIR, 'q-shell');
const KID = { 'q-spell': 'spell', 'q-order': 'order', 'q-match': 'match', 'q-image': 'image', 'q-sorting': 'sorting', 'q-story': 'story', 'q-choice': 'choice', 'q-dot': 'choice-dot' };
const has = (f) => fs.existsSync(path.join(DIR, f));
function wired() {
  const using = {}, pets = [];
  Object.keys(KID).forEach((n) => { using[n] = has(n + '/index.json') ? `../${n}/index` : './ph/index'; if (has(n + '/pet.js')) pets.push(`  '${KID[n]}': require('../${n}/pet.js'),`); });
  using['run-pet'] = has('run-pet/index.json') ? '../run-pet/index' : './pet-ph/index';
  const kinds = fs.readFileSync(path.join(SH, 'kinds.js'), 'utf8').replace(/(\/\* wire:start \*\/\n)[\s\S]*?( *\/\* wire:end \*\/)/, (_, a, b) => a + pets.map((p) => p + '\n').join('') + b);
  const entry = fs.readFileSync(path.join(SH, 'entry.js'), 'utf8').replace(/require\('[^']*entry\.js'\)(?=;.*wire:entry)/, has('q-kit/entry.js') ? "require('../q-kit/entry.js')" : "require('./_stub-entry.js')");
  return { 'index.json': JSON.stringify({ component: true, usingComponents: using }, null, 2) + '\n', 'kinds.js': kinds, 'entry.js': entry };
}
function stale() { const w = wired(); return Object.keys(w).filter((f) => fs.readFileSync(path.join(SH, f), 'utf8') !== w[f]); }
if (require.main === module) {
  const old = stale(), w = wired();
  if (process.argv.includes('--check')) { console.log(old.length ? '要重新接：' + old.join('、') : '接线是新的'); process.exit(old.length ? 1 : 0); }
  old.forEach((f) => fs.writeFileSync(path.join(SH, f), w[f])); console.log(old.length ? '改了 ' + old.join('、') : '不用改');
}
module.exports = { stale };
