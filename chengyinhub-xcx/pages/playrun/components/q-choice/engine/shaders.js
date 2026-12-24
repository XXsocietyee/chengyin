'use strict';
// 竹简的画法，GLSL 照搬原型 kinds/choice/kind.js。产品里只有纸本、城市用竹简，所以只留这两套。
// 和原型不同的三处：去掉星尘的水纹 dr；字的贴图读透明度（省掉手机上逐点拷贝）；
// 画布比原型高，Z 把坐标挪回原型画布的左上角，撕边、纸纹、墨才落在同一处。
// 多选另加一样：pl 是每一句抽出来多远，PL 是这一点所在那句的，PU 是抽出来几成。单选时都是 0。
// 单选另加一样：dm 是示范时这一句暗下去几成，平时都是 0。
// 坐标一律是「页面像素 × 2」，和画布实际多少像素无关。
const VERT = 'attribute vec2 a;uniform vec2 S;uniform float Z;varying vec2 p;void main(){p=vec2(a.x*.5+.5,.5-a.y*.5)*S-vec2(0.,Z);gl_Position=vec4(a,0.,1.);}';
const COMMON = `precision highp float;varying vec2 p;uniform sampler2D M,B,N;uniform vec2 S;uniform vec4 R,J,sl[8],st[8];uniform float pl[8],dm[8];uniform float T,I,lt,sz,W,K,A,Z;uniform vec3 P;uniform vec3 cb,ck,ca,cp,cz;
float f(vec2 q){return texture2D(N,q/512.).r;}float w(vec2 q){return texture2D(N,(floor(q)+.5)/512.).a;}float hs(float n){return fract(sin(n*12.98)*4375.5);}float sq2(float x){return x*x;}
float box(vec2 q,vec4 r){vec2 a=q-r.xy,b=r.xy+r.zw-q;return min(min(a.x,a.y),min(b.x,b.y));}vec4 over(vec4 a,vec4 b){return b+a*(1.-b.a);}
vec4 SL,ST;float ID,V,ed,SX,rr,lay,PL,PU,DM;vec2 q;void slot(vec2 o){SL=vec4(0.);ST=vec4(0.);ID=-1.;V=0.;ed=0.;SX=0.;PL=0.;DM=0.;rr=1.;lay=0.;q=o;for(int i=0;i<8;i++){if(o.y>=sl[i].x&&o.y<sl[i].y){SL=sl[i];ST=st[i];PL=pl[i];DM=dm[i];ID=float(i);}}PU=clamp(PL/60.,0.,1.);if(ID<0.)return;float h=max(1.,SL.y-SL.x);V=(o.y-SL.x)/h;ed=min(o.y-SL.x,SL.y-o.y);if(ST.x>1.5){V*=2.;lay=floor(V);V=fract(V);ed=min(V,1.-V)*h*.5;}rr=SL.w/h;SX=(hs(ID*3.7+lay*5.+1.)-.5)*14.*min(1.,ST.x);q=vec2(o.x-SX-PL,SL.z+(o.y-SL.x)/h*SL.w);if(ST.z>0.){float e=mix(h/SL.w,P.x,min(1.,ST.z*4.));q=vec2(P.y+(o.x-PL-P.y)/mix(1.,P.x,min(1.,ST.z*4.)),SL.z+SL.w*.5+(o.y-(SL.x+SL.y)*.5)/e);rr=1./e;}}
float tx(vec2 o){if(ST.x>1.5||ID<0.)return 0.;float a=0.;if(rr<1.35)return texture2D(M,(o+vec2(0.,Z))/S).a;for(int i=0;i<5;i++)a+=texture2D(M,(o+vec2(0.,Z+(float(i)-2.)*rr*.24))/S).a;return a*.2;}vec2 bl(vec2 o){return ST.x>1.5||ID<0.?vec2(0.):texture2D(B,(o+vec2(0.,Z))/S).ra;}
float bad(vec2 o){return min(min(o.x-R.x-22.,R.x+R.z-22.-o.x),min(o.y-SL.z-5.,SL.z+SL.w-5.-o.y));}
float jaw(vec2 o){return min(abs(o.y-J.x),abs(o.y-J.y));}float mid(vec2 o){return abs(o.x-S.x*.5)/(S.x*.5);}
`;
const FRAG = {
  paper: `void main(){vec2 o=p;slot(o);float c1=min(1.,ST.x),n=f(q*.9),n2=f(vec2(o.x*3.7,mix(q.y,o.y,c1)*3.7)),fr=(f(vec2(o.x*.9,o.y*.9))-.5)*18.*(1.-.55*c1)+(n2-.5)*7.;float s=min(min(o.x-R.x-SX-PL,R.x+R.z+SX+PL-o.x),min(o.y-R.y,R.y+R.w-o.y))+fr;float sh=box(o-vec2(0.,9.),R)+(f(o*.9)-.5)*18.;vec4 bk=vec4(0.,0.,0.,smoothstep(-24.,14.,sh)*.3);vec3 hi=mix(cp,vec3(1.),lt>.5?.8:.2);
vec3 c=cp*(1.+(f(q*.5)-.5)*.08+(f(vec2(q.x*.35,o.y*1.9))-.5)*.05);c=mix(c,hi,(1.-smoothstep(0.,10.,s))*.85);
float he=smoothstep(mid(o)-.1,mid(o)+.1,W*1.3-.1);c*=1.-c1*(.06+.26*V*V+.10*hs(ID+lay*3.));c=mix(c,hi,c1*(1.-smoothstep(.0,.3,V))*.7);c=mix(c,ck,c1*smoothstep(.80,1.,V)*.42);float open=1.-c1;c=mix(c,ck,open*(1.-smoothstep(0.,1.6,o.y-SL.x))*.16*step(R.y+30.,o.y));
c=mix(c,hi,PU*(1.-smoothstep(0.,7.,o.y-SL.x))*.9);c=mix(c,ck,PU*((1.-smoothstep(0.,11.,SL.y-o.y))*.34+(1.-smoothstep(0.,2.,o.y-SL.x))*.3));float pr=exp(-jaw(o)/20.)*open*K;c*=1.-.20*pr*(1.-he);
float F=ST.y;vec2 fq=q-vec2((f(q*.55+9.)-.5)*44.*F,F*F*58.*f(vec2(q.x*.9,3.)))*open;float t=tx(fq);vec2 b=bl(fq);float g=smoothstep(.3,.7,t+(n2-.5)*.3*sz*open);g=mix(g,t*1.5,c1*.6);float zz=ST.z*(1.-smoothstep(W*170.-10.,W*170.+10.,jaw(o)+(n-.5)*26.));float ink=g*mix(mix(.94,.72,sz),1.08,max(max(zz,PU),ST.w*.35))*(.88+.2*f(q*1.7));ink=mix(ink,b.x*(.62-.62*smoothstep(.45,1.,F)),smoothstep(0.,.75,F*1.5-n*.7));ink*=1.-smoothstep(.75,1.,F);ink*=1.-.35*c1;
if(F>0.){float br=bad(q)+(n-.5)*30.+(n2-.5)*6.,m=smoothstep(-1.5,2.5,br),fa=smoothstep(.1,.6,F);c=mix(c,ck,m*fa*(.055+.05*f(q*.8+40.)*(1.-F)));c=mix(c,ck,fa*m*exp(-max(br,0.)/3.2)*.38*open);c=mix(c,ck,fa*m*smoothstep(.55,.7,f(q*.45+77.))*.05);}
float sq=P.z*(1.-smoothstep(8.,60.,abs(o.y-(J.x+J.y)*.5)+(f(o*.8+30.)-.5)*70.));c=mix(c,ck,sq*(.55+.4*f(o*1.1)));ink=max(ink,zz*(1.-smoothstep(.75,1.,W))*b.x*.42*f(q*1.9));
float dj=jaw(o)+(n-.5)*26.+(n2-.5)*8.,wf=W*150.,wet=step(.001,W)*(1.-smoothstep(wf-3.,wf+3.,dj))*(open+.6*c1)*(1.-smoothstep(.72,1.,W)*.8);c*=1.-.10*wet;c=mix(c,ck,step(.001,W)*exp(-abs(dj-wf)/3.)*.16*open*(1.-smoothstep(.7,1.,W)));c+=wet*.06*smoothstep(.60,.78,f(q*.6+vec2(T*7.,T*2.)));
c=mix(c,ck,clamp(ink,0.,1.)*.95);c*=1.-.5*DM;float al=smoothstep(0.,1.6,s);gl_FragColor=over(bk,vec4(c,1.)*al)*min(1.,I*2.);}`,
  cyber: `void main(){vec2 o=p;slot(o);float c1=min(1.,ST.x),open=1.-c1,b=min(min(o.x-R.x-SX*.5-PL,R.x+R.z+SX*.5+PL-o.x),min(o.y-R.y,R.y+R.w-o.y)),t=tx(q),F=ST.y;vec2 g=bl(q);
vec3 c=cp*(.86+.3*f(vec2(o.x*.25,o.y*5.)));c*=1.-c1*(.25+.35*hs(ID+lay*4.));c+=vec3(.5)*(1.-smoothstep(0.,2.4,abs(b-1.6)))*.20;c*=smoothstep(0.,2.4,ed)*.7+.3;c+=vec3(.55,.6,.7)*(1.-smoothstep(0.,1.6,abs(o.y-SL.x-2.4)))*mix(.07,.22,c1);vec4 bk=vec4(0.,0.,0.,smoothstep(-34.,0.,box(o-vec2(0.,12.),R))*.55);
float fl=F<=0.?1.:F>=.98?0.:(sin(F*150.)+sin(F*97.+1.)>-.3+F*2.4?1.6-F:.04);float cut=c1<=0.?1.:(c1>.7?0.:(sin(c1*60.)>-.2?.8:.15));float lv=(.46+.03*sin(T*2.+ID*1.7)+.50*K*open+.50*PU*open+.18*ST.z)*fl*cut;
c+=ca*(g.x*.42+g.y*.50)*lv*open;float d=tx(q-vec2(1.6,1.6))-tx(q+vec2(1.6,1.6));vec3 gs=mix(c*1.25+.03,vec3(.40,.43,.48),.42*t)+(max(0.,-d)*.5-max(0.,d)*.12)*open;float so=smoothstep(.62,.95,F);c*=1.-smoothstep(.1,.9,F)*.45*smoothstep(-10.,40.,bad(q)+(f(o*.7)-.5)*60.);float tb=smoothstep(.12,.5,t)*(1.-.75*c1)*(1.-so);c=mix(c,gs,tb);vec3 hot=mix(ca,vec3(1.),smoothstep(.45,1.,t)*(.22+.62*lv));c=mix(c,hot,tb*clamp(lv*1.1,0.,1.));
float jd=jaw(o),on=W<=0.?0.:(W<.55?1.:1.)*(1.-smoothstep(W*1.5-.02,W*1.5,mid(o)+.0));on*=W>0.&&W<.5?(sin(W*190.)>-.5?1.:.35):1.;float in_=smoothstep(0.,3.,min(o.x-R.x-18.,R.x+R.z-18.-o.x));float tu=(1.-smoothstep(3.6,5.2,jd))*in_*max(K*step(.98,K),step(.001,W));vec3 tc=mix(vec3(.36,.39,.45)+.3*(1.-smoothstep(0.,1.4,abs(jd-2.2))),mix(cz,vec3(1.),1.-smoothstep(.5,3.4,jd)),on);c=mix(c,tc,tu);float gl=(exp(-jd/9.)*.8+exp(-jd/48.)*.42)*on*in_;c+=cz*gl*(.30+.9*c);
c*=1.-.62*DM;float ob=max(0.,-b);bk.rgb+=cz*smoothstep(38.,0.,ob)*exp(-ob/40.)*exp(-min(abs(o.y-J.x),abs(o.y-J.y))/60.)*.5*step(.001,W)*smoothstep(.5,1.,W)*(.5+.5*f(o*1.7));bk.rgb+=ca*exp(-ob/50.)*g.y*.0;
float sk=step(.982,w(vec2(o.x*.42+floor(T*30.)*37.,o.y*.42+floor(T*30.)*11.)));bk=over(bk,vec4(cz*.6+.5,1.)*sk*P.z*(1.-smoothstep(20.,70.,jd)));c+=(cz*.5+.7)*P.z*(sk*(1.-smoothstep(8.,60.,jd))+exp(-jd/7.)*step(.35,f(vec2(o.x*1.3,T*300.))));vec4 r=over(bk,vec4(c,1.)*smoothstep(-1.,1.,b));gl_FragColor=r*min(1.,I*2.);}`,
};

module.exports = { VERT, frag: (mat) => COMMON + (FRAG[mat] || FRAG.paper) };
