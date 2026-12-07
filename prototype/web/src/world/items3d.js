/* ===== Backpack items as small 3D objects (owner, round 3: "the icons in the backpack … change to 3D, like the AI").
   Each item is modelled from three.js primitives with soft clay-like materials, rendered once to a picture with a
   single shared off-screen renderer, cached, and shown in the item tile. If WebGL is missing the tile keeps its
   one-character label. ===== */
const ITEM3D = {};
let ITEM3D_R = null;
function item3dRenderer() {
  if (ITEM3D_R !== null) return ITEM3D_R;
  try { const T = THREE, ren = new T.WebGLRenderer({antialias: true, alpha: true, preserveDrawingBuffer: true}); ren.setPixelRatio(1); ren.setSize(192, 192);
    ren.outputEncoding = T.sRGBEncoding; ITEM3D_R = ren; } catch (e) { ITEM3D_R = false; }
  return ITEM3D_R;
}
function item3dRounded(w, h, d, r) {   /* a softly bevelled slab, centred */
  const T = THREE, s = new T.Shape(), x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r); s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  const b = Math.min(r * .8, d * .45), g = new T.ExtrudeGeometry(s, {depth: Math.max(.001, d - b * 2), bevelEnabled: true, bevelThickness: b, bevelSize: b * .9, bevelSegments: 5, curveSegments: 10});
  g.center(); return g;
}
function item3dModel(id) {
  const T = THREE, grp = new T.Group(), M = (c, o) => new T.MeshStandardMaterial(Object.assign({color: c, roughness: .62, metalness: 0}, o || {}));
  if (id === 'cake') {               /* 桂花糕: two stacked cream squares, osmanthus flecks on top */
    [0, 1].forEach(i => { const m = new T.Mesh(item3dRounded(1.25, 1.25, .42, .16), M(i ? 0xF4DFA8 : 0xEFD08C)); m.rotation.x = -Math.PI / 2; m.position.y = -.25 + i * .46; m.rotation.z = i * .18; grp.add(m); });
    for (let i = 0; i < 14; i++) { const f = new T.Mesh(new T.SphereGeometry(.045, 8, 6), M(0xE08A2C, {roughness: .4})); const a = i * 2.4, rr = .12 + (i % 5) * .1; f.position.set(Math.cos(a) * rr, .45, Math.sin(a) * rr); grp.add(f); }
  } else if (id === 'tea') {         /* 凉茶: a celadon cup without handle, amber tea inside */
    const pts = [[0, -.55], [.38, -.55], [.42, -.5], [.4, -.42], [.5, -.3], [.62, .3], [.66, .45], [.6, .45], [.56, .3], [.44, -.3], [0, -.36]].map(p => new T.Vector2(p[0], p[1]));
    const cup = new T.Mesh(new T.LatheGeometry(pts, 48), M(0x9CC7A8, {roughness: .28, side: T.DoubleSide})); grp.add(cup);
    const tea = new T.Mesh(new T.CircleGeometry(.585, 40), M(0xB7752E, {roughness: .15})); tea.rotation.x = -Math.PI / 2; tea.position.y = .32; grp.add(tea);
  } else if (id === 'charm') {       /* 护身符: a red brocade pouch, gold cord loop and tassel */
    const p = new T.Mesh(item3dRounded(.9, 1.25, .26, .2), M(0xC8463A, {roughness: .5})); grp.add(p);
    const plate = new T.Mesh(item3dRounded(.42, .62, .04, .06), M(0xE9C46A, {roughness: .35, metalness: .3})); plate.position.z = .14; grp.add(plate);
    const loop = new T.Mesh(new T.TorusGeometry(.17, .035, 10, 28), M(0xE9C46A, {roughness: .35, metalness: .3})); loop.position.y = .76; grp.add(loop);
    const tas = new T.Mesh(new T.CylinderGeometry(.05, .11, .42, 12), M(0xD9A43C)); tas.position.y = -.84; grp.add(tas);
    grp.rotation.y = -.35;
  } else if (id === 'plaster') {     /* 创可贴: a rounded strip, darker pad with tiny holes */
    const s = new T.Mesh(item3dRounded(1.7, .52, .06, .25), M(0xE8C9A6)); grp.add(s);
    const pad = new T.Mesh(item3dRounded(.56, .4, .05, .08), M(0xF3E6D6)); pad.position.z = .05; grp.add(pad);
    for (let i = 0; i < 6; i++) { const d0 = new T.Mesh(new T.CircleGeometry(.025, 8), M(0xC4A584)); d0.position.set(-.6 + (i % 3) * .1 + (i > 2 ? 1.0 : 0), (i % 2 ? .08 : -.08), .04); grp.add(d0); }
    grp.rotation.z = .5; grp.rotation.x = -.5;
  } else {                           /* 旧车票: a thin card, red band, punched corner */
    const c = new T.Mesh(item3dRounded(1.6, .9, .035, .06), M(0xE7E2D3, {roughness: .85})); grp.add(c);
    const band = new T.Mesh(new T.BoxGeometry(1.6, .16, .04), M(0xB5483E)); band.position.set(0, .22, .002); grp.add(band);
    const hole = new T.Mesh(new T.CylinderGeometry(.07, .07, .05, 16), M(0x3A3A3A)); hole.rotation.x = Math.PI / 2; hole.position.set(.6, -.25, 0); grp.add(hole);
    grp.rotation.set(-.6, .2, .25);
  }
  return grp;
}
function item3dPicture(id) {
  if (ITEM3D[id] !== undefined) return ITEM3D[id];
  const ren = window.THREE && item3dRenderer(); if (!ren) return ITEM3D[id] = null;
  try { const T = THREE, sc = new T.Scene(), cam = new T.PerspectiveCamera(30, 1, .1, 50);
    cam.position.set(2.2, 2.4, 3.6); cam.lookAt(0, 0, 0);
    sc.add(new T.HemisphereLight(0xfffaf0, 0x5a5048, .85)); const k = new T.DirectionalLight(0xffffff, .9); k.position.set(3, 5, 4); sc.add(k);
    const f = new T.DirectionalLight(0xbfd6ff, .25); f.position.set(-4, 1, -2); sc.add(f);
    const m = item3dModel(id); sc.add(m);
    const box = new T.Box3().setFromObject(m), size = box.getSize(new T.Vector3()).length(); m.position.sub(box.getCenter(new T.Vector3())); m.scale.setScalar(3.1 / size);
    ren.setClearColor(0x000000, 0); ren.render(sc, cam); const url = ren.domElement.toDataURL('image/png');
    sc.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
    return ITEM3D[id] = url; } catch (e) { return ITEM3D[id] = null; }
}
/* the tile keeps its character as the accessible fallback; the 3D picture replaces it when it renders */
const _itemTile3d = itemTile;
itemTile = function (id) { const t = _itemTile3d(id); const url = item3dPicture(id); if (url) { t.classList.add('itile--3d'); t.style.backgroundImage = `url(${url})`; t.setAttribute('aria-label', ITEMS[id].n); t.textContent = ''; } return t; };
