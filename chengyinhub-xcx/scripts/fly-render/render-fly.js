#!/usr/bin/env node
'use strict';
/* render-fly.js —— 开场路线飞越预渲染成竖屏 H.264(sky-wp-d,routes16 perf 第七轮 item 1;2026-12-20)。
 *
 * 业主先例(2026-12-10):开场飞越 = 预渲染视频,小程序 <video> 播,播完接真的路线卡;缺片子退回现有动画(pages/play/utils/fly-video.js)。
 * 这里不开浏览器(沙箱里起不了 Chromium,也不许借用户的 Chrome):用组件自己的时间线 / 相机数学逐帧算,纯 JS 光栅化,管道喂 ffmpeg。
 *   时间线   = pages/play/utils/route-fly.js RF.timeline(与组件同一份:骑行缓存、经过时刻、拉回、白光)
 *   地图平面 = RF.project 的精确反解(透视 1.5×屏高、消失点 50% / 60%),逐像素双线性取底图
 *   标记     = RF.project 投影(远近同大,同 route-fly 标记层):起点、站钉(灰 → 亮 → 经过光圈)、终点旗、「我」
 *   路线     = 底线(到终点后出现,白 .34)+ 亮线(走到 f.d 为止,--glow 6px + 外晕)+ 白光扫过(f.sweep)
 *   云 / 雾  = f.cloud(三团放大淡出)/ f.haze(地平线雾)
 * 确定性:时间只来自帧号(t = t0 + i / fps × 时间线倍速),不读系统时钟;同样输入 → 同样字节的原始帧(x264 单线程编码则 mp4 也逐字节一致)。
 *
 * 用法:
 *   node scripts/fly-render/render-fly.js --manifest ../assets/xfer-20261207/maps/9914301.json \
 *        --img ../assets/xfer-20261207/maps/9914301-dark.jpg --style CYBER --palette DEFAULT --out <dir> [--id 9914301] [--max 6] [--fps 30]
 * 产物(<dir>):<id>-<look>.mp4(≤ 6 s、600×1280、H.264 High、yuv420p、faststart)、<id>-<look>.jpg(首帧 = 海报)、<id>-<look>-end.jpg(终帧)。
 *   look = style 小写(fly-video.js lookKey),客户端按 FLY_BASE/<id>-<look>.mp4 → <id>-default.mp4 取。
 */
const fs = require('fs');
const path = require('path');
const { spawn, spawnSync } = require('child_process');
const ROOT = path.resolve(__dirname, '../..');
const RF = require(path.join(ROOT, 'pages/play/utils/route-fly.js'));
const LC = require(path.join(ROOT, 'pages/play/utils/look-colors.js'));

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const OW = 600; const OH = 1280;            // 竖屏 ≈ 20:9 真机(object-fit cover;16:9 机上下各裁约 9%)
const LW = 390; const LH = Math.round(LW * OH / OW);   // 布局 px(组件按窗口布局;这里按 390 宽的窗口算)
const S = OW / LW;                          // 布局 px → 输出 px
const TOP = 0.6;                            // 开场跟随点 / 消失点(组件 _top)

/** 屏幕点(布局 px)→ 平面点:RF.project 的精确反解(plane() 里逐像素内联同一公式);过了地平线返回 null */
function unproject(c, X, Y, W, H, top) {
  const D = 1.5 * H; const t = c.tilt * Math.PI / 180; const ct = Math.cos(t); const st = Math.sin(t);
  const b = Y - top * H; const den = D * ct + b * st; if (den <= 1) return null;
  const yr = b * D / den; const k = D / (D - yr * st); const xr = (X - W / 2) / k;
  const cr = Math.cos(c.rot); const sr = Math.sin(c.rot);
  return { x: (xr * cr + yr * sr) / c.s + c.x, y: (-xr * sr + yr * cr) / c.s + c.y };
}

function hex(c) { const m = /^#?([0-9a-f]{6})$/i.exec(String(c || '')); const n = m ? parseInt(m[1], 16) : 0x5AB8FF; return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }

/** ffmpeg 把底图解成 rgb24(长边 ≤ 2048,与客户端贴图封顶一致) */
function loadImage(file) {
  const probe = spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', file], { encoding: 'utf8' });
  let [w, h] = probe.stdout.trim().split(',').map(Number);
  const k = Math.min(1, 2048 / Math.max(w, h)); const W = Math.round(w * k); const H = Math.round(h * k);
  const r = spawnSync('ffmpeg', ['-v', 'error', '-i', file, '-vf', 'scale=' + W + ':' + H + ':flags=lanczos', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: W * H * 3 + 1024 });
  if (r.status !== 0 || r.stdout.length !== W * H * 3) throw new Error('decode failed: ' + file + ' ' + (r.stderr || ''));
  return { w: W, h: H, px: r.stdout };
}

// 5×7 数字点阵(站号)
const DIG = ['01110100011001110101110011000101110', '00100011000010000100001000010001110', '01110100010000100010001000100011111', '11111000100010000010000011000101110', '00010001100101010010111110001000010', '11111100001111000001000011000101110', '00110010001000011110100011000101110', '11111000010001000100010000100001000', '01110100011000101110100011000101110', '01110100011000101111000010001001100'];

function render(opt) {
  const L = RF.layoutFromManifest(opt.manifest);
  const tl = RF.timeline(L, { W: LW, H: LH });
  const img = opt.image; const ipr = img.w / L.W;       // 底图 px / 布局 px
  const glow = hex(opt.colors.a); const ink = hex(opt.colors.ink); const bg = hex(opt.colors.bg);
  const light = opt.kind === 'light';
  const D = 1.5 * LH;
  // 时间线:从黑幕开始退的那一刻(云满、俯视全线)到白光扫完;不画黑幕(首帧就是海报,永不黑屏);超过 max 秒按倍速压进去
  const t0 = tl.T_BLACK; const t1 = tl.tweenEnd + 1250 + 250;
  const fps = opt.fps; const maxS = opt.max;
  const speed = Math.max(1, (t1 - t0) / (maxS * 1000));
  const frames = Math.ceil((t1 - t0) / speed / 1000 * fps) + 1;
  const buf = Buffer.alloc(OW * OH * 3);
  const pts = L.stopPts; const first = L.first ? 1 : 0;
  const path0 = L.path; const cum = L.cum;

  function plane(c, haze) {
    const cr = Math.cos(c.rot); const sr = Math.sin(c.rot); const t = c.tilt * Math.PI / 180; const ct = Math.cos(t); const st = Math.sin(t);
    const iw = img.w; const ih = img.h; const P = img.px;
    for (let py = 0; py < OH; py++) {
      const b = py / S - TOP * LH; const den = D * ct + b * st;
      const fogRow = haze > 0 ? haze * Math.max(0, Math.min(1, (0.34 * LH - py / S) / (0.3 * LH))) : 0;   // .m3__haze:屏上部约三成渐隐到底色
      let o = py * OW * 3;
      if (den <= 1) { for (let px = 0; px < OW; px++, o += 3) { buf[o] = bg[0]; buf[o + 1] = bg[1]; buf[o + 2] = bg[2]; } continue; }
      const yr = b * D / den; const k = D / (D - yr * st);
      for (let px = 0; px < OW; px++, o += 3) {
        const xr = (px / S - LW / 2) / k;
        const x = xr * cr + yr * sr; const y = -xr * sr + yr * cr;
        const u = (x / c.s + c.x) * ipr; const v = (y / c.s + c.y) * ipr;
        let r = bg[0]; let g = bg[1]; let bl = bg[2];
        if (u >= 0 && v >= 0 && u < iw - 1 && v < ih - 1) {
          const ix = u | 0; const iy = v | 0; const fx = u - ix; const fy = v - iy; const i0 = (iy * iw + ix) * 3; const i1 = i0 + iw * 3;
          const w00 = (1 - fx) * (1 - fy); const w10 = fx * (1 - fy); const w01 = (1 - fx) * fy; const w11 = fx * fy;
          r = P[i0] * w00 + P[i0 + 3] * w10 + P[i1] * w01 + P[i1 + 3] * w11;
          g = P[i0 + 1] * w00 + P[i0 + 4] * w10 + P[i1 + 1] * w01 + P[i1 + 4] * w11;
          bl = P[i0 + 2] * w00 + P[i0 + 5] * w10 + P[i1 + 2] * w01 + P[i1 + 5] * w11;
        }
        if (fogRow > 0) { r += (bg[0] - r) * fogRow; g += (bg[1] - g) * fogRow; bl += (bg[2] - bl) * fogRow; }
        buf[o] = r; buf[o + 1] = g; buf[o + 2] = bl;
      }
    }
  }
  function blend(x, y, c, a) {
    if (x < 0 || y < 0 || x >= OW || y >= OH || a <= 0) return; const o = (y * OW + x) * 3; const k = Math.min(1, a);
    buf[o] += (c[0] - buf[o]) * k; buf[o + 1] += (c[1] - buf[o + 1]) * k; buf[o + 2] += (c[2] - buf[o + 2]) * k;
  }
  /** 抗锯齿胶囊线段(输出 px) */
  function seg(a, b, w, c, alpha, dash) {
    const x0 = Math.floor(Math.min(a.x, b.x) - w - 1); const x1 = Math.ceil(Math.max(a.x, b.x) + w + 1);
    const y0 = Math.floor(Math.min(a.y, b.y) - w - 1); const y1 = Math.ceil(Math.max(a.y, b.y) + w + 1);
    const dx = b.x - a.x; const dy = b.y - a.y; const L2 = dx * dx + dy * dy || 1;
    for (let y = Math.max(0, y0); y <= Math.min(OH - 1, y1); y++) for (let x = Math.max(0, x0); x <= Math.min(OW - 1, x1); x++) {
      let t = ((x - a.x) * dx + (y - a.y) * dy) / L2; t = t < 0 ? 0 : t > 1 ? 1 : t;
      const ex = a.x + dx * t - x; const ey = a.y + dy * t - y; const d = Math.sqrt(ex * ex + ey * ey);
      if (dash && (((a.d + t * (b.d - a.d)) / dash) | 0) % 2) continue;
      const cov = Math.max(0, Math.min(1, w / 2 + 0.5 - d)); if (cov > 0) blend(x, y, c, cov * alpha);
    }
  }
  function disc(cx, cy, r, c, alpha, ring, ringC) {
    for (let y = Math.floor(cy - r - 2); y <= Math.ceil(cy + r + 2); y++) for (let x = Math.floor(cx - r - 2); x <= Math.ceil(cx + r + 2); x++) {
      const d = Math.hypot(x - cx, y - cy);
      if (ring) { const cv = Math.max(0, Math.min(1, ring / 2 + 0.5 - Math.abs(d - r))); if (cv > 0) blend(x, y, ringC, cv * alpha); }
      else { const cv = Math.max(0, Math.min(1, r + 0.5 - d)); if (cv > 0) blend(x, y, c, cv * alpha); }
    }
  }
  function digits(n, cx, cy, sc, c) {
    const s = String(n); const w = (s.length * 6 - 1) * sc; let x0 = Math.round(cx - w / 2); const y0 = Math.round(cy - 3.5 * sc);
    for (const ch of s) { const g = DIG[+ch]; for (let r = 0; r < 7; r++) for (let q = 0; q < 5; q++) if (g[r * 5 + q] === '1') for (let yy = 0; yy < sc; yy++) for (let xx = 0; xx < sc; xx++) blend(x0 + q * sc + xx, y0 + r * sc + yy, c, 1); x0 += 6 * sc; }
  }
  const proj = (c, q) => { const p = RF.project(c, q, LW, LH, TOP); return p ? { x: p.x * S, y: p.y * S } : null; };

  function frame(t) {
    const f = tl.frameAt(t); const c = f.cam;
    plane(c, f.haze || 0);
    // 路线:按路径点投影成折线(布局 px 下每点 cum 已知)
    const scr = path0.map((p, i) => { const q = proj(c, p); return q ? { x: q.x, y: q.y, d: cum[i] } : null; });
    if (f.base) for (let i = 1; i < scr.length; i++) if (scr[i - 1] && scr[i]) seg(scr[i - 1], scr[i], 4.5 * S * 0.7, light ? [20, 24, 32] : [255, 255, 255], 0.34, 7 * S);
    const lw = 6 * S * 0.75;
    for (let i = 1; i < scr.length; i++) {
      const a = scr[i - 1]; const b = scr[i]; if (!a || !b || a.d >= f.d) continue;
      const e = b.d <= f.d ? b : { x: a.x + (b.x - a.x) * (f.d - a.d) / ((b.d - a.d) || 1), y: a.y + (b.y - a.y) * (f.d - a.d) / ((b.d - a.d) || 1), d: f.d };
      if (!light) seg(a, e, lw * 2.6, glow, 0.22);
      seg(a, e, lw, glow, 1);
    }
    if (f.sweep) for (let i = 1; i < scr.length; i++) {
      const a = scr[i - 1]; const b = scr[i]; if (!a || !b) continue; const mid = (a.d + b.d) / 2;
      const k = (mid - (f.sweep.k - f.sweep.band)) / f.sweep.band; if (k < 0 || k > 1) continue;
      seg(a, b, lw * 1.1, k > 0.86 ? [255, 255, 255] : glow, 0.35 + 0.65 * k);
    }
    // 标记:我 → 起点 → 站钉 → 终点(后画的盖住先画的,同 wxml 顺序)
    const me = proj(c, f.me); if (me) { disc(me.x, me.y - 20 * S, 19 * S, ink, 1); disc(me.x, me.y, 3 * S, ink, 1); }
    const sp = proj(c, pts[0]); if (sp) { disc(sp.x, sp.y, 9 * S, [255, 255, 255], 1); disc(sp.x, sp.y, 6.5 * S, glow, 1, 5 * S, glow); }
    for (let i = 0; i < f.pin.length; i++) {
      const p = proj(c, pts[i + 1]); if (!p) continue; const st = f.pin[i]; const r = 15 * S * st.sc;
      disc(p.x, p.y, r + 3 * S, [255, 255, 255], 1);
      disc(p.x, p.y, r, st.pass ? [45, 140, 255] : st.on ? glow : [91, 97, 107], 1);
      digits(i + 1 + first, p.x, p.y, Math.max(1, Math.round(1.6 * S * st.sc)), st.on && !st.pass ? [17, 17, 17] : [255, 255, 255]);
      if (st.ro > 0) disc(p.x, p.y, (15 + 6) * S * st.rs, null, st.ro, 2 * S, [90, 184, 255]);
    }
    const fp = proj(c, pts[pts.length - 1]); if (fp && f.flag) { seg({ x: fp.x, y: fp.y, d: 0 }, { x: fp.x, y: fp.y - 40 * S, d: 0 }, 2.2 * S, [255, 255, 255], 1); for (let y = 0; y < 20; y++) for (let x = 0; x < 25; x++) blend(Math.round(fp.x + 1.5 * S + x * S * 0.9), Math.round(fp.y - 40 * S + y * S * 0.9), ((x / 5 | 0) + (y / 5 | 0)) % 2 ? [17, 17, 17] : [255, 255, 255], 1); }
    // 三团云(.m3cloud):黑幕退时 scale 1 → 2.6、opacity .9 → 0
    if (f.cloud && f.cloud.o > 0 && !opt.noClouds) {
      const C = [[0.3, 0.35, 0.55], [0.72, 0.5, 0.6], [0.45, 0.72, 0.5]];
      for (const [cx, cy, rr] of C) { const R = rr * OW * f.cloud.s; const X = cx * OW; const Y = cy * OH;
        for (let y = Math.max(0, Math.floor(Y - R)); y < Math.min(OH, Y + R); y += 1) for (let x = Math.max(0, Math.floor(X - R)); x < Math.min(OW, X + R); x++) { const d = Math.hypot(x - X, y - Y) / R; if (d < 1) blend(x, y, light ? [255, 255, 255] : [210, 214, 222], f.cloud.o * (1 - d * d) * 0.85); } }
    }
    // 暗角(.m3__edge)
    for (let y = 0; y < OH; y++) for (let x = 0; x < OW; x++) { const dx = x / OW - 0.5; const dy = y / OH - 0.55; const v = Math.max(0, Math.hypot(dx * 1.1, dy) - 0.42) * 1.2; if (v > 0) blend(x, y, bg, Math.min(0.55, v)); }
    return buf;
  }
  return { frames, speed, t0, t1, fps, frameAt: (i) => frame(t0 + Math.min(t1 - t0, i / fps * 1000 * speed)) };
}

function jpg(rgb, file) {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', OW + 'x' + OH, '-i', '-', '-q:v', '4', file], { input: rgb });
  if (r.status !== 0) throw new Error('jpg failed ' + r.stderr);
}

async function main() {
  const manifestFile = arg('manifest'); const imgFile = arg('img'); const out = arg('out');
  if (!manifestFile || !imgFile || !out) { console.error('usage: --manifest <id>.json --img <map>.jpg --out <dir> [--style CYBER --palette DEFAULT --id <id> --max 6 --fps 30]'); process.exit(2); }
  const manifest = JSON.parse(fs.readFileSync(manifestFile, 'utf8'));
  const id = arg('id', path.basename(manifestFile, '.json'));
  const look = { style: arg('style', 'STARDUST'), palette: arg('palette', 'DEFAULT') };
  const colors = LC.colorsFor(look); const kind = LC.luminance(colors.bg) > LC.luminance(colors.ink) ? 'light' : 'dark';
  const key = String(look.style).toLowerCase();
  fs.mkdirSync(out, { recursive: true });
  const image = loadImage(imgFile);
  const R = render({ manifest, image, colors, kind, fps: Number(arg('fps', 30)), max: Number(arg('max', 6)), noClouds: process.argv.includes('--no-clouds') });
  const mp4 = path.join(out, id + '-' + key + '.mp4');
  const ff = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', OW + 'x' + OH, '-r', String(R.fps), '-i', '-',
    '-c:v', 'libx264', '-preset', 'slow', '-crf', arg('crf', '27'), '-profile:v', 'high', '-level', '4.0', '-pix_fmt', 'yuv420p', '-threads', '1', '-x264-params', 'keyint=60:min-keyint=30', '-movflags', '+faststart', '-an', mp4], { stdio: ['pipe', 'inherit', 'inherit'] });
  const t = Date.now();
  for (let i = 0; i < R.frames; i++) {
    const f = R.frameAt(i);
    if (i === 0) jpg(f, path.join(out, id + '-' + key + '.jpg'));
    if (i === R.frames - 1) jpg(f, path.join(out, id + '-' + key + '-end.jpg'));
    if (!ff.stdin.write(f)) await new Promise((r) => ff.stdin.once('drain', r));
  }
  ff.stdin.end();
  await new Promise((r) => ff.on('close', r));
  const sz = (p) => (fs.statSync(p).size / 1024).toFixed(1) + ' KB';
  console.log(JSON.stringify({ id, look: key, kind, frames: R.frames, fps: R.fps, seconds: +(R.frames / R.fps).toFixed(2), timelineSpeed: +R.speed.toFixed(3), size: OW + 'x' + OH,
    mp4: sz(mp4), poster: sz(path.join(out, id + '-' + key + '.jpg')), end: sz(path.join(out, id + '-' + key + '-end.jpg')), renderSec: +((Date.now() - t) / 1000).toFixed(1) }));
}

if (require.main === module) main().catch((e) => { console.error(e && e.stack || e); process.exit(1); });
module.exports = { unproject, render, OW, OH, LW, LH };
