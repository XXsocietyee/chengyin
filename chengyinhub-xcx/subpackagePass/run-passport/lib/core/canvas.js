// 画布工具。画到几倍都从 utils/canvas-scale.js 取：停住的 stillScale，在动的 moveScale，跟不上自动降档 pace。
const { stillScale, texScale, moveScale, pace, MAX_SIDE } = require('../../../../utils/canvas-scale.js');

// 组件里取画布节点。没找到就给 null，由组件走静态画面。
function pickCanvas(comp, selector) {
  return new Promise((resolve) => {
    comp
      .createSelectorQuery()
      .select(selector)
      .fields({ node: true, size: true })
      .exec((res) => {
        const r = res && res[0];
        comp._canvasNode = (r && r.node) || null; // 外壳看它画没画过
        resolve(r && r.node ? { canvas: r.node, w: r.width, h: r.height } : null);
      });
  });
}

// w、h 是页面上的大小；返回真正用的倍数，绘制代码 ctx.scale(k, k) 后按页面像素画。dpr 不给就按在动的算
function fitScale(w, h, dpr) {
  const k = moveScale(w, h);
  return dpr ? Math.min(dpr, k) : k;
}

// still：停住的画面，按屏幕真实倍数
function sizeCanvas(canvas, w, h, dpr, still, reuse) {
  const k = still ? stillScale(w, h) : fitScale(w, h, dpr);
  const width = Math.floor(w * k), height = Math.floor(h * k);
  if (!reuse || canvas.width !== width) canvas.width = width;
  if (!reuse || canvas.height !== height) canvas.height = height;
  return k;
}

// 离开时调用：缩到 1×1，让系统收回显存。页面正在走也照样收，不留给系统
function freeCanvas(canvas) {
  if (!canvas) return;
  canvas.width = 1;
  canvas.height = 1;
}

// 图用完了：解开的位图在原生内存里，清空 src 才马上还
const quiet = () => {};
function freeImage(img) {
  if (!img) return;
  img.onload = img.onerror = quiet;
  img.src = '';
}

// 这块 WebGL 画布以后不再用了才叫：连画笔一起还。同一块画布再要画笔，拿到的还是还掉的那支
function loseContext(gl) {
  const x = gl && !(gl.isContextLost && gl.isContextLost()) && gl.getExtension('WEBGL_lose_context');
  if (x && x.loseContext) x.loseContext();
}

module.exports = { freeImage, loseContext, stillScale, texScale, moveScale, pace: (f) => pace(f, 1), MAX_SIDE, pickCanvas, fitScale, sizeCanvas, freeCanvas };
