const M = require('./model.js');
const { face } = require('./face.js');
const load = (c, src) => new Promise((ok) => { if (!src) return ok(null); const i = c.createImage(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });
function share(d, c) {
  const k = 3, cv = wx.createOffscreenCanvas({ type: '2d', width: M.W * k, height: M.H * k });
  return Promise.all([load(cv, d.photo), load(cv, d.pet && d.pet.img)]).then(([photo, pet]) => {
    const g = cv.getContext('2d'); g.scale(k, k); face(g, d, c, { photo, pet });
    return new Promise((ok, no) => wx.canvasToTempFilePath({ canvas: cv, success: (r) => ok(r.tempFilePath), fail: no }));
  });
}
module.exports = { share };
