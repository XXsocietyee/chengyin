'use strict';
const { clickMixin } = require('./play-lazy.js');

// 小程序异步取分包。普通 CommonJS 调用方从本地加载同一份回包处理。
const replies = clickMixin(() => typeof require.async === 'function'
  ? require.async('../../../subpackagePass/play/lazy/panel-reply.js')
  : module.require('../../../subpackagePass/play/lazy/panel-reply.js'), ['get']).methods();

// 请求照常发出，同时取回包处理函数。热路径仍在原来的 then 里处理。
module.exports = function panelReply(page, current, name, ...args) {
  const ready = replies.get.call({ get _playDisposed() { return !current(); } }, name);
  return (body) => {
    const apply = (handle) => {
      if (!current()) return;
      if (!handle) throw new Error('分包未加载');
      return handle(page, body, ...args);
    };
    return typeof ready === 'function' ? apply(ready) : ready.then(apply);
  };
};
