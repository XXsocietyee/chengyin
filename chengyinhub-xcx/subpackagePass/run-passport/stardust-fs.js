// 星尘那本的着色器。从网页 book-stardust.js、book.js、desk.js、book-bg.js（finale/book-flip 85bab4f3）整段搬来，没有改算法。
// 去掉了：真实街道的地图。加了：印模一层层只画看得见的那一圈（uGr）；书摊稳以后桌面上的影子只算一次（shade），每格只推石纹（calm）；
// 石纹怎么淌在顶点上算（GROUND），细尘一粒一个小方片（DUST），都是同一条算式换个地方算；书合着、照片盖着、一样箔都没有的地方提早收手。
/* 着色器里的注释（写在字符串里会跟着进包，搬出来；「」是它说的那一段的开头）
   「vec3 p=aP,n=aN;vU=aU;if(」uTr：整条结尾里镜头自己给的位移，w 是还有多平；uSd：翻过去那一张的正面，图取自下页
   「if(uGr>0.){p.xy=uE+p.xyu」uGr：印模的一层，把一片单位圆放大到这么多
   「if(p.z<-1.&&abs(aN.z)<.5」页比纸本厚一点，切口才看得见
   「if(abs(gk)>.002){t=a+gkp」uTw：手指捏着哪边，哪边就先走 */
const VS = `precision highp float;attribute vec3 aP;attribute vec3 aN;attribute vec2 aU;uniform mat3 uM;uniform vec4 uV;uniform vec2 uC;uniform vec3 uF;uniform vec2 uG;uniform vec4 uD;uniform vec2 uE;uniform vec4 uTr;uniform float uSd;uniform float uTw;uniform float uGr;varying vec3 vP;varying vec3 vN;varying vec2 vU;varying vec2 vL;
void main(){vec3 p=aP,n=aN;vU=aU;if(uGr>0.){p.xy=uE+p.xy*uGr;vU=.5+aU*uGr;}p.z*=1.-uTr.w;if(p.z<-1.&&abs(aN.z)<.5||p.z<-7.)p.z*=1.7;if(uE.x!=0.||uE.y!=0.){float c=cos(uD.w),s=sin(uD.w);vec2 q=p.xy-uE;p=vec3(uE+vec2(q.x*c-q.y*s,q.x*s+q.y*c)+uD.xy,p.z+uD.z);}vL=vec2(aP.x,aP.y*uF.x*uSd);
if(uF.x<0.){float a=atan(uF.z,uF.y),t=a;vec2 b;float gk=uG.x*(1.+uTw*p.x);if(abs(gk)>.002){t=a+gk*p.y/uG.y;b=uG.y/gk*vec2(-(sin(t)-sin(a)),cos(a)-cos(t));}else b=p.y*vec2(-cos(a),sin(a));p=vec3(p.x,b+p.z*vec2(sin(t),cos(t)));n=vec3(n.x,-n.y*cos(t)+n.z*sin(t),n.y*sin(t)+n.z*cos(t));}
vP=p;vN=uM*n;vec3 w=(uM*p-uTr.xyz)*uV.w;float z=1.-w.z/uV.z;gl_Position=vec4((w.x+uC.x*z)/uV.x,-(w.y+uC.y*z)/uV.y,0.,z);}`;
/* 着色器里的注释（写在字符串里会跟着进包，搬出来；「」是它说的那一段的开头）
   「float under(float y){ret」空中那张纸落下来的影子：到离中缝多远、多软、多深
   「const vec3 L=vec3(-.460,」uB 半宽 页高 壳边 圆角；uA 照片的中心和半宽高，uQ 照片的 cos sin；uS 每张照片离纸多高；uO 上片的 cos sin、1、上片在不在下页上投影；uW 高光的位置、强弱
   「uniform vec2 uS;」照片的影子：掉得远，边很软，一直落到中缝上
   「float slab(vec2 p,float 」上片整块的影子落在离它 d 的平面上
   「float band(vec2 l,vec3 n」一片宽而软的高光斜着压过两页；角度变，它就走
   「float flash(vec2 l){retu」扫过去的那道光：斜的，边很软
   「float cut(float d){vec2 」切口朝不朝光：1 朝着灯，-1 背着
   「float mica(vec2 l,float 」云母：一片片极小的镜子，各朝各的方向，灯走到谁那里谁闪一下
   「vec3 night(vec2 u){vec3 」夜色的纸：左下偏紫，右边偏青，中间最深
   「vec3 silver(float s,floa」银：平时是一片安静的灰银，灯到了才白 */
const LIB = `#extension GL_OES_standard_derivatives:enable
precision highp float;varying vec3 vP;varying vec3 vN;varying vec2 vU;varying vec2 vL;uniform sampler2D uT;uniform vec4 uB;uniform vec4 uA[2];uniform vec2 uQ[2];uniform vec4 uO;uniform vec4 uW;uniform vec2 uZ;uniform vec4 uK;uniform vec3 uLs;
float under(float y){return 1.-uLs.z*smoothstep(uLs.x+uLs.y,uLs.x-uLs.y,abs(y));}

const vec3 L=vec3(-.460,-.620,.636);
float erf(float x){float s=x<0.?-1.:1.;x=abs(x);float d=1.+x*(.278393+x*(.230389+x*(.000972+x*.078108)));d*=d;return s*(1.-1./(d*d));}
float span(float x,float h,float s){return .5*(erf((x+h)/s)-erf((x-h)/s));}
float rr(vec2 p,vec2 h,float r){vec2 q=abs(p)-h+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
float cover(float d){float w=max(length(vec2(dFdx(d),dFdy(d))),1e-4);return clamp(.5-d/w,0.,1.);}
vec4 four(sampler2D t,vec2 u){vec2 a=dFdx(u)*.25,b=dFdy(u)*.25;return .25*(texture2D(t,u+a*.5+b*1.5)+texture2D(t,u-a*.5-b*1.5)+texture2D(t,u+a*1.5-b*.5)+texture2D(t,u-a*1.5+b*.5));}

uniform vec2 uS;
float cards(vec2 p){float W=uB.x*2.,k=0.;for(int i=0;i<2;i++){vec4 a=uA[i];if(a.z<=0.)continue;vec2 q=uQ[i];float s=0.,up=i==0?uS.x:uS.y;for(int j=0;j<3;j++){vec2 o=j==0?vec2(.034,.066):j==1?vec2(.026,.030):vec2(.005,.007);float r=j==0?.066:j==1?.032:.009,m=j==0?.40:j==1?.36:.34;vec2 l=p-a.xy-o*W-vec2(.5,.7)*up;l=vec2(l.x*q.x+l.y*q.y,-l.x*q.y+l.y*q.x);float R=r*W+up*.42;m/=1.+up*(j==2?.2:.012);s=1.-(1.-s)*(1.-m*span(l.x,a.z,R)*span(l.y,a.w,R));}k=1.-(1.-k)*(1.-s);}return k;}

float slab(vec2 p,float d,float s0){float e=-uO.x+.97*uO.y;e=abs(e)<.03?(e<0.?-.03:.03):e;float h=uB.y+uB.z,v=(p.y-.97*d)/e,z=clamp(v,0.,h)*uO.y+d,s=s0+z*.075;return span(p.x-.40*z,uB.x+uB.z,s)*span(v-h*.5,h*.5,s/abs(e));}

float band(vec2 l,vec3 n){return (l.x*.62+l.y*.78)/(uB.x*2.)+n.y*1.7-n.x*.5+uW.x;}

float flash(vec2 l){return (l.x*.70+l.y*.72)/(uB.x*2.)+uW.w;}
vec3 rain(float s){return .5+.5*cos(6.2832*(s*1.05+vec3(0.,.33,.67)));}

float cut(float d){vec2 q=vec2(dFdx(d),-dFdy(d));return dot(q/max(length(q),1e-5),normalize(L.xy));}
float hs(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*7.13+p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hs(i),hs(i+vec2(1.,0.)),f.x),mix(hs(i+vec2(0.,1.)),hs(i+1.),f.x),f.y);}

float mica(vec2 l,float cell,float s,float keep){vec2 g=l/cell,i=floor(g),o=vec2(hs(i+3.),hs(i+17.))*.6+.2;float id=hs(i+41.),d=length(g-i-o)*cell;if(id<keep)return 0.;return smoothstep(.52,.14,d)*pow(.5+.5*cos(6.2832*(hs(i+71.)+s*(1.2+id))),26.);}

vec3 night(vec2 u){vec3 c=mix(vec3(.066,.072,.196),vec3(.040,.084,.196),smoothstep(.1,.95,u.x));c=mix(c,vec3(.090,.066,.212),smoothstep(.75,0.,length((u-vec2(0.,1.))*vec2(1.,.8))));return c+vec3(.014,.020,.034)*(vn(u*vec2(3.,4.))-.5);}

vec3 silver(float s,float g,float t){float e=.5+.5*sin(s*7.+t);return mix(vec3(.68,.72,.84),vec3(.90,.93,.99),.30+.6*e)+vec3(1.,.98,.95)*g*.45;}`;
const sheet = `float W=uB.x*2.,d=rr(vL,uB.xy,uB.w),a=cover(d),y=abs(vL.y)/W;vec3 n=normalize(vN);vec2 u=vec2(vL.x/W+.5,vL.y/(uB.y*2.)+.5);float s=band(vL,n),g=exp(-s*s/.036)*uW.y,wide=mix(.40,1.,exp(-s*s/.30)*uW.y),lam=clamp(dot(n,L),0.,1.3)/uK.x;
vec3 c=night(u);c*=1.24+.50*wide+.34*g;c+=vec3(.11,.14,.23)*g*.42+vec3(.030,.038,.066)*wide;c*=mix(1.,clamp(lam,.86,1.3),.5);if(uK.z<.5){float fb_=vn(vL*vec2(.9,3.1))*.5+vn(vL*vec2(3.7,1.1)+9.)*.5;c*=.955+.09*fb_;
c+=vec3(.80,.88,1.)*(mica(vL,2.3,s,.55)*(.10+.75*wide)+mica(vL+7.,5.1,s*1.3,.72)*(.18+.9*wide));}`;/* uK.z：轻一档，纸不算纤维和云母 */
/* 会动的石板：石纹的银线像水面一样慢慢淌，光顺着线走；落下时从书边荡开一圈；合上时细尘被压出去，再落。
   uBg：落下以后几秒、盖到底以后几秒（没到是 -1）、钟、动不动；uBr：屏宽、屏高 */
const NOISE = `float bh(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*7.13+p.y);}
float bn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(bh(i),bh(i+vec2(1.,0.)),f.x),mix(bh(i+vec2(0.,1.)),bh(i+1.),f.x),f.y);}`;
/* 着色器里的注释（写在字符串里会跟着进包，搬出来；「」是它说的那一段的开头）
   「vec3 away(vec2 p){float 」离合着的那本多远、往哪边是外面
   「vec3 wave(float d,float 」一圈波：从书的边上往外走。x 推多少、y 这儿是上坡还是下坡、z 波走到这儿没有
   「c+=vec3(.46,.53,.72)pow(」波峰上那一线冷光
   「vec3 bgd(vec3 c){float t」跟着细尘一起被压出去的那口雾 */
const BG = NOISE + `uniform float uDk;uniform vec4 uBg;uniform vec2 uBr;varying vec3 vH;varying vec3 vF;vec2 pl;

vec3 away(vec2 p){float r=uB.w+uB.z;vec2 b=vec2(uB.x+uB.z,(uB.y+uB.z)*.5)-r,c=p-vec2(0.,(uB.y+uB.z)*.5),o=c-clamp(c,-b,b);float l=length(o);return vec3(l-r,o/max(l,1e-3));}

vec3 wave(float d,float t,float sp,float amp,float dec){if(t<=0.||t>2.6)return vec3(0.);float r=t*sp*(1.-.12*t),w=20.+r*.20,x=(d-r+w*.6)/w,e=exp(-x*x)*exp(-t*dec)*smoothstep(-6.,10.,d+t*60.),a=(d-r)*.125;return vec3(sin(a)*e*amp,cos(a)*e,e);}
vec3 bg(vec2 q){if(uBg.w<=0.)return texture2D(uT,q).rgb;vec2 of=vF.xy;vec3 w=vec3(0.),a=vec3(0.);if(uBg.x<2.9||uBg.y>0.){a=away(pl);w=wave(a.x,uBg.x,430.,10.,1.15)+wave(a.x,uBg.x-.24,400.,6.,1.3)+wave(a.x,uBg.y,330.,8.,1.5);of+=a.yz*w.x;}
vec3 c=texture2D(uT,q+of/uBr).rgb;float l=dot(c,vec3(.3,.5,.2)),ln=smoothstep(.17,.36,l),g=pow(.5+.5*sin(vF.z),5.);
c+=vec3(.62,.72,.98)*ln*(g*.42+w.z*1.9);if(w.z>0.){c*=1.+w.y*dot(a.yz,normalize(L.xy))*.72;c+=vec3(.46,.53,.72)*pow(max(w.y,0.),4.)*.15;}return c;}

vec3 bgd(vec3 c){float t=uBg.y;if(t<=0.||t>2.2||uBg.w<=0.)return c;vec3 a=away(pl);if(a.x<0.||a.x>270.)return c;float r=150.*(1.-exp(-t*3.)),p=exp(-pow((a.x-r*.7)/(16.+r*.55),2.))*exp(-t*3.2)*smoothstep(0.,.06,t)*(.35+.9*bn(pl*.03+vec2(0.,-t*2.)));return c+vec3(.80,.86,1.)*p*.30;}`;
/* 桌面：铺满屏幕的一张网。uH 把屏幕上一点换成桌面上哪一点，除以第三个数就准；石纹往哪边淌、光走到哪一段都是慢慢变的，在网点上算够了 */
const GROUND = 'precision highp float;attribute vec2 a;uniform mat3 uH;uniform vec4 uBg;uniform vec2 uBr;varying vec3 vH;varying vec3 vF;' + NOISE + `
void main(){vec2 x=(a*vec2(.5,-.5)+.5)*uBr;float T=uBg.z;vH=uH*vec3(x-uBr*.5,1.);vF=uBg.w<=0.?vec3(0.):vec3((vec2(bn(x*.0085+vec2(T*.13,3.)),bn(x*.0085+vec2(7.,-T*.11)))-.5+.4*(vec2(bn(x*.021+vec2(9.,T*.17)),bn(x*.021+vec2(-T*.15,2.)))-.5))*26.,bn(x*.0062+vec2(0.,T*.03))*11.+(x.x*.4+x.y)*.006-T*1.05);gl_Position=vec4(a,0.,1.);}`;
/* 细尘：从书边往外飞、被空气拖慢、落下来躺住。六层，每层一圈 120 粒。aS：第几粒、第几层、小方片的角 */
const DUST = 'precision highp float;attribute vec4 aS;uniform mat3 uM;uniform vec4 uV;uniform vec2 uC;uniform vec4 uB;uniform vec4 uBg;uniform float uDk;varying vec4 vS;' + NOISE.split('\n')[0] + `
void main(){float n=120.,J=aS.y,t=uBg.y,v=.45+.13*J,air=min(t,1.5*v),z=max(0.,150.*v*air-100.*air*air),h=bh(vec2(aS.x,J*7.+3.)),g=bh(vec2(aS.x+31.,J*5.+1.)),th=(aS.x+.2+.6*h-J*.37)/n*6.28318;vec2 d=vec2(cos(th),sin(th)),b=vec2(uB.x+uB.z,(uB.y+uB.z)*.5);
float D=min(b.x/max(abs(d.x),1e-3),b.y/max(abs(d.y),1e-3))-3.+250.*(.18+.82*g*g)*v*(1.-exp(-t*3.4)),r=.95*(.55+.9*h*h);vS=vec4(aS.zw*(r+.6),r,(.35+.65*g)*step(.18,h)*smoothstep(0.,.05,t)*(1.-smoothstep(.95,2.1,t))*.95*(1.-uDk));
vec3 w=uM*vec3(d*D+vec2(0.,b.y-z*.42)+vS.xy,-22.1)*uV.w;float k=1.-w.z/uV.z;gl_Position=vec4((w.x+uC.x*k)/uV.x,-(w.y+uC.y*k)/uV.y,0.,k);}`;
const SPECK = 'precision highp float;varying vec4 vS;void main(){gl_FragColor=vec4(vec3(.80,.86,1.)*smoothstep(vS.z+.55,vS.z-.35,length(vS.xy))*vS.w,0.);}';
/* 着色器里的注释（写在字符串里会跟着进包，搬出来；「」是它说的那一段的开头）
   「uniform vec4 uFa;」书在半空：x、y、转了多少、离桌多高
   「float bgk(vec2 p,float k」半空那本投下来的影子：越高越大、越淡、越偏；落到底就换成原来那一片 */
const SHADE = `uniform vec4 uFa;
float shade(vec2 p){float W=uB.x*2.,h=uB.y+uB.z,up=uK.y,d=.072*W+up*.9,r=.026*W+up*.55,a=span(p.x-.022*W-up*.55,uB.x+uB.z,r)*span(p.y-h*.5-d,h*.5,r),b=slab(p,d,r),t=span(p.x-.006*W,uB.x+uB.z,.012*W)*span(p.y-h*.5-.014*W,h*.5,.012*W)/(1.+up*.5);return 1.-(1.-.62*a/(1.+up*.012))*(1.-.62*b*(1.-a)/(1.+up*.012))*(1.-.45*t);}

float bgk(vec2 p,float k){if(uFa.w<=0.)return k;float z=uFa.w,h=uB.y+uB.z,c=cos(uFa.z),s=sin(uFa.z);vec2 q=p-uFa.xy-vec2(.723,.975)*z-vec2(0.,h*.5);q=vec2(c*q.x+s*q.y,-s*q.x+c*q.y);float r=9.+z*.13,m=.88/(1.+z*.0016)*span(q.x,uB.x+uB.z,r)*span(q.y,h*.5,r);return mix(m,max(k,m),smoothstep(12.,0.,z));}`;
const STONED = `vec3 c=bg(q);float l=dot(c,vec3(.3,.5,.2));l=mix(.13,l,.62);c=mix(vec3(l),mix(vec3(.13),c,.62),.40);vec2 e=(q-vec2(.42,.42))*vec2(1.5,1.05);float pool=exp(-dot(e,e)*2.6);c=c*(.66+1.75*pool)+vec3(.055,.061,.078)*pool;`;
const LAID = `c*=mix(vec3(1.),vec3(.10,.10,.19),k);c=bgd(c);c=mix(c,vec3(.02),uDk);c+=(hs(gl_FragCoord.xy)-.5)/200.;gl_FragColor=vec4(c,1.);}`;
/* 桌面四种画法，都铺在 GROUND 那张网上。它们只用一张石板图，calm 再多一张影子，rest 再多一张衣服 */
const HS = LIB.match(/float hs\(vec2 p\).*\n/)[0];
const DESK = {
  desk: LIB + BG + SHADE + `void main(){pl=vH.xy/vH.z;vec2 q=vec2(gl_FragCoord.x/uZ.x,1.-gl_FragCoord.y/uZ.y);` + STONED + `float k=bgk(pl,shade(pl));` + LAID,
  /* 书摊稳了：影子从烘好的那张里拿 */
  calm: LIB + BG + `uniform sampler2D uFo;void main(){pl=vH.xy/vH.z;vec2 q=vec2(gl_FragCoord.x/uZ.x,1.-gl_FragCoord.y/uZ.y);` + STONED + `float k=texture2D(uFo,vec2(q.x,1.-q.y)).r;` + LAID,
  /* 停着等人的时候（calm.js）：同 calm，波和雾早过去了不算，书盖严的地方直接拿衣服 uCo */
  rest: `precision highp float;uniform sampler2D uT,uFo,uCo;uniform vec2 uZ,uBr;varying vec3 vF;${HS}
void main(){vec2 v=gl_FragCoord.xy/uZ,q=vec2(v.x,1.-v.y);vec4 f=texture2D(uCo,v);if(f.a>.996){gl_FragColor=vec4(f.rgb,1.);return;}vec3 c=texture2D(uT,q+vF.xy/uBr).rgb;float g=.5+.5*sin(vF.z),o=g*g;c+=vec3(.62,.72,.98)*smoothstep(.17,.36,dot(c,vec3(.3,.5,.2)))*(o*o*g*.42);` + STONED.slice(STONED.indexOf('float l=')) + `c*=mix(vec3(1.),vec3(.10,.10,.19),texture2D(uFo,v).r);c+=(hs(gl_FragCoord.xy)-.5)/200.;gl_FragColor=vec4(f.rgb+clamp(c,0.,1.)*(1.-f.a),1.);}`,
  shade: LIB + SHADE + `varying vec3 vH;void main(){gl_FragColor=vec4(vec3(shade(vH.xy/vH.z)),1.);}`,
};
const FS = {
  /* 着色器里的注释（写在字符串里会跟着进包，搬出来；「」是它说的那一段的开头）
   「if(d<-uB.z-5.&&abs(vL.y)」里头反正被纸盖着 */
  plate: LIB + `void main(){float d=rr(vL,uB.xy+uB.z,uB.w+uB.z),a=cover(d);if(d<-uB.z-5.&&abs(vL.y)>12.){gl_FragColor=vec4(0.,0.,0.,1.);return;}float e=smoothstep(-2.2,-.5,d),q=dot(normalize(vL-clamp(vL,-uB.xy+uB.w,uB.xy-uB.w)+1e-4),normalize(L.xy));vec3 c=vec3(.040,.043,.110)*(.85+.4*vn(vL*1.7))+vec3(.36,.42,.62)*e*max(cut(d),0.)*.6;c*=1.-.6*cards(vL);gl_FragColor=vec4(c*a,a);}`,
  /* 封皮：细皮的粒子自己起伏；箔压得比皮低一点，边上有一圈暗、一圈亮 */
  front: LIB + `float skin(vec2 p){vec2 i=floor(p),f=fract(p);float a=9.,b=9.;for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){vec2 g=vec2(float(x),float(y)),o=vec2(hs(i+g),hs(i+g+37.));float q=length(g+o-f);if(q<a){b=a;a=q;}else b=min(b,q);}return smoothstep(0.,.32,b-a);}
void main(){float d=rr(vL,uB.xy+uB.z,uB.w+uB.z),a=cover(d);vec2 e=vec2(.0016,0.);vec3 t=four(uT,vU).rgb;float gx=texture2D(uT,vU+e.xy).g-texture2D(uT,vU-e.xy).g,gy=texture2D(uT,vU+e.yx*1.6).g-texture2D(uT,vU-e.yx*1.6).g;vec2 l=vL*.62+vec2(vn(vL*.12),vn(vL*.12+9.))*3.;float h0=skin(l),hx=skin(l+vec2(.22,0.)),hy=skin(l+vec2(0.,.22));vec3 n=normalize(-vN);vec2 b=vec2(hx-h0,hy-h0)*vec2(-.42,.42);
float s=band(vec2(vL.x,abs(vL.y)-uB.y*.5),n),g=exp(-s*s/.045),w=mix(.62,1.,exp(-s*s/.42)),lit=clamp(dot(normalize(n+vec3(b,0.)),L)/.62,.2,1.6);vec3 c=mix(vec3(.052,.056,.150),vec3(.070,.082,.205),vU.y)*(.55+.55*lit)*(.70+.30*h0);c+=vec3(.30,.36,.62)*(.05+.50*g+.16*w)*pow(clamp(lit-.55,0.,1.),2.)*.75;c+=vec3(.05,.06,.12)*g;c+=vec3(.8,.88,1.)*mica(vL,3.1,s,.8)*.35*w;
float f=t.g,rim=clamp((-gx*.6-gy*.8)*1.2,-1.,1.);vec3 m=silver(s*1.4,g*1.5,vL.x*.01)*(.62+.42*w)+rain(s*1.3+.1)*g*.16;m*=.97+.06*hs(floor(vL*3.));m+=rim*.22;c*=1.-.35*max(-rim,0.)*(1.-f);c=mix(c,m,f*.96);float ct=cut(d);c+=vec3(.50,.56,.78)*smoothstep(-2.,-.6,d)*max(ct,0.)*(.30+.5*w);gl_FragColor=vec4(c*a,a);}`,
  /* 侧面：纸边烫银，壳是深皮 */
  side: LIB + `uniform vec3 uI;void main(){vec3 n=normalize(vN);float l=.50+.62*max(dot(n,L),0.)+.22*max(n.z,0.);vec3 c=uI*l;if(uI.x>.5){float w=.5+.5*sin(vL.x*.022+1.1),fc=dot(n.xy,normalize(L.xy));c*=(.40+.34*w*w)*(1.+.7*max(fc,0.));float ln=vU.y*4.,lw=max(fwidth(ln),1e-3);c*=1.-.52*smoothstep(.5+lw,.5-lw,abs(fract(ln)-.5)*2.)*smoothstep(1.2,.3,lw);c+=vec3(.30)*pow(w,14.);}gl_FragColor=vec4(c,1.);}`,
  under: LIB + `void main(){float d=rr(vL,uB.xy-.6,uB.w),a=cover(d);gl_FragColor=vec4(vec3(.62,.66,.78)*a,a);}`,
  /* 着色器里的注释（写在字符串里会跟着进包，搬出来；「」是它说的那一段的开头）
   「vec3 inked(vec2 u){if(uP」这页亮多少
   「vec3 inked(vec2 u){if(uP」uR：印那一块在页上的位置；uP：盖上了没有、压下去那一下有多亮、印模离页多高、在不在
   「c+=t.b(vec3(.030,.060,.1」云母和水光：平时只比纸亮一点
   「c=mix(c,vec3(.90,.93,1.)」路线和最上面那行小字：银里掺了夜光，暗处也读得清
   「if(t.g>0.||rim!=0.){floa」烫银：箔里映着一条灯带；压下去的边一侧亮一侧暗
   「c=mix(c,vec3(1.,1.,1.),s」三颗亮星自己发光，不等灯
   「c=mix(vec3(1.),vec3(1.04」淡金的墨：红版绿版都满的地方
   「c+=vec3(.46,.58,1.)uP.y(」压下去那一下，光从印边上漏出来
   「float h=uP.z,m=smoothste」印模的影子 */
  page: LIB + `uniform float uF_low;uniform float uSd;uniform sampler2D uFo;uniform vec4 uR;uniform vec4 uP;uniform vec3 uSe;
uniform float uDm;uniform vec2 uGw;

vec3 inked(vec2 u){if(uP.x<=0.)return four(uT,u).rgb;vec2 q=(u-uR.xy)*uR.zw;vec3 b=four(uFo,q).rgb,c=four(uT,u).rgb;return mix(c,b,uP.x*step(length(q-.5),.499));}
float foil(vec2 u){vec2 q=(u-uR.xy)*uR.zw;return texture2D(uFo,clamp(q,0.,1.)).g*uP.x*step(length(q-.5),.499);}
void main(){` + sheet + `vec3 t=inked(u);if(uSd<0.)n=-n;float rim=0.;if(uP.x>0.){vec2 e=vec2(.0011,0.);float gx=foil(u+e.xy)-foil(u-e.xy),gy=foil(u+e.yx*.82)-foil(u-e.yx*.82);rim=clamp((-gx*.6-gy*.8),-1.,1.);}
c+=t.b*(vec3(.030,.060,.120)+(vec3(.08,.14,.25)+rain(s*1.2+u.x*.4)*.13)*(g*1.0+wide*.22));c+=vec3(.5,.62,.9)*smoothstep(.55,1.,t.b)*.55;
vec3 ink=silver(s,g,vL.x*.02)*(.92+.18*wide);ink*=.97+.06*hs(floor(vL*4.));c=mix(c,ink*1.05,min(1.,t.r*(1.04+.14*g)));c+=vec3(.42,.52,.75)*t.r*(1.-t.r)*g*.55;c=mix(c,vec3(.90,.93,1.),smoothstep(.5,.85,t.b)*t.r*.85);
if(t.g>0.||rim!=0.){float w2=.5+.5*sin(s*5.2+.9),fg=exp(-s*s/.060)*uW.y;float sheen=vn(vec2(vL.x*.011+vL.y*.006+3.,vL.y*.016-vL.x*.010));vec3 f=mix(vec3(.60,.65,.80),vec3(.86,.89,.96),smoothstep(.34,1.02,w2*.52+sheen*.62))*(.90+.14*wide)+vec3(1.,.99,.96)*fg*.26+(rain(s*1.5+.35)-.5)*fg*.09;f*=.965+.07*vn(vec2(vL.x*.25+vL.y*.2,vL.y*2.4-vL.x*1.6));f+=rim*.28;f+=vec3(1.,.99,.95)*uP.y*.75;c*=1.-.55*max(-rim,0.)*(1.-t.g);c=mix(c,f,t.g*.98);}c=mix(c,vec3(1.,1.,1.),smoothstep(.70,.95,t.b)*t.g);c*=mix(vec3(1.),vec3(1.04,.86,.55),smoothstep(.62,.86,min(t.r,t.g))*(1.-t.b));
float k=cards(vL)*step(.5,uO.z);if(uF_low>.5){float q=slab(vP.xy,0.,1.5)*uO.w;k=1.-(1.-k)*(1.-.13*q);}c*=mix(vec3(1.),vec3(.12,.10,.24),k);c*=1.-.62*exp(-y/.008)-.30*exp(-y/.040);if(uF_low>.5){vec2 o=vL-vec2(uSe.x,uSe.y);float q=length(o)/uSe.z;c+=vec3(.46,.58,1.)*uP.y*(exp(-pow((q-1.02)/.13,2.))*.75+exp(-q*q*.8)*.16);float h=uP.z,m=smoothstep(1.+.10+h*.5,1.-.06-h*.5,length(o-uSe.z*h*vec2(.55,.75))/uSe.z);c*=1.-m*uP.w*.40/(1.+h*.8);}if(uF_low>.5)c+=vec3(.10,.12,.22)*exp(-pow((y-.050)/.026,2.))*.55;float ct=cut(d),ed=smoothstep(-1.5,-.5,d);c*=1.-.55*ed*max(-ct,0.);c+=vec3(.74,.79,.92)*ed*smoothstep(.15,.95,ct)*(.55+.6*wide);
{float gq=(vL.x*.35+vL.y*.94)/W-uGw.x;c+=vec3(.62,.70,.95)*exp(-gq*gq/.014)*uGw.y*.55;}c*=uDm*under(vL.y);gl_FragColor=vec4(c*a,a);}`,
  /* 还在飘的空页：只有纸和一圈银边 */
  /* 着色器里的注释（写在字符串里会跟着进包，搬出来；「」是它说的那一段的开头）
   「c=uI1;c=1.-.5exp(-y/.02)」页很薄，边上透一点灯 */
  leaf: LIB + `uniform float uI1;float ring(vec2 p,float a,float e,float w){float c=cos(a),s=sin(a);p=vec2(p.x*c+p.y*s,(p.y*c-p.x*s)*e);float f=length(p)/w,k=max(fwidth(f),1e-4);return clamp(.75-abs(fract(f)-.5)/k*1.3,0.,1.)*smoothstep(.55,.2,k);}void main(){` + sheet.replace('vec3 n=normalize(vN);', 'vec3 n=normalize(vN);n*=sign(n.z);') + `float o=ring(vL-W*vec2(-.30,.28),-.2,1.25,W*.0178)*.24+ring(vL-W*vec2(.36,.52),.4,1.33,W*.0178)*.17;c=mix(c*1.25+vec3(.018,.022,.050),silver(s,g,0.),o);c*=uI1;c*=1.-.5*exp(-y/.02);float ct=cut(d);c+=vec3(.68,.75,.94)*smoothstep(-1.7,-.5,d)*(.10+.75*smoothstep(-.1,.95,ct))*(.7+.4*wide);gl_FragColor=vec4(c*a,a);}`,
  card: LIB + `uniform float uI1;uniform float uA1;uniform float uSd;void main(){vec4 t=four(uT,vU);vec3 n=normalize(vN);if(uSd<0.)n=-n;float s=band(vL,n),g=exp(-s*s/.036),lam=clamp(dot(n,L),0.,1.)/uK.x;t.rgb*=mix(1.,min(lam,1.2),.45);t.rgb+=(t.a-t.rgb)*g*uI1;t.rgb*=under(vL.y);gl_FragColor=t*uA1;}`,
  /* 印模：车出来的一件钢，一层层圆片摞起来，各层半径不同就有了肩、颈和柄。uRd：这一层的半径、上一层的半径、是不是朝上的面、离底多高 */
  turn: LIB + `uniform vec4 uRd;uniform float uA1;uniform float uI1;void main(){vec2 p=(vU-.5)*2.1;float r=length(p),w=max(fwidth(r),1e-4),a=clamp(.5-(r-uRd.x)/w,0.,1.),an=atan(p.y,p.x);vec2 n=p/max(r,1e-3),l2=normalize(L.xy);float d=dot(n,l2),b=pow(.5+.5*cos(an*2.+1.35),3.),b2=pow(.5+.5*cos(an*3.-.6),8.);
vec3 side=vec3(.050,.058,.125)+vec3(.50,.57,.76)*pow(max(d,0.),2.2)+vec3(.95)*pow(max(d,0.),22.)*.5+vec3(.10,.13,.24)*pow(max(-d,0.),3.);
vec3 top=mix(vec3(.10,.115,.21),vec3(.62,.67,.82),b*.85+b2*.18)*(.94+.06*sin(r*330.));top+=vec3(.70,.76,.95)*smoothstep(uRd.x-.045,uRd.x-.012,r)*(.25+.75*max(d,0.));top*=1.-.42*smoothstep(uRd.y+.16,uRd.y,r)*step(.001,uRd.y)*(.55-.45*d);
vec3 c=mix(side,top,uRd.z);c+=vec3(.55,.70,1.)*uI1*exp(-uRd.w*.16)*(1.-uRd.z);gl_FragColor=vec4(c,1.)*a*uA1;}`};
// 石板地：只画一次，留成一张贴图。行从上往下排，和二维画布的贴图一个方向
/* 着色器里的注释（写在字符串里会跟着进包，搬出来；「」是它说的那一段的开头）
   「float sn(vec2 p){vec2 i=」更圆的噪声，等高线不起棱
   「float far(vec2 p){float 」离路线多远，再加一点地形的起伏
   「vec2 ring(vec2 p){float 」第几圈、离线心多少像素
   「n=normalize(nvec3(.5,.5,」石板：嵌银丝，云母一点一点 */
const STONE = `precision highp float;uniform vec2 R;uniform float D,N,Z;uniform vec2 P[16];uniform vec3 C;const vec3 L=vec3(-.46,-.62,.636);
float H(vec2 p){p=fract(p*vec2(.1031,.1030)+Z);p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*7.13+p.y);}
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(H(i),H(i+vec2(1.,0.)),f.x),mix(H(i+vec2(0.,1.)),H(i+1.),f.x),f.y);}
float fb(vec2 p){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*n2(p);p=mat2(1.6,1.2,-1.2,1.6)*p+3.7;a*=.5;}return s;}

float sn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(H(i),H(i+vec2(1.,0.)),f.x),mix(H(i+vec2(0.,1.)),H(i+1.),f.x),f.y);}

float far(vec2 p){float d=1e5;for(int i=0;i<15;i++){if(float(i)>=N-1.)break;vec2 a=P[i],b=P[i+1]-a;d=min(d,length(p-a-b*clamp(dot(p-a,b)/max(1e-3,dot(b,b)),0.,1.)));}return d+(sn(p*.0105+4.)-.5)*74.+(sn(p*.023+9.)-.5)*26.;}

vec2 ring(vec2 p){float f=far(p),g=length(vec2(far(p+vec2(1.,0.))-f,far(p+vec2(0.,1.))-f))+.02,q=f/19.;return vec2(floor(q+.5),abs(fract(q+.5)-.5)*19./g);}
float cell(vec2 p,out float id){vec2 i=floor(p),f=fract(p);float d=9.;for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){vec2 g=vec2(float(x),float(y)),o=vec2(H(i+g),H(i+g+37.));float q=length(g+o-f);if(q<d){d=q;id=H(i+g+91.);}}return d;}
float height(vec2 p){return fb(p*.045)*3.+fb(p*vec2(.35,.5))*.5+n2(p*2.4)*.1;}
void main(){vec2 p=gl_FragCoord.xy/D,s=p/R;float e=.5;float h0=height(p);vec3 n=normalize(vec3(h0-height(p+vec2(e,0.)),h0-height(p+vec2(0.,e)),e*1.0));vec2 r=ring(p);float big=step(mod(r.x,4.),.5),w=mix(.38,.62,big),ln=1.-smoothstep(w,w+.75,r.y);
float fx=far(p+vec2(.8,0.))-far(p-vec2(.8,0.)),fy=far(p+vec2(0.,.8))-far(p-vec2(0.,.8));vec2 gd=normalize(vec2(fx,fy)+1e-4);
vec3 V=normalize(vec3((.5-s)*vec2(.5,.9),1.6)),h=normalize(L+V);float lamp=1.24-.92*length((s-vec2(.2,.12))*vec2(.62,.82));vec3 c;
n=normalize(n*vec3(.5,.5,1.));float l=max(dot(n,L),0.)/L.z,v=smoothstep(.46,.5,fb(p*.011+fb(p*.02)*1.6))*.5;c=C*(.3+.7*l)*(.8+.5*fb(p*vec2(.02,.028))+v*.3);c+=vec3(.7,.76,.9)*pow(max(dot(n,h),0.),24.)*.07;float id,q=cell(p*.23,id),tw=pow(fract(id*17.3+dot(s,vec2(1.7,1.1))),18.);c+=vec3(.85,.9,1.)*smoothstep(.13,.03,q)*step(.8,id)*(.12+.88*tw)*.75;float gl=.3+.7*pow(.5+.5*sin(dot(p,vec2(.009,.013))+gd.x*1.6),3.);c=mix(c,vec3(.74,.77,.86)*gl*.62,ln*(.17+.2*big));
c*=max(lamp,.3);c+=(H(gl_FragCoord.xy)-.5)/170.;gl_FragColor=vec4(c,1.);}`;
const FLATVS = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';
// 一整张贴上去：uJ 挪多少、绕哪里缩多少
const LAY = 'precision highp float;uniform vec2 R;uniform sampler2D T;uniform vec4 uJ;uniform float uK;void main(){vec2 u=(gl_FragCoord.xy/R-uJ.xy-uJ.zw)/uK+uJ.zw;gl_FragColor=texture2D(T,u);}';

// 平贴在屏幕上的一张：uQ 正中在哪、半宽半高（页面像素），uS 转多少的 cos sin、看得见几成；uBr 屏宽屏高
const SHEETVS = 'precision highp float;attribute vec2 a;uniform vec4 uQ;uniform vec3 uS;uniform vec2 uBr;varying vec2 vU;void main(){vU=a*.5+.5;vec2 p=a*uQ.zw;p=uQ.xy+vec2(p.x*uS.x-p.y*uS.y,p.x*uS.y+p.y*uS.x);gl_Position=vec4(p.x/uBr.x*2.-1.,1.-p.y/uBr.y*2.,0.,1.);}';
const SHEET = 'precision highp float;varying vec2 vU;uniform sampler2D uT;uniform vec3 uS;void main(){gl_FragColor=texture2D(uT,vU)*uS.z;}';

module.exports = { VS, FS, STONE, FLATVS, LAY, GROUND, DESK, DUST, SPECK, SHEETVS, SHEET };
