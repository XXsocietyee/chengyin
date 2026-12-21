// cy-playkit-match · 连线题(施工文档 R3 · 证据板)
//
// ★ 先点左边一张(描边表示选中)再点右边一张,两张卡之间画一条线,每一对一个颜色;
//   再点已配对的卡就取消。
//
// ★ 答案(pairs)不在客户端:服务端只下发左右两组条目(右侧已打乱),判定在服务端。
//   组件交上去的是玩家自己连的那些 [左 id, 右 id];连满之前按钮不可用,
//   差一条服务端也会整条打回 —— 与其让玩家点一下挨一句报错,不如按钮先不亮。
//
// 判定回来只有整体对错(服务端没开逐条字段):判错不逐条标红,只出整体提示条,改了就能再交;
// 整体通过才全部变绿(那意味着每条连线都在答案里)。

const reducedMotionBehavior = require('../../../../behaviors/reduced-motion.js');
const gkResult = require('../../utils/gk-result.js');
const { startCooldown, clearCooldown } = require('../../utils/mistake-cooldown.js');
const { toList } = require('../../utils/kit-list.js');

/** 一列条目 → 本地行。badge = 它在 pairs 里的序号 +1(0 = 还没连),渲染时按 verdict 上色。 */
function paintSide(list, side, pairs) {
  const at = side === 'l' ? 0 : 1;
  return (list || []).map((it, i) => {
    const id = it.id || (side + i);
    const index = (pairs || []).findIndex((p) => p[at] === id);
    return { id: id, label: it.label || '', badge: index < 0 ? 0 : index + 1 };
  });
}

/* 2026-11-21 主人走查「连线只有一排圆圈、从来不画线」:
   线按**真实量到的锚点**画(两张卡内侧边上的小圆点),不再按写死的行高推算 ——
   推算那一版在内嵌故事流、长文案换行、字号放大时都会和卡片错开,看着就像没画。
   量不到(组件还没上屏 / 测试环境)就不画,不崩。 */
const PALETTE = 6;
/** 两个锚点矩形(相对视口)→ 一条线(相对 origin 那块画布):起点、长度、角度。纯函数,供单测。 */
function lineFor(a, b, origin) {
  if (!a || !b || !origin) return null;
  const x1 = a.left + a.width / 2 - origin.left, y1 = a.top + a.height / 2 - origin.top;
  const x2 = b.left + b.width / 2 - origin.left, y2 = b.top + b.height / 2 - origin.top;
  const dx = x2 - x1, dy = y2 - y1;
  const len = Math.round(Math.sqrt(dx * dx + dy * dy) * 10) / 10;
  if (!(len > 0)) return null;
  return { x: Math.round(x1 * 10) / 10, y: Math.round(y1 * 10) / 10, len, deg: Math.round(Math.atan2(dy, dx) * 1800 / Math.PI) / 10 };
}
/** 一条线 → 原型那条 S 形曲线(games.js match draw:M x1 y1 C mx y1, mx y2, x2 y2,2.5px 圆头)。
 *  返回曲线所在的盒子(相对画布)和一张只画这条线的 SVG 遮罩;盒子底色就是线的颜色。纯函数,供单测。 */
const CURVE_PAD = 3;
function curveFor(seg) {
  if (!seg) return null;
  const rad = seg.deg * Math.PI / 180;
  const w = Math.round(seg.len * Math.cos(rad) * 10) / 10, dy = Math.round(seg.len * Math.sin(rad) * 10) / 10;
  if (!(w > 0)) return null;
  const h = Math.abs(dy) + CURVE_PAD * 2;
  const ya = dy >= 0 ? CURVE_PAD : h - CURVE_PAD, yb = dy >= 0 ? h - CURVE_PAD : CURVE_PAD;
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + w + ' ' + h + '" preserveAspectRatio="none"><path d="M0 ' + ya + ' C ' + (w / 2) + ' ' + ya + ', ' + (w / 2) + ' ' + yb + ', ' + w + ' ' + yb + '" fill="none" stroke="black" stroke-width="2.5" stroke-linecap="round"/></svg>';
  return { bx: seg.x, by: Math.round((seg.y - ya) * 10) / 10, bw: w, bh: Math.round(h * 10) / 10, mask: 'data:image/svg+xml,' + encodeURIComponent(svg).replace(/'/g, '%27').replace(/\(/g, '%28').replace(/\)/g, '%29') };
}
/** pairs + 量到的锚点 → 连线列表。anchors 键 = 'l:<左 id>' / 'r:<右 id>'。fresh 那条先收成 0 长,下一拍画出来 */
function pairLines(pairs, anchors, origin, freshKey) {
  return (pairs || []).map((p, n) => {
    const seg = lineFor((anchors || {})['l:' + p[0]], (anchors || {})['r:' + p[1]], origin);
    if (!seg) return null;
    const key = p[0] + '-' + p[1];
    return Object.assign(seg, curveFor(seg), { key, c: n % PALETTE, fresh: freshKey === key });
  }).filter(Boolean);
}


/** 连满才让提交:左右一一对应,少一条服务端不收,按钮亮着也没意义。 */
function canSubmit(pairedCount, total) {
  return total > 0 && pairedCount >= total;
}

Component({
  behaviors: [reducedMotionBehavior],
  properties: {
    inline: { type: Boolean, value: false },   // 故事流里就地玩:过了之后往下走用故事流自己的「继续故事」,本屏不再出第二个「继续」
    show: { type: Boolean, value: false },
    prompt: { type: String, value: '' },
    left: { type: null, value: [] },   /* type:null:页面按点路径更新 playKit.kit.* 时 Array 型属性会被重置成 [](#298 / #314 / 守卫 sweep-1211);读的地方都过 toList */
    right: { type: null, value: [] },   /* type:null:页面按点路径更新 playKit.kit.* 时 Array 型属性会被重置成 [](#298 / #314 / 守卫 sweep-1211);读的地方都过 toList */
    attempts: { type: Number, value: 0 },
    passed: { type: Boolean, value: false },
    lastCorrect: { type: Boolean, value: false },
    failureSeq: { type: Number, value: 0 },
    hintOn: { type: Boolean, value: false },   // 这一站有提示阶梯:卡里出「要个提示」(同问答,分发器转 hint)
    feedback: { type: String, value: '' },   // 服务端判错时带回的这一站失败回复(lastFeedback);有就写它、不淡掉
    mistakeCooldownSec: { type: Number, value: 0 },
  },
  data: {
    // ⚠️ 派生行换键名(leftRows/rightRows),别写回被监听的 left/right —— 那会自触发死循环
    leftRows: [],
    rightRows: [],
    selected: '',
    selectedSide: '',
    total: 0,
    verdict: '',          // '' 未判 / 'ok' 通过 / 'no' 判错 / 'inc' 没连满就点了确认(原型「还有没连上的」,不经服务端)
    won: false,           // 内嵌判对后收起(原型 gk-won):只留眉标、「连线全对」和结果块
    lines: [],
    submitting: false,
    cooldownLeft: 0,
    cooldownPct: 0,
    fbFade: false,        // 判错那句 2.2s 后淡掉(原型 api.bad)
    fbSeq: 0,             // 每一次新的判定(含「还有没连上的」)+1:结果块按它换键重建,✗ 与那一行重播(原型 api.bad 先删旧行再追加)
  },
  observers: {
    // 1219 R6 BUG-8:判错那一块(✗ + 作者回复 / 兜底句 + 冷却条)一出现 / 换了一句就推进可见范围(同 QA,判定时那一下不够:回复与冷却条可能晚一拍到)
    'verdict, fbSeq, feedback': function (verdict, fbSeq, feedback) {
      if (verdict === 'no' || verdict === 'inc') gkResult.reveal(this, verdict + '|' + fbSeq + '|' + (feedback || ''));
    },
    failureSeq: function (value) {
      if (!value || this.data.passed || !this.data.submitting) return;
      this.setData({ submitting: false });
    },
    'show, left, right': function (show, left, right) { left = toList(left); right = toList(right);
      if (!show) { this._configSignature = ''; this._clearWon(); if (this.data.submitting || this.data.won) this.setData({ submitting: false, won: false }); return; }
      // 服务端回流会把同值的题面数组再赋一遍:题面没变就不重置台面(与停表 / typein 的签名同口径)
      const signature = JSON.stringify([left, right]);
      if (signature === this._configSignature) return;
      this._configSignature = signature;
      this._seenAttempts = Number(this.data.attempts) || 0;   // FEEDBACK 1210-B:开局 / 重进时已有的次数只是旧状态,不是「刚判」
      this._clearWon();
      clearTimeout(this._fadeT);
      if (this.data.submitting || this.data.won || this.data.verdict || this.data.fbFade) this.setData({ submitting: false, won: false, verdict: '', fbFade: false });
      this._paintPairs([], '', left, right);
      const stage = this.selectComponent('#cy-play-stage');
      if (stage) stage.begin();
    },
    'attempts, passed, lastCorrect': function (attempts, passed) {
      // L02-173 / FEEDBACK 1210-B:只在次数真的涨了(刚判过)时画判定、震、扫波;同值回流、重进旧视图都不重播(原型重开是新的一局)。
      // 第一次见到次数时看本实例是不是刚交过:交了就是这一下的回执,没交就是重进
      const now = Number(attempts) || 0;
      const seen = this._seenAttempts;
      this._seenAttempts = now;
      if (!(attempts > 0)) return;
      const isNew = seen == null ? !!this._submitted : now > seen;
      if (passed) {
        clearCooldown(this);
        const fresh = isNew && this.data.verdict !== 'ok';
        clearTimeout(this._fadeT);
        if (this.data.verdict !== 'ok' || this.data.submitting || this.data.cooldownLeft || this.data.fbFade) this.setData({ verdict: 'ok', submitting: false, cooldownLeft: 0, cooldownPct: 0, fbFade: false, fbSeq: this.data.fbSeq + (fresh ? 1 : 0) });
        // 判对:台面画一次彩色点阵波 + 彩虹圈 + [15,40,25](原型 api.ok);只在刚交完这一次画
        if (fresh && this._submitted) gkResult.judge(this, false);
        return;
      }
      if (!isNew) {
        if (this.data.submitting) this.setData({ submitting: false });
        if (seen == null) startCooldown(this, this.data.mistakeCooldownSec);
        return;
      }
      clearTimeout(this._fadeT);
      this.setData({ verdict: 'no', submitting: false, fbFade: false, fbSeq: this.data.fbSeq + 1 });   // 真机 1219:判错那句不再淡掉,留到下一次判定
      // 判错:重震一下 + 红波(原型 vibrate(60) + ditherWave 红);不逐条标红 —— 服务端只给整体对错
      gkResult.judge(this, true);
      startCooldown(this, this.data.mistakeCooldownSec);
    },
  },
  lifetimes: { detached() { clearTimeout(this._drawT); clearTimeout(this._fadeT); clearCooldown(this); this._clearWon(); } },
  methods: {
    _clearWon() { if (this._wonT) { clearTimeout(this._wonT); this._wonT = null; } },
    /** 判对后收起:刚交完的这一次等 750ms(原型),重进旧视图 / 减少动态直接收 */
    // VERDICT 1210-6(lead b12):判对后卡不收,题和作答都留着(玩完能回看);won 不再置真
    _armWon() {},
    _paintSide: paintSide,      // 纯算法出口,供单测
    _pairLines: pairLines,
    _lineFor: lineFor,
    _curveFor: curveFor,
    _canSubmit: canSubmit,

    /** 重画两列与角标。判错那一行不在这里撤:原型 match 改线只重画线(draw),api.bad 那一行照旧 2.2s 淡、2.7s 收(FEEDBACK 1210-B)。 */
    _paintPairs(pairs, selected, left, right, freshKey, selectedSide) {
      const l = left || toList(this.data.left);
      const r = right || toList(this.data.right);
      // ⚠️ pairs 只喂逻辑(拆线 / 提交)不渲染:进 data 就是死数据字段,放实例字段
      this._pairs = pairs;
      const side = selected ? (selectedSide || this._selectedSide || '') : '';
      this._selectedSide = side;
      this._pairedCount = pairs.length;   // 只给 onSubmit 自己读;视图不再用它(原型「确认连线」一直亮),所以不走 setData
      const leftRows = paintSide(l, 'l', pairs), rightRows = paintSide(r, 'r', pairs);
      const fresh = this.data.reducedMotion ? '' : (freshKey || '');
      this.setData({
        selected: selected,
        selectedSide: side,
        leftRows, rightRows,
        total: l.length,
        // z25 真机:判错那一块(✗ + 作者回复)把「确认连线」挤出屏外 —— 玩家一动手改连法就收起,按钮回到眼前(冷却条另算)
        verdict: this.data.verdict === 'inc' || this.data.verdict === 'no' ? '' : this.data.verdict,
      }, () => this._measureLines(fresh));
    },

    /** 量两列锚点再画线。新连的那条先以 0 长落地,下一拍放开,线就从左往右画出来(减弱动效时直接画全)。 */
    _measureLines(fresh) {
      const pairs = this._pairs || [];
      if (!pairs.length) { if (this.data.lines.length) this.setData({ lines: [] }); return; }
      if (typeof this.createSelectorQuery !== 'function') return;
      const q = this.createSelectorQuery();
      q.select('.ma__cols').boundingClientRect();
      q.selectAll('.ma__anchor').boundingClientRect();
      q.exec((res) => {
        const origin = res && res[0];
        const list = (res && res[1]) || [];
        if (!origin || !list.length) { this.setData({ lines: [] }); return; }
        const anchors = {};
        list.forEach((r) => { if (r && r.dataset && r.dataset.key) anchors[r.dataset.key] = r; });
        this._anchors = anchors; this._origin = origin;
        this.setData({ lines: pairLines(this._pairs, anchors, origin, fresh) });
        if (fresh) {
          clearTimeout(this._drawT);
          this._drawT = setTimeout(() => this.setData({ lines: pairLines(this._pairs, this._anchors, this._origin, '') }), 40);
        }
      });
    },

    onTapLeft(e) {
      if (this.data.passed || this.data.verdict === 'ok') return;
      const id = e.currentTarget.dataset.id;
      const row = this.data.leftRows.filter((r) => r.id === id)[0] || {};
      // 再点已配对的卡 = 取消(设计规格)。z25 真机:原来取消后什么都不亮、像点了没反应,要再点两下才换得了连法 ——
      // 现在取消后这张卡留在选中态(高亮);对面已选中一张时直接改连那张,一下换好
      if (row.badge) { this._relink(id, 'l'); return; }
      // 先点右列再点左列:直接配对
      if (this.data.selected && this._selectedSide === 'r') {
        const rightId = this.data.selected;
        const next = (this._pairs || [])
          .filter((p) => p[0] !== id && p[1] !== rightId)
          .concat([[id, rightId]]);
        this._paintPairs(next, '', null, null, id + '-' + rightId, '');
        return;
      }
      const same = this._selectedSide === 'l' && this.data.selected === id;
      this._selectedSide = same ? '' : 'l';
      this.setData({ selected: same ? '' : id, selectedSide: this._selectedSide });
    },
    onTapRight(e) {
      if (this.data.passed || this.data.verdict === 'ok') return;
      const id = e.currentTarget.dataset.id;
      const row = this.data.rightRows.filter((r) => r.id === id)[0] || {};
      if (row.badge) { this._relink(id, 'r'); return; }
      // 先点左列再点右列:配对
      if (this.data.selected && this._selectedSide === 'l') {
        const leftId = this.data.selected;
        // 左边若已连过别人、或右边被占着,先把旧线拆掉再连 —— 一一对应
        const next = (this._pairs || [])
          .filter((p) => p[0] !== leftId && p[1] !== id)
          .concat([[leftId, id]]);
        this._paintPairs(next, '', null, null, leftId + '-' + id, '');
        return;
      }
      // 支持先点右列选中,再点左列配对
      const same = this._selectedSide === 'r' && this.data.selected === id;
      this._selectedSide = same ? '' : 'r';
      this.setData({ selected: same ? '' : id, selectedSide: this._selectedSide });
    },
    /** 点了一张已配对的卡:拆掉它那条线;对面正选着一张就直接改连,否则它自己变成选中(高亮,下一下点对面就连上) */
    _relink(id, side) {
      const at = side === 'l' ? 0 : 1;
      const rest = (this._pairs || []).filter((p) => p[at] !== id);
      const other = this.data.selected && this._selectedSide && this._selectedSide !== side ? this.data.selected : '';
      if (other) {
        const pair = side === 'l' ? [id, other] : [other, id];
        this._paintPairs(rest.filter((p) => p[1 - at] !== other).concat([pair]), '', null, null, pair[0] + '-' + pair[1], '');
        return;
      }
      this._paintPairs(rest, id, null, null, '', side);
    },

    onSubmit() {
      // 已通过 / 在途提交不再交:防止连点烧次数或撞「已结束」
      if (this.data.verdict === 'ok' || this.data.passed || this.data.submitting || this.data.cooldownLeft > 0) return;
      // 原型:没连满点「确认连线」→ 红叉「还有没连上的」,2.2s 后淡掉。什么都不交(少一条服务端会整条打回),也不算一次作答
      if (!canSubmit(this._pairedCount || 0, this.data.total)) {
        if (!(this.data.total > 0)) return;
        clearTimeout(this._fadeT);
        this.setData({ verdict: 'inc', fbFade: false, fbSeq: this.data.fbSeq + 1 });   // 留着,连上下一条时才撤(_paintPairs)
        gkResult.judge(this, true);   // 原型 api.bad('还有没连上的'):一样 vibrate(60) + 红波,每点一次都重来
        return;
      }
      this.setData({ submitting: true });
      // ★ 只报玩家连的那些,不报对错 —— 对错在服务端
      this._submitted = true;
      this.triggerEvent('submit', { pairs: (this._pairs || []).map((p) => [p[0], p[1]]) });
    },
    onHint() { this.triggerEvent('hint'); },
    onClose() { this._configSignature = ''; this.triggerEvent('close'); },
  },
});
