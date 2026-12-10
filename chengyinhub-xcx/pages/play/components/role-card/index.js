// cy-role-card · F05 组队角色卡(站点卡 encounter 区域)。
// 数据只来自 GET /api/play/encounter 的 roleView;组队只给本人那一份,SOLO 合并全部视图(见 utils/role-card-view.js)。
const { attach } = require('../../../../utils/i18n.js');
const I18N_NS = require('../../i18n/play.js');
const { roleCardView } = require('../../utils/role-card-view.js');

Component({
  lifetimes: {
    attached() {
      this._i18nOff = attach(this, I18N_NS);
    },
    detached() {
      if (this._i18nOff) this._i18nOff();
    },
  },
  properties: {
    view: { type: Object, value: null },
  },
  data: { card: null },
  observers: {
    view(value) { this.setData({ card: roleCardView(value) }); },
  },
});
