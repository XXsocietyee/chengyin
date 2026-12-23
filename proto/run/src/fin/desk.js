/* 一张桌面、一盏灯：护照、纪念卡、徽章、盘点都用它。签名别改；桌面怎么画归 pass。
   DESK.L 光从左上来 [x, y, z]，单位长度；DESK.shadow(z) 离桌面 z 像素 → {x, y, b, o} 影子偏多少、多散、多深；DESK.paint(T, w, h, dpr) → 桌面底图（Promise<canvas>） */
const DESK = {L: [-.46, -.62, .636],
  shadow(z) { const k = z / DESK.L[2]; return {x: -DESK.L[0] * k, y: -DESK.L[1] * k, b: 1.5 + z * .85, o: .52 / (1 + z / 46)}; },
  /* 先占位：从封面取一块深而浓的色 */
  async paint(T, w, h, dpr) { const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); const im = new Image(); im.src = T.cover; let q = [40, 34, 52]; try { await im.decode(); const s = document.createElement('canvas'), y = s.getContext('2d'); s.width = s.height = 24; y.drawImage(im, 0, 0, 24, 24); const d = y.getImageData(0, 0, 24, 24).data; let b = -1; for (let i = 0; i < d.length; i += 4) { const m = Math.max(d[i], d[i + 1], d[i + 2]), v = (m - Math.min(d[i], d[i + 1], d[i + 2])) * (m > 40 ? 1 : .3); if (v > b) { b = v; q = [d[i], d[i + 1], d[i + 2]]; } } } catch (_) {}
    const k = 78 / Math.max(60, ...q); x.fillStyle = `rgb(${q.map(v => Math.round(v * k)).join(',')})`; x.fillRect(0, 0, c.width, c.height); return c; }};
