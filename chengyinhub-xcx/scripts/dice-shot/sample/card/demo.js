module.exports = {
  scenes: {
    idle: { component: true, at: [0, 500], props: { title: '最后一件失物' }, proto: { go: ['start', '18'], cast: true, wait: 600 } },
    roll: {
      component: true,
      props: { title: '最后一件失物', run: { n: 0, keep: 1 } },
      steps: [
        { shot: '进来' },
        { tap: '.go' },
        { expect: 'act', type: 'roll' },
        { wait: 300 },
        { server: { n: 17 } },
        { drag: [40, 0, 160, 0], ms: 160 },
        { shot: '掷完' },
      ],
      proto: { q: ['order'] },
    },
  },
};
// 横条的位置随字体变，起点在自测里现算；这里给个大概
module.exports.scenes.roll.steps[5].drag = ['.knob', [160, 0]];
