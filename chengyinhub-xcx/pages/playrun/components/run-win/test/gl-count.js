/* 假的 gl：只数程序、着色器、缓冲各建了几个、删了几个 */
function fakeGL() {
  const n = { program: 0, shader: 0, buffer: 0, texture: 0, draw: 0, made: 0 }, up = k => () => { n[k]++; n.made++; return { k }; }, down = k => o => { if (o && !o.dead) { o.dead = 1; n[k]--; } };
  const gl = new Proxy({ createProgram: up('program'), createShader: up('shader'), createBuffer: up('buffer'), createTexture: up('texture'), deleteTexture: down('texture'), deleteProgram: down('program'), deleteShader: down('shader'), deleteBuffer: down('buffer'), getShaderParameter: () => true, getProgramParameter: (p, k) => k === 'LINK_STATUS' ? 1 : 0, isContextLost: () => false, getAttribLocation: () => 0, drawArrays() { n.draw++; }, drawElements() { n.draw++; }, drawingBufferWidth: 390, drawingBufferHeight: 844 }, { get(t, k) { return k in t ? t[k] : typeof k === 'string' && k === k.toUpperCase() ? k : () => null; } });
  return { gl, n };
}
module.exports = { fakeGL };
