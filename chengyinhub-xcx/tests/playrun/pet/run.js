/* 阿蓬组验收：node chengyinhub-xcx/tests/playrun/pet/run.js
   --ref <分支>   检查另一个分支（放到临时目录，不动当前目录）
   --all          把 m4-a～m4-d 各自名下的文件叠到 dice/pet-integ 上一起查（也可以 --ref 分支,分支）
   --only 2,4.1   只跑这几条
   --self         反例自检：故意写错的假实现，每一处都要被抓到
   --shots        另外出截图（shots.js），后面可以加 pet、ground、mode 只出一组
   --keep         临时目录留着，好查原因
   --md           输出成可以贴进 PR 的表
   结果：过 / 没过 / 未验。有没过的，退出码是 1。 */
const fs = require('fs'), os = require('os'), path = require('path'), { execFileSync, spawn } = require('child_process'); const { need } = require('./lib/drive.js');
const A = process.argv.slice(2), opt = k => { const i = A.indexOf('--' + k); return i < 0 ? null : A[i + 1] || ''; }, flag = k => A.includes('--' + k), XCX = path.resolve(__dirname, '../../..'), REPO = path.dirname(XCX), git = (...a) => execFileSync('git', a, { cwd: REPO, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 1 << 28 }).trim();
const load = () => fs.readdirSync(path.join(__dirname, 'checks')).filter(f => f.endsWith('.js')).sort().flatMap(f => require('./checks/' + f));
async function runAll(ctx, only, exact) { const rows = [], list = load().filter(c => exact ? only.includes(c.id) : !only || only.some(o => c.id === o || c.id.replace(/[abc]$/, '') === o || c.id.startsWith(o + '.')));
  for (const c of list) { const t = Date.now(), miss = need(ctx, c.needs || []); let r; if (miss) r = { ok: null, note: miss }; else { try { r = await c.run(ctx); } catch (e) { const z = String(e.message).match(/没有这个文件：.*components\/(run-pet|run-ground|run-pet-mode)\//); r = z && ctx.ref && !ctx.ref.includes(',') && !ctx.ref.includes({ 'run-pet': 'm4-a', 'run-ground': 'm4-b', 'run-pet-mode': 'm4-c' }[z[1]]) ? { ok: null, note: '要等别人的文件：' + e.message.split('：')[1].replace(/.*components\//, '') } : { ok: false, note: '跑出错：' + String(e.message || e).split('\n')[0] + (process.env.DEBUG ? '\n' + e.stack : '') }; } } rows.push({ id: c.id, name: c.name, ms: Date.now() - t, ...r }); } return rows; }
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
  const pull = r => { r = r.trim().replace(/^origin\//, ''); for (let i = 0; i < 3; i++) try { git('fetch', '--depth', '50', 'origin', '+refs/heads/' + r + ':refs/remotes/origin/' + r); return 'origin/' + r; } catch (e) { if (/couldn't find|not find remote/.test(String(e.stderr))) break; } for (const x of ['origin/' + r, r]) try { git('rev-parse', '--verify', x); return x; } catch (e) { /* 没有 */ } console.log('没有这个分支：' + r); return null; };
  try { if (flag('all')) ref = 'dice/m4-a,dice/m4-b,dice/m4-c,dice/m4-d'; if (ref) { const list = ref.split(','), many = list.length > 1, TREE = ['chengyinhub-xcx/pages/playrun', 'chengyinhub-xcx/utils', 'chengyinhub-xcx/tests/playrun', 'chengyinhub-xcx/app.json', 'tools/run-assets']; pull('dice/pet-integ'); const heads = list.map(pull).filter(Boolean); if (!heads.length) { process.exitCode = 2; return; } head = many ? base : heads[0];
      tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pet-ref-')); git('worktree', 'add', '--detach', '--no-checkout', tmp, head); for (const p of TREE) try { git('-C', tmp, 'checkout', head, '--', p); } catch (e) { /* 那个分支没有 */ }
      if (many) { const { OWN, D4 } = require('./checks/7-static.js'); for (const h of heads) { const w = (h.match(/m4-[abcd]/) || [])[0]; if (!w) continue; const fs1 = git('ls-tree', '-r', '--name-only', h, '--', ...TREE).split('\n').filter(f => (w === 'm4-d' ? D4.test(f) : OWN[w].test(f) && !(w === 'm4-c' && D4.test(f)) && !(w === 'm4-a' && /(API\.md|clips\.js|space\.js)$/.test(f))) || f.includes('/notes/' + w)); if (fs1.length) git('-C', tmp, 'checkout', h, '--', ...fs1); console.log(w + ' ' + git('rev-parse', '--short', h) + '，' + fs1.length + ' 个文件'); } }
      root = path.join(tmp, 'chengyinhub-xcx'); }
    const base0 = { root, repo: path.dirname(root), git, ref, head: head || 'HEAD', base, local: !ref }; const rows = await split(base0, only); if (flag('md')) console.log('`' + (ref || '当前目录') + '` ' + git('rev-parse', '--short', head || 'HEAD') + '\n'); print(rows, flag('md'));
    const n = k => rows.filter(r => r.ok === k).length; console.log('\n过 ' + n(true) + '，没过 ' + n(false) + '，未验 ' + n(null) + '。用时 ' + ((Date.now() - t0) / 1000).toFixed(1) + ' 秒');
    if (flag('shots')) await require('./shots.js').shoot({ root, part: /^(pet|ground|mode)$/.test(opt('shots')) ? opt('shots') : '', tag: !ref ? '' : ref.includes(',') ? 'all' : ref.replace(/.*\//, '') }); process.exitCode = n(false) ? 1 : 0;
  } finally { if (tmp && flag('keep')) console.log('留着没删：' + tmp); else if (tmp) { try { git('worktree', 'remove', '--force', tmp); } catch (e) { fs.rmSync(tmp, { recursive: true, force: true }); } } }
})();
