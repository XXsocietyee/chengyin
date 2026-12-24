/* 分出高下之后的那一下。【输赢组】dice.js 在点数算完以后叫一次，等它演完再往下走。
   WIN.play({X, die, rival, pm, el, say, later, ok, n, total, need, crit, kind:'first'|'mid'|'end', again}) → Promise

   一条规则，输赢共用：你那颗骰子里的光，沿着地面朝阿蓬那颗走，要够到几就有几格，掷出几点亮几格。
   够到了 → 压灭它，全场暗到底，停一口气，光从你那颗里放开，照到它、照到地、照到整个画面。
   没够到 → 光走到哪儿停在哪儿，断在那儿不退，前面差几点就空着几格。
   压线 → 刚好碰上，两颗一起亮。大胜 → 冲过去，在它那颗后面溅开，它那颗灭成一块黑。
   所以关掉颜色也分得出：断没断、它那颗亮没亮、后面有没有溅开。不写字。
   四套主题同一条规则，光碰到的东西不同：星尘推开的是尘，纸本是一层层剪开的纸，末世是掀起来的雪，城市是一块块亮起来的石板。 */
const WIN = (() => {
  /* 毫秒。根据：
     Peggle 最后一颗（实机录像逐帧量）：凑近 500 → 几乎不动 200 → 放开；那一瞬画面变化是静的时候的 16 倍。凑近和静照它的比例缩，因为我们一局要看三次。
     定格 stop：Celeste 公开源码冲刺 50、被炸开 100；Vlambeer 讲的是 20 上下。险胜和 20 用上限，大胜用下限。
     run 光走前面那些格；last 最后两格各走多久（险胜才慢，悬念只给悬的那一局）；still 压灭以后的静；stop 放开第一帧定住。 */
  const TIME = {
    edge: {run: 420, last: 230, still: 260, stop: 90},   // 赢 0～1 点
    win: {run: 380, last: 90, still: 170, stop: 60},     // 赢 2～5 点
    big: {run: 300, last: 0, still: 110, stop: 50},      // 赢 6 点以上：不卖关子
    crit: {run: 170, last: 0, still: 430, stop: 100},    // 掷出 20：一下到头，静得最久
    near: {run: 420, last: 230, reach: 460, ebb: 620},   // 差 1～2 点：伸过去够，够不着，退
    far: {run: 380, last: 0, reach: 90, ebb: 760},       // 差得多：走到哪儿算哪儿
    lucky: {run: 280, last: 0, lose: 260, pull: 320, still: 200, stop: 110}   // 落在幸运面：dice.js 已经演了 900 的「要输了」。这里光只走得动几格就灭（lose），然后 pull：它那颗的光一格一格倒着被吸回来
  };
  /* 放开以后留多久，随时点一下就往下走。先看是哪一场，再看差几点。
     LIMIT：从骰子落定到能点，一共不超过这么久。前面算加成用掉多少，后面就少留多少，分量靠峰值和前面那口静，不靠拖。 */
  const TAIL = {first: {edge: 1625, win: 1270, big: 880, crit: 2015, near: 1250, far: 1150, lucky: 1700}, mid: {edge: 1380, win: 1150, big: 960, crit: 1850, near: 880, far: 880, lucky: 1600}, end: {edge: 2150, win: 1700, big: 1300, crit: 2500, near: 1500, far: 1750, lucky: 2000}}, PACE = {first: 1, mid: .74, end: .86}, LIMIT = 3850, AGAIN = 950, STILL = 1700;   // 减弱动态时画面不动，但要留够看清差几格的时间
  const LOUD = {first: .72, mid: .9, end: 1.12}, GROW = {edge: 1.12, win: .92, big: .86, crit: 1.3, lucky: 1.1}, ZOOM = {edge: 1.17, win: 1.08, big: 1, crit: 1.24, lucky: 1.2, near: 1.13, far: 1.02};
  const SPREAD = 620, FAR = 150;                         // 光从骰子走到天边要多久、多远；离得越远走得越快，屏幕上看是匀的

  const LOOK = {stardust: {k: 0, a: '#f1fff6', f: '#6df0a8'}, paper: {k: 1, a: '#fff2c4', f: '#59b873'}, survival: {k: 2, a: '#ffe9b4', f: '#ffc766'}, cyber: {k: 3, a: '#d9ffe6', f: '#27e08a'}}, HERS = '#ffdf9a', GOLD = ['#ffe3a0', '#ffb21c'];   // 金：亮处和本色。四套主题都用这一对
  const look = () => LOOK[ph().dataset.look] || LOOK.stardust, sm = (a, b, t) => { t = clamp((t - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, out = t => 1 - Math.pow(1 - clamp(t, 0, 1), 3), lum = c => .3 * c.r + .59 * c.g + .11 * c.b;

  const NOISE = 'float H(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}float N(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(H(i),H(i+vec2(1,0)),f.x),mix(H(i+vec2(0,1)),H(i+vec2(1,1)),f.x),f.y);}float grain(vec2 p,float s,float th){vec2 z=floor(p/s),f=fract(p/s)-.5-.5*(vec2(H(z+5.),H(z+9.))-.5);return step(th,H(z))*smoothstep(.34,.12,length(f))*(.45+.55*H(z+2.));}float gon(vec2 q,float n,float r){float a=atan(q.y,q.x)+r,s=6.2832/n;return length(q)*cos(mod(a,s)-s*.5);}vec3 vor(vec2 p){vec2 i=floor(p),f=fract(p);float a=9.,b=9.,e=9.,h=0.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(float(x),float(y)),o=vec2(H(i+g),H(i+g+17.));float d=length(g+o-f);if(d<a){e=b;b=a;a=d;h=H(i+g+5.);}else if(d<b){e=b;b=d;}else if(d<e)e=d;}return vec3(b-a,h,e-a);}';
  const UNI = 'uniform float dim,ka,kb,t,R,lit,glo,gain,cut,au,aR,aP,full;uniform int look;uniform vec3 A,B,cA,cF,cB;';
  /* 每种材料自己决定光照到哪儿：返回 x 亮度，y 光头那一线 */
  const FRONT = `
  float since(float d){return t-${(SPREAD / 1000).toFixed(3)}*pow(max(d,.001)/${FAR}.,.4545);}
  vec2 front(vec2 q,float d,vec2 cell,float cd){
    if(R<=0.)return vec2(0.);
    if(look==1){float l=0.,e=0.;for(int i=0;i<4;i++){float f=float(i),r=R*(1.-.21*f),g=gon(q,9.+f*2.,f*1.7+.4)*1.04-r;l+=.25*step(g,0.);e=max(e,step(0.,g)*exp(-g/max(.35,r*.045))*(1.-.18*f));}return vec2(l,-e);}
    if(look==2){float g=(d-R)/max(1.2,R*.07);float s=since(d);return vec2(1.-smoothstep(-1.2,.2,g),exp(-g*g)*exp(-max(s,0.)*2.));}
    if(look==3){float s=since(cd)-H(cell+3.)*.13,b=s<0.?0.:s<.05?1.:s<.10?.12:s<.15?.8:s<.19?.3:1.;return vec2(b,s<0.?0.:exp(-s*7.));}
    return vec2(1.-smoothstep(R*.8,R,d),0.);}`;

  /* 地：暗下去、亮起来、阿蓬被照出来的影子 */
  const GROUND_FS = `precision highp float;varying vec3 w;${UNI}uniform vec3 P;uniform vec2 pn,psz;uniform float pft,hL,rb,pf;uniform sampler2D pet;${NOISE}${FRONT}
  float shade(vec2 p){vec2 v=p-A.xz;float k=dot(v,pn),s=dot(P.xz-A.xz,pn)/(abs(k)<.001?.001:k),o=0.;if(s>0.&&s<1.){vec2 q=A.xz+v*s;float u=dot(q-P.xz,vec2(-pn.y,pn.x))/psz.x*pf+.5,y=(hL*(1.-s)-P.y)/psz.y+pft;if(u>0.&&u<1.&&y>0.&&y<1.)o=texture2D(pet,vec2(u,y),2.+4.*(1.-s)).a*smoothstep(0.,.1,u)*smoothstep(1.,.9,u)*smoothstep(1.,.96,s)*exp(-(1.-s)*max(length(v),1.)*.022);}
    float l=dot(v,v),z=clamp(dot(B.xz-A.xz,v)/max(l,.01),0.,1.);if(z>0.&&z<.995&&hL*(1.-z)<rb*2.)o=max(o,1.-smoothstep(rb*.6,rb*1.1,length(A.xz+v*z-B.xz)));return o;}
  void main(){vec2 p=w.xz,q=p-A.xz;float d=length(q),far=1.-smoothstep(70.,200.,d);
    float r=floor(p.y/3.);vec2 br=vec2(p.x/4.5+mod(r,2.)*.5,p.y/3.),ce=vec2(floor(br.x),r);vec2 cc=vec2((ce.x+.5-mod(r,2.)*.5)*4.5,(r+.5)*3.);
    vec2 f=front(q,d,ce,distance(cc,A.xz));float cd=length(w-cameraPosition),near=1.-smoothstep(26.,72.,cd),on=f.x*lit,fall=1./(1.+d*d*(look==0?.011:look==2?.003:.0016)),sh=shade(p)*.8*near;
    float gr=1.;if(look==2)gr=.8+.45*N(p*1.7);if(look==3){vec2 e=abs(fract(br)-.5);gr=(.7+.5*H(ce))*(1.-.75*smoothstep(.455,.49,max(e.x*.985,e.y)))*(.75+.5*N(vec2(p.x*3.,p.y*.35)));}
    float a0=ka*exp(-d*d/26.),db=distance(p,B.xz),b0=kb*exp(-db*db/30.);
    /* 亮只留在骰子脚边和光走过的那一段，往外很快暗下去；放开那一下扫过去的亮四分之一秒就退干净 */
    vec2 sg=B.xz-A.xz;float sk=clamp(dot(q,sg)/max(dot(sg,sg),.01),0.,1.),ds=length((q-sg*sk)*vec2(1.,.8)),lane=exp(-ds*ds/5.)*.5+exp(-d*d/13.)*.5,sweep=exp(-max(t,0.)*13.);
    float L=(on*near*(1.-sh)*mix(lane,fall,.35*sweep)+a0*.9);
    float dk=dim*(1.-clamp(on*(1.-sh)+a0+b0,0.,1.));if(look==1&&f.y<0.)dk+=.34*-f.y*lit;dk+=sh*on*.42;
    vec3 c=cA*L*gain*gr+cF*max(f.y,0.)*lit*(look==3?.5:.85)*far*(.25+.75*near)+cB*b0*gain*.8;
    if(look==2)c+=vec3(1.,.96,.85)*on*smoothstep(.5,.15,length(fract(p*7.)-.5))*step(.992,H(floor(p*7.)))*(.4+.6*sin(t*9.+H(floor(p*7.)+3.)*40.))*step(d,34.)*.7;
    /* 幸运：平常亮的是面，这回亮的是缝。砖缝、纸的折痕、冰下的裂、尘连成的线，从你那颗往外一段一段通上金 */
    float cv=0.;if(au>.001){vec3 v;float px=max(cd,6.)*.00125;if(look==3){vec2 e=.5-abs(fract(br)-.5);v=vec3(min(e.x*4.5,e.y*3.),H(ce),9.);}else if(look==2){v=vor((p+vec2(N(p*.55),N(p*.55+9.))*2.4)/5.6);v.x*=2.8;}else{float z=look==1?7.5:5.2;v=vor(p/z);v.xz*=z*.5;}
      float gr=.45+1.1*N(p*1.3),wd=px*(look==0?.8:look==2?1.5*gr:1.25);
      float r1=aR-d-v.y*7.,on1=smoothstep(0.,2.5,r1),r2=aP-d-v.y*4.,hd=exp(-pow((r1-1.6)/2.2,2.))*step(0.,r1+1.)+1.1*exp(-pow(r2/2.6,2.)),ln=1.-smoothstep(wd*.5,wd*1.6,v.x),ha=exp(-v.x/(px*9.+.09));
      if(look==0){ln*=.62;ha=ha*.5+2.6*exp(-v.z*v.z/(px*px*34.+.012))+.6*exp(-v.z/(px*8.+.12));}else if(look==2)ha*=.7*gr;else if(look==1)ha*=.55;
      vec3 G=vec3(1.,.64,.12),W=vec3(1.,.93,.7);float nz=1.-smoothstep(34.,95.,cd),far=1./(1.+d*.022);c+=(mix(G,W,.35)*ln*1.15+G*ha*.34+mix(G,W,.6)*(ln*1.4+ha*.55)*hd+G*full*step(.66,v.y)*(.1+.16*exp(-v.x*1.6)+.5*exp(-pow(r2/9.,2.)))*smoothstep(2.,14.,r1))*on1*au*nz*far;dk*=1.-.8*clamp(ln*on1*au,0.,1.);cv=clamp((ln*1.2+ha*.55)*on1*au*nz,0.,1.);}
    c/=1.+.62*max(c,vec3(0.));float al=1.-smoothstep(200.,280.,cd);gl_FragColor=vec4(c*al,max(clamp(dk,0.,.92),cv)*al);}`;

  /* 天：在所有东西后面 */
  const SKY_FS = `precision highp float;varying vec2 v;uniform vec2 S,D;uniform float beams;${UNI}${NOISE}${FRONT}
  void main(){vec2 q=(v-D)*S*.5;float d=length(q)/S.x*60.,on;vec2 f;
    if(look==1){f=front(q/S.x*92.,d,vec2(0.),d);}else if(look==3){float c=floor(v.x*13.),h=H(vec2(c,4.));vec2 g=vec2(c,9.);f=front(q,d,g,26.+h*40.);f.x*=smoothstep(.95*h+.15,.0,(v.y-.28)/1.3)*.8;}else f=front(q,d,vec2(0.),d);
    on=f.x*lit;float fall=1./(1.+d*d*.0011),a=dim*(1.-clamp(on,0.,1.));if(look==1&&f.y<0.)a+=.3*-f.y*lit;
    vec3 c=cA*on*gain*fall*(look==0?.16:look==3?.3:.55)*exp(-max(t,0.)*13.);if(look==0){float g=(d-R*.62)/max(2.5,R*.16);c+=mix(cA,cF,.4)*exp(-g*g)*(grain(q,4.6,.62)+grain(q+91.,2.9,.7)*.7)*lit*1.5*exp(-t*.9);c+=cF*exp(-g*g*.5)*lit*.05*exp(-t*2.);}
    gl_FragColor=vec4(c,clamp(a,0.,.92));}`;
  /* 空气：骰子周围的光晕、放开那一下 */
  const AIR_FS = `precision highp float;varying vec2 v;uniform vec2 S,D;uniform float r,core,beams,spin,veil,rim,cr;${UNI}${NOISE}
  void main(){vec2 q=(v-D)*S*.5;float d=length(q),x=d/r;vec3 c=cA*core*(.62*exp(-x*x*.9)+.3*exp(-x*.85))*mix(1.,.16+.84*smoothstep(.55,1.05,x),rim)+mix(cA,cF,.25)*veil*exp(-d/S.x*2.3);c+=cr*core*(mix(cF,vec3(1.),.6)*1.5*exp(-max(x-1.05,0.)*3.2)+cF*.42*exp(-max(x-1.,0.)*.9));
    c*=cut;gl_FragColor=vec4(c/(1.+.55*c),0.);}`;
  /* 掷出 20：二十个面，一面一片光，从骰子里推出去。不做放射线。t 决定推多远，glo 决定还剩多亮 */
  const FAN_FS = `precision highp float;varying vec2 v;uniform vec2 S,D;uniform float beams,spin;${UNI}${NOISE}
  void main(){vec2 q=(v-D)*S*.5;float a=atan(q.y,q.x)/6.2832*20.+spin,k0=floor(a);vec3 c=vec3(0.);float dk=0.;
    for(int j=-1;j<=1;j++){float k=k0+float(j),m=mod(k,20.),h=H(vec2(m,2.)),h2=H(vec2(m,7.)),h3=H(vec2(m,12.)),g=(k+.5-spin)/20.*6.2832,ro=S.x*(.26+.92*fract(m*.618+h*.2))*(1.-exp(-beams*(2.6+2.2*h2)));vec2 u=vec2(cos(g),sin(g)),w=q-u*ro;
      float sz=ro*.105*(.75+.5*h3)+1.,d=gon(w,3.,-g+(h2-.5)*(1.+beams*1.4)+3.1416)-sz,b;
      if(look==1){b=step(d,0.)*(.62+.3*h);dk=max(dk,step(0.,d)*exp(-d/5.)*.3*glo);}
      else if(look==3){b=exp(-d*d/3.)*1.25+exp(-abs(d)/9.)*.3;}
      else if(look==0){b=exp(-d*d/14.)*(grain(w+m*37.,2.8,.12)*1.9+.16)+step(d,0.)*grain(w+m*17.,4.4,.45)*.75;}
      else{vec2 u2=vec2(-u.y,u.x);float sd=dot(w,u2)+dot(w,u)*(h-.5)*.7,ins=smoothstep(.7,-.7,d);b=ins*mix(.10,.34,smoothstep(-.6,.6,sd))+ins*exp(-abs(sd)/.8)*.35+exp(-d*d/1.6)*.85+exp(-max(d,0.)/5.)*.10;}
      c+=mix(cA,cF,.15+.4*h3)*b*(.55+.45*h);}
    gl_FragColor=vec4(c*glo*mix(1.,.62,step(.5,float(look))*step(float(look),2.5)),clamp(dk+(look==1||look==2?.0:0.),0.,1.));}`;
  /* 阿蓬：从你那颗的方向被照亮，暗的时候跟着暗 */
  const PET_FS = `precision highp float;varying vec2 u;uniform sampler2D pet;uniform vec2 dir;uniform float on,hers;${UNI}
  void main(){float a=texture2D(pet,u).a;if(a<.12)discard;vec3 c=texture2D(pet,u).rgb;vec2 q=(u*560.-vec2(40.,26.))/vec2(480.,508.);float g=clamp(.55+dot(q-.5,dir)*.9,0.,1.25),e=a-texture2D(pet,u+dir*vec2(.01886,.01996)).a,h=clamp(1.1-length(q-vec2(.5+dir.x*.42,.08))*1.5,0.,1.);
    float k=clamp(on*g+hers*h,0.,1.);gl_FragColor=vec4((c*(cA*on*g*.5+cB*hers*h*.5)+mix(cA,cF,.4)*max(e,0.)*on*.75)*a,dim*(1.-k)*a);}`;
  /* 一格一格 */
  const STEP_VS = 'attribute vec3 c;attribute vec2 k;attribute float i;uniform float sz,fl,pxk,tot,ember,need;varying vec2 u;varying float n;uniform float yaw;void main(){u=k;n=i;vec4 q;float sz0=sz*(1.+.22*ember*step(tot,i+.5));if(fl>.5||i>need-.5){vec4 e=viewMatrix*vec4(c,1.);e.xy+=k*sz0*(-e.z)*pxk;q=e;}else{float D=distance(c.xz,cameraPosition.xz),s=sz0*D*pxk;vec2 r=vec2(cos(yaw),sin(yaw)),f=vec2(sin(yaw),-cos(yaw));vec2 o=r*k.x*s+f*k.y*s*1.55;q=viewMatrix*vec4(c.x+o.x,c.y,c.z+o.y,1.);}gl_Position=projectionMatrix*q;}';
  /* 亮的是实心，没走到的是空心：关掉颜色，看实和空就知道走了几格、差几格。底是浅的，外面压一圈深边 */
  const STEP_FS = `precision highp float;varying vec2 u;varying float n;uniform float head,tot,op,ember,t,bright,bk,cnt,pale,need;uniform int look;uniform vec3 cA,cF,cX,cU;
  float shp(vec2 p){return look==1?max(abs(p.x)*.9+abs(p.y)*.5,abs(p.y))/.60:look==3?max(abs(p.x)*.80,abs(p.y))/.56:length(p)/.60;}
  void main(){float d=length(u),l=max(clamp(head-n,0.,1.),clamp(n+1.-(cnt-bk),0.,1.)*step(.001,bk)*step(n,need-.5)),m=step(tot,n+.5)*step(n,need-.5)*ember,q=shp(u),aa=max(fwidth(q),.02),past=step(need-.5,n);
    float on=smoothstep(1.+aa,1.-aa,q*mix(1.,1.12,past)),ring=smoothstep(1.+aa,1.-aa,q)*smoothstep(.60-aa,.60+aa,q),h=exp(-d*d*3.);
    float hot=max(exp(-pow(max(head-n-1.,0.),2.)*.12)*step(n,head),bk>0.?exp(-pow(max(n-(cnt-bk),0.),2.)*.08):0.);
    vec3 e=mix(cU,cX,.30*m);float a=ring*(1.-l)*mix(.46,.95+.05*sin(t*3.+n),m)*(1.-past);vec3 o=e*a;a=max(a,smoothstep(1.3+aa,1.3-aa,q)*(1.-l)*(1.-past)*(1.-pale)*.62);
    vec3 hc=mix(mix(mix(cA,cF,.18),vec3(1.),.45*hot),cF*.30,pale);float eg=smoothstep(1.35+aa,1.35-aa,q)*l*(1.-pale);o=mix(o,cF*.16,eg*(.55+.4*pale)*(1.-on));a=max(a,eg*(.55+.4*pale));o=mix(o,hc*mix(mix(.62,1.,clamp(bright,0.,1.)),1.,pale),on*l);a=max(a,on*l);o+=cF*h*l*bright*(.30+.45*hot)*(1.-on)*(1.-.8*pale);
    gl_FragColor=vec4(o*op,clamp(a,0.,1.)*op);}`;
  /* 尘和雪 */
  const DUST_VS = `attribute vec3 dir;attribute vec4 q;uniform float t,Rm,px,cr;uniform int look;uniform vec3 A;varying float o;varying float h;void main(){vec3 p;float s;h=q.x;
    if(look==2){float r=3.+q.x*46.,b=${(SPREAD / 1000).toFixed(3)}*pow(r/${FAR}.,.4545),k=t-b-q.y*.05,g=13.;float v=(4.+7.*q.z)*(1.-q.x*.35);p=A+vec3(dir.x,0.,dir.z)*(r+(1.5+3.*q.w)*max(k,0.));p.y=.1+v*k-g*k*k*.5;o=step(0.,k)*step(0.,p.y)*smoothstep(0.,.05,k)*.95;s=.34+.5*q.w;}
    else{float e=1.-exp(-t*(1.6+2.6*q.y));p=A+dir*(2.+Rm*q.x*e)+vec3(sin(t*.5+q.w*6.),cos(t*.4+q.z*6.),0.)*.5*t*.3;o=smoothstep(0.,.04,t)*(.42+.58*exp(-t*1.4))*(.45+.55*sin(q.w*9.+t*5.));s=.16+.42*q.z*q.z;}
    vec4 m=viewMatrix*vec4(p,1.);gl_PointSize=clamp(s*px/max(.5,-m.z),1.5,26.);gl_Position=projectionMatrix*m;if(-m.z<4.)o*=.25;if(cr>.5){vec4 a=viewMatrix*vec4(A,1.);if(distance(m.xy/m.z,a.xy/a.z)<2.15/-a.z)o=0.;}}`;
  const DUST_FS = 'precision highp float;varying float o;varying float h;uniform vec3 cA,cF;uniform float amp;void main(){float d=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(mix(cA,cF,h*.6)*smoothstep(1.,.15,d)*o*amp,0.);}';

  let S = null;
  function stage(X) {
    if (S && S.X === X && S.live && !S.bye) return S; if (S) S.free();
    const T = X.T3, L = look(), sc = X.sc, C = c => new T.Color(c), v3 = () => new T.Vector3(), g1 = lum(C(X.G.g1)), pale = X.G.t === 3 ? 0 : sm(.3, .75, g1), U = {};
    const u = {dim: 0, ka: 0, kb: 0, t: 0, R: 0, lit: 0, glo: 0, au: 0, aR: 0, aP: 0, full: 0, gain: [.8, .2, .2, .85][X.G.t === 3 ? 0 : 1] * 1, cut: 1}; u.gain = X.G.t === 3 ? 1 : .62 - .57 * pale;
    Object.keys(u).forEach(k => { U[k] = {value: u[k]}; }); Object.assign(U, {look: {value: L.k}, A: {value: v3()}, B: {value: v3()}, cA: {value: C(L.a)}, cF: {value: C(L.f)}, cB: {value: C(HERS)}});
    const mix = {transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.OneFactor, blendDstAlpha: T.OneMinusSrcAlphaFactor}, all = [], mesh = (g, m, o) => { const q = new T.Mesh(g, m); q.renderOrder = o; q.frustumCulled = false; all.push(q); return q; };
    const pet = sc.children.map(q => q.children && q.children.find(m => m.material && m.material.map && m.material.map.image === X.act.cv)).find(Boolean), pt = pet && pet.material.map;
    const FULL = z => 'varying vec2 v;void main(){v=position.xy;gl_Position=vec4(position.xy,' + z + ',1.);}', quad = () => new T.PlaneGeometry(2, 2), scr = {S: {value: new T.Vector2(390, 844)}, D: {value: new T.Vector2()}, beams: {value: 0}, spin: {value: 0}, r: {value: 60}, core: {value: 0}, veil: {value: 0}, rim: {value: 1}, cr: {value: 0}};
    const sky = mesh(quad(), new T.ShaderMaterial({uniforms: {...U, ...scr}, vertexShader: FULL('.99999'), fragmentShader: SKY_FS, ...mix}), X.G.t === 3 ? -9 : -11); sc.add(sky);
    const Gu = {...U, P: {value: v3()}, pn: {value: new T.Vector2(0, 1)}, psz: {value: new T.Vector2(1, 1)}, pft: {value: 64 / 560}, hL: {value: 3}, rb: {value: 1.4}, pf: {value: 1}, pet: {value: pt}};
    if (X.G.t < 3) { const g = mesh(new T.PlaneGeometry(600, 600).rotateX(-Math.PI / 2), new T.ShaderMaterial({uniforms: Gu, vertexShader: 'varying vec3 w;void main(){vec4 q=modelMatrix*vec4(position,1.);w=q.xyz;gl_Position=projectionMatrix*viewMatrix*q;}', fragmentShader: GROUND_FS, ...mix}), -3); g.position.y = .04; sc.add(g); S0(g); }
    function S0(g) { all.ground = g; }
    const Pu = {...U, pet: {value: pt}, dir: {value: new T.Vector2(.7, -.6)}, on: {value: 0}, hers: {value: 0}}, po = pet && mesh(pet.geometry, new T.ShaderMaterial({uniforms: Pu, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: PET_FS, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8, ...mix}), 10.4); if (po) pet.add(po);
    const air = mesh(quad(), new T.ShaderMaterial({uniforms: {...U, ...scr}, vertexShader: FULL('0.'), fragmentShader: AIR_FS, depthTest: false, ...mix}), 41); sc.add(air);
    const fan = mesh(quad(), new T.ShaderMaterial({uniforms: {...U, ...scr}, vertexShader: FULL('.9999'), fragmentShader: FAN_FS, ...mix}), 9.5); sc.add(fan);
    /* 画布是透明的：光只加颜色、不加不透明度，浏览器往页面上叠的时候会算错，地上就掉出一圈黑弧。
       所以演的时候最后补一层：哪儿透，就补上页面本来的天空色。看着一样，整张画布却是实的。
       放开以后跟着暗场一起退（wane），后面的雨夜、星空、纸才回得来 */
    const solid = mesh(quad(), new T.ShaderMaterial({uniforms: {k: {value: 0}, c: {value: C((getComputedStyle(X.act.cv.isConnected ? X.act.cv : document.querySelector('.dz') || ph()).getPropertyValue('--sky') || '#0f0f10').trim())}}, vertexShader: FULL('0.'), fragmentShader: 'precision mediump float;uniform float k;uniform vec3 c;void main(){gl_FragColor=vec4(c*k,k);}', depthTest: false, depthWrite: false, transparent: true, blending: T.CustomBlending, blendSrc: T.OneMinusDstAlphaFactor, blendDst: T.OneFactor, blendSrcAlpha: T.OneMinusDstAlphaFactor, blendDstAlpha: T.OneFactor}), 99); sc.add(solid);
    const s = S = {solid: solid.material.uniforms.k, X, T, L, U, Gu, Pu, scr, pet, po, sky, air, fan, all, live: 1, C, pale, bub: null, z: 1, vz: 0, zt: 1, kick: 0, flip: 0, sag: 0, keys: [], act0: null, tick: null, steps: null, dust: null, busy: 0};
    const prev = sc.onBeforeRender, V4 = new T.Vector4(), M = new T.Matrix4(); let lt = performance.now();
    s.hook = function (r, scn, cam) { prev && prev.call(this, r, scn, cam); if (!s.live) return; const now = performance.now(), dt = clamp((now - lt) / 1000, .001, .05); lt = now;
      try { frame(s, now, dt, cam, V4, M); } catch (e) { s.free(); throw e; } }; sc.onBeforeRender = s.hook;
    s.free = () => { if (!s.live) return; s.live = 0; if (s.ink) s.ink.forEach(o => o[0].value.copy(o[1]));  if (sc.onBeforeRender === s.hook) sc.onBeforeRender = prev; all.forEach(q => { q.parent && q.parent.remove(q); q.material.dispose(); if (q !== po) q.geometry.dispose(); }); if (S === s) S = null; };
    return s;
  }
  /* 推近的时候骰子也别贴边：凑近多出来的那一截再往回让，外沿一直离屏边 24。正数往右，像素。小程序 run-win/engine/timeline.js 是同一条公式 */
  const EDGE = 26;
  function hold(X, z, fx, a) { if (!a || z <= 1) return 0; const W = X.W(), c = (fx + 1) / 2 * W, need = k => { const l = c + (a.x - a.r - c) * k, r = c + (a.x + a.r - c) * k; return l < EDGE ? EDGE - l : r > W - EDGE ? W - EDGE - r : 0; }; return need(z) - need(1); }
  /* 每画一帧之前走一次：谁在哪儿、照多亮、镜头凑多近 */
  function frame(s, now, dt, cam, V4, M) {
    const {X, U, Gu, Pu, scr, T} = s, toy = X.toy, W = X.W(), H = X.H(); s.tick && s.tick(now, dt); if (s.show && !s.bye) s.solid.value = Math.min(s.wane ? clamp(U.dim.value * 2.4 - .1, 0, 1) : 1, s.solid.value + dt * 7);
    if (toy) { const m = toy.m, k = clamp(m.scale.x / (s.k0 || (s.k0 = m.scale.x)), 0, 1) * (m.visible ? 1 : 0); s.alive = k; U.A.value.copy(m.position); if (toy.sh) toy.sh.material.opacity *= 1 - .8 * clamp(U.ka.value + U.lit.value, 0, 1); } else s.alive = 0;
    if (s.rv) { const q = s.rv; U.B.value.set(q[0], q[1], q[2]); if (s.walk || s.warm) { const b = s.body; if (b) { U.B.value.x = b.position.x; U.B.value.z = b.position.z; } } }
    /* 镜头：只在画布里推，字和按钮不动 */
    s.vz += ((s.zt - s.z) * 95 - s.vz * (s.zt > 1.001 ? 15 : 10)) * dt; s.z += s.vz * dt; s.kick += (0 - s.kick) * (1 - Math.exp(-dt * 11));
    if (Math.abs(s.z - 1) > .0005 || Math.abs(s.kick) > .0005) { const f = s.focus || [0, -.3], z = s.z; M.set(z, 0, 0, f[0] * (1 - z), 0, z, 0, f[1] * (1 - z) + s.kick, 0, 0, 1, 0, 0, 0, 0, 1); const q = toy && toy.m.visible && V4.set(toy.m.position.x, toy.m.position.y, toy.m.position.z, 1).applyMatrix4(cam.matrixWorldInverse), a = q && {r: toy.m.scale.x * X.f() / Math.hypot(q.x, q.y, q.z)}; if (a) { q.applyMatrix4(cam.projectionMatrix); a.x = (q.x / q.w + 1) / 2 * W; } M.elements[12] += hold(X, z, f[0], a) * 2 / W; cam.projectionMatrix.premultiply(M); }
    const c = V4.set(U.A.value.x, U.A.value.y, U.A.value.z, 1).applyMatrix4(cam.matrixWorldInverse), dz = -c.z; c.applyMatrix4(cam.projectionMatrix); scr.D.value.set(c.x / c.w, c.y / c.w); scr.S.value.set(W, H); scr.r.value = (toy ? toy.r : 1.8) * X.f() / dz * s.z;
    const p = s.pet; if (p) { const pv = p.parent, y = pv.rotation.y; if (s.act0 && X.act.state !== s.act0) { s.act0 = null; s.flip = 0; s.sag = 0; } if (s.flip) p.scale.x *= -1; if (s.sag) X.sh.vq += s.sag * 210 * dt; if (s.shiver) X.sh.vs += Math.sin(now / 21) * s.shiver * dt;
      Gu.P.value.copy(pv.position); Gu.pn.value.set(Math.sin(y), Math.cos(y)); const g = p.geometry.parameters || {}; Gu.psz.value.set((g.width || 1.45) * Math.abs(p.scale.x), (g.height || 1.54) * p.scale.y); Gu.pf.value = Math.sign(p.scale.x) || 1;
      const a = V4.set(pv.position.x, p.scale.y * .5, pv.position.z, 1).applyMatrix4(cam.matrixWorldInverse).applyMatrix4(cam.projectionMatrix), dx = (scr.D.value.x - a.x / a.w) * W, dy = (scr.D.value.y - a.y / a.w) * H, l = Math.hypot(dx, dy) || 1; Pu.dir.value.set(dx / l * (Math.sign(p.scale.x) || 1), dy / l); }
    if (s.steps) { const q = s.steps.material.uniforms; q.t.value = now / 1000 % 1000; s.steps.visible = s.show && q.op.value > .004; }
    s.all.forEach(q => { if (q !== s.steps && q !== s.dust) q.visible = s.show; }); s.fan.visible = s.show && U.glo.value > .01;
  }
  /* 屏幕上一点落在地上的哪里。用摆阿蓬同一套算法，不用知道镜头在哪 */
  const ground = (X, p) => { const hz = X.hz(), D = X.dist(p.y, hz), q = X.ahead(D, (p.x - X.W() / 2) * D / X.f()); return [q[0], q[1]]; };

  function steps(s, need, ra, rb, over) {
    const {T, X} = s; if (s.steps) { s.steps.parent.remove(s.steps); s.steps.geometry.dispose(); s.steps.material.dispose(); s.all.splice(s.all.indexOf(s.steps), 1); }
    /* 在屏幕上量：从你那颗的边到它那颗的边，一点一格，匀着排。两颗挨得近，路就往外绕一点，格子才数得清 */
    const a = s.U.A.value, b = s.rv, fly = X.G.t === 3 ? 1 : 0, dx = b[0] - a.x, dz = b[2] - a.z, L = Math.hypot(dx, dz) || 1, pos = [], c = [], k = [], ix = [], id = [], PX = need < 13 ? 12.5 : need < 19 ? 10 : 8.4;
    const nx = -dz / L, nz = dx / L, px = X.pos[0] - (a.x + b[0]) / 2, pz = X.pos[1] - (a.z + b[2]) / 2, away = nx * px + nz * pz > 0 ? -1 : 1; let side = away;   // 往背着阿蓬的那边绕
    const line = bow => { const q = []; let l = 0, o = null; for (let i = 0; i <= 160; i++) { const u = i / 160, w = Math.sin(u * Math.PI) * bow * side, x = a.x + dx * u + nx * w, z = a.z + dz * u + nz * w, y = fly ? a.y + (b[1] - a.y) * u : .09, p = X.proj(x, y, z); if (ra && Math.hypot(p.x - ra.x, p.y - ra.y) < ra.r + 5 || rb && Math.hypot(p.x - rb.x, p.y - rb.y) < rb.r + 5) { if (q.length && u > .5) break; q.length = 0; l = 0; o = null; continue; } if (o) l += Math.hypot(p.x - o.x, p.y - o.y); o = p; q.push([x, y, z, l]); } return q; };
    const fit = d => { side = d; let bow = L * .11, q = line(bow); for (let i = 0; i < 26 && (q.length < 2 || q[q.length - 1][3] < need * PX); i++) q = line(bow += .45); let o = 0; q.forEach(e => { const x = X.proj(e[0], e[1], e[2]).x; o = Math.max(o, X.W() * .06 - x, x - X.W() * .94); }); return [q, o]; };
    let [q0, off] = fit(away); if (off > 0) { const t = fit(-away); if (t[1] < off) q0 = t[0]; } if (q0.length < 2) q0 = [[a.x, .09, a.z, 0], [b[0], .09, b[2], need * PX]];   // 绕出画面了就换一边绕
    const all = q0[q0.length - 1][3]; let h = 0;
    for (let i = 0; i < need; i++) { const l = (i + .5) / need * all; while (h < q0.length - 2 && q0[h + 1][3] < l) h++; const p = q0[h], q = q0[h + 1], u = (l - p[3]) / Math.max(.001, q[3] - p[3]), x = p[0] + (q[0] - p[0]) * u, y = p[1] + (q[1] - p[1]) * u, z = p[2] + (q[2] - p[2]) * u; [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(q => { pos.push(0, 0, 0); c.push(x, y, z); k.push(q[0], q[1]); id.push(i); }); const n = i * 4; ix.push(n, n + 1, n + 2, n, n + 2, n + 3); }
    /* 冲过去的那几格：从它那颗底下进去，从头顶上穿出来，接着往上走。多几点就多几格，和前面同一条线 */
    { const e = X.proj(b[0], b[1] + s.rr * 1.05, b[2]), D = Math.hypot(b[0] - X.ct[0], b[2] - X.ct[1]), R = X.rt(), un = Math.max(9.5, all / need) * D / X.f() * 1.12, lean = e.x > X.W() * .8 ? -.35 : e.x < X.W() * .2 ? .35 : X.pos[0] * R[0] + X.pos[1] * R[1] > b[0] * R[0] + b[2] * R[1] ? -.3 : .3; for (let j = 0; j < over; j++) { const i = need + j, n = i * 4, t = (j + .9) * un, w = lean * t * (.35 + t * .06), y = b[1] + s.rr * 1.0 + t * (1 - .012 * t); [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(q => { pos.push(0, 0, 0); c.push(b[0] + R[0] * w, y, b[2] + R[1] * w); k.push(q[0], q[1]); id.push(i); }); ix.push(n, n + 1, n + 2, n, n + 2, n + 3); } }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('c', new T.Float32BufferAttribute(c, 3)); g.setAttribute('k', new T.Float32BufferAttribute(k, 2)); g.setAttribute('i', new T.Float32BufferAttribute(id, 1)); g.setIndex(ix);
    const span = all / need, m = new T.ShaderMaterial({uniforms: {head: {value: 0}, tot: {value: 99}, op: {value: 0}, ember: {value: 0}, pale: {value: s.pale > .6 ? 1 : 0}, need: {value: need}, t: {value: 0}, bright: {value: 1}, bk: {value: 0}, cnt: {value: need}, look: {value: s.L.k}, cA: s.U.cA, cF: s.U.cF, cX: {value: s.C('#ff4a32')}, cU: {value: s.C(s.pale > .6 ? '#1d2430' : '#ffffff')}, sz: {value: clamp(span * .80, 5, 11.5)}, fl: {value: fly}, pxk: {value: 1 / X.f()}, yaw: {value: X.yaw() * -1}}, vertexShader: STEP_VS, fragmentShader: STEP_FS, transparent: true, depthWrite: false, extensions: {derivatives: true}, side: T.DoubleSide, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.OneFactor, blendDstAlpha: T.OneMinusSrcAlphaFactor});
    const q = s.steps = new T.Mesh(g, m); q.renderOrder = -1; q.frustumCulled = false; s.all.push(q); X.sc.add(q); return m.uniforms;
  }
  function dust(s, amp) {
    const {T, X} = s; if (s.L.k !== 0 && s.L.k !== 2 || s.dust) return s.dust && s.dust.material.uniforms; const n = s.L.k ? 620 : 900, d = [], q = [], p = new Float32Array(n * 3), r = Math.random;
    for (let i = 0; i < n; i++) { const a = r() * Math.PI * 2, y = s.L.k ? 0 : r() * 2 - 1, c = Math.sqrt(1 - y * y); d.push(Math.cos(a) * c, y, Math.sin(a) * c); q.push(s.L.k ? Math.pow(r(), 1.5) : .25 + .75 * Math.sqrt(r()), r(), r(), r()); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('dir', new T.Float32BufferAttribute(d, 3)); g.setAttribute('q', new T.Float32BufferAttribute(q, 4));
    const m = new T.ShaderMaterial({uniforms: {t: {value: 0}, Rm: {value: 34}, px: {value: X.f() * Math.min(2, window.devicePixelRatio || 1)}, look: {value: s.L.k}, A: s.U.A, cA: s.U.cA, cF: s.U.cF, amp: {value: amp}, cr: s.scr.cr}, vertexShader: DUST_VS, fragmentShader: DUST_FS, transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.OneFactor, blendDstAlpha: T.OneMinusSrcAlphaFactor});
    if (s.L.k === 2) m.uniforms.cF = {value: s.C('#ffffff')}; const o = s.dust = new T.Points(g, m); o.frustumCulled = false; o.renderOrder = 21; s.all.push(o); X.sc.add(o); return m.uniforms;
  }

  function play(c) {
    const {X, die, el, ok, n, total, need, later} = c, kind = c.kind || 'mid', by = total - need, lucky = !!(ok && c.lucky), full = lucky && (c.luck != null ? c.luck : ST().luck) >= 5, tier = lucky ? 'lucky' : ok ? n === 20 || c.crit ? 'crit' : by <= 1 ? 'edge' : by <= 5 ? 'win' : 'big' : by >= -2 ? 'near' : 'far', Q = Object.fromEntries(Object.entries(TIME[tier]).map(([k, v]) => [k, k === 'stop' ? v : v * PACE[kind]])), loud = LOUD[kind] * (ok ? GROW[tier] : 1) * (full ? 1.18 : 1), quiet = DICE.still(), rv = c.rival;
    const plus = total - n, leap = ok && !lucky && n !== 20 && n < need && plus > 0, before = c.landed ? performance.now() - c.landed : lucky ? 1150 : n === 20 ? 350 : leap ? 1900 : plus > 0 ? (by >= -2 ? 1000 : 720) : 380;   // 落定到这里过了多久。dice.js 不说就按它的时间表估
    if (leap) for (const k in Q) if (k !== 'stop') Q[k] *= .66;   // 最后那颗加成已经替这一把悬过一次了，光不再慢慢走
    const s = stage(X), U = s.U, scr = s.scr; s.show = true; s.wane = 0; s.busy = 1; s.keys = []; s.two = 0; s.k0 = X.toy ? X.toy.m.scale.x : 1; U.A.value.copy(X.toy.m.position);
    /* 阿蓬那颗在哪：它自己报屏幕上的位置，这里换成地上的 */
    { const a = rv && rv.at && rv.at(), D0 = X.dist(X.Y(.42), X.hz()); if (a) { const D = X.dist(a.y + a.r * .8, X.hz()), g = ground(X, {x: a.x, y: a.y + a.r * .8}); s.rr = a.r * D / X.f(); s.rv = X.G.t === 3 ? [g[0], U.A.value.y + (rv.y || 0), g[1]] : [g[0], s.rr * .8, g[1]]; } else { const p = X.ahead(X.dOf() - 1.5, X.xOf() + 3); s.rr = 1; s.rv = [p[0], 1, p[1]]; } }
    let mine = true; const body = s.body = rv && rv.body && rv.body.m; let offed = 0;
    const hot = k => mine && die && die.heat && die.heat(clamp(k, 0, 1)), hers = k => { if (!mine || !rv) return; const b = rv.body, u = b && b.U;
      if (!offed) { if (k > .01) { rv.heat && rv.heat(clamp(k, 0, 1) * .5); return; }
        offed = performance.now(); s.off = rv; rv.glow && rv.glow('off'); if (u && u.ink) { const f = u.base.value, pale = f.r + f.g + f.b > 1.1, dn = pale ? .28 : .3, lo = f.clone().multiplyScalar(dn), nk = lo.clone(); if (pale) nk.multiplyScalar(.4); else { nk.r += .1; nk.g += .1; nk.b += .105; } s.ink = [[u.base, f.clone(), lo], [u.edge, u.edge.value.clone(), u.edge.value.clone().multiplyScalar(dn)], [u.ink, u.ink.value.clone(), nk]]; } }
      rv.heat && rv.heat(0); if (b && b.want) { ['lit', 'sm', 'fill', 'heat'].forEach(q => b.want(q, 0, 16)); b.want('dimN', 1, 16); } ember((performance.now() - offed) / 90); }, ember = q => s.ink && s.ink.forEach(o => o[0].value.copy(o[1]).lerp(o[2], clamp(q, 0, 1)));   // 压灭就是真的灭
    const pose = (k, f, o) => { X.view(k, f); s.act0 = k; s.flip = o && o.flip ? 1 : 0; }, live = (k, ms) => { X.raw(k, ms); s.act0 = k; s.flip = 0; };
    const right = s.rv[0] === undefined ? 1 : X.rt()[0] * (s.rv[0] - X.pos[0]) + X.rt()[1] * (s.rv[2] - X.pos[1]) > 0 ? 1 : 0;   // 它那颗在它哪一边
    const past = tier === 'win' || tier === 'big' ? clamp(by, 2, 11) : tier === 'crit' ? 11 : 0, st = steps(s, need, die && die.at && die.at(), rv && rv.at && rv.at(), past), reach = Math.min(need, Math.max(0, total)); st.tot.value = ok ? 99 : total;
    const marks = {tier, before: Math.round(before)}; if (full) marks.full = 1; API.last = {marks, tier};
    U.dim.value = 0; U.R.value = 0; U.lit.value = 0; U.t.value = 0; scr.beams.value = 0; U.glo.value = 0; U.au.value = 0; U.full.value = full ? 1 : 0; scr.veil.value = 0; scr.core.value = 0; scr.rim.value = 1; scr.cr.value = tier === 'crit' ? 1 : 0; s.air.renderOrder = tier === 'crit' ? -.5 : 41; X.sh.vq = 0; { const g = lucky ? GOLD : [s.L.a, s.L.f]; s.gold = [s.C(s.L.a), s.C(s.L.f), s.C(GOLD[0]), s.C(GOLD[1])]; if (!lucky) { U.cA.value.set(g[0]); U.cF.value.set(g[1]); } }

    /* 减弱动态：直接是结果。光已经铺开（或停在差的那几格），阿蓬已经是那个样子 */
    if (quiet) { die && die.glow && die.glow(lucky ? 'luck' : ok); if (lucky) { U.cA.value.set(GOLD[0]); U.cF.value.set(GOLD[1]); U.au.value = full ? 1.3 : 1; U.aR.value = 90; U.aP.value = -99; st.bk.value = need; } hot(ok ? 1 : .2); if (tier === 'edge') rv && rv.glow && rv.glow(true); else hers(ok ? 0 : 1); st.op.value = 1; st.head.value = reach + past; st.ember.value = ok ? 0 : 1; U.dim.value = ok ? 0 : .45; U.ka.value = ok ? .5 : .16; U.kb.value = tier === 'edge' ? .6 : ok ? 0 : .7; if (tier === 'crit') { scr.beams.value = 1.3; U.glo.value = .6; scr.spin.value = .5; } s.Pu.hers.value = ok ? 0 : .9; if (ok) { U.t.value = 9; U.R.value = 60; U.lit.value = .22; s.Pu.on.value = .7; scr.core.value = .3; } live(ok ? 'sad' : 'cheer', 0); SFX.cue(cueOf(ok, kind === 'end' && !c.again)); vibrate(ok ? 40 : 20); marks.free = 0; marks.tail = STILL; return new Promise(res => { const f = () => { el && el.removeEventListener('pointerdown', f, true); s.busy = 0; res(); }; el && el.addEventListener('pointerdown', f, true); setTimeout(f, STILL); }); }

    return new Promise(res => {
      const t0 = performance.now(); let over = false, fired = 0, phase = 'run', tEnd = 1e9, hold = c.again ? .42 : .14; const key = (t, f) => s.keys.push([t, f]);
      const fin = () => { if (over) return; over = true; if (s.keys.length && !c.again && S === s) { live(ok ? 'sad' : 'idle'); s.sag = 0; } mine = false; s.busy = 0; s.shiver = 0; X.sh.vs *= .3; el && el.removeEventListener('pointerdown', skip, true); marks.end = Math.round(performance.now() - t0); res(); }, skip = e => { if (performance.now() - t0 < tFree + 320) return; fin(); };
      const nl = Math.min(2, reach), n0 = reach - nl, tRun = Q.run * (Q.last ? n0 / Math.max(1, need) + .25 : reach / need + .15), tHead = lucky ? Q.run : tRun + nl * Q.last, head = t => { if (!Q.last) { const u = clamp(t / (lucky ? tHead : tRun), 0, 1); return reach * (tier === 'crit' ? u * u : u); } if (t < tRun) return n0 * clamp(t / tRun, 0, 1); const u = (t - tRun) / Q.last, k = Math.floor(u); return Math.min(reach, n0 + k + sm(0, .75, u - k)); };
      const tFlip = tHead + (Q.lose || 0), tPull = tFlip + (Q.pull || 0), tFree = lucky ? tPull + Q.still : ok ? tHead + Q.still : tHead + Q.reach, tail = Math.min(TAIL[kind][tier], Math.max(850, LIMIT - before - tFree - (ok ? Q.stop : Q.ebb))); marks.touch = Math.round(tHead); marks.free = Math.round(tFree); tEnd = ok ? tFree + Q.stop + tail : tFree + Q.ebb + (c.again ? AGAIN : tail); marks.tail = Math.round(tEnd);
      s.focus = [clamp((scr.D.value.x || 0) * .6, -.5, .5), -.05]; { const a = die && die.at && die.at(), b = rv && rv.at && rv.at(); if (a) { const x = b ? (a.x + b.x) / 2 : a.x, y = b ? a.y * .45 + b.y * .55 : a.y; s.focus = [x / X.W() * 2 - 1, 1 - y / X.H() * 2]; } }
      s.zt = ZOOM[tier]; s.vz = 0; el && el.addEventListener('pointerdown', skip, true); setTimeout(() => { fin(); if (!el || !el.isConnected) s.free(); }, tEnd + 900);   // 画面停了也不会卡住
      if (!lucky) { X.squash(-.8); pose('idle', 10); } let tick0 = 0, lastHead = 0; const rip = v => { const g = typeof STAGE !== 'undefined' && STAGE.g3; g && g.ripple(s.rv[0], s.rv[2], v); }; const pet0 = X.pos.slice(), away = (() => { const dx = X.pos[0] - U.A.value.x, dz = X.pos[1] - U.A.value.z, l = Math.hypot(dx, dz) || 1; return [dx / l, dz / l]; })(), slide = (k) => { if (!mine) return; X.pos[0] = pet0[0] + away[0] * k; X.pos[1] = pet0[1] + away[1] * k; };
      const dPet = Math.hypot(pet0[0] - U.A.value.x, pet0[1] - U.A.value.z), tPet = SPREAD * Math.pow(dPet / FAR, .4545);

      /* —— 你赢，它泄气：愣住 → 看自己的骰子 → 不服 → 垂下去 → 偷看你一眼 —— */
      if (ok) { const a = tFree + Q.stop + tPet, room = tail - tPet, brief = room < 1500, z = brief ? clamp(room / 1350, .5, .85) : clamp(room / 2450, .62, 1);   // 时间短的那版不拱骰子，直接泄气
        key(a, () => { pose('idle', 0); X.squash(-5 - 2 * loud); X.lean((right ? -1 : 1) * 1.3); if (X.G.t < 3) X.puff(X.pos[0], X.pos[1], 3); rv && rv.hop && rv.hop(6 + 3 * loud); vibrate(10); });
        key(a + 130, () => { pose('idle', 10); X.squash(3); });                                       // 睁大眼，定住
        key(a + 560 * z, () => { pose('sniff', 5, {flip: right}); X.lean(right ? .7 : -.7); });           // 低头看那颗
        if (!brief) { key(a + 900 * z, () => { pose('sniff', 10, {flip: right}); X.squash(-2.4); rv && rv.hop && rv.hop(3); X.lean(right ? 1 : -1); }); // 拱一下，不亮
          key(a + 1130 * z, () => { pose('poke', 4, {flip: !right}); X.squash(-4.5); rv && rv.hop && rv.hop(6); vibrate(8); });      // 再来一下，还是不亮
          key(a + 1240 * z, () => X.squash(3.4)); }
        key(a + (brief ? 1000 : 1500) * z, () => { live('sad'); X.squash(2.6); s.sag = -.075; });      // 一口气放掉
        if (!brief) { key(a + 2080 * z, () => { pose('idle', 21); s.sag = -.05; X.squash(1.4); }); key(a + 2440 * z, () => { live('sad'); s.sag = -.09; X.squash(-1.8); }); }   // 抬眼看你，被逮到，又低下去
      } else { const a = tFree;
      /* —— 你输，它得意：先装没事 → 憋着抖 → 憋不住 → 发现你在看。还能再掷时只演到装没事 —— */
        key(a + 60, () => { pose('idle', 24); X.squash(1.6); });
        if (c.again) { key(a + 520, () => pose('sniff', 10, {flip: right})); key(a + 900, () => { pose('idle', 21); X.squash(1); }); }
        else if (kind === 'end') { const z = clamp((tEnd - a - 330) / 1720, .6, 1); key(a + 330 * z, () => { pose('sniff', 18, {flip: !right}); s.shiver = 26; }); key(a + 640 * z, () => { s.shiver = 0; live('cheer'); X.squash(-4); X.hop(1.4); rv && rv.hop && rv.hop(8); });
          key(a + 1130, () => { pose('idle', 7); X.squash(-1.4); }); key(a + 1290, () => { s.walk = 1; live('walkf'); }); key(a + 1720, () => { s.walk = 0; pose('sniff', 5, {flip: right}); X.squash(-1.6); s.warm = performance.now(); vibrate(8); }); }   // 收住，走过来，把它那点光分你
        else { const z = kind === 'first' ? .6 : .62; key(a + 520 * z, () => { pose('sniff', 18, {flip: !right}); s.shiver = 26; }); key(a + 980 * z, () => { s.shiver = 0; X.squash(-4); }); key(a + 1090 * z, () => { live(c.line ? 'talk' : 'cheer'); X.hop(1); rv && rv.hop && rv.hop(8); }); key(a + 1900 * z, () => { pose('idle', 7); X.squash(-1.2); }); } }
      if (lucky) { key(60, () => { if (X.act.state !== 'cheer') { live('cheer'); X.squash(-2); } }); key(tFlip, () => { pose('cheer', 7); X.squash(1.2); vibrate(14); }); key(tPull, () => { X.squash(-1.4); }); }   // 手举到一半，看着自己的光被抽走
      const nudge = u => { const R = X.rt(), o = (right ? 1 : -1) * u * 2.4; return [s.rv[0] + (U.A.value.x - s.rv[0]) * u + R[0] * o, s.rv[2] + (U.A.value.z - s.rv[2]) * u + R[1] * o]; };
      let room = 0; if (!ok && kind === 'end' && body && die.at && rv.at) { const a = die.at(), b = rv.at(); for (let u = .5; u > .02; u -= .04) { const q = nudge(u), p = X.proj(q[0], body.position.y, q[1]); if (Math.hypot(p.x - a.x, p.y - a.y) > a.r + b.r * 1.25) { room = u; break; } } }   // 能往你这边推多少：在屏幕上量，两颗不压着
      /* 它不许站到自己那颗前面：比那颗离镜头近了，就往旁边让，让到露出整颗 */
      const clear = () => { if (!mine || !body || X.G.t === 3 && !rv.at) return; const F = X.fw(), R = X.rt(), dp = p => (p[0] - X.ct[0]) * F[0] + (p[1] - X.ct[1]) * F[1], a = dp(X.pos), b = dp([body.position.x, body.position.z]); if (a > b + .4) return; const k = b + .4 - a; X.pos[0] += F[0] * k; X.pos[1] += F[1] * k; };
      s.shiver = 0; s.walk = 0; s.warm = 0; s.sag = 0; let wk = 0; s.keys.sort((x, y) => x[0] - y[0]);

      let dm = 0; const soft = dt => { if (!ok) dm = U.dim.value = Math.min(U.dim.value, dm + dt * 1.1); };   // 输的时候慢慢暗，不砸你一下
      s.tick = (now, dt) => { const t = now - t0; if (over) s.keys.length = 0; while (s.keys.length && s.keys[0][0] <= t) s.keys.shift()[1]();
        const al = s.alive, hd = head(t);
        if (lucky && t < tFree) { /* 先输掉：光走不了几格就灭。然后它那颗的光倒着流回来，流到你那颗里变成金的 */
          const d0 = sm(0, 260, t), out0 = sm(tHead, tFlip, t), f = clamp((t - tFlip) / Q.pull, 0, 1), pull = f * f * (1.6 - .6 * f), got = sm(tPull, tPull + 90, t), G = s.gold; st.op.value = d0 * (1 - .75 * got); st.head.value = hd * (1 - out0); st.bk.value = need * pull; st.bright.value = .55 + .75 * sm(0, .1, f); U.dim.value = (.6 + .1 * out0 + .12 * got) * d0;
          U.ka.value = .2 * (1 - out0) + .62 * pull * (1 - .55 * got); scr.core.value = .16 * (1 - out0) + .62 * pull * (1 - .35 * got); hot(.12 * (1 - out0) + .8 * pull); const mineOf = 1 - pull; U.kb.value = .72 * mineOf; s.Pu.hers.value = .85 * mineOf; if (f < 1) hers(.6 * mineOf + .02); else hers(0);
          if (t >= tFlip && phase === 'run') { phase = 'pull'; U.cA.value.copy(G[2]); U.cF.value.copy(G[3]); die && die.glow && die.glow('luck'); c.flip && c.flip(); s.zt = ZOOM.lucky * (full ? 1.05 : 1); { const a = die && die.at && die.at(); if (a) s.focus = [a.x / X.W() * 2 - 1, 1 - a.y / X.H() * 2]; } marks.flip = Math.round(t); }
          if (f > 0 && f < 1) { const n1 = Math.floor(need * pull); if (n1 > lastHead) { lastHead = n1; if (t - tick0 > 40) { tick0 = t; vibrate(5); } } }
          if (got && !fired) { fired = 1; vibrate(8); if (X.G.t < 3) X.puff(s.rv[0], s.rv[2], 1, HERS, .4); } return; }
        if (t < tFree) { /* 收：只剩两颗骰子和中间那条路 */
          const u = sm(0, Math.max(200, tHead * .8), t), dead = ok ? sm(tHead, tHead + 70, t) * (tier === 'edge' ? .25 : 1) : 0; st.op.value = sm(0, 120, t); U.dim.value = (.5 + .12 * u + (tier === 'crit' ? .1 : 0) + .1 * dead) * u; U.ka.value = (.26 + .3 * (hd / need)) * (1 - .72 * dead); U.kb.value = .5 * u * (1 - dead); s.Pu.hers.value = .55 * u * (1 - dead); scr.core.value = (.3 + .3 * hd / need) * (1 - .62 * dead); hot((.35 + .3 * hd / need) * (1 - .55 * dead)); if (tier === 'edge') hers(.7 + .3 * dead); else if (dead < 1) hers((.6 + .1 * Math.sin(t / 60)) * (1 - dead)); else hers(0);
          let h2 = hd; if (!ok && t > tHead && Q.last) { const k = (t - tHead) / Q.reach; h2 = reach + .62 * Math.sin(Math.min(1, k * 1.25) * Math.PI / 2) * (1 - sm(.8, 1, k)) + .05 * Math.sin(t / 18) * (k < .85 ? 1 : 0); st.tot.value = 99; } st.head.value = h2; if (Math.floor(hd) > lastHead) { lastHead = Math.floor(hd); if (t - tick0 > 55 || Q.last && reach - lastHead < 2) { tick0 = t; vibrate(reach - lastHead < 2 && Q.last ? 9 : 4); } }
          if (dead && !fired) { fired = 1; vibrate(6); X.squash(-.7); if (tier === 'edge') rip(1); else if (X.G.t < 3) X.puff(s.rv[0], s.rv[2], 1, HERS, .4); if (tier === 'crit') s.zt = ZOOM.crit * 1.03; }
          if (ok) st.bright.value = 1 - .8 * dead; soft(dt); return; }
        if (ok) { /* 放 */
          if (phase === 'run' || phase === 'pull') { phase = 'free'; if (!lucky && die && die.glow) die.glow(true); if (tier === 'edge') { rv && rv.glow && rv.glow(true); rv && rv.hop && rv.hop(4); } else hers(0); if (past) rip(1); s.kick = 0; dust(s, loud); SFX.cue(cueOf(true, kind === 'end' || lucky)); vibrate(lucky ? [30, 30, 60, 30, 90] : tier === 'crit' ? [50, 40, 40, 40, 110] : tier === 'edge' ? [70, 40, 40] : [45]); marks.freeAt = Math.round(t); }
          const f = t - tFree; if (f < Q.stop) { U.dim.value = .78; scr.rim.value = .86; scr.core.value = 1.35 * loud; U.ka.value = 1; hot(1); st.op.value = .6; return; }
          if (phase === 'free') { phase = 'go'; s.zt = 1; s.vz = -2.4 * loud; s.kick = -.02 * loud; }
          s.wane = 1; const g = f - Q.stop, e = g / 1000, w = Math.pow(g / SPREAD, 2.2); U.t.value = e; U.R.value = Math.min(FAR * 1.7, FAR * w * (tier === 'big' ? 1.35 : 1)); const life = Math.exp(-Math.max(0, e - .16) * 2.6), keep = .20 + .80 * life; U.lit.value = clamp(loud, .7, 1.1) * keep; U.dim.value = .72 * (1 - sm(.1, .8, e)) * al; s.Pu.on.value = sm(tPet / 1000 - .03, tPet / 1000 + .05, e) * keep * loud; s.Pu.hers.value = 0; U.kb.value = tier === 'edge' ? .55 : 0; st.head.value = reach + past * out(g / 340); st.bright.value = 1;
          scr.core.value = .62 * ((s.L.k ? .5 : .5 - .24 * sm(.25, .9, e)) + 1.15 * Math.exp(-e * 6)) * loud * al; scr.rim.value = .86 + .14 * sm(.05, .34, e); scr.veil.value = .8 * loud * Math.exp(-Math.pow((e - .13) / .1, 2)) * al; U.ka.value = (.26 + .5 * life) * al; hot(.8 + .2 * life + .05 * Math.sin(now / 260)); st.op.value = al < .02 ? 0 : lucky ? .85 : 1; U.lit.value *= al < 1 ? al : 1;
          if (lucky) { /* 地还是暗的，金在缝里走。满幸运：再来一道，铺得更远，天边也暖起来 */
            const q = sm(.5, 1.7, e); U.lit.value *= full ? .3 : .16; U.dim.value = (.74 + .12 * s.pale - .2 * q * (1 - .8 * s.pale)) * al; U.au.value = (full ? 1.5 : 1.12) * (1 - .22 * q) * al; U.aR.value = (full ? 118 : 74) * (1 - Math.exp(-e * 2.3)) + 2; U.aP.value = full && e > .5 ? 100 * (1 - Math.exp(-(e - .5) * 2.1)) : -99; if (full && e > .5 && !s.two) { s.two = 1; s.kick = -.012; vibrate(26); X.squash(-2.4); } }
          if (tier === 'crit') { scr.beams.value = e; U.glo.value = sm(0, .06, e) * (1 - sm(.7, 1.5, e)) * al; scr.spin.value = e * .16 + .3; if (e > .62 && !s.two) { s.two = 1; s.kick = -.014; vibrate(30); X.squash(-3); } }
          if (s.dust) { s.dust.material.uniforms.t.value = e; s.dust.material.uniforms.amp.value = loud * al * (lucky && s.L.k === 2 ? .45 * Math.exp(-e * .9) : 1); if (lucky) s.dust.material.uniforms.cF = U.cF; }
          slide(1.7 * loud * out((g - tPet) / 260) * (1 - .35 * sm(.9, 1.5, e))); }
        else { /* 退 */
          if (phase === 'run') { phase = 'ebb'; die && die.glow && die.glow(false); st.tot.value = total; s.zt = 1; SFX.cue(cueOf(false, kind === 'end' && !c.again)); vibrate(16); marks.freeAt = Math.round(t); }
          const u = clamp((t - tFree) / Q.ebb, 0, 1), b = 1 - sm(0, 1, u); st.head.value = reach; st.bright.value = .55 + .45 * b; st.ember.value = sm(0, .35, u); const wm = s.warm ? sm(0, 500, now - s.warm) : 0, br = .5 + .5 * Math.sin(now / 420);
          U.ka.value = (.10 + .30 * b + (c.again ? .16 * br * (1 - b) : 0) + .5 * wm) * al; scr.core.value = (.12 + .3 * b + (c.again ? .1 * br : 0) + .3 * wm) * al; hot(hold + (.55 - hold) * b + (c.again ? .1 * br : 0) + .5 * wm); hers(.7 + .3 * u); U.kb.value = .5 + .45 * sm(.2, 1, u) + .25 * wm; s.Pu.hers.value = .55 + .4 * sm(.2, 1, u);
          U.dim.value = (.62 - .34 * sm(.3, 1, u) - .1 * wm) * (al < 1 ? al : 1); if (s.walk) wk = Math.min(1, wk + dt * 2.1); if (mine && kind === 'end' && wk) { const k = sm(0, 1, wk) * 3.4 * (.25 + 1.5 * room); const R = X.rt(), o = (right ? -1 : 1) * k * .3, u = room * sm(0, 1, wk); if (body && room) { const q = nudge(u); body.position.x = q[0]; body.position.z = q[1]; } st.op.value = Math.max(0, 1 - 1.3 * sm(0, 1, wk)); X.pos[0] = pet0[0] - away[0] * k + R[0] * o; X.pos[1] = pet0[1] - away[1] * k + R[1] * o; } }
        soft(dt); clear(); if (t >= tEnd) fin();
        /* 又掷了：把上一把的痕迹收掉 */
        const cu = DICE.cur && DICE.cur.st; if (over && (cu === 'wait' || cu === 'roll')) leave(); }; });
  }
  const cueOf = (ok, end) => ok ? end ? 'win' : 'pass' : end ? 'end' : 'fail';
  /* 收场：300 毫秒里把暗的、亮的都收掉，然后撒手。阿蓬、骰子、镜头都还给叫它的人 */
  function leave(ms) { const s = S; if (!s || !s.live) return Promise.resolve(); if (s.bye) return s.bye; const u = s.U, q = [s.solid, u.dim, u.au, u.ka, u.kb, u.lit, u.glo, s.scr.core, s.scr.veil, s.Pu.on, s.Pu.hers, ...(s.steps ? [s.steps.material.uniforms.op] : []), ...(s.dust ? [s.dust.material.uniforms.amp] : [])], v = q.map(x => x.value), t0 = performance.now(), T = DICE.still() ? 1 : ms || 300; s.keys = []; s.flip = 0; s.sag = 0; s.shiver = 0; s.zt = 1;
    return s.bye = new Promise(res => { const end = () => { s.free(); res(); }; s.tick = now => { const k = 1 - sm(0, T, now - t0); q.forEach((x, i) => { x.value = v[i] * k; }); if (s.ink) s.ink.forEach(o => o[0].value.copy(o[1]).lerp(o[2], k)); if (now - t0 >= T) s.tick = null, Promise.resolve().then(end); }; setTimeout(end, T + 400); }); }
  const API = {play, leave, TIME, TAIL, last: null, get stage() { return S; }};
  return API;
})();
