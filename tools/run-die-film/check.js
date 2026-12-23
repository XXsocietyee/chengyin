#!/usr/bin/env node
/* 清单合不合播放那边的规矩，图齐不齐：node tools/run-die-film/check.js [out/manifest.json] */
const fs = require('fs'), path = require('path'), {check} = require('../../chengyinhub-xcx/pages/playrun/components/run-die-film/engine/art.js');
const file = path.resolve(process.argv[2] || path.join(__dirname, 'out/manifest.json')), m = JSON.parse(fs.readFileSync(file, 'utf8')); let bad = 0;
for (const k of Object.keys(m.sets)) {
  const s = m.sets[k], r = check(m, k), files = new Set([...s.loop.sheets, s.ground.sheet, ...Object.values(s.land).flatMap(c => c.sheets), ...Object.keys(s).filter(q => /^face/.test(q)).flatMap(q => Object.values(s[q]).map(c => c.sheet))]);
  files.forEach(f => { if (!fs.existsSync(path.join(path.dirname(file), k, f))) r.push('没有这张图 ' + f); }); console.log(k, r.length ? r.join('；') : `合格，${files.size} 张图`); bad += r.length;
}
process.exit(bad ? 1 : 0);
