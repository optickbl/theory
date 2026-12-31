/* Theory's sounds. All of them are made on the phone, there are no sound files.
   They follow the ring switch and mix with music that is already playing. */
window.Sound = (() => {
  'use strict';
  let ac = null, out = null, wet = null, noise = null, on = true;
  function open() {
    if (ac) { if (ac.state === 'suspended') ac.resume().catch(() => {}); return ac; }
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return null;
    try { if (navigator.audioSession) navigator.audioSession.type = 'ambient'; } catch (_) {}
    ac = new C(); out = ac.createGain(); out.gain.value = 1.15; const lim = ac.createDynamicsCompressor(); lim.threshold.value = -14; lim.ratio.value = 6; out.connect(lim); lim.connect(ac.destination);
    const n = ac.sampleRate, b = ac.createBuffer(1, n * 2, n), d = b.getChannelData(0); let l = 0; for (let i = 0; i < d.length; i++) { l = l * .985 + (Math.random() * 2 - 1) * .12; d[i] = l; } noise = b; // soft, dark noise
    const ir = ac.createBuffer(2, n * 1.5, n); for (let c = 0; c < 2; c++) { const q = ir.getChannelData(c); for (let i = 0; i < q.length; i++) q[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / q.length, 3.4) * .5; }
    const rev = ac.createConvolver(); rev.buffer = ir; wet = ac.createGain(); wet.gain.value = .22; wet.connect(rev); rev.connect(out); return ac;
  }
  /** one struck note: a pure tone with a short bright edge */
  function bell(f, t, v, len, room) {
    const g = ac.createGain(), o = ac.createOscillator(), e = ac.createOscillator(), h = ac.createGain(); o.frequency.value = f; e.frequency.value = f * 4; h.gain.setValueAtTime(.16, t); h.gain.exponentialRampToValueAtTime(.001, t + .07);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .004); g.gain.exponentialRampToValueAtTime(.0008, t + len); o.connect(g); e.connect(h); h.connect(g); g.connect(out); if (room) g.connect(wet); o.start(t); e.start(t); o.stop(t + len + .02); e.stop(t + .1);
  }
  function air(t, len, v, f0, f1, f2, q) { // wind: filtered noise that opens and closes again
    const s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noise; s.loop = true; b.type = 'bandpass'; b.Q.value = q || .8; b.frequency.setValueAtTime(f0, t); b.frequency.exponentialRampToValueAtTime(f1, t + len * .45); b.frequency.exponentialRampToValueAtTime(f2, t + len);
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(v, t + len * .42); g.gain.exponentialRampToValueAtTime(.0001, t + len); s.connect(b); b.connect(g); g.connect(out); s.start(t, Math.random()); s.stop(t + len + .02);
  }
  function thud(t, f0, f1, len, v) { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + len); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .006); g.gain.exponentialRampToValueAtTime(.0008, t + len); o.connect(g); g.connect(out); o.start(t); o.stop(t + len + .02); }
  /** a soft wooden knock, high enough for the small speaker of a phone */
  function knock(f, t, len, v) { const o = ac.createOscillator(), g = ac.createGain(), l = ac.createBiquadFilter(); o.type = 'triangle'; l.type = 'lowpass'; l.frequency.value = f * 5; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * .8, t + len); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .004); g.gain.exponentialRampToValueAtTime(.0008, t + len); o.connect(l); l.connect(g); g.connect(out); g.connect(wet); o.start(t); o.stop(t + len + .02); }
  const S = {
    tap: (t) => { bell(1180, t, .085, .06); knock(520, t, .035, .06); },
    right: (t) => { bell(587.3, t, .20, .5, 1); bell(880, t + .085, .22, .75, 1); },
    wrong: (t) => { knock(311, t, .17, .30); knock(233, t + .115, .30, .34); thud(t + .115, 120, 58, .30, .30); },
    drive: (t) => { air(t, .92, .52, 260, 980, 320); thud(t, 62, 48, .7, .12); },
    go: (t) => { air(t, 1.55, .62, 180, 1150, 280); thud(t, 60, 96, 1.0, .22); },
    lamps: (t) => { for (let i = 0; i < 15; i++) bell(330 * Math.pow(1.0595, i * 1.0), t + i * .060, .050, .16, 1); },
    lock: (t) => { bell(784, t, .15, .5, 1); bell(1174.7, t + .07, .15, .7, 1); },
    done: (t) => { [392, 493.9, 587.3, 784].forEach((f, i) => bell(f, t + i * .09, .15, 1.1, 1)); },
    pass: (t) => { [261.6, 329.6, 392, 523.3, 659.3, 784].forEach((f, i) => bell(f, t + i * .11, .15, 1.9, 1)); air(t, 2.2, .3, 160, 1100, 400); },
    fail: (t) => { [392, 349.2, 293.7].forEach((f, i) => bell(f, t + i * .16, .15, .9, 1)); },
    light: (t) => { knock(640, t, .045, .16); knock(410, t + .05, .06, .12); air(t, .5, .30, 500, 1800, 800, 1.4); },
    line: (t) => { air(t, 1.1, .30, 500, 1700, 900, 2.2); bell(1568, t + .55, .035, .8, 1); }
  };
  return { open, play: (n, wait) => { if (!on || document.hidden) return; const a = open(); if (!a || !S[n]) return; try { S[n](a.currentTime + .01 + (wait || 0) / 1000); } catch (_) {} }, set: (v) => { on = v; }, get on() { return on; } };
})();
