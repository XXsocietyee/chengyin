/* 地图走一遍。【F1】现在是占位 */
FIN.scene('map', {build(r, T, c) { r.style.background = 'var(--bg)'; const s = T.stops.map(q => T.stampOf(q.i)); s.forEach(e => { e.style.position = 'absolute'; r.append(e); }); return {frame(t, D) { s.forEach((e, i) => FIN.put(e, {x: 40 + i % 4 * 78, y: 160 + (i >> 2) * 130, o: FIN.seg(t, D * i / s.length, D * i / s.length + 200)})); }}; }});
