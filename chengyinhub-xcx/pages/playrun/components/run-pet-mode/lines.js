/* 宠物模式里会说的每一句。照原型 pet.js 的 SAY / LINE / KNOW 和 legs.js 的 NEAR / VERB。
   不说剧情，不说地点名，不写死是哪一只：名字写 {pet}。气泡最多两行，长的拆成几句，一句一句说。 */
const SAY = {
  hello: ['我叫{pet}，跟我走！'], back: ['来啦！'],
  chat: ['你走前面，我断后。', '脚步声我都记得。', '走累了就叫我。', '前面那个，你看见没？'],
  near: ['有味道，就在附近。', '快到了，我的角在发痒。', '往前一点，再往前一点。'],
  here: ['就是这儿！'], end: ['走完啦，歇会儿？'], wake: ['我没睡。', '到了吗？'],
  poke: ['痒！', '别戳，刚梳好的毛。', '肚子那块最软。'], again: ['还来！', '再戳我就掉毛了。', '你手好凉。'], lots: ['不理你了。', '……好吧，再摸一下。'],
  head: ['嘿，别压角。', '头发乱了！'], foot: ['别挠脚！', '痒痒痒！'], rub: ['左边一点……', '别停。', '就这儿，舒服。'],
  lift: ['飞起来了！', '高一点！'], drop: ['哎哟！', '轻点放。'], fly: ['再来一次！', '我自己跑回来了。'], land: ['落地！', '站稳了。'],
  fetch: ['接到了！', '再扔远一点。', '给你，有点湿。'], eat: ['还有吗？', '掉渣了，别告诉别人。', '这块最好吃。'], full: ['没有饼干了。赢我就有。'],
  dig: ['看，我刨到的！', '嘿，这儿有东西！'], far: ['还没到呢，往前走。', '那个？再走走就到了。'],
  found: ['你怎么知道！', '眼真尖。'], miss: ['我在这儿呢！', '猜错啦。'], done: ['它动了！', '修好了！'],
  /* 另外八个小游戏（M4-d）用的 */
  seen: ['看见你了！', '动了动了！'], win: ['我赢了！', '看我的。'], lose: ['再来一把。', '你运气真好。'], stop: ['我数完了。'], shot: ['这张好看！', '再来一张！'], oops: ['还没摆好呢！', '别拍这张！']
};
const ON = { gramo: '留声机', telegraph: '电报机', clock: '大钟', rail: '石桥栏', portico: '石柱廊', camera: '老相机', frame: '画架', mailbox: '绿信筒', sign: '路牌', gate: '大门', tree: '梧桐树', safe: '保险柜', well: '老井', meter: '电表', radio: '收音机', boat: '老船', seal: '大印章', crate: '木箱', doll: '套娃', robot: '铁皮机器人', projector: '放映机' };
const PN = { crank: '摇把', knob: '电键帽', hand: '指针', rope: '麻绳', wing: '铜翅膀', film: '胶卷', lens: '镜头', stamp: '邮票', key: '铜钥匙', ring: '门环', leaf: '梧桐叶', bulb: '灯泡', bucket: '水桶', brush: '毛笔', coin: '旧硬币', windkey: '发条钥匙', needle: '唱针' };
const NEAR = { gramo: '前面有人在放唱片？', telegraph: '滴、滴滴……你听。', clock: '好大一口钟。', rail: '这儿风真大。', portico: '柱子这么粗，好躲。', camera: '等等，我头发乱不乱？', frame: '站远一点，我看看。', mailbox: '绿的！能投信的！', sign: '那儿有块牌子。', gate: '有扇门，敲不敲？', tree: '树底下凉快。', safe: '它咔哒咔哒响。', well: '底下黑黑的。', meter: '它在转，我看见了。', radio: '它在嗡嗡响。', boat: '有船！', seal: '啪，盖一下！', crate: '箱子！我能钻进去。' };
const VERB = { ask: '一起问问它', turn: '一起摇', code: '我敲你跟', strike: '卡着点敲', catch: '帮我接纸', hide: '猜我躲哪儿', pose: '给我拍照', fit: '看我站哪儿', toss: '往里投', hop: '跟着我跳', d20: '一起掷骰子', dice: '比比谁大', light: '玩木头人', watch: '一起数秒' };

/* 能点的问答，照 KNOW 的十七条。c 是眼下的情形 {m, arrived, thing, verb, voice, got, end}，end 是这一章走完了。
   a 可以是一句，也可以是几句。do：说的时候做什么（act 动作、ms 多久、hop 跳几下、story 让故事停或接着讲）。
   when 不成立就不出现；first 越大排得越前。 */
const QA = [
  { id: 'what', q: '前面是什么？', when: c => !!(c.thing || c.end), first: c => 9, a: c => c.end ? ['这一段走完了，歇会儿？'] : [c.thing + '！' + (c.arrived ? '来，' : '到了咱俩') + (c.verb || '看看往哪边走') + '。'] },
  { id: 'far', q: '还有多远？', when: c => c.m != null || !!c.end, first: c => c.arrived ? 2 : 8, a: c => c.end ? ['这一章走完啦。'] : c.arrived ? ['就是这儿！'] : c.m > 150 ? ['还有 ' + c.m + ' 米。慢慢走，我不急。'] : ['还有 ' + c.m + ' 米，我闻到了。'], do: c => ({ act: !c.end && c.m <= 150 ? 'sniff' : 'talk', ms: 2000 }) },
  { id: 'where', q: '往哪走？', when: c => !!c.end || c.m != null && !c.arrived, first: c => 5, a: c => c.end ? ['这一章走完啦。'] : ['跟着我。'] },
  { id: 'spin', q: '转个圈', first: c => c.m == null ? 9 : 7, a: c => ['看好了！'], do: c => ({ act: 'cheer', ms: 1900, hop: 4 }) },
  { id: 'smell', q: '你闻到什么？', first: c => c.m != null && c.m <= 90 ? 6 : 4, a: c => ['有饼干味。你藏了？'], do: c => ({ act: 'sniff', ms: 3200 }) },
  { id: 'answer', q: '告诉我答案', first: c => c.arrived ? 6 : 1, a: c => ['我知道也不说。', '到了你自己看。'] },
  { id: 'tired', q: '走累了', first: c => c.arrived ? 1 : 4, a: c => ['那就坐会儿，我也趴一下。'], do: c => ({ act: 'sleep', ms: 5000, story: 'pause' }) },
  { id: 'hungry', q: '饿不饿？', first: c => 3, a: c => ['路过包子铺的时候，走慢一点。'] },
  { id: 'who', q: '你是谁？', first: c => 3, a: c => ['我叫{pet}。', '路我熟，就是偶尔会走丢。'] },
  { id: 'cute', q: '你真可爱', first: c => 3, a: c => ['再说一遍？'], do: c => ({ act: 'poke', ms: 1200, hop: 1 }) },
  { id: 'hi', q: '你在吗？', first: c => 2, a: c => ['在呢，一直在你右边走。'] },
  { id: 'nap', q: '睡一会儿', first: c => 2, a: c => ['那我眯一会儿。'], do: c => ({ act: 'sleep', ms: 9000 }) },
  { id: 'story', q: '故事讲到哪了？', first: c => 2, a: c => ['故事在那一页，我只管玩。'] },
  { id: 'again', q: '再讲一遍', when: c => !!c.voice, first: c => 1, a: c => ['好，让它再讲一遍。'], do: c => ({ story: 'again' }) },
  { id: 'pause', q: '先别讲', when: c => c.voice === 'on', first: c => 1, a: c => ['好，先不讲。'], do: c => ({ story: 'pause' }) },
  { id: 'play', q: '接着讲', when: c => c.voice === 'off', first: c => 1, a: c => ['好，接着讲。'], do: c => ({ story: 'play' }) },
  { id: 'sad', q: '我心里难受', first: c => 0, a: c => ['先停下来，坐到有人的地方。', '给信得过的人打个电话，或者拨 12356，有人会听你说。'], do: c => ({ story: 'pause' }) }
];
/* 眼下能问的，跟当下最有关的在前 */
function asks(c) { return QA.map((x, i) => ({ x, i, k: x.first(c) })).filter(o => !o.x.when || o.x.when(c)).sort((a, b) => b.k - a.k || a.i - b.i).map(o => ({ id: o.x.id, q: o.x.q })); }
function answer(id, c) { const x = QA.find(o => o.id === id); return x ? { lines: x.a(c), do: x.do ? x.do(c) : {} } : null; }
/* 同一类轮着说。seq 是调用者自己拿着的计数 */
function pick(seq, k) { const a = SAY[k]; if (!a) return ''; seq[k] = (seq[k] == null ? -1 : seq[k]) + 1; return a[seq[k] % a.length]; }
/* 没有图、只有名字的零件写成 'tag:名字'，画一块吊牌（sprites.js 的 tag）。tagOf 取出名字，不是就给空串；partName 是零件叫什么 */
const tagOf = k => (/^(p:)?tag:/.test(k || '') ? k.replace(/^(p:)?tag:/, '') : ''), partName = k => tagOf(k) || PN[k] || '';
/* 检查用：把所有可能说出来的句子都列出来 */
function all() {
  const out = []; Object.keys(SAY).forEach(k => out.push(...SAY[k])); Object.keys(NEAR).forEach(k => out.push(NEAR[k]));
  [{ m: null }, { m: null, thing: '', end: true }, { m: 400 }, { m: 60 }, { m: 0, arrived: true }].forEach(b => Object.keys(ON).forEach(k => Object.keys(VERB).concat('').forEach(v => QA.forEach(x => { const c = Object.assign({ thing: ON[k], verb: VERB[v], voice: 'on' }, b); out.push(x.q, ...x.a(c)); }))));
  return Array.from(new Set(out));
}
/* 路上那句按第几站选，照网页 LINE；不知道第几站才轮着说 */
const chatOf = stop => (stop >= 1 ? SAY.chat[(stop - 1) % SAY.chat.length] : '');
module.exports = { chatOf, SAY, ON, PN, NEAR, VERB, QA, asks, answer, pick, all, tagOf, partName };
