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

const data = { companionInfo: null, companionOpen: false };

module.exports = { COMPANIONS, KINDS, companionOf, data };   // 戳它说什么在 pages/playkit/utils/companion-poke.js（浮卡点开才用）
