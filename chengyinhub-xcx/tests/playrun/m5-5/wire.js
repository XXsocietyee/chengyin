#!/usr/bin/env node
'use strict';
// 接线自测：在无头浏览器里给 index.js 套一层假的 Component / wx，用真的触摸事件走完一道题。不是微信真机。
// node chengyinhub-xcx/tests/playrun/m5-5/wire.js
const path = require('node:path');
const os = require('node:os');
const fs = require('node:fs');
const A = require('node:assert/strict');
const { chromium } = require('playwright');
const { bundle } = require('../../../scripts/dice-shot/bundle.js');

const ROOT = path.resolve(__dirname, '../../..');
const shim = () => {
  window.OUT = [];
  window.wx = { canvasToTempFilePath(o) { o.canvas.toBlob((b) => (b ? o.success({ tempFilePath: `tmp-${b.size}` }) : o.fail())); } };
  window.Component = (def) => {
    window.mount = (props) => {
      const me = Object.assign(Object.create(def.methods), { data: JSON.parse(JSON.stringify(def.data)), properties: Object.fromEntries(Object.entries(def.properties).map(([k, v]) => [k, v.value])) });
      const root = document.createElement('div'); root.style.cssText = 'position:absolute;left:0;top:0;width:390px;height:844px'; document.body.append(root);
      let cv = null; let made = '';
      const draw = () => { const b = me.data.box; const key = b ? `${me.data.flat}${b.y}` : ''; if (key === made) return; made = key; root.innerHTML = ''; cv = null; if (!b) return; cv = document.createElement('canvas'); if (window.NOGL && !me.data.flat) cv.getContext = () => null; cv.style.cssText = `position:absolute;left:0;top:${b.y}px;width:${b.w}px;height:${b.h}px`; root.append(cv); };
      me.setData = (d, fn) => { Object.assign(me.data, d); draw(); if (fn) setTimeout(fn, 0); };
      me.selectComponent = () => null;
      me.triggerEvent = (n, d) => { window.OUT.push([n, d]); };
      me.createSelectorQuery = () => { let f = null; const q = { select: () => q, fields() { f = () => [cv && { node: cv, width: 390, height: 1 }]; return q; }, boundingClientRect(fn) { f = () => fn({ left: 0, top: 0 }); return q; }, exec(fn) { setTimeout(() => { const r = f(); if (fn) fn(r); }, 0); } }; return q; };
      me.set = (d) => { Object.assign(me.properties, d); Object.entries(def.observers).forEach(([k, fn]) => { const ks = k.split(',').map((x) => x.trim()); if (ks.some((x) => x in d)) fn.apply(me, ks.map((x) => me.properties[x])); }); };
      me.off = () => def.lifetimes.detached.call(me);
      Object.assign(me.properties, props); def.lifetimes.attached.call(me); window.ME = me; return me;
    };
  };
};

async function run(browser, html, noGl) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`file://${html}`);
  const out = await page.evaluate(async (no) => {
    window.NOGL = no;
    const nap = (ms) => new Promise((r) => setTimeout(r, ms));
    const until = async (f) => { for (let i = 0; i < 400; i += 1) { if (f()) return; await nap(25); } throw new Error(`没等到 ${f}`); };
    // 页面按路径更新时数组会变成 {0:…}，这里故意这样给
    const data = { kind: 'sorting', q: 'q', step: true, bins: { 0: { id: 'a', label: '左' }, 1: { id: 'b', label: '右' } }, items: { 0: { id: 'x', label: '东西一' }, 1: { id: 'y', label: '东西二' } }, done: { placement: {} } };
    const me = window.mount({ show: true, look: 'paper', pal: 'default', reduced: true, data, phase: 'play', receipt: { seq: 0, fail: 0 }, area: { w: 390, h: 844, top: 206, bottom: 828, dpr: 3 } });
    await until(() => me._e && me.data.hits.length === 3);
    const G = () => me._e.model.G;
    const touch = (id, x, y) => ({ identifier: id, clientX: x, clientY: y });
    const go = async (P) => { me.onDown({ touches: [touch(7, ...P[0])], changedTouches: [touch(7, ...P[0])] }); for (let i = 1; i < P.length; i += 1) for (let k = 1; k <= 12; k += 1) { me.onMove({ touches: [touch(7, P[i - 1][0] + (P[i][0] - P[i - 1][0]) * k / 12, P[i - 1][1] + (P[i][1] - P[i - 1][1]) * k / 12)] }); if (k % 4 === 0) await nap(4); } me.onUp({ changedTouches: [touch(7, ...P[P.length - 1])] }); };
    const R = G().L.rows;
    await go([[195, G().tip[1]], [320, R[0].y0 - 9], [320, R[0].y1 + 6], [70, R[1].y0 - 9], [70, R[1].y1 + 40]]);
    await until(() => G().ph === 'pull');
    // 读屏代点：只有按下和点按，没有松手。换过去再换回来，不能卡在按着
    const tap = (i) => { me.onDown({ touches: [touch(undefined, 195, 330)], changedTouches: [touch(undefined, 195, 330)] }); me.onTap({ currentTarget: { dataset: { i } } }); };
    tap(1); const other = G().L.rows[1].side; tap(1); if (other !== 1 || G().L.rows[1].side !== -1 || G().dn) throw new Error('点按卡住了');
    window.OUT = window.OUT.filter((x) => x[0] !== 'busy');
    me.demo(); await nap(80);
    await go([[210, 260], [330, 260]]);
    me.set({ phase: 'judging' });
    const answer = window.OUT.filter((x) => x[0] === 'answer').map((x) => x[1]);
    me.set({ receipt: { seq: 1, fail: 0, ok: true, all: true, wrong: null }, phase: 'right' });
    await until(() => window.OUT.some((x) => x[0] === 'settle'));
    const names = [...new Set(window.OUT.map((x) => x[0]))];
    const settle = window.OUT.filter((x) => x[0] === 'settle');
    const busy = window.OUT.filter((x) => x[0] === 'busy').map((x) => x[1].on);
    const cv = me._e.canvas; const size = [cv.width, cv.height];
    me.set({ look: 'cyber' }); await nap(60);
    me.off(); const freed = [cv.width, cv.height, me._e]; await nap(60);
    return { answer, names, settle, busy, size, freed, flat: me.data.flat };
  }, noGl);
  A.deepEqual(errors, []);
  A.deepEqual(out.answer, [{ answer: { bin: 'a', rows: ['x', 'y'], in: ['x'] } }]);
  A.equal(out.settle.length, 1); A.equal(out.settle[0][1].seq, 1); A.match(out.settle[0][1].image, /^tmp-\d{4,}/); A.ok(out.settle[0][1].at.w > 300); A.ok(out.settle[0][1].box.bottom > 206);
  A.deepEqual(out.busy, [true, false]);
  A.ok(out.size[0] <= 1365 && out.size[1] <= 1365);
  A.deepEqual(out.freed, [1, 1, null]);
  A.equal(out.flat, noGl);
  await page.close();
  console.log(`ok ${noGl ? '拿不到 webgl，退成二维' : 'webgl'}：画布 ${out.size}，事件 ${out.names.join(' ')}，成品图 ${out.settle[0][1].image}`);
}

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'm5-5-')); const html = path.join(dir, 'a.html');
  fs.writeFileSync(html, `<!doctype html><meta charset=utf-8><body style="margin:0"><script>(${shim})()</script><script>${bundle(path.join(ROOT, 'pages/playrun/components/q-sorting/index.js'), 'IDX')}</script>`);
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try { await run(browser, html, false); await run(browser, html, true); } finally { await browser.close(); fs.rmSync(dir, { recursive: true, force: true }); }
})().catch((e) => { console.error(e); process.exitCode = 1; });
