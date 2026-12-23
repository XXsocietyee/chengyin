/* 入梦 c：走进画。版画拆成十几层放进真的三维里，透视镜头走进去。
   开头的眼位 E0 在票前 660；每一层按自己的远近放大，从 E0 看过去和票面重合，镜头一动才错开。
   单位 = 封面像素；z=0 是票面，往里为正，y 朝下。田尽头那间屋的窗里是第二份同样的世界，缩到 K 倍，真的穿过去。
   猫、毛巾、碗、签、远山、人群是从高清扫描里抠的，其余照它重画，来历见 assets/dream/c/SOURCES.md */
{ const DIR = 'assets/dream/c/', D0 = 660, K = .1125, HUT = [-61, -60, 1700], SHJ = [70, -222, 1900], TILT = -.3;
  const load = s => new Promise((r, j) => { const i = new Image(); i.onload = () => r(i); i.onerror = j; i.src = s; });
  const VS = `attribute vec3 aP;attribute vec2 aU;attribute vec4 aC;attribute vec2 aM;uniform vec2 uPv,uR,uS,uF,uC;uniform vec3 uO,uE;uniform mat3 uV;varying vec3 vP;varying vec2 vU,vM;varying vec4 vC;
void main(){vec2 d=(aP.xy-uPv)*uS;vec3 p=vec3(d.x*uR.x-d.y*uR.y,d.x*uR.y+d.y*uR.x,0.)+vec3(uPv,aP.z)+uO;vP=p;vU=aU;vC=aC;vM=aM;vec3 q=uV*(p-uE);gl_Position=vec4(q.x*uF.x+uC.x*q.z,-q.y*uF.y+uC.y*q.z,q.z-1.,q.z);}`;
  /* aM.x：0 实色带木纹 1 贴图 2 田 3 天 4 票面（从中间化开）；aM.y：纹理多重 */
  const FS = `precision highp float;varying vec3 vP;varying vec2 vU,vM;varying vec4 vC;uniform sampler2D uT,uG;uniform vec3 uE,uL,uN;uniform vec4 uK;uniform float uA,uQ,uW,uX;uniform vec4 uTh;uniform vec3 uDr;float hs(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*61.7);}float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hs(i),hs(i+vec2(1.,0.)),f.x),mix(hs(i+vec2(0.,1.)),hs(i+1.),f.x),f.y);}
void main(){vec4 c=vec4(vC.rgb,1.);float a=vC.a*uA;vec2 pc=vP.xy*660./(660.+vP.z);float kd=vM.x;
if(kd<.5){c.rgb*=1.+(texture2D(uG,vU).g-.42)*vM.y;}
else if(kd<1.5){vec4 t=texture2D(uT,vU);c=t*vec4(vC.rgb,1.);}
else if(kd<2.5){float far=smoothstep(120.,900.,vP.z-uE.z);float i=mix(texture2D(uG,vec2(vP.x/300.,vP.z/330.)).r*.8,texture2D(uG,vec2(vP.x/1100.,vP.z/1100.)).r,far);float e=texture2D(uG,vec2(vP.x/1900.+.3,vP.z/700.)).g;c.rgb*=.9+.24*e;c.rgb=mix(c.rgb,vec3(.13,.13,.1),i*.8);
/* 落地那一段，地换成这套主题的地：x 星点 y 雪 z 湿路 w 旧木地 */float ds=vP.z-uE.z,sp=uDr.z<=0.?0.:1.-smoothstep(uDr.z*.62,uDr.z,length((vP.xz-uDr.xy)*vec2(1.,.8))+90.*vn(vP.xz/70.));
if(uTh.x>0.){vec2 g=vP.xz/9.;vec2 f=fract(g)-.5;float r=hs(floor(g));float s=smoothstep(.34*r,.02,length(f-(vec2(hs(floor(g)+7.),hs(floor(g)+3.))-.5)*.5))*step(.72,r);c.rgb=mix(c.rgb,vec3(.05,.05,.056)+s*(.5+.9*r)*smoothstep(1500.,150.,ds)+e*.05,uTh.x*sp);}
if(uTh.y>0.){float m=vn(vP.xz/150.)*.55+vn(vP.xz/47.)*.3+vn(vP.xz/13.)*.15;c.rgb=mix(c.rgb,mix(vec3(.12,.13,.145),vec3(.66,.72,.78),smoothstep(.36,.54,m))*(1.-i*.35),uTh.y*sp*smoothstep(0.,.35,1.35-m*.5));}
if(uTh.z>0.){float q=vn(vec2(vP.x/60.,vP.z/900.))*.65+vn(vec2(vP.x/17.,vP.z/240.))*.35,w=texture2D(uG,vec2(vP.x/90.,vP.z/300.)).b;vec2 t=abs(fract(vP.xz/vec2(150.,190.))-.5);float jn=smoothstep(.485,.498,max(t.x,t.y));vec3 rf=mix(vec3(.02,.42,.44),vec3(.62,.36,.06),smoothstep(-120.,260.,vP.x+90.*sin(vP.z/260.)));c.rgb=mix(c.rgb,vec3(.045,.07,.09)+rf*(.12+pow(q,2.6)*2.6)*(.5+w)*smoothstep(-200.,700.,ds)-jn*.02,uTh.z*sp);}
if(uTh.w>0.){vec2 t=abs(fract(vP.xz/vec2(130.,900.))-.5);float jn=smoothstep(.478,.497,t.x)+smoothstep(.496,.4995,t.y);float wd=texture2D(uG,vec2(vP.z/700.,vP.x/120.)).g;c.rgb=mix(c.rgb,vec3(.30,.235,.17)*(.62+wd*.8)*(1.-.55*min(jn,1.)),uTh.w*sp);}}
else if(kd<3.5){float y=vU.y;vec3 n=mix(vec3(.02,.03,.07),vec3(.05,.1,.22),smoothstep(0.,.55,y));n=mix(n,vec3(.30,.22,.30),smoothstep(.5,.86,y));n=mix(n,vec3(.52,.13,.12),smoothstep(.82,1.,y));c.rgb=mix(c.rgb,n,uX);}
else if(kd>4.5){vec2 q=vU*2.-1.;a*=smoothstep(1.,.1,length(q));}
else{vec4 t=texture2D(uT,vU);float r=length((vU-vec2(.44,.42))*vec2(1.,1.5));a*=max(smoothstep(uW-.32,uW,r+(texture2D(uG,vU).g-.4)*.1),smoothstep(.57,.76,vU.y));c=t;}
if(kd<3.8){float g=texture2D(uG,pc/90.).b-.5;c.rgb*=1.+g*.34;}
c.rgb*=mix(uL,uL*uN,kd>2.5?0.:uX);
if(uQ>0.){float t=(0.-uE.z)/max(vP.z-uE.z,1e-4);if(vP.z<0.)discard;vec2 h=uE.xy+t*(vP.xy-uE.xy);vec2 q=abs(h)-(uK.xy-uK.z);float d=length(max(q,0.))+min(max(q.x,q.y),0.)-uK.z;a*=clamp(.5-d*uK.w,0.,1.);}
if(kd>.5&&kd<4.5&&(kd<1.5||kd>3.8))gl_FragColor=vec4(c.rgb*a,c.a*a);else gl_FragColor=vec4(c.rgb*a,a);}`;

  /* 单调三次插值：不会冲过头，也不会倒着走 */
  const curve = P => { const n = P.length, d = [], m = []; for (let i = 0; i < n - 1; i++) d[i] = (P[i + 1][1] - P[i][1]) / (P[i + 1][0] - P[i][0]); m[0] = d[0]; m[n - 1] = d[n - 2]; for (let i = 1; i < n - 1; i++) { if (d[i - 1] * d[i] <= 0) m[i] = 0; else { const a = P[i][0] - P[i - 1][0], b = P[i + 1][0] - P[i][0]; m[i] = 3 * (a + b) / ((2 * b + a) / d[i - 1] + (b + 2 * a) / d[i]); } }
    return t => { if (t <= P[0][0]) return P[0][1]; if (t >= P[n - 1][0]) return P[n - 1][1]; let i = 0; while (t > P[i + 1][0]) i++; const h = P[i + 1][0] - P[i][0], s = (t - P[i][0]) / h, q = s * s, c = q * s; return (2 * c - 3 * q + 1) * P[i][1] + (c - 2 * q + s) * h * m[i] + (-2 * c + 3 * q) * P[i + 1][1] + (c - q) * h * m[i + 1]; }; };

  /* 走路的节拍（毫秒 → 走到哪）。离目标的距离取对数，越近越慢，眼里的速度才匀 */
  const R1 = 1734, R2 = 1990, p1 = curve([[0, -660], [380, -640], [760, -470], [1000, -270], [1230, -60], [1450, 40], [1720, 98], [1900, 180], [2060, 330], [2260, 760], [2440, 1215], [2600, 1500], [2760, 1656], [2900, 1704], [3000, 1714]].map(([t, z]) => [t, Math.log(R1 - z)])),
    z1 = t => R1 - Math.exp(p1(t)), p2 = curve([...[2740, 2790, 2840].map(t => [t, (z1(t) - HUT[2]) / K]), [2990, 100], [3140, 320], [3320, 780], [3480, 1090], [3600, 1185], [3700, 1215], [3900, 1310], [4200, 1490], [4500, 1655], [4700, 1718]].map(([t, z]) => [t, Math.log(R2 - z)])), z2 = t => R2 - Math.exp(p2(t));

  const mesh = (J) => { const V = [], O = {}, U = J.uv; let cur = null;
    const v = (p, u, c, m) => V.push(p[0], p[1], p[2], u[0], u[1], c[0] / 255, c[1] / 255, c[2] / 255, c[3] == null ? 1 : c[3], m[0], m[1]);
    const quad = (a, b, c, d, ua, ub, uc, ud, col, m, col2) => { const e = col2 || col; v(a, ua, col, m); v(b, ub, col, m); v(c, uc, e, m); v(a, ua, col, m); v(c, uc, e, m); v(d, ud, e, m); };
    const w = (x, y, z) => { const s = (D0 + z) / D0; return [(x - 180) * s, (y - 240) * s, z]; };
    const obj = (n, o, f) => { const s = V.length / 11; f(); O[n] = Object.assign({a: s, n: V.length / 11 - s, t: 0}, o); };
    /* 四个封面坐标的角 [x,y,z]，实色；g = 木纹多重，dir = 木纹横竖 */
    const face = (P, col, g = 0, dir = 0, col2) => { const W = P.map(p => w(...p)), u = P.map(p => dir ? [p[1] / 340 + p[0] * .003, p[0] / 60] : [p[0] / 340, (p[1] + p[2]) / 60]); quad(...W, ...u, col, [0, g], col2); };
    const rect = (x0, y0, x1, y1, z, col, g, dir) => face([[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], col, g, dir);
    const sl = (x0, x1, f, t, z, col, g) => face([[x0, f(x0) - t / 2, z], [x1, f(x1) - t / 2, z], [x1, f(x1) + t / 2, z], [x0, f(x0) + t / 2, z]], col, g);
    const spr = (n, z, o = {}) => { const [t, a, b, c, d, x, y, ww, hh] = U[n], X = o.x == null ? x : o.x, Y = o.y == null ? y : o.y, s = o.s || 1, A = w(X, Y, z), B = w(X + ww * s, Y + hh * s, z), C = o.world ? [[X, Y, z], [X + ww * s, Y + hh * s, z]] : [A, B], u0 = o.flip ? a + c : a, u1 = o.flip ? a : a + c; quad([C[0][0], C[0][1], z], [C[1][0], C[0][1], z], [C[1][0], C[1][1], z], [C[0][0], C[1][1], z], [u0, b], [u1, b], [u1, b + d], [u0, b + d], o.c || [255, 255, 255], [1, 0]); };
    const DK = [62, 34, 24], PK = [224, 146, 112], OR = [226, 156, 92], CR = [246, 236, 208], GN = [92, 88, 62];
    /* 直接贴版画：f(u,v) 给出封面坐标和远近；出了画边就折回来，斜的木条按坡度跟着错 */
    const fold = (x, a, b) => { const L = b - a; let t = ((x - a) % (2 * L) + 2 * L) % (2 * L); return a + (t > L ? 2 * L - t : t); };
    const pic = (f, nu, nv, a, b, k = 0) => { const P = (i, j) => { const [x, y, z] = f(i / nu, j / nv), X = fold(x, a, b); return [w(x, y, z), [X / 360, Math.min(479.5, Math.abs(y + (X - x) * k)) / 480]]; }; for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const A = P(i, j), B = P(i + 1, j), C = P(i + 1, j + 1), D = P(i, j + 1); quad(A[0], B[0], C[0], D[0], A[1], B[1], C[1], D[1], [255, 255, 255], [1, 0]); } }, mx = FIN.mix;
    /* —— 外面 —— */
    obj('sky', {z: 9000}, () => { const S = J.sky, N = S.length, y = i => i * 187 / (N - 1), f = (a, b, ca, cb, ta, tb) => { const A = w(180, a, 9000)[1], B = w(180, b, 9000)[1]; quad([-14000, A, 9000], [14000, A, 9000], [14000, B, 9000], [-14000, B, 9000], [0, ta], [0, ta], [0, tb], [0, tb], ca, [3, 0], cb); }; f(-900, 0, [7, 11, 36], S[0], 0, 0); for (let i = 0; i < N - 1; i++) f(y(i), y(i + 1), S[i], S[i + 1], i / (N - 1), (i + 1) / (N - 1)); f(187, 420, S[N - 1], S[N - 1], 1, 1); });
    obj('fuji', {t: 1, z: 6500}, () => spr('fuji', 6500));
    /* 田：一条起伏的坡，远处高 */
    const G = [[236, 262], [420, 215], [700, 150], [900, 112], [1100, 76], [1350, 34], [1700, -20], [2100, -74], [2640, -143]], gy = z => { for (let i = 1; i < G.length; i++) if (z <= G[i][0]) return FIN.mix(G[i - 1][1], G[i][1], (z - G[i - 1][0]) / (G[i][0] - G[i - 1][0])); return -143; }, gc = z => { const u = clamp((z - 760) / 460, 0, 1), k = clamp((z - 1300) / 1300, 0, 1); return [FIN.mix(FIN.mix(54, 128, u), 140, k), FIN.mix(FIN.mix(100, 122, u), 132, k), FIN.mix(FIN.mix(78, 98, u), 116, k)]; };
    obj('ground', {z: 2640}, () => { for (let z = 2640; z > 236;) { const n = Math.max(236, z - 100); for (let x = -3000; x < 3000; x += 1000) quad([x, gy(z), z], [x + 1000, gy(z), z], [x + 1000, gy(n), n], [x, gy(n), n], [0, 0], [0, 0], [0, 0], [0, 0], gc(z), [2, 0], gc(n)); z = n; } });
    obj('trees', {t: 1, z: 2600}, () => { const [, , , , , x, , w0] = U.trees; for (let i = -4; i < 5; i++) spr('trees', 2600, {x: x + i * w0, flip: i & 1}); });
    obj('house', {t: 1, z: 1700}, () => { const [t, a, b, c, d, x, y, W, H] = U.house, p = (X, Y) => [X + HUT[0], Y + HUT[1], 1700]; quad(p(x, y), p(x + W, y), p(x + W, y + H), p(x, y + H), [a, b], [a + c, b], [a + c, b + d], [a, b + d], [255, 255, 255], [1, 0]); });
    /* 屋上那扇窗的木框，厚 5 */
    obj('hole', {z: 1705}, () => { const p = (X, Y, z) => [X + HUT[0], Y + HUT[1], z], X = 18, Y = 27, q = (a, b, c, d, col) => quad(a, b, c, d, [0, 0], [.4, 0], [.4, .06], [0, .06], col, [0, .5]), e = 2.2; const ring = (x, y, w0, z, col) => { q(p(-x - w0, -y - w0, z), p(x + w0, -y - w0, z), p(x + w0, -y, z), p(-x - w0, -y, z), col); q(p(-x - w0, y, z), p(x + w0, y, z), p(x + w0, y + w0, z), p(-x - w0, y + w0, z), col); q(p(-x - w0, -y, z), p(-x, -y, z), p(-x, y, z), p(-x - w0, y, z), col); q(p(x, -y, z), p(x + w0, -y, z), p(x + w0, y, z), p(x, y, z), col); };
      ring(X, Y, e + .5, 1698, DK); ring(X + .3, Y + .3, e - .1, 1697.9, [168, 104, 70]); [[-X, -Y, X, -Y], [X, -Y, X, Y], [X, Y, -X, Y], [-X, Y, -X, -Y]].forEach(([a, b, c, d], i) => q(p(a, b, 1698), p(c, d, 1698), p(c, d, 1701), p(a, b, 1701), i % 2 ? [120, 70, 46] : [150, 92, 60])); });
    /* 去赶酉市的那一长队人，原画里就在这个位置 */
    obj('crowd', {t: 1, z: 1350}, () => { const [, , , , , x, , w0] = U.crowd; for (let i = -3; i < 4; i++) spr('crowd', 1350, {x: x + i * w0, flip: i & 1}); });
    /* 路两边的草：近的一丛一丛从身边过去 */
    const r = rng(41); for (let k = 0; k < 6; k++) obj('gr' + k, {t: 1, z: 1560 - k * 160}, () => { for (let i = 0; i < 9; i++) { const z = 1640 - k * 160 - i * 17, s = .9 + r() * .8, sd = i % 2 ? 1 : -1, x = FIN.mix(-24, -61, (z - 230) / 1470) + sd * (26 + r() * r() * 420) - 30 * s; spr('grass', z, {world: 1, x, y: gy(z) - 24 * s, s, flip: r() > .5, c: z > 1100 ? [190, 176, 150] : [255, 255, 255]}); } });
    obj('bare', {t: 1, z: 620}, () => spr('bare', 620)); obj('bush', {z: 1180}, () => { [[1180, -150, 1.5], [1040, 90, 1.7], [900, -210, 1.8], [820, 60, 1.6], [700, -120, 1.5]].forEach(([z, x, q], i) => { const s = q * 2.27, h = U.bush[8] * s; spr('bush', z, {world: 1, x: x - 30, y: gy(z) - h * .8, s, flip: i & 1}); }); });
    /* 影子：光从左上来，都往右下倒 */ const shade = (P, c) => quad(...P, [0, 0], [1, 0], [1, 1], [0, 1], [18, 20, 26, c], [5, 0]);
    obj('shC', {z: 178, room: 1}, () => shade([[108, 296], [186, 316], [176, 338], [100, 318]].map(([x, y]) => w(x, y, 178)), .5));
    obj('shH', {z: 1712}, () => shade([[-120, gy(1712) - .5, 1712], [14, gy(1712) - .5, 1712], [44, gy(1630) - .5, 1630], [-108, gy(1630) - .5, 1630]], .6));
    obj('shS', {z: 660}, () => { [[186, 640, 40], [258, 600, 54], [212, 520, 70]].forEach(([x, z, r]) => { const [X] = w(x, 300, z); shade([[X - r * .6, gy(z + 20), z + 20], [X + r * 2.2, gy(z + 20), z + 20], [X + r * 2.6, gy(z - 60), z - 60], [X - r * .4, gy(z - 60), z - 60]], .55); }); });
    obj('roofB', {t: 1, z: 640}, () => spr('roofB', 640)); obj('hut0', {t: 1, z: 600}, () => spr('hut0', 600)); obj('roofA', {t: 1, z: 520}, () => spr('roofA', 520)); obj('pine', {t: 1, z: 480}, () => spr('pine', 480)); obj('roofC', {t: 1, z: 430}, () => spr('roofC', 430));
    /* —— 窗 —— */
    const wl = x => 284 + (x - 47) * .265, gl = x => 309.5 + (x - 46) * .27, fl = x => 319 + (x - 46) * .291, dl = x => 391 + (x - 46) * .352, X0 = -110, X1 = 470;
    obj('shoji', {t: 5, z: 231, room: 1}, () => { pic((u, v) => [mx(X0, 65, u), mx(-180, 292, v), 231], 20, 6, 47.2, 63.4, .12); pic((u, v) => { const x = mx(319, X1, u); return [x, mx(-180, wl(x), v), 231]; }, 20, 6, 321.5, 354, .11); });
    const rail = f => { const P = (x, d, z) => [x, f(x) + d, z]; face([P(68, 2.6, 228), P(316, 2.6, 228), P(316, 2.6, 240), P(68, 2.6, 240)], [138, 74, 48], .5); face([P(68, -2.6, 228), P(316, -2.6, 228), P(316, -2.6, 240), P(68, -2.6, 240)], [196, 124, 82], .5); sl(68, 316, f, 5.4, 228, PK, .5); [[70, 97.4], [107, 137], [147, 176.8], [186.8, 217], [227, 257], [267, 296.6], [307.4, 313.6]].forEach(([a, b]) => pic((u, v) => { const x = mx(a, b, u); return [x, f(x) + mx(-3.3, 3.3, v), 227.9]; }, 1, 1, 0, 360)); };
    obj('rail0', {t: 5, z: 240, room: 1}, () => rail(x => 121.5 + (x - 69) * .131)); obj('rail1', {t: 5, z: 240, room: 1}, () => rail(x => 142.5 + (x - 69) * .149));
    [[97.7, 106.9], [137.2, 146.8], [177, 186.7], [217.2, 226.8], [257, 266.7], [296.8, 307]].forEach(([a, b], i) => obj('post' + i, {t: 5, z: 238, room: 1}, () => { const y = wl((a + b) / 2) + 1, m = (a + b) / 2, T = -190; [[a, [176, 102, 74]], [b, [120, 66, 42]]].forEach(([x, c]) => face([[x, T, 222], [x, T, 238], [x, y, 238], [x, y, 222]], c, .5, 1)); rect(a, T, b, y, 222.1, DK); pic((u, v) => [mx(a + .55, b - .55, u), mx(T, y, v), 222], 1, 4, 0, 360); }));
    obj('sill', {t: 5, z: 231, room: 1}, () => { const g2 = x => gl(x) + 4.6; pic((u, v) => { const x = mx(X0, X1, u); return [x, mx(wl(x) - .5, gl(x), v), mx(231, 180, v)]; }, 24, 4, 48, 312, .27); pic((u, v) => { const x = mx(X0, X1, u); return [x, mx(gl(x), g2(x), v), mx(180, 172, v)]; }, 24, 1, 48, 312, .27); pic((u, v) => { const x = mx(X0, X1, u); return [x, mx(g2(x), fl(x) + .4, v), 171]; }, 24, 1, 48, 312, .28); });
    obj('dado', {t: 5, z: 172, room: 1}, () => { pic((u, v) => { const x = mx(X0, X1, u); return [x, mx(fl(x), dl(x), v), 171.5]; }, 24, 2, 48, 352, .32); pic((u, v) => { const x = mx(X0, X1, u), y = mx(dl(x) - .6, 700, v); return [x, y, mx(171, 40, v)]; }, 24, 10, 48, 300, .352); });
    obj('cat', {z: 180, room: 1}, () => spr('cat', 180)); obj('catF', {z: 179.6, room: 1}, () => spr('catF', 179.6)); obj('earL', {z: 179.8, room: 1}, () => spr('earL', 179.8)); obj('earR', {z: 179.7, room: 1}, () => spr('earR', 179.7));
    obj('towel', {z: 167, room: 1}, () => spr('towel', 167)); obj('bowl', {z: 174, room: 1}, () => spr('bowl', 174));
    obj('pill', {t: 5, z: 172, room: 1}, () => [[64, 70, 315], [314.4, 320, 386]].forEach(([a, b, y]) => { face([[b, -190, 166], [b, -190, 176], [b, y, 176], [b, y, 166]], [140, 78, 52], .5, 1); face([[a, -190, 166], [a, -190, 176], [a, y, 176], [a, y, 166]], [176, 102, 74], .5, 1); rect(a, -190, b, y, 166.1, DK); pic((u, v) => [mx(a + .4, b - .4, u), mx(-190, y, v), 166], 1, 4, 0, 360); }));
    obj('screen', {z: 92, room: 1}, () => { rect(X0 - 60, -260, 18, 780, 92, [238, 224, 190]); rect(17.6, -260, 46, 780, 91.6, [20, 19, 22]); for (let y = -240; y < 780; y += 112) spr('silk', 91.2, {y}); face([[46, -260, 91.6], [46, -260, 100], [46, 780, 100], [46, 780, 91.6]], [44, 40, 40]); rect(355, -260, 360, 780, 120, [24, 22, 22]); });
    obj('sign', {z: 64, room: 1}, () => spr('sign', 64)); obj('seal2', {z: 52, room: 1}, () => spr('seal2', 52)); obj('seal1', {z: 40, room: 1}, () => spr('seal1', 40));
    /* 雁：封面上那一行行小点，每个点一只 */
    const bird = [[158, 145], [163, 142], [168, 139.5], [165, 126], [170, 123.5], [169, 129], [175, 126], [177, 120], [190, 126], [195, 127], [189, 117], [188, 113], [195, 110], [202, 108], [208, 105], [204, 102], [209, 100], [214, 98], [197, 92], [202, 90.5], [203, 93], [207, 89], [208, 93.5], [213, 91], [230, 84.5], [234, 83], [239, 81]];
    for (let i = 0; i < 4; i++) obj('goose' + i, {z: 1500}, () => spr('goose' + i, 1500, {x: 170, y: 232, s: .24}));
    /* 票的边：剪开的纸，有厚度（z 从 0 到 1，厚薄在画的时候定） */
    obj('edge', {z: 0}, () => { const P = [], rr = 30; [[1, -1, -90], [1, 1, 0], [-1, 1, 90], [-1, -1, 180]].forEach(([sx, sy, a]) => { for (let i = 0; i <= 8; i++) { const q = (a + i * 11.25) * Math.PI / 180; P.push([sx * (160 - rr) + Math.cos(q) * rr, sy * (240 - rr) + Math.sin(q) * rr]); } }); P.forEach((p, i) => { const n = P[(i + 1) % P.length], L = p[1] + n[1] > 440 ? 1 : p[1] + n[1] < -440 ? .55 : .8, c = [[250, 242, 222], [214, 198, 166], [120, 104, 84]]; [[0, .12, 0], [.12, .86, 1], [.86, 1, 2]].forEach(([a, b, k]) => quad([p[0], p[1], a], [n[0], n[1], a], [n[0], n[1], b], [p[0], p[1], b], [i / 9, 0], [i / 9 + .1, 0], [i / 9 + .1, b], [i / 9, b], c[k].map(x => x * L), [0, .5])); }); });
    const full = (n, z) => obj(n, {z}, () => quad([-160, -240, z], [160, -240, z], [160, 240, z], [-160, 240, z], [0, 0], [1, 0], [1, 1], [0, 1], [255, 255, 255], [n === 'face' ? 4 : 1, 0])); full('face', 0);
    /* —— 最后一扇：两扇纸门（中心在 0,0），开口 240×372 —— */
    const HX = 120, HY = 186, q3 = (a, b, c, d, col, g = .6, u = [[0, 0], [.5, 0], [.5, .1], [0, .1]]) => quad(a, b, c, d, ...u, col, [0, g]), bx = (x0, y0, x1, y1, z, col, g, v) => q3([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], col, g, v ? [[y0 / 340, x0 / 60], [y0 / 340, x1 / 60], [y1 / 340, x1 / 60], [y1 / 340, x0 / 60]] : [[x0 / 340, y0 / 60], [x1 / 340, y0 / 60], [x1 / 340, y1 / 60], [x0 / 340, y1 / 60]]);
    obj('gap', {z: 0}, () => bx(-HX, -HY, HX, HY, 0, [255, 255, 255], 0));
    [0, 1].forEach(s => { const x0 = s ? -1 : -HX - 2, x1 = s ? HX + 2 : 1, zz = s ? -2 : -5; obj('paper' + s, {z: 0}, () => { q3([x0, -HY, zz], [x1, -HY, zz], [x1, HY * .3, zz], [x0, HY * .3, zz], [236, 222, 190], 0); quad([x0, HY * .3, zz], [x1, HY * .3, zz], [x1, HY, zz], [x0, HY, zz], [0, 0], [1, 0], [1, 1], [0, 1], [236, 222, 190], [0, 0], [206, 186, 152]); }); obj('sash' + s, {z: 0}, () => { const n = 3, m = 7, b = (a, c, d, e, col, v) => { bx(a - .5, c - .5, d + .5, e + .5, zz - 3, [30, 19, 15], 0); bx(a, c, d, e, zz - 3.2, col, .8, v); }; for (let i = 1; i < n; i++) { const x = FIN.mix(x0 + 7, x1 - 7, i / n); b(x - 1.3, -HY, x + 1.3, HY, [150, 92, 62], 1); } for (let i = 1; i < m; i++) { const y = FIN.mix(-HY + 8, HY - 26, i / (m - 1)); b(x0, y - 1.3, x1, y + 1.3, [158, 98, 66]); } b(x0, HY - 26, x1, HY, [140, 84, 56]); b(x0, -HY, x1, -HY + 8, [166, 102, 70]); b(x0, -HY, x0 + 7, HY, [160, 98, 66], 1); b(x1 - 7, -HY, x1, HY, [160, 98, 66], 1); }); });
    /* 阿蓬走过去的影子：一格一帧 */ for (let i = 0; i < 8; i++) obj('pet' + i, {z: 0}, () => { const a = (i % 4) / 4, b = (i >> 2) / 2; quad([-150, -160, -6], [150, -160, -6], [150, 160, -6], [-150, 160, -6], [a, b], [a + .25, b], [a + .25, b + .5], [a, b + .5], [255, 255, 255], [1, 0]); });
    /* 门里漏出来的光，铺在门前的地上 */ obj('beam', {z: 1890}, () => { const x = SHJ[0]; for (const [z0, z1, a, b] of [[1890, 1380, 130, 330]]) quad([x - a, gy(z0) - 1, z0], [x + a, gy(z0) - 1, z0], [x + b, gy(z1) - 1, z1], [x - b, gy(z1) - 1, z1], [0, .5], [1, .5], [1, 1], [0, 1], [255, 255, 255], [5, 0]); });
    obj('jamb', {z: 0}, () => { const e = 17, C = [PK, [188, 112, 80]]; [[-HX, 1], [HX, 0]].forEach(([x, k]) => q3([x, -HY, -16], [x, -HY, 8], [x, HY, 8], [x, HY, -16], k ? [150, 88, 60] : [112, 62, 42])); q3([-HX, -HY, -16], [HX, -HY, -16], [HX, -HY, 8], [-HX, -HY, 8], [104, 58, 40]); q3([-HX, HY, -16], [HX, HY, -16], [HX, HY, 8], [-HX, HY, 8], [196, 122, 86]);
      const B = (a, c, d, f, col, v) => { bx(a - 1, c - 1, d + 1, f + 1, -16, [40, 22, 16], 0); bx(a, c, d, f, -16.2, col, .9, v); }; B(-HX - e, -HY, -HX, HY, C[0], 1); B(HX, -HY, HX + e, HY, C[0], 1); /* 上下两根轨伸到两边，门滑出去有地方走 */ const q = HX * 2 + 12; B(-q, -HY - e, q, -HY, C[1]); B(-q, HY, q, HY + e, C[1]); });
    return {V: new Float32Array(V), O, bird, gy}; };

  /* 重的活全在 prep：取图、编着色器、传贴图、抠票上的字。票夹一开就做，点「开始游戏」只摆第一帧 */
  let kit = null;
  const prep = T => { const W = ph().offsetWidth, H = ph().offsetHeight, id = [T.id, T.name, T.cover, W, H].join(); if (kit && kit.id === id && !kit.used) return kit.p; if (kit && !kit.used) kit.free(); const me = kit = {id, used: 0, idle: 0, free() { clearInterval(this.tm); const x = this.gl && this.gl.getExtension('WEBGL_lose_context'); x && x.loseContext(); this.gl = null; if (kit === this) kit = null; }};
    /* 用完了，或者人离开票夹没点，就把显卡里的东西还回去 */
    me.tm = setInterval(() => { if (me.cv && me.cv.isConnected) { me.seen = 1; return; } if (me.used ? me.seen : !document.querySelector('.wlt') && ++me.idle > 3) me.free(); }, 700);
    me.p = make(T, W, H, me); me.p.catch(() => me.free()); return me.p; };
  async function make(T, W, H, me) {
    const tk = FIN.hand().ticket, dpr = clamp(devicePixelRatio || 1, 1, 2), card = [...document.querySelectorAll('.wlt-c')].pop(), [fc, iA, iB, iG, iN, iP, J] = await Promise.all([MORPH.face(T, tk.w, tk.h, Math.max(dpr, 2), false, card && {card}), load(DIR + 'room.webp'), load(DIR + 'land.webp'), load(DIR + 'tile.webp'), load(DIR + 'plate.webp'), load('pet/walk.webp'), fetch(DIR + 'atlas.json').then(r => r.json())]);
    const cv = h('canvas', {class: 'drc', width: Math.round(W * dpr), height: Math.round(H * dpr), 'aria-hidden': 'true'});
    const gl = me.gl = cv.getContext('webgl', {alpha: true, premultipliedAlpha: true, antialias: true, depth: false, stencil: false, preserveDrawingBuffer: false});
    const {V, O, bird} = mesh(J), sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(x)); return x; }, pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); ['aP', 'aU', 'aC', 'aM'].forEach((n, i) => gl.bindAttribLocation(pr, i, n)); gl.linkProgram(pr); gl.useProgram(pr);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, V, gl.STATIC_DRAW); [[3, 0], [2, 3], [4, 5], [2, 9]].forEach(([n, o], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 44, o * 4); });
    const L = {}; 'uPv uR uS uF uC uO uE uV uT uG uL uN uK uA uQ uW uX uTh uDr'.split(' ').forEach(n => { L[n] = gl.getUniformLocation(pr, n); }); const an = gl.getExtension('EXT_texture_filter_anisotropic');
    const tex = (im, pot, rep) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, !rep); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im); const k = rep ? gl.REPEAT : gl.CLAMP_TO_EDGE; gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, k); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, k); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, pot ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); if (pot) { gl.generateMipmap(gl.TEXTURE_2D); if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(rep ? 8 : 2, gl.getParameter(an.MAX_TEXTURE_MAX_ANISOTROPY_EXT))); } return t; };
    /* 阿蓬的影子：就是它走路那张图，只留轮廓，画得小一点，放大就软了 */
    const pc = h('canvas', {width: 1024, height: 512}); { const x = pc.getContext('2d'); for (let i = 0; i < 8; i++) { const f = i * 2; x.drawImage(iP, f % 8 * 480, (f >> 3) * 508, 480, 508, (i % 4) * 256 + 14, (i >> 2) * 256 + 6, 228, 242); } x.globalCompositeOperation = 'source-in'; x.fillStyle = '#1a1210'; x.fillRect(0, 0, 1024, 512); }
    const TX = [tex(iA, 1), tex(iB, 1), tex(fc), null, tex(pc, 1), tex(iN, 1)], TG = tex(iG, 1, 1); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, TG); gl.activeTexture(gl.TEXTURE0); gl.uniform1i(L.uT, 0); gl.uniform1i(L.uG, 1);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.viewport(0, 0, cv.width, cv.height); gl.clearColor(0, 0, 0, 0);
    me.cv = cv; /* 空画一遍，免得第一帧才真正编译 */ gl.uniform1f(L.uA, 0); gl.drawArrays(gl.TRIANGLES, 0, V.length / 11); gl.clear(gl.COLOR_BUFFER_BIT);
    return {me, cv, gl, L, O, bird, TX, dpr};
  }

  /* 四个主题：落地那段的地、夜色、门上的光 */
  const LOOK = {stardust: {th: [1, 0, 0, 0], n: [.5, .54, .72], l: [.94, .95, 1], g: [.86, .92, 1.12]}, survival: {th: [0, 1, 0, 0], n: [.62, .7, .82], l: [.92, .97, 1.02], g: [.9, 1, 1.1]}, cyber: {th: [0, 0, 1, 0], n: [.34, .56, .72], l: [.86, .98, 1], g: [.74, 1.06, 1.05]}, paper: {th: [0, 0, 0, 1], n: [.74, .6, .46], l: [1.02, .97, .88], g: [1.2, .98, .66]}};

  DREAM.of.c = {ms: 4700, land: 3600 / 4700, hold: 1640 / 4700, prep, async build(root, T, c, w) {
    const tk = c.hand.ticket, LK = LOOK[T.look] || LOOK.stardust; let got = 0; const p0 = prep(T).finally(() => { got = 1; });
    /* 还没备好就点了：票先朝你抬一抬，不干等 */ { const t0 = performance.now(), f = () => { if (got) return w.set({}); const q = (performance.now() - t0) / 1000; w.set({s: 1 + .03 * (1 - Math.exp(-q * 3)) + Math.sin(q * 3) * .004}); requestAnimationFrame(f); }; f(); }
    const {me, cv, gl, L, O, bird, TX, dpr} = await p0; me.used = 1; root.append(cv);
    const F = D0 * tk.w / 320, W = c.W, H = c.H, S = FIN.seg, E = FIN.E, mix = FIN.mix, M = new Float32Array(9); let tx = -1, eye = [0, 0, 0], roll = 0, PX = 0, PY = 0;
    const draw = (n, o = {}) => { const q = O[n]; if (!q || q.z + (o.dz || 0) < eye[2] - 2 && !o.any) return; const t = o.t == null ? q.t : o.t; if (t !== tx) { gl.bindTexture(gl.TEXTURE_2D, TX[t]); tx = t; } const a = o.r || 0, p = o.p || [0, 0], s = o.s == null ? 1 : o.s; gl.uniform2f(L.uPv, p[0], p[1]); gl.uniform2f(L.uR, Math.cos(a), Math.sin(a)); gl.uniform2f(L.uS, o.sx == null ? s : o.sx, o.sy == null ? s : o.sy); gl.uniform3f(L.uO, o.x || 0, o.y || 0, o.dz || 0); gl.uniform1f(L.uA, o.a == null ? 1 : o.a); gl.drawArrays(gl.TRIANGLES, q.a, q.n); };
    const cam = (e, yaw, pit, rl) => { eye = e; const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pit), sp = Math.sin(pit), cr = Math.cos(rl), sr = Math.sin(rl), a = [cy, 0, -sy], b = [-sy * sp, cp, -cy * sp], f = [sy * cp, sp, cy * cp]; for (let i = 0; i < 3; i++) { M[i * 3] = cr * a[i] - sr * b[i]; M[i * 3 + 1] = sr * a[i] + cr * b[i]; M[i * 3 + 2] = f[i]; } gl.uniformMatrix3fv(L.uV, false, M); gl.uniform3f(L.uE, e[0], e[1], e[2]); };
    const clip = (on, rr) => { gl.uniform1f(L.uQ, on ? 1 : 0); if (on) gl.uniform4f(L.uK, 160, 240, rr, F * dpr / Math.max(.5, -eye[2])); };
    const lit = (r, g, b) => gl.uniform3f(L.uL, r, g, b);
    /* 雁：back = 尾巴朝前倒着飞 */
    const geese = (n, k, back) => bird.forEach(([x, y], i) => { const s = (660 + 1500) / 660, q = n / 1000 * (back ? -1 : 1), f = Math.floor((n / 95 + i * 1.7) % 4), bob = Math.sin(n / 420 + i) * 2; draw('goose' + [0, 1, 2, 3][f], {any: eye[2] < 1490, p: [(172.4 - 180) * s, (234 - 240) * s], x: (x - 172.4) * s + (q * 34 + k) * (1 + i % 5 * .06), y: (y - 234) * s - (q * 12 + k * .35) + bob, r: -.3, s: 1 + Math.abs(k) * (back ? .02 : .002)}); });
    const ear = (n, t0) => { const v = n - t0; return v < 0 || v > 520 ? 0 : Math.exp(-v / 170) * Math.sin(v / 34) * .42; };
    /* v：0 = 第一次进来，1 = 第二次，全歪了 */
    const world = (n, t, two) => { const v = two ? S(t, 2760, 3350, E.io) : 0, wx = v; gl.uniform1f(L.uX, wx * .9); gl.uniform3f(L.uN, LK.n[0], LK.n[1], LK.n[2]); { gl.uniform4f(L.uTh, LK.th[0], LK.th[1], LK.th[2], LK.th[3]); /* 主题的地从门槛里漫出来 */ gl.uniform3f(L.uDr, SHJ[0], SHJ[2], two ? 60 * S(t, 3000, 3250) + 760 * S(t, 3200, 3620, E.io) + 1100 * S(t, 3620, 4250, E.io) : 0); }
      lit(1, 1, 1); draw('sky', {any: 1}); draw('fuji'); geese(n, two ? -v * 90 : S(t, 900, 2500) * 90, two); draw('ground'); draw('trees'); };
    const near = (n, t, two) => { const v = two ? S(t, 2760, 3350, E.io) : 0, sp = 0; for (let k = 0; k < 6; k++) draw('gr' + k, {any: eye[2] < O['gr' + k].z + 78}); draw('shS'); draw('bare'); draw('roofB'); draw('bush'); draw('hut0'); draw('roofA'); draw('pine'); draw('roofC');
      const g = two ? 1 - .25 * v : mix(1, .9, S(t, 950, 1500)) + .1 * S(t, 1650, 1900); lit(g, g * (two ? 1 : mix(1, .985, S(t, 950, 1500))), g * (two ? 1 : mix(1, .92, S(t, 950, 1500)))); draw('shoji');
      for (let i = 0; i < 2; i++) draw('rail' + i); for (let i = 0; i < 6; i++) draw('post' + i);
      draw('sill'); draw('dado');
      if (!two) { const b = Math.sin(n / 620), cp = [(128 - 180) * 1.273, (321 - 240) * 1.273], e1 = ear(t, 1120) + ear(t, 1560), hx = {p: cp, sy: 1 + b * .008, s: 1}; draw('shC'); draw('cat', hx); draw('earL', {p: [(146.5 - 180) * 1.273, (266 - 240) * 1.273], r: ear(t, 1150) * .7, y: -b * .5}); draw('earR', {p: [(150 - 180) * 1.273, (266 - 240) * 1.273], r: e1, y: -b * .5}); }
      draw('bowl'); draw('towel'); draw('pill'); draw('screen'); draw('sign'); draw('seal2'); draw('seal1'); };
    /* 第二份世界里的猫：远处一只大得不像话的，从屋外看过去，大小位置正好落在窗台上 */
    const big = (n, t) => { const v = S(t, 2790, 3330, E.io), z = 2300, s = (660 + z) / 660 / 1.273, bx = (128 - 180) * 1.273, by = (321 - 240) * 1.273, k = mix(s, 10, v), X = mix(bx * s, -176, v), Y = mix(by * s, -70, v), o = {any: 1, dz: z - 180, p: [bx, by], s: k, x: X - bx, y: Y - by}, gw = glow(t); gl.uniform1f(L.uX, v * .5 * (1 - gw * .5)); lit(mix(1, LK.g[0], gw), mix(1, LK.g[1], gw), mix(1, LK.g[2], gw)); draw('cat', o);
      const at = (nm, px, py, r, sx) => { const ex = (px - 180) * 1.273, ey = (py - 240) * 1.273; draw(nm, {any: 1, dz: z - 180, p: [ex, ey], s: k, sx: sx == null ? k : k * sx, r, x: X + (ex - bx) * k - ex, y: Y + (ey - by) * k - ey}); };
      /* 门开之前回头看你一眼，就这一次：版画里的动作，一下就转过来 */ const tn = S(t, 3300, 3420, E.out3); if (t < 3300) { at('earL', 146.5, 266, ear(t, 3120) * .7); at('earR', 150, 266, ear(t, 3080)); } else at('catF', 146.6, 277.5, (1 - tn) * .16 + ear(t, 3560) * .1, .9 + .1 * tn); };
    /* 门里的光：先从纸后面透出来，再从缝里漏到地上 */ const glow = t => Math.min(1, .55 * S(t, 3330, 3600, E.io) + (ln ? .45 * S(nn - ln, 0, 420, E.io) : 0));
    const last = (n, t, open) => { const g = {any: 1, r: -roll, x: SHJ[0], y: SHJ[1], dz: SHJ[2]}, sd = (o, d) => ({...g, x: g.x + Math.cos(-roll) * d, y: g.y + Math.sin(-roll) * d}); gl.uniform1f(L.uX, 0);
      if (open > 0) { gl.blendFunc(gl.ZERO, gl.ONE_MINUS_SRC_ALPHA); draw('gap', g); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); }
      const gw = glow(t), l = mix(.86, .72, S(t, 3100, 3400)); if (open < 1) { const a = sd(0, -open * 118), b = sd(1, open * 118), q = i => mix(l * LK.l[i], LK.g[i], gw); lit(q(0), q(1), q(2)); draw('paper0', a); draw('paper1', b);
        /* 阿蓬从纸后面走过来，越贴近纸越实，停在它真正站的地方 */ const w1 = S(t, 3400, 3600) * .35 + (ln ? S(nn - ln, 0, 380, E.out2) * .65 : 0); if (w1 > 0 && open < .5) { const f = Math.floor(nn / 95) % 8, k = mix(1.2, .86, w1); lit(1, 1, 1); draw('pet' + (w1 < 1 ? f : 0), {...g, t: 4, s: k, x: g.x + Math.cos(-roll) * mix(50, -36, w1) + Math.sin(roll) * -84, y: g.y - 84 - Math.sin(roll) * mix(50, -36, w1), a: .62 * Math.min(1, w1 * 1.6) * (1 - S(open, .03, .3))}); }
        lit(l * LK.l[0], l * .97 * LK.l[1], l * .93 * LK.l[2]); draw('sash0', a); draw('sash1', b); } lit(l * .95 * LK.l[0], l * .92 * LK.l[1], l * .9 * LK.l[2]); draw('jamb', g); };
    const beam = (t, open) => { const gw = glow(t), a = gw * .3 + open * .35; if (a > .01) { gl.uniform1f(L.uX, 0); lit(LK.g[0], LK.g[1], LK.g[2]); draw('beam', {any: 1, a: Math.min(.6, a)}); } };

    /* 手：拖着往哪边看就往哪边看，松手弹回来；没拖就跟着倾斜；都没有就自己慢慢晃 */
    let lx = 0, ly = 0, vx = 0, vy = 0, ox = 0, oy = 0, dn = false, pn = 0, bz = {}, hid = 0, ln = 0, nn = 0;
    const look = n => { const d = Math.min(50, pn ? n - pn : 16) / 1000; pn = n; const th = c.touch || {}; if (th.down) { if (!dn) { dn = true; ox = th.x + lx * W * .42; oy = th.y + ly * H * .3; } } else dn = false; const gx = th.down ? clamp((ox - th.x) / (W * .42), -1.25, 1.25) : (th.tx || 0) * .7, gy = th.down ? clamp((oy - th.y) / (H * .3), -1, 1) : (th.ty || 0) * .5, k = th.down ? 260 : 60, z = th.down ? 26 : 11; for (let i = 0; i < 4; i++) { const q = d / 4; vx += ((gx - lx) * k - vx * z) * q; vy += ((gy - ly) * k - vy * z) * q; lx += vx * q; ly += vy * q; } };
    const buzz = (k, on, p) => { if (on && !bz[k]) { bz[k] = 1; c.vib(p); } };
    const paint = (t, n) => { nn = n; look(n); if (!hid) { hid = 1; w.card.style.visibility = 'hidden'; }
      buzz('in', t > 1150, 14); buzz('bar', t > 1930, [5, 30, 5]); buzz('hut', t > 2800, [16, 50, 8]); buzz('crack', ln && n - ln > 340, 6); buzz('open', t > 3660, [8, 40, 8]);
      const zA = z1(t), zl = t < 2760 ? (zA - HUT[2]) / K : z2(t) + (ln ? 14 * S(n - ln, 0, 700, E.io) : 0), z = t < 2760 ? zA : HUT[2] + zl * K, in2 = zl >= 0;
      /* 眼位：先对着票，再偏到猫那边，从第二、第三根窗棂之间出去，压低掠过田，对准那扇窗 */
      const br = Math.sin(n / 900), sw = Math.sin(n / 1370), mv = S(t, 150, 900);
      const X = curveX(t), Y = curveY(t), far = Math.max(1, HUT[2] - z), amp = mv * (t < 1500 ? 1 : mix(1, .2, S(t, 1500, 1850)) + .8 * S(t, 2000, 2300)) * Math.min(1, far / 420), dx = (lx * 46 + sw * 2.4) * amp, dy = (ly * 26 + br * 2) * amp;
      const aim = lx * .1 * mv + (t < 2700 ? curveA(t) : 0) - dx / Math.max(260, Math.min(far, 900)) * .7, pit = ly * .06 * mv + (t < 2700 ? curveB(t) : 0) - dy / Math.max(260, Math.min(far, 900)) * .7;
      PX = (tk.x + tk.w / 2 - W / 2) * (1 - S(t, 500, 1300, E.io)); PY = (tk.y + tk.h / 2 - H / 2) * (1 - S(t, 500, 1300, E.io));
      gl.uniform2f(L.uF, F / (W / 2), F / (H / 2)); gl.uniform2f(L.uC, PX / (W / 2), -PY / (H / 2)); gl.disable(gl.SCISSOR_TEST); gl.clear(gl.COLOR_BUFFER_BIT); tx = -1;
      const e1 = [X + dx, Y + dy, z], q1 = (e1[0] - HUT[0]) / K, q2 = (e1[1] - HUT[1]) / K;
      const l2 = S(t, 3000, 3560, E.io), side = (lx * 46 + sw * 2.4) * S(t, 2850, 3150), up = (ly * 26 + br * 2) * S(t, 2850, 3150), e2 = in2 ? [mix(curveP(t), SHJ[0] + /* 门缝对着阿蓬的眼睛 */ W * .1 / F * (SHJ[2] - zl) * (1 - S(t, 3680, 4250, E.io)), l2) + side * (1 - .6 * S(t, 3800, 4500)), mix(curveQ(t), SHJ[1], l2) + up * (1 - .6 * S(t, 3800, 4500)), zl] : [q1, q2, zl];
      roll = in2 ? TILT * S(t, 2860, 3600, E.io) : 0; const open = (() => { /* 门先被推开一条缝，停一停，再滑开；底下那一屏这时已经是真的了 */ if (t >= 3599 && !ln) ln = n; return Math.max(ln ? S(n - ln, 340, 500, E.out3) * .075 : 0, S(t, 3630, 4260, E.io)); })(), a2 = in2 ? [lx * .1 - side / 900, ly * .06 - up / 900] : [aim, pit];
      if (!in2) {
        cam(e1, aim, pit, 0); const rr = 30, C = z < 0; clip(C, rr); world(n, t, false); draw('shH'); draw('house');
        if (z > -400) { /* 屋里那张画 */ const p = (x, y) => { const q = [HUT[0] + x - e1[0], HUT[1] + y - e1[1], HUT[2] - z], a = M[0] * q[0] + M[3] * q[1] + M[6] * q[2], b = M[1] * q[0] + M[4] * q[1] + M[7] * q[2], d = Math.max(.01, M[2] * q[0] + M[5] * q[1] + M[8] * q[2]); return [W / 2 + PX + a / d * F, H / 2 + PY + b / d * F]; }, A = p(-18, -27), B = p(18, 27), x0 = clamp(Math.floor(A[0]) - 2, 0, W), x1 = clamp(Math.ceil(B[0]) + 2, 0, W), y0 = clamp(Math.floor(A[1]) - 2, 0, H), y1 = clamp(Math.ceil(B[1]) + 2, 0, H);
          if (x1 > x0 && y1 > y0) { gl.enable(gl.SCISSOR_TEST); gl.scissor(x0 * dpr, (H - y1) * dpr, (x1 - x0) * dpr, (y1 - y0) * dpr); cam(e2, aim, pit, 0); clip(true, .5); world(n, t, true); near(n, t, true); big(n, t); gl.disable(gl.SCISSOR_TEST); } cam(e1, aim, pit, 0); gl.uniform1f(L.uX, 0); lit(1, 1, 1); clip(C, rr); draw('hole'); }
        draw('crowd'); near(n, t, false); lit(1, 1, 1);
        if (C) { clip(false); const th = 26 * S(t, 260, 900, E.io); if (th > .01) edge(th); { gl.uniform1f(L.uW, S(t, 60, 900, E.io) * 1.75); clip(true, rr); draw('face', {t: 2, any: 1, a: S(-z, 4, 24)}); clip(false); } }
      } else { clip(false); cam(e2, a2[0], a2[1], roll); world(n, t, true); draw('crowd'); beam(t, open); near(n, t, true); big(n, t); last(n, t, open); }
    };
    const edge = th => { const q = O.edge; gl.uniform2f(L.uPv, 0, 0); gl.uniform2f(L.uR, 1, 0); gl.uniform2f(L.uS, 1, 1); gl.uniform3f(L.uO, 0, 0, 0); gl.uniform1f(L.uA, 1); /* 厚薄：把 z 拉长，等于把镜头和这一圈都按 z 缩放 */ for (let i = 0; i < 3; i++) M[6 + i] *= th; const z = eye[2]; gl.uniformMatrix3fv(L.uV, false, M); gl.uniform3f(L.uE, eye[0], eye[1], z / th); gl.drawArrays(gl.TRIANGLES, q.a, q.n); for (let i = 0; i < 3; i++) M[6 + i] /= th; gl.uniformMatrix3fv(L.uV, false, M); gl.uniform3f(L.uE, eye[0], eye[1], z); };
    const curveX = curve([[0, 0], [500, 0], [1150, -14], [1500, -26], [1750, -25], [2050, -24], [2700, HUT[0]], [4700, HUT[0] + .01]]), curveY = curve([[0, 0], [500, 0], [1150, 4], [1500, 6], [1750, -2], [2000, -16], [2300, -34], [2700, HUT[1]], [4700, HUT[1] - .01]]), curveA = curve([[0, 0], [700, 0], [1250, -.05], [1500, -.1], [1750, -.05], [2000, 0], [2700, 0.0001]]), curveB = curve([[0, 0], [700, 0], [1250, .06], [1500, .1], [1750, .04], [2050, .07], [2350, .02], [2700, 0]]), curveP = curve([[2700, 0], [2950, -22], [3300, -20], [4700, 0]]), curveQ = curve([[2700, 0], [2950, -14], [3300, -30], [4700, -31]]);
    paint(0, 0); pn = 0;
    return {frame(u, n) { paint(u * 4700, n); }, wait() {}, paint};
  }};
}
