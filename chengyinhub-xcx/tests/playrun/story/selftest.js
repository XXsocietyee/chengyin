'use strict';
/* 证明每条检查真能判「过」也能判「没过」：好夹具该全过；坏夹具每次只坏一处，对应那一小项该没过；空仓库该是「未交付」。
   node check.js --selftest [--only 5,7]。为了快，这里只用两种屏、两个主题、两种配色；全尺寸的那一遍用 --dir fixtures/good 跑。 */
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process'), D = require('./lib/data.js'), BAD = require('./fixtures/bad.js');
const OUT = path.join(__dirname, 'out/selftest'), GOOD = path.join(__dirname, 'fixtures/good'), X = 'chengyinhub-xcx/';
module.exports = async function (only) {
  const { check, code } = require('./check.js'), browser = await require('./lib/stage.js').launch(), t0 = Date.now(), want = only && only.split(',').map(Number); D.LOOKS.splice(2); D.PALS.splice(0, 5, 'default', 'yellow'); D.SIZES.splice(0, 5, [320, 568], [390, 844]);
  fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true }); let wrong = 0; const rows = [];
  const repo = (n, src) => { const d = path.join(OUT, String(n)), g = (...a) => execFileSync('git', ['-C', d, '-c', 'user.name=t', '-c', 'user.email=t@example.invalid', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null', ...a], { stdio: 'ignore' }); fs.mkdirSync(d); if (src) fs.cpSync(src, d, { recursive: true }); fs.writeFileSync(path.join(d, '.keep'), ''); g('init', '-q'); g('add', '-A'); g('commit', '-qm', 'base'); return d; };
  const say = (ok, l) => { if (!ok) wrong++; rows.push((ok ? '对  ' : '错  ') + l); console.log(rows[rows.length - 1]); };
  const proto = 'origin/proto/dice-run';
  /* 空仓库 */
  if (!want) { const r = await check({ dir: repo('empty'), base: 'HEAD', proto, browser, workers: 2 }), wrongs = r.list.filter((c) => c.status !== (c.id === 9 || c.id === 11 ? '过' : '未交付')); say(!wrongs.length && code(r.list) === 2, '空仓库：组件那几条都是「未交付」，退出码 2' + (wrongs.length ? '。不对的：' + wrongs.map((c) => c.id + ' ' + c.status).join('、') : '')); }
  /* 好夹具 */
  { const r = await check({ dir: repo('good', GOOD), base: 'HEAD', proto, only: want, browser, workers: 6 }), b = r.list.filter((c) => c.status !== '过'); say(!b.length && code(r.list) === 0, '好夹具：' + r.list.length + ' 条全过，退出码 0' + (b.length ? '。不对的：' + b.map((c) => c.id + ' ' + c.status + ' ' + c.items.filter((i) => i.状态 !== '过' && !i.常驻).map((i) => i.项 + ' ' + i.证据).slice(0, 2).join('；')).join(' / ') : '')); }
  /* 坏夹具 */
  const list = BAD.filter((b) => !want || want.includes(b[1])); let at = 0;
  await Promise.all(Array.from({ length: 6 }, async () => {
    while (at < list.length) {
      const i = at++, b = list[i], d = repo(i, GOOD), name = b[1] + '. ' + b[0];
      let ok = true; for (let q = 3; q < b.length; q += 3) { const f = path.join(d, X + b[q]), from = b[q + 1], to = typeof b[q + 2] === 'function' ? b[q + 2]() : b[q + 2]; if (to === null) fs.rmSync(f); else if (!from) { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.appendFileSync(f, to); } else { const s = fs.readFileSync(f, 'utf8'); if (!s.includes(from)) { ok = false; say(false, name + '：夹具里找不到要弄坏的那一处'); break; } fs.writeFileSync(f, s.replace(from, () => to)); } } if (!ok) continue;
      const r = await check({ dir: d, base: 'HEAD', proto, only: [b[1]], browser, workers: 3 }), c = r.list[0], hit = c.items.filter((x) => x.状态 === '没过'), m = hit.find((x) => b[2].test(x.项)); say(!!m && code(r.list) === 1, name + (m ? ' → 没过「' + m.项 + '」' + String(m.证据).slice(0, 90) : ' → 没抓到。实际：' + c.status + ' ' + hit.map((x) => x.项 + ' ' + x.证据).join('；').slice(0, 200)));
    }
  }));
  await browser.close(); const s = '自测 ' + rows.length + ' 项，' + (wrong ? wrong + ' 项不对' : '全对') + '，用时 ' + ((Date.now() - t0) / 1000).toFixed(1) + ' 秒'; console.log('\n' + s); fs.writeFileSync(path.join(__dirname, 'out/selftest.txt'), rows.join('\n') + '\n\n' + s + '\n'); fs.rmSync(OUT, { recursive: true, force: true }); process.exitCode = wrong ? 1 : 0;
};
