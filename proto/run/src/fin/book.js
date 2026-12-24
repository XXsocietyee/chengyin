/* 护照。BOOK2.show(T, {back})：一整屏；BOOK2.prep(T)：上一屏先把图备好。【pass】任务书是 proto/run/PASSPORT.md，尺寸都从那里来。
   整屏一张画布，按屏幕原像素直接画，画一次就存住，静止时不重画。线全是路径，不经过贴图，放大也不糊。
   单位是 CSS 像素：页宽 W，页高 H，中缝在 y = 0，上页为负，页的左边是 x = 0。
   T.map 有真实街道的路线（现在只有示范线）才画地图；没有就不画，也不留空位 */
const BOOK2 = (() => {
  const TAU = Math.PI * 2, cl = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, mx = (a, b, u) => a + (b - a) * u, sm = (a, b, v) => { v = cl((v - a) / (b - a)); return v * v * (3 - 2 * v); };
  const cv = (w, q) => { const c = document.createElement('canvas'); c.width = Math.round(w); c.height = Math.round(q); return c; }, img = u => new Promise(r => { if (!u) return r(null); const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = u; }), beat = () => new Promise(r => setTimeout(r)), css = (v, a = 1) => `rgba(${v.map(q => Math.round(cl(q) * 255)).join(',')},${a})`;
  const SANS = '"PingFang SC","Noto Sans SC","Heiti SC","Microsoft YaHei",sans-serif';
  /* 大字用真的特黑：思源黑体 Heavy 裁出来的子集（assets/book/heavy.woff2，出处见那里的 SOURCES.md）。一行里有一个字不在子集里，整行就用系统最粗的，不混着排 */
  const HAVE = new Set('0123456789一七万三上下东两个中乐九乡书了二云五井京亭亮人仓仙以件伞低体佛信光入全八公六兰共关兴内军冬凤出分利前剧包化北区医十千半华单南博厂县友双口古台右号吃后和咖商啡四团园国图圃圆土圣地圳场坊坡坪城堂堤塔塘墙声处复夏外夜大天太失头子字学宁宅安官客室宫家宾宿对寺小局层居屋展山岛岩岭岸峰州工左巷市带平年幸广庆库店庙府廊建开弄影心忆思情想意成截房所报招放文斜断新方旅日旧早明星春晚晨最月有木术机杏村条杭松林果枫架柏柳栈树校株桂桃桥梅梦梯楼横正步武民水永汉江池沙没沪河油泉洇洞津洲浅海深清渡港湖湘湾溪滩潭火灯灰点爱牛牧物狮玉王环田电登白百的盐直着石码社神祠福秋稻窗站竹第签箱簿米粮紫红线终结绿羊美老肉育胜舍花苏苑茶草药荷莲菊菜营蓝虎行街衙西观览角解认记设谊谷走起超路车轮近远道那邮都酒里重野金钟铁银铺镇长门阁阳院陵隔雨雪雷青静面音顶领风食餐饭馆马高鱼鹤鹿麦黄黑龙'), fat = s => [...s].every(ch => HAVE.has(ch)) ? 'BkHei,' + SANS : SANS;
  let face = null; const hei = () => face || (face = new FontFace('BkHei', 'url(assets/book/heavy.woff2)', {weight: '900'}).load().then(f => { document.fonts.add(f); }).catch(() => { HAVE.clear(); }));
  const RATIO = 1.63, ROSE = {x: .168, y: .46, r0: .078, R: .2875, n: 26}, SEAL = {x: .683, y: .455, r: .225}, LEFT = .045;

  /* 机读字：自己画的单线字，4 × 6 的格子 */
  const OCR = {0: 'M1 0H3Q4 0 4 1V5Q4 6 3 6H1Q0 6 0 5V1Q0 0 1 0Z', 1: 'M.6 1.2L2.2 0V6M.4 6H4', 2: 'M0 1Q0 0 1 0H3Q4 0 4 1V2Q4 3 3 3.2L1 3.8Q0 4.2 0 5V6H4', 3: 'M0 0H4L1.8 2.4Q4 2.4 4 4.2Q4 6 2 6H1Q0 6 0 5', 4: 'M3 6V0L0 4.2H4', 5: 'M4 0H.5V2.6H2.6Q4 2.6 4 4.3Q4 6 2.6 6H1Q0 6 0 5', 6: 'M3.4 0Q0 1.2 0 4.2Q0 6 2 6Q4 6 4 4.3Q4 2.7 2.2 2.7Q.6 2.7 .1 3.9', 7: 'M0 0H4V1L1.6 6', 8: 'M2 0Q3.6 0 3.6 1.4Q3.6 2.8 2 2.8Q.4 2.8 .4 1.4Q.4 0 2 0ZM2 2.8Q4 2.8 4 4.4Q4 6 2 6Q0 6 0 4.4Q0 2.8 2 2.8Z', 9: 'M.6 6Q4 4.8 4 1.8Q4 0 2 0Q0 0 0 1.7Q0 3.3 1.8 3.3Q3.4 3.3 3.9 2.1', '<': 'M3.6 .8L.6 3L3.6 5.2', A: 'M0 6V2.4L2 0L4 2.4V6M0 4H4', C: 'M4 1Q4 0 3 0H1Q0 0 0 1V5Q0 6 1 6H3Q4 6 4 5', D: 'M0 0H2.4Q4 0 4 1.8V4.2Q4 6 2.4 6H0Z', E: 'M4 0H0V6H4M0 3H3', H: 'M0 0V6M4 0V6M0 3H4', I: 'M.6 0H3.4M2 0V6M.6 6H3.4', K: 'M0 0V6M4 0L.2 3.4M1.4 2.6L4 6', M: 'M0 6V0L2 2.8L4 0V6', N: 'M0 6V0L4 6V0', P: 'M0 6V0H2.8Q4 0 4 1.7Q4 3.4 2.8 3.4H0', S: 'M4 .9Q4 0 3 0H1Q0 0 0 1.4Q0 2.6 1 2.8L3 3.2Q4 3.4 4 4.6Q4 6 3 6H1Q0 6 0 5.1', T: 'M0 0H4M2 0V6', X: 'M0 0L4 6M4 0L0 6'};

  /* ---------- 1 纸：一片连着的淡虹彩。九个取色点按远近揉在一起；中缝两边由暗到亮 ---------- */
  const TINT = [[.0, .96, 0xd6cdf6], [.0, .5, 0xd8d1f9], [.02, .06, 0xe0e8f8], [.2, .46, 0xd1e2f7], [.46, .45, 0xcfe6f7], [.5, .92, 0xccdef5], [.7, .42, 0xd6f5ef], [.97, .5, 0xeaf6e6], [.96, .95, 0xddf6ea], [.97, .04, 0xf8ebdf], [.8, .06, 0xeff1e6]].map(([x, y, c]) => [x, y, c >> 16, c >> 8 & 255, c & 255]);
  function tint(u, v) { let r = 0, g = 0, b = 0, w = 0; for (const t of TINT) { const a = (u - t[0]) * 1.25, d = v - t[1], k = Math.exp(-(a * a + d * d) * 12) + 1e-5; r += t[2] * k; g += t[3] * k; b += t[4] * k; w += k; } return [r / w, g / w, b / w]; }
  const GUT = [.70, .69, .80];
  function paper(W, H, D) { const nx = 48, ny = 60, F = new Float32Array((nx + 1) * (ny + 1) * 3); for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const v = j / ny * 2 - 1, q = tint(i / nx, v > 0 ? v : 1 + v), p = v > 0 ? q : tint(i / nx, .96 + v * .9), k = (j * (nx + 1) + i) * 3; F[k] = p[0]; F[k + 1] = p[1]; F[k + 2] = p[2]; }
    const s = Math.min(1, 1.5 / D) * D, w = Math.round(W * s), q = Math.round(H * 2 * s), c = cv(w, q), x = c.getContext('2d'), M = x.createImageData(w, q), d = M.data; let o = 0, z = 1;
    for (let j = 0; j < q; j++) { const y = (j + .5) / q * 2 - 1, e = Math.abs(y) * H / W, a = cl(1 - e / (y < 0 ? .085 : .06)), dark = y < 0 ? Math.pow(a, 2.1) * 1.12 : Math.pow(a, 2.6) * 1.0, fy = (j + .5) / q * ny, J = Math.min(ny - 1, fy | 0), b = fy - J; for (let i = 0; i < w; i++) { const fx = (i + .5) / w * nx, I = Math.min(nx - 1, fx | 0), g = fx - I, k = (J * (nx + 1) + I) * 3, l = k + (nx + 1) * 3; z = z * 16807 % 2147483647; const n = z / 2147483647 - .5; for (let t = 0; t < 3; t++) { const v = (F[k + t] * (1 - g) + F[k + 3 + t] * g) * (1 - b) + (F[l + t] * (1 - g) + F[l + 3 + t] * g) * b; d[o++] = v + (GUT[t] * 255 - v) * dark + n; } d[o++] = 255; } }
    x.putImageData(M, 0, 0); return c; }

  /* ---------- 2 底线：满页横着的细波浪，像等高线，挨着的几条疏密会变，一根都不断 ---------- */
  const field = R => { const n = 32, N = Float32Array.from({length: n * n}, R), at = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = sm(0, 1, x - i), v = sm(0, 1, y - j), g = (a, b) => N[((b % n + n) % n) * n + (a % n + n) % n]; return mx(mx(g(i, j), g(i + 1, j), u), mx(g(i, j + 1), g(i + 1, j + 1), u), v) - .5; }; return at; };
  function smooth(x, P) { x.moveTo(P[0][0], P[0][1]); for (let i = 1; i < P.length - 1; i++) x.quadraticCurveTo(P[i][0], P[i][1], (P[i][0] + P[i + 1][0]) / 2, (P[i][1] + P[i + 1][1]) / 2); const l = P[P.length - 1]; x.lineTo(l[0], l[1]); }
  function waves(x, W, H, D, R) { const f = field(R), g = W * .008; x.beginPath(); for (let y = -H - W * .06; y < H + W * .06; y += g) { const P = []; for (let a = -4; a <= W + 5; a += W / 72) { const u = a / W, v = y / W; P.push([a, y + W * (f(u * 2.7 + 3, v * 6.5) * .046 + f(u * 6.5 + 11, v * 15 + 5) * .0155)]); } smooth(x, P); } x.lineWidth = Math.max(.8 / D, .34); x.stroke(); }

  /* ---------- 3 扭索花：一支笔不抬，26 瓣画一圈 ----------
     半径从 r0 到 R 来回走，角度在瓣的正中两边摆，摆幅 swing(t) 以「半个瓣距」为 1：
     里端正好是 1，挨着的两瓣在那儿碰成尖；往外先超过 1，两瓣交叉；过半以后小于 1，瓣和瓣分开，露出纸；到外端收成 0。
     里面的竖线是同一条式子乘上一个系数，横线是同一半径附近往外拱的弧 */
  const swing = t => (1 + 4.4 * t * Math.exp(-t / .13)) * Math.pow(Math.max(0, 1 - t * t * t), .56);
  function rose(x, c, W, D) { const {n, r0, R} = c, pt = (i, t, s) => { const r = mx(r0, R, t), q = (i + s * .5 * swing(t)) / n * TAU; return [c.x + Math.cos(q) * r, c.y + Math.sin(q) * r]; }, pen = (col, w) => { x.strokeStyle = col; x.lineWidth = Math.max(.8 / D, w); x.beginPath(); }, M = 40;
    pen('rgba(156,96,206,.20)', .3); for (let i = 0; i < n; i++) { for (const s of [-.7, -.36, 0, .36, .7]) for (let k = 0; k <= 26; k++) x[k ? 'lineTo' : 'moveTo'](...pt(i, mx(.24, .985, k / 26), s)); for (let j = 0; j < 13; j++) { const t = .33 + j * .05; for (let k = -6; k <= 6; k++) x[k > -6 ? 'lineTo' : 'moveTo'](...pt(i, Math.min(.995, t + .032 * (1 - k * k / 36)), k / 6)); } } x.stroke();
    pen('rgba(78,72,206,.58)', .46); for (let i = 0; i < n; i++) for (let k = 0; k <= M * 2; k++) { const u = k / M, out = u <= 1, t = (1 - Math.cos((out ? u : 2 - u) * Math.PI)) / 2; x[i || k ? 'lineTo' : 'moveTo'](...pt(i, t, out ? -1 : 1)); } x.closePath(); x.lineJoin = 'round'; x.stroke(); }

  /* ---------- 4 小图标：只有爪印和骰子，横竖对齐；颜色跟着那一处的虹彩走，第一眼看不见 ---------- */
  const HEX = Array.from({length: 6}, (_, i) => [Math.cos(i / 6 * TAU - TAU / 4), Math.sin(i / 6 * TAU - TAU / 4)]);
  /* 骰子只留轮廓和正面那个三角，和爪印一样是实心的 */
  function die(x, a, b, z) { x.beginPath(); HEX.forEach((p, i) => x[i ? 'lineTo' : 'moveTo'](a + p[0] * z, b + p[1] * z)); x.closePath(); for (const k of [.64, .44]) { [0, 2, 4].forEach((j, i) => x[i ? 'lineTo' : 'moveTo'](a + HEX[j][0] * z * k, b + HEX[j][1] * z * k)); x.closePath(); } x.fill('evenodd'); }
  function paw(x, a, b, z) { const e = (p, q, u, v, r) => { x.moveTo(a + p * z + u * z * Math.cos(r), b + q * z + u * z * Math.sin(r)); x.ellipse(a + p * z, b + q * z, u * z, v * z, r, 0, TAU); }; x.beginPath(); e(-.72, -.14, .2, .29, -.42); e(-.27, -.58, .21, .31, -.1); e(.27, -.58, .21, .31, .1); e(.72, -.14, .2, .29, .42); e(0, .36, .52, .42, 0); x.fill(); }
  function marks(x, W, H, D, skip) { const hue = u => u < .4 ? mix3([150, 120, 226], [84, 176, 214], sm(0, .4, u)) : u < .72 ? mix3([84, 176, 214], [96, 186, 140], sm(.4, .72, u)) : mix3([96, 186, 140], [206, 170, 84], sm(.72, 1, u)), mix3 = (a, b, u) => a.map((v, i) => mx(v, b[i], u)), z = W * .0165;
    for (let j = -6, y; y = (j + .5) * W * .1, j < 6; j++) for (let i = 0; i < 7; i++) { const a = W * (.05 + i * .15), q = Math.abs(y); if (q > H - z * 1.6 || skip(a, y)) continue; const v = 1 - q / H, c = hue(cl(a / W + (y < 0 ? .1 * v : .12 * (v - .5)))).map(Math.round).join(','); x.fillStyle = `rgba(${c},.075)`; ((i + j) & 1 ? paw : die)(x, a, y, z); } }

  /* ---------- 5 字：一种深墨 ---------- */
  const two = v => String(v).padStart(2, '0'), short = v => String(v).replace(/[（(].*$/, '').trim();
  /* 起点和终点写地点名，和上面的标题是一类。站上没有地点名、名字太长、两头写的是同一个，才退回章名。示范路线的样例字还是旧的（白塔渡口），改好以前先用外滩示范线的两个地名；改好以后这里自动让开 */
  const SAMPLE = {9900001: {old: '白塔渡口', ends: ['外白渡桥', '金陵东路渡口'], dice: [12, 20, 17]}};
  function names(T) { const s = T.stops, e = [s[0] || {}, s[s.length - 1] || {}], raw = (typeof S === 'object' && S && S.g && String(S.g.id) === T.id && S.stops) || [], P = e.map(q => short(q.place || ((raw[q.i] || {}).n || {}).addr || '')), ok = P.every(p => p && [...p].length <= 10) && P[0] !== P[1]; const q = SAMPLE[T.id]; return T.ends || (ok ? P : q && q.old === T.city ? q.ends : null) || e.map(q => short(q.name || T.name)); }
  const place = T => { const q = SAMPLE[T.id]; return q && q.old === T.city ? q.ends[1] : short(T.city || T.name); };
  function words(x, W, H, T, ink, km) { const at = W * LEFT, max = W * (SEAL.x - SEAL.r - .035) - at, N = names(T), done = T.stops.filter(s => s.done).length || T.stops.length; x.fillStyle = ink; x.textBaseline = 'alphabetic'; x.textAlign = 'left';
    /* 量着排：行的正中落在给定的高度上；两个地名差太多时，短的跟着小一点，看着是一对 */
    const row = (s, y, f, wt, font, gap) => { const set = () => { x.font = `${wt} ${f}px ${font}`; return [...s].reduce((w, ch) => w + x.measureText(ch).width + f * gap, -f * gap); }, w = set(); if (w > max) { f *= max / w; set(); } const m = x.measureText('国'), b = y + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2; let a = at + x.measureText(s[0]).actualBoundingBoxLeft; for (const ch of s) { x.fillText(ch, a, b); a += x.measureText(ch).width + f * gap; } };
    row(`第 ${done} 站 / 共 ${T.stops.length} 站`, H * .16, W * .0235, 500, SANS, .01); const fit = N.map(s => Math.min(W * .071, max / ([...s].length * .965))), lo = Math.min(...fit); N.forEach((s, i) => row(s, H * (i ? .54 : .34), Math.min(fit[i], lo * 1.2), 900, fat(s), -.035)); row(km ? `走了 ${km} 公里` : `走了 ${T.mins} 分钟`, H * .70, W * .0235, 500, SANS, .01); }
  function code(x, W, H, T, ink, m) { const D = T.dice || [], s = (`P<CHEIN<<${T.date.replace(/\D/g, '')}<<${two(T.stops.length)}ST<<${String(Math.round(m)).padStart(4, '0')}M<<${D.map(d => 'D' + two(d.v)).join('')}` + '<'.repeat(44)).slice(0, 40), q = W * .022, k = q / 6, a0 = W * LEFT, st = (W * (1 - LEFT * 2) - 4 * k) / (s.length - 1), P = new Path2D(); [...s].forEach((ch, i) => { if (OCR[ch]) P.addPath(new Path2D(OCR[ch]), new DOMMatrix([k, 0, 0, k, a0 + i * st, H * .895 - q / 2])); }); x.save(); x.globalAlpha = .6; x.strokeStyle = ink; x.lineWidth = W * .0024; x.lineCap = x.lineJoin = 'round'; x.stroke(P); x.restore(); }

  /* ---------- 9 真实街道和走过的路 ----------
     方位、先后、拐弯都照数据，不拉直；朝向听数据的 flip，和结尾那张地图一致。街道和水岸像铅笔稿，比扭索花还淡，铺在两页上，花和字压在它上面；
     走过的路用深墨，八站各一个小点。露在照片外面的那一段停在中缝下面，不碰字也不碰印 */
  const maps = {}, lines = T => { const k = T.map || 'demo'; return maps[k] || (maps[k] = fetch(`assets/rmap/${k}-lines.json`).then(r => r.ok ? r.json() : null).catch(() => null)); };
  const ROAD = {k: .000543, x: .45, y: .075}; /* 一米多大（页宽的倍数）；路线原点的 x；路线最低处的 y */
  const walked = (G, T) => { const n = T.stops.length, done = T.stops.filter(s => s.done).length || n, m = G.stops.length, i = n < 2 ? m - 1 : Math.min(m - 1, Math.round((done - 1) / (n - 1) * (m - 1))); return {end: G.stopAt[i], len: G.stopLen[i]}; };
  function road(x, W, H, D, G, T, ink) { const k = W * ROAD.k, f = G.flip ? -1 : 1, low = Math.min(...G.route.filter((_, i) => i % 2).map(n => n * f)), at = (e, n) => [W * ROAD.x + e * f * k, W * ROAD.y - (n * f - low) * k], go = P => { for (let i = 0; i < P.length; i += 2) x[i ? 'lineTo' : 'moveTo'](...at(P[i], P[i + 1])); }, {end} = walked(G, T), [bx] = at(G.bounds[f > 0 ? 2 : 0], 0), [, by] = at(0, G.bounds[f > 0 ? 1 : 3]);
    x.save(); x.lineJoin = x.lineCap = 'round'; /* 数据到头的右边和下边慢慢淡掉，不露出一刀切：先画在另一张上，再抹 */ const c = cv(W * D, H * 2 * D), y = c.getContext('2d'); y.setTransform(D, 0, 0, D, 0, H * D); y.lineJoin = y.lineCap = 'round';
    const v = (P, w, o) => { y.strokeStyle = `rgba(58,60,132,${o})`; y.lineWidth = Math.max(.8 / D, w); y.beginPath(); P.forEach(q => { for (let i = 0; i < q.length; i += 2) y[i ? 'lineTo' : 'moveTo'](...at(q[i], q[i + 1])); }); y.stroke(); }; v(G.streets.filter(s => s[0] >= 2).map(s => s[2]), .32, .17); v(G.streets.filter(s => s[0] < 2).map(s => s[2]), .5, .20); v(G.shore, .6, .24);
    y.globalCompositeOperation = 'destination-in'; for (const [x1, y1, a, b] of [[1, 0, bx - W * .34, bx - W * .02], [0, 1, by - H * .42, by - H * .02]]) { const g = y.createLinearGradient(x1 * a, y1 * a, x1 * b, y1 * b); g.addColorStop(0, '#000'); g.addColorStop(1, 'rgba(0,0,0,0)'); y.fillStyle = g; y.fillRect(0, -H, W, H * 2); } x.drawImage(c, 0, -H, W, H * 2);
    x.strokeStyle = 'rgba(58,60,132,.34)'; x.lineWidth = Math.max(.8 / D, .4); x.beginPath(); go(G.route); x.stroke(); x.strokeStyle = x.fillStyle = ink; x.lineWidth = W * .0025; x.beginPath(); go(G.route.slice(0, end * 2 + 2)); x.stroke();
    x.beginPath(); G.stops.forEach((s, i) => { if (G.stopAt[i] > end) return; const [u, q] = at(...s), r = W * .0054; x.moveTo(u + r, q); x.arc(u, q, r, 0, TAU); }); x.fill(); x.restore(); }

  /* ---------- 骰子：一颗二十面骰，像钢印压在纸里；中间那面是爪印，旁边三面是三次掷出的点数。没掷过就没有 ---------- */
  const seal20 = (x, W, H, T, D) => { const V = ((T.dice || []).length ? T.dice.map(d => d.v) : (SAMPLE[T.id] || {}).dice || []).slice(0, 3); if (!V.length) return; const z = W * .069, X = W * .402, Y = H * .738, P = HEX.map(p => [p[0] * z, p[1] * z]), Q = [[0, -.6], [.52, .3], [-.52, .3]].map(p => [p[0] * z, p[1] * z]);
    const F = [[Q[0], Q[1], P[1]], [Q[1], Q[2], P[3]], [Q[2], Q[0], P[5]], [Q[0], P[0], P[1]], [Q[0], P[0], P[5]], [Q[1], P[1], P[2]], [Q[1], P[2], P[3]], [Q[2], P[3], P[4]], [Q[2], P[4], P[5]], Q], mid = f => [0, 1].map(i => (f[0][i] + f[1][i] + f[2][i]) / 3), poly = f => { f.forEach((p, i) => x[i ? 'lineTo' : 'moveTo'](...p)); x.closePath(); };
    x.save(); x.translate(X, Y); x.rotate(-.12); x.lineJoin = 'round'; x.beginPath(); poly(P); x.fillStyle = 'rgba(220,230,249,.52)'; x.fill();
    F.forEach(f => { const [a, b] = mid(f), l = (-a * .6 - b * .8) / z; x.beginPath(); poly(f); x.fillStyle = l > 0 ? `rgba(255,255,255,${(.5 * l).toFixed(3)})` : `rgba(66,64,150,${(-.20 * l).toFixed(3)})`; x.fill(); });
    /* 压出来的棱：朝灯的一侧亮，背灯的一侧暗 */ const ridge = go => { for (const [o, c] of [[-.55, 'rgba(255,255,255,.95)'], [.4, 'rgba(62,60,150,.42)']]) { x.save(); x.translate(o * .8, o); x.strokeStyle = x.fillStyle = c; go(); x.restore(); } };
    ridge(() => { x.lineWidth = Math.max(1 / D, .55); x.beginPath(); F.forEach(poly); x.stroke(); }); const nums = [F[2], F[0], F[1]]; ridge(() => { x.font = `900 ${z * .33}px ${fat('1')}`; x.textAlign = 'center'; x.textBaseline = 'alphabetic'; V.forEach((v, i) => { const [a, b] = mid(nums[i]); x.fillText(v, a, b + z * .12); }); paw(x, 0, 0, z * .15); }); x.restore(); };

  /* ---------- 7 照片：米白边，影子又大又软，偏右下 ---------- */
  function print(x, W, D, im, s) { const w = s.w * W, q = s.q * W, b = W * .025; x.save(); x.translate(s.x * W, s.y * W); x.rotate(s.r * Math.PI / 180); x.fillStyle = '#f0ebe5';
    [[.046, .115, .40], [.026, .05, .34], [.006, .012, .20]].forEach(([o, r, a]) => { x.shadowColor = `rgba(34,22,78,${a})`; x.shadowOffsetX = W * o * .8 * D; x.shadowOffsetY = W * o * D; x.shadowBlur = W * r * D; x.fillRect(-w / 2, -q / 2, w, q); }); x.shadowColor = 'transparent';
    const iw = w - b * 2, iq = q - b * 2, k = Math.max(iw / im.width, iq / im.height), sw = iw / k, sh = iq / k; x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; x.drawImage(im, (im.width - sw) / 2, (im.height - sh) / 2, sw, sh, -iw / 2, -iq / 2, iw, iq);
    x.lineWidth = .5; x.strokeStyle = 'rgba(40,30,50,.16)'; x.strokeRect(-iw / 2, -iq / 2, iw, iq); let g = x.createLinearGradient(-w / 2, -q / 2, w / 2, q / 2); g.addColorStop(0, 'rgba(255,255,255,.16)'); g.addColorStop(.4, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(40,30,70,.07)'); x.fillStyle = g; x.fillRect(-w / 2, -q / 2, w, q); x.restore(); }
  /* 选两张最有东西的：颜色多、反差大；玩家自己拍的先用 */
  async function pick(T) { if (T.photos === null) return []; const U = [...new Set([...(T.photos || []), ...T.stops.map(s => s.pic)].filter(u => typeof u === 'string' && u))], A = (await Promise.all(U.slice(0, 12).map(img))).map((im, i) => { if (!im) return null; const c = cv(24, 24), x = c.getContext('2d', {willReadFrequently: true}); x.drawImage(im, 0, 0, 24, 24); const d = x.getImageData(0, 0, 24, 24).data; let s = 0, l = 0, l2 = 0, hot = 0; for (let j = 0; j < d.length; j += 4) { const M = Math.max(d[j], d[j + 1], d[j + 2]), m = Math.min(d[j], d[j + 1], d[j + 2]); s += M - m; if (m > 232) hot++; l += M; l2 += M * M; } const n = d.length / 4; return {im, i, v: s / n + Math.sqrt(Math.max(0, l2 / n - (l / n) ** 2)) * .8 - hot / n * 130 + (i < (T.photos || []).length ? 999 : 0)}; }).filter(Boolean); return A.sort((a, b) => b.v - a.v).slice(0, 2).sort((a, b) => b.i - a.i).map(a => a.im); }
  const SHOT = [{x: .262, y: -.387, w: .448, q: .572, r: -3}, {x: .731, y: -.377, w: .448, q: .572, r: 4}];
  /* 贴纸的两个位置：x、y 是中心（页宽的倍数，中缝是 0），w 是屏幕上的宽。src 填成品图的地址就换上去；成品图自带卷角和影子，这里不再加。空着就用现成的阿蓬占位 */
  const PETS = [{on: 1, src: '', act: 'cheer', f: 7, w: 97, ar: 606 / 720, rz: -6, dir: [.68, .73], x: .862, y: -.135}, {on: 1, src: '', act: 'sleep', f: 4, w: 106, ar: 720 / 652, rz: 5, dir: [.8, -.6], x: .125, y: -.19}];
  const sticker = async (q, D) => { if (q.src) return {q, im: await img(q.src)}; const s = STICK.pet(q.act, q.f, null, {dir: q.dir}), c = await STICK.face(s, q.w, D, {rz: q.rz, tilt: [0, 0]}); return {q, c}; };
  function stick(x, W, {q, im, c}) { const a = Math.max(q.w * .46, Math.min(q.x * W, W - q.w * .54)), b = Math.min(q.y * W, -q.w * .46); if (c) return x.drawImage(c, a - c.size / 2, b - c.size / 2, c.size, c.size); if (!im) return; x.save(); x.translate(a, b); x.rotate(q.rz * Math.PI / 180); x.imageSmoothingQuality = 'high'; x.drawImage(im, -q.w / 2, -q.w / q.ar / 2, q.w, q.w / q.ar); x.restore(); }

  /* ---------- 摆在哪 ---------- */
  const size = () => { const sw = ph().offsetWidth, sh = ph().offsetHeight, D = Math.min(3, Math.max(BOOK2.dpr || 0, devicePixelRatio || 1)), small = sh < 700, head = 118, W = Math.min(sw * .92, (sh - head - 40) / (2 / RATIO + .1)), H = W / RATIO; return {sw, sh, D, W, H, x: (sw - W) / 2, mid: head + W * .07 + H + Math.max(0, (sh - head - W * .07 - H * 2) * .38), small}; };
  const INK = [.122, .176, .667]; /* 纸本的墨：深靛，鲜一点 */
  /* 另外三套的墨跟着背景走：同一个色相，压到很深。白纸上至少 8 倍对比 */
  const inkOf = t => { const h = t.h, f = (s, l) => { const k = n => (n + h / 30) % 12, a = s * Math.min(l, 1 - l); return [0, 8, 4].map(n => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1))); }; return f(.78, h > 40 && h < 200 ? .2 : .33); };
  const box = (x, a, b, w, q, r) => { x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + q, r); x.arcTo(a + w, b + q, a, b + q, r); x.arcTo(a, b + q, a, b, r); x.arcTo(a, b, a + w, b, r); x.closePath(); };

  async function paint(T, Z) { const {sw, sh, D, W, H} = Z, ms = {}; let t0 = performance.now(); const lap = n => { const t = performance.now(); ms[n] = Math.round(t - t0); t0 = t; };
    const [, tone, desk, ps, G, ...pets] = await Promise.all([hei(), DESK.tone(T), DESK.paint(T, sw, sh, D), BOOK2.bare ? [] : pick(T), lines(T), ...(BOOK2.bare || T.pet == null ? [] : BOOK2.PETS.filter(q => q.on).map(q => sticker(q, D)))]); lap('等图');
    const c = cv(sw * D, sh * D), x = c.getContext('2d'), ink = css(T.look === 'paper' ? INK : inkOf(tone)), E = W * .013; x.drawImage(desk, 0, 0, c.width, c.height); x.setTransform(D, 0, 0, D, Z.x * D, Z.mid * D);
    /* 护照的影子：往右下，又大又软；贴着边再来一层紧的 */
    x.fillStyle = '#170622'; [[.022, .07, .05, .46], [.006, .012, .02, .30]].forEach(([a, b, r, k]) => { x.shadowColor = `rgba(8,3,26,${k})`; x.shadowOffsetX = W * a * D; x.shadowOffsetY = W * b * D; x.shadowBlur = W * r * D; box(x, -E, -H - E, W + E * 2, H * 2 + E * 2, W * .04); x.fill(); }); x.shadowColor = 'transparent';
    x.save(); box(x, 0, -H, W, H * 2, W * .03); x.clip(); x.imageSmoothingQuality = 'high'; x.drawImage(paper(W, H, D), 0, -H, W, H * 2); lap('纸'); await beat(); t0 = performance.now();
    x.globalCompositeOperation = 'multiply'; { const g = x.createLinearGradient(0, H * .3, W, -H * .3); [[0, '138,112,214'], [.38, '84,146,214'], [.62, '72,170,168'], [.84, '112,172,118'], [1, '196,156,92']].forEach(([p, q]) => g.addColorStop(p, `rgba(${q},.135)`)); x.strokeStyle = g; } waves(x, W, H, D, rng(T.seed + 7)); lap('底线');
    const len = G ? walked(G, T).len : (T.km || 0) * 1000; if (G) road(x, W, H, D, G, T, ink); lap('路线');
    rose(x, {n: ROSE.n, x: ROSE.x * W, y: ROSE.y * H, r0: ROSE.r0 * W, R: ROSE.R * W}, W, D); lap('扭索'); await beat(); t0 = performance.now();
    const inBox = (a, y) => y > 0 && (a < W * .45 && y > H * .1 && y < H * .76 || y > H * .83 || Math.hypot(a - SEAL.x * W, y - SEAL.y * H) < SEAL.r * W + W * .012); marks(x, W, H, D, inBox); lap('图标');
    x.globalCompositeOperation = 'source-over'; /* 6 印：墨盖得住底下的线 */ const s = cv(SEAL.r * 2 * W / .96 * D, SEAL.r * 2 * W / .96 * D), z = s.width / D; STAMP.draw(s, {stop: names(T)[1], date: T.date, route: T.name, ink, font: fat, seed: T.seed, mark: 'paw', ghost: !!BOOK2.ghost}); x.drawImage(s, SEAL.x * W - z / 2, SEAL.y * H - z / 2, z, z); lap('印');
    x.globalCompositeOperation = 'source-over'; seal20(x, W, H, T, D); words(x, W, H, T, ink, G ? (len / 1000).toFixed(1) : T.km); code(x, W, H, T, ink, len); x.restore();
    /* 纸边和封皮边：朝灯的左上各一道细亮，看得出是一叠纸压在硬壳里 */
    { const g = x.createLinearGradient(0, -H, W * .8, H * .6); g.addColorStop(0, 'rgba(255,255,255,.95)'); g.addColorStop(.6, 'rgba(255,255,255,.25)'); g.addColorStop(1, 'rgba(120,112,160,.55)'); x.strokeStyle = g; x.lineWidth = .7; box(x, .35, -H + .35, W - .7, H * 2 - .7, W * .03); x.stroke(); const q = x.createLinearGradient(-E, -H, W, H); q.addColorStop(0, 'rgba(178,150,226,.62)'); q.addColorStop(.5, 'rgba(150,120,210,.12)'); q.addColorStop(1, 'rgba(150,120,210,.05)'); x.strokeStyle = q; x.lineWidth = .8; box(x, -E + .4, -H - E + .4, W + E * 2 - .8, H * 2 + E * 2 - .8, W * .04); x.stroke(); } lap('字');
    ps.forEach((im, i) => print(x, W, D, im, SHOT[i])); if (pets.length) { pets.forEach(p => stick(x, W, p)); STICK.free(); } if (G) { x.setTransform(D, 0, 0, D, 0, 0); x.font = `400 9px ${SANS}`; x.fillStyle = 'rgba(255,255,255,.42)'; x.textAlign = 'center'; x.fillText('© OpenStreetMap 贡献者', sw / 2, sh - (Z.small ? 12 : 30)); } lap('照片');
    return {c, tone, ink, ms}; }

  /* 上一屏先备好。同一趟只做一次，留最近两趟 */
  const baked = new Map();
  function prep(T) { const Z = size(), key = [T.id, T.look, T.pal, T.cover, T.date, names(T), T.stops.length, T.km, (T.dice || []).map(d => d.v), (T.photos || []).length, Z.sw, Z.sh, Z.D, BOOK2.bare, BOOK2.ghost, PETS.map(q => q.on + q.src)].join('|'); if (!baked.has(key)) { if (baked.size > 1) baked.delete(baked.keys().next().value); const p = paint(T, Z); baked.set(key, p); p.catch(() => baked.delete(key)); } return baked.get(key); }

  let cur = null; const kill = () => { if (!cur) return; cur.dead = 1; removeEventListener('keydown', cur.key, true); cur = null; };
  async function open(T, o = {}) { kill(); clearLayers(); setLook(S.fam, S.pal); ph().classList.remove('light-sb'); const s = screen('bk-scr'), me = cur = {s, T}, Z = size(); DESK.tone(T).then(t => { s.style.background = css(t.rgb); }); s._cleanup = () => { if (cur === me) kill(); };
    me.leave = () => { if (me.out) return; me.out = 1; o.back && o.back(); }; me.key = e => { if (e.key === 'Escape' && o.back) { e.preventDefault(); me.leave(); } }; addEventListener('keydown', me.key, true); let x0 = null; s.addEventListener('pointerdown', e => { if (o.back && e.clientX - s.getBoundingClientRect().left < 22) x0 = e.clientX; }); s.addEventListener('pointermove', e => { if (x0 != null && e.clientX - x0 > 56) { x0 = null; me.leave(); } }); ['pointerup', 'pointercancel'].forEach(n => s.addEventListener(n, () => { x0 = null; }));
    const B = await prep(T); if (me.dead) return; me.bake = B.ms; const c = B.c, d = T.date.split('.'), hd = document.createElement('h1'); c.className = 'bk-gl'; hd.className = 'bk-n'; hd.innerHTML = '<b data-noink></b><b data-noink></b>'; hd.dataset.noink = ''; /* 自动补对比度的看不见画布底色，会把白字改黑 */ hd.children[0].textContent = place(T); hd.children[1].textContent = `${+d[1]}月${+d[2]}日`; hd.style.top = Z.mid - Z.H - Z.W * .06 - 22 - 26 + 'px'; s.append(c, hd); me.ready = 1; return me; }
  const show = (T, o) => open(T, o).catch(e => console.error('book', e.stack || e));
  return {show, prep, kill, dpr: 0, bare: 0, ghost: 0, PETS, SEAL, get cur() { return cur; }};
})();
