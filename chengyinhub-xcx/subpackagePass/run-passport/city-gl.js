// 城市那本：一张半透明的卡册，飞进来、掀开、连翻几张、插照片、盖章、清点、合上。着色器从网页 book-cyber.js（85bab4f3）整段搬来，没有改算法；空白页那一支是同一份算式去掉算出来是零的几样。
// 不碰 wx、不碰页面，浏览器里也能跑。颜色都按每一处刻了多少、灯走到哪算，画布里不存颜色。
const { SEAL, LIFT, EYE, RAD, clamp: cl, mix: mx, smooth: sm, gridOf, rimOf, pose, fold } = require('./kit.js');
const { CODE, ground } = require('./city-bg.js');

// uSg：图在下页还是上页、法线朝哪；uMv：沿着口子滑进去多少；uLf：手里那一张 [中缝那头的角度, 弯多少, 往哪边偏, 是不是它]
const VS = `precision highp float;attribute vec3 aP;attribute vec3 aN;attribute vec2 aU;uniform mat3 uM;uniform vec4 uV;uniform vec2 uC;uniform vec3 uF;uniform vec4 uS;uniform vec3 uTr;uniform float uMv;uniform vec2 uSg;uniform vec4 uLf;varying vec3 vP;varying vec3 vN;varying vec2 vU;varying vec2 vL;
vec3 fold(vec3 p){return uF.x>0.?p:vec3(p.x,-p.y*uF.y+p.z*uF.z,p.y*uF.z+p.z*uF.y);}
void main(){vec3 q=aP;q.y+=uMv;q.xy=uS.xy+(q.xy-uS.xy)*uS.z;q.z+=uS.w;vU=aU;vL=vec2(q.x,q.y*uSg.x);
if(uLf.w>.5){float k=uLf.y*(1.+uLf.z*q.x),t=uLf.x,A=t+k*q.y,s=sin(A),c=cos(A);vec2 e=abs(k)<1e-5?vec2(cos(t),sin(t))*q.y:vec2(s-sin(t),cos(t)-c)/k;vP=vec3(q.x,e.x-q.z*s*uSg.x,e.y+q.z*c*uSg.x);vN=uM*vec3(aN.x,aN.y*c-aN.z*s,aN.y*s+aN.z*c)*uSg.x;}
else{vP=fold(q);vN=uM*fold(aN)*uSg.y;}
vec3 p=(uM*vP-uTr)*uV.w;float w=1.-p.z/uV.z;gl_Position=vec4((p.x+uC.x*w)/uV.x,-(p.y+uC.y*w)/uV.y,0.,w);}`;
/* 着色器里的注释（写在字符串里会跟着进包，搬出来；「」是它说的那一段的开头）
   「float under(float y){ret」空中那张落下来的影子：到离中缝多远、多软、多深
   「vec4 four(sampler2D t,ve」省着画到第几档，0 什么都不省
   「float cards(vec2 p){floa」卡在夹层里，影子只落到下一层：近、软
   「float slab(vec2 p,float 」上片整块的影子
   「vec4 pic(sampler2D t,vec」夹层里的一张卡：外沿一圈透明的边，里口才是照片。返回颜色和盖住多少
   「float cut(vec2 n){float 」沿口朝哪边：迎光的那道切口亮，别的几乎看不见。翻开那一下灯冲上来，才整圈亮一瞬 */
const LIB = `#extension GL_OES_standard_derivatives:enable
precision highp float;varying vec3 vP;varying vec3 vN;varying vec2 vU;varying vec2 vL;uniform sampler2D uT;uniform sampler2D uG;uniform sampler2D uM_;uniform sampler2D uH;uniform sampler2D uP0;uniform sampler2D uP1;uniform sampler2D uD;uniform vec4 uB;uniform vec4 uA[2];uniform vec2 uQ[2];uniform vec4 uO;uniform vec4 uW;uniform vec2 uZ;uniform vec4 uK;uniform vec3 uVd;uniform vec3 uC0;uniform vec3 uSt;uniform vec2 uN;uniform vec3 uLs;uniform vec2 uGw;
float under(float y){return 1.-uLs.z*smoothstep(uLs.x+uLs.y,uLs.x-uLs.y,abs(y));}
const vec3 L=vec3(-.460,-.620,.636);
float erf(float x){float s=x<0.?-1.:1.;x=abs(x);float d=1.+x*(.278393+x*(.230389+x*(.000972+x*.078108)));d*=d;return s*(1.-1./(d*d));}
float span(float x,float h,float s){return .5*(erf((x+h)/s)-erf((x-h)/s));}
float rr(vec2 p,vec2 h,float r){vec2 q=abs(p)-h+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
float cover(float d){float w=max(length(vec2(dFdx(d),dFdy(d))),1e-4);return clamp(.5-d/w,0.,1.);}
uniform float uLt;vec4 four(sampler2D t,vec2 u){if(uLt>1.5)return texture2D(t,u);vec2 a=dFdx(u)*.25,b=dFdy(u)*.25;return .25*(texture2D(t,u+a*.5+b*1.5)+texture2D(t,u-a*.5-b*1.5)+texture2D(t,u+a*1.5-b*.5)+texture2D(t,u-a*1.5+b*.5));}

float cards(vec2 p){float W=uB.x*2.,k=0.;for(int i=0;i<2;i++){vec4 a=uA[i];if(a.z<=0.)continue;float on=i==0?uN.x:uN.y;vec2 q=uQ[i],l=p-a.xy-vec2(.030,.042)*W;l=vec2(l.x*q.x+l.y*q.y,-l.x*q.y+l.y*q.x);k=1.-(1.-k)*(1.-.62*on*span(l.x,a.z,.050*W)*span(l.y,a.w,.050*W));}return k;}

float slab(vec2 p,float d,float s0){float e=-uO.x+.97*uO.y;e=abs(e)<.03?(e<0.?-.03:.03):e;float h=uB.y+uB.z,v=(p.y-.97*d)/e,z=clamp(v,0.,h)*uO.y+d,s=s0+z*.075;return span(p.x-.40*z,uB.x+uB.z,s)*span(v-h*.5,h*.5,s/abs(e));}
const vec3 CY=vec3(.20,.90,.97),YE=vec3(1.,.86,.20),INK=vec3(.93,1.,.27),ED=vec3(.66,.95,.98);const float GP=.0062;
float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec2 st(vec2 l){return vec2(l.x/(uB.x*2.)+.5,l.y/(uB.y*2.)+.5);}
float pos(vec2 l){return (l.x*.62+l.y*.78)/(uB.x*2.);}
float leaf(vec2 l){float s=l.y<0.?-1.:1.,g=GP*uB.x*2.;return rr(l-vec2(0.,s*(uB.y+g)*.5),vec2(uB.x,(uB.y-g)*.5),uB.w*(abs(l.y)>uB.y*.5?1.:.42));}

vec4 pic(sampler2D t,vec4 a,vec2 q,vec2 l,vec3 base){vec2 p=l-a.xy;p=vec2(p.x*q.x+p.y*q.y,-p.x*q.y+p.y*q.x);float W=uB.x*2.,d=rr(p,a.zw,.018*W),b=.0085*W,e=rr(p,a.zw-b,.0115*W),k=cover(d),in_=cover(e);vec2 nn=abs(p.x)/a.z>abs(p.y)/a.w?vec2(sign(p.x),0.):vec2(0.,sign(p.y));vec3 c=base*.72+.045;c+=ED*exp(-abs(d+.7)/.7)*(.10+.75*max(dot(nn,vec2(-.34,-.94)),0.));vec3 f=four(t,vec2(p.x/(a.z*2.)+.5,p.y/(a.w*2.)+.5)).rgb;f*=1.-.30*smoothstep(-3.,0.,e);c=mix(c,f,in_);c+=ED*exp(-abs(e+.1)/.55)*(.05+.20*max(-dot(nn,vec2(-.34,-.94)),0.));return vec4(c,k);}
float edgeLamp(vec2 l){return uW.w*(.62+.38*(1.-smoothstep(-.55,.55,pos(l))));}

float cut(vec2 n){float f=max(dot(normalize(n+1e-5),vec2(-.34,-.94)),0.);return .045+1.15*f*f*f+.85*max(uW.w-1.,0.)+.5*smoothstep(.0,.6,uK.z);}`;
const FS = {
  /* 会动的石板。uOnly：0 石板、影子、漏出来的光都要；1 只要影子和光，留着叠上去；2 书是整图（uH、uG 两张混），底下只要石板 */
  /* 着色器里的注释（写在字符串里会跟着进包，搬出来；「」是它说的那一段的开头）
   「if(uFa.w<=0.&&abs(p.x)<u」下片的硬壳盖死的地方不用算
   「float g=exp(-max(q,0.)/(」侧面漏出来的光洒在湿地上，还在半空时没有 */
  desk: LIB + CODE + `uniform float uOnly;uniform float uDk;uniform float uMx;uniform float uJ;
void main(){vec2 at=vec2(gl_FragCoord.x/uZ.x,1.-gl_FragCoord.y/uZ.y);if(uOnly>1.5){vec2 v=vec2(at.x,1.-at.y+uJ);vec4 o=texture2D(uH,v);if(uMx>0.)o=mix(o,texture2D(uG,v),uMx);gl_FragColor=vec4(o.a>.996?o.rgb:o.rgb+bg(at)*(1.-o.a),1.);return;}
float W=uB.x*2.,h=uB.y+uB.z,d=.072*W;vec2 p=vP.xy;if(uFa.w<=0.&&abs(p.x)<uB.x-9.&&p.y>9.&&p.y<uB.y-9.){gl_FragColor=vec4(0.,0.,0.,1.);return;}vec3 c=uOnly>.5?texture2D(uT,at).rgb:bg(at);float a=span(p.x-.022*W,uB.x+uB.z,.030*W)*span(p.y-h*.5-d,h*.5,.030*W),b=slab(p,d,.030*W),t=span(p.x-.006*W,uB.x+uB.z,.012*W)*span(p.y-h*.5-.014*W,h*.5,.012*W);float k=bgk(p,1.-(1.-.62*a)*(1.-.62*b*(1.-a))*(1.-.45*t));
float top=min(0.,-h*uO.x),q=rr(p-vec2(0.,(top+h)*.5+4.),vec2(uB.x+uB.z,(h-top)*.5),uB.w);c*=1.-k*.86;if(uOnly<.5)c=bgd(c);float g=exp(-max(q,0.)/(.055*W))*.17+exp(-max(q,0.)/(.17*W))*.085;vec3 w=CY*g*(.35*uW.w+1.3*max(uW.w-1.,0.))*(.30+2.6*dot(c,vec3(.33)))*smoothstep(-6.,2.,q)*(uFa.w>0.?smoothstep(90.,0.,uFa.w):1.);gl_FragColor=uOnly>.5?vec4(w,k*.86):vec4(mix(c+w,vec3(.02),uDk),1.);}`,
  /* 悬着的章落在页上的影子，和 page 里那一句同一个算法 */
  cast: LIB + `uniform vec2 uTl;void main(){float W=uB.x*2.,up=uTl.x/W,q=length(vL-uSt.xy-vec2(.46,.62)*uTl.x*.75)/W-uSt.z/W*1.085;gl_FragColor=vec4(0.,0.,0.,uTl.y*(.62-.9*up)*(1.-smoothstep(-.012-up*.30,.012+up*.30,q))*cover(leaf(vL)));}`,
  /* 硬壳：磨砂、深色，沿口漏光 */
  /* 着色器里的注释（写在字符串里会跟着进包，搬出来；「」是它说的那一段的开头）
   「float y=abs(vL.y)/(GPuB.」铰链：一道软的，横着七八条细棱 */
  plate: LIB + `void main(){float d=rr(vL,uB.xy+uB.z,uB.w+uB.z),a=cover(d);vec3 c=uC0*.34+.02;vec2 nv=vec2(rr(vL+vec2(.5,0.),uB.xy+uB.z,uB.w+uB.z)-d,rr(vL+vec2(0.,.5),uB.xy+uB.z,uB.w+uB.z)-d);c+=ED*.55*exp(d/1.0)*edgeLamp(vL)*cut(nv);
float y=abs(vL.y)/(GP*uB.x*2.);if(y<1.6){float r=.5+.5*cos(vL.x*6.2832/(uB.x*2.)*46.);c=mix(c,uC0*.12+uC0*.30*r*(1.-y*.5)+CY*.10*smoothstep(.6,1.,y)*uW.w,1.-smoothstep(1.2,1.6,y));}
c+=(hash(floor(vL*3.))-.5)*.012;gl_FragColor=vec4(c*a,a);}`,
  /* 封面：光从里面透出来，隔着磨砂只剩一团 */
  /* 着色器里的注释（写在字符串里会跟着进包，搬出来；「」是它说的那一段的开头）
   「float y=abs(vL.y),h0=.03」铰链那一边：一道软槽，几条细棱，再起一条亮边 */
  front: LIB + `void main(){float d=rr(vL,uB.xy+uB.z,uB.w+uB.z),a=cover(d);vec3 t=four(uT,vU).rgb,n=normalize(-vN);vec2 q=st(vec2(vL.x,-vL.y)+uVd.xy*4.);vec3 h=vec3(0.);for(int i=0;i<5;i++){float f=float(i)*1.2566;h+=texture2D(uH,q+vec2(cos(f)*.018,sin(f)*.013)).rgb*.2;}
vec3 c=uC0*.30+.016;c+=uC0*.50*exp(d/26.);c+=CY*.10*exp(d/20.)*max(uW.w-.7,0.)*1.6;c+=(INK*h.r*.16+INK*h.g*.13*uK.w)*(.35+.65*uW.w);
float s=pos(vec2(vL.x,-vL.y-uB.y*.5))-uW.x,g=exp(-s*s/.030)*uW.y,lit=clamp(dot(n,L)/.62,.35,1.2);c*=.55+.45*lit;c+=(uC0*1.3+.10)*g*.55;c+=CY*t.r*(.24+1.5*exp(-pow((s+.13)/.13,2.))*uW.y)+YE*t.g*(.15+1.5*exp(-pow((s-.13)/.13,2.))*uW.y);c=mix(c,vec3(.90,.97,.98)*(.86+.3*g),t.b);
c+=(hash(floor(vL*4.))-.5)*.030*(.5+g);{float y=abs(vL.y),h0=.030*uB.x*2.,k=1.-smoothstep(h0-.6,h0+.6,y),rb=.5+.5*cos(vL.x*6.2832/(uB.x*2.)*46.);c=mix(c,uC0*(.16+.42*rb*smoothstep(0.,h0*.4,y)*(1.-smoothstep(h0*.6,h0,y)))+.01,k);c+=ED*(.42*exp(-abs(y-h0-.6)/.7)+.55*exp(-y/.8))*edgeLamp(vL);}vec2 nv=vec2(rr(vL+vec2(.5,0.),uB.xy+uB.z,uB.w+uB.z)-d,rr(vL+vec2(0.,.5),uB.xy+uB.z,uB.w+uB.z)-d);c+=ED*exp(-abs(d+.9)/.8)*edgeLamp(vL)*(cut(vec2(nv.x,-nv.y))*.35+cut(nv)*.75+.05);gl_FragColor=vec4(c*a,a);}`,
  /* 着色器里的注释（写在字符串里会跟着进包，搬出来；「」是它说的那一段的开头）
   「float f=fract(y3.),b=smo」三张透明的板叠着，每张的边都亮 */
  side: LIB + `uniform vec3 uI;void main(){vec3 n=normalize(vN);float l=.35+.65*max(dot(n,L),0.),y=vU.y;vec3 c;if(uI.x>.5){float f=fract(y*3.),b=smoothstep(.05,.22,f)*(1.-smoothstep(.62,.95,f));c=uC0*.10+ED*mix(b,.45,clamp(length(vec2(dFdx(y),dFdy(y)))*4.5,0.,1.))*uW.w*(.10+.55*l*l);}else{c=uC0*(.20+.55*l)*(1.-.4*y);c+=mix(CY,ED,.35)*(.60*exp(-y/.30)+.08)*uW.w*(l*l*.8+.8*max(uW.w-1.,0.));}gl_FragColor=vec4(c,1.);}`,
  /* 露在口子外面的那一截卡 */
  out: LIB + `void main(){vec2 l=vL;vec3 b=uC0*.5;vec4 c=vec4(0.);if(uA[0].z>0.){c=pic(uP0,uA[0],uQ[0],l,b);c.a*=uN.x;}if(uA[1].z>0.){vec4 e=pic(uP1,uA[1],uQ[1],l,b);e.a*=uN.y;c=mix(c,e,e.a);c.a=max(c.a,e.a);}c.rgb*=.96;gl_FragColor=vec4(c.rgb*c.a,c.a);}`,
  /* 着色器里的注释（写在字符串里会跟着进包，搬出来；「」是它说的那一段的开头）
   「void main(){float W=uB.x」uCl：清点那两页没有第一页的字和印；多透
   「vec2 e=vec2(dFdx(d),dFdy」沿口磨过一道斜边，隔着它看，底下的线往里弯
   「vec3 env=texture2D(uD,ve」板子自己：烟色，靠边更亮，底下的地透上来一点
   「c+=(CYk3.r+YEk3.g).085+v」再下面一张卡
   「vec3 wa=mix(uC0,CY,.55);」江和街
   「float go=uW.z,on=smooths」路线：光从起点流到终点，走到头上最亮
   「vec2 lp=vL+uVd.xy4.+bend」照片在夹层里：影子落在深的那层，光泽从它上面整片走过去
   「float s=pos(vL),r=s-uW.x」面上的网：正着看只有一点灰，斜着对上灯才分出青和黄
   「c=1.-.26nm-.20kpuF_lowsm」站名和机读码底下沉一点
   「c=1.-.50sh(1.-t.b);c=mix」字：磨白的，影子掉在下一层
   「{float rd=length(vL-uSt.」印：荧光墨。没照到只有一点影子，亮带走过以后一直亮着
   「seal=mix(seal,smoothstep」湿的时候墨是满的，还会反光
   「float lit=smoothstep(-.0」uK.w 印盖了几成：0 还没盖，只有一圈细虚线等着
   「float tube=smoothstep(-.」面上的反光：硬边的一条灯管，旁边一条细的
   「c+=EDexp(-abs(d+.7)/.6)(」沿口 */
  page: LIB + `uniform float uF_low;uniform float uWt;uniform vec2 uTl;uniform vec2 uCl;void main(){float W=uB.x*2.,d=leaf(vL),a=cover(d);if(a<=0.)discard;vec3 n=normalize(vN);
vec2 e=vec2(dFdx(d),dFdy(d)),mx_=vec2(leaf(vL+vec2(.5,0.))-d,leaf(vL+vec2(0.,.5))-d)*2.;float bev=smoothstep(-.012*W,0.,d);vec2 bend=-mx_*bev*bev*.030*W;
vec2 l1=vL+uVd.xy*2.4+bend*.5,l2=vL+uVd.xy*8.+bend*.45,l3=vL+uVd.xy*24.+bend*1.6;
vec3 t=four(uT,st(vL)).rgb;t.rg=four(uT,st(l1)).rg;vec3 g=four(uG,st(l2)).rgb,m=four(uM_,st(l2)).rgb,h=texture2D(uH,st(l2)).rgb,k3=four(uT,vec2(1.-st(l3).x,st(l3).y)).rgb;float seal=four(uG,st(vL)).g,sh=four(uT,st(vL+vec2(-.9,-1.4)+uVd.xy*3.)).b;
float kp=1.-uCl.x;g*=kp;m*=kp;h.rg*=kp;seal*=kp;sh*=kp;float rl_=cut(mx_),lamp=edgeLamp(vL),disc=kp*uK.w*(1.-smoothstep(.90,.95,length(vL-uSt.xy)/uSt.z)),nm=kp*uF_low*(1.-smoothstep(-.03*W,.055*W,rr(vL-vec2(-.262*W,uB.y*.435),vec2(.200*W,uB.y*.275),.05*W)));t.rg*=1.-.80*nm;
vec3 env=texture2D(uD,vec2(gl_FragCoord.x/uZ.x,1.-gl_FragCoord.y/uZ.y)).rgb;vec3 c=uC0*vec3(.20,.31,.38)+.008+env*.52;c+=(uC0*.72+CY*.13)*exp(d/(.10*W))*lamp*(.30+.70*min(rl_,1.));c+=ED*.16*exp(d/(.026*W))*lamp*rl_;c+=uC0*.16*(1.-smoothstep(-.8,.6,pos(vL)));
c+=(CY*k3.r+YE*k3.g)*.085+vec3(.5,.7,.75)*k3.b*.022;
vec3 wa=mix(uC0,CY,.55);c=mix(c,c*.46+wa*.115,m.g);c+=wa*m.b*.56*(1.-.6*disc);c+=vec3(.66,.88,.94)*m.r*.40*(1.-.65*disc)*(1.-.62*nm);
float go=uW.z,on=smoothstep(h.b-.004,h.b+.010,go),head=exp(-abs(go-h.b)*34.)*step(go,1.02);vec3 rl=mix(INK,vec3(1.,1.,.86),.45);float hid=1.-.72*disc;c+=INK*h.r*on*(.44+1.1*head)*hid;c=mix(c,uC0*1.15+.13,g.r*(1.-on)*.75);c=mix(c,vec3(.03,.075,.07),g.b*mix(.6,1.,on));c=mix(c,rl*(1.+.6*head),g.r*on*hid);
c*=1.-.40*disc*smoothstep(-.02,.20,uW.x-pos(vL));
vec2 lp=vL+uVd.xy*4.+bend;float cs=cards(lp)*.9;c*=1.-.62*cs;vec4 q;float pk=0.;if(uA[0].z>0.){q=pic(uP0,uA[0],uQ[0],lp,uC0*.5);q.a*=uN.x;c=mix(c,q.rgb*.95,q.a);pk=q.a;}if(uA[1].z>0.){q=pic(uP1,uA[1],uQ[1],lp,uC0*.5);q.a*=uN.y;c=mix(c,q.rgb*.95,q.a);pk=max(pk,q.a);}
if(uF_low>.5){float q2=slab(vP.xy,0.,1.5)*uO.w;c*=1.-.62*q2;}
float s=pos(vL),r=s-uW.x,b=n.y*.9-n.x*.35,ga=s+b+uK.y,ph=1.-.80*pk;float cy_=.34+.70*exp(-pow((ga+.20)/.19,2.))+1.5*uW.y*exp(-pow((r+.12)/.12,2.)),ye_=.24+.66*exp(-pow((ga-.20)/.19,2.))+1.5*uW.y*exp(-pow((r-.12)/.12,2.));c+=(CY*t.r*cy_+YE*t.g*ye_)*.62*ph*(1.-.75*disc);
c*=1.-.26*nm-.20*kp*uF_low*smoothstep(.80,.86,vL.y/uB.y)*(1.-smoothstep(.93,.97,vL.y/uB.y));
c*=1.-.50*sh*(1.-t.b);c=mix(c,vec3(.97,1.,1.),t.b);
{float rd=length(vL-uSt.xy)-uSt.z*.974,an=fract(atan(vL.y-uSt.y,vL.x-uSt.x)/6.2832*60.);c+=vec3(.62,.80,.84)*.30*kp*(1.-uK.w)*exp(-rd*rd/.5)*smoothstep(.0,.06,an)*(1.-smoothstep(.55,.61,an));}seal*=uK.w;h.g*=uK.w;seal=mix(seal,smoothstep(.04,.45,seal),uWt*.8);{float up=uTl.x/W,q=length(vL-uSt.xy-vec2(.46,.62)*uTl.x*.75)/W-uSt.z/W*1.085;c*=1.-kp*uTl.y*(.62-.9*up)*(1.-smoothstep(-.012-up*.30,.012+up*.30,q));}float lit=smoothstep(-.02,.20,uW.x-pos(vL)),hot=exp(-pow((uW.x-pos(vL)-.10)/.13,2.))*uW.y;c+=INK*h.g*(.36+.75*uWt)*lit*(1.-seal);c=mix(c,mix(uC0*.9+.10,INK*(1.16-.10*smoothstep(-.35,.55,pos(vL))+.4*hot)+vec3(.30,.32,.42)*uWt*(.55+.8*exp(-pow((pos(vL-uSt.xy)+.10-.25*(1.-uWt))/.06,2.))),lit),seal*mix(.34,.97,lit));
float tube=smoothstep(-.105,-.095,ga)*(1.-smoothstep(.06,.10,ga)),thin=smoothstep(.128,.132,ga)*(1.-smoothstep(.142,.150,ga)),sw=exp(-r*r/.010)*uW.y+exp(-pow((s-uGw.x)/.12,2.))*uGw.y;c+=vec3(.72,.92,1.)*(tube*.055+thin*.075+sw*.30);
c+=ED*exp(-abs(d+.7)/.6)*(.05+1.05*lamp*rl_);c+=ED*.16*exp(-abs(d+.012*W)/.6)*lamp*rl_;c+=(hash(gl_FragCoord.xy)-.5)/160.;c*=under(vL.y);a*=uCl.y;gl_FragColor=vec4(c*a,a);}`,
  /* 前面各站的那几页和清点那一页：和 page 同一份算式，去掉江、路线、照片、印、站名（在这几页上都是零），连盖在上面的面板一次画完。uGl：要不要面板；uAr：各站的图、章、字那一层（uG，已经乘好） */
  bare: LIB + `uniform float uF_low;uniform float uGl;uniform vec2 uCl;uniform float uAr;void main(){float W=uB.x*2.,d=leaf(vL),a=cover(d);if(a<=0.)discard;vec3 n=normalize(vN);vec2 mx_=vec2(leaf(vL+vec2(.5,0.))-d,leaf(vL+vec2(0.,.5))-d)*2.;float bev=smoothstep(-.012*W,0.,d);vec2 bend=-mx_*bev*bev*.030*W;
vec2 l1=vL+uVd.xy*2.4+bend*.5,l3=vL+uVd.xy*24.+bend*1.6;vec3 t=four(uT,st(l1)).rgb,k3=vec3(0.);t.b=four(uT,st(vL)).b;if(uLt<.5)k3=four(uT,vec2(1.-st(l3).x,st(l3).y)).rgb;float rl_=cut(mx_),lamp=edgeLamp(vL);
vec3 env=texture2D(uD,vec2(gl_FragCoord.x/uZ.x,1.-gl_FragCoord.y/uZ.y)).rgb;vec3 c=uC0*vec3(.20,.31,.38)+.008+env*.52;c+=(uC0*.72+CY*.13)*exp(d/(.10*W))*lamp*(.30+.70*min(rl_,1.));c+=ED*.16*exp(d/(.026*W))*lamp*rl_;c+=uC0*.16*(1.-smoothstep(-.8,.6,pos(vL)));c+=(CY*k3.r+YE*k3.g)*.085+vec3(.5,.7,.75)*k3.b*.022;
if(uF_low>.5)c*=1.-.62*slab(vP.xy,0.,1.5)*uO.w;float s=pos(vL),r=s-uW.x,b=n.y*.9-n.x*.35,ga=s+b+uK.y,cy_=.34+.70*exp(-pow((ga+.20)/.19,2.))+1.5*uW.y*exp(-pow((r+.12)/.12,2.)),ye_=.24+.66*exp(-pow((ga-.20)/.19,2.))+1.5*uW.y*exp(-pow((r-.12)/.12,2.));vec3 net=CY*t.r*cy_+YE*t.g*ye_;vec4 ar=vec4(0.);if(uAr>0.){ar=four(uG,st(vL));}c+=net*.62;c=mix(c,vec3(.97,1.,1.),t.b);c=c*(1.-ar.a)+ar.rgb*1.04;net*=1.-ar.a;
float tube=smoothstep(-.105,-.095,ga)*(1.-smoothstep(.06,.10,ga)),thin=smoothstep(.128,.132,ga)*(1.-smoothstep(.142,.150,ga)),sw=exp(-r*r/.010)*uW.y+exp(-pow((s-uGw.x)/.12,2.))*uGw.y;c+=vec3(.72,.92,1.)*(tube*.055+thin*.075+sw*.30);c+=ED*exp(-abs(d+.7)/.6)*(.05+1.05*lamp*rl_);c+=ED*.16*exp(-abs(d+.012*W)/.6)*lamp*rl_;c+=(hash(gl_FragCoord.xy)-.5)/160.;
vec3 g=net*.30+vec3(.72,.92,1.)*(tube*.075+thin*.10+sw*.30)+vec3(.90,1.,1.)*t.b*.55+uC0*.05;float u=under(vL.y),k=a*uCl.y;gl_FragColor=vec4((c*k*(1.-.09*a*uGl)+g*a*uGl)*u,k+.09*a*uGl*(1.-k));}`,
  /* 夹在卡里的东西：贴着下面那层，上面还隔着一层面板 */
  bit: LIB + `uniform float uI1;void main(){vec4 t=four(uT,vU);float W=uB.x*2.,d=leaf(vL);t.rgb*=1.03;t.rgb+=t.a*CY*.05*exp(d/(.05*W))*uW.w;t.rgb*=under(vL.y);gl_FragColor=t*uI1*cover(d);}`,
  /* 盖在它们上面的那层面板：烟色、网、口袋的刻线、一道反光 */
  glass: LIB + `void main(){float W=uB.x*2.,d=leaf(vL),a=cover(d);if(a<=0.)discard;vec3 n=normalize(vN),t=four(uT,st(vL)).rgb;t.rg=four(uT,st(vL+uVd.xy*2.4)).rg;float s=pos(vL),r=s-uW.x,b=n.y*.9-n.x*.35,ga=s+b+uK.y;vec3 c=(CY*t.r*(.17+.62*exp(-pow((ga+.20)/.19,2.))+1.5*uW.y*exp(-pow((r+.12)/.12,2.)))+YE*t.g*(.11+.58*exp(-pow((ga-.20)/.19,2.))+1.5*uW.y*exp(-pow((r-.12)/.12,2.))))*.30;
float tube=smoothstep(-.105,-.095,ga)*(1.-smoothstep(.06,.10,ga)),thin=smoothstep(.128,.132,ga)*(1.-smoothstep(.142,.150,ga));c+=vec3(.72,.92,1.)*(tube*.075+thin*.10+exp(-r*r/.010)*uW.y*.30);c+=vec3(.90,1.,1.)*t.b*.55;c+=uC0*.05;c*=under(vL.y);gl_FragColor=vec4(c*a,.09*a);}`,
  /* 贴纸：贴在面板上 */
  card: LIB + `uniform float uI1;void main(){vec4 t=four(uT,vU);t.rgb*=.95;gl_FragColor=t*uI1;}`,
  /* 圆章：一块透明的塑料，隔着它看得见底面的荧光墨。uTp 0 底面 1 侧面的一圈圈 2 顶面 */
  /* 着色器里的注释（写在字符串里会跟着进包，搬出来；「」是它说的那一段的开头）
   「c=mix(c,vec4(INK.92,1.),」盖下去以后墨留在页上，章上只剩一点印子 */
  tool: LIB + `uniform float uTp;uniform float uTa;void main(){vec2 p=vL-uSt.xy;float W=uB.x*2.,r=uSt.z*1.085,d=length(p)-r,a=cover(d),f=max(dot(normalize(p+1e-4),vec2(-.34,-.94)),0.);vec4 c=vec4(0.);if(uTp<.5){float s=four(uG,st(vL)).g;c=vec4(uC0*.10,.30)*a;c=mix(c,vec4(INK*.92,1.),s*mix(.95,.06,uK.w));}else if(uTp<1.5){float k=exp(-abs(d+.8)/.9);c=vec4(ED*(.05+.34*f*f)*k,.16*k)*a;}else{float g=smoothstep(-.10,-.09,pos(p)+.12)*(1.-smoothstep(.05,.06,pos(p)+.12));c=vec4(vec3(.72,.92,1.)*(.035+.10*g),.07)*a;c+=vec4(ED,1.)*exp(-abs(d+.8)/.7)*(.16+.80*f*f)*a;}gl_FragColor=c*uTa;}`};

// 雨后的石板地：只画一次，留成一张贴图
/* 着色器里的注释（写在字符串里会跟着进包，搬出来；「」是它说的那一段的开头）
   「float lamp(vec2 q,float 」一道倒影：中间一根亮芯，外面一层很宽的晕，上下两头慢慢没了；风吹过的地方横着淡一截
   「c+=vec3(.6,.72,.8)step(.」石头里一点一点的云母
   「c+=S.42pow(max(0.,1.-len」天光在水膜上
   「vec2 o=(s-vec2(.5,.535))」护照周围压暗 */
const ROADFS = `precision highp float;uniform vec2 R;uniform float D,Z;uniform vec3 C,A,B;
float H(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)+Z);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(H(i),H(i+vec2(1.,0.)),f.x),mix(H(i+vec2(0.,1.)),H(i+1.),f.x),f.y);}
float fb(vec2 p){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*n2(p);p=mat2(1.6,1.2,-1.2,1.6)*p+3.7;a*=.5;}return s;}

float lamp(vec2 q,float x,float y0,float y1,float w){float u=(q.x-x*R.x)/w,v=smoothstep(y0-.16,y0+.12,q.y/R.y)*(1.-smoothstep(y1-.14,y1+.16,q.y/R.y)),br=.72+.28*n2(vec2(q.x*.02,q.y*.16));return (exp(-u*u)*.78*br+exp(-u*u*.10)*.22)*v;}
void main(){vec2 p=vec2(gl_FragCoord.x,gl_FragCoord.y)/D,s=p/R;float an=.115,ca=cos(an),sa=sin(an);vec2 q=vec2(ca*p.x+sa*p.y,-sa*p.x+ca*p.y),sz=vec2(172.,104.),g=q/sz;float row=floor(g.y);g.x+=.5*mod(row,2.)+.13*H(vec2(row,4.));vec2 id=vec2(floor(g.x),row),f=fract(g),e=min(f,1.-f)*sz;float d=min(e.x,e.y)+(n2(p*.35)-.5)*.7,gap=1.-smoothstep(.9,1.9,d),lip=smoothstep(1.6,2.4,d)*(1.-smoothstep(2.4,5.5,d));
float k=H(id+7.);vec2 tl=vec2(H(id+21.),H(id+53.))-.5;float gr=dot(C,vec3(.3,.5,.2));vec3 S=mix(vec3(gr),C,.55);float gn=H(floor(p*2.)),cl_=fb(p*.012+k*9.),mt=fb(p*.06+k*5.);
vec3 c=S*(.27+.13*k+.21*cl_)*(.93+.14*mt)+S*(gn-.5)*.030;c+=vec3(.6,.72,.8)*step(.9965,gn)*.10;
vec2 r=p+tl*vec2(12.,0.)+vec2((n2(p*vec2(.02,.07))-.5)*7.+(n2(p*vec2(.03,.30)+7.)-.5)*2.6,0.);float w=.80+.35*cl_;c+=(A*lamp(r,.085,.12,.50,9.)*.62+B*lamp(r,.885,.04,.38,11.)*.80+mix(A,B,.82)*lamp(r,.63,.82,1.06,13.)*.55)*.62*w;
c+=S*.42*pow(max(0.,1.-length((s-vec2(.24,.05))*vec2(.9,1.35))),2.)*(.8+.5*tl.y);
c*=1.-.55*gap;c+=S*.16*lip*step(f.y,.5);
vec2 o=(s-vec2(.5,.535))*vec2(1.,1.42);c*=.46+.54*smoothstep(.22,.72,length(o));c+=(H(gl_FragCoord.xy)-.5)/220.;gl_FragColor=vec4(max(c,0.),1.);}`;

// 小图：石板缩到很小，烟色塑料底下透上来的就是它
const SOFTFS = `precision highp float;uniform vec2 R;uniform sampler2D T;void main(){vec2 u=gl_FragCoord.xy/R;vec3 c=vec3(0.);for(int j=0;j<8;j++)for(int i=0;i<8;i++)c+=texture2D(T,u+(vec2(float(i),float(j))-3.5)/8./R).rgb;gl_FragColor=vec4(c/64.,1.);}`;
// 整张缩一半贴过去
const LAYFS = `precision highp float;uniform vec2 R;uniform sampler2D T;void main(){gl_FragColor=texture2D(T,gl_FragCoord.xy/R);}`;
const FLATVS = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';

const INKW = .62;   // 印和它的光晕占多大一块
const UNIT = ['uT', 'uG', 'uM_', 'uH', 'uP0', 'uP1', 'uD'];
// 先都交出去编，回头再一个个问成没成：问的那一下才要等
function begin(g, vs, fs, names, what) {
  const p = g.createProgram(), S = [[g.VERTEX_SHADER, vs], [g.FRAGMENT_SHADER, fs]].map(([type, src]) => { const s = g.createShader(type); g.shaderSource(s, src); g.compileShader(s); g.attachShader(p, s); return s; });
  names.forEach((n, i) => g.bindAttribLocation(p, i, n)); g.linkProgram(p); return { p, S, what };
}
function finish(g, { p, S, what }) {
  S.forEach((s) => { if (!g.getShaderParameter(s, g.COMPILE_STATUS)) throw new Error(`passport ${what}: ${g.getShaderInfoLog(s)}`); g.deleteShader(s); });
  if (!g.getProgramParameter(p, g.LINK_STATUS)) throw new Error(`passport ${what}: ${g.getProgramInfoLog(p)}`);
  return p;
}
const link = (g, ...a) => finish(g, begin(g, ...a));
// B：city-paint.js 画好的几张画布，加 Z 尺寸、tint 塑料的颜色、lamps 两种灯色、seed。画布传完就可以放掉。rest() 让出一帧
async function engine(g, B, rest, keep = () => {}) {
  if (!g.getExtension('OES_standard_derivatives')) throw new Error('passport: 没有 derivatives');
  const {W, H, E, sw, sh} = B.Z, P = {}, made = {tex: [], buf: []}, off = () => { made.tex.forEach(t => g.deleteTexture(t)); made.buf.forEach(b => g.deleteBuffer(b)); for (const k in P) g.deleteProgram(P[k].p); }, size = [g.canvas.width, g.canvas.height];
  keep(off);
  const jobs = Object.keys(FS).map((k) => begin(g, VS, FS[k], ['aP', 'aN', 'aU'], k));
  for (const job of jobs) { await rest(); const k = job.what, p = finish(g, job); g.useProgram(p); const u = {}; for (let i = 0, n = g.getProgramParameter(p, g.ACTIVE_UNIFORMS); i < n; i++) { const q = g.getActiveUniform(p, i), m = q.name.replace('[0]', ''), l = g.getUniformLocation(p, q.name); if (q.type === g.SAMPLER_2D) g.uniform1i(l, UNIT.indexOf(m)); else u[m] = [l, q.type]; } P[k] = {p, u}; }
  const blank = (w, h, data) => { const t = g.createTexture(); made.tex.push(t); g.activeTexture(g.TEXTURE7); g.bindTexture(g.TEXTURE_2D, t); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, w, h, 0, g.RGBA, g.UNSIGNED_BYTE, data); [[g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]].forEach(([k, v]) => g.texParameteri(g.TEXTURE_2D, k, v)); return t; };
  // 二维画布 → 贴图：走 getImageData，小程序和浏览器都认
  const tex = c => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; return blank(c.width, c.height, new Uint8Array(d.buffer, d.byteOffset, d.byteLength)); }, bind = (i, t) => { g.activeTexture(g.TEXTURE0 + i); g.bindTexture(g.TEXTURE_2D, t); };
  const put = ({A, I}) => { const m = {v: g.createBuffer(), i: g.createBuffer(), n: I.length}; made.buf.push(m.v, m.i); g.bindBuffer(g.ARRAY_BUFFER, m.v); g.bufferData(g.ARRAY_BUFFER, A, g.STATIC_DRAW); g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, m.i); g.bufferData(g.ELEMENT_ARRAY_BUFFER, I, g.STATIC_DRAW); return m; };
  const draw = (k, m, u, t) => { const q = P[k]; g.useProgram(q.p); for (const n in u) { const l = q.u[n]; if (!l) continue; const v = u[n]; l[1] === g.FLOAT ? g.uniform1f(l[0], v) : l[1] === g.FLOAT_VEC2 ? g.uniform2fv(l[0], v) : l[1] === g.FLOAT_VEC3 ? g.uniform3fv(l[0], v) : l[1] === g.FLOAT_VEC4 ? g.uniform4fv(l[0], v) : g.uniformMatrix3fv(l[0], false, v); } if (t) bind(0, t); g.bindBuffer(g.ARRAY_BUFFER, m.v); [[3, 0], [3, 12], [2, 24]].forEach(([n, o], i) => { g.enableVertexAttribArray(i); g.vertexAttribPointer(i, n, g.FLOAT, false, 32, o); }); g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, m.i); g.drawElements(g.TRIANGLES, m.n, g.UNSIGNED_SHORT, 0); };
  const SX = SEAL.x * W - W / 2, SY = SEAL.y * H, SR = SEAL.r * W * 1.085, ring = (a0, a1) => put(gridOf(48, 1, (a, b) => [SX + Math.cos(a * Math.PI * 2) * mx(a0, a1 * 1.003, b), SY + Math.sin(a * Math.PI * 2) * mx(a0, a1 * 1.003, b), 0], (a, b) => [a, b]));
  const TP = 12, TC = 6, r = W * .03, flat = (w, v0, v1, h) => put(gridOf(1, 1, (a, b) => [(a - .5) * w, mx(v0, v1, b), h], (a, b) => [a, b])), M = {desk: flat(W * 9, -W * 6, W * 6, -TP - TC), page: flat(W, 0, H, 0), bent: put(gridOf(8, 24, (a, b) => [(a - .5) * W, b * H, 0], (a, b) => [a, b])), out: flat(W * 1.1, H - 14, H * 1.75, -2.5), plate: flat(W + E * 2, 0, H + E, -TP), tool: ring(0, SR + 2), rim: ring(SR - 7, SR + 5), ink: put(gridOf(1, 1, (a, b) => [SX + (a - .5) * W * INKW, mx(Math.max(W * .02, SY - W * INKW / 2), Math.min(H, SY + W * INKW / 2), b), 0], (a, b) => [a, b])), front: flat(W + E * 2, 0, H + E, -TP - TC), spine: flat(W + E * 2 - 1, -5, 5, -TP - 1), block: put(rimOf(W / 2, H, r, 0, -TP)), shell: put(rimOf(W / 2 + E, H + E, r + E, -TP, -TP - TC))};
  // 一整张算好存起来：石板和它的小图。行从上往下排，和二维画布的贴图一个方向
  const tri = g.createBuffer(); made.buf.push(tri); g.bindBuffer(g.ARRAY_BUFFER, tri); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW);
  const bake = (w, h, fs, what, set) => { const t = blank(w, h, null), f = g.createFramebuffer(), p = link(g, FLATVS, fs, ['a'], what); g.bindFramebuffer(g.FRAMEBUFFER, f); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, t, 0); g.viewport(0, 0, w, h); g.disable(g.BLEND); g.useProgram(p); set((n) => g.getUniformLocation(p, n)); g.bindBuffer(g.ARRAY_BUFFER, tri); g.enableVertexAttribArray(0); g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0); g.drawArrays(g.TRIANGLES, 0, 3); g.bindFramebuffer(g.FRAMEBUFFER, null); g.deleteFramebuffer(f); g.deleteProgram(p); return t; };
  const shrink = (a) => { const p = link(g, FLATVS, LAYFS, ['a'], 'layer'); g.useProgram(p); g.uniform2f(g.getUniformLocation(p, 'R'), size[0], size[1]); g.uniform1i(g.getUniformLocation(p, 'T'), 0); bind(0, a); g.bindBuffer(g.ARRAY_BUFFER, tri); g.enableVertexAttribArray(0); g.disableVertexAttribArray(1); g.disableVertexAttribArray(2); g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0); g.drawArrays(g.TRIANGLES, 0, 3); g.deleteProgram(p); };
  // 画到一张贴图里：底是透明的。fine 先按两倍画再缩回来，细边才不起锯齿
  const target = (w, h, run) => { const t = blank(w, h, null), f = g.createFramebuffer(); g.bindFramebuffer(g.FRAMEBUFFER, f); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, t, 0); bind(7, null); g.viewport(0, 0, w, h); g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT); run([w, h]); g.bindFramebuffer(g.FRAMEBUFFER, null); g.deleteFramebuffer(f); return t; };
  const into = (run, fine) => { if (!fine || Math.max(...size) * 2 > g.getParameter(g.MAX_TEXTURE_SIZE)) return target(...size, run); const big = target(size[0] * 2, size[1] * 2, run), t = target(...size, () => { g.disable(g.BLEND); shrink(big); }); g.deleteTexture(big); made.tex.splice(made.tex.indexOf(big), 1); return t; };
  await rest(); const desk = bake(size[0], size[1], ROADFS, 'road', u => { g.uniform2f(u('R'), sw, sh); g.uniform1f(u('D'), size[1] / sh); g.uniform1f(u('Z'), (B.seed % 89) / 89); g.uniform3fv(u('C'), B.tint); g.uniform3fv(u('A'), B.lamps[0]); g.uniform3fv(u('B'), B.lamps[1]); });
  const soft = bake(26, 56, SOFTFS, 'soft', u => { bind(0, desk); g.uniform1i(u('T'), 0); g.uniform2f(u('R'), 26, 56); });
  await rest(); const none = blank(1, 1, new Uint8Array(4)), lines = tex(B.lines); await rest(); const front = tex(B.front), at = [];
  for (const c of [B.glow, B.deep, B.halo, ...[0, 1].map(i => B.pics[i] && B.pics[i].c)]) { if (c) await rest(); at.push(c ? tex(c) : none); } at.push(soft); at.forEach((t, i) => bind(i + 1, t));
  // 透明的图自己先乘好，不靠显卡的开关
  const soft4 = c => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; for (let i = 3; i < d.length; i += 4) { const a = d[i]; if (a < 255) for (let j = 1; j < 4; j++) d[i - j] = d[i - j] * a / 255; } return blank(c.width, c.height, new Uint8Array(d.buffer, d.byteOffset, d.byteLength)); };
  // 各站的那层：一条一条读、乘好、传，一格不做太多
  const slow = async (c, wait) => {
    const { width: w, height: h } = c, x = c.getContext('2d'), t = blank(w, h, null), n = Math.max(32, Math.ceil(h / 6));
    try { for (let y = 0; y < h; y += n) { const m = Math.min(n, h - y), d = x.getImageData(0, y, w, m).data; for (let i = 3; i < d.length; i += 4) { const a = d[i]; if (a < 255) { d[i - 3] = d[i - 3] * a / 255; d[i - 2] = d[i - 2] * a / 255; d[i - 1] = d[i - 1] * a / 255; } } g.activeTexture(g.TEXTURE7); g.bindTexture(g.TEXTURE_2D, t); g.texSubImage2D(g.TEXTURE_2D, 0, 0, y, w, m, g.RGBA, g.UNSIGNED_BYTE, new Uint8Array(d.buffer, d.byteOffset, d.byteLength)); await wait(); } } catch (e) { toss(t); throw e; }
    return t;
  };
  const toss = (t) => { const i = made.tex.indexOf(t); if (i >= 0) { made.tex.splice(i, 1); g.deleteTexture(t); } };
  // 平放的一样，(x, y) 是正中。网格里 y 是离中缝多远，上页要倒过来
  const card = (q, h, down) => put(gridOf(3, 6, (a, b) => { const x = (a - .5) * q.w, y = (b - .5) * q.h, co = Math.cos(q.r), si = Math.sin(q.r); return [q.x - W / 2 + x * co - y * si, (q.y + x * si + y * co) * (down ? 1 : -1), h]; }, (a, b) => [a, b])), thing = q => ({of: q.of, up: q.up, at: q.at, t: soft4(q.c), m: card(q.up ? {...q, y: q.y - H} : q, 1.2, !q.up)});
  const cards = (B.cards || []).map(q => ({x: q.x, y: q.y, t: soft4(q.c), m: card(q, 1.5)}));
  return {g, draw, bind, M, into, lines, desk, front, tex, slow, toss, thing, cards, clean: none, blank: none, none, pg: {}, front_: 0, last_: () => 1, fixed: [B.glow, B.halo].map((_, i) => at[i * 2]), soft, held: [], light: 0, off};
}

// o 里除了灯、照片、章，还有：a 上片几度（不给就照 q 算）、cam mv dark fall 出现和合上用、shade0 章还没到时先落下的影子 [多高, 多浓]、leaves 半空和翻过去的那几张、low 下页是第几张、
// blank 上片露着的是封面里子，最前面那一面、bg 石板那几个数、lay 清点的东西、cast shade 影子、hide 拿在手里的那样、hand 是不是手在翻
const NONE = [0, 1, 0], OFF = [0, 0], WHOLE = [0, 1], CLEAR = { uCl: [1, 1], uN: [0, 0], uTl: [0, 0] };
function scene(E_, B, F, o, px) {
  const { g } = E_, { W, H, E, sw, sh } = B.Z, q = o.q, a = (o.a == null ? mx(180, LIFT, q) : o.a) * RAD, P = o.cam || pose(o.v, a, B.Z), tr = P.tr || [0, 0, 0], mv = o.mv || { x: 0, y: 0, k: 1 }, ca = Math.cos(a), sa = Math.sin(a), V = P.R[2], uA = new Float32Array(8), uQ = new Float32Array(4);
  B.pics.forEach((c, i) => { if (o.hide === `photo-${i}`) return; uA.set([c.x - W / 2, c.y - o.slip[i] * W, c.w / 2, c.h / 2], i * 4); uQ.set([Math.cos(c.r), Math.sin(c.r)], i * 2); });
  px = px || [g.canvas.width, g.canvas.height]; g.viewport(0, 0, px[0], px[1]); g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA); g.disable(g.DEPTH_TEST); g.disable(g.CULL_FACE);
  const sc = (P.s || mx(F.s0, F.s, o.v)) * mv.k, see = (y, z) => { z = Math.max(.25, Math.abs(z)); return [-V[0] / z / 1.5, -y / z / 1.5, 0]; }, at = P.c || [mx(F.shut[0], F.open[0], o.v), mx(F.shut[1], F.open[1], o.v)];
  const u = {
    uS: [0, 0, 1, 0], uM: P.M, uTr: tr, uMv: 0, uLf: [0, 0, 0, 0], uLs: NONE, uGw: o.glow == null ? OFF : [mx(1.5, -1.1, o.glow), 1.6 * Math.sin(Math.PI * o.glow)], uCl: WHOLE, uGl: 0, uAr: 0, uLt: E_.light, uDk: o.dark || 0, ...ground({ ...o.bg, still: o.bg && o.bg.still }, B.Z), uFa: o.fall || [0, 0, 0, 0], uV: [sw / 2, sh / 2, EYE, sc], uC: [at[0] + mv.x, at[1] + o.dy * sh + o.jolt + mv.y], uB: [W / 2, H, E, W * .03], uA, uQ,
    uO: [ca, sa, sm(.7, 1, q), 1 - sm(.93, 1, q)], uW: [o.sweep, o.shine, o.flow, o.edge], uZ: px, uK: [1, .30, o.hit, o.seal], uWt: o.wet, uTl: o.shade0 || [o.high, o.tool], uC0: B.tint, uSt: [SEAL.x * W - W / 2, SEAL.y * H, SEAL.r * W], uN: o.show,
  };
  const lo = { ...u, uF: [1, 1, 0], uSg: [1, 1], uF_low: 1, uVd: see(V[1], V[2]) }, hi = { ...u, uF: [-1, ca, sa], uSg: [-1, 1], uF_low: 0, uVd: see(V[1] * ca - V[2] * sa, V[1] * sa + V[2] * ca) };
  const w = (v) => P.R.map((r) => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]), faces = (A) => { const c = w(fold(0, H / 2, 0, A)).map((v, i) => (v - tr[i]) * sc), n = w([0, Math.sin(A), Math.cos(A)]); return -n[0] * c[0] - n[1] * c[1] + n[2] * (EYE - c[2]) > 0; };
  return { o, lo, hi, V, see, faces, H, W, shut: a > 176 * RAD, inside: faces(a) };
}
const half = ({ draw, M }, k, up) => { draw('side', M.shell, { ...k, uI: [0, 0, 0] }); draw('plate', M.plate, k); draw('side', M.block, { ...k, uI: [1, 1, 1] }); if (up && k.uN[0] + k.uN[1] > 0) draw('out', M.out, k); };
// 第几个跨页刻的是什么：0 是照片和印，last_() 是清点，刻着口袋；别的只有网，各站、得到的、数、路线卡都垫它
const sheet = (E_, i) => (i === 0 && !E_.here ? E_.lines : i === E_.last_() ? E_.clean : E_.blank);
// 一面网，面板一起画完；上面还要放东西就先不盖面板。art 是各站的图、章、字
function plain({ draw, bind, M, fixed }, k, t, glass, m, art) { if (art) bind(1, art); draw('bare', m || M.page, { ...k, uGl: glass ? 1 : 0, uAr: art ? 1 : 0 }, t); if (art) bind(1, fixed[0]); }
// 夹进去的东西，再盖上一层面板。东西从口子滑进去，和照片插卡是同一个动作
const inside = ({ o }, up) => (o.lay || []).some((q) => !!q.up === up && q.on > 0 && q.of !== o.hide);
function bits({ g, draw, clean, M }, { o, W }, k, up, m) {
  if (m === M.bent && up) g.cullFace(g.BACK); // 上页的东西网格是倒着排的，和纸相反
  (o.lay || []).forEach((q) => { if (!!q.up === up && q.on > 0 && q.of !== o.hide) draw('bit', q.m, { ...k, uI1: q.on, uMv: (up ? 1 : -1) * q.lift / 170 * .055 * W }, q.t); });
  if (m === M.bent && up) g.cullFace(g.FRONT);
  if (!o.open) draw('glass', m || M.page, k, clean);
}
// 除了照片和印那一页，别的一整面，连同上面的东西和面板
function whole(E_, S, k, i, up, m) { const { o } = S, some = i === E_.last_() && inside(S, up); plain(E_, k, sheet(E_, i), !some && !o.open, m, E_.pg[i]); if (some) bits(E_, S, k, up, m); }
// 下页是第几张：第 0 张有字有印，别的只有网、章和口袋
function lower(E_, S) {
  const { draw, M, lines } = E_, { o, lo } = S, L = !o.hand && o.leaves && o.leaves[o.leaves.length - 1]; if (!o.low && !E_.here) { draw('page', M.page, { ...lo, uLs: o.cast || NONE }, lines); return; }
  const k = { ...lo, ...CLEAR, uLs: o.cast || NONE }; if (!o.hand && o.a == null) { const t = L ? L.t : 180, A = (180 - t) * RAD; k.uO = [Math.cos(A), Math.sin(A), 0, 1 - sm(.93, 1, t / (180 - LIFT))]; }
  whole(E_, S, k, o.low || 0, false);
}
// 半空和翻过去的那一张：正面是第 i 页的下半，背面是下一页的上半。自己翻的时候是硬的；手捏着才跟着手弯
function leaf(E_, S, L) {
  const { g, draw, M, lines } = E_, { o, lo, V, see, H, W } = S, mean = 180 - L.t - L.k * H / 2 / RAD, A = mean * RAD, cA = Math.cos(A), sA = Math.sin(A), bent = L.k || L.tw, m = bent ? M.bent : M.page;
  const k = { ...lo, uF: [-1, cA, sA], uF_low: 0, uLs: L.rest && o.shade ? o.shade : NONE, ...(bent && { uLf: [L.t * RAD, L.k, (L.tw || 0) / (W / 2), 1] }) }, vd = see(V[1] * cA - V[2] * sA, V[1] * sA + V[2] * cA), back = { ...k, ...CLEAR, uCl: [1, E_.pg[L.i + 1] ? 1 : .955], uSg: [-1, 1], uVd: vd }, face = { ...k, uSg: [1, -1], uVd: see(-V[1] * cA + V[2] * sA, V[1] * sA + V[2] * cA), ...((L.i || E_.here) && CLEAR) };
  const back_ = () => { if (L.i === -1 && !E_.here) draw('page', m, { ...k, uSg: [-1, 1], uN: o.hand ? o.show : [0, 0], uVd: vd }, lines); else whole(E_, S, back, L.i + 1, true, m); }, front = () => { if (L.i || E_.here) whole(E_, S, face, L.i, false, m); else draw('page', m, face, lines); };
  if (!bent) { if (S.faces(A)) back_(); else front(); return; }
  g.enable(g.CULL_FACE); const one = (f, run) => { g.cullFace(f); run(); }, both = [[g.BACK, front], [g.FRONT, back_]]; (L.k >= 0 ? both : both.reverse()).forEach((q) => one(...q)); g.disable(g.CULL_FACE);
}
const flying = (E_, S) => { if (S.inside) (S.o.leaves || []).forEach((L) => leaf(E_, S, L)); };
const desk = (E_, { lo, o }, only) => { if (!only) { if (E_.calm && E_.calm.skip) return; E_.last = lo; } const { draw, M, desk: t } = E_; draw('desk', M.desk, { ...lo, ...(o.fall && { uM: o.flat, uTr: [0, 0, 0] }), uOnly: only }, t); };   // calm.js 描轮廓的时候不要石板；换一个钟再画要用这一刻的摆法
// 书和它的影子；only 是只要影子不要石板，留着叠到石板上
function book(E_, S, only, bare) {
  const { draw, M, lines, front, cards } = E_, { o, lo, hi, inside, W } = S; if (!bare) desk(E_, S, only); draw('plate', M.spine, lo); half(E_, lo); if (!S.shut) lower(E_, S); // 合严了，里面那一页看不见
  if (inside) { half(E_, o.blank ? { ...hi, uN: [0, 0] } : hi, 1); if (o.blank) whole(E_, S, { ...hi, ...CLEAR }, -E_.front_, true); else if (E_.here) whole(E_, S, { ...hi, ...CLEAR }, 0, true); else draw('page', M.page, hi, lines); if (o.pop > 0 && !o.blank) cards.forEach((q) => { if (o.hide !== 'sticker') draw('card', q.m, { ...hi, uI1: cl(o.pop * 3), uS: [q.x - W / 2, -q.y, mx(1.28, 1, o.pop), 0] }, q.t); }); flying(E_, S); }
  else { draw('side', M.block, { ...hi, uI: [1, 1, 1] }); draw('side', M.shell, { ...hi, uI: [0, 0, 0] }); draw('front', M.front, hi, front); }
}
// 章在最上面
function seal(E_, lo, o) { const {draw, M} = E_; if (o.tool > 0) { const lay = (z, p, k = 1) => draw('tool', p === 1 ? M.rim : M.tool, {...lo, uS: [0, 0, 1, o.high + z], uTp: p, uTa: o.tool * k}); lay(.5, 0); for (let i = 0; i < 10; i++) lay(2 + i * 1.6, 1); lay(18, 2); } }
function shoot(E_, B, F, o) { const S = scene(E_, B, F, o); book(E_, S, 0); seal(E_, S.lo, o); }

// 书停着不动的时候先画成整图，每帧一遍画完：石板现算，书盖住的地方直接取图。a、b 两张按 mix 混，jolt 整本往下挪几个像素
function under(E_, S, a, b, mixed, jolt) {
  if (E_.calm && E_.calm.skip) { E_.calm.over(a); return; }   // 停着的时候描书的轮廓：不要石板
  const { g, draw, bind, M, fixed } = E_; bind(3, a); if (mixed > 0) bind(1, b); g.disable(g.BLEND);
  draw('desk', M.desk, { ...S.lo, uOnly: 2, uMx: mixed || 0, uJ: jolt || 0 }, E_.desk); g.enable(g.BLEND); bind(3, fixed[1]); if (mixed > 0) bind(1, fixed[0]); E_.last = S.lo;
}
// 只有石板，换一个钟、换个大小画一遍
function stone({ draw, bind, M, fixed, last, none, desk: t }, clk, R) { bind(3, none); draw('desk', M.desk, { ...last, uBg: [last.uBg[0], last.uBg[1], clk / 1000 % 3600, last.uBg[3]], uZ: R, uOnly: 2, uMx: 0, uJ: 0 }, t); bind(3, fixed[1]); }
// 盖章那一拍：没盖的和撞上那一下沿口全亮的，各一张。之后只有印那一块现算
function hold(E_, B, F, pop) { const o = {...at(STILL), tool: 0, pop}, one = (hit) => E_.into((px) => book(E_, scene(E_, B, F, {...o, hit}, px), 1), !hit); E_.held[0] = one(0); E_.held[1] = one(1); }
function press(E_, B, F, o) { const {draw, M, held} = E_, S = scene(E_, B, F, o), {lo} = S;
  under(E_, S, held[0], held[1], sm(0, .6, o.hit), o.jolt / B.Z.sh);
  if (o.tool > 0 || o.shade0) draw('cast', M.page, lo); if (o.seal > 0) draw('page', M.ink, lo, E_.lines); seal(E_, lo, o); }

/* 4.2 秒三拍：掀开（520～1330，到底轻轻一卡）；两张照片先后从口子插进去（1290、1430）；章压下来（3330），墨先湿亮再收，整本震一下 */
const HIT = 3330, LONG = 4200, STILL = 3050;
const rest = {q: 1, v: 1, dy: 0, sweep: 3, shine: 0, flow: 1.2, edge: 1, slip: [0, 0], show: [1, 1], seal: 1, wet: 0, hit: 0, tool: 0, high: 0, jolt: 0}, u01 = (t, a, b) => cl((t - a) / (b - a)), out = u => 1 - Math.pow(1 - u, 3), io = u => u < .5 ? 4 * u * u * u : 1 - Math.pow(2 - 2 * u, 3) / 2, bell = (t, a, w) => Math.exp(-(((t - a) / w) ** 2));
const at = t => { const h = t - HIT, s1 = out(u01(t, -90, 190)), s2 = out(u01(t, 230, 470)), q = io(u01(t, 520, 1330)), z = t - 1330, late = t > 1100; return {q: q + (z > 0 ? -.022 * Math.exp(-z / 75) * Math.sin(z / 34) : 0), v: io(u01(t, 470, 1360)), dy: .50 * (1 - s1 * .66 - s2 * .34), edge: .30 + .70 * sm(240, 560, t) + .8 * bell(t, 560, 130) + .45 * bell(t, 1400, 120), sweep: late ? mx(-1.15, 1.35, u01(t, 2050, 3050)) : t > 760 ? -1.15 : mx(-.70, .95, u01(t, 40, 740)), shine: late ? sm(2050, 2160, t) * (1 - sm(2840, 3050, t)) : 1 - sm(600, 740, t),
  flow: mx(-.05, 1.2, u01(t, 1420, 2450)), slip: [.14 * (1 - out(u01(t, 1290, 1620))), .14 * (1 - out(u01(t, 1430, 1760)))], show: [sm(1290, 1370, t), sm(1430, 1510, t)], seal: h >= 0 ? 1 : 0, wet: h < 0 ? 0 : 1 - sm(120, 800, h), hit: h < 0 ? 0 : Math.exp(-h / 90), tool: sm(3020, 3110, t) * (1 - sm(150, 330, h)), high: h < 0 ? 120 * (1 - Math.pow(u01(t, 3020, HIT), 2.4)) : 90 * Math.pow(u01(h, 80, 330), 2), jolt: h < 0 ? 0 : 4.5 * Math.exp(-h / 65) * Math.cos(h / 17)}; };

// 停在第二个跨页的那一张：书和影子，没有清点的东西，也还没盖上面板（open）。连翻那一段：壳和两片空白页，底下几张不动的都在里头
function hold2(E_, B, F, o) { E_.held[2] = E_.into((px) => book(E_, scene(E_, B, F, { ...o, open: 1 }, px), 1), true); }
function hold3(E_, B, F, o) { E_.held[3] = E_.into((px) => book(E_, scene(E_, B, F, o, px), 1), true); }
// 桌面和书没换姿势：贴整图，再现算会动的那几样。n 是 held 里第几张
function quick(E_, B, F, o, n) { const S = scene(E_, B, F, o); under(E_, S, E_.held[n]); return S; }

module.exports = { engine, shoot, hold, hold2, hold3, quick, stone, press, scene, lower, flying, bits, CLEAR, at, rest, LONG, HIT, STILL };
