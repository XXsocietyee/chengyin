'use strict';

// D17、D19、D20 共用。整屏只改变表单的可用高度，不移动台面和顶栏。
function windowHeight() {
  try { return wx.getWindowInfo().windowHeight || 0; } catch (_) { return 0; }
}

function field(e) {
  return e.currentTarget?.id || 'entry';
}

function editing(c) {
  const d = c.data;
  return !c._detached && d.show && !d.done && (d.fullPlay ||
    (d.full && !d.terminalSkin && d.phase === 'run' && !d.locked && !d.submitting));
}

function layout(c, height) {
  c._keys = height;
  // 安卓缩窗和键盘事件先后不定。以开键盘前的窗口为基准，已经缩掉的部分不能再扣。
  const room = height > 0 ? Math.max(0, Math.min(c._window - height, c._visible || c._window)) : 0;
  const anchor = room && c._field?.startsWith('pf-') ? c._field : '';
  if (room === c.data.keyRoom && anchor === c.data.keyAnchor) return;
  c.setData({ keyRoom: room, keyAnchor: anchor });
}

function clear(c) {
  clearTimeout(c._blurTimer);
  c._blurTimer = null;
  c._keys = 0;
  c._visible = 0;
  c._field = c._beforeFocus = null;
  if (c.data.keyRoom) layout(c, 0);
}

function dismiss(c) {
  if (!c._field && !c.data.keyRoom) return;
  clear(c);
  if (typeof wx !== 'undefined' && wx.hideKeyboard) wx.hideKeyboard();
}

const methods = {
  onEditFocus(e) {
    if (!editing(this)) return;
    clearTimeout(this._blurTimer);
    this._blurTimer = null;
    this._window = Math.max(this._window || 0, windowHeight());
    this._field = field(e);
    const early = this._beforeFocus;
    this._beforeFocus = null;
    const height = e.detail.height || (early && early.id === this._field && Date.now() - early.time < 250 && early.height);
    if (height) layout(this, height);
    else if (this._keys) layout(this, this._keys);
  },
  onKeys(e) {
    if (!editing(this)) return;
    const id = field(e);
    const height = Math.max(0, Number(e.detail.height) || 0);
    if (this._field !== id) {
      // 先到的高度只能交给同一个输入框的 focus，不能把别的字段推回去。
      this._beforeFocus = height ? { id, height, time: Date.now() } : null;
      return;
    }
    if (!this._blurTimer) layout(this, height);
  },
  onEditBlur(e) {
    if (this._detached || !this._field || field(e) !== this._field) return;
    // 切换建档字段或点击确认时，先等本次触摸和下一次 focus 落定。
    clearTimeout(this._blurTimer);
    this._blurTimer = setTimeout(() => clear(this), 120);
  },
};

function resize(e) {
  if (!editing(this)) return;
  const height = e?.size?.windowHeight || windowHeight();
  this._visible = height;
  if (this._keys) layout(this, this._keys);
  else this._window = Math.max(this._window || 0, height);
}

module.exports = { methods, resize, clear, dismiss, windowHeight };
