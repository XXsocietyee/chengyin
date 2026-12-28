// 翻的那一下。只有翻的时候才画，停下来就换回清楚的二维画布。不碰 wx，浏览器里也能跑。
// 平躺的时候亮度正好是 1，和二维画布一模一样，换过去看不出来。
const VS = [
  'attribute vec3 aP;attribute vec2 aUv;attribute float aA;',
  'uniform vec2 uSize;uniform vec2 uC;uniform float uD;',
  'varying vec2 vUv;varying float vA;varying float vY;',
  'void main(){',
  '  float w=1.-aP.z/uD;',
  '  vec2 q=uC*w+(aP.xy-uC);',
  '  gl_Position=vec4(q.x/uSize.x*2.-w,w-q.y/uSize.y*2.,-aP.z/uD*.5*w,w);',
  '  vUv=aUv;vA=aA;vY=aP.y;',
  '}',
].join('\n');
const FS = [
  'precision highp float;',
  'uniform sampler2D uT;uniform float uBack;uniform vec4 uCast;', // uCast：中缝的位置、一页的高（朝上为负）、纸边到哪、纸边离开多高
  'varying vec2 vUv;varying float vA;varying float vY;',
  'void main(){',
  '  vec3 c=texture2D(uT,vUv).rgb;',
  '  float n=(.35*sin(vA)+.94*cos(vA))/.94*(uBack>.5?-1.:1.);',
  '  float k=mix(.6,1.,clamp(n,0.,1.));',
  '  if(uCast.w>0.){',
  '    float y=(vY-uCast.x)/uCast.y;',
  '    k*=1.-.36*min(1.,uCast.w*3.)*(1.-smoothstep(uCast.z,uCast.z+.05+.5*uCast.w,y));',
  '  }',
  '  gl_FragColor=vec4(c*k,1.);',
  '}',
].join('\n');

function program(gl) {
  const p = gl.createProgram();
  [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]].forEach(([type, src]) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error('passport shader: ' + gl.getShaderInfoLog(s));
    gl.attachShader(p, s);
    gl.deleteShader(s);
  });
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('passport link: ' + gl.getProgramInfoLog(p));
  return p;
}

// box：{w, h} 画布大小；{x, pw, ph} 页的左边、宽、高；mid 摊开时中缝的位置。都是页面像素
function createTurn(gl, box, dpr) {
  const prog = program(gl);
  const at = {};
  ['aP', 'aUv', 'aA'].forEach((n) => { at[n] = gl.getAttribLocation(prog, n); });
  ['uSize', 'uC', 'uD', 'uT', 'uBack', 'uCast'].forEach((n) => { at[n] = gl.getUniformLocation(prog, n); });
  const buf = gl.createBuffer();
  const tex = new Map();

  // 一条带子：每一行左右两个点
  const strip = (rows, spine, flip) => {
    const a = [];
    rows.forEach((r, i) => {
      const s = i / (rows.length - 1);
      [0, 1].forEach((x) => a.push(box.x + x * box.pw, spine + r.y * box.ph, r.z * box.ph, x, flip ? 1 - s : s, r.a));
    });
    return new Float32Array(a);
  };
  const draw = (id, data, back, cast) => {
    const t = tex.get(id);
    if (!t) return;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.uniform1f(at.uBack, back ? 1 : 0);
    gl.uniform4fv(at.uCast, cast || [0, 1, 0, 0]);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, data.length / 6);
  };

  return {
    has: (id) => tex.has(id),
    // 二维画布 → 贴图：走 getImageData，小程序和浏览器都认（票夹的 glass-deck 同一个写法）
    load(id, canvas) {
      if (tex.has(id)) return;
      const { width: w, height: h } = canvas;
      const d = canvas.getContext('2d').getImageData(0, 0, w, h).data;
      const t = gl.createTexture();
      try {
        gl.bindTexture(gl.TEXTURE_2D, t);
        [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]
          .forEach(([k, v]) => gl.texParameteri(gl.TEXTURE_2D, k, v));
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(d.buffer, d.byteOffset, d.byteLength));
      } catch (e) { gl.deleteTexture(t); throw e; }
      tex.set(id, t);
    },
    drop(id) { gl.deleteTexture(tex.get(id)); tex.delete(id); },
    draw(view) {
      const spine = box.mid - (1 - view.open) * box.ph / 2;
      gl.viewport(0, 0, Math.round(box.w * dpr), Math.round(box.h * dpr));
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.useProgram(prog);
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      [[at.aP, 3, 0], [at.aUv, 2, 12], [at.aA, 1, 20]].forEach(([i, n, o]) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 24, o); });
      gl.uniform2f(at.uSize, box.w, box.h);
      gl.uniform2f(at.uC, box.x + box.pw / 2, spine);
      gl.uniform1f(at.uD, box.pw * 3.2);
      gl.uniform1i(at.uT, 0);
      gl.activeTexture(gl.TEXTURE0);

      const { leaf } = view;
      const edge = leaf ? leaf.rows[leaf.rows.length - 1] : { y: 0, z: 0 };
      gl.disable(gl.CULL_FACE);
      gl.depthMask(false); // 底下两页不记深度，纸平躺在上面时不会闪
      draw(view.up, strip([{ y: -1, z: 0, a: 0 }, { y: 0, z: 0, a: 0 }], spine), false, [spine, -box.ph, -edge.y, edge.z]);
      draw(view.down, strip([{ y: 0, z: 0, a: 0 }, { y: 1, z: 0, a: 0 }], spine), false, [spine, box.ph, edge.y, edge.z]);
      gl.depthMask(true); // 关着的话下一帧清不掉深度
      if (!leaf) return;
      // 平躺在下页时从上往下排的点是顺时针，这一面算正面
      gl.enable(gl.CULL_FACE);
      gl.frontFace(gl.CW);
      gl.cullFace(gl.BACK);
      draw(leaf.front, strip(leaf.rows, spine), false);
      gl.cullFace(gl.FRONT);
      draw(leaf.back, strip(leaf.rows, spine, true), true);
    },
    free() {
      tex.forEach((t) => gl.deleteTexture(t));
      tex.clear();
      gl.deleteBuffer(buf);
      gl.deleteProgram(prog);
    },
  };
}

module.exports = { createTurn };
