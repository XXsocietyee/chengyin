'use strict';
// 四种材料的着色器照搬原型 kinds/story/kind.js，只把写死的 390×844 换成 R（画布有多大），出画布上沿时淡出。
// 后面几段是原型用 CPU 逐点算的：笔迹、糊开、灯管取中线，搬到显卡上算。手机上逐点算会卡。
const VS = 'precision highp float;attribute vec2 a;varying vec2 p;uniform vec2 R;void main(){p=vec2(a.x*.5+.5,.5-a.y*.5)*R;gl_Position=vec4(a,0.,1.);}';
const COM = `precision highp float;varying vec2 p;uniform vec2 R;uniform sampler2D T,B,F,N;uniform float t,S,Y,G,lt,al,sv;uniform vec2 C;uniform vec2 hy,gp;uniform vec4 rp[6];uniform vec3 cb,ci,ck,ca,cn,ch;
float f(vec2 q){return texture2D(N,q/512.).r;}float wn(vec2 q){return texture2D(N,(floor(q*2.)+.5)/512.).a;}float hs(float x){return fract(sin(x*12.9898)*43758.5453);}
vec4 TT(vec2 q){return TX(q/R);}vec4 BB(vec2 q){return texture2D(B,q/R);}vec4 FF(vec2 q){return texture2D(F,q/R);}
vec4 ov(vec4 a,vec3 c,float k){k=clamp(k,0.,1.);return vec4(c*k,k)+a*(1.-k);}vec3 st(vec2 q){return q.y>hy.x&&q.y<hy.y?ch:ci;}
`;
const END = 'gl_FragColor=o*al*smoothstep(0.,12.,p.y);}';
const MAT = {
  // 纸：墨先落下，再慢慢洇，边上积一圈
  paper: `void main(){vec2 q=p+vec2(0.,S),g=p+vec2(0.,Y);float n=f(g*1.1),n2=f(g*3.3+40.),fi=f(vec2(g.x*2.2,g.y*8.));vec4 fd=FF(q+vec2((n-.5)*9.+(n2-.5)*5.,(n2-.5)*4.));float w=smoothstep(.3,.7,fd.r),dw=fd.g,wet=fd.b*w,go=fd.a;
vec2 qs=q+vec2((n2-.5)*7.,-3.*go+(n-.5)*8.)*go*go;vec4 T0=TT(qs),B0=BB(q);vec4 o=vec4(0.);
float dp=smoothstep(.02,.34,B0.g+(n-.5)*.12)*wet*(1.-go);o=ov(o,lt>.5?cb*.70:vec3(0.),dp*(lt>.5?.30:.42));
float ha=smoothstep(.10,.42,B0.g*(.45+1.5*dw)-.16+(n-.5)*.22)*smoothstep(.12,.6,dw)*(1.-go);float rim=smoothstep(.0,.5,ha)*(1.-smoothstep(.5,1.,ha));o=ov(o,ck,(ha*.15+rim*.12)*mix(.45,1.,w));
float la=T0.g*(1.-w)*(.50+.22*fi+.1*n2)*(1.-go*.84);o=ov(o,ci,la);o=ov(o,ci,smoothstep(.05,.6,B0.b+(n-.5)*.3)*go*(1.-w)*.045);
float gr=.34*smoothstep(.10,.9,dw)+.08*(1.-wet);float th=.86-gr+(n2-.5)*.22;float k=max(T0.b*(1.-.55*smoothstep(.60,.80,f(g*vec2(3.,9.)))*(1.-smoothstep(.03,.14,dw))),smoothstep(th,th+.14,B0.r)*.20);k*=w;float ed=smoothstep(.25,.6,k)*(1.-smoothstep(.6,1.,B0.r*1.25));
o=ov(o,ck,k*(.84+.16*f(g*1.9)+.1*ed)*(1.-go*.90));o=ov(o,st(q),T0.r*w*.92);`,
  // 石：手过之处立刻沾上一条干墨，字是刻进去的，留着石头的颜色；写完金线填进裂缝
  survival: `void main(){vec2 q=p+vec2(0.,S),g=p+vec2(0.,Y);float n=f(g*1.4),n2=f(g*5.7),wh=wn(g);vec4 fd=FF(q+vec2((n2-.5)*9.,(n-.5)*7.+(n2-.5)*5.));float w=smoothstep(.42,.58,fd.r),dw=fd.g,go=fd.a;vec4 T0=TT(q),B0=BB(q);vec4 o=vec4(0.);
float wr=smoothstep(go*1.25-.3,go*1.25,f(g*2.7+90.)*.8+wh*.2);float gk=mix(1.,wr*.8+.10,step(.01,go));float eb=TT(q-vec2(.6)).g-TT(q+vec2(.6)).g;
float la=T0.g*(1.-w)*(wh>.16?1.:.55)*(.56+.2*n2)*mix(1.,.10+.5*wr*(1.-go),go);o=ov(o,lt>.5?vec3(1.):vec3(0.),max(0.,-eb)*(1.-w)*.5*(1.-go));o=ov(o,ci,la);
float gn=n2*.38+f(g*.7+20.)*.20+wh*.36;float hd=smoothstep(.012,.03,dw);dw=max(0.,dw-.04);float de=.76+.5*dw;float a=hd*smoothstep(gn*.86,gn*.86+.26,de*w)*(wh>.07?1.:.35);float kn=smoothstep(.30,.62,T0.b+(n2-.5)*.22);float e2=TT(q-vec2(.8,1.)).b-TT(q+vec2(.8,1.)).b;
float cr=abs(f(g*vec2(.42,.62)+vec2(160.,10.))-.5);float vein=1.-smoothstep(.008,.021,cr);a*=1.-vein*.92;a*=1.-kn;a*=mix(1.,.06+.3*wr*(1.-go),go);a=max(a,hd*(1.-w)*dw*smoothstep(.62,.9,gn+.12)*.5*(1.-go));o=ov(o,ck,a*.97);o=ov(o,lt>.5?vec3(1.):vec3(0.),kn*w*max(0.,e2)*.7*(1.-go));
float gd=max(clamp(G*1.5-distance(q,C)/430.,0.,1.),step(gp.x,q.y)*step(q.y,gp.y));o=ov(o,ca*(.82+.4*n2),vein*(1.-kn)*w*smoothstep(0.,.12,gd)*(1.-go)*smoothstep(.3,.5,fd.r)*hd);o=ov(o,st(q),T0.r*w*(wh>.05?.94:.6));`,
  // 灯管：电跟着手跑，照亮后面的墙；停久了烧白；被放弃的闪几下灭掉
  cyber: `void main(){vec2 q=p+vec2(0.,S),g=p+vec2(0.,Y);float n=f(g*1.7);vec4 fd=FF(q);float w=smoothstep(.4,.6,fd.r),dw=fd.g,go=fd.a;vec4 T0=TT(q),B0=BB(q);vec4 o=vec4(0.);float tk=floor(t*26.);
float fr=smoothstep(.1,.45,fd.r)*(1.-smoothstep(.55,.98,fd.r));float fk=mix(1.,.25+.75*step(.42,hs(tk+floor(q.x/9.))),fr);fk*=mix(1.,.55+.45*step(.3,hs(tk*1.7)),fd.b*.7);float df=1.-go;float li=w*fk*df;
vec2 b=vec2(g.x+(mod(floor(g.y/13.),2.)*17.),g.y);vec2 m=vec2(mod(b.x,34.),mod(b.y,13.));float mo=smoothstep(0.,1.3,min(min(m.x,34.-m.x),min(m.y,13.-m.y)));float br=(.42+.58*mo)*(.62+.55*f(g*2.6))*(.75+.5*hs(floor(b.x/34.)+floor(b.y/13.)*7.));
float lw=0.,hd=0.;for(int i=-3;i<4;i++){vec4 e=FF(q+vec2(float(i)*6.,0.));lw+=smoothstep(.4,.6,e.r)*step(.02,e.g)*(1.-e.a);}lw/=7.;float gf=lw*mix(fk,1.,.4);float gw=(B0.g*1.25+B0.r*.35)*(1.+.5*dw);vec3 hc=mix(cn,vec3(1.,.93,.86),smoothstep(.45,1.,dw)*.42);vec3 gc=hc*gw*gf*br*.95;o.rgb+=gc;o.a=clamp(gw*gf*.30,0.,.6);
o=ov(o,vec3(.01),smoothstep(.25,.9,dw)*(1.-w)*B0.b*.55*(1.-go));float la=T0.g*(1.-w)*.60*mix(.20,1.,df);o=ov(o,ci,la);
float tb=smoothstep(.05,.30,T0.b);o=ov(o,mix(vec3(.42,.44,.50),vec3(.2),go*.6),tb*w*(1.-li)*mix(.75,.42,go));vec3 co=mix(hc,vec3(1.),smoothstep(.30,.85,T0.b)*.92);o=ov(o,co,tb*li);o=ov(o,st(q),T0.r*w*.94);o.a=max(o.a,sv*max(o.r,max(o.g,o.b)));`,
  // 显影：手过以后字才浮出来，水面有波纹；停久了过曝；被放弃的起雾
  stardust: `vec2 ri(vec2 q){vec2 o=vec2(0.);for(int i=0;i<6;i++){vec4 d=rp[i];float a=t-d.z;if(d.w<=0.||a<0.||a>2.6)continue;vec2 v=q-d.xy;float r=length(v)+.01,x=r-a*150.;o+=v/r*cos(x*.17)*exp(-x*x/760.)*exp(-a*1.8)*d.w;}return o;}
void main(){vec2 g0=p+vec2(0.,Y);vec2 o1=ri(p);float bd=FF(p+vec2(0.,S)).r;vec2 sw=vec2(sin(g0.y*.06+t*1.1)+sin(g0.y*.021-t*.7),cos(g0.x*.05+t*.9))*.55*smoothstep(.1,.6,bd)*al;vec2 q=p+vec2(0.,S)+o1*3.6+sw,g=q-vec2(0.,S)+vec2(0.,Y);float n=f(g*.9),n2=f(g*3.1),wh=wn(g);vec4 fd=FF(q+vec2((n-.5)*12.,(n2-.5)*5.));float w=smoothstep(.2,.8,fd.r),dw=fd.g,go=fd.a,dev=w*(1.-fd.b*.96);vec4 T0=TT(q),B0=BB(q);vec4 o=vec4(0.);
float hd=step(.02,fd.g),wt=fd.b*w*(1.-go)*hd,lv=B0.g*smoothstep(.12,.55,fd.r)*(.45+1.1*f(g*2.1+130.))+(n-.5)*.03+dot(o1,vec2(.5))*.08;float pool=smoothstep(.05,.11,lv);float me=smoothstep(.035,.065,lv)*(1.-smoothstep(.08,.15,lv));float sl=BB(q+vec2(2.,3.)).g-BB(q-vec2(2.,3.)).g;o=ov(o,ck,pool*wt*(.10+.10*n)*(1.-.5*lt)+pool*(1.-fd.b)*w*hd*(1.-go)*.035);o=ov(o,mix(ck,vec3(1.),.6),me*smoothstep(.05,.5,wt)*smoothstep(.15,.5,fd.r)*clamp(.34+sl*3.2,.06,.95)*(lt>.5?.55:.9));float gr=n2*.5+wh*.5;float ha=(B0.g*1.15*smoothstep(.10,.9,dw)+B0.r*.16)*dev*(1.-go);o=ov(o,ck,ha*(.62+.3*wh)*.62);
float la=T0.g*(.46+.26*gr)*(1.-smoothstep(.0,.55,dev));o=ov(o,ck,smoothstep(.12,.7,dw)*(1.-w)*B0.b*.34*(1.-go)*(.5+gr));float fo=smoothstep(0.,.5,go)*(1.-smoothstep(.5,1.,go))*smoothstep(.03,.3,B0.b)*.09;la*=1.-go*.86;o=ov(o,ci,la+fo*gr*(1.-w));
float v=T0.b*smoothstep(gr*.72,gr*.72+.34,dev*1.12)*(1.-.10*wh);o=ov(o,ck,v*(1.-go*.92));float sp=dot(o1,vec2(-.6,-.8));o=ov(o,ck,max(0.,sp)*max(0.,sp)*.5*smoothstep(6.,26.,length(p-rp[0].xy)+20.*step(rp[0].w,0.)));o=ov(o,st(q),T0.r*smoothstep(gr*.7,gr*.7+.4,w*(1.-fd.b*.8)*1.15)*.95);`,
};
// 灯管那套的字分两张：管子在 T，印刷的字（红、绿）在 U，按屏幕真实倍数写
const TX = { cyber: 'uniform sampler2D U;vec4 TX(vec2 v){return vec4(texture2D(U,v).rg,texture2D(T,v).b,1.);}\n' };
const frag = (mat) => COM.replace('vec4 TT', (TX[mat] || '#define TX(v) texture2D(T,v)\n') + 'vec4 TT') + MAT[mat] + END;

const DOT_VS = 'precision highp float;attribute vec4 a;uniform vec2 R;varying float v;void main(){v=a.w;gl_PointSize=a.z;gl_Position=vec4(a.x/R.x*2.-1.,1.-a.y/R.y*2.,0.,1.);}';
const DOT_FS = 'precision mediump float;varying float v;uniform vec3 c;uniform float rd;void main(){vec2 d=gl_PointCoord-.5;float k=v*(rd>.5?smoothstep(.5,.0,length(d)):step(max(abs(d.x+d.y*.4),abs(d.y)),.36));gl_FragColor=vec4(c*k,k);}';

// 写进贴图的都是第 0 行在上
const PASS = 'precision highp float;attribute vec2 a;varying vec2 v;void main(){v=a*.5+.5;gl_Position=vec4(a,0.,1.);}';

// 笔迹：每行字一个方块。红=写到没有，绿=停了多久，蓝=还湿不湿，透明度=退掉多少。W 里一行一条，一格 4 像素
//   l=(行左,行宽,这行从哪算起,写到哪) m=(整句多长,退掉多少,第几条,1 手写) n=(行顶,行高,方块上,方块下) e=(第一行,最后一行)
const FIELD_VS = 'precision highp float;attribute vec2 a;attribute vec4 l,m,n;attribute vec2 e;uniform vec2 R;varying vec2 q;varying vec4 L,M,N;varying vec2 E;void main(){q=a;L=l;M=m;N=n;E=e;gl_Position=vec4(a/R*2.-1.,0.,1.);}';
const FIELD_FS = `precision highp float;varying vec2 q;varying vec4 L,M,N;varying vec2 E;uniform sampler2D W;uniform float so,stone;
void main(){float a=L.z+clamp((q.x-L.x)/L.y,0.,1.)*L.y,over=q.x-L.x-L.y,w=clamp(.5+(L.w-a)/(2.*so),0.,1.);if(L.w>=M.x)w=1.;else if(L.w<=.5)w=0.;if(over>0.&&L.w<L.z+L.y)w=0.;
float up=(q.y-N.z)*.5,dn=(N.w-q.y)*.5;if(M.w>.5){if(stone>.5){w*=min(clamp((q.x-L.x+9.)/7.,0.,1.),clamp((10.-over)/7.,0.,1.));float d=min(up,dn)-.5;if(d<2.&&((E.x>.5&&up<2.5)||(E.y>.5&&dn<2.5)))w*=clamp((d+.7)/3.,0.,1.);}else{if(E.x>.5)w*=min(1.,up/5.);if(E.y>.5)w*=min(1.,dn/5.);}}
vec4 b=texture2D(W,vec2((floor(min(a,M.x-.01)/4.)-floor(L.z/4.)+.5)/128.,(M.z+.5)/64.));float dy=(q.y-N.x-N.y*.5)/(N.y*.72);gl_FragColor=vec4(w,M.w>.5?.04+b.r*max(0.,1.-dy*dy)*.96:0.,b.g,M.y);}`;

// 糊开三种：手写糊一点、手写糊很多、印刷糊中等。横一遍竖一遍
const BLUR = `precision highp float;varying vec2 v;uniform sampler2D T;uniform vec2 d;uniform vec3 k;uniform float one;
void main(){vec3 s=vec3(0.),n=vec3(0.);for(int i=-10;i<11;i++){float x=float(i);vec3 w=exp(-x*x*vec3(.75,.0417,.125));vec4 c=texture2D(T,v+d*x);s+=w*(one>.5?c.bbg:c.rgb);n+=w;}gl_FragColor=vec4(min(vec3(1.),s/n*k),1.);}`;

// 灯管：笔画收成一根中线（Zhang-Suen），把中线抹顺，再沿着它长出一根管子。和 q-kit/mat.js 的 tube 同一算法
const THIN = `precision highp float;varying vec2 v;uniform sampler2D T;uniform vec2 d;uniform float s;
float b(float x,float y){return step(.5,texture2D(T,v+vec2(x,y)*d).b);}
void main(){vec4 o=texture2D(T,v);if(o.b>.5){float a=b(0.,-1.),c=b(1.,-1.),e=b(1.,0.),f=b(1.,1.),g=b(0.,1.),h=b(-1.,1.),i=b(-1.,0.),j=b(-1.,-1.),n=a+c+e+f+g+h+i+j,u=(1.-a)*c+(1.-c)*e+(1.-e)*f+(1.-f)*g+(1.-g)*h+(1.-h)*i+(1.-i)*j+(1.-j)*a,k=s>.5?a*i*(e+g):e*g*(a+i);if(n>1.5&&n<6.5&&abs(u-1.)<.1&&k<.5)o.b=0.;}gl_FragColor=o;}`;
const LINE = `precision highp float;varying vec2 v;uniform sampler2D T;uniform vec2 d;
void main(){vec3 c=vec3(0.);if(texture2D(T,v).b>.5){for(int y=-4;y<5;y++)for(int x=-4;x<5;x++){vec2 e=vec2(float(x),float(y));c+=vec3(e,1.)*step(.5,texture2D(T,v+e*d).b);}c.xy/=c.z;}gl_FragColor=vec4(c.z>0.?c.xy/10.+.5:vec2(0.),step(.5,c.z),1.);}`;
const TUBE = `precision highp float;varying vec2 v;uniform sampler2D T,P;uniform vec2 d;uniform float r;
void main(){float m=0.;for(int y=-5;y<6;y++)for(int x=-5;x<6;x++){vec2 e=vec2(float(x),float(y));vec4 c=texture2D(P,v+e*d);if(c.b>.5)m=max(m,1.-length(e+(c.xy-.5)*10.)/r);}gl_FragColor=vec4(texture2D(T,v).rg,m,1.);}`;

module.exports = { VS, frag, DOT_VS, DOT_FS, PASS, FIELD_VS, FIELD_FS, BLUR, THIN, LINE, TUBE };
