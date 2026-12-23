/* 骰子的颜色跟着主题里选的那一种走：b 骰子，n 数字，e 棱。默认的星尘是白骰子白数字，靠刻痕看清。
   掷过了数字变绿，没过变红；骰子本身就是红的、绿的，就翻成白的再变，免得看不出来。 */
const DSKIN = (() => {
  const T = {
    stardust: {default: ['#e6e9ef', '#ffffff', '#ffffff'], blue: ['#1f6a5a', '#e6fff6', '#9fe3cf'], red: ['#b3322b', '#ffeadf', '#ffb9a4'], yellow: ['#e2ad35', '#2b1d05', '#fff0bf'], white: ['#1b1c21', '#ffffff', '#8a8f9c'], xmas: ['#a81f2b', '#ffe3a1', '#ffd27a']},
    paper: {white: ['#26231f', '#f4ecdb', '#a59a86'], red: ['#b23a2a', '#fff1dc', '#ffc7ae'], yellow: ['#f6ebcf', '#5a2c16', '#a9824f'], blue: ['#27405f', '#f3e7cd', '#a9bcd2'], default: ['#17130f', '#e4b850', '#b98f35']},
    survival: {yellow: ['#c98f45', '#23170a', '#ffe0ad'], blue: ['#27475f', '#eef8ff', '#9cc3dc'], default: ['#373c43', '#ffd54a', '#98a1ab'], red: ['#9a4a28', '#ffe6c9', '#e9a37b'], white: ['#a3a9ac', '#14181a', '#e8ecee']},
    cyber: {white: ['#f4f5f8', '#e6256b', '#ff8fb8'], blue: ['#16263c', '#86d8ff', '#4aa8e0'], red: ['#331628', '#ff9dba', '#ff5f8f'], yellow: ['#35200f', '#ffbe57', '#ff8a3c'], default: ['#12151d', '#ff7bcb', '#5fe3ff']}
  }, OK = '#22b455', NO = '#ff3b30';
  const rgb = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)), lum = c => { const q = rgb(c).map(v => { v /= 255; return v <= .04 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }); return .2126 * q[0] + .7152 * q[1] + .0722 * q[2]; }, con = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); }, mx = (a, b, t) => '#' + rgb(a).map((v, i) => Math.round(v + (rgb(b)[i] - v) * t).toString(16).padStart(2, '0')).join('');
  const now = () => { const f = T[S && S.fam] || T.stardust; return f[S && S.pal] || f.default || Object.values(f)[0]; };
  /* 掷完以后：数字换颜色，底子看不清就翻白 */
  const res = (k, ok) => { const c = ok ? OK : NO, hue = q => { const [r, g, b] = rgb(q), m = Math.max(r, g, b), n = Math.min(r, g, b); return m - n > 40 ? (r === m ? 'r' : g === m ? 'g' : 'b') : ''; }, b = con(k[0], c) < 2.6 && lum(k[0]) < .7 || hue(k[0]) === (ok ? 'g' : 'r') ? '#f3f1ed' : k[0]; return [b, lum(b) > .4 ? (ok ? '#12883b' : '#e0251b') : c, mx(b, c, .55)]; };
  /* 故事里那颗小骰子用同一套，写成变量 */
  const vars = () => { const p = ph(); if (!p || !S) return; const set = (s, k) => { p.style.setProperty('--d' + s + '1', k[0]); p.style.setProperty('--d' + s + '2', mx(k[0], lum(k[0]) > .55 ? '#8891a3' : '#ffffff', lum(k[0]) > .55 ? .18 : .16)); p.style.setProperty('--d' + s + 'n', k[1]); p.style.setProperty('--d' + s + 'e', lum(k[0]) > .55 && lum(k[2]) > .55 ? '#8d95a6' : k[2]); }; const k = now(); set('', k); set('y', res(k, 1)); set('x', res(k, 0)); };
  /* 二十个面画在一张贴图上。数字和骰子一个颜色时，靠左上暗、右下亮的刻痕把它压出来 */
  function tex(cv, k, X3) { const w = 1024, x = cv.getContext('2d'); cv.width = cv.height = w; x.fillStyle = k[0]; x.fillRect(0, 0, w, w); x.textAlign = 'center'; x.textBaseline = 'middle'; const soft = con(k[0], k[1]) < 2.2, dark = mx(k[0], '#1b2233', .62);
    for (let i = 0; i < 20; i++) { const cx = (i % 5 + .5) * w / 5, cy = (Math.floor(i / 5) + .5) * w / 4, t = String(i + 1); x.save(); x.translate(cx, cy + 6); x.scale(.8, 1); x.font = '800 ' + (i > 8 ? 92 : 108) + 'px -apple-system,"PingFang SC",sans-serif'; const put = (dx, dy) => { x.fillText(t, dx, dy); if (i === 5 || i === 8) x.fillRect(-26 + dx, 46 + dy, 52, 9); };
      if (soft) { x.lineJoin = 'round'; x.strokeStyle = dark; x.lineWidth = 7; x.globalAlpha = .55; x.strokeText(t, 0, 0); x.globalAlpha = 1; x.shadowColor = dark; x.shadowBlur = 7; x.shadowOffsetX = 5; x.shadowOffsetY = 6; x.fillStyle = dark; put(1.5, 2); x.shadowColor = 'transparent'; x.fillStyle = '#fff'; put(0, 0); } else { x.fillStyle = k[1]; put(0, 0); } x.restore(); } }
  /* 给场里那颗骰子换上。返回一个能再换一次的把手 */
  function wear(X) { const t = X.toy; if (!t || !t.ico) return null; const T3 = X.T3, m = t.m, cv = document.createElement('canvas'), k = now(), ln = m.children.find(c => c.isLineSegments); tex(cv, k); const mp = new T3.CanvasTexture(cv); mp.anisotropy = 4; if ('encoding' in mp && m.material.map) mp.encoding = m.material.map.encoding; if ('colorSpace' in mp && m.material.map) mp.colorSpace = m.material.map.colorSpace; const glow = lum(k[0]) < .06; m.material = new T3.MeshLambertMaterial({map: mp, emissive: new T3.Color('#ffffff'), emissiveMap: mp, emissiveIntensity: glow ? .55 : .12}); const dim = q => m.material.color.setScalar(lum(q[0]) > .2 ? .6 : .85); dim(k); const edge = (q, a) => { if (ln) { ln.material.color.set(q); ln.material.opacity = a; } }, light = q => lum(q[0]) > .55; edge(light(k) ? mx(k[0], '#4a5468', .55) : k[2], light(k) ? .8 : .7);
    return {k, done(ok) { const r = res(k, ok); tex(cv, r); dim(r); mp.needsUpdate = true; m.material.emissiveIntensity = Math.max(.3, m.material.emissiveIntensity); edge(r[2], .9); }, free() { mp.dispose(); m.material.dispose(); }}; }
  /* 立体那颗怎么画、里面是什么光。kind：0 一团星尘，1 灯笼纸，2 余烬，3 灯管；颜色仍从上面那张表来 */
  const LOOK = {stardust: [0, '#cfe0ff'], paper: [1, '#ffb45c'], survival: [2, '#ff7a2a'], cyber: [3, '#7fe6ff']}, GOLD = '#ffc233', GREEN = {0: '#3dff86', 1: '#6fe07a', 2: '#4dff8a', 3: '#35ff9a'}, REDS = {0: '#ff4a3d', 1: '#ff5238', 2: '#ff3a22', 3: '#ff3b52'};
  /* 幸运：前四颗是没反光的铜，一颗比一颗暖、亮；第五颗才是金。每套自己的金：星芒、烫金、熔金、金线路 */
  const LUCK = [['#b98a7c', '#d28d6c', '#ea9358', '#ff9c4a', '#ffd257'], ['#b0826a', '#c9835a', '#e0854a', '#f58c42', '#f0bd4a'], ['#b27f6c', '#cf7f58', '#ea8044', '#ff8636', '#ffbe32'], ['#b88492', '#d8867e', '#f28a66', '#ff9552', '#ffc926']], LGLOW = ['#ffd766', '#ffc64a', '#ffb325', '#ffcb2e'];
  const look = () => { const k = now(), [kind, g] = LOOK[S && S.fam] || LOOK.stardust, pale = lum(k[0]) > .5, wht = pale && lum(k[1]) > .6; let ink = k[1]; for (let i = 0; i < 12 && !wht && con(mx(k[0], '#000000', .3), ink) < 3.8; i++) ink = mx(ink, pale || lum(k[0]) > .25 && lum(ink) < lum(k[0]) ? '#000000' : '#ffffff', .12);   // 没亮的时候，数字对那一面至少 3:1
    return {kind, dk: wht ? .555 : .8, base: k[0], ink, edge: k[2], glow: g, ok: GREEN[kind], no: REDS[kind], crit: GOLD, luck: LUCK[kind], gold: LUCK[kind][4], lglow: LGLOW[kind]}; };
  const _fn = finale; finale = function () { vars(); return _fn.apply(this, arguments); };
  const _oc = openChapter; openChapter = function () { vars(); return _oc.apply(this, arguments); };
  /* 宠物模式路上那颗也一样 */
  const g = (PLAY3.GAMES || []).find(q => q.k === 'd20'); if (g) { const run = g.run; g.run = function (X) { const sp = X.spawn; X.spawn = (...a) => { const r = sp.apply(X, a); if (a[1] === 20) wear(X); return r; }; return run.apply(this, arguments); }; }
  return {T, OK, NO, now, look, res, wear, vars};
})();
