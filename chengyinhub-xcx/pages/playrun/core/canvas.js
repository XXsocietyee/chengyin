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

module.exports = { freeImage, loseContext, MAX_SIDE, pickCanvas, fitScale, sizeCanvas, freeCanvas };
