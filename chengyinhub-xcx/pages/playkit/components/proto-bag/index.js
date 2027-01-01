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
const { isDice, lookKind, inkUrl, sheetUrl } = require('../../../../components/proto-pop/deckle.js');
const { markPanel, stalePanel, pendingKey, itemScope, diceItems } = require('../../utils/theme-backpack-acts.js');
const { toList, svgUri, stampModel, bagSkin, lookFamily, lookPalette } = require('./stamps.js');

// 读数卡:原型 hp / sta / luck 三格,图标与色(games.css .stats__c--*)按 key 认,其余属性用星
const STAT_ORDER = { hp: 0, stamina: 1, sta: 1, luck: 2 };
const STAT_IC = { hp: 'hp', stamina: 'sta', sta: 'sta', luck: 'luck' };
// stats.js STAT_IC 三枚图标与 games.css 的填色
const STAT_FILL = { hp: '#FF453A', sta: '#FFD60A', luck: '#34C759' }; /* ds-ok 原型 .stats__c--hp/sta/luck svg 填色 */
const STAT_PATH = { hp: 'M12 20.5s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.6a4.3 4.3 0 0 1 7.5 2.7c0 5.6-7.5 10.2-7.5 10.2z', sta: 'M13.5 2.5 5 13.5h5.5L9.5 21.5 19 10h-6z', luck: 'M12 3l2.4 5.6 6.1.6-4.6 4 1.4 6-5.3-3.2L6.7 19.2l1.4-6-4.6-4 6.1-.6z' };
const STAT_SRC = {};
Object.keys(STAT_PATH).forEach((k) => { STAT_SRC[k] = svgUri('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="' + STAT_FILL[k] + '" d="' + STAT_PATH[k] + '"/></svg>'); });

/** 交给 proto-sheet 的类:去掉弹窗款式(背包不跟弹窗走),设了背包款式就借 look-pop-- 通道把材质交给它 */
function bagSheetLook(lookClass) { const k = bagSkin(lookClass); return String(lookClass || '').replace(/\s*look-pop--\w+/g, '') + (k ? ' look-pop--' + k : ''); }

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
// 关骰时背包可能不刷新。让原观察器收到开关变化，两处邮票仍用原路线。
const bagNodes = nodes => nodes && nodes.diceActive === true ? nodes.list : nodes;
let itemSerial = 0, artSerial = 0;
// 个人物品和局内物品可能同号。格子和详情共用渲染时的来源与面板编号。
function itemRows(rows, epoch) {
  return toList(rows).map(item => {
    const id = item.id, run = !!item.in;
    const rowKey = JSON.stringify([run, id]);
    return { ...item, id: rowKey, rowKey, tap: { id, epoch, run } };
  });
}
// 待领键可能复用。只沿用上次仍在显示的同一份奖励的点击编号。
function rewardRows(rows, epoch, taps, shown) {
  const items = itemRows(rows, epoch);
  if (!taps) return items;
  const previous = new Map(taps);
  taps.clear();
  for (let i = 0; i < items.length; i++) {
    const row = items[i];
    const key = pendingKey({ ...row, id: row.tap.id });
    row.tap.epoch = previous.get(key) || ++itemSerial;
    taps.set(key, row.tap.epoch);
    // 领取编号跟随奖励，图片只在原位置连续显示同一张时沿用编号。
    const src = row.fx && (row.image || row.art), old = shown && shown[i];
    if (src) row.artEpoch = old && old.tap.epoch === row.tap.epoch && (old.image || old.art) === src ? old.artEpoch : ++artSerial;
  }
  return items;
}
const dropKey = (v) => (v.text || '') + '|' + toList(v.badges).map((b) => b.code || b.name).join();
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
    drop: { type: Object, value: null },   /* 掷骰局刚解锁的徽章 { text, badges:[{code,name}] };没有就是 null */
    carol: { type: Object, value: null },   /* 圣诞颂歌边走边拾的六格(carol-pick 的 bag 事件,carol-items.view):有它就由它占「物品」页 */
  },
  data: { sheetLook: '', stats: [], stamps: null, counts: { items: 0, pending: 0, stamps: 0, empty: true, pips: false }, empties: [], pips: [], gridItems: [], tabIndex: 0, detail: null, enter: '', sheetOn: false, sheetOut: false, fly: null, flyPhase: 'drop', flyTo: '', ms: 1, dice: '', diceCls: '', inkA: '', inkB: '', badge: null },
  observers: {
    gridItems() { this._gridReady = true; },   // 首次排格后，空列表也以格子为准
    'bag, lookClass, nodes, city': function (bag, lookClass, nodes, city) {
      const carol = this.data.carol;
      const b = carol ? Object.assign({}, bag, { items: carolSlots(carol, city), capacity: carol.cap, used: carol.used }) : (bag || {});
      const changed = (this.data.show || this._itemEpoch) && this._bindItems(hostPage(this));
      const items = toList(b.items), gridItems = this._itemEpoch ? itemRows(items, this._itemEpoch) : items;
      const pendingRows = this._itemEpoch ? rewardRows(b.pendingRows, this._itemEpoch, this._pendingTaps, this.data.pendingRows) : null;
      const cap = Number(b.capacity) || 0, used = carol ? toList(carol.found).length : Number(b.used) || 0;
      const pips = [];
      if (cap > 0 && cap <= 24) for (let i = 0; i < cap; i++) pips.push({ k: i, on: i < used });
      const old = !changed && this.data.detail;
      const detail = old && (this._itemEpoch ? gridItems.find(it => it.rowKey === old.rowKey) : items.find(it => it.id === old.id)) || null;
      const stamps = this.data.dice && this.data.sheetOn && !this.data.show ? this.data.stamps : stampModel(bagNodes(nodes), lookClass, city);   // 掷骰局收起时整张还在:页面这时已经不给 nodes,留着收藏那一行,卡不塌
      const pendingN = toList(b.pendingRows).length, got = stamps && Array.isArray(stamps.rows) ? stamps.rows.length : 0;
      /* DevTools r7:本项目 WXML 里 {{arr.length}} 在视图层取不到(渲染为空、判为假),件数与「有没有」都在这里算好 */
      const sheetLook = bagSheetLook(lookClass), empties = slotModel(items, cap);
      const { stats, counts } = {
        stats: statModel(b.valueRows, b.names || null),
        counts: { items: items.length, pending: pendingN, stamps: got, found: used, empty: !items.length && !pendingN && !(got && isDice(lookClass)), pips: pips.length > 0 },
      };
      // 只认本局归零回执，缺值显示的 0 不能开恢复球。没选外观时由页面传 diceActive。
      counts.healSta = !carol && !!b.healRow && (isDice(lookClass) || nodes?.diceActive === true) &&
        toList(b.valueRows).some(r => r && STAT_IC[r.key] === 'sta' && r.zero === true && r.value === 0);
      if (pendingRows || this.data.pendingRows) this.setData({ sheetLook, stats, stamps, empties, pips, detail, gridItems, pendingRows, counts });
      else this.setData({ sheetLook, stats, stamps, empties, pips, detail, gridItems, counts });
      if (isDice(lookClass)) this._statArt(lookClass);
    },
    lookClass(v) {   // 开了掷骰才有值;不带时节点和样式同原来
      const dice = isDice(v) ? lookKind(bagSheetLook(v)) : '', ink = (pri) => (dice === 'paper' ? 'background-image:' + inkUrl(160, 50, pri ? 7 : 3, v, pri) : '');
      this.setData({ dice, diceCls: dice ? ' is-dice look-dice pb--' + dice : '', inkA: ink(false), inkB: ink(true) });
    },
    show(v) { if (this._attached) { this._markRun(!!v); this._syncSheet(!!v); } },
    /* 页面别处一变也会把同一枚再递一遍:在场的不重落。站的小收藏还在飞,等它进了背包再出 */
    drop(v) {
      this._dropHold = v && this.data.fly ? v : null;
      if (!v) { this._dropOut(); return; }
      if (this._dropHold || (this.data.badge && !this.data.badge.out && this._dropKey === dropKey(v))) return;
      this._dropIn(v);
    },
    carol() { this.setData({ bag: this.data.bag }); },   /* 圣诞颂歌六格变了:按同一个 bag 观察器重算格子 */
    'tab, tabs': function (tab, tabs) {
      const i = Math.max(0, toList(tabs).findIndex((t) => t && t.key === tab));
      // 三页都留在树上(换页不拆节点)。换页的滑入与卡高由页面先调本组件的 contentWillChange(见下)。
      this.setData({ tabIndex: i });
    },
  },
  methods: {
    noop() {},
    /* 掷骰局：三格的小图形用分点那屏的同一份材质。没到之前先用原来的，没开掷骰的不取 */
    _statArt(lookClass) {
      if (this._noArt) return;
      const S = this._art;
      if (!S) {
        if (!this._artP && require.async) { this._artP = Promise.all([require.async('../../../playrun/components/run-points/engine/solid.js'), require.async('../../../playrun/components/run-points/engine/dress.js')]).then(([solid, d]) => { this._art = { solid, d }; if (this._attached && isDice(this.data.lookClass)) this._statArt(this.data.lookClass); }, () => { this._noArt = true; }); }
        return;
      }
      const look = lookFamily(lookClass), light = S.d.dress(look, lookPalette(lookClass)).light;
      this.setData({ stats: this.data.stats.map((r) => Object.assign({}, r, { src: S.solid.css(r.ic, look, light).slice(22, -2) })) });
    },
    onClose(e) {
      if (e?.detail?.back && this.data.detail && !this.data.carol && !this._stale()) return this.backToBag();
      this.triggerEvent('close');
    },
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
    _markRun(open) {
      const page = hostPage(this);
      if (!page || !page.data) return;
      markPanel(page, open);
      if (!this._bindItems(page)) return;
      const epoch = this._itemEpoch;
      const bag = this.data.bag || {};
      if (!epoch) {
        this.setData({ gridItems: toList(bag.items), pendingRows: null, detail: null });
        return;
      }
      this.setData({ gridItems: itemRows(bag.items, epoch), pendingRows: rewardRows(bag.pendingRows, epoch, this._pendingTaps), detail: null });
    },
    _bindItems(page) {
      const key = !this.data.carol && diceItems(page) && page._panelKey;
      if (!key && !this._itemEpoch) return false;
      if (key) {
        const scope = itemScope(page, this.data.bag);
        if (scope !== key.itemScope) {
          key.itemScope = scope;
          key.itemEpoch = ++itemSerial;
        }
      }
      const epoch = key ? key.itemEpoch : 0;
      if (epoch === this._itemEpoch) return false;
      this._itemEpoch = epoch;
      this._pendingTaps = key ? new Map() : null;
      if (key) key.pendingTaps = this._pendingTaps;
      return true;
    },
    _currentItems() {
      const page = hostPage(this);
      return diceItems(page) && !this.data.carol && !page._themeHidden && !page._playDisposed && page._panelKey && page._panelKey.itemScope === itemScope(page);
    },
    /* 打开背包后换了局:这一下不算,面板关掉 */
    _stale() { const page = hostPage(this); return !!(page && page.data && stalePanel(page)); },
    openItem(e) {
      if (this._stale()) return this.onClose();
      const { carol, tab, gridItems, bag } = this.data;
      if (!carol && tab !== 'items') return;
      let items = toList(gridItems);
      if (!carol && !this._gridReady && !items.length) items = toList(bag && bag.items);
      const ref = e.currentTarget.dataset.id;
      if (this._itemEpoch && (!this._currentItems() || !this.data.show || !ref || ref.epoch !== this._itemEpoch)) return;
      const item = items.find(it => this._itemEpoch ? it.tap && it.tap.id === ref.id && it.tap.run === ref.run : it.id === ref);
      if (!item) return;
      this._morph(1);
      // 进入详情会卸下待领图片，返回时同一张图也已重新加载。
      const rows = this._itemEpoch && this.data.pendingRows;
      if (rows && rows.some(row => row.artEpoch && (row.image || row.art))) {
        const pendingRows = rows.map(row => row.artEpoch && (row.image || row.art) ? { ...row, artEpoch: ++artSerial } : row);
        this.setData({ detail: item, pendingRows });
      } else this.setData({ detail: item });
    },
    backToBag() { if (!this.data.detail) return; this._morph(-1); this.setData({ detail: null }); },
    onAction(e) {
      const d = e.currentTarget.dataset;
      if (this.data.busy || !d.operation) return;
      if (this._stale()) { this.setData({ detail: null }); return this.onClose(); }
      const ref = d.id;
      let action = { operation: d.operation, id: ref };
      if (d.operation !== 'HEAL' && (this._itemEpoch || typeof ref === 'object')) {
        const { show, detail, tab } = this.data;
        if (!show || !this._itemEpoch || !ref || tab !== 'items' || !this._currentItems()) return;
        if (d.operation === 'RECEIVE') {
          if (detail || !this.data.pendingRows.some(row => row.tap.id === ref.id && row.tap.run === ref.run && row.tap.epoch === ref.epoch)) return;
        } else if (ref.epoch !== this._itemEpoch || !detail || ref.id !== detail.tap.id || ref.run !== detail.tap.run) return;
        action = { operation: d.operation, id: ref.id, epoch: ref.epoch, run: ref.run };
      }
      if (d.operation === 'KEEP') return this.backToBag();
      if (d.operation === 'USE' && d.id === 'sh-camera') { this.setData({ detail: null }); this.triggerEvent('camera', {}); return; }   // 1.06 业主:背包里的胶片相机「使用」= 打开取景
      const carolItem = this.data.detail && this.data.detail.carol;
      if (this.data.detail) this.setData({ detail: null });
      if (carolItem) { this.triggerEvent('carol', { id: d.id }); return; }   /* 圣诞颂歌:丢弃交给 carol-pick(丢下也算找到过;钥匙没有丢弃) */
      this.triggerEvent('action', action);
    },
    /* 零件和加值物品的图没取到，格子和详情一起回落首字。迟到的错误不能清掉刚换的图。 */
    onRunArtError(e) {
      const { id, src } = e.currentTarget.dataset;
      const items = toList(this.data.gridItems).slice();
      const i = items.findIndex((it) => it.id === id && it.fx && (it.image || it.art) === src);
      if (i < 0) return;
      this._lostArt = this._itemEpoch;
      const item = { ...items[i], image: '', art: '' };
      items[i] = item;
      if (this.data.detail && this.data.detail.id === id) this.setData({ gridItems: items, detail: item });
      else this.setData({ gridItems: items });
    },
    reloadArt() {
      if (!this._lostArt || this._lostArt !== this._itemEpoch || !this.data.show || !this._currentItems()) return;
      this._lostArt = 0;
      // 只从当前面板的原始物品恢复图片，沿用点击编号，不触发领取。
      const { bag, detail, pendingRows } = this.data;
      const gridItems = itemRows(bag.items, this._itemEpoch);
      this.setData({ gridItems, detail: detail && gridItems.find(it => it.rowKey === detail.rowKey) || null,
        pendingRows: rewardRows(bag.pendingRows, this._itemEpoch, this._pendingTaps, pendingRows) });
    },
    onArtError(e) { this.triggerEvent('arterror', { i: Number(e.currentTarget.dataset.i) }); },
    onPendingArtError(e) {
      const ref = e.currentTarget.dataset.i;
      if (!this._itemEpoch) {
        if (typeof ref === 'object' || diceItems(hostPage(this))) return;
        const i = Number(ref);
        this.setData({ ['bag.pendingRows[' + i + '].art']: '', ['bag.pendingRows[' + i + '].image']: '' });
        return;
      }
      if (!ref || !this.data.show || this.data.detail || !this._currentItems()) return;
      const { i, epoch, src } = ref;
      const row = Number.isInteger(i) && this.data.pendingRows && this.data.pendingRows[i];
      if (!row || !row.tap || row.tap.epoch !== epoch || !row.artEpoch || row.artEpoch !== ref.artEpoch ||
          !src || (row.image || row.art) !== src) return;
      this._lostArt = this._itemEpoch;
      this.setData({ ['pendingRows[' + i + '].art']: '', ['pendingRows[' + i + '].image']: '' });
    },   /* 掷骰局待领取的图没取到:回落字块 */
    /* 页面 show 变假时先收回按钮,再卸卡。减少动效直接卸。 */
    _syncSheet(open) {
      clearTimeout(this._sheetT);
      const page = hostPage(this), d = page?.data;
      const hold = d?.dice?.on && d.modern && !d.sky && !d.carol;
      const log = op => { if (hold && ['develop','trial'].includes(typeof wx !== 'undefined' && wx.getAccountInfoSync?.()?.miniProgram?.envVersion)) console.info('[DE343]', Date.now(), d.dice.look, op); };
      if (open) {
        if (hold) page.setData({ bagHeld: true }, () => log('off'));
        this.setData({ sheetOn: true, sheetOut: false });
        return;
      }
      if (!this.data.sheetOn) return;
      log('close');
      // 等收包的最后一帧真正卸下，再留 240ms。重开或卸载沿用同一把计时器取消。
      const gone = () => {
        if (!this._attached || this.data.show) return;
        this.setData({ sheetOn: false, sheetOut: false }, () => {
          if (!hold || !this._attached || this.data.show || page._playDisposed) return;
          log('gone');
          this._sheetT = setTimeout(() => {
            if (!this._attached || this.data.show || page._playDisposed) return;
            log('restore');
            page.setData({ bagHeld: false }, () => log('on'));
          }, 240);
        });
      };
      if (this.data.reducedMotion) return gone();
      this.setData({ sheetOut: true });
      this._sheetT = setTimeout(gone, 380 * this.data.ms);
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
      let list = toList(bagNodes(this.data.nodes)).slice();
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
      this._stamping(true);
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
    // 这一枚还在屏上：「获得」、飞进背包的那样、宠物的话都等它走完
    _stamping(on) {
      const page = this._stampPage || hostPage(this);
      this._stampPage = on ? page : null;
      if (page) page._stampFly = on;
    },
    flyCarol(item) {
      if (!this._attached || this.data.reducedMotion || this.data.fly || !item) return;
      const fly = { id: item.id, name: item.name, carol: true, start: 'left:' + item.x + 'px;top:' + item.y + 'px;' };
      this.setData({ fly, flyPhase: 'picked', flyTo: '' }, () => this._flyToBag());
    },
    _flyToBag() {
      this._toBag('.pb-fly__card', (to) => { this.setData({ flyPhase: 'tobag', flyTo: to }); this._flyT = setTimeout(() => this._flyEnd(), 680); });
    },
    /* 从 from 到顶栏背包的那一下 transform;量不到就往上走 */
    _toBag(from, done) {
      if (!this._attached) return;
      const page = hostPage(this);
      const go = (dx, dy) => { if (this._attached) done('translate(' + (Math.round(dx * 10) / 10) + 'px, ' + (Math.round(dy * 10) / 10) + 'px) rotate(11deg) scale(0.14)'); };
      if (!page || typeof page.createSelectorQuery !== 'function' || typeof this.createSelectorQuery !== 'function') { go(0, -480); return; }
      page.createSelectorQuery().select('.ptb-bag, .dice-ic').boundingClientRect((bag) => {
        if (!this._attached) return;
        this.createSelectorQuery().select(from).boundingClientRect((card) => {
          if (!bag || !card || !(bag.width > 0) || !(card.width > 0)) { go(0, -480); return; }
          go(bag.left + bag.width / 2 - (card.left + card.width / 2), bag.top + bag.height / 2 - (card.top + card.height / 2));
        }).exec();
      }).exec();
    },
    /* 徽章那一条:小收藏的落下、盖印、缩进背包和到站飞入同一套时刻;停多久由玩家定 */
    _dropIn(v) {
      clearTimeout(this._dropT); this._dropKey = dropKey(v);
      const b = toList(v.badges)[0] || {}, look = this.data.lookClass, m = stampModel([{ id: b.code || 'badge', name: b.name, done: true }], look, ''), r = m.rows[0];
      const list = m.hidden ? [] : [{ key: r.key, fam: m.fam, pinStyle: m.pinStyle, pinIc: m.pinIc, name: r.name, pic: '', sky: r.sky || '', no: '', city: '', line: '' }], rm = this.data.reducedMotion;
      this.setData({ badge: { text: v.text || '', pal: lookPalette(look), list, on: rm, out: false, phase: rm ? 'marked' : 'drop', to: '', paper: m.fam === 'paper' ? sheetUrl(358, 132, 11, look) : '' } });
      if (rm) return;
      this._dropT = setTimeout(() => { if (!this._attached || !this.data.badge) return; this.setData({ 'badge.on': true, 'badge.phase': 'in' }); this._dropT = setTimeout(() => { if (this._attached && this.data.badge) this.setData({ 'badge.phase': 'marked' }); }, 520); }, 32);
    },
    _dropOut() {
      if (!this.data.badge || this.data.badge.out) return;
      clearTimeout(this._dropT);
      if (this.data.reducedMotion) { this.setData({ badge: null }); return; }
      this.setData({ 'badge.out': true });
      this._toBag('.pb-drop__i', (to) => {
        if (!this.data.badge || !this.data.badge.out) return;
        this.setData({ 'badge.phase': 'tobag', 'badge.to': to });
        this._dropT = setTimeout(() => { if (this._attached) this.setData({ badge: null }); }, 680);
      });
    },
    onDropOpen() { this.triggerEvent('dropopen'); },
    onDropNext() { this.triggerEvent('dropnext'); },
    _flyEnd() {
      if (!this._attached) return;
      this.setData({ fly: null, flyPhase: 'drop', flyTo: '' });
      const v = this._dropHold; this._dropHold = null; if (v) this._dropIn(v);
      const page = this._stampPage; this._stamping(false);
      if (page && page._resumeStoryMoments) page._resumeStoryMoments();
    },
  },
  pageLifetimes: {
    // 同局重连也会更新页面加载代次。只在真正隐藏时撤销本组件的物品按钮。
    hide() {
      const page = this._itemEpoch && hostPage(this);
      const key = diceItems(page) && page._panelKey;
      if (key && key.itemEpoch === this._itemEpoch) key.itemScope = null;
    },
    show() { if (this._attached && this.data.show && !this.data.carol && diceItems(hostPage(this))) this._markRun(true); },
  },
  lifetimes: {
    attached() {
      this._attached = true;
      const m = motionScale(); if (m !== 1) this.setData({ ms: m });
      if (this.data.show) this._syncSheet(true);
      this._markRun(this.data.show);
      this._readReadingBig();
    },
    detached() {
      this._attached = false; this._stamping(false);
      clearTimeout(this._enterT);
      clearTimeout(this._sheetT);
      clearTimeout(this._flyT);
      clearTimeout(this._dropT);
    },
  },
});

module.exports = { toList, statModel, stampModel, slotModel, lookFamily, tabDirection };
