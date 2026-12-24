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
/* 手上绑着的那张：放大缩小都平滑，出边就取边上的颜色 */
const smooth = gl => { LINEAR.forEach(k => gl.texParameteri(gl.TEXTURE_2D, gl['TEXTURE_' + k], gl.LINEAR)); EDGE.forEach(k => gl.texParameteri(gl.TEXTURE_2D, gl['TEXTURE_' + k], gl.CLAMP_TO_EDGE)); };
module.exports = { link, smooth };
