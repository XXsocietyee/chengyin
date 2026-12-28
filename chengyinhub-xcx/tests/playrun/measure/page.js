/* 真组件放进无头浏览器，看字的边在不在框里。给 dom.test.js 和 shots.js 用。不是真机。 */
'use strict';
const { PET, document, CUR, getComputedStyle } = globalThis;
const { page, serve } = require('../bubble/shots.js'), C = 'pages/playrun/components/';
const html = () => page().replace("height: size.h - 81 }, platform: 'ios'", "height: size.h - 81 }, fontSizeSetting: window.BIG || 16, platform: 'ios'").replace("e.setAttribute('style', css)", "e.setAttribute('style', (n.tag === 'text' ? 'display:inline;' : '') + css)");   // 对拍工具头一次画时会把 text 的 inline 冲掉
/* 哪一处：组件、属性、怎么让它说 */
const SPOTS = {
  故事角落: { c: 'run-pet', p: { mode: 'corner' }, call: t => ['say', [t, { ms: 9e5 }]] },
  做题答对: { c: 'run-pet', p: { mode: 'quiz' }, call: t => ['good', [{ first: true, line: t }]], go: 1500 },
  做题答错: { c: 'run-pet', p: { mode: 'quiz' }, call: t => ['bad', [{ nth: 1, hp: 3, line: t }]], go: 1500 },
  只剩一颗心: { c: 'run-pet', p: { mode: 'quiz' }, call: t => ['bad', [{ nth: 1, hp: 1 }]], go: 1500 },
  做题能点: { c: 'run-pet', p: { mode: 'quiz' }, call: t => ['bad', [{ nth: 2, hp: 2, hint: true, line: t }]], go: 1500 },
  继续上面: { c: 'run-pet', p: { mode: 'quiz' }, call: t => ['good', [{ first: true, by: 0.5, line: t }]], go: 1500 },
  宠物模式: { c: 'run-ground', p: { mode: 'walk' }, call: t => ['say', [t, { ms: 9e5 }]] },
  小游戏: { c: 'run-ground', p: { mode: 'walk' }, call: t => ['say', [t, { ms: 9e5, small: true }]] }
};
const mount = (p, spot, look, w, h, big, pet) => p.evaluate(async ([dir, props, w, h, big]) => { window.BIG = 16 * big; PET.mount(dir, props, { w, h, bg: PET.bg(props.look, props.pal) }); await PET.go(400); const got = PET.req('pages/playrun/core/measure.js').big(); if (Math.abs(got - big) > 0.001) throw new Error('字体大小没跟上 ' + got); }, [C + SPOTS[spot].c + '/index', { show: true, pet: pet || 'peng', look, pal: 'default', reduced: false, ...SPOTS[spot].p }, w, h, big]);
/* 说一句，量每一屏；回 [{毛病, 字}] */
const say = async (p, spot, texts, w) => { const S = SPOTS[spot]; return p.evaluate(async ([list, go, w]) => {
  const out = [], P = document.getElementById('phone').getBoundingClientRect(), S = s => s.replace(/\s/g, '').replace(/。+$/, '');   // 句末的句号按业主规定不印
 
  for (const [t, m, a] of list) { PET.call(m, ...a); await PET.go(go); let all = '';
    for (let n = 0; n < 9; n++) {
      const e = document.querySelector('#phone .bub:not(.bub--knob)'); if (!e) { out.push([t, '没有气泡']); break; } const b = e.getBoundingClientRect(), g = document.createRange(), z = parseFloat(getComputedStyle(e).fontSize), why = [], tops = new Set(); let l = 1e4, r = 0, u = 1e4, d = 0;
      const walk = x => { if (x.nodeType !== 3) return x.childNodes.forEach(walk); if (!x.data.trim()) return; g.selectNodeContents(x); for (const q of g.getClientRects()) { if (!q.width) continue; l = Math.min(l, q.left); r = Math.max(r, q.right); u = Math.min(u, q.top); d = Math.max(d, q.bottom); tops.add(Math.round((q.top + q.bottom) / 2 / 6)); } }; walk(e);
      const act = e.classList.contains('bub--act') ? 12 : 4; if (l < b.left + 4 || r > b.right - act || u < b.top - 0.5 || d > b.bottom + 0.5) why.push(`字出框 ${[l - b.left, b.right - r, u - b.top, b.bottom - d].map(v => v.toFixed(1))}`); if (e.scrollWidth > e.clientWidth + 1 || /hidden/.test(getComputedStyle(e).overflow)) why.push('会切'); if (z < 13) why.push('字 ' + z); if (tops.size > 4) why.push('五行'); if (b.left < P.left + 11 || b.right > P.right - 11 || b.top < P.top + 11 || b.bottom > P.bottom - 11) why.push('离屏边 ' + [b.left - P.left, P.right - b.right, b.top - P.top, P.bottom - b.bottom].map(v => v.toFixed(1)));
      all += e.textContent; out.push([t, why.join('；')]); if (S(all).length >= S(t).length) break; window.CUR.self.onSay(); await PET.go(260);
    }
    if (S(all) !== S(t)) out.push([t, '说出来的是 ' + all]); if (go > 1000) { PET.call('gone'); await PET.go(200); } }
  return out; }, [texts.map(t => [t, ...S.call(t)]), S.go || 260, w]); };
module.exports = { html, serve, SPOTS, mount, say };
