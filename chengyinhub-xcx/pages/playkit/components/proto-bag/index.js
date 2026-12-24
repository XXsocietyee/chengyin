// proto-bag:玩家背包弹窗的内容(2026-12-07 原型 1:1 —— prototype/web/src/world/stats.js openBag 的 .bag2、
// stats.js statsStrip 的读数卡、stamps.js 的徽章行;样式取 games.css / popskin.css 的计算值,390 宽稿 ×750/390 换 rpx)。
// 外壳是本组件里的 proto-sheet(从顶栏背包按钮长出来,材质跟外观)。顶行「背包 + 关闭」、三格读数卡、
// 本外观的徽章行(星尘星图徽章 / 纸本邮票 / 末世天气徽章 / 城市车票)、分段页签(选中块滑动)、物品格、待领取、空态、
// 物品详情(在同一张弹窗里换内容,高度跟着走)。线索 / 任务两页和归零、报错等提示仍是页面自己的 WXML,经具名 slot 放进来,
// 事件照旧落到页面方法上。数值、物品、动作结果全部来自服务端回读(themeBag),这里不算任何东西。
// 事件:close · tab {key} · action {operation, id}(页面 onThemeBagAction)· arterror {i}(页面 onThemeItemArtError)
const reducedMotionBehavior = require('../../../../behaviors/reduced-motion.js');
const { tabDirection } = require('../../../../behaviors/content-fit.js');
const { haptic } = require('../../../../utils/motion.js');
const { motionScale } = require('../../../../utils/motion-scale.js');
const { hostPage, pressOriginBehavior } = require('../../../../components/proto-pop/origin.js');
const { isDice, lookKind, inkUrl } = require('../../../../components/proto-pop/deckle.js');

// 读数卡:原型 hp / sta / luck 三格,图标与色(games.css .stats__c--*)按 key 认,其余属性用星
const STAT_ORDER = { hp: 0, stamina: 1, sta: 1, luck: 2 };
const STAT_IC = { hp: 'hp', stamina: 'sta', sta: 'sta', luck: 'luck' };
// stats.js STAT_IC 三枚图标与 games.css 的填色
const STAT_FILL = { hp: '#FF453A', sta: '#FFD60A', luck: '#34C759' }; /* ds-ok 原型 .stats__c--hp/sta/luck svg 填色 */
const STAT_PATH = { hp: 'M12 20.5s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.6a4.3 4.3 0 0 1 7.5 2.7c0 5.6-7.5 10.2-7.5 10.2z', sta: 'M13.5 2.5 5 13.5h5.5L9.5 21.5 19 10h-6z', luck: 'M12 3l2.4 5.6 6.1.6-4.6 4 1.4 6-5.3-3.2L6.7 19.2l1.4-6-4.6-4 6.1-.6z' };
// stamps.js STAMP_KIND:一种外观一种收藏
const STAMP_KIND = {
  paper: { noun: '路上的邮票', unit: '枚', aria: '邮票' },
  stardust: { noun: '星图徽章', unit: '枚', aria: '星图徽章' },
  survival: { noun: '天气徽章', unit: '枚', aria: '天气徽章' },
  cyber: { noun: '一路的车票', unit: '张', aria: '车票' },
};
// 红配色的天气徽章是雨(stamps.js pinEl 回落表 red:'rain',用下面的 PIN_IC.rain)。气候参数 SAND 不在这里改。
const WEATHER_OF = { yellow: 'clear', blue: 'snow', default: 'storm', red: 'rain', white: 'fog' };
const PIN_NAME = { clear: '晴', snow: '雪', storm: '雷暴', rain: '雨', fog: '雾' };
const PIN_SKY = { clear: ['#3E72B0', '#5A8DC6', '#7CAEE0'], snow: ['#AFC4DF', '#7D93AF', '#5C7390'], storm: ['#5D707D', '#3A4851', '#2E3A44'], rain: ['#7B8FA3', '#3E4D5C', '#2A3740'], fog: ['#D7D1C4', '#BDB9AE', '#8A8F8A'] }; /* ds-ok 原型 stamps.js PIN_SKY 天色 */
/* 掷骰的末世主题:徽章釉色用网页天色那一份(weather.js WX[k].sky),同 pages/play/utils/proto-world.js WX */
const DICE_SKY = { clear: ['#2D5A9C', '#4E7DBC', '#A6C0E2'], snow: ['#AFC4DF', '#7D93AF', '#5C7390'], storm: ['#1A2233', '#10172A', '#090D18'], rain: ['#7C98B6', '#557290', '#3D566F'], fog: ['#BDB9AE', '#C1C5C4', '#7B8784'] }; /* ds-ok 原型天色 */
const W = 'white';
const PIN_IC = {
  clear: '<g fill="' + W + '"><circle cx="24" cy="24" r="8.5"/></g><g stroke="' + W + '" stroke-width="3" stroke-linecap="round"><path d="M24 5v5M24 38v5M5 24h5M38 24h5M10.6 10.6l3.5 3.5M33.9 33.9l3.5 3.5M37.4 10.6l-3.5 3.5M14.1 33.9l-3.5 3.5"/></g>',
  snow: '<g stroke="' + W + '" stroke-width="2.8" stroke-linecap="round" fill="none"><path d="M24 6v36M8.4 15l31.2 18M8.4 33l31.2-18M19 9l5 4 5-4M19 39l5-4 5 4M9 21l6-1-2-6M39 27l-6 1 2 6M39 21l-6-1 2-6M9 27l6 1-2 6"/></g>',
  storm: '<path fill="' + W + '" d="M14 30h21a7 7 0 0 0 .7-14A10.5 10.5 0 0 0 15.6 18 6 6 0 0 0 14 30z"/><path fill="#FFD54A" d="M25 26l-6 10h5l-3 9 9-12h-5l3-7z"/>', /* ds-ok 原型雷暴闪电 */
  rain: '<path fill="' + W + '" d="M14 28h21a7 7 0 0 0 .7-14A10.5 10.5 0 0 0 15.6 16 6 6 0 0 0 14 28z"/><g stroke="' + W + '" stroke-width="2.6" stroke-linecap="round"><path d="M17 33l-2 6M24 33l-2 6M31 33l-2 6"/></g>',
  fog: '<path fill="' + W + '" d="M14 24h21a7 7 0 0 0 .7-14A10.5 10.5 0 0 0 15.6 12 6 6 0 0 0 14 24z"/><g stroke="' + W + '" stroke-width="2.8" stroke-linecap="round"><path d="M9 30h30M13 36h24M17 42h16"/></g>',
};

const svgUri = (svg) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
const STAT_SRC = {};
Object.keys(STAT_PATH).forEach((k) => { STAT_SRC[k] = svgUri('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="' + STAT_FILL[k] + '" d="' + STAT_PATH[k] + '"/></svg>'); });
// core.js rng:同一站永远画同一片星座
function rng(seed) { let a = seed >>> 0 || 1; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
/** stamps.js tokEl 的小号(已落定:连线画完、星点亮起;小号不画外圈字) */
function tokSky(i, name) {
  const r = rng(i * 977 + String(name || '').length * 131 + 7), n = 5 + (r() * 3 | 0), pts = [], a0 = r() * 6.28;
  for (let k = 0; k < n; k++) { const a = a0 + k / n * 5.6 + (r() - 0.5) * 0.5, rad = 10 + r() * 22; pts.push([50 + Math.cos(a) * rad, 50 + Math.sin(a) * rad * 0.92]); }
  const f = (v) => v.toFixed(1), m = pts[(n / 2) | 0];
  const d = 'M' + pts.map((p) => f(p[0]) + ' ' + f(p[1])).join('L');
  const br = 'M' + f(m[0]) + ' ' + f(m[1]) + 'L' + f(50 + (r() - 0.5) * 12) + ' ' + f(50 + (r() - 0.5) * 12);
  const stars = pts.map((p, k) => '<circle cx="' + f(p[0]) + '" cy="' + f(p[1]) + '" r="' + f(k === 0 ? 2.1 : 0.9 + r() * 1) + '" fill="' + W + '"/>').join('');
  let dust = '';
  for (let k = 0; k < 14; k++) { const a = r() * 6.28, rr = r() * 34; dust += '<circle cx="' + f(50 + Math.cos(a) * rr) + '" cy="' + f(50 + Math.sin(a) * rr) + '" r="' + (0.25 + r() * 0.35).toFixed(2) + '" fill="rgba(255,255,255,' + (0.35 + r() * 0.4).toFixed(2) + ')"/>'; }
  const line = 'fill="none" stroke="rgba(255,255,255,.86)" stroke-width=".6" stroke-linecap="round" stroke-linejoin="round"';
  return svgUri('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">' + dust + '<path ' + line + ' d="' + d + '"/><path ' + line + ' d="' + br + '"/>' + stars + '</svg>');
}

/** 背包材质:作者单选了背包款式(look-bag--<款>,theme-look SKINS)用那一款,否则跟随风格 */
function bagSkin(lookClass) { const m = /look-bag--(stardust|paper|survival|cyber)\b/.exec(String(lookClass || '')); return m ? m[1] : ''; }
/** 交给 proto-sheet 的类:去掉弹窗款式(背包不跟弹窗走),设了背包款式就借 look-pop-- 通道把材质交给它 */
function bagSheetLook(lookClass) { const k = bagSkin(lookClass); return String(lookClass || '').replace(/\s*look-pop--\w+/g, '') + (k ? ' look-pop--' + k : ''); }
function lookFamily(lookClass) {
  const skin = bagSkin(lookClass); if (skin) return skin;
  const c = ' ' + String(lookClass || '') + ' ';
  if (c.indexOf(' look--stardust ') >= 0) return 'stardust';
  if (c.indexOf(' look--survival ') >= 0) return 'survival';
  if (c.indexOf(' look--cyber ') >= 0) return 'cyber';
  return 'paper';   // stamps.js stampFam():认不出的外观发邮票
}
function lookPalette(lookClass) { const m = /look-palette--([a-z]+)/.exec(String(lookClass || '')); return m ? m[1] : 'default'; }

/** 数组或类数组对象(经页面 → 组件属性转一手时,嵌套数组可能以 {0:…,1:…} 进来,Array.isArray 为假)→ 真数组。
 *  proto/pop-geometry-1208:原来直接 Array.isArray 判,类数组被当成空 —— 背包读数卡三格全是「—」、邮票「0 / 0 枚」。 */
function toList(v) {
  if (Array.isArray(v)) return v;
  if (!v || typeof v !== 'object') return [];
  return Object.keys(v).filter((k) => /^\d+$/.test(k)).sort((a, b) => a - b).map((k) => v[k]);
}

/** 走完的站 → 本外观的收藏(stamps.js stampEl(st, true));圣诞配色另有自己的徽章(xmas 车道),这里不发 */
function stampModel(nodes, lookClass, city) {
  const list = toList(nodes);
  const fam = lookFamily(lookClass), pal = lookPalette(lookClass), kind = STAMP_KIND[fam];
  const chapters = [];
  list.forEach((n) => { const k = n && n.chapterId != null ? String(n.chapterId) : ''; if (chapters.indexOf(k) < 0) chapters.push(k); });
  const weather = PIN_IC[WEATHER_OF[pal]] ? WEATHER_OF[pal] : 'storm';
  const sky = (isDice(lookClass) ? DICE_SKY : PIN_SKY)[weather];
  const rows = [];
  list.forEach((n, i) => {
    if (!n || !n.done || n.skipped) return;
    const name = String(n.name || '').slice(0, 12), no = 'No.' + String(i + 1).padStart(2, '0');
    const row = { key: String(n.id != null ? n.id : i), name, no, pic: n.photo || n.imgUrl || '', city: String(city || '') };
    if (fam === 'stardust') row.sky = tokSky(i, n.name);
    else if (fam === 'cyber') row.line = chapters.indexOf(n && n.chapterId != null ? String(n.chapterId) : '') + 1;
    rows.push(row);
  });
  return {
    fam, kind, rows, total: list.length, hidden: pal === 'xmas',
    weather, weatherName: PIN_NAME[weather],
    pinStyle: '--s0:' + sky[0] + ';--s1:' + sky[1] + ';--s2:' + sky[2],
    pinIc: svgUri('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48">' + PIN_IC[weather] + '</svg>'),
  };
}

/** themeBag.valueRows → 三格读数卡(原型顺序:生命值 / 体力 / 幸运值) */
function statModel(rows, names) {
  const list = toList(rows).filter(Boolean).slice().sort((a, b) => (a.key in STAT_ORDER ? STAT_ORDER[a.key] : 9) - (b.key in STAT_ORDER ? STAT_ORDER[b.key] : 9)).slice(0, 3).map((r) => {
    const v = Number(r.value) || 0, m = Number(r.max) > 0 ? Number(r.max) : 0;
    const p = m ? Math.max(0, Math.min(1, v / m)) : 1;
    const ic = STAT_IC[r.key] || 'luck';
    return { key: r.key, ic, src: STAT_SRC[ic], name: r.name, value: v, max: m, p: p.toFixed(3), low: m > 0 && p <= 0.25 };
  });
  /* 原型 stats.js statsStrip:背包顶上恒有三格(生命值 / 体力 / 幸运值)。这条线没开的那一项也占一格,数值写「—」、条是空的 —— 不编数字。 */
  if (names !== undefined) {
    const n = names || {};
    [['hp', n.hp || '生命值'], ['stamina', n.stamina || '体力'], ['luck', n.luck || '幸运值']].forEach(([key, name]) => {
      if (list.length >= 3 || list.some((r) => STAT_IC[r.key] === STAT_IC[key])) return;
      list.push({ key, ic: STAT_IC[key], src: STAT_SRC[STAT_IC[key]], name, value: '—', max: 0, p: '0', low: false, off: true });
    });
    list.sort((a, b) => (a.key in STAT_ORDER ? STAT_ORDER[a.key] : 9) - (b.key in STAT_ORDER ? STAT_ORDER[b.key] : 9));
  }
  return list;
}

/** 格子:有容量按容量画(最多 24 格,原型 6 格);没有容量按件数补满整行,至少两行 */
function slotModel(items, capacity) {
  const n = (items || []).length, cap = Number(capacity) || 0;
  const total = cap > 0 && cap <= 24 ? Math.max(cap, n) : Math.max(6, Math.ceil(n / 3) * 3);
  const out = [];
  for (let i = n; i < total; i++) out.push(i);
  return out;
}

const SH_CAMERA_ART = 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/xfer-20261207/xmas/camera-3d.png';
/** 圣诞颂歌六格 → 背包格子 / 详情同一形状(效果:钥匙 / 收藏;来自:拾到的地方 · 时间);上海线首位配发 3D 胶片相机 */
function carolSlots(carol, city) {
  const list = toList(carol && carol.bag).map((it) => ({ id: it.id, name: it.name, carol: true, delay: it.delay, content: it.line, disabledReason: it.hint || '',
    effectText: it.kind === 'key' ? '钥匙' : '收藏', slotCost: 1, from: it.from || '路上', canDiscard: it.kind !== 'key', canUse: false }));
  if (carol) {   // 2026-12-18:每条圣诞颂歌路线都配相机拍 5 棵圣诞树
    list.unshift({ id: 'sh-camera', name: '胶片相机', art: SH_CAMERA_ART, content: '在这一带看到圣诞树就取出来拍，集齐 5 棵、走完全程，截图圣诞树合集，小红书私信「城⁠瘾」参加千元抽奖（1 月 3 日抽出 1 位）。',
      disabledReason: '', effectText: '拍圣诞树', slotCost: 0, from: '开局配发', canDiscard: false, canUse: true });
  }
  return list;
}
if (typeof Component === 'function') Component({
  options: { multipleSlots: true },
  behaviors: [reducedMotionBehavior, pressOriginBehavior],
  properties: {
    bag: { type: Object, value: null },
    tab: { type: String, value: 'items' },
    tabs: { type: null, value: [] },   /* 类型不限:视图层把数组递成类数组时,声明 Array 会被框架重置成 [],到不了 toList */
    lookClass: { type: String, value: '' },
    nodes: { type: null, value: [] },  /* 同上:声明 Array 时类数组被重置成 [] —— 邮票「0 / 0」 */
    city: { type: String, value: '' },
    busy: { type: Boolean, value: false },
    show: { type: Boolean, value: false },
    anchor: { type: String, value: '.ptb-bag' },
    sheetTop: { type: Number, value: 0 },
    carol: { type: Object, value: null },   /* 圣诞颂歌边走边拾的六格(carol-pick 的 bag 事件,carol-items.view):有它就由它占「物品」页 */
  },
  data: { sheetLook: '', stats: [], stamps: null, counts: { items: 0, pending: 0, stamps: 0, empty: true, pips: false }, empties: [], pips: [], gridItems: [], tabIndex: 0, detail: null, enter: '', sheetOn: false, sheetOut: false, fly: null, flyPhase: 'drop', flyTo: '', ms: 1, dice: '', inkA: '', inkB: '' },
  observers: {
    'bag, lookClass, nodes, city': function (bag, lookClass, nodes, city) {
      const carol = this.data.carol;
      const b = carol ? Object.assign({}, bag, { items: carolSlots(carol, city), capacity: carol.cap, used: carol.used }) : (bag || {});
      const items = toList(b.items);
      const cap = Number(b.capacity) || 0, used = carol ? toList(carol.found).length : Number(b.used) || 0;
      const pips = [];
      if (cap > 0 && cap <= 24) for (let i = 0; i < cap; i++) pips.push({ k: i, on: i < used });
      const detail = this.data.detail && items.find((it) => it.id === this.data.detail.id) || null;
      const stamps = this.data.dice && this.data.sheetOn && !this.data.show ? this.data.stamps : stampModel(nodes, lookClass, city);   // 掷骰局收起时整张还在:页面这时已经不给 nodes,留着收藏那一行,卡不塌
      const pendingN = toList(b.pendingRows).length;
      /* DevTools r7:本项目 WXML 里 {{arr.length}} 在视图层取不到(渲染为空、判为假),件数与「有没有」都在这里算好 */
      this.setData({ sheetLook: bagSheetLook(lookClass), stats: statModel(b.valueRows, b.names || null), stamps, empties: slotModel(items, cap), pips, detail, gridItems: items,
        counts: { items: items.length, pending: pendingN, stamps: stamps && Array.isArray(stamps.rows) ? stamps.rows.length : 0, found: used, empty: !items.length && !pendingN, pips: pips.length > 0 } });
    },
    lookClass(v) {   // 开了掷骰才有值;不带时节点和样式同原来
      const dice = isDice(v) ? lookKind(bagSheetLook(v)) : '', ink = (pri) => (dice === 'paper' ? 'background-image:' + inkUrl(160, 50, pri ? 7 : 3, v, pri) : '');
      this.setData({ dice, inkA: ink(false), inkB: ink(true) });
    },
    show(v) { if (this._attached) this._syncSheet(!!v); },
    carol() { this.setData({ bag: this.data.bag }); },   /* 圣诞颂歌六格变了:按同一个 bag 观察器重算格子 */
    'tab, tabs': function (tab, tabs) {
      const i = Math.max(0, toList(tabs).findIndex((t) => t && t.key === tab));
      // 三页都留在树上(换页不拆节点)。换页的滑入与卡高由页面先调本组件的 contentWillChange(见下)。
      this.setData({ tabIndex: i });
    },
  },
  methods: {
    noop() {},
    onClose() { this.triggerEvent('close'); },
    onTab(e) {
      const key = e.currentTarget.dataset.key;
      if (this.data.detail) this.setData({ detail: null });
      if (key && key !== this.data.tab) this.triggerEvent('tab', { key });
    },
    /** stats.js morphH:新内容从方向一侧 26px 处淡入(只动 transform / opacity);高度由 proto-sheet 的 sheetFit 滑过去 */
    _slide(dir) {
      if (this.data.reducedMotion) return;
      clearTimeout(this._enterT);
      this.setData({ enter: dir });
      this._enterT = setTimeout(() => this.setData({ enter: '' }), 34);
    },
    /* 卡里的内容要换(页面 changeThemeBackpackTab 经 announceContentChange(this, '#tb-sheet', dir) 调到这里,详情进出自己调):
     * 先让底部卡记下当前高度(proto-sheet.contentWillChange → morph.wxs sheetFit),内容一换卡高就滑过去(原型 .bag2.morph .55s,不回弹);
     * 新内容从切换方向一侧 26px 处横向滑入(原型 bagInR / bagInL)。 */
    contentWillChange(dir) {
      if (!this.data.sheetOn || this.data.sheetOut) return false;
      const sheet = typeof this.selectComponent === 'function' ? this.selectComponent('#pbSheet') : null;
      const ok = !!(sheet && typeof sheet.contentWillChange === 'function' && sheet.contentWillChange());
      if (dir) this._slide(dir > 0 ? 'r' : 'l');
      return ok;
    },
    onStats() { this.triggerEvent('stats'); },   /* 原型 statsStrip onclick → charCard「我的状态」 */
    _morph(dir) { this.contentWillChange(dir); },   /* 原型 openBag 的详情 / 返回不震动 */
    openItem(e) {
      const items = toList(this.data.carol ? this.data.gridItems : this.data.bag && this.data.bag.items);   /* 嵌套数组可能以 {0:…} 进来,没有 .find */
      const item = items.find((it) => it.id === e.currentTarget.dataset.id);
      if (!item) return;
      this._morph(1);
      this.setData({ detail: item });
    },
    backToBag() { if (!this.data.detail) return; this._morph(-1); this.setData({ detail: null }); },
    onAction(e) {
      const d = e.currentTarget.dataset;
      if (this.data.busy || !d.operation) return;
      if (d.operation === 'KEEP') return this.backToBag();
      if (d.operation === 'USE' && d.id === 'sh-camera') { this.setData({ detail: null }); this.triggerEvent('camera', {}); return; }   // 1.06 业主:背包里的胶片相机「使用」= 打开取景
      const carolItem = this.data.detail && this.data.detail.carol;
      if (this.data.detail) this.setData({ detail: null });
      if (carolItem) { this.triggerEvent('carol', { id: d.id }); return; }   /* 圣诞颂歌:丢弃交给 carol-pick(丢下也算找到过;钥匙没有丢弃) */
      this.triggerEvent('action', { operation: d.operation, id: d.id });
    },
    onArtError(e) { this.triggerEvent('arterror', { i: Number(e.currentTarget.dataset.i) }); },
    onPendingArtError(e) { this.setData({ ['bag.pendingRows[' + Number(e.currentTarget.dataset.i) + '].art']: '', ['bag.pendingRows[' + Number(e.currentTarget.dataset.i) + '].image']: '' }); },   /* 掷骰局待领取的图没取到:回落字块 */
    /* 页面 show 变假时先收回按钮,再卸卡。减少动效直接卸。 */
    _syncSheet(open) {
      clearTimeout(this._sheetT);
      if (open) { this.setData({ sheetOn: true, sheetOut: false }); return; }
      if (!this.data.sheetOn) return;
      if (this.data.reducedMotion) { this.setData({ sheetOn: false, sheetOut: false }); return; }
      this.setData({ sheetOut: true });
      this._sheetT = setTimeout(() => {
        if (!this._attached || this.data.show) return;
        this.setData({ sheetOn: false, sheetOut: false });
      }, 380 * this.data.ms);
    },
    _readReadingBig() {
      let on = false;
      try { on = typeof wx !== 'undefined' && wx.getStorageSync('play.readingBig') === true; } catch (e) { return; }
      const page = hostPage(this);
      if (!page || !page.data || page.data.readingBig === on || typeof page.setData !== 'function') return;
      this._readPage = page;
      this._readPage.setData({ readingBig: on });
    },
    /* 走完一站:收藏落到屏幕中间,盖印,再缩向顶栏背包。页面在 onComplete / _completePreviewNode 调 issueThemeCollectible。 */
    issueCollectible(node) {
      if (!node || node.skipped || this.data.fly) return false;
      const id = node.id != null ? node.id : node.nodeId;
      const key = String(id != null ? id : (node.name || node.title || ''));
      if (!key || (this._flown && this._flown[key])) return false;
      const copy = Object.assign({}, node, {
        id: id != null ? id : node.id,
        name: node.name || node.title || '',
        done: true,
        skipped: false,
        photo: node.photo || node.imgUrl || node.image || node.cover || '',
      });
      /* 背包关着时宿主只递 nodes=[](theme-backpack.wxml),号码 / 线路要按整条路线算:回落到页面上的 nodes */
      let list = toList(this.data.nodes).slice();
      if (!list.length) { const page = hostPage(this); list = toList(page && page.data && page.data.nodes).slice(); }
      const idx = list.findIndex((n) => n && (n.id === copy.id || n.nodeId === copy.id));
      if (idx >= 0) list[idx] = Object.assign({}, list[idx], copy);
      else list.push(copy);
      const model = stampModel(list, this.data.lookClass, this.data.city);
      if (!model || model.hidden) return false;
      const row = model.rows.find((r) => r.key === key) || model.rows[model.rows.length - 1];
      if (!row) return false;
      this._flown = this._flown || {};
      this._flown[key] = true;
      clearTimeout(this._flyT);
      const fly = { fam: model.fam, pinStyle: model.pinStyle, pinIc: model.pinIc, weatherName: model.weatherName, key: row.key, name: row.name, no: row.no, pic: row.pic, city: row.city, sky: row.sky || '', line: row.line || 1 };
      if (this.data.reducedMotion) {
        this.setData({ fly, flyPhase: 'marked', flyTo: '' });
        haptic({ type: 'light', reducedMotion: true });
        this._flyT = setTimeout(() => this._flyEnd(), 1400);
        return true;
      }
      this.setData({ fly, flyPhase: 'drop', flyTo: '' });
      this._flyT = setTimeout(() => {
        if (!this._attached) return;
        this.setData({ flyPhase: 'in' });
        this._flyT = setTimeout(() => {
          if (!this._attached) return;
          this.setData({ flyPhase: 'marked' });
          haptic({ type: 'light', reducedMotion: false });
          this._flyT = setTimeout(() => this._flyToBag(), 1430);
        }, 520);
      }, 32);
      return true;
    },
    flyCarol(item) {
      if (!this._attached || this.data.reducedMotion || this.data.fly || !item) return;
      const fly = { id: item.id, name: item.name, carol: true, start: 'left:' + item.x + 'px;top:' + item.y + 'px;' };
      this.setData({ fly, flyPhase: 'picked', flyTo: '' }, () => this._flyToBag());
    },
    _flyToBag() {
      if (!this._attached) return;
      const page = hostPage(this);
      const go = (dx, dy) => {
        if (!this._attached) return;
        const to = 'translate(' + (Math.round(dx * 10) / 10) + 'px, ' + (Math.round(dy * 10) / 10) + 'px) rotate(11deg) scale(0.14)';
        this.setData({ flyPhase: 'tobag', flyTo: to });
        this._flyT = setTimeout(() => this._flyEnd(), 680);
      };
      if (!page || typeof page.createSelectorQuery !== 'function' || typeof this.createSelectorQuery !== 'function') { go(0, -480); return; }
      page.createSelectorQuery().select('.ptb-bag').boundingClientRect((bag) => {
        this.createSelectorQuery().select('.pb-fly__card').boundingClientRect((card) => {
          if (!bag || !card || !(bag.width > 0) || !(card.width > 0)) { go(0, -480); return; }
          go(bag.left + bag.width / 2 - (card.left + card.width / 2), bag.top + bag.height / 2 - (card.top + card.height / 2));
        }).exec();
      }).exec();
    },
    _flyEnd() { if (this._attached) this.setData({ fly: null, flyPhase: 'drop', flyTo: '' }); },
  },
  lifetimes: {
    attached() {
      this._attached = true;
      const m = motionScale(); if (m !== 1) this.setData({ ms: m });
      if (this.data.show) this.setData({ sheetOn: true, sheetOut: false });
      this._readReadingBig();
    },
    detached() {
      this._attached = false;
      clearTimeout(this._enterT);
      clearTimeout(this._sheetT);
      clearTimeout(this._flyT);
    },
  },
});

module.exports = { toList, statModel, stampModel, slotModel, lookFamily, tabDirection };
