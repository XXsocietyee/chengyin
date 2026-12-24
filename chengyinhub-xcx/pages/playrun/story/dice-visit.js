// 故事页拿不到画布时：总控的几场整屏放到普通页面（playrun/index）里演，演完接回来。平时用不到。
// where(page)     → 'here' | 'page'，问不出来就当故事页能画
// join(stage, page)  → 给故事页用的总控，叫法和真的一样；话会送到正在演的那一个。那边总控的 page 照平时进 page.onDicePage
const { pick } = require('../core/canvas-host.js');
const visit = require('../core/visit.js');

function where(page) {
  try {
    return pick(page).catch(() => 'here');
  } catch (e) {
    return Promise.resolve('here');
  }
}

function join(stage, page) {
  let args = null;
  stage.setData({ remote: true }); // 要在 start 以前
  const away = () => (visit.now() || {}).stage || null;
  return {
    start(o) { args = o; stage.start(o); },
    stop() { args = null; stage.stop(); },
    state: () => stage.state(),
    get data() { return stage.data; }, // 提示条、按提示条上的按钮，故事页直接问它要
    onPress: (e) => stage.onPress(e),
    tell(name, payload) { return visit.tell(name, payload) || stage.tell(name, payload); },
    selectComponent: (id) => (away() || stage).selectComponent(id),
    // 总控说 visit 的时候叫。故事页已经收了（args 空了）就不接
    open(state) {
      if (!args) return;
      const { look, pal, pet, page: papers } = page.data.dice;
      visit.open({
        look, pal, pet, page: papers, start: args, state,
        onPage: (detail) => { if (args) page.onDicePage({ detail }); },
        onBack: (s, left) => { if (args) stage.resume(s, left); },
      });
    },
  };
}

module.exports = { where, join };
