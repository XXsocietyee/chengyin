// cy-playkit-branch · 分支剧情(原型真源:模板编辑页 v2 · playkit branch)
//
// 界面和问答一样,只是选项决定下一段,**不判对错**。所以这一屏没有正确答案、
// 没有「还能错几次」,只有限时 —— 给一个不会执行的次数开关比不给更坏。
//
// ★ 跳转表与得分不下发。玩家点了哪一条报给服务端,由它给下一步的正文与选项;
// 整棵树发到客户端等于把所有结局提前剧透。
//
// 走向用「第几步」不用步骤 ID:ID 要人自己保证不重不漏,序号是现成的,
// 而且填错了也只会跳到不存在的那一步、被当成结局收掉,不会白屏。

const reducedMotionBehavior = require('../../../../behaviors/reduced-motion.js');
const gkAnswer = require('../../utils/gk-answer.js');
const { toList } = require('../../utils/kit-list.js');

/* ⚠️ 这里原来有个 routeOf:客户端自己判「这条通向结局还是第几步」。
   删了 —— 走向只有服务端知道(下发的只有当前这一步,没有 nextStepId),
   客户端留着这份判断迟早和服务端分叉,而分叉的表现是「玩家看到的结局不是真结局」。
   现在壳只报选了哪一条,下一步由服务端给,是不是终点也由它说。 */

Component({
  behaviors: [reducedMotionBehavior, gkAnswer],
  properties: {
    show: { type: Boolean, value: false },
    title: { type: String, value: '' },
    body: { type: String, value: '' },
    options: { type: null, value: [] },   /* type:null:页面按点路径更新 playKit.kit.* 时 Array 型属性会被重置成 [](#298 / #314 / 守卫 sweep-1211);读的地方都过 toList */
    // 终点由服务端说了算(currentStep.terminal),不由客户端猜
    ended: { type: Boolean, value: false },
    writable: { type: Boolean, value: true },
    stepId: { type: String, value: '' },
    failureSeq: { type: Number, value: 0 },
    limitSeconds: { type: Number, value: 0 },
    remember: { type: String, value: '' },   // r17 #13「X会记住这件事」;空 = 不出
  },
  /* ⚠️ ended 是**属性**,内部要用的那份叫 isEnd —— observer 监听它、内部又写它
     会自己触发自己,死循环把运行时打挂,而且一条错都不报。 */
  /* F04:chosen = 确认前选中的那一条(可以换);picked = 已确认、等服务端给下一步(锁住) */
  // L02-147(业主 2026-11-24 默认 A):永远不显示的「结局 / 你选了」反馈块连同 feedback 字段删掉
  /* opts / optCount:options 可能以 {0:…} 对象进来,WXML 不读 .length(读了「确认」整个不出) */
  data: { isEnd: false, picked: -1, chosen: -1, opts: [], optCount: 0 },
  observers: {
    options: function (options) { options = toList(options);
      const opts = toList(options);
      /* 业主 12-14:圣诞颂歌「跟哪个幽灵走」是一个时刻,不是两行字 —— 两条都是「跟…之灵」时画成两张幽灵卡(年份 + 徽章字) */
      const ghosts = opts.length === 2 && opts.every((o) => /之灵/.test(String(o && o.t))) ? opts.map((o) => {
        const t = String(o.t);
        return { year: (t.match(/(\d{4})/) || [])[1] || '', name: (t.match(/^(跟.+?之灵)/) || [])[1] || t, glyph: /过去/.test(t) ? '页' : '灯', sub: t };
      }) : null;
      this.setData({ opts, optCount: opts.length, ghosts });
    },
    'show, body, ended, writable, stepId, failureSeq': function (show) {
      if (!show) return;
      const ended = !!this.data.ended;
      this.setData({ isEnd: ended, picked: -1, chosen: -1 });
      /* 走到终点就是走完了 —— 分支不判对错,一律按通过收。
         这一句要在 begin() 之前:begin 会把上一局的判定屏清掉。 */
      if (ended) {
        const stage = this.selectComponent('#cy-play-stage');
        // FEEDBACK 1210-A:原型 branch 终点是 api.done(不震、不扫波、不出 ✓);neutral 不出行,noHaptic 不震(重进结局也不震)
        if (stage) stage.win(this.data.body || '', { neutral: true, noHaptic: true });
        return;
      }
      const stage = this.selectComponent('#cy-play-stage');
      if (stage) stage.begin();
    },
  },
  methods: {

    /* F04(照 Duolingo):点选项只是选中,确认前可以换;按「确认选择」才报给服务端。 */
    onPick(e) {
      if (this.data.isEnd || this.data.writable === false || this.data.picked >= 0) return;
      const i = Number(e.currentTarget.dataset.i);
      if (!toList(this.data.options)[i]) return;
      this.setData({ chosen: i });
      // 只有一条(如反馈段的「继续」)时没有可改的选择,点它就是确认
      if (toList(this.data.options).length === 1) { this.onConfirm(); return; }
    },
    onConfirm() {
      if (this.data.isEnd || this.data.writable === false || this.data.picked >= 0) return;
      const i = this.data.chosen;
      const opt = toList(this.data.options)[i];
      if (!opt) return;
      /* 确认就锁住,等服务端给下一步。不锁的话手快的人能连点两次,
         而第二次会带着上一步的 id 发出去 —— 服务端那边是「当前步骤没有这个选项」。 */
      this.setData({ picked: i });
      this.triggerEvent('choose', { index: i, optionId: opt.id || '' });
    },

    /** 原型 branch 终点「就这样」→ api.done:台面已经记过通过(self-result 不盖判定屏),这里走台面那一下「继续」 */
    onEndTap() {
      const stage = this.selectComponent('#cy-play-stage');
      if (stage && typeof stage.onStageTap === 'function') stage.onStageTap();
    },
    onVerdict(e) { this.triggerEvent('verdict', e.detail); },
    onClose() { this.triggerEvent('close'); },
  },
});
