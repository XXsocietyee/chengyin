'use strict'
// 故事从头滚到底：真的 pages/play，做完五站、章里插上照片，慢慢滚、停在半截、快滑到底、往回滚。用法同 walk.js，--state 滚故事
const fs = require('node:fs'), path = require('node:path')
const OUT = path.resolve(process.env.SEVEN_OUT || 'seven-out')

function states(STATES, z) {
  const prep = (srv) => {
    z.prep('choice', true)(srv)   // 走到第 6 站：前两章在上面，第三章接着
    const old = srv.answer
    srv.answer = (r) => {
      const res = old(r)
      if (r.url === '/api/play/nodes') {
        res.data.chapters.forEach((c, i) => {
          c.blocks.forEach((b) => { if (b.type === 'node') b.locationRequired = true })
          c.blocks.splice(1, 0, { type: 'image', key: 'pic' + i, url: c.cover, altText: '配图' })   // 每章插一张原型的图
        })
        res.data.nodes.forEach((x) => { x.latitude = 31.2; x.longitude = 121.4; x.address = '中山东一路 12 号' })
      }
      return res
    }
  }
  STATES.滚故事 = { prep, async mini(m) {
    const rec = { frames: [], slow: [] }
    await m.until('d.storyIntro.show || d.dice.on && d.chapterParas.length', '出发页或故事'); if (await m.is('d.storyIntro.show')) await m.tap('.st-intro__go')
    await m.adv(5000, 32); if (await m.is('d.chapterGate.show')) { await m.tap('.cf__go'); await m.until('!d.chapterGate.show', '翻开这一章'); await m.adv(3000, 32) }
    const look = await m.ev(() => (/look--(\w+)/.exec(window.M7N.self.data.lookClass) || [])[1])
    await m.ev(() => window.M7N.self.setData({ paraLimit: 999 })); await m.adv(1500, 32)
    const view = () => m.ev(() => {
      const ph = document.getElementById('phone').getBoundingClientRect(), box = document.querySelector('#phone .chfull__scroll')
      const alpha = (e) => { let a = 1; for (let n = e; n && n.id !== 'phone'; n = n.parentElement) { const s = getComputedStyle(n); if (s.visibility === 'hidden' || s.display === 'none') return 0; a *= Number(s.opacity) } return a }
      const seen = [], faint = []; let low = 0
      for (const e of box.querySelectorAll('*')) {
        const text = !e.children.length && e.textContent.trim(), pic = e.tagName === 'IMG' || e.tagName === 'CANVAS'; if (!text && !pic) continue
        const r = e.getBoundingClientRect(), y = r.top - ph.top, b = r.bottom - ph.top; if (!r.width || !r.height) continue
        const a = alpha(e); if (a > 0.2) low = Math.max(low, b)
        if (b < 140 || y > 800) continue
        if (a > 0.2) seen.push(1); else if (text && y > 260 && b < 700) faint.push(text.slice(0, 8) + '@' + Math.round(y) + ' ' + a.toFixed(2))
      }
      const card = [...document.querySelectorAll('#phone *')].find((e) => !e.children.length && ['我到了', '到了', '我已到达'].includes(e.textContent.trim()) && e.getBoundingClientRect().width && alpha(e) > 0.2)
      const pics = [...box.querySelectorAll('img, canvas, .dice-cover, .hero')].map((e) => { const r = e.getBoundingClientRect(); return { y: Math.round(r.top - ph.top), h: Math.round(r.height), a: Number(alpha(e).toFixed(2)), cls: (e.getAttribute('class') || e.tagName).slice(0, 24) } }).filter((p) => p.h > 60 && p.y < 844 && p.y + p.h > 0)
      return { top: Math.round(box.scrollTop), all: box.scrollHeight, seen: seen.length, faint: faint.slice(0, 6), low: Math.round(low), card: card ? Math.round(card.getBoundingClientRect().top - ph.top) : null, pics }
    })
    const to = async (y) => { await m.ev((v) => { const e = document.querySelector('#phone .chfull__scroll'); e.scrollTop = v; e.dispatchEvent(new Event('scroll')) }, y) }
    const shot = async (label) => { await m.page.evaluate(() => window.SHOT.run(0)); await m.page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))); const f = `scroll-${look}-${rec.frames.length}.png`; fs.writeFileSync(path.join(OUT, f), await m.page.screenshot()); rec.frames.push(Object.assign({ label, f }, await view())) }
    fs.mkdirSync(OUT, { recursive: true })
    rec.entry = await view(); await shot('刚进来')
    await to(0); await m.adv(2000, 32); await shot('回到最顶')
    // 慢慢滚：一下 80 像素，停 250 毫秒
    let v = await view()
    for (let y = 0; y < v.all - 844 + 80; y += 80) { await to(y); await m.adv(250, 32); v = await view(); rec.slow.push({ y: v.top, seen: v.seen, faint: v.faint, card: v.card }); if (rec.slow.length === Math.round((v.all - 844) / 160)) await shot('慢滚到一半') }
    // 照片揭到一半停住松手：第一张高过 120 的图，让它的上沿停在屏高七成处
    await to(0); await m.adv(800, 32)
    const pic = await m.ev(() => { const box = document.querySelector('#phone .chfull__scroll'), e = [...box.querySelectorAll('.dice-cover')].find((x) => x.getBoundingClientRect().height > 120 && x.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop > 700); return e ? e.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop : null })
    if (pic != null) { await to(pic - 500); await m.adv(300, 32); rec.halfAt = await view(); await m.adv(4000, 32); rec.half4 = await view(); await shot('照片露一半停住 4 秒'); await m.adv(4000, 32); rec.half8 = await m.page.screenshot().then((b) => { fs.writeFileSync(path.join(OUT, 'half8-' + look + '.png'), b); return 'half8-' + look + '.png' }) } else { rec.nopic = true; await shot('没找到照片') }
    // 快滑到底
    v = await view(); for (const k of [0.4, 0.75, 1]) { await to((v.all - 844) * k); await m.adv(48, 16) }
    await m.adv(2500, 32); await to(999999); await m.adv(1500, 32); await shot('快滑到底')
    // 往回滚一屏半
    v = await view(); await to(Math.max(0, v.top - 500)); await m.adv(1500, 32); await shot('往回滚 500')
    rec.dial = []; for (const ms of [0, 3000, 5000]) { await m.adv(ms, 32); rec.dial.push(await m.ev(() => { const e = document.querySelector('#phone .nc__dial'), ph = document.getElementById('phone').getBoundingClientRect(); if (!e) return null; const r = e.getBoundingClientRect(); return [Math.round(r.left - ph.left), Math.round(r.top - ph.top), Math.round(r.width)] })) }
    fs.writeFileSync(path.join(OUT, `scroll-${look}.json`), JSON.stringify(rec, null, 1))
  } }
}
module.exports = { states, H: 844, wx: "getLocation: (o) => reply(o, 1, { latitude: 31.2, longitude: 121.4, accuracy: 10 })" }
