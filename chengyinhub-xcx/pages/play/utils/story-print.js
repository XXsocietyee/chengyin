'use strict'
// 业主 12/28：只去每行末尾一个中文句号，保留收引号、括号和空白。
const enabled = d => !!(d.dice && d.dice.on && !d.carol)
const finalPeriod = /。(?=[”’」』）》〉】〕〗〙〛"'»›)\]}］｝]*[^\S\r\n\u2028\u2029]*$)/gm

function strip(s, removed) {
  return s && s.replace(finalPeriod, (_, i) => {
    if (removed) removed.add(i)
    return ''
  })
}

function text(s) {
  return strip(s)
}

const title = (name, d) => enabled(d) ? text(name || '') : (name || '')

// 章门取短标题之前先处理。地图仍用原卡。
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
  const removed = p.chars && new Set()
  const print = strip(p.text, removed)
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
      const ch = c.ch.replace(/。/g, (v, i) => removed.has(offset + i) ? '' : v)
      offset += c.ch.length
      return ch === c.ch ? c : { ...c, ch }
    })
  }
  return out
}

module.exports = { enabled, text, title, cards, row }
