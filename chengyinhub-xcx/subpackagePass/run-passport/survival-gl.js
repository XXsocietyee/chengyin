// 末世那本的着色器：纸、帆布、铁皮各算一次存成贴图；书的每一片照提灯的光算。从网页 book-survival.js（85bab4f3）整段搬来，算法没有改。
// 去掉了结尾那张真实地图（没有街道数据），加上了手翻时纸投下来的影子
const { LIB, FALL } = require('./print-gl.js');
const BG = require('./survival-bg.js');

/* ---------- 只算一次的。p 是页宽的倍数，左上角是 (0, 0)，行从上往下 ---------- */
const NOISE = `precision highp float;uniform vec2 R,S;uniform float Z;uniform sampler2D M;
float H(vec2 p){p=fract(p*vec2(.1031,.1030)+Z);p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*7.13+p.y);}
float N(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(H(i),H(i+vec2(1.,0.)),f.x),mix(H(i+vec2(0.,1.)),H(i+1.),f.x),f.y);}
float F(vec2 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*N(p);p=mat2(1.6,1.2,-1.2,1.6)*p+3.7;a*=.5;}return s;}`;
const BURN = `float burn(vec2 p){vec2 q=p-vec2(1.,S.y*.5);return length(q*vec2(.60,1.))+(F(p*15.)-.5)*.030+(N(p*70.)-.5)*.006+(N(p*170.)-.5)*.003-.046;}`;
// 纸：再生黄纸。p.y 减去半高以后中缝是 0
/* 着色器里的注释（写在字符串里会跟着进包，搬出来；「」是它说的那一段的开头）
   「vec2 q=p150.,i=floor(q),」纸浆里的碎屑
   「float ex=min(p.x,1.-p.x)」手拿过的边：发黑发亮
   「for(int n=0;n<3;n++){flo」折痕：竖的一道从头到尾，上页横的一道，左下角折过一次
   「float d=burn(p);vec3 z=c」烧过的边 */
const PAPER = NOISE + BURN + `
float wet(vec2 p,vec2 c,float r,inout vec3 k){float d=length((p-c)*vec2(1.,1.12))+(F(p*4.6+c*9.)-.5)*.15-r,e=(N(p*70.)-.5)*.002;float rim=exp(-pow((d+.002+e)/.0026,2.)),in_=smoothstep(.0,-.004,d);k*=1.-vec3(.10,.17,.30)*(rim*.75+in_*exp(d/.028)*.42+in_*.10);return in_;}
void main(){vec2 p=gl_FragCoord.xy/R*S-vec2(0.,S.y*.5);
vec3 c=vec3(.925,.862,.706);float b=F(p*2.6+5.),m=F(p*vec2(34.,52.)),g=N(p*330.);c*=.955+.09*b;c=mix(c,vec3(.86,.83,.74),.34*F(p*6.+20.));c*=.955+.065*m+.025*g;
vec2 q=p*150.,i=floor(q),f=fract(q)-.5;float h=H(i),t=H(i+9.)*6.28;vec2 o=mat2(cos(t),-sin(t),sin(t),cos(t))*(f+vec2(H(i+3.)-.5,H(i+5.)-.5)*.5);float fl=smoothstep(.06,.0,abs(o.y))*smoothstep(.34,.2,abs(o.x))*step(.93,h);c=mix(c,h>.975?vec3(.40,.30,.20):vec3(.66,.52,.34),fl*.5);
wet(p,vec2(.985,-.03),.215,c);wet(p,vec2(1.03,.10),.155,c);wet(p,vec2(-.02,-.50),.20,c);
float ex=min(p.x,1.-p.x),ey=S.y*.5-abs(p.y),e=min(ex,ey);c*=1.-vec3(.20,.25,.32)*exp(-e/.022)*(.35+.9*F(p*9.));float th=exp(-dot((p-vec2(.03,.50))*vec2(1.,.7),(p-vec2(.03,.50))*vec2(1.,.7))/.006)*F(p*16.);c*=1.-vec3(.22,.26,.30)*th;
for(int n=0;n<3;n++){float d=n==0?p.x-.5+(N(vec2(p.y*22.,1.))-.5)*.0035:n==1?(p.y<-.02?p.y+.318+(N(vec2(p.x*22.,4.))-.5)*.0035:9.):(p.x-.0)*.707+(S.y*.5-p.y)*.707-.105+(N(p*20.)-.5)*.003,w=F(p*26.+float(n)*7.);float core=exp(-pow(d/.0016,2.)),wide=exp(-pow(d/.0062,2.));c=mix(c,vec3(.985,.955,.875),(core*.8+wide*.45)*smoothstep(.36,.62,w));c*=1.-.20*exp(-pow((d-.0022)/.0013,2.))*(.4+w)-.05*exp(-abs(d)/.02);}
float d=burn(p);vec3 z=c*mix(vec3(1.),vec3(.80,.58,.32),smoothstep(.026,.008,d));z=mix(z,vec3(.36,.19,.075),smoothstep(.0125,.0065,d+(N(p*60.)-.5)*.004));z=mix(z,vec3(.045,.036,.032)*(.7+.9*N(p*240.)),smoothstep(.0072,.0048,d+(N(p*80.)-.5)*.003));c=z;
gl_FragColor=vec4(c,1.);}`;
// 翻过去的那一张：烧穿的是同一个角，背面看它在上边
const PAPER2 = PAPER.replace('float d=burn(p);vec3 z', 'float d=min(burn(p),burn(vec2(p.x,-p.y)));vec3 z');
// 烧掉的那一角，扣掉用
const HOLE = NOISE + BURN + `uniform float uBoth;void main(){vec2 p=gl_FragCoord.xy/R*S-vec2(0.,S.y*.5);float w=.8/R.x,b=S.y*.5-.2,a=p.x<.8?0.:p.y>b?smoothstep(w,-w,burn(p)):uBoth>.5&&p.y<-b?smoothstep(w,-w,burn(vec2(p.x,-p.y))):0.;gl_FragColor=vec4(a);}`;
/* 着色器里的注释（写在字符串里会跟着进包，搬出来；「」是它说的那一段的开头）
   「float cr=length(vec2(max」磨白：边、角、折过的地方
   「vec4 m=texture2D(M,p/S);」白漆
   「float hd=abs(e-hem);c=1.」包边和缝线 */
const CLOTH = NOISE + `void main(){vec2 p=gl_FragCoord.xy/R*S;vec2 wv=p+vec2(F(p*7.)-.5,F(p*7.+9.)-.5)*.006,u=wv/.0062,i=floor(u),f=fract(u);float ck=mod(i.x+i.y,2.);float ax=sin(3.1416*f.x),ay=sin(3.1416*f.y);float top=ck>.5?pow(ax,.7)*(.45+.55*ay):pow(ay,.7)*(.45+.55*ax);float th=ck>.5?H(vec2(i.x,3.)):H(vec2(7.,i.y));float fz=N(p*vec2(900.,240.))*.5+N(p*vec2(240.,900.))*.5;
vec3 c=vec3(.315,.322,.215)*(.80+.34*th)*(.82+.3*F(p*5.));float e=min(min(p.x,S.x-p.x),min(p.y,S.y-p.y)),w=F(p*11.+2.),hem=.034;
float cr=length(vec2(max(.10-min(p.x,S.x-p.x),0.),max(.10-(S.y-p.y),0.))),wear=smoothstep(.022,.0,e+(w-.5)*.03)+smoothstep(.045,.12,cr+(w-.5)*.09)*.9+smoothstep(.60,.76,F(p*vec2(3.,7.)+4.))*.45;wear=clamp(wear,0.,1.);c=mix(c,vec3(.62,.585,.44)*(.8+.4*th),wear*(.35+.65*top));
c*=1.-.42*smoothstep(.56,.72,F(p*3.1+13.))*(1.-wear);
vec4 m=texture2D(M,p/S);float pt=m.a*smoothstep(.10,.34,top+.55*(F(p*24.)-.36)-wear*.35)*(1.-.75*smoothstep(.57,.66,F(p*15.+31.)));c=mix(c,vec3(.90,.875,.79)*(.86+.14*th),pt*.95);float mist=0.;for(int n=0;n<8;n++){float t=float(n)*.785;mist+=texture2D(M,(p+vec2(cos(t),sin(t))*.011)/S).a;}c=mix(c,vec3(.82,.80,.70),(1.-m.a)*mist/8.*.22*step(.55,H(floor(p*560.))));
c*=.52+.60*top;c*=.92+.16*fz;
float hd=abs(e-hem);c*=1.-.45*exp(-pow((e-hem-.004)/.0028,2.));c*=1.+.22*exp(-pow((e-hem+.006)/.005,2.));float al=(p.x<hem+.004||S.x-p.x<hem+.004)?p.y:p.x,se=e-hem+.0085,sl=fract(al/.0165+(H(vec2(floor(al/.0165),1.))-.5)*.05);float st=smoothstep(.0022,.0012,abs(se))*smoothstep(.10,.16,sl)*smoothstep(.86,.80,sl);c*=1.-.5*smoothstep(.004,.001,abs(se-.0012))*smoothstep(.05,.1,sl)*smoothstep(.95,.9,sl);c=mix(c,vec3(.70,.65,.45)*(.7+.45*sin(3.14*sl))*(1.-.35*smoothstep(0.,.002,se)),st);
gl_FragColor=vec4(c*1.18,1.);}`;
/* 着色器里的注释（写在字符串里会跟着进包，搬出来；「」是它说的那一段的开头）
   「float coat(vec2 p){float」漆还剩多厚：小于 0 就磨穿了。中间放护照和标题，磨得少 */
const TIN = NOISE + `uniform vec3 uC;mat2 r2=mat2(.8,.6,-.6,.8);float V(vec2 p){return .5*N(p)+.5*N(r2*p*1.13+5.);}
float coat(vec2 p){float y=p.y/S.y,k=.045*(smoothstep(.02,.14,y)*(1.-smoothstep(.80,.96,y)));return .612+k-(F(r2*p*2.3+1.)*.60+F(r2*p*7.+7.)*.30+V(p*44.)*.055+V(p*120.)*.03);}
float sc(vec2 p,float a,float g,float k){vec2 q=vec2(cos(a)*p.x+sin(a)*p.y,-sin(a)*p.x+cos(a)*p.y);q.y+=.006*N(vec2(q.x*3.,k));float i=floor(q.y*g),o=H(vec2(i,k)),l=N(vec2(q.x*(2.+3.*H(vec2(k,i)))+o*40.,i*3.1));return step(.90,o)*smoothstep(.60,.78,l)*smoothstep(1.3,.3,abs(fract(q.y*g)-.5)/g*R.x*(1.1+o*.4));}
void main(){vec2 p=gl_FragCoord.xy/R*S;vec3 C=uC;float h=coat(p),e=.0026,hx=coat(p-vec2(e,e));float br=V(vec2(p.x*4.+p.y,p.y*230.));
vec3 paint=C*(.88+.34*F(p*1.7+3.))*(.965+.07*V(p*190.));paint*=1.+.16*smoothstep(.10,.02,h);
vec3 steel=vec3(.215,.218,.220)*(.76+.42*br);steel=mix(steel,vec3(.150,.112,.088)*(.7+.6*V(p*70.)),smoothstep(.42,.64,F(p*15.+5.))*.85);vec3 c=mix(paint,vec3(.112,.092,.080)*(.8+.4*V(p*90.)),smoothstep(.0075,.003,h)*.8);c=mix(c,steel,smoothstep(.002,-.002,h));
float g=smoothstep(-.002,.014,h)-smoothstep(-.002,.014,hx);c*=1.+clamp(g,-.5,.5)*.45;
float s=max(sc(p,.31,95.,1.),max(sc(p,-.62,70.,5.)*.7,sc(p,1.32,60.,9.)*.6));c=mix(c,vec3(.46,.46,.44),s*.34*smoothstep(.0,.02,h));c*=1.-.32*smoothstep(.46,.70,F(p*2.7+19.));
gl_FragColor=vec4(c,1.);}`;

// 攥过的纸：每一点往哪边歪，算一次存着。0.5 是不歪
const CREASE = `precision highp float;uniform vec2 R,S;float h1(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*7.13+p.y);}float n1(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1.,0.)),f.x),mix(h1(i+vec2(0.,1.)),h1(i+1.),f.x),f.y);}void main(){vec2 p=gl_FragCoord.xy/R*S-vec2(.5,S.y*.5);vec2 e=vec2(.012,0.),u=p*5.5;float z0=abs(n1(u)-.5)+.5*abs(n1(u*2.3+7.)-.5),zx=abs(n1(u+e.xy*5.5)-.5)+.5*abs(n1((u+e.xy*5.5)*2.3+7.)-.5),zy=abs(n1(u+e.yx*5.5)-.5)+.5*abs(n1((u+e.yx*5.5)*2.3+7.)-.5);gl_FragColor=vec4((vec2(z0-zx,z0-zy)+.25)*2.,0.,1.);}`;

/* ---------- 灯下的书 ---------- */
/* 着色器里的注释（写在字符串里会跟着进包，搬出来；「」是它说的那一段的开头）
   「vec3 lamp0(vec3 n,float 」n 是看的人那边的法线。近处暖，远处冷下去；灯罩的几根铁条投出很淡的影
   「vec3 lamp(vec3 n,float a」刚亮起来的那一下：一道光从封面上扫过去，桌面只沾到一点 */
const L = LIB.replace('uniform vec4 uK;', `uniform vec4 uK;uniform mat3 uM;uniform vec3 uLamp;uniform vec2 uBeam;uniform vec2 uS;uniform float uDk;uniform float uLt;
float h1(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*7.13+p.y);}
float n1(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1.,0.)),f.x),mix(h1(i+vec2(0.,1.)),h1(i+1.),f.x),f.y);}

vec3 lamp0(vec3 n,float am){float W=uB.x*2.;vec3 d=uLamp*W-vP;float r=length(d)/W,l=max(dot(n,uM*normalize(d)),0.);vec2 q=vP.xy-uLamp.xy*W;float bar=1.-.10*smoothstep(.55,.95,cos(atan(q.y,q.x)*9.+uLamp.x*5.));return mix(vec3(.60,.70,.84),vec3(1.),smoothstep(3.4,1.9,r))*am+vec3(1.04,.94,.76)*l*bar*1.16*pow(1.82/r,1.05);}

vec3 lamp(vec3 n,float am){float W=uB.x*2.,l=max(dot(n,uM*normalize(uLamp*W-vP)),0.);return lamp0(n,am)+vec3(1.,.82,.54)*uBeam.y*exp(-pow((vP.x*.62+vP.y*.78)/W-uBeam.x,2.)/.045)*(.35+l);}`).replace('p-a.xy-o*W', 'p-a.xy-o*W*uS')
  // 照片的影子到不了的地方不算；轻一档只留最大和最小两层
  .replace('vec2 q=uQ[i];float s=0.,up=uH[i].x;', 'if(uH[i].x<=0.&&(abs(p.x-a.x-.021*W)>a.z+.27*W||abs(p.y-a.y-.048*W)>a.w+.29*W))continue;vec2 q=uQ[i];float s=0.,up=uH[i].x;').replace('for(int j=0;j<3;j++){vec2 o', 'for(int j=0;j<3;j++){if(uLt>.5&&j==1)continue;vec2 o').replace('(p.y-.97*d)', '(p.y-.97*uS.y*d)').replace('p.x-.40*z', 'p.x-.40*uS.x*z');
const FS = {
  /* 着色器里的注释（写在字符串里会跟着进包，搬出来；「」是它说的那一段的开头）
   「void main(){if(uFa.w<=0.」书压着的地方看不见，不算。书在半空、合着、掀着的时候只有下片压得住 */
  desk: L + FALL + BG + `void main(){if(uFa.w<=0.&&abs(vP.x)<uB.x-14.&&vP.y<uB.y-14.&&vP.y>(uO.x>.98?20.-uB.y:14.)){gl_FragColor=vec4(0.,0.,0.,1.);return;}vec3 c=bg(vec2(gl_FragCoord.x/uZ.x,1.-gl_FragCoord.y/uZ.y));if(uBg.w>2.5)c=vec3(.25);float W=uB.x*2.,h=uB.y+uB.z,d=.080*W*uS.y;vec2 p=vP.xy;float a=span(p.x-.034*W*uS.x,uB.x+uB.z,.030*W)*span(p.y-h*.5-d,h*.5,.030*W),b=slab(p,d,.026*W),t=span(p.x-.007*W,uB.x+uB.z,.010*W)*span(p.y-h*.5-.014*W,h*.5,.010*W);float k=1.-(1.-.62*a)*(1.-.60*b*(1.-a))*(1.-.45*t);c*=lamp0(normalize(uM*vec3(0.,0.,1.)),.30)*1.55;k=air(p,k);c*=mix(vec3(1.),vec3(.10,.09,.10),k);c=bgd(c);c=mix(c,vec3(.02),uDk);gl_FragColor=vec4(c,1.);}`,
  /* 着色器里的注释（写在字符串里会跟着进包，搬出来；「」是它说的那一段的开头）
   「if(abs(vL.y)>9.&&rr(vL,u」只露窄窄一圈，纸底下的不算 */
  plate: L + `void main(){if(abs(vL.y)>9.&&rr(vL,uB.xy,uB.w)<-5.)discard;float d=rr(vL,uB.xy+uB.z,uB.w+uB.z)+(n1(vL*.9)-.5)*1.1,a=cover(d);vec2 u=vL/2.1;float w=.62+.38*abs(sin(3.1416*u.x)*sin(3.1416*(u.y+step(1.,mod(floor(u.x),2.)))));vec3 c=mix(vec3(.30,.31,.19),vec3(.60,.56,.41),smoothstep(-1.8,-.2,d)*.8*n1(vL*.12))*w;c*=lamp(normalize(vN),.34);c*=1.-.6*cards(vL);gl_FragColor=vec4(c*a,a);}`,
  front: L + `uniform float uBk;void main(){if(uBk>.5&&!gl_FrontFacing)discard;float d=rr(vL,uB.xy+uB.z,uB.w+uB.z)+(n1(vL*.9)-.5)*1.2,a=cover(d);vec3 c=four(uT,vU).rgb;c*=lamp(normalize(-vN),.36);gl_FragColor=vec4(c*a,a);}`,
  side: L + `uniform vec3 uI;void main(){vec3 c=uI;if(uI.x>.5)c*=.66+.34*step(.42,fract(vU.y*5.+n1(vec2(vU.x*3.,vU.y*4.))*.5));c*=lamp(normalize(vN),.40);gl_FragColor=vec4(c,1.);}`,
  /* 烧穿的那一角看见的是后面的帆布封皮 */
  /* 着色器里的注释（写在字符串里会跟着进包，搬出来；「」是它说的那一段的开头）
   「k=mix(1.15,.34,smoothste」上面那层纸的边投下来的影 */
  under: L + `void main(){float d=rr(vL,uB.xy-.6,uB.w);if(d<-5.&&length(vec2(vL.x-uB.x,abs(vL.y)-uB.y)*vec2(.6,1.))>uB.x*.2)discard;float a=cover(d),W=uB.x*2.;vec2 q=vL/W-vec2(.5,uB.y/W),u=vL/2.1;float r=length(q*vec2(.6,1.));vec3 c=vec3(.60,.50,.33)*.8,k=mix(vec3(.30,.31,.19),vec3(.56,.53,.38),n1(vL*.10)*.6)*(.55+.55*abs(sin(3.1416*u.x)*sin(3.1416*(u.y+step(1.,mod(floor(u.x),2.))*.5))));k*=mix(1.15,.34,smoothstep(.022,.050,r+(q.x+q.y)*.12));c=mix(k,c,step(.12,r));c*=lamp(normalize(vN),.36);gl_FragColor=vec4(c*a,a);}`,
  /* 着色器里的注释（写在字符串里会跟着进包，搬出来；「」是它说的那一段的开头）
   「void main(){if(uWt.z(gl_」uPt 没盖印的那一小块在哪；uInk 洇开了几成（1 就是盖好晾干的）、多湿、压得多深、盖下去没有；uSt 印的圆心和半径
   「if(uHid>.5&&d<-6.&&lengt」uHid 1：上面整个盖着一张纸，只算露得出来的边和烧掉的角；2：书停着不动，里头照抄 uSn 那一张整图
   「smoothstep(.02,.10,dot(t」印里头的铅笔当场就让开
   「t.rgb=mix(vec3(1.),vec3(」湿的时候深一点；边上多出来的墨往纸里爬，干了就淡下去
   「vec2 p=vL/W;float f=p.x;」折过、攥过的纸：平的地方也不平
   「n=normalize(n+vec3(rd/ma」盖下去那一下纸陷一圈 */
  page: L + `uniform vec2 uGw;uniform vec4 uPt,uInk;uniform float uF_low;uniform sampler2D uFo;uniform vec3 uSt;uniform vec4 uWt;uniform float uRg,uRm;uniform float uHid;uniform sampler2D uPl;uniform sampler2D uSn;

void main(){if(uWt.z*(gl_FrontFacing?1.:-1.)<0.)discard;float W=uB.x*2.,d=rr(vL,uB.xy,uB.w)+(n1(vL*.55)-.5)*1.3,a=cover(d),y=abs(vL.y)/W;
if(uHid>.5&&d<-6.&&length(vec2(vL.x-uB.x,abs(vL.y)-uB.y)*vec2(.6,1.))>uB.x*.2){if(uHid<1.5)discard;gl_FragColor=texture2D(uSn,gl_FragCoord.xy/uZ);return;}vec2 uv=vec2(vL.x/W+.5,vL.y/(uB.y*2.)+.5);vec4 t=four(uT,uv);vec3 n=normalize(vN);if(uWt.w>.5)n=-n;
float ink=0.,rim=0.;vec2 rd=vL-uSt.xy;
if(uF_low>.5&&uInk.x<1.){vec2 q=(uv-uPt.xy)/uPt.zw;vec4 b=four(uFo,q);if(q.x>0.&&q.y>0.&&q.x<1.&&q.y<1.){float a=clamp(dot(b.rgb-t.rgb,vec3(-.1,.8,.8)),0.,1.),th=mix(.62,-.2,uInk.x),R=length(rd),e=(R-uSt.z*.985)/W+(n1(vL*.33)-.5)*.010+(n1(vL*1.1)-.5)*.004,w=.003+.013*uInk.x;float rg=uInk.w*(1.-smoothstep(uRg-W*.02,uRg,R+(n1(vL*.3)-.5)*W*.03));ink=a*rg;
t.rgb=mix(b.rgb,t.rgb,rg*max(smoothstep(th,th+.2,a),smoothstep(.02,.10,dot(t.rgb-b.rgb,vec3(.33)))));t.rgb*=mix(vec3(1.),vec3(.74,.55,.55),ink*uInk.y);t.rgb*=mix(vec3(1.),vec3(.86,.36,.30),rg*uInk.y*.62*exp(-e*e/(w*w)));}}
rim=exp(-pow((length(rd)-uSt.z*1.01*uRm)/(W*.016*mix(.45,1.,uRm)),2.))*uInk.z*step(.5,uF_low);
vec2 p=vL/W;float f=p.x;n.x+=sign(f)*.13*exp(-abs(f)/.055);float g=p.y+.318;n.y+=sign(g)*.11*exp(-abs(g)/.05)*step(p.y,-.02);n=normalize(n+vec3(texture2D(uPl,uv).rg*.5-.25,0.)*.62);
n=normalize(n+vec3(rd/max(length(rd),1.),0.)*rim*.9);vec3 c=t.rgb*lamp(n,.34);c+=vec3(1.,.86,.72)*ink*uInk.y*.22*pow(max(dot(n,normalize(normalize(uM*uLamp)+vec3(0.,0.,1.))),0.),24.);c*=1.-.34*exp(-y/.007)-.13*exp(-y/.036);float k=cards(vL);if(uF_low>.5){float q=slab(vP.xy,0.,1.5)*uO.w;k=1.-(1.-k)*(1.-.62*q);}c*=mix(vec3(1.),vec3(.27,.21,.17),k*.92);c*=1.-.16*smoothstep(-2.4,0.,d);c*=uWt.y>0.?uWt.y:1.;c*=mix(vec3(.50,.44,.38),vec3(1.),under(vL.y)*1.5-.5);{float gq=(vL.x*.35+vL.y*.94)/W-uGw.x;c+=(vec3(1.,.93,.78)-c)*exp(-gq*gq/.014)*uGw.y*.5;}if(uWt.w>.5)c=mix(c,vec3(.80,.755,.63)+(c-vec3(.80,.755,.63))*.42,step(.0,c-vec3(.80,.755,.63)));gl_FragColor=vec4(c*a,t.a*a);}`,
  card: L + `uniform float uI1,uFd,uA1,uSd;void main(){vec4 t=four(uT,vU);vec3 n=normalize(vN);if(uSd<0.)n=-n;t.rgb*=under(vL.y);t.rgb*=mix(vec3(1.),lamp(n,.40),.86);float s=band(vL,n);t.rgb+=(t.a-t.rgb)*exp(-s*s/.03)*uI1;gl_FragColor=t*uFd*uA1;}`,
};

module.exports = { PAPER, PAPER2, HOLE, CLOTH, TIN, CREASE, FS };
