/* 阿蓬本体。接口见同目录 API.md；这一版是空壳，方法名和返回值已经定下，M4-a 填内容。 */
const later = v => Promise.resolve(v);
Component({
  properties: {
    pet: { type: String, value: 'peng' },
    show: { type: Boolean, value: false }, look: { type: String, value: 'stardust' }, pal: { type: String, value: 'default' },
    reduced: { type: Boolean, value: false }, mode: { type: String, value: 'corner' }, data: { type: Object, value: {} }
  },
  data: { line: '' },
  methods: {
    act() {}, pose() {}, put() {}, shade() {}, to() { return later(true); }, at() { return { x: 0, near: 1 }; }, box() { return { x: 0, top: 0, bottom: 0, h: 0, w: 0 }; },
    say(t) { this.setData({ line: t || '' }); }, hush() { this.setData({ line: '' }); }, hop() {}, squash() {}, lean() {},
    enter() { return later(true); }, leave() { return later(true); }, tuck() {}, good() { return later(true); }, bad() { return later(true); }, gone() {}, stop() {}
  }
});
