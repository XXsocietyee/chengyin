/* 记账画布：带变换矩阵，记下每一笔画在哪、什么颜色。字宽按「中文一格、其余半格多一点」估。 */
function recorder() {
  const log = { texts: [], images: [], fills: [], strokes: [], ops: [] };
  const stack = [];
  let m = [1, 0, 0, 1, 0, 0];
  const mul = (a, b) => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];
  const at = (x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
  const grad = () => ({ stops: [], addColorStop(p, c) { this.stops.push([p, c]); } });
  const keep = ['fillStyle', 'strokeStyle', 'font', 'textAlign', 'textBaseline', 'globalAlpha', 'lineWidth', 'shadowColor', 'shadowBlur', 'globalCompositeOperation'];
  const ctx = {
    fillStyle: '#000000', strokeStyle: '#000000', font: '10px sans-serif', textAlign: 'start', textBaseline: 'alphabetic', globalAlpha: 1, lineWidth: 1, shadowColor: '', shadowBlur: 0, globalCompositeOperation: 'source-over',
    save() { const s = {}; keep.forEach((k) => { s[k] = ctx[k]; }); stack.push([m, s]); },
    restore() { const p = stack.pop(); if (p) { m = p[0]; Object.assign(ctx, p[1]); } },
    translate(x, y) { m = mul(m, [1, 0, 0, 1, x, y]); },
    scale(x, y) { m = mul(m, [x, 0, 0, y, 0, 0]); },
    rotate(r) { m = mul(m, [Math.cos(r), Math.sin(r), -Math.sin(r), Math.cos(r), 0, 0]); },
    setTransform(...a) { m = a; },
    beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, arc() {}, arcTo() {}, quadraticCurveTo() {}, bezierCurveTo() {}, rect() {}, clip() { log.ops.push('clip'); },
    fill() { log.fills.push(ctx.fillStyle); }, stroke() { log.strokes.push(ctx.strokeStyle); },
    fillRect(x, y, w, h) { log.fills.push(ctx.fillStyle); log.ops.push(['rect', at(x, y), w, h, ctx.fillStyle]); }, clearRect() {},
    fillText(text, x, y) { const p = at(x, y); log.texts.push({ text: String(text), x: p[0], y: p[1], color: ctx.fillStyle, font: ctx.font, align: ctx.textAlign, scale: Math.hypot(m[0], m[1]) }); },
    strokeText() {},
    drawImage(img, ...a) { log.images.push({ img, args: a, at: at(a.length > 4 ? a[4] : a[0], a.length > 4 ? a[5] : a[1]) }); },
    measureText(t) { const fs = parseFloat((/([\d.]+)px/.exec(ctx.font) || [0, 10])[1]); return { width: [...String(t)].reduce((s, c) => s + (c.charCodeAt(0) > 0x2e7f ? fs : fs * 0.56), 0) }; },
    createLinearGradient: grad, createRadialGradient: grad, createPattern: () => null,
    getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }), putImageData() {},
  };
  return Object.assign(log, { ctx });
}

module.exports = { recorder };
