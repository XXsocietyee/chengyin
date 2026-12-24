// CG-ALL-11 开局方式(业主 2026-11-17 批准;后端 #866 RunStartMode / IShopDayProofService 为准):
//   · /api/play/nodes 下发 altStations([{ id, name, longitude, latitude }],路线替代起点)与 runStartMode(DESK / ALT / null)
//   · 本局第一次 /api/play/arrive 可带 startMode=DESK(桌面完成:不定位开局,整局奖励只发探索值与徽章)
//     或 startMode=ALT + altStationId(在替代站 300 米内开局,半径 / 精度 / 守卫照旧,服务端判)
//   · 只用于城市定向(mode 1)且本局还没开局;自由探索、预览不出
// index.js 的 UI 门禁基线按行号登记,这里放方法,index.js 只在原行上挂钩(不增删行)。
const cyModal = require('../../../utils/modal.js');
const storyResume = require('./story-resume.js');
const { ARRIVAL_START_RADIUS_TEXT } = require('./arrival-radius.js');

const DESK = 'DESK';
const ALT = 'ALT';
const DESK_LABEL = '桌面完成';
const DESK_NOTE = '不用到现场，这一局只得探索值与徽章。';
// r17 #6 首局到站:NAV = 腾讯地图导航去起点;LOC = 我已在现场,开启定位(拒过定位才出)。都只是动作,不进 arrive 参数
const { distanceText, walkMinutes, stripNo } = require('./flow-walk.js');   // 与罗盘 / 路线卡同一口径(80 米/分钟)

/** 「约 1.2 公里 · 步行 15 分钟」;没有距离返回 '' */
function farText(m) { return m != null && m >= 0 ? '约 ' + distanceText(m) + ' · 步行 ' + walkMinutes(m) + ' 分钟' : ''; }

/** /nodes 的 altStations:只收有 id 与名字的行,坐标原样留给服务端判 */
function altStationsOf(raw) {
  return (Array.isArray(raw) ? raw : [])
    .filter((row) => row && row.id != null && String(row.id) !== '' && typeof row.name === 'string' && row.name.trim())
    .map((row) => ({ id: String(row.id), name: row.name.trim() }));
}

/** 跳过完成的站(0 分辅助完成):不算开局证明 */
function skippedOnly(n) {
  return !!n.skipped || String(n.completionMode || '').toUpperCase() === 'SKIPPED';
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
  return (o.nav ? [{ startMode: 'NAV', label: '导航去起点' }] : [])
    .concat(o.loc ? [{ startMode: 'LOC', label: '我已在现场 · 开启定位' }] : [])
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
      this._runStartedFact = typeof data.runStarted === 'boolean' ? data.runStarted : null;   // 业主 12-22:服务端判的本局已开局(跳过不算);老服务端不下发 = null
    },
    /** 业主 2026-12-22(z50 Q108h):本局是否已开局。跳过的站不算开局(拒了定位跳过首站,后面「开始任务」仍要过开局闸);
     *  服务端说已开局(含先到达再跳过的站)就是已开局;本地刚完成一站(不是跳过)也算 */
    _runStartedNow() {
      if (this._runStartedFact === true) return true;
      return (this.data.nodes || []).some((n) => n && n.done && !skippedOnly(n));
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
    /** 开了掷骰的:选好的开局方式随到达发出去那一刻记进这一局,没送到又重进的不再问一遍。还没答完的不记,下次来可以重选 */
    /** 选好了一种。开了掷骰的记着是哪个账号的哪一局；桌面完成选过就存进这一局，退出再进不再问 */
    _pickStart(c) {
      const dice = !!(this.data.dice || {}).on;
      this._startChoice = Object.assign({ sessionKey: this._sessionKey() }, dice ? { run: this._startRun() } : null, c);
      if (dice && c.startMode === DESK) this._keepStart();
    },
    _startRun() { const s = this._runSessionScope(); return s.memberId + ':' + s.routeSessionId; },
    _keepStart() { const c = this._chosenStartMode(); if (c) storyResume.patch(this._runSessionScope(), { startChoice: arriveParams(c) }); },
    _savedStart() {
      const key = this._sessionKey(), run = this._startRun(), was = this._startChoice;
      if (was && was.sessionKey === key) {
        if (was.run == null || was.run === run) return;
        if (/:$/.test(was.run) && run.startsWith(was.run)) { was.run = run; if (was.startMode === DESK) this._keepStart(); return; }   // 选的时候还没有局号
        this._startChoice = null;   // 换了一局、换了账号
      }
      const c = storyResume.read(this._runSessionScope()).startChoice;
      if (c && c.startMode) this._startChoice = Object.assign({ sessionKey: key, run }, c);
    },
    _startModeParams() { return arriveParams(this._chosenStartMode()); },
    /** routes16 三轮 P0:玩家点了「暂不开启」又没选开局方式 → 开局那次到达在端上永远发不出去(缺定位),玩完首站故事卡死在 0/N。
     *  没有站点码可扫的路线(扫码到达也没有)把拒绝定位当作桌面完成:记下 DESK,到达带 startMode=DESK,服务端照桌面完成开局。
     *  有站点码的路线不动(还能扫码到达,不悄悄降成只发探索值)。返回 true = 已改成桌面完成 */
    _declinedDesk(resume) {
      if (this._savedDecline) this._savedDecline();
      if (!this._playLocationDeclined || this.data.gpsOk || this._chosenStartMode() || !this._startModesAvailable()
        || (typeof this._hasStationCodes === 'function' && this._hasStationCodes())) return false;
      // review-1221 P1-10:奖励会变少,先问一句(与主动选「桌面完成」同一个确认框),点「开始」才按桌面完成接着做被拦下的那一步
      // z49 Q107c:首站开局闸(_startGate,点「开始任务」)就问,不再等玩完这一站、到达时才问;resume = 被拦下的动作(开玩法),缺省 = 到达
      if (this._deskAsking) return true;
      const sessionKey = this._deskAsking = this._sessionKey();
      const done = (r) => { this._deskAsking = ''; if (r && r.confirm && sessionKey === this._sessionKey()) { this._pickStart({ startMode: DESK }); if (typeof resume === 'function') resume(); else this.onArriveTap(); } };
      cyModal.show({ title: '没开定位，按' + DESK_LABEL + '？', content: DESK_NOTE, confirmText: '开始', cancelText: '再想想', success: done, fail: done });
      return true;
    },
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
      if (picked.startMode === 'NAV') { this.onGoStartNav(); return; }
      if (picked.startMode === 'LOC') { this._setPendingStart(resume || (() => this.onArriveTap())); this.onEnableLocation(); return; }
      const sessionKey = this._sessionKey();
      const go = () => {
        if (sessionKey !== this._sessionKey()) return;
        this._pickStart(arriveParams(picked));
        if (resume) resume(); else this.onArriveTap();
      };
      if (picked.startMode !== DESK) { go(); return; }
      cyModal.show({ title: DESK_LABEL, content: DESK_NOTE, confirmText: '开始', cancelText: '再想想',
        success: (r) => { if (r && r.confirm) go(); } });
    },
    /** 到达目标那一站离多远:没定位 / 桌面完成 / 没坐标返回 null */
    _startMeters(n) {
      const loc = this._loc;
      return n && n.lat && loc && !this._deskStart() ? this.haversine(loc.latitude, loc.longitude, n.lat, n.lng) : null;
    },
    /** r17 #6(c1 P0-2):开局拦截弹窗补上实际距离。只改「太远」那一句(或空文案),别的原样 */
    _farNote(message) {
      const n = this._arriveTarget(), far = farText(this._startMeters(n));
      if ((message && !/太远/.test(message)) || !this._startLocationNeeded()) return message;   // 后面的站不写「起点」
      return '离起点太远' + (far ? '：你离「' + stripNo(n.name) + '」' + far : '') + '，请到起点 ' + ARRIVAL_START_RADIUS_TEXT + '内再开始';
    },
    /** 腾讯地图导航去起点(到达目标那一站;wx.openLocation,节点坐标本来就是 GCJ-02,不需要定位权限)。卡上的钮直接绑它,不读事件参数 */
    onGoStartNav() {
      const n = this._arriveTarget();
      if (n && n.lat) wx.openLocation({ latitude: Number(n.lat), longitude: Number(n.lng), name: stripNo(n.name), address: n.address || '', scale: 17 });
    },
    /** r17 #6(c1 P0-2)「去起点」卡:本局还没开局时,故事流在首站截断处(第一章末)补一张 —— 起点名 / 地址 /(有定位时)距离与步行分钟 /
     *  「腾讯地图导航」「我到起点了」(= 章末那一行 onStoryDone:到站半屏,「我已到达」与 300–500 米到达政策照旧)。
     *  _startModesAvailable 已排除:已开局 / 替代站或桌面完成(服务端记的)/ 圣诞颂歌 / 试玩 / 非城市定向;另排除本局选了桌面完成、故事玩法站、首站不在本章、流里已有这一站的玩法块。
     *  距离取开章那一刻的读数(包体棘轮只剩 1KB,不另做逐次刷新;走过去看腾讯地图,到了有 50 米横幅) */
    _placeGoStart(items, readOnly) {
      if ((this.data.dice || {}).on) { if (!readOnly) this._savedStart(); return; }   // 开了掷骰的只有正文最后那一格空位(dice-seat.js)
      const d = this.data, nx = d.nextNode || {}, n = (d.nodes || []).find((x) => String(x.nodeId) === String(nx.nodeId));
      if (readOnly || !n || !n.lat || !this._startModesAvailable() || this._deskStart() || this._isStoryGame(n)
        || String(n.chapterId) !== String((d.chapter || {}).id) || items.some((it) => String(it.nodeId) === String(n.nodeId))) return;
      items.push({ kind: 'gostart', nodeId: n.nodeId, name: stripNo(n.name), addr: n.address || '', far: farText(this._startMeters(n)) });
    },
  };
  return api;
}

const data = { startModeSheetShow: false, startModeSheetItems: [] };

module.exports = { DESK, ALT, data, methods, altStationsOf, normalizeRunStartMode, startChoices, arriveParams, farText, skippedOnly };
