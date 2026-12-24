#!/usr/bin/env node
'use strict'
/* node chengyinhub-xcx/scripts/dice-check/run.js [--only die,duel,…] [--proto 原型目录] [--shots 输出目录] [--root 仓库根] [--selftest] [--quick] [--json]
   退出码：有「没过」1；没有「没过」但有「缺文件」或「未验」2；全过 0。 */
const fs = require('fs'), os = require('os'), path = require('path'), { spawn } = require('child_process'), A = process.argv.slice(2), flag = n => A.includes('--' + n), arg = (n, d) => { const i = A.indexOf('--' + n); return i < 0 ? d : A[i + 1] }
const REPO = path.resolve(arg('root', path.join(__dirname, '../../..'))), CTX = require('./lib/ctx'), FX = require('./fixtures'), DIR = path.join(__dirname, 'checks'), ALL = fs.readdirSync(DIR).filter(f => f.endsWith('.js')).sort(), AREAS = [...Object.keys(CTX.COMP), 'haptic']
const ctxOf = fake => { const b = fake && FX.BAD.find(q => q[0] === fake), c = CTX.make({ xcx: path.join(REPO, 'chengyinhub-xcx'), repo: REPO, fake }); c.proto = arg('proto', ''); c.shots = arg('shots', ''); c.quick = flag('quick'); Object.assign(c, { changed: [], body: FX.GOOD_BODY }, b && b[5]); return c }
async function one(f, sh, n, fake) { const m = require(path.join(DIR, f)); let r; try { r = await m.run(ctxOf(fake), sh, n) } catch (e) { r = [{ item: '检查跑不起来', res: '没过', ev: String(e && e.stack || e).split('\n').slice(0, 2).join(' ').slice(0, 220) }] } fs.writeSync(1, '\n@@' + JSON.stringify(r) + '\n'); process.exit(0) }
/* 多久没跑完就停：没显卡时整屏的截图画得慢，多给一点 */
const LIMIT = f => /^11/.test(f) ? 240000 : 110000
/* 两条队：算的按核数；截图很吃处理器，会把别的拖到超时，所以排在算的后面 */
const queue = max => { const jobs = []; let live = 0
const pump = () => { while (live < max && jobs.length) { live++; const [a, ok] = jobs.shift(), t = Date.now(), p = spawn(process.execPath, [__filename, ...a], { stdio: ['ignore', 'pipe', 'pipe'] }); let s = '', e = '', late = false; const k = setTimeout(() => { late = true; p.kill('SIGKILL') }, LIMIT(a[1])); p.stdout.on('data', d => { s += d }); p.stderr.on('data', d => { e += d }); p.on('close', () => { clearTimeout(k); live--; if (flag('timing')) console.error(a[1], a[3], Math.round((Date.now() - t) / 100) / 10 + 's'); const i = s.lastIndexOf('@@'); ok({ ms: Date.now() - t, r: i >= 0 ? JSON.parse(s.slice(i + 2)) : [{ item: '检查', res: late ? '未验' : '没过', ev: late ? LIMIT(a[1]) / 1000 + ' 秒没跑完，停掉了' : '进程死了 ' + e.slice(0, 160) }] }); pump() }) } }
  return (a, ok) => { jobs.push([a, ok]); pump() } }
const calc = queue(Math.max(2, os.cpus().length)), pic = queue(2), calcs = [], spawnOne = a => { if (/^11/.test(a[1])) return new Promise(r => setImmediate(r)).then(() => Promise.all(calcs)).then(() => new Promise(ok => pic(a, ok))); const p = new Promise(ok => calc(a, ok)); calcs.push(p); return p }, pass = ['root', 'proto', 'shots'].flatMap(k => arg(k) ? ['--' + k, path.resolve(arg(k))] : []).concat(flag('quick') ? ['--quick'] : [])
async function runFile(f, fake, extra = []) { const m = require(path.join(DIR, f)), n = m.shards && !fake ? m.shards : 1, p = await Promise.all(Array.from({ length: n }, (_, i) => spawnOne(['--one', f, '--sh', i, '--n', n, ...(fake ? ['--fake', fake] : []), ...pass, ...extra]))), rows = m.merge ? m.merge(ctxOf(fake), p.map(q => q.r)) : p.flatMap(q => q.r); return rows.map(r => ({ id: m.meta.id, title: m.meta.title, ...r })) }
const cell = s => String(s).replace(/\|/g, '｜').replace(/\n/g, ' ')
async function main() {
  const t0 = Date.now()
  if (flag('selftest')) {
    const noShot = ALL.filter(f => !/^11/.test(f)), good = (await Promise.all(noShot.map(f => runFile(f, '好假件', ['--quick'])))).flat(), wrong = good.filter(r => r.res !== '过'); console.log(`好假件：${good.length} 条，过 ${good.length - wrong.length}`); wrong.forEach(r => console.log(`  ✗ ${r.id} ${r.item} ${r.res} ${r.ev}`)); let miss = 0; const pics = await require('./checks/11-shots').selftest(ctxOf()).catch(e => ({ 错: e.message })), pr = k => (pics[k] || []).map(q => q.item.replace(/^假件./, '') + ' ' + q.res).join('，'); console.log('截图自证 · 真画了的：' + (pr('好') || JSON.stringify(pics)) + '\n截图自证 · 什么都没画的：' + pr('空')); if (!/不是空白 过/.test(pr('好')) || !/不是空白 没过/.test(pr('空'))) miss++
    const res = await Promise.all(FX.BAD.map(async b => { const f = ALL.find(x => parseInt(x) === b[4]), r = await runFile(f, b[0], ['--quick']); return [b, r.filter(q => q.res === '没过' && q.item !== '检查跑不起来')] })); console.log('\n| 坏假件 | 该哪条报 | 结果 | 报了什么 |\n|---|---|---|---|'); for (const [b, h] of res) { if (!h.length) miss++; console.log(`| ${b[0]} | ${b[4]} | ${h.length ? '抓到' : '**没抓到**'} | ${cell(h.length ? h[0].item + '：' + h[0].ev : '')} |`) } console.log(`\n坏假件 ${res.length} 种，抓到 ${res.length - miss}；用时 ${((Date.now() - t0) / 1000).toFixed(0)} 秒`); process.exitCode = wrong.length || miss ? 1 : 0; return
  }
  const only = arg('only', '').split(',').filter(Boolean), un = only.filter(o => !AREAS.includes(o)); if (un.length) { console.error('不认识：' + un.join('、') + '。可用：' + AREAS.join('、')); process.exit(64) }
  const fs1 = ALL.filter(f => { const a = require(path.join(DIR, f)).meta.area; return !only.length || a.some(x => only.includes(x)) }), rows = (await Promise.all(fs1.map(f => runFile(f)))).flat().sort((a, b) => a.id - b.id), n = k => rows.filter(r => r.res === k).length
  if (flag('json')) console.log(JSON.stringify(rows, null, 1)); else { console.log('| 编号 | 条目 | 结果 | 证据 |\n|---|---|---|---|'); rows.forEach(r => console.log(`| ${r.id} ${r.title} | ${cell(r.item)} | ${r.res} | ${cell(r.ev)} |`)); console.log(`\n过 ${n('过')}，没过 ${n('没过')}，缺文件 ${n('缺文件')}，未验 ${n('未验')}；用时 ${((Date.now() - t0) / 1000).toFixed(0)} 秒`) }
  process.exitCode = n('没过') ? 1 : n('缺文件') || n('未验') ? 2 : 0
}
if (flag('one')) one(arg('one'), +arg('sh', 0), +arg('n', 1), arg('fake')); else main()
