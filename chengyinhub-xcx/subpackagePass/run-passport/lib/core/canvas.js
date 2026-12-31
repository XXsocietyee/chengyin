// 画布工具。画到几倍都从 utils/canvas-scale.js 取：停住的 stillScale，在动的 moveScale，跟不上自动降档 pace。
const { stillScale, texScale, moveScale, pace, MAX_SIDE } = require('../../../../utils/canvas-scale.js');

// 组件里取画布节点。没找到就给 null，由组件走静态画面。
const { pending, forget } = require('../../../../utils/canvas-lifetime.js');
function pickCanvas(comp, selector, missing, group) {
  // 护照同一轮并行取上下页和翻页画布。单画布组件再次查询就作废上一次。
  if (!group) forget(comp);
  if (comp._canvasClosed) return Promise.resolve(null);
  return new Promise((resolve) => {
    const finish = pending(group || comp, (res) => {
      const r = res && res[0];
      if (r && r.node) comp._canvasNode = r.node;
      else if (res !== undefined && missing) missing(comp);
      resolve(r && r.node ? { canvas: r.node, w: r.width, h: r.height } : null);
    });
    comp.createSelectorQuery().select(selector).fields({ node: true, size: true }).exec(rows => finish(rows || []));
  });
}

// w、h 是页面上的大小；返回真正用的倍数，绘制代码 ctx.scale(k, k) 后按页面像素画。dpr 不给就按在动的算
function fitScale(w, h, dpr) {
  const k = moveScale(w, h);
  return dpr ? Math.min(dpr, k) : k;
}

// still：停住的画面，按屏幕真实倍数
function sizeCanvas(canvas, w, h, dpr, still) {
  const k = still ? stillScale(w, h) : fitScale(w, h, dpr);
  canvas.width = Math.floor(w * k);
  canvas.height = Math.floor(h * k);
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
