'use strict';
/* 出图给组长看：每个组件的 demo 状态 × 四主题一张；和原型同一状态并排一张。只出图，不判像不像。 */
const fs = require('fs'), path = require('path'), http = require('http'), { execFileSync } = require('child_process');
const D = require('./data.js'), { proto } = require('./static.js'), { optOf } = require('./live.js'), P = D.props;
const W = 390, H = 844, LOOKS = ['stardust', 'paper', 'survival', 'cyber'], CN = { stardust: '星尘', paper: '纸本', survival: '末世', cyber: '城市' }, TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.png': 'image/png', '.mp3': 'audio/mpeg' };
/* 原型里站到同一状态的做法：[组件, 名字, 原型怎么走过去, 等几毫秒, 我们这边的数据, 我们等几毫秒] */
const GO = (s) => 'try{RP.go("' + s + '","")}catch(e){}', END = (ok) => GO('fin') + ';S.run.end={n:' + (ok ? 13 : 5) + ',total:' + (ok ? 21 : 13) + ',ok:' + ok + '};S.ending=RUN.tail(S.g.chapters.find(x=>x.end),' + ok + ');S.inEnding=true;openChapter()';
const PAIR = [
  ['story-side', '支线入口', GO('side'), 3500, () => D.side(), 900],
  ['story-echo', '做完的站', GO('side') + ';setTimeout(()=>{const r=SCR.querySelector(".rd"),e=SCR.querySelector(".ec");if(r&&e)r.scrollTop+=e.getBoundingClientRect().top-420},1500)', 3500, () => D.echo({ kind: 'text', answer: '带子', said: [] }), 900],
  ['story-ending', '结局 圆满 第一屏', END(true), 5200, () => D.ending('whole', { said: D.SAID, lines: D.WHOLE.slice(0, 2) }), 1900],
  ['story-ending', '结局 遗憾 最后', END(false) + ';setTimeout(()=>{const r=SCR.querySelector(".rd");r.dispatchEvent(new Event("pointerdown"));r.scrollTop=1e6},3000)', 5200, () => D.ending('regret', { said: D.SAID, lines: D.REGRET.slice(0, 3) }), 7000],
  ['run-card', '纪念卡', GO('fin'), 3500, () => D.card({ dice: [D.die('start', 12, 11, true), D.die('mid', 20, 16, true), D.die('end', 21, 22, true)] }), 1500],
  ['story-die', '路上那颗', GO('mid'), 3500, () => D.dot(), 900],
];
const git = (d) => execFileSync('git', ['-C', d, 'rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim();
async function protoShots(b, dir, ref, need) {
  const R = proto(dir, ref); if (!R) return null; const cache = path.join(require('os').tmpdir(), 'cy-story-proto-' + R.rev.slice(0, 9)), src = path.join(cache, 'src'), miss = PAIR.map((p, i) => [p, i]).filter(([p]) => need.includes(p[0])).flatMap(([p, i]) => LOOKS.map((l) => [p, i, l])).filter(([, i, l]) => !fs.existsSync(path.join(cache, i + '-' + l + '.jpg')));
  if (!miss.length) return cache; if (!fs.existsSync(path.join(src, 'proto/run/site/index.html'))) { fs.mkdirSync(src, { recursive: true }); const tar = execFileSync('git', ['-C', git(R.dir), 'archive', R.rev, 'proto/run/site'], { maxBuffer: 1 << 29 }); execFileSync('tar', ['-x', '-C', src], { input: tar, maxBuffer: 1 << 29 }); }
  const site = path.join(src, 'proto/run/site'), srv = http.createServer((q, s) => { const f = path.join(site, path.normalize(decodeURIComponent(q.url.split('?')[0])).replace(/^\/$/, '/index.html')); if (!f.startsWith(site) || !fs.existsSync(f)) { s.statusCode = 404; return s.end(); } s.setHeader('content-type', TYPE[path.extname(f)] || 'application/octet-stream'); s.end(fs.readFileSync(f)); }); await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  let at = 0; await Promise.all(Array.from({ length: Math.min(6, miss.length) }, async () => { const c = await b.newContext({ viewport: { width: 1300, height: 950 } }); while (at < miss.length) { const [p, i, l] = miss[at++], g = await c.newPage(); try { await g.goto('http://127.0.0.1:' + srv.address().port + '/', { waitUntil: 'load' }); await g.waitForFunction(() => window.RP); await g.evaluate(([l, s]) => { try { RP.set(0, l, 'default'); } catch (_) { /* 面板少了几条路线，不影响画面 */ } (0, eval)(s); }, [l, p[2]]); await g.waitForTimeout(p[3]); const r = await g.locator('.phone').first().boundingBox(); await g.screenshot({ path: path.join(cache, i + '-' + l + '.jpg'), type: 'jpeg', quality: 80, clip: r }); } catch (e) { console.log('原型 ' + p[1] + ' ' + l + ' 没截到：' + String(e.message).split('\n')[0]); } finally { await g.close(); } } await c.close(); }));
  srv.close(); return cache;
}
async function sheet(b, file, title, rows, w) {
  const c = await b.newContext({ viewport: { width: 200, height: 200 } }), p = await c.newPage(), img = (x) => (x ? '<img style="width:' + w + 'px;display:block" src="data:image/' + (x[0] === 0x89 ? 'png' : 'jpeg') + ';base64,' + x.toString('base64') + '">' : '<div style="width:' + w + 'px">没截到</div>');
  await p.setContent('<meta charset="utf-8"><body style="margin:0;background:#666;color:#fff;font:14px sans-serif"><div id="a" style="display:inline-block;padding:12px"><b>' + title + '</b>' + rows.map((r) => '<div style="margin:12px 0 4px">' + r[0] + '</div><div style="display:flex;gap:8px;flex-wrap:nowrap">' + r[1].map(img).join('') + '</div>').join('') + '</div>'); await p.waitForFunction(() => [...document.images].every((i) => i.complete)); await p.locator('#a').screenshot({ path: file, type: 'jpeg', quality: 82 }); await c.close();
}
module.exports = async function (x, out) {
  const dir = path.join(out, 'shots'), have = D.NAMES.filter(x.have), b = x.st.browser; fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  const mine = (k, props, o, wait) => x.st.run([W, H], async (p) => { await p.evaluate(async ([k, props, o, wait]) => { const M = window.MINI; await M.go(k, props, o); for (let i = 0; i < 6; i++) { M.drive(); await M.tick(16); } await M.tick(wait); await M.settle(); }, [k, props, o, wait]); return p.screenshot({ type: 'jpeg', quality: 80 }); });
  const cache = protoShots(b, x.dir, x.proto, have);
  await Promise.all(have.map(async (k) => { const names = await x.st.run([W, H], (p) => p.evaluate((k) => { try { const s = window.MINI.requireFrom('pages/playrun/components/' + k)('./demo.js').states; return Object.keys(s).map((n) => [n, s[n]]); } catch (_) { return []; } }, k)); const o = optOf(k); const rows = await Promise.all(names.slice(0, 12).map(async ([n, s]) => [n, await Promise.all(LOOKS.map((look) => mine(k, Object.assign({}, s, { look }), o, 5000)))])); if (rows.length) await sheet(b, path.join(dir, k + '-各状态.jpg'), k + '：每行一个状态，左到右 ' + LOOKS.map((l) => CN[l]).join('、'), rows, 200); }));
  const pc = await cache, read = (i, l) => { const f = pc && path.join(pc, i + '-' + l + '.jpg'); return f && fs.existsSync(f) ? fs.readFileSync(f) : null; };
  await Promise.all(PAIR.map(async ([k, n, , , data, wait], i) => { if (!have.includes(k)) return; const us = await Promise.all(LOOKS.map((look) => mine(k, P({ look, data: data() }), optOf(k), wait))); await sheet(b, path.join(dir, '对照-' + n.replace(/ /g, '-') + '.jpg'), n + '：每组左边是原型，右边是小程序组件。像不像由组长判', [0, 2].map((q) => [LOOKS.slice(q, q + 2).map((l) => CN[l]).join('　／　'), [0, 1].flatMap((j) => [read(i, LOOKS[q + j]), us[q + j]])]), 300); }));
  if (x.sharePics && x.sharePics.length) await sheet(b, path.join(dir, '分享图-四主题五配色.jpg'), '分享图：每行一个主题，左到右 ' + D.PALS.join('、'), D.LOOKS.map((l) => [CN[l], x.sharePics.filter(([a]) => a.startsWith(l + '/')).sort((a, c) => D.PALS.indexOf(a[0].split('/')[1]) - D.PALS.indexOf(c[0].split('/')[1])).map(([, u]) => Buffer.from(u.split(',')[1], 'base64'))]), 180);
  console.log('\n出图 ' + fs.readdirSync(dir).length + ' 张，在 ' + path.relative(process.cwd(), dir));
};
