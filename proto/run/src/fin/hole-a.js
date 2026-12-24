/* 掉进黑洞 · A 俯冲。规矩见 HOLE.md
   人是镜头。票夹这一页四边钉在屏幕上，从洞边往外一圈圈抽成光带；镜头压低、贴着盘面俯冲，洞盖满屏幕，亮环擦着四角出去，穿过去，迎着灯掉。
   光线：史瓦西黑洞，u'' = 1.5u² − u（u = 黑洞半径 / 离洞多远）。每一格先在外面把 256 条光线算成一张小表，画的时候一个像素只查表，不积分。
   前半段（票夹页）0 到 HAND；后半段（游戏页）HAND 以后，只用阿蓬、骰子、星、地。HAND 那一格两边都是：纯黑里一颗灯。
   全由时间决定，往回走也对。 */
{
  const HAND = 3400, HO = HAND + 400, LS = HAND + 610, TOUCH = HAND + 1480, FADE = LS + 880 /* 真的那只这时才开口，早了会叠影 */, SWAP = FADE + 150, MS = LS + 900, LAND = LS / MS, HOLD = HO / MS, BK1 = HAND, SPAN = 2.4, PI = Math.PI, RD = PI / 180;
  const mix = (a, b, u) => a + (b - a) * u, sm = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
  /* 单调三次插值：不冲过头 */
  const curve = P => { const n = P.length, d = [], m = []; for (let i = 0; i < n - 1; i++) d[i] = (P[i + 1][1] - P[i][1]) / (P[i + 1][0] - P[i][0]); m[0] = d[0]; m[n - 1] = d[n - 2]; for (let i = 1; i < n - 1; i++) { if (d[i - 1] * d[i] <= 0) m[i] = 0; else { const a = P[i][0] - P[i - 1][0], b = P[i + 1][0] - P[i][0]; m[i] = 3 * (a + b) / ((2 * b + a) / d[i - 1] + (b + 2 * a) / d[i]); } }
    return t => { if (t <= P[0][0]) return P[0][1]; if (t >= P[n - 1][0]) return P[n - 1][1]; let i = 0; while (t > P[i + 1][0]) i++; const h = P[i + 1][0] - P[i][0], s = (t - P[i][0]) / h, q = s * s, c = q * s; return (2 * c - 3 * q + 1) * P[i][1] + (c - 2 * q + s) * h * m[i] + (-2 * c + 3 * q) * P[i + 1][1] + (c - q) * h * m[i + 1]; }; };

  /* ---------- 分镜 ---------- */
  const KEY = {
    /* 洞自己从针尖张开，头 0.45 秒 */ open: [[0, 2.6], [120, .9], [450, 0]],
    inc: [[0, 0], [300, 2], [900, 16], [1500, 42], [2000, 67], [2500, 80], [2900, 82], [3400, 72]],   // 盘躺下去多少度
    roll: [[0, 0], [500, -2], [1200, -10], [1900, -24], [2600, -35], [3400, -46]],
    look: [[0, 0], [2000, 0], [2600, 3], [3400, 0]],                                   // 贴着盘面时稍微抬一点头
    az: [[0, 0], [1200, 8], [2000, 32], [2700, 76], [3400, 140]],                      // 绕着洞走了多少度
    F: [[0, 900], [1200, 860], [2200, 700], [3000, 590], [3400, 540]],                 // 焦距：越掉越广
    /* 整页：四边一直钉在屏幕上，从洞边往外一圈圈抽走。eat 抽走几成；tw 拧多少；shred 散成光带几成；gone 光带从里往外断到哪儿（1 是屏幕边） */
    eat: [[0, 0], [430, .034], [680, .016], [1000, .075], [1400, .2], [1800, .46], [2200, .78], [2600, .95]],
    tw: [[0, 0], [430, .10], [680, .08], [1100, .34], [1600, 1], [2100, 2], [2600, 3.2]],
    shred: [[650, 0], [1050, .2], [1500, .56], [2100, 1]],
    gone: [[1150, -.6], [1700, .02], [2150, .6], [2600, 1.75]],
    disc: [[0, 0], [160, .7], [700, 1]]};
  /* 这两样按速度写，一路只涨不落，再一毫秒一毫秒加起来 */
  const SPEED = {
    /* 盘最里圈每秒转多少弧度：第一格就在转，约 2.5 秒一圈 */ spin: [0, [[0, 2.5], [800, 3.4], [1600, 5.4], [2600, 9.5], [3400, 17]]],
    /* 每秒往里掉多少：ln(离洞多远 / 洞半径 − 1) 从 4.57 往下减。到 HAND，亮环刚擦出屏幕四角 */ x: [4.57, [[0, -.25], [800, -.5], [1600, -.88], [2400, -1.35], [3000, -2.1], [3400, -3.6]]]};
  const K_ = {}; for (const k in KEY) K_[k] = curve(KEY[k]);
  for (const k in SPEED) { const [a, P] = SPEED[k], v = curve(P), A = new Float64Array(HAND + 2); A[0] = a; for (let i = 0; i <= HAND; i++) A[i + 1] = A[i] + v(i + .5) / 1000; K_[k] = s => { s = clamp(s, 0, HAND); const i = s | 0; return mix(A[i], A[i + 1], s - i); }; }
  const Z0 = 3.8, ZZ = s => Z0 * Math.pow(1 - clamp((s - BK1) / (TOUCH - BK1), 0, 1), 2.3), OLD = curve([[0, 5400], [.38, 5060], [1.115, 4800], [2.374, 4450], [3.36, 4150], [4.1, 3700]]);
  /* ---------- 光线表：横着是视线和洞的夹角（越靠近洞边越密），竖着是绕了多少角（0 到 2π）。存的是和直线差多少，远处也准 ---------- */
  const NX = 256, NY = 64, HF = new Float32Array(1), HI = new Uint32Array(HF.buffer), half = v => { HF[0] = v; const x = HI[0], s = x >> 16 & 0x8000, e = (x >> 23 & 255) - 112; return e <= 0 ? s : e >= 31 ? s | 0x7bff : s | e << 10 | x >> 13 & 0x3ff; };
  /* 洞在眼里有多大（从正对着洞算起的角） */ const psiC = R => { const a = Math.asin(Math.min(1, 2.598076 * Math.sqrt(1 - 1 / R) / R)); return R > 1.5 ? a : PI - a; };
  function rays(R, out, inv) { const pc = psiC(R), sky = R > 1.5 ? PI - pc : Math.asin(Math.min(1, 2.598076 * Math.sqrt(1 - 1 / R) / R)), u0 = 1 / R, q = Math.sqrt(1 - u0), h = 2 * PI / (NY - 1) / 2;
    for (let i = 0; i < NX; i++) { const t = (i + .5) / NX * 2 - 1, a = t < 0 ? pc * (1 + t * t * t) : pc + sky * t * t * t, bk = t < 0 ? 0 : sky * (1 - t * t * t), sn = t < 0 ? Math.sin(a) : Math.sin(bk), cs = t < 0 ? Math.cos(a) : -Math.cos(bk), ct = cs / Math.max(sn, 1e-9); let u = u0, v = u0 * q * ct, end = 0, dead = u >= 1;
      if (out) for (let j = 0; j < NY; j++) { const f = j * 2 * h, l = u0 * (Math.cos(f) + Math.sin(f) * ct * q); out[(j * NX + i) * 4] = half(clamp((dead ? 1.5 : end ? -.2 : u) - l, -9, 9)); for (let k = 0; k < 2 && !dead && !end; k++) { let c = 1.5 * u * u - u; v += c * h / 2; const p = u; u += v * h; c = 1.5 * u * u - u; v += c * h / 2; if (u > 1.2) dead = true; else if (u < 0) end = f + (k + p / (p - u)) * h; } }
      else for (let j = 0; j < 130 && !dead && !end; j++) { let c = 1.5 * u * u - u; v += c * h / 2; const p = u; u += v * h; c = 1.5 * u * u - u; v += c * h / 2; if (u > 1.2) dead = true; else if (u < 0) end = (j + p / (p - u)) * h; }
      if (!end) end = dead || t < 0 ? 12 : 9; const back = t < 0 ? PI - a : bk; if (inv) { inv.f[i] = end; inv.b[i] = back; } if (out) { const d = half(clamp(end - back, 0, 9)); for (let j = 0; j < NY; j++) out[(j * NX + i) * 4 + 1] = d; } }
    if (inv) { inv.sky = sky; inv.pc = pc; } return {pc, sky}; }
  /* 反过来查：天上离正后方 f 弧度的一颗星，在眼里离正后方多少弧度 */
  const seek = (inv, f) => { let a = NX >> 1, b = NX - 1; if (f >= inv.f[a]) return inv.b[a]; if (f <= inv.f[b]) return inv.b[b] * f / Math.max(inv.f[b], 1e-9); while (b - a > 1) { const m = a + b >> 1; if (inv.f[m] > f) a = m; else b = m; } return mix(inv.b[a], inv.b[b], (inv.f[a] - f) / (inv.f[a] - inv.f[b] + 1e-12)); };

  /* ---------- 着色器 ---------- */
  /* 给 B 版取用：查光线的 ray、画盘的 disc。用法：
       const L = DREAM.of['hole-a'].lens;            // {glsl, rays, psiC, turn, NX, NY}
       1 每一格 L.rays(离洞多远 R, new Uint16Array(NX*NY*4), {f, b}) 算表，按半精度 RGBA 传成 NX×NY 的贴图 uT；第三个参数是反查星星用的，两个 Float64Array(NX)
       2 着色器里先声明 uT、uN（丝）、uR（封面绕成的圈）、uH（R、洞边的角、天的角、焦距）、uG（盘转过多少、盘几成、绕了多少、0）、uK（封面平均色），再拼上 L.glsl
       3 主函数照 SRC.hole 的 main：视线 → 表里横坐标 x → 和盘面的两次相交 → disc；洞边那圈细光在「紧贴洞边那一圈」那几行 */
  const LENS = `float ray(float x,float f,float ct){float l=(cos(f)+sin(f)*ct*sqrt(1.-1./uH.x))/uH.x;if(x<.02)return 1.;if(f<3.1416){if(l>.45&&ct>0.)return 1.;if(l<-.3&&x>.94)return -1.;}return texture2D(uT,vec2(x,(f/6.283185*63.+.5)/64.)).r+l;}
vec4 lod(sampler2D t,vec2 p,float l){return texture2DLodEXT(t,p,l);}
/* 盘：一圈一圈细丝，里圈转得快，外圈慢；外面是封面的颜色，往里是银白 */
vec4 disc(vec2 h,float r,float g,float fw){float lr=log(r),a=atan(h.y,h.x)+uG.z,w=pow(3./r,1.5),f=(a+uG.x*(.22+.6*w))*.159155,sh=.34+uG.x*w*.143;
float n1=lod(uN,vec2(lr*.34+f,f),clamp(log2(max(fw*1024.*sh,1.)),0.,6.)).r,n2=lod(uN,vec2(lr*1.7+.31,f*2.),clamp(log2(max(fw*1740.,1.)),0.,6.)).r,cl=lod(uN,vec2(lr*.11-f+.2,f+.6),3.).g;
float clump=.5+.5*sin(6.28318*f*2.+lr*3.4+1.7*sin(6.28318*f+lr*2.));float d=(.10+1.25*n1*n1+.55*n2)*(.35+.55*clump+.6*cl);
d*=mix(1.,.25+1.7*clump*clump,smoothstep(.015,.08,fw));float env=smoothstep(2.4,3.2,r)*smoothstep(16.5,7.,r);float lum=pow(3.4/max(r,2.6),.95)*env;
vec3 ck=lod(uR,vec2(f,clamp((r-3.)/13.,.05,.95)),4.).rgb;ck=mix(ck,uK,.35);ck=mix(ck,vec3(dot(ck,vec3(.33))),.42);float sil=smoothstep(10.5,3.6,r);vec3 c=mix(ck*1.5,vec3(.80,.86,.96),sil*.9);
return vec4(c*(d*d*2.2+d*.9)*lum*g*4.2*uG.y,clamp(env*(.32+d*.75),0.,.96)*uG.y);}
`;
  const HD = 'precision highp float;', FULL = 'attribute vec2 a;varying vec2 v;void main(){v=a;gl_Position=vec4(a,0.,1.);}';
  const SRC = {
    hole: [FULL, '#extension GL_EXT_shader_texture_lod : enable\n#extension GL_OES_standard_derivatives : enable\n' + HD + `varying vec2 v;uniform sampler2D uT,uN,uR,uP;uniform vec4 uS,uH,uG,uE,uC;uniform vec2 uI,uX;uniform mat3 uM;uniform vec3 uK;uniform float uX2;
/* uS 屏宽 屏高 中心；uH 距离 洞边角 天的角 焦距；uI 盘的躺角 sin cos；uG 转过多少 盘几成 绕了多少 一个洞半径几点；uE 整页：抽走几成 空 散开 还在不在；uX 光带断到哪儿 拧多少；uX2 一个洞半径在屏幕上几点；uC 页面图的左 宽 亮度 星云；uK 封面平均色 */
`+LENS+`/* 整页：倒着问，这一点的东西原来在页上哪儿。e 是离洞多远（1 是屏幕边），边上永远对着边上，里面的先被抽走，空出来的地方由外面的画面拉长补上 */
float edge(vec2 d){vec2 h=vec2(uS.x*.5,d.y>0.?uS.w:uS.y-uS.w);vec2 q=pow(abs(d)/h,vec2(6.));return pow(q.x+q.y,-.16667);}
vec4 sheet(vec2 s,float rs){float R=length(s)+1e-3,r=R/rs,a=atan(s.y,s.x),e=R/edge(s/R),z=max(0.,1.-e*e);
float a0=a+uX.y*z*.42/(e+.22);vec2 dr=vec2(cos(a0),sin(a0));float A=clamp(uE.x*(1.+uE.z*.3*(sin(a0*3.+1.)+.6*sin(a0*7.+2.4)+.4*sin(a0*13.))*z),0.,.985);
float q0=pow(A+(1.-A)*pow(e,2.2),.4545),r0=q0*edge(dr);if(uX.y<=0.)r0=R;float st=r0/R;
float L=uE.z*clamp(log2(st)*1.3+1.,0.,5.)+uE.z;vec4 c=vec4(0.);float sp=uE.z*uE.z*(26.+.16*r0)*st*(.25+.75*z)+uE.z*4.,jt=fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))-.5;
for(int i=0;i<5;i++){vec2 k=dr*max(r0-(float(i)-.6+jt)*sp*.6,2.);k=vec2((k.x+uS.z-uC.x)/uC.y,(uS.w-k.y)/uS.y);c+=lod(uP,k,L);}c*=.2;
float n=lod(uN,vec2(a0*.6366+.1,.3+log(r0)*.05),1.).r*.7+lod(uN,vec2(a0*.3183,.7+log(r0)*.05),2.).r*.7;
float th=mix(1.,smoothstep(uE.z*.34,uE.z*.34+.35,n+.3*(1.-uE.z)),smoothstep(0.,.35,uE.z));
c.rgb*=mix(1.,.8+2.6*n,uE.z);c.rgb+=c.a*uK*n*n*.5*uE.z;c.rgb=mix(c.rgb,vec3(.84,.9,1.)*dot(c.rgb,vec3(.33))*1.5,smoothstep(9.,4.,r)*uE.z);
/* 暗的地方先透，露出后面的盘 */float al=mix(1.,clamp(dot(c.rgb,vec3(.33))*2.6+.12,0.,1.),smoothstep(.1,.7,uE.z));
return vec4(c.rgb+vec3(.0196)*(1.-c.a),1.)*al*th*smoothstep(uX.x-.3,uX.x+.3,e+.5*(n-.4))*smoothstep(3.,7.5-2.*uE.z,r);}
void main(){vec2 s=vec2((v.x*.5+.5)*uS.x-uS.z,(v.y*.5-.5)*uS.y+uS.w);vec3 d=uM*normalize(vec3(s,-uH.w));
float R=uH.x,xy=max(length(d.xy),1e-6),bk=atan(xy,d.z),psi=3.1415927-bk;vec2 et=d.xy/xy;
/* 在表里的横坐标 */float k=bk<uH.z?pow(clamp(1.-bk/uH.z,0.,1.),1./3.):-pow(clamp((bk-uH.z)/uH.y,0.,1.),1./3.),x=k*.5+.5;
float ct=-d.z/xy,sn=xy,b=R*sn/sqrt(max(1.-1./R,1e-9));
vec3 c=vec3(0.);float al=0.;vec3 N=vec3(0.,uI.x,uI.y),E2=vec3(0.,uI.y,-uI.x);float q=et.y*uI.x,f1=atan(uI.y,-q);
/* 迎着我们转过来的一侧更亮：准确的红移，只看这条光绕盘轴的角动量 */float bz=b*(et.x*uI.x);
for(int i=0;i<2;i++){float f=f1+float(i)*3.1415927,u=ray(x,f,ct),fw=clamp(fwidth(u)/max(abs(u),.004),0.,.5);if(u<.004||u>.55)continue;
float r=1./max(u,1e-5);vec3 p=r*(cos(f)*vec3(0.,0.,1.)+sin(f)*vec3(et,0.));vec2 h=vec2(p.x,dot(p,E2));
float Om=.70711*pow(u,1.5),g=sqrt(max(1.-1.5*u,.02))/max(1.-Om*bz,.12);g=clamp(g,.2,2.4);float gg=g*g*mix(1.,g,.6);
vec4 a=u>.05?disc(h,r,gg,fw):vec4(0.);/* 细过一个像素的就淡掉，不然一圈都是虚线 */if(i==1)a*=1.-smoothstep(.16,.45,fw);
c+=(1.-al)*a.rgb;al+=(1.-al)*a.a;}
/* 天：洞的影子里什么都没有 */float ed=max(fwidth(k),1e-4),out_=smoothstep(-ed,ed,k);
/* 紧贴洞边那一圈：绕了好几圈才出来的光，很细 */float w=max(fwidth(bk)*.8,.006*min(uH.y,uH.z)),dl=uH.z-bk;float rg=(exp(-pow((dl-w)/w,2.))*.55+exp(-abs(dl)/(w*5.))*.07*out_)*uC.z;/* 环上最亮的一段跟着转，看得见它在绕 */{float hs=.5+.5*cos(atan(s.y,s.x)+uG.x);hs*=hs*hs;rg*=.32+3.*hs;}c+=(1.-al)*vec3(.88,.93,1.)*rg;
if(uC.w>0.){float fi=bk+texture2D(uT,vec2(x,.5)).g;vec3 e=vec3(et*sin(fi),cos(fi));vec3 wd=vec3(e.x,dot(e,E2),dot(e,N));float az=atan(wd.y,wd.x)+uG.z;vec2 t=vec2(az*.159155,wd.z*.5+.5);float m=lod(uN,vec2(t.x*2.,t.y*.8),5.).g,z=exp(-pow((wd.z-.25*sin(az))*2.6,2.));c+=(1.-al)*out_*(vec3(.17,.19,.23)*m+uK*.06)*z*uC.w;}
if(uE.w>0.){vec4 pg=sheet(s,uX2)*uE.w;c=c*(1.-pg.a)+pg.rgb;al=max(al,pg.a);}
/* 收高光 */float m=max(c.r,max(c.g,c.b))+1e-4,y=m<.62?m:.62+.33*(1.-exp(-(m-.62)/.5));c*=uE.w>0.&&uE.z<=0.?1.:y/m;
gl_FragColor=vec4(c,max(al,1.-out_));}`],
    blit: [FULL, HD + 'varying vec2 v;uniform sampler2D uT;void main(){gl_FragColor=texture2D(uT,v*.5+.5);}'],
    /* 星和碎光：一颗一条，从上一刻的位置拖到这一刻 */
    dash: ['attribute vec4 aP;attribute vec4 aC;varying vec2 v;varying vec4 c;varying float l;uniform vec2 uS;void main(){v=aP.zw;c=aC;gl_Position=vec4(aP.x/uS.x*2.-1.,1.-aP.y/uS.y*2.,0.,1.);}', HD + 'varying vec2 v;varying vec4 c;void main(){float r=v.y*v.y,e=exp(-r*5.)*smoothstep(1.,.6,abs(v.y));float a=abs(v.x);e*=smoothstep(1.,.2,a);gl_FragColor=vec4(c.rgb*e*c.a,0.);}'],
    dot: ['attribute vec3 aP;varying vec2 v;uniform vec4 uF;uniform vec4 uS;void main(){v=aP.xy;gl_Position=vec4(uS.xy+aP.xy*uS.zw,0.,1.);}', HD + 'varying vec2 v;uniform vec4 uM;void main(){float r=length(v),e=smoothstep(1.,.5,r);gl_FragColor=vec4((mix(uM.rgb,vec3(1.,.86,.66),.55)*smoothstep(.16,.07,r)+uM.rgb*(exp(-r*r*40.)*.6+exp(-r*r*7.)*.16*e))*uM.a,0.);}'],
    pic: ['attribute vec3 aP;attribute vec2 aU;varying vec2 v;uniform vec4 uF;uniform vec3 uE;void main(){v=aU;vec3 q=aP-uE;gl_Position=vec4(q.x*uF.x+q.z*uF.z,q.y*uF.y+q.z*uF.w,0.,q.z);}', HD + 'varying vec2 v;uniform sampler2D uT;uniform float uM,uK;/* uK：离骰子的光远的上半身暗多少 */void main(){vec4 c=texture2D(uT,v)*uM;c.rgb*=1.-uK*smoothstep(.80,.45,v.y);gl_FragColor=c;}'],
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
    const rr = (a, b, u, v, r) => { x.beginPath(); x.roundRect(a, b, u, v, r); }, n = k.cards.length; for (const [i, s] of [[n - 1, -1], [1, 1]]) { const im = await new Promise(r => { const q = new Image(); q.onload = () => r(q); q.onerror = () => r(null); q.src = k.cards[i].img; }), X = tk.x + s * k.slot; if (!im) continue; x.save(); rr(X, tk.y, tk.w, tk.h, tk.r); x.clip(); const z = Math.max(tk.w / im.width, tk.h / im.height); const sm_ = h('canvas', {width: 20, height: 30}); sm_.getContext('2d').drawImage(im, (20 - im.width * z / 15) / 2, (30 - im.height * z / 15) / 2, im.width * z / 15, im.height * z / 15); x.globalAlpha = .5; x.imageSmoothingQuality = 'high'; x.drawImage(sm_, X, tk.y, tk.w, tk.h); x.restore(); }
    { const cv = k.gl.canvas, m = h('canvas', {width: 60, height: cv.height}), y = m.getContext('2d'); /* 屏幕里的照原样；屏幕外先接着边上那一列的颜色，再过渡到那张卡 */ for (const [q, X] of [[0, -59], [cv.width - 1, W - 1]]) { const g = y.createLinearGradient(0, 0, 60, 0); g.addColorStop(q ? 0 : 1, '#000'); g.addColorStop(q ? 1 : 0, 'rgba(0,0,0,0)'); y.globalCompositeOperation = 'copy'; y.drawImage(cv, q, 0, 1, cv.height, 0, 0, 60, cv.height); y.globalCompositeOperation = 'destination-in'; y.fillStyle = g; y.fillRect(0, 0, 60, cv.height); const e = x.createLinearGradient(X, 0, X + 60, 0); e.addColorStop(q ? 0 : 1, '#000'); e.addColorStop(q ? 1 : 0, 'rgba(0,0,0,0)'); x.globalCompositeOperation = 'destination-out'; x.fillStyle = e; x.fillRect(X, 0, 60, H); x.globalCompositeOperation = 'source-over'; x.drawImage(m, X, 0, 60, H); } x.clearRect(0, 0, W, H); x.drawImage(cv, 0, 0, W, H); }
    const face = await MORPH.face(T, tk.w, tk.h, 3, false, w); x.save(); rr(tk.x, tk.y, tk.w, tk.h, tk.r); x.clip(); x.drawImage(face, tk.x, tk.y, tk.w, tk.h); x.restore();
    const ui = getComputedStyle(ph()).getPropertyValue('--ui') || 'sans-serif'; x.textBaseline = 'middle'; x.fillStyle = '#fff'; x.font = '700 23px ' + ui; x.fillText('票夹', 16, 118); rr(st.x, st.y, 239, 54, 27); x.fill(); x.fillStyle = '#111'; x.font = '700 16px ' + ui; if ('letterSpacing' in x) x.letterSpacing = '1.92px'; x.textAlign = 'center'; x.fillText(w.go.textContent, st.x + 119.5, st.y + 28.5); return c; }
  /* 封面绕成一圈：角度照旧，从中间到边铺成从里到外；太暗的提起来，颜色还是它的颜色 */
  function wrap(im) { const G = 256, a = h('canvas', {width: G, height: G}), x = a.getContext('2d', {willReadFrequently: true}); if (im) { const z = Math.max(G / im.width, G / im.height * .67); x.drawImage(im, (G - im.width * z) / 2, (G - im.height * z) / 2, im.width * z, im.height * z); } const d = x.getImageData(0, 0, G, G).data, w = 1024, q = 128, o = new Uint8Array(w * q * 4), tone = [0, 0, 0]; let tw = 0;
    for (let j = 0; j < q; j++) for (let i = 0; i < w; i++) { const t = i / w * 6.28319, R = (.16 + .80 * j / q) * G / 2, X = clamp(Math.round(G / 2 + Math.cos(t) * R), 0, G - 1), Y = clamp(Math.round(G / 2 - Math.sin(t) * R), 0, G - 1), p = (Y * G + X) * 4; let c = [d[p] / 255, d[p + 1] / 255, d[p + 2] / 255]; const l = c[0] * .3 + c[1] * .59 + c[2] * .11; c = c.map(v => Math.max(0, l + (v - l) * 1.45)); const m = Math.max(...c, .04), k = Math.pow(m, .55) / m; c = c.map(v => v * k); const g = c.map(v => v * v * 1.0); g.forEach((v, e) => { o[(j * w + i) * 4 + e] = clamp(v * 255, 0, 255); tone[e] += c[e] * m; }); tw += m; o[(j * w + i) * 4 + 3] = 255; }
    return {o, w, q, tone: tone.map(v => v / tw)}; }
  /* 丝的图：横着是离洞远近，一格一根；竖着是转一整圈，每根慢慢亮、慢慢暗，头尾都是细的。能无缝平铺 */
  function threads() { const N = 1024, M = 128, o = new Uint8Array(N * M * 4), r = rng(41), one = (gap, sh) => { const n = Math.round(N / gap), f = new Float32Array(N * M), P = 9; for (let i = 0; i < n; i++) { const c = (i + r()) * gap, w = gap * (.16 + r() * .3), a = .25 + .75 * Math.pow(r(), 1.6), k = Array.from({length: P}, () => Math.max(0, r() * 1.5 - .4)); for (let y = 0; y < M; y++) { const u = y / M * P, j = u | 0, q = u - j, e = mix(k[j], k[(j + 1) % P], q * q * (3 - 2 * q)) * a; for (let x = Math.floor(c - 3 * w); x <= c + 3 * w; x++) f[y * N + (x + N) % N] += e * Math.exp(-Math.pow((x - c) / w, 2)) * sh; } } return f; };
    const A = one(5, .75), B = one(13, .55), C = one(60, .5); for (let i = 0; i < N * M; i++) { o[i * 4] = clamp(A[i] * (.45 + C[i]) + B[i] * .8 + .04, 0, 1) * 255; o[i * 4 + 1] = clamp(C[i] + .2, 0, 1) * 255; o[i * 4 + 3] = 255; } return o; }
  /* 第一屏那两颗骰子：借掷骰组自己的 DIE 画一次，烤成图。同一份代码、同一个镜头，所以落点上一模一样 */
  function dice(W, H) { const T3 = window.THREE; if (!T3 || typeof DIE === 'undefined') return null; let R = null; const f = 603 * Math.max(.72, H / 844), HZ = 200 + (H - 350) * .1, Y = v => 200 + (H - 350) * v, dist = y => 9.6 * f / Math.max(8, y - HZ), sc = new T3.Scene(), N = 512, out = h('canvas', {width: N * 4, height: N * 2}), g = out.getContext('2d'), rm = matchMedia('(prefers-reduced-motion: reduce)');
    try { const cv = h('canvas'); R = new T3.WebGLRenderer({canvas: cv, antialias: true, alpha: true, preserveDrawingBuffer: true}); R.setClearColor(0, 0); R.setPixelRatio(1); R.setSize(N * 2, N * 2, false); const cam = new T3.PerspectiveCamera(2 * Math.atan(H / 2 / f) * 57.2958, W / H, .5, 900); cam.position.set(0, 9.6, 0); cam.lookAt(0, 9.6, -1);
      const V = (x, y, z) => new T3.Vector3(x, y, z); let toy = null; const X = {T3, V, C: c => new T3.Color(c), G: {t: 1, sh: '#010101'}, sc, W: () => W, H: () => H, f: () => f, Y, hz: () => HZ, ct: [0, 0], yaw: () => 0, ahead: (d, x) => [x || 0, -d], fw: () => [0, -1], rt: () => [1, 0], still: () => true, add(m) { sc.add(m); return m; }, del(m) { sc.remove(m); }, proj: () => ({x: 0, y: 0}), get toy() { return toy; }, spawn() { const m = new T3.Mesh(new T3.BufferGeometry(), new T3.MeshBasicMaterial()); sc.add(m); toy = {m, sh: new T3.Object3D(), v: V(0, 0, 0), w: V(0, 0, 0)}; }};
      const PF = dist(Y(.40)), Rd = PF - 5, D = dist(Y(.93)), need = (typeof RUN !== 'undefined' && RUN.R() || {}).need || 11, me = DIE.make(X, {D, luck: 0}), it = DIE.rest(X, {n: need, d: Rd, x: W * Rd / f * .25, scale: 1.34}), list = [[it, Rd, W * .75, 2.05 * 1.34], [me, D, W / 2, 2.05]]; for (let i = 0; i < 90; i++) { it.body.kick(.4); it.body.tick(.03); me.body.tick(.03); }
      const box = list.map(([o, d, x, r], i) => { list.forEach(([q]) => { q.body.m.visible = q.body.gr.visible = q === o; }); const y = HZ + (9.6 - r * .78) * f / d, w = r * f / d * 5.2; const b = {d, x: x - w / 2, y: y - w / 2, w, h: w}; cam.setViewOffset(W, H, b.x, b.y + H / 2 - HZ, w, w); cam.updateMatrixWorld(); R.render(sc, cam); g.drawImage(cv, i * N * 2, 0, N * 2, N * 2); /* 边上收干净，不留方框 */ g.save(); g.globalCompositeOperation = 'destination-in'; g.beginPath(); g.rect(i * N * 2, 0, N * 2, N * 2); g.clip(); const q = g.createRadialGradient(i * N * 2 + N, N, N * .7, i * N * 2 + N, N, N * .98); q.addColorStop(0, '#000'); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(i * N * 2, 0, N * 2, N * 2); g.restore(); return b; });
      it.free(); me.free(); return {cv: out, box}; } catch (e) { console.warn('hole-a 骰子', e); return null; } finally { if (R) { R.dispose(); R.forceContextLoss && R.forceContextLoss(); } } }

  /* ---------- 准备：重活都在这儿 ---------- */
  let kit = null; const img = s => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = s; });
  async function prep(T) { const cv = h('canvas', {'aria-hidden': 'true'}), D0 = clamp(window.devicePixelRatio || 1, 1.5, 2), W = ph().offsetWidth, H = ph().offsetHeight; cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none'; cv.width = Math.round(W * D0); cv.height = Math.round(H * D0);
    const gl = cv.getContext('webgl', {alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'high-performance'}); if (!gl) throw Error('没有 WebGL'); gl.getExtension('OES_standard_derivatives'); gl.getExtension('EXT_shader_texture_lod'); const hf = gl.getExtension('OES_texture_half_float'); gl.getExtension('OES_texture_half_float_linear'); if (!hf) throw Error('没有半精度贴图');
    const P = {}; for (const k in SRC) { const p = gl.createProgram(), so = SRC[k].map((s, i) => { const o = gl.createShader(i ? gl.FRAGMENT_SHADER : gl.VERTEX_SHADER); gl.shaderSource(o, s); gl.compileShader(o); gl.attachShader(p, o); return o; }); gl.linkProgram(p); P[k] = {p, so}; }
    for (const k in P) { const {p, so} = P[k]; if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error('hole-a ' + k + ' ' + so.map(o => gl.getShaderInfoLog(o)).join(' ')); const u = {}, a = {}; let n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); while (n--) { const i = gl.getActiveUniform(p, n); u[i.name] = gl.getUniformLocation(p, i.name); } n = gl.getProgramParameter(p, gl.ACTIVE_ATTRIBUTES); while (n--) { const i = gl.getActiveAttrib(p, n); a[i.name] = gl.getAttribLocation(p, i.name); } P[k] = {p, u, a}; }
    const tex = (src, o = {}) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, o.pre ? 1 : 0); if (o.w) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, o.w, o.h, 0, gl.RGBA, o.type || gl.UNSIGNED_BYTE, src); else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, o.mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, o.rs ? gl.REPEAT : gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, o.rt ? gl.REPEAT : gl.CLAMP_TO_EDGE); if (o.mip) gl.generateMipmap(gl.TEXTURE_2D); return t; }, buf = a => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, a, gl.STATIC_DRAW); return b; };
    const wr = wrap(await img(T.cover)), dc = dice(W, H), petc = h('canvas', {width: 560, height: 560}); await FIN.petReady(['talk']); const st = [], r = rng(77); for (let i = 0; i < 760; i++) st.push((r() * 2 - 1) * 700, r() * 1700 - 850, r() * 1400, r());
    /* 天上的星（方向）和盘面上方的碎光（离洞多远、哪个角、多高） */
    const far = [], bits = []; for (let i = 0; i < 900; i++) { const z = r() * 2 - 1, a = r() * 2 * PI, m = Math.pow(r(), 5); far.push([Math.sqrt(1 - z * z) * Math.cos(a), Math.sqrt(1 - z * z) * Math.sin(a), z, m, r()]); } for (let i = 0; i < 420; i++) bits.push([2.8 + 15 * Math.pow(r(), 1.3), r() * 2 * PI, (r() - .35) * 1.5, r(), r()]);
    return {cv, gl, P, tex, W, H, D0, F: 603 * Math.max(.72, H / 844), tone: wr.tone, petc, dice: dc && dc.box, hf: hf.HALF_FLOAT_OES, far, bits, T: {ring: tex(wr.o, {w: wr.w, h: wr.q, rs: 1, mip: 1}), nz: tex(threads(), {w: 1024, h: 128, rs: 1, rt: 1, mip: 1}), ray: tex(null, {w: NX, h: NY, type: hf.HALF_FLOAT_OES}), dice: dc && tex(dc.cv, {pre: 1}), pet: tex(petc, {pre: 1})}, B: {quad: buf(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1])), dyn: gl.createBuffer(), dash: gl.createBuffer()}, stars: st.length / 4, sky: new Float32Array(st), key: T.id + T.cover + W + 'x' + H}; }

  /* 清晰度：页面还看得清字的时候画满，散开以后画一半再放大。真机一格超过 19 毫秒就往下降一档，记住 */
  const QT = [[1, .7, .5], [.5, .42, .34]]; let qi = 0;
  /* 某一刻镜头的全部数。画面、星、三条曲线都从这儿取 */
  const cam = s => { const o = {}; for (const k in K_) o[k] = K_[k](s); o.R = 1 + Math.exp(o.x + o.open); return o; };
  /* 镜头朝向：先歪头，再抬头。列是 看出去的右、上、后 在洞坐标里的方向 */
  const turn = o => { const c = Math.cos(o.roll * RD), z = Math.sin(o.roll * RD), a = Math.cos(o.look * RD), b = Math.sin(o.look * RD); return [c, z * a, -z * b * -1, -z, c * a, c * b, 0, -b, a]; };

  const me = DREAM.of['hole-a'] = {ms: MS, land: LAND, hold: HOLD, HAND, cam, rays, lens: {glsl: LENS, rays, psiC, turn, NX, NY}, only: false /* 只看镜头：不放票 */,
    prep(T) { const p = kit = prep(T); p.catch(() => {}); return p; },
    async build(root, T, c, w) { const W = c.W, H = c.H; let K = null; try { K = await kit; } catch (e) { console.error(e); } if (!K || K.key !== T.id + T.cover + W + 'x' + H || K.gl.isContextLost()) K = await prep(T); kit = null;
      const {gl, P, B, F, D0} = K, tk = c.hand.ticket, css = n => getComputedStyle(root).getPropertyValue(n).trim(), rgb = s => { const m = /^#(..)(..)(..)$/.exec(s); return m ? m.slice(1).map(v => parseInt(v, 16) / 255) : (s.match(/[\d.]+/g) || [8, 8, 8]).slice(0, 3).map(v => v / 255); };
      const BG = rgb(css('--bg')), INK = rgb(css('--ink')), ACC = rgb(css('--acc')), LIT = INK.map((v, i) => (v + ACC[i]) / 2), HZ = 200 + (H - 350) * .1, CX = tk.x + tk.w / 2, CY = tk.y + tk.h / 2, PF = 9.6 * F / (200 + (H - 350) * .4 - HZ), PX = -W * PF / F * .1, DIE = 9.6 * F / (200 + (H - 350) * .93 - HZ);
      const pc = await page(T, w, W, H), pg = K.tex(pc, {pre: 1, mip: 1}); root.append(K.cv); root.classList.add('ins-ui');
      let far = 0, lastS = 0;
      /* 倒着退回来以后，公用层会重搭一遍票夹：先黑一下，题字再重写一遍。拿刚才这一页盖着，搭好写好了再揭；手一碰就揭 */
      const stay = () => { const D = K.D0, c2 = h('canvas', {width: W * D, height: H * D, 'aria-hidden': 'true'}), x = c2.getContext('2d'), k = pc.width / SPAN; x.fillStyle = '#050505'; x.fillRect(0, 0, c2.width, c2.height); x.drawImage(pc, (pc.width - k) / 2, 0, k, pc.height, 0, 0, c2.width, c2.height); c2.style.cssText = `position:absolute;inset:0;width:100%;height:100%;pointer-events:none;transition:opacity .26s;z-index:${rootZ}`; const o = ph(); o.insertBefore(c2, o.querySelector('.sb')); const off = () => { removeEventListener('pointerdown', off, true); c2.style.opacity = 0; setTimeout(() => { c2.remove(); c2.width = c2.height = 1; }, 280); }; addEventListener('pointerdown', off, true); setTimeout(off, 2800); }, rootZ = getComputedStyle(root).zIndex;
      const mo = new MutationObserver(() => { if (!root.isConnected) { mo.disconnect(); if (far > 12 && lastS < far - 1 && landed == null) stay(); const x = gl.getExtension('WEBGL_lose_context'); x && x.loseContext(); K.cv.width = K.cv.height = 1; } }); mo.observe(root.parentNode || ph(), {childList: true});
      w.around = () => {};   // 票夹其余的东西由这里吸走，不用公用层淡掉
      const use = k => { gl.useProgram(P[k].p); return P[k].u; }, bind = (p, b, st, L) => { gl.bindBuffer(gl.ARRAY_BUFFER, b); for (let i = 0; i < 4; i++) gl.disableVertexAttribArray(i); let o = 0; L.forEach(([n, k]) => { const a = P[p].a[n]; if (a != null) { gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, k, gl.FLOAT, false, st * 4, o * 4); } o += k; }); }, tx = (u, t, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(u, i); }, full = k => { bind(k, B.quad, 2, [['a', 2]]); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); };
      const Q = new Float32Array(20), quad = (x0, y0, z, x1, y1, u0 = 0, v0 = 0, u1 = 1, v1 = 1) => { [[x0, y0, u0, v1], [x1, y0, u1, v1], [x0, y1, u0, v0], [x1, y1, u1, v0]].forEach((p, i) => { Q[i * 5] = p[0]; Q[i * 5 + 1] = p[1]; Q[i * 5 + 2] = z; Q[i * 5 + 3] = p[2]; Q[i * 5 + 4] = p[3]; }); gl.bindBuffer(gl.ARRAY_BUFFER, B.dyn); gl.bufferData(gl.ARRAY_BUFFER, Q, gl.DYNAMIC_DRAW); bind('pic', B.dyn, 5, [['aP', 3], ['aU', 2]]); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); };
      const FB = {}; const fbo = q => { if (FB[q]) return FB[q]; const w = Math.round(K.cv.width * q), h2 = Math.round(K.cv.height * q), t = K.tex(null, {w, h: h2}), f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return FB[q] = {f, t, w, h: h2}; };
      const RAY = new Uint16Array(NX * NY * 4), IA = {f: new Float64Array(NX), b: new Float64Array(NX)}, IB = {f: new Float64Array(NX), b: new Float64Array(NX)}, DV = new Float32Array(2400 * 48);
      /* 灯：远得看不出是谁的时候，它只是一点光。z 大小，k 几成橙 */
      function dot(d, hor, hh, p1, sz, al, z, k, m) { const u = use('dot'), y = hor + F * (hh - p1 * .42) / (PF + d), x = W / 2 + F * PX / (PF + d), R = (26 + sz * .8) * z, q = m || [x, y]; gl.uniform4f(u.uS, q[0] / W * 2 - 1, 1 - q[1] / H * 2, R * 2 / W, R * 2 / H); gl.uniform4f(u.uM, mix(.9, 1, k), mix(.92, .42, k), mix(1, .08, k), al); bind('dot', B.quad, 2, [['aP', 2]]); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
      /* 灯最远的时候在屏幕哪儿：天就往这儿缩 */
      const D9 = PF * (Math.exp(Z0) - 1), LX = W / 2 + F * PX / (PF + D9), SZ9 = (DICE.cur && DICE.cur.g && DICE.cur.g.pu || 186 * PF / F) / 330 * 508 * F / (PF + D9), LY = CY + 8 - SZ9 * .42;
      const lamp = (al, z, k, m) => { const hh = 129.6, hor = CY + 8 - F * hh / (PF + D9), p0 = (DICE.cur && DICE.cur.g && DICE.cur.g.pu || 186 * PF / F) / 330, p1 = p0 * 508; dot(D9, hor, hh, p1, p1 * F / (PF + D9), al, z, k, m); };
      const mid = s => { const k = sm(1600, 2800, s); return [mix(CX, LX, k), mix(CY, LY, k)]; };
      /* 一个方向或一个近处的点，此刻落在屏幕哪儿 */
      const put = (o, M, m, e) => { const x = M[0] * e[0] + M[1] * e[1] + M[2] * e[2], y = M[3] * e[0] + M[4] * e[1] + M[5] * e[2], z = M[6] * e[0] + M[7] * e[1] + M[8] * e[2]; return z > -.05 ? null : [m[0] + o.F * x / -z, m[1] - o.F * y / -z]; };
      let nD = 0; const add = (a, b, w, k, c) => { if (!a || !b || nD >= 2400) return; let dx = a[0] - b[0], dy = a[1] - b[1], l = Math.hypot(dx, dy); if (l > 420 || Math.max(a[0], b[0]) < -20 || Math.min(a[0], b[0]) > W + 20 || Math.max(a[1], b[1]) < -20 || Math.min(a[1], b[1]) > H + 20) return; if (l < .01) { dx = 1; dy = 0; } else { dx /= l; dy /= l; } const e = w * 1.6, ax = a[0] + dx * e, ay = a[1] + dy * e, bx = b[0] - dx * e, by = b[1] - dy * e, nx = -dy * w * 1.6, ny = dx * w * 1.6, al = k * Math.pow(w * 2 / (w * 2 + l), .55), V = [[ax + nx, ay + ny, 1, 1], [ax - nx, ay - ny, 1, -1], [bx + nx, by + ny, -1, 1], [ax - nx, ay - ny, 1, -1], [bx + nx, by + ny, -1, 1], [bx - nx, by - ny, -1, -1]]; V.forEach((q, i) => DV.set([...q, ...c, al], (nD * 6 + i) * 8)); nD++; };
      const flush = () => { if (!nD) return; const u = use('dash'); gl.uniform2f(u.uS, W, H); gl.bindBuffer(gl.ARRAY_BUFFER, B.dash); gl.bufferData(gl.ARRAY_BUFFER, DV.subarray(0, nD * 48), gl.DYNAMIC_DRAW); bind('dash', B.dash, 8, [['aP', 4], ['aC', 4]]); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.drawArrays(gl.TRIANGLES, 0, nD * 6); };
      /* 屏幕大小不同，亮环也要在同一刻擦出四角：后半程按对角线缩放焦距 */ const cam = s => { const o = me.cam(s); o.F *= mix(1, Math.hypot(W / 2, Math.max(CY, H - CY)) / 474, sm(1500, 3000, s)); return o; };
      function dashes(s, o) { const dt = 26, p = cam(Math.max(0, s - dt)); rays(p.R, null, IB); const A = {o, M: turn(o), m: mid(s), I: IA, i: [Math.sin(o.inc * RD), Math.cos(o.inc * RD)]}, Z = {o: p, M: turn(p), m: mid(s - dt), I: IB, i: [Math.sin(p.inc * RD), Math.cos(p.inc * RD)]}; nD = 0;
        /* 往下掉的人看天：越靠近洞边越亮 */ const blue = Math.min(2.4, Math.pow(1 - 1 / o.R, -.45)), thin = clamp(IA.sky * 2.2, .22, 1), show = blue * sm(1300, 2100, s) * (1 - sm(HAND - 50, HAND - 2, s));
        /* 远处的星：绕着洞滑 */
        const dir = (C, q, two) => { const a = -C.o.az * RD, x = q[0] * Math.cos(a) - q[1] * Math.sin(a), y = q[0] * Math.sin(a) + q[1] * Math.cos(a), [si, ci] = C.i, X = x, Y = y * ci + q[2] * si, z = -y * si + q[2] * ci, l = Math.hypot(X, Y) || 1e-6, al = Math.atan2(l, z), b = seek(C.I, two ? 2 * PI - al : al), k = Math.sin(b) / l * (two ? -1 : 1); const g = put(C.o, C.M, C.m, [X * k, Y * k, Math.cos(b)]); if (g) g.k = sm(0, .16, 1 - b / C.I.sky); return g; };
        if (show > 0) for (const q of K.far) { const m = q[3], w = (.55 + m * 1.5) * thin, col = q[4] < .3 ? [1, .93, .86] : [.84, .91, 1], a = dir(A, q); if (a) add(a, dir(Z, q), w, show * (.6 + 1.2 * Math.sqrt(m)) * a.k, col); }
        /* 近处的碎光：浮在盘面上，跟着盘转，从两边擦过去 */
        const near = sm(1700, 2400, s) * (1 - sm(HAND - 50, HAND - 2, s)); if (near > 0) for (const q of K.bits) { const at = C => { const a = q[1] - C.o.az * RD - C.o.spin * Math.pow(3 / q[0], 1.5), x = q[0] * Math.cos(a), y = q[0] * Math.sin(a), [si, ci] = C.i, e = [x, y * ci + q[2] * si, -y * si + q[2] * ci - C.o.R], l = Math.hypot(...e); return [put(C.o, C.M, C.m, e.map(v => v / l)), l, e]; }, a = at(A), b = at(Z), l = a[1]; if (PI - Math.atan2(Math.hypot(a[2][0], a[2][1]), a[2][2]) < IA.pc * 1.25 && l > Math.min(3.2, A.o.R - 1.6)) continue; const k = q[4] < .45 ? K.tone.map(v => .35 + v * .8) : [.86, .92, 1]; add(a[0], b[0], clamp(3.2 / l, .5, 2.6) * (.5 + q[3]), near * (.25 + .6 * q[3]) * clamp(5 / l, .15, 1), k); }
        flush(); }
      function fall(s) { const o = cam(s), {pc: ps, sky} = rays(o.R, RAY, IA), M = turn(o), m = mid(s), q = QT[s < 1300 ? 0 : 1][FIN.clk == null ? qi : 0], f = q === 1 ? null : fbo(q), si = Math.sin(o.inc * RD), ci = Math.cos(o.inc * RD), hold = me.only ? 0 : 1 - sm(2450, 2600, s);
        gl.disable(gl.BLEND); const u = use('hole'); if (f) { gl.bindFramebuffer(gl.FRAMEBUFFER, f.f); gl.viewport(0, 0, f.w, f.h); } else { gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); dashes(s, o); use('hole'); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); }
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, K.T.ray); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 0); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, NX, NY, 0, gl.RGBA, K.hf, RAY); gl.uniform1i(u.uT, 0); tx(u.uN, K.T.nz, 1); tx(u.uR, K.T.ring, 2); tx(u.uP, pg, 3);
        gl.uniform4f(u.uS, W, H, m[0], m[1]); gl.uniform4f(u.uH, o.R, ps, sky, o.F); gl.uniform2f(u.uI, si, ci); gl.uniform4f(u.uG, o.spin, o.disc * (1 - sm(HAND - 30, HAND - 2, s)), o.az * RD, 0); gl.uniform4f(u.uE, o.eat, 0, o.shred, hold); gl.uniform2f(u.uX, o.gone, o.tw); gl.uniform1f(u.uX2, o.F * Math.tan(Math.min(ps, 1.5)) / 2.598); gl.uniform4f(u.uC, -(SPAN - 1) / 2 * W, SPAN * W, sm(0, 160, s) * (1 - sm(HAND - 20, HAND - 2, s)), sm(900, 2000, s) * (1 - sm(HAND - 60, HAND - 2, s)) * Math.min(3, Math.pow(1 - 1 / o.R, -.6))); gl.uniform3f(u.uK, ...K.tone); gl.uniformMatrix3fv(u.uM, false, M); full('hole');
        if (f) { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, K.cv.width, K.cv.height); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); dashes(s, o); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); tx(use('blit').uT, f.t, 0); full('blit'); }
        /* 灯从头就在洞的正中，一格比一格近 */{ const z = mix(.16, 1, Math.pow(s / HAND, 2.4)); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); lamp(sm(150, 700, s), z, 1, m); } gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); }
      /* 张着手迎你。真的那只一上来就从说话的第 0 格起，这里来回放、倒着数到第 0 格，接上去看不出换过；等过骰子的，把多走的拍子慢慢凑成整圈 */
      const TP = 46000 / 15, wave = s => { const o = mix(q1, Math.round(q1 / TP) * TP, sm(0, 1100, q2)); let f = Math.floor(Math.abs(LS + 860 - s - o) * .015) % 46; if (f > 23) f = 46 - f; return f; };
      let last = null, landed = null, at0 = 0, vib = 0, waiting = false, q1 = 0, q2 = 0, rt = 0, slow = 0, seen = 0; const TW = 260;
      function land(now_, n, a, raw_) { const zz = ZZ(now_) * (1 - .3 * (1 - Math.exp(-q1 / 3500)) * sm(BK1, HO, now_)), d = PF * (Math.exp(zz) - 1), s = OLD(zz), hh = 9.6 + Math.min(120, d * .16), hor = mix(200 + (H - 350) * .4, CY + 8, sm(0, 420, d)) - F * hh / (PF + d), fx = 2 * F / W, fy = 2 * F / H, uF = [fx, fy, 0, 1 - 2 * hor / H]; gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); const lift = sm(4300, 5100, s); gl.clearColor(...BG.map(v => v * lift), 1); gl.clear(gl.COLOR_BUFFER_BIT);
        { const u = use('land'); gl.uniform4f(u.uF, ...uF); gl.uniform4f(u.uP, -d, hh, sm(4500, 5000, s), a * sm(4100, 4700, s)); gl.uniform4f(u.uL, 0, DIE + 1.6, PX, PF + 3); gl.uniform3f(u.uBg, ...BG); gl.uniform3f(u.uInk, ...INK); gl.uniform3f(u.uLit, ...LIT); gl.uniform2f(u.uR, 170, H / 2); gl.uniform1f(u.uT, n / 1000); full('land'); }
        /* 星：从灯那儿散开，掉得快就拖尾巴，收住了就是点 */ { const d2 = PF * (Math.exp(ZZ(Math.max(BK1, now_ - 26))) - 1), hh2 = 9.6 + Math.min(120, d2 * .16), h2 = mix(200 + (H - 350) * .4, CY + 8, sm(0, 420, d2)) - F * hh2 / (PF + d2), low = sm(4300, 4800, s), al = a * (1 - sm(4950, 5400, s)), at = (q, D, hy, hz, z) => [W / 2 + F * q[0] / z, hz + F * (hy * low - q[1]) / z]; nD = 0; if (al > 0) for (let i = 0; i < K.stars; i++) { const q = K.sky.subarray(i * 4, i * 4 + 4); if (q[1] < 0 && low > .98) continue; const z = ((q[2] + d) % 1400 + 1400) % 1400 + 6, z2 = z + (d2 - d); if (z > 1395 || z < 6.5) continue; const m = q[3], k = (.35 + .65 * m) * sm(6, 60, z) * (1 - sm(900, 1400, z)) * (q[1] < 0 ? 1 - low : 1); add(at(q, d, hh, hor, z), at(q, d2, hh2, h2, Math.min(z2, z * 3)), (.6 + m * m * m * 1.5) * (1 + 30 / (z + 30)), al * k * mix(1, 3.6, sm(3, 40, d2 - d)), q[3] * 7.3 % 1 < .4 ? [1, .92, .84] : [.84, .91, 1]); } flush(); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); }
        /* 大小、脚底线照 play3d.js 和 dice.js：560 的格子，330 点算一个身高单位，脚底在格子下沿往上 64 */ const g0 = DICE.cur && DICE.cur.g, p0 = (g0 && g0.pu || 186 * PF / F) / 330 /* 多高直接问掷骰那屏，它改大小这里跟着走 */, p1 = p0 * 508, sz = p1 * F / (PF + d), who = sm(11, 26, sz); gl.blendFunc(gl.ONE, gl.ONE);
        if (who < 1) dot(d, hor, hh, p1, sz, 1 - who, 1, 1); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        /* 底下换成真的第一屏以后，用真的那只这一刻的样子 */if (landed != null && !K.act) K.act = [...PET.actors].filter(o => o.cv && o.cv.width === K.petc.width).pop() /* 掷骰那屏在开场以前就摆好了，最后登记的那只就是它 */; let real = landed != null && K.act && K.act.cv; if (real && !K.ok) { try { K.ok = real.getContext('2d').getImageData(280, 346, 1, 1).data[3] > 0; } catch (e) {} } if (!K.ok || K.act.state !== 'talk') real = null; if (!real) { const f = wave(raw_); if (K.petc._f !== f) { K.petc._f = f; const x = K.petc.getContext('2d'); x.clearRect(0, 0, 560, 560); PET.blit(x, PET.sheet('talk'), f); } } const u = use('pic'); gl.uniform4f(u.uF, ...uF); gl.uniform3f(u.uE, 0, hh, -d); gl.uniform1f(u.uM, a * who); gl.uniform1f(u.uK, .25); tx(u.uT, K.T.pet, 0); if (real || K.pf !== K.petc._f) { K.pf = real ? 0 : K.petc._f; gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, real || K.petc); }
        const pw = p0 * 560, ft = p0 * 64; quad(PX - pw / 2, -ft, PF, PX + pw / 2, pw - ft); gl.uniform1f(u.uK, 0); if (K.dice) K.dice.forEach((b, i) => { tx(u.uT, K.T.dice, 0); const x = v => (v - W / 2) * b.d / F, y = v => 9.6 - (v - HZ) * b.d / F; quad(x(b.x), y(b.y + b.h), b.d, x(b.x + b.w), y(b.y), i / 2, 0, (i + 1) / 2, 1); }); }
      me.dbg = () => ({st: K.act && K.act.state, ok: K.ok, landed, n: PET.actors.size, w: [...PET.actors].map(a => a.cv.width + a.state + a.cv.isConnected), pw: K.petc.width, f: K.petc._f});
      /* 交接那一格：前半段最后一张，也是后半段第一张。小程序换页拿它当盖布 */
      me.hand = () => { gl.viewport(0, 0, K.cv.width, K.cv.height); fall(HAND); const o = h('canvas', {width: K.cv.width, height: K.cv.height}); o.getContext('2d').drawImage(K.cv, 0, 0); return o; }; me.hand2 = () => { gl.viewport(0, 0, K.cv.width, K.cv.height); land(HAND, 0, 0, HAND); const o = h('canvas', {width: K.cv.width, height: K.cv.height}); o.getContext('2d').drawImage(K.cv, 0, 0); return o; };
      return {wait() { waiting = true; if (q1 > 8000 && FIN.run && FIN.run.back) FIN.run.back(); }, frame(u, n) { const dt = last == null ? 16 : clamp(n - last, 0, 60); last = n; let s = u * MS;
        /* 等骰子：先滑着慢下来，再一直慢慢往前飘；等到了再顺着加回去 */ if (waiting) q1 += dt; else if (q1) q2 += dt; waiting = false; const off = TW * (Math.exp(-q2 / TW) - Math.exp(-q1 / TW));
        /* 换底那一刻公用层会把 u 停住；这里的时间不停 */ if (u >= LAND - 1e-4) { if (landed == null) landed = 0; landed += dt; at0 = Math.max(at0, LS + landed); s = at0; }
        for (const [q, v] of [[430, 14], [1700, [20, 30, 40]], [HAND - 150, 50], [TOUCH, 18]]) if (vib < q && s >= q) c.vib(v); vib = Math.max(vib, s); far = Math.max(far, s); lastS = s; gl.viewport(0, 0, K.cv.width, K.cv.height); root.classList.toggle('ins-ui', s < TOUCH); K.cv.style.opacity = landed == null ? 1 : 1 - sm(FADE, SWAP, s);
        if (s < 12 && !me.only || s >= SWAP && landed != null) { gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); return; }
        if (FIN.clk == null && s < HAND) { const p = performance.now(); if (rt && p - rt < 200) { slow = slow * .8 + (p - rt) * .2; if (++seen > 8 && slow > 19 && qi < 2) { qi++; seen = 0; slow = 0; } } rt = p; }
        if (s < HAND) return fall(s); land(s + off * sm(BK1, HO, s), n, sm(BK1, BK1 + 45, s), s); }}; }};
  /* 网址带 ?hole=a 就用这一版 */
  if (new URLSearchParams(location.search).get('hole') === 'a') { const g = DREAM.get; DREAM.get = look => look === 'stardust' ? me : g.call(DREAM, look); }
}
