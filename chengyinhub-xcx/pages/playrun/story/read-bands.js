// 只取连续的底图。天气粒子、流星和闪电仍只画一遍，时钟也只由原来的气氛层开停。
const model = require('../components/story-air/model.js');
const sky = require('../components/story-air/sky.js');
const styles = require('../components/story-air/styles.js');

function planes(air) {
  const list = model.build(air).list.filter(x => ['bg', 'far', 'near', 'haze', 'rays', 'neb'].includes(x.k));
  return { list, sheen: air.k === 'paper' ? model.sheen(air) : null };
}

function bands(page) {
  let current;
  function clear() {
    current = null;
    if (page) styles.free(page);
  }
  function set(air) {
    if (!page || !page._sky || page.data.carol || page._playLeft || page._playDisposed || !page.data.dice.on) return;
    clear();
    const readAir = current = air && !page.data.reducedMotion ? planes(air) : null;
    page.setData({ readAir }, () => {
      if (!page || !readAir || current !== readAir || page._playLeft || page._playDisposed || page.data.reducedMotion) return;
      const { clock, rest } = sky.ensure();
      for (const item of readAir.list) {
        const up = sky.updaterFor(air, item.k, clock, rest);
        if (up) for (const side of ['top', 'bottom']) styles.bind(page, '#band-' + side + '-' + item.k, up);
      }
    });
  }
  return { set, free() { clear(); page = null; } };
}
module.exports = { planes, bands };
