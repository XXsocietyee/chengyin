// 数一帧里：几次绘制、几个三角形、传了几张图，再数每个像素被画了几层（thick：片元都换成加 1/255）
const C = window.C = { calls: 0, tri: 0, tex: 0, layers: {}, thick: /thick/.test(location.search) };
const get = HTMLCanvasElement.prototype.getContext;
HTMLCanvasElement.prototype.getContext = function (kind, o) {
  const g = get.call(this, kind, o); if (kind !== 'webgl' || g.counted) return g; g.counted = 1;
  const wrap = (n, f) => { const a = g[n].bind(g); g[n] = (...v) => { f(v); return a(...v); }; };
  wrap('drawElements', (v) => { C.calls += 1; C.tri += v[1] / 3; }); wrap('drawArrays', (v) => { C.calls += 1; C.tri += v[0] === g.TRIANGLES ? v[2] / 3 : v[2] - 2; }); wrap('texImage2D', () => { C.tex += 1; });
  if (C.thick) { const s = g.shaderSource.bind(g); g.shaderSource = (o_, src) => s(o_, /gl_FragColor/.test(src) ? src.replace('void main()', 'void main_()') + '\nvoid main(){main_();gl_FragColor=vec4(1./255.)+gl_FragColor*1e-9;}' : src); }
  return g;
};
