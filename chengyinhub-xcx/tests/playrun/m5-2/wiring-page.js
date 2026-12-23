'use strict';
// 只给 wiring.test.js 用：在真浏览器里假装一个微信组件环境，把 index.js 原样跑起来。
const page = {};
let conf;
window.Component = (c) => { conf = c; };
window.wx = {
  canvasToTempFilePath(o) {
    page.shot = { x: o.x, y: o.y, width: o.width, height: o.height };
    const c = document.createElement('canvas');
    c.width = o.width;
    c.height = o.height;
    c.getContext('2d').drawImage(o.canvas, -o.x, -o.y);
    page.image = c.toDataURL();
    o.success({ tempFilePath: 'wxfile://order.png' });
  },
};
require('../../../pages/playrun/components/q-order/index.js');
const C = require('../../../pages/playrun/components/q-shell/contract.js');
const F = require('../m5/fake-judge.js');

page.make = (props) => {
  const cv = document.createElement('canvas');
  document.body.appendChild(cv);
  const me = Object.assign({}, conf.methods, { data: Object.assign({}, conf.data), events: [] });
  Object.keys(conf.properties).forEach((k) => { me.data[k] = conf.properties[k].value; });
  me.triggerEvent = (n, d) => { me.events.push([n, d]); if (me.heard) me.heard(n, d); };
  me.setData = (d, cb) => {
    Object.assign(me.data, d);
    Object.keys(conf.observers).forEach((k) => { if (k.split(', ').some((x) => x in d)) conf.observers[k].call(me); });
    if (cb) setTimeout(cb, 0);
  };
  const q = { select: () => q, fields: () => q, boundingClientRect(f) { q.f = f; return q; }, exec(f) { if (f) f([{ node: cv, width: 1, height: 1 }]); else if (q.f) q.f({ left: 0, top: 0, width: 390, height: 844 }); } };
  me.createSelectorQuery = () => q;
  conf.lifetimes.attached.call(me);
  me.setData(props);
  me.cv = cv;
  me.gone = () => conf.lifetimes.detached.call(me);
  return me;
};
page.C = C;
page.F = F;
module.exports = page;
window.PAGE = page;
