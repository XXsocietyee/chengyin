/* 骰子落得重（网页这边的画和接线）。数都在 thud/core.js，和小程序是同一份。
   THUD.mount(场景, {look, low 地面平均色, dir 影子往哪边倒, R 骰子半径, wet(x,z) 这儿多湿, ripple, floor}) → 挂在这一场里，收场跟着场景一起走
   THUD.hit({i, k, x, z}) 砸地 · THUD.calm() 停稳 · THUD.focus(0~1) 灯收到骰子周围 · THUD.say({i, k}) 出声和震动 · THUD.roll(快慢) 滚着的声音 */
const THUD = (() => {
  const C = THUDN, N = C.POOL, still = () => DICE.still(); let cur = null, sunk = -1e9, sk = 0, fo = 0;
  /* 纸本没有场景图：光从左上来，影子往右下倒。另外三套跟场景图里的太阳走 */
  const dirOf = l => { const d = SCENE.DATA[l]; if (!d || l === 'paper') return [.80, .60]; const a = d.az * Math.PI / 180; return [-Math.sin(a), Math.cos(a)]; };
  const VS = `attribute vec4 a,b;uniform float px;uniform vec3 low;varying vec4 v;varying vec3 c;varying float ro;void main(){vec4 p=viewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;v=vec4(a.x,a.y,b.x,b.y);ro=b.z;float z=a.w*(a.x>2.5&&a.x<3.5?1.+b.x*2.2:1.);gl_PointSize=max(1.5,z*px/gl_Position.w);c=low;}`;
  /* 一次画完：前一半是影子，后一半是颗粒。都受同一个光（lt 是光在屏幕上从哪边来），没有一颗自己发光 */
  const FS = `precision highp float;varying vec4 v;varying vec3 c;varying float ro;uniform vec2 lt;uniform vec3 key;uniform float lite;
float H(vec2 p){return fract(sin(dot(p,vec2(12.98,78.23)))*43758.5);}
void main(){vec2 p=(gl_PointCoord-.5)*2.;p.y=-p.y;float k=v.x,al=v.y,A=0.;vec3 C=c;float px=fwidth(p.x);
if(k>8.5){float d=length(p*vec2(1.,2.4));A=(1.-smoothstep(.25,1.,d))*al;gl_FragColor=vec4(c*.10,A);return;}
float s=sin(ro),o=cos(ro);vec2 q=mat2(o,-s,s,o)*p;
if(k<.5){float w=.86+.14*sin(atan(q.y,q.x)*3.+ro*5.),d=length(p)/w;A=1.-smoothstep(1.-px*1.5,1.,d);C=c*v.w*mix(.45+1.9*clamp(dot(p,lt)*.75+.3,0.,1.),.42+.62*clamp(dot(p,lt)*.75+.35,0.,1.),lite)+key*.07*v.w*(1.-lite);}
else if(k<1.5){float f=abs(cos(ro*1.7)),an=atan(q.y,q.x);vec2 e=q/vec2(1.,max(.2,.8*f));float w=.74+.17*sin(an*2.+v.w*40.)+.07*sin(an*3.+v.w*90.)+.025*sin(an*13.+v.w*50.);A=1.-smoothstep(w-px*2.5,w,length(e));float ed=smoothstep(w-.22,w-.04,length(e));C=mix(c*2.1+vec3(.05,.04,.028),min(vec3(1.),c*1.04+.03),lite)*v.w*(.62+.5*f)*(1.+.28*ed*(1.-lite));}
else if(k<2.5){float d=max(max(dot(q,vec2(0.,-1.))*1.5,dot(q,vec2(.86,.5))*1.25),dot(q,vec2(-.80,.6))*1.4);A=1.-smoothstep(.9-px*2.,.9,d);float fa=step(q.x*.7,q.y);C=mix(vec3(.30,.145,.075),vec3(.17,.155,.145),step(1.05,v.w))*v.w*(.45+1.35*fa)*mix(1.25,1.,lite)+c*.35*fa;}
else if(k<3.5){vec2 e=vec2(q.x,q.y*(1.+v.z*4.4));e.y*=1.+.35*q.x;float d=length(e),b=clamp(dot(p,lt)*.8+.45,0.,1.);A=(1.-smoothstep(.55,1.,d))*(.30+.55*b*b);C=mix(c*.6,mix(c*1.8,key,.45),b)*v.w+key*(1.-smoothstep(.0,.3,length(e-lt*.3)))*.8;}
else{float d=length(p);A=exp(-d*d*3.2)*(1.-smoothstep(.7,1.,d))*.42;C=c*mix(2.,1.03,lite)+vec3(.03)*(1.-lite);}
gl_FragColor=vec4(C,clamp(A*al,0.,1.));}`;
  function mount(sc, o) {
    const T = window.THREE, P = C.pool(1 + Math.floor(Math.random() * 1e6)), g = new T.BufferGeometry(), pos = new Float32Array(N * 6), a = new Float32Array(N * 8), b = new Float32Array(N * 8), at = (n, d, s) => { const q = new T.BufferAttribute(d, s); q.setUsage && q.setUsage(T.DynamicDrawUsage); g.setAttribute(n, q); return q; }, A = [at('position', pos, 3), at('a', a, 4), at('b', b, 4)];
    const l = o.look, d = SCENE.DATA[l], key = new T.Color(d && d.light || '#ffe9c8'), dir = o.dir, low = o.low.map(v => v / 255), lite = .2126 * low[0] + .7152 * low[1] + .0722 * low[2] > .4 ? 1 : 0;
    const u = {px: {value: 1}, low: {value: new T.Vector3(...low)}, key: {value: new T.Vector3(key.r, key.g, key.b)}, lt: {value: new T.Vector2(-dir[0] * .75, .66).normalize()}, lite: {value: lite}};
    const m = new T.Points(g, new T.ShaderMaterial({uniforms: u, vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, extensions: {derivatives: true}})); m.frustumCulled = false; m.renderOrder = 11; m.visible = false; g.setDrawRange(0, 0); sc.add(m);
    const name = {stardust: 'sand', paper: 'scrap', survival: 'rust', cyber: 'drop'}[l] || 'sand', me = cur = {P, m, o, name, made: [], cost: 0, dir}; sunk = -1e9; fo = 0; let last = 0;
    const old = sc.onBeforeRender; sc.onBeforeRender = function (R, s, cam) {
      const now = performance.now(), dt = Math.min(.05, (now - (last || now)) / 1000); last = now;
      /* 镜头往下沉：挪的是镜头，近处动得多、远处不动，天和地还是一块。最近的地面也不超过 3 像素 */
      const px = still() ? 0 : C.sink(now - sunk, sk); if (px) { cam.position.y -= px * .0175; cam.updateMatrixWorld(); }
      old && old.apply(this, arguments);
      const n = P.n ? P.step(dt) : 0; m.visible = n > 0; if (!n) return; const c0 = performance.now(), H = R.getDrawingBufferSize(me.v || (me.v = new T.Vector2())).y, D = P.d, F = P.F, e = cam.matrixWorld.elements; u.px.value = H / 2 * cam.projectionMatrix.elements[5];
      for (let i = 0; i < n; i++) { const q = i * F, y = D[q + 1], z = D[q + 8], k = D[q + 10], al = P.alpha(i), h = y / 2; let j = i * 3, r = i * 4;
        pos[j] = D[q] + dir[0] * y * .4; pos[j + 1] = .05; pos[j + 2] = D[q + 2] + dir[1] * y * .4; a[r] = 9; a[r + 1] = k === 4 ? 0 : al * (k === 3 ? .3 : .55) / (1 + h * 2.2); a[r + 3] = z * (1.5 + h * 1.2);
        j += n * 3; r += n * 4; pos[j] = D[q]; pos[j + 1] = y + z * .5; pos[j + 2] = D[q + 2]; a[r] = k; a[r + 1] = al; a[r + 3] = z * (k === 4 ? 1 + D[q + 6] * 2.6 : 1);
        const vx = D[q + 3] * e[0] + D[q + 5] * e[2], vy = D[q + 4]; b[r] = k === 3 ? Math.min(1, Math.hypot(vx, vy) / 14) : 0; b[r + 1] = D[q + 9]; b[r + 2] = k === 3 ? Math.atan2(vy, vx) : D[q + 11]; }
      A.forEach(q => { q.needsUpdate = true; }); g.setDrawRange(0, n * 2); me.cost = performance.now() - c0;
    };
    return me;
  }
  const live = () => cur && cur.m.parent ? cur : null;
  const hit = q => { const c = live(); if (!c || q.wall) return 0; const wet = c.o.wet ? c.o.wet(q.x, q.z) : 0; if (c.o.ripple) c.o.ripple(q.x, q.z, still() ? 0 : q.k * (.5 + .5 * wet)); if (still()) return 0; c.o.shatter && c.o.shatter(q.k * wet); const w = c.o.tone && c.o.tone(q.x, q.z); if (w) { const U = c.m.material.uniforms; U.low.value.set(w[0] / 255, w[1] / 255, w[2] / 255); U.lite.value = clamp(((.3 * w[0] + .59 * w[1] + .11 * w[2]) / 255 - .42) * 6, 0, 1); } sunk = performance.now(); sk = q.k; const n = c.P.hit(c.name, q.i, q.k, q.x, q.z, c.o.R || 2.05, c.name === 'rust' ? wet : 0); c.made.push(n); return n; };
  /* 声音和震动。只用现有的那几段：一声闷的、一声磕的，越轻越高 */
  const say = q => { const v = C.loud(q.k), r = C.pitch(q.k), z = C.buzz(q.i, q.k); if (q.wall) { SFX.play('knock', {v: .3 * v, rate: r * 1.1}); return; } SFX.play('low', {v: 1.05 * v, rate: r, gap: 0}); SFX.play('knock', {v: .75 * v, rate: r, gap: 0}); if (z) vibrate(z === 2 ? 32 : 10); };
  const roll = v => SFX.rub('roll', v > .02 ? Math.min(.5, v) : 0, {gain: .05});
  return {N: C, dirOf, mount, hit, say, roll, calm() { const c = live(); c && c.P.calm(); roll(0); }, get cur() { return live(); }, get gather() { return fo; }, focus(v) { fo = v; }};
})();
