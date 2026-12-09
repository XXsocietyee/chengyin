// 扫码参与取景框里那张「店门口的二维码」(2026-12-07 kitsC,原型 games.js qrCode() 逐行移植):
// 三个定位块、定时行列、一个校正块、白底留静区,其余模块按标题做种子随机铺 —— 只是长得像店家印的码,
// **不编码任何东西**(原型原话:老的棋盘格看着像占位图)。真扫的是店门口那张,走 wx.scanCode,交服务端比对。
// 输出 SVG data URI,给 background-image 用;同一行连着的模块并成一段,数据量小一半。

/** 原型 core.js rng(mulberry32) */
function rng(seed) {
  let a = (seed >>> 0) || 1;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function qrModules(seed) {
  let s0 = 7;
  for (const ch of String(seed || '')) s0 = (s0 * 31 + ch.charCodeAt(0)) >>> 0;
  const r = rng(s0);
  const N = 29;
  const inF = (x, y) => (x < 8 && y < 8) || (x >= N - 8 && y < 8) || (x < 8 && y >= N - 8);
  const rows = [];
  for (let y = 0; y < N; y++) {
    const row = [];
    for (let x = 0; x < N; x++) {
      let on;
      if (inF(x, y)) {
        const fx = x < 8 ? x : x - (N - 7);
        const fy = y < 8 ? y : y - (N - 7);
        if (fx > 6 || fy > 6 || fx < 0 || fy < 0) on = false;
        else { const m = Math.max(Math.abs(fx - 3), Math.abs(fy - 3)); on = m !== 2; }
      } else if (y === 6 || x === 6) on = (x + y) % 2 === 0;
      else if (x >= N - 9 && x <= N - 5 && y >= N - 9 && y <= N - 5) {
        const m = Math.max(Math.abs(x - (N - 7)), Math.abs(y - (N - 7)));
        on = m !== 1;
      } else on = r() < 0.5;
      row.push(on);
    }
    rows.push(row);
  }
  return rows;
}

function qrDataUri(seed) {
  const rows = qrModules(seed);
  const N = rows.length;
  let p = '';
  rows.forEach((row, y) => {
    for (let x = 0; x < N; x++) {
      if (!row[x]) continue;
      let w = 1;
      while (x + w < N && row[x + w]) w++;
      p += 'M' + x + ' ' + y + 'h' + w + 'v1h-' + w + 'z';
      x += w - 1;
    }
  });
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="-2 -2 ' + (N + 4) + ' ' + (N + 4) + '" shape-rendering="crispEdges">'
    + '<rect x="-2" y="-2" width="' + (N + 4) + '" height="' + (N + 4) + '" rx="1.4" fill="#fff"/>' /* ds-ok 原型 qrCode() 白底 */
    + '<path d="' + p + '" fill="#111"/></svg>'; /* ds-ok 原型 qrCode() 黑模块 */
  return 'data:image/svg+xml,' + encodeURIComponent(svg);
}

module.exports = { qrModules, qrDataUri };
