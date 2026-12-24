// 纸本底下那块红绒布会动。从网页 book-bg.js 的 paper 那一段（85bab4f3）搬来，算法没有改；去掉了地图抽走那一下，小程序没有那张地图。
// 桌面还是只画一次的那张底图，每帧在同一遍里推它、照它：不另开画布，不加图。同样的数画出来一模一样
const { pass: PASS, press: PRESS, tally: TALLY } = require('./times.js');

/* uBg：落下以后几秒、盖到底以后几秒（没到是 -1）、钟、动不动。uBr：屏宽、屏高、省到第几档 */
const BG = `uniform vec4 uBg;uniform vec3 uBr;
float bh(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*7.13+p.y);}
float bn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(bh(i),bh(i+vec2(1.,0.)),f.x),mix(bh(i+vec2(0.,1.)),bh(i+1.),f.x),f.y);}
/* 离合着的那本多远、往哪边是外面 */
vec3 away(vec2 p){float r=uB.w+uB.z;vec2 b=vec2(uB.x+uB.z,(uB.y+uB.z)*.5)-r,c=p-vec2(0.,(uB.y+uB.z)*.5),o=c-clamp(c,-b,b);float l=length(o);return vec3(l-r,o/max(l,1e-3));}
/* 被压出去的绒毛：从书边往外飞、被空气拖慢、落下来躺住。每层一圈，每格一粒 */
float specks(vec2 p,float t,float n,float reach,float up,float sz){float s=0.;vec2 c=p-vec2(0.,(uB.y+uB.z)*.5),b=vec2(uB.x+uB.z,(uB.y+uB.z)*.5);for(int j=0;j<6;j++){float J=float(j),v=.45+.13*J,air=min(t,1.5*up*v),z=max(0.,150.*up*v*air-100.*air*air);vec2 q=c+vec2(0.,z*.42);float R=length(q),far=reach*v*(1.-exp(-t*3.4));vec2 u=abs(q)/max(R,1e-3);if(R-min(b.x/max(u.x,1e-3),b.y/max(u.y,1e-3))>far+10.)continue;float a=atan(q.y,q.x)/6.28318*n+J*.37;for(int i=-1;i<2;i++){float id=floor(a)+float(i),w=mod(id,n),h=bh(vec2(w,J*7.+3.)),g=bh(vec2(w+31.,J*5.+1.)),th=(id+.2+.6*h-J*.37)/n*6.28318;vec2 d=vec2(cos(th),sin(th));float e=min(b.x/max(abs(d.x),1e-3),b.y/max(abs(d.y),1e-3)),D=e-3.+reach*(.18+.82*g*g)*v*(1.-exp(-t*3.4)),r=sz*(.55+.9*h*h);float l=length(q-d*D);s+=smoothstep(r+.55,r-.35,l)*(.35+.65*g)*step(.18,h);}}return s*smoothstep(0.,.05,t);}
/* 一圈波：从书的边上往外走。x 推多少、y 这儿是上坡还是下坡、z 波走到这儿没有 */
vec3 wave(float d,float t,float sp,float amp,float dec){if(t<=0.||t>2.6)return vec3(0.);float r=t*sp*(1.-.12*t),w=20.+r*.20,x=(d-r+w*.6)/w,e=exp(-x*x)*exp(-t*dec)*smoothstep(-6.,10.,d+t*60.),a=(d-r)*.125;return vec3(sin(a)*e*amp,cos(a)*e,e);}
/* 书落下陷一下，四周起几道褶再平 */
float crease(vec2 p){vec3 a=away(p);vec2 c=p-vec2(0.,(uB.y+uB.z)*.5),u=normalize(c*vec2(.62,1.)+1e-3)*2.6;float tw=a.x*.0016;u=vec2(u.x-u.y*tw,u.y+u.x*tw);float n=bn(u*1.5+4.)*.7+bn(u*3.1+11.)*.3,r=1.-smoothstep(.0,.62,abs(n*2.-1.));return r*exp(-max(a.x,0.)/78.)*smoothstep(-8.,30.,a.x)*24.;}
vec3 cloth(vec2 q){if(uBg.w<=0.||uBr.z>2.5)return texture2D(uT,q).rgb;vec2 R=uBr.xy,x=q*R;float T=uBg.z,t=uBg.x,A=t>0.&&t<2.6&&uBr.z<1.5?smoothstep(0.,.08,t)*1.45*exp(-t*1.55)*(1.-smoothstep(2.,2.6,t)):0.;vec3 a=away(vP.xy);vec2 G=vec2(0.);if(A>.002&&a.x>-4.){float h=crease(vP.xy);G=vec2(crease(vP.xy+vec2(2.,0.))-h,crease(vP.xy+vec2(0.,2.))-h)*.5*A;}
vec3 w=wave(a.x,t,330.,6.,1.5)+wave(a.x,uBg.y,260.,5.,1.9);vec3 c=texture2D(uT,q+(G*7.+a.yz*w.x)/R).rgb;float s=clamp(dot(G,-L.xy)*1.5,-.42,.34)+w.y*dot(a.yz,L.xy)*.13;c*=1.+s;c*=1.-.34*exp(-max(a.x,0.)/20.)*A;
/* 一片宽光慢慢扫过，绒面顺着它亮一点 */float f=bn(x*vec2(.9,.16))*.5+bn(x*vec2(.23,1.1)+7.)*.5,b=dot(q,vec2(.82,.40))-(.55+.62*sin(T*.70-1.9));c*=1.+(exp(-b*b/.045)*(.22+.20*f)-.05);
/* 合上：绒毛往外倒一圈，再立起来 */float o=uBg.y;if(o>0.&&o<2.4&&a.x>-2.){float r=175.*(1.-exp(-o*3.4)),z=smoothstep(r+4.,r-22.,a.x)*exp(-max(o-.18,0.)*1.7)*(1.-smoothstep(1.8,2.4,o));vec2 d=vec2(-a.z,a.y);float n=bn(vec2(dot(vP.xy,d)*1.15,a.x*.10))*.6+bn(vec2(dot(vP.xy,d)*2.4,a.x*.22)+5.)*.4;c*=1.+z*(-dot(a.yz,L.xy)*.38+(n-.5)*.42);c*=1.-.16*exp(-pow((a.x-r)/13.,2.))*exp(-o*2.6);}return c;}
vec3 fluff(vec3 c){float t=uBg.y;if(t<=0.||t>1.9||uBg.w<=0.||uBr.z>.5)return c;vec3 a=away(vP.xy);if(a.x<-3.||a.x>190.)return c;return mix(c,vec3(1.,.70,.58),min(1.,specks(vP.xy,t,64.,170.,1.2,.85)*(1.-smoothstep(.7,1.8,t))*.42));}`;

// 每一段从整条的第几毫秒起：钟接着走，段和段之间光不跳
const FROM = { pass: 0, press: PASS.ms, tally: PASS.ms + PRESS.ms, home: PASS.ms + PRESS.ms + TALLY.ms };
// land、shut 过了多少毫秒，没到不写；clk 钟；still 减弱动态；save 省到第几档
const uni = ({ sw, sh }, { land, shut, clk = 0, still, save = 0 }) => ({ uBg: [land == null ? -1 : land / 1000, shut == null ? -1 : shut / 1000, still ? 0 : clk / 1000 % 3600, still ? 0 : 1], uBr: [sw, sh, save] });

// 从镜头边上飞进来：影子一直在它要落的地方，越来越小、越来越实；书越落越快，碰到桌面顿一下。[x, y, 弧度, 高, 往前栽几弧度]
function drop(t) {
  const { shade, land } = PASS, u = Math.max(0, Math.min(1, (t - shade - 90) / (land - shade - 90))), g = t - land, w = Math.min(1, u / .84), p = Math.pow(1 - w, 1.7), s = u < .84 ? 0 : (u - .84) / .16, air = u < 1 ? 1 : 0;
  const z = 700 * p + 74 * (1 - s * s) * Math.min(1, w * 3), b = g > 0 && g < 90 ? 4.5 * Math.sin(g / 90 * Math.PI) : 0;
  return [330 * p - 120 * p * (1 - p) * 2, -560 * p, .92 * p + .035 * (1 - s) * air + (g > 0 ? .006 * Math.exp(-g / 40) * Math.sin(g / 14) : 0), g > 0 ? b : z, .50 * p + .10 * (1 - s) * Math.min(1, w * 3) * air];
}

module.exports = { BG, FROM, uni, drop };
