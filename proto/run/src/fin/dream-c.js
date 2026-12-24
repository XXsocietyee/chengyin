/* ================= 入梦的后半段：天黑 → 纸门 → 影子 → 门缝 → 拉开，走进真的第一屏 =================
   走进画（dream-c.js）和换封面（dream-c-any.js）用同一份。自己带着色器、网格和贴图，画在你那块画布上，不另开画布。
   坐标：门洞正中是原点，x 往右，y 朝下，z 往里（人站在 z<0 那边）。门洞 240×372；门槛下的地在 y = DREAM.tail.G。

   一、prep 里（可以不等点击）：const art = await DREAM.tail.prep();                         // 取图，只取一次
   二、有了 gl 以后：const K = DREAM.tail.make(gl, art, {look, W, H, dpr, F, path, side, grow, sky});
        look  主题名 stardust | paper | survival | cyber
        W、H  画布的 CSS 宽高；F 焦距（CSS 像素），c 用 660 * 票宽 / 320
        path  [[毫秒, 离门多远], …]，单调往里走，0 就是门槛；不给就从 1300 走到 -40 外
        side  可不给：[横, 竖]，进来那一刻眼睛偏多少，前 700 毫秒收回门前
        grow  可不给：s => 屋子多大（1 是原样）；at 可不给：s => [x, y, z]，屋子挪到哪
        sky   可不给：天黑之前的天色，32 个 [r,g,b]，从上到下（只有天黑前那几百毫秒看得见）
   三、每一帧：K.cam(s, n, hx, hy) 算好镜头 → K.back(mid) 画天、地、远树（mid 可不给，在天之后、地之前叫一次，画远山）→ 你自己的东西（在门后面的，如大猫）→ K.front() 画屋、门、影子、门前的地 → 你自己的东西（在门前面的）
        s  从后半段开头算起的毫秒，0 到 K.MS；可以倒着给。n 毫秒时钟（呼吸、步子）。hx、hy 手和倾斜，-1 到 1。
        K.back() 和 K.front() 会换掉当前着色器和顶点格式，画你自己的之前把你的换回来；贴图它只占 TEXTURE2 到 4，不动 0 和 1。
        K.view  {e:[x,y,z], yaw, pit, roll, M:Float32Array(9)}，给你自己的着色器用；K.light {gw 门光多强 0-1, col:[r,g,b], op 门开了多宽, night 天多黑 0-1}
   四、换底：K.LAND 那一刻起整屏都被盖满，公用层在底下打开真的第一屏；门缝在 K.LAND + 450 才开到看得见人。
        公用层在 land 那一刻会把 u 停住 500 毫秒，用 const vt = DREAM.tail.clock(land毫秒)，vt(u * ms, n) 得到不停的时间。全长 = ms + 500。
   五、K.free() 放掉它的贴图和着色器（整个 gl 都要丢的话不用叫）。 */
DREAM.tail = (() => {
  const DIR = 'assets/dream/c/', HX = 120, HY = 186, G = 232, TILT = -.2, S = (...a) => FIN.seg(...a);
  /* 取图：能用 createImageBitmap 就在后台解码，上传时主线程不卡；flat = 不预乘透明（木纹、纸纹那张要原值） */
  const load = async (s, flat) => { if (window.createImageBitmap) try { const b = await (await fetch(s)).blob(); return await createImageBitmap(b, {premultiplyAlpha: flat ? 'none' : 'premultiply', colorSpaceConversion: 'none'}); } catch (_) {} return new Promise((r, j) => { const i = new Image(); i.onload = () => r(i); i.onerror = j; i.src = s; }); }, rest = () => new Promise(r => setTimeout(r, 0));
  /* 四个主题：地 [星点, 雪, 湿路, 旧木地]，夜色 n，门光 g */
  const LOOK = {stardust: {th: [1, 0, 0, 0], n: [.31, .33, .45], g: [.86, .92, 1.1]}, survival: {th: [0, 1, 0, 0], n: [.32, .37, .46], g: [1.12, .84, .56]}, cyber: {th: [0, 0, 1, 0], n: [.22, .34, .48], g: [.62, 1.06, 1.05]}, paper: {th: [0, 0, 0, 1], n: [.42, .35, .32], g: [1.22, .96, .62]}};
  const VS = `attribute vec3 aP;attribute vec2 aU;attribute vec4 aC;attribute vec2 aM;uniform vec2 uR,uF,uSl;uniform vec3 uO,uE;uniform float uZ;uniform mat3 uV;varying vec3 vP;varying vec2 vU,vM,vL;varying vec4 vC;
void main(){vec2 d=aP.xy+uSl;vL=d;d=vec2(d.x,d.y-${G}.)*uZ+vec2(0.,${G}.);vec3 p=vec3(d.x*uR.x-d.y*uR.y,d.x*uR.y+d.y*uR.x,aP.z)+uO;vP=p;vU=aU;vC=aC;vM=aM;vec3 q=uV*(p-uE);gl_Position=vec4(q.x*uF.x,-q.y*uF.y,q.z-1.,q.z);}`;
  /* aM.x：0 实色带木纹 1 贴图 2 地 3 天 4 门纸 */
  const FS = `precision highp float;varying vec3 vP;varying vec2 vU,vM,vL;varying vec4 vC;uniform sampler2D uT,uG,uP;uniform vec3 uE,uN,uGt;uniform vec4 uTh,uPt;uniform float uA,uX,uGw,uOp,uSp;uniform vec3 uPc;
float hs(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*61.7);}float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hs(i),hs(i+vec2(1.,0.)),f.x),mix(hs(i+vec2(0.,1.)),hs(i+1.),f.x),f.y);}
/* 门里的光落在外面：纸后面透出来的是一片，门缝里出来的是一道，门开多宽它就多宽 */
float lt(float x,float dz){float xd=x*150./(150.+dz),pn=1.5+dz*.045,wg=uOp<=0.?0.:smoothstep(uOp+pn,uOp-pn,abs(xd))*exp(-dz/620.)*min(1.,uOp/6.);return wg*.9+.55*uGw*exp(-dz/230.)*exp(-x*x/62000.);}
void main(){vec4 c=vec4(vC.rgb,1.);float a=vC.a*uA;vec2 pc=vP.xy*660./(2560.+vP.z);float kd=vM.x;vec3 nt=mix(vec3(1.),uN,uX);
if(kd<.5){c.rgb*=1.+(texture2D(uG,vU).g-.42)*vM.y;c.rgb*=nt*mix(1.,.62+.5*smoothstep(260.,60.,length(vL*vec2(1.,.8))),uX);}
else if(kd<1.5){c=texture2D(uT,vU)*vec4(vC.rgb*nt,1.);float k=vP.z<-14.5?lt(vP.x,-vP.z)*1.05:uGw*(.55*smoothstep(-262.,-200.,vL.y)*exp(-vL.x*vL.x/30000.));c.rgb+=c.rgb*uGt*k*(.5+.9*uX);}
else if(kd<2.5){vec2 q=vP.xz+vec2(70.,1900.);float ds=vP.z-uE.z,far=smoothstep(120.,900.,ds);float i=mix(texture2D(uG,vec2(q.x/300.,q.y/330.)).r*.8,texture2D(uG,q/1100.).r,far),e=texture2D(uG,vec2(q.x/1900.+.3,q.y/700.)).g;c.rgb*=.9+.24*e;c.rgb=mix(c.rgb,vec3(.13,.13,.1),i*.8);c.rgb*=nt;
float sp=uSp<=0.?0.:1.-smoothstep(uSp*.62,uSp,length(vP.xz*vec2(1.,.8))+90.*vn(vP.xz/70.));float dz=max(0.,-vP.z);
if(uTh.x>0.){vec2 g=q/9.,f=fract(g)-.5;float r=hs(floor(g));float s=.8*smoothstep(.31*r,.02,length(f-(vec2(hs(floor(g)+7.),hs(floor(g)+3.))-.5)*.5))*step(.72,r);c.rgb=mix(c.rgb,vec3(.05,.05,.056)+s*(.5+.9*r)*smoothstep(1500.,150.,ds)+e*.05,uTh.x*sp);}
if(uTh.y>0.){float m=vn(q/150.)*.55+vn(q/47.)*.3+vn(q/13.)*.15;c.rgb=mix(c.rgb,mix(vec3(.10,.11,.125),vec3(.42,.47,.53),smoothstep(.36,.54,m))*(1.-i*.35),uTh.y*sp);}
if(uTh.z>0.){vec2 t=abs(fract(q/vec2(150.,190.))-.5);float jn=smoothstep(.485,.498,max(t.x,t.y)),w=texture2D(uG,vec2(q.x/90.,q.y/300.)).b,l=vn(vec2(q.x/60.,q.y/900.))*.65+vn(vec2(q.x/17.,q.y/240.))*.35;c.rgb=mix(c.rgb,vec3(.045,.07,.09)+mix(vec3(.02,.42,.44),vec3(.62,.36,.06),smoothstep(-120.,260.,q.x-70.+90.*sin(q.y/260.)))*(.08+pow(l,2.6)*1.5)*(.5+w)-jn*.02,uTh.z*sp);}
if(uTh.w>0.){vec2 t=abs(fract(q/vec2(130.,900.))-.5);float jn=smoothstep(.478,.497,t.x)+smoothstep(.496,.4995,t.y),wd=texture2D(uG,vec2(q.y/700.,q.x/120.)).g;c.rgb=mix(c.rgb,vec3(.20,.155,.115)*(.62+wd*.8)*(1.-.55*min(jn,1.)),uTh.w*sp);}
if(vP.z<0.)c.rgb+=uGt*(c.rgb*2.2+.05)*lt(vP.x,dz);}
else if(kd<3.5){float y=vU.y;vec3 n=mix(vec3(.02,.03,.075),vec3(.05,.1,.22),smoothstep(0.,.55,y));n=mix(n,vec3(.24,.17,.25),smoothstep(.5,.88,y));float br=texture2D(uG,vec2(vP.x/9000.,vP.y/700.)).b-.5,gl=exp(-pow((vP.x+500.)/2300.,2.));n=mix(n,vec3(.50,.13,.10),smoothstep(.62,1.02,y+br*.10)*gl);n=mix(n,vec3(.10,.09,.15),smoothstep(.7,1.,y)*(1.-gl)*.8);c.rgb=mix(c.rgb,n,uX);}
else if(kd>4.5){a*=.85*smoothstep(1.,.1,length(vU*2.-1.));}
else{float g=texture2D(uG,vL/150.).b-.5,b=.50+.62*exp(-dot((vL-vec2(-14.,70.))/vec2(150.,210.),(vL-vec2(-14.,70.))/vec2(150.,210.)));vec3 on=uGt*vec3(.98,.95,.88)*b;
/* 阿蓬的影子：离纸越远越散、越淡 */float sh=0.;if(uPt.z>0.){vec2 h=(vL-uPt.xy)/uPt.z;float cr=cos(uPc.z),sr=sin(uPc.z);h=vec2(h.x*cr+h.y*sr,-h.x*sr+h.y*cr);h=h*.5+.5;if(h.x>0.&&h.x<1.&&h.y>0.&&h.y<1.)sh=texture2D(uP,(h+uPc.xy)*vec2(.25,.5),uPt.w*(1.-.5*h.y)).a;}
c.rgb=mix(vC.rgb*nt,on,uGw)*(1.+g*.5);c.rgb*=mix(vec3(1.),vec3(.20,.15,.16),sh*(1.-.12*uPt.w));}
c.rgb*=1.+(texture2D(uG,pc/90.).b-.5)*.34;
gl_FragColor=vec4(c.rgb*(kd>.5&&kd<1.5?uA:a),(kd>.5&&kd<1.5?c.a*uA:a));}`;
  /* 单调三次插值：不会冲过头，也不会倒着走 */
  const curve = P => { const n = P.length, d = [], m = []; for (let i = 0; i < n - 1; i++) d[i] = (P[i + 1][1] - P[i][1]) / (P[i + 1][0] - P[i][0]); m[0] = d[0]; m[n - 1] = d[n - 2]; for (let i = 1; i < n - 1; i++) { if (d[i - 1] * d[i] <= 0) m[i] = 0; else { const a = P[i][0] - P[i - 1][0], b = P[i + 1][0] - P[i][0]; m[i] = 3 * (a + b) / ((2 * b + a) / d[i - 1] + (b + 2 * a) / d[i]); } }
    return t => { if (t <= P[0][0]) return P[0][1]; if (t >= P[n - 1][0]) return P[n - 1][1]; let i = 0; while (t > P[i + 1][0]) i++; const h = P[i + 1][0] - P[i][0], s = (t - P[i][0]) / h, q = s * s, c = q * s; return (2 * c - 3 * q + 1) * P[i][1] + (c - 2 * q + s) * h * m[i] + (-2 * c + 3 * q) * P[i + 1][1] + (c - q) * h * m[i + 1]; }; };
  /* 门前的坡：远处高 */
  const SL = [[-1664, 262], [-1480, 215], [-1200, 150], [-1000, 112], [-800, 76], [-550, 34], [-200, -20], [200, -74], [740, -143]], raw = z => { for (let i = 1; i < SL.length; i++) if (z <= SL[i][0]) return FIN.mix(SL[i - 1][1], SL[i][1], (z - SL[i - 1][0]) / (SL[i][0] - SL[i - 1][0])); return -143; }, gy = z => raw(z) + 47 + G;
  const mesh = J => { const V = [], O = {}, U = J.uv, mix = FIN.mix;
    const v = (p, u, c, m) => V.push(p[0], p[1], p[2], u[0], u[1], c[0] / 255, c[1] / 255, c[2] / 255, c[3] == null ? 1 : c[3], m[0], m[1]), quad = (a, b, c, d, ua, ub, uc, ud, col, m, col2) => { const e = col2 || col; v(a, ua, col, m); v(b, ub, col, m); v(c, uc, e, m); v(a, ua, col, m); v(c, uc, e, m); v(d, ud, e, m); }, W0 = 246, obj = (n, f) => { const s = V.length / 11; f(); O[n] = {a: s, n: V.length / 11 - s}; };
    const bx = (x0, y0, x1, y1, z, col, g = 0, vt, col2) => quad([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], ...(vt ? [[y0 / 340, x0 / 60], [y0 / 340, x1 / 60], [y1 / 340, x1 / 60], [y1 / 340, x0 / 60]] : [[x0 / 340, y0 / 60], [x1 / 340, y0 / 60], [x1 / 340, y1 / 60], [x0 / 340, y1 / 60]]), col, [0, g], col2), INK = [40, 24, 18], /* 木条：贴版画窗棂的真像素，竖的横的都用它 */ B = (a, c, d, f, z, col = [255, 255, 255], vt) => { const [, u, w, uw, uh] = U.post, L = vt ? f - c : d - a, k = Math.min(1, L / 420), q = w + ((Math.abs(a * 7 + c * 3) % 97) / 97) * uh * (1 - k), e = q + uh * k, A = u + uw * .02, Z = u + uw * .98; quad([a, c, z], [d, c, z], [d, f, z], [a, f, z], ...(vt ? [[A, q], [Z, q], [Z, e], [A, e]] : [[A, q], [A, e], [Z, e], [Z, q]]), col, [1, 0]); },
      spr = (n, z, x0 = U[n][5], y0 = U[n][6], w = U[n][7], h = U[n][8], col = [255, 255, 255], flip) => { const [, a, b, c, d] = U[n], u0 = flip ? a + c : a, u1 = flip ? a : a + c; quad([x0, y0, z], [x0 + w, y0, z], [x0 + w, y0 + h, z], [x0, y0 + h, z], [u0, b], [u1, b], [u1, b + d], [u0, b + d], col, [1, 0]); };
    /* 天：和 c 里的天同一条地平线 */ obj('sky', () => { const S = J.sky, N = S.length, W = y => (y - 240) * 9660 / 660 + 47 + G, y = i => i * 187 / (N - 1), f = (a, b, ca, cb, ta, tb) => quad([-14000, W(a), 7100], [14000, W(a), 7100], [14000, W(b), 7100], [-14000, W(b), 7100], [0, ta], [0, ta], [0, tb], [0, tb], ca, [3, 0], cb); f(-900, 0, [7, 11, 36], S[0], 0, 0); for (let i = 0; i < N - 1; i++) f(y(i), y(i + 1), S[i], S[i + 1], i / (N - 1), (i + 1) / (N - 1)); f(187, 420, S[N - 1], S[N - 1], 1, 1); });
    const gc = z => { const u = clamp((z + 1140) / 460, 0, 1), k = clamp((z + 600) / 1300, 0, 1); return [mix(mix(54, 128, u), 140, k), mix(mix(100, 122, u), 132, k), mix(mix(78, 98, u), 116, k)]; }, gr = (z1, z0) => { for (let z = z1; z > z0;) { const n = Math.max(z0, z - 100); for (let x = -3000; x < 3000; x += 1000) quad([x, gy(z), z], [x + 1000, gy(z), z], [x + 1000, gy(n), n], [x, gy(n), n], [0, 0], [0, 0], [0, 0], [0, 0], gc(z), [2, 0], gc(n)); z = n; } };
    obj('ground', () => { gr(740, 0); gr(0, -1664); }); O.fore = {a: O.ground.a + 8 * 36, n: O.ground.n - 8 * 36};
    obj('trees', () => { const [, a, b, c, d, x, y, w, h] = U.trees, s = 3260 / 660, Y = q => (q - 240) * s + 47 + G; for (let i = -4; i < 5; i++) { const X = (x + i * w - 180) * s - 70, u0 = i & 1 ? a + c : a, u1 = i & 1 ? a : a + c; quad([X, Y(y), 700], [X + w * s, Y(y), 700], [X + w * s, Y(y + h), 700], [X, Y(y + h), 700], [u0, b], [u1, b], [u1, b + d], [u0, b + d], [255, 255, 255], [1, 0]); } });
    /* 屋：墙一直扎进地里，门前的地后画，把墙脚埋住 */
    obj('wall', () => { const W = 216, e = 17, t = -HY - e - 6; for (const s of [-1, 1]) { const a = s < 0 ? -W : HX + e, b = s < 0 ? -HX - e : W; bx(a, t, b, 70, 3, [196, 180, 146], .25, 0, [168, 150, 120]); bx(a, 70, b, 440, 3, [118, 80, 60], .7, 1); for (let x = a + 13; x < b; x += 13) bx(x, 70, x + 1.1, 440, 2.9, INK); B(a, 62, b, 73, 2.8, [214, 196, 186]); B(s < 0 ? -W : W - 11, t, s < 0 ? -W + 11 : W, 440, 2.7, [214, 196, 186], 1); }
      bx(-HX - e, HY, HX + e, 440, 3, [84, 74, 66], .3); });
    obj('roof', () => { bx(-W0, -HY - 24, W0, -HY - 14, 1, [40, 30, 24], .2, 0, [90, 70, 52]); spr('eave', -8); });
    /* 门槛前踩着的那一块，和墙脚的草、雪：先画它们再画门前的地，坡把它们的脚埋住 */
    obj('stone', () => spr('stone', -16, -150, 192, 300, 84)); obj('snow', () => { spr('snow', -15, -300, 178, 210, 96); spr('snow', -15, 96, 158, 214, 96, [255, 255, 255], 1); spr('snow', -16, -146, 176, 292, 100); }); obj('deck', () => { quad([-190, 236, -15], [210, 236, -15], [210, 316, -15], [-190, 316, -15], [0, 0], [1, 0], [1, 1], [0, 1], [12, 8, 8], [5, 0]); spr('deck', -16, -150, 188, 300, 84); });
    obj('weed', () => { spr('tuf0', -20, -268, 224, 130, 56); spr('tuf2', -22, -190, 234, 70, 34, [220, 220, 220]); spr('tuf1', -20, 142, 158, 120, 60); });
    [0, 1].forEach(s => { const x0 = s ? -1 : -HX - 2, x1 = s ? HX + 2 : 1, z = s ? -2 : -4; obj('paper' + s, () => quad([x0, -HY, z], [x1, -HY, z], [x1, HY, z], [x0, HY, z], [0, 0], [1, 0], [1, 1], [0, 1], [236, 222, 190], [4, 0]));
      obj('sash' + s, () => { for (let i = 1; i < 3; i++) { const x = mix(x0 + 7, x1 - 7, i / 3); bx(x - 1.4, -HY, x + 1.4, HY, z - 2, [74, 46, 34], .5, 1); } for (let i = 1; i < 7; i++) { const y = mix(-HY + 8, HY - 26, i / 6); bx(x0, y - 1.4, x1, y + 1.4, z - 2, [80, 50, 36], .5); } B(x0, HY - 26, x1, HY, z - 2, [190, 170, 160]); B(x0, -HY - 7, x1, -HY + 8, z - 2, [205, 186, 176]); B(x0, -HY, x0 + 7, HY, z - 2, [205, 186, 176], 1); B(x1 - 7, -HY, x1, HY, z - 2, [205, 186, 176], 1); }); });
    obj('gap', () => bx(-HX, -HY, HX, HY, 0, [255, 255, 255]));
    obj('jamb', () => { const e = 17; B(-HX - e, -HY, -HX, HY, -12, [186, 164, 150], 1); B(HX, -HY, HX + e, HY, -12, [186, 164, 150], 1); B(-HX - e - 8, -HY - e, HX + e + 8, -HY, -13, [196, 172, 158]); B(-HX - e - 14, HY, HX + e + 14, HY + e, -13, [206, 184, 170]); });
    return {V: new Float32Array(V), O}; };

  let art = null;
  const prep = () => art || (art = Promise.all([load(DIR + 'night.webp'), load(DIR + 'tile.webp', 1), load('pet/walkf.webp'), fetch(DIR + 'atlas.json').then(r => r.json())]).then(([im, tile, pet, J]) => { /* 阿蓬的影子：就是它走路那张图，只留轮廓。换宠物只换图 */ const pc = h('canvas', {width: 1024, height: 512}), x = pc.getContext('2d'); for (let i = 0; i < 8; i++) { const f = i * 2; x.drawImage(pet, f % 8 * 480, (f >> 3) * 508, 480, 508, (i % 4) * 256 + 14, (i >> 2) * 256 + 6, 228, 242); } return {im, tile, pc, J}; }).catch(e => { art = null; throw e; }));
  const PATH = [[0, 1300], [500, 1000], [950, 760], [1300, 600], [1700, 380], [2050, 190], [2300, 90]];
  const make = (gl, A, o) => {
    const {V, O} = mesh(o.sky ? {...A.J, sky: o.sky} : A.J), sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(x)); return x; }, pr = gl.createProgram(), vs = sh(gl.VERTEX_SHADER, VS), fs = sh(gl.FRAGMENT_SHADER, FS); gl.attachShader(pr, vs); gl.attachShader(pr, fs); ['aP', 'aU', 'aC', 'aM'].forEach((n, i) => gl.bindAttribLocation(pr, i, n)); gl.linkProgram(pr); gl.useProgram(pr);
    const vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, V, gl.STATIC_DRAW); const L = {}; 'uR uF uSl uO uE uZ uV uT uG uP uN uGt uTh uPt uPc uA uX uGw uOp uSp'.split(' ').forEach(n => { L[n] = gl.getUniformLocation(pr, n); });
    const an = gl.getExtension('EXT_texture_filter_anisotropic'), tex = (u, im, rep) => { const t = gl.createTexture(), k = rep ? gl.REPEAT : gl.CLAMP_TO_EDGE; gl.activeTexture(gl.TEXTURE0 + u); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, !rep); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, k); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, k); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.generateMipmap(gl.TEXTURE_2D); if (an && rep) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(an.MAX_TEXTURE_MAX_ANISOTROPY_EXT))); return t; };
    const TX = [o.tex && o.tex.im ? null : tex(2, A.im), o.tex && o.tex.tile ? null : tex(3, A.tile, 1), tex(4, A.pc)]; if (o.tex) [[2, o.tex.im], [3, o.tex.tile]].forEach(([u, t]) => { if (t) { gl.activeTexture(gl.TEXTURE0 + u); gl.bindTexture(gl.TEXTURE_2D, t); } }); gl.activeTexture(gl.TEXTURE0);
    const K = LOOK[o.look] || LOOK.stardust, P = o.path || PATH, zAt = curve(P.map(([t, d]) => [t, Math.log(d + 90)])), M = new Float32Array(9), view = {e: [0, 0, 0], yaw: 0, pit: 0, roll: 0, M}, light = {gw: 0, col: K.g, op: 0, night: 0}, W = o.W, H = o.H, F = o.F; let s = 0, n = 0;
    const use = () => { gl.useProgram(pr); gl.bindBuffer(gl.ARRAY_BUFFER, vb); [[3, 0], [2, 3], [4, 5], [2, 9]].forEach(([k, q], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, k, gl.FLOAT, false, 44, q * 4); }); gl.uniform1i(L.uT, 2); gl.uniform1i(L.uG, 3); gl.uniform1i(L.uP, 4); gl.uniform2f(L.uF, F / (W / 2), F / (H / 2)); gl.uniformMatrix3fv(L.uV, false, M); gl.uniform3f(L.uE, ...view.e); gl.uniform3f(L.uN, ...K.n); gl.uniform3f(L.uGt, ...K.g); gl.uniform4f(L.uTh, ...K.th); gl.uniform1f(L.uA, 1); gl.uniform1f(L.uX, light.night); gl.uniform1f(L.uGw, light.gw); gl.uniform1f(L.uOp, light.op * 118); gl.uniform1f(L.uSp, 760 * S(s, 420, 900, FIN.E.io) + 1200 * S(s, 900, 1600, FIN.E.io)); gl.uniform4f(L.uPt, 0, 0, 0, 0); flat(); };
    const flat = () => { gl.uniform2f(L.uR, 1, 0); gl.uniform2f(L.uSl, 0, 0); gl.uniform3f(L.uO, 0, 0, 0); gl.uniform1f(L.uZ, 1); }, draw = (k, x = 0) => { gl.uniform2f(L.uSl, x, 0); gl.drawArrays(gl.TRIANGLES, O[k].a, O[k].n); };
    const aim = (yaw, pit, roll) => { view.yaw = yaw; view.pit = pit; view.roll = roll; const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pit), sp = Math.sin(pit), cr = Math.cos(roll), sr = Math.sin(roll), a = [cy, 0, -sy], b = [-sy * sp, cp, -cy * sp], f = [sy * cp, sp, cy * cp]; for (let i = 0; i < 3; i++) { M[i * 3] = cr * a[i] - sr * b[i]; M[i * 3 + 1] = sr * a[i] + cr * b[i]; M[i * 3 + 2] = f[i]; } };
    const state = () => { const E = FIN.E; light.night = S(s, 60, 700, E.io); light.gw = S(s, 200, 640, E.io); light.op = .012 * S(s, 200, 500) + .075 * S(s, 930, 1120, E.out3) + .913 * S(s, 1160, 1760, E.io); };
    const me = {MS: 2310, LAND: 500, view, light,
      cam(s_, n_, hx = 0, hy = 0) { s = s_; n = n_; const E = FIN.E, d = Math.exp(zAt(s)) - 90, sd = o.side || [0, 0], k = 1 - S(s, 0, 700, E.io), near = S(s, 1300, 2100), am = 1 - .6 * near, sw = Math.sin(n / 1370) * 2.4, br = Math.sin(n / 900) * 2, x = (hx * 46 + sw) * am, y = (hy * 26 + br) * am;
        view.e[0] = sd[0] * k + /* 门缝对着阿蓬的眼睛 */ W * .1 / F * d * S(s, 300, 900, E.io) * (1 - S(s, 1250, 1800, E.io)) + x; view.e[1] = sd[1] * k + y; view.e[2] = -d; aim(hx * .1 - x / 900, hy * .06 - y / 900, TILT * S(s, 120, 900, E.io)); state(); return view; },
      /* 自己摆镜头（隔着窗看进来的时候用），不走 cam */ pose(e, yaw, pit, roll, s_, n_) { s = s_; n = n_; view.e = e; aim(yaw, pit, roll); state(); },
      back(mid) { use(); draw('sky'); if (mid) { mid(); use(); } draw('ground'); draw('trees'); },
      front() { use(); const z = o.grow ? o.grow(s) : 1, p = o.at ? o.at(s) : [0, 0, 0]; if (view.e[2] < p[2] - 14) { gl.uniform2f(L.uR, Math.cos(-view.roll), Math.sin(-view.roll)); gl.uniform1f(L.uZ, z); gl.uniform3f(L.uO, ...p);
          draw('wall'); draw('roof'); const op = light.op; if (op > 0) { gl.blendFunc(gl.ZERO, gl.ONE_MINUS_SRC_ALPHA); draw('gap'); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); }
          /* 影子从里屋的台阶走上来：两只角先冒出门板，再是肩膀；离纸越近越小越实，一步一颠，最后停在它真正站的地方 */
          const w = S(s, 440, 940, FIN.E.out2); if (w > 0 && op < .9) { const st = Math.min(1, w * 1.001), f = w < 1 ? Math.floor(s / 70) % 8 : 0, bob = Math.abs(Math.sin(s / 140 * Math.PI)) * (1 - w); gl.uniform4f(L.uPt, FIN.mix(26, -36, st), FIN.mix(330, -110, st) - bob * 22, FIN.mix(180, 138, st), 3.6 * (1 - w)); gl.uniform3f(L.uPc, f % 4, f >> 2, Math.sin(s / 140 * Math.PI) * .07 * (1 - w)); }
          draw('paper0', -op * 118); draw('paper1', op * 118); draw('sash0', -op * 118); draw('sash1', op * 118); draw('jamb'); draw(K.th[1] ? 'snow' : 'weed'); if (!K.th[1] && !K.th[3]) draw('stone'); }
        flat(); draw('fore'); if (K.th[3] && view.e[2] < p[2] - 40) { gl.uniform2f(L.uR, Math.cos(-view.roll), Math.sin(-view.roll)); gl.uniform1f(L.uZ, z); gl.uniform3f(L.uO, ...p); draw('deck'); flat(); } },
      free() { TX.forEach(t => t && gl.deleteTexture(t)); gl.deleteBuffer(vb); gl.deleteProgram(pr); gl.deleteShader(vs); gl.deleteShader(fs); }};
    return me; };
  /* land 那一刻公用层把 u 停住 500 毫秒；这里把停住的时间补回来，镜头不停 */
  const clock = land => { let ln = 0; return (t, n) => { if (t >= land - .01 && !ln) ln = n; return t + (ln ? Math.min(500, n - ln) : 0); }; };
  /* 图不再要了就丢（下次 prep 重新取） */ const drop = () => { const a = art; art = null; a && a.then(q => [q.im, q.tile].forEach(b => b.close && b.close())).catch(() => 0); };
  return {prep, drop, load, rest, make, clock, curve, gy, G, HX, HY, LOOK};
})();

/* 入梦 c：走进画。版画拆成十几层放进真的三维里，透视镜头走进去。
   开头的眼位 E0 在票前 660；每一层按自己的远近放大，从 E0 看过去和票面重合，镜头一动才错开。
   单位 = 封面像素；z=0 是票面，往里为正，y 朝下。田尽头那间屋的窗里是第二份同样的世界，缩到 K 倍，真的穿过去。
   猫、毛巾、碗、签、远山、人群是从高清扫描里抠的，其余照它重画，来历见 assets/dream/c/SOURCES.md */
{ const DIR = 'assets/dream/c/', D0 = 660, K = .1125, HUT = [-61, -60, 1700], SHJ = [70, -47 - DREAM.tail.G, 1900];
  const {load, rest} = DREAM.tail;
  const VS = `attribute vec3 aP;attribute vec2 aU;attribute vec4 aC;attribute vec2 aM;uniform vec2 uPv,uR,uS,uF,uC;uniform vec3 uO,uE;uniform float uB;uniform mat3 uV;varying vec3 vP;varying vec2 vU,vM;varying vec4 vC;
void main(){vec2 d=(aP.xy-uPv)*uS;vec3 p=vec3(d.x*uR.x-d.y*uR.y,d.x*uR.y+d.y*uR.x,0.)+vec3(uPv,aP.z)+uO;p.x+=uB*aM.y;vP=p;vU=aU;vC=aC;vM=aM;vec3 q=uV*(p-uE);gl_Position=vec4(q.x*uF.x+uC.x*q.z,-q.y*uF.y+uC.y*q.z,q.z-1.,q.z);}`;
  /* aM.x：0 实色带木纹 1 贴图 2 田 3 天 4 票面（从中间化开）；aM.y：纹理多重 */
  const FS = `precision highp float;varying vec3 vP;varying vec2 vU,vM;varying vec4 vC;uniform sampler2D uT,uG;uniform vec3 uE,uL,uN;uniform vec4 uK,uLt;uniform vec3 uGt;uniform float uA,uQ,uW,uX;
void main(){vec4 c=vec4(vC.rgb,1.);float a=vC.a*uA,li=0.;vec3 clC=vec3(0.);vec2 pc=vP.xy*660./(660.+vP.z);float kd=vM.x;
if(kd<.5){c.rgb*=1.+(texture2D(uG,vU).g-.42)*vM.y;}
else if(kd<1.5){vec4 t=texture2D(uT,vU);c=t*vec4(vC.rgb,1.);
/* 大猫：光只从门里来，照得到的是下巴、腮和胸口，头顶和背留在夜里 */if(uLt.w>0.){vec2 q=vec2((vP.x-uLt.x)/uLt.z,(vP.y-uLt.y)/uLt.z);li=uLt.w*smoothstep(1.,.12,length(q)+.05*(texture2D(uG,vP.xy/700.).b-.5));}clC=c.rgb;}
else if(kd<2.5){float far=smoothstep(120.,900.,vP.z-uE.z);float i=mix(texture2D(uG,vec2(vP.x/300.,vP.z/330.)).r*.8,texture2D(uG,vec2(vP.x/1100.,vP.z/1100.)).r,far);float e=texture2D(uG,vec2(vP.x/1900.+.3,vP.z/700.)).g;c.rgb*=.9+.24*e;c.rgb=mix(c.rgb,vec3(.13,.13,.1),i*.8);}
else if(kd<3.5){float y=vU.y;vec3 n=mix(vec3(.02,.03,.07),vec3(.05,.1,.22),smoothstep(0.,.55,y));n=mix(n,vec3(.30,.22,.30),smoothstep(.5,.86,y));n=mix(n,vec3(.52,.13,.12),smoothstep(.82,1.,y));c.rgb=mix(c.rgb,n,uX);}
else if(kd>4.5){vec2 q=vU*2.-1.;a*=smoothstep(1.,.1,length(q));}
else{vec4 t=texture2D(uT,vU);float r=length((vU-vec2(.44,.42))*vec2(1.,1.5));a*=max(smoothstep(uW-.32,uW,r+(texture2D(uG,vU).g-.4)*.1),smoothstep(.57,.76,vU.y));c=t;}
if(kd<3.8){float g=texture2D(uG,pc/90.).b-.5;c.rgb*=1.+g*.34;}
c.rgb*=mix(uL,uL*uN,kd>2.5?0.:uX);if(kd>.5&&kd<1.5)c.rgb+=clC*uGt*li;
if(uQ>0.){float t=(0.-uE.z)/max(vP.z-uE.z,1e-4);if(vP.z<0.)discard;vec2 h=uE.xy+t*(vP.xy-uE.xy);vec2 q=abs(h)-(uK.xy-uK.z);float d=length(max(q,0.))+min(max(q.x,q.y),0.)-uK.z;a*=clamp(.5-d*uK.w,0.,1.);}
if(kd>.5&&kd<4.5&&(kd<1.5||kd>3.8))gl_FragColor=vec4(c.rgb*a,c.a*a);else gl_FragColor=vec4(c.rgb*a,a);}`;

  const curve = DREAM.tail.curve;
  /* 走路的节拍（毫秒 → 走到哪）。离目标的距离取对数，越近越慢，眼里的速度才匀 */
  const R1 = 1734, p1 = curve([[0, -660], [380, -640], [760, -470], [1000, -270], [1230, -60], [1450, 40], [1720, 98], [1900, 180], [2060, 330], [2260, 760], [2440, 1215], [2600, 1500], [2760, 1656], [2900, 1704], [3000, 1714]].map(([t, z]) => [t, Math.log(R1 - z)])),
    z1 = t => R1 - Math.exp(p1(t));
  /* 时间：vt 是从点下去算起的真时间，前半段换算成 t（0 到 2760），后半段交给 DREAM.tail，s = vt - V0 */
  const V0 = 2640, warp = curve([[0, 0], [400, 470], [760, 930], [V0, 2890]]), LAND = V0 + 500, MS = V0 + 2310 - 500;
  const PATH = [...[-60, -30, 0].map(q => [q, SHJ[2] - (z1(warp(V0 + q)) - HUT[2]) / K]), [110, 1790], [230, 1610], [380, 1270], [560, 980], [760, 830], [960, 735], [1200, 620], [1500, 450], [1800, 270], [2060, 140], [2310, 50]];

  const mesh = (J) => { const V = [], O = {}, U = J.uv; let cur = null;
    const v = (p, u, c, m) => V.push(p[0], p[1], p[2], u[0], u[1], c[0] / 255, c[1] / 255, c[2] / 255, c[3] == null ? 1 : c[3], m[0], m[1]);
    const quad = (a, b, c, d, ua, ub, uc, ud, col, m, col2) => { const e = col2 || col; v(a, ua, col, m); v(b, ub, col, m); v(c, uc, e, m); v(a, ua, col, m); v(c, uc, e, m); v(d, ud, e, m); };
    const w = (x, y, z) => { const s = (D0 + z) / D0; return [(x - 180) * s, (y - 240) * s, z]; };
    const obj = (n, o, f) => { const s = V.length / 11; f(); O[n] = Object.assign({a: s, n: V.length / 11 - s, t: U[n] ? PG[U[n][0]] : 0}, o); }, PG = [0, 1, 3];
    /* 四个封面坐标的角 [x,y,z]，实色；g = 木纹多重，dir = 木纹横竖 */
    const face = (P, col, g = 0, dir = 0, col2) => { const W = P.map(p => w(...p)), u = P.map(p => dir ? [p[1] / 340 + p[0] * .003, p[0] / 60] : [p[0] / 340, (p[1] + p[2]) / 60]); quad(...W, ...u, col, [0, g], col2); };
    const rect = (x0, y0, x1, y1, z, col, g, dir) => face([[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], col, g, dir);
    const sl = (x0, x1, f, t, z, col, g) => face([[x0, f(x0) - t / 2, z], [x1, f(x1) - t / 2, z], [x1, f(x1) + t / 2, z], [x0, f(x0) + t / 2, z]], col, g);
    const spr = (n, z, o = {}) => { const [t, a, b, c, d, x, y, ww, hh] = U[n], X = o.x == null ? x : o.x, Y = o.y == null ? y : o.y, s = o.s || 1, A = w(X, Y, z), B = w(X + ww * s, Y + hh * s, z), C = o.world ? [[X, Y, z], [X + ww * s, Y + hh * s, z]] : [A, B], u0 = o.flip ? a + c : a, u1 = o.flip ? a : a + c; quad([C[0][0], C[0][1], z], [C[1][0], C[0][1], z], [C[1][0], C[1][1], z], [C[0][0], C[1][1], z], [u0, b], [u1, b], [u1, b + d], [u0, b + d], o.c || [255, 255, 255], [1, 0]); const L = V.length; for (const k of [6, 5, 3]) V[L - k * 11 + 10] = o.bend || 0; };
    const DK = [62, 34, 24], PK = [224, 146, 112], OR = [226, 156, 92], CR = [246, 236, 208], GN = [92, 88, 62];
    /* 直接贴版画：f(u,v) 给出封面坐标和远近；出了画边就折回来，斜的木条按坡度跟着错 */
    const fold = (x, a, b) => { const L = b - a; let t = ((x - a) % (2 * L) + 2 * L) % (2 * L); return a + (t > L ? 2 * L - t : t); };
    const pic = (f, nu, nv, a, b, k = 0) => { const P = (i, j) => { const [x, y, z] = f(i / nu, j / nv), X = fold(x, a, b); return [w(x, y, z), [X / 360, Math.min(479.5, Math.abs(y + (X - x) * k)) / 480]]; }; for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const A = P(i, j), B = P(i + 1, j), C = P(i + 1, j + 1), D = P(i, j + 1); quad(A[0], B[0], C[0], D[0], A[1], B[1], C[1], D[1], [255, 255, 255], [1, 0]); } }, mx = FIN.mix;
    /* —— 外面 —— */
    obj('sky', {z: 9000}, () => { const S = J.sky, N = S.length, y = i => i * 187 / (N - 1), f = (a, b, ca, cb, ta, tb) => { const A = w(180, a, 9000)[1], B = w(180, b, 9000)[1]; quad([-14000, A, 9000], [14000, A, 9000], [14000, B, 9000], [-14000, B, 9000], [0, ta], [0, ta], [0, tb], [0, tb], ca, [3, 0], cb); }; f(-900, 0, [7, 11, 36], S[0], 0, 0); for (let i = 0; i < N - 1; i++) f(y(i), y(i + 1), S[i], S[i + 1], i / (N - 1), (i + 1) / (N - 1)); f(187, 420, S[N - 1], S[N - 1], 1, 1); });
    obj('fuji', {t: 1, z: 6500}, () => spr('fuji', 6500));
    /* 田：一条起伏的坡，远处高 */
    const G = [[236, 262], [420, 215], [700, 150], [900, 112], [1100, 76], [1350, 34], [1700, -20], [2100, -74], [2640, -143]], gy = z => { for (let i = 1; i < G.length; i++) if (z <= G[i][0]) return FIN.mix(G[i - 1][1], G[i][1], (z - G[i - 1][0]) / (G[i][0] - G[i - 1][0])); return -143; }, gc = z => { const u = clamp((z - 760) / 460, 0, 1), k = clamp((z - 1300) / 1300, 0, 1); return [FIN.mix(FIN.mix(54, 128, u), 140, k), FIN.mix(FIN.mix(100, 122, u), 132, k), FIN.mix(FIN.mix(78, 98, u), 116, k)]; };
    obj('ground', {z: 2640}, () => { for (let z = 2640; z > 236;) { const n = Math.max(236, z - 100); for (let x = -3000; x < 3000; x += 1000) quad([x, gy(z), z], [x + 1000, gy(z), z], [x + 1000, gy(n), n], [x, gy(n), n], [0, 0], [0, 0], [0, 0], [0, 0], gc(z), [2, 0], gc(n)); z = n; } });
    obj('trees', {z: 2600}, () => { const [, , , , , x, , w0] = U.trees; for (let i = -4; i < 5; i++) spr('trees', 2600, {x: x + i * w0, flip: i & 1}); });
    obj('house', {t: 1, z: 1700}, () => { const [t, a, b, c, d, x, y, W, H] = U.house, p = (X, Y) => [X + HUT[0], Y + HUT[1], 1700]; quad(p(x, y), p(x + W, y), p(x + W, y + H), p(x, y + H), [a, b], [a + c, b], [a + c, b + d], [a, b + d], [255, 255, 255], [1, 0]); });
    /* 屋上那扇窗的木框，厚 5 */
    obj('hole', {z: 1705}, () => { const p = (X, Y, z) => [X + HUT[0], Y + HUT[1], z], X = 18, Y = 27, q = (a, b, c, d, col) => quad(a, b, c, d, [0, 0], [.4, 0], [.4, .06], [0, .06], col, [0, .5]), e = 2.2; const ring = (x, y, w0, z, col) => { q(p(-x - w0, -y - w0, z), p(x + w0, -y - w0, z), p(x + w0, -y, z), p(-x - w0, -y, z), col); q(p(-x - w0, y, z), p(x + w0, y, z), p(x + w0, y + w0, z), p(-x - w0, y + w0, z), col); q(p(-x - w0, -y, z), p(-x, -y, z), p(-x, y, z), p(-x - w0, y, z), col); q(p(x, -y, z), p(x + w0, -y, z), p(x + w0, y, z), p(x, y, z), col); };
      ring(X, Y, e + .5, 1698, DK); ring(X + .3, Y + .3, e - .1, 1697.9, [168, 104, 70]); [[-X, -Y, X, -Y], [X, -Y, X, Y], [X, Y, -X, Y], [-X, Y, -X, -Y]].forEach(([a, b, c, d], i) => q(p(a, b, 1698), p(c, d, 1698), p(c, d, 1701), p(a, b, 1701), i % 2 ? [120, 70, 46] : [150, 92, 60])); });
    /* 去赶酉市的那一长队人，原画里就在这个位置 */
    obj('crowd', {t: 1, z: 1350, g: gy(1350)}, () => { const [, , , , , x, , w0] = U.crowd; for (let i = -3; i < 4; i++) spr('crowd', 1350, {x: x + i * w0, flip: i & 1}); });
    /* 草：远处并成一长条，中间一丛一丛，近处是高过腰的芒草，从身边擦过去（可以拨开） */
    const r = rng(41), mid = z => FIN.mix(-24, -61, clamp((z - 330) / 1300, 0, 1)); [[1590, 1.5, [178, 170, 146]], [1450, 1.9, [196, 190, 164]], [1240, 2.6, [214, 210, 188]], [1090, 3, [230, 228, 210]]].forEach(([z, q, c], k) => obj('band' + k, {t: 3, z, g: gy(z)}, () => { for (let i = -5; i < 5; i++) spr('band', z, {world: 1, x: i * 260 * q + k * 97, y: gy(z) - 12.4 * q, s: q, c}); }));
    for (let k = 0; k < 4; k++) obj('tuf' + k, {t: 3, z: 1020 - k * 150, g: gy(970 - k * 150)}, () => { for (let i = 0; i < 5; i++) { const z = 1020 - k * 150 - i * 26, q = 1.3 + r() * 1.1, sd = i % 2 ? 1 : -1, x = mid(z) + sd * (70 + r() * 330); spr('tuf' + Math.floor(r() * 3), z, {world: 1, x: x - 30 * q, y: gy(z) - 25 * q, s: q, flip: r() > .5}); } });
    [[1530, 1, 74, 1.05], [1400, -1, 92, 1.15], [1250, 1, 100, 1.3], [1120, -1, 84, 1.2], [960, 1, 118, 1.45], [830, -1, 96, 1.35], [700, 1, 104, 1.4], [560, -1, 112, 1.5], [430, 1, 128, 1.4]].forEach(([z, sd, d, q], i) => { const x = mid(z) + sd * d; obj('sus' + i, {t: 1, z, x, sd, g: gy(z)}, () => spr('sus' + i % 3, z, {world: 1, x: x - 69 * q, y: gy(z) - 112 * q, s: q, flip: sd < 0, bend: 1})); });
    obj('bare', {t: 1, z: 620}, () => spr('bare', 620)); obj('bush', {z: 1180}, () => { [[1180, -230, 1.5], [1040, 150, 1.7], [900, -290, 1.9]].forEach(([z, x, q], i) => { const s = q * 2.27, h = U.bush[8] * s; spr('bush', z, {world: 1, x: x - 30, y: gy(z) - h * .8, s, flip: i & 1}); }); });
    /* 影子：光从左上来，都往右下倒 */ const shade = (P, c) => quad(...P, [0, 0], [1, 0], [1, 1], [0, 1], [18, 20, 26, c], [5, 0]);
    obj('shC', {z: 178, room: 1}, () => shade([[108, 296], [186, 316], [176, 338], [100, 318]].map(([x, y]) => w(x, y, 178)), .5));
    obj('shH', {z: 1712}, () => shade([[-128, gy(1790) - .5, 1790], [10, gy(1790) - .5, 1790], [40, gy(1610) - .5, 1610], [-118, gy(1610) - .5, 1610]], .7));
    obj('shS', {z: 660}, () => { [[186, 640, 40], [258, 600, 54], [212, 520, 70]].forEach(([x, z, r]) => { const [X] = w(x, 300, z); shade([[X - r * .6, gy(z + 20), z + 20], [X + r * 2.2, gy(z + 20), z + 20], [X + r * 2.6, gy(z - 60), z - 60], [X - r * .4, gy(z - 60), z - 60]], .55); }); });
    obj('roofB', {t: 1, z: 640}, () => spr('roofB', 640)); obj('hut0', {t: 1, z: 600}, () => spr('hut0', 600)); obj('roofA', {t: 1, z: 520}, () => spr('roofA', 520)); obj('pine', {t: 1, z: 480}, () => spr('pine', 480)); obj('roofC', {t: 1, z: 430}, () => spr('roofC', 430));
    /* —— 窗 —— */
    const wl = x => 284 + (x - 47) * .265, gl = x => 309.5 + (x - 46) * .27, fl = x => 319 + (x - 46) * .291, dl = x => 391 + (x - 46) * .352, X0 = -110, X1 = 470;
    obj('shoji', {t: 5, z: 231, room: 1}, () => { pic((u, v) => [mx(X0, 65, u), mx(-180, 292, v), 231], 20, 6, 47.2, 63.4, .12); pic((u, v) => { const x = mx(319, X1, u); return [x, mx(-180, wl(x), v), 231]; }, 20, 6, 321.5, 354, .11); });
    const rail = f => { const P = (x, d, z) => [x, f(x) + d, z]; face([P(68, 2.6, 228), P(316, 2.6, 228), P(316, 2.6, 240), P(68, 2.6, 240)], [138, 74, 48], .5); face([P(68, -2.6, 228), P(316, -2.6, 228), P(316, -2.6, 240), P(68, -2.6, 240)], [196, 124, 82], .5); sl(68, 316, f, 5.4, 228, PK, .5); [[70, 97.4], [107, 137], [147, 176.8], [186.8, 217], [227, 257], [267, 296.6], [307.4, 313.6]].forEach(([a, b]) => pic((u, v) => { const x = mx(a, b, u); return [x, f(x) + mx(-3.3, 3.3, v), 227.9]; }, 1, 1, 0, 360)); };
    obj('rail0', {t: 5, z: 240, room: 1}, () => rail(x => 121.5 + (x - 69) * .131)); obj('rail1', {t: 5, z: 240, room: 1}, () => rail(x => 142.5 + (x - 69) * .149));
    [[97.7, 106.9], [137.2, 146.8], [177, 186.7], [217.2, 226.8], [257, 266.7], [296.8, 307]].forEach(([a, b], i) => obj('post' + i, {t: 5, z: 238, room: 1}, () => { const y = wl((a + b) / 2) + 1, m = (a + b) / 2, T = -190; [[a, [176, 102, 74]], [b, [120, 66, 42]]].forEach(([x, c]) => face([[x, T, 222], [x, T, 238], [x, y, 238], [x, y, 222]], c, .5, 1)); rect(a, T, b, y, 222.1, DK); pic((u, v) => [mx(a + .55, b - .55, u), mx(T, y, v), 222], 1, 4, 0, 360); }));
    obj('sill', {t: 5, z: 231, room: 1}, () => { const g2 = x => gl(x) + 4.6; pic((u, v) => { const x = mx(X0, X1, u); return [x, mx(wl(x) - .5, gl(x), v), mx(231, 180, v)]; }, 24, 4, 48, 312, .27); pic((u, v) => { const x = mx(X0, X1, u); return [x, mx(gl(x), g2(x), v), mx(180, 172, v)]; }, 24, 1, 48, 312, .27); pic((u, v) => { const x = mx(X0, X1, u); return [x, mx(g2(x), fl(x) + .4, v), 171]; }, 24, 1, 48, 312, .28); });
    obj('dado', {t: 5, z: 172, room: 1}, () => { pic((u, v) => { const x = mx(X0, X1, u); return [x, mx(fl(x), dl(x), v), 171.5]; }, 24, 2, 48, 352, .32); pic((u, v) => { const x = mx(X0, X1, u), y = mx(dl(x) - .6, 700, v); return [x, y, mx(171, 40, v)]; }, 24, 10, 48, 300, .352); });
    obj('cat', {z: 180, room: 1}, () => spr('cat', 180)); obj('catB', {z: 180, room: 1}, () => spr('catB', 180)); for (let i = 0; i < 7; i++) obj('h' + i, {z: 179.6, room: 1}, () => spr('h' + i, 179.6)); obj('earL', {z: 179.8, room: 1}, () => spr('earL', 179.8)); obj('earR', {z: 179.7, room: 1}, () => spr('earR', 179.7));
    obj('towel', {z: 167, room: 1}, () => spr('towel', 167)); obj('bowl', {z: 174, room: 1}, () => spr('bowl', 174));
    obj('pill', {t: 5, z: 172, room: 1}, () => [[64, 70, 315], [314.4, 320, 386]].forEach(([a, b, y]) => { face([[b, -190, 166], [b, -190, 176], [b, y, 176], [b, y, 166]], [140, 78, 52], .5, 1); face([[a, -190, 166], [a, -190, 176], [a, y, 176], [a, y, 166]], [176, 102, 74], .5, 1); rect(a, -190, b, y, 166.1, DK); pic((u, v) => [mx(a + .4, b - .4, u), mx(-190, y, v), 166], 1, 4, 0, 360); }));
    obj('screen', {z: 92, room: 1}, () => { rect(X0 - 60, -260, 18, 780, 92, [238, 224, 190]); rect(17.6, -260, 46, 780, 91.6, [20, 19, 22]); for (let y = -240; y < 780; y += 112) spr('silk', 91.2, {y}); face([[46, -260, 91.6], [46, -260, 100], [46, 780, 100], [46, 780, 91.6]], [44, 40, 40]); rect(355, -260, 360, 780, 120, [24, 22, 22]); });
    obj('sign', {z: 64, room: 1}, () => spr('sign', 64)); obj('seal2', {z: 52, room: 1}, () => spr('seal2', 52)); obj('seal1', {z: 40, room: 1}, () => spr('seal1', 40));
    /* 雁：封面上那一行行小点，每个点一只 */
    const bird = [[158, 145], [163, 142], [168, 139.5], [165, 126], [170, 123.5], [169, 129], [175, 126], [177, 120], [190, 126], [195, 127], [189, 117], [188, 113], [195, 110], [202, 108], [208, 105], [204, 102], [209, 100], [214, 98], [197, 92], [202, 90.5], [203, 93], [207, 89], [208, 93.5], [213, 91], [230, 84.5], [234, 83], [239, 81]];
    for (let i = 0; i < 4; i++) obj('goose' + i, {z: 1500}, () => spr('goose' + i, 1500, {x: 170, y: 232, s: .24}));
    /* 票的边：剪开的纸，有厚度（z 从 0 到 1，厚薄在画的时候定） */
    obj('edge', {z: 0}, () => { const P = [], rr = 30; [[1, -1, -90], [1, 1, 0], [-1, 1, 90], [-1, -1, 180]].forEach(([sx, sy, a]) => { for (let i = 0; i <= 8; i++) { const q = (a + i * 11.25) * Math.PI / 180; P.push([sx * (160 - rr) + Math.cos(q) * rr, sy * (240 - rr) + Math.sin(q) * rr]); } }); P.forEach((p, i) => { const n = P[(i + 1) % P.length], L = p[1] + n[1] > 440 ? 1 : p[1] + n[1] < -440 ? .55 : .8, c = [[250, 242, 222], [214, 198, 166], [120, 104, 84]]; [[0, .12, 0], [.12, .86, 1], [.86, 1, 2]].forEach(([a, b, k]) => quad([p[0], p[1], a], [n[0], n[1], a], [n[0], n[1], b], [p[0], p[1], b], [i / 9, 0], [i / 9 + .1, 0], [i / 9 + .1, b], [i / 9, b], c[k].map(x => x * L), [0, .5])); }); });
    const full = (n, z) => obj(n, {z}, () => quad([-160, -240, z], [160, -240, z], [160, 240, z], [-160, 240, z], [0, 0], [1, 0], [1, 1], [0, 1], [255, 255, 255], [n === 'face' ? 4 : 1, 0])); full('face', 0);
    return {V: new Float32Array(V), O, bird, gy}; };

  /* 重的活全在 prep：取图、编着色器、传贴图、抠票上的字。票夹一开就做，点「开始游戏」只摆第一帧 */
  let kit = null;
  const prep = T => { const W = ph().offsetWidth, H = ph().offsetHeight, id = [T.id, T.name, T.cover, W, H].join(); if (kit && kit.id === id && !kit.used) return kit.p; if (kit && !kit.used) kit.free(); const me = kit = {id, used: 0, idle: 0, free() { clearInterval(this.tm); const x = this.gl && this.gl.getExtension('WEBGL_lose_context'); x && x.loseContext(); this.gl = null; if (this.cv) this.cv.width = this.cv.height = 1; DREAM.tail.drop(); if (kit === this) kit = null; }};
    /* 用完了，或者人离开票夹没点，就把显卡里的东西还回去 */
    me.tm = setInterval(() => { if (me.cv && me.cv.isConnected) { me.seen = 1; return; } if (me.used ? me.seen : !document.querySelector('.wlt') && ++me.idle > 3) me.free(); }, 700);
    me.p = make(T, W, H, me); me.p.catch(() => me.free()); return me.p; };
  async function make(T, W, H, me) {
    const tk = FIN.hand().ticket, dpr = clamp(devicePixelRatio || 1, 1, 2), card = [...document.querySelectorAll('.wlt-c')].pop(), [fc, iA, iB, iN, art] = await Promise.all([MORPH.face(T, tk.w, tk.h, Math.max(dpr, 2), false, card && {card}), load(DIR + 'room.webp'), load(DIR + 'land.webp'), load(DIR + 'plate.webp'), DREAM.tail.prep()]), J = art.J;
    const cv = h('canvas', {class: 'drc', width: Math.round(W * dpr), height: Math.round(H * dpr), 'aria-hidden': 'true'});
    const gl = me.gl = cv.getContext('webgl', {alpha: true, premultipliedAlpha: true, antialias: true, depth: false, stencil: false, preserveDrawingBuffer: false});
    const {V, O, bird} = mesh(J), sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(x)); return x; }, pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); ['aP', 'aU', 'aC', 'aM'].forEach((n, i) => gl.bindAttribLocation(pr, i, n)); gl.linkProgram(pr); gl.useProgram(pr);
    const vb = gl.createBuffer(), use = () => { gl.useProgram(pr); gl.bindBuffer(gl.ARRAY_BUFFER, vb); [[3, 0], [2, 3], [4, 5], [2, 9]].forEach(([n, o], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 44, o * 4); }); }; use(); gl.bufferData(gl.ARRAY_BUFFER, V, gl.STATIC_DRAW);
    const L = {}; 'uPv uR uS uF uC uO uE uV uT uG uL uN uK uA uQ uW uX uB uLt uGt'.split(' ').forEach(n => { L[n] = gl.getUniformLocation(pr, n); }); const an = gl.getExtension('EXT_texture_filter_anisotropic');
    const tex = (im, pot, rep) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, !rep); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im); const k = rep ? gl.REPEAT : gl.CLAMP_TO_EDGE; gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, k); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, k); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, pot ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); if (pot) { gl.generateMipmap(gl.TEXTURE_2D); if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(rep ? 8 : 2, gl.getParameter(an.MAX_TEXTURE_MAX_ANISOTROPY_EXT))); } return t; };
    const TX = []; /* 一张一张传，中间让出主线程 */ for (const [k, im, pot] of [[0, iA, 1], [1, iB, 1], [2, fc, 0], [3, art.im, 1], [5, iN, 1]]) { TX[k] = tex(im, pot); await rest(); } [iA, iB, iN].forEach(b => b.close && b.close()); const TG = tex(art.tile, 1, 1); await rest(); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, TG); gl.activeTexture(gl.TEXTURE0); gl.uniform1i(L.uT, 0); gl.uniform1i(L.uG, 1);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.viewport(0, 0, cv.width, cv.height); gl.clearColor(0, 0, 0, 0);
    me.cv = cv; /* 空画一遍，免得第一帧才真正编译 */ gl.uniform1f(L.uA, 0); gl.drawArrays(gl.TRIANGLES, 0, V.length / 11); gl.uniform1f(L.uA, 1);
    const Z = DREAM.tail.make(gl, art, {look: T.look, W, H, dpr, F: D0 * tk.w / 320, path: PATH, side: [HUT[0] - SHJ[0], HUT[1] - 31 - SHJ[1]], tex: {im: TX[3], tile: TG}, grow: s => FIN.mix(.17, 1, FIN.seg(s, 60, 520, FIN.E.io)), at: s => { const k = 1 - FIN.seg(s, 60, 520, FIN.E.io); return [(HUT[0] - SHJ[0]) * k, 0, 0]; }}); Z.pose([0, 0, -900], 0, 0, 0, 600, 0); Z.back(); Z.front(); use(); gl.clear(gl.COLOR_BUFFER_BIT);
    return {me, cv, gl, L, O, bird, TX, dpr, use, Z};
  }

  DREAM.of.c = {ms: MS, land: LAND / MS, hold: 1500 / MS, prep, async build(root, T, c, w) {
    const tk = c.hand.ticket, LK = DREAM.tail.LOOK[T.look] || DREAM.tail.LOOK.stardust; let got = 0; const p0 = prep(T).finally(() => { got = 1; });
    /* 还没备好就点了：票先朝你抬一抬，不干等 */ { const t0 = performance.now(), f = () => { if (got) return w.set({}); const q = (performance.now() - t0) / 1000; w.set({s: 1 + .03 * (1 - Math.exp(-q * 3)) + Math.sin(q * 3) * .004}); requestAnimationFrame(f); }; f(); }
    const {me, cv, gl, L, O, bird, TX, dpr, use, Z} = await p0; me.used = 1; root.append(cv);
    const F = D0 * tk.w / 320, W = c.W, H = c.H, S = FIN.seg, E = FIN.E, mix = FIN.mix, M = new Float32Array(9); let tx = -1, eye = [0, 0, 0], roll = 0, PX = 0, PY = 0;
    const draw = (n, o = {}) => { const q = O[n]; if (!q || q.z + (o.dz || 0) < eye[2] - 2 && !o.any) return; const t = o.t == null ? q.t : o.t; if (t !== tx) { gl.bindTexture(gl.TEXTURE_2D, TX[t]); tx = t; } const a = o.r || 0, p = o.p || [0, 0], s = o.s == null ? 1 : o.s; gl.uniform2f(L.uPv, p[0], p[1]); gl.uniform2f(L.uR, Math.cos(a), Math.sin(a)); gl.uniform2f(L.uS, o.sx == null ? s : o.sx, o.sy == null ? s : o.sy); gl.uniform3f(L.uO, o.x || 0, o.y || 0, o.dz || 0); gl.uniform1f(L.uA, o.a == null ? 1 : o.a); gl.uniform1f(L.uB, o.b || 0); gl.drawArrays(gl.TRIANGLES, q.a, q.n); };
    const cam = (e, yaw, pit, rl) => { eye = e; const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pit), sp = Math.sin(pit), cr = Math.cos(rl), sr = Math.sin(rl), a = [cy, 0, -sy], b = [-sy * sp, cp, -cy * sp], f = [sy * cp, sp, cy * cp]; for (let i = 0; i < 3; i++) { M[i * 3] = cr * a[i] - sr * b[i]; M[i * 3 + 1] = sr * a[i] + cr * b[i]; M[i * 3 + 2] = f[i]; } gl.uniformMatrix3fv(L.uV, false, M); gl.uniform3f(L.uE, e[0], e[1], e[2]); };
    const clip = (on, rr) => { gl.uniform1f(L.uQ, on ? 1 : 0); if (on) gl.uniform4f(L.uK, 160, 240, rr, F * dpr / Math.max(.5, -eye[2])); };
    const lit = (r, g, b) => gl.uniform3f(L.uL, r, g, b);
    /* 雁：back = 尾巴朝前倒着飞 */
    const geese = (n, k, back) => bird.forEach(([x, y], i) => { const s = (660 + 1500) / 660, q = n / 1000 * (back ? -1 : 1), f = Math.floor((n / 95 + i * 1.7) % 4), bob = Math.sin(n / 420 + i) * 2; draw('goose' + [0, 1, 2, 3][f], {any: eye[2] < 1490, p: [(172.4 - 180) * s, (234 - 240) * s], x: (x - 172.4) * s + (q * 34 + k) * (1 + i % 5 * .06), y: (y - 234) * s - (q * 12 + k * .35) + bob, r: -.3, s: 1 + Math.abs(k) * (back ? .02 : .002)}); });
    const ear = (n, t0) => { const v = n - t0; return v < 0 || v > 520 ? 0 : Math.exp(-v / 170) * Math.sin(v / 34) * .42; };
    /* v：0 = 第一次进来，1 = 第二次，全歪了 */
    const night = k => { gl.uniform1f(L.uX, k); gl.uniform3f(L.uN, LK.n[0], LK.n[1], LK.n[2]); };
    const world = (n, t) => { night(0); lit(1, 1, 1); draw('sky', {any: 1}); draw('fuji'); geese(n, S(t, 900, 2500) * 90); draw('ground'); draw('trees'); };
    /* 草：风里轻轻摇；走到跟前往外让；手指划过去就拨开，松手弹回来 */
    const bd = new Float32Array(9), bv = new Float32Array(9); let bn = 0, bk = 0;
    const push = (i, q, ox, n) => { const dz = q.z - eye[2], th = c.touch || {}, near = Math.max(0, 1 - dz / 330); let g = q.sd * near * near * 34; if (th.down && dz > 20) { const sx = W / 2 + (q.x + ox - eye[0]) / dz * F, d = (sx - th.x) / 90; g += clamp((d >= 0 ? 1 : -1) * 70 * Math.exp(-d * d) + clamp(th.vx / 14, -50, 50) * Math.exp(-d * d), -90, 90) * Math.min(1, dz / 420); } bv[i] += ((g - bd[i]) * 150 - bv[i] * 13) * bk; bd[i] += bv[i] * bk; return bd[i] + Math.sin(n / 640 + i * 1.7) * 3.2; };
    const near = (n, t, two, tw = 0) => { const v = two ? Z.light.night : 0; night(v); lit(1, 1, 1); /* 第二次：主题的地漫过来，田里的草矮下去；路面和木地板上不长草 */ const lo = two ? 1 - S(tw, 330, 640, E.io) : 1, hi = LK.th[2] || LK.th[3] ? lo : 1, down = (nm, q) => { if (q > .02) draw(nm, {p: [0, O[nm].g], sy: q}); }; for (let k = 0; k < 4; k++) down('band' + k, lo); if (hi > .5) draw('bush'); for (let k = 0; k < 4; k++) down('tuf' + k, lo); draw('shS'); const X2 = two ? 128 : 0; for (let i = 0; i < 9; i++) { const q = O['sus' + i]; if (q.z < 640) break; if (hi > .02) draw('sus' + i, {p: [0, q.g], sy: hi, x: X2 * q.sd, b: push(i, q, X2 * q.sd, n)}); } draw('bare'); draw('roofB'); draw('hut0'); draw('roofA'); draw('pine'); if (hi > .02) draw('sus7', {p: [0, O.sus7.g], sy: hi, x: X2 * O.sus7.sd, b: push(7, O.sus7, X2 * O.sus7.sd, n)}); draw('roofC'); if (hi > .02) draw('sus8', {p: [0, O.sus8.g], sy: hi, x: X2 * O.sus8.sd, b: push(8, O.sus8, X2 * O.sus8.sd, n)});
      const g = two ? 1 - .25 * v : mix(1, .9, S(t, 950, 1500)) + .1 * S(t, 1650, 1900); lit(g, g * (two ? 1 : mix(1, .985, S(t, 950, 1500))), g * (two ? 1 : mix(1, .92, S(t, 950, 1500)))); draw('shoji');
      for (let i = 0; i < 2; i++) draw('rail' + i); for (let i = 0; i < 6; i++) draw('post' + i);
      draw('sill'); draw('dado');
      if (!two) { const b = Math.sin(n / 620), cp = [(128 - 180) * 1.273, (321 - 240) * 1.273], e1 = ear(t, 1120) + ear(t, 1560), hx = {p: cp, sy: 1 + b * .008, s: 1}; draw('shC'); draw('cat', hx); draw('earL', {p: [(146.5 - 180) * 1.273, (266 - 240) * 1.273], r: ear(t, 1150) * .7, y: -b * .5}); draw('earR', {p: [(150 - 180) * 1.273, (266 - 240) * 1.273], r: e1, y: -b * .5}); }
      draw('bowl'); draw('towel'); draw('pill'); draw('screen'); draw('sign'); draw('seal2'); draw('seal1'); };
    /* 第二份世界里的猫：远处一只大得不像话的，从屋外看过去，大小位置正好落在窗台上 */
    const big = (n, s) => { const v = S(s, -60, 460, E.io), gw = Z.light.gw, z = 2300, q = (660 + z) / 660 / 1.273, bx = (128 - 180) * 1.273, by = (321 - 240) * 1.273, k = mix(q, 10.5, v), X = mix(bx * q, -226, v), Y = mix(by * q, -166, v), breath = 1 + Math.sin(n / 700) * .004, o = {any: 1, dz: z - 180, p: [bx, by], s: k, sy: k * breath, x: X - bx, y: Y - by}; night(Z.light.night); lit(1, 1, 1);
      gl.uniform4f(L.uLt, X + 285, Y - 400, 320, gw * .85); { const g = LK.g, l = (g[0] + g[1] + g[2]) / 3; gl.uniform3f(L.uGt, mix(g[0], l * 1.04, .4), mix(g[1], l, .4), mix(g[2], l * .94, .4)); }
      const at = (nm, px, py, r = 0, dy = 0) => { const ex = (px - 180) * 1.273, ey = (py - 240) * 1.273; draw(nm, {any: 1, dz: z - 180, p: [ex, ey], s: k, r, x: X + (ex - bx) * k - ex, y: Y + ((ey - by) * breath + dy) * k - ey}); };
      /* 转头：背影 → 耳朵先动 → 侧脸 → 半边脸 → 正脸，一格一格是画出来的；转完眨一次眼 */
      const T = [[440, 0], [520, 1], [620, 2], [730, 3], [800, 4], [985, 5], [1020, 6], [1120, 5], [1155, 4]]; let i = -1, a = 0; for (const [t0, k_] of T) if (s >= t0) { i = k_; a = t0; }
      if (i < 0) { draw('cat', o); at('earL', 146.5, 266, ear(s, 300) * .8); at('earR', 150, 266, ear(s, 270) * 1.1); } else { draw('catB', o); const h = s < 900 ? Math.exp(-(s - a) / 45) : 0; at('h' + i, 147.5, 285, h * -.05 + ear(s, 800) * .05, h * .5); }
      gl.uniform4f(L.uLt, 0, 0, 1, 0); };
    /* 手：拖着往哪边看就往哪边看，松手弹回来；没拖就跟着倾斜；都没有就自己慢慢晃 */
    let lx = 0, ly = 0, vx = 0, vy = 0, ox = 0, oy = 0, dn = false, pn = 0, bz = {}, hid = 0; const vtime = DREAM.tail.clock(LAND);
    const look = n => { const d = Math.min(50, pn ? n - pn : 16) / 1000; pn = n; bk = Math.min(.024, d); const th = c.touch || {}; if (th.down) { if (!dn) { dn = true; ox = th.x + lx * W * .42; oy = th.y + ly * H * .3; } } else dn = false; const gx = th.down ? clamp((ox - th.x) / (W * .42), -1.25, 1.25) : (th.tx || 0) * .7, gy = th.down ? clamp((oy - th.y) / (H * .3), -1, 1) : (th.ty || 0) * .5, k = th.down ? 260 : 60, z = th.down ? 26 : 11; for (let i = 0; i < 4; i++) { const q = d / 4; vx += ((gx - lx) * k - vx * z) * q; vy += ((gy - ly) * k - vy * z) * q; lx += vx * q; ly += vy * q; } };
    const buzz = (k, on, p) => { if (on && !bz[k]) { bz[k] = 1; c.vib(p); } };
    const paint = (v, n) => { look(n); if (!hid) { hid = 1; w.card.style.visibility = 'hidden'; }
      const vt = vtime(v, n), t = warp(Math.min(vt, V0)), s = vt - V0; tx = -1;
      buzz('in', t > 1150, 14); buzz('bar', t > 1930, [5, 30, 5]); buzz('hut', t > 2800, [16, 50, 8]); buzz('crack', s > 930, 6); buzz('open', s > 1190, [8, 40, 8]);
      gl.disable(gl.SCISSOR_TEST); gl.clear(gl.COLOR_BUFFER_BIT);
      if (s >= 0) { /* 后半段：镜头、天、地、屋和门都由 DREAM.tail 管，这里只添猫、雁和手边的东西 */
        PX = PY = 0; const q = Z.cam(s, n, lx, ly), mine = () => { use(); tx = -1; gl.uniform2f(L.uF, F / (W / 2), F / (H / 2)); gl.uniform2f(L.uC, 0, 0); clip(false); cam([q.e[0] + SHJ[0], q.e[1] + SHJ[1], q.e[2] + SHJ[2]], q.yaw, q.pit, q.roll); night(Z.light.night); lit(1, 1, 1); };
        Z.back(() => { mine(); night(Z.light.night); draw('fuji'); geese(n, -Z.light.night * 90, true); }); mine(); big(n, s); Z.front(); mine(); near(n, t, true, s); return; }
      const z = z1(t), zl = (z - HUT[2]) / K;
      /* 眼位：先对着票，再偏到猫那边，从第二、第三根窗棂之间出去，压低掠过田，对准那扇窗 */
      const br = Math.sin(n / 900), sw = Math.sin(n / 1370), mv = S(t, 150, 900);
      const X = curveX(t), Y = curveY(t), far = Math.max(1, HUT[2] - z), amp = mv * (t < 1500 ? 1 : mix(1, .2, S(t, 1500, 1850)) + .8 * S(t, 2000, 2300)) * Math.min(1, far / 420), dx = (lx * 46 + sw * 2.4) * amp, dy = (ly * 26 + br * 2) * amp;
      const aim = lx * .1 * mv + curveA(t) - dx / Math.max(260, Math.min(far, 900)) * .7, pit0 = ly * .06 * mv + curveB(t) - dy / Math.max(260, Math.min(far, 900)) * .7;
      PX = (tk.x + tk.w / 2 - W / 2) * (1 - S(t, 500, 1300, E.io)); PY = (tk.y + tk.h / 2 - H / 2) * (1 - S(t, 500, 1300, E.io));
      use(); gl.uniform2f(L.uF, F / (W / 2), F / (H / 2)); gl.uniform2f(L.uC, PX / (W / 2), -PY / (H / 2));
      /* 走在田里：一步一起伏，左右脚轻轻换 */ const wk = S(t, 1900, 2060) * (1 - S(t, 2560, 2760)), st = Math.sin((t - 1900) / 250 * Math.PI), bob = -Math.abs(st) * 7 * wk;
      const e1 = [X + dx + Math.sin((t - 1900) / 500 * Math.PI) * 5 * wk, Y + dy + bob, z], pit = pit0 + Math.abs(st) * .009 * wk, rl = Math.sin((t - 1900) / 500 * Math.PI) * .007 * wk, e2 = [(e1[0] - HUT[0]) / K, (e1[1] - HUT[1]) / K, zl];
      cam(e1, aim, pit, rl); const rr = 30, C = z < 0; clip(C, rr); world(n, t); draw('shH'); draw('house');
      if (z > -400) { /* 屋里那张画 */ const p = (x, y) => { const q = [HUT[0] + x - e1[0], HUT[1] + y - e1[1], HUT[2] - z], a = M[0] * q[0] + M[3] * q[1] + M[6] * q[2], b = M[1] * q[0] + M[4] * q[1] + M[7] * q[2], d = Math.max(.01, M[2] * q[0] + M[5] * q[1] + M[8] * q[2]); return [W / 2 + PX + a / d * F, H / 2 + PY + b / d * F]; }, A = p(-18, -27), B = p(18, 27), x0 = clamp(Math.floor(A[0]) - 2, 0, W), x1 = clamp(Math.ceil(B[0]) + 2, 0, W), y0 = clamp(Math.floor(A[1]) - 2, 0, H), y1 = clamp(Math.ceil(B[1]) + 2, 0, H);
        if (x1 > x0 && y1 > y0) { gl.enable(gl.SCISSOR_TEST); gl.scissor(x0 * dpr, (H - y1) * dpr, (x1 - x0) * dpr, (y1 - y0) * dpr); cam(e2, aim, pit, rl); clip(true, .5); Z.light.night = Z.light.gw = 0; world(n, t); near(n, t, true); big(n, s); gl.disable(gl.SCISSOR_TEST); } cam(e1, aim, pit, rl); night(0); lit(1, 1, 1); clip(C, rr); draw('hole'); }
      { /* 人群只在窗里远远看得见，走进田里就被草垄挡下去 */ const q = 1 - S(t, 1640, 1960, E.io); if (q > .02) draw('crowd', {p: [0, O.crowd.g], sy: q}); } near(n, t, false); lit(1, 1, 1);
      if (C) { clip(false); const th = 26 * S(t, 260, 900, E.io); if (th > .01) edge(th); { gl.uniform1f(L.uW, S(t, 60, 900, E.io) * 1.75); clip(true, rr); draw('face', {t: 2, any: 1, a: S(-z, 4, 24)}); clip(false); } }
    };
    const edge = th => { const q = O.edge; gl.uniform2f(L.uPv, 0, 0); gl.uniform2f(L.uR, 1, 0); gl.uniform2f(L.uS, 1, 1); gl.uniform3f(L.uO, 0, 0, 0); gl.uniform1f(L.uA, 1); /* 厚薄：把 z 拉长，等于把镜头和这一圈都按 z 缩放 */ for (let i = 0; i < 3; i++) M[6 + i] *= th; const z = eye[2]; gl.uniformMatrix3fv(L.uV, false, M); gl.uniform3f(L.uE, eye[0], eye[1], z / th); gl.drawArrays(gl.TRIANGLES, q.a, q.n); for (let i = 0; i < 3; i++) M[6 + i] /= th; gl.uniformMatrix3fv(L.uV, false, M); gl.uniform3f(L.uE, eye[0], eye[1], z); };
    const curveX = curve([[0, 0], [500, 0], [1150, -14], [1500, -26], [1750, -25], [2050, -24], [2700, HUT[0]], [2900, HUT[0] + .01]]), curveY = curve([[0, 0], [500, 0], [1150, 4], [1500, 6], [1750, -2], [2000, -16], [2300, -34], [2700, HUT[1]], [2900, HUT[1] - .01]]), curveA = curve([[0, 0], [700, 0], [1250, -.05], [1500, -.1], [1750, -.05], [2000, 0], [2700, 0.0001]]), curveB = curve([[0, 0], [700, 0], [1250, .06], [1500, .1], [1750, .04], [2050, .07], [2350, .02], [2700, 0]]);
    paint(0, 0); pn = 0;
    return {frame(u, n) { paint(u * MS, n); }, wait() {}, paint};
  }};
}
