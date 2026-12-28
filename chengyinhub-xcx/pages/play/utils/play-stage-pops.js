// l-play(2026-11-10,业主批准 proto/game 第二组「游玩与阶段弹窗」):主题内的几张阶段弹窗 / 整屏,
//   ① 玩法开始弹窗(pop-kitstart):故事流入口卡 / 地点卡点开先看一张弹窗(封面 · 模板 · 绑定地点 · 一句说明),选「嵌入故事流 / 全屏」再开始;
//   ② 延伸任务翻页卡(pop-ext):一次一张,点卡或箭头翻到下一张;
//   ③ 本局完成屏的奖励事实(真夺到的勋章);
//   ④ 地点卡玻璃面板上的三个数字(距离 / 步行 / 开放),只写拿得到的;
//   ⑤ f-play:走完后的只读回看与选章状态(V3-07/08/09)。
// index.js 的 UI 门禁基线按行号登记,新方法都放这里,index.js 只留单行挂钩。

// 玩法段名 → 作者在玩法目录里看到的名字(pages/publish/utils/publish/node-game-catalog.js 的 label;分包之间不能 require,这里抄常用的一份)
// L02-086:只按服务端段名登记一份;小写的 kit 类型(试玩预览 kit 的 type)经 playkit-view 的 TYPE_OF 反查回段名
const KIT_LABELS = {
  qa: '问答', hangman: '逐字猜词', branch: '分支剧情', accusation: '判案', sort: '排序', match: '连线', classify: '分类', barter: '以物换物',
  estimate: '猜数字', pricePair: '猜图', hidden: '找东西', hiddenObject: '找东西', predict: '预测', random: '翻卡',
  coinFlip: '抛硬币', diceRoll: '掷骰子', album: '相册', ballShake: '弹球',
  reaction: '变色就点', countdown: '倒计时', stopwatch: '精准停表', note: '留言', profile: '角色建档', photoCheck: '拍照',
  steps: '计步挑战', quietHold: '安静挑战', compass: '罗盘指向', shout: '喊一嗓子', typeIn: '输入挑战',
  scan: '扫码参与', bingo: '九宫格', blindTaste: '闭眼盲品', dailySign: '今日城市签', objectCard: '拍物成卡', check: 'D20',
};
const { TYPE_OF } = require('./playkit-view.js');
const { lkPopIn, lkPopOut } = require('./lk-pop-motion.js');
const { clickMixin } = require('./play-lazy.js');
const popActs = clickMixin(() => require.async('../../../subpackagePass/play/utils/play-stage-pops-acts.js'), [
  'onFinTab', 'openFinAll', 'closeFinAll', '_finFit', 'backToEnding',
  'openKitStart', 'onKitCoverLoad', 'onKitCoverError', 'closeKitStart', 'pickKitMode', 'confirmKitStart',
  'flipExtTask', 'goExtTask', '_afterFinishLeave',
]);
const SEG_OF_TYPE = {};
Object.keys(TYPE_OF).forEach((seg) => { if (!SEG_OF_TYPE[TYPE_OF[seg]]) SEG_OF_TYPE[TYPE_OF[seg]] = seg; });
function kitLabel(key) { return KIT_LABELS[key] || KIT_LABELS[SEG_OF_TYPE[key]] || ''; }
/** 原型 walk.js:'第' + chapterNo(i) + '章　' + c.name,当前章不带 ghost。行尾小字只说状态:已完成 / 到访后解锁(过期写过期文案)/ 未解锁(点不进)。
 *  放行判据不在这里:点了仍走 onPickChapter(chapterReadState + 服务端)。 */
function chapterPickActs(cards, states, cur, expiredText) {
  return (cards || []).map((c, i) => {
    const st = (states || [])[i];
    const locked = st === 'locked';
    const meta = c && c.meta ? String(c.meta) : `第${i + 1}章`;
    const title = locked ? '' : String((c && c.title) || '');
    const text = locked ? meta : (c && c.meta ? meta + '\u3000' + title : title);
    return { text, value: i, ghost: i !== cur, disabled: locked,
      note: st === 'completed' ? '已完成' : (st === 'visit' ? (expiredText || '到访后解锁') : (locked ? '未解锁' : '')) };
  });
}
const WALK_M_PER_MIN = 80;
const chapterTrail = require('./chapter-trail.js');
const storyResume = require('./story-resume.js');
const countUp = require('./count-roll.js');
const { pickEndingMedal, themeMedals } = require('./finish-medals.js');
const { distanceText } = require('../../../utils/geo.js');
const entryRhythm = require('../../../utils/entry-rhythm.js');

const stationImage = require('./station-image.js');
/** 这一站玩法的类型名:试玩读草稿预览 kit,真实游玩读节点配置里启用的那一段;认不出就不写(不写「玩法」凑数) */
function kitTypeLabel(node) {
  if (!node) return '';
  const t = node.previewKit && node.previewKit.type;
  if (t && kitLabel(t)) return kitLabel(t);
  let cfg = node.advancedConfig;
  if (!cfg && node.advancedConfigJson) { try { cfg = JSON.parse(node.advancedConfigJson); } catch (e) { cfg = null; } }
  if (cfg && typeof cfg === 'object') {
    const key = Object.keys(cfg).find((k) => cfg[k] && cfg[k].enabled && KIT_LABELS[k]);
    if (key) return KIT_LABELS[key];
  }
  return '';
}
/** 玩家只看站名和任务:去掉编辑器里的「第04关」「问答：」「模板 ·」这类制作用前缀;
 *  「路线名 · 第4关 站名」这种连路线名带关号的,路线名一起去掉(路线名在页头已有,关号不是玩家口径) */
function playerTitle(t) {
  const raw = String(t == null ? '' : t);
  const s = raw.replace(/^\s*(?:[^·:：]{1,40}?\s*[·:：]\s*)?第\s*\d+\s*关\s*[:：·\-－—\s]\s*/, '')
    .replace(/^\s*(?:第\s*\d+\s*关|模板|问答)\s*[:：·\-－—\s]\s*/, '').trim();
  return s || raw.trim();
}
/** 站名开头的序号(「1 · 老门」「2. 老门」)去掉,只留站名;去完为空则保留原样 */
function stationLabel(t) {
  const raw = String(t == null ? '' : t).trim();
  const s = raw.replace(/^\d+\s*[·.、\-－—:：]\s*/, '').trim();
  return s || raw;
}
/** 地点卡上的数字:距离(有定位或上一站才算)、步行分钟(按 80 m/min,只在有距离时)、开放时段(节点营业时间原样) */
const WALK_MAX_MIN = 60; // 超过一小时步行不报分钟,只留距离(km,一位小数)
// L02-009: geo.distanceText 实际是「1.2 公里 / 800 米」(空格可有可无,也认旧的 1.2km)。认不出就留上次的读数,不改成空白,也不把原文再摆成另一种写法。
function sheetMeters(text) {
  const m = /^([\d.]+)\s*(km|m|公里|米)$/.exec(String(text || '').trim());
  if (!m) return null;
  const meters = (m[2] === 'km' || m[2] === '公里') ? Number(m[1]) * 1000 : Number(m[1]);
  return Number.isFinite(meters) ? meters : null;
}
function applySheetDistance(out, meters) {
  out.distText = distanceText(meters);
  if (meters > 0) {
    const min = Math.max(1, Math.ceil(meters / WALK_M_PER_MIN));
    if (min <= WALK_MAX_MIN) out.walkText = String(min);
  }
}
function sheetFacts(node, distText) {
  const out = { distText: '', walkText: '', hoursText: '' };
  const meters = sheetMeters(distText);
  if (meters != null) applySheetDistance(out, meters);
  else {
    const prev = sheetMeters(node && node.distText);
    if (prev != null) applySheetDistance(out, prev);
  }
  const biz = String(node && node.businessTime || '');
  if (biz && !/^\s*00:00\s*[-–~至]\s*23:59\s*$/.test(biz)) out.hoursText = biz.replace(/:00/g, '').replace(/\s*[-~至]\s*/, '–');
  // x-fix2 P-8:大字格只放时段;「公共区域观察;以现场…为准」这类说明已在地址行(metaLine)里,不挤进数字位
  if (!/^\d{1,2}(:\d{2})?–\d{1,2}(:\d{2})?$/.test(out.hoursText.trim())) out.hoursText = '';
  return out;
}
/** 玩法开始弹窗的封面走站点配图兜底链(pages/play/utils/station-image.js,#883):站点图 → 章节封面 → 章节第一张故事块图 → 路线封面;
 *  只用页面上已解析的地址,media-asset: 引用一律跳过。故事玩法自己没图时先借它绑定的地点。都没有 = '' → 模板回插图。 */
function kitStartCover(page, node, place) {
  const data = (page && page.data) || {};
  const viaChain = (n) => {
    if (!n) return '';
    if (stationImage.isDisplayable(n.photo)) return n.photo;
    const viaCtx = page && typeof page._stationPhotos === 'function' ? page._stationPhotos(n).photo : '';
    return stationImage.isDisplayable(viaCtx) ? viaCtx : stationImage.resolvePageStationImage(data, n);
  };
  return stationImage.firstImage(node && node.imgUrl) || viaChain(place) || viaChain(node);
}
/** 翻页卡组:当前下标 + 下一张(循环) */
function nextIndex(i, n) { return n ? (((i || 0) + 1) % n) : 0; }

const data = {
  kitStart: { show: false, nodeId: '', origin: 'story', cover: '', title: '', type: '', place: '', arrived: false, lede: '', station: '', chapter: '', coverIn: false, mode: 'embed', modes: true },
  extDeck: { idx: 0, flipping: false },
  finTab: 'rec', finAll: false,   // z54 结算一屏:当前分页 / 「查看全部」半屏
  finFit: {},   // r17 真机:Skyline 分页内容框 / 路线卡按实量的高(_finFit)
};

function kit() {
  return { lkPopIn, lkPopOut, kitTypeLabel, kitStartCover, nextIndex, chapterTrail, storyResume, gameShell: () => require('./game-shell.js') };
}

function methods() {
  // 写成 const 对象再返回:台账 / 处理器门禁只扫模块里 `const X = {` 的键
  const api = {
    _skipPhotoOnConsent(err) { require('./carol-boot.js').skipPhoto(this, err); },
    /** 本局完成屏的奖励:只写这一局真夺到的勋章(_wonMedals,与完成页勋章堆同口径);没有就不写 */
    _endingReward() {
      const won = (this._wonMedals || []).filter((m) => m && m.name);
      const first = won[0];
      const d = this.data || {};
      // 主视觉:这条路线自己的徽章(主题通关徽章 → 本局夺到的站点奖牌),没有才回落通用成功插图;探店日没有主题徽章口径,与完成页一致
      const medal = pickEndingMedal({ ending: d.mode !== 2 ? this._endingBadge : null, allDone: !!d.allDone && d.mode !== 2, reward: this._themeReward, won: this._wonMedals, nodes: d.nodes, theme: d.mode !== 2 ? themeMedals(d.themeBag) : [] });
      // 2026-11-23:名字跟主视觉是同一枚 —— 主视觉是路线自己的勋章时也写出勋章名(原来只有夺到站点奖牌才写名字,主题勋章只有一枚图)
      const named = medal || first;
      // z54 业主:结局主视觉要真图,不要字形徽章。徽章没配图时借这条路线已有的真图:路线封面 → 章节封面 → 最后走过那站的照片;都没有才回落字形 / 通用插图
      const done = (d.nodes || []).filter((n) => n && n.done && n.photo);
      const photo = (medal && medal.img) ? '' : (d.topicCover || (d.chapter || {}).cover || (done.length ? done[done.length - 1].photo : ''));
      const hero = medal ? Object.assign({}, medal, { img: medal.img || photo }) : (photo ? { name: '', img: photo, glyph: 'flag' } : null);
      return { reward: named ? { name: named.name, img: named.img || '', count: Math.max(won.length, 1) } : null, medal: hero };
    },
    /** 地点卡玻璃面板上的数字(见 sheetFacts) */
    /* 细节打磨 G4:地点卡的距离 / 步行分钟从 0 滚上来(开放时段是时间段,不滚);入场节奏 G7:卡内块依次浮上 */
    _sheetRollFacts(node) { return { dist: (node && node.distText) || '', walk: (node && node.walkText) || '' }; },
    _sheetRollInit(node) { return countUp.init(this._sheetRollFacts(node), this.data.reducedMotion === true); },
    _sheetRoll(node) {
      countUp.roll(this, 'sheetShown', this._sheetRollFacts(node), { delay: 260 });
      if (this.renderer !== 'skyline') entryRhythm.play(this, ['.sheet-name', '.sheet-meta', '.sheet-desc', '.sheet-dist', '.sheet-row'], 120);
    },
    _sheetFacts(node) {
      // routes16 五轮(模拟器 末日寒冬 LINEAR):线性路线里还没轮到的站,卡上写「先完成：当前站」+ 去那一站,不给开始玩法
      //   (提前做完服务端也只在走到时才计入,当下 HUD 不动、像没记上)
      const rs = this._routeState || {}, cur = rs.routeMode === 'LINEAR' && !node.done && rs.currentNodeId != null && String(rs.currentNodeId) !== String(node.nodeId) && (this.data.nodes || []).find((n) => String(n.nodeId) === String(rs.currentNodeId) && !n.done);
      const ahead = { ahead: cur ? cur.name || '当前站' : '' };
      // routes16 真机:桌面完成不在现场 —— 距离 / 步行整格不出(连上一次的读数也不留),只剩开放时段
      if (typeof this._deskStart === 'function' && this._deskStart()) return Object.assign(sheetFacts(Object.assign({}, node, { distText: '' }), ''), ahead);
      return Object.assign(sheetFacts(node, typeof this._distText === 'function' ? this._distText(node) : ''), ahead);
    },
    /** f-play:地点卡开着时定位每一跳都重算距离 / 步行 —— 开卡时算一次的话,走到站上还写着出发时的「1.7km · 22 分钟」。文字没变不 setData */
    _refreshSheetFacts() {
      const sh = this.data.sheet || {};
      const node = sh.show && sh.node;
      if (!node || !node.lat || !node.lng) return;
      const f = this._sheetFacts(node);
      if (f.distText === node.distText && f.walkText === node.walkText) return;
      this.setData({ 'sheet.node.distText': f.distText, 'sheet.node.walkText': f.walkText });
    },
    /** f-play V3-09:选章每一行的状态,与 onPickChapter 放行同一判据(chapterReadState):completed 写「已完成」、locked 压暗不可点 */
    _chapterPickStates() {
      // 自由探索按到访解锁:锁定的章标 visit(锁图标 +「到访后解锁」,点开锁卡),其余照旧
      const gate = !!this.data.storyGate;
      return (this.data.chapterCards || []).map((c) => (gate && c && c.chapterLocked ? 'visit'
        : chapterTrail.chapterReadState(c, this.data.nodes, this._historyNodes)));
    },
    /** proto/pop-1208:选章弹窗的按钮(原型 walk.js「切换章节」pop--list):当前章是主按钮,其余 ghost;状态写在行尾 */
    _chapterPickActs(states, cur) {
      return chapterPickActs(this.data.chapterCards, states, cur, this.data.storyExpired ? (this.data.feText || {}).expired : '');
    },
    _holdFinishForTrail() {
      const d = this.data;
      const wait = this._finishTrailWait;
      const drop = () => { if (wait && wait.timer) clearTimeout(wait.timer); this._finishTrailWait = null; };
      if (d.isPreview || d.isMock || Number(d.mode) === 2 || d.showFinish || this._afterEndingChapter || this._chapterReadCursor) { drop(); return false; }
      const id = (d.chapter || {}).id;
      const card = id == null ? null : (d.chapterCards || []).find((c) => c && !c.history && String(c.id) === String(id));
      const scope = this._runSessionScope();
      const state = chapterTrail.trailState(card, d.nodes, Object.assign({}, storyResume.read(scope).trails, this._chapterTrailRead), this._trailDoneAtLoad);
      const keyOf = () => JSON.stringify([this._sessionKey(), String((this._routeState || {}).sessionId || ''), String(id)]);
      const key = keyOf();
      if (state === 'none' || (state === 'unknown' && wait && wait.key === key && wait.expired)) { drop(); return false; }
      if (state === 'unknown') {
        if (wait && wait.key === key) return true;
        drop();
        const next = this._finishTrailWait = { key, expired: false, timer: 0 };
        const fire = () => {
          if (this._playDisposed || this._unloaded || this._detached) return;
          if (this._finishTrailWait !== next || keyOf() !== key) return;
          if (this._themeHidden) { next.timer = setTimeout(fire, 400); this._fxTimers = (this._fxTimers || []).concat(next.timer); return; }
          next.expired = true;
          this.openFinish();
        };
        next.timer = setTimeout(fire, 6000);
        this._fxTimers = (this._fxTimers || []).concat(next.timer);
        return true;
      }
      drop();
      this._afterEndingChapter = () => {
        if (keyOf() !== key) return;
        this._chapterTrailRead = Object.assign({}, this._chapterTrailRead, { [String(id)]: true });
        storyResume.patch(scope, { trails: Object.assign({}, storyResume.read(scope).trails, this._chapterTrailRead) });
        this.openFinish();
      };
      this.setData({ chapter: this._chapterFromCard(card) }, () => this.openChapterFull());
      return true;
    },
    _reviewAfterFinish() {
      const d = this.data;
      if (!d.allDone || d.isPreview || d.isMock || Number(d.mode) === 2 || typeof this.onPickChapter !== 'function') return false;
      const states = this._chapterPickStates();
      const cards = d.chapterCards || [];
      const history = typeof this._currentCompletedHistory === 'function' ? this._currentCompletedHistory() : null;
      let idx = -1;
      for (let i = states.length - 1; i >= 0; i--) {
        if (states[i] !== 'completed') continue;
        const frozen = history && history.chapters.find((c) => c.id === String(cards[i].id));
        if (chapterTrail.hasReadableStory((frozen || cards[i]).blocks)) { idx = i; break; }
      }
      if (idx < 0) return false;
      this._reviewPending = true;
      if (this.onPickChapter({ currentTarget: { dataset: { idx } } }) === false) { this._reviewPending = false; return false; }
      clearTimeout(this._reviewEndT);
      this._reviewEndT = setTimeout(() => {
        const paras = this.data.chapterParas || [];
        const last = paras[paras.length - 1];
        if (this._playDisposed || !this.data.chapterFull || !last) return;
        this.setData({ chapterGameAnchor: last.nodeId ? 'chapter-game-' + last.nodeId : 'chapter-block-' + last.i });
      }, 700);
      return true;
    },
  };
  return Object.assign(api, popActs.methods(kit()));
}

module.exports = { chapterPickActs, KIT_LABELS, kitTypeLabel, kitStartCover, playerTitle, stationLabel, sheetFacts, nextIndex, data, kit, methods };
