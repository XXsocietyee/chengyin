/* 无头浏览器里跑真的组件：node browser-check.js。没有浏览器就明说，不算过。 */
const assert = require('node:assert/strict');
const { serve, open, mount, SCREENS } = require('./server.js');
const { chromium } = require('playwright');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (pg) => pg.evaluate(() => ({ acts: LOG.events.filter((e) => e[0] === 'act').map((e) => [e[1].type, (e[1].payload.path || '').length]), done: LOG.events.filter((e) => e[0] === 'done').length, feel: LOG.events.filter((e) => e[0] === 'feel').map((e) => e[1].name), sets: LOG.sets, saves: LOG.saves, back: C.data.back, busy: C.data.busy, arm: C.data.arm }));
const touch = (pg, xs, gap) => pg.evaluate(async ([xs, gap]) => { const e = document.querySelector('.rc__card'); const f = (t, x) => { const q = new Event(t); q.touches = t === 'touchend' ? [] : [{ clientX: x, clientY: 300 }]; e.dispatchEvent(q); }; f('touchstart', xs[0]); for (const x of xs.slice(1)) { await new Promise((r) => setTimeout(r, gap)); f('touchmove', x); } f('touchend'); }, [xs, gap || 16]);

const cases = {
  async 进场演完只发一次done_轻点翻面_拖动不setData(b, u) {
    const pg = await open(b, u, SCREENS[3]); await mount(pg, '圆满'); await wait(2600);
    let l = await log(pg); assert.equal(l.done, 1); assert.deepEqual(l.feel, ['card-in']);
    await touch(pg, [150]); await wait(1500); l = await log(pg); assert.equal(l.back, true); assert.ok(l.feel.includes('card-flip'));
    const s0 = l.sets; const xs = []; for (let i = 0; i <= 60; i += 1) xs.push(100 + i * 2);
    const p = touch(pg, xs); await wait(700); assert.equal((await log(pg)).sets, s0, '拖的时候 setData 了'); await p; await wait(1800);
    l = await log(pg); assert.ok(l.sets - s0 <= 1); assert.equal(l.done, 1); assert.deepEqual(pg.errors, []);
  },
  async 示范两次_碰了就停(b, u) {
    const pg = await open(b, u, SCREENS[3]); await mount(pg, '圆满'); await wait(3800); assert.equal((await log(pg)).arm, 'hint-1');
    await wait(5600); assert.equal((await log(pg)).arm, 'hint-2'); await wait(5600); assert.equal((await log(pg)).arm, 'hint-2');
    await mount(pg, '圆满'); await wait(3400); await touch(pg, [150]); const a = (await log(pg)).arm; await wait(5600); assert.equal((await log(pg)).arm, a);
  },
  async 减弱动态_直接到位_事件不少(b, u) {
    const pg = await open(b, u, SCREENS[3]); await mount(pg, '减弱动态'); await wait(200); let l = await log(pg); assert.equal(l.done, 1);
    await touch(pg, [150]); await wait(80); l = await log(pg); assert.equal(l.back, true); await wait(6500); assert.equal((await log(pg)).arm, 'still');
  },
  async 分享_画着时连点只画一次_第二次直接给_画坏能再点(b, u) {
    const pg = await open(b, u, SCREENS[3]); await mount(pg, '圆满', { reduced: true }); await wait(500);
    await pg.evaluate(() => { SLOW = 500; LOG.saves = 0; const e = document.querySelector('.is-main'); for (let i = 0; i < 10; i += 1) e.click(); });
    await wait(150); assert.equal(await pg.evaluate(() => document.querySelector('.is-main').className.includes('is-busy')), true); await wait(1400);
    let l = await log(pg); assert.equal(l.saves, 1); assert.equal(l.acts.length, 1); assert.equal(l.busy, '');
    await pg.click('.is-main'); await wait(100); l = await log(pg); assert.equal(l.saves, 1); assert.equal(l.acts.length, 2);
    await mount(pg, '圆满', { reduced: true }); await wait(900); await pg.evaluate(() => { SLOW = 0; SAVEFAIL = 2; LOG.saves = 0; });
    await pg.click('.is-main'); await wait(900); l = await log(pg); assert.deepEqual(l.acts, [['share-failed', 0]]);
    await pg.click('.is-main'); await wait(900); l = await log(pg); assert.equal(l.acts[1][0], 'share'); assert.ok(l.acts[1][1] > 1000);
    await pg.click('.rc__btn:nth-child(2)'); await pg.click('.rc__btn:nth-child(3)'); l = await log(pg); assert.deepEqual(l.acts.slice(2).map((a) => a[0]), ['again', 'record']);
  },
  async 五种屏_真排出来的矩形不出屏不相压(b, u) {
    await Promise.all(SCREENS.map(async (s) => {
      const pg = await open(b, u, s);
      for (const n of ['圆满', '最长']) {
        await mount(pg, n, { reduced: true }); await wait(300);
        const r = await pg.evaluate(() => { const q = (x) => { const v = document.querySelector(x).getBoundingClientRect(); return [v.top, v.bottom, v.left, v.right]; }; return { head: q('.rc__head'), card: q('.rc__card'), acts: q('.rc__acts'), btns: [...document.querySelectorAll('.rc__btn')].map((e) => { const v = e.getBoundingClientRect(); return [v.top, v.bottom, v.width, e.querySelector('.rc__txt').scrollWidth]; }) }; });
        assert.ok(r.head[0] >= s[3] && r.head[1] < r.card[0] && r.card[1] < r.acts[0] && r.acts[1] <= s[1], s + JSON.stringify(r)); assert.ok(r.card[2] >= 0 && r.card[3] <= s[0]);
        r.btns.forEach((x) => { assert.ok(x[1] - x[0] >= 44 && x[1] <= r.acts[1] + 0.5 && x[3] < x[2], JSON.stringify(x)); });
      }
      assert.deepEqual(pg.errors, []);
    }));
  },
  async 倾斜_页面喂了就歪_不多setData_减弱动态不动(b, u) {
    const rx = (pg) => pg.evaluate(() => +/rotateX\(([-\d.]+)deg/.exec(document.querySelector('.rc__front').style.transform)[1]);
    const pg = await open(b, u, SCREENS[3]); await mount(pg, '圆满'); await wait(2600);
    await touch(pg, [150]); await wait(1500); const s0 = (await log(pg)).sets;
    await pg.evaluate(() => C.set({ tilt: '0.0,1.0' })); await wait(2200); assert.ok(Math.abs(await rx(pg) + 7) < 0.3, 'rx ' + await rx(pg)); assert.equal((await log(pg)).sets, s0);
    await pg.evaluate(() => C.set({ tilt: '' })); await wait(2200); assert.ok(Math.abs(await rx(pg)) < 0.3);
    await mount(pg, '减弱动态'); await wait(200); await pg.evaluate(() => C.set({ tilt: '0.0,1.0' })); await wait(600); assert.equal(await rx(pg), 0);
  },
  async 五个宠物_脚踩同一条线_不越过字(b, u) {
    const pg = await open(b, u, SCREENS[3]); const got = []; const miss = [];
    for (const id of ['peng', 'douya', 'gudu', 'mashu', 'mian']) for (const mood of ['cheer', 'sad']) {
      const r = await pg.evaluate(async ([id, mood]) => { const M = LOAD('model.js'), D = LOAD('draw.js'); const box = D.petBox(M.petCell({ id, mood }, 'peng')); const i = new Image(); const ok = await new Promise((f) => { i.onload = () => f(true); i.onerror = () => f(false); i.src = ASSET(box.img); }); if (!ok) return null; const c = document.createElement('canvas'); c.width = 300; c.height = 200; const x = c.getContext('2d', { willReadFrequently: true }); const w = i.width / box.sheet.cols, h = i.height / box.sheet.rows; x.drawImage(i, box.sheet.col * w, box.sheet.row * h, w, h, box.x, box.y, box.w, box.h); const d = x.getImageData(0, 0, 300, 200).data; let t = 999, l = 999, r = 0, b = 0; for (let y = 0; y < 200; y += 1) for (let q = 0; q < 300; q += 1) if (d[(y * 300 + q) * 4 + 3] > 60) { t = Math.min(t, y); b = Math.max(b, y + 1); l = Math.min(l, q); r = Math.max(r, q + 1); } return { t, b, l, r }; }, [id, mood]);
      if (!r) { miss.push(id + ' ' + mood); continue; }
      got.push(id + ' ' + mood + ' 脚 ' + r.b); assert.ok(Math.abs(r.b - 140) <= 3, id + mood + JSON.stringify(r)); assert.ok(r.r <= 300 && r.t >= 0, JSON.stringify(r));
    }
    return got.join('，') + (miss.length ? '；没有图，未验：' + miss.join('、') : '');
  },
  async 画布不能用时_字和点数仍在(b, u) {
    const pg = await open(b, u, SCREENS[3]); await pg.evaluate(() => { NOCANVAS = true; }); await mount(pg, '圆满', { reduced: true }); await wait(300);
    const t = await pg.evaluate(() => document.querySelector('.rc__front').textContent.replace(/\s/g, '')); ['把门留着', '12', '20', '21', '最后一件失物'].forEach((x) => assert.ok(t.includes(x), x + ' ' + t));
  },
  async 读屏念得到手写字和每颗骰子(b, u) {
    const pg = await open(b, u, SCREENS[3]); await mount(pg, '圆满', { reduced: true }); await wait(300);
    const t = await pg.evaluate(() => [...document.querySelectorAll('.rc__front [aria-label]')].map((e) => e.getAttribute('aria-label'))); ['你写的：把门留着，等她自己来拿', '掷出 12', '掷出 20', '掷出 21'].forEach((x) => assert.ok(t.includes(x), x));
  },
  async 屏幕和分享图逐像素比(b, u) {
    const pg = await open(b, u, SCREENS[3], 3);
    let worst = 0;
    for (const [l, p] of [['stardust', 'default'], ['paper', 'yellow'], ['survival', 'blue'], ['cyber', 'red'], ['stardust', 'white']]) {
      await mount(pg, '幸运', { look: l, pal: p, reduced: true }); await wait(600); await pg.addStyleTag({ content: '.rc__glare{display:none}.rc__fit{top:0!important;left:0!important}' });
      const shot = (await pg.locator('.rc__front').screenshot()).toString('base64'); await pg.click('.is-main'); await wait(900);
      const bad = await pg.evaluate(async (shot) => {
        const img = (s) => new Promise((r) => { const i = new Image(); i.onload = () => r(i); i.src = s; }); const path = LOG.events.find((e) => e[0] === 'act')[1].payload.path;
        const px = async (s) => { const i = await img(s); const c = document.createElement('canvas'); c.width = 150; c.height = 210; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(i, 0, 0, 150, 210); return x.getImageData(0, 0, 150, 210).data; };
        const A = await px('data:image/png;base64,' + shot), B = await px(path); let n = 0, all = 0;
        for (let y = 14; y < 196; y += 1) for (let x = 6; x < 144; x += 1) { const k = (y * 150 + x) * 4; all += 1; if (Math.max(Math.abs(A[k] - B[k]), Math.abs(A[k + 1] - B[k + 1]), Math.abs(A[k + 2] - B[k + 2])) > 40) n += 1; } return n / all; }, shot);
      worst = Math.max(worst, bad); assert.ok(bad < 0.01, l + p + ' ' + (bad * 100).toFixed(2) + '%');
    }
    return '差别最大的一套 ' + (worst * 100).toFixed(2) + '% 的点';
  },
};
(async () => {
  const s = await serve(); const b = await chromium.launch(); let bad = 0;
  console.log('笔迹：' + (s.real ? 'dice/m7-b 的 ink.js' : '替身'));
  await Promise.all(Object.keys(cases).map(async (k) => { try { const r = await cases[k](b, s.url); console.log('过   ' + k + (r ? '（' + r + '）' : '')); } catch (e) { bad += 1; console.log('没过 ' + k + '\n     ' + String(e.message).split('\n').slice(0, 6).join(' ')); } }));
  await b.close(); s.close(); process.exit(bad ? 1 : 0);
})();
