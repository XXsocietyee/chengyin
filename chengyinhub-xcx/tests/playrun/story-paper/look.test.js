'use strict'
// 进浏览器量：平纸上五色的字 ≥ 7:1、写完换回整段时一个字都不挪、写到一半前面干后面空。
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const { chromium } = require('playwright'), K = require('./page.js')
let br; test.before(async () => { br = await chromium.launch() }); test.after(() => br.close())
const dataOf = (() => { const kept = {}; return (look, pal) => kept[look + pal] || (kept[look + pal] = K.data(look, pal)) })()

test('平纸五色：写好的字、还湿着的字，最难读的那一小块也 ≥ 7:1', async () => {
  const p = await K.sheet(br, { dpr: 1 })
  for (const pal of K.PALS) {
    const d = await dataOf('paper', pal), bg = await K.flat(p, pal); await K.put(p, Object.assign({}, K.settled(d), { worldBg: bg, lookWorld: true, lookSheet: true, worldFit: '' }))
    const ink = await p.evaluate(() => { const e = document.querySelector('.chfull__para'), w = document.querySelector('.play'); return [getComputedStyle(e).color, getComputedStyle(w).getPropertyValue('--lk-wet').trim()] })
    await p.addStyleTag({ content: '.chfull__stage,.fx-story__hd{visibility:hidden!important}' })
    const shot = 'data:image/png;base64,' + (await p.screenshot()).toString('base64')
    const r = await p.evaluate(async ([src, inks]) => {
      const im = new Image(); im.src = src; await im.decode(); const c = Object.assign(document.createElement('canvas'), { width: 390, height: 844 }), x = c.getContext('2d'); x.drawImage(im, 0, 0); const d = x.getImageData(0, 0, 390, 844).data
      const f = (v) => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4 }, L = (q) => .2126 * f(q[0]) + .7152 * f(q[1]) + .0722 * f(q[2]), S = 4, low = inks.map(() => 99), seen = new Set()
      const rgb = inks.map((s) => { x.fillStyle = s; x.fillRect(0, 0, 1, 1); return [...x.getImageData(0, 0, 1, 1).data] })
      for (let y = 100; y + S <= 800; y += S) for (let u = 28; u + S <= 362; u += S) { const m = [0, 0, 0]; for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) for (let k = 0; k < 3; k++) m[k] += d[((y + j) * 390 + u + i) * 4 + k] / S / S; seen.add(m.map(Math.round).join()); const p = L(m); rgb.forEach((q, n) => { const t = L(q); low[n] = Math.min(low[n], (Math.max(p, t) + .05) / (Math.min(p, t) + .05)) }) }
      return { low, kinds: seen.size }
    }, [shot, ink])
    console.log(pal, ink.join(' / '), '最低', r.low.map((v) => v.toFixed(2)).join(' / ')); assert.ok(r.kinds > 1, pal + ' 纸没画上'); assert.ok(r.low[0] >= 7, pal + ' ' + r.low); assert.ok(r.low[1] >= 7, pal + ' 湿的 ' + r.low)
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
  const p = await K.sheet(br, { dpr: 1 }); await K.put(p, K.wet(await dataOf('paper', 'default'))); const see = () => p.evaluate(() => { const o = (e) => Number(getComputedStyle(e).opacity); return [...document.querySelector('.is-ink').querySelectorAll('.ik__c')].map((c) => [o(c), o(c.querySelector('.ik__w'))]) })
  assert.ok((await see()).every((q) => q[0] === 0)); await K.at(p, 1500); const m = await see(), n = m.filter((q) => q[0] > .9).length; assert.ok(n > 10 && n < m.length - 10, '一下全出来了：' + n + '/' + m.length); assert.ok(m[0][1] < .05 && m[n - 1][1] > .5, '前面没干或后面没湿'); assert.equal(m[m.length - 1][0], 0)
  await K.at(p, 20000); assert.ok((await see()).every((q) => q[0] === 1 && q[1] === 0)); await p.context().close()
})
