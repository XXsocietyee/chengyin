'use strict'
/* 假服务器（规则直接用合同里的 rules.js）和一个会按 WXML 绑定动手的假玩家 */
const R = require('../contract/rules.js'), S = require('../contract/samples.json'), { phone, seeded } = require('./env'), M = require('./mini')
const clone = o => JSON.parse(JSON.stringify(o)), NAMES = { peng: '阿蓬', douya: '豆芽', gudu: '咕嘟', mashu: '麻薯', mian: '绵绵' }, D = 'pages/playrun/components/'
class Server {
  constructor(kind, { seed = 1, pts, n, re, deeds = [1], start, pet = 'peng' } = {}) {
    const r = seeded(seed), d = () => 1 + Math.floor(r() * 20); this.kind = kind; this.r = R.create({}, 5); this.v = 1; this.pet = pet; this.rolls = 0
    if (kind !== 'start') { const s0 = start || (pts ? pts.hp + pts.sta + pts.luck : 14); R.step(this.r, { op: 'start', pet }, () => s0); R.step(this.r, { op: 'points', ...(pts || R.suggest(R.base(s0))) }); const keep = clone(this.r.stat); for (let i = 1; i <= (kind === 'end' ? 5 : 3); i++) { this.r.done.push(i); } deeds.forEach(s => this.r.deeds.push(s)); this.r.stat = keep; if (kind === 'end') { R.step(this.r, { op: 'roll', at: 'mid' }, () => 20); this.r.stat = clone(keep) } this.v = 9 }
    const q = [n, re].filter(x => x != null); this.die = () => { this.rolls++; return q.length ? q.shift() : d() }
  }
  view() { const v = R.view(this.r), b = clone(S['还没掷开局']), pet = this.pet, name = NAMES[pet]; Object.assign(b, v, { sessionId: '9000001', stateVersion: this.v, pet: v.pet, suggest: v.phase === 'POINTS' ? R.suggest(v.start.base) : null, clue: v.start && v.start.ok ? '录音机底下压着半张船票，日期是十一年前的今天。' : null, miss: v.mid && v.mid.final && !v.mid.ok ? name + '绕了一圈回来，什么也没找着。' : null }); for (const k of ['start', 'mid', 'end']) if (b[k]) { b[k].kind = k; if (b[k].first) b[k].first.luck = b[k].first.luck } return b }
  act(a) { const p = a.payload || {}, before = JSON.stringify(this.r); try { if (a.type === 'refresh') return this.view(); if (a.type === 'start') R.step(this.r, { op: 'start', pet: this.pet }, this.die); else if (['roll', 'reroll', 'accept'].includes(a.type)) R.step(this.r, { op: a.type, at: p.at }, this.die); else if (a.type === 'points') R.step(this.r, { op: 'points', ...p }); else if (a.type === 'heal') R.step(this.r, { op: 'heal', ...p }); else return { bad: '合同里没有这个 act：' + a.type } } catch (e) { return { bad: a.type + ' ' + JSON.stringify(p) + ' → ' + (e.code || e.message) } } if (JSON.stringify(this.r) !== before) this.v++; return this.view() }
}
const BTN = { re: /再掷|重掷|再来/, no: /认了|认输|算了|就这样/, go: /出发|确认|分好|开始/, keep: /收进背包|收起|收下/ }
const find = (h, re) => h.taps().find(n => re.test(M.label(n)))
/* 甩一下：从骰子身上按住，往上带，松手 */
async function fling(host, h, pad) {
  const n = pad || h.nodes(n => n.bind.touchstart && n.bind.touchend)[0], at = host.die && host.die.at && host.die.at() || { x: host.W / 2, y: host.H * .72 }
  if (!n) { const b = h.taps().find(q => !/再掷|认了/.test(M.label(q))); if (!b) return false; h.tap(b); return true }
  h.touch(n, 'touchstart', at.x, at.y); for (let i = 1; i <= 7; i++) { await host.clock.run(16); h.touch(n, 'touchmove', at.x + i * 2, at.y - i * 26) } h.touch(n, 'touchend', at.x + 14, at.y - 182); if (n.bind.tap && !n.bind.touchmove) h.tap(n); return true
}
/* 走完一场较量。o: {delay:ms|fn(第几次), drop:前几次丢掉, twice, choose:'re'|'no', reduced, mash, stale} */
async function duel(files, kind, o = {}) {
  const host = o.host || phone(files, { seed: o.seed || 1, W: o.W, H: o.H, noGL: o.noGL, dpr: o.dpr }), sv = o.server || new Server(kind, { seed: o.seed, ...o.sv }), acts = [], out = { host, sv, acts, feel: [], bad: [] }; let done = null, sent = 0
  if (o.host) { host.trace.length = host.petLog.length = 0; host.die = null; host.book.errors.length = 0 }
  const h = out.h = host.mount(D + 'run-duel', { show: true, look: o.look || 'stardust', pal: o.pal || 'default', run: sv.view(), result: null, reduced: !!o.reduced, pet: sv.pet, petName: NAMES[sv.pet], data: { kind, at: kind, from: { x: 172, y: 600, w: 46 }, first: kind === 'start', end: kind === 'end' } }, { onEvent(e) {
    if (e.name === 'feel') out.feel.push([e.t, e.detail.name]); if (e.name === 'done') { done = done || e; out.dones = (out.dones || 0) + 1 }
    if (e.name === 'act') { const a = e.detail, i = sent++; acts.push([e.t, a]); if (o.drop && i < o.drop && a.type !== 'refresh') return; const v = sv.act(a); if (v.bad) { out.bad.push(v.bad); return } if (o.drop && a.type === 'refresh' && o.deaf) return; const give = () => { if (h && !h.c.dead) h.set({ run: clone(v), result: clone(v) }) }, ms = typeof o.delay === 'function' ? o.delay(i) : o.delay == null ? 200 : o.delay; host.clock.setTimeout(give, ms); if (o.twice) host.clock.setTimeout(give, ms + 90); if (o.stale) host.clock.setTimeout(() => h.c.dead || h.set({ result: o.stale }), ms + 40) }
  } })
  const W = out.wait = (ms, f) => host.clock.run(ms, f), rolls = () => acts.filter(a => /start|roll/.test(a[1].type)).length, asked = () => !done && find(h, BTN.re)
  await W(o.enter || 3200); if (!done) { for (let i = 0; i < (o.mash || 1); i++) if (!await fling(host, h)) { out.stuck = '画面上没有能动手的地方（WXML 里没绑触摸也没绑点击）'; break } }
  await W(300); if (!acts.length && !out.stuck) { await W(1500); if (!done) await fling(host, h); await W(300) } if (!acts.length) { out.stuck = out.stuck || '甩了两次，没有发出 act'; return out }
  if (o.hold) return out
  for (let k = 0; k < 6 && !done; k++) { const nA = acts.length; await W(o.limit || 20000, () => done || asked()); if (done) break; const re = asked(); if (!re) { if (rolls() < 4 && o.again !== false) { await fling(host, h); await W(200); continue } break } out.asked = (out.asked || 0) + 1; out.askAt = out.askAt || host.clock.now(); out.askNodes = h.taps().map(M.label); if (o.onAsk) o.onAsk(h); await W(60); const no = find(h, BTN.no), b = o.choose === 'no' ? no : re; if (!b) { out.stuck = '问重掷时找不到「认了」'; break } h.tap(b); await W(400); for (let i = 0; o.choose !== 'no' && acts.length === nA && !done && i < 6; i++) { await W(500); if (acts.length === nA) await fling(host, h); await W(200) } }
  if (!out.stuck && !o.noGL && !host.trace.some(t => t[0] === 'land')) out.stuck = '画面走完了，但没有经过接口第 4 节的 makeDie().land()：现在接的多半还是替身骰子'; out.done = done; out.doneAt = done && done.t; const T = host.trace; out.settles = T.filter(t => t[0] === 'die:settle').map(t => t[1]); out.lands = T.filter(t => t[0] === 'land').map(t => t[2]); out.landed = T.filter(t => t[0] === 'landed').map(t => t[2]); out.wins = T.filter(t => t[0] === 'win').map(t => t[2]); out.face = T.filter(t => t[0] === 'face' && t[2] != null).map(t => String(t[2])).pop(); return out
}
module.exports = { Server, duel, fling, find, BTN, NAMES, D, S, R, clone, M, phone, seeded }
