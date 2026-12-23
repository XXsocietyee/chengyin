'use strict';
// 真外壳、真题组件，装上 window.CASE 那份指认。给同目录 shots.js 用
const { open } = require('../m5-0/stage.js');
module.exports = { scenes: { case: { at: [0], mount: (env) => open(env, { name: 'image', walk: true, kit: Object.assign({ mode: undefined, options: undefined, attempts: undefined }, window.CASE) }) } } };
