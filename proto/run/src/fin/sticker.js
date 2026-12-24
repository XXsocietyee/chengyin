/* 贴在护照上的薄片：宠物贴纸、照片。【morph-a】第一稿：只过了语法检查，没构建、没在页面里看过，参数都要对着画面再调。

   ── 放一张 ──
   const s = STICK.pet('cheer', 7)            现有宠物图，自动加模切白边。动作：cheer sad poke idle…（pet/动作.webp），第二个数是第几帧
   const s = STICK.pet('cheer', 0, 图地址)    用成品图，透明底；图里已经带白边就再传 {cut: true}
   const s = STICK.photo(图地址, {ratio: 1.18})   照片，白边，宽 / 高；不翘角
   const c = await STICK.face(s, 宽, D, {rz: -7, tilt: [0, 0]})   画布：影子、翘角、反光都在里面
       宽 = 这件东西在屏幕上的宽（不含影子）；D = 像素倍数，默认 min(devicePixelRatio, 3)
       画布是方的，边长 c.size（屏幕像素，自己写进 style.width/height），这件东西的中心 = 画布中心
       rz = 歪几度，顺时针为正。不要再用 CSS 转，灯和影子的方向会错
       tilt = [左右, 上下]，各 -1～1，反光跟着走
   STICK.spin(s, c, {rz, tilt})   每帧用，同步重画同一张画布；还没备好返回 false

   ── 拿起来 ──
   LIFT.open({make: s, from: {x, y, w, h, rz}, name, facts, under, hide, show, back})
       from 的 x、y 是中心，w 是它在屏幕上的宽，rz 和 face 里同一个数；hide 里藏掉纸上那张，show 里放回来，back 在落回以后叫
       facts 只填真的数。拖着转、捏合放大、往下甩或点空处放回，和徽章同一套（badge.js 里的 LIFT）

   ── 释放 ──
   STICK.free()   离开护照时调一次：删掉所有贴图。同一个 s 之后还能用，face 会重新备图。画布和网格留着不删

   ── 还没做 ──
   揭起后纸上的浅印；揭起时从翘角一路卷开（draw 里留了 peel，LIFT 还没传）；备图在主线程，多久、多少显存都没量过
   先构建再看：python3 build.py（site/ 里还是旧的）。依赖 badge.js 的 BADGE.sdf、desk.js 的 DESK.L */
const STICK = (() => {
  const G = {}, MM = 40, N = 1024, cl = (v, a, b) => v < a ? a : v > b ? b : v, TAU = Math.PI * 2, live = new Set();
  const VS = `attribute vec2 p;uniform mat4 V;uniform mat3 R;uniform vec4 K;uniform vec3 O,J;uniform float bow;varying vec2 q;varying vec3 P,n;varying float a;
void main(){q=p;vec2 k=K.xy;float d=dot(p,k)-K.z,r=K.w;vec3 w=vec3(p,0.);a=0.;n=vec3(0.,0.,1.);if(d>0.){a=min(d/r,O.z);float e=d-r*a;float x=r*sin(a)+e*cos(a);w=vec3(p+k*(x-d),r*(1.-cos(a))+e*sin(a));n=vec3(-k*sin(a),cos(a));}
w.z+=bow*(1.-dot(p,p)/400.);n=normalize(n+vec3(p*bow/200.,0.));P=R*w;n=R*n;if(J.z>0.){float h=max(0.,P.z+J.z);P=vec3(P.xy+J.xy*h,0.);}P.xy+=O.xy;gl_Position=V*vec4(P,1.);}`;
  const FS = `#extension GL_OES_standard_derivatives : enable
precision highp float;varying vec2 q;varying vec3 P,n;varying float a;uniform sampler2D T,S;uniform vec4 M;uniform vec3 C,sh;uniform vec2 rg,tl;uniform float mat;
void main(){if(a<rg.x||a>=rg.y)discard;vec2 u=q/40.+.5;u.y=1.-u.y;vec4 t=texture2D(T,u);float d=(t.a-.5)*8.,fw=max(length(vec2(dFdx(d),dFdy(d))),.0001),A=clamp(d/fw+.5,0.,1.);if(A<.004)discard;
if(sh.x>0.){gl_FragColor=vec4(.13,.10,.19,1.)*A*sh.x;return;}
vec3 v=normalize(C-P),m=normalize(n);bool bk=a>1.5708;if(dot(m,v)<0.)m=-m;vec3 s=texture2D(S,q*.05).rgb-.5,s2=texture2D(S,q*.021+.4).rgb-.5;vec3 L=normalize(vec3(-.46,.62,.636));float e=.006;vec2 g=vec2(texture2D(T,u+vec2(e,0.)).a-texture2D(T,u-vec2(e,0.)).a,texture2D(T,u-vec2(0.,e)).a-texture2D(T,u+vec2(0.,e)).a);
float dif=dot(m,L),rim=1.-smoothstep(.0,.34,d);vec3 c;
if(bk){c=vec3(.955,.945,.915)*(.985+s.b*.05);c*=.66+.52*max(dif,0.);c*=mix(.80,1.,smoothstep(1.5,2.5,a));c+=pow(max(dot(reflect(-v,m),L),0.),14.)*.10;c-=rim*.05;}
else{c=t.rgb;c*=.80+.30*max(dif,0.)+.01;vec3 w=normalize(m+vec3(s2.xy*.012,0.));vec3 r=reflect(-v,w);
/* 亮面：一道窄窄的灯管反光，旁边跟一道更细的；跟着角度走 */
float k=dot(r.xy,vec2(.80,-.60))+tl.x*.30+tl.y*.18+s.z*.004,b1=smoothstep(.014,.008,abs(k-.052)),b2=smoothstep(.0052,.0022,abs(k-.080)),f=pow(1.-max(dot(m,v),0.),4.);float gl=(b1*.20+b2*.16)*mat+f*.5*mat+smoothstep(.16,-.10,k)*.045*mat;c=mix(c,vec3(1.),clamp(gl,0.,.85));
/* 切边：朝灯的一边亮，背灯的一边暗，看得出膜有厚度 */
vec2 gn=g/(length(g)+1e-4);float ed=dot(gn,vec2(.6,-.8));c+=rim*(max(-ed,0.)*.0+max(ed,0.)*.0);c*=1.-rim*(.05+.13*max(-dot(gn,vec2(-.6,.8))*-1.,0.));}
gl_FragColor=vec4(clamp(c,0.,1.),1.)*A;}`;
  function gl() { if (G.g) return G.g; const c = G.c = h('canvas', {class: 'bd-gl'}), g = G.g = c.getContext('webgl', {alpha: true, premultipliedAlpha: true, antialias: true, preserveDrawingBuffer: true}); g.getExtension('OES_standard_derivatives'); const sh = (t, s) => { const o = g.createShader(t); g.shaderSource(o, s); g.compileShader(o); return o; }, p = G.p = g.createProgram(), a = sh(g.VERTEX_SHADER, VS), b = sh(g.FRAGMENT_SHADER, FS); g.attachShader(p, a); g.attachShader(p, b); g.bindAttribLocation(p, 0, 'p'); g.linkProgram(p); if (!g.getProgramParameter(p, g.LINK_STATUS)) throw Error(g.getShaderInfoLog(a) + g.getShaderInfoLog(b) + g.getProgramInfoLog(p)); G.u = {}; ['V', 'R', 'K', 'O', 'J', 'bow', 'T', 'S', 'C', 'sh', 'rg', 'tl', 'mat'].forEach(k => { G.u[k] = g.getUniformLocation(p, k); });
    const n = 144, v = [], ix = []; for (let y = 0; y <= n; y++) for (let x = 0; x <= n; x++) v.push((x / n - .5) * MM, (y / n - .5) * MM); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = y * (n + 1) + x; ix.push(i, i + 1, i + n + 1, i + 1, i + n + 2, i + n + 1); } G.vb = g.createBuffer(); g.bindBuffer(g.ARRAY_BUFFER, G.vb); g.bufferData(g.ARRAY_BUFFER, new Float32Array(v), g.STATIC_DRAW); G.ib = g.createBuffer(); g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, G.ib); g.bufferData(g.ELEMENT_ARRAY_BUFFER, new Uint16Array(ix), g.STATIC_DRAW); G.n = ix.length;
    const r = rng(77), z = 256, d = new Uint8Array(z * z * 4), lf = Array.from({length: 256}, () => r()), nz = (x, y, m) => { const X = Math.floor(x), Y = Math.floor(y), a = x - X, b = y - Y, f = a * a * (3 - 2 * a), g2 = b * b * (3 - 2 * b), q = (i, j) => lf[(((j % m) + m) % m * 16 + ((i % m) + m) % m) & 255]; return (q(X, Y) * (1 - f) + q(X + 1, Y) * f) * (1 - g2) + (q(X, Y + 1) * (1 - f) + q(X + 1, Y + 1) * f) * g2; }; for (let i = 0; i < z * z; i++) { const x = i % z, y = i / z | 0; d[i * 4] = 255 * nz(x / 32, y / 32, 8); d[i * 4 + 1] = 255 * nz(x / 32 + 3.3, y / 32 + 5.1, 8); d[i * 4 + 2] = 255 * (.5 + (nz(x / 16, y / 16, 16) - .5) * .4 + (r() - .5) * .6); d[i * 4 + 3] = 255; } G.S = tex(d, z); return g; }
  function tex(d, n) { const g = G.g, t = g.createTexture(); g.bindTexture(g.TEXTURE_2D, t); g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, n, n, 0, g.RGBA, g.UNSIGNED_BYTE, d); g.generateMipmap(g.TEXTURE_2D); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR); return t; }
  const pic = u => new Promise((ok, no) => { const m = new Image(); m.onload = () => ok(m); m.onerror = () => no(Error('图没有：' + u)); m.src = u; });
  /* 一件东西备好：RGB 是印面，A 是到刀口的距离（里面大于一半，一格 = 8 毫米/255） */
  async function bake(o) { const n = N, k = n / MM, c = h('canvas', {width: n, height: n}), x = c.getContext('2d', {willReadFrequently: true}); let d; x.imageSmoothingQuality = 'high';
    if (o.kind === 'photo') { const m = await pic(o.src), W = 36 * Math.min(1, o.ratio), H = W / o.ratio, bd = 1.7 * Math.sqrt(W * H) / 33; x.fillStyle = '#fbfaf6'; x.fillRect(0, 0, n, n); const w = (W - bd * 2) * k, hh = (H - bd * 2) * k, s = Math.max(w / m.naturalWidth, hh / m.naturalHeight); x.drawImage(m, (m.naturalWidth - w / s) / 2, (m.naturalHeight - hh / s) / 2, w / s, hh / s, (n - w) / 2, (n - hh) / 2, w, hh); o.w = W; o.h = H; const q = .5; d = new Float32Array(n * n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = Math.abs(i + .5 - n / 2) / k - W / 2 + q, b = Math.abs(j + .5 - n / 2) / k - H / 2 + q; d[j * n + i] = (q - Math.hypot(Math.max(a, 0), Math.max(b, 0)) - Math.min(Math.max(a, b), 0)) * k; } }
    else { let m, sx = 0, sy = 0, sw, sh; if (o.src) { m = await pic(o.src); sw = m.naturalWidth; sh = m.naturalHeight; } else { m = await pic(`pet/${o.act}.webp`); const g = m.naturalWidth > 3840 ? 560 : 0; /* 新图一格 560，取正中，和 FIN.pet 一样 */ sw = 480; sh = 508; sx = o.f % 8 * (g || sw) + (g && 40); sy = (o.f / 8 | 0) * (g || sh) + (g && 26); }
      const t = h('canvas', {width: sw, height: sh}), y = t.getContext('2d', {willReadFrequently: true}); y.drawImage(m, sx, sy, sw, sh, 0, 0, sw, sh); const e = y.getImageData(0, 0, sw, sh).data; let x0 = sw, y0 = sh, x1 = 0, y1 = 0; for (let j = 0; j < sh; j++) for (let i = 0; i < sw; i++) if (e[(j * sw + i) * 4 + 3] > 40) { x0 = Math.min(x0, i); x1 = Math.max(x1, i); y0 = Math.min(y0, j); y1 = Math.max(y1, j); } const bw = x1 - x0 + 1, bh = y1 - y0 + 1, B = o.cut ? 0 : o.border, z = (36 - 2 * B) * k / Math.max(bw, bh), dw = bw * z, dh = bh * z, X = (n - dw) / 2, Y = (n - dh) / 2; x.drawImage(t, x0, y0, bw, bh, X, Y, dw, dh); const q = x.getImageData(0, 0, n, n).data, al = new Float32Array(n * n); for (let i = 0; i < n * n; i++) al[i] = q[i * 4 + 3] / 255;
      if (o.cut) d = BADGE.sdf(al, n); else { /* 刀口离毛一样远：先撑出去一大圈再收回来，毛尖之间的小缝就被抹平 */ const s = BADGE.sdf(al, n), big = (B + 1.5) * k, f = new Float32Array(n * n); for (let i = 0; i < f.length; i++) f[i] = cl(s[i] + big + .5, 0, 1); d = BADGE.sdf(f, n); for (let i = 0; i < d.length; i++) d[i] -= 1.5 * k; const g = new Float32Array(n * n); for (let i = 0; i < g.length; i++) g[i] = cl(-d[i] - .8 * k + .5 + 0, 0, 1); const g2 = BADGE.sdf(g, n); for (let i = 0; i < d.length; i++) d[i] = Math.abs(g2[i]) < 4 * k ? -g2[i] - .8 * k : d[i]; }
      x.globalCompositeOperation = 'destination-over'; x.fillStyle = '#fdfdfb'; x.fillRect(0, 0, n, n); let a0 = n, a1 = 0, b0 = n, b1 = 0; for (let j = 0; j < n; j += 2) for (let i = 0; i < n; i += 2) if (d[j * n + i] > 0) { a0 = Math.min(a0, i); a1 = Math.max(a1, i); b0 = Math.min(b0, j); b1 = Math.max(b1, j); } o.w = (a1 - a0) / k; o.h = (b1 - b0) / k; }
    /* 翘哪一角：往右下看最远的那一点 */
    const [ka, kb] = o.dir; let far = -99; const im = x.getImageData(0, 0, n, n), D = im.data; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const p = j * n + i; D[p * 4 + 3] = cl(127.5 + d[p] / k / 8 * 255, 0, 255); if (d[p] > 0) far = Math.max(far, ((i - n / 2) * ka - (j - n / 2) * kb) / k); } o.far = far; gl(); o.T = tex(new Uint8Array(D.buffer), n); live.add(o); return o; }
  const item = o => { o.kit = K; o.dir = o.dir || [.8, -.6]; let p = null; o.ready = () => p || (p = bake(o)); o.reset = () => { p = null; o.T = null; }; return o; };
  /* s：一毫米几个画布像素；x、y 画布里的位置；q.a 离纸多远 0～1，q.z 影子的高度（毫米）；翘角 q.up 毫米 */
  function draw(o, w, hh, q, pre) { const g = gl(), u = G.u, c = G.c; if (c.width !== w || c.height !== hh) { c.width = w; c.height = hh; } g.viewport(0, 0, w, hh); g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT); g.useProgram(G.p); g.bindBuffer(g.ARRAY_BUFFER, G.vb); g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, G.ib); g.enableVertexAttribArray(0); g.disableVertexAttribArray(1); g.disableVertexAttribArray(2); g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0); g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, o.T); g.activeTexture(g.TEXTURE1); g.bindTexture(g.TEXTURE_2D, G.S); g.uniform1i(u.T, 0); g.uniform1i(u.S, 1);
    const cx = Math.cos(q.rx || 0), sx = Math.sin(q.rx || 0), cy = Math.cos(q.ry || 0), sy = Math.sin(q.ry || 0), cz = Math.cos(q.rz || 0), sz = Math.sin(q.rz || 0), m = [cy * cz, -cy * sz, sy, sx * sy * cz + cx * sz, -sx * sy * sz + cx * cz, -sx * cy, -cx * sy * cz + sx * sz, cx * sy * sz + sx * cz, cx * cy], d = 130, X = 2 * q.s * d / w, Y = 2 * q.s * d / hh, ox = (q.x - w / 2) / q.s, oy = (hh / 2 - q.y) / q.s, nr = 20, fr = 400, A = (fr + nr) / (nr - fr), B = 2 * fr * nr / (nr - fr); g.uniformMatrix3fv(u.R, false, [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]]); /* 视点跟着东西走，放在哪儿看都一样 */ g.uniformMatrix4fv(u.V, false, [X, 0, 0, 0, 0, Y, 0, 0, -2 * ox * q.s / w * -1 * 0, 0, A, -1, 2 * ox * q.s / w * d, 2 * oy * q.s / hh * d, B - A * d, d]); g.uniform3f(u.C, 0, 0, d);
    const V = [X, 0, 0, 0, 0, Y, 0, 0, -2 * ox * q.s / w, -2 * oy * q.s / hh, A, -1, 2 * ox * q.s / w * d, 2 * oy * q.s / hh * d, B - A * d, d]; g.uniformMatrix4fv(u.V, false, V);
    const a = q.a || 0, up = q.up == null ? o.up : q.up, pe = q.peel || 0, len = up + pe * (o.far + 4), am = q.am == null ? 2.35 - pe * 1.0 : q.am; g.uniform4f(u.K, o.dir[0], o.dir[1], o.far - len, 1.25 + len * .12 + pe * 5); g.uniform3f(u.O, 0, 0, Math.max(.001, am * (1 - a) + (o.kind === 'photo' ? 0 : .22) * a)); g.uniform1f(u.bow, o.kind === 'photo' ? .25 : .12); g.uniform2f(u.tl, q.tx || 0, q.ty || 0); g.uniform1f(u.mat, o.kind === 'photo' ? .55 : 1);
    g.disable(g.DEPTH_TEST); g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA); const all = () => g.drawElements(g.TRIANGLES, G.n, g.UNSIGNED_SHORT, 0);
    /* 影子：灯是一块面，不是一个点。换着方向投好几遍叠起来，贴着纸的地方紧，翘起的地方软 */
    if (!q.bare) { const z = (q.z || 0) + .16, L = DESK.L, n = q.lite ? 5 : 28 /* 拿在手里放大时每帧都要画，底下又暗，少叠几遍看不出来 */, dk = .5 / (1 + z / 14); g.uniform2f(u.rg, -1, 9); for (let i = 0; i < n; i++) { const t = i * 2.39996, r = Math.sqrt((i + .5) / n) * .62; g.uniform3f(u.J, -L[0] / L[2] * .8 + r * Math.cos(t), L[1] / L[2] * .8 + r * Math.sin(t), z); g.uniform3f(u.sh, dk * 1.5 / n, 0, 0); all(); } }
    g.uniform3f(u.J, 0, 0, 0); g.uniform3f(u.sh, 0, 0, 0); for (const [f, t] of [[-1, 1e-5], [1e-5, 1.5], [1.5, 9]]) { g.uniform2f(u.rg, f, t); all(); } g.disable(g.BLEND); }
  const K = {G, draw, flat() {}, get c() { gl(); return G.c; }, soft: true};
  const rad = v => (v || 0) * Math.PI / 180;
  function spin(o, c, q = {}) { if (!o.T) return false; const t = q.tilt || [0, 0], n = c.width; draw(o, n, n, {x: n / 2, y: n / 2, s: n / c.mm, rx: t[1] * .12, ry: t[0] * .12, rz: -rad(q.rz), tx: t[0], ty: t[1], up: q.up}); const x = c.getContext('2d'); x.globalCompositeOperation = 'copy'; x.drawImage(G.c, 0, 0); x.globalCompositeOperation = 'source-over'; return true; }
  return {
    pet: (act = 'cheer', f = 7, src, x = {}) => item({kind: 'pet', act, f, src, border: 1.5, up: 6.5, ...x}), photo: (src, x = {}) => item({kind: 'photo', src, ratio: 1.18, up: 0, ...x}),
    async face(o, w, D = Math.min(devicePixelRatio || 1, 3), q = {}) { await o.ready(); const mm = Math.hypot(o.w, o.h) + 7, sz = w / o.w * mm, c = h('canvas', {width: Math.round(sz * D), height: Math.round(sz * D)}); c.mm = mm; c.size = sz; spin(o, c, q); return c; },
    spin, draw, free() { live.forEach(o => { G.g.deleteTexture(o.T); o.reset(); }); live.clear(); }};
})();
