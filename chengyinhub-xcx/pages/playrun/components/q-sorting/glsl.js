// 四种材料的着色器，原型 kinds/sorting/kind.js 搬来。会晃的都停住：相纸的水纹不推纸、雾不飘，灯的前沿不乱闪。另改四处：行数上限 8 → 10（后端最多收 10 条）；
// 读字的贴图走 TX，纸很长时一张贴图放两栏（fold），单边才不过 1365；小屏上裂缝少抖一点（uJ），纸没完时底边渐隐（uV）。
const COM = 'precision highp float;varying vec2 p;uniform sampler2D X,D,Q,N;uniform vec2 S,tp;uniform vec4 R,rw[10],pl;uniform float uN,T,I,lt,uF,uE,uW,uG,uB,uP,uC,uJ,uV,uK;uniform vec3 cp,ck,ca,cb,ct;\n' +
  'float f(vec2 q){return texture2D(N,q/512.).r;}float w(vec2 q){return texture2D(N,(floor(q)+.5)/512.).a;}\n' +
  'float box(vec2 q){vec2 a=q-R.xy,b=R.xy+R.zw-q;return min(min(a.x,a.y),min(b.x,b.y));}\n' +
  /* 字：每一行自己左右挪；y 是这一行的「拽住」程度 */
  'vec3 tx(vec2 q){float o=0.,h=0.,st=0.;for(int i=0;i<10;i++){vec4 r=rw[i];if(q.y>r.x&&q.y<r.y){o=r.z;h=r.w;}}vec4 t=TX(vec2(R.x+R.z*.5+(q.x-o-R.x-R.z*.5)/(1.+STR*h),q.y)/S);return vec3(t.r,TX(q/S).g,h);}\n' +
  'float sd(vec2 q){vec4 t=texture2D(D,q/S);float v=(t.r-.5)*64.;return t.b>.97?(t.a>.5?90.:-90.):(v<0.?-1.:1.)*max(abs(v),t.b*32.-3.5);}float mk(vec2 q){return texture2D(D,q/S).g;}vec2 far(vec2 q){return texture2D(Q,(q+(vec2(f(q*.9),f(q*.9+99.))-.5)*56.)/S).ra*vec2(400.,1.);}\n' +
  'float jam(vec2 q){float h=0.;for(int i=0;i<10;i++){vec4 r=rw[i];h=max(h,r.w*(1.-smoothstep(0.,54.,abs(q.y-(r.x+r.y)*.5)-(r.y-r.x)*.35+(f(q*.8)-.5)*50.)));}return h;}\n' +
  'float op(float y){return smoothstep(0.,240.,uF-y);}vec4 ov(vec4 a,vec4 b){return b+a*(1.-b.a);}\n' +
  'float vein(vec2 q,float k){return 1.-smoothstep(0.,k,abs(f(q)-.5));}\n';
const FSH = {
  paper: 'float ed(vec2 q){return ((f(q*2.6)-.5)*11.+(f(q*.8+40.)-.5)*16.)*uJ;}\n' +
    'vec4 pc(vec2 q,float sdw,float o){float n=f(q*.9),n2=f(q*3.7),s=box(q)+(n-.5)*18.+(n2-.5)*7.;vec3 hi=mix(cp,vec3(1.),lt>.5?.8:.24);vec3 c=cp*(1.+(f(q*.5)-.5)*.08+(f(vec2(q.x*.35,q.y*1.9))-.5)*.05);c=mix(c,hi,(1.-smoothstep(0.,10.,s))*.85);\n' +
    'vec3 t=tx(q);float m=mk(q),d=far(q).x;float wa=smoothstep(-20.,70.,o*uP-d+(n-.5)*150.)*step(0.,sdw)*smoothstep(0.,.12,o);float rim=wa*(1.-wa)*4.;c=mix(c,c*ct,wa*(.86+.3*(f(q*.4)-.5)));c=mix(c,c*ct,rim*.35);\n' +
    'float g=smoothstep(.28,.66,max(t.x,t.y)+(n2-.5)*.4);c=mix(c,ck,g*mix(.86+.2*f(q*1.7),1.,uN*t.y));float mm=m+(n-.5)*.9*m+(n2-.5)*.34*m,wt=smoothstep(.32,.6,mm)*(1.-o),rm=smoothstep(.2,.36,mm)*(1.-smoothstep(.36,.62,mm))*(1.-o);vec3 wc=lt>.5?vec3(.80,.845,.865):vec3(1.32,1.34,1.38);c=mix(c,c*wc*(.95+.1*f(q*1.3+60.)),wt*(.72+.3*f(q*.6)));c=mix(c,c*wc*wc,rm*.6);\n' +
    'float h=jam(q);c*=1.+h*.13*sin(q.y*.24+f(q*vec2(.35,.7))*13.)*smoothstep(.2,.8,f(q*vec2(.3,1.2)+17.));\n' +
    'return vec4(c,smoothstep(0.,1.6,s));}\n' +
    'void main(){float o=op(p.y);vec2 dl=vec2(pl.x,0.)*o,dr=vec2(pl.y,0.)*o;float n=f(p*.9);vec4 c=vec4(0.,0.,0.,smoothstep(-30.,14.,box(p-vec2(0.,9.))+(n-.5)*18.)*.3);float e=smoothstep(0.,.05,o);\n' +
    'if(o<.002){vec4 a=pc(p,-1.,0.);c=ov(c,vec4(a.rgb,1.)*a.a);}else{vec2 ql=p-dl,qr=p-dr;float sl=sd(ql)+ed(ql)*e,sr=sd(qr)+ed(qr)*e;vec3 hi=mix(cp,vec3(1.),lt>.5?.9:.42);\n' +
    'sl+=uC;sr-=uC;float al=1.-smoothstep(-1.,1.,sl),ar=smoothstep(-1.,1.,sr);vec4 a=pc(ql,-1.,o),b=pc(qr,1.,o);float ka=5.+13.*f(ql*1.3+9.),kb=3.+7.*f(qr*1.3);a.rgb=mix(a.rgb,hi*(.95+.1*f(ql*6.)),(1.-smoothstep(ka-3.,ka+2.,-sl))*e);b.rgb=mix(b.rgb,hi*(.95+.1*f(qr*6.)),(1.-smoothstep(kb-3.,kb+2.,sr))*e);\n' +
    'c.a*=1.-e*(1.-max(al,ar))*.55;float gd=min(max(sl,0.),max(-sr,0.));vec2 fq=vec2(p.x*.42+f(p*.6)*30.,p.y*3.1+f(p*.5)*22.);float fb=smoothstep(.6,.72,f(fq))*(1.-smoothstep(3.,13.+30.*(1.-smoothstep(0.,.4,o))+34.*uW*0.+40.*jam(p+vec2(0.,70.)),gd));c=ov(c,vec4(hi,1.)*fb*.8*step(0.,box(p)));\n' +
    'c=ov(c,vec4(a.rgb,1.)*a.a*al);c=ov(c,vec4(b.rgb,1.)*b.a*ar);}\n' +
    'float td=length(p-tp);c=mix(c,vec4(mix(c.rgb,ck,.16),c.a),(1.-smoothstep(uB*.6,uB,td+(n-.5)*8.)));gl_FragColor=c*I;}',
  survival: 'float ed(vec2 q){return ((abs(f(q*.55)-.5)-.12)*34.+(f(q*1.9)-.5)*9.)*uJ;}\n' +
    'vec4 sc(vec2 q,float side){float n=f(q*5.3),n1=f(q*.7),s=box(q)+(abs(f(q*.6+90.)-.5)-.1)*22.+(f(q*2.1)-.5)*8.;float qt=lt>.5?.55:1.;vec3 c=cp*(.94-.1*qt+(.2*n1+.24*(n-.5)+.14*(w(q)-.5))*qt);float pf=f(q*6.1+70.)*.6+f(q*2.3+20.)*.4,pit=smoothstep(.70,.80,pf);c*=1.-pit*.26*qt;c+=cp*.16*(smoothstep(.70,.80,f((q+2.)*6.1+70.)*.6+f((q+2.)*2.3+20.)*.4)-pit);\n' +
    'vec3 t=tx(q);float tt=max(t.x,t.y),t2=tx(q+vec2(1.6,2.)).x,t3=tx(q-vec2(1.6,2.)).x;c+=(lt>.5?.5:.2)*max(0.,t2-tt)*vec3(1.);c*=1.-.4*max(0.,t3-tt);float g=smoothstep(.3,.6,tt+(n-.5)*.22)*(1.-pit*.35*(1.-uN*t.y));c=mix(c,ck,g*mix(.95,1.,uN*t.y));\n' +
    'float h=jam(q);float cr=max(vein(q*.42+vec2(11.,3.),.045),vein(q*1.05+vec2(70.,31.),.045)*.8)*smoothstep(.1,.6,h);c=mix(c,mix(cp*.25,ca,uG),cr*.9);\n' +
    'c+=(1.-smoothstep(0.,5.,s))*.12;return vec4(c,smoothstep(0.,1.4,s));}\n' +
    'void main(){float o=op(p.y),e=smoothstep(0.,.03,o);vec2 dl=vec2(pl.x,pl.z)*o,dr=vec2(pl.y,pl.w)*o;vec4 c=vec4(0.,0.,0.,smoothstep(-22.,8.,box(p-vec2(0.,8.)))*.42);float s0=sd(p);\n' +
    'if(o<.002){vec4 a=sc(p,0.);float j=abs(s0)+(f(p*3.1)-.5)*7.,gr=w(p);float sco=1.-smoothstep(2.4,5.,j);a.rgb=mix(a.rgb,mix(cp*.35,ck,.92),sco*(.65+.35*step(.25,gr)));a.rgb=mix(a.rgb,ck,step(.93-.17*exp(-abs(s0)/9.),gr)*step(abs(s0),26.*uJ)*.7);c=ov(c,vec4(a.rgb,1.)*a.a);}\n' +
    'else{vec2 ql=p-dl,qr=p-dr;float sl=sd(ql)+ed(ql)*e,sr=sd(qr)+ed(qr)*e;sl+=uC;sr-=uC;float al=1.-smoothstep(-1.,1.,sl),ar=smoothstep(-1.,1.,sr);vec4 a=sc(ql,-1.),b=sc(qr,1.);\n' +
    'a.rgb=mix(a.rgb,mix(cp,vec3(1.),.4),(1.-smoothstep(1.5,5.,-sl))*.55*(1.-uG));b.rgb*=1.-(1.-smoothstep(1.5,8.,sr))*.4*(1.-uG);float in_=smoothstep(-3.,3.,box(p));vec4 k=vec4(0.,0.,0.,.62)*in_*(1.-max(al,ar));c=ov(c,k);\n' +
    'float pour=smoothstep(0.,50.,uG*(R.w+260.)-(p.y-R.y)+(f(p*.6)-.5)*70.)*in_;vec3 au=ca*(.72+.55*f(p*vec2(.9,.5)+vec2(0.,30.)))+.35*pow(f(p*1.4+12.),4.);au+=.5*exp(-abs(uG*(R.w+260.)-(p.y-R.y)-30.)/24.)*step(uG,.999);\n' +
    'c=ov(c,vec4(a.rgb,1.)*a.a*al);c=ov(c,vec4(b.rgb*.97,1.)*b.a*ar);float ga=pour*(1.-smoothstep(-1.,2.2,max(-sl,sr)));ga=max(ga,pour*(1.-al)*(1.-ar));ga=max(ga,pour*(1.-smoothstep(2.2,4.4,min(abs(sl),abs(sr))+(f(p*1.1)-.5)*3.5)));c=ov(c,vec4(au,1.)*ga);}\n' +
    'float td=length(p-tp)+(f(p*1.3)-.5)*12.;c.rgb=mix(c.rgb,ck,(1.-smoothstep(uB-3.,uB,td))*(.6+.4*step(.3,w(p)))*.85);gl_FragColor=c*I;}',
  stardust: 'float im(vec2 q){float a=.32*f(q*.22)+.2*smoothstep(0.,R.w,q.y-R.y);for(int i=0;i<11;i++){float k=float(i);vec2 c=R.xy+R.zw*vec2(fract(sin(k*12.98+1.)*437.5),fract(sin(k*78.23+2.)*197.3));float r=26.+74.*fract(k*.377);a+=(1.-smoothstep(r-5.,r+3.,distance(q,c)))*(.12+.24*fract(k*.71));}return min(a,1.);}\n' +
    'void main(){vec2 dv=p-tp;float r=length(dv)+.01;vec2 q=p;float s=box(q),n=f(q*.9),n2=f(q*2.6);vec4 sh=vec4(0.,0.,0.,smoothstep(-34.,10.,box(p-vec2(0.,10.)))*.5);float o=op(q.y);\n' +
    'float x=sd(q)+(f(q*1.4)-.5)*5.;vec2 fr=far(q);vec3 t=tx(q);float tt=smoothstep(.2,.7,max(t.x,t.y));float inn=smoothstep(-1.,1.,s-14.),h=jam(q),ph=im(q);\n' +
    'float l0=mix(.07+.13*ph*n+.04*n2,mix(.82,1.,uN*t.y),tt);float dv0=smoothstep(-10.,80.,o*uP-fr.x+(n-.5)*120.+(n2-.5)*26.)*smoothstep(0.,.09,o);float tr=(1.-smoothstep(9.5,11.5,abs(x)));\n' +
    'dv0*=1.-smoothstep(0.,.5,h)*(.75+.25*f(q*.5));float lA=mix(.985-.27*ph-.03*n,.03,tt),lB=mix(.02+.27*ph,.985,tt);float sd_=smoothstep(-1.2,1.2,x),l=mix(lA,lB,sd_);\n' +
    'l=mix(l,.02,smoothstep(0.,2.,x)*(1.-smoothstep(9.,16.,x))*.8*(1.-tt));float lt_=mix(.95,.02,sd_)+.5*smoothstep(8.,10.,x);float lm=mix(l0,l,dv0);lm=mix(lm,lt_,tr*(1.-dv0));lm+=dv0*(1.-dv0)*.5*(.5-l);\n' +
    'float fg=.44+.34*(f(q*.7)-.5);lm=mix(lm,mix(fg,.8,tt*.8),smoothstep(0.,.9,h)*.85);\n' +
    'lm+=(w(q)-.5)*.09*(1.-abs(lm-.5));vec3 c=mix(cp,cp*lm+vec3(.012),inn);float sp=(1.-smoothstep(uB-2.5,uB,r))*smoothstep(uB-9.,uB-2.,r);c+=sp*.75*inn;c+=(1.-smoothstep(uB*.2,uB,r))*.10*inn;c+=cos(r*.12-T*7.)*exp(-r/90.)*uB*.0035*inn;gl_FragColor=ov(sh,vec4(c,1.)*smoothstep(-1.,1.,s))*I;}',
  cyber: 'float lit(float s,float o){return smoothstep(-.004,.02,uE-s);}\n' +
    'void main(){float s=box(p),n=f(p*1.7);float x=sd(p);vec2 fr=far(p);vec3 t=tx(p);float h=jam(p);\n' +
    'vec2 b=vec2(p.x-R.x,p.y-R.y)/vec2(92.,34.);b.x+=mod(floor(b.y),2.)*.5;vec2 bf=fract(b);float mo=min(min(bf.x,1.-bf.x)*92.,min(bf.y,1.-bf.y)*34.);float br=f(floor(b)*vec2(37.,91.));vec3 al=cp*(.8+.5*br+.35*(n-.5)+.12*(w(p)-.5));al=mix(cp*.45,al,smoothstep(1.,3.,mo+(n-.5)*2.));\n' +
    'float fk=fract(sin(floor(T*26.)*12.9)*437.);float bl=1.-smoothstep(-30.,60.,p.y-uF+(f(p*.7)-.5)*70.);float L=lit(fr.y,0.)*bl;float hd=exp(-abs(uE-fr.y)*26.)*step(.0001,uE)*(1.-uW);L*=1.-h*step(.38,fk);L*=mix(1.,.9,hd);\n' +
    'float fa=exp(-fr.x/46.)*.75+exp(-fr.x/190.)*.62;vec3 ne=mix(ca,cb,smoothstep(-3.,3.,x));float te=smoothstep(.2,.7,max(t.x,t.y))*(.9+.16*(n-.5));float nm=uN*t.y;vec3 pa=mix(al,mix(vec3(.86,.88,.9),ck,nm),te);\n' +
    'vec3 c=pa*(vec3(.72+mix(.16,.28,nm)*te)+ne*L*fa*1.9);c+=ne*L*fa*.13;c+=te*L*fa*ne*.16;\n' +
    'float ax=abs(x),rr=6.5,pr=clamp(1.-ax/rr,0.,1.);float tb=(1.-smoothstep(rr-1.,rr+.6,ax))*(1.);c*=1.-.5*(1.-smoothstep(rr,rr+10.,abs(x-5.)))*(1.-L)*(1.);vec3 gs=mix(vec3(.15,.17,.21),vec3(.42,.46,.52),pr)+.5*(1.-smoothstep(0.,1.6,abs(x+2.4)));float LT=lit(fr.y,0.)*(1.-h*step(.38,fk));vec3 hot=mix(ne*1.1,vec3(1.),smoothstep(.2,.8,pr)*.92);c=mix(c,mix(gs,hot,LT),tb);\n' +
    'float ar=vein(p*1.15+floor(T*18.)*vec2(37.,51.),.022)*h*step(.3,fk)*(1.-smoothstep(20.,120.,fr.x));c+=ar*vec3(.75,.88,1.)*1.6;\n' +
    'float td=length(p-tp);c=mix(c,vec3(.09,.10,.13),(1.-smoothstep(uB-1.,uB+1.,td)));c+=ne*(1.-smoothstep(0.,2.2,abs(td-uB*.62)))*.9;c+=(1.-smoothstep(uB*.1,uB*.4,td))*vec3(1.)*.9;\n' +
    'c+=(1.-smoothstep(0.,2.,abs(s-3.)))*.07;vec4 sh=vec4(0.,0.,0.,smoothstep(-34.,0.,box(p-vec2(0.,12.)))*.5);gl_FragColor=ov(sh,vec4(c,1.)*smoothstep(-1.,1.,s))*I;}'
};
const VS = 'attribute vec2 a;uniform vec2 S;varying vec2 p;void main(){p=vec2(a.x*.5+.5,.5-a.y*.5)*S;gl_Position=vec4(a,0.,1.);}';
const FOLD = 'vec4 TX(vec2 u){float c=step(.5,u.y);return texture2D(X,vec2((u.x+c)*.5,u.y*2.-c));}';
// uN 两边的箱名往字色靠多少，照网页
// uJ 裂缝抖多狠（1 = 网页那样）；uV 底边渐隐的高，画布像素，0 = 不要；uK 裂口亮多少，减弱动态示范撕纸时用
const source = (look, fold) => `#define FD mix(1.,smoothstep(0.,max(uV,1.),gl_FragCoord.y),step(.5,uV))\n#define STR ${look === 'paper' ? '.09' : '0.'}\n${fold ? COM.replace(/(uniform vec3[^;]*;)/, `$1${FOLD}`) : `#define TX(u) texture2D(X,u)\n${COM}`}${FSH[look].replace(/\*I;\}$/, '*I*FD;gl_FragColor.rgb+=uK*(1.-smoothstep(3.,16.,abs(sd(p))))*ct*gl_FragColor.a*step(0.,box(p));}')}`;
// 拼整张那 0.4 秒：旧的那张存成一层，淡着垫在下面
const LAYER = 'precision highp float;varying vec2 p;uniform vec2 S;uniform sampler2D X;uniform float I;void main(){gl_FragColor=texture2D(X,vec2(p.x/S.x,1.-p.y/S.y))*I;}';
module.exports = { VS, source, LAYER, ROWS: 10 };
