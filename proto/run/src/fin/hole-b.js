/* 掉进票里 · 星尘开场 B。规矩见 HOLE.md
   整块屏幕是一张薄片，票的正中陷下去，陷成一个很深的漏斗（形状照弗拉姆抛物面的意思：越往里越陡，到喉咙口是直的）。镜头先正对着它，慢慢斜过来，贴着边翻过去，顺着壁往下掉，越掉越快，穿过喉咙口那圈光，后面是星空和一盏灯，灯下是阿蓬。
   镜头走的是一条定好的路，走多快只由一条指数曲线决定（speed），洞转多快也是一条（spin），所以两条都一路往上，到喉咙口以后才收。
   壁上的东西就是票夹这一页：每个点倒着推「它原来在页上哪里」，离洞近的先走，走得快，拖成长丝。
   喉咙口后面的星：一条光弯多少按史瓦西算好，存成一张表（lens），一个像素查一次。
   前半段（到 CUT 为止）只用票夹页的东西；CUT 以后只有星、灯、地、阿蓬、骰子。CUT 那一格画面里只剩星和灯，前后两半用同一段代码画，cut() 把这一格交出来，小程序换页拿它当盖布。
   全由时间决定，往回走也对。 */
{
  /* 时间，毫秒。TT 穿过喉咙口，CUT 前后两半的交接，HO 等骰子的地方，LS 底下换成真第一屏，TOUCH 停稳，FADE–SWAP 画布化开。真的那只在 LS 以后 860 毫秒才开口，画布要等到那时再化开；MS 要比 SWAP 晚，不然公用层会先把画布撤掉 */
  const TT = 3900, CUT = 3930, HO = 4330, LS = 4560, TOUCH = 5450, FADE = 5410, SWAP = 5670, MS = 5800, LAND = LS / MS, HOLD = HO / MS;
  const mix = (a, b, u) => a + (b - a) * u, sm = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }, TAU = Math.PI * 2, RD = Math.PI / 180;
  /* 单调三次插值：不冲过头 */
  const curve = P => { const n = P.length, d = [], m = []; for (let i = 0; i < n - 1; i++) d[i] = (P[i + 1][1] - P[i][1]) / (P[i + 1][0] - P[i][0]); m[0] = d[0]; m[n - 1] = d[n - 2]; for (let i = 1; i < n - 1; i++) { if (d[i - 1] * d[i] <= 0) m[i] = 0; else { const a = P[i][0] - P[i - 1][0], b = P[i + 1][0] - P[i][0]; m[i] = 3 * (a + b) / ((2 * b + a) / d[i - 1] + (b + 2 * a) / d[i]); } }
    return t => { if (t <= P[0][0]) return P[0][1]; if (t >= P[n - 1][0]) return P[n - 1][1]; let i = 0; while (t > P[i + 1][0]) i++; const h = P[i + 1][0] - P[i][0], s = (t - P[i][0]) / h, q = s * s, c = q * s; return (2 * c - 3 * q + 1) * P[i][1] + (c - 2 * q + s) * h * m[i] + (-2 * c + 3 * q) * P[i + 1][1] + (c - q) * h * m[i + 1]; }; };

  /* ---------- 分镜 ---------- */
  const F0 = 900, DP = 2400, RT = 30, WA = 70, WP = 1.7, RM_ = 820;   /* 起始焦距；漏斗多深；喉咙多粗；壁的弯法 */
  /* 路：离轴多远、多高、往下看的角（0 是正对着页，90 是平视）。先斜过来，贴着边翻过去，再顺着壁下去 */
  const WAY = [[0, 900, 0], [4, 790, 1.5], [52, 600, 10], [190, 400, 30], [300, 190, 46], [318, 40, 52], [256, -95, 46], [160, -300, 30], [92, -600, 16], [54, -980, 8], [27, -1450, 4], [8, -1950, 1], [0, -DP, 0]];
  const PATH = (() => { const o = [], at = i => WAY[clamp(i, 0, WAY.length - 1)]; let L = 0, p = null; for (let i = 0; i < WAY.length - 1; i++) for (let j = 0; j <= 48; j++) { if (i && !j) continue; const u = j / 48, [a, b, c, d] = [-1, 0, 1, 2].map(k => at(i + k)), f = k => .5 * (2 * b[k] + (c[k] - a[k]) * u + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * u * u + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * u * u * u), q = [Math.max(0, f(0)), f(1), f(2)]; if (p) L += Math.hypot(q[0] - p[0], q[1] - p[1]); p = q; o.push([L, ...q]); } return o; })(), LEN = PATH[PATH.length - 1][0];
  const way = s => { let a = 0, b = PATH.length - 1; if (s >= LEN) return [0, -DP - (s - LEN), 0]; while (b - a > 1) { const m = a + b >> 1; PATH[m][0] <= s ? a = m : b = m; } const p = PATH[a], q = PATH[b], u = (s - p[0]) / (q[0] - p[0] || 1); return [1, 2, 3].map(k => mix(p[k], q[k], u)); };
  /* 往里掉的速度：KS 是每秒涨多少倍的对数。走过多远 = 速度的积分 */
  const KS = 1.14, V0 = LEN * KS / (Math.exp(KS * TT / 1000) - 1), gone = t => V0 / KS * (Math.exp(KS * t / 1000) - 1), VT = V0 * Math.exp(KS * TT / 1000);
  /* 洞转：每秒多少弧度，同样一路往上 */
  const KW = .85, W0 = .5, turned = t => W0 / KW * (Math.exp(KW * t / 1000) - 1);
  /* 穿过去以后：离落地还有多远（对数），起步的速度正好接上喉咙口的速度 */
  const Z0 = 3.74, zz = t => { const x = clamp((t - TT) / (TOUCH - TT), 0, 1); return Z0 * Math.pow(1 - x, 1 + 1.3 * x); };
  /* 镜头绕着轴转了多少，到落地正好一整圈 */
  const GT = 4.35, GP = 4.6, gam = t => t < TT ? GT * Math.pow(t / TT, GP) : TAU - (TAU - GT) * Math.pow(1 - clamp((t - TT) / 1150, 0, 1), GT * GP / TT * 1150 / (TAU - GT));
  const K = {deep: curve([[0, 0], [120, 16], [350, 58], [700, 170], [1200, 420], [1900, 1400], [2500, 2250], [2800, DP]]), /* 快到的时候喉咙口朝人张开，那圈光才来得及擦着屏幕四边过去 */ rt: curve([[40, 0], [300, 5], [700, 9], [1200, 15], [2200, 27], [3000, RT], [3500, 40], [3740, 120], [3900, 270]]), foc: curve([[0, F0], [900, F0], [1500, 870], [2300, 690], [2800, 540], [3300, 450], [3800, 410], [4100, 430], [4900, 603]]),
    /* 整页往里收多少 */ pull: curve([[0, 0], [600, .07], [1200, .17], [2000, .25], [3000, .28], [3900, .32]]), /* 页上的东西被吸走多大一圈 */ eat: curve([[150, 0], [700, 9], [1200, 21], [2000, 44], [2800, 72], [3400, 104], [3900, 165]])};

  const QS = [1, .8, .64, .5]; let qi = 0;

  /* ---------- 着色器 ---------- */
  const HD = 'precision highp float;', FULL = 'attribute vec2 a;varying vec2 v;void main(){v=a;gl_Position=vec4(a,0.,1.);}', DV = '#extension GL_OES_standard_derivatives : enable\n';
  /* uS 屏宽 屏高 中心x 中心y（从上往下）；uR 右 上 前三个方向；uF 焦距 */
  const PROJ = 'uniform vec4 uS;uniform vec3 uX,uY,uZ;uniform vec3 uE;uniform float uF;vec4 put(vec3 q){float z=dot(q,uZ);vec2 s=vec2(dot(q,uX),dot(q,uY))*uF;return vec4((s.x+(uS.z-uS.x*.5)*z)*2./uS.x,(s.y-(uS.w-uS.y*.5)*z)*2./uS.y,(z-3.)*1.0008,z);}';
  const SRC = {
    /* 天：远处的星和一点点封面颜色的光。uL 喉咙口的方向和它多大（正切）；uM 前半段 1，后半段 0 */
    sky: [FULL, DV + HD + `varying vec2 v;uniform vec4 uS;uniform vec3 uX,uY,uZ;uniform float uF;uniform sampler2D uT;uniform float uL,uA,uG;uniform vec3 uC;
float H(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);}
float tab(float x,float y){x=clamp(x,0.,.9995)*1023.;float i=floor(x);vec4 a=texture2D(uT,vec2((i+.5)/1024.,y)),b=texture2D(uT,vec2((i+1.5)/1024.,y));return mix(a.r+a.g/255.,b.r+b.g/255.,x-i)*8.;}
vec3 cube(vec3 d,out vec2 u){vec3 a=abs(d);if(a.z>=a.x&&a.z>=a.y){u=d.xy/a.z;return vec3(0.,0.,sign(d.z));}if(a.y>=a.x){u=d.xz/a.y;return vec3(0.,sign(d.y),0.);}u=d.yz/a.x;return vec3(sign(d.x),0.,0.);}
vec3 layer(vec3 d,float n,float th,float px,float s){vec2 u;vec3 f=cube(d,u);vec2 q=u*n,i=floor(q),g=fract(q)-.5;float h=H(vec3(i,dot(f,vec3(1.,2.,3.))*7.+s));if(h<th)return vec3(0.);vec2 j=vec2(H(vec3(i,s+3.)),H(vec3(i,s+5.)))-.5;float r=length(g-j*.6)/n,m=(h-th)/(1.-th);float w=max(px*.75,.0009+.0009*m*m);vec3 c=mix(vec3(1.,.93,.85),vec3(.82,.90,1.),fract(h*91.));return c*(exp(-r*r/(w*w))+.10*exp(-r/(w*4.)))*(.25+.75*m*m)*min(1.,.0011/w*1.3);}
void main(){vec2 s=vec2((v.x*.5+.5)*uS.x-uS.z,uS.w-(.5-v.y*.5)*uS.y)/uF;vec3 d=normalize(uX*s.x+uY*s.y+uZ);
/* 喉咙口里：离光环越近的光绕得越多，查表 */float ps=acos(clamp(-d.z,-1.,1.)),ex=0.,rg=0.;if(uL>0.&&d.z<0.){float t=length(d.xy)/max(-d.z,1e-4)/uL;ex=t<1.?tab(t,.25):-tab(1./t,.75);ex*=step(t,1.);}
vec2 az=d.xy/max(length(d.xy),1e-5);float b=ps+ex;vec3 e=vec3(az*sin(b),-cos(b));float px=1./uF/uG*(1.+min(6.,ex*1.5));
vec3 c=layer(e,9.,.55,px,1.)*1.5+layer(e,21.,.62,px,2.)*.9+layer(e,44.,.7,px,3.)*.5;
float n=sin(e.x*3.1+1.3*sin(e.y*2.7+.4))*sin(e.y*3.7+1.1*sin(e.z*3.3+2.));n=.5+.5*n;c+=mix(vec3(.30,.36,.46),uC,.45)*n*n*.12;gl_FragColor=vec4(c*uA*1.35,1.);}`],
    /* 壁 */
    wall: ['attribute vec2 aP;varying vec2 p;varying float vz;varying float vd;uniform vec4 uW;/* 多深 喉咙 */' + PROJ + `void main(){float r=aP.x,w=pow(r/${WA}.,${WP}),k=min(1.,uW.x/${DP}.);float z=-uW.x/(1.+w),R=sqrt(r*r+uW.y*uW.y);vec2 e=vec2(cos(aP.y),sin(aP.y));p=e*r;vz=z;vec3 q=vec3(e*R,z)-uE;vd=length(q);gl_Position=put(q);}`,
      DV + HD + `varying vec2 p;varying float vz;varying float vd;uniform sampler2D uP;uniform vec4 uW;uniform vec4 uS,uB;uniform vec4 uK;uniform vec3 uC;uniform float uBare,uPl;
/* uW 多深 喉咙 吸走多大 转了多少；uB 页的左 上 宽 高（以洞为原点）；uK 露出网的多少 一格里走多远 流过多少 每点几像素 */
float H(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
/* 一圈的丝，n 根，细到看不清就摊平 */float N(float a,float n,float fw){float x=(a+.5)*n,i=floor(x),g=x-i;g=g*g*(3.-2.*g);return mix(mix(H(vec2(i,n)),H(vec2(mod(i+1.,n),n)),g),.5,smoothstep(.3,1.,fw*n));}
void main(){float r=max(length(p),.02),w=pow(r/${WA}.,${WP}),dz=uW.x*${WP}*w/(r*(1.+w)*(1.+w))+.02;vec2 e=p/r;
float g=1./(1.+pow(r/84.,1.6)),t=uW.w*g,cs=cos(t),sn=sin(t);vec2 f=vec2(e.x*cs+e.y*sn,-e.x*sn+e.y*cs);
/* 倒着推：这一点的东西原来在页上哪里 */float A=uW.z*(1.+.13*(2.*f.x*f.y*.825+(f.x*f.x-f.y*f.y)*.565)+.08*(f.y*(3.-4.*f.y*f.y)*-.416+f.x*(4.*f.x*f.x-3.)*.909));float r0=pow(pow(r,1.8)+pow(A,1.8)+1e-3,.5556);float sl=pow(r/r0,.8);r0*=1.+uPl*(.75+.25*smoothstep(0.,300.,r));
vec2 q=f*r0,u=vec2(q.x-uB.x,uB.y+uB.w-q.y)/uB.zw;float bl=uK.y*sl*dz/(1.+dz*dz);
vec4 c=vec4(0.);float bi=clamp(log2(abs(bl)*2.6+.01),0.,2.);for(int i=0;i<4;i++){vec2 o=f*bl*(float(i)-1.5)*.62;c+=texture2D(uP,u+vec2(o.x,-o.y)/uB.zw,bi)*.25;}
vec2 fw=max(fwidth(q),.02),d=min(q-uB.xy,uB.xy+uB.zw-q);vec2 m2=clamp(d/fw+.5,0.,1.);float in_=mix(1.,m2.x*m2.y,step(.001,uK.x)),ed=min(d.x,d.y);
float dn=-vz/${DP}.,sh=uK.x,wo=smoothstep(.035,.17,dn)*sh,al=max(in_,wo),fr=(1.-in_)*smoothstep(${RM_}.,360.,r)*sh;if(al+fr<=.001)discard;
/* 页的边外面：边上那点颜色拖出去的尾巴 */vec3 col=c.rgb*(1.-uBare)*mix(.8*exp(min(ed,0.)/90.)*wo,1.,in_);
/* 越往里越褪成银白，封面最亮的颜色留着 */float l=dot(col,vec3(.3,.56,.14)),sil=smoothstep(.12,.85,dn);col=mix(col,vec3(.86,.92,1.02)*l,sil*.52);
/* 丝：越往里，画被拉得越长，越像一根根的线 */float a=atan(f.y,f.x)/6.2831853,af=length(fwidth(f))/6.2832;float th=N(a,61.,af)*.5+N(a,173.,af)*.5+N(a,420.,af)*.45;col*=mix(1.,.22+1.15*th,smoothstep(.95,.35,sl)*sh);
/* 光从口上照下来，越深越暗；朝光的一侧亮 */float lit=mix(1.,.30,smoothstep(.0,.55,dn));float side=.5+.5*dot(e,vec2(-.6,.8));col*=mix(1.,lit*(.72+.55*side),sh);
/* 网：环线和经线，环线跟着往里流 */float sg=(-vz+(540.-r))+uK.z;float ga=abs(fract(a*48.)-.5),aw=48.*length(fwidth(f))/6.2832+1e-4;float gs=abs(fract(sg/64.)-.5),sw=fwidth(sg/64.)+uK.y/64.*.5+1e-4;
float ln=smoothstep(.5-aw*1.4,.5,ga)*min(1.,.05/aw+.25)+smoothstep(.5-sw*1.5,.5,gs)*min(1.,.10/sw);col+=vec3(.72,.80,.92)*ln*sh*mix(.075,.55,uBare)*lit*(.5+side);
/* 壁上的碎光：一颗一颗，越快拉得越长 */vec2 k=vec2(floor((a+.5)*110.),0.);float hh=H(k+3.1),y=sg/150.+hh*17.;k.y=floor(y);float h2=H(k+.7),ln2=.10+uK.y/150.*.9,yy=abs(fract(y)-.5),xx=abs(fract((a+.5)*110.)-.5);/* 细得像一根头发，远近一样细 */float xf=fwidth(a),xw=clamp(110.*max(1.5/(6.2832*r),(xf<.5?xf:0.)*1.1),.02,.32);float gl=step(.62,h2)*smoothstep(ln2,ln2*.4,yy)*smoothstep(xw,xw*.25,xx);
col+=mix(vec3(.80,.88,1.),uC,.35*H(k+9.))*gl*sh*smoothstep(.006,.10,dn)*(.14+.5*h2*h2)*min(1.,.25/ln2);
col+=vec3(.028,.032,.042)*sh*lit*(.4+side);
/* 屏幕自己的边：一道细光 */float el=exp(-max(ed,0.)/max(1.1,fw.x+fw.y));col+=vec3(.62,.70,.82)*el*in_*.5*sh*(1.-uBare);
/* 喉咙口的光往上照 */float up=exp(-(uW.x+vz)/170.)*sh;col+=vec3(.80,.88,1.)*up*up*.35*(.35+gl+ln);
float m=max(col.r,max(col.g,col.b))+1e-4,z=m<.76?m:.76+.18*(1.-exp(-(m-.76)/.3));col*=mix(1.,z/m,sh);gl_FragColor=vec4(col*al+(vec3(.80,.88,1.)*gl*min(1.,.25/ln2)*.8+vec3(.72,.80,.92)*ln*.05)*fr*(1.-al),al);}`],
    /* 喉咙口那圈细光 */
    ring: ['attribute vec2 aP;varying float e;uniform vec4 uW;uniform vec2 uH;' + PROJ + 'void main(){e=aP.y;vec2 c=vec2(cos(aP.x),sin(aP.x));vec3 q=vec3(c*uW.y,-uW.x)-uE;float z=max(dot(q,uZ),1.);q.xy+=c*aP.y*uH.x*z/uF;gl_Position=put(q);}', HD + 'varying float e;uniform vec2 uH;void main(){float a=abs(e);gl_FragColor=vec4(vec3(.90,.95,1.)*(exp(-a*a*90.)*.95+exp(-a*7.)*.28*smoothstep(1.,.5,a))*uH.y,0.);}'],
    /* 近处的星：一颗一条短线，走得越快拉得越长 */
    star: ['attribute vec4 aP;attribute vec2 aC;varying vec2 q_;varying float b;varying vec3 c;uniform vec4 uQ;uniform vec3 uH;uniform float uGy;' + PROJ + `void main(){
/* uQ 镜头过了喉咙多远 一格走多远 亮度 每点几像素；uH 喉咙口在屏上的 x y 半径，0 是已经过去了 */float z=mod(aP.z-uQ.x,1500.),ab=z+uQ.x;vec3 h=vec3(aP.xy,-z),t=vec3(aP.xy,-z-uQ.y);vec4 A=put(h),B=put(t);float low=step(aP.y,0.)*uGy;vec2 a=A.xy/A.w*uS.xy*.5,e=B.xy/B.w*uS.xy*.5,n=a-e;float L=length(n);n=L>.01?n/L:vec2(1.,0.);float m=fract(aP.w),R=(.6+1.9*m*m*m)*(1.+26./(z+20.));vec2 o=vec2(-n.y,n.x)*aC.x*R;vec2 P=aC.y>0.?a+n*R+o:e-n*R+o;q_=aC;b=(.3+.7*m)*smoothstep(1500.,900.,z)*smoothstep(4.,30.,z)*uQ.z*(1.-low)*(3.2*R)/(3.2*R+L*.25)*step(0.,ab);if(uH.z>0.){vec2 w=vec2(a.x+uS.x*.5,uS.y*.5-a.y);b*=step(length(w-uH.xy),uH.z*.97)*.9;}c=mix(vec3(1.,.92,.84),vec3(.80,.89,1.),fract(aP.w*7.3));gl_Position=vec4(P*2./uS.xy,0.,z<4.?-1.:1.);}`, HD + 'varying vec2 q_;varying float b;varying vec3 c;void main(){float x=q_.x;gl_FragColor=vec4(c*exp(-x*x*3.2)*(.35+.65*smoothstep(-1.,1.,q_.y))*b,0.);}'],
    /* 灯：远的时候是一颗星，近了是一盏暖灯 */
    lamp: ['attribute vec2 a;varying vec2 v;uniform vec4 uD;void main(){v=a;gl_Position=vec4(uD.xy+a*uD.zw,0.,1.);}', HD + 'varying vec2 v;uniform vec4 uM;uniform float uN;void main(){float r=length(v),e=smoothstep(1.,.4,r);vec3 w=mix(vec3(.93,.96,1.),vec3(1.,.74,.46),uN);gl_FragColor=vec4((mix(w,vec3(1.),.5)*smoothstep(uM.x,uM.x*.45,r)+w*(exp(-r*r*60.)*.55+exp(-r*r*9.)*.16*e))*uM.a,0.);}'],
    /* 灯下那一束 */
    cone: ['attribute vec2 a;varying vec2 v;uniform vec4 uD;void main(){v=a;gl_Position=vec4(uD.xy+a*uD.zw,0.,1.);}', HD + 'varying vec2 v;uniform float uM;void main(){float y=.5-.5*v.y,w=.05+y*.72,x=abs(v.x)/w;gl_FragColor=vec4(vec3(1.,.74,.46)*exp(-x*x*2.2)*smoothstep(0.,.06,y)*smoothstep(1.,.55,y)*(.55/(.4+y*1.6))*uM,0.);}'],
    pic: ['attribute vec3 aP;attribute vec2 aU;varying vec2 v;uniform vec4 uF;uniform vec2 uE;uniform vec4 uO;void main(){v=aU;vec2 s=(aP.xy-vec2(0.,uE.x))*uF.xy;float z=aP.z+uE.y;s=vec2(s.x*uO.x-s.y*uO.y*uO.w,s.x*uO.y/uO.w+s.y*uO.x);gl_Position=vec4(s.x+z*uF.z,s.y+z*uF.w,0.,z);}', HD + 'varying vec2 v;uniform sampler2D uT;uniform float uM,uK;uniform vec3 uI;/* uK：离骰子的光远的上半身暗多少；uI：灯照的颜色 */void main(){vec4 c=texture2D(uT,v)*uM;c.rgb*=(1.-uK*smoothstep(.80,.45,v.y))*uI;gl_FragColor=c;}'],
    land: [FULL, '#extension GL_OES_standard_derivatives : enable\n' + HD + `varying vec2 v;uniform vec4 uF;uniform vec4 uP;uniform vec3 uBg,uInk,uLit;uniform vec4 uL;uniform vec2 uR;uniform float uT;
float H(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float grain(vec2 p,float s,float r,float den,float sp){vec2 q=p*s,i=floor(q),f=fract(q)-.5;vec2 j=vec2(H(i+1.7),H(i+9.2))-.5;float b=H(i+4.4);if(b>den)return 0.;vec2 a=fwidth(q);float ax=max(r,a.x*.8),ay=max(r,a.y*.8);vec2 g=(f-j*.7)/vec2(ax,ay);return exp(-dot(g,g)*1.6)*clamp(r*r/(ax*ay)*3.,0.,1.)*(.55+.45*sin(uT*sp+b*90.));}
void main(){float y=(uF.w-v.y)/uF.y;if(y<=.0005){gl_FragColor=vec4(0.);return;}float z=uP.y/y,x=(v.x-uF.z)/uF.x*z;vec2 p=vec2(x,uP.x+z),w=vec2(p.x,-mod(p.y,970.));
vec2 a=(p-uL.xy)/vec2(3.3,5.4),b=(p-uL.zw)/vec2(9.,11.);float pl=max(exp(-dot(a,a))*uP.z,exp(-dot(b,b))*.9);float D=clamp(pl*1.25+.16,0.,1.),s=grain(w,1.1,.075,.55*D,1.1)*.9+grain(w+3.3,2.3,.10,.75*D,.7)*.62+grain(w+7.1,4.7,.13,.9*D,.4)*.38;
float q=clamp(y*uF.y*uR.y/uR.x,0.,1.);q=q*q*(3.-2.*q);float a1=pl*.27,a2=clamp(s*(.5+pl*.75),0.,.95);vec3 c=uLit*a1*(1.-a2)+uInk*a2;float al=a1+(1.-a1)*a2;gl_FragColor=vec4(c,al)*q*uP.w;}`],
  };

  /* ---------- 光弯多少的表 ---------- */
  /* 横着是 b/b₀（环上是 1）。下半行：穿过喉咙口的光，沿弗拉姆漏斗一共绕过多少角：φ(b)=2∫ b dr /(r² √(1−b²/r²) √(1−rs/r))。上半行：从洞外擦过去的光，史瓦西偏转 α(b)=2∫ du/√(1/b²−u²+rs·u³)−π，b₀=3√3/2·rs。角度除以 8 存成 16 位 */
  const lens = () => { const N = 1024, o = new Uint8Array(N * 2 * 4), put = (i, j, v) => { const q = clamp(v / 8, 0, .9999) * 255, a = Math.floor(q); o[(j * N + i) * 4] = a; o[(j * N + i) * 4 + 1] = Math.round((q - a) * 255); o[(j * N + i) * 4 + 3] = 255; };
    for (let i = 0; i < N; i++) { const x = Math.min(i / (N - 1), .9992); let s = 0; const M = 160; /* r=1/(1−y²)，把喉咙口那一端的奇点消掉 */ for (let k = 0; k < M; k++) { const y = (k + .5) / M, u = 1 - y * y; s += x * 2 / Math.sqrt(1 - x * x * u * u) / M; } put(i, 0, 2 * s - 2 * x);   /* 减去没有漏斗时本来就有的那一份 */
      if (i) { const b = 1.5 * Math.sqrt(3) / x; /* 近日点：1/b²=u²−u³ */ let lo = 0, hi = 2 / 3; for (let k = 0; k < 40; k++) { const m = (lo + hi) / 2; m * m - m * m * m < 1 / b / b ? lo = m : hi = m; } const u0 = lo; let t = 0; for (let k = 0; k < M; k++) { const a = (k + .5) / M * Math.PI / 2, u = u0 * Math.sin(a), f = 1 / b / b - u * u + u * u * u; t += u0 * Math.cos(a) / Math.sqrt(Math.max(f, 1e-9)) * Math.PI / 2 / M; } put(i, 1, 2 * t - Math.PI); } }
    return {o, w: N, h: 2}; };

  /* ---------- 贴图 ---------- */
  /* 票夹这一页，照真的画：背景和两边的卡从票夹那块画布上取，票用它自己那张平放的图，字按样式表里的位置写 */
  async function page(T, w, W, H) { const {ticket: tk, start: st} = FIN.hand(), S = 2048, c = h('canvas', {width: S, height: S}), x = c.getContext('2d'); x.setTransform(S / W, 0, 0, S / H, 0, 0); x.fillStyle = '#050505'; x.fillRect(0, 0, W, H); x.imageSmoothingQuality = 'high'; x.drawImage(w.deck.gl.canvas, 0, 0, W, H);
    const face = await MORPH.face(T, tk.w, tk.h, 3, false, w); x.save(); x.beginPath(); x.roundRect(tk.x, tk.y, tk.w, tk.h, tk.r); x.clip(); x.drawImage(face, tk.x, tk.y, tk.w, tk.h); x.restore();
    const ui = getComputedStyle(ph()).getPropertyValue('--ui') || 'sans-serif'; x.textBaseline = 'middle'; x.fillStyle = '#fff'; x.font = '700 23px ' + ui; x.fillText('票夹', 16, 118); x.beginPath(); x.roundRect(st.x, st.y, 239, 54, 27); x.fill(); x.fillStyle = '#111'; x.font = '700 16px ' + ui; if ('letterSpacing' in x) x.letterSpacing = '1.92px'; x.textAlign = 'center'; x.fillText(w.go.textContent, st.x + 119.5, st.y + 28.5); return c; }
  /* 封面的颜色：取最有颜色的那些点，提到能当光用的亮度 */
  const tone = im => { if (!im) return [.7, .8, 1]; const c = h('canvas', {width: 24, height: 36}), x = c.getContext('2d', {willReadFrequently: true}); x.drawImage(im, 0, 0, 24, 36); const d = x.getImageData(0, 0, 24, 36).data, s = [0, 0, 0]; for (let i = 0; i < d.length; i += 4) { const a = Math.max(d[i], d[i + 1], d[i + 2]), b = Math.min(d[i], d[i + 1], d[i + 2]), k = (a - b) / 255 + .02; for (let j = 0; j < 3; j++) s[j] += d[i + j] * k; } const m = Math.max(...s); return s.map(v => v / m * .95); };
  /* 第一屏那两颗骰子：借掷骰组自己的 DIE 画一次，烤成图。同一份代码、同一个镜头，所以落点上一模一样 */
  function dice(W, H) { const T3 = window.THREE; if (!T3 || typeof DIE === 'undefined') return null; let R = null; const f = 603 * Math.max(.72, H / 844), HZ = 200 + (H - 350) * .1, Y = v => 200 + (H - 350) * v, dist = y => 9.6 * f / Math.max(8, y - HZ), sc = new T3.Scene(), N = 512, out = h('canvas', {width: N * 4, height: N * 2}), g = out.getContext('2d'), rm = matchMedia('(prefers-reduced-motion: reduce)');
    try { const cv = h('canvas'); R = new T3.WebGLRenderer({canvas: cv, antialias: true, alpha: true, preserveDrawingBuffer: true}); R.setClearColor(0, 0); R.setPixelRatio(1); R.setSize(N * 2, N * 2, false); const cam = new T3.PerspectiveCamera(2 * Math.atan(H / 2 / f) * 57.2958, W / H, .5, 900); cam.position.set(0, 9.6, 0); cam.lookAt(0, 9.6, -1);
      const V = (x, y, z) => new T3.Vector3(x, y, z); let toy = null; const X = {T3, V, C: c => new T3.Color(c), G: {t: 1, sh: '#010101'}, sc, W: () => W, H: () => H, f: () => f, Y, hz: () => HZ, ct: [0, 0], yaw: () => 0, ahead: (d, x) => [x || 0, -d], fw: () => [0, -1], rt: () => [1, 0], still: () => true, add(m) { sc.add(m); return m; }, del(m) { sc.remove(m); }, proj: () => ({x: 0, y: 0}), get toy() { return toy; }, spawn() { const m = new T3.Mesh(new T3.BufferGeometry(), new T3.MeshBasicMaterial()); sc.add(m); toy = {m, sh: new T3.Object3D(), v: V(0, 0, 0), w: V(0, 0, 0)}; }};
      const PF = dist(Y(.40)), Rd = PF - 5, D = dist(Y(.93)), need = (typeof RUN !== 'undefined' && RUN.R() || {}).need || 11, me = DIE.make(X, {D, luck: 0}), it = DIE.rest(X, {n: need, d: Rd, x: W * Rd / f * .25, scale: 1.34}), list = [[it, Rd, W * .75, 2.05 * 1.34], [me, D, W / 2, 2.05]]; for (let i = 0; i < 90; i++) { it.body.kick(.4); it.body.tick(.03); me.body.tick(.03); }
      const box = list.map(([o, d, x, r], i) => { list.forEach(([q]) => { q.body.m.visible = q.body.gr.visible = q === o; }); const y = HZ + (9.6 - r * .78) * f / d, w = r * f / d * 5.2; const b = {d, x: x - w / 2, y: y - w / 2, w, h: w}; cam.setViewOffset(W, H, b.x, b.y + H / 2 - HZ, w, w); cam.updateMatrixWorld(); R.render(sc, cam); g.drawImage(cv, i * N * 2, 0, N * 2, N * 2); /* 边上收干净，不留方框 */ g.save(); g.globalCompositeOperation = 'destination-in'; g.beginPath(); g.rect(i * N * 2, 0, N * 2, N * 2); g.clip(); const q = g.createRadialGradient(i * N * 2 + N, N, N * .7, i * N * 2 + N, N, N * .98); q.addColorStop(0, '#000'); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(i * N * 2, 0, N * 2, N * 2); g.restore(); return b; });
      it.free(); me.free(); return {cv: out, box}; } catch (e) { console.warn('hole-b 骰子', e); return null; } finally { if (R) { R.dispose(); R.forceContextLoss && R.forceContextLoss(); } } }


  /* ---------- 准备：重活都在这儿 ---------- */
  let kit = null; const img = s => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = s; });
  async function prep(T) { const cv = h('canvas', {'aria-hidden': 'true'}), D0 = clamp(window.devicePixelRatio || 1, 1.5, 2), W = ph().offsetWidth, H = ph().offsetHeight; cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none'; cv.width = Math.round(W * D0 * QS[qi]); cv.height = Math.round(H * D0 * QS[qi]);
    const gl = cv.getContext('webgl', {alpha: true, premultipliedAlpha: true, antialias: true, depth: true, powerPreference: 'high-performance'}); if (!gl) throw Error('没有 WebGL'); gl.getExtension('OES_standard_derivatives'); const an = gl.getExtension('EXT_texture_filter_anisotropic');
    const P = {}; for (const k in SRC) { const p = gl.createProgram(), so = SRC[k].map((s, i) => { const o = gl.createShader(i ? gl.FRAGMENT_SHADER : gl.VERTEX_SHADER); gl.shaderSource(o, i || /^precision/.test(s) ? s : HD + s); gl.compileShader(o); gl.attachShader(p, o); return o; }); gl.linkProgram(p); P[k] = {p, so}; }
    for (const k in P) { const {p, so} = P[k]; if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error('hole-b ' + k + ' ' + so.map(o => gl.getShaderInfoLog(o)).join(' ') + gl.getProgramInfoLog(p)); const u = {}, a = {}; let n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); while (n--) { const i = gl.getActiveUniform(p, n); u[i.name] = gl.getUniformLocation(p, i.name); } n = gl.getProgramParameter(p, gl.ACTIVE_ATTRIBUTES); while (n--) { const i = gl.getActiveAttrib(p, n); a[i.name] = gl.getAttribLocation(p, i.name); } P[k] = {p, u, a}; }
    const tex = (src, o = {}) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, o.pre ? 1 : 0); if (o.w) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, o.w, o.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, src); else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); const f = o.near ? gl.NEAREST : gl.LINEAR; gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, f); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, o.mip ? gl.LINEAR_MIPMAP_LINEAR : f); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); if (o.mip) { gl.generateMipmap(gl.TEXTURE_2D); an && gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(2, gl.getParameter(an.MAX_TEXTURE_MAX_ANISOTROPY_EXT))); } return t; }, buf = a => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, a, gl.STATIC_DRAW); return b; };
    /* 漏斗的面片：一圈 96 份，从喉咙口到页外面 54 圈，里面密外面疏。约一万个三角 */
    const NA = 96, NR = 54, RM = RM_, wl = []; for (let j = 0; j < NR; j++) { const r = k => RM * Math.pow(k / NR, 2.1); for (let i = 0; i <= NA; i++) { const a = i / NA * TAU; if (!i && j) wl.push(r(j), a); wl.push(r(j), a, r(j + 1), a); if (i === NA) wl.push(r(j + 1), a); } }
    const rg = []; for (let i = 0; i <= 128; i++) rg.push(i / 128 * TAU, -1, i / 128 * TAU, 1);
    const st = [], r = rng(77); for (let i = 0; i < 620; i++) { const a = r() * TAU, R = 10 + 420 * Math.sqrt(r()), q = [Math.cos(a) * R, Math.sin(a) * R, r() * 1500, r()]; for (const c of [[-1, -1], [1, -1], [-1, 1], [-1, 1], [1, -1], [1, 1]]) st.push(...q, ...c); }
    const co = tone(await img(T.cover)), dc = dice(W, H), petc = h('canvas', {width: 560, height: 560}), ln = lens(); await FIN.petReady(['talk']);
    return {cv, gl, P, tex, W, H, D0, F: 603 * Math.max(.72, H / 844), tone: co, petc, dice: dc && dc.box, T: {lens: tex(ln.o, {w: ln.w, h: ln.h, near: 1}), dice: dc && tex(dc.cv, {pre: 1}), pet: tex(petc, {pre: 1})}, B: {quad: buf(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1])), wall: buf(new Float32Array(wl)), ring: buf(new Float32Array(rg)), star: buf(new Float32Array(st)), dyn: gl.createBuffer()}, nw: wl.length / 2, nr: rg.length / 2, ns: st.length / 6, key: T.id + T.cover + W + 'x' + H}; }

  const ME = DREAM.of['hole-b'] = {ms: MS, land: LAND, hold: HOLD, CUT, /* 看稿用：bare 只留格线和星，mute 只走时间不画 */ bare: false, mute: false,
    /* 三条曲线，给 转速.jpg 用：洞每秒转多少度、镜头每秒往里走多少点、走过多少 */
    spin: t => (t < TT ? W0 * Math.exp(KW * t / 1000) : W0 * Math.exp(KW * TT / 1000) * Math.pow(1 - clamp((t - TT) / 1150, 0, 1), GT * GP / TT * 1150 / (TAU - GT) - 1)) / RD, speed: t => t < TT ? V0 * Math.exp(KS * t / 1000) : (zz(t) - zz(t + 1)) * 1000 * 39 * Math.exp(zz(t)),
    /* 屏幕左右两条边的正中被拽进去多少，0 到 1；1 是整条边已经进了喉咙 */ edge: t => { const q = 195 / (1 + K.pull(t) * .91), a = K.eat(t); return t >= TT || q <= a ? 1 : 1 - Math.pow(Math.pow(q, 1.8) - Math.pow(a, 1.8), .5556) / 195; },
    prep(T) { const p = kit = prep(T); p.catch(() => {}); return p; },
    async build(root, T, c, w) { const W = c.W, H = c.H; let K_ = null; try { K_ = await kit; } catch (e) { console.error(e); } if (!K_ || K_.key !== T.id + T.cover + W + 'x' + H || K_.gl.isContextLost()) K_ = await prep(T); kit = null;
      const Q0 = K_, {gl, P, B, F, D0} = Q0, tk = c.hand.ticket, css = n => getComputedStyle(root).getPropertyValue(n).trim(), rgb = s => { const m = /^#(..)(..)(..)$/.exec(s); return m ? m.slice(1).map(v => parseInt(v, 16) / 255) : (s.match(/[\d.]+/g) || [8, 8, 8]).slice(0, 3).map(v => v / 255); };
      const BG = rgb(css('--bg')), INK = rgb(css('--ink')), ACC = rgb(css('--acc')), LIT = INK.map((v, i) => (v + ACC[i]) / 2), HZ = 200 + (H - 350) * .1, CX = tk.x + tk.w / 2, CY = tk.y + tk.h / 2, PF = 9.6 * F / (200 + (H - 350) * .4 - HZ), PX = -W * PF / F * .1, GS = F / 603 /* 小屏：漏斗按屏高等比缩，镜头的走法不变 */, DIE_ = 9.6 * F / (200 + (H - 350) * .93 - HZ), HL = 36;
      const pc = await page(T, w, W, H), pg = Q0.tex(pc, {pre: 1, mip: 1}); root.append(Q0.cv); root.classList.add('hob-ui'); w.around = () => {};
      let far = 0, lastS = 0, landed = null; const rootZ = getComputedStyle(root).zIndex;
      /* 倒着退回来以后，公用层会重搭一遍票夹：拿这一页盖着，搭好了再揭；手一碰就揭 */
      const stay = () => { const c2 = h('canvas', {width: W * D0, height: H * D0, 'aria-hidden': 'true'}); c2.getContext('2d').drawImage(pc, 0, 0, c2.width, c2.height); c2.style.cssText = `position:absolute;inset:0;width:100%;height:100%;pointer-events:none;transition:opacity .26s;z-index:${rootZ}`; const o = ph(); o.insertBefore(c2, o.querySelector('.sb')); const off = () => { removeEventListener('pointerdown', off, true); c2.style.opacity = 0; setTimeout(() => { c2.remove(); c2.width = c2.height = 1; }, 280); }; addEventListener('pointerdown', off, true); setTimeout(off, 2800); };
      const mo = new MutationObserver(() => { if (!root.isConnected) { mo.disconnect(); if (far > 12 && lastS < 20 && landed == null) stay(); const x = gl.getExtension('WEBGL_lose_context'); x && x.loseContext(); Q0.cv.width = Q0.cv.height = 1; } }); mo.observe(root.parentNode || ph(), {childList: true});
      const use = k => { gl.useProgram(P[k].p); return P[k].u; }, bind = (p, b, st, L) => { gl.bindBuffer(gl.ARRAY_BUFFER, b); for (let i = 0; i < 4; i++) gl.disableVertexAttribArray(i); let o = 0; L.forEach(([n, k]) => { const a = P[p].a[n]; if (a != null) { gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, k, gl.FLOAT, false, st * 4, o * 4); } o += k; }); }, tx = (u, t, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(u, i); }, full = k => { bind(k, B.quad, 2, [['a', 2]]); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); };
      const Q = new Float32Array(20), quad = (x0, y0, z, x1, y1, u0 = 0, v0 = 0, u1 = 1, v1 = 1) => { [[x0, y0, u0, v1], [x1, y0, u1, v1], [x0, y1, u0, v0], [x1, y1, u1, v0]].forEach((p, i) => { Q[i * 5] = p[0]; Q[i * 5 + 1] = p[1]; Q[i * 5 + 2] = z; Q[i * 5 + 3] = p[2]; Q[i * 5 + 4] = p[3]; }); gl.bindBuffer(gl.ARRAY_BUFFER, B.dyn); gl.bufferData(gl.ARRAY_BUFFER, Q, gl.DYNAMIC_DRAW); bind('pic', B.dyn, 5, [['aP', 3], ['aU', 2]]); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); };
      const over = () => gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA), add = () => gl.blendFunc(gl.ONE, gl.ONE);

      /* 这一刻镜头在哪、朝哪 */
      const cam = s => { const g = gam(s), cg = Math.cos(g), sg = Math.sin(g), rz = (x, y, z) => [x * cg - y * sg, x * sg + y * cg, z], after = s >= TT, D = PF * (Math.exp(zz(s)) - 1), DM = PF * (Math.exp(Z0) - 1), [a, z, p] = after ? [0, -DP - (DM - D), 0] : way(gone(s)), sp = Math.sin(p * RD), cp = Math.cos(p * RD); return {g, E: rz(0, -a, z), X: rz(1, 0, 0), Y: rz(0, cp, sp), Z: rz(0, sp, -cp), F: K.foc(s) * GS, /* 离落地多远；过了喉咙多远 */ d: after ? D : DM + DP + z, in_: after ? DM - D : -(z + DP), v: ME.speed(s)}; };
      const eye = (u, k, vy) => { gl.uniform4f(u.uS, W, H, CX + (W / 2 - CX), vy); gl.uniform3f(u.uX, ...k.X); gl.uniform3f(u.uY, ...k.Y); gl.uniform3f(u.uZ, ...k.Z); u.uE && gl.uniform3f(u.uE, ...k.E); gl.uniform1f(u.uF, k.F); };
      const sky = (k, vy, a, L) => { const u = use('sky'); eye(u, k, vy); tx(u.uT, Q0.T.lens, 0); gl.uniform1f(u.uL, L); gl.uniform1f(u.uA, a); gl.uniform1f(u.uG, D0); gl.uniform3f(u.uC, ...Q0.tone); full('sky'); };
      const stars = (k, vy, a, hole, gy) => { const u = use('star'); eye(u, k, vy); gl.uniform4f(u.uQ, k.in_, Math.max(.5, k.v / 42), a * 1.5, D0); gl.uniform3f(u.uH, ...hole); gl.uniform1f(u.uGy, gy); bind('star', B.star, 6, [['aP', 4], ['aC', 2]]); add(); gl.drawArrays(gl.TRIANGLES, 0, Q0.ns); over(); };
      const lamp = (x, y, R, core, a, warm) => { const u = use('lamp'); gl.uniform4f(u.uD, x / W * 2 - 1, 1 - y / H * 2, R * 2 / W, R * 2 / H); gl.uniform4f(u.uM, core / R, 0, 0, a); gl.uniform1f(u.uN, warm); add(); full('lamp'); over(); };
      const START = () => { gl.enable(gl.BLEND); over(); gl.depthMask(true); gl.clearColor(0, 0, 0, 1); gl.clearDepth(1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.disable(gl.DEPTH_TEST); };
      /* 灯多大多亮，只由离它多远决定，前后两半是同一个数 */
      const lampAt = (d, a) => { const n = F / (PF + d); return {R: 16 + 78 * n, core: 1.3 + 1.3 * n, a, warm: sm(1300, 500, d)}; };

      /* 地上一点在屏上哪里，跟着镜头一起滚 */ const at_ = (k, vy, hh, x, y) => { const n = k.F / (PF + k.d), X = x * n, Y = (hh - y) * n, c = Math.cos(k.g), q = Math.sin(k.g); return [W / 2 + X * c - Y * q, vy + X * q + Y * c]; };
      /* 只剩星和灯的那一刻：前半最后几格和后半头几格都走这里，所以交接那格是同一张 */
      const open_ = (k, vy, x, y) => { sky(k, vy, .95, 0); k.E = [0, 0, 0]; stars(k, vy, 1, [0, 0, 0], 0); const l = lampAt(k.d, 1); lamp(x, y, l.R, l.core, l.a, l.warm); };
      /* 前半段 */
      function fall(s) { const k = cam(s), bare = ME.bare ? 1 : 0, D = K.deep(s), rt = K.rt(s), sh = sm(0, 520, s), vy = CY; START(); if (s >= TT) return open_(k, vy, ...at_(k, vy, HL, PX, HL));
        /* 喉咙口在屏上的位置和大小 */ const q = [-k.E[0], -k.E[1], -D - k.E[2]], dt = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], qz = dt(q, k.Z), hx = W / 2 + k.F * dt(q, k.X) / qz, hy = vy - k.F * dt(q, k.Y) / qz, near = Math.max(1e-3, D + k.E[2]), hr = k.F * rt / Math.max(qz, .5);
        /* 人已经在漏斗里面，四面都是壁：星空只画洞口那一块 */ const inn = k.E[2] < -330 && qz > 0 && !bare; if (inn) { const z = Q0.cv.width / W, r = hr + 8; gl.enable(gl.SCISSOR_TEST); gl.scissor(Math.floor((hx - r) * z), Math.floor((H - hy - r) * z), Math.ceil(r * 2 * z), Math.ceil(r * 2 * z)); }
        sky(k, vy, sm(100, 900, s) * .95, rt / near); if (qz > 0 && rt > 1) { stars(k, vy, sm(2600, 3500, s), [hx, hy, hr], 0); const l = lampAt(k.d, sm(500, 1500, s)); lamp(hx, hy, Math.min(l.R, hr * 1.5), Math.min(l.core, hr * .17), l.a * mix(.35, 1, sm(5, 24, hr)), l.warm); }
        gl.disable(gl.SCISSOR_TEST);
        { gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); const u = use('wall'); eye(u, k, vy); tx(u.uP, pg, 0); gl.uniform4f(u.uW, D, rt, bare ? K.eat(s) * .3 : K.eat(s), turned(s)); gl.uniform4f(u.uB, -CX / GS, -(H - CY) / GS, W / GS, H / GS); gl.uniform4f(u.uK, sh, k.v / 60 * .7, K.eat(s) * 1.6 + K.pull(s) * 420, D0); gl.uniform3f(u.uC, ...Q0.tone); gl.uniform1f(u.uBare, bare); gl.uniform1f(u.uPl, K.pull(s)); bind('wall', B.wall, 2, [['aP', 2]]); gl.drawArrays(gl.TRIANGLE_STRIP, 0, Q0.nw); }
        if (qz > 1 && rt > .5) { const u = use('ring'); eye(u, k, vy); gl.uniform4f(u.uW, D, rt, 0, 0); gl.uniform2f(u.uH, 7 + 16 * sm(20, 300, hr), sm(200, 900, s) * mix(.55, 1, sm(3, 30, hr))); gl.depthFunc(gl.LEQUAL); gl.depthMask(false); bind('ring', B.ring, 2, [['aP', 2]]); add(); gl.drawArrays(gl.TRIANGLE_STRIP, 0, Q0.nr); over(); } gl.disable(gl.DEPTH_TEST); }

      /* 后半段 */
      const TP = 46000 / 15, wave = s => { const o = mix(q1, Math.round(q1 / TP) * TP, sm(0, 1100, q2)); let f = Math.floor(Math.abs(LS + 860 - s - o) * .015) % 46; if (f > 23) f = 46 - f; return f; };
      let last = null, at0 = 0, vib = 0, waiting = false, q1 = 0, q2 = 0; const TW = 260;
      function arrive(s, n, raw) { const k = cam(s); if (q1) { const m = 1 - .3 * (1 - Math.exp(-q1 / 3500)) * sm(CUT, HO, s) * sm(LS + 400, HO, s); k.d = PF * (Math.exp(zz(s) * m) - 1); } const d = k.d, x0 = sm(0, 520, d), hh = mix(9.6, HL, x0), vy = mix(HZ, CY, x0), f = k.F, near = sm(480, 40, d), fade = sm(330, 30, d); START(); if (d > 1105) return open_(k, vy, ...at_(k, vy, hh, PX, HL));
        if (fade < 1) sky(k, vy, .95 * (1 - fade), 0); 
        const uF = [2 * f / W, 2 * f / H, 0, 1 - 2 * vy / H], g = k.g, ro = [Math.cos(g), -Math.sin(g)], n1 = f / (PF + d);
        if (Math.abs(g - TAU) < .02) { const u = use('land'); gl.uniform4f(u.uF, ...uF); gl.uniform4f(u.uP, -d, hh, near, fade * sm(.02, 0, Math.abs(g - TAU))); gl.uniform4f(u.uL, 0, DIE_ + 1.6, PX, PF + 3); gl.uniform3f(u.uBg, ...BG); gl.uniform3f(u.uInk, ...INK); gl.uniform3f(u.uLit, ...LIT); gl.uniform2f(u.uR, 170, H / 2); gl.uniform1f(u.uT, n / 1000); full('land'); }
        k.E = [0, 0, 0]; stars(k, vy, 1 - sm(420, 40, d), [0, 0, 0], sm(600, 200, d));
        const at = (x, y) => at_(k, vy, hh, x, y);
        const p0 = (DICE.cur && DICE.cur.g && DICE.cur.g.pu || 186 * PF / F) / 330 /* 多高直接问掷骰那屏 */, who = sm(1100, 420, d);
        { const l = lampAt(d, 1), [x, y] = at(PX, HL), off = sm(1, 9, d); lamp(x, y, l.R, l.core, l.a * off, l.warm); const hC = HL * n1, u = use('cone'); if (Math.abs(g - TAU) < .5) { gl.uniform4f(u.uD, x / W * 2 - 1, 1 - (y + hC / 2) / H * 2, hC * .9 * 2 / W, hC / H); gl.uniform1f(u.uM, .34 * sm(900, 300, d) * sm(6, 90, d)); add(); full('cone'); over(); } }
        /* 底下换成真的第一屏以后，用真的那只这一刻的样子 */if (landed != null && !Q0.act) Q0.act = [...PET.actors].filter(o => o.cv && o.cv.width === Q0.petc.width).pop(); let real = landed != null && Q0.act && Q0.act.cv; if (real && !Q0.ok) { try { Q0.ok = real.getContext('2d').getImageData(280, 346, 1, 1).data[3] > 0; } catch (e) {} } if (!Q0.ok || !Q0.act || Q0.act.state !== 'talk') real = null; if (!real) { const f = wave(raw); if (Q0.petc._f !== f) { Q0.petc._f = f; const x = Q0.petc.getContext('2d'); x.clearRect(0, 0, 560, 560); PET.blit(x, PET.sheet('talk'), f); } }
        if (who <= 0) return; const u = use('pic'); gl.uniform4f(u.uF, ...uF); gl.uniform2f(u.uE, hh, d); gl.uniform4f(u.uO, ro[0], ro[1], 0, W / H * (H / W) * 1 * (2 * f / W) / (2 * f / H) * 1); gl.uniform1f(u.uM, who); gl.uniform1f(u.uK, .25); gl.uniform3f(u.uI, 1, 1, 1); tx(u.uT, Q0.T.pet, 0); if (real || Q0.pf !== Q0.petc._f) { Q0.pf = real ? 0 : Q0.petc._f; gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, real || Q0.petc); }
        const pw = p0 * 560, ft = p0 * 64; quad(PX - pw / 2, -ft, PF, PX + pw / 2, pw - ft); gl.uniform1f(u.uK, 0); if (Q0.dice) Q0.dice.forEach((b, i) => { tx(u.uT, Q0.T.dice, 0); const x = v => (v - W / 2) * b.d / F, y = v => 9.6 - (v - HZ) * b.d / F; quad(x(b.x), y(b.y + b.h), b.d, x(b.x + b.w), y(b.y), i / 2, 0, (i + 1) / 2, 1); }); }
      /* 交接那一格，画成一张单独的画布交出去：half 0 是前半最后一格，1 是后半第一格 */
      ME.cut = (half = 0) => { gl.viewport(0, 0, Q0.cv.width, Q0.cv.height); half ? arrive(CUT, 0, CUT) : fall(CUT); const o = h('canvas', {width: Q0.cv.width, height: Q0.cv.height}); o.getContext('2d').drawImage(Q0.cv, 0, 0); return o; };
      /* 慢手机：只降清晰度，不降帧。录像时钟下永远最清楚 */ let pt = 0, av = 0, cnt = 0; const slow_ = t => { const d = t - pt; pt = t; if (FIN.clk != null || d > 200 || ++cnt < 4) return; av = av * .8 + d * .2; if (av > 19.5 && cnt > 9 && qi < QS.length - 1) { const q = QS[++qi]; Q0.cv.width = Math.round(W * D0 * q); Q0.cv.height = Math.round(H * D0 * q); gl.viewport(0, 0, Q0.cv.width, Q0.cv.height); cnt = 0; av = 0; } };
      return {/* 最多等 8 秒；还没来就倒着退回票夹 */wait() { waiting = true; if (q1 > 8000 && FIN.run && FIN.run.back) FIN.run.back(); }, frame(u, n) { const dt = last == null ? 16 : clamp(n - last, 0, 60); last = n; let s = u * MS;
        /* 等骰子：先滑着慢下来，再一直慢慢往前飘；等到了再顺着加回去 */ if (waiting) q1 += dt; else if (q1) q2 += dt; waiting = false; const off = TW * (Math.exp(-q2 / TW) - Math.exp(-q1 / TW));
        /* 换底那一刻公用层会把 u 停住；这里的时间不停 */ if (u >= LAND - 1e-4) { if (landed == null) landed = 0; landed += dt; at0 = Math.max(at0, LS + landed); s = at0; }
        for (const [q, v] of [[1200, 10], [2550, [16, 40, 24]], [TT, 45], [TOUCH, 18]]) if (vib < q && s >= q) c.vib(v); vib = Math.max(vib, s); far = Math.max(far, s); lastS = s; gl.viewport(0, 0, Q0.cv.width, Q0.cv.height); root.classList.toggle('hob-ui', s < TOUCH); Q0.cv.style.opacity = landed == null ? 1 : 1 - sm(FADE, SWAP, s);
        /* 第 0 格什么都不画，看见的就是真票夹；停稳了画布让开，露出来的是真的第一屏 */
        if (s < 12 || s >= SWAP && landed != null) { gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); return; }
        if (ME.mute) return; slow_(performance.now()); s < CUT ? fall(s) : arrive(s + off * sm(CUT, HO, s), n, s); }}; }};
  /* 网址加 ?hole=b 就用这一版 */
  if (new URLSearchParams(location.search).get('hole') === 'b') { const g = DREAM.get; DREAM.get = look => look === 'stardust' && !['fly', 'c'].includes(DREAM.pick) ? ME : g(look); }
}
