'use strict';
// r17-L04「让卡住看得见」:章节层埋点(cloud-6 P0-2),只记事件,不改行为。chein-app 发同名同字段事件。
// bizType=topic_chapter、bizId=章 id;properties 只放 topicId/runId/chapterIdx 与枚举码,不放正文。
//   chapter_enter         章首门收起、进入正文                     去重 runId+chapterId
//   chapter_end_shown     「第 N 章完成」屏 / 结局屏(isFinal)放出来  去重 runId+chapterId
//   chapter_continue_tap  每次点「继续」(被挡也记):blocked = none / read_cursor / lead_hold,screen = open / end;每屏最多 10 条
//   tap_dead              同一屏 3 秒内被挡 ≥3 次                   每局每章 1 条
// 去重键本进程只发一次:服务端幂等比较含发生时间,同键异时重发会被判冲突。
const analytics = require('../../../utils/analytics.js');
const sent = new Set();

function send(p, name, extra, key) {
  const d = p.data, id = (d.chapter || {}).id, runId = String((p._routeState || {}).sessionId || '');
  if (d.isPreview || d.isMock || !id) return;
  const o = { bizType: 'topic_chapter', bizId: +id || null, properties: Object.assign({ topicId: String(d.topicId || ''), runId,
    chapterIdx: (d.chapterCards || []).filter((c) => c && !c.opening).findIndex((c) => c.id == id) + 1 }, extra) };
  if (key) {
    if (sent.has(key = o.idempotencyKey = [name, runId || d.topicId, id, key].join(':'))) return;
    sent.add(key);
  }
  try { analytics.track(name, o); } catch (e) {}
}

function methods() {
  const api = {
    _chapterShown(end, isFinal) {
      this._ceAt = Date.now(); this._ceN = 0; this._ceHits = [];
      if (end) send(this, 'chapter_end_shown', { isFinal: !!isFinal }, isFinal ? 'final' : 1);
    },
    _chapterEnter() { send(this, 'chapter_enter', { look: String((this._look || {}).palette || '').slice(0, 24) }, 1); },
    /** continueChapterGate 第一句调:按原函数同样的判断算 blocked,被挡 3 秒内 3 次再记 tap_dead */
    _chapterTap() {
      const g = this.data.chapterGate || {}, now = Date.now();
      const blocked = this._chapterReadCursor ? 'read_cursor' : g.held && this._leadHolds((this.data.chapter || {}).id) ? 'lead_hold' : 'none';
      if ((this._ceN = (this._ceN || 0) + 1) > 10) return;
      send(this, 'chapter_continue_tap', { blocked, screen: g.endOnly ? 'end' : 'open', msSinceShown: this._ceAt ? now - this._ceAt : 0 });
      if (blocked === 'none') return;
      const hits = this._ceHits = (this._ceHits || []).filter((t) => now - t < 3000).concat(now);
      if (hits.length === 3) send(this, 'tap_dead', { control: 'chapter_continue', blocked, taps: 3 }, 'chapter_continue');
    },
  };
  return api;
}

module.exports = { methods };
