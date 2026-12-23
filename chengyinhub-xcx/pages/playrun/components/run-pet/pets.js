/* 五个宠物：代号、名字、句子。句子里的名字写 {name}。
   除 peng 外先用同一套句子；要给某一个换几句，写在它自己的 say 里，只写不一样的。 */
const SAY = {
  on: ['等等我，我跟你走。'], wake: ['我没睡。', '到了吗？'], open: ['我叫{name}。路我熟，就是偶尔会走丢。'],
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
const PETS = {
  peng: { name: '阿蓬', say: {} }, douya: { name: '豆芽', say: {} }, gudu: { name: '咕嘟', say: {} }, mashu: { name: '麻薯', say: {} }, mian: { name: '绵绵', say: {} }
};
const idOf = pet => (PETS[pet] ? pet : 'peng');
const nameOf = pet => PETS[idOf(pet)].name;
const fill = (pet, text) => String(text == null ? '' : text).replace(/\{name\}/g, nameOf(pet));
/* 一只宠物一份：同一类句子轮着说。line('ok') */
function createLines(pet) {
  const id = idOf(pet), seq = {};
  return k => { const a = PETS[id].say[k] || SAY[k]; if (!a) return ''; seq[k] = (seq[k] == null ? -1 : seq[k]) + 1; return fill(id, a[seq[k] % a.length]); };
}
module.exports = { PETS, SAY, idOf, nameOf, fill, createLines };
