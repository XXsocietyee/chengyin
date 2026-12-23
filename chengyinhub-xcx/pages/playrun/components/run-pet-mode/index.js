/* 宠物模式。空壳，M4-c 填内容。
   data：{leg:{thing, part, play, count, m, m0, arrived, got, done}, anchor}。m 还有几米，m0 这一段一共几米。
   anchor 是故事页读到哪，原样在 done 里还回去。不收剧情，不收地点名。 */
Component({
  properties: {
    pet: { type: String, value: 'peng' },
    show: { type: Boolean, value: false }, look: { type: String, value: 'stardust' }, pal: { type: String, value: 'default' },
    reduced: { type: Boolean, value: false }, run: { type: Object, value: {} }, data: { type: Object, value: {} }
  },
  methods: { close() { this.triggerEvent('done', { anchor: (this.data.data || {}).anchor }); } }
});
