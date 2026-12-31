/* Theory's world, part 2: the renderer. Plain WebGL2, no library.
   The car stands at the origin and looks along -z. Driving moves the road, not the car. */
window.World = (() => {
  'use strict';
  const { SH } = window.Shaders;
  const TAU = Math.PI * 2, LOOP = 4096; // the road repeats after LOOP metres
  const mix = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const mix3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
  function mulM(a, b) { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; }
  const ID = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);

  let gl = null, cv = null, pw = 0, ph = 0, scale = 2, frameBuf, noiseT, P = {}, G = {}, T = {}, F = {}, hdr = true, msaa = 4;
  let raw = {}; // files loaded once, kept for rebuilding after the phone throws the graphics away

  /* ---------- the state everything is drawn from ---------- */
  const st = {
    t: 0, s: 40, v: 0, dawn: 0, wet: 1,
    low: 1, high: 0, tail: 1, brake: 0, tSweep: 1, head: 1, carOn: 1, key: 1, paint: [.74, .76, .78], roll: 0, pitch: 0, steer: 0, spin: 0,
    cam: { p: [0, 1.9, 8.4], l: [0, 1.0, -6], fov: 38, roll: 0 },
    veil: [.62, .86, .16, .8], expo: 1, bloom: .55, vig: .55, grain: .016, blur: 0, focus: [.5, .56], fade: 1, tint: [1, .1, .08, 0],
    moonAz: .066, moonEl: .20, moonPhase: Math.PI, moonI: 1, gantry: 1, gantryLit: 1, gantryAt: 74, gantryZ: -34,
    place: 'road', slide: 0, straight: 0, ahead: 0, nose: 0, band: [2.2, 0, 0, 0], exitZ: 150, exitGlow: 1, lampOn: 1, lampZ: 6, lampGap: 9, scroll: 0, torch: [200, 400, 230, 1], css: [402, 874]
  };
  const lamps = new Float32Array(120).fill(.5); // thirty lamps, four numbers each

  /* ---------- gl helpers ---------- */
  function program(name, vs, fs) {
    const p = gl.createProgram(); const sh = [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].map(([t, src]) => { const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s); return s; });
    gl.linkProgram(p); return { name, p, sh, u: {} };
  }
  function finish(o) {
    if (!gl.getProgramParameter(o.p, gl.LINK_STATUS)) { const log = o.sh.map((s) => gl.getShaderInfoLog(s)).join('\n') + gl.getProgramInfoLog(o.p); throw new Error(`shader ${o.name}: ${log}`); }
    const n = gl.getProgramParameter(o.p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(o.p, i), k = a.name.replace(/\[0\]$/, ''); const l = gl.getUniformLocation(o.p, a.name); if (l) o.u[k] = l; }
    const b = gl.getUniformBlockIndex(o.p, 'Frame'); if (b !== gl.INVALID_INDEX) gl.uniformBlockBinding(o.p, b, 0);
    o.sh.forEach((s) => gl.deleteShader(s));
    gl.useProgram(o.p); if (o.u.uN) gl.uniform1i(o.u.uN, 7);
    return o;
  }
  /** attrs: [location, data, size, type, normalised, divisor] */
  function mesh(attrs, index, count, inst) {
    const v = gl.createVertexArray(); gl.bindVertexArray(v);
    const bufs = attrs.map(([loc, data, size, type, nrm, div]) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, type || gl.FLOAT, !!nrm, 0, 0); if (div) gl.vertexAttribDivisor(loc, div); return b; });
    if (index) { const b = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, b); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW); }
    gl.bindVertexArray(null);
    return { v, n: index ? index.length : count, idx: index ? (index instanceof Uint32Array ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT) : 0, inst: inst || 0, bufs };
  }
  function draw(m, mode) {
    gl.bindVertexArray(m.v); const k = mode == null ? gl.TRIANGLES : mode;
    if (m.idx) { if (m.inst) gl.drawElementsInstanced(k, m.n, m.idx, 0, m.inst); else gl.drawElements(k, m.n, m.idx, 0); } else if (m.inst) gl.drawArraysInstanced(k, 0, m.n, m.inst); else gl.drawArrays(k, 0, m.n);
  }
  function tex(src, w, h, o) {
    const t = gl.createTexture(), q = o || {}; gl.bindTexture(gl.TEXTURE_2D, t);
    const inner = q.srgb ? gl.SRGB8_ALPHA8 : gl.RGBA8;
    if (src instanceof Uint8Array) gl.texImage2D(gl.TEXTURE_2D, 0, inner, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, src);
    else { gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, inner, gl.RGBA, gl.UNSIGNED_BYTE, src); }
    const wrap = q.repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, q.mips === false ? gl.LINEAR : gl.LINEAR_MIPMAP_LINEAR);
    if (q.mips !== false) { gl.generateMipmap(gl.TEXTURE_2D); if (T.aniso) gl.texParameterf(gl.TEXTURE_2D, T.aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(q.aniso || 4, T.anisoMax)); }
    return t;
  }
  function target(w, h, o) {
    const q = o || {}, r = { w, h, f: gl.createFramebuffer() }, fmt = hdr ? (q.small ? gl.R11F_G11F_B10F : gl.RGBA16F) : gl.RGBA8;
    r.t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, r.t);
    const levels = q.mips ? Math.min(7, Math.floor(Math.log2(Math.max(w, h))) + 1) : 1;
    gl.texStorage2D(gl.TEXTURE_2D, levels, fmt, w, h);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, q.mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, r.f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, r.t, 0);
    if (q.depth) { r.d = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, r.d); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, r.d); }
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) { drop(r); return null; }
    return r;
  }
  function drop(r) { if (!r) return; if (r.f) gl.deleteFramebuffer(r.f); if (r.t) gl.deleteTexture(r.t); if (r.c) gl.deleteRenderbuffer(r.c); if (r.d) gl.deleteRenderbuffer(r.d); }

  /* ---------- noise: four tiling channels made on the phone ---------- */
  function noise() {
    const N = 256, out = new Uint8Array(N * N * 4); let seed = 7;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const layer = (freqs, gain) => {
      const a = new Float32Array(N * N); let amp = 1, tot = 0;
      freqs.forEach((f) => {
        const g = new Float32Array(f * f); for (let i = 0; i < g.length; i++) g[i] = rnd();
        for (let y = 0; y < N; y++) { const v = y / N * f, y0 = v | 0, fy = v - y0, sy = fy * fy * (3 - 2 * fy), ya = (y0 % f) * f, yb = ((y0 + 1) % f) * f;
          for (let x = 0; x < N; x++) { const u = x / N * f, x0 = u | 0, fx = u - x0, sx = fx * fx * (3 - 2 * fx), xa = x0 % f, xb = (x0 + 1) % f;
            a[y * N + x] += amp * ((g[ya + xa] * (1 - sx) + g[ya + xb] * sx) * (1 - sy) + (g[yb + xa] * (1 - sx) + g[yb + xb] * sx) * sy); } }
        tot += amp; amp *= gain;
      });
      let lo = 1e9, hi = -1e9; for (const v of a) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
      return a.map((v) => (v - lo) / (hi - lo));
    };
    const r = layer([5, 11, 23, 47, 97], .55), g = layer([17, 37, 79, 128], .62), a = layer([4, 9, 19, 41, 83], .5);
    for (let i = 0; i < N * N; i++) { out[i * 4] = r[i] * 255; out[i * 4 + 1] = g[i] * 255; out[i * 4 + 2] = rnd() * 255; out[i * 4 + 3] = a[i] * 255; }
    return tex(out, N, N, { repeat: true, aniso: 8 });
  }

  /* ---------- shapes ---------- */
  class Solid { // collects boxes and rails into one mesh
    constructor() { this.p = []; this.n = []; this.c = []; this.i = []; }
    quad(a, b, c, d, m) { const n = norm(cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [d[0] - a[0], d[1] - a[1], d[2] - a[2]])), k = this.p.length / 3; [a, b, c, d].forEach((v) => { this.p.push(...v); this.n.push(...n); this.c.push(m); }); this.i.push(k, k + 1, k + 2, k, k + 2, k + 3); }
    box(x0, y0, z0, x1, y1, z1, m) {
      this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], m); this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], m);
      this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], m); this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], m);
      this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], m); this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], m); return this;
    }
    tube(a, b, r, m, k) { // round bar from a to b
      const d = norm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), s = norm(cross(d, Math.abs(d[1]) > .9 ? [1, 0, 0] : [0, 1, 0])), u = cross(s, d), n = k || 8, q = this.p.length / 3;
      for (let i = 0; i <= n; i++) { const t = i / n * TAU, v = [s[0] * Math.cos(t) + u[0] * Math.sin(t), s[1] * Math.cos(t) + u[1] * Math.sin(t), s[2] * Math.cos(t) + u[2] * Math.sin(t)];
        [a, b].forEach((e) => { this.p.push(e[0] + v[0] * r, e[1] + v[1] * r, e[2] + v[2] * r); this.n.push(...v); this.c.push(m); }); if (i < n) this.i.push(q + i * 2, q + i * 2 + 1, q + i * 2 + 3, q + i * 2, q + i * 2 + 3, q + i * 2 + 2); }
      return this;
    }
    done(inst) { const I = inst || new Float32Array([0, 0, 0, 0]); return mesh([[0, new Float32Array(this.p), 3], [1, new Float32Array(this.n), 3], [2, new Float32Array(this.c), 1], [3, I, 4, 0, 0, 1]], new Uint16Array(this.i), 0, I.length / 4); }
  }
  function buildShapes() {
    // ground: one sheet from the hillside to the drop towards the sea, finer close to the car
    const X = [-90, -60, -42, -30, -22, -16, -12, -9.6, -8.2, -7.4, -6.9, -6.4, -6.39, -4, -1.75, 0, 1.6, 3.29, 3.3, 3.9, 4.6, 5.6, 7.2, 9.5, 13, 20], Zn = 130, gp = [], gi = [];
    for (let j = 0; j < Zn; j++) { const z = 16 - Math.pow(j / (Zn - 1), 2.1) * 330; X.forEach((x) => gp.push(x, z)); }
    for (let j = 0; j < Zn - 1; j++) for (let i = 0; i < X.length - 1; i++) { const a = j * X.length + i; gi.push(a, a + 1, a + X.length + 1, a, a + X.length + 1, a + X.length); }
    G.ground = mesh([[0, new Float32Array(gp), 2]], new Uint16Array(gi));
    // guard rail on the sea side: a W-shaped band, 8 m a piece, with its posts
    const rail = new Solid(), prof = [[0, .52], [.045, .55], [.045, .61], [0, .65], [0, .69], [.045, .73], [.045, .79], [0, .82]];
    for (let i = 0; i < prof.length - 1; i++) { const [a, b] = prof[i], [c, d] = prof[i + 1]; for (let k = 0; k < 4; k++) rail.quad([2.92 - a, b, -k * 2], [2.92 - a, b, -k * 2 - 2], [2.92 - c, d, -k * 2 - 2], [2.92 - c, d, -k * 2], 0); }
    for (let k = 0; k < 2; k++) rail.box(2.95, -.3, -k * 4 - .06, 3.05, .80, -k * 4 + .06, 3);
    G.rail = rail.done(new Float32Array(Array.from({ length: 28 }, (_, i) => [0, 0, -i * 8, 0]).flat())); G.railSpan = 224;
    // white marker posts on the hillside
    const post = new Solid().box(-5.98, 0, -.05, -5.88, .95, .05, 1).box(-5.985, .70, -.055, -5.875, .88, .055, 2);
    G.post = post.done(new Float32Array(Array.from({ length: 7 }, (_, i) => [0, 0, -i * 32 - 6, 0]).flat()));
    // everything that throws light back
    const gI = [], gK = []; const add = (x, y, z, r, c, k) => { gI.push(x, y, z, r); gK.push(...c, k); };
    for (let i = 0; i < 14; i++) { add(-1.75, .02, -i * 16 - 5.5, .045, [1, .93, .80], 9); add(-1.75, .02, -i * 16 - 13.5, .045, [1, .93, .80], 9); }
    for (let i = 0; i < 14; i++) add(2.86, .67, -i * 16 - 3.9, .050, [1, .10, .05], 16);
    for (let i = 0; i < 7; i++) add(-5.87, .80, -i * 32 - 5.94, .055, [.95, .97, 1], 14);
    G.glint = mesh([[0, new Float32Array(gI), 4, 0, 0, 1], [1, new Float32Array(gK), 4, 0, 0, 1]], null, 4, gI.length / 4);
    // plants: pines and cypresses up the hillside, olives lower down, dry grass along both edges
    let sd = 11; const rn = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; }, pi = [], pk = []; const plant = (x, z, h, k) => { pi.push(x, z, h, k); pk.push(rn() < .5 ? 1 : -1, .7 + .6 * rn()); };
    for (let i = 0; i < 26; i++) { const x = -11 - Math.pow(rn(), 1.6) * 34; plant(x, -rn() * 224, rn() < .55 ? 5.5 + rn() * 4 : 6.5 + rn() * 5, rn() < .5 ? 0 : 1); }
    for (let i = 0; i < 18; i++) plant(-8.6 - rn() * 7, -rn() * 224, 2.6 + rn() * 2.4, 2);
    for (let i = 0; i < 60; i++) plant(-7.5 - rn() * 4, -rn() * 224, .8 + rn() * 1.1, 3);
    for (let i = 0; i < 46; i++) plant(3.5 + rn() * 1.8, -rn() * 224, .9 + rn() * .9, 3);
    G.plants = mesh([[0, new Float32Array(pi), 4, 0, 0, 1], [1, new Float32Array(pk), 2, 0, 0, 1]], null, 4, pk.length / 2);
    // the gantry over the road. The panel itself is a separate quad with its own picture
    const f = new Solid();
    [-6.05, 3.55].forEach((x) => { f.tube([x, -1, 0], [x, 8.35, 0], .15, 3, 12); f.box(x - .3, -.2, -.3, x + .3, .28, .3, 3); });
    [[5.5, .0], [8.1, .0], [5.5, -.75], [8.1, -.75]].forEach(([y, z]) => f.tube([-6.05, y, z], [3.55, y, z], .055, 3, 8));
    for (let i = 0; i <= 8; i++) { const x = -6.05 + i * 1.2; f.tube([x, 5.5, 0], [x, 8.1, 0], .03, 3, 6); f.tube([x, 5.5, 0], [x, 5.5, -.75], .025, 3, 6); f.tube([x, 8.1, 0], [x, 8.1, -.75], .025, 3, 6); if (i < 8) f.tube([x, i % 2 ? 5.5 : 8.1, -.75], [x + 1.2, i % 2 ? 8.1 : 5.5, -.75], .025, 3, 6); }
    G.gantry = f.done();
    // tunnel: straight walls, then a vault. Rows are as dense as the road's
    const arc = [[-5.35, 0, 1, 0], [-5.35, 1.2, 1, 0], [-5.35, 2.3, 1, 0]]; for (let i = 0; i <= 14; i++) { const a = Math.PI - i / 14 * Math.PI, cx = Math.cos(a), sy = Math.sin(a); arc.push([cx * 5.35, 2.3 + sy * 4.15, -cx / 5.35, -sy / 4.15]); } arc.push([5.35, 2.3, -1, 0], [5.35, 1.2, -1, 0], [5.35, 0, -1, 0]);
    let run = 0; const tp = [], tn = [], ti = []; const along = arc.map((q, i) => (run += i ? Math.hypot(q[0] - arc[i - 1][0], q[1] - arc[i - 1][1]) : 0)), TZ = 90;
    for (let j = 0; j < TZ; j++) { const z = 16 - Math.pow(j / (TZ - 1), 1.7) * 320; arc.forEach((q, i) => { const l = Math.hypot(q[2], q[3]); tp.push(q[0] - 1.75, q[1], z, along[i]); tn.push(q[2] / l, q[3] / l); }); }
    for (let j = 0; j < TZ - 1; j++) for (let i = 0; i < arc.length - 1; i++) { const a = j * arc.length + i; ti.push(a, a + 1, a + arc.length + 1, a, a + arc.length + 1, a + arc.length); }
    G.tunnel = mesh([[0, new Float32Array(tp), 4], [1, new Float32Array(tn), 2]], new Uint16Array(ti));
    // wheel: a lathed tyre and a flat face
    const pr = [[-.10, .235], [-.105, .27], [-.10, .318], [-.075, .338], [0, .342], [.075, .338], [.10, .318], [.105, .27], [.094, .250], [.070, .243], [.064, .225], [.056, .10], [.060, .034], [.060, 0]], wp = [], wn = [], wi = [], K = 48;
    pr.forEach(([x, r], i) => { const a = pr[Math.max(0, i - 1)], b = pr[Math.min(pr.length - 1, i + 1)]; let nx = -(b[1] - a[1]), nr = b[0] - a[0]; const l = Math.hypot(nx, nr); nx /= l; nr /= l; for (let k = 0; k <= K; k++) { const t = k / K * TAU; wp.push(x, Math.sin(t) * r, Math.cos(t) * r); wn.push(nx, nr * Math.sin(t), nr * Math.cos(t)); } });
    for (let i = 0; i < pr.length - 1; i++) for (let k = 0; k < K; k++) { const a = i * (K + 1) + k; wi.push(a, a + 1, a + K + 2, a, a + K + 2, a + K + 1); }
    G.wheel = mesh([[0, new Float32Array(wp), 3], [1, new Float32Array(wn), 3]], new Uint16Array(wi));
    // car: half of it is stored, the other half is its mirror image
    const b = raw.car, dv = new DataView(b), nv = dv.getUint32(0, true), ni = dv.getUint32(4, true), p = new Int16Array(b, 8, nv * 3), n = new Int16Array(b, 8 + nv * 6, nv * 3), ix = new Uint16Array(b, 8 + nv * 12, ni);
    const cp = new Int16Array(nv * 8), cn = new Int16Array(nv * 8), ci = new Uint16Array(ni * 2);
    for (let i = 0; i < nv; i++) { // model: x side, y forward, z up  ->  world: x, y up, -z forward
      const X0 = p[i * 3], Y0 = p[i * 3 + 1], Z0 = p[i * 3 + 2], a = n[i * 3], c = n[i * 3 + 1], d = n[i * 3 + 2];
      cp.set([X0, Z0, -Y0, 0], i * 4); cn.set([a, d, -c, 0], i * 4); cp.set([-X0, Z0, -Y0, 0], (nv + i) * 4); cn.set([-a, d, -c, 0], (nv + i) * 4); }
    for (let i = 0; i < ni; i += 3) { ci.set([ix[i], ix[i + 1], ix[i + 2]], i); ci.set([ix[i] + nv, ix[i + 2] + nv, ix[i + 1] + nv], ni + i); }
    G.car = mesh([[0, cp, 4, gl.SHORT, true], [1, cn, 4, gl.SHORT, true]], ci);
    G.empty = { v: gl.createVertexArray(), n: 3, idx: 0, inst: 0 };
  }

  /* ---------- the real sky over Athens ---------- */
  function buildStars() {
    const b = raw.stars, dv = new DataView(b), n = dv.getUint16(0, true); if (!n) return;
    const now = new Date(), sunUp = sunAlt(now) > -12; const when = sunUp ? new Date(now.getFullYear(), now.getMonth(), now.getDate(), 22, 0) : now; // by day, show tonight at ten
    const jd = when / 86400000 + 2440587.5, lst = ((280.46061837 + 360.98564736629 * (jd - 2451545) + 23.74) % 360 + 360) % 360, lat = 37.85 * Math.PI / 180, P0 = [], M = [], look = 128 * Math.PI / 180; // the coast road runs to the south-east
    for (let i = 0; i < n; i++) {
      const o = 2 + i * 6, ra = dv.getUint16(o, true) / 65535 * 360, de = dv.getInt16(o + 2, true) / 32767 * Math.PI / 2, mag = dv.getUint8(o + 4) / 35 - 1.6, bv = dv.getUint8(o + 5) / 100 - .4;
      const ha = (lst - ra) * Math.PI / 180, sa = Math.sin(de) * Math.sin(lat) + Math.cos(de) * Math.cos(lat) * Math.cos(ha); if (sa < 0) continue;
      const az = Math.atan2(-Math.sin(ha) * Math.cos(de), Math.sin(de) * Math.cos(lat) - Math.cos(de) * Math.sin(lat) * Math.cos(ha)) - look, c = Math.sqrt(1 - sa * sa);
      P0.push(Math.sin(az) * c, sa, -Math.cos(az) * c); M.push(mag, bv);
    }
    { const ra = 192.85, de = 27.13 * Math.PI / 180, ha = (lst - ra) * Math.PI / 180, sa = Math.sin(de) * Math.sin(lat) + Math.cos(de) * Math.cos(lat) * Math.cos(ha); galaxy = [Math.atan2(-Math.sin(ha) * Math.cos(de), Math.sin(de) * Math.cos(lat) - Math.cos(de) * Math.sin(lat) * Math.cos(ha)) - look, sa, Math.sqrt(1 - sa * sa)]; }
    G.stars = mesh([[0, new Float32Array(P0), 3], [1, new Float32Array(M), 2]], null, M.length / 2); G.starDirs = P0;
    const syn = 29.530588853, age = (((when / 86400000 + 2440587.5 - 2451550.1) % syn) + syn) % syn; st.moonPhase = age / syn * TAU; // 0 new, pi full
    st.moonI = .55 + .45 * (1 - Math.cos(st.moonPhase)) / 2;
  }
  function sunAlt(d) { const n = d / 86400000 + 2440587.5 - 2451545, g = (357.528 + .9856003 * n) * Math.PI / 180, L = (280.46 + .9856474 * n + 1.915 * Math.sin(g)) * Math.PI / 180, e = .40909, de = Math.asin(Math.sin(e) * Math.sin(L)), ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L)), lst = (280.46061837 + 360.98564736629 * n + 23.74) * Math.PI / 180, la = .6606; return Math.asin(Math.sin(de) * Math.sin(la) + Math.cos(de) * Math.cos(la) * Math.cos(lst - ra)) * 180 / Math.PI; }

  /* ---------- pictures drawn on the phone: number plate and gantry ---------- */
  function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d', { willReadFrequently: w < 100 })]; }
  function setTex(name, c, o) { if (T[name]) gl.deleteTexture(T[name]); T[name] = tex(c, 0, 0, { srgb: true, aniso: 8, ...o }); }
  const words = { plate: 'THE 1501', gantry: null };
  function paintPlate() {
    const [c, x] = canvas(512, 112); x.fillStyle = '#F4F4EE'; x.fillRect(0, 0, 512, 112); x.strokeStyle = '#111'; x.lineWidth = 5; x.beginPath(); x.roundRect(4, 4, 504, 104, 12); x.stroke();
    x.fillStyle = '#0B3FA8'; x.beginPath(); x.roundRect(7, 7, 46, 98, 9); x.fill(); x.fillStyle = '#FFD400'; for (let i = 0; i < 12; i++) { x.beginPath(); x.arc(30 + Math.cos(i / 12 * TAU) * 14, 36 + Math.sin(i / 12 * TAU) * 14, 2.4, 0, TAU); x.fill(); } x.fillStyle = '#fff'; x.font = '700 26px Flex,"Roboto Flex",sans-serif'; x.textAlign = 'center'; x.fillText('GR', 30, 92);
    x.fillStyle = '#101010'; x.font = '640 88px Flex,"Roboto Flex",sans-serif'; try { x.fontStretch = 'semi-condensed'; } catch (_) {} x.fillText(words.plate, 284, 87, 430); setTex('plate', c);
  }
  function paintGantry() {
    const g = words.gantry || { a: 'Theory test', b: 'Friday 15 January', n: '15', u: 'days' };
    const [c, x] = canvas(1280, 440), F1 = 'Flex,"Roboto Flex",sans-serif'; x.fillStyle = '#00713F'; x.fillRect(0, 0, 1280, 440); x.strokeStyle = '#fff'; x.lineWidth = 11; x.beginPath(); x.roundRect(22, 22, 1236, 396, 34); x.stroke();
    x.fillStyle = '#fff'; x.textBaseline = 'alphabetic'; x.textAlign = 'left'; try { x.fontStretch = 'expanded'; } catch (_) {}
    x.font = `650 112px ${F1}`; x.fillText(g.a, 84, 222, g.n ? 760 : 1110); x.font = `500 62px ${F1}`; x.fillText(g.b, 86, 322, g.n ? 760 : 1110);
    if (g.n) { x.textAlign = 'right'; x.font = `760 268px ${F1}`; x.fillText(g.n, 1196, 282, 420); x.font = `560 62px ${F1}`; x.fillText(g.u, 1192, 366, 400); } setTex('gantry', c);
  }

  /* ---------- set up ---------- */
  function build() {
    gl.getExtension('EXT_color_buffer_float'); gl.getExtension('EXT_color_buffer_half_float'); gl.getExtension('OES_texture_float_linear');
    T = {}; G = {}; F = {}; T.aniso = gl.getExtension('EXT_texture_filter_anisotropic'); T.anisoMax = T.aniso ? gl.getParameter(T.aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT) : 1;
    try { if ('drawingBufferColorSpace' in gl) gl.drawingBufferColorSpace = 'display-p3'; } catch (_) {}
    const ms = gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES) || []; msaa = Math.min(4, ms.length ? Math.max(...ms) : 0);
    P = {}; Object.keys(SH).forEach((k) => { P[k] = Array.isArray(SH[k]) ? program(k, SH[k][0], SH[k][1]) : k === 'quad' ? null : program(k, SH.quad, SH[k]); }); delete P.quad;
    Object.values(P).forEach(finish);
    frameBuf = gl.createBuffer(); gl.bindBuffer(gl.UNIFORM_BUFFER, frameBuf); gl.bufferData(gl.UNIFORM_BUFFER, frameData.byteLength, gl.DYNAMIC_DRAW); gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, frameBuf);
    noiseT = noise(); T.plants = tex(raw.plants, 0, 0, { srgb: true, aniso: 4 }); buildShapes(); buildStars(); paintPlate(); paintGantry();
    resize(true);
  }
  function resize(force) {
    const w = Math.max(2, Math.round(cv.clientWidth * scale)), h = Math.max(2, Math.round(cv.clientHeight * scale));
    if (!force && w === pw && h === ph) return; pw = w; ph = h; cv.width = w; cv.height = h;
    Object.values(F).forEach((x) => Array.isArray(x) ? x.forEach(drop) : drop(x)); F = {};
    F.main = target(w, h, { small: true });
    if (!F.main) { hdr = false; msaa = 0; F.main = target(w, h, {}); }
    F.ms = { w, h, f: gl.createFramebuffer(), c: gl.createRenderbuffer(), d: gl.createRenderbuffer() };
    gl.bindFramebuffer(gl.FRAMEBUFFER, F.ms.f); gl.bindRenderbuffer(gl.RENDERBUFFER, F.ms.c); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, msaa, hdr ? gl.R11F_G11F_B10F : gl.RGBA8, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, F.ms.c);
    gl.bindRenderbuffer(gl.RENDERBUFFER, F.ms.d); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, msaa, gl.DEPTH_COMPONENT24, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, F.ms.d);
    F.refl = target(Math.ceil(w / 2), Math.ceil(h / 2), { small: true, depth: true, mips: true });
    F.b = []; let bw = w, bh = h; for (let i = 0; i < 6; i++) { bw = Math.max(2, Math.ceil(bw / 2)); bh = Math.max(2, Math.ceil(bh / 2)); F.b.push(target(bw, bh, { small: true })); }
    F.u = F.b.slice(0, 5).map((x) => target(x.w, x.h, { small: true }));
    F.s = [target(F.b[1].w, F.b[1].h, { small: true }), target(F.b[2].w, F.b[2].h, { small: true }), target(F.b[3].w, F.b[3].h, { small: true }), target(F.b[2].w, F.b[2].h, { small: true })];
  }

  /* ---------- what stands beside the road: a sign, or a board of lamps ---------- */
  const things = []; let cuts = null; const pics = new Map();
  /** Outline of a plate -> its rim, and where its pole goes. */
  function plate(name) {
    if (G['pl:' + name]) return G['pl:' + name];
    const polys = cuts.cut[name], [pw0, ph0] = cuts.size[name], m = Math.max(pw0, ph0), w = pw0 / m, h = ph0 / m, th = .030, P0 = [], N0 = [], I0 = []; let low = -1e9, lowX = 0, lowN = 0;
    polys.forEach((c) => {
      const n = c.length / 2, pt = []; for (let i = 0; i < n; i++) pt.push([(c[i * 2] / 2000 - .5) * w, (.5 * h - c[i * 2 + 1] / 2000 * w)]);
      let area = 0; for (let i = 0; i < n; i++) { const a = pt[i], b = pt[(i + 1) % n]; area += a[0] * b[1] - b[0] * a[1]; } if (area < 0) pt.reverse();
      pt.forEach((p) => { const y = -p[1]; if (y > low + .004) { low = y; lowX = p[0]; lowN = 1; } else if (y > low - .004) { lowX += p[0]; lowN++; } });
      const nr = pt.map((p, i) => { const q = pt[(i + 1) % n], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return [(q[1] - p[1]) / l, -(q[0] - p[0]) / l]; });
      for (let i = 0; i < n; i++) { const a = pt[i], b = pt[(i + 1) % n], pr = nr[(i + n - 1) % n], nx = nr[(i + 1) % n], me = nr[i]; const soft = (u, v) => (u[0] * v[0] + u[1] * v[1] > .75 ? norm([u[0] + v[0], u[1] + v[1], 0]) : [v[0], v[1], 0]);
        const na = soft(pr, me), nb = soft(nx, me), k = P0.length / 3; [[a, na, 0], [b, nb, 0], [b, nb, -th], [a, na, -th]].forEach(([p, q, z]) => { P0.push(p[0], p[1], z); N0.push(...q); }); I0.push(k, k + 2, k + 1, k, k + 3, k + 2); }
    });
    const f = new Float32Array([-w / 2, -h / 2, 0, w / 2, -h / 2, 0, w / 2, h / 2, 0, -w / 2, h / 2, 0]), fn = new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]), fi = new Uint16Array([0, 1, 2, 0, 2, 3]);
    const px = lowX / lowN, own = Math.abs(px) < .5 && polys.length ? low : h / 2;
    const pole = new Solid(); pole.tube([px, -6, -th - .040], [px, Math.max(-own + .55 * h, -own + .1), -th - .040], .030, 3, 14);
    return (G['pl:' + name] = { w, h, face: mesh([[0, f, 3], [1, fn, 3]], fi), rim: mesh([[0, new Float32Array(P0), 3], [1, new Float32Array(N0), 3]], new Uint16Array(I0)), pole: mesh([[0, new Float32Array(pole.p), 3], [1, new Float32Array(pole.n), 3]], new Uint16Array(pole.i)) });
  }
  function board() {
    if (G.board) return G.board; const w = 1, h = .75, b = new Solid(), t = .035; // housing with a visor
    b.box(-w / 2 - t, -h / 2 - t, -.16, w / 2 + t, h / 2 + t, -.008, 4); b.box(-w / 2 - t, h / 2 + t - .012, -.02, w / 2 + t, h / 2 + t, .085, 4); b.box(-w / 2 - t, -h / 2 - t, -.02, -w / 2 - t + .012, h / 2 + t, .04, 4); b.box(w / 2 + t - .012, -h / 2 - t, -.02, w / 2 + t, h / 2 + t, .04, 4);
    const pole = new Solid(); pole.tube([-.30, -6, -.09], [-.30, -h / 2, -.09], .034, 3, 14); pole.tube([.30, -6, -.09], [.30, -h / 2, -.09], .034, 3, 14);
    const f = new Float32Array([-w / 2, -h / 2, 0, w / 2, -h / 2, 0, w / 2, h / 2, 0, -w / 2, h / 2, 0]), m3 = (x) => mesh([[0, new Float32Array(x.p), 3], [1, new Float32Array(x.n), 3]], new Uint16Array(x.i));
    return (G.board = { w, h, face: mesh([[0, f, 3], [1, new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]), 3]], new Uint16Array([0, 1, 2, 0, 2, 3])), rim: m3(b), pole: m3(pole) });
  }
  /** Pictures are kept for a while, the oldest go first. */
  function picture(name) {
    let e = pics.get(name); if (e) { pics.delete(name); pics.set(name, e); return e; }
    e = { t: null, ready: null }; pics.set(name, e);
    e.ready = fetch(`${st.base}signs/${name}.webp`).then((r) => { if (!r.ok) throw new Error(name); return r.blob(); }).then((b) => createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })).then((b) => { if (pics.get(name) === e && gl) { e.t = tex(b, 0, 0, { srgb: true, aniso: 8 }); wake(400); } }).catch(() => { pics.delete(name); });
    while (pics.size > 14) { const [k, v] = pics.entries().next().value; pics.delete(k); if (v.t) gl.deleteTexture(v.t); }
    return e;
  }
  const LW = 64, LH = 48; let ledC = null, ledX = null;
  function thingMatrix(o) { // stands at the spot on the road where it lines up with its place on the screen
    const c = st.cam, k = 2 * C.th * o.dist, wy = (.5 - o.y + st.slide) * k, wx = (o.x - .5) * k * C.asp, size = o.size * k; // size: share of the screen height
    const p = [c.p[0] + C.f[0] * o.dist + C.r[0] * wx + C.u[0] * wy, c.p[1] + C.f[1] * o.dist + C.r[1] * wx + C.u[1] * wy, c.p[2] + C.f[2] * o.dist + C.r[2] * wx + C.u[2] * wy];
    p[2] -= o.away; if (o.away < 0) p[0] += -o.away * .42;
    const cy = Math.cos(o.yaw), sy = Math.sin(o.yaw), cx = Math.cos(o.tip), sx = Math.sin(o.tip), s = size * o.grow; o.real = size;
    return new Float32Array([cy * s, 0, -sy * s, 0, sy * sx * s, cx * s, cy * sx * s, 0, sy * cx * s, -sx * s, cy * cx * s, 0, p[0], p[1], p[2], 1]);
  }
  function drawThings(mir) {
    for (const o of things) {
      if (o.away < -9 || o.grow <= 0 || (o.kind === 'sign' && !(o.pic && o.pic.t))) continue; const M = thingMatrix(o), g = o.kind === 'led' ? board() : plate(o.name), u = use(P.sign);
      gl.uniform1f(u.uMir, mir); gl.uniformMatrix4fv(u.uM, false, M); gl.uniform4f(u.uSz, g.w, g.h, Math.max(o.real, .5), o.dim); gl.uniform1f(u.uLit, o.lit); gl.uniform1f(u.uFlash, o.flash); gl.uniform1f(u.uSweep, o.sweep); gl.uniform1i(u.uPic, 1);
      if (o.pole > 0) { gl.uniform1f(u.uPart, 3); draw(g.pole); }
      gl.uniform1f(u.uPart, o.kind === 'led' ? 4 : 1); draw(g.rim);
      if (o.kind === 'led') { const v = use(P.led); gl.uniform1f(v.uMir, mir); gl.uniformMatrix4fv(v.uM, false, M); gl.uniform4f(v.uSz, g.w, g.h, 1, o.dim); gl.uniform2f(v.uGrid, LW, LH); gl.uniform1f(v.uOn, o.lit); gl.uniform3f(v.uInk, 1, .50, .055); gl.uniform1i(v.uPic, 1); bindT(1, T.led); draw(g.face); continue; }
      const e = o.pic; if (!e || !e.t) continue; bindT(1, e.t); gl.uniform1f(u.uPart, 0); if (msaa) gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE); draw(g.face); gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    }
  }
  function drawPlate(name, M, mir, lit, dim) {
    const e = picture(name); if (!e.t) return; const g = plate(name), u = use(P.sign); gl.uniform1f(u.uMir, mir); gl.uniformMatrix4fv(u.uM, false, M); gl.uniform4f(u.uSz, g.w, g.h, 1, dim == null ? 1 : dim); gl.uniform1f(u.uLit, lit); gl.uniform1f(u.uFlash, 0); gl.uniform1f(u.uSweep, -3); gl.uniform1i(u.uPic, 1);
    gl.uniform1f(u.uPart, 3); draw(g.pole); gl.uniform1f(u.uPart, 1); draw(g.rim); bindT(1, e.t); gl.uniform1f(u.uPart, 0); if (msaa) gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE); draw(g.face); gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
  }
  /** Draw one picture for the lamp board. f gets a 64 by 48 canvas: white is amber, red is red, green is green. */
  function led(f) {
    if (!ledC) [ledC, ledX] = canvas(LW, LH); ledX.globalCompositeOperation = 'source-over'; ledX.fillStyle = '#000'; ledX.fillRect(0, 0, LW, LH); ledX.save(); f(ledX); ledX.restore();
    const d = ledX.getImageData(0, 0, LW, LH).data, o = new Uint8Array(LW * LH * 4); for (let i = 0; i < d.length; i += 4) { const m = Math.max(d[i], d[i + 1], d[i + 2]); o[i] = m; if (m) { o[i + 1] = d[i] > d[i + 1] * 2 + 40 ? 255 : 0; o[i + 2] = d[i + 1] > d[i] * 1.6 + 40 ? 255 : 0; } o[i + 3] = 255; }
    if (T.led) { gl.bindTexture(gl.TEXTURE_2D, T.led); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, LW, LH, gl.RGBA, gl.UNSIGNED_BYTE, o); gl.generateMipmap(gl.TEXTURE_2D); } else T.led = tex(o, LW, LH, {});
  }
  function thing(kind, name) { const o = { kind, name, pic: kind === 'sign' ? picture(name) : null, x: .5, y: .27, size: .26, dist: 4.2, away: 0, yaw: -.10, tip: 0, lit: 1, flash: 0, sweep: -2, dim: 1, grow: 1, pole: 1 }; things.push(o); return o; }

  /* ---------- one frame ---------- */
  const frameData = new Float32Array(16 + 23 * 4);
  /* The sky from deep night (0) to the sun over the water (1). Straight up, high, middle, low, horizon, glow, city. */
  const SKY = [
    [0, [.0009, .0015, .0060], [.0016, .0031, .0112], [.0034, .0070, .0215], [.0072, .0138, .0345], [.0150, .0225, .0440], [.020, .014, .014], [.0066, .0084, .0150]],
    [.28, [.0014, .0034, .0140], [.0030, .0078, .0290], [.0074, .0180, .0540], [.0200, .0350, .0800], [.0600, .0560, .0800], [.150, .062, .038], [.0105, .0140, .0250]],
    [.55, [.0036, .0098, .0380], [.0082, .0210, .0720], [.0250, .0400, .1080], [.0900, .0700, .1260], [.2900, .1300, .1000], [.560, .190, .070], [.0220, .0260, .0480]],
    [.80, [.0105, .0290, .0960], [.0250, .0540, .1520], [.0800, .0950, .1900], [.2900, .1650, .1850], [.7000, .3100, .1600], [1.05, .380, .110], [.0480, .0500, .0780]],
    [1, [.0300, .0820, .2150], [.0720, .1450, .3050], [.1950, .2200, .3250], [.5200, .3250, .2700], [.9200, .5000, .2400], [1.35, .580, .190], [.1100, .1050, .1300]]
  ];
  function skyAt(d) { let i = 0; while (i < SKY.length - 2 && d > SKY[i + 1][0]) i++; const a = SKY[i], b = SKY[i + 1], t = clamp((d - a[0]) / (b[0] - a[0]), 0, 1); return a.slice(1).map((c, k) => mix3(c, b[k + 1], t)); }
  const bendAt = (s) => [[.0071, 0, 17], [.0131, 1.7, 7.5], [.0097, .6, 2.6]].map(([k, ph0, amp]) => { // whole waves per LOOP so the road closes on itself
    const kk = Math.round(k * LOOP / TAU) * TAU / LOOP, a = s * kk + ph0; return [Math.sin(a), Math.cos(a), kk, amp]; });
  let head = 0, galaxy = [0, .3, .95];

  function camera() {
    const c = st.cam, f = norm([c.l[0] - c.p[0], c.l[1] - c.p[1], c.l[2] - c.p[2]]), r0 = norm(cross(f, [0, 1, 0])), u0 = cross(r0, f), cr = Math.cos(c.roll || 0), sr = Math.sin(c.roll || 0);
    const r = [r0[0] * cr + u0[0] * sr, r0[1] * cr + u0[1] * sr, r0[2] * cr + u0[2] * sr], u = [u0[0] * cr - r0[0] * sr, u0[1] * cr - r0[1] * sr, u0[2] * cr - r0[2] * sr];
    const asp = pw / ph, th = Math.tan(c.fov * Math.PI / 360), n = .12, fr = 1200, p = c.p;
    const view = new Float32Array([r[0], u[0], -f[0], 0, r[1], u[1], -f[1], 0, r[2], u[2], -f[2], 0, -(r[0] * p[0] + r[1] * p[1] + r[2] * p[2]), -(u[0] * p[0] + u[1] * p[1] + u[2] * p[2]), f[0] * p[0] + f[1] * p[1] + f[2] * p[2], 1]);
    const proj = new Float32Array([1 / (th * asp), 0, 0, 0, 0, 1 / th, 0, 0, 0, 0, (fr + n) / (n - fr), -1, 0, 0, 2 * fr * n / (n - fr), 0]);
    return { r, u, f, th, asp, vp: mulM(proj, view) };
  }
  let C = null;
  function upload() {
    C = camera(); const D = frameData, k = skyAt(st.dawn), b = bendAt(st.s), sunEl = mix(-.16, .052, smooth(.55, 1, st.dawn)), sunAz = .055 - head;
    const hd = b[0][3] * b[0][1] * b[0][2] + b[1][3] * b[1][1] * b[1][2]; head = hd * .85;
    D.set(C.vp, 0); let o = 16; const put = (a, b2, c, d) => { D[o] = a; D[o + 1] = b2; D[o + 2] = c; D[o + 3] = d; o += 4; };
    put(st.cam.p[0], st.cam.p[1], st.cam.p[2], st.t); put(C.r[0] * C.th * C.asp, C.r[1] * C.th * C.asp, C.r[2] * C.th * C.asp, 0); put(C.u[0] * C.th, C.u[1] * C.th, C.u[2] * C.th, 0); put(C.f[0], C.f[1], C.f[2], 2 * C.th / ph);
    { const flat = st.place === 'plaza'; b.forEach((v) => put(v[0], v[1], v[2], flat ? 0 : v[3] * (1 - st.straight))); }
    put(((st.s % LOOP) + LOOP) % LOOP, st.v, head, st.wet); put(st.low, st.high, st.tail, st.brake);
    put(Math.sin(sunAz) * Math.cos(sunEl), Math.sin(sunEl), -Math.cos(sunAz) * Math.cos(sunEl), smooth(.86, 1, st.dawn));
    const ma = st.moonAz - head, me = st.moonEl; put(Math.sin(ma) * Math.cos(me), Math.sin(me), -Math.cos(ma) * Math.cos(me), st.moonI * (1 - smooth(.45, .95, st.dawn)));
    for (let i = 0; i < 5; i++) put(k[i][0], k[i][1], k[i][2], 0); put(k[5][0], k[5][1], k[5][2], 0); put(k[6][0], k[6][1], k[6][2], 1 - smooth(.30, .82, st.dawn));
    put(pw, ph, 1 / pw, 1 / ph); put(st.dawn, 0, st.carOn, st.ahead); put(.115 * st.key, .125 * st.key, .150 * st.key, st.moonPhase);
    const gz = galaxy, ga = gz[0] - head; put(Math.sin(ga) * gz[2], gz[1], -Math.cos(ga) * gz[2], 0); put(0, 0, st.gantryZ, st.gantry ? st.gantryLit : 0);
    gl.bindBuffer(gl.UNIFORM_BUFFER, frameBuf); gl.bufferSubData(gl.UNIFORM_BUFFER, 0, D);
  }
  const use = (p) => { gl.useProgram(p.p); return p.u; };
  const bindT = (unit, t) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); };

  const putLamps = (u) => { if (!u.uTun) return; const on = st.place === 'tunnel'; gl.uniform4f(u.uTun, st.lampZ, st.lampGap, st.exitZ, on ? st.lampOn : 0); if (u.uL && on) gl.uniform4fv(u.uL, lamps); };
  function carMatrix() { const cy = Math.cos(st.steer), sy = Math.sin(st.steer), cp = Math.cos(st.pitch), sp = Math.sin(st.pitch), cr = Math.cos(st.roll), sr = Math.sin(st.roll);
    const Ry = new Float32Array([cy, 0, -sy, 0, 0, 1, 0, 0, sy, 0, cy, 0, 0, 0, 0, 1]), Rx = new Float32Array([1, 0, 0, 0, 0, cp, sp, 0, 0, -sp, cp, 0, 0, 0, 0, 1]), Rz = new Float32Array([cr, sr, 0, 0, -sr, cr, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]); const M = mulM(Ry, mulM(Rx, Rz)); M[14] = -st.ahead; return M; }
  const hubs = [[.765, -1.38], [-.765, -1.38], [.765, 1.30], [-.765, 1.30]];
  function drawCar(mir, a) {
    const c = a || st, M = a ? a.m : carMatrix(), L = a ? a.lights : [st.tail, st.brake, st.tSweep, st.head], X = a ? [a.blink || 0, a.street || 0, 1, a.dim == null ? 1 : a.dim] : [0, 0, 0, 1]; let u = use(P.car); gl.uniformMatrix4fv(u.uM, false, M); gl.uniform1f(u.uMir, mir); gl.uniform4f(u.uPaint, ...c.paint, 1); gl.uniform4f(u.uCarL, ...L); gl.uniform4f(u.uCarX, ...X); gl.uniform1i(u.uPlate, 1); bindT(1, T.plate); gl.uniform1i(u.uPanel, 6); bindT(6, T.gantry); putLamps(u);
    draw(G.car);
    u = use(P.wheel); gl.uniform1f(u.uMir, mir); gl.uniform1f(u.uSpin, a ? a.spin || 0 : st.spin); gl.uniform1f(u.uBlur, a ? 0 : clamp(st.v * .03, 0, .7)); gl.uniform1f(u.uDim, X[3]);
    const W = a ? a.m : yawM(st.steer, 0, -st.ahead); gl.uniformMatrix4fv(u.uM, false, W); for (const [x, z] of hubs) { gl.uniform1f(u.uSide, Math.sign(x)); gl.uniform3f(u.uHub, x, .342, z); draw(G.wheel); }
  }
  /** Turn by h (0 looks along -z, clockwise from above) and stand at x, z. */
  const yawM = (h, x, z, y) => new Float32Array([Math.cos(h), 0, Math.sin(h), 0, 0, 1, 0, 0, -Math.sin(h), 0, Math.cos(h), 0, x, y || 0, z, 1]);
  function drawSolids(mir) {
    const u = use(P.solid); gl.uniform1f(u.uMir, mir); gl.uniform1f(u.uLit, 0); gl.uniform3f(u.uAt, 0, 0, 0);
    gl.uniform1f(u.uSpan, 224); draw(G.rail); draw(G.post);
    if (st.gantry) { gl.uniform1f(u.uSpan, 0); gl.uniform1f(u.uLit, st.gantryLit * .8); gl.uniform3f(u.uAt, 0, 0, st.gantryZ); draw(G.gantry); }
  }
  function scene(mir) {
    const tunnel = st.place === 'tunnel'; let u;
    gl.disable(gl.BLEND); gl.depthMask(false); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
    if (!tunnel) {
      u = use(P.far); gl.uniform1f(u.uMir, mir); draw(G.empty);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); if (mir > 0 && G.stars) { u = use(P.stars); gl.uniform1f(u.uMir, mir); draw(G.stars, gl.POINTS); } gl.disable(gl.BLEND);
    } else { u = use(P.exit); gl.uniform1f(u.uMir, mir); gl.uniform1f(u.uZ, -st.exitZ - .5); gl.uniform4f(u.uBox, -1.75, 3, 16, 14); const g = st.exitGlow; gl.uniform4f(u.uGlow, g, g, g, 1); draw(four(), gl.TRIANGLE_STRIP); }
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LEQUAL);
    if (mir > 0) { u = use(P.ground); putLamps(u); gl.uniform1i(u.uRefl, 2); bindT(2, F.refl.t); gl.uniform4f(u.uBand, ...st.band); draw(G.ground); }
    if (tunnel) { u = use(P.tunnel); gl.uniform1f(u.uMir, mir); putLamps(u); draw(G.tunnel); }
    else {
      drawSolids(mir); if (st.gantry) drawPanel(mir);
      if (msaa && mir > 0) gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE); u = use(P.plant); gl.uniform1f(u.uMir, mir); gl.uniform1f(u.uSpan, 224); gl.uniform1i(u.uPic, 1); bindT(1, T.plants); draw(G.plants, gl.TRIANGLE_STRIP); gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    }
    if (st.carOn > .5) drawCar(mir);
    if (extras.length) extras.forEach((e) => drawActor(e, mir));
    if (things.length) drawThings(mir);
    if (!tunnel) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false); u = use(P.glint); gl.uniform1f(u.uMir, mir); gl.uniform1f(u.uSpan, 224); draw(G.glint, gl.TRIANGLE_STRIP); gl.disable(gl.BLEND); gl.depthMask(true); }
  }
  const four = () => (G.empty4 = G.empty4 || { v: G.empty.v, n: 4, idx: 0, inst: 0 });

  /* ---------- the sign wall ---------- */
  const wall = { list: [], data: null, extra: null, n: 0, dirty: false };
  function drawWall() {
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); let u = use(P.room); gl.uniform4f(u.uTorch, ...st.torch); gl.uniform1f(u.uScroll, st.scroll); gl.uniform2f(u.uCss, ...st.css); draw(G.empty);
    if (!wall.n) return;
    if (!T.atlas) { if (!raw.atlasAsked) { raw.atlasAsked = true; fetch(`${st.base}data/atlas.webp`).then((r) => r.blob()).then((b) => createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })).then((b) => { raw.atlas = b; T.atlas = tex(b, 0, 0, { srgb: true, aniso: 2 }); wake(500); }).catch(() => { raw.atlasAsked = false; }); } return; }
    if (!G.wall) { G.wall = mesh([[0, new Float32Array(260 * 4), 4, 0, 0, 1], [1, new Float32Array(260 * 4), 4, 0, 0, 1]], null, 4, 260); wall.dirty = true; }
    if (wall.dirty) { gl.bindBuffer(gl.ARRAY_BUFFER, G.wall.bufs[0]); gl.bufferSubData(gl.ARRAY_BUFFER, 0, wall.data); gl.bindBuffer(gl.ARRAY_BUFFER, G.wall.bufs[1]); gl.bufferSubData(gl.ARRAY_BUFFER, 0, wall.extra); wall.dirty = false; }
    u = use(P.wall); gl.uniform4f(u.uTorch, ...st.torch); gl.uniform1f(u.uScroll, st.scroll); gl.uniform2f(u.uCss, ...st.css); gl.uniform2f(u.uAtlas, cuts.cols, cuts.rows); gl.uniform1i(u.uPic, 1); bindT(1, T.atlas); G.wall.inst = wall.n;
    gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE);
    const dx = 5, dy = 7; gl.uniform1f(u.uShadow, 1); gl.uniform1f(u.uScroll, st.scroll - dy); draw(G.wall, gl.TRIANGLE_STRIP); gl.uniform1f(u.uScroll, st.scroll); gl.uniform1f(u.uShadow, 0); draw(G.wall, gl.TRIANGLE_STRIP); gl.disable(gl.BLEND);
  }
  /* ---------- the junction, and anything else that moves by itself ---------- */
  const plaza = { T: [Math.sin(.42), -Math.cos(.42)], W: 4.2, ring: 0, arms: [1, 1, 1, 1], rule: [0, 0, 0, 0], tram: 0, bike: 0, slip: 0, signs: [], fixed: [], actors: [], posts: [] }, extras = [];
  let propsAsked = null; const P0ready = () => !!G['p:bus'];
  /** Vehicles and figures come in one file, fetched the first time a scene needs them. */
  function needProps() {
    if (!propsAsked) propsAsked = fetch(`${st.base}data/props.bin`).then((r) => { if (!r.ok) throw new Error('props'); return r.arrayBuffer(); }).then((b) => { raw.props = b; buildProps(); }).catch((e) => { propsAsked = null; throw e; }); return propsAsked;
  }
  function buildProps() {
    const b = raw.props; if (!b || !gl) return; const n = new DataView(b).getUint32(0, true), idx = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n)).trim()), o0 = 4 + n;
    Object.entries(idx).forEach(([k, [o, nv, ni, sc]]) => { const q = o0 + o; G['p:' + k] = mesh([[0, new Int16Array(b.slice(q, q + nv * 8)), 4, gl.SHORT, true], [1, new Int8Array(b.slice(q + nv * 8, q + nv * 12)), 4, gl.BYTE, true], [2, new Uint8Array(b.slice(q + nv * 12, q + nv * 16)), 4, gl.UNSIGNED_BYTE, true]], new Uint16Array(b.slice(q + nv * 16, q + nv * 16 + ni * 2))); G['p:' + k].sc = sc; });
    const s = new Solid(), blk = (b0, a0, b1, a1, h) => s.box(b0, 0, -a1, b1, h, -a0, 0); // right of the far arm is +x here
    blk(-27, 9.6, -9.8, 25, 12.3); blk(-27, 28, -11, 46, 15.4); blk(9.8, 10, 23, 23, 9.3); blk(11, 26, 30, 44, 18.4); blk(-46, 8.6, -30, 30, 9.3); blk(26, 9.4, 44, 24, 12.3); blk(-34, -25, -14.5, -11.5, 6.2); blk(-40, -46, -15, -29, 9.3); blk(12.5, -30, 28, -13, 6.2); G.blocks = s.done();
    G.plaza = mesh([[0, new Float32Array([-95, -95, 95, -95, 95, 95, -95, 95]), 2]], new Uint16Array([0, 1, 2, 0, 2, 3]));
  }
  const vehU = (u) => { if (!u.uVeh) return; const a = plaza.actors, v = new Float32Array(20), l = new Float32Array(20); for (let i = 0; i < Math.min(5, a.length); i++) { const q = a[i]; v.set([q.x, q.z, Math.sin(q.h), -Math.cos(q.h)], i * 4); l.set([q.head * q.dim, q.tail * q.dim, q.brake * q.dim, q.len], i * 4); } gl.uniform4fv(u.uVeh, v); gl.uniform4fv(u.uVeL, l); const p = new Float32Array(16); plaza.posts.slice(0, 4).forEach((q, i) => p.set([q[0], q[1], 0, 1], i * 4)); gl.uniform4fv(u.uPost, p); };
  function drawActor(a, mir) {
    if (a.dim <= .01) return; if (a.kind === 'sign') return drawPlate(a.name, a.m, mir, a.lit == null ? .85 : a.lit, a.dim); a.m = yawM(a.h, a.x, a.z, a.y); if (a.kind === 'car') { a.lights = [a.tail, a.brake, 1, a.head]; return drawCar(mir, a); }
    const g = G['p:' + a.kind]; if (!g) return; const u = use(P.prop); gl.uniform1f(u.uMir, mir); gl.uniform1f(u.uSc, g.sc * (a.k || 1)); gl.uniformMatrix4fv(u.uM, false, a.m); gl.uniform4f(u.uLit, a.head || 0, a.tail || 0, a.brake || 0, a.blue || 0); gl.uniform4f(u.uFade, a.dim == null ? 1 : a.dim, 0, 0, 0); gl.uniform4f(u.uTintP, ...(a.tint || [0, 0, 0, 0])); gl.uniform1f(u.uStreet, st.place === 'plaza' ? 1 : 0); vehU(u); draw(g);
  }
  function drawPlaza(mir) {
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LEQUAL); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); if (!P0ready()) return; let u;
    if (mir > 0) { u = use(P.plaza); gl.uniform4f(u.uAxis, ...plaza.T, plaza.W, plaza.ring); gl.uniform4f(u.uArms, ...plaza.arms); gl.uniform4f(u.uRule, ...plaza.rule); gl.uniform4f(u.uMore, plaza.tram, plaza.bike, plaza.slip, 0); gl.uniform4f(u.uFade, 1, 0, 0, 0); gl.uniform1i(u.uRefl, 2); bindT(2, F.refl.t); vehU(u); draw(G.plaza); }
    u = use(P.block); gl.uniform1f(u.uMir, mir); gl.uniform4f(u.uAxis, ...plaza.T, 0, 0); gl.uniform4f(u.uFade, 1, 0, 0, 0); vehU(u); draw(G.blocks);
    plaza.fixed.forEach((a) => drawActor(a, mir)); plaza.actors.forEach((a) => drawActor(a, mir)); plaza.signs.forEach((g) => drawPlate(g.name, g.m, mir, .95));
  }
  /** A place in the junction: along the far arm, to the right of it. */
  const spot = (al, ri) => { const [x, z] = plaza.T; return [x * al - z * ri, z * al + x * ri]; };
  function drawPanel(mir) {
    const u = use(P.panel); gl.uniform1f(u.uMir, mir); gl.uniform4f(u.uBox, -1.25, 6.86, 7.0, 2.40); gl.uniform1f(u.uZ, st.gantryZ + .12); gl.uniform1f(u.uLit, st.gantryLit); gl.uniform1i(u.uPic, 1); bindT(1, T.gantry); draw(four(), gl.TRIANGLE_STRIP);
  }
  function pass(p, dst, src, set) { gl.bindFramebuffer(gl.FRAMEBUFFER, dst ? dst.f : null); gl.viewport(0, 0, dst ? dst.w : pw, dst ? dst.h : ph); const u = use(p); if (u.t) { gl.uniform1i(u.t, 0); bindT(0, src.t); gl.uniform2f(u.px, 1 / src.w, 1 / src.h); } if (set) set(u); draw(G.empty); }

  function render() {
    resize(); upload(); bindT(7, noiseT);
    gl.clearColor(0, 0, 0, 1);
    const room = st.place === 'wall', square = st.place === 'plaza';
    if (!room) { gl.bindFramebuffer(gl.FRAMEBUFFER, F.refl.f); gl.viewport(0, 0, F.refl.w, F.refl.h); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); bindT(2, null); if (square) drawPlaza(-1); else scene(-1); bindT(2, F.refl.t); gl.generateMipmap(gl.TEXTURE_2D); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, F.ms.f); gl.viewport(0, 0, pw, ph); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); if (room) drawWall(); else if (square) drawPlaza(1); else scene(1);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, F.ms.f); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, F.main.f); gl.blitFramebuffer(0, 0, pw, ph, 0, 0, pw, ph, gl.COLOR_BUFFER_BIT, gl.NEAREST); gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]);
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    F.b.forEach((d, i) => pass(P.down, d, i ? F.b[i - 1] : F.main, (u) => gl.uniform1f(u.first, i ? 0 : 1)));
    // go back up, adding each size on the way: a tight glow inside a wide one
    const gains = [1, 1, 1.05, 1.1, 1.15];
    let prev = F.b[5]; for (let i = 4; i >= 0; i--) { pass(P.up, F.u[i], prev, (u) => gl.uniform1f(u.gain, gains[i] * .62)); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); pass(P.up, F.u[i], F.b[i], (u) => gl.uniform1f(u.gain, .30)); gl.disable(gl.BLEND); prev = F.u[i]; }
    // plain soft copies for the frosted lower half
    const half = F.b[0]; pass(P.plain, F.s[0], F.main); pass(P.plain, F.s[1], F.s[0]); pass(P.plain, F.s[2], F.s[1]); pass(P.up, F.s[3], F.s[2], (u) => gl.uniform1f(u.gain, 1));
    pass(P.comp, null, F.main, (u) => {
      gl.uniform1i(u.uC, 0); bindT(0, F.main.t); gl.uniform1i(u.uB, 3); bindT(3, F.u[0].t); gl.uniform1i(u.uS1, 4); bindT(4, F.s[0].t); gl.uniform1i(u.uS2, 5); bindT(5, F.s[3].t);
      gl.uniform4f(u.uP, st.expo * mix(1.12, .80, smooth(.35, 1, st.dawn)), st.bloom, st.vig, st.grain); gl.uniform4f(u.uV, st.veil[0] - st.slide, st.veil[1] - st.slide, st.veil[2], st.veil[3]); { const m = C.vp, z = -260, w = m[11] * z + m[15], y = st.place === 'tunnel' ? 2 : 1; gl.uniform4f(u.uF, st.blur, (m[4] * y + m[8] * z + m[12]) / w * .5 + .5, (m[5] * y + m[9] * z + m[13]) / w * .5 + .5, st.fade); } gl.uniform4f(u.uT, ...st.tint); gl.uniform2f(u.uR, (st.t * 13.7) % 1, (st.t * 7.3) % 1);
    });
    gl.bindVertexArray(null);
  }

  async function load(base) {
    const get = async (u) => { const r = await fetch(u); if (!r.ok) throw new Error(`${u}: ${r.status}`); return r.arrayBuffer(); };
    const pic = async (u) => { const r = await fetch(u); if (!r.ok) throw new Error(`${u}: ${r.status}`); return createImageBitmap(await r.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); };
    [raw.car, raw.stars, raw.plants, cuts] = await Promise.all([get(`${base || ''}data/car.bin`), get(`${base || ''}data/stars.bin`), pic(`${base || ''}data/plants.webp`), fetch(`${base || ''}data/cuts.json`).then((r) => r.json())]);
  }
  async function start(canvas, o) {
    cv = canvas; st.base = (o && o.base) || ''; Object.assign(st, (o && o.state) || {}); if (o && o.scale) scale = o.scale;
    gl = cv.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: !!(o && o.keep) });
    if (!gl) return false;
    await load(o && o.base); build(); return true;
  }

  /* ---------- time: tweens, springs, driving ---------- */
  const tweens = [], EZ = { io: (t) => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2), out: (t) => 1 - Math.pow(1 - t, 3), out5: (t) => 1 - Math.pow(1 - t, 5), soft: (t) => t * t * (3 - 2 * t), lin: (t) => t, in: (t) => t * t * t };
  const val = (a, b, t) => (Array.isArray(b) ? b.map((v, i) => mix(a[i], v, t)) : mix(a, b, t));
  function to(o, k, v, ms, e, wait) {
    for (let i = tweens.length - 1; i >= 0; i--) if (tweens[i].o === o && tweens[i].k === k) tweens.splice(i, 1);
    if (!ms) { o[k] = Array.isArray(v) ? v.slice() : v; return; }
    tweens.push({ o, k, a: null, b: v, t: -(wait || 0), d: ms, e: EZ[e] || e || EZ.io }); wake(60);
  }
  /** several stops one after the other: [[value, ms], ...] */
  function seq(o, k, stops) { to(o, k, stops[0][0], stops[0][1], 'soft'); let w = stops[0][1]; stops.slice(1).forEach(([v, ms]) => { tweens.push({ o, k, a: null, b: v, t: -w, d: ms, e: EZ.soft }); w += ms; }); }
  const rig = { p: [0, 1.9, 8.4], l: [0, 1.0, -6], fov: 38, roll: 0, sway: 1 }, kick = { dive: 0, dv: 0, lean: 0, lv: 0, fov: 0, punch: 0 };
  let flight = null, travel = null, goal = 40, spinV = 0, tipV = 0, held = false, ledAt = -1, ledState = null, lookX = 0, lookY = 0, lookTX = 0, lookTY = 0, calm = false;
  /** Move the camera along a curve. via is a point it leans towards on the way. */
  function fly(c, ms, via, e) { ['p', 'l', 'fov', 'roll'].forEach((k) => to(rig, k, rig[k], 0)); if (!ms) { flight = null; rig.p = c.p.slice(); rig.l = c.l.slice(); rig.fov = c.fov; return; } flight = { a: { p: rig.p.slice(), l: rig.l.slice(), fov: rig.fov }, b: c, via, t: 0, d: ms, e: EZ[e] || EZ.io }; wake(60); }
  /** Drive on by some metres. Whatever stands ahead comes closer by itself. */
  function drive(m, ms, e) { const from = st.s; goal = Math.max(goal, from) + m; if (!ms || calm) { st.s = goal; travel = null; return; } travel = { from, t: 0, d: ms, e: EZ[e] || EZ.io }; wake(60); }
  function step(dt) {
    st.t += dt; const ms = dt * 1000;
    for (let i = 0; i < tweens.length; i++) { const w = tweens[i]; w.t += ms; if (w.t < 0) continue; if (w.a === null) w.a = Array.isArray(w.o[w.k]) ? w.o[w.k].slice() : w.o[w.k]; const k = Math.min(1, w.t / w.d); w.o[w.k] = val(w.a, w.b, w.e(k)); if (k >= 1) { tweens.splice(i--, 1); if (w.done) w.done(); } }
    const s0 = st.s; if (travel) { travel.t += ms; const k = Math.min(1, travel.t / travel.d); st.s = mix(travel.from, goal, travel.e(k)); if (k >= 1) travel = null; } else if (st.cruise) { st.s += st.cruise * dt; goal = st.s; }
    const v = dt > 0 ? (st.s - s0) / dt : 0, acc = dt > 0 ? (v - st.v) / dt : 0; st.v = v; st.spin -= (st.s - s0) / .342;
    if (flight) { flight.t += ms; const k = Math.min(1, flight.t / flight.d), q = flight.e(k), f = flight; rig.p = f.via ? f.a.p.map((x, i) => (1 - q) * (1 - q) * x + 2 * q * (1 - q) * f.via[i] + q * q * f.b.p[i]) : mix3(f.a.p, f.b.p, q); rig.l = mix3(f.a.l, f.b.l, q); rig.fov = mix(f.a.fov, f.b.fov, q); if (k >= 1) flight = null; }
    // the body of the car (and the camera on it) lifts under power and dips under braking
    kick.dv += (-kick.dive * 95 - kick.dv * 11 + clamp(-acc * .010, -3, 3)) * dt; kick.dive += kick.dv * dt; kick.lv += (-kick.lean * 80 - kick.lv * 9) * dt; kick.lean += kick.lv * dt; kick.punch *= Math.exp(-dt * 9);
    const fast = clamp(v / 90, 0, 1); kick.fov = mix(kick.fov, fast * 15, 1 - Math.exp(-dt * 9)); st.blur = calm ? 0 : clamp((v - 14) / 90, 0, 1) * .16; st.pitch = clamp(kick.dive * .5, -.03, .03) + st.nose;
    lookX = mix(lookX, lookTX, 1 - Math.exp(-dt * 7)); lookY = mix(lookY, lookTY, 1 - Math.exp(-dt * 7));
    const sw = rig.sway * (calm ? 0 : 1), sx = (Math.sin(st.t * .31) * .6 + Math.sin(st.t * .173 + 2) * .4) * sw, sy = Math.sin(st.t * .24 + 1) * sw, sh = fast * .012;
    const c = st.cam; c.p = [rig.p[0] + sx * .05 + lookX * .35 + (Math.random() - .5) * sh, rig.p[1] + sy * .03 - lookY * .16 + (Math.random() - .5) * sh, rig.p[2] - kick.punch * .25]; c.l = [rig.l[0] + sx * .05 - lookX * .9, rig.l[1] + sy * .02 + lookY * .5 - kick.dive * 9, rig.l[2]]; c.fov = rig.fov + kick.fov; c.roll = rig.roll + kick.lean * .1;
    for (let i = things.length - 1; i >= 0; i--) { const o = things[i]; o.away = o.at - st.s; if (o.away < -8 || o.gone) { if (o !== cur || o.gone) things.splice(i, 1); continue; }
      if (o === cur && !held) { spinV += (-(Math.sin(o.yaw - o.yaw0) * 26) - spinV * 3.1) * dt; o.yaw += spinV * dt; tipV += (-(o.tip - o.tip0) * 60 - tipV * 9) * dt; o.tip += tipV * dt; } }
    if (hook) hook(dt);
    st.gantryZ = -(st.gantryAt - st.s); if (st.gantryZ > 14) st.gantry = 0;
    // the lamp board redraws about twenty times a second
    if (cur && cur.kind === 'led' && cur.away < 80 && st.t - ledAt > .048) { ledAt = st.t; const L = window.Leds, z = ledState; led((x) => { const q = st.t - z.t0; if (z.mode === 'text') L.text(x, z.a, z.b, z.c || '#fff'); else if (z.mode === 'right') L.right(x, q); else if (z.mode === 'wrong') L.wrong(x, q); else L.draw(z.name, x, q); }); }
    if (wall.move) { wall.move.t += ms; const k = Math.min(1, wall.move.t / wall.move.d); wall.list.forEach((w, i) => { const q = EZ.out5(clamp(k * 1.35 - w.wait * .35, 0, 1)); w.x = mix(w.x0, w.x1, q); w.y = mix(w.y0, w.y1, q); w.f = mix(w.f0, w.f1, q); }); wallData(); if (k >= 1) wall.move = null; }
  }

  /* ---------- running it, gently ---------- */
  let raf = 0, last = 0, hot = 0, tick = 0, touched = 0, shown = true, slow = [], tuned = 0, best = 0, base = 2;
  const wake = (ms) => { hot = Math.max(hot, performance.now() + (ms || 300)); };
  const nudge = () => { touched = performance.now(); wake(300); };
  function loop(now) {
    raf = requestAnimationFrame(loop); if (!gl || gl.isContextLost()) return;
    const busy = hook || now < hot || tweens.length || travel || flight || wall.move || held || Math.abs(spinV) > .02; tick++;
    if (!shown && !busy) { last = now; return; }
    if (!busy) { const every = now - touched > 40000 ? 6 : now - touched > 9000 ? 3 : 2; if (tick % every) return; }
    const raw0 = now - last, dt = clamp(raw0 / 1000, 0, .05); last = now; step(dt); render();
    if (busy && raw0 < 200) tune(raw0);
  }
  /** Too many slow frames: draw fewer pixels. If that didn't help, the phone is only saving power, so go back. */
  function tune(d) {
    slow.push(d); if (slow.length < 45) return; const m = slow.slice().sort((a, b) => a - b)[22]; slow = [];
    if (tuned === 1 && m > best * .9) { scale = base; tuned = 9; } else if (tuned < 5 && m > 23 && scale > 1.05) { if (!tuned) base = scale; best = m; tuned++; scale = Math.max(1, scale * .82); }
  }
  function play() { if (!raf) { last = performance.now(); raf = requestAnimationFrame(loop); } }
  function pause() { cancelAnimationFrame(raf); raf = 0; }

  /* ---------- places the camera goes ---------- */
  const CAM = {
    home: { p: [0, 1.95, 8.8], l: [0, .72, -6], fov: 38.5 }, pov: { p: [0, 1.15, -2.5], l: [.35, .55, -12], fov: 56 }, bay: { p: [2.5, 12.5, 16], l: [6.2, 5.2, -40], fov: 46 },
    tunnel: { p: [-.35, 1.75, 9.6], l: [-.86, 2.02, -14], fov: 47 }, tunnelPov: { p: [-.6, 1.35, -2.5], l: [-.9, 1.35, -12], fov: 60 }
  };
  const VEIL = { home: [.665, .80, .08, 1], bay: [.235, .40, .14, 1], pov: [.44, .56, .11, 1], tunnel: [.52, .72, .10, .95], none: [2, 3, 1, 0] };
  let mode = '', cur = null, dawnT = 0, hook = null;
  function place(name) { // moving between the road, the tunnel and the store room happens in the dark
    if (st.place === name) return 0; const go = () => { st.place = name; if (name !== 'wall') { things.forEach((o) => { o.gone = 1; }); cur = null; } }; if (!mode || calm) { go(); return 0; }
    to(st, 'fade', 0, 150, 'soft'); tweens.push({ o: {}, k: 'x', a: 0, b: 1, t: -150, d: 1, e: EZ.lin, done: go }); tweens.push({ o: st, k: 'fade', a: null, b: 1, t: -190, d: 420, e: EZ.soft }); return 170;
  }
  const unlab = () => { if (st.straight || st.band[3]) { to(st, 'straight', 0, calm ? 0 : 900); st.band = [2.2, 0, 0, 0]; st.ahead = 0; st.nose = 0; to(st, 'brake', 0, 100); if (st.dawn !== dawnT && arrive.back == null) to(st, 'dawn', dawnT, calm ? 0 : 900, 'soft'); } extras.length = 0; };
  const clear = (now) => { things.forEach((o) => { if (now) o.gone = 1; else { to(o, 'grow', 0, 260, 'in'); setTimeout(() => { o.gone = 1; }, 280); } }); cur = null; };
  const later = (ms, f) => { if (!ms) return f(); tweens.push({ o: {}, k: 'x', a: 0, b: 1, t: -ms, d: 1, e: EZ.lin, done: f }); };
  function home(o) { unlab();
    const q = o || {}, w = place('road'), from = mode; mode = 'home'; shown = true; st.cruise = 0; later(w, () => {
      clear(from !== 'pov'); st.carOn = 1; st.head = 1; st.gantry = 1; to(st, 'moonAz', .066, calm || !from ? 0 : 1100, 'soft'); to(st, 'low', 1, 300); to(st, 'high', 0, 200); to(st, 'key', 1, 500); to(rig, 'sway', 1, 600);
      const roll = !calm && !q.still && from !== 'home' && from !== 'film'; if (roll) { const m = from === '' ? 60 : 34; st.gantryAt = Math.max(goal, st.s) + m + 34; drive(m, from === '' ? 2600 : 1500, 'out'); } else if (from === 'film') { const m = Math.max(6, st.gantryAt - 34 - st.s); goal = st.s; travel = null; drive(m, 1500, 'out'); } else st.gantryAt = Math.max(goal, st.s) + 34;
      // the car stays clear of the words below it, however many there are
      const top = q.top || .725, H = { p: CAM.home.p, l: [0, CAM.home.l[1] - (.725 - top) * 10, -6], fov: CAM.home.fov }; VEIL.home[0] = top - .06; VEIL.home[1] = top + .075;
      fly(H, calm || w || !from ? 0 : 1100, from === 'pov' ? [0, 3.6, 2] : null); if (w) { rig.p = [0, 2.6, 12]; fly(H, 1300, null, 'out'); } to(st, 'veil', VEIL.home, w ? 0 : 700); });
  }
  function bay() { unlab(); const w = place('road'); mode = 'bay'; shown = true; st.cruise = 0; later(w, () => { clear(true); st.carOn = 1; st.gantry = 1; to(st, 'moonAz', .155, calm ? 0 : 1100, 'soft'); to(st, 'low', 1, 300); fly(CAM.bay, calm ? 0 : w ? 0 : 1100); to(st, 'veil', VEIL.bay, w ? 0 : 500); to(rig, 'sway', 2.4, 500); }); }
  /** colours: thirty strengths from 0 (red) to 4 (green), or -1 for plain white, -2 for off */
  const LAMP = { '-2': [.03, .035, .04], '-1': [1, .93, .80], '-3': [.34, .36, .42], 0: [1, .055, .045], 1: [1, .26, .03], 2: [1, .62, .06], 3: [.42, 1, .22], 4: [.08, 1, .42] };
  function lights(list, ms) { list.forEach((k, i) => { const c = LAMP[k], o = { get v() { return [lamps[i * 4], lamps[i * 4 + 1], lamps[i * 4 + 2]]; }, set v(x) { lamps[i * 4] = x[0]; lamps[i * 4 + 1] = x[1]; lamps[i * 4 + 2] = x[2]; } }; if (ms) { for (let j = tweens.length - 1; j >= 0; j--) if (tweens[j].lamp === i) tweens.splice(j, 1); tweens.push({ o, k: 'v', a: null, b: c, t: -(i >> 1) * (ms / 15), d: 260, e: EZ.out, lamp: i }); } else o.v = c; }); wake(100); }
  function tunnel(list, pass, o) {
    const w = place('tunnel'), again = mode === 'tunnel', v0 = o && o.veil; mode = 'tunnel'; shown = true; st.slide = 0; VEIL.tunnel = v0 ? [v0 - .07, v0 + .08, .10, 1] : [.52, .72, .10, .95]; later(w, () => {
      clear(true); st.carOn = 1; st.head = 1; st.lampZ = 6; st.exitZ = 150; st.exitGlow = mix(.35, 1.5, pass || 0); to(st, 'low', .8, 200); to(st, 'key', .5, 300); to(rig, 'sway', 1, 500); to(st, 'veil', VEIL.tunnel, 0);
      if (!again) { lights(new Array(30).fill(-2)); lights(list, calm ? 0 : 900); if (!calm) { rig.p = [-.5, 2.2, 15]; rig.l = CAM.tunnel.l; rig.fov = 53; fly(CAM.tunnel, 1500, null, 'out'); } else fly(CAM.tunnel, 0); } else lights(list, 300); });
  }
  /** Show the next question's sign, lamp picture or nothing. */
  function ask(d, o) { unlab();
    st.slide = 0; const q = o || {}, inTunnel = !!q.tunnel, w = place(inTunnel ? 'tunnel' : 'road'), first = mode !== 'pov' && mode !== 'tpov'; mode = inTunnel ? 'tpov' : 'pov'; shown = true; st.cruise = 0;
    later(w, () => {
      const m = first ? 78 : 48, ms = calm || q.still ? 0 : first ? 1500 : 860, spot = Math.max(goal, st.s) + m, old = cur; if (old && calm) old.gone = 1;
      cur = null; if (d && d.kind === 'sign') { cur = thing('sign', d.name); cur.yaw0 = cur.yaw = -.12; } else if (d && d.kind === 'led') { cur = thing('led', d.key); cur.yaw0 = cur.yaw = -.12; ledState = { mode: 'run', name: d.key, t0: st.t }; ledAt = -1; } else if (d && d.kind === 'text') { cur = thing('led', 'text'); cur.yaw0 = cur.yaw = -.12; ledState = { mode: 'text', a: d.a, b: d.b, t0: st.t }; ledAt = -1; }
      if (cur) { cur.at = spot; cur.tip0 = 0; cur.y = q.y || .27; cur.size = q.size || .25; cur.x = q.x || .5; cur.away = m; cur.lit = ms ? .10 : 1; to(cur, 'lit', 1, ms ? 420 : 0, 'soft', ms ? ms * .48 : 0); cur.sweep = -1.2; to(cur, 'sweep', 1.6, ms ? 1100 : 0, 'soft', ms * .72); }
      spinV = tipV = 0; const v = VEIL.pov.slice(); if (q.veil) { v[0] = q.veil - .078; v[1] = q.veil + .034; } to(st, 'veil', v, ms ? 500 : 0); to(st, 'low', inTunnel ? .5 : 1, 300); to(rig, 'sway', .55, 400); st.head = 1; if (!inTunnel) to(st, 'key', .6, 400);
      const c = inTunnel ? CAM.tunnelPov : CAM.pov; if (first) fly(c, ms ? 1250 : 0, [0, 3.4, 1.5]); if (inTunnel && !first) { st.lampZ = 6; } drive(m, ms, first ? 'io' : 'io'); });
  }
  function stage(o, ms) { st.slide = 0; const t = ms == null ? 460 : ms; if (cur) { if (o.y) to(cur, 'y', o.y, t, 'out'); if (o.size) to(cur, 'size', o.size, t, 'out'); if (o.x) to(cur, 'x', o.x, t, 'out'); } if (o.veil) { const v = st.veil.slice(); v[0] = o.veil - .078; v[1] = o.veil + .034; to(st, 'veil', v, t, 'out'); } }
  /** Two to four signs side by side, each with its own place on the screen. */
  let set = [];
  function askMany(list, o) { unlab();
    st.slide = 0; const w = place('road'), first = mode !== 'pov'; mode = 'pov'; shown = true; st.cruise = 0;
    later(w, () => {
      const m = first ? 78 : 48, ms = calm ? 0 : first ? 1500 : 860, spot = Math.max(goal, st.s) + m; cur = null; set = list.map((d, i) => { const t = thing('sign', d.name); t.at = spot; t.yaw0 = t.yaw = (.5 - d.x) * .34; t.tip0 = 0; t.x = d.x; t.y = d.y; t.size = d.size; t.away = m; t.lit = ms ? .1 : 1; to(t, 'lit', 1, ms ? 420 : 0, 'soft', ms * .48 + i * 70); t.sweep = -1.2; to(t, 'sweep', 1.6, ms ? 1100 : 0, 'soft', ms * .72 + i * 90); return t; });
      if (calm) things.forEach((t) => { if (!set.includes(t)) t.gone = 1; }); const v = VEIL.pov.slice(); if (o && o.veil) { v[0] = o.veil - .078; v[1] = o.veil + .034; } to(st, 'veil', v, ms ? 500 : 0); to(st, 'low', 1, 300); to(st, 'key', .6, 400); to(rig, 'sway', .55, 400); if (first) fly(CAM.pov, ms ? 1250 : 0, [0, 3.4, 1.5]); drive(m, ms); });
  }
  function group(list) { list.forEach((d, i) => { const t = set[i]; if (!t) return; ['x', 'y', 'size', 'dim'].forEach((k) => { if (d[k] != null) to(t, k, d[k], calm ? 0 : 420, 'out'); }); }); }
  function word(a, b, c) { ledState = { mode: 'text', a, b, c, t0: st.t }; ledAt = -1; wake(300); }
  /** The opening: lights, side, road. -1 ends it. */
  function film(n) {
    const cut = (c) => { flight = null; rig.p = c.p.slice(); rig.l = c.l.slice(); rig.fov = c.fov; rig.roll = 0; }; wake(3000);
    if (n === -1) { to(st, 'fade', 1, 200); to(st, 'tSweep', 1, 0); to(st, 'tail', 1, 0); to(st, 'head', 1, 300); to(st, 'gantryLit', 1, 500); to(st, 'expo', 1, 300); mode = 'film'; return; }
    if (n === 0) { tweens.length = 0; travel = null; mode = 'film'; clear(true); st.place = 'road'; st.carOn = 1; st.tail = 0; st.tSweep = 0; st.head = 0; st.low = 0; st.high = 0; st.gantry = 0; st.gantryLit = 0; st.fade = 0; st.veil = [2, 3, 1, 0]; st.key = .0; rig.sway = .6; cut({ p: [.25, .72, -7.4], l: [0, .60, -2.1], fov: 30 }); }
    if (n === 1) { st.fade = 1; to(st, 'tail', 1, 160); to(st, 'tSweep', 1, 850, 'io'); fly({ p: [.1, .78, -8.0], l: [0, .70, -2.1], fov: 31 }, 3400, null, 'out'); }
    if (n === 2) { seq(st, 'head', [[1.5, 90], [.7, 130], [1, 500]]); to(st, 'key', 1.6, 1500, 'soft'); fly({ p: [-.7, .95, -9.0], l: [-.05, .62, -2.0], fov: 32 }, 2500, null, 'out'); }
    if (n === 3) { st.key = 2.6; to(st, 'low', 1, 500); cut({ p: [-5.4, .62, -2.6], l: [-.2, .80, -1.9], fov: 34 }); fly({ p: [-5.7, 1.05, 3.4], l: [-.2, .70, 1.1], fov: 36 }, 2100, null, 'io'); }
    if (n === 4) { st.gantry = 1; st.gantryAt = Math.max(goal, st.s) + 96; st.key = 1.2; cut({ p: [-1.9, .50, 5.6], l: [.2, 1.1, -8], fov: 46 }); fly({ p: [0, 2.3, 10.6], l: [0, 1.3, -8], fov: 42 }, 2600, null, 'io'); drive(62, 2900, 'io'); to(st, 'gantryLit', 1, 900, 'soft', 900); }
  }
  /** Right: the full beams flash twice. Wrong: brake lights and a dip of the nose. */
  function verdict(ok) {
    wake(900); if (ledState && cur && cur.kind === 'led') { if (ledState.mode !== 'text') ledState = { mode: ok ? 'right' : 'wrong', t0: st.t }; ledAt = -1; }
    if (calm) return;
    set.filter((t) => things.includes(t) && t.away > -4).forEach((t, i) => { if (ok) { if (t.dim > .9 || i === 0) seq(t, 'flash', [[1, 60], [.1, 110], [1.25, 70], [0, 520]]); } });
    if (ok) { seq(st, 'high', [[2.6, 60], [.2, 110], [3.2, 70], [0, 420]]); if (cur) { seq(cur, 'flash', [[1.0, 60], [.1, 110], [1.25, 70], [0, 520]]); cur.sweep = -1.3; to(cur, 'sweep', 1.6, 900, 'out'); } kick.punch = 1; }
    else { seq(st, 'tint', [[[1, .06, .05, .72], 60], [[1, .06, .05, .50], 140], [[1, .06, .05, 0], 620]]); kick.dv += 2.1; kick.lv += (Math.random() < .5 ? -1 : 1) * 1.4; if (cur) seq(cur, 'dim', [[.42, 90], [1, 640]]); }
  }
  /** The car waits at the edge of the road while the camera walks round it. */
  function rest(o) { unlab();
    st.slide = 0;
    const w = place('road'), q = o || {}; mode = 'rest'; shown = true; later(w, () => { clear(false); st.carOn = 1; st.head = 1; to(st, 'low', .9, 400); to(st, 'key', 2.3, 700); to(rig, 'sway', 2, 500); if (!calm) drive(40, 1500, 'out'); st.gantry = 0; fly({ p: [-5.6, 1.45, 10.2], l: [.75, .05, -1.0], fov: 44 }, calm ? 0 : 1700, [-2.5, 2.6, 8]); to(st, 'veil', q.veil ? [q.veil - .06, q.veil + .10, .10, 1] : [.44, .62, .10, 1], 700); });
  }
  /** Look down on a junction at night. o: arms, rule, ring, tram, bike, slip, signs [{arm, name}], fixed [{kind, ...}] */
  function junction(o) {
    const w = place('plaza'); mode = 'plaza'; shown = true; st.slide = 0; Object.assign(plaza, { ring: 0, arms: [1, 1, 1, 1], rule: [0, 0, 0, 0], tram: 0, bike: 0, slip: 0, signs: [], fixed: [], actors: [] }, o); const R0 = plaza.ring ? plaza.ring + 8 : plaza.W + 1.4, W1 = plaza.W, dirs = [[-1, 0], [0, -1], [1, 0], [0, 1]], [tx, tz] = plaza.T;
    const pz = W1 + 5.6; plaza.posts = [spot(pz, -pz), spot(pz, pz), spot(-pz, -pz), spot(-pz, pz)]; const base = Math.atan2(tx, -tz); plaza.posts.forEach((p, i) => plaza.fixed.push({ kind: 'post', x: p[0], z: p[1], h: base + [2.36, 3.93, .79, 5.5][i], dim: 1 }));
    plaza.signs = (o.signs || []).map(({ arm, name }) => { const [al, ri] = dirs[arm], rs = arm === 0 ? 1 : arm === 1 ? 0 : arm === 2 ? -1 : 0, ra = arm === 1 ? -1 : arm === 3 ? 1 : 0, p = spot(al * (R0 + .8) + ra * (W1 + 1.25), ri * (R0 + .8) + rs * (W1 + 1.25)), out = spot(al, ri), hh = Math.atan2(out[0], out[1]) * .80, c = Math.cos(hh), s = Math.sin(hh), k = 2.3, tilt = Math.abs(hh) < 1.5 ? .62 : -.2, ct = Math.cos(tilt), sn = Math.sin(tilt); return { name, m: new Float32Array([c * k, 0, -s * k, 0, -s * sn * k, ct * k, -c * sn * k, 0, s * ct * k, sn * k, c * ct * k, 0, p[0], 2.9, p[1], 1]) }; });
    later(w, () => { clear(true); st.carOn = 0; st.low = 0; st.high = 0; to(st, 'veil', o.veil ? [o.veil - .10, o.veil + .06, .10, 1] : VEIL.none, 0); to(rig, 'sway', 6, 0); const cam = o.cam || { p: [0, 41, 36], l: [0, 0, o.look == null ? 4.5 : o.look], fov: 46 }; if (w || !o.cam) { rig.p = [0, cam.p[1] * 1.5, cam.p[2] * 1.22]; rig.l = [0, 0, cam.l[2] - 6.5]; rig.fov = cam.fov; } fly(cam, calm ? 0 : 1500, null, 'out'); });
    return needProps();
  }
  /** Where a point in the world shows on the screen, in css pixels. */
  function project(p) { if (!C) return null; const m = C.vp, w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15]; if (w <= 0) return null; return [((m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12]) / w * .5 + .5) * st.css[0], (.5 - (m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13]) / w * .5) * st.css[1]]; }
  /** A straight piece of road for the lessons, seen from wherever the lesson needs it. */
  function lab(o) {
    const w = place('road'); mode = 'lab'; shown = true; st.slide = 0; st.cruise = 0; later(w, () => {
      clear(!!w); flight = null; st.ahead = 0; st.gantry = 0; st.carOn = o.car === false ? 0 : 1; st.head = 1; st.band = [2.2, 0, 0, 0]; to(st, 'straight', 1, calm ? 0 : 900); to(st, 'low', o.low == null ? 1 : o.low, 300); to(st, 'high', 0, 300); to(st, 'key', o.key == null ? 1.3 : o.key, 500); to(st, 'brake', 0, 100); to(rig, 'sway', .8, 400); to(rig, 'roll', 0, 0);
      if (o.dark) to(st, 'dawn', Math.min(st.dawn, o.dark), calm ? 0 : 900, 'soft'); to(st, 'veil', [o.veil - .075, o.veil + .045, .10, 1], calm ? 0 : 600); if (!calm) drive(30, 1300, 'out'); });
    return needProps();
  }
  /** Out of the tunnel into the morning. */
  function arrive() {
    if (st.place !== 'tunnel') return; mode = 'arrive'; clear(false); wake(4000); const d = st.dawn; if (calm) { place('road'); mode = 'home'; home({ still: 1 }); return; }
    st.exitZ = 90; seq(st, 'exitGlow', [[3, 500], [9, 700]]); drive(100, 1500, 'in'); to(st, 'expo', 7, 420, 'in', 900); later(1330, () => { st.place = 'road'; st.dawn = 1; st.gantry = 0; st.carOn = 1; rig.p = [1.6, 2.0, 9.5]; rig.l = [0, 1.6, -8]; rig.fov = 46; goal = st.s; travel = null; drive(90, 3600, 'out'); to(st, 'expo', 1, 1300, 'out'); fly({ p: [0, 3.0, 15.4], l: [.2, -.6, -12], fov: 44 }, 4200, null, 'out'); to(st, 'veil', [.55, .78, .12, .95], 500); arrive.back = d; });
  }

  /* ---------- the store room ---------- */
  function wallData() { const n = wall.list.length; if (!wall.data) { wall.data = new Float32Array(260 * 4); wall.extra = new Float32Array(260 * 4); } wall.list.forEach((w, i) => { wall.data.set([w.x, w.y, w.s, w.c], i * 4); wall.extra.set([w.level, w.f, w.lift || 0, 0], i * 4); }); wall.n = n; wall.dirty = true; }
  /** list: {name, x, y, s, level} in css pixels of the page */
  function room(list, ms) {
    const w = place('wall'); mode = 'wall'; shown = true; to(st, 'veil', VEIL.none, 0); st.slide = 0; const old = new Map(wall.list.map((q) => [q.name, q]));
    const next = list.map((q, i) => { const p = old.get(q.name), c = cuts.n.indexOf(q.name); return { name: q.name, c, s: q.s, level: q.level, x0: p && p.f1 ? p.x : q.x, y0: p && p.f1 ? p.y : q.y + (ms ? 30 : 0), f0: p ? p.f : 0, x1: q.x, y1: q.y, f1: 1, wait: Math.min(1, i / 40) }; }), keep = new Set(list.map((q) => q.name));
    wall.list.forEach((p) => { if (!keep.has(p.name) && p.f > .02) next.push({ ...p, x0: p.x, y0: p.y, f0: p.f, x1: p.x, y1: p.y, f1: 0, wait: 0 }); });
    wall.list = next.filter((q) => q.c >= 0).slice(0, 260); wall.move = { t: 0, d: calm || !ms ? 1 : ms }; wake(ms || 100); return w;
  }
  function torch(x, y, r, k) { st.torch = [x, y, r || st.torch[2], k == null ? st.torch[3] : k]; wake(120); }
  /** From the wall to the road: the sign keeps its place on the screen, then moves to the front. */
  function pick(name, box, o) { st.slide = 0; for (let i = tweens.length - 1; i >= 0; i--) if (tweens[i].o === st) tweens.splice(i, 1); st.place = 'road'; st.gantry = 0; st.carOn = 0; mode = 'pov'; clear(true); fly(CAM.pov, 0); goal = Math.max(goal, st.s); travel = null; st.s = goal; cur = thing('sign', name); cur.yaw0 = -.12; cur.yaw = 0; cur.tip0 = 0; cur.at = st.s; cur.x = box.x; cur.y = box.y; cur.size = box.size; cur.pole = 1; st.veil = VEIL.pov.slice(); if (o && o.veil) { st.veil[0] = o.veil - .05; st.veil[1] = o.veil + .06; } st.fade = .0; to(st, 'fade', 1, 380, 'soft'); to(cur, 'x', .5, 620, 'out5'); to(cur, 'y', (o && o.y) || .24, 620, 'out5'); to(cur, 'size', (o && o.size) || .24, 620, 'out5'); to(cur, 'sweep', 1.6, 1200, 'soft', 200); spinV = 9; }

  /* ---------- fingers ---------- */
  function hold(on) { held = on && !!cur; nudge(); }
  function spin(dx, dy) { if (!cur) return; cur.yaw += dx * .011; cur.tip = clamp(cur.tip + dy * .006, -.6, .6); spinV = spinV * .6 + dx * .011 * 60 * .4; nudge(); }
  function peer(x, y) { lookTX = clamp(x, -1, 1); lookTY = clamp(y, -1, 1); nudge(); }

  function dawn(v, ms) { dawnT = clamp(v, 0, 1); if (arrive.back != null) arrive.back = null; if (!ms) st.dawn = dawnT; else to(st, 'dawn', dawnT, ms, 'soft'); }
  function countdown(g) { words.gantry = g; words.plate = g.plate || words.plate; if (gl) { paintGantry(); paintPlate(); } }
  /** k from 0 to 1: how far the page has been pulled up over the scene */
  function cover(k) { const b = VEIL[mode === 'home' ? 'home' : mode === 'tunnel' ? 'tunnel' : 'bay'], t = clamp(k, 0, 1); if (flight && mode === 'home' && k < .01) return; for (let i = tweens.length - 1; i >= 0; i--) if (tweens[i].o === st && tweens[i].k === 'veil') tweens.splice(i, 1); st.veil = [mix(b[0], -.35, t), mix(b[1], .02, t), mix(b[2], .13, t), b[3]]; lookTY = t * .9; shown = k < 1.6; wake(120); }

  async function init(canvas, o) {
    const q = o || {}; calm = !!q.calm; scale = Math.min(q.scale || 2, window.devicePixelRatio || 1); if (scale < 1) scale = 1;
    const good = await start(canvas, { base: q.base, state: q.state, scale }); if (!good) return false; st.css = [cv.clientWidth, cv.clientHeight];
    cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); pause(); });
    cv.addEventListener('webglcontextrestored', () => { try { pics.clear(); T = {}; G = {}; build(); if (raw.atlas) T.atlas = tex(raw.atlas, 0, 0, { srgb: true, aniso: 2 }); buildProps(); things.forEach((x) => { if (x.kind === 'sign') x.pic = picture(x.name); }); wall.dirty = true; play(); } catch (_) {} });
    addEventListener('resize', () => { st.css = [cv.clientWidth, cv.clientHeight]; resize(); wake(200); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); else { touched = performance.now(); play(); wake(400); } });
    return true;
  }
  const api = { init, play, pause, home, bay, tunnel, lights, ask, askMany, group, word, film, stage, verdict, rest, arrive, room, torch, pick, junction, lab, project, needProps, spot, plaza, extras, every: (f) => { hook = f; wake(200); }, slide: (k) => { st.slide = k; wake(120); }, cover2: () => {}, hold, spin, peer, dawn, countdown, cover, picture, wake, nudge, words, things, st, rig, step, render, start, to, seq, fly, drive, thing, led, paintPlate, paintGantry, CAM, VEIL, lamps,
    scroll: (y) => { st.scroll = y; wake(120); }, calm: (v) => { calm = v; }, get still() { return calm; }, get mode() { return mode; }, get cur() { return cur; }, get gl() { return gl; }, get scale() { return scale; }, get cuts() { return cuts; } };
  return api;
})();
