/* 写好的句子。五个宠物是谁、叫什么在 core/pet.js；句子里的名字写 {pet}。
   五个说同一套；有几句只合适阿蓬，另外四个换成自己的，写在 OWN：原句 → 它的说法（业主 2026-12-23 看过，改字要再给业主看）。 */
const { PETS, DEFAULT_PET, petOf, petLine } = require('../../core/pet.js');
const { SAY: BASE_SAY } = require('../run-pet-mode/lines.js');
const SAY = Object.assign({}, BASE_SAY, {
  on: ['等等我，我跟你走。'], open: ['我叫{pet}。路我熟，就是偶尔会走丢。'],
  walk: BASE_SAY.chat,
  ok: ['我就知道你行。', '你动脑，我带路。', '今天的你好厉害。'], ok2: ['这下对了。', '对，就是这个。'],
  bad: ['换一个试试？', '我刚才也想选那个。'], one: ['HP 只剩 1 了，慢慢来。'], hint: ['我闻到一条线索']
});
const OWN = {
  peng: {},
  douya: { '快到了，我的角在发痒。': '快到了，我三只眼睛都看见了。', '别戳，刚梳好的毛。': '别戳，条纹要歪了。', '再戳我就掉毛了。': '再戳我就缩起来了。', '嘿，别压角。': '嘿，别碰眼睛。', '头发乱了！': '三只眼都花了！', '等等，我头发乱不乱？': '等等，我该看哪边？' },
  gudu: { '快到了，我的角在发痒。': '快到了，我头上的灯在晃。', '别戳，刚梳好的毛。': '别戳，我一肚子水。', '再戳我就掉毛了。': '再戳我就冒泡了。', '嘿，别压角。': '嘿，别拽我的灯。', '头发乱了！': '灯要灭了！', '等等，我头发乱不乱？': '等等，我擦擦脸。' },
  mashu: { '快到了，我的角在发痒。': '快到了，我的耳朵竖起来了。', '别戳，刚梳好的毛。': '别戳，会留下手指印。', '再戳我就掉毛了。': '再戳我就扁了。', '嘿，别压角。': '嘿，别揪耳朵。', '头发乱了！': '耳朵打结了！', '等等，我头发乱不乱？': '等等，我耳朵歪没歪？' },
  mian: { '快到了，我的角在发痒。': '快到了，我的毛都立起来了。', '别戳，刚梳好的毛。': '别戳，刚晒蓬的毛。', '头发乱了！': '卷毛乱了！', '等等，我头发乱不乱？': '等等，我是不是太蓬了？' }
};
/* 这一句由这一只来说：换成它自己的说法，填上名字。所有要显示的句子都过这里 */
const speakAs = (text, pet) => {
  const id = idOf(pet), t = String(text || ''), line = OWN[id][t] || t;
  const friend = id === 'douya' ? DEFAULT_PET : 'douya';
  return petLine(line.replace('{friend}', petOf(friend).name), id);
};
/* 五只的个头，从各自的图上量的，和 App 用同一份：top 头顶多高，half 半边多宽，都按画图用的那个身高（阿蓬站直）算；foot 脚底比阿蓬高多少，影子跟着抬；side 头两边宽的，故事角落的气泡再让开点 */
const SIZE = { peng: { top: .98, paper: .985, half: .53, foot: 0 }, douya: { top: 1.02, half: .28, foot: .04 }, gudu: { top: .76, half: .44, foot: 0 }, mashu: { top: .73, half: .51, foot: .03, side: .5 }, mian: { top: .82, half: .41, foot: .04 } };
/* 摸的时候飘出来的那一撮是什么颜色 */
const FUR = { peng: '#ff9a3c', douya: '#f5c53a', gudu: '#5fe0d2', mashu: '#f9bcc1', mian: '#f4efe6' };
const idOf = pet => petOf(pet).id, sizeOf = pet => SIZE[idOf(pet)];
/* 点到了哪儿：h 是离脚底多高（同上单位）。照原型阿蓬的 .74 和 .2，按各自的个头缩 */
const zoneOf = (pet, h) => { const t = sizeOf(pet).top; return h > t * .755 ? 'head' : h < t * .204 ? 'foot' : 'belly'; };
/* 一只宠物一份：同一类句子轮着说。line('ok') */
function createLines(pet) {
  const id = idOf(pet), seq = {};
  return k => { const a = SAY[k]; if (!a) return ''; seq[k] = (seq[k] == null ? -1 : seq[k]) + 1; return speakAs(a[seq[k] % a.length], id); };
}
module.exports = { PETS, SAY, OWN, speakAs, FUR, SIZE, sizeOf, zoneOf, idOf, createLines };
