/* 入梦 c 的通用一路：封面是创作者随便传的一张图，没有分层，没有路。
   走法：露天银幕。票框是一道门，门外是一条巷子，封面是巷子里挂着的一块大布——从票前看过去，它和票面一丝不差；镜头一动，才看出它又远又大。
   绕过布走到巷子尽头，墙上一扇小窗，窗里又是这张封面；走进去还是这条巷子，放映停了，天黑，布落下来，布后面是门，门里是阿蓬。
   巷子是白模，光是离线烘好的：布分 2×3 块各烘一张，这里拿封面那六块的颜色去乘，所以墙上、地上、凳子上都是这张封面照出来的光。墙漆、晾着的布、天色也从封面里取；从哪边绕，看封面哪边空。
   坐标：票框 320×480 在 z=0，往里为正，y 朝下。场景和烘光见 assets/dream/c-any/SOURCES.md */
{ const DIR = 'assets/dream/c-any/', D0 = 660, D = 1200, CK = (D0 + D) / D0, CW = 160 * CK, CH = 240 * CK, G = 720, HY = 350, HZ = 2700, K = .36, GX = 180, GY = 280, GZ = 1450, DY = G - 16 - GY;
  const load = s => new Promise((r, j) => { const i = new Image(); i.onload = () => r(i); i.onerror = j; i.src = s; });
  const VS = `attribute vec3 aP;attribute vec2 aL;attribute vec3 aM;uniform vec3 uE,uO;uniform vec2 uF,uC,uS;uniform mat3 uV;uniform vec3 uPal[20];uniform float uT,uMx,uEd,uGust;uniform vec4 uDrop;varying vec3 vP,vC,vN;varying vec2 vL,vU;varying float vM;
void main(){float m=aM.x;vec3 p=aP;vN=vec3(0.);
if(m<19.5){if(m>10.5&&m<15.5){float b=aM.z>1.5?1.:0.;float w=sin(uT*1.7+p.x*.011+p.z*.02);p.z+=b*(w*20.+uGust*46.);p.x+=b*(w*5.+uGust*10.);}p.x*=uMx;}
else if(m>20.5&&m<21.5){float u=aL.x,v=aL.y;/* 布：上边绑着，下面随风轻轻走；松了就落 */float k=v*v;float ph=uT*1.5+u*4.+v*2.;p.z+=k*(sin(ph)*7.+uGust*30.);vN=vec3(k*cos(ph)*.06+.035*sin(u*19.+v*2.)*v,0.,0.);
/* 收布：从下往上卷，绷着的那截还在晃 */if(uDrop.x>0.){p.z+=k*sin(uDrop.x*7.)*26.*(1.-uDrop.x);p.y=min(p.y,uDrop.y);}}
else if((m>23.5&&m<24.5)||m>28.5)p.z*=uEd;
p.xy*=uS;p+=uO;vP=p;vL=aL;vM=m;vC=m<19.5?uPal[int(m+.5)]:vec3(1.);vU=aM.y<.5?p.xy:(aM.y<1.5?p.zy:p.xz);if(m>19.5)vU=aL;
vec3 q=uV*(p-uE);gl_Position=vec4(q.x*uF.x+uC.x*q.z,-q.y*uF.y+uC.y*q.z,q.z*1.0006-8.,q.z);}`;
  const FS = `precision highp float;varying vec3 vP,vC,vN;varying vec2 vL,vU;varying float vM;uniform sampler2D uG,uL,uI,uX,uW;uniform vec3 uBk;uniform vec3 uE,uCl[9],uSk0,uSk1,uLit,uAmb,uRc;uniform vec2 uLo[3];uniform vec4 uK,uTh,uRf;uniform vec3 uDr;uniform float uQ,uA,uOn,uNt,uRz,uHaze;
float hs(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*61.7);}float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hs(i),hs(i+vec2(1.,0.)),f.x),mix(hs(i+vec2(0.,1.)),hs(i+1.),f.x),f.y);}
vec3 sky(vec3 d){float t=clamp(-d.y/length(d)*1.5,0.,1.);vec3 c=mix(uSk1,uSk0,sqrt(t));if(uNt>.5){vec2 g=d.xy/d.z*90.;float r=hs(floor(g));c+=step(.955,r)*smoothstep(.35,0.,length(fract(g)-.5))*.35;}return c;}
void main(){float al=1.;
if(uQ>0.){float t=(0.-uE.z)/max(vP.z-uE.z,1e-4);if(vP.z<0.)discard;vec2 h=uE.xy+t*(vP.xy-uE.xy);vec2 q=abs(h)-(uK.xy-uK.z);float d=length(max(q,0.))+min(max(q.x,q.y),0.)-uK.z;al=clamp(.5-d*uK.w,0.,1.);if(al<=0.)discard;}
vec3 c;float m=vM;
if(m<19.5){vec2 l=vL;vec3 a=texture2D(uL,l+uLo[0]).rgb,b=texture2D(uL,l+uLo[1]).rgb,e=texture2D(uL,l+uLo[2]).rgb;a*=a;b*=b;e*=e;
vec3 L=a.r*uCl[0]+a.g*uCl[1]+a.b*uCl[2]+b.r*uCl[3]+b.g*uCl[4]+b.b*uCl[5]+e.r*uCl[6]+e.g*uCl[7]+e.b*uCl[8];
vec3 k=vC;vec3 sp=vec3(0.);
if(m>15.5||m<.5){float w=texture2D(uG,vU/520.).r*2.;float w2=texture2D(uG,vU.yx/1900.+.3).r*2.;k*=w*(.55+.45*w2);/* 墙脚返潮，窗下水痕 */k*=1.-.35*smoothstep(${G - 240}.,${G}.,vP.y+60.*(w2-1.));}
else if(m<1.5){vec2 gu=vP.xz/760.;float s=texture2D(uG,gu).g*2.;float w=texture2D(uW,gu*.62+.1).r;float wt=smoothstep(.50,.80,w);k*=s*mix(1.,.62,wt);
/* 地上的水照出布（或者门、窗） */vec3 r=vP-uE;r.y=-r.y;float jx=(texture2D(uG,vP.xz/300.).g-.5)*.05*(1.-wt);r.xz+=jx*length(r);float t=(uRz-vP.z)/max(r.z,1.);vec2 h=vP.xy+r.xy*t;vec2 u=(h-uRf.xy)/uRf.zw*.5+.5;float fr=.10+.90*pow(1.-clamp(r.y/length(r)*-1.,0.,1.),2.6);vec2 ed=smoothstep(vec2(-.03),vec2(.03),u)*smoothstep(vec2(1.03),vec2(.97),u);vec3 im=texture2D(uI,clamp(u,0.,1.),mix(5.2,2.6,wt)).rgb;im*=im;vec3 rr=mix(sky(vec3(r.x,-abs(r.y),r.z))*sky(vec3(r.x,-abs(r.y),r.z))*1.3,uRc.x<0.?im*uOn:uRc,ed.x*ed.y*step(0.,t));sp=rr*fr*mix(.22,1.25,wt)*mix(.6,1.,s*.7);
float i=0.;float ds=vP.z-uE.z,e=.4,pz=uDr.z<=0.?0.:1.-smoothstep(uDr.z*.62,uDr.z,length((vP.xz-uDr.xy)*vec2(1.,.8))+90.*vn(vP.xz/70.));
if(uTh.x*pz>0.){vec2 g=vP.xz/11.;vec2 f=fract(g)-.5;float r=hs(floor(g));float s=smoothstep(.34*r,.02,length(f-(vec2(hs(floor(g)+7.),hs(floor(g)+3.))-.5)*.5))*step(.74,r);float q=uTh.x*pz;k=mix(k,vec3(.06),q*.8);sp=mix(sp,sp*.3+vec3(.85,.9,1.)*s*(.2+.5*r)*smoothstep(1800.,150.,ds),q);}
if(uTh.y*pz>0.){float q=vn(vP.xz/150.)*.55+vn(vP.xz/47.)*.3+vn(vP.xz/13.)*.15;float o=smoothstep(.34,.5,q)*uTh.y*pz;k=mix(k,vec3(.86,.9,.95)*(.85+.3*vn(vP.xz/7.)),o);sp*=1.-o;}
if(uTh.z*pz>0.){float q=vn(vec2(vP.x/60.,vP.z/900.))*.65+vn(vec2(vP.x/17.,vP.z/240.))*.35;vec3 rf=mix(vec3(.02,.42,.44),vec3(.62,.30,.06),smoothstep(-120.,260.,vP.x+90.*sin(vP.z/260.)));sp+=rf*pow(q,2.8)*.75*uTh.z*pz*(.3+w);}
if(uTh.w*pz>0.){vec2 t=abs(fract(vP.xz/vec2(130.,900.))-.5);float jn=smoothstep(.478,.497,t.x)+smoothstep(.496,.4995,t.y);float wd=texture2D(uG,vec2(vP.z/700.,vP.x/240.)).b*2.;float q=uTh.w*pz;k=mix(k,vec3(.52,.42,.31)*wd*(1.-.6*min(jn,1.)),q);sp*=1.-.75*q;}}
else if(m<2.5)k*=texture2D(uG,vU/900.).g*1.7+.25;
else if(m<4.5||(m>9.5&&m<10.5)){vec2 u=vU.y>=0.||vU.y<0.?vU:vU;k*=texture2D(uG,u.yx/vec2(700.,170.)).b*2.;}
else if(m<5.5){vec3 r=vP-uE;sp=mix(uSk1,uSk0,.5+.5*sin(vP.y*.013+vP.z*.004))*(.18+.25*pow(1.-abs(normalize(r).x),2.));}
else if(m<6.5){sp=vC*(.75+.25*sin(vP.y*.03+1.))*(.8+.4*texture2D(uG,vU/300.).r);k=vec3(.2);}
else if(m<7.5)k*=texture2D(uG,vU.yx/vec2(700.,200.)).b*2.*(.75+.5*texture2D(uG,vU/800.).r);
else if(m<8.5){float r=abs(fract(vP.x/34.)-.5)*2.;k*=.55+.75*r;}
else if(m<9.5)k*=.8+.4*texture2D(uG,vU/400.).r;
else{float f=sin(vP.x*.085+vP.y*.004)*.5+sin(vP.x*.031-1.)*.5;k*=1.+.22*f;L*=1.1;}
c=k*k*L;c+=sp;c=c*(1.+c*.12)/(1.+c*.42);float fg=1.-exp(-max(0.,vP.z-uE.z-300.)*uHaze);vec3 hz=uSk1*uSk1;c=mix(c,hz*.55,fg);c=sqrt(max(c,0.));}
else if(m<20.5){c=sky(vP-uE);}
else if(m<21.5){vec3 im=texture2D(uI,vU).rgb;float hem=step(0.,vU.x)*step(vU.x,1.)*step(0.,vU.y)*step(vU.y,1.);float wv=(texture2D(uG,vU*vec2(9.,13.)).b-.5)*.05;vec2 dq=abs(vP.xy-vec2(0.,${DY}.))-vec2(150.,250.);float dg=1.-smoothstep(-70.,190.,length(max(dq,0.))+min(max(dq.x,dq.y),0.));vec3 b=vec3(.93,.9,.83)*sqrt(uAmb+uBk*(dg*dg*.9+.05))*(1.+wv);float sh=1.+vN.x*(uOn>.99?1.:2.);c=mix(b*sh,mix(b,im*(1.+vN.x*.5),hem),uOn);}
else if(m<22.5)c=texture2D(uI,vU).rgb;
else if(m<23.5){vec4 t=texture2D(uX,vU);gl_FragColor=t*uA*al;return;}
else if(m<24.5){float g=texture2D(uG,gl_FragCoord.xy/1400.).r;c=vec3(.96,.93,.86)*(.76+.4*g)*uLit*mix(1.,.55,vU.y);}
else if(m<25.5){float g=texture2D(uG,vU*.8).r*2.;c=vec3(.96,.91,.80)*uLit*(.86+.14*g)*mix(1.06,.86,vU.y);}
else if(m<26.5){gl_FragColor=vec4(0.);return;}
else if(m<27.5){float g=texture2D(uG,vP.y*0.+vU).b*2.;c=vec3(.42,.27,.18)*uLit*g;}
else if(m<28.5){vec4 t=texture2D(uX,vU);gl_FragColor=vec4(0.,0.,0.,t.a*uA);return;}
else{float g=texture2D(uG,vec2(vP.x/260.,vU.y*.3)).b;c=vec3(.93,.9,.83)*sqrt(uAmb)*(1.35-1.0*vU.y)*(.8+.4*g)+sqrt(uBk)*.5*smoothstep(.55,1.,vU.y)*smoothstep(420.,150.,abs(vP.x));}
c+=(hs(gl_FragCoord.xy)-.5)/200.*step(m,20.5);gl_FragColor=vec4(c*al,al);}`;

  /* 单调三次插值：不冲过头，也不倒着走。【抄自 dream-c.js】 */
  const curve = P => { const n = P.length, d = [], m = []; for (let i = 0; i < n - 1; i++) d[i] = (P[i + 1][1] - P[i][1]) / (P[i + 1][0] - P[i][0]); m[0] = d[0]; m[n - 1] = d[n - 2]; for (let i = 1; i < n - 1; i++) { if (d[i - 1] * d[i] <= 0) m[i] = 0; else { const a = P[i][0] - P[i - 1][0], b = P[i + 1][0] - P[i][0]; m[i] = 3 * (a + b) / ((2 * b + a) / d[i - 1] + (b + 2 * a) / d[i]); } }
    return t => { if (t <= P[0][0]) return P[0][1]; if (t >= P[n - 1][0]) return P[n - 1][1]; let i = 0; while (t > P[i + 1][0]) i++; const h = P[i + 1][0] - P[i][0], s = (t - P[i][0]) / h, q = s * s, c = q * s; return (2 * c - 3 * q + 1) * P[i][1] + (c - 2 * q + s) * h * m[i] + (-2 * c + 3 * q) * P[i + 1][1] + (c - q) * h * m[i + 1]; }; };

  /* 走路的节拍，毫秒。SW：窗里那张画从平的变成真的巷子（那一刻看过去一模一样）；IN：穿过窗 */
  const MS = 4950, LAND = 4050, SW = 2860, zW = HZ - D0 * K, LG = z => Math.log(HZ + 60 - z);
  const zq = curve([[0, -660], [380, -644], [760, -480], [1000, -270], [1200, -40], [1420, 220], [1700, 620], [1950, 1040], [2150, 1420], [2400, 1880], [2640, 2230], [SW, zW], [3040, HZ - 40 * K], [3120, HZ + 60 * K]].map(([t, z]) => [t, LG(z)])), z1 = t => HZ + 60 - Math.exp(zq(t));
  const X1 = curve([[0, 0], [1080, 0], [1500, 330], [1900, 628], [2120, 632], [2420, 330], [2760, 0], [MS, 0.001]]), Y1 = curve([[0, 0], [1150, 0], [1500, 90], [1950, 262], [2350, 330], [2760, HY], [MS, HY + .001]]);
  const Q = [3120, (z1(3120) - HZ) / K], z2 = curve([Q, [3260, 170], [3480, 300], [3760, 430], [LAND, 560], [4250, 740], [4520, 1050], [4760, 1300], [MS, 1474]]), Y2 = curve([[3060, 0], [3300, 40], [3700, 210], [LAND, 330], [4500, DY], [MS, DY + .001]]);

  /* 顶点：x y z | 光图或贴图 u v | 材料 朝向 角。这里只搭会动的几样，巷子在 scene.bin 里 */
  const parts = () => { const V = [], O = {}; let s = 0; const v = (p, u, m, o = 0, j = 0) => V.push(p[0], p[1], p[2], u[0], u[1], m, o, j), quad = (a, b, c, d, m, ua = [0, 0], ub = [1, 0], uc = [1, 1], ud = [0, 1]) => { v(a, ua, m); v(b, ub, m); v(c, uc, m); v(a, ua, m); v(c, uc, m); v(d, ud, m); }, obj = (n, f) => { s = V.length / 8; f(); O[n] = [s, V.length / 8 - s]; };
    const flat = (n, x, y, z, w, hh, m) => obj(n, () => quad([x - w, y - hh, z], [x + w, y - hh, z], [x + w, y + hh, z], [x - w, y + hh, z], m));
    flat('sky', 0, 0, 1, 1, 1, 20); flat('face', 0, 0, 0, 160, 240, 23); flat('pic', 0, HY, HZ - .5, 160 * K, 240 * K, 22);
    obj('cloth', () => { const N = 26, M = 34, e = .012, P = (i, j) => { const u = -e + (1 + 2 * e) * i / N, w = -e * .67 + (1 + 1.34 * e) * j / M; return [[(u * 2 - 1) * CW, (w * 2 - 1) * CH, D], [u, w]]; }; for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const a = P(i, j), b = P(i + 1, j), c = P(i + 1, j + 1), d = P(i, j + 1); quad(a[0], b[0], c[0], d[0], 21, a[1], b[1], c[1], d[1]); } });
    /* 卷起来的那一筒 */ obj('roll', () => { for (let i = 0; i < 10; i++) { const p = q => [-Math.cos(q * Math.PI / 10), -Math.sin(q * Math.PI / 10)], a = p(i), b = p(i + 1), x = CW + 22; quad([-x, a[0], a[1]], [x, a[0], a[1]], [x, b[0], b[1]], [-x, b[0], b[1]], 29, [0, i / 10], [1, i / 10], [1, i / 10 + .1], [0, i / 10 + .1]); } });
    /* 票的边：剪开的纸，走近了是一道门框 */
    obj('edge', () => { const P = [], r = 30; [[1, -1, -90], [1, 1, 0], [-1, 1, 90], [-1, -1, 180]].forEach(([sx, sy, a]) => { for (let i = 0; i <= 8; i++) { const q = (a + i * 11.25) * Math.PI / 180; P.push([sx * (160 - r) + Math.cos(q) * r, sy * (240 - r) + Math.sin(q) * r]); } }); P.forEach((p, i) => { const n = P[(i + 1) % P.length], L = p[1] + n[1] > 440 ? 0 : p[1] + n[1] < -440 ? .9 : p[0] > 0 ? .25 : .65; quad([p[0], p[1], 0], [n[0], n[1], 0], [n[0], n[1], 1], [p[0], p[1], 1], 24, [i / 9, L], [i / 9 + .1, L], [i / 9 + .1, L], [i / 9, L]); }); });
    /* 两扇纸门，中心在门洞中心 */
    obj('gap', () => quad([-GX, -GY, 12], [GX, -GY, 12], [GX, GY, 12], [-GX, GY, 12], 26));
    [0, 1].forEach(q => { const x0 = q ? -2 : -GX - 3, x1 = q ? GX + 3 : 2, z = q ? 2 : -4; obj('paper' + q, () => quad([x0, -GY, z], [x1, -GY, z], [x1, GY, z], [x0, GY, z], 25)); obj('sash' + q, () => { const b = (a, c, d, e, vert, zz = z - 4) => { const U = vert ? (x, y) => [y / 700, x / 170] : (x, y) => [x / 700, y / 170]; quad([a, c, zz], [d, c, zz], [d, e, zz], [a, e, zz], 27, U(a, c), U(d, c), U(d, e), U(a, e)); };
      for (let i = 1; i < 3; i++) { const x = x0 + 10 + (x1 - x0 - 20) * i / 3; b(x - 2, -GY, x + 2, GY, 1); } for (let i = 1; i < 6; i++) { const y = -GY + 11 + (GY * 2 - 80) * i / 6; b(x0, y - 2, x1, y + 2, 0, z - 4.5); } b(x0, GY - 66, x1, GY, 0, z - 5); b(x0, -GY, x1, -GY + 11, 0, z - 5); b(x0, -GY, x0 + 11, GY, 1, z - 6); b(x1 - 11, -GY, x1, GY, 1, z - 6); }); });
    for (let i = 0; i < 8; i++) obj('pet' + i, () => { const a = (i % 4) / 4, b = (i >> 2) / 2; quad([-1, -1, 0], [1, -1, 0], [1, 1, 0], [-1, 1, 0], 28, [a, b], [a + .25, b], [a + .25, b + .5], [a, b + .5]); });
    return {V: new Float32Array(V), O}; };

  /* 读封面：六块的光、天、墙漆、布的颜色、哪边空。只看一张 24×36 的小图 */
  const read = im => { const w = 24, hh = 36, c = h('canvas', {width: w, height: hh}), x = c.getContext('2d', {willReadFrequently: true}), k = Math.max(2 / im.width, 3 / im.height), sw = 2 / k, sh = 3 / k; x.imageSmoothingQuality = 'high'; x.drawImage(im, (im.width - sw) / 2, (im.height - sh) / 2, sw, sh, 0, 0, w, hh); const d = x.getImageData(0, 0, w, hh).data, px = (i, j) => { const o = (j * w + i) * 4; return [d[o] / 255, d[o + 1] / 255, d[o + 2] / 255]; };
    const avg = (x0, y0, x1, y1, lin) => { const s = [0, 0, 0]; let n = 0; for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++, n++) px(i, j).forEach((v, q) => { s[q] += lin ? v * v : v; }); return s.map(v => v / n); };
    const cells = []; for (let r = 0; r < 3; r++) for (let q = 0; q < 2; q++) cells.push(avg(q * 12, r * 12, q * 12 + 12, r * 12 + 12, 1));
    /* 五种主色：先挑隔得最远的五个，再收拢几遍 */
    const all = []; for (let j = 0; j < hh; j++) for (let i = 0; i < w; i++) all.push(px(i, j)); const ds = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2; let C = [avg(0, 0, w, hh)]; while (C.length < 5) { let best = all[0], bd = -1; for (const p of all) { const q = Math.min(...C.map(o => ds(p, o))); if (q > bd) { bd = q; best = p; } } C.push(best); } let N = [];
    for (let it = 0; it < 6; it++) { const S = C.map(() => [0, 0, 0, 0]); for (const p of all) { let b = 0, bd = 9; C.forEach((o, i) => { const q = ds(p, o); if (q < bd) { bd = q; b = i; } }); S[b][0] += p[0]; S[b][1] += p[1]; S[b][2] += p[2]; S[b][3]++; } C = C.map((o, i) => S[i][3] ? S[i].slice(0, 3).map(v => v / S[i][3]) : o); N = S.map(o => o[3]); }
    const pal = C.map((o, i) => [o, N[i]]).sort((a, b) => b[1] - a[1]).map(o => o[0]);
    /* 哪边空：上面三分之二里，左右各八列的起伏。人、字在哪边，就从另一边绕 */
    const busy = (a, b) => { let s = 0; for (let j = 4; j < 26; j++) for (let i = a; i < b; i++) s += Math.sqrt(ds(px(i, j), px(i + 1, j))) + Math.sqrt(ds(px(i, j), px(i, j + 1))); return s; }, side = busy(0, 7) <= busy(16, 23) ? -1 : 1;
    return {cells, pal, side, top: avg(0, 0, w, 4), mean: avg(0, 0, w, hh, 1), crop: [(im.width - sw) / 2, (im.height - sh) / 2, sw, sh]}; };
  const lum = c => c[0] * .3 + c[1] * .59 + c[2] * .11, mixc = (a, b, u) => a.map((v, i) => v + (b[i] - v) * u), setl = (c, a, b) => { const l = Math.max(.02, lum(c)), k = clamp(l, a, b) / l; return c.map(v => Math.min(1, v * k)); };

  let kit = null; const T0 = {};
  const prep = T => { const W = ph().offsetWidth, H = ph().offsetHeight, id = [T.id, T.name, T.cover, W, H].join(); if (kit && kit.id === id && !kit.used) return kit.p; if (kit && !kit.used) kit.free(); const me = kit = {id, used: 0, idle: 0, free() { clearInterval(this.tm); const x = this.gl && this.gl.getExtension('WEBGL_lose_context'); x && x.loseContext(); this.gl = null; if (kit === this) kit = null; }};
    me.tm = setInterval(() => { if (me.cv && me.cv.isConnected) { me.seen = 1; return; } if (me.used ? me.seen : !document.querySelector('.wlt') && ++me.idle > 3) me.free(); }, 700);
    me.p = make(T, W, H, me); me.p.catch(e => { console.error('dream-c-any', e); me.free(); }); return me.p; };
  async function make(T, W, H, me) { const t0 = performance.now();
    const tk = FIN.hand().ticket, dpr = clamp(devicePixelRatio || 1, 1, 2), card = [...document.querySelectorAll('.wlt-c')].pop(), [fc, im, iG, iW, iL, iP, J, buf] = await Promise.all([MORPH.face(T, tk.w, tk.h, Math.max(dpr, 2), false, card && {card}), load(T.cover), load(DIR + 'tile.webp'), load(DIR + 'wet.webp'), load(DIR + 'light.webp'), load('pet/walk.webp'), fetch(DIR + 'scene.json').then(r => r.json()), fetch(DIR + 'scene.bin').then(r => r.arrayBuffer())]); const t1 = performance.now();
    const cv = h('canvas', {class: 'drca', width: Math.round(W * dpr), height: Math.round(H * dpr), 'aria-hidden': 'true'}), gl = me.gl = cv.getContext('webgl', {alpha: true, premultipliedAlpha: true, antialias: true, depth: true, stencil: false, preserveDrawingBuffer: false});
    const R = read(im), pt = parts(), base = new Float32Array(buf), nb = base.length / 8, all = new Float32Array(base.length + pt.V.length); all.set(base); all.set(pt.V, base.length); for (let i = 0; i < nb; i++) all[i * 8 + 3] *= .5, all[i * 8 + 4] *= .5; const O = {w1: J.mesh[0], w2: J.mesh[1]}; for (const k in pt.O) O[k] = [pt.O[k][0] + nb, pt.O[k][1]];
    const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(x)); return x; }, pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); ['aP', 'aL', 'aM'].forEach((n, i) => gl.bindAttribLocation(pr, i, n)); gl.linkProgram(pr); if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(pr)); gl.useProgram(pr);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, all, gl.STATIC_DRAW); [[3, 0], [2, 3], [3, 5]].forEach(([n, o], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 32, o * 4); });
    const L = {}, nu = gl.getProgramParameter(pr, gl.ACTIVE_UNIFORMS); for (let i = 0; i < nu; i++) { const n = gl.getActiveUniform(pr, i).name.replace('[0]', ''); L[n] = gl.getUniformLocation(pr, n); } const an = gl.getExtension('EXT_texture_filter_anisotropic');
    const tex = (u, im, {pot = 0, rep = 0, pre = 0, f = gl.RGB, an: a = 1} = {}) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + u); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, !!pre); gl.texImage2D(gl.TEXTURE_2D, 0, f, f, gl.UNSIGNED_BYTE, im); const k = rep ? gl.REPEAT : gl.CLAMP_TO_EDGE; gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, k); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, k); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, pot ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); if (pot) { gl.generateMipmap(gl.TEXTURE_2D); if (an && a > 1) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(a, gl.getParameter(an.MAX_TEXTURE_MAX_ANISOTROPY_EXT))); } return t; };
    /* 布上那张：和票面同一个裁法，铺满 1024×2048 */
    const cc = h('canvas', {width: 1024, height: 2048}); { const x = cc.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(im, ...R.crop, 0, 0, 1024, 2048); }
    /* 票面上的字：留在票框那层玻璃上，走过去时从身边过。每一行拿左右两边当底，比底亮的就是字 */
    const tc = h('canvas', {width: fc.width, height: fc.height}); { const w = fc.width, y0 = Math.round(fc.height * .6), hh = Math.round(fc.height * .37), D2 = fc.getContext('2d').getImageData(0, y0, w, hh), d = D2.data, a = Math.round(w * .05), b = w - a; for (let y = 0; y < hh; y++) { const r = y * w * 4, l = (d[r + a * 4] + d[r + a * 4 + 1] + d[r + a * 4 + 2]) / 765, q = (d[r + b * 4] + d[r + b * 4 + 1] + d[r + b * 4 + 2]) / 765; for (let x = 0; x < w; x++) { const o = r + x * 4, g = l + (q - l) * x / w, v = (d[o] + d[o + 1] + d[o + 2]) / 765, m = x < a || x > b ? 0 : clamp(((v - g) / Math.max(.12, 1 - g) - .14) / .6, 0, 1); d[o] = d[o + 1] = d[o + 2] = 255; d[o + 3] = m * 255; } } const q = h('canvas', {width: w, height: fc.height}); q.getContext('2d').putImageData(D2, 0, y0); const x = tc.getContext('2d'); x.shadowColor = 'rgba(20,14,10,.75)'; x.shadowBlur = w * .03; x.drawImage(q, 0, 0); x.drawImage(q, 0, 0); }
    /* 阿蓬的影子：就是它走路那张图，只留轮廓，先糊一下。【抄自 dream-c.js】 */
    const pc = h('canvas', {width: 512, height: 256}); { const x = pc.getContext('2d'); for (let i = 0; i < 8; i++) { const f = i * 2; x.drawImage(iP, f % 8 * 480, (f >> 3) * 508, 480, 508, (i % 4) * 128 + 7, (i >> 2) * 128 + 3, 114, 121); } }
    tex(0, iG, {pot: 1, rep: 1, an: 6}); tex(1, iL); tex(2, cc, {pot: 1, an: 4}); const X = {face: tex(3, fc, {f: gl.RGBA, pre: 1}), text: tex(3, tc, {f: gl.RGBA, pre: 1}), pet: tex(3, pc, {f: gl.RGBA, pre: 1})}; tex(4, iW, {pot: 1, rep: 1, f: gl.LUMINANCE}); gl.activeTexture(gl.TEXTURE3); ['uG', 'uL', 'uI', 'uX', 'uW'].forEach((n, i) => gl.uniform1i(L[n], i));
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthFunc(gl.LEQUAL); gl.viewport(0, 0, cv.width, cv.height); gl.clearColor(0, 0, 0, 0); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.clear(gl.COLOR_BUFFER_BIT);
    me.cv = cv; me.cost = {load: t1 - t0, make: performance.now() - t1}; DREAM.cAny = me.cost; return {me, cv, gl, L, O, X, R, J, dpr}; }

  /* 四个主题：落地那段的地、门里的光、夜色 */
  const LOOK = {stardust: {th: [1, 0, 0, 0], g: [.86, .92, 1.1], n: [[.012, .015, .035], [.05, .055, .10]]}, survival: {th: [0, 1, 0, 0], g: [.88, 1, 1.06], n: [[.015, .022, .035], [.07, .10, .12]]}, cyber: {th: [0, 0, 1, 0], g: [.72, 1.04, 1.05], n: [[.008, .02, .035], [.02, .09, .12]]}, paper: {th: [0, 0, 0, 1], g: [1.16, .95, .66], n: [[.035, .025, .02], [.13, .085, .055]]}};

  async function build(root, T, c, w) {
    const tk = c.hand.ticket, LK = LOOK[T.look] || LOOK.stardust; let got = 0; const p0 = prep(T).finally(() => { got = 1; });
    { const t0 = performance.now(), f = () => { if (got) return w.set({}); const q = (performance.now() - t0) / 1000; w.set({s: 1 + .03 * (1 - Math.exp(-q * 3)) + Math.sin(q * 3) * .004}); requestAnimationFrame(f); }; f(); }
    const {me, cv, gl, L, O, X, R, J, dpr} = await p0; me.used = 1; root.append(cv);
    const W = c.W, H = c.H, S = FIN.seg, E = FIN.E, mix = FIN.mix, F0 = D0 * tk.w / 320, F1 = W * 1.06, sd = R.side, M = new Float32Array(9); let eye = [0, 0, 0], F = F0, PX = 0, PY = 0, xt = null;
    const draw = (n, o = {}) => { const q = O[n]; gl.uniform3f(L.uO, o.x || 0, o.y || 0, o.z || 0); gl.uniform2f(L.uS, o.sx || 1, o.sy || 1); gl.drawArrays(gl.TRIANGLES, q[0], q[1]); }, bind = t => { if (xt !== t) gl.bindTexture(gl.TEXTURE_2D, xt = t); };
    const cam = (e, yaw, pit) => { eye = e; const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pit), sp = Math.sin(pit), a = [cy, 0, -sy], b = [-sy * sp, cp, -cy * sp], f = [sy * cp, sp, cy * cp]; for (let i = 0; i < 3; i++) { M[i * 3] = a[i]; M[i * 3 + 1] = b[i]; M[i * 3 + 2] = f[i]; } gl.uniformMatrix3fv(L.uV, false, M); gl.uniform3f(L.uE, e[0], e[1], e[2]); };
    const clip = (on, rr) => { gl.uniform1f(L.uQ, on ? 1 : 0); if (on) gl.uniform4f(L.uK, 160, 240, rr, F * dpr / Math.max(.5, -eye[2])); };
    /* 这张封面的颜色分给墙、门、布 */
    const PL = R.pal, plaster = [.74, .7, .63], wall = i => setl(mixc(plaster, PL[i], .72), .3, .74), pal = [plaster, [.44, .44, .44], [.56, .55, .52], [.5, .36, .24], [.40, .27, .19], [.1, .12, .14], [1, .72, .42], setl(mixc(PL[1], [.25, .32, .3], .4), .16, .42), [.3, .31, .33], [.62, .63, .62], [.66, .54, .34], ...[0, 1, 2, 3, 4].map(i => setl(PL[i], .12, .92)), wall(0), wall(1), wall(2), wall(3)];
    gl.uniform3fv(L.uPal, new Float32Array(pal.flat())); gl.uniform1f(L.uMx, -sd);
    /* 灯：每盏灯的颜色 × 那张光图的满刻度。mx = -1 时左右两列对调 */
    const lm = J.lm, col = (a, k) => a.map(v => v * k), cel = i => R.cells[-sd > 0 ? i : i ^ 1], ex = 4.2 / Math.pow(Math.max(.03, lum(R.mean)), .35), day = mixc(setl(R.top, .3, .8), [.62, .68, .8], .35), warm = [1, .58, .26];
    const C1 = [0, 1, 2, 3, 4, 5].flatMap(i => col(cel(i), lm['1c' + i] * ex)).concat(col(day.map(v => v * v), lm['1sky'] * .62), col(warm, lm['1glow'] * .9), col(R.mean, lm['1win'] * ex * 1.2)), z3 = [0, 0, 0], C2 = new Float32Array(27), A1 = new Float32Array(C1), off = J.off.map(o => [o[0] / 2048, o[1] / 2048]);
    const nt = LK.n, gl2 = LK.g; let on2 = 1;
    /* one：第一次的巷子（tm 毫秒时钟给风用）；two：天黑以后 */
    const env = two => { const s = two ? 3 : 0; gl.uniform2fv(L.uLo, two ? [...off[3], ...off[4], ...off[4]] : [...off[0], ...off[1], ...off[2]]); gl.uniform1f(L.uNt, two ? 1 - on2 : 0); };
    const world1 = () => { env(0); gl.uniform1f(L.uNt, 0); gl.uniform3fv(L.uCl, A1); gl.uniform3fv(L.uSk0, setl(mixc(R.top, [.16, .22, .42], .55), .12, .34)); gl.uniform3fv(L.uSk1, setl(mixc(R.top, [.92, .74, .6], .4), .42, .74)); gl.uniform1f(L.uHaze, .00016); gl.uniform1f(L.uOn, 1); gl.uniform3fv(L.uAmb, col(R.mean, .9).map(v => v + .06)); gl.uniform4f(L.uDrop, 0, 0, 0, 0); gl.uniform3f(L.uBk, 0, 0, 0); gl.uniform3f(L.uDr, 0, 0, 0);
      const bh = eye[2] > D - 60; gl.uniform1f(L.uRz, bh ? HZ : D); gl.uniform4f(L.uRf, 0, bh ? HY : 0, bh ? 160 * K : CW, bh ? 240 * K : CH); gl.uniform3f(L.uRc, -1, 0, 0); draw('w1'); if (eye[2] < D - 2) draw('cloth'); draw('sky', {x: eye[0], y: eye[1], z: eye[2] + 9000, sx: 16000, sy: 40000}); };
    const world2 = (t, open, n) => { const gw = glow(t, n), of = S(t, 3300, 3540, E.io), dr = S(t, 3470, 3930, u => u * u * (2.2 - 1.2 * u)), yb = mix(CH, -CH - 6, dr), o1 = 1 - of; on2 = o1; env(1);
      const sk = mixc(day.map(v => v * v * .5), [nt[1][0] * 1.4, nt[1][1] * 1.4, nt[1][2] * 1.4], of), dc = col(gl2.map(v => v * v), lm['2door'] * (.25 + gw * 1.5 + open * .5) * of), lp = col([1, .62, .3], lm['2lamp'] * .55 * S(t, 3420, 3700, E.io));
      C2.set([...col(R.mean, lm['2scr'] * ex * o1), ...col(sk, lm['2sky']), ...col(warm, lm['2glow'] * (.9 - .6 * of)), ...dc, ...lp, ...z3, ...z3, ...z3, ...z3]); gl.uniform3fv(L.uCl, C2);
      const a = setl(mixc(R.top, [.16, .22, .42], .55), .12, .34), b = setl(mixc(R.top, [.92, .74, .6], .4), .42, .74); gl.uniform3fv(L.uSk0, mixc(a, nt[0].map(Math.sqrt).map(v => v * .4), of)); gl.uniform3fv(L.uSk1, mixc(b, nt[1], of)); gl.uniform1f(L.uHaze, .00016); gl.uniform1f(L.uOn, o1); gl.uniform3fv(L.uAmb, mixc([.2, .2, .2], [.05 + nt[1][0] * .8, .05 + nt[1][1] * .8, .05 + nt[1][2] * .8], of)); gl.uniform4f(L.uDrop, dr, yb, 0, 0); gl.uniform3fv(L.uBk, col(gl2.map(v => v * v), .55 * S(t, 3330, 3560, E.io)));
      gl.uniform4f(L.uTh, ...LK.th); gl.uniform3f(L.uDr, 0, GZ - 40, 2100 * S(t, 3560, 4400, E.io) + 60 * S(t, 3500, 3560));
      if (dr < .3) { gl.uniform1f(L.uRz, D); gl.uniform4f(L.uRf, 0, 0, CW, CH); gl.uniform3f(L.uRc, -1, 0, 0); } else { const q = (.10 + gw * .55) * of; gl.uniform1f(L.uRz, GZ); gl.uniform4f(L.uRf, 0, DY, GX, GY); gl.uniform3f(L.uRc, gl2[0] * q, gl2[1] * q, gl2[2] * q); }
      draw('w2'); draw('cloth'); if (dr > 0) { const q = 9 + 21 * Math.sqrt(dr); gl.uniform1f(L.uEd, q); draw('roll', {y: yb, z: D + 4, sy: q}); } if (t > 3500) door(t, open, n, gw); draw('sky', {x: eye[0], y: eye[1], z: eye[2] + 9000, sx: 16000, sy: 40000}); };
    /* 门：光先从纸后面透出来，影子走近，推开一条缝，它看你一眼，再拉开。【节奏抄自 dream-c.js】 */
    const glow = (t, n) => Math.min(1, .55 * S(t, 3340, 3700, E.io) + (ln ? .45 * S(n - ln, 0, 420, E.io) : 0));
    const door = (t, open, n, gw) => { const g = {y: DY, z: GZ}, sl = open * (GX - 3), a = {...g, x: -sl}, b = {...g, x: sl}; if (open > 0) { gl.disable(gl.BLEND); draw('gap', g); gl.enable(gl.BLEND); }
      const q = i => mix(.17, gl2[i] * .97, gw); gl.uniform3f(L.uLit, q(0), q(1), q(2)); draw('paper0', a); draw('paper1', b); const s = mix(.24, .62, gw); gl.uniform3f(L.uLit, s * gl2[0], s * gl2[1] * .97, s * gl2[2] * .93); draw('sash0', a); draw('sash1', b);
      const w1 = S(t, 3760, LAND) * .35 + (ln ? S(n - ln, 0, 380, E.out2) * .65 : 0); if (w1 > 0 && open < .5) { const f = Math.floor(n / 95) % 8, d = GZ - 6 - eye[2], u = d / F, hh = W * .235 * u * mix(1.35, 1, w1), px = W * mix(.72, .40, w1), py = H * .372 - Math.abs(Math.sin(n / 95 * .785)) * 4 * (1 - w1); bind(X.pet); gl.uniform1f(L.uA, .66 * Math.min(1, w1 * 1.6) * (1 - S(open, .03, .3))); gl.depthMask(false); draw('pet' + (w1 < 1 ? f : 0), {x: eye[0] + (px - W / 2) * u, y: eye[1] + (py - H / 2 - PY) * u + Math.tan(pitch) * d, z: GZ - 5.5, sx: hh, sy: hh * 1.05}); gl.depthMask(true); } };

    /* 手：拖着往哪边看就往哪边看，松手弹回来；布和晾着的衣服跟着手带起的风走 */
    let lx = 0, ly = 0, vx = 0, vy = 0, ox = 0, oy = 0, dn = false, pn = 0, bz = {}, hid = 0, ln = 0, gu = 0, gv = 0, pitch = 0;
    const look = n => { const d = Math.min(50, pn ? n - pn : 16) / 1000; pn = n; const th = c.touch || {}; if (th.down) { if (!dn) { dn = true; ox = th.x + lx * W * .42; oy = th.y + ly * H * .3; } } else dn = false; const gx = th.down ? clamp((ox - th.x) / (W * .42), -1.25, 1.25) : (th.tx || 0) * .7, gy = th.down ? clamp((oy - th.y) / (H * .3), -1, 1) : (th.ty || 0) * .5, k = th.down ? 260 : 60, z = th.down ? 26 : 11, wd = th.down ? clamp((th.vx || 0) / 700, -1.2, 1.2) : 0; for (let i = 0; i < 4; i++) { const q = d / 4; vx += ((gx - lx) * k - vx * z) * q; vy += ((gy - ly) * k - vy * z) * q; lx += vx * q; ly += vy * q; gv += ((wd - gu) * 34 - gv * 3.2) * q; gu += gv * q; } };
    const buzz = (k, on, p) => { if (on && !bz[k]) { bz[k] = 1; c.vib(p); } };
    const paint = (t, n) => { look(n); if (!hid) { hid = 1; w.card.style.visibility = 'hidden'; }
      buzz('in', t > 1180, 14); buzz('win', t > 3050, [10, 40, 8]); buzz('drop', t > 3920, [22, 30, 8]); if (t >= LAND - 1 && !ln) ln = n; buzz('crack', ln && n - ln > 340, 6); buzz('open', t > LAND + 40, [8, 40, 8]);
      const sw = Math.sin(n / 1370), br = Math.sin(n / 900), mv = S(t, 200, 900), zA = z1(t), in2 = zA >= HZ || t > 3120;
      F = mix(F0, F1, S(t, 420, 1350, E.io)); PX = (tk.x + tk.w / 2 - W / 2) * (1 - S(t, 500, 1300, E.io)); PY = (tk.y + tk.h / 2 - H / 2) * (1 - S(t, 500, 1300, E.io)); const zl = z2(t) + (ln ? 40 * S(n - ln, 0, 900, E.io) * (1 - S(t, LAND, MS)) : 0); if (in2) PY = (-.085 * H - F * (DY - Y2(t)) / Math.max(120, GZ - zl)) * S(t, 3250, 3950, E.io) * (1 - S(t, 4350, 4850, E.io));
      gl.uniform2f(L.uF, F / (W / 2), F / (H / 2)); gl.uniform2f(L.uC, PX / (W / 2), -PY / (H / 2)); gl.uniform1f(L.uT, n / 1000); gl.uniform1f(L.uGust, gu + .1 * Math.sin(n / 2100)); gl.uniform1f(L.uA, 1); gl.disable(gl.SCISSOR_TEST); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST);
      const open = Math.max(ln ? S(n - ln, 340, 500, E.out3) * .075 : 0, S(t, LAND + 20, 4640, E.io));
      if (!in2) { /* —— 第一次：票框、巷子、布 —— */
        const amp = mv * mix(1, .0, S(t, SW - 420, SW - 80, E.io)) , ax = lx * 60 * amp + sw * 3 * amp, ay = ly * 34 * amp + br * 3 * amp + Math.sin(zA / 74) * 5 * S(t, 1400, 1700) * (1 - S(t, 2400, 2800)), e = [X1(t) * sd + ax, Y1(t) + ay, zA];
        /* 看哪儿：先看布上的画，过了布边再看巷子尽头那扇窗 */
        const k = S(t, 1560, 2080, E.io), td = mix(D + 260, HZ, k) - e[2], aim = Math.atan2(mix(0, 0, k) - e[0], Math.max(260, td)) * S(t, 900, 1500, E.io) * mix(.62, 1, k) + lx * .13 * amp, pt = Math.atan2(mix(40, HY, k) - e[1], Math.max(260, td)) * S(t, 900, 1500, E.io) + ly * .08 * amp; pitch = pt;
        cam(e, aim, pt); const C = zA < 0; clip(C, 30); world1();
        if (t < SW) draw('pic'); else { /* 窗里的巷子 */ const z = zA, p = (x, y) => { const q = [x - e[0], HY + y - e[1], HZ - z], d = Math.max(.01, M[2] * q[0] + M[5] * q[1] + M[8] * q[2]); return [W / 2 + (M[0] * q[0] + M[3] * q[1] + M[6] * q[2]) / d * F, H / 2 + (M[1] * q[0] + M[4] * q[1] + M[7] * q[2]) / d * F]; }, A = p(-160 * K, -240 * K), B = p(160 * K, 240 * K), x0 = clamp(Math.floor(A[0]) - 2, 0, W), x1 = clamp(Math.ceil(B[0]) + 2, 0, W), y0 = clamp(Math.floor(A[1]) - 2, 0, H), y1 = clamp(Math.ceil(B[1]) + 2, 0, H);
          if (x1 > x0 && y1 > y0) { gl.enable(gl.SCISSOR_TEST); gl.scissor(x0 * dpr, (H - y1) * dpr, (x1 - x0) * dpr, (y1 - y0) * dpr); gl.clear(gl.DEPTH_BUFFER_BIT); cam([e[0] / K, (e[1] - HY) / K, (zA - HZ) / K], aim, pt); clip(true, .5); world2(t, 0, n); clip(false); gl.disable(gl.SCISSOR_TEST); } }
        if (C) { clip(false); gl.disable(gl.DEPTH_TEST); const th = 54 * S(t, 300, 1000, E.io); if (th > .01) { gl.uniform1f(L.uEd, th); gl.uniform3f(L.uLit, 1, .98, .94); draw('edge'); } clip(true, 30); const fa = 1 - S(t, 60, 420, E.io); if (fa > 0) { bind(X.face); gl.uniform1f(L.uA, fa); draw('face'); } if (fa < 1) { bind(X.text); gl.uniform1f(L.uA, (1 - fa) * S(-zA, 6, 60)); draw('face'); } clip(false); }
      } else { /* —— 第二次：天黑，门 —— */
        if (zl > GZ - 40) return; /* 已经在门洞里：画布全空，底下就是真的第一屏 */ const a = 1 - S(t, 4300, 4850), q = S(t, 3120, 3400), e = [(lx * 46 + sw * 3) * q * a + W * .1 / F * (GZ - zl) * S(t, 3700, LAND, E.io) * (1 - S(t, LAND + 60, 4700, E.io)), Y2(t) + (ly * 26 + br * 3) * q * a + Math.sin(zl / 40) * 3 * q * (1 - S(t, 3900, 4100)), zl], aim = lx * .11 * q * a, pt = ly * .06 * q * a; pitch = pt; clip(false); cam(e, aim, pt); world2(t, open, n); }
    };
    paint(0, 0); pn = 0; return {frame(u, n) { paint(u * MS, n); }, wait() {}, paint};
  }

  /* 包住原来那一版：版画封面照旧，其他封面走这里 */
  const old = DREAM.of.c, mine = T => !/assets\/dream\/cover\.jpg$/.test(T.cover || ''), pickd = () => { try { return mine(FIN.trip()); } catch (_) { return false; } }, my = {ms: MS, land: LAND / MS, hold: 1900 / MS};
  DREAM.of.c = {prep: T => mine(T) ? prep(T) : old.prep && old.prep(T), build: (r, T, c, w) => (mine(T) ? build : old.build.bind(old))(r, T, c, w), get ms() { return pickd() ? my.ms : old.ms; }, get land() { return pickd() ? my.land : old.land; }, get hold() { return pickd() ? my.hold : old.hold; }};
}
