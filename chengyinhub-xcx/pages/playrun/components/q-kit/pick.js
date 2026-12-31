// 拿画布。拿不到、或者开画时出错，就报 dead，外壳请故事页换回原来的画面；题不会停在一片空白
const { pickCanvas } = require('../../core/canvas.js');

const dead = (comp) => comp.triggerEvent('dead');
const pickGL = (comp, selector) => comp.data.shared ? require('./board.js').take(comp, selector) : pickCanvas(comp, selector);
const pick = (comp, selector, gl) => (gl ? pickGL : pickCanvas)(comp, selector).then((r) => { if (r === null) dead(comp); return r; });

module.exports = { pick, pickGL, dead };
