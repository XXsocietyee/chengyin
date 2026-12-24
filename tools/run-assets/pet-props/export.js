#!/usr/bin/env node
/* 把原型里宠物模式的东西拍成透明底的 webp，放在本目录的四个文件夹里，并写 list.json 和小程序用的 run-pet-mode/parts.js。图不进小程序包。
     paper/ snow/ night/ 画在地上用：灯和原型场景一样，纸地、雪地、夜里（城市和太空）各一套，四样东西都有
     pic/ 按钮和头像旁边的小图用：灯和原型 PROPS.pic 一样，只有零件、纸、拼好的大件
   用法：node export.js [原型的 proto/run/site 目录]   照网页镜头重拍 @0 @15 @30 三套和 parts.js；加 --old 才重拍不带 @ 的旧图（平视、斜 .35）、零件、纸、按钮图；
              加 --side 只拍躲猫猫左右两根（@l @r）和 parts.js 里的 SIDE，别的一张不动
              加 --ask 只拍「问」里的收音机（@12）和 parts.js 里的 ASK；加 --paper 只拍七张纸的大图（c-*@600，长边 600，纸面按三倍画）
              --out=目录 图写到那里，不写本目录
              需要能 require('playwright')
   镜头和原型 PROPS.pic 一样；随机的木纹用固定种子，重跑出来一样。会动的部分从底图里拿掉，单独一张。
   list.json：id，kind o 大件 / p 零件 / c 纸 / x 球饼干水滴，name，w h bytes，scale 有几个宠物身高那么高（run-ground things() 的 scale），
     layers [{name, file, x, y, w, px, py}]：字段含义见 run-ground/things.js 文件头；under 没有写就是画在底图前面，按数组先后叠。
     all 是拼好的小整图，托盘里用。front 那一层不动，是挡在会动的东西前面的柱子、井沿。怎么动写在 run-pet-mode/move.js。
   parts.js：带 @ 那三套的数字，外加 u [图宽, 图高, 中心偏右, 底边离地]，单位是原型里的长度。RATIO、HELD 照旧留着。 */
const fs = require('fs'), path = require('path'), http = require('http');
const SITE = path.resolve(process.argv.slice(2).find(a => a[0] !== '-') || '/tmp/proto/proto/run/site'), OUT = path.resolve((process.argv.find(a => a.startsWith('--out=')) || '').slice(6) || __dirname), PARTS = path.resolve(__dirname, '../../../chengyinhub-xcx/pages/playrun/components/run-pet-mode/parts.js'), MAX = 700 * 1024;
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.woff2': 'font/woff2' };

/* 在原型的网页里跑 */
async function shoot(arg) {
  const set = arg.set || arg, SHOTS = arg.shots || [null], BIG = arg.paper;
  /* 天光、地面反光、强弱；直射光的强弱和方向。前三套照 play3d.js，pic 照 props.js */
  const LIT = { paper: ['#c9b384', .95, .55, [-40, 80, 40]], snow: ['#b4c6d7', .95, .55, [-40, 80, 40]], night: ['#7f8796', 1.25, 1, [-40, 80, 40]], pic: ['#c9b384', .9, .8, [-4, 7, 6]] }[set];
  let sd = 7, YAW = -.35, EDGE = 0; Math.random = () => { sd = (sd + 0x6D2B79F5) | 0; let t = Math.imul(sd ^ (sd >>> 15), 1 | sd); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const T = THREE, N = 1800, PAD = SHOTS[0] ? .02 : 0, PU = 5.58, LONG = { o: 480, p: 240, c: BIG || 240, x: 120 }, V = (x, y, z) => new T.Vector3(x || 0, y || 0, z || 0), out = [], NONE = new T.BufferGeometry();
  const R = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); R.setClearColor(0, 0); R.setPixelRatio(1); R.setSize(N, N, false); PROPS.env(R);
  /* 只拍 list 里的几块；clip：只留下模型里 z 比它大的部分 */
  function snap(sc, g, cam, list, clip) {
    const on = new Set(), dad = [], up = m => { for (let q = m; q; q = q.parent) { on.add(q); if (q !== m && q.isMesh) dad.push([q, q.geometry]); } }; list.forEach(m => { up(m); m.traverse(q => { if (!q.userData.cut) on.add(q); }); });
    const was = []; g.traverse(q => { was.push([q, q.visible]); q.visible = on.has(q); }); dad.forEach(([q]) => { q.geometry = NONE; }); g.updateMatrixWorld(true);
    R.clippingPlanes = clip == null ? [] : [new T.Plane().setFromNormalAndCoplanarPoint(V(0, 0, 1).applyQuaternion(g.quaternion), g.localToWorld(V(0, 0, clip)))]; R.clear(); R.render(sc, cam); R.clippingPlanes = []; was.forEach(([q, v]) => { q.visible = v; }); dad.reverse().forEach(([q, e]) => { q.geometry = e; });
    const c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(R.domElement, 0, 0); const d = x.getImageData(0, 0, N, N).data; let l = N, t = N, r = -1, b = -1;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) if (d[(j * N + i) * 4 + 3] > 8) { if (i < l) l = i; if (i > r) r = i; if (j < t) t = j; if (j > b) b = j; }
    const m = r < 0 ? 0 : Math.ceil(PAD && Math.max(PAD * Math.max(r - l, b - t), EDGE)); l -= m; t -= m; r += m; b += m;   // 按网页镜头拍的，四边各留 2% 的空，很小的层至少留三个成品像素
    return { c, l, t, w: r - l + 1, h: b - t + 1, cut: r < 0 || l <= 0 || t <= 0 || r >= N - 1 || b >= N - 1 };
  }
  const save = (s, k) => { let c = s.c, l = s.l, t = s.t, w = s.w, h = s.h; const W = Math.max(1, Math.round(w * k)), H = Math.max(1, Math.round(h * k)); while (w > W * 2) { const n = document.createElement('canvas'); n.width = Math.ceil(w / 2); n.height = Math.ceil(h / 2); const x = n.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(c, l, t, w, h, 0, 0, n.width, n.height); c = n; l = t = 0; w = n.width; h = n.height; } const a = document.createElement('canvas'); a.width = W; a.height = H; const y = a.getContext('2d'); y.imageSmoothingQuality = 'high'; y.drawImage(c, l, t, w, h, 0, 0, W, H); return { w: W, h: H, data: a.toDataURL('image/webp', .82).split(',')[1] }; };
  function stage(o) {
    const s = new T.Scene(), l = new T.DirectionalLight('#ffffff', LIT[2]); s.add(new T.HemisphereLight('#ffffff', LIT[0], LIT[1])); l.position.set(...LIT[3]); s.add(l, o); o.updateMatrixWorld(true);
    const b = new T.Box3().setFromObject(o), q = b.getCenter(V()), z = b.getSize(V()), r = Math.max(z.x, z.y) * .56, c = new T.PerspectiveCamera(28, 1, .1, 400); c.position.set(q.x, q.y + r * .3, q.z + r / Math.tan(.244) + z.z / 2); c.lookAt(q); c.updateMatrixWorld(true); return { s, c, r };
  }
  /* 网页的镜头：眼睛高 9.6，往前平视，焦距 603（390×844）。东西摆在 X.place 的真位置上，只裁它那一块，不低头，竖线就不会斜 */
  const W0 = 390, H0 = 844, F0 = 603, hole = (c, x, y, w) => { c.setViewOffset(W0, H0, x - w / 2, y - w / 2, w, w); c.updateMatrixWorld(true); };
  function real(o, [d, x], z) {
    const s = new T.Scene(), l = new T.DirectionalLight('#ffffff', LIT[2]); s.add(new T.HemisphereLight('#ffffff', LIT[0], LIT[1])); l.position.set(...LIT[3]); s.add(l, o); o.position.set(x, 0, -d); o.scale.setScalar(z); o.updateMatrixWorld(true);
    const c = new T.PerspectiveCamera(2 * Math.atan(H0 / 2 / F0) * 180 / Math.PI, W0 / H0, .5, 900); c.position.set(0, 9.6, 0); c.updateMatrixWorld(true); const b = new T.Box3().setFromObject(o), q = [Infinity, Infinity, -Infinity, -Infinity];
    for (let i = 0; i < 8; i++) { const v = V(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z).project(c), X = (v.x + 1) / 2 * W0, Y = (1 - v.y) / 2 * H0; q[0] = Math.min(q[0], X); q[1] = Math.min(q[1], Y); q[2] = Math.max(q[2], X); q[3] = Math.max(q[3], Y); }
    const win = Math.max(q[2] - q[0], q[3] - q[1]) * 1.16; hole(c, (q[0] + q[2]) / 2, (q[1] + q[3]) / 2, win); return { s, c, win };
  }
  const at = (c, p) => { const v = p.clone().project(c); return [(v.x + 1) / 2 * N, (1 - v.y) / 2 * N]; }, wp = m => m.getWorldPosition(V());

  /* 哪些会动。at 转轴（一块东西就是它的原点）；face：正对着拍，转起来才不歪；back：转到背面拍；set：拍之前摆好 */
  const kid = (g, ...i) => i.map(k => g.children[k]), glow = (m, v) => { m.material.emissiveIntensity = v; };
  const PART = {
    gramo: g => { const [disc, cr, horn] = kid(g, 4, 5, 8), dot = new T.Mesh(new T.BoxGeometry(.62, .02, .3), new T.MeshBasicMaterial({ color: '#f3e7c4' })); dot.position.set(0, .1, 1.6); disc.add(dot); return [{ n: 'shine', m: [dot] }, { n: 'horn', m: [horn] }, { n: 'arm', m: [cr.children[1]], at: V(4.05, 2.3, .4) }, { n: 'grip', m: [cr.children[2]] }]; },
    telegraph: g => { const [lamp, lev] = kid(g, 7, 8); return [{ n: 'lever', m: [lev] }, { n: 'front', m: kid(g, 2, 3), clip: .36, keep: 1 }, { n: 'lamp', m: [lamp], keep: 1, set: v => glow(lamp, v ? 2.2 : .15) }]; },
    clock: g => { const [f, bell] = kid(g, 3, 4), [, hh, mm] = f.children; hh.rotation.z = mm.rotation.z = 0; return [{ n: 'hour', m: [hh], face: 1 }, { n: 'min', m: [mm], face: 1 }, { n: 'bell', m: [bell] }, { n: 'front', m: kid(g, 8, 9), keep: 1 }]; },
    sign: g => { const [p] = kid(g, 3); return [{ n: 'a', m: [p], face: 1 }, { n: 'b', m: [p], face: 1, set: v => { p.rotation.y = v ? Math.PI : 0; } }]; },
    gate: g => { const [a, b] = kid(g, 8, 9); return [{ n: 'left', m: [a] }, { n: 'right', m: [b] }, { n: 'front', m: kid(g, 3, 4, 5), clip: .86, keep: 1 }]; },
    tree: g => [{ n: 'crown', m: kid(g, 3) }],
    safe: g => { const [a, b] = kid(g, 2, 3); return [{ n: 'wheel', m: [b], face: 1 }, { n: 'dial', m: [a], face: 1 }]; },
    well: (g, o) => { o.lift(0); const [wall, rl, bk, rp] = kid(g, 0, 3, 4, 5); return [{ n: 'rope', m: [rp], at: V(0, 8.2, 0) }, { n: 'bucket', m: [bk] }, { n: 'front', m: [wall, rl], clip: 0, keep: 1 }, { n: 'arm', m: [rl.children[1]], at: V(3.8, 8.4, 0) }, { n: 'grip', m: [rl.children[2]] }]; },
    meter: g => { const [disc, kb] = kid(g, 4, 5); return [{ n: 'mark', m: [disc.children[0]] }, { n: 'knob', m: [kb], face: 1 }]; },
    radio: g => { const [sp, ring, nd, kb] = kid(g, 2, 3, 5, 6); nd.position.x = 2.7; return [{ n: 'horn', m: [sp, ring], at: sp }, { n: 'needle', m: [nd] }, { n: 'knob', m: [kb], face: 1 }]; },
    boat: g => { const s = kid(g, 5, 6, 7); s.forEach(m => { m.material.opacity = 1; }); s[1].position.set(-.5, 10.8, 0); return [{ n: 'smoke', m: [s[1]], also: s }]; },
    seal: g => [{ n: 'stamp', m: kid(g, 2) }],
    robot: g => { const [hd, l, r, key] = kid(g, 5, 6, 7, 8), eye = hd.children[1]; return [{ n: 'key', m: [key] }, { n: 'left', m: [l] }, { n: 'right', m: [r] }, ...[0, 1, 2, 3, 4].map(i => ({ n: 'head' + i, m: [hd], set: v => { hd.rotation.y = v ? (i - 2) * .2 : 0; } })), { n: 'eye', m: [eye], face: 1, keep: 1, set: v => glow(eye, v ? 1.2 : .15) }]; },
    projector: g => { const [a, c, beam] = kid(g, 7, 8, 9); beam.material.opacity = 1; return [{ n: 'beam', m: [beam], at: V(-3.7, 5.6, .6) }, { n: 'reel2', m: [c], face: 1, as: 'reel' }, { n: 'reel', m: [a], face: 1 }]; }
  };
  const names = { o: { ...LEGS.ON, column: '石柱', doll: '套娃', robot: '铁皮机器人', projector: '放映机' }, p: { ...LEGS.PN, windkey: '发条钥匙', needle: '唱针' }, c: LEGS.CN };
  for (const shot of SHOTS) for (const id of BIG ? [] : Object.keys(names.o)) {
    const eye = shot && (shot.at[id] || shot.at['']); if (arg.only && !arg.only.includes(id) || shot && shot.only && !shot.only.includes(id)) continue; if (shot) { sd = 7; YAW = shot.yaw; }
    const o = PROPS.O[id] && PROPS.O[id](); if (!o) { out.push({ id, kind: 'o', miss: 1 }); continue; }
    const g = o.g, L = PART[id] ? PART[id](g, o) : []; g.rotation.y = YAW; const kk = o.k || 1, { s, c, win } = eye ? real(g, eye, kk * (eye[2] || 1)) : stage(g); if (eye) EDGE = 1.6 * N / win; L.forEach(q => { if (!q.keep) (q.also || q.m).forEach(m => { m.userData.cut = 1; m.traverse(k => { k.userData.cut = 1; }); }); });
    let all = null; const b = snap(s, g, c, [g]); g.traverse(m => { m.userData.cut = 0; }); L.forEach(q => q.keep || (q.also || q.m).forEach(m => { m.userData.cut = 0; }));
    const cutAll = v => L.forEach(q => { if (!q.keep) (q.also || q.m).forEach(m => m.traverse(k => { k.userData.cut = v; })); });
    const zero = at(c, g.position), one = eye ? N / win * F0 / eye[0] * g.scale.x : Math.hypot(...[0, 1].map(i => at(c, V(1).applyQuaternion(c.quaternion))[i] - zero[i])), k = eye ? Math.min(2 * win / N * eye[0] / Math.min(eye[0], eye[3] || 99), 820 / Math.max(b.w, b.h)) : LONG.o / Math.max(b.w, b.h), base = save(b, k), u = [b.w / one, b.h / one, (b.l + b.w / 2 - zero[0]) / one, (zero[1] - b.t - b.h) / one];
    const layers = L.map(q => {
      const p0 = !q.at ? wp(q.m[0]) : q.at.isVector3 ? g.localToWorld(q.at.clone()) : wp(q.at), P = at(c, p0); let r, pv;
      if (q.set) q.set(1); if (q.keep && q.n === 'front') cutAll(1);
      if (q.face) { g.rotation.y = 0; g.updateMatrixWorld(true); const p = wp(q.m[0]), f = c.clone(), D = p0.distanceTo(c.position); new T.Box3().setFromObject(q.m[0]).getCenter(f.position); f.position.z = p.z + (eye ? c.position.z - p.z : D); f.rotation.set(0, 0, 0); if (eye) hole(f, W0 / 2, H0 / 2, win); f.updateMatrixWorld(true); r = snap(s, g, f, q.m); pv = at(f, p); g.rotation.y = YAW; g.updateMatrixWorld(true); } else { r = snap(s, g, c, q.m, q.clip); pv = q.n === 'front' ? [r.l + r.w / 2, r.t + r.h / 2] : P; }
      if (q.keep && q.n === 'front') cutAll(0); if (q.set) q.set(0); const X = q.n === 'front' ? pv : P;
      return { name: q.n, as: q.as, x: (X[0] - b.l) / b.w, y: (X[1] - b.t) / b.h, w: r.w / b.w, px: (pv[0] - r.l) / r.w, py: (pv[1] - r.t) / r.h, cut: r.cut, pic: q.as ? null : save(r, k) };
    });
    if (L.length && !shot) { if (id === 'projector') g.children[9].visible = false; const f = snap(s, g, c, g.children.filter(m => m.visible)); all = save(f, 200 / Math.max(f.w, f.h)); }
    out.push({ id, kind: 'o', tag: shot && shot.tag, at: eye && [eye[0], eye[1], g.scale.x], name: names.o[id], all, ...base, scale: u[1] * kk / PU, cut: b.cut, u, layers });
  }
  if (SHOTS[0]) return out;
  /* 球、饼干、水滴：材质照抄 play3d.js */
  const tex = f => { const c = document.createElement('canvas'); c.width = c.height = 256; f(c.getContext('2d'), 256); return new T.CanvasTexture(c); }, lam = o => new T.MeshLambertMaterial(o), ball = (n, o) => new T.Mesh(new T.IcosahedronGeometry(.62, n), lam(o));
  const cook = () => { const f = lam({ map: tex((x, w) => { x.scale(2, 2); x.fillStyle = '#c98a45'; x.fillRect(0, 0, w, w); x.fillStyle = '#4a2a14'; [[40, 38, 9], [78, 30, 7], [92, 66, 9], [60, 70, 8], [36, 82, 8], [74, 98, 7]].forEach(p => { x.beginPath(); x.arc(...p, 0, 7); x.fill(); }); }) }), m = new T.Mesh(new T.CylinderGeometry(.75, .75, .255, 40), [lam({ color: '#a96c30' }), f, f]); m.rotation.x = 1.2; return m; };
  const X = { 'ball-paper': ['纸球', () => ball(0, { color: '#fbf3df' })], 'ball-cyber': ['霓虹球', () => ball(3, { color: '#ff5fbf', emissive: '#ff5fbf', emissiveIntensity: .4 })], 'ball-survival': ['雪球', () => ball(3, { color: '#ffffff' })], 'ball-stardust': ['花皮球', () => { const m = ball(3, { map: tex((x, w) => { x.fillStyle = '#e2492f'; x.fillRect(0, 0, w, w); x.fillStyle = '#fff6e6'; x.fillRect(0, w * .37, w, w * .26); }) }); m.rotation.z = .3; return m; }], cookie: ['饼干', cook], drop: ['水滴', () => PROPS.drop()] };
  const boxH = o => { const q = new T.Box3().setFromObject(o); return q.max.y - q.min.y; };
  const small = [...Object.keys(names.p).map(id => ['p', id, names.p[id], PROPS.part(id)]), ...Object.keys(names.c).map(id => ['c', id, names.c[id], PROPS.paper(id)]), ...Object.keys(X).map(id => ['x', id, X[id][0], X[id][1]()])];
  for (const [kind, id, name, o] of BIG ? small.filter(q => q[0] === 'c') : small) { const hh = boxH(o), { s, c } = stage(o), b = snap(s, o, c, [o]); out.push({ id, kind, name, ...save(b, LONG[kind] / Math.max(b.w, b.h)), scale: hh * { p: 1.15, c: .2 * PU, x: 1 }[kind] / PU, cut: b.cut }); }
  return out;
}

/* 写文件。sets：{ paper, snow, night, pic }，每份都是 shoot() 的结果 */
function write(sets) {
  const n3 = v => +v.toFixed(3), sum = {}; let bad = false;
  Object.entries(sets).forEach(([set, all]) => {
    const dir = path.join(OUT, set), pic = set === 'pic', miss = all.flatMap(q => [q, ...(q.layers || []).map(l => ({ ...l, kind: q.id, id: l.name }))]).filter(q => q.miss || q.cut); if (miss.length) { console.error(set + ' 没拍到或被切边：' + miss.map(q => q.kind + ':' + q.id).join(' ')); bad = true; }
    fs.mkdirSync(dir, { recursive: true }); fs.readdirSync(dir).filter(f => f.endsWith('.webp') && !f.includes('@')).forEach(f => fs.unlinkSync(path.join(dir, f))); sum[set] = 0;
    const put = (file, b64) => { const buf = Buffer.from(b64, 'base64'); fs.writeFileSync(path.join(dir, file), buf); sum[set] += buf.length; return buf.length; };
    if (pic) { all.filter(q => !q.miss && q.kind !== 'x').forEach(q => { if (q.kind !== 'o' || !q.layers.length) put(`${q.kind}-${q.id}.webp`, q.data); else put(`o-${q.id}-all.webp`, q.all.data); }); return; }
    const list = all.filter(q => !q.miss).map(({ data, cut, u, layers, all: whole, ...q }) => {
      const file = `${q.kind}-${q.id}.webp`, row = { ...q, scale: +q.scale.toFixed(2), file, bytes: put(file, data) }; if (q.kind !== 'o') return row;
      const ls = layers.map(l => { const o = { name: l.name, file: `o-${q.id}-${l.as || l.name}.webp`, x: n3(l.x), y: n3(l.y), w: n3(l.w), px: n3(l.px), py: n3(l.py) }; if (l.pic) o.bytes = put(o.file, l.pic.data); return o; });
      if (ls.length) { row.layers = ls; row.all = `pic/o-${q.id}-all.webp`; } return row;
    });
    if (set === 'paper') fs.writeFileSync(path.join(OUT, 'list.json'), JSON.stringify(list, null, 1) + '\n');
  });
  Object.entries(sum).forEach(([k, v]) => { console.log(`${k} ${fs.readdirSync(path.join(OUT, k)).length} 张 ${(v / 1024).toFixed(0)} KB`); if (v > MAX) { console.error('超过 700 KB'); bad = true; } }); if (bad) process.exitCode = 1;
}

/* 照网页真镜头再拍的三套（文件名带 @）：yaw 就是 X.place 的角度，at 是 [离镜头, 偏右, 缩放, 最近用在多近]，'' 是没单列的。
   0：正对着，玩法里和玩完那一屏（30）；15：-.12、-.18、-.2 三个角度合用；30：路上和到站。几个玩法合用一套时距离取中间的 */
const VIEWS = [
  { tag: 0, yaw: 0, at: { '': [30, 0, 1], clock: [25, .8, 1], rail: [31, 0, 1], mailbox: [24, 0, .95, 20], gate: [39.5, 0, .9, 30], frame: [44, 2.5, 1, 30], column: [23.4, 0, .87], tree: [31, 0, 1] } },
  { tag: 15, yaw: -.15, at: { '': [22.5, 1, 1], telegraph: [20, .9, .92], gate: [20, .9, .92], sign: [20, .9, .92], safe: [27, 1.6, .92, 22.5] } },
  { tag: 30, yaw: -.3, at: { '': [27, 2.4, 1] } }
];
/* 到站那一屏往右让多少，照 play3d.js 的 setLeg */
const WIDE = { gramo: 8, telegraph: 9.6 * 1.12, clock: 7 * .82, rail: 17 * .78, portico: 16 * .8, camera: 6, frame: 9.6, mailbox: 5.8, sign: 8, gate: 13.4 * .8, tree: 9 * .85, safe: 9.4, well: 9, meter: 7, radio: 11, boat: 15 * .72, seal: 8.4, crate: 8.4, column: 3.4, doll: 6.8 * .95, robot: 8.6 * .82, projector: 9.6 * .82 };
Object.entries(WIDE).forEach(([k, w]) => { const x = +Math.min(2.4, Math.max(0, 9.2 - w * .56)).toFixed(3); if (x < 2.4) VIEWS[2].at[k] = [27, x, 1]; });

/* 躲猫猫：柱子站在网页的真位置上（play3d.js 的 seek，390×844），左边那根看得到右侧面，右边那根看得到左侧面 */
const GAP = 4.775, SIDES = ['l', 'r'].map((tag, i) => ({ tag, yaw: 0, only: ['column', 'tree'], at: { column: [23.436, (i * 2 - 1) * GAP, .871], tree: [23.436, (i * 2 - 1) * GAP, .704] } }));

/* 「问」：东西退到 43 格外，看不到顶面。照 play3d.js 的 askIt，390×844；最后一个数留给大一点的屏 */
const ASKS = [{ tag: 12, yaw: -.12, only: ['radio'], at: { radio: [43.4, 3.65, 1.174, 38] } }];
function writePapers(sets) {
  Object.entries(sets).forEach(([set, all]) => { const dir = path.join(OUT, set); fs.mkdirSync(dir, { recursive: true }); all.forEach(q => { if (q.cut) throw new Error(q.id + ' 被切边'); const b = Buffer.from(q.data, 'base64'); fs.writeFileSync(path.join(dir, `c-${q.id}@600.webp`), b); console.log(`${set}/c-${q.id}@600.webp ${q.w}×${q.h} ${b.length}`); }); });
}

/* 三套角度的图和 parts.js 里的位置。不带 @ 的旧图一张也不动；会动的层同名，表里不再重复写名字 */
function writeViews(sets) {
  const n3 = v => +v.toFixed(3), T = { 30: {}, 15: {}, 0: {}, 12: {}, l: {}, r: {} }, js = v => JSON.stringify(v).replace(/"(\w+)":/g, '$1:').replace(/"/g, "'").replace(/([[,:]-?)0\./g, '$1.'), sum = {}; let bad = 0;
  Object.entries(sets).forEach(([set, all]) => {
    const dir = path.join(OUT, set); fs.mkdirSync(dir, { recursive: true }); let n = 0; sum[set] = 0;
    all.forEach(q => {
      if (q.miss || q.cut || q.layers.some(l => l.cut)) { console.error(`${set} ${q.id}@${q.tag} 没拍到或被切边`); bad = 1; } if (q.miss) return;
      const put = (f, pic) => { const b = Buffer.from(pic, 'base64'); fs.writeFileSync(path.join(dir, `${f}@${q.tag}.webp`), b); sum[set] += b.length; n++; }; put('o-' + q.id, q.data); q.layers.forEach(l => l.pic && put(`o-${q.id}-${l.name}`, l.pic.data));
      if (set !== 'paper') return; const u = q.u.map(n3), l = q.layers.map(l => [l.x, l.y, l.w, l.px, l.py].map(n3)); T[q.tag][q.id] = q.tag === 30 ? { u, l: l.map((v, i) => [q.layers[i].name, ...v]) } : [u, ...l];
    }); console.log(`${set} @ ${n} 张 ${(sum[set] / 1024).toFixed(0)} KB`);
  });
  if (Object.keys(T[12]).length) { const line = 'const ASK = ' + js(T[12]) + ', ASK_AT = ' + js(ASKS[0].at) + ';'; fs.writeFileSync(PARTS, fs.readFileSync(PARTS, 'utf8').replace(/(?:\/\* 「问」.*\n)?const ASK .*\n|(?=module\.exports)/, `/* 「问」里离得远的那一套（@12），写法同 TURNED；没单拍的借 15 那套 */\n${line}\n`).replace(/module\.exports.*/, EXPORTS)); if (bad) process.exitCode = 1; return; }
  if (Object.keys(T.l).length) { const line = 'const SIDE = ' + js({ l: T.l, r: T.r }) + ';'; fs.writeFileSync(PARTS, fs.readFileSync(PARTS, 'utf8').replace(/(?:\/\* 躲猫猫.*\n)?const SIDE.*\n|(?=module\.exports)/, `/* 躲猫猫左右两根，写法同 TURNED */\n${line}\n`).replace(/module\.exports.*/, EXPORTS)); if (bad) process.exitCode = 1; return; }
  const old = fs.readFileSync(PARTS, 'utf8'), tail = old.slice(old.indexOf('const RATIO')), one = t => `{\n${Object.keys(t).map(k => `  ${k}: ${js(t[k])}`).join(',\n')}\n}`;
  fs.writeFileSync(PARTS, `/* 由 tools/run-assets/pet-props/export.js 写出，不手改。u：图宽、图高、中心偏右多少、底边离地多少（原型里的长度）；
   l：会动的层，按先后叠：[名字, 转轴在整图里的 x, y, 这一层占整图多宽, 转轴在这一层里的 px, py]。RATIO：小东西的宽高比
   图是照网页的镜头拍的。PARTS 是路上和到站那一套（斜 .3）；TURNED 是小游戏里的两套（0 正对着、15 斜 .15），写成 [u, 每层的数]，层名同 PARTS。AT：拍的时候 [离镜头, 偏右, 缩放] */
const PARTS = ${one(T[30])};
const TURNED = {\n0: ${one(T[0])},\n15: ${one(T[15])}\n};
const AT = ${js(Object.fromEntries(VIEWS.map(v => [v.tag, v.at])))};
${tail.replace(/module\.exports.*/, EXPORTS)}`);
  if (bad) process.exitCode = 1;
}

const has = k => process.argv.includes(k), EXPORTS = 'module.exports = { PARTS, TURNED, SIDE, ASK, ASK_AT, AT, RATIO, HELD };';
async function run() {
  const { chromium } = require('playwright'), srv = http.createServer((q, r) => {
    const f = path.join(SITE, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html'));
    if (!f.startsWith(SITE + path.sep) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'content-type': TYPE[path.extname(f)] || 'application/octet-stream' }); if (has('--paper') && f.endsWith('props.js')) return r.end(fs.readFileSync(f, 'utf8').replace("c.width = W; c.height = H; const x = c.getContext('2d')", "c.width = W * 3; c.height = H * 3; const x = c.getContext('2d'); x.scale(3, 3); const").replace('x.scale(3, 3); const, ', 'x.scale(3, 3); const ')); fs.createReadStream(f).pipe(r);
  });
  await new Promise(ok => srv.listen(0, '127.0.0.1', ok));
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
  try {
    const sets = {}; const old = has('--old'), paper = has('--paper'), want = old ? SETS : SETS.slice(0, 3); await Promise.all(want.map(async set => { const p = await b.newPage(); p.on('pageerror', e => console.error('网页报错 ' + e.message)); await p.goto(`http://127.0.0.1:${srv.address().port}/`); await p.waitForFunction(() => typeof PROPS !== 'undefined' && typeof LEGS !== 'undefined'); await p.evaluate(() => document.fonts.ready); sets[set] = await p.evaluate(shoot, old ? set : paper ? { set, paper: 600 } : { set, shots: has('--side') ? SIDES : has('--ask') ? ASKS : VIEWS }); await p.close(); }));
    (old ? write : paper ? writePapers : writeViews)(Object.fromEntries(want.map(k => [k, sets[k]])));
  } finally { await b.close(); srv.close(); }
}
const SETS = ['paper', 'snow', 'night', 'pic'];
if (require.main === module) run().catch(e => { console.error(e); process.exit(1); });
module.exports = { shoot, write, writeViews, SETS, VIEWS };
