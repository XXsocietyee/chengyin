'use strict';
const toast = require('../../../../utils/toast.js');
const { haptic } = require('../../../../utils/motion.js');
const C = require('../../utils/carol-items.js');

const STORE_KEY = 'cy_carol_trees_v1';
const SEEN_KEY = 'cy_carol_trees_seen_v1';
const CATALOG_URL = 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/xfer-20261207/xmas/catalog.json';
const OSS_TREES = 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/xfer-20261207/xmas/trees-sh/';
const DEFAULT_PRIZE = '集齐全部 5 棵，通关结局即可兑换千元礼品';
const DEFAULT_SH_TREES = [1, 2, 3, 4, 5].map((n) => ({ id: 'sh-t' + n, img: OSS_TREES + 'tree-' + n + '.png' }));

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
    kicker: '支线任务 · 0 / 5',
    title: '寻找 5 棵神秘圣诞树',
    body: DEFAULT_PRIZE + '。位置保密，随时可在背包「任务」中查看并拍摄。',
    taskSub: '不限顺序，看到哪棵拍哪棵；通关结局核验 5/5 即可兑换千元礼品。',
    acts: [{ text: '收到', value: 'go' }],
    trees: [],
    doneCount: 0,
    total: 5,
    feedback: '',
    feedbackErr: false,
    cam: { show: false, idx: 0, title: '拍摄神秘圣诞树', note: '对准神秘圣诞树按下快门，自动核验并点亮图鉴', judging: false, passed: false, flagged: false, degraded: false, verified: false, reason: '', url: '' },
  },
  observers: {
    show(v) {
      if (this.data.inline) return;
      clearTimeout(this._pt);
      if (v) {
        this.setData({ keep: true });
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
    _scopeKey() { return String(this.data.routeSessionId || this.data.topicId || this.data.city || 'sh'); },
    _baseConfig() {
      if (Array.isArray(this.data.customTrees) && this.data.customTrees.length) {
        return { trees: this.data.customTrees, prize: DEFAULT_PRIZE };
      }
      const cid = String(this.data.city || 'sh');
      if (_remoteCache && Array.isArray(_remoteCache.cities)) {
        const hit = _remoteCache.cities.find((c) => c && c.id === cid);
        if (hit && Array.isArray(hit.huntTrees) && hit.huntTrees.length) {
          return { trees: hit.huntTrees, prize: hit.huntPrize || DEFAULT_PRIZE };
        }
      }
      if (cid === 'sh' || String(this.data.topicId) === '9920001') {
        return { trees: DEFAULT_SH_TREES, prize: DEFAULT_PRIZE };
      }
      return { trees: [], prize: DEFAULT_PRIZE };
    },
    _loadRemote() {
      if (_remoteCache || typeof wx === 'undefined' || typeof wx.request !== 'function') return;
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
        img: t.img,
        got: !!saved[String(t.id)],
        photo: typeof saved[String(t.id)] === 'string' ? saved[String(t.id)] : '',
        fx: fx[String(t.id)] || '',
      }));
      const done = trees.filter((t) => t.got).length;
      const total = trees.length;
      const allDone = done >= total && total > 0;
      const title = allDone ? '已集齐 ' + total + ' 棵神秘圣诞树' : '寻找 ' + total + ' 棵神秘圣诞树';
      const body = allDone
        ? '全部 ' + total + ' 棵已通过核验，通关结局进入「圣诞礼物」即可兑换千元礼品。'
        : (cfg.prize || DEFAULT_PRIZE) + '。位置保密，随时可在背包「任务」中查看并拍摄。';
      const taskSub = allDone
        ? '全部 5 棵已通过核验，通关结局进入「圣诞礼物」即可兑换千元礼品。'
        : '不限顺序，看到哪棵拍哪棵；通关结局核验 5/5 即可兑换千元礼品。';
      this.setData({
        trees,
        doneCount: done,
        total,
        kicker: '支线任务 · ' + done + ' / ' + total,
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
      const msg = curDone >= curTotal ? '全部集齐！通关结局可兑换千元礼品' : '识别通过！已收集 ' + curDone + ' / ' + curTotal + ' 棵';
      this.setData({ feedback: msg, feedbackErr: false });
      toast(msg);
      if (!this.data.reducedMotion) this._later(() => this._setFx(id, ''), 420);
    },
    _playError(id, reason) {
      haptic({ type: 'heavy', reducedMotion: this.data.reducedMotion });
      const msg = reason || '不太像这一棵，再靠近拍正面看看？';
      this.setData({ feedback: msg, feedbackErr: true });
      toast(msg);
      if (this.data.reducedMotion) {
        this._setFx(id, '');
        return;
      }
      this._setFx(id, 'errL');
      this._later(() => this._setFx(id, 'errR'), 120);
      this._later(() => this._setFx(id, 'errL'), 240);
      this._later(() => this._setFx(id, ''), 360);
    },
    openCamera(treeIdx) {
      const idx = Number(treeIdx || 0);
      this._camSeq = (this._camSeq || 0) + 1;
      clearTimeout(this._camGuardT);
      this.setData({
        cam: {
          show: true,
          idx,
          title: idx > 0 ? ('拍摄神秘圣诞树 #' + idx) : '拍摄神秘圣诞树',
          note: '对准神秘圣诞树按下快门，自动核验并点亮图鉴',
          judging: false,
          passed: false,
          flagged: false,
          degraded: false,
          verified: false,
          reason: '',
          url: '',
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
      clearTimeout(this._camGuardT);
      this.setData({ 'cam.judging': true, 'cam.url': photoUrl, 'cam.flagged': false, 'cam.degraded': false, 'cam.reason': '' });
      if (!runId && !this.data.preview) {
        this.setData({ 'cam.judging': false, 'cam.flagged': true, 'cam.reason': NO_RUN });
        return;
      }
      if (!runId) {
        const hitIdx = idx || 1;
        this._playSuccess('sh-t' + hitIdx, photoUrl);
        this.setData({ 'cam.judging': false, 'cam.passed': true, 'cam.verified': true, 'cam.reason': '识别通过 · 已点亮神秘树 #' + hitIdx });
        return;
      }
      // 弱网/电梯断网超时兜底：25s 无回包自动复位 judging，保留已拍图可直接重提
      this._camGuardT = setTimeout(() => {
        if (this._gone || seq !== this._camSeq || !(this.data.cam && this.data.cam.judging)) return;
        this.setData({ 'cam.judging': false, 'cam.degraded': true, 'cam.flagged': true, 'cam.reason': '网络超时，请换个信号好的地方再试' });
      }, 25000);
      C.req('/api/xmas-card/tree-verify', { routeSessionId: runId, treeIndex: idx || 0, photo: photoUrl }).then((res) => {
        clearTimeout(this._camGuardT);
        if (this._gone || seq !== this._camSeq || !(this.data.cam && this.data.cam.show)) return;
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
          this.setData({ 'cam.judging': false, 'cam.passed': true, 'cam.verified': true, 'cam.reason': res.reason || ('识别通过 · 已点亮神秘树 #' + hitIdx) });
        } else {
          this.setData({ 'cam.judging': false, 'cam.passed': false, 'cam.flagged': true, 'cam.reason': res.reason || '不太像那 5 棵神秘圣诞树，靠近拍正面再试试？' });
        }
      });
    },
    onCamClose() {
      this._camSeq = (this._camSeq || 0) + 1;
      clearTimeout(this._camGuardT);
      this.setData({ 'cam.show': false, 'cam.judging': false });
      this._refresh();
    },
    onPickTree(e) {
      const ds = (e && e.currentTarget && e.currentTarget.dataset) || {};
      const id = String(ds.id || '');
      const idx = Number(ds.idx || 0);
      if (!id || !idx || this._picking) return;
      if (this.data.inline) {
        this.triggerEvent('camera', { idx });
        return;
      }
      this._picking = true;
      const done = () => { this._picking = false; };
      const app = typeof getApp === 'function' ? getApp() : null;
      const runId = this.data.routeSessionId;

      if (app && typeof app.chooseImage === 'function' && runId) {
        app.chooseImage((urls) => {
          const photoUrl = Array.isArray(urls) ? urls[0] : '';
          if (!photoUrl || this._gone) { done(); return; }
          this._setFx(id, 'scan');
          this.setData({ feedback: '正在比对圣诞树特征…', feedbackErr: false });
          C.req('/api/xmas-card/tree-verify', { routeSessionId: runId, treeIndex: idx, photo: photoUrl }).then((res) => {
            done();
            if (this._gone) return;
            if (!res || res._err !== undefined) {
              this._playError(id, (res && res._err) || '网络开小差了，请再拍一次');
              return;
            }
            if (res.pass) {
              this._playSuccess(id, photoUrl);
            } else {
              this._playError(id, res.reason || '不太像这一棵，再靠近拍正面看看？');
            }
          });
        }, 1, {
          cameraOnly: true,
          onUploadDone: (r) => {
            if (!r || !r.ok) {
              done();
              this._playError(id, '照片上传失败，请重试');
              return true;
            }
            return false;
          },
        });
        return;
      }

      // 无 routeSessionId:正式局说清还没连上;只有试玩 / 演示才本地预览
      if (!this.data.preview) { done(); toast(NO_RUN); return; }
      if (typeof wx === 'undefined' || typeof wx.chooseMedia !== 'function') { done(); return; }
      wx.chooseMedia({
        count: 1,
        mediaType: ['image'],
        sourceType: ['camera'],
        sizeType: ['compressed'],
        success: (res) => {
          done();
          const file = res && res.tempFiles && res.tempFiles[0];
          if (!file || !file.tempFilePath || this._gone) return;
          this._playSuccess(id, file.tempFilePath);
        },
        fail: done,
      });
    },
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
