const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const out = process.argv[2];
  const looks = ['stardust', 'cyber', 'paper', 'survival'];
  for (const fam of looks) for (const ci of [0, 1]) {
    const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
    const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto('http://127.0.0.1:8765/mp.html'); await p.waitForTimeout(1500);
    await p.evaluate(([fam, ci]) => { OVR = { style: fam, pal: null }; startGame(GAMES[0]); S.ci = ci; chapterGate(ci, () => {}); }, [fam, ci]);
    for (const t of [700, 3500]) { await p.waitForTimeout(t === 700 ? 700 : 2800);
      const el = await p.$('#ph') || await p.$('.phone');
      await (el || p).screenshot({ path: `${out}/gate-${fam}-ch${ci + 1}-${t}ms.png` }); }
    if (errs.length) console.log(fam, errs.slice(0, 2));
    await p.close();
  }
  const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  await p.goto('http://127.0.0.1:8765/mp.html'); await p.waitForTimeout(1500);
  for (const fam of looks) {
    await p.evaluate((fam) => { document.querySelectorAll('.fin2').forEach(n => n.remove()); OVR = { style: fam, pal: null }; startGame(GAMES[0]); S.t0 = Date.now() - 3e6; finale(); }, fam);
    await p.waitForTimeout(2600);
    const el = await p.$('#ph') || await p.$('.phone');
    await (el || p).screenshot({ path: `${out}/finale-${fam}-front.png` });
    await p.evaluate(() => { const w = document.querySelector('.fin2 .sc'); const r = w.getBoundingClientRect(); const o = { clientX: r.left + 100, clientY: r.top + 100, pointerId: 1, bubbles: true }; w.dispatchEvent(new PointerEvent('pointerdown', o)); w.dispatchEvent(new PointerEvent('pointerup', o)); });
    await p.waitForTimeout(1800);
    await (el || p).screenshot({ path: `${out}/finale-${fam}-back.png` });
  }
  await b.close();
})();
