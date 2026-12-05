// 无头浏览器自检 + 截图:node design/prototypes/motion-1205/test/browser.cjs
// 需要本机已有 playwright(chromium)。检查:零控制台报错、零网络请求、手势行为,并把截图写到 shots/。
'use strict';
const path = require('node:path');
const assert = require('node:assert');
const { chromium } = require('playwright');

const dir = path.join(__dirname, '..');
const url = (f, q) => 'file://' + path.join(dir, f) + (q || '');
const shot = (page, name) => page.screenshot({ path: path.join(dir, 'shots', name + '.jpg'), type: 'jpeg', quality: 82 });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const ok = (name, cond, detail) => { results.push([cond ? 'PASS' : 'FAIL', name, detail || '']); if (!cond) process.exitCode = 1; };

async function open(browser, file, q, opts) {
  const ctx = await browser.newContext(Object.assign({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 }, opts));
  const page = await ctx.newPage();
  const errors = [], requests = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('request', (r) => { if (!r.url().startsWith('data:') && r.url() !== url(file, q)) requests.push(r.url()); });
  await page.goto(url(file, q));
  await sleep(900);
  return { ctx, page, errors, requests };
}
const st = (page) => page.evaluate(() => { const s = window.__wallet.state(); return { pos: s.pos, mode: s.mode, cur: s.cur, f: s.f, flipped: s.flipped, step: s.g.step }; });
async function dragMouse(page, x0, x1, y, steps, stepMs, hold) {
  await page.mouse.move(x0, y); await page.mouse.down();
  for (let i = 1; i <= steps; i++) { await page.mouse.move(x0 + (x1 - x0) * i / steps, y); await sleep(stepMs); }
  if (!hold) await page.mouse.up();
}
async function settleTrace(page) {     // 逐帧采样整排位置,量出过冲和停稳时间
  return page.evaluate(() => new Promise((res) => {
    const t0 = performance.now(), out = [];
    (function f() { const s = window.__wallet.state(); out.push([performance.now() - t0, s.pos * s.g.step]); if (s.mode === 'idle' || out.length > 400) res(out); else requestAnimationFrame(f); })();
  }));
}

(async () => {
  const browser = await chromium.launch();

  /* ---------- 票夹 ---------- */
  for (const n of [1, 2, 5]) {
    const { ctx, page, errors, requests } = await open(browser, 'wallet.html', `?n=${n}&nudge=0`);
    await shot(page, `wallet-${n}`);
    ok(`wallet n=${n}: 零控制台报错`, errors.length === 0, errors.join(' | '));
    ok(`wallet n=${n}: 零网络请求`, requests.length === 0, requests.join(' | '));
    const v = await page.evaluate(() => ({
      counter: document.getElementById('counter').textContent,
      cards: [...document.querySelectorAll('#row .wc')].filter((e) => e.style.display !== 'none').length,
      strips: [...document.querySelectorAll('.strip')].map((e) => +e.style.opacity)
    }));
    if (n === 1) ok('1 张:无邻居、无镜面条、无计数', v.cards === 1 && v.counter === '' && v.strips.every((o) => o === 0), JSON.stringify(v));
    if (n === 2) ok('2 张:只有一侧露出邻居', v.cards === 2 && v.counter === '1 / 2' && v.strips[0] === 0 && v.strips[1] === 1, JSON.stringify(v));
    if (n === 5) ok('5 张:两侧都有邻居', v.cards === 3 && v.counter === '1 / 5' && v.strips[0] === 1 && v.strips[1] === 1, JSON.stringify(v));

    if (n === 1) {
      await dragMouse(page, 195, 95, 430, 8, 16, true);
      const s = await st(page);
      ok('1 张:拖动只走手指的 25%', Math.abs(s.pos * s.step - 25) < 1.5, `100px → ${(s.pos * s.step).toFixed(1)}px`);
      await page.mouse.up(); await sleep(700);
      ok('1 张:松手弹回', Math.abs((await st(page)).pos) < 1e-6);
    }
    if (n === 2) {
      await dragMouse(page, 195, 295, 430, 8, 16); await sleep(700);
      ok('2 张:首端向右拖,拉伸后弹回、不回绕', (await st(page)).cur === 0 && Math.abs((await st(page)).pos) < 1e-6);
      await dragMouse(page, 250, 110, 430, 8, 16); await sleep(700);
      ok('2 张:向左拖到第 2 张', (await st(page)).cur === 1);
      await dragMouse(page, 250, 110, 430, 8, 16); await sleep(700);
      ok('2 张:末端再向左拖,不回绕', (await st(page)).cur === 1 && Math.abs((await st(page)).pos - 1) < 1e-6);
      await shot(page, 'wallet-2-end');
    }
    if (n === 5) {
      const g = await page.evaluate(() => { const r = (e) => e.getBoundingClientRect(); const c = [...document.querySelectorAll('#row .wc')].map((e) => r(e.querySelector('.wc__front'))); c.sort((a, b) => a.left - b.left); const s = r(document.getElementById('stripR')); return { left: c[0], mid: c[1], right: c[2], strip: { w: s.width, h: s.height } }; });
      ok('中间卡 577x865rpx(300x450px)', Math.abs(g.mid.width - 300) < 1 && Math.abs(g.mid.height - 449.8) < 1, `${g.mid.width.toFixed(1)}x${g.mid.height.toFixed(1)}`);
      ok('邻居露出约 62rpx(32px)', Math.abs((390 - g.right.left) - 32.2) < 2 && Math.abs(g.left.right - 32.2) < 2, `右 ${(390 - g.right.left).toFixed(1)}px 左 ${g.left.right.toFixed(1)}px`);
      ok('中间卡与邻居间距约 24rpx(12.5px)', Math.abs((g.right.left - g.mid.right) - 12.5) < 2, `${(g.right.left - g.mid.right).toFixed(1)}px`);
      ok('镜面条宽 28rpx(14.6px)', Math.abs(g.strip.w - 14.56) < 0.2, `${g.strip.w.toFixed(2)}px 高 ${g.strip.h.toFixed(1)}px`);

      // 拖到一半停住截图
      await dragMouse(page, 250, 110, 430, 10, 16, true);
      let s = await st(page);
      ok('拖动 1:1 跟手', Math.abs(s.pos * s.step - 140) < 4, `手指 140px → 整排 ${(s.pos * s.step).toFixed(1)}px`);
      await shot(page, 'wallet-5-mid-drag');
      await page.mouse.up();
      const tr = await settleTrace(page);
      s = await st(page);
      const target = s.step, peak = Math.max(...tr.map((p) => p[1])), last = tr.filter((p) => Math.abs(p[1] - target) > 0.5).pop();
      ok('超过 80px 松手 → 换到下一张', s.cur === 1);
      ok('松手过冲几像素', peak - target > 0.5 && peak - target < 12, `过冲 ${(peak - target).toFixed(1)}px,${last ? Math.round(last[0]) : 0}ms 后停在 0.5px 内`);
      results.push(['INFO', '松手实测', `过冲 ${(peak - target).toFixed(1)}px;进入 ±0.5px:${last ? Math.round(last[0]) : 0}ms`]);

      // 短距离快甩(>8px 且 >0.5px/ms)
      await dragMouse(page, 230, 170, 430, 2, 0); await sleep(800);          // 60px(不到 80px 的提交线),靠速度提交
      ok('快甩 60px → 换票', (await st(page)).cur === 2);
      // 慢拖 40px → 回去
      await dragMouse(page, 220, 180, 430, 10, 40); await sleep(250); await page.mouse.up().catch(() => {}); await sleep(800);
      ok('慢拖 40px → 回到原位', (await st(page)).cur === 2);
      // 回弹途中接住
      await dragMouse(page, 250, 110, 430, 6, 16); await sleep(60);
      await page.mouse.move(200, 430); await page.mouse.down(); await sleep(150);
      const held = await st(page); await sleep(150); const held2 = await st(page);
      ok('回弹途中再按住:停在当前位置', held.mode === 'drag' && Math.abs(held.pos - held2.pos) < 1e-6 && Math.abs(held.pos - Math.round(held.pos)) > 0.01, `pos ${held.pos.toFixed(3)}`);
      await page.mouse.up(); await sleep(800);
      ok('接住后松手 → 落到一张票上', Number.isInteger((await st(page)).pos));
      // 点露出来的邻居
      const before = (await st(page)).cur;
      await page.mouse.click(380, 430); await sleep(800);
      ok('点右侧露出的卡 → 它到中间', (await st(page)).cur === (before + 1) % 5);
      // 回绕到锁定票
      await page.evaluate(() => window.__wallet.goTo(4)); await sleep(800);
      await shot(page, 'wallet-5-locked');
      await page.mouse.click(195, 430); await sleep(500);
      ok('锁定票点了不翻面,且没有开始游戏', !(await st(page)).flipped && await page.evaluate(() => document.getElementById('start').classList.contains('off')));
      await page.evaluate(() => window.__wallet.goTo(5)); await sleep(800);
      ok('3 张以上回绕', (await st(page)).cur === 0);
      // 翻面
      await page.mouse.click(195, 430); await sleep(900);
      s = await st(page);
      ok('点中间卡 → 翻面,邻居与镜面条淡出', s.flipped && Math.abs(s.f - 1) < 1e-6 && await page.evaluate(() => [...document.querySelectorAll('.strip')].every((e) => +e.style.opacity === 0)));
      await shot(page, 'wallet-5-flipped');
      await dragMouse(page, 250, 110, 430, 8, 16); await sleep(500);
      ok('翻面时不能滑', (await st(page)).cur === 0 && (await st(page)).flipped);
      await page.mouse.click(195, 430); await sleep(900);
      ok('再点 → 翻回', !(await st(page)).flipped && Math.abs((await st(page)).f) < 1e-6);
      const aria = await page.evaluate(() => [...document.querySelectorAll('#row .wc')].map((e) => e.getAttribute('aria-label')));
      ok('露出的卡是按钮,带上一张 / 下一张标签', aria.some((a) => a.startsWith('下一张票：')) && aria.some((a) => a.startsWith('上一张票：')) && aria.some((a) => a.startsWith('出示入场码，')), aria.join(' | '));
    }
    await ctx.close();
  }

  { // 首访轻推
    const { ctx, page } = await open(browser, 'wallet.html', '?n=5');
    const peak = await page.evaluate(() => new Promise((res) => { let top = 0, t0 = performance.now(); (function f() { const s = window.__wallet.state(); top = Math.max(top, s.pos * s.g.step); if (performance.now() - t0 > 1500) res({ top, want: 48 * s.g.du, pos: s.pos, nudged: localStorage.getItem('motion1205.wl.nudged') }); else requestAnimationFrame(f); })(); }));
    ok('首访轻推:左滑约 48rpx 后弹回,只一次', Math.abs(peak.top - peak.want) < 2.5 && Math.abs(peak.pos) < 1e-6 && peak.nudged === 'true', `峰值 ${peak.top.toFixed(1)}px / 目标 ${peak.want.toFixed(1)}px`);
    await ctx.close();
  }
  { // 镜面条关
    const { ctx, page } = await open(browser, 'wallet.html', '?n=5&strip=0&nudge=0');
    await shot(page, 'wallet-5-strip-off');
    ok('镜面条可关', await page.evaluate(() => getComputedStyle(document.getElementById('stripR')).display === 'none'));
    await ctx.close();
  }
  { // 减少动效
    const { ctx, page, errors } = await open(browser, 'wallet.html', '?n=5&rm=1');
    await shot(page, 'wallet-5-reduced-motion');
    await dragMouse(page, 250, 110, 430, 8, 16, true);
    ok('减少动效:拖动时整排不动', Math.abs((await st(page)).pos) < 1e-6);
    await page.mouse.up(); await sleep(60);
    const mid = await page.evaluate(() => ({ ghost: !!document.querySelector('.ghost'), pos: window.__wallet.state().pos }));
    await sleep(300);
    ok('减少动效:松手 0.15s 交叉淡入换票,无弹簧', mid.ghost && mid.pos === 1 && !(await page.evaluate(() => !!document.querySelector('.ghost'))) && (await st(page)).cur === 1);
    ok('减少动效:无报错', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }
  { // 触摸路径(CDP 触摸事件,带速度)
    const { ctx, page, errors } = await open(browser, 'wallet.html', '?n=5&nudge=0', { hasTouch: true, isMobile: true });
    const cdp = await ctx.newCDPSession(page);
    const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
    await touch('touchStart', 230, 430);
    for (let i = 1; i <= 2; i++) await touch('touchMove', 230 - i * 30, 430);
    await touch('touchEnd'); await sleep(900);
    ok('触摸:60px 快甩换票(按手指速度提交)', (await st(page)).cur === 1);
    await page.touchscreen.tap(195, 430); await sleep(900);
    ok('触摸:轻点翻面', (await st(page)).flipped);
    ok('触摸:无报错', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }
  { // 手机视口:铺满,不出机身;矮屏整副卡等比缩小
    const { ctx, page } = await open(browser, 'wallet.html', '?n=5&nudge=0', { viewport: { width: 375, height: 667 }, hasTouch: true, isMobile: true });
    await shot(page, 'wallet-5-phone-375x667');
    const r = await page.evaluate(() => { const f = document.getElementById('frame').getBoundingClientRect(), c = [...document.querySelectorAll('#row .wc')].map((e) => e.querySelector('.wc__front').getBoundingClientRect()).sort((a, b) => b.width - a.width)[0], b = document.getElementById('start').getBoundingClientRect(), k = document.getElementById('counter').getBoundingClientRect(); return { fw: f.width, fh: f.height, cardBottom: c.bottom, counterBottom: k.bottom, btnTop: b.top }; });
    ok('手机上铺满屏幕,卡、计数、按钮互不压叠', r.fw === 375 && r.fh === 667 && r.cardBottom < r.counterBottom && r.counterBottom <= r.btnTop, JSON.stringify(r));
    await ctx.close();
  }

  /* ---------- 弹簧页 ---------- */
  {
    const { ctx, page, errors, requests } = await open(browser, 'springs.html', '');
    await shot(page, 'springs-1-top');
    const tap = async (sel) => { await page.locator(sel).scrollIntoViewIfNeeded(); await page.locator(sel).click(); };
    // 按压:按住时确实压扁(宽 > 1、高 < 1)
    await page.locator('#btnSp').scrollIntoViewIfNeeded();
    const b = await page.locator('#btnSp').boundingBox();
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down(); await sleep(200);
    const sq = await page.evaluate(() => { const m = new DOMMatrixReadOnly(getComputedStyle(document.getElementById('btnSp')).transform); return [m.a, m.d]; });
    ok('药丸按钮:按下 1.02 宽 x 0.95 高', Math.abs(sq[0] - 1.02) < 0.003 && Math.abs(sq[1] - 0.95) < 0.003, sq.map((v) => v.toFixed(3)).join(' x '));
    const rel = await page.evaluate(() => new Promise((res) => { let lo = 9, hi = 0; const t0 = performance.now(); document.dispatchEvent(new Event('x')); (function f() { const m = new DOMMatrixReadOnly(getComputedStyle(document.getElementById('btnSp')).transform); lo = Math.min(lo, m.a); hi = Math.max(hi, m.d); if (performance.now() - t0 > 700) res([lo, hi, m.a, m.d]); else requestAnimationFrame(f); })(); window.dispatchEvent(new MouseEvent('mouseup', { clientX: 0, clientY: 0 })); }));
    ok('药丸按钮:松手越过原尺寸一次再落定', rel[0] < 1 && rel[1] > 1 && rel[2] === 1 && rel[3] === 1, `最窄 ${rel[0].toFixed(4)} 最高 ${rel[1].toFixed(4)}`);
    await page.mouse.up();
    // 指示条:途中拉长
    await page.locator('#tabsSp').scrollIntoViewIfNeeded();
    const widths = await page.evaluate(() => new Promise((res) => {
      const root = document.getElementById('tabsSp'), ind = root.querySelector('.tabs__ind'), tabs = root.querySelectorAll('.tab');
      const w = () => new DOMMatrixReadOnly(getComputedStyle(ind).transform).a * 100;
      const start = w(); let max = 0; const t0 = performance.now();
      const r = tabs[3].getBoundingClientRect(), o = { bubbles: true, clientX: r.left + 5, clientY: r.top + 5, button: 0 };
      tabs[3].dispatchEvent(new MouseEvent('mousedown', o)); window.dispatchEvent(new MouseEvent('mouseup', o));
      (function f() { max = Math.max(max, w()); if (performance.now() - t0 > 900) res({ start, max, end: w(), want: tabs[3].querySelector('.tab__t').offsetWidth }); else requestAnimationFrame(f); })();
    }));
    ok('标签指示条:走的时候拉长,到了合拢', widths.max > widths.want * 1.15 && Math.abs(widths.end - widths.want) < 0.5, `起 ${widths.start.toFixed(0)}px 途中最长 ${widths.max.toFixed(0)}px 终 ${widths.end.toFixed(0)}px`);
    await sleep(200); await shot(page, 'springs-2-tabs');
    await tap('#segSp > .seg__base span:nth-child(3)'); await sleep(120); await shot(page, 'springs-3-chips-travel'); await sleep(600);
    // 弹窗
    await tap('#moSp'); await sleep(700); await shot(page, 'springs-4-dialog');
    ok('弹窗:打开且居中、无描边', await page.evaluate(() => { const c = document.getElementById('moCard'), r = c.getBoundingClientRect(), f = document.getElementById('frame').getBoundingClientRect(), s = getComputedStyle(c); return document.getElementById('mo').classList.contains('is-open') && Math.abs((r.left + r.right) / 2 - (f.left + f.right) / 2) < 1 && Math.abs((r.top + r.bottom) / 2 - (f.top + f.bottom) / 2) < 1 && s.borderTopWidth === '0px' && s.outlineStyle === 'none'; }));
    await page.locator('#mo [data-close]').nth(1).click(); await sleep(400);
    await tap('#moCalm'); await sleep(600); await shot(page, 'springs-5-dialog-calm');
    await page.locator('#moOk').click(); await sleep(400);
    // 底部面板:开到一半接住,往下扔 → 关
    await tap('#shSp'); await sleep(90);
    const pb = await page.locator('#shPanel').boundingBox();
    await page.mouse.move(195, pb.y + 60); await page.mouse.down(); await sleep(120);
    const y1 = await page.evaluate(() => window.__springs.sheetY()); await sleep(120);
    const y2 = await page.evaluate(() => window.__springs.sheetY());
    ok('底部面板:开到一半能接住', y1 > 1 && Math.abs(y1 - y2) < 1e-6, `停在 ${y1.toFixed(1)}px`);
    await page.mouse.up(); await sleep(700);
    ok('底部面板:松手继续打开', await page.evaluate(() => window.__springs.sheetY() === 0 && document.getElementById('sh').classList.contains('is-open')));
    await shot(page, 'springs-6-sheet');
    const pb2 = await page.locator('#shPanel').boundingBox();
    await page.mouse.move(195, pb2.y + 30); await page.mouse.down();
    for (let i = 1; i <= 6; i++) { await page.mouse.move(195, pb2.y + 30 - i * 12); await sleep(16); }
    const up = await page.evaluate(() => new DOMMatrixReadOnly(getComputedStyle(document.getElementById('shPanel')).transform).f);
    ok('底部面板:向上最多 8rpx', up < 0 && up >= -8 * 0.52 - 0.01, `${up.toFixed(2)}px`);
    for (let i = 1; i <= 5; i++) { await page.mouse.move(195, pb2.y - 42 + i * 30); await sleep(10); }
    await page.mouse.up(); await sleep(900);
    ok('底部面板:向下一扔就关', await page.evaluate(() => !document.getElementById('sh').classList.contains('is-open')));
    // 下拉
    await tap('#popSp'); await sleep(600); await shot(page, 'springs-7-dropdown');
    ok('下拉:贴着触发按钮打开', await page.evaluate(() => { const p = document.getElementById('pop').getBoundingClientRect(), t = document.getElementById('popSp').getBoundingClientRect(); return document.getElementById('pop').classList.contains('is-open') && Math.abs(p.left - t.left) < 1 && (Math.abs(p.top - t.bottom) < 12 || Math.abs(p.bottom - t.top) < 12); }));
    await page.locator('#pop .pop__i').first().click(); await sleep(300);
    // 轻提示、点赞、角标、余额
    await tap('#ctSp'); await sleep(500); await shot(page, 'springs-8-toast');
    await tap('#likeSp'); await tap('#bellSp'); await tap('#balAdd'); await sleep(900);
    ok('点赞 / 角标 / 余额', await page.evaluate(() => document.getElementById('likeSp').classList.contains('is-on') && document.querySelector('#bellSp .bell__n').textContent === '4' && document.getElementById('bal').textContent === '1,330'));
    await shot(page, 'springs-9-bottom');
    // 滑杆
    await page.evaluate(() => { const i = document.getElementById('c_standard'); i.value = 27.5; i.dispatchEvent(new Event('input')); });
    ok('滑杆实时生效并显示当前值', await page.evaluate(() => window.__springs.S().standard.c === 27.5 && document.getElementById('c_standard_v').textContent === '27.5' && /过冲 4\.9%/.test(document.getElementById('o_standard').textContent)), await page.evaluate(() => document.getElementById('o_standard').textContent));
    ok('springs: 零控制台报错', errors.length === 0, errors.join(' | '));
    ok('springs: 零网络请求', requests.length === 0, requests.join(' | '));
    await ctx.close();
  }
  { // 减少动效
    const { ctx, page, errors } = await open(browser, 'springs.html', '?rm=1');
    await page.locator('#btnSp').click(); await page.locator('#moSp').click(); await sleep(300);
    ok('减少动效:弹窗无缩放', await page.evaluate(() => getComputedStyle(document.getElementById('moCard')).transform === 'none'));
    await shot(page, 'springs-reduced-motion');
    ok('springs 减少动效:无报错', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }
  { // 桌面:机身 390x844 + 旁边的抽屉
    for (const f of ['wallet', 'springs']) {
      const { ctx, page } = await open(browser, f + '.html', f === 'wallet' ? '?n=5&nudge=0' : '', { viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 });
      await shot(page, f + '-desktop');
      const r = await page.evaluate(() => { const a = document.getElementById('frame').getBoundingClientRect(), d = document.getElementById('drawer').getBoundingClientRect(); return { w: a.width, h: a.height, outside: d.left >= a.right }; });
      ok(f + ' 桌面:390x844 机身,抽屉在机身外', r.w === 390 && r.h === 844 && r.outside, JSON.stringify(r));
      await ctx.close();
    }
  }

  await browser.close();
  for (const r of results) console.log(r[0], r[1], r[2] ? '— ' + r[2] : '');
  console.log(results.filter((r) => r[0] === 'FAIL').length ? 'FAILED' : 'ALL PASS');
})().catch((e) => { console.error(e); process.exit(1); });
