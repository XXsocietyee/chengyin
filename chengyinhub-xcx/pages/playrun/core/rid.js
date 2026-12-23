// 一次动作一个编号。手一松时生成一次，断网重发还是同一个，服务器据此不重掷、不多扣。
let seq = 0;

function newRid(kind) {
  seq += 1;
  return [kind, Date.now().toString(36), seq.toString(36), Math.random().toString(36).slice(2, 8)].join('-');
}

module.exports = { newRid };
