// 「这一局是不是嵌在故事流里」—— 给玩法根 .gk 挂 .gk--inl 用(style/gk-kit.wxss:内嵌卡按外观换卡面,原型 .gk--inline × data-look)。
// 玩法自己有 inline 属性就读它;没有的(互动组多数不声明)读分发器 cy-playkit 的 inline。内嵌与否一局内不变,挂载时读一次。
module.exports = Behavior({
  data: { gkInl: false },
  lifetimes: {
    attached() {
      let inl = this.data && typeof this.data.inline === 'boolean' ? this.data.inline : null;
      if (inl === null) {
        const owner = typeof this.selectOwnerComponent === 'function' ? this.selectOwnerComponent() : null;
        inl = !!(owner && owner.data && owner.data.inline === true);
      }
      if (inl !== this.data.gkInl) this.setData({ gkInl: inl });
    },
  },
});
