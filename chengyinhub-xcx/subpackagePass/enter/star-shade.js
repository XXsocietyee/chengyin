'use strict'
// 星尘进场的着色器，从网页定稿 finale/hole-a 的 hole-a.js（c131c6b1）逐字搬过来。和网页不同的只有三处：
// 光线表从「每格现算一张」改成「取相邻两张混一下」；手机不能平滑半精度贴图时改取普通贴图；降档的两个开关。
const FULL = 'attribute vec2 a;varying vec2 v;void main(){v=a;gl_Position=vec4(a,0.,1.);}'
const HD = 'precision highp float;'
const LOD = '#extension GL_EXT_shader_texture_lod : enable\n', DER = '#extension GL_OES_standard_derivatives : enable\n'

// 光线表：x 是横坐标，y 是第几行（已经加了半格）。.x 和直线差多少，.y 一共弯了多少
const TAB = {
  soft: `vec2 one(sampler2D t,vec2 p){return texture2D(t,p).rg;}`,
  // 一个数拆成两格（高、低），平滑要自己算：四个邻居混一次
  pack: `vec2 raw(sampler2D t,vec2 c){vec4 q=texture2D(t,(c+.5)/vec2(256.,64.));return vec2((q.r*65280.+q.g*255.)/65535.*4.-2.,(q.b*65280.+q.a*255.)/65535.*9.);}
vec2 one(sampler2D t,vec2 p){vec2 g=p*vec2(256.,64.)-.5,i=floor(g),f=g-i;vec2 lo=max(i,0.),hi=min(i+1.,vec2(255.,63.));return mix(mix(raw(t,lo),raw(t,vec2(hi.x,lo.y)),f.x),mix(raw(t,vec2(lo.x,hi.y)),raw(t,hi),f.x),f.y);}`,
}
const MIX = `vec2 tab(float x,float y){vec2 p=vec2(x,y/64.);return mix(one(uT,p),one(uT2,p),uQ.z);}
`
const HEAD = `varying vec2 v;uniform sampler2D uT,uT2,uN,uR,uP;uniform vec3 uQ;uniform vec4 uS,uH,uG,uE,uC;uniform vec2 uI,uX;uniform mat3 uM;uniform vec3 uK;uniform float uX2;
/* uS 屏宽 屏高 中心；uH 距离 洞边角 天的角 焦距；uI 盘的躺角 sin cos；uG 转过多少 盘几成 绕了多少 一个洞半径几点；uE 整页：抽走几成 空 散开 还在不在；uX 光带断到哪儿 拧多少；uX2 一个洞半径在屏幕上几点；uC 页面图的左 宽 亮度 星云；uK 封面平均色；uT、uT2 相邻两张光线表，uQ.z 混几成；uQ.x 几乎没动的地方票面只取一次色，uQ.y 细丝第二层照画，还是用它的平均数顶着（降档才动） */
`
// 指定取哪一级缩小图。手机不给这个功能就自己来：各级先抄进一张没有缩小图的拼图（star-gl.js 的 levels），取相邻两级混。
// 不用「自动那一级加减几级」：那要靠相邻像素的差，绕圈的接缝和 continue 后面没有定义，每家显卡算法还不一样；这样哪儿都能取，和有功能的一样
const PICK = {
  lod: `vec4 lodN(vec2 p,float l){return texture2DLodEXT(uN,p,l);}
vec4 lodP(vec2 p,float l){return texture2DLodEXT(uP,p,l);}
vec4 lodR(vec2 p){return texture2DLodEXT(uR,p,4.);}
`,
  // 第 l 级（从 1 起）竖着往下排，四边各留一格；n 是第 0 级的宽高
  own: `uniform sampler2D uN1,uP1;uniform vec2 uPn;
vec2 cell(vec2 q,float l,vec2 n){float k=exp2(-l);return (vec2(1.,n.y*(1.-2.*k)+2.*l-1.)+q*n*k)/vec2(n.x*.5+2.,n.y+12.);}
vec4 lodN(vec2 p,float l){vec2 q=fract(p),n=vec2(1024.,128.);l=clamp(l,0.,6.);float i=floor(l),f=l-i;vec4 a=i<1.?texture2D(uN,p):texture2D(uN1,cell(q,i,n));return f>0.?mix(a,texture2D(uN1,cell(q,i+1.,n)),f):a;}
vec4 lodP(vec2 p,float l){vec2 q=clamp(p,0.,1.);l=clamp(l,0.,6.);float i=floor(l),f=l-i;vec4 a=i<1.?texture2D(uP,p):texture2D(uP1,cell(q,i,uPn));return f>0.?mix(a,texture2D(uP1,cell(q,i+1.,uPn)),f):a;}
vec4 lodR(vec2 p){return texture2D(uR,p);}
`,
}
const LENS = `float ray(float x,float f,float ct){float l=(cos(f)+sin(f)*ct*sqrt(1.-1./uH.x))/uH.x;if(x<.02)return 1.;if(f<3.1416){if(l>.45&&ct>0.)return 1.;if(l<-.3&&x>.94)return -1.;}return tab(x,f/6.283185*63.+.5).x+l;}
/* 盘：一圈一圈细丝，里圈转得快，外圈慢；外面是封面的颜色，往里是银白 */
vec4 disc(vec2 h,float r,float g,float fw){float lr=log(r),a=atan(h.y,h.x)+uG.z,w=pow(3./r,1.5),f=(a+uG.x*(.22+.6*w))*.159155,sh=.34+uG.x*w*.143;
float n1=lodN(vec2(lr*.34+f,f),clamp(log2(max(fw*1024.*sh,1.)),0.,6.)).r,n2=uQ.y>0.?lodN(vec2(lr*1.7+.31,f*2.),clamp(log2(max(fw*1740.,1.)),0.,6.)).r:0.137,cl=lodN(vec2(lr*.11-f+.2,f+.6),3.).g;
float clump=.5+.5*sin(6.28318*f*2.+lr*3.4+1.7*sin(6.28318*f+lr*2.));float d=(.10+1.25*n1*n1+.55*n2)*(.35+.55*clump+.6*cl);
d*=mix(1.,.25+1.7*clump*clump,smoothstep(.015,.08,fw));float env=smoothstep(2.4,3.2,r)*smoothstep(16.5,7.,r);float lum=pow(3.4/max(r,2.6),.95)*env;
vec3 ck=lodR(vec2(f,clamp((r-3.)/13.,.05,.95))).rgb;ck=mix(ck,uK,.35);ck=mix(ck,vec3(dot(ck,vec3(.33))),.42);float sil=smoothstep(10.5,3.6,r);vec3 c=mix(ck*1.5,vec3(.80,.86,.96),sil*.9);
return vec4(c*(d*d*2.2+d*.9)*lum*g*4.2*uG.y,clamp(env*(.32+d*.75),0.,.96)*uG.y);}
`
const HOLE = `/* 整页：倒着问，这一点的东西原来在页上哪儿。e 是离洞多远（1 是屏幕边），边上永远对着边上，里面的先被抽走，空出来的地方由外面的画面拉长补上 */
float edge(vec2 d){vec2 h=vec2(uS.x*.5,d.y>0.?uS.w:uS.y-uS.w);vec2 q=pow(abs(d)/h,vec2(6.));return pow(q.x+q.y,-.16667);}
vec4 sheet(vec2 s,float rs){float R=length(s)+1e-3,r=R/rs,a=atan(s.y,s.x),e=R/edge(s/R),z=max(0.,1.-e*e);if(r<3.||e+.5<uX.x-.3)return vec4(0.);/* 这两处最后乘的都是 0，不用取色 */
float a0=a+uX.y*z*.42/(e+.22);vec2 dr=vec2(cos(a0),sin(a0));float A=clamp(uE.x*(1.+uE.z*.3*(sin(a0*3.+1.)+.6*sin(a0*7.+2.4)+.4*sin(a0*13.))*z),0.,.985);
float q0=pow(A+(1.-A)*pow(e,2.2),.4545),r0=q0*edge(dr);if(uX.y<=0.)r0=R;float st=r0/R;
float L=uE.z*clamp(log2(st)*1.3+1.,0.,5.)+uE.z;vec4 c=vec4(0.);float sp=uE.z*uE.z*(26.+.16*r0)*st*(.25+.75*z)+uE.z*4.,jt=fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))-.5;
float one=max(step(sp,0.),uQ.x*step(sp,.4));for(int i=0;i<5;i++){if(one>.5&&i==1)break;vec2 k=dr*max(r0-(float(i)-.6+jt)*sp*.6,2.);k=vec2((k.x+uS.z-uC.x)/uC.y,(uS.w-k.y)/uS.y);c+=lodP(k,L);}c*=one>.5?1.:.2;
float n=lodN(vec2(a0*.6366+.1,.3+log(r0)*.05),1.).r*.7+lodN(vec2(a0*.3183,.7+log(r0)*.05),2.).r*.7;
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
/* 整页先算：它全盖住的地方，底下的盘、天、星云都看不见，不算 */float ed=max(fwidth(k),1e-4),out_=smoothstep(-ed,ed,k),wb=fwidth(bk)*.8;/* out_：洞的影子里什么都没有 *//* 相邻点的差要在分岔前面问，分岔里问的没有定义 */vec2 ru=vec2(ray(x,f1,ct),ray(x,f1+3.1415927,ct)),rw=fwidth(ru);vec4 pg=uE.w>0.?sheet(s,uX2)*uE.w:vec4(0.);if(pg.a<.999){
for(int i=0;i<2;i++){float f=f1+float(i)*3.1415927,u=i==0?ru.x:ru.y,fw=clamp((i==0?rw.x:rw.y)/max(abs(u),.004),0.,.5);if(u<.004||u>.55)continue;
float r=1./max(u,1e-5);vec3 p=r*(cos(f)*vec3(0.,0.,1.)+sin(f)*vec3(et,0.));vec2 h=vec2(p.x,dot(p,E2));
float Om=.70711*pow(u,1.5),g=sqrt(max(1.-1.5*u,.02))/max(1.-Om*bz,.12);g=clamp(g,.2,2.4);float gg=g*g*mix(1.,g,.6);
vec4 a=u>.05?disc(h,r,gg,fw):vec4(0.);/* 细过一个像素的就淡掉，不然一圈都是虚线 */if(i==1)a*=1.-smoothstep(.16,.45,fw);
c+=(1.-al)*a.rgb;al+=(1.-al)*a.a;}
/* 紧贴洞边那一圈：绕了好几圈才出来的光，很细 */float w=max(wb,.006*min(uH.y,uH.z)),dl=uH.z-bk;float rg=(exp(-pow((dl-w)/w,2.))*.55+exp(-abs(dl)/(w*5.))*.07*out_)*uC.z;/* 环上最亮的一段跟着转，看得见它在绕 */{float hs=.5+.5*cos(atan(s.y,s.x)+uG.x);hs*=hs*hs;rg*=.32+3.*hs;}c+=(1.-al)*vec3(.88,.93,1.)*rg;
if(uC.w>0.){float fi=bk+tab(x,32.).y;vec3 e=vec3(et*sin(fi),cos(fi));vec3 wd=vec3(e.x,dot(e,E2),dot(e,N));float az=atan(wd.y,wd.x)+uG.z;vec2 t=vec2(az*.159155,wd.z*.5+.5);float m=lodN(vec2(t.x*2.,t.y*.8),5.).g,z=exp(-pow((wd.z-.25*sin(az))*2.6,2.));c+=(1.-al)*out_*(vec3(.17,.19,.23)*m+uK*.06)*z*uC.w;}}
if(uE.w>0.){c=c*(1.-pg.a)+pg.rgb;al=max(al,pg.a);}
/* 收高光 */float m=max(c.r,max(c.g,c.b))+1e-4,y=m<.62?m:.62+.33*(1.-exp(-(m-.62)/.5));c*=uE.w>0.&&uE.z<=0.?1.:y/m;
gl_FragColor=vec4(c,max(al,1.-out_));}`
/** soft：光线表能直接平滑；lod：手机给「指定取哪一级」 */
const hole = (soft, lod) => [FULL, (lod ? LOD : '') + DER + HD + HEAD + (soft ? TAB.soft : TAB.pack) + '\n' + MIX + (lod ? PICK.lod : PICK.own) + LENS + HOLE]

/* 抄一级缩小图：四边多画一格 */
const COPY = [FULL, HD + 'varying vec2 v;uniform sampler2D uT;uniform vec2 uR;void main(){gl_FragColor=texture2D(uT,v*uR+.5);}']
const BLIT = [FULL, HD + 'varying vec2 v;uniform sampler2D uT;void main(){gl_FragColor=texture2D(uT,v*.5+.5);}']
/* 星和碎光：一颗一条，从上一刻的位置拖到这一刻 */
const DASH = ['attribute vec4 aP;attribute vec4 aC;varying vec2 v;varying vec4 c;varying float l;uniform vec2 uS;void main(){v=aP.zw;c=aC;gl_Position=vec4(aP.x/uS.x*2.-1.,1.-aP.y/uS.y*2.,0.,1.);}', HD + 'varying vec2 v;varying vec4 c;void main(){float r=v.y*v.y,e=exp(-r*5.)*smoothstep(1.,.6,abs(v.y));float a=abs(v.x);e*=smoothstep(1.,.2,a);gl_FragColor=vec4(c.rgb*e*c.a,0.);}']
/* 灯 */
const DOT = ['attribute vec3 aP;varying vec2 v;uniform vec4 uF;uniform vec4 uS;void main(){v=aP.xy;gl_Position=vec4(uS.xy+aP.xy*uS.zw,0.,1.);}', HD + 'varying vec2 v;uniform vec4 uM;void main(){float r=length(v),e=smoothstep(1.,.5,r);gl_FragColor=vec4((mix(uM.rgb,vec3(1.,.86,.66),.55)*smoothstep(.16,.07,r)+uM.rgb*(exp(-r*r*40.)*.6+exp(-r*r*7.)*.16*e))*uM.a,0.);}']
/* 贴着地面立起来的一张图：阿蓬、骰子。uW：上下边要不要淡掉（骰子从掷骰那一屏的画布上裁下来，两颗的交界处用） */
const PIC = ['attribute vec3 aP;attribute vec2 aU;varying vec2 v;uniform vec4 uF;uniform vec3 uE;void main(){v=aU;vec3 q=aP-uE;gl_Position=vec4(q.x*uF.x+q.z*uF.z,q.y*uF.y+q.z*uF.w,0.,q.z);}', HD + 'varying vec2 v;uniform sampler2D uT;uniform float uM,uK;uniform vec4 uW;uniform vec2 uV;/* uK：离骰子的光远的上半身暗多少 */void main(){vec4 c=texture2D(uT,v)*uM*smoothstep(uW.x,uW.y,v.y)*smoothstep(uW.w,uW.z,v.y);c.rgb*=1.-uK*smoothstep(.80,.45,(v.y-uV.x)/uV.y);gl_FragColor=c;}']
/* 星尘的地 */
const LAND = [FULL, DER + HD + `varying vec2 v;uniform vec4 uF;uniform vec4 uP;uniform vec3 uBg,uInk,uLit;uniform vec4 uL;uniform vec2 uR;uniform float uT;
float H(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float grain(vec2 p,float s,float r,float den,float sp){vec2 q=p*s,i=floor(q),f=fract(q)-.5;vec2 j=vec2(H(i+1.7),H(i+9.2))-.5;float b=H(i+4.4);if(b>den)return 0.;vec2 a=fwidth(q);float ax=max(r,a.x*.8),ay=max(r,a.y*.8);vec2 g=(f-j*.7)/vec2(ax,ay);return exp(-dot(g,g)*1.6)*clamp(r*r/(ax*ay)*3.,0.,1.)*(.55+.45*sin(uT*sp+b*90.));}
void main(){float y=(uF.w-v.y)/uF.y;if(y<=.0005){gl_FragColor=vec4(0.);return;}float z=uP.y/y,x=(v.x-uF.z)/uF.x*z;vec2 p=vec2(x,uP.x+z),w=vec2(p.x,-mod(p.y,970.));
vec2 a=(p-uL.xy)/vec2(3.3,5.4),b=(p-uL.zw)/vec2(9.,11.);float pl=max(exp(-dot(a,a))*uP.z,exp(-dot(b,b))*.9);float D=clamp(pl*1.25+.16,0.,1.),s=grain(w,1.1,.075,.55*D,1.1)*.9+grain(w+3.3,2.3,.10,.75*D,.7)*.62+grain(w+7.1,4.7,.13,.9*D,.4)*.38;
float q=clamp(y*uF.y*uR.y/uR.x,0.,1.);q=q*q*(3.-2.*q);float a1=pl*.27,a2=clamp(s*(.5+pl*.75),0.,.95);vec3 c=uLit*a1*(1.-a2)+uInk*a2;float al=a1+(1.-a1)*a2;gl_FragColor=vec4(c,al)*q*uP.w;}`]
/* 整屏慢慢变透 */
const VEIL = [FULL, HD + 'uniform float uA;void main(){gl_FragColor=vec4(0.,0.,0.,uA);}']

module.exports = { hole, COPY, BLIT, DASH, DOT, PIC, LAND, VEIL }
