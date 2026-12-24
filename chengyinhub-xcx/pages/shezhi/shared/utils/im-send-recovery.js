// 按 subpackageB/shared/utils 生成,只留本分包用到的部分;别手改,跑 scripts/gen-shared-copies.js --write
'use strict';
let generation = 0;
function invalidate() { generation += 1; }
module.exports = { invalidate };
