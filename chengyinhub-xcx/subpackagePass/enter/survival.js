/* 末世进场：票夹是一张湿纸，被撕开，票让风带着走，天边有火，票落到脚边。照网页 finale/in-survival 6cf2ad97 搬。
  前半在票夹页，后半在游戏页，各一块画布，画的是同一个世界，只由时间决定。不碰 wx，要的都从 o 来：
   gl w h make(w,h) rest() 见 MOVE.md；画的时候看画布真的多大
   page  {canvas 整屏的票夹, boxes}。票是 card0。后半只拿它画路上那张票
   die   两种都认：[{src, box: {x, y, w, h}, uv}]，远的在前，烤好的图（和星尘同一份）；或 run-die/engine 的 {createScene, makeDie, restDie, need}，用这块画布现烤。没有就不画
   maps  六张底图，外面取好、解好码：{crumple, shade, wet, tear, ridge, fibre}，文件名见 FILES。front 六张都要，back 和 cover 只要 MAPS.back 那两张；少了就抛 code 'enter-maps'（没备好）
   half  只有 cover 用：备好的前半，有它就不用另备一套
   buddy {draw(ctx, 毫秒, 上次的记号) → 记号}：往 512 见方的画布上画阿蓬待机那一格，脚在 (256, 约 453)，记号没变就不用重画；或 {src, cols, w, h, frames}（和星尘同一份），来回放。两种都可以再带 now()：掷骰屏那只此刻演到哪一格，见下面
   pal   配色；touch 手指 {down, x, y}，可以不给；lite {hide: 纸没撕开前不画底下的路}，不给就是全开
  减弱动态、没开掷骰、手机给不了要的东西时 front / back 给回 null，走 0.4 秒淡入。 */
const {sg, tex, into, quad, prog, sheets} = require('./survival-gl.js'), T = require('./survival-time.js'), Cells = require('./pet-cells.js'), Paper = require('./survival-paper.js'), World = require('./survival-world.js');
/* 掷骰那一屏的底色和字色（playrun/skins 的 bg、ink，测试里对着比），天气照网页 */
const SKIN = {default: ['#0E1012', '#E4E7E9', 'storm'], red: ['#1C0A0A', '#F3E3E0', 'sand'], yellow: ['#2A1D0C', '#FFF2DC', 'clear'], blue: ['#111A14', '#EAF0E6', 'snow'], white: ['#E3E9EE', '#14202B', 'fog']}; /* ds-ok 画布里的颜色 */
const rgb = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)), skin = pal => { const [b, i, weather] = SKIN[pal] || SKIN.default; return {bg: rgb(b), ink: rgb(i), weather}; };
const PET = 62 / 12 * 1000 /* 阿蓬待机一个来回 */, RATE = (World.LAND - World.V0) / (T.LAND - T.NEAR), UNIT = {crumple: 6, shade: 7, wet: 8, tear: 9, ridge: 12, fibre: 13};
/* 第 t 毫秒走到哪：看见阿蓬以后匀着走近；往回倒推，越早走得越慢 */
const where = t => t >= T.NEAR ? Math.min(World.LAND, World.V0 + (t - T.NEAR) * RATE) : World.V0 - .25 * (1 - Math.exp((t - T.NEAR) * RATE / .25));
/* 盖布揭开 ms 毫秒以后该画第几毫秒：从停着的那一格慢慢起步，约半秒回到原来的快慢 */
const after = ms => T.HAND + Math.max(0, ms) - 260 * (1 - Math.exp(-Math.max(0, ms) / 260));
/* 手机给不给得了：细边要求导，前半要 14 个贴图位 */
function fits(o) {
 if (!o || !o.gl || o.reduced || o.diceOn === false) return false;
 try { return !!o.gl.getExtension('OES_standard_derivatives') && o.gl.getParameter(o.gl.MAX_COMBINED_TEXTURE_IMAGE_UNITS) >= 14 && o.gl.getParameter(o.gl.MAX_TEXTURE_IMAGE_UNITS) >= 8; } catch (e) { return false; }
}
const ticket = o => { const b = o.page && o.page.boxes || [], k = b.find(x => x.id === 'card0') || {x: o.w * .115, y: o.h * .5 - o.w * .58, w: o.w * .77, h: o.w * 1.153}; return {x: k.x, y: k.y, w: k.w, h: k.h, r: k.r || k.w * 54 / 577}; };
const kit = o => ({gl: o.gl, W: o.w, H: o.h, trash: [], bytes: 0, shots: 0});
const off = G => { while (G.trash.length) G.trash.pop()(); };
/* 六张底图放线上，外面取好、解好码再传进来：o.maps = {名字: 图片}。FILES 是线上的文件名，MAPS 是哪一半要哪几张（盖布和后半一样）。
  少一张、坏一张就抛「没备好」，什么都还没建，外面走短版 */
const FILES = {crumple: 'crumple-3f891b04.webp', shade: 'shade-096f2c7d.webp', wet: 'wet-18b3be25.webp', tear: 'tear-0f352685.webp', ridge: 'ridge-6b1e25bd.webp', fibre: 'fibre-c5833421.webp'}, MAPS = {front: ['crumple', 'shade', 'wet', 'tear', 'ridge', 'fibre'], back: ['crumple', 'wet']};
function need(o, half) { const m = o.maps || {}, bad = MAPS[half].filter(n => !(m[n] && m[n].width > 0 && m[n].height > 0)); if (bad.length) throw Object.assign(new Error('没备好：末世底图 ' + bad.join(' ')), {code: 'enter-maps', bad}); }
async function maps(G, o, half) { for (const n of MAPS[half]) { if (n === 'wet') split(G, o); else tex(G, UNIT[n], o.maps[n]); await o.rest(); } }
/* 水渍那张是三条灰的左右并排（混成彩色再压，墨道会串到别的通道里，天上多出白道子）：上来先合回红、绿、蓝 */
function split(G, o) {
 const {gl} = G, m = o.maps.wet, w = Math.round(m.width / 3), h = m.height, t = tex(G, UNIT.wet, {w, h}), S = kit(o);
 try {
  tex(S, 15, m); const p = prog(S, 'attribute vec2 aP;varying vec2 vU;void main(){vU=aP*.5+.5;gl_Position=vec4(aP,0.,1.);}', 'precision highp float;varying vec2 vU;uniform sampler2D uS;float f(float i){return texture2D(uS,vec2((vU.x+i)/3.,vU.y)).r;}void main(){gl_FragColor=vec4(f(0.),f(1.),f(2.),1.);}', ['aP'], '水渍');
  into(S, t, w, h, false, () => { gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.useProgram(p); gl.uniform1i(p.u.uS, 15); quad(S); });
 } finally { off(S); }
}
/* 两颗骰子：掷骰那一屏自己的，在这块画布上烤成两张。先画大一倍再缩，边才不起锯齿 */
async function dice(G, o) {
 const {gl, W, H} = G, D = Math.min(2, Math.max(1, gl.drawingBufferWidth / W)), k = Math.min(2 * D, 4096 / H, gl.getParameter(gl.MAX_TEXTURE_SIZE) / H), w = Math.round(W * D), h = Math.round(H * D);
 if (!o.die) return;
 const blit = prog(G, 'attribute vec2 aP;varying vec2 vU;uniform vec4 uV;void main(){vU=mix(uV.xy,uV.zw,aP*.5+.5);gl_Position=vec4(aP,0.,1.);}', 'precision mediump float;varying vec2 vU;uniform sampler2D uS;void main(){gl_FragColor=texture2D(uS,vU);}', ['aP'], '骰子');
 /* 把第 15 位上那张的 uv 那块，画到第 i 颗的整屏图里 (x, y, 宽, 高)，都从左上角算 */
 const put = (i, uv, x, y, a, b) => { const t = tex(G, 4 + i, {w, h}); into(G, t, w, h, false, () => { gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.viewport(x, y, a, b); gl.useProgram(blit); gl.uniform1i(blit.u.uS, 15); gl.uniform4f(blit.u.uV, ...uv); quad(G); }); };
 if (Array.isArray(o.die)) {
  if (o.die.length < 2) return;
  for (const [i, q] of o.die.slice(0, 2).entries()) { const b = q.box, one = kit(o), s = q.src; tex(one, 15, s.data ? {w: s.w, h: s.h, data: s.data} : s, {pre: !s.data}); put(i, q.uv || [0, 0, 1, 1], b.x * D, b.y * D, b.w * D, b.h * D); off(one); await o.rest(); }
  G.dice = true; return;
 }
 const cv = {width: 1, height: 1, getContext: () => gl}, S = o.die.createScene({canvas: cv, W, H, dpr: k, look: 'survival', pal: o.pal || 'default', reduced: true, clock: {now: () => 0, raf: () => 0, caf() {}}, canvas2d: o.make});
 S.resize(W, H, k); if (cv.height < H * k - 2) { cv.width = Math.floor(W * k); cv.height = Math.floor(H * k); } await o.rest();
 const v = S.view, F = v.dist(v.Y(.40));
 const big = kit(o), t0 = tex(big, 15, {w: cv.width, h: cv.height});
 for (const [i, set] of [[0, {n: o.die.need || 11, x: W * (F - 5) / v.f * .25, d: F - 5, scale: 1.34}], [1]]) {
  const d = i ? o.die.makeDie(S, {}) : o.die.restDie(S, set); d.body.U.t = 12; /* 裂纹的钟引擎里是随机的，两半各烤一次，要烤出同一张 */ d.heat(i ? .1 : .8); if (d.seen) d.seen(); /* 等着扔：没点亮的暗刻字 */ S.tick(i ? 1200 : 1500); await o.rest();
  into(G, t0, cv.width, cv.height, true, () => S.draw()); d.free(); await o.rest();
  gl.activeTexture(gl.TEXTURE15); gl.bindTexture(gl.TEXTURE_2D, t0); put(i, [0, 1, 1, 0], 0, 0, w, h); await o.rest();
 }
 S.free(true); off(big); G.dice = true;
}
/* 路上那张票：从票夹那张画里裁，再用同一套雨打花。1024 见方，躺平了要多级缩小才不闪 */
function face(G, o, k) {
 const {gl, W, H} = G, src = o.make(Math.round(k.w * 2), Math.round(k.h * 2)), x = src.getContext('2d'), pg = o.page && o.page.canvas, t = tex(G, 3, {w: 1024, h: 1024}, {mip: 1});
 if (pg) { const s = pg.width / W; x.drawImage(pg, k.x * s, k.y * s, k.w * s, k.h * s, 0, 0, src.width, src.height); } else { x.fillStyle = '#cfc8b8'; /* ds-ok 纸色 */ x.fillRect(0, 0, src.width, src.height); }
 const S = kit(o); tex(S, 11, src);
 const p = prog(S, 'attribute vec2 aP;varying vec2 vU;void main(){vU=aP*.5+.5;gl_Position=vec4(aP,0.,1.);}', `precision highp float;varying vec2 vU;uniform vec4 uBox;${Paper.BLEED}void main(){gl_FragColor=vec4(bleed(vU,(uBox.xy+vU*uBox.zw)/uPg,1./uBox.zw,1.,.74,vec3(.98,.95,.87)),1.);}`, ['aP'], '票面');
 into(S, t, 1024, 1024, false, () => { gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.useProgram(p); gl.uniform1i(p.u.uPic, 11); gl.uniform1i(p.u.uWt, 8); gl.uniform1i(p.u.uN, 0); gl.uniform2f(p.u.uPg, W, H); gl.uniform4f(p.u.uBox, k.x, k.y, k.w, k.h); quad(S); });
 gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, t); gl.generateMipmap(gl.TEXTURE_2D); off(S); return src;
}
/* 阿蓬：一格放在 560 见方的正中，脚对脚（和掷骰屏一样）；伸手那几张一格就是 560 见方。
   now() 是掷骰屏那只此刻的样子 {name, img, frame, cols, w, h, flip}，w h 是一格的像素；没好就给 null。掷骰屏开了以后，等它一打招呼、或者两边待机正好演到同一格，就换成照着它画，
   从此跟到底；最迟透开前一定换。这样透开时不换姿势，也不重演 */
const cell = (x, q) => { const k = 512 / 560, [a, b, w, h] = q.w / q.h > .97 ? [0, 0, 560, 560] : [40, 26, 480, 508]; x.save(); x.clearRect(0, 0, 512, 512); if (q.flip) { x.translate(512, 0); x.scale(-1, 1); } x.drawImage(q.img, q.frame % q.cols * q.w, (q.frame / q.cols | 0) * q.h, q.w, q.h, a * k, b * k, w * k, h * k); x.restore(); };
function pet(b) {
 if (!b) return null; const idle = b.draw ? b.draw.bind(b) : b.src && ((x, ms, was) => { const L = Math.max(1, 2 * b.frames - 2); let f = Math.floor(ms / 1000 * 12) % L; if (f >= b.frames) f = L - f; if (f !== was) cell(x, {img: b.src, frame: f, cols: b.cols, w: b.w, h: b.h}); return f; });
 let img = null, n = 0, on = false;
 return idle ? {/* 自己来回放的那一格是第几格；要照着掷骰屏那只画、或者不是一格格排的图就给 -1 */ pick: (ms, late) => { if (b.draw || on || (late != null && b.now && b.now())) return -1; const L = Math.max(1, 2 * b.frames - 2), f = Math.floor(ms / 1000 * 12) % L; return f >= b.frames ? L - f : f; }, draw(x, ms, was, late) {
  const q = late == null || !b.now ? null : b.now(); if (!q || !q.img) { on = false; return idle(x, ms, was); }
  if (!on) { const L = 62; let f = Math.floor(ms / 1000 * 12) % L; if (f > 31) f = L - f; if (!late && q.name === 'idle' && q.frame !== f) return idle(x, ms, was); on = true; }
  if (q.img !== img) { img = q.img; n++; } const key = [n, q.frame, q.flip ? 1 : 0].join(); if (key !== was) cell(x, q); return key;
 }} : null;
}
/* 降档：第 1 档 1 倍清晰度，纸没撕开前不画底下的路；第 2 档 0.75 倍。事情一样不少 */
const GRADES = 2, grade = (G, n) => { if (!n) return; const cv = G.gl.canvas, k = [0, 1, .75][Math.min(GRADES, n)]; G.lite = Object.assign({}, G.lite, {hide: true}); if (cv.width > G.W * k) { cv.width = Math.round(G.W * k); cv.height = Math.round(G.H * k); } };
/* 两半都要的：骰子、噪声、底图、路、票、阿蓬 */
async function ready(o, half) {
 need(o, half);
 const G = kit(o), k = ticket(o), {gl} = G;
 try {
  gl.getExtension('OES_standard_derivatives'); gl.disable(gl.CULL_FACE); gl.clearColor(0, 0, 0, 0);
  await dice(G, o); await World.build(G, o); await maps(G, o, half); const src = face(G, o, k); await o.rest();
  G.buddy = pet(o.buddy); if (G.buddy) { G.p2 = o.make(512, 512); G.p2key = G.buddy.draw(G.p2.getContext('2d'), 1400, null); G.pt = tex(G, 2, G.p2, {pre: 1, mip: 1}); await o.rest(); const b = o.buddy, k = 512 / 560; if (b.src && !b.draw && b.w / b.h <= .97) { G.cell = await sheets(G, Object.assign({}, b, {img: b.src}), 512, [40 * k, 26 * k, 480 * k, 508 * k], o, half === 'back'); await o.rest(); } }
  G.lite = o.lite || {}; G.land = o.land;
  const S = {lk: [0, 0], lv: [0, 0], ex: 0, rt: 0, pn: 0, touch: o.touch}, frame = World.world(G, {ticket: k, skin: skin(o.pal)}, S);
  /* 阿蓬的钟：不管等了多久，落地时都停在掷骰屏开头那一格 */
  const opt = (t, tk) => { const r = ((S.rt + PET / 2) % PET) - PET / 2; return {t, af: Math.max(0, t - T.OPEN), tk, idle: t - T.OPEN + r * (S.pk == null ? 1 : S.pk) * (1 - sg(t, T.WAIT, T.OPEN)) + 20 * PET}; };
  return {G, k, S, src, world: (t, tk, first) => frame(where(t), 1000 + t + S.rt, Object.assign(opt(t, tk), {first}))};
 } catch (e) { off(G); throw e; }
}
const wipe = (G, c) => { const {gl} = G; gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight); gl.depthMask(true); gl.clearColor(...(c ? [...c.map(v => v / 255), 1] : [0, 0, 0, 0])); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.clearColor(0, 0, 0, 0); };
/* 票夹那半：0 到 HAND */
async function front(o) {
 if (!fits(o)) return null;
 const R = await ready(o, 'front'), {G, k, S} = R; let pap;
 try { await Paper.outfit(G, o); tex(G, 10, o.page.canvas); tex(G, 11, R.src); await o.rest(); pap = Paper.sheet(G, k); } catch (e) { off(G); throw e; }
 return {G, off: () => { off(G); Cells.later(); }, grade: n => grade(G, n), draw(t, now, idle) {
  t = Math.min(t, T.HAND); /* 等故事页：雨接着下，阿蓬接着喘气；放行以后到交接那一刻阿蓬正好收回来 */ S.rt = idle || 0; S.pk = 1 - sg(t, T.STAY, T.HAND);
  const {gl} = G, hide = G.lite.hide && t < T.TEAR; if (hide) { /* 只铺一层天色：路照算，但一个点都不涂 */ wipe(G, World.WX[skin(o.pal).weather].s); gl.enable(gl.SCISSOR_TEST); gl.scissor(0, 0, 1, 1); } G.cut = hide;
   R.world(t, t >= T.SWAP[0], t < T.HAND && !hide ? () => pap.mask(t) : null); if (hide) gl.disable(gl.SCISSOR_TEST); if (t < T.HAND) pap(t, G.tp); G.rain();
 }, hand() { this.draw(T.HAND); return grab(G, o.make); }};
}
/* 游戏页那半：HAND 到 MS。wait(从开始等算起过了几毫秒)：停在 WAIT 那一段接着往前走，最多 8 秒；之后 draw 接着落地 */
async function back(o) {
 if (!fits(o)) return null;
 const R = await ready(o, 'back'), {G, S} = R; let was = 0;
 const fade = prog(G, 'attribute vec2 aP;void main(){gl_Position=vec4(aP,0.,1.);}', 'precision mediump float;uniform float uA;void main(){gl_FragColor=vec4(0.,0.,0.,uA);}', ['aP'], '让开');
 const draw = t => {
  t = Math.max(T.HAND, t); const {gl} = G, out = 1 - sg(t - T.OPEN, ...T.GONE);
  if (out <= 0) { wipe(G); return; } R.world(t, true); G.rain();
  if (out < 1) { /* 整层一起淡掉，露出底下真的掷骰屏 */ gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ZERO, gl.SRC_ALPHA); gl.useProgram(fade); gl.uniform1f(fade.u.uA, out); quad(G); }
 };
 return {G, off: () => off(G), grade: n => grade(G, n), draw, wait(ms) { /* 走 8 秒为止，雨和阿蓬接着动 */ ms = Math.max(0, ms); const d = Math.max(0, ms - was), go = Math.max(0, Math.min(8000, ms) - was); was = Math.max(was, ms); S.ex += World.SP.v(World.HU) * go / 1000; S.rt += d; draw(T.WAIT); }};
}
/* 把画布上刚画好的这一格抄成一张普通画布 */
function grab(G, make) {
 const {gl} = G, w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, cv = make(w, h), x = cv.getContext('2d'), a = new Uint8Array(w * h * 4), d = x.createImageData(w, h);
 gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, a); for (let y = 0; y < h; y++) d.data.set(a.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4);
 x.putImageData(d, 0, 0); return cv;
}
/* 盖布：HAND 那一格的路，和前半最后一格、后半第一格是同一张。票夹停着时先备好，跟封面、配色走。
  给了 o.half（备好的前半）就在它那块画布上画一格抄下来，不用另备一套；没给就在 o.gl 上单备一套，抄完收掉 */
async function cover(o) {
 if (o && o.half) return o.half.hand();
 const b = await back(o); if (!b) return null; try { b.draw(T.HAND); return grab(b.G, o.make); } finally { b.off(); }
}
/* 接口见 run.js。LAND 是底下真的掷骰屏要在画了，SHOW 是它没画出来就不变透 */
module.exports = {AA: true, TOUCH: true, LANDS: 10, MS: T.MS, HAND: T.HAND, STAY: T.STAY, HOLD: T.WAIT, LAND: T.OPEN, SHOW: T.OPEN + T.GONE[0], MARKS: [[290, 8], [1300, [6, 30, 24]], [2100, 38], [T.NEAR + 1370, [10, 40, 30]]], GRADES, front, cover, back, after, fits, SKIN, FILES, MAPS};
