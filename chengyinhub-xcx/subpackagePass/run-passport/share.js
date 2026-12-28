'use strict';
/* 分享图：翻开、盖好章的那一页，照片、章、三颗骰子、编号。只有路线和站名，没有昵称、手机号。
   清楚度按 stillScale。另开一块画布照屏上那样再画一张，存完连画笔一起还；屏上那块不碰。画不出来就用平页拼。都回本地临时图的地址 */
const { stillScale, freeCanvas, loseContext } = require('./lib/core/canvas.js');
const mini = require('./lib/core/die-mini.js');
const { lum, mix, readable } = require('./lib/core/tint.js');
const { createHand } = require('./hand.js');
const { SANS, pose } = require('./kit.js');
const { paint } = require('./page.js');
const T = require('./times.js');
const TONE = require('./skins/passport.js');

const TOP = 4, STRIP = 88, DIE = 48;   // 照片上面从标题那一行留起；书下面留一条放骰子和编号

const pen = (w, h) => wx.createOffscreenCanvas({ type: '2d', width: w, height: h });
const save = (canvas) => new Promise((ok, no) => wx.canvasToTempFilePath({ canvas, fileType: 'jpg', quality: 0.92, success: (r) => (r.tempFilePath ? ok(r.tempFilePath) : no(new Error('empty'))), fail: no })).then((v) => { freeCanvas(canvas); return v; }, (e) => { freeCanvas(canvas); throw e; });

// 三颗骰子的料：星尘冷白、城市青、纸本赭、末世旧铜，配色换了跟着换。不按输赢变色，和结算面板同一支画笔（die-mini 的 line）
function stuff({ look, pal, die }) {
  const body = look === 'stardust' ? die[0] : look === 'survival' ? (pal === 'default' ? TONE.copper : die[0]) : die[2];
  const { plain, ...rest } = mini.palette([body, die[1], mix(body, lum(body) > 0.12 ? '#000000' : '#ffffff', 0.4)], 'line');
  return { ...rest, plain: { ...plain, num: readable(lum(body) > 0.2 ? '#1c1712' : '#ffffff', [plain.body, plain.face], 4.5) } };
}

// 最底下那条：骰子靠左，编号靠右。w、y 是页面像素
function strip(x, w, y, trip, skin) {
  const colors = stuff(skin);
  trip.dice.forEach((d, i) => mini.paint(x, { x: 24 + DIE / 2 + i * (DIE + 10), y, size: DIE }, { kind: 'start', n: d.n }, colors));
  x.fillStyle = TONE.onDesk; x.textAlign = 'right'; x.textBaseline = 'middle'; x.font = `600 20px ${SANS}`;
  x.fillText(trip.serial, w - 24, y);
}

/* o：BOOK.md 的 open 要的那几样（不要 gl、dpr），另加 open、skin（skins/index.js 的那一份） */
async function scene({ open, skin, ...o }) {
  if (o.alive && !o.alive()) return '';
  const { sw, sh, trip } = o, k = stillScale(sw, sh), W = Math.round(sw * k), H = Math.round(sh * k), canvas = wx.createOffscreenCanvas({ type: 'webgl', width: W, height: H });
  let book = null, out = null, gl = null;
  try {
    gl = canvas.getContext('webgl', { alpha: false, antialias: true, depth: false, preserveDrawingBuffer: true });
    if (!gl) throw new Error('passport: 没有 WebGL');
    book = await open({ ...o, gl, dpr: k, ticket: null, pages: [], tail: [], once: true }); // 图上只有盖章那一跨页，前后的都不画
    if (o.alive && !o.alive()) return '';
    const { Z, F } = book;
    book.shot({ ...createHand({ Z, F, still: true }).pose(), clock: T.from.home });
    const low = pose(1, 0, Z).go([0, Z.H + Z.E, -13], F.s)[1] + F.open[1] + sh / 2, y0 = Math.max(0, Math.round((F.title - TOP) * k)), h = Math.min(H, Math.round((low + STRIP) * k)) - y0, row = W * 4;
    out = pen(W, h);
    const x = out.getContext('2d'), im = x.createImageData(W, h);
    // 直接读到成图的缓冲区，翻转只多留一行，不再同时持有两张全尺寸像素。
    const px = new Uint8Array(im.data.buffer, im.data.byteOffset, row * h), line = new Uint8Array(row);
    gl.readPixels(0, H - y0 - h, W, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
    for (let j = 0; j < Math.floor(h / 2); j += 1) {
      const a = j * row, b = (h - 1 - j) * row;
      line.set(px.subarray(a, a + row));
      px.copyWithin(a, b, b + row);
      px.set(line, b);
    }
    x.putImageData(im, 0, 0);
    x.scale(k, k);
    strip(x, sw, h / k - STRIP / 2, trip, skin);
  } catch (e) { if (out) freeCanvas(out); throw e; } finally { if (book) book.off(); loseContext(gl); freeCanvas(canvas); }
  return save(out);
}

// 平页：上下两面加一条。faces 上页、下页
function flat({ pw, ph, faces, seal, photos, skin }) {
  const h = 2 * ph + STRIP, k = stillScale(pw, h), out = pen(Math.round(pw * k), Math.round(h * k));
  try {
    const x = out.getContext('2d');
    x.scale(k, k);
    x.fillStyle = TONE.cover; x.fillRect(0, 0, pw, h);
    faces.forEach((f) => { x.save(); paint(x, { w: pw, h: ph }, f, seal, photos, stuff(skin)); x.restore(); x.translate(0, ph); });
    strip(x, pw, STRIP / 2, faces[1].trip, skin);
  } catch (e) { freeCanvas(out); throw e; }
  return save(out);
}

module.exports = { scene, flat, stuff };
