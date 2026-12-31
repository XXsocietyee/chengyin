/* 一屏只有一块掷骰画布，骰子、光路、输赢都是它上面的 layer。原生 WebGL1，不带三维库。
   layer = {z, step(dt 秒, t 秒), draw(gl, view), free()}，z 小的先画。
   没有 WebGL 时 gl 是 null：什么都不画，但每一步照样走完，不会把人卡住。 */
const {createView} = require('./view');
const {skin} = require('./skin');
const {fitScale, freeCanvas, loseContext, pace} = require('../../../core/canvas.js'), {link, smooth} = require('../../../core/gl.js');

function createScene({canvas, W, H, initialHeight = H, dpr, look, pal, reduced, clock, canvas2d, onLost}) {
  let tall = H;   // 画布盖住屏幕最下面多高的一段
  const view = createView(W, H), layers = [], owned = new Set(), progs = new Map(), shared = new Map();
  let hid = false, inked = 0;   // 上面盖着：只走不画
  let gl = null, pad = null, raf = null, last = 0, t = 0, dead = false, lost = false, napping = false;
  const surface = canvas && require('../../q-kit/board.js').surfaces.get(canvas);
  try { gl = surface?.gl || canvas && canvas.getContext('webgl', {alpha: true, antialias: true, depth: true, premultipliedAlpha: true, preserveDrawingBuffer: !!surface}) || null; } catch (e) { gl = null; }
  if (surface) { surface.gl = gl; surface.dice = true; }
  const deriv = !!(gl && gl.getExtension('OES_standard_derivatives'));
  const speed = pace(() => { if (gl) S.crop(tall); });   // 跟不上就降一档，下一笔马上补满
  const own = o => { owned.add(o); const f = o.free; o.free = () => { if (owned.delete(o)) f(); }; return o; };

  const S = {
    gl, view, look, pal, reduced: !!reduced, clock, skin: skin(look, pal), deriv, dpr: 1,
    get t() { return t; }, get size() { return {layers: layers.length, owned: owned.size}; },

    resize(w, h, d) {
      view.size(w, h); S.crop(h, d);
    },
    /* 只盖最下面 h 高的一段：镜头还照整屏算，画布外面的那截不画，所以位置不变，倍数能更高 */
    crop(h, d) {
      if (dead) return;
      tall = h; S.dpr = fitScale(view.W, h, d || dpr);
      if (!canvas || napping) return;
      // 两个维度分开赋值都会重建缓冲区。先缩短，避免短画布的高倍宽度配上整屏高度。
      const w = Math.floor(view.W * S.dpr), height = Math.floor(h * S.dpr);
      if (canvas.height > height) canvas.height = height;
      if (canvas.width !== w) canvas.width = w;
      if (canvas.height !== height) canvas.height = height;
    },
    add(l) { if (!layers.includes(l)) { layers.push(l); layers.sort((a, b) => (a.z || 0) - (b.z || 0)); } return l; },
    remove(l) { const i = layers.indexOf(l); if (i >= 0) layers.splice(i, 1); },
    /* 同一个场景里只做一份的东西（网格、数字贴图），场景收掉时一起收 */
    share(key, make) { if (!shared.has(key)) shared.set(key, make()); return shared.get(key); },

    /* 程序对象。同样的源码只编一次。use() 以后用 set({名字: 数 | 数组 | 贴图}) */
    program(vs, fs) {
      const key = vs + '\n//\n' + fs;
      if (progs.has(key)) return progs.get(key);
      if (!gl) return null;
      const id = link(gl, vs, fs, '着色器：', '程序：');
      const U = {}, A = {}, nu = gl.getProgramParameter(id, gl.ACTIVE_UNIFORMS) || 0, na = gl.getProgramParameter(id, gl.ACTIVE_ATTRIBUTES) || 0; let unit = 0;
      for (let i = 0; i < nu; i++) { const q = gl.getActiveUniform(id, i), tex = q.type === gl.SAMPLER_2D, name = q.name.replace('[0]', ''); U[name] = {at: gl.getUniformLocation(id, q.name), type: q.type, size: q.size, unit: tex ? unit++ : -1}; }
      for (let i = 0; i < na; i++) { const q = gl.getActiveAttrib(id, i); A[q.name] = gl.getAttribLocation(id, q.name); }
      const P = own({id, U, A,
        use() { gl.useProgram(id); return P; },
        set(o) {
          for (const n in o) {
            const u = U[n], x = o[n]; if (!u) continue;
            if (u.unit >= 0) { gl.activeTexture(gl.TEXTURE0 + u.unit); gl.bindTexture(gl.TEXTURE_2D, x && x.id || blank().id); gl.uniform1i(u.at, u.unit); }
            else if (u.type === gl.FLOAT) u.size > 1 ? gl.uniform1fv(u.at, x) : gl.uniform1f(u.at, x);
            else if (u.type === gl.FLOAT_VEC2) gl.uniform2fv(u.at, x);
            else if (u.type === gl.FLOAT_VEC3) gl.uniform3fv(u.at, x);
            else if (u.type === gl.FLOAT_VEC4) gl.uniform4fv(u.at, x);
            else if (u.type === gl.FLOAT_MAT4) gl.uniformMatrix4fv(u.at, false, x);
            else if (u.type === gl.FLOAT_MAT3) gl.uniformMatrix3fv(u.at, false, x);
            else gl.uniform1i(u.at, x);
          }
          return P;
        },
        free() { progs.delete(key); gl.deleteProgram(id); }});
      progs.set(key, P);
      return P;
    },
    /* 网格。attrs = {名字: [一串数, 每个点几个]}；index 可省；draw(程序) 画出来；data(名字, 新的一串) 改动态的 */
    mesh({attrs, index, mode, dynamic}) {
      if (!gl) return {draw() {}, data() {}, free() {}};
      const use = dynamic ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW, B = {}; let count = 0, ib = null;
      for (const n in attrs) { const [d, size] = attrs[n], b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, d instanceof Float32Array ? d : new Float32Array(d), use); B[n] = {b, size}; count = d.length / size; }
      if (index) { ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(index), gl.STATIC_DRAW); count = index.length; }
      return own({
        data(n, d) { gl.bindBuffer(gl.ARRAY_BUFFER, B[n].b); gl.bufferData(gl.ARRAY_BUFFER, d, use); if (!ib) count = d.length / B[n].size; },
        draw(p, n) {
          const on = [];
          for (const k in p.A) { const q = B[k]; if (!q) continue; gl.bindBuffer(gl.ARRAY_BUFFER, q.b); gl.enableVertexAttribArray(p.A[k]); gl.vertexAttribPointer(p.A[k], q.size, gl.FLOAT, false, 0, 0); on.push(p.A[k]); }
          const m = mode == null ? gl.TRIANGLES : mode;
          if (ib) { gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.drawElements(m, n || count, gl.UNSIGNED_SHORT, 0); } else gl.drawArrays(m, 0, n || count);
          on.forEach(k => gl.disableVertexAttribArray(k));
        },
        free() { for (const n in B) gl.deleteBuffer(B[n].b); if (ib) gl.deleteBuffer(ib); }
      });
    },
    /* 贴图。gray：一个点一个字节；不然是 RGBA。source 给画布或图片。sub() 只换一小块 */
    texture({w, h, data, gray, source}) {
      if (!gl) return {id: null, sub() {}, free() {}};
      const id = gl.createTexture(), F = gray ? gl.LUMINANCE : gl.RGBA, bind = () => { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, id); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); };
      bind();
      if (source) gl.texImage2D(gl.TEXTURE_2D, 0, F, F, gl.UNSIGNED_BYTE, source); else gl.texImage2D(gl.TEXTURE_2D, 0, F, w, h, 0, F, gl.UNSIGNED_BYTE, data || new Uint8Array(w * h * (gray ? 1 : 4)));
      smooth(gl);
      return own({id, sub(x, y, sw, sh, d) { bind(); gl.texSubImage2D(gl.TEXTURE_2D, 0, x, y, sw, sh, F, gl.UNSIGNED_BYTE, d); }, free() { gl.deleteTexture(id); }});
    },
    /* 每个 layer 画之前先说好怎么叠：mix 普通，pre 颜色已经乘过透明度，add 只加亮，none 直接盖。depth 看不看前后，write 记不记前后 */
    state(blend, depth, write) {
      if (!gl) return;
      if (blend === 'none') gl.disable(gl.BLEND);
      else { gl.enable(gl.BLEND); if (blend === 'pre') gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); else if (blend === 'add') gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE, gl.ZERO, gl.ONE); else gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA); }
      depth ? gl.enable(gl.DEPTH_TEST) : gl.disable(gl.DEPTH_TEST); gl.depthMask(!!write);
    },
    /* 画字用的二维小画布的笔。建不出来、画上去读不回来，都是 null：纸本照样有字（digits.js），别的主题由 run-duel 换平面骰子 */
    get pen() { return S.share('pen', () => { try { const q = pad = canvas2d && canvas2d(128, 160), c = q && q.getContext('2d', {willReadFrequently: true}); if (!c) return null; c.fillStyle = '#fff'; c.fillRect(0, 0, 4, 4); return c.getImageData(1, 1, 1, 1).data[3] ? c : null; } catch (e) { return null; } }); }, /* ds-ok 试笔，不是颜色 */

    /* 一屏在画布上占多少点 */
    get port() { return !canvas ? [1, 1] : [canvas.width, Math.round(canvas.height * view.H / tall)]; },
    draw() {
      if (!gl || dead || napping) return;
      if (gl.isContextLost()) { if (!lost) { lost = true; onLost && onLost(); } return; }
      if (hid && inked >= 2) return; inked++;
      gl.viewport(0, 0, ...S.port); gl.depthMask(true); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      layers.slice().forEach(l => l.draw && l.draw(gl, view));
    },
    /* 往前走这么多毫秒，画一次。一大步拆成小步走，快进和正常放结果一样 */
    tick(ms) {
      if (dead) return;
      let left = Math.max(0, ms) / 1000;
      while (left > 1e-6 && !dead) { const dt = Math.min(left, 1 / 30); left -= dt; t += dt; layers.slice().forEach(l => layers.includes(l) && l.step && l.step(dt, t)); }
      S.draw();
    },
    start() {
      if (dead || raf != null) return;
      last = clock.now();
      const loop = () => { raf = clock.raf(loop); const n = clock.now(), d = n - last; last = n; S.beat(n); S.tick(Math.min(50, Math.max(1, d))); };
      raf = clock.raf(loop);
    },
    stop() { if (raf != null) clock.caf(raf); raf = null; S.rest(); },
    /* 自己跑循环的（run-duel）每画一格前叫一声 beat，停下来叫 rest：跟不上才知道降档 */
    beat(n) { if (gl && !hid) speed.frame(n); }, rest() { speed.rest(); },
    /* 整屏被别的画面盖着：头两格画一画，程序和贴图都到位，后面不画。盖着的时候快慢不算自己的，不降档 */
    veil(on) { on = !!on; if (on === hid) return; hid = on; speed.rest(); if (!on) S.draw(); }, get hid() { return hid; }, /* 盖着也要画下一格：量骰子亮暗要用 */ ink() { inked = 1; },
    /* 切到后台：画布先还掉（整屏的要几十 MB），东西都留着；回来补满，当场重画一格 */
    nap(on) { if (dead || !canvas || !!on === napping) return; napping = !!on; if (on) freeCanvas(canvas); else { S.crop(tall); S.draw(); } },
    /* keep：同一块画布马上再开一个场景（换主题），画笔留着 */
    free(keep) {
      if (dead) return;
      S.stop(); layers.slice().forEach(l => l.free && l.free()); layers.length = 0; dead = true;
      [...owned].forEach(o => o.free()); shared.clear(); progs.clear(); freeCanvas(pad); pad = null;
      if (surface && gl && !gl.isContextLost()) {
        // 归还给题面前解除三维状态和最后一个程序的引用。
        gl.useProgram(null);
        gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.disable(gl.BLEND);
        gl.depthMask(true); gl.activeTexture(gl.TEXTURE0);
      } else if (!surface && !keep) loseContext(gl);
      freeCanvas(canvas);
      S.gl = gl = canvas = onLost = null;
    }
  };
  /* 贴图还没好时先垫一张 1×1 的黑 */
  const blank = () => S.share('blank', () => S.texture({w: 1, h: 1, gray: true}));
  if (gl) blank();   // 先建好：画到一半再建会顶掉已经放好的贴图
  S.crop(initialHeight, dpr);
  return S;
}
module.exports = {createScene};
