// 公用底子的唯一入口。q-kit 进了 dice/questions-integ 以后，把五行换成 '../q-kit/*.js'，再删掉 _stub-*.js
const u = require('./_stub-u.js');
const { Clock } = require('./_stub-clock.js');
const { stage } = require('./_stub-stage.js');
const { colors } = require('./_stub-colors.js');
const { point } = require('./_stub-touch.js');

module.exports = { u, Clock, stage, colors, point };
