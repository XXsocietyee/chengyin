'use strict';
/* 纸本进场 · 着色器：照 finale/in-paper 的 in-paper.js 搬。CARD 画贺卡，LAND 画门里那块地。
   和网页不同的只有三处，都标了「小程序」：票面、整页的纸、背后的底都从同一张整屏票夹画里取。
   一整段着色器按画什么拆成几份（FS 的键）：card 剪纸、page 整页的纸和背后的底、glow 门里的屋子和灯、dark 只给影子图。挑种类的 if 留在各自那份里，
   剪纸那份里没有 discard，显卡才能先比前后再算颜色。 */
const VS = `attribute vec4 aP,aV,aC;uniform float uQ,uSh,uHz;uniform vec3 uE;uniform vec2 uPP,uPt,uSw;uniform mat4 uS;uniform vec4 uM;varying vec3 vW,vC;varying vec4 vU;varying float vK;
void main(){vC=aC.rgb;vK=aC.w;vU=vec4(aV.zw,aP.yz);if(aC.w>16.5&&aC.w<17.5)vU.z=aC.x;float s=sin(uQ),c=cos(uQ);vec3 w;
if(aP.z<-50.)w=vec3(aP.x,aP.y*c+aP.w*s,aP.y*s-aP.w*c);else{float p=asin(clamp(abs(aV.y)*tan(uQ*.5),0.,1.)),d=sign(aV.y),t=aP.w,u=aV.x,m=abs(u),sx=0.;/* 树绕树脚晃，云绕吊线的头晃 */if(aV.y==0.){sx=m>50.?sign(u)*(m-100.)*uSw.y:u*uSw.x;u=0.;}if(t>0.)t*=smoothstep(0.,.4,uQ)*mix(s*s,1.,smoothstep(0.,.8,aP.z));w=vec3(aP.x+sx+u*cos(p),aP.y*c+aP.z,aP.y*s+d*abs(u)*sin(p)-abs(sx)*.6);if(abs(aV.y)>0.)w+=t*vec3(-sign(aV.x)*d*sin(p),0.,cos(p));else w.z+=t;}
vW=w;if(uSh>.5){gl_Position=uS*vec4(w,1.);return;}
vec3 v=w-uE;v=vec3(v.x,v.y*uPt.x-v.z*uPt.y,v.y*uPt.y+v.z*uPt.x);gl_Position=vec4(v.x*uPP.x*2.,v.y*uPP.y*2.-uHz*v.z,-v.z*1.0012-.2,-v.z);}`;
const TOP = `#extension GL_OES_standard_derivatives:enable
precision highp float;varying vec3 vW,vC;varying vec4 vU;varying float vK;uniform sampler2D tC,tS,tF,tG;uniform vec3 uE,uLt;uniform float uSh,uLit,uGl,uIn,uA;uniform vec4 uFe,uFc;uniform vec2 uRs;uniform mat4 uS;uniform float uN;
`;
const LIT = `float dc(vec4 c){return dot(c,vec4(1.,1./255.,1./65025.,1./16581375.));}
float rnd(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
/* 影子：先找挡光的有多远，越远散得越开 */
float shd(vec3 N,float nl){vec3 q=(uS*vec4(vW+N*.05,1.)).xyz*.5+.5;if(q.x<.01||q.x>.99||q.y<.01||q.y>.99)return 1.;float b=.0012+.002*(1.-nl),a=fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))))*6.283,s=0.,z=0.,n=0.;for(int i=0;i<6;i++){float f=float(i),r=sqrt((f+.5)/6.)*.022,g=a+f*2.39996;float d=dc(texture2D(tS,q.xy+r*vec2(cos(g),sin(g))));if(d<q.z-b){z+=d;n+=1.;}}if(n<.5)return 1.;float w=clamp((q.z-z/n)*.24,.0010,.0082);/* 从最外一圈取起：头八下都亮或都暗，里头不用再看，只有影子边上才取满 */for(int i=0;i<16;i++){float f=uN-1.-float(i);if(f<-.5)break;float r=sqrt((f+.5)/uN)*w,g=a*.5+f*2.39996*.5;vec2 k=r*vec2(cos(g),sin(g));s+=step(q.z-b-w*.12,dc(texture2D(tS,q.xy+k)))+step(q.z-b-w*.12,dc(texture2D(tS,q.xy-k*.97)));if(i==3&&(s<.5||s>7.5))return s*.125;}return s/(uN*2.);}
float ln(float x,float w){float q=fwidth(x);return 1.-smoothstep(w,w+q*1.4,abs(x));}
void main(){vec2 u=vU.xy;
#ifdef PAGE
if(uLit<=0.&&vK<16.5){gl_FragColor=vec4(texture2D(tC,vec2(gl_FragCoord.x/uRs.x,1.-gl_FragCoord.y/uRs.y)).rgb,1.);return;}
#endif
#ifdef NODER
vec3 V=normalize(uE-vW),N=V;float px=.004;
#else
vec3 dx=dFdx(vW),dy=dFdy(vW),N=normalize(cross(dx,dy)),V=normalize(uE-vW);if(dot(N,V)<0.)N=-N;float px=max(length(dx),length(dy));
#endif
vec3 fb=texture2D(tF,u*.17).rgb,f2=texture2D(tF,u*.53+.3).rgb,f3=texture2D(tF,u*1.45+.7).rgb;vec3 c=vC;float em=0.,al=1.,tr=.35;

#ifdef PAGE
if(vK>16.5&&vK<17.5){vec4 t=vU.z>.5?texture2D(tC,vec2(u.x,1.-u.y)):vec4(0.);c=t.rgb+(1.-t.a)*vec3(.150,.128,.108)*uLit;tr=t.a;}
else if(vK>17.5){c=mix(vec3(0.),vec3(.52,.45,.36),uLit);}
else if(vK>15.5){c=vec3(.105,.094,.086);}

#else
if(vK<.5){}
else if(vK<1.5){/* 小程序：票面就是整屏票夹画里的那一块 */c=texture2D(tC,uFc.xy+uFc.zw*vec2(u.x/10.+.5,1.-u.y/15.)).rgb;tr=0.;}
else if(vK<2.5){vec2 g=abs(vec2(u.x,rnd(vec2(1.,1.))*0.+u.y-.9));float bar=max(ln(u.x,.06),ln(u.y-.95,.09));c=mix(vec3(1.,.72,.32),vec3(.30,.17,.09),bar);em=(1.-bar)*(.95-.35*length(vec2(u.x,u.y-.7)*.6));}
else if(vK<3.5){float cr=u.y;c=mix(c,vec3(1.,.98,.93),exp(-cr*cr*180.)*.85);c*=1.-.35*exp(-pow((cr-.10)*13.,2.));}
else if(vK<4.5){float h=u.y/15.;c=mix(c*1.9+vec3(.10,.05,.01),c*.95,smoothstep(.25,.95,h+(fb.r-.5)*.22));vec2 m=u-vec2(1.62,10.5);float l=length(m);c=mix(c,vec3(.95,.86,.66),1.-smoothstep(1.12,1.12+px,l));c=mix(c,vec3(1.,.96,.86),ln(l-1.13,.03));vec2 g=u*1.15,id=floor(g);float s=rnd(id);vec2 o=fract(g)-.5-vec2(rnd(id+3.)-.5,rnd(id+7.)-.5)*.6;if(s>.60&&l>1.5&&u.y>6.6)c=mix(c,vec3(.95,.88,.72),1.-smoothstep(.028,.028+px*1.2,length(o)));}
else if(vK<5.5){vec4 t=texture2D(tG,vec2(u.x,1.-u.y));float b=min(min(u.x,1.-u.x)*4.,min(u.y,1.-u.y)*6.);c=mix(vec3(.96,.93,.86),t.rgb,smoothstep(.085,.09+px*.5,b));tr=.5;em=.0;}
else if(vK<6.5){c*=.97+.06*f3.g;tr=.8;}
else if(vK<7.5){tr=0.;}
else if(vK>9.5&&vK<10.5){/* 单色压印：封面的画面只留明暗，压在染好的卡纸上 */vec2 q=vec2(fract(u.x/10.+.5),1.-fract(u.y/14.));vec3 a=texture2D(tG,q).rgb,m=texture2D(tG,q,5.).rgb;float l=dot(a-m,vec3(.3,.59,.11));c*=clamp(1.+l*1.5,.5,1.6);}
#endif
/* 纸：纤维、压纹、偶尔一根长毛 */
float g1=(fb.r-.5),g2=(f2.g-.5),g3=(f3.b-.5);c*=1.+uLit*(vK>16.5&&vK<17.5?1.-tr*.85:1.)*(g1*.20+g2*.26+g3*.20*smoothstep(16.,3.,length(uE-vW))+(texture2D(tF,u*4.3).b-.5)*.22*smoothstep(7.,1.5,length(uE-vW)));
vec3 Nb=normalize(N+vec3(f2.b-.5,f2.r-.5,0.)*.20);float nl=max(dot(Nb,uLt),0.),sh=nl>0.?shd(N,max(dot(N,uLt),0.)):0.;
/* 灯在左上。门里的光从后面出来，照地、照每一层的边 */
vec3 D=vec3(0.,3.7,-2.6)-vW;float dl=length(D);D/=dl;float gl=uGl*exp(-dl*.15)*2.1/(1.+dl*dl*.02);vec3 dg=vec3(1.,.60,.26)*gl*(max(dot(Nb,D),0.)*1.25+tr*.30*max(-dot(N,D),0.));
float dp=clamp(vW.z/11.,0.,1.),ins=mix(mix(.52,1.,dp),1.,1.-uIn);if(vK>14.5)ins=1.;if(vK>16.5&&vK<17.5)tr*=1.;
float ao=1.;if(vK<.5||vK>5.5&&vK<6.5||vK>9.5&&vK<10.5)ao=mix(.55,1.,smoothstep(-.1,1.5,vU.w<-50.?1.5:vU.w));
vec3 L=vec3(.33,.32,.36)*(.72+.28*N.y)*ao*ins+vec3(1.62,1.40,1.08)*nl*sh*ins*(1.-.22*step(2.5,vK)*step(vK,3.5)*uFe.w)+dg;if(vK>4.5&&vK<5.5)L+=vec3(.20,.16,.12)+dg*.5;if(vK>.5&&vK<1.5)L+=vec3(.62,.56,.50)*clamp(1.25-uFe.w,0.,1.);if(vK>16.5)L=mix(L,vec3(1.02),vK<17.5?tr*.55:0.)+vec3(1.,.62,.30)*uGl*.22;else if(vK>15.5){vec2 k=max(abs(vW.xy-vec2(0.,7.5))-vec2(5.,7.5),0.);L+=vec3(1.5,.86,.36)*uGl*exp(-length(k)*.55);}
vec3 hv=normalize(uLt+V);vec3 o=c*L*1.08+vec3(1.,.92,.75)*pow(max(dot(Nb,hv),0.),22.)*.05*sh+vec3(1.,.66,.28)*em*.95;
o=o/(1.+max(max(o.r,o.g),o.b)*.14);if(vK>15.5&&vK<16.5)o*=uLit;
o=mix(c,o,uLit);if(vK>15.5&&vK<16.5)/* 小程序：背后的底从玩家眼前这一屏化成网页那张暗纸；0 毫秒那一格就是原画 */o=mix(texture2D(tC,vec2(gl_FragCoord.x/uRs.x,1.-gl_FragCoord.y/uRs.y)).rgb,o,uLit);gl_FragColor=vec4(o*al,al)*uA;}`;
const FS = {
  card: TOP + LIT, page: TOP + '#define PAGE\n' + LIT,
  glow: TOP + `void main(){/* 门里：暗的屋子，地上一汪灯光 */vec3 f=texture2D(tF,vW.xz*.5).rgb;if(vU.x>2.5){float y=clamp((vU.y),0.,1.);gl_FragColor=vec4(mix(vec3(1.,.90,.66),vec3(.93,.55,.23),smoothstep(0.,1.,y))*(.35+.65*clamp(uGl,0.,1.))*(1.+(f.r-.5)*.15),1.);return;}float e=length((vW.xz-vec2(0.,-2.6))*vec2(.60,.40));vec3 g=vC*(1.+(f.r-.5)*.35+(f.g-.5)*.35),hz=vec3(.13,.070,.030)*uGl;if(vU.x>.5)g=g*(.8+uGl*vec3(5.2,3.6,2.1)*(1.-smoothstep(.55,1.15,e))+uGl*vec3(2.4,1.4,.7)*exp(-e*1.1))+hz*smoothstep(1.,10.,-vW.z);else g=vC*.8+hz*exp(-vW.y*.10);gl_FragColor=vec4(g,1.)*uA;}`,
  dark: 'precision highp float;void main(){float z=gl_FragCoord.z;vec4 e=fract(z*vec4(1.,255.,65025.,16581375.));gl_FragColor=e-e.yzww*vec4(1./255.,1./255.,1./255.,0.);}',
};
const LVS = `attribute vec4 aP,aV,aC;uniform float uHz,uEz,uUp;uniform vec3 uE;uniform vec2 uPP,uPt;uniform vec4 uCe;varying vec3 vP;varying vec4 vV,vC;varying float vz,vx;
void main(){vP=aP.xyz;vV=aV;if(aC.w>5.5)vV.xy=mix(uCe.xy,uCe.zw,aV.xy);vC=aC;if(aC.w<.5){gl_Position=vec4(aP.xy,.999,1.);vz=1.;vx=0.;return;}vec3 v=vec3(aP.x,aP.y+(aC.w>4.5?uUp:0.),-aP.z)/7.+vec3(0.,0.,uEz)-uE;v=vec3(v.x,v.y*uPt.x-v.z*uPt.y,v.y*uPt.y+v.z*uPt.x);vz=-v.z;vx=v.x;gl_Position=vec4(v.x*uPP.x*2.,v.y*uPP.y*2.-uHz*v.z,-v.z*1.0012-.2,-v.z);}`;
const LFS = `#extension GL_OES_standard_derivatives:enable
precision highp float;varying vec3 vP;varying vec4 vV,vC;varying float vz,vx;uniform sampler2D tC,tF,tX;uniform float light,pool,uGl,uDay,uLag,uHy,uHr,uUy,uPl,uFar;uniform vec3 pb,bg,lit,shc;uniform vec2 p1,p2;
float H(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}float N(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(H(i),H(i+vec2(1,0)),f.x),mix(H(i+vec2(0,1)),H(i+vec2(1,1)),f.x),f.y);}
/* 纸面从灯下先亮，往远处慢慢亮开 */
vec3 day(float d){float k=smoothstep(0.,1.,clamp(uDay*(1.+uLag)-uLag*smoothstep(10.,95.,d),0.,1.));return mix(light>.5?vec3(.150,.093,.060):vec3(.92,.76,.60),vec3(1.),vec3(pow(k,.82),k,pow(k,1.35)));}
void main(){float k=vC.w;
if(k<.5){float y=max(gl_FragCoord.y-uHy,0.)/uHy;vec3 c=bg*day(120.)+vec3(.20,.105,.045)*uGl*exp(-y*3.2)*(1.-uDay*light);gl_FragColor=vec4(c,1.);return;}
if(k>4.5){vec4 t=texture2D(tC,vV.xy);float g=1.-uDay;vec3 c=t.rgb*mix(vec3(1.),vec3(.80,.60,.44),g)+t.rgb*uGl*g*vec3(.42,.24,.10)*(1.-vV.z);gl_FragColor=vec4(c,t.a);return;}
if(k>3.5){float r=length(vV.xy);float a=r<.35?mix(1.,.55,r/.35):mix(.55,0.,clamp((r-.35)/.65,0.,1.));a*=.55;gl_FragColor=vec4(shc*day(39.)*a,a);return;}
if(k>2.5){float r=length(vV.xy);if(r>4.)discard;float q=vV.z,y=uUy,so=.62,a=1.+y*.5,sh=so*(exp(-r*r/(.62*a*a))*.75+exp(-r*r/(1.5*a*a))*.35)/(a*a);sh=max(sh,min(1.,so*1.45)*exp(-pow(r/.80,5.))*(1.-smoothstep(0.,.55,y)));sh=max(sh,min(.85,so*1.7)*smoothstep(.02,.4,y)*exp(-pow(r/(.80+.32*y),3.))/(1.+.42*y));float z=.75+y,l=z/pow(z*z+r*r,1.5)*.66*smoothstep(4.,1.6,r)*(.25+.75*smoothstep(.45,1.15,r))*q;gl_FragColor=vec4(shc*sh*day(vP.z)+vec3(1.,.706,.361)*l,clamp(sh+l*.55,0.,1.));return;}
if(k>1.5){/* 折纸城 */vec2 q=vV.xy;float n=vV.z,top=vC.x-q.y,id=floor(vC.y),kk=vC.z;vec3 c=light>.5?pb*mix(.74,.97,n):(pb*1.7+vec3(.03,.022,.012))*mix(.62,1.45,n);vec4 f=texture2D(tX,q/14.+id*.37);c=mix(c,f.rgb/max(f.a,.01),f.a*.35);
c*=mix(light>.5?.86:.6,1.06,smoothstep(0.,9.,q.y));float px=fwidth(q.y);float e=smoothstep(px*2.2+.05,px*.8,top);c=mix(c,light>.5?min(vec3(1.),pb*1.08+.06):pb*1.3+vec3(.30,.25,.18),e*(.5+.4*n));
vec2 g=vec2(q.x/1.25,q.y/1.9),i=floor(g),w=abs(fract(g)-.5);float on=step(.74,H(i+id*3.1))*step(w.x,.24)*step(w.y,.30)*step(1.6,top)*step(1.5,q.y);float hot=step(.62,H(i+id*7.7));vec3 wc=light>.5?pb*.52:mix(pb*.4,vec3(.86,.60,.28),hot*.62);c=mix(c,wc,on*.8);
c=mix(c,bg,(kk<.5?.66:kk<1.5?.40:.12)*(light>.5?.9:1.));c=mix(c,bg,smoothstep(12.,24.,q.y)*.5);c*=day(vP.z);c+=light*(1.-uDay)*on*hot*vec3(.50,.29,.11);/* 亮纸那套，天没亮的时候窗里也有灯 */c+=vec3(.20,.105,.045)*uGl*exp(-q.y*.11)*.55*(1.-uDay*light);gl_FragColor=vec4(c,1.);return;}
/* 地：一张压一张的手撕纸 */
vec2 p=vec2(vP.x,-130.-vP.z),c=p-vec2(0.,-139.7);float sx=vx/max(vz,.01);
vec2 q1=(p-p1-vec2(0.,-1.6))/vec2(3.3,5.4),q2=(p-p2-vec2(0.,-3.))/vec2(9.,11.);float g1=exp(-dot(q1,q1)),g2=exp(-dot(q2,q2)),pl=max(g1,g2*.9);
vec2 u=vec2(c.x*62.2/410.+.5,c.y*62.2/864.);vec3 tx0=texture2D(tF,u).rgb;float D=max(1.,length(c+vec2(0.,-9.7))),pz=D*D/5788.;
vec3 col=vec3(0.);float up=1.;
for(int j=0;j<6;j++){int i=5-j;float fi=float(i),y0=i==0?99.:i==1?-3.2:i==2?-9.5:i==3?-19.:i==4?-33.:-52.,sl=i==1?.20:i==2?-.30:i==3?.16:i==4?-.12:.22;
float tn=(N(vec2(p.x*.42+fi*9.,fi))-.5)*2.2+(N(vec2(p.x*1.7,fi*3.+1.))-.5)*.7+(N(vec2(p.x*7.,fi*5.))-.5)*.22*(1.+pz);
float s=y0-c.y+sl*c.x+tn*(.55+pz*1.6);if(i==0)s=9.;
float sh=.62*exp(-max(-s,0.)/(6.*pz+.16))+.20*exp(-max(-s,0.)/(20.*pz+.6));if(s<0.){up*=1.-sh*(light>.5?.55:.85);continue;}
float a=.5+fi*1.13,ca=cos(a),sa=sin(a);vec2 q=mat2(ca,-sa,sa,ca)*c/vec2(11.,15.)+fi*3.7;vec2 g=floor(q),fq=fract(q)-.5;float fc=H(g+fi)-.5;vec2 fw=fwidth(q);
float lx=(.5-abs(fq.x))/max(fw.x,1e-4),ly=(.5-abs(fq.y))/max(fw.y,1e-4),sx1=fq.x>0.?1.:-1.,sy1=fq.y>0.?1.:-1.;
float cr=(exp(-lx*.7)*sx1+exp(-ly*.7)*sy1)*.5,soft=(exp(-lx*.09)*sx1+exp(-ly*.09)*sy1)*.5;
float tone=.72+.52*H(vec2(fi,7.))+fc*.17+soft*.16;float wr=1.-abs(2.*N(p*.9+fi*5.)-1.);wr=smoothstep(.93,1.,wr)*(.4+.6*N(p*.3));
vec3 b=mix(pb,tx0,light>.5?.75:.25);b=light>.5?b*(.80+.26*tone)+cr*.10-wr*.035:(b*1.55+vec3(.030,.022,.012))*(.62+.62*tone)+vec3(1.,.86,.66)*(cr*.055+wr*.03);
float w=2.6*pz+.07,fr=N(vec2(p.x*9.,s/pz*.35+fi))*.6+N(vec2(p.x*26.,fi))*.4,rim=i==0?0.:smoothstep(w*(.45+1.1*fr),w*(.05+.5*fr),s);
b=mix(b,light>.5?min(vec3(1.),pb*1.10+.05):pb*1.2+vec3(.36,.31,.235),rim*(light>.5?.85:.72));if(i>0)b*=1.+.18*exp(-s/(9.*pz+.4));
col=b*up;break;}
vec4 fb=texture2D(tX,c/vec2(8.6,12.));col=mix(col,fb.rgb/max(fb.a,.01),fb.a*(light>.5?.75:.62)*smoothstep(75.,16.,D));
col*=(light>.5?1.03:1.16)-(light>.5?.10:.34)*smoothstep(-.4,.45,sx);
col=mix(col,lit,clamp(pl*pool*(light>.5?.8:.62)*(1.+.25*N(p*3.)),0.,1.));
vec2 f0=(p-p2-vec2(.2,.35))/vec2(3.6,1.3),f1=(p-p2-vec2(2.6,1.7))/vec2(4.6,2.3);col=mix(col,vec3(.05,.025,0.),max(exp(-dot(f0,f0)*1.2)*.62,exp(-dot(f1,f1)*1.3)*.34)*(light>.5?.62:.9));
/* 门里那盏灯：灯下一汪，往前拖成一条光路，一直铺到阿蓬脚下 */
{vec3 dn=day(vP.z);vec2 m=vec2(vP.x/7.,-vP.z/7.+.6);float e=length(m*vec2(.60,.40)),far=max(vP.z,0.),way=exp(-pow(vP.x/(5.+far*.16),2.))*exp(-far/46.);vec3 al=light>.5?col*.42:col*1.15+vec3(.085,.064,.042)*(.75+.5*N(p*2.2));vec3 o=al*uGl*(vec3(1.70,1.05,.58)*(1.-smoothstep(.35,1.35,e))*.62*uPl+vec3(.94,.55,.24)*way*(.62+.38*smoothstep(-6.,26.,vP.z)));/* 压住最亮的地方，不许发白发黄 */o/=1.+max(o.r,0.)*.75;col=col*dn+o*(1.-light*dn.g*.9);}
float q=clamp((uHy-gl_FragCoord.y)/uHr,0.,1.);q=q*q*(3.-2.*q);/* 镜头还高的时候会越过城看见后面的地：让它融进天里 */q*=1.-uFar*smoothstep(45.,105.,vP.z);gl_FragColor=vec4(col*q,q);}`;

module.exports = { VS, FS, LVS, LFS };
