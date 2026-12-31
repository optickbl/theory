/* Things that play out instead of being told: junctions where the traffic moves in the right order,
   and small machines inside lessons (stopping distance, headlights, gaps). Uses world.js for the picture. */
window.Rigs = (() => {
  'use strict';
  const World = window.World, Sound = window.Sound, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  let live = () => false, api = null; // api: what app.js lends us

  /* ---------- who goes first ----------
     Arms as in the official drawings: b near (bottom left), l left, t far (top right), r right.
     v: [label, vehicle, from, to, options]. s: signs per arm (1 give way, 2 stop, p main road, n main road at the next junction, e no entry).
     o: order, groups go together, ~ drives to the middle and waits there. w: has to wait to the end. p: the officer (bt arms along the near-far road, lr along the other, up everyone stops). */
  const J = {
    d014: { v: [['You', 'car', 'b', 't', { c: 'k' }], ['Pick-up', 'van', 'l', 'r'], ['Red car', 'car', 'r', 'b', { c: 'r' }]], s: 'b2t2lprp', o: [['Pick-up'], ['Red car'], ['You']] },
    d015: { v: [['Blue car', 'car', 'b', 'l', { c: 'b' }], ['Van', 'van', 't', 'b'], ['Red car', 'car', 'r', 'l', { c: 'r' }]], s: 'r1l1bntn', o: [['Van'], ['Blue car'], ['Red car']] },
    d016: { v: [['You', 'car', 'r', 'b', { c: 'r' }], ['Pick-up', 'van', 'l', 'r'], ['Blue van', 'van', 't', 'b', { c: 'b' }]], s: 'b2t2lprp', o: [['Pick-up'], ['You'], ['Blue van']] },
    d038: { v: [[1, 'moto', 'b', 'l'], [2, 'car', 'r', 't']], p: 'bt', o: [[1]], w: [2] },
    d039: { v: [[1, 'bus', 'b', 'r'], [2, 'car', 't', 'r'], [3, 'moto', 'r', 'l']], s: 'b2t2lprp', o: [[3], [1], [2]] },
    d040: { v: [[1, 'car', 't', 'b'], [2, 'moto', 'r', 'b']], s: 'b1t1lprp', o: [[2], [1]] },
    d041: { v: [[1, 'lorry', 'l', 'r'], [2, 'car', 'r', 'b']], s: 'l1r1bntn', o: [[1], [2]] },
    d043: { v: [[1, 'car', 'l', 't'], [2, 'moto', 'r', 'l'], [3, 'bus', 'b', 't']], s: 'b1t1lnrn', o: [[2], [1], [3]] },
    d044: { v: [[1, 'bike', 'r', 'b'], [2, 'car', 't', 'r'], [3, 'car', 'l', 'r', { c: 's' }]], o: [[3], [2], [1]] },
    d045: { v: [[1, 'car', 'l', 't'], [2, 'car', 'b', 't', { c: 's' }], [3, 'car', 't', 'b', { c: 'b' }]], s: 'b1t1lnrn', o: [[1], [2, 3]] },
    d046: { v: [[1, 'moto', 'l', 'b'], [2, 'moto', 'r', 'b'], [3, 'car', 't', 'b']], o: [[1], [3], [2]] },
    d047: { v: [[1, 'car', 'b', 'l'], [2, 'car', 'r', 'l', { c: 's' }], [3, 'car', 't', 'b', { c: 'b' }]], o: [[3], [2], [1]] },
    d048: { a: 'ltr', v: [[1, 'moto', 'r', 't'], [2, 'car', 't', 'l']], p: 'bt', o: [[2]], w: [1] },
    d049: { v: [[1, 'car', 'b', 't'], [2, 'car', 'l', 'r', { c: 's' }]], p: 'up', o: [], w: [1, 2] },
    d050: { v: [[1, 'car', 't', 'b'], [2, 'tractor', 'r', 'l'], [3, 'bus', 'b', 'l']], s: 'b1t1lprp', o: [[2], [1], [3]] },
    d054: { v: [[1, 'bike', 'l', 'r', { x: 1.25 }], [2, 'car', 'l', 'b', { x: -.5 }], [3, 'van', 't', 'b']], k: 1, o: [[1], [2], [3]] },
    d057: { v: [[1, 'moto', 'b', 'l'], [2, 'lorry', 'l', 'r'], [3, 'car', 't', 'b']], o: [['1~'], [3], [1], [2]] },
    d058: { v: [[1, 'car', 'l', 't'], [2, 'moto', 'r', 'l'], [3, 'bus', 'b', 't']], s: 'b1t1lprp', o: [[2], [1], [3]] },
    d059: { a: 'lbr', v: [['Car', 'car', 'l', 'r'], ['Motorbike', 'moto', 'b', 'r']], o: [['Motorbike'], ['Car']] },
    d060: { a: 'ltr', v: [[1, 'moto', 't', 'r'], [2, 'car', 'r', 'l']], o: [[1], [2]] },
    d061: { a: 'ltr', v: [[1, 'car', 'r', 't', { x: -.5 }], [2, 'bike', 'r', 'l', { x: 1.25 }]], k: 1, o: [[2], [1]] },
    d062: { v: [[1, 'car', 't', 'r'], [2, 'moto', 'r', 'b']], s: 'b1t1lprp', o: [[2], [1]] },
    d063: { a: 'ltb', v: [[1, 'van', 'l', 'b'], [2, 'lorry', 't', 'b']], o: [[1], [2]] },
    d065: { v: [[1, 'moto', 'b', 'r'], [2, 'car', 'r', 't']], p: 'up', o: [], w: [1, 2] },
    d066: { v: [[1, 'car', 'l', 't'], [2, 'car', 'b', 't', { c: 's' }]], s: 'b1t1lprp', o: [[1], [2]] },
    d067: { a: 'ltr', v: [[1, 'moto', 't', 'r'], [2, 'car', 'r', 'l']], s: 'te', o: [[1], [2]] },
    d069: { v: [[1, 'moto', 'b', 'l', { x: -1.15 }], [2, 'car', 'b', 'r', { x: .55 }], [3, 'car', 'r', 't', { c: 's' }]], p: 'bt', o: [[1, 2]], w: [3] },
    d070: { v: [[1, 'tram', 't', 'b'], [2, 'car', 'r', 'l']], s: 'r1l1', t: 2, o: [[1], [2]] },
    d071: { a: 'lbt', v: [[1, 'lorry', 't', 'b'], [2, 'car', 'l', 'b'], [3, 'moto', 'b', 'l']], o: [[2], [1], [3]] },
    d072: { v: [[1, 'lorry', 't', 'r'], [2, 'car', 'r', 'b']], o: [[1], [2]] },
    d073: { v: [[1, 'fire', 'b', 't'], [2, 'van', 'r', 'b']], s: 'b1t1lprp', o: [[1], [2]] },
    d074: { v: [[1, 'lorry', 'b', 't'], [2, 'car', 'b', 'r', { slip: 1 }], [3, 'car', 'r', 'l', { c: 's' }]], z: 1, p: 'lr', o: [[2, 3]], w: [1] },
    d076: { v: [['Car', 'car', 'b', 't'], ['Tractor', 'tractor', 'r', 't']], s: 'b1t1lprp', o: [['Tractor'], ['Car']] },
    d077: { v: [[1, 'car', 'b', 'r', { slip: 1 }], [2, 'lorry', 'b', 't'], [3, 'car', 'r', 'l', { c: 's' }]], z: 1, f: { b: 'red', r: 'green' }, o: [[1, 3]], w: [2] },
    d078: { v: [[1, 'tram', 'l', 'r'], [2, 'car', 'r', 'b'], [3, 'bus', 'b', 't']], t: 1, o: [[1], [2], [3]] },
    d079: { v: [[1, 'lorry', 'l', 'r'], [2, 'car', 'b', 't'], [3, 'car', 't', 'b', { c: 's' }]], s: 'b1t1lprp', o: [[1], [2, 3]] },
    d080: { v: [[1, 'bike', 'b', 'r', { x: .9 }], [2, 'moto', 'b', 't', { x: -.7 }], [3, 'car', 't', 'l']], s: 'b2t2lprp', p: 'bt', o: [[1, 2, 3]] },
    d081: { v: [[1, 'car', 'r', 'b'], [2, 'moto', 't', 'b'], [3, 'bike', 'l', 'r']], o: [[3], [2], [1]] },
    d084: { v: [[1, 'moto', 't', 'r'], [2, 'bike', 'b', 't', { x: 1.25 }], [3, 'car', 'l', 'r']], k: 2, o: [[2], [3], [1]] },
    d085: { v: [[1, 'lorry', 'b', 't'], [2, 'car', 'b', 'r', { slip: 1 }]], z: 1, f: { b: 'red', r: 'green' }, o: [[2]], w: [1] },
    d090: { v: [[1, 'car', 'r', 'l'], [2, 'moto', 'b', 't']], s: 'b2t2', p: 'bt', o: [[2]], w: [1] },
    d091: { a: 'lbr', v: [[1, 'lorry', 'l', 'r'], [2, 'moto', 'b', 'l']], t: 1, o: [[2], [1]] }
  };
  J.d056 = J.d045; J.d083 = J.d058; J.d092 = J.d084;

  const LEN = { car: 2.2, van: 2.4, bus: 4.55, lorry: 3.7, moto: 1.05, bike: .9, tractor: 2.1, tram: 6.4, fire: 3.85 }, PACE = { car: 9, van: 8.6, bus: 7.4, lorry: 7.6, moto: 9.4, bike: 6, tractor: 6, tram: 8, fire: 11 };
  const PAINT = { w: [.80, .81, .82], k: [.055, .06, .07], r: [.62, .035, .03], b: [.05, .16, .46], s: [.72, .56, .30] }, TINT = { b: [.05, .16, .46, 1] };
  const ARM = { b: [-1, 0], l: [0, -1], t: [1, 0], r: [0, 1] }, NUM = { b: 0, l: 1, t: 2, r: 3 }, PLATE = { 1: 'c026', 2: 'c182', p: 'c034', n: 'c020', e: 'c118' };

  /** A smooth line from one arm to another, sampled every few centimetres. In junction terms: along the far arm, right of it. */
  function track(from, to, o, sc) {
    const W = 4.2, off = 2.1 + (o.x || 0), hi = [-ARM[from][0], -ARM[from][1]], ho = ARM[to], ri = [-hi[1], hi[0]].map((v) => v), right = (h) => [-h[1], h[0]]; // heading h: right of it
    const a = right(hi), b = right(ho), rail = o.rail, oi = rail ? 1.75 : off, oo = rail ? 1.75 : off, L0 = 34, p0 = [-hi[0] * L0 + a[0] * oi, -hi[1] * L0 + a[1] * oi], p3 = [ho[0] * 44 + b[0] * oo, ho[1] * 44 + b[1] * oo], pts = [];
    if (hi[0] === ho[0] && hi[1] === ho[1]) pts.push(p0, p3);
    else {
      const slip = o.slip, m = W + 1; // where the bend starts and ends
      const e = slip ? [-hi[0] * (W + 12.5) + a[0] * oi, -hi[1] * (W + 12.5) + a[1] * oi] : [-hi[0] * m + a[0] * oi, -hi[1] * m + a[1] * oi], x = slip ? [ho[0] * (W + 12.5) + b[0] * oo, ho[1] * (W + 12.5) + b[1] * oo] : [ho[0] * m + b[0] * oo, ho[1] * m + b[1] * oo], c = [hi[0] ? x[0] : e[0], hi[0] ? e[1] : x[1]];
      pts.push(p0); if (slip) { const q = [-W - 12.5, W + 12.5]; for (let i = 0; i <= 24; i++) { const t = Math.PI / 2 * i / 24, r = 10.2; pts.push([q[0] + Math.sin(t) * r, q[1] - Math.cos(t) * r]); } } else for (let i = 0; i <= 24; i++) { const t = i / 24, u = 1 - t; pts.push([u * u * e[0] + 2 * u * t * c[0] + t * t * x[0], u * u * e[1] + 2 * u * t * c[1] + t * t * x[1]]); } pts.push(p3);
    }
    const at = [0]; for (let i = 1; i < pts.length; i++) at.push(at[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    return { len: at[at.length - 1], pos(s) { let i = 1; while (i < at.length - 1 && at[i] < s) i++; const k = (s - at[i - 1]) / ((at[i] - at[i - 1]) || 1), p = pts[i - 1], q = pts[i]; return [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]; } };
  }
  function build(key) {
    const d = J[key], rule = [0, 0, 0, 0], signs = [], fixed = [], arms = [0, 0, 0, 0]; (d.a || 'bltr').split('').forEach((c) => { arms[NUM[c]] = 1; });
    (d.s || '').replace(/([bltr])(.)/g, (_, arm, k) => { const i = NUM[arm]; if (!arms[i]) return ''; if (k === '1' || k === '2') rule[i] = +k; signs.push({ arm: i, name: PLATE[k] }); return ''; });
    const [tx, tz] = World.plaza.T, base = Math.atan2(tx, -tz);
    if (d.p) { const face = d.p === 'bt' ? base + Math.PI / 2 : base + Math.PI; fixed.push({ kind: d.p === 'up' ? 'officerup' : 'officer', x: 0, z: 0, h: face, dim: 1, k: 1.75 }); }
    Object.entries(d.f || {}).forEach(([arm, c]) => { const i = NUM[arm], [al, ri] = ARM[arm], p = World.spot(al * 6.4 + (arm === 'r' ? 5.4 : 0), ri * 6.4 + (arm === 'b' ? 5.4 : 0)), out = World.spot(al, ri); fixed.push({ kind: 'light-' + c, x: p[0], z: p[1], h: Math.atan2(out[0], -out[1]), dim: 1, k: 1.5 }); void i; });
    const R0 = 5.6, cars = d.v.map(([label, kind, from, to, o], i) => {
      const q = o || {}, slow = kind === 'tram', t = track(from, to, { ...q, rail: slow }, d), stop = 34 - R0 - LEN[kind] - .5, side = { b: { l: -1, r: 1 }, t: { l: 1, r: -1 }, l: { b: 1, t: -1 }, r: { t: 1, b: -1 } }[from][to] || 0;
      return { label, kind, t, stop: q.slip ? 15.5 : stop, s: 0, v: 0, want: 'wait', len: LEN[kind], pace: PACE[kind], side, paint: PAINT[q.c || ['w', 'k', 's', 'b'][i % 4]], tint: q.c && kind !== 'car' ? TINT[q.c] : null, head: 1, tail: 1, brake: 0, dim: 1, x: 0, z: 0, h: 0, street: 1, blue: 0, slip: q.slip };
    });
    return { d, cars, o: { arms, rule, signs, fixed, tram: d.t || 0, bike: d.k || 0, slip: d.z || 0 } };
  }

  /* ---------- the player ---------- */
  let show = null;
  function begin(b) { b.time = 0; b.step = -1; b.next = 1.7; b.ended = 0; b.cars.forEach((c) => { c.s = c.stop - 15; c.v = c.pace * .9; c.want = 'wait'; c.brake = 0; c.dim = 1; }); World.plaza.actors = b.cars; }
  const clearAt = (c) => c.stop + c.len * 2 + 9.5;
  function tickShow(dt) {
    const b = show; if (!b) return; b.time += dt; const T = World.plaza.T;
    if (b.time > b.next && b.step < b.d.o.length - 1) { // the next group may go once the last one is out of the way
      const now = b.step >= 0 ? b.d.o[b.step].map(String) : [], busy = b.cars.some((c) => now.includes(String(c.label)) ? c.s < clearAt(c) : now.includes(c.label + '~') ? c.v > .4 || c.s < c.stop + 6 : false);
      if (!busy) { b.step++; b.d.o[b.step].map(String).forEach((k) => { const half = k.endsWith('~'), c = b.cars.find((q) => String(q.label) === k.replace('~', '')); c.want = half ? 'half' : 'go'; }); b.next = b.time + .55; paintSteps(b); Sound.play('tap'); }
    }
    b.cars.forEach((c) => {
      const end = c.want === 'go' ? 1e9 : c.want === 'half' ? c.stop + c.len + 6.4 : c.stop, room = end - c.s, top = c.pace * (c.want === 'go' && c.side ? .78 : 1), safe = Math.sqrt(Math.max(0, 2 * 6.5 * (room - .02))), aim = Math.min(top, safe);
      const a = clamp((aim - c.v) / Math.max(dt, .001), -9, 5.2); c.v = Math.max(0, c.v + a * dt); c.s = Math.min(c.s + c.v * dt, end); c.brake += ((a < -1.2 || (c.want !== 'go' && c.v < .3) ? 1 : 0) - c.brake) * Math.min(1, dt * 12); c.dim = clamp((c.t.len - c.s) / 6, 0, 1); c.spin = (c.spin || 0) - c.v * dt / .342;
      const p = c.t.pos(c.s), f = c.t.pos(c.s + c.len * .62), r = c.t.pos(Math.max(0, c.s - c.len * .62)), A = World.spot(p[0], p[1]), Fp = World.spot(f[0], f[1]), Rp = World.spot(r[0], r[1]); c.x = (Fp[0] + Rp[0]) / 2 * .5 + A[0] * .5; c.z = (Fp[1] + Rp[1]) / 2 * .5 + A[1] * .5; c.h = Math.atan2(Fp[0] - Rp[0], -(Fp[1] - Rp[1])); void T;
      c.blink = c.side && c.s < clearAt(c) && (b.time % .7) < .38 ? c.side : 0; c.blue = c.kind === 'fire' ? ((b.time * 5) % 1 < .5 ? 1 : .1) : 0;
      const tag = b.tags.get(c.label), s = World.project([c.x, c.kind === 'bus' || c.kind === 'tram' || c.kind === 'lorry' || c.kind === 'fire' ? 4.2 : 3.0, c.z]); if (tag) { if (s && c.dim > .3 && !(b.limit && (s[1] > innerHeight * b.limit - 6 || s[1] < 40 || scrollY > 90))) { const half = (tag.w || (tag.w = tag.offsetWidth)) / 2 + 8; tag.style.transform = `translate(${clamp(s[0], half, innerWidth - half).toFixed(1)}px,${s[1].toFixed(1)}px) translate(-50%,-100%)`; tag.style.opacity = Math.min(1, c.dim * 1.4); } else tag.style.opacity = 0; tag.className = `tagn${c.want === 'go' || c.want === 'half' ? ' on' : b.blocked && b.d.w && b.d.w.includes(c.label) ? ' no' : ''}`; }
    });
    const last = b.step >= b.d.o.length - 1; if (last && !b.blocked && b.time > b.next + .3) { b.blocked = true; paintSteps(b); }
    if (last && b.cars.every((c) => c.want !== 'go' || c.s > c.t.len - 8)) { b.ended += dt; if (b.ended > 1.6 && b.d.o.length) { b.blocked = false; begin(b); paintSteps(b); } }
  }
  function paintSteps(b) {
    const el = b.root.querySelector('.steps'); if (!el) return; const said = (k) => { const n = String(k).replace('~', ''); return /^\d/.test(n) ? n : n === 'You' ? 'you' : `the ${n.toLowerCase()}`; };
    const word = (g, i) => {
      const n = g.map(said).join(' and '), one = g.length === 1 && n !== 'you', go = one ? 'goes' : 'go', half = String(g[0]).endsWith('~'), back = !half && b.d.o.slice(0, i).some((q) => q.some((z) => String(z) === g[0] + '~')), all = b.d.o.length === 1 && !b.d.w && g.length === b.cars.length;
      return all ? `All ${['', '', 'both', 'three', 'four'][g.length]} may go` : half ? `${n} moves to the middle and waits` : back ? `${n} finishes the turn` : b.d.o.length === 1 && b.d.w ? `${n} may go` : i === 0 ? `${n} ${go} first` : i === b.d.o.length - 1 && !b.d.w && i > 1 ? `${n} ${go} last` : `then ${n}`;
    };
    el.innerHTML = b.d.o.map((g, i) => `<li class="${i < b.step ? 'past' : i === b.step ? 'now' : ''}">${api.esc(api.up1(word(g, i)))}</li>`).join('') + (b.d.w ? `<li class="${b.blocked ? 'stop' : ''}">${api.esc(b.d.w.length > 1 ? 'Everyone waits' : `${said(b.d.w[0])} waits`)}</li>` : '');
  }
  const keyOf = (q) => (q && q.img ? q.img.replace(/\.jpg$/, '') : ''), has2 = (id) => { const q = api && api.q(id); return live() && !!J[keyOf(q)]; };
  /** Open the junction of a question over the page. Closing brings the question back as it was. */
  async function open(id) {
    const q = api.q(id), key = keyOf(q); if (!J[key] || show) return; const root = document.createElement('div'); root.className = 'theatre'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-label', 'Who goes first');
    root.innerHTML = `<button class="round" data-do="theatreclose" aria-label="Close">${api.icon.x}</button><div class="tags" aria-hidden="true"></div><div class="card2"><ol class="steps"></ol><p>${api.esc(api.why(id).w)}</p><button class="go" data-do="theatreclose">Got it</button></div>`; document.body.appendChild(root); document.body.classList.add('playing'); void root.offsetWidth; root.classList.add('on');
    const b = build(key); b.root = root; b.id = id; b.tags = new Map(); const holder = root.querySelector('.tags'); b.cars.forEach((c) => { const t = document.createElement('i'); t.className = 'tagn'; t.textContent = c.label; t.style.opacity = 0; holder.appendChild(t); b.tags.set(c.label, t); }); show = b; paintSteps(b);
    const top = root.querySelector('.card2').getBoundingClientRect().top / innerHeight; begin(b);
    try { await World.junction({ ...b.o, actors: b.cars, veil: top, look: 2 + (1 - top) * 21 }); } catch (_) { api.toast('This scene needs a connection the first time.'); return close(); }
    if (show === b) { World.plaza.actors = b.cars; begin(b); World.every(tickShow); }
  }
  function close() { const b = show; if (!b) return; show = null; World.every(null); b.root.classList.remove('on'); document.body.classList.remove('playing'); setTimeout(() => b.root.remove(), 320); api.back(b.id); }

  /* ---------- machines inside lessons ---------- */
  const seg = (name, list, cur) => `<div class="segs" data-g="${name}">${list.map(([v, t]) => `<button type="button" data-v="${v}" aria-pressed="${v === cur}">${t}</button>`).join('')}</div>`;
  const read = (list) => `<div class="read">${list.map(([id, unit, t]) => `<div><b><span id="${id}"></span><small>${unit}</small></b><span>${t}</span></div>`).join('')}</div>`;
  const slider = (v, a, b, st, t) => `<input type="range" id="rv" min="${a}" max="${b}" step="${st}" value="${v}" aria-label="${t}">`;
  const car = (z, o) => ({ kind: 'car', x: 0, z, h: 0, paint: PAINT.b, head: 1, tail: 1, brake: 0, dim: 1, street: 0, ...o });
  let run = null; // the machine that is on now
  const label = (key, text, p, cls) => { let e = run.labels.get(key); if (!e) { e = document.createElement('i'); e.className = 'tagn pin'; run.box.appendChild(e); run.labels.set(key, e); } const name = `tagn pin ${cls || ''}`; if (e.textContent !== text || e.className !== name) { e.textContent = text; e.className = name; e.w = e.offsetWidth; } run.pins.set(key, p); };
  const EZ = (k) => (k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
  /** the car's new place becomes the start of the next run */
  const settle = (m) => { const st = World.st; st.s += st.ahead; st.ahead = 0; m.follow = 0; m.t = -1; m.hit = false; m.shown = 0; };
  /* Where the camera has to stand. Heights on the screen are fractions of it, counted from the top. */
  const tan = (fov) => Math.tan(fov * Math.PI / 360), W2 = () => World.rig;
  /** fits the road from za (near) to zb (far) into the picture above the words */
  function frame(za, zb, o) {
    const q = { fov: 36, sky: .125, y0: run.y0, y1: run.y1, side: 0, ...o }; q.sky = Math.min(q.sky, q.y0 - .078); const t = tan(q.fov), ang = Math.atan((1 - 2 * q.sky) * t), s = Math.sin(ang), c = Math.cos(ang), far = (y) => { const k = (1 - 2 * y) * t; return (c + k * s) / (s - k * c); };
    const h = (za - zb) / (far(q.y0) - far(q.y1)), z = za + h * far(q.y1), x = q.side * h; return { p: [x, h, z], l: [x * .12, h - s * 24, z - c * 24], fov: q.fov };
  }
  /** looks from p so that the horizon sits at a given height */
  const gaze = (p, sky, fov, x) => { const a = Math.atan((1 - 2 * sky) * tan(fov)); return { p, l: [p[0] + (x || 0), p[1] - Math.sin(a) * 24, p[2] - Math.cos(a) * 24], fov }; };
  /** eases the camera there, straight away when motion is off */
  function glide(c, dt, rate) {
    const g = run.cam || (run.cam = { p: W2().p.slice(), l: W2().l.slice(), fov: W2().fov }), k = World.still || !dt ? 1 : 1 - Math.exp(-dt * (rate || 3.4) * Math.min(1, .25 + run.age * 1.2)), dz = run.follow || 0; for (let i = 0; i < 3; i++) { g.p[i] += (c.p[i] - g.p[i]) * k; g.l[i] += (c.l[i] - g.l[i]) * k; } g.fov += (c.fov - g.fov) * k; W2().p = [g.p[0], g.p[1], g.p[2] - dz]; W2().l = [g.l[0], g.l[1], g.l[2] - dz]; W2().fov = g.fov;
  }
  const M = {
    /* speed and the metres it takes to stop, by the rule the test uses */
    stopping: {
      html: () => `<section class="rig panel"><h3>How far until you stand still?</h3>${read([['r1', 'km/h', 'your speed'], ['r2', 'm', 'to stop'], ['r3', 'm', 'before you even brake']])}${slider(50, 40, 130, 10, 'Speed in km/h')}<div class="pair2"><button type="button" class="go glass" id="dbl">Double it</button><button type="button" class="go" id="brk">Brake</button></div></section>`,
      start(m) {
        m.v = 50; m.t = -1; m.shown = 0; const range = m.in('rv');
        const set = (v) => { m.v = clamp(v, 40, 130); if (m.t >= 0) settle(m); range.value = m.v; range.style.setProperty('--v', `${(m.v - 40) / 90 * 100}%`); m.in('r1').textContent = m.v; m.in('r2').textContent = Math.pow(m.v / 10, 2); m.in('r3').textContent = Math.round(m.v * .3); m.in('dbl').textContent = m.v > 65 ? 'Half of it' : 'Double it'; World.wake(900); };
        range.addEventListener('input', (e) => { set(+e.target.value); Sound.play('tap'); }); m.in('dbl').onclick = () => { set(m.v > 65 ? Math.round(m.v / 20) * 10 : m.v * 2); Sound.play('drive'); };
        m.in('brk').onclick = () => { if (m.t >= 0) settle(m); m.shown = Math.pow(m.v / 10, 2); m.t = 0; Sound.play('go'); World.wake(12000); }; set(50);
      },
      /* The car drives through a road that stands still. Once it has stopped the camera flies up to it and the strip is laid out again. */
      tick(m, dt) {
        const st = World.st, tot = Math.pow(m.v / 10, 2), re = m.v * .3; let far = Math.max(16, m.shown), on = 1;
        if (m.t >= 0) {
          m.t += dt; const T = 2 * (tot - re) / (m.v / 3.6), was = st.ahead; let gone = re * Math.min(1, m.t); if (m.t >= 1) { const k = Math.min(1, (m.t - 1) / T); gone = re + (tot - re) * (1 - (1 - k) * (1 - k)); if (!m.hit) { m.hit = true; Sound.play('light'); } }
          st.ahead = gone; st.spin -= (gone - was) / .342; st.brake = m.t > 1 ? 1 : 0; st.nose += ((m.t > 1 && m.t < 1 + T ? .020 : 0) - st.nose) * Math.min(1, dt * 9); const back = m.t - 2.4 - T; if (back > 0) { far = 22; on = Math.max(0, 1 - back * 4); m.follow = gone * EZ(Math.min(1, back / 1.25)); if (back > 1.35) { settle(m); on = 0; } }
        } else { m.shown += (tot - m.shown) * Math.min(1, dt * 6); st.brake += (0 - st.brake) * Math.min(1, dt * 6); st.nose = 0; }
        st.band = [2.2, Math.min(re, m.shown), m.shown, on]; const k = clamp((far - 24) / 70, 0, 1); glide(frame(3.2, -2.2 - far, { sky: -.03 + .155 * k * k * (3 - 2 * k), side: -.20 }), dt);
        label('end', `${tot} m`, [0, .1, -2.2 - m.shown], `big${on < .5 ? ' off' : ''}`); label('one', 'one second', [-1.55, .1, -2.2 - Math.min(re, m.shown) / 2], `amber side${on < .5 ? ' off' : ''}`);
      } },
    /* the reaction game */
    reaction: {
      html: () => `<section class="rig panel"><h3>How fast are you really?</h3><p id="rt" style="min-height:44px">Press start and keep your thumb there. When the car ahead brakes, press again.</p>${read([['r1', 's', 'your reaction'], ['r2', 'm', 'gone at 50 km/h'], ['r3', 'm', 'gone at 120 km/h']])}<button type="button" class="go" id="brk">Start</button></section>`,
      car: false, low: .9,
      start(m) {
        m.ph = 'idle'; m.lead = car(-12, { paint: PAINT.r }); World.extras.push(m.lead); const bt = m.in('brk'), say = (t) => { m.in('rt').textContent = t; }, nums = (l) => l.forEach((v, i) => { m.in('r' + (i + 1)).textContent = v; }); nums(['0.00', '0', '0']); m.in('brk').parentNode.classList.add('unread');
        const rest = () => { m.ph = 'done'; bt.textContent = 'Try again'; bt.className = 'go'; };
        const hit = (e) => {
          e.preventDefault(); if (m.ph === 'idle' || m.ph === 'done') { m.ph = 'wait'; m.at = 1.7 + Math.random() * 3.3; m.clock = 0; bt.textContent = 'Brake'; bt.className = 'go red'; say('Wait for the brake lights.'); Sound.play('drive'); return; }
          if (m.ph === 'wait') { rest(); say('Too early. The brake lights weren\'t on yet.'); Sound.play('wrong'); return; }
          const s = (performance.now() - m.t0) / 1000; rest(); bt.parentNode.classList.remove('unread'); nums([s.toFixed(2), (s * 50 / 3.6).toFixed(1), (s * 120 / 3.6).toFixed(1)]); Sound.play('right');
          say(s < .8 ? 'Quick, because you were ready for it. The test counts 1 second: 15 m at 50.' : s < 1.35 ? 'About what the test counts: 1 second. That\'s 15 m at 50 and 36 m at 120.' : 'Slower than the 1 second the test counts. Each second costs 15 m at 50.');
        }; bt.addEventListener('pointerdown', hit); bt.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') hit(e); });
      },
      tick(m, dt) {
        const st = World.st; m.sp = (m.sp || 0) + (13 - (m.sp || 0)) * Math.min(1, dt * 1.6); st.s += m.sp * dt; m.lead.spin = -st.s / .342;
        if (m.ph === 'wait') { m.clock += dt; if (m.clock > m.at) { m.ph = 'go'; m.t0 = performance.now(); m.lead.brake = 1; World.wake(4000); } } else if (m.ph !== 'go') m.lead.brake += (0 - m.lead.brake) * Math.min(1, dt * 1.6);
        m.gap = (m.gap || 12) + ((m.ph === 'go' ? 9.2 : 12) - (m.gap || 12)) * Math.min(1, dt * (m.ph === 'go' ? 1.1 : 2)); m.lead.z = -m.gap; glide(gaze([.05, 1.42, .8], .165, 37), dt);
      } },
    /* dipped and full beam */
    headlights: {
      html: () => `<section class="rig panel"><h3>What can you see?</h3><p id="rt"></p>${seg('beam', [['low', 'Dipped, 40 m'], ['high', 'Full beam, 100 m']], 'low')}</section>`,
      car: false, dark: .02, key: .5,
      start(m) {
        [[2.45, -64, -1.35], [-1.2, -90, 1.75]].forEach(([x, z, h]) => World.extras.push({ kind: 'walker', x, z, h, dim: 1, k: 1.08 }));
        const set = (v, first) => { m.b = v; World.to(World.st, 'low', v === 'low' ? 1.3 : 1.0, 240, 'soft'); World.to(World.st, 'high', v === 'high' ? 2.0 : 0, 240, 'soft'); m.in('rt').textContent = v === 'low' ? 'Dipped lights reach 40 m. Can you spot the two people?' : 'Full beam reaches 100 m. There they are.'; if (!first) Sound.play('light'); }; m.seg('beam', set); set('low', true);
      },
      tick(m, dt) { glide(gaze([0, 2.3, -.6], .185, 25), dt); World.extras.forEach((w) => { w.dim += ((m.b === 'high' ? 1 : .10) - w.dim) * Math.min(1, dt * 7); }); label('a', '40 m', [-2.95, .1, -40], `mid${m.b === 'low' ? ' on' : ''}`); label('b', '100 m', [-5.4, .1, -100], `mid${m.b === 'high' ? ' on' : ''}`); } },
    /* how far away you have to park */
    'park-distances': {
      html: () => `<section class="rig panel"><h3>Park at least this far away</h3>${seg('what', [['hyd', 'Hydrant'], ['x', 'Crossing'], ['jun', 'Junction']], 'hyd')}${seg('what', [['bus', 'Bus stop'], ['rail', 'Railway'], ['tl', 'Lights']], '')}</section>`,
      low: .5, key: 1.9,
      start(m) {
        const D = { hyd: [5, 'hydrant'], x: [5, 'c195'], jun: [10, 'c020'], bus: [12, 'bus'], rail: [15, 'c025'], tl: [20, 'light-red'] }; m.far = 0;
        const put = (v) => { const [d, k] = D[v]; m.want = d; World.extras.length = 0; const z = -2.2 - d; World.extras.push(/^c/.test(k) ? { kind: 'sign', name: k, dim: 1, lit: .95, m: new Float32Array([1.5, 0, 0, 0, 0, 1.5, 0, 0, 0, 0, 1.5, 0, 2.5, 2.2, z, 1]) } : k === 'bus' ? { kind: 'bus', x: .5, z: z - 4.8, h: 0, head: 1, tail: 1, brake: 0, dim: 1 } : { kind: k, x: 2.4, z, h: k === 'light-red' ? Math.PI : 0, dim: 1, k: k === 'hydrant' ? 1.9 : 1.35 }); World.wake(900); };
        m.seg('what', (v) => { put(v); Sound.play('tap'); }); put('hyd');
      },
      tick(m, dt) { m.far += (m.want - m.far) * Math.min(1, dt * 5); World.st.band = [2.2, m.far, m.far, 1]; World.st.head = .4; const k = clamp((m.far - 5) / 15, 0, 1); glide(frame(3.0, -3.4 - Math.max(m.far, 8), { sky: -.05 + .13 * k, side: -.24, y0: run.y0 + .05, fov: 34 }), dt); label('d', `${m.want} m`, [-1.7, .1, -2.2 - m.far / 2], 'big side'); } },
    /* the warning triangle */
    breakdown: {
      html: () => `<section class="rig panel"><h3>How far back does the triangle go?</h3><p>You're coming up behind a car that broke down. This is all the warning you get.</p>${seg('where', [['20', 'Town'], ['50', 'Country road'], ['100', 'Motorway']], '20')}</section>`,
      car: false, dark: .02, key: .7,
      start(m) { m.z = 20; m.bad = car(-40, { paint: PAINT.s, x: .85, head: 0 }); m.tri = { kind: 'triangle', x: .35, z: -12.4, h: 0, tail: 1, dim: 1, k: 1.3 }; World.extras.push(m.bad, m.tri); m.want = 20; m.t = 0; m.seg('where', (v) => { m.want = +v; Sound.play('drive'); }); },
      tick(m, dt) { m.t += dt; m.z += (m.want - m.z) * Math.min(1, dt * 3); m.bad.z = -12.4 - m.z - 2.2; const on = (m.t % .86) < .43; if (on !== m.on) { m.on = on; World.wake(300); } m.bad.blink = on ? 2 : 0; m.bad.tail = .45; glide(gaze([-.35, 1.5, .6], .2, 31, .3), dt); World.st.band = [12.6, m.z, m.z, .75]; label('d', `${m.want} m`, [-1.7, .1, -12.4 - m.z * .22], 'big side'); } }
  };
  /* the priority lessons: the test's own junctions, playing in a loop */
  const cross = (keys) => ({
    tall: true, html: () => `<section class="rig panel cross"><h3>Watch who goes first<span class="of" id="of"></span></h3><ol class="steps"></ol><button type="button" class="go glass" id="nx">Next junction</button></section>`,
    start(m) {
      const put = (k) => {
        const b = build(k); b.root = m.root; b.tags = new Map(); b.limit = m.top; m.box.textContent = ''; b.cars.forEach((c) => { const t = document.createElement('i'); t.className = 'tagn'; t.textContent = c.label; t.style.opacity = 0; m.box.appendChild(t); b.tags.set(c.label, t); }); m.in('of').textContent = `${keys.indexOf(k) + 1} of ${keys.length}`; show = b; begin(b); paintSteps(b);
        World.junction({ ...b.o, actors: b.cars, veil: m.top, cam: { p: [0, 63, 55], l: [0, 0, 55 - 63 / Math.tan(Math.atan2(63, 55) + Math.atan((1 - (m.y0 + m.top) + .035) * tan(40)))], fov: 40 } }).then(() => { if (show === b) World.plaza.actors = b.cars; }).catch(() => { if (show === b) api.toast('This scene needs a connection the first time.'); });
      }; let at = 0; m.in('nx').onclick = () => { at = (at + 1) % keys.length; Sound.play('drive'); put(keys[at]); }; put(keys[0]);
    },
    tick(m, dt) { tickShow(dt); }, stop() { show = null; }
  });
  Object.assign(M, { police: cross(['d049', 'd069', 'd038', 'd090']), 'prio-right': cross(['d047', 'd060', 'd072', 'd063']), 'prio-road': cross(['d066', 'd045', 'd076', 'd014']), 'prio-left': cross(['d015', 'd016', 'd041']), 'prio-special': cross(['d070', 'd073', 'd061', 'd078']), 'prio-order': cross(['d044', 'd043', 'd050', 'd057']) });
  function startRig(k, view, top) {
    stopRig(); const d = M[k], root = view.querySelector('.rig'), box = document.createElement('div'); if (!d || !root) return; box.className = 'pins'; box.setAttribute('aria-hidden', 'true'); document.body.appendChild(box); const groups = {}, bar = document.querySelector('.bar');
    run = { key: k, mac: d, root, top, box, age: 0, y1: top - .03, y0: (bar ? bar.offsetHeight : 110) / innerHeight + .07, labels: new Map(), pins: new Map(), in: (id) => root.querySelector('#' + id), seg: (g, f) => { groups[g] = f; root.querySelectorAll(`[data-g="${g}"] button`).forEach((b) => { b.onclick = () => run.pick(g, b.dataset.v); }); }, pick: (g, v) => { root.querySelectorAll(`[data-g="${g}"] button`).forEach((b) => b.setAttribute('aria-pressed', b.dataset.v === v)); groups[g](v); } };
    if (!d.tall) World.lab({ car: d.car, low: d.low, key: d.key, dark: d.dark, veil: top }).catch(() => {}); d.start(run);
    World.every((dt) => { if (!run) return; run.age += dt; run.mac.tick(run, dt); run.pins.forEach((p, key) => { const s = World.project(p), e = run.labels.get(key), up = scrollY ? scrollY * .4 : 0; e.style.opacity = s && run.age > .5 && !/off/.test(e.className) && s[1] < innerHeight * top - 4 && !(scrollY > 90) ? 1 : 0; if (s) { const side = /side/.test(e.className), x = clamp(s[0] - e.w * (side ? 1 : .5), 10, innerWidth - e.w - 10); e.style.transform = `translate(${x.toFixed(1)}px,${(s[1] - up).toFixed(1)}px) translateY(${side || /mid/.test(e.className) ? -50 : -112}%)`; } }); });
  }
  function stopRig() { if (!run) return; if (run.mac.stop) run.mac.stop(); run.box.remove(); run = null; World.every(null); World.extras.length = 0; World.st.band = [2.2, 0, 0, 0]; World.st.s += World.st.ahead; World.st.ahead = 0; World.st.brake = 0; }

  return { init: (a) => { api = a; live = a.live; }, scene: has2, open, close, get showing() { return !!show && !run; }, J, build,
    has: (k) => live() && !!M[k], html: (k) => M[k].html(), start: startRig, stop: stopRig, tall: (k) => !!(M[k] && M[k].tall) };
})();
