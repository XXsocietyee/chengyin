// 长任务的静态可读进度。current 为 0-based 当前步骤；等于 steps.length 表示全部完成。
const reducedMotionBehavior = require('../../../behaviors/reduced-motion.js');

const cyI18n = require('../cy-i18n.js');
Component({
  behaviors: [reducedMotionBehavior, cyI18n.behavior],
  properties: {
    density: { type: String, value: 'compact' }, // compact | steps
    steps: { type: Array, value: [] },
    current: { type: Number, value: 0 },
    title: { type: String, value: '' },
    sub: { type: String, value: '' },
    aria: { type: String, value: '' },
  },
  data: {
    _steps: [],
    _allDone: false,
    _progressCopy: '',
  },
  observers: {
    // L10-169:只有 steps / current 影响步骤计算;title/sub/aria 改动不再重算整组。
    'steps, current': function (steps, current) {
      const source = Array.isArray(steps) ? steps : [];
      const parsedCurrent = Number(current);
      const safeCurrent = Number.isFinite(parsedCurrent)
        ? Math.max(0, Math.floor(parsedCurrent))
        : 0;
      const allDone = source.length > 0 && safeCurrent >= source.length;
      const normalized = source.map((step, index) => {
        const value = step && typeof step === 'object'
          ? (step.label || step.title || '')
          : step;
        const state = index < safeCurrent ? 'done'
          : (index === safeCurrent && !allDone ? 'current' : 'pending');
        return {
          key: `i${index}`,
          label: String(value || cyI18n.t('prs.step', { n: index + 1 })),
          state,
          status: cyI18n.t(state === 'done' ? 'prs.done' : (state === 'current' ? 'prs.current' : 'prs.pending')),
        };
      });
      const progressCopy = source.length
        ? (allDone
          ? cyI18n.t('prs.allDone', { total: source.length })
          : cyI18n.t('prs.stepOf', { n: Math.min(safeCurrent + 1, source.length), total: source.length }))
        : '';
      this.setData({
        _steps: normalized,
        _allDone: allDone,
        _progressCopy: progressCopy,
      });
    },
  },
});
