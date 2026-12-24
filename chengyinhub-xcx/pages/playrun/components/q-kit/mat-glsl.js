// 四种材料的着色器，从原型 kit/mat.js 搬来。改画面请先改原型。和原型不同两处：dk 是整块明暗（等结果时用，不挪位置）；相纸的水纹只留反光，不推着字晃。
const VS = 'attribute vec2 a;uniform vec2 S;varying vec2 p;void main(){p=vec2(a.x*.5+.5,.5-a.y*.5)*S;gl_Position=vec4(a,0.,1.);}';

const COM = [
    'precision highp float;varying vec2 p;uniform sampler2D M,F,N,L,G;uniform vec2 S,C;uniform vec4 B,R,dr[8];uniform float T,W,I,dk,lt,uz;uniform vec3 cb,ck,ca,cp,cz;',
    'float f(vec2 q){return texture2D(N,q/512.).r;}float w(vec2 q){return texture2D(N,(floor(q)+.5)/512.).a;}',
    'float box(vec2 q,vec4 r){vec2 a=q-r.xy,b=r.xy+r.zw-q;return min(min(a.x,a.y),min(b.x,b.y));}vec4 m(vec2 q){return texture2D(M,q/S);}float sd(vec4 t){return (t.b-.5)*uz;}',
    'float heal(vec2 q){return clamp(W*1.6-distance(q,C)/(S.x*.95),0.,1.);}vec4 over(vec4 a,vec4 b){return b+a*(1.-b.a);}',
    '',
].join('\n');

const FS = {
  survival: [
    'float H(vec2 q){vec4 t=m(q);float n=f(q*6.1+vec2(90.,0.))*.8+f(q*.33+vec2(200.,0.))*.2,s=sd(t);if(s<0.&&t.a<.5)return .12+f(q*.8)*.3;float h=1.-smoothstep(.34,.66,max(t.r,t.g)+(n-.5)*.5);h*=1.-smoothstep(.7,.84,n)*.6;return h*smoothstep(1.5,4.5,abs(s)+(f(q*3.)-.5)*3.);}',
    'void main(){float h=H(p),e=clamp((H(p+vec2(1.,1.6))-H(p-vec2(1.,1.6)))*.62*I,-.5,.5),r=texture2D(F,p/S).r,g=(f(p*1.6)*.35+f(p*5.3)*.4+w(p)*.25)*.62;vec4 tm=m(p);float em=sd(tm)<0.&&tm.a<.5?1.:0.;float c=(h*(.74+f(p*.8)*.26)*(w(p)>.1?1.:.45)+(h<.2&&w(p+77.)>.988?.35:0.))*(1.-em)+em*smoothstep(.72,.9,f(p*1.3))*.07;float ed=smoothstep(6.,74.,min(p.y,S.y-p.y)+(f(p*.5)-.5)*70.+(f(p*2.6)-.5)*26.);float a=c*smoothstep(g,g+.5,r*ed);float ae=(e<0.?-e*(lt>.5?.34:.75):e*(lt>.5?.75:.2))*(1.-a)*ed;vec4 o=vec4(ck*a+(e<0.?0.:1.)*ae,a+ae);float s=sd(m(p));float k=(1.-smoothstep(2.5,6.5,abs(s)+(f(p*2.3)-.5)*4.))*clamp(heal(p)*3.,0.,1.);gl_FragColor=mix(o,vec4(ca*(.86+.3*f(p*2.)),1.),k)*dk;}',
  ].join('\n'),
  paper: [
    'void main(){vec2 q=p+vec2(0.,(1.-I)*46.);float n=f(q*.9),n2=f(q*3.7),s=box(q,R)+(n-.5)*18.+(n2-.5)*7.,sh=box(q-vec2(0.,9.),R)+(n-.5)*18.;vec4 o=vec4(0.,0.,0.,smoothstep(-30.,14.,sh)*.3*(1.-W));vec4 t=m(q);float v=sd(t)+(n2-.5)*6.+(n-.5)*6.,ho=1.-smoothstep(-1.,1.,v),he=heal(q);vec3 hi=mix(cp,vec3(1.),lt>.5?.8:.2);',
    'vec3 c=cp*(1.+(f(q*.5)-.5)*.08+(f(vec2(q.x*.35,q.y*1.9))-.5)*.05);c=mix(c,hi,(1.-smoothstep(0.,10.,s))*.85);vec2 fr=texture2D(F,q/S).ra;float th=.08+.62*f(vec2(q.x*1.1,q.y*2.4)+30.),rv=smoothstep(th,th+.16,fr.r),wt=smoothstep(th*.8,th*.8+.22,fr.g);',
    'c=mix(c,ck,t.g*.16*(1.-ho));float pi=ho*t.a*(1.-he);c=mix(c,c*vec3(.955,.95,.93),pi);c=mix(c,hi,(1.-smoothstep(0.,8.,v))*step(0.,v)*(1.-he)*.85);c*=1.-pi*smoothstep(-20.,0.,v)*.26*(1.-wt*.6);',
    'float g=smoothstep(.3,.7,t.r+(n2-.5)*.45);float front=smoothstep(.04,.4,rv)*(1.-smoothstep(.5,1.,rv));c*=1.-.15*wt-.07*front;c=mix(c,ck,g*(1.-rv)*.03);c=mix(c,ck,g*rv*(.84+.26*f(q*1.7)));c+=wt*.05*smoothstep(.62,.8,f(q*.6+vec2(T*6.,0.)));',
    'float al=smoothstep(0.,1.6,s),em=ho*(1.-t.a);vec4 pc=mix(vec4(c,1.),vec4(0.,0.,0.,.01+.42*smoothstep(-30.,0.,v-q.y*0.+(f(q*.4)-.5)*8.)),em)*al;o*=1.-em*al*.85;gl_FragColor=over(o,pc)*I*dk;}',
  ].join('\n'),
  stardust: [
    'vec2 rip(vec2 q){vec2 o=vec2(0.);for(int i=0;i<8;i++){vec4 d=dr[i];float a=T-d.z;if(d.w<=0.||a<0.||a>3.)continue;vec2 v=q-d.xy;float r=length(v)+.01,x=r-a*330.;o+=v/r*cos(x*.075)*exp(-x*x/5200.)*exp(-a*1.7)*d.w;}return o;}',
    'float img(vec2 q){vec4 t=m(q);float b=box(q,B),st=.05+.07*f(q*.22)+.04*f(q*2.4);for(int i=0;i<9;i++){float k=float(i);vec2 c=R.xy+R.zw*vec2(fract(sin(k*12.98+1.)*437.5),fract(sin(k*78.23+2.)*197.3));float r=12.+30.*fract(k*.377);st+=(1.-smoothstep(r-4.,r+2.,distance(q,c)))*(.10+.2*fract(k*.71));}',
    'float bd=.15+.07*f(vec2(q.x*.3,q.y*3.))+.05*smoothstep(0.,B.w,q.y-B.y)*-1.+.06;float l=mix(st*(1.-.4*smoothstep(-40.,0.,b)),bd,smoothstep(-1.,1.,b));l+=(1.-smoothstep(1.,3.5,abs(b-12.)))*.34;l+=t.g*.42;l=mix(l,.98,smoothstep(.35,.65,t.r));float v=sd(t)+(f(q*2.2)-.5)*7.;float ho=1.-smoothstep(-1.5,1.5,v);l=mix(l,1.,ho*(1.-t.a));l=mix(l,1.,(1.-smoothstep(1.,3.5,abs(v)))*(1.-heal(q)));return l*(1.-.4*smoothstep(.32,.78,length((q-R.xy-R.zw*.5)/R.zw)));}',
    'void main(){vec2 o=rip(p);vec2 q=p+vec2(0.,(1.-I)*60.);float s=box(q,R);vec4 sh=vec4(0.,0.,0.,smoothstep(-34.,10.,box(q-vec2(0.,10.),R))*.5);vec4 ri=R+vec4(16.,16.,-32.,-32.);float inn=smoothstep(-1.,1.,box(q,ri));float d=texture2D(F,q/S).r;d=clamp(d+(f(q*1.1)-.5)*.5*d*(1.-d)*2.,0.,1.);float l=img(q);float sn=1.-(1.-l)*smoothstep(l*.55,l*.55+.45,d*1.06);sn+=(w(q)-.5)*.10*(1.-sn)*d;',
    'vec3 c=mix(cp*.035,cp,mix(1.,sn,inn));c*=.97+.05*f(q*.35+vec2(T*3.,T*2.));float sp=max(0.,dot(o,vec2(-.55,-.83)));c+=sp*sp*.5+max(0.,-dot(o,vec2(-.55,-.83)))*-.10;gl_FragColor=over(sh,vec4(c,1.)*smoothstep(-1.,1.,s))*I*dk;}',
  ].join('\n'),
  cyber: [
    'void main(){vec4 t=m(p);float b=box(p,B),he=heal(p);vec2 g=texture2D(G,p/S).ra;float li=texture2D(L,p/S).r;float br=(.5+.5*f(p*1.7))*(1.-t.g*.65)*(.8+.4*f(p*.3));float fl=W<.62?0.:(fract(sin(floor(T*24.)*12.9)*437.)>.4||W>.8?1.:.15);float fp=clamp(1.-abs(b-15.)/5.5,0.,1.),fg=(exp(-abs(b-15.)/16.)*.7+exp(-abs(b-15.)/70.)*.35)*fl;',
    'vec3 lt_=ca*(g.x*1.1+g.y*.9)+cz*fg;vec4 o=vec4(lt_*br*.75,clamp(max(g.y,fg)*.35,0.,.6));o.rgb+=vec3(1.)*t.g*-.0;o=over(vec4(0.,0.,0.,(t.g*.22+.05*f(p*1.7))*I),o);',
    'vec3 c=cp*(.86+.3*f(vec2(p.x*.25,p.y*5.)));c+=lt_*(.16+.5*c);c+=vec3(.5)*(1.-smoothstep(0.,2.5,abs(b-2.)))*.22;float bs=smoothstep(-34.,0.,box(p-vec2(0.,12.),B))*.55;o=over(vec4(0.,0.,0.,bs*I),o*(1.-0.));',
    'float pr=t.r,s=sd(t),jo=(1.-smoothstep(1.,3.,abs(s)))*(1.-he);float d=m(p-vec2(1.6,1.6)).r-m(p+vec2(1.6,1.6)).r;float tb=smoothstep(.05,.28,pr);vec3 gs=mix(c*1.25+.03,vec3(.40,.43,.48),.5*pr)+max(0.,-d)*.55-max(0.,d)*.12;c*=1.-.35*smoothstep(0.,.5,m(p-vec2(3.,5.)).r)*(1.-tb);c=mix(c,gs,tb);c=mix(c,vec3(.05),jo*tb*.8);',
    'vec3 hot=mix(ca,vec3(1.),smoothstep(.35,.95,pr)*.86);c=mix(c,hot,li*tb*(1.-jo*.7));vec3 f2=mix(vec3(.30),mix(cz,vec3(1.),fp*.7),fl);c=mix(c,f2,smoothstep(.05,.4,fp)*(.55+.45*fl));gl_FragColor=over(o,vec4(c,1.)*smoothstep(-1.,1.,b)*I)*dk;}',
  ].join('\n'),
};

module.exports = { VS, COM, FS };
