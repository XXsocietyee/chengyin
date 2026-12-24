diff -ru t0/proto/run/site/pet.css t/proto/run/site/pet.css
--- t0/proto/run/site/pet.css	2026-12-23 21:17:32
+++ t/proto/run/site/pet.css	2026-12-23 21:17:36
@@ -2,7 +2,7 @@
 .pt.is-away{transform:translateX(150px)}.pt.is-off{transform:translateX(160px);transition:transform 1.2s linear}
 .pt.is-game{transform:scale(.62);transition-duration:.35s}
 .pt__hit{position:absolute;left:26px;right:20px;top:38px;bottom:0;padding:0;border:0;background:none;pointer-events:auto;touch-action:manipulation;-webkit-tap-highlight-color:transparent}
-.pt__cv{position:absolute;width:150px;height:159px;left:-26px;bottom:0;transform-origin:50% 96%;pointer-events:none}
+.pt__cv{position:absolute;width:175px;height:175.3px;left:-38.5px;bottom:-8.1px;transform-origin:50% 91.7%;pointer-events:none}
 .pt__sh{position:absolute;left:4%;right:4%;bottom:-1px;height:15px;border-radius:50%;background:radial-gradient(50% 50% at 50% 50%,rgba(0,0,0,.34),rgba(0,0,0,0))}
 .pt__bub{position:absolute;right:26px;bottom:132px;width:max-content;max-width:200px;padding:11px 15px;border-radius:18px 18px 5px 18px;background:#fff;color:#111;font:600 15px/1.4 var(--ui);box-shadow:0 8px 24px rgba(0,0,0,.2);opacity:0;transform:translateY(8px) scale(.94);transform-origin:90% 100%;transition:opacity .2s,transform .28s cubic-bezier(.2,.9,.3,1.2)}
 .pt__bub.on{opacity:1;transform:none}.pt__bub.on.is-act{pointer-events:auto;cursor:pointer;text-decoration:underline;text-underline-offset:4px}
@@ -37,7 +37,7 @@
 .pm__bub::after{content:"";position:absolute;left:50%;bottom:-6px;width:14px;height:14px;margin-left:-7px;border-radius:0 0 3px;background:inherit;transform:rotate(45deg)}
 .pm__bub.is-dots{display:flex;gap:5px;align-items:center}.pm__bub i{width:7px;height:7px;border-radius:50%;background:#111;opacity:.5;animation:typ 1s infinite}.pm__bub i:nth-child(2){animation-delay:.15s}.pm__bub i:nth-child(3){animation-delay:.3s}
 .pm__stage{position:relative;flex:none;width:280px;height:250px;margin-bottom:8px;padding:0;background:none;touch-action:manipulation;-webkit-tap-highlight-color:transparent}
-.pm__cv{position:absolute;left:-37px;bottom:0;width:354px;height:375px;transform-origin:50% 96%;pointer-events:none}
+.pm__cv{position:absolute;left:-66.5px;bottom:-19.2px;width:413px;height:413.4px;transform-origin:50% 91.7%;pointer-events:none}
 .pm__stage .pt__sh{left:17%;right:17%;height:26px;bottom:0}
 .pm .ai__log{flex:1 1 0;min-height:0;display:block;padding:14px 0 6px;-webkit-mask-image:linear-gradient(transparent,#000 22px);mask-image:linear-gradient(transparent,#000 22px)}
 .pm .ai__log .msg{width:fit-content;font:400 15px/1.5 var(--ui);padding:9px 14px;margin:0 0 8px;opacity:1;animation:none;backdrop-filter:none;background:var(--popc);color:var(--ink);border:0}.pm .ai__log .msg.me{margin-left:auto;background:var(--ink);color:var(--bg)}
diff -ru t0/proto/run/site/pet.js t/proto/run/site/pet.js
--- t0/proto/run/site/pet.js	2026-12-23 21:17:32
+++ t/proto/run/site/pet.js	2026-12-23 21:17:36
@@ -1,6 +1,8 @@
 // 宠物模式:玩家正走着的这段路。前面立着下一站的东西,路上捡缺的那块,到了和阿蓬一起让它动起来,换来这一站的提示。这里不念故事,故事在故事页
 const PET = (() => {
-const CLIP = {idle: [32, 12, 1], walk: [16, 20, 0], sniff: [24, 15, 0], cheer: [14, 15, 0], sad: [16, 10, 1], sleep: [16, 8, 1], talk: [24, 15, 0], poke: [20, 18, 0], walkf: [16, 20, 0], walkr: [16, 20, 0], walks: [16, 20, 0], walkb: [16, 20, 0], walkq: [16, 20, 0]}, CW = 480, CH = 508;   // 帧数,帧率,往返播放
+const CLIP = {idle: [32, 12, 1], walk: [16, 20, 0], sniff: [24, 15, 0], cheer: [14, 15, 0], sad: [16, 10, 1], sleep: [16, 8, 1], talk: [24, 15, 0], poke: [20, 18, 0], walkf: [16, 20, 0], walkr: [16, 20, 0], walks: [16, 20, 0], walkb: [16, 20, 0], walkq: [16, 20, 0]}, CW = 480, CH = 508, BOX = 560;   // 画布是 560 的方格：伸手、甩手的几张出图就是 560 一格，其余还是 480×508，放在正中，脚对脚
+/* 一格画到 560 的画布上。看图的宽度就知道是哪种格子 */
+const blit = (x, im, f) => im.naturalWidth > 8 * CW ? x.drawImage(im, f % 8 * BOX, (f >> 3) * BOX, BOX, BOX, 0, 0, BOX, BOX) : x.drawImage(im, f % 8 * CW, (f >> 3) * CH, CW, CH, (BOX - CW) / 2, (BOX - CH) / 2, CW, CH);   // 帧数,帧率,往返播放
 const SAY = {
   on: ['等等我，我跟你走。'], near: ['有味道，就在附近。', '快到了，我的角在发痒。', '往前一点，再往前一点。'], here: ['就是这儿！'],
   ok: ['我就知道你行。', '你动脑，我带路。', '今天的你好厉害。'], bad: ['换一个试试？', '我刚才也想选那个。'], hint: '我闻到一条线索', wake: ['我没睡。', '到了吗？'],
@@ -13,12 +15,12 @@
 const actors = new Set();
 /* 一个会动的阿蓬:按时间取帧,换动作时 140 毫秒叠化 */
 function actor(cls) {
-  const cv = h('canvas', {class: 'pt__cv ' + (cls || ''), width: CW, height: CH, 'aria-hidden': 'true'}), x = cv.getContext('2d'); let k = 'idle', t0 = performance.now(), prev = null, end = 0, key = '';
+  const cv = h('canvas', {class: 'pt__cv ' + (cls || ''), width: BOX, height: BOX, 'aria-hidden': 'true'}), x = cv.getContext('2d'); let k = 'idle', t0 = performance.now(), prev = null, end = 0, key = '';
   const frame = (k, t) => { if (o.fix != null) return o.fix; const [n, fps, pp] = CLIP[k]; let f = Math.floor(t / 1000 * fps); if (still()) return Math.min(4, n - 1); if (!pp) return f % n; const L = 2 * n - 2; f %= L; return f < n ? f : L - f; };
-  const put = (k, f, a) => { x.globalAlpha = a; x.drawImage(sheet(k), f % 8 * CW, (f >> 3) * CH, CW, CH, 0, 0, CW, CH); };
+  const put = (k, f, a) => { x.globalAlpha = a; blit(x, sheet(k), f); };
   const o = {cv, get state() { return k; }, set(n, ms) { if (n === k && !ms) return; const now = performance.now(); if (n !== k) { prev = {k, f: frame(k, now - t0), t: now}; k = n; t0 = now; } end = ms ? now + ms : 0; sheet(n); },
     draw(now) { if (!cv.isConnected) return cv._seen ? actors.delete(o) : 0; cv._seen = 1; if (end && now > end) { end = 0; o.set('idle'); } const s = ready(k) ? k : ready('idle') ? 'idle' : null; if (!s) return; const f = frame(s, now - t0), b = prev ? Math.min(1, (now - prev.t) / 140) : 1, id = s + f + '|' + b.toFixed(2); if (id === key) return; key = id;
-      x.clearRect(0, 0, CW, CH); if (prev && b < 1 && ready(prev.k)) put(prev.k, prev.f, 1 - b * b); else prev = null; put(s, f, prev ? Math.min(1, b * 1.4) : 1); x.globalAlpha = 1; }, get busy() { return end > performance.now(); }};
+      x.clearRect(0, 0, BOX, BOX); if (prev && b < 1 && ready(prev.k)) put(prev.k, prev.f, 1 - b * b); else prev = null; put(s, f, prev ? Math.min(1, b * 1.4) : 1); x.globalAlpha = 1; }, get busy() { return end > performance.now(); }};
   actors.add(o); return o;
 }
 (function loop(now) { actors.forEach(a => a.draw(now || 0)); requestAnimationFrame(loop); })();
@@ -183,5 +185,5 @@
 const _api = gameApi; gameApi = function () { const o = _api.apply(this, arguments), b = o.bad; o.bad = (...x) => { b(...x); if (W && W.gbad) W.gbad(); else if (P0) P0.badAt = 1; }; return o; };
 showRoute = function () { S.opened = true; openChapter(); };
 ['idle', 'walk'].forEach(sheet); setTimeout(() => Object.keys(CLIP).forEach(sheet), 1200);
-return {st, sheet, CFG, get p() { return P0; }, get w() { return W && W.el.isConnected ? W : null; }, actors, SAY};
+return {st, sheet, blit, CFG, get p() { return P0; }, get w() { return W && W.el.isConnected ? W : null; }, actors, SAY};
 })();
diff -ru t0/proto/run/site/play3d.js t/proto/run/site/play3d.js
--- t0/proto/run/site/play3d.js	2026-12-23 21:17:36
+++ t/proto/run/site/play3d.js	2026-12-23 21:17:36
@@ -37,7 +37,7 @@
   if (G.t < 3) { gm = new T3.Mesh(new T3.PlaneGeometry(600, 600).rotateX(-PI / 2), new T3.ShaderMaterial({uniforms: gu, transparent: true, depthWrite: false, extensions: {derivatives: true}, vertexShader: 'varying vec3 w;varying vec3 e;void main(){vec4 q=modelMatrix*vec4(position,1.);w=q.xyz;vec4 v=viewMatrix*q;e=v.xyz;gl_Position=projectionMatrix*v;}', fragmentShader: GFS})); gm.renderOrder = -10; gm.frustumCulled = false; sc.add(gm); }
   else { const n = 1500, p = new Float32Array(n * 3), c = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const z = Math.random() * 2 - 1, a = Math.random() * 2 * PI, r = 260 + Math.random() * 160, q = Math.sqrt(1 - z * z), b = .3 + Math.pow(Math.random(), 3) * .9; p.set([Math.cos(a) * q * r, z * r, Math.sin(a) * q * r], i * 3); const w = Math.random(); c.set([b * (.8 + w * .2), b * .88, b * (1.1 - w * .25)], i * 3); } const g = new T3.BufferGeometry(); g.setAttribute('position', new T3.BufferAttribute(p, 3)); g.setAttribute('color', new T3.BufferAttribute(c, 3)); stars = new T3.Points(g, new T3.PointsMaterial({map: soft(), size: 3.4, vertexColors: true, transparent: true, depthWrite: false, blending: T3.AdditiveBlending})); stars.renderOrder = -10; stars.frustumCulled = false; sc.add(stars); }
   /* 阿蓬:一张会被手指按下去、会弹回来的面 */
-  const pt = new T3.CanvasTexture(act.cv); pt.minFilter = T3.LinearMipmapLinearFilter; pt.anisotropy = 4; const PH = 508 / 330, PW = PH * 480 / 508, FT = PH * 38 / 508, pg = new T3.PlaneGeometry(PW, PH, 14, 14).translate(0, PH / 2 - FT, 0), p0 = pg.attributes.position.array.slice(), pm = new T3.Mesh(pg, new T3.MeshBasicMaterial({map: pt, transparent: true, alphaTest: .12, side: T3.DoubleSide, fog: false})); pm.renderOrder = 10; pm.frustumCulled = false;
+  const pt = new T3.CanvasTexture(act.cv); pt.minFilter = T3.LinearMipmapLinearFilter; pt.anisotropy = 4; const PH = 560 / 330, PW = PH, FT = 64 / 330, pg = new T3.PlaneGeometry(PW, PH, 14, 14).translate(0, PH / 2 - FT, 0), p0 = pg.attributes.position.array.slice(), pm = new T3.Mesh(pg, new T3.MeshBasicMaterial({map: pt, transparent: true, alphaTest: .12, side: T3.DoubleSide, fog: false})); pm.renderOrder = 10; pm.frustumCulled = false;
   const sf = {x: 0, y: .6, tx: 0, ty: 0, dx: 0, dy: 0, vx: 0, vy: 0, sh: 0, vs: 0, sq: 0, vq: 0, on: 0};
   const flesh = dt => { const n = Math.max(1, Math.ceil(dt / .016)), h = dt / n; for (let i = 0; i < n; i++) { sf.vx += ((sf.tx - sf.dx) * 260 - sf.vx * 13) * h; sf.vy += ((sf.ty - sf.dy) * 260 - sf.vy * 13) * h; sf.dx += sf.vx * h; sf.dy += sf.vy * h; sf.vs += (-sf.sh * 150 - sf.vs * 8) * h; sf.sh += sf.vs * h; sf.vq += (-sf.sq * 210 - sf.vq * 11) * h; sf.sq += sf.vq * h; } const A = pg.attributes.position.array, R2 = .1, sy = 1 + clamp(sf.sq, -.4, .35), sx = 1 - clamp(sf.sq, -.4, .35) * .7; for (let i = 0; i < A.length; i += 3) { const x = p0[i], y = p0[i + 1], w = Math.exp(-((x - sf.x) ** 2 + (y - sf.y) ** 2) / R2), hh = clamp((y + .02) / 1, 0, 1.1); A[i] = (x + sf.dx * w) * sx + sf.sh * hh * hh; A[i + 1] = (y + sf.dy * w * Math.min(1, hh * 2)) * sy; } pg.attributes.position.needsUpdate = true; };
   const blob = (o, c) => { const m = new T3.Mesh(new T3.PlaneGeometry(2, 2).rotateX(-PI / 2), new T3.MeshBasicMaterial({map: soft(), color: C(c || G.sh), transparent: true, opacity: o, depthWrite: false})); m.renderOrder = -2; sc.add(m); return m; }; const ps = blob(.55), piv = new T3.Group(); piv.add(pm); sc.add(piv);
diff -ru t0/proto/run/site/run.css t/proto/run/site/run.css
--- t0/proto/run/site/run.css	2026-12-23 21:17:36
+++ t/proto/run/site/run.css	2026-12-23 21:17:36
@@ -214,7 +214,7 @@
 .bb{position:absolute;inset:0;z-index:45;opacity:0;transition:opacity .4s;touch-action:none;outline:none;cursor:grab;user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent}.bb.on{opacity:1}.bb:active{cursor:grabbing}
 .bb__c{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
 .bb__r{position:absolute;left:0;right:0;top:128px;display:flex;justify-content:center;gap:9px;pointer-events:none}.bb__r i{width:24px;height:24px;display:block}.bb__r svg{width:24px;height:24px;display:block;fill:currentColor;stroke:currentColor;stroke-width:1.5;overflow:visible}.bb__r i.off{color:var(--ink)}.bb__r i.off svg{fill:none;opacity:.86}.bb__r.many{gap:6px}.bb__r.many :is(i,svg){width:20px;height:20px}
-.bb__p{position:absolute;right:8px;bottom:18px;width:160px;pointer-events:none}.bb__p canvas{display:block;width:160px;height:auto;transform-origin:50% 92%}.bb__p .pm__bub{position:absolute;right:34px;bottom:158px;width:max-content;max-width:300px;margin:0;font-weight:600;white-space:pre;transition:opacity .2s,transform .28s cubic-bezier(.2,.9,.3,1.2);transform-origin:80% 100%}.bb__p .pm__bub::after{left:auto;right:42px}.bb__p .pm__bub.off{opacity:0;transform:translateY(8px) scale(.94)}
+.bb__p{position:absolute;right:8px;bottom:18px;width:160px;pointer-events:none}.bb__p canvas{display:block;width:186.7px;height:auto;margin:0 -13.3px -8.2px;transform-origin:50% 88.1%}.bb__p .pm__bub{position:absolute;right:34px;bottom:158px;width:max-content;max-width:300px;margin:0;font-weight:600;white-space:pre;transition:opacity .2s,transform .28s cubic-bezier(.2,.9,.3,1.2);transform-origin:80% 100%}.bb__p .pm__bub::after{left:auto;right:42px}.bb__p .pm__bub.off{opacity:0;transform:translateY(8px) scale(.94)}
 #ph.bb-on :is(.rd,.pt,.jn,.hud2,.seals,.gauge,.lamp,.walkpill,.eggb,.fl){opacity:0!important;pointer-events:none!important;transition:opacity .35s!important}
 .tpx{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:0 0 14px}.tpx button{padding:0;border:0;border-radius:10px;overflow:hidden;aspect-ratio:4/3;opacity:.45;background:#222;cursor:pointer;outline:3px solid transparent;outline-offset:-3px}.tpx img{width:100%;height:100%;object-fit:cover;display:block}.tpx .on,.tpx .yes{opacity:1}.tpx .on{outline-color:#fff}.tpx .yes{outline-color:#34c759}
 .rn span:empty{display:none}
diff -ru t0/proto/run/site/run.js t/proto/run/site/run.js
--- t0/proto/run/site/run.js	2026-12-23 21:17:32
+++ t/proto/run/site/run.js	2026-12-23 21:17:36
@@ -419,7 +419,7 @@
   const DYE_FS = `precision highp float;varying vec2 u;varying vec3 w;uniform sampler2D pet;uniform vec3 p1,p2,c1,c2,rt,nm;uniform float k1,k2,amb;
   float lu(vec2 q){vec4 t=texture2D(pet,q);return dot(t.rgb,vec3(.3,.59,.11))*t.a;}
   vec3 lamp(vec3 P,vec3 c,float k,vec3 n,vec3 tx,float l,float ed,float R){vec3 v=P-w,d=vec3(dot(v,rt),v.y,dot(v,nm));float r=length(d);d/=max(r,.01);float wr=clamp((dot(n,d)+.18)/1.18,0.,1.);float at=1./(1.+pow(r/R,3.4))*exp(-max(0.,w.y-P.y-1.2)/HH);float side=max(0.,dot(normalize(n.xy+1e-4),normalize(d.xy+1e-4)))*ed;return c*k*at*(wr*wr*(tx*.95+vec3(l)*.75+.05)+side*(.45+l)*1.1);}
-  void main(){vec4 t=texture2D(pet,u);if(t.a<.12)discard;vec2 e=vec2(.0052,.0050),b=vec2(.045,.043);float l=lu(u);
+  void main(){vec4 t=texture2D(pet,u);if(t.a<.12)discard;vec2 e=vec2(.00446,.00454),b=vec2(.0386,.0390);float l=lu(u);
     vec2 g=vec2(lu(u+vec2(e.x,0.))-lu(u-vec2(e.x,0.)),lu(u+vec2(0.,e.y))-lu(u-vec2(0.,e.y)));vec2 a=vec2(texture2D(pet,u+vec2(b.x,0.)).a-texture2D(pet,u-vec2(b.x,0.)).a,texture2D(pet,u+vec2(0.,b.y)).a-texture2D(pet,u-vec2(0.,b.y)).a);
     vec3 n=normalize(vec3(-a*1.05-g*2.6,.62));float ed=clamp(length(a),0.,1.);vec3 o=lamp(p1,c1,k1,n,t.rgb,l,ed,RR1)+lamp(p2,c2,k2,n,t.rgb,l,ed,RR2);o*=.45+1.*smoothstep(.05,.6,l);o=.78*(1.-exp(-o*.95));gl_FragColor=vec4(o*t.a,amb*(1.-clamp(max(o.r,max(o.g,o.b))*1.6,0.,1.))*t.a);}`;
   function dye(X, mine, hers) {
@@ -521,7 +521,7 @@
     gl_FragColor=vec4(c*glo*mix(1.,.62,step(.5,float(look))*step(float(look),2.5)),clamp(dk+(look==1||look==2?.0:0.),0.,1.));}`;
   /* 阿蓬：从你那颗的方向被照亮，暗的时候跟着暗 */
   const PET_FS = `precision highp float;varying vec2 u;uniform sampler2D pet;uniform vec2 dir;uniform float on,hers;${UNI}
-  void main(){float a=texture2D(pet,u).a;if(a<.12)discard;vec3 c=texture2D(pet,u).rgb;float g=clamp(.55+dot(u-.5,dir)*.9,0.,1.25),e=a-texture2D(pet,u+dir*.022).a,h=clamp(1.1-length(u-vec2(.5+dir.x*.42,.08))*1.5,0.,1.);
+  void main(){float a=texture2D(pet,u).a;if(a<.12)discard;vec3 c=texture2D(pet,u).rgb;vec2 q=(u*560.-vec2(40.,26.))/vec2(480.,508.);float g=clamp(.55+dot(q-.5,dir)*.9,0.,1.25),e=a-texture2D(pet,u+dir*vec2(.01886,.01996)).a,h=clamp(1.1-length(q-vec2(.5+dir.x*.42,.08))*1.5,0.,1.);
     float k=clamp(on*g+hers*h,0.,1.);gl_FragColor=vec4((c*(cA*on*g*.5+cB*hers*h*.5)+mix(cA,cF,.4)*max(e,0.)*on*.75)*a,dim*(1.-k)*a);}`;
   /* 一格一格 */
   const STEP_VS = 'attribute vec3 c;attribute vec2 k;attribute float i;uniform float sz,fl,pxk,tot,ember,need;varying vec2 u;varying float n;uniform float yaw;void main(){u=k;n=i;vec4 q;float sz0=sz*(1.+.22*ember*step(tot,i+.5));if(fl>.5||i>need-.5){vec4 e=viewMatrix*vec4(c,1.);e.xy+=k*sz0*(-e.z)*pxk;q=e;}else{float D=distance(c.xz,cameraPosition.xz),s=sz0*D*pxk;vec2 r=vec2(cos(yaw),sin(yaw)),f=vec2(sin(yaw),-cos(yaw));vec2 o=r*k.x*s+f*k.y*s*1.55;q=viewMatrix*vec4(c.x+o.x,c.y,c.z+o.y,1.);}gl_Position=projectionMatrix*q;}';
@@ -551,7 +551,7 @@
     const pet = sc.children.map(q => q.children && q.children.find(m => m.material && m.material.map && m.material.map.image === X.act.cv)).find(Boolean), pt = pet && pet.material.map;
     const FULL = z => 'varying vec2 v;void main(){v=position.xy;gl_Position=vec4(position.xy,' + z + ',1.);}', quad = () => new T.PlaneGeometry(2, 2), scr = {S: {value: new T.Vector2(390, 844)}, D: {value: new T.Vector2()}, beams: {value: 0}, spin: {value: 0}, r: {value: 60}, core: {value: 0}, veil: {value: 0}, rim: {value: 1}};
     const sky = mesh(quad(), new T.ShaderMaterial({uniforms: {...U, ...scr}, vertexShader: FULL('.99999'), fragmentShader: SKY_FS, ...mix}), X.G.t === 3 ? -9 : -11); sc.add(sky);
-    const Gu = {...U, P: {value: v3()}, pn: {value: new T.Vector2(0, 1)}, psz: {value: new T.Vector2(1, 1)}, pft: {value: 38 / 508}, hL: {value: 3}, rb: {value: 1.4}, pf: {value: 1}, pet: {value: pt}};
+    const Gu = {...U, P: {value: v3()}, pn: {value: new T.Vector2(0, 1)}, psz: {value: new T.Vector2(1, 1)}, pft: {value: 64 / 560}, hL: {value: 3}, rb: {value: 1.4}, pf: {value: 1}, pet: {value: pt}};
     if (X.G.t < 3) { const g = mesh(new T.PlaneGeometry(600, 600).rotateX(-Math.PI / 2), new T.ShaderMaterial({uniforms: Gu, vertexShader: 'varying vec3 w;void main(){vec4 q=modelMatrix*vec4(position,1.);w=q.xyz;gl_Position=projectionMatrix*viewMatrix*q;}', fragmentShader: GROUND_FS, ...mix}), -3); g.position.y = .04; sc.add(g); S0(g); }
     function S0(g) { all.ground = g; }
     const Pu = {...U, pet: {value: pt}, dir: {value: new T.Vector2(.7, -.6)}, on: {value: 0}, hers: {value: 0}}, po = pet && mesh(pet.geometry, new T.ShaderMaterial({uniforms: Pu, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: PET_FS, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8, ...mix}), 10.4); if (po) pet.add(po);
@@ -730,12 +730,12 @@
    DICE.open({need, say, bonus:[{k:'hp'|'pic'|'side', src, n}], from:矩形, first:是不是开局, end:是不是结尾}) → Promise<{n,total,ok,re}>
    外面靠这些：DICE.cur.st（in / wait / roll / sum / show / ask / done）、DICE.cur.cast()、DICE.force。 */
 const DICE = (() => {
-  const CLIP = {idle: [32, 12, 1], walk: [16, 20, 0], sniff: [24, 15, 0], cheer: [14, 15, 0], sad: [16, 10, 1], sleep: [16, 8, 1], talk: [24, 15, 0], poke: [20, 18, 0], walkf: [16, 20, 0], walkr: [16, 20, 0], walks: [16, 20, 0], walkb: [16, 20, 0], walkq: [16, 20, 0]}, CW = 480, CH = 508;
+  const CLIP = {idle: [32, 12, 1], walk: [16, 20, 0], sniff: [24, 15, 0], cheer: [14, 15, 0], sad: [16, 10, 1], sleep: [16, 8, 1], talk: [24, 15, 0], poke: [20, 18, 0], walkf: [16, 20, 0], walkr: [16, 20, 0], walks: [16, 20, 0], walkb: [16, 20, 0], walkq: [16, 20, 0]}, BOX = 560;
   /* 和宠物模式同一套帧，同一条时间线（PET.actors 负责画） */
   function actor() {
-    const cv = h('canvas', {width: CW, height: CH}), x = cv.getContext('2d'); let k = 'idle', t0 = performance.now(), end = 0, key = '';
+    const cv = h('canvas', {width: BOX, height: BOX}), x = cv.getContext('2d'); let k = 'idle', t0 = performance.now(), end = 0, key = '';
     const o = {cv, get state() { return k; }, set(n, ms) { if (n === k && !ms) return; const now = performance.now(); if (n !== k) { k = n; t0 = now; } end = ms ? now + ms : 0; PET.sheet(n); }, get busy() { return end > performance.now(); },
-      draw(now) { if (end && now > end) { end = 0; o.set('idle'); } const im = PET.sheet(k), s = im.complete && im.naturalWidth ? k : 'idle', q = PET.sheet(s); if (!q.complete || !q.naturalWidth) return; const [n, fps, pp] = CLIP[s]; let f = o.fix != null ? o.fix : Math.floor(Math.max(0, now - t0) / 1000 * fps); if (o.fix == null) { if (still()) f = Math.min(4, n - 1); else if (pp) { const L = 2 * n - 2; f %= L; if (f >= n) f = L - f; } else f %= n; } const id = s + f; if (id === key) return; key = id; x.clearRect(0, 0, CW, CH); x.drawImage(q, f % 8 * CW, (f >> 3) * CH, CW, CH, 0, 0, CW, CH); }};
+      draw(now) { if (end && now > end) { end = 0; o.set('idle'); } const im = PET.sheet(k), s = im.complete && im.naturalWidth ? k : 'idle', q = PET.sheet(s); if (!q.complete || !q.naturalWidth) return; const [n, fps, pp] = CLIP[s]; let f = o.fix != null ? o.fix : Math.floor(Math.max(0, now - t0) / 1000 * fps); if (o.fix == null) { if (still()) f = Math.min(4, n - 1); else if (pp) { const L = 2 * n - 2; f %= L; if (f >= n) f = L - f; } else f %= n; } const id = s + f; if (id === key) return; key = id; x.clearRect(0, 0, BOX, BOX); PET.blit(x, q, f); }};
     PET.actors.add(o); return o;
   }
   const still = () => ph().classList.contains('reduced') || matchMedia('(prefers-reduced-motion: reduce)').matches, now = () => performance.now(), look = () => ph().dataset.look || 'stardust';
@@ -1395,7 +1395,7 @@
     const u = {k: {value: KIND[L] == null ? 1 : KIND[L]}, t: {value: 0}, pool: {value: K.b ? .22 : L === 'survival' ? .22 : L === 'cyber' ? .22 : .27}, da: {value: 0}, dc: v3(K.low), wet: f('wet'), rain: f('rain'), snow: f('snow'), sun: f('sun'), neon: f('neon'), light: {value: K.b ? 1 : 0}, rise: {value: 1}, lit: v3(lit), ink: v3(L === 'survival' && K.b ? [255, 255, 255] : ink), ac: v3(rgb(css('--acc'))), ac2: v3(rgb(css('--acc2'))), p1: {value: new T3.Vector2(0, -29)}, p2: {value: new T3.Vector2(-6, -54)}, o: {value: new T3.Vector2(0, -15)}, rp: {value: [0, 1, 2, 3].map(() => new T3.Vector4(0, 0, -1, 0))}, tx: {value: L === 'paper' ? paperTex() : null}, hasTx: {value: L === 'paper' ? 1 : 0}, vf: {value: L === 'paper' && (PAPER[pal()] || {}).ruled ? 0 : .6}};
     g.material.dispose(); g.material = new T3.ShaderMaterial({uniforms: u, transparent: true, depthWrite: false, extensions: {derivatives: true}, vertexShader: VSH, fragmentShader: FSH});
     /* 湿地上有阿蓬的倒影 */
-    let pm = null, ref = null; if (m.wet > .3) { sc.traverse(o => { if (o.isMesh && o.material.map && o.material.map.image === act.cv) pm = o; }); if (pm) { const mt = new T3.ShaderMaterial({uniforms: {m: {value: pm.material.map}, a: {value: .34 * m.wet}, t: u.t}, transparent: true, depthTest: false, depthWrite: false, side: T3.DoubleSide, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 v;uniform sampler2D m;uniform float a,t;void main(){float h=clamp(v.y,0.,1.);vec4 c=texture2D(m,v+vec2(sin(v.y*46.+t*1.7)*.012*h,0.),h*2.);gl_FragColor=vec4(c.rgb,c.a*a*pow(1.-h,1.5)*smoothstep(0.,.05,v.x)*smoothstep(1.,.95,v.x));}'}); ref = new T3.Mesh(pm.geometry, mt); ref.renderOrder = -6; ref.frustumCulled = false; pm.parent.add(ref); } }
+    let pm = null, ref = null; if (m.wet > .3) { sc.traverse(o => { if (o.isMesh && o.material.map && o.material.map.image === act.cv) pm = o; }); if (pm) { const mt = new T3.ShaderMaterial({uniforms: {m: {value: pm.material.map}, a: {value: .34 * m.wet}, t: u.t}, transparent: true, depthTest: false, depthWrite: false, side: T3.DoubleSide, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 v;uniform sampler2D m;uniform float a,t;void main(){vec2 q=(v*560.-vec2(40.,26.))/vec2(480.,508.);if(q.y<0.)discard;float h=min(q.y,1.);vec4 c=texture2D(m,v+vec2(sin(q.y*46.+t*1.7)*.01029*h,0.),h*2.);gl_FragColor=vec4(c.rgb,c.a*a*pow(1.-h,1.5)*smoothstep(0.,.05,v.x)*smoothstep(1.,.95,v.x));}'}); ref = new T3.Mesh(pm.geometry, mt); ref.renderOrder = -6; ref.frustumCulled = false; pm.parent.add(ref); } }
     const st = G3 = {u, host, K, ripple(x, z, v) { const s = u.rp.value; st.i = ((st.i || 0) + 1) % 4; s[st.i].set(x, z, 0, v); }}; let last = 0, py = 9, dn = 0, x0 = null, da = 0, seen = 0;
     g.onBeforeRender = (R, s, cam) => { const n = performance.now(), dt = Math.min(.05, (n - (last || n)) / 1000); last = n; if (on) calm(W); u.t.value = n / 1000 % 900; const e = 1 - Math.exp(-dt * 6), toy = X && X.toy; if (!x0) { x0 = 1; u.o.value.set(cam.position.x, cam.position.z - 9.7); }
       u.da.value += ((toy && toy.m && !toy.m.visible ? 0 : da) - u.da.value) * e; if (toy && toy.m && !seen && DICE.cur && DICE.cur.st === 'wait') { seen = 1; const m = toy.m, old = m.onAfterRender; let n0 = 0; m.onAfterRender = function (R, s, cam) { old && old.apply(this, arguments); if (++n0 < 12) return; m.onAfterRender = old; const d = look1(R, m, cam); if (d == null) return; const w = under(K, lit, u.pool.value, d); st.die = [d, w.a]; if (w.a) { u.dc.value.set(...w.c.map(v => v / 255)); da = w.a; } }; }
diff -ru t0/proto/run/src/dice.js t/proto/run/src/dice.js
--- t0/proto/run/src/dice.js	2026-12-23 21:17:36
+++ t/proto/run/src/dice.js	2026-12-23 21:17:36
@@ -19,12 +19,12 @@
    DICE.open({need, say, bonus:[{k:'hp'|'pic'|'side', src, n}], from:矩形, first:是不是开局, end:是不是结尾}) → Promise<{n,total,ok,re}>
    外面靠这些：DICE.cur.st（in / wait / roll / sum / show / ask / done）、DICE.cur.cast()、DICE.force。 */
 const DICE = (() => {
-  const CLIP = {idle: [32, 12, 1], walk: [16, 20, 0], sniff: [24, 15, 0], cheer: [14, 15, 0], sad: [16, 10, 1], sleep: [16, 8, 1], talk: [24, 15, 0], poke: [20, 18, 0], walkf: [16, 20, 0], walkr: [16, 20, 0], walks: [16, 20, 0], walkb: [16, 20, 0], walkq: [16, 20, 0]}, CW = 480, CH = 508;
+  const CLIP = {idle: [32, 12, 1], walk: [16, 20, 0], sniff: [24, 15, 0], cheer: [14, 15, 0], sad: [16, 10, 1], sleep: [16, 8, 1], talk: [24, 15, 0], poke: [20, 18, 0], walkf: [16, 20, 0], walkr: [16, 20, 0], walks: [16, 20, 0], walkb: [16, 20, 0], walkq: [16, 20, 0]}, BOX = 560;
   /* 和宠物模式同一套帧，同一条时间线（PET.actors 负责画） */
   function actor() {
-    const cv = h('canvas', {width: CW, height: CH}), x = cv.getContext('2d'); let k = 'idle', t0 = performance.now(), end = 0, key = '';
+    const cv = h('canvas', {width: BOX, height: BOX}), x = cv.getContext('2d'); let k = 'idle', t0 = performance.now(), end = 0, key = '';
     const o = {cv, get state() { return k; }, set(n, ms) { if (n === k && !ms) return; const now = performance.now(); if (n !== k) { k = n; t0 = now; } end = ms ? now + ms : 0; PET.sheet(n); }, get busy() { return end > performance.now(); },
-      draw(now) { if (end && now > end) { end = 0; o.set('idle'); } const im = PET.sheet(k), s = im.complete && im.naturalWidth ? k : 'idle', q = PET.sheet(s); if (!q.complete || !q.naturalWidth) return; const [n, fps, pp] = CLIP[s]; let f = o.fix != null ? o.fix : Math.floor(Math.max(0, now - t0) / 1000 * fps); if (o.fix == null) { if (still()) f = Math.min(4, n - 1); else if (pp) { const L = 2 * n - 2; f %= L; if (f >= n) f = L - f; } else f %= n; } const id = s + f; if (id === key) return; key = id; x.clearRect(0, 0, CW, CH); x.drawImage(q, f % 8 * CW, (f >> 3) * CH, CW, CH, 0, 0, CW, CH); }};
+      draw(now) { if (end && now > end) { end = 0; o.set('idle'); } const im = PET.sheet(k), s = im.complete && im.naturalWidth ? k : 'idle', q = PET.sheet(s); if (!q.complete || !q.naturalWidth) return; const [n, fps, pp] = CLIP[s]; let f = o.fix != null ? o.fix : Math.floor(Math.max(0, now - t0) / 1000 * fps); if (o.fix == null) { if (still()) f = Math.min(4, n - 1); else if (pp) { const L = 2 * n - 2; f %= L; if (f >= n) f = L - f; } else f %= n; } const id = s + f; if (id === key) return; key = id; x.clearRect(0, 0, BOX, BOX); PET.blit(x, q, f); }};
     PET.actors.add(o); return o;
   }
   const still = () => ph().classList.contains('reduced') || matchMedia('(prefers-reduced-motion: reduce)').matches, now = () => performance.now(), look = () => ph().dataset.look || 'stardust';
diff -ru t0/proto/run/src/die.js t/proto/run/src/die.js
--- t0/proto/run/src/die.js	2026-12-23 21:17:36
+++ t/proto/run/src/die.js	2026-12-23 21:17:36
@@ -275,7 +275,7 @@
   const DYE_FS = `precision highp float;varying vec2 u;varying vec3 w;uniform sampler2D pet;uniform vec3 p1,p2,c1,c2,rt,nm;uniform float k1,k2,amb;
   float lu(vec2 q){vec4 t=texture2D(pet,q);return dot(t.rgb,vec3(.3,.59,.11))*t.a;}
   vec3 lamp(vec3 P,vec3 c,float k,vec3 n,vec3 tx,float l,float ed,float R){vec3 v=P-w,d=vec3(dot(v,rt),v.y,dot(v,nm));float r=length(d);d/=max(r,.01);float wr=clamp((dot(n,d)+.18)/1.18,0.,1.);float at=1./(1.+pow(r/R,3.4))*exp(-max(0.,w.y-P.y-1.2)/HH);float side=max(0.,dot(normalize(n.xy+1e-4),normalize(d.xy+1e-4)))*ed;return c*k*at*(wr*wr*(tx*.95+vec3(l)*.75+.05)+side*(.45+l)*1.1);}
-  void main(){vec4 t=texture2D(pet,u);if(t.a<.12)discard;vec2 e=vec2(.0052,.0050),b=vec2(.045,.043);float l=lu(u);
+  void main(){vec4 t=texture2D(pet,u);if(t.a<.12)discard;vec2 e=vec2(.00446,.00454),b=vec2(.0386,.0390);float l=lu(u);
     vec2 g=vec2(lu(u+vec2(e.x,0.))-lu(u-vec2(e.x,0.)),lu(u+vec2(0.,e.y))-lu(u-vec2(0.,e.y)));vec2 a=vec2(texture2D(pet,u+vec2(b.x,0.)).a-texture2D(pet,u-vec2(b.x,0.)).a,texture2D(pet,u+vec2(0.,b.y)).a-texture2D(pet,u-vec2(0.,b.y)).a);
     vec3 n=normalize(vec3(-a*1.05-g*2.6,.62));float ed=clamp(length(a),0.,1.);vec3 o=lamp(p1,c1,k1,n,t.rgb,l,ed,RR1)+lamp(p2,c2,k2,n,t.rgb,l,ed,RR2);o*=.45+1.*smoothstep(.05,.6,l);o=.78*(1.-exp(-o*.95));gl_FragColor=vec4(o*t.a,amb*(1.-clamp(max(o.r,max(o.g,o.b))*1.6,0.,1.))*t.a);}`;
   function dye(X, mine, hers) {
diff -ru t0/proto/run/src/run.css t/proto/run/src/run.css
--- t0/proto/run/src/run.css	2026-12-23 21:17:36
+++ t/proto/run/src/run.css	2026-12-23 21:17:36
@@ -60,7 +60,7 @@
 .bb{position:absolute;inset:0;z-index:45;opacity:0;transition:opacity .4s;touch-action:none;outline:none;cursor:grab;user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent}.bb.on{opacity:1}.bb:active{cursor:grabbing}
 .bb__c{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
 .bb__r{position:absolute;left:0;right:0;top:128px;display:flex;justify-content:center;gap:9px;pointer-events:none}.bb__r i{width:24px;height:24px;display:block}.bb__r svg{width:24px;height:24px;display:block;fill:currentColor;stroke:currentColor;stroke-width:1.5;overflow:visible}.bb__r i.off{color:var(--ink)}.bb__r i.off svg{fill:none;opacity:.86}.bb__r.many{gap:6px}.bb__r.many :is(i,svg){width:20px;height:20px}
-.bb__p{position:absolute;right:8px;bottom:18px;width:160px;pointer-events:none}.bb__p canvas{display:block;width:160px;height:auto;transform-origin:50% 92%}.bb__p .pm__bub{position:absolute;right:34px;bottom:158px;width:max-content;max-width:300px;margin:0;font-weight:600;white-space:pre;transition:opacity .2s,transform .28s cubic-bezier(.2,.9,.3,1.2);transform-origin:80% 100%}.bb__p .pm__bub::after{left:auto;right:42px}.bb__p .pm__bub.off{opacity:0;transform:translateY(8px) scale(.94)}
+.bb__p{position:absolute;right:8px;bottom:18px;width:160px;pointer-events:none}.bb__p canvas{display:block;width:186.7px;height:auto;margin:0 -13.3px -8.2px;transform-origin:50% 88.1%}.bb__p .pm__bub{position:absolute;right:34px;bottom:158px;width:max-content;max-width:300px;margin:0;font-weight:600;white-space:pre;transition:opacity .2s,transform .28s cubic-bezier(.2,.9,.3,1.2);transform-origin:80% 100%}.bb__p .pm__bub::after{left:auto;right:42px}.bb__p .pm__bub.off{opacity:0;transform:translateY(8px) scale(.94)}
 #ph.bb-on :is(.rd,.pt,.jn,.hud2,.seals,.gauge,.lamp,.walkpill,.eggb,.fl){opacity:0!important;pointer-events:none!important;transition:opacity .35s!important}
 .tpx{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:0 0 14px}.tpx button{padding:0;border:0;border-radius:10px;overflow:hidden;aspect-ratio:4/3;opacity:.45;background:#222;cursor:pointer;outline:3px solid transparent;outline-offset:-3px}.tpx img{width:100%;height:100%;object-fit:cover;display:block}.tpx .on,.tpx .yes{opacity:1}.tpx .on{outline-color:#fff}.tpx .yes{outline-color:#34c759}
 .rn span:empty{display:none}
diff -ru t0/proto/run/src/stage.js t/proto/run/src/stage.js
--- t0/proto/run/src/stage.js	2026-12-23 21:17:36
+++ t/proto/run/src/stage.js	2026-12-23 21:17:36
@@ -77,7 +77,7 @@
     const u = {k: {value: KIND[L] == null ? 1 : KIND[L]}, t: {value: 0}, pool: {value: K.b ? .22 : L === 'survival' ? .22 : L === 'cyber' ? .22 : .27}, da: {value: 0}, dc: v3(K.low), wet: f('wet'), rain: f('rain'), snow: f('snow'), sun: f('sun'), neon: f('neon'), light: {value: K.b ? 1 : 0}, rise: {value: 1}, lit: v3(lit), ink: v3(L === 'survival' && K.b ? [255, 255, 255] : ink), ac: v3(rgb(css('--acc'))), ac2: v3(rgb(css('--acc2'))), p1: {value: new T3.Vector2(0, -29)}, p2: {value: new T3.Vector2(-6, -54)}, o: {value: new T3.Vector2(0, -15)}, rp: {value: [0, 1, 2, 3].map(() => new T3.Vector4(0, 0, -1, 0))}, tx: {value: L === 'paper' ? paperTex() : null}, hasTx: {value: L === 'paper' ? 1 : 0}, vf: {value: L === 'paper' && (PAPER[pal()] || {}).ruled ? 0 : .6}};
     g.material.dispose(); g.material = new T3.ShaderMaterial({uniforms: u, transparent: true, depthWrite: false, extensions: {derivatives: true}, vertexShader: VSH, fragmentShader: FSH});
     /* 湿地上有阿蓬的倒影 */
-    let pm = null, ref = null; if (m.wet > .3) { sc.traverse(o => { if (o.isMesh && o.material.map && o.material.map.image === act.cv) pm = o; }); if (pm) { const mt = new T3.ShaderMaterial({uniforms: {m: {value: pm.material.map}, a: {value: .34 * m.wet}, t: u.t}, transparent: true, depthTest: false, depthWrite: false, side: T3.DoubleSide, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 v;uniform sampler2D m;uniform float a,t;void main(){float h=clamp(v.y,0.,1.);vec4 c=texture2D(m,v+vec2(sin(v.y*46.+t*1.7)*.012*h,0.),h*2.);gl_FragColor=vec4(c.rgb,c.a*a*pow(1.-h,1.5)*smoothstep(0.,.05,v.x)*smoothstep(1.,.95,v.x));}'}); ref = new T3.Mesh(pm.geometry, mt); ref.renderOrder = -6; ref.frustumCulled = false; pm.parent.add(ref); } }
+    let pm = null, ref = null; if (m.wet > .3) { sc.traverse(o => { if (o.isMesh && o.material.map && o.material.map.image === act.cv) pm = o; }); if (pm) { const mt = new T3.ShaderMaterial({uniforms: {m: {value: pm.material.map}, a: {value: .34 * m.wet}, t: u.t}, transparent: true, depthTest: false, depthWrite: false, side: T3.DoubleSide, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 v;uniform sampler2D m;uniform float a,t;void main(){vec2 q=(v*560.-vec2(40.,26.))/vec2(480.,508.);if(q.y<0.)discard;float h=min(q.y,1.);vec4 c=texture2D(m,v+vec2(sin(q.y*46.+t*1.7)*.01029*h,0.),h*2.);gl_FragColor=vec4(c.rgb,c.a*a*pow(1.-h,1.5)*smoothstep(0.,.05,v.x)*smoothstep(1.,.95,v.x));}'}); ref = new T3.Mesh(pm.geometry, mt); ref.renderOrder = -6; ref.frustumCulled = false; pm.parent.add(ref); } }
     const st = G3 = {u, host, K, ripple(x, z, v) { const s = u.rp.value; st.i = ((st.i || 0) + 1) % 4; s[st.i].set(x, z, 0, v); }}; let last = 0, py = 9, dn = 0, x0 = null, da = 0, seen = 0;
     g.onBeforeRender = (R, s, cam) => { const n = performance.now(), dt = Math.min(.05, (n - (last || n)) / 1000); last = n; if (on) calm(W); u.t.value = n / 1000 % 900; const e = 1 - Math.exp(-dt * 6), toy = X && X.toy; if (!x0) { x0 = 1; u.o.value.set(cam.position.x, cam.position.z - 9.7); }
       u.da.value += ((toy && toy.m && !toy.m.visible ? 0 : da) - u.da.value) * e; if (toy && toy.m && !seen && DICE.cur && DICE.cur.st === 'wait') { seen = 1; const m = toy.m, old = m.onAfterRender; let n0 = 0; m.onAfterRender = function (R, s, cam) { old && old.apply(this, arguments); if (++n0 < 12) return; m.onAfterRender = old; const d = look1(R, m, cam); if (d == null) return; const w = under(K, lit, u.pool.value, d); st.die = [d, w.a]; if (w.a) { u.dc.value.set(...w.c.map(v => v / 255)); da = w.a; } }; }
diff -ru t0/proto/run/src/win.js t/proto/run/src/win.js
--- t0/proto/run/src/win.js	2026-12-23 21:17:36
+++ t/proto/run/src/win.js	2026-12-23 21:17:36
@@ -87,7 +87,7 @@
     gl_FragColor=vec4(c*glo*mix(1.,.62,step(.5,float(look))*step(float(look),2.5)),clamp(dk+(look==1||look==2?.0:0.),0.,1.));}`;
   /* 阿蓬：从你那颗的方向被照亮，暗的时候跟着暗 */
   const PET_FS = `precision highp float;varying vec2 u;uniform sampler2D pet;uniform vec2 dir;uniform float on,hers;${UNI}
-  void main(){float a=texture2D(pet,u).a;if(a<.12)discard;vec3 c=texture2D(pet,u).rgb;float g=clamp(.55+dot(u-.5,dir)*.9,0.,1.25),e=a-texture2D(pet,u+dir*.022).a,h=clamp(1.1-length(u-vec2(.5+dir.x*.42,.08))*1.5,0.,1.);
+  void main(){float a=texture2D(pet,u).a;if(a<.12)discard;vec3 c=texture2D(pet,u).rgb;vec2 q=(u*560.-vec2(40.,26.))/vec2(480.,508.);float g=clamp(.55+dot(q-.5,dir)*.9,0.,1.25),e=a-texture2D(pet,u+dir*vec2(.01886,.01996)).a,h=clamp(1.1-length(q-vec2(.5+dir.x*.42,.08))*1.5,0.,1.);
     float k=clamp(on*g+hers*h,0.,1.);gl_FragColor=vec4((c*(cA*on*g*.5+cB*hers*h*.5)+mix(cA,cF,.4)*max(e,0.)*on*.75)*a,dim*(1.-k)*a);}`;
   /* 一格一格 */
   const STEP_VS = 'attribute vec3 c;attribute vec2 k;attribute float i;uniform float sz,fl,pxk,tot,ember,need;varying vec2 u;varying float n;uniform float yaw;void main(){u=k;n=i;vec4 q;float sz0=sz*(1.+.22*ember*step(tot,i+.5));if(fl>.5||i>need-.5){vec4 e=viewMatrix*vec4(c,1.);e.xy+=k*sz0*(-e.z)*pxk;q=e;}else{float D=distance(c.xz,cameraPosition.xz),s=sz0*D*pxk;vec2 r=vec2(cos(yaw),sin(yaw)),f=vec2(sin(yaw),-cos(yaw));vec2 o=r*k.x*s+f*k.y*s*1.55;q=viewMatrix*vec4(c.x+o.x,c.y,c.z+o.y,1.);}gl_Position=projectionMatrix*q;}';
@@ -117,7 +117,7 @@
     const pet = sc.children.map(q => q.children && q.children.find(m => m.material && m.material.map && m.material.map.image === X.act.cv)).find(Boolean), pt = pet && pet.material.map;
     const FULL = z => 'varying vec2 v;void main(){v=position.xy;gl_Position=vec4(position.xy,' + z + ',1.);}', quad = () => new T.PlaneGeometry(2, 2), scr = {S: {value: new T.Vector2(390, 844)}, D: {value: new T.Vector2()}, beams: {value: 0}, spin: {value: 0}, r: {value: 60}, core: {value: 0}, veil: {value: 0}, rim: {value: 1}};
     const sky = mesh(quad(), new T.ShaderMaterial({uniforms: {...U, ...scr}, vertexShader: FULL('.99999'), fragmentShader: SKY_FS, ...mix}), X.G.t === 3 ? -9 : -11); sc.add(sky);
-    const Gu = {...U, P: {value: v3()}, pn: {value: new T.Vector2(0, 1)}, psz: {value: new T.Vector2(1, 1)}, pft: {value: 38 / 508}, hL: {value: 3}, rb: {value: 1.4}, pf: {value: 1}, pet: {value: pt}};
+    const Gu = {...U, P: {value: v3()}, pn: {value: new T.Vector2(0, 1)}, psz: {value: new T.Vector2(1, 1)}, pft: {value: 64 / 560}, hL: {value: 3}, rb: {value: 1.4}, pf: {value: 1}, pet: {value: pt}};
     if (X.G.t < 3) { const g = mesh(new T.PlaneGeometry(600, 600).rotateX(-Math.PI / 2), new T.ShaderMaterial({uniforms: Gu, vertexShader: 'varying vec3 w;void main(){vec4 q=modelMatrix*vec4(position,1.);w=q.xyz;gl_Position=projectionMatrix*viewMatrix*q;}', fragmentShader: GROUND_FS, ...mix}), -3); g.position.y = .04; sc.add(g); S0(g); }
     function S0(g) { all.ground = g; }
     const Pu = {...U, pet: {value: pt}, dir: {value: new T.Vector2(.7, -.6)}, on: {value: 0}, hers: {value: 0}}, po = pet && mesh(pet.geometry, new T.ShaderMaterial({uniforms: Pu, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: PET_FS, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8, ...mix}), 10.4); if (po) pet.add(po);
