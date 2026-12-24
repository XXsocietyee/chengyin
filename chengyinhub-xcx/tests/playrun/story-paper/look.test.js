'use strict'
// 进浏览器量：五色字对纸 ≥ 7:1（量真图里字栏的每一小块，不是量平均色）、上下接缝、写完换回整段时一个字都不挪、图没到时还是原来的底。
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const { chromium } = require('playwright'), K = require('./page.js')
let br; test.before(async () => { br = await chromium.launch() }); test.after(() => br.close())
const dataOf = (() => { const kept = {}; return (look, pal) => kept[look + pal] || (kept[look + pal] = K.data(look, pal)) })()

test('五色：字栏里最难读的那一小块也 ≥ 7:1；接缝和别处一样平', async () => {
  const p = await K.sheet(br, { dpr: 1 }), css = await (async () => { const out = {}; for (const pal of K.PALS) { await K.put(p, K.papered(K.settled(await dataOf('paper', pal)))); out[pal] = await p.evaluate(() => getComputedStyle(document.querySelector('.chfull__para')).color) } return out })()
  for (const pal of K.PALS) {
    const src = 'data:image/webp;base64,' + fs.readFileSync(path.join(K.DOC, 'assets', path.basename(K.P.paperOf({ style: 'PAPER', palette: pal, dice: true }, 390, 844).src))).toString('base64')
    const r = await p.evaluate(async ([src, ink]) => {
      const im = new Image(); im.src = src; await im.decode(); const c = Object.assign(document.createElement('canvas'), { width: 1080, height: 2520 }), x = c.getContext('2d'); x.drawImage(im, 0, 0); const d = x.getImageData(0, 0, 1080, 2520).data
      const [R, G, B, a = 1] = ink.match(/[\d.]+/g).map(Number), f = (v) => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4 }, L = (q) => .2126 * f(q[0]) + .7152 * f(q[1]) + .0722 * f(q[2])
      let low = 99; const S = 12
      for (let y = 0; y + S <= 2520; y += S) for (let u = 84; u + S <= 996; u += S) { const m = [0, 0, 0]; for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) for (let k = 0; k < 3; k++) m[k] += d[((y + j) * 1080 + u + i) * 4 + k] / S / S; const t = [R, G, B].map((v, k) => v * a + m[k] * (1 - a)), p = L(m), q = L(t); low = Math.min(low, (Math.max(p, q) + .05) / (Math.min(p, q) + .05)) }
      const row = (y) => Array.from({ length: 90 }, (_, n) => { let s = 0; for (let i = 0; i < 12; i++) for (let j = 0; j < 4; j++) s += d[(((y + j) % 2520) * 1080 + n * 12 + i) * 4 + 1]; return s / 48 }), gap = (y) => { const a = row(y), b = row((y + 4) % 2520); return a.reduce((s, v, i) => s + Math.abs(v - b[i]), 0) / 90 }
      const all = []; for (let y = 40; y < 2480; y += 40) all.push(gap(y)); return { low, seam: gap(2516), usual: all.sort((a, b) => a - b)[Math.floor(all.length * .9)] }
    }, [src, css[pal]])
    console.log(pal, css[pal], '最低', r.low.toFixed(2), '接缝', r.seam.toFixed(2), '别处九成以内', r.usual.toFixed(2))
    assert.ok(r.low >= 7, pal + ' ' + r.low); assert.ok(r.seam <= r.usual * 1.3, pal + ' 接缝 ' + r.seam + ' / ' + r.usual)
  }
  await p.context().close()
})
for (const [look, w] of [['paper', 390], ['paper', 320], ['stardust', 390], ['survival', 430], ['cyber', 360]]) test(look + ' ' + w + '：一格一格的和写完的整段，每个字在同一处', async () => {
  const d = await dataOf(look, 'default'), p = await K.sheet(br, { dpr: 1, w }); assert.equal(d.laid[0].ink, look)
  const where = () => p.evaluate(() => [...document.querySelectorAll('.chfull__para.is-ink')].map((e) => { const o = [], tw = document.createTreeWalker(e, 4); for (let n; (n = tw.nextNode());) { if (n.parentElement.closest('.ik__w,.tfx__sr')) continue; for (let i = 0; i < n.length; i++) { if (!n.data[i].trim()) continue; const r = document.createRange(); r.setStart(n, i); r.setEnd(n, i + 1); const b = r.getBoundingClientRect(); o.push([n.data[i], Math.round(b.left), Math.round(b.top)]) } } return o }))
  await K.put(p, K.wet(d, true)); const a = await where(); await K.put(p, Object.assign({}, d, { chapterParas: d.laid.map((x) => Object.assign({}, x, { in: true, chars: null })) })); const b = await where()
  assert.ok(a.length >= 3); a.forEach((l, i) => { assert.equal(l.map((q) => q[0]).join(''), b[i].map((q) => q[0]).join('')); l.forEach((q, k) => assert.ok(Math.abs(q[1] - b[i][k][1]) <= 1 && Math.abs(q[2] - b[i][k][2]) <= 1, `${w} 第 ${i} 段第 ${k} 个字「${q[0]}」挪了 ${q} → ${b[i][k]}`)) }); await p.context().close()
})
test('纸本：先空着，写到一半前面湿后面空，停稳是全的', async () => {
  const p = await K.sheet(br, { dpr: 1 }); await K.put(p, K.papered(K.wet(await dataOf('paper', 'default')))); const see = () => p.evaluate(() => { const o = (e) => Number(getComputedStyle(e).opacity); return [...document.querySelector('.is-ink').querySelectorAll('.ik__c')].map((c) => [o(c), o(c.querySelector('.ik__w'))]) })
  assert.ok((await see()).every((q) => q[0] === 0)); await K.at(p, 1500); const m = await see(), n = m.filter((q) => q[0] > .9).length; assert.ok(n > 10 && n < m.length - 10, '一下全出来了：' + n + '/' + m.length); assert.ok(m[0][1] < .05 && m[n - 1][1] > .5, '前面没干或后面没湿'); assert.equal(m[m.length - 1][0], 0)
  await K.at(p, 20000); assert.ok((await see()).every((q) => q[0] === 1 && q[1] === 0)); await p.context().close()
})
test('图没到：纸那一层透明，底下照旧', async () => {
  const d = Object.assign(K.papered(K.settled(await dataOf('paper', 'blue'))), { paperOn: false }), p = await K.sheet(br, { dpr: 1, lost: true }); await K.put(p, d); const a = await p.screenshot(); await K.put(p, Object.assign({}, d, { paper: null })); assert.ok(a.equals(await p.screenshot())); await p.context().close()
})
