/* 立体骰子要的颜色：都从底座 skins/ 来。只多一样：影子落在这块地上是什么颜色、多重。
   地就是故事页自己的底色，影子跟着它走（原型 stage.js 的 skin()）；纸会透一点光，所以纸本多一份 lt。 */
const {dieLook, skin: base, mix} = require('../../../skins/index.js');
const skin = (look, pal) => { const c = base(look, pal); return {...dieLook(look, pal), ground: {sh: mix(c.bg, '#000000', c.light ? .72 : .9), so: c.light ? .3 : .5, lt: c.look === 'paper' ? .55 : 0}}; };
module.exports = {skin};
