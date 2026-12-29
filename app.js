/* Theory: trainer for the Greek driving theory test, category B. Plain JavaScript, no build step.
   engine.js decides what to ask and when. data/learn.json holds the reasons behind every answer. */
(() => {
  'use strict';
  const E = window.Engine;
  const VER = '11';
  const DEFAULT_TEST = '2027-01-15';

  /* ---------- storage ---------- */
  const store = {
    get(k, d) { try { const v = localStorage.getItem('theory.' + k); return v == null ? d : JSON.parse(v); } catch (_) { return d; } },
    set(k, v) { try { localStorage.setItem('theory.' + k, JSON.stringify(v)); return true; } catch (_) { return false; } },
    del(k) { try { localStorage.removeItem('theory.' + k); } catch (_) {} }
  };
  const KEYS = ['stats', 'cal', 'pace', 'begin', 'days', 'mocks', 'lastResult', 'exam', 'session', 'last', 'look', 'nums', 'odd', 'lang', 'theme', 'test', 'passed'];

  /* ---------- helpers ---------- */
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => [...(r || document).querySelectorAll(s)];
  const view = $('#view'), tabs = $('#tabs'), sheet = $('#sheet'), toastEl = $('#toast');
  const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  const count = (n, one, many) => `${n} ${n === 1 ? one : many || one + 's'}`;
  const mmss = (s) => { s = Math.max(0, Math.round(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  const plain = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ς/g, 'σ');
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  function toast(m) { toastEl.textContent = m; toastEl.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => toastEl.classList.remove('show'), 1900); }

  /* A light tap under the finger: Android's vibrate, or the switch trick on iPhone. */
  function tap(times) {
    const one = () => {
      try {
        if (navigator.vibrate) { navigator.vibrate(12); return; }
        if (!matchMedia('(pointer: coarse)').matches) return;
        const l = document.createElement('label'), i = document.createElement('input');
        l.setAttribute('aria-hidden', 'true'); l.style.display = 'none'; i.type = 'checkbox'; i.setAttribute('switch', '');
        l.appendChild(i); document.head.appendChild(l); l.click(); l.remove();
      } catch (_) {}
    };
    for (let k = 0; k < (times || 1); k++) setTimeout(one, k * 110);
  }

  /* ---------- drawings ---------- */
  const ic = (d) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
  const I = {
    today: ic('<path d="M8.6 3 4 21M15.4 3 20 21M12 4v2.6M12 10.4v3M12 17.4V21"/>'),
    learn: ic('<path d="M12 3.6 21.4 20H2.6z"/><path d="M12 9.6v4.6M12 17v.05"/>'),
    exam: ic('<rect x="4.5" y="4.5" width="15" height="16.5" rx="2.6"/><path d="M9 3h6v3.4H9zM8.6 13.6l2.5 2.5 4.6-5"/>'),
    look: ic('<circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 5 5"/>'),
    gear: ic('<path d="M4 7h9M18.5 7H20M4 17h1.5M11 17h9"/><circle cx="15.8" cy="7" r="2.6"/><circle cx="8.2" cy="17" r="2.6"/>'),
    x: ic('<path d="M6 6l12 12M18 6 6 18"/>'),
    back: ic('<path d="M14.5 5 8 12l6.5 7"/>'),
    next: ic('<path d="m9.5 5 6.5 7-6.5 7"/>'),
    down: ic('<path d="m6 9.5 6 6 6-6"/>'),
    clock: ic('<circle cx="12" cy="12" r="8.6"/><path d="M12 7.4V12l3 2"/>'),
    grid: ic('<rect x="4" y="4" width="6.4" height="6.4" rx="1.6"/><rect x="13.6" y="4" width="6.4" height="6.4" rx="1.6"/><rect x="4" y="13.6" width="6.4" height="6.4" rx="1.6"/><rect x="13.6" y="13.6" width="6.4" height="6.4" rx="1.6"/>'),
    out: ic('<path d="M8 8l8 8M16 8l-8 8"/>')
  };
  const sign = (b) => `<svg class="sg" viewBox="0 0 48 48" aria-hidden="true">${b}</svg>`;
  const SG = {
    ring: (t) => sign(`<circle cx="24" cy="24" r="19.6" fill="#fff" stroke="#D00A2D" stroke-width="6.6"/><text x="24" y="31" text-anchor="middle" font-size="20" font-weight="780" fill="#14202B" letter-spacing="-.6">${t}</text>`),
    no: sign('<circle cx="24" cy="24" r="19.6" fill="#fff" stroke="#D00A2D" stroke-width="6.6"/><path d="M11 11l26 26" stroke="#D00A2D" stroke-width="6"/>'),
    warn: sign('<path d="M24 5.5 44.2 41H3.8z" fill="#F6D100" stroke="#D00A2D" stroke-width="5.4" stroke-linejoin="round"/><path d="M24 18v10.5M24 34.2v.1" stroke="#14202B" stroke-width="4.4" stroke-linecap="round"/>'),
    ahead: sign('<circle cx="24" cy="24" r="22.6" fill="#0068AA"/><path d="M24 37V13M14.5 21.5 24 12l9.5 9.5" fill="none" stroke="#fff" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"/>'),
    pair: sign('<circle cx="17" cy="19" r="13.4" fill="#fff" stroke="#D00A2D" stroke-width="5"/><circle cx="32" cy="30" r="15" fill="#0068AA" stroke="var(--surface)" stroke-width="2.4"/><path d="M32 37.6V23.4M26.6 28.4l5.4-5.2 5.4 5.2" fill="none" stroke="#fff" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/>'),
    info: sign('<rect x="2" y="2" width="44" height="44" rx="9" fill="#0068AA"/><path d="M24 21.5V35M24 13.6v.1" stroke="#fff" stroke-width="5.4" stroke-linecap="round"/>'),
    good: sign('<circle cx="24" cy="24" r="22.6" fill="#0C9A63"/><path d="m14.4 24.8 6.6 6.8 13-14.6" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>'),
    test: sign('<rect x="2" y="6" width="44" height="36" rx="7" fill="#007A4D"/><rect x="5.6" y="9.6" width="36.8" height="28.8" rx="4" fill="none" stroke="#fff" stroke-width="2.2"/><text x="24" y="30.6" text-anchor="middle" font-size="18" font-weight="760" fill="#fff" letter-spacing="-.4">30</text>'),
    square: (d) => sign(`<rect x="2" y="2" width="44" height="44" rx="9" fill="#0068AA"/><g fill="none" stroke="#fff" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round">${d}</g>`)
  };
  /* Pictograms for lessons that have no picture of their own. */
  const GLYPH = {
    car: '<path d="M9 29v-5.4l3.4-7.4a3 3 0 0 1 2.7-1.7h17.8a3 3 0 0 1 2.7 1.7l3.4 7.4V29a2 2 0 0 1-2 2H11a2 2 0 0 1-2-2z"/><path d="M10 23.4h28M14 31v3.4M34 31v3.4"/>',
    clock: '<circle cx="24" cy="24" r="13"/><path d="M24 16.4V24l5 3.4"/>',
    person: '<circle cx="24" cy="15.6" r="5"/><path d="M13.6 36.4c0-7 4.4-11 10.4-11s10.4 4 10.4 11"/>',
    drop: '<path d="M24 11c5.4 6.4 8.6 10.6 8.6 15.2a8.6 8.6 0 0 1-17.2 0C15.4 21.6 18.6 17.4 24 11z"/>',
    tyre: '<circle cx="24" cy="24" r="13.4"/><circle cx="24" cy="24" r="4.6"/><path d="M24 10.6v8.8M24 28.6v8.8M10.6 24h8.8M28.6 24h8.8"/>',
    bolt: '<path d="M26.4 10 15.6 26h7.6l-1.6 12L32.4 22h-7.6z"/>',
    tool: '<path d="M33.4 14.4a7 7 0 0 0-9.2 8.8L13 34.4l3.6 3.6 11.2-11.2a7 7 0 0 0 8.8-9.2l-4.4 4.4-3.4-.6-.6-3.4z"/>',
    cross: '<path d="M24 12v24M12 24h24" stroke-width="7"/>',
    pump: '<path d="M13 37V14.6A2.6 2.6 0 0 1 15.6 12h10a2.6 2.6 0 0 1 2.6 2.6V37M11 37h19.4M17 18h7.2M28.2 23h2.6a2.4 2.4 0 0 1 2.4 2.4V31a2.4 2.4 0 0 0 4.8 0V19.6L33 15"/>',
    box: '<path d="M11.6 18 24 11.6 36.4 18v12.6L24 37l-12.4-6.4zM11.6 18 24 24.4 36.4 18M24 24.4V37"/>',
    tri: '<path d="M24 12 37 35H11z"/><path d="M24 20.6v6M24 30.8v.1"/>',
    card: '<rect x="9.6" y="14" width="28.8" height="20" rx="3"/><path d="M15 21h5v6h-5zM25.6 21.4h7.6M25.6 26.6h7.6"/>',
    arrows: '<path d="M18 36V13M12.4 18.4 18 12.8l5.6 5.6M31 12v23M25.4 29.6 31 35.2l5.6-5.6"/>'
  };
  const LESSON_GLYPH = { reaction: 'clock', stopping: 'car', 'overtake-gap': 'arrows', skids: 'drop', 'motorway-trouble': 'tri', belts: 'person', tired: 'person', medicines: 'cross', alcohol: 'drop', controls: 'car', licence: 'card', breakdown: 'tri', emergency: 'cross', 'accident-scene': 'cross', 'accident-duty': 'card', tyres: 'tyre', wheels: 'tyre', cooling: 'drop', electrics: 'bolt', 'oil-smoke': 'drop', 'car-checks': 'tool', loads: 'box', 'eco-driving': 'pump', 'eco-habits': 'pump', 'eco-car': 'pump' };
  const CAR = '<svg viewBox="30 154 450 184" aria-hidden="true"><path d="M37 288l3-62q1-9 12-10l96-7 42-44q8-7 19-7h99q10 0 17 7l48 47 88 13q16 3 16 14v44q0 5-6 5z" fill="#F4F1E8"/><path d="M165 212l33-35q4-4 10-4h45v39zM265 173h40q7 0 12 5l33 34h-85z" fill="#1B2128"/><path d="M42 251h432" stroke="#CFCABC" stroke-width="3"/><path d="M259 216v67" stroke="#CFCABC" stroke-width="2.4"/><rect x="215" y="224" width="23" height="5.4" rx="2.7" fill="#B5AE9E"/><rect x="283" y="224" width="23" height="5.4" rx="2.7" fill="#B5AE9E"/><path d="M356 206h14v12h-9z" fill="#1B2128"/><path d="M38 223l20-1v19l-21 .6z" fill="#FF4B3E"/><path d="M456 234l21 1-1 12-21-2z" fill="#FFC933"/><rect x="33" y="271" width="29" height="12" rx="5" fill="#2A313A"/><rect x="450" y="271" width="28" height="12" rx="5" fill="#2A313A"/><g><circle cx="143" cy="290" r="44" fill="#1A1F26"/><circle cx="143" cy="290" r="25" fill="#97A0AB"/><circle cx="143" cy="290" r="9" fill="#1A1F26"/></g><g><circle cx="372" cy="290" r="44" fill="#1A1F26"/><circle cx="372" cy="290" r="25" fill="#97A0AB"/><circle cx="372" cy="290" r="9" fill="#1A1F26"/></g></svg>';
  const HOOK = '<svg viewBox="0 0 48 44" aria-hidden="true"><path d="M24 4.4 44.4 40H3.6z" fill="#F6D100" stroke="#D00A2D" stroke-width="5.2" stroke-linejoin="round"/><path d="M24 17v10.4M24 33v.1" stroke="#14202B" stroke-width="4.4" stroke-linecap="round"/></svg>';
  const TICK = '<svg viewBox="0 0 28 28" aria-hidden="true"><circle cx="14" cy="14" r="14" fill="var(--green-mark)"/><path d="m8.2 14.5 3.9 4 7.6-8.6" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const CROSS = '<svg viewBox="0 0 28 28" aria-hidden="true"><circle cx="14" cy="14" r="11.9" fill="#fff" stroke="#D00A2D" stroke-width="4.2"/><path d="m6.4 6.4 15.2 15.2" stroke="#D00A2D" stroke-width="4"/></svg>';

  /* ---------- data and progress ---------- */
  let bank, learn, Q = [], R = {}, cal = {}, pace = null;
  const byId = new Map(), lessonIds = {}, size = {}, chapterOf = {};
  let lang = store.get('lang', 'en');
  const LETTERS = { en: 'ABCD', el: 'ΑΒΓΔ' };
  const testISO = () => store.get('test', DEFAULT_TEST);
  const examDay = () => E.dateNum(testISO());
  const today = () => E.dayNum(Date.now());
  const plan = () => E.plan(Q, R, Date.now(), examDay(), store.get('mocks', []));
  const why = (id) => learn.ex[id];
  const lessonOf = (id) => learn.ex[id].k;
  const lessonName = (k) => learn.lessons[k].t;
  const LEVEL = ['Not seen yet', 'Still learning', 'Nearly there', 'Locked in'];
  const dateOf = (iso) => {
    const d = new Date(iso + 'T12:00:00');
    return { wd: d.toLocaleDateString('en-GB', { weekday: 'long' }), dm: `${d.getDate()} ${d.toLocaleDateString('en-GB', { month: 'long' })}` };
  };

  function hydrate() {
    Q = bank.questions.filter((q) => bank.exam.groups.includes(q.g));
    bank.questions.forEach((q) => byId.set(q.id, q));
    Q.forEach((q) => { size[q.g] = (size[q.g] || 0) + 1; (lessonIds[lessonOf(q.id)] = lessonIds[lessonOf(q.id)] || []).push(q.id); });
    learn.chapters.forEach((c, i) => c.k.forEach((k) => { chapterOf[k] = i; lessonIds[k] = lessonIds[k] || []; }));
    readProgress();
  }
  function readProgress() {
    const raw = store.get('stats', {}); R = {};
    Object.keys(raw).forEach((id) => { if (byId.has(+id) && raw[id] && raw[id].s) R[id] = E.upgrade(raw[id]); });
    cal = store.get('cal', {});
    pace = store.get('pace', null) || { n: [300, 10], r: [140, 10] };
    lang = store.get('lang', 'en');
    const b = store.get('begin', null), t = today();
    if (b == null || b > t) store.set('begin', t);
  }
  const saveR = () => { if (!store.set('stats', R)) toast('This phone is out of storage. Progress was not saved.'); };
  function markDay() { const d = store.get('days', {}); d[today()] = (d[today()] || 0) + 1; store.set('days', d); }

  /** Write one answer into the records. Only the first answer of a day says how well something is remembered. */
  function record(id, ok) {
    const prev = R[id] || null, now = Date.now();
    if (!prev || prev.l !== today()) {
      const b = E.bucket(prev), c = cal[b] = cal[b] || [0, 0];
      c[0]++; if (ok) c[1]++;
      store.set('cal', cal);
    }
    R[id] = E.answer(prev, ok, false, now, examDay());
    saveR(); markDay();
    return prev;
  }
  function addPace(kind, secs) {
    if (secs < 2) return;
    const p = pace[kind]; p[0] += Math.min(secs, 90); p[1]++;
    if (p[1] > 160) { p[0] /= 2; p[1] /= 2; }
    store.set('pace', pace);
  }
  const avg = (k) => pace[k][0] / pace[k][1];
  function minutes(fresh, old) {
    const m = (fresh * avg('n') + old * avg('r')) / 60;
    return m < 1.5 ? 'about a minute' : m < 12 ? `about ${Math.round(m)} minutes` : `about ${Math.round(m / 5) * 5} minutes`;
  }
  function tally(ids) {
    const n = [0, 0, 0, 0]; ids.forEach((id) => n[E.level(R[id])]++);
    return { n, total: ids.length, seen: ids.length - n[0], locked: n[3] };
  }
  const meter = (t) => `<div class="meter" aria-hidden="true">${[3, 2, 1].map((l) => t.n[l] ? `<i class="l${l}" style="width:${t.n[l] / t.total * 100}%"></i>` : '').join('')}</div>`;
  function forecast() {
    const ps = E.slotChances(Q, R, cal, today(), bank.exam.groups);
    return { ps, score: ps.reduce((a, b) => a + b, 0), pass: E.passChance(ps, bank.exam.maxMistakes), ready: Object.keys(R).length >= 30 };
  }
  const isMistake = (id) => R[id] && R[id].w > 0 && R[id].c < 2 && R[id].k < 2;

  /* ---------- what comes next ---------- */
  function dueList(p) {
    const t = p.today, weight = (id) => (1 - E.chance(R[id], cal, t)) / Math.sqrt(size[byId.get(id).g]);
    const ids = E.dueIds(Q, R, t).sort((a, b) => weight(b) - weight(a));
    return p.left === 1 ? ids.slice(0, p.due) : ids;
  }
  function nextLesson() {
    const prog = {}, first = {};
    learn.chapters.forEach((c) => c.k.forEach((k) => {
      const ids = lessonIds[k], open = ids.filter((id) => !R[id]), g = prog[c.tr] = prog[c.tr] || [0, 0];
      g[0] += ids.length - open.length; g[1] += ids.length;
      if (open.length && !first[c.tr]) first[c.tr] = { key: k, open };
    }));
    const tr = Object.keys(first).sort((a, b) => prog[a][0] / prog[a][1] - prog[b][0] / prog[b][1])[0];
    return tr ? { key: first[tr].key, ids: chunk(first[tr].open) } : null;
  }
  const chunk = (ids) => (ids.length <= 13 ? ids : ids.slice(0, 10));
  function nextBlock(ahead) {
    const p = plan(), last = store.get('last', {}), due = dueList(p);
    const lesson = p.unseen && (p.newLeft > 0 || ahead) ? nextLesson() : null;
    const justReviewed = last.d === p.today && last.k === 'review';
    if (due.length && !(justReviewed && lesson)) return { kind: 'review', title: 'Review', ids: E.interleave(due.slice(0, 15), lessonOf) };
    if (lesson) return { kind: 'lesson', title: lessonName(lesson.key), key: lesson.key, ids: lesson.ids };
    if (p.lap || ahead) return shaky(15);
    return null;
  }
  function shaky(n) {
    const ids = E.weakest(Q, R, cal, today(), size, n, true);
    const more = ids.length < 5 ? E.weakest(Q, R, cal, today(), size, n, false) : ids;
    return more.length ? { kind: 'weak', title: 'Your shakiest questions', ids: E.interleave(more, lessonOf) } : null;
  }
  const blockLine = (b) => (b.kind === 'lesson' ? `${b.title}, ${count(b.ids.length, 'question')}` : `${b.title}, ${count(b.ids.length, 'question')}`);

  /* ---------- pages ---------- */
  const TABS = [['', 'Today', I.today], ['learn', 'Learn', I.learn], ['exam', 'Exam', I.exam], ['look', 'Look up', I.look]];
  let stack = [], scrolls = {}, timer = null, path = null;
  const go = (h, replace) => { if (replace) { history.replaceState(null, '', '#/' + h); route(); } else if (location.hash === '#/' + h) route(); else location.hash = '#/' + h; };

  function mount(html, o) {
    const opt = o || {};
    document.body.classList.remove('boot');
    document.body.classList.toggle('focus', !!opt.focus);
    document.body.classList.toggle('hero', !!opt.hero);
    view.innerHTML = html;
    tabs.innerHTML = TABS.map(([h, name, icon]) => `<a href="#/${h}"${opt.tab === h ? ' aria-current="page"' : ''}>${icon}<span>${name}</span></a>`).join('');
    if (!opt.keep) window.scrollTo(0, opt.y || 0);
  }
  function route() {
    clearInterval(timer); closeSheet(true); closeZoom();
    if (!bank) return;
    const h = location.hash.replace(/^#\/?/, '');
    let y = 0;
    if (path !== null && path !== h) {
      scrolls[path] = lastY;
      if (stack.length > 1 && stack[stack.length - 2] === h) { stack.pop(); y = scrolls[h] || 0; } else stack.push(h);
    } else if (path === null) stack = [h];
    path = h;
    const [a, b] = h.split('/');
    if (a === 'learn' && b && learn.lessons[b]) return renderLesson(b);
    if (a === 'learn') return renderLearn(y);
    if (a === 'exam' && b === 'run') return renderExam();
    if (a === 'exam' && b === 'result') return renderResult();
    if (a === 'exam') return renderExamHome(y);
    if (a === 'look') return renderLook(b, y);
    if (a === 'go') return renderSession();
    if (a === 'drill') return renderDrill(b);
    if (a === 'hooks') return renderHooks();
    return renderToday(y);
  }
  let lastY = 0;
  addEventListener('scroll', () => { lastY = window.scrollY; }, { passive: true });
  function goBack(fallback) { if (stack.length > 1) history.back(); else go(fallback || '', true); }

  /* ---------- today ---------- */
  function renderToday(y) {
    const p = plan(), d = dateOf(testISO()), begin = store.get('begin', p.today), days = store.get('days', {});
    const span = Math.max(1, examDay() - begin), slots = Math.min(span, 44);
    const part = p.total ? clamp(p.done / p.total, 0, 1) : (p.left > 0 ? 1 : 0);
    const at = clamp((p.today - begin + part) / span, 0, 1);
    const cell = clamp(Math.floor((p.today - begin) / span * slots), 0, slots);
    const dashes = Array.from({ length: slots }, (_, i) => {
      if (span <= 44) {
        const day = begin + i;
        if (day === p.today) return `<i class="today" style="--p:${Math.round(part * 100)}%"></i>`;
        return `<i class="${days[day] ? 'done' : ''}"></i>`;
      }
      return `<i class="${i < cell ? 'done' : ''}"></i>`;
    }).join('') + '<i class="end"></i>';
    const passed = store.get('passed', false);
    const big = passed ? '' : p.left > 1 ? [p.left, 'days'] : p.left === 1 ? [1, 'day'] : null;
    const line = passed ? 'Passed' : p.left > 1 ? `${d.wd} ${d.dm}` : p.left === 1 ? `Tomorrow, ${d.wd} ${d.dm}` : p.left === 0 ? `Today, ${d.wd} ${d.dm}` : `It was on ${d.wd} ${d.dm}`;

    mount(`
      <section class="scene">
        <header class="head"><h1>Today</h1><button class="round" data-do="settings" aria-label="Settings">${I.gear}</button></header>
        <div class="gantry">
          <div class="left"><b>Theory test</b><span>${esc(line)}</span></div>
          ${big ? `<div class="count"><b>${big[0]}</b><span>${big[1]}</span></div>` : ''}
        </div>
        <div class="drive"><div class="posts"><i></i><i></i></div><div class="road" aria-hidden="true">${dashes}</div><div class="car" style="--at:${at.toFixed(4)}">${CAR}</div></div>
      </section>
      ${passed ? cardPassed() : p.left < 0 ? cardAfter() : p.left === 0 ? cardTestDay() : cardPlan(p)}
      ${p.left >= 0 && !passed ? cardGauge() : ''}
      <h2 class="h2">More practice</h2>
      <div class="rows">${practiceRows(p)}</div>
    `, { tab: '', hero: true, y });
  }

  function cardPlan(p) {
    const b = nextBlock(), running = store.get('session', null);
    if (running && !running.over) {
      const left = running.ids.length - running.i;
      return `<section class="card plan"><h2>${esc(running.title)}</h2><p class="sub">You stopped with ${count(left, 'question')} to go.</p>
        <div class="meter"><i class="go" style="width:${running.i / running.ids.length * 100}%"></i></div>
        <button class="btn" data-do="resume">Carry on</button><p class="small" style="text-align:center;margin-top:6px"><button class="link" data-do="drop">Drop it and follow the plan</button></p></section>${mockRow(p)}`;
    }
    if (!b) {
      const t = p.today + 1, left = p.left - 1, dueT = Q.filter((q) => R[q.id] && R[q.id].u <= t).length;
      const learnDays = left > E.REVIEW_DAYS ? left - E.REVIEW_DAYS : Math.max(1, left - 1);
      const newT = p.unseen ? Math.ceil(p.unseen / learnDays) : 0;
      const what = [newT ? `${newT} new` : '', dueT ? `${left === 1 ? Math.min(200, dueT) : dueT} to review` : ''].filter(Boolean).join(' and ');
      return `<section class="card plan"><h2>Done for today</h2>
        <p class="sub">${left < 1 ? 'Everything is ready. Sleep well, you know this.' : what ? `Sleep is part of the plan, it's when this settles. Tomorrow: ${what}.` : 'Sleep is part of the plan, it\'s when this settles.'}</p>
        <div class="meter"><i class="l3" style="width:100%"></i></div>
        <button class="btn quiet" data-do="ahead">Do a bit more</button></section>${mockRow(p)}`;
    }
    const head = [p.newLeft ? `${p.newLeft} new${p.due ? '' : ' questions'}` : '', p.due ? `${p.due}${p.newLeft ? '' : ' questions'} to review` : '', !p.newLeft && !p.due ? `${p.lap} shaky ones to fix` : ''].filter(Boolean).join(', ');
    return `<section class="card plan">
      <div class="split"><h2>${p.done ? 'Left today' : 'Today\'s plan'}</h2><span class="sub num">${p.done ? `${p.done} of ${p.total} done` : ''}</span></div>
      <p class="sub">${esc(head.charAt(0).toUpperCase() + head.slice(1))}, ${minutes(p.newLeft, p.due + p.lap)}.</p>
      <div class="meter"><i class="go" style="width:${clamp(p.done / p.total, 0, 1) * 100}%"></i></div>
      <button class="btn" data-do="start">${p.done ? 'Continue' : 'Start'}</button>
      <p class="small sub">Next: ${esc(blockLine(b))}</p>
    </section>${mockRow(p)}`;
  }
  const mockRow = (p) => (p.mockDue && !p.mockToday && !store.get('exam', null) ? `<div class="rows" style="margin-top:10px"><a class="row" href="#/exam">${SG.test}<span class="t"><b>Take a mock exam today</b><span>30 questions, up to 35 minutes</span></span>${I.next}</a></div>` : '');
  function cardGauge() {
    const f = forecast();
    if (!f.ready) return `<a class="card gauge" href="#/exam"><b>If the test were today</b><p class="sub" style="margin-top:4px">Answer ${count(30 - Object.keys(R).length, 'more question')} and your likely score shows up here.</p></a>`;
    const s = Math.floor(f.score + 0.25);
    return `<a class="card gauge" href="#/exam"><div class="split"><b>If the test were today</b><b class="num">${s} of 30</b></div>
      <div class="track"><div class="fill${s >= 29 ? ' pass' : ''}" style="width:${f.score / 30 * 100}%"></div><div class="goal" style="left:${29 / 30 * 100}%"><span>29 to pass</span></div></div></a>`;
  }
  const cardTestDay = () => `<section class="card plan"><h2>It's test day</h2><p class="sub">A short warm-up, then stop. You've done the work.</p><div style="height:16px"></div>
      <button class="btn" data-do="warmup">Warm up, 15 questions</button><button class="btn quiet" style="margin-top:10px" data-go="hooks">Read my memory lines</button></section>`;
  const cardAfter = () => `<section class="card plan"><h2>How did it go?</h2><p class="sub">If you have a new date, the plan starts again from what you already know.</p><div style="height:16px"></div>
      <button class="btn green" data-do="passed">I passed</button><button class="btn quiet" style="margin-top:10px" data-do="settings">Set a new date</button></section>`;
  const cardPassed = () => '<section class="card plan"><h2>You passed the theory test</h2><p class="sub">Everything stays here if you want to look something up before the driving test.</p></section>';

  function practiceRows(p) {
    const wrong = Q.filter((q) => isMistake(q.id)).length, any = p.seen > 0;
    const row = (act, icon, t, s) => `<button class="row" data-do="${act}">${icon}<span class="t"><b>${t}</b><span>${s}</span></span>${I.next}</button>`;
    return [
      p.left >= 0 && p.left <= 3 && any ? `<a class="row" href="#/hooks">${SG.warn}<span class="t"><b>Memory lines</b><span>One line for each question you find hardest</span></span>${I.next}</a>` : '',
      row('mistakes', SG.no, 'Your mistakes', wrong ? `${count(wrong, 'question')} to fix` : 'Nothing to fix right now'),
      row('lookalikes', SG.pair, 'Look-alike signs', 'Tell apart the ones people mix up'),
      row('numbers', SG.ring('50'), 'Numbers to know', 'Limits, distances and times'),
      row('quick', SG.ahead, 'Quick ten', any ? 'Your ten shakiest questions' : 'Ten questions from all over the test')
    ].join('');
  }

  /* ---------- learn ---------- */
  const TRACK = { a: 'Signs', b: 'Rules of the road', c: 'You and the car' };
  function lessonPic(k) {
    const im = learn.lessons[k].i[0];
    return im ? `<span class="pic"><img src="${pic(im)}" alt="" loading="lazy"></span>` : SG.square(GLYPH[LESSON_GLYPH[k] || 'car']);
  }
  function renderLearn(y) {
    const open = store.get('open', null), all = tally(Q.map((q) => q.id));
    let html = `<header class="head"><h1>Learn</h1></header>
      <section class="card gauge" style="margin-top:0"><div class="split"><b>${all.locked} locked in</b><span class="sub num">${all.seen} of ${all.total} seen</span></div><div style="height:14px"></div>${meter(all)}
      <p class="small sub" style="margin-top:12px">Locked in means right on two different days.</p></section>`;
    let tr = '';
    learn.chapters.forEach((c, i) => {
      if (c.tr !== tr) { tr = c.tr; html += `<h2 class="h2">${TRACK[tr]}</h2>`; }
      const t = tally(c.k.flatMap((k) => lessonIds[k]));
      const isOpen = open === i;
      html += `<section class="chap${isOpen ? ' open' : ''}" data-ch="${i}"><button data-do="chapter" aria-expanded="${isOpen}"><span class="t"><b>${esc(c.t)}</b><span class="sub">${t.locked === t.total ? 'All locked in' : t.seen ? `${t.seen} of ${t.total} seen` : count(t.total, 'question')}</span>${meter(t)}</span>${I.down}</button>${isOpen ? lessonRows(c) : ''}</section>`;
    });
    mount(html, { tab: 'learn', y });
  }
  const lessonRows = (c) => `<div class="in">${c.k.map((k) => {
    const t = tally(lessonIds[k]);
    return `<a class="row" href="#/learn/${k}">${lessonPic(k)}<span class="t"><b>${esc(lessonName(k))}</b><span>${t.locked === t.total ? 'Locked in' : t.seen === t.total ? 'All seen' : t.seen ? `${t.seen} of ${t.total} seen` : count(t.total, 'question')}</span></span>${t.locked === t.total ? TICK.replace('<svg', '<svg width="24" height="24"') : I.next}</a>`;
  }).join('')}</div>`;

  const isPhoto = (n) => (learn.pics[n] || [])[2] === 1;
  const lessonBody = (k) => {
    const l = learn.lessons[k], wide = l.i.some(isPhoto);
    return `${l.i.length ? `<div class="pics${wide ? ' wide' : ''}">${l.i.map((n) => `<button class="pic${isPhoto(n) ? '' : ' fit'}" data-do="zoom" data-src="${pic(n)}" aria-label="Enlarge picture"><img src="${pic(n)}" alt=""></button>`).join('')}</div>` : ''}
      <ul class="points">${l.p.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
      <div class="hook">${HOOK}<span>${esc(l.h)}</span></div>`;
  };
  function lessonBlock(k) {
    const ids = lessonIds[k], open = ids.filter((id) => !R[id]);
    if (open.length) return { kind: 'lesson', key: k, title: lessonName(k), ids: chunk(open) };
    const t = today(), v = (id) => 1 - E.chance(R[id], cal, t);
    return { kind: 'again', key: k, title: lessonName(k), ids: E.shuffle(ids.slice().sort((a, b) => v(b) - v(a)).slice(0, 15)) };
  }
  function renderLesson(k) {
    const ids = lessonIds[k], t = tally(ids), b = lessonBlock(k);
    mount(`
      <div class="bar"><button class="round" data-do="back" data-to="learn" aria-label="Back">${I.back}</button><span style="flex:1"></span><span class="sub small num">${t.seen ? `${t.seen} of ${t.total} seen` : count(t.total, 'question')}</span></div>
      <header class="head" style="margin:6px 0 0"><h1>${esc(lessonName(k))}</h1></header>
      ${lessonBody(k)}
      <h2 class="h2">In this lesson</h2>
      <div class="rows">${ids.map((id) => qRow(byId.get(id))).join('')}</div>
      <div class="foot"><div><button class="btn" data-do="lesson" data-k="${k}">${b.kind === 'lesson' ? `${t.seen ? 'Continue with' : 'Practise'} ${count(b.ids.length, 'question')}` : 'Practise again'}</button></div></div>
    `, { tab: 'learn', focus: true });
  }
  const GENERIC = /^(what (does|do) (this|these|the) .{0,40}(sign|signs|mean|show|indicate)|what is the meaning|τι (σημαίνει|δηλώνει|δείχνει|σημαίνουν))/i;
  /** One question in a list. The answer shows too, except for questions that are still ahead. */
  function qRow(q, open) {
    const lv = E.level(R[q.id]), ans = open || lv ? q[lang].a[q.c] : '', only = ans && GENERIC.test(q[lang].q) && q.img;
    return `<button class="row${q.img ? '' : ' bare'}" data-do="open" data-id="${q.id}">${q.img ? `<span class="pic"><img src="${pic(q.img)}" alt="" loading="lazy"></span>` : ''}<span class="t"><span class="q">${esc(only ? ans : q[lang].q)}</span>${ans && !only ? `<span>${esc(ans)}</span>` : ''}</span>${lv ? `<i class="lv l${lv}" title="${LEVEL[lv]}"></i>` : ''}</button>`;
  }

  /* ---------- pictures ---------- */
  const pic = (n) => `img/${n.replace(/\.jpg$/, '')}.webp`;
  function figure(q) {
    if (!q.img) return '';
    const n = q.img.slice(0, -4), d = learn.pics[n] || [4, 3, 1];
    return `<button class="fig ${d[2] ? (d[1] > d[0] ? 'photo tall' : 'photo') : 'sign'}" data-do="zoom" data-src="${pic(n)}" aria-label="Enlarge picture"><img src="${pic(n)}" width="${d[0]}" height="${d[1]}" alt="Picture for this question" decoding="async"></button>`;
  }
  const preload = (id) => { const q = byId.get(id); if (q && q.img) { const im = new Image(); im.src = pic(q.img); } };

  /* ---------- a question and its reasons ---------- */
  const FIXED = /^(yes|no|ναι|οχι|όχι|νο)\.?$/i;
  const LABEL = /^\W*((traffic sign|vehicles?|drawing|course|sign)\b.{0,16}|both vehicles|all three vehicles|either course|none\b.*|\(?[A-ZΑ-Ω\d]\)?|\d( and \d|(-\d)+))\W*$/i;
  const keepOrder = (q) => q.en.a.some((a) => FIXED.test(a.trim())) || q.en.a.every((a) => LABEL.test(a.trim()));
  function orderFor(q) {
    const o = q.en.a.map((_, i) => i);
    return R[q.id] && !keepOrder(q) ? E.shuffle(o) : o;
  }
  const langSwitch = () => `<div class="lang" role="group" aria-label="Question language"><button data-do="lang" data-l="en" aria-pressed="${lang === 'en'}">EN</button><button data-do="lang" data-l="el" aria-pressed="${lang === 'el'}">ΕΛ</button></div>`;

  /** how: ask (tap to answer), told (answered), exam (tap to mark), read (everything open) */
  function options(q, order, how, chosen) {
    const e = why(q.id), L = q[lang].a;
    return `<div class="opts">${order.map((i, pos) => {
      const k = `<span class="k">${LETTERS[lang][pos]}</span>`, text = `<b>${esc(L[i])}</b>`;
      if (how === 'ask') return `<button class="opt" data-do="answer" data-i="${i}">${k}<span class="tx">${text}</span></button>`;
      if (how === 'exam') return `<button class="opt${chosen === i ? ' sel' : ''}" data-do="mark" data-i="${i}" aria-pressed="${chosen === i}">${k}<span class="tx">${text}</span></button>`;
      if (i === q.c) return `<div class="opt right"><span class="k">${TICK}</span><span class="tx">${text}<span class="why${how === 'told' ? ' reveal' : ''}">${esc(e.w)}</span></span></div>`;
      if (i === chosen) return `<div class="opt wrong${how === 'told' ? ' shake' : ''}"><span class="k">${CROSS}</span><span class="tx">${text}<span class="why${how === 'told' ? ' reveal' : ''}">${esc(e.x[i])}</span></span></div>`;
      if (how === 'read') return `<div class="opt other">${k}<span class="tx">${text}<span class="why">${esc(e.x[i])}</span></span></div>`;
      return `<button class="opt other" data-do="whynot" data-t="${esc(e.x[i])}">${k}<span class="tx">${text}</span><span class="wn">Why not?</span></button>`;
    }).join('')}</div>`;
  }
  function extras(q, quiet) {
    const e = why(q.id);
    return `<div class="after${quiet ? '' : ' reveal'}"><div class="hook">${HOOK}<span>${esc(e.h)}</span></div>
      ${e.t ? `<div class="aside">${SG.info}<span><b>Odd wording</b>${esc(e.t)}</span></div>` : ''}
      ${q.note ? `<div class="aside">${SG.info}<span><b>The law has changed, the test hasn't</b>${esc(q.note.en.replace(/^Current law: ?/, '').replace(/^./, (c) => c.toUpperCase()))}</span></div>` : ''}
      <button class="rule" data-do="peek" data-k="${e.k}"><span>Lesson: ${esc(lessonName(e.k))}</span>${I.next}</button></div>`;
  }
  /** Plain words for the strange English in the official questions. Each one shows a few times, then steps back. */
  let oddRx = null;
  function oddWords(q, countIt) {
    if (lang !== 'en') return '';
    oddRx = oddRx || learn.words.map(([rx, w, m]) => [new RegExp(rx, 'i'), w, m]);
    const text = q.en.q + ' ' + q.en.a.join(' '), seen = store.get('odd', {});
    const hits = oddRx.filter(([rx, w]) => rx.test(text) && (seen[w] || 0) < 5).slice(0, 3);
    if (countIt && hits.length) { hits.forEach(([, w]) => { seen[w] = (seen[w] || 0) + 1; }); store.set('odd', seen); }
    return hits.length ? `<p class="odd">${hits.map(([, w, m]) => `<b>${esc(w)}</b>: ${esc(m)}`).join('<br>')}</p>` : '';
  }

  /* ---------- a practice block ---------- */
  let ses = null, shownAt = 0;
  const saveS = () => store.set('session', ses);
  function startBlock(b) {
    if (!b || !b.ids.length) { toast('Nothing to practise here yet'); return; }
    ses = { kind: b.kind, key: b.key || null, title: b.title, ids: b.ids.slice(), base: b.ids.length, i: 0, log: [], ord: {}, cur: null, from: path && path !== 'go' ? path : '' };
    saveS(); go('go');
  }
  const laneOf = (n, f) => `<div class="lane${n > 22 ? ' tight' : ''}" role="img" aria-label="Progress">${Array.from({ length: n }, (_, i) => `<i class="${f(i)}"></i>`).join('')}</div>`;

  function renderSession(slide) {
    ses = ses || store.get('session', null);
    if (!ses) return go('', true);
    if (ses.over) return renderBlockEnd();
    const q = byId.get(ses.ids[ses.i]);
    if (!q || !learn.ex[q.id]) { store.del('session'); ses = null; return go('', true); }
    const told = !!ses.cur;
    if (!ses.ord[ses.i]) { ses.ord[ses.i] = orderFor(q); saveS(); }
    const again = ses.i >= ses.base;
    const lane = laneOf(ses.ids.length, (i) => (i === ses.i ? 'now' : ses.log[i] === 1 ? 'ok' : ses.log[i] === 0 ? 'bad' : ses.log[i] === 2 ? 'fix' : ''));
    mount(`
      <div class="bar"><button class="round" data-do="leave" aria-label="Stop for now">${I.x}</button>${lane}${langSwitch()}</div>
      <article class="${told ? 'done' : ''}${slide ? ' nextq' : ''}">
        <p class="tag"><span>${again ? 'One more time' : esc(ses.title)}</span></p>
        ${figure(q)}
        <h2 class="ask"${lang === 'el' ? ' lang="el"' : ''}>${esc(q[lang].q)}</h2>
        ${told ? '' : oddWords(q, ses.oddAt !== ses.i)}
        <div id="answers">${told ? options(q, ses.ord[ses.i], 'told', ses.cur.a) + extras(q) : options(q, ses.ord[ses.i], 'ask')}</div>
      </article>
      <div class="foot"${told ? '' : ' hidden'}><div>${told ? footer() : ''}</div></div>
    `, { focus: true });
    if (!told) { ses.oddAt = ses.i; shownAt = Date.now(); preload(ses.ids[ses.i + 1]); }
  }
  const footer = () => `${ses.cur.ok ? '<button class="btn quiet" data-do="guessed">I guessed</button>' : ''}<button class="btn" data-do="next">Continue</button>`;

  function answer(i) {
    if (!ses || ses.cur) return;
    const q = byId.get(ses.ids[ses.i]), ok = i === q.c;
    const prev = record(q.id, ok);
    ses.cur = { a: i, ok, prev, at: Date.now() };
    ses.log[ses.i] = ok ? 1 : 0;
    if (!ok && ses.ids.filter((x) => x === q.id).length < 3) ses.ids.push(q.id);
    saveS(); tap(ok ? 1 : 2);
    const art = $('article', view);
    art.classList.add('done'); const odd = $('.odd', art); if (odd) odd.remove();
    $('#answers').innerHTML = options(q, ses.ord[ses.i], 'told', i) + extras(q);
    const foot = $('.foot', view); foot.hidden = false; $('div', foot).innerHTML = footer();
    const dash = $$('.lane i', view)[ses.i]; if (dash) dash.className = ok ? 'ok' : 'bad';
    say(ok ? 'Right' : 'Wrong');
    setTimeout(() => {
      const el = $('.opt.wrong', art) || $('.opt.right', art), r = el.getBoundingClientRect(), g = $('.opt.right', art).getBoundingClientRect();
      const bottom = Math.max(r.bottom, g.bottom) - (innerHeight - 120), top = Math.min(r.top, g.top) - 130;
      if (bottom > 0) window.scrollBy({ top: Math.min(bottom, Math.max(0, top)), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    }, 340);
  }
  function nextQuestion(guessed) {
    if (!ses || !ses.cur) return;
    const id = ses.ids[ses.i];
    if (guessed) {
      R[id] = E.answer(ses.cur.prev, true, true, ses.cur.at, examDay()); saveR();
      ses.log[ses.i] = 2;
      if (ses.ids.filter((x) => x === id).length < 2) ses.ids.push(id);
    }
    if (shownAt) addPace(ses.cur.prev ? 'r' : 'n', (Date.now() - shownAt) / 1000);
    ses.cur = null; ses.i++;
    if (ses.i >= ses.ids.length) {
      ses.over = true; store.set('last', { d: today(), k: ses.kind });
      saveS(); return renderBlockEnd();
    }
    saveS(); renderSession(1);
  }
  function say(t) { let el = $('#say'); if (!el) { el = document.createElement('div'); el.id = 'say'; el.className = 'vh'; el.setAttribute('role', 'status'); document.body.appendChild(el); } el.textContent = t; }

  const missRow = (q, line, chosen) => `<button class="miss" data-do="open" data-id="${q.id}"${chosen != null ? ` data-c="${chosen}"` : ''}>${q.img ? `<span class="pic"><img src="${pic(q.img)}" alt=""></span>` : ''}<span class="m"><b>${esc(q[lang].q)}</b>${line}</span></button>`;
  function renderBlockEnd() {
    const first = ses.log.slice(0, ses.base), right = first.filter((x) => x === 1).length;
    const missed = [...new Set(ses.ids.slice(0, ses.base).filter((_, i) => first[i] !== 1))].map((id) => byId.get(id));
    const p = plan(), nb = p.left > 0 ? nextBlock() : null, dayDone = p.left > 0 && !nb;
    const planned = p.total > 0 && p.left > 0;
    mount(`
      <div class="done-head">${missed.length ? SG.ahead : SG.good}
        <h1>${missed.length ? `${right} of ${ses.base} right first time` : ses.base === 1 ? 'Right first time' : `All ${ses.base} right first time`}</h1>
        <p>${missed.length ? `${missed.length === 1 ? 'The one you missed comes' : 'The ones you missed come'} back tomorrow.` : 'They come back in a few days, just before you\'d forget them.'}</p></div>
      ${planned ? `<section class="card" style="margin-top:18px"><div class="split" style="margin-bottom:12px"><b style="font-weight:680">${dayDone ? 'Today\'s plan is done' : 'Today'}</b><span class="sub num">${Math.min(p.done, p.total)} of ${p.total}</span></div><div class="meter"><i class="${dayDone ? 'l3' : 'go'}" style="width:${clamp(p.done / p.total, 0, 1) * 100}%"></i></div></section>` : ''}
      ${missed.length ? `<h2 class="h2">Worth another look</h2><section class="card">${missed.map((q) => missRow(q, `<span>${esc(why(q.id).h)}</span>`)).join('')}</section>` : ''}
      <div class="foot"><div>${nb ? `<button class="btn quiet" data-do="home">Stop</button><button class="btn" data-do="start">${nb.kind === 'review' ? 'Next: review' : 'Next block'}</button>` : '<button class="btn" data-do="home">Back to Today</button>'}</div></div>
    `, { focus: true });
    if (dayDone) tap(3);
  }

  /* ---------- exam ---------- */
  const strength = (p) => (p < 0.72 ? 0 : p < 0.82 ? 1 : p < 0.91 ? 2 : p < 0.965 ? 3 : 4);
  const pctText = (p) => (p < 0.01 ? 'under 1%' : p > 0.99 ? 'over 99%' : `about ${Math.round(p * 100)}%`);
  function renderExamHome(y) {
    const f = forecast(), mocks = store.get('mocks', []), ex = store.get('exam', null), last = store.get('lastResult', null);
    const left = ex ? bank.exam.minutes * 60 - (Date.now() - ex.start) / 1000 : 0;
    if (ex && left <= 0) return finishExam(true);
    const s = Math.floor(f.score + 0.25);
    mount(`
      <header class="head"><h1>Exam</h1></header>
      <section class="card">
        ${f.ready ? `<p class="sub">If the test were today</p>
        <div class="big" style="margin-top:10px"><b>${s}</b><span>of 30</span></div>
        <div class="track"><div class="fill${s >= 29 ? ' pass' : ''}" style="width:${f.score / 30 * 100}%"></div><div class="goal" style="left:${29 / 30 * 100}%"><span>29 to pass</span></div></div>
        <p>Chance of passing: <b>${pctText(f.pass)}</b>. ${f.pass < 0.5 ? 'It stays low for a long time, then climbs fast near the end.' : 'It counts on you keeping up the daily reviews.'}</p>`
        : `<h2 style="font-size:24px;line-height:1.15;font-weight:720">Your likely score</h2><p class="sub" style="margin-top:4px">It shows up here after 30 answers. You have ${Object.keys(R).length}.</p>`}
        <div style="height:18px"></div>
        ${ex ? `<button class="btn" data-go="exam/run">Continue the mock exam</button><p class="small sub" style="text-align:center;margin-top:12px">${mmss(left)} left on the clock</p>`
          : '<button class="btn" data-do="mock">Start a mock exam</button><p class="small sub" style="text-align:center;margin-top:12px">30 questions, 35 minutes, one mistake allowed. Like the real one.</p>'}
      </section>
      <h2 class="h2">The 30 questions</h2>
      <p class="sub" style="margin:-4px 0 14px">The test draws one question from each of these groups. Tap one to see what's in it.</p>
      <div class="slots">${bank.exam.groups.map((g, i) => `<button class="s${strength(f.ps[i])}" data-do="slot" data-g="${g}" aria-label="Group ${g}, ${esc(learn.slots[g])}">${g}</button>`).join('')}</div>
      <div class="legend"><span>Shaky</span><i class="s0"></i><i class="s1"></i><i class="s2"></i><i class="s3"></i><i class="s4"></i><span>Solid</span></div>
      ${mocks.length ? `<h2 class="h2">Mock exams</h2><section class="card"><div class="scores">${mocks.slice(-7).map((m) => `<div class="c${m.pass ? ' p' : ''}"><b class="num">${m.score}</b><i style="height:${m.score / 30 * 78}px"></i><span>${new Date(m.d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</span></div>`).join('')}</div>
        ${last ? '<a class="link" href="#/exam/result" style="margin-top:10px">See the last one</a>' : ''}</section>` : ''}
      <h2 class="h2">On the day</h2>
      <section class="card"><ul class="facts">
        <li><span>30 questions in 35 minutes. 29 right is a pass, 28 is not.</span></li>
        <li><span>You can take it in Greek, English, Albanian or Russian. Ask your driving school which one you're booked for.</span></li>
        <li><span>Some official answers are older than the law. The test still wants 50 km/h as the limit in towns.</span></li>
        <li><span>If it goes wrong, you can sit it again after seven days.</span></li></ul></section>
    `, { tab: 'exam', y });
  }
  function slotSheet(g) {
    const ids = Q.filter((q) => q.g === g).map((q) => q.id), t = tally(ids), i = bank.exam.groups.indexOf(g), f = forecast();
    openSheet(`<h2 class="t">${esc(learn.slots[g])}</h2>
      <p class="sub">Question ${g} of the test is one of these ${ids.length}. ${t.seen ? `You'd get it right ${pctText(f.ps[i]).replace('about ', '')} of the time.` : 'You haven\'t seen any of them yet.'}</p>
      <div style="height:14px"></div>${meter(t)}
      <p class="small sub" style="margin-top:10px">${t.locked} locked in, ${t.seen} of ${ids.length} seen</p>
      <div class="actions"><button class="btn" data-do="group" data-g="${g}">Practise this group</button></div>
      <h2 class="h2">What's in it</h2><div class="rows">${ids.map((id) => qRow(byId.get(id))).join('')}</div>`);
  }
  function startGroup(g) {
    const ids = Q.filter((q) => q.g === g).map((q) => q.id), t = today();
    const v = (id) => (R[id] ? (R[id].l === t ? 0 : 1 - E.chance(R[id], cal, t)) : 0.9);
    startBlock({ kind: 'group', title: learn.slots[g], ids: E.interleave(ids.slice().sort((a, b) => v(b) - v(a)).slice(0, 12), lessonOf) });
  }
  function startMock() {
    const ids = bank.exam.groups.map((g) => pick(Q.filter((q) => q.g === g)).id);
    store.set('exam', { ids, ans: ids.map(() => null), start: Date.now(), cur: 0 });
    go('exam/run');
  }
  function renderExam(slide) {
    clearInterval(timer);
    const ex = store.get('exam', null);
    if (!ex) return go('exam', true);
    const limit = bank.exam.minutes * 60, left = () => limit - (Date.now() - ex.start) / 1000;
    if (left() <= 0) return finishExam(true);
    const q = byId.get(ex.ids[ex.cur]), n = ex.ids.length, lastOne = ex.cur === n - 1;
    mount(`
      <div class="bar"><button class="round" data-do="quit" aria-label="Leave the exam">${I.x}</button>
        <span class="time${left() < 300 ? ' low' : ''}" style="flex:1;justify-content:center">${I.clock}<span id="clock">${mmss(left())}</span></span>
        <button class="round" data-do="overview" aria-label="All 30 questions" style="margin:0 -10px 0 0">${I.grid}</button></div>
      ${laneOf(n, (i) => (i === ex.cur ? 'now' : ex.ans[i] != null ? 'ans' : ''))}
      <article class="${slide ? 'nextq' : ''}" style="margin-top:14px">
        <div class="tag" style="align-items:center"><span class="num">Question ${ex.cur + 1} of ${n}</span>${langSwitch()}</div>
        ${figure(q)}<h2 class="ask"${lang === 'el' ? ' lang="el"' : ''}>${esc(q[lang].q)}</h2>
        <div id="answers">${options(q, q.en.a.map((_, i) => i), 'exam', ex.ans[ex.cur])}</div>
      </article>
      <div class="foot"><div>${ex.cur ? '<button class="btn quiet" data-do="turn" data-by="-1">Back</button>' : ''}${lastOne ? '<button class="btn green" data-do="hand">Hand in</button>' : '<button class="btn" data-do="turn" data-by="1">Next</button>'}</div></div>
    `, { focus: true });
    preload(ex.ids[ex.cur + 1]);
    timer = setInterval(() => {
      const el = $('#clock'); if (!el) return clearInterval(timer);
      const l = left(); el.textContent = mmss(l); el.parentElement.classList.toggle('low', l < 300);
      if (l <= 0) { clearInterval(timer); finishExam(true); }
    }, 1000);
  }
  function editExam(f) { const ex = store.get('exam', null); if (!ex) return; f(ex); store.set('exam', ex); return ex; }
  function finishExam(late) {
    clearInterval(timer);
    const ex = store.get('exam', null); if (!ex) return go('exam', true);
    let score = 0;
    ex.ids.forEach((id, k) => { const q = byId.get(id), ok = ex.ans[k] === q.c; if (ok) score++; if (ex.ans[k] != null) record(id, ok); });
    const pass = ex.ids.length - score <= bank.exam.maxMistakes;
    const secs = Math.min(bank.exam.minutes * 60, Math.round((Date.now() - ex.start) / 1000)), d = Date.now();
    store.set('lastResult', { ids: ex.ids, ans: ex.ans, score, pass, secs, d });
    store.set('mocks', store.get('mocks', []).concat({ d, score, pass, secs }).slice(-200));
    store.del('exam');
    if (late) toast('Time is up');
    go('exam/result', true);
  }
  function renderResult() {
    const r = store.get('lastResult', null); if (!r) return go('exam', true);
    const items = r.ids.map((id, k) => ({ q: byId.get(id), a: r.ans[k] })).filter((x) => x.q), wrong = items.filter((x) => x.a !== x.q.c);
    const blank = wrong.filter((x) => x.a == null).length;
    mount(`
      <div class="bar"><button class="round" data-go="exam" aria-label="Close">${I.x}</button></div>
      <section class="verdict ${r.pass ? 'p' : 'f'}"><b>${r.pass ? 'Passed' : 'Not a pass yet'}</b><div class="sc">${r.score}<small> of ${r.ids.length}</small></div>
        <p>${r.pass ? 'That would be a pass on the real test.' : `The real test needs 29, so ${count(29 - r.score, 'more right answer')}.`} You took ${Math.max(1, Math.round(r.secs / 60))} of 35 minutes${blank ? ` and left ${blank} blank` : ''}.</p></section>
      ${wrong.length ? `<h2 class="h2">What went wrong</h2><section class="card">${wrong.map((x) => missRow(x.q, `<span>${x.a == null ? 'You left it blank.' : `You said: ${esc(x.q[lang].a[x.a])}`}</span><span class="ok">${esc(x.q[lang].a[x.q.c])}</span>`, x.a)).join('')}</section>`
        : '<p class="sub" style="margin-top:20px">Not a single mistake.</p>'}
      <div class="foot"><div>${wrong.length ? `<button class="btn" data-do="fixmock">Practise ${wrong.length === 1 ? 'the mistake' : `these ${wrong.length}`}</button>` : '<button class="btn" data-go="">Back to Today</button>'}</div></div>
    `, { focus: true });
  }

  /* ---------- look up ---------- */
  let look = { q: '', f: 0 };
  function renderLook(seg, y) {
    const s = ['signs', 'numbers', 'words'].includes(seg) ? seg : 'signs';
    mount(`<header class="head"><h1>Look up</h1></header>
      <label class="find">${I.look}<input id="find" type="search" placeholder="Search all questions" value="${esc(look.q)}" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="search" aria-label="Search all questions"></label>
      <div id="found"></div>`, { tab: 'look', y: 0 });
    const paint = () => { $('#found').innerHTML = look.q.trim().length > 1 ? results(look.q) : lookBody(s); };
    paint(); if (y) window.scrollTo(0, y);
    $('#find').addEventListener('input', (e) => { look.q = e.target.value; paint(); });
  }
  let index = null;
  function results(text) {
    index = index || bank.questions.map((q) => [q, plain([q.en.q, ...q.en.a, q.el.q, ...q.el.a, lessonName(lessonOf(q.id)), why(q.id).w, why(q.id).h].join(' ')), plain(q.en.q + ' ' + q.el.q)]);
    const words = plain(text).split(/\s+/).filter(Boolean);
    const hits = index.filter(([, t]) => words.every((w) => t.includes(w))).sort((a, b) => words.filter((w) => b[2].includes(w)).length - words.filter((w) => a[2].includes(w)).length);
    if (!hits.length) return `<div class="empty"><h2>Nothing found</h2><p>Try one word, like "roundabout" or "tyres". Greek works too.</p></div>`;
    return `<p class="sub" style="margin:18px 0 10px">${count(hits.length, 'question')}${hits.length > 60 ? ', showing the first 60' : ''}</p><div class="rows">${hits.slice(0, 60).map(([q]) => qRow(q, true)).join('')}</div>`;
  }
  const SIGN_CH = ['Danger', 'Banned', 'You must', 'Priority', 'Information', 'Lights and lines'];
  function lookBody(s) {
    const segs = `<div class="segs">${[['signs', 'Signs'], ['numbers', 'Numbers'], ['words', 'Exam words']].map(([k, t]) => `<button data-do="seg" data-s="${k}" aria-pressed="${s === k}">${t}</button>`).join('')}</div>`;
    if (s === 'numbers') return `${segs}<p class="sub">These come up again and again. The town limit is really 30 now, but the test still says 50.</p>${learn.numbers.map((g) => `<h2 class="h2">${esc(g.t)}</h2><ul class="nums">${g.i.map(([v, u, w]) => (g.s === 'ring' ? `<li class="ring"><b${v.length > 2 ? ' class="l"' : ''}>${esc(v)}</b><span>${esc(w)}</span></li>` : `<li><b>${esc(v)}${u ? `<small>${esc(u)}</small>` : ''}</b><span>${esc(w)}</span></li>`)).join('')}</ul>`).join('')}`;
    if (s === 'words') return `${segs}<p class="sub" style="margin-bottom:12px">The official English is a rough translation from Greek. This is what it means.</p><section class="card" style="padding:6px 18px"><ul class="words">${learn.words.slice().sort((a, b) => a[1].localeCompare(b[1])).map(([, w, m]) => `<li><b>${esc(w)}</b><span>${esc(m)}</span></li>`).join('')}</ul></section>`;
    const all = Q.filter((q) => q.img && !learn.pics[q.img.slice(0, -4)][2] && chapterOf[lessonOf(q.id)] < 6);
    const shown = look.f ? all.filter((q) => chapterOf[lessonOf(q.id)] === look.f - 1) : all;
    const order = {}; learn.chapters.flatMap((c) => c.k).forEach((k, i) => { order[k] = i; });
    shown.sort((a, b) => order[lessonOf(a.id)] - order[lessonOf(b.id)] || a.id - b.id);
    return `${segs}<div class="segs thin">${['All', ...SIGN_CH].map((t, i) => `<button data-do="filter" data-f="${i}" aria-pressed="${look.f === i}">${t}</button>`).join('')}</div>
      <div class="wall">${shown.map((q) => { const lv = E.level(R[q.id]); return `<button class="pic" data-do="open" data-id="${q.id}" aria-label="${esc(q.en.a[q.c])}"><img src="${pic(q.img)}" alt="" loading="lazy" decoding="async">${lv ? `<i class="lv l${lv}"></i>` : ''}</button>`; }).join('')}</div>`;
  }
  function questionSheet(id, chosen) {
    const q = byId.get(id), e = R[id], lv = E.level(e);
    let when = '';
    if (lv && bank.exam.groups.includes(q.g)) { const n = e.u - today(); when = n <= 0 ? ', due today' : n === 1 ? ', back tomorrow' : `, back in ${n} days`; }
    openSheet(`${figure(q)}<h2 class="ask"${lang === 'el' ? ' lang="el"' : ''}>${esc(q[lang].q)}</h2>${options(q, q.en.a.map((_, i) => i), 'read', chosen)}${extras(q, true)}
      <p class="src">${LEVEL[lv]}${when}. Official question ${q.id}${bank.exam.groups.includes(q.g) ? `, group ${q.g}` : ', not used in the test'}.</p>`);
  }

  /* ---------- memory lines for the last days ---------- */
  function renderHooks() {
    const ids = E.weakest(Q, R, cal, today(), size, 40, false);
    mount(`<div class="bar"><button class="round" data-do="back" data-to="" aria-label="Back">${I.back}</button></div>
      <header class="head" style="margin:6px 0 6px"><h1>Memory lines</h1></header>
      <p class="sub" style="margin-bottom:16px">Your ${ids.length} shakiest questions, one line each. Cover the line, say it, check it.</p>
      <section class="card">${ids.map((id) => missRow(byId.get(id), `<span>${esc(why(id).h)}</span>`)).join('')}</section>`, { focus: true });
  }

  /* ---------- drills: look-alikes and numbers ---------- */
  let drill = null;
  const weightedPick = (n, len, log) => {
    const w = Array.from({ length: len }, (_, i) => { const [r, x] = log[i] || [0, 0]; return (x + 1.2) / (r + x + 1.2) + (r + x ? 0 : 0.6); });
    const out = [];
    while (out.length < Math.min(n, len)) { let r = Math.random() * w.reduce((a, b) => a + b, 0), i = 0; while ((r -= w[i]) > 0 && i < len - 1) i++; if (w[i] > 0) { out.push(i); w[i] = 0; } }
    return out;
  };
  function startDrill(type) {
    const log = store.get(type, {});
    if (type === 'look') drill = { type, i: 0, ok: [], items: weightedPick(10, learn.look.length, log).map((s) => { const o = E.shuffle(learn.look[s].map((_, i) => i)); return { k: s, o, t: pick(o) }; }) };
    else {
      const flat = learn.numbers.flatMap((g) => g.i.map((x) => ({ g: g.t, x })));
      drill = { type, i: 0, ok: [], flat, items: weightedPick(12, flat.length, log).map((k) => ({ k })) };
    }
    drill.pick = null; go('drill/' + (type === 'look' ? 'signs' : 'numbers'));
  }
  function renderDrill(which, slide) {
    const type = which === 'signs' ? 'look' : 'nums';
    if (!drill || drill.type !== type) return startDrill(type);
    if (drill.i >= drill.items.length) return renderDrillEnd();
    const it = drill.items[drill.i], done = drill.pick != null;
    let head, body;
    if (type === 'look') {
      const set = learn.look[it.k];
      head = `<p class="tag"><span>Which sign means this?</span></p><h2 class="ask">${esc(set[it.t][1])}</h2>`;
      body = `<div class="tiles">${it.o.map((i) => {
        const cls = done ? (i === it.t ? ' right' : i === drill.pick ? ' wrong' : ' dim') : '';
        const inner = `<span class="im"><img src="${pic(set[i][0])}" alt=""></span>${done ? `<span class="cap reveal">${esc(set[i][1])}</span>` : ''}`;
        return done ? `<div class="tile${cls}">${inner}</div>` : `<button class="tile" data-do="drill" data-i="${i}" aria-label="Sign">${inner}</button>`;
      }).join('')}</div>`;
    } else {
      const { g, x: [v, u, w, choices] } = drill.flat[it.k];
      head = `<p class="tag"><span>${esc(g)}</span></p><h2 class="ask">${esc(w)}</h2>`;
      body = `<div class="tiles">${choices.map((c) => {
        const cls = done ? (c === v ? ' right' : c === drill.pick ? ' wrong' : ' dim') : '';
        const inner = `<span>${esc(c)}${u ? ` <small>${esc(u)}</small>` : ''}</span>`;
        return done ? `<div class="tile val num${cls}">${inner}</div>` : `<button class="tile val num" data-do="drill" data-i="${esc(c)}">${inner}</button>`;
      }).join('')}</div>`;
    }
    mount(`<div class="bar"><button class="round" data-do="home" aria-label="Stop">${I.x}</button>${laneOf(drill.items.length, (i) => (i === drill.i && !done ? 'now' : drill.ok[i] === true ? 'ok' : drill.ok[i] === false ? 'bad' : ''))}</div>
      <article class="${slide ? 'nextq' : ''}">${head}${body}</article>
      ${done ? '<div class="foot"><div><button class="btn" data-do="drillnext">Continue</button></div></div>' : ''}`, { focus: true, keep: done });
  }
  function drillAnswer(v) {
    if (!drill || drill.pick != null) return;
    const it = drill.items[drill.i], ok = drill.type === 'look' ? +v === it.t : v === drill.flat[it.k].x[0];
    drill.pick = drill.type === 'look' ? +v : v; drill.ok[drill.i] = ok;
    const log = store.get(drill.type, {}), e = log[it.k] = log[it.k] || [0, 0]; e[ok ? 0 : 1]++; store.set(drill.type, log);
    markDay(); tap(ok ? 1 : 2); renderDrill(drill.type === 'look' ? 'signs' : 'numbers'); say(ok ? 'Right' : 'Wrong');
  }
  function renderDrillEnd() {
    const right = drill.ok.filter(Boolean).length, n = drill.items.length, type = drill.type;
    const bad = drill.items.filter((_, i) => !drill.ok[i]);
    const rows = bad.map((it) => {
      if (type === 'nums') { const { g, x: [v, u, w] } = drill.flat[it.k]; return `<div class="miss flat"><span class="m"><b>${esc(w)}</b><span>${esc(g)}</span></span><b class="num">${esc(v)}${u ? ' ' + esc(u) : ''}</b></div>`; }
      const [im, m] = learn.look[it.k][it.t]; return `<div class="miss flat"><span class="pic"><img src="${pic(im)}" alt=""></span><span class="m"><b>${esc(m)}</b></span></div>`;
    }).join('');
    mount(`<div class="done-head">${bad.length ? SG.ahead : SG.good}<h1>${bad.length ? `${right} of ${n} right` : `All ${n} right`}</h1><p>${bad.length ? 'The ones you missed show up more often next time.' : 'Nothing got past you.'}</p></div>
      ${bad.length ? `<h2 class="h2">Worth another look</h2><section class="card">${rows}</section>` : ''}
      <div class="foot"><div><button class="btn quiet" data-do="home">Stop</button><button class="btn" data-do="${type === 'look' ? 'lookalikes' : 'numbers'}">Go again</button></div></div>`, { focus: true });
  }

  /* ---------- sheet and zoom ---------- */
  let sheetFrom = null;
  function openSheet(html) {
    sheetFrom = document.activeElement;
    sheet.innerHTML = `<div class="panel" role="dialog" aria-modal="true"><div class="grab"><button class="round" data-do="close" aria-label="Close">${I.x}</button></div>${html}</div>`;
    sheet.hidden = false; document.body.style.overflow = 'hidden';
    const p = $('.panel', sheet), g = $('.grab', sheet); let y0 = null;
    g.addEventListener('touchstart', (e) => { y0 = e.touches[0].clientY; p.style.transition = 'none'; p.style.animation = 'none'; }, { passive: true });
    g.addEventListener('touchmove', (e) => { if (y0 != null) p.style.transform = `translateY(${Math.max(0, e.touches[0].clientY - y0)}px)`; }, { passive: true });
    g.addEventListener('touchend', (e) => { const d = e.changedTouches[0].clientY - y0; y0 = null; p.style.transition = 'transform .2s'; if (d > 90) closeSheet(); else p.style.transform = ''; });
  }
  function closeSheet(quiet) {
    if (sheet.hidden) return;
    sheet.hidden = true; sheet.innerHTML = ''; document.body.style.overflow = '';
    if (!quiet && sheetFrom && sheetFrom.isConnected) sheetFrom.focus({ preventScroll: true });
  }
  function ask(title, text, yes, act, red) {
    openSheet(`<h2 class="t">${esc(title)}</h2><p class="sub">${esc(text)}</p><div class="actions"><button class="btn${red ? ' red' : ''}" data-do="yes">${esc(yes)}</button><button class="btn quiet" data-do="close">Keep going</button></div>`);
    ask.act = act;
  }
  function openZoom(src) {
    const z = document.createElement('button'); z.className = 'zoom'; z.setAttribute('aria-label', 'Close picture'); z.innerHTML = `<img src="${esc(src)}" alt="">`;
    z.onclick = closeZoom; document.body.appendChild(z); z.focus();
  }
  const closeZoom = () => $$('.zoom').forEach((z) => z.remove());

  /* ---------- settings ---------- */
  function setTheme(t) { store.set('theme', t); if (t === 'auto') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = t; }
  function settings() {
    const th = store.get('theme', 'auto');
    const seg = (act, cur, list) => `<div class="lang" role="group">${list.map(([v, t]) => `<button data-do="${act}" data-l="${v}" aria-pressed="${cur === v}">${t}</button>`).join('')}</div>`;
    openSheet(`<h2 class="t">Settings</h2>
      <div class="set"><label class="line"><b>Test date</b><input type="date" id="date" value="${esc(testISO())}"></label>
        <div class="line"><b>Questions in</b>${seg('setlang', lang, [['en', 'EN'], ['el', 'ΕΛ']])}</div>
        <div class="line"><b>Look</b>${seg('theme', th, [['auto', 'Auto'], ['light', 'Light'], ['dark', 'Dark']])}</div></div>
      <div class="set"><button class="line" data-do="copy"><b>Copy my progress</b></button><button class="line" data-do="paste"><b>Restore progress from a copy</b></button><button class="line" data-do="reset"><b style="color:var(--red-text)">Start from zero</b></button></div>
      <p class="src">Questions, answers and pictures: the official question bank of the Greek Ministry of Transport. The reasons and memory lines were written for this app and are not official. Progress stays on this phone.</p>`);
    $('#date').addEventListener('change', (e) => {
      if (!/^\d{4}-\d\d-\d\d$/.test(e.target.value)) return;
      store.set('test', e.target.value); store.del('passed'); store.set('begin', today()); toast('Plan updated'); refresh();
    });
  }
  const refresh = () => { const y = window.scrollY; const h = path.split('/')[0]; if (h === '') renderToday(y); else if (h === 'exam' && path === 'exam') renderExamHome(y); };

  /* ---------- everything you can tap ---------- */
  const A = {
    settings, close: () => closeSheet(),
    back: (b) => goBack(b.dataset.to),
    home: () => { store.del('session'); ses = null; drill = null; go(''); },
    start: () => { const b = nextBlock(); if (!b) return go(''); store.del('session'); ses = null; if (b.kind === 'lesson') { const l = '#/learn/' + b.key; if (location.hash === l) route(); else location.hash = l; } else startBlock(b); },
    ahead: () => { const b = nextBlock(true); if (!b) return; if (b.kind === 'lesson') go('learn/' + b.key); else startBlock(b); },
    resume: () => { ses = store.get('session', null); go('go'); },
    drop: () => { store.del('session'); ses = null; renderToday(window.scrollY); },
    warmup: () => startBlock(shaky(15)),
    quick: () => { const b = shaky(10); startBlock(b && b.ids.length >= 5 ? { ...b, title: 'Quick ten' } : { kind: 'quick', title: 'Quick ten', ids: E.shuffle(Q.map((q) => q.id)).slice(0, 10) }); },
    mistakes: () => {
      const t = today(), ids = Q.map((q) => q.id).filter(isMistake).sort((a, b) => (R[a].l === t) - (R[b].l === t) || E.chance(R[a], cal, t) - E.chance(R[b], cal, t));
      if (!ids.length) return toast('No mistakes to fix right now');
      startBlock({ kind: 'mistakes', title: 'Your mistakes', ids: E.interleave(ids.slice(0, 15), lessonOf) });
    },
    lookalikes: () => startDrill('look'),
    numbers: () => startDrill('nums'),
    drill: (b) => drillAnswer(b.dataset.i),
    drillnext: () => { drill.i++; drill.pick = null; renderDrill(drill.type === 'look' ? 'signs' : 'numbers', 1); },
    chapter: (b) => {
      const sec = b.closest('.chap'), i = +sec.dataset.ch, open = !sec.classList.contains('open');
      $$('.chap.open').forEach((x) => { if (x !== sec) { x.classList.remove('open'); const n = $('.in', x); if (n) n.remove(); $('button', x).setAttribute('aria-expanded', 'false'); } });
      sec.classList.toggle('open', open); b.setAttribute('aria-expanded', open); store.set('open', open ? i : null);
      const inn = $('.in', sec); if (open && !inn) sec.insertAdjacentHTML('beforeend', lessonRows(learn.chapters[i])); else if (!open && inn) inn.remove();
      if (open) { const top = sec.getBoundingClientRect().top; if (top < 70 || top > innerHeight * 0.55) window.scrollBy({ top: top - 90, behavior: 'smooth' }); }
    },
    lesson: (b) => startBlock(lessonBlock(b.dataset.k)),
    peek: (b) => { const k = b.dataset.k; if (!sheet.hidden) { closeSheet(true); go('learn/' + k); return; } openSheet(`<h2 class="t">${esc(lessonName(k))}</h2>${lessonBody(k)}`); },
    open: (b) => questionSheet(+b.dataset.id, b.dataset.c ? +b.dataset.c : undefined),
    answer: (b) => answer(+b.dataset.i),
    whynot: (b) => { const w = document.createElement('span'); w.className = 'why reveal'; w.textContent = b.dataset.t; $('.tx', b).appendChild(w); $('.wn', b).remove(); b.removeAttribute('data-do'); },
    next: () => nextQuestion(false), guessed: () => nextQuestion(true),
    leave: () => { if (ses && !ses.i && !ses.cur) { store.del('session'); ses = null; } go(''); },
    lang: (b) => { lang = b.dataset.l; store.set('lang', lang); if (path === 'exam/run') renderExam(); else renderSession(); },
    setlang: (b) => { lang = b.dataset.l; store.set('lang', lang); $$('button', b.parentElement).forEach((x) => x.setAttribute('aria-pressed', x === b)); },
    theme: (b) => { setTheme(b.dataset.l); $$('button', b.parentElement).forEach((x) => x.setAttribute('aria-pressed', x === b)); },
    zoom: (b) => openZoom(b.dataset.src),
    mock: startMock,
    mark: (b) => { const i = +b.dataset.i; const ex = editExam((e) => { e.ans[e.cur] = i; }); if (!ex) return; $$('.opt', view).forEach((x) => { const on = x === b; x.classList.toggle('sel', on); x.setAttribute('aria-pressed', on); }); tap(1); },
    turn: (b) => { editExam((e) => { e.cur = clamp(e.cur + +b.dataset.by, 0, e.ids.length - 1); }); renderExam(+b.dataset.by > 0 ? 1 : 0); },
    jump: (b) => { editExam((e) => { e.cur = +b.dataset.n; }); closeSheet(true); renderExam(); },
    overview: () => {
      const ex = store.get('exam', null); if (!ex) return; const left = ex.ans.filter((a) => a == null).length;
      openSheet(`<h2 class="t">${left ? `${left} left to answer` : 'All 30 answered'}</h2><div class="grid30">${ex.ids.map((_, i) => `<button data-do="jump" data-n="${i}" class="${ex.ans[i] != null ? 'a' : ''}${i === ex.cur ? ' c' : ''}">${i + 1}</button>`).join('')}</div><button class="btn green" data-do="hand">Hand in</button>`);
    },
    hand: () => { const ex = store.get('exam', null); if (!ex) return; const left = ex.ans.filter((a) => a == null).length; closeSheet(true); if (!left) return finishExam(false); ask('Hand in now?', `${count(left, 'question is', 'questions are')} still blank. Blank counts as a mistake.`, 'Hand in', () => finishExam(false)); },
    quit: () => openSheet('<h2 class="t">Leave the exam?</h2><p class="sub">The clock keeps running while you\'re away. If you drop it, nothing is counted.</p><div class="actions"><button class="btn" data-do="away">Leave it running</button><button class="btn quiet" data-do="dropexam">Drop this exam</button></div>'),
    away: () => { closeSheet(true); go('exam'); },
    dropexam: () => { closeSheet(true); store.del('exam'); go('exam'); },
    yes: () => { const f = ask.act; closeSheet(true); if (f) f(); },
    slot: (b) => slotSheet(+b.dataset.g),
    group: (b) => { closeSheet(true); startGroup(+b.dataset.g); },
    fixmock: () => { const r = store.get('lastResult', null); if (!r) return; startBlock({ kind: 'mistakes', title: 'Mock exam mistakes', ids: r.ids.filter((id, k) => byId.has(id) && r.ans[k] !== byId.get(id).c) }); },
    seg: (b) => { look.q = ''; go('look/' + b.dataset.s, true); },
    filter: (b) => { look.f = +b.dataset.f; const x = b.parentElement.scrollLeft; $('#found').innerHTML = lookBody('signs'); const n = $$('.segs')[1]; if (n) n.scrollLeft = x; },
    passed: () => { store.set('passed', true); tap(3); go('', true); },
    copy: async () => {
      const out = { app: 'theory', v: 2 }; KEYS.forEach((k) => { const v = store.get(k, null); if (v != null) out[k] = v; });
      const text = JSON.stringify(out);
      try { await navigator.clipboard.writeText(text); toast('Copied. Paste it into Notes to keep it.'); } catch (_) { openSheet(`<h2 class="t">Copy my progress</h2><p class="sub">Select all of it and copy.</p><textarea readonly>${esc(text)}</textarea>`); }
    },
    paste: () => openSheet('<h2 class="t">Restore progress</h2><p class="sub">Paste your copy here. It replaces what\'s on this phone.</p><textarea id="copy" autocapitalize="off" autocorrect="off" spellcheck="false" aria-label="Your copy"></textarea><div class="actions"><button class="btn" data-do="restore">Restore</button></div>'),
    restore: () => {
      let d = null; try { d = JSON.parse($('#copy').value.trim()); } catch (_) {}
      if (!d || d.app !== 'theory' || typeof d.stats !== 'object') return toast('That isn\'t a copy from Theory');
      KEYS.forEach((k) => { if (d[k] != null) store.set(k, d[k]); else store.del(k); });
      ses = null; readProgress(); setTheme(store.get('theme', 'auto')); closeSheet(true); toast('Progress restored'); go('', true);
    },
    reset: () => ask('Start from zero?', 'This deletes every answer, review and mock exam on this phone. It can\'t be undone.', 'Delete everything', () => {
      ['stats', 'cal', 'pace', 'begin', 'days', 'mocks', 'lastResult', 'exam', 'session', 'last', 'look', 'nums', 'odd', 'passed'].forEach((k) => store.del(k));
      ses = null; readProgress(); go('', true); toast('Everything is cleared');
    }, true)
  };
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-do],[data-go]');
    if (e.target === sheet) return closeSheet();
    if (!b) return;
    if (b.dataset.go != null) { e.preventDefault(); return go(b.dataset.go); }
    if (A[b.dataset.do]) { e.preventDefault(); A[b.dataset.do](b); }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { if ($('.zoom')) return closeZoom(); return closeSheet(); }
    if (/^(input|textarea)$/i.test(e.target.tagName) || !sheet.hidden || e.metaKey || e.ctrlKey || e.altKey) return;
    const n = '123'.indexOf(e.key) >= 0 && e.key ? +e.key - 1 : 'abc'.indexOf(e.key.toLowerCase());
    if (n >= 0 && e.key.length === 1) { const o = $$('button.opt[data-do="answer"],button.opt[data-do="mark"]', view)[n]; if (o) o.click(); }
    else if (e.key === 'Enter' && e.target.tagName !== 'BUTTON' && e.target.tagName !== 'A') { const b = $('.foot:not([hidden]) .btn:last-child', view); if (b) b.click(); }
  });
  document.addEventListener('touchstart', () => {}, { passive: true }); // lets buttons show their pressed look on iPhone
  addEventListener('hashchange', route);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && bank && sheet.hidden && path === '') renderToday(window.scrollY); });

  /* ---------- start ---------- */
  async function load() {
    const get = async (u) => { const r = await fetch(`${u}?v=${VER}`); if (!r.ok) throw new Error(`${u}: ${r.status}`); return r.json(); };
    try { [bank, learn] = await Promise.all([get('data/bank.json'), get('data/learn.json')]); } catch (err) {
      document.body.classList.remove('boot');
      view.innerHTML = `<div class="empty">${SG.warn}<h2>The questions didn't load</h2><p>Check your connection, then try again. After the first time, everything works offline.</p><button class="btn" id="again">Try again</button></div>`;
      $('#again').onclick = () => location.reload();
      return;
    }
    hydrate(); route();
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  }
  load();

  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    const had = !!navigator.serviceWorker.controller, opened = Date.now();
    navigator.serviceWorker.register('sw.js').catch(() => {});
    navigator.serviceWorker.ready.then((r) => setTimeout(() => { if (r.active) r.active.postMessage('pictures'); }, 2500)).catch(() => {});
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      // A new version took over. Load it now only if nothing is in the middle of happening.
      if (had && Date.now() - opened < 8000 && (path === '' || path === null) && sheet.hidden) location.reload();
    });
  }
})();
