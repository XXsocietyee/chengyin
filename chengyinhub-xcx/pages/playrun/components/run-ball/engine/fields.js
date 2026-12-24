'use strict'
// 服务器的一局状态 → 这个组件用的样子。只在这一处翻译，合同改了只改这里。
const int = (v, d, a, b) => { const n = Math.floor(Number(v)); return Number.isFinite(n) ? Math.max(a, Math.min(b, n)) : d }
const DEF = { hp: 2, sta: 3 }, CAP = { hp: 5, sta: 10 }

/** 这一场要补什么。不用补（没开、没归零）回 null。
    healTo.ball 有：一场补一样、补 1 点，两样都归零就分两场，先 want 点名的，没点名先 hp。没有就是还不认新玩法的后端：玩法一样，两样一起交，补几点它说了算 */
function job(run, want) {
  if (!run || run.enabled !== true || !Array.isArray(run.zero)) return null
  const to = run.healTo || {}, B = to.ball, all = ['hp', 'sta'].filter((k) => run.zero.indexOf(k) >= 0)
  if (!all.length) return null
  const list = B ? [all.indexOf(want) >= 0 ? want : all[0]] : all, caps = run.caps || {}, stat = run.stat || {}, heals = run.heals || {}
  const parts = list.map((k) => {
    const cap = int(caps[k], CAP[k], 1, 10), have = int(stat[k], 0, 0, cap)
    return { k, cap, have, n: B ? int(B.n, 1, 1, 5) : Math.max(1, Math.min(cap, int(to[k], DEF[k], 1, 5)) - have), seq: int(heals[k], 0, 0, 1e9) }
  })
  return {
    what: list.length > 1 ? 'all' : list[0], seq: parts.reduce((a, p) => a + p.seq, 0),
    need: int(B && B.hits, 60, 1, 200), wait: B ? int(B.wait, 12, 0, 60) * 1000 + 500 : 0, fresh: !!B,
    parts, session: String(run.sessionId || ''), version: int(run.stateVersion, 0, 0, 1e9),
  }
}
/** 交给服务器的那一份。numb：手机收不到晃动，补 1 点放行 */
const pay = (j, numb) => (j.fresh ? { what: j.what, seq: j.seq, ball: numb ? 2 : 1 } : { what: j.what, seq: j.seq })
/** 哪一局的哪一场：上次数到几了，只有同一场才接着数 */
const keyOf = (j) => [j.session, j.what, j.seq].join(':')

/** 服务器说补好了没有：每一样都恢复过一次，或者已经不归零了 */
function healed(j, run) {
  if (!j || !run || run.enabled !== true) return false
  const heals = run.heals || {}, zero = Array.isArray(run.zero) ? run.zero : [], stat = run.stat || {}
  return j.parts.every((p) => Number(heals[p.k]) > p.seq || (zero.indexOf(p.k) < 0 && Number(stat[p.k]) > 0))
}
const version = (run) => int(run && run.stateVersion, 0, 0, 1e9)
const session = (run) => String((run && run.sessionId) || '')

module.exports = { job, pay, keyOf, healed, version, session }
