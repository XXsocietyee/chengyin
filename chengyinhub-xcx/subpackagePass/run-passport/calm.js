// 停着等人点的时候怎么省：书和桌面只照原样画一次，抄下来；之后只把会动的桌面画成一小张，把它「比抄下来那一刻多了多少、少了多少」加到书外面。
// 静的地方一个点都不变，动的地方本来就是糊的光和水。四本共用，不碰 wx。
// dry：抄下来的那张不要一直往下走的东西（末世的雨水），不然走开以后原地留个印子；这时 desk 的第三个参数是真
// skip：正在描书的轮廓，桌面别画；desk(钟, [宽, 高]) 桌面照上一格的摆法、换一个钟画一遍；back() 借走的 6 号贴图位还回去
const VS = 'attribute vec2 a;varying vec2 v;void main(){v=a*.5+.5;gl_Position=vec4(a,0.,1.);}';
const FS = 'precision highp float;varying vec2 v;uniform sampler2D uF,uA,uB;uniform float uOn;void main(){vec4 f=texture2D(uF,v);if(uOn>0.)f.rgb+=(texture2D(uB,v).rgb-texture2D(uA,v).rgb)*(1.-f.a);gl_FragColor=uOn<0.?f:vec4(f.rgb,1.);}';

function createCalm(g, { size, scale, desk, dry = false, back = () => {} }) {
  const R = size.map((v) => Math.ceil(v * scale)), made = [], bind = (i, t) => { g.activeTexture(g.TEXTURE0 + i); g.bindTexture(g.TEXTURE_2D, t); };
  const p = g.createProgram(); [[g.VERTEX_SHADER, VS], [g.FRAGMENT_SHADER, FS]].forEach(([type, src]) => { const s = g.createShader(type); g.shaderSource(s, src); g.compileShader(s); g.attachShader(p, s); g.deleteShader(s); });
  g.bindAttribLocation(p, 0, 'a'); g.linkProgram(p); if (!g.getProgramParameter(p, g.LINK_STATUS)) throw new Error(`passport calm: ${g.getProgramInfoLog(p)}`);
  g.useProgram(p); [['uF', 0], ['uA', 7], ['uB', 6]].forEach(([n, i]) => g.uniform1i(g.getUniformLocation(p, n), i)); const on = g.getUniformLocation(p, 'uOn');
  const tri = g.createBuffer(); g.bindBuffer(g.ARRAY_BUFFER, tri); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW);
  const sheet = ([w, h], type, how) => { const t = g.createTexture(), f = g.createFramebuffer(); bind(7, t); g.texImage2D(g.TEXTURE_2D, 0, type, w, h, 0, type, g.UNSIGNED_BYTE, null); [[g.TEXTURE_MIN_FILTER, how], [g.TEXTURE_MAG_FILTER, how], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]].forEach(([k, v]) => g.texParameteri(g.TEXTURE_2D, k, v)); if (type === g.RGBA) { g.bindFramebuffer(g.FRAMEBUFFER, f); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, t, 0); g.bindFramebuffer(g.FRAMEBUFFER, null); } made.push([t, f]); return { t, f }; };
  // raw 屏幕上抄来的；full 同一张，看不看得见桌面记在透明那一层；a、b 那一刻和现在的小桌面
  const raw = sheet(size, g.RGB, g.NEAREST), full = sheet(size, g.RGBA, g.NEAREST), a = sheet(R, g.RGBA, g.LINEAR), b = sheet(R, g.RGBA, g.LINEAR);
  // how：0 原样铺满，1 加上桌面的变化，-1 按透明叠上去
  const lay = (t, how = 0) => { g.viewport(0, 0, ...size); if (how < 0) { g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA); } else g.disable(g.BLEND); g.disable(g.CULL_FACE); g.disable(g.DEPTH_TEST); g.useProgram(p); g.uniform1f(on, how); if (how > 0) { bind(7, a.t); bind(6, b.t); } bind(0, t); g.bindBuffer(g.ARRAY_BUFFER, tri); g.enableVertexAttribArray(0); g.disableVertexAttribArray(1); g.disableVertexAttribArray(2); g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0); g.drawArrays(g.TRIANGLES, 0, 3); if (how > 0) back(); };
  const small = (to, clk, bare) => { bind(6, null); g.bindFramebuffer(g.FRAMEBUFFER, to.f); g.viewport(0, 0, ...R); g.disable(g.BLEND); g.disable(g.CULL_FACE); g.disable(g.DEPTH_TEST); back(); desk(clk, R, bare); g.bindFramebuffer(g.FRAMEBUFFER, null); };
  let n = 0, from = 0;
  const me = {
    skip: false, dry: false,
    // paint 照原样画一格。头三回各做一件重的，画面停在抄下来那一刻；不给 paint 就是又动起来了
    frame(paint, clk) {
      if (!paint) { n = 0; return; }
      n += 1;
      if (n === 1) { paint(); bind(7, raw.t); g.copyTexSubImage2D(g.TEXTURE_2D, 0, 0, 0, 0, 0, ...size); from = clk; return; }
      if (n === 2) {
        g.bindFramebuffer(g.FRAMEBUFFER, full.f); lay(raw.t); g.colorMask(false, false, false, true); g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT);
        me.skip = true; try { paint(); } finally { me.skip = false; g.colorMask(true, true, true, true); g.bindFramebuffer(g.FRAMEBUFFER, null); } lay(raw.t); return;
      }
      if (n === 3 && !dry) { small(a, from); lay(raw.t); return; }
      if (n === 3) {
        me.dry = true; try { paint(); } finally { me.dry = false; } bind(7, raw.t); g.copyTexSubImage2D(g.TEXTURE_2D, 0, 0, 0, 0, 0, ...size);
        g.bindFramebuffer(g.FRAMEBUFFER, full.f); g.colorMask(true, true, true, false); lay(raw.t); g.colorMask(true, true, true, true); g.bindFramebuffer(g.FRAMEBUFFER, null); small(a, clk, true);
      }
      small(b, clk); lay(full.t, 1);
    },
    over: (t) => lay(t, -1),   // 书本来就是一张整图的，描轮廓直接用它
    off() { made.splice(0).forEach(([t, f]) => { g.deleteTexture(t); g.deleteFramebuffer(f); }); g.deleteBuffer(tri); g.deleteProgram(p); },
  };
  return me;
}

module.exports = { createCalm };
