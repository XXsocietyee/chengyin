// 别组还没合进来的零件，先放空转的。到了改这里一行。
// core/haptic.js（dice/m6-c）到了换成：const haptic = require('../../core/haptic.js');
const haptic = { play() {} };

module.exports = { haptic };
