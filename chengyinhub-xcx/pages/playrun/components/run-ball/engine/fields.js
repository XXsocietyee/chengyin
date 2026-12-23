'use strict'
// 服务器的一局状态 → 这个组件用的样子。只在这一处翻译，合同改了只改这里。
const int = (v, d, a, b) => { const n = Math.floor(Number(v)); return Number.isFinite(n) ? Math.max(a, Math.min(b, n)) : d }
const DEF = { hp: 2, sta: 3, hits: 3 }, CAP = { hp: 5, sta: 10 }

/** 这一场要补什么。不用补（没开、没归零）回 null */
function job(run) {
  if (!run || run.enabled !== true || !Array.isArray(run.zero)) return null
  const list = ['hp', 'sta'].filter((k) => run.zero.indexOf(k) >= 0)
  if (!list.length) return null
  const to = run.healTo || {}, caps = run.caps || {}, stat = run.stat || {}, heals = run.heals || {}
  const parts = list.map((k) => {
    const cap = int(caps[k], CAP[k], 1, 10), have = int(stat[k], 0, 0, cap)
    return { k, cap, have, n: Math.max(1, Math.min(cap, int(to[k], DEF[k], 1, 5)) - have), seq: int(heals[k], 0, 0, 1e9) }
  })
  return {
    what: list.length > 1 ? 'all' : list[0],
    seq: parts.reduce((a, p) => a + p.seq, 0),
    hits: int(to.hits, DEF.hits, 1, 6),
    parts, session: String(run.sessionId || ''), version: int(run.stateVersion, 0, 0, 1e9),
  }
}

/** 服务器说补好了没有：每一样都恢复过一次，或者已经不归零了 */
function healed(j, run) {
  if (!j || !run || run.enabled !== true) return false
  const heals = run.heals || {}, zero = Array.isArray(run.zero) ? run.zero : [], stat = run.stat || {}
  return j.parts.every((p) => Number(heals[p.k]) > p.seq || (zero.indexOf(p.k) < 0 && Number(stat[p.k]) > 0))
}
const version = (run) => int(run && run.stateVersion, 0, 0, 1e9)
const session = (run) => String((run && run.sessionId) || '')

module.exports = { job, healed, version, session }
