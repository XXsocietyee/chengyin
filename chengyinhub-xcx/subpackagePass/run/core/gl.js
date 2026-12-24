/* 骰子和输赢两边都用的 WebGL 小工具。只认 gl。 */
const LINEAR = ['MIN_FILTER', 'MAG_FILTER'], EDGE = ['WRAP_S', 'WRAP_T'];
/* 编一段、连起来。编不出来就抛错：a 是着色器的，b 是程序的 */
function link(gl, vs, fs, a, b) {
  const sh = (k, src) => { const s = gl.createShader(k); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) { const m = gl.getShaderInfoLog(s); gl.deleteShader(s); throw new Error(a + m); } return s; };
  const v = sh(gl.VERTEX_SHADER, vs), f = sh(gl.FRAGMENT_SHADER, fs), p = gl.createProgram();
  gl.attachShader(p, v); gl.attachShader(p, f); gl.linkProgram(p); gl.deleteShader(v); gl.deleteShader(f);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) { const m = gl.getProgramInfoLog(p); gl.deleteProgram(p); throw new Error(b + m); }
  return p;
}
/* 同一件事分两步：现在只把活交给驱动，不等；给回的那个函数才问成没成、拿程序。中间隔几帧，驱动自己编好了，问的时候就不用停下来等 */
function ask(gl, vs, fs, a, b) {
  const sh = (k, src) => { const s = gl.createShader(k); gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const v = sh(gl.VERTEX_SHADER, vs), f = sh(gl.FRAGMENT_SHADER, fs), p = gl.createProgram(); gl.attachShader(p, v); gl.attachShader(p, f); gl.linkProgram(p);
  const done = () => { gl.deleteShader(v); gl.deleteShader(f); }, get = () => {
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) { const bad = [v, f].find(s => !gl.getShaderParameter(s, gl.COMPILE_STATUS)), m = bad ? a + gl.getShaderInfoLog(bad) : b + gl.getProgramInfoLog(p); done(); gl.deleteProgram(p); throw new Error(m); }
    done(); return p;
  };
  get.drop = () => { done(); gl.deleteProgram(p); }; return get;
}
/* 手上绑着的那张：放大缩小都平滑，出边就取边上的颜色 */
const smooth = gl => { LINEAR.forEach(k => gl.texParameteri(gl.TEXTURE_2D, gl['TEXTURE_' + k], gl.LINEAR)); EDGE.forEach(k => gl.texParameteri(gl.TEXTURE_2D, gl['TEXTURE_' + k], gl.CLAMP_TO_EDGE)); };
module.exports = { link, ask, smooth };
