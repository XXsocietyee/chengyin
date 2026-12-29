'use strict';
// 看不见的层不许吃掉点击：题开着、提示开着、答错、补心、没交上、答对，屏上每个能按的正中间按下去，拿到的都是它自己。
// 外面套真的 run-stage（掉心那层、恢复球、宠物都在），真的浏览器里 elementFromPoint。剧情没有对错，只套外壳。
const test = require('node:test'), A = require('node:assert');
const { launch } = require('../../../scripts/dice-shot/browser.js'), { page } = require('./page.js'), { ONE } = require('./hands.js');

const look = async (q, name, must) => {
  const r = await q.p.evaluate(() => { const b = LIVE.blocked(document.getElementById('phone')); return Object.assign(b, { text: [...document.querySelectorAll('[aria-label],.qs__go,.qs__hint,.qs__retry')].map((e) => (e.getAttribute('aria-label') || e.textContent).trim()) }); });
  A.deepStrictEqual(r.out, [], `${name} 被挡住`); A.ok(r.n >= 2, `${name} 只有 ${r.n} 个能按的`); must.forEach((t) => A.ok(r.text.includes(t), `${name} 没有「${t}」`));
};
const until = (q, f, ms) => q.p.waitForFunction(f, null, { timeout: ms || 12000 });
async function send(q, name) {
  const submitted = await q.p.evaluate((n) => LIVE.send(P, n), name);
  A.ok(submitted, name + ' 没交出去');
}
const kid = '(() => { const k = P.kid(), v = P.s._m.view(); return v.ph === "play" && k && !!(k.m || k.scene || k.r || k.play || k.game || k._e); })()';

test('六种时候，屏上每个能按的都按得到自己', { concurrency: 4 }, async (t) => {
  const b = await launch(), jobs = process.env.KIND ? process.env.KIND.split(',') : Object.keys(ONE);
  const one = async (name) => {
    const story = name === 'story', open = (hp) => page(b, { name, look: ONE[name], stage: !story, more: story ? undefined : null, hp });
    let q = await open(5); await until(q, kid); await q.p.waitForTimeout(2600); await look(q, `${name} 题开着`, ['返回', '提示']);
    if (!story) { await q.p.evaluate(() => P.stage.tell('question-update', { hints: ['看看纸上的线。'] })); await until(q, () => !!P.s.data.st.msg); await q.p.waitForTimeout(300); await look(q, `${name} 提示开着`, ['返回', '提示']); }
    await send(q, name); await q.p.waitForTimeout(1000); await look(q, `${name} 在等`, ['返回']);
    if (!story) { await q.p.evaluate(() => P.judge()); await until(q, () => P.s._m.view().ph === 'play'); await q.p.waitForTimeout(500);
      await until(q, () => [...document.querySelectorAll('.qs__k')].every((e) => !e.style.transform.includes('translate(') && !e.getAnimations().length));   // 选字：放错的字块飞回字盘时正经过空上，电脑忙时半秒还没飞完
      await look(q, `${name} 答错`, ['返回', '提示']); }
    await q.p.evaluate(async (n) => { P.s._m.answer({ index: 0, picks: { 0: '渡', 1: '头' }, order: ['a2', 'a1', 'a3', 'a4'], pairs: [['l1', 'r2']], bin: 'b1', rows: ['i1', 'i2', 'i3', 'i4'], in: ['i2'] }); P.s._flush(); void n; const m = P.s._m, now = P.s._clk.now; m.tick(now() + 8100); P.s._flush(); }, name);
    if (await q.p.evaluate(() => P.s._m.view().ph === 'off')) await look(q, `${name} 没交上`, ['返回', '再交一次']); else A.fail(`${name} 没到「没交上」`);
    await q.close(); if (story) return;

    q = await open(1); await until(q, kid); await q.p.waitForTimeout(1500); await send(q, name); await q.p.evaluate(() => P.judge());
    await until(q, () => !!document.querySelector('.rb--on')); await q.p.waitForTimeout(600); await look(q, `${name} 补心`, []); await q.close();

    q = await open(5); await until(q, kid); await q.p.waitForTimeout(800);
    await q.p.evaluate((n) => { const k = LIVE.KITS[n], v = k.right || (n === 'match' ? { pairs: k.answer } : { placement: k.answer.placement }); P.s._m.answer(v); P.s._flush(); }, name);
    if (name !== 'match' && name !== 'sorting') { await q.p.evaluate(() => P.judge()); await q.p.evaluate(() => P.settle({ image: '', at: null })); await q.p.waitForTimeout(1600); await look(q, `${name} 答对`, ['继续']); }
    await q.close();
  };
  try { await Promise.all([0, 1, 2, 3].map(async () => { while (jobs.length) { const n = jobs.shift(); await t.test(n, () => one(n)); } }));
    // 反过来：盖一层透明的，要认得出来
    const q = await page(b, { name: 'choice', look: 'paper' }); await until(q, kid); await until(q, () => { const h = document.querySelector('.qs__hint'); return h && Number(getComputedStyle(h).opacity) > 0.99; });   // 「提示」题出来后约 0.3 秒才淡进来，没显出来的不算能按的
    const bad = await q.p.evaluate(() => { const d = document.createElement('div'); d.style.cssText = 'position:absolute;inset:0;z-index:99'; document.querySelector('.qs').appendChild(d); return LIVE.blocked(document.getElementById('phone')).out.map((x) => x[0]); }); A.ok(bad.includes('返回') && bad.includes('提示'), `盖住了只认出：${bad.join('、')}`); await q.close();
  } finally { await b.close(); }
});
