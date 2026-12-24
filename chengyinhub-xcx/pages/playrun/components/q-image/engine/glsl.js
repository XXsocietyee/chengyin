'use strict';
// 选图的着色器，搬自原型 kinds/image/kind.js。只改了这几处，别的一字没动：
//   画布大小、放大倍数由外面给（uPx、uZ、uO 画布左上角在屏幕哪里），原来写死 390×844×2；坐标还是屏幕上的，纹路才和原型落在同一处；
//   每张图自己一张贴图（uA0～uA3），原来拼成一张 2048 的大图；每张图的明暗从 uG 取，是显卡自己量的，不读像素；
//   uMe 是选中的那几张（原来 uPick 只有一张；多选可以好几张）；
//   场一格是两个像素（原型是一个），线落在两格中间时取样到不了线上，细亮芯一节亮一节暗。SR 在线边上往八个方向各看 2.5 像素：
//   离线最远的那个方向减去 2.5 就是真的离线多远，不用加密场。只补一半：原型一格一个像素，差的正好也是一半，线芯才和它一样亮；
//   圈的起点和终点接上的地方，G 从 1 跳回 0。两个像素一格取样，这一跳宽一倍、带台阶。GP 只管接头前后几个像素：
//   照原型一个像素一格，把那四格各归起点还是终点算出来再过渡（GE，连它按 255 档取整、一样远归终点也照算）；别处还是场里的数。
//   uQa 接头在哪、第一段往哪走，uQb 最后一段往哪走、一个像素走圈的几成（0 是没合上），uQw 两头各多粗、往里走一个像素粗多少；
//   uWait 在等结果时整圈一起慢慢明暗（原型是一道亮沿着圈走）；星尘圈对了以后图不再跟着水纹晃；uE 是成品图的边，四边化开；灯管的光比透明度亮，存成图会被截掉、变色，所以把透明度补到一样亮。
// uF 是一张场：R 笔迹的距离，G 走到圈的哪里，B 这里看过多少。uN 是噪声。
const VS = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';
const HEAD = `precision highp float;uniform sampler2D uA0,uA1,uA2,uA3,uG,uF,uN;uniform vec4 uR[4],uE;uniform vec2 uS[4],uZ;uniform vec4 uPx;uniform vec2 uO;uniform vec3 uBg,uInk,uK,uAcc,uGold;uniform float uWait,uLt,uT,uInkB,uWin,uBad,uOth,uIn;uniform vec4 uL,uC;uniform vec3 uJ,uP;uniform vec4 uMe,uQa[4],uQb[4],uQw[4];uniform float uTube;uniform vec4 uHv;uniform float uWv;float hv(float i){return dot(uHv,step(abs(vec4(0.,1.,2.,3.)-i),vec4(.5)));}bool isMe(float i){return dot(uMe,step(abs(vec4(0.,1.,2.,3.)-i),vec4(.5)))>.5;}
float fb(vec2 p){return texture2D(uN,p/512.).r;}float wn(vec2 p){return texture2D(uN,(floor(p)+.5)/512.).g;}float f2(vec2 p){return texture2D(uN,p/512.+.37).r;}float ss(float a,float b,float x){return smoothstep(a,b,x);}float lum(vec3 c){return dot(c,vec3(.3,.59,.11));}
vec4 over(vec4 a,vec4 b){return b+a*(1.-b.a);}vec4 pm(vec3 c,float a){a=clamp(a,0.,1.);return vec4(c*a,a);}
#define FQ(q) (((q)-vec2(0.,uPx.w))/uZ)
#define TH (1.-1./uC.z)*2.3
#define FT(o) texture2D(uF,FQ(q+(o))).r
float SR(vec2 q,float r){r=(1.-r)*56.-8.;if(r<2.){vec2 a=vec2(2.5,0.),b=vec2(1.77,-1.77);float m=min(min(min(FT(a),FT(-a)),min(FT(a.yx),FT(-a.yx))),min(min(FT(b),FT(-b)),min(FT(b.xx),FT(b.yy))));r=mix(clamp(45.5-m*56.,r-1.5,r),r,.5+.5*ss(1.,2.,r));}return r+TH;}
float SD(vec2 q){return SR(q,texture2D(uF,FQ(q)).r);}
float GE(vec2 d,vec4 a,vec4 b,vec4 w){float s=max(dot(d,a.zw),0.),t=min(dot(d,b.xy),0.);return floor((1.-(length(d-b.xy*t)-w.z-w.w*t+8.)/56.>floor((1.-(length(d-a.zw*s)-w.x-w.y*s+8.)/56.)*255.)/255.?1.+t*b.z:s*b.z)*255.)/255.;}
float GP(vec2 q,vec2 f){for(int i=0;i<4;i++){vec4 a=uQa[i],b=uQb[i],w=uQw[i];vec2 d=q-a.xy;float s=dot(d,a.zw),t=dot(d,b.xy);if(b.z<=0.||abs(s+t)>10.)continue;s=max(s,0.);t=min(t,0.);if(abs(min(length(d-a.zw*s)-w.x-w.y*s,length(d-b.xy*t)-w.z-w.w*t)-(1.-f.x)*56.+8.)>2.)continue;vec2 c=floor(q-.5)+.5,e=q-c,o=vec2(1.,0.);c-=a.xy;return mix(mix(GE(c,a,b,w),GE(c+o.xy,a,b,w),e.x),mix(GE(c+o.yx,a,b,w),GE(c+o.xx,a,b,w),e.x),e.y);}return f.y;}
struct Ph{float b;float id;vec2 l;vec2 h;vec3 s;vec2 q;};float lev(float y,Ph p){return pow(clamp((y-p.q.x)/(p.q.y-p.q.x),0.,1.),p.s.z);}
Ph near(vec2 q){Ph r;r.b=1e5;r.id=-1.;for(int i=0;i<4;i++){if(uR[i].z<1.)continue;vec2 l=q-uR[i].xy;float c=cos(uS[i].x),s=sin(uS[i].x);l=vec2(l.x*c+l.y*s,-l.x*s+l.y*c);vec2 e=abs(l)-uR[i].zw;float b=max(e.x,e.y);if(b<r.b){r.b=b;r.id=float(i);r.l=l;r.h=uR[i].zw;r.s.xy=uS[i];}}vec4 g=texture2D(uG,vec2((r.id+.5)*.25,.5));r.q=g.xy;r.s.z=g.z*2.;return r;}
vec3 pic(Ph p,vec2 o){vec2 u=clamp((p.l+o)/p.h*.5+.5,.004,.996);return (p.id<.5?texture2D(uA0,u):p.id<1.5?texture2D(uA1,u):p.id<2.5?texture2D(uA2,u):texture2D(uA3,u)).rgb;}
float inkAt(vec2 q){if(uWait<=0.)return uInkB;return uInkB*(1.-uWait*.45);}
#define uInkA inkAt(q)
`;
const SCENE = {
  // 星尘：暗房。没看过的是底片；看过的地方先白、再从暗部长出来；镜片是放大机的光圈
  stardust: `vec4 scene(vec2 q,float L){vec2 dp=q-uP.xy;float rp=length(dp)+.01;if(L<.5)q+=dp/rp*sin(rp*.34-uT*9.)*uP.z*1.5*exp(-rp/34.);
vec4 f=texture2D(uF,FQ(q));float sd=SR(q,f.r);Ph p=near(q);bool me=isMe(p.id);float o=(me?1.:uOth)*hv(p.id);vec4 z=vec4(0.);float g=wn(q*2.),n=fb(q*1.4);
float edge=ss(.6,-.6,p.b-5.);if(p.b<6.){vec3 c=pic(p,vec2(0.));float y=lum(c);float bad=max(p.s.y,me?ss(0.,1.1,uBad):0.);float r=length(p.l/p.h);float w=me?ss(0.,.5,uWin*.95-(1.-min(r,1.))*.75-n*.35+.1):0.;float s=max(clamp(f.b+(n-.5)*2.4*f.b*(1.-f.b),0.,1.),w);
vec3 sil=mix(uInk,vec3(.93,.94,.93),.55);if(uLt>.5)sil=vec3(.95,.95,.93);float ne=pow(1.-lev(y,p),1.3);vec3 neg=mix(vec3(.035,.04,.045),sil*.70,ne*.92+.03);float s1=ss(.02,.3,s);float dv=ss(.16,1.,s);float show=ss(y*.62,y*.62+.36,dv);float yy=mix(.9,y,show);yy=ss(-.02,1.,yy)*.96;vec3 pos=sil*yy;pos=mix(pos,pow(c,vec3(.95))*1.03,me?ss(1.15,2.1,uWin-(1.-min(r,1.))*.35):0.);
vec3 col=mix(neg,pos,s1);col+=(g-.5)*.085;if(L>.5)col=c;col=mix(col,vec3(.012,.013,.016)+col*.10,ss(0.,.35,bad*1.5-y*.35-n*.45)*(L>.5?.55:1.));
float in_=ss(.5,-.5,p.b);vec3 rb=vec3(.02,.022,.025);if(uWin>0.&&me)rb=mix(rb,sil*.97,ss(.9,1.6,uWin));vec4 a=pm(mix(rb,col,in_),edge);z=a*o;}
float k=ss(.0,.9,uBad);float wx=ss(.28,.42,g*.55+n*.62+.10-max(0.,sd+1.2)*.16);float ra=ss(1.1,-.9,sd-k*5.*n)*wx*uInkA;ra*=1.-ss(-.1,.5,k*1.5-n);z=over(z,pm(vec3(0.),ss(4.5,-1.,sd)*.42*uInkA*(1.-k)*(L>.5?.5:1.)));z=over(z,pm(uAcc,ra));return z;}
vec4 lens(vec2 d,float r,vec4 u,vec4 i){float e=length(d)-r;vec4 z=over(u*(1.-.35*exp(-max(e,0.)/26.)),i*ss(.7,-.7,e));z.rgb+=i.rgb*ss(.7,-.7,e)*ss(-15.,0.,e)*.28;z=over(z,pm(vec3(.98),ss(1.5,.5,abs(e))));z+=vec4(vec3(.9),.9)*exp(-max(e,0.)/11.)*.16*step(0.,e);return z;}
`,
  // 纸本：图压在薄纸底下。水到哪里哪里透；镜片是一滴水
  paper: `vec4 scene(vec2 q,float L){vec4 f=texture2D(uF,FQ(q));float n=fb(q*1.3),n2=f2(q*4.2);Ph p=near(q);bool me=isMe(p.id);float o=(me?1.:uOth)*hv(p.id);float k=me||p.id<0.?ss(0.,1.3,uBad):0.;float bad=max(p.s.y,k);vec4 z=vec4(0.);
float fib=fb(vec2(q.x*.7+n*30.,q.y*5.))*.5+f2(vec2(q.x*5.,q.y*.8+n*30.))*.5;vec3 pap=uLt>.5?mix(uBg,vec3(1.,.995,.97),.5):mix(vec3(.94,.91,.85),uBg,.12);float wet=ss(.22,.62,f.b+(n-.5)*.42);float wo=ss(.2,.42,f.b+(n-.5)*.42)*(1.-ss(.42,.75,f.b+(n-.5)*.42));
if(L<.5)z=pm(mix(uInk,uBg,.35),(wet*.05+wo*.11)*uOth);float b=p.b+(n-.5)*3.4+(n2-.5)*1.6;float ed=ss(.7,-.7,b);if(b<9.){float dr=bad*46.*pow(fb(vec2(p.l.x*2.3+p.id*70.,9.)),2.2)*ss(-1.,.4,p.l.y/p.h.y);vec2 of=vec2((n2-.5)*bad*5.,-dr);vec3 c=pic(p,of);float y=lum(c);float r=length(p.l/p.h);
float wv=uWin*.9-(1.-min(r,1.))*.85-(n-.5)*.5;float w=me?ss(0.,.22,wv):0.;float we=me&&uWin>0.?ss(-.1,.02,wv)*(1.-ss(.02,.26,wv)):0.;float s=max(wet,w);float ly=mix(y,lev(y,p),.75);vec3 dry=mix(pap,(vec3(ly)*.94+(c-y)*.5)*mix(vec3(1.),pap,.35),.66+(fib-.5)*.18);dry=mix(dry,vec3(1.),.10*uLt);vec3 we_=mix(c,c*pap,.55)*(1.+(fib-.5)*.10);
vec3 col=mix(dry,we_,s);col*=1.-(max(wo,we))*.26;float st=ss(.42,.5,n*.7+n2*.2+bad*.28)*bad;col=mix(col,mix(pap,col,.42),bad*.85);col*=1.-.20*bad*ss(.05,.0,abs(n*.7+n2*.2+bad*.28-.5));if(L>.5)col=mix(c,col,bad*.4);
z=over(z,pm(mix(uInk,vec3(0.),.3),.20*ss(5.,-1.,b)*(1.-ed)*o));float rim=ss(-2.4,-.2,b);z=over(z,pm(mix(col,pap*.93,rim*.5*(1.-s)),ed*o));}
float kk=uBad>0.?uBad:0.;float sd=SR(q,f.r);float a=ss(1.1,-.9,sd+(n-.5)*(1.3+kk*1.2)+ss(.7,1.5,kk)*(n+.3)*5.);f.g=GP(q,f.rg);float gap=min(f.g,1.-f.g);float heal=uWin>0.?ss(.0,.55,uWin):1.;a*=mix(ss(.012,.05,gap),1.,heal);float dens=.76+.24*ss(-3.4,-.3,sd)+(n-.5)*.34;float hal=exp(-max(sd,0.)/3.4)*.20*(1.+2.*ss(0.,.5,uWin)*(1.-ss(.5,1.6,uWin)));dens*=1.-.30*ss(.1,.8,kk);float life=uInkA*(1.-ss(.75,1.6,kk));hal*=1.+1.6*ss(.1,.9,kk);z=over(z,pm(uAcc,hal*life*(L>.5?.6:1.)));z=over(z,pm(uAcc*(1.-.16*ss(-2.,0.,sd)),a*dens*life));return z;}
vec4 lens(vec2 d,float r,vec4 u,vec4 i){float an=atan(d.y,d.x);float e=length(d)-r*(1.+.022*sin(an*2.+uT*3.1)+.014*sin(an*3.-uT*4.3));vec2 h=d/r;float in_=ss(.8,-.8,e);vec4 z=over(u,pm(vec3(0.),(1.-in_)*.30*ss(13.,0.,length(d-vec2(3.,6.))-r)));vec3 c=i.rgb;float cr=ss(-17.,0.,e);c*=1.-.34*cr*ss(.5,-.9,h.y+h.x*.5);c+=.38*cr*ss(-.3,1.,h.y*.9+h.x*.5);c=mix(c,vec3(1.),.92*ss(.085,.055,length((h-vec2(-.42,-.60))*vec2(.8,1.5)))+.7*ss(.035,.02,length(h-vec2(-.60,-.40))));z=over(z,vec4(c*in_,in_)*i.a);z=over(z,pm(vec3(.12,.10,.09),.36*ss(1.3,.2,abs(e))));return z;}
`,
  // 末世：石面上的墨点。灰一擦就掉；笔是凿子，凿出一道槽；镜片是磨圆的水晶
  survival: `vec4 scene(vec2 q,float L){vec4 f=texture2D(uF,FQ(q));float k=uBad>0.?ss(0.,1.2,uBad):0.;vec2 q0=q;float n=fb(q*1.2),n2=fb(q*5.3+70.),g=wn(q*2.);Ph p=near(q);bool me=isMe(p.id);float o=(me?1.:uOth)*hv(p.id);float bad=max(p.s.y,me?k:0.);vec4 z=vec4(0.);
float cn=f2(vec2(dot(q,vec2(.8,.6))*.20,dot(q,vec2(-.6,.8))*.66)+p.id*61.)*.86+fb(q*2.2)*.14;float reach=me&&uBad>0.?ss(0.,60.,uBad*560.-length(q-uJ.xy)):1.;float cr=bad>.01?ss(.0135,.004,abs(cn-.5))*reach*ss(.02,.3,bad):0.;vec2 sh=bad>.01?vec2(sign(cn-.5)*2.4,-sign(cn-.5)*1.4)*bad*reach:vec2(0.);
float ch=fb(q*2.3+130.);float b=p.b+(n2-.5)*1.7+ss(.66,.8,ch)*5.*(me?1.-ss(.3,1.2,uWin):1.);float ed=ss(.5,-.5,b);if(b<3.){vec3 c=pic(p,sh);float y=lum(c);float r=length(p.l/p.h);float w=me?uWin*.95-.55-(1.-min(r,1.))*.7:0.;w=ss(0.,.4,w);float yg=lev(y,p);float t=uLt>.5?1.-yg:yg;t=ss(-.04,1.02,t);float dot_=ss(.42,.58,.5+(t-.02-(g*.66+n2*.34)*.96)*1.5);vec3 slab=uLt>.5?mix(uBg,vec3(1.),.30):mix(vec3(.075,.08,.09),uBg,.22);slab*=1.-.22*ss(.62,.8,n2);
vec3 raw=mix(slab,uLt>.5?mix(uK,vec3(0.),.2):uK,dot_*.82);float s=max(f.b,w);float cut=step(g*.7+n2*.3,s*1.12);vec3 cl=c*(1.-.10*ss(.66,.82,n2))*1.02;vec3 col=mix(raw,cl,cut);if(L>.5)col=c;col=mix(col,uLt>.5?mix(uInk,vec3(0.),.5):vec3(.015),cr);col+=ss(.045,.02,abs(cn-.5-.02))*cr*.0;col*=1.-bad*.20*(L>.5?0.:1.);z=pm(col,ed*o);}
vec2 qq=q;float vis=1.-ss(1.0,1.6,uBad);float jag=(n2-.5)*3.+(g-.5)*1.3;float sd=SD(qq)+jag;float su=SD(qq+vec2(1.6,1.8))+jag,sv=SD(qq-vec2(1.6,1.8))+jag;float gr=ss(.6,-.6,sd-.6);float G=0.;float par=0.;if(uWin>0.){par=GP(qq,texture2D(uF,FQ(qq)).rg);G=ss(0.,.05,uWin*.62-min(par,1.-par));}vec3 pit=mix(uBg,vec3(0.),uLt>.5?.62:.55);float hi=ss(.6,-.6,su-.6)*(1.-gr),lo=ss(.6,-.6,sv-.6)*(1.-gr);float A_=uInkA*vis;
float gd=clamp((sv-su)*.22,-1.,1.);vec3 gold=uGold*(.74+.30*n+.10*g)+vec3(.42,.36,.24)*max(0.,gd)*ss(.2,-1.8,sd)-vec3(.30,.26,.20)*max(0.,-gd);z=over(z,pm(uLt>.5?vec3(1.):uK,lo*.85*A_));z=over(z,pm(vec3(0.),hi*.55*A_));z=over(z,pm(mix(mix(pit,uAcc,.62-.30*ss(0.,-3.,sd)),gold,G),gr*A_));float sp=step(.978,g)*ss(20.,2.,sd)*step(.5,n2);z=over(z,pm(G>.5?uGold:uK,sp*.75*A_));return z;}
vec4 lens(vec2 d,float r,vec4 u,vec4 i){float an=atan(d.y,d.x);float e=length(d)-r*(1.+.030*(fb(vec2(an*36.,5.))-.5)*2.);vec2 h=d/r;float in_=ss(.6,-.6,e);vec4 z=over(u,pm(vec3(0.),(1.-in_)*.5*ss(9.,0.,e)));vec3 c=i.rgb;float ri=ss(-6.5,-5.5,e);float fc=floor((an+3.1416)/.42);float fv=wn(vec2(fc*3.,8.));c=mix(c,c*.55+vec3(.75)*(.25+.65*fv)*ss(-1.2,1.,h.x*-.5-h.y),ri*.8);c+=.10*ss(.12,.1,abs(h.x*.7+h.y*.7+.62));z=over(z,vec4(c*in_,in_)*i.a);z=over(z,pm(vec3(.96,.95,.9),.8*ss(1.1,.3,abs(e+6.))));z=over(z,pm(vec3(.05),.9*ss(1.6,.6,abs(e))));return z;}
`,
  // 城市：夜里的墙。手指是灯，走了就暗；笔是灯管，通了电才算数
  cyber: `vec4 scene(vec2 q,float L){vec4 f=texture2D(uF,FQ(q));f.g=GP(q,f.rg);float sd=SR(q,f.r);float n=fb(q*1.1),g=wn(q*2.);Ph p=near(q);bool me=isMe(p.id);float o=(me?1.:uOth)*hv(p.id);vec4 z=vec4(0.);
float m=min(f.g,1.-f.g)*2.;float lit=0.,all=0.,lg=1.;if(uWin>0.){lit=ss(0.,.03,uWin*1.5-m);lg=ss(-.02,.22,uWin*1.5-m);all=uWin<.70?0.:(uWin<.76?.9:uWin<.84?.15:uWin<.90?1.1:uWin<.95?.45:1.);lit*=uWin<.70?1.:max(all,.12);}
if(uBad>0.){lit=ss(0.,.03,uBad*1.7-m)*step(m,.93);lg=ss(-.02,.22,uBad*1.7-m)*ss(1.,.74,m);float t=uBad-.55;float fl=t<0.?1.:t<.07?.1:t<.16?1.25:t<.24?.05:t<.30?.8:t<.44?.0:t<.47?.5:0.;lit*=fl;all=fl*step(.0,t)*.5;}if(uTube>0.)lit=max(lit,uTube*exp(-length(q-uP.xy)/20.)*.9);
float bad=max(p.s.y,me?ss(.5,1.1,uBad):0.);vec3 nz=mix(uAcc,vec3(1.),.10);float glow=exp(-max(sd,0.)/10.)*(lit>.0||m>.9?max(lit,m>.9&&uBad>0.?all*2.:0.):0.)*lg;if(L<.5){float wl=f.b*f.b*.17*(.7+n*.6);z+=vec4(mix(uK,uAcc,.35)*wl,wl*.55)*uOth;float gg=glow*.55*(.75+n*.5);z+=vec4(nz*gg,gg*.6);}
float b=p.b;float ed=ss(.6,-.6,b);if(b<1.){vec3 c=pic(p,vec2(0.));float y=lum(c);float r=length(p.l/p.h);vec3 deep=mix(uBg*.5,mix(vec3(.56,.66,.84),uAcc,.30),lev(y,p)*.66);deep+=(g-.5)*.03;deep*=1.-.45*bad;float fx=fract(p.id*.37+.2)-.5,fy=fract(p.id*.61+.1)-.5;float fold=1.-.13*ss(.012,.0,abs(p.l.x/p.h.x*.5-fx*.5+(n-.5)*.01))-.09*ss(.016,.0,abs(p.l.y/p.h.y*.5-fy*.5));deep*=fold;float w=me&&uWin>0.?all*(.62+.38*ss(1.3,.2,uWin-1.4+(1.-min(r,1.))*0.+.0)):0.;w=me&&uWin>1.?mix(w,1.,ss(1.,1.8,uWin)):w;
float s=clamp(f.b*1.15,0.,1.);vec3 col=mix(deep,c*1.04*fold,max(s,w));if(me)col+=c*nz*all*.10;col+=c*nz*glow*1.1*(1.-max(s,w)*.8);if(me&&uBad>.5)col*=1.-.55*ss(.5,1.,uBad)*(1.-all);if(L>.5)col=mix(c,c*.75,bad);z=over(z*(1.-ed*.0),pm(col,ed*o));z=over(z,pm(mix(uK,uAcc,.4),.35*ss(1.1,.2,abs(b+.6))*o*(L>.5?.3:1.)));}
float t=sd;float body=ss(.6,-.6,t-.4);float el=ss(.018,.010,min(f.g,1.-f.g))*step(.0,uWin+uBad-.0001);float gl=ss(1.0,.2,abs(t+.2));float dead=1.;vec3 gc=mix(uK,vec3(.75,.8,.85),.5);float A_=uInkA*(1.-ss(1.1,1.6,uBad));z=over(z,pm(vec3(.02,.02,.03),body*.55*A_));z=over(z,pm(gc,(gl*.62+.30*ss(1.,.1,abs(t+2.6)))*A_*(1.-lit*.7)*dead));z+=vec4(nz,.8)*exp(-max(t+2.,0.)/2.6)*lit*.95*A_;z=over(z,pm(mix(nz,vec3(1.),.86),ss(1.3,-.5,t+1.7)*clamp(lit,0.,1.)*A_));z=over(z,pm(mix(uBg,gc,.45),el*body*.95*A_));if(uBad>.5&&uBad<1.1){float a=(f.g-.5)/.038;if(abs(a)<1.){float k=floor(uT*22.);float on=step(.3,wn(vec2(k,3.)));for(int i=0;i<2;i++){float w=k*37.+float(i)*91.;float h=abs(fb(vec2(a*7.+w,w*.7))-.42)*26.*(1.-a*a);float dd=abs(sd+3.3-h);float br=ss(.36,.5,fb(q*.9+w));z+=vec4(1.,.95,.86,1.)*ss(1.2,.1,dd)*br*on*A_*(i==0?1.:.55);z+=vec4(nz,.6)*exp(-dd/4.)*.45*br*on*A_;}}}return z;}
vec4 lens(vec2 d,float r,vec4 u,vec4 i){float e=length(d)-r;float in_=ss(.7,-.7,e);vec4 z=over(u,vec4(i.rgb*in_,in_)*i.a);z.rgb+=i.rgb*in_*mix(vec3(1.),uAcc,.4)*.20*ss(-26.,0.,e);float t=abs(e-3.5)-3.;vec3 nz=mix(uAcc,vec3(1.),.1);float gw=exp(-max(t,0.)/9.)*.62*(e<0.?.55:1.);z+=vec4(nz*gw,gw*.6);z=over(z,pm(mix(nz,vec3(1.),.86),ss(.8,-1.2,t)));return z;}
`,
};
// 开了掷骰的：还没到的图只有一圈细边，里面很淡地一明一暗；图淡进来，它就淡掉
const WAIT = `vec4 hold(vec2 q){vec4 z=vec4(0.);for(int i=0;i<4;i++){float v=1.-hv(float(i));if(uR[i].z<1.||v<=.001)continue;vec2 l=q-uR[i].xy;float c=cos(uS[i].x),s=sin(uS[i].x);l=vec2(l.x*c+l.y*s,-l.x*s+l.y*c);vec2 e=abs(l)-uR[i].zw+3.;float b=length(max(e,0.))+min(max(e.x,e.y),0.)-3.;z=over(z,pm(uInk,(ss(.6,-.6,b)*(.025+.04*uWv)+ss(1.1,.2,abs(b+.8))*.42)*v));}return z;}`;
const MAIN = `${WAIT}void main(){vec2 p=vec2(gl_FragCoord.x,uPx.y-gl_FragCoord.y)/uPx.z+uO;vec2 q=(p-uC.xy)/uC.z;vec4 z=over(scene(q,0.),hold(q));if(uL.w>2.){vec2 d=p-uL.xy;float e=length(d);if(e<uL.w+30.){vec4 i=vec4(0.);if(e<uL.w+4.){float t=e/uL.w;vec2 fq=vec2(uC.w,uL.z)+d*mix(1./2.5,1./1.55,t*t*t*t);i=over(vec4(mix(uBg,vec3(0.),.12)*.96,.96),scene(fq,1.));}z=lens(d,uL.w,z,i);}}if(uE.z>0.){vec2 e=min(p-uE.xy,uE.xy+uE.zw-p)/16.;z*=clamp(e.x,0.,1.)*clamp(e.y,0.,1.);z.a=max(z.a,max(z.r,max(z.g,z.b)));}gl_FragColor=z*uIn;}`;
// 每张图量一次：最暗 2%、最亮 2%、中间那一档，算出没看过时该提多亮（原型 tone()）
const TONE = `precision highp float;
uniform sampler2D uP;
float L(vec2 u){return dot(texture2D(uP,u).rgb,vec3(.3,.59,.11));}
void main(){
vec3 lo=vec3(0.),hi=vec3(1.),want=vec3(.02,.98,.5);
for(int k=0;k<7;k++){
vec3 mid=(lo+hi)*.5,c=vec3(0.);
for(int y=0;y<48;y++)for(int x=0;x<48;x++)c+=step(vec3(L((vec2(float(x),float(y))+.5)/48.)),mid);
vec3 up=step(c/2304.,want);
lo=mix(lo,mid,up);hi=mix(mid,hi,up);
}
vec3 m=(lo+hi)*.5;
if(m.y-m.x<.12){m.x=max(0.,m.z-.06);m.y=m.x+.12;}
float md=clamp((m.z-m.x)/(m.y-m.x),.06,.9);
gl_FragColor=vec4(m.x,m.y,clamp(log(.46)/log(md),.45,1.7)*.5,1.);
}`;

module.exports = { VS, TONE, frag: (look) => HEAD + (SCENE[look] || SCENE.stardust) + MAIN };
