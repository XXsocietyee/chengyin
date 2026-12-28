// cy-playkit-pricepair · 猜图(2026-12-07 改照原型 web/src/world/games.js KIT.pricePair:2×2 方图,点一张就交)
//
// ★ 正确项不下发:这个玩法整个就是「挑出正确的那张」,答案到了客户端它就只剩点击。
// 已判过的那一张由服务端随结果返回。
//
// 名字放在图**外面**(2026-09-09 用户拍板):原来整张彩色卡片就是图片,名字压在
// 卡片内部底边,看起来就是「标题在图片里」。现在色块只装图和判定角标,
// 名字和说明落在页面底色上、左对齐。
//
// 还有次数就别急着揭晓:上一版点错一张就把答案亮出来、整题结束,那「还能错 N 次」
// 这行字是骗人的。

const reducedMotionBehavior = require('../../../../behaviors/reduced-motion.js');
const gkInline = require('../../utils/gk-inline.js');
const gkResult = require('../../utils/gk-result.js');
const { toList } = require('../../utils/kit-list.js');
const kitImg = require('../../utils/kit-img.js');   // r17-L21(c5 P2-1)

/* 底色按固定顺序轮转,不给商家配:颜色一放开,四张海报会出现十种不搭的组合。
   ⚠️ 顺序照抄原型,别按「红蓝黑紫」的直觉排 —— 实测原型是红、薰衣草、深、蓝,
   第 3 张那个深色是用来把一行两张拆开的,换位置整版就平了。 */
/* 海报底色按顺序轮转,顺序照原型逐位抄 —— 上一版把第 2 位和第 4 位调了个个儿,
   四张排在一起颜色的节奏就不一样了(红紫黑蓝 vs 红蓝黑紫)。 */
const TINTS = ['#f0402f', '#3563e9', '#2a2a28', '#8a6bf2', '#0f7a55', '#b7791f'];   /* ds-ok 海报底色 */
/* 深色那一格里的字要翻浅,其余都是深字 —— 与原型 index % 6 === 2 同一条判据 */
const inkOn = (i) => (i % 6 === 2 ? '#e4ddd2' : '#111114');

const paint = (list) => (list || []).map((it, i) => ({
  id: it.id || ('i' + i),
  name: it.name || ('图 ' + (i + 1)),
  note: it.note || '',
  imageUrl: kitImg.fit(it.imageUrl || '', 'half'), raw: it.imageUrl || '',   // r17-L21(c5 P2-1):半宽缩略图,出错换回原图
  tint: TINTS[i % TINTS.length],
  ink: inkOn(i),
  state: '', mark: '',
}));

/** 原型 gameApi:判对 = 彩色抖点波(台面 ring(false)),判错 = 红波(台面 nudge());波由台面画,这里只报一声 */
function stageWave(comp, bad) { gkResult.judge(comp, bad); }

Component({
  behaviors: [reducedMotionBehavior, gkInline],
  properties: {
    hintOn: { type: Boolean, value: false },
    show: { type: Boolean, value: false },
    direct: { type: Boolean, value: false },   // 圣诞颂歌:照旧点一张就交;其余先选,按「确认」才判(业主 12-27)
    title: { type: String, value: '' },
    items: { type: null, value: [] },   /* type:null:页面按点路径更新 playKit.kit.* 时 Array 型属性会被重置成 [](#298 / #314 / 守卫 sweep-1211);读的地方都过 toList */
    limitSeconds: { type: Number, value: 0 },
    maxTries: { type: Number, value: 0 },
    attempts: { type: Number, value: 0 },
    finished: { type: Boolean, value: false },
    passed: { type: Boolean, value: false },
    lastPickId: { type: String, value: '' },
    answerId: { type: String, value: '' },
    failureSeq: { type: Number, value: 0 },
  },
  data: {
    // 同 playkit-qa:派生数据换键名,别写回被监听的 items —— 那会自触发死循环
    posters: [],
    revealed: false,
    chosen: -1,          // 刚点的那一张(等服务端判)
    submitting: false,
    gres: null,
    gkWon: '',
    gkFlash: false,
  },
  lifetimes: { detached() { gkResult.clearTimers(this); } },
  observers: {
    'show, items, attempts, finished, passed, lastPickId, answerId': function (show, items) { items = toList(items);
      if (!show) { this._begunSig = null; this._seenAttempts = null; this._wrong = null; return; }
      const d = this.data;
      // L02-036:换了一组图 = 新的一局,本机记的错图与结果行清掉,台面重新开场
      const sig = JSON.stringify((items || []).map(it => it && it.id));
      const begin = this._begunSig !== sig;
      if (begin) { this._begunSig = sig; this._wrong = {}; gkResult.reset(this); }
      const tries = Number(d.attempts) || 0;
      // 次数涨了 = 刚判过一次;首次挂载(重进页面带旧回执)只摆状态,不震不弹红叉
      const fresh = !begin && this._seenAttempts != null && tries > this._seenAttempts;
      this._seenAttempts = tries;
      // 原型里点错的那张一直淡着(.no 不撤);服务端只回最后一次,本局点错过的在本机记着
      const wrong = this._wrong || (this._wrong = {});
      if (d.lastPickId && !d.passed) wrong[d.lastPickId] = true;
      this.setData({ chosen: -1, submitting: false, posters: paint(items).map(it => {
        if (d.passed && it.id === d.lastPickId) return Object.assign(it, { state: 'yes' });
        if (d.finished && it.id === d.answerId) return Object.assign(it, { state: 'yes' });
        if (wrong[it.id]) return Object.assign(it, { state: 'no' });
        return it;
      }), revealed: !!d.finished || !!d.passed });
      // 原型 api.ok / api.bad 每次追加一块新的 .gres:先收掉上一块,行的入场与 ✓ / ✗ 的点阵才会再演一遍(连错 / 错后对)
      if (fresh && this.data.gres && !this.data.gres.ok) this.setData({ gres: null });
      if (d.passed) { if (!this.data.gres || !this.data.gres.ok) { gkResult.ok(this, '就是这里', { silent: !fresh, won: '猜图正确' }); if (fresh) stageWave(this, false); } }
      else if (fresh && d.lastPickId) { gkResult.bad(this, '不是这一张', { stay: true }); stageWave(this, true); }
      if (begin) {
        const stage = this.selectComponent('#cy-play-stage');
        if (stage) stage.begin();
      }
    },
    failureSeq: function (value) {
      if (!value || this.data.revealed || !this.data.submitting) return;
      this.setData({ submitting: false, chosen: -1 });
    },
  },
  methods: {
    /** r17-L21:列表缩略图出错 → 这一张换回原图一次 */
    onKitImgErr(e) {
      const i = Number(((e && e.currentTarget && e.currentTarget.dataset) || {}).i); const list = this.data.posters || []; const it = list[i];
      const next = it && kitImg.fallback(it.imageUrl, it.raw);
      if (next) this.setData({ posters: list.map((row, j) => (j === i ? Object.assign({}, row, { imageUrl: next }) : row)) });
    },
    _paint: paint,          // 纯算法出口,供单测

    /* 先选一张(再点一次取消),「确认」才交;判定回来之前不再收第二下。 */
    onPick(e) {
      if (this.data.revealed || this.data.submitting) return;
      const i = Number(e.currentTarget.dataset.i);
      const poster = this.data.posters[i];
      if (!poster || poster.state === 'no') return;
      if (!this.data.direct) { this.setData({ chosen: this.data.chosen === i ? -1 : i }); return; }
      this._send(i);
    },
    onConfirm() {
      if (this.data.revealed || this.data.submitting || this.data.chosen < 0) return;
      this._send(this.data.chosen);
    },
    _send(i) {
      const poster = this.data.posters[i];
      this.setData({ chosen: i, submitting: true });
      /* 带上这张海报自己的 id:服务端按 id 判「是不是当前这一对里的」,
         下标在服务端那边没有意义(它手里的顺序不一定是屏上这个)。 */
      this.triggerEvent('submit', { index: i, pickId: poster.id });
    },

    onVerdict(e) { this.triggerEvent('verdict', e.detail); },
    // 「继续」与退出同一个出口:宿主收起玩法;故事流里已可继续就接着走
    onHint() { this.triggerEvent('hint'); },
    onClose() { this.triggerEvent('close'); },
  },
});
