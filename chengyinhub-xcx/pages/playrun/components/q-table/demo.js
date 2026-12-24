'use strict';
// 截图用：证据表的场景和多选写在一起，见 tests/playrun/v-1/demo.js
const { scenes } = require('../../../../tests/playrun/v-1/demo.js');
module.exports = { scenes: Object.keys(scenes).filter((k) => k.indexOf('table-') === 0).reduce((o, k) => Object.assign(o, { [k.slice(6)]: scenes[k] }), {}) };
