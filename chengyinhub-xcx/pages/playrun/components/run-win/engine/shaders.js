/* 着色器。从原型 win.js 照搬，改了四处：
   1 宠物不在这块画布里，所以它的影子用缩小的轮廓（sil）算；天、地、二十片光都让开它（petAt），它身上的明暗单独一层（PET_FS）。
   2 网页最后补的那层天空色，这里并进天那一层；天光照到地上的那份也在天那一层里算。
   3 最后一行都过一遍 fin 或 over：不透明度至少和颜色一样大，叠到下面那块画布上才对。
   4 look 写成常量，每套主题只编自己那一份。 */
const SPREAD = 620, FAR = 150;   // 光从骰子走到天边要多久、多远；离得越远走得越快，屏幕上看是匀的
const NOISE = 'float H(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}float N(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(H(i),H(i+vec2(1,0)),f.x),mix(H(i+vec2(0,1)),H(i+vec2(1,1)),f.x),f.y);}float grain(vec2 p,float s,float th){vec2 z=floor(p/s),f=fract(p/s)-.5-.5*(vec2(H(z+5.),H(z+9.))-.5);return step(th,H(z))*smoothstep(.34,.12,length(f))*(.45+.55*H(z+2.));}float gon(vec2 q,float n,float r){float a=atan(q.y,q.x)+r,s=6.2832/n;return length(q)*cos(mod(a,s)-s*.5);}vec3 vor(vec2 p){vec2 i=floor(p),f=fract(p);float a=9.,b=9.,e=9.,h=0.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(float(x),float(y)),o=vec2(H(i+g),H(i+g+17.));float d=length(g+o-f);if(d<a){e=b;b=a;a=d;h=H(i+g+5.);}else if(d<b){e=b;b=d;}else if(d<e)e=d;}return vec3(b-a,h,e-a);}';
const UNI = 'uniform float dim,ka,kb,t,R,lit,glo,gain,au,aR,aP,full;uniform vec3 A,B,cA,cF,cB;uniform vec4 petBox;uniform vec2 res;uniform float vh,onp;';
/* 一个坐着的身子：u 0～1 从左到右，y 0～1 从脚到头 */
/* 宠物的轮廓。能拿到它这一刻真画的那一格就用那一格（win.js 的 live），拿不到用切图缩出来的小轮廓（mask.js）：cell 是贴图里从哪起、是哪一种（0 没有，.5 缩好的，1 真画的）、朝哪边，cel2 是正在淡掉的上一个动作（同一张贴图），fade 是新的、旧的各剩多实，bend 是压扁、歪了多少，w 是框有几个身高；没有就两个椭圆。
   q：横 0～1 是框宽，竖 0～1 是框高 */
const SIL = `uniform sampler2D mask;uniform vec4 cell,cel2,bend;uniform vec2 fade;
float body(vec2 q){return min(length((q-vec2(.5,.36))/vec2(.50,.40)),length((q-vec2(.5,.70))/vec2(.34,.30)));}
float one(vec4 c,vec2 u){float z=c.z>.9?1.8:1.5;u=vec2(u.x*c.w/z+.5,(u.y+.1)/z);if(u.x<.02||u.x>.98||u.y<0.||u.y>.98)return 0.;u.y=clamp(u.y,.02,.98);float m=texture2D(mask,c.xy+vec2(u.x,1.-u.y)*(c.z>.9?vec2(1.):vec2(.125,.25))).r;return c.z>.9?smoothstep(.12,.88,m):smoothstep(.62,.96,m);}
float sil(vec2 q){if(cell.z<.1)return 1.-smoothstep(.86,1.06,body(q));vec2 u=vec2((q.x-.5)*petBox.z/petBox.w,q.y)*bend.w;u.y/=bend.y;float hh=clamp(u.y+.02,0.,1.1);u.x=(u.x-bend.z*hh*hh)/bend.x;
  float a=fade.x*one(cell,u);return fade.y>.01?1.-(1.-a)*(1.-fade.y*one(cel2,u)):a;}
float petTo(vec2 o){vec2 p=vec2(gl_FragCoord.x*res.x,vh-gl_FragCoord.y*res.y)+o*petBox.w;return petBox.w<1.||abs(p.x-petBox.x)>petBox.w*1.1||abs(p.y-petBox.y+petBox.w*.65)>petBox.w*1.1?0.:sil(vec2((p.x-petBox.x)/petBox.z+.5,(petBox.y-p.y)/petBox.w));}float petAt(){return petTo(vec2(0.));}`;
const FIN = 'vec4 fin(vec3 c,float a){c=clamp(c,0.,1.);return vec4(c,clamp(max(a,max(c.r,max(c.g,c.b))),0.,1.));}';
/* 网页是在一张实的画布里往上加光，这里隔着一层透明的，光一亮，不透明度跟着高，把底下的颜色吃掉了。b 是底下大概什么颜色：吃掉多少补回多少，加完和网页一样亮 */
const OVER = 'float mx(vec3 c){return max(c.r,max(c.g,c.b));}vec4 over(vec3 c,float a,vec3 b){b=clamp(b,.004,.92);float n=clamp(mx(-c/b),0.,1.-a);c+=b*n;a+=n;float A=clamp(max(a,mx((c-b*a)/(1.-b))),0.,1.);c=clamp(c+b*(A-a),0.,1.);return vec4(c,max(A,mx(c)));}';
const FRONT = `
float since(float d){return t-${(SPREAD / 1000).toFixed(3)}*pow(max(d,.001)/${FAR}.,.4545);}
vec2 front(vec2 q,float d,vec2 cell,float cd){
  if(R<=0.)return vec2(0.);
  if(look==1){float l=0.,e=0.;for(int i=0;i<4;i++){float f=float(i),r=R*(1.-.21*f),g=gon(q,9.+f*2.,f*1.7+.4)*1.04-r;l+=.25*step(g,0.);e=max(e,step(0.,g)*exp(-g/max(.35,r*.045))*(1.-.18*f));}return vec2(l,-e);}
  if(look==2){float g=(d-R)/max(1.2,R*.07);float s=since(d);return vec2(1.-smoothstep(-1.2,.2,g),exp(-g*g)*exp(-max(s,0.)*2.));}
  if(look==3){float s=since(cd)-H(cell+3.)*.13,b=s<0.?0.:s<.05?1.:s<.10?.12:s<.15?.8:s<.19?.3:1.;return vec2(b,s<0.?0.:exp(-s*7.));}
  return vec2(1.-smoothstep(R*.8,R,d),0.);}`;
/* 骰子和宠物脚下那两摊光有多亮，照原型 stage.js 的 pl。floorAt：底下那块画布的地在这一点是什么颜色（run-ground 的 light() 同一笔账：灯、纸边上的暗、骰子脚下调过的那摊 dc） */
const POOL = 'float lampAt(vec2 p){vec2 a=(p-A.xz+vec2(0.,1.6))/vec2(3.3,5.4),b=(p-P.xz+vec2(0.,3.))/vec2(9.,11.);return max(exp(-dot(a,a)),exp(-dot(b,b))*.9)*pool;}uniform vec3 dc;uniform float dca,dusk;vec3 floorAt(vec2 p,vec3 b,vec3 lamp){vec2 a=(p-A.xz+vec2(0.,1.6))/vec2(3.3,5.4);float g=lampAt(p)/max(pool,.01);b=mix(b,lamp,g*pool*(look==1?1.12:1.))*(1.-(1.-g)*dusk);return mix(b,dc,min(1.,exp(-dot(a,a))*1.25)*dca);}';
const HEAD = 'precision highp float;\n#define look LOOK\n';
const FULL_VS = 'attribute vec2 p;varying vec2 v;void main(){v=p;gl_Position=vec4(p,0.,1.);}';

/* 打在地上的光，到了远处一律融进背景：地平线底下 170 像素里慢慢没有，多亮都没有硬边。让出来的地方由天接着画。照原型 stage.js 的 melt */
const MELT = 'float melt(float dn){float q=clamp(dn/170.,0.,1.);return q*q*(3.-2.*q);}';
/* 地：暗下去、亮起来、宠物和它那颗骰子被照出来的影子 */
const GROUND_VS = 'attribute vec2 p;varying vec3 w;uniform mat4 vp;uniform vec3 cam;void main(){w=vec3(cam.x+p.x*300.,.04,cam.z+p.y*300.);gl_Position=vp*vec4(w,1.);}';
const GROUND_FS = `${HEAD}varying vec3 w;${UNI}uniform vec3 P,cam;uniform vec2 pn,psz,org;uniform vec3 low,skyc,lamp;uniform vec2 S,D;uniform float hL,rb,ff,solid,flr,pool;${MELT}${NOISE}${SIL}${OVER}${POOL}${FRONT}
float shade(vec2 p){vec2 v=p-A.xz;float k=dot(v,pn),s=dot(P.xz-A.xz,pn)/(abs(k)<.001?.001:k),o=0.;if(s>0.&&s<1.){vec2 q=A.xz+v*s;float u=dot(q-P.xz,vec2(-pn.y,pn.x))/psz.x+.5,y=(hL*(1.-s)-P.y)/psz.y;if(u>0.&&u<1.&&y>0.&&y<1.)o=sil(vec2(u,y))*smoothstep(1.,.96,s)*exp(-(1.-s)*max(length(v),1.)*.022);}
  float l=dot(v,v),z=clamp(dot(B.xz-A.xz,v)/max(l,.01),0.,1.);if(z>0.&&z<.995&&hL*(1.-z)<rb*2.)o=max(o,1.-smoothstep(rb*.6,rb*1.1,length(A.xz+v*z-B.xz)));return o;}
void main(){vec2 p=w.xz+org,q=w.xz-A.xz;float d=length(q),far=1.-smoothstep(70.,200.,d);
  float r=floor(p.y/3.);vec2 br=vec2(p.x/4.5+mod(r,2.)*.5,p.y/3.),ce=vec2(floor(br.x),r);vec2 cc=vec2((ce.x+.5-mod(r,2.)*.5)*4.5,(r+.5)*3.)-org;
  vec2 f=front(q,d,ce,distance(cc,A.xz));float cd=length(w-cam),near=1.-smoothstep(26.,72.,cd),on=f.x*lit,fall=1./(1.+d*d*(look==0?.011:look==2?.003:.0016)),sh=shade(w.xz)*.8*near;
  float gr=1.;if(look==2)gr=.8+.45*N(p*1.7);if(look==3){vec2 e=abs(fract(br)-.5);gr=(.7+.5*H(ce))*(1.-.75*smoothstep(.455,.49,max(e.x*.985,e.y)))*(.75+.5*N(vec2(p.x*3.,p.y*.35)));}
  float a0=ka*exp(-d*d/26.),db=distance(w.xz,B.xz),b0=kb*exp(-db*db/30.);
  /* 亮只留在骰子脚边和光走过的那一段，往外很快暗下去；放开那一下扫过去的亮四分之一秒就退干净 */
  vec2 sg=B.xz-A.xz;float sk=clamp(dot(q,sg)/max(dot(sg,sg),.01),0.,1.),dl=length((q-sg*sk)*vec2(1.,.8)),lane=exp(-dl*dl/5.)*.5+exp(-d*d/13.)*.5,sweep=exp(-max(t,0.)*13.);
  float L=(on*near*(1.-sh)*mix(lane,fall,.35*sweep)+a0*.9);
  float dk=dim*(1.-clamp(on*(1.-sh)+a0+b0,0.,1.));if(look==1&&f.y<0.)dk+=.34*-f.y*lit;dk+=sh*on*.42;
  vec3 c=cA*L*gain*gr+cF*max(f.y,0.)*lit*(look==3?.5:.85)*far*(.25+.75*near)+cB*b0*gain*.8;
  if(look==2)c+=vec3(1.,.96,.85)*on*(1.-smoothstep(.15,.5,length(fract(p*7.)-.5)))*step(.992,H(floor(p*7.)))*(.4+.6*sin(t*9.+H(floor(p*7.)+3.)*40.))*step(d,34.)*.7;
  /* 幸运：平常亮的是面，这回亮的是缝。砖缝、纸的折痕、冰下的裂、尘连成的线，从你那颗往外一段一段通上金 */
  float cv=0.;if(au>.001){vec3 v;float px=max(cd,6.)*.00125;if(look==3){vec2 e=.5-abs(fract(br)-.5);v=vec3(min(e.x*4.5,e.y*3.),H(ce),9.);}else if(look==2){v=vor((p+vec2(N(p*.55),N(p*.55+9.))*2.4)/5.6);v.x*=2.8;}else{float z=look==1?7.5:5.2;v=vor(p/z);v.xz*=z*.5;}
    float gr=.45+1.1*N(p*1.3),wd=px*(look==0?.8:look==2?1.5*gr:1.25);
    float r1=aR-d-v.y*7.,on1=smoothstep(0.,2.5,r1),r2=aP-d-v.y*4.,hd=exp(-pow(abs(r1-1.6)/2.2,2.))*step(0.,r1+1.)+1.1*exp(-pow(abs(r2)/2.6,2.)),ln=1.-smoothstep(wd*.5,wd*1.6,v.x),ha=exp(-v.x/(px*9.+.09));
    if(look==0){ln*=.62;ha=ha*.5+2.6*exp(-v.z*v.z/(px*px*34.+.012))+.6*exp(-v.z/(px*8.+.12));}else if(look==2)ha*=.7*gr;else if(look==1)ha*=.55;
    vec3 G=vec3(1.,.64,.12),W=vec3(1.,.93,.7);float nz=1.-smoothstep(34.,95.,cd),far=1./(1.+d*.022);c+=(mix(G,W,.35)*ln*1.15+G*ha*.34+mix(G,W,.6)*(ln*1.4+ha*.55)*hd+G*full*step(.66,v.y)*(.1+.16*exp(-v.x*1.6)+.5*exp(-pow(abs(r2)/9.,2.)))*smoothstep(2.,14.,r1))*on1*au*nz*far;dk*=1.-.8*clamp(ln*on1*au,0.,1.);cv=clamp((ln*1.2+ha*.55)*on1*au*nz,0.,1.);}
  c/=1.+.62*max(c,vec3(0.));
  float al=(1.-smoothstep(200.,280.,cd))*melt(9.56*ff/max(.1,cam.z-w.z)),pm=1.-petAt();vec3 b=floorAt(w.xz,mix(low,skyc,solid*(1.-flr)),lamp)*(1.-dim*(1.-clamp(on,0.,1.))*(1.-flr*al));
  /* 天光照到地上的那一份也在底下，补的时候要算进去 */
  float ds=length(vec2(gl_FragCoord.x*res.x,gl_FragCoord.y*res.y)-(D+1.)*S*.5)/S.x*60.;b+=cA*lit*(1.-smoothstep(R*.8,max(R,.01),ds))*gain/(1.+ds*ds*.0011)*(look==0?.16:look==3?.24:.55)*sweep*(1.-flr*al);gl_FragColor=over(c*al,max(clamp(dk,0.,.92),cv)*al,b)*pm;}`;

/* 天：在所有东西后面。地平线以上盖得严严实实（solid 是盖上去几成），后面那一页的标题就看不见了；
   往下一直铺到脚边，地面那层越实、越近，照进来的越少，和网页叠的先后一样。low 是地没受光的颜色，skyc 是天的颜色 */
const SKY_FS = `${HEAD}varying vec2 v;uniform vec2 S,D;uniform vec3 low,skyc,lamp,P,cam;uniform float hzn,ff,solid,flr,pool;${UNI}${MELT}${NOISE}${SIL}${OVER}${POOL}${FRONT}
void main(){float dn=(hzn-v.y)*S.y*.5,ga=dn>1.?(1.-smoothstep(200.,280.,9.6*ff/dn))*melt(dn):0.,w=solid*(1.-ga),D0=9.6*ff/max(dn,1.),fl=flr*ga,pp=dn>1.?lampAt(vec2(cam.x+v.x*S.x*.5*D0/ff,cam.z-D0))*ga:0.,ks=(1.-fl)*(1.-pp),pm=petAt();float cover=solid;if(look==1)w=cover=0.;   // 纸本：城和纸都在底下那块画布上，是实的，这里只压暗，不盖。盖了城脚就发白，盖一半会露出一截故事页的红格线
  /* 只有缩好的小轮廓时，贴着它的那一圈不盖实：差一两像素时，露出来的是后面那一页，不是缺一块。照真画的那一格取的轮廓是准的，盖实，不然头顶一圈蓝边 */
  if(cell.z<.9&&dn<90.&&w>.01)w*=1.-max(pm,max(max(petTo(vec2(.05,0.)),petTo(vec2(-.05,0.))),max(petTo(vec2(0.,.05)),petTo(vec2(0.,-.05)))));
  vec3 one=vec3(.333);float own=ks*dot(skyc,one),sh=own/max(.001,own+pp*dot(lamp,one)+(look==1?fl*(1.-pp)*dot(low,one):0.));
 
  vec2 q=(v-D)*S*.5;float d=length(q)/S.x*60.,on;vec2 f;
  if(look==1){f=front(q/S.x*92.,d,vec2(0.),d);}else if(look==3){float c=floor(v.x*13.),h=H(vec2(c,4.));vec2 g=vec2(c,9.);f=front(q,d,g,26.+h*40.);f.x*=(1.-smoothstep(0.,.95*h+.15,(v.y-.28)/1.3))*.8;}else f=front(q,d,vec2(0.),d);
  on=f.x*lit;float fall=1./(1.+d*d*.0011),a=dim*(1.-clamp(on,0.,1.));if(look==1&&f.y<0.)a+=.3*-f.y*lit;a=clamp(a,0.,.92)*sh;
  if(look==1)a=1.-(1.-a)*(1.-.6*dim*smoothstep(-50.,40.,dn)*(1.-ga));   // 城比天多暗一点，照网页
  vec3 c=cA*on*gain*fall*(look==0?.16:look==3?.3:.55)*exp(-max(t,0.)*13.);if(look==0){float g=(d-R*.62)/max(2.5,R*.16);c+=mix(cA,cF,.4)*exp(-g*g)*(grain(q,4.6,.62)+grain(q+91.,2.9,.7)*.7)*lit*1.5*exp(-t*.9);c+=cF*exp(-g*g*.5)*lit*.05*exp(-t*2.);}
  c=c*ks+(1.-a)*(w*skyc+(1.-w)*cover*ks*(skyc-low));gl_FragColor=over(c,1.-(1.-a)*(1.-w),low)*(1.-pm);}`;
/* 宠物身上每一点还剩几成亮：从你那颗的方向被照亮，暗的时候跟着暗。照原型 PET_FS */
const LIT = `uniform float petHers;uniform vec2 pdir;
vec3 petLit(){float hh=petBox.w/bend.w;vec2 u=vec2((gl_FragCoord.x*res.x-petBox.x)/hh*.6875,.0748+(petBox.y-vh+gl_FragCoord.y*res.y)/hh*.6496)+vec2(.5,0.);
  float g=clamp(.55+dot(u-.5,pdir)*.9,0.,1.25)*onp,h=clamp(1.1-length(u-vec2(.5+pdir.x*.42,.08))*1.5,0.,1.)*petHers;return 1.-dim*(1.-clamp(g+h,0.,1.))+.5*(cA*g+cB*h);}`;
/* 骰子的光染到毛上：每一处按离灯多远、朝不朝灯算；轮廓和毛的明暗当成高低，照出来是毛，不是盖一层色。浅的地方（肚皮）吃色最多。照网页 die.js 的 DYE_FS。只有拿得到真画的那一格才算 */
const DYE = `uniform vec3 p1,p2,c1,c2;uniform float k1,k2,amb,wpp;
float lu(vec2 u){vec4 t=texture2D(mask,u);return dot(t.gba,vec3(.3,.59,.11))*t.r;}
vec3 lampOn(vec3 V,vec3 c,float k,vec3 n,vec3 tx,float l,float ed,float R){float r=length(V);vec3 d=V/max(r,.01);float wr=clamp((dot(n,d)+.18)/1.18,0.,1.),at=1./(1.+pow(r/R,3.4))*exp(-max(0.,-V.y-1.2)/2.3),side=max(0.,dot(normalize(n.xy+1e-4),normalize(d.xy+1e-4)))*ed;return c*k*at*(wr*wr*(tx*.95+vec3(l)*.75+.05)+side*(.45+l)*1.1);}
vec4 dye(){if(cell.z<.9||k1+k2<.01)return vec4(0.);vec2 px=vec2(gl_FragCoord.x*res.x,vh-gl_FragCoord.y*res.y),q=vec2((px.x-petBox.x)/petBox.z,(petBox.y-px.y)/petBox.w),u=vec2(q.x*petBox.z/petBox.w,q.y)*bend.w;u.y/=bend.y;float hh=clamp(u.y+.02,0.,1.1);u.x=(u.x-bend.z*hh*hh)/bend.x*cell.w;u=clamp(vec2(u.x/1.8+.5,1.-(u.y+.1)/1.8),.02,.98);
  vec4 t=texture2D(mask,u);vec2 e=vec2(.0063,0.),b=vec2(.036,0.);float l=lu(u);vec2 g=vec2(lu(u+e.xy)-lu(u-e.xy),lu(u-e.yx)-lu(u+e.yx)),a=vec2(texture2D(mask,u+b.xy).r-texture2D(mask,u-b.xy).r,texture2D(mask,u-b.yx).r-texture2D(mask,u+b.yx).r);g.x*=cell.w;a.x*=cell.w;
  vec3 n=normalize(vec3(-a*1.05-g*2.6,.62)),w=vec3((px.x-petBox.x)*wpp,(petBox.y-px.y)*wpp,0.);float ed=clamp(length(a),0.,1.);vec3 o1=lampOn(p1-w,c1,k1,n,t.gba,l,ed,9.5),o=o1+lampOn(p2-w,c2,k2,n,t.gba,l,ed,4.4);
  o*=.45+smoothstep(.05,.6,l);o=.78*(1.-exp(-o*.95));float om=max(o.r,max(o.g,o.b)),hue=clamp((length(c1-vec3(1.,.48,.16))-.05)*3.6,0.,1.)*smoothstep(0.,.55,max(o1.r,max(o1.g,o1.b)));return vec4(o,clamp(amb*(1.-clamp(om*1.6,0.,1.))+mix(.50,.74,step(.9,c1.r)*step(c1.g,.4))*hue,0.,.8));}`;
/* pc 是它自己的底色，往上加颜色时用。own：比原图还亮的那一份底下那块画布自己叠了，这里不加 */
const PET_FS = `${HEAD}varying vec2 v;uniform vec3 pc;uniform float own;${UNI}${SIL}${LIT}${DYE}${FIN}
void main(){float pm=petAt();if(pm<.01){gl_FragColor=vec4(0.);return;}vec3 m=petLit();
  float k=min(m.r,min(m.g,m.b)),a=1.-min(k,1.),e=max(k-1.,0.)*.25*(1.-own);vec4 f=fin(pc*(m-k)+min(pc*2.,1.)*e,a+e),d=dye();gl_FragColor=fin(d.rgb+f.rgb*(1.-d.a),d.a+f.a*(1.-d.a))*pm;}`;
/* 空气：骰子周围的光晕、放开那一下 */
const AIR_FS = `${HEAD}varying vec2 v;uniform vec2 S,D;uniform float r,core,veil,rim,cr,hzn,ff;uniform vec3 low,lamp,P,cam;${UNI.replace('full;', 'full,pool;')}${SIL}${LIT}${MELT}${POOL}
void main(){vec2 q=(v-D)*S*.5;float d=length(q),x=d/r;vec3 c=cA*core*(.62*exp(-x*x*.9)+.3*exp(-x*.85))*mix(1.,.16+.84*smoothstep(.55,1.05,x),rim)+mix(cA,cF,.25)*veil*exp(-d/S.x*2.3);c+=cr*core*(mix(cF,vec3(1.),.6)*1.5*exp(-max(x-1.05,0.)*3.2)+cF*.42*exp(-max(x-1.,0.)*.9));   // 掷出 20：这一层画在骰子后面，四周一圈最亮
  /* 它身上、光还没照到的地上，那层暗已经有不透明度了，加光时先用掉这一份，不再往上垒，不然放开那一下底下就看不见了 */
  c/=1.+.55*c;c=clamp(c,0.,1.);float pm=petAt(),room=v.y<hzn?dim*.85*clamp(veil*4.,0.,1.)*smoothstep(R*2.,R*4.+20.,d/S.x*60.):0.;if(pm>.01){vec3 m=petLit();room=mix(room,clamp(1.-max(m.r,max(m.g,m.b)),0.,1.),pm);}
  /* 地还透着的地方（骰子自己身上不算），光一亮就把底下的颜色挡掉一份：挡掉多少补多少。纸本的光只把暗的揭开、不往上加，照到的地方地全透着 */
  float dn=(hzn-v.y)*S.y*.5,D0=9.6*ff/max(dn,1.),hid=max(0.,max(c.r,max(c.g,c.b))-room),see=1.-clamp(dim*(look==1?1.-min(lit,1.)*(1.-smoothstep(R*.8,max(R,.01),d/S.x*60.)):1.),0.,.92);
  if(dn>1.)c=clamp(c+floorAt(vec2(cam.x+v.x*S.x*.5*D0/ff,cam.z-D0),low,lamp)*min(hid,see)*melt(dn)*(1.-pm)*smoothstep(1.,1.25,x),0.,1.);
  gl_FragColor=vec4(c,max(0.,max(c.r,max(c.g,c.b))-room));}`;
/* 掷出 20：二十个面，一面一片光，从骰子里推出去。不做放射线。beams 决定推多远，glo 决定还剩多亮 */
const FAN_FS = `${HEAD}varying vec2 v;uniform vec2 S,D;uniform vec3 low;uniform float beams,spin,edge,hzn;${UNI}${MELT}${NOISE}${SIL}${OVER}
void main(){vec2 q=(v-D)*S*.5;float a=atan(q.y,q.x)/6.2832*20.+spin,k0=floor(a);vec3 c=vec3(0.);float dk=0.;
  for(int j=-1;j<=1;j++){float k=k0+float(j),m=mod(k,20.),h=H(vec2(m,2.)),h2=H(vec2(m,7.)),h3=H(vec2(m,12.)),g=(k+.5-spin)/20.*6.2832,ro=S.x*(.26+.92*fract(m*.618+h*.2))*(1.-exp(-beams*(2.6+2.2*h2)));vec2 u=vec2(cos(g),sin(g)),w=q-u*ro;
    float sz=ro*.105*(.75+.5*h3)+1.,d=gon(w,3.,-g+(h2-.5)*(1.+beams*1.4)+3.1416)-sz,b;
    if(look==1){b=step(d,0.)*(.62+.3*h);dk=max(dk,step(0.,d)*exp(-d/5.)*.3*glo);}
    else if(look==3){b=exp(-d*d/3.)*1.25+exp(-abs(d)/9.)*.3;}
    else if(look==0){b=exp(-d*d/14.)*(grain(w+m*37.,2.8,.12)*1.9+.16)+step(d,0.)*grain(w+m*17.,4.4,.45)*.75;}
    else{vec2 u2=vec2(-u.y,u.x);float sd=dot(w,u2)+dot(w,u)*(h-.5)*.7,ins=1.-smoothstep(-.7,.7,d);b=ins*mix(.10,.34,smoothstep(-.6,.6,sd))+ins*exp(-abs(sd)/.8)*.35+exp(-d*d/1.6)*.85+exp(-max(d,0.)/5.)*.10;}
    c+=mix(cA,cF,.15+.4*h3)*b*(.55+.45*h);}
  float pm=1.-petAt();gl_FragColor=edge>.5?vec4(0.,0.,0.,clamp(dk,0.,1.)*pm):over(c*glo*(look==1||look==2?.62:1.),0.,low*(1.-dim*(1.-clamp(lit,0.,1.)))*.8*melt((hzn-v.y)*S.y*.5))*pm;}`;
/* 一格一格：要够到几就有几格，掷出几点亮几格。冲过去的那几格（i 不小于 cnt）立着，从它那颗头顶穿出来 */
const STEP_VS = 'attribute vec3 c;attribute vec2 k;attribute float i;uniform float sz,pxk,tot,ember,cnt;uniform vec2 S;uniform vec3 cam;uniform mat4 vp;varying vec2 u;varying float n;void main(){u=k;n=i;float sz0=sz*(1.+.22*ember*step(tot,i+.5)),s=sz0*distance(c.xz,cam.xz)*pxk;if(i>cnt-.5){gl_Position=vp*vec4(c,1.);gl_Position.xy+=k*sz0*2./S*gl_Position.w;}else gl_Position=vp*vec4(c.x+k.x*s,c.y,c.z-k.y*s*1.55,1.);}';
/* 亮的是实心，没走到的是空心：关掉颜色，看实和空就知道走了几格、差几格。底是浅的，外面压一圈深边。aa 是一个像素在格子里有多宽 */
const STEP_FS = `${HEAD}varying vec2 u;varying float n;uniform float head,tot,op,ember,sec,bright,bk,cnt,pale,sz,dpr;uniform vec3 cA,cF,cX,cU;${FIN}
float shp(vec2 p){return look==1?max(abs(p.x)*.9+abs(p.y)*.5,abs(p.y))/.60:look==3?max(abs(p.x)*.80,abs(p.y))/.56:length(p)/.60;}
void main(){float d=length(u),past=step(cnt-.5,n),l=max(clamp(head-n,0.,1.),clamp(n+1.-(cnt-bk),0.,1.)*step(.001,bk)*(1.-past)),m=step(tot,n+.5)*(1.-past)*ember,q=shp(u),aa=max(2.6/max(1.,sz*dpr),.02);
  float on=1.-smoothstep(1.-aa,1.+aa,q*mix(1.,1.12,past)),ring=(1.-smoothstep(1.-aa,1.+aa,q))*smoothstep(.60-aa,.60+aa,q),h=exp(-d*d*3.);
  float hot=max(exp(-pow(max(head-n-1.,0.),2.)*.12)*step(n,head),bk>0.?exp(-pow(max(n-(cnt-bk),0.),2.)*.08):0.),far=1.-smoothstep(1.3-aa,1.3+aa,q);
  vec3 e=mix(cU,cX,.30*m);float a=ring*(1.-l)*mix(.46,.95+.05*sin(sec*3.+n),m)*(1.-past);vec3 o=e*a;a=max(a,far*(1.-l)*(1.-past)*(1.-pale)*.62);
  vec3 hc=mix(mix(mix(cA,cF,.18),vec3(1.),.45*hot),cF*.30,pale);float eg=(1.-smoothstep(1.35-aa,1.35+aa,q))*l*(1.-pale);o=mix(o,cF*.16,eg*.55*(1.-on));a=max(a,eg*.55);o=mix(o,hc*mix(mix(.62,1.,clamp(bright,0.,1.)),1.,pale),on*l);a=max(a,on*l);o+=cF*h*l*bright*(.30+.45*hot)*(1.-on)*(1.-.8*pale);
  gl_FragColor=fin(o*op,clamp(a,0.,1.)*op);}`;
/* 尘和雪。dies 是两颗骰子在屏幕上的 {x, y, 半径, 多远}：在它们后面的不画 */
const DUST_VS = `#define look LOOK
attribute vec3 dir;attribute vec4 q;uniform float t,Rm,px,dpr,cr;uniform vec3 A;uniform mat4 vp;uniform vec2 S;uniform vec4 da,db;varying float o;varying float h;
float hid(vec2 s,float w,vec4 d){return step(d.w,w)*step(distance(s,d.xy),d.z*.95);}
void main(){vec3 p;float s;h=q.x;
  if(look==2){float r=3.+q.x*46.,b=${(SPREAD / 1000).toFixed(3)}*pow(r/${FAR}.,.4545),k=t-b-q.y*.05,g=13.;float v=(4.+7.*q.z)*(1.-q.x*.35);p=A+vec3(dir.x,0.,dir.z)*(r+(1.5+3.*q.w)*max(k,0.));p.y=.1+v*k-g*k*k*.5;o=step(0.,k)*step(0.,p.y)*smoothstep(0.,.05,k)*.95;s=.34+.5*q.w;}
  else{float e=1.-exp(-t*(1.6+2.6*q.y));p=A+dir*(2.+Rm*q.x*e)+vec3(sin(t*.5+q.w*6.),cos(t*.4+q.z*6.),0.)*.5*t*.3;o=smoothstep(0.,.04,t)*(.42+.58*exp(-t*1.4))*(.45+.55*sin(q.w*9.+t*5.));s=.16+.42*q.z*q.z;}
  vec4 m=vp*vec4(p,1.);gl_PointSize=clamp(s*px/max(.5,m.w),1.5,13.*dpr);gl_Position=m;if(m.w<4.)o*=.25;vec2 z=vec2(m.x/m.w+1.,1.-m.y/m.w)*.5*S;o*=(1.-hid(z,m.w,da))*(1.-hid(z,m.w,db));if(cr>.5&&distance(z,da.xy)<da.z*1.05)o=0.;}`;
const DUST_FS = `precision highp float;varying float o;varying float h;uniform vec3 cA,cF;uniform float amp;${FIN}void main(){float d=length(gl_PointCoord-.5)*2.;gl_FragColor=fin(mix(cA,cF,h*.6)*(1.-smoothstep(.15,1.,d))*max(o,0.)*amp,0.);}`;
/* 扬起来的一小团：在哪、什么时候、往哪飞，都在顶点里 */
const PUFF_VS = 'attribute vec4 at;attribute vec4 v;attribute vec4 tint;uniform float sec,f,dpr;uniform mat4 vp;varying float o;varying vec3 c;void main(){float k=sec-at.w;vec3 p=at.xyz+v.xyz*k;p.y=max(.2,p.y-3.5*k*k);vec4 m=vp*vec4(p,1.);o=k<0.||k>.6?0.:clamp(.7-k*1.2,0.,1.);c=tint.rgb;gl_PointSize=o>0.?(.8+k*2.6)*v.w*f*dpr/max(1.,m.w):0.;gl_Position=o>0.?m:vec4(2.,2.,2.,1.);}';
const PUFF_FS = 'precision mediump float;varying float o;varying vec3 c;void main(){float d=length(gl_PointCoord-.5)*2.,a=(d<.35?mix(1.,.55,d/.35):mix(.55,0.,clamp((d-.35)/.65,0.,1.)))*o;gl_FragColor=vec4(c*a,a);}';
const of = (src, k) => src.replace('#define look LOOK', '#define look ' + k);
module.exports = { SPREAD, FAR, of, FULL_VS, GROUND_VS, GROUND_FS, SKY_FS, PET_FS, AIR_FS, FAN_FS, STEP_VS, STEP_FS, DUST_VS, DUST_FS, PUFF_VS, PUFF_FS };
