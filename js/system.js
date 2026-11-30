/* Adaptive system page */
Chart.defaults.font.family = 'Inter,system-ui,sans-serif'; Chart.defaults.color = '#4B5A6B';
const LAT = 49.95, LON = 82.6, TZ = 5, N = Solar.dayOfYear(2026, 6, 21), RHO = 0.2;
const hm = m => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(Math.floor(m % 60)).padStart(2, '0');
let step = -1, lines = [];
function compute() {
  const c = $('c').value / 100, t = +$('t').value, dev = +$('dv').value;
  const p = Solar.position(N, t, LAT, LON, TZ), s = Solar.sky(p.elev, c);
  const cz = Math.cos(p.zenith * Solar.R), k = 0.0015;
  const I2 = k * s.Gh, I1 = k * (s.B + s.D * (1 + cz) / 2 + RHO * s.Gh * (1 - cz) / 2);
  const det = (1 - cz) * (2 + cz) / 2, L = I1 - RHO * I2 * (1 - cz) / 2, x = (L - I2 * (1 + cz) / 2) / det, y = I2 - x * cz;
  const beta = Solar.optTilt(x, y, x * cz + y, p.zenith, RHO);
  return { c, t, dev, p, s, I1, I2, det, Bf: x / k, Df: y / k, kd: y / (x * cz + y), beta };
}
function build(r) {
  return [
    `<b>[${hm(r.t)}]</b> Пробуждение из сна. Таймер: 10 минут.`,
    `Формулы (1)–(7): высота Солнца h = ${fmt(r.p.elev)}°, азимут Aₛ = ${fmt(r.p.azimuth)}°, θ_z = ${fmt(r.p.zenith)}°.`,
    `Замер тока: I₁ = ${fmt(r.I1, 3)} А (на Солнце), I₂ = ${fmt(r.I2, 3)} А (горизонтально).\nСистема (16), Δ = ${fmt(r.det, 3)} > 0  →  B ≈ ${fmt(r.Bf, 0)} Вт/м², D ≈ ${fmt(r.Df, 0)} Вт/м², доля рассеянного ${fmt(r.kd * 100, 0)} %.`,
    `Формула (13): β′ = ${fmt(r.beta)}°, азимут панели = ${fmt(r.p.azimuth)}°.` + (r.beta < 5 ? `\nНебо затянуто: панель лучше положить почти горизонтально.` : ''),
    r.dev > 2 ? `Отклонение ${r.dev}° > ε′ = 2°  →  <b>ПОВОРОТ</b>. Затраты ≈ 0,5 Дж, выигрыш больше затрат.` : `Отклонение ${r.dev}° ≤ ε′ = 2°  →  поворот не нужен, энергия моторов сэкономлена.`,
    `Сон до ${hm(r.t + 10)}. Электроника отключена, потребление минимальное.`];
}
function show() {
  document.querySelectorAll('#flow .st').forEach((e, i) => e.classList.toggle('on', i === step));
  $('term').innerHTML = lines.slice(0, step + 1).join('\n\n') || 'Нажмите «Запустить цикл».';
}
let timer = null;
function run() { clearInterval(timer); lines = build(compute()); step = 0; show(); timer = setInterval(() => { if (step >= 5) { clearInterval(timer); return; } step++; show(); }, 900); }
$('run').onclick = run;
$('stepB').onclick = () => { clearInterval(timer); if (step < 0 || step >= 5) { lines = build(compute()); step = 0; } else step++; show(); };
document.querySelectorAll('#flow .st').forEach(e => e.onclick = () => { clearInterval(timer); lines = build(compute()); step = +e.dataset.i; show(); });
function labels() { $('cV').textContent = $('c').value + ' %'; $('tV').textContent = hm(+$('t').value); $('dV').textContent = $('dv').value + '°'; if (step >= 0) { lines = build(compute()); show(); } }
['c', 't', 'dv'].forEach(i => $(i).addEventListener('input', labels)); labels();

/* C(eps) */
const eps = [...Array(56).keys()].map(i => 0.5 + i * 0.1);
const cEps = new Chart($('cEps'), { type: 'line', data: { labels: eps.map(e => Number.isInteger(Math.round(e * 10) / 10) && Math.abs(e - Math.round(e)) < 1e-6 ? Math.round(e) + '°' : ''), datasets: [
  { label: 'ошибка наведения', data: [], borderColor: '#8A97A6', borderDash: [6, 5], borderWidth: 2.5, pointRadius: 0 },
  { label: 'повороты', data: [], borderColor: '#4FB3F2', borderDash: [2, 5], borderWidth: 2.5, pointRadius: 0 },
  { label: 'сумма C(ε)', data: [], borderColor: '#0E2A47', borderWidth: 3.5, pointRadius: 0 },
  { label: 'минимум', data: [], pointRadius: 8, pointBackgroundColor: '#FFC62B', pointBorderColor: '#0E1B2C', showLine: false }] },
  options: { responsive: true, maintainAspectRatio: false, animation: false, interaction: { mode: 'index', intersect: false }, plugins: { legend: { position: 'bottom', labels: { boxWidth: 12 } } },
    scales: { x: { grid: { display: false }, ticks: { autoSkip: false, maxRotation: 0 }, title: { display: true, text: 'порог поворота ε' } }, y: { grid: { color: '#EEF1F5' }, title: { display: true, text: 'потери за день, Дж' }, min: 0 } } } });
function upEps() {
  const Em = $('em').value / 100, Pb = $('pb').value / 10, Td = 36000, Th = 145 * Solar.R, PT = Pb * Td;
  $('emV').textContent = fmt(Em, 2) + ' Дж'; $('pbV').textContent = fmt(Pb, 1) + ' Вт';
  const eo = Math.cbrt(3 * Th * Em / PT) / Solar.R; $('eOut').textContent = fmt(eo);
  const a = eps.map(e => PT * (e * Solar.R) ** 2 / 6), b = eps.map(e => Th * Em / (e * Solar.R)), s = a.map((v, i) => v + b[i]);
  const ymax = Math.min(...s) * 3;
  cEps.data.datasets[0].data = a; cEps.data.datasets[1].data = b; cEps.data.datasets[2].data = s;
  let im = 0; s.forEach((v, i) => { if (v < s[im]) im = i; });
  cEps.data.datasets[3].data = s.map((v, i) => i === im ? v : null);
  cEps.options.scales.y.max = Math.ceil(ymax); cEps.update();
}
['em', 'pb'].forEach(i => $(i).addEventListener('input', upEps)); upEps();

/* monthly results (PVGIS model) */
const M = ['янв', 'фев', 'мар', 'апр', 'май', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
const S0 = [979, 905, 1325, 1130, 1570, 1343, 1414, 1410, 1271, 907, 433, 556], S1 = [1223, 1098, 1667, 1536, 2385, 2120, 2173, 2092, 1680, 1107, 476, 671], S2 = [1225, 1104, 1676, 1554, 2391, 2127, 2180, 2098, 1685, 1116, 495, 675];
const host = $('cMon').closest('.reveal');
let made = false;
const mk = () => { if (made) return; made = true; new Chart($('cMon'), { type: 'bar', data: { labels: M, datasets: [
  { label: 'Неподвижная (юг, 50°)', data: S0, backgroundColor: '#D5DCE5', borderRadius: 6 }, { label: 'Слежение', data: S1, backgroundColor: '#0E2A47', borderRadius: 6 }, { label: 'Адаптивный наклон', data: S2, backgroundColor: '#4FB3F2', borderRadius: 6 }] },
  options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'bottom', labels: { boxWidth: 12 } } }, scales: { x: { grid: { display: false } }, y: { grid: { color: '#EEF1F5' } } } } }); };
host.addEventListener('shown', mk); if (host.classList.contains('on')) mk();
