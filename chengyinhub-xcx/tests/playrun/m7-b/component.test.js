/* 在无头浏览器里跑组件真代码：点、滑、换主题、减弱动态。装不了浏览器就跳过，不算过 */
const test = require('node:test');
const assert = require('node:assert/strict');
let ok = true;
try { require.resolve('playwright'); require('playwright'); } catch (_) { ok = false; }
const { open } = require('./browser.js');

async function put(b, name, state, extra, gap) {
  await b.page.evaluate(([n, s, x, g]) => {
    if (window.M) window.M.kill();
    const P = document.getElementById('page');
    P.className = 'play look--' + ((x && x.look) || 'stardust');
    P.innerHTML = '<div style="height:' + g + 'px"></div><div id="h"></div>';
    scrollTo(0, 0);
    const d = window.load('pages/playrun/components/' + n + '/demo.js').states[s];
    window.M = window.mount(n, document.getElementById('h'), Object.assign({}, d, x));
  }, [name, state, extra || {}, gap || 0]);
  await b.page.waitForTimeout(250);
}
const names = (b) => b.page.evaluate(() => window.M.events.filter((e) => typeof e === 'string'));
const data = (b, x) => b.page.evaluate((q) => window.M.set({ data: Object.assign({}, window.M.c.data.data, q) }), x);
const bottom = async (b) => { await b.page.evaluate(() => scrollTo(0, 1e6)); await b.page.waitForTimeout(450); };

test('组件', { skip: !ok && '没有浏览器' }, async (t) => {
  const b = await open({});
  b.page.setDefaultTimeout(5000);
  t.after(() => b.browser.close());

  await t.test('支线：连点只发一次；opening 时点不动；失败改回 idle 能再点', async () => {
    await put(b, 'story-side', 'idle');
    await b.page.evaluate(() => { for (let i = 0; i < 6; i++) document.querySelector('.sd__go').click(); });
    assert.deepEqual(await names(b), ['feel:press', 'act:open-question']);
    assert.deepEqual(await b.page.evaluate(() => window.M.events[3]), { type: 'open-question', payload: { where: 'side' } });
    await data(b, { state: 'opening' });
    await b.page.click('.sd__go', { force: true }); assert.equal((await names(b)).length, 2);
    await data(b, { state: 'idle' });
    await b.page.click('.sd__go'); assert.equal((await names(b)).length, 4);
  });
  await t.test('支线做完：入口换成回声，后面接 gift，done 报一次', async () => {
    await put(b, 'story-side', 'idle');
    await data(b, { state: 'done', said: [{ text: '在墨点旁边写上「阿蓬」', after: ['它把纸条看了三遍。'] }] });
    await b.page.waitForTimeout(500);
    const r = await b.page.evaluate(() => ({ go: !!document.querySelector('.sd__go'), ink: document.querySelectorAll('.ec__img').length, cv: document.querySelectorAll('canvas').length, last: document.querySelector('#h .sd').lastElementChild.textContent }));
    assert.deepEqual(r, { go: false, ink: 1, cv: 0, last: '你在登记簿上添了一行：阿蓬，已领走。' });
    assert.deepEqual(await names(b), ['feel:cheer', 'done']);
  });
  await t.test('支线不是剧情选择，或者只有字没有题：也能收住', async () => {
    await put(b, 'story-side', 'idle'); await data(b, { state: 'done', answer: '渡口' }); await b.page.waitForTimeout(200);
    assert.equal(await b.page.evaluate(() => document.querySelector('.ec__a').textContent), '渡口'); assert.deepEqual(await names(b), ['feel:cheer', 'done']);
    await put(b, 'story-side', 'idle'); await data(b, { state: 'done' }); await b.page.waitForTimeout(200);
    assert.equal(await b.page.evaluate(() => document.querySelectorAll('.ec').length), 0); assert.deepEqual(await names(b), ['feel:cheer', 'done']);
  });
  for (const kind of ['next', 'fin']) {
    await t.test('滑到底停稳发一次 next，离开再回来才有第二次：' + kind, async () => {
      await put(b, 'story-side', kind, {}, 900);
      assert.deepEqual(await names(b), []);
      await b.page.evaluate((k) => scrollTo(0, k === 'fin' ? 120 : 500), kind); await b.page.waitForTimeout(300);
      assert.deepEqual(await names(b), [], '还没到底就走了');
      await bottom(b); await b.page.waitForTimeout(1500);
      assert.deepEqual(await names(b), ['feel:press', 'act:next']);
      assert.equal(await b.page.evaluate(() => getComputedStyle(document.querySelector('.sd__next')).opacity), '1');
      const p = await b.page.evaluate(() => window.M.events[3].payload);
      assert.ok(p.kind === kind && p.from.y > 60 && p.from.y < 800 && p.from.fs > 10, JSON.stringify(p));
      await b.page.evaluate(() => scrollTo(0, 0)); await b.page.waitForTimeout(200); await bottom(b);
      assert.equal((await names(b)).length, 4);
    });
  }
  await t.test('最后一章的尽头不在这里：给了 end 也不画、不发', async () => {
    await put(b, 'story-side', 'next', {}, 900); await data(b, { way: { kind: 'end', k: '', title: '结局' } }); await bottom(b); await b.page.waitForTimeout(300);
    assert.equal(await b.page.evaluate(() => document.querySelectorAll('.sd__way, .sd__next, .sd image, .sd img').length), 0);
    assert.deepEqual(await names(b), []);
  });
  await t.test('下一章也能直接点；点了不会又自动发', async () => {
    await put(b, 'story-side', 'next', {}, 900);
    await b.page.evaluate(() => { const e = document.querySelector('.sd__next'); e.click(); e.click(); scrollTo(0, 1e6); });
    await b.page.waitForTimeout(700);
    assert.deepEqual(await names(b), ['feel:press', 'act:next']);
  });
  await t.test('弹层开着（hold）不走，关了再走；一打开就在底部不走', async () => {
    await put(b, 'story-side', 'next', {}, 900);
    const way = { kind: 'next', k: '', title: '簿子上的名字' };
    await data(b, { way: Object.assign({ hold: true }, way) }); await bottom(b); await b.page.waitForTimeout(300);
    assert.deepEqual(await names(b), []);
    await data(b, { way }); await b.page.waitForTimeout(400);
    assert.deepEqual(await names(b), ['feel:press', 'act:next']);
    await put(b, 'story-side', 'next', {}, 0); await b.page.waitForTimeout(500);
    assert.deepEqual(await names(b), []);
  });
  await t.test('减弱动态：直接是最后的样子，事件一个不少', async () => {
    await put(b, 'story-side', 'fresh', { reduced: true });
    assert.equal(await b.page.evaluate(() => getComputedStyle(document.querySelector('.sd__go')).opacity), '1');
    await put(b, 'story-side', 'next', { reduced: true }, 900);
    assert.equal(await b.page.evaluate(() => document.querySelector('.sd__next').style.opacity), '1');
    await bottom(b);
    assert.deepEqual(await names(b), ['feel:press', 'act:next']);
    await put(b, 'story-echo', 'said', { reduced: true }); await b.page.waitForTimeout(300);
    assert.deepEqual(await names(b), ['done']);
  });
  await t.test('回声：画一次存成图，不留画布；换主题重画一次，换回来不再画', async () => {
    const made = () => b.page.evaluate(() => window.shotsMade || 0);
    const n0 = await made();
    await put(b, 'story-echo', 'two', { look: 'paper' }); await b.page.waitForTimeout(400);
    assert.equal(await made(), n0 + 3); // 两句字、一个圆记号
    assert.equal(await b.page.evaluate(() => document.querySelectorAll('canvas').length), 0);
    const src = await b.page.evaluate(() => document.querySelector('.ec__img').src);
    await b.page.evaluate(() => window.M.set({ look: 'cyber' })); await b.page.waitForTimeout(500);
    assert.equal(await made(), n0 + 6);
    await b.page.evaluate(() => window.M.set({ look: 'paper' })); await b.page.waitForTimeout(300);
    assert.equal(await made(), n0 + 6);
    assert.equal(await b.page.evaluate(() => document.querySelector('.ec__img').src), src);
    assert.deepEqual(await names(b), ['done']);
  });
  await t.test('回声：图丢了先显示普通文字，再补画一次', async () => {
    await put(b, 'story-echo', 'one', {}); await b.page.waitForTimeout(300);
    const n = await b.page.evaluate(() => window.shotsMade);
    assert.equal(await b.page.evaluate(() => { document.querySelector('.ec__img').dispatchEvent(new Event('error')); return document.querySelector('.ec__plain').textContent; }), '等');
    await b.page.waitForTimeout(400);
    assert.equal(await b.page.evaluate(() => window.shotsMade), n + 1);
    assert.equal(await b.page.evaluate(() => document.querySelectorAll('.ec__img').length), 1);
  });
  await t.test('读屏：每句手写字都有名字；能点的都不小于 44', async () => {
    await put(b, 'story-echo', 'two', {});
    assert.deepEqual(await b.page.evaluate(() => [...document.querySelectorAll('.ec__ink')].map((e) => e.getAttribute('aria-label'))), ['你写的：蹲下来，问它想不想留下', '你写的：在墨点旁边写上「阿蓬」']);
    for (const s of ['idle', 'next', 'fin']) {
      await put(b, 'story-side', s, {});
      const h = await b.page.evaluate(() => [...document.querySelectorAll('[role=button]')].map((e) => [e.offsetHeight, e.offsetWidth, e.getAttribute('aria-label')]));
      assert.ok(h.length === 1 && h[0][0] >= 44 && h[0][1] >= 44 && h[0][2], s + JSON.stringify(h));
    }
  });
  await t.test('圆记号：缺口和外圈跟着数走，没给就是素圆；同一个样子全页只画一次，丢了补画', async () => {
    const put1 = async (x) => { await put(b, 'story-echo', 'empty'); await data(b, x); await b.page.waitForTimeout(150); return b.page.evaluate(() => document.querySelector('.ec__face').src); };
    const plain = await put1({}), bit = await put1({ misses: 3, clean: false }), full = await put1({ misses: 0, clean: true });
    assert.ok(new Set([plain, bit, full]).size === 3);
    assert.equal(await put1({ misses: '3', clean: 'yes' }), plain);
    const n = await b.page.evaluate(() => window.shotsMade);
    assert.equal(await put1({ misses: 3, clean: false }), bit);
    assert.equal(await b.page.evaluate(() => window.shotsMade), n);
    const r = await b.page.evaluate(() => { const q = (s) => document.querySelector(s).getBoundingClientRect(), m = q('.ec__face'), w = q('.ec__w'); return [m.left + m.width / 2 - w.left, m.top + m.height / 2 - w.top, m.width]; });
    assert.ok(Math.abs(r[0] + 14) < 1 && Math.abs(r[1] - 15.9) < 1.2 && Math.abs(r[2] - 14.85) < 0.2, JSON.stringify(r)); // 网页量出来的位置和大小
    await b.page.evaluate(() => document.querySelector('.ec__face').dispatchEvent(new Event('error'))); await b.page.waitForTimeout(150);
    assert.equal(await b.page.evaluate(() => window.shotsMade), n + 1);
    assert.deepEqual(await names(b), ['done']);
  });
  await t.test('第一行三种都一样：圆点、站名、「已完成」；图、写的那句、回答在下面一行，和站名左对齐', async () => {
    for (const look of ['stardust', 'paper', 'survival', 'cyber']) { const seen = []; for (const [k, sel] of [['image', '.ec__pic'], ['said', '.ec__ink'], ['text', '.ec__a']]) {
      await put(b, 'story-echo', k, { look });
      const r = await b.page.evaluate((s) => { const q = (x) => document.querySelector(x).getBoundingClientRect(), n = q('.ec__n'), d = q('.ec__k'), m = q('.ec__m'), c = q(s), w = q('.ec__w'); return { mid: [m, n, d].map((x) => Math.round((x.top + x.bottom) / 2 - w.top)), order: m.right <= n.left && n.right <= d.left, under: (document.querySelector('.ec__img') ? q('.ec__img').top + 18 : c.top) - Math.max(n.bottom, d.bottom), left: c.left - n.left, right: w.right - c.right, h: c.height, all: Math.round(d.bottom - w.top) }; }, sel);
      assert.ok(r.order && r.under >= -1 && Math.abs(r.left) < 1 && Math.max(...r.mid) - Math.min(...r.mid) <= 1, look + k + JSON.stringify(r)); if (k === 'image') assert.ok(Math.abs(r.right) < 1 && r.h <= 200, JSON.stringify(r)); seen.push(r.all);
    } assert.equal(new Set(seen).size, 1, '三种第一行不一样高'); }
  });
  await t.test('站名太长：省略号，「已完成」还在这一行里、整个看得见', async () => {
    await put(b, 'story-echo', 'text', {}); await data(b, { station: '一个长得一行怎么也放不下的站名，后面还有好多字要写出来' }); await b.page.waitForTimeout(100);
    const r = await b.page.evaluate(() => { const n = document.querySelector('.ec__n'), k = document.querySelector('.ec__k').getBoundingClientRect(), w = document.querySelector('.ec__w').getBoundingClientRect(); return { cut: n.scrollWidth > n.clientWidth, in: k.right <= w.right + 0.5, wide: k.width, one: n.getBoundingClientRect().height < 36 }; });
    assert.ok(r.cut && r.in && r.wide > 30 && r.one, JSON.stringify(r));
  });
  await t.test('章底那一行：位置照网页', async () => {
    await put(b, 'story-side', 'fin', { reduced: true }, 900); await bottom(b);
    const r = await b.page.evaluate(() => { const e = document.querySelector('.sd__title'), q = e.getBoundingClientRect(), c = getComputedStyle(e); return { mid: q.top + q.height / 2, x: q.left + q.width / 2, fs: c.fontSize, fw: c.fontWeight, lh: c.lineHeight }; });
    const M = require('../../../pages/playrun/components/story-ending/model.js'), l = M.takeRow('收下最后一张签', M.dims({ W: 390, H: 844 }).inner);
    assert.ok(Math.abs(r.mid - 630) < 1.5 && Math.abs(r.x - 195) < 1, JSON.stringify(r)); // 网页四套主题停稳后量出来都是 630
    assert.deepEqual([r.fs, r.fw, r.lh], [l.fs + 'px', '700', l.lh + 'px']);
    await put(b, 'story-side', 'fin', { look: 'paper' });
    assert.ok(!/WenKai|Kaiti/.test(await b.page.evaluate(() => getComputedStyle(document.querySelector('.sd__title')).fontFamily)), '网页那一行不用楷体');
  });
  await t.test('对比度：四主题五配色，「已完成」、答案、正文、「第 N 章」都不低于 4.5', async () => {
    const low = await b.page.evaluate(async () => {
      const K = window.load('pages/playrun/skins/index.js'), out = [], P = document.getElementById('page');
      const nums = (c) => c.match(/[\d.]+/g).map(Number), hex = (v) => '#' + v.map((n) => Math.round(n).toString(16).padStart(2, '0')).join('');
      for (const look of ['stardust', 'paper', 'survival', 'cyber']) for (const pal of ['default', 'red', 'yellow', 'blue', 'white']) for (const [name, st, sel] of [['story-echo', 'text', '.ec__k,.ec__a'], ['story-echo', 'said', '.ec__k,.ec__p'], ['story-side', 'next', '.sd__k,.sd__title']]) {
        window.M.kill(); P.className = 'play look-dice look--' + look + ' look-palette--' + pal; P.innerHTML = '<div id="h"></div>';
        window.M = window.mount(name, document.getElementById('h'), Object.assign({}, window.load('pages/playrun/components/' + name + '/demo.js').states[st], { look, pal })); await new Promise((f) => setTimeout(f, 20));
        const bg = nums(getComputedStyle(P).backgroundColor).slice(0, 3);
        document.querySelectorAll(sel).forEach((e) => { const c = nums(getComputedStyle(e).color), a = c[3] == null ? 1 : c[3]; out.push([look + '/' + pal + ' ' + e.className, +K.contrast(hex(c.slice(0, 3).map((v, i) => v * a + bg[i] * (1 - a))), hex(bg)).toFixed(2)]); });
      }
      return out.sort((x, y) => x[1] - y[1]);
    });
    assert.equal(low.length, 120);
    t.diagnostic('最低五处：' + low.slice(0, 5).map((x) => x.join(' ')).join('；'));
    assert.ok(low[0][1] >= 4.5, JSON.stringify(low.slice(0, 5)));
  });
  await t.test('320 宽：最长的一句也不出界', async () => {
    const q = await open({ w: 320, h: 640 });
    try {
      for (const s of ['long', 'english']) {
        await put(q, 'story-echo', s, {}); await q.page.waitForTimeout(400);
        assert.ok(await q.page.evaluate(() => document.documentElement.scrollWidth <= 320 && document.querySelector('.ec__img').getBoundingClientRect().right <= 320), s);
      }
      assert.deepEqual(q.errors, []);
    } finally { await q.browser.close(); }
  });
  assert.deepEqual(b.errors, []);
});
