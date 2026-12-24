'use strict'
// data.act[key]：'wait' 等着，'again' 没成；[key + 'No'] 又点，晃
// 页面的 _actWho() 给账号加这一局，变了就丢；离开 drop
const motion = require('./motion.js')
const { readReducedMotion } = require('./motion-preference.js')

function press() {
  const t = Date.now() - motion.haptic.at
  return !(t >= 0 && t < 60) && motion.haptic({ reducedMotion: readReducedMotion() })
}
const who = (page) => (page._actWho ? page._actWho() : '')
const put = (page, key, v) => ((page.data.act || {})[key] || '') !== v && page.setData({ ['act.' + key]: v })

// 不给 key：全丢
function drop(page, key, v) {
  const all = page._acts || {};
  (key ? [key] : Object.keys(all)).forEach((k) => {
    if (all[k]) all[k].t.forEach(clearTimeout)
    if (!v) delete all[k]
  })
  if (key) { put(page, key, v || ''); put(page, key + 'No', '') }
}

// again: true 只给认幂等键的接口，send 两次键要一样；mute 不震；hold: true 这一步自己会等够、会收（掷骰的 35 秒），这里不到 8 秒就说没成
function run(page, key, o) {
  const all = page._acts || (page._acts = {}), id = who(page), was = all[key], same = was && was.id === id
  if (!o.mute) press()
  if (same && !was.over) {
    put(page, key + 'No', 'no')
    was.t.push(setTimeout(put, 300, page, key + 'No', ''))
    return false
  }
  drop(page, key, same && 'wait')
  const me = all[key] = { id, t: [] }, later = (fn, ms) => me.t.push(setTimeout(fn, ms))
  const mine = () => all[key] === me && (who(page) === id || drop(page, key))
  let left = o.again === true
  const lose = (e) => {
    if (!mine()) return
    me.over = true
    drop(page, key, 'again')
    if (o.fail) o.fail(e)
  }
  const bad = (e) => {
    if (!mine() || me.over) return
    if (left) left = later(go, 600) && 0; else lose(e)
  }
  const go = () => new Promise((ok) => ok(o.send())).then((r) => {
    if (r && (r.netFail || r.httpFail)) bad(r)
    else if (mine()) { drop(page, key); if (o.done) o.done(r) }
  }, bad)
  later(() => mine() && put(page, key, 'wait'), 600)
  if (!o.hold) later(lose, 8000)
  if (o.early) o.early()
  go()
  return true
}

module.exports = { press, run, drop }
