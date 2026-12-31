// WebGL 1 的几件小事：编译、铺满的方块、贴图、传值。只用 WebGL 1 有的东西。

// 原型写 precision highp；有的安卓片元着色器没有 highp，退到 mediump。
// 顶点那边也用同一句：两边共用的 uniform 精度不一样会连不上
const HIGHP = /precision\s+highp\s+float\s*;/;
const SAFE = '#ifdef GL_FRAGMENT_PRECISION_HIGH\nprecision highp float;\n#else\nprecision mediump float;\n#endif\n';
const LOW = 'precision mediump float;\n';
const fit = (src, head) => (HIGHP.test(src) ? src.replace(HIGHP, head) : head + src);

// 初始化中途抛错时，调用方还拿不到画笔。按上下文记下尚未归还的对象。
const live = new WeakMap();
function own(gl, drop) {
  if (!live.has(gl)) live.set(gl, new Set());
  const list = live.get(gl);
  list.add(drop);
  return () => { if (list.delete(drop)) drop(); };
}
function release(gl) {
  const list = live.get(gl);
  if (list) {
    list.forEach(drop => drop());
    list.clear();
    live.delete(gl);
  }
}

function compile(gl, type, src) {
  const s = gl.createShader(type);
  const free = own(gl, () => gl.deleteShader(s));
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(s);
    free();
    throw new Error(`着色器没编过：${log}`);
  }
  return { s, free };
}

// → { p, u:{名字:位置}, use(), free() }。顶点里的第一个 attribute 固定在 0 号，和 quad() 对上。
// low：强行用低精度编，只给检查用
function program(gl, vs, fs, low) {
  const head = low ? LOW : SAFE;
  const v = compile(gl, gl.VERTEX_SHADER, fit(vs, head));
  let f;
  try { f = compile(gl, gl.FRAGMENT_SHADER, fit(fs, head)); }
  catch (err) { v.free(); throw err; }
  const p = gl.createProgram();
  const free = own(gl, () => gl.deleteProgram(p));
  gl.attachShader(p, v.s);
  gl.attachShader(p, f.s);
  const first = /attribute\s+\w+\s+(\w+)/.exec(vs);
  if (first) gl.bindAttribLocation(p, 0, first[1]);
  gl.linkProgram(p);
  v.free();
  f.free();
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(p);
    free();
    throw new Error(`着色器没连上：${log}`);
  }
  const u = {};
  const kinds = {};
  const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i += 1) {
    const a = gl.getActiveUniform(p, i);
    const name = a.name.replace(/\[0\]$/, '');
    u[name] = gl.getUniformLocation(p, a.name);
    kinds[name] = a.type;
  }
  return { p, u, kinds, use: () => gl.useProgram(p), free };
}

// 铺满画布的方块，顶点 -1～1，两个数一个点
function quad(gl) {
  const b = gl.createBuffer();
  const free = own(gl, () => gl.deleteBuffer(b));
  gl.bindBuffer(gl.ARRAY_BUFFER, b);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  return {
    draw() {
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    },
    free,
  };
}

const pot = (n) => n > 0 && (n & (n - 1)) === 0;

// src：画布 / 图片，或 { w, h, data, fmt }（fmt 默认 gl.RGBA）。
// opt：{ repeat, flip, premul, nearest }。边长不是 2 的幂时 repeat 不生效，也从不开 mipmap
// → { t, w, h, set(src), bind(几号), free() }
function tex(gl, src, opt) {
  const o = opt || {};
  // 只记逐帧更新的小图。画笔会原地改同一个数组，不能只看引用。
  let last, format;
  const me = { t: gl.createTexture(), w: 0, h: 0 };
  me.bind = (unit) => {
    gl.activeTexture(gl.TEXTURE0 + (unit || 0));
    gl.bindTexture(gl.TEXTURE_2D, me.t);
    return unit || 0;
  };
  me.set = (s, unit) => {
    me.bind(unit);
    const raw = 'data' in s && 'w' in s;
    const w = raw ? s.w : s.width;
    const h = raw ? s.h : s.height;
    const fmt = s.fmt || gl.RGBA;
    const data = o.dynamic && raw && s.data;
    if (data && last && w === me.w && h === me.h && format === fmt && last.length === data.length) {
      let i = 0;
      while (i < last.length && last[i] === data[i]) i++;
      if (i === last.length) return me;
    }
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, !!o.flip);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, !!o.premul);
    if (raw) {
      gl.texImage2D(gl.TEXTURE_2D, 0, fmt, w, h, 0, fmt, gl.UNSIGNED_BYTE, s.data);
    } else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, s);
    if (data) {
      if (!last || last.length !== data.length) last = new Uint8Array(data.length);
      last.set(data);
      format = fmt;
    } else last = null;
    if (w !== me.w || h !== me.h) {
      const wrap = o.repeat && pot(w) && pot(h) ? gl.REPEAT : gl.CLAMP_TO_EDGE;
      const flt = o.nearest ? gl.NEAREST : gl.LINEAR;
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, flt);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, flt);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
      me.w = w;
      me.h = h;
    }
    return me;
  };
  me.free = own(gl, () => { last = null; gl.deleteTexture(me.t); });
  if (src) me.set(src);
  return me;
}

// 一次传一批：uniforms(gl, prog, { S:[w,h], T:1.2, M:贴图编号 })。没用到的名字跳过
function uniforms(gl, prog, vals) {
  Object.keys(vals).forEach((k) => {
    const at = prog.u[k];
    if (at == null) return;
    const v = vals[k];
    switch (prog.kinds[k]) {
      case gl.FLOAT:
        if (typeof v === 'number') gl.uniform1f(at, v);
        else gl.uniform1fv(at, v);
        break;
      case gl.FLOAT_VEC2: gl.uniform2fv(at, v); break;
      case gl.FLOAT_VEC3: gl.uniform3fv(at, v); break;
      case gl.FLOAT_VEC4: gl.uniform4fv(at, v); break;
      case gl.FLOAT_MAT3: gl.uniformMatrix3fv(at, false, v); break;
      case gl.FLOAT_MAT4: gl.uniformMatrix4fv(at, false, v); break;
      default: gl.uniform1i(at, v); // 贴图编号、整数、真假
    }
  });
}

module.exports = { program, quad, tex, uniforms, release };
