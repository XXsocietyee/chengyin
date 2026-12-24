'use strict'
// 声音出字：一句拆成一格一格，每一格什么时候亮。纯逻辑，node 里直接测。
const ALL = 800        // 出字最多这么久（毫秒）
const STICK = /[，。、；：？！…—～·）】」』》〉”’,.;:?!)\]\u2060]/   // 收尾的标点粘在前一个字上，不单独到行首
const OPEN = /[（【「『《〈“‘(\[]$/   // 开头的标点粘在后一个字上，不单独留在行尾
const WORD = /[A-Za-z0-9'’.%-]/

/** 一句 → 几格。英文、数字一个词一格；后面有空格的 gap */
function cells(text) {
  const out = []
  let word = false
  Array.from(String(text || '')).forEach((ch) => {
    const last = out[out.length - 1]
    if (/\s/.test(ch)) { if (last) last.gap = true; word = false; return }
    const w = WORD.test(ch)
    if (last && !last.gap && ((w && word) || (STICK.test(ch) && !w) || OPEN.test(last.t))) last.t += ch
    else out.push({ t: ch, gap: false })
    word = w
  })
  return out
}

// 每套：一格自己亮多久 fade，两格之间最多隔多久 step。末世另算：两三个字一阵，阵与阵之间断一下
const PACE = { stardust: { fade: 260, step: 48 }, paper: { fade: 80, step: 62 }, survival: { fade: 40, step: 0 }, cyber: { fade: 60, step: 74 } }
const BURST = [3, 2, 4, 2, 3, 1]

/** 每一格几毫秒开始亮。最后一格亮完不超过 ALL */
function plan(look, n) {
  const p = PACE[look] || PACE.stardust, room = ALL - p.fade
  if (look !== 'survival') { const step = Math.min(p.step, n > 1 ? room / (n - 1) : 0); return Array.from({ length: n }, (_, i) => Math.round(i * step)) }
  const group = []
  for (let g = 0; group.length < n; g += 1) for (let k = 0; k < BURST[g % BURST.length] * Math.max(1, Math.ceil(n / 24)) && group.length < n; k += 1) group.push(g)
  const last = group[n - 1] || 0, step = last ? Math.min(150, room / last) : 0
  return group.map((g) => Math.round(g * step))
}

const JIT = 90         // HP 剩 1：每隔这么久换一个歪法
const isLow = (who, low) => !!low && who === '心'
const isLit = (who, lit) => !!lit && who === '窗外'

module.exports = { ALL, JIT, PACE, cells, plan, isLow, isLit }
