// 后备页垫在最底下的一层：星尘的星空、纸本的纸、末世的天和雨、城市的夜景。
const { backdrop } = require('./bake.js');
const { setOf } = require('../../scene-pic/scene.js');

Component({
  properties: {
    look: { type: String, value: 'stardust' },
    pal: { type: String, value: 'default' },
    reduced: { type: Boolean, value: false },
    story: { type: Object, value: null }, // 故事页这一刻的 { img, kind, dots }，有哪样就用哪样
  },
  data: { pic: false, img: '', kind: '', dots: [] },
  lifetimes: {
    attached() {
      const { look, pal, story } = this.data;
      const mine = story || {};
      if (setOf(look, pal)) { this.setData({ pic: true }); return; }   // 有场景图的，和故事页、掷骰同一张
      const put = (r) => {
        const has = typeof mine.kind === 'string';
        this.setData({ img: mine.img || r.img || '', kind: has ? mine.kind : r.kind || '', dots: (has ? mine.dots : r.dots) || [] });
      };
      put({});
      backdrop(look, pal).then((r) => { if (r && !this._gone) put(r); });
    },
    detached() { this._gone = true; },
  },
});
