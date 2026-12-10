const reducedMotionBehavior = require('../../../behaviors/reduced-motion.js');

const cyI18n = require('../cy-i18n.js');
Component({
  behaviors: [reducedMotionBehavior, cyI18n.behavior],
  properties: {
    message: { type: String, value: '当前离线，内容可能不是最新的' },
    cacheTime: { type: String, value: '' },
    action: { type: String, value: '' },
    // 资金 / 表单等严肃场景使用 danger 语气；默认仍是克制的 warning。
    serious: { type: Boolean, value: false },
    aria: { type: String, value: '' },
  },
  data: {
    _cacheCopy: '',
  },
  observers: {
    // L10-170:只有 cacheTime 影响 _cacheCopy(播报文案直接在 wxml 里由 message / aria 组合)。
    cacheTime(cacheTime) {
      const cacheCopy = cacheTime ? cyI18n.t('offline.cached', { time: cacheTime }) : '';
      this.setData({
        _cacheCopy: cacheCopy,
      });
    },
  },
  methods: {
    onAction() { this.triggerEvent('action'); },
  },
});
