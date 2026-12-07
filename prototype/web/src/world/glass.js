/* ===== Real glass (WebGL): the scene behind is frosted by many blurred taps through a fine reeded texture;
   each water drop is a small lens that shows the scene sharp and flipped, like the garden-behind-glass reference ===== */
class GlassGL {
  constructor(W, H) {
    this.W = W; this.H = H; const dpr = 1;
    this.cv = document.createElement('canvas'); this.cv.width = Math.round(W * dpr); this.cv.height = Math.round(H * dpr);
    const gl = this.gl = this.cv.getContext('webgl', {premultipliedAlpha: false, alpha: false, antialias: false, powerPreference: 'low-power', preserveDrawingBuffer: !!window.__glKeep}); if (!gl) { this.ok = false; return; }
    const vs = 'attribute vec2 p;varying vec2 uv;void main(){uv=p*.5+.5;uv.y=1.-uv.y;gl_Position=vec4(p,0.,1.);}';
    const fs = `precision mediump float;varying vec2 uv;uniform sampler2D scene,drops,nearT;uniform vec2 res;uniform float t,frost,dark,crys,dust,reed,scroll;uniform vec4 veil;uniform vec3 rp[4];
      float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
      float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1.,0.)),f.x),mix(h(i+vec2(0.,1.)),h(i+1.),f.x),f.y);}
      float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<5;i++){v+=a*vn(p);p=p*2.03+vec2(1.7,9.2);a*=.5;}return v;}
      void main(){
        vec2 P=uv*res;vec2 off=vec2(0.);float wipe=0.;
        for(int i=0;i<4;i++){vec3 q=rp[i];float age=t-q.z;if(age<0.||age>4.)continue;float dd=distance(P,q.xy);
          float w=sin(dd*.11-age*9.)*exp(-age*1.3)*exp(-dd*.008)*smoothstep(age*160.+40.,age*160.-20.,dd);off+=normalize(P-q.xy+.001)*w*5.;
          wipe=max(wipe,exp(-dd*dd/1800.)*exp(-age*.35));}
        vec2 uv2=uv+off/res;
        vec4 d=texture2D(drops,uv2);
        // fluted glass: every reed is a small cylinder lens; it squeezes and flips its strip of the far scene
        // the glass surface travels with the text (the scene behind it does not)
        vec2 Pg=P+vec2(0.,scroll);
        // patterned glass: a fine grid of small square lenses; each one flips its own little patch of the scene
        float cs=7.;vec2 lc=fract(Pg/cs)-.5;
        vec2 roff=-(lc*cs*1.7*reed)/res;
        float de=min(min(P.x,res.x-P.x),min(P.y,res.y-P.y));float bev=1.-smoothstep(0.,30.,de);
        roff+=normalize(vec2(.5)-uv+1e-4)*bev*bev*26./res;
        vec2 px=1./res;
        // frosted: rotated poisson-ish taps, radius grows toward the edges (sense of distance)
        float edge=smoothstep(.15,.75,length((uv-vec2(.5,.45))*vec2(1.,.8)));
        float r=(frost*.1+edge*frost*.55)*.011*(1.-wipe*.85);
        vec3 acc=vec3(0.);float a0=h(uv*res)*6.283;
        for(int i=0;i<9;i++){float fi=float(i);float ang=a0+fi*2.39996;float rad=r*sqrt((fi+.5)/9.);acc+=texture2D(scene,uv2+roff+vec2(cos(ang),sin(ang))*rad*vec2(res.y/res.x,1.)).rgb;}
        vec3 frosted=acc/9.;
        // reeded / dotted glass micro-texture
        // things right behind the glass: barely bent, barely blurred — this is what gives the space depth
        vec4 nr=vec4(0.);for(int i=0;i<3;i++){float fi=float(i);float ang=a0+fi*2.39996;nr+=texture2D(nearT,uv2+roff*.06+vec2(cos(ang),sin(ang))*r*.12*sqrt((fi+.5)/3.)*vec2(res.y/res.x,1.));}nr/=3.;
        frosted=mix(frosted,nr.rgb/max(nr.a,.001),nr.a);
        // each reed catches a highlight on one shoulder and a dark seam where two meet
        frosted+=reed*.05*pow(max(0.,1.-length(lc+vec2(.2,.2))*2.2),2.);frosted*=1.-reed*.06*smoothstep(.36,.5,max(abs(lc.x),abs(lc.y)));

        // drops: lens refraction, sharp and flipped, with a bright rim and dark edge
        vec2 n=(d.rg-.5)*2.;
        vec3 lens=texture2D(scene,uv2-n*.06+vec2(0.,-.01)).rgb;
        lens=lens*1.08+pow(max(0.,-n.y),3.)*.35;
        float rim=smoothstep(.55,.95,length(n))*d.a;
        vec3 col=mix(frosted,lens,d.a);col=mix(col,col*.7,rim*.5);
        col+=(pow(max(0.,dot(n,normalize(vec2(-.55,-.75)))),6.)*.55+rim*.08)*d.a;
        // ice: feathery crystals grow in from the edges (snow)
        if(crys>0.){float e2=smoothstep(.18,.62,length((uv-vec2(.5,.48))*vec2(1.05,.78)));float f=fbm(Pg*.045);float fe=fbm(Pg*.22+f*4.);
          float ice=smoothstep(.55,.9,f*.45+fe*.5+e2*.75-.45)*smoothstep(.15,.7,e2)*crys;col=mix(col,vec3(.9,.95,1.),ice*.62);col+=pow(h(floor(Pg*.5)),40.)*ice*.6;}
        // dust film with wiped streaks (sand)
        if(dust>0.){float df=fbm(Pg*vec2(.012,.05)+vec2(t*.02,0.));col=mix(col,vec3(.74,.6,.44),dust*(.18+.3*df));}
        col*=1.-dark;col=mix(col,veil.rgb,veil.a);
        float sh=uv.x*.78-uv.y*.5+scroll*.00045;float sheen=exp(-pow((fract(sh)-.22)*6.5,2.))*.06+exp(-pow((fract(sh+.4)-.3)*10.,2.))*.035;
        col+=sheen*(1.-wipe)*(.6+.4*veil.a);
        vec3 ir=.5+.5*cos(6.2832*(uv.x*1.3+uv.y*.7+scroll*.0004+vec3(0.,.33,.67)));col+=ir*(smoothstep(6.,1.,de)*.22+bev*bev*.1);
        gl_FragColor=vec4(col,1.);}`;
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
    const pr = this.pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { this.ok = false; return; }
    gl.useProgram(pr); const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    this.tex = [0, 1, 2].map(i => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t; });
    gl.uniform1i(gl.getUniformLocation(pr, 'scene'), 0); gl.uniform1i(gl.getUniformLocation(pr, 'drops'), 1); gl.uniform1i(gl.getUniformLocation(pr, 'nearT'), 2);
    this.u = {rp: gl.getUniformLocation(pr, 'rp'), res: gl.getUniformLocation(pr, 'res'), t: gl.getUniformLocation(pr, 't'), frost: gl.getUniformLocation(pr, 'frost'), dark: gl.getUniformLocation(pr, 'dark'), crys: gl.getUniformLocation(pr, 'crys'), dust: gl.getUniformLocation(pr, 'dust'), reed: gl.getUniformLocation(pr, 'reed'), veil: gl.getUniformLocation(pr, 'veil'), scroll: gl.getUniformLocation(pr, 'scroll')};
    /* drop sprite: per-pixel normal in RG, coverage in A */
    const S = 64, sp = document.createElement('canvas'); sp.width = sp.height = S; const sx = sp.getContext('2d'), id = sx.createImageData(S, S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const dx = (x - S / 2 + .5) / (S / 2), dy = (y - S / 2 + .5) / (S / 2) * 1.08, r = Math.hypot(dx, dy), i = (y * S + x) * 4;
      if (r < 1) { id.data[i] = (dx * .5 + .5) * 255; id.data[i + 1] = (dy * .5 + .5) * 255; id.data[i + 2] = 128; id.data[i + 3] = Math.min(1, (1 - r) * 6) * 255; } }
    sx.putImageData(id, 0, 0); this.sprite = sp;
    this.dc = document.createElement('canvas'); this.dc.width = Math.round(W / 2); this.dc.height = Math.round(H / 2); this.dx = this.dc.getContext('2d');
    const r = rng(21); this.drops = Array.from({length: 150}, () => ({x: r() * W, y: r() * H, rr: 2 + Math.pow(r(), 2.2) * 12, run: 0, v: 0, trail: []}));
    this.ok = true;
  }
  /* scene: a canvas holding what is behind the glass. dt in seconds. */
  render(scene, dt, opt, near) {
    if (!this.ok) return null; const gl = this.gl, W = this.W, H = this.H, o = opt || {};
    /* drops: slow growth, merging, and occasional runs that leave a trail of beads */
    const dx = this.dx; dx.clearRect(0, 0, this.dc.width, this.dc.height);
    const wet = o.wet == null ? 1 : o.wet, sy = o.dy || 0, nUse = Math.round(this.drops.length * clamp(wet / 1.4, 0, 1));
    for (let di = 0; di < this.drops.length; di++) { const d = this.drops[di];
      if (wet < .1 || di >= nUse) continue;
      /* the drops are on the glass in front of the text: scrolling carries them with the words */
      if (sy) { d.y -= sy; d.trail.forEach(p => p.y -= sy); if (d.y < -20) { d.y += H + 30; d.trail = []; } else if (d.y > H + 20) { d.y -= H + 30; d.trail = []; } }
      if (!d.run && d.rr > 6.5 && Math.random() < .002 * wet) d.run = 1;
      if (d.run) { d.v = Math.min(140, d.v + 260 * dt); d.y += d.v * dt; d.x += Math.sin(d.y * .03) * .3; if (Math.random() < .25) d.trail.push({x: d.x, y: d.y - d.rr, rr: d.rr * (.2 + Math.random() * .2), life: 1}); d.rr = Math.max(3, d.rr - dt * .8);
        if (d.y > H + 20) { d.y = -10; d.x = Math.random() * W; d.run = 0; d.v = 0; d.rr = 1.5 + Math.random() * 4; } }
      else d.rr = Math.min(10, d.rr + dt * .12 * wet);
      d.trail = d.trail.filter(p => (p.life -= dt * .08) > 0);
      for (const p of d.trail) dx.drawImage(this.sprite, (p.x - p.rr) / 2, (p.y - p.rr) / 2, p.rr, p.rr * 1.1);
      dx.drawImage(this.sprite, (d.x - d.rr) / 2, (d.y - d.rr * (d.run ? 1.25 : 1)) / 2, d.rr, d.rr * (d.run ? 1.25 : 1));
    }
    gl.viewport(0, 0, this.cv.width, this.cv.height);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.tex[0]); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, scene);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.tex[1]); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.dc);
    if (!this.blank) { this.blank = document.createElement('canvas'); this.blank.width = this.blank.height = 2; }
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, this.tex[2]); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, near || this.blank);
    gl.uniform2f(this.u.res, W, H); gl.uniform1f(this.u.t, performance.now() / 1000); const rp = new Float32Array(12); (typeof RIPPLES !== 'undefined' ? RIPPLES : []).slice(-4).forEach((q, i) => { rp[i * 3] = q.x; rp[i * 3 + 1] = q.y; rp[i * 3 + 2] = q.t; }); for (let i = (typeof RIPPLES !== 'undefined' ? Math.min(4, RIPPLES.length) : 0); i < 4; i++) rp[i * 3 + 2] = -99; gl.uniform3fv(this.u.rp, rp); gl.uniform1f(this.u.frost, o.frost == null ? 1 : o.frost); gl.uniform1f(this.u.dark, o.dark || 0); gl.uniform1f(this.u.crys, o.crys || 0); gl.uniform1f(this.u.dust, o.dust || 0); gl.uniform1f(this.u.reed, o.reed == null ? 1 : o.reed); gl.uniform1f(this.u.scroll, o.scroll || 0); const vl = o.veil || [0, 0, 0, 0]; gl.uniform4f(this.u.veil, vl[0], vl[1], vl[2], vl[3]);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    return this.cv;
  }
}
