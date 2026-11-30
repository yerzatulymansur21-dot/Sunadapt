/* Shared UI helpers and 3D tracker model */
const $ = id => document.getElementById(id);
const fmt = (x, d = 1) => (Math.abs(x) < 1e-9 ? 0 : x).toFixed(d).replace('.', ',').replace('-', '−');

function navInit() {
  const b = document.querySelector('.burger'), l = document.querySelector('.nav .links');
  if (b) b.onclick = () => l.classList.toggle('open');
}
function rangeFill(root = document) {
  root.querySelectorAll('input[type=range]').forEach(r => {
    const set = () => r.style.setProperty('--p', (r.value - r.min) / (r.max - r.min) * 100 + '%');
    set(); r.addEventListener('input', set);
  });
}
function revealInit() {
  const els = [...document.querySelectorAll('.reveal')];
  const check = () => els.forEach(e => {
    if (e.classList.contains('on')) return;
    const b = e.getBoundingClientRect();
    if (b.top < innerHeight * 0.92 && b.bottom > 0) { e.classList.add('on'); e.dispatchEvent(new Event('shown')); }
  });
  addEventListener('scroll', check, { passive: true }); addEventListener('resize', check); setTimeout(check, 60);
}
function counters() {
  document.querySelectorAll('[data-count]').forEach(c => {
    const host = c.closest('.reveal') || c;
    host.addEventListener('shown', () => {
      const to = +c.dataset.count, dec = (c.dataset.dec ? +c.dataset.dec : (to % 1 ? 1 : 0)), t0 = performance.now();
      const tick = n => { const p = Math.min(1, (n - t0) / 1300); c.textContent = (c.dataset.pre || '') + fmt(to * (1 - Math.pow(1 - p, 3)), dec) + (c.dataset.suf || ''); if (p < 1) requestAnimationFrame(tick); };
      requestAnimationFrame(tick);
    }, { once: true });
  });
}
function segInit(id, cb) {
  const s = $(id); if (!s) return;
  s.querySelectorAll('button').forEach(b => b.addEventListener('click', () => {
    s.querySelectorAll('button').forEach(x => x.classList.remove('on')); b.classList.add('on'); cb(b.dataset);
  }));
}
document.addEventListener('DOMContentLoaded', () => { navInit(); rangeFill(); revealInit(); counters(); });

/* ---------- 3D tracker (Three.js) ----------
   Axes: y up, north = −z, east = +x.  */
const Tracker3D = (() => {
  const R = Math.PI / 180;
  function dirFrom(A, h) { return new THREE.Vector3(Math.sin(A * R) * Math.cos(h * R), Math.sin(h * R), -Math.cos(A * R) * Math.cos(h * R)); }

  function panelTexture() {
    const cv = document.createElement('canvas'); cv.width = cv.height = 1024; const c = cv.getContext('2d');
    c.fillStyle = '#d9dee6'; c.fillRect(0, 0, 1024, 1024);
    const n = 6, gap = 10, s = (1024 - gap * (n + 1)) / n;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const x = gap + i * (s + gap), y = gap + j * (s + gap);
      const g = c.createLinearGradient(x, y, x + s, y + s); g.addColorStop(0, '#24406E'); g.addColorStop(.5, '#16294A'); g.addColorStop(1, '#0E1C36');
      c.fillStyle = g; c.fillRect(x, y, s, s);
      c.strokeStyle = 'rgba(170,195,235,.28)'; c.lineWidth = 2;
      for (let k = 1; k < 3; k++) { c.beginPath(); c.moveTo(x + s * k / 3, y + 4); c.lineTo(x + s * k / 3, y + s - 4); c.stroke(); }
      c.strokeStyle = 'rgba(170,195,235,.07)'; c.lineWidth = 1;
      for (let k = 1; k < 14; k++) { c.beginPath(); c.moveTo(x + 3, y + s * k / 14); c.lineTo(x + s - 3, y + s * k / 14); c.stroke(); }
    }
    const t = new THREE.CanvasTexture(cv); t.anisotropy = 8; if (THREE.sRGBEncoding) t.encoding = THREE.sRGBEncoding; return t;
  }

  function create(container, opts = {}) {
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    if (THREE.sRGBEncoding) renderer.outputEncoding = THREE.sRGBEncoding;
    container.prepend(renderer.domElement);
    const scene = new THREE.Scene();
    if (opts.fog) scene.fog = new THREE.Fog(...opts.fog);
    const cam = new THREE.PerspectiveCamera(opts.fov || 32, 1, .1, 200);
    scene.add(new THREE.HemisphereLight(0xffffff, 0xb9c7d6, .85));
    const light = new THREE.DirectionalLight(0xfff3dc, 1.0); light.castShadow = true; light.shadow.mapSize.set(2048, 2048);
    Object.assign(light.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: .5, far: 40 }); light.shadow.radius = 4;
    scene.add(light); scene.add(light.target);

    // ground
    const ground = new THREE.Mesh(new THREE.CircleGeometry(opts.groundR || 7, 64), opts.shadowGround ? new THREE.ShadowMaterial({ opacity: .09 }) : new THREE.MeshStandardMaterial({ color: opts.groundColor || 0xF4F7FA, roughness: 1 }));
    ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
    if (opts.compass) {
      const ring = new THREE.Mesh(new THREE.RingGeometry(3.0, 3.04, 96), new THREE.MeshBasicMaterial({ color: 0xA8B6C6 }));
      ring.rotation.x = -Math.PI / 2; ring.position.y = .005; scene.add(ring);
    }

    const steel = new THREE.MeshStandardMaterial({ color: 0x23272E, roughness: .4, metalness: .55 });
    const steel2 = new THREE.MeshStandardMaterial({ color: 0x3A4048, roughness: .5, metalness: .4 });
    const add = (g, m, p, parent) => { const o = new THREE.Mesh(g, m); o.position.set(...p); o.castShadow = true; o.receiveShadow = true; (parent || scene).add(o); return o; };
    add(new THREE.CylinderGeometry(.55, .65, .08, 48), steel2, [0, .04, 0]);
    add(new THREE.CylinderGeometry(.07, .09, 1.5, 24), steel, [0, .8, 0]);
    const pan = new THREE.Group(); pan.position.y = 1.55; scene.add(pan);
    add(new THREE.BoxGeometry(.32, .2, .26), steel2, [0, 0, 0], pan);
    add(new THREE.BoxGeometry(.9, .05, .06), steel, [0, .1, 0], pan);
    const tilt = new THREE.Group(); tilt.position.y = .16; pan.add(tilt);
    add(new THREE.CylinderGeometry(.045, .045, .9, 16).rotateZ(Math.PI / 2), steel, [0, 0, 0], tilt);
    const pmat = new THREE.MeshStandardMaterial({ map: panelTexture(), roughness: .22, metalness: .5 });
    const frame = new THREE.MeshStandardMaterial({ color: 0xC9D1DB, roughness: .4, metalness: .7 });
    const panel = add(new THREE.BoxGeometry(2.2, .06, 1.6), [frame, frame, pmat, frame, frame, frame], [0, .08, 0], tilt);

    // normal arrow (panel direction) and sun arrow
    let nArrow = null, sArrow = null;
    if (opts.arrows) {
      nArrow = new THREE.ArrowHelper(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, .12, 0), 1.3, 0x2F7DE1, .22, .12); tilt.add(nArrow);
      sArrow = new THREE.ArrowHelper(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 1.71, 0), 1.3, 0xE5484D, .22, .12); scene.add(sArrow);
    }

    // sun
    const sun = new THREE.Mesh(new THREE.SphereGeometry(opts.sunSize || .32, 32, 32), new THREE.MeshBasicMaterial({ color: 0xFFC62B, fog: false }));
    const gc = document.createElement('canvas'); gc.width = gc.height = 128; const gx = gc.getContext('2d');
    const rg = gx.createRadialGradient(64, 64, 0, 64, 64, 64); rg.addColorStop(0, 'rgba(255,220,110,.95)'); rg.addColorStop(1, 'rgba(255,220,110,0)'); gx.fillStyle = rg; gx.fillRect(0, 0, 128, 128);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(gc), depthWrite: false, fog: false })); glow.scale.set(1.6, 1.6, 1); sun.add(glow);
    scene.add(sun);
    const arcLine = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineDashedMaterial({ color: 0xF2A516, dashSize: .15, gapSize: .12, transparent: true, opacity: .8 }));
    scene.add(arcLine);

    const SR = opts.sunR || 5, pivot = new THREE.Vector3(0, 1.71, 0);
    let curPan = Math.PI, curTilt = 0, tgtPan = Math.PI, tgtTilt = 0;

    function setSun(A, h) {
      const up = h > 0, d = dirFrom(A, Math.max(h, -2));
      sun.position.copy(d.clone().multiplyScalar(SR).add(pivot)); sun.visible = up;
      light.position.copy(d.clone().multiplyScalar(14)); light.intensity = up ? 1.0 : .25;
      if (sArrow) { sArrow.visible = up; sArrow.setDirection(d); }
    }
    function setPanel(Ap, beta) {
      // shortest rotation for azimuth
      let t = Math.PI - Ap * R; while (t - curPan > Math.PI) t -= 2 * Math.PI; while (t - curPan < -Math.PI) t += 2 * Math.PI;
      tgtPan = t; tgtTilt = beta * R;
    }
    function setArc(points) { // array of [A,h]
      const pts = points.filter(p => p[1] > 0).map(([A, h]) => dirFrom(A, h).multiplyScalar(SR).add(pivot));
      arcLine.geometry.dispose(); arcLine.geometry = new THREE.BufferGeometry().setFromPoints(pts); arcLine.computeLineDistances();
    }
    // orbit
    const o = { th: opts.th ?? .7, ph: opts.ph ?? 1.12, rad: opts.rad ?? 11, tgt: new THREE.Vector3(...(opts.target || [0, 1.6, 0])) };
    const place = () => { cam.position.set(o.tgt.x + o.rad * Math.sin(o.ph) * Math.sin(o.th), o.tgt.y + o.rad * Math.cos(o.ph), o.tgt.z + o.rad * Math.sin(o.ph) * Math.cos(o.th)); cam.lookAt(o.tgt); };
    let drag = null, pinch = 0, userMoved = false;
    const el = renderer.domElement;
    if (opts.orbit !== false) {
      el.addEventListener('pointerdown', e => { drag = [e.clientX, e.clientY]; userMoved = true; el.setPointerCapture(e.pointerId); el.style.cursor = 'grabbing'; });
      el.addEventListener('pointermove', e => { if (!drag) return; o.th -= (e.clientX - drag[0]) * .006; o.ph = Math.max(.35, Math.min(1.48, o.ph - (e.clientY - drag[1]) * .005)); drag = [e.clientX, e.clientY]; place(); });
      el.addEventListener('pointerup', () => { drag = null; el.style.cursor = 'grab'; });
      el.addEventListener('wheel', e => { e.preventDefault(); o.rad = Math.max(5, Math.min(22, o.rad * (1 + e.deltaY * .001))); place(); }, { passive: false });
      el.addEventListener('touchmove', e => { if (e.touches.length === 2) { e.preventDefault(); const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY); if (pinch) o.rad = Math.max(5, Math.min(22, o.rad * pinch / d)); pinch = d; place(); } }, { passive: false });
      el.addEventListener('touchend', () => pinch = 0);
      el.style.touchAction = 'pan-y';
    } else el.style.pointerEvents = 'none';

    function resize() { const w = container.clientWidth, h = container.clientHeight; renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }
    addEventListener('resize', resize); resize(); place();

    let last = performance.now(), onFrame = null;
    function loop(n) {
      const dt = Math.min(.05, (n - last) / 1000); last = n;
      if (onFrame) onFrame(dt);
      if (opts.autoSpin && !userMoved && !drag) { o.th += dt * opts.autoSpin; place(); }
      const k = Math.min(1, dt * (opts.speed || 5)); curPan += (tgtPan - curPan) * k; curTilt += (tgtTilt - curTilt) * k;
      pan.rotation.y = curPan; tilt.rotation.x = curTilt;
      renderer.render(scene, cam); requestAnimationFrame(loop);
    }
    requestAnimationFrame(loop);

    // project a world point to container px (for floating labels)
    function project(v) { const p = v.clone().project(cam); return [(p.x + 1) / 2 * container.clientWidth, (1 - p.y) / 2 * container.clientHeight]; }
    function panelPoint() { return tilt.localToWorld(new THREE.Vector3(.6, .12, .3)); }
    return { scene, cam, setSun, setPanel, setArc, project, panelPoint, sun, pivot,
      get tilt() { return curTilt / R; }, get panAz() { return ((Math.PI - curPan) / R % 360 + 360) % 360; },
      set onFrame(f) { onFrame = f; }, reset() { o.th = opts.th ?? .7; o.ph = opts.ph ?? 1.12; o.rad = opts.rad ?? 11; place(); } };
  }
  return { create, dirFrom };
})();
