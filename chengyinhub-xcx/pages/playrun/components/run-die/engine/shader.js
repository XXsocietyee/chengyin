/* 着色器原文照搬原型 die.js 的 FSH，只换了外面的矩阵名和求导：手机没有 OES_standard_derivatives 时，用骰子在屏幕上的大小估一个描边宽度。 */
const VS = 'attribute vec3 position,normal;attribute vec2 uv;uniform mat4 modelMatrix,vp;attribute vec3 top;attribute float num,seam;varying vec3 o,n,wn,w;varying vec2 q,ld;varying float f,e;void main(){vec3 u=mat3(modelMatrix)*top,r=mat3(modelMatrix)*cross(top,normal),D=vec3(-.35,.9,-.5);vec2 g=vec2(dot(r,D),dot(u,D));ld=g/max(length(g),.001);o=position;n=normal;q=uv;f=num;e=seam;wn=normalize(mat3(modelMatrix)*normal);vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;gl_Position=vp*p;}';
const BODY = `uniform float aaq;uniform vec3 cameraPosition;
varying vec3 o,n,wn,w;varying vec2 q;varying vec2 ld;varying float f,e;uniform sampler2D map,oa,ob;uniform float face,mx,hasO,t,dk,kind,heat,lit,rn,ro,rf,sm,fill,front,dimN,gold,lk,cv,au,gild,burn,ash,lw,cool,own,cr,sw,op,low;uniform vec3 lp;uniform vec3 eye,fn,base,ink,edge,glow,res,key,lc,gm;
float H(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);}
float N3(vec3 p){vec3 i=floor(p),u=fract(p);u=u*u*(3.-2.*u);return mix(mix(mix(H(i),H(i+vec3(1,0,0)),u.x),mix(H(i+vec3(0,1,0)),H(i+vec3(1,1,0)),u.x),u.y),mix(mix(H(i+vec3(0,0,1)),H(i+vec3(1,0,1)),u.x),mix(H(i+vec3(0,1,1)),H(i+vec3(1,1,1)),u.x),u.y),u.z);}
float at(vec2 p){vec2 c=vec2(p.x/.64+.5,.5-p.y/.8);if(c.x<.01||c.x>.99||c.y<.01||c.y>.99)return -1.;if(hasO>.5&&abs(f-face)<.5){float a=texture2D(oa,c).r*2.-1.,b=texture2D(ob,c).r*2.-1.;float g=N3(vec3(p*26.,3.))-.5;return mix(a,b,clamp(mx*1.6-.3+g*.6*(1.-abs(mx*2.-1.)),0.,1.))-.55*(1.-abs(mx*2.-1.))*(.35+g);}float i=floor(f-.5),kr=floor((i+.5)/5.);vec2 k=vec2(i-kr*5.,kr);return texture2D(map,(k+c)/vec2(5.,4.)).r*2.-1.;}
${''/* 掷出 20 时字缩一成、往上提一点，不贴着那一面的底边 */}
vec2 qc(vec2 p){return mix(p,(p+vec2(0.,.062))*1.1-vec2(0.,.092),cr);}
${''/* 金：随着转动和视线，从暗铜扫到亮白 */}
vec3 mtl(vec3 r,vec2 p){float a=.5+.5*sin(r.y*5.+r.x*3.5+p.y*6.+p.x*3.);a=a*a*(3.-2.*a);float sw=pow(max(0.,sin(t*.8-(p.x+p.y)*2.2)),30.);return (a<.5?mix(gm*vec3(.80,.70,.52),gm,a*2.):mix(gm,mix(gm,vec3(1.,.98,.9),.72),a*2.-1.))+sw*.35;}
float st4(vec2 p,float r){p=abs(p)/r;return smoothstep(0.,.22,1.-pow(p.x+.0001,.52)-pow(p.y+.0001,.52));}
void main(){vec3 N=normalize(n),V=normalize(eye-o),W=normalize(wn),L=normalize(key),VW=normalize(cameraPosition-w);float d=max(dot(W,L),0.),hm=.5+.5*W.y,fr=pow(1.-max(dot(W,VW),0.),3.);
float E=clamp(e,0.,1.);float me=(f>.5&&abs(f-face)<.5)?1.:0.;vec3 fc=fn*.795;float rad=length(o-fc),fo=smoothstep(-.35,.95,dot(normalize(o),fn));float go=smoothstep(front,front-.35,rad);
${''/* 幸运：第几面亮了几分；烧掉时从里面一块块化开，边上还红着 */}
float la=(f>.5&&f<5.5)?clamp(lk-f+1.,0.,1.):0.,kp=1.,em=0.;if(burn>.001){float bn=N3(o*6.+3.)*.62+N3(o*17.)*.38,bf=.17+burn*.66;kp=smoothstep(bf,bf+.05,bn);em=exp(-abs(bn-bf-.02)*26.)*smoothstep(1.,.8,burn);}
${''/* 刻痕：你那颗从头到尾都是这一套暗刻字，亮的只有停稳后朝人的那一面。换的是灯，不是字 */}
float cut=clamp(dimN*(1.-me*mix(1.,lit,own))*(1.-own*la*(1.-lit)),0.,1.);
float bloom=la*(1.-la)*4.,A=max(au*kp,me*lw),gs=max(au*kp*gild,lw);la=max(la*kp,me*lw)*(1.-.35*dimN*(1.-me));vec3 RV=reflect(-VW,W);
vec3 G=mix(mix(glow,gm,gs*.8),res,go);
${''/* 实心料：什么都不透，体量全靠明暗。料的底色自己定，配色只染一点；配色给的是深字，就用那个浅底，字才看得清 */}
float h=heat,lm=dot(base,vec3(.3,.59,.11)),dark=smoothstep(.2,.45,dot(ink,vec3(.3,.59,.11)));vec3 M,cold=vec3(.76,.86,1.);float gls=0.,pw=60.,rim0=0.;
if(kind<.5){M=vec3(.030,.032,.038);W=normalize(W+.05*(vec3(N3(o*3.),N3(o*3.+7.),N3(o*3.+13.))-.5));gls=1.;pw=150.;rim0=.85;}
else if(kind<1.5){vec3 ax=vec3(.577,.577,.577);float sd=smoothstep(.93,.70,abs(dot(normalize(n),ax))),ly=dot(o,ax)*17.,k=abs(fract(ly)-.5)*2.,fb=step(.80,N3(o*vec3(46.,9.,46.)+3.));M=vec3(.340,.300,.236)*mix(1.,(.34+.66*smoothstep(.0,.26,k))*(.88+.24*H(vec3(floor(ly),1.,1.))),sd)*(.94+.12*N3(o*70.))+fb*.018;gls=.04;pw=12.;rim0=.10;}
else if(kind<2.5){${''/* 磨痕顺着一个方向；漆从边上一块块掉，露出铁和一圈锈 */}vec2 g=f>.5?vec2(dot(q,vec2(.6,-.8)),dot(q,vec2(.8,.6))):vec2(o.y+o.x,o.z);float br=N3(vec3(g.x*95.,g.y*3.,f)),b2=N3(vec3(g.x*30.,g.y*1.6,f+9.)),ed=f>.5?max(-q.y,max(.866*q.x+.5*q.y,-.866*q.x+.5*q.y)):.3,ch=ed+(N3(vec3(q*13.,f+2.))-.5)*.10+(N3(vec3(q*42.,f))-.5)*.035,wo=smoothstep(.250,.258,ch),ru=smoothstep(.226,.250,ch)*(1.-wo*.75),sc=smoothstep(.80,.90,br)*smoothstep(.45,.7,b2);W=normalize(W+.10*(br-.5)*vec3(.8,.3,-.5));
M=mix(vec3(.128,.131,.137)*(.80+.40*br)*(.86+.28*b2),vec3(.250,.242,.232)*(.70+.60*br),max(wo,sc*.45));M=mix(M,vec3(.190,.098,.052),ru*.8);gls=.16+.22*wo;pw=22.;rim0=.30;}
else{float sp=H(floor(o*52.));M=vec3(.092,.102,.122)*(.84+.32*N3(o*5.))+.055*step(.90,sp)-.02*step(sp,.10);gls=.30;pw=42.;rim0=.38;}
${''/* 没亮的字：末世是旧铜，城市是冷灰带一点青；配色给深字的不动 */}
vec3 ik=mix(ink,kind>2.5?vec3(.60,.73,.77):vec3(.57,.40,.26),kind>1.5?dark*.9:0.)*(kind>.5&&kind<1.5?1.+.3*dark:1.);
M=mix(base*dk*.70*mix(vec3(1.),M/(kind>.5&&kind<1.5?vec3(.340,.300,.236):vec3(max(dot(M,vec3(.333)),.01))),kind>.5&&kind<1.5?.75:.35)*(.86+.24*N3(o*7.)),max(M+(base-vec3(lm))*.42,vec3(.012)),dark);
d=max(dot(W,L),0.);hm=.5+.5*W.y;fr=pow(1.-max(dot(W,VW),0.),3.);vec3 Hh=normalize(L+VW),SR=reflect(-VW,W);
${''/* 受光面、背光面、地上反上来的一点、贴地那圈压暗 */}
float sh=.24+.22*hm+1.15*d+.20*max(-W.y,0.);sh*=mix(.50,1.,smoothstep(0.,.55,w.y/low));vec3 C=M*sh;
C+=gls*(1.-.85*me*lit)*(pow(max(dot(W,Hh),0.),pw)*.75*vec3(1.,.985,.96)+cold*(smoothstep(.30,.62,SR.y)*smoothstep(1.,.70,SR.y)*.085+smoothstep(.86,.90,dot(SR,normalize(vec3(-.62,.62,.48))))*.22)*(kind<.5?1.:.25));
C+=cold*fr*rim0*(.10+.34*(.5+.5*W.x)+.12*hm)*(1.-.7*me*lit);
${''/* 滚的时候字烧到几分（只有末世用）：rf 是要停的那一面，用 rn；别的面用 ro */}
float bn1=f<.5?0.:abs(f-rf)<.5?rn:ro;
${''/* 每条棱同一套倒角：背光也有一道底，朝光的更亮 */}
{float bv=smoothstep(.12,.85,E),fa=clamp(.5+.5*dot(W,normalize(L+VW*.35)),0.,1.);vec3 ec=edge*.85+.22*dot(edge,vec3(.33));if(kind>2.5)ec=mix(ec,mix(ink,vec3(1.,.36,.72),.5),.7*smoothstep(.60,.80,N3(o*1.9+5.)));C+=ec*bv*(.085+.30*fa*fa)*(kind>.5&&kind<1.5?.72:1.);}
${''/* 棱上的金：每套一种长法 */}
float nk=0.;if(gs>.002){float gd=smoothstep(.05,.55,E);vec3 mz=mtl(RV,o.xy*1.5+o.z);if(kind<.5)C=mix(C,mz*.95,gs*gd*.9);else if(kind<1.5){float lf=smoothstep(.26,.44,N3(o*9.)*.75+N3(o*24.)*.25);C=mix(C,mz*(.84+.22*N3(o*30.)),gs*smoothstep(.0,.3,E)*lf);nk=smoothstep(.70,.76,N3(o*9.+2.)*.7+N3(o*33.)*.3);}
else if(kind<2.5){vec3 p=o*3.1;p+=.35*(N3(p*1.7)-.5);float v=smoothstep(.93,.985,1.-abs(2.*N3(p)-1.)),fl=.65+.5*N3(o*3.+vec3(0.,-t*.5,0.));C=mix(C,mix(gm,vec3(1.,.95,.7),.5*fl)*fl*1.1,gs*smoothstep(.35,.8,E+.35*(N3(o*13.)-.5)));nk=v;}
else{float pu=pow(.5+.5*sin(dot(o,vec3(5.,8.,3.))-t*3.),8.);C=mix(C,gm*(.75+.9*pu)+pu*.25,gs*smoothstep(.35,.75,E));}}
if(gs>.002&&kind<.5){vec3 g=o*13.,kk=floor(g),j=fract(g)-.5;float v=H(kk+11.);if(v>.80)nk=exp(-dot(j,j)*26.)*pow(.5+.5*sin(t*2.6+v*160.+dot(RV,vec3(9.))),4.)*1.6;}
${''/* 刻在面上的数 */}
if(f<.5)C+=vec3(1.,.42,.10)*em*au*.8;if(f>.5){float s=at(q),aa=max(FW(s,6.25),.004)*.75,inn=smoothstep(-aa,aa,s-.0);${''/* 刻进去：ld 是画面里的上。上边那道坎的影子落在字里，下边那道坎接住光，字外下沿再亮一线。太斜、太小看不清的地方收掉，不碎成点 */}float fd=1.-smoothstep(.06,.18,aa), ua=at(q+ld*.020),ub=at(q-ld*.011),ca=fd*inn*(1.-smoothstep(-.03,.13,ua)),wl=fd*inn*(1.-smoothstep(-.03,.05,ub)),lp=fd*(1.-inn)*smoothstep(-.04,.05,at(q+ld*.009));float il=dot(ink,vec3(.3,.59,.11));vec3 ig=mix(mix(ik,G,il<.4?1.:.35),vec3(1.),.12);float em0=clamp(.44+1.1*h,0.,1.);vec3 nc=mix(C*.45,ig,em0*(.78+.22*smoothstep(.0,.3,s)));nc=mix(nc,vec3(dot(nc,vec3(.3,.59,.11)))*vec3(.97,1.,1.06),cool*kp*(1.-lit*me));
vec3 ll=lc*(.72+.36*hm)*(1.+.35*h),mg=mtl(RV,q);if(kind>.5&&kind<1.5)mg*=.92+.20*N3(vec3(q*30.,2.));else if(kind>1.5&&kind<2.5){float fl=N3(vec3(q*9.-vec2(0.,t*.35),1.));mg=mix(gm*vec3(.95,.72,.5),mix(gm,vec3(1.,.96,.78),.75),smoothstep(.15,.8,fl))*1.05;}else if(kind>2.5)mg=mix(gm,vec3(1.,.97,.8),smoothstep(.05,.28,s)*.7)*1.04;vec3 lin=mix(ll,mg,A);float LN=0.,cw=max(cv,me*lw*1.1);
if(gs>.002)C=mix(C,mg,nk*gs*(1.-la)*smoothstep(-.12,-.42,s)*(kind<.5?1.:.8)*(1.-.8*lit));
if(la>.001){vec3 pl=mix(base*.42,vec3(.062,.052,.05),smoothstep(.10,.32,lm));C=mix(C,pl*sh+gm*(.018+.05*A)+C*.10*h,la*.94);
${''/* 刻线：从三个角往中间走，几颗幸运走多远；满了才合上 */}
float e1=-q.y,e2=.866*q.x+.5*q.y,e3=-.866*q.x+.5*q.y,ed=max(e1,max(e2,e3)),al=ed==e1?abs(q.x):ed==e2?abs(.866*q.y-.5*q.x):abs(.866*q.y+.5*q.x),tc=al/.45,co=smoothstep(1.-cw-.05,1.-cw,tc),wd=.009,ap=max(FW(ed,1.),.003),ln=0.;vec2 c1=q-vec2(0.,.41),c2=q-vec2(-.355,-.205),c3=q-vec2(.355,-.205);
if(kind<.5){ln=smoothstep(.006+ap,.006,abs(ed-.258))*co*.8;float r=.05+.075*min(cw,1.)*(.9+.1*sin(t*2.));ln=max(ln,max(st4(c1,r*1.25),max(st4(c2,r),st4(c3,r))));}
else if(kind<1.5){float rg=(N3(vec3(q*34.,4.))-.5)*.022;ln=smoothstep(ap*1.6,0.,abs(ed-.251+rg)-.017)*co*smoothstep(.07,.17,N3(vec3(q*20.,9.)));}
else if(kind<2.5){float rg=(N3(vec3(q*8.,f))-.5)*.05+(N3(vec3(q*30.,f))-.5)*.014;ln=smoothstep(ap*1.4,0.,abs(ed-.246+rg*.8)-.007-.006*A)*co;float v=smoothstep(.90,.98,1.-abs(2.*N3(vec3(q*6.5,f*3.))-1.))*smoothstep(-.10,-.3,s);ln=max(ln,v*smoothstep(.75-cw*.5,1.05-cw*.5,tc));}
else{ln=smoothstep(ap*1.3,0.,abs(ed-.252)-.006)*co;float pd=min(length(c1),min(length(c2),length(c3)));ln=max(ln,smoothstep(ap*1.3,0.,abs(pd-.026)-.008));ln=max(ln,smoothstep(ap,0.,abs(ed-.222)-.004)*smoothstep(1.-cw*.62,1.-cw*.62+.03,tc)*step(tc,.80));ln*=.8+.7*pow(.5+.5*sin(tc*7.+t*3.4+f),6.)*max(A,.25);}
LN=clamp(ln,0.,1.)*la*(1.-inn);C=mix(C,lin*(1.+.25*A),clamp(ln,0.,1.)*la*(1.-inn));C+=lin*exp(-clamp(-s,0.,1.)*6.)*(.05+.11*cv+.12*A)*la*(1.-inn);nc=mix(nc,lin,la);nc+=lc*bloom*.8;C+=lc*bloom*.25;}
C+=vec3(1.,.42,.10)*em*step(.002,max(clamp(lk-f+1.,0.,1.)*step(f,5.5),au*.5))*1.1;
C+=G*exp(-clamp(-s,0.,1.)*9.)*(.05+.16*h)*(1.-inn)*(1.-dimN)*(1.-la);C+=mix(G,vec3(1.),.15)*exp(-abs(s)*24.)*(kind<.5?1.35:kind<1.5?1.:kind<2.5?2.1:1.7)*(.13+.42*h)*(1.-lit)*own*(1.-bn1)*(1.-la)*step(.5,f);C*=1.-.34*smoothstep(-.16,.0,s)*(1.-inn);C*=1.-.62*h*(1.-lit)*(1.-inn)*smoothstep(-.62,-.04,s)*step(.35,dot(ink,vec3(.33)))*(1.-own*dimN);C=mix(C,mix(nc,mix(C*.30,ik*(.24+.52*sh)*(1.-.45*clamp(sm,0.,1.)*(1.-me)),mix(.42,.86,dark)),cut),inn);C*=1.-.80*ca*(1.-.6*lit*me);C+=(wl*.16+lp*.13)*(.45+.55*sh)*mix(vec3(1.),ik,.35)*(1.-lit*me);
${''/* 滚的时候数字自己烧着，不看灯在哪、也不跟着磕碰忽明忽暗；停稳后朝人那一面接上点亮的字，别的面停住以前已经暗好 */}
if(bn1>.001)C=mix(C,mix(G,vec3(1.,.93,.72),.78*smoothstep(-.02,.30,s))*(.96+.16*N3(vec3(q*34.,t*.8))),inn*bn1);
if(me>.5&&lit>.001){float hot=smoothstep(-.02,.34,s);float gr=kind<.5?.84+.32*N3(vec3(q*34.,t*.8)):kind<1.5?.86+.22*N3(vec3(q*vec2(60.,16.),1.)):kind<2.5?.74+.5*N3(vec3(q*20.,t*1.1)):1.;vec3 core=mix(mix(G,mg*1.15,lw*.55),vec3(1.),(kind>2.5?.86:.66)*hot*(1.-.30*go)*(1.-.35*gold))*(1.08+.12*gold)*gr;float o1=clamp(-s,0.,1.),bl=exp(-o1*7.)*.50+exp(-o1*2.4)*.13;C=mix(C,C*mix(.42,.24,lm),lit*(1.-inn));core/=mix(1.,max(1.,max(core.r,core.g)),gold);C=mix(C,core*(1.-.38*ca)+wl*.10,inn*lit);C+=G*bl*(1.-inn)*lit*(.8+.2*gr);C=mix(C,min(mg*1.12,vec3(1.)),LN*lw*lit);}
if(me>.5){float r2=dot(q-vec2(0.,-0.062),q-vec2(0.,-0.062));C+=G*fill*(exp(-r2*8.)*.08+.02);}}
${''/* 缝：光先从棱里漏出来，靠近那一面的最亮 */}
float se=pow(E,kind>2.5?2.4:1.5)*(sm*(.16+.84*fo)*(1.-.75*clamp(h*1.4-.3,0.,1.)*(1.-lit))+h*exp(-dot(o-lp,o-lp)*1.15)*(1.-lit)*.95);C+=mix(G,vec3(1.),kind>2.5?.55*smoothstep(.7,1.,E):.18*E)*se*(kind>2.5?1.05:.62);
C=mix(C,vec3(dot(C,vec3(.3,.59,.11)))*.62,ash);
${''/* 掷出 20（cr）：朝人的那一面压黑，数字自己亮、笔画粗一点、边上不带晕；光从那一面的三条边往外漏到旁边几面。sw 是扫过去的那道亮，只走别的面和棱，不从数字上过。这一段盖在最后，前面任何光都碰不到数字 */}
if(cr>.001){float e1=pow(E,1.3);vec3 wt=mix(G,vec3(1.),.72);
if(me>.5){float s=at(qc(q))+.05,aa=max(FW(s,6.25),.004)*.75,inn=smoothstep(-aa,aa,s),ed=max(-q.y,max(.866*q.x+.5*q.y,-.866*q.x+.5*q.y));C=mix(C,mix(base*.045+G*(.012+.10*smoothstep(.20,.30,ed)),mix(G,vec3(1.),.24+.62*smoothstep(.03,.34,s)),inn),cr);}
else{float nr=exp(-max(rad-.42,0.)*4.5),bd=exp(-pow(abs(dot(o,normalize(cross(fn,vec3(.3,.9,.1))))-(sw*3.-1.5))/.24,2.));C=mix(C,C*.8+G*nr*.75+wt*(e1*(.25+1.1*nr)+bd*(.30+.7*e1)),cr);}}
gl_FragColor=vec4(C,op);}`;
const fs = deriv => (deriv ? '#extension GL_OES_standard_derivatives : enable\nprecision highp float;\n#define FW(v,k) fwidth(v)\n' : 'precision highp float;\n#define FW(v,k) (aaq*k)\n') + BODY;
const GV = 'attribute vec3 position;uniform mat4 modelMatrix,vp;varying vec2 p;void main(){p=position.xz;gl_Position=vp*modelMatrix*vec4(position,1.);}';
/* 地上的影子：贴着地是收紧的一块实影，离地越高越大越淡，悬着的时候一直有。和网页 die.js 的 GF 同一条 */
const GF = 'precision highp float;varying vec2 p;uniform float k,y,so,lt,op;uniform vec3 c,s;void main(){float r=length(p);if(r>4.)discard;float a=1.+y*.5,sh=so*(exp(-r*r/(.62*a*a))*.75+exp(-r*r/(1.5*a*a))*.35)/(a*a);sh=max(sh,min(1.,so*1.9)*exp(-pow(r/.82,5.))*(1.-smoothstep(0.,.55,y)));sh=max(sh,min(.85,so*1.7)*smoothstep(.02,.4,y)*exp(-pow(r/(.80+.32*y),3.))/(1.+.42*y));float z=.75+y,l=z/pow(z*z+r*r,1.5)*.66*smoothstep(4.,1.6,r)*(.25+.75*smoothstep(.45,1.15,r))*k;gl_FragColor=vec4(s*sh+c*l,clamp(sh+l*lt,0.,1.))*op;}';
module.exports = {VS, fs, GV, GF};
