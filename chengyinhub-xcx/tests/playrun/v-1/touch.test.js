'use strict';
// node chengyinhub-xcx/tests/playrun/v-1/touch.test.js —— 真外壳 + 真题组件，在无头浏览器里用手指点、抽、圈、划，按外壳的按钮交，一直走到「继续」。
const fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
const { buildPage } = require('../../../scripts/dice-shot/page.js');
const PIC = 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="300" height="400"><rect width="300" height="400" fill="%23657"/></svg>';
const HAND = () => {
  const G = WebGLRenderingContext.prototype, draw = G.drawArrays; G.drawArrays = function (...a) { if (this.getParameter(this.FRAMEBUFFER_BINDING)) draw.apply(this, a); };   // 这里不看画面，不画更快
  window.FEEL = []; const fire = (el, t, p) => { const x = new Touch({ identifier: 1, target: el, clientX: p[0], clientY: p[1] }); el.dispatchEvent(new TouchEvent(t, { bubbles: true, cancelable: true, touches: t === 'touchend' ? [] : [x], changedTouches: [x] })); };
  window.STROKE = async (P) => { const el = document.elementFromPoint(P[0][0], P[0][1]); fire(el, 'touchstart', P[0]); for (const p of P.slice(1)) { fire(el, 'touchmove', p); await SHOT.to(SHOT.t + 16); } fire(el, 'touchend', P[P.length - 1]); await SHOT.to(SHOT.t + 400); };
  window.GO = () => { const e = [...document.querySelectorAll('.qs__go')].find((x) => x.classList.contains('is-now')); return e ? e.textContent.trim() : ''; };
  window.PRESS = async () => { const e = document.querySelector('.qs__go.is-now'), r = e.getBoundingClientRect(), hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); if (hit !== e && !e.contains(hit)) throw new Error('按钮被盖住了：' + hit.className); hit.click(); await SHOT.to(SHOT.t + 300); };
};
const CASES = [
  ['multi', 'paper', (k) => { const R = k.m.g.rows, y = (i) => R[i].y + R[i].H / 2; return [[[150, y(0)], [170, y(0)], [215, y(0)]], [[150, y(2)]], [[150, y(1)]], [[150, y(1)]]]; }],
  ['multi', 'cyber', (k) => { const R = k.m.g.rows, y = (i) => R[i].y + R[i].H / 2; return [[[150, y(2)]], [[150, y(0)]]]; }],
  ['multi', 'stardust', (k) => { const g = k.scene.g; return [0, 2].map((i) => [g.pos(g.o[i]).slice(0, 2).map((v) => v * innerWidth / 390)]); }],
  ['multi', 'survival', (k) => { const g = k.scene.g; return [2, 1, 1, 0].map((i) => [g.pos(g.o[i]).slice(0, 2).map((v) => v * innerWidth / 390)]); }],
  ['pics', 'cyber', (k) => [1, 2].map((i) => { const r = k.r.m.g.R[i], P = []; for (let a = 0; a <= 44; a += 1) { const t = a / 40 * Math.PI * 2 - 1; P.push([r.x + Math.cos(t) * (r.w + 10), k.top + r.y + Math.sin(t) * (r.h + 10)]); } return P; })],
  ['table', 'survival', (k) => { const L = k.L, y = (i) => L.body + L.rows[i].y + L.rows[i].h / 2; return [[[60, y(0)], [120, y(0)], [260, y(0)]], [[80, y(1)]], [[80, y(3)]]]; }],
];
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), html = path.join(os.tmpdir(), `v1t-${process.pid}.html`), built = buildPage(__dirname); fs.writeFileSync(html, (built.html || built).replace(/https:\/\/sample\.test\//g, 'https://sample.test/'));
  const V = require('./kits.js'); let n = 0;
  for (const [name, look, plan] of CASES) for (const [w, h] of name === 'table' || look === 'paper' || look === 'stardust' ? [[390, 844], [320, 568]] : [[390, 844]]) {
    const p = await b.newPage({ viewport: { width: w, height: h } }), errs = []; p.on('pageerror', (e) => errs.push(e.stack));
    await p.route(/^https?:/, (r) => (/sample\.test/.test(r.request().url()) ? r.fulfill({ body: decodeURIComponent(PIC.split('utf8,')[1]), contentType: 'image/svg+xml', headers: { 'access-control-allow-origin': '*' } }) : r.abort()));
    await p.goto('file://' + html); await p.evaluate(HAND);
    const run = (f, ...a) => p.evaluate(f, ...a), acts = () => run(() => SHOT.live.acts.map((x) => x.payload)), wait = (ms) => run(async (m) => { await SHOT.to(SHOT.t + m); }, ms);
    await run((o) => SHOT.open(o), { scene: `${name}-open`, look, pal: 'default', w, h }); await wait(3200); assert.strictEqual(await run(() => GO()), '', '还没选就有按钮');
    const go = async () => { for (const P of await run(`(${plan})(SHOT.live.kid())`)) await run((q) => STROKE(q), P); };
    const want = name === 'table' ? { mode: 'pick', index: 3, optionId: 'r4' } : { mode: 'pick', optionIds: V.KITS[name].key }, word = name === 'table' ? '确认' : '提交';
    await go(); assert.strictEqual(await run(() => GO()), word); assert.strictEqual((await acts()).length, 0, '没按就交了');
    await run(() => PRESS()); assert.deepStrictEqual((await acts())[0], { type: 'qa', action: 'submit', detail: want });
    // 交出去了：按钮留着、停在按下的样子，等在它身上；再按不多交
    assert.deepStrictEqual(await run(() => [GO(), document.querySelector('.qs__go').classList.contains('is-wait')]), [word, true]); await run(() => PRESS()); assert.strictEqual((await acts()).length, 1);
    await run(() => SHOT.live.fail()); await wait(400); assert.strictEqual(await run(() => GO()), '重试'); assert.strictEqual(await run(() => document.querySelectorAll('.qs__retry').length), 0);
    await run(() => PRESS()); assert.deepStrictEqual((await acts())[1], (await acts())[0]);
    // 服务器说错（和真的答案无关，只看回来以后怎么走），再选对
    await run(() => { const P = SHOT.live, k = P.kit; P.set(Object.assign({}, k, { version: k.version + 1, attempts: k.attempts + 1, lastOptionIds: ['o1'], lastOptionId: 'r2', lastRule: 2, feedback: '再看看。' })); }); await wait(4200);
    assert.strictEqual(await run(() => SHOT.live.s.data.phase), 'play'); assert.strictEqual(await run(() => GO()), '');
    if (name === 'table') await run(() => { const k = SHOT.live.kid(); k.m.choose(3); k.kick(); }); else await go();
    await wait(300); await run(() => PRESS()); assert.deepStrictEqual((await acts())[2].detail, want); await run(() => SHOT.live.judge()); await wait(7000);
    const end = await run(() => { const v = SHOT.live.s._m.view(); return [v.ph, !!v.at, SHOT.live.s.data.st.ready]; }); assert.deepStrictEqual(end, ['read', true, true]);
    await run(() => document.querySelector('.qs__go.is-in').click()); await wait(900); assert.strictEqual(await run(() => SHOT.live.done.first), false); assert.deepStrictEqual(errs, []);
    await p.close(); n += 1; console.log(`✓ ${name} ${look} ${w}×${h}：点、交、断网重试、错了重选、收场`);
  }
  await b.close(); fs.unlinkSync(html); console.log(`${n} 项全过`);
})().catch((e) => { console.error(e); process.exit(1); });
