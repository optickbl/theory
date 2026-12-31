/* Theory: trainer for the Greek driving theory test, category B. Plain JavaScript, no build step.
   engine.js decides what to ask and when. world.js draws the night drive behind the page. data/learn.json holds the reasons behind every answer. */
(() => {
  'use strict';
  const E = window.Engine, World = window.World, Sound = window.Sound, Leds = window.Leds;
  const VER = '12', DEFAULT_TEST = '2027-01-15';

  /* ---------- storage ---------- */
  const store = {
    get(k, d) { try { const v = localStorage.getItem('theory.' + k); return v == null ? d : JSON.parse(v); } catch (_) { return d; } },
    set(k, v) { try { localStorage.setItem('theory.' + k, JSON.stringify(v)); return true; } catch (_) { return false; } },
    del(k) { try { localStorage.removeItem('theory.' + k); } catch (_) {} }
  };
  const PROGRESS = ['stats', 'cal', 'pace', 'begin', 'days', 'mocks', 'lastResult', 'exam', 'session', 'last', 'look', 'nums', 'odd', 'passed'];
  const KEYS = PROGRESS.concat(['lang', 'test', 'sound', 'motion', 'sky']);

  /* ---------- helpers ---------- */
  const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => [...(r || document).querySelectorAll(s)];
  const view = $('#view'), dock = $('#dock'), sheet = $('#sheet'), toastEl = $('#toast'), root = document.documentElement, body = document.body;
  const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  const count = (n, one, many) => `${n} ${n === 1 ? one : many || one + 's'}`;
  const mmss = (s) => { s = Math.max(0, Math.round(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  const plain = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ς/g, 'σ');
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), pick = (a) => a[Math.floor(Math.random() * a.length)], up1 = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  function toast(m) { toastEl.textContent = m; toastEl.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => toastEl.classList.remove('show'), 2200); }
  function say(t) { $('#say').textContent = t; }
  const vh = () => Math.max(innerHeight, root.clientHeight), safeB = () => parseFloat(getComputedStyle(body).getPropertyValue('--sb')) || 0;

  /* A light tap under the finger: Android's vibrate, or the switch trick on iPhone. */
  function tap(times) {
    const one = () => { try {
      if (navigator.vibrate) { navigator.vibrate(12); return; } if (!matchMedia('(pointer: coarse)').matches) return;
      const l = document.createElement('label'), i = document.createElement('input'); l.setAttribute('aria-hidden', 'true'); l.style.display = 'none'; i.type = 'checkbox'; i.setAttribute('switch', ''); l.appendChild(i); document.head.appendChild(l); l.click(); l.remove();
    } catch (_) {} };
    for (let k = 0; k < (times || 1); k++) setTimeout(one, k * 110);
  }

  /* ---------- the scene ---------- */
  let live = false; // is the 3D scene running
  let calm = store.get('motion', 'full') === 'calm' || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const W = new Proxy({}, { get: (_, k) => (live ? World[k] : k === 'mode' ? '' : () => 0) }); // without the scene every call simply does nothing

  /* ---------- drawings ---------- */
  const ic = (d) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
  const I = {
    today: ic('<path d="M9.4 4 4.2 20.4M14.6 4l5.2 16.4M12 4.4v2.4M12 10.4v3M12 17.2v3.2"/>'), learn: ic('<path d="M10.9 4.3 3.1 17.7a1.3 1.3 0 0 0 1.1 1.9h15.6a1.3 1.3 0 0 0 1.1-1.9L13.1 4.3a1.3 1.3 0 0 0-2.2 0z"/><path d="M12 9.6v4M12 16.4v.05"/>'),
    exam: ic('<path d="M3.4 20.2v-8.4a8.6 8.6 0 0 1 17.2 0v8.4"/><path d="M8.7 20.2v-5.9a3.3 3.3 0 0 1 6.6 0v5.9M2.4 20.2h19.2"/>'), look: ic('<circle cx="10.8" cy="10.8" r="6.6"/><path d="m15.8 15.8 4.8 4.8"/>'),
    gear: ic('<path d="M4 7h9.4M18.6 7H20M4 17h1.4M10.6 17H20"/><circle cx="16" cy="7" r="2.6"/><circle cx="8" cy="17" r="2.6"/>'), x: ic('<path d="M6 6l12 12M18 6 6 18"/>'), back: ic('<path d="M14.6 5 7.8 12l6.8 7"/>'), next: ic('<path d="m9.4 5 6.8 7-6.8 7"/>'), down: ic('<path d="m5.8 9.2 6.2 6.2 6.2-6.2"/>'),
    grid: ic('<rect x="4" y="4" width="6.4" height="6.4" rx="2"/><rect x="13.6" y="4" width="6.4" height="6.4" rx="2"/><rect x="4" y="13.6" width="6.4" height="6.4" rx="2"/><rect x="13.6" y="13.6" width="6.4" height="6.4" rx="2"/>')
  };
  I.play = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.2v13.6a.8.8 0 0 0 1.2.7l11-6.8a.8.8 0 0 0 0-1.4l-11-6.8a.8.8 0 0 0-1.2.7z" fill="currentColor" stroke="none"/></svg>';
  const TICK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5.4 12.6l4.4 4.6 8.8-10"/></svg>', CROSS = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.6 6.6l10.8 10.8M17.4 6.6 6.6 17.4"/></svg>';

  /* ---------- data and progress ---------- */
  let bank, learn, Q = [], R = {}, cal = {}, pace = null, lang = store.get('lang', 'en');
  const byId = new Map(), lessonIds = {}, size = {}, chapterOf = {}, LETTERS = { en: 'ABCD', el: 'ΑΒΓΔ' };
  const testISO = () => store.get('test', DEFAULT_TEST), examDay = () => E.dateNum(testISO()), today = () => E.dayNum(Date.now()), plan = () => E.plan(Q, R, Date.now(), examDay(), store.get('mocks', []));
  const why = (id) => learn.ex[id], lessonOf = (id) => learn.ex[id].k, lessonName = (k) => learn.lessons[k].t;
  const LEVEL = ['Not seen yet', 'Still learning', 'Nearly there', 'Locked in'];
  const dateOf = (iso) => { const d = new Date(iso + 'T12:00:00'); return { wd: d.toLocaleDateString('en-GB', { weekday: 'long' }), dm: `${d.getDate()} ${d.toLocaleDateString('en-GB', { month: 'long' })}`, plate: `THE ${String(d.getDate()).padStart(2, '0')}${String(d.getMonth() + 1).padStart(2, '0')}` }; };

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
    cal = store.get('cal', {}); pace = store.get('pace', null) || { n: [300, 10], r: [140, 10] }; lang = store.get('lang', 'en');
    const b = store.get('begin', null), t = today(); if (b == null || b > t) store.set('begin', t);
  }
  const saveR = () => { if (!store.set('stats', R)) toast('This phone is out of storage. Progress was not saved.'); };
  function markDay() { const d = store.get('days', {}); d[today()] = (d[today()] || 0) + 1; store.set('days', d); }
  /** Write one answer into the records. Only the first answer of a day says how well something is remembered. */
  function record(id, ok) {
    const prev = R[id] || null, now = Date.now();
    if (!prev || prev.l !== today()) { const b = E.bucket(prev), c = cal[b] = cal[b] || [0, 0]; c[0]++; if (ok) c[1]++; store.set('cal', cal); }
    R[id] = E.answer(prev, ok, false, now, examDay()); saveR(); markDay(); return prev;
  }
  function addPace(kind, secs) { if (secs < 2) return; const p = pace[kind]; p[0] += Math.min(secs, 90); p[1]++; if (p[1] > 160) { p[0] /= 2; p[1] /= 2; } store.set('pace', pace); }
  const avg = (k) => pace[k][0] / pace[k][1];
  function minutes(fresh, old) { const m = (fresh * avg('n') + old * avg('r')) / 60; return m < 1.5 ? 'about a minute' : m < 12 ? `about ${Math.round(m)} minutes` : `about ${Math.round(m / 5) * 5} minutes`; }
  function tally(ids) { const n = [0, 0, 0, 0]; ids.forEach((id) => n[E.level(R[id])]++); return { n, total: ids.length, seen: ids.length - n[0], locked: n[3] }; }
  const meter = (t) => `<div class="meter" aria-hidden="true">${[3, 2, 1].map((l) => (t.n[l] ? `<i class="l${l}" style="width:${t.n[l] / t.total * 100}%"></i>` : '')).join('')}</div>`;
  const ring = (t) => { const C = 2 * Math.PI * 20, a = t.seen / t.total, b = t.locked / t.total; return `<span class="ring"><svg viewBox="0 0 46 46" aria-hidden="true"><circle class="bg" cx="23" cy="23" r="20"/>${a ? `<circle class="a" cx="23" cy="23" r="20" stroke-dasharray="${Math.max(.1, a * C)} ${C}"/>` : ''}${b ? `<circle class="b" cx="23" cy="23" r="20" stroke-dasharray="${Math.max(.1, b * C)} ${C}"/>` : ''}</svg>${t.locked}</span>`; };
  function forecast() { const ps = E.slotChances(Q, R, cal, today(), bank.exam.groups); return { ps, score: ps.reduce((a, b) => a + b, 0), pass: E.passChance(ps, bank.exam.maxMistakes), ready: Object.keys(R).length >= 30 }; }
  const isMistake = (id) => R[id] && R[id].w > 0 && R[id].c < 2 && R[id].k < 2;
  const strength = (p) => (p < 0.72 ? 0 : p < 0.82 ? 1 : p < 0.91 ? 2 : p < 0.965 ? 3 : 4), strengths = (f) => f.ps.map(strength), pctText = (p) => (p < 0.01 ? 'under 1%' : p > 0.99 ? 'over 99%' : `about ${Math.round(p * 100)}%`);
  /** The sky follows the likely score: deep night at 18 of 30, the sun over the water at 29. */
  function daylight(ms) { const m = store.get('sky', 'score'); const v = m === 'night' ? 0 : m === 'dawn' ? 1 : store.get('passed', false) ? 1 : clamp((forecast().score - 18.2) / 10.9, 0, 1); W.dawn(Math.pow(v, 1.15), ms); }

  /* ---------- what comes next ---------- */
  function dueList(p) { const t = p.today, w = (id) => (1 - E.chance(R[id], cal, t)) / Math.sqrt(size[byId.get(id).g]); const ids = E.dueIds(Q, R, t).sort((a, b) => w(b) - w(a)); return p.left === 1 ? ids.slice(0, p.due) : ids; }
  function nextLesson() {
    const prog = {}, first = {};
    learn.chapters.forEach((c) => c.k.forEach((k) => { const ids = lessonIds[k], open = ids.filter((id) => !R[id]), g = prog[c.tr] = prog[c.tr] || [0, 0]; g[0] += ids.length - open.length; g[1] += ids.length; if (open.length && !first[c.tr]) first[c.tr] = { key: k, open }; }));
    const tr = Object.keys(first).sort((a, b) => prog[a][0] / prog[a][1] - prog[b][0] / prog[b][1])[0]; return tr ? { key: first[tr].key, ids: chunk(first[tr].open) } : null;
  }
  const chunk = (ids) => (ids.length <= 13 ? ids : ids.slice(0, 10));
  function nextBlock(ahead) {
    const p = plan(), last = store.get('last', {}), due = dueList(p), lesson = p.unseen && (p.newLeft > 0 || ahead) ? nextLesson() : null, justReviewed = last.d === p.today && last.k === 'review';
    if (due.length && !(justReviewed && lesson)) return { kind: 'review', title: 'Review', ids: E.interleave(due.slice(0, 15), lessonOf) };
    if (lesson) return { kind: 'lesson', title: lessonName(lesson.key), key: lesson.key, ids: lesson.ids };
    return p.lap || ahead ? shaky(15) : null;
  }
  function shaky(n) { const ids = E.weakest(Q, R, cal, today(), size, n, true), more = ids.length < 5 ? E.weakest(Q, R, cal, today(), size, n, false) : ids; return more.length ? { kind: 'weak', title: 'Your shakiest questions', ids: E.interleave(more, lessonOf) } : null; }

  /* ---------- pictures ---------- */
  const isPhoto = (n) => (learn.pics[n] || [])[2] === 1, nameOf = (q) => (q.img ? q.img.replace(/\.jpg$/, '') : null), src = (n) => (isPhoto(n) ? `img/${n}.webp` : `signs/${n}.webp`), preload = (id) => { const q = byId.get(id), n = q && nameOf(q); if (!n) return; if (isPhoto(n) || !live) { const im = new Image(); im.src = src(n); } else W.picture(n); };
  const tiles = new Map();
  /** A still of the lamp board, for lists. */
  /** A lamp board picture as a small square tile: cut close to what is lit, with a little glow around it. */
  function ledTile(key) {
    if (tiles.has(key)) return tiles.get(key); const make = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d', { willReadFrequently: w === 64 })]; }, [, x] = make(64, 48), lit = [];
    x.fillStyle = '#000'; x.fillRect(0, 0, 64, 48); x.save(); Leds.draw(key, x, 1.32); x.restore(); const d = x.getImageData(0, 0, 64, 48).data; let x0 = 64, x1 = 0, y0 = 48, y1 = 0;
    for (let j = 0; j < 48; j++) for (let i = 0; i < 64; i++) { const p = (j * 64 + i) * 4, m = Math.max(d[p], d[p + 1], d[p + 2]) / 255; if (m < .2) continue; lit.push([i, j, m, d[p] > d[p + 1] * 2 + 40 ? '255,70,52' : d[p + 1] > d[p] * 1.6 + 40 ? '80,255,140' : '255,186,66']); x0 = Math.min(x0, i); x1 = Math.max(x1, i); y0 = Math.min(y0, j); y1 = Math.max(y1, j); }
    const N = 216, side = Math.max(34, Math.min(64, Math.max(x1 - x0, y1 - y0) + 11)), k = N / side, ox = (x0 + x1 + 1 - side) / 2, oy = (y0 + y1 + 1 - side) / 2, [b, y] = make(N, N), [s, z] = make(24, 24);
    lit.forEach(([i, j, m, c]) => { const px = (i - ox) * k, py = (j - oy) * k; y.fillStyle = `rgba(${c},${m * .45})`; y.fillRect(px, py, k, k); y.fillStyle = `rgba(${c},${m})`; y.beginPath(); y.arc(px + k / 2, py + k / 2, k * .47, 0, 7); y.fill(); });
    z.imageSmoothingQuality = 'high'; z.drawImage(b, 0, 0, 24, 24); y.globalCompositeOperation = 'lighter'; y.globalAlpha = .5; y.imageSmoothingQuality = 'high'; y.drawImage(s, 0, 0, N, N); tiles.set(key, b.toDataURL()); return tiles.get(key);
  }
  const ledPic = (k, cls) => `<span class="led ${cls || ''}"><img src="${ledTile(Leds.of(k))}" alt=""></span>`;
  const picOf = (n, cls) => `<span class="pic ${isPhoto(n) ? 'photo ' : ''}${cls || ''}"><img src="${src(n)}" alt="" loading="lazy" decoding="async"></span>`;
  const lessonPic = (k, cls) => { const n = learn.lessons[k].i[0]; return n ? picOf(n, cls) : ledPic(k, cls); };
  const qPic = (q, cls) => (q.img ? picOf(nameOf(q), cls) : ledPic(lessonOf(q.id), cls));

  /* ---------- pages ---------- */
  const TABS = [['', 'Today', I.today], ['learn', 'Learn', I.learn], ['exam', 'Exam', I.exam], ['look', 'Look up', I.look]];
  let stack = [], scrolls = {}, timer = null, path = null, lastY = 0, page = {}; // page: what the current screen wants to hear about
  const go = (h, replace) => { if (replace) { history.replaceState(null, '', '#/' + h); route(); } else if (location.hash === '#/' + h) route(); else location.hash = '#/' + h; };
  dock.innerHTML = `<span class="pill"></span>${TABS.map(([h, n, i]) => `<a href="#/${h}">${i}<span>${n}</span></a>`).join('')}`;
  function mount(html, o) {
    if (window.Rigs) Rigs.stop(); const q = o || {}; body.classList.toggle('focus', !!q.focus); body.classList.toggle('look', !!q.look); view.style.paddingBottom = ''; if (q.tab != null) body.dataset.tab = q.tab; else delete body.dataset.tab; view.innerHTML = html; if (!q.still) { view.classList.remove('in'); void view.offsetWidth; view.classList.add('in'); }
    if (q.tab != null) { const i = TABS.findIndex((t) => t[0] === q.tab); dock.style.setProperty('--at', i); $$('a', dock).forEach((a, k) => (k === i ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'))); }
    page = q.on || {}; if (!q.keep) window.scrollTo(0, q.y || 0); lastY = window.scrollY; onScroll();
  }
  function onScroll() { lastY = window.scrollY; body.classList.toggle('scrolled', lastY > 8); if (page.scroll) page.scroll(lastY); }
  addEventListener('scroll', onScroll, { passive: true });
  function route() {
    clearInterval(timer); closeSheet(true); closeZoom(); if (!bank) return;
    const h = location.hash.replace(/^#\/?/, ''); let y = 0;
    if (path !== null && path !== h) { scrolls[path] = lastY; if (stack.length > 1 && stack[stack.length - 2] === h) { stack.pop(); y = scrolls[h] || 0; } else stack.push(h); } else if (path === null) stack = [h];
    path = h; const [a, b, c] = h.split('/');
    if (a === 'learn' && b && learn.lessons[b]) return renderLesson(b); if (a === 'learn') return renderLearn(y);
    if (a === 'exam' && b === 'run') return renderExam(); if (a === 'exam' && b === 'result') return renderResult(); if (a === 'exam') return renderExamHome(y);
    if (a === 'look') return renderLook(b, y); if (a === 'q' && byId.has(+b)) return renderDetail(+b, c); if (a === 'go') return renderSession(); if (a === 'drill') return renderDrill(b); if (a === 'hooks') return renderHooks(); return renderToday(y);
  }
  function goBack(fallback) { if (stack.length > 1) history.back(); else go(fallback || '', true); }
  const coverBy = (y) => W.cover(y / (vh() * .62));

  /* ---------- today ---------- */
  function countSign(p, d, passed) {
    const g = passed ? { a: 'You passed', b: 'The driving test is next', n: '', u: '' } : p.left > 1 ? { a: 'Theory test', b: `${d.wd} ${d.dm}`, n: String(p.left), u: 'days' } : p.left === 1 ? { a: 'Theory test', b: `Tomorrow, ${d.dm}`, n: '1', u: 'day' } : p.left === 0 ? { a: 'Theory test', b: `Today, ${d.dm}`, n: '', u: '' } : { a: 'Theory test', b: `It was on ${d.dm}`, n: '', u: '' };
    g.plate = d.plate; const key = JSON.stringify(g); if (countSign.key !== key && live) { countSign.key = key; W.countdown(g); }
  }
  let homeTop = .725;
  function renderToday(y) {
    const p = plan(), d = dateOf(testISO()), passed = store.get('passed', false); countSign(p, d, passed);
    const main = passed ? '<h1>You passed the theory test</h1><p>Everything stays here if you want to look something up.</p>'
      : p.left < 0 ? '<h1>How did it go?</h1><p>With a new date, the plan starts again from what you already know.</p><div class="pair"><button class="go glass" data-do="settings">New date</button><button class="go green" data-do="passed">I passed</button></div>'
      : p.left === 0 ? '<h1>It\'s test day</h1><p>A short warm-up, then stop. You\'ve done the work.</p><div class="pair"><button class="go glass" data-go="hooks">Memory lines</button><button class="go" data-do="warmup">Warm up</button></div>' : planCard(p);
    mount(`<section class="first"><header class="head"><button class="round" data-do="settings" aria-label="Settings">${I.gear}</button></header><div class="plan">${live ? '' : `<p style="margin-bottom:8px">${p.left > 0 && !passed ? `${count(p.left, 'day')} to ${d.wd} ${d.dm}` : ''}</p>`}${main}</div></section>
      <section class="more">${p.left >= 0 && !passed ? scoreCard() + dayStrip(p, d) : ''}<h2 class="h2">More practice</h2><div class="rows">${practiceRows(p)}</div></section>`, { tab: '', y, on: { scroll: coverBy } });
    const now = $('.day.now'); if (now) now.parentElement.scrollLeft = now.offsetLeft - 90;
    if (!y) homeTop = $('.plan', view).getBoundingClientRect().top / sceneH(); W.home({ top: clamp(homeTop, .5, .8) }); daylight(2200);
  }
  function planCard(p) {
    const b = nextBlock(), running = store.get('session', null), part = p.total ? clamp(p.done / p.total, 0, 1) * 100 : 0;
    if (running && !running.over) return `<h1>${esc(running.title)}</h1><p>You stopped with ${count(running.ids.length - running.i, 'question')} to go.</p><div class="meter"><i class="go2" style="width:${running.i / running.ids.length * 100}%"></i></div><div class="pair" style="margin-top:0"><button class="go glass" data-do="drop">Drop it</button><button class="go" data-do="resume">Carry on</button></div>`;
    if (!b) {
      const t = p.today + 1, left = p.left - 1, dueT = Q.filter((q) => R[q.id] && R[q.id].u <= t).length, learnDays = left > E.REVIEW_DAYS ? left - E.REVIEW_DAYS : Math.max(1, left - 1), newT = p.unseen ? Math.ceil(p.unseen / learnDays) : 0;
      const what = [newT ? `${newT} new` : '', dueT ? `${left === 1 ? Math.min(200, dueT) : dueT} to review` : ''].filter(Boolean).join(' and ');
      return `<h1>Done for today</h1><p>${left < 1 ? 'Everything is ready. Sleep well, you know this.' : what ? `Sleep is when this settles. Tomorrow: ${what}.` : 'Sleep is when this settles.'}</p><div class="meter"><i class="l3" style="width:100%"></i></div><button class="go glass" data-do="ahead">Do a bit more</button>`;
    }
    const head = [p.newLeft ? `${p.newLeft} new` : '', p.due ? `${p.due} to review` : '', !p.newLeft && !p.due ? `${p.lap} shaky ones to fix` : ''].filter(Boolean).join(', ');
    return `<h1>${head}</h1><p>${up1(minutes(p.newLeft, p.due + p.lap))}. ${p.done ? 'Next' : 'First'}: ${esc(b.kind === 'lesson' ? b.title : b.kind === 'review' ? `${b.ids.length} to review` : 'your shakiest')}.</p>${p.done ? `<div class="meter" role="img" aria-label="${p.done} of ${p.total} done today"><i class="go2" style="width:${part}%"></i></div>` : ''}<button class="go" data-do="start">${p.done ? 'Continue' : 'Start'}</button>`;
  }
  function scoreCard() {
    const f = forecast(), seen = Object.keys(R).length;
    if (!f.ready) return `<a class="panel" href="#/exam"><div class="score"><div class="t" style="grid-column:1/-1"><b>Your likely score</b><span>It shows up here after 30 answers. ${30 - seen} to go.${live ? ' The sky gets lighter as it climbs.' : ''}</span></div></div><div class="dials">${Array.from({ length: 30 }, (_, i) => `<i class="${i < seen ? 'on' : ''}"></i>`).join('')}</div></a>`;
    const s = Math.floor(f.score + .25);
    return `<a class="panel" href="#/exam"><div class="score"><b class="n">${s}</b><div class="t"><b>of 30, if the test were today</b><span>${s >= 29 ? 'That\'s a pass.' : `29 is a pass, ${29 - s} more to go.`}${live ? ' The sky gets lighter as this climbs.' : ''}</span></div></div><div class="dials" role="img" aria-label="${s} of 30">${Array.from({ length: 30 }, (_, i) => { const v = f.score - i; return `<i class="${i === 28 ? 'goal ' : ''}${v >= 1 ? 'on' : v > 0 ? 'half' : ''}"${v > 0 && v < 1 ? ` style="--h:${Math.round(v * 100)}%"` : ''}></i>`; }).join('')}</div></a>`;
  }
  function dayStrip(p, d) {
    const days = store.get('days', {}), end = examDay(), from = Math.max(store.get('begin', p.today), p.today - 6), n = Math.min(end - from, 44), cells = [];
    for (let i = 0; i <= n; i++) { const day = from + i, dt = new Date(day * E.DAY), last = day === end; cells.push(`<div class="day${days[day] ? ' done' : ''}${day === p.today ? ' now' : ''}${last ? ' end' : ''}">${last ? 'Test' : dt.toLocaleDateString('en-GB', { weekday: 'short', timeZone: 'UTC' })}<b>${dt.getUTCDate()}</b><i></i></div>`); }
    return `<h2 class="h2">${p.left === 1 ? 'One day to go' : p.left === 0 ? 'Today' : `${p.left} days to go`}</h2><div class="week">${cells.join('')}</div>`;
  }
  function practiceRows(p) {
    const wrong = Q.filter((q) => isMistake(q.id)).length, any = p.seen > 0, row = (act, im, t, s) => `<button class="row" data-do="${act}">${picOf(im)}<span class="t"><b>${t}</b><span>${s}</span></span>${I.next}</button>`;
    return [
      p.mockDue && !p.mockToday && !store.get('exam', null) ? `<a class="row" href="#/exam">${picOf('c181')}<span class="t"><b>Take a mock exam today</b><span>30 questions, up to 35 minutes</span></span>${I.next}</a>` : '',
      p.left >= 0 && p.left <= 3 && any ? `<a class="row" href="#/hooks">${picOf('c049')}<span class="t"><b>Memory lines</b><span>One line for each question you find hardest</span></span>${I.next}</a>` : '',
      row('mistakes', 'c118', 'Your mistakes', wrong ? `${count(wrong, 'question')} to fix` : 'Nothing to fix right now'), row('lookalikes', 'c159', 'Look-alike signs', 'Tell apart the ones people mix up'), row('numbers', 'c160', 'Numbers to know', 'Limits, distances and times'), row('quick', 'c090', 'Quick ten', any ? 'Your ten shakiest questions' : 'Ten from all over the test')
    ].join('');
  }

  /* ---------- learn ---------- */
  const TRACK = { a: 'Signs', b: 'Rules of the road', c: 'You and the car' };
  function fan(c) {
    const pics = [], seen = new Set(); c.k.forEach((k) => learn.lessons[k].i.forEach((n) => { if (!isPhoto(n) && pics.length < 3 && !seen.has(k)) { seen.add(k); pics.push(picOf(n)); } }));
    c.k.forEach((k) => { const g = Leds.of(k); if (pics.length < 3 && !seen.has(k) && !seen.has(g)) { seen.add(g); pics.push(ledPic(k)); } }); return `<span class="fan" aria-hidden="true">${pics.join('')}</span>`;
  }
  function renderLearn(y) {
    const all = tally(Q.map((q) => q.id)), nl = nextLesson(), open = store.get('open', null); let html = '', tr = '';
    if (nl) { const l = learn.lessons[nl.key], n = l.i.find((x) => !isPhoto(x)) || l.i[0], t = tally(lessonIds[nl.key]);
      html += `<a class="panel upnext" href="#/learn/${nl.key}">${n ? `<span class="art${isPhoto(n) ? ' photo' : ''}"><img src="${src(n)}" alt=""></span>` : ledPic(nl.key, 'art')}<div><h2>${esc(l.t)}</h2><p>${t.seen ? `${t.seen} of ${count(t.total, 'question')} seen` : count(t.total, 'question')}</p></div><span class="go">${t.seen ? 'Go on' : 'Next lesson'}</span></a>`; }
    learn.chapters.forEach((c, i) => {
      if (c.tr !== tr) { tr = c.tr; html += `<h2 class="h2">${TRACK[tr]}</h2>`; } const t = tally(c.k.flatMap((k) => lessonIds[k])), isOpen = open === i;
      html += `<section class="chap${isOpen ? ' open' : ''}" data-ch="${i}"><button data-do="chapter" aria-expanded="${isOpen}">${fan(c)}<span class="t"><b>${esc(c.t)}</b><span>${t.locked === t.total ? 'All locked in' : t.seen ? `${t.seen} of ${t.total} seen` : count(t.total, 'question')}</span></span>${ring(t)}</button><div class="in"><div>${isOpen ? lessonRows(c) : ''}</div></div></section>`;
    });
    mount(`<header class="learn-top"><h1 class="title">Learn</h1><p class="sub num">${all.locked} of ${all.total} locked in, ${all.seen} seen</p></header><div style="height:14px"></div>${meter(all)}<p class="small sub" style="margin-top:10px">Locked in means right on two different days.</p>${html}`, { tab: 'learn', y, on: { scroll: coverBy } });
    W.bay(); daylight(1200);
  }
  const lessonRows = (c) => c.k.map((k) => { const t = tally(lessonIds[k]); return `<a class="row" href="#/learn/${k}">${lessonPic(k)}<span class="t"><b>${esc(lessonName(k))}</b><span>${t.locked === t.total ? 'Locked in' : t.seen === t.total ? 'All seen' : t.seen ? `${t.seen} of ${t.total} seen` : count(t.total, 'question')}</span></span>${t.locked === t.total ? '<i class="lv l3"></i>' : I.next}</a>`; }).join('');
  const strip = (l, cur, skip) => { const pics = l.i.filter((n) => !skip || !Rigs.J[n]); return pics.length > (skip ? 0 : 1) || (pics.length && isPhoto(pics[0])) ? `<div class="strip">${pics.map((n) => `<button class="${isPhoto(n) ? 'photo' : ''}" data-do="${isPhoto(n) ? 'zoom' : 'show'}" data-n="${n}" data-src="${src(n)}"${isPhoto(n) ? '' : ` aria-pressed="${n === cur}"`} aria-label="${isPhoto(n) ? 'Enlarge picture' : 'Show this sign'}"><img src="${src(n)}" alt=""></button>`).join('')}</div>` : ''; };
  const lessonBody = (k) => { const l = learn.lessons[k]; return `<ul class="points">${l.p.map((x) => `<li>${esc(x)}</li>`).join('')}</ul><div class="hook"><span>${esc(l.h)}</span></div>`; };
  function lessonBlock(k) {
    const ids = lessonIds[k], open = ids.filter((id) => !R[id]); if (open.length) return { kind: 'lesson', key: k, title: lessonName(k), ids: chunk(open) };
    const t = today(), v = (id) => 1 - E.chance(R[id], cal, t); return { kind: 'again', key: k, title: lessonName(k), ids: E.shuffle(ids.slice().sort((a, b) => v(b) - v(a)).slice(0, 15)) };
  }
  const flatPic = (d) => (live || !d ? '' : `<div class="flatpic">${d.kind === 'sign' ? `<img src="signs/${d.name}.webp" alt="">` : `<span class="led"><img src="${ledTile(d.key)}" alt=""></span>`}</div>`);
  function renderLesson(k) {
    const l = learn.lessons[k], ids = lessonIds[k], t = tally(ids), b = lessonBlock(k), first = l.i.find((n) => !isPhoto(n)), d = first ? { kind: 'sign', name: first } : { kind: 'led', key: Leds.of(k) }, H = sceneH(), rig = window.Rigs && Rigs.has(k), tall = rig && Rigs.tall(k), top = tall ? Math.min(350, Math.round(H * .42)) : 270;
    mount(`<div class="bar"><button class="round" data-do="back" data-to="learn" aria-label="Back">${I.back}</button></div><article class="quiz lesson-body"><div class="space"></div>${flatPic(d)}<h1 class="title" style="font-size:33px;margin-bottom:14px">${esc(l.t)}</h1>${tall ? '' : strip(l, first)}${rig ? Rigs.html(k) : ''}${tall ? strip(l, first, true) : ''}${lessonBody(k)}<h2 class="h2">In this lesson</h2><div class="rows">${ids.map((id) => qRow(byId.get(id))).join('')}</div></article>
      <div class="foot"><div><button class="go" data-do="lesson" data-k="${k}">${b.kind === 'lesson' ? `${t.seen ? 'Continue with' : 'Practise'} ${count(b.ids.length, 'question')}` : 'Practise again'}</button></div></div>`, { focus: true, on: { scroll: slideBy } });
    $('.space', view).style.height = `${barH() + top}px`; $('.quiz', view).style.setProperty('--space', `${barH() + top}px`);
    if (rig) { sceneKey = ''; Sound.play('drive'); Rigs.start(k, view, (barH() + top) / H); } else scene(`l:${k}`, d, { ...signBox(d, barH(), barH() + top), veil: (barH() + top) / H });
  }
  const GENERIC = /^(what (does|do) (this|these|the) .{0,40}(sign|signs|mean|show|indicate)|what is the meaning|τι (σημαίνει|δηλώνει|δείχνει|σημαίνουν))/i;
  /** One question in a list. The answer shows too, except for questions that are still ahead. */
  function qRow(q, open) { const lv = E.level(R[q.id]), ans = open || lv ? q[lang].a[q.c] : '', only = ans && GENERIC.test(q[lang].q) && q.img; return `<a class="row" href="#/q/${q.id}">${qPic(q)}<span class="t"><span class="q">${esc(only ? ans : q[lang].q)}</span>${ans && !only ? `<span>${esc(ans)}</span>` : ''}</span>${lv ? `<i class="lv l${lv}" title="${LEVEL[lv]}"></i>` : ''}</a>`; }

  /* ---------- where the scene puts things ---------- */
  const sceneH = () => $('#world').clientHeight || vh(), barH = () => { const b = $('.bar'); return b ? b.offsetHeight : 60; }, slideBy = (y) => W.slide(y / sceneH());
  const stageOf = (q) => (!q.img ? { kind: 'led', key: Leds.of(lessonOf(q.id)) } : isPhoto(nameOf(q)) ? null : { kind: 'sign', name: nameOf(q) });
  /** The largest a sign can be between two heights on the screen. */
  function signBox(d, top, bottom) {
    if (!d) return {}; const H = sceneH(), w = Math.min(view.clientWidth || 402, 560); let sw = 1.08, sh = .86;
    if (d.kind === 'sign') { const c = live && World.cuts && World.cuts.size[d.name]; if (c) { const m = Math.max(c[0], c[1]); sw = c[0] / m; sh = c[1] / m; } else sw = sh = 1; }
    const px = Math.min((bottom - top - 10) * .95 / sh, w * .80 / sw, 330); return { y: (top + bottom) / 2 / H, size: px / H };
  }
  let sceneKey = '';
  function scene(key, d, o) { const same = sceneKey === key && (W.mode === 'pov' || W.mode === 'tpov'); sceneKey = key; if (same) W.stage(o); else { if (W.mode === 'home') Sound.play('go'); else Sound.play('drive'); W.ask(d, o); } }

  /* ---------- a question and its reasons ---------- */
  const FIXED = /^(yes|no|ναι|οχι|όχι|νο)\.?$/i, LABEL = /^\W*((traffic sign|vehicles?|drawing|course|sign)\b.{0,16}|both vehicles|all three vehicles|either course|none\b.*|\(?[A-ZΑ-Ω\d]\)?|\d( and \d|(-\d)+))\W*$/i;
  const keepOrder = (q) => q.en.a.some((a) => FIXED.test(a.trim())) || q.en.a.every((a) => LABEL.test(a.trim()));
  function orderFor(q) { const o = q.en.a.map((_, i) => i); return R[q.id] && !keepOrder(q) ? E.shuffle(o) : o; }
  const tongue = () => `<button class="tongue" data-do="lang" aria-label="Question language: ${lang === 'en' ? 'English' : 'Greek'}. Switch.">${lang === 'en' ? 'Ελληνικά' : 'English'}</button>`;
  function shot(q, open) { const n = nameOf(q); if (!n || !isPhoto(n)) return ''; const d = learn.pics[n], film = open && window.Rigs && Rigs.scene(q.id); return `<button class="shot${film ? ' film' : ''}" data-f="shot" data-do="${film ? 'theatre' : 'zoom'}" data-src="${src(n)}" data-r="${d[1] / d[0]}" aria-label="${film ? 'Watch it play out' : 'Enlarge picture'}"><img src="${src(n)}" width="${d[0]}" height="${d[1]}" alt="Picture for this question" decoding="async">${film ? PLAY : ''}</button>`; }
  const PLAY = `<span class="playpill">${I.play}Watch it play out</span>`;
  const askLine = (q) => `<h2 class="ask${q[lang].q.length > 118 ? ' long' : ''}" data-f="ask"${lang === 'el' ? ' lang="el"' : ''}>${esc(q[lang].q)}</h2>`;
  /** how: ask (tap to answer), told (answered), exam (tap to mark), read (everything open) */
  function options(q, order, how, chosen) {
    const e = why(q.id), L = q[lang].a;
    return `<div class="opts">${order.map((i, pos) => {
      const k = `<span class="k">${LETTERS[lang][pos]}</span>`, text = `<b>${esc(L[i])}</b>`, f = `data-f="o${i}"`, r = how === 'told' ? ' reveal' : '';
      if (how === 'ask') return `<button class="opt" ${f} data-do="answer" data-i="${i}">${k}<span class="tx">${text}</span></button>`;
      if (how === 'exam') return `<button class="opt${chosen === i ? ' sel' : ''}" data-do="mark" data-i="${i}" aria-pressed="${chosen === i}">${k}<span class="tx">${text}</span></button>`;
      if (i === q.c) return `<div class="opt right" ${f}><span class="k">${TICK}</span><span class="tx">${text}<span class="why${r}">${esc(e.w)}</span></span></div>`;
      if (i === chosen) return `<div class="opt wrong" ${f}><span class="k">${CROSS}</span><span class="tx">${text}<span class="why${r}">${esc(e.x[i])}</span></span></div>`;
      if (how === 'read') return `<div class="opt other">${k}<span class="tx">${text}<span class="why">${esc(e.x[i])}</span></span></div>`;
      return `<button class="opt other" ${f} data-do="whynot" data-t="${esc(e.x[i])}">${k}<span class="tx">${text}</span><span class="wn">Why not?</span></button>`;
    }).join('')}</div>`;
  }
  function extras(q, quiet) {
    const e = why(q.id);
    return `<div class="after${quiet ? '' : ' reveal'}"><div class="hook"><span>${esc(e.h)}</span></div>${e.t ? `<div class="aside"><b>Odd wording</b>${esc(e.t)}</div>` : ''}${q.note ? `<div class="aside"><b>The law has changed, the test hasn't</b>${esc(up1(q.note.en.replace(/^Current law: ?/, '')))}</div>` : ''}<button class="rule" data-do="peek" data-k="${e.k}"><span>Lesson: ${esc(lessonName(e.k))}</span>${I.next}</button></div>`;
  }
  /** Plain words for the strange English in the official questions. Each one shows a few times, then steps back. */
  let oddRx = null;
  function oddWords(q, countIt) {
    if (lang !== 'en') return ''; oddRx = oddRx || learn.words.map(([rx, w, m]) => [new RegExp(rx, 'i'), w, m]);
    const text = q.en.q + ' ' + q.en.a.join(' '), seen = store.get('odd', {}), hits = oddRx.filter(([rx, w]) => rx.test(text) && (seen[w] || 0) < 5).slice(0, 3);
    if (countIt && hits.length) { hits.forEach(([, w]) => { seen[w] = (seen[w] || 0) + 1; }); store.set('odd', seen); }
    return hits.length ? `<p class="odd">${hits.map(([, w, m]) => `<b>${esc(w)}</b>: ${esc(m)}`).join('<br>')}</p>` : '';
  }
  const laneOf = (n, f) => `<div class="lane${n > 22 ? ' tight' : ''}" role="img" aria-label="Progress">${Array.from({ length: n }, (_, i) => `<i class="${f(i)}"></i>`).join('')}</div>`;

  /** The words sit at the bottom, near the thumb. Whatever is left above them belongs to the scene. */
  function fit(q, told) {
    const art = $('.quiz', view), sp = $('.space', art), tx = $('.text', art), pic = $('.shot', art), foot = $('.foot', view), H = vh(), top = barH(), pad = foot && !foot.hidden ? foot.offsetHeight + 6 : Math.max(safeB(), 16) + 14, room = H - tx.offsetHeight - pad, SH = sceneH(); view.style.paddingBottom = `${pad}px`;
    if (pic) {
      const r = +pic.dataset.r, w = art.clientWidth, h = clamp(room - top - 24, told ? 128 : 170, Math.min(w * r, H * .43)); sp.style.height = `${Math.max(top + 6, room - h - 18)}px`; pic.style.height = `${h}px`; pic.style.width = `${Math.min(w, h / r)}px`; return { veil: (sp.offsetHeight + h * .55) / SH };
    }
    const s = clamp(room, top + (told ? 128 : 168), H * .66); sp.style.height = `${s}px`; art.style.setProperty('--space', `${s}px`); return { ...signBox(stageOf(q), top, s - 6), veil: s / SH };
  }
  /** Blocks glide from where they were to where they are. */
  function glide(change, ms) {
    const was = new Map($$('[data-f]', view).map((e) => [e.dataset.f, e.getBoundingClientRect()])); change(); if (calm) return;
    $$('[data-f]', view).forEach((e) => { const a = was.get(e.dataset.f); if (!a) return; const b = e.getBoundingClientRect(), dx = a.left - b.left, dy = a.top - b.top, k = e.dataset.f === 'shot' && b.width ? a.width / b.width : 1; if (Math.abs(dy) < 1 && Math.abs(dx) < 1) return; e.style.transformOrigin = '0 0'; e.animate([{ transform: `translate(${dx}px,${dy}px) scale(${k})` }, { transform: 'none' }], { duration: ms || 480, easing: 'cubic-bezier(.2,.9,.25,1)' }).onfinish = () => { e.style.transformOrigin = ''; }; });
  }
  /** Moving on: the old words fly past, the new ones come up the road. */
  function passBy() {
    if (calm) return; const H = vh(); ['.quiz .text', '.quiz .shot'].forEach((s) => { const t = $(s, view); if (!t) return; const r = t.getBoundingClientRect(), g = t.cloneNode(true); g.setAttribute('aria-hidden', 'true'); Object.assign(g.style, { position: 'fixed', left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px`, margin: 0, zIndex: 5, pointerEvents: 'none', transformOrigin: `50% ${H * .36 - r.top}px` }); body.appendChild(g); g.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(1.5)' }], { duration: 300, easing: 'cubic-bezier(.45,0,.9,.55)', fill: 'forwards' }).onfinish = () => g.remove(); setTimeout(() => g.remove(), 500); });
  }
  function comeUp(first) {
    if (calm) return; const H = vh(), d = first ? 380 : 170; ['.quiz .shot', '.quiz .text'].forEach((s) => { const t = $(s, view); if (!t) return; const r = t.getBoundingClientRect(); t.style.transformOrigin = `50% ${H * .36 - r.top}px`; t.animate([{ opacity: 0, transform: `scale(${s.endsWith('shot') ? .22 : .80})` }, { opacity: 1, transform: 'none' }], { duration: s.endsWith('shot') ? 720 : 560, delay: d, easing: 'cubic-bezier(.16,.86,.28,1)', fill: 'backwards' }); });
  }

  /* ---------- a practice block ---------- */
  let ses = null, shownAt = 0;
  const saveS = () => store.set('session', ses);
  function startBlock(b) {
    if (!b || !b.ids.length) { toast('Nothing to practise here yet'); return; }
    ses = { kind: b.kind, key: b.key || null, title: b.title, ids: b.ids.slice(), base: b.ids.length, i: 0, log: [], ord: {}, cur: null, from: path && path !== 'go' ? path : '' }; saveS(); go('go');
  }
  function renderSession(moving) {
    ses = ses || store.get('session', null); if (!ses) return go('', true); if (ses.over) return renderBlockEnd();
    const q = byId.get(ses.ids[ses.i]); if (!q || !learn.ex[q.id]) { store.del('session'); ses = null; return go('', true); }
    const told = !!ses.cur, again = ses.i >= ses.base, sameKey = sceneKey === `s:${ses.i}:${q.id}`, first = !sameKey && !moving; if (!ses.ord[ses.i]) { ses.ord[ses.i] = orderFor(q); saveS(); }
    const lane = laneOf(ses.ids.length, (i) => (i === ses.i ? 'now' : ses.log[i] === 1 ? 'ok' : ses.log[i] === 0 ? 'bad' : ses.log[i] === 2 ? 'fix' : ''));
    mount(`<div class="bar"><button class="round" data-do="leave" aria-label="Stop for now">${I.x}</button>${lane}${tongue()}</div>
      <article class="quiz"><div class="space"></div>${flatPic(stageOf(q))}${shot(q, told)}<div class="text"><p class="kind" data-f="kind">${again ? 'One more time' : esc(ses.title)}</p>${askLine(q)}${told ? '' : oddWords(q, ses.oddAt !== ses.i)}<div id="answers">${told ? options(q, ses.ord[ses.i], 'told', ses.cur.a) + extras(q) : options(q, ses.ord[ses.i], 'ask')}</div></div></article>
      <div class="foot"${told ? '' : ' hidden'}><div>${told ? footer() : ''}</div></div>`, { focus: true, still: true, on: { scroll: slideBy, size: () => { W.stage(fit(q, !!ses.cur), 0); } } });
    const box = fit(q, told); if (!sameKey) comeUp(first); scene(`s:${ses.i}:${q.id}`, stageOf(q), box);
    if (!told) { ses.oddAt = ses.i; shownAt = Date.now(); preload(ses.ids[ses.i + 1]); }
  }
  const footer = () => `${ses.cur.ok ? '<button class="go glass" data-do="guessed">I guessed</button>' : ''}<button class="go" data-do="next">Continue</button>`;
  function answer(i) {
    if (!ses || ses.cur) return; const q = byId.get(ses.ids[ses.i]), ok = i === q.c, was = E.level(R[q.id]), prev = record(q.id, ok);
    ses.cur = { a: i, ok, prev, at: Date.now() }; ses.log[ses.i] = ok ? 1 : 0; if (!ok && ses.ids.filter((x) => x === q.id).length < 3) ses.ids.push(q.id); saveS(); tap(ok ? 1 : 2);
    let box; glide(() => {
      const odd = $('.odd', view), sh = $('.shot', view); if (odd) odd.remove(); if (sh && window.Rigs && Rigs.scene(q.id)) { sh.dataset.do = 'theatre'; sh.classList.add('film'); sh.insertAdjacentHTML('beforeend', PLAY); sh.setAttribute('aria-label', 'Watch it play out'); } $('#answers').innerHTML = options(q, ses.ord[ses.i], 'told', i) + extras(q);
      const foot = $('.foot', view); foot.hidden = false; foot.classList.add('up'); $('div', foot).innerHTML = footer(); window.scrollTo(0, 0); box = fit(q, true);
    });
    const dash = $$('.lane i', view)[ses.i]; if (dash) dash.className = ok ? 'ok' : 'bad'; W.verdict(ok); W.stage(box, 520); Sound.play(ok ? (was < 3 && E.level(R[q.id]) === 3 ? 'lock' : 'right') : 'wrong'); say(ok ? 'Right' : 'Wrong');
  }
  function nextQuestion(guessed) {
    if (!ses || !ses.cur) return; const id = ses.ids[ses.i];
    if (guessed) { R[id] = E.answer(ses.cur.prev, true, true, ses.cur.at, examDay()); saveR(); ses.log[ses.i] = 2; if (ses.ids.filter((x) => x === id).length < 2) ses.ids.push(id); }
    if (shownAt) addPace(ses.cur.prev ? 'r' : 'n', (Date.now() - shownAt) / 1000); ses.cur = null; ses.i++; passBy();
    if (ses.i >= ses.ids.length) { ses.over = true; store.set('last', { d: today(), k: ses.kind }); saveS(); return renderBlockEnd(); }
    saveS(); renderSession(1);
  }
  const missRow = (q, line, chosen) => `<a class="miss" href="#/q/${q.id}${chosen != null ? '/' + chosen : ''}">${qPic(q)}<span class="m"><b>${esc(q[lang].q)}</b>${line}</span></a>`;
  function renderBlockEnd() {
    const first = ses.log.slice(0, ses.base), right = first.filter((x) => x === 1).length, missed = [...new Set(ses.ids.slice(0, ses.base).filter((_, i) => first[i] !== 1))].map((id) => byId.get(id));
    const p = plan(), nb = p.left > 0 ? nextBlock() : null, dayDone = p.left > 0 && !nb, planned = p.total > 0 && p.left > 0; sceneKey = '';
    mount(`<section class="outro"><h1 class="num">${right}<small>of ${ses.base}</small></h1><h2>${missed.length ? 'right first time' : ses.base === 1 ? 'Right first time' : 'All right, first time'}</h2><p>${missed.length ? `${missed.length === 1 ? 'The one you missed comes' : 'The ones you missed come'} back tomorrow.` : 'They come back in a few days, just before you\'d forget them.'}</p>
      ${planned ? `<div class="split"><span>${dayDone ? 'Today\'s plan is done' : 'Today'}</span><span class="num">${Math.min(p.done, p.total)} of ${p.total}</span></div><div class="meter"><i class="${dayDone ? 'l3' : 'go2'}" style="width:${clamp(p.done / p.total, 0, 1) * 100}%"></i></div>` : ''}</section>
      ${missed.length ? `<h2 class="h2">Worth another look</h2><section class="rows">${missed.map((q) => missRow(q, `<span>${esc(why(q.id).h)}</span>`)).join('')}</section>` : ''}
      <div class="foot"><div>${nb ? `<button class="go glass" data-do="home">Stop</button><button class="go" data-do="start">${nb.kind === 'review' ? 'Next: review' : 'Next block'}</button>` : '<button class="go" data-do="home">Back to Today</button>'}</div></div>`, { focus: true, on: { scroll: (y) => { W.slide(y / sceneH()); } } });
    W.rest({ veil: .50 }); daylight(2600); Sound.play('done', 200); if (dayDone) tap(3);
  }

  /* ---------- exam ---------- */
  function renderExamHome(y) {
    const f = forecast(), mocks = store.get('mocks', []), ex = store.get('exam', null), last = store.get('lastResult', null), left = ex ? bank.exam.minutes * 60 - (Date.now() - ex.start) / 1000 : 0, s = Math.floor(f.score + .25), green = strengths(f).filter((k) => k === 4).length;
    if (ex && left <= 0) return finishExam(true);
    mount(`<section class="exam-first"><header><h1 class="title">Exam</h1></header><div>
        ${f.ready ? `<div class="odds"><b class="n">${s}<small>of 30</small></b><span class="p"><b>${f.pass < .01 ? 'Under 1%' : f.pass > .99 ? 'Over 99%' : Math.round(f.pass * 100) + '%'}</b><span>chance of passing,<br>if it were today</span></span></div>` : `<div class="plan"><h1>Thirty lamps, thirty questions</h1><p>Each lamp is one question of the test. Turn them all green. Your likely score shows up after ${30 - Object.keys(R).length} more answers.</p></div>`}
        ${ex ? `<button class="go" data-go="exam/run">Continue the mock exam</button><p class="small sub" style="text-align:center;margin-top:12px">${mmss(left)} left on the clock</p>` : '<button class="go" data-do="mock">Start a mock exam</button><p class="small sub" style="text-align:center;margin-top:12px">30 questions, 35 minutes, one mistake allowed</p>'}</div></section>
      <h2 class="h2">The 30 lamps</h2><p class="sub" style="margin:-4px 0 16px">The test draws one question from each of these groups. ${green ? `${green} of 30 are green.` : 'Tap one to see what\'s in it.'}</p>
      <div class="lampgrid">${bank.exam.groups.map((g, i) => `<button class="s${strength(f.ps[i])}" data-do="slot" data-g="${g}" aria-label="Group ${g}, ${esc(learn.slots[g])}">${g}</button>`).join('')}</div>
      <div class="legend"><span>Shaky</span><i class="s0"></i><i class="s1"></i><i class="s2"></i><i class="s3"></i><i class="s4"></i><span>Solid</span></div>
      ${mocks.length ? `<h2 class="h2">Mock exams</h2><section class="panel"><div class="scores">${mocks.slice(-7).map((m) => `<div class="c${m.pass ? ' p' : ''}"><b class="num">${m.score}</b><i style="height:${m.score / 30 * 80}px"></i><span>${new Date(m.d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</span></div>`).join('')}</div>${last ? '<a class="link" href="#/exam/result" style="display:inline-block;margin-top:12px">See the last one</a>' : ''}</section>` : ''}
      <h2 class="h2">On the day</h2><section class="panel"><ul class="facts"><li><b>30 questions in 35 minutes.</b> 29 right is a pass, 28 is not.</li><li>You can take it in Greek, English, Albanian or Russian. Ask your driving school which one you're booked for.</li><li>Some official answers are older than the law. <b>The test still wants 50 km/h</b> as the limit in towns.</li><li>If it goes wrong, you can sit it again after seven days.</li></ul></section>`, { tab: 'exam', y, on: { scroll: coverBy } });
    if (W.mode !== 'tunnel') Sound.play('lamps', 250); W.tunnel(strengths(f), f.ready ? f.pass : 0);
  }
  function slotSheet(g) {
    const ids = Q.filter((q) => q.g === g).map((q) => q.id), t = tally(ids), i = bank.exam.groups.indexOf(g), f = forecast();
    openSheet(`<h2 class="t1">${esc(learn.slots[g])}</h2><p class="sub">Question ${g} of the test is one of these ${ids.length}. ${t.seen ? `You'd get it right ${pctText(f.ps[i])} of the time.` : 'You haven\'t seen any of them yet.'}</p><div style="height:16px"></div>${meter(t)}<p class="small sub" style="margin-top:10px">${t.locked} locked in, ${t.seen} of ${ids.length} seen</p><div class="acts"><button class="go" data-do="group" data-g="${g}">Practise this group</button></div><h2 class="h2">What's in it</h2><div class="rows">${ids.map((id) => qRow(byId.get(id))).join('')}</div>`);
  }
  function startGroup(g) { const ids = Q.filter((q) => q.g === g).map((q) => q.id), t = today(), v = (id) => (R[id] ? (R[id].l === t ? 0 : 1 - E.chance(R[id], cal, t)) : .9); startBlock({ kind: 'group', title: learn.slots[g], ids: E.interleave(ids.slice().sort((a, b) => v(b) - v(a)).slice(0, 12), lessonOf) }); }
  function startMock() { const ids = bank.exam.groups.map((g) => pick(Q.filter((q) => q.g === g)).id); store.set('exam', { ids, ans: ids.map(() => null), start: Date.now(), cur: 0 }); go('exam/run'); }
  function renderExam(moving) {
    clearInterval(timer); const ex = store.get('exam', null); if (!ex) return go('exam', true); const limit = bank.exam.minutes * 60, left = () => limit - (Date.now() - ex.start) / 1000; if (left() <= 0) return finishExam(true);
    const q = byId.get(ex.ids[ex.cur]), n = ex.ids.length, lastOne = ex.cur === n - 1, key = `x:${ex.cur}:${q.id}`, same = sceneKey === key;
    mount(`<div class="bar"><button class="round" data-do="quit" aria-label="Leave the exam">${I.x}</button><span class="time${left() < 300 ? ' low' : ''}" id="clock">${mmss(left())}</span><button class="round" data-do="overview" aria-label="All 30 questions">${I.grid}</button></div>
      <article class="quiz"><div class="space"></div>${flatPic(stageOf(q))}${shot(q)}<div class="text"><div class="split" style="align-items:center;margin-bottom:8px"><p class="kind num" style="margin:0">Question ${ex.cur + 1} of ${n}</p>${tongue()}</div>${askLine(q)}<div id="answers">${options(q, q.en.a.map((_, i) => i), 'exam', ex.ans[ex.cur])}</div></div></article>
      <div class="foot"><div>${ex.cur ? '<button class="go glass" data-do="turn" data-by="-1">Back</button>' : ''}${lastOne ? '<button class="go green" data-do="hand">Hand in</button>' : '<button class="go" data-do="turn" data-by="1">Next</button>'}</div></div>`, { focus: true, still: true, on: { scroll: slideBy, size: () => W.stage(fit(q, false), 0) } });
    const box = fit(q, false); if (!same) comeUp(!moving); scene(key, stageOf(q), { ...box, tunnel: 1 }); W.lights(ex.ans.map((a, i) => (a != null ? -1 : i === ex.cur ? 2 : -3)), 0); preload(ex.ids[ex.cur + 1]);
    timer = setInterval(() => { const el = $('#clock'); if (!el) return clearInterval(timer); const l = left(); el.textContent = mmss(l); el.classList.toggle('low', l < 300); if (l <= 0) { clearInterval(timer); finishExam(true); } }, 1000);
  }
  function editExam(f) { const ex = store.get('exam', null); if (!ex) return; f(ex); store.set('exam', ex); return ex; }
  function finishExam(late) {
    clearInterval(timer); const ex = store.get('exam', null); if (!ex) return go('exam', true); let score = 0;
    ex.ids.forEach((id, k) => { const q = byId.get(id), ok = ex.ans[k] === q.c; if (ok) score++; if (ex.ans[k] != null) record(id, ok); });
    const pass = ex.ids.length - score <= bank.exam.maxMistakes, secs = Math.min(bank.exam.minutes * 60, Math.round((Date.now() - ex.start) / 1000)), d = Date.now();
    store.set('lastResult', { ids: ex.ids, ans: ex.ans, score, pass, secs, d }); store.set('mocks', store.get('mocks', []).concat({ d, score, pass, secs }).slice(-200)); store.del('exam'); if (late) toast('Time is up'); renderResult.fresh = true; go('exam/result', true);
  }
  function renderResult() {
    const r = store.get('lastResult', null); if (!r) return go('exam', true); const fresh = renderResult.fresh; renderResult.fresh = false; sceneKey = '';
    const items = r.ids.map((id, k) => ({ q: byId.get(id), a: r.ans[k] })).filter((x) => x.q), wrong = items.filter((x) => x.a !== x.q.c), blank = wrong.filter((x) => x.a == null).length;
    mount(`<div class="bar"><button class="round" data-go="exam" aria-label="Close">${I.x}</button></div><section class="outro"><h1 class="num">${r.score}<small>of ${r.ids.length}</small></h1><h2>${r.pass ? 'Passed' : 'Not a pass yet'}</h2><p>${r.pass ? 'That would be a pass on the real test.' : `The real test needs 29, so ${count(29 - r.score, 'more right answer')}. The red lamps are the ones you missed.`} You took ${Math.max(1, Math.round(r.secs / 60))} of 35 minutes${blank ? ` and left ${blank} blank` : ''}.</p></section>
      ${wrong.length ? `<h2 class="h2">What went wrong</h2><section class="rows">${wrong.map((x) => missRow(x.q, `<span class="no">${x.a == null ? 'You left it blank' : esc(x.q[lang].a[x.a])}</span><span class="ok">${esc(x.q[lang].a[x.q.c])}</span>`, x.a)).join('')}</section>` : ''}
      <div class="foot"><div>${wrong.length ? `<button class="go" data-do="fixmock">Practise ${wrong.length === 1 ? 'the mistake' : `these ${wrong.length}`}</button>` : '<button class="go" data-go="">Back to Today</button>'}</div></div>`, { focus: true, on: { scroll: slideBy } });
    if (r.pass) { if (fresh && W.mode === 'tpov') { W.lights(r.ids.map(() => 4), 500); W.arrive(); } else { W.rest({ veil: .5 }); W.dawn(1, 600); } } else W.tunnel(r.ids.map((id, k) => (r.ans[k] === byId.get(id).c ? -1 : 0)), .2, { veil: .52 });
    if (fresh) { Sound.play(r.pass ? 'pass' : 'fail', 300); tap(r.pass ? 3 : 1); }
  }

  /* ---------- look up ---------- */
  let look = { q: '', f: 0 }, browse = [];
  const SIGN_CH = ['Danger', 'Banned', 'You must', 'Priority', 'Information', 'Lights and lines'];
  function signList() {
    const all = Q.filter((q) => q.img && !isPhoto(nameOf(q)) && chapterOf[lessonOf(q.id)] < 6), shown = look.f ? all.filter((q) => chapterOf[lessonOf(q.id)] === look.f - 1) : all, order = {}, once = new Set(); learn.chapters.flatMap((c) => c.k).forEach((k, i) => { order[k] = i; });
    return shown.sort((a, b) => order[lessonOf(a.id)] - order[lessonOf(b.id)] || a.id - b.id).filter((q) => !once.has(q.img) && once.add(q.img));
  }
  function renderLook(seg, y) {
    const s = ['signs', 'numbers', 'words'].includes(seg) ? seg : 'signs';
    mount(`<div class="shelf"><label class="find">${I.look}<input id="find" type="search" placeholder="Search all questions" value="${esc(look.q)}" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="search" aria-label="Search all questions"></label><div id="segs"></div></div><div id="found"></div>`, { tab: 'look', look: true, still: true, on: { scroll: (v) => { W.scroll(v); W.cover2(v); }, size: () => wallUp(0) } });
    const paint = (ms) => {
      const typing = look.q.trim().length > 1; $('#segs').innerHTML = typing ? '' : `<div class="segs">${[['signs', 'Signs'], ['numbers', 'Numbers'], ['words', 'Exam words']].map(([k, t]) => `<button data-do="seg" data-s="${k}" aria-pressed="${s === k}">${t}</button>`).join('')}</div>${s === 'signs' ? `<div class="chips">${['All', ...SIGN_CH].map((t, i) => `<button data-do="filter" data-f="${i}" aria-pressed="${look.f === i}">${t}</button>`).join('')}</div>` : ''}`;
      if (typing) $('#found').innerHTML = results(look.q); else if (s === 'numbers') $('#found').innerHTML = numbersList(); else if (s === 'words') $('#found').innerHTML = wordsList(); else { browse = signList(); $('#found').innerHTML = `<div class="wall">${browse.map((q, i) => `<button data-do="sign" data-i="${i}" aria-label="${esc(q.en.a[q.c])}">${live ? '' : `<img src="${src(nameOf(q))}" alt="" loading="lazy">`}</button>`).join('')}</div>`; }
      if (!typing && s === 'signs') wallUp(ms); else W.room([], 300);
    };
    paint(live ? 700 : 0); page.paint = paint; if (y) window.scrollTo(0, y);
    $('#find').addEventListener('input', (e) => { look.q = e.target.value; paint(300); window.scrollTo(0, 0); });
  }
  function wallUp(ms) {
    if (!live) return; const cells = $$('.wall button'), yy = window.scrollY; if (!cells.length) return; const a = cells[0].getBoundingClientRect(), b = cells[Math.min(1, cells.length - 1)].getBoundingClientRect(), s = a.width, x0 = a.left + s / 2, y0 = a.top + yy + s / 2, dx = b.left - a.left || s;
    W.room(browse.map((q, i) => ({ name: nameOf(q), x: x0 + (i % 4) * dx, y: y0 + Math.floor(i / 4) * s, s: s * .92, level: E.level(R[q.id]) })), ms); W.scroll(yy); W.torch(innerWidth * .5, vh() * .46, innerWidth * .56, 1);
  }
  const numbersList = () => `<p class="sub" style="margin-top:22px">These come up again and again. The town limit is really 30 now, but the test still says 50.</p>${learn.numbers.map((g) => `<h2 class="h2">${esc(g.t)}</h2><ul class="nums">${g.i.map(([v, u, w]) => (g.s === 'ring' ? `<li class="ring2"><b${v.length > 2 ? ' class="l"' : ''}>${esc(v)}</b><span>${esc(w)}</span></li>` : `<li><b>${esc(v)}${u ? `<small>${esc(u)}</small>` : ''}</b><span>${esc(w)}</span></li>`)).join('')}</ul>`).join('')}`;
  const wordsList = () => `<p class="sub" style="margin:22px 0 14px">The official English is a rough translation from Greek. This is what it means.</p><section class="panel" style="padding:6px 20px"><ul class="words">${learn.words.slice().sort((a, b) => a[1].localeCompare(b[1])).map(([, w, m]) => `<li><b>${esc(w)}</b><span>${esc(m)}</span></li>`).join('')}</ul></section>`;
  let index = null;
  function results(text) {
    index = index || bank.questions.map((q) => [q, plain([q.en.q, ...q.en.a, q.el.q, ...q.el.a, lessonName(lessonOf(q.id)), why(q.id).w, why(q.id).h].join(' ')), plain(q.en.q + ' ' + q.el.q)]);
    const words = plain(text).split(/\s+/).filter(Boolean), hits = index.filter(([, t]) => words.every((w) => t.includes(w))).sort((a, b) => words.filter((w) => b[2].includes(w)).length - words.filter((w) => a[2].includes(w)).length);
    if (!hits.length) return '<div class="empty"><h2>Nothing found</h2><p>Try one word, like "roundabout" or "tyres". Greek works too.</p></div>';
    return `<p class="sub" style="margin:24px 0 12px">${count(hits.length, 'question')}${hits.length > 60 ? ', showing the first 60' : ''}</p><div class="rows">${hits.slice(0, 60).map(([q]) => qRow(q, true)).join('')}</div>`;
  }
  /** One question with everything open. The sign can be turned with a finger. */
  function renderDetail(id, chosen) {
    const q = byId.get(id), e = R[id], lv = E.level(e), at = browse.findIndex((x) => x.id === id), walk = at >= 0 && stack.length > 1 && /^look/.test(stack[stack.length - 2]); let when = '';
    if (lv && bank.exam.groups.includes(q.g)) { const n = e.u - today(); when = n <= 0 ? ', due today' : n === 1 ? ', back tomorrow' : `, back in ${n} days`; }
    mount(`<div class="bar"><button class="round" data-do="back" data-to="look" aria-label="Back">${I.back}</button><span style="flex:1"></span>${tongue()}</div><article class="quiz"><div class="space"></div>${flatPic(stageOf(q))}${shot(q, true)}<div class="text">${askLine(q)}${options(q, q.en.a.map((_, i) => i), 'read', chosen != null && chosen !== '' ? +chosen : undefined)}${extras(q, true)}<p class="src">${LEVEL[lv]}${when}. Official question ${q.id}${bank.exam.groups.includes(q.g) ? `, group ${q.g}` : ', not used in the test'}.</p></div></article>
      ${walk ? `<div class="foot"><div><button class="go glass" data-do="walk" data-by="-1"${at ? '' : ' disabled'} aria-label="Previous sign">${I.back}</button><button class="go" data-do="walk" data-by="1"${at < browse.length - 1 ? '' : ' disabled'}>Next sign</button></div></div>` : ''}`, { focus: true, still: true, on: { scroll: slideBy, size: () => W.stage(fit(q, true), 0) } });
    const box = fit(q, false), d = stageOf(q), key = `q:${id}`, from = renderDetail.box; renderDetail.box = null;
    if (from && live && d && d.kind === 'sign') { sceneKey = key; W.pick(d.name, from, box); $('.quiz .text', view).animate([{ opacity: 0, transform: 'translateY(40px)' }, { opacity: 1, transform: 'none' }], { duration: calm ? 1 : 520, delay: calm ? 0 : 160, easing: 'cubic-bezier(.16,.86,.28,1)', fill: 'backwards' }); } else { if (sceneKey !== key) comeUp(W.mode !== 'pov'); scene(key, d, box); }
  }

  /* ---------- memory lines for the last days ---------- */
  function renderHooks() {
    const ids = E.weakest(Q, R, cal, today(), size, 40, false); sceneKey = '';
    mount(`<div class="bar"><button class="round" data-do="back" data-to="" aria-label="Back">${I.back}</button></div><div style="height:${70}px"></div><h1 class="title">Memory lines</h1><p class="sub" style="margin:8px 0 20px">Your ${ids.length} shakiest questions, one line each. Cover the line, say it, check it.</p><section class="rows">${ids.map((id) => missRow(byId.get(id), `<span>${esc(why(id).h)}</span>`)).join('')}</section>`, { focus: true, on: { scroll: coverBy } }); W.bay();
  }

  /* ---------- drills: look-alikes and numbers ---------- */
  let drill = null;
  const weightedPick = (n, len, log) => { const w = Array.from({ length: len }, (_, i) => { const [r, x] = log[i] || [0, 0]; return (x + 1.2) / (r + x + 1.2) + (r + x ? 0 : .6); }), out = []; while (out.length < Math.min(n, len)) { let r = Math.random() * w.reduce((a, b) => a + b, 0), i = 0; while ((r -= w[i]) > 0 && i < len - 1) i++; if (w[i] > 0) { out.push(i); w[i] = 0; } } return out; };
  function startDrill(type) {
    const log = store.get(type, {});
    if (type === 'look') drill = { type, i: 0, ok: [], items: weightedPick(10, learn.look.length, log).map((s) => { const o = E.shuffle(learn.look[s].map((_, i) => i)); return { k: s, o, t: pick(o) }; }) };
    else { const flat = learn.numbers.flatMap((g) => g.i.map((x) => ({ g: g.t, x }))); drill = { type, i: 0, ok: [], flat, items: weightedPick(12, flat.length, log).map((k) => ({ k })) }; }
    drill.pick = null; const h = 'drill/' + (type === 'look' ? 'signs' : 'numbers'); sceneKey = ''; if (path === h) renderDrill(null); else go(h);
  }
  /** Where each of two to four signs stands on the screen, as shares of the free space. */
  const SPOTS = { 1: [[.5, .5, 1]], 2: [[.27, .5, .92], [.73, .5, .92]], 3: [[.27, .27, .62], [.73, .27, .62], [.5, .75, .62]], 4: [[.27, .27, .62], [.73, .27, .62], [.27, .75, .62], [.73, .75, .62]] };
  function renderDrill(_, moving) {
    if (!drill) return go('', true); if (drill.i >= drill.items.length) return renderDrillEnd(); const it = drill.items[drill.i], done = drill.pick != null, bar = `<div class="bar"><button class="round" data-do="home" aria-label="Stop">${I.x}</button>${laneOf(drill.items.length, (i) => (i === drill.i && !done ? 'now' : drill.ok[i] === true ? 'ok' : drill.ok[i] === false ? 'bad' : ''))}</div>`, foot = done ? '<div class="foot up"><div><button class="go" data-do="drillnext">Continue</button></div></div>' : '<div class="foot" hidden><div></div></div>';
    if (drill.type === 'look') {
      const set = learn.look[it.k], H = vh(), SH = sceneH(), n = it.o.length, sp = SPOTS[n];
      mount(`${bar}<article class="quiz duel"><div class="space"></div><div class="text"><p class="kind">${done ? (it.t === drill.pick ? 'Right' : 'Not that one') : 'Which sign means this?'}</p><h2 class="ask" style="margin:0">${esc(set[it.t][1])}</h2></div></article>${foot}`, { focus: true, still: true });
      const art = $('.quiz', view), space = $('.space', view), top = barH() + 6, s = H - $('.text', art).offsetHeight - (Math.max(safeB(), 16) + 92), w = art.clientWidth, vw = innerWidth, area = s - top; space.style.height = `${s}px`;
      space.innerHTML = it.o.map((i, k) => { const [cx, cy, sz] = sp[k], ww = n === 1 ? w : w / 2 - 5, hh = n > 2 ? area / 2 - 6 : area, cls = done ? (i === it.t ? ' right' : i === drill.pick ? ' wrong' : '') : ''; return `<${done ? 'div' : 'button'} class="hit${cls}" ${done ? '' : `data-do="drill" data-i="${i}"`} aria-label="Sign ${k + 1}" style="left:${cx * w - ww / 2 + (n === 3 && k === 2 ? 0 : 0)}px;top:${top + cy * area - hh / 2}px;width:${ww}px;height:${hh}px">${live ? '' : `<img src="signs/${set[i][0]}.webp" alt="">`}${done ? `<span class="cap reveal">${esc(set[i][1])}</span>` : ''}</${done ? 'div' : 'button'}>`; }).join('');
      const list = it.o.map((i, k) => { const [cx, cy, sz] = sp[k], bx = signBox({ kind: 'sign', name: set[i][0] }, 0, (n > 2 ? area / 2 : area) - (done ? 44 : 14)), lim = vw * .40 / SH, c = live && World.cuts.size[set[i][0]], m = c ? Math.max(...c) : 1, wn = c ? c[0] / m : 1; return { name: set[i][0], x: (art.getBoundingClientRect().left + cx * w) / vw, y: (top + cy * area - (done ? 16 : 0)) / SH, size: Math.min(bx.size, lim / wn), dim: done && i !== it.t ? (i === drill.pick ? .5 : .28) : 1 }; });
      if (done) W.group(list, true); else { Sound.play(W.mode === 'home' ? 'go' : 'drive'); W.askMany(list, { veil: s / SH }); } if (!done) comeUp(!moving);
    } else {
      const { g, x: [v, u, w, choices] } = drill.flat[it.k];
      mount(`${bar}<article class="quiz"><div class="space"></div>${flatPic({ kind: 'led', key: 'gauge' })}<div class="text"><p class="kind">${esc(g)}</p><h2 class="ask">${esc(w)}</h2><div class="tiles">${choices.map((c) => { const cls = done ? (c === v ? ' right' : c === drill.pick ? ' wrong' : ' dim') : ''; return done ? `<div class="tile num${cls}">${esc(c)}</div>` : `<button class="tile num" data-do="drill" data-i="${esc(c)}">${esc(c)}</button>`; }).join('')}</div></div></article>${foot}`, { focus: true, still: true });
      const art = $('.quiz', view), H = vh(), s = clamp(H - $('.text', art).offsetHeight - (Math.max(safeB(), 16) + 92), barH() + 150, H * .62), d = { kind: 'text', a: '?', b: u || '' }; $('.space', art).style.height = `${s}px`; art.style.setProperty('--space', `${s}px`); const key = `n:${drill.i}:${it.k}`;
      if (!done) comeUp(!moving); scene(key, d, { ...signBox({ kind: 'led' }, barH(), s - 6), veil: s / sceneH() }); if (done) W.word(v, u || '', drill.pick === v ? '#2f4' : '#f22');
    }
  }
  function drillAnswer(v) {
    if (!drill || drill.pick != null) return; const it = drill.items[drill.i], ok = drill.type === 'look' ? +v === it.t : v === drill.flat[it.k].x[0]; drill.pick = drill.type === 'look' ? +v : v; drill.ok[drill.i] = ok;
    const log = store.get(drill.type, {}), e = log[it.k] = log[it.k] || [0, 0]; e[ok ? 0 : 1]++; store.set(drill.type, log); markDay(); tap(ok ? 1 : 2); renderDrill(); W.verdict(ok); Sound.play(ok ? 'right' : 'wrong'); say(ok ? 'Right' : 'Wrong');
  }
  function renderDrillEnd() {
    const right = drill.ok.filter(Boolean).length, n = drill.items.length, type = drill.type, bad = drill.items.filter((_, i) => !drill.ok[i]); sceneKey = '';
    const rows = bad.map((it) => { if (type === 'nums') { const { g, x: [v, u, w] } = drill.flat[it.k]; return `<div class="miss" style="align-items:center;padding-left:18px"><span class="m"><b>${esc(w)}</b><span>${esc(g)}</span></span><b class="num">${esc(v)}${u ? ' ' + esc(u) : ''}</b></div>`; } const [im, m] = learn.look[it.k][it.t]; return `<div class="miss" style="align-items:center">${picOf(im)}<span class="m"><b>${esc(m)}</b></span></div>`; }).join('');
    mount(`<section class="outro"><h1 class="num">${right}<small>of ${n}</small></h1><h2>${bad.length ? 'right' : 'Nothing got past you'}</h2>${bad.length ? '<p>The ones you missed show up more often next time.</p>' : ''}</section>${bad.length ? `<h2 class="h2">Worth another look</h2><section class="rows">${rows}</section>` : ''}<div class="foot"><div><button class="go glass" data-do="home">Stop</button><button class="go" data-do="${type === 'look' ? 'lookalikes' : 'numbers'}">Go again</button></div></div>`, { focus: true, on: { scroll: slideBy } }); W.rest({ veil: .5 }); Sound.play('done', 200);
  }

  /* ---------- sheet and zoom ---------- */
  let sheetFrom = null, sheetT = 0;
  function openSheet(html) {
    clearTimeout(sheetT); sheetFrom = document.activeElement; sheet.innerHTML = `<div class="veil" data-do="close"></div><div class="body" role="dialog" aria-modal="true"><div class="grab"></div><button class="round shut" data-do="close" aria-label="Close">${I.x}</button>${html}</div>`; sheet.hidden = false; body.style.overflow = 'hidden'; void sheet.offsetWidth; sheet.classList.add('on');
    const p = $('.body', sheet); let y0 = null, y1 = 0, t0 = 0;
    const start = (e) => { if (p.scrollTop > 0 && !e.target.closest('.grab')) return; y0 = e.touches[0].clientY; y1 = 0; t0 = Date.now(); }, move = (e) => { if (y0 == null) return; const d = e.touches[0].clientY - y0; if (d <= 0 || (p.scrollTop > 0 && !y1)) { if (!y1) return; } y1 = Math.max(0, d); sheet.classList.add('drag'); p.style.transform = `translateY(${y1}px)`; $('.veil', sheet).style.opacity = String(1 - y1 / p.offsetHeight); if (e.cancelable && y1 > 4) e.preventDefault(); };
    const end = () => { if (y0 == null) return; const v = y1 / Math.max(1, Date.now() - t0); y0 = null; sheet.classList.remove('drag'); $('.veil', sheet).style.opacity = ''; if (y1 > p.offsetHeight * .3 || (v > .55 && y1 > 30)) closeSheet(); else p.style.transform = ''; y1 = 0; };
    p.addEventListener('touchstart', start, { passive: true }); p.addEventListener('touchmove', move, { passive: false }); p.addEventListener('touchend', end); p.addEventListener('touchcancel', end);
  }
  function closeSheet(now) {
    if (sheet.hidden) return; const p = $('.body', sheet); sheet.classList.remove('on'); if (p) p.style.transform = ''; body.style.overflow = ''; const off = () => { sheet.hidden = true; sheet.innerHTML = ''; }; clearTimeout(sheetT); if (now || calm) off(); else sheetT = setTimeout(off, 460); if (!now && sheetFrom && sheetFrom.isConnected) sheetFrom.focus({ preventScroll: true });
  }
  const sheetOpen = () => sheet.classList.contains('on');
  function ask(title, text, yes, act, red) { openSheet(`<h2 class="t1">${esc(title)}</h2><p class="sub">${esc(text)}</p><div class="acts"><button class="go${red ? ' red' : ''}" data-do="yes">${esc(yes)}</button><button class="go glass" data-do="close">Keep going</button></div>`); ask.act = act; }
  /** A picture up close: pinch, drag, double tap. */
  function openZoom(u) {
    closeZoom(); const z = document.createElement('div'); z.className = 'zoom'; z.setAttribute('role', 'dialog'); z.setAttribute('aria-label', 'Picture'); z.innerHTML = `<img src="${esc(u)}" alt="" draggable="false"><button class="round" aria-label="Close picture">${I.x}</button>`; body.appendChild(z);
    const im = $('img', z), pts = new Map(); let s = 1, x = 0, y = 0, last = 0, moved = 0, g = null; const put = () => { im.style.transform = `translate(${x}px,${y}px) scale(${s}) translate(-50%,-50%)`; }; put();
    const at = () => { const a = [...pts.values()]; return a.length > 1 ? { x: (a[0].x + a[1].x) / 2, y: (a[0].y + a[1].y) / 2, d: Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y) } : { x: a[0].x, y: a[0].y, d: 0 }; }, ox = () => innerWidth / 2, oy = () => innerHeight / 2;
    const zoomTo = (n, px, py) => { const k = clamp(n, 1, 6) / s; x = (px - ox()) - (px - ox() - x) * k; y = (py - oy()) - (py - oy() - y) * k; s *= k; if (s <= 1.01) { s = 1; x = y = 0; } put(); };
    z.addEventListener('pointerdown', (e) => { if (e.target.closest('button')) return; z.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); g = at(); moved = 0; });
    z.addEventListener('pointermove', (e) => { if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); const n = at(); if (g) { moved += Math.abs(n.x - g.x) + Math.abs(n.y - g.y); if (g.d && n.d) zoomTo(s * n.d / g.d, n.x, n.y); if (s > 1 || g.d) { x += n.x - g.x; y += n.y - g.y; put(); } else { y += n.y - g.y; put(); z.style.background = `rgba(2,3,7,${.94 - Math.min(.6, Math.abs(y) / 500)})`; } } g = n; });
    const up = (e) => { pts.delete(e.pointerId); g = pts.size ? at() : null; if (pts.size) return; if (s === 1 && Math.abs(y) > 110) return closeZoom(); if (s === 1) { y = x = 0; z.style.background = ''; put(); } if (moved < 8) { const t = Date.now(); if (t - last < 300) { zoomTo(s > 1 ? 1 : 2.6, e.clientX, e.clientY); last = 0; } else last = t; } };
    z.addEventListener('pointerup', up); z.addEventListener('pointercancel', up); $('button', z).onclick = closeZoom; $('button', z).focus({ preventScroll: true });
  }
  const closeZoom = () => $$('.zoom').forEach((z) => z.remove());

  /* ---------- settings ---------- */
  function settings() {
    const seg = (act, cur, list) => `<div class="segs">${list.map(([v, t]) => `<button data-do="${act}" data-l="${v}" aria-pressed="${cur === v}">${t}</button>`).join('')}</div>`, sw = (act, on, t, s) => `<button class="line" role="switch" data-do="${act}" aria-checked="${on}"><b>${t}${s ? `<small>${s}</small>` : ''}</b><span class="switch"></span></button>`;
    openSheet(`<h2 class="t1">Settings</h2>
      <div class="set"><label class="line"><b>Test date</b><input type="date" id="date" value="${esc(testISO())}"></label><div class="line"><b>Questions in</b>${seg('setlang', lang, [['en', 'English'], ['el', 'Ελληνικά']])}</div></div>
      <div class="set">${sw('sound', store.get('sound', true), 'Sound', 'Follows the ring switch')}${sw('motion', !(store.get('motion', 'full') === 'calm'), 'Motion', 'Driving, flashes and camera moves')}${sw('three', store.get('three', true) !== false, '3D scene', 'Off saves battery')}${live ? `<div class="line"><b>Sky<small>Lighter as your score climbs</small></b>${seg('sky', store.get('sky', 'score'), [['score', 'Score'], ['night', 'Night'], ['dawn', 'Dawn']])}</div><button class="line" data-do="film"><b>Play the opening again</b></button>` : ''}</div>
      <div class="set"><button class="line" data-do="copy"><b>Copy my progress</b></button><button class="line" data-do="paste"><b>Restore progress from a copy</b></button><button class="line" data-do="reset"><b style="color:#FF7C80">Start from zero</b></button></div>
      <p class="src">Questions, answers and pictures: the official question bank of the Greek Ministry of Transport. The reasons and memory lines were written for this app and are not official. The stars and the moon are tonight's, over Athens. Progress stays on this phone.</p>`);
    $('#date').addEventListener('change', (e) => { if (!/^\d{4}-\d\d-\d\d$/.test(e.target.value)) return; store.set('test', e.target.value); store.del('passed'); store.set('begin', today()); toast('Plan updated'); refresh(); });
  }
  const refresh = () => { const y = window.scrollY; if (path === '') renderToday(y); else if (path === 'exam') renderExamHome(y); };

  /* ---------- everything you can tap ---------- */
  const press = (b) => $$('button', b.parentElement).forEach((x) => x.setAttribute('aria-pressed', x === b));
  const A = {
    settings, close: () => closeSheet(), back: (b) => goBack(b.dataset.to),
    home: () => { store.del('session'); ses = null; drill = null; sceneKey = ''; go(''); },
    start: () => { const b = nextBlock(); if (!b) return go(''); store.del('session'); ses = null; sceneKey = ''; if (b.kind === 'lesson') { const l = '#/learn/' + b.key; if (location.hash === l) route(); else location.hash = l; } else startBlock(b); },
    ahead: () => { const b = nextBlock(true); if (!b) return; if (b.kind === 'lesson') go('learn/' + b.key); else startBlock(b); },
    resume: () => { ses = store.get('session', null); sceneKey = ''; go('go'); }, drop: () => { store.del('session'); ses = null; renderToday(window.scrollY); }, warmup: () => startBlock(shaky(15)),
    quick: () => { const b = shaky(10); startBlock(b && b.ids.length >= 5 ? { ...b, title: 'Quick ten' } : { kind: 'quick', title: 'Quick ten', ids: E.shuffle(Q.map((q) => q.id)).slice(0, 10) }); },
    mistakes: () => { const t = today(), ids = Q.map((q) => q.id).filter(isMistake).sort((a, b) => (R[a].l === t) - (R[b].l === t) || E.chance(R[a], cal, t) - E.chance(R[b], cal, t)); if (!ids.length) return toast('No mistakes to fix right now'); startBlock({ kind: 'mistakes', title: 'Your mistakes', ids: E.interleave(ids.slice(0, 15), lessonOf) }); },
    lookalikes: () => startDrill('look'), numbers: () => startDrill('nums'), drill: (b) => drillAnswer(b.dataset.i), drillnext: () => { passBy(); drill.i++; drill.pick = null; renderDrill(0, 1); },
    chapter: (b) => {
      const sec = b.closest('.chap'), i = +sec.dataset.ch, open = !sec.classList.contains('open'), inn = $('.in > div', sec); $$('.chap.open').forEach((x) => { if (x !== sec) { x.classList.remove('open'); $('button', x).setAttribute('aria-expanded', 'false'); } });
      if (open && !inn.innerHTML) inn.innerHTML = lessonRows(learn.chapters[i]); void sec.offsetWidth; sec.classList.toggle('open', open); b.setAttribute('aria-expanded', open); store.set('open', open ? i : null); Sound.play('tap');
      if (open) setTimeout(() => { const top = sec.getBoundingClientRect().top; if (top < 70 || top > vh() * .5) window.scrollBy({ top: top - 90, behavior: calm ? 'auto' : 'smooth' }); }, calm ? 0 : 240);
    },
    show: (b) => { press(b); const n = b.dataset.n; Sound.play('drive'); W.ask({ kind: 'sign', name: n }, { ...signBox({ kind: 'sign', name: n }, barH(), barH() + 270), veil: (barH() + 270) / sceneH() }); window.scrollTo({ top: 0, behavior: calm ? 'auto' : 'smooth' }); if (!live) { const f = $('.flatpic img'); if (f) f.src = `signs/${n}.webp`; } },
    lesson: (b) => startBlock(lessonBlock(b.dataset.k)), peek: (b) => { const k = b.dataset.k; if (sheetOpen() || /^q\//.test(path)) { closeSheet(true); go('learn/' + k); return; } const l = learn.lessons[k]; openSheet(`<h2 class="t1">${esc(l.t)}</h2>${l.i.length ? `<div class="strip" style="margin-top:12px">${l.i.map((n) => `<button class="${isPhoto(n) ? 'photo' : ''}" data-do="zoom" data-src="${src(n)}" aria-label="Enlarge picture"><img src="${src(n)}" alt=""></button>`).join('')}</div>` : ''}${lessonBody(k)}`); },
    sign: (b) => { const i = +b.dataset.i, q = browse[i]; if (!q) return; const r = b.getBoundingClientRect(), H = sceneH(); renderDetail.box = { x: (r.left + r.width / 2) / innerWidth, y: (r.top + r.height / 2) / H, size: r.width * .86 / H }; Sound.play('tap'); tap(1); go('q/' + q.id); },
    walk: (b) => { const i = browse.findIndex((x) => x.id === +path.split('/')[1]) + +b.dataset.by; if (!browse[i]) return; passBy(); history.replaceState(null, '', '#/q/' + browse[i].id); path = 'q/' + browse[i].id; stack[stack.length - 1] = path; renderDetail(browse[i].id); },
    answer: (b) => answer(+b.dataset.i), whynot: (b) => { glide(() => { const w = document.createElement('span'); w.className = 'why reveal'; w.textContent = b.dataset.t; $('.tx', b).appendChild(w); $('.wn', b).remove(); b.removeAttribute('data-do'); }, 320); },
    next: () => nextQuestion(false), guessed: () => nextQuestion(true), leave: () => { if (ses && !ses.i && !ses.cur) { store.del('session'); ses = null; } sceneKey = ''; go(''); },
    lang: () => { lang = lang === 'en' ? 'el' : 'en'; store.set('lang', lang); if (path === 'exam/run') renderExam(1); else if (/^q\//.test(path)) renderDetail(+path.split('/')[1], path.split('/')[2]); else renderSession(1); }, setlang: (b) => { lang = b.dataset.l; store.set('lang', lang); press(b); },
    sound: (b) => { const v = !store.get('sound', true); store.set('sound', v); Sound.set(v); b.setAttribute('aria-checked', v); Sound.play('right'); }, motion: (b) => { const v = store.get('motion', 'full') === 'calm'; store.set('motion', v ? 'full' : 'calm'); calm = !v; W.calm(calm); body.classList.toggle('calm', calm); b.setAttribute('aria-checked', v); },
    three: (b) => { const v = store.get('three', true) === false; store.set('three', v); store.del('gl'); b.setAttribute('aria-checked', v); setTimeout(() => location.reload(), 350); }, sky: (b) => { store.set('sky', b.dataset.l); press(b); daylight(1800); }, film: () => { closeSheet(true); go('', true); film(); },
    zoom: (b) => openZoom(b.dataset.src), mock: () => { sceneKey = ''; startMock(); }, mark: (b) => { const i = +b.dataset.i, ex = editExam((e) => { e.ans[e.cur] = i; }); if (!ex) return; $$('.opt', view).forEach((x) => { const on = x === b; x.classList.toggle('sel', on); x.setAttribute('aria-pressed', on); }); tap(1); Sound.play('tap'); const d = ex.ans.map((a, k) => (a != null ? -1 : k === ex.cur ? 2 : -3)); W.lights(d, 0); },
    turn: (b) => { passBy(); editExam((e) => { e.cur = clamp(e.cur + +b.dataset.by, 0, e.ids.length - 1); }); renderExam(1); }, jump: (b) => { passBy(); editExam((e) => { e.cur = +b.dataset.n; }); closeSheet(true); renderExam(1); },
    overview: () => { const ex = store.get('exam', null); if (!ex) return; const left = ex.ans.filter((a) => a == null).length; openSheet(`<h2 class="t1">${left ? `${left} left to answer` : 'All 30 answered'}</h2><div class="grid30">${ex.ids.map((_, i) => `<button data-do="jump" data-n="${i}" class="${ex.ans[i] != null ? 'a' : ''}${i === ex.cur ? ' c' : ''}">${i + 1}</button>`).join('')}</div><button class="go green" data-do="hand">Hand in</button>`); },
    hand: () => { const ex = store.get('exam', null); if (!ex) return; const left = ex.ans.filter((a) => a == null).length; closeSheet(true); if (!left) return finishExam(false); ask('Hand in now?', `${count(left, 'question is', 'questions are')} still blank. Blank counts as a mistake.`, 'Hand in', () => finishExam(false)); },
    quit: () => openSheet('<h2 class="t1">Leave the exam?</h2><p class="sub">The clock keeps running while you\'re away. If you drop it, nothing is counted.</p><div class="acts"><button class="go" data-do="away">Leave it running</button><button class="go glass" data-do="dropexam">Drop this exam</button></div>'), away: () => { closeSheet(true); sceneKey = ''; go('exam'); }, dropexam: () => { closeSheet(true); store.del('exam'); sceneKey = ''; go('exam'); },
    yes: () => { const f = ask.act; closeSheet(true); if (f) f(); }, slot: (b) => slotSheet(+b.dataset.g), group: (b) => { closeSheet(true); startGroup(+b.dataset.g); }, fixmock: () => { const r = store.get('lastResult', null); if (!r) return; startBlock({ kind: 'mistakes', title: 'Mock exam mistakes', ids: r.ids.filter((id, k) => byId.has(id) && r.ans[k] !== byId.get(id).c) }); },
    seg: (b) => { look.q = ''; go('look/' + b.dataset.s, true); }, filter: (b) => { look.f = +b.dataset.f; const x = b.parentElement.scrollLeft; Sound.play('tap'); window.scrollTo(0, 0); if (page.paint) page.paint(760); const n = $('.chips'); if (n) n.scrollLeft = x; }, passed: () => { store.set('passed', true); tap(3); Sound.play('pass'); go('', true); },
    copy: async () => { const out = { app: 'theory', v: 2 }; KEYS.forEach((k) => { const v = store.get(k, null); if (v != null) out[k] = v; }); const text = JSON.stringify(out); try { await navigator.clipboard.writeText(text); toast('Copied. Paste it into Notes to keep it.'); } catch (_) { openSheet(`<h2 class="t1">Copy my progress</h2><p class="sub">Select all of it and copy.</p><textarea readonly>${esc(text)}</textarea>`); } },
    paste: () => openSheet('<h2 class="t1">Restore progress</h2><p class="sub">Paste your copy here. It replaces what\'s on this phone.</p><textarea id="copy" autocapitalize="off" autocorrect="off" spellcheck="false" aria-label="Your copy"></textarea><div class="acts"><button class="go" data-do="restore">Restore</button></div>'),
    restore: () => { let d = null; try { d = JSON.parse($('#copy').value.trim()); } catch (_) {} if (!d || d.app !== 'theory' || !d.stats || typeof d.stats !== 'object') return toast('That isn\'t a copy from Theory'); KEYS.forEach((k) => { if (d[k] != null) store.set(k, d[k]); else if (PROGRESS.includes(k)) store.del(k); }); ses = null; readProgress(); closeSheet(true); toast('Progress restored'); go('', true); },
    reset: () => ask('Start from zero?', 'This deletes every answer, review and mock exam on this phone. It can\'t be undone.', 'Delete everything', () => { PROGRESS.forEach((k) => store.del(k)); ses = null; readProgress(); go('', true); toast('Everything is cleared'); }, true), theatre: () => { const id = ses && path === 'go' ? ses.ids[ses.i] : +path.split('/')[1]; Sound.play('drive'); Rigs.open(id); }, theatreclose: () => Rigs.close(), skip: () => film.stop && film.stop()
  };
  document.addEventListener('click', (e) => { const b = e.target.closest('[data-do],[data-go]'); Sound.open(); if (!b) return; if (b.dataset.go != null) { e.preventDefault(); return go(b.dataset.go); } if (A[b.dataset.do]) { e.preventDefault(); A[b.dataset.do](b); } });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { if (window.Rigs && Rigs.showing) return Rigs.close(); if ($('.zoom')) return closeZoom(); if (film.stop) return film.stop(); return closeSheet(); } if (/^(input|textarea)$/i.test(e.target.tagName) || sheetOpen() || e.metaKey || e.ctrlKey || e.altKey || e.key.length > 5) return;
    const n = '1234'.indexOf(e.key) >= 0 ? +e.key - 1 : 'abcd'.indexOf(e.key.toLowerCase()); if (n >= 0 && e.key.length === 1) { const o = $$('button.opt[data-do="answer"],button.opt[data-do="mark"]', view)[n]; if (o) o.click(); } else if (e.key === 'Enter' && e.target.tagName !== 'BUTTON' && e.target.tagName !== 'A') { const b = $('.foot:not([hidden]) .go:last-child', view); if (b) b.click(); }
  });
  addEventListener('hashchange', route); addEventListener('resize', () => { clearTimeout(route.r); route.r = setTimeout(() => { if (page.size) page.size(); }, 120); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && bank && sheet.hidden && path === '') renderToday(window.scrollY); });

  /* ---------- fingers on the scene ---------- */
  { let x0 = 0, y0 = 0, on = false, turn = false; const free = (t) => live && !sheetOpen() && !t.closest('button,a,input,label,.sheet,.zoom,.dock,.text .opt,.rows,.panel');
    document.addEventListener('touchstart', (e) => { W.nudge(); const t = e.touches[0]; x0 = t.clientX; y0 = t.clientY; turn = false; on = free(e.target) || (path && /^look/.test(path)); if (W.mode === 'wall') W.torch(x0, y0 - 20); }, { passive: true });
    document.addEventListener('touchmove', (e) => { const t = e.touches[0], dx = t.clientX - x0, dy = t.clientY - y0; if (W.mode === 'wall') { W.torch(t.clientX, t.clientY - 20); return; } if (!on) return; if (!turn && Math.abs(dx) > 7 && Math.abs(dx) > Math.abs(dy)) { turn = true; W.hold(true); } if (turn) { W.spin(dx, dy); x0 = t.clientX; y0 = t.clientY; } if (W.mode === 'home' || W.mode === 'rest' || W.mode === 'tunnel') W.peer(dx / innerWidth * 1.6, 0); }, { passive: true });
    const end = () => { if (turn) W.hold(false); on = turn = false; if (W.mode !== 'wall') W.peer(0, 0); }; document.addEventListener('touchend', end, { passive: true }); document.addEventListener('touchcancel', end, { passive: true });
    let down = false; document.addEventListener('mousedown', (e) => { down = free(e.target); x0 = e.clientX; y0 = e.clientY; if (down) W.hold(true); }); document.addEventListener('mousemove', (e) => { if (W.mode === 'wall') return W.torch(e.clientX, e.clientY); if (down) { W.spin(e.clientX - x0, e.clientY - y0); x0 = e.clientX; y0 = e.clientY; } }); document.addEventListener('mouseup', () => { if (down) W.hold(false); down = false; }); }

  /* ---------- the opening ---------- */
  /** Shown once after an update, and from Settings. Any tap skips it. */
  function film() {
    if (!live || calm) return Promise.resolve(); const f = $('#film'), h = $('h1', f), p = plan(), n = Math.max(0, p.left), d = dateOf(testISO()); let done; const end = new Promise((r) => { done = r; }), ts = [], at = (ms, fn) => ts.push(setTimeout(fn, ms));
    const line = (t, ms) => { h.classList.remove('a'); h.textContent = t; h.style.setProperty('--d', `${ms}ms`); void h.offsetWidth; h.classList.add('a'); Sound.play('line'); };
    body.classList.add('focus'); view.style.visibility = 'hidden'; f.classList.add('on'); W.film(0);
    at(500, () => { W.film(1); Sound.play('light'); }); at(1500, () => { W.film(2); Sound.play('light'); line(`${bank.questions.length} questions`, 2000); }); at(3700, () => { W.film(3); line('30 on the day', 1900); }); at(5700, () => { W.film(4); Sound.play('go'); line(n > 1 ? `${n} days to go` : d.dm, 2000); }); at(7900, () => film.stop());
    film.stop = () => { film.stop = null; ts.forEach(clearTimeout); h.classList.remove('a'); f.classList.remove('on'); view.style.visibility = ''; W.film(-1); sceneKey = ''; renderToday(0); done(); }; return end;
  }

  /* ---------- start ---------- */
  /** If the last two starts died within seconds of switching the scene on, leave it off. */
  function sceneAllowed() { if (store.get('three', true) === false) return false; const g = store.get('gl', { bad: 0 }); if (g.at) { g.bad = (g.bad || 0) + 1; g.at = 0; store.set('gl', g); } if (g.bad >= 2) { store.set('three', false); setTimeout(() => toast('The 3D scene didn\'t run well here, so it\'s off. Settings turns it back on.'), 1500); return false; } return true; }
  async function startScene() {
    if (!World || !sceneAllowed()) return false; const g = store.get('gl', { bad: 0 }); g.at = Date.now(); store.set('gl', g); const calmDown = () => store.set('gl', { bad: 0 }); addEventListener('pagehide', calmDown); document.addEventListener('visibilitychange', () => { if (document.hidden) calmDown(); });
    try { const ok = await Promise.race([World.init($('#world'), { calm }), new Promise((r) => setTimeout(() => r(false), 9000))]); if (!ok) { calmDown(); return false; } setTimeout(calmDown, 5000); return true; } catch (err) { console.warn(err); calmDown(); return false; }
  }
  /** The light on the launch image moves onto the car, then the rest of the scene comes up around it. */
  function reveal() {
    const mark = $('.bootmark i'), show = () => { if (live && path === '' && !calm) { const a = World.project([-.738, .806, 2.12]), b = World.project([.738, .806, 2.12]), r = mark.getBoundingClientRect(); if (a && b) mark.style.transform = `translate(${((a[0] + b[0] - r.left - r.right) / 2).toFixed(1)}px,${(a[1] - (r.top + r.bottom) / 2).toFixed(1)}px) scaleX(${((b[0] - a[0]) / r.width).toFixed(4)})`; } body.classList.remove('boot'); };
    if (live) requestAnimationFrame(() => requestAnimationFrame(show)); else show();
  }
  async function load() {
    const get = async (u) => { const r = await fetch(`${u}?v=${VER}`); if (!r.ok) throw new Error(`${u}: ${r.status}`); return r.json(); }, fonts = Promise.race([Promise.all(['500 17px Flex', '700 60px Flex'].map((f) => document.fonts.load(f, 'Theory 15 Θεωρία'))).catch(() => {}), new Promise((r) => setTimeout(r, 2500))]);
    Sound.set(store.get('sound', true)); body.classList.toggle('calm', calm); const scenery = fonts.then(startScene);
    try { [bank, learn] = await Promise.all([get('data/bank.json'), get('data/learn.json')]); } catch (err) {
      body.classList.remove('boot'); body.classList.add('flat'); view.innerHTML = '<div class="empty"><h2>The questions didn\'t load</h2><p>Check your connection, then try again. After the first time, everything works offline.</p><button class="go" id="again">Try again</button></div>'; $('#again').onclick = () => location.reload(); return;
    }
    await fonts; hydrate(); live = await scenery; body.classList.toggle('live', live); body.classList.toggle('flat', !live);
    if (live) { World.play(); W.dawn(0); daylight(0); }
    const opened = store.get('opened', 0), fresh = live && !calm && opened < 12 && !location.hash.replace(/^#\/?/, ''); store.set('opened', 12); if (fresh) { path = ''; stack = ['']; countSign(plan(), dateOf(testISO()), store.get('passed', false)); body.classList.remove('boot'); await film(); } else { route(); reveal(); }
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  }
  load();

  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    const sw = navigator.serviceWorker, had = !!sw.controller, opened = Date.now(), fill = (ms) => setTimeout(() => sw.ready.then((r) => { if (r.active) r.active.postMessage('pictures'); }).catch(() => {}), ms); sw.register('sw.js').catch(() => {}); fill(6000);
    sw.addEventListener('controllerchange', () => fill(3000));
    sw.addEventListener('message', (e) => { // A newer version is ready. Load it now only if nothing is in the middle of happening.
      if (e.data && e.data.ver && e.data.ver !== VER && had && Date.now() - opened < 8000 && (path === '' || path === null) && sheet.hidden && !film.stop) location.reload(); });
  }
  if (window.Rigs) Rigs.init({ live: () => live, q: (id) => byId.get(+id), why, esc, up1, icon: I, toast, back: () => { sceneKey = ''; if (path === 'go' && ses) { const q = byId.get(ses.ids[ses.i]); sceneKey = `s:${ses.i}:${q.id}`; W.ask(stageOf(q), { ...fit(q, !!ses.cur), still: 1 }); } else if (/^q\//.test(path)) { const q = byId.get(+path.split('/')[1]); sceneKey = `q:${q.id}`; W.ask(stageOf(q), { ...fit(q, true), still: 1 }); } } });
  window.Theory = { get R() { return R; }, get Q() { return Q; }, get ses() { return ses; }, byId, why };
})();
