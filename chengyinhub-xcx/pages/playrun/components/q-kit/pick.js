// 拿画布。拿不到、或者开画时出错，就报 dead，外壳请故事页换回原来的画面；题不会停在一片空白
const { pickCanvas } = require('../../core/canvas.js');

const dead = (comp) => comp.triggerEvent('dead');
const pick = (comp, selector) => pickCanvas(comp, selector).then((r) => { if (!r) dead(comp); return r; });

module.exports = { pick, dead };
