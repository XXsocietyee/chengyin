// 背包「线索」页后半：念头、人物、代价。放在现有线索后面，跟着背包那张卡一起滑。
// book = { thoughts, relations, costs }，原样给 routeState.thoughts 和案件册的两份；不给就什么都不画。不发请求、不能点、没有动画。
const { groups } = require('./model.js');
const { pics } = require('./pics.js');
const pick = (re, s, d) => { const m = re.exec(s); return m ? m[1] : d; };

Component({
  options: { virtualHost: true },
  properties: {
    book: { type: null, value: null },
    lookClass: { type: String, value: '' },   // 和 proto-bag 的 look-class 同一串
  },
  data: { thoughts: [], people: [], costs: [], has: {}, pic: null, look: '', light: false },
  observers: {
    'book, lookClass'(book, cls) {
      const g = groups(book), has = { t: !!g.thoughts.length, p: !!g.people.length, c: !!g.costs.length };
      if (!has.t && !has.p && !has.c) { if (this.data.pic) this.setData({ thoughts: g.thoughts, people: g.people, costs: g.costs, has, pic: null }); return; }
      // 背包单独换过外观的认背包那套，同 proto-bag
      const look = pick(/look-bag--(stardust|paper|survival|cyber)\b/, cls, '') || pick(/(?:^|\s)look--(stardust|paper|survival|cyber)\b/, cls, 'paper');
      const all = pics(look, pick(/look-palette--([a-z]+)/, cls, 'default')), pic = {};
      g.thoughts.forEach((r) => { pic[r.s] = all[r.s]; });   // 图很长，只传用得上的
      this.setData({ thoughts: g.thoughts, people: g.people, costs: g.costs, has, pic, look, light: all.light });
    },
  },
});
