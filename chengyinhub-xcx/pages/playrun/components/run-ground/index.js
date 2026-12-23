/* 地面 + 站在上面的阿蓬，一块画布。方法和 run-pet 一样，见 ../run-pet/API.md。空壳，M4-b 填内容。 */
const later = v => Promise.resolve(v);
Component({
  properties: {
    pet: { type: String, value: 'peng' },
    show: { type: Boolean, value: false }, look: { type: String, value: 'stardust' }, pal: { type: String, value: 'default' },
    reduced: { type: Boolean, value: false }, mode: { type: String, value: 'duel' }, data: { type: Object, value: {} }
  },
  data: { line: '' },
  methods: {
    act() {}, pose() {}, put() {}, shade() {}, to() { return later(true); }, at() { return { x: 0, near: 1 }; }, box() { return { x: 0, top: 0, bottom: 0, h: 0, w: 0 }; },
    say(t) { this.setData({ line: t || '' }); }, hush() { this.setData({ line: '' }); }, hop() {}, squash() {}, lean() {},
    enter() { return later(true); }, leave() { return later(true); }, stop() {}
  }
});
