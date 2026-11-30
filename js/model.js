/* Model page: KaTeX render, live values, charts */
document.querySelectorAll('[data-tex]').forEach(e => katex.render(e.dataset.tex, e, { displayMode: true, throwOnError: false }));
Chart.defaults.font.family = 'Inter,system-ui,sans-serif'; Chart.defaults.color = '#4B5A6B';
const baseOpt = (yt, xt) => ({ responsive: true, maintainAspectRatio: false, animation: { duration: 500 }, interaction: { mode: 'index', intersect: false },
  plugins: { legend: { display: false } }, scales: { x: { grid: { display: false }, title: { display: !!xt, text: xt } }, y: { grid: { color: '#EEF1F5' }, title: { display: !!yt, text: yt } } } });
const monthsLbl = ['янв', 'фев', 'мар', 'апр', 'май', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
const days = [...Array(365).keys()].map(i => i + 1);
const yearDecl = days.map(N => Solar.position(N, 720, 0, 75, 5).decl);
const yearEt = days.map(N => Solar.position(N, 720, 0, 75, 5).Et);
const dayLbl = days.map(N => { const d = new Date(2026, 0, N); return d.getDate() === 1 ? monthsLbl[d.getMonth()] : ''; });
const marker = { label: 'сейчас', data: [], pointRadius: 7, pointBackgroundColor: '#FFC62B', pointBorderColor: '#0E1B2C', showLine: false };
const cDecl = new Chart($('chartDecl'), { type: 'line', data: { labels: dayLbl, datasets: [{ data: yearDecl, borderColor: '#2F7DE1', borderWidth: 2.5, pointRadius: 0, fill: { target: 'origin', above: 'rgba(79,179,242,.12)', below: 'rgba(79,179,242,.12)' } }, { ...marker, data: [] }] }, options: baseOpt('δ, °') });
const cEt = new Chart($('chartEt'), { type: 'line', data: { labels: dayLbl, datasets: [{ data: yearEt, borderColor: '#0E2A47', borderWidth: 2.5, pointRadius: 0, fill: { target: 'origin', above: 'rgba(255,198,43,.18)', below: 'rgba(14,42,71,.08)' } }, { ...marker, data: [] }] }, options: baseOpt('Eₜ, мин') });
[cDecl, cEt].forEach(c => { c.options.scales.x.ticks = { autoSkip: false, maxRotation: 0 }; c.update(); });

function update() {
  const [y, mo, d] = $('mDate').value.split('-').map(Number), [h, m] = $('mTime').value.split(':').map(Number);
  const lat = +$('mLat').value, lon = +$('mLon').value, tz = +$('mTz').value;
  const N = Solar.dayOfYear(y, mo, d), p = Solar.position(N, h * 60 + m, lat, lon, tz);
  $('lg').textContent = fmt(p.gamma, 3) + ' рад'; $('lN').textContent = N;
  $('ld').textContent = fmt(p.decl, 2) + '°'; $('le').textContent = fmt(p.Et, 2) + ' мин';
  const tsH = ((p.ts % 1440) + 1440) % 1440; $('lts').textContent = String(Math.floor(tsH / 60)).padStart(2, '0') + ':' + String(Math.floor(tsH % 60)).padStart(2, '0');
  $('lw').textContent = fmt(p.omega) + '°'; $('lz').textContent = fmt(p.zenith) + '°'; $('lh').textContent = fmt(p.elev) + '°';
  $('lA').textContent = fmt(p.azimuth) + '°'; $('lN2').textContent = fmt(p.noaaPrinted) + '°';
  let e = Math.abs(p.azimuth - p.noaaPrinted); e = Math.min(e, 360 - e); $('lErr').textContent = fmt(e) + '°';
  cDecl.data.datasets[1].data = days.map(n => n === N ? yearDecl[n - 1] : null); cDecl.update('none');
  cEt.data.datasets[1].data = days.map(n => n === N ? yearEt[n - 1] : null); cEt.update('none');
}
['mDate', 'mTime', 'mLat', 'mLon', 'mTz'].forEach(i => $(i).addEventListener('input', update));
$('mNow').onclick = () => { const n = new Date(); const tz = +$('mTz').value; const l = new Date(n.getTime() + (tz * 60 + n.getTimezoneOffset()) * 6e4);
  $('mDate').value = `${l.getFullYear()}-${String(l.getMonth() + 1).padStart(2, '0')}-${String(l.getDate()).padStart(2, '0')}`;
  $('mTime').value = `${String(l.getHours()).padStart(2, '0')}:${String(l.getMinutes()).padStart(2, '0')}`; update(); };
update();

/* beta' interactive: Gh normalised to 1, kd = D/Gh */
let rho = 0.2;
const kdArr = [...Array(101).keys()];
const cBeta = new Chart($('chartBeta'), { type: 'line', data: { labels: kdArr.map(k => k % 20 === 0 ? k + '%' : ''), datasets: [
  { label: 'β′', data: [], borderColor: '#2F7DE1', borderWidth: 3, pointRadius: 0 }, { label: 'сейчас', data: [], pointRadius: 7, pointBackgroundColor: '#FFC62B', pointBorderColor: '#0E1B2C', showLine: false }] },
  options: { ...baseOpt('β′, °', 'доля рассеянного света'), scales: { x: { grid: { display: false }, ticks: { autoSkip: false, maxRotation: 0 }, title: { display: true, text: 'доля рассеянного света' } }, y: { min: 0, max: 90, grid: { color: '#EEF1F5' }, title: { display: true, text: 'β′, °' } } } } });
function beta(kd, h) {
  const zr = (90 - h) * Solar.R, c = Math.cos(zr), B = (1 - kd) / Math.max(c, .02), D = kd, Gh = 1;
  const b = Solar.optTilt(B, D, Gh, 90 - h, rho);
  const G = bt => B * Math.max(0, Math.cos(zr - bt * Solar.R)) + D * (1 + Math.cos(bt * Solar.R)) / 2 + rho * Gh * (1 - Math.cos(bt * Solar.R)) / 2;
  return { b, gain: G(b) / G(90 - h) - 1 };
}
function upBeta() {
  const kd = $('kd').value / 100, h = +$('hs').value;
  $('kdV').textContent = Math.round(kd * 100) + ' %'; $('hV').textContent = h + '°';
  const r = beta(kd, h); $('bV').textContent = fmt(r.b) + '°'; $('bS').textContent = fmt(90 - h) + '°'; $('gV').textContent = '+' + fmt(r.gain * 100) + ' %';
  cBeta.data.datasets[0].data = kdArr.map(k => beta(k / 100, h).b);
  cBeta.data.datasets[1].data = kdArr.map(k => k === Math.round(kd * 100) ? r.b : null); cBeta.update('none');
}
['kd', 'hs'].forEach(i => $(i).addEventListener('input', upBeta));
segInit('rhoSeg', d => { rho = +d.r; upBeta(); });
upBeta();
