#!/usr/bin/env node
'use strict';
// 核对五个宠物的图：node scripts/pets5-check/run.js            线上逐张核（140 张，约半分钟）
//                  node scripts/pets5-check/run.js --dir <目录>  核本地
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { ART, PETS, CLIP, CELL } = require('../../subpackageMember/components/cy/pet-picker/pets.js');
const list = require('./manifest.json');

const NAMES = Object.keys(list.frames).flatMap((c) => [c + '@stage', c + '@small']).concat('still@stage', 'still@small');
const dirAt = process.argv.indexOf('--dir');
const dir = dirAt > 0 ? process.argv[dirAt + 1] : '';
const get = async (p) => {
  if (dir) return fs.readFileSync(path.join(dir, p));
  const r = await fetch(ART + p);
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return Buffer.from(await r.arrayBuffer());
};

(async () => {
  const bad = [];
  const by = new Map(list.files.map((f) => [f.path, f]));
  for (const p of PETS) for (const n of NAMES) if (!by.has(`${p.id}/${n}.webp`)) bad.push(`${p.id}/${n} 清单里没有`);
  if (by.size !== PETS.length * NAMES.length) bad.push('清单张数 ' + by.size);
  for (const c in CLIP) if (CLIP[c].n !== list.frames[c]) bad.push(c + ' 帧数和面板写的不一样');
  if (CELL.w !== list.cell.stage[0] || CELL.h !== list.cell.stage[1]) bad.push('格子大小和面板写的不一样');
  for (const f of list.files) {
    const [clip, tier] = path.basename(f.path, '.webp').split('@');
    const [w, h] = list.cell[tier];
    const want = clip === 'still' ? [w, h] : [w * 8, h * Math.ceil(list.frames[clip] / 8)];
    if (f.width !== want[0] || f.height !== want[1]) bad.push(f.path + ' 尺寸');
  }
  const todo = list.files.slice();
  const work = async () => {
    for (let f; (f = todo.pop());) {
      try {
        const b = await get(f.path);
        if (crypto.createHash('sha256').update(b).digest('hex') !== f.sha256) bad.push(f.path + ' 内容不一致');
      } catch (e) { bad.push(f.path + ' ' + e.message); }
    }
  };
  await Promise.all(Array.from({ length: 6 }, work));
  for (const p of PETS) console.log(p.name, NAMES.length + ' 张', bad.some((b) => b.startsWith(p.id + '/')) ? '不通过' : '通过');
  bad.forEach((b) => console.log('✗ ' + b));
  console.log(bad.length ? '不通过' : '全部通过');
  process.exitCode = bad.length ? 1 : 0;
})();
