// 每一站填三样:立着什么、路上缺哪块、怎么玩。发布者配这张表就行,不用为哪条线单写游戏
const LEGS = (() => {
const ON = {gramo: '留声机', telegraph: '电报机', clock: '大钟', rail: '石桥栏', portico: '石柱廊', camera: '老相机', frame: '画架', mailbox: '绿信筒', sign: '路牌', gate: '大门', tree: '梧桐树', safe: '保险柜', well: '老井', meter: '电表', radio: '收音机', boat: '老船', seal: '大印章', crate: '木箱'};
const PN = {crank: '摇把', knob: '电键帽', hand: '指针', rope: '麻绳', wing: '铜翅膀', film: '胶卷', lens: '镜头', stamp: '邮票', key: '铜钥匙', ring: '门环', leaf: '梧桐叶', bulb: '灯泡', bucket: '水桶', brush: '毛笔', coin: '旧硬币'};
const CN = {note: '便条', ticket: '电影票', card: '明信片', letter: '信', poster: '启事', sketch: '画稿', notice: '告示'};
const NEAR = {gramo: '前面有人在放唱片？', telegraph: '滴、滴滴……你听。', clock: '好大一口钟。', rail: '这儿风真大。', portico: '柱子这么粗，好躲。', camera: '等等，我头发乱不乱？', frame: '站远一点，我看看。', mailbox: '绿的！能投信的！', sign: '那儿有块牌子。', gate: '有扇门，敲不敲？', tree: '树底下凉快。', safe: '它咔哒咔哒响。', well: '底下黑黑的。', meter: '它在转，我看见了。', radio: '它在嗡嗡响。', boat: '有船！', seal: '啪，盖一下！', crate: '箱子！我能钻进去。'};
const VERB = {ask: '一起问问它', turn: '一起摇', code: '我敲你跟', strike: '卡着点敲', catch: '帮我接纸', hide: '猜我躲哪儿', pose: '给我拍照', fit: '看我站哪儿', toss: '往里投', hop: '跟着我跳', d20: '一起掷骰子', dice: '比比谁大', light: '玩木头人', watch: '一起数秒'};
const T = (o, part, play, x) => ({o, part, play, ...(x || {})});
const R = {
  七封信: {carry: 'card', stops: [T('gramo', 'crank', 'turn'), T('telegraph', 'knob', 'code'), T('clock', 'hand', 'strike'), T('rail', 'rope', 'catch', {count: 7}), T('portico', 'wing', 'hide', {cover: 'column'}), T('camera', 'film', 'pose'), T('frame', 'lens', 'fit'), T('mailbox', 'stamp', 'toss', {count: 7})]},
  一猫三主: {carry: 'poster', stops: [T('camera', 'film', 'pose'), T('sign', 'key', 'turn'), T('gate', 'ring', 'code'), T('frame', 'lens', 'fit'), T('tree', 'leaf', 'catch', {item: 'leaf', count: 8}), T('tree', 'leaf', 'hide', {cover: 'tree'}), T('gate', 'key', 'hop'), T('crate', 'rope', 'toss', {count: 6})]},
  迟到情书: {carry: 'letter', stops: [T('portico', 'coin', 'hide', {cover: 'column'}), T('safe', 'key', 'turn'), T('camera', 'film', 'pose'), T('frame', 'stamp', 'catch', {item: 'stamp', count: 8}), T('camera', 'lens', 'fit'), T('mailbox', 'stamp', 'toss', {count: 6}), T('safe', 'coin', 'd20', {dc: 11}), T('clock', 'hand', 'strike'), T('boat', 'rope', 'toss', {count: 6}), T('gate', 'ring', 'code'), T('seal', 'brush', 'strike')]},
  爷爷的画: {carry: 'sketch', stops: [T('gate', 'ring', 'hop'), T('well', 'bucket', 'turn'), T(null, 'coin', 'strike', {word: '剪刀'}), T('sign', 'brush', 'code'), T('frame', 'lens', 'fit'), T('clock', 'hand', 'strike'), T('seal', 'brush', 'hop'), T('tree', 'leaf', 'catch', {item: 'leaf', count: 8}), T('tree', 'leaf', 'hide', {cover: 'tree'}), T('camera', 'film', 'pose'), T('frame', 'brush', 'fit')]},
  旧物罢工: {carry: 'notice', stops: [T('meter', 'bulb', 'turn'), T('radio', 'knob', 'code'), T('camera', 'film', 'pose'), T('radio', 'coin', 'catch', {item: 'stamp', count: 8}), T('gate', 'ring', 'code'), T('tree', 'lens', 'fit'), T('radio', 'crank', 'turn'), T('seal', 'brush', 'strike')]}
};
/* 没配过的线:按这一站的题型给一个 */
const auto = n => T(...({photo: ['camera', 'film', 'pose'], branch: ['mailbox', 'stamp', 'toss', {count: 6}]}[n.kit.type] || ['gate', 'ring', 'code']));
const tb = g => R[g.id] || R[g.name], of = st => { if (!st) return null; const r = tb(S.g), c = r && r.stops[st.i] || auto(st.n), s = (S._legs || (S._legs = {}))[st.i] || (S._legs[st.i] = {}); if (!c.part) s.got = 1; return {...c, i: st.i, carry: r ? r.carry : 'letter', mark: st.i + 1, st: s, name: c.name || c.word || ON[c.o], pn: c.pn || PN[c.part], near: c.near || NEAR[c.o] || '前面有东西。', verb: VERB[c.play] || '看看往哪边走'}; };
return {R, ON, PN, CN, VERB, of, tb};
})();
