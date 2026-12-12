// Presentation only: complete verified provider segments, or explicitly labelled chapter-local node previews.
// Does not calculate route distance, walking time, GPS validity, progress, completion or rewards.
const { readFontScale, mapFontSize } = require('../../../utils/font-scale.js');
function routeCoordinate(value, limit) {
  if (typeof value !== 'number' && typeof value !== 'string') return null;
  if (typeof value === 'string' && !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(value.trim())) return null;
  const number = Number(value);
  return Number.isFinite(number) && Math.abs(number) <= limit ? number : null;
}
function routePoint(row) {
  if (!row || typeof row !== 'object' || Array.isArray(row)) return null;
  const latitude = routeCoordinate(row.latitude === undefined ? row.lat : row.latitude, 90);
  const longitude = routeCoordinate(row.longitude === undefined ? row.lng : row.longitude, 180);
  return latitude === null || longitude === null ? null : { latitude, longitude };
}

/* 取景:包围盒中心(不再取第一个点当中心),以及 mapContext.includePoints 用的边距 */
/* 上 36 容下图钉本体,下 44 让开左下角的来源说明行;左右 24。原 [60,40,60,40] 在 210px 高的地图上只剩中间三分之一 */
const FIT_PADDING = [36, 24, 44, 24];
function boundsCenter(points) {
  const list = (points || []).filter(function (p) { return routePoint(p) !== null; });
  if (!list.length) return { latitude: 0, longitude: 0 };
  const lat = list.map(function (p) { return Number(p.latitude); });
  const lng = list.map(function (p) { return Number(p.longitude); });
  return {
    latitude: (Math.min.apply(null, lat) + Math.max.apply(null, lat)) / 2,
    longitude: (Math.min.apply(null, lng) + Math.max.apply(null, lng)) / 2
  };
}

const PIN_DIR = '/pages/topic/images/pins/';
const PIN_MAX_PREBUILT = 20;
const PIN_THEME_PREFIX = {
  black: '',
  white: 'white-',
  paper: 'paper-',
  '2077': '2077-',
};
const PIN_LABEL_COLOR = {
  black: '#111111',
  white: '#FFFFFF',
  paper: '#FAF5EC',
  '2077': '#09131C',
};

function normalizeMapKind(mapKind) {
  const k = String(mapKind || 'black').toLowerCase();
  return Object.prototype.hasOwnProperty.call(PIN_THEME_PREFIX, k) ? k : 'black';
}

function pinIconPath(seq, selected, mapKind) {
  const kind = normalizeMapKind(mapKind);
  const prefix = PIN_THEME_PREFIX[kind];
  const sel = kind === 'black' && selected ? 'sel-' : '';
  if (seq >= 1 && seq <= PIN_MAX_PREBUILT) {
    return PIN_DIR + 'pin-' + prefix + sel + seq + '.png';
  }
  return PIN_DIR + 'pin-' + prefix + sel + 'base.png';
}

function buildMarker(node, i, fontScale, selected, mapKind) {
  const kind = normalizeMapKind(mapKind);
  const point = routePoint(node);
  const seq = i + 1;
  const size = selected ? 34 : 28;
  const marker = {
    id: i, latitude: point.latitude, longitude: point.longitude,
    width: size, height: size,
    anchor: { x: 0.5, y: 0.5 },
    zIndex: selected ? 20 : 10 + i,
    iconPath: pinIconPath(seq, selected, kind),
    nodeName: node.name || ('第' + seq + '站'),
    nodeAddress: node.address || '',
    callout: {
      content: seq + (node.name ? ' · ' + node.name : ''),
      color: '#FFFFFF', bgColor: '#1A1A1A', /* ds-ok: 原生地图callout不支持CSS token，沿用既有颜色 */
      padding: 6, borderRadius: 8, fontSize: mapFontSize(11, fontScale), display: 'BYCLICK'
    }
  };
  if (seq > PIN_MAX_PREBUILT) {
    marker.label = {
      content: String(seq),
      color: PIN_LABEL_COLOR[kind] || '#111111',
      fontSize: mapFontSize(11, fontScale),
      textAlign: 'center',
      anchorX: 0,
      anchorY: -10
    };
  }
  return marker;
}

function selectMarker(markers, selectedId, mapKind) {
  const kind = normalizeMapKind(mapKind);
  const sel = Number(selectedId);
  return (Array.isArray(markers) ? markers : []).map(function (m, i) {
    const seq = i + 1;
    const isSel = Number(m.id) === sel;
    const size = isSel ? 34 : 28;
    return Object.assign({}, m, {
      width: size,
      height: size,
      zIndex: isSel ? 20 : 10 + i,
      iconPath: pinIconPath(seq, isSel, kind)
    });
  });
}

function build(chaptersList, opts) {
    const mapKind = normalizeMapKind(opts && opts.mapKind);
    const chapters = (Array.isArray(chaptersList) ? chaptersList : []).filter(function (chapter) {
      return chapter && typeof chapter === 'object' && !Array.isArray(chapter);
    });
    const valid = [], polyline = [];
    let roadSegments = 0, straightSegments = 0;
    chapters.forEach(function (chapter) {
      const nodes = (Array.isArray(chapter.nodes) ? chapter.nodes : []).slice().sort(function (a, b) {
        return (Number(a && a.sortId) || 0) - (Number(b && b.sortId) || 0);
      }).filter(function (node) { return routePoint(node) !== null; });
      nodes.forEach(function (node) { valid.push(node); });
      let points = [];
      if (chapter.routeGeometryAvailable === true && !chapter.routeGeometryErrorCode) {
        try {
          const geometry = typeof chapter.routeGeometry === 'string' ? JSON.parse(chapter.routeGeometry) : chapter.routeGeometry;
          // 不过滤坏道路点：任何断点都让整章道路降级，不能跳点后虚连成道路。
          if (Array.isArray(geometry) && geometry.length >= 2 && Array.from(geometry).every(function (row) { return routePoint(row) !== null; }))
            points = geometry.map(routePoint);
        } catch (error) { points = []; }
      }
      const road = points.length >= 2;
      if (road) roadSegments += 1;
      else points = nodes.map(routePoint);
      if (points.length >= 2) {
        if (!road) straightSegments += 1;
        polyline.push({
          points: points, color: '#3466C2', width: 4, borderColor: '#0F1B30', borderWidth: 1, /* 业主 12-11:城市定向蓝,压深贴合底图 */ /* ds-ok: 原生地图不支持CSS token，高对比橙色路线在浅/深底均清晰 */
          arrowLine: road, dottedLine: !road
        });
      }
    });
    const fontScale = readFontScale();
    const markers = valid.map(function (node, i) {
      return buildMarker(node, i, fontScale, false, mapKind);
    });
    // 包含道路以及所有节点，不能因为某章已有道路就把另一章单独的节点排除出视野。
    const include = markers.map(function (marker) { return { latitude: marker.latitude, longitude: marker.longitude }; });
    polyline.forEach(function (line) { line.points.forEach(function (point) { include.push(point); }); });
    const source = roadSegments ? (straightSegments ? '道路段参考 · 虚线为节点直线预览，章间未规划' : '道路段参考 · 按章节分段，章间未规划')
      : (straightSegments ? '节点直线预览 · 尚未规划步行路线，章间未规划' : '仅显示节点位置 · 尚未规划步行路线，章间未规划');
    return {
      routeReady: include.length > 0,
      routeIsRoad: roadSegments > 0 && straightSegments === 0,
      routeSourceText: include.length ? source : '', routeMarkers: markers, routePolyline: polyline, routeIncludePoints: include,
      mapLatitude: boundsCenter(include).latitude,
      mapLongitude: boundsCenter(include).longitude
    };
}

module.exports = { build, selectMarker, pinIconPath, routeCoordinate, routePoint, boundsCenter, FIT_PADDING };
