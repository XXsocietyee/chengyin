// 占位：宠物组的 run-pet 并进来以前，方法名都在、什么也不做。接口见 run-pet/API.md
const yes = () => Promise.resolve(true);
Component({
  properties: { show: Boolean, look: String, pal: String, pet: String, reduced: Boolean, mode: String, data: { type: null } },
  methods: { good: yes, bad: yes, gone() {}, act() {}, say() {}, hush() {}, stop() {} },
});
