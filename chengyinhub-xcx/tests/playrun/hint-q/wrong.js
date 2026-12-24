#!/usr/bin/env node
'use strict';
// 答错以后的样子，四套：node tests/playrun/hint-q/wrong.js --before 改以前那一份 chengyinhub-xcx --out 目录 [--only 名字] [--ms 错了以后多少毫秒]
const fs = require('fs'), L = require('./look.js');
const ROWS = { 选择: 'pick4', 多选: 'multi4', 选图: 'image4', 选字: 'spell2w', 选字没残笔: 'spell2', 排序: 'order3', 连线: 'match4', 分类: 'sort4' };
const act = () => { const k = window.SHOT.live.kid(), S = window.SHOT, go = (ms) => S.to(S.t + ms); window.FAST = true; return (async () => {
  if (k.play) { const y = k.play; for (const i of [0, 2]) { y.tiles.tap(i, true); await go(300); } await go(1200); }
  else if (k.game) { k.game.model.tap(1); k.game.model.tap(2); await go(600); k.onRun(); await go(900); }
  else if (k._e) { const m = k._e.model; m.G.L.rows.forEach((r, i) => { m.tap(i); if (i === 1) m.tap(i); }); await go(700); m.tap(-1); await go(300); }
  else if (k.r && k.r.m.tapLeft) { const { m } = k.r; m.tap(0); await go(300); m.tapLeft(1); await go(900); }
  else if (k.r) { k.r.m.choose(0); await go(200); } else if (k.scene) { k.scene.choose(k.scene.g.many ? 0 : 2); await go(200); } else { k.m.choose(0); k.kick(); await go(200); }
  if (window.SHOT.live.s.data.go) { window.SHOT.live.s.onGo(); await go(200); }
  await go(800); window.SHOT.live.judge(); })(); };
async function one(b, root, name, look, ms) { const p = await L.page(b, root, ROWS[name], look, 390, 844); await p.go(4200); await p.evaluate(act); await p.go(ms); await L.paint(p); await p.waitForTimeout(400); const s = await p.screenshot({ type: 'png' }); await p.close(); return s; }
(async () => {
  const b = await L.launch(), only = L.arg('--only', Object.keys(ROWS).join()).split(','), ms = Number(L.arg('--ms', 2600)), jobs = []; fs.mkdirSync(L.OUT, { recursive: true }); L.html(L.WAS); L.html(L.HERE);
  only.forEach((n) => jobs.push(async () => { const c = []; for (const [root, say] of L.WAS === L.HERE ? [[L.HERE, '现在']] : [[L.WAS, '改前'], [L.HERE, '改后']]) for (const l of Object.keys(L.LOOKS)) c.push([`${say} · ${L.LOOKS[l]}`, await one(b, root, n, l, ms)]); await L.sheet(b, `答错-${n}`, c, 300, 4); }));
  try { await L.pool(jobs, 3); } finally { await b.close(); }
  console.log(L.errs.length ? `报错：\n${[...new Set(L.errs)].join('\n')}` : '没有报错');
})().catch((e) => { console.error(e); process.exit(1); });
