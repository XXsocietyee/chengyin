/* 断行：任何句子都不许留一个字单独成行。镜头：骰子停在哪儿都带得回来。 */
'use strict';
const test = require('node:test'), A = require('node:assert/strict'), { layout, lines, len } = require('../engine/bubble.js'), { keep, aim, EDGE } = require('../engine/ease.js'), { leadSize, balance } = require('../../run-open/engine/flow.js');
const MARK = '，。！？、；：…—～」』”’）》,.!?;:)]%', real = l => [...l].filter(c => !MARK.includes(c) && c !== ' ').length, HAN = '砸到我了要不看写的什么掷给你样东西先路上再问年前今天录音机底下压着半张船票日期是', W = [320, 390, 430];
const ok = (t, out, per, tag) => { A.equal(out.join('').replace(/ /g, ''), t.replace(/[ \n]/g, ''), tag); if (out.length > 1) out.forEach(l => { A.ok(real(l) >= 2 || /[A-Za-z0-9]{2}/.test(l), `${tag} 单字成行 ${JSON.stringify(out)}`); A.ok(!'，。！？、；：…」』）》'.includes(l[0]), `${tag} 标点在行首 ${JSON.stringify(out)}`); }); out.forEach(l => A.ok(len(l) <= per + 0.01, `${tag} 太宽 ${l}`)); };
test('「砸到我了！」后面断，三种宽度都一样', () => { for (const w of W) A.deepEqual(layout('砸到我了！要不要看看写的什么？', { W: w, bottom: 300, top: 20 }).lines, ['砸到我了！', '要不要看看写的什么？']); A.deepEqual(layout('掷到 11，我给你看样东西。', { W: 320, bottom: 300, top: 20 }).lines, ['掷到 11，我给你看样东西。']); });
test('作者随便写：气泡、纸条、大字在 320、390、430 都不留单字', () => {
  let s = 7; const r = n => { s = s * 48271 % 2147483647; return s % n; };
  for (let i = 0; i < 1500; i++) {
    let t = ''; const n = 3 + r(44); for (let k = 0; k < n; k++) { t += HAN[r(HAN.length)]; if (k && r(6) === 0) t += '，。！？'[r(4)]; if (r(25) === 0) t += ' ' + (10 + r(90)) + ' '; } t += '。';
    for (const w of W) {
      let left = t, all = ''; for (let n = 0; left; n++) { const b = layout(left, { W: w, bottom: 420, top: 20 }); A.ok(n < 9 && b.lines.length <= 4 && b.size >= 13); ok(b.text, b.lines, 13 * 16 / b.size, w + '气泡'); A.ok(b.w <= w - 28); all += b.text; left = b.rest; } A.equal(all.replace(/ /g, ''), t.replace(/ /g, ''), '拆成几句也一个字不少');
      const z = n <= 30 ? 21 : 18; ok(t, balance(t, z, w).split('\n'), (Math.min(334, w - 48) - 44) / z, w + '纸条'); const g = leadSize([t], w); ok(t, lines(t, (w - 48) / g), (w - 48) / g, w + '大字');
    }
  }
});
test('数字、外文单词不拆；作者自己换的行照旧', () => { A.ok(lines('Meet me by the old window seat tonight, and bring the tape.', 12).every(l => /^[A-Za-z]/.test(l) && !/ $/.test(l))); A.deepEqual(lines('跟我摇骰子\n决定你的点数', 8), ['跟我摇骰子', '决定你的点数']); for (let p = 4; p < 12; p++) A.ok(lines('掷到 11，我给你看样东西。', p).some(l => l.includes('11，'))); });
test('停稳以后外沿离屏边至少 24；够远就一点不挪；推近也不推出去', () => {
  for (const w of W) for (let d = 14; d <= 34; d += 2) for (let l = -9; l <= 9; l += 0.5) for (const z of [0, 0.55, -6]) {
    const f = 603, x = keep(w, f, d, l, z, 0), g = d - z, c = w / 2 + (l - x) * f / g, r = 2.05 * f / g; A.ok(c - r >= EDGE - 1e-6 && c + r <= w - EDGE + 1e-6); const c0 = w / 2 + l * f / g; if (c0 - r >= EDGE && c0 + r <= w - EDGE) A.equal(x + 0, 0);
    for (const m of [1.02, 1.17, 1.26]) { const a = { x: c, r }, o = aim(w, (c + w * 0.7) / 2, m, a); A.ok(o > -1e-6 && o < w + 1e-6, '挪到哪都不露出边'); A.ok(o + (c - r - o) * m >= EDGE - 0.01 && o + (c + r - o) * m <= w - EDGE + 0.01, `${w} ${m} ${c}`); }
  }
});
test('发布者写得很长也不卡：200 字、600 字排一次气泡都在一格以内，长句照样不掉字、不留单字', () => {
  let s = 11; const r = n => { s = s * 48271 % 2147483647; return s % n; };
  for (const n of [61, 100, 200, 600]) {
    let t = ''; while ([...t].length < n) t += r(7) ? HAN[r(HAN.length)] : '，。！？'[r(4)]; t = t.replace(/^[，。！？]+/, '我们'); layout(t, { W: 390, bottom: 300, top: 20 });
    const a = process.hrtime.bigint(), b = layout(t, { W: 390, bottom: 300, top: 20, cap: { left: 280, bottom: 90 } }), ms = Number(process.hrtime.bigint() - a) / 1e6; A.ok(ms < 50, `${n} 字排了 ${ms} 毫秒`); A.ok(b.lines.length <= 4);
    const out = lines(t, 13); A.equal(out.join(''), t); out.forEach(l => A.ok(real(l) >= 2 && len(l) <= 14.01, JSON.stringify(l)));
  }
});
