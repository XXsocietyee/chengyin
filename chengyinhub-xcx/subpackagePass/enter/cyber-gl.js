'use strict'
/* 进场 · 城市：着色器和前后两半共用的那几笔。着色器照搬网页 in-cyber.js（f261f5df）。
   和网页不一样、但画出来一样的：① 楼先画、天和地后画，被楼挡住的地不用算；② 眼睛走过去的楼整段不画；③ 门没开满时只画门缝里那一块；
   ④ 远处的地不算掷骰那一层石板（本来就乘 0）；⑤ 票夹的底色从真页面取，不写死。 */
const { clamp, sm, rng } = require('./cyber-math.js')
const TT = {open: 440, rise: 880, step: 210, stand: 640, door: 2250, pass: 2070, back: 2460, stride: 2900, rest: 4274, melt: [4294, 4444]};
const LV = [207, 241, 242].map(v => v / 255); /* 尽头那盏灯的颜色 */
const HD = '#extension GL_OES_standard_derivatives:enable\nprecision highp float;\n', HASH = 'float H(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}float N(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(H(i),H(i+vec2(1,0)),f.x),mix(H(i+vec2(0,1)),H(i+vec2(1,1)),f.x),f.y);}\n';
const CAM = 'uniform vec3 uE;uniform vec4 uP;vec4 pj(vec3 w){vec3 q=w-uE;return vec4(q.x*uP.x,q.z*uP.y+uP.z*q.y,q.y*1.0006-.06,q.y);}\n';
/* 天和雾：街尽头那团光 uG.x 多亮、uG.y 多大；夜色 uG.z；uN 到 1 就是掷骰那一屏的底色 */
const AIR = 'uniform vec3 uBg,uLt;uniform vec4 uG;uniform float uN,uFo;vec3 sky(vec3 d){float e=max(d.z,0.),x=d.x;vec3 c=mix(vec3(.070,.135,.170),vec3(.018,.034,.060),smoothstep(0.,.55,e));c=mix(c,vec3(.010,.016,.032),smoothstep(.4,1.,e))*uG.z;float r=length(vec2(x*1.15,(d.z-.03)*.62))/uG.y;c+=mix(uLt,vec3(1.),.35)*(1.-exp(-uG.x*(exp(-r*r*7.)*3.4+exp(-r*3.)*.34)));float sk=.010+.055*H(vec2(floor(x*31.+.5),3.))+.022*H(vec2(floor(x*83.),7.));c*=mix(.55,1.,smoothstep(sk-.003,sk+.003,d.z));return mix(c,uBg,uN);}vec3 air(vec3 c,vec3 v){float d=length(v);return mix(sky(v/d),c,exp(-max(d-uG.w,0.)*uFo));}\n';
const BV = 'uniform vec4 uB[5];uniform float uMi;';
const S = {
  sky: ['attribute vec2 a0;varying vec2 v;void main(){v=a0;gl_Position=vec4(a0,.9999,1.);}', HD + 'varying vec2 v;uniform vec4 uP;' + HASH + AIR + 'void main(){gl_FragColor=vec4(sky(normalize(vec3(v.x/uP.x,1.,(v.y-uP.z)/uP.y))),1.);}'],
  /* 楼：每一面都是真的面。a0 世界里的位置，a1 朝向和属于哪一组，a2 贴图坐标、哪种料、底色，a3 建的时候算好的灯光和暗角。只有尽头三栋会转 */
  bld: ['attribute vec3 a0;attribute vec4 a1;attribute vec4 a2;attribute vec4 a3;varying vec3 w,nn,s,ti;varying vec4 li;varying vec2 k;' + CAM + BV + 'void main(){vec4 b=uB[int(a1.w+.5)];if(a1.w>1.5){float c=cos(b.z),q=sin(b.z);vec3 o=vec3(0.,c,-q),u=vec3(0.,q,c);w=vec3(b.x+a0.x,b.y,0.)+o*a0.y*mix(.01,1.,pow(max(c,0.),5.))+u*a0.z;nn=vec3(a1.x,0.,0.)+o*a1.y+u*a1.z;}else{w=a0;nn=a1.xyz;}s=a2.xyz;ti=vec3(floor(a2.w/1024.),floor(mod(a2.w,1024.)/32.),mod(a2.w,32.))/31.;li=a3;k=vec2(b.w,a1.w);w.z*=uMi;gl_Position=pj(w);/* 倒影那张只有 16 位深度，近处让开一点 */if(uMi<0.)gl_Position.z=gl_Position.w*1.0151-3.0227;}',
    HD + 'varying vec3 w,nn,s,ti;varying vec4 li;varying vec2 k;uniform vec3 uE;uniform float uMi,uCut;uniform sampler2D uT;' + HASH + AIR + `
void main(){if(uMi*w.z<-.002||w.y<uCut)discard;vec3 v=w-uE;float d=length(v);vec3 dv=v/d,n=normalize(nn),c;vec4 t=texture2D(uT,s.xy);float a=1.,ty=floor(s.z+.5),on=k.x,z=abs(w.z),fk=exp(-max(d-uG.w,0.)*uFo);
if(ty>3.5){/* 霓虹：红的一路是灯管，绿的一路是管子边上的一圈光 */gl_FragColor=vec4((li.rgb*t.g*.55+mix(li.rgb,vec3(1.),.55)*t.r*1.15)*on*fk,min(t.r+t.b*.5,1.)*fk)*(1.-uN);return;}
if(ty>1.5&&ty<2.5){/* 玻璃：越斜越亮，照出街尽头的天 */float f=.05+.55*pow(1.-abs(dot(dv,n)),3.);gl_FragColor=vec4(sky(reflect(dv,n))*f*fk,(.10+f*.45)*fk)*(1.-uN);return;}
if(ty>.5&&ty<1.5){c=t.rgb*li.rgb*on+t.rgb*.03*uG.z;}
else{if(ty>2.5){a=t.a;if(a<.03)discard;t.rgb/=a;}
/* 墙：水渍从上往下拖，墙脚返潮 */float g=N(vec2((w.x+w.y)*.9,z*.33)+k.y*7.),h=N(vec2((w.x-w.y)*3.7,z*.55+3.));vec3 m=t.rgb*ti*2.*(.62+.52*g)*(1.-.30*smoothstep(.52,.80,h));m*=mix(.62,1.,smoothstep(.0,.9,z+.5*h));
float e=pow(1.-abs(dot(dv,n)),3.),gz=clamp(n.y*.8+.12*(1.-abs(n.y)),0.,1.);vec3 L=vec3(.150,.205,.245)*uG.z*(.75+.25*n.z)+uLt*uG.x*(gz*2.2+e*.55)*(.35+.65*exp(-max(8.-z,0.)*.05));
c=m*(L*li.a+li.rgb*on);c+=sky(reflect(dv,n))*e*.10*li.a*(.4+.6*h)*uG.z;c=c/(1.+.28*max(c.r,max(c.g,c.b)));}
if(k.y>1.5)c*=z<3.05?.4:1.;gl_FragColor=vec4(mix(sky(dv),c,fk)*a,a)*(1.-uN);}`],
  /* 地：湿石板，和掷骰那一屏同一块（stage.js 里城市那段，经飞行第四版带过来）。街上多一层：尽头的光照出来的水面、招牌拉长的倒影 */
  gnd: ['attribute vec2 a0;varying vec3 w;' + CAM + 'uniform float uY0;void main(){w=vec3(a0.x*120.,mix(uY0,uE.y+400.,a0.y*.5+.5),0.);gl_Position=pj(w);}', HD + 'uniform vec4 uP;uniform vec2 uSc;uniform vec3 uE,ac,ac2,ink,lit,dc;uniform vec2 p1,p2;uniform vec4 uD1,uD2,uS[10];uniform vec3 uSk[10];uniform float neon,wet,pool,uDa,uF0,uSt,uLn;varying vec3 w;float uSx;' + HASH + AIR + `
vec4 A;void over(vec3 c,float a){a=clamp(a,0.,1.);A=vec4(mix(A.rgb*A.a,c,a),a+A.a*(1.-a));if(A.a>.0001)A.rgb/=A.a;}
float ln(float x,float wd){float f=abs(fract(x-.5)-.5),q=fwidth(x);return (1.-smoothstep(wd,wd+q*1.3,f))*clamp(wd*2.6/max(q,.0001),0.,1.);}
vec3 tile(vec2 s){A=vec4(0.);vec2 p=vec2(s.x,-130.-s.y);float z=s.y,sx=uSx;vec2 q1=(p-p1-vec2(0.,-1.6))/vec2(3.3,5.4),q2=(p-p2-vec2(0.,-3.))/vec2(9.,11.);float g1=exp(-dot(q1,q1)),g2=exp(-dot(q2,q2)),pl=max(g1,g2*.9);
float r=floor(p.y/3.1);vec2 q=vec2(p.x/4.6+mod(r,2.)*.5,p.y/3.1);float h=H(vec2(floor(q.x),r));float jx=ln(q.x,.011),jy=ln(q.y,.016),j=max(jx,jy);over(vec3(0.),(.06+.20*h)*.7);over(ink,.018*h);over(ink,(ln(q.x+.018,.008)+ln(q.y+.03,.010))*.07*(1.-j));over(vec3(0.),j*.55);
float dist=N(p*1.7)*.05+h*.02;float s1=N(vec2((sx+dist)*15.+3.,1.)),s2=N(vec2((sx+dist)*11.+31.,4.));float br=.35+.65*N(vec2(p.x*.7,p.y*.9)),fa=smoothstep(16.,60.,z);over(ac,neon*pow(s1,5.)*1.7*br*fa*(1.-j*.6)*(.25+.75*wet));over(ac2,neon*pow(s2,5.)*1.7*br*fa*(1.-j*.6)*(.25+.75*wet));over(lit,pl*pool);over(dc,min(1.,g1*1.25)*uDa);
float m=z<.5?1.:clamp(uF0*9.6/z/170.,0.,1.);m=m*m*(3.-2.*m);vec3 o=mix(uBg,A.rgb,A.a*m);for(int i=0;i<2;i++){vec4 q=i==0?uD1:uD2;float r=length(p-q.xy)/q.z;if(r<4.){float sh=max(.8*(exp(-r*r/.62)*.75+exp(-r*r/1.5)*.35),exp(-pow(r/.80,5.))),l=.75/pow(.5625+r*r,1.5)*.66*smoothstep(4.,1.6,r)*(.25+.75*smoothstep(.45,1.15,r))*q.w;o=o*(1.-clamp(sh,0.,1.))+vec3(.004,.004,.008)*sh+vec3(.498,.902,1.)*l;}}return o;}
void main(){vec2 nd=gl_FragCoord.xy/uSc*2.-1.;uSx=nd.x/uP.x;vec3 v=w-uE;float d=length(v);vec2 s=w.xy*6.;vec3 b=vec3(0.);if(uSt<.999||s.y>-91.)b=tile(s);/* 再远的地方这一层乘的是 0，不算 */float al=1.;
if(uSt>.001){vec2 pp=vec2(s.x,-130.-s.y);float r=floor(pp.y/3.1);vec2 q=vec2(pp.x/4.6+mod(r,2.)*.5,pp.y/3.1);float h=H(vec2(floor(q.x),r)),j=max(ln(q.x,.011),ln(q.y,.016)),pd=smoothstep(.40,.60,N(w.xy*.62+4.)*.62+N(w.xy*2.3)*.38),fr=pow(1.-clamp(-v.z/d,0.,1.),3.);
/* 每块砖微微不平，水面映出来的东西一块一块错开 */vec2 tl=(vec2(h,H(vec2(r,floor(q.x)+3.)))-.5)*.045*(1.-.75*pd)+(vec2(N(w.xy*vec2(9.,5.)),N(w.xy*vec2(8.,6.)+7.))-.5)*.05;vec3 rd=normalize(vec3(v.x/d+tl.x,v.y/d,abs(v.z)/d+tl.y+.012));
vec3 sk=sky(rd);vec3 c=vec3(.028,.036,.044)*uG.z*(.5+1.*h)*(.6+.8*N(w.xy*5.));/* 尽头的光在水面上拖下来 */float pa=exp(-pow(abs(v.x/d+tl.x*1.4)/(.085*uG.y+.05*N(vec2(w.y*3.,w.x*2.))),2.))*(.30+.70*N(vec2(w.x*7.,w.y*3.1)))*smoothstep(.0,.35,fr);c+=sk*(.10+.62*fr)*(.55+.45*pd)+uLt*uG.x*pa*(.34+.30*pd);
for(int i=0;i<10;i++){if(float(i)>=uLn)break;vec4 L=uS[i];vec2 a=normalize(v.xy),t=L.xy-uE.xy;float D=length(t),x=a.x*t.y/D-a.y*t.x/D+tl.x*.5;float dd=length(v.xy),t0=D*uE.z/(uE.z+L.z),k=log(dd/t0)/.62;/* 拖下来那条光很窄，出了它就不算那几层噪声 */if(abs(x)<.17&&dd<=D*1.02){float wd=.030+.035*N(vec2(w.y*2.7,float(i)*7.));c+=uSk[i]*L.w*exp(-x*x/(wd*wd))*exp(-k*k*(k>0.?2.6:.9))*(.25+.75*N(vec2(w.x*9.,w.y*4.3)))*(.45+.75*pd)*step(dd,D*1.02)*smoothstep(0.,4.,t.y);}vec2 u=w.xy-L.xy;c+=uSk[i]*L.w*(.05+.11*h)/(.5+dot(u,u)*.55);}
c*=1.-.62*j;vec3 e=c;float fo=exp(-max(d-uG.w,0.)*uFo);e=mix(sky(v/d),e,fo);al=mix(1.,1.-(.34+.30*pd)*(1.-j*.5)*fo,uSt);b=mix(b,e+b*.25*step(0.,s.y+90.),uSt);}
gl_FragColor=vec4(b*al,al);}`],
  /* 雨：细线，只有背着光才看得见 */
  rai: ['attribute vec4 a0;attribute vec2 a1;varying float k,q;' + CAM + 'uniform float uT,uY0,uW,uSl;uniform vec2 uPx;void main(){vec3 p=vec3((a0.x-.5)*9.,fract(a0.y-uE.y/22.)*22.+uE.y,fract(a0.z-uT*(.95+.5*a0.w))*10.5-.4);float d=p.y-uE.y;p.z+=a1.y*(.30+.34*a0.w);p.y+=a1.y*uSl;d=p.y-uE.y;p.x+=a1.y*.02;vec4 c=pj(p);float px=max(1.,.0035*uPx.y/max(d,.1));c.x+=a1.x*px*uPx.x*c.w;gl_Position=p.y<uY0||d<.45?vec4(2.,2.,2.,1.):c;q=a1.y;k=smoothstep(.45,1.1,d)*smoothstep(22.,14.,d)*(.4+.6*a0.w)*uW;}', 'precision mediump float;varying float k,q;uniform vec3 uLt;void main(){gl_FragColor=vec4(uLt*k*q*(1.-q)*4.*.42,0.);}'],
  /* 光晕：灯和招牌在湿空气里的一团 */
  glo: ['attribute vec2 a0;varying vec2 v;' + CAM + 'uniform vec4 uO;uniform vec2 uR;void main(){v=a0;gl_Position=pj(uO.xyz+vec3(a0.x*uR.x,0.,a0.y*uR.y));}', 'precision mediump float;varying vec2 v;uniform vec3 uC;void main(){float r=dot(v,v),a=exp(-r*4.6)-.01;gl_FragColor=vec4(uC*max(a,0.),0.);}'],
  /* 灯照下来的一柱湿空气 */
  con: ['attribute vec2 a0;varying vec2 v;' + CAM + 'uniform vec4 uO;uniform vec2 uR;void main(){v=vec2(a0.x*uR.y,a0.y*.5+.5);gl_Position=pj(vec3(uO.x+v.x,uO.y,uO.z*v.y));}', 'precision highp float;varying vec2 v;uniform vec3 uC;uniform vec2 uR;void main(){float x=v.x/mix(uR.y,uR.x,v.y),a=max(1.-x*x,0.);gl_FragColor=vec4(uC*a*(.10+.90*v.y*v.y),0.);}'],
  pic: ['attribute vec2 a0;varying vec2 v;varying vec3 w;' + CAM + 'uniform vec4 uO,uC;uniform vec2 uR;void main(){vec2 q=vec2(a0.x*.5+.5,a0.y*.5+.5);v=uC.xy+vec2(q.x,1.-q.y)*uC.zw;w=uO.xyz+vec3(a0.x*.5*uR.x,0.,q.y*uR.y);w.z*=uO.w;gl_Position=pj(w);}', HD + 'varying vec2 v;varying vec3 w;uniform sampler2D uT;uniform vec4 uC,uM;uniform vec3 uE;uniform float uOn;' + HASH + AIR + 'void main(){vec2 q=(v-uC.xy)/uC.zw;vec4 c;if(uM.x>1.5){float h=((1.-q.y)*560.-26.)/508.;if(h<0.)discard;h=min(h,1.);c=texture2D(uT,vec2(v.x+sin(h*46.+uM.w*1.7)*.01029*h*uC.z,v.y),h*2.);c*=uM.y*pow(1.-h,1.5)*smoothstep(0.,.05,q.x)*smoothstep(1.,.95,q.x);}else c=texture2D(uT,v);vec3 z=w-uE;float d=length(z);c.rgb=mix(sky(z/d)*c.a,c.rgb,mix(1.,exp(-max(d-uG.w,0.)*uFo*.2),uM.z));gl_FragColor=c*uOn;}'],
  /* 两颗骰子的灯照在阿蓬毛上：和掷骰那一屏 die.js 的 dye 同一套算法、同一组数，位置单位也用它的（一米六格） */
  dye: ['attribute vec2 a0;varying vec2 u;varying vec3 w;' + CAM + 'uniform vec4 uO;uniform vec2 uR;void main(){vec2 q=a0*.5+.5;u=q;vec3 p=uO.xyz+vec3(a0.x*.5*uR.x,0.,q.y*uR.y);w=p*6.;gl_Position=pj(p);}', `precision highp float;varying vec2 u;varying vec3 w;uniform sampler2D uT;uniform vec3 p1,p2,c1,c2;uniform vec3 uKk;uniform float uOn;
vec4 T(vec2 q){return texture2D(uT,vec2(q.x,1.-q.y));}float lu(vec2 q){vec4 t=T(q);return dot(t.rgb,vec3(.3,.59,.11))*t.a;}
vec3 lamp(vec3 P,vec3 c,float k,vec3 n,vec3 tx,float l,float ed,float R){vec3 v=P-w,d=vec3(v.x,v.z,-v.y);float r=length(d);d/=max(r,.01);float wr=clamp((dot(n,d)+.18)/1.18,0.,1.),at=1./(1.+pow(r/R,3.4))*exp(-max(0.,w.z-P.z-1.2)/2.3),side=max(0.,dot(normalize(n.xy+1e-4),normalize(d.xy+1e-4)))*ed;return c*k*at*(wr*wr*(tx*.95+vec3(l)*.75+.05)+side*(.45+l)*1.1);}
void main(){vec4 t=T(u);if(t.a<.12)discard;vec2 e=vec2(.00446,.00454),b=vec2(.0386,.0390);float l=lu(u);vec2 g=vec2(lu(u+vec2(e.x,0.))-lu(u-vec2(e.x,0.)),lu(u+vec2(0.,e.y))-lu(u-vec2(0.,e.y))),a=vec2(T(u+vec2(b.x,0.)).a-T(u-vec2(b.x,0.)).a,T(u+vec2(0.,b.y)).a-T(u-vec2(0.,b.y)).a);
vec3 n=normalize(vec3(-a*1.05-g*2.6,.62));float ed=clamp(length(a),0.,1.);vec3 o1=lamp(p1,c1,uKk.x,n,t.rgb,l,ed,9.5),o=o1+lamp(p2,c2,uKk.y,n,t.rgb,l,ed,4.4);o*=.45+smoothstep(.05,.6,l);o=.78*(1.-exp(-o*.95));float om=max(o.r,max(o.g,o.b)),hue=clamp((length(c1-vec3(1.,.48,.16))-.05)*3.6,0.,1.)*smoothstep(0.,.55,max(o1.r,max(o1.g,o1.b)));gl_FragColor=vec4(o*t.a,clamp(uKk.z*(1.-clamp(om*1.6,0.,1.))+.50*hue,0.,.8)*t.a)*uOn;}`],
  /* 票夹页：一张能被推皱的底，上面贴着标题、按钮、两张卡。坐标是屏幕像素，中心在屏幕正中，y 朝下 */
  pag: ['attribute vec2 a0;varying vec2 q,uv;varying vec3 P;' + CAM + 'uniform vec4 uQ,uK,uF;uniform vec3 uO;uniform vec2 uTi;uniform float uLf;/* uK 票：半宽、上、下、圆角；uF：推开多少、一米几个像素、眼高、门的位置 */' + `
void main(){vec2 p=uQ.xy+(a0*.5+.5)*uQ.zw;uv=a0*.5+.5;q=p;float dy=max(max(uK.y-p.y,p.y-uK.z),0.),fy=exp(-dy*dy/9000.),s=uF.x*fy,ax=abs(p.x),sg=p.x<0.?-1.:1.,h=0.;const float L=330.;float e=ax-uK.x;if(uLf<.5){if(e>0.){float c=(L-s)/L,u=e/L*7.+.35*sin(p.y*.011+sg)+.12*sin(p.y*.031);ax=uK.x+s+e*c;h=abs(fract(u)-.5)*2.;h=(1.-h)*L/14.*sqrt(max(1.-c*c,0.))*min(1.,e/12.);}else{float k=ax/uK.x;ax+=s*k*k*k;h=0.;}}
P=vec3(sg*ax,p.y,h+uO.z);if(uLf>.5)P=vec3(p+uO.xy,uO.z+abs(uTi.x)*(.5+.5*a0.x*sign(uTi.x))+uTi.y*(.5-.5*a0.y));gl_Position=pj(vec3((P.x)/uF.y,uF.w-P.z/uF.y,uF.z-P.y/uF.y));}`, HD + 'varying vec2 q,uv;varying vec3 P;uniform vec4 uK,uM,uQ;uniform vec3 uLt,uO;uniform vec4 uW;uniform vec2 uHf;uniform sampler2D uT;' + HASH + `/* uW：缝半宽、光多强、页面自己还剩多亮、门洞开没开；uM.x 0 底 1 贴着的东西 2 影子 */
void main(){if(uW.x>.0&&abs(P.x)<uW.x&&P.y>uK.y&&P.y<uK.z)discard;vec2 c=vec2(clamp(P.x,-uW.x,uW.x),clamp(P.y,uK.y+8.,uK.z-8.)),dl=P.xy-c;float r=length(dl);vec2 ld=dl/max(r,.01);vec3 n=normalize(cross(dFdx(P),dFdy(P)));if(n.z<0.)n=-n;
const float hL=46.;vec3 L=normalize(vec3(-ld*r,hL));float la=max(dot(n,L),0.),fl_=max(dot(n,L),0.),I=uW.y*(uM.x<.5?la:fl_)*110./(r+70.);
if(uM.x<.5){vec3 c0=texture2D(uT,q/(2.*uHf)+.5).rgb;/* 小程序的票夹底是糊开的封面，不是网页的近黑：和贴着的东西一起背着光暗下去 */c0*=mix(1.,uW.z,min(1.,uW.y));gl_FragColor=vec4(c0+uLt*vec3(.80,.95,1.)*I*.105+(H(gl_FragCoord.xy)-.5)/255.,1.);return;}
if(uM.x>1.5){/* 影子朝背光那边拖 */float a=0.;for(int i=0;i<10;i++){float t=(float(i)+.5+.8*(H(q)-.5))/10.;vec2 z=(P.xy-uO.xy-ld*t*uM.y-uQ.xy-uM.zw)/(uQ.zw-2.*uM.zw);if(z.x>0.&&z.x<1.&&z.y>0.&&z.y<1.)a=max(a,texture2D(uT,z).a*(1.-t*.85));}gl_FragColor=vec4(0.,0.,0.,a*.92*min(1.,uW.y));return;}
vec4 t=texture2D(uT,uv);if(t.a<.004)discard;vec2 z=1./uQ.zw;float a1=texture2D(uT,uv+ld*2.2*z).a,a0=texture2D(uT,uv-ld*2.2*z).a,rim=(t.a-a0),bk=(t.a-a1);float k=min(1.,uW.y);vec3 col=t.rgb*mix(1.,min(uW.z+I*uM.y,1.12),k)+uLt*t.a*max(rim,0.)*k*uM.z*(120./(r+60.));col*=1.-.75*max(bk,0.)*k*min(1.,uM.z*1.3);gl_FragColor=vec4(col,t.a);}`],
  /* 门扇、门框的厚度 */
  lef: ['attribute vec3 a0;attribute vec4 a1;varying vec3 P;varying vec4 k;' + CAM + 'uniform vec4 uF;void main(){P=a0;k=a1;P.x+=uF.x*a1.w;gl_Position=pj(vec3(P.x/uF.y,uF.w-P.z/uF.y,uF.z-P.y/uF.y));}', HD + 'varying vec3 P;varying vec4 k;uniform vec4 uK,uW;uniform vec3 uLt;uniform sampler2D uT;uniform float uAa;' + HASH + `
void main(){vec2 uv=k.xy;if(k.z>3.5){float q=min(abs(P.y-uK.y),abs(P.y-uK.z));gl_FragColor=vec4(vec3(.018,.024,.028)+uLt*.10*exp(-q/40.),1.);return;}if(k.z>1.5&&abs(P.x)>uW.x+.5)discard;float in_=abs(uv.x-.5)*2.*uK.x;vec3 c=texture2D(uT,uv).rgb;float I=min(1.2,uW.y);
if(k.z<.5){vec2 p=vec2((uv.x-.5)*2.*uK.x,(uv.y-.5)*(uK.z-uK.y)),b=abs(p)-vec2(uK.x,(uK.z-uK.y)*.5)+uK.w;float d=length(max(b,0.))+min(max(b.x,b.y),0.)-uK.w,a=clamp(.5-d*uAa,0.,1.);
/* 背着光：正面暗下去，只有靠缝的一条被照亮 */vec3 o=c*mix(1.,.26+.62*exp(-in_/14.)+.42*exp(-in_/70.),min(1.,uW.y*.9));o+=uLt*uW.w*(1.-smoothstep(.5,1.6,in_))*.5;gl_FragColor=vec4(o*a,a);return;}
/* 厚度：封面的颜色一直透到边上，压着一层层的纸，被门里的光照亮 */float dp=clamp(-P.z/k.x,0.,1.);if(k.z<1.5){vec3 e=texture2D(uT,vec2(.5+sign(k.w)*.004,min(uv.y,.74))).rgb;float ly=.82+.18*sin(dp*46.);float lm=.30+.95*dp;gl_FragColor=vec4((mix(e,vec3(dot(e,vec3(.33))),.15)*1.05+.05)*uLt*(.9+.1*sin(dp*31.+N(P.yz*vec2(.2,3.))*2.))*lm*1.25+uLt*(smoothstep(.07,.0,dp)*.7+smoothstep(.93,1.,dp)*.35),1.);}
else{float ly=.8+.2*sin(dp*40.);gl_FragColor=vec4(vec3(.02,.026,.03)+uLt*(.05+.30*dp*dp+.55*smoothstep(.92,1.,dp)+.6*smoothstep(.06,0.,dp)*step(2.5,k.z))*(.85+.15*N(P.xz*vec2(.08,1.))),1.);}}`],
  /* 低清的倒影贴回来用 */
  cpy: ['attribute vec2 a0;varying vec2 v;void main(){v=a0*.5+.5;gl_Position=vec4(a0,.9998,1.);}', 'precision highp float;varying vec2 v;uniform sampler2D uT;uniform vec3 uE;uniform vec4 uP;' + HASH + `/* 每块石板歪一点，水面再抖一点，映出来的灯就断成一截一截；离脚下越近拖得越长 */
void main(){float q=(v.y*2.-1.-uP.z)/uP.y;if(q>-.004)discard;float y=uE.z/-q;vec2 g=vec2((v.x*2.-1.)/uP.x*y+uE.x,uE.y+y),p=vec2(g.x*6.,-130.-g.y*6.);float r=floor(p.y/3.1),h=H(vec2(floor(p.x/4.6+mod(r,2.)*.5),r));float a=min(1.,7./y)*smoothstep(1.5,7.,y+1.);vec2 o=vec2(N(g*vec2(7.,5.))-.5+(h-.5)*.5,(N(g*vec2(4.,16.))-.5)*2.2+(h-.5)*1.6)*vec2(.011,.012)*a;float s=.012*min(1.,7./y);vec4 c=texture2D(uT,v+o)*.34;c+=texture2D(uT,v+o+vec2(0.,s))*.24;c+=texture2D(uT,v+o-vec2(0.,s))*.24;c+=texture2D(uT,v+o+vec2(0.,s*2.4))*.18;gl_FragColor=c;}`],
  /* 最上面一层：缝里漏出来的光 */
  flo: ['attribute vec2 a0;varying vec2 v;void main(){v=a0;gl_Position=vec4(a0,0.,1.);}', HD + 'varying vec2 v;uniform vec3 uLt;uniform vec4 uD;uniform float uZ;uniform vec2 uHf;' + HASH + `/* uD 门洞：半宽、上、下、光晕多强；uZ 缝里的光 */
void main(){vec2 p=v*uHf*vec2(1.,-1.);vec2 e=max(abs(vec2(p.x,p.y-(uD.y+uD.z)*.5))-vec2(uD.x,(uD.z-uD.y)*.5),0.);float r=length(e);vec3 c=uLt*uD.w*(.42*exp(-r/2.6)+.13*exp(-r/16.)+.055*exp(-r/110.));
if(r<=0.)c=c*uZ*.4+uLt*uZ;gl_FragColor=vec4(c+(H(gl_FragCoord.xy)-.5)/255.,0.);}`]
};
const AT = {sky: [2], gnd: [2], glo: [2], con: [2], pic: [2], flo: [2], cpy: [2], dye: [2], pag: [2], bld: [3, 4, 4, 4], rai: [4, 2], lef: [3, 4]};
const sum = a => a.reduce((s, q) => s + q, 0), G_RAIN = 520;
/* 从好到省，一档一档降，不升回去。ref 倒影按几分之一画，rain 雨留几成，lights 地上映几盏灯，size 整张画布缩到几成 */
const QUAL = [{ref: .5, rain: 1, lights: 10, size: 1}, {ref: .35, rain: .6, lights: 10, size: 1}, {ref: .25, rain: .35, lights: 4, size: 1}, {ref: .25, rain: .35, lights: 4, size: .72}];

/* 一块画布上的家当。全部切成小块做，tick 到点就让一帧 */
async function open(o, ks, M, mats, tick) {
  const gl = o.gl, W = o.w, HH = o.h, dpr = o.dpr, cv = {width: Math.round(W * dpr), height: Math.round(HH * dpr)}, G = {}, junk = [], K = {gl, G, cv, dpr, W, HH, dead: false};
  if (!gl.getExtension('OES_standard_derivatives')) throw Error('cyber: 没有 OES_standard_derivatives');
  const par = gl.getExtension('KHR_parallel_shader_compile');
  const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); return x; };
  for (const k of ks) { const p = gl.createProgram(), a = sh(gl.VERTEX_SHADER, S[k][0]), b = sh(gl.FRAGMENT_SHADER, S[k][1]); gl.attachShader(p, a); gl.attachShader(p, b); AT[k].forEach((n, i) => gl.bindAttribLocation(p, i, 'a' + i)); gl.linkProgram(p); gl.deleteShader(a); gl.deleteShader(b); G[k] = {p, u: {}}; await o.rest(); }
  const alive = () => { if (K.dead || gl.isContextLost && gl.isContextLost()) throw Error('cyber: 画布没了'); };
  for (const k of ks) {
    const g = G[k]; for (let i = 0; par && i < 120 && !gl.getProgramParameter(g.p, par.COMPLETION_STATUS_KHR); i++) await o.rest(); alive();
    if (!gl.getProgramParameter(g.p, gl.LINK_STATUS)) throw Error('cyber: ' + k + ' ' + gl.getProgramInfoLog(g.p));
    const n = gl.getProgramParameter(g.p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(g.p, i).name; g.u[a.replace('[0]', '')] = gl.getUniformLocation(g.p, a); } await o.rest(); alive();
  }
  const keep = (kind, x) => { junk.push([kind, x]); return x; };
  const buf = (a, t = gl.ARRAY_BUFFER) => { const b = keep('Buffer', gl.createBuffer()); gl.bindBuffer(t, b); gl.bufferData(t, a, gl.STATIC_DRAW); return b; };
  /* 大的分几口传 */
  const big = async (a, t) => { const b = keep('Buffer', gl.createBuffer()), n = 65536; gl.bindBuffer(t, b); gl.bufferData(t, a.byteLength, gl.STATIC_DRAW); for (let i = 0; i < a.length; i += n) { gl.bindBuffer(t, b); gl.bufferSubData(t, i * a.BYTES_PER_ELEMENT, a.subarray(i, i + n)); await tick(); alive(); } return b; };
  const full = buf(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1])); for (const k of ks) if (AT[k].length === 1) { G[k].b = full; G[k].n = 4; G[k].m = gl.TRIANGLE_STRIP; }
  const own = K.own = (k, a) => { if (!G[k]) return; G[k].b = buf(a); G[k].n = a.length / sum(AT[k]); G[k].m = gl.TRIANGLES; };
  G.bld.b = await big(M.V, gl.ARRAY_BUFFER); G.bld.i = await big(M.I, gl.ELEMENT_ARRAY_BUFFER);
  { const r = rng(9), a = []; for (let i = 0; i < G_RAIN; i++) { const q = [r(), r(), r(), r()]; for (const c of [[-1, 0], [1, 0], [1, 1], [-1, 0], [1, 1], [-1, 1]]) a.push(...q, ...c); } own('rai', new Float32Array(a)); await tick(); }
  if (G.pag) { const a = [], X = 56, Y = 30; for (let j = 0; j < Y; j++) for (let i = 0; i < X; i++) for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) a.push((i + u) / X * 2 - 1, (j + v) / Y * 2 - 1); own('pag', new Float32Array(a)); G.bit = {p: G.pag.p, u: G.pag.u, b: full, n: 4, m: gl.TRIANGLE_STRIP}; await tick(); }
  let cur = null; const stat = K.stat = {draws: 0, tris: 0};
  K.use = k => { const g = G[k]; if (cur === g) return g.u; cur = g; gl.useProgram(g.p); gl.bindBuffer(gl.ARRAY_BUFFER, g.b); g.i && gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, g.i); const a = AT[k === 'bit' ? 'pag' : k], st = sum(a) * 4; let q = 0; for (let i = 0; i < 4; i++) if (a[i]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, a[i], gl.FLOAT, false, st, q); q += a[i] * 4; } else gl.disableVertexAttribArray(i); return g.u; };
  K.tri = (m, a, n) => { gl.drawArrays(m, a, n); stat.draws++; stat.tris += m === gl.TRIANGLES ? n / 3 : n - 2; };
  K.run = k => K.tri(G[k].m, 0, G[k].n);
  /* 几段里眼睛还没走过去的，挨着的并成一笔 */
  K.part = (L, y) => { let a = -1, n = 0; const go = () => { if (n) { gl.drawElements(gl.TRIANGLES, n, gl.UNSIGNED_SHORT, a * 2); stat.draws++; stat.tris += n / 3; } }; for (const s of L) { if (s.y < y) continue; if (n && a + n === s.a) n += s.n; else { go(); a = s.a; n = s.n; } } go(); };
  K.wrap = (t, mip) => { gl.bindTexture(gl.TEXTURE_2D, t); for (const q of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, q, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); return t; };
  /* 一律走像素：离屏画布直接当贴图，微信里不是都认 */
  K.put = (t, w, hh, d, pre) => { gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, !pre); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, hh, 0, gl.RGBA, gl.UNSIGNED_BYTE, d); };
  K.tex = (w, hh, d, pre, mip) => { const t = K.wrap(keep('Texture', gl.createTexture()), mip); K.put(t, w, hh, d, pre); mip && gl.generateMipmap(gl.TEXTURE_2D); return t; };
  if (mats) {
    const n = mats.size, t = K.at = K.wrap(keep('Texture', gl.createTexture()), 1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, n * 4, n * 4, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); await tick(); alive();
    for (let i = 0; i < 16; i++) { gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texSubImage2D(gl.TEXTURE_2D, 0, i % 4 * n, (i >> 2) * n, n, n, gl.RGBA, gl.UNSIGNED_BYTE, mats.cells[i]); await tick(); alive(); }
    gl.bindTexture(gl.TEXTURE_2D, t); gl.generateMipmap(gl.TEXTURE_2D); const x = gl.getExtension('EXT_texture_filter_anisotropic'); x && gl.texParameterf(gl.TEXTURE_2D, x.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(n === 512 ? 8 : 2, gl.getParameter(x.MAX_TEXTURE_MAX_ANISOTROPY_EXT))); await tick(); alive();
  }
  /* 大图里的一格抄进 n 见方的一张，摆的位置、大小和 stuff.js 的 pet().cell 一样。图太大、不是一格格排的给 null */
  K.cells = async (b, n, tick) => {
    const im = b.img, m = gl.getParameter(gl.MAX_TEXTURE_SIZE), w = im.width / 8, h = b.h && b.w && b.w <= w * 1.01 ? b.h : w * 508 / 480; if (!(im.width > 0 && im.width <= m && im.height <= m && im.height >= h * 4 - 1) || w / h > .97) return null;
    const src = K.wrap(keep('Texture', gl.createTexture())); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im); await tick(); alive();
    const p = keep('Program', gl.createProgram()); for (const x of [sh(gl.VERTEX_SHADER, 'attribute vec2 a0;varying vec2 v;uniform vec4 uC;void main(){v=mix(uC.xy,uC.zw,a0*.5+.5);gl_Position=vec4(a0,0.,1.);}'), sh(gl.FRAGMENT_SHADER, 'precision highp float;varying vec2 v;uniform sampler2D uT;void main(){gl_FragColor=texture2D(uT,v);}')]) { gl.attachShader(p, x); gl.deleteShader(x); } gl.bindAttribLocation(p, 0, 'a0'); gl.linkProgram(p); await tick(); alive();
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error('cyber: 阿蓬 ' + gl.getProgramInfoLog(p)); const u = gl.getUniformLocation(p, 'uC'), f = keep('Framebuffer', gl.createFramebuffer()), k = n / (w * 7 / 6), a = Math.round(w * k), c = Math.round(h * k), W0 = im.width, H0 = im.height;
    return (t, i) => {
      const x = i % 8 * w, y = (i >> 3) * h; gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); gl.viewport(0, 0, n, n); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.clear(gl.COLOR_BUFFER_BIT); gl.viewport(Math.round((n - a) / 2), Math.round((n - c) / 2), a, c);
      cur = null; gl.useProgram(p); gl.bindBuffer(gl.ARRAY_BUFFER, full); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 8, 0); for (const q of [1, 2, 3]) gl.disableVertexAttribArray(q); gl.bindTexture(gl.TEXTURE_2D, src); gl.uniform4f(u, (x + .5) / W0, (y + .5) / H0, (x + w - .5) / W0, (y + h - .5) / H0); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, cv.width, cv.height); gl.enable(gl.BLEND); gl.enable(gl.DEPTH_TEST);
    };
  };
  let hf = null; K.half = k => { if (hf && hf.k === k) return hf; if (hf) { gl.deleteTexture(hf.t); gl.deleteFramebuffer(hf.f); gl.deleteRenderbuffer(hf.d); } const w = Math.round(cv.width * k), h = Math.round(cv.height * k), t = K.wrap(gl.createTexture()), f = gl.createFramebuffer(), d = gl.createRenderbuffer(); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); gl.bindRenderbuffer(gl.RENDERBUFFER, d); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d); gl.bindFramebuffer(gl.FRAMEBUFFER, null); return hf = {k, t, f, d, w, h}; };
  /* 整张画布缩小：画布的样式大小不变，只少画点 */
  K.size = k => { const w = Math.round(W * dpr * k), h = Math.round(HH * dpr * k); if (w === cv.width) return; cv.width = w; cv.height = h; K.dpr = dpr * k; if (gl.canvas) { gl.canvas.width = w; gl.canvas.height = h; } if (hf) hf.k = -1; gl.viewport(0, 0, w, h); };
  K.clear = () => { stat.draws = stat.tris = 0; gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); };
  K.off = () => { if (K.dead) return; K.dead = true; if (hf) { gl.deleteTexture(hf.t); gl.deleteFramebuffer(hf.f); gl.deleteRenderbuffer(hf.d); } junk.forEach(([k, x]) => gl['delete' + k](x)); ks.forEach(k => gl.deleteProgram(G[k].p)); };
  gl.enable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.viewport(0, 0, cv.width, cv.height); gl.clearColor(0, 0, 0, 0);
  /* 每样先画一笔：第一次画要现编，别留到动起来以后 */
  for (const k of ks) { K.use(k); gl.drawArrays(gl.TRIANGLES, 0, 3); await o.rest(); alive(); } K.clear(); return K;
}

/* 尽头三栋在第 t 毫秒：转到几度、窗亮没亮。先沉一下再起，立稳时过一点头再回来；两边的楼一直站着、亮着 */
const riseAt = (t, b) => { if (b.far == null) return 0; const q = clamp((t - TT.rise - b.far * TT.step) / TT.stand, 0, 1.5); if (q >= 1.5) return 0; if (q < 1) return (1 - (q < .45 ? 2.2 * q * q : 1 - Math.pow((1 - q) / .55, 2) * .5545)) * -1.56; return .045 * Math.sin((q - 1) / .5 * Math.PI) * (1 - (q - 1) / .5); };
const litAt = (t, b) => { if (b.far == null) return 1; const q = t - TT.rise - b.far * TT.step - TT.stand * .80; return q < 0 ? 0 : q < 50 ? .7 : q < 90 ? .2 : sm(90, 300, q) * .8 + .2; };
const BU = new Float32Array(20), SU = new Float32Array(40), SK = new Float32Array(30);
/* 前后两段画同一条街用的那几笔。c.hole 是门缝在屏幕上的框 [左, 下, 右, 上]（0 到 1），没有就是满屏 */
function town(K, M, c) {
  const { gl, use, run, cv } = K, { e, P, G, N, t, n, col, y0, st } = c, Q = QUAL[c.q || 0], set = k => { const z = use(k); z.uE && gl.uniform3f(z.uE, e[0], e[1], e[2]); z.uP && gl.uniform4f(z.uP, P[0], P[1], P[2], P[3]); z.uBg && gl.uniform3f(z.uBg, col.bg[0], col.bg[1], col.bg[2]); z.uLt && gl.uniform3f(z.uLt, LV[0], LV[1], LV[2]); z.uG && gl.uniform4f(z.uG, G[0], G[1], G[2], G[3]); z.uN && gl.uniform1f(z.uN, N); z.uFo && gl.uniform1f(z.uFo, c.fog); return z; }; K.set = set;
  const cut = (w, h, m) => { if (!c.hole) return; const a = Math.max(0, Math.floor((c.hole[0] - m) * w) - 2), b = Math.max(0, Math.floor((c.hole[1] - m) * h) - 2); gl.enable(gl.SCISSOR_TEST); gl.scissor(a, b, Math.max(0, Math.min(w, Math.ceil((c.hole[2] + m) * w) + 2) - a), Math.max(0, Math.min(h, Math.ceil((c.hole[3] + m) * h) + 2) - b)); };
  M.B.forEach((b, i) => { const o = i * 4; BU[o] = b.side; BU[o + 1] = b.hx; BU[o + 2] = riseAt(t, b); BU[o + 3] = litAt(t, b); });
  const seen = st > .001, solid = N <= 0; let z;
  const sky = () => { gl.depthMask(false); set('sky'); run('sky'); gl.depthMask(true); };
  const bld = m => { z = set('bld'); gl.uniform4fv(z.uB, BU); gl.uniform1f(z.uCut, y0); gl.uniform1f(z.uMi, m); gl.bindTexture(gl.TEXTURE_2D, K.at); };
  if (seen) { const F = K.half(Q.ref); gl.bindFramebuffer(gl.FRAMEBUFFER, F.f); gl.viewport(0, 0, F.w, F.h); cut(F.w, F.h, .05); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); bld(-1); K.part(M.solid, e[1]); K.part(M.glass, e[1]); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, cv.width, cv.height); }
  cut(cv.width, cv.height, 0);
  if (seen && solid) { bld(1); K.part(M.solid, e[1]); }
  sky();
  if (seen) { /* 倒影先画在一张小的上，再照着石板的高低抖着铺回来 */ set('cpy'); gl.bindTexture(gl.TEXTURE_2D, K.half(Q.ref).t); gl.depthMask(false); run('cpy'); gl.depthMask(true); }
  z = set('gnd'); gl.uniform1f(z.uY0, y0); gl.uniform2f(z.uSc, cv.width, cv.height); gl.uniform1f(z.uSt, st); gl.uniform1f(z.uLn, Q.lights); M.SG.forEach((s, i) => { SU[i * 4] = s.x; SU[i * 4 + 1] = s.y; SU[i * 4 + 2] = s.z; SU[i * 4 + 3] = s.I; SK[i * 3] = s.c[0]; SK[i * 3 + 1] = s.c[1]; SK[i * 3 + 2] = s.c[2]; }); gl.uniform4fv(z.uS, SU); gl.uniform3fv(z.uSk, SK); c.floor(z); run('gnd');
  if (seen) { bld(1); if (!solid) K.part(M.solid, e[1]); K.part(M.glass, e[1]); }
  gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false);
  if (seen) { const puff = (s, rx, rz, k) => { if (s.y < e[1] + .4 || s.y < y0) return; z = set('glo'); gl.uniform4f(z.uO, s.x, s.y - .1, s.z, 0); gl.uniform2f(z.uR, rx, rz); gl.uniform3f(z.uC, s.c[0] * k, s.c[1] * k, s.c[2] * k); run('glo'); }; M.SG.forEach(s => s.fl || puff(s, 1.5, 1.5, .20)); M.GL.forEach(s => puff(s, s.r, s.r, s.I)); }
  c.lamp && c.lamp(set); z = set('rai'); gl.uniform1f(z.uT, n / 1000 % 997); gl.uniform1f(z.uY0, y0); gl.uniform1f(z.uW, c.rain); gl.uniform1f(z.uSl, c.slant || 0); gl.uniform2f(z.uPx, 1 / cv.width, c.f * K.dpr); if (c.rain > .01) K.tri(gl.TRIANGLES, 0, Math.round(G_RAIN * Q.rain) * 6);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(true); gl.disable(gl.SCISSOR_TEST); return set;
}
module.exports = { open, town, TT, LV, QUAL };
