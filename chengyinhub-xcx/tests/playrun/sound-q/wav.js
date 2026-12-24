'use strict';
// 把 core/sound.js 真的合成出来存成 wav，给人听：node tests/playrun/sound-q/wav.js。用浏览器的离线声音算，和手机里同一份代码。
// 存在 docs/dice-audit/sound-q/<外观>-<按下|对|错|完成|连对五站>.wav，顺手打出最响一点和响度
const fs = require('node:fs'), path = require('node:path'), { chromium } = require('playwright');
const XCX = path.resolve(__dirname, '../../..'), OUT = path.resolve(XCX, '../docs/dice-audit/sound-q'), RATE = 22050;
const LOOKS = { paper: '纸本', stardust: '星尘', survival: '末世', cyber: '城市' };
const CUTS = { 按下: [0.6, [[0, 'touch']]], 对: [2.4, [[0, 'right']]], 错: [0.4, [[0, 'wrong']]], 完成: [2.4, [[0, 'done']]], 连对五站: [6.4, [0, 1, 2, 3, 4].flatMap((i) => [[i * 1.15, 'touch'], [i * 1.15 + 0.2, 'right', i]])] };

function wav(x) {
  const b = Buffer.alloc(44 + x.length * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + x.length * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(RATE, 24); b.writeUInt32LE(RATE * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(x.length * 2, 40);
  x.forEach((v, i) => b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, v)) * 32767), 44 + i * 2));
  return b;
}
(async () => {
  const br = await chromium.launch(), p = await br.newPage(); fs.mkdirSync(OUT, { recursive: true });
  await p.evaluate((src) => { const module = { exports: {} }; new Function('module', src)(module); window.S = module.exports; }, fs.readFileSync(path.join(XCX, 'pages/playrun/core/sound.js'), 'utf8'));
  const render = (look, sec, list) => p.evaluate(async ([look, sec, list, RATE]) => {
    const c = new OfflineAudioContext(1, Math.round(sec * RATE), RATE); let now = 0;
    const cx = new Proxy({}, { get: (o, k) => (k === 'currentTime' ? now : k === 'state' ? 'running' : typeof c[k] === 'function' ? c[k].bind(c) : c[k]) });
    const s = S.createSound({ wx: { createWebAudioContext: () => cx } }); s.join({ on: () => true, look: () => look, soft: () => false });
    for (const [at, name, step] of list) { now = at; if (!s.play(name, { step })) throw new Error(look + ' ' + name + ' 没响'); }
    return Array.from((await c.startRendering()).getChannelData(0));
  }, [look, sec, list, RATE]);
  const line = (n, x) => { const w = Math.round(RATE * 0.05); let e = 0, m = 0, last = 0; x.forEach((v, i) => { e += v * v - (i >= w ? x[i - w] ** 2 : 0); m = Math.max(m, e); if (Math.abs(v) > 0.001) last = i; }); console.log(`| ${n} | ${x.reduce((a, v) => Math.max(a, Math.abs(v)), 0).toFixed(2)} | ${(10 * Math.log10(m / w)).toFixed(0)} dB | ${(last / RATE).toFixed(2)} 秒 |`); };
  for (const look of Object.keys(LOOKS)) {
    for (const cut of Object.keys(CUTS)) { const x = await render(look, ...CUTS[cut]), f = path.join(OUT, `${LOOKS[look]}-${cut}.wav`); fs.writeFileSync(f, wav(x)); if (fs.statSync(f).size > 300 * 1024) throw new Error(f + ' 太大'); line(`${LOOKS[look]} ${cut}`, x); }
    line(`${LOOKS[look]} 最挤：几个名字一起叫`, await render(look, 2.6, [[0, 'right', 12], [0.02, 'done'], [0.04, 'snap'], [0.06, 'wrong'], [0.1, 'done2'], [0.12, 'touch'], [0.15, 'right', 12], [0.2, 'snap'], [0.24, 'wrong']]));
  }
  await br.close();
})().catch((e) => { console.error(e); process.exit(1); });
