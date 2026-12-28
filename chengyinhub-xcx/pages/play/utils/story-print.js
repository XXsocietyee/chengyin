'use strict'
// 只处理故事页的显示副本。西文句点要看整段，不能只看拆出来的单个字格。
const enabled = d => !!(d.dice && d.dice.on && !d.carol)
const abbr = /\b(?:[a-z]|(?:[a-z]\.)+[a-z]|mr|mrs|ms|dr|prof|sr|jr|st|no|vs|etc|fig|inc|ltd|dept|approx)$/i

function period(s, i) {
  if (s[i] === '。') return true
  const next = s[i + 1] || ''
  if (s[i - 1] === '.' || next === '.' || /[a-z0-9_\/#%?=&-]/i.test(next)) return false
  return !abbr.test(s.slice(Math.max(0, i - 16), i))
}

function text(s) {
  return s && s.replace(/[。.]/g, (c, i) => period(s, i) ? '' : c)
}

const title = (name, d) => enabled(d) ? text(name || '') : (name || '')

// 章门取短标题之前先处理，避免把网址或小数截断后误判句末。地图仍用原卡。
function cards(d) {
  const list = d.chapterCards || []
  return enabled(d) ? list.map(c => c && c.title ? { ...c, title: text(c.title) } : c) : list
}

// 只在故事流已放行的当前节点自动开局。选项必须等会话返回。
function row(p, data, body = false) {
  if (p.kind === 'game' && data.modern && !data.carol && !p.sheet && String(p.nodeId) === String(data.nextNode?.nodeId)) {
    const n = data.nodes.find(x => String(x.nodeId) === String(p.nodeId)), c = n?.advancedConfig
    if (n && !n.done && !n.locked && !n.ahead && !n.paused && !n.skipped && !n.readOnly && !n.history &&
        n.hasAdvanced && c?.branch?.enabled && !c.qa?.enabled && !data.storyExpired && !data.storyOffline)
      return { ...p, auto: true, told: true }
  }
  if (data.carol || (!body && !enabled(data))) return p
  if (p.kind === 'optional') return { ...p, lines: p.lines.map(text), peek: text(p.peek) }
  if (p.kind === 'reveal') return { ...p, lines: p.lines.map(text) }
  if (p.kind !== 'text') return p
  const print = text(p.text)
  if (print === p.text) return p
  // 保留原文、打字键、出字顺序和所有延迟。仅替换含句号的格子，避免改写重铺时复用的动效。
  const out = { ...p, print }
  if (p.drop) {
    out.drop = print.startsWith(p.drop) ? p.drop : ''
    out.rest = print.slice(out.drop.length)
  }
  if (p.chars) {
    let offset = 0
    out.chars = p.chars.map(c => {
      const ch = !/[。.]/.test(c.ch) ? c.ch : c.ch.replace(/[。.]/g, (v, i) => period(p.text, offset + i) ? '' : v)
      offset += c.ch.length
      return ch === c.ch ? c : { ...c, ch }
    })
  }
  return out
}

module.exports = { enabled, text, title, cards, row }
