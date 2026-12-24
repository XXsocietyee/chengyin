/* 入梦 b：沉下去。一块 WebGL1 画布，一个真的三维镜头。
   世界：水面是 y=0 的平面，票就铺在上面（宽 1，票头朝 +z），沙底在 y=-DEEP。镜头从票的正上方往下，穿过水面，翻身仰看，着地时放平。
   水面的波是 CPU 上 96×144 的高度场（票边反射），法线和曲率传给着色器；光柱是沿视线一步步量「往光的方向走，能不能走到那个亮口」。
   每帧：光柱（三分之一大小）→ 水下 + 东西 → 水面以上 → 上屏（糊、水纹、退潮）。素材出处见 assets/dream/b/SOURCES.md */
DREAM.of.b = (() => {
  const MS = 4700, S = MS / 1000, IN = 1.22, FOOT = 3.52, LAND = .762, DEEP = 9.6, EYE = .62, F = .9, GW = 96, GH = 144, {seg, E, mix} = FIN, DIR = 'assets/dream/b/';
  const PART = {cat: [4, 4, 404, 455], cat2: [4, 500, 404, 455], tow: [430, 4, 399, 573], bar: [920, 10, 72, 1000]};
  /* 四套主题的底：第几种材料，落地以后光的颜色 */
  const LOOK = {stardust: [0, [.62, .74, .86]], paper: [1, [.95, .74, .42]], survival: [2, [.72, .70, .60]], cyber: [3, [.30, .80, .84]]};

  const HEAD = `precision highp float;
    uniform vec3 C;uniform vec4 V;uniform vec2 Z;uniform float N;uniform sampler2D W;
    const vec3 L=vec3(.17,-1.,.21);
    float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
    vec3 ray(vec2 s){s=vec2(s.x*V.z-s.y*V.w,s.x*V.w+s.y*V.z);return vec3(s.x,V.x*${F}+V.y*s.y,V.y*${F}-V.x*s.y);}
    float box(vec2 p,float r){vec2 q=abs(p)-Z+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
    vec3 sea(float d){vec3 a=vec3(.40,.36,.22),b=vec3(.075,.33,.32),c=vec3(.018,.125,.235),e=vec3(.006,.026,.058);
      return d<1.6?mix(a,b,clamp((d+.4)/2.,0.,1.)):d<6.?mix(b,c,(d-1.6)/4.4):mix(c,e,clamp((d-6.)/4.4,0.,1.));}
    float shaft(vec3 q){vec2 p=q.xz-L.xz*q.y/L.y;float w=.05-q.y*.045;return smoothstep(w,-w,box(p,.1));}
    `;
  const QUAD = 'attribute vec2 a;varying vec2 s;uniform vec2 R;void main(){s=a*.5*vec2(R.x/R.y,1.);gl_Position=vec4(a,0.,1.);}';

  /* 光柱 */
  const RAYS = HEAD + `varying vec2 s;uniform float G;
    void main(){vec3 d=normalize(ray(s)),o=C;if(o.y>0.){if(d.y>-.01){gl_FragColor=vec4(0.);return;}o+=d*(o.y/-d.y);}
      float m=11.;if(d.y>.001)m=min(m,-o.y/d.y);if(d.y<-.001)m=min(m,(${DEEP}+o.y)/-d.y);
      float dt=m/18.,t=dt*ign(gl_FragCoord.xy+G),a=0.;
      for(int i=0;i<18;i++){vec3 q=o+d*t;float k=shaft(q);if(k>0.){vec2 p=q.xz-L.xz*q.y/L.y;float c=texture2D(W,p*.30+vec2(N*.016,-N*.011),2.6).r*texture2D(W,p*.17-vec2(N*.010,N*.008),2.2).r;c=smoothstep(.03,.30,c);a+=k*(.05+c*1.5)*exp(q.y*.075-t*.09);}t+=dt;}
      gl_FragColor=vec4(sqrt(clamp(a*dt*.85*smoothstep(-1.,-.15,d.y),0.,1.)));}`;

  /* 水下：亮口、水、沙底 */
  const UNDER = HEAD + `varying vec2 s;uniform vec2 R;uniform sampler2D A,H,Y;uniform vec3 B,LC,AC;uniform float G,Q,M;
    float hash(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*7.13+p.y*3.7);}
    float line(float x,float w){return 1.-smoothstep(w*.4,w,abs(fract(x+.5)-.5));}
    void main(){vec3 d=normalize(ray(s)),o=C;float up=0.;if(o.y>0.){float t=o.y/max(-d.y,.01);o+=d*t;o.y=-.001;up=1.;}
      float dep=-o.y;vec3 col=sea(dep-d.y*mix(2.6,4.6,up)+.3);col*=1.-up*.35;col=mix(col,B*.9,Q*.6);
      col*=.5+.72*smoothstep(-.8,1.,d.y);
      float r=texture2D(A,gl_FragCoord.xy/R).r;r*=r*mix(.30,1.,smoothstep(.3,3.4,dep));
      /* 光柱里一条一条的：平行的光都朝同一个消失点收，按绕着它的角度分明暗 */
      vec3 l=normalize(L),e1=normalize(cross(l,vec3(0.,0.,1.))),e2=cross(l,e1);vec2 az=normalize(vec2(dot(d,e1),dot(d,e2)));float st=texture2D(W,az*.55+vec2(N*.012,N*.009),1.).g*.6+texture2D(W,az*1.3-vec2(N*.016,0.),1.).g*.4;r*=.35+2.3*smoothstep(.36,.68,st);
      if(d.y>.02&&up<.5){float t=dep/d.y;vec2 p=o.xz+d.xz*t;
        vec2 u=vec2(p.x/Z.x*.5+.5,.5-p.y/Z.y*.5);vec4 h=texture2D(H,clamp(u,.01,.99));float in1=step(box(p,.1),0.);
        vec2 e=vec2(.012,0.);vec2 g=p*.3+vec2(N*.02,N*.013);float g0=texture2D(W,g,3.4).g;vec2 n=vec2(texture2D(W,g+e.xy,3.4).g-g0,texture2D(W,g+e.yx,3.4).g-g0)*3.4;
        vec2 w=n+(h.xy-.5)*vec2(1.,-1.)*.5*in1;p+=w*min(dep*.34+.04,.5);
        float b=box(p,.1),aa=.012+t*.006,m=smoothstep(aa,-aa,b);u=vec2(p.x/Z.x*.5+.5,.5-p.y/Z.y*.5);
        vec3 c=texture2D(Y,clamp(u,.02,.98),clamp(log2(t*.5),-1.,4.)).rgb;c=c*c;float far=smoothstep(.6,6.,t);
        c=mix(c*1.7+.05,vec3(1.15,1.12,.92),.16+.52*far);c*=1.+(h.a-.5)*1.6*in1;
        vec3 T=exp(-t*vec3(.13,.045,.045));
        float gl=exp(-max(b,0.)*(2.6-far));float ln=pow(texture2D(W,p*.13+w*.5+vec2(N*.01,0.),1.6).r,1.4);
        vec3 under=col*(.75+.4*g0)+T*vec3(.55,.9,.85)*(gl*.30+ln*.5*exp(-max(b,0.)*.75));
        col=mix(under,c*T*1.25,m);col=mix(col,sea(dep),.1);}
      else if(d.y<-.02){float t=(${DEEP}-dep)/-d.y;vec2 p=o.xz+d.xz*t;float k=exp(-t*.21);
        if(k>.01){vec2 g=p*.21;float lod=-.6;float a=texture2D(W,g,lod).b,b=texture2D(W,g+vec2(-.004,-.011),lod).b;float sh=.62+(a-b)*1.8+(a-.5)*.35;float f=texture2D(W,p*.9,lod).b;sh*=.93+.14*f;
          vec3 q=vec3(p.x,-${DEEP},p.y);vec2 z=p-L.xz*${DEEP};float li=shaft(q);float ca=texture2D(W,z*.33+vec2(N*.016,-N*.011)).r*.6+texture2D(W,z*.21-vec2(N*.012,N*.007)).r*.6;
          vec3 sand=vec3(.60,.57,.47)*sh*(vec3(.040,.080,.100)+B*.6*Q+vec3(.62,.86,.80)*li*(.25+ca*2.6)+vec3(.05,.09,.1)*ca*exp(-dot(z,z)*.05));
          /* 沙底下露出这套主题自己的地：星尘是亮沙，纸本是石板，末世是积水的柏油，城市是湿砖 */
          vec3 amb=mix(vec3(.040,.080,.100),LC*.17,.65)+B*.8;float near=exp(-t*.16),w=.012+t*.006,cov=M<.5?0.:.72+.28*smoothstep(.62,.38,texture2D(W,p*.13+.31,1.).g);
          if(M<.5){vec2 c=floor(p*30.),f=fract(p*30.)-.5;float g=hash(c);sand+=vec3(.8,.9,1.)*step(.955,g)*smoothstep(.36,.0,length(f-(g-.97)*9.))*(.25+.75*sin(g*900.+N*2.))*exp(-t*.42)*(.10+li)*Q;}
          else if(M<1.5){vec2 z2=vec2(p.x*.62+.12,p.y*.5+.2),f=fract(z2+.5)-.5;float cr=smoothstep(.05,0.,abs(f.x))*sign(f.x)+smoothstep(.05,0.,abs(f.y))*sign(f.y);float fib=texture2D(W,vec2(p.x*2.6,p.y*.5),-.5).b*.5+texture2D(W,p.yx*vec2(3.1,.7),-.5).g*.5;vec3 slab=vec3(.74,.62,.44)*(.72+.42*fib)*(1.-.42*cr)*(amb*2.+LC*li*(.2+ca*1.4));sand=mix(sand,slab,cov*Q);}
          else if(M>3.5){float g=texture2D(W,p*.24,.5).g,g2=texture2D(W,p*.24+vec2(.006,.02),.5).g;vec3 sn=vec3(.80,.86,.92)*(.75+(g-g2)*3.)*(amb*1.6+LC*li*(.25+ca*1.2));vec2 c=floor(p*26.),q0=fract(p*26.)-.5;sn+=step(.96,hash(c))*smoothstep(.4,0.,length(q0))*exp(-t*.5)*(.05+li*.4);sand=mix(sand,sn,smoothstep(.75,.3,g*.6+.2)*Q);}
          else if(M<2.5){vec2 c=floor(p*2.6),f=fract(p*2.6)-.5;float g=hash(c),e=fract(N*.8+g),q1=length(f-(vec2(g,fract(g*7.))-.5)*.4);float ring=exp(-pow((q1-e*.32)*(30.-t*2.),2.))*(1.-e)*near;vec3 tar=vec3(.30,.31,.32)*(.45+1.1*texture2D(W,p*1.6,-.5).b)*(amb*2.4+LC*li*(.2+ca*1.4))+LC*ring*(.16+li*.8);sand=mix(sand,tar,cov*Q);}
          else{vec2 c=vec2(p.x*1.1+.5*floor(p.y*1.5),p.y*1.5);float j=max(line(c.x,w),line(c.y,w*1.2));float str=texture2D(W,vec2(p.x*.35/(1.+t*.12),.4+p.y*.02),2.).g,s2=texture2D(W,vec2(p.x*.35/(1.+t*.12)+.5,.7),2.).g;vec3 br=vec3(.10,.13,.16)*(.6+.7*texture2D(W,p*.8,.5).g)*(amb*4.5+LC*li*(.6+ca*2.4))+(LC*smoothstep(.5,.8,str)+AC*smoothstep(.52,.8,s2))*.22*near;br*=1.-j*.75;sand=mix(sand,br,cov*Q);}
          /* 自己的影子：从远处迎上来，越近越实，着地那一下正好接在脚下 */
          float hh=max(0.,C.y+${DEEP}-${EYE});vec2 sp=p-C.xz-vec2(-.02,.42)-vec2(.5,1.)*hh*.62;float sf=.05+hh*.30;sp/=1.+hh*.16;
          float bd=length(vec2(sp.x/(.12+.09*smoothstep(.75,.45,sp.y)),max(abs(sp.y-.36)-.40,0.)/.10))-1.;float hd=length((sp-vec2(0.,1.02))/vec2(.125,.17))-1.;
          float sd=1.-smoothstep(-sf*2.4,sf*2.4,min(bd*.8,hd*.8));sand*=1.-.62*sd*exp(-hh*.42);
          col=mix(col,sand,k);}}
      vec3 rc=mix(vec3(.92,.85,.58),vec3(.36,.72,.80),smoothstep(0.,3.6,dep));rc=mix(rc,LC*.85,Q*.65);col+=r*rc*(1.-Q*.25);
      gl_FragColor=vec4(sqrt(max(col,0.))+(ign(gl_FragCoord.xy+G)-.5)/160.,1.);}`;

  /* 水面以上：封面隔着水 */
  const OVER = HEAD + `varying vec2 s;uniform vec2 R;uniform sampler2D H,X;uniform vec4 P;uniform float G,K,Q;
    void main(){vec3 d=ray(s);float t=C.y/max(-d.y,.001);vec2 p=C.xz+d.xz*t;vec2 u=vec2(p.x/Z.x*.5+.5,.5-p.y/Z.y*.5);
      float px=t/R.y;vec4 h=texture2D(H,clamp(u,.004,.996));vec2 n=(h.xy-.5)*vec2(1.,-1.);float hh=h.z-.5;
      float b=box(p,K),m=smoothstep(px*.75,-px*.75,b);if(m<=0.){gl_FragColor=vec4(0.,0.,0.,Q);return;}   /* 破开以后，票外面还是票夹的黑 */
      vec2 v=p-P.xy;float q=length(v);v/=max(q,.001);
      float wob=texture2D(W,p*.6+v*.05+N*.02,1.).g-.5;float e=q-P.z*(1.+wob*.7);
      float lip=exp(-e*e/(.0009+P.z*P.z*.03))*P.w,dent=P.w*exp(-max(e,0.)*7.);
      n+=v*(lip*.9-dent*.42);
      vec2 o=n*(.075+.10*dent);vec2 w=vec2(o.x/Z.x*.5,-o.y/Z.y*.5);
      vec3 c;c.r=texture2D(X,clamp(u+w*.94,.002,.998)).r;c.g=texture2D(X,clamp(u+w,.002,.998)).g;c.b=texture2D(X,clamp(u+w*1.07,.002,.998)).b;
      float wet=clamp(length(n)*5.+abs(hh)*2.,0.,1.);
      c*=1.+(h.a-.5)*1.5;c*=1.-dent*.35;
      float sp=dot(normalize(vec3(n*3.2,1.)),normalize(vec3(-.42,.62,.66)));c+=vec3(1.,.96,.86)*(pow(max(sp,0.),42.)*.55*wet+smoothstep(.02,.2,n.y-n.x*.6)*.10);
      c+=vec3(.9,1.,.96)*pow(lip,3.)*(.25+.75*smoothstep(-.2,.9,dot(v,normalize(vec2(-.5,.8)))))*.55;
      float has=step(.0005,P.z),th=P.z*.52+.012,k=clamp(1.+e/th,0.,1.),wall=smoothstep(0.,1.,k)*step(e,0.)*has;   /* 水壁：越往里越深越透 */
      float open=mix(1.,smoothstep(-px,px,e),has);
      vec3 ww=mix(vec3(.05,.24,.30),vec3(.42,.70,.66),k*k);float rl=texture2D(W,vec2(atan(v.y,v.x)*.32,e*1.1-N*.10),.5).r;ww+=vec3(.7,.9,.85)*(rl*.7*k+pow(k,10.)*.75*(.4+.6*smoothstep(-.6,.8,dot(v,vec2(.55,-.83)))));ww*=.55+.6*smoothstep(-.9,.9,dot(v,vec2(.55,-.83)));
      float lipin=smoothstep(.030,.0,abs(e-.006))*has;c=mix(c,vec3(.93,.99,.96),lipin*.55*(.35+.65*smoothstep(-.5,.9,dot(v,vec2(-.55,.83)))));
      c=mix(ww,c,open);open=max(open,wall*.94);
      float a=m*open;gl_FragColor=vec4(c*a,max(a,(1.-m)*Q));}`;

  /* 浮着的东西：每件一张四边形，在镜头前面转 */
  const TV = `attribute vec2 a;uniform vec3 O,T;uniform vec4 U;uniform vec2 E,J;uniform mat3 M;varying vec2 q;varying float z;
    void main(){q=a*.5*E;vec3 v=O+M*vec3(q*J,0.);z=v.z;vec2 p=vec2(v.x*T.x+v.y*T.y,-v.x*T.y+v.y*T.x);gl_Position=vec4(p.x*${2 * F}/T.z,p.y*${2 * F},0.,v.z);}`;
  const THING = `precision highp float;varying vec2 q;varying float z;uniform sampler2D D,W;uniform vec4 U;uniform vec3 S1,S2,S3;uniform vec4 K;uniform vec2 I;uniform float Y1;
    vec4 tx(vec2 p){p+=(vec2(texture2D(W,q*.16+K.x*.035,2.).g,texture2D(W,q.yx*.16-K.x*.03,2.).g)-.5)*.055;p.x+=sin(p.y*5.+K.x*1.7)*K.y*(.5-p.y);vec2 b=step(abs(p),vec2(.5));return texture2D(D,U.xy+(vec2(p.x,-p.y)+.5)*U.zw,K.w)*b.x*b.y;}
    void main(){vec4 c=vec4(0.);float r=K.z;
      if(r<.004)c=tx(q);else{for(int i=0;i<14;i++){float f=float(i)+.5;float g=f*2.39996;c+=tx(q+vec2(cos(g),sin(g))*sqrt(f/14.)*r*I.xy);}c/=14.;}
      float up=1.-tx(q+S3.xy*(.035+r)).a;vec3 k=c.rgb*c.rgb/max(c.a,.02);
      float ca=texture2D(W,q*.2+vec2(K.x*.03,-K.x*.02)+U.x,3.).r;
      vec3 l=S1*Y1*(.70+ca*.9)+S1*up*(.5+1.3*Y1);k=k*l+S1*up*c.a*.16;
      float f=exp(-z*.12);k=mix(S2*c.a,k,f)*1.;float n=smoothstep(.12,.42,z);
      gl_FragColor=vec4(sqrt(max(k/max(c.a,.02),0.))*c.a,c.a)*n*S3.z;}`;

  /* 气泡、灰、沙：一个缓冲区画完 */
  const DV = 'attribute vec4 a;attribute vec4 b;varying vec2 q;varying vec4 c;void main(){q=a.zw;c=b;gl_Position=vec4(a.xy,0.,1.);}';
  const DOTS = `precision highp float;varying vec2 q;varying vec4 c;uniform sampler2D W;uniform vec3 S1,S2;
    void main(){float r=length(q);if(r>1.)discard;
      if(c.w<.5){float a=(1.-r*r);a*=a*c.x;gl_FragColor=vec4(sqrt(S1+.02)*a,a*.35);}
      else if(c.w<1.5){float e=smoothstep(.72,.95,r)*smoothstep(1.,.95,r);float up=.5+.5*q.y;float hi=smoothstep(.26,.0,length(q-vec2(-.34,.42)))+.5*smoothstep(.2,.0,length(q-vec2(.36,-.5)));
        float a=clamp(e*(.12+.68*up)+hi*.8+.03,0.,1.)*c.x;vec3 k=sqrt(S1*1.6+.05);gl_FragColor=vec4(k*a,a*.75);}
      else{float n=texture2D(W,q*.16+c.yz,1.).g*.65+texture2D(W,q*.4+c.zy,1.).g*.35;float a=smoothstep(1.,0.,r+(.5-n)*1.3)*(1.-r*r);a*=c.x*(.3+n);vec3 k=S2*(.45+1.1*n+q.y*.35);gl_FragColor=vec4(sqrt(k)*a,a);}}`;

  /* 上屏：过水面那一下的糊，水里的晃，最后退潮。y 从上往下 0..1 */
  const POST = `precision highp float;varying vec2 s;uniform vec2 R;uniform sampler2D D,W;uniform float N,G;uniform vec4 K;uniform vec4 I;uniform float LN;
    float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
    void main(){vec2 u=gl_FragCoord.xy/R;float y=1.-u.y,al=1.;vec2 o=vec2(0.);
      vec2 g=vec2(texture2D(W,vec2(s.x*.5,s.y*.5+N*.05),2.).g,texture2D(W,vec2(s.y*.5+.4,s.x*.5-N*.045),2.).g)-.5;
      o+=g*K.y*.009+g*K.x*.16;float br=0.,dk=1.;
      if(K.z>-1.){float l=K.z+.013*sin(s.x*9.+N*3.1)+.007*sin(s.x*21.-N*4.3)+I.x*s.x*.14+(texture2D(W,vec2(s.x*.22,N*.04),1.).g-.5)*.05;l-=K.w*.10*smoothstep(.42,.72,texture2D(W,vec2(s.x*.42+.2,.37),4.5).g);float e=y-l;   /* 挂着的水退得慢，拖成几道 */
        o.y+=exp(-max(e,0.)*22.)*.09*step(0.,e);
        al=smoothstep(-.0016,.0016,e);
        /* 水有厚度：边上一道鼓起来的水唇，上缘亮、里面先暗后透 */
        float lp=smoothstep(.030,.0,abs(e-.016));br=(exp(-pow((e-.0035)*260.,2.))*.85+exp(-pow((e-.024)*150.,2.))*.22)*(.35+.9*texture2D(W,vec2(s.x*.8+N*.05,.2),1.).g);dk=1.-.45*lp;}
      if(LN>-1.){float l=LN+.05*sin(s.x*5.+1.)+.03*sin(s.x*11.+N*9.),e=y-l;float b=exp(-e*e*260.);o+=vec2(.05*sin(s.x*9.),-.16)*b*sign(e);br+=exp(-pow(e*62.,2.))*.75+b*.16;dk*=1.-.35*exp(-pow((e-.045)*24.,2.));}
      vec4 c;if(K.x>.01){c=vec4(0.);float j=ign(gl_FragCoord.xy+G)*6.283;for(int i=0;i<16;i++){float f=float(i)+.5,a=f*2.39996+j;c+=texture2D(D,u+o+vec2(cos(a)*R.y/R.x,sin(a))*sqrt(f/16.)*K.x*.028);}c/=16.;}else c=texture2D(D,u+o);
      c.rgb*=dk*(1.-I.y*dot(s,s)*1.5);c*=al;c.rgb+=vec3(.70,.86,.90)*br;c.a=clamp(c.a+br*.8,0.,1.);
      gl_FragColor=vec4(c.rgb+(ign(gl_FragCoord.xy*1.3+G)-.5)/220.*c.a,c.a);}`;

  const img = n => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = DIR + n; });
  const lin = v => v * v;

  /* 镜头：t 秒 → 位置、俯仰、滚转 */
  function path(t, st, P, o) {
    if (t < IN) { const a = clamp(t / IN, 0, 1), k = .05 * E.io(clamp(a / .75, 0, 1)) + .95 * Math.pow(clamp((a - .52) / .48, 0, 1), 2.3), g = Math.pow(a, 2.2); o.y = st.y * (1 - k) + .0005; o.x = mix(st.x, P.x, g); o.z = mix(st.z, P.z, g); o.p = -Math.PI / 2; o.r = 0; return o; }
    const s = clamp((t - IN) / (FOOT - IN), 0, 1), q = 1 - Math.pow(1 - s, 1.75), k = E.io(s); o.y = -.02 - (DEEP - EYE - .02) * q; o.x = mix(P.x, 1.35, k); o.z = mix(P.z, -.55, k);
    const tum = E.io(clamp((t - IN + .07) / .33, 0, 1)), lev = E.io(clamp((t - 2.12) / (FOOT - 2.12), 0, 1)); o.p = (mix(mix(-90, 74, tum), -7, lev) - 17 * Math.sin(Math.PI * clamp((t - 2.95) / .95, 0, 1))) * Math.PI / 180; o.r = .34 * Math.sin(Math.PI * clamp((t - IN) / 1.25, 0, 1)) * (1 - lev) - .05 * Math.sin(Math.PI * clamp((t - 2) / 1.3, 0, 1));
    if (t > FOOT) { const e = t - FOOT; o.y -= .05 * Math.exp(-e * 5) * Math.sin(e * 11); } return o;
  }

  /* 重活：取图、开画布、编着色器、传贴图。票夹一打开就做（prep），点下去只剩贴封面 */
  let kit = null;
  const free = g => { if (!g || !g.gl) return; const q = g.gl.getExtension('WEBGL_lose_context'); q && q.loseContext(); g.cv.width = g.cv.height = 1; g.cv.remove(); g.gl = null; };
  const size = () => { const dp = Math.min(2, window.devicePixelRatio || 1); return [dp, Math.round(ph().offsetWidth * dp), Math.round(ph().offsetHeight * dp)]; };
  function prep() { const [dp, w, hh] = size(); if (kit && (kit.w !== w || kit.h !== hh || (kit.g && !kit.g.gl))) { const old = kit; kit = null; old.p.then(free); } if (!kit) { const k = kit = {w, h: hh, g: null}; k.p = make(dp, w, hh).then(g => k.g = g); } return kit.p; }
  async function make(dp, RW, RH) {
    const cv = h('canvas', {class: 'drb', width: RW, height: RH, 'aria-hidden': 'true'}), gl = cv.getContext('webgl', {alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'high-performance'}); if (!gl) return {cv, gl};
    const [parts, water, under] = await Promise.all(['parts.webp', 'water.webp', 'under.jpg'].map(img)), rest = () => new Promise(r => setTimeout(r, 0));
    const prog = (v, f) => { const p = gl.createProgram(); [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]].forEach(([t, s]) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) console.error('dream-b ' + gl.getShaderInfoLog(x)); gl.attachShader(p, x); }); gl.bindAttribLocation(p, 0, 'a'); gl.bindAttribLocation(p, 1, 'b'); gl.linkProgram(p); const u = {}; for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i--;) { const n = gl.getActiveUniform(p, i).name; u[n] = gl.getUniformLocation(p, n); } return {p, u}; };
    const pr = {}; for (const [n, v, f] of [['rays', QUAD, RAYS], ['under', QUAD, UNDER], ['over', QUAD, OVER], ['thing', TV, THING], ['dots', DV, DOTS], ['post', QUAD, POST]]) { pr[n] = prog(v, f); await rest(); }
    const tex = (unit, src, o = {}) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, !!o.pre); if (src) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, o.w, o.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, o.data || null); const wr = o.rep ? gl.REPEAT : gl.CLAMP_TO_EDGE; gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wr); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wr); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, o.mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); if (o.mip) gl.generateMipmap(gl.TEXTURE_2D); return t; };
    /* 贴图位：0 水 1 波 2 封面 3 从水下看的那张画 4 东西 5 光柱 6 整屏 */
    const blank = h('canvas', {width: 4, height: 4}), px = new Uint8Array(GW * GH * 4).fill(128); tex(0, water || blank, {rep: 1, mip: 1}); const wt = tex(1, null, {w: GW, h: GH, data: px}); tex(3, under || blank, {mip: 1}); tex(4, parts || blank, {pre: 1, mip: 1}); await rest();
    const fbo = (unit, a, b) => { const t = tex(unit, null, {w: a, h: b}), f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return {f, w: a, h: b}; }, lo = fbo(5, Math.ceil(RW / 3), Math.ceil(RH / 3)), hi = fbo(6, RW, RH);
    return {cv, gl, dp, RW, RH, pr, tex, px, wt, lo, hi};
  }

  async function build(root, T, c, w) {
    /* 还没备好就点了：票先在手指下面轻轻起伏，不让画面停住 */
    prep(); const k0 = kit, wait = k0.g ? null : w.card.animate([{transform: 'scale(1)'}, {transform: 'scale(.982)'}], {duration: 420, direction: 'alternate', iterations: Infinity, easing: 'ease-in-out'}), kt = await k0.p; if (kit === k0) kit = null; wait && wait.cancel();
    if (!kt.gl) return MORPH.build(root, T, c, w);
    const {cv, gl, dp, RW, RH, pr, tex, px, wt, lo, hi} = kt, k = c.hand.ticket, face = await MORPH.face(T, k.w, k.h, Math.max(2, dp), false, w); tex(2, face);
    if (!/dream\/cover/.test(T.cover || '')) { const q = h('canvas', {width: 256, height: 512}); q.getContext('2d').drawImage(face, 0, 0, 256, 512); tex(3, q, {mip: 1}); }
    const vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const cs = h('canvas', {width: 1, height: 1}).getContext('2d'); cs.fillStyle = (getComputedStyle(root).getPropertyValue('--bg') || '').trim() || '#0a0a0c'; cs.fillRect(0, 0, 1, 1); const bg = [...cs.getImageData(0, 0, 1, 1).data].slice(0, 3).map(v => lin(v / 255)), lum = Math.max(...bg), BG = bg.map(v => v * Math.min(1, .05 / Math.max(lum, .001))), LK = T.look === 'survival' && MORPH.wx() === 'snow' ? [4, [.74, .82, .92]] : LOOK[T.look] || LOOK.stardust;
    cs.fillStyle = (getComputedStyle(root).getPropertyValue('--acc') || '').trim() || '#fff'; cs.fillRect(0, 0, 1, 1); const ACC = [...cs.getImageData(0, 0, 1, 1).data].slice(0, 3).map(v => lin(v / 255));

    /* 高度场 */
    let A = new Float32Array(GW * GH), O = new Float32Array(GW * GH), acc = 0; const HZ = k.h / k.w / 2, asp = c.W / c.H;
    const poke = (x, z, amp, r) => { const gx = (x + .5) * GW, gy = (.5 - z / HZ * .5) * GH, q = Math.ceil(r * 2.6); for (let j = Math.max(0, gy - q | 0); j < Math.min(GH, gy + q); j++) for (let i = Math.max(0, gx - q | 0); i < Math.min(GW, gx + q); i++) { const d = ((i - gx) ** 2 + (j - gy) ** 2) / (r * r); A[j * GW + i] += amp * (1 - d) * Math.exp(-d); } };
    const step = () => { for (let j = 0; j < GH; j++) { const u = j ? -GW : 0, d = j < GH - 1 ? GW : 0; for (let i = 0; i < GW; i++) { const n = j * GW + i, a = A[n], l = A[i ? n - 1 : n] + A[i < GW - 1 ? n + 1 : n] + A[n + u] + A[n + d] - 4 * a; O[n] = a + (a - O[n]) * .9935 + l * .27; } } const t = A; A = O; O = t; };
    const by = v => v < 0 ? 0 : v > 255 ? 255 : v, wave = () => { for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) { const n = j * GW + i, a = A[n], l = A[i ? n - 1 : n], r = A[i < GW - 1 ? n + 1 : n], u = A[j ? n - GW : n], d = A[j < GH - 1 ? n + GW : n], m = n * 4; px[m] = by(128 + (l - r) * 300); px[m + 1] = by(128 + (u - d) * 300); px[m + 2] = by(128 + a * 100); px[m + 3] = by(128 - (l + r + u + d - 4 * a) * 420); } gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, wt); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, GW, GH, gl.RGBA, gl.UNSIGNED_BYTE, px); };

    /* 镜头起点：正好让水面上的票和票夹里那张重合 */
    const snap = v => Math.round(v * dp) / dp, st = {y: F * c.H / k.w, x: -(snap(k.x) + k.w / 2 - c.W / 2) / k.w, z: (snap(k.y) + k.h / 2 - c.H / 2) / k.w}, P = {x: .04, z: .1}, cam = {}, sway = {x: 0, y: 0, r: 0}, R = rng(101), tmp = {};
    const basis = o => { o.sp = Math.sin(o.p); o.cp = Math.cos(o.p); return o; };
    const view = (o, x, y, z, v) => { x -= o.x; y -= o.y; z -= o.z; v[0] = x; v[1] = y * o.cp - z * o.sp; v[2] = y * o.sp + z * o.cp; return v; };
    /* 东西按「第几秒在屏幕哪里、多远」摆，再倒推它在水里的位置；drag：被人带着一起沉多少（1 就是跟着走） */
    const put = (n, t, sx, sy, z, size, rot, spin, drag, flap = 0) => { const o = basis(path(t, st, P, {})), vx = sx * asp / F * z, vy = sy / F * z, q = PART[n]; return {n, t, x: o.x + vx, y: o.y + vy * o.cp + z * o.sp, z: o.z - vy * o.sp + z * o.cp, w: size * q[2] / q[3] * (n === 'bar' ? .8 : 1), h: size, rot, spin, drag, flap, ph: R() * 6, ox: 0, oy: 0, vx: 0, vy: 0, cy: o.y, cx: o.x, cz: o.z}; };
    /* 只有三样。木条：破口里先看见它在底下，翻身时贴着镜头过去，是一道大黑影；毛巾：中间，舒展着往上；猫：很小，背着亮口，回头看你一眼 */
    const at = (n, x, y, z, size, rot, spin, sh, flap = 0) => ({n, t: 1.6, x, y, z, w: size * PART[n][2] / PART[n][3], h: size, rot, spin, drag: 0, flap, sh, ph: R() * 6, ox: 0, oy: 0, vx: 0, vy: 0, cy: 0, cx: 0, cz: 0, fix: 1});
    const things = [Object.assign(at('bar', P.x - .05, -1.25, P.z - .02, 1.5, [.25, .3, .75], [.1, .1, .5], .55), {lead: 1, dx: -1.15}), Object.assign(put('bar', 1.80, .20, .04, .44, 1.25, [.4, .2, .42], [.3, .1, .55], .30), {sh: .10, dx: .75}), Object.assign(put('tow', 2.34, .17, -.17, 1.9, .86, [.15, .3, -.62], [.06, .22, .30], .70, .13), {sh: .85}), at('cat', .02, -1.05, -.05, .66, [0, .1, .30], [.02, .02, -.06], .22, .012)]; if (!/dream\/cover/.test(T.cover || '')) things.length = 0;

    /* 气泡、浮尘、沙：都预先分好，每帧只改数 */
    const NB = 120, NM = 64, NS = 46, ND = NB + NM + NS, db = new Float32Array(ND * 6 * 8), dbuf = gl.createBuffer(), seq = [0, 1, 2, 2, 1, 3]; gl.bindBuffer(gl.ARRAY_BUFFER, dbuf); gl.bufferData(gl.ARRAY_BUFFER, db.byteLength, gl.DYNAMIC_DRAW);
    const bub = Array.from({length: NB}, () => ({on: 0, x: 0, y: 0, z: 0, r: 0, ph: R() * 6, v: 0, a: 0, vx: 0, vz: 0})), mote = Array.from({length: NM}, () => ({x: (R() - .5) * 5, y: R() * 5, z: (R() - .5) * 5, r: .003 + .006 * R() * R(), a: .3 + .5 * R()})), sand = Array.from({length: NS}, (_, i) => ({a: R() * 6.283, v: .1 + .75 * R() * R(), u: .02 + .26 * R() * R(), r: .05 + R() * .10, s: R(), t: R(), d: R()})); let bi = 0, qn = 0;
    const bubble = (x, y, z, r, v) => { const b = bub[bi++ % NB]; b.on = 1; b.x = x; b.y = y; b.z = z; b.r = r; b.v = v; b.a = 1; b.vx = (R() - .5) * .5; b.vz = (R() - .5) * .5; };
    const quad = (sx, sy, rx, ry, a, p1, p2, kind) => { const ro = cam.cr, so = cam.sr, X = (sx * ro + sy * so) * 2 / asp, Y = (-sx * so + sy * ro) * 2; let m = qn++ * 48; for (let i = 0; i < 6; i++) { const q = seq[i], a0 = (q & 1) * 2 - 1, b0 = (q >> 1) * 2 - 1; db[m++] = X + a0 * rx * 2 / asp; db[m++] = Y + b0 * ry * 2; db[m++] = a0; db[m++] = b0; db[m++] = a; db[m++] = p1; db[m++] = p2; db[m++] = kind; } };

    const bind = (p, z) => { gl.useProgram(p.p); const u = p.u, s = (n, i) => u[n] && gl.uniform1i(u[n], i); s('W', 0); s('H', 1); s('X', 2); s('Y', 3); s('A', 5); s('D', z || 4); if (u.C) { gl.uniform3f(u.C, cam.x, cam.y, cam.z); gl.uniform4f(u.V, cam.sp, cam.cp, cam.cr, cam.sr); gl.uniform2f(u.Z, .5, HZ); } u.N && gl.uniform1f(u.N, sec); u.R && gl.uniform2f(u.R, RW, RH); u.G && gl.uniform1f(u.G, (fr % 16) * 5.588); return u; };
    const full = () => { gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.enableVertexAttribArray(0); gl.disableVertexAttribArray(1); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); };
    const dots = () => { gl.bindBuffer(gl.ARRAY_BUFFER, dbuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, db); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 32, 0); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 32, 16); gl.drawArrays(gl.TRIANGLES, 0, qn * 6); gl.disableVertexAttribArray(1); };
    const m3 = new Float32Array(9), v3 = [0, 0, 0], sea = d => { const S0 = [[.40, .36, .22], [.075, .33, .32], [.018, .125, .235], [.006, .026, .058]], D0 = [-.4, 1.6, 6, 10.4]; const i = d < 1.6 ? 0 : d < 6 ? 1 : 2, q = clamp((d - D0[i]) / (D0[i + 1] - D0[i]), 0, 1); return S0[i].map((v, j) => mix(v, S0[i + 1][j], q)); };

    root.append(cv);
    /* 发生过的事只发生一次，不管快进到哪儿 */
    const did = {}, once = (n, ok, f) => { if (ok && !rev && !did[n]) { did[n] = 1; f(); } }; let n0 = null, ln = null, sec = 0, fr = 0, footN = 0, inN = 0, landN = 0, shakeN = 0, pulse = 0, was = false, gone = false, rev = false, lu = 0; const around = w.around; w.around = () => {};

    function frame(u, n) {
      if (gone) return; if (n0 == null) { n0 = ln = n; w.card.style.visibility = 'hidden'; } const dt = Math.min(.05, Math.max(0, (n - ln) / 1000)), t = u * S, tc = c.touch, ease = 1 - Math.exp(-dt * 7); ln = n; sec += dt; fr++;
      around(seg(u, .02, .19, E.io));
      /* 往回放：时间倒着走，被手推开的、溅起来的都收回原处，水面抚平 */
      rev = u < lu - 1e-6; lu = u; const dir = rev ? -3 : 1; if (rev) { for (const o of things) { o.vx = o.vy = 0; o.ox *= 1 - ease; o.oy *= 1 - ease; } if (!did.out && t < IN) { did.out = 1; poke(P.x, P.z, -.9, 7); c.vib(10); } if (t < .6) for (let i = 0; i < A.length; i++) { A[i] *= .82; O[i] *= .82; } }
      /* 手指：在水面上是按下去的那个点；在水里是一股推力 */
      sway.x += (clamp(tc.tx, -1, 1) - sway.x) * ease * .6; sway.y += (clamp(tc.ty, -1, 1) - sway.y) * ease * .6; sway.r += ((tc.down ? clamp(tc.vx / 1500, -.2, .2) : 0) - sway.r) * ease * .5;
      const fx = (tc.x / c.W - .5) * asp, fy = .5 - tc.y / c.H; basis(path(t, st, P, cam)); const above = t < IN;
      if (above) { if (tc.down && !rev) { const x = cam.x + fx / F * cam.y, z = cam.z + fy / F * cam.y; if (Math.abs(x) < .5 && Math.abs(z) < HZ) { if (t < IN - .2) { P.x += (clamp(x, -.36, .36) - P.x) * ease; P.z += (clamp(z, -HZ + .16, HZ - .16) - P.z) * ease; } if (!was || sec - pulse > .34) { poke(x, z, -.42, 4.6); pulse = sec; c.vib(was ? 5 : 9); } else poke(x, z, -.022 - Math.min(.05, Math.hypot(tc.vx, tc.vy) / 14000), 3.6); } }
        once('d1', t > .1, () => { if (!tc.down) poke(P.x, P.z, -.55, 4.2); }); once('d2', t > .56, () => { poke(P.x, P.z, -.7, 5); c.vib(8); }); once('d3', t > .94, () => poke(P.x, P.z, -1.1, 7)); }
      else { cam.x += sway.x * .22 * seg(t, IN, IN + .5, E.io); cam.p += sway.y * .05 * seg(t, IN + .6, IN + 1, E.io); cam.r += sway.x * .05 + sway.r; if (Math.floor(sec / .5) !== Math.floor((sec - dt) / .5)) poke((R() - .5) * .8, (R() - .5) * HZ * 1.6, -.35, 6); }
      was = tc.down; basis(cam); cam.cr = Math.cos(cam.r); cam.sr = Math.sin(cam.r); acc = Math.min(.05, acc + dt); while (acc > 1 / 240) { step(); acc -= 1 / 240; } if (t < FOOT - .2) wave();
      once('in', t >= IN - .03, () => c.vib([16, 40, 9])); once('rise', t >= .98, () => { inN = sec; for (let i = 0; i < 56; i++) { const a = R() * 6.283, q = .05 + R() * .5, s = .008 + .034 * Math.pow(R(), 3); bubble(P.x + Math.cos(a) * q, -.25 - R() * 2.3, P.z + Math.sin(a) * q, s, .5 + s * 14); } });
      /* 翻身那一下：自己带下来的气从眼前往上跑，一串一串，不是撒一把 */
      once('gulp', t >= IN + .05, () => { for (let g = 0; g < 5; g++) { const z = .5 + g * .32, vx = (R() - .5) * asp / F * z * .8, vy = -(.1 + R() * .35) / F * z, q = basis(path(IN + .28, st, P, tmp)); for (let i = 0; i < 9; i++) bubble(q.x + vx + (R() - .5) * .16 * z, q.y + vy * q.cp + z * q.sp - .05 * i, q.z - vy * q.sp + z * q.cp + (R() - .5) * .16 * z, .004 + .03 * Math.pow(R(), 3), .5 + R() * .5); } });
      once('foot', t >= FOOT, () => { footN = sec; c.vib([10, 34, 24]); });
      once('land', u >= LAND, () => { landN = sec; });
      if (!above && !rev && tc.down && t < FOOT && fr % 5 === 0) { const z = 1 + R() * .5, vx = fx / F * z, vy = fy / F * z; bubble(cam.x + vx, cam.y + vy * cam.cp + z * cam.sp, cam.z - vy * cam.sp + z * cam.cp, .006 + R() * .012, .5); }

      const dep = -cam.y, calm = seg(t, 2.7, FOOT, E.io), hole = seg(t, .98, IN, x => x * x) * .34, dent = seg(t, .72, 1.12, E.io), wet = t > .98;
      gl.disable(gl.BLEND);
      if (wet) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, lo.f); gl.viewport(0, 0, lo.w, lo.h); bind(pr.rays); full();
        gl.bindFramebuffer(gl.FRAMEBUFFER, hi.f); gl.viewport(0, 0, RW, RH); let x = bind(pr.under); gl.uniform3f(x.B, BG[0], BG[1], BG[2]); gl.uniform1f(x.Q, calm); gl.uniform1f(x.M, LK[0]); gl.uniform3f(x.LC, ...LK[1]); gl.uniform3f(x.AC, ...ACC); full();
        gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        const s0 = sea(dep - .4), l0 = (s0[0] + s0[1] + s0[2]) / 3, li = s0.map((v, i) => mix(v * 2.3, l0 * [2.6, 2.35, 1.9][i], .6) * 1.7 + [.42, .40, .32][i] * Math.exp(-Math.max(0, dep) * .13)), fog = s0.map((v, i) => mix(v, BG[i], calm * .6));
        {
          /* 远的先画。还在水面上的时候，破口里只看得见底下那根木条 */
          const ord = things; for (const o of ord) { const e = t - o.t, y = o.y + (cam.y - o.cy) * o.drag + (o.fix ? .10 : .1) * e + .025 * Math.sin(sec * 1.1 + o.ph); view(cam, o.x + (o.dx || 0) * Math.max(0, t - IN) + (o.fix ? 0 : (cam.x - o.cx) * .8) + .03 * Math.sin(sec * .8 + o.ph * 2), y, o.z + (o.fix ? 0 : (cam.z - o.cz) * .5), v3); o.v0 = v3[0]; o.v1 = v3[1]; o.v2 = v3[2]; }
          ord.sort((a, b) => b.v2 - a.v2); x = bind(pr.thing); gl.uniform3f(x.S1, li[0], li[1], li[2]); gl.uniform3f(x.S2, fog[0], fog[1], fog[2]); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.uniform3f(x.T, cam.cr, cam.sr, asp);
          for (const o of ord) { if (o.v2 < .1 || o.v2 > 11 || above && !o.lead) continue; const e = t - o.t;
            /* 手指经过就被推开，松了慢慢漂回来 */
            if (tc.down && !rev) { const dx = o.v0 / o.v2 * F - fx, dy = o.v1 / o.v2 * F - fy, d = Math.exp(-(dx * dx + dy * dy) * 34) * dt; o.vx += (tc.vx / c.H * 9 + dx * 14) * d * o.v2; o.vy += (-tc.vy / c.H * 9 + dy * 14) * d * o.v2; } o.vx *= Math.exp(-dt * 1.7); o.vy *= Math.exp(-dt * 1.7); o.ox += o.vx * dt; o.oy += o.vy * dt;
            const turn = e, a = o.rot[0] + o.spin[0] * turn + .12 * Math.sin(sec * .9 + o.ph), b = o.rot[1] + o.spin[1] * turn, g = o.rot[2] + o.spin[2] * turn + .05 * Math.sin(sec * .7 + o.ph) + (o.ox - o.oy) * .8, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), cg = Math.cos(g), sg = Math.sin(g);
            m3[0] = cb * cg; m3[1] = ca * sg + sa * sb * cg; m3[2] = sa * sg - ca * sb * cg; m3[3] = -cb * sg; m3[4] = ca * cg - sa * sb * sg; m3[5] = sa * cg + ca * sb * sg; m3[6] = sb; m3[7] = -sa * cb; m3[8] = ca * cb;
            const nm = o.n === 'cat' && t > 1.98 && t < 2.86 ? 'cat2' : o.n, q = PART[nm], z = o.v2, blur = Math.min(.16, Math.max(0, 1 / z - .62) * .07 + Math.max(0, z - 1) * .0016), hp = o.h, lx = -.25 * cg + .97 * sg, ly = .25 * sg + .97 * cg;
            gl.uniform3f(x.O, o.v0 + o.ox, o.v1 + o.oy, z); gl.uniformMatrix3fv(x.M, false, m3); gl.uniform2f(x.J, o.w, o.h); gl.uniform2f(x.E, o.n === 'bar' ? 2.6 : 1.36, 1.36); gl.uniform4f(x.U, q[0] / 1024, q[1] / 1024, q[2] / 1024, q[3] / 1024); gl.uniform1f(x.Y1, nm === 'cat2' ? .42 : o.sh); gl.uniform4f(x.K, sec + o.ph, o.flap, blur, blur > .004 ? clamp(Math.log2(blur * 330) + 1, 0, 6) : -.3); gl.uniform2f(x.I, Math.min(4, hp / o.w) * (o.n === 'bar' ? .45 : 1), o.n === 'bar' ? .1 : 1); gl.uniform3f(x.S3, lx, ly * (o.n === 'bar' ? .1 : 1), (o.lead ? 1 : seg(t, IN, IN + .2))); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
        }
        /* 气泡往上，浮尘跟着水 */
        qn = 0; {
          if (!above) for (const o of mote) { const wr = (v, c0, s) => c0 - s / 2 + ((v - c0 + s / 2) % s + s) % s; view(cam, wr(o.x + .03 * sec, cam.x, 5), wr(o.y + .05 * sec, cam.y, 5), wr(o.z, cam.z, 5), v3); if (v3[2] < .18) continue; const z = v3[2], bl = Math.max(0, 1 / z - .8) * .006, r = o.r / z * F + bl; quad(v3[0] / z * F, v3[1] / z * F, r, r, o.a * Math.min(1, z * 2) * Math.pow(o.r / z * F / r, 1.2) * Math.exp(-z * .3), 0, 0, 0); }
          for (const b of bub) { if (!b.on) continue; b.y += b.v * dt * dir; b.x += (b.vx * Math.exp(-(sec - inN) * 2) + Math.sin(sec * 5 + b.ph) * .06) * dt * dir; b.z += b.vz * Math.exp(-(sec - inN) * 2) * dt * dir; if (b.y > -.02) { if (!rev) b.on = 0; continue; } view(cam, b.x, b.y, b.z, v3); const z = v3[2]; if (z < .1) continue; const r = b.r / z * F, sq = 1 + .16 * Math.sin(sec * 11 + b.ph); quad(v3[0] / z * F, v3[1] / z * F, r * sq, r / sq, Math.min(1, (z - .1) * 5) * Math.exp(-z * .22) * .9, 0, 0, 1); }
        }
        const ft = did.foot && t >= FOOT ? sec - footN : -1; if (ft >= 0) for (const g of sand) { const q = 1 - Math.exp(-ft * 2.6), rr = .12 + g.v * q, x0 = cam.x + Math.cos(g.a) * rr, z0 = cam.z + 1.15 + Math.sin(g.a) * rr * .8, y0 = -DEEP + .03 + g.u * (1 - Math.exp(-ft * 3.4)) - .05 * ft * ft; view(cam, x0, y0, z0, v3); const z = v3[2]; if (z < .2) continue; const r = (g.r * (.5 + 1.7 * q)) / z * F; quad(v3[0] / z * F, v3[1] / z * F, r * 1.5, r, .40 * Math.min(1, ft * 9) * Math.exp(-ft * 1.05) * Math.min(1, z * 1.6), g.s, g.t + ft * .012, 2); }
        if (qn) { x = bind(pr.dots); gl.uniform3f(x.S1, li[0] * 1.5, li[1] * 1.5, li[2] * 1.5); gl.uniform3f(x.S2, .045 + LK[1][0] * .035 + BG[0] * .8, .060 + LK[1][1] * .035 + BG[1] * .8, .065 + LK[1][2] * .035 + BG[2] * .8); dots(); }
      } else { gl.bindFramebuffer(gl.FRAMEBUFFER, hi.f); gl.viewport(0, 0, RW, RH); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }
      if (above) {
        gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); const x = bind(pr.over); gl.uniform4f(x.P, P.x, P.z, hole, dent); gl.uniform1f(x.K, k.r / k.w); gl.uniform1f(x.Q, wet ? 1 : 0); full();
      }
      gl.disable(gl.BLEND); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, RW, RH);
      const x = bind(pr.post, 6), e = t - IN, soft = e < -.1 ? 0 : e < .05 ? seg(e, -.1, .05) : Math.exp(-(e - .05) * 15), td = u < LAND ? 0 : clamp(Math.max((sec - landN) / 1.54, seg(u, LAND + .1, 1)), 0, 1);
      gl.uniform4f(x.K, soft > .015 ? soft : 0, above ? 0 : 1 - .3 * calm, u >= LAND ? -.03 + 1.15 * (.5 - .5 * Math.cos(Math.PI * Math.pow(td, .70))) : -2, Math.sin(Math.PI * td)); gl.uniform1f(x.LN, t > IN - .05 && t < IN + .20 ? 1.15 - 1.35 * seg(t, IN - .05, IN + .20) : -2); gl.uniform4f(x.I, .4 * Math.sin(sec * 2.1) * (1 - td) + sway.x * .8, above ? 0 : .55, 0, 0); full();
      once('shake', td > .60, () => { shakeN = sec; c.vib([6, 30, 6, 30, 6]); });
      const sk = did.shake ? sec - shakeN : 9; if (sk < .75) { qn = 0; const cr = cam.cr, sr = cam.sr; cam.cr = 1; cam.sr = 0; for (const g of sand) { if (g.s > .62) continue; const a = Math.PI * (.04 + .92 * g.t), v = .22 + .34 * g.d, x0 = (-.045 + Math.cos(a) * (.10 + v * sk)) , y0 = .10 + Math.sin(a) * (.07 + v * .8 * sk) - .95 * sk * sk, rr = .003 + .006 * g.u * 4; quad(x0, y0, rr * (1 - sk * .5), rr * (1.15 - sk * .5), 1, 0, 0, 1); } gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); const q = bind(pr.dots); gl.uniform3f(q.S1, .55, .62, .66); dots(); cam.cr = cr; cam.sr = sr; gl.disable(gl.BLEND); }
      if (u >= 1) { gone = true; free(kt); }
    }
    /* 六个着色器先各画一次，免得水面破开那一下才去编译，卡住 */
    basis(path(0, st, P, cam)); cam.cr = 1; cam.sr = 0; gl.viewport(0, 0, 1, 1); Object.values(pr).forEach(p => { gl.bindFramebuffer(gl.FRAMEBUFFER, p === pr.post || p === pr.over ? lo.f : hi.f); bind(p, p === pr.post ? 6 : 4); full(); });
    /* 中途走掉（返回、换屏）也放干净 */
    const eye = setInterval(() => { if (!gone && !cv.isConnected) gone = true, free(kt); if (gone) clearInterval(eye); }, 400);
    return {frame, wait() {}};
  }
  return {ms: MS, land: LAND, hold: .5, prep, build};
})();
