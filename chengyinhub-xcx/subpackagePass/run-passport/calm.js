// 停着等人点的时候怎么省：书照原样画几格，边画边抄成一张「衣服」盖在上面；之后每格只画桌面，满分辨率，和动着的时候逐点一样。四本共用，不碰 wx。
// 衣服 coat：透明那一层是书和影子盖住多少，颜色是书自己的。桌面(任何一刻) × (1 - 盖住多少) + 衣服 = 照原样画的那一格
// skip：正在描书的轮廓，桌面别画；desk(钟, 衣服) 桌面照上一格的摆法、换一个钟画一遍，画在屏上。衣服给了、它自己合好了就回真，没给就只画桌面
// ready() 每停一次叫一回，烘桌面不动的那几样；settle(钟, 几样工具) 有的话衣服做好那一格叫一次，桌面一格画不起的那本自己换一种合法，回一个以后每格叫的
// grey：量透过来几成用多亮的底，越亮量得越细；书上有只加光、不盖住底的，底太亮会顶到头，就用一半
const VS = 'attribute vec2 a;varying vec2 v;void main(){v=a*.5+.5;gl_Position=vec4(a,0.,1.);}';
const FS = 'precision highp float;varying vec2 v;uniform sampler2D uF,uD;uniform float uHow,uG;void main(){vec4 c=texture2D(uF,v);if(uHow>1.5)c=texture2D(uD,v)-c;else if(uHow>.5)c=vec4(1.-max(c.r,max(c.g,c.b))/uG);gl_FragColor=c;}';

const CUT = 6, STEPS = CUT * 2;   // 屏切几条；做衣服分几格

function createCalm(g, { size, desk, ready = () => {}, settle = null, grey = .5 }) {
  const made = [], bind = (i, t) => { g.activeTexture(g.TEXTURE0 + i); g.bindTexture(g.TEXTURE_2D, t); };
  const p = g.createProgram(); [[g.VERTEX_SHADER, VS], [g.FRAGMENT_SHADER, FS]].forEach(([type, src]) => { const s = g.createShader(type); g.shaderSource(s, src); g.compileShader(s); g.attachShader(p, s); g.deleteShader(s); });
  g.bindAttribLocation(p, 0, 'a'); g.linkProgram(p); if (!g.getProgramParameter(p, g.LINK_STATUS)) throw new Error(`passport calm: ${g.getProgramInfoLog(p)}`);
  g.useProgram(p); g.uniform1i(g.getUniformLocation(p, 'uF'), 0); g.uniform1i(g.getUniformLocation(p, 'uD'), 7); g.uniform1f(g.getUniformLocation(p, 'uG'), grey); const kind = g.getUniformLocation(p, 'uHow');
  const tri = g.createBuffer(); g.bindBuffer(g.ARRAY_BUFFER, tri); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW);
  const sheet = (type) => { const t = g.createTexture(); bind(7, t); g.texImage2D(g.TEXTURE_2D, 0, type, ...size, 0, type, g.UNSIGNED_BYTE, null); [[g.TEXTURE_MIN_FILTER, g.NEAREST], [g.TEXTURE_MAG_FILTER, g.NEAREST], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]].forEach(([k, v]) => g.texParameteri(g.TEXTURE_2D, k, v)); made.push(t); return t; };
  const raw = sheet(g.RGB), coat = sheet(g.RGBA), f = g.createFramebuffer(); g.bindFramebuffer(g.FRAMEBUFFER, f); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, coat, 0); g.bindFramebuffer(g.FRAMEBUFFER, null);
  const open = () => { g.viewport(0, 0, ...size); g.disable(g.BLEND); g.disable(g.CULL_FACE); g.disable(g.DEPTH_TEST); };
  const over = () => { g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA); };
  // 铺满一张；up 是按透明叠上去。how 1：把透过来几成（记成几分之几亮的灰）换成盖住多少，写进透明那一层；2 是 7 号位那张减掉它
  const lay = (t, up, how = 0) => { open(); if (up) over(); g.useProgram(p); g.uniform1f(kind, how); bind(0, t); g.bindBuffer(g.ARRAY_BUFFER, tri); g.enableVertexAttribArray(0); g.disableVertexAttribArray(1); g.disableVertexAttribArray(2); g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0); g.drawArrays(g.TRIANGLES, 0, 3); };
  const grab = (y = 0, h = size[1]) => { bind(7, raw); g.copyTexSubImage2D(g.TEXTURE_2D, 0, 0, y, 0, y, size[0], h); };   // 屏上现在这一格抄进 raw，可以只抄一条
  const onto = (run) => { g.bindFramebuffer(g.FRAMEBUFFER, f); try { run(); } finally { g.colorMask(true, true, true, true); g.bindFramebuffer(g.FRAMEBUFFER, null); } };
  const show = (clk) => { open(); bind(7, null); if (!desk(clk, coat)) lay(coat, true); over(); };
  let n = 0, late = null;
  /* 做衣服的第 k 步，只动屏上一条，做完这一格还要照原样整屏画一遍盖住。都在屏上画，书口、壳的柔边才和真的一样。
     前一半的步子：黑底上画书，就是衣服的颜色。后一半：灰底上再画，抄下来减掉颜色（抄下来才是一格一格减，直接在屏上减，柔边会截错），剩下的就是透过来几成 */
  const strip = (paint, k) => {
    const i = k % CUT, y = Math.floor(size[1] * i / CUT), h = Math.floor(size[1] * (i + 1) / CUT) - y, v = k < CUT ? 0 : grey;
    g.enable(g.SCISSOR_TEST); g.scissor(0, y, size[0], h); me.skip = true;
    try {
      open(); g.clearColor(v, v, v, 1); g.clear(g.COLOR_BUFFER_BIT); over(); paint(); grab(y, h);
      if (k < CUT) onto(() => { g.colorMask(true, true, true, false); lay(raw); }); else { lay(coat, false, 2); grab(y, h); onto(() => { g.colorMask(false, false, false, true); lay(raw, false, 1); }); }
    } finally { me.skip = false; g.disable(g.SCISSOR_TEST); over(); }
  };
  const me = {
    skip: false,
    // paint 照原样画一格。头一回照画；接着 STEPS 格边照画边做衣服，一格描一条；做好了桌面就自己动。不给 paint 就是又动起来了
    frame(paint, clk) {
      if (!paint) { n = 0; late = null; return; }
      n += 1;
      if (n === 1) { paint(); return; }
      if (n <= STEPS + 1) {
        if (n === 2) ready();
        strip(paint, n - 2); paint(); return;
      }
      if (n === STEPS + 2 && settle) late = settle(clk, { coat, show, lay, grab, keep: () => onto(() => { g.colorMask(true, true, true, false); lay(raw); }) });
      if (late) { open(); late(clk); over(); } else show(clk);
    },
    over: (t) => lay(t, true),   // 书本来就是一张整图的，描轮廓直接用它
    off() { made.splice(0).forEach((t) => g.deleteTexture(t)); g.deleteFramebuffer(f); g.deleteBuffer(tri); g.deleteProgram(p); },
  };
  return me;
}

module.exports = { createCalm, STEPS };
