'use strict';

function methods(PLAY_STORY_CARD) {
  return {
    _paintLegacyFinishCard(cb) {
      const that = this, artwork = this._captureFinishArtwork('_card');
      const current = () => this._isFinishArtworkCurrent(artwork);
      if (!current()) return;
      this._queueFinishCanvas(current, release => {
        let delivered = false;
        const deliver = path => { if (delivered) return; delivered = true; release(); if (current() && cb) cb(path); };
        wx.createSelectorQuery().select('#snapcv').fields({ node: true }).exec((res) => {
          if (!current()) { release(); return; }
          if (!res || !res[0] || !res[0].node) { deliver(''); return; }
          const cv = res[0].node;
          const W = 750, H = 1000, dpr = 2;
          cv.width = W * dpr; cv.height = H * dpr;
          const g = cv.getContext('2d'); g.scale(dpr, dpr);
          g.fillStyle = PLAY_STORY_CARD.page; g.fillRect(0, 0, W, H);
          g.fillStyle = PLAY_STORY_CARD.muted; g.font = '600 22px Menlo, monospace'; g.textAlign = 'left';
          g.fillText(artwork.mode === 2 ? 'C H E N G Y I N · 我 的 探 索 顺 序' : 'C H E N G Y I N · 主 题 通 关', 56, 88);
          g.fillStyle = PLAY_STORY_CARD.text; g.font = '500 52px Georgia, serif';
          g.fillText(String(artwork.poster.title).slice(0, 12), 56, 160);
          const bx = 56, by = 210, bw = W - 112, bh = 380;
          g.fillStyle = PLAY_STORY_CARD.surface; that._rr(g, bx, by, bw, bh, 24); g.fill();
          that._drawRoute(g, artwork.nodes || [], bx, by, bw, bh, artwork);
          const stats = [
            // 与通关卡同一处修正:标签是"点亮坐标"就得给已点亮数,不是总数。
            // 这份是**分享卡**,错数字会被烤进图片传播出去,比页面上错得更久。
            [String(artwork.doneCount || 0), '点亮站点'],
            [String(artwork.finishScore || 0), '探索值'],
            [String(artwork.poster.medals), '获得徽章']
          ];
          stats.forEach((st, i) => {
            const cx = 56 + i * ((W - 112) / 3) + ((W - 112) / 6);
            g.textAlign = 'center';
            g.fillStyle = PLAY_STORY_CARD.text; g.font = '300 84px Menlo, monospace';
            g.fillText(st[0], cx, by + bh + 130);
            g.fillStyle = PLAY_STORY_CARD.muted; g.font = '500 22px -apple-system, sans-serif';
            g.fillText(st[1], cx, by + bh + 170);
          });
          g.textAlign = 'center'; g.fillStyle = PLAY_STORY_CARD.muted; g.font = '400 24px -apple-system, sans-serif';
          if (artwork.lead && artwork.lead.exists) {
            g.fillText('全队 ' + artwork.lead.total + ' 人同行', W / 2, by + bh + 230);
          }
          const footerY = H - 24;
          // 里程碑轴:海报要和屏幕上那张卡是同一件东西,所以这里也画一条。
          // milestone 为 null(累计数没取到)时整条不画 —— 与页面同一条口径,不在海报上补假数字。
          const ms = artwork.milestone;
          if (ms && ms.tiers && ms.tiers.length) {
            const my = by + bh + 290;
            const r = 30, gap = (W - 112 - r * 2) / (ms.tiers.length - 1);
            g.strokeStyle = PLAY_STORY_CARD.line; g.lineWidth = 2;
            g.beginPath(); g.moveTo(56 + r, my); g.lineTo(W - 56 - r, my); g.stroke();
            ms.tiers.forEach((t, i) => {
              const cx = 56 + r + i * gap;
              g.beginPath(); g.arc(cx, my, r, 0, Math.PI * 2);
              if (t.state === 'current' || t.state === 'past') { g.fillStyle = PLAY_STORY_CARD.accent; g.fill(); g.fillStyle = PLAY_STORY_CARD.ring; }   // L01-118 两档本来同画法
              else { g.fillStyle = PLAY_STORY_CARD.surface; g.fill(); g.strokeStyle = PLAY_STORY_CARD.line; g.stroke(); g.fillStyle = PLAY_STORY_CARD.fade; }
              g.textAlign = 'center'; g.font = '700 22px Menlo, monospace';
              g.fillText(String(t.value), cx, my + 8);
            });
            g.textAlign = 'center'; g.fillStyle = PLAY_STORY_CARD.muted; g.font = '400 24px -apple-system, sans-serif';
            const milestoneTitleY = Math.min(my + 62, footerY - 40);
            g.fillText(ms.title, W / 2, milestoneTitleY);
          }
          g.fillStyle = PLAY_STORY_CARD.footer; g.font = '600 22px Menlo, monospace';
          g.fillText('城 瘾 · 走 进 城 市 的 瘾', W / 2, footerY);
          wx.canvasToTempFilePath({
            canvas: cv, destWidth: W * dpr, destHeight: H * dpr,
            success(r) { cv.width = cv.height = 0; deliver(r.tempFilePath); }, fail() { cv.width = cv.height = 0; deliver(''); }
          });
        });
      }, () => { if (current() && cb) cb(''); });
    }
  };
}

module.exports = { methods };
