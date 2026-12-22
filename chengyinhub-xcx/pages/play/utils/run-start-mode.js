// CG-ALL-11 开局方式(业主 2026-11-17 批准;后端 #866 RunStartMode / IShopDayProofService 为准):
//   · /api/play/nodes 下发 altStations([{ id, name, longitude, latitude }],路线替代起点)与 runStartMode(DESK / ALT / null)
//   · 本局第一次 /api/play/arrive 可带 startMode=DESK(桌面完成:不定位开局,整局奖励只发探索值与徽章)
//     或 startMode=ALT + altStationId(在替代站 300 米内开局,半径 / 精度 / 守卫照旧,服务端判)
//   · 只用于城市定向(mode 1)且本局还没开局;自由探索、预览不出
// index.js 的 UI 门禁基线按行号登记,这里放方法,index.js 只在原行上挂钩(不增删行)。
const cyModal = require('../../../utils/modal.js');
const { ARRIVAL_START_RADIUS_TEXT } = require('./arrival-radius.js');

const DESK = 'DESK';
const ALT = 'ALT';
const DESK_LABEL = '桌面完成';
const DESK_NOTE = '不用到现场，这一局只得探索值与徽章。';
// r17 #6 首局到站:NAV = 腾讯地图导航去起点;LOC = 我已在现场,开启定位(拒过定位才出)。都只是动作,不进 arrive 参数
const NAV = 'NAV';
const LOC = 'LOC';
const { distanceText, walkMinutes } = require('./flow-walk.js');   // 与罗盘 / 路线卡同一口径(80 米/分钟)

/** 「约 1.2 公里 · 步行 15 分钟」;没有距离返回 '' */
function farText(m) { return m != null && m >= 0 ? '约 ' + distanceText(m) + ' · 步行 ' + walkMinutes(m) + ' 分钟' : ''; }
const stripNo = (s) => String(s || '').replace(/^\s*\d+\s*[·.、]\s*/, '');

/** /nodes 的 altStations:只收有 id 与名字的行,坐标原样留给服务端判 */
function altStationsOf(raw) {
  return (Array.isArray(raw) ? raw : [])
    .filter((row) => row && row.id != null && String(row.id) !== '' && typeof row.name === 'string' && row.name.trim())
    .map((row) => ({ id: String(row.id), name: row.name.trim() }));
}

/** 服务端 runStartMode 只认 DESK / ALT,其它一律当正常开局(与 RunStartMode.normalize 同口径) */
function normalizeRunStartMode(raw) {
  const mode = typeof raw === 'string' ? raw.trim().toUpperCase() : '';
  return mode === DESK || mode === ALT ? mode : '';
}

/** 选项表:(导航去起点)(开启定位)+ 每个替代站一项,最后是桌面完成。
 *  r17 #6(c1 P0-1):拒了定位不再悄悄降成桌面完成,到达时弹这张表,把「开启定位」放第一个、桌面完成写清奖励口径 */
function startChoices(altStations, extra) {
  const o = extra || {};
  return (o.nav ? [{ startMode: NAV, label: '导航去起点' }] : [])
    .concat(o.loc ? [{ startMode: LOC, label: '我已在现场 · 开启定位' }] : [])
    .concat(altStationsOf(altStations).map((s) => ({ startMode: ALT, altStationId: s.id, label: '改在「' + s.name + '」开局' })))
    .concat([{ startMode: DESK, label: o.loc ? DESK_LABEL + ' · 只得探索值与徽章' : DESK_LABEL }]);
}

/** arrive 请求附带的参数:只在选了开局方式时才带(没带 = 原请求与指纹逐字不变) */
function arriveParams(choice) {
  if (!choice || (choice.startMode !== DESK && choice.startMode !== ALT)) return {};
  return choice.startMode === ALT ? { startMode: ALT, altStationId: choice.altStationId } : { startMode: DESK };
}

function methods() {
  // 写成 const 对象再返回:台账 / 处理器门禁只扫模块里 `const X = {` 的键
  const api = {
    /** /nodes 回包:记下替代起点与服务端记的开局方式 */
    _noteRunStart(d) {
      const data = d || {};
      this._altStations = altStationsOf(data.altStations);
      this._runStartMode = normalizeRunStartMode(data.runStartMode);
    },
    /** 能不能给「换个方式开局」:城市定向、本局还没开局、不是预览 */
    _startModesAvailable() {
      return Number(this.data.mode) === 1 && !this.data.isPreview && !this.data.isMock && !this._runStartMode
        && typeof this._startLocationNeeded === 'function' && this._startLocationNeeded();
    },
    /** 这一局玩家选了的开局方式(换局作废);服务端已记 DESK 的局按桌面完成走 */
    _chosenStartMode() {
      if (this._runStartMode === DESK) return { startMode: DESK };
      const choice = this._startChoice;
      if (!choice || choice.sessionKey !== this._sessionKey() || !this._startModesAvailable()) return null;
      return choice;
    },
    /** 整局是不是桌面完成:服务端记的 DESK,或本局选过 DESK(开局后 _startModesAvailable 变假,不能再走 _chosenStartMode,否则后面的站又报距离 — routes16 真机二轮) */
    _deskStart() {
      if (this._runStartMode === DESK) return true;
      const choice = this._startChoice;
      return !!choice && choice.startMode === DESK && choice.sessionKey === this._sessionKey();
    },
    _startModeParams() { return arriveParams(this._chosenStartMode()); },
    /** 开局被拦(太远 / 没定位):弹「换个方式开局」。返回 true = 已弹。
     *  resume = 被拦下的那个动作(如站点卡「开始任务」→ startGame);选好方式后直接接着做,不退回站点卡让玩家再点一次(routes16 真机) */
    _offerStartModes(resume, nav) {
      if (!this._startModesAvailable()) return false;
      this._startModeResume = typeof resume === 'function' ? resume : null;
      this._startModeChoices = startChoices(this._altStations, { nav: !!nav, loc: !!this._playLocationDeclined && !this.data.gpsOk });
      this.setData({ startModeSheetShow: true, startModeSheetItems: this._startModeChoices.map((c) => c.label) });
      return true;
    },
    onStartModeCancel() { this._startModeChoices = null; this._startModeResume = null; this.setData({ startModeSheetShow: false }); },
    onStartModeSelect(e) {
      const picked = (this._startModeChoices || [])[Number(e && e.detail && e.detail.index)];
      const resume = this._startModeResume;
      this._startModeChoices = null;
      this._startModeResume = null;
      this.setData({ startModeSheetShow: false });
      if (!picked || !this._startModesAvailable()) return;
      if (picked.startMode === NAV) { this.onGoStartNav(); return; }
      if (picked.startMode === LOC) { this._setPendingStart(resume || (() => this.onArriveTap())); this.onEnableLocation(); return; }
      const sessionKey = this._sessionKey();
      const go = () => {
        if (sessionKey !== this._sessionKey()) return;
        this._startChoice = Object.assign({ sessionKey }, arriveParams(picked));
        if (resume) resume(); else this.onArriveTap();
      };
      if (picked.startMode !== DESK) { go(); return; }
      cyModal.show({ title: DESK_LABEL, content: DESK_NOTE, confirmText: '开始', cancelText: '再想想',
        success: (r) => { if (r && r.confirm) go(); } });
    },
    /** 开局要去的那一站(到达目标)离多远:没定位 / 桌面完成 / 没坐标返回 null */
    _startMeters(n) {
      const loc = this._loc;
      return n && n.lat && n.lng && loc && !this._deskStart() ? this.haversine(loc.latitude, loc.longitude, n.lat, n.lng) : null;
    },
    /** r17 #6(c1 P0-2):开局拦截弹窗补上实际距离。只改「太远」那一句(或空文案),别的原样 */
    _farNote(message) {
      const n = this._arriveTarget(), far = farText(this._startMeters(n));
      if (message && !/太远/.test(message)) return message;
      return far ? '离起点太远：你离「' + stripNo(n.name).slice(0, 12) + '」' + far + '，请到起点 ' + ARRIVAL_START_RADIUS_TEXT + '内再开始'
        : message || '离起点太远，请到起点 ' + ARRIVAL_START_RADIUS_TEXT + '内再开始';
    },
    /** 腾讯地图导航去起点(到达目标那一站;wx.openLocation,节点坐标本来就是 GCJ-02,不需要定位权限)。卡上的钮直接绑它,不读事件参数 */
    onGoStartNav() {
      const n = this._arriveTarget();
      if (n && n.lat && n.lng) wx.openLocation({ latitude: Number(n.lat), longitude: Number(n.lng), name: stripNo(n.name), address: String(n.address || ''), scale: 17 });
    },
    /** r17 #6(c1 P0-2)「去起点」卡:本局还没开局时,故事流在首站截断处(第一章末)补一张 —— 起点名 / 地址 /(有定位时)距离与步行分钟 /
     *  「腾讯地图导航」「我到起点了」(= 章末那一行 onStoryDone:到站半屏,「我已到达」与 300–500 米到达政策照旧)。
     *  桌面完成 / 替代站开局 / 圣诞颂歌 / 故事玩法站 / 试玩不出;流里已有这一站的玩法块也不出 */
    _placeGoStart(items, readOnly) {
      const d = this.data, ch = d.chapter || {}, nx = d.nextNode || {};
      const n = !readOnly && !d.carol && (d.nodes || []).find((x) => String(x.nodeId) === String(nx.nodeId));
      if (!n || n.done || !n.lat || !n.lng || ch.ending || !this._startModesAvailable() || this._deskStart() || this._isStoryGame(n)
        || (n.chapterId != null && String(n.chapterId) !== String(ch.id)) || items.some((it) => String(it.nodeId) === String(n.nodeId))) return;
      items.push({ kind: 'gostart', nodeId: n.nodeId, name: stripNo(n.name), addr: String(n.address || '').slice(0, 40), far: farText(this._startMeters(n)) });
    },
    /** 定位读数变了:卡上的距离跟着变(按 10 米取整,不每米 setData) */
    _goStartSync() {
      const paras = this.data.chapterParas || [], k = paras.findIndex((p) => p.kind === 'gostart');
      const m = k < 0 ? null : this._startMeters((this.data.nodes || []).find((x) => String(x.nodeId) === String(paras[k].nodeId)));
      const far = farText(m == null ? m : Math.round(m / 10) * 10);
      if (k >= 0 && far !== paras[k].far) this.setData({ ['chapterParas[' + k + '].far']: far });
    },
  };
  return api;
}

const data = { startModeSheetShow: false, startModeSheetItems: [] };

module.exports = { DESK, ALT, NAV, LOC, data, methods, altStationsOf, normalizeRunStartMode, startChoices, arriveParams, farText };
