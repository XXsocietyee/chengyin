// 纸本那本的着色器：淡虹彩的纸、发亮的线、湿墨。从网页 book.js（85bab4f3）整段搬来，算法没有改。桌面那块会动的绒布在 paper-bg.js。
// 去掉了结尾那张真实地图；盖印从叠第二张纸改成在同一遍里洇开，看着一样，少画一整页
const { LIB, FALL } = require('./print-gl.js');
const { BG } = require('./paper-bg.js');

/* 着色器里的注释（写在字符串里会跟着进包，搬出来；「」是它说的那一段的开头）
   「float flash(vec2 l){retu」扫过去的那道光：斜的，边很软 */
const L = LIB + `

float flash(vec2 l){return (l.x*.70+l.y*.72)/(uB.x*2.)+uW.w;}
vec3 rain(float s){return .5+.5*cos(6.2832*(s*1.05+vec3(0.,.33,.67)));}`;
const FS = {
  // uBg.w 给 2 只画影子有多深，停着时用（paper-rest.js）
  desk: L + FALL + BG + `uniform float uDk;void main(){vec3 c=cloth(vec2(gl_FragCoord.x/uZ.x,1.-gl_FragCoord.y/uZ.y));float W=uB.x*2.,h=uB.y+uB.z,d=.072*W;vec2 p=vP.xy;float a=span(p.x-.022*W,uB.x+uB.z,.026*W)*span(p.y-h*.5-d,h*.5,.026*W),b=slab(p,d,.024*W),t=span(p.x-.006*W,uB.x+uB.z,.012*W)*span(p.y-h*.5-.014*W,h*.5,.012*W);float k=1.-(1.-.50*a)*(1.-.50*b*(1.-a))*(1.-.35*t);k=air(p,k);if(uBg.w>1.5){gl_FragColor=vec4(vec3(k),1.);return;}c*=mix(vec3(1.),vec3(.20,.10,.22),k);c=fluff(c);c=mix(c,vec3(.02),uDk);gl_FragColor=vec4(c,1.);}`,
  /* 硬壳：里面只露窄窄一圈 */
  plate: L + `void main(){float d=rr(vL,uB.xy+uB.z,uB.w+uB.z),a=cover(d);vec2 l=vL-L.xy*2.;float e=smoothstep(-2.4,-.4,d),q=dot(normalize(vL-clamp(vL,-uB.xy+uB.w,uB.xy-uB.w)+1e-4),normalize(L.xy));vec3 c=vec3(.090,.026,.135)+vec3(.30,.22,.44)*e*max(q,0.);c*=1.-.55*cards(vL);gl_FragColor=vec4(c*a,a);}`,
  /* 封面：线自己发亮，光扫过去更亮 */
  front: L + `void main(){float d=rr(vL,uB.xy+uB.z,uB.w+uB.z),a=cover(d);vec3 c=four(uT,vU).rgb;float s=band(vec2(vL.x,abs(vL.y)-uB.y*.5),-vN),g=exp(-s*s/.028),l=max(c.r,max(c.g,c.b));c*=1.+l*(.35+2.1*g);c+=mix(vec3(.24,.16,.40),rain(s*1.6)*.42,.5)*g*(.20+l*.7);float lit=clamp(dot(normalize(-vN),L)/.62,.45,1.15);c*=lit;c+=vec3(.42,.34,.62)*smoothstep(-2.,-.5,d)*.5;gl_FragColor=vec4(c*a,a);}`,
  side: L + `uniform vec3 uI;void main(){vec3 n=normalize(vN);float l=.50+.62*max(dot(n,L),0.)+.22*max(n.z,0.);vec3 c=uI*l;if(uI.x>.5)c*=.88+.12*step(.5,fract(vU.y*5.));else c+=vec3(.20,.15,.32)*smoothstep(.72,1.,1.-vU.y);gl_FragColor=vec4(c,1.);}`,
  under: L + `void main(){float d=rr(vL,uB.xy-.6,uB.w),a=cover(d);gl_FragColor=vec4(vec3(.66,.64,.76)*a,a);}`,
  /* 着色器里的注释（写在字符串里会跟着进包，搬出来；「」是它说的那一段的开头）
   「vec3 c=(uBr.z>1.5&&uWt.z」省到第二档：空中的纸翻得快，每点只取一次
   「float got=1.;if(uF_low>.」印的那一块：没盖的时候是一圈虚线，盖下去从章底下往外洇开。uSe：圆心、洇到多远；远得没边就是盖好了
   「float pa=smoothstep(.42,」纸是亮的，墨是哑的
   「if(uWt.x>0.){float h=1./」湿墨：边上鼓起来一点，亮；中间一片反光慢慢退 */
  page: L + `uniform vec2 uGw;uniform vec3 uBr;uniform float uF_low;uniform sampler2D uFo;uniform sampler2D uPl;uniform vec4 uPt;uniform vec3 uSe;uniform vec4 uWt;
float hs(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5);}float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hs(i),hs(i+vec2(1.,0.)),f.x),mix(hs(i+vec2(0.,1.)),hs(i+1.),f.x),f.y);}
void main(){float W=uB.x*2.,d=rr(vL,uB.xy,uB.w),a=cover(d),y=abs(vL.y)/W;if(uWt.z*(gl_FrontFacing?1.:-1.)<0.)discard;vec2 pu=vec2(vL.x/W+.5,vL.y/(uB.y*2.)+.5);vec3 c=(uBr.z>1.5&&uWt.z!=0.?texture2D(uT,pu):four(uT,pu)).rgb,n=normalize(vN);if(uWt.w>.5)n=-n;float got=1.;if(uF_low>.5&&uSe.z<1e4){vec2 q=(pu-uPt.xy)/uPt.zw;if(q.x>0.&&q.y>0.&&q.x<1.&&q.y<1.){got=uSe.z<=0.?0.:1.-smoothstep(uSe.z-5.,uSe.z,distance(vL,uSe.xy)+(ns(vL*.32)-.5)*5.);c=mix(four(uPl,q).rgb,c,got);}}
float lam=clamp(dot(n,L),0.,1.)/uK.x;c*=mix(1.,min(lam,1.25),.62);c*=1.-.30*exp(-y/.007)-.10*exp(-y/.034);
float s=band(vL,n),g=exp(-s*s/.050);c*=mix(vec3(1.),.86+.28*rain(s),uW.z);c*=.975;float pa=smoothstep(.42,.84,dot(c,vec3(.3,.5,.2)));c+=(vec3(1.03,1.02,1.)-c)*g*uW.y*(.16+1.05*pa);
{float f=flash(vL),e=exp(-f*f/.016),w=exp(-f*f/.045),m=texture2D(uFo,vec2(vL.x/W+.5,vL.y/(uB.y*2.)+.5)).r;float ink=smoothstep(.40,.62,dot(c,vec3(.3,.5,.2)));c*=1.-.13*uK.y*(1.-w);c+=(1.05-c)*e*.72*pa;vec3 hu=rain(f*1.5+vL.x/W*.5+.55);hu=vec3(.10,.08,.16)+hu*vec3(.86,.72,.92);c=mix(c,hu,clamp(m*1.25*w,0.,.74)*ink);c*=mix(vec3(1.),.92+.15*hu,w*.6);}
if(uWt.x>0.){float h=1./640.,m=texture2D(uFo,pu).g,gx=texture2D(uFo,pu+vec2(h,0.)).g-texture2D(uFo,pu-vec2(h,0.)).g,gy=texture2D(uFo,pu+vec2(0.,h*.8)).g-texture2D(uFo,pu-vec2(0.,h*.8)).g;float ed=max(0.,-(gx*L.x+gy*L.y)),bl=ns(vL*.11+3.);float dry=smoothstep(uWt.x-.25,uWt.x+.12,bl*.7+.15);float wt=uWt.x*got*m*(1.-dry*.8);float q=(vL.x*.6+vL.y*.8)/W-.62,sh=exp(-q*q*26.);c*=1.-.34*wt;c+=vec3(.80,.86,1.)*wt*(ed*1.1+sh*(.10+.62*smoothstep(.35,.8,bl)));}
float k=cards(vL);if(uF_low>.5){float q=slab(vP.xy,0.,1.5)*uO.w;k=1.-(1.-k)*(1.-.56*q);}c*=mix(vec3(1.),vec3(.34,.31,.52),k*.86);
c*=1.-.06*smoothstep(-1.6,0.,d);c+=.05*smoothstep(-1.8,-.4,d)*step(vL.x+vL.y,0.);c*=uWt.y>0.?uWt.y:1.;{float gq=(vL.x*.35+vL.y*.94)/W-uGw.x;c+=(vec3(1.04,1.03,1.)-c)*exp(-gq*gq/.014)*uGw.y*.62;}c*=mix(vec3(.62,.56,.72),vec3(1.),under(vL.y)*1.6-.6);gl_FragColor=vec4(c*a,a);}`,
  card: L + `uniform float uI1;uniform float uA1;uniform float uSd;void main(){vec4 t=four(uT,vU);vec3 n=normalize(vN);if(uSd<0.)n=-n;t.rgb*=under(vL.y);float s=band(vL,n),g=exp(-s*s/.050),lam=clamp(dot(n,L),0.,1.)/uK.x;t.rgb*=mix(1.,min(lam,1.2),.45);t.rgb+=(t.a-t.rgb)*g*uI1;float f=flash(vL);t.rgb+=(t.a-t.rgb)*exp(-f*f/.016)*.34;gl_FragColor=t*uA1;}`,
};
// 桌面：一块饱和的颜色，中间亮，四周深，加一点点抖动，不出色带
const FIELD = `precision highp float;uniform vec2 R;uniform vec3 uC;float h(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*7.13+p.y);}
void main(){vec2 p=gl_FragCoord.xy/R,q=vec2((p.x-.5)*.95,p.y-.42);float e=dot(q,q),v=1.05-.95*e/(e+.55);gl_FragColor=vec4(uC*vec3(v,pow(v,1.7),pow(v,1.7))+(h(gl_FragCoord.xy)-.5)/255.,1.);}`;

module.exports = { FS, FIELD };
