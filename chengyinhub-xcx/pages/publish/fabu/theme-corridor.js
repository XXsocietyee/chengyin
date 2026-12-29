// r17-L10 #11 编辑器「沿途语音」(cloud-9 §2.5):选站 / 选点、说话人(Cast,可选旁白)、台词、上传录音或生成配音,
// 高级(半径 / 进圈停留 / 时机)默认收起。保存进 journeyStory.corridorBeats,服务端同一校验器。
// 只前台触发(D2);生成配音只念已保存的那一条(服务端不收客户端文本),配好的句子标「AI 合成」(D7)。
const storyCorridor = require('../utils/publish/story-corridor.js');
const cyToast = require('../../../utils/toast.js');
const { pickLocation } = require('../../../utils/location/location-manager.js');

const PHASES = [['enroute', '去这一站的路上'], ['station', '到站时'], ['after', '这站完成后']];
const PHASE_ALIAS = { approach: 'enroute', arrival: 'station' };   // L29 内容稿叫法,按等价档显示,不主动改写
const data = { chapterVoiceOn: false, corridorView: { rows: [], stationNames: [], speakerNames: [], phaseNames: PHASES.map((p) => p[1]), errs: {}, more: -1, count: 0 } };

// 每次打开章节都会复制行。异步回执只属于发起它的那一行，不写进草稿。
const pendingVoice = new WeakMap();
function startVoice(page, beat, ai) {
  if (page.data.storyCarol) return () => true;
  const job = { ai };
  pendingVoice.set(beat, job);
  return () => {
    if (pendingVoice.get(beat) !== job) return false;
    pendingVoice.delete(beat);
    return !page._unloaded && page._corridor.includes(beat);
  };
}
function invalidateVoice(beat) {
  if (pendingVoice.get(beat)?.ai) pendingVoice.delete(beat);
  if (!beat.aiVoice) return false;
  delete beat.audioUrl;
  delete beat.aiVoice;
  return true;
}

const methods = {
  _corridorCast() { return this._castConfig ? this._castConfig() : null; },
  // 章节设置打开时读一份草稿,「完成」才写回
  _openChapterVoice(index) {
    const { root, beats } = storyCorridor.parse(this.data.formData.journeyStory);
    this._corridorBroken = !root;
    this._corridorChapter = index;
    if (!this.data.storyCarol) this._corridorCount = beats.length;
    this._corridor = beats.map((b) => Object.assign({}, b));
    this._corridorRender();
    this.setData({ chapterVoiceOn: this._corridor.some((b) => this._corridorMine(b)), 'corridorView.more': -1 });
  },
  // 一条语音归哪一章 = 它挂的站在哪一章;没挂站的旧数据归第一章
  _corridorMine(b, index = this._corridorChapter) {
    const chapters = this.data.formData.chapters || [];
    const at = chapters.findIndex((c) => ((c && c.nodes) || []).some((n) => Number(n.id) === Number(b.nodeId)));
    if (at < 0 && !this.data.storyCarol && b.chapterId != null) {
      const owner = chapters.findIndex(c => c && String(c.id) === String(b.chapterId));
      if (owner >= 0) return owner === index;
    }
    return Math.max(0, at) === index;
  },
  onChapterVoiceSwitch(e) {
    const on = !!(e && e.detail && e.detail.value);
    if (on && this._corridorBroken) { cyToast('剧情配置读不出来，先别改沿途语音'); this.setData({ chapterVoiceOn: false }); return; }
    if (on && !(this._corridor || []).some((b) => this._corridorMine(b))) {
      if (!this._corridorHere().length) { cyToast('先给本章加一个地点'); this.setData({ chapterVoiceOn: false }); return; }
      if (!this.data.storyCarol && this._corridor.length >= storyCorridor.MAX) {
        cyToast('沿途语音最多 ' + storyCorridor.MAX + ' 条');
        this.setData({ chapterVoiceOn: false });
        return;
      }
      this.addCorridorBeat();
    }
    this.setData({ chapterVoiceOn: on });
  },
  _corridorHere() { return storyCorridor.stationsOf([(this.data.formData.chapters || [])[this._corridorChapter]]); },
  _corridorKept() { return this.data.chapterVoiceOn ? this._corridor : (this._corridor || []).filter((b) => !this._corridorMine(b)); },
  _chapterVoiceReady() {
    if (!this.data.storyCarol && this.data.chapterVoiceOn && !(this._corridor || []).some(b => this._corridorMine(b))) {
      cyToast('请添加沿途语音或关闭开关');
      return false;
    }
    const kept = this._corridorKept() || [];
    if (kept.some(b => pendingVoice.has(b))) {
      cyToast('沿途语音生成中，请稍后重试');
      return false;
    }
    const errs = storyCorridor.issues(kept);
    if (errs.length) { this._corridorRender(errs); cyToast('沿途语音：' + errs[0].message); }
    return !errs.length;
  },
  _saveChapterVoice() {
    this._corridorGenToken = (this._corridorGenToken || 0) + 1;
    const list = this._corridorKept() || [];
    if (this._corridorBroken || (!list.length && !this._corridorCount)) return;
    this._corridorCount = list.length;
    this.setData({ 'formData.journeyStory': storyCorridor.serialize(this.data.formData.journeyStory, list, { preserveVoiceFlag: !this.data.storyCarol }) });
  },
  _corridorRender(errs) {
    const stations = this._corridorStations = this._corridorHere();
    const cast = this._corridorCast();
    const sp = this._corridorSpeakers = [{ id: '', name: '旁白' }].concat(((cast && cast.cast) || []).map((c) => ({ id: c.id, name: c.name, color: c.color })));
    const map = {};
    (errs || []).forEach((x) => { if (!map[x.index]) map[x.index] = x.message; });
    const rows = this._corridor.map((b, i) => {
      const si = stations.findIndex((s) => s.id === Number(b.nodeId)), hit = sp.findIndex((s) => s.id === (b.castId || '')), ci = Math.max(0, hit);
      const loose = hit < 0 && b.speaker ? String(b.speaker) : '';   // L29 提议 castId 还没有 Cast:显示原 speaker
      return { i, mine: this._corridorMine(b), id: b.id, text: b.text || '', station: si >= 0 ? stations[si].name : (b.lat != null ? '地图上的点' : '还没选点'), stationIdx: Math.max(0, si),
        speaker: loose || sp[ci].name, color: loose ? '' : (sp[ci].color || ''), speakerIdx: ci, phaseIdx: Math.max(0, PHASES.findIndex((p) => p[0] === (PHASE_ALIAS[b.phase] || b.phase))),
        hasAudio: !!b.audioUrl, ai: !!b.aiVoice, radiusM: b.radiusM || 35, dwellSec: b.dwellSec || 0 };
    });
    this.setData({ corridorView: Object.assign({}, this.data.corridorView, {
      rows, errs: map, count: rows.length, atMax: rows.length >= storyCorridor.MAX,
      stationNames: stations.map((s) => s.name).concat(['地图上选点']), speakerNames: sp.map((s) => s.name),
    }) });
  },
  _corridorPatch(i, fn) {
    const b = (this._corridor || [])[i];
    if (!b) return;
    fn(b);
    this._corridorRender();
  },
  addCorridorBeat() {
    if ((this._corridor || []).length >= storyCorridor.MAX) return;
    const stations = this._corridorHere();
    this._corridor = (this._corridor || []).concat([storyCorridor.newBeat(stations[0], Date.now().toString(36) + (this._corridor || []).length)]);
    this._corridorRender();
  },
  removeCorridorBeat(e) { const i = Number(e.currentTarget.dataset.i); this._corridor.splice(i, 1); this._corridorRender(); },
  toggleCorridorMore(e) { const i = Number(e.currentTarget.dataset.i); this.setData({ 'corridorView.more': this.data.corridorView.more === i ? -1 : i }); },
  onCorridorStation(e) {
    const i = Number(e.currentTarget.dataset.i), k = Number(e.detail.value);
    const st = (this._corridorStations || [])[k];
    if (st) {
      this._corridorPatch(i, (b) => {
        b.nodeId = st.id;
        b.phase = b.phase || 'enroute';
        if (this.data.storyCarol) {
          b.lat = Number(st.latitude) || b.lat;
          b.lng = Number(st.longitude) || b.lng;
          return;
        }
        // 换站时坐标必须成对来自新站；缺失时只按站号定位。
        const point = storyCorridor.newBeat(st, b.id);
        delete b.lat;
        delete b.lng;
        if (point.lat != null) { b.lat = point.lat; b.lng = point.lng; }
      });
      return;
    }
    const b = this._corridor[i], id = b && b.id;
    pickLocation({ latitude: b && b.lat, longitude: b && b.lng, onPick: (poi) => {
      const j = (this._corridor || []).findIndex((x) => x.id === id);
      if (this._unloaded || j < 0 || (!this.data.storyCarol && this._corridor[j] !== b)) return;
      this._corridorPatch(j, (x) => { x.lat = Number(poi.latitude); x.lng = Number(poi.longitude); });
    } });
  },
  onCorridorSpeaker(e) {
    const sp = (this._corridorSpeakers || [])[Number(e.detail.value)];
    this._corridorPatch(Number(e.currentTarget.dataset.i), (b) => {
      if (!this.data.storyCarol && (b.castId || '') !== (sp ? sp.id : '')) invalidateVoice(b);
      b.castId = sp ? sp.id : ''; delete b.speaker;
    });   // 作者亲自选了说话人:旧的自由 speaker 作废
  },
  onCorridorPhase(e) {
    const p = PHASES[Number(e.detail.value)];
    this._corridorPatch(Number(e.currentTarget.dataset.i), (b) => { if (b.nodeId && p && (PHASE_ALIAS[b.phase] || b.phase) !== p[0]) b.phase = p[0]; });
  },
  onCorridorInput(e) {
    const i = Number(e.currentTarget.dataset.i), field = e.currentTarget.dataset.field;
    const b = (this._corridor || [])[i];
    if (!b || ['text', 'radiusM', 'dwellSec'].indexOf(field) < 0) return;
    const v = e.detail.value;
    const changed = field === 'text' && (b.text !== v || this.data.storyCarol);
    b[field] = field === 'text' ? v : (v === '' ? '' : Number(v));
    if (changed && invalidateVoice(b)) this._corridorRender();   // 改了字,旧配音就不对了
  },
  uploadCorridorAudio(e) {
    const i = Number(e.currentTarget.dataset.i), target = this._corridor[i];
    if (!target) return;
    const id = target.id;
    if (typeof wx.chooseMessageFile !== 'function') return;
    wx.chooseMessageFile({ count: 1, type: 'file', extension: ['mp3', 'm4a', 'aac'], success: (res) => {
      const f = res && res.tempFiles && res.tempFiles[0];
      if (!f || this._unloaded || (!this.data.storyCarol && !this._corridor.includes(target))) return;
      const finish = startVoice(this, target, false);
      getApp().getUploadClient().uploadOne(f.path, { fileSize: f.size, timeoutMs: 60000, formData: { fileName: 'beat.mp3', fileType: 'mp3' }, onDone: (up) => {
        if (!finish()) return;
        const j = (this._corridor || []).findIndex((x) => x.id === id);
        if (this._unloaded || j < 0 || (!this.data.storyCarol && this._corridor[j] !== target)) return;
        if (!up.ok || !up.data || !up.data.assetId) { cyToast(up.msg || '录音上传失败，请重试'); return; }
        this._corridorPatch(j, (x) => { x.audioUrl = 'media-asset:' + up.data.assetId; delete x.aiVoice; });
      } });
    } });
  },
  genCorridorVoice(e) {
    const i = Number(e.currentTarget.dataset.i), b = this._corridor[i];
    if (!b || !this.data.editingTopicId) { cyToast('先保存主题，再生成配音'); return; }
    if (!b.castId) { cyToast('旁白无预设声音，请选角色或录音'); return; }
    const finish = startVoice(this, b, true);
    if (this.data.storyCarol) this._corridorGenToken = (this._corridorGenToken || 0) + 1;
    const generation = this._corridorGenToken;
    getApp().sendRequest({
      url: '/api/topic/cast/voice', method: 'GET', autoErrorToast: false,
      data: { topicId: this.data.editingTopicId, beatId: b.id },
      success: (res) => {
        if (!finish() || this._unloaded || generation !== this._corridorGenToken) return;
        const url = res && Number(res.code) === 200 && res.data && res.data.url;
        if (!url) { cyToast((res && res.msg) || '配音没有生成，请稍后再试'); return; }
        const j = (this._corridor || []).findIndex((x) => x.id === b.id);
        if (j >= 0) this._corridorPatch(j, (x) => { x.audioUrl = url; x.aiVoice = true; });
      },
      fail: () => { if (finish() && !this._unloaded) cyToast('配音没有生成，请稍后再试'); },
    });
  },
  clearCorridorAudio(e) { this._corridorPatch(Number(e.currentTarget.dataset.i), (b) => { delete b.audioUrl; delete b.aiVoice; }); },
};

module.exports = { data, methods, PHASES };
