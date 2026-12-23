/* 掷骰一局的参考实现：纯函数，不碰网络、不碰时间。Java、小程序、App 各写各的，但都要和这一份算出同样的结果。
   数字来自原型：open.js（分点、补点）、run.js（加成、幸运 +1、体力 -1）、dice.js（输赢、重掷）、ball.js（归零）。 */
'use strict'
const CAP = { hp: 5, sta: 10, luck: 5 }
const MIN = { hp: 1, sta: 1, luck: 0 }
const PETS = ['peng', 'douya', 'gudu', 'mashu', 'mian']
/** 有对错的题。只有这些答错扣生命、一次答对给幸运；拍照、罗盘、留言、剧情选择都不算 */
const GRADED = ['choice', 'image', 'spell', 'order', 'match', 'sorting', 'estimate']
const DEF = { startNeed: 11, midNeed: 16, endNeed: 22, afterStop: 3, heal: { hp: 2, sta: 3 }, hasClue: true, hasSide: true, hasSideQuestion: true, staStops: null, safeStops: [], luckStops: null }
const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
const err = code => { const e = new Error(code); e.code = code; return e }

/** 可以分的点数：不到 6 的补到 6 */
const base = n => Math.max(6, n)
/** 打开分点那一屏时，先替玩家分好的样子 */
function suggest(total) {
  const v = { hp: Math.floor(total * 0.25 + 0.5), sta: 0, luck: Math.floor(total * 0.25 + 0.5) }
  v.sta = total - v.hp - v.luck
  while (v.sta > CAP.sta) { v.sta--; if (v.hp < CAP.hp) v.hp++; else v.luck++ }
  return v
}
const pointsOk = (total, v) => ['hp', 'sta', 'luck'].every(k => Number.isInteger(v[k]) && v[k] >= MIN[k] && v[k] <= CAP[k]) && v.hp + v.sta + v.luck === total

/** 加成。at = mid | end */
function bonus(at, s) {
  const out = []
  for (let i = 0; i < s.hp; i++) out.push({ k: 'hp', n: 1 })
  s.deeds.slice().sort((a, b) => a - b).slice(-3).forEach(stop => out.push({ k: 'deed', n: 1, stop }))
  if (at === 'mid' && s.startOk) out.push({ k: 'clue', n: 2 })
  if (at === 'end' && s.sideDone) out.push({ k: 'side', n: 2 })
  return out
}
/** 一颗骰子的输赢。先看 20，再看幸运面，再看加起来够不够 */
function judge(n, need, plus, luck) {
  if (n === 20) return { total: 20, ok: true, crit: true, lucky: false }
  if (n <= luck) return { total: n, ok: true, crit: false, lucky: true }
  return { total: n + plus, ok: n + plus >= need, crit: false, lucky: false }
}

function create(cfg, stops) {
  return { cfg: Object.assign({}, DEF, cfg), stops, stat: null, pet: null, start: null, mid: null, end: null, points: null, deeds: [], gifts: [], done: [], side: null, heals: { hp: 0, sta: 0 } }
}
const zero = r => r.stat ? ['hp', 'sta'].filter(k => r.stat[k] === 0) : []
/** 路上那一掷有没有：有支线就有；只有线索、开局又没赢到，也有 */
const hasMid = r => r.cfg.hasSide || (r.cfg.hasClue && !!r.start && !r.start.ok)
const open = r => r.mid && !r.mid.final ? 'mid' : r.end && !r.end.final ? 'end' : ''
function phase(r) {
  if (!r.start) return 'START'
  if (!r.points) return 'POINTS'
  if (open(r)) return 'ASK'
  return r.end ? 'DONE' : 'PLAY'
}
/** 现在能掷哪一颗，没有就是空 */
function canRoll(r) {
  if (phase(r) !== 'PLAY' || zero(r).length) return ''
  if (!r.mid && hasMid(r) && r.done.includes(r.cfg.afterStop)) return 'mid'
  if (r.done.length === r.stops && (r.mid || !hasMid(r))) return 'end'
  return ''
}
function throwDie(r, at, n) {
  const list = bonus(at, { hp: r.stat.hp, deeds: r.deeds, startOk: r.start.ok, sideDone: !!(r.side && r.side.done) })
  const need = at === 'mid' ? r.cfg.midNeed : r.cfg.endNeed, luck = r.stat.luck
  return Object.assign({ n, need, luck, bonus: list }, judge(n, need, list.reduce((s, b) => s + b.n, 0), luck))
}
function settle(r, at) {
  const d = r[at]; d.final = true; d.canReroll = false
  if (at === 'mid' && d.ok && r.cfg.hasSide) r.side = { tries: 0, done: !r.cfg.hasSideQuestion }
}
/** 走一步。die() 只在真的要掷的时候才叫；重复的请求不叫它，也不改任何东西 */
function step(r, o, die) {
  if (o.by === 'other') throw err('DR_NOT_YOURS')
  switch (o.op) {
    case 'start': {
      if (r.start) return r
      const n = die(), need = r.cfg.startNeed
      r.start = { n, need, total: n, ok: n === 20 || n >= need, crit: n === 20, lucky: false, bonus: [], extra: base(n) - n, base: base(n), canReroll: false, final: true }
      r.pet = PETS.includes(o.pet) ? o.pet : 'peng'
      return r
    }
    case 'points': {
      if (!r.start) throw err('DR_ORDER')
      const v = { hp: o.hp, sta: o.sta, luck: o.luck }
      if (r.points) return r
      if (!pointsOk(r.start.base, v)) throw err('DR_POINTS')
      r.points = v; r.stat = Object.assign({}, v)
      return r
    }
    case 'wrong': {
      if (!r.points) throw err('DR_ORDER')
      if (GRADED.includes(o.kind) && !r.cfg.safeStops.includes(o.stop)) r.stat.hp = Math.max(0, r.stat.hp - 1)
      return r
    }
    case 'stop': {
      if (!r.points) throw err('DR_ORDER')
      if (r.done.includes(o.stop)) return r
      r.done.push(o.stop)
      if (o.skip) return r
      if (!r.cfg.staStops || r.cfg.staStops.includes(o.stop)) r.stat.sta = Math.max(0, r.stat.sta - 1)
      if (o.clean && GRADED.includes(o.kind) && (!r.cfg.luckStops || r.cfg.luckStops.includes(o.stop))) r.stat.luck = Math.min(CAP.luck, r.stat.luck + 1)
      return r
    }
    case 'deed': {
      if (!r.points) throw err('DR_ORDER')
      if (!Number.isInteger(o.stop) || o.stop < 1 || o.stop > r.stops) throw err('DR_BAD_REQUEST')
      if (o.stop > r.done.length + 1) throw err('DR_ORDER')
      if (r.deeds.includes(o.stop)) return r
      r.deeds.push(o.stop)
      /* 小游戏奖励，每站一次。hint 由服务器自己查：这一站的题有没有还没看过的提示，手机传的不算 */
      if (o.hint && !r.done.includes(o.stop)) r.gifts.push({ stop: o.stop, k: 'hint', n: 1 })
      else { const v = Math.min(CAP.luck, r.stat.luck + 1); r.gifts.push({ stop: o.stop, k: 'luck', n: v - r.stat.luck }); r.stat.luck = v }
      return r
    }
    case 'roll': {
      if (o.at !== 'mid' && o.at !== 'end') throw err('DR_BAD_REQUEST')
      if (r[o.at]) return r
      if (r.points && zero(r).length) throw err('DR_ZERO')
      if (canRoll(r) !== o.at) throw err('DR_ORDER')
      const d = r[o.at] = throwDie(r, o.at, die())
      d.rerolled = false; d.final = false; d.canReroll = !d.ok && r.stat.luck > 0
      if (!d.canReroll) settle(r, o.at)
      return r
    }
    case 'reroll': {
      if (o.at !== 'mid' && o.at !== 'end') throw err('DR_BAD_REQUEST')
      const d = r[o.at]; if (!d) throw err('DR_ORDER')
      if (d.rerolled) return r
      if (d.final) throw err(d.ok || d.luck > 0 ? 'DR_SETTLED' : 'DR_NO_LUCK')
      r.stat.luck = 0
      const first = { n: d.n, total: d.total, luck: d.luck }
      r[o.at] = Object.assign(throwDie(r, o.at, die()), { rerolled: true, first })
      settle(r, o.at)
      return r
    }
    case 'accept': {
      if (o.at !== 'mid' && o.at !== 'end') throw err('DR_BAD_REQUEST')
      if (!r[o.at]) throw err('DR_ORDER')
      if (!r[o.at].final) settle(r, o.at)
      return r
    }
    case 'heal': {
      if (!['hp', 'sta', 'all'].includes(o.what)) throw err('DR_BAD_REQUEST')
      if (!r.points) throw err('DR_ORDER')
      const seq = o.what === 'all' ? r.heals.hp + r.heals.sta : r.heals[o.what]
      if (o.seq < seq) return r
      if (o.seq > seq) throw err('DR_BAD_REQUEST')
      const need = zero(r).filter(k => o.what === 'all' || k === o.what)
      if (!need.length) throw err('DR_ORDER')
      need.forEach(k => { r.stat[k] = clamp(r.cfg.heal[k], 1, 5); r.heals[k]++ })
      return r
    }
    case 'side': {
      if (!r.side) throw err('DR_ORDER')
      if (r.side.done || o.seq < r.side.tries) return r
      if (o.seq > r.side.tries) throw err('DR_BAD_REQUEST')
      r.side.tries++
      if (o.right) { r.side.done = true; if (r.side.tries === 1 && GRADED.includes(o.kind)) r.stat.luck = Math.min(CAP.luck, r.stat.luck + 1) } else if (GRADED.includes(o.kind)) r.stat.hp = Math.max(0, r.stat.hp - 1)
      return r
    }
    default: throw err('DR_BAD_REQUEST')
  }
}
/** 对外的样子（只有数，不含文字） */
function view(r) {
  const s = JSON.parse(JSON.stringify(r))
  return { pet: s.pet, phase: phase(r), canRoll: canRoll(r), stat: s.stat, zero: zero(r), heals: s.heals, start: s.start, mid: s.mid, end: s.end, side: s.side, deeds: s.deeds.sort((a, b) => a - b), gifts: s.gifts, good: r.end && r.end.final ? r.end.ok : null }
}
module.exports = { CAP, MIN, PETS, GRADED, DEF, base, suggest, pointsOk, bonus, judge, create, step, view }
