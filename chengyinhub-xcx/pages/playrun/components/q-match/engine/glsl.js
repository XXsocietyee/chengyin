'use strict';
// 连线的着色器，搬自原型 kinds/match/kind.js。一块料子 = 四条边的距离取最近：side 0 左边整张，1 右边一条。
// 只改了：画布多宽由外面给（XX 茬口、R1 右边，原来写死 390 宽的数）；tr 让一条的字和它落在哪一行分开
// （原型里知道哪条配哪行，这里不知道，对上以后才把纹理接到那一行）；没用到的几个量去掉。
// 相纸的水纹只留反光，不再推着纸和字晃。相纸多一样 nb：上面那条在哪（xy，相对这一条）、它的影子落在这一条上多重（z）、漂开的缝里垫多实的一片纸（w，只画垫纸那一遍给）。
const VS = 'attribute vec2 a;uniform vec2 S;uniform vec4 V;varying vec2 p;void main(){p=V.xy+(a*.5+.5)*V.zw;vec2 q=p/S*2.-1.;gl_Position=vec4(q.x,-q.y,0.,1.);}';
const HEAD = `precision highp float;varying vec2 p;uniform sampler2D NZ,X,E;uniform vec2 XZ,O,Cc;uniform vec4 dr[8];uniform float side,rot,H,Nn,hm,T,lt,up,al,fa,gap,fl,cw,mode,XX,R1,tr;uniform vec2 fc;uniform vec4 nb;uniform float RR[6],NR[6],BD[6],BL[6],WT[6],TS[6],CY[6],FL[6];uniform vec3 ck,ca,cp,ci,cg,cr;
const float L0=16.;float rr,nr,bd,bl,wt,ts,cy,fk;
float f(vec2 q){return texture2D(NZ,q/512.).r;}float w(vec2 q){return texture2D(NZ,(floor(q)+.5)/512.).a;}
float se(float y){return (texture2D(E,vec2(fract(y/H),.5)).r-.5)*64.;}float he(float x){return (texture2D(E,vec2(x/(R1+52.),.5)).a-.5)*64.;}
vec4 over(vec4 a,vec4 b){return b+a*(1.-b.a);}
vec2 un(vec2 v){v-=O;float c=cos(rot),s=sin(rot);v-=Cc;v=vec2(c*v.x+s*v.y,c*v.y-s*v.x);return v+Cc;}
void pick(float k){rr=RR[0];nr=NR[0];bd=BD[0];bl=BL[0];wt=WT[0];ts=TS[0];cy=CY[0];fk=FL[0];if(side<.5)for(int i=1;i<6;i++)if(float(i)==k){rr=RR[i];nr=NR[i];bd=BD[i];bl=BL[i];wt=WT[i];ts=TS[i];cy=CY[i];fk=FL[i];}}
float row(vec2 q){return side<.5?clamp(floor(q.y/H),0.,Nn-1.):hm;}
float seam(vec2 q,float hl,float ext){float y=q.y-row(q)*H,z=(y-cy)/(H*.34);float g=q.x-XX-se(q.y);g=side<.5?g:-g;return g-bl*exp(-z*z)-hl*ext;}
float outer(vec2 q){float a=side<.5?L0-q.x+OUT(q.y,9.):q.x-R1+OUT(q.y,200.);return a;}
float tb(vec2 q,float h2,float ext){float hx=he(q.x),a,b;if(side<.5){a=hx-q.y;b=q.y-Nn*H-hx;}else{a=hm*H+hx-q.y;b=q.y-(hm+1.)*H-hx;if(hm>.5)a-=h2*ext;if(hm<Nn-1.5)b-=h2*ext;}return max(a,b);}
float nosh(vec2 q,float r,float h2){float a=side<.5?0.:smoothstep(3.,-3.,q.x-XX-se(q.y))*r;float y=q.y-(hm+.5)*H;float b=side<.5?0.:smoothstep(H*.5-3.,H*.5+3.,abs(y))*h2;return 1.-max(a,b);}
float rec(vec2 q,float n){float y=q.y-row(q)*H;return smoothstep(0.,1.,(rr-length(vec2(q.x-XX,(y-cy)*1.15))-n*44.)/50.);}
float fin(vec2 q,float n){return fa<=0.?0.:smoothstep(0.,1.,(fa-distance(q,fc)-n*60.)/70.);}
vec2 tx(vec2 q){float k=row(q);vec2 u=vec2(q.x-(side<.5?L0:XX)-ts,q.y-k*H);return u.x>0.&&u.x<cw&&u.y>1.&&u.y<H-1.?texture2D(X,vec2(u.x+(side<.5?0.:cw),u.y+(k+tr)*H)/XZ).ra:vec2(0.);}
float cell(vec2 q,float hl){float k=row(q),y=q.y-k*H;float a=side<.5?L0-q.x:q.x-R1,b=seam(q,hl,400.),c=max(-y,y-H);vec2 v=vec2(max(a,b),c)+CR;return length(max(v,0.))+min(max(v.x,v.y),0.)-CR;}
`;
const MAT = {
  // 相纸：在药水里一起显影
  stardust: [`#define OUT(y,s) 0.
#define CR 2.
`, `vec2 rip(vec2 q){vec2 o=vec2(0.);for(int i=0;i<8;i++){vec4 d=dr[i];float a=T-d.z;if(d.w<=0.||a<0.||a>3.)continue;vec2 v=q-d.xy;float r=length(v)+.01,x=r-a*300.;o+=v/r*cos(x*.08)*exp(-x*x/4600.)*exp(-a*1.6)*d.w;}return o;}
void main(){vec2 oo=rip(p),q=un(p);pick(row(q));float n=f(q*1.1),r=smoothstep(0.,1.,(rr-length(vec2(q.x-XX,q.y-row(q)*H-cy))*.42-n*190.+40.)/420.),h2=fin(q,n);float o_=outer(q),d=max(max(o_,tb(q,h2,8.)),seam(q,r,9.)),e=max(max(o_,tb(q,h2,60.)),seam(q,r,60.));vec2 qs=un(p-vec2(0.,8.+16.*up));vec4 o=vec4(0.,0.,0.,smoothstep(18.+24.*up,-18.,max(max(outer(qs),tb(qs,h2,60.)),seam(qs,r,60.)))*.5*nosh(qs,r,h2));vec2 qu=q-nb.xy;
if(nb.w>0.){float xo=max(max(XX+se(q.y)-q.x,q.x-R1),max(XX+se(qu.y)-qu.x,qu.x-R1));gl_FragColor=vec4(cp,1.)*smoothstep(0.,-2.,xo)*smoothstep(5.,3.,q.y-hm*H-he(q.x))*smoothstep(-5.,-3.,qu.y-hm*H-he(qu.x))*nb.w*al;return;}
float l=.13+.17*f(q*.17+40.)+.05*f(q*1.4);for(int i=0;i<7;i++){float k=float(i);vec2 c=vec2(L0,0.)+vec2(R1-L0,Nn*H)*vec2(fract(k*.377+.11),fract(k*.618+.2));float a=26.+56.*fract(k*.29);l+=(1.-smoothstep(a-8.,a+3.,distance(q,c)))*(.04+.09*fract(k*.71));}
float ce=cell(q,r),inn=smoothstep(-11.,-13.,ce);vec2 t=tx(q);float tl=l+t.g*.32;tl=mix(tl,1.,smoothstep(.28,.72,t.r));float s0=1.-mix(smoothstep(.25,.75,t.r),t.g*.40,bd)*.88,s1=mix(1.,tl,inn),dv=clamp(r*1.3-s1*.3*(1.-r),0.,1.),sn=mix(s0,s1,dv);
float sd=abs(q.x-XX-se(q.y));sn=mix(sn,.40,clamp(bd*smoothstep(190.,0.,sd+(n-.5)*150.)*(.5+.6*n),0.,1.)*.8);sn+=(w(q)-.5)*(.045+.06*dv);if(side<.5){float ky=abs(q.y-floor(q.y/H+.5)*H);sn-=(1.-dv)*step(H*.5,q.y)*step(q.y,Nn*H-H*.5)*(1.-smoothstep(.4,1.4,ky))*.22;}
vec3 c=cp*sn*(.97+.05*f(q*.35+vec2(T*3.,T*2.)));c=mix(c,vec3(1.),smoothstep(-4.,-1.,e)*.35*(1.-smoothstep(0.,1.,inn*dv)));c=mix(c,cp,smoothstep(-7.,-3.,e+(f(q*3.)-.5)*5.)*dv);
float sp=max(0.,dot(oo,vec2(-.55,-.83)));c+=sp*sp*.42;c-=max(0.,dot(oo,vec2(.55,.83)))*.13;if(nb.z>0.){qu.y-=8.;c*=1.-smoothstep(18.,-18.,max(max(XX+se(qu.y)-qu.x,qu.x-R1),qu.y-hm*H-he(qu.x)))*.5*nb.z*(1.-h2);}gl_FragColor=over(o,vec4(c,1.)*smoothstep(1.,-1.,d))*al;}`],
  // 纸：返潮，两边长到一起
  paper: [`#define OUT(y,s) (f(vec2(s,(y)*3.1))-.5)*11.
#define CR 3.
`, `void main(){vec2 q=un(p);pick(row(q));float n=f(q*.9),n2=f(q*3.7),n3=f(q*1.9+40.),r=rec(q,n*.8),h2=fin(q,n);float o_=outer(q);float d=max(max(o_,tb(q,h2,13.)),seam(q,r,15.)),e=max(max(o_,tb(q,h2,60.)),seam(q,r,60.));
vec2 qs=un(p-vec2(0.,7.+15.*up));float sh=max(max(outer(qs),tb(qs,h2,60.)),seam(qs,r,60.));vec4 o=vec4(0.,0.,0.,smoothstep(12.+22.*up,-20.,sh)*(.27+.06*up)*nosh(qs,r,h2));
vec3 hi=mix(cp,vec3(1.),lt>.5?.88:.24),c=cp*(1.+(f(q*.5)-.5)*.09+(f(vec2(q.x*.35,q.y*1.9))-.5)*.05);c=mix(c,hi,smoothstep(-7.-n3*9.,0.,e)*.92);
float rl=side<.5?q.x-31.:R1-13.-q.x,ln=max(1.-smoothstep(.6,1.8,abs(rl)),.55*(1.-smoothstep(.3,1.2,abs(rl-6.))));float ky=abs(q.y-floor(q.y/H+.5)*H),kn=step(H*.5,q.y)*step(q.y,Nn*H-H*.5)*(1.-smoothstep(.3,1.3,ky))*step(6.,rl)*(side<.5?1.:h2);c=mix(c,cr,max(ln*.55,kn*.36));
float sd=side<.5?XX+se(q.y)-q.x:q.x-XX-se(q.y);float z=(q.y-row(q)*H-cy)/(H*.62);float v=wt*1.12-length(vec2(max(sd,0.),z*H*.62*.62))-(n3-.5)*38.-(n2-.5)*7.,wo=clamp(wt/26.,0.,1.);float wm=smoothstep(-5.,22.,v)*wo;c*=mix(vec3(1.),lt>.5?vec3(.94,.925,.89):vec3(.70,.69,.68),wm*.9);c*=1.-exp(-max(v,0.)/7.)*step(0.,v)*.10*wo;
vec2 t=tx(q);float tk=smoothstep(.30,.70,t.r+(n2-.5)*.32*r);c=mix(c,ck,t.g*.16*r*(1.-tk));c=mix(c,ck,tk*(mix(.82,.98,r)-.28*bd*wm));c=mix(c,ck,bd*wm*t.g*.30);
gl_FragColor=over(o,vec4(c,1.)*smoothstep(.8,-.8,d))*al;}`],
  // 石：铁屑被吸过去，咬住再灌金
  survival: [`#define OUT(y,s) (f(vec2(s,(y)*1.3))-.5)*13.
#define CR 3.
`, `float hh(vec2 q,float r,float h2){return max(max(outer(q),tb(q,h2,60.)),seam(q,r,60.))+(f(q*3.3)-.5)*3.;}
void main(){vec2 q=un(p);pick(row(q));float n1=f(q*.42),n2=f(q*3.3),r=rec(q,n1*.5),h2=fin(q,n1);float d=max(max(outer(q),tb(q,h2,8.)),seam(q,r,9.))+(n2-.5)*2.,e=hh(q,r,h2);vec2 qs=un(p-vec2(0.,8.+16.*up));vec4 o=vec4(0.,0.,0.,smoothstep(14.+24.*up,-18.,hh(qs,r,h2))*(.5+.1*up)*nosh(qs,r,h2));
float g=clamp((hh(q+vec2(1.6,2.),r,h2)-hh(q-vec2(1.6,2.),r,h2))*.24,-1.,1.),bv=smoothstep(-9.,-1.,e);float l=.84+n1*.22+(n2-.5)*.17+(w(q)-.5)*.07-smoothstep(.74,.86,f(q*1.7+60.)*.55+f(q*4.1+20.)*.45)*.20-g*bv*(lt>.5?.42:.95);
float ky=q.y-floor(q.y/H+.5)*H+(f(vec2(q.x,9.))-.5)*4.,kn=step(H*.5,q.y)*step(q.y,Nn*H-H*.5)*(1.-h2);if(side<.5)l+=kn*(smoothstep(2.4,.8,abs(ky-2.2))*.16-smoothstep(2.6,.8,abs(ky))*.42);vec3 c=cp*l;
vec2 t=tx(q);float t1=tx(q-vec2(1.5,1.7)).r,tk=smoothstep(.32,.68,t.r+(n2-.5)*.2);c*=1.-max(0.,t1-t.r)*(lt>.5?-.25:.55);vec3 au=cg*(.84+.32*f(q*2.1)+max(0.,t.r-t1)*.3);c=mix(c,mix(ci,au,r),tk*.94);
float gs=smoothstep(5.2,1.6,abs(q.x-XX-se(q.y))+(f(q*2.3)-.5)*7.)*r;gs=max(gs,(side<.5?step(row(q)*H,q.y)*step(H*.5,q.y)*step(q.y,Nn*H-H*.5):(hm>.5&&q.y<hm*H+H*.5||hm<Nn-1.5&&q.y>hm*H+H*.5?1.:0.))*smoothstep(4.6,1.4,abs(q.y-floor(q.y/H+.5)*H-he(q.x)*(side<.5?0.:1.))+(f(q*2.3+30.)-.5)*6.)*h2);c=mix(c,au*1.06,gs);
vec4 z=over(o,vec4(c,1.)*smoothstep(1.,-1.,d));
if(side>.5&&nr>0.){float x0=XX+se(q.y),x1=x0+mix(-gap,0.,0.);vec2 pa=vec2(XX-gap-7.,hm*H+cy),pb=vec2(XX+7.,hm*H+cy),va=q-pa,vb=q-pb;float ta=atan(va.y,va.x),tb_=atan(vb.y,vb.x),la=length(va),lb=length(vb);float ps=mode>.5?ta-tb_:mode<-.5?ta+tb_:(la<lb?ta:tb_);
float bn=abs(fract(ps*20./6.28318+(f(q*.8)-.5)*.3)-.5)*2.,gr=smoothstep(.55,.95,bn+(w(q*.6)-.5)*.8)*step(.38,w(q*.5+31.));float fa_=exp(-min(la,lb)/(22.+34.*nr));if(mode<-.5)fa_*=smoothstep(1.,14.,abs(la-lb));z=over(z,vec4(ck,1.)*min(1.,gr*fa_*1.9)*nr*(1.-tk));}
gl_FragColor=z*al;}`],
  // 灯牌：通电，一圈灯管接通
  cyber: [`#define OUT(y,s) 0.
#define CR 15.
`, `void main(){vec2 q=un(p);pick(row(q));float r=rec(q,.25);float o_=outer(q),d=max(max(o_,tb(q,0.,0.)),seam(q,r,9.));vec2 qs=un(p-vec2(0.,8.+14.*up));vec4 o=vec4(0.,0.,0.,smoothstep(18.+22.*up,-18.,max(max(outer(qs),tb(qs,0.,0.)),seam(qs,r,60.)))*.55*nosh(qs,r,0.));
float ce=cell(q,r),tk=abs(ce+13.),y=q.y-row(q)*H,sd=abs(q.x-XX-se(q.y));float hot=nr*exp(-max(sd-14.,0.)/26.)*fl,li=max(r,hot)*fk;float gw=(exp(-tk/11.)*.60+exp(-tk/52.)*.34)*li;
float n=f(vec2(q.x*.25,q.y*5.));vec3 c=cp*(.84+.32*n);float bv=smoothstep(-4.,-1.,max(max(o_,tb(q,0.,0.)),seam(q,r,60.)));c+=bv*.10*(q.y<(row(q)+.5)*H?1.:.3);if(side<.5){float ky=q.y-floor(q.y/H+.5)*H,kn=step(H*.5,q.y)*step(q.y,Nn*H-H*.5);c*=1.-kn*smoothstep(2.4,1.,abs(ky))*.6;c+=kn*smoothstep(2.2,.8,abs(ky-2.4))*.10;}c+=ca*gw*(.26+.7*c);
float pr=clamp(1.-tk/5.,0.,1.),tb2=smoothstep(0.,.3,pr);c*=1.-.45*smoothstep(8.,2.,abs(cell(q-vec2(2.,4.),r)+13.))*(1.-tb2);vec3 gs=mix(cp*1.5+.05,vec3(.46,.48,.54),pr*pr*.8);c=mix(c,gs,tb2*.95);c=mix(c,mix(ca,vec3(1.),smoothstep(.2,.95,pr)*.9),tb2*li);
vec2 t=tx(q);float tr=r*fk;c+=ca*t.g*tr*.85;c=mix(c,mix(ci,vec3(1.),tr),smoothstep(.25,.75,t.r)*mix(.82,1.,tr)*(1.-.45*bd));vec4 z=over(o,vec4(c,1.)*smoothstep(1.,-1.,d));
if(side>.5&&nr>.3&&gap>1.){float x0=XX-gap+se(q.y),u=(q.x-x0)/max(gap,1.);for(int i=0;i<3;i++){float k=float(i),tt=floor(T*26.+k*5.),yy=H*(.18+.32*k)+(fract(sin(tt*12.98+k)*437.5)-.5)*30.;float j=(f(vec2(u*50.+tt*37.,tt*11.+k*90.))-.5)*30.*sin(clamp(u,0.,1.)*3.1416),h=y-yy-j,s=step(.5,fract(sin(tt*78.2+k*3.)*437.5))*smoothstep(.3,.9,nr)*smoothstep(-.12,.05,u)*smoothstep(1.12,.95,u);z.rgb+=(mix(ca,vec3(1.),.75)*exp(-abs(h)/1.5)+ca*exp(-abs(h)/10.)*.6)*s;}}
gl_FragColor=z*al;}`],
};
const frag = (look) => { const [a, b] = MAT[look] || MAT.stardust; return `${a}${HEAD}${b}`; };

module.exports = { VS, frag };
