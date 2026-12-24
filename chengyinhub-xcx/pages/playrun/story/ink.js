'use strict'
// 掷骰的主题逐字出字：把一段拆成一格一格，格子折行和系统排一整段折在同样的地方，写完换回整段系统的字时不跳。
// 怎么动在 pages/play/index.wxss 的 .ik（只用透明度）；这里只算拆法和每一格什么时候开始。
const OPEN = '「『“‘（《【〈\\(\\[', SHUT = '，。、；：！？…·～,.!?;:%」』”’）》】〉\\)\\]'
// 一格 = 前引号 + 一个字（英文、数字整个词，破折号整条）+ 收尾的标点 + 空格
const CELL = new RegExp('[' + OPEN + ']*(?:—+|[A-Za-z0-9\\u00C0-\\u024F_@#&+\\-/\']+(?:[.,:][A-Za-z0-9]+)*|[^])[' + SHUT + ']*[ \\u3000]*', 'gu')
const STEP = { paper: 46, stardust: 14, survival: 1, cyber: 46 }            // play-look.js 里 i 的一步是几毫秒
const FX = { paper: 'type', stardust: 'gather', survival: 'mist', cyber: 'type' }
const LAST = { paper: 700, stardust: 900, survival: 700, cyber: 0 }          // 最后一个字开始以后还要多久才停稳（同 .ik 的过渡）

/** r = play-look.js _textFx 给的那份（每个字的 i、w）。换成一格一格；接不了的给 null */
function cells(r, text, look, mk) {
  if (!r || !r.chars || !r.chars.length || r.fx !== FX[look] || /\n/.test(text)) return null
  const at = []; r.chars.forEach((c) => Array.from(c.ch).forEach(() => at.push(c)))
  const list = Array.from(text), out = [], step = STEP[look]
  let n = 0
  for (const ch of text.match(CELL)) {
    const a = at[n], b = at[Math.min(at.length, n + Array.from(ch).length) - 1]
    if (!a || !b) return null
    out.push({ k: out.length, ch, i: a.i, w: +((b.i - a.i) * step + (b.w || 0)).toFixed(1), t: Math.round(a.i * step * (mk || 1)) })
    n += Array.from(ch).length
  }
  return n === list.length ? out : null
}
/** 从开始到停稳多久 */
const spend = (p, mk) => Math.ceil(Math.max(p.chars.reduce((m, c) => Math.max(m, c.t), 0) + LAST[p.ink] * (mk || 1), p.mist || 0)) + 60

module.exports = { cells, spend, STEP, FX, LAST }
