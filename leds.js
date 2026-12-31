/* Pictures for the lamp board that stands in for a sign when a question has none.
   Each one is drawn on 64 by 48 lamps, about twenty times a second. White lamps show as amber. */
window.Leds = (() => {
  'use strict';
  const TAU = Math.PI * 2, W = 64, H = 48;
  let x = null;
  const pen = (w, c) => { x.lineWidth = w || 3; x.strokeStyle = x.fillStyle = c || '#fff'; x.lineCap = 'round'; x.lineJoin = 'round'; };
  const L = (...p) => { x.beginPath(); x.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) x.lineTo(p[i], p[i + 1]); x.stroke(); };
  const F = (...p) => { x.beginPath(); x.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) x.lineTo(p[i], p[i + 1]); x.closePath(); x.fill(); };
  const O = (cx, cy, r, a, b) => { x.beginPath(); x.arc(cx, cy, r, a || 0, b == null ? TAU : b); x.stroke(); };
  const D = (cx, cy, r) => { x.beginPath(); x.arc(cx, cy, r, 0, TAU); x.fill(); };
  const R = (a, b, w, h) => x.fillRect(Math.round(a), Math.round(b), Math.round(w), Math.round(h));
  const S = (d) => x.stroke(new Path2D(d));
  const T = (s, cx, cy, px) => { x.font = `800 ${px}px Flex,"Roboto Flex",sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(s, cx, cy); };
  const on = (t, period, share) => (t % period) / period < (share == null ? .5 : share);
  const wave = (t, p) => .5 - .5 * Math.cos((t % p) / p * TAU);
  const hold = (t, p, a, b) => Math.max(0, Math.min(1, ((t % p) / p - a) / (b - a)));
  const smooth = (v) => v * v * (3 - 2 * v);
  const at = (dx, dy, f) => { x.save(); x.translate(dx, dy); f(); x.restore(); };

  /* small parts used in several pictures */
  const car = (cx, cy, flip) => { x.save(); x.translate(cx, cy); if (flip) x.scale(-1, 1); F(-14, 2, -13, -3, -8, -4, -4, -10, 5, -10, 10, -4, 14, -2, 14, 4, -14, 4); x.fillStyle = '#000'; F(-5, -4.5, -2.6, -8, 0, -8, 0, -4.5); F(2, -4.5, 2, -8, 4.2, -8, 6.8, -4.5); D(-7.5, 4, 4); D(8, 4, 4); x.fillStyle = '#fff'; D(-7.5, 4.5, 2.6); D(8, 4.5, 2.6); x.restore(); };
  const above = (cx, cy, a) => { x.save(); x.translate(cx, cy); x.rotate(a || 0); R(-4, -7, 8, 14); x.fillStyle = '#000'; R(-3, -3, 6, 2); R(-3, 3, 6, 1); x.restore(); };
  const man = (cx, cy, s, t) => { x.save(); x.translate(cx, cy); x.scale(s, s); pen(3.2); D(0, -14, 3.4); const k = Math.sin(t * 5) * 5; L(0, -9, 0, 1); L(0, 1, k, 12); L(0, 1, -k, 12); L(0, -7, -k * .8, 0); L(0, -7, k * .8, 0); x.restore(); };
  const tri = (cx, cy, r) => { pen(3.4); x.beginPath(); for (let i = 0; i < 3; i++) { const a = -Math.PI / 2 + i * TAU / 3; x[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * r, cy + Math.sin(a) * r); } x.closePath(); x.stroke(); };
  const cross = (cx, cy, r, w) => { R(cx - w / 2, cy - r, w, r * 2); R(cx - r, cy - w / 2, r * 2, w); };
  const drop = (cx, cy, s) => { x.save(); x.translate(cx, cy); x.scale(s, s); x.beginPath(); x.moveTo(0, -9); x.bezierCurveTo(4, -3, 6, 0, 6, 3.4); x.arc(0, 3.4, 6, 0, Math.PI); x.bezierCurveTo(-6, 0, -4, -3, 0, -9); x.fill(); x.restore(); };
  const wheel = (cx, cy, r, a, n) => { pen(3.4); O(cx, cy, r); pen(2.4); for (let i = 0; i < n; i++) { const b = a + i / n * TAU; L(cx + Math.cos(b) * r * .28, cy + Math.sin(b) * r * .28, cx + Math.cos(b) * r * .80, cy + Math.sin(b) * r * .80); } D(cx, cy, 2.6); };
  const roads = () => { pen(2); L(24, 0, 24, 16, 0, 16); L(40, 0, 40, 16, 64, 16); L(24, 48, 24, 32, 0, 32); L(40, 48, 40, 32, 64, 32); };
  const lamp = (lit, t) => { pen(2.4); x.beginPath(); x.roundRect(22, 2, 20, 44, 5); x.stroke(); [['#f22', 10.5], ['#fff', 24], ['#2f4', 37.5]].forEach(([c, y], i) => { x.fillStyle = x.strokeStyle = c; if (lit(i, t)) D(32, y, 5); else { x.lineWidth = 1; O(32, y, 4.4); } }); };
  const gauge = (v) => { pen(3); O(32, 34, 24, Math.PI, TAU); pen(2); for (let i = 0; i <= 6; i++) { const a = Math.PI + i / 6 * Math.PI; L(32 + Math.cos(a) * 18, 34 + Math.sin(a) * 18, 32 + Math.cos(a) * 21, 34 + Math.sin(a) * 21); } const a = Math.PI + v * Math.PI; pen(3, '#f22'); L(32, 34, 32 + Math.cos(a) * 17, 34 + Math.sin(a) * 17); pen(); D(32, 34, 3.4); };

  const A = {
    walk: (t) => { R(6, 42, 8, 3); R(20, 42, 8, 3); R(34, 42, 8, 3); R(48, 42, 8, 3); man(10 + ((t * 9) % 60) * .75, 25, 1.12, t); },
    kids: (t) => { const k = ((t * 7) % 74) - 8; man(k + 10, 28, 1.05, t); man(k - 4, 33, .72, t + .5); R(0, 43, 64, 2); },
    rail: (t) => { const a = on(t, 1); pen(3, '#f22'); (a ? D : O)(16, 17, 8.5); (a ? O : D)(48, 17, 8.5); pen(2.6); L(4, 36, 60, 36); L(4, 43, 60, 43); for (let i = 0; i < 6; i++) L(9 + i * 9.4, 33, 9 + i * 9.4, 46); },
    stop: (t) => { pen(5, '#f22'); O(32, 24, 19); if (on(t, 1.6, .75)) R(21, 21, 22, 6); },
    arrow: (t) => { const k = wave(t, 1.8) * 6; pen(5); L(10 + k, 24, 48 + k, 24); L(37 + k, 12, 49 + k, 24, 37 + k, 36); },
    light: (t) => lamp((i) => { const k = t % 5; return k < 2 ? i === 2 : k < 2.9 ? i === 1 : i === 0; }, t),
    amber: (t) => lamp((i) => i === 1 && on(t, 1), t),
    police: (t) => { pen(3.6); D(32, 10, 4.4); R(26, 3.6, 12, 2.6); L(32, 16, 32, 31); L(32, 31, 27, 45); L(32, 31, 37, 45); const a = -.5 - wave(t, 2.4) * 1.0; L(32, 18, 32 + Math.cos(a) * 15, 18 + Math.sin(a) * 15); L(32, 18, 23, 28); },
    road: (t) => { pen(2.6); L(27, 4, 6, 46); L(37, 4, 58, 46); for (let i = 0; i < 4; i++) { const k = ((i + t * 1.4) % 4) / 4, y = 5 + k * k * 42; pen(1.6 + k * 2.6); L(32, y, 32, y + 1.5 + k * 6); } },
    cross: (t) => { roads(); const a = on(t, 1.2); if (a) above(35.5, 40, 0); else { above(56, 20.5, Math.PI / 2); } },
    turn: (t) => { const k = smooth(hold(t, 2.4, 0, .55)); pen(5.5); x.setLineDash([80]); x.lineDashOffset = 80 - 80 * k; S('M18 45V29q0-13 13-13h15'); x.setLineDash([]); if (k > .72) L(37, 5, 48, 16, 37, 27); },
    lanes: (t) => { pen(2); L(6, 2, 6, 46); L(58, 2, 58, 46); for (let i = 0; i < 4; i++) L(32, 3 + i * 12, 32, 8 + i * 12); [[19, 0], [45, .6]].forEach(([cx, d]) => { if (on(t + d, 1.2, .62)) { pen(3.6); L(cx, 40, cx, 10); L(cx - 7, 17, cx, 9, cx + 7, 17); } }); },
    merge: (t) => { pen(5); L(24, 46, 24, 8); L(15, 17, 24, 7, 33, 17); pen(4); const k = smooth(hold(t, 2.2, 0, .6)); x.setLineDash([40]); x.lineDashOffset = 40 - 40 * k; S('M48 46V38q0-6-5-10L29 19'); x.setLineDash([]); },
    pass: (t) => { pen(2); for (let i = 0; i < 5; i++) L(32, ((i * 12 + t * 26) % 60) - 6, 32, ((i * 12 + t * 26) % 60) - 1); const k = smooth(hold(t, 3, .05, .75)); above(46, 24, 0); above(46 - Math.sin(k * Math.PI) * 27, 50 - k * 56, 0); },
    slope: (t) => { pen(3); L(4, 42, 60, 22); const k = smooth(hold(t, 3.2, 0, .8)); at(18 + k * 26, 30 - k * 9.4, () => { x.rotate(-.34); car(0, 0); }); },
    gauge: (t) => gauge(.12 + .70 * wave(t, 3.4)),
    clock: (t) => { pen(3.4); O(32, 24, 20); const a = -Math.PI / 2 + (t % 2) / 2 * TAU; pen(3.2, '#f22'); L(32, 24, 32 + Math.cos(a) * 14, 24 + Math.sin(a) * 14); pen(3.2); L(32, 24, 32, 14); D(32, 24, 2.6); },
    brake: (t) => { const k = t % 3, e = 1 - Math.pow(1 - Math.min(1, k / 1.5), 2.4); car(16 + e * 30, 22); pen(2.4); for (let i = 0; i < 12; i++) if (i / 12 < e) R(4 + i * 4.6, 38, 3, 3); if (k < 1.5) { x.fillStyle = '#f22'; R(1 + e * 30, 19, 3, 4); } L(2, 30, 62, 30); },
    motorway: (t) => { pen(4); L(26, 46, 29, 22); L(38, 46, 35, 22); L(29.6, 13, 30.4, 4); L(34.4, 13, 33.6, 4); pen(3.4); L(6, 18, 58, 18); L(14, 18, 14, 23); L(50, 18, 50, 23); const k = (t * 1.2) % 1; pen(2.4); L(32, 26 + k * 16, 32, 29 + k * 16); },
    park: (t) => { const g = on(t, 2.4, .84); if (g) { pen(7); L(23, 43, 23, 6); S('M23 7h11a10 10 0 0 1 0 20H23'); } },
    bend: (t) => { const k = smooth(hold(t, 2.6, 0, .6)); pen(6); x.setLineDash([90]); x.lineDashOffset = 90 - 90 * k; S('M20 46C20 28 26 18 46 15'); x.setLineDash([]); if (k > .8) L(36, 5, 48, 14.6, 39, 26); },
    rain: (t) => { [[14, 0], [32, .4], [50, .75]].forEach(([cx, d]) => { const k = ((t * .8 + d) % 1); if (k < .82) drop(cx, 4 + k * 38, .95); else { pen(2); L(cx - 7, 44, cx - 3, 41); L(cx + 7, 44, cx + 3, 41); } }); },
    skid: (t) => { at(32 + Math.sin(t * 3) * 3, 15, () => { x.rotate(Math.sin(t * 3) * .10); car(0, 0); }); pen(3); for (let k = 0; k < 2; k++) { x.beginPath(); for (let y = 0; y <= 20; y++) { const px = 22 + k * 20 + Math.sin(y * .55 + t * 5) * 4; x[y ? 'lineTo' : 'moveTo'](px, 25 + y); } x.stroke(); } },
    beam: (t) => { const far = on(t, 3); pen(3.6); S('M30 8C48 8 54 16 54 24S48 40 30 40C36 30 36 18 30 8z'); pen(3); for (let i = 0; i < 5; i++) { const y = 10 + i * 7; if (far) L(4, y, 24, y); else L(8, y + 5, 25, y); } },
    fog: (t) => { pen(3.2); for (let i = 0; i < 5; i++) { const k = Math.sin(t * 1.3 + i * 1.7) * 6; L(9 + k + (i % 2) * 5, 8 + i * 8, 46 + k + (i % 3) * 4, 8 + i * 8); } },
    snow: (t) => { pen(3.4); L(3, 44, 22, 14, 34, 32, 43, 20, 61, 44); pen(2.6); L(16, 24, 22, 28, 27, 22); for (let i = 0; i < 9; i++) R(((i * 37 + Math.sin(t + i) * 4) % 62) + 1, (i * 13 + t * 9) % 44, 2, 2); },
    wind: (t) => { pen(3.4); const s = (d, k) => { x.setLineDash([26, 60]); x.lineDashOffset = -((t * 40 + k) % 86) + 26; S(d); x.setLineDash([]); }; pen(3.2); S('M4 16h34c10 0 10-12 2-12-4 0-6 3-5 6'); S('M4 25h46c10 0 10 13 1 13-4 0-6-3-5-6'); s('M4 34h26c8 0 8 11 1 11', 0); },
    steer: (t) => { at(32, 24, () => { x.rotate(Math.sin(t * 1.6) * .7); pen(4); O(0, 0, 19); D(0, 0, 5); L(-18, -1, -4, 0); L(18, -1, 4, 0); L(0, 5, 0, 18); }); },
    belt: (t) => { pen(4); D(30, 10, 5.4); S('M16 45V28q0-9 9-9h10q9 0 9 9v17'); const k = smooth(hold(t, 2.4, .1, .5)); pen(4, '#f22'); if (k > 0) L(42, 20, 42 - 24 * k, 20 + 24 * k); if (k > .98) { pen(3); R(15, 42, 7, 5); } },
    sleep: (t) => { pen(3); [[14, 38, 9], [28, 26, 12], [45, 12, 15]].forEach(([cx, cy, s], i) => { if ((t % 2.6) > i * .55) { const h = s / 2, y = cy - Math.sin(t * 2 + i) * 1.4; L(cx - h, y - h, cx + h, y - h, cx - h, y + h, cx + h, y + h); } }); },
    glass: (t) => { pen(3.4); S('M20 5h24l-3 15a9.4 9.4 0 0 1-18 0z'); L(32, 28, 32, 43); L(22, 44, 42, 44); const k = wave(t, 3) * 5; x.save(); x.beginPath(); x.moveTo(22, 5); x.lineTo(42, 5); x.lineTo(39, 20); x.arc(32, 19, 7.4, 0, Math.PI); x.closePath(); x.clip(); R(20, 11 + k, 24, 20); x.restore(); },
    pill: (t) => { at(32, 24, () => { x.rotate(-.7 + Math.sin(t * 1.4) * .18); pen(3.6); x.beginPath(); x.roundRect(-22, -9.5, 44, 19, 9.5); x.stroke(); x.beginPath(); x.roundRect(-22, -9.5, 22, 19, [9.5, 0, 0, 9.5]); x.fill(); }); },
    card: (t) => { pen(3); x.beginPath(); x.roundRect(5, 7, 54, 34, 5); x.stroke(); D(18, 19, 5); S('M9 35c0-7 4-10 9-10s9 3 9 10'); const n = Math.floor(t * 2) % 5; pen(3); [[34, 16, 52], [34, 24, 49], [34, 32, 44]].forEach(([a, y, b], i) => { if (n > i || n === 4) L(a, y, b, y); }); },
    warn: (t) => { if (on(t, 1.4, .72)) tri(32, 29, 24); pen(4.4); L(32, 20, 32, 30); D(32, 36.6, 2.7); },
    help: (t) => { x.fillStyle = '#f22'; const r = 14 + wave(t, 1.3) * 4; cross(32, 24, r, 10); pen(2); if (on(t, 1.3)) O(32, 24, 22.5); },
    tyre: (t) => wheel(32, 24, 20, t * 1.4, 10),
    nuts: (t) => { pen(3.4); O(32, 24, 20); O(32, 24, 6); for (let i = 0; i < 5; i++) { const a = t * .7 + i / 5 * TAU; D(32 + Math.cos(a) * 12.5, 24 + Math.sin(a) * 12.5, 2.5); } },
    heat: (t) => { pen(3); x.beginPath(); x.roundRect(25, 3, 12, 32, 6); x.stroke(); D(31, 38, 8.4); const k = 22 * wave(t, 3); x.fillStyle = '#f22'; D(31, 38, 5); R(29.4, 34 - k, 4, k + 4); pen(2.4); [10, 18, 26].forEach((y) => L(43, y, 49, y)); },
    power: (t) => { pen(3); x.beginPath(); x.roundRect(6, 13, 48, 28, 4); x.stroke(); R(13, 8, 8, 5); R(39, 8, 8, 5); if (on(t, 1.2, .7)) F(34, 16, 22, 29, 30, 29, 26, 39, 39, 25, 31, 25); },
    oil: (t) => { pen(3); S('M8 20h26l18-8-12 22H12z'); S('M18 20v-6h10v6'); S('M8 20l-5-5'); const k = (t * .8) % 1; drop(55, 20 + k * 20, .66); },
    tool: (t) => { at(32, 24, () => { x.rotate(-.78 + Math.sin(t * 2) * .22); pen(7); L(-20, 0, 8, 0); pen(5); O(15, 0, 7.4, .62, TAU - .62); }); },
    load: (t) => { car(32, 32); R(22, 13, 20, 8); x.fillStyle = '#000'; R(31, 13, 1, 8); x.fillStyle = '#fff'; L(6, 40, 58, 40); if (on(t, 1)) { x.fillStyle = '#f22'; R(16, 29, 3, 3); } },
    fuel: (t) => { pen(3.2); x.beginPath(); x.roundRect(12, 5, 24, 38, 3); x.stroke(); L(8, 44, 40, 44); S('M36 20h4q4 0 4 4v10a4 4 0 0 0 8 0V17l-7-7'); const k = 1 - (t % 4) / 4; R(16, 9, 16, 9); x.fillStyle = '#000'; R(18, 11, 12, 5); x.fillStyle = '#fff'; R(18, 11, 12 * k, 5); },
    leaf: (t) => { at(32 + Math.sin(t * 1.2) * 1.5, 24, () => { x.rotate(Math.sin(t * 1.2) * .10); pen(3.4); S('M-17 17C-24-8-4-20 19-18 20 6 8 22-17 17z'); L(-22, 21, -4, 3); L(-4, 3, 8, -8); L(-7, 6, 5, 5); L(-1, 0, -2, -9); }); },
    phone: (t) => { pen(3); x.beginPath(); x.roundRect(21, 3, 22, 42, 5); x.stroke(); R(28, 7, 8, 2); if (on(t, 1)) { x.fillStyle = '#f22'; cross(32, 24, 7, 5); } },
    note: (t) => { pen(3); x.beginPath(); x.roundRect(13, 3, 38, 42, 4); x.stroke(); const n = Math.floor(t * 2.4) % 7; [12, 20, 28, 36].forEach((y, i) => { if (n > i) L(20, y, i === 3 ? 34 : 44, y); }); }
  };

  /* which picture goes with which lesson */
  const FOR = { 'crossing-danger': 'walk', rail: 'rail', 'no-entry': 'stop', 'speed-signs': 'gauge', 'blue-arrows': 'arrow', 'sign-colours': 'arrow', 'lights-green': 'light', 'lights-amber': 'amber', police: 'police', lines: 'road',
    'prio-right': 'cross', 'prio-road': 'cross', 'prio-left': 'cross', 'prio-special': 'help', 'prio-order': 'cross', 'junction-sense': 'cross', turning: 'turn', lanes: 'lanes', 'keep-right': 'lanes', merging: 'merge',
    'overtake-ok': 'pass', 'overtake-no': 'pass', 'overtake-how': 'pass', 'overtake-gap': 'pass', overtaken: 'pass', slopes: 'slope', 'speed-limits': 'gauge', 'speed-adapt': 'gauge', reaction: 'clock', stopping: 'brake', motorway: 'motorway', 'motorway-trouble': 'motorway',
    'park-distances': 'park', 'park-where': 'park', 'park-secure': 'park', 'bend-driving': 'bend', 'wet-grip': 'rain', skids: 'skid', headlights: 'beam', 'low-visibility': 'fog', mountain: 'snow', wind: 'wind', pedestrians: 'walk', children: 'kids',
    controls: 'steer', belts: 'belt', tired: 'sleep', alcohol: 'glass', medicines: 'pill', licence: 'card', breakdown: 'warn', emergency: 'phone', 'accident-scene': 'help', 'accident-duty': 'note', tyres: 'tyre', wheels: 'nuts', cooling: 'heat', electrics: 'power', 'oil-smoke': 'oil', 'car-checks': 'tool', loads: 'load',
    'eco-driving': 'fuel', 'eco-habits': 'leaf', 'eco-car': 'fuel' };
  const run = (f, ctx, t) => { x = ctx; x.setLineDash([]); pen(3); f(t); };
  return {
    W, H, names: Object.keys(A), of: (lesson) => FOR[lesson] || 'warn',
    draw: (name, ctx, t) => run(A[name] || A.warn, ctx, t),
    /** a tick or a cross that draws itself */
    right: (ctx, t) => run(() => { const k = Math.min(1, t / .28); pen(7, '#2f4'); x.setLineDash([60]); x.lineDashOffset = 60 - 60 * k; S('M12 25l14 14 27-30'); x.setLineDash([]); }, ctx, t),
    wrong: (ctx, t) => run(() => { const k = Math.min(1, t / .26); pen(7, '#f22'); x.setLineDash([46]); x.lineDashOffset = 46 - 46 * Math.min(1, k * 2); S('M16 8l32 32'); x.lineDashOffset = 46 - 46 * Math.max(0, k * 2 - 1); S('M48 8L16 40'); x.setLineDash([]); }, ctx, t),
    text: (ctx, s, sub, c) => run(() => { pen(3, c); const big = s.length > 4 ? 19 : s.length > 3 ? 23 : s.length > 2 ? 29 : 36; T(s, 32, sub ? 20 : 25, big); if (sub) T(sub, 32, 40, 12); }, ctx, 0)
  };
})();
