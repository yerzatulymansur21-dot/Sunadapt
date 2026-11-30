/* Solar geometry and irradiance model.
   Formulas (1)–(7): NOAA / Spencer, with corrected azimuth (7).
   Formula (9): isotropic sky model. Formula (13): optimal tilt. */
const Solar = (() => {
  const R = Math.PI / 180;

  function dayOfYear(y, m, d) {
    return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(y, 0, 1)) / 864e5) + 1;
  }

  // minutes = local clock time in minutes, tz = hours from UTC
  function position(N, minutes, lat, lon, tz) {
    const g = 2 * Math.PI / 365 * (N - 1 + (minutes / 60 - 12) / 24);                  // (1)
    const Et = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g)
      - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));                         // (2)
    const d = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g)
      - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g)
      - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);                           // (3)
    const ts = minutes + Et + 4 * lon - 60 * tz;                                          // (4)
    const w = ts / 4 - 180;                                                               // (5)
    const f = lat * R;
    const cz = Math.sin(f) * Math.sin(d) + Math.cos(f) * Math.cos(d) * Math.cos(w * R);  // (6)
    const z = Math.acos(Math.max(-1, Math.min(1, cz)));
    let cA = (Math.sin(d) - Math.sin(f) * cz) / (Math.cos(f) * Math.sin(z));              // (7)
    let A = Math.acos(Math.max(-1, Math.min(1, cA))) / R;
    if (w > 0) A = 360 - A;
    return { gamma: g, Et, decl: d / R, ts, omega: w, zenith: z / R, elev: 90 - z / R, azimuth: A,
             noaaPrinted: ((180 - A) % 360 + 360) % 360 };
  }

  // cos of incidence angle on a panel with tilt beta, azimuth Ap (8)
  function cosInc(zen, A, beta, Ap) {
    return Math.cos(zen * R) * Math.cos(beta * R) + Math.sin(zen * R) * Math.sin(beta * R) * Math.cos((A - Ap) * R);
  }

  // Clear-sky direct normal irradiance (Meinel model) – model estimate, not a measurement
  function clearSky(elev) {
    if (elev <= 0) return { DNI: 0, DHI: 0 };
    const zr = (90 - elev) * R;
    const AM = 1 / (Math.cos(zr) + 0.50572 * Math.pow(96.07995 - (90 - elev), -1.6364));
    const DNI = 1353 * Math.pow(0.7, Math.pow(AM, 0.678));
    return { DNI, DHI: 0.1 * DNI };
  }

  // Sky with cloudiness c in [0,1]: direct part fades, diffuse part grows
  function sky(elev, c) {
    const cs = clearSky(elev);
    if (elev <= 0) return { B: 0, D: 0, Gh: 0 };
    const B = cs.DNI * (1 - c);
    const ghClear = cs.DNI * Math.sin(elev * R) + cs.DHI;
    const D = cs.DHI * (1 - c) + c * 0.35 * ghClear;
    return { B, D, Gh: B * Math.sin(elev * R) + D };
  }

  // Plane-of-array irradiance (9)
  function poa(s, zen, A, beta, Ap, rho) {
    const ci = Math.max(0, cosInc(zen, A, beta, Ap));
    return s.B * ci + s.D * (1 + Math.cos(beta * R)) / 2 + rho * s.Gh * (1 - Math.cos(beta * R)) / 2;
  }

  // Optimal tilt (13): tg β' = B sinθz / (B cosθz + (D − R)/2)
  function optTilt(B, D, Gh, zen, rho) {
    const Rr = rho * Gh;
    const b = Math.atan2(B * Math.sin(zen * R), B * Math.cos(zen * R) + (D - Rr) / 2) / R;
    return Math.max(0, Math.min(90, b));
  }

  return { R, dayOfYear, position, cosInc, clearSky, sky, poa, optTilt };
})();
