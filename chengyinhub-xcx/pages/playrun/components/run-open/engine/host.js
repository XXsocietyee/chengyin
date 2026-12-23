// 两个组件共用的壳：钟由调用方给，这里只把组件属性整理成引擎要的样子
function props(d, win) {
  const g = d.geo || {};
  return {
    show: !!d.show, look: d.look || 'stardust', pal: d.pal || 'default', run: d.run, reduced: !!d.reduced, data: d.data || {},
    pet: d.pet || 'peng', petName: d.petName || '', geo: d.geo || null,
    W: g.W || win.W, H: g.H || win.H, safe: win.safe,
  };
}
module.exports = { props };
