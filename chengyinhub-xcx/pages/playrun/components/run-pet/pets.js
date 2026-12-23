/* 写好的句子。五个宠物是谁、叫什么在 core/pet.js；句子里的名字写 {pet}。
   现在五个用同一套；要给某一个换几句，写进 OWN，只写不一样的。 */
const { PETS, petOf, petLine } = require('../../core/pet.js');
const SAY = {
  on: ['等等我，我跟你走。'], wake: ['我没睡。', '到了吗？'], open: ['我叫{pet}。路我熟，就是偶尔会走丢。'],
  near: ['有味道，就在附近。', '快到了，我的角在发痒。', '往前一点，再往前一点。'], here: ['就是这儿！'],
  walk: ['你走前面，我断后。', '脚步声我都记得。', '走累了就叫我。', '前面那个，你看见没？'],
  ok: ['我就知道你行。', '你动脑，我带路。', '今天的你好厉害。'], ok2: ['这下对了。', '对，就是这个。'],
  bad: ['换一个试试？', '我刚才也想选那个。'], one: ['只剩一颗心了，慢慢来。'], hint: ['我闻到一条线索'],
  poke: ['痒！', '别戳，刚梳好的毛。', '肚子那块最软。'], again: ['还来！', '再戳我就掉毛了。', '你手好凉。'], lots: ['不理你了。', '……好吧，再摸一下。'],
  head: ['嘿，别压角。', '头发乱了！'], foot: ['别挠脚！', '痒痒痒！'], rub: ['左边一点……', '别停。', '就这儿，舒服。'],
  lift: ['飞起来了！', '高一点！'], drop: ['哎哟！', '轻点放。'], fly: ['再来一次！', '我自己跑回来了。'], land: ['落地！', '站稳了。'],
  fetch: ['接到了！', '再扔远一点。', '给你，有点湿。'], eat: ['还有吗？', '掉渣了，别告诉别人。', '这块最好吃。'], full: ['没有饼干了。赢我就有。'],
  seen: ['看见你了！', '动了动了！'], found: ['你怎么知道！', '眼真尖。'], miss: ['我在这儿呢！', '猜错啦。'], win: ['我赢了！', '看我的。'], lose: ['再来一把。', '你运气真好。'],
  stop: ['我数完了。'], dig: ['看，我刨到的！', '嘿，这儿有东西！'], far: ['还没到呢，往前走。', '那个？再走走就到了。'], shot: ['这张好看！', '再来一张！'], oops: ['还没摆好呢！', '别拍这张！'], done: ['它动了！', '修好了！']
};
const OWN = { peng: {}, douya: {}, gudu: {}, mashu: {}, mian: {} };
/* 五只的个头，从各自的图上量的，和 App 用同一份：top 头顶多高，half 半边多宽，都按画图用的那个身高（阿蓬站直）算 */
const SIZE = { peng: { top: .98, half: .53 }, douya: { top: 1.02, half: .28 }, gudu: { top: .76, half: .44 }, mashu: { top: .73, half: .51 }, mian: { top: .82, half: .41 } };
/* 摸的时候飘出来的那一撮是什么颜色 */
const FUR = { peng: '#ff9a3c', douya: '#f5c53a', gudu: '#5fe0d2', mashu: '#f9bcc1', mian: '#f4efe6' };
const idOf = pet => petOf(pet).id, sizeOf = pet => SIZE[idOf(pet)];
/* 点到了哪儿：h 是离脚底多高（同上单位）。照原型阿蓬的 .74 和 .2，按各自的个头缩 */
const zoneOf = (pet, h) => { const t = sizeOf(pet).top; return h > t * .755 ? 'head' : h < t * .204 ? 'foot' : 'belly'; };
/* 一只宠物一份：同一类句子轮着说。line('ok') */
function createLines(pet) {
  const id = idOf(pet), seq = {};
  return k => { const a = OWN[id][k] || SAY[k]; if (!a) return ''; seq[k] = (seq[k] == null ? -1 : seq[k]) + 1; return petLine(a[seq[k] % a.length], id); };
}
module.exports = { PETS, SAY, OWN, FUR, SIZE, sizeOf, zoneOf, idOf, createLines };
