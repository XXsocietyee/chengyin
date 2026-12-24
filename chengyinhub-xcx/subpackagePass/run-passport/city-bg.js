// 城市那本底下会动的石板：砖上的霓虹倒影一直往下流，砖缝里也有光走过；书落下时倒影晃开；合上时整条街灭一下再亮，水珠被压出去。
// 着色器从网页 book-bg.js（85bab4f3）搬来，没有改算法，只留城市这一套；地图那一屏没搬。底图是 city-gl.js 烘好的石板，不另加图。
// uBg：落下以后几秒、盖到底以后几秒（没到是 -1）、钟、活不活；uBr：屏宽、屏高；uFa：书在半空 x、y、转了多少、离桌多高；uLt：省着画到第几档
/* 着色器里的注释（写在字符串里会跟着进包，搬出来；「」是它说的那一段的开头）
   「vec3 away(vec2 p){float 」离合着的那本多远、往哪边是外面
   「float bgk(vec2 p,float k」半空那本投下来的影子：越高越大、越淡、越偏；落到底就换成原来那一片
   「float specks(vec2 p,floa」被压出去的水珠：从书边往外飞、被空气拖慢、落下来躺住。每层一圈，每格一粒
   「float a=atan(q.y,q.x)/6.」这一圈还没飞到这儿
   「vec3 wave(float d,float 」一圈波：从书的边上往外走。x 推多少、y 上坡还是下坡、z 波走到这儿没有 */
const NOISE = `uniform vec4 uBg;uniform vec2 uBr;uniform vec4 uFa;
float bh(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*7.13+p.y);}
float bn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(bh(i),bh(i+vec2(1.,0.)),f.x),mix(bh(i+vec2(0.,1.)),bh(i+1.),f.x),f.y);}
vec3 away(vec2 p){float r=uB.w+uB.z;vec2 b=vec2(uB.x+uB.z,(uB.y+uB.z)*.5)-r,c=p-vec2(0.,(uB.y+uB.z)*.5),o=c-clamp(c,-b,b);float l=length(o);return vec3(l-r,o/max(l,1e-3));}
float bgk(vec2 p,float k){if(uFa.w<=0.)return k;float z=uFa.w,h=uB.y+uB.z,c=cos(uFa.z),s=sin(uFa.z);vec2 q=p-uFa.xy-vec2(.723,.975)*z-vec2(0.,h*.5);q=vec2(c*q.x+s*q.y,-s*q.x+c*q.y);float r=9.+z*.13,m=.88/(1.+z*.0016)*span(q.x,uB.x+uB.z,r)*span(q.y,h*.5,r);return mix(m,max(k,m),smoothstep(12.,0.,z));}
float specks(vec2 p,float t,float n,float reach,float up,float sz){float s=0.;vec2 c=p-vec2(0.,(uB.y+uB.z)*.5),b=vec2(uB.x+uB.z,(uB.y+uB.z)*.5);for(int j=0;j<6;j++){if(uLt>.5&&j>1)break;float J=float(j),v=.45+.13*J,air=min(t,1.5*up*v),z=max(0.,150.*up*v*air-100.*air*air);vec2 q=c+vec2(0.,z*.42);float R=length(q),far=reach*v*(1.-exp(-t*3.4));vec2 u=abs(q)/max(R,1e-3);if(R-min(b.x/max(u.x,1e-3),b.y/max(u.y,1e-3))>far+10.)continue;float a=atan(q.y,q.x)/6.28318*n+J*.37;for(int i=-1;i<2;i++){float id=floor(a)+float(i),w=mod(id,n),h=bh(vec2(w,J*7.+3.)),g=bh(vec2(w+31.,J*5.+1.)),th=(id+.2+.6*h-J*.37)/n*6.28318;vec2 d=vec2(cos(th),sin(th));float e=min(b.x/max(abs(d.x),1e-3),b.y/max(abs(d.y),1e-3)),D=e-3.+reach*(.18+.82*g*g)*v*(1.-exp(-t*3.4)),r=sz*(.55+.9*h*h);float l=length(q-d*D);s+=smoothstep(r+.55,r-.35,l)*(.35+.65*g)*step(.18,h);}}return s*smoothstep(0.,.05,t);}
vec3 wave(float d,float t,float sp,float amp,float dec){if(t<=0.||t>2.6)return vec3(0.);float r=t*sp*(1.-.12*t),w=20.+r*.20,x=(d-r+w*.6)/w,e=exp(-x*x)*exp(-t*dec)*smoothstep(-6.,10.,d+t*60.),a=(d-r)*.125;return vec3(sin(a)*e*amp,cos(a)*e,e);}`;
/* 着色器里的注释（写在字符串里会跟着进包，搬出来；「」是它说的那一段的开头）
   「if(uLt<2.5){vec2 h=vec2(」砖缝：比两边暗的细线，里面积着一线水，映着离它近的那盏灯
   「float b=uBg.y;if(b>0.&&b」眨眼：灭一下，亮回来时稍微过一点 */
const CITY = `float sat(vec3 c){return max(c.r,max(c.g,c.b))-min(c.r,min(c.g,c.b));}
vec3 bg(vec2 q){vec2 R=uBr.xy,x=q*R;vec3 c=texture2D(uT,q).rgb;if(uBg.w<=0.)return c;float T=uBg.z;vec3 a=away(vP.xy),w=wave(a.x,uBg.x,400.,1.5,1.05)+wave(a.x,uBg.y,340.,1.3,1.5);
float n=bn(vec2(x.y*.030-T*.85,2.))-.5,m=bn(vec2(x.y*.085-T*1.7,7.))-.5;vec2 o=vec2(n*15.+m*3.+w.x*15.,w.y*4.);vec3 d=texture2D(uT,q+o/R).rgb;float k=smoothstep(.035,.16,max(sat(c),sat(d)));vec3 e=mix(c,d,k);float l=bn(vec2(x.x*.018,x.y*.013-T*.42))*.75+bn(vec2(x.x*.05+9.,x.y*.045-T*1.1))*.45;e*=mix(1.,.52+.95*l,k);
if(uLt<2.5){vec2 h=vec2(2.6,0.)/R;float g=dot(c,vec3(.33)),v=.25*dot(texture2D(uT,q+h.xy).rgb+texture2D(uT,q-h.xy).rgb+texture2D(uT,q+vec2(0.,2.6/R.y)).rgb+texture2D(uT,q-vec2(0.,2.6/R.y)).rgb,vec3(.33)),j=smoothstep(.006,.030,v-g),p=pow(bn(vec2(x.x*.011+x.y*.004,x.y*.014-T*.50)),2.5)*2.2;vec3 nc=mix(vec3(.78,.86,.16),vec3(.10,.82,.90),smoothstep(.18,.55,q.x));e+=nc*j*(p*.70+w.z*1.3);
e+=nc*max(w.y,0.)*w.z*.075;}e*=1.+w.y*.16;
float b=uBg.y;if(b>0.&&b<1.4)e*=1.-.84*smoothstep(.02,.07,b)*(1.-smoothstep(.13,.24,b))+.55*smoothstep(.16,.26,b)*exp(-max(b-.26,0.)*5.);return e;}
vec3 bgd(vec3 c){float t=uBg.y;vec3 a=away(vP.xy);if(t<=0.||t>1.6||uBg.w<=0.||a.x<-3.||a.x>210.)return c;return c+vec3(.45,.90,.95)*specks(vP.xy,t,70.,190.,1.3,.8)*(1.-smoothstep(.6,1.5,t))*.5;}`;

// land、shut 是过了多少毫秒，没到不写；clk 是一直走的钟；still 减弱动态，就是原来那张不动的
const ground = ({ land, shut, clk = 0, still = false }, { sw, sh }) => ({ uBg: [land == null ? -1 : land / 1000, shut == null ? -1 : shut / 1000, still ? 0 : clk / 1000 % 3600, still ? 0 : 1], uBr: [sw, sh] });

module.exports = { CODE: NOISE + CITY, ground, BN: NOISE.split('\n').slice(1, 3).join('\n') };
