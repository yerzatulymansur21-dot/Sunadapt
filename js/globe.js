/* Realistic 3D globe: NASA Blue Marble texture, clouds, atmosphere, solar data points */
(function () {
  const box = document.getElementById('globe'); if (!box) return;
  const R = Math.PI / 180;
  const LEADERS = [
    ['Китай', 35, 105, 1200], ['США', 38, -97, 210], ['Индия', 22, 79, 135], ['Германия', 51, 10, 106], ['Япония', 36, 138, 92],
    ['Бразилия', -14, -51, 65], ['Испания', 40, -4, 45], ['Италия', 42, 12.5, 41], ['Австралия', -25, 134, 41], ['Франция', 46.5, 2.5, 31]];
  const PLACES = [
    ['Усть-Каменогорск', 49.95, 82.6, 'Наш расчёт: +37,7 % слежение, до +38 % в пасмурный день', true],
    ['Астана', 51.17, 71.45, 'Долгая снежная зима, много пасмурных дней'], ['Улан-Батор', 47.92, 106.9, 'Солнечно, снег и большие территории без сетей'],
    ['Новосибирск', 55.03, 82.93, 'Облачная зима и снег'], ['Харбин', 45.8, 126.5, 'Холодная снежная зима'],
    ['Калгари', 51.05, -114.07, 'Прерии: солнце и много снега'], ['Мюнхен', 48.14, 11.58, 'Лидер солнечной энергетики, но часто пасмурно'],
    ['Осло', 59.91, 10.75, 'Низкое Солнце, много рассеянного света']];

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  if (THREE.sRGBEncoding) renderer.outputEncoding = THREE.sRGBEncoding;
  box.prepend(renderer.domElement);
  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(32, 1, .1, 100); cam.position.set(0, 0, 4.4);
  scene.add(new THREE.AmbientLight(0xffffff, .55));
  const sunL = new THREE.DirectionalLight(0xffffff, 1.05); sunL.position.set(-3, 1.6, 3); scene.add(sunL);

  const tilt = new THREE.Group(); tilt.rotation.x = .42; scene.add(tilt);
  const spin = new THREE.Group(); tilt.add(spin);
  const L = new THREE.TextureLoader();
  const tex = f => { const t = L.load('img/' + f); if (THREE.sRGBEncoding) t.encoding = THREE.sRGBEncoding; t.anisotropy = 8; return t; };
  const earth = new THREE.Mesh(new THREE.SphereGeometry(1, 128, 128), new THREE.MeshPhongMaterial({
    map: tex('earth-blue-marble.jpg'), bumpMap: L.load('img/earth-topology.png'), bumpScale: .025,
    specularMap: L.load('img/earth-water.png'), specular: new THREE.Color(0x3a4a5a), shininess: 18 }));
  spin.add(earth);
  const clouds = new THREE.Mesh(new THREE.SphereGeometry(1.012, 96, 96), new THREE.MeshPhongMaterial({ map: L.load('img/clouds.png'), transparent: true, opacity: .32, depthWrite: false }));
  spin.add(clouds);
  // atmosphere glow (fresnel)
  const atmo = new THREE.Mesh(new THREE.SphereGeometry(1.16, 64, 64), new THREE.ShaderMaterial({
    vertexShader: 'varying vec3 vN;void main(){vN=normalize(normalMatrix*normal);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
    fragmentShader: 'varying vec3 vN;void main(){float i=pow(0.72-dot(vN,vec3(0,0,1.0)),3.0);gl_FragColor=vec4(0.36,0.68,1.0,1.0)*i;}',
    side: THREE.BackSide, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
  scene.add(atmo);

  const toVec = (lat, lon, r = 1) => { const p = (lon + 180) * R, t = lat * R; return new THREE.Vector3(-Math.cos(p) * Math.cos(t) * r, Math.sin(t) * r, Math.sin(p) * Math.cos(t) * r); };
  const hit = [];
  // glow sprite texture
  const gc = document.createElement('canvas'); gc.width = gc.height = 64; const gx = gc.getContext('2d');
  const rg = gx.createRadialGradient(32, 32, 0, 32, 32, 32); rg.addColorStop(0, 'rgba(255,255,255,1)'); rg.addColorStop(.3, 'rgba(255,255,255,.55)'); rg.addColorStop(1, 'rgba(255,255,255,0)');
  gx.fillStyle = rg; gx.fillRect(0, 0, 64, 64); const glowTex = new THREE.CanvasTexture(gc);
  const groups = { leaders: new THREE.Group(), places: new THREE.Group() }; spin.add(groups.leaders); spin.add(groups.places);
  const pulses = [];
  LEADERS.forEach(([n, lat, lon, gw]) => {
    const h = .05 + .38 * Math.sqrt(gw / 1200), base = toVec(lat, lon, 1.0);
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(.009, .016, h, 12).translate(0, h / 2, 0), new THREE.MeshBasicMaterial({ color: 0xFFC62B, transparent: true, opacity: .95 }));
    bar.position.copy(base); bar.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), base.clone().normalize()); groups.leaders.add(bar);
    const g = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xFFC62B, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    g.position.copy(toVec(lat, lon, 1 + h)); g.scale.setScalar(.09); groups.leaders.add(g);
    const s = new THREE.Mesh(new THREE.SphereGeometry(.05, 8, 8), new THREE.MeshBasicMaterial({ visible: false }));
    s.position.copy(toVec(lat, lon, 1 + h / 2)); s.userData = { t: n, d: '≈ ' + gw.toLocaleString('ru-RU') + ' ГВт солнечных электростанций', lat, lon, kind: 'leaders' };
    groups.leaders.add(s); hit.push(s);
  });
  PLACES.forEach(([n, lat, lon, d, main]) => {
    const c = main ? 0xFF6B4A : 0x6FD3FF, p = toVec(lat, lon, 1.004);
    const dot = new THREE.Mesh(new THREE.SphereGeometry(main ? .016 : .011, 12, 12), new THREE.MeshBasicMaterial({ color: c })); dot.position.copy(p); groups.places.add(dot);
    const ring = new THREE.Mesh(new THREE.RingGeometry(.02, .028, 32), new THREE.MeshBasicMaterial({ color: c, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
    ring.position.copy(p); ring.lookAt(p.clone().multiplyScalar(2)); groups.places.add(ring); pulses.push({ ring, ph: Math.random() * 2 });
    const s = new THREE.Mesh(new THREE.SphereGeometry(.04, 8, 8), new THREE.MeshBasicMaterial({ visible: false }));
    s.position.copy(p); s.userData = { t: n, d, lat, lon, kind: 'places' }; groups.places.add(s); hit.push(s);
  });

  // interaction
  const focus = (lat, lon) => { let ty = -(90 + lon) * R; while (ty - rotY > Math.PI) ty -= 2 * Math.PI; while (ty - rotY < -Math.PI) ty += 2 * Math.PI; target = { y: ty, x: Math.max(-.2, Math.min(.9, lat * R * .8)) }; auto = false; clearTimeout(autoT); autoT = setTimeout(() => auto = true, 6000); };
  let rotY = -(90 + 80) * R, rotX = .42, target = null, auto = true, autoT, drag = null, dist = 4.4;
  const el = renderer.domElement;
  el.addEventListener('pointerdown', e => { drag = [e.clientX, e.clientY]; target = null; auto = false; clearTimeout(autoT); el.setPointerCapture(e.pointerId); box.style.cursor = 'grabbing'; });
  el.addEventListener('pointermove', e => {
    if (drag) { rotY += (e.clientX - drag[0]) * .005; rotX = Math.max(-.6, Math.min(1.1, rotX + (e.clientY - drag[1]) * .004)); drag = [e.clientX, e.clientY]; }
    pick(e);
  });
  el.addEventListener('pointerup', () => { drag = null; box.style.cursor = 'grab'; autoT = setTimeout(() => auto = true, 5000); });
  el.addEventListener('pointerleave', () => tip.style.opacity = 0);
  el.addEventListener('wheel', e => { e.preventDefault(); dist = Math.max(2.6, Math.min(6, dist * (1 + e.deltaY * .001))); }, { passive: false });
  el.style.touchAction = 'pan-y';
  const tip = box.querySelector('.gtip'), ray = new THREE.Raycaster(), mouse = new THREE.Vector2();
  function pick(e) {
    const r = el.getBoundingClientRect(); mouse.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1);
    ray.setFromCamera(mouse, cam);
    const vis = hit.filter(h => groups[h.userData.kind].visible);
    const ints = ray.intersectObjects(vis.concat([earth]));
    const f = ints[0];
    if (f && f.object !== earth) { const u = f.object.userData; tip.innerHTML = `<b>${u.t}</b>${u.d}`; tip.style.left = Math.min(r.width - 260, e.clientX - r.left + 14) + 'px'; tip.style.top = (e.clientY - r.top - 50) + 'px'; tip.style.opacity = 1; el.style.cursor = 'pointer'; }
    else { tip.style.opacity = 0; el.style.cursor = drag ? 'grabbing' : 'grab'; }
  }
  // side list
  const list = document.getElementById('glist');
  function fillList(kind) {
    groups.leaders.visible = kind !== 'places'; groups.places.visible = kind !== 'leaders';
    const rows = kind === 'places' ? PLACES.map(p => [p[0], p[1], p[2], p[4] ? '★' : '']) : LEADERS.map(p => [p[0], p[1], p[2], p[3].toLocaleString('ru-RU') + ' ГВт']);
    list.innerHTML = rows.map((r, i) => `<li data-i="${i}"><span>${i + 1}. ${r[0]}</span><b>${r[3]}</b></li>`).join('');
    list.querySelectorAll('li').forEach(li => li.onclick = () => { list.querySelectorAll('li').forEach(x => x.classList.remove('on')); li.classList.add('on'); const r = rows[+li.dataset.i]; focus(r[1], r[2]); });
  }
  document.querySelectorAll('#gtabs button').forEach(b => b.onclick = () => { document.querySelectorAll('#gtabs button').forEach(x => x.classList.remove('on')); b.classList.add('on'); fillList(b.dataset.k); });
  fillList('leaders');

  function resize() { const w = box.clientWidth, h = box.clientHeight; renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }
  addEventListener('resize', resize); resize();
  let last = performance.now(), t = 0;
  (function loop(n) {
    const dt = Math.min(.05, (n - last) / 1000); last = n; t += dt;
    if (target) { rotY += (target.y - rotY) * Math.min(1, dt * 3); rotX += (target.x - rotX) * Math.min(1, dt * 3); }
    else if (auto && !drag) rotY += dt * .07;
    spin.rotation.y = rotY; tilt.rotation.x = rotX; clouds.rotation.y += dt * .012;
    cam.position.z += (dist - cam.position.z) * Math.min(1, dt * 4);
    pulses.forEach(p => { const k = ((t + p.ph) % 2) / 2; p.ring.scale.setScalar(1 + k * 2.4); p.ring.material.opacity = (1 - k) * .9; });
    renderer.render(scene, cam); requestAnimationFrame(loop);
  })(last);
})();
