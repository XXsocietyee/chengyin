#!/usr/bin/env node
'use strict';
/* 故事组验收。
   node chengyinhub-xcx/tests/playrun/story/check.js [--dir <仓库根>] [--only 5,7] [--no-shots] [--all] [--base <起点提交>] [--fixture] [--selftest]
   --fixture 拿好夹具当仓库跑一遍；--selftest 正反夹具全跑。
   退出码：0 全过；1 有「没过」；2 没有「没过」，但有「未交付」或「未验」。README.md 写了怎么读结果。 */
const fs = require('fs'), path = require('path'), os = require('os');
const { Check } = require('./lib/report.js'), D = require('./lib/data.js'), ST = require('./lib/static.js'), LIVE = require('./lib/live.js'), { stage } = require('./lib/stage.js');
const LIST = [[1, '接口', LIVE.api], [2, '图片揭开', LIVE.pic], [3, '支线', LIVE.side], [4, '到底只前进一次', LIVE.once], [5, '结局两版', LIVE.ending], [6, '纪念卡', LIVE.card], [7, '分享图', LIVE.share], [8, '对比度', LIVE.contrast], [9, '旧主题不变', (x, c) => ST.old(c, x.dir, x.base)], [10, '分包体积', (x, c) => ST.size(c, x.dir)], [11, '公开仓库卫生', (x, c) => ST.clean(c, x.dir, x.base)], [12, '五个宠物', LIVE.pets], [13, '主操作和示范', LIVE.hint], [14, '网页对照表', (x, c) => ST.compare(c, x.dir, ST.proto(x.dir, x.proto))], [15, '正文里的骰子', LIVE.dot]];
const LIVES = new Set([1, 2, 3, 4, 5, 6, 7, 8, 12, 13, 15]);

async function check(o) {
  const dir = path.resolve(o.dir), root = path.join(dir, 'chengyinhub-xcx'), memo = {}, base = path.join(root, 'pages/playrun/components');
  const x = { dir, root, base: o.base || '2370ded6a', proto: o.proto || 'origin/proto/dice-run', shots: !!o.shots, have: (k) => fs.existsSync(path.join(base, k, 'index.js')), src: (k) => memo[k] || (memo[k] = ST.sources(dir, k)) };
  const list = LIST.filter((l) => !o.only || o.only.includes(l[0])), any = D.NAMES.some(x.have), live = any && list.some((l) => LIVES.has(l[0])); let why = '';
  if (live) { try { x.st = await stage(root, o.workers || Math.max(3, Math.min(10, os.cpus().length * 2)), o.browser); } catch (e) { why = String(e.message).split('\n')[0]; } }
  const out = await Promise.all(list.map(async ([id, name, fn]) => { const c = new Check(id, name), t = Date.now(); if (LIVES.has(id) && why) c.skip('要开浏览器', '浏览器起不来：' + why); else { try { await fn(x, c); } catch (e) { c.is(false, '检查自己跑不下去', String(e && e.stack || e).split('\n').slice(0, 3).join(' ')); } } c.ms = Date.now() - t; o.each && o.each(c); return c; }));
  if (x.st) { if (o.shots) { try { await require('./lib/shots.js')(x, o.out); } catch (e) { console.log('出图没出完：' + String(e.message).split('\n')[0]); } } await x.st.close(); }
  return { list: out, x };
}
const code = (l) => (l.some((c) => c.status === '没过') ? 1 : l.some((c) => c.status !== '过') ? 2 : 0);
module.exports = { check, code, LIST };

if (require.main === module) (async () => {
  const A = process.argv.slice(2), get = (k) => { const i = A.indexOf(k); return i < 0 ? null : A[i + 1]; }, t = Date.now();
  if (A.includes('--selftest')) return require('./selftest.js')(get('--only'));
  const out = path.join(__dirname, 'out'); fs.mkdirSync(out, { recursive: true });
  const U = require('./lib/unpack.js'), fx = A.includes('--fixture') && U.init(U.unpack(path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'cy-story-')), 'fixture')));
  const r = await check({ dir: fx || get('--dir') || path.resolve(__dirname, '../../../..'), base: fx ? 'HEAD' : get('--base'), proto: get('--proto'), only: get('--only') && get('--only').split(',').map(Number), shots: !A.includes('--no-shots'), out });
  r.list.forEach((c) => { console.log('\n' + c.status + '  ' + c.id + '. ' + c.name + '（' + (c.ms / 1000).toFixed(1) + 's）'); const seen = {}; c.items.forEach((i) => { const k = i.状态 + i.项; if (seen[k]) return; seen[k] = 1; if (c.items.length > 14 && i.状态 === '过' && !A.includes('--all')) { c._n = (c._n || 0) + 1; return; } console.log('    ' + i.状态 + '  ' + i.项 + (i.证据 ? ' — ' + i.证据 : '')); }); if (c._n) console.log('    过  另有 ' + c._n + ' 项（加 --all 全列，out/report.json 里有）'); });
  const n = (s) => r.list.filter((c) => c.status === s).length, sec = ((Date.now() - t) / 1000).toFixed(1), ex = code(r.list);
  console.log('\n合计：过 ' + n('过') + '，没过 ' + n('没过') + '，未交付 ' + n('未交付') + '，未验 ' + n('未验') + '。用时 ' + sec + ' 秒，退出码 ' + ex + '。真机和微信开发者工具：未验。');
  fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify({ 用时秒: +sec, 退出码: ex, 真机: '未验', 微信开发者工具: '未验', 条目: r.list.map((c) => ({ 编号: c.id, 名字: c.name, 结果: c.status, 用时毫秒: c.ms, 小项: c.items })) }, null, 1)); if (fx) fs.rmSync(path.dirname(fx), { recursive: true, force: true }); process.exitCode = ex;
})().catch((e) => { console.error(e); process.exit(1); });
