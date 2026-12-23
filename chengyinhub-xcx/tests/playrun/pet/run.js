/* 阿蓬组验收：node chengyinhub-xcx/tests/playrun/pet/run.js
   --ref <分支>   检查另一个分支（放到临时目录，不动当前目录）
   --only 2,4.1   只跑这几条
   --self         反例自检：故意写错的假实现，每一处都要被抓到
   --shots        另外出截图（shots.js）
   --md           输出成可以贴进 PR 的表
   结果：过 / 没过 / 未验。有没过的，退出码是 1。 */
const fs = require('fs'), os = require('os'), path = require('path'), { execFileSync, spawn } = require('child_process'); const { need } = require('./lib/drive.js');
const A = process.argv.slice(2), opt = k => { const i = A.indexOf('--' + k); return i < 0 ? null : A[i + 1] || ''; }, flag = k => A.includes('--' + k), XCX = path.resolve(__dirname, '../../..'), REPO = path.dirname(XCX), git = (...a) => execFileSync('git', a, { cwd: REPO, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 1 << 28 }).trim();
const load = () => fs.readdirSync(path.join(__dirname, 'checks')).filter(f => f.endsWith('.js')).sort().flatMap(f => require('./checks/' + f));
async function runAll(ctx, only, exact) { const rows = [], list = load().filter(c => exact ? only.includes(c.id) : !only || only.some(o => c.id === o || c.id.replace(/[abc]$/, '') === o || c.id.startsWith(o + '.')));
  for (const c of list) { const t = Date.now(), miss = need(ctx, c.needs || []); let r; if (miss) r = { ok: null, note: miss }; else { try { r = await c.run(ctx); } catch (e) { r = { ok: false, note: '跑出错：' + String(e.message || e).split('\n')[0] + (process.env.DEBUG ? '\n' + e.stack : '') }; } } rows.push({ id: c.id, name: c.name, ms: Date.now() - t, ...r }); } return rows; }
/* 拆成几个进程同时跑，表还是按原来的顺序出 */
function split(ctx, only) { const ids = load().map(c => c.id).filter(i => !only || only.some(o => i === o || i.replace(/[abc]$/, '') === o || i.startsWith(o + '.'))), n = Math.max(1, Math.min(6, os.cpus().length, ids.length)), part = Array.from({ length: n }, () => []); ids.forEach((i, k) => part[k % n].push(i));
  return Promise.all(part.map(p => new Promise(done => { const k = spawn(process.execPath, [__filename, '--part', p.join(',')], { env: { ...process.env, PET_CTX: JSON.stringify({ ...ctx, git: 0 }) }, stdio: ['ignore', 'pipe', 'inherit'] }); let out = ''; k.stdout.on('data', d => { out += d; }); k.on('close', () => { try { done(JSON.parse(out.slice(out.lastIndexOf('\n@@') + 3))); } catch (e) { done(p.map(id => ({ id, name: '', ok: false, note: '检查进程中断了' }))); } }); }))).then(l => { const m = new Map(l.flat().map(r => [r.id, r])); return ids.map(i => m.get(i)); }); }
const word = r => r.ok === true ? '过' : r.ok === false ? '没过' : '未验';
function print(rows, md) { if (md) { console.log('| 条目 | 结果 | 证据 |\n|---|---|---|'); rows.forEach(r => console.log('| ' + [r.id + ' ' + r.name, word(r), (r.ok == null ? '未验：' : '') + String(r.note).replace(/\|/g, '/')].join(' | ') + ' |')); } else rows.forEach(r => console.log([r.id.padEnd(5), word(r).padEnd(3), r.name, '—', r.note].join('  '))); }
module.exports = { runAll, XCX, REPO, git };
if (require.main === module) (async () => {
  if (flag('part')) { console.log('\n@@' + JSON.stringify(await runAll({ ...JSON.parse(process.env.PET_CTX), git }, opt('part').split(','), true))); return; }
  const t0 = Date.now(), only = opt('only') && opt('only').split(','); if (flag('self')) process.exit(await require('./self.js')(only));
  let root = XCX, ref = opt('ref'), tmp = null, base = 'origin/dice/pet-integ', head = null;
  try { if (ref) { ref = ref.replace(/^origin\//, ''); try { git('fetch', '--depth', '50', 'origin', '+refs/heads/' + ref + ':refs/remotes/origin/' + ref); head = 'origin/' + ref; } catch (e) { try { head = git('rev-parse', '--verify', ref); } catch (_) { console.log('没有这个分支：' + ref); process.exit(2); } }
      tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pet-ref-')); git('worktree', 'add', '--detach', '--no-checkout', tmp, head); for (const p of ['chengyinhub-xcx/pages/playrun', 'chengyinhub-xcx/utils', 'chengyinhub-xcx/tests/playrun', 'chengyinhub-xcx/app.json', 'tools/run-assets']) try { git('-C', tmp, 'checkout', head, '--', p); } catch (e) { /* 那个分支没有 */ } root = path.join(tmp, 'chengyinhub-xcx'); }
    const base0 = { root, repo: path.dirname(root), git, ref, head: head || 'HEAD', base, local: !ref }; const rows = await split(base0, only); if (flag('md')) console.log('`' + (ref || '当前目录') + '` ' + git('rev-parse', '--short', head || 'HEAD') + '\n'); print(rows, flag('md'));
    const n = k => rows.filter(r => r.ok === k).length; console.log('\n过 ' + n(true) + '，没过 ' + n(false) + '，未验 ' + n(null) + '。用时 ' + ((Date.now() - t0) / 1000).toFixed(1) + ' 秒');
    if (flag('shots')) await require('./shots.js').shoot({ root, tag: ref ? ref.replace(/\W+/g, '-') : '' }); process.exitCode = n(false) ? 1 : 0;
  } finally { if (tmp) { try { git('worktree', 'remove', '--force', tmp); } catch (e) { fs.rmSync(tmp, { recursive: true, force: true }); } } }
})();
