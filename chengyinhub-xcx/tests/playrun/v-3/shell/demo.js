'use strict';
// 真外壳里装着真组件，从故事背景前走一遍：给 ../look.js 用
const { open, KITS } = require('../../m5-0/stage.js');
const V = require('../scenes.js');
const MAKE = {
  text: { name: 'spell', kit: V.ANY },
  slots: { name: 'hangman', kit: { inputMode: 'keyboard', pool: [] } },
  pics: { name: 'order', word: '末班船' },
};
const scenes = {};
Object.keys(MAKE).forEach((k) => {
  scenes[k] = { at: [0], mount(env) {
    const o = Object.assign({}, MAKE[k]), P = typeof window === 'undefined' ? {} : window.V3_PICS || {};
    if (k === 'pics') o.kit = { items: KITS.order.kit.items.map((x) => Object.assign({}, x, { a1: { img: P['tape-a'] }, a2: { img: P.postcard }, a4: { img: P.counter } }[x.id])) };
    return open(env, o);
  } };
});
module.exports = { scenes };
