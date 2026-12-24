'use strict'
// 从 walk.js 的「有字 / 没字」两套图里量对比。node contrast.js <目录，下面有 <配色>-t 和 <配色>-bg> <out.json> [状态名前缀]
// 字的像素 = 两张不一样的地方里差得最多的那批（笔画芯）；每 40 像素宽一块算中位比值，取最差的一块（块里笔画芯不足 40 个点不算）。
const fs = require('node:fs'), path = require('node:path'), { chromium } = require('playwright')
const [dir, out] = process.argv.slice(2)
const CANVAS = /qc__key|qd__key|qi__pick|q-order__key|qm__key|qso__hit|qst__key|qs__g\b/
const inQ = (c) => /^(qs|qst|qso|qc|qm|qi|q-order)/.test(c || '')
const cat = (c, state) => (/qs__title|qs__body|qs__row|qs__stem|qst__[tbp]/.test(c) ? (/^4/.test(state) ? '回复' : '题面') : CANVAS.test(c) || /qs__k\b|qst__o/.test(c) ? '选项' : /qs__go|nc__b|qs__word|cf__go|qs__retry/.test(c) ? '按钮字' : /qs__hint|qs__tip|qs__say|qs__msg|rp__say|bub/.test(c) ? '提示' : inQ(c) ? '题内其他' : /chfull|chh|story/.test(c) ? '正文' : '故事页其他')
;(async () => {
  const b = await chromium.launch(), p = await b.newPage(), res = []
  for (const d of fs.readdirSync(dir).filter((x) => x.endsWith('-t'))) {
    const pal = d.slice(0, -2), T = path.join(dir, d), B = path.join(dir, pal + '-bg')
    for (const f of fs.readdirSync(T).filter((x) => x.endsWith('.json'))) {
      const j = JSON.parse(fs.readFileSync(path.join(T, f)))
      for (const row of j.rows) {
        const base = `${j.kind}-${j.theme}-${j.pal}-${row.name}`, a = path.join(T, base + '.png'), bg = path.join(B, base + '-bg.png')
        if (!fs.existsSync(a) || !fs.existsSync(bg)) continue
        const q = /^[234]/.test(row.name)
        const regs = (row.text || []).filter((x) => q === inQ(x.cls) || (q && /bub|rp__say/.test(x.cls))).map((x) => ({ cls: x.cls, t: x.t, box: x.box, px: x.px, bold: x.bold }))
        if (q) (row.all || []).filter((x) => CANVAS.test(x.cls || '')).forEach((x) => regs.push({ cls: x.cls, t: x.label || x.t, box: x.box, px: 0 }))
        if (!regs.length) continue
        const got = await p.evaluate(async ([a, bg, regs]) => {
          const load = async (s) => { const i = new Image(); i.src = 'data:image/png;base64,' + s; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const x = c.getContext('2d'); x.drawImage(i, 0, 0); return x }
          const A = await load(a), C = await load(bg), L = (r, g, b) => { const f = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b) }
          return regs.map((r) => {
            const x0 = Math.max(0, r.box[0] * 2), y0 = Math.max(0, r.box[1] * 2), w = Math.min(A.canvas.width - x0, r.box[2] * 2), h = Math.min(A.canvas.height - y0, r.box[3] * 2)
            if (w < 4 || h < 4) return null
            const P = A.getImageData(x0, y0, w, h).data, Q = C.getImageData(x0, y0, w, h).data, D = new Int16Array(w * h), ds = []
            for (let i = 0; i < w * h; i += 1) { const k = i * 4; D[i] = Math.max(Math.abs(P[k] - Q[k]), Math.abs(P[k + 1] - Q[k + 1]), Math.abs(P[k + 2] - Q[k + 2])); if (D[i] > 12) ds.push(D[i]) }
            if (ds.length < 60) return null
            ds.sort((m, n) => m - n); const cut = ds[Math.floor(ds.length * 0.95)] * 0.65, ch = {}
            for (let i = 0; i < w * h; i += 1) if (D[i] >= cut && D[i] > 12) { const k = i * 4, l1 = L(P[k], P[k + 1], P[k + 2]), l2 = L(Q[k], Q[k + 1], Q[k + 2]); const c = Math.floor((i % w) / 80); (ch[c] = ch[c] || []).push([(Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05), [P[k], P[k + 1], P[k + 2]], [Q[k], Q[k + 1], Q[k + 2]]]) }
            const parts = Object.values(ch).filter((v) => v.length >= 40).map((v) => { v.sort((m, n) => m[0] - n[0]); return v[Math.floor(v.length / 2)] })
            if (!parts.length) return null
            parts.sort((m, n) => m[0] - n[0]); return { ratio: Math.round(parts[0][0] * 100) / 100, fg: parts[0][1], bg: parts[0][2] }
          })
        }, [fs.readFileSync(a).toString('base64'), fs.readFileSync(bg).toString('base64'), regs])
        regs.forEach((r, i) => { if (got[i]) res.push({ kind: j.kind, look: j.theme, pal: j.pal, state: row.name, cat: cat(r.cls, row.name), cls: r.cls, t: r.t, px: r.px, big: r.px >= 24 || (r.px >= 18.66 && r.bold), box: r.box, file: base, ...got[i] }) })
      }
    }
  }
  await b.close(); fs.writeFileSync(out, JSON.stringify(res)); console.log('量了', res.length)
})()
