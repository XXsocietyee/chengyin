// 画布工具。微信二维画布实际像素任何一边不超过 1365。
const MAX_SIDE = 1365;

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

// w、h 是页面上的大小；返回真正用的倍数，绘制代码 ctx.scale(k, k) 后按页面像素画
function fitScale(w, h, dpr) {
  return Math.min(dpr || 1, MAX_SIDE / Math.max(w, h, 1));
}

function sizeCanvas(canvas, w, h, dpr) {
  const k = fitScale(w, h, dpr);
  canvas.width = Math.floor(w * k);
  canvas.height = Math.floor(h * k);
  return k;
}

// 离开时调用：缩到 1×1，让系统收回显存
function freeCanvas(canvas) {
  if (!canvas) return;
  canvas.width = 1;
  canvas.height = 1;
}

module.exports = { MAX_SIDE, pickCanvas, fitScale, sizeCanvas, freeCanvas };
