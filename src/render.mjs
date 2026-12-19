import { meterAt, isBuffer, reference } from "./ph.mjs";
import { scaleLevel } from "./meter.mjs";
import * as T from "three";
import {
  rooms,
  byId,
  slots,
  surfaces,
  objects,
  proximity,
  roomAt,
} from "./plan.mjs";
import { color, total } from "./model.mjs";
const pi = Math.PI,
  white = 0xf2f6f5,
  steel = 0x839397,
  graph = 0x1a3445,
  teal = 0x007b80,
  blue = 0x3278be,
  oak = 0xbc8456,
  black = 0x162936,
  grey = 0xc5d1d2,
  amber = 0x88421e,
  lime = 0x42dab8,
  coral = 0xe26336,
  sea = 0x9bdfeb;
const vec = (x, y, z) => new T.Vector3(x, y, z);
const waterColors = {
  clear: 0x94eaff,
  uncertain: 0xb48081,
  red: 0xc51657,
  purple: 0x803fce,
  blue: 0x1269ed,
  empty: 0xffffff,
};
export function createScene(canvas, state) {
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: "high-performance",
    preserveDrawingBuffer: false,
  });
  renderer.outputColorSpace = T.SRGBColorSpace;
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(64, 1, 0.022, 165);
  camera.rotation.order = "YXZ";
  scene.add(camera);
  const hemi = new T.HemisphereLight(0xf3faff, 0xe0e8eb, 2.05);
  const sun = new T.DirectionalLight(0xfff0d9, 1.78);
  sun.position.set(32, 42, 24);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, {
    left: -44,
    right: 44,
    bottom: -43,
    top: 43,
    near: 1,
    far: 115,
  });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.00045;
  sun.shadow.normalBias = 0.025;
  sun.shadow.radius = 2.5;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  scene.add(hemi, sun);
  scene.fog = new T.Fog(0xd0e7ef, 44, 115);
  const sky = new T.Mesh(
    new T.SphereGeometry(134, 40, 24),
    new T.ShaderMaterial({
      uniforms: { night: { value: 0 } },
      side: T.BackSide,
      depthWrite: false,
      vertexShader:
        "varying vec3 v; void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
      fragmentShader: `varying vec3 v;uniform float night;
  float hash(vec2 p){return fract(sin(dot(p,vec2(47.3,93.4)))*43758.5453);}
  float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
  void main(){vec3 d=normalize(v);float y=max(0.,d.y);
   vec3 c=mix(vec3(.81,.92,.98),vec3(.13,.49,.79),pow(y,.53));
   vec2 p=d.xz/(.03+y)*2.2;
   float f=noise(p)*.57+noise(p*2.4)*.25+noise(p*5.1)*.12+noise(p*11.)*.06;
   c=mix(c,vec3(1.),smoothstep(.52,.72,f)*smoothstep(0.,.17,y)*.84);
   float l=dot(d,normalize(vec3(32.,42.,24.)));c+=vec3(1.,.96,.8)*(smoothstep(.9994,.9997,l)+.23*pow(max(0.,l),32.));
   vec3 n=mix(vec3(.10,.20,.32),vec3(.013,.032,.091),sqrt(y));
   vec2 s=d.xz/(y+.3)*190.;
   n+=smoothstep(.996,1.,hash(floor(s)))*(1.-smoothstep(.01,.33,length(fract(s)-.5)))*smoothstep(.03,.2,y);
   float m=dot(d,normalize(vec3(-.55,.43,-1.)));float q=dot(d,normalize(vec3(-.528,.441,-1.)));
   n+=.15*pow(max(m,0.),150.)+smoothstep(.9991,.9992,m)*(1.-smoothstep(.9991,.9992,q));
   gl_FragColor=vec4(mix(c,n,night),1.);
  }`,
    }),
  );
  sky.renderOrder = 9;
  scene.add(sky);
  let seed = 985321;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const walls = [],
    targets = [],
    slides = [],
    picks = {},
    materials = new Map(),
    textures = new Map(),
    geo = new Map(),
    fixed = new T.Group();
  let root = fixed;
  function texture(id, w, h, draw) {
    if (textures.has(id)) return textures.get(id);
    const el = document.createElement("canvas");
    el.width = w;
    el.height = h;
    const ctx = el.getContext("2d");
    draw(ctx, w, h);
    const tex = new T.CanvasTexture(el);
    tex.colorSpace = T.SRGBColorSpace;
    tex.anisotropy = 4;
    textures.set(id, tex);
    return tex;
  }
  const soft = texture("soft", 128, 128, (c, w, h) => {
    let g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, "rgba(18,37,39,.63)");
    g.addColorStop(0.55, "rgba(18,37,39,.34)");
    g.addColorStop(1, "rgba(20,34,37,0)");
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
  });
  function mat(c, alpha = 1, lit = true) {
    if (c?.isMaterial) return c;
    const key = [c, alpha, lit].join(".");
    if (!materials.has(key)) {
      const m = new (lit ? T.MeshLambertMaterial : T.MeshBasicMaterial)({
        color: c,
        transparent: alpha !== 1,
        opacity: alpha,
        depthWrite: alpha === 1,
      });
      materials.set(key, m);
    }
    return materials.get(key);
  }
  const glass = mat(0x88c9dd, 0.21),
    edge = mat(0xd2f1f4, 0.64),
    light = mat(0xfaffff, 1, false),
    screen = mat(0x182f41, 1, false);
  const cached = (k, f) => {
    if (!geo.has(k)) geo.set(k, f());
    return geo.get(k);
  };
  function entity(geom, x, y, z, w, h, d, c, ry = 0) {
    const m = new T.Mesh(geom, mat(c));
    m.position.set(x, y, z);
    m.scale.set(w, h, d);
    m.rotation.y = ry;
    m.castShadow = !m.material.transparent;
    m.receiveShadow = true;
    root.add(m);
    return m;
  }
  const box = (x, y, z, w, h, d, c, ry = 0) =>
    entity(
      cached("b", () => new T.BoxGeometry()),
      x,
      y,
      z,
      w,
      h,
      d,
      c,
      ry,
    );
  const ball = (x, y, z, w, h, d, c) =>
    entity(
      cached("s", () => new T.SphereGeometry(0.5, 10, 7)),
      x,
      y,
      z,
      w,
      h,
      d,
      c,
    );
  function cyl(x, y, z, r, h, c, rt = r, n = 16) {
    const k = "c" + (rt / r).toFixed(4) + "-" + n;
    return entity(
      cached(k, () => new T.CylinderGeometry(rt / r, 1, 1, n)),
      x,
      y,
      z,
      r,
      h,
      r,
      c,
    );
  }
  function line(a, b, r, c) {
    let v = vec(...a),
      u = vec(...b),
      m = v.clone().lerp(u, 0.5),
      o = cyl(m.x, m.y, m.z, r, v.distanceTo(u), c, r, 8);
    o.quaternion.setFromUnitVectors(vec(0, 1, 0), u.sub(v).normalize());
    return o;
  }
  function ring(x, y, z, r, t, c) {
    let m = entity(
      cached("r" + t / r, () => new T.TorusGeometry(1, t / r, 6, 24)),
      x,
      y,
      z,
      r,
      r,
      r,
      c,
    );
    m.rotation.x = pi / 2;
    return m;
  }
  function decal(tex, x, y, z, w, h, ry = 0, floor = false, alpha = false) {
    const k = "tex" + tex.id + alpha;
    if (!materials.has(k))
      materials.set(
        k,
        new T.MeshBasicMaterial({
          map: tex,
          transparent: alpha,
          depthWrite: !alpha,
          polygonOffset: true,
          polygonOffsetFactor: -1,
        }),
      );
    let o = entity(
      cached("p", () => new T.PlaneGeometry()),
      x,
      y,
      z,
      w,
      h,
      1,
      materials.get(k),
      ry,
    );
    o.castShadow = false;
    if (floor) o.rotation.x = -pi / 2;
    return o;
  }
  const radiance = texture("radiance", 128, 128, (c) => {
    let g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, "#fffdeca8");
    g.addColorStop(1, "#ffffff00");
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
  });
  const shade = (x, z, w, d, y = 0.012) =>
    decal(soft, x, y, z, w, d, 0, true, true);
  function sign(
    x,
    y,
    z,
    w,
    h,
    title,
    sub = "",
    bg = "#133143",
    fg = "#ffffff",
    ry = 0,
  ) {
    let W = Math.min(1536, Math.max(256, Math.round((180 * w) / h)));
    const tex = texture(
      [title, sub, bg, fg, W].join("|"),
      W,
      180,
      (c, a, b) => {
        if (bg) ((c.fillStyle = bg), c.fillRect(0, 0, a, b));
        c.textAlign = "center";
        c.textBaseline = "middle";
        c.fillStyle = fg;
        c.font = "bold " + (sub ? 84 : 106) + "px Arial, sans-serif";
        c.fillText(title, a / 2, sub ? 66 : 96, a * 0.91);
        if (sub) {
          c.font = "bold 41px Arial, sans-serif";
          c.fillStyle = bg ? "#91e5d8" : fg;
          c.fillText(sub, a / 2, 139, a * 0.91);
        }
      },
    );
    return decal(tex, x, y, z, w, h, ry, false, !bg);
  }
  const block = (x, z, w, d, partition = false, door = "") =>
    walls.push({ x, z, w, d, partition, door });
  function target(id, type, x, y, z, rad = 0.55, more = {}) {
    const t = { id, type, x, y, z, rad, ...more };
    targets.push(t);
    return t;
  }
  function group(x, y, z, run, ry = 0, dynamic = false) {
    const old = root,
      g = new T.Group();
    g.position.set(x, y, z);
    g.rotation.y = ry;
    (dynamic ? scene : old).add(g);
    root = g;
    run();
    root = old;
    return g;
  }
  // Bake static geometry into spatial buckets with shared per-vertex colours.
  // Opaque, transparent, emissive and mapped faces retain separate materials.
  const painted = new T.MeshLambertMaterial({ vertexColors: true });
  function bake(source = fixed, dest = scene) {
    source.updateMatrixWorld(true);
    const batches = new Map(),
      u = new T.Vector3(),
      n = new T.Vector3(),
      nm = new T.Matrix3();
    source.traverse((o) => {
      if (!o.isMesh) return;
      const m = o.material,
        g = o.geometry,
        a = g.attributes;
      const paint = m.isMeshLambertMaterial && !m.transparent && !m.map;
      const p = u.setFromMatrixPosition(o.matrixWorld);
      const key =
        paint && dest !== scene
          ? "c"
          : paint
            ? "c" + Math.floor(p.x / 12) + "/" + Math.floor(p.z / 12)
            : "m" + m.id;
      if (!batches.has(key))
        batches.set(key, {
          m: paint ? painted : m,
          pos: [],
          nor: [],
          rgb: [],
          uv: [],
          index: [],
          cast: false,
        });
      const b = batches.get(key),
        base = b.pos.length / 3;
      b.cast ||= o.castShadow;
      nm.getNormalMatrix(o.matrixWorld);
      for (let i = 0; i < a.position.count; i++) {
        u.fromBufferAttribute(a.position, i).applyMatrix4(o.matrixWorld);
        b.pos.push(u.x, u.y, u.z);
        n.fromBufferAttribute(a.normal, i).applyNormalMatrix(nm);
        b.nor.push(n.x, n.y, n.z);
        if (paint) {
          const indoors =
            (Math.abs(u.x) < 25.05 ||
              (u.x >= 25 && u.x <= 35.05 && u.z <= -10.95)) &&
            Math.abs(u.z) < 20.05 &&
            u.y < 3.72;
          const ao = indoors
            ? (0.79 + Math.min(1, u.y / 1.6) * 0.24) *
              (n.y > 0.65
                ? 1.24
                : n.y < -0.65
                  ? 1.14
                  : 0.9 + 0.1 * n.x + 0.054 * n.z)
            : u.y < 0.03 && n.y < 0.7
              ? 0.73
              : 1;
          b.rgb.push(m.color.r * ao, m.color.g * ao, m.color.b * ao);
        }
        if (m.map) b.uv.push(a.uv.getX(i), a.uv.getY(i));
      }
      if (g.index) for (const i of g.index.array) b.index.push(base + i);
      else for (let i = 0; i < a.position.count; i++) b.index.push(base + i);
    });
    for (const b of batches.values()) {
      let g = new T.BufferGeometry();
      for (const [k, v, s] of [
        ["position", b.pos, 3],
        ["normal", b.nor, 3],
        ["color", b.rgb, 3],
        ["uv", b.uv, 2],
      ])
        if (v.length) g.setAttribute(k, new T.Float32BufferAttribute(v, s));
      g.setIndex(b.index);
      const o = new T.Mesh(g, b.m);
      o.castShadow = b.cast && dest === scene;
      o.receiveShadow = true;
      dest.add(o);
    }
    source.clear();
  }
  const floorTex = texture("tiles", 512, 512, (c, w, h) => {
    c.fillStyle = "#d5e1e1";
    c.fillRect(0, 0, w, h);
    c.fillStyle = "#a3b3b7";
    c.fillRect(0, 0, w, 2);
    c.fillRect(0, 0, 2, h);
    for (let j = 0; j < 6500; j++) {
      c.fillStyle = rnd() > 0.5 ? "#9db3b620" : "#ffffff40";
      c.fillRect(rnd() * w, rnd() * h, rnd() * 4, rnd() * 4);
    }
  });
  floorTex.wrapS = floorTex.wrapT = T.RepeatWrapping;
  floorTex.repeat.set(50, 40);
  const fm = new T.MeshLambertMaterial({ map: floorTex });
  let fl = entity(new T.PlaneGeometry(50, 40), 0, 0, 0, 1, 1, 1, fm);
  fl.rotation.x = -pi / 2;
  fl.castShadow = false;
  box(0, 3.82, 0, 50.6, 0.34, 40.6, 0xe4eaed);
  box(0, 4.1, 0, 51, 0.23, 41, graph);
  const annexTiles = floorTex.clone();
  annexTiles.repeat.set(10, 9);
  const annex = entity(
    new T.PlaneGeometry(10, 9),
    30,
    0,
    -15.5,
    1,
    1,
    1,
    new T.MeshLambertMaterial({ map: annexTiles }),
  );
  annex.rotation.x = -pi / 2;
  annex.castShadow = false;
  box(30.3, 3.82, -15.5, 10, 0.34, 9.6, 0xe4eaed);
  box(30.5, 4.1, -15.5, 10, 0.23, 10, graph);
  for (let i = 26; i < 35; i += 2)
    box(i, 3.646, -15.5, 0.013, 0.012, 9, 0xbac9cd);
  for (let i = -19; i < -11; i += 2)
    box(30, 3.644, i, 10, 0.01, 0.013, 0xbac9cd);
  for (let x = -23; x < 35; x += 4)
    for (let z = -18; z < (x >= 25 ? -11 : 20); z += 4) {
      box(x, 3.624, z, 1.7, 0.05, 0.55, steel);
      box(x, 3.591, z, 1.58, 0.023, 0.47, light);
      decal(radiance, x, 0.008, z, 5.8, 3.32, 0, true, true);
      decal(radiance, x, 3.62, z, 3.5, 2.12, 0, true, true).rotation.x = pi / 2;
      if (x % 3 === 0) {
        box(x + 1.54, 3.62, z, 0.46, 0.04, 0.5, grey);
        for (let i = 0; i < 5; i++)
          box(x + 1.54, 3.591, z - 0.16 + i * 0.08, 0.38, 0.02, 0.025, steel);
      }
    }
  for (let i = -24; i < 25; i += 2)
    box(i, 3.646, 0, 0.013, 0.012, 40, 0xbac9cd);
  for (let i = -19; i < 20; i += 2) box(0, 3.644, i, 50, 0.01, 0.013, 0xbac9cd);
  const ci = 0x168789;
  for (let z of [7, -9])
    for (let v of [-1.64, 1.64]) box(0, 0.006, z + v, 49.9, 0.01, 0.086, ci);
  for (let x of [-2.06, 2.06]) box(x, 0.007, -1, 0.086, 0.012, 37.8, ci);
  function panel(x, z, w, vertical = false, win = false, out = false) {
    if (w <= 0.01) return;
    const b = (y, h, d, c, off = 0) =>
      box(x, y, z, vertical ? d : w, h, vertical ? w : d, c);
    block(x, z, vertical ? 0.17 : w, vertical ? w : 0.17, true);
    if (win && w > 1.05) {
      b(0.5, 1, 0.17, white);
      b(3.31, 0.68, 0.17, white);
      b(2, 2, 0.045, glass);
      for (let y of [1, 2.97]) b(y, 0.073, 0.21, graph);
      b(1.11, 0.095, 0.058, teal);
      let count = Math.ceil(w / 1.58);
      for (let i = 0; i <= count; i++) {
        const off = -w / 2 + (i * w) / count;
        box(
          x + (vertical ? 0 : off),
          2,
          z + (vertical ? off : 0),
          vertical ? 0.12 : 0.055,
          1.97,
          vertical ? 0.055 : 0.12,
          graph,
        );
      }
      if (out) b(2.78, 0.035, 0.44, steel);
    } else {
      b(1.825, 3.65, 0.17, white);
      b(1.04, 0.092, 0.19, 0x559599);
      b(1.14, 0.018, 0.19, grey);
    }
    shade(x, z, vertical ? 1.16 : w * 1.54, vertical ? w * 1.54 : 1.16, 0.013);
    b(0.085, 0.17, 0.193, 0x59747e);
    if (out) b(3.56, 0.19, 0.35, teal);
  }
  function entry(x, z, id, v = false, width = 1.78, angle = 0) {
    const info = byId[id.split("-")[0]],
      w = width,
      code = "D-" + id;
    const main = id === "ADM";
    block(x, z, v ? 0.2 : w, v ? w : 0.2, true, code);
    group(
      x,
      0,
      z,
      () => {
        box(0, 3.12, 0, w, 1.06, 0.19, white);
        for (let d of [-1, 1]) {
          box(d * (w / 2 - 0.033), 1.3, 0, 0.087, 2.62, 0.23, graph);
          box(d * (w / 2 + 0.14), 1.34, d * 0.114, 0.15, 0.27, 0.077, graph);
          box(d * (w / 2 + 0.14), 1.39, d * 0.155, 0.09, 0.055, 0.012, lime);
        }
        box(0, 2.57, 0, w, 0.15, 0.26, graph);
        for (let side of [1, -1])
          sign(
            0,
            2.976,
            side * 0.113,
            Math.min(w + 0.2, 2.5),
            0.52,
            main
              ? "VIRTULAB  /  01"
              : info
                ? id + "   /   " + info.name[0]
                : id === "N"
                  ? "SERVICE"
                  : "EXIT   ↗",
            info ? info.name[1] : "SORTIE",
            info ? "#113b49" : "#067348",
            "#ffffff",
            side === 1 ? 0 : pi,
          );
      },
      v ? -pi / 2 : 0,
    );
    for (const side of [-1, 1]) {
      const g = group(
        x,
        0,
        z,
        () => {
          const a = (side * w) / 4;
          box(a, 1.27, 0, w / 2 - 0.055, 2.45, 0.038, mat(0x78bacc, 0.29));
          for (let k of [side * 0.042, side * (w / 2 - 0.068)])
            box(k, 1.25, 0, 0.053, 2.5, 0.075, graph);
          for (let y of [0.092, 2.47, 1.1])
            box(a, y, 0, w / 2, 0.096, 0.071, y === 1.1 ? teal : graph);
          for (let y of [1.22, 1.28]) box(a, y, 0, w / 2, 0.027, 0.045, white);
          for (let d of [-1, 1])
            box(side * 0.124, 1.21, d * 0.072, 0.035, 0.52, 0.038, white);
        },
        v ? -pi / 2 : 0,
        true,
      );
      slides.push({
        id: code,
        g,
        k: v ? "z" : "x",
        base: v ? z : x,
        travel: side * (w / 2 - 0.02),
      });
    }
    target(code, "door", x, 1.35, z, w * 0.54, {
      room: id,
    });
  }
  function span(axis, a, b, doors = [], v = false, win = false, out = false) {
    let at = a;
    const part = (p, q) => {
      let c = (p + q) / 2;
      panel(v ? axis : c, v ? c : axis, q - p, v, win, out);
    };
    for (const [p, id, w = 1.78] of doors) {
      part(at, p - w / 2);
      entry(v ? axis : p, v ? p : axis, id, v, w);
      at = p + w / 2;
    }
    part(at, b);
  }
  span(20, -25, 25, [[0, "ADM", 3.3]], false, true, true);
  span(-20, -25, 35, [[0, "N", 2.4]], false, true, true);
  for (const x of [-25, 25])
    span(
      x,
      x > 0 ? -11 : -20,
      20,
      [[7, x < 0 ? "W" : "E", 2.4]],
      true,
      true,
      true,
    );
  span(35, -20, -11, [], true, true, true);
  span(-11, 25, 35, [], false, true, true);
  for (const x of [-15, 15]) span(x, 9, 20, [], true);
  for (const x of [-6, 6])
    span(x, 9, 20, [[14.5, x < 0 ? "STO" : "SMP", 2.2]], true, true);
  for (const side of [-1, 1]) {
    const [a, b, c] = side < 0 ? [-25, -14, -2.5] : [2.5, 14, 25];
    const [l, h] = side < 0 ? [-25, -6] : [6, 25];
    span(
      9,
      l,
      h,
      side < 0
        ? [
            [-20, "TRN"],
            [-10.5, "STO-N"],
          ]
        : [
            [10.5, "SMP-N"],
            [20, "QMS"],
          ],
      false,
      true,
    );
    span(
      5,
      a,
      c,
      side < 0
        ? [
            [-19.5, "WSH"],
            [-8.25, "PRE"],
          ]
        : [
            [8.25, "CHM", 2.28],
            [19.5, "PHY"],
          ],
      false,
      true,
    );
    span(
      -7,
      a,
      c,
      side < 0
        ? [[-19.5, "MET"]]
        : [
            [8.25, "CHM-N"],
            [19.5, "INS"],
          ],
      false,
      true,
    );
    span(side * 2.5, -7, 5, [[0, side < 0 ? "PRE-W" : "CHM-W"]], true, true);
    span(side * 14, -7, 5, [], true);
    span(-1, side < 0 ? a : b, side < 0 ? b : c);
    let rear = rooms.filter((r) => r.z1 === -20 && r.x * side > 0);
    span(
      -11,
      a,
      c,
      rear.map((r) => [r.doorX, r.id]),
    );
    for (const r of rear)
      if (r.x1 !== -25 && r.x1 !== 2.5) span(r.x1, -20, -11, [], true);
    span(2.5 * side, -20, -11, [], true);
  }

  // Exterior. Long fins shade the facade, with a raised entrance portal.
  box(0, -0.15, 0, 280, 0.24, 280, 0x7ca56d);
  box(32.5, -0.047, -15.5, 10, 0.072, 14, 0xb5bfc0);
  box(0, -0.047, 0, 55, 0.072, 45, 0xb5bfc0);
  box(0, -0.04, 29, 12, 0.073, 15, 0xcbd2cf);
  for (let i = -5; i <= 5; i++) box(i, 0.001, 29, 0.015, 0.004, 14, 0x9faead);
  for (let j = 22; j < 37; j++) box(0, 0.001, j, 12, 0.004, 0.013, 0x9faead);
  for (let x of [-4, 4]) box(x, 0.004, 29, 0.16, 0.008, 13, 0x74999e);
  box(0, -0.038, 37, 120, 0.068, 7, 0x485560);
  box(-33, -0.038, 0, 6, 0.068, 95, 0x485560);
  box(0, -0.038, -27, 103, 0.068, 6, 0x637179);
  for (let j = -45; j < 46; j += 4) box(j, 0.01, 37, 2, 0.025, 0.12, white);
  for (let j = 0; j < 7; j++)
    box(0, 0.01, 34.5 + 0.8 * j, 4, 0.021, 0.39, white);
  for (const dir of [-1, 1]) {
    let x = dir * 16;
    box(x, -0.035, 31.2, 19, 0.06, 5.7, 0x64717a);
    for (let i = 0; i < 8; i++)
      box(dir * (6.7 + i * 2.66), 0.009, 31.2, 0.09, 0.018, 5.6, white);
    box(dir * 3.55, 2.58, 21.33, 0.48, 5.16, 2.9, 0xe8e4de);
    block(dir * 3.55, 21.33, 0.5, 2.9);
    for (let i = 0; i < 7; i++)
      box(dir * (3.36 + i * 0.065), 2.15, 22.81, 0.044, 4.3, 0.06, oak);
    for (let i = 0; i < 8; i++) {
      let x = dir * (4.6 + i * 2.9);
      box(x, 2.13, 20.3, 0.16, 3.65, 0.65, 0xf4eee4);
      block(x, 20.3, 0.16, 0.65);
    }
    for (let i = 0; i < 14; i++)
      box(dir * (7 + i * 0.18), 2.06, 20.62, 0.073, 3.8, 0.32, oak, -0.32);
    box(dir * 15, 3.66, 20.63, 22, 0.22, 1.56, white);
  }
  box(0, 4.6, 21.32, 7.64, 1.23, 3.02, graph);
  box(0, 3.973, 21.32, 7.69, 0.069, 3.1, teal);
  box(0, 3.906, 21.3, 6.5, 0.048, 2.87, oak);
  for (let i = -2; i <= 2; i++)
    box(i * 1.32, 3.877, 21.37, 0.11, 0.024, 2.2, light);
  sign(
    0.37,
    4.61,
    22.844,
    5.19,
    1.11,
    "V I R T U L A B    3 D",
    "VIRTUAL  ANALYTICAL  LABORATORY",
    "#162f42",
  );
  for (let i = 0; i < 3; i++)
    box(
      -2.82 + i * 0.2,
      4.54 + i * 0.063,
      22.87,
      0.126,
      0.4 + i * 0.13,
      0.08,
      i === 0 ? white : lime,
    ).rotation.z = -0.25;
  sign(0, 3.38, 20.158, 3.32, 0.43, "مخبر التحاليل الافتراضي", "", "#007c80");
  box(0, 0.014, 21.06, 3.65, 0.026, 1.55, graph);
  function plant(x, z, size = 1, palm = false, base = 0) {
    shade(x, z, 2.4 * size, 1.83 * size, base + 0.012);
    cyl(
      x,
      base + size * 0.27,
      z,
      0.286 * size,
      0.54 * size,
      0xdedacf,
      0.37 * size,
    );
    cyl(x, base + 0.55 * size, z, 0.345 * size, 0.024, 0x584c39);
    if (palm) {
      const Y = base + size * 2.68;
      line([x, base + 0.49 * size, z], [x, Y, z], 0.1 * size, 0x806146);
      for (let i = 0; i < 17; i++) {
        const a = i * 2.4,
          g = 0.66 + rnd() * 0.82,
          rise = 0.19 + rnd() * 0.8;
        let last = [x, Y, z];
        for (let k = 1; k <= 5; k++) {
          const f = k * 0.2,
            rad = g * size * f,
            y = Y + size * (Math.sin(f * pi) * 0.31 + rise * f - 0.65 * f * f);
          const pt = [x + Math.sin(a) * rad, y, z + Math.cos(a) * rad];
          const leaf = line(
            last,
            pt,
            Math.sin(f * 2.8) * 0.084 * size,
            [0x408052, 0x658e37, 0x28704c, 0x3f7047][i % 4],
          );
          leaf.scale.x *= 1.45;
          last = pt;
        }
      }
    } else
      for (let i = 0; i < 15; i++) {
        let a = i * 2.4,
          r = 0.09 + rnd() * 0.24;
        const leaf = ball(
          x + Math.sin(a) * r * size,
          base + size * (0.71 + rnd() * 0.32),
          z + Math.cos(a) * r * size,
          0.158 * size,
          (0.76 + rnd() * 0.47) * size,
          0.089 * size,
          [0x27694f, 0x559366, 0x357b52, 0x859d48][i % 4],
        );
        leaf.rotation.order = "YXZ";
        leaf.rotation.y = a;
        leaf.rotation.x = r * 2;
      }
    if (base === 0) block(x, z, 0.68 * size, 0.68 * size);
  }
  function tree(x, z, size) {
    shade(x, z, 6 * size, 4 * size);
    block(x, z, 0.5 * size, 0.5 * size);
    cyl(x, 1.36 * size, z, 0.21 * size, 2.72 * size, 0x775335, 0.12 * size);
    for (let j = 0; j < 14; j++) {
      const a = j * 2.4,
        t = rnd() * 1.22,
        h = (2.55 + rnd() * 1.5) * size;
      let u = x + Math.cos(a) * t * size,
        v = z + Math.sin(a) * t * size;
      if (j % 3 === 0)
        line([x, h * 0.48, z], [u, h, v], 0.068 * size, 0x775335);
      entity(
        cached("tree", () => new T.IcosahedronGeometry(0.5, 0)),
        u,
        h,
        v,
        (1.35 + rnd() * 0.85) * size,
        (1.56 + rnd() * 0.86) * size,
        1.9 * size,
        [0x467845, 0x63904e, 0x7d9d45, 0x527a33][j % 4],
      );
    }
  }
  for (const dir of [-1, 1]) {
    plant(dir * 2.67, 22.25, 1.2);
    plant(dir * 4.9, 25.63, 1.5, true);
    box(dir * 15.45, 0.22, 24.1, 17, 0.44, 2, 0xf3eee2);
    box(dir * 15.45, 0.45, 24.1, 16.82, 0.02, 1.83, 0x725d4b);
    block(dir * 15.45, 24.1, 17, 2);
    for (let k = 0; k < 26; k++)
      ball(
        dir * (7.61 + k * 0.61),
        0.65 + rnd() * 0.24,
        24 + rnd() * 0.47,
        1.31,
        0.85 + rnd() * 0.24,
        1.25,
        [0x659445, 0x51854a, 0x90b546][k % 3],
      );
    for (let i = 0; i < 3; i++) plant(dir * (9 + 5 * i), 24, 1.42, true, 0.45);
    for (let j = -4; j <= 4; j++)
      tree(dir > 0 && j <= -1 ? 40.5 : dir * 36, j * 7, 1.1 + rnd() * 0.44);
    for (let j = -4; j <= 4; j++)
      tree(j * 8, dir * (dir === 1 ? 44 : 34), 1.05 + rnd() * 0.56);
    for (let i = 0; i < 3; i++) {
      let x = dir * (8.03 + 5.32 * i),
        z = 31;
      block(x, z, 1.94, 4.25);
      shade(x, z, 3.6, 6.7);
      const paint = [0xdce2e1, 0x345774, 0xa5acaf][i];
      box(x, 0.58, z, 1.82, 0.58, 4.17, paint);
      box(x, 0.85, z, 1.78, 0.22, 3.96, paint);
      box(x, 1.18, z + 0.15, 1.64, 0.52, 2.52, 0x284558);
      box(x, 1.49, z + 0.27, 1.67, 0.13, 2.33, paint);
      for (let d of [-1, 1]) {
        box(x + d * 0.83, 1.2, z + 0.12, 0.082, 0.57, 0.12, paint);
        box(x + d * 0.61, 0.72, z - 2.12, 0.44, 0.18, 0.05, light);
        box(x + d * 0.61, 0.72, z + 2.12, 0.44, 0.18, 0.05, coral);
        for (let a of [-1, 1]) {
          cyl(
            x + d * 0.886,
            0.354,
            z + a * 1.4,
            0.356,
            0.18,
            black,
          ).rotation.z = pi / 2;
          cyl(x + d * 0.91, 0.354, z + a * 1.4, 0.215, 0.169, grey).rotation.z =
            pi / 2;
        }
      }
    }
    for (let i = 0; i < 3; i++) {
      const x = dir * (5.02 - i * 0.83);
      cyl(x, 0.39, 32, 0.085, 0.78, graph);
      cyl(x, 0.69, 32, 0.09, 0.074, light);
      block(x, 32, 0.18, 0.18);
    }
  }
  for (let i = 0; i < 35; i++) {
    let a = (i * pi) / 17.5;
    const m = cyl(
      Math.cos(a) * 81,
      -2,
      Math.sin(a) * 81,
      13 + rnd() * 17,
      11 + rnd() * 18,
      0xa7a591,
      3,
      7,
    );
    m.rotation.z = 0.1;
  }
  for (let i = 0; i < 5; i++) {
    const x = -19 + i * 3.1;
    box(x, 0.95, -22.1, 2.48, 1.9, 1.22, grey);
    block(x, -22.1, 2.48, 1.22);
    for (let k = 0; k < 10; k++)
      box(x, 0.51 + k * 0.114, -22.73, 2.18, 0.061, 0.075, graph);
  }
  box(30, 1.4, 24, 0.16, 2.8, 0.16, steel);
  sign(30, 2.4, 24.1, 2.45, 1.16, "↘   R   ↙", "RASSEMBLEMENT", "#137a59");
  block(30, 24, 0.2, 0.2);
  // Room fittings. Desks are 940 mm high. Negative facing reverses the local z axis.
  function counter(x, z, w, d = 1, face = 1, open = false) {
    shade(x, z, w * 1.43, d * 2.15);
    block(x, z, w, d);
    box(x, 0.905, z, w, 0.07, d, 0xedf3f2);
    box(x, 0.945, z - face * (d / 2 - 0.032), w, 0.036, 0.067, steel);
    box(x, 0.861, z, w - 0.03, 0.026, d - 0.022, graph);
    if (!open) {
      box(x, 0.48, z, w - 0.11, 0.74, d - 0.13, 0x90a6ae);
      box(x, 0.117, z, w - 0.2, 0.21, d - 0.22, graph);
      let n = Math.max(1, Math.round(w / 0.57));
      for (let i = 0; i < n; i++) {
        let X = x - w * 0.5 + ((i + 0.5) * w) / n;
        box(
          X,
          0.481,
          z + face * (d * 0.5 - 0.037),
          w / n - 0.019,
          0.693,
          0.034,
          i % 5 === 1 ? 0xaacbd0 : white,
        );
        box(X, 0.715, z + face * (d * 0.5 - 0.006), 0.234, 0.027, 0.035, steel);
      }
    } else
      for (let dx of [-1, 1])
        for (let dz of [-1, 1])
          box(
            x + dx * (w / 2 - 0.095),
            0.434,
            z + dz * (d / 2 - 0.086),
            0.071,
            0.876,
            0.072,
            steel,
          );
  }
  function computer(x, z, ry = 0, txt = "VIRTULAB", sub = "LIMS     /    01") {
    group(
      x,
      0.94,
      z,
      () => {
        box(0, 0.023, 0, 0.36, 0.042, 0.21, graph);
        box(0, 0.22, -0.057, 0.075, 0.44, 0.074, graph);
        box(0, 0.365, 0, 0.69, 0.435, 0.055, black);
        sign(0, 0.368, 0.031, 0.649, 0.387, txt, sub, "#0c445a");
        box(0, 0.019, 0.25, 0.491, 0.034, 0.162, graph);
        for (let k = 0; k < 4; k++)
          box(0, 0.038, 0.19 + k * 0.034, 0.434, 0.007, 0.018, steel);
        ball(0.334, 0.023, 0.254, 0.072, 0.051, 0.114, graph);
      },
      ry,
    );
  }
  function seat(x, z, rot = 0) {
    block(x, z, 0.54, 0.57);
    shade(x, z, 1.25, 1.2);
    group(
      x,
      0,
      z,
      () => {
        box(0, 0.495, 0, 0.55, 0.121, 0.51, teal);
        box(0, 0.794, 0.22, 0.546, 0.56, 0.087, graph).rotation.x = 0.085;
        cyl(0, 0.252, 0, 0.048, 0.481, steel);
        for (let k = 0; k < 5; k++) {
          let d = k * pi * 0.4;
          line(
            [0, 0.135, 0],
            [0.285 * Math.sin(d), 0.054, 0.285 * Math.cos(d)],
            0.024,
            steel,
          );
          ball(
            0.28 * Math.sin(d),
            0.051,
            0.28 * Math.cos(d),
            0.084,
            0.095,
            0.096,
            black,
          );
        }
      },
      rot,
    );
  }
  function rack(x, z, w = 1.8, ry = 0, kind = 0) {
    shade(x, z, w * 1.46, 1.48);
    block(x, z, w, 0.62);
    group(
      x,
      0,
      z,
      () => {
        for (let i of [-1, 1])
          for (let j of [-1, 1])
            box(
              i * (w / 2 - 0.033),
              1.16,
              0.268 * j,
              0.049,
              2.32,
              0.058,
              graph,
            );
        box(0, 1.14, -0.27, w, 2.2, 0.047, grey);
        for (let k = 0; k < 5; k++) {
          let y = 0.16 + k * 0.46;
          box(0, y, 0, w, 0.045, 0.56, grey);
          box(0, y, 0.285, w, 0.045, 0.023, teal);
          let n = Math.floor(w / 0.32);
          for (let j = 0; j < n; j++) {
            let xx = w * ((j + 0.5) / n - 0.5);
            if ((k + kind) % 3 === 0) {
              box(
                xx,
                y + 0.168,
                0.01,
                w / n - 0.034,
                0.28,
                0.354,
                [0x9cbabd, oak, 0xdacaad][(k + j) % 3],
              );
              box(xx, y + 0.163, 0.19, 0.168, 0.077, 0.01, white);
            } else
              bottle(
                xx,
                y + 0.023,
                0.027,
                j % 2 ? "reagent" : "blank",
                0.86 + rnd() * 0.48,
              );
          }
        }
        sign(
          0,
          2.177,
          0.282,
          w,
          0.27,
          ["VERRE   /   01", "RÉSERVE   /   02", "MATÉRIEL   /   03"][kind],
          "",
          "#216073",
        );
      },
      ry,
    );
  }
  function bottle(x, y, z, what = "blank", s = 1, lab = "") {
    const col =
      what === "reagent" || what === "amber"
        ? amber
        : what === "sample"
          ? 0xa4dfea
          : 0xb4c9d0;
    const r = 0.068 * s;
    cyl(x, y + 0.091 * s, z, r, 0.182 * s, col);
    cyl(x, y + 0.2 * s, z, r, 0.041 * s, col, r * 0.58);
    cyl(x, y + 0.234 * s, z, 0.039 * s, 0.034 * s, col);
    cyl(
      x,
      y + 0.258 * s,
      z,
      0.048 * s,
      0.032 * s,
      what === "sample" ? blue : what === "blank" ? teal : graph,
    );
    cyl(x, y + 0.097 * s, z, r + 0.001, 0.097 * s, white);
    cyl(
      x,
      y + 0.131 * s,
      z,
      r + 0.002,
      0.015 * s,
      what === "reagent" ? coral : teal,
    );
    if (lab)
      sign(
        x,
        y + 0.094 * s,
        z + r + 0.003,
        0.11 * s,
        0.055 * s,
        lab,
        "",
        "#eaf4f4",
        "#183c52",
      );
    shade(x, z, r * 3.25, r * 2.78, y + 0.002);
  }
  function beaker(x, y, z, s = 1, c = 0x55aacb) {
    cyl(x, y + 0.103 * s, z, 0.076 * s, 0.205 * s, glass, 0.081 * s);
    ring(x, y + 0.205 * s, z, 0.081 * s, 0.004 * s, edge);
    if (c) cyl(x, y + 0.052 * s, z, 0.072 * s, 0.098 * s, mat(c, 0.69));
    for (let k = 0; k < 7; k++)
      box(
        x,
        y + (0.04 + k * 0.02) * s,
        z + 0.079 * s,
        (k % 2 ? 0.029 : 0.05) * s,
        0.003,
        0.003,
        white,
      );
    shade(x, z, 0.26 * s, 0.21 * s, y + 0.001);
  }
  function erlen(x, y, z, s = 1) {
    cyl(x, y + 0.083 * s, z, 0.107 * s, 0.166 * s, glass, 0.037 * s, 28);
    cyl(x, y + 0.212 * s, z, 0.037 * s, 0.099 * s, glass, 0.037 * s, 24);
    ring(x, y + 0.261 * s, z, 0.037 * s, 0.004 * s, edge);
    ring(x, y + 0.004 * s, z, 0.106 * s, 0.003 * s, edge);
    for (let k = 0; k < 5; k++)
      box(
        x,
        y + (0.027 + k * 0.024) * s,
        z + (0.097 - k * 0.0102) * s,
        0.041 * s,
        0.003 * s,
        0.003 * s,
        white,
      );
    shade(x, z, 0.32 * s, 0.25 * s, y + 0.002);
  }
  function fridge(x, z, ry = 0) {
    block(x, z, 1.27, 0.91);
    shade(x, z, 1.98, 1.5);
    group(
      x,
      0,
      z,
      () => {
        box(0, 1.11, 0, 1.22, 2.22, 0.89, 0xd0dcdf);
        box(0, 1.16, 0.45, 1.15, 1.67, 0.044, graph);
        box(0, 1.16, 0.48, 1.043, 1.57, 0.044, 0xb4dce5);
        for (let k = 0; k < 4; k++) {
          box(0, 0.47 + k * 0.381, 0.51, 1.045, 0.028, 0.037, white);
          for (let j = 0; j < 4; j++)
            box(
              -0.36 + j * 0.23,
              0.6 + k * 0.38,
              0.508,
              0.181,
              0.21,
              0.032,
              k % 2 ? 0x87b7c1 : white,
            );
        }
        box(-0.481, 1.2, 0.57, 0.039, 0.65, 0.05, steel);
        sign(
          0,
          2.085,
          0.456,
          0.58,
          0.157,
          "COLD   /   04",
          "",
          "#193c4b",
          "#7af5dd",
        );
        for (let j = 0; j < 4; j++)
          box(0, 0.12 + j * 0.04, 0.453, 1, 0.022, 0.023, steel);
      },
      ry,
    );
  }
  function sink(x, z, face = 1) {
    counter(x, z, 1.7, 1, face);
    box(x, 0.948, z, 1.13, 0.026, 0.74, steel);
    box(x, 0.963, z, 0.996, 0.014, 0.585, graph);
    cyl(x, 0.98, z, 0.068, 0.008, steel);
    let a = z - face * 0.382;
    cyl(x, 1.212, a, 0.034, 0.554, steel);
    line([x, 1.48, a], [x, 1.48, z], 0.029, steel);
    cyl(x, 1.42, z, 0.028, 0.14, steel);
    for (let i of [-1, 1])
      cyl(x + i * 0.178, 0.998, a, 0.043, 0.113, i === 1 ? blue : coral);
  }
  function instrument(x, z, what = 0, ry = 0) {
    group(
      x,
      0.94,
      z,
      () => {
        shade(0, 0, 1.03, 0.95, 0.005);
        box(0, 0.081, 0, 0.61, 0.161, 0.48, 0xacc1c8);
        box(0, 0.147, 0, 0.625, 0.065, 0.493, white);
        box(0, 0.091, 0.247, 0.524, 0.097, 0.02, graph);
        sign(
          -0.069,
          0.09,
          0.262,
          0.255,
          0.068,
          what ? "0.0000 g" : "pH     7.02",
          "",
          "#153544",
          "#76f2d2",
        );
        for (let j = 0; j < 3; j++)
          box(
            0.112 + j * 0.049,
            0.086,
            0.26,
            0.031,
            0.038,
            0.021,
            j ? white : teal,
          );
        if (what) {
          box(0, 0.404, -0.191, 0.518, 0.444, 0.034, grey);
          box(0, 0.623, 0, 0.526, 0.033, 0.43, white);
          for (let k of [-1, 1]) {
            box(k * 0.245, 0.4, 0, 0.015, 0.44, 0.41, glass);
            box(k * 0.245, 0.403, 0.2, 0.019, 0.44, 0.019, steel);
          }
          cyl(0, 0.205, 0, 0.168, 0.043, steel);
          box(0, 0.404, 0.2, 0.48, 0.4, 0.018, glass);
        } else {
          cyl(-0.208, 0.452, -0.133, 0.012, 0.63, steel);
          box(-0.076, 0.712, -0.127, 0.315, 0.04, 0.056, teal);
          cyl(0.074, 0.524, -0.12, 0.023, 0.42, white);
          beaker(0.077, 0.182, -0.123, 1.28);
        }
      },
      ry,
    );
  }
  function hood(x, z, rot = 0) {
    counter(x, z, 2.42, 1.24, rot ? -1 : 1);
    group(
      x,
      0.94,
      z,
      () => {
        box(0, 0.91, -0.53, 2.31, 1.83, 0.126, grey);
        box(0, 1.69, 0, 2.42, 0.384, 1.22, white);
        box(0, 1.46, 0, 2.1, 0.043, 0.943, light);
        for (let j of [-1, 1]) {
          box(j * 1.124, 0.81, 0, 0.15, 1.62, 1.2, white);
          box(j * 1.121, 0.67, 0.606, 0.108, 0.88, 0.034, teal);
          for (let k = 0; k < 3; k++)
            box(
              j * 1.12,
              0.412 + 0.159 * k,
              0.64,
              0.06,
              0.067,
              0.038,
              k === 2 ? coral : lime,
            );
        }
        box(0, 1.016, 0.56, 2.1, 0.87, 0.038, glass);
        box(0, 0.581, 0.56, 2.136, 0.061, 0.061, graph);
        sign(0, 1.686, 0.62, 1.65, 0.269, "SORBONNE   /   H-01", "", "#174358");
        for (let i = 0; i < 3; i++)
          cyl(-0.65 + i * 0.65, 2.23, 0, 0.218, 0.785, steel);
        for (let j = -2; j <= 2; j++)
          bottle(j * 0.35, 0.01, -0.18, j % 2 ? "reagent" : "blank", 1.05);
      },
      rot,
    );
  }

  // Administration and sampling. Keep the main axis clear.
  counter(-3.52, 12.21, 3.43);
  box(-3.52, 0.477, 12.742, 3.4, 0.74, 0.05, teal);
  for (let j = 0; j < 12; j++)
    box(-5.16 + j * 0.071, 0.485, 12.778, 0.041, 0.718, 0.041, oak);
  sign(-3.18, 0.515, 12.786, 1.91, 0.44, "الاستقبال", "ACCUEIL", "#006d70");
  computer(-4.16, 12.18, pi);
  seat(-3.82, 11.15, pi);
  plant(-5.28, 16.84);
  plant(5.24, 18);
  plant(4.91, 10.08);
  for (let j = 0; j < 4; j++) seat(2.74 + j * 0.64, 17.32);
  for (let i of [-1, 1]) {
    group(2.82 * i, 0, 10.23, () => {
      box(0, 1.49, 0, 1.62, 2.98, 0.16, graph);
      sign(
        0,
        2.32,
        0.096,
        1.49,
        0.62,
        i === 1 ? "SMP   →" : "←   STO",
        i === 1 ? "استقبال العينات" : "مخزن اللوازم",
        "#0f5a67",
      );
      sign(
        0,
        1.6,
        0.096,
        1.49,
        0.54,
        i === 1 ? "CHM   ↑" : "↑   PRE",
        i === 1 ? "التحاليل" : "التحضير",
        "#174055",
      );
      sign(
        0,
        0.96,
        0.096,
        1.49,
        0.42,
        i === 1 ? "QMS   →" : "←   TRN",
        "",
        "#174055",
      );
    });
    block(2.82 * i, 10.23, 1.62, 0.16);
  }
  counter(10.5, 13.6, 4.83, 1.06);
  computer(9.21, 13.53, 0, "EAU   /   TH", "SAMPLE   INTAKE");
  sign(
    10.5,
    0.508,
    14.148,
    2.55,
    0.444,
    "تسجيل العينات",
    "SMP    /    RÉCEPTION",
    "#106473",
  );
  box(11.92, 1.081, 13.56, 0.472, 0.28, 0.412, graph);
  box(11.92, 1.21, 13.56, 0.48, 0.11, 0.42, grey);
  box(11.92, 1.102, 13.8, 0.328, 0.06, 0.127, white);
  for (let j = 0; j < 11; j++)
    box(11.81 + 0.021 * j, 1.135, 13.806, 0.011, 0.003, 0.055, black);
  box(11.38, 0.997, 13.64, 0.21, 0.108, 0.262, grey);
  box(11.38, 1.165, 13.62, 0.09, 0.29, 0.083, graph).rotation.x = 0.23;
  box(11.38, 1.276, 13.653, 0.169, 0.117, 0.238, teal);
  target("intake", "intake", 9.39, 1.29, 13.7, 0.67);
  fridge(13.8, 10.28);
  rack(7.57, 10.04, 1.8, 0, 1);
  seat(9.18, 12.46, pi);
  // BAL-S has its own free approach on the south side, outside the sample desk path.
  counter(12.85, 16.8, 1.9);
  instrument(12.85, 16.8, 1);
  target("BAL-S", "info", 12.85, 1.18, 16.8, 0.54);
  sign(
    12.85,
    0.54,
    17.32,
    1.29,
    0.28,
    "ميزان الاستقبال",
    "BAL–S    /    PESÉE",
    "#14616b",
  );
  box(10.5, 2.673, 11.7, 3.4, 0.478, 0.075, graph);
  sign(
    10.5,
    2.673,
    11.743,
    3.378,
    0.447,
    "SMP     /     SAMPLE   INTAKE",
    "",
    "#11646a",
  );
  for (let a of [-1, 1])
    box(10.5 + 1.48 * a, 3.27, 11.7, 0.021, 0.882, 0.021, steel);
  // Storage: genuine internal cavities, movable panels and physical props.
  // Keep the central aisle open all the way from STO-N to the cross aisle.
  for (const [i, x] of [-13.45, -7.55].entries()) rack(x, 10.19, 2.26, 0, i);
  for (const x of [-11.49, -9.51]) box(x, 0.004, 11.9, 0.046, 0.006, 5.62, ci);

  for (let i = 0; i < 3; i++) rack(-13.46 + i * 2.93, 18.78, 2.23, pi, i % 3);
  const cx = surfaces.shelf.x,
    cz = 13.02;
  block(cx, cz, 1.43, 0.83);
  box(cx, 1.146, cz - 0.389, 1.43, 2.293, 0.046, 0x859ca7);
  for (let i of [-1, 1]) box(cx + i * 0.68, 1.145, cz, 0.07, 2.29, 0.83, white);
  for (let j of [0.081, 0.62, 1.18, 1.67, 2.23])
    box(cx, j, cz, 1.4, 0.059, 0.82, white);
  for (let k = -1; k <= 1; k++) {
    bottle(cx + k * 0.36, 0.651, cz, "blank", 1.35);
    beaker(cx + k * 0.338, 1.702, cz, 1.25, 0);
  }
  for (const i of [-1, 1]) {
    const g = group(
      cx + i * 0.344,
      0,
      cz + 0.437,
      () => {
        box(0, 1.151, 0, 0.681, 2.23, 0.044, 0xdbebeb);
        box(0, 1.19, 0.033, 0.556, 1.664, 0.029, 0xbcd4db);
        box(-i * 0.268, 1.057, 0.096, 0.039, 0.403, 0.056, graph);
        sign(
          0,
          1.904,
          0.056,
          0.51,
          0.124,
          i === -1 ? "STO • A" : "GLASS",
          "",
          "#146674",
        );
      },
      0,
      true,
    );
    slides.push({
      id: "cabinet",
      g,
      k: "x",
      base: cx + i * 0.344,
      travel: i * 0.68,
    });
  }
  target("cabinet", "locker", cx, 1.49, 13.49, 0.9);
  const tx = surfaces.STO.x;
  counter(tx, 13.15, 2.42, 1, 1, true);
  box(tx, 0.297, 13.15, 2.24, 0.524, 0.85, 0xc6d8d9);
  for (let x of [tx - 1.1, tx + 1.1])
    box(x, 0.7, 13.15, 0.058, 0.303, 0.85, white);
  const drawer = group(
    tx,
    0,
    13.15,
    () => {
      box(0, 0.665, 0, 2.13, 0.05, 0.81, 0xb3c7cb);
      box(0, 0.704, 0.466, 2.177, 0.224, 0.065, 0x176774);
      box(0, 0.711, 0.526, 0.41, 0.037, 0.05, grey);
      for (let i of [-1, 1]) box(i * 1.04, 0.72, 0, 0.029, 0.131, 0.85, white);
    },
    0,
    true,
  );
  slides.push({ id: "drawer", g: drawer, k: "z", base: 13.15, travel: 0.49 });
  target("drawer", "locker", tx, 0.711, 13.71, 0.7);
  sign(tx, 0.331, 13.587, 1.57, 0.22, "PIPETTES   /   B", "", "#17435a");
  // Chemical laboratory, benches, reagent bridge, hood, wet stations.
  counter(8.25, 0.174, 5.2, 1.22);
  counter(5.55, -4.2, 4.21, 1.145);
  for (let x of [3.66, 7.46]) box(x, 1.391, -4.42, 0.056, 0.91, 0.069, graph);
  box(5.55, 1.792, -4.42, 3.942, 0.045, 0.399, white);
  for (let j = 0; j < 10; j++)
    bottle(3.97 + j * 0.351, 1.817, -4.42, j % 2 ? "blank" : "reagent", 1.11);
  // Dedicated cell at PH-01. A single canvas texture is redrawn only when
  // the held reading changes. The live stabilisation graph is drawn in the UI.
  const phLCD = texture("ph-meter-lcd", 768, 245, () => {});
  let phKey = "";
  const mx = 4.36,
    mz = -4.01;
  group(mx, 0.94, mz, () => {
    shade(0, 0, 1.16, 0.88, 0.004);
    box(0, 0.071, 0, 0.63, 0.14, 0.49, 0x9cabb1);
    box(0, 0.151, 0, 0.65, 0.055, 0.52, white);
    box(0, 0.096, 0.253, 0.598, 0.13, 0.02, graph);
    decal(phLCD, -0.064, 0.095, 0.266, 0.393, 0.111);
    for (let i = 0; i < 3; i++) {
      box(
        0.166 + i * 0.048,
        0.113,
        0.267,
        0.034,
        0.046,
        0.016,
        [teal, lime, white][i],
      );
      box(0.166 + i * 0.048, 0.063, 0.267, 0.034, 0.024, 0.016, steel);
    }
    sign(
      -0.014,
      0.209,
      0.183,
      0.415,
      0.053,
      "PH-01     /     ION LAB",
      "",
      "#1e4351",
      "#b6fff0",
    );
    box(-0.014, 0.204, 0.17, 0.435, 0.055, 0.018, graph);
    cyl(-0.224, 0.488, -0.149, 0.014, 0.635, steel);
    cyl(-0.224, 0.206, -0.149, 0.052, 0.055, teal);
    cyl(-0.224, 0.789, -0.149, 0.023, 0.044, teal);
    beaker(0.076, 0.181, -0.062, 1.09, null);
    box(0.791, 0.017, 0.073, 0.771, 0.036, 0.256, steel);
    for (let i = 0; i < 4; i++) {
      const x = 0.51 + i * 0.184;
      const col = [0xd66578, 0x25a279, 0x367ed1, 0xd19e35][i];
      bottle(x, 0.037, 0.084, "blank", 1.14);
      cyl(x, 0.333, 0.084, 0.056, 0.046, col);
      sign(
        x,
        0.15,
        0.168,
        0.132,
        0.073,
        ["4.00", "7.00", "10.00", "QC"][i],
        "",
        "#f8fbfc",
        "#112f41",
      );
      box(x, 0.207, 0.164, 0.124, 0.018, 0.007, col);
    }
  });
  const phArm = group(
    mx,
    0.94,
    mz,
    () => {
      box(-0.075, 0.571, -0.107, 0.345, 0.036, 0.044, teal);
      box(-0.224, 0.571, -0.134, 0.054, 0.075, 0.106, graph);
      box(0.076, 0.571, -0.086, 0.067, 0.052, 0.096, graph);
      cyl(0.076, 0.46, -0.062, 0.024, 0.34, white);
      cyl(0.076, 0.598, -0.062, 0.027, 0.07, teal);
      cyl(0.076, 0.356, -0.062, 0.025, 0.025, steel);
      cyl(0.076, 0.275, -0.062, 0.013, 0.088, 0x90a8ba);
      cyl(0.076, 0.23, -0.062, 0.015, 0.011, steel);
      for (let i = 0; i < 6; i++) {
        const pt = (k) => [
          0.076 - k * 0.038,
          0.625 + Math.sin((k * pi) / 6) * 0.056,
          -0.062 - 0.014 * k,
        ];
        line(pt(i), pt(i + 1), 0.005, graph);
      }
      line([-0.152, 0.625, -0.146], [-0.225, 0.56, -0.152], 0.005, graph);
    },
    0,
    true,
  );

  const phLiquid = group(
    mx,
    0.94,
    mz,
    () => {
      cyl(0.076, 0.244, -0.062, 0.079, 0.117, mat(0x98def0, 0.61));
    },
    0,
    true,
  );
  function syncPH(s) {
    const p = s.ph,
      c = p.cup;
    phArm.position.y = 0.94 + (c ? 0 : 0.2);
    phLiquid.visible = !!c;
    if (c)
      phLiquid.children[0].material.color.setHex(
        { b7: 0x67cfa9, b4: 0xe0808e, b10: 0x6fa7d9, check: 0xe4b668 }[
          c.kind
        ] || 0x98def0,
      );
    const label = !c
      ? "pH   — —"
      : !c.recorded
        ? "pH   ···"
        : isBuffer(c.kind)
          ? "CAL   " + reference(s.seed, c.kind).toFixed(2)
          : "pH   " + meterAt(p, s.seed).result.toFixed(2);
    const key = label + "/" + p.probe;
    if (key === phKey) return;
    phKey = key;
    const ctx = phLCD.image.getContext("2d");
    ctx.fillStyle = "#0c2839";
    ctx.fillRect(0, 0, 768, 245);
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#a3e3e4";
    ctx.font = "bold 48px monospace";
    ctx.fillText(
      "P" + String(p.probe).padStart(2, "0") + "           25.0 °C",
      38,
      52,
    );
    ctx.fillStyle = "#76f2d2";
    ctx.font = "bold 121px monospace";
    ctx.fillText(label, 38, 161, 695);
    phLCD.needsUpdate = true;
  }
  instrument(6.69, -4.02, 1);
  hood(11.67, -4.93);
  sink(12.13, 2.88);
  for (let [id, x, z] of [
    ["PH-01", 4.36, -4.01],
    ["BAL-01", 6.69, -4.02],
    ["H-01", 11.67, -4.93],
    ["WS-01", 12.13, 2.88],
  ])
    target(id, "info", x, 1.31, z, 0.65);
  for (let j of [-1, 1]) {
    box(8.25 + j * 2.473, 1.093, -0.35, 0.136, 0.31, 0.136, graph);
    box(8.25 + j * 2.473, 1.223, -0.35, 0.15, 0.077, 0.15, coral);
  }
  for (let j = 0; j < 3; j++)
    bottle(
      6.21 + j * 0.364,
      0.943,
      0.153,
      j === 1 ? "reagent" : "blank",
      1.18,
      ["QC", "EBT", "pH 10"][j],
    );
  beaker(6.38, 0.94, 0.55, 1.12);
  erlen(7.14, 0.941, 0.45);
  sign(
    8.25,
    0.5,
    0.801,
    2.73,
    0.414,
    "منضدة تحاليل متعددة الأغراض",
    "CHM   /   B01    •    PAILLASSE",
    "#106371",
  );
  box(8.25, 2.902, -1.46, 3.72, 0.53, 0.07, graph);
  sign(
    8.25,
    2.9,
    -1.42,
    3.69,
    0.496,
    "CHM     /     PHYSICO-CHIMIE",
    "",
    "#1e5968",
  );
  for (let a of [-1, 1])
    box(8.25 + 1.55 * a, 3.405, -1.46, 0.018, 0.498, 0.018, steel);
  const bx = 8.25,
    bz = 0.346;
  box(bx, 0.984, bz, 0.637, 0.084, 0.499, graph);
  box(bx, 1.029, bz, 0.552, 0.026, 0.435, white);
  box(bx, 1.063, bz, 0.354, 0.068, 0.349, 0xb7cfd5);
  cyl(bx, 1.109, bz, 0.156, 0.035, white);
  cyl(bx - 0.237, 1.55, bz - 0.137, 0.015, 1.064, steel);
  for (let j of [1.64, 1.968]) {
    line([bx - 0.237, j, bz - 0.137], [bx, j, bz], 0.012, graph);
    cyl(bx, j, bz, 0.029, 0.037, teal);
  }
  cyl(bx, 1.837, bz, 0.022, 0.629, edge);
  for (let j = 0; j <= 50; j++)
    box(
      bx - 0.01,
      2.127 - j * 0.0114,
      bz + 0.022,
      j % 5 ? 0.012 : 0.024,
      0.00184,
      0.003,
      black,
    );
  cyl(bx, 1.499, bz, 0.008, 0.128, edge);
  const tap = group(
    bx,
    1.5,
    bz + 0.009,
    () => {
      cyl(0, 0, 0, 0.016, 0.052, steel).rotation.x = pi / 2;
      box(0, 0, 0.026, 0.095, 0.015, 0.016, blue);
      box(0.035, 0, 0.03, 0.012, 0.014, 0.016, white);
    },
    0,
    true,
  );
  const stream = group(
    bx,
    1.419,
    bz,
    () => cyl(0, 0, 0, 0.0027, 0.036, mat(0x61d9ef, 0.8)),
    0,
    true,
  );
  stream.visible = false;
  function turnValve(step) {
    tap.rotation.z =
      step === 0.5
        ? pi / 2
        : step === 0.1
          ? pi / 3
          : step === 0.05
            ? pi / 6
            : 0;
    stream.visible = step > 0;
    stream.scale.x = stream.scale.z =
      step === 0.5 ? 1.75 : step === 0.1 ? 1.2 : 0.72;
  }
  erlen(bx, 1.129, bz, 1.04);
  const fluid = group(
    bx,
    1.137,
    bz,
    () => cyl(0, 0.5, 0, 0.101, 1, mat(sea, 0.82), 0.065, 32),
    0,
    true,
  );
  // Specular-looking rim strips for the active vessel, readable against glass walls.
  for (const a of [0.15, 1.51]) {
    const dx = Math.sin(a),
      dz = Math.cos(a);
    line(
      [bx + dx * 0.111, 1.135, bz + dz * 0.111],
      [bx + dx * 0.039, 1.3, bz + dz * 0.039],
      0.0024,
      edge,
    );
    line(
      [bx + dx * 0.039, 1.3, bz + dz * 0.039],
      [bx + dx * 0.039, 1.399, bz + dz * 0.039],
      0.0022,
      edge,
    );
  }
  for (let k = 0; k <= 5; k++)
    sign(
      bx + 0.048,
      2.127 - k * 0.114,
      bz + 0.018,
      0.036,
      0.023,
      String(k * 10),
      "",
      "#f6faf8",
      "#123143",
      0.32,
    );
  const edta = group(
    bx,
    1.55,
    bz,
    () => cyl(0, 0.5, 0, 0.018, 1, mat(0x42cedf, 0.85)),
    0,
    true,
  );
  target("CHM-B01", "lab", bx, 1.38, bz, 0.89);
  // PPE station and emergency fixtures
  function safety(x, z, angle = 0) {
    group(
      x,
      0,
      z,
      () => {
        box(0, 1.46, 0, 0.69, 1.554, 0.22, 0x166e6c);
        sign(0, 1.855, 0.123, 0.59, 0.45, "PPE", "EPI", "#eef8f6", "#116262");
        box(0, 1.261, 0.14, 0.56, 0.59, 0.16, white);
        for (let i = 0; i < 4; i++)
          box(0, 1.08 + i * 0.12, 0.232, 0.4, 0.067, 0.044, blue);
        cyl(0.63, 0.713, 0, 0.113, 0.61, 0xd33724);
        cyl(0.63, 1.05, 0, 0.061, 0.088, black);
        cyl(0.63, 0.756, 0, 0.115, 0.196, white);
        sign(0.65, 1.58, 0.11, 0.292, 0.361, "F", "", "#bd3731");
      },
      angle,
    );
    block(x, z, 1.38, 0.38);
  }
  safety(4.66, 1.1);
  target("PPE", "ppe", 4.66, 1.39, 1.27, 0.75);
  safety(-3.8, 6.01);
  safety(9.18, -18.92);
  target("SAF-kit", "ppe", 9.18, 1.38, -18.76, 0.62);
  for (const [x, z, a] of [
    [1.9, 6.98, -pi / 2],
    [-1.89, -9, pi / 2],
  ]) {
    group(
      x,
      0,
      z,
      () => {
        box(0, 3.02, 0, 2.18, 0.407, 0.06, graph);
        for (let d of [-1, 1])
          sign(
            0,
            3.02,
            d * 0.041,
            2.14,
            0.379,
            "SORTIE   ↗   خروج",
            "",
            "#087856",
            "#ffffff",
            d === 1 ? 0 : pi,
          );
        for (let i of [-1, 1])
          box(0.89 * i, 3.437, 0, 0.018, 0.432, 0.015, steel);
      },
      a,
    );
  }
  // Optical teaching model. Each station uses local coordinates and faces its own aisle.
  function microscope(x, z, angle) {
    group(
      x,
      0.94,
      z,
      () => {
        box(0, 0.032, 0, 0.38, 0.061, 0.446, white);
        box(0, 0.069, 0, 0.34, 0.021, 0.398, teal);
        line([0, 0.089, -0.139], [0, 0.491, -0.175], 0.066, white);
        line([0, 0.49, -0.175], [0, 0.53, 0.03], 0.062, white);
        box(0, 0.25, 0.017, 0.37, 0.035, 0.257, graph);
        box(0, 0.272, 0.025, 0.177, 0.007, 0.069, sea);
        cyl(0, 0.171, 0.031, 0.058, 0.089, steel);
        cyl(0, 0.458, 0.026, 0.091, 0.053, graph, 0.064);
        for (let k = -1; k <= 1; k++) {
          line(
            [k * 0.045, 0.446, 0.03],
            [k * 0.09, 0.345 + Math.abs(k) * 0.045, 0.03],
            0.022,
            steel,
          );
          cyl(
            k * 0.09,
            0.34 + Math.abs(k) * 0.045,
            0.03,
            0.019,
            0.027,
            [blue, teal, coral][k + 1],
          );
        }
        for (let k of [-1, 1]) {
          cyl(k * 0.089, 0.23, -0.125, 0.056, 0.075, graph).rotation.z = pi / 2;
          cyl(k * 0.134, 0.23, -0.125, 0.033, 0.038, steel).rotation.z = pi / 2;
          line(
            [k * 0.031, 0.546, 0.026],
            [k * 0.042, 0.623, 0.113],
            0.037,
            white,
          );
          line(
            [k * 0.042, 0.623, 0.113],
            [k * 0.047, 0.678, 0.18],
            0.029,
            graph,
          );
        }
      },
      angle,
    );
  }
  function microbiology() {
    // The old entry bay opens onto a clear central aisle and two teaching islands.
    sink(21.8, -18.86);
    counter(24.22, -18.85, 2.29, 0.94);
    computer(24.22, -18.88, 0, "MB   /   01", "REGISTRE");
    target("MB-REG", "info", 24.22, 1.27, -18.86, 0.58);
    sign(
      24.22,
      0.49,
      -18.363,
      1.68,
      0.32,
      "سجل الملاحظات",
      "MB   /   01",
      "#11646a",
    );
    panel(25.67, -18.59, 2.82, true, true);
    panel(25.67, -12.31, 2.62, true, true);
    for (const k of [-1, 1]) {
      const z = k === -1 ? -17.75 : -13.15,
        f = -k,
        a = k === -1 ? 0 : pi;
      counter(29.43, z, 4.47, 1.13, f, true);
      for (const i of [-1, 1]) {
        const xx = 29.43 + i * 1.13;
        microscope(xx, z, a);
        target(
          "MB-OPT" + (k === -1 ? (i === -1 ? "1" : "2") : i === -1 ? "3" : "4"),
          "info",
          xx,
          1.27,
          z,
          0.36,
        );
        computer(
          xx + 0.62 * f,
          z - 0.036 * f,
          a,
          "MB  /  " + (k < 0 ? "A" : "B") + (i < 0 ? "1" : "2"),
          "IMAGERIE",
        );
        seat(xx, z + f * 0.97, a);
      }
      for (const xx of [27.48, 31.38])
        box(xx, 1.051, z - k * 0.24, 0.127, 0.218, 0.15, teal);
      sign(
        29.43,
        0.68,
        z + f * 0.568,
        1.38,
        0.25,
        k < 0 ? "الملاحظة" : "المقارنة",
        k < 0 ? "MB   /   A" : "MB   /   B",
        "#146475",
        "#ffffff",
        a,
      );
      box(29.43, 0.68, z + f * 0.547, 1.4, 0.264, 0.03, graph);
    }
    // A wall display and furniture for group review. No simulated live specimens.
    counter(33.45, -18.96, 2.22, 0.91);
    computer(33.5, -18.97, 0, "MB   /   C", "REVUE");
    target("MB-REV", "info", 33.5, 1.24, -18.97, 0.51);
    counter(33.5, -11.96, 2.2, 0.92, -1);
    for (let j = 0; j < 4; j++) {
      box(
        32.84 + j * 0.423,
        1.04,
        -11.94,
        0.34,
        0.177,
        0.47,
        j % 2 ? white : teal,
      );
      box(32.84 + j * 0.423, 1.14, -11.94, 0.363, 0.032, 0.49, graph);
    }
    box(34.84, 1.95, -15.51, 0.113, 1.62, 2.84, graph);
    const opticalChart = texture("MB-display", 896, 512, (c, w, h) => {
      c.fillStyle = "#12394b";
      c.fillRect(0, 0, w, h);
      c.font = "bold 40px Arial";
      c.fillStyle = "#8debd7";
      c.fillText("MB   /   03", 40, 69);
      c.textAlign = "right";
      c.fillStyle = "white";
      c.fillText("مقارنة المجالات البصرية", w - 40, 69);
      for (let n = 0; n < 2; n++) {
        const x = 233 + n * 430,
          y = 264;
        c.fillStyle = "#e0f3f2";
        c.beginPath();
        c.arc(x, y, 153, 0, 2 * pi);
        c.fill();
        c.strokeStyle = "#4e9aba";
        c.lineWidth = 8;
        for (let j = 0; j < 9; j++) {
          let u = x + Math.cos(j * 2.41) * Math.sqrt(j) * 39,
            v = y + Math.sin(j * 2.41) * Math.sqrt(j) * 39;
          if ((j + n) % 3 === 0) {
            c.fillStyle = "#c96732";
            c.fillRect(u - 8, v - 8, 16, 16);
          } else {
            c.beginPath();
            c.arc(u, v, 13, 0, pi * 2);
            c.stroke();
          }
        }
        c.textAlign = "center";
        c.fillStyle = "#8debd7";
        c.font = "bold 29px Arial";
        c.fillText("SYNTHETIC   /   " + (n ? "B" : "A"), x, 474);
      }
    });
    decal(opticalChart, 34.773, 1.95, -15.51, 2.74, 1.53, -pi / 2);
    for (const [xx, txt, sub] of [
      [25.67, "مخبر الأحياء الدقيقة", "MB    /    MICROBIOLOGIE"],
      [32.51, "مراجعة الملاحظات", "MB    /    SYNTHÈSE"],
    ]) {
      box(xx, 2.84, -15.48, 0.078, 0.505, 2.82, graph);
      for (const side of [1, -1])
        sign(
          xx + side * 0.047,
          2.84,
          -15.48,
          2.79,
          0.479,
          txt,
          sub,
          "#165965",
          "#ffffff",
          (side * pi) / 2,
        );
      for (const side of [-1, 1])
        box(xx, 3.36, -15.48 + side * 1.16, 0.022, 0.55, 0.022, steel);
    }
    for (let k of [-1, 1])
      box(29.36, 0.006, -15.45 + k * 0.99, 8.4, 0.009, 0.046, teal);
  }
  // Other wings include walkable previews.

  for (const r of rooms.filter(
    (r) => !["SMP", "STO", "ADM", "CHM"].includes(r.id),
  )) {
    const x = r.x,
      f = r.side === "N" ? -1 : 1,
      z = f === 1 ? r.z1 + 1.12 : r.z2 - 1.12,
      ang = f === 1 ? 0 : pi;
    switch (r.id) {
      case "TRN":
      case "QMS":
      case "SEN": {
        for (let k of [-1, 1])
          for (let j = 0; j < 2; j++) {
            let xx = x + k * 1.98,
              zz = z + f * (0.56 + 3.1 * j);
            counter(xx, zz, 2.86, 0.91, f, true);
            for (let d of [-1, 1]) {
              seat(xx + d * 0.692, zz + f * 0.876, ang);
              if (r.id === "SEN")
                box(xx + d * 1.34, 1.41, zz, 0.04, 0.95, 0.891, grey);
              else computer(xx + d * 0.672, zz, ang, "VIRTULAB", r.id);
            }
            if (r.id === "SEN") box(xx, 1.41, zz, 0.043, 0.95, 0.891, grey);
          }
        break;
      }
      case "PRE":
        counter(x, 0, 4.32);
        beaker(x - 1.39, 0.944, 0, 1.26);
        sink(x + 3.53, z);
        rack(x - 3.55, z, 2.24, 0, 2);
        counter(x, z, 3.52);
        instrument(x, z, 1);
        break;
      case "CLD":
        fridge(x - 0.87, z);
        fridge(x + 0.87, z);
        break;
      case "ICT":
      case "TEC":
        for (let i of [-1, 1]) {
          let X = x + i * 0.69;
          block(X, z, 1, 0.92);
          box(X, 1.15, z, 0.95, 2.28, 0.92, graph);
          for (let j = 0; j < 12; j++) {
            box(X, 0.22 + j * 0.164, z + 0.48, 0.844, 0.123, 0.034, steel);
            box(
              X + 0.31,
              0.22 + j * 0.164,
              z + 0.504,
              0.105,
              0.034,
              0.022,
              lime,
            );
          }
        }
        break;
      case "SAF":
        break;
      case "MB":
        microbiology();
        break;
      case "WST":
        for (let k = -1; k <= 1; k++) {
          let X = x + k * 0.98;
          block(X, z, 0.72, 0.65);
          box(X, 0.5, z, 0.67, 1, 0.6, grey);
          box(X, 1.032, z, 0.717, 0.077, 0.67, [blue, teal, coral][k + 1]);
          target("W-0" + (k + 2), "info", X, 0.84, z + 0.29, 0.4);
          sign(X, 0.646, z + 0.31, 0.49, 0.23, "W–0" + (k + 2));
        }
        break;
      case "MNT":
        rack(x, z, 2.89, 0, 2);
        break;
      case "WSH":
        sink(x - 2, z);
        sink(x + 2, z);
        rack(x, z, 2.05);
        break;
      default:
        counter(x, z, Math.min(r.x2 - r.x1 - 1.55, 5.47), 1.03, f);
        instrument(x, z, 1, ang);
        if (r.x2 - r.x1 > 6) {
          computer(x - 1.42, z, ang, r.id, "PREVIEW");
          instrument(x + 1.49, z, 0, ang);
          rack(x + 3.77, z, 1.49, ang, 2);
        }
    }
  }
  for (const [id, t] of Object.entries(surfaces))
    target(id, "surface", t.x, t.y, t.z, 0.57, { room: t.room });
  for (const id of Object.keys(objects)) {
    const g = group(
      0,
      0,
      0,
      () => {
        if (id === "flask") erlen(0, 0, 0);
        else if (id === "beaker") beaker(0, 0, 0, 1, 0);
        else if (id === "pipette") {
          line([-0.09, 0.012, -0.19], [0.09, 0.012, 0.19], 0.009, teal);
          ball(0, 0.017, 0, 0.039, 0.035, 0.108, sea).rotation.y = 0.42;
        } else if (id === "cylinder") {
          cyl(0, 0.18, 0, 0.045, 0.36, glass);
          cyl(0, 0.013, 0, 0.069, 0.026, blue);
          for (let j = 0; j < 12; j++)
            box(0, 0.056 + j * 0.023, 0.045, 0.031, 0.003, 0.003, graph);
        } else
          bottle(
            0,
            0,
            0,
            id,
            id === "sample" ? 1.47 : 0.93,
            id === "sample" ? "H₂O" : id === "amber" ? "A–01" : "V–01",
          );
      },
      0,
      true,
    );
    picks[id] = { g, t: target(id, "item", 0, 0, 0, 0.24) };
  }
  for (const a of [...slides, { g: phArm }]) {
    const src = new T.Group();
    for (const child of [...a.g.children]) src.add(child);
    bake(src, a.g);
  }
  bake();
  let lightMode;
  function sync() {
    const s = state(),
      w = s.world;
    for (const a of slides)
      a.g.position[a.k] = a.base + (w.open[a.id] ? a.travel : 0);
    for (const [id, { g, t }] of Object.entries(picks)) {
      const [where, index] = w.items[id],
        h = where === "hand";
      t.disabled =
        h || !!(surfaces[where]?.inside && !w.open[surfaces[where].inside]);
      g.visible = !t.disabled || h;
      if (h) {
        if (g.parent !== camera) camera.add(g);
        g.position.set(0.267, -0.265, -0.506);
        g.rotation.set(-0.065, -0.29, 0);
        g.scale.setScalar(0.525);
      } else {
        if (g.parent !== scene) scene.add(g);
        g.scale.setScalar(1);
        g.rotation.set(0, 0, 0);
        const [x, y, z] = slots(where, w.open)[index];
        g.position.set(x, y, z);
        Object.assign(t, { x, y: y + (id === "pipette" ? 0.026 : 0.137), z });
      }
    }
    for (const t of targets) {
      if (t.type === "surface" && surfaces[t.id].inside) {
        t.disabled = !w.open[surfaces[t.id].inside];
        t.z = slots(t.id, w.open)[0][2];
      }
      if (t.id === "drawer") t.z = 13.71 + (w.open.drawer ? 0.49 : 0);
    }
    syncPH(s);
    const f = s.lab.flask;
    fluid.visible = !!f.kind;
    fluid.scale.y =
      0.126 * (1 - Math.pow(Math.max(0.01, 1 - total(f) / 160), 0.72)) + 0.014;
    const liquid = fluid.children[0];
    if (liquid.userData.h !== fluid.scale.y) {
      const h = fluid.scale.y;
      liquid.geometry = cached(
        "liquid" + h.toFixed(3),
        () => new T.CylinderGeometry(0.101 - h * 0.4, 0.101, 1, 32),
      );
      liquid.scale.set(1, 1, 1);
      liquid.userData.h = h;
    }
    fluid.children[0].material.color.setHex(waterColors[color(s)]);
    edta.scale.y = 0.577 - scaleLevel(f) * 0.0114;
    if (lightMode !== w.night) {
      lightMode = w.night;
      scene.fog.color.setHex(w.night ? 0x1c2f42 : 0xd0e7ef);
      hemi.intensity = w.night ? 1.18 : 2.05;
      sun.intensity = w.night ? 0.27 : 1.78;
      hemi.color.setHex(w.night ? 0xa5c3e4 : 0xf3faff);
      sky.material.uniforms.night.value = w.night ? 1 : 0;
    }
  }
  function nearby(p) {
    const out = [],
      zone = roomAt(...p);
    for (const t of targets) {
      const d = proximity(p, t, walls, state().world.open, zone);
      if (d === null) continue;
      const q = vec(t.x, t.type === "door" ? 1.62 : t.y, t.z).project(camera);
      out.push({ ...t, d, sx: q.x, sy: q.y, front: q.z < 1 && q.z > 0 });
    }
    return out.sort((a, b) => a.d - b.d);
  }
  function hit(near, nx = 0, ny = 0) {
    const sorted = [];
    for (const t of near) {
      if (!t.front) continue;
      let delta = Math.hypot((t.sx - nx) * camera.aspect, t.sy - ny);
      let radius = Math.min(
        0.72,
        t.rad / Math.max(0.44, t.d) / Math.tan((camera.fov * pi) / 360) + 0.055,
      );
      if (delta < radius)
        sorted.push([
          delta / radius +
            (t.type === "item"
              ? -0.41
              : t.type === "surface"
                ? state().world.hand
                  ? -0.29
                  : 0.39
                : 0),
          t,
        ]);
    }
    return sorted.sort((a, b) => a[0] - b[0])[0]?.[1];
  }
  function resize(settings, moving = false) {
    const w = innerWidth,
      h = innerHeight;
    camera.aspect = w / h;
    renderer.setPixelRatio(
      Math.min(
        devicePixelRatio,
        (moving ? [0.43, 0.66, 1.5] : [0.68, 1, 1.5])[settings.quality],
        Math.sqrt(
          (moving ? [340000, 820000, 3800000] : [710000, 1870000, 3800000])[
            settings.quality
          ] /
            (w * h),
        ),
      ),
    );
    renderer.setSize(w, h, false);
    renderer.shadowMap.enabled = settings.quality > 0;
    if (settings.quality && !sun.shadow.map)
      renderer.shadowMap.needsUpdate = true;
  }
  function draw(p, settings, macro = false) {
    if (macro) {
      if (macro === "ph") {
        camera.position.set(mx + 0.5, 1.53, mz + 1.68);
        camera.lookAt(mx + 0.27, 1.335, mz);
        camera.fov = 47;
      } else {
        camera.position.set(bx + 0.56, 1.675, bz + 1.46);
        camera.lookAt(bx, 1.565, bz);
        camera.fov = 51;
      }
      if (innerWidth <= 800) camera.clearViewOffset();
      const offset = macro === "ph" ? 283 : state().lab.manual ? 329 : 218;
      if (innerWidth > 800)
        camera.setViewOffset(
          innerWidth,
          innerHeight,
          settings.lang === 0 ? offset : -offset,
          0,
          innerWidth,
          innerHeight,
        );
    } else {
      camera.clearViewOffset();
      camera.position.set(p[0], 1.62, p[1]);
      camera.rotation.set(p[3], p[2], 0, "YXZ");
      camera.fov = settings.fov;
    }
    camera.updateProjectionMatrix();
    sky.position.copy(camera.position);
    if (macro && state().world.hand)
      picks[state().world.hand].g.visible = false;
    renderer.render(scene, camera);
    if (macro && state().world.hand) picks[state().world.hand].g.visible = true;
  }
  sync();
  return {
    walls,
    targets,
    nearby,
    hit,
    resize,
    draw,
    sync,
    renderer,
    turnValve,
  };
}
