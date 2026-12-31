/* Theory's world, part 1: what every surface looks like. GLSL for WebGL2, used by world.js.
   Everything is measured in metres. x is right, y is up, the road runs along -z and slides under a car that stays at the origin. */
window.Shaders = (() => {
  'use strict';
  /* ---------- shaders ---------- */
  const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
layout(std140) uniform Frame { mat4 VP; vec4 camP, camR, camU, camF, bA, bB, bC, road, lamp, sunD, moonD, sk0, sk1, sk2, sk3, sk4, glow, amb, res, fx, key, gal, pan; };
uniform sampler2D uN;
#define TIME camP.w
#define S road.x
#define AHEAD fx.w
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 hash2(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
float sat(float x) { return clamp(x, 0., 1.); }
// The road bends to both sides and over crests. Everything standing on it bends along.
vec3 bend(vec3 p) {
  float d = -p.z, a = d * bA.z, b = d * bB.z, c = d * bC.z;
  p.x += bA.w * (bA.x * (cos(a) - 1.) + bA.y * (sin(a) - a)) + bB.w * (bB.x * (cos(b) - 1.) + bB.y * (sin(b) - b));
  p.y += bC.w * (bC.x * (cos(c) - 1.) + bC.y * (sin(c) - c));
  return p;
}
// Height of the land beside the road: a low stone wall and a hillside on the left, a drop to the sea on the right.
float hill(float x, float u) {
  if (x < -6.4) { float k = -6.4 - x, n = textureLod(uN, vec2(x * .011, u / 128.), 0.).r, m = textureLod(uN, vec2(x * .05, u / 32.), 0.).g;
    return min(k * 1.5, 1.15) + max(k - 1., 0.) * (.18 + .55 * n) + (m - .5) * min(k, 3.) * .5; }
  if (x > 3.3) { float k = x - 3.3; return -k * .55 - k * k * .05 + (textureLod(uN, vec2(x * .06, u / 32.), 0.).g - .5) * min(k, 2.); }
  return 0.;
}
vec3 grad(float e) {
  vec3 c = mix(sk4.rgb, sk3.rgb, smoothstep(0., .075, e)); c = mix(c, sk2.rgb, smoothstep(.045, .20, e));
  c = mix(c, sk1.rgb, smoothstep(.14, .48, e)); return mix(c, sk0.rgb, smoothstep(.34, 1., e));
}
vec3 sky(vec3 d) {
  float e = max(d.y, 0.), g = max(dot(normalize(d.xz + 1e-5), normalize(sunD.xz)), 0.), m = max(dot(d, moonD.xyz), 0.);
  vec3 c = grad(e);
  c += glow.rgb * (pow(g, 5.) * exp(-e * 6.) * .75 + pow(g, 40.) * exp(-e * 11.) * .9 + .12 * exp(-e * 16.));
  c += moonD.w * vec3(.42, .52, .74) * (pow(m, 1400.) * .30 + pow(m, 70.) * .030 + pow(m, 9.) * .010);
  return c;
}
// What both headlamps throw at a point, before the surface has a say. Low beam: a sharp top edge that lifts to the right. Full beam: straight ahead.
vec3 beams(vec3 p) {
  vec3 v = p - vec3(0., .64, -2.1 - AHEAD); float d = length(v); v /= d;
  float f = max(-v.z, .02), az = v.x / f, el = v.y / f, front = smoothstep(.02, .3, -v.z);
  float cut = .035 * smoothstep(.02, .20, az);
  float low = (.30 * exp(-az * az * 3.2) + .70 * exp(-az * az * 22.)) * smoothstep(cut - .001, cut - .024, el) * smoothstep(-.40, -.05, el);
  float high = (.8 * exp(-az * az * 60. - el * el * 90.) + .2 * exp(-az * az * 9. - el * el * 14.)) * smoothstep(-.30, -.03, el);
  float fall = 1. / (1. + d * d * .0011);
  return front * fall * (lamp.x * low * vec3(1., .955, .87) + lamp.y * high * vec3(1., .965, .90));
}
`;
  /* The tunnel: thirty lamps in two rows, one for each question of the test. uL holds their colours, uTun: first lamp z, spacing, end of the tunnel z, on. */
  const TUN = `
uniform vec4 uL[30]; uniform vec4 uTun;
vec3 lampAt(int i) { return i < 0 || i > 29 ? vec3(0.) : uL[i].rgb; }
vec3 tunnelLight(vec3 p, vec3 n) {
  float k = (-p.z - uTun.x) / uTun.y; int c = int(floor(k + .5)); vec3 e = vec3(0.);
  for (int j = -2; j <= 2; j++) for (int s = 0; s < 2; s++) {
    vec3 d = vec3(s == 0 ? -4.05 : .55, 5.95, -(uTun.x + float(c + j) * uTun.y)) - p; float r = dot(d, d);
    e += lampAt((c + j) * 2 + s) * (.30 + .70 * sat(dot(n, d / sqrt(r)))) / (1. + r * .085); }
  return e * uTun.w;
}
// what the ceiling looks like from below: a lamp every few metres on both sides
vec3 lampsAbove(vec2 q) { float k = (-q.y - uTun.x) / uTun.y; int c = int(floor(k + .5)); float dz = abs(k - float(c)) * uTun.y; vec3 e = vec3(0.);
  e += lampAt(c * 2) * smoothstep(.34, .20, abs(q.x + 4.05)) * smoothstep(1.7, 1.5, dz); e += lampAt(c * 2 + 1) * smoothstep(.34, .20, abs(q.x - .55)) * smoothstep(1.7, 1.5, dz); return e * uTun.w; }
`;
  /* The junction: up to five vehicles with their own lights, and street lamps on the corners. */
  const VEH = `
uniform vec4 uVeh[5], uVeL[5]; uniform vec4 uPost[4];
vec3 street(vec3 p, vec3 n) { vec3 e = vec3(0.); for (int i = 0; i < 4; i++) { vec3 d = vec3(uPost[i].x, 7.4, uPost[i].y) - p; float r = dot(d, d); e += vec3(1., .80, .56) * uPost[i].w * (.22 + .78 * sat(dot(n, d / sqrt(r)))) * 42. / (24. + r * 1.05); } return e; }
vec3 fleet(vec3 p) { vec3 e = vec3(0.);
  for (int i = 0; i < 5; i++) { vec4 v = uVeh[i], l = uVeL[i]; if (l.x + l.y + l.z + l.w < .001) continue; vec2 q = p.xz - v.xy, f = v.zw, r = vec2(-f.y, f.x); float a = dot(q, f), b = dot(q, r), d = a - l.w, k = b / max(d, .4);
    e += vec3(1., .95, .85) * l.x * smoothstep(-.1, 1.6, d) * exp(-k * k * 4.6) * smoothstep(25., 5., d) / (1. + d * d * .012) * 1.5;
    float t = -a - l.w; e += vec3(1., .03, .02) * (l.y * .5 + l.z * 1.8) * smoothstep(-.2, .5, t) * exp(-max(t, 0.) * .75) * exp(-b * b * .55); }
  return e; }
`;
  /* The far world, drawn on one big triangle: sky, clouds, moon, hills with their house lights, and the sea. */
  const FAR = `
float ridge(float a, float f, float s) { return texture(uN, vec2(a * f + s, s * .731 + .11)).r; }
float seam(float a) { return smoothstep(3.05, 2.2, abs(a)); }
float land(float a) { return ((.012 + .085 * smoothstep(.18, -.62, a)) * (.42 + .95 * ridge(a, .55, .17)) + .010 * ridge(a, 3.1, .43)) * seam(a) - .004 + .012 * (1. - seam(a)); }
float isle(float a) { return .030 * smoothstep(.02, .24, a) * smoothstep(1.1, .5, a) * smoothstep(.40, .66, ridge(a, .8, .61)) + .006 * ridge(a, 4., .21) * seam(a) - .0045; }
vec3 clouds(vec3 c, vec3 d) {
  float e = max(d.y, .0); vec2 u = d.xz / (e + .10);
  float n = texture(uN, u * vec2(.050, .115) + vec2(TIME * .0009, .3)).r * .62 + texture(uN, u * vec2(.16, .38) + vec2(TIME * .0016, .7)).g * .38;
  float k = smoothstep(.50, .74, n) * smoothstep(.0, .07, e) * (1. - smoothstep(.42, .75, e));
  float g = max(dot(normalize(d.xz + 1e-5), normalize(sunD.xz)), 0.);
  vec3 lit = sk3.rgb * .55 + glow.rgb * (pow(g, 3.) * 1.15 * exp(-e * 3.4) + .16) + vec3(.012, .017, .028);
  return mix(c, lit, k * (.30 + .55 * fx.x));
}
// House lights: villages on the lower slopes, a few bright lamps among many faint ones.
vec3 homes(float a, float el, float px, float top) {
  vec3 c = vec3(0.); float town = smoothstep(.40, .74, texture(uN, vec2(a * .9 + .13, .57)).r);
  for (int i = 0; i < 2; i++) {
    vec2 f = i == 0 ? vec2(330., 430.) : vec2(150., 210.), g = vec2(a + float(i) * 3.7, el) * f, id = floor(g), r = hash2(id + 7. + float(i) * 31.); float h = hash(id * 1.7 + 3.), h2 = fract(h * 91.7);
    vec2 q = (fract(g) - (.12 + .76 * r)) / f; float w = px * (i == 0 ? .62 : .85), s = exp(-dot(q, q) / (w * w));
    float dens = town * exp(-max(el - .001, 0.) * (i == 0 ? 60. : 38.)) * (i == 0 ? .72 : .34);
    c += mix(vec3(1., .56, .22), mix(vec3(1., .80, .55), vec3(.80, .90, 1.), step(.86, h2)), smoothstep(.2, .7, r.y)) * step(1. - dens, h) * s * (i == 0 ? .10 + .55 * h2 * h2 : .5 + 1.7 * h2 * h2 * h2) * (.88 + .12 * sin(TIME * (1.2 + 3. * r.x) + r.y * 40.));
  }
  return c * step(el, top - .0010) * step(-.0004, el);
}
vec3 farWorld(vec3 d, float px) {
  float a = atan(d.x, -d.z) + road.z, el = asin(clamp(d.y, -1., 1.)), tL = land(a), tI = isle(a);
  vec3 c;
  if (el > -.0006) {
    c = sky(d);
    float gb = dot(d, gal.xyz); vec2 gu = vec2(atan(dot(d, normalize(cross(gal.xyz, vec3(0., 1., 0.)))), d.y) * .7, gb * 1.6); // the Milky Way, where it really is tonight
    float mw = exp(-gb * gb * 26.) * (.35 + 1.1 * texture(uN, gu * .9 + .3).r) * (1. - .75 * smoothstep(.42, .66, texture(uN, gu * vec2(1.6, 2.6) + .1).a) * exp(-gb * gb * 90.));
    c += vec3(.52, .60, .86) * mw * .0135 * amb.w * smoothstep(.02, .30, d.y);
    c = clouds(c, d);
    float m = dot(d, moonD.xyz), r = acos(clamp(m, -1., 1.)) / .0155;
    if (r < 1.3) { // tonight's moon: lit from the side the real one is lit from tonight
      vec3 rt = normalize(cross(moonD.xyz, vec3(.25, 1., 0.))), up = cross(rt, moonD.xyz);
      vec2 q = vec2(dot(d, rt), dot(d, up)) / .0155; float z = sqrt(max(1. - dot(q, q), 0.));
      float lit = smoothstep(-.05, .22, dot(vec3(q, z), vec3(sin(key.w), 0., -cos(key.w))));
      float mar = texture(uN, q * .16 + .4).r * .55 + texture(uN, q * .5 + .1).g * .25;
      vec3 mc = vec3(1., .965, .90) * (1.25 - mar) * (lit * 2.1 + .02);
      c = mix(c, mc * moonD.w * 1.0 + c * mix(.35, 1., fx.x), smoothstep(1. + px / .0155, 1. - px / .0155, r));
    }
    if (sunD.w > .001) { float s = acos(clamp(dot(d, sunD.xyz), -1., 1.)); c += sunD.w * vec3(1., .70, .36) * (smoothstep(.0165, .0145, s) * 14. + exp(-s * s * 1300.) * 1.1 + exp(-s * 8.) * .20); }
  } else {
    // sea
    float t = (camP.y + 13.) / -d.y; vec2 w = d.xz * t + vec2(0., -S * .35); float far = sat(t / 1500.);
    vec2 n = (texture(uN, w * .013 + TIME * .006).ra - .5) * .55 + (texture(uN, w * vec2(.041, .055) - TIME * .011).gr - .5) * .38 + (texture(uN, w * .14 + TIME * .02).gr - .5) * .18;
    n *= mix(.34, .10, sqrt(far));
    vec3 N = normalize(vec3(n.x, 1., n.y)), R = reflect(d, N); R.y = abs(R.y) + .012; R = normalize(R);
    float F = .02 + .98 * pow(1. - max(dot(-d, N), 0.), 5.);
    c = mix(amb.rgb * vec3(.05, .10, .13), sky(R) * .92, sat(F));
    float sp = max(dot(R, moonD.xyz), 0.); c += moonD.w * vec3(.80, .88, 1.) * (pow(sp, 260.) * .9 + pow(sp, 28.) * .030);
    if (sunD.w > .001) { float ss = max(dot(R, normalize(sunD.xyz + vec3(0., .03, 0.))), 0.); c += sunD.w * vec3(1., .62, .30) * (pow(ss, 220.) * 3.2 + pow(ss, 22.) * .22); }
    // the lights on shore, drawn out across the water
    float da = floor(a * 150.), hh = hash(vec2(da, 4.)), sw = texture(uN, vec2(a * 9., w.y * .012 + TIME * .03)).g;
    float shore = smoothstep(.40, .74, texture(uN, vec2(a * .9 + .13, .57)).r) * step(.45, hh) * (.3 + .9 * fract(hh * 37.)) * smoothstep(.5, .0, abs(fract(a * 150.) - .5));
    c += vec3(1., .60, .28) * shore * exp(el * 20.) * smoothstep(.30, .80, sw) * .34 * (1. - fx.x) * step(el, 0.);
    c = mix(c, grad(.0) + glow.rgb * .10, smoothstep(.45, 1., far) * .75);
  }
  float aa = px * .9; vec3 haze = grad(.01) + glow.rgb * .16 * pow(max(dot(normalize(d.xz), normalize(sunD.xz)), 0.), 3.);
  vec3 isl = mix(haze * .30, haze * .62, fx.x);
  c = mix(c, isl, smoothstep(-aa, aa, tI - el) * step(-.0012, el));
  c += homes(a + 5., el, px, min(tI, .008)) * .7 * (1. - fx.x * .92);
  float L = smoothstep(-aa, aa, tL - el) * smoothstep(-.10, -.02, el + .05 * smoothstep(.10, -.25, a) + step(0., el));
  vec3 lc = mix(haze * .14, haze * .40, fx.x) * (.75 + .5 * sat((tL - el) * 9.)) ;
  c = mix(c, lc, L * step(-.0006, el) + (1. - step(-.0006, el)) * smoothstep(.02, -.16, a) * seam(a));
  c += homes(a, el, px, tL) * 1.5 * (1. - fx.x * .94);
  return c;
}`;

  const SH = {
    far: [`${HEAD}
out vec3 vD; void main() { vec2 p = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.); vD = camF.xyz + camR.xyz * p.x + camU.xyz * p.y; gl_Position = vec4(p, 1., 1.); }`,
`${HEAD}${FAR}
in vec3 vD; out vec4 o; uniform float uMir;
void main() { vec3 d = normalize(vD); if (uMir < 0.) d.y = abs(d.y); o = vec4(uMir < 0. ? clouds(sky(d), d) : farWorld(d, camF.w), 1.); }`],

    stars: [`${HEAD}
layout(location = 0) in vec3 aP; layout(location = 1) in vec2 aM; out vec4 vC; uniform float uMir;
void main() {
  vec3 d = aP; gl_Position = VP * vec4(camP.xyz + d * 900., 1.); gl_Position.z = gl_Position.w * .99999;
  float b = pow(10., -.4 * (aM.x - 1.2)), tw = 1. + .22 * sin(TIME * (3. + 5. * fract(aM.x * 91.7)) + aM.x * 400.) * (1. - smoothstep(.1, .6, d.y));
  float s = clamp(1.15 + b * .8, 1.15, 2.8); gl_PointSize = s * res.y / 760.;
  vec3 c = mix(vec3(.62, .75, 1.), mix(vec3(1., .96, .90), vec3(1., .72, .46), smoothstep(.6, 1.6, aM.y)), smoothstep(-.1, .7, aM.y));
  vC = vec4(c * (.16 + sqrt(b) * .95) * tw * amb.w * smoothstep(.02, .16, d.y), 1.);
  if (d.y < .012 || uMir < 0.) gl_Position = vec4(2., 2., 2., 1.);
}`, `${HEAD} in vec4 vC; out vec4 o; void main() { vec2 q = gl_PointCoord * 2. - 1.; o = vec4(vC.rgb * exp(-dot(q, q) * 2.6), 0.); }`],

    ground: [`${HEAD}
layout(location = 0) in vec2 aP; out vec3 vP; out vec3 vW; out float vH; uniform vec4 uTun;
void main() {
  float x = aP.x, z = aP.y, h = uTun.w > 0. ? (x < -6.4 || x > 3.3 ? .16 : 0.) : hill(x, S - z);
  vP = vec3(x, h, z); vW = bend(vP); vH = h; gl_Position = VP * vec4(vW, 1.);
}`, `${HEAD}${TUN}
in vec3 vP; in vec3 vW; in float vH; out vec4 o; uniform sampler2D uRefl; uniform vec4 uBand;
float line(float x, float c, float w, float px) { float d = abs(x - c); return smoothstep(w + px, w - px, d) * min(1., w * 2.2 / px); }
void main() {
  float u = S - vP.z, x = vP.x; vec2 q = vec2(x, u); vec3 V = camP.xyz - vW; float D = length(V); V /= D;
  vec3 L = beams(vW), c; float hz = 1. - exp(-D * .0042); vec3 fog = grad(.012) + glow.rgb * .10;
  float cz = vP.z + AHEAD, tb = max(cz - 2.08, 0.), ts = max(abs(x) - .72, 0.); // the car's own red light on the road behind it: a bar at bumper height
  vec3 tl = vec3(1., .035, .02) * fx.z * (lamp.z * .55 + lamp.w * 2.2) * .92 * smoothstep(0., 1.5, tb) * exp(-tb * .52) * exp(-ts * ts * .42 - ts * .3);
  if (uTun.w > 0. || (x > -6.4 && x < 3.3)) {
    vec4 n = texture(uN, q * .25), n2 = texture(uN, q * vec2(.03125, .03125)); vec4 g = texture(uN, q * 1.5);
    float aggr = g.b, worn = smoothstep(.62, .0, abs(abs(x + (x < -1.75 ? 3.5 : 0.)) - .78)); // where the wheels run
    float alb = .040 + .034 * aggr * aggr + .016 * (n.r - .5) + .012 * n2.r - .010 * worn;
    float px = max(length(vec2(dFdx(x), dFdy(x))), 1e-4) * .75;
    float dash = smoothstep(.0, .06, 1.5 - abs(mod(u, 8.) - 1.5));
    float paint = max(max(line(x, 2.02, .065, px), line(x, -5.52, .065, px)), line(x, -1.75, .060, px) * dash);
    paint *= .72 + .28 * smoothstep(.30, .55, n.g + .25 * aggr);
    vec3 a = mix(vec3(alb) * vec3(1., 1.01, 1.04), vec3(.72, .72, .70), paint);
    float wet = road.w * smoothstep(.36, .62, n2.a * .72 + n.r * .28 - .10 * worn + .10);
    float film = road.w * .55 + wet * .45;
    a *= mix(1., .52, film);
    // diffuse light: headlamps, sky, tail lamps
    float grain = .72 + .56 * aggr;
    vec3 tu = uTun.w > 0. ? tunnelLight(vP, vec3(0., 1., 0.)) : vec3(0.);
    c = a * (L * 5.2 * grain * mix(1., .62, wet) + amb.rgb + tl * 3. + tu * 2.6);
    c += paint * vec3(1., .97, .88) * L * 1.15 * smoothstep(2., 14., D); // glass beads in the paint send the light straight back
    c += L * pow(aggr, 9.) * 1.6 * (1. - paint) * (1. - wet); // sparkle
    if (uBand.w > 0.) { // reaction in amber, braking in red
      float dd = -vP.z - uBand.x, in1 = smoothstep(-.02, .10, dd) * smoothstep(1.95, 1.85, abs(x - .13)); float ch = smoothstep(.40, .60, abs(fract((dd - abs(x - .13) * .7) * .5 - TIME * .7) - .5) * 2.);
      vec3 b1 = vec3(1., .60, .06) * smoothstep(uBand.y + .05, uBand.y - .05, dd), b2 = vec3(1., .06, .04) * smoothstep(uBand.y - .05, uBand.y + .05, dd) * smoothstep(uBand.z + .05, uBand.z - .05, dd); c += (b1 + b2) * in1 * uBand.w * (.16 + .30 * ch) * (1. - .3 * n.r); }
    // the wet film mirrors the world above it
    vec2 nn = (g.rg - .5) * .20 * (1. - wet) + (n.rg - .5) * .10 + (texture(uN, q * vec2(.6, .2) + TIME * .002).rg - .5) * .03;
    vec2 uv = gl_FragCoord.xy * res.zw; float st = clamp(6. / D, .02, 1.);
    float lod = mix(4.2, 1.2, wet);
    vec3 r = textureLod(uRefl, uv + nn * vec2(.16, .5) * st, lod).rgb * .5 + textureLod(uRefl, uv + nn * vec2(.10, .9) * st + vec2(0., .018), lod + .8).rgb * .3 + textureLod(uRefl, uv + nn * vec2(.10, .9) * st - vec2(0., .022), lod + .8).rgb * .2;
    float F = .022 + .978 * pow(1. - sat(V.y), 5.);
    c += r * mix(F * .55, min(F * 1.6 + .030, 1.), wet) * film;
    // the car keeps the light off the road under it
    vec2 b = abs(vec2(x, cz)) - vec2(.70, 2.0); float sh = length(max(b, 0.)) + min(max(b.x, b.y), 0.);
    c *= mix(1., mix(.06, 1., smoothstep(-.35, .85, sh)), fx.z);
  } else {
    vec4 n = texture(uN, q * .25), m = texture(uN, q * vec2(.0625, .0625)), g = texture(uN, q * 1.0);
    vec3 N = normalize(cross(dFdx(vW), dFdy(vW))); if (dot(N, V) < 0.) N = -N; N = normalize(N + vec3(n.r - .5, .0, n.g - .5) * 1.1);
    float wall = smoothstep(-6.4, -6.45, x) * smoothstep(-7.35, -7.15, x);
    vec3 earth = mix(vec3(.105, .085, .055), vec3(.075, .085, .040), smoothstep(.40, .62, m.r)) * (.45 + 1.1 * n.g) * (.7 + .6 * g.b);
    vec2 st = vec2(u * 1.1 + floor(vH * 3.4) * .37, vH * 3.4); vec2 sf = abs(fract(st) - .5); float joint = smoothstep(.5, .40, max(sf.x * .92, sf.y));
    vec3 stone = vec3(.16, .145, .12) * (.55 + .7 * hash(floor(st))) * (.35 + .65 * joint) * (.7 + .6 * n.g);
    vec3 a = mix(earth, stone, wall);
    c = a * (L * 4.2 * (.35 + .65 * sat(N.z * .6 + .4)) + amb.rgb * (.55 + .45 * N.y) + sunD.w * vec3(1., .6, .3) * .5 * sat(dot(N, sunD.xyz)));
    c *= mix(.35, 1., smoothstep(.0, 1.2, abs(x + 6.4) + abs(vH)));
  }
  o = vec4(mix(c, fog, hz * .85 * (1. - uTun.w)), 1.);
}`],

    /* anything built from boxes and rails: posts, guard rail, gantry frame. aC.x picks the material */
    solid: [`${HEAD}
layout(location = 0) in vec3 aP; layout(location = 1) in vec3 aN; layout(location = 2) in float aC; layout(location = 3) in vec4 aI;
out vec3 vW; out vec3 vN; out vec3 vP; flat out float vC; uniform float uMir; uniform vec3 uAt; uniform float uSpan;
void main() { vec3 at = aI.xyz; if (uSpan > 0.) at.z = -(mod(-at.z - S + 24., uSpan) - 24.); vec3 p = aP + at + uAt; p.y *= uMir; vP = p; vW = bend(p); vN = aN * vec3(1., uMir, 1.); vC = aC; gl_Position = VP * vec4(vW, 1.); }`,
`${HEAD}
in vec3 vW; in vec3 vN; in vec3 vP; flat in float vC; out vec4 o; uniform float uLit;
void main() {
  vec3 N = normalize(vN), V = normalize(camP.xyz - vW); float D = length(camP.xyz - vW); if (dot(N, V) < 0.) N = -N;
  vec3 lv = normalize(vec3(0., .64, -2.1 - AHEAD) - vW), L = beams(vW) * (.10 + .90 * sat(dot(N, lv))) + vec3(1., .96, .88) * uLit * sat(N.z) * .30, R = reflect(-V, N); float F = .06 + .94 * pow(1. - sat(dot(N, V)), 5.);
  vec4 n = texture(uN, vec2(vP.x + vP.y, S - vP.z) * .25);
  vec3 a = vC < .5 ? vec3(.40, .41, .42) * (.70 + .5 * n.r) : vC < 1.5 ? vec3(.78, .78, .76) : vC < 2.5 ? vec3(.03) : vec3(.20, .21, .22);
  float sp = pow(sat(dot(R, normalize(vec3(0., .1, 1.)))), 14.);
  vec3 c = a * (L * 1.5 + amb.rgb * (.6 + .4 * N.y)) + beams(vW) * sp * (vC < .5 ? 1.6 : vC > 2.5 ? .35 : .2) + sky(vec3(R.x, abs(R.y), R.z)) * F * .55 + sunD.w * a * vec3(1., .6, .3) * sat(dot(N, sunD.xyz)) * .8;
  o = vec4(mix(c, grad(.012) + glow.rgb * .10, (1. - exp(-D * .0042)) * .85), 1.);
}`],

    plant: [`${HEAD}
layout(location = 0) in vec4 aI; layout(location = 1) in vec2 aK; out vec2 vQ; out vec3 vW; out float vS; uniform float uMir, uSpan;
void main() {
  vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1); float z = -(mod(-aI.y - S + 24., uSpan) - 24.), h = hill(aI.x, S - z);
  float sway = sin(TIME * .9 + aI.x * 3. + aI.y) * .012 * q.y; vec3 p = vec3(aI.x + (q.x - .5 + sway) * aI.z * .75, h - .12 + q.y * aI.z, z); p.y *= uMir;
  vQ = vec2((aI.w + .004 + (aK.x > 0. ? q.x : 1. - q.x) * .992) * .25, 1. - q.y); vS = aK.y; vW = bend(p); gl_Position = VP * vec4(vW, 1.);
}`, `${HEAD}
in vec2 vQ; in vec3 vW; in float vS; out vec4 o; uniform sampler2D uPic;
void main() {
  vec4 t = texture(uPic, vQ); float a = smoothstep(.30, .62, t.a); if (a < .02) discard; float D = distance(vW, camP.xyz);
  vec3 L = beams(vW), c = t.rgb * vS * (L * 3.0 + amb.rgb * 1.1 + sunD.w * vec3(1., .55, .25) * .35 * (1. - vQ.y));
  o = vec4(mix(c, grad(.012) + glow.rgb * .10, (1. - exp(-D * .0046)) * .8), a);
}`],

    /* a road sign as a real object: aluminium plate, reflective sheeting, clear film on top. uPart 0 face, 1 edge, 2 back, 3 pole, 4 lamp board */
    sign: [`${HEAD}
layout(location = 0) in vec3 aP; layout(location = 1) in vec3 aN; out vec3 vP; out vec3 vN; out vec3 vW; uniform float uMir; uniform mat4 uM;
void main() { vP = aP; vec3 p = (uM * vec4(aP, 1.)).xyz; vN = normalize(mat3(uM) * aN); p.y *= uMir; vN.y *= uMir; vW = bend(p); gl_Position = VP * vec4(vW, 1.); }`,
`${HEAD}
in vec3 vP; in vec3 vN; in vec3 vW; out vec4 o; uniform sampler2D uPic; uniform vec4 uSz; uniform float uPart, uLit, uSweep, uFlash;
// uSz: plate width and height (longest side = 1), real size in metres, dimming
vec3 hexa(vec2 p) { // hexagon grid: id.xy, distance to the cell wall
  const vec2 s = vec2(1., 1.7320508); vec4 c = floor(vec4(p, p - vec2(.5, 1.)) / s.xyxy) + .5; vec4 h = vec4(p - c.xy * s, p - (c.zw + .5) * s);
  vec4 r = dot(h.xy, h.xy) < dot(h.zw, h.zw) ? vec4(h.xy, c.xy) : vec4(h.zw, c.zw + .5); vec2 q = abs(r.xy); return vec3(r.zw, .5 - max(dot(q, s * .5), q.x)); }
void main() {
  vec3 N = normalize(vN), V = normalize(camP.xyz - vW); float D = distance(camP.xyz, vW), px = length(fwidth(vP.xy)); vec3 c;
  if (uPart < .5) {
    vec2 q = vP.xy / uSz.xy + .5; q.y = 1. - q.y; vec4 t = texture(uPic, q); float a = smoothstep(.35, .65, t.a); if (a < .02) discard;
    // the plate is pressed over a rounded rim: the last few millimetres turn away
    vec2 e = 1. / vec2(textureSize(uPic, 0)); float b = 5.; vec2 g = vec2(textureLod(uPic, q + vec2(e.x * 9., 0.), b).a - textureLod(uPic, q - vec2(e.x * 9., 0.), b).a, textureLod(uPic, q - vec2(0., e.y * 9.), b).a - textureLod(uPic, q + vec2(0., e.y * 9.), b).a);
    float rim = smoothstep(.97, .62, textureLod(uPic, q, 3.4).a); vec3 n = normalize(N - (mat3(1.) * vec3(g, 0.)) * rim * 1.6);
    vec3 h = hexa(vP.xy * uSz.z / .0135); float hp = px * uSz.z / .0135, r1 = hash(h.xy + 3.), wall = smoothstep(.0, .07 + hp, h.z) * .10 + .90; // one bright cell is 13 mm wide
    float vis = smoothstep(.55, .12, hp); vec3 Vt = V + n * .0; float tw = pow(.5 + .5 * sin(r1 * 60. + dot(V.xy, vec2(170., 130.)) + TIME * .15), 8.);
    float cell = mix(1., wall * (.90 + .16 * r1), vis);
    float ent = sat(dot(n, V)); float ret = smoothstep(.12, .75, ent);
    vec3 alb = t.rgb; float dark = max(alb.r, max(alb.g, alb.b));
    float pool = 1.10 - .34 * dot(vP.xy - vec2(-.05, -.12), vP.xy - vec2(-.05, -.12)) * 1.6;
    vec3 back = alb * uLit * vec3(1., .985, .945) * cell * ret * pool * (1. + uFlash * 1.3);
    back += alb * alb * uLit * tw * vis * .55 * (1. + uFlash) * smoothstep(.02, .2, dark);
    vec3 amL = alb * (amb.rgb * 1.25 + key.rgb * .30 + sunD.w * vec3(1., .6, .3) * .12);
    vec3 R = reflect(-V, n); float F = .035 + .75 * pow(1. - ent, 5.); vec3 E = sky(vec3(R.x, abs(R.y), R.z));
    float sw = vP.x * .86 + vP.y * .5; float band = exp(-pow((sw - uSweep) * 7.5, 2.)) + .55 * exp(-pow((sw - uSweep + .20) * 16., 2.));
    c = back + amL + E * F * 1.2 + band * vec3(.95, .97, 1.) * (.055 + .16 * uLit) + rim * vec3(.8, .86, 1.) * pow(sat(dot(reflect(-V, n), normalize(vec3(-.5, .75, .5)))), 5.) * (.30 + .5 * uLit);
    c += alb * uFlash * .25; c *= uSz.w; o = vec4(c, a);
  } else {
    vec3 L = beams(vW) * .6 + uLit * vec3(1., .97, .92) * .55, R = reflect(-V, N); float F = .3 + .7 * pow(1. - sat(dot(N, V)), 5.);
    vec4 n = texture(uN, vP.xy * vec2(1.7, .35));
    vec3 a = uPart < 1.5 ? vec3(.62, .64, .66) : uPart < 2.5 ? vec3(.40, .42, .44) * (.8 + .3 * n.r) : uPart < 3.5 ? vec3(.34, .355, .37) * (.72 + .5 * n.r) : vec3(.016, .017, .02);
    float sp = pow(sat(dot(R, normalize(vec3(-.25, .35, 1.)))), uPart > 3.5 ? 40. : 9.);
    c = a * (L * (.16 + .84 * sat(N.z)) + amb.rgb * (.7 + .3 * N.y) + key.rgb * .3) + (sky(vec3(R.x, abs(R.y), R.z)) * F * .5 + L * sp * .45) * (uPart > 3.5 ? .35 : 1.);
    c *= uSz.w; o = vec4(mix(c, grad(.012), (1. - exp(-D * .0042)) * .8), 1.);
  }
}`],

    /* the lamp board: amber lamps behind black glass */
    led: [`${HEAD}
layout(location = 0) in vec3 aP; layout(location = 1) in vec3 aN; out vec3 vP; out vec3 vN; out vec3 vW; uniform float uMir; uniform mat4 uM;
void main() { vP = aP; vec3 p = (uM * vec4(aP, 1.)).xyz; vN = normalize(mat3(uM) * aN); p.y *= uMir; vW = bend(p); gl_Position = VP * vec4(vW, 1.); }`,
`${HEAD}
in vec3 vP; in vec3 vN; in vec3 vW; out vec4 o; uniform sampler2D uPic; uniform vec4 uSz; uniform vec2 uGrid; uniform float uOn; uniform vec3 uInk;
void main() {
  vec2 q = vP.xy / uSz.xy + .5; q.y = 1. - q.y; vec2 g = q * uGrid, id = floor(g), f = fract(g) - .5; float px = fwidth(g.x);
  vec4 t = texelFetch(uPic, ivec2(id), 0); float v = t.r, r = length(f), dotv = smoothstep(.40 + px * .5, .30 - px * .5, r), hot = exp(-r * r * 26.);
  if (px > .7) { dotv = .42; hot = .3; }
  vec3 ink = mix(uInk, vec3(1., .10, .06), t.g); ink = mix(ink, vec3(.16, 1., .42), t.b);
  vec3 V = normalize(camP.xyz - vW), R = reflect(-V, normalize(vN));
  float halo = textureLod(uPic, q, 2.6).r;
  vec3 c = vec3(.0035, .0035, .004) + dotv * vec3(.012, .011, .010) + sky(vec3(R.x, abs(R.y), R.z)) * .05;
  c += (ink * dotv * v * 2.6 + mix(ink, vec3(1., .9, .7), .45) * hot * v * 2.2 + ink * halo * .10) * uOn;
  vec2 e = min(q, 1. - q) * uSz.xy; c *= smoothstep(.0, .012, min(e.x, e.y)); o = vec4(c * uSz.w, 1.);
}`],

    tunnel: [`${HEAD}
layout(location = 0) in vec4 aP; layout(location = 1) in vec2 aN; out vec3 vP; out vec3 vN; out vec3 vW; out float vA; uniform float uMir; uniform vec4 uTun;
void main() { vec3 p = vec3(aP.x, aP.y, max(aP.z, -uTun.z)); vP = p; vA = aP.w; p.y *= uMir; vN = vec3(aN.x, aN.y * uMir, 0.); vW = bend(p); gl_Position = VP * vec4(vW, 1.); }`,
`${HEAD}${TUN}
in vec3 vP; in vec3 vN; in vec3 vW; in float vA; out vec4 o; uniform float uMir;
void main() {
  float u = S - vP.z, D = distance(vW, camP.xyz); vec3 N = normalize(vN), V = normalize(camP.xyz - vW); vec3 Ns = vec3(N.x, N.y * uMir, N.z);
  vec4 n = texture(uN, vec2(u, vA) * .125), m = texture(uN, vec2(u * .5, vA));
  bool tile = vP.y < 2.3; vec2 g = tile ? vec2(u / 2., vP.y / 1.15) : vec2(u / 4., vA / 1.9); vec2 f = abs(fract(g) - .5), w = fwidth(g) * .8; float seam = max(smoothstep(.5 - w.x - .006, .5 - .006, f.x), smoothstep(.5 - w.y - .006, .5 - .006, f.y));
  vec3 a = tile ? vec3(.62, .64, .66) * (.86 + .14 * hash(floor(g))) : vec3(.22, .225, .235) * (.62 + .7 * n.r);
  a *= 1. - .6 * seam; a *= .72 + .28 * smoothstep(.0, .7, vP.y);
  vec3 Lm = tunnelLight(vP, Ns), c = a * (Lm * 1.5 + beams(vW) * .9 + vec3(.004, .005, .007));
  vec3 R = reflect(-V, vec3(N.x, N.y, 0.)); float F = .04 + .96 * pow(1. - sat(dot(N, V)), 5.);
  if (tile) { // enamel panels: the lamps on the other side show in them as long streaks
    float t = (vP.x < -1.75 ? 3.55 : -7.05) - vP.x; float k = t / (abs(R.x) < .02 ? sign(R.x + 1e-4) * .02 : R.x); vec3 h = vP + vec3(R.x, R.y * uMir, R.z) * k; c += tunnelLight(vec3(h.x, clamp(h.y, 3.5, 5.6), h.z), vec3(0.)) * F * 1.6 + Lm * F * .5; }
  // lamp housings sit in the vault
  float k = (-vP.z - uTun.x) / uTun.y; int i = int(floor(k + .5)); float dz = abs(k - float(i)) * uTun.y; float sx = min(abs(vP.x + 4.05), abs(vP.x - .55));
  if (vP.y > 4. && i >= 0 && i < 15) { vec3 col = lampAt(i * 2 + (vP.x > -1.75 ? 1 : 0)); float hs = max(sx - .30, dz - 1.62), p2 = fwidth(sx) + fwidth(dz) * .3; c = mix(c, vec3(.02), smoothstep(p2, -p2, hs - .06)); c = mix(c, col * 5.5, smoothstep(p2, -p2, hs)); }
  // a thin guide light along both kerbs
  c += vec3(.75, .85, 1.) * smoothstep(.035, .01, abs(vP.y - .95)) * step(fract(u * .25), .06) * .9 * step(abs(N.y), .1);
  c = mix(c, vec3(.012, .013, .016), (1. - exp(-D * .0035)) * .5);
  o = vec4(c, 1.);
}`],
    /* the way out: daylight at the end */
    exit: [`${HEAD}
out vec2 vQ; uniform float uMir, uZ; uniform vec4 uBox;
void main() { vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1); vec3 p = vec3(uBox.xy + (q - .5) * uBox.zw, uZ); p.y *= uMir; vQ = q; gl_Position = VP * vec4(bend(p), 1.); }`,
`${HEAD}
in vec2 vQ; out vec4 o; uniform vec4 uGlow;
void main() { float y = vQ.y; vec3 c = mix(vec3(1., .62, .30), vec3(.72, .86, 1.), smoothstep(.1, .8, y)) * (1.2 + 1.6 * exp(-pow((y - .28) * 7., 2.))); o = vec4(c * uGlow.rgb * uGlow.a, 1.); }`],

    /* the sign wall: a dark store room. A torch finds what you point it at, signs you know glow on their own */
    room: [`#version 300 es
out vec2 v; void main() { vec2 p = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.); v = p * .5 + .5; gl_Position = vec4(p, .9999, 1.); }`,
`${HEAD}
in vec2 v; out vec4 o; uniform vec4 uTorch; uniform float uScroll; uniform vec2 uCss;
void main() { vec2 p = vec2(v.x, 1. - v.y) * uCss, q = vec2(p.x, p.y + uScroll) / 300.; vec4 n = texture(uN, q), m = texture(uN, q * 3.1); vec2 d = (p - uTorch.xy) / uTorch.z; float r = dot(d, d);
  float e = (exp(-r * 2.1) * .95 + exp(-r * .42) * .16) * uTorch.w; vec2 g = abs(fract(q * vec2(1.5, 1.5)) - .5); float seam = smoothstep(.494, .499, max(g.x, g.y));
  vec3 a = vec3(.105, .112, .130) * (.55 + .7 * n.r + .25 * m.g) * (1. - .55 * seam); o = vec4(a * (e * vec3(1., .96, .88) * .62 + vec3(.012, .016, .026)), 1.); }`],
    wall: [`${HEAD}
layout(location = 0) in vec4 aI; layout(location = 1) in vec4 aK; out vec2 vQ, vL; out vec2 vS; out float vG, vF; uniform vec4 uGrid; uniform float uScroll; uniform vec2 uCss, uTilt; uniform vec2 uAtlas;
// aI: x, y (css px, page), size, atlas cell   aK: level, fade, lift, spare
void main() {
  vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1); float s = aI.z * aK.y * (1. + aK.z); vec2 c = vec2(aI.x, aI.y - uScroll), p = c + (q - .5) * s * vec2(1., -1.);
  vec2 n = c / uCss * 2. - 1.; float k = 1. - .055 * n.y * n.y; p.x = uCss.x * .5 + (p.x - uCss.x * .5) * k; // the rows lean back a little at the top and the bottom
  vS = p; vL = q - .5; float i = aI.w; vQ = (vec2(mod(i, uAtlas.x), floor(i / uAtlas.x)) + vec2(q.x, 1. - q.y)) / uAtlas; vG = aK.x; vF = aK.y;
  vec2 g = p / uCss * 2. - 1.; gl_Position = vec4(g.x, -g.y, 0., 1.); if (c.y < -200. || c.y > uCss.y + 200. || aK.y < .01) gl_Position = vec4(3., 3., 3., 1.);
}`, `${HEAD}
in vec2 vQ, vL, vS; in float vG, vF; out vec4 o; uniform sampler2D uPic; uniform vec4 uTorch; uniform float uShadow;
void main() {
  vec4 t = texture(uPic, vQ); float a = smoothstep(.35, .65, t.a);
  if (uShadow > .5) { vec2 d = normalize(vS - uTorch.xy + 1e-3); o = vec4(0., 0., 0., textureLod(uPic, vQ, 2.4).a * .55 * vF); return; }
  if (a < .02) discard; vec2 d = (vS - uTorch.xy) / uTorch.z; float r = dot(d, d);
  float e = (exp(-r * 1.9) * 1.30 + exp(-r * .40) * .16) * uTorch.w;
  vec2 g = vec2(dFdx(t.a), -dFdy(t.a)); float rim = clamp(length(g) * 2.2, 0., 1.) * .0;
  float own = vG > 2.5 ? .62 : vG > 1.5 ? .30 : vG > .5 ? .15 : .045; float h = hash(floor(vL * 58.)); float tw = pow(.5 + .5 * sin(h * 60. + dot(d, vec2(9., 7.))), 8.);
  vec3 c = t.rgb * (own + e * (1. + .10 * h)) + t.rgb * t.rgb * tw * e * .55; float sh = exp(-pow((vL.x + vL.y * .55 - (d.x - d.y) * .22) * 6., 2.)); c += sh * e * .055;
  o = vec4(c, a * vF);
}`],

    plaza: [`${HEAD}
layout(location = 0) in vec2 aP; out vec3 vP; void main() { vP = vec3(aP.x, 0., aP.y); gl_Position = VP * vec4(vP, 1.); }`,
`${HEAD}${VEH}
in vec3 vP; out vec4 o; uniform sampler2D uRefl; uniform vec4 uAxis, uArms, uRule, uMore, uFade;
// uAxis: direction of the far arm (x, z), half road width, ring radius   uArms: near, left, far, right open?   uRule: 0 none, 1 give way, 2 stop, on the same arms   uMore: tram (1 across, 2 along), bicycle lane (1 across, 2 along), slip lane, -
float smin2(float a, float b, float k) { float h = max(k - abs(a - b), 0.) / k; return min(a, b) - h * h * k * .25; }
void main() {
  vec2 p = vP.xz, T = uAxis.xy, Rr = vec2(-T.y, T.x); float a = dot(p, T), b = dot(p, Rr), W = uAxis.z, px = max(length(fwidth(p)), .002);
  float d1 = abs(b) - W, d2 = abs(a) - W; if (uArms.x < .5) d1 = max(d1, -a - W); if (uArms.z < .5) d1 = max(d1, a - W); if (uArms.y < .5) d2 = max(d2, -b - W); if (uArms.w < .5) d2 = max(d2, b - W);
  float d = smin2(d1, d2, 9.); float isl = 1e3;
  if (uAxis.w > 0.) { d = smin2(d, length(p) - uAxis.w - 7.2, 5.); isl = length(p) - uAxis.w; }
  if (uMore.z > .5) { // a lane of its own for turning right, behind a small island
    vec2 c = vec2(-W - 12.5, W + 12.5); float sl = max(abs(length(vec2(a, b) - c) - 10.2) - 1.8, max(c.x - a, b - c.y)); float t1 = max(b - W - 4.1 * smoothstep(-34., c.x, a), max(a - c.x, -b)), t2 = max(-a - W - 4.1 * smoothstep(34., c.y, b), max(c.y - b, a)); d = smin2(d1, d2, 3.); d = min(d, min(sl, min(t1, t2))); }
  vec4 n = texture(uN, p * .23), g = texture(uN, p * 1.3), m = texture(uN, p * .031); vec3 V = camP.xyz - vP; float D = length(V); V /= D;
  vec3 up = vec3(0., 1., 0.), E = street(vP, up) + fleet(vP) + amb.rgb * .9 + vec3(.010, .014, .026), c;
  if (d < 0. && isl > 0.) {
    float alb = .046 + .036 * g.b * g.b + .018 * (n.r - .5) + .012 * m.r, pt = 0.; float aa = px * .8;
    // centre lines, stop lines and give-way teeth
    float dash = smoothstep(.0, .08, 1. - abs(mod(abs(a), 4.) - 1.)), dash2 = smoothstep(.0, .08, 1. - abs(mod(abs(b), 4.) - 1.)); float R0 = uAxis.w > 0. ? uAxis.w + 8. : W + 1.4;
    if (abs(a) > R0) pt = max(pt, smoothstep(.07 + aa, .07 - aa, abs(b)) * dash); if (abs(b) > R0) pt = max(pt, smoothstep(.07 + aa, .07 - aa, abs(a)) * dash2);
    for (int i = 0; i < 4; i++) { float al = i == 0 ? -a : i == 1 ? -b : i == 2 ? a : b, la = i == 0 ? b : i == 1 ? -a : i == 2 ? -b : a, ru = i == 0 ? uRule.x : i == 1 ? uRule.y : i == 2 ? uRule.z : uRule.w, op = i == 0 ? uArms.x : i == 1 ? uArms.y : i == 2 ? uArms.z : uArms.w; if (op < .5) continue; float s = al - R0;
      if (la > .25 && la < W - .25) { if (ru > 1.5) pt = max(pt, smoothstep(.24 + aa, .24 - aa, abs(s))); else if (ru > .5) { float th = fract(la * 1.55) - .5; pt = max(pt, smoothstep(aa, -aa, max(abs(th) / 1.55 - (.27 - (s + .32) * .42), abs(s) - .32))); } } }
    if (uMore.y > .5) { float w = uMore.y < 1.5 ? a : -b, v = uMore.y < 1.5 ? b : a; float q = -w; float lane = smoothstep(aa, -aa, abs(q - (W - .95)) - .75); c = mix(vec3(alb), vec3(.17, .045, .030) * (.6 + .6 * n.g), lane * .85); pt = max(pt, smoothstep(.05 + aa, .05 - aa, abs(q - (W - 1.75))) * smoothstep(.0, .1, .5 - abs(mod(v, 1.6) - .8))); alb = -1.; }
    vec3 base = alb < 0. ? c : vec3(alb) * vec3(1., 1.01, 1.05); base = mix(base, vec3(.66, .66, .64) * (.75 + .3 * n.g), pt);
    float rail = 0.; if (uMore.x > .5) { float w = uMore.x < 1.5 ? a : b; for (int i = 0; i < 4; i++) rail = max(rail, smoothstep(.055 + aa, .055 - aa, abs(w - (i < 2 ? -1.75 : 1.75) - (i % 2 == 0 ? .72 : -.72)))); base = mix(base, vec3(.30, .31, .33), rail); }
    float wet = smoothstep(.40, .66, m.a * .7 + n.r * .3), film = .45 + .55 * wet; c = base * E * (.72 + .5 * g.b) * mix(1., .62, wet * .7) * 1.5;
    vec2 uv = gl_FragCoord.xy * res.zw; vec3 r = textureLod(uRefl, uv + (g.rg - .5) * .018 * (1. - .7 * wet) + (n.rg - .5) * .012, mix(3.2, 1.4, wet)).rgb; float F = .03 + .97 * pow(1. - sat(V.y), 5.); c += r * (F * 1.8 + .055) * film;
  } else {
    float e = isl <= 0. ? -isl : d; vec2 q = vec2(a, b); vec2 ti = abs(fract(q / .8) - .5); float joint = smoothstep(.5, .47, max(ti.x, ti.y));
    vec3 pave = vec3(.20, .195, .185) * (.72 + .28 * joint) * (.75 + .4 * hash(floor(q / .8))) * (.8 + .3 * n.g), green = mix(vec3(.030, .050, .018), vec3(.055, .075, .026), g.g) * (.55 + .9 * n.g) * (.7 + .6 * g.b);
    float kerb = smoothstep(.34 + px, .34 - px, abs(e - .17)); float walk = isl <= 0. ? smoothstep(.75, .70, e) : smoothstep(3.1, 3.05, e); c = mix(green, pave, walk); c = mix(c, vec3(.36, .355, .34), kerb) * E * 1.35;
  }
  c = mix(c, vec3(.004, .006, .012), smoothstep(26., 62., length(p))); o = vec4(c * uFade.x, 1.);
}`],
    /* houses round the junction, some windows lit */
    block: [`${HEAD}
layout(location = 0) in vec3 aP; layout(location = 1) in vec3 aN; layout(location = 2) in float aC; layout(location = 3) in vec4 aI; out vec3 vP; out vec3 vN; out vec3 vL; uniform float uMir; uniform vec4 uAxis;
void main() { vec2 T = uAxis.xy, R = vec2(-T.y, T.x); vL = aP; vec3 p = aP; p.xz = R * aP.x - T * aP.z; vN = vec3(R.x * aN.x - T.x * aN.z, aN.y, R.y * aN.x - T.y * aN.z); p.y *= uMir; vP = p; gl_Position = VP * vec4(p, 1.); }`,
`${HEAD}${VEH}
in vec3 vP; in vec3 vN; in vec3 vL; out vec4 o; uniform vec4 uFade; uniform float uMir;
void main() {
  vec3 N = normalize(vN), P = vec3(vP.x, vP.y * uMir, vP.z); vec4 n = texture(uN, vL.xz * .21 + vL.y * .13); bool side = abs(N.y) < .5; float u = abs(dFdx(vL.x)) + abs(dFdy(vL.x)) > abs(dFdx(vL.z)) + abs(dFdy(vL.z)) ? vL.x : vL.z;
  vec3 a = vec3(.30, .285, .26) * (.7 + .4 * n.r), c = a * (street(P, N) * .9 + fleet(P) * .5 * smoothstep(3., 0., P.y) + amb.rgb + vec3(.010, .014, .026)) * .8;
  if (side) { vec2 g = vec2(u / 2.3, vL.y / 3.05), id = floor(g), f = fract(g) - .5; float h = hash(id + floor(vL.xz * .02) * 7. + N.xz * 13.), w = max(abs(f.x) - .24, abs(f.y - .02) - .29), aa = fwidth(g.x) + .01; float in1 = smoothstep(aa, -aa, w); float lit = step(.60, h) * step(1., id.y + 1.);
    c = mix(c, vec3(.012, .015, .022) + lit * mix(vec3(1., .66, .32), vec3(1., .82, .60), fract(h * 31.)) * (.35 + .75 * fract(h * 77.)) * (.7 + .3 * smoothstep(-.3, .3, f.y)), in1); c *= 1. - .35 * smoothstep(.04, .0, abs(w - .03)); c += vec3(.02) * smoothstep(.47, .5, abs(f.y)); }
  o = vec4(c * uFade.x, 1.);
}`],
    prop: [`${HEAD}
layout(location = 0) in vec4 aP; layout(location = 1) in vec4 aN; layout(location = 2) in vec4 aC; out vec3 vN, vW; flat out vec4 vC; uniform float uMir, uSc; uniform mat4 uM;
void main() { vec3 q = aP.xyz * uSc; vec3 p = (uM * vec4(q.x, q.z, -q.y, 1.)).xyz; vN = mat3(uM) * vec3(aN.x, aN.z, -aN.y); p.y *= uMir; vN.y *= uMir; vW = p; vC = aC; gl_Position = VP * vec4(p, 1.); }`,
`${HEAD}${VEH}
in vec3 vN, vW; flat in vec4 vC; out vec4 o; uniform vec4 uLit; uniform vec4 uFade, uTintP; uniform float uMir, uStreet;
void main() {
  vec3 N = normalize(vN), V = normalize(camP.xyz - vW), R = reflect(-V, N), P = vec3(vW.x, vW.y * uMir, vW.z); float k = vC.a * 255., F = .04 + .96 * pow(1. - sat(dot(N, V)), 5.); vec3 a = pow(vC.rgb, vec3(2.2)); if (uTintP.a > 0. && k < .5) a = mix(a, uTintP.rgb * max(.4, dot(a, vec3(.5))) * 1.4, uTintP.a);
  vec3 E = uStreet > .5 ? street(P, vec3(N.x, N.y * uMir, N.z)) + fleet(P + N * .4) * .5 : beams(vW) * 2.4 + key.rgb * 1.4; vec3 L = E + amb.rgb + vec3(.012, .016, .028), c = a * L * 1.25;
  vec3 e = sky(vec3(R.x, abs(R.y), R.z)) + vec3(1., .74, .44) * pow(sat(R.y), 6.) * .30 * uStreet;
  if (k < .5) c += e * (F + .06); else if (k < 1.5) c = vec3(.006, .008, .012) + e * (F * 1.3 + .10) + a * L * .2; else if (k < 2.5) c *= .8; else if (k < 3.5) c = mix(a * L, vec3(1., .94, .82) * 6.5, sat(uLit.x)); else if (k < 4.5) c = a * L * .5 + vec3(1., .03, .015) * (uLit.y * 1.3 + uLit.z * 6.); else if (k < 5.5) c = a * L * .5 + vec3(.10, .32, 1.) * uLit.w * 12.; else if (k > 7.5) c = a * 7.; else if (k > 6.5) c += e * F * 2. + a * e * .4;
  o = vec4(c * uFade.x, 1.);
}`],

    /* reflectors and cat's eyes: tiny mirrors that only answer to the headlamps */
    glint: [`${HEAD}
layout(location = 0) in vec4 aI; layout(location = 1) in vec4 aK; out vec2 vQ; out vec3 vC; uniform float uMir, uSpan;
void main() {
  vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.; vec3 p = aI.xyz; p.z = -(mod(-p.z - S + 24., uSpan) - 24.); vec3 w = bend(vec3(p.x, p.y * uMir, p.z));
  float D = distance(w, camP.xyz), px = D * camF.w; float r = max(aI.w, px * 1.1);
  vec3 L = beams(vec3(w.x, .4, w.z)) + lamp.x * vec3(.9, .86, .76) * .10 / (1. + w.z * w.z * .0004) * step(w.z, -3.);
  vC = aK.rgb * L * aK.w * (aI.w * aI.w) / (r * r) * smoothstep(210., 120., D); vQ = q * 2.2;
  vec3 rt = normalize(camR.xyz), up = normalize(camU.xyz); w += (rt * q.x + up * q.y) * r * 2.2; gl_Position = VP * vec4(w, 1.);
}`, `${HEAD} in vec2 vQ; in vec3 vC; out vec4 o; void main() { float r = dot(vQ, vQ); o = vec4(vC * (exp(-r * 1.6) + .06 * exp(-r * .5)), 0.); }`],

    car: [`${HEAD}
layout(location = 0) in vec3 aP; layout(location = 1) in vec3 aN; out vec3 vP; out vec3 vN; out vec3 vW; uniform float uMir; uniform mat4 uM; uniform vec4 uPaint;
void main() { vP = aP * 2.5; vN = aN; vec3 p = (uM * vec4(vP, 1.)).xyz; vN = mat3(uM) * aN; p.y *= uMir; vN.y *= uMir; vW = p; gl_Position = VP * vec4(p, 1.); }`,
`${HEAD}
${TUN}
in vec3 vP; in vec3 vN; in vec3 vW; out vec4 o; uniform vec4 uPaint; uniform vec4 uCarL; uniform vec4 uCarX; uniform sampler2D uPlate, uPanel;
float ridge(float a, float f, float s) { return textureLod(uN, vec2(a * f + s, s * .731 + .11), 0.).r; }
float land(float a) { return (.012 + .085 * smoothstep(.18, -.62, a)) * (.42 + .95 * ridge(a, .55, .17)); }
float box(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
float seg(vec2 p, vec2 a, vec2 b) { vec2 q = p - a, e = b - a; return length(q - e * sat(dot(q, e) / dot(e, e))); }
float quad(vec2 p, vec2 a, vec2 b, vec2 c, vec2 d) { // convex, counter-clockwise
  vec4 k; vec2 e = b - a; k.x = dot(p - a, vec2(e.y, -e.x)) / length(e); e = c - b; k.y = dot(p - b, vec2(e.y, -e.x)) / length(e); e = d - c; k.z = dot(p - c, vec2(e.y, -e.x)) / length(e); e = a - d; k.w = dot(p - d, vec2(e.y, -e.x)) / length(e);
  return max(max(k.x, k.y), max(k.z, k.w)); }
// soft boxes hung over the car, the way it would be lit for a film
vec3 studio(vec3 r) {
  if (uTun.w > 0.) { float up = abs(r.y); vec3 h = vW + vec3(r.x, up, r.z) * ((5.95 - vW.y) / max(up, .03)); vec3 c = lampsAbove(h.xz) * 3.2 * exp(-length(h - vW) * .016) * (r.y < 0. ? .12 : 1.) + tunnelLight(vW + vec3(r.x, up, r.z) * 3.5, vec3(0.)) * .22; return c + key.rgb * .25 * smoothstep(.10, .0, abs(r.y - .30)); }
  vec3 c = sky(vec3(r.x, abs(r.y), r.z)) * (r.y < 0. ? .10 : 1.);
  float az = atan(r.x, -r.z) + road.z, t = land(az) * smoothstep(3.05, 2.2, abs(az)); c = mix(c, c * .22, smoothstep(.03, -.01, r.y - max(t, .0)) * step(r.z, 0.) * step(0., r.y));
  if (pan.w > 0. && r.z < -.05) { // the gantry slides over the roof and the lid as the car passes under it
    vec3 h = vW + r * ((pan.z - vW.z) / r.z); vec2 q = (h.xy - vec2(-1.25, 6.86)) / vec2(7., 2.4); vec2 e = smoothstep(vec2(.53), vec2(.47), abs(q)); c = mix(c, textureLod(uPanel, vec2(q.x + .5, .5 - q.y), 3.8).rgb * pan.w * .9, e.x * e.y * .92); }
  float top = smoothstep(.20, .0, abs(r.x - .05)) * smoothstep(.25, .75, r.y), s1 = smoothstep(.10, .0, abs(r.y - .34)) * smoothstep(-.1, .5, r.z) * smoothstep(.95, .2, abs(r.x));
  float sl = smoothstep(.10, .0, abs(r.y - .20)) * smoothstep(.45, .92, abs(r.x)) + .35 * smoothstep(.5, .0, abs(r.y - .55)) * smoothstep(.3, .9, abs(r.x));
  return c + key.rgb * (top * 1.1 + s1 * .85 + sl * .75);
}
void main() {
  vec3 p = vP, N = normalize(vN), V = normalize(camP.xyz - vW); float ax = abs(p.x), px = max(length(fwidth(p)), 1e-4) * .8;
  vec3 R = reflect(-V, N); float nv = sat(dot(N, V)), F = .04 + .96 * pow(1. - nv, 5.);
  float y = -p.z, z = p.y; // the model's own length and height
  vec3 mN = normalize(vN * vec3(1., 1., 1.));
  // --- which part of the car is this
  float glass = 1e3, gap = 1e3;
  float sideish = smoothstep(.42, .60, abs(normalize(cross(dFdx(vP), dFdy(vP))).x));
  vec2 sp = vec2(y, z);
  if (z > .86) {
    float dq = max(quad(sp, vec2(-1.10, .932), vec2(.800, .905), vec2(.185, 1.262), vec2(-.925, 1.268)), .0 - 1.) + .010;
    if (sideish > .5) { glass = max(dq, -(abs(y + .385) - .030)); gap = abs(dq - .010); }
    float wx = .742 - (z - .90) * .375;
    if (sideish <= .5 && y > .10) glass = max(max(ax - wx + .040, .922 - z + ax * ax * .02), z - 1.292 + ax * ax * .055);
    if (sideish <= .5 && y < -.88) glass = max(max(ax - wx + .062, .985 - z), z - 1.284 + ax * ax * .055);
  }
  float g = smoothstep(px, -px, glass);
  float rimT = smoothstep(.012 + px, .012 - px, abs(glass - .008)) * step(.86, z); // dark seal round the glass
  bool back = y < -2.02 && ax < .775 && abs(z - .755) < .086, face = y > 2.02 && ax < .772 && abs(z - .622) < .068, plate = y < -2.05 && ax < .262 && abs(z - .557) < .060;
  // --- paint
  vec4 fl = texture(uN, p.xz * 7. + p.y * 3.);
  vec3 base = uPaint.rgb, E = studio(R), dif = amb.rgb * (.55 + .45 * N.y) + key.rgb * (.12 + .26 * sat(N.y) + .34 * sat(N.z) * (.55 + .45 * smoothstep(.2, .95, z)) + .30 * abs(N.x) * smoothstep(.1, .9, z)) + sunD.w * vec3(1., .62, .34) * sat(dot(N, sunD.xyz)) * .9 + moonD.w * vec3(.4, .5, .7) * .12 * sat(dot(N, moonD.xyz)) + (uTun.w > 0. ? tunnelLight(vW, N) * .55 : vec3(0.));
  vec3 c = base * dif + E * base * .42 * (.75 + .5 * fl.b) + E * F * .95;
  // shut lines, sill and trim
  float dr = 1e3;
  if (sideish > .5) {
    float bl = .905 + (y - .8) * -.0142;
    dr = min(dr, max(abs(y + .385) - .0, max(z - bl, .27 - z))); dr = min(dr, max(seg(sp, vec2(.79, .90), vec2(.72, .30)), .0)); dr = min(dr, max(abs(y + 1.03 + max(.62 - z, 0.) * -.55), max(z - .93, .58 - z)));
    dr = min(dr, max(abs(z - .245), max(y - .96, -y - .88)));
    c *= 1. - .55 * smoothstep(.010 + px, .010 - px, box(sp - vec2(-.30, .765), vec2(.085, .010), .008)) * step(-.40, y); // handles
    c *= 1. - .55 * smoothstep(.010 + px, .010 - px, box(sp - vec2(-.98, .775), vec2(.075, .010), .008));
  } else {
    if (y > .95 && z > .70) dr = min(dr, abs(ax - (.700 - (2.1 - y) * -.012)));
    if (y < -1.5 && z > .85) dr = min(dr, abs(ax - .690));
    if (y < -2.0) dr = min(dr, max(abs(z - .485), ax - .80));
  }
  c *= 1. - .86 * smoothstep(.0045 + px, .0045 - px, dr) * (1. - g);
  // --- glass
  vec3 gl = vec3(.004, .005, .007) + studio(R) * (F * 1.1 + .015);
  if (y < -.8 && sideish < .5) { // through the back window: the lit road ahead, two seats against it
    vec3 th = vW - V * 1.9; vec2 k = vec2(th.x, th.y); float ws = smoothstep(.02, -.02, box(k - vec2(0., 1.10), vec2(.60 - (k.y - 1.1) * .5, .165), .06));
    float seat = min(box(vec2(abs(k.x) - .36, k.y - 1.13), vec2(.115, .075), .05), box(vec2(abs(k.x) - .36, k.y - .90), vec2(.23, .12), .08)); float mir = box(k - vec2(0., 1.215), vec2(.095, .022), .016);
    gl += (vec3(.030, .029, .027) * (lamp.x * .8 + lamp.y) + amb.rgb * .20 + glow.rgb * .05) * ws * smoothstep(-.012, .012, min(seat, mir)) * (.6 + .4 * smoothstep(1.2, .95, k.y)); }
  c = mix(c, vec3(.006) + E * F * .5, max(rimT, sideish * step(.86, z) * smoothstep(.034 + px, .034 - px, abs(y + .385)) * step(glass, .05) * (1. - g))); c = mix(c, gl, g);
  // --- under the skin: arches, floor, lower lip
  float w1 = length(vec2(y - 1.38, z - .342)), w2 = length(vec2(y + 1.30, z - .342)), arch = min(w1, w2);
  float dark = max(smoothstep(.392, .386, arch) * step(ax, .845), smoothstep(-.5, -.85, normalize(vN).y * 1.)); c = mix(c, vec3(.004), dark);
  c = mix(c, vec3(.010) + E * F * .3, smoothstep(.290 + px, .290 - px, z) * smoothstep(1.70, 1.76, abs(y)) * .92);
  // --- rear light panel: a thin red T from edge to edge
  if (back) {
    c = vec3(.006, .004, .004) + E * F * .8;
    vec2 q = vec2(p.x, z); float bar = box(q - vec2(0., .806), vec2(.738, .0085), .0085), stem = box(q - vec2(0., .752), vec2(.0085, .056), .0085), T = min(bar, stem);
    float on = uCarL.x; T = max(T, ax - .74 * uCarL.z - .001);
    float core = smoothstep(px, -px, T);
    vec3 red = mix(vec3(1., .020, .012), vec3(1., .16, .09), core * .55);
    c += red * on * (core * 5.2 + .85 * exp(-max(T, 0.) * 34.) + .16 * exp(-max(T, 0.) * 9.));
    float cell = box(vec2(ax - .52, z - .722), vec2(.205, .030), .008); vec2 gr = abs(fract(vec2(ax, z) * vec2(40., 40.)) - .5); // brake lamps: a field of small prisms
    c += vec3(1., .018, .010) * smoothstep(px, -px, cell) * (.05 * on + uCarL.y * 2.6) * (.55 + .9 * smoothstep(.45, .1, max(gr.x, gr.y))) + vec3(1., .02, .01) * uCarL.y * .22 * exp(-max(cell, 0.) * 16.);
    float am = box(vec2(ax - .52, z - .722), vec2(.205, .030), .008) ;
    c += vec3(1., .02, .012) * on * .02 * step(am, 0.);
  } else if (face) {
    c = vec3(.005) + E * F * .8;
    vec2 q = vec2(p.x, z); float bar = box(q - vec2(0., .671), vec2(.735, .0070), .007), stem = box(q - vec2(0., .624), vec2(.0070, .047), .007), T = max(min(bar, stem), ax - .74 * uCarL.z - .001);
    float core = smoothstep(px, -px, T); c += vec3(1., .97, .90) * uCarL.x * (core * 6. + .7 * exp(-max(T, 0.) * 40.) + .10 * exp(-max(T, 0.) * 9.));
    for (int i = 0; i < 2; i++) { vec2 l = vec2(ax - (i == 0 ? .645 : .515), z - .612); float r = box(l, vec2(.050, .026), .010), lens = smoothstep(px, -px, r);
      c = mix(c, vec3(.03) + studio(R) * .25, lens * .8); c += vec3(1., .965, .88) * uCarL.w * (lens * (5. + 22. * exp(-dot(l, l) * 1400.)) + .9 * exp(-max(r, 0.) * 14.)); }
  } else if (plate) {
    vec2 q = vec2(-(p.x), z - .557) / vec2(.262, .057); q.x = p.x / .262; if (uCarX.z > .5 && q.x > -.80) q.x = .95; c = texture(uPlate, q * vec2(.5, -.5) + .5).rgb * (dif * 1.4 + vec3(1., .95, .85) * .42 * uCarL.x * smoothstep(-1.6, 1., q.y)) + E * F * .3;
  } else {
    c += vec3(1., .03, .015) * uCarL.x * .16 * exp(-max(abs(z - .806) - .06, 0.) * 16.) * smoothstep(-1.95, -2.12, y) * smoothstep(.9, .6, ax); // red spill on the lid and bumper
    c += vec3(1., .03, .015) * uCarL.y * .35 * exp(-max(abs(z - .74) - .08, 0.) * 9.) * smoothstep(-1.95, -2.12, y);
    c += vec3(1., .965, .88) * uCarL.w * .12 * exp(-max(abs(z - .62) - .07, 0.) * 14.) * smoothstep(1.98, 2.15, y);
  }
  if (uCarX.x != 0. && (uCarX.x > 1.5 || sign(p.x) == sign(uCarX.x)) && ax > .60 && ax < .86 && ((y > 1.95 && abs(z - .65) < .05) || (y < -1.98 && abs(z - .72) < .05))) c += vec3(1., .42, .03) * 7.;
  if (uCarX.y > .5) c += base * vec3(1., .74, .44) * .55 * sat(N.y * .8 + .3) + E * 0.;
  o = vec4(c * uCarX.w, 1.);
}`],

    wheel: [`${HEAD}
layout(location = 0) in vec3 aP; layout(location = 1) in vec3 aN; out vec3 vP; out vec3 vN; out vec3 vW; uniform float uMir, uSide; uniform mat4 uM; uniform vec3 uHub;
void main() { vP = aP; vec3 p = aP * vec3(uSide, 1., 1.) + uHub; p = (uM * vec4(p, 1.)).xyz; vN = mat3(uM) * (aN * vec3(uSide, 1., 1.)); p.y *= uMir; vN.y *= uMir; vW = p; gl_Position = VP * vec4(p, 1.); }`,
`${HEAD}
in vec3 vP; in vec3 vN; in vec3 vW; out vec4 o; uniform float uSpin, uBlur, uDim;
void main() {
  vec3 N = normalize(vN), V = normalize(camP.xyz - vW), R = reflect(-V, N); float F = .05 + .95 * pow(1. - sat(dot(N, V)), 5.), r = length(vP.yz), a = atan(vP.y, vP.z) + uSpin, px = fwidth(r);
  vec3 E = sky(vec3(R.x, abs(R.y), R.z)) + key.rgb * (.5 * smoothstep(.2, .8, R.y) + .4 * smoothstep(.12, .0, abs(R.y - .25)));
  vec3 c = vec3(.011, .011, .012) + E * F * .12 + amb.rgb * .02;
  if (r < .246 && vP.x > .02) {
    float k = abs(fract(a / 6.2831853 * 10.) - .5) * 2., w = fwidth(k) + uBlur; // ten blades, a dark gap between each pair
    float gap = smoothstep(.62 - w, .62 + w, k) * smoothstep(.085, .10, r) * smoothstep(.222, .212, r);
    vec3 m = vec3(.55, .56, .58); c = m * (amb.rgb * .8 + key.rgb * .16 + E * .55) + E * F * .4; c = mix(c, vec3(.006), gap * .94);
    c *= 1. - .8 * smoothstep(px, -px, abs(r - .229) - .0025); c = mix(c, vec3(.02) + E * .2, smoothstep(.034 + px, .034 - px, r));
  }
  o = vec4(c * uDim, 1.);
}`],

    /* a flat reflective panel with its own picture: the gantry sign, place names */
    panel: [`${HEAD}
out vec2 vQ; out vec3 vW; uniform float uMir, uZ; uniform vec4 uBox;
void main() { vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1); vec3 p = vec3(uBox.xy + (q - .5) * uBox.zw, uZ); p.y *= uMir; vQ = vec2(q.x, 1. - q.y); vW = bend(p); gl_Position = VP * vec4(vW, 1.); }`,
`${HEAD}
in vec2 vQ; in vec3 vW; out vec4 o; uniform sampler2D uPic; uniform float uLit;
void main() {
  vec3 a = texture(uPic, vQ).rgb, V = normalize(camP.xyz - vW); vec2 e = min(vQ, 1. - vQ) * vec2(7., 2.4);
  // the sheeting is a honeycomb of tiny prisms: it throws light back and glitters when the angle changes
  vec2 h = vQ * vec2(7., 2.4) * 22.; float cell = hash(floor(h)); float gl = pow(.5 + .5 * sin(cell * 40. + dot(V.xy, vec2(90., 60.)) + camP.y * 9.), 6.);
  vec3 c = a * (amb.rgb * 1.1 + uLit * vec3(1., .97, .90) * (.80 + .20 * gl) * (.86 + .22 * exp(-dot(vQ - vec2(.5, .8), vQ - vec2(.5, .8)) * 3.)));
  c = mix(c, vec3(.35) * (amb.rgb + uLit * .4), smoothstep(.030, .015, min(e.x, e.y)));
  float D = distance(vW, camP.xyz); o = vec4(mix(c, grad(.012), (1. - exp(-D * .0030)) * .5), 1.);
}`],

    /* post */
    quad: `#version 300 es
out vec2 v; void main() { vec2 p = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.); v = p * .5 + .5; gl_Position = vec4(p, 0., 1.); }`,
    down: `#version 300 es
precision highp float; in vec2 v; out vec4 o; uniform sampler2D t; uniform vec2 px; uniform float first;
vec3 s(vec2 d) { return texture(t, v + d * px).rgb; }
vec3 k(vec3 c) { float l = max(c.r, max(c.g, c.b)); return first > .5 ? c * smoothstep(.55, 1.9, l) / (1. + l * .045) : c; }
void main() { vec3 a = k(s(vec2(-1.))) + k(s(vec2(1., -1.))) + k(s(vec2(-1., 1.))) + k(s(vec2(1.))); vec3 b = k(s(vec2(-2., 0.))) + k(s(vec2(2., 0.))) + k(s(vec2(0., -2.))) + k(s(vec2(0., 2.))); o = vec4(a * .15 + b * .06 + k(s(vec2(0.))) * .16, 1.); }`,
    plain: `#version 300 es
precision highp float; in vec2 v; out vec4 o; uniform sampler2D t; uniform vec2 px; void main() { o = vec4((texture(t, v + px * vec2(-1.)).rgb + texture(t, v + px * vec2(1., -1.)).rgb + texture(t, v + px * vec2(-1., 1.)).rgb + texture(t, v + px).rgb) * .25, 1.); }`,
    up: `#version 300 es
precision highp float; in vec2 v; out vec4 o; uniform sampler2D t; uniform vec2 px; uniform float gain;
void main() { vec3 c = texture(t, v).rgb * 4.; c += (texture(t, v + vec2(px.x, 0.)).rgb + texture(t, v - vec2(px.x, 0.)).rgb + texture(t, v + vec2(0., px.y)).rgb + texture(t, v - vec2(0., px.y)).rgb) * 2.;
  c += texture(t, v + px).rgb + texture(t, v - px).rgb + texture(t, v + vec2(px.x, -px.y)).rgb + texture(t, v + vec2(-px.x, px.y)).rgb; o = vec4(c / 16. * gain, 1.); }`,
    comp: `#version 300 es
precision highp float; in vec2 v; out vec4 o;
uniform sampler2D uC, uB, uS1, uS2, uN; uniform vec4 uP, uV, uF, uT; uniform vec2 uR;
// uP: exposure, bloom, vignette, grain   uV: veil start, veil full, veil dark, veil blur   uF: speed blur, focus x, focus y, fade   uT: tint rgb, amount
vec3 tone(vec3 c) { // keeps sign colours true, only the brightest part rolls off
  float x = min(c.r, min(c.g, c.b)), f = x < .08 ? x - 6.25 * x * x : .04; c -= f; float p = max(c.r, max(c.g, c.b)); if (p < .76) return c;
  float d = .24, n = 1. - d * d / (p + d - .76); c *= n / p; float g = 1. - 1. / (.15 * (p - n) + 1.); return mix(c, vec3(n), g); }
void main() {
  vec2 q = v; vec3 c = texture(uC, q).rgb;
  if (uF.x > .002) { vec2 d = (q - uF.yz) * uF.x; float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))); vec3 a = vec3(0.); for (int i = 0; i < 14; i++) { float k = (float(i) + j) / 14.; a += texture(uC, q - d * k).rgb; } c = a / 14.; }
  float y = 1. - v.y, k = smoothstep(uV.x, uV.y, y); // the lower part of the picture goes soft and dark so the words on it stay readable
  if (k > 0. && uV.w > 0.) { float b = k * uV.w; vec3 s1 = texture(uS1, q).rgb, s2 = texture(uS2, q).rgb; c = b < .5 ? mix(c, s1, b * 2.) : mix(s1, s2, b * 2. - 1.); }
  c += texture(uB, q).rgb * uP.y;
  c *= mix(1., uV.z, k);
  vec2 g = (v - .5) * vec2(.9, 1.); c *= 1. - uP.z * smoothstep(.28, .86, length(g));
  c = mix(c, c * uT.rgb + uT.rgb * .10, uT.a);
  c = tone(max(c * uP.x, 0.)) * uF.w;
  c = mix(c * 12.92, 1.055 * pow(max(c, vec3(.0031308)), vec3(1. / 2.4)) - .055, step(.0031308, c));
  float n = texture(uN, gl_FragCoord.xy / 256. + uR).b + texture(uN, gl_FragCoord.yx / 256. - uR.yx).b - 1.; o = vec4(c + n * uP.w, 1.);
}`
  };
  return { SH, HEAD, FAR };
})();
