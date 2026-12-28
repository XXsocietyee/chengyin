// cy-playkit-bingo · 九宫格(2026-12-07 改照原型 web/src/world/games.js KIT.bingo:编号格 + 连线出结果行)
//
// 主题级的格子:走到一处点亮一格,连成线换奖。它不是一次玩完的玩法 ——
// 所以这一屏只**呈现**进度,点亮发生在别的节点,由服务端记账。
//
// 格子位序与后端 BingoCard 一致:
//   0 1 2
//   3 4 5
//   6 7 8
// ⚠️ 商家填的顺序是 S 形(第一行左→右,第二行右→左,第三行左→右),
// 那是**填写顺序**,不是位序。两者别搞混。
//
// ⚠️ 每格自己的奖与三档奖挤在同一个 reward_mask 里,断言要用位不用全等 ——
// 写全等就等于断言「这个 mask 里只能有三档奖」,一加每格奖就红,而红的是断言不是实现。

const reducedMotionBehavior = require('../../../../behaviors/reduced-motion.js');
const gkInline = require('../../utils/gk-inline.js');
const gkResult = require('../../utils/gk-result.js');
const { toList } = require('../../utils/kit-list.js');   // filledPositions 可能以 {0:…} 进来

/** 棋盘深浅:(行 + 列) 取模。
 *  ⚠️ 写成 (行 + 序号) % 2 会把中间一整列涂黑 —— 原型里踩过。 */
function shadeOf(idx) {
  return ((Math.floor(idx / 3) + (idx % 3)) % 2) ? 'dark' : 'pale';
}

/** 八条线:三横三竖两斜。 */
const LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6],
];

/** 连成几条。交叉的线各算各的 —— 共用格子不代表只算一条。 */
function lineCount(filled) {
  return LINES.filter((l) => l.every((i) => filled[i])).length;
}

function setStageVerdict(comp, verdict) {
  const stage = comp && typeof comp.selectComponent === 'function' ? comp.selectComponent('#cy-play-stage') : null;
  if (!stage || typeof stage.setData !== 'function') return;
  if (stage.data && stage.data.verdict === verdict) return;
  stage.setData({ verdict });
}

Component({
  behaviors: [reducedMotionBehavior, gkInline],
  properties: {
    show: { type: Boolean, value: false },
    title: { type: String, value: '' },
    /* 九个格子。每格 { t, how } —— t 是名字,how 是「怎么点亮」。
       how 不是装饰:扫码格和玩法格要做的事不是一回事,不写清楚玩家会站在店门口发呆。 */
    cellSpecs: { type: null, value: [] },   /* type:null:页面按点路径更新 playKit.kit.* 时 Array 型属性会被重置成 [](#298 / #314 / 守卫 sweep-1211);读的地方都过 toList */
    // 兼容只给名字的老写法
    labels: { type: null, value: [] },   /* type:null:页面按点路径更新 playKit.kit.* 时 Array 型属性会被重置成 [](#298 / #314 / 守卫 sweep-1211);读的地方都过 toList */
    // 已点亮的位序
    filledPositions: { type: null, value: [] },   /* type:null:页面按点路径更新 playKit.kit.* 时 Array 型属性会被重置成 [](#298 / #314 / 守卫 sweep-1211);读的地方都过 toList */
    lineReward: { type: String, value: '' },
    fullReward: { type: String, value: '' },
    limitSeconds: { type: Number, value: 0 },
  },
  data: { full: false, cells: [], panel: null, gres: null, gkWon: '', gkFlash: false },
  lifetimes: {
    attached() {
      const host = this.selectOwnerComponent && this.selectOwnerComponent();
      const full = !this.data.inline && !this.data.gkInl && !(host && host.data && (host.data.inline || host.data.carol));
      this.setData({ full });
    },
    ready() { if (this.data.show && this.data.gres) setStageVerdict(this, 'win'); },
    detached() { gkResult.clearTimers(this); },
  },
  observers: {
    'show, labels, cellSpecs, filledPositions': function (show, labels) { labels = toList(labels);
      const filledPositions = toList(this.data.filledPositions);
      if (!show) {
        this._lastLines = this._lastFull = undefined;
        this.setData({ panel: null });
        gkResult.reset(this);
        setStageVerdict(this, '');
        return;
      }
      const filled = Array.from({ length: 9 }, (_, i) => toList(filledPositions).indexOf(i) >= 0);
      const lines = lineCount(filled);
      // 连成线的那三格换成粉色:线是这个玩法的兑现点,得看得出是哪三格连上的
      const inLine = Array.from({ length: 9 }, () => false);
      LINES.forEach((l) => { if (l.every((i) => filled[i])) l.forEach((i) => { inLine[i] = true; }); });
      const full = filled.every(Boolean);
      this.setData({
        count: filled.filter(Boolean).length,
        cells: Array.from({ length: 9 }, (_, i) => {
          const spec = toList(this.data.cellSpecs)[i] || {};
          const prior = this.data.cells && this.data.cells[i];
          const how = spec.how || '走到即亮';
          return {
            i, no: i + 1, n: (i < 9 ? '0' : '') + (i + 1),
            t: spec.t || (labels || [])[i] || '',
            how: how,
            // 扫码格 vs 玩法格:按「怎么点亮」里有没有「扫码」分,与原型同一条判据
            kind: /扫码/.test(how) ? 'scan' : 'play',
            just: !!prior && !prior.filled && filled[i],
            shade: shadeOf(i), filled: filled[i], inLine: inLine[i],
          };
        }),
      });
      /* 「做成了」不是「又点亮一格」,是**又连成一条线**(或凑满九格)——
         那才是这个玩法真正兑现的时刻。同 playkit-steps:震在那条**边**上,
         首屏就已经连成的不该凭空震,已连成后再进来也不该重复震。 */
      const crossed = this._lastLines !== undefined && lines > this._lastLines;
      const justFull = this._lastFull !== undefined && full && !this._lastFull;
      /* 原型 api.ok:连成一线 → 绿勾 + 一句 + 继续。首屏就已连成的照样摆出来(静默),只有刚连上那一下才震 */
      if (lines > 0 || full) {
        const reward = full ? this.data.fullReward : this.data.lineReward;
        const text = (full ? '九格全亮！' : '连成一线！') + (reward || '');
        if (!this.data.gres || this.data.gres.t !== text) gkResult.ok(this, text, { silent: !(crossed || justFull), won: '九宫格连线' });
        setStageVerdict(this, 'win');
      } else if (this.data.gres) {
        gkResult.reset(this);
        setStageVerdict(this, '');
      }
      this._lastLines = lines;
      this._lastFull = full;
    },
  },
  methods: {
    /* 点一格看它要怎么亮。已亮的不再弹 —— 那一格的事已经做完了。 */
    onCell(e) {
      const i = Number(e.currentTarget.dataset.i);
      const c = this.data.cells[i];
      if (!c || c.filled) return;
      this.setData({
        panel: {
          i, t: c.t,
          body: c.kind === 'scan'
            ? '到店扫一下店里的码，这一格就亮了。'
            : '这一格装的是「' + c.how + '」。玩完它才会亮。',
        },
      });
    },
    onVerdict(e) { this.triggerEvent('verdict', e.detail); },
    onClose() { setStageVerdict(this, ''); this.triggerEvent('close'); },
  },
});
