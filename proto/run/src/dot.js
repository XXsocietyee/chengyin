/* 归零那场的球：一颗实心的，四套材质，和心同一路画法（亮面、暗面都靠填，不描边、不拼点）。答错几次，边上就缺几口。 */
const DOT = (() => {
  const TAU = Math.PI * 2, ink = () => getComputedStyle(SCR.querySelector('.rd')).getPropertyValue('--ink').trim() || '#fff';
  function face(r) { const L = HPX.look(), lt = HPX.light(ink()), z = r * 3.3, c = h('canvas', {width: Math.ceil(z * 3), height: Math.ceil(z * 3)}), g = c.getContext('2d'); c._z = z; g.scale(3, 3); g.translate(z / 2, z / 2);
    const disc = (R, f, x, y) => { g.beginPath(); g.arc(x || 0, y || 0, R, 0, TAU); g.fillStyle = f; g.fill(); }, rad = (x, y, R, ...s) => { const q = g.createRadialGradient(x, y, 0, x, y, R); s.forEach(([a, b]) => q.addColorStop(a, b)); return q; }, lin = (...s) => { const q = g.createLinearGradient(0, -r, 0, r); s.forEach(([a, b]) => q.addColorStop(a, b)); return q; };
    if (L === 'stardust') { disc(r, lt ? rad(-r * .3, -r * .4, r * 1.7, [0, '#6b7290'], [.5, '#333a55'], [1, '#141828']) : rad(-r * .3, -r * .4, r * 1.7, [0, '#ffffff'], [.45, '#dfe4f2'], [1, '#7d86a6'])); }
    else if (L === 'paper') { disc(r, lt ? '#14110d' : '#a8987a', .5, 1.2); disc(r * .97, lt ? '#3a332a' : '#f3ead6'); }
    else if (L === 'survival') { disc(r, '#17181a', .4, 1.2); disc(r, lin([0, '#f4f1ea'], [.42, '#a7a39a'], [.52, '#4b4a48'], [.62, '#5d5b57'], [.88, '#b9b4a8'], [1, '#6d6a64'])); }
    else { g.shadowColor = '#fff'; g.shadowBlur = r * 1.6; disc(r * .92, '#ffffff'); g.shadowBlur = 0; }
    g.globalCompositeOperation = 'destination-out'; for (let i = 0, n = Math.min(9, S.wrong || 0); i < n; i++) { const a = i * 2.4 - .7; disc(r * .3, '#000', Math.cos(a) * r * 1.02, Math.sin(a) * r * 1.02); } g.globalCompositeOperation = 'source-over';
    return c; }
  return {face};
})();
