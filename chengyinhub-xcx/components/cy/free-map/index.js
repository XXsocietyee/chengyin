const { ROUTE_COLORS, ROUTE_BORDER_COLOR } = require('../../../utils/play-visual-tokens.js');
const BRAND = ROUTE_COLORS[0];
const { getPlayMapState } = require('../../../utils/play-state-contract.js');
const { readFontScale, mapFontSize } = require('../../../utils/font-scale.js');
const { drawPlayStateMarker, drawNumberedMarker } = require('../../../utils/play-marker-draw.js');
const { toneLines, toneCircle, ROAM_3D, paletteAccent } = require('../../../utils/map-style.js');
const TEAM_PIN_NEAR_NODE_M = 40;
const TEAM_PIN_NUDGE_PX = 42;
function nearM(lat1, lng1, lat2, lng2) {
  const k = Math.cos(((lat1 + lat2) / 2) * Math.PI / 180);
  const dy = (lat2 - lat1) * 111320, dx = (lng2 - lng1) * 111320 * k;
  return Math.sqrt(dx * dx + dy * dy);
}
// 保留 marker id(非真实 nodeId),onMarkerTap 需一并过滤,避免撞上真实 nodeId 误触发 pintap
const PLAYER_MARKER_ID = 99999;
const PET_MARKER_ID = 900003;
const ARROW_MARKER_ID = 99998;

// S2 前往中陪伴态:玩家→目标方位角(0~360,正北=0,顺时针),与微信 marker.rotate 语义一致,可裸跑单测
function bearingDeg(la1, lo1, la2, lo2) {
  const rad = (x) => x * Math.PI / 180;
  const phi1 = rad(la1), phi2 = rad(la2), dLambda = rad(lo2 - lo1);
  const y = Math.sin(dLambda) * Math.cos(phi2);
  const x = Math.cos(phi1) * Math.sin(phi2) - Math.sin(phi1) * Math.cos(phi2) * Math.cos(dLambda);
  const theta = Math.atan2(y, x);
  return (theta * 180 / Math.PI + 360) % 360;
}

// S5 M2:粗略平面距离(仅用于批次排序,非真实米数),裸跑单测友好
function _sqDist(la1, lo1, la2, lo2) {
  const dLat = la1 - la2, dLng = lo1 - lo2;
  return dLat * dLat + dLng * dLng;
}

// S5 M2:markers 依 refLat/refLng 距离升序切成每批 size 个的批次数组(纯函数,可裸跑单测)
function _batchByDistance(markers, refLat, refLng, size) {
  const withDist = (markers || []).map((m) => ({ m, d: _sqDist(refLat, refLng, m.latitude, m.longitude) }));
  withDist.sort((a, b) => a.d - b.d);
  const sorted = withDist.map((o) => o.m);
  const batches = [];
  for (let i = 0; i < sorted.length; i += size) batches.push(sorted.slice(i, i + size));
  return batches;
}

// L10-139:进程内共用的地图图标临时文件(基础 8 张 + 按需生成的序号图标)。
const SHARED_ICONS = { base: null, num: {}, stops: {}, pets: {} };
// 故事站卡的目的地和当前位置。其余地图继续用站点状态图标。
const STOP_COLORS = {
  stardust: ['#ffc46b', '#241400'], paper: ['#9e2c1e', '#fff6e4'],
  survival: ['#ff8a3c', '#241000'], cyber: ['#f4e800', '#0a0a0a']
};
// 站卡上带路的宠物：从动作图里取一格，叼着东西时旁边加一枚圆底。脚踩在 (60,144)，整张 120×150。
const PET = { w: 120, h: 150, x: 60, y: 144, px: 3 };
const picture = (cv, src) => new Promise((ok, no) => { const im = cv.createImage(); im.onload = () => ok(im); im.onerror = no; im.src = src; });
async function petIcon(p, look) {
  const cv = wx.createOffscreenCanvas({ type: '2d', width: PET.w * PET.px, height: PET.h * PET.px }), g = cv.getContext('2d');
  const [sheet, item] = await Promise.all([picture(cv, p.url), p.item ? picture(cv, p.item).catch(() => null) : null]);
  const wide = p.w / p.h > .97, k = 78 / 480, dw = (wide ? 560 : 480) * k, dh = (wide ? 560 : 508) * k, foot = (wide ? 496 : 470) * k;
  g.scale(PET.px, PET.px);
  g.drawImage(sheet, p.x, p.y, p.w, p.h, PET.x - dw / 2, PET.y - foot, dw, dh);
  if (item) {
    const x = p.top ? PET.x : PET.x + 26, y = p.top ? 33 : PET.y - 62, s = 46 / Math.max(item.width, item.height), w = item.width * s, h = item.height * s;
    g.beginPath(); g.arc(x, y, 31, 0, 7); g.fillStyle = (STOP_COLORS[look] || STOP_COLORS.stardust)[0]; g.fill();
    g.drawImage(item, x - w / 2, y - h / 2, w, h);
  }
  return new Promise((ok, no) => wx.canvasToTempFilePath({ canvas: cv, fileType: 'png', success: r => ok(r.tempFilePath), fail: no }));
}
async function stopIcons(g, save, look) {
  const [pin, ink] = STOP_COLORS[look];
  g.save();
  g.translate(54, 108); g.scale(1.8, 1.8);
  g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(-15, -20, -23, -28, -23, -37);
  g.arc(0, -37, 23, Math.PI, 0); g.bezierCurveTo(23, -28, 15, -20, 0, 0);
  g.fillStyle = pin; g.fill();
  g.beginPath(); g.arc(0, -37, 8, 0, 7); g.fillStyle = ink; g.fill();
  g.restore();
  const target = await save();
  g.clearRect(0, 0, 108, 108);
  g.beginPath(); g.arc(54, 54, 52, 0, 7); g.fillStyle = '#2f7bff'; g.fill();
  g.beginPath(); g.arc(54, 54, 30, 0, 7); g.fillStyle = BRAND; g.fill();
  return { target, player: await save() };
}

// 站卡上每次挂原生图都有独立编号，不能用上次的 updated 放行。
let stopSerial = 0;
function stopStyle(d) { return { subkey: d.subkey, layerStyle: d.layerStyle, tone: d.tone }; }

Component({
  properties: {
    scene:  { type: String, value: 'route' },
    nodes:  { type: Array,  value: [] },
    player: { type: Object, value: null },
    pet: { type: Object, value: null },
    // S2:{lat,lng,nodeId}|null。非空时目标 marker 放大+光晕,并在玩家位置画方向箭头(rotate=bearing)。
    // target=null(默认)时 _rebuild 里所有相关分支都不触发,行为与改动前完全一致(回归安全)。
    target: { type: Object, value: null },
    // 精简(故事流左上角的雷达小地图,2026-09-24):只画下一站和「我」,不画其它站的锁 / 序号胶囊 / 候选光圈
    stopLook: { type: String, value: '' },
    stopCard: { type: String, value: '' },
    compact: { type: Boolean, value: false },
    picked: { type: String, value: '', observer(n, o) { if (n !== o) this._rebuild(); } },   // 点中的那一站:图钉大一号
    rotate: { type: Number, value: 0 }, // 地图旋转角(度);故事流雷达跟随朝向用,缺省 0 = 正北朝上
    // 视野自动框住所有点(含「我」);fitPadding = [上,右,下,左] px。
    // 雷达小地图要它:以前固定 scale=16 以我为中心,下一站在 3km 外时圆里只有街道(2026-10-27 实测)。
    fit: { type: Boolean, value: false, observer(next, prev) {
      if (prev && !next && this.data.stopCard) this._resetView(this.data.center, this.data.scale || 16);
    } },
    fitPadding: { type: Array, value: [40, 40, 40, 40] },
    // 非空时视野只框这些点 [{latitude,longitude}](路线卡底图快照用)
    fitPoints: { type: Array, value: [], observer() { this._fit([]); } },
    center: { type: Object, value: { lat: 31.2304, lng: 121.4737 } },
    scale:  { type: Number, value: 16 },
    mapMarkers:   { type: Array, value: [] },
    mapPolyline:  { type: Array, value: [], observer() { this._mergeLines(); } },
    // 第九轮 m2:叠在路线之上的「走过的路 / 同场队伍」线,调用方不传就和以前一样
    trailPolyline: { type: Array, value: [], observer() { this._mergeLines(); } },
    mapPolygons:  { type: Array, value: [] },
    mapCircles:   { type: Array, value: [] },
    // 第九轮 m1 第 2 项:explore 场景的照片图钉 [{id,img,label,size,done}],id 与 mapMarkers 里同 id 的 marker 配对
    explorePins:  { type: Array, value: [] },
    // 第九轮 m2 第 2 项:同场其他队伍 [{id,lat,lng,img,color,tag}]。位置变了用 translateMarker 平滑挪过去
    teamPins: { type: Array, value: [], observer(next, prev) { this._moveTeamPins(next, prev); } },
    showControls: { type: Boolean, value: true },
    showPhotoCallouts: { type: Boolean, value: true },
    interactive:  { type: Boolean, value: true },
    accessibilityLabel: { type: String, value: '探索地图' },
    reducedMotion: {
      type: Boolean,
      value: false,
      observer(value) {
        if (!value) return;
        if (this._dropTimers) {
          this._dropTimers.forEach((timer) => clearTimeout(timer));
          this._dropTimers = [];
        }
        this._rebuild();
      }
    },
    // S9 暗色底图预留(regression-safe):微信 <map> 官方"个性化地图样式"属性,已核实
    // (developers.weixin.qq.com/miniprogram/dev/component/map.html,基础库 ≥2.3.0):
    //   subkey(String)     — 腾讯位置服务(LBS)控制台申请的个性化地图 key,官方默认 ''(不启用个性化)
    //   layerStyle(Number) — 个性化样式编号,透传为 wxml 的 layer-style 属性,官方默认 1(标准/浅色底图)
    // 二者默认值与微信 <map> 组件自身默认值完全一致 → 不传/传默认值时底图渲染与改动前逐字节相同。
    // 用户在控制台建好暗色样式后,把拿到的 subkey/编号通过 pages/play 的 MAP_DARK 常量传入即可点亮暗色。
    subkey:     { type: String, value: '' },
    layerStyle: { type: Number, value: 1 },
    // 第九轮 m4 第 2 项:底图是哪一套(black / white / paper / 2077;'' = 没配 key 的官方默认底图)。
    // 浅底上把白线白圈换成墨色,见 utils/map-style.js toneLines / toneCircle。
    tone: { type: String, value: '', observer(next, previous) {
      if (!this.data.stopCard && next !== previous && (next === '2077' || previous === '2077')) {
        const generation = this._mapGeneration = (this._mapGeneration || 0) + 1;
        this._fitRendered = false;
        clearTimeout(this._styleLoadTimer);
        this._styleVisibleAt = next === '2077' ? Date.now() + 3500 : 0;
        // 新样式使用新原生实例，旧实例的 updated 不能提前撤掉占位。
        this.setData({ mapInstances: [], mapLoaded: false }, () => {
          wx.nextTick(() => { if (!this._mapGone && generation === this._mapGeneration) this.setData({ mapInstances: [{ generation }] }); });
        });
      }
      this._mergeLines(); this._rebuild();
    } },
    // 2026-11-22 owner:主题配色(BLUE / RED / YELLOW / WHITE / DEFAULT);路线与光圈换成该配色的强调色,'' = 照旧
    palette: { type: String, value: '', observer(next, previous) { if (next !== previous) { this._mergeLines(); this._rebuild(); } } },
    // 第九轮 m4:漫游 16 级以上的 3D 楼块 + 俯仰(试做,默认关;开关在 utils/map-style.js ROAM_3D)
    tilt3d: { type: Boolean, value: false },
    showExit: { type: Boolean, value: false },
    exitTop: { type: Number, value: 52 }
  },
  data: { _center: { lat: 31.2304, lng: 121.4737 }, _scale: 16, markers: [], circles: [], photoCallouts: [], teamCallouts: [], lines: [], skew3d: ROAM_3D.skew, mapLoaded: false, mapInstances: [{ generation: 0 }] },
  // L10-034:页面一次 setData 同时改 nodes/player/target/compact 时只重建一次(原来每个属性各自重建)。
  observers: {
    'subkey, layerStyle, tone': function () {
      if (this.data.stopCard && this.data.stopStyle) this._stopRestyle();
    },
    'stopCard, stopLook, target': function () {
      if (this.data.stopCard || this.data.stopShade) this._mergeLines();
    },
    'nodes, player, target, compact, pet': function () { this._rebuild(); },
    // L10-141:center / scale 是调用方的属性;组件自己的移动 / 缩放只写内部 _center / _scale,调用方再设一次即同步回来。
    center(v) { if (v) this.setData({ _center: v }); },
    scale(v) { if (v) this.setData({ _scale: v }); },
  },
  lifetimes: {
    attached() {
      if (this.data.stopCard) {
        this._stopLock();
        this.setData({ stopStyle: stopStyle(this.data) });
        if (this._styled()) this._styleVisibleAt = Date.now() + 3500;
      }
      // 首值不只靠 observer:挂上时按调用方的 center / scale 对齐内部副本(2026-11-24 复核 #947,非上海城市首屏不能停在上海)
      if (this.data.center || this.data.scale) {
        this.setData({ _center: this.data.center || this.data._center, _scale: this.data.scale || this.data._scale });
      }
      if (this.data.tone === '2077' && !this._styleVisibleAt) this._styleVisibleAt = Date.now() + 3500;
      if (this.data.scene === 'explore') { this._icons = {}; return; }
      if (this.data.stopCard) this._mergeLines();
      this._genIcons().then(() => { if (!this._mapGone) this._rebuild(); });
    },
    // 卸载时清掉 dropIn 挂起的定时器,避免组件销毁后 setTimeout 仍触发 setData
    ready() { if (this.data.stopCard) this._stopMounted(this._stopToken); },
    detached() {
      this._mapGone = true;
      clearTimeout(this._stopTimer);
      clearTimeout(this._styleLoadTimer);
      if (this._dropTimers) { this._dropTimers.forEach((t) => clearTimeout(t)); this._dropTimers = []; }
      if (this._stopHeld) this.triggerEvent('stopguard', { token: this._stopHeld, hold: false });
      this._stopToken = 0;
    }
  },
  methods: {
    /* 换了样式的底图会先露一下官方那张；样式到了（onStyleReady）再化出来，等不到回话最多 3.5 秒 */
    _styled() { const s = this.data.stopStyle; return this.data.tone === '2077' || !!(this.data.stopCard && s && s.subkey); },
    _stopLock() {
      clearTimeout(this._stopTimer);
      this._stopToken = ++stopSerial;
      if (this._stopHeld) return;
      this._stopHeld = this._stopToken;
      this.triggerEvent('stopguard', { token: this._stopHeld, hold: true });
    },
    _stopMounted(token) {
      // 首次从 ready 起算，换代从新 map 已写到视图层起算。
      if (!token || this._mapGone || token !== this._stopToken) return;
      clearTimeout(this._stopTimer);
      this._stopTimer = setTimeout(() => this._stopRelease(token), 3000);
    },
    _stopRelease(token) {
      if (!token || this._mapGone || token !== this._stopToken) return;
      clearTimeout(this._stopTimer);
      this._stopToken = 0;   // 只放开换样式；图留到站卡自己撤走（真机：盖上题目就撤图，画面会整页锁死）
      this._stopRestyle();
    },
    _stopRestyle() {
      const d = this.data, old = d.stopStyle;
      if (!old || this._mapGone || this._stopToken || !d.mapInstances.length) return;
      if (old.subkey === d.subkey && old.layerStyle === d.layerStyle && old.tone === d.tone) return;
      const generation = this._mapGeneration = (this._mapGeneration || 0) + 1;
      this._fitRendered = false;
      clearTimeout(this._styleLoadTimer);
      this.setData({ mapInstances: [], mapLoaded: false }, () => wx.nextTick(() => {
        if (this._mapGone || generation !== this._mapGeneration) return;
        this._stopLock();
        const token = this._stopToken;
        this._styleVisibleAt = this.data.tone === '2077' || this.data.subkey ? Date.now() + 3500 : 0;
        this.setData({ stopStyle: stopStyle(this.data), mapInstances: [{ generation }] }, () => this._stopMounted(token));
      }));
    },
    onExitTap() { this.triggerEvent('exit'); },
    _mergeLines() {
      const base = this.data.mapPolyline || [], trail = this.data.trailPolyline || [];
      const { stopCard, stopLook, tone, palette, target } = this.data;
      const dark = tone ? tone === 'black' || tone === '2077' : stopLook !== 'paper' && palette !== 'WHITE';
      if (stopCard && dark && target) {
        // 原生面压暗底图，路线、标记和腾讯标识仍在上层。范围覆盖本章步行缩放。
        const points = [[-1,-1],[-1,1],[1,1],[1,-1]].map(([x, y]) => ({
          latitude: Math.max(-90, Math.min(90, target.lat + y)),
          longitude: Math.max(-180, Math.min(180, target.lng + x))
        }));
        const route = paletteAccent(palette, tone) || '#fff6d8';
        const lines = base.concat(trail).map(line => ({
          ...line, zIndex: 5, color: line.color === '#2f7bff' ? '#529aff' : route
        }));
        // 主题自己的深色底图已经够暗，再压一层就看不清路
        this.setData({ lines, stopShade: tone ? null : [{ points, fillColor: '#090e1cb8', strokeWidth: 0, strokeColor: '#00000000', zIndex: 0 }] });
        return;
      }
      if (this.data.stopShade) this.setData({ stopShade: null });
      this.setData({ lines: toneLines(trail.length ? base.concat(trail) : base, this.data.tone, this.data.palette) });
    },
    // 五种点位态 + 玩家图标离屏生成；定位/离线/打卡失败由地图外的状态卡承载。
    async _genIcons() {
      this._icons = {};
      // L10-139:图标临时文件本次启动内有效;各实例共用一份,不再每挂一次地图就画 8 张、存 8 次 PNG。
      this._numIcons = SHARED_ICONS.num;
      try {
        const cv = await new Promise((res, rej) =>
          this.createSelectorQuery().select('#iconcv').fields({ node: true }).exec(r =>
            r && r[0] && r[0].node ? res(r[0].node) : rej('no iconcv')));
        const S = 108; cv.width = S; cv.height = S;
        const g = cv.getContext('2d');
        const save = () => new Promise((res, rej) =>
          wx.canvasToTempFilePath({ canvas: cv, fileType: 'png', success: r => res(r.tempFilePath), fail: rej }));
        const look = this.data.stopLook;
        if (STOP_COLORS[look]) {
          this._icons = SHARED_ICONS.stops[look] || await stopIcons(g, save, look);
          SHARED_ICONS.stops[look] = this._icons;
          return;
        }
        if (SHARED_ICONS.base) {
          this._icons = Object.assign({}, SHARED_ICONS.base);
          this._iconCanvas = { g, S, save };
          return;
        }
        drawPlayStateMarker(g, S, 'target');      this._icons.target = await save();
        drawPlayStateMarker(g, S, 'actionable');  this._icons.actionable = await save();
        drawPlayStateMarker(g, S, 'completed');   this._icons.completed = await save();
        drawPlayStateMarker(g, S, 'candidate');   this._icons.candidate = await save();
        drawPlayStateMarker(g, S, 'restricted');  this._icons.restricted = await save();
        g.clearRect(0, 0, S, S);
        g.beginPath(); g.arc(S / 2, S / 2, 34, 0, 7); g.fillStyle = 'rgba(17,17,17,.28)'; g.fill();
        g.beginPath(); g.arc(S / 2, S / 2, 20, 0, 7); g.fillStyle = BRAND; g.fill();
        g.lineWidth = 8; g.strokeStyle = ROUTE_BORDER_COLOR; g.stroke();
        this._icons.player = await save();
        g.clearRect(0, 0, S, S);
        g.beginPath(); g.arc(S / 2, S / 2, 30, 0, 7); g.fillStyle = ROUTE_BORDER_COLOR; g.fill(); /* ds-ok 队伍图钉底圆,canvas 拿不到 var() */
        this._icons.team = await save();
        // S2 方向箭头(简单三角,尖端朝上/正北;实际朝向由 marker.rotate=bearing 顺时针转出)
        g.clearRect(0, 0, S, S);
        g.beginPath();
        g.moveTo(S / 2, 6); g.lineTo(S - 22, S - 16); g.lineTo(S / 2, S - 32); g.lineTo(22, S - 16);
        g.closePath();
        g.fillStyle = ROUTE_BORDER_COLOR; g.fill();
        g.lineWidth = 4; g.strokeStyle = BRAND; g.stroke();
        this._icons.arrow = await save();
        SHARED_ICONS.base = Object.assign({}, this._icons);
        this._iconCanvas = { g, S, save };
      } catch (e) { console.warn('icon gen fail'); this._icons = {}; }
    },
    // 带序号的点位图标按需生成(序号 × 状态),同一张离屏 canvas 串行画,生成完再重建一次。
    _ensureNumIcons(keys) {
      const cv = this._iconCanvas;
      const todo = keys.filter((k) => !this._numIcons[k]);
      if (!cv || !todo.length || this._numPending) return;
      this._numPending = true;
      (async () => {
        for (const k of todo) {
          if (this._mapGone) break;
          const i = k.indexOf(':');
          try { drawNumberedMarker(cv.g, cv.S, k.slice(0, i), k.slice(i + 1)); this._numIcons[k] = await cv.save(); }
          catch (e) { this._numIcons[k] = ''; }
        }
        this._numPending = false;
        if (!this._mapGone) this._rebuild();
      })();
    },
    _resetView(center, scale) {
      const targetCenter = center && center.lat && center.lng ? { lat: Number(center.lat), lng: Number(center.lng) } : this.data.center;
      const targetScale = Math.max(12, Math.min(19, Number(scale) || this.data.scale || 16));
      this._fitPts = null;
      this._fitKey = '';
      this._fitRendered = false;
      if (this._cameraFitted) {
        this._cameraFitted = false;
        const bump = targetScale >= 19 ? targetScale - 1 : targetScale + 1;
        this.setData({ _center: targetCenter, _scale: bump }, () => {
          if (!this._mapGone) this.setData({ _scale: targetScale });
        });
      } else {
        this.setData({ _center: targetCenter, _scale: targetScale });
      }
    },
    _fit(mk) {
      if (!this.data.fit) {
        if (this._cameraFitted && this.data.stopCard) this._resetView(this.data.center, this.data.scale || 16);
        return;
      }
      const fp = this.data.fitPoints || [];
      if (fp.length) {
        this._fitPts = fp;
        const k = JSON.stringify(fp);
        if (k === this._fitKey) return;
        this._fitKey = k; this._fitRendered = false;
        this._applyFit();
        return;
      }
      const nodes = mk.filter((m) => m.id !== ARROW_MARKER_ID && m.id !== PLAYER_MARKER_ID);
      const me = mk.find((m) => m.id === PLAYER_MARKER_ID);
      // 「我」离所有站都超过 5km 就不框进来:否则视野会缩到整个城市甚至全国(开发者工具模拟定位实测 12956km)。
      const near = me && nodes.some((m) => _sqDist(me.latitude, me.longitude, m.latitude, m.longitude) < 0.0025);
      const pts = nodes.concat(near || !nodes.length ? (me ? [me] : []) : []).map((m) => ({ latitude: m.latitude, longitude: m.longitude }));
      if (!pts.length) return;
      this._fitPts = pts;
      const key = JSON.stringify(pts);
      if (key === this._fitKey) return;
      this._fitKey = key;
      this._applyFit();
    },
    // 原生 map 还没铺出来时 includePoints 会被吞掉:bindupdated 渲染完再补一次(完成卡地图实测没框住)。
    _applyFit() {
      if (this._mapGone) return;
      const pts = this._fitPts;
      if (!pts || !pts.length) return;
      if (this.data.stopCard && pts.length > 1) {
        let span = 0;
        for (let i = 0; i < pts.length; i += 1) {
          for (let j = i + 1; j < pts.length; j += 1) {
            span = Math.max(span, nearM(pts[i].latitude, pts[i].longitude, pts[j].latitude, pts[j].longitude));
          }
        }
        // 站卡宽约 330px，两点隔开 1200m 以上就框不住街区了：只看目的地，和别的站卡一样大
        if (span > 1200) {
          const t = this.data.target || this.data.center;
          this._resetView(t, this.data.scale);
          return;
        }
      }
      try {
        const ctx = wx.createMapContext('fmap', this);
        if (pts.length === 1) this.setData({ _center: { lat: pts[0].latitude, lng: pts[0].longitude } });
        else if (ctx && ctx.includePoints) {
          ctx.includePoints({ points: pts, padding: this.data.fitPadding });
          this._cameraFitted = true;
        }
      } catch (e) { console.warn('fit fail'); }
    },
    _rebuild() {
      if (this._mapGone) return;
      // S5 M2 竞态修复:dropIn 挂起的分批 setTimeout 若在此时仍未跑完,会用过时闭包快照覆盖本次
      // _rebuild 的最新结果;_rebuild 是权威态,一旦真实触发就取消所有挂起的落地定时器。
      if (this._dropTimers) { this._dropTimers.forEach((t) => clearTimeout(t)); this._dropTimers = []; }
      if (!this._icons) return;
      // L10-140:explore 场景直接渲染调用方给的 mapMarkers / mapCircles,这里算出的 markers/circles/callouts 无处可用。
      if (this.data.scene === 'explore') return;
      const t = this.data.target;
      const mk = [];
      const photoCallouts = [];
      const needNum = [];
      const fontScale = readFontScale();
      (this.data.nodes || []).forEach(n => {
        if (!n.lat || !n.lng) return;
        const isTarget = !!(t && t.nodeId != null && String(t.nodeId) === String(n.nodeId));
        if (this.data.compact && !isTarget) return;
        if (isTarget && this.data.stopLook) {
          const size = this.data.compact ? 32 : 60;
          if (this._icons.target) mk.push({ id: Number(n.nodeId), latitude: n.lat, longitude: n.lng,
            iconPath: this._icons.target, width: size, height: size, anchor: { x: .5, y: 1 }, zIndex: 12 });
          return;
        }
        const state = getPlayMapState(n.state, isTarget);
        // 用户裁决:目标点不再叠黑色靶心大图 —— 「第 N 站」白标与图钉重合很花。
        // target 与普通待办同用白色小点,身份由白底高亮 callout(序号胶囊)单独承担。
        const label = n.reviewLabel ? String(n.reviewLabel) : String(n.num || '');
        // 有序号就画进圆里(numKey);生成好之前先用无字图标,不再挂浮在头上的序号胶囊。
        const numKey = n.num !== '' && n.num != null ? (state.key === 'target' ? 'actionable' : (state.markerKey || 'actionable')) + ':' + n.num : '';
        if (numKey) needNum.push(numKey);
        const numIcon = numKey && this._numIcons && this._numIcons[numKey];
        const icon = numIcon || this._icons[state.key === 'target' ? 'actionable' : state.markerKey] || this._icons.actionable;
        const sz = this.data.compact ? 22 : this.data.picked && this.data.picked === String(n.nodeId) ? 46 : 34; // 雷达圆只有 44px,34px 的点会盖住半个圆
        const m = { id: Number(n.nodeId), latitude: n.lat, longitude: n.lng,
          width: sz, height: sz, anchor: { x: .5, y: .5 }, zIndex: state.key === 'target' ? 12 : (state.key === 'completed' ? 3 : 9) };
        if (icon) m.iconPath = icon;
        if (this.data.showPhotoCallouts && state.key === 'completed' && n.imgUrl) {
          m.customCallout = { display: 'ALWAYS', anchorX: 0, anchorY: 0 };
          photoCallouts.push({ id: Number(n.nodeId), imgUrl: n.imgUrl, num: n.num });
        } else {
          // 名字 callout(FF-27 胶囊标)。
          // reviewLabel:通关回顾层用的成就气泡文案(如「首达 · 街角绿地」)。只有调用方显式给了
          // 才用它顶掉默认的序号胶囊 —— 不给就完全是原行为,现有调用点零影响。
          const highlighted = state.key === 'target' || state.key === 'actionable';
          // 标签为空就整个不挂 callout —— 自由探索不编号(调用方给 num=''),
          // 挂一个空胶囊等于在每个点上贴一块没有字的黑色小牌子。
          if (label && !this.data.compact && (n.reviewLabel || !numKey || !this._iconCanvas || this._numIcons[numKey] === '')) {
            m.callout = { content: label, color: highlighted ? '#111111' : '#fff', fontSize: mapFontSize(n.reviewLabel ? 10 : 11, fontScale),  /* ds-ok 原样搬进 if 的既有行,色值一字未改;原生 callout 只吃字面量,拿不到 var() */
              bgColor: highlighted ? BRAND : 'rgba(20,20,20,.9)',
              padding: n.reviewLabel ? 6 : 5, borderRadius: 8, display: 'ALWAYS', anchorY: -2 };
          }
        }
        mk.push(m);
      });
      const p = this.data.player;
      if (p && p.lat && p.lng && this._icons.player) {
        const psz = this.data.compact ? 20 : this.data.stopLook ? 26 : 30;
        mk.push({ id: PLAYER_MARKER_ID, latitude: p.lat, longitude: p.lng, width: psz, height: psz,
          anchor: { x: .5, y: .5 }, iconPath: this._icons.player, zIndex: 10 });
      }
      const pet = this.data.pet;
      if (pet && this.data.stopLook) {
        const key = [this.data.stopLook, pet.url, pet.x, pet.y, pet.item, pet.top].join('|');
        const icon = SHARED_ICONS.pets[key] || this._petShown;
        if (icon) mk.push({ id: PET_MARKER_ID, latitude: pet.lat, longitude: pet.lng, width: PET.w, height: PET.h,
          anchor: { x: .5, y: PET.y / PET.h }, iconPath: icon, zIndex: 13 });
        if (SHARED_ICONS.pets[key]) this._petShown = icon;
        else if (this._petJob !== key) {
          this._petJob = key;
          petIcon(pet, this.data.stopLook).then((path) => {
            SHARED_ICONS.pets[key] = path;
            if (!this._mapGone && this._petJob === key) this._rebuild();
          }, () => { if (this._petJob === key) this._petJob = ''; });
        }
      }
      // S2 方向箭头:target 非空且玩家位置有效时,在玩家位置放一个 rotate=bearing(玩家→目标) 的箭头 marker
      if (t && t.lat && t.lng && p && p.lat && p.lng && this._icons.arrow) {
        const asz = this.data.compact ? 26 : 40;
        mk.push({ id: ARROW_MARKER_ID, latitude: p.lat, longitude: p.lng, width: asz, height: asz,
          anchor: { x: .5, y: .5 }, iconPath: this._icons.arrow,
          rotate: bearingDeg(p.lat, p.lng, t.lat, t.lng), zIndex: 11 });
      }
      const teamCallouts = [];
      (this.data.teamPins || []).forEach((tp) => {
        if (!tp || !Number.isFinite(Number(tp.lat)) || !Number.isFinite(Number(tp.lng)) || !this._icons.team) return;
        const tsz = this.data.compact ? 18 : 30;
        // 第十二轮 k7(j4 F16):队伍头像落在某一站旁边时往右让开一个头像宽,不盖住站号
        const nearNode = (this.data.nodes || []).some((n) => n && n.lat && n.lng && nearM(Number(tp.lat), Number(tp.lng), Number(n.lat), Number(n.lng)) < TEAM_PIN_NEAR_NODE_M);
        mk.push({ id: Number(tp.id), latitude: Number(tp.lat), longitude: Number(tp.lng), width: tsz, height: tsz,
          anchor: { x: .5, y: .5 }, iconPath: this._icons.team, zIndex: 8,
          customCallout: { display: 'ALWAYS', anchorX: nearNode && !this.data.compact ? TEAM_PIN_NUDGE_PX : 0, anchorY: tsz } });
        teamCallouts.push({ id: Number(tp.id), img: tp.img || '', initial: tp.img ? '' : (tp.initial || ''), color: tp.color || '', tag: this.data.compact ? '' : (tp.tag || '') });
      });
      const circles = [];
      // 非强制候选用柔光外圈，与当前目标/已完成/受限态区分。
      (this.data.nodes || []).forEach(n => {
        const isTarget = !!(t && t.nodeId != null && String(t.nodeId) === String(n.nodeId));
        if (!this.data.compact && getPlayMapState(n.state, isTarget).key === 'candidate' && n.lat && n.lng && !isTarget) {
          circles.push(Object.assign({ latitude: n.lat, longitude: n.lng, radius: 22, strokeWidth: 1 }, toneCircle('candidate', this.data.tone, this.data.palette)));
        }
      });
      // 目标光晕:选中目标放大并加高亮外圈
      if (!this.data.stopLook && t && t.lat && t.lng) {
        circles.push(Object.assign({ latitude: t.lat, longitude: t.lng, radius: 34, strokeWidth: 2 }, toneCircle('target', this.data.tone, this.data.palette)));
      }
      this.setData({ markers: mk, circles, photoCallouts, teamCallouts });
      this._fit(mk);
      this._ensureNumIcons(Array.from(new Set(needNum)));
    },
    _moveTeamPins(next, prev) {
      const before = {};
      (prev || []).forEach((p) => { if (p) before[p.id] = p; });
      const moved = (next || []).filter((p) => p && before[p.id] && (before[p.id].lat !== p.lat || before[p.id].lng !== p.lng));
      const same = (next || []).length === (prev || []).length && (next || []).every((p) => p && before[p.id]);
      if (!moved.length || !same || this.data.reducedMotion) { this._rebuild(); return; }
      let ctx = null;
      try { ctx = wx.createMapContext('fmap', this); } catch (e) { ctx = null; }
      if (!ctx || !ctx.translateMarker) { this._rebuild(); return; }
      let left = moved.length;
      const settle = () => { left -= 1; if (left <= 0) this._rebuild(); };
      moved.forEach((p) => {
        try {
          ctx.translateMarker({ markerId: Number(p.id), destination: { latitude: Number(p.lat), longitude: Number(p.lng) },
            autoRotate: false, rotate: 0, duration: 1600, animationEnd: settle, fail: settle });
        } catch (e) { settle(); }
      });
    },
    onMarkerTap(e) {
      const id = e.detail.markerId;
      if (this.data.scene === 'explore') {
        this.triggerEvent('markertap', e.detail);
        return;
      }
      if (id === PLAYER_MARKER_ID || id === ARROW_MARKER_ID) return; // 保留 id 钉(玩家/方向箭头)不响应,防撞上真实 nodeId
      this.triggerEvent('pintap', { nodeId: id });
    },
    // 照片图钉是 customCallout:点在照片上派发的是 callouttap,按点 marker 同一条路走
    onCalloutTap(e) {
      const markerId = e && e.detail && e.detail.markerId;
      if (markerId == null) return;
      this.onMarkerTap({ detail: { markerId } });
    },
    onStyleReady(e) {
      if (this._mapGone) return;
      const generation = e && e.currentTarget && e.currentTarget.dataset && Number(e.currentTarget.dataset.generation);
      const detail = e && e.detail;
      if (generation !== (this._mapGeneration || 0) || !this.data.mapInstances.length
        || !detail || detail.ability !== 'layer-style' || detail.errCode !== 0) return;
      clearTimeout(this._styleLoadTimer);
      this.setData({ mapLoaded: true });
    },
    onUpdated(e) {
      if (this._mapGone) return;
      const generation = e && e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.generation;
      if (this.data.stopCard && (generation == null || generation === '')) return;
      if (!this.data.mapInstances.length || (generation != null && Number(generation) !== (this._mapGeneration || 0))) return;
      if (!this.data.mapLoaded) {
        const remaining = this._styled() ? Math.max(0, (this._styleVisibleAt || 0) - Date.now()) : 0;
        clearTimeout(this._styleLoadTimer);
        // shortcut: runtimes without layer-style readiness retain the measured 3.5s fallback.
        if (remaining) this._styleLoadTimer = setTimeout(() => {
          if (!this._mapGone && Number(generation || 0) === (this._mapGeneration || 0)) this.setData({ mapLoaded: true });
        }, remaining);
        else this.setData({ mapLoaded: true });
      }
      if (this.data.fit && this._fitKey && !this._fitRendered) { this._fitRendered = true; this._applyFit(); }
      this._holdScale();
      this.triggerEvent('updated', e.detail);
      if (this.data.stopCard) this._stopRelease(this._stopToken);
    },
    /* 真机偶尔不认刚挂上时给的 scale，整张卡缩成全城。画完问一次实际比例，不对就拨回来 */
    _holdScale() {
      const want = Number(this.data._scale), left = this._scaleTries == null ? 3 : this._scaleTries;
      if (!this.data.stopCard || this._cameraFitted || this._scaling || !want || !left) return;
      const ctx = wx.createMapContext && wx.createMapContext('fmap', this);
      if (!ctx || !ctx.getScale) return;
      this._scaleTries = left - 1;
      ctx.getScale({ success: (r) => {
        if (this._mapGone || this._cameraFitted || !(r && r.scale) || Math.abs(r.scale - want) < 0.5 || Number(this.data._scale) !== want) return;
        this._scaling = true;
        this.setData({ _scale: want >= 19 ? want - 1 : want + 1 }, () => { this._scaling = false; if (!this._mapGone) this.setData({ _scale: want }); });
      } });
    },
    onRegionChange(e) {
      this.triggerEvent('regionchange', Object.assign({}, e.detail || {}, {
        phase: (e.detail && e.detail.type) || e.type,
        causedBy: e.causedBy || (e.detail && e.detail.causedBy) || '',
      }));
    },
    onMapTap(e) { this.triggerEvent('blanktap', e.detail); },
    onPoiTap(e) { this.triggerEvent('poitap', e.detail); },
    getMapContext() { return wx.createMapContext('fmap', this); },
    recenter() {
      const p = this.data.player;
      if (p && p.lat) this.setData({ _center: { lat: p.lat, lng: p.lng } });
    },
    zoomIn()  { this.setData({ _scale: Math.min(19, this.data._scale + 1) }); },
    zoomOut() { this.setData({ _scale: Math.max(12, this.data._scale - 1) }); },
    zoomTo(s) { const v = Number(s); if (v > 0) this.setData({ _scale: Math.max(12, Math.min(19, Math.round(v))) }); },

    // S5 M1 相机俯冲落地(≈900ms,由 map 原生 includePoints 过渡承担,不手撸定时器)
    // 组件内 wx.createMapContext 必须传 this 作第二参,否则拿不到组件内 <map id="fmap">。
    // 无节点/坐标缺失时优雅跳过(不报错);末尾内联触发 dropIn() 播 M2。
    flyIn() {
      if (this.data.reducedMotion) {
        this._rebuild();
        return;
      }
      const pts = [];
      (this.data.nodes || []).forEach((n) => { if (n && n.lat && n.lng) pts.push({ latitude: n.lat, longitude: n.lng }); });
      const p = this.data.player;
      if (p && p.lat && p.lng) pts.push({ latitude: p.lat, longitude: p.lng });
      if (pts.length) {
        try {
          const ctx = wx.createMapContext('fmap', this);
          if (ctx && ctx.includePoints) ctx.includePoints({ points: pts, padding: [80, 80, 80, 80] });
        } catch (e) { console.warn('flyIn fail'); }
      }
      this.dropIn();
    },

    // M6 大卡开卡相机平移:选中节点落到上 1/3 视野,底部留白让半屏大卡遮住下半屏时选中点仍可见。
    // 与 flyIn 同源 map-context API(includePoints),各自命令式调用互不冲突;无坐标时优雅跳过。
    focusNode(lat, lng) {
      if (lat == null || lng == null) return;
      if (this.data.reducedMotion) {
        this.setData({ _center: { lat, lng } });
        return;
      }
      try {
        const ctx = wx.createMapContext('fmap', this);
        if (ctx && ctx.includePoints) {
          ctx.includePoints({ points: [{ latitude: lat, longitude: lng }], padding: [60, 60, 420, 60] });
        }
      } catch (e) { console.warn('focusNode fail'); }
    },

    // S5 M2 markers 依距离逐个落下(分批 setData 追加,marker 原生不能做 CSS 落下/回弹,
    // 分批逐现是最简可行的真实手段)。结束后 markers 必须等于 _rebuild() 的全量结果(回归安全)。
    dropIn() {
      if (this._mapGone) return;
      const full = (this.data.markers || []).slice();
      if (!full.length) return;
      if (this.data.reducedMotion) {
        this.setData({ markers: full });
        return;
      }
      if (this._dropTimers) this._dropTimers.forEach((t) => clearTimeout(t));
      this._dropTimers = [];
      const p = this.data.player;
      const c = this.data._center || {};
      const refLat = (p && p.lat) ? p.lat : (c.lat != null ? c.lat : full[0].latitude);
      const refLng = (p && p.lng) ? p.lng : (c.lng != null ? c.lng : full[0].longitude);
      const batches = _batchByDistance(full, refLat, refLng, 3); // 每批 3 个,间隔 70ms,由近及远
      this.setData({ markers: [] });
      let acc = [];
      batches.forEach((b, idx) => {
        const t = setTimeout(() => {
          if (this._mapGone) return;
          acc = acc.concat(b);
          // 最后一批直接落回 full,保证与 _rebuild 产物字节一致(不受排序/切片影响)
          this.setData({ markers: idx === batches.length - 1 ? full : acc.slice() });
        }, idx * 70);
        this._dropTimers.push(t);
      });
    }
  }
});
