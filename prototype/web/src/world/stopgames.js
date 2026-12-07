/* ===== More game types at the real stops. Each theme swaps 2–3 of its quiz stops for a different, fitting game.
   Every fact below is rearranged from that theme's own text (chapter text, stop story, quiz options / feedback,
   hints, 延伸阅读) — nothing new is added. The stop keeps its place and name; only the game changes.
   The stop is still kit.type 'qa' underneath, so the compass prelude, scoring (S.right / S.wrong / st._wrong),
   stamps, stats and the stop flow all run unchanged. ===== */
(function () {
  const SG = {
    /* 一猫三主 */
    '9914601': {
      '9914622': {key: 'hangman', title: '补出永嘉路 1943 年以前的老名字', data: {word: '西爱咸斯路', given: [4], pool: '霞斯飞西当森爱福咸贝开'.split('')}},
      '9914626': {key: 'match', title: '抬头看行道树：把树名和它的样子连起来', data: {pairs: [['悬铃木', '枝头垂着小铃铛似的球果'], ['银杏', '叶像小扇子，秋天满树金黄'], ['香樟', '常绿，叶子小而有清香'], ['白玉兰', '上海市花，春天开大朵白花']]}},
      '9914627': {key: 'qaText', title: '抬头看牌楼：“步高里”旁刻着的建成年份是？', lead: '填四位数字', data: {answers: ['1930'], hint: '牌楼正中上方刻着四位阿拉伯数字年份，是 20 世纪 30 年代的第一年'}},
    },
    /* 迟到情书 */
    '9913301': {
      '9913322': {key: 'match', title: '核对单：把门牌号和老银行旧址连起来', data: {pairs: [['80 号', '横滨正金银行'], ['82 号', '汇丰银行'], ['90 号', '花旗银行'], ['151–153 号', '渣打银行'], ['165 号', '太古洋行']]}},
      '9913328': {key: 'classify', title: '这条街上的银行，哪些是“北四行”，哪些是外资？', data: {bins: ['北四行', '外资银行'], items: [['盐业银行', 0], ['汇丰银行', 1], ['金城银行', 0], ['花旗银行', 1], ['中南银行', 0], ['渣打银行', 1], ['大陆银行', 0], ['横滨正金银行', 1]]}},
      '9913329': {key: 'qaText', title: '海河一封河、轮船停航，寄往南方的信只能改走什么路？', lead: '两个字', data: {answers: ['陆路'], hint: '不走水路了，邮差改骑马或步行一站站接力'}},
    },
    /* 七封信 */
    '9913601': {
      '9913622': {key: 'hangman', title: '电报按字算钱：替学徒拍那封六个字的平安电报', data: {word: '平安抵沪勿念', given: [], pool: '需沪念挂平家达勿安抵'.split('')}},
      '9913623': {key: 'sort', title: '替老分拣师傅排一排：近代邮政怎么从海关里长出来', lead: '从早到晚', data: {items: ['赫德出任中国海关总税务司', '海关试办邮政，印行“大龙”邮票', '光绪帝批准开办大清邮政', '在华“客邮”撤销']}},
      '9913625': {key: 'match', title: '抬头看钟楼群像：把神和他的身份连起来', data: {pairs: [['赫耳墨斯', '手持双蛇翼杖的信使'], ['厄洛斯', '爱神'], ['阿佛洛狄忒', '美神'], ['波塞冬', '扛着三叉戟管大海']]}},
    },
    /* 爷爷的画 */
    '9914001': {
      '9914023': {key: 'sort', title: '大井巷一带的老物件，按年代从早到晚排', data: {items: ['钱塘第一井开凿（相传）', '张小泉剪刀创始（相传）', '胡庆余堂筹建', '鼓楼照原样重建']}},
      '9914027': {key: 'qaText', title: '石壁上的纪年“绍兴二十年”，换成公元是哪一年？', lead: '填四位数字', data: {answers: ['1150'], hint: '“绍兴”是宋高宗的年号，始于 1131 年（绍兴元年）'}},
      '9914029': {key: 'hangman', title: '纸鸦上的三个空格：老杭州嘴边的吴山别名', data: {word: '城隍山', given: [], pool: '桥隍御井城断山龙街'.split('')}},
    },
    /* 旧物罢工 */
    '9914301': {
      '9914324': {key: 'sort', title: '把武夷路这四十年的更新年表理顺', lead: '从早到晚', data: {items: ['飞乐音响向社会公开发行股票“小飞乐”', '纽交所董事长范尔霖来沪，获赠一张“小飞乐”', '155 号老电表厂房开始城市更新', '155 号老厂房向街角敞开']}},
      '9914325': {key: 'classify', title: '对着小灯的条件，哪份新工作能接？', lead: '小灯的条件：每次连续工作不超过两小时；开工前写明结束时间；到点自己决定关灯。三条都满足才接。', data: {bins: ['能接', '退回'], items: [['甲 · 应援背景灯 18:00–23:00，到点自己关', 1], ['乙 · 阅读桌照明 19:00–20:30，到点自己关', 0], ['丙 · 画画直播灯 20:00 开始，主播说收工才关', 1], ['丁 · 夜市修补摊照明 21:00–22:45，到点自己关', 0]]}},
    },
  };
  const specOf = n => { if (!n || typeof S === 'undefined' || !S || !S.g) return null; const t = SG[S.g.id]; if (!t) return null;
    const st = S.stops.find(x => x.n === n); return st && n.kit && n.kit.type === 'qa' ? t[st.nid] || null : null; };
  const driving = () => typeof window.__drv === 'string' && /^running/.test(window.__drv);

  /* the stop's game key: the base playStop and the compass prelude both read it */
  const _kitKeySG = kitKey;
  kitKey = function (n) { const sp = specOf(n); return sp ? sp.key : _kitKeySG(n); };

  /* the base playStop hands the quiz data to a shell; for a swapped stop, hand over this stop's own game instead */
  function swap(args) {
    const [key, data] = args; if (!data || !data.onBad || !data.options || typeof S === 'undefined' || !S) return null;
    const st = S.stops.find(x => x.n.kit.options === data.options); const sp = st && specOf(st.n); if (!sp || sp.key !== key) return null;
    const run = KIT[key];
    KIT[key] = function (box, d, api) { KIT[key] = run;
      const api2 = {ok: api.ok, done: api.done, bad: (...a) => { S.wrong++; st._missed = true; st._wrong = (st._wrong || 0) + 1; api.bad(...a); }};
      if (sp.lead) { const t = box.querySelector('.gk__t'), l = h('div', {class: 'sub sg-lead', text: sp.lead}); t ? t.after(l) : box.append(l); }
      run(box, d, api2);
      /* the automated playthrough cannot read these games: give it the shell's ordinary way on */
      if (driving()) box.append(h('div', {class: 'acts sg-skip'}, sbtn('就这样', () => { st._missed = true; api.done('已到达 · ' + (KIT_LABEL[key] || key)); }, 'sec w')));
      box.classList.add('sg'); };
    return [key, {...sp.data}, sp.title];
  }
  const _inlineSG = inlineShell;
  inlineShell = function (key, data, title, onDone, host) { const s = swap(arguments); return s ? _inlineSG(s[0], s[1], s[2], onDone, host) : _inlineSG.apply(this, arguments); };
  const _popSG = popShell;
  popShell = function (key, data, title, onDone) { const s = swap(arguments); return s ? _popSG(s[0], s[1], s[2], onDone) : _popSG.apply(this, arguments); };

  window.STOP_GAMES = SG;
})();
