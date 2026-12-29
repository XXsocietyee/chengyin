// cy-playkit-album · 相册(2026-12-07 原型 web/src/world/games.js KIT.album 一比一)
//
// 一张照片 + 「n / N」+ 「上一张 / 下一张」;翻到最后一张 0.6s 后「看完了」+ 继续(原型 setTimeout 600 → api.ok)。
// 原来的玻璃筒相册(cy-album-glass,左右滑翻页)换成按钮翻页:业主规则「按钮,不要滑动」,原型就是两颗按钮。
// 「看完了」只是这一屏的读数:旧相册只展示和关闭,不结算、不发奖励(R5 只发证据事件 shoot / submit)。
const setStageVerdict = require('../../utils/stage-verdict.js');
const modal = require('../../../../utils/modal.js');
const reducedMotionBehavior = require('../../../../behaviors/reduced-motion.js');
const gkInline = require('../../utils/gk-inline.js');
const gkResult = require('../../utils/gk-result.js');
// 慢放(MOTION-GAMES):gk-result.slowMs;单测替身没有它时原样
const slow = (n) => (gkResult && typeof gkResult.slowMs === 'function' ? gkResult.slowMs(n) : n);
const { toList } = require('../../utils/kit-list.js');
const imgFade = require('../../../../utils/img-fade.js');

const DONE_MS = 600;   // 原型:翻到最后一张后 600ms 才说「看完了」
const SEEN_TEXT = '看完了';

Component({
  // qx-u1:侧滑返回读减动效(直接关、不播滑出)
  behaviors: [reducedMotionBehavior, gkInline],
  properties: {
    show: { type: Boolean, value: false, observer(value) {
      this._shownAt = value ? Date.now() : 0;
      this._pageDir = 0;
      if (value) { this._clearSeen(); gkResult.reset(this); this._setVerdict(this.data.done ? 'win' : ''); this._paint(0); }   // 原型 paint() 开场就跑一遍:第一张也是 alIn 淡入(减弱动态直接在)
      else { if (!this._carol) this._clearSeen(); this._setVerdict(''); }
    } },
    title: { type: String, value: '相册' },
    // 可能以 {0:…} 对象进来:张数在 JS 里算好成 count,WXML 不读 .length(读了「n / N」和翻页钮会整块不出)
    images: { type: null, value: [], observer(v) { this.setData({ count: toList(v).length }); } },   /* type:null:页面经 'album.images' 点路径写进来(#298 / #314 同形);读的地方都过 toList */
    completionEnabled: { type: Boolean, value: false },
    // 第十二轮 k8 N11:刚交完照片(没完成 → 完成)时收起相册,露出下面的「继续故事」;以前要先找到「收起相册」
    done: { type: Boolean, value: false, observer(value, old) {
      if (value && this.data.show) this._setVerdict('win');
      // 凭证相册由玩家点「继续」，不在结果卡刚升起时自动关闭。
      if (this.data.completionEnabled || this.data.fullPlay) return;
      if (value && old === false && this.data.show && this._shownAt && Date.now() - this._shownAt > 500) {
        clearTimeout(this._doneTimer);
        this._doneTimer = setTimeout(() => { if (this.data.show && this.data.done) this.close(); }, 1200);
      }
    } },
    uploaded: { type: Boolean, value: false },
    // '' | 'retry'（重传同一张）| 'review_pending'（查看/重试原资产审核）| 'rejected'（审核未通过，重新选图）| 'reselect'（重新选图）
    uploadFailure: { type: String, value: '' },
  },
  data: { cur: 0, count: 0, imgIn: true, imgOn: {}, gres: null, shotOpen: false },   // imgOn:照片到了才淡入,没到先是相框底色
  lifetimes: {
    attached() {
      const owner = this.selectOwnerComponent && this.selectOwnerComponent();
      this._carol = !!(owner && owner.data && owner.data.carol);
      if (owner && owner.data && owner.data.kit && !owner.data.inline && !this._carol) this.setData({ fullPlay: true });
    },
    ready() { if (this.data.fullPlay && this.data.show && this.data.done) this._setVerdict('win'); },
    detached() { clearTimeout(this._doneTimer); clearTimeout(this._inTimer); this._clearSeen(); gkResult.clearTimers(this); },
  },
  methods: {
    _setVerdict(next) {
      setStageVerdict(this, next);
    },
    onImgFadeLoad(e) { imgFade.onImgFadeLoad.call(this, e); },
    _clearSeen() { if (this._seenTimer) { clearTimeout(this._seenTimer); this._seenTimer = null; } },
    /** 换到第 i 张:先摘掉淡入(回到起点),下一拍装回 —— 过渡把新图带进来 */
    _paint(i) {
      clearTimeout(this._inTimer);
      if (this.data.reducedMotion) { this.setData({ cur: i, imgIn: true }); return; }
      this.setData({ cur: i, imgIn: false });
      this._inTimer = setTimeout(() => { this._inTimer = null; this.setData({ imgIn: true }); }, 30);
    },
    // 只挡整屏相册同一颗按钮的连点，反向随时可翻。
    _repeatPage(dir) {
      if (!this.data.fullPlay) return false;
      const now = Date.now();
      if (!this.data.show || (this._pageDir === dir && now - this._pageAt < 225)) return true;
      this._pageDir = dir;
      this._pageAt = now;
      return false;
    },
    onPrev() {
      if (this.data.fullPlay && (this.data.done || this.data.gres?.ok)) return;
      if (!this._carol) this._clearSeen();
      const n = toList(this.data.images).length;
      if (n < 2 || this._repeatPage(-1)) return;
      this._paint((this.data.cur + n - 1) % n);
    },
    onNext() {
      if (this.data.fullPlay && (this._seenTimer || this.data.done || this.data.gres?.ok)) return;
      if (!this._carol) this._clearSeen();
      const n = toList(this.data.images).length;
      if (!n || this._repeatPage(1)) return;
      const i = (this.data.cur + 1) % n;
      this._paint(i);
      // 要交照片才算完成的相册,翻完不说「看完了」(完成由服务端回执)
      if (i === n - 1 && !this.data.gres && !this.data.completionEnabled) {
        this._clearSeen();
        this._seenTimer = setTimeout(() => { this._seenTimer = null; /* 原型 api.ok:看完那一下有一次成功触感 */ gkResult.ok(this, SEEN_TEXT); this._setVerdict('win'); }, slow(DONE_MS));
      }
    },
    close() { this._clearSeen(); this._setVerdict(''); this.triggerEvent('close'); },
    onCta() {
      if (this.data.shotOpen || this._confirming) return;
      if (this.data.fullPlay) {
        const now = Date.now();
        if (!this.data.show || this.data.done || now < this._ctaUntil) return;
        this._ctaUntil = now + 600;
      }
      if (!this.data.completionEnabled || this.data.done) { this.close(); return; }
      if (this.data.uploadFailure === 'review_pending') {
        this._confirming = true;
        modal.show({ title: '查看/重试审核', content: '照片尚未提交相册。将查看原照片的审核结果；若已被拒绝或暂不可用，可能重新提交审核。审核批准后才会提交相册。', confirmText: '查看重试',
          complete: () => { this._confirming = false; },
          success: res => {
            this._confirming = false;
            if (res.confirm && (!this.data.fullPlay || this.data.show) && this.data.completionEnabled && !this.data.done
                && this.data.uploadFailure === 'review_pending') this.triggerEvent('submit');
          } });
        return;
      }
      if (this.data.uploaded || this.data.uploadFailure === 'retry') { this.triggerEvent('submit'); return; }
      this.choosePhoto();
    },
    choosePhoto() {
      if (!this.data.completionEnabled || this.data.done) return;
      if (this.data.uploadFailure === 'review_pending') { this.onCta(); return; }
      // camera-r7b:凭证照片走原型 .pvpop 上半屏取景层(cy-playkit-photocheck),不开整屏系统相机;一次一张,提交后照原路上抛 shoot
      this.setData({ shotOpen: true });
    },
    onShotPicked(e) {
      if (this.data.fullPlay && (!this.data.shotOpen || !this.data.show || this.data.done)) return;
      this.setData({ shotOpen: false });
      const d = (e && e.detail) || {};
      if (d.tempFilePath) this.triggerEvent('shoot', { tempFilePath: d.tempFilePath, size: d.size });
    },
    onShotClose() { this.setData({ shotOpen: false }); },
  },
});
