'use strict';
// r17-L10 #15 角色时刻(D7=B,cloud-9 §3):Cast 是唯一真源;脚本化的「消息条 / 来电卡」画在正文之外
// (正文仍是书页式,契约 cast-contract-1119 不变),不做 AI 自由聊天,也不仿系统来电界面。
// 台词只走 L13 反应式内容(请求在 playkit cast-moment-rules.react,channel=npc):接近 ARRIVE、停留 IDLE;
// 答错只认判定回包里的 reactiveLine。没命中 / 接口不在 → 不出声。
// 同时管 #11 导航态常亮(keepAwake('walk'))与沿途语音的字幕 / 排队 / 存档(index.js 只留挂钩)。
const audioSession = require('./audio-session.js');
const walkingSync = require('./walking-sync.js');
const storyResume = require('./story-resume.js');

const { lazyMixin } = require('./play-lazy.js');
// 接近 / 停留 / 答错的角色反应(纯规则 + 请求)在 playkit 分包 cast-moment-track.js,按需 require.async;载不到就不出声
const track = lazyMixin(() => (typeof require.async === 'function' ? require.async('../../playkit/utils/cast-moment-track.js') : Promise.reject(new Error('async'))), ['_momentTick', '_momentWrong', '_momentReact', '_momentShow']);
const str = (v) => (v == null ? '' : String(v));
const pickup = require('./story-pickup.js');
const chapterSwitch = require('./chapter-switch.js');
const { colorsFor } = require('./look-colors.js');
const { DIALOGUE_TOAST_MS, pickupTimings, badgePatch } = require('./cast-play.js');

function live(p, q) {
  if (!q || p._moments !== q || q.chapter !== str((p.data.chapter || {}).id)) return false;
  const run = pickup.scope(p);
  return !!run && q.key === run.key;
}
function show(p, cue) {
  const look = p._storyLook || p._look || {};
  const id = p._cueSeq = (p._cueSeq || 0) + 1;
  p.setData({ storyCue: { ...cue, id, show: true, reduced: !!p.data.reducedMotion,
    look: 'cm--' + str(look.style || 'STARDUST').toLowerCase(), colors: colorsFor(look) } });
  if (!p.data.reducedMotion && p.createSelectorQuery) {
    p.createSelectorQuery().select('#storyBag').boundingClientRect(rect => {
      if (!rect || p._playDisposed || !p.data.storyCue || p.data.storyCue.id !== id) return;
      p.setData({ 'storyCue.target': { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 } });
    }).exec();
  }
  if (cue.kind === 'notice') {
    p._cueAt = Date.now();
    p._cueTimer = setTimeout(() => land(p, id), DIALOGUE_TOAST_MS);
  }
}
function land(p, id) {
  const q = p._moments, m = p.data.storyCue;
  if (!live(p, q) || !m || m.id !== id || m.go) return;
  clearTimeout(p._cueTimer);
  const t = pickupTimings(m.reduced), find = m.kind === 'find';
  p.setData({ 'storyCue.go': true });
  p._cueTimer = setTimeout(() => {
    if (!live(p, q)) return;
    clearTimeout(p._bounceTimer);
    p.setData({ storyCue: null, storyBounce: true });
    if (!find) p.setData(badgePatch(p.data, p._castBadge()));
    p._bounceTimer = setTimeout(() => {
      if (live(p, q)) p.setData({ storyBounce: false });
    }, t.bounceMs);
    p._cueTimer = setTimeout(() => drain(p, q), m.reduced ? 1 : find ? t.badgeMs - t.flyMs : 220);
  }, find ? t.flyMs : m.reduced ? 1 : 500);
}
function drain(p, q) {
  if (!live(p, q) || p._themeHidden) return;
  const d = p.data;
  if (!d.chapterFull || d.storyMap || d.themeBackpackOpen || d.sessionToolsOpen || d.chEnter || d.badgeNextHeld || p._gainOn || p._stampFly ||
      [d.album, d.chapterGate, d.playKit, d.advancedPlay, d.castMoment, d.cast && d.cast.card].some(x => x && x.show)) return;
  // 先读到标记时等背包回包，不能挡住后面的对白。
  while (true) {
    const at = q.marks.findIndex(x => x.ready && (x.line || pickup.confirmed(p, x.id)));
    if (!q.gains.length && at < 0) return;
    const m = d.storyCue;
    if (m) {
      if (m.kind === 'notice' && !m.go) {
        clearTimeout(p._cueTimer);
        p._cueTimer = setTimeout(() => land(p, m.id), Math.max(0, p._cueAt + 1300 - Date.now()));
      }
      return;
    }
    const mark = q.gains.shift() || q.marks.splice(at, 1)[0];
    if (mark.notice) {
      if (p._castUnreadEntryIds.includes(mark.notice.entryId)) show(p, mark.notice);
    } else if (mark.line) {
      p._castBlock(mark.line, mark.prev, { vars: p._storyVars, readOnly: false });
    } else {
      const cue = pickup.find(p, q, mark.id);
      if (cue) show(p, cue);
    }
  }
}
function methods(req) {
  const api = {
    _resumeStoryMoments() {
      if (this._seatRevealPending && !this._stampFly && !this.data.badgeNextHeld && this._seatReveal) this._seatReveal();
      if (!this._moments) return;
      if (!live(this, this._moments)) return this._clearStoryMoments();
      drain(this, this._moments);
    },
    _endStoryMoments() {
      this._clearStoryMoments();
      if (this._castEye) { this._castEye.disconnect(); this._castEye = null; }
      this._castPending = null;
      chapterSwitch.clear(this);
    },
    _clearStoryMoments() {
      clearTimeout(this._cueTimer);
      clearTimeout(this._bounceTimer);
      const q = this._moments;
      this._moments = null;
      if (this._playDisposed) return;
      const patch = {};
      if (this.data.storyCue || this.data.storyBounce) Object.assign(patch, { storyCue: null, storyBounce: false });
      // 中途换章也要归还未读数，但不能带到另一局。
      if (q && q.key === (pickup.scope(this) || {}).key && this._castBadge) {
        const count = this._castBadge();
        if (count !== this.data.castUnread) Object.assign(patch, badgePatch(this.data, count));
      }
      if (Object.keys(patch).length) this.setData(patch);
    },
    _beginStoryMoments(readOnly) {
      const run = !readOnly && pickup.scope(this);
      if (!run || !live(this, this._moments)) this._clearStoryMoments();
      if (!run) return;
      if (!this._moments) {
        pickup.restore(this, run);
        this._moments = { ...run, chapter: str(this.data.chapter.id), gains: [] };
      }
      this._moments.marks = [];
    },
    // 标记跟着上一段走，不造空段。封面插入、语音排版完成后再按实际行号取位置。
    _markStoryMoment(b, items) {
      const q = this._moments;
      const marker = b.type === 'storyPickup';
      if (!pickup.marked(b) && b.type !== 'line') return false;
      if (!live(this, q)) return marker;
      const line = b.type === 'line' && this._cast && this._cast.cast.some(x => x.id === str(b.speaker));
      const id = pickup.marked(b) && pickup.idOf(b.item || b);
      if (!line && !id) return marker;
      const anchor = items[items.length - 1];
      if (line) {
        let i = items.length;
        while (i && items[i - 1].kind !== 'text') i--;
        q.marks.push({ line: b, anchor, items, prev: i ? [items[i - 1]] : [] });
      }
      if (id && anchor && !q.marks.some(x => x.id === id)) q.marks.push({ id, anchor, items });
      return marker || !!line;
    },
    _readStoryMoments(box, rows) {
      if (this.data.carol) return;
      chapterSwitch.watch(this, box.height);
      if (!this.data.dice || !this.data.dice.on) return;
      const q = this._moments;
      if (!q || !live(this, q) || (!q.marks.length && !q.gains.length)) return;
      const y = this._storyTop || 0, n = this.data.chapterParas.length;
      const end = rows[n - 1];
      const bottom = end && end.bottom <= box.top + box.height && (!this._storyScrollH || y + box.height >= this._storyScrollH - 20);
      if (y > 4 || bottom) {
        const edge = box.top + box.height * 360 / 844;
        let last = -1;
        rows.forEach((r, i) => { if (r && r.top <= edge) last = i; });
        for (const mark of q.marks) {
          const i = mark.anchor ? mark.items.indexOf(mark.anchor) : -1;
          if (mark.anchor && i < 0 && !bottom) continue;
          if (bottom || i < last || (rows[i] && rows[i].bottom <= edge)) mark.ready = true;
        }
      }
      drain(this, q);
    },
    _storyNotice(item) {
      if (!item || !live(this, this._moments) || !item.castId) return false;
      const c = this._cast.cast.find(x => x.id === item.castId);
      if (!c) return false;
      this._moments.gains.push({ notice: { kind: 'notice', entryId: item.id, castId: c.id,
        name: c.name, face: c.avatarUrl || '', color: c.color, text: item.text } });
      drain(this, this._moments);
      return true;
    },
    _storyGain(item) {
      const q = this._moments;
      const id = pickup.idOf(item && { id: item.storyItemId || item.id });
      if (!live(this, q) || !id || item.from === 'mid' || !pickup.confirmed(this, id)) return false;
      if (!pickup.inChapter(this, id) && !q.marks.some(x => x.id === id) && !q.gains.some(x => x.id === id)) {
        q.gains.push({ id });
      }
      drain(this, q);
      return true;
    },
    onStoryCue(e) {
      const m = this.data.storyCue;
      if (!m || m.go || m.id !== e.detail.id || !live(this, this._moments)) return;
      if (m.kind === 'find') {
        // 弹窗期间库存可能已更新。只对仍在包里的物品播放收下动效，不补发。
        if (pickup.confirmed(this, m.item.id)) return land(this, m.id);
        this.setData({ storyCue: null });
        return drain(this, this._moments);
      }
      clearTimeout(this._cueTimer);
      this.setData({ storyCue: null });
      this.onCastToastTap({ currentTarget: { dataset: { id: m.castId } } });
    },
    /** #11 导航态不熄屏(cloud-9 §2.3 模式 A):startNav 开,stopNav / 到站 / 切后台放 */
    _lvAwake(on) { audioSession.keepAwake('walk', !!on); },
    /** 沿途语音的作用域:导航目标,没有就取第一个没做完的站 */
    _lvTarget() {
      const nav = this.data.nav || {};
      if (nav.active && nav.targetNodeId != null) return str(nav.targetNodeId);
      const n = (this.data.nodes || []).find((x) => x && !x.done);
      return n ? str(n.nodeId) : '';
    },
    _lvFix(loc) {
      const sn = this._storyNarration;
      const playing = sn && typeof sn.playing === 'function' ? sn.playing() : '';
      return {
        targetNodeId: this._lvTarget(),
        doneNodeIds: (this.data.nodes || []).filter((x) => x && x.done).map((x) => str(x.nodeId)),
        busy: !!playing && playing.indexOf('corridor:') !== 0,   // 旁白段落在念:排队,不抢
      };
    },
    _lvFired() {
      const ids = this._walkingSync && typeof this._walkingSync.firedIds === 'function' ? this._walkingSync.firedIds() : null;
      if (ids && !this.data.isPreview) storyResume.patch(this._runSessionScope(), { firedBeats: ids });
    },
    _lvFiredIds() { return this.data.isPreview ? [] : (storyResume.read(this._runSessionScope()).firedBeats || []); },
    /** 字幕:说话人取 Cast 名字和颜色(castId),没有 Cast 时用自由字符串 speaker */
    _lvCue(hit) {
      const c = this._cast && hit.castId ? (this._cast.cast || []).find((x) => x.id === hit.castId) : null;
      return { show: true, speaker: c ? c.name : (hit.speaker || ''), color: c ? c.color : '', text: hit.text, ai: !!(hit.beat && hit.beat.aiVoice) };
    },
    onMomentClose() { clearTimeout(this._momentTimer); this.setData({ 'castMoment.show': false }); },
    onMomentAnswer() {
      const m = this.data.castMoment;
      if (!m || !m.show || m.answered) return;
      this.setData({ 'castMoment.answered': true });
      const sn = this._narration && this._narration();
      const done = () => { this._duckBgm('moment', false); if (!this._playDisposed) this.setData({ 'castMoment.show': false }); };
      if (!(this.data.themeBgmOn !== false && sn && sn.playClip({ key: 'moment:' + m.castId, url: m.audioUrl, onEnd: done }))) {
        this._momentTimer = setTimeout(done, walkingSync.cueMs(m.text));
        return;
      }
      this._duckBgm('moment', true);
    },
  };
  return Object.assign({}, track.methods(req), api);   // 页上方法写成字面量 api(动作台账按字面量找 handler 源码行)
}

module.exports = { methods, data: {} };
