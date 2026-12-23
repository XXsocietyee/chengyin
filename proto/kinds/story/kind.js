/* 剧情选择：接着写。每句话已经起了头（第一个字是手写的），手指顺着这句往右写，印刷体一路变成自己的字，写到最后一个字就定了。
   停顿的地方留下痕迹；没写的几句一边写一边退掉；下一段从写完的句尾长出来。没有对错，没有确定按钮。
   一段文字 = 一个 run：若干行，沿着行走的长度叫 a，写到哪里叫 s。所有显示都从 s（写到哪）、dw（停了多久）、tw（什么时候写的）、gone（退掉多少）算出来。 */
(function () {
  var U = JN.u, A = JN.a, W = 390, H = 844, D = 2, FW = 195, FH = 422, BIN = 4, LX = 28, TW = 334, TOP = 122, BOT = 800;
  var gl, can, PR = {}, TX = {}, Z = null;
  var NEON = { default: '#ff4a63', white: '#ff5a4a', blue: '#ff4f8b', red: '#ffb03a', yellow: '#ff6a3d' };
  var SOFT = { stardust: 13, paper: 9, survival: 4, cyber: 4 }, WET = { stardust: 1.1, paper: 1.5, survival: .2, cyber: .3 };

  // ---- 画 ----
  var COM = 'precision highp float;varying vec2 p;uniform sampler2D T,B,F,N;uniform float t,S,Y,G,lt,al;uniform vec2 C;uniform vec2 hy,gp;uniform vec4 rp[6];uniform vec3 cb,ci,ck,ca,cn;\n' +
    'float f(vec2 q){return texture2D(N,q/512.).r;}float wn(vec2 q){return texture2D(N,(floor(q*2.)+.5)/512.).a;}float hs(float x){return fract(sin(x*12.9898)*43758.5453);}\n' +
    'vec4 TT(vec2 q){return texture2D(T,q/vec2(390.,844.));}vec4 BB(vec2 q){return texture2D(B,q/vec2(390.,844.));}vec4 FF(vec2 q){return texture2D(F,q/vec2(390.,844.));}\n' +
    'vec4 ov(vec4 a,vec3 c,float k){k=clamp(k,0.,1.);return vec4(c*k,k)+a*(1.-k);}vec3 st(vec2 q){return q.y>hy.x&&q.y<hy.y?mix(ca,ci,.25):ci;}\n';
  var SH = {
    // 纸：墨先落下，再慢慢洇，边上积一圈
    paper: 'void main(){vec2 q=p+vec2(0.,S),g=p+vec2(0.,Y);float n=f(g*1.1),n2=f(g*3.3+40.),fi=f(vec2(g.x*2.2,g.y*8.));vec4 fd=FF(q+vec2((n-.5)*9.+(n2-.5)*5.,(n2-.5)*4.));float w=smoothstep(.3,.7,fd.r),dw=fd.g,wet=fd.b*w,go=fd.a;\n' +
      'vec2 qs=q+vec2((n2-.5)*7.,-3.*go+(n-.5)*8.)*go*go;vec4 T0=TT(qs),B0=BB(q);vec4 o=vec4(0.);\n' +
      'float dp=smoothstep(.02,.34,B0.g+(n-.5)*.12)*wet*(1.-go);o=ov(o,lt>.5?cb*.70:vec3(0.),dp*(lt>.5?.30:.42));\n' +
      'float ha=smoothstep(.10,.42,B0.g*(.45+1.5*dw)-.16+(n-.5)*.22)*smoothstep(.12,.6,dw)*(1.-go);float rim=smoothstep(.0,.5,ha)*(1.-smoothstep(.5,1.,ha));o=ov(o,ck,(ha*.15+rim*.12)*mix(.45,1.,w));\n' +
      'float la=T0.g*(1.-w)*(.50+.22*fi+.1*n2)*(1.-go*.84);o=ov(o,ci,la);o=ov(o,ci,smoothstep(.05,.6,B0.b+(n-.5)*.3)*go*(1.-w)*.045);\n' +
      'float gr=.34*smoothstep(.10,.9,dw)+.08*(1.-wet);float th=.86-gr+(n2-.5)*.22;float k=max(T0.b*(1.-.55*smoothstep(.60,.80,f(g*vec2(3.,9.)))*(1.-smoothstep(.03,.14,dw))),smoothstep(th,th+.14,B0.r)*.20);k*=w;float ed=smoothstep(.25,.6,k)*(1.-smoothstep(.6,1.,B0.r*1.25));\n' +
      'o=ov(o,ck,k*(.84+.16*f(g*1.9)+.1*ed)*(1.-go*.90));o=ov(o,st(q),T0.r*w*.92);gl_FragColor=o*al;}',
    // 石：手过之处立刻沾上一条干墨，字是刻进去的，留着石头的颜色；写完金线填进裂缝
    survival: 'void main(){vec2 q=p+vec2(0.,S),g=p+vec2(0.,Y);float n=f(g*1.4),n2=f(g*5.7),wh=wn(g);vec4 fd=FF(q+vec2((n2-.5)*9.,(n-.5)*7.+(n2-.5)*5.));float w=smoothstep(.42,.58,fd.r),dw=fd.g,go=fd.a;vec4 T0=TT(q),B0=BB(q);vec4 o=vec4(0.);\n' +
      'float wr=smoothstep(go*1.25-.3,go*1.25,f(g*2.7+90.)*.8+wh*.2);float gk=mix(1.,wr*.8+.10,step(.01,go));float eb=TT(q-vec2(.6)).g-TT(q+vec2(.6)).g;\n' +
      'float la=T0.g*(1.-w)*(wh>.16?1.:.55)*(.56+.2*n2)*mix(1.,.10+.5*wr*(1.-go),go);o=ov(o,lt>.5?vec3(1.):vec3(0.),max(0.,-eb)*(1.-w)*.5*(1.-go));o=ov(o,ci,la);\n' +
      'float gn=n2*.38+f(g*.7+20.)*.20+wh*.36;float hd=smoothstep(.012,.03,dw);dw=max(0.,dw-.04);float de=.76+.5*dw;float a=hd*smoothstep(gn*.86,gn*.86+.26,de*w)*(wh>.07?1.:.35);float kn=smoothstep(.30,.62,T0.b+(n2-.5)*.22);float e2=TT(q-vec2(.8,1.)).b-TT(q+vec2(.8,1.)).b;\n' +
      'float cr=abs(f(g*vec2(.42,.62)+vec2(160.,10.))-.5);float vein=1.-smoothstep(.008,.021,cr);a*=1.-vein*.92;a*=1.-kn;a*=mix(1.,.06+.3*wr*(1.-go),go);a=max(a,hd*(1.-w)*dw*smoothstep(.62,.9,gn+.12)*.5*(1.-go));o=ov(o,ck,a*.97);o=ov(o,lt>.5?vec3(1.):vec3(0.),kn*w*max(0.,e2)*.7*(1.-go));\n' +
      'float gd=max(clamp(G*1.5-distance(q,C)/430.,0.,1.),step(gp.x,q.y)*step(q.y,gp.y));o=ov(o,ca*(.82+.4*n2),vein*(1.-kn)*w*smoothstep(0.,.12,gd)*(1.-go)*smoothstep(.3,.5,fd.r)*hd);o=ov(o,st(q),T0.r*w*(wh>.05?.94:.6));gl_FragColor=o*al;}',
    // 灯管：电跟着手跑，照亮后面的墙；停久了烧白；被放弃的闪几下灭掉
    cyber: 'void main(){vec2 q=p+vec2(0.,S),g=p+vec2(0.,Y);float n=f(g*1.7);vec4 fd=FF(q);float w=smoothstep(.4,.6,fd.r),dw=fd.g,go=fd.a;vec4 T0=TT(q),B0=BB(q);vec4 o=vec4(0.);float tk=floor(t*26.);\n' +
      'float fr=smoothstep(.1,.45,fd.r)*(1.-smoothstep(.55,.98,fd.r));float fk=mix(1.,.25+.75*step(.42,hs(tk+floor(q.x/9.))),fr);fk*=mix(1.,.55+.45*step(.3,hs(tk*1.7)),fd.b*.7);float df=1.-go;float li=w*fk*df;\n' +
      'vec2 b=vec2(g.x+(mod(floor(g.y/13.),2.)*17.),g.y);vec2 m=vec2(mod(b.x,34.),mod(b.y,13.));float mo=smoothstep(0.,1.3,min(min(m.x,34.-m.x),min(m.y,13.-m.y)));float br=(.42+.58*mo)*(.62+.55*f(g*2.6))*(.75+.5*hs(floor(b.x/34.)+floor(b.y/13.)*7.));\n' +
      'float lw=0.,hd=0.;for(int i=-3;i<4;i++){vec4 e=FF(q+vec2(float(i)*6.,0.));lw+=smoothstep(.4,.6,e.r)*step(.02,e.g)*(1.-e.a);}lw/=7.;float gf=lw*mix(fk,1.,.4);float gw=(B0.g*1.25+B0.r*.35)*(1.+.5*dw);vec3 hc=mix(cn,vec3(1.,.93,.86),smoothstep(.45,1.,dw)*.42);vec3 gc=hc*gw*gf*br*.95;o.rgb+=gc;o.a=clamp(gw*gf*.30,0.,.6);\n' +
      'o=ov(o,vec3(.01),smoothstep(.25,.9,dw)*(1.-w)*B0.b*.55*(1.-go));float la=T0.g*(1.-w)*.60*mix(.20,1.,df);o=ov(o,ci,la);\n' +
      'float tb=smoothstep(.05,.30,T0.b);o=ov(o,mix(vec3(.42,.44,.50),vec3(.2),go*.6),tb*w*(1.-li)*mix(.75,.42,go));vec3 co=mix(hc,vec3(1.),smoothstep(.30,.85,T0.b)*.92);o=ov(o,co,tb*li);o=ov(o,st(q),T0.r*w*.94);gl_FragColor=o*al;}',
    // 显影：手过以后字才浮出来，水面有波纹；停久了过曝；被放弃的起雾
    stardust: 'vec2 ri(vec2 q){vec2 o=vec2(0.);for(int i=0;i<6;i++){vec4 d=rp[i];float a=t-d.z;if(d.w<=0.||a<0.||a>2.6)continue;vec2 v=q-d.xy;float r=length(v)+.01,x=r-a*150.;o+=v/r*cos(x*.17)*exp(-x*x/760.)*exp(-a*1.8)*d.w;}return o;}\n' +
      'void main(){vec2 g0=p+vec2(0.,Y);vec2 o1=ri(p);float bd=FF(p+vec2(0.,S)).r;vec2 sw=vec2(sin(g0.y*.06+t*1.1)+sin(g0.y*.021-t*.7),cos(g0.x*.05+t*.9))*.55*smoothstep(.1,.6,bd)*al;vec2 q=p+vec2(0.,S)+o1*3.6+sw,g=q-vec2(0.,S)+vec2(0.,Y);float n=f(g*.9),n2=f(g*3.1),wh=wn(g);vec4 fd=FF(q+vec2((n-.5)*12.,(n2-.5)*5.));float w=smoothstep(.2,.8,fd.r),dw=fd.g,go=fd.a,dev=w*(1.-fd.b*.96);vec4 T0=TT(q),B0=BB(q);vec4 o=vec4(0.);\n' +
      'float hd=step(.02,fd.g),wt=fd.b*w*(1.-go)*hd,lv=B0.g*smoothstep(.12,.55,fd.r)*(.45+1.1*f(g*2.1+130.))+(n-.5)*.03+dot(o1,vec2(.5))*.08;float pool=smoothstep(.05,.11,lv);float me=smoothstep(.035,.065,lv)*(1.-smoothstep(.08,.15,lv));float sl=BB(q+vec2(2.,3.)).g-BB(q-vec2(2.,3.)).g;o=ov(o,ck,pool*wt*(.10+.10*n)*(1.-.5*lt)+pool*(1.-fd.b)*w*hd*(1.-go)*.035);o=ov(o,mix(ck,vec3(1.),.6),me*smoothstep(.05,.5,wt)*smoothstep(.15,.5,fd.r)*clamp(.34+sl*3.2,.06,.95)*(lt>.5?.55:.9));float gr=n2*.5+wh*.5;float ha=(B0.g*1.15*smoothstep(.10,.9,dw)+B0.r*.16)*dev*(1.-go);o=ov(o,ck,ha*(.62+.3*wh)*.62);\n' +
      'float la=T0.g*(.46+.26*gr)*(1.-smoothstep(.0,.55,dev));o=ov(o,ck,smoothstep(.12,.7,dw)*(1.-w)*B0.b*.34*(1.-go)*(.5+gr));float fo=smoothstep(0.,.5,go)*(1.-smoothstep(.5,1.,go))*smoothstep(.03,.3,B0.b)*.09;la*=1.-go*.86;o=ov(o,ci,la+fo*gr*(1.-w));\n' +
      'float v=T0.b*smoothstep(gr*.72,gr*.72+.34,dev*1.12)*(1.-.10*wh);o=ov(o,ck,v*(1.-go*.92));float sp=dot(o1,vec2(-.6,-.8));o=ov(o,ck,max(0.,sp)*max(0.,sp)*.5*smoothstep(6.,26.,length(p-rp[0].xy)+20.*step(rp[0].w,0.)));o=ov(o,st(q),T0.r*smoothstep(gr*.7,gr*.7+.4,w*(1.-fd.b*.8)*1.15)*.95);gl_FragColor=o*al;}'
  };
  function shd(k, s) { var o = gl.createShader(k); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; }
  function prog(k, vs, fs, un) { if (PR[k]) return PR[k]; var o = gl.createProgram(), u = {}; gl.attachShader(o, shd(gl.VERTEX_SHADER, vs)); gl.attachShader(o, shd(gl.FRAGMENT_SHADER, fs)); gl.bindAttribLocation(o, 0, 'a'); gl.linkProgram(o); if (!gl.getProgramParameter(o, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(o)); un.forEach(function (n) { u[n] = gl.getUniformLocation(o, n); }); return PR[k] = { p: o, u: u }; }
  function tex(n, w, h, d, fmt, rep) { var i = 'TBFN'.indexOf(n), T = TX[n]; gl.activeTexture(gl.TEXTURE0 + i); if (!T) { T = TX[n] = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, T); var c = rep ? gl.REPEAT : gl.CLAMP_TO_EDGE; gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, c); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, c); } else gl.bindTexture(gl.TEXTURE_2D, T); if (h) gl.texImage2D(gl.TEXTURE_2D, 0, fmt, w, h, 0, fmt, gl.UNSIGNED_BYTE, d); else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, d); }
  var QB, PB;
  function init() {
    if (gl && !gl.isContextLost()) return true; PR = {}; TX = {}; can = U.el('canvas', 'st-c'); can.width = W * D; can.height = H * D; gl = can.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false }); if (!gl) return false;
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); QB = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, QB); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW); PB = gl.createBuffer(); gl.enableVertexAttribArray(0);
    var q = U.noise(), d = new Uint8Array(512 * 512 * 2); for (var i = 0; i < 262144; i++) { d[i * 2] = q.fb[i] * 255; d[i * 2 + 1] = q.wn[i] * 255; } tex('N', 512, 512, d, gl.LUMINANCE_ALPHA, 1); return true;
  }
  var hex = function (c) { return U.hx(c).map(function (v) { return v / 255; }); };

  // ---- 排版：每个字占一格，印刷体和手写体用同一格，所以能原地变 ----
  var NOHEAD = '，。、；：！？）」』》】…—·,.;:!?)%', NOTAIL = '（「『《【(', MC;
  function mc() { return MC || (MC = U.el('canvas').getContext('2d')); }
  function cells(t, fs, face, wt) { var c = mc(); c.font = wt + ' ' + fs + 'px ' + face; return Array.from(t).map(function (ch) { return { c: ch, w: ch.charCodeAt(0) > 0x2e7f ? fs : c.measureText(ch).width + (ch === ' ' ? 0 : .4) }; }); }
  function wrap(cs, maxW, even) {
    var n = cs.length, sum = [0]; cs.forEach(function (c, i) { sum.push(sum[i] + c.w); }); var ok = function (i) { return i >= n || (NOHEAD.indexOf(cs[i].c) < 0 && NOTAIL.indexOf(cs[i - 1].c) < 0 && !(/[\w]/.test(cs[i].c) && /[\w]/.test(cs[i - 1].c))); };
    if (!even) { var out = [], a = 0; while (a < n) { var b = a + 1; while (b < n && sum[b + 1] - sum[a] <= maxW) b++; if (b < n) { var z = b; while (z > a + 1 && !ok(z)) z--; if (z > a + 1) b = z; } out.push([a, b]); a = b; } return out; }
    var seg = null; try { seg = {}; Array.from(new Intl.Segmenter('zh', { granularity: 'word' }).segment(cs.map(function (c) { return c.c; }).join(''))).forEach(function (q) { seg[q.index] = 1; }); } catch (_) { seg = null; }
    // 选项：行数最少，尽量在标点处断，长短差不多
    var best = [0], from = [0], i, j; for (i = 1; i <= n; i++) { best[i] = 1e9; for (j = i - 1; j >= 0; j--) { var w = sum[i] - sum[j]; if (w > maxW + .5) break; if (!ok(i) && i - j > 1 && j > 0) { } var r = (maxW - w) / maxW, cost = best[j] + 1.1 + r * r * (i === n ? .35 : .9) + (i < n && seg && !seg[i] ? .55 : 0) + (ok(i) ? 0 : 6) + (i < n && /[，。：；！？—、]/.test(cs[i - 1].c) ? -.95 : 0); if (cost < best[i]) { best[i] = cost; from[i] = j; } } } var L = []; i = n; while (i > 0) { L.unshift([from[i], i]); i = from[i]; } return L;
  }
  function run(kind, text, fs, lh, face, wt, even) { var r = { k: kind, fs: fs, lh: lh, face: face, wt: wt, lines: [], L: 0, s: 0, gone: 0, text: text }; String(text || '').split('\n').forEach(function (par) { if (!par) return; var cs = cells(par, fs, face, wt); wrap(cs, TW, even).forEach(function (ab) { var w = 0, a = cs.slice(ab[0], ab[1]).map(function (c) { var o = { c: c.c, x: w, w: c.w }; w += c.w; return o; }); r.lines.push({ y: 0, x: LX, w: w, a0: r.L, cs: a }); r.L += w; }); }); r.h = r.lines.length * lh; var nb = Math.ceil(r.L / BIN) + 2; r.dw = new Float32Array(nb); r.tw = new Float32Array(nb).fill(-9); r.max = 0; return r; }
  function place(r, y) { r.y = y; r.lines.forEach(function (l, i) { l.y = y + i * r.lh; }); return y + r.h; }

  // ---- 把所有字画成底图：红=故事，绿=没写的选项，蓝=手写 ----
  function hand(r) { // 手写体比格子大一点，每个字的大小、斜度、高低都不一样
    if (r.img) return r.img; var w = W * D, h = Math.ceil((r.h + 24) * D), c = U.el('canvas'); c.width = w; c.height = h; var g = c.getContext('2d', { willReadFrequently: true }), sd = 11; Array.from(r.text).forEach(function (q) { sd = (sd * 31 + q.charCodeAt(0)) % 99991; }); var rn = function () { sd = (sd * 16807 + 11) % 2147483647; return sd / 2147483647; }; var V = Z.cy ? 2 : 1; if (V > 1) { c.width = w * V; c.height = h * V; } g.scale(D * V, D * V); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    r.lines.forEach(function (l, i) { l.cs.forEach(function (q) { var pu = NOHEAD.indexOf(q.c) >= 0 || NOTAIL.indexOf(q.c) >= 0, k = pu ? 1 : 1.12 + rn() * .10; g.save(); g.translate(l.x + q.x + q.w / 2, 12 + i * r.lh + r.lh / 2 + (rn() - .5) * 2.2); g.rotate((rn() - .5) * .07); g.font = r.fs * k + 'px Rub,"STKaiti","KaiTi",serif'; g.fillText(q.c, 0, 1); g.restore(); }); });
    if (Z.cy) { var w2 = w * 2, h2 = h * 2, im = g.getImageData(0, 0, w2, h2), a = new Float32Array(w2 * h2), n; for (n = 0; n < a.length; n++) a[n] = im.data[n * 4 + 3] / 255; var tb = JN.tube(a, w2, h2, 6.4); for (n = 0; n < a.length; n++) { im.data[n * 4] = im.data[n * 4 + 1] = im.data[n * 4 + 2] = 255; im.data[n * 4 + 3] = tb[n] * 255; } g.putImageData(im, 0, 0); var c2 = U.el('canvas'); c2.width = w; c2.height = h; var g2 = c2.getContext('2d'); g2.imageSmoothingQuality = 'high'; g2.drawImage(c, 0, 0, w, h); c = c2; }
    return r.img = c; }
  var TC, BC, SC;
  function bake() {
    if (!TC) { TC = U.el('canvas'); TC.width = W * D; TC.height = H * D; BC = U.el('canvas'); BC.width = FW; BC.height = FH; SC = U.el('canvas'); } var g = TC.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.fillStyle = '#000'; g.fillRect(0, 0, TC.width, TC.height); g.globalCompositeOperation = 'lighter';
    Z.runs.forEach(function (r) { if (r.k !== 'p') { g.setTransform(D, 0, 0, D, 0, 0); g.font = r.wt + ' ' + r.fs + 'px ' + r.face; g.textBaseline = 'middle'; g.textAlign = 'center'; g.fillStyle = r.k === 'o' ? '#0f0' : '#f00'; r.lines.forEach(function (l) { l.cs.forEach(function (q) { g.fillText(q.c, l.x + q.x + q.w / 2, l.y + r.lh / 2 + 1); }); }); }
      if (r.k === 'o' || r.k === 'p') { var h = hand(r); SC.width = h.width; SC.height = h.height; var s = SC.getContext('2d'); s.drawImage(h, 0, 0); s.globalCompositeOperation = 'source-in'; s.fillStyle = '#00f'; s.fillRect(0, 0, h.width, h.height); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(SC, 0, (r.y - 12) * D); } });
    var b = BC.getContext('2d', { willReadFrequently: true }); b.globalCompositeOperation = 'copy'; b.imageSmoothingQuality = 'high'; b.drawImage(TC, 0, 0, FW, FH); var d = b.getImageData(0, 0, FW, FH).data, n = FW * FH, hs = new Float32Array(n), op = new Float32Array(n), i; for (i = 0; i < n; i++) { hs[i] = d[i * 4 + 2] / 255; op[i] = d[i * 4 + 1] / 255; }
    var hl = JN.blur(hs.slice(), FW, FH, 3, 3), o = new Uint8Array(n * 4); JN.blur(hs, FW, FH, 1, 1); JN.blur(op, FW, FH, 2, 2); for (i = 0; i < n; i++) { o[i * 4] = Math.min(255, hs[i] * (Z.cy ? 520 : 290)); o[i * 4 + 1] = Math.min(255, hl[i] * (Z.cy ? 760 : 400)); o[i * 4 + 2] = Math.min(255, op[i] * 400); o[i * 4 + 3] = 255; }
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); tex('T', 0, 0, TC); tex('B', FW, FH, o, gl.RGBA); Z.dirty = true;
  }
  // ---- 每帧：把「写到哪、停多久、多久以前、退掉多少」画成一张小图 ----
  var FD = new Uint8Array(FW * FH * 4);
  function field(now) {
    FD.fill(0); var so = SOFT[Z.mat], we = WET[Z.mat], st = Z.mat === 'survival'; var fk = Math.floor(now * 22); Z.runs.forEach(function (r, ri) { var gs = r.gone; if (Z.cy && r.k === 'o' && gs > .02 && gs < .99) { var h = Math.sin(fk * 12.9898 + ri * 78.2) * 43758.5; gs = h - Math.floor(h) < gs * .85 ? .9 : gs * .55; } var ex = r.k === 'o' || r.k === 'p' ? (st ? 0 : Z.ex || 11) : 0; r.lines.forEach(function (l, li) {
      var top = l.y - (li ? 0 : ex), bot = l.y + r.lh + (li === r.lines.length - 1 ? ex : 0), y0 = Math.max(0, Math.round(top / 2)), y1 = Math.min(FH, Math.round(bot / 2)); if (y1 <= 0 || y0 >= FH) return; var hd = r.k === 'o' || r.k === 'p', x0 = Math.max(0, Math.floor(hd ? 3 : l.x / 2 - 2)), x1 = Math.min(FW, Math.ceil((l.x + l.w) / 2 + (hd ? 9 : 2)));
      for (var x = x0; x < x1; x++) { var a = l.a0 + U.cl((x * 2 + 1 - l.x) / l.w) * l.w, over = x * 2 + 1 - l.x - l.w, w = U.cl(.5 + (r.s - a) / (2 * so)); if (r.s >= r.L) w = 1; else if (r.s <= .5) w = 0; if (over > 0 && r.s < l.a0 + l.w) w = 0; if (st && hd) { var end = Math.min(U.cl((x * 2 - l.x + 10) / 7), U.cl((10 - over) / 7)); w *= end; } var b = Math.min(r.dw.length - 1, a / BIN | 0), ag = Math.exp(-Math.max(0, now - r.tw[b]) / we), R = w * 255, G = Math.min(1, r.dw[b]) * 255, B = ag * 255, Q = gs * 255; for (var y = y0; y < y1; y++) { var k = (y * FW + x) * 4, v = R, dy = (y * 2 + 1 - l.y - r.lh / 2) / (r.lh * .72); if (st && hd) { var e = Math.min(y - y0, y1 - 1 - y); if (e < 2 && ((li === 0 && y - y0 < 2) || (li === r.lines.length - 1 && y1 - 1 - y < 2))) v = R * (e + .7) / 3; } else if (hd) { if (!li) v *= Math.min(1, (y - y0 + .5) / 5); if (li === r.lines.length - 1) v *= Math.min(1, (y1 - y - .5) / 5); } FD[k] = v; FD[k + 1] = hd ? 10 + G * Math.max(0, 1 - dy * dy) * .96 : 0; FD[k + 2] = B; FD[k + 3] = Q; } } }); });
    tex('F', FW, FH, FD, gl.RGBA);
  }
  var VS = 'attribute vec2 a;varying vec2 p;void main(){p=vec2(a.x*.5+.5,.5-a.y*.5)*vec2(390.,844.);gl_Position=vec4(a,0.,1.);}';
  function draw(now) {
    if (!Z) return; Z.dirty = false; field(now); var P = prog(Z.mat, VS, COM + SH[Z.mat], ['T', 'B', 'F', 'N', 't', 'S', 'Y', 'G', 'lt', 'al', 'C', 'hy', 'gp', 'rp', 'cb', 'ci', 'ck', 'ca', 'cn']), u = P.u, C = Z.x.C; gl.viewport(0, 0, W * D, H * D); gl.disable(gl.BLEND); gl.useProgram(P.p); gl.bindBuffer(gl.ARRAY_BUFFER, QB); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    'TBFN'.split('').forEach(function (n, i) { gl.uniform1i(u[n], i); }); gl.uniform1f(u.t, now - Z.t0); gl.uniform1f(u.S, Z.S); gl.uniform1f(u.Y, Z.Y + Z.S); gl.uniform1f(u.G, Z.G); gl.uniform1f(u.lt, C.lt ? 1 : 0); gl.uniform1f(u.al, 1); gl.uniform2f(u.C, Z.C[0], Z.C[1]); gl.uniform2f(u.hy, Z.hy[0], Z.hy[1]); var gp = Z.prev && Z.st !== 'fin' ? Z.prev : null; gl.uniform2f(u.gp, gp ? gp.y - 14 : -99, gp ? gp.y + gp.h + 14 : -99); gl.uniform4fv(u.rp, Z.rp); gl.uniform3fv(u.cb, hex(C.bg)); gl.uniform3fv(u.ci, hex(C.ink)); gl.uniform3fv(u.ck, hex(C.k)); gl.uniform3fv(u.ca, hex(Z.cy ? C.acc : C.gold)); gl.uniform3fv(u.cn, hex(Z.ne)); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    if (Z.pt.length) { var d = new Float32Array(Z.pt.length * 4); Z.pt.forEach(function (q, i) { d.set([q.x, q.y - (Z.S - q.S), q.r * D, q.a], i * 4); }); var Q = prog('pt', 'attribute vec4 a;varying float v;void main(){v=a.w;gl_PointSize=a.z;gl_Position=vec4(a.x/195.-1.,1.-a.y/422.,0.,1.);}', 'precision mediump float;varying float v;uniform vec3 c;uniform float rd;void main(){vec2 d=gl_PointCoord-.5;float k=v*(rd>.5?smoothstep(.5,.0,length(d)):step(max(abs(d.x+d.y*.4),abs(d.y)),.36));gl_FragColor=vec4(c*k,k);}', ['c', 'rd']); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.useProgram(Q.p); gl.bindBuffer(gl.ARRAY_BUFFER, PB); gl.bufferData(gl.ARRAY_BUFFER, d, gl.DYNAMIC_DRAW); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0); gl.uniform3fv(Q.u.c, hex(Z.cy ? '#ffe9d8' : C.k)); gl.uniform1f(Q.u.rd, Z.cy ? 1 : 0); gl.drawArrays(gl.POINTS, 0, Z.pt.length); }
  }

  // ---- 一页 ----
  function scene(id) { var d = Z.x.data.s, s = d[id]; return s || { t: '', b: '', e: 1, o: [] }; }
  function ends(s) { return s.e || !s.o || !s.o.length; }
  function sizes(k) { var q = Math.min(1, k); return { o: Math.round(20.5 * k * 2) / 2, b: Math.max(13.5, Math.round(16 * q * 2) / 2), t: Math.round(20 * q * 2) / 2, gap: 24 * q }; }
  function make(id, z) { var s = scene(id), f = Z.x.C.face; return { t: s.t ? run('t', s.t, z.t, z.t * 1.5, f, 600, 1) : null, b: s.b ? run('b', s.b, z.b, z.b * 1.68, f, 400) : null, o: s.o.map(function (o, i) { var r = run('o', o[0], z.o, z.o * 1.42, f, 400, 1); r.i = i; r.to = o[1]; return r; }) }; }
  function need(m, prev, g) { return (prev ? prev.h + g : 0) + (m.t ? m.t.h + 6 : 0) + (m.b ? m.b.h : 0) + m.o.reduce(function (a, r) { return a + r.h + g; }, 0); }
  function fit() { // 全题用同一个字号：以最挤的那一页为准
    for (var k = 1.36; k > .74; k -= .04) { var z = sizes(k), ok = Object.keys(Z.x.data.s).every(function (id) { var s = scene(id); if (ends(s)) return true; var m = make(id, z), pv = 0; Object.keys(Z.x.data.s).forEach(function (j) { scene(j).o.forEach(function (o) { if (o[1] === id) pv = Math.max(pv, run('p', o[0], z.o, z.o * 1.42, Z.x.C.face, 400, 1).h + 26); }); }); return need(m, null, Math.max(18, z.gap - 6)) + pv <= BOT - TOP; }); if (ok) return z; } return sizes(.74); }
  function lay(hint) { // 排一页的上下位置。提示插在正文和选项之间；放不下就先收紧，再不行提示暂时盖住正文
    var m = Z.m, y = TOP, z = Z.z, hr = hint ? run('h', hint, z.b, z.b * 1.55, Z.x.C.face, 500) : null, tot = need(m, Z.prev, 0) + (hr ? hr.h + 12 : 0), n = m.o.length + (Z.prev ? 1 : 0), room = BOT - TOP - tot, swap = false; if (hr && room < n * 12) { swap = true; room += (m.b ? m.b.h : 0); if (room < n * 12) room += m.t ? m.t.h : 0; } var g = Math.max(11, Math.min(40, room / Math.max(1, n + .8)));
    Z.ex = Math.min(20, g / 2 + 1); Z.runs = []; if (Z.prev) { y = place(Z.prev, y) + Math.min(26, g); Z.runs.push(Z.prev); } if (m.t && !(swap && need(m, Z.prev, 0) - m.b.h + hr.h > BOT - TOP)) { y = place(m.t, y) + 6; Z.runs.push(m.t); } if (m.b && !swap) { y = place(m.b, y); Z.runs.push(m.b); } Z.hy = [-9, -9]; if (hr) { y = place(hr, y + (swap ? 0 : 12)); hr.s = hr.L; Z.runs.push(hr); Z.hy = [hr.y, hr.y + hr.h]; }
    var rest = BOT - y - m.o.reduce(function (a, r) { return a + r.h + g; }, 0); y += Math.max(0, Math.min(120, rest * .5)); m.o.forEach(function (r) { y = place(r, y + g); Z.runs.push(r); }); Z.hint = hint || ''; bake(); keys();
  }
  function start(id, prev) {
    var s = scene(id), z = Z; Z.id = id; Z.prev = prev || null; Z.S = 0; Z.m = make(id, Z.z); var old = Z.mem[id]; Z.m.o.forEach(function (r) { var c0 = r.lines[0].cs, n0 = c0.length > 2 && NOTAIL.indexOf(c0[0].c) >= 0 ? 2 : 1; r.s0 = c0[n0 - 1].x + c0[n0 - 1].w + (z.mat === 'stardust' || z.mat === 'paper' ? 2 : 0); r.s0 = Math.min(r.s0, r.L * .45); r.gone = 1; r.s = 0; if (old && old[r.i]) { r.dw.set(old[r.i]); } }); lay(''); Z.cur = null; Z.st = 'in'; Z.ti = Z.x.now(); Z.live.textContent = (s.t || '') + '。' + (s.b || ''); wake();
  }
  // 读屏和键盘：每句一个看不见的按钮，按住回车就写
  function keys() { Z.kb.replaceChildren(); Z.m.o.forEach(function (r) { var b = U.el('button', 'st-k'); b.type = 'button'; b.setAttribute('aria-label', r.text); b.style.cssText = 'left:' + (LX - 10) + 'px;top:' + (r.y - 4) + 'px;width:' + (TW + 20) + 'px;height:' + (r.h + 8) + 'px'; b.onclick = function (e) { if (e.detail === 0 && Z && Z.st === 'go' && !Z.hold) { Z.auto = r; Z.cur = r; wake(); } }; b.onkeydown = function (e) { if (e.key !== 'Enter' && e.key !== ' ') return; e.preventDefault(); if (Z.st === 'go') { Z.hold = r; Z.cur = r; wake(); } }; b.onkeyup = b.onblur = function (e) { if (Z && Z.hold === r) { Z.hold = null; Z.up = Z.x.now(); } }; Z.kb.append(b); }); }

  // ---- 手 ----
  function wake() { Z.act = Z.x.now(); Z.x.kick(frame); }
  function near(y) { var b = null, d = 1e9; Z.m.o.forEach(function (r) { var k = y < r.y ? r.y - y : y > r.y + r.h ? y - r.y - r.h : 0; if (k < d) { d = k; b = r; } }); return d < 20 ? b : null; }
  function aim(r, X, Y) { var li = Math.max(0, Math.min(r.lines.length - 1, Math.floor((Y - r.y) / r.lh))), cur = r.lines.findIndex(function (l) { return r.s <= l.a0 + l.w + .1; }); if (cur < 0) cur = r.lines.length - 1; if (li !== cur && Math.abs(Y - (r.lines[cur].y + r.lh / 2)) < r.lh * .85) li = cur; var l = r.lines[li]; return l.a0 + Math.max(0, Math.min(l.w, X - l.x + 7)); }
  function down(e) {
    if (!Z || Z.x.ph !== 'play') return; if (Z.st === 'in') { Z.ti -= 9; wake(); } if (Z.st !== 'go' && Z.st !== 'in') return; var q = U.pt(e), r = near(q[1]); if (!r) { if (Z.hint) unhint(); return; } e.preventDefault(); try { Z.pad.setPointerCapture(e.pointerId); } catch (_) {} Z.pid = e.pointerId; Z.touched = true; Z.cur = r; Z.fx = q[0]; Z.fy = q[1]; Z.dn = true; Z.mv = 0; Z.sd = r.s; Z.auto = null; A.on(); if (Z.mat === 'stardust') ripple(q[0], q[1], 1); wake(); }
  function move(e) { if (!Z || !Z.dn || e.pointerId !== Z.pid) return; var q = U.pt(e); Z.mv += Math.hypot(q[0] - Z.fx, q[1] - Z.fy); if (Z.mat === 'stardust' && Math.hypot(q[0] - Z.rx, q[1] - Z.ry) > 34) ripple(q[0], q[1], .55); Z.fx = q[0]; Z.fy = q[1]; wake(); }
  function up(e) { if (!Z || !Z.dn || e.pointerId !== Z.pid) return; Z.dn = false; Z.up = Z.x.now(); wake(); }
  function ripple(X, Y, k) { Z.rx = X; Z.ry = Y; Z.rp.set([X, Y, Z.x.now() - Z.t0, k], (Z.ri++ % 6) * 4); }
  function unhint() { Z.x.msg.textContent = ''; }

  // 写到第几格就记下时间和停留
  function ink(r, s, dt, now) { var a = r.s; r.s = Math.min(r.L, s); var b0 = a / BIN | 0, b1 = Math.min(r.dw.length - 1, r.s / BIN | 0); for (var b = b0; b <= b1; b++) if (r.s > a) { if (b > b0 || r.tw[b] < 0) r.tw[b] = now; r.dw[b] = Math.max(r.dw[b], .02); } for (b = -8; b <= 8; b++) { var k = b1 + b; if (k < 0 || k >= r.dw.length) continue; r.dw[k] = Math.min(1, r.dw[k] + dt * .95 * Math.exp(-b * b / 15)); if (Z.mat !== 'survival' && b1 - k <= 1) r.tw[k] = now; } r.max = Math.max(r.max, r.s); }
  function pos(r) { var l = r.lines.find(function (l) { return r.s <= l.a0 + l.w; }) || r.lines[r.lines.length - 1]; return [l.x + r.s - l.a0, l.y + r.lh / 2]; }
  function puff(P, n, now) { for (var i = 0; i < n; i++) { var a = Math.random() * 6.28, v = Z.cy ? 40 + Math.random() * 120 : 12 + Math.random() * 50; Z.pt.push({ x: P[0] + (Math.random() - .5) * 8, y: P[1] + (Math.random() - .5) * 20, vx: Math.cos(a) * v, vy: Math.sin(a) * v - (Z.cy ? 40 : 14), r: Z.cy ? 1.2 + Math.random() * 1.6 : .8 + Math.random() * 1.7, a: Z.cy ? 1 : .85, l: Z.cy ? .35 + Math.random() * .3 : .6 + Math.random() * .5, S: Z.S }); } }

  function frame(dt, now) {
    if (!Z || !Z.x.alive()) return false; var z = Z, m = z.m, live = false, i;
    if (z.st === 'in') { // 正文从句尾长出来，再是几句话，各自起个头
      var t = now - z.ti, a = 0, fast = z.x.rm ? 9 : 1; [m.t, m.b].forEach(function (r) { if (!r) return; var v = r === m.t ? 620 : 1250, tt = (t - a) * fast; if (tt > 0 && r.s < r.L) { var s = Math.min(r.L, tt * v); for (var b = r.s / BIN | 0; b <= s / BIN; b++) r.tw[b] = now; r.s = s; } a += r.L / v * .82; });
      var done = true; m.o.forEach(function (r, i) { var k = U.cl(((t - a * .8 - .1 - i * .13) * fast) / .5); r.gone = 1 - k; if (k > .3) { var s1 = Math.min(r.s0, (k - .3) / .7 * r.s0); if (s1 > r.s) ink(r, s1, .004, now); } if (k < 1) done = false; }); if (done && (!m.b || m.b.s >= m.b.L)) { m.o.forEach(function (r) { r.gone = 0; r.s = r.s0; }); z.st = 'go'; z.tg = now; } live = true;
    } else if (z.st === 'go') {
      var c = z.cur, w = z.dn || z.hold || z.auto; if (c && w) {
        var to = z.dn ? aim(c, z.fx, z.fy) : c.L, gap = to - c.s, ln = c.lines.find(function (l) { return c.s < l.a0 + l.w - .5; }), v0 = z.auto ? 520 : 270; if (z.dn && ln !== c.lines[0] && gap <= 0 && c.lines.some(function (l) { return Math.abs(c.s - l.a0) < 1.5 && l.a0; })) gap = Math.min(24, 24 + (c.lines.find(function (l) { return Math.abs(c.s - l.a0) < 1.5; }).a0 - c.s)); // 写到行尾，下一行自己先起个头
        var st = gap <= 0 ? 0 : gap < 90 ? Math.min(gap, Math.max(gap * Math.min(1, dt * 22), 60 * dt)) : v0 * dt; if (z.dn) st = Math.max(0, Math.min(st, z.mv < 6 ? 90 * dt : st, z.sd + 8 + z.mv * 1.6 - c.s)); /* 手走多远才写多远：按住不动只渗一点，按在句尾也不会自己写完 */ var was = c.s; ink(c, c.s + st, dt, now); var P = pos(c); z.C = P; var sp = U.cl(st / dt / 620); sound(sp, c, was, P, now);
        if (c.s >= c.L - 5) return commit(c, now), true; z.idle = 0; if (z.hint) unhint();
      } else { A.hush(); if (!w && now - (z.up || 0) > .75) m.o.forEach(function (r) { if (r.s > r.s0) { r.s = Math.max(r.s0, r.s - dt * (260 + (r.s - r.s0) * 1.6)); live = true; } }); else live = true; }
      // 写得越多，别的句子退得越多
      var pr = c ? U.cl((c.s - c.s0) / (c.L - c.s0)) : 0; if (c && c.s <= c.s0 + .5 && !w) z.cur = null; m.o.forEach(function (r) { var g = r === c ? 0 : U.sm(0, 1, pr) * .62; r.gone += (g - r.gone) * Math.min(1, dt * 9); if (Math.abs(g - r.gone) > .004) live = true; });
      // 没动手的时候，几句轮流往前探一小截
      if (!z.touched && !w && !z.x.rm && now - z.tg > 1.4) { var q = (now - z.tg - 1.4) / 2.6, r = m.o[(q | 0) % m.o.length], e = q % 1; m.o.forEach(function (o) { var g = o === r && e < .62 ? Math.sin(Math.PI * U.sm(0, .62, e)) * Math.min(46, o.L - o.s0 - 8) : 0, s = o.s0 + Math.max(0, g); if (s > o.s) { for (var b = o.s / BIN | 0; b <= s / BIN; b++) o.tw[b] = now; } o.s = s; }); live = true; }
      if (w) live = true;
    } else if (z.st === 'set') live = settle(now, dt); else if (z.st === 'fin') live = fin(now, dt);
    for (i = z.pt.length; i--;) { var o = z.pt[i]; o.x += o.vx * dt; o.y += o.vy * dt; o.vy += (z.cy ? 260 : 150) * dt; o.vx *= .97; o.a -= dt / o.l; if (o.a <= 0) z.pt.splice(i, 1); else live = true; }
    if (!live && now - z.act < 3) live = true; var amb = (z.mat === 'stardust' || z.cy) && !z.x.rm && now - z.act < 12; if (live || z.dirty || amb) draw(now); return live || amb; }

  function sound(v, c, was, P, now) {
    var M = Z.mat, ch = 0, l = c.lines.find(function (l) { return c.s <= l.a0 + l.w + .1; }); if (l) l.cs.forEach(function (q) { var e = l.a0 + q.x + q.w * .5; if (was < e && c.s >= e) ch++; });
    if (M === 'paper') A.rub('st', .15 + v * .8, { lo: 320, hi: 1500, q: .5, gain: v > .01 ? .15 : .02 }); else if (M === 'survival') A.rub('st', v > .01 ? .3 + v : 0, { lo: 1300, hi: 4200, q: .9, gain: .2 }); else if (M === 'stardust') A.rub('st', .1 + v * .5, { type: 'lowpass', lo: 180, hi: 620, q: 1.4, gain: v > .01 ? .3 : .05 }); else { A.rub('st', .5 + v * .5, { hum: 100, type: 'lowpass', lo: 260, hi: 1500, gain: .045 }); }
    if (ch) { if (M === 'survival') { A.tock(380 + Math.random() * 240, .05); if (!Z.x.rm) puff(P, 5, now); U.vib(4); } else if (Z.cy) { A.tock(1700 + Math.random() * 900, .03); if (!Z.x.rm) puff(P, 3, now); U.vib(3); } else if (M === 'paper') A.tock(130, .03); }
  }

  // ---- 写完 ----
  function commit(c, now) {
    c.s = c.L + 40; Z.x.kick(frame); Z.st = 'set'; Z.tc = now; Z.C = pos(Object.assign({}, c, { s: c.L })); Z.dn = false; Z.hold = Z.auto = null; A.hush(); unhint(); Z.live.textContent = ''; var M = Z.mat; U.vib(M === 'survival' ? [10, 30, 16] : 12); if (M === 'survival') { A.tock(150, .3); A.bell(523, .12, .05); } else if (Z.cy) { A.bell(880, 0, .035); A.tock(2400, .06); } else if (M === 'paper') A.tock(96, .22); else { A.bell(330, .05, .03); ripple(Z.C[0], Z.C[1], 1.3); }
    var mm = Z.mem[Z.id] = Z.mem[Z.id] || []; Z.m.o.forEach(function (r) { mm[r.i] = r.dw.slice(); if (r !== c) r.g0 = r.gone; }); Z.path.push({ text: c.text, dw: c.dw.slice(), i: c.i, id: Z.id });
  }
  // 其余几句退掉 → 纸往上走，写好的这句到页顶 → 下一段
  function settle(now, dt) {
    var t = (now - Z.tc) * (Z.x.rm ? 6 : 1), c = Z.cur, s = scene(c.to), end = ends(s); Z.G = Math.max(Z.G, U.sm(.05, 1.1, t)); Z.m.o.forEach(function (r) { if (r !== c) r.gone = U.mix(r.g0, 1, U.sm(0, .8, t)); }); var fade = U.sm(.55, 1.05, t); [Z.m.t, Z.m.b, Z.prev].forEach(function (r) { if (r) r.gone = fade; });
    Z.runs.forEach(function (r) { if (r.k === 't' || r.k === 'b') r.s = r.L * (1 - fade); }); if (end) { if (t < 1.35) return true; toEnd(c, s, now); return true; }
    var k = U.sm(0, 1, (t - .95) / .75), S = (c.y - TOP) * k; Z.S = S; if (t < 1.72) return true; var p = asPrev(c); Z.Y += c.y - TOP; Z.S = 0; Z.G = 0; Z.G0 = 1; start(c.to, p); return true;
  }
  function asPrev(c) { var p = run('p', c.text, c.fs, c.lh, c.face, c.wt, 1); p.s = p.L + 40; p.dw.set(c.dw); p.tw.fill(-99); p.img = c.img; return p; }
  // 结局：写过的每一句按顺序排回来，成为落进故事卡的那张
  function toEnd(c, s, now) {
    var L = Z.path.slice(-6), z = Z.z, y = TOP, F = Z.x.C.face, rs = L.map(function (q) { var r = run('p', q.text, z.o, z.o * 1.42, F, 400, 1); r.s = r.L + 40; r.dw.set(q.dw); r.tw.fill(-99); return r; }), one = L.length === 1, g = 16; rs[rs.length - 1].tw.set(c.tw);
    if (one) { Z.m.o.forEach(function (r) { r.k = 'o'; }); Z.runs = Z.m.o.slice(); Z.top = Z.m.o[0].y - 12; Z.bot = Z.m.o[Z.m.o.length - 1]; Z.bot = Z.bot.y + Z.bot.h + 12; } else { rs.forEach(function (r) { y = place(r, y + (y > TOP ? g : 0)); }); Z.runs = rs; var last = rs[rs.length - 1]; Z.S = last.y - c.y; Z.S0 = Z.S; Z.Y -= Z.S; Z.top = TOP - 12; Z.bot = last.y + last.h + 12; Z.C = [last.lines[0].x + 200, last.y + last.h / 2]; }
    Z.one = one; Z.end = s; Z.st = 'fin'; Z.tf = now; bake();
  }
  function fin(now, dt) {
    Z.runs.forEach(function (r) { for (var b = 0; b < r.tw.length; b++) r.tw[b] -= dt * (Z.x.rm ? 120 : 5); }); /* 落卡前先干透，不然留下的是半显的字 */
    var t = (now - Z.tf) * (Z.x.rm ? 6 : 1), k = Z.one ? 1 : U.sm(0, .8, t); if (!Z.one) Z.S = Z.S0 * (1 - k); Z.G = 1; if (t < (Z.one ? .35 : 1.15)) return true; Z.S = 0; Z.pt = []; Z.wetAt = Math.exp(-(now - Math.max.apply(null, Z.runs.map(function (r) { return Math.max.apply(null, r.tw); }))) / WET[Z.mat]); draw(now + 0); var h = Math.min(H - Z.top, Z.bot - Z.top), im = U.el('canvas'); im.width = W * D; im.height = Math.round(h * D); im.getContext('2d').drawImage(can, 0, Z.top * D, W * D, h * D, 0, 0, W * D, im.height); Z.st = 'over'; var s = Z.end, x = Z.x; ending(s); x.win({ img: im, at: { x: 0, y: Z.top, w: W, h: h }, text: [s.t, s.b].filter(Boolean).join('\n') || x.data.ok || '', result: '选择 · ' + (s.t || Z.path[Z.path.length - 1].text), choice: Z.path.map(function (q) { return q.i; }), alt: Z.path.map(function (q) { return q.text; }).join('；') }); return false;
  }
  // 外层故事的结局章跟着选择走
  function ending(s) { try { var S = (0, eval)('S'), n = String(s.t || '').replace(/^结局[一二三四五六]?\s*·\s*/, ''), e = n && S.g.chapters.find(function (c) { return c.end && (c.name.indexOf(n) >= 0 || c.name.indexOf(s.t) >= 0); }); if (e) S.ending = e; } catch (_) {} }

  // ---- 创作者的表：一段一段写 ----
  var FORM = '【开头】\n末班车还有四分钟。她把伞递给我，说不用还了。\n- 接过伞，问她住哪一站 → 同一站\n- 不接，陪她等到雨停 → 雨停\n\n【同一站】\n她说了站名，和我是同一站。车灯已经拐过街角。\n- 上车，坐她旁边 → 坐下\n- 说我还要等人 → 雨停\n\n【坐下】\n伞横在两个人的膝上，一路滴水。到站时，谁也没有先站起来。\n\n【雨停】\n末班车开走了。雨在凌晨一点停，我们是走回去的。';
  function parse(v) { var s = {}, id = null, first = null, map = {}, ks = []; String(v || '').split('\n').forEach(function (l) { l = l.trim(); if (!l) return; var h = l.match(/^【(.+?)】$/); if (h) { id = h[1].trim(); if (!s[id]) { s[id] = { t: ks.length ? id : '', b: '', e: 0, o: [] }; ks.push(id); } return; } if (!id) { id = '开头'; s[id] = { t: '', b: '', e: 0, o: [] }; ks.push(id); } var o = l.match(/^[-－—•·]\s*(.+?)(?:\s*(?:→|->|=>|＞)\s*(.+))?$/); if (o) { if (s[id].o.length < 6) s[id].o.push([o[1].trim().slice(0, 40), (o[2] || o[1]).trim()]); } else s[id].b += (s[id].b ? '\n' : '') + l; }); ks.forEach(function (k) { s[k].e = s[k].o.length ? 0 : 1; s[k].o.forEach(function (o) { if (!s[o[1]]) s[o[1]] = { t: o[1] === o[0] ? '' : o[1], b: '', e: 1, o: [] }; }); }); return ks.length && s[ks[0]].o.length ? { s: s, a: ks[0] } : null; }

  var ex = function (l, g, r, i, at) { return { label: l, game: g, at: at == null ? 1 : at, data: JN.find(r, i, 'branch') }; };
  JN.kind({
    id: 'story', name: '剧情选择',
    examples: [],
    refs: [],
    fields: [{ k: 'x', label: '一段一段写。选项写成：- 文字 → 去哪一段', type: 'lines', rows: 16, max: 2400, value: FORM }],
    make: function (v) { var p = parse(v.x); return p && { q: '', s: p.s, a: p.a }; },
    open: function (x) {
      if (!init()) return; Z = { x: x, mat: x.mat, cy: x.mat === 'cyber', ne: NEON[(window.OVR && OVR.pal) || 'default'] || NEON.default, t0: x.now(), S: 0, Y: 0, G: 0, C: [195, 400], hy: [-9, -9], rp: new Float32Array(24), ri: 0, rx: -99, ry: -99, pt: [], mem: {}, path: [], runs: [], act: x.now() };
      Z.kb = U.el('div', 'st-kb'); Z.live = U.el('div', 'st-sr'); Z.live.setAttribute('aria-live', 'polite'); Z.pad = U.el('div', 'st-p'); x.live.append(can, Z.kb, Z.pad, Z.live); Z.pad.addEventListener('pointerdown', down); Z.pad.addEventListener('pointermove', move); Z.pad.addEventListener('pointerup', up); Z.pad.addEventListener('pointercancel', up);
      var z = Z; z.mo = new MutationObserver(function () { var t = x.msg.textContent; if (Z === z && x.ph === 'play' && (z.st === 'go' || z.st === 'in') && t !== z.hint) { lay(t); wake(); } }); z.mo.observe(x.msg, { childList: true, characterData: true, subtree: true }); Z.z = fit(); start(x.data.a, null);
    },
    close: function () { if (Z && Z.mo) Z.mo.disconnect(); A.hush(); Z = null; }
  });
  JN.story = { z: function () { return Z; }, parse: parse };
})();
