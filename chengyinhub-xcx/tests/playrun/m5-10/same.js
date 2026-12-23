#!/usr/bin/env node
'use strict';
// 和原型同输入同输出。要浏览器和原型分支（放哪见 side.js）：node tests/playrun/m5-10/same.js [--write]
// 在原型自己的网页里，把两边的函数喂同样的东西，数逐个比，画面逐像素比。
// --write 把原型算出来的数存成 golden.json，kit.test.js 不开浏览器也能比。
const fs = require('node:fs');
const path = require('node:path');
const { bundle } = require('../../../scripts/dice-shot/bundle.js');
const { loadChromium, serve, siteDir } = require('./side.js');

const LOOKS = ['stardust', 'paper', 'survival', 'cyber'];

function install() {
  const src = window.__play
    .replace("var mc = U.el('canvas').getContext('2d')", 'var mc = window.__mc || U.el("canvas").getContext("2d")')
    .replace('JN.play = {', 'JN._wear = wear; JN.play = {');
  const load = (mc) => {
    window.__mc = mc;
    const keep = JN.kinds;
    (0, eval)(src);
    window.JN.kinds = keep;
    return Object.assign({}, JN.pt);
  };
  const hash = (a) => {
    let h = 2166136261;
    const b = new Uint8Array(a.buffer, a.byteOffset, a.byteLength);
    for (let i = 0; i < b.length; i += 1) h = Math.imul(h ^ b[i], 16777619);
    return h >>> 0;
  };
  // 不靠真字体的量法：汉字一个字宽，别的半个
  const fake = { font: '', measureText(s) { const z = parseFloat(/([\d.]+)px/.exec(this.font)[1]); return { width: Array.from(s).reduce((n, c) => n + (c > '\u2e80' ? z : z / 2), 0) }; } };
  const TEXT = ['东方华尔街', '船笛响了，她跑下船去', '1871 年的海底电报 Great Northern，后来呢？', '座位空了，带子还在转。没有人把它取走，灯就一直亮到了天亮以前，谁也没说那是谁的。'];
  const PTS = [[20, 30], [180, 30], [180, 200], [60, 260]];
  window.SAME = { load, hash, fake, TEXT, PTS };
}

// 数：两边都算一遍，原型那边的留作 golden
function numbers() {
  const { hash, fake, TEXT, PTS, load } = window.SAME;
  const { u, mat, pack } = KITS;
  const bar = (w, h) => {
    const a = new Float32Array(w * h);
    for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) if ((Math.abs(y - h / 2) < 8 && x > 20 && x < w - 20) || (Math.abs(x - w / 2) < 7 && y > 16 && y < h - 16)) a[y * w + x] = 1;
    return a;
  };
  const xs = Array.from({ length: 41 }, (_, i) => i / 20 - 0.5);
  const run = (S) => {
    const o = {};
    o.clamp = xs.map(S.cl);
    o.smooth = xs.map((x) => S.sm(0.2, 0.7, x));
    o.hex = S.hx('#1C2a9f');
    o.lum = ['#000000', '#F2F2F0', '#2A2442'].map(S.lum);
    o.mixHex = [0, 0.3, 0.55, 1].map((t) => S.mx('#0b0b0f', '#FF9E7A', t));
    o.ease = [S.eo, S.ei, S.io, S.back].map((f) => xs.map(f));
    const s = { x: 0, v: 2 };
    o.spring = Array.from({ length: 30 }, (_, i) => S.spring(s, 1, 300, 15, i % 3 ? 0.0165 : 0.05));
    const q = S.noise();
    o.noise = [hash(q.fb), hash(q.wn), S.fb(700.5, -3), S.wn(-9.2, 1033)];
    const a = bar(120, 100);
    o.tube = hash(S.tube(a, 120, 100, 7));
    o.blur = hash(S.blur(bar(120, 100), 120, 100, 4, 3));
    const P = S.path(PTS, 24);
    o.path = [P.length, P.len, P[40], S.at(P, 200), S.cut(P, 50, 90)];
    o.pack = {};
    o.fit = {};
    ['stardust', 'paper', 'survival', 'cyber'].forEach((l) => ['default', 'red', 'yellow', 'blue', 'white'].forEach((p) => {
      const k = S.pack(KITS.colors.colors(l, p), l);
      o.pack[`${l}/${p}`] = { ff: k.ff, w: k.w, pal: k.pal, bl: k.bl, hot: k.hot, k: k.k, c: k.c, hv: k.hv, glow: k.glow, f: k.font(20) };
      if (p === 'default') o.fit[l] = TEXT.map((t, i) => { k.mc = fake; return S.fit(k, t, 300 - i * 30, 120, 48, 11); });
    }));
    return o;
  };
  const T = load(fake);
  const U = JN.u;
  const proto = run({ cl: U.cl, sm: U.sm, hx: U.hx, lum: U.lum, mx: U.mx, eo: T.eo, ei: T.ei, io: T.io, back: T.back, spring: T.spring, noise: U.noise, fb: U.fb, wn: U.wn, tube: JN.tube, blur: JN.blur, path: T.path, at: T.at, cut: T.cut, pack: JN.pack, fit: T.fit });
  const mine = run({ cl: u.clamp, sm: u.smooth, hx: u.hex, lum: u.lum, mx: u.mixHex, eo: u.ease.out, ei: u.ease.in, io: u.ease.io, back: u.ease.back, spring: u.spring, noise: u.noise, fb: u.fb, wn: u.wn, tube: mat.tube, blur: mat.blur, path: pack.path, at: pack.at, cut: pack.cut, pack: pack.pack, fit: pack.fit });
  const out = Object.keys(proto).map((k) => [k, JSON.stringify(proto[k]) === JSON.stringify(mine[k])]);
  return { out, proto };
}

// 画面：一个主题一页
async function pictures(look) {
  const { load, TEXT } = window.SAME;
  const T = load(null);
  const { mat, pack, stage, entry, colors } = KITS;
  const out = [];
  const px = (cv) => cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
  // 差多少：最大一个通道差几（0～255）、差得看得出来（>8）的像素占几成。先铺在灰底上再比，免得透明处的颜色误报
  const cmp = (name, A, B, limit) => {
    let mx = 0; let n = 0; let ink = 0; let base = null;
    for (let i = 0; i < A.length; i += 4) {
      let d = 0;
      for (let j = 0; j < 4; j += 1) d = Math.max(d, Math.abs(j < 3 ? (A[i + j] * A[i + 3] - B[i + j] * B[i + 3]) / 255 : A[i + 3] - B[i + 3]));
      if (base == null) base = A[0] + A[3];
      if (A[i] + A[i + 3] !== base) ink += 1;
      if (d > mx) mx = d;
      if (d > 8) n += 1;
    }
    out.push([name, n / (A.length / 4) <= (limit || 0) && (limit || mx <= 2), `最大差 ${mx.toFixed(1)}，看得出来的像素 ${(400 * n / A.length).toFixed(3)}%，画了东西的像素 ${(400 * ink / A.length).toFixed(1)}%`]);
  };
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const C = colors.colors(look, 'default');
  stage.stage(canvas(1, 1), { w: 1, h: 1, dpr: 1 }); // 底子要先开过一块画布才找得到网页
  const real = Math.random;

  // 字形：原型用 actualBoundingBox，浏览器量出来左右会多 1～2 像素；这里按真的墨迹量，所以比墨占的框和墨有多少
  ['船', '一', 'Q', '，'].forEach((ch) => [0, 1.06].forEach((st) => {
    const box = (a) => {
      const r = [240, 0, 240, 0, 0];
      a.forEach((v, i) => {
        const x = i % 240; const y = (i / 240) | 0;
        r[4] += v;
        if (v > 0.5) { r[0] = Math.min(r[0], x); r[1] = Math.max(r[1], x); r[2] = Math.min(r[2], y); r[3] = Math.max(r[3], y); }
      });
      return r;
    };
    const a = box(JN.glyph(ch, 240, 240, st)); const b = box(mat.glyph(ch, 240, 240, st));
    const d = Math.max(...[0, 1, 2, 3].map((i) => Math.abs(a[i] - b[i]))); const k = b[4] / a[4];
    out.push([`glyph ${ch} ${st}`, a[4] > 100 && d <= 3 && Math.abs(k - 1) < 0.04, `240 格里框最多差 ${d} 像素，墨量 ${(k * 100).toFixed(1)}%`]);
  }));

  // 材质：同样的字、同样的手势、同样的时间
  {
    const w = 480; const h = 360; let now = 5;
    const g = JN.glyph('船', 240, 240, 0);
    const fill = (m) => {
      const src = look === 'cyber' ? JN.tube(g, 240, 240, 8) : g;
      for (let y = 0; y < 240; y += 1) for (let x = 0; x < 240; x += 1) m.g[(y + 60) * w + x + 120] = src[y * 240 + x];
      for (let y = 0; y < h; y += 40) for (let x = 0; x < w; x += 1) m.l[y * w + x] = 1;
      for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) m.v[y * w + x] = Math.hypot(x - 300, y - 200) - 40;
      m.sync();
    };
    const o = { w, h, board: [60, 40, 360, 280], sheet: [30, 20, 420, 320] };
    const P = JN.Mat({ mat: look, C, now: () => now }, o);
    fill(P);
    const cv = canvas(10, 10);
    const st = stage.stage(cv, { w: w / 2, h: h / 2, dpr: 2, type: 'webgl', attrs: { preserveDrawingBuffer: true } });
    const M = mat.Mat({ C, now: () => now, rand: () => 0.5 }, Object.assign({ gl: st.gl }, o));
    fill(M);
    const low = canvas(10, 10);
    const st2 = stage.stage(low, { w: w / 2, h: h / 2, dpr: 2, type: 'webgl', attrs: { preserveDrawingBuffer: true } });
    const L = mat.Mat({ C, now: () => now, rand: () => 0.5 }, Object.assign({ gl: st2.gl, low: true }, o));
    fill(L);
    const shot = (name) => {
      const a = canvas(w, h); const b = canvas(w, h); const c = canvas(w, h);
      P.draw(now); a.getContext('2d').drawImage(P.can, 0, 0);
      M.draw(now); b.getContext('2d').drawImage(cv, 0, 0);
      L.draw(now); c.getContext('2d').drawImage(low, 0, 0);
      cmp(`Mat ${name}`, px(a), px(b));
      cmp(`Mat ${name} 低精度也编得过、画得出`, px(b), px(c), 0.02);
    };
    const go = (n) => { for (let i = 0; i < n; i += 1) { now += 0.0165; [P, M, L].forEach((m) => m.step(0.0165, now)); } };
    shot('没摸过');
    [P, M, L].forEach((m) => m.line(130, 80, 340, 280, true));
    go(20);
    shot('摸过一笔');
    out.push(['Mat cover', Math.abs(P.cover(() => true) - M.cover(() => true)) < 1e-6, `${P.cover(() => true).toFixed(4)} / ${M.cover(() => true).toFixed(4)}`]);
    if (look === 'cyber') { Math.random = () => 0.5; [P, M, L].forEach((m) => m.fail(() => true)); go(15); shot('灭灯'); go(50); [P, M, L].forEach((m) => m.strikeAll(200, 180)); Math.random = real; }
    [P, M, L].forEach((m) => { m.W = 0.5; m.I = 0.8; });
    go(25);
    shot('收尾一半');
    [P, M, L].forEach((m) => m.wipe((x) => x < 240)); go(2); shot('擦掉左半边');
    out.push(['WebGL 没报错', st.gl.getError() === 0, '']);
    M.free(); L.free(); st.free(); st2.free();
  }

  // 画风：排字、色块、线、做旧
  {
    const draw = (cv, F, S, extra) => {
      const c = cv.getContext('2d');
      c.setTransform(2, 0, 0, 2, 0, 0);
      TEXT.forEach((t, i) => F.text(c, S, F.fit(S, t, 330 - i * 40, 90, 44, 11), 195, 70 + i * 100, { r: i * 0.02, sx: 1 - i * 0.05, col: S.pal[i] }));
      for (let i = 0; i < 6; i += 1) F.shape(c, S, (q) => q.arc(50 + i * 58, 480, 24, 0, 7), i, {});
      const P = F.path([[20, 560], [180, 560], [180, 700], [360, 700]], 24);
      F.line(c, S, P, 5, S.hot);
      F.line(c, S, F.cut(P, 40, 200), 2, S.pal[1], { dash: [6, 4] });
      extra(c);
    };
    const a = canvas(780, 1688); const b = canvas(780, 1688);
    const A = JN.pack(C, look); const B = pack.pack(C, look, 2);
    draw(a, T, A, () => {}); draw(b, pack, B, () => {});
    cmp('fit text shape line', px(a), px(b));
    if (look === 'paper' || look === 'survival') {
      draw(a, T, A, (c) => JN._wear({ S: A, qf: 4, T: 9, clear: [[0, 440, 390, 30]] }, c));
      draw(b, pack, B, (c) => pack.worn(c, B, { frame: 4, clear: [[0, 440, 390, 30]] }));
      cmp('worn 做旧', px(a), px(b), 0.0005);
    }
  }

  // 进题：直接驱动原型的 JN.enter，和这里同一时刻的一帧比
  {
    const c0 = canvas(1, 1).getContext('2d');
    const from = [{ text: '管理员把那盘带子放在桌上，说它等了三十年。', x: 28, y: 380, w: 334, z: 17, lh: 30.6 }, { text: '盒子上没有名字，只有一行铅笔字：天亮以前，请交给她。', x: 28, y: 460, w: 334, z: 17, lh: 30.6 }];
    const story = entry.chars(c0, from, C);
    const lines = story[story.length - 1].ln + 1;
    ['spell', 'order', 'match', 'sorting', 'story', 'choice', 'image'].forEach((k) => {
      [0.1, 0.55, 0.7, 0.9, 1.05].forEach((t) => {
        let f; let cv; const T0 = 3; let now = T0;
        JN.enter({ now: () => now, mat: look, C, story, y0: 155, data: {}, root: { append(v) { cv = v; } }, kick(fn) { f = fn; } }, JN.entry[k], () => {});
        now = T0 + t; f(0, now);
        const mine = canvas(780, 1688);
        const r = entry.enter(k, mine.getContext('2d'), now - T0, story, entry.gait(look, { C, y0: 155 }));
        cmp(`进题 ${k} ${t}s 回 ${r}`, px(cv), px(mine));
      });
    });
    out.push(['chars 分行', lines === 4, `${lines} 行 ${story.length} 字`]);
  }
  return out;
}

async function main() {
  const write = process.argv.includes('--write');
  const dir = siteDir({});
  const srv = await serve(dir);
  const kit = path.join(__dirname, 'all.js');
  const browser = await loadChromium().launch({ executablePath: process.env.DICE_SHOT_BROWSER || undefined, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  let bad = 0;
  const say = (name, rows) => rows.forEach((r) => {
    if (!r[1]) bad += 1;
    console.log(`${r[1] ? 'ok  ' : 'FAIL'} ${name} ${r[0]}${r[2] ? `  ${r[2]}` : ''}`);
  });
  try {
    const open = async () => {
      const p = await browser.newPage({ viewport: { width: 1400, height: 900 } });
      await p.goto(`http://127.0.0.1:${srv.address().port}/index.html`);
      await p.waitForFunction(() => window.JN && JN.entry && JN.Mat);
      await p.evaluate((s) => { window.__play = s; }, fs.readFileSync(path.join(dir, '../../kit/play.js'), 'utf8'));
      await p.evaluate(bundle(kit, 'KITS'));
      await p.evaluate(install);
      await p.evaluate(() => document.fonts.load('80px CyMaShan', '船一Q'));
      return p;
    };
    const p = await open();
    const { out, proto } = await p.evaluate(numbers);
    say('数', out);
    if (write) fs.writeFileSync(path.join(__dirname, 'golden.json'), `${JSON.stringify(proto)}\n`);
    await Promise.all(LOOKS.map(async (l) => say(l, await (await open()).evaluate(pictures, l))));
  } finally {
    await browser.close();
    srv.close();
  }
  console.log(bad ? `${bad} 条不一样` : '全部一致');
  process.exitCode = bad ? 1 : 0;
}

main().catch((e) => {
  console.error(e.stack);
  process.exitCode = 1;
});
