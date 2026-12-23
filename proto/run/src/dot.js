/* 一颗圆点的画法，四种材料。归零那场球用它的样子；故事本身不再拉句号，往下滑就一直往下讲。 */
const DOT = (() => {
  const TAU = Math.PI * 2, look = () => ph().dataset.look || 'stardust', seed = i => { const v = Math.sin(i * 127.1 + 311.7) * 43758.5; return v - Math.floor(v); };
  const ink = () => getComputedStyle(SCR.querySelector('.rd')).getPropertyValue('--ink').trim() || '#fff';

  /* ---------- 长什么样：四种材料，加上这一路留下的记号 ---------- */
  const marks = () => { const q = S.stops.filter(s => s.n._jn && s.n._jn.k !== 'story'); return {bad: Math.min(9, S.wrong || 0), ok: q.length ? q.filter(s => s.done && !s._missed).length / q.length : 0}; };
  function face(r) { const m = marks(), L = look(), z = r * 2 + r * 1.3, c = h('canvas', {width: Math.ceil(z * 3), height: Math.ceil(z * 3)}), g = c.getContext('2d'), k = ink(); c.style.cssText = `width:${z}px;height:${z}px`; c._z = z; g.scale(3, 3); g.translate(z / 2, z / 2); g.fillStyle = g.strokeStyle = k;
    if (L === 'stardust') { const n = Math.round(60 + r * r * .5); for (let i = 0; i < n; i++) { const a = seed(i) * TAU, d = Math.pow(seed(i + 500), .62) * r; g.globalAlpha = .45 + .55 * seed(i + 900); g.beginPath(); g.arc(Math.cos(a) * d, Math.sin(a) * d, (.5 + seed(i + 70) * .9) * (r > 15 ? 1.35 : 1), 0, TAU); g.fill(); } g.globalAlpha = .28; g.beginPath(); g.arc(0, 0, r * .92, 0, TAU); g.fill(); }
    else if (L === 'survival') { g.lineWidth = Math.max(1.1, r * .11); g.lineCap = 'round'; for (let i = 0; i < 5; i++) { g.globalAlpha = .9; g.beginPath(); for (let j = 0; j <= 40; j++) { const a = j / 40 * TAU * 1.08 + i, d = r * (.97 - i * .2) + (seed(i * 41 + j) - .5) * r * .16; j ? g.lineTo(Math.cos(a) * d, Math.sin(a) * d) : g.moveTo(Math.cos(a) * d, Math.sin(a) * d); } g.stroke(); } }
    else if (L === 'cyber') { g.shadowColor = k; g.shadowBlur = r * 1.1; g.lineWidth = Math.max(2, r * .2); g.beginPath(); g.arc(0, 0, r * .82, 0, TAU); g.stroke(); g.beginPath(); g.arc(0, 0, r * .34, 0, TAU); g.fill(); g.shadowBlur = 0; }
    else { g.beginPath(); for (let j = 0; j <= 60; j++) { const a = j / 60 * TAU, d = r * (.95 + .05 * Math.sin(a * 3 + 1) + .03 * Math.sin(a * 7)); j ? g.lineTo(Math.cos(a) * d, Math.sin(a) * d) : g.moveTo(Math.cos(a) * d, Math.sin(a) * d); } g.fill(); }
    g.globalAlpha = 1; g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < m.bad; i++) { const a = i * 2.4 - .7; g.beginPath(); g.arc(Math.cos(a) * r * 1.02, Math.sin(a) * r * 1.02, r * .3, 0, TAU); g.fill(); } g.globalCompositeOperation = 'source-over';
    if (m.ok) { g.lineWidth = Math.max(1.2, r * .075); g.lineCap = L === 'paper' ? 'butt' : 'round'; if (L === 'stardust') g.setLineDash([.1, r * .16]); g.beginPath(); g.arc(0, 0, r * 1.4, -TAU / 4, -TAU / 4 + TAU * m.ok); g.stroke(); }
    return c; }
  return {face};
})();
