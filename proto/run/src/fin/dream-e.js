/* 入梦 e · 灯灭。一块 WebGL1 画布：票夹（拍成一张图）→ 一盏盏灭 → 只剩一小团火光 → 火光照到的地方是画里的屋子 → 天亮。
   坐标两套：屏幕（CSS 像素，y 向下）和画里的像素（360×480 那张封面，下面都叫「画里」）。镜头把画里的点放到屏幕上。
   素材见 site/assets/dream/e/SOURCES.md。 */
DREAM.of.e = (() => {
  /* 公用层在 LAND 那一刻要停半秒等第一屏画好：这半秒算进节拍里，画面不停。看到的一共 5 秒 */
  const LM = 2960, WAIT = 500, END = 4900, MS = END - WAIT, LAND = LM / MS, HOLD = .52, DIR = 'assets/dream/e/';
  const PRINT = {x0: 36, w: 270, h: 480}, PLAIN = {x0: 0, w: 360, h: 480}, GX = 27, GY = 48, AT = 1024;   // 版画的贴图只收了画里 x 36～306；别的封面整张都用。余温 27×48 格
  const CAT = {x: 98, y: 248, w: 68, h: 76}, EYE = [147.8, 273.8, 155.8, 273.8];     // 猫坐的地方；它看你的时候两只眼睛在哪儿
  /* 节拍，毫秒。灯一盏盏灭 → 火去找猫，日头倒着升回来 → 火灭，屋子沉进黑里，只剩猫眼 → 眼一闭，骰子上的数字亮了，照见地、照见阿蓬 */
  const LAMP = [16, 260, 440, 580], DIM = [340, 940], ZOOM = [580, 1620], DAWN = [1500, 2450], SUN = [1420, 2680], OUT = [2740, 2900], SINK = [2790, 3560], NEAR = [2700, 3440], EYES = [2980, 3200], SHUT = [3430, 3530], LIT = 3640;
  /* 没人碰的时候：火先往窗边去一下，再绕到猫的脸跟前。两下。[毫秒, 屏宽的几分之几, 屏高的几分之几] */
  const PATH = [[0, .44, .5], [600, .44, .5], [960, .43, .50], [1480, .74, .47], [1700, .75, .49], [2280, .53, .585], [2700, .54, .575], [4900, .54, .575]];

  const VS = 'attribute vec2 aP;varying vec2 vP;uniform vec2 uRes;void main(){vP=vec2(aP.x*.5+.5,.5-aP.y*.5)*uRes;gl_Position=vec4(aP,0.,1.);}';
  const HEAD = `precision highp float;varying vec2 vP;uniform vec2 uRes,uCam,uCen,uPar;uniform vec3 uArt;uniform float uS,uCatF,uCatOn;uniform vec4 uL;uniform sampler2D uNorm,uCatN;
    vec2 art(vec2 q){return vec2((q.x-uArt.x)/uArt.y,q.y/uArt.z);}
    vec2 cell(vec2 c,float f){return (clamp(c,.004,.996)+vec2(mod(f,4.),floor(f/4.)))/vec2(4.,2.);}
    vec2 catUV(vec2 q){return (q-vec2(${CAT.x}.,${CAT.y}.))/vec2(${CAT.w}.,${CAT.h}.);}
    float inBox(vec2 c){vec2 s=step(vec2(0.),c)*step(c,vec2(1.));return s.x*s.y*uCatOn;}
    float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}`;
  /* 影子：从这一点往火光走，路上有东西比光线高，就挡住。半分辨率画，影子本来就是软的 */
  const FS_SH = HEAD + `
    float hAt(vec2 q){float h=texture2D(uNorm,art(q)).b*36.-10.;vec2 c=catUV(q);if(inBox(c)>.5){float k=texture2D(uCatN,cell(c,floor(uCatF+.5))).b;h=max(h,k>.03?8.+k*13.:-10.);}return h;}
    void main(){vec2 q=(vP-uCen)/uS+uCam;float h0=hAt(q)+.7,j=ign(gl_FragCoord.xy),occ=0.;vec3 d=vec3(uL.xy-q,uL.z-h0);float far=length(d.xy);
      if(far<150.){for(int i=0;i<15;i++){float t=(float(i)+.35+j)/15.;t*=t;t*=min(1.,70./max(far,1.));float o=hAt(q+d.xy*t)-(h0+d.z*t);occ=max(occ,smoothstep(0.,1.4+16.*t,o));}}
      gl_FragColor=vec4(1.-occ,h0/36.+.28,0.,1.);}`;
  const FS = HEAD + `uniform sampler2D uWal,uRoom,uOut,uMask,uCat,uSh,uWarm;uniform vec4 uLamp,uGlow,uTk;uniform vec2 uCam0,uShPx;uniform vec3 uBounce,uBg,uSunC,uAvg;uniform float uHotL;uniform vec4 uSun,uEye;uniform vec2 uSink,uAnc;uniform float uS0,uR,uDim,uGain,uDawn,uFlame,uSmoke,uTime,uGeese;uniform vec2 uFl,uLean;uniform float uSeed,uBtn,uEdge,uFarK;uniform vec3 uFar;
    float h1(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
    float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1.,0.)),f.x),mix(h1(i+vec2(0.,1.)),h1(i+vec2(1.,1.)),f.x),f.y);}
    float box(vec2 p,vec4 b,float r){vec2 q=abs(p-b.xy-b.zw*.5)-b.zw*.5+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
    vec3 lampOut(vec3 c,float on,float g){float l=dot(c,vec3(.3,.59,.11));return c*on+vec3(1.,.42,.13)*(l*l*.9+l*.12)*g;}   // 灯丝：先丢掉颜色，最亮的地方最后才凉
    void main(){
      vec2 q=(vP-uCen)/uS+uCam,p0=uTk.xy+uTk.zw*.5+(q-uCam0)*uS0;float dTk=box(p0,uTk,uR);
      /* 票夹 */
      vec3 w=texture2D(uWal,vP/uRes).rgb;
      float below=smoothstep(uTk.y+uTk.w+8.,uTk.y+uTk.w+16.,vP.y),above=1.-smoothstep(uTk.y-14.,uTk.y-6.,vP.y),right=step(uRes.x*.5,vP.x),mid=(1.-below)*(1.-above);
      vec4 zone=vec4(mid*right,mid*(1.-right),below,above);
      float core=mix(1.,exp(-pow((vP.x-uRes.x*.5)/62.,2.))*(1.1-abs(vP.y-uBtn)/42.),below);
      vec3 col=lampOut(w,dot(zone,uLamp),dot(zone,uGlow)*core*mix(1.,.6,below));
      /* 火光在画里的位置和衰减 */
      vec2 a=art(q);vec4 nt=texture2D(uNorm,a);vec3 n=vec3(nt.rg*2.-1.,0.);n.z=sqrt(max(.02,1.-dot(n.xy,n.xy)));float h=nt.b*36.-10.;
      vec4 mk=texture2D(uMask,a);vec3 alb=texture2D(uRoom,a).rgb;
      vec2 qo=q+uPar;vec4 gz=vec4(0.);{vec2 qg=qo+vec2(-34.,15.)*uGeese;gz=texture2D(uOut,vec2((qg.x-36.)/270.,clamp(qg.y/346.,0.,1.)));}vec3 sky=texture2D(uOut,vec2((qo.x-36.)/270.,clamp(qo.y/346.,0.,1.))).rgb;sky*=1.-clamp((1.-gz.a)*2.,0.,1.)*.82;
      /* 日头：一枚平涂的红，边上有木版的毛刺。落下去的又从地平线后面升回来 */
      float sunA=0.;{vec2 sd=qo-uSun.xy;float sr=length(sd)+(ns(sd*.9)-.5)*.7;sunA=(1.-smoothstep(10.2,10.9,sr))*(1.-smoothstep(203.,206.,qo.y))*uSun.z;sky=mix(sky,mix(vec3(.88,.27,.15),vec3(.72,.10,.09),smoothstep(-9.,10.,sd.y))*(.90+.14*ns(qo*vec2(.5,3.))),sunA*(1.-clamp((1.-gz.a)*2.,0.,1.)));}
      vec2 cu=catUV(q-uPar*.18);float cb=inBox(cu),cA=0.;
      if(cb>.5){float cn1=floor(uCatF+.5);vec4 c=texture2D(uCat,cell(cu,cn1));cA=smoothstep(.2,.8,c.a);vec3 cn=texture2D(uCatN,cell(cu,cn1)).rgb;
        alb=mix(alb,c.rgb,cA);vec3 m=vec3(cn.rg*2.-1.,0.);m.z=sqrt(max(.02,1.-dot(m.xy,m.xy)));n=normalize(mix(n,m,cA));h=mix(h,8.+cn.b*13.,cA);mk*=1.-cA;}
      float open=mk.r;alb=mix(alb,sky,open);alb*=alb;                    // 转成线性光再算
      vec2 su=vP/uRes;su.y=1.-su.y;float vis=(texture2D(uSh,su+uShPx*vec2(.7,.3)).r+texture2D(uSh,su+uShPx*vec2(-.3,.7)).r+texture2D(uSh,su+uShPx*vec2(-.7,-.3)).r+texture2D(uSh,su+uShPx*vec2(.3,-.7)).r)*.25;
      vec3 lv=vec3(uL.xy-q,uL.z-h);float d2=dot(lv,lv),d=sqrt(d2),nl=dot(n,lv/d);
      float wrap=max(0.,(nl+.22)/1.22);                                  // 纸会透一点、散一点：背光面不是全黑
      vec2 ld=lv.xy/max(1.,length(lv.xy));float lick=1.+(ns(ld*2.2+vec2(uTime*3.1,-uTime*2.3))-.5)*.26+(ns(ld*5.+uTime*6.)-.5)*.08;float r2=uL.w*uL.w*lick*lick,att=1./(1.+d2/r2*2.6);att*=att;float wide=1./(1.+dot(lv.xy,lv.xy)/(r2*5.));wide*=wide;
      vec3 fire=vec3(1.,.60,.27);
      vec3 lit=alb*(fire*att*wrap*vis*6.2*uGain+uBounce*fire*wide*.42*uGain);
      vec3 sp=texture2D(uWarm,a).rgb;float warm=sp.r,seen=sp.g;
      lit+=alb*vec3(1.,.50,.24)*warm*warm*(.05+.30*max(0.,n.y*-.7+n.z*.35));
      /* 窗外泛一点灰蓝，只够看见猫在看你。最亮的始终是火 */
      float hz=smoothstep(-60.,200.,q.y);lit+=open*alb*uDawn*mix(vec3(.05,.085,.16),vec3(.15,.20,.29),hz);
      lit+=alb*uDawn*vec3(.012,.018,.032)*(.4+.6*n.z)+mk.b*alb*uDawn*vec3(.05,.07,.11);
      if(cA>.01)lit+=alb*cA*uDawn*vec3(.16,.23,.36)*pow(1.-n.z,1.3)*max(0.,-n.y+.45);   // 猫背上一道冷边
      /* 日头从窗格里照进来：窗台和榻榻米上的格子影、猫的影子，都跟着它转回去。猫就是日晷 */
      if(uSun.w>.002){vec2 sl=vec2((172.-uSun.x)/62.,.28+max(0.,206.-uSun.y)*.0125);float yb=290.+(q.x-76.)*.232,yt=402.+(q.x-76.)*.365,pl=step(yb,q.y)*mk.g,v=(q.y-yb)*1.15+step(yt,q.y)*26.;
        vec2 w0=vec2(q.x+sl.x*v,yb-3.-sl.y*v);float pen=.5+v*.022,sn=0.;for(int i=0;i<4;i++){float fi=float(i);vec2 o2=vec2(mod(fi,2.)-.5,floor(fi*.5)-.5)*pen*2.;vec2 w1=w0+o2;sn+=texture2D(uMask,art(w1)).r*step(2.,w1.y);}sn*=.25;
        float cv=max(0.,v-22.);vec2 cq=vec2(q.x+sl.x*cv*.9,319.-sl.y*cv*1.5);vec2 c3=catUV(cq);if(inBox(c3)>.5)sn*=1.-smoothstep(.25,.75,texture2D(uCat,cell(c3,floor(uCatF+.5))).a);
        float face=max(0.,dot(n,normalize(vec3(sl.x*.5,-.6,.5))));lit+=alb*uSunC*uSun.w*(sn*pl*1.25+cA*pow(face,2.)*smoothstep(.55,.0,cu.y)*.55);
        lit+=open*alb*uSunC*uSun.w*(.25+.95*exp(-pow((q.y-196.)/46.,2.)))*(1.-sunA)+open*sunA*vec3(.85,.05,.02)*uSun.w*.9;}
      if(uCatOn<.5){float lm=dot(alb,vec3(.3,.59,.11));lit+=alb*vec3(1.,.72,.42)*smoothstep(.28,.75,lm)*warm*uFlame*.9;}   // 画里最亮的地方（灯泡、白领子）火一过就自己亮起来
      if(uCatOn<.5&&uSun.w>.002){ /* 别的封面没有窗：票框就是窗。一方斜着的日光在画上往回走，亮的地方先接住它 */
        vec2 f0=q-uSun.xy;f0.x+=f0.y*uAnc.x;float lm=dot(alb,vec3(.3,.59,.11));vec2 ww=abs(f0)-vec2(58.,92.);float e0=max(ww.x,ww.y),bar=min(abs(abs(f0.x)-19.),min(abs(f0.y+30.),abs(f0.y-30.)));lit+=alb*uSunC*uSun.w*(1.-smoothstep(-3.,4.,e0))*smoothstep(1.2,4.,bar)*(.45+1.1*smoothstep(.02,.35,lm));}
      float edge=smoothstep(uArt.x+2.,uArt.x+24.,q.x)*(1.-smoothstep(uArt.x+uArt.y-16.,uArt.x+uArt.y-1.,q.x));lit*=mix(1.,edge,uDim);
      lit*=step(0.,q.y)*step(q.y,480.);float rim=smoothstep(0.,130.,q.y)*(1.-smoothstep(340.,480.,q.y))*smoothstep(uArt.x-6.,uArt.x+89.,q.x)*(1.-smoothstep(uArt.x+uArt.y-106.,uArt.x+uArt.y,q.x));rim=mix(1.,rim,uEdge);float cut=rim*mix(1.,exp(-dot(lv.xy,lv.xy)/(r2*.6)),uEdge);
      /* 暗处不是纯黑：没照到的地方是同一间屋子，只剩一点月光 */
      vec3 moon=vec3(.022,.036,.078)*uDim;lit+=alb*moon;lit=sqrt(1.-exp(-lit*1.35));
      vec2 qf=(vP-uRes*.5)/uFar.z+uFar.xy;vec3 far=texture2D(uRoom,art(qf)).rgb;if(uCatOn<.5)far=mix(uAvg*(1.05-.35*vP.y/uRes.y),far,smoothstep(.72,1.,uFarK));far=sqrt(1.-exp(-far*far*moon*1.35));
      /* 票：灯灭以后，只有火光照着的地方还看得见；看着看着，票面就成了屋子 */
      if(dTk<1.){vec3 f=texture2D(uWal,clamp(p0/uRes,0.,1.)).rgb;float e=att*wrap;vec3 fl2=1.-exp(-f*f*(fire*att*3.6*uGain+uBounce*fire*wide*.4*uGain)*1.35);f=mix(f,max(sqrt(fl2),far),uDim);col=mix(mix(col*(1.-uDim*uDim),far,uDim),f,(1.-smoothstep(-.5,.5,dTk))*rim);}
      else col=max(col*(1.-uDim*uDim),far);
      col=mix(col,lit,seen*cut);
      col+=(ign(gl_FragCoord.xy+uSeed)-.5)*(1.6/255.)*uDim;
      /* 屋子沉下去：暗处先没，亮处后没，一直沉到第一屏那片黑。没有边，也没有圈 */
      if(uSink.x>0.){float l=dot(col,vec3(.3,.59,.11)),t=uSink.x;vec2 k=(q-uAnc)/vec2(70.,60.);float near=exp(-dot(k,k)),keep=max(0.,1.-t*(1.12-.12*near));col*=pow(keep,1.35+.9*(1.-near))*mix(1.,smoothstep(t*.16,t*.16+.22,l+near*.06),t);col=max(col,uBg*t);
        if(uSink.y>0.){vec3 a0=texture2D(uRoom,a).rgb;vec2 k2=(q-uAnc)/vec2(44.,40.);col=max(col,a0*vec3(.80,.90,1.)*smoothstep(mix(.12,.86,smoothstep(.55,1.,uSink.x)),mix(.70,1.02,smoothstep(.55,1.,uSink.x)),dot(a0,vec3(.3,.59,.11))/uHotL)*exp(-dot(k2,k2))*uSink.y*.66*(1.-.45*smoothstep(.55,1.,uSink.x)));}}   // 没有猫的画：最亮的那一处最后才灭
      /* 猫眼：黑里最后两点光。眼底反出来的，绿里带金，中间一道竖的瞳孔 */
      if(uEye.x>.001){vec2 g=vP-vec2(uEye.z,uEye.w);float sp=4.*uS;g.x=abs(g.x)-sp;float w=2.25*uS,hh=1.5*uS*uEye.y,y0=min(1.,(g.x*g.x)/(w*w));float lid=hh*pow(1.-y0,.62),al=(1.-smoothstep(-.8,.8,abs(g.y)-lid))*step(abs(g.x),w)*step(.04,uEye.y);
        float pu=1.-smoothstep(.10,.24,abs(g.x)/w*(1.+.5*abs(g.y)/max(hh,.1)));vec3 ey=mix(vec3(.60,.66,.26),vec3(.96,.88,.52),smoothstep(.9,.1,length(g/vec2(w,max(hh,.1))-vec2(-.2,-.25))));ey*=1.-pu*.93;ey+=vec3(1.)*(1.-smoothstep(.10,.22,length((g-vec2(-.25*w,-.32*hh))/w)));
        col=mix(col,ey,al*uEye.x);col+=vec3(.34,.36,.14)*uEye.x*uEye.y*.20*exp(-dot(g,g)/(w*w*2.2));}
      /* 火苗：蓝根、白芯、橙边，被手带着歪 */
      if(uFlame>.01){vec2 f=(vP-uFl)/(17.*uFlame);float up=clamp(-f.y,0.,2.2);f.x-=uLean.x*up*up*.42+(ns(vec2(uTime*5.,up*1.6-uTime*7.))-.5)*.5*up;f.y+=uLean.y*up*.2;
        float wd=.62*sqrt(max(0.,(f.y+2.05)))*(1.-smoothstep(-.1,.62,f.y))*.78*(1.-.25*up*.45),body=1.-smoothstep(wd*.55,wd,abs(f.x));body*=step(-2.05,f.y);
        float core=1.-smoothstep(0.,.75,length(vec2(f.x*2.1,(f.y+.45)*.85)));vec3 fc=mix(vec3(1.,.42,.10),vec3(1.,.80,.42),smoothstep(-1.9,-.6,f.y));fc=mix(fc,vec3(1.,.97,.86),core);fc=mix(fc,vec3(.22,.38,.95),smoothstep(-.02,.42,f.y)*.8);
        col=mix(col,fc,body*.95);col+=vec3(1.,.55,.20)*.30*uFlame*exp(-dot(f+vec2(0.,.6),f+vec2(0.,.6))*.42);}
      /* 灭了：灯芯红一下，一缕烟 */
      if(uSmoke>0.&&uSmoke<1.){vec2 f=vP-uFl;float up=-f.y,rise=uSmoke*210.,x=f.x-sin(up*.045-uTime*2.6)*up*.09-(ns(vec2(up*.03-uTime*1.1,3.))-.5)*up*.22,wd=1.6+up*.075;
        float sm=exp(-x*x/(wd*wd))*smoothstep(-2.,10.,up)*(1.-smoothstep(rise*.55,rise,up))*(1.-uSmoke*.55);col+=vec3(.20,.24,.31)*sm*.85*(.7+.6*ns(vec2(x*.12,up*.05-uTime*2.)));col+=vec3(1.,.26,.06)*exp(-dot(f,f)/7.)*pow(1.-uSmoke,2.);}
      gl_FragColor=vec4(col,1.);}`;
  /* 第一屏从黑里亮起来。底下那一屏是真的，这里只决定每一点被照到多少：输出 (加进去的光, 1 − 照到的比例)。
     光从阿蓬那颗骰子的数字来：uD 它在哪儿、多大；uCap 是它真的样子（拍一张），好让数字先亮、别的面后亮；uAct 是阿蓬这一帧，拿轮廓当厚度算明暗。
     到最后照到的比例处处是 1，加的光是 0，画布就是全透明。 */
  const FS_L = `precision highp float;varying vec2 vP;uniform vec2 uRes,uPs,uBt;uniform float uLight;uniform vec4 uD,uK,uP,uB,uI,uCb;uniform vec3 uHd[10],uHk[10];uniform vec3 uC,uC2,uBg;uniform float uHor,uF,uMat,uTime,uSet,uAll,uSeed,uEm;uniform sampler2D uAct,uCap;
    float h1(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
    float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1.,0.)),f.x),mix(h1(i+vec2(0.,1.)),h1(i+vec2(1.,1.)),f.x),f.y);}
    float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
    float hull(vec3 h[10],vec2 q){float d=-9.;for(int i=0;i<10;i++)d=max(d,dot(h[i].xy,q)-h[i].z);return d;}   // 骰子真的轮廓：几条直边
    vec4 act(vec2 u){vec2 s=step(vec2(0.),u)*step(u,vec2(1.));return texture2D(uAct,u)*s.x*s.y;}
    vec2 G(vec2 p,float E){float k=E/max(1.,p.y-uHor);return vec2((p.x-uRes.x*.5)*k,uF*k);}         // 屏幕上的一点落在地上哪儿：横、远
    float sit(vec2 g,vec2 a,float r,vec2 l){vec2 d=g-l;float t=clamp(dot(a-l,d)/max(.01,dot(d,d)),0.,1.);return smoothstep(r*.55,r*(1.1+.5*length(g-a)/max(1.,length(a-l))),length(l+d*t-a));}   // 挡在光前面的一个圆柱：影子越远越散
    void main(){vec2 p=vP;float r=uD.z,T=0.;vec3 add=vec3(0.);
      float dy=uD.y+r*.92,E=(dy-uHor)/r;vec2 gl=G(vec2(uD.x,dy),E)+vec2(-.5,-1.15);
      /* 地 */
      if(p.y>uHor+1.){vec2 g=G(p,E),d=g-gl,pg=G(vec2(uP.x,uP.y),E),kg=G(vec2(uK.x,uK.y+uK.z*.9),E);float hh=1.15,q=dot(d,d)+hh*hh,ir=hh*hh*hh/(q*sqrt(q));
        float sh=sit(g,pg,uP.z/r*.26,gl);float kr=uK.z/r*(kg.y/max(.1,G(vec2(uD.x,dy),E).y));sh*=mix(1.,sit(g,kg+vec2(0.,.4),kr*.7,gl),uK.w);float e=ir*sh*(1.-.0*ns(g));
        float melt=smoothstep(0.,60.,p.y-uHor);
        float tk=0.;if(uK.w>.5){vec2 d2=g-kg-vec2(0.,-.5);float q2=dot(d2,d2)/(kr*kr)+1.2;tk=uI.z*1.9/(q2*sqrt(q2)+.0)*1.2;}
        T=1.-exp(-(e*uI.y*7.+tk*2.));float gr=0.;
        if(uMat<.5){ /* 星尘：地上的星点一颗一颗接住光 */ vec2 c=vec2(g.x*7.,g.y*3.2),i=floor(c);float a=h1(i),b=h1(i+4.1);vec2 f=fract(c)-.5-(vec2(b,h1(i+8.7))-.5)*.6;float px=7.*r/E*(p.y-uHor)/r*.0+1.;gr=step(.72,a)*exp(-dot(f,f)*38.)*(.5+.5*sin(uTime*7.+a*40.))*2.6*px;gr+=.16;}
        else if(uMat<1.5)gr=.34+.20*ns(g*vec2(9.,5.))+.10*ns(g*30.);                                                   // 纸：绒绒地漫开
        else if(uMat<2.5||uMat>3.5){vec2 c=g*vec2(1.7,1.5),i=floor(c);float a=h1(i),t=fract(uTime*(.8+a*.5)+a*7.),rr=length(fract(c)-.5-(vec2(a,h1(i+3.))-.5)*.4);gr=.10+.12*ns(g*3.)+1.5*exp(-pow((rr-t*.34)/.035,2.))*(1.-t);}   // 末世：雨圈的边先接住绿光
        else{ /* 城市：灯在湿石板上拉成一条条竖的倒影，一行行错开 */ float row=floor(log(1.+(p.y-uHor)*.02)*58.),j=(ns(vec2(row*.5,uTime*1.5))-.5)*(7.+(p.y-uHor)*.11),x=p.x-uD.x+j,x2=p.x-uRes.x*.95+j*1.4;float st=exp(-x*x/(260.+pow(max(0.,p.y-dy),1.35)*1.6))*exp(-max(0.,p.y-dy)/150.)*smoothstep(-r*1.2,r*.2,p.y-dy),s2=exp(-x2*x2/700.)*exp(-pow((p.y-uHor-70.)/62.,2.));gr=.10;add+=(uC*st*1.05+uC2*s2*.55)*uEm*(.62+.38*h1(vec2(row,7.)))*smoothstep(0.,46.,p.y-uHor)*(1.-uSet);}
        add+=uC*(e*uI.y*2.2)*gr*(1.-uSet);T*=melt;}
      /* 阿蓬：从脚照到脸 */
      if(uP.w>.5){float pu=uP.z;vec2 b=vec2(p.x-uP.x,uP.y-p.y)/pu;b.y/=1.+uPs.y;b.x=(b.x-uPs.x*b.y*b.y)/(1.-uPs.y*.7);vec2 u=vec2(b.x/1.4545+.5,1.-(b.y+.1152)/1.5394);vec4 c=act(u);float a0=.03,w=max(c.a,(1.-uLight)*.25*(act(u+vec2(a0,0.)).a+act(u-vec2(a0,0.)).a+act(u+vec2(0.,a0)).a+act(u-vec2(0.,a0)).a));
        if(w>.02){float a1=.045,a2=.10;vec2 gn=vec2(act(u+vec2(a1,0.)).a-act(u-vec2(a1,0.)).a,act(u+vec2(0.,a1)).a-act(u-vec2(0.,a1)).a)*.75+vec2(act(u+vec2(a2,0.)).a-act(u-vec2(a2,0.)).a,act(u+vec2(0.,a2)).a-act(u-vec2(0.,a2)).a)*.6;
          vec3 cc=c.rgb/max(c.a,.01);float lu=dot(cc,vec3(.3,.59,.11)),lx=dot(act(u+vec2(.012,.012)).rgb,vec3(.3,.59,.11))-lu;
          vec3 n=vec3(-gn,0.);n+=vec3(-lx,-lx,0.)*1.1;n.z=sqrt(max(.06,1.-min(.94,dot(n.xy,n.xy))));n=normalize(n);
          vec3 l=vec3((uD.xy+vec2(-r*.3,r*.1)-p)/pu,.42);float d2=dot(l,l);l/=sqrt(d2);float nl=max(0.,(dot(n,l)+.12)/1.12);
          float a=uI.y*1.5*nl/(.10+d2*1.25)+uI.w*2.2*(.35+.65*n.z);float t=1.-exp(-a);t=mix(t,1.,uAll);
          T=mix(T,t*uSet,min(1.,w*(1.6-.6*uLight)));add=mix(add,cc*mix(uC,vec3(1.),.22)*1.15*t*(1.-uSet),c.a);}}
      /* 你那颗：先被它从后面勾出一道边，再自己亮 */
      if(uK.w>.5){vec2 q=(p-uK.xy)/uK.z;float d=dot(q,q),hk=hull(uHk,q);if(hk<.02){vec3 n=vec3(q,sqrt(max(0.,1.-min(1.,d))));vec3 l=normalize(vec3((uD.xy-uK.xy)/uK.z,-.35));float rm=pow(max(0.,dot(n,l)),2.2)*uI.y*1.2,own=uI.z*(.5+1.6*max(0.,1.-length(q-vec2(.05,.05))*.9));float t=1.-exp(-(rm+own*2.));float in1=1.-smoothstep(-.012,.012,hk);T=mix(T,t,in1);add*=1.-in1;}}
      /* 它那颗：数字先亮，光再从里头透到别的面 */
      {vec2 q=(p-uD.xy)/r;float d=length(q),hk=hull(uHd,q),in1=1.-smoothstep(-.02,.02,hk);if(hk<.03){vec2 cu=(p-uCb.xy)/uCb.zw;vec3 cp=texture2D(uCap,vec2(cu.x,1.-cu.y)).rgb;float lu=max(cp.r,max(cp.g,cp.b)),num=uD.w>.5?smoothstep(.42,.74,lu)*smoothstep(.62,.40,length(q-vec2(0.,-.02))):exp(-d*d*9.);
          lu=smoothstep(.02,.5,lu);float t=max(num*uI.x,(1.-exp(-uI.y*(1.1+1.4*(1.-d))))*.96);T=mix(T,t*mix(.25,1.,uSet),in1);add=mix(add,((uC*.62+.38)*num*1.15+uC*lu*(.08+.42*exp(-d*d*3.)))*uI.x*(1.-uSet),in1);}
        add+=uC*exp(-max(0.,d-.35)*2.1)*.13*uI.x*(1.-uSet)*(1.-in1);}
      /* 它说的话：一张白纸，光从下面托上来。底下两行字归你那颗照 */
      if(uB.z>1.){float rr=min(uB.w*.5,uBt.y);vec2 q=abs(p-uB.xy-uB.zw*.5)-uB.zw*.5+rr;float bd=length(max(q,0.))+min(max(q.x,q.y),0.)-rr,ty=p.y-uB.y-uB.w;if(bd<.5||ty>-1.&&ty<9.&&abs(p.x-uBt.x)<10.-ty*1.05){vec2 l=(vec2(uP.x,uP.y-uP.z*.98)-p)/uP.z;T=1.-exp(-uI.w*1.5/(.05+dot(l,l)*2.6));add*=0.;}}
      if(uK.w>.5&&p.y>uK.y-uK.z*.3&&hull(uHk,(p-uK.xy)/uK.z)>0.){float d=length((p-uK.xy)/vec2(uK.z*1.7,uK.z));T=max(T,(1.-exp(-uI.z*4.2/(d*d)))*smoothstep(-.3,1.45,(p.y-uK.y)/uK.z));}
      T=1.-(1.-T)*(1.-uAll);T=clamp(T,0.,1.);vec3 c=uBg*(1.-T)+add;c+=(ign(gl_FragCoord.xy+uSeed)-.5)*(1.5/255.)*(1.-T);
      gl_FragColor=vec4(clamp(c,0.,1.),1.-T);}`;
  const VS_P = 'attribute vec2 aP,aT;attribute vec4 aC;varying vec2 vT;varying vec4 vC;uniform vec2 uRes;void main(){vT=aT;vC=aC;gl_Position=vec4(aP.x/uRes.x*2.-1.,1.-aP.y/uRes.y*2.,0.,1.);}';
  const FS_P = 'precision mediump float;varying vec2 vT;varying vec4 vC;uniform sampler2D uAt;void main(){float a=texture2D(uAt,vT).a*vC.a;gl_FragColor=vec4(vC.rgb*a,a);}';

  const load = f => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => { console.error('dream-e 缺图 ' + f); r(null); }; i.src = f; });
  /* 别的封面：没有分层，只有这一张图。用它自己的明暗做一点起伏，找出最亮的那一处。画本身一个像素也不挪 */
  function plain(p, im) {
    const w = 90, hh = 120, c = h('canvas', {width: w, height: hh}), x = c.getContext('2d', {willReadFrequently: true}), k = Math.max(w / im.naturalWidth, hh / im.naturalHeight), dw = im.naturalWidth * k, dh = im.naturalHeight * k; x.drawImage(im, (w - dw) / 2, (hh - dh) / 2, dw, dh);
    const d = x.getImageData(0, 0, w, hh).data, l = new Float32Array(w * hh), t = new Float32Array(w * hh); for (let i = 0; i < l.length; i++) l[i] = (d[i * 4] * .3 + d[i * 4 + 1] * .59 + d[i * 4 + 2] * .11) / 255;
    const raw = l.slice(), av = [0, 0, 0]; for (let i = 0; i < d.length; i++) if ((i & 3) < 3) av[i & 3] += d[i] / 255 / l.length; p.avg = av.map(v => Math.sqrt(v) * .62);
    for (let n = 0; n < 3; n++) { for (let y = 0; y < hh; y++) for (let i = 0; i < w; i++) t[y * w + i] = (l[y * w + Math.max(0, i - 1)] + 2 * l[y * w + i] + l[y * w + Math.min(w - 1, i + 1)]) / 4; for (let y = 0; y < hh; y++) for (let i = 0; i < w; i++) l[y * w + i] = (t[Math.max(0, y - 1) * w + i] + 2 * t[y * w + i] + t[Math.min(hh - 1, y + 1) * w + i]) / 4; }
    let best = -1; p.hot = [180, 200]; const o = x.createImageData(w, hh); for (let y = 0; y < hh; y++) for (let i = 0; i < w; i++) { const q = y * w + i, v = l[q], gx = l[y * w + Math.min(w - 1, i + 1)] - l[y * w + Math.max(0, i - 1)], gy = l[Math.min(hh - 1, y + 1) * w + i] - l[Math.max(0, y - 1) * w + i], u = v * Math.exp(-Math.pow((i / w - .5) / .36, 2) - Math.pow((y / hh - .40) / .26, 2)); if (u > best) { best = u; p.hot = [i / w * 360, y / hh * 480]; } o.data[q * 4] = 127.5 - clamp(gx * 1.5, -.5, .5) * 127; o.data[q * 4 + 1] = 127.5 - clamp(gy * 1.5, -.5, .5) * 127; o.data[q * 4 + 2] = 72; o.data[q * 4 + 3] = 255; }
    { const cx = Math.round(p.hot[0] / 4), cy = Math.round(p.hot[1] / 4); p.hotL = .3; for (let y = -8; y < 9; y++) for (let i = -9; i < 10; i++) p.hotL = Math.max(p.hotL, raw[clamp(cy + y, 0, hh - 1) * w + clamp(cx + i, 0, w - 1)]); }
    x.putImageData(o, 0, 0); const dot = h('canvas', {width: 2, height: 2}); dot.getContext('2d').fillRect(0, 0, 2, 2); return [im, dot, c, dot, dot, dot];
  }


  /* 把一片字拆成一笔一笔：每个墨点看它往哪个方向连得最长，同方向连着的算一笔；太碎的并给挨着的 */
  function strokes(cv) {
    const W = cv.width, H = cv.height, px = cv.getContext('2d').getImageData(0, 0, W, H).data, on = new Uint8Array(W * H), dir = new Uint8Array(W * H), best = new Uint16Array(W * H), id = new Int32Array(W * H).fill(-1), out = [];
    for (let i = 0; i < W * H; i++) on[i] = px[i * 4 + 3] > 40 ? 1 : 0;
    [[1, 0], [0, 1], [1, 1], [1, -1]].forEach(([dx, dy], k) => { const run = new Uint16Array(W * H), at = (x, y) => x >= 0 && y >= 0 && x < W && y < H; const len = k > 1 ? 1.41 : 1;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const sx = x, sy = dy < 0 ? H - 1 - y : y, i = sy * W + sx; if (!on[i] || at(sx - dx, sy - dy) && on[(sy - dy) * W + sx - dx]) continue; let n = 0, a = sx, b = sy; while (at(a, b) && on[b * W + a]) { n++; a += dx; b += dy; } for (let j = 0; j < n; j++) { const q = (sy + dy * j) * W + sx + dx * j; run[q] = n * len; } }
      for (let i = 0; i < W * H; i++) if (run[i] > best[i]) { best[i] = run[i]; dir[i] = k; } });
    const st = new Int32Array(W * H);
    for (let i = 0; i < W * H; i++) { if (!on[i] || id[i] >= 0) continue; const k = out.length, p = {n: 0, x0: W, y0: H, x1: 0, y1: 0, px: []}; let a = 0, b = 0; st[b++] = i; id[i] = k; while (a < b) { const q = st[a++], x = q % W, y = (q - x) / W; p.px.push(q); p.n++; for (let j = -1; j < 2; j++) for (let g = -1; g < 2; g++) { const u = x + g, v = y + j, m = v * W + u; if (u < 0 || v < 0 || u >= W || v >= H || id[m] >= 0 || !on[m] || dir[m] !== dir[q]) continue; id[m] = k; st[b++] = m; } } out.push(p); }
    const small = Math.max(10, W * H * .0009); out.forEach((p, k) => { if (p.n >= small) return; const c = {}; p.px.forEach(q => { [1, -1, W, -W].forEach(o => { const m = id[q + o]; if (m >= 0 && m !== k && m < out.length) c[m] = (c[m] || 0) + 1; }); }); const t = Object.keys(c).sort((a, b) => c[b] - c[a])[0]; if (t == null) return; const T = out[t]; for (const q of p.px) { id[q] = +t; T.px.push(q); } T.n += p.n; p.px = []; });
    /* 笔画外沿的淡边也得有主，不然静止时字会瘦一圈 */
    for (let i = 0; i < W * H; i++) if (!on[i] && px[i * 4 + 3] > 0) { let t = -1; for (let j = -2; j < 3 && t < 0; j++) for (let g = -2; g < 3; g++) { const m = i + j * W + g; if (m >= 0 && m < W * H && on[m]) { t = id[m]; break; } } if (t >= 0) out[t].px.push(i); }
    return out.filter(p => p.px.length).map(p => { for (const q of p.px) { const x = q % W, y = (q - x) / W; p.x0 = Math.min(p.x0, x); p.x1 = Math.max(p.x1, x + 1); p.y0 = Math.min(p.y0, y); p.y1 = Math.max(p.y1, y + 1); } p.src = px; p.W = W; return p; });
  }

  /* 提前备好：票夹一打开就取图、编着色器、传贴图、拆「票夹」和按钮上的字。点下去只剩拍一张票夹 */
  let P = null;
  function prep(T) {
    const W = ph().offsetWidth, H = ph().offsetHeight, dpr = Math.min(clamp(window.devicePixelRatio || 1, 2, 3), 2048 / H), img = T.cover || '', print = !img || /dream\/cover\.jpg/.test(img), key = [W, H, dpr, img].join();
    if (P && !P.used && !P.dead && P.key === key) return P; if (P) P.free();
    const p = P = {key, W, H, dpr, used: false, dead: false, ok: false, print, art: print ? PRINT : PLAIN}, cv = p.cv = h('canvas', {class: 'de-cv', width: Math.round(W * dpr), height: Math.round(H * dpr), 'aria-hidden': 'true'}), gl = p.gl = cv.getContext('webgl', {alpha: true, premultipliedAlpha: true, antialias: false, depth: false, powerPreference: 'high-performance'});
    p.free = () => { if (p.dead) return; p.dead = true; p.mo && p.mo.disconnect(); const x = gl && gl.getExtension('WEBGL_lose_context'); x && x.loseContext(); cv.width = cv.height = 1; p.tx = p.at = p.bits = null; if (P === p) P = null; };
    p.ready = (async () => {
      const ims = print ? await Promise.all(['room.webp', 'out.webp', 'norm.webp', 'mask.webp', 'cat.webp', 'catn.webp'].map(f => load(DIR + f))) : await load(img).then(i => i ? plain(p, i) : [null]); if (p.dead) return; if (!gl || ims.some(i => !i)) { p.bad = true; return; }
      const sh1 = (k, s) => { const o = gl.createShader(k); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; }, prog = (v, f) => { const q = gl.createProgram(); gl.attachShader(q, sh1(gl.VERTEX_SHADER, v)); gl.attachShader(q, sh1(gl.FRAGMENT_SHADER, f)); gl.linkProgram(q); const u = {}, n = gl.getProgramParameter(q, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(q, i).name; u[a] = gl.getUniformLocation(q, a); } return {p: q, u, a: gl.getAttribLocation(q, 'aP')}; };
      const tex = p.tex = src => { const o = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, o); [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]].forEach(q => gl.texParameteri(gl.TEXTURE_2D, q[0], q[1])); if (src) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); return o; };
      p.pS = prog(VS, FS_SH); p.pM = prog(VS, FS); p.pL = prog(VS, FS_L); p.pP = prog(VS_P, FS_P); await sleep(0); if (p.dead) return;
      p.tx = {room: tex(ims[0]), out: tex(ims[1]), norm: tex(ims[2]), mask: tex(ims[3]), cat: tex(ims[4]), catn: tex(ims[5]), act: tex(), cap: tex(), at: tex(), sh: tex(), warm: tex(), wal: tex()}; await sleep(0); if (p.dead) return;
      p.SW = Math.round(W * .75); p.SH = Math.round(H * .75); gl.bindTexture(gl.TEXTURE_2D, p.tx.sh); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, p.SW, p.SH, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); p.fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, p.fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, p.tx.sh, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.bindTexture(gl.TEXTURE_2D, p.tx.warm); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, GX, GY, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(GX * GY * 4));
      p.quad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, p.quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW); p.vbo = gl.createBuffer();
      /* 火光落在什么颜色上，周围就染上一点那个颜色 */
      const tiny = h('canvas', {width: GX, height: GY}), tq = tiny.getContext('2d'); tq.drawImage(ims[0], 0, 0, GX, GY); p.alb = tq.getImageData(0, 0, GX, GY).data;
      /* 纸屑：每一笔裁到一张小图集里。字照 DOM 的排法写在原位 */
      const go = FIN.hand().start, ui = getComputedStyle(ph()).getPropertyValue('--ui') || 'sans-serif', rnd = p.rnd = rng(T.seed || 7), at = p.at = h('canvas', {width: AT, height: AT}), ax = at.getContext('2d'); p.bits = []; let sx = 2, sy = 2, sh = 0; const slot = p.slot = (a, b) => { if (sx + a + 2 > AT) { sx = 2; sy += sh + 2; sh = 0; } const o = [sx, sy]; sx += a + 2; sh = Math.max(sh, b); return sy + b < AT ? o : null; };
      p.mk = (a, b, cpu) => { const k = h('canvas', {width: Math.ceil(a * dpr), height: Math.ceil(b * dpr)}), x = k.getContext('2d', {willReadFrequently: !!cpu}); x.scale(dpr, dpr); return [k, x]; };
      p.chop = o => { const ps = strokes(o.cv); if (!ps.length) return; const L = Math.min(...ps.map(q => q.x0)), Rr = Math.max(...ps.map(q => q.x1)); ps.forEach(q => { const a = q.x1 - q.x0, b = q.y1 - q.y0, s = slot(a, b); if (!s) return; const im = ax.createImageData(a, b); for (const k of q.px) { const x = k % q.W, y = (k - x) / q.W, i = ((y - q.y0) * a + x - q.x0) * 4; im.data[i] = im.data[i + 1] = im.data[i + 2] = 255; im.data[i + 3] = q.src[k * 4 + 3]; } ax.putImageData(im, s[0], s[1]);
        p.bits.push({u: s[0], v: s[1], a, b, x: o.x + (q.x0 + a / 2) / dpr, y: o.y + (q.y0 + b / 2) / dpr, z: o.z, t0: o.at - 120 + (q.x0 - L) / Math.max(1, Rr - L) * 380 + rnd() * 300, ms: 860 + rnd() * 520, rot: (rnd() - .5) * 2.6, spin: 2 + rnd() * 5, ph: rnd() * 6.3, dx: 6 + rnd() * 34, dy: 26 + rnd() * 60, sw: 5 + rnd() * 9}); }); };
      const word = (s, font, x, y, lh, sp) => { const [k, q] = p.mk(W, lh, 1); q.font = font; q.textBaseline = 'alphabetic'; q.fillStyle = '#fff'; const m = q.measureText(s), A = m.fontBoundingBoxAscent || 16, B = m.fontBoundingBoxDescent || 4, base = (lh - A - B) / 2 + A, wd = Array.from(s).reduce((a, ch) => a + q.measureText(ch).width + sp, 0); let u = x == null ? go.x + (go.w - wd) / 2 : x; for (const ch of s) { q.fillText(ch, u, base); u += q.measureText(ch).width + sp; } return {cv: k, x: 0, y}; };
      p.chop({...word('票夹', `700 23px ${ui}`, 16, 94, 46, 0), at: 300, z: 3}); p.chop({...word('开始游戏', `700 16px ${ui}`, null, go.y, go.h, 16 * .12), at: 200, z: 2});
      p.ok = true;
    })().catch(e => { console.error('dream-e', e); p.bad = true; });
    return p;
  }

  function build(root, T, c, w) {
    const p = prep(T); if (p.ok) return start(root, T, c, w, p);
    /* 还没备好就点了：票先轻轻起伏着等 */
    let on = 1; const t0 = performance.now(), f = () => { if (!on || !root.isConnected) return; w.set({s: 1 + .012 * Math.sin((performance.now() - t0) / 260)}); requestAnimationFrame(f); }; requestAnimationFrame(f);
    return p.ready.then(() => { on = 0; w.set({}); return p.bad || p.dead ? MORPH.build(root, T, c, w) : start(root, T, c, w, p); });
  }

  function start(root, T, c, w, p) {
    p.used = true; const {W, H, dpr, cv, gl, tx, art: ART, print, pS, pM, pP, pL, quad, vbo, fb, SW, SH, bits, alb, at} = p, tk = c.hand.ticket, go = c.hand.start, t = c.touch;
    p.mo = new MutationObserver(() => { if (!root.isConnected) p.free(); }); p.mo.observe(root.parentNode, {childList: true});   // 这一层一撤就全放掉
    w.around = () => {};                                                 // 票夹其余的东西由这一层自己收
    /* 票夹拍成一张。票上的字先连着拍，下一帧再拆，第一帧不等它 */
    const D = w.deck, deck = D.gl.canvas, [wal, wx] = p.mk(W, H), zz = deck.width / W, LOW = Math.floor(tk.h * .55), lowH = tk.h - LOW, own = w.card.querySelector('img');   // 平放的那张票，票夹自己存过一份
    const rr = (x, a, b, e, f, r) => { x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + e, b, a + e, b + f, r); x.arcTo(a + e, b + f, a, b + f, r); x.arcTo(a, b + f, a, b, r); x.arcTo(a, b, a + e, b, r); x.closePath(); };
    wx.fillStyle = '#050505'; wx.fillRect(0, 0, W, H); wx.drawImage(deck, 0, 0, W, H); wx.drawImage(own, tk.x, tk.y, tk.w, tk.h);
    wx.fillStyle = '#fff'; rr(wx, go.x, go.y, go.w, go.h, go.h / 2); wx.fill(); gl.bindTexture(gl.TEXTURE_2D, tx.wal); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, wal); gl.bindTexture(gl.TEXTURE_2D, tx.at); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, at);
    let cutAt = 3; const cut = () => { /* 票拍两遍：有字的、没字的。同一个引擎、同样的取样，相减剩下的就只有字 */
      const [full, fx] = p.mk(tk.w, lowH, 1), [bare, bx] = p.mk(tk.w, lowH, 1), flat = h('canvas', {width: Math.round(tk.w * zz), height: Math.round(tk.h * zz)}), r = D.res[D.cards[0].key], keep = [r.text, r.ink, D.hideCentre, D.only];
      D.hideCentre = false; D.only = 0; r.text = D.blank; r.ink = null; D.draw(); flat.getContext('2d').drawImage(deck, Math.round(tk.x * zz), Math.round(tk.y * zz), flat.width, flat.height, 0, 0, flat.width, flat.height); [r.text, r.ink, D.hideCentre, D.only] = keep; fx.drawImage(own, 0, -LOW, tk.w, tk.h); bx.drawImage(flat, 0, -LOW, tk.w, tk.h);
      const a = fx.getImageData(0, 0, full.width, full.height), b = bx.getImageData(0, 0, full.width, full.height).data, d = a.data; for (let i = 0; i < d.length; i += 4) { const k = Math.max(0, (d[i] - b[i]) / Math.max(12, 255 - b[i]), (d[i + 1] - b[i + 1]) / Math.max(12, 255 - b[i + 1])); d[i] = d[i + 1] = d[i + 2] = 255; d[i + 3] = k < .035 ? 0 : Math.min(255, k * 255); } fx.putImageData(a, 0, 0);
      p.chop({cv: full, x: tk.x, y: tk.y + LOW, at: 480, z: 4}); wx.save(); wx.beginPath(); rr(wx, tk.x, tk.y, tk.w, tk.h, tk.r); wx.clip(); wx.drawImage(bare, tk.x, tk.y + LOW, tk.w, lowH); wx.restore();
      const y0 = Math.floor((tk.y + LOW) * dpr), hh = Math.min(wal.height - y0, Math.ceil(lowH * dpr) + 2), strip = h('canvas', {width: wal.width, height: hh}); strip.getContext('2d').drawImage(wal, 0, -y0); gl.bindTexture(gl.TEXTURE_2D, tx.wal); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, y0, gl.RGBA, gl.UNSIGNED_BYTE, strip); gl.bindTexture(gl.TEXTURE_2D, tx.at); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, at); };
    const grid = new Uint8Array(GX * GY * 4), heat = new Float32Array(GX * GY), seen = new Float32Array(GX * GY), MAX = 420, vb = new Float32Array(MAX * 48); gl.bindBuffer(gl.ARRAY_BUFFER, vbo); gl.bufferData(gl.ARRAY_BUFFER, vb.byteLength, gl.DYNAMIC_DRAW); let vn = 0;
    const piece = (g, x, y, rot, fx, k, r, gg, b, a, dy2) => { if (a <= .003 || vn >= MAX) return; const co = Math.cos(rot), si = Math.sin(rot), hw = g.a / dpr / 2 * k, hh2 = g.b / dpr / 2 * k; for (let i = 0; i < 6; i++) { const e = i === 0 || i === 2 || i === 3 ? -1 : 1, f = i < 2 || i === 4 ? -1 : 1, lx = e * hw * fx, ly = f * hh2, o = vn * 48 + i * 8; vb[o] = x + lx * co - ly * si; vb[o + 1] = y + lx * si + ly * co + (dy2 || 0); vb[o + 2] = (g.u + (e > 0 ? g.a : 0)) / AT; vb[o + 3] = (g.v + (f > 0 ? g.b : 0)) / AT; vb[o + 4] = r; vb[o + 5] = gg; vb[o + 6] = b; vb[o + 7] = a; } vn++; };

    /* ---- 镜头 ---- */
    const s0 = Math.max(tk.w / 360, tk.h / 480), s1 = Math.max(H / 480, W / (print ? 222 : 360)), EY = print ? EYE : [p.hot[0] - 4, p.hot[1], p.hot[0] + 4, p.hot[1]], AX = (EY[0] + EY[2]) / 2, AY = EY[1], half = W / 2 / s1, SUNY = Math.max(94, (H / s1 < 470 ? 262 : 240) - (H / 2 - 112) / s1), CX = print ? 170 : clamp(AX, half + 2, 358 - half), C0 = [tk.x + tk.w / 2, tk.y + tk.h / 2], cam = {x: 180, y: 240, s: s0, cx: C0[0], cy: C0[1]}, vh = H / s1;
    const seg = FIN.seg, E = FIN.E, mix = FIN.mix, bgc = (() => { const d = document.createElement('canvas').getContext('2d'); d.fillStyle = getComputedStyle(root).getPropertyValue('--bg').trim() || '#0a0a0a'; d.fillRect(0, 0, 1, 1); return Array.from(d.getImageData(0, 0, 1, 1).data).slice(0, 3).map(v => v / 255); })();
    const HOT = [(AX - CX) * s1 * 1.03 / W + .5, (AY - (vh < 470 ? 262 : 240)) * s1 * 1.03 / H + .5], RT = print ? PATH : PATH.map(([a, x, y], i) => i < 3 || i > 6 ? [a, x, y] : i < 5 ? [a, clamp(HOT[0] + (HOT[0] < .55 ? .28 : -.28) + (i - 3) * .02, .12, .88), HOT[1] - .10] : [a, HOT[0] + .055, HOT[1] + .035]); if (!print) RT[7] = [4900, RT[6][1], RT[6][2]];   // 没有猫，火就去找画里最亮的那一处
    const walk = ms => { let i = 0; while (i < RT.length - 2 && ms > RT[i + 1][0]) i++; const P = j => RT[clamp(j, 0, RT.length - 1)], k = clamp((ms - P(i)[0]) / (P(i + 1)[0] - P(i)[0]), 0, 1), f = a => { const [p, q, r, s] = [P(i - 1)[a], P(i)[a], P(i + 1)[a], P(i + 2)[a]]; return .5 * (2 * q + (r - p) * k + (2 * p - 5 * q + 4 * r - s) * k * k + (3 * q - 3 * r + s - p) * k * k * k); }; return [f(1) * W, f(2) * H]; };
    const MAT = {stardust: 0, paper: 1, survival: typeof WEATHER_OF !== 'undefined' && WEATHER_OF[T.pal] === 'snow' ? 4 : 2, cyber: 3}[T.look] || 0;
    /* 四种亮法：灯的颜色、反在地上的第二种颜色 */
    const LC = [[[.74, .85, 1], [.74, .85, 1]], [[1, .60, .24], [1, .60, .24]], [[.30, 1, .46], [.30, 1, .46]], [[.16, .86, .98], [1, .80, .14]], [[.30, 1, .46], [.30, 1, .46]]][MAT], dark = (() => { const m = Math.max(...bgc); return bgc.map(v => m > .12 ? v * .05 / m : v); })();
    const DG = {x: W * .748, y: H * .448, k: 0}; let cap = 0, scene = null;
    /* 真的第一屏里：两颗骰子、阿蓬、它说的话，现在在哪儿 */
    const look = ms => { const d = typeof DICE !== 'undefined' && DICE.cur; if (!d || !d.X || !d.rival || !d.g3) return null; if (!cap && ms > LIT - 90) { cap = 1; const m = d.rival.body.m, old = m.onAfterRender; /* 它画完的那一刻，把它的样子读一份 */
        m.onAfterRender = function (R) { old && old.apply(this, arguments); m.onAfterRender = old; try { const q = d.rival.at(), w = q.r * 2.1, g = R.getContext(), z = R.getPixelRatio(), a = Math.round(w * z), x = Math.round((q.x - w / 2) * z), y = Math.round((q.y - w / 2) * z), b = new Uint8Array(a * a * 4); g.readPixels(x, g.drawingBufferHeight - y - a, a, a, g.RGBA, g.UNSIGNED_BYTE, b); if (!p.dead) { gl.bindTexture(gl.TEXTURE_2D, tx.cap); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, a, a, 0, gl.RGBA, gl.UNSIGNED_BYTE, b); const c = d.rival.at(); cap = [(x / z - c.x) / c.r, (y / z - c.y) / c.r, a / z / c.r]; } } catch (e) {} }; }
      const r = d.rival.at(), k = d.die && d.die.at && d.die.at(), b = d.g3.petBox(), bub = d.el.querySelector('.pm__bub'); let bb = null; if (bub && !bub.classList.contains('off')) { const o = d.el.getBoundingClientRect(), q = bub.getBoundingClientRect(), z = o.width / d.el.offsetWidth || 1; bb = [(q.left - o.left) / z, (q.top - o.top) / z, q.width / z, q.height / z]; const cs = getComputedStyle(bub); bb[4] = bb[0] + bb[2] / 2 + (parseFloat(bub.style.getPropertyValue('--t')) || 0); bb[5] = parseFloat(cs.borderTopLeftRadius) || 0; }
      return {r, k, b, bb, hd: hull(d.X, d.rival.body.m, r), hk: k && d.die.body ? hull(d.X, d.die.body.m, k) : null, hz: d.X.hz(), f: d.X.f(), sh: d.X.sh, act: d.a.cv, a: d.a}; };
    const NOH = new Float32Array(30).map((v, i) => i % 3 === 2 ? 9 : 0); let hh0 = null;
    const hull = (X, m, c) => { const g = m.geometry.attributes.position, v = new X.T3.Vector3(), key = m.uuid, P = []; hh0 = hh0 || {}; if (!hh0[key]) { const seen = {}, l = []; for (let i = 0; i < g.count; i++) { const k = [g.getX(i), g.getY(i), g.getZ(i)].map(q => q.toFixed(2)).join(); if (!seen[k]) { seen[k] = 1; l.push(i); } } hh0[key] = l; } m.updateMatrixWorld();
      for (const i of hh0[key]) { v.set(g.getX(i), g.getY(i), g.getZ(i)).applyMatrix4(m.matrixWorld); const q = X.proj(v.x, v.y, v.z); P.push([(q.x - c.x) / c.r, (q.y - c.y) / c.r]); } P.sort((a, b) => a[0] - b[0] || a[1] - b[1]); const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), half = l => { const h = []; for (const q of l) { while (h.length > 1 && cr(h[h.length - 2], h[h.length - 1], q) <= 1e-4) h.pop(); h.push(q); } h.pop(); return h; }, H1 = half(P).concat(half(P.slice().reverse()));
      const E1 = H1.map((a, i) => { const b = H1[(i + 1) % H1.length], x = b[1] - a[1], y = a[0] - b[0], n = Math.hypot(x, y) || 1; return [x / n, y / n, (x * a[0] + y * a[1]) / n, n]; }).sort((a, b) => b[3] - a[3]).slice(0, 10), out = new Float32Array(NOH); E1.forEach((e, i) => out.set(e.slice(0, 3), i * 3)); return out; };
    const noDie = {r: {x: DG.x, y: DG.y, r: W * .117}, k: null, b: null, bb: null, hz: 249, f: 603, sh: null, act: null};
    /* 灯怎么点着：烛火先小后大还会跳；星一样稳稳地冷下来；荧光慢慢充上去；霓虹先闪两下 */
    const strike = [t => seg(t, 0, 260, E.out2), t => (.30 * seg(t, 0, 90, E.out2) + .70 * seg(t, 130, 420, E.io)) * (1 + .13 * Math.sin(t * .031) * Math.exp(-t / 700)), t => .16 * seg(t, 0, 60) + .84 * Math.pow(seg(t, 40, 480), 1.7), t => t < 0 ? 0 : t < 60 ? .8 : t < 110 ? .06 : t < 150 ? .55 : t < 210 ? .12 : seg(t, 195, 260) * .9 + .1, t => .16 * seg(t, 0, 60) + .84 * Math.pow(seg(t, 40, 480), 1.7)][MAT];
    const L = {x: C0[0] - tk.w * .06, y: C0[1], vx: 0, vy: 0, hold: 0}, buzz = {}, once = (k, v) => { if (!buzz[k] && !rewind) { buzz[k] = 1; c.vib(v); } }; const lean = [0, 0]; let rewind = false, last = 0, wind = 0, ex = 0, lost = 0, hold0 = 0, pu = 0, idle = 0, lin = 0, lt = 0, px = 0, py = 0;
    root.append(cv);

    function frame(u, n) {
      if (u >= LAND - 1e-6 && !hold0) hold0 = n; const ms = u * MS + (hold0 ? u > LAND + 1e-6 ? WAIT : Math.min(WAIT, n - hold0) : 0), dt = last ? clamp(n - last, 0, 50) / 1000 : 0; last = n; if (lost || p.dead) return; const back = u < pu - 1e-6; pu = u; if (cutAt && !--cutAt) cut(); rewind = back; if (back) { hold0 = 0; L.hold = 0; ex *= .9; }
      /* 灯：灭之前先亮一下，灭了以后灯丝慢慢凉 */
      const on = LAMP.map(a => ms < a - 70 || ms <= 0 ? 1 : ms < a ? 1.12 : ms < a + 40 ? .25 : ms < a + 75 ? .5 : 0), gw = LAMP.map(a => ms < a + 75 ? 0 : .62 * Math.exp(-(ms - a - 75) / 300)); LAMP.forEach((a, i) => { if (ms >= a) once('l' + i, [8, 8, 12, 16][i]); });
      /* 网慢停在半路：火光不停，自己多转几圈，等到了再接着走 */
      lin += ((idle ? 1 : 0) - lin) * Math.min(1, dt * 2.5); if (idle) lt += dt; idle = 0;
      const dim = seg(ms, DIM[0], DIM[1], E.io), z = seg(ms, ZOOM[0], ZOOM[1], E.io), push = 1 + .04 * seg(ms, ZOOM[1] - 500, OUT[0], E.out2), sink = seg(ms, SINK[0], SINK[1], E.io), re = ms >= LIT;
      if (!scene && hold0 || re) scene = look(ms) || scene; if (scene && !back) { DG.k = Math.min(1, DG.k + dt * 4); DG.x += (scene.r.x - DG.x) * DG.k; DG.y += (scene.r.y - DG.y) * DG.k; } if (re) return relight(ms, n, u);
      px += ((t.tx || 0) - px) * Math.min(1, dt * 5); py += ((t.ty || 0) - py) * Math.min(1, dt * 5);
      cam.s = Math.exp(mix(Math.log(s0), Math.log(s1), z)) * push; cam.cx = mix(C0[0], W / 2, z); cam.cy = mix(C0[1], H / 2, z); cam.x = mix(180, CX, z) + px * 3 * z; cam.y = mix(240, vh < 470 ? 262 : 240, z) + py * 3 * z;
      /* 火灭以后往猫跟前凑，凑到它的眼睛正好落在骰子那个数字的地方 */
      const nr = seg(ms, NEAR[0], NEAR[1], E.io); if (nr > 0) { const s2 = Math.max(s1 * 1.35, DG.x / (AX - ART.x0 - 3), (W - DG.x) / (ART.x0 + ART.w - 3 - AX), (H - DG.y) / (478 - AY)), ex0 = (AX - cam.x) * cam.s + cam.cx, ey0 = (AY - cam.y) * cam.s + cam.cy; cam.s = Math.exp(mix(Math.log(cam.s), Math.log(s2), nr)); cam.x = AX - (mix(ex0, DG.x, nr) - cam.cx) / cam.s; cam.y = AY - (mix(ey0, DG.y, nr) - cam.cy) / cam.s; }
      /* 火光：弹簧牵着，慢半拍，拿不稳。松手以后停一停再自己走 */
      if (t.down) L.hold = n; const mine = back ? 0 : t.down ? 1 : clamp(1 - (n - L.hold - 350) / 600, 0, 1) * (L.hold ? 1 : 0), au = walk(ms), sha = mine > 0 ? 1 : .7, gx = mix(au[0], t.x, mine) + Math.sin(lt * .9) * W * .2 * lin * (1 - mine) + (Math.sin(n * .0031) * 5 + Math.sin(n * .0083 + 1) * 2.2) * sha * dim, gy = mix(au[1], t.y - 30, mine) + Math.sin(lt * 1.37) * H * .13 * lin * (1 - mine) + (Math.sin(n * .0026 + 2) * 6 + Math.sin(n * .0097) * 1.8) * sha * dim, k = mine ? 95 : 60, da = 2 * Math.sqrt(k) * .62;
      for (let i = 0; i < 4; i++) { const q = dt / 4; L.vx += ((gx - L.x) * k - L.vx * da) * q; L.vy += ((gy - L.y) * k - L.vy * da) * q; L.x += L.vx * q; L.y += L.vy * q; }
      /* 火快灭时乱晃，灭。灭在哪儿，烟就从画里那一处升起来 */
      const die = seg(ms, OUT[0], OUT[1]), gut = die > 0 && die < 1 ? .55 + .45 * Math.sin(ms * .11) : 1; if (die < 1 || !L.at) L.at = [(L.x - cam.cx) / cam.s + cam.x, (L.y - cam.cy) / cam.s + cam.y]; else if (!back) { L.x = (L.at[0] - cam.x) * cam.s + cam.cx; L.y = (L.at[1] - cam.y) * cam.s + cam.cy; }
      lean[0] += (clamp(-L.vx / 420, -1.5, 1.5) + die * (1 - die) * 5 * Math.sin(ms * .05) - lean[0]) * Math.min(1, dt * 11); lean[1] += (clamp(-L.vy / 700, -.7, .9) - lean[1]) * Math.min(1, dt * 11);
      const lx = (L.x - cam.cx) / cam.s + cam.x, ly = (L.y - cam.cy) / cam.s + cam.y, fl = 1 + .05 * Math.sin(n * .013) + .035 * Math.sin(n * .031 + 1) + .02 * Math.sin(n * .071), sp = Math.min(.18, Math.hypot(L.vx, L.vy) / 6000), R = mix(170, 82, seg(ms, DIM[0], DIM[1] + 250, E.io)) * (1 + .16 * seg(t.hold, 200, 1400)), fed = bits.reduce((a, b) => { const q = ms - b.t0 - b.ms; return q > 0 && q < 400 ? a + Math.exp(-q / 90) : a; }, 0), gain = (1 + Math.min(.45, fed * .05)) * fl * (1 - sp) * gut * (1 - die);
      /* 余温：照过的地方记住，慢慢往旁边漫 */
      const roomOn = seg(ms, 700, 1150), lim = seg(ms, 700, 1950), dawn = seg(ms, DAWN[0], DAWN[1], E.io); let j = 0;
      for (let y = 0; y < GY; y++) for (let x = 0; x < GX; x++, j++) { const qx = ART.x0 + (x + .5) * ART.w / GX - lx, qy = (y + .5) * 10 - ly, d = qx * qx + qy * qy, e = Math.exp(-d / (R * R * 1.15)); if (dt) { heat[j] += e * dt * 2.1 * roomOn * (1 - heat[j]); heat[j] -= heat[j] * dt * (die > 0 ? 3.2 : .12); seen[j] = Math.max(seen[j], Math.min(1, seen[j] + Math.exp(-d / (R * R * 2.6)) * dt * 6.5 * roomOn)); if (x && x < GX - 1 && y && y < GY - 1) heat[j] += (heat[j - 1] + heat[j + 1] + heat[j - GX] + heat[j + GX] - 4 * heat[j]) * Math.min(.2, dt * 1.5); } if (back) { seen[j] = Math.min(seen[j], lim); heat[j] = Math.min(heat[j], lim); } grid[j * 4] = Math.min(255, Math.max(heat[j], 0) * 255); grid[j * 4 + 1] = Math.min(255, Math.max(seen[j], seg(ms, 1500, 2050)) * 255); }
      const ci = clamp(Math.floor((lx - ART.x0) * GX / ART.w), 0, GX - 1) + clamp(Math.floor(ly / 10), 0, GY - 1) * GX, bo = i => Math.pow(alb[ci * 4 + i] / 255, 2) * .8 + .08; if (!L.b) L.b = [bo(0), bo(1), bo(2)]; for (let i = 0; i < 3; i++) L.b[i] += (bo(i) - L.b[i]) * Math.min(1, dt * 7);
      /* 猫跟着火转头：火在窗边，它看窗；火绕到跟前，它就看着你 */
      const want = die > .3 ? 7 : 7 * seg(ms, 1000, 1200) * (1 - seg(lx - AX, 6, 62, E.io)); L.t = back ? Math.min(L.t || 0, 7 * seg(ms, 1200, 2400)) : (L.t || 0) + clamp(want - (L.t || 0), -dt * 17, dt * 17); const turn = L.t; if (turn > 5) once('cat', [8, 70, 8]); if (die >= 1) once('out', 10);
      const su = seg(ms, SUN[0], SUN[1], v => 1 - Math.pow(1 - v, 1.7)), sunI = seg(ms, SUN[0], SUN[0] + 420) * (1 - Math.pow(die, .7)), eyes = seg(ms, EYES[0], EYES[1]) , shut = 1 - seg(ms, SHUT[0], SHUT[1], E.in2), wink = 1 - .85 * Math.sin(Math.PI * seg(ms, 3210, 3300));

      gl.disable(gl.BLEND); gl.bindBuffer(gl.ARRAY_BUFFER, quad);
      const use = (P, a, b) => { gl.useProgram(P.p); const l = gl.getAttribLocation(P.p, 'aP'); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 2, gl.FLOAT, false, 0, 0); gl.viewport(0, 0, a, b); gl.uniform2f(P.u.uRes, W, H); gl.uniform2f(P.u.uCam, cam.x, cam.y); gl.uniform2f(P.u.uCen, cam.cx, cam.cy); gl.uniform1f(P.u.uS, cam.s); gl.uniform1f(P.u.uCatF, turn); gl.uniform4f(P.u.uL, lx, ly, 34, R); gl.uniform3f(P.u.uArt, ART.x0, ART.w, ART.h); gl.uniform1f(P.u.uCatOn, print ? 1 : 0); }, bind = (P, m) => m.forEach(([a, o], i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, o); gl.uniform1i(P.u[a], i); });
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tx.warm); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, GX, GY, gl.RGBA, gl.UNSIGNED_BYTE, grid);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb); use(pS, SW, SH); bind(pS, [['uNorm', tx.norm], ['uCatN', tx.catn]]); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); use(pM, cv.width, cv.height); const U = pM.u; bind(pM, [['uNorm', tx.norm], ['uCatN', tx.catn], ['uWal', tx.wal], ['uRoom', tx.room], ['uOut', tx.out], ['uMask', tx.mask], ['uCat', tx.cat], ['uSh', tx.sh]].concat([['uWarm', tx.warm]]).slice(0, 9));
      gl.uniform4f(U.uLamp, on[0], on[1], on[2], on[3]); gl.uniform4f(U.uGlow, gw[0], gw[1], gw[2], gw[3]); gl.uniform4f(U.uTk, tk.x, tk.y, tk.w, tk.h); gl.uniform1f(U.uR, tk.r); gl.uniform1f(U.uBtn, go.y + go.h / 2); gl.uniform2f(U.uCam0, 180, 240); gl.uniform1f(U.uS0, s0); gl.uniform2f(U.uShPx, 1 / SW, 1 / SH); gl.uniform2f(U.uPar, px * 5 * z + (cam.x - lx) * .02, py * 4 * z); gl.uniform3f(U.uBounce, L.b[0], L.b[1], L.b[2]); gl.uniform3f(U.uBg, dark[0], dark[1], dark[2]);
      if (print) gl.uniform4f(U.uSun, mix(262, 118, su), 222 - (222 - SUNY) * Math.sin(su * 1.5), sunI > 0 ? 1 : 0, sunI * .62); else gl.uniform4f(U.uSun, mix(300, 70, su), mix(330, 190, su), 0, sunI * .5); gl.uniform3f(U.uSunC, 1, mix(.42, .80, su), mix(.20, .56, su)); gl.uniform2f(U.uSink, sink, print ? 0 : seg(ms, SINK[0] + 200, SINK[0] + 420) * (1 - seg(ms, SHUT[0] - 60, SHUT[1] + 60, E.io))); if (print) gl.uniform2f(U.uAnc, AX, AY); else gl.uniform2f(U.uAnc, sink > 0 ? AX : mix(.75, -.35, su), AY); gl.uniform4f(U.uEye, print ? eyes : 0, shut * wink, (AX - cam.x) * cam.s + cam.cx, (AY - cam.y) * cam.s + cam.cy); gl.uniform1f(U.uDim, dim); gl.uniform1f(U.uFarK, z); if (!print) { gl.uniform3f(U.uAvg, p.avg[0], p.avg[1], p.avg[2]); gl.uniform1f(U.uHotL, p.hotL); } gl.uniform1f(U.uEdge, dim * (1 - seg(z, .8, 1))); gl.uniform1f(U.uGain, gain); gl.uniform1f(U.uDawn, dawn * .8 * (1 - .55 * die)); gl.uniform1f(U.uGeese, 1 - su); gl.uniform1f(U.uTime, (n % 100000) / 1000); gl.uniform1f(U.uFlame, seg(ms, LAMP[3] - 40, LAMP[3] + 200, v => 1 + 2.2 * Math.pow(v - 1, 3) + 1.2 * Math.pow(v - 1, 2)) * gut * (1 - die) * (.94 + .06 * Math.sin(n * .021))); gl.uniform1f(U.uSmoke, seg(ms, OUT[1] - 60, LIT - 60)); gl.uniform2f(U.uFl, L.x, L.y); gl.uniform2f(U.uLean, lean[0], lean[1]); gl.uniform3f(U.uFar, CX, vh < 470 ? 262 : 240, s1); gl.uniform1f(U.uSeed, (n % 640) | 0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      /* 字和钟 */
      vn = 0; wind += (clamp((t.down ? t.vx : 0) * .05, -40, 40) - wind) * Math.min(1, dt * 3); ex += wind * dt * 3;
      /* 字：松开，飘起来，被火光吸过去，烧掉。火跟着手走，字也就跟着手走 */
      for (const b of bits) { const v = clamp((ms - b.t0) / b.ms, 0, 1); if (v >= 1) continue; const loose = seg(v, 0, .2, E.io), fly = seg(v, .12, 1), f2 = Math.pow(fly, 1.5), pull = Math.pow(seg(v, .38, 1), 2.6), hot = seg(v, .80, .97), lamp = b.z === 2 ? on[2] : b.z === 3 ? on[3] : 1 - dim * .8;
        const x0 = b.x + b.dx * f2 + Math.sin(b.ph + fly * 5) * b.sw * fly + ex * fly * (1 - pull), y0 = b.y - b.dy * f2 + Math.cos(b.ph + fly * 4) * b.sw * .5 * fly + loose * 1.2 * (1 - fly), x = mix(x0, L.x, pull), y = mix(y0, L.y, pull), d = Math.hypot(x - L.x, y - L.y) / (R * cam.s), li = Math.min(1, 1.6 / Math.pow(1 + d * d * 1.3, 2) + .5), g = Math.max(lamp, li), dark = b.z === 2 ? on[2] : 0;
        const r = mix(g, .067, dark), gg = mix(g * mix(1, mix(.82, .62, hot), dim), .067, dark), bb = mix(g * mix(1, mix(.60, .22, hot), dim), .067, dark); piece(b, x, y, b.rot * f2 + Math.sin(b.ph + n * .004) * .10 * loose, mix(1, Math.cos(fly * b.spin), fly * .9), mix(1, .18, Math.pow(pull, .8)), r, gg, bb, 1 - seg(v, .97, 1)); }
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.useProgram(pP.p); gl.bindBuffer(gl.ARRAY_BUFFER, vbo); gl.bufferSubData(gl.ARRAY_BUFFER, 0, vb.subarray(0, vn * 48)); [['aP', 2, 0], ['aT', 2, 8], ['aC', 4, 16]].forEach(([a, s, o]) => { const l = gl.getAttribLocation(pP.p, a); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, s, gl.FLOAT, false, 32, o); }); gl.uniform2f(pP.u.uRes, W, H); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tx.at); gl.uniform1i(pP.u.uAt, 0); gl.drawArrays(gl.TRIANGLES, 0, vn * 6);
      ['aT', 'aC'].forEach(a => { const l = gl.getAttribLocation(pP.p, a); l > 0 && gl.disableVertexAttribArray(l); });
    }
    /* 第一屏从黑里亮起来 */
    function relight(ms, n, u) {
      const t = ms - LIT, o = scene || noDie, I1 = strike(t), I2 = Math.pow(seg(t, 130, 900), 1.6) * (MAT === 3 ? Math.min(1, I1 + .3) : 1), I3 = Math.pow(seg(t, 480, 1000), 1.5), low = o.b && o.bb && o.bb[1] + o.bb[3] > o.b.t + 12, I4 = low ? I2 : Math.pow(seg(t, 620, 1060), 1.7), all = seg(t, 860, END - LIT - 20, E.io), set = seg(t, 420, END - LIT - 60, E.io);
      if (o.a) { const q = document.timeline && document.timeline.currentTime; o.a.draw(q == null ? performance.now() : q); }   // 先让阿蓬走到这一帧，照的和看到的才是同一个姿势
      if (t > 0) once('lit', 12); if (I2 > .25) once('peng', [16, 40, 8]);
      gl.disable(gl.BLEND); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.useProgram(pL.p); const l = gl.getAttribLocation(pL.p, 'aP'), U = pL.u; gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 2, gl.FLOAT, false, 0, 0); gl.viewport(0, 0, cv.width, cv.height);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tx.act); if (o.act) { gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, o.act); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); } gl.uniform1i(U.uAct, 0); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, tx.cap); gl.uniform1i(U.uCap, 1); gl.activeTexture(gl.TEXTURE0);
      const has = Array.isArray(cap), k = o.k, b = o.b, q = o.bb, c = LC[0], c2 = LC[1]; gl.uniform2f(U.uRes, W, H); gl.uniform4f(U.uD, o.r.x, o.r.y, o.r.r, has ? 1 : 0); gl.uniform4f(U.uCb, has ? o.r.x + cap[0] * o.r.r : 0, has ? o.r.y + cap[1] * o.r.r : 0, has ? cap[2] * o.r.r : 1, has ? cap[2] * o.r.r : 1); gl.uniform4f(U.uK, k ? k.x : 0, k ? k.y : 0, k ? k.r : 1, k ? 1 : 0); gl.uniform4f(U.uP, b ? b.x : -999, b ? b.b : 0, b ? b.h / .98 : 1, b ? 1 : 0); gl.uniform2f(U.uPs, o.sh ? o.sh.sh : 0, o.sh ? clamp(o.sh.sq, -.4, .35) : 0); gl.uniform4f(U.uB, q ? q[0] : 0, q ? q[1] : 0, q ? q[2] : 0, q ? q[3] : 0);
      gl.uniform2f(U.uBt, q ? q[4] : 0, q ? q[5] : 0); gl.uniform1f(U.uLight, Math.max(...bgc) > .4 ? 1 : 0); gl.uniform4f(U.uI, I1, I2, I3, I4); gl.uniform3f(U.uC, c[0], c[1], c[2]); gl.uniform3f(U.uC2, c2[0], c2[1], c2[2]); gl.uniform3f(U.uBg, dark[0], dark[1], dark[2]); gl.uniform1f(U.uHor, o.hz); gl.uniform1f(U.uF, o.f); gl.uniform3fv(U['uHd[0]'], o.hd || NOH); gl.uniform3fv(U['uHk[0]'], o.hk || NOH); gl.uniform1f(U.uMat, MAT); gl.uniform1f(U.uTime, (n % 100000) / 1000); gl.uniform1f(U.uSet, set); gl.uniform1f(U.uAll, all); gl.uniform1f(U.uSeed, (n % 640) | 0); gl.uniform1f(U.uEm, Math.max(0, t < 0 ? 0 : strike(t + 110))); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      if (u >= 1) lost = 1;
    }
    frame(0, 0); last = 0; return {frame, wait() { idle = 1; }};
  }
  return {ms: MS, land: LAND, hold: HOLD, prep, build};
})();
