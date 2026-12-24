// 末世那张会动的桌面：铁皮上的雨水往低处流，书落下震起水珠和锈粉、掀一下枯叶，合上时灰往外扑。
// 从网页 book-bg.js（85bab4f3）整段搬来，接在桌面着色器里，和影子、灯一遍算完。地图那一屏没搬。
// 比网页省的地方，看不出差别：书底下的桌面不算；飞的细东西每格只看自己那一粒；枯叶、灰只在它们到得了的地方算。uLt 是轻一档：雨、灰、叶子都还在，雨少两层，灰粗一点
/* 着色器里的注释（写在字符串里会跟着进包，搬出来；「」是它说的那一段的开头）
   「uniform vec4 uBr;」落下以后几秒、盖到底以后几秒（没到是 -1）、钟、活不活
   「float bh(vec2 p){p=fract」屏宽、屏高、那口气走到哪、标题在哪一行
   「vec3 away(vec2 p){float 」离合着的那本多远、往哪边是外面
   「float specks(vec2 p,floa」被压出去的细东西：从书边往外飞、被空气拖慢、落下来躺住。每层一圈，每格一粒。返回亮度
   「float a=atan(q.y,q.x)/6.」这一圈还没飞到这儿
   「vec3 wave(float d,float 」一圈波：从书的边上往外走。x 推多少、y 这儿是上坡还是下坡、z 波走到这儿没有
   「vec3 run(vec2 p,float T,」往下走的一滴：走走停停，后面拖一道水痕。xy 离水珠中心多远（按半径算），z 是不是水
   「if(uBg.w>1.5||dry>.5){」停着时用：往下走的不画（survival-rest.js）；uBg.w 给 3 只画灯和影子
   「b.z=1.-min(1.,r.z2.);flo」流过的地方，小水珠被带走
   「float tt=smoothstep(17.,」标题那一行不挂水珠，不然像多了一点 */
module.exports = `uniform vec4 uBg;uniform vec4 uBr;float dry=0.;
float bh(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*7.13+p.y);}
float bn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(bh(i),bh(i+vec2(1.,0.)),f.x),mix(bh(i+vec2(0.,1.)),bh(i+1.),f.x),f.y);}

vec3 away(vec2 p){float r=uB.w+uB.z;vec2 b=vec2(uB.x+uB.z,(uB.y+uB.z)*.5)-r,c=p-vec2(0.,(uB.y+uB.z)*.5),o=c-clamp(c,-b,b);float l=length(o);return vec3(l-r,o/max(l,1e-3));}

float specks(vec2 p,float t,float n,float reach,float up,float sz){float s=0.;vec2 c=p-vec2(0.,(uB.y+uB.z)*.5),b=vec2(uB.x+uB.z,(uB.y+uB.z)*.5);for(int j=0;j<6;j++){float J=float(j),v=.45+.13*J,air=min(t,1.5*up*v),z=max(0.,150.*up*v*air-100.*air*air);vec2 q=c+vec2(0.,z*.42);float R=length(q),far=reach*v*(1.-exp(-t*3.4));vec2 u=abs(q)/max(R,1e-3);if(uLt>.5&&mod(J,2.)>.5)continue;float o=R-min(b.x/max(u.x,1e-3),b.y/max(u.y,1e-3));if(o>far+10.||o<far*.18-8.)continue;float a=atan(q.y,q.x)/6.28318*n+J*.37;{float id=floor(a),w=mod(id,n),h=bh(vec2(w,J*7.+3.)),g=bh(vec2(w+31.,J*5.+1.)),th=(id+.2+.6*h-J*.37)/n*6.28318;vec2 d=vec2(cos(th),sin(th));float e=min(b.x/max(abs(d.x),1e-3),b.y/max(abs(d.y),1e-3)),D=e-3.+reach*(.18+.82*g*g)*v*(1.-exp(-t*3.4)),r=sz*(.55+.9*h*h);float l=length(q-d*D);s+=smoothstep(r+.55,r-.35,l)*(.35+.65*g)*step(.18,h);}}return s*smoothstep(0.,.05,t);}

vec3 wave(float d,float t,float sp,float amp,float dec){if(t<=0.||t>2.6)return vec3(0.);float r=t*sp*(1.-.12*t),w=20.+r*.20,x=(d-r+w*.6)/w,e=exp(-x*x)*exp(-t*dec)*smoothstep(-6.,10.,d+t*60.),a=(d-r)*.125;return vec3(sin(a)*e*amp,cos(a)*e,e);}

vec3 run(vec2 p,float T,float s,float k){p/=s;float i=floor(p.x),h=bh(vec2(i,k)),v=T*(.22+.34*h);v+=.16*sin(v*7.+h*20.);float y=p.y/3.6-v+h*9.,j=floor(y),n=bh(vec2(i,j)+k*3.);if(n<.52)return vec3(0.);float x=fract(p.x)-.5-(n-.76)*1.3-.05*sin(p.y*2.1+n*30.)-.03*sin(p.y*5.3),dy=(fract(y)-.72)*3.6,r=.075+.060*fract(n*17.);vec2 d=vec2(x,dy*(dy<0.?.62:.95))/r;float m=smoothstep(1.,.72,length(d)),tr=smoothstep(.75,.25,abs(x)/r*1.7)*step(dy,0.)*smoothstep(-2.3,-.1,dy)*.55;return m>.02?vec3(d,m):vec3(x/r*1.6,0.,tr);}
vec3 bead(vec2 p,float s,float k){p/=s;vec2 i=floor(p),o=vec2(bh(i+k),bh(i+k+19.))*.5+.25;float n=bh(i+k+47.),r=.10+.16*n*n;vec2 d=(p-i-o)/r;return vec3(d,smoothstep(1.,.7,length(d))*step(.74,n));}
vec3 wet(vec3 c,vec2 q,vec3 d,float g){if(d.z<=0.)return c;vec3 b=texture2D(uT,q-d.xy*3.2/uBr.xy).rgb;float hi=smoothstep(.34,.12,length(d.xy-vec2(-.36,-.42))),lo=smoothstep(.45,1.,dot(d.xy,vec2(.6,.72)))*.5,ed=smoothstep(.55,1.,length(d.xy));vec3 w=b*(1.16-.52*ed)+vec3(.10,.115,.13)*lo+vec3(.62,.69,.74)*hi*.42;return mix(c,w,d.z*g);}
vec3 leaf(vec3 c,vec2 x){float a=uBg.x,b=uBg.y,e=a>0.?1.-exp(-a*3.6):0.,f=b>0.?1.-exp(-b*3.2):0.,z=(a>0.&&a<.8?26.*sin(a/.8*3.1416)*(1.-.4*a):0.)+(b>0.&&b<.9?34.*sin(b/.9*3.1416)*(1.-.4*b):0.),an=.55+.42*e+.62*f+.010*z*sin(a>0.&&a<1.?a*13.:b*12.);vec2 o=vec2(uBr.x*.775+11.*e+20.*f,uBr.y*.688+7.*e+17.*f);float S=25.*(1.+z*.006),A=cos(an),B=sin(an);if(length(x-o)>S*1.7+max(z,0.)*1.3+8.)return c;
for(int i=0;i<2;i++){vec2 p=x-o-(i==0?vec2(.72,.97)*(z+2.2):vec2(0.,-z*.45));p=vec2(A*p.x+B*p.y,-B*p.x+A*p.y)/S;float sf=i==0?.10+z*.012:.045,u=p.x,w=.43*(1.-u*u)*(1.-.32*u)*(1.+.10*sin(u*31.+sign(p.y)*1.3))*step(abs(u),1.)+.0,k=p.y-.07*sin(u*2.6);float m=smoothstep(sf,-sf*.3,abs(k)-w)*step(abs(u),1.02);float st=smoothstep(.040,.015,abs(k+.02))*step(-1.42,u)*step(u,-.8);m=max(m,st);
if(i==0)c*=1.-.62*m/(1.+z*.03);else{float v=smoothstep(.05,.0,abs(k))+.5*smoothstep(.10,.02,abs(fract((u-abs(k)*.9)*4.6)-.5)*.7)*smoothstep(.0,.1,abs(k));vec3 l=mix(vec3(.30,.165,.070),vec3(.47,.29,.12),bn(p*5.+3.))*(k<0.?1.18:.80)*(.86+.3*bn(p*vec2(3.,9.)+8.));l+=vec3(.12,.08,.035)*v*.7;l*=1.-.35*smoothstep(.16,.0,w-abs(k));c=mix(c,l,m);}}return c;}
vec3 bg(vec2 q){vec2 x=q*uBr.xy;vec3 c=texture2D(uT,q).rgb;if(uBg.w<=0.)return c;float T=uBg.z;vec3 a=away(vP.xy),w=wave(a.x,uBg.x,520.,1.,1.4)+wave(a.x,uBg.y,420.,1.,1.7);vec2 y=x+vec2(0.,w.z*14.*abs(sin(a.x*.12-uBg.x*30.)));
vec3 r=run(y,T,74.,3.),s=vec3(0.),b=s,e=bead(y+7.,37.,5.);if(uLt<.5){s=run(y+vec2(23.,90.),T*1.25,49.,8.);b=bead(y,19.,2.);}if(uBg.w>1.5||dry>.5){r=vec3(0.);s=r;}b.z*=1.-min(1.,r.z*2.);float tt=smoothstep(17.,34.,abs(x.y-uBr.w));r.z*=tt;s.z*=tt;b.z*=tt;e.z*=tt;c=wet(c,q,b,.5);c=wet(c,q,e,.85);c=wet(c,q,s,.8);c=wet(c,q,r,1.);c*=1.+w.y*dot(a.yz,normalize(L.xy))*.42;return leaf(c,x);}
vec3 bgd(vec3 c){if(uBg.w<=0.)return c;float t=uBg.x,o=uBg.y;vec3 a=away(vP.xy);if(a.x<-3.||a.x>300.)return c;
if(t>0.&&t<1.3){float s=specks(vP.xy,t*1.25,54.,120.,1.7,1.35),p=specks(vP.xy+3.,t,110.,190.,.8,.9);c=mix(c,vec3(.44,.225,.115),min(1.,p*(1.-smoothstep(.5,1.3,t))*.75));c+=vec3(.66,.72,.77)*s*(1.-smoothstep(.35,.8,t))*.72;}
if(o>0.&&o<2.3){float r=170.*(1.-exp(-o*2.5));if(a.x<r+118.){float n=bn(vP.xy*.021+a.yz*-o*1.1)*.6+bn(vP.xy*.055+a.yz*-o*2.+7.)*.4,z=smoothstep(r+56.,r*.12,a.x+(bn(mat2(.8,.6,-.6,.8)*vP.xy*.026+a.yz*-o*.9+3.)*.5+(uLt>.5?.25:bn(mat2(.6,-.8,.8,.6)*vP.xy*.061+a.yz*-o*1.6)*.32+bn(vP.xy*.14+9.)*.18)-.5)*120.)*exp(-o*2.1)*smoothstep(0.,.06,o)*(.35+1.1*n)*(.6+.4*bn(vP.xy*.6));c=mix(c,vec3(.40,.38,.345),min(.6,z*.72));}c=mix(c,vec3(.60,.55,.46),min(1.,specks(vP.xy,o,128.,230.,1.,.85)*(1.-smoothstep(.9,2.1,o))*.5));}return c;}
`;
