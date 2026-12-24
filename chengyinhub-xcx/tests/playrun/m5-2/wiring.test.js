'use strict';
// 接线：index.js 在真浏览器里走完「错 → 断网 → 对」，用真的合同和判题器。要 playwright。约 25 秒。
const assert = require('node:assert');
const path = require('node:path');
const { bundle } = require('../../../scripts/dice-shot/bundle.js');
const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch(process.env.JITLESS ? { args: ['--js-flags=--jitless'] } : {});
  const p = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  await p.setContent('<body></body>');
  await p.addScriptTag({ content: bundle(path.join(__dirname, 'wiring-page.js'), 'X') });
  const out = await p.evaluate(async (look) => {
    const { make, C, F } = window.PAGE;
    const sleep = (ms) => new Promise((r) => { setTimeout(r, ms); });
    const until = async (f, ms) => { const t = Date.now(); while (!f()) { if (Date.now() - t > ms) throw new Error(`等不到：${f}`); await sleep(20); } };
    const kit = { type: 'sort', prompt: '先后', hasWord: true, items: ['b', 'a', 'c'].map((id) => ({ id, label: `第${id}件事` })) };
    const key = ['a', 'b', 'c'];
    let st = { run: { enabled: true, words: [] }, stop: 3 };
    let fails = 0;
    let mode = 'judge';
    const sent = [];
    const spots = [];
    const me = make({ show: true, look, area: { w: 390, h: 844, top: 179, bottom: 804, dpr: 2 }, data: C.question(kit, look, st), receipt: C.receipt(kit, C.question(kit, look, st), st) });
    const texts = () => JSON.stringify([me.data.keys, me.data.live, me.data.toolKey]);
    const seen = [];
    me.heard = (n, d) => {
      seen.push(texts());
      if (n !== 'answer') return;
      const q = me.data.data;
      const s = C.submit(q, d.answer); // 和外壳 onAnswer 一样取
      sent.push(JSON.stringify(s));
      me.setData({ phase: 'judging' });
      setTimeout(() => {
        if (mode === 'off') {
          fails += 1;
          me.setData({ phase: 'off', receipt: C.receipt(kit, q, Object.assign({ fail: fails }, st)) });
          return;
        }
        st = F.check(st, s.payload, key);
        const j = st.run.judges[3];
        if (j.result === 'wrong') j.peek = { text: '渡口', at: { a: 0, b: 1, c: 2 } }; // 服务器答错以后带的
        const r = C.receipt(kit, q, st);
        if (r.all) st.run.words = [{ stop: 3, text: '渡口' }];
        me.setData({ phase: r.all ? 'right' : 'wrong', receipt: r, data: C.question(kit, look, st) });
      }, 300);
    };
    const settles = () => me.events.filter((e) => e[0] === 'settle').map((e) => e[1]);
    const tap = (slot) => me.onKey({ currentTarget: { dataset: { slot } } });
    const touch = (x, y) => ({ touches: [{ clientX: x, clientY: y }], changedTouches: [{ clientX: x, clientY: y }] });
    await until(() => me.game && me.game.model.g.ph === 'play', 9000);
    const { layout: L, model } = me.game;
    // 1 手拖着捋，错
    const t = [model.g.tool.x, model.g.tool.y - 10];
    me.onDown(touch(t[0], t[1]));
    for (let i = 1; i <= 12; i += 1) { me.onDrag(touch(t[0], t[1] + (i * (L.H + 60)) / 12)); await sleep(25); }
<<<<<<< f7b624147f5cc45cda437f23c6dbdffb5835092e
    me.onUp(touch(0, 0));
=======
    me.onUp({ touches: [], changedTouches: touch(t[0], t[1] + L.H + 60).changedTouches });
>>>>>>> origin/dice/pics-b
    await until(() => settles().length === 1, 9000);
    spots.push(Object.keys(model.g.fault).join());
    // 2 断网：点着排好再交
    mode = 'off';
    me.setData({ phase: 'play' });
    tap(1);
    tap(0);
    me.onRun();
    await until(() => fails === 1 && !model.g.sent, 9000);
    await sleep(700);
    // 3 对
    mode = 'judge';
    const before = seen.concat(texts()).join('');
    me.onRun();
    await until(() => settles().length === 2, 15000);
    const last = settles()[1];
    const cost = [];
    // 4 换一个重进：直接合上
    const again = make({ show: true, look, phase: 'right', area: me.data.area, data: Object.assign({}, me.data.data), receipt: me.data.receipt });
    await until(() => again.game && again.game.model.g.ph === 'done', 9000);
    await sleep(200);
    const lit = Array.from(again.cv.getContext('2d').getImageData(300, 300, 1, 1).data);
    me.gone();
    again.gone();
    return { sent, spots, before, last, at: last.at, shot: window.PAGE.shot, image: window.PAGE.image.length, live: me.data.live, over: me.data.over, cv: [me.cv.width, me.cv.height], lit, cost, acts: Array.from(new Set(me.events.map((e) => e[0]))) };
  }, process.env.LOOK || 'paper');
  await browser.close();
  assert.deepStrictEqual(errors, []);
  assert.strictEqual(out.sent.length, 3);
  assert.strictEqual(out.sent[0], '{"via":"check","payload":{"order":["b","a","c"]}}');
  assert.strictEqual(out.sent[1], '{"via":"check","payload":{"order":["a","b","c"]}}');
  assert.strictEqual(out.sent[1], out.sent[2]); // 断网以后再交，一个字节不差
  assert.deepStrictEqual(out.spots, ['1,2']);
  assert(!/渡|口/.test(out.before), '答对以前漏了大字');
  assert.strictEqual(out.last.image, 'wxfile://order.png');
  assert.deepStrictEqual([out.shot.width, out.shot.height], [out.at.w * 2, out.at.h * 2]);
  assert(out.live.includes('渡口') && out.over);
  assert.deepStrictEqual(out.cv, [1, 1]); // 走了就放掉
  assert.strictEqual(out.lit[3], 255);
  ['answer', 'step', 'settle', 'feel', 'busy'].forEach((n) => assert(out.acts.includes(n), n));
  console.log(`✓ ${process.env.LOOK || 'paper'} 错 → 断网 → 对 → 重进，事件 ${out.acts.join(' ')}`);
})().catch((e) => { console.error(e); process.exit(1); });
