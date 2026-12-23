/* 印：每套主题、每座城市自己的样子。【F4】现在是占位。
   SEAL.print(T, {color, px}) → Promise<canvas>，正方形，透明底，只有墨；护照上、票上都用它
   SEAL.tool(T) → {el(200×200，中心是落点), set(h)}，h=1 悬在上面，h=0 压到纸上 */
const SEAL = {async print(T, o = {}) { const n = o.px || 360, c = h('canvas', {width: n, height: n}), x = c.getContext('2d'); x.strokeStyle = x.fillStyle = o.color || '#b0301f'; x.lineWidth = n / 40; x.beginPath(); x.arc(n / 2, n / 2, n * .42, 0, 7); x.stroke(); x.font = `700 ${n / 8}px serif`; x.textAlign = 'center'; x.fillText(T.city, n / 2, n / 2); return c; }, tool() { const el = h('div', {}); el.style.cssText = 'position:absolute;width:200px;height:200px;margin:-100px;border-radius:50%;background:#844'; return {el, set() {}}; }};
