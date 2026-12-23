'use strict'
const { ok, un, miss } = require('../lib/ctx'), P = require('../lib/play'), { phone } = require('../lib/env')
exports.meta = { id: 3, area: ['duel'], title: '较量', basis: 'm3-b「随机 1000 局一致」「都不多发、不多扣、不卡死」；接口第 12 节 1～5（没有 rid，发 refresh）' }
exports.shards = 4
const KIND = ['start', 'mid', 'end']
/* 画面终点对不对：落的面、传给输赢的数、最后写在骰子上的合计、震动名 */
function judge(o) {
  if (o.bad.length) return o.bad[0]; const d = o.sv.r[o.sv.kind]; if (!o.done) return '没有演到 done'; if (o.dones !== 1) return 'done 发了 ' + o.dones + ' 次'; if (o.lands.slice(-1)[0] !== d.n) return `服务器 ${d.n}，画面落在 ${o.lands.slice(-1)[0]}`
  const f = o.landed.slice(-1)[0]; if (f && f.face !== d.n) return `朝人的是 ${f.face}，服务器 ${d.n}`; const w = o.wins.slice(-1)[0]; if (w) for (const k of ['ok', 'crit', 'lucky', 'total']) if (w[k] !== d[k]) return `输赢里的 ${k}=${w[k]}，服务器 ${d[k]}`
  if (d.total !== d.n && o.face !== String(d.total)) return `合计 ${d.total}，骰子上写的 ${o.face}`; const fl = o.feel.map(q => q[1]), wi = Math.max(...['win', 'close', 'big'].map(k => fl.lastIndexOf(k))), lo = fl.lastIndexOf('lose'); if ((wi >= 0 || lo >= 0) && (wi > lo) !== d.ok) return `服务器${d.ok ? '赢' : '输'}，震动却是${wi > lo ? '赢' : '输'}`; return ''
}
exports.judge = judge
exports.run = async (ctx, sh, n) => {
  if (!ctx.has('duel')) return [miss('1000 局终点一致', 'run-duel')]
  const N = ctx.quick ? 60 : 1000, bad = [], t0 = Date.now(); let runs = 0, full = 0, stuck = '', host = null
  for (let i = sh; i < N; i += n) { if (Date.now() - t0 > 60000) break; const r = P.seeded(i * 31 + 7), kind = KIND[i % 3], hp = 1 + Math.floor(r() * 5), luck = Math.floor(r() * 6), sta = Math.max(1 + Math.floor(r() * 10), 6 - hp - luck), motion = Math.floor(i / n) % 10 === 0; /* 一台手机连着玩 25 局再换新的：省下装模块的时间，也顺带查上一局有没有留下东西 */ if (runs % 25 === 0) host = phone(ctx.files, { seed: i + 1 }); const o = await P.duel(ctx.files, kind, { host, seed: i + 1, reduced: !motion, enter: motion ? 3200 : 800, delay: [0, 300, 3000, 7900][Math.floor(r() * 4)], choose: r() < .6 ? 're' : 'no', sv: { pts: { hp, luck, sta }, deeds: [1, 2, 3].slice(0, Math.floor(r() * 4)) } }); runs++; full += motion; if (o.stuck) { stuck = o.stuck; break } const e = judge(o); if (e) bad.push(`第 ${i} 局 ${kind}：${e}`); o.h.detach() }
  const out = [{ part: 1, N, runs, full, bad, stuck }]; if (stuck) return out
  const C = [
    ['迟到：回执 7900 毫秒才到', { delay: 7900 }, o => judge(o) || o.acts.filter(a => a[1].type === 'roll').length !== 1 && '多发了'],
    ['重复：同一份回执来两次', { twice: 1 }, o => judge(o) || o.lands.length !== 1 && '演了 ' + o.lands.length + ' 遍'],
    ['颠倒：旧的一份后到', { stale: 1 }, judge],
    ['连点十次只发一次', { mash: 10 }, o => judge(o) || o.acts.filter(a => a[1].type === 'roll').length !== 1 && '发了 ' + o.acts.filter(a => a[1].type === 'roll').length + ' 次'],
    ['不肯重掷：发 accept', { choose: 'no', sv: { n: 7, pts: { hp: 2, sta: 8, luck: 4 } } }, o => judge(o) || !o.acts.some(a => a[1].type === 'accept') && '没有发 accept'],
    ['重掷：发 reroll，只演新的一掷', { choose: 're', sv: { n: 7, re: 12, pts: { hp: 2, sta: 8, luck: 4 } } }, o => judge(o) || o.acts.filter(a => a[1].type === 'reroll').length !== 1 && 'reroll 发了 ' + o.acts.filter(a => a[1].type === 'reroll').length + ' 次' || o.sv.rolls !== 2 && '服务器掷了 ' + o.sv.rolls + ' 次'],
    ['断网 8 秒：骰子回手里，发 refresh，再扔能演完', { drop: 1, limit: 9000 }, o => !o.host.trace.some(t => t[0] === 'abort') && '没有调用 die.abort()' || !o.acts.some(a => a[1].type === 'refresh') && '没有发 refresh' || judge(o)],
    ['手机不支持 WebGL：步骤不跳', { noGL: 1 }, o => o.bad[0] || !o.done && '没有演完']]
  for (let i = sh; i < C.length; i += n) { const [name, q, f] = C[i], sv = new P.Server('mid', { n: 9, ...(q.sv || {}) }); if (q.stale) q.stale = { ...sv.view(), stateVersion: 1 }; let e; try { const o = await P.duel(ctx.files, 'mid', { server: sv, ...q, sv: undefined }); e = o.stuck || f(o); o.h.detach() } catch (x) { e = '抛错 ' + x.message } out.push(ok(name, !e, e || '假服务器只掷该掷的次数')) }
  return out
}
exports.merge = (ctx, parts) => { const p = parts.flat(), a = p.filter(q => q.part), rest = p.filter(q => !q.part); if (!a.length) return rest.slice(0, 1); const s = a.find(q => q.stuck); if (s) return [un('1000 局终点一致', s.stuck)]; const runs = a.reduce((x, q) => x + q.runs, 0), bad = a.flatMap(q => q.bad), full = a.reduce((x, q) => x + q.full, 0), m = `${runs}/${a[0].N} 局，其中全动态 ${full}，其余减弱动态`; return [bad.length ? ok('1000 局终点一致', false, `${m}，错 ${bad.length}：${bad.slice(0, 2).join('；')}`) : runs < a[0].N ? un('1000 局终点一致', '时间不够：' + m) : ok('1000 局终点一致', true, m), ...rest] }
