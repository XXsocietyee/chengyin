/* 宠物模式里会说的每一句。照原型 pet.js 的 SAY / LINE / KNOW 和 legs.js 的 NEAR / VERB。
   不说剧情，不说地点名，不写死是哪一只：名字写 {pet}。气泡最多两行，长的拆成几句，一句一句说。 */
// 同一句只在 run-pet 维护，保留宠物模式原有的分类和轮播顺序。
const { walk: chat, near, here, wake, poke, again, lots, head, foot, rub, lift, drop, fly, land,
  fetch, eat, full, dig, far, found, miss, done, seen, win, lose, stop, shot, oops } = require('../run-pet/pets.js').SAY;
const SAY = {
  hello: ['我叫{pet}，跟我走！'], back: ['来啦！'], chat,
  unheard: ['嗯，我听着呢。', '这个我得边走边想。', '你比上一个跟我走的人会聊天。', '我记住了，回头讲给{friend}听。'],
  near, here, end: ['走完啦，歇会儿？'], wake, poke, again, lots, head, foot, rub, lift, drop, fly, land,
  fetch, eat, full, dig, far, found, miss, done, seen, win, lose, stop, shot, oops
};
const ON = { gramo: '留声机', telegraph: '电报机', clock: '大钟', rail: '石桥栏', portico: '石柱廊', camera: '老相机', frame: '画架', mailbox: '绿信筒', sign: '路牌', gate: '大门', tree: '梧桐树', safe: '保险柜', well: '老井', meter: '电表', radio: '收音机', boat: '老船', seal: '大印章', crate: '木箱', doll: '套娃', robot: '铁皮机器人', projector: '放映机' };
const PN = { crank: '摇把', knob: '电键帽', hand: '指针', rope: '麻绳', wing: '铜翅膀', film: '胶卷', lens: '镜头', stamp: '邮票', key: '铜钥匙', ring: '门环', leaf: '梧桐叶', bulb: '灯泡', bucket: '水桶', brush: '毛笔', coin: '旧硬币', windkey: '发条钥匙', needle: '唱针' };
const NEAR = { gramo: '前面有人在放唱片？', telegraph: '滴、滴滴……你听。', clock: '好大一口钟。', rail: '这儿风真大。', portico: '柱子这么粗，好躲。', camera: '等等，我头发乱不乱？', frame: '站远一点，我看看。', mailbox: '绿的！能投信的！', sign: '那儿有块牌子。', gate: '有扇门，敲不敲？', tree: '树底下凉快。', safe: '它咔哒咔哒响。', well: '底下黑黑的。', meter: '它在转，我看见了。', radio: '它在嗡嗡响。', boat: '有船！', seal: '啪，盖一下！', crate: '箱子！我能钻进去。' };
const VERB = { ask: '一起问问它', turn: '一起摇', code: '我敲你跟', strike: '卡着点敲', catch: '帮我接纸', hide: '猜我躲哪儿', pose: '给我拍照', fit: '看我站哪儿', toss: '往里投', hop: '跟着我跳', d20: '一起掷骰子', dice: '比比谁大', light: '玩木头人', watch: '一起数秒' };

/* 能点的问答，照 KNOW 的十七条。c 是眼下的情形 {m, arrived, thing, verb, voice, got, end}，end 是这一章走完了。
   a 可以是一句，也可以是几句。do：说的时候做什么（act 动作、ms 多久、hop 跳几下、story 让故事停或接着讲）。
   when 不成立就不出现；first 越大排得越前。 */
const qa = (id, q, first, a, action, when) => ({
  id, q, first: typeof first === 'number' ? () => first : first,
  a: Array.isArray(a) ? () => a.slice() : a, do: action, when
});
const story = story => () => ({ story });
const act = (act, ms, extra) => () => ({ act, ms, ...extra });
const QA = [
  qa('what', '前面是什么？', 9, c => c.end ? ['这一段走完了，歇会儿？'] : [c.thing + '！' + (c.arrived ? '来，' : '到了咱俩') + (c.verb || '看看往哪边走') + '。'], null, c => !!(c.thing || c.end)),
  qa('far', '还有多远？', c => c.arrived ? 2 : 8, c => c.end ? ['这一章走完啦。'] : c.arrived ? ['就是这儿！'] : ['还有 ' + c.m + ' 米' + (c.m > 150 ? '。慢慢走，我不急。' : '，我闻到了。')], c => ({ act: !c.end && c.m <= 150 ? 'sniff' : 'talk', ms: 2000 }), c => c.m != null || !!c.end),
  qa('where', '往哪走？', 5, c => c.end ? ['这一章走完啦。'] : ['跟着我。'], null, c => !!c.end || c.m != null && !c.arrived),
  qa('spin', '转个圈', c => c.m == null ? 9 : 7, ['看好了！'], act('cheer', 1900, { hop: 4 })),
  qa('smell', '你闻到什么？', c => c.m != null && c.m <= 90 ? 6 : 4, ['有饼干味。你藏了？'], act('sniff', 3200)),
  qa('answer', '告诉我答案', c => c.arrived ? 6 : 1, ['我知道也不说。', '到了你自己看。']),
  qa('tired', '走累了', c => c.arrived ? 1 : 4, ['那就坐会儿，我也趴一下。'], act('sleep', 5000, { story: 'pause' })),
  qa('hungry', '饿不饿？', 3, ['路过包子铺的时候，走慢一点。']),
  qa('who', '你是谁？', 3, ['我叫{pet}。', '路我熟，就是偶尔会走丢。']),
  qa('cute', '你真可爱', 3, ['再说一遍？'], act('poke', 1200, { hop: 1 })),
  qa('hi', '你在吗？', 2, ['在呢，一直在你右边走。']),
  qa('nap', '睡一会儿', 2, ['那我眯一会儿。'], act('sleep', 9000)),
  qa('story', '故事讲到哪了？', 2, ['故事在那一页，我只管玩。']),
  qa('again', '再讲一遍', 1, ['好，让它再讲一遍。'], story('again'), c => !!c.voice),
  qa('pause', '先别讲', 1, ['好，先不讲。'], story('pause'), c => c.voice === 'on'),
  qa('play', '接着讲', 1, ['好，接着讲。'], story('play'), c => c.voice === 'off'),
  qa('sad', '我心里难受', 0, ['先停下来，坐到有人的地方。', '给信得过的人打个电话，或者拨 12356，有人会听你说。'], story('pause'))
];
/* 眼下能问的，跟当下最有关的在前 */
function asks(c) {
  return QA.filter(x => !x.when || x.when(c))
    .sort((a, b) => b.first(c) - a.first(c))
    .map(({ id, q }) => ({ id, q }));
}
function answer(id, c) { const x = QA.find(o => o.id === id); return x ? { lines: x.a(c), do: x.do ? x.do(c) : {} } : null; }
/* 同一类轮着说。seq 是调用者自己拿着的计数 */
function pick(seq, k) { const a = SAY[k]; if (!a) return ''; seq[k] = (seq[k] == null ? -1 : seq[k]) + 1; return a[seq[k] % a.length]; }
/* 没有图、只有名字的零件写成 'tag:名字'，画一块吊牌（sprites.js 的 tag）。tagOf 取出名字，不是就给空串；partName 是零件叫什么 */
const tagOf = k => (/^(p:)?tag:/.test(k || '') ? k.replace(/^(p:)?tag:/, '') : ''), partName = k => tagOf(k) || PN[k] || '';
/* 检查用：把所有可能说出来的句子都列出来 */
function all() {
  const out = [].concat(...Object.values(SAY), Object.values(NEAR));
  for (const b of [{ m: null }, { m: null, thing: '', end: true }, { m: 400 }, { m: 60 }, { m: 0, arrived: true }]) {
    for (const thing of Object.values(ON)) for (const verb of [...Object.values(VERB), undefined]) {
      const c = { thing, verb, voice: 'on', ...b };
      for (const x of QA) out.push(x.q, ...x.a(c));
    }
  }
  return [...new Set(out)];
}
/* 路上那句按第几站选，照网页 LINE；不知道第几站才轮着说 */
const chatOf = stop => (stop >= 1 ? SAY.chat[(stop - 1) % SAY.chat.length] : '');
function askChoices(run, theme, nameOf) {
  const text = v => typeof v === 'string' && v.trim()
  const bag = Array.isArray(run.items) ? run.items.filter(x => x && x.in === 'bag' && !x.pending &&
    text(x.id) && Number.isInteger(x.stop) && x.stop > 0 && text(x.name)) : []
  const choices = bag.map(x => {
    const same = bag.filter(b => b.name === x.name)
    const here = same.filter(b => b.stop === x.stop)
    let t = same.length > 1 ? x.name + ' · ' + x.stop : x.name
    if (here.length > 1 && (x.from || here.filter(b => !b.from).length > 1)) {
      const origin = here.filter(b => b.from === x.from).length === 1 && { ask: '问话', part: '零件', touch: '触摸' }[x.from]
      t += ' · ' + (origin || here.indexOf(x) + 1)
    }
    const part = x.from === 'part', stat = nameOf(x.stat), at = '第' + x.stop + '站'
    const use = part ? at + '用的零件。' : stat && x.d > 0 ? stat + ' +' + x.d : '留作纪念吧。'
    return { i: [x.stop, x.from, x.id].join(':'), label: t, t: '出示「' + x.name + '」',
      key: JSON.stringify([x.stop, x.from, x.id, x.name, x.stat, x.d]),
      say: '还记得这件东西吗？', back: [
        { t: '哪儿来的？', say: at + (part ? '挖到的。' : x.from === 'ask' ? '聊着聊着拿到的。' : x.from === 'touch' ? '摸到的。' : '拿到的。') },
        { t: part ? '在哪儿用？' : stat ? '能补什么？' : '能用掉吗？', say: use }
      ] }
  })
  choices.push(...theme)
  const { clue, side } = run
  if (text(clue)) choices.push({ i: 'clue', key: 'clue:' + clue, t: '线索说了什么？', say: clue })
  if (side && side.done === true && text(side.gift)) choices.push({ i: 'side', key: 'side:' + side.gift, t: '支线留下了什么？', say: side.gift })
  return choices
}

function themeChoices(receipt, revision) {
  return receipt.items
    .map(({ id, name, quantity }, i, all) => ({
      i: 'theme:' + id + ':' + revision, key: JSON.stringify([id, name, quantity, receipt.version]),
      t: name + ' · 主题' + (all.some((x, j) => j !== i && x.name === name) ? i + 1 : ''),
      say: '还记得这件东西吗？', back: [{ t: '还有几件？', say: '背包里还有 ' + quantity + ' 件。' }]
    }))
}

module.exports = { askChoices, themeChoices, chatOf, SAY, ON, PN, NEAR, VERB, QA, asks, answer, pick, all, tagOf, partName };
