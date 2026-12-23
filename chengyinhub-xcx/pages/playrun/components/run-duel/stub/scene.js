/* 场景替身：形状同 run-die/engine/scene.js，没有画布（gl 为空），run-duel 见到就走静态画面。 */
'use strict';
const { createView } = require('./view.js');
function createScene(o) {
  const layers = [];
  return {
    gl: null, view: createView(o.W, o.H), look: o.look, pal: o.pal, reduced: !!o.reduced, clock: o.clock,
    add(l) { layers.push(l); return l; }, remove(l) { const i = layers.indexOf(l); if (i >= 0) layers.splice(i, 1); },
    program() { return null; }, mesh() { return { draw() {}, data() {}, free() {} }; }, state() {},
    start() {}, stop() {}, tick(ms) { layers.slice().forEach(l => l.step && l.step(ms / 1000)); }, free() { layers.splice(0).forEach(l => l.free && l.free()); }, get size() { return { layers: layers.length }; }
  };
}
module.exports = { createScene };
