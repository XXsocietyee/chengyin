// 故事页拿不到画布时：总控的几场整屏放到普通页面（playrun/index）里演，演完接回来。平时用不到。
// where(page)     → 'here' | 'page'，问不出来就当故事页能画
// join(stage, o)  → 给故事页用的总控，叫法和真的一样；话会送到正在演的那一个
//   o.look()   { look, pal, pet, page }，同总控的属性      o.hear({ type, payload })  那边总控的 page，照平时的接
const { pick } = require('../core/canvas-host.js');
const visit = require('../core/visit.js');

function where(page) {
  try {
    return pick(page).catch(() => 'here');
  } catch (e) {
    return Promise.resolve('here');
  }
}

function join(stage, { look, hear }) {
  let args = null;
  const away = () => (visit.now() || {}).stage || null;
  return {
    start(o) { args = o; stage.start(o); },
    stop() { args = null; stage.stop(); },
    state: () => stage.state(),
    tell(name, payload) { return visit.tell(name, payload) || stage.tell(name, payload); },
    selectComponent: (id) => (away() || stage).selectComponent(id),
    // 总控说 visit 的时候叫。故事页已经收了（args 空了）就不接
    open(state) {
      if (!args) return;
      visit.open({ ...look(), start: args, state, onPage: (e) => { if (args) hear(e); }, onBack: (s, left) => { if (args) stage.resume(s, left); } });
    },
  };
}

module.exports = { where, join };
