/* Theory engine: what to ask, when to ask it again, and how likely a pass is. No DOM in here. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Engine = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const DAY = 86400000;
  const CUTOFF = 3 * 3600000; // a study day ends at 3 in the morning, not at midnight

  /** Day number of a moment, in the phone's own time zone. */
  function dayNum(ms) {
    const d = new Date(ms - CUTOFF);
    return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY);
  }
  /** Day number of a calendar date written YYYY-MM-DD. */
  function dateNum(iso) {
    const [y, m, d] = iso.split('-').map(Number);
    return Math.round(Date.UTC(y, m - 1, d) / DAY);
  }

  /* ---------- one question's record ----------
     s seen, r right, w wrong, k right in a row, t last time   (from the first version of the app)
     f first day, l last day, n interval in days, u due day, c separate days right since the last miss */
  function upgrade(e) {
    if (e.l != null) return e;
    const day = dayNum(e.t || 0);
    const n = e.k >= 2 ? 3 : 1;
    return { ...e, f: day, l: day, n, u: day + n, c: e.k >= 2 ? 1 : 0 };
  }
  const NEXT = (n) => (n <= 1 ? 3 : n <= 2 ? 5 : n <= 3 ? 6 : Math.round(n * 1.9));

  function answer(rec, ok, guessed, now, examDay) {
    const today = dayNum(now);
    const first = !rec;
    const e = rec ? { ...upgrade(rec) } : { s: 0, r: 0, w: 0, k: 0, t: 0, f: today, l: null, n: 0, u: today, c: 0 };
    const freshToday = e.l !== today;
    const strong = ok && !guessed;
    e.s++; e.t = now;
    if (ok) { e.r++; e.k = guessed ? 0 : e.k + 1; } else { e.w++; e.k = 0; }
    if (!ok) { e.c = 0; e.n = 1; e.u = today + 1; }
    else if (freshToday) {
      if (strong) { e.c++; e.n = first ? 3 : NEXT(e.n); }
      else e.n = 1;
      e.u = today + e.n;
    }
    // Keep a last look inside the days that are left, unless the question already sits firmly.
    const last = examDay - 1;
    // Those last looks are spread over the final three days, so the day before the test stays light.
    if (e.u > last && today < last && e.c < 3) e.u = Math.max(today + 1, last - ((e.t >> 3) + e.s) % 3);
    e.l = today;
    return e;
  }

  const level = (e) => (!e ? 0 : e.c >= 2 ? 3 : e.c === 1 ? 2 : 1);

  /* ---------- how likely is a right answer ---------- */
  const PRIOR = { 0: [6, 4], 1: [14, 6], 2: [18, 2], 3: [48, 2], 4: [98.5, 1.5] };
  const bucket = (e) => (!e ? 0 : e.c >= 3 ? 4 : e.c === 2 ? 3 : e.c === 1 ? 2 : 1);
  function chance(e, cal, today) {
    const b = bucket(e);
    const [a, z] = PRIOR[b];
    const [n, ok] = (cal && cal[b]) || [0, 0];
    let p = (a + ok) / (a + z + n);
    if (e && today > e.u) p *= 1 - Math.min(0.2, 0.025 * (today - e.u));
    return p;
  }

  /** Chance of at most `allowed` mistakes when each slot has its own chance of being right. */
  function passChance(ps, allowed) {
    let dist = [1];
    ps.forEach((p) => {
      const next = new Array(Math.min(dist.length + 1, allowed + 2)).fill(0);
      dist.forEach((v, i) => {
        next[i] += v * p;
        const j = Math.min(i + 1, allowed + 1);
        next[j] = (next[j] || 0) + v * (1 - p);
      });
      dist = next;
    });
    return dist.slice(0, allowed + 1).reduce((a, b) => a + b, 0);
  }
  /** The real test draws one question from each group, so each slot is its group's average. */
  function slotChances(questions, recs, cal, today, groups) {
    const sum = {}, n = {};
    questions.forEach((q) => { sum[q.g] = (sum[q.g] || 0) + chance(recs[q.id], cal, today); n[q.g] = (n[q.g] || 0) + 1; });
    return groups.map((g) => (n[g] ? sum[g] / n[g] : 0));
  }

  /* ---------- today's plan ---------- */
  const REVIEW_DAYS = 4; // the last days are for reviewing and mock exams only
  function plan(questions, recs, now, examDay, mocks) {
    const today = dayNum(now);
    const left = examDay - today;
    let unseen = 0, newToday = 0, due = 0, reviewed = 0, seen = 0, locked = 0;
    questions.forEach((q) => {
      const e = recs[q.id];
      if (!e) { unseen++; return; }
      seen++;
      if (level(e) === 3) locked++;
      if (e.f === today) newToday++;
      else if (e.l === today) reviewed++;
      if (e.u <= today && e.l !== today) due++;
    });
    const learnDays = left > REVIEW_DAYS ? left - REVIEW_DAYS : Math.max(1, left - 1);
    const newTarget = left >= 1 ? Math.ceil((unseen + newToday) / learnDays) : 0;
    const newLeft = Math.max(0, Math.min(unseen, newTarget - newToday));
    // Last lap: when no reviews are due, the shakiest questions fill the day.
    const lap = left <= REVIEW_DAYS && left >= 1 ? Math.max(0, Math.min(120, seen) - due - reviewed) : 0;
    // The day before the test has a ceiling: the shakiest 200 matter, the rest is rest.
    if (left === 1) due = Math.max(0, Math.min(due, 200 - reviewed));
    const lastMock = mocks && mocks.length ? dayNum(mocks[mocks.length - 1].d) : null;
    const mockToday = lastMock === today;
    const mockDue = left >= 1 && (left <= REVIEW_DAYS || (seen >= 250 && (lastMock == null || today - lastMock >= 3)));
    return { today, left, unseen, seen, locked, newToday, newTarget, newLeft, due, reviewed, lap, learnDays, mockDue, mockToday,
      total: newTarget + due + reviewed + lap, done: Math.min(newToday, newTarget) + reviewed,
      finished: newLeft === 0 && due === 0 && lap === 0 };
  }

  /* ---------- building sessions ---------- */
  function shuffle(a, rnd) {
    const r = rnd || Math.random;
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
  /** Spread questions about the same rule apart, because mixed practice sticks better. */
  function interleave(ids, keyOf) {
    const out = [], rest = ids.slice();
    while (rest.length) {
      const prev = out.length ? keyOf(out[out.length - 1]) : null;
      let i = rest.findIndex((id) => keyOf(id) !== prev);
      if (i < 0) i = 0;
      out.push(rest.splice(i, 1)[0]);
    }
    return out;
  }
  function dueIds(questions, recs, today) {
    return questions.filter((q) => { const e = recs[q.id]; return e && e.u <= today && e.l !== today; }).map((q) => q.id);
  }
  function weakest(questions, recs, cal, today, size, n, skipToday) {
    return questions.filter((q) => recs[q.id] && !(skipToday && recs[q.id].l === today))
      .map((q) => ({ id: q.id, v: (1 - chance(recs[q.id], cal, today)) / Math.sqrt(size[q.g] || 30) }))
      .sort((a, b) => b.v - a.v).slice(0, n).map((x) => x.id);
  }

  return { DAY, dayNum, dateNum, upgrade, answer, level, chance, bucket, passChance, slotChances, plan, shuffle, interleave, dueIds, weakest, REVIEW_DAYS };
});
