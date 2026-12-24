#!/usr/bin/env node
'use strict';
// 量点开骰子到第一帧要多久，和准备时每一块多久。每次开一个新浏览器，着色器都是头一回编。
// node tests/playrun/m1-h/bench.js [主题] [处理器放慢几倍]    数字是浏览器（软件显卡）里的，不是真机
const path = require('node:path');
const { chromium } = require('playwright');
const { bundle } = require('../../../scripts/dice-shot/bundle.js');

const looks = process.argv[2] ? process.argv[2].split(',') : ['stardust', 'paper', 'survival', 'cyber'];
const slow = Number(process.argv[3]) || 1;
const js = bundle(path.join(__dirname, 'entry.js'), 'M1H');

async function one(look, how) {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const p = await b.newPage({ viewport: { width: 390, height: 844 } });
    await p.setContent('<div id="p" style="width:390px;height:844px"></div>');
    await p.addScriptTag({ content: js });
    const cdp = await p.context().newCDPSession(p);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: slow });
    return await p.evaluate(async ({ look, how }) => {
      const cv = (width, height) => Object.assign(document.createElement('canvas'), { width, height, createImage: () => new Image() });
      const chunks = [];
      if (how) {
        const r = M1H.createReady({
          parts: M1H.parts, look: () => ({ gap: 0, moving: false }), room: () => true, pen: cv, gl: () => cv(1, 1), art: () => 'data:,',
          tick: (fn, ms) => { const id = setTimeout(() => { const t = performance.now(); fn(); chunks.push(performance.now() - t); }, ms); return () => clearTimeout(id); },
        });
        r.want({ look, pal: 'default', pet: 'peng' });
        const all = r.left;
        while (r.left > (how === 'half' ? all / 2 : 0)) await new Promise((f) => { setTimeout(f, 1); });
        r.pause();
      }
      const wait = () => new Promise((f) => { setTimeout(f, 50); });
      await wait();
      const t0 = performance.now();
      const m = M1H.mount(document.getElementById('p'), { name: 'mid', look, pal: 'default', kind: 'mid', case: { kind: 'mid' } });
      const px = () => { const g = m.stage.scene.gl; g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, new Uint8Array(4)); };
      m.stage.scene.tick(16);
      const script = performance.now() - t0;
      px();
      const first = performance.now() - t0;
      const frames = [];
      for (let i = 0; i < 12; i += 1) { const t = performance.now(); m.stage.frame(16); frames.push(performance.now() - t); }
      return { first, script, list: chunks.filter((x) => x > 0.5).map((x) => +x.toFixed(1)).join(' '), worst: Math.max(...frames), chunk: chunks.length ? Math.max(...chunks) : 0, over: chunks.filter((x) => x > 8).length };
    }, { look, how });
  } finally { await b.close(); }
}

(async () => {
  const mid = (l) => l.sort((a, b) => a - b)[l.length >> 1];
  for (const look of looks) {
    for (const how of ['', 'half', 'all']) {
      const r = [];
      for (let i = 0; i < 3; i += 1) r.push(await one(look, how));
      if (process.env.LIST && how === 'all') console.log(r[0].list);
      const f = (k) => mid(r.map((x) => x[k])).toFixed(1);
      console.log(`${look}\t${{ '': '没备', half: '备到一半', all: '备好' }[how]}\t点开到第一帧交出去 ${f('script')}\t到画出来 ${f('first')}\t随后 12 帧最慢 ${f('worst')}\t最长一块 ${f('chunk')}\t超过 8 毫秒 ${f('over')} 块`);
    }
  }
})();
