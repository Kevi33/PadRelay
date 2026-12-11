// 3D controller view built on real controller models (glTF, CC BY 4.0, see models/*/ATTRIBUTION.md).
// Every physical control is its own node, so pressed parts can move and glow. Renders only on demand.
import * as THREE from 'three';
import { OrbitControls } from './lib/OrbitControls.js';
import { GLTFLoader } from './lib/loaders/GLTFLoader.js';

export const GLOW = { on: 0x5aa9ff, orange: 0xfb923c, blue: 0xf472b6, hint: 0xffffff };
const WIDTH = 16;                 // world units for the controller width

// model file + node name -> logical part name (the names used everywhere in the app)
const XBOX_PARTS = {
  btn_a: 'A', btn_b: 'B', btn_x: 'X', btn_y: 'Y', btn_guide: 'XBOX', btn_menu: 'MENU', btn_view: 'VIEW',
  bumper_l: 'LB', bumper_r: 'RB', trigger_l: 'LT', trigger_r: 'RT', dpad: 'DPAD', stick_l: 'LS', stick_r: 'RS',
};
const MODELS = {
  xbox: { url: 'models/xbox_one/xbox_one.gltf', parts: XBOX_PARTS, share: true, native: true },
  xbox_elite: { url: 'models/xbox_one/xbox_one.gltf', parts: XBOX_PARTS, share: true, paddles: true, native: true, elite: true },
  dualsense: {
    url: 'models/dualsense/dualsense.gltf',
    parts: {
      btn_cross: 'A', btn_circle: 'B', btn_square: 'X', btn_triangle: 'Y', btn_ps: 'XBOX', btn_options: 'MENU',
      btn_create: 'VIEW', l1: 'LB', r1: 'RB', l2: 'LT', r2: 'RT', dpad: 'DPAD', stick_l: 'LS', stick_r: 'RS', touchpad: 'SHARE',
    },
  },
};
// where a part sits: decides which way the camera turns to show it
// Elite Series 2 look on the Xbox model: gunmetal D-pad and stick stems, rubberised back grips
const GUNMETAL = { color: 0x9aa0ab, metalness: 0.95, roughness: 0.22 };
const ELITE = {
  dpad: GUNMETAL,
  stick: GUNMETAL,
  stick_top: { color: 0x121316, roughness: 0.92, metalness: 0 },
  shell_back: { color: 0x0b0c0e, roughness: 0.98, metalness: 0 },
  trigger: { color: 0x15161a, roughness: 0.55 },
};
const ZONE = { LB: 'top', RB: 'top', LT: 'back_l', RT: 'back_r', P1: 'back', P2: 'back', P3: 'back', P4: 'back' };
const PRESS = { A: 1, B: 1, X: 1, Y: 1, MENU: 1, VIEW: 1, SHARE: 1 };
const VIEWS = {
  front: [0, 0.3, 1], top: [0, 1, 0.62], back: [0, 0.45, -1],
  back_l: [-0.85, 0.5, -0.7], back_r: [0.85, 0.5, -0.7],   // over the shoulder onto LT / RT: shows how far it travels
};
const CLOSE = { back_l: 0.78, back_r: 0.78 };          // these views zoom in a little
const HOLD_MS = 2500;                                   // stay on a side this long after release

// Studio for the reflections: a near-black room with a few large soft boxes,
// so black plastic stays black and only picks up soft highlights along its curves.
function studioEnv() {
  const env = new THREE.Scene();
  env.add(new THREE.Mesh(new THREE.SphereGeometry(60, 32, 16),
    new THREE.MeshBasicMaterial({ color: 0x060607, side: THREE.BackSide })));
  const box = (w, h, x, y, z, power) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
    m.material.color.setScalar(power);
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    env.add(m);
  };
  box(34, 18, 0, 26, 8, 5.0);     // overhead soft box: bright top edge, face falls off downwards
  box(30, 12, 0, 12, 26, 1.7);    // frontal fill so the face still reads
  box(5, 26, -26, 6, 6, 2.2);     // left strip: edge highlight on the grip
  box(5, 26, 26, 6, 6, 1.6);      // right strip
  box(30, 8, 0, 10, -26, 1.8);    // back rim
  return env;
}

// soft floor shadow under the floating controller (a product-shot look)
function contactShadow() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  grd.addColorStop(0, 'rgba(0,0,0,0.5)');
  grd.addColorStop(0.45, 'rgba(0,0,0,0.25)');
  grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 256, 256);
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, toneMapped: false }));
  mesh.rotation.x = -Math.PI / 2;
  mesh.renderOrder = -1;
  return mesh;
}

// Smooth normals with hard creases, weighted by the angle each triangle has at the vertex.
// The usual unweighted average lets fans of long, thin triangles tilt the normal: on the glossy
// shell that shows up as light streaks running down from the top edge.
function creasedNormals(geometry, creaseAngle) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
  const pos = g.attributes.position, n = pos.count / 3;
  const cos = Math.cos(creaseAngle);
  const fn = new Float32Array(n * 3), ang = new Float32Array(n * 3);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), nn = new THREE.Vector3();
  const corner = (p, q, r) => { e1.subVectors(q, p); e2.subVectors(r, p); const l = e1.length() * e2.length(); return l ? Math.acos(Math.min(1, Math.max(-1, e1.dot(e2) / l))) : 0; };
  for (let f = 0; f < n; f++) {
    a.fromBufferAttribute(pos, f * 3); b.fromBufferAttribute(pos, f * 3 + 1); c.fromBufferAttribute(pos, f * 3 + 2);
    nn.crossVectors(e1.subVectors(b, a), e2.subVectors(c, a)).normalize();
    fn[f * 3] = nn.x; fn[f * 3 + 1] = nn.y; fn[f * 3 + 2] = nn.z;
    ang[f * 3] = corner(a, b, c); ang[f * 3 + 1] = corner(b, c, a); ang[f * 3 + 2] = corner(c, a, b);
  }
  const key = i => `${Math.round(pos.getX(i) * 1e3)},${Math.round(pos.getY(i) * 1e3)},${Math.round(pos.getZ(i) * 1e3)}`;
  const at = new Map();
  for (let i = 0; i < pos.count; i++) { const k = key(i); (at.get(k) || at.set(k, []).get(k)).push(i); }
  const out = new Float32Array(pos.count * 3);
  for (const list of at.values()) {
    for (const i of list) {
      const f = (i / 3) | 0;
      let x = 0, y = 0, z = 0;
      for (const j of list) {
        const h = (j / 3) | 0;
        if (fn[f * 3] * fn[h * 3] + fn[f * 3 + 1] * fn[h * 3 + 1] + fn[f * 3 + 2] * fn[h * 3 + 2] < cos) continue;
        const w = ang[j];
        x += fn[h * 3] * w; y += fn[h * 3 + 1] * w; z += fn[h * 3 + 2] * w;
      }
      const l = Math.hypot(x, y, z) || 1;
      out[i * 3] = x / l; out[i * 3 + 1] = y / l; out[i * 3 + 2] = z / l;
    }
  }
  // the source mesh has long sliver triangles; interpolating along them still leaves faint streaks.
  // Relax every normal towards its neighbours' (only across smooth surface, never across a crease).
  const corners = [...at.values()];
  const cornerPos = new Int32Array(pos.count);
  corners.forEach((list, pi) => { for (const i of list) cornerPos[i] = pi; });
  const nb = corners.map(() => new Set());
  for (let f = 0; f < n; f++) {
    const p0 = cornerPos[f * 3], p1 = cornerPos[f * 3 + 1], p2 = cornerPos[f * 3 + 2];
    nb[p0].add(p1); nb[p0].add(p2); nb[p1].add(p0); nb[p1].add(p2); nb[p2].add(p0); nb[p2].add(p1);
  }
  const cosSmooth = Math.cos(Math.PI / 9);    // only gently curved neighbours (20°): edges of button wells stay crisp
  let cur = out;
  for (let it = 0; it < 5; it++) {
    const nxt = new Float32Array(cur.length);
    for (let pi = 0; pi < corners.length; pi++) {
      for (const i of corners[pi]) {
        let x = cur[i * 3] * 2, y = cur[i * 3 + 1] * 2, z = cur[i * 3 + 2] * 2;
        for (const q of nb[pi]) {
          // the neighbour corner that lies on the same side of any crease as this one
          let best = -1, bd = cosSmooth;
          for (const j of corners[q]) {
            const d = cur[i * 3] * cur[j * 3] + cur[i * 3 + 1] * cur[j * 3 + 1] + cur[i * 3 + 2] * cur[j * 3 + 2];
            if (d > bd) { bd = d; best = j; }
          }
          if (best >= 0) { x += cur[best * 3]; y += cur[best * 3 + 1]; z += cur[best * 3 + 2]; }
        }
        const l = Math.hypot(x, y, z) || 1;
        nxt[i * 3] = x / l; nxt[i * 3 + 1] = y / l; nxt[i * 3 + 2] = z / l;
      }
    }
    cur = nxt;
  }
  g.setAttribute('normal', new THREE.BufferAttribute(cur, 3));
  return g;
}

// PlayStation button mark: vector path of the PlayStation logo (Simple Icons, CC0, 24x24 viewBox),
// drawn onto the 256x256 glyph canvas.
const PS_LOGO_PATH = 'M8.984 2.596v17.547l3.915 1.261V6.688c0-.69.304-1.151.794-.991.636.18.76.814.76 1.505v5.875c2.441 1.193 4.362-.002 4.362-3.152 0-3.237-1.126-4.675-4.438-5.827-1.307-.448-3.728-1.186-5.39-1.502zm4.656 16.241l6.296-2.275c.715-.258.826-.625.246-.818-.586-.192-1.637-.139-2.357.123l-4.205 1.5V14.98l.24-.085s1.201-.42 2.913-.615c1.696-.18 3.785.03 5.437.661 1.848.601 2.04 1.472 1.576 2.072-.465.6-1.622 1.036-1.622 1.036l-8.544 3.107V18.86zM1.807 18.6c-1.9-.545-2.214-1.668-1.352-2.32.801-.586 2.16-1.052 2.16-1.052l5.615-2.013v2.313L4.205 17c-.705.271-.825.632-.239.826.586.195 1.637.15 2.343-.12L8.247 17v2.074c-.12.03-.256.044-.39.073-1.939.331-3.996.196-6.038-.479z';
export function drawPsLogo(g) {
  g.save();
  g.translate(128, 128); g.scale(10, 10); g.translate(-12, -12);
  g.fill(new Path2D(PS_LOGO_PATH));
  g.restore();
}

export class ControllerScene {
  constructor() {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.canvas = this.renderer.domElement;
    this.scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(studioEnv(), 0.035).texture;   // dark product-shot studio
    this.camera = new THREE.PerspectiveCamera(30, 1, 0.1, 200);
    this.target = new THREE.Vector3(0, 0, 0);
    this.camera.position.copy(this._viewPos('front', 36));
    this.pipCam = new THREE.PerspectiveCamera(30, 1, 0.1, 200);
    this.pipCam.position.set(0, 9, -32);
    this.pipCam.lookAt(this.target);
    this.controls = new OrbitControls(this.camera, this.canvas);
    this.controls.target.copy(this.target);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.12;
    this.controls.minDistance = 14;
    this.controls.maxDistance = 90;
    this.controls.enablePan = false;
    this.controls.addEventListener('change', () => this.invalidate());
    this.controls.addEventListener('start', () => { this.tween = null; this._interacting = true; this._auto = null; this.invalidate(); });
    this.controls.addEventListener('end', () => { this._interacting = false; });
    const key = new THREE.DirectionalLight(0xffffff, 0.5);
    key.position.set(4, 14, 18);
    this.scene.add(key);
    // rim lights that follow the camera (from behind/above the model) + a soft head light: they trace the
    // edges of sticks, D-pad and bumpers so a black controller does not drown in the dark background
    this.rims = [new THREE.DirectionalLight(0xdde8ff, 3.0), new THREE.DirectionalLight(0xfff4ea, 2.0)];
    this.headLight = new THREE.DirectionalLight(0xffffff, 0.45);
    for (const l of [...this.rims, this.headLight]) { this.scene.add(l); this.scene.add(l.target); }
    this.shadow = contactShadow();
    this.scene.add(this.shadow);
    this.loader = new GLTFLoader();
    this.cache = {};
    this.parts = {};
    this.bodyMats = [];
    this.kind = null;
    this.userView = 'front';
    this.autoFocus = true;
    this._auto = null;          // {zone, until}
    this._held = new Set();     // controls held in the last update (edge detection)
    this._colors = {};
    this.pip = false;
    this.xray = false;
    this.paused = false;
    this._dirty = true;
    this._loop = this._loop.bind(this);
    requestAnimationFrame(this._loop);
  }

  mount(el) {
    if (this.canvas.parentElement !== el) el.prepend(this.canvas);
    this.host = el;
    this.resize();
  }

  resize() {
    if (!this.host) return;
    const w = this.host.clientWidth, h = this.host.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.controls.maxDistance = this._fitDistance() * 1.8;
    if (!this._interacting && !this.tween && !this._auto) {     // keep the direction, frame the controller for this size
      const dir = this._sized ? this.camera.position.clone().sub(this.target).normalize()
        : new THREE.Vector3(...VIEWS[this.userView]).normalize();
      this._sized = true;
      this.tween = null;
      this.camera.position.copy(this.target).add(dir.multiplyScalar(this._fitDistance()));
      this.controls.update();
    }
    this.invalidate();
  }

  invalidate() { this._dirty = true; }

  // ---------------- model ----------------
  async setModel(kind) {
    kind = MODELS[kind] ? kind : 'xbox';
    if (kind === this.kind) return;
    this.kind = kind;
    const def = MODELS[kind];
    let src = this.cache[def.url];
    if (!src) {
      src = this.cache[def.url] = await this.loader.loadAsync(def.url);
      // the source normals are inconsistent (hard light/dark seams): rebuild them smooth with creases
      src.scene.traverse(o => { if (o.isMesh && o.geometry.attributes.normal) o.geometry = creasedNormals(o.geometry, Math.PI / 3); });
    }
    if (this.kind !== kind) return;           // switched again while loading
    if (this.root) this.scene.remove(this.root);
    this.parts = {};
    this.bodyMats = [];
    const model = src.scene.clone(true);
    if (def.elite) model.traverse(o => {     // own copies: the plain Xbox model shares these materials
      if (!o.isMesh) return;
      const swap = m => {
        const e = ELITE[m.name];
        if (!e) return m;
        const c = m.clone();
        if (e.color !== undefined) c.color.setHex(e.color);
        if (e.metalness !== undefined) c.metalness = e.metalness;
        if (e.roughness !== undefined) c.roughness = e.roughness;
        if (e.metalness > 0.5) c.map = null;
        c.userData.elite = true;
        return c;
      };
      o.material = Array.isArray(o.material) ? o.material.map(swap) : swap(o.material);
    });
    const root = this.root = new THREE.Group();
    const frame = new THREE.Group();          // model frame: +y = face, -z = top edge
    frame.rotation.x = Math.PI / 2;
    frame.add(model);
    root.add(frame);

    let body = null;
    const found = [];
    model.traverse(o => {           // collect first: _addPart re-parents the sticks
      if (o.name === 'body') body = o;
      if (def.parts[o.name]) found.push([def.parts[o.name], o]);
    });
    for (const [part, o] of found) this._addPart(part, o);
    if (body) body.traverse(o => {
      if (!o.isMesh) return;
      o.material = o.material.clone();
      this.bodyMats.push(o.material);
    });
    // models without authored materials get a uniform matte plastic; 'native' ones keep theirs
    model.traverse(o => {
      if (!o.isMesh) return;
      for (const m of [].concat(o.material)) {
        if (!def.native) { m.roughness = 0.48; m.metalness = 0; }
        // satin finish on the shell like the real pad: a glossy shell shows every facet of the mesh as streaks
        else if ((m.name === 'shell' || m.name === 'shell_back') && !m.userData.elite) m.roughness = Math.max(m.roughness, 0.7);
          m.needsUpdate = true;
      }
    });
    if (def.native) { model.updateMatrixWorld(true); this._liftLegends(); this._dropBumperLetters(); }
    if (def.share && body) this._addShare(model, body);
    if (kind !== 'dualsense') this._addXboxGlyphs(def.native ? ['SHARE'] : null);
    else this._addXboxGlyphs(['XBOX'], true);       // PS logo on the PS button
    if (def.paddles && body) this._addPaddles(model, body);

    // fit: width -> WIDTH units, centred on the origin
    const box = new THREE.Box3().setFromObject(frame);
    const s = WIDTH / (box.max.x - box.min.x);
    root.scale.setScalar(s);
    const c = box.getCenter(new THREE.Vector3()).multiplyScalar(s);
    root.position.copy(c).negate();
    this.scene.add(root);
    const fitted = new THREE.Box3().setFromObject(root);
    this.shadow.scale.set((fitted.max.x - fitted.min.x) * 1.15, (fitted.max.z - fitted.min.z) * 2.4, 1);
    this.shadow.position.set(0, fitted.min.y - 1.2, 0);
    this.setXray(this.xray);
    this.update(this._colors, this._axes || {});
    this.invalidate();
  }

  _partOf(mesh) {
    for (const p of Object.values(this.parts)) {
      let o = mesh;
      while (o) { if (o === p.node) return p.name; o = o.parent; }
    }
    return null;
  }

  // printed symbols the source model does not carry: guide logo, View, Menu, Share
  _addXboxGlyphs(only, ps = false) {
    const glyph = (name, draw, frac, color, guide) => {
      const p = this.parts[name];
      if (!p || (only && !only.includes(name))) return;
      const node = p.node;
      node.updateMatrixWorld(true);
      const inv = node.matrixWorld.clone().invert();
      const box = new THREE.Box3();
      const v = new THREE.Vector3();
      node.traverse(o => {
        if (!o.isMesh) return;
        const pos = o.geometry.attributes.position;
        const m = inv.clone().multiply(o.matrixWorld);
        for (let i = 0; i < pos.count; i++) box.expandByPoint(v.fromBufferAttribute(pos, i).applyMatrix4(m));
      });
      const size = Math.min(box.max.x - box.min.x, box.max.z - box.min.z) * frac;
      const c = document.createElement('canvas');
      c.width = c.height = 256;
      const g = c.getContext('2d');
      g.strokeStyle = g.fillStyle = '#fff';
      g.lineCap = g.lineJoin = 'round';
      draw(g);
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      const mat = guide
        ? new THREE.MeshBasicMaterial({ map: tex, color, transparent: true, depthWrite: false, toneMapped: false,
            polygonOffset: true, polygonOffsetFactor: -4 })
        : new THREE.MeshStandardMaterial({ map: tex, color, transparent: true, roughness: 0.55, depthWrite: false,
            polygonOffset: true, polygonOffsetFactor: -4 });
      // a printed symbol: the plane is bent onto the (domed) cap, so it never floats above it
      const geo = new THREE.PlaneGeometry(size, size, 20, 20);
      geo.rotateX(-Math.PI / 2);
      geo.translate((box.min.x + box.max.x) / 2, 0, (box.min.z + box.max.z) / 2);
      const meshes = [];
      node.traverse(o => { if (o.isMesh) meshes.push(o); });
      const ray = new THREE.Raycaster();
      const down = new THREE.Vector3(0, -1, 0).transformDirection(node.matrixWorld);
      const gp = geo.attributes.position, o = new THREE.Vector3();
      let top = -Infinity;
      const ys = [];
      for (let i = 0; i < gp.count; i++) {
        o.set(gp.getX(i), box.max.y + 20, gp.getZ(i)).applyMatrix4(node.matrixWorld);
        ray.set(o, down);
        const hit = ray.intersectObjects(meshes, false)[0];
        const y = hit ? hit.point.clone().applyMatrix4(inv).y : null;
        ys.push(y);
        if (y !== null) top = Math.max(top, y);
      }
      for (let i = 0; i < gp.count; i++) gp.setY(i, (ys[i] ?? top) + 0.12);
      gp.needsUpdate = true;
      geo.computeVertexNormals();
      const plane = new THREE.Mesh(geo, mat);
      plane.renderOrder = 2;
      node.add(plane);
      p.glyph = mat;
      if (guide) for (const m of p.mats) { m.color.setHex(0x1d1e21); m.map = null; m.roughness = 0.35; m.metalness = 0.1; m.needsUpdate = true; }
    };
    // PlayStation button: upright P with the S lying flat in front of it (vector drawing, see drawPsLogo)
    if (ps) glyph('XBOX', drawPsLogo, 0.8, 0xc9ced6, true);
    // stylised sphere-and-X mark
    else glyph('XBOX', g => {
      g.lineWidth = 15;
      g.beginPath(); g.arc(128, 128, 92, 0, Math.PI * 2); g.stroke();
      g.save(); g.beginPath(); g.arc(128, 128, 84, 0, Math.PI * 2); g.clip();
      g.lineWidth = 26;
      g.beginPath(); g.moveTo(58, 44); g.quadraticCurveTo(128, 120, 198, 212); g.stroke();
      g.beginPath(); g.moveTo(198, 44); g.quadraticCurveTo(128, 120, 58, 212); g.stroke();
      g.restore();
    }, 0.62, 0xeef1f5, true);
    // View: two overlapping windows
    glyph('VIEW', g => {
      g.lineWidth = 16;
      g.strokeRect(70, 62, 104, 84);
      g.fillRect(96, 104, 104, 92);
      g.globalCompositeOperation = 'destination-out'; g.fillRect(112, 120, 72, 60);
      g.globalCompositeOperation = 'source-over';
    }, 0.78, 0xb4bac4);
    // Menu: three lines
    glyph('MENU', g => {
      g.lineWidth = 20;
      for (const y of [80, 128, 176]) { g.beginPath(); g.moveTo(64, y); g.lineTo(192, y); g.stroke(); }
    }, 0.74, 0xb4bac4);
    // Share (Xbox Series): arrow pointing up out of an open tray, drawn from a vector path
    glyph('SHARE', g => {
      g.lineWidth = 17;
      g.stroke(new Path2D('M128 150 V58 M92 92 L128 56 L164 92'));
      g.stroke(new Path2D('M78 120 H70 a10 10 0 0 0 -10 10 V188 a10 10 0 0 0 10 10 H186 a10 10 0 0 0 10 -10 V130 a10 10 0 0 0 -10 -10 H178'));
    }, 0.78, 0xb4bac4);
  }

  _addPart(name, node) {
    const mats = [];
    node.traverse(o => {
      if (!o.isMesh) return;
      o.material = o.material.clone();
      mats.push(o.material);
    });
    let group = node, offset = null;
    if (name === 'LS' || name === 'RS') {
      // tilt sticks around a point inside the body, not around the cap
      // a real thumbstick rocks around the middle of its dome, deep inside the shell
      const depth = Math.max(38, -this._localBox(node).min.y * 0.9);
      const pivot = new THREE.Group();
      pivot.position.copy(node.position).add(new THREE.Vector3(0, -depth, 0));
      node.parent.add(pivot);
      pivot.add(node);
      node.position.set(0, depth, 0);
      this._stickBase = depth;
      group = pivot;
      offset = node;
    }
    const part = { name, node, group, offset, mats, home: group.position.clone(), zone: ZONE[name] || 'front', color: null };
    if (offset) part.base = offset.position.y;
    if (name === 'DPAD') part.arms = this._splitDpad(node);
    this.parts[name] = part;
  }

  // the source model's A/B/X/Y letters sit deep inside the caps; seen at an angle they seem to float.
  // Put every letter vertex onto the cap's top surface instead.
  _liftLegends() {
    const ray = new THREE.Raycaster();
    const v = new THREE.Vector3(), up = new THREE.Vector3(), q = new THREE.Quaternion();
    for (const p of Object.values(this.parts)) {
      let cap = null; const legends = [];
      p.node.traverse(o => {
        if (!o.isMesh || Array.isArray(o.material)) return;
        if (o.material.name === 'cap') cap = o;
        if (o.material.name === 'legend') legends.push(o);
      });
      if (!cap || !legends.length) continue;
      p.node.updateMatrixWorld(true);
      p.node.getWorldQuaternion(q);
      up.set(0, 1, 0).applyQuaternion(q).normalize();
      for (const o of legends) {
        o.geometry = o.geometry.clone();
        const pos = o.geometry.attributes.position;
        const inv = o.matrixWorld.clone().invert();
        // letters are cut out of some caps: a ray through the cut-out hits the cap floor, so also look
        // a little around each point and take the highest cap surface found
        const orig = Array.from(pos.array);
        const ring = [[0, 0]];
        for (let k = 0; k < 8; k++) ring.push([Math.cos(k * Math.PI / 4) * 5, Math.sin(k * Math.PI / 4) * 5]);
        const w = new THREE.Vector3(), l = new THREE.Vector3();
        for (let i = 0; i < pos.count; i++) {
          l.fromBufferAttribute(pos, i);
          let top = -Infinity;
          for (const [dx, dz] of ring) {
            w.set(l.x + dx, l.y, l.z + dz).applyMatrix4(o.matrixWorld);
            ray.set(w.addScaledVector(up, 1000), up.clone().negate());
            const hit = ray.intersectObject(cap, false)[0];
            if (hit) top = Math.max(top, v.copy(hit.point).applyMatrix4(inv).y);
          }
          if (top > -Infinity) pos.setY(i, top + 0.6);
          else pos.setY(i, NaN);
        }
        // cap with a deep well around the letter (no surface found close by): lift the letter as a whole
        const capTop = this._localBoxOf(cap, o).max.y;
        let low = 0;
        for (let i = 0; i < pos.count; i++) if (!(pos.getY(i) > capTop - 3)) low++;
        if (low > pos.count * 0.2) {
          const lift = capTop + 0.6 - Math.max(...orig.filter((_, i) => i % 3 === 1));
          for (let i = 0; i < pos.count; i++) pos.setY(i, orig[i * 3 + 1] + lift);
        } else {
          for (let i = 0; i < pos.count; i++) if (Number.isNaN(pos.getY(i))) pos.setY(i, orig[i * 3 + 1]);
        }
        pos.needsUpdate = true;
        o.geometry.computeBoundingSphere();
      }
    }
  }

  // bounding box of mesh `m` in the local space of mesh `ref`
  _localBoxOf(m, ref) {
    const box = new THREE.Box3(), v = new THREE.Vector3();
    const t = ref.matrixWorld.clone().invert().multiply(m.matrixWorld);
    const pos = m.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) box.expandByPoint(v.fromBufferAttribute(pos, i).applyMatrix4(t));
    return box;
  }

  // the source model carries two stray letters inside each bumper mesh, floating in the air in front of
  // the trigger (and lighting up with LB/RB). They lie below the bumper itself (local y < -84): drop them.
  _dropBumperLetters() {
    for (const n of ['LB', 'RB']) {
      const p = this.parts[n];
      if (!p) continue;
      p.node.traverse(o => {
        if (!o.isMesh) return;
        const g = o.geometry, pos = g.attributes.position;
        const idx = g.index ? Array.from(g.index.array) : [...Array(pos.count).keys()];
        const keep = [];
        for (let i = 0; i < idx.length; i += 3) {
          const t = idx.slice(i, i + 3);
          if (Math.max(...t.map(k => pos.getY(k))) < -84) continue;
          keep.push(...t);
        }
        if (keep.length === idx.length) return;
        o.geometry = g.clone();
        o.geometry.setIndex(keep);
        o.geometry.computeBoundingSphere();
        o.geometry.computeBoundingBox();
      });
    }
  }

  _localBox(node) {
    node.updateMatrixWorld(true);
    const inv = node.matrixWorld.clone().invert();
    const box = new THREE.Box3(), v = new THREE.Vector3();
    node.traverse(o => {
      if (!o.isMesh) return;
      const pos = o.geometry.attributes.position;
      const m = inv.clone().multiply(o.matrixWorld);
      for (let i = 0; i < pos.count; i++) box.expandByPoint(v.fromBufferAttribute(pos, i).applyMatrix4(m));
    });
    return box;
  }

  // the D-pad is one mesh: regroup its triangles into centre + four arms, each with its own material,
  // so only the pressed direction lights up (node space: +x right, -z towards the top edge)
  _splitDpad(node) {
    const box = this._localBox(node);
    const ext = Math.max(box.max.x - box.min.x, box.max.z - box.min.z) / 2;
    const cx = (box.min.x + box.max.x) / 2, cz = (box.min.z + box.max.z) / 2;
    const arms = { UP: [], DOWN: [], LEFT: [], RIGHT: [] };
    const v = new THREE.Vector3();
    node.updateMatrixWorld(true);
    const inv = node.matrixWorld.clone().invert();
    node.traverse(o => {
      if (!o.isMesh || Array.isArray(o.material)) return;
      let geo = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry;
      const pos = geo.attributes.position, m = inv.clone().multiply(o.matrixWorld);
      const tri = pos.count / 3, bucket = [[], [], [], [], []];   // centre, up, down, left, right
      for (let t = 0; t < tri; t++) {
        let x = 0, z = 0;
        for (let k = 0; k < 3; k++) { v.fromBufferAttribute(pos, t * 3 + k).applyMatrix4(m); x += v.x / 3; z += v.z / 3; }
        x -= cx; z -= cz;
        const g = Math.max(Math.abs(x), Math.abs(z)) < ext * 0.24 ? 0
          : Math.abs(z) >= Math.abs(x) ? (z < 0 ? 1 : 2) : (x < 0 ? 3 : 4);
        bucket[g].push(t);
      }
      const out = new THREE.BufferGeometry();
      for (const [key, attr] of Object.entries(geo.attributes)) {
        const n = attr.itemSize, src = attr.array, dst = new src.constructor(src.length);
        let w = 0;
        for (const list of bucket) for (const t of list) { dst.set(src.subarray(t * 3 * n, t * 3 * n + 3 * n), w); w += 3 * n; }
        out.setAttribute(key, new THREE.BufferAttribute(dst, n, attr.normalized));
      }
      let start = 0;
      bucket.forEach((list, i) => { out.addGroup(start, list.length * 3, i); start += list.length * 3; });
      const base = o.material;
      const mats = [base, base.clone(), base.clone(), base.clone(), base.clone()];
      o.geometry = out;
      o.material = mats;
      ['UP', 'DOWN', 'LEFT', 'RIGHT'].forEach((d, i) => arms[d].push(mats[i + 1]));
    });
    return arms;
  }

  _surface(model, body, x, z, fromBelow = false) {
    model.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(model.matrixWorld).invert();
    const o = new THREE.Vector3(x, fromBelow ? -900 : 900, z).applyMatrix4(model.matrixWorld);
    const d = new THREE.Vector3(0, fromBelow ? 1 : -1, 0).transformDirection(model.matrixWorld);
    const hits = new THREE.Raycaster(o, d).intersectObject(body, true).map(h => h.point.applyMatrix4(inv));
    if (!hits.length) return null;
    return hits.reduce((a, b) => (fromBelow ? (b.y < a.y ? b : a) : (b.y > a.y ? b : a)));
  }

  // the Xbox Series pad has a Share button between View and Menu (a bit lower); the source model predates it.
  // Built like the real one: a flat horizontal pill, sized from the View button, same plastic as View/Menu.
  _addShare(model, body) {
    const view = this.parts.VIEW, menu = this.parts.MENU, guide = this.parts.XBOX;
    if (!view || !menu) return;
    model.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(model.matrixWorld).invert();
    const boxIn = node => {
      const b = new THREE.Box3(), v = new THREE.Vector3();
      node.traverse(o => {
        if (!o.isMesh) return;
        const m = inv.clone().multiply(o.matrixWorld), pos = o.geometry.attributes.position;
        for (let i = 0; i < pos.count; i++) b.expandByPoint(v.fromBufferAttribute(pos, i).applyMatrix4(m));
      });
      return b;
    };
    const vb = boxIn(view.node), mb = boxIn(menu.node);
    const vc = vb.getCenter(new THREE.Vector3()), mc = mb.getCenter(new THREE.Vector3());
    const D = Math.min(vb.max.x - vb.min.x, vb.max.z - vb.min.z);           // View button diameter
    const gz = guide ? boxIn(guide.node).getCenter(new THREE.Vector3()).z : vc.z - D * 3;
    const down = Math.sign(vc.z - gz) || 1;                                     // away from the Xbox button
    const cx = (vc.x + mc.x) / 2, cz = (vc.z + mc.z) / 2 + down * D * 0.32;
    const surf = this._surface(model, body, cx, cz);
    if (!surf) return;
    const W = D * 1.02, H = D * 0.6, r = H / 2;
    const sh = new THREE.Shape();
    sh.moveTo(-W / 2 + r, -r);
    sh.lineTo(W / 2 - r, -r);
    sh.absarc(W / 2 - r, 0, r, -Math.PI / 2, Math.PI / 2, false);
    sh.lineTo(-W / 2 + r, r);
    sh.absarc(-W / 2 + r, 0, r, Math.PI / 2, Math.PI * 1.5, false);
    const rise = Math.max(D * 0.18, Math.min(vb.max.y - surf.y - D * 0.05, D * 0.32));   // a bit lower than View/Menu
    const bevel = Math.min(H * 0.16, rise * 0.45);
    const g = new THREE.ExtrudeGeometry(sh, { depth: rise - bevel, bevelEnabled: true, bevelThickness: bevel,
      bevelSize: bevel * 0.8, bevelSegments: 4, curveSegments: 24 });
    g.rotateX(-Math.PI / 2);                    // extrude along +Y (out of the face)
    g.translate(0, D * 0.06, 0);               // sits slightly in the shell, no gap at the edge
    const src = view.mats.find(m => m.name !== 'glyph') || view.mats[0];
    const mat = src ? src.clone() : new THREE.MeshPhysicalMaterial({ color: 0x15161b, roughness: 0.4 });
    if (mat.map) { mat.map = null; mat.needsUpdate = true; }
    const m = new THREE.Mesh(g, mat);
    const node = new THREE.Group();
    node.name = 'btn_share';
    node.position.set(cx, surf.y - D * 0.08, cz);
    node.add(m);
    model.add(node);
    this._addPart('SHARE', node);
    this.parts.SHARE.pressDepth = rise * 0.45;   // flat button: a short travel, it must not vanish in the shell
  }

  // Elite: four paddles on the back of the grips
  _addPaddles(model, body) {
    const mat = new THREE.MeshPhysicalMaterial({ color: GUNMETAL.color, metalness: GUNMETAL.metalness, roughness: GUNMETAL.roughness, clearcoat: 0.4 });
    // flat metal plate (teardrop) like the Elite Series 2 paddles
    const sh = new THREE.Shape();
    sh.moveTo(0, -30);
    sh.bezierCurveTo(12, -30, 14, -8, 11, 12);
    sh.bezierCurveTo(9, 26, 4, 32, 0, 32);
    sh.bezierCurveTo(-4, 32, -9, 26, -11, 12);
    sh.bezierCurveTo(-14, -8, -12, -30, 0, -30);
    const geo = new THREE.ExtrudeGeometry(sh, { depth: 2, bevelEnabled: true, bevelThickness: 1.2, bevelSize: 1.2, bevelSegments: 3, curveSegments: 18 });
    geo.scale(1.3, 1.3, 1);
    geo.rotateX(Math.PI / 2);                 // plate in the x/z plane, thickness towards -y (away from the face)
    model.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(model.matrixWorld).invert();
    const spots = { P1: [150, 30], P2: [185, 120], P3: [-150, 30], P4: [-185, 120] };
    for (const [name, [x, z]] of Object.entries(spots)) {
      const o = new THREE.Vector3(x, -900, z).applyMatrix4(model.matrixWorld);
      const d = new THREE.Vector3(0, 1, 0).transformDirection(model.matrixWorld);
      const hit = new THREE.Raycaster(o, d).intersectObject(body, true)[0];
      if (!hit) continue;
      const pt = hit.point.clone().applyMatrix4(inv);
      // outward surface normal in model space
      const n = hit.face.normal.clone().transformDirection(hit.object.matrixWorld).transformDirection(inv).normalize();
      if (n.y > 0) n.negate();
      const node = new THREE.Group();
      node.name = name;
      node.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), n);
      node.position.copy(pt).addScaledVector(n, 1.5);
      const m = new THREE.Mesh(geo, mat);
      m.rotation.y = Math.sign(x) * 0.3;
      node.add(m);
      model.add(node);
      this._addPart(name, node);
    }
  }


  // ---------------- state ----------------
  /** colors: part -> 'on'|'orange'|'blue'|null ; axes: {lx,ly,rx,ry,lt,rt} (triggers 0..1) */
  update(colors, axes) {
    this._colors = colors; this._axes = axes;
    const orbiting = !!axes.orbit;
    this._pressT ||= {};
    if (orbiting) this._orbitedLB = true;
    const dir = ['UP', 'DOWN', 'LEFT', 'RIGHT'].find(d => colors[d]);
    const c = { ...colors, DPAD: dir ? colors[dir] : null };
    const now = performance.now();
    for (const [name, p] of Object.entries(this.parts)) {
      if (p.arms) {      // D-pad: light only the pressed arm(s)
        for (const [d, ms] of Object.entries(p.arms)) {
          const dc = c[d] || (this._hint === name ? 'hint' : null);
          for (const m of ms) {
            const hex = dc ? GLOW[dc] : 0;
            if (m.emissive.getHex() !== hex) {
              m.emissive.setHex(hex);
              m.emissiveIntensity = dc === 'hint' ? 0.22 : dc === 'blue' ? 0.6 : 0.78;
              this._dirty = true;
            }
          }
        }
      }
      const col = p.arms ? null : c[name] || (this._hint === name ? 'hint' : null);
      if (name === 'XBOX' && col !== p.color) {
        // Xbox / PS button: the glowing logo changes colour, the button itself stays dark
        p.color = col;
        const logos = p.mats.filter(m => m.name === 'guide_logo');
        if (!p.logoBase) p.logoBase = logos.map(m => m.emissive.getHex());
        if (!p.logoCol) p.logoCol = logos.map(m => m.color.getHex());
        logos.forEach((m, i) => {
          m.color.setHex(col ? GLOW[col] : p.logoCol[i]);
          m.emissive.setHex(col ? GLOW[col] : p.logoBase[i]);
        });
        if (p.glyph) {
          if (p.glyphBase === undefined) p.glyphBase = p.glyph.color.getHex();
          p.glyph.color.setHex(col ? GLOW[col] : p.glyphBase);
        }
        if (!logos.length && !p.glyph) {
          for (const m of p.mats) { m.emissive.setHex(col ? GLOW[col] : 0); m.emissiveIntensity = 0.78; }
        }
        this._dirty = true;
      }
      if (name !== 'XBOX' && col !== p.color) {
        p.color = col;
        for (const m of p.mats) {
          m.emissive.setHex(col ? GLOW[col] : 0x000000);
          m.emissiveIntensity = col === 'hint' ? 0.22 : col === 'blue' ? 0.6 : 0.78;
        }
        this._dirty = true;
      }
      const down = c[name] === 'on' || c[name] === 'orange';
      if (PRESS[name] || ((name === 'LS' || name === 'RS') && p.offset)) {
        const off = down ? -(p.pressDepth ?? 7) : 0;
        const tgt = name === 'LS' || name === 'RS' ? p.offset : p.group;
        const base = name === 'LS' || name === 'RS' ? p.base : p.home.y;
        if (tgt.position.y !== base + off) { tgt.position.y = base + off; this._dirty = true; }
      }
      if (name === 'LB' || name === 'RB' || name.startsWith('P')) this._rot(p, 'x', down ? (name.startsWith('P') ? -0.15 : 0.14) : 0);
      if (down && !this._held.has(name)) this._pressT[name] = now;
      // LB may be the start of "LB + right stick = turn": swing to the top only after a short hold without stick
      const lbWait = name === 'LB' && axes.lbTurn && (this._orbitedLB || now - (this._pressT.LB || now) < 450);
      if (name === 'LB' && !down) this._orbitedLB = false;
      if (down && p.zone !== 'front' && !orbiting && !lbWait) this._focus(p.zone, now);
      // a freshly pressed front control brings the front back right away
      if (orbiting) { /* camera is steered by hand (LB + right stick) */ }
      else if (down && p.zone === 'front' && !this._held.has(name)) this._toFront(now);
      else if (down && p.zone === 'front' && this._auto?.zone === 'front') this._auto.until = now + HOLD_MS;
      if (down) this._held.add(name); else this._held.delete(name);
    }
    const tilt = (p, x, y) => { if (p) { this._rot(p, 'x', -y * 0.32); this._rot(p, 'z', -x * 0.32); } };
    tilt(this.parts.LS, axes.lx || 0, axes.ly || 0);
    tilt(this.parts.RS, axes.rx || 0, axes.ry || 0);
    // moving a stick (it sits on the front) also swings the front back into view
    this._stickOn ||= {};
    const dt = Math.min(0.1, (now - (this._lastUpd || now)) / 1000);
    this._lastUpd = now;
    if (orbiting) {
      this._orbitBy(axes.rx || 0, axes.ry || 0, dt);
      this._stickOn.R = true;               // no "swing to front" when the stick is let go of
    }
    for (const [k, x, y] of orbiting ? [['L', axes.lx, axes.ly]] : [['L', axes.lx, axes.ly], ['R', axes.rx, axes.ry]]) {
      const on = Math.hypot(x || 0, y || 0) > 0.5;
      if (on && !this._stickOn[k]) this._toFront(now);
      else if (on && this._auto?.zone === 'front') this._auto.until = now + HOLD_MS;
      this._stickOn[k] = on;
    }
    const dp = this.parts.DPAD;
    if (dp) {
      const k = 0.13;
      this._rot(dp, 'x', c.UP ? -k : c.DOWN ? k : 0);
      this._rot(dp, 'z', c.RIGHT ? -k : c.LEFT ? k : 0);
    }
    for (const [n, v] of [['LT', axes.lt || 0], ['RT', axes.rt || 0]]) {
      const p = this.parts[n];
      if (!p) continue;
      this._rot(p, 'x', -v * 0.38);
      if (v > 0.06) this._focus(ZONE[n], now);
    }
  }

  _rot(p, axis, v) {
    if (Math.abs(p.group.rotation[axis] - v) > 1e-3) { p.group.rotation[axis] = v; this._dirty = true; }
  }

  // turn to the side of a part that is being pressed, come back when nothing there is held any more
  _focus(zone, now) {
    if (!this.autoFocus || this._interacting) return;
    if (this._auto && this._auto.zone === zone) { this._auto.until = now + HOLD_MS; return; }
    if (this._sees(zone)) return;            // already visible (e.g. the user picked this view)
    this._auto = { zone, until: now + HOLD_MS };
    this._tweenTo(zone);
  }

  // a front control was used: show the front (back to the user's own view if that shows the front)
  _toFront(now) {
    if (!this.autoFocus || this._interacting) return;
    if (this._auto?.zone === 'front') { this._auto.until = now + HOLD_MS; return; }
    const ownShowsFront = this.userView === 'front' || this.userView === 'top';
    if (this._auto) { this._auto = null; if (ownShowsFront) { this._tweenTo(this.userView); return; } }
    if (this._sees('front')) return;
    this._auto = { zone: 'front', until: now + HOLD_MS };
    this._tweenTo('front');
  }

  _sees(zone) {
    const d = this.camera.position.clone().sub(this.target).normalize();
    if (zone === 'top') return d.y > 0.72;
    if (zone === 'back') return d.z < -0.35 && Math.abs(d.x) < 0.5;
    if (zone === 'back_l' || zone === 'back_r') return d.dot(new THREE.Vector3(...VIEWS[zone]).normalize()) > 0.93;
    return d.z > 0.35 && d.y < 0.85;
  }

  highlight(name) {
    this._hint = name || null;
    this.update(this._colors, this._axes || {});
    const zone = ZONE[name] || 'front';
    if (name && !this._sees(zone)) this.view(zone, true);
    this.invalidate();
  }

  setAutoFocus(on) { this.autoFocus = on; if (!on && this._auto) { this._auto = null; this._tweenTo(this.userView); } }

  setXray(on) {
    this.xray = on;
    for (const m of this.bodyMats) {
      m.transparent = on; m.opacity = on ? 0.22 : 1; m.depthWrite = !on; m.needsUpdate = true;
    }
    this.invalidate();
  }

  setPip(on) { this.pip = on; this.invalidate(); }

  _fitDistance() {
    const vf = THREE.MathUtils.degToRad(this.camera.fov);
    const hf = 2 * Math.atan(Math.tan(vf / 2) * (this.camera.aspect || 1));
    return Math.max((WIDTH * 0.56) / Math.tan(hf / 2), (WIDTH * 0.5) / Math.tan(vf / 2), 22);
  }

  _viewPos(which, r) {
    return this.target.clone().add(new THREE.Vector3(...VIEWS[which]).normalize().multiplyScalar(r));
  }

  view(which, temporary = false) {
    if (!temporary) { this.userView = which; this._auto = null; }
    this._tweenTo(which);
  }

  _tweenTo(which) {
    const r = this._fitDistance() * (CLOSE[which] || 1);
    this.tween = { from: this.camera.position.clone(), to: this._viewPos(which, r), t0: performance.now(), dur: 750 };
    this.invalidate();
  }

  // turn the camera around the model by stick deflection (rad/s at full tilt), keeps the new view
  _orbitBy(x, y, dt) {
    const dz = v => Math.abs(v) < 0.15 ? 0 : (v - Math.sign(v) * 0.15) / 0.85;
    const dx = dz(x), dy = dz(y);
    this.tween = null; this._auto = null;
    if (!dx && !dy) return;
    const off = this.camera.position.clone().sub(this.target);
    const sph = new THREE.Spherical().setFromVector3(off);
    sph.theta -= dx * 2.4 * dt;
    sph.phi = THREE.MathUtils.clamp(sph.phi + dy * 1.8 * dt, 0.08, Math.PI - 0.08);
    this.camera.position.copy(this.target).add(off.setFromSpherical(sph));
    this.camera.lookAt(this.target);
    this._dirty = true;
  }

  _placeLights(cam) {
    const t = this.target;
    const v = this._lv || (this._lv = { back: new THREE.Vector3(), up: new THREE.Vector3(), right: new THREE.Vector3() });
    v.back.copy(t).sub(cam.position).normalize();                 // looking direction = "behind the model"
    v.up.set(0, 1, 0).applyQuaternion(cam.quaternion);
    v.right.set(1, 0, 0).applyQuaternion(cam.quaternion);
    const [a, b] = this.rims;
    a.position.copy(t).addScaledVector(v.back, 18).addScaledVector(v.up, 16).addScaledVector(v.right, -14);
    b.position.copy(t).addScaledVector(v.back, 18).addScaledVector(v.up, 10).addScaledVector(v.right, 16);
    this.headLight.position.copy(cam.position).addScaledVector(v.up, 8);
    for (const l of [a, b, this.headLight]) { l.target.position.copy(t); l.target.updateMatrixWorld(); }
  }

  _loop(now) {
    requestAnimationFrame(this._loop);
    if (this.paused || !this.host || !this.host.offsetParent) return;
    // window in the background (e.g. a game in front): at most ~10 frames per second, keeps the GPU free
    if (this.idle && now - (this._lastFrame || 0) < 100) return;
    this._lastFrame = now;
    if (this._auto && now > this._auto.until && !this.tween) {
      this._auto = null;
      this._tweenTo(this.userView);
    }
    if (this.tween) {
      const k = Math.min(1, (now - this.tween.t0) / this.tween.dur);
      const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
      const t = this.target;
      const a = this.tween.from.clone().sub(t), b = this.tween.to.clone().sub(t);
      const len = a.length() + (b.length() - a.length()) * e;
      // swing along the sphere (slerp) so the camera orbits instead of cutting through the model
      const qa = a.clone().normalize(), qb = b.clone().normalize();
      const ang = Math.acos(THREE.MathUtils.clamp(qa.dot(qb), -1, 1));
      let v;
      if (ang < 1e-4) v = qb;
      else if (Math.PI - ang < 1e-3) v = qa.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI * e);
      else v = qa.clone().multiplyScalar(Math.sin((1 - e) * ang) / Math.sin(ang)).add(qb.clone().multiplyScalar(Math.sin(e * ang) / Math.sin(ang)));
      this.camera.position.copy(t).add(v.normalize().multiplyScalar(len));
      this.camera.lookAt(t);
      if (k >= 1) this.tween = null;
      this._dirty = true;
    }
    if (this.controls.update() || this._interacting) this._dirty = true;
    if (!this._dirty) return;
    this._dirty = false;
    const r = this.renderer;
    const size = r.getSize(this._size || (this._size = new THREE.Vector2()));
    const w = size.x, h = size.y;
    r.setScissorTest(false);
    r.setViewport(0, 0, w, h);
    r.clear();
    this._placeLights(this.camera);
    r.render(this.scene, this.camera);
    if (this.pip) {
      const pw = Math.round(w * 0.28), ph = Math.round(pw * 0.75), m = Math.round(w * 0.015);
      this.pipCam.aspect = pw / ph;
      this.pipCam.updateProjectionMatrix();
      r.setScissorTest(true);
      r.setScissor(w - pw - m, m, pw, ph);
      r.setViewport(w - pw - m, m, pw, ph);
      r.setClearColor(0x17181b, 0.96);
      r.clear();
      this._placeLights(this.pipCam);
      r.render(this.scene, this.pipCam);
      r.setClearColor(0x000000, 0);
      r.setScissorTest(false);
    }
  }
}
