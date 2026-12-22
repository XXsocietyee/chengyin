'use strict';
const toast = require('../../../../utils/toast.js');
const { haptic } = require('../../../../utils/motion.js');
const C = require('../../utils/carol-items.js');

const STORE_KEY = 'cy_carol_trees_v1';
const SEEN_KEY = 'cy_carol_trees_seen_v1';
const AREA_NAME_KEY = 'cy_carol_area_name_v1';
const AREA_KEY = 'cy_carol_area_v1';
// 2026-12-18 业主:一城一票,开局选一带、随时可换(与服务端 XmasCardClaimApplication.CITY_AREAS 同组;同城几个区域拍的都算)
const CITY_AREAS = [
  [['9920001', '南京西路 · 静安寺一带'], ['9921601', '愚园路 · 江苏路到中山公园一带']],
  [['9920101', '中环一带'], ['9920201', '湾仔 · 铜锣湾一带'], ['9920301', '西九 · 尖沙咀海旁一带'], ['9920401', '尖沙咀 · 尖东一带']],
  [['9920501', '路氹西 · 银河到威尼斯人一带'], ['9920601', '路氹东 · 新濠天地到美狮美高梅一带'], ['9920701', '新口岸到议事亭前地一带']],
  [['9920901', '福田 · 卓悦中心到 COCO Park 一带'], ['9921001', '宝安 · 前海壹方城到大仟里一带']],
];
function areasOf(topicId) {
  const g = CITY_AREAS.find((x) => x.some((a) => a[0] === String(topicId)));
  return g ? g.map((a) => ({ topicId: a[0], name: a[1] })) : [];
}   // 每局选的那一带(只是指引;同城几个区域拍的都算)
const CATALOG_URL = 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/xfer-20261207/xmas/catalog.json';
const TREE_ART = 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/xfer-20261207/xmas-map/tree3d.png';
const DEFAULT_PRIZE = '集齐 5 棵、走完全程，截图圣诞树合集，小红书私信「城⁠瘾」参加千元抽奖（1 月 3 日抽出 1 位）';
// 2026-12-18 业主:每条路线都找 5 棵圣诞树(任意圣诞树都算,须在本路线这一带现场拍),集齐 + 走完 = 参加千元抽奖
const DEFAULT_SH_TREES = [1, 2, 3, 4, 5].map((n) => ({ id: 'sh-t' + n, img: TREE_ART, look: '' }));

const NO_RUN = '这一局还没连上，稍后再试';

let _remoteCache = null;

function readMap(key) {
  try {
    const v = wx.getStorageSync(key);
    return v && typeof v === 'object' ? v : {};
  } catch (e) { return {}; }
}
function writeMap(key, val) {
  try { wx.setStorageSync(key, val); } catch (e) {}
}

Component({
  properties: {
    show: { type: Boolean, value: false },
    inline: { type: Boolean, value: false },
    topicId: { type: String, value: '' },
    routeSessionId: { type: null, value: null },
    preview: { type: Boolean, value: false },   // 试玩 / 演示:没有局号,本机放行;正式局一律走服务端 /tree-verify
    city: { type: String, value: 'sh' },
    look: { type: String, value: '' },
    reducedMotion: { type: Boolean, value: false },
    customTrees: { type: null, value: null },
  },
  data: {
    keep: false,
    popOn: false,
    kicker: '千元抽奖 · 0 / 5',
    title: '在这一带找 5 棵圣诞树',
    body: '任意圣诞树都算，须在这一带现场拍。' + DEFAULT_PRIZE + '。',
    taskSub: '任意圣诞树都算，须在这一带现场拍。' + DEFAULT_PRIZE + '。',
    acts: [{ text: '收到', value: 'go' }],
    trees: [],
    pick: -1,
    rulesOn: false,
    noActs: [],
    areas: [],
    areaName: '',
    areaIdx: -1,
    areaOpen: false,
    doneCount: 0,
    total: 5,
    feedback: '',
    feedbackErr: false,
    cam: { show: false, idx: 0, title: '拍一棵圣诞树', note: '对准这一带的一棵圣诞树按下快门', judging: false, passed: false, flagged: false, degraded: false, verified: false, reason: '', url: '', tries: 0 },
  },
  observers: {
    show(v) {
      if (this.data.inline) return;
      clearTimeout(this._pt);
      if (v) {
        this.setData({ keep: true, pick: -1, rulesOn: false });
        this._refresh();
        this._loadRemote();
        this._syncServer();
        // 开局自动弹:等章节入场、转场与返回守卫都落定再弹(真机上同一刻叠加会让整页点不动)
        const wait = this._opened ? 0 : 1200;
        this._opened = true;
        this._pt = setTimeout(() => { if (!this._gone && this.data.show) this.setData({ popOn: true }); }, wait);
      } else {
        if (this.data.popOn) this.setData({ popOn: false });
      }
      if (!v && this.data.keep) {
        clearTimeout(this._kt);
        this._kt = setTimeout(() => { if (!this._gone && !this.data.show) this.setData({ keep: false }); }, this.data.reducedMotion ? 0 : 280);
      }
    },
    'topicId, routeSessionId'() { this._area(); },
    'topicId, city, customTrees, routeSessionId'() {
      if (this.data.show || this.data.inline) {
        this._refresh();
        this._syncServer();
      }
    },
  },
  lifetimes: {
    attached() {
      this._fxMap = {};
      this._refresh();
      this._area();
      if (this.data.inline) {
        this._loadRemote();
        this._syncServer();
      }
    },
    detached() {
      this._gone = true;
      clearTimeout(this._kt);
      clearTimeout(this._pt);
      clearTimeout(this._camGuardT);
      (this._timers || []).forEach(clearTimeout);
    },
  },
  methods: {
    _later(fn, ms) {
      if (this._gone) return;
      (this._timers = this._timers || []).push(setTimeout(fn, ms));
    },
    _area() {
      const list = areasOf(this.data.topicId);
      if (!list.length) { if (this.data.areaName) this.setData({ areas: [], areaName: '', areaIdx: -1 }); return; }
      const saved = readMap(AREA_KEY)[this._scopeKey()];
      let i = list.findIndex((a) => String(a.topicId) === String(saved));
      if (i < 0) i = list.findIndex((a) => String(a.topicId) === String(this.data.topicId));
      if (i < 0) i = 0;
      if (i !== this.data.areaIdx || list[i].name !== this.data.areaName) this.setData({ areas: list, areaIdx: i, areaName: list[i].name });
    },
    onAreaToggle() { if ((this.data.areas || []).length > 1) this.setData({ areaOpen: !this.data.areaOpen }); },
    onAreaPick(e) {
      const i = Number(((e && e.currentTarget && e.currentTarget.dataset) || {}).i);
      const a = (this.data.areas || [])[i];
      if (!a) return;
      const all = readMap(AREA_KEY);
      all[this._scopeKey()] = a.topicId;
      writeMap(AREA_KEY, all);
      const names = readMap(AREA_NAME_KEY);   // 1.06 安卓走查:收尾纪念卡写玩家选的这一带(pages/play/utils/xmas-play.js 读同一键)
      names[this._scopeKey()] = a.name;
      names['t' + this.data.topicId] = a.name;   // 局号还没到时也认得出
      writeMap(AREA_NAME_KEY, names);
      this.setData({ areaIdx: i, areaName: a.name, areaOpen: false });
    },
    _scopeKey() { return String(this.data.routeSessionId || this.data.topicId || this.data.city || 'sh'); },
    _baseConfig() {
      if (Array.isArray(this.data.customTrees) && this.data.customTrees.length) {
        return { trees: this.data.customTrees, prize: DEFAULT_PRIZE };
      }
      return { trees: DEFAULT_SH_TREES, prize: DEFAULT_PRIZE };   // 每条路线同一套:5 个空格,拍到哪棵放哪格
    },
    _loadRemote() {
      return;   // 2026-12-18:不再读远端神秘树清单(任意圣诞树都算)
      wx.request({
        url: CATALOG_URL,
        dataType: 'json',
        timeout: 4000,
        success: (res) => {
          if (this._gone) return;
          if (res && res.statusCode === 200 && res.data && Array.isArray(res.data.cities)) {
            _remoteCache = res.data;
            this._refresh();
          }
        },
        fail: () => {},
      });
    },
    _syncServer() {
      const runId = this.data.routeSessionId;
      if (!runId || this._syncing) return;
      this._syncing = true;
      C.req('/api/xmas-card/trees', { routeSessionId: runId }).then((res) => {
        this._syncing = false;
        if (this._gone || !res || res._err || !Array.isArray(res.items)) return;
        const all = readMap(STORE_KEY);
        const scope = this._scopeKey();
        const next = Object.assign({}, all[scope] || {});
        res.items.forEach((it) => {
          if (it && it.passed) next['sh-t' + it.index] = it.photo || true;
        });
        all[scope] = next;
        writeMap(STORE_KEY, all);
        this._refresh();
      });
    },
    _refresh() {
      const cfg = this._baseConfig();
      const raw = cfg.trees || [];
      if (!raw.length) return;
      const saved = readMap(STORE_KEY)[this._scopeKey()] || {};
      const fx = this._fxMap || {};
      const trees = raw.map((t) => ({
        id: String(t.id),
        img: typeof saved[String(t.id)] === 'string' && saved[String(t.id)] ? saved[String(t.id)] : t.img,   // 拍到了就放自己的照片
        look: '',
        got: !!saved[String(t.id)],
        photo: typeof saved[String(t.id)] === 'string' ? saved[String(t.id)] : '',
        fx: fx[String(t.id)] || '',
      }));
      const done = trees.filter((t) => t.got).length;
      const total = trees.length;
      const allDone = done >= total && total > 0;
      const title = allDone ? '5 棵圣诞树已集齐' : '在这一带找 ' + total + ' 棵圣诞树';
      const body = allDone
        ? '走完全程，在结尾「圣诞礼物」领抽奖凭证，截图私信小红书「城瘾」。'
        : '任意圣诞树都算，须在这一带现场拍。' + DEFAULT_PRIZE + '。';
      const taskSub = body;
      this.setData({
        trees,
        doneCount: done,
        total,
        kicker: '千元抽奖 · ' + done + ' / ' + total,
        title,
        body,
        taskSub,
        acts: [{ text: '收到', value: 'go' }],
      });
      this.triggerEvent('progress', { done, total });
    },
    _setFx(id, fx) {
      this._fxMap = this._fxMap || {};
      this._fxMap[id] = fx;
      this._refresh();
    },
    _playSuccess(id, photo) {
      const all = readMap(STORE_KEY);
      const scope = this._scopeKey();
      all[scope] = Object.assign({}, all[scope] || {}, { [id]: photo || true });
      writeMap(STORE_KEY, all);
      haptic({ type: 'medium', reducedMotion: this.data.reducedMotion });
      this._setFx(id, this.data.reducedMotion ? '' : 'ok');
      const curDone = this.data.doneCount;
      const curTotal = this.data.total;
      const msg = curDone >= curTotal ? '5 棵集齐！走完全程即可领抽奖凭证' : '识别通过！已收集 ' + curDone + ' / ' + curTotal + ' 棵';
      this.setData({ feedback: msg, feedbackErr: false });
      toast(msg);
      if (!this.data.reducedMotion) this._later(() => this._setFx(id, ''), 420);
    },
    openCamera(treeIdx) {
      const idx = Number(treeIdx || 0);
      this._camSeq = (this._camSeq || 0) + 1;
      clearTimeout(this._camGuardT);
      this.setData({
        cam: {
          show: true,
          idx,
          title: '拍一棵圣诞树',
          note: '对准这一带的一棵圣诞树按下快门',
          judging: false,
          passed: false,
          flagged: false,
          degraded: false,
          verified: false,
          reason: '',
          url: '',
          tries: 0,
        },
      });
    },
    onCamUploaded(e) {
      const urls = (e && e.detail && e.detail.urls) || [];
      const photoUrl = Array.isArray(urls) ? urls[0] : '';
      if (!photoUrl || this._gone) return;
      const runId = this.data.routeSessionId;
      const idx = Number((this.data.cam && this.data.cam.idx) || 0);
      const seq = (this._camSeq = (this._camSeq || 0) + 1);
      const tried = Number((this.data.cam && this.data.cam.tries) || 0) + 1;   // 取景层只在 tries>0 时摆「还差一点」与理由
      clearTimeout(this._camGuardT);
      this.setData({ 'cam.judging': true, 'cam.url': photoUrl, 'cam.flagged': false, 'cam.degraded': false, 'cam.reason': '' });
      if (!runId && !this.data.preview) {
        this.setData({ 'cam.judging': false, 'cam.flagged': true, 'cam.reason': NO_RUN, 'cam.tries': tried });
        return;
      }
      if (!runId) {
        const hitIdx = idx || 1;
        this._playSuccess('sh-t' + hitIdx, photoUrl);
        this.setData({ 'cam.judging': false, 'cam.passed': true, 'cam.verified': true, 'cam.reason': '识别通过 · 第 ' + hitIdx + ' 棵' });
        return;
      }
      // 弱网/电梯断网超时兜底：25s 无回包自动复位 judging，保留已拍图可直接重提
      this._camGuardT = setTimeout(() => {
        if (this._gone || seq !== this._camSeq || !(this.data.cam && this.data.cam.judging)) return;
        this.setData({ 'cam.judging': false, 'cam.degraded': true, 'cam.flagged': true, 'cam.reason': '网络超时，请换个信号好的地方再试' });
      }, 25000);
      // 须在本路线这一带拍:带上拍照时的位置(WGS-84),服务端按区域核对
      new Promise((ok) => (typeof wx.getLocation !== 'function' ? ok(null) : wx.getLocation({ type: 'wgs84', isHighAccuracy: true, highAccuracyExpireTime: 3000, success: (p) => ok(p), fail: () => ok(null) })))
        .then((p) => C.req('/api/xmas-card/tree-verify', Object.assign({ routeSessionId: runId, treeIndex: idx || 0, photo: photoUrl }, p ? { lat: p.latitude, lng: p.longitude } : {}))).then((res) => {
        clearTimeout(this._camGuardT);
        if (this._gone || seq !== this._camSeq || !(this.data.cam && this.data.cam.show)) return;
        if (res && /这一带|定位/.test(String(res._err || ''))) {   // 不在本区域 / 没开定位:是明确的不通过,不是网络问题
          this.setData({ 'cam.judging': false, 'cam.passed': false, 'cam.flagged': true, 'cam.tries': tried, 'cam.reason': res._err });
          return;
        }
        if (!res || res._err !== undefined) {   // 网络失败回 { _err: '' }(空串也是失败,不能当「不像」)
          this.setData({ 'cam.judging': false, 'cam.degraded': true, 'cam.flagged': true, 'cam.reason': (res && res._err) || '网络开小差了，请稍后再试' });
          return;
        }
        if (res.degraded) {
          this.setData({ 'cam.judging': false, 'cam.degraded': true, 'cam.flagged': true, 'cam.reason': res.reason || '识别服务暂时繁忙，请稍后再试' });
          return;
        }
        if (res.pass) {
          const hitIdx = Number(res.treeIndex || idx || 1);
          this._playSuccess('sh-t' + hitIdx, photoUrl);
          this.setData({ 'cam.judging': false, 'cam.passed': true, 'cam.verified': true, 'cam.tries': tried, 'cam.reason': res.reason || ('识别通过 · 第 ' + hitIdx + ' 棵') });
        } else {
          this.setData({ 'cam.judging': false, 'cam.passed': false, 'cam.flagged': true, 'cam.tries': tried, 'cam.reason': res.reason || '没认出圣诞树，靠近拍正面再试试' });
        }
      });
    },
    onCamClose() {
      this._camSeq = (this._camSeq || 0) + 1;
      clearTimeout(this._camGuardT);
      this.setData({ 'cam.show': false, 'cam.judging': false });
      this._refresh();
    },
    // 点树 → 原地换成这棵的详情(大图 · 外观 · 状态),不再叠一层弹窗;详情里「拍这棵」才开相机
    onPickTree(e) {
      const ds = (e && e.currentTarget && e.currentTarget.dataset) || {};
      const idx = Number(ds.idx || 0);
      if (!idx || !this.data.trees[idx - 1]) return;
      this.setData({ pick: idx - 1 });
    },
    onTreeBack() { if (this.data.pick >= 0) this.setData({ pick: -1 }); },
    // 背包里:交给页面开相机(bagCamera);开局弹窗里:本组件的取景层(camera-only,服务端 AI 核验)
    onTreeShoot() {
      const t = this.data.trees[this.data.pick];
      if (!t || t.got) return;
      const idx = 0;   // 任意圣诞树:服务端放到下一个空格
      if (this.data.inline) this.triggerEvent('camera', { idx });
      else this.openCamera(idx);
    },
    toggleRules() { this.setData({ rulesOn: !this.data.rulesOn }); },   // z53:没走完也看得到活动规则,同一个弹窗里换页
    onAct() { this._dismiss(); },
    onClose() { this._dismiss(); },
    _dismiss() {
      const seen = readMap(SEEN_KEY);
      seen[String(this.data.topicId || 'sh')] = Date.now();   // 与 pages/play/utils/xmas-play.js _maybeOpenCarolTrees 读的同一个键
      writeMap(SEEN_KEY, seen);
      toast('已收入背包「任务」，随时可查看');
      this.triggerEvent('close');
    },
  },
});
