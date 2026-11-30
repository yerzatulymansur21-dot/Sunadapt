/* Interactive simulator */
const PMAX = 7.9;
let rho = 0.2, mode = 'adapt', playing = false;
const T = Tracker3D.create($('view'), { arrows: true, compass: true, th: .75, ph: 1.08, rad: 12, target: [0, 1.5, 0], sunR: 4.4, autoSpin: 0 });
$('reset').onclick = () => T.reset();
Chart.defaults.font.family = 'Inter,system-ui,sans-serif'; Chart.defaults.color = '#4B5A6B';
const hours = [...Array(97).keys()].map(i => i * 15);
const hLbl = hours.map(m => m % 180 === 0 ? String(m / 60).padStart(2, '0') + ':00' : '');
const lineOpt = (yt, extra = {}) => ({ responsive: true, maintainAspectRatio: false, animation: false, interaction: { mode: 'index', intersect: false },
  plugins: { legend: { position: 'bottom', labels: { boxWidth: 12, usePointStyle: true } } },
  scales: { x: { grid: { display: false }, ticks: { autoSkip: false, maxRotation: 0 } }, y: { grid: { color: '#EEF1F5' }, title: { display: true, text: yt }, ...extra } } });
const now = { label: 'сейчас', data: [], pointRadius: 6, pointBackgroundColor: '#FFC62B', pointBorderColor: '#0E1B2C', showLine: false };
const cAng = new Chart($('cAng'), { type: 'line', data: { labels: hLbl, datasets: [
  { label: 'Высота Солнца h', data: [], borderColor: '#FFC62B', backgroundColor: 'rgba(255,198,43,.15)', fill: true, borderWidth: 2.5, pointRadius: 0 },
  { label: 'θ неподвижной', data: [], borderColor: '#8A97A6', borderWidth: 2.5, pointRadius: 0, borderDash: [6, 5] },
  { label: 'θ адаптивной', data: [], borderColor: '#2F7DE1', borderWidth: 2.5, pointRadius: 0 }, { ...now }] }, options: lineOpt('градусы', { min: 0, max: 90 }) });
const cPow = new Chart($('cPow'), { type: 'line', data: { labels: hLbl, datasets: [
  { label: 'Неподвижная', data: [], borderColor: '#8A97A6', borderWidth: 2.5, pointRadius: 0, borderDash: [6, 5] },
  { label: 'Слежение', data: [], borderColor: '#0E2A47', borderWidth: 2.5, pointRadius: 0 },
  { label: 'Адаптивная', data: [], borderColor: '#2F7DE1', backgroundColor: 'rgba(79,179,242,.15)', fill: true, borderWidth: 3, pointRadius: 0 }, { ...now }] }, options: lineOpt('Вт', { min: 0 }) });
const cEn = new Chart($('cEn'), { type: 'bar', data: { labels: ['Неподвижная', 'Слежение', 'Адаптивная'], datasets: [
  { label: 'Энергия панели', data: [], backgroundColor: ['#D5DCE5', '#9DB4CF', '#9CCFF5'], borderRadius: 8 },
  { label: 'Чистая энергия', data: [], backgroundColor: ['#8A97A6', '#0E2A47', '#2F7DE1'], borderRadius: 8 }] },
  options: { responsive: true, maintainAspectRatio: false, animation: { duration: 300 }, plugins: { legend: { position: 'bottom', labels: { boxWidth: 12 } } }, scales: { x: { grid: { display: false } }, y: { grid: { color: '#EEF1F5' }, title: { display: true, text: 'Вт·ч за день' }, min: 0 } } } });

function inputs() {
  const [y, mo, d] = $('date').value.split('-').map(Number);
  return { N: Solar.dayOfYear(y, mo, d), lat: +$('lat').value, lon: +$('lon').value, tz: +$('tz').value, t: +$('time').value,
    c: $('cloud').value / 100, beta: +$('beta').value, ap: +$('ap').value, pc: $('pc').value / 100, em: $('em').value / 10, eps: +$('eps').value };
}
function state(I, min) {
  const p = Solar.position(I.N, min, I.lat, I.lon, I.tz);
  if (p.elev <= 0) return { p, up: false, PF: 0, PT: 0, PA: 0, incF: 90, incA: 90, bA: 0 };
  const s = Solar.sky(p.elev, I.c);
  const bA = Solar.optTilt(s.B, s.D, s.Gh, p.zenith, rho);
  const GF = Solar.poa(s, p.zenith, p.azimuth, I.beta, I.ap, rho);
  const GT = Solar.poa(s, p.zenith, p.azimuth, p.zenith, p.azimuth, rho);
  const GA = Solar.poa(s, p.zenith, p.azimuth, bA, p.azimuth, rho);
  const inc = (b, a) => Math.acos(Math.max(-1, Math.min(1, Solar.cosInc(p.zenith, p.azimuth, b, a)))) / Solar.R;
  return { p, up: true, s, bA, PF: PMAX * GF / 1000, PT: PMAX * GT / 1000, PA: PMAX * GA / 1000, incF: inc(I.beta, I.ap), incA: inc(bA, p.azimuth) };
}
const hm = m => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(Math.floor(m % 60)).padStart(2, '0');
let dayKey = '';
function daily(I) {
  const key = [I.N, I.lat, I.lon, I.tz, I.c, I.beta, I.ap, rho, I.pc, I.em, I.eps].join();
  if (key === dayKey) return; dayKey = key;
  const S = hours.map(m => state(I, m));
  cAng.data.datasets[0].data = S.map(x => x.up ? x.p.elev : null);
  cAng.data.datasets[1].data = S.map(x => x.up ? Math.min(90, x.incF) : null);
  cAng.data.datasets[2].data = S.map(x => x.up ? Math.min(90, x.incA) : null);
  cPow.data.datasets[0].data = S.map(x => x.PF); cPow.data.datasets[1].data = S.map(x => x.PT); cPow.data.datasets[2].data = S.map(x => x.PA);
  // minute-step energy simulation with turning rules
  let EF = 0, ET = 0, EA = 0, nT = 0, nA = 0, dayMin = 0, posT = null, posA = null;
  const angDiff = (a, b) => { // angle between two panel normals (az, tilt)
    const n = (az, t) => [Math.sin(t * Solar.R) * Math.sin(az * Solar.R), Math.cos(t * Solar.R), -Math.sin(t * Solar.R) * Math.cos(az * Solar.R)];
    const u = n(...a), v = n(...b); return Math.acos(Math.max(-1, Math.min(1, u[0] * v[0] + u[1] * v[1] + u[2] * v[2]))) / Solar.R; };
  for (let m = 0; m < 1440; m++) {
    const x = state(I, m); if (!x.up) continue; dayMin++;
    EF += x.PF / 60;
    const tgtT = [x.p.azimuth, x.p.zenith];
    if (!posT || angDiff(posT, tgtT) > 0.25) { posT = tgtT; nT++; }
    if (!posA || m % 10 === 0) { const tgtA = [x.p.azimuth, x.bA]; if (!posA || angDiff(posA, tgtA) > I.eps) { posA = tgtA; nA++; } }
    const G = (pos) => Solar.poa(x.s, x.p.zenith, x.p.azimuth, pos[1], pos[0], rho) * PMAX / 1000;
    ET += G(posT) / 60; EA += G(posA) / 60;
  }
  const ctrl = I.pc * dayMin / 60;
  const netT = ET - ctrl - nT * I.em / 3600, netA = EA - ctrl - nA * I.em / 3600;
  cEn.data.datasets[0].data = [EF, ET, EA]; cEn.data.datasets[1].data = [EF, Math.max(0, netT), Math.max(0, netA)]; cEn.update();
  const pct = (a, b) => (b > 0 ? (a >= b ? '+' : '') + fmt((a / b - 1) * 100) + ' %' : '—');
  $('enLive').innerHTML = `<div>Неподвижная<b>${fmt(EF, 1)} Вт·ч</b></div><div>Слежение, чистая<b>${fmt(netT, 1)} Вт·ч</b>${nT} поворотов</div><div>Адаптивная, чистая<b style="color:var(--sky)">${fmt(netA, 1)} Вт·ч</b>${nA} поворотов</div><div>Адаптивная к неподвижной<b>${pct(netA, EF)}</b></div><div>Адаптивная к слежению<b>${pct(netA, netT)}</b></div>`;
}
function update() {
  const I = inputs();
  $('timeV').textContent = hm(I.t); $('cloudV').textContent = Math.round(I.c * 100) + ' %';
  $('betaV').textContent = I.beta + '°';
  const dirs = { 0: 'север', 90: 'восток', 180: 'юг', 270: 'запад' }; $('apV').textContent = I.ap + '°' + (dirs[I.ap] ? ' (' + dirs[I.ap] + ')' : '');
  $('pcV').textContent = fmt(I.pc, 2) + ' Вт'; $('emV').textContent = fmt(I.em, 1) + ' Дж'; $('epsV').textContent = I.eps + '°';
  daily(I);
  const x = state(I, I.t);
  T.setSun(x.p.azimuth, x.p.elev);
  if (mode === 'fixed') T.setPanel(I.ap, I.beta); else if (x.up) T.setPanel(x.p.azimuth, x.bA); else T.setPanel(180, 0);
  $('modeP').textContent = mode === 'fixed' ? 'Неподвижная панель' : 'Адаптивный режим';
  $('rElev').textContent = fmt(x.p.elev) + '°'; $('rAz').textContent = fmt(x.p.azimuth) + '°';
  $('rIncF').textContent = x.up ? fmt(x.incF) + '°' : '—'; $('rBeta').textContent = x.up ? fmt(x.bA) + '°' : 'сон';
  $('pF').innerHTML = fmt(x.PF, 2) + '<small>Вт</small>'; $('pT').innerHTML = fmt(x.PT, 2) + '<small>Вт</small>'; $('pA').innerHTML = fmt(x.PA, 2) + '<small>Вт</small>';
  $('incP').textContent = x.up ? fmt(mode === 'fixed' ? x.incF : x.incA) + '°' : '—';
  $('powP').textContent = fmt(mode === 'fixed' ? x.PF : x.PA, 2) + ' Вт';
  const idx = Math.round(I.t / 15);
  cAng.data.datasets[3].data = hours.map((m, i) => i === idx && x.up ? x.p.elev : null); cAng.update('none');
  cPow.data.datasets[3].data = hours.map((m, i) => i === idx ? x.PA : null); cPow.update('none');
  // sun arc
  const arc = []; for (let m = 0; m < 1440; m += 8) { const p = Solar.position(I.N, m, I.lat, I.lon, I.tz); arc.push([p.azimuth, p.elev]); } T.setArc(arc);
}
['lat', 'lon', 'tz', 'date', 'time', 'cloud', 'beta', 'ap', 'pc', 'em', 'eps'].forEach(i => $(i).addEventListener('input', update));
$('place').addEventListener('change', e => { if (e.target.value === 'custom') { $('lat').focus(); return; } const [a, b, c] = e.target.value.split(','); $('lat').value = a; $('lon').value = b; $('tz').value = c; update(); });
segInit('rhoSeg', d => { rho = +d.r; update(); });
segInit('modeSeg', d => { mode = d.m; update(); });
$('now').onclick = () => { const n = new Date(), tz = +$('tz').value, l = new Date(n.getTime() + (tz * 60 + n.getTimezoneOffset()) * 6e4);
  $('date').value = `${l.getFullYear()}-${String(l.getMonth() + 1).padStart(2, '0')}-${String(l.getDate()).padStart(2, '0')}`; $('time').value = l.getHours() * 60 + l.getMinutes(); rangeFill(); update(); };
$('play').onclick = () => { playing = !playing; $('play').textContent = playing ? '❚❚ Пауза' : '▶ Прогнать день'; if (playing && +$('time').value > 1250) $('time').value = 240; };
let acc = 0;
T.onFrame = dt => { if (!playing) return; acc += dt * 60; if (acc < 3) return; const r = $('time'); let v = +r.value + Math.round(acc); acc = 0;
  if (v > 1380) { playing = false; $('play').textContent = '▶ Прогнать день'; v = 1380; } r.value = v; r.style.setProperty('--p', v / 1439 * 100 + '%'); update(); };
update();
