/* 卷进去 · 星尘：黑洞。规矩见 ENTER.md
   只有一件东西：票夹这一页。它先在票中间陷下去，然后整页往后躺，绕着黑洞转成一张盘；封面最靠里，成了那道亮环；标题、按钮、旁边两张卡从一头开始被抽成丝。
   做法：每个像素倒着追一条光，光被质量拉弯（步进 22 次），碰到页面所在的那个平面，就算出这一点「原来在页面的哪里」，去真的票夹页上取色。
   所以盘的后半圈自己会翻到黑洞上面来，环里面自己是黑的，都不是另外画的。
   页面怎么流：r² = r0² − a²（离中心近的先走，越近拉得越长），再按离中心的远近转过去，越近转得越多。往回走也对，因为全由时间决定。
   一帧：黑洞 1 次，或者 地 1 + 星 1 + 阿蓬和骰子 3 次。贴图：整页 2048²、封面绕成的一圈 1024×128、噪声 256²。 */
{
  const MS = 5200, LAND = .86, HOLD = .74, LS = MS * LAND, TOUCH = 5000, SWAP = 5240, SPAN = 2.4, mix = (a, b, u) => a + (b - a) * u, sm = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
  /* 单调三次插值：不冲过头 */
  const curve = P => { const n = P.length, d = [], m = []; for (let i = 0; i < n - 1; i++) d[i] = (P[i + 1][1] - P[i][1]) / (P[i + 1][0] - P[i][0]); m[0] = d[0]; m[n - 1] = d[n - 2]; for (let i = 1; i < n - 1; i++) { if (d[i - 1] * d[i] <= 0) m[i] = 0; else { const a = P[i][0] - P[i - 1][0], b = P[i + 1][0] - P[i][0]; m[i] = 3 * (a + b) / ((2 * b + a) / d[i - 1] + (b + 2 * a) / d[i]); } }
    return t => { if (t <= P[0][0]) return P[0][1]; if (t >= P[n - 1][0]) return P[n - 1][1]; let i = 0; while (t > P[i + 1][0]) i++; const h = P[i + 1][0] - P[i][0], s = (t - P[i][0]) / h, q = s * s, c = q * s; return (2 * c - 3 * q + 1) * P[i][1] + (c - 2 * q + s) * h * m[i] + (-2 * c + 3 * q) * P[i + 1][1] + (c - q) * h * m[i + 1]; }; };

  /* ---------- 分镜：每个数一条曲线，单位是屏幕上的点 ---------- */
  const F0 = 900, KEY = {
    rs:   [[250, 0], [600, 3], [1400, 19], [2600, 21], [3500, 21]],          // 黑洞多大（史瓦西半径）
    inc:  [[500, 0], [1400, 34], [2600, 73], [3000, 66], [3500, 40]],        // 整页往后躺多少度
    roll: [[600, 0], [1400, -5], [2600, -17], [3500, -26]],                  // 盘歪多少度
    dist: [[0, F0], [600, F0], [2600, 760], [3050, 330], [3500, 66]],        // 人离黑洞多远
    off:  [[300, 0], [900, 60], [1500, 60], [2300, 0]],                      // 黑洞比页面先探出来多少：页面在它后面，才会被挤到环外
    a:    [[500, 0], [1400, 95], [2600, 268], [3500, 470]],                  // 已经吸走多大一圈
    sw:   [[200, 0], [600, .22], [1400, .8], [2600, 1.5], [3500, 2.2]],      // 转
    ring: [[800, 0], [1400, .35], [2600, 1], [3500, 1]],
    dent: [[0, 0], [600, 1], [1100, .4], [1500, 0]]};
  const K_ = {}; for (const k in KEY) K_[k] = curve(KEY[k]);

  /* ---------- 着色器 ---------- */
  const HD = 'precision highp float;', FULL = 'attribute vec2 a;varying vec2 v;void main(){v=a;gl_Position=vec4(a,0.,1.);}';
  const SRC = {
    hole: [FULL, '#extension GL_EXT_shader_texture_lod : enable\n#extension GL_OES_standard_derivatives : enable\n' + HD + `varying vec2 v;uniform sampler2D uP,uR,uN;uniform vec4 uS;uniform vec4 uC;uniform vec4 uH;uniform vec4 uG;uniform vec4 uA;uniform vec3 uTone;
/* uS 屏宽 屏高 中心x 中心y；uC 页面图的左、宽、焦距、噪声强弱；uH 黑洞大小 躺角 歪角 距离；uG 页面在后多少 吸走多大 转多少 环多亮；uA 陷多深 时间 圈内亮度 票的半宽 */
vec3 N,E2;const vec3 E1=vec3(1.,0.,0.);
vec4 pick(vec2 q){vec2 t=vec2((q.x+uS.z-uC.x)/uC.y,(uS.w-q.y)/uS.y);vec2 w=fwidth(t)*2048.;float l=clamp(log2(max(max(w.x,w.y),1e-3)),0.,3.2);vec4 c=texture2DLodEXT(uP,t,l);return c*step(0.,t.x)*step(t.x,1.)*step(0.,t.y)*step(t.y,1.);}
vec4 shade(vec3 c){float rs=max(uH.x,.001);float r=length(c.xy)+1e-4,x=r/rs,f=atan(c.y,c.x);
/* 陷下去：中间的画往里缩，坑壁朝左上那边暗、朝右下那边亮 */float dn=uA.x*exp(-r*r/6200.),r1=r*(1.+dn*.9);
/* 倒着推：这一点的东西原来在哪 */float tw=uG.z*(1.15*pow(5.*rs/(r+3.*rs),1.5)+.55*exp(-r/150.)),f0=f+tw,A=uG.y*uG.y*(1.+.20*sin(f0+.7)+.10*sin(2.*f0+2.1));float r0=sqrt(r1*r1+A);vec2 q=r0*vec2(cos(f0),sin(f0));vec4 pg=pick(q);
float st=r0/r1;/* 被拉长了多少 */vec3 col=pg.rgb;float al=pg.a;
vec2 sl=c.xy/r;float wall=uA.x*r*exp(-r*r/6200.)*.0165;col*=1.-wall*.55+wall*.95*dot(sl,vec2(.6,-.8));col*=1.-uA.x*.62*exp(-r*r/1500.);
/* 丝：沿着转的方向的细纹，跟着东西一起走 */float th=texture2D(uN,vec2(f0*.3183,log(x+1.)*2.3+f0*.15915)).r,t2=texture2D(uN,vec2(f0*.6366+.3,log(x+1.)*6.1+f0*.15915)).g,fil=th*.6+t2*.4;
float near=clamp((st-1.)*.6,0.,1.)*uG.w;col*=mix(1.,.35+1.9*fil*fil*2.,near);col*=1.+near*1.6;
/* 环：封面整张绕成一圈 */float R=smoothstep(2.6,3.5,x)*exp(-max(x-3.4,0.)*.30)*uG.w;vec3 ck=texture2D(uR,vec2(f0*.15915,clamp((x-2.6)/9.,.02,.98))).rgb;float hot=pow(3.4/max(x,2.6),2.);vec3 ri=ck*(.25+2.6*fil*fil*1.5)*(1.+2.6*hot)+uTone*hot*hot*fil*.9;
float g=1.;{float b=.50*sqrt(3./max(x,3.));g=1./(1.-b*c.z);g=mix(1.,g*g*g*.72,clamp(R*1.5+near,0.,1.));}
float a=max(al*smoothstep(1.6,3.,x+(1.-uG.w)*3.),clamp(R*1.4,0.,1.)*(.5+.5*fil));vec3 o=col*al*(1.-clamp(R*1.2,0.,.9))+ri*R*1.5;return vec4(o*g,clamp(a,0.,1.));}
void main(){vec2 s=vec2((v.x*.5+.5)*uS.x-uS.z,(v.y*.5-.5)*uS.y+uS.w);float cr=cos(uH.z),sr=sin(uH.z);s=vec2(s.x*cr+s.y*sr,-s.x*sr+s.y*cr);
float ci=cos(uH.y),si=sin(uH.y);N=vec3(0.,si,ci);E2=vec3(0.,ci,-si);float rs=max(uH.x,.001);
vec3 o=vec3(0.,0.,uH.w)/rs,d=normalize(vec3(s,-uC.z));float off=uG.x/rs;vec3 C0=vec3(0.),C1=vec3(0.),C2=vec3(0.);float n=0.,cap=0.,rm=1e5;
vec3 x=o;float tc=-dot(o,d),h2=dot(cross(o,d),cross(o,d)),b=sqrt(h2),L=5.+1.6*b;vec3 p=o;x=o+d*max(0.,tc-L);
for(int i=0;i<24;i++){float d0=dot(p,N)+off,d1=dot(x,N)+off;if(d0*d1<=0.&&n<2.5){vec3 h=mix(p,x,d0/(d0-d1+1e-9));vec2 e=vec2(h.x,dot(h,E2));float r=length(e)+1e-4;vec3 t=(E1*(-e.y)+E2*e.x)/r;vec3 k=vec3(e*rs,dot(t,normalize(x-p)));if(n<.5)C0=k;else if(n<1.5)C1=k;else C2=k;n+=1.;}
if(i==23)break;p=x;float r=length(x);rm=min(rm,r);if(r<1.02){cap=1.;break;}
if(i==22){x+=normalize(d)*4000.;continue;}float dt=.235*r;vec3 m=x+d*dt*.5;float r2=dot(m,m);d+=-1.5*h2*m/(r2*r2*sqrt(r2))*dt;x=m+d*dt*.5;}
vec4 a0=shade(C0),a1=shade(C1),a2=shade(C2);if(n<.5)a0=vec4(0.);if(n<1.5)a1=vec4(0.);if(n<2.5)a2=vec4(0.);
vec3 c=a0.rgb+(1.-a0.a)*(a1.rgb+(1.-a1.a)*a2.rgb);float on=smoothstep(.0,.25,uG.w);c=mix(c,(1.-exp(-c*1.25))*1.12,on*.8);
c+=vec3(.0196)*(1.-a0.a)*(1.-on)*(1.-cap);gl_FragColor=vec4(c,1.);}`],
    /* 星：飞行那版的亮星，只留稀的 */
    star: ['attribute vec4 aP;varying float b;varying vec3 c;uniform vec4 uF;uniform vec3 uE;uniform vec2 uD;void main(){vec3 q=aP.xyz-uE;q.z=mod(q.z,1400.)+6.;float low=step(q.y+uE.y,0.);b=(1.-low)*smoothstep(6.,60.,q.z)*smoothstep(1400.,900.,q.z)*uD.y;c=mix(vec3(1.,.90,.80),vec3(.80,.89,1.),fract(aP.w*7.3));gl_Position=vec4(q.x*uF.x+q.z*uF.z,q.y*uF.y+q.z*uF.w,0.,q.z);float m=fract(aP.w);gl_PointSize=(3.+m*m*m*15.)*uD.x*(1.+30./(q.z+30.));b*=.35+.65*m;}', HD + 'varying float b;varying vec3 c;void main(){float r=length(gl_PointCoord*2.-1.),e=smoothstep(1.,.6,r);gl_FragColor=vec4((mix(c,vec3(1.),.6)*smoothstep(.30,.12,r)+c*(exp(-r*r*34.)*.55+exp(-r*r*6.)*.20*e))*b,0.);}'],
    pic: ['attribute vec3 aP;attribute vec2 aU;varying vec2 v;uniform vec4 uF;uniform vec3 uE;void main(){v=aU;vec3 q=aP-uE;gl_Position=vec4(q.x*uF.x+q.z*uF.z,q.y*uF.y+q.z*uF.w,0.,q.z);}', HD + 'varying vec2 v;uniform sampler2D uT;uniform float uM;void main(){gl_FragColor=texture2D(uT,v)*uM;}'],
    land: [FULL, '#extension GL_OES_standard_derivatives : enable\n' + HD + `varying vec2 v;uniform vec4 uF;uniform vec4 uP;uniform vec3 uBg,uInk,uLit;uniform vec4 uL;uniform vec2 uR;uniform float uT;
float H(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float grain(vec2 p,float s,float r,float den,float sp){vec2 q=p*s,i=floor(q),f=fract(q)-.5;vec2 j=vec2(H(i+1.7),H(i+9.2))-.5;float b=H(i+4.4);if(b>den)return 0.;vec2 a=fwidth(q);float ax=max(r,a.x*.8),ay=max(r,a.y*.8);vec2 g=(f-j*.7)/vec2(ax,ay);return exp(-dot(g,g)*1.6)*clamp(r*r/(ax*ay)*3.,0.,1.)*(.55+.45*sin(uT*sp+b*90.));}
void main(){float y=(uF.w-v.y)/uF.y;if(y<=.0005){gl_FragColor=vec4(0.);return;}float z=uP.y/y,x=(v.x-uF.z)/uF.x*z;vec2 p=vec2(x,uP.x+z),w=vec2(p.x,-mod(p.y,970.));
vec2 a=(p-uL.xy)/vec2(3.3,5.4),b=(p-uL.zw)/vec2(9.,11.);float pl=max(exp(-dot(a,a))*uP.z,exp(-dot(b,b))*.9);float D=clamp(pl*1.25+.16,0.,1.),s=grain(w,1.1,.075,.55*D,1.1)*.9+grain(w+3.3,2.3,.10,.75*D,.7)*.62+grain(w+7.1,4.7,.13,.9*D,.4)*.38;
float q=clamp(y*uF.y*uR.y/uR.x,0.,1.);q=q*q*(3.-2.*q);float a1=pl*.27,a2=clamp(s*(.5+pl*.75),0.,.95);vec3 c=uLit*a1*(1.-a2)+uInk*a2;float al=a1+(1.-a1)*a2;gl_FragColor=vec4(c,al)*q*uP.w;}`],
  };

  /* ---------- 贴图 ---------- */
  /* 票夹这一页，照真的画：两边的卡直接从票夹那块画布上取，票用它自己那张平放的图，字按样式表里的位置写。屏幕外面那两张卡露不到的部分也接上，页面躺下去会看见 */
  async function page(T, w, W, H) { const tk = FIN.hand().ticket, st = FIN.hand().start, S = 2048, c = h('canvas', {width: S, height: S}), x = c.getContext('2d'), k = w.deck; x.setTransform(S / (W * SPAN), 0, 0, S / H, (SPAN - 1) / 2 / SPAN * S, 0);
    const rr = (a, b, u, v, r) => { x.beginPath(); x.roundRect(a, b, u, v, r); }, n = k.cards.length; for (const [i, s] of [[n - 1, -1], [1, 1]]) { const im = await new Promise(r => { const q = new Image(); q.onload = () => r(q); q.onerror = () => r(null); q.src = k.cards[i].img; }), X = tk.x + s * k.slot; if (!im) continue; x.save(); rr(X, tk.y, tk.w, tk.h, tk.r); x.clip(); const z = Math.max(tk.w / im.width, tk.h / im.height); x.globalAlpha = .62; x.drawImage(im, X + (tk.w - im.width * z) / 2, tk.y + (tk.h - im.height * z) / 2, im.width * z, im.height * z); x.restore(); }
    x.clearRect(0, 0, W, H); const cv = k.gl.canvas; x.drawImage(cv, 0, 0, W, H); const face = await MORPH.face(T, tk.w, tk.h, 3, false, w); x.save(); rr(tk.x, tk.y, tk.w, tk.h, tk.r); x.clip(); x.drawImage(face, tk.x, tk.y, tk.w, tk.h); x.restore();
    const ui = getComputedStyle(ph()).getPropertyValue('--ui') || 'sans-serif'; x.textBaseline = 'middle'; x.fillStyle = '#fff'; x.font = '700 23px ' + ui; x.fillText('票夹', 16, 117); rr(st.x, st.y, 239, 54, 27); x.fill(); x.fillStyle = '#111'; x.font = '700 16px ' + ui; if ('letterSpacing' in x) x.letterSpacing = '1.92px'; x.textAlign = 'center'; x.fillText('开始游戏', st.x + 119.5, st.y + 27); return c; }
  /* 封面绕成一圈：角度照旧，从中间到边铺成从里到外；太暗的提起来，颜色还是它的颜色 */
  function wrap(im) { const G = 256, a = h('canvas', {width: G, height: G}), x = a.getContext('2d', {willReadFrequently: true}); if (im) { const z = Math.max(G / im.width, G / im.height * .67); x.drawImage(im, (G - im.width * z) / 2, (G - im.height * z) / 2, im.width * z, im.height * z); } const d = x.getImageData(0, 0, G, G).data, w = 1024, q = 128, o = new Uint8Array(w * q * 4), tone = [0, 0, 0]; let tw = 0;
    for (let j = 0; j < q; j++) for (let i = 0; i < w; i++) { const t = i / w * 6.28319, R = (.16 + .80 * j / q) * G / 2, X = clamp(Math.round(G / 2 + Math.cos(t) * R), 0, G - 1), Y = clamp(Math.round(G / 2 - Math.sin(t) * R), 0, G - 1), p = (Y * G + X) * 4; let c = [d[p] / 255, d[p + 1] / 255, d[p + 2] / 255]; const l = c[0] * .3 + c[1] * .59 + c[2] * .11; c = c.map(v => Math.max(0, l + (v - l) * 1.45)); const m = Math.max(...c, .04), k = Math.pow(m, .55) / m; c = c.map(v => v * k); const g = c.map(v => v * v * 1.0); g.forEach((v, e) => { o[(j * w + i) * 4 + e] = clamp(v * 255, 0, 255); tone[e] += c[e] * m; }); tw += m; o[(j * w + i) * 4 + 3] = 255; }
    return {o, w, q, tone: tone.map(v => v / tw)}; }
  /* 噪声：能无缝平铺 */
  function noise() { const N = 256, o = new Uint8Array(N * N * 4), r = rng(41); for (let ch = 0; ch < 2; ch++) { const f = new Float32Array(N * N); for (const [n, a] of ch ? [[32, .4], [64, .35], [128, .25]] : [[8, .3], [16, .3], [32, .25], [64, .15]]) { const g = Float32Array.from({length: n * n}, () => r()); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = x / N * n, v = y / N * n, i = u | 0, j = v | 0, p = u - i, q = v - j, s = p * p * (3 - 2 * p), t = q * q * (3 - 2 * q), G = (a, b) => g[(b % n) * n + a % n]; f[y * N + x] += a * mix(mix(G(i, j), G(i + 1, j), s), mix(G(i, j + 1), G(i + 1, j + 1), s), t); } } for (let i = 0; i < N * N; i++) o[i * 4 + ch] = clamp((f[i] - .5) * 2.1 + .5, 0, 1) * 255; } for (let i = 0; i < N * N; i++) o[i * 4 + 3] = 255; return o; }
  /* 第一屏那两颗骰子：借掷骰组自己的 DIE 画一次，烤成图。同一份代码、同一个镜头，所以落点上一模一样 */
  function dice(W, H) { const T3 = window.THREE; if (!T3 || typeof DIE === 'undefined') return null; let R = null; const f = 603 * Math.max(.72, H / 844), HZ = 200 + (H - 350) * .1, Y = v => 200 + (H - 350) * v, dist = y => 9.6 * f / Math.max(8, y - HZ), sc = new T3.Scene(), N = 512, out = h('canvas', {width: N * 4, height: N * 2}), g = out.getContext('2d'), rm = matchMedia('(prefers-reduced-motion: reduce)');
    try { const cv = h('canvas'); R = new T3.WebGLRenderer({canvas: cv, antialias: true, alpha: true, preserveDrawingBuffer: true}); R.setClearColor(0, 0); R.setPixelRatio(1); R.setSize(N * 2, N * 2, false); const cam = new T3.PerspectiveCamera(2 * Math.atan(H / 2 / f) * 57.2958, W / H, .5, 900); cam.position.set(0, 9.6, 0); cam.lookAt(0, 9.6, -1);
      const V = (x, y, z) => new T3.Vector3(x, y, z); let toy = null; const X = {T3, V, C: c => new T3.Color(c), G: {t: 1, sh: '#010101'}, sc, W: () => W, H: () => H, f: () => f, Y, hz: () => HZ, ct: [0, 0], yaw: () => 0, ahead: (d, x) => [x || 0, -d], fw: () => [0, -1], rt: () => [1, 0], still: () => true, add(m) { sc.add(m); return m; }, del(m) { sc.remove(m); }, proj: () => ({x: 0, y: 0}), get toy() { return toy; }, spawn() { const m = new T3.Mesh(new T3.BufferGeometry(), new T3.MeshBasicMaterial()); sc.add(m); toy = {m, sh: new T3.Object3D(), v: V(0, 0, 0), w: V(0, 0, 0)}; }};
      const PF = dist(Y(.40)), Rd = PF - 5, D = dist(Y(.93)), need = (typeof RUN !== 'undefined' && RUN.R() || {}).need || 11, me = DIE.make(X, {D, luck: 0}), it = DIE.rest(X, {n: need, d: Rd, x: W * Rd / f * .25, scale: 1.34}), list = [[it, Rd, W * .75, 2.05 * 1.34], [me, D, W / 2, 2.05]]; for (let i = 0; i < 90; i++) { it.body.kick(.4); it.body.tick(.03); me.body.tick(.03); }
      const box = list.map(([o, d, x, r], i) => { list.forEach(([q]) => { q.body.m.visible = q.body.gr.visible = q === o; }); const y = HZ + (9.6 - r * .78) * f / d, w = r * f / d * 5.2; const b = {d, x: x - w / 2, y: y - w / 2, w, h: w}; cam.setViewOffset(W, H, b.x, b.y + H / 2 - HZ, w, w); cam.updateMatrixWorld(); R.render(sc, cam); g.drawImage(cv, i * N * 2, 0, N * 2, N * 2); /* 边上收干净，不留方框 */ g.save(); g.globalCompositeOperation = 'destination-in'; g.beginPath(); g.rect(i * N * 2, 0, N * 2, N * 2); g.clip(); const q = g.createRadialGradient(i * N * 2 + N, N, N * .7, i * N * 2 + N, N, N * .98); q.addColorStop(0, '#000'); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(i * N * 2, 0, N * 2, N * 2); g.restore(); return b; });
      it.free(); me.free(); return {cv: out, box}; } catch (e) { console.warn('in-stardust 骰子', e); return null; } finally { if (R) { R.dispose(); R.forceContextLoss && R.forceContextLoss(); } } }

  /* ---------- 准备：重活都在这儿 ---------- */
  let kit = null; const img = s => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = s; });
  async function prep(T) { const cv = h('canvas', {'aria-hidden': 'true'}), D0 = clamp(window.devicePixelRatio || 1, 1.5, 2), W = ph().offsetWidth, H = ph().offsetHeight; cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none'; cv.width = Math.round(W * D0); cv.height = Math.round(H * D0);
    const gl = cv.getContext('webgl', {alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'high-performance'}); if (!gl) throw Error('没有 WebGL'); gl.getExtension('OES_standard_derivatives'); gl.getExtension('EXT_shader_texture_lod');
    const P = {}; for (const k in SRC) { const p = gl.createProgram(), so = SRC[k].map((s, i) => { const o = gl.createShader(i ? gl.FRAGMENT_SHADER : gl.VERTEX_SHADER); gl.shaderSource(o, s); gl.compileShader(o); gl.attachShader(p, o); return o; }); gl.linkProgram(p); P[k] = {p, so}; }
    for (const k in P) { const {p, so} = P[k]; if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error('in-stardust ' + k + ' ' + so.map(o => gl.getShaderInfoLog(o)).join(' ')); const u = {}, a = {}; let n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); while (n--) { const i = gl.getActiveUniform(p, n); u[i.name] = gl.getUniformLocation(p, i.name); } n = gl.getProgramParameter(p, gl.ACTIVE_ATTRIBUTES); while (n--) { const i = gl.getActiveAttrib(p, n); a[i.name] = gl.getAttribLocation(p, i.name); } P[k] = {p, u, a}; }
    const tex = (src, o = {}) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, o.pre ? 1 : 0); if (o.w) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, o.w, o.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, src); else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, o.mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, o.rs ? gl.REPEAT : gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, o.rt ? gl.REPEAT : gl.CLAMP_TO_EDGE); if (o.mip) gl.generateMipmap(gl.TEXTURE_2D); return t; }, buf = a => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, a, gl.STATIC_DRAW); return b; };
    const wr = wrap(await img(T.cover)), dc = dice(W, H), petc = h('canvas', {width: 480, height: 508}); await FIN.petReady(['idle']); const st = [], r = rng(77); for (let i = 0; i < 420; i++) st.push((r() * 2 - 1) * 700, r() * 900 - 60, r() * 1400, r());
    return {cv, gl, P, tex, W, H, D0, F: 603 * Math.max(.72, H / 844), tone: wr.tone, petc, dice: dc && dc.box, T: {ring: tex(wr.o, {w: wr.w, h: wr.q, rs: 1}), nz: tex(noise(), {w: 256, h: 256, rs: 1, rt: 1, mip: 1}), dice: dc && tex(dc.cv, {pre: 1}), pet: tex(petc, {pre: 1})}, B: {quad: buf(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1])), star: buf(new Float32Array(st)), dyn: gl.createBuffer()}, stars: st.length / 4, key: T.id + T.cover + W + 'x' + H}; }

  DREAM.of['in-stardust'] = {ms: MS, land: LAND, hold: HOLD,
    prep(T) { const p = kit = prep(T); p.catch(() => {}); return p; },
    async build(root, T, c, w) { const W = c.W, H = c.H; let K = null; try { K = await kit; } catch (e) { console.error(e); } if (!K || K.key !== T.id + T.cover + W + 'x' + H || K.gl.isContextLost()) K = await prep(T); kit = null;
      const {gl, P, B, F, D0} = K, tk = c.hand.ticket, css = n => getComputedStyle(root).getPropertyValue(n).trim(), rgb = s => { const m = /^#(..)(..)(..)$/.exec(s); return m ? m.slice(1).map(v => parseInt(v, 16) / 255) : (s.match(/[\d.]+/g) || [8, 8, 8]).slice(0, 3).map(v => v / 255); };
      const BG = rgb(css('--bg')), INK = rgb(css('--ink')), ACC = rgb(css('--acc')), LIT = INK.map((v, i) => (v + ACC[i]) / 2), HZ = 200 + (H - 350) * .1, CX = tk.x + tk.w / 2, CY = tk.y + tk.h / 2, PF = 9.6 * F / (200 + (H - 350) * .4 - HZ), PX = -W * PF / F * .1, DIE = 9.6 * F / (200 + (H - 350) * .93 - HZ);
      const pg = K.tex(await page(T, w, W, H), {pre: 1, mip: 1}); root.append(K.cv); root.classList.add('ins-ui');
      const mo = new MutationObserver(() => { if (!root.isConnected) { mo.disconnect(); const x = gl.getExtension('WEBGL_lose_context'); x && x.loseContext(); K.cv.width = K.cv.height = 1; } }); mo.observe(root.parentNode || ph(), {childList: true});
      w.around = () => {};   // 票夹其余的东西由这里吸走，不用公用层淡掉
      const use = k => { gl.useProgram(P[k].p); return P[k].u; }, bind = (p, b, st, L) => { gl.bindBuffer(gl.ARRAY_BUFFER, b); for (let i = 0; i < 4; i++) gl.disableVertexAttribArray(i); let o = 0; L.forEach(([n, k]) => { const a = P[p].a[n]; if (a != null) { gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, k, gl.FLOAT, false, st * 4, o * 4); } o += k; }); }, tx = (u, t, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(u, i); }, full = k => { bind(k, B.quad, 2, [['a', 2]]); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); };
      const Q = new Float32Array(20), quad = (x0, y0, z, x1, y1, u0 = 0, v0 = 0, u1 = 1, v1 = 1) => { [[x0, y0, u0, v1], [x1, y0, u1, v1], [x0, y1, u0, v0], [x1, y1, u1, v0]].forEach((p, i) => { Q[i * 5] = p[0]; Q[i * 5 + 1] = p[1]; Q[i * 5 + 2] = z; Q[i * 5 + 3] = p[2]; Q[i * 5 + 4] = p[3]; }); gl.bindBuffer(gl.ARRAY_BUFFER, B.dyn); gl.bufferData(gl.ARRAY_BUFFER, Q, gl.DYNAMIC_DRAW); bind('pic', B.dyn, 5, [['aP', 3], ['aU', 2]]); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); };
      const RD = Math.PI / 180, DD = curve([[3000, 2600], [3500, 900], [4100, 190], [4600, 45], [TOUCH, 0]]);
      function hole(s) { const u = use('hole'), k = n => K_[n](s); gl.disable(gl.BLEND); tx(u.uP, pg, 0); tx(u.uR, K.T.ring, 1); tx(u.uN, K.T.nz, 2); gl.uniform4f(u.uS, W, H, CX, CY); gl.uniform4f(u.uC, -(SPAN - 1) / 2 * W, SPAN * W, F0, 0); gl.uniform4f(u.uH, k('rs'), k('inc') * RD, k('roll') * RD, k('dist')); gl.uniform4f(u.uG, k('off'), k('a'), k('sw'), k('ring')); gl.uniform4f(u.uA, k('dent'), s / 1000, 1, tk.w / 2); gl.uniform3f(u.uTone, ...K.tone); full('hole'); }
      let last = null, landed = null, at0 = 0, vib = 0;
      function land(s, n, a) { const d = DD(s), hor = mix(HZ, CY - 30, sm(0, 600, d)), hh = 9.6 + Math.min(120, d * .05), fx = 2 * F / W, fy = 2 * F / H, uF = [fx, fy, 0, 1 - 2 * hor / H]; gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); if (a >= 1) { gl.clearColor(...BG, 1); gl.clear(gl.COLOR_BUFFER_BIT); }
        { const u = use('land'); gl.uniform4f(u.uF, ...uF); gl.uniform4f(u.uP, -d, hh, sm(3900, 4600, s), a); gl.uniform4f(u.uL, 0, DIE + 1.6, PX, PF + 3); gl.uniform3f(u.uBg, ...BG); gl.uniform3f(u.uInk, ...INK); gl.uniform3f(u.uLit, ...LIT); gl.uniform2f(u.uR, 170, H / 2); gl.uniform1f(u.uT, n / 1000); full('land'); }
        { const u = use('star'); gl.uniform4f(u.uF, ...uF); gl.uniform3f(u.uE, 0, hh, -d); gl.uniform2f(u.uD, D0, a * (1 - sm(4650, 5100, s))); bind('star', B.star, 4, [['aP', 4]]); gl.blendFunc(gl.ONE, gl.ONE); gl.drawArrays(gl.POINTS, 0, K.stars); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); }
        /* 底下换成真的第一屏以后，用真的那只这一刻的样子 */let real = landed != null && DICE.cur && DICE.cur.a && DICE.cur.a.cv; if (real && !K.ok) { try { K.ok = real.getContext('2d').getImageData(240, 320, 1, 1).data[3] > 0; } catch (e) {} } if (!K.ok) real = null; if (!real) FIN.pet(K.petc, 'idle', n); const u = use('pic'); gl.uniform4f(u.uF, ...uF); gl.uniform3f(u.uE, 0, hh, -d); gl.uniform1f(u.uM, a); tx(u.uT, K.T.pet, 0); if (real || K.pf !== K.petc._f) { K.pf = real ? 0 : K.petc._f; gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, real || K.petc); }
        const p1 = 186 * PF / F * 508 / 330, pw = p1 * 480 / 508, ft = p1 * 38 / 508; quad(PX - pw / 2, -ft, PF, PX + pw / 2, p1 - ft); if (K.dice) K.dice.forEach((b, i) => { tx(u.uT, K.T.dice, 0); const x = v => (v - W / 2) * b.d / F, y = v => 9.6 - (v - HZ) * b.d / F; quad(x(b.x), y(b.y + b.h), b.d, x(b.x + b.w), y(b.y), i / 2, 0, (i + 1) / 2, 1); }); }
      return {wait() {}, frame(u, n) { const dt = last == null ? 16 : clamp(n - last, 0, 60); last = n; let s = u * MS;
        /* 换底那一刻公用层会把 u 停住 500 毫秒；这里的时间不停 */ if (u >= LAND - 1e-4) { if (landed == null) landed = 0; landed += dt; at0 = Math.max(at0, LS + landed); s = at0; }
        for (const [q, v] of [[600, 14], [2600, [20, 30, 40]], [3500, 50], [TOUCH, 18]]) if (vib < q && s >= q) c.vib(v); vib = Math.max(vib, s); gl.viewport(0, 0, K.cv.width, K.cv.height); root.classList.toggle('ins-ui', s < SWAP);
        /* 第 0 格什么都不画，看见的就是真票夹；停稳了画布让开，露出来的是真的第一屏 */
        if (s < 12 || s >= SWAP && landed != null) { gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); return; }
        if (s < 3560) { hole(s); if (s > 3000) land(s, n, sm(3000, 3300, s) * .999); } else land(s, n, 1); }}; }};
}
