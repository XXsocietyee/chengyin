/* 护照底下那张桌面会动。【book-scene】拿现在那张桌面当底图（只画一次），每帧在同一遍着色器里推它、照它，不另开画布、不加图。
   只认三件事：pass.land 落到桌上、home.shut 封面盖到底、home.breath 压出那口气；再加一个一直走的钟。减弱动态：钟不走、什么都不推，就是原来那张。
   BOOK_BG.desk(look, 桌面着色器) → 接好线的桌面着色器；BOOK_BG.uni({...}) → 每帧给它的数 */
const BOOK_BG = (() => {
  const HEAD = `
  uniform vec4 uBg;/* 落下以后几秒、盖到底以后几秒（没到是 -1）、钟、活不活 */uniform vec4 uBr;/* 屏宽、屏高、那口气走到哪、标题在哪一行 */uniform vec4 uFa;/* 书在半空：x、y、转了多少、离桌多高 */uniform vec4 uMp0;/* 地图那一屏：中心 x、放大、熄到哪、在不在 */uniform sampler2D uPl;
  float bh(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*7.13+p.y);}
  float bn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(bh(i),bh(i+vec2(1.,0.)),f.x),mix(bh(i+vec2(0.,1.)),bh(i+1.),f.x),f.y);}
  /* 离合着的那本多远、往哪边是外面 */
  vec3 away(vec2 p){float r=uB.w+uB.z;vec2 b=vec2(uB.x+uB.z,(uB.y+uB.z)*.5)-r,c=p-vec2(0.,(uB.y+uB.z)*.5),o=c-clamp(c,-b,b);float l=length(o);return vec3(l-r,o/max(l,1e-3));}
  /* 半空那本投下来的影子：越高越大、越淡、越偏；落到底就换成原来那一片 */
  float bgk(vec2 p,float k){if(uFa.w<=0.)return k;float z=uFa.w,h=uB.y+uB.z,c=cos(uFa.z),s=sin(uFa.z);vec2 q=p-uFa.xy-vec2(.723,.975)*z-vec2(0.,h*.5);q=vec2(c*q.x+s*q.y,-s*q.x+c*q.y);float r=9.+z*.13,m=.88/(1.+z*.0016)*span(q.x,uB.x+uB.z,r)*span(q.y,h*.5,r);return mix(m,max(k,m),smoothstep(12.,0.,z));}
  /* 被压出去的细东西：从书边往外飞、被空气拖慢、落下来躺住。每层一圈，每格一粒。返回亮度 */
  float specks(vec2 p,float t,float n,float reach,float up,float sz){float s=0.;vec2 c=p-vec2(0.,(uB.y+uB.z)*.5),b=vec2(uB.x+uB.z,(uB.y+uB.z)*.5);for(int j=0;j<6;j++){float J=float(j),v=.45+.13*J,air=min(t,1.5*up*v),z=max(0.,150.*up*v*air-100.*air*air);vec2 q=c+vec2(0.,z*.42);float R=length(q),far=reach*v*(1.-exp(-t*3.4));vec2 u=abs(q)/max(R,1e-3);if(R-min(b.x/max(u.x,1e-3),b.y/max(u.y,1e-3))>far+10.)continue;/* 这一圈还没飞到这儿 */float a=atan(q.y,q.x)/6.28318*n+J*.37;for(int i=-1;i<2;i++){float id=floor(a)+float(i),w=mod(id,n),h=bh(vec2(w,J*7.+3.)),g=bh(vec2(w+31.,J*5.+1.)),th=(id+.2+.6*h-J*.37)/n*6.28318;vec2 d=vec2(cos(th),sin(th));float e=min(b.x/max(abs(d.x),1e-3),b.y/max(abs(d.y),1e-3)),D=e-3.+reach*(.18+.82*g*g)*v*(1.-exp(-t*3.4)),r=sz*(.55+.9*h*h);float l=length(q-d*D);s+=smoothstep(r+.55,r-.35,l)*(.35+.65*g)*step(.18,h);}}return s*smoothstep(0.,.05,t);}
  `;
  /* 一圈波：从书的边上往外走。x 推多少、y 这儿是上坡还是下坡、z 波走到这儿没有 */
  const WAVE = `vec3 wave(float d,float t,float sp,float amp,float dec){if(t<=0.||t>2.6)return vec3(0.);float r=t*sp*(1.-.12*t),w=20.+r*.20,x=(d-r+w*.6)/w,e=exp(-x*x)*exp(-t*dec)*smoothstep(-6.,10.,d+t*60.),a=(d-r)*.125;return vec3(sin(a)*e*amp,cos(a)*e,e);}`;
  const LOOK = {
    /* 星尘：石纹的银线像水面一样慢慢淌，光顺着线走；落下时从书边荡开一圈；合上时细尘被压出去，再落 */
    stardust: {code: WAVE + `
      vec3 bg(vec2 q){vec2 R=uBr.xy,x=q*R;float T=uBg.z;vec2 fl=vec2(bn(x*.0085+vec2(T*.13,3.)),bn(x*.0085+vec2(7.,-T*.11)))-.5+.4*(vec2(bn(x*.021+vec2(9.,T*.17)),bn(x*.021+vec2(-T*.15,2.)))-.5);vec3 a=away(vP.xy),w=wave(a.x,uBg.x,430.,10.,1.15)+wave(a.x,uBg.x-.24,400.,6.,1.3)+wave(a.x,uBg.y,330.,8.,1.5);vec2 of=(fl*26.+a.yz*w.x)*uBg.w;
        vec3 c=texture2D(uT,q+of/R).rgb;float l=dot(c,vec3(.3,.5,.2)),ln=smoothstep(.17,.36,l),ph=bn(x*.0062+vec2(0.,T*.03))*11.+(x.x*.4+x.y)*.006-T*1.05,g=pow(.5+.5*sin(ph),5.);
        c+=vec3(.62,.72,.98)*ln*(g*.42+w.z*1.9)*uBg.w;c*=1.+w.y*dot(a.yz,normalize(L.xy))*.72*uBg.w;/* 波峰上那一线冷光 */c+=vec3(.46,.53,.72)*pow(max(w.y,0.),4.)*.15*uBg.w;return c;}
      vec3 bgd(vec3 c){float t=uBg.y;if(t<=0.||t>2.2||uBg.w<=0.)return c;vec3 a=away(vP.xy);if(a.x<-3.||a.x>270.)return c;/* 书底下、飞不到的地方不算 */float s=specks(vP.xy,t,120.,250.,1.,.95),f=1.-smoothstep(.95,2.1,t);float r=150.*(1.-exp(-t*3.)),p=exp(-pow((a.x-r*.7)/(16.+r*.55),2.))*step(0.,a.x)*exp(-t*3.2)*smoothstep(0.,.06,t)*(.35+.9*bn(vP.xy*.03+vec2(0.,-t*2.)));return c+vec3(.80,.86,1.)*(s*f*.95+p*.30);}`},
    /* 纸本：红绒布。书落下陷一下，四周起几道褶再平；一片宽光慢慢扫过；合上时绒毛往外倒一圈，再立起来 */
    paper: {code: WAVE + `
      float fold(vec2 p){vec3 a=away(p);vec2 c=p-vec2(0.,(uB.y+uB.z)*.5),u=normalize(c*vec2(.62,1.)+1e-3)*2.6;float tw=a.x*.0016;u=vec2(u.x-u.y*tw,u.y+u.x*tw);float n=bn(u*1.5+4.)*.7+bn(u*3.1+11.)*.3,r=1.-smoothstep(.0,.62,abs(n*2.-1.));return r*exp(-max(a.x,0.)/78.)*smoothstep(-8.,30.,a.x)*24.;}
      vec3 bg(vec2 q){vec2 R=uBr.xy,x=q*R;float T=uBg.z,t=uBg.x,A=t>0.&&t<2.6?smoothstep(0.,.08,t)*1.45*exp(-t*1.55)*(1.-smoothstep(2.,2.6,t)):0.;vec3 a=away(vP.xy);vec2 G=vec2(0.);if(A>.002&&a.x>-4.){float h=fold(vP.xy);G=vec2(fold(vP.xy+vec2(2.,0.))-h,fold(vP.xy+vec2(0.,2.))-h)*.5*A;}
        vec3 w=wave(a.x,t,330.,6.,1.5)+wave(a.x,uBg.y,260.,5.,1.9);vec3 c=texture2D(uT,q+(G*7.+a.yz*w.x)*uBg.w/R).rgb;float s=clamp(dot(G,-L.xy)*1.5,-.42,.34)+w.y*dot(a.yz,L.xy)*.13;c*=1.+s*uBg.w;c*=1.-.34*exp(-max(a.x,0.)/20.)*A*uBg.w;
        /* 光慢慢扫过，绒面顺着它亮一点 */float f=bn(x*vec2(.9,.16))*.5+bn(x*vec2(.23,1.1)+7.)*.5,b=dot(q,vec2(.82,.40))-(.55+.62*sin(T*.70-1.9));c*=1.+uBg.w*(exp(-b*b/.045)*(.22+.20*f)-.05);
        float o=uBg.y;if(o>0.&&o<2.4&&a.x>-2.&&uBg.w>0.){float r=175.*(1.-exp(-o*3.4)),z=smoothstep(r+4.,r-22.,a.x)*exp(-max(o-.18,0.)*1.7)*(1.-smoothstep(1.8,2.4,o));vec2 d=vec2(-a.z,a.y);float n=bn(vec2(dot(vP.xy,d)*1.15,a.x*.10))*.6+bn(vec2(dot(vP.xy,d)*2.4,a.x*.22)+5.)*.4;c*=1.+z*(-dot(a.yz,L.xy)*.38+(n-.5)*.42);c*=1.-.16*exp(-pow((a.x-r)/13.,2.))*exp(-o*2.6);}return c;}
      vec3 bgd(vec3 c){float t=uBg.y;vec3 a=away(vP.xy);if(t<=0.||t>1.9||uBg.w<=0.||a.x<-3.||a.x>190.)return c;return mix(c,vec3(1.,.70,.58),min(1.,specks(vP.xy,t,64.,170.,1.2,.85)*(1.-smoothstep(.7,1.8,t))*.42));}`, /* 地图是一张纸，不是灯：整张从绒布上往下抽走，上沿微微翘着，拖着影子 */
      map: `vec3 bgmap(vec3 c,vec2 q){if(uMp0.w<=0.)return c;float m=clamp((uMp0.z-.06)/.94,0.,1.),o=1.16*pow(m,2.1),k=(q.x-.5)*.10*smoothstep(0.,.35,m),e=o+k-.012*(1.-smoothstep(0.,.1,m))+.006*sin(q.x*9.+2.)*m,d=(q.y-e)*uBr.y,up=smoothstep(0.,.2,m);if(d<0.)return c*(1.-up*(.52*exp(d/9.)+.30*exp(d/38.)));vec2 u=vec2(q.x-k*.25,q.y-o-k*.9);vec3 p=texture2D(uPl,vec2((u.x-.5)/uMp0.y+uMp0.x,clamp(u.y,0.,1.))).rgb;p*=1.+up*(.10*exp(-d/7.)-.16*exp(-pow((d-26.)/18.,2.)));p+=up*.35*smoothstep(1.6,.4,d)*(1.-p);return p;}`},
    /* 末世：漆铁皮上的雨水往低处流；书落下震起水珠和锈粉，枯叶被掀一下；合上时灰往外扑 */
    survival: {code: WAVE + `
      /* 往下走的一滴：走走停停，后面拖一道水痕。xy 离水珠中心多远（按半径算），z 是不是水 */
      vec3 run(vec2 p,float T,float s,float k){p/=s;float i=floor(p.x),h=bh(vec2(i,k)),v=T*(.22+.34*h);v+=.16*sin(v*7.+h*20.);float y=p.y/3.6-v+h*9.,j=floor(y),n=bh(vec2(i,j)+k*3.);if(n<.52)return vec3(0.);float x=fract(p.x)-.5-(n-.76)*1.3-.05*sin(p.y*2.1+n*30.)-.03*sin(p.y*5.3),dy=(fract(y)-.72)*3.6,r=.075+.060*fract(n*17.);vec2 d=vec2(x,dy*(dy<0.?.62:.95))/r;float m=smoothstep(1.,.72,length(d)),tr=smoothstep(.75,.25,abs(x)/r*1.7)*step(dy,0.)*smoothstep(-2.3,-.1,dy)*.55;return m>.02?vec3(d,m):vec3(x/r*1.6,0.,tr);}
      vec3 bead(vec2 p,float s,float k){p/=s;vec2 i=floor(p),o=vec2(bh(i+k),bh(i+k+19.))*.5+.25;float n=bh(i+k+47.),r=.10+.16*n*n;vec2 d=(p-i-o)/r;return vec3(d,smoothstep(1.,.7,length(d))*step(.74,n));}
      vec3 wet(vec3 c,vec2 q,vec3 d,float g){if(d.z<=0.)return c;vec3 b=texture2D(uT,q-d.xy*3.2/uBr.xy).rgb;float hi=smoothstep(.34,.12,length(d.xy-vec2(-.36,-.42))),lo=smoothstep(.45,1.,dot(d.xy,vec2(.6,.72)))*.5,ed=smoothstep(.55,1.,length(d.xy));vec3 w=b*(1.16-.52*ed)+vec3(.10,.115,.13)*lo+vec3(.62,.69,.74)*hi*.42;return mix(c,w,d.z*g);}
      vec3 leaf(vec3 c,vec2 x){float a=uBg.x,b=uBg.y,e=a>0.?1.-exp(-a*3.6):0.,f=b>0.?1.-exp(-b*3.2):0.,z=(a>0.&&a<.8?26.*sin(a/.8*3.1416)*(1.-.4*a):0.)+(b>0.&&b<.9?34.*sin(b/.9*3.1416)*(1.-.4*b):0.),an=.55+.42*e+.62*f+.010*z*sin(a>0.&&a<1.?a*13.:b*12.);vec2 o=vec2(uBr.x*.775+11.*e+20.*f,uBr.y*.688+7.*e+17.*f);float S=25.*(1.+z*.006),A=cos(an),B=sin(an);
        for(int i=0;i<2;i++){vec2 p=x-o-(i==0?vec2(.72,.97)*(z+2.2):vec2(0.,-z*.45));p=vec2(A*p.x+B*p.y,-B*p.x+A*p.y)/S;float sf=i==0?.10+z*.012:.045,u=p.x,w=.43*(1.-u*u)*(1.-.32*u)*(1.+.10*sin(u*31.+sign(p.y)*1.3))*step(abs(u),1.)+.0,k=p.y-.07*sin(u*2.6);float m=smoothstep(sf,-sf*.3,abs(k)-w)*step(abs(u),1.02);float st=smoothstep(.040,.015,abs(k+.02))*step(-1.42,u)*step(u,-.8);m=max(m,st);
          if(i==0)c*=1.-.62*m/(1.+z*.03);else{float v=smoothstep(.05,.0,abs(k))+.5*smoothstep(.10,.02,abs(fract((u-abs(k)*.9)*4.6)-.5)*.7)*smoothstep(.0,.1,abs(k));vec3 l=mix(vec3(.30,.165,.070),vec3(.47,.29,.12),bn(p*5.+3.))*(k<0.?1.18:.80)*(.86+.3*bn(p*vec2(3.,9.)+8.));l+=vec3(.12,.08,.035)*v*.7;l*=1.-.35*smoothstep(.16,.0,w-abs(k));c=mix(c,l,m);}}return c;}
      vec3 bg(vec2 q){vec2 x=q*uBr.xy;vec3 c=texture2D(uT,q).rgb;if(uBg.w<=0.)return c;float T=uBg.z;vec3 a=away(vP.xy),w=wave(a.x,uBg.x,520.,1.,1.4)+wave(a.x,uBg.y,420.,1.,1.7);vec2 y=x+vec2(0.,w.z*14.*abs(sin(a.x*.12-uBg.x*30.)));
        vec3 r=run(y,T,74.,3.),s=run(y+vec2(23.,90.),T*1.25,49.,8.),b=bead(y,19.,2.),e=bead(y+7.,37.,5.);/* 流过的地方，小水珠被带走 */b.z*=1.-min(1.,r.z*2.);/* 标题那一行不挂水珠，不然像多了一点 */float tt=smoothstep(17.,34.,abs(x.y-uBr.w));r.z*=tt;s.z*=tt;b.z*=tt;e.z*=tt;c=wet(c,q,b,.5);c=wet(c,q,e,.85);c=wet(c,q,s,.8);c=wet(c,q,r,1.);c*=1.+w.y*dot(a.yz,normalize(L.xy))*.42;return leaf(c,x);}
      vec3 bgd(vec3 c){if(uBg.w<=0.)return c;float t=uBg.x,o=uBg.y;vec3 a=away(vP.xy);if(a.x<-3.||a.x>300.)return c;
        if(t>0.&&t<1.3){float s=specks(vP.xy,t*1.25,54.,120.,1.7,1.35),p=specks(vP.xy+3.,t,110.,190.,.8,.9);c=mix(c,vec3(.44,.225,.115),min(1.,p*(1.-smoothstep(.5,1.3,t))*.75));c+=vec3(.66,.72,.77)*s*(1.-smoothstep(.35,.8,t))*.72;}
        if(o>0.&&o<2.3){float r=170.*(1.-exp(-o*2.5)),n=bn(vP.xy*.021+a.yz*-o*1.1)*.6+bn(vP.xy*.055+a.yz*-o*2.+7.)*.4,z=smoothstep(r+56.,r*.12,a.x+(bn(mat2(.8,.6,-.6,.8)*vP.xy*.026+a.yz*-o*.9+3.)*.5+bn(mat2(.6,-.8,.8,.6)*vP.xy*.061+a.yz*-o*1.6)*.32+bn(vP.xy*.14+9.)*.18-.5)*120.)*exp(-o*2.1)*smoothstep(0.,.06,o)*(.35+1.1*n)*(.6+.4*bn(vP.xy*.6));c=mix(c,vec3(.40,.38,.345),min(.6,z*.72));c=mix(c,vec3(.60,.55,.46),min(1.,specks(vP.xy,o,128.,230.,1.,.85)*(1.-smoothstep(.9,2.1,o))*.5));}return c;}`},
    /* 城市：砖上的霓虹倒影一直在往下流，砖缝里也有光走过；落下时倒影晃开；合上时整条街眨一下眼 */
    cyber: {code: WAVE + `
      float sat(vec3 c){return max(c.r,max(c.g,c.b))-min(c.r,min(c.g,c.b));}
      vec3 bg(vec2 q){vec2 R=uBr.xy,x=q*R;vec3 c=texture2D(uT,q).rgb;if(uBg.w<=0.)return c;float T=uBg.z;vec3 a=away(vP.xy),w=wave(a.x,uBg.x,400.,1.5,1.05)+wave(a.x,uBg.y,340.,1.3,1.5);
        float n=bn(vec2(x.y*.030-T*.85,2.))-.5,m=bn(vec2(x.y*.085-T*1.7,7.))-.5;vec2 o=vec2(n*15.+m*3.+w.x*15.,w.y*4.);vec3 d=texture2D(uT,q+o/R).rgb;float k=smoothstep(.035,.16,max(sat(c),sat(d)));vec3 e=mix(c,d,k);float l=bn(vec2(x.x*.018,x.y*.013-T*.42))*.75+bn(vec2(x.x*.05+9.,x.y*.045-T*1.1))*.45;e*=mix(1.,.52+.95*l,k);
        /* 砖缝：比两边暗的细线，里面积着一线水，映着离它近的那盏灯 */vec2 h=vec2(2.6,0.)/R;float g=dot(c,vec3(.33)),v=.25*dot(texture2D(uT,q+h.xy).rgb+texture2D(uT,q-h.xy).rgb+texture2D(uT,q+vec2(0.,2.6/R.y)).rgb+texture2D(uT,q-vec2(0.,2.6/R.y)).rgb,vec3(.33)),j=smoothstep(.006,.030,v-g),p=pow(bn(vec2(x.x*.011+x.y*.004,x.y*.014-T*.50)),2.5)*2.2;vec3 nc=mix(vec3(.78,.86,.16),vec3(.10,.82,.90),smoothstep(.18,.55,q.x));e+=nc*j*(p*.70+w.z*1.3);
        e+=nc*max(w.y,0.)*w.z*.075;e*=1.+w.y*.16;
        /* 眨眼：灭一下，亮回来时稍微过一点 */float b=uBg.y;if(b>0.&&b<1.4)e*=1.-.84*smoothstep(.02,.07,b)*(1.-smoothstep(.13,.24,b))+.55*smoothstep(.16,.26,b)*exp(-max(b-.26,0.)*5.);return e;}
      vec3 bgd(vec3 c){float t=uBg.y;vec3 a=away(vP.xy);if(t<=0.||t>1.6||uBg.w<=0.||a.x<-3.||a.x>210.)return c;return c+vec3(.45,.90,.95)*specks(vP.xy,t,70.,190.,1.3,.8)*(1.-smoothstep(.6,1.5,t))*.5;}`},
  };
  const PLAIN = 'vec3 bg(vec2 q){return texture2D(uT,q).rgb;}vec3 bgd(vec3 c){return c;}';
  /* 地图那一屏的灯一片片熄，桌面从底下透上来 */
  const MAP = `vec3 bgmap(vec3 c,vec2 q){if(uMp0.w<=0.)return c;float m=uMp0.z;vec2 u=(q-.5)*(1.-.05*m)+.5;vec3 p=texture2D(uPl,vec2((u.x-.5)/uMp0.y+uMp0.x,u.y)).rgb;float l=dot(p,vec3(.3,.5,.2)),th=bn(q*uBr.xy*.018)*.6+bn(q*uBr.xy*.06+5.)*.25+.25*l,k=1.-smoothstep(th*.55,th*.55+.42,m);return p*k+c*smoothstep(.12,.9,m)*(1.-k*.75*(1.-m));}`;
  function desk(look, fs) { const k = LOOK[look] || {code: PLAIN}; let s = fs.replace(/texture2D\(uT,(q|vec2\(gl_FragCoord\.x\/uZ\.x,1\.-gl_FragCoord\.y\/uZ\.y\))\)\.rgb/, (_, q) => `bg(${q})`); if (!s.includes('=bg(')) throw new Error('book-bg 接不上底图'); s = s.replace('void main(){', () => HEAD + k.code + (k.map || MAP) + 'void main(){');
    const S_ = /c\*=(mix\(vec3\(1\.\),vec3\([^)]*\),k\)|1\.-k\*\.86);/; if (!S_.test(s)) throw new Error('book-bg 接不上影子'); s = s.replace(S_, (_, v) => `k=bgk(vP.xy,k);c=bgmap(c,vec2(gl_FragCoord.x/uZ.x,1.-gl_FragCoord.y/uZ.y));c*=${v};c=bgd(c);`);
    /* 城市那本会发光：还在半空时，光还没洒到地上 */ return s.replace('c+=CY*g*(', 'c+=CY*g*(uFa.w>0.?smoothstep(90.,0.,uFa.w):1.)*('); }
  /* o：{land, shut 过了多少毫秒，没到不写；br 那口气 0～1；clk 钟（毫秒）；still 减弱动态；fall [x, y, 弧度, 高]；map [中心 x, 放大, 熄到哪]} */
  const uni = o => ({uBg: [o.land == null ? -1 : o.land / 1000, o.shut == null ? -1 : o.shut / 1000, (o.still ? 0 : o.clk || 0) / 1000 % 3600, o.still ? 0 : 1], uBr: [ph().offsetWidth, ph().offsetHeight, o.br || 0, o.title || -99], uFa: o.fall ? o.fall.slice(0, 4) : [0, 0, 0, 0], uMp0: o.map ? [...o.map, 1] : [0, 1, 1, 0]});
  /* 从半空落下来：先有影子（影子一直在它要落的地方，越来越小、越来越实），再看见书，越落越快，碰到桌面顿一下。返回 [x, y, 弧度, 高] */
  const drop = t => { const {shade, land} = BOOK_T.pass, u = Math.max(0, Math.min(1, (t - shade - 90) / (land - shade - 90))), g = t - land, b = g > 0 && g < 90 ? 4.5 * Math.sin(g / 90 * Math.PI) : 0, w = Math.min(1, u / .84), p = Math.pow(1 - w, 1.7), s = u < .84 ? 0 : (u - .84) / .16, z = 700 * p + 74 * (1 - s * s) * Math.min(1, w * 3);
    return [330 * p - 120 * p * (1 - p) * 4 * .5, -560 * p, .92 * p + .035 * (1 - s) * (u < 1 ? 1 : 0) + (g > 0 ? .006 * Math.exp(-g / 40) * Math.sin(g / 14) : 0), g > 0 ? b : z, .50 * p + .10 * (1 - s) * Math.min(1, w * 3) * (u < 1 ? 1 : 0)]; };
  /* 桌面一直躺平：书在半空时，镜头给的那份位移只给书 */
  const flat = (u, bg) => ({...u, ...bg, ...(bg.uM ? {uTr: u.uTr.map(() => 0)} : {})});
  return {desk, flat, uni, drop, LOOK, HEAD, WAVE};
})();
