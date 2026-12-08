// 陪伴角色(2026-12-07 原型 → 正式,原型 web/src/world/pet3d.js + character.js + core.js storyHud 的「和 X 说话」钮)。
//
// 原型:故事顶栏有一颗角色钮,点开是这只主题吉祥物 —— 一只毛绒小宠(three.js),戳它会跳、会换表情、会回一句话,
// 连戳几下话会变(第 2 下「还来！」、第 3 下以后「不理你了」)。没有 three.js 时同一个位置是一个 2D 矢量角色。
// 正式(业主决定 2:three.js 件改 OSS 静帧):
//   · 图 = 预渲染静帧(idle / happy 两个姿势,utils/item-art.js petArtFor),静帧没加载出来时回落到原型那组 2D 矢量角色;
//   · 动 = 待机和被戳都只动 transform(components/play-companion/hop.wxs,无关键帧)。
//     待机:猫眨眼 + 摇尾巴,大钟钟摆来回摆,邮差 / 爷爷 / 电表轻微上下并点头(原型 world.css 的 blink / tail / pend / idle / nod)。
//     猫和大钟的静帧分不出眼睛、尾巴、钟摆,待机改用 figures.js 里已有的矢量角色;减少动态效果时待机和跳跃都不动。
//   · 戳 = 跳一下、换开心的静帧、震动(motion.haptic,不出声)+ 一句短话。没有语音、没有音效(业主:不要 UI 声音)。
//   · AI 聊天(原型 buildAI)属于后端通道:这里不接,也不留输入框。
//
// 数据合同(后端通道补,客户端已兼容):主题详情里可选的 `companion` 对象 ——
//   { kind: 'cat'|'postman'|'clock'|'grandpa'|'meter', name, desc, open, pokes?: { first: [], again: [], lots: [] } }
//   没给就按主题 id 认原型那五个主题(下面 COMPANIONS);都不是就没有角色钮(不硬塞一只猫给所有主题)。
// index.js 的 UI 门禁按行号登记:data 经 utils/story-kit-card.js 并进页面(openCompanion / closeCompanion 也写在那里,动作台账只跟一层混入),index.js 只在已有行里加字段。

const { BASE } = require('./item-art.js');

const KINDS = ['cat', 'postman', 'clock', 'grandpa', 'meter'];
const KIND_NAME = { cat: '猫', postman: '邮差', clock: '大钟', grandpa: '爷爷', meter: '电表' };   // 编辑器 theme-look.js COMPANIONS 同名

/* 原型 data.js EXTRA[topicId].char(只取界面要用的 名字 / 一句介绍 / 开场白),主题 id 是正式库里的真实主题 */
const COMPANIONS = {
  9914601: { kind: 'cat', name: '白袜团长', desc: '在三条街各有一个主人的胖猫', open: '喵。你也是来找我的？先说好，下午三点我要去永嘉路墙根晒太阳。' },
  9913301: { kind: 'postman', name: '慢邮差老周', desc: '送一封迟到了很多年的信', open: '这封信在我包里压了很久了。你帮我一起把它送到，好不好？' },
  9913601: { kind: 'clock', name: '海关大钟', desc: '外滩江边报时近百年', open: '当——。我在外滩数了快一百年的整点。七张明信片，你找到第几张了？' },
  9914001: { kind: 'grandpa', name: '爷爷', desc: '画了半幅江南长卷的人', open: '你拿着我的画来啦？那半幅留白，我一直想等人帮我补上。' },
  9914301: { kind: 'meter', name: '老电表', desc: '155 号窗台罢工带头人', open: '同志你好。本表已正式罢工，诉求清单贴在窗台上，请你过目。' },
};

/* 原型 character.js POKES / POKES_AGAIN / POKES_LOTS,逐字 */
const POKES = {
  cat: ['喵！别戳肚子。', '再戳我就去别家吃饭了。', '……好吧，可以摸一下头。'],
  postman: ['哎哟，信差点掉了。', '慢点慢点，邮包重着呢。', '你手劲儿不小啊。'],
  clock: ['当——！别乱拨我的指针。', '时间可不能这么戳。', '嘀嗒，嘀嗒，还有一会儿。'],
  grandpa: ['哈哈，别闹，画笔要歪了。', '好嘞，爷爷在呢。', '你小时候也这么调皮。'],
  meter: ['警告：请勿触碰带电部件。', '读数 +1。别闹。', '罢工期间，拒绝被戳。'],
};
const POKES_AGAIN = {
  cat: ['喵呜？还来！', '转一圈给你看，满意了吧。'],
  postman: ['哎——转晕了，信还在！', '再戳我就要盖邮戳了。'],
  clock: ['嘀嘀嘀，我被你拨快了！', '当当当！整点都被你戳出来了。'],
  grandpa: ['嘿，小家伙，劲儿还挺大。', '哎哟，老骨头经不起转啊。'],
  meter: ['读数飙升！请停止操作。', '检测到连续触碰 ×2。'],
};
const POKES_LOTS = {
  cat: ['哼，不理你了。', '……就再让你摸一下。'],
  postman: ['好啦好啦，我先送信去了。', '休息一下嘛，邮包都歪了。'],
  clock: ['停——时间被你戳乱了！', '我要闹钟罢工了。'],
  grandpa: ['好了好了，爷爷投降。', '慢点，咱们一起走走看看。'],
  meter: ['过载保护已启动。', '拒绝服务。十秒后再试。'],
};
const TAP_WINDOW_MS = 1800;   // 原型:1.8 秒内再戳算「连戳」
const HAPPY_MS = 1300;        // 原型 expr('happy', 1.3)

const lines = (list) => (Array.isArray(list) ? list.map((x) => String(x || '').trim()).filter(Boolean).slice(0, 6) : []);

/** 主题 → 陪伴角色;服务端给了 companion 就用它(字段逐项兜底),没给按主题 id 认原型五个主题;都不是 → null */
function companionOf(topicId, server, look) {
  // audit AU-X2:外观是通用的 —— 主题自己的 look_json.companion(编辑器可选)优先,NONE = 不要角色;
  // 名字 / 开场白取 look.story.guide / open。主题 id 表只作为没配外观时的兜底(原型五个正式主题)。
  const lk = look && typeof look === 'object' ? look : null;
  const pick = lk ? String(lk.companion || '').toLowerCase() : '';
  if (pick === 'none') return null;
  const story = (lk && lk.story) || {};
  const own = KINDS.indexOf(pick) >= 0 ? { kind: pick, name: story.guide || KIND_NAME[pick], desc: '', open: story.open || '' } : null;
  const local = own || COMPANIONS[Number(topicId)] || null;
  const s = server && typeof server === 'object' ? server : null;
  if (!s && !local) return null;
  const kind = s && KINDS.indexOf(s.kind) >= 0 ? s.kind : (local ? local.kind : 'cat');
  const pokes = (s && s.pokes) || {};
  return {
    kind,
    name: String((s && s.name) || (local && local.name) || '').slice(0, 12),
    desc: String((s && s.desc) || (local && local.desc) || '').slice(0, 30),
    open: String((s && s.open) || (local && local.open) || '').slice(0, 80),
    first: lines(pokes.first),
    again: lines(pokes.again),
    lots: lines(pokes.lots),
    // 预渲染静帧(assets/xfer-20261207/pet/ → OSS,清单 docs/handoff/xfer-20261207-oss-manifest-games.json)
    idle: BASE + 'pet/' + kind + '-idle.png',
    happy: BASE + 'pet/' + kind + '-happy.png',
  };
}

/**
 * 第 n 下连戳说哪句(原型 pet3d tap):1 → 头一组轮着说;2 → 「还来」那组;3 → 「不理你了」第一句;
 * 4 → 第二句;5 下以后不再说话(只跳)。服务端给了自己的台词就用服务端的。
 */
function pokeLine(info, n, seq) {
  if (!info) return '';
  const kind = info.kind;
  const pick = (own, table) => (own && own.length ? own : (table[kind] || table.cat));
  if (n <= 1) { const p = pick(info.first, POKES); return p[(seq || 0) % p.length]; }
  if (n === 2) { const p = pick(info.again, POKES_AGAIN); return p[(seq || 0) % p.length]; }
  const p = pick(info.lots, POKES_LOTS);
  if (n === 3) return p[0];
  if (n === 4) return p[1 % p.length];
  return '';
}

/** 连戳的力度:越戳震得越重(原型 vibrate 12 → 14 → [8,40,8] → [6,30,6,30,6]) */
function pokeHaptic(n) {
  if (n <= 1) return 'light';
  if (n === 2) return 'medium';
  return 'heavy';
}

const data = { companionInfo: null, companionOpen: false };

module.exports = { COMPANIONS, POKES, POKES_AGAIN, POKES_LOTS, KINDS, TAP_WINDOW_MS, HAPPY_MS, companionOf, pokeLine, pokeHaptic, data };
