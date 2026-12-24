/* 末世进场的纸：票夹那一屏皱起来、淋湿、撕成六块、从眼前掠过去。着色器和走法照网页 in-survival.js 6cf2ad97，一个数都没改；
   换掉的只有三样：样式表改成 o.page，六张底图改成 survival-maps.js，画布大小看 gl。单位是页面像素，z 朝人 */
const {sg, mix, IO, E, P, clamp, prog, buffer} = require('./survival-gl.js');
const BLEED = `uniform sampler2D uPic,uWt,uN;uniform vec2 uPg;
vec3 den(vec3 c){return -log(max(c,vec3(.018)));}
float wetAt(vec2 g,float T,out vec3 w){w=texture2D(uWt,g).rgb;return smoothstep(0.,.11,T-w.r)*(1.-smoothstep(.96,.985,w.r));}
/* uv 在图里的位置，g 在页面里的位置，k 一个页面像素等于图里多少，keep 留住多少墨 */
vec3 bleed(vec2 uv,vec2 g,vec2 k,float T,float keep,vec3 paper){vec3 c0=texture2D(uPic,uv).rgb,w;float a=wetAt(g,T,w);if(a<=0.)return c0;
float age=clamp((T-w.r)/.45,0.,1.);vec2 px=g*uPg;float n=texture2D(uN,px*.011).r,m=texture2D(uN,px*vec2(.05,.012)).g,gr=texture2D(uN,px*.055).a;
float L=age*(7.+30.*m*m+46.*w.g)*(1.-.92*keep);vec3 D=vec3(0.),S=vec3(0.);for(int i=0;i<8;i++){float f=float(i)/7.;vec3 q=exp(-f*vec3(1.,2.1,3.2));vec2 o=vec2(((n-.5)*9.*f*age+(gr-.5)*1.4)*(1.-.8*keep),-L*f);D+=den(texture2D(uPic,uv+o*k).rgb)*q;S+=q;}D/=S;
vec3 up=den(texture2D(uPic,uv-vec2(0.,L*1.6+10.)*k).rgb);
float th=mix(1.,mix(.12,.60,smoothstep(.30,.80,n*.6+m*.4)),age)*(.86+.28*gr);th=mix(th,1.,keep);
vec3 hue=mix(vec3(1.),vec3(1.16,1.02,.86),age*(1.-keep*.5));D=D*th*hue;D+=(up*.42+.10)*w.g*age*vec3(1.1,1.,.9)*(1.-keep*.55);D+=(D*.6+.34*vec3(.8,.95,1.15))*w.b*(.45+.55*age)*(1.-keep*.25);
return mix(c0,paper*exp(-D)*(1.-.10*age),a);}`;
const PVS = `attribute vec3 aP;uniform vec2 uPg,uS;uniform vec3 uPv,uTr;uniform mat3 uM;uniform vec4 uC1,uC2,uA;uniform float uZ;varying vec2 vQ;varying vec3 vN,vT,vB,vP;varying float vA;
void curl(vec4 c,inout vec3 p,inout vec3 T,inout vec3 B,inout vec3 N){if(c.w<=0.)return;float s=dot(p.xy,c.xy)-c.z;if(s<=0.)return;float t=min(s/c.w,3.3),e=s-t*c.w,q=cos(t),n=sin(t);vec3 d=vec3(c.xy,0.);float s2=c.w*n+e*q,z=c.w*(1.-q)+e*n;p+=d*(s2-s);float h=p.z;p.z=z;p+=(vec3(0.,0.,1.)*q-d*n)*h;
#define RO(v) {float a=dot(v,d),b=v.z;v+=d*(a*q-b*n-a)+vec3(0.,0.,a*n+b*q-b);}
RO(T)RO(B)RO(N)}
void main(){vec2 g=aP.xy*uS;vQ=aP.xy;float a=uA.x*smoothstep(0.,1.,(uA.y-aP.y)*2.2);vA=a;vec3 p=vec3(g,aP.z*a*uA.w+uA.z*a*sin(g.y*.011+g.x*.006+uA.y*5.)*16.),T=vec3(1.,0.,0.),B=vec3(0.,1.,0.),N=vec3(0.,0.,1.);
p.xy+=(uS*.5-g)*a*.035;curl(uC1,p,T,B,N);curl(uC2,p,T,B,N);p=uM*(p-uPv)+uPv+uTr;vN=uM*N;vT=uM*T;vB=uM*B;p.z+=uZ;vP=p;float w=(${P}.-p.z)/${P}.;gl_Position=vec4((p.x-uPg.x*.5)/(uPg.x*.5),-(p.y-uPg.y*.5)/(uPg.y*.5),-p.z/2000.*w,w);}`;
const PFS = `#extension GL_OES_standard_derivatives : enable
precision highp float;varying vec2 vQ;varying vec3 vN,vT,vB,vP;varying float vA;uniform sampler2D uCr,uSh,uTe,uRg,uFb;uniform float uFa,uT,uOp,uId,uTk,uDk,uNr;uniform vec4 uBox,uLf;uniform vec4 uBd[6];
${BLEED}
float box(vec2 p,vec4 b,float r){vec2 q=abs(p-b.xy)-b.zw+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
float k0(float a){return smoothstep(0.,.5,a);}
void main(){vec2 g=uTk>.5?(uBox.xy+(vQ-.5)*uBox.zw*2.)/uPg:vQ;vec2 px=g*uPg;vec2 nd=vec2(0.);vec4 n1=texture2D(uN,px*.021),n2=texture2D(uN,px*.13);float al=1.,lip=0.,d=99.;
vec2 cg=uTk>.5?vQ*vec2(.62,.44)+vec2(.2,.31):g;
if(uTk>.5){float s=box(vQ*uBox.zw*2.,vec4(uBox.zw,uBox.zw),uLf.w);s+=smoothstep(.35,.95,vA)*(max(0.,texture2D(uN,px*.0072+.37).r-.60)*15.+(n1.g-.5)*.9);al=clamp(.5-s/max(fwidth(s),.001),0.,1.);if(al<=0.)discard;d=-s;}
else{vec2 tg=vec2(g.x*.5+(uId>2.5?.5:0.),g.y);tg.x=clamp(tg.x,uId>2.5?.502:.002,uId>2.5?.998:.498);float j=mod(uId,3.);vec3 pk=j<.5?vec3(1.,0.,0.):j<1.5?vec3(0.,1.,0.):vec3(0.,0.,1.);vec2 e1=vec2(1.5/uPg.x*.5,0.),e2=vec2(0.,1.5/uPg.y);
#define TD(o) ((dot(texture2D(uTe,tg+o).rgb,pk)*255.-128.)*.4)
float a1=TD(e1),a2=TD(-e1),a3=TD(e2),a4=TD(-e2);d=(a1+a2+a3+a4)*.25;nd=-vec2(a1-a2,a3-a4)/max(length(vec2(a1-a2,a3-a4)),.2);
if(uOp<=0.){if(d<-2.)discard;}else{/* 撕口：纸芯一条白边，有厚有薄；边上一根根短纤维支出来（底图里一根根画的） */float k=min(uOp*6.,1.),fb=texture2D(uFb,g).r,e=d+max(fb-.14,0.)*9.*k;vec2 gx=dFdx(g),gy=dFdy(g);float dx=dFdx(d),dy=dFdy(d),w=max(length(vec2(dx,dy)),.2);al=0.;for(int i=0;i<8;i++){float q=float(i);vec2 o=vec2((q+.5)/8.-.5,fract(q*.625+.06)-.5)*1.15;al+=clamp((d+dx*o.x+dy*o.y+max(texture2D(uFb,g+gx*o.x+gy*o.y).r-.14,0.)*11.*k-.3*k)/w+.5,0.,1.)*.125;}if(al<=.04)discard;
float th=(2.4+7.*smoothstep(.42,.80,texture2D(uN,px*.0125+.3).r)+2.4*n1.g*n1.g)*k,st=(texture2D(uN,px*vec2(.012,.024)).g+texture2D(uN,px*vec2(.026,.010)+.4).g-1.)*th*1.1;lip=max(1.-smoothstep(th*.62,th+1.1,d+st),1.-smoothstep(1.,2.,d))*k;lip*=.80+.20*smoothstep(.1,.7,fb+max(d,0.)*.3);}}
float a=vA,gz=0.;vec4 cr=texture2D(uCr,cg),sh=texture2D(uSh,cg);vec2 s=(cr.rg*255.-128.)/105.*a*(uTk>.5?1.8:2.0);vec3 T=normalize(vT),B=normalize(vB),N0=normalize(vN),N=normalize(N0-T*s.x-B*s.y);
vec3 V=normalize(vec3(uPg*.5,${P}.)-vP);bool bk=dot(N0,V)<0.;gz=smoothstep(.22,.04,abs(dot(N0,V)));if(bk){N=-N;}
vec3 w;float wa=wetAt(g,uT,w);vec3 paper=mix(vec3(.80,.765,.69),vec3(.66,.62,.55),wa)*(.93+.14*n2.g);
vec3 c;if(uTk>.5)c=bleed(vQ,g,1./(uBox.zw*2.),uT,.74,vec3(.98,.95,.87));else c=bleed(g,g,1./uPg,uT,.70,paper*.98);c=mix(c,c+paper*(.066+.034*n2.g+.050*wa)*(1.-c),smoothstep(0.,.3,a));
if(bk){vec3 gh=exp(-den(c)*.10);c=paper*.80*gh*(.9+.2*n1.g);}
/* 折过的地方墨裂开，露出纸的白：只有棱上细细一道 */
float rg=texture2D(uRg,cg).r*smoothstep(.1,.8,a);if(!bk)c=mix(c,paper,clamp(rg*(uTk>.5?.42:.40),0.,1.)*(1.-wa*.35));
/* 湿的地方深一点、透一点 */c*=1.-(uTk>.5?.07:.16)*wa*k0(a);
c=mix(c,vec3(.90,.87,.80)*(.84+.26*n2.g)*(1.-.22*wa),lip);
/* 卷过去的那道弯，露的是纸边 */if(uTk<.5)c=mix(c,paper*.62,gz);
/* 光从左上来。面和面差得不多，亮的只有棱 */vec3 L=normalize(vec3(-.58,-.62,.56)),H=normalize(L+V);float fl=.56,df=max(dot(N,L),0.)/fl,sp=pow(max(dot(N,H),0.),30.)-pow(max(dot(vec3(0.,0.,1.),H),0.),30.);float tilt=clamp(1.-abs(N0.z),0.,1.),k=clamp(a+tilt*2.,0.,1.);
float sw=mix(1.,sh.g,clamp(a*1.1,0.,1.)),ao=mix(1.,sh.b,a);float li=mix(1.,(.50+.50*min(df,1.6))*mix(.84,1.,sw)*mix(.74,1.,ao),k);li*=1.+lip*.30*dot(nd,vec2(-.68,-.73));
c*=li*mix(1.,.94,uDk);c+=vec3(.50,.53,.55)*rg*max(df-.35,0.)*.30*k*(bk?.4:1.)*(uTk>.5?.7:1.);c+=(vec3(.030,.033,.037)*df*df+vec3(.20,.22,.24)*max(sp,0.)*(.30+.8*wa))*k*(bk?.25:1.-lip);
/* 停在纸上的水珠：左上一点亮，右下透出光，外面一道影 */
for(int i=0;i<6;i++){vec4 b=uBd[i];if(b.w>0.){vec2 q=(px-b.xy)/b.z;q*=1.+.10*vec2(sin(b.x),cos(b.y));float r=length(q);if(r<1.7){float in1=smoothstep(1.,.93,r);c*=1.-(1.-in1)*smoothstep(1.55,.9,length(q-vec2(.22,.26)))*.62*b.w;vec3 cc=c*(.62+.75*smoothstep(-.7,.9,dot(q,vec2(.6,.7))))+vec3(.20,.21,.22)*smoothstep(.25,.95,r)*smoothstep(-.1,.9,dot(q,vec2(.62,.70)))+vec3(.95)*smoothstep(.20,.10,length((q-vec2(-.36,-.42))*vec2(1.,1.5)));c=mix(c,cc,in1*b.w);}}}
/* 票投在纸上的影子 */if(uTk<.5&&uLf.z>0.&&!bk){float q=box(px-uLf.xy,uBox,uLf.w);c*=1.-uLf.z*smoothstep(26.,-14.,q);}
if(uTk>.5){float ed=smoothstep(1.6,.2,d)*a;c=mix(c,vec3(.86,.83,.76)*li,ed*.8);}
/* 贴近镜头就虚掉，只剩湿纸的颜色 */c=mix(c,vec3(.41,.38,.337)*mix(li,1.,uNr),uNr);al*=uFa;gl_FragColor=vec4(c*al,al);}`;
const GX = 40, GY = 84, SEED = [[.16, .10], [.80, .07], [0, .50], [1, .42], [.20, .97], [.84, .93]], SWAP = [2060, 2160];
  /* 绕单位轴转 a（列优先，y 朝下、z 朝人） */
  const rot = (x, y, z, a) => { const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l; const c = Math.cos(a), s = Math.sin(a), t = 1 - c; return [t * x * x + c, t * x * y + s * z, t * x * z - s * y, t * x * y - s * z, t * y * y + c, t * y * z + s * x, t * x * z + s * y, t * y * z - s * x, t * z * z + c]; };
  /* 六块纸怎么走：合页在哪（页面里的 0～1）、绕哪根轴掀、几时开始、最后飞去哪、撕口那一头朝哪边卷 */
  const SH = [
    {pv: [0, .10], ax: [.30, 1, 0], a: -.85, t: 1330, to: [-250, -330, 560], cu: [.80, .60], cr: 26},
    {pv: [1, .05], ax: [-.4, 1, 0], a: 1.15, t: 1250, to: [330, -380, 640], cu: [-.72, .69], cr: 26},
    {pv: [0, .50], ax: [-.1, 1, 0], a: -.80, t: 1450, to: [-360, 60, 600], cu: [1, 0], cr: 24},
    {pv: [1, .45], ax: [.12, 1, 0], a: .80, t: 1390, to: [380, -60, 660], cu: [-1, .05], cr: 24},
    {pv: [.05, 1], ax: [-1, .25, 0], a: .62, t: 1480, to: [-240, 420, 600], cu: [.55, -.83], cr: 26},
    {pv: [.95, 1], ax: [-1, -.3, 0], a: .66, t: 1420, to: [300, 430, 640], cu: [-.50, -.86], cr: 26}];

  /* 票在皱着的纸上是页面像素，飘在路上是米：把路上那张票的位置和朝向换算成前半段的单位，两张才能叠在一起换手 */
  const pose = (q, F, W) => { const d = q.ctr.map((v, i) => v - q.e[i]), see = a => [0, 1, 2].map(j => q.V[j] * a[0] + q.V[3 + j] * a[1] + q.V[6 + j] * a[2]), v = see(d), dir = (a, sg) => see(a).map((x, j) => x * sg * (j ? -1 : 1)), z = P * v[2] / 2; return {x: W / 2 + v[0] * F / v[2], y: q.hz - v[1] * F / v[2], z: P - z, X: dir(q.xa, 1), Y: dir(q.yb, -1)}; };
  const orth = (x, y) => { const l = Math.hypot(...x); x = x.map(v => v / l); const d = x[0] * y[0] + x[1] * y[1] + x[2] * y[2]; y = y.map((v, i) => v - x[i] * d); const m = Math.hypot(...y); y = y.map(v => v / m); return [...x, ...y, x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]]; };


/* 网格和着色器。贴图位 7 到 13，前面的归 survival-world.js */
async function outfit(G, o, im) {
    const gl = G.gl;
    /* 网格：每个点带着自己的高低；六块纸各要哪些格子，按撕口底图挑 */
    const rd = m => { const a = o.make(m.width, m.height), x = a.getContext('2d'); x.drawImage(m, 0, 0); const d = x.getImageData(0, 0, m.width, m.height).data; return (u, v, k) => d[(Math.min(m.height - 1, v * m.height | 0) * m.width + Math.min(m.width - 1, u * m.width | 0)) * 4 + k]; }, hi = rd(im.crumple), te = rd(im.tear), V = [], I = [], hz = (u, v) => (hi(clamp(u, 0, 1), clamp(v, 0, 1), 2) - 128) / 3.2;
    await o.rest(); for (let j = 0; j <= GY; j++) for (let i = 0; i <= GX; i++) V.push(i / GX, j / GY, hz(i / GX, j / GY)); G.sh = SEED.map((_, s) => { const a = I.length; for (let j = 0; j < GY; j++) for (let i = 0; i < GX; i++) { let m = -99; for (let q = 0; q < 9; q++) m = Math.max(m, te(((i + (q % 3) / 2) / GX) * .4999 + (s > 2 ? .5 : 0), (j + (q / 3 | 0) / 2) / GY, s % 3)); if (m < 104) continue; const p = j * (GX + 1) + i; I.push(p, p + 1, p + GX + 1, p + 1, p + GX + 2, p + GX + 1); } return [a, I.length - a]; });
    const b0 = V.length / 3, TX = 16, TY = 24; for (let j = 0; j <= TY; j++) for (let i = 0; i <= TX; i++) V.push(i / TX, j / TY, hz(i / TX * .62 + .2, j / TY * .44 + .31)); { const a = I.length; for (let j = 0; j < TY; j++) for (let i = 0; i < TX; i++) { const p = b0 + j * (TX + 1) + i; I.push(p, p + 1, p + TX + 1, p + 1, p + TX + 2, p + TX + 1); } G.tk = [a, I.length - a]; }
    G.pv = buffer(G, gl.ARRAY_BUFFER, new Float32Array(V)); G.ib = buffer(G, gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(I)); await o.rest();
    G.pap = prog(G, PVS, PFS, ['aP'], '纸');
}
/* 给回 (t, 路上那张票此刻的样子)。路已经画好了，纸盖在上面 */
function sheet(G, k) {
    const {gl, W, H} = G, F = 603 * Math.max(.72, H / 844);
    const set = p => { gl.useProgram(p); const u = p.u, s = (n, t, ...v) => u[n] && gl['uniform' + t](u[n], ...v); s('uN', '1i', 0); s('uPg', '2f', W, H); return s; }, quad = (b, n) => { [1, 2, 3].forEach(i => gl.disableVertexAttribArray(i)); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.vertexAttribPointer(0, n, gl.FLOAT, false, 0, 0); gl.enableVertexAttribArray(0); };
    /* 停在纸上的水珠：几时落、几时渗下去 */
    const BD = [[.45, .40, 11, 250, 440], [.80, .20, 7, 700, 900], [.20, .53, 6, 860, 1080], [.66, .60, 7.5, 960, 1190], [.38, .17, 6, 1100, 1330], [.30, .78, 7, 1180, 1400]], bd = new Float32Array(24);
    /* 路已经画好了，纸盖在上面。tk 是路上那张票这一刻的样子 */
    return (t, tk) => {
      const am = .40 * sg(t, 40, 420, E.out2) + .24 * sg(t, 520, 1080, IO) + .36 * sg(t, 1000, 1750, IO), fr = mix(-.05, 1.6, sg(t, 20, 900, E.out2)), rt = sg(t, 150, 2080), wv = sg(t, 60, 300) * 1, L3 = t / 1000;
      let s; gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT);
        gl.enable(gl.DEPTH_TEST); s = set(G.pap); s('uPic', '1i', 10); s('uCr', '1i', 6); s('uSh', '1i', 7); s('uWt', '1i', 8); s('uTe', '1i', 9); s('uRg', '1i', 12); s('uFb', '1i', 13); s('uFa', '1f', 1); s('uT', '1f', rt); s('uTk', '1f', 0); s('uS', '2f', W, H); s('uBox', '4f', k.x + k.w / 2, k.y + k.h / 2, k.w / 2, k.h / 2); s('uDk', '1f', sg(t, 900, 1700)); BD.forEach((b, i) => bd.set([b[0] * W, b[1] * H, b[2] * mix(.7, 1, sg(t, b[3], b[3] + 50)) * (1 + .25 * sg(t, b[4] - 60, b[4])), sg(t, b[3], b[3] + 16) * (1 - sg(t, b[4] - 40, b[4] + 90))], i * 4)); s('uBd', '4fv', bd); quad(G.pv, 3); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, G.ib);
        const lift = sg(t, 1150, 1700, IO); s('uLf', '4f', 10 + lift * 26, 14 + lift * 34, .55 * sg(t, 200, 700) * (1 - .45 * lift), k.r);
        const c0 = sg(t, 90, 560, E.out3) * .72 + sg(t, 600, 1300, IO) * .28, near = [];
        const shard = (q, i) => { const o = sg(t, q.t, q.t + 720, IO), f = sg(t, q.t + 430, q.t + 1130, E.in2); if (f >= 1) return; const cx = q.pv[0] * W, cy = q.pv[1] * H, sd = SEED[i];
          /* 撕口那头往人这边卷；没撕开的时候只有左上角和右下角翘着 */ const cn = (sd[0] * q.cu[0] * W + sd[1] * q.cu[1] * H), far = cn + mix(260, [142, 118, 84, 84, 132, 136][i], Math.min(1, o * 1.25)), cor = i === 0 ? [-.42, -.907, mix(16, -78, c0), mix(13, 15, c0)] : i === 5 ? [.70, .71, mix(890, 742, c0), mix(22, 40, c0)] : i === 1 ? [.60, -.80, mix(250, 160, sg(t, 480, 1300, IO)), 38] : [0, 0, 0, 0];
          s('uId', '1f', i); s('uOp', '1f', o); s('uNr', '1f', sg(f, .45, 1) * .7); s('uA', '4f', am, fr, wv, 1); s('uC1', '4f', ...cor); if (o > 0) s('uC2', '4f', q.cu[0], q.cu[1], far, q.cr); else s('uC2', '4f', 0, 0, 0, 0); s('uPv', '3f', cx, cy, 0); s('uTr', '3f', q.to[0] * f + [-12, 20, -16, 16, -14, 14][i] * o, q.to[1] * f + [-20, -26, 0, 0, 16, 10][i] * o, q.to[2] * f + o * 26); s('uZ', '1f', 0); s('uM', 'Matrix3fv', false, rot(...q.ax, q.a * (o * .62 + f * .4))); gl.drawElements(gl.TRIANGLES, G.sh[i][1], gl.UNSIGNED_SHORT, G.sh[i][0] * 2); };
        SH.forEach((q, i) => { if (sg(t, q.t + 430, q.t + 1130) > .25) near.push(i); else shard(q, i); });
        /* 票：贴在纸上一起皱；纸撕开以后留在原处飘一下，再顺着路上那张票的样子飞过去，叠上了就换成那张 */
        const fade = 1 - sg(t, ...SWAP); if (fade > 0) { const q = pose(tk, F, W), g = sg(t, 1560, SWAP[0] + 60, IO), M0 = rot(.55, .8, .22, -lift * (.34 + .10 * Math.sin(L3 * 2.1))), M = orth([0, 1, 2].map(i => mix(M0[i], q.X[i], g)), [0, 1, 2].map(i => mix(M0[3 + i], q.Y[i], g))).map((v, i) => i % 3 === 2 ? v * mix(1, P / F, g) : v) /* 两边视野不一样宽，前后的深浅按比例补回来 */, z = P - Math.exp(mix(Math.log(P - lift * 30), Math.log(P - q.z), g)), kz = (P - z) / P, sx = mix(k.x + k.w / 2 + lift * 4, q.x, g), sy = mix(k.y + k.h / 2 - lift * 16, q.y, g);
          gl.clear(gl.DEPTH_BUFFER_BIT); s('uPic', '1i', 11); s('uTk', '1f', 1); s('uNr', '1f', 0); s('uOp', '1f', 0); s('uFa', '1f', fade); s('uS', '2f', k.w, k.h); s('uA', '4f', am * .9, fr * 1.4 + .2, 0, .62 * (1 - g)); s('uC1', '4f', .77, -.64, mix(k.w * .77 + 10, k.w * .77 - 74 * (1 - g), sg(t, 120, 1700, x => .32 * sg(x, 0, .3, E.out2) + .68 * sg(x, .3, 1, IO))), 34); s('uC2', '4f', -.6, .8, mix(k.h * .8 + 10, k.h * .8 - 104 * (1 - g), sg(t, 900, 1900, IO)), 44); s('uPv', '3f', k.w / 2, k.h / 2, 0); s('uTr', '3f', W / 2 + (sx - W / 2) * kz - k.w / 2, H / 2 + (sy - H / 2) * kz - k.h / 2, z); s('uM', 'Matrix3fv', false, M); gl.drawElements(gl.TRIANGLES, G.tk[1], gl.UNSIGNED_SHORT, G.tk[0] * 2); s('uFa', '1f', 1); }
        if (near.length) { gl.clear(gl.DEPTH_BUFFER_BIT); s('uPic', '1i', 10); s('uTk', '1f', 0); s('uS', '2f', W, H); near.forEach(i => shard(SH[i], i)); }
    };
}
module.exports = {BLEED, outfit, sheet, SWAP};
