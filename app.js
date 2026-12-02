'use strict';
/* FitTrack Web: Training, Ernährung, Schlaf. Alle Daten im localStorage des Geräts. */

// ---------- Daten ----------
const KEY = 'fittrack-v1';
const DEF = {
  defaultRest: 150, sound: true, wakeLock: true,
  goalKcal: 2500, goalProtein: 150, goalFiber: 30, goalVeg: 400,
  goalSleep: 8, bodyWeight: 80
};
const SEED = [
  ['Bankdrücken', 3, 6, 10, 2.5], ['Kniebeuge', 3, 6, 10, 2.5], ['Kreuzheben', 3, 5, 8, 5],
  ['Schulterdrücken', 3, 8, 12, 2], ['Langhantelrudern', 3, 8, 12, 2.5], ['Klimmzüge', 3, 6, 12, 2.5],
  ['Latzug', 3, 8, 12, 5], ['Beinpresse', 3, 10, 15, 10], ['Bizepscurls', 3, 10, 15, 1],
  ['Trizepsdrücken am Kabel', 3, 10, 15, 2.5]
];
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const newExercise = (name, targetSets = 3, repMin = 8, repMax = 12, inc = 2.5) =>
  ({ id: uid(), name, targetSets, repMin, repMax, inc, rest: 0, createdAt: Date.now() });

function blank() {
  return { exercises: SEED.map(s => newExercise(...s)), workouts: [], sets: [], food: [], sleep: [], settings: { ...DEF }, timer: null };
}
function load() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY));
    if (d && d.exercises) {
      d.settings = { ...DEF, ...(d.settings || {}) };
      for (const k of ['workouts', 'sets', 'food', 'sleep']) d[k] = d[k] || [];
      return d;
    }
  } catch (e) { /* ignorieren */ }
  return blank();
}
let S = load();
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); }
  catch (e) { alert('Speichern fehlgeschlagen. Ist der Speicher voll oder privates Surfen aktiv?'); }
}
save();
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

// ---------- Hilfsfunktionen ----------
const $ = sel => document.querySelector(sel);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n, d = 1) => (Math.round(n * 10 ** d) / 10 ** d).toLocaleString('de-DE', { maximumFractionDigits: d });
const kg = n => fmt(n, 2) + ' kg';
const int = n => Math.round(n).toLocaleString('de-DE');
const mmss = s => Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
const hm = min => `${Math.floor(min / 60)} h ${String(Math.round(min % 60)).padStart(2, '0')} min`;
function parseNum(t) {
  const s = String(t ?? '').replace(',', '.').trim();
  if (s === '') return null;
  const n = Number(s);
  return isFinite(n) ? n : null;
}
const pad2 = n => String(n).padStart(2, '0');
const dayKey = ts => { const d = new Date(ts); return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`; };
const startOfDay = ts => { const d = new Date(ts); d.setHours(0, 0, 0, 0); return d.getTime(); };
const addDays = (ts, n) => { const d = new Date(ts); d.setDate(d.getDate() + n); return d.getTime(); };
const keyToTs = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d).getTime(); };
const timeStr = ts => new Date(ts).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
const dateLong = ts => new Date(ts).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' });
const dateShort = ts => new Date(ts).toLocaleDateString('de-DE', { day: 'numeric', month: 'short', year: 'numeric' });
const wdNarrow = ts => new Date(ts).toLocaleDateString('de-DE', { weekday: 'short' }).slice(0, 2);
function relDay(ts) {
  const diff = Math.round((startOfDay(Date.now()) - startOfDay(ts)) / 864e5);
  if (diff === 0) return 'heute';
  if (diff === 1) return 'gestern';
  if (diff < 7) return `vor ${diff} Tagen`;
  if (diff < 14) return 'vor 1 Woche';
  if (diff < 60) return `vor ${Math.floor(diff / 7)} Wochen`;
  return dateShort(ts);
}
function localInput(ts) { const d = new Date(ts); return `${dayKey(ts)}T${pad2(d.getHours())}:${pad2(d.getMinutes())}`; }

const exById = id => S.exercises.find(e => e.id === id);
const woById = id => S.workouts.find(w => w.id === id);

// ---------- Trainingslogik (Double Progression) ----------
function sessions(exId, excludeWid) {
  const valid = new Set(S.workouts.map(w => w.id));
  const groups = {};
  for (const s of S.sets) {
    if (s.exId !== exId || s.wId === excludeWid || !valid.has(s.wId)) continue;
    (groups[s.wId] = groups[s.wId] || []).push(s);
  }
  return Object.values(groups)
    .map(g => g.sort((a, b) => a.date - b.date))
    .sort((a, b) => b[0].date - a[0].date);
}
function suggestion(ex, excludeWid) {
  const last = sessions(ex.id, excludeWid)[0];
  if (!last || !last.length) return null;
  const top = Math.max(...last.map(s => s.weight));
  const working = last.filter(s => s.weight === top);
  const hitAll = working.length >= ex.targetSets && working.slice(0, ex.targetSets).every(s => s.reps >= ex.repMax);
  if (hitAll) {
    const w = top + ex.inc;
    return { weight: w, reps: ex.repMin, increase: true,
      text: `Letztes Mal alle ${ex.targetSets} Sätze mit ${ex.repMax}+ Wdh. geschafft. Zeit, auf ${kg(w)} zu erhöhen!` };
  }
  const minReps = Math.min(...working.map(s => s.reps));
  const reps = Math.min(Math.max(minReps + 1, ex.repMin), ex.repMax);
  const missing = working.length < ex.targetSets ? `Ziel: ${ex.targetSets} Sätze` : `Ziel: alle Sätze mit ${ex.repMax} Wdh.`;
  return { weight: top, reps, increase: false,
    text: `Gewicht halten (${kg(top)}) und eine Wdh. mehr versuchen. ${missing}, dann wird erhöht.` };
}
function progressPoints(exId) {
  return sessions(exId).reverse().map(s => ({
    date: s[0].date,
    oneRM: Math.max(...s.map(x => x.weight * (1 + x.reps / 30)))
  }));
}
const workoutSets = w => S.sets.filter(s => s.wId === w.id);
function workoutSummary(w) {
  const sets = workoutSets(w);
  const exCount = new Set(sets.map(s => s.exId)).size;
  const vol = sets.reduce((a, s) => a + s.weight * s.reps, 0);
  const parts = [`${exCount} Übungen`, `${sets.length} Sätze`, `${int(vol)} kg Volumen`];
  if (w.endDate) parts.push(`${Math.round((w.endDate - w.date) / 60000)} min`);
  return parts.join(' · ');
}

// ---------- Ernährung ----------
function dayTotals(key) {
  const t = { day: key, kcal: 0, protein: 0, fiber: 0, veg: 0, count: 0 };
  for (const e of S.food) if (dayKey(e.date) === key) {
    t.kcal += e.kcal; t.protein += e.protein; t.fiber += e.fiber; t.veg += e.veg; t.count++;
  }
  return t;
}
const last7Keys = () => [6, 5, 4, 3, 2, 1, 0].map(o => dayKey(addDays(Date.now(), -o)));

// ---------- Schlaf ----------
function sleepMinutes(n) {
  const [bh, bm] = n.bed.split(':').map(Number), [wh, wm] = n.wake.split(':').map(Number);
  let m = (wh * 60 + wm) - (bh * 60 + bm);
  if (m <= 0) m += 1440;
  return m;
}
const nightsSorted = () => [...S.sleep].sort((a, b) => b.day.localeCompare(a.day));

// ---------- Diagramme ----------
function barChart(items, goal, h = 150) {
  const W = 320, top = 16, bottom = 20, ch = h - top - bottom;
  const max = Math.max(goal || 0, ...items.map(i => i.v), 1) * 1.1;
  const bw = W / items.length;
  let out = `<svg viewBox="0 0 ${W} ${h}" role="img">`;
  items.forEach((it, i) => {
    const bh = it.v / max * ch, x = i * bw + bw * .18;
    out += `<rect x="${x}" y="${top + ch - bh}" width="${bw * .64}" height="${Math.max(bh, 0)}" rx="4" fill="${it.c}"/>`;
    out += `<text x="${i * bw + bw / 2}" y="${h - 5}" text-anchor="middle">${esc(it.l)}</text>`;
  });
  if (goal) {
    const y = top + ch - goal / max * ch;
    out += `<line x1="0" x2="${W}" y1="${y}" y2="${y}" stroke="currentColor" stroke-opacity=".45" stroke-dasharray="4 4"/>`;
    out += `<text x="2" y="${y - 4}">Ziel</text>`;
  }
  return `<div class="chart">${out}</svg></div>`;
}
function lineChart(points, h = 170) {
  const W = 320, l = 34, r = 10, top = 12, bottom = 22;
  const vals = points.map(p => p.oneRM);
  let mn = Math.min(...vals), mx = Math.max(...vals);
  if (mx - mn < 1) { mn -= 1; mx += 1; }
  const pad = (mx - mn) * .1; mn -= pad; mx += pad;
  const t0 = points[0].date, t1 = points[points.length - 1].date || t0 + 1;
  const X = t => l + (t1 === t0 ? .5 : (t - t0) / (t1 - t0)) * (W - l - r);
  const Y = v => top + (1 - (v - mn) / (mx - mn)) * (h - top - bottom);
  const path = points.map((p, i) => `${i ? 'L' : 'M'}${X(p.date).toFixed(1)},${Y(p.oneRM).toFixed(1)}`).join(' ');
  let out = `<svg viewBox="0 0 ${W} ${h}"><path d="${path}" fill="none" stroke="var(--accent)" stroke-width="2.5" stroke-linejoin="round"/>`;
  points.forEach(p => out += `<circle cx="${X(p.date)}" cy="${Y(p.oneRM)}" r="3.5" fill="var(--accent)"/>`);
  out += `<text x="0" y="${Y(mx - pad) + 4}">${int(mx - pad)}</text><text x="0" y="${Y(mn + pad) + 4}">${int(mn + pad)}</text>`;
  out += `<text x="${l}" y="${h - 5}">${new Date(t0).toLocaleDateString('de-DE', { day: 'numeric', month: 'short' })}</text>`;
  out += `<text x="${W - r}" y="${h - 5}" text-anchor="end">${new Date(t1).toLocaleDateString('de-DE', { day: 'numeric', month: 'short' })}</text>`;
  return `<div class="chart">${out}</svg></div>`;
}

// ---------- UI-Bausteine ----------
const sec = t => `<div class="sec">${t}</div>`;
const foot = t => `<div class="foot">${t}</div>`;
function pageHead(title, { back, left = '', right = '', small = false } = {}) {
  return `<div class="top"><div class="left">${back ? `<a class="back" href="${back[0]}">${back[1]}</a>` : left}</div><div class="right">${right}</div></div>
    <h1 class="${small ? 'small' : ''}">${esc(title)}</h1>`;
}
// Stepper: data-target = "settings:goalKcal" oder "ex:<id>:repMin"
function stepper(label, target, value, display) {
  return `<div class="row"><div class="grow">${label}: <b class="num">${display}</b></div>
    <div class="stepper"><button data-act="step" data-t="${target}" data-d="-1" aria-label="weniger">−</button><button data-act="step" data-t="${target}" data-d="1" aria-label="mehr">+</button></div></div>`;
}
const STEPS = {
  'settings:defaultRest': [15, 15, 600], 'settings:goalKcal': [50, 1200, 5000], 'settings:goalProtein': [5, 40, 300],
  'settings:goalFiber': [1, 10, 60], 'settings:goalVeg': [50, 100, 1000], 'settings:bodyWeight': [1, 40, 200],
  'settings:goalSleep': [0.5, 5, 10],
  targetSets: [1, 1, 10], repMin: [1, 1, 100], repMax: [1, 1, 100], inc: [0.5, 0.5, 20], rest: [15, 0, 600]
};
function goalBar(title, value, goal, unit, color, isLimit) {
  const open = goal - value;
  let right;
  if (open >= 0) right = `<span style="color:${isLimit ? 'var(--text)' : color}">noch ${int(open)} ${unit}</span>`;
  else right = isLimit ? `<span class="red">${int(-open)} ${unit} drüber</span>` : `<span class="green">Ziel erreicht ✓</span>`;
  const pct = Math.min(100, value / Math.max(goal, 1) * 100);
  return `<div class="goal row"><div class="grow"><div class="goal-head"><span>${title}</span>${right}</div>
    <div class="prog"><div style="width:${pct}%;background:${isLimit && value > goal ? 'var(--red)' : color}"></div></div>
    <div class="sub num">${int(value)} / ${int(goal)} ${unit}</div></div></div>`;
}

// ---------- Ansichten ----------
const drafts = {};

function vTraining() {
  const active = S.workouts.find(w => !w.endDate);
  const done = S.workouts.filter(w => w.endDate).sort((a, b) => b.date - a.date);
  return pageHead('Training', { right: `<a href="#exercises">Übungen</a>` }) +
    `<div class="card">${active
      ? `<a class="big-btn green" href="#workout/${active.id}">▶︎ Training fortsetzen</a>`
      : `<button class="big-btn" data-act="startWorkout">＋ Training starten</button>`}</div>` +
    sec('Verlauf') + `<div class="card">` +
    (done.length ? done.map(w => `<a class="row link" href="#history/${w.id}"><div class="grow">
        <div><b>${esc(new Date(w.date).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' }))}, ${timeStr(w.date)}</b></div>
        <div class="sub">${workoutSummary(w)}</div></div></a>`).join('')
      : `<div class="row muted">Noch keine abgeschlossenen Trainings.</div>`) + `</div>`;
}

function vWorkout(id) {
  const w = woById(id);
  if (!w || w.endDate) { location.hash = '#training'; return ''; }
  const exs = w.exIds.map(exById).filter(Boolean);
  let html = pageHead('Aktives Training', {
    back: ['#training', 'Training'], small: true,
    right: `<button data-act="restNow">⏱ ${mmss(S.settings.defaultRest)}</button><button data-act="finish"><b>Beenden</b></button>`
  });
  if (!exs.length) html += `<div class="card"><div class="hint muted">Füge deine erste Übung hinzu. Du siehst dann direkt, was du letztes Mal gemacht hast.</div></div>`;
  for (const ex of exs) html += exerciseCard(ex, w);
  html += `<div class="card" style="margin-top:22px"><button class="big-btn" data-act="pickEx">＋ Übung hinzufügen</button></div>`;
  return html;
}

function exerciseCard(ex, w) {
  const cur = S.sets.filter(s => s.wId === w.id && s.exId === ex.id).sort((a, b) => a.date - b.date);
  const last = sessions(ex.id, w.id)[0];
  const sug = suggestion(ex, w.id);
  const dk = w.id + ex.id;
  if (!drafts[dk]) {
    const l = cur[cur.length - 1];
    drafts[dk] = l ? { w: fmt(l.weight, 2), r: l.reps } : sug ? { w: fmt(sug.weight, 2), r: sug.reps } : { w: '', r: ex.repMin };
  }
  const d = drafts[dk];
  let h = `<div class="sec flex"><b>${esc(ex.name)}</b><span>${cur.length}/${ex.targetSets} · ${ex.repMin}–${ex.repMax} Wdh. <button class="x" data-act="rmEx" data-ex="${ex.id}" aria-label="Aus Training entfernen">⋯</button></span></div><div class="card">`;
  if (last) h += `<div class="row"><div class="grow"><div class="sub">Letztes Mal · ${relDay(last[0].date)}</div>
      <div class="num">${last.map(s => `${fmt(s.weight, 2)}×${s.reps}`).join('&nbsp;&nbsp; ')}</div></div></div>`;
  else h += `<div class="row sub">Erstes Mal diese Übung. Wähle ein Gewicht, mit dem du ${ex.repMin} bis ${ex.repMax} saubere Wdh. schaffst.</div>`;
  if (sug) h += `<div class="row suggest ${sug.increase ? 'green' : 'blue'}"><span>${sug.increase ? '⬆︎' : '＝'}</span><span>${esc(sug.text)}</span></div>`;
  cur.forEach((s, i) => h += `<div class="row"><span class="green">✓</span><div class="grow">Satz ${i + 1}</div>
      <span class="num">${kg(s.weight)} × ${s.reps}</span><button class="x" data-act="delSet" data-id="${s.id}" aria-label="Satz löschen">×</button></div>`);
  h += `<div class="row setin"><div class="w"><input class="field" inputmode="decimal" placeholder="kg" value="${esc(d.w)}" data-draft="${dk}"> kg</div>
      <div class="stepper"><button data-act="reps" data-k="${dk}" data-d="-1">−</button><b class="num" style="min-width:64px;text-align:center">${d.r} Wdh.</b><button data-act="reps" data-k="${dk}" data-d="1">+</button></div></div>
    <div class="row"><button class="btn" data-act="logSet" data-ex="${ex.id}" data-w="${w.id}" ${parseNum(d.w) == null ? 'disabled' : ''}>✓ Satz ${cur.length + 1} speichern + Pause</button></div></div>`;
  return h;
}

function vHistory(id) {
  const w = woById(id);
  if (!w) { location.hash = '#training'; return ''; }
  const sets = workoutSets(w).sort((a, b) => a.date - b.date);
  const groups = [];
  for (const s of sets) {
    let g = groups.find(x => x.exId === s.exId);
    if (!g) groups.push(g = { exId: s.exId, sets: [] });
    g.sets.push(s);
  }
  let h = pageHead(dateShort(w.date), { back: ['#training', 'Training'], small: true });
  h += `<div class="sub" style="margin:-6px 0 0 2px">${workoutSummary(w)}</div>`;
  if (!groups.length) h += `<div class="card" style="margin-top:16px"><div class="row muted">Keine Sätze gespeichert.</div></div>`;
  for (const g of groups) {
    h += sec(esc(exById(g.exId)?.name || 'Gelöschte Übung')) + `<div class="card">` +
      g.sets.map((s, i) => `<div class="row"><div class="grow muted">Satz ${i + 1}</div><span class="num">${kg(s.weight)} × ${s.reps}</span></div>`).join('') + `</div>`;
  }
  h += `<div style="margin-top:28px"><button class="btn danger" data-act="delWorkout" data-id="${w.id}">Training löschen</button></div>`;
  return h;
}

function vExercises() {
  const list = [...S.exercises].sort((a, b) => a.name.localeCompare(b.name, 'de'));
  return pageHead('Übungen', { back: ['#training', 'Training'] }) +
    `<div class="card"><div class="row"><input class="textin grow" id="newEx" placeholder="Neue Übung" enterkeyhint="done"><button data-act="addEx"><b>Hinzufügen</b></button></div></div>` +
    sec('Alle Übungen') + `<div class="card">` +
    list.map(e => `<a class="row link" href="#exercise/${e.id}"><div class="grow"><div style="color:var(--text)">${esc(e.name)}</div>
      <div class="sub">${e.targetSets} Sätze · ${e.repMin}–${e.repMax} Wdh. · +${kg(e.inc)}</div></div></a>`).join('') + `</div>` +
    foot('Tippe eine Übung an, um Sätze, Wiederholungen, Steigerung und Pause einzustellen oder deinen Fortschritt zu sehen.');
}

function vExercise(id) {
  const ex = exById(id);
  if (!ex) { location.hash = '#exercises'; return ''; }
  const pts = progressPoints(ex.id);
  const ss = sessions(ex.id);
  const rest = ex.rest === 0 ? `Standard (${mmss(S.settings.defaultRest)})` : mmss(ex.rest);
  return pageHead(ex.name, { back: ['#exercises', 'Übungen'], small: true }) +
    sec('Name') + `<div class="card"><div class="row"><input class="textin" data-exname="${ex.id}" value="${esc(ex.name)}"></div></div>` +
    sec('Steigerung') + `<div class="card">` +
      stepper('Ziel-Sätze', `ex:${ex.id}:targetSets`, ex.targetSets, ex.targetSets) +
      stepper('Wdh. min', `ex:${ex.id}:repMin`, ex.repMin, ex.repMin) +
      stepper('Wdh. max', `ex:${ex.id}:repMax`, ex.repMax, ex.repMax) +
      stepper('Steigerung', `ex:${ex.id}:inc`, ex.inc, kg(ex.inc)) +
      stepper('Pause', `ex:${ex.id}:rest`, ex.rest, rest) + `</div>` +
    foot('Schaffst du in allen Ziel-Sätzen die maximale Wdh.-Zahl, schlägt die App beim nächsten Mal mehr Gewicht vor.') +
    (pts.length >= 2 ? sec('Fortschritt (geschätztes 1RM in kg)') + `<div class="card">${lineChart(pts)}</div>` : '') +
    sec('Verlauf') + `<div class="card">` +
    (ss.length ? ss.map(s => `<div class="row"><div class="grow"><div class="sub">${dateShort(s[0].date)}</div>
        <div class="num">${s.map(x => `${fmt(x.weight, 2)}×${x.reps}`).join('&nbsp;&nbsp; ')}</div></div></div>`).join('')
      : `<div class="row muted">Noch keine Sätze.</div>`) + `</div>` +
    `<div style="margin-top:28px"><button class="btn danger" data-act="delEx" data-id="${ex.id}">Übung löschen</button></div>` +
    foot('Löschen entfernt auch alle gespeicherten Sätze dieser Übung.');
}

function vNutrition() {
  const st = S.settings, key = dayKey(Date.now());
  const t = dayTotals(key);
  const today = S.food.filter(e => dayKey(e.date) === key).sort((a, b) => b.date - a.date);
  const seen = new Set();
  const recent = [...S.food].sort((a, b) => b.date - a.date).filter(e => !seen.has(e.name.toLowerCase()) && seen.add(e.name.toLowerCase())).slice(0, 12);
  return pageHead('Ernährung', { left: `<a href="#week">📊 Woche</a>`, right: `<button data-act="addFood" style="font-size:28px;line-height:1" aria-label="Essen eintragen">＋</button>` }) +
    sec('Heute') + `<div class="card">` +
      goalBar('Kalorien', t.kcal, st.goalKcal, 'kcal', 'var(--orange)', true) +
      goalBar('Protein', t.protein, st.goalProtein, 'g', 'var(--red)') +
      goalBar('Ballaststoffe', t.fiber, st.goalFiber, 'g', 'var(--brown)') +
      goalBar('Gemüse & Obst', t.veg, st.goalVeg, 'g', 'var(--green)') + `</div>` +
    (recent.length ? sec('Schnell nochmal eintragen') + `<div class="card"><div class="chips">` +
      recent.map(e => `<button class="chip" data-act="addFood" data-tpl="${e.id}"><span>${esc(e.name)}</span><small>${int(e.kcal)} kcal · ${fmt(e.protein)} g P</small></button>`).join('') + `</div></div>` : '') +
    sec('Gegessen heute') + `<div class="card">` +
    (today.length ? today.map(e => `<div class="row"><div class="grow"><div>${esc(e.name)}</div><div class="sub">${timeStr(e.date)}</div></div>
        <div class="right-al"><div class="num">${int(e.kcal)} kcal</div><div class="sub">${fmt(e.protein)} g Protein</div></div>
        <button class="x" data-act="delFood" data-id="${e.id}" aria-label="Löschen">×</button></div>`).join('')
      : `<div class="row muted">Noch nichts eingetragen.</div>`) + `</div>` +
    `<div style="margin-top:16px"><button class="btn" data-act="addFood">＋ Essen eintragen</button></div>`;
}

function vWeek() {
  const st = S.settings;
  const days = last7Keys().map(dayTotals);
  const tracked = days.filter(d => d.count > 0);
  const avg = k => tracked.length ? tracked.reduce((a, d) => a + d[k], 0) / tracked.length : 0;
  const row = (t, v, g, u) => `<div class="row"><div class="grow">${t}</div><span class="num muted">${int(v)} / ${int(g)} ${u}</span></div>`;
  const tips = [];
  const tip = (ic, text) => tips.push(`<div class="row tip"><span class="ic">${ic}</span><div>${text}</div></div>`);
  if (!tracked.length) tip('✍️', 'Diese Woche ist noch nichts eingetragen. Trag ein paar Tage lang alles ein, dann bekommst du hier konkrete Tipps.');
  else {
    if (tracked.length < 5) tip('📅', `Nur an ${tracked.length} von 7 Tagen getrackt. Je vollständiger, desto aussagekräftiger der Überblick.`);
    const p = avg('protein'), pDays = tracked.filter(d => d.protein >= st.goalProtein * .95).length;
    if (p < st.goalProtein * .9) tip('🐟', `Protein liegt im Schnitt ${int(st.goalProtein - p)} g unter dem Ziel (Ziel erreicht an ${pDays} von ${tracked.length} Tagen). Einfache Quellen: Skyr oder Magerquark (ca. 12 g pro 100 g), Hähnchen, Thunfisch, Eier, Linsen, Whey. Am besten auf jede Mahlzeit verteilen.`);
    else tip('✅', `Protein passt: im Schnitt ${int(p)} g pro Tag. Weiter so!`);
    const f = avg('fiber');
    if (f < st.goalFiber * .9) tip('🌾', `Ballaststoffe im Schnitt nur ${int(f)} g (Ziel ${int(st.goalFiber)} g). Haferflocken, Vollkornbrot, Bohnen, Kichererbsen, Leinsamen, Beeren und Gemüse bringen viel.`);
    const v = avg('veg');
    if (v < st.goalVeg * .9) tip('🥕', `Gemüse und Obst im Schnitt ${int(v)} g pro Tag (Ziel ${int(st.goalVeg)} g). Tipp: zu jeder Hauptmahlzeit eine Handvoll Gemüse, TK-Gemüse geht schnell.`);
    const k = avg('kcal');
    const over = tracked.filter(d => d.kcal > st.goalKcal * 1.1).length, under = tracked.filter(d => d.kcal < st.goalKcal * .75).length;
    if (over >= 2) tip('🔥', `An ${over} Tagen mehr als 10 % über dem Kalorienziel. Schau, welche Mahlzeiten das waren, oft sind es Getränke, Snacks oder Soßen.`);
    if (under >= 2) tip('🔋', `An ${under} Tagen deutlich unter dem Kalorienziel. Für Muskelaufbau und Leistung im Gym lieber konstant essen.`);
    if (Math.abs(k - st.goalKcal) <= st.goalKcal * .05 && over < 2 && under < 2) tip('🎯', `Kalorien sehr nah am Ziel (Schnitt ${int(k)} kcal). Top!`);
  }
  return pageHead('Wochenüberblick', { back: ['#nutrition', 'Ernährung'], small: true }) +
    sec('Kalorien, letzte 7 Tage') + `<div class="card">${barChart(days.map(d => ({ v: d.kcal, l: wdNarrow(keyToTs(d.day)), c: d.kcal > st.goalKcal * 1.05 ? 'var(--red)' : 'var(--orange)' })), st.goalKcal, 170)}</div>` +
    sec('Protein, letzte 7 Tage') + `<div class="card">${barChart(days.map(d => ({ v: d.protein, l: wdNarrow(keyToTs(d.day)), c: d.protein >= st.goalProtein * .95 ? 'var(--green)' : 'var(--red)' })), st.goalProtein)}</div>` +
    sec(`Durchschnitt (${tracked.length} getrackte Tage)`) + `<div class="card">` +
      row('Kalorien', avg('kcal'), st.goalKcal, 'kcal') + row('Protein', avg('protein'), st.goalProtein, 'g') +
      row('Ballaststoffe', avg('fiber'), st.goalFiber, 'g') + row('Gemüse & Obst', avg('veg'), st.goalVeg, 'g') + `</div>` +
    sec('Was du optimieren kannst') + `<div class="card">${tips.join('')}</div>`;
}

function vSleep() {
  const goal = S.settings.goalSleep;
  const nights = nightsSorted();
  const recent = nights.filter(n => keyToTs(n.day) > addDays(startOfDay(Date.now()), -7));
  let h = pageHead('Schlaf', { right: `<button data-act="addSleep" style="font-size:28px;line-height:1" aria-label="Nacht eintragen">＋</button>` });
  if (recent.length) {
    const avg = recent.reduce((a, n) => a + sleepMinutes(n), 0) / recent.length;
    const diff = avg / 60 - goal;
    h += `<div class="card"><div class="stat"><div class="sub">Schnitt letzte 7 Nächte (${recent.length} eingetragen)</div><div class="val">${hm(avg)}</div>
      <div class="${diff >= -0.25 ? 'green' : 'orange'}" style="font-size:15px">${diff >= -0.25
        ? `Du liegst bei deinem Ziel von ${fmt(goal)} h. Sehr gut für die Regeneration.`
        : `Etwa ${int(-diff * 60)} min pro Nacht unter deinem Ziel von ${fmt(goal)} h. Muskelaufbau passiert im Schlaf, früher ins Bett lohnt sich.`}</div></div></div>`;
  }
  if (nights.length) {
    const chartDays = [];
    for (let o = 13; o >= 0; o--) {
      const k = dayKey(addDays(Date.now(), -o)), n = S.sleep.find(x => x.day === k);
      const v = n ? sleepMinutes(n) / 60 : 0;
      chartDays.push({ v, l: o % 2 === 0 ? wdNarrow(keyToTs(k)) : '', c: v >= goal - .25 ? 'var(--indigo)' : 'var(--orange)' });
    }
    h += sec('Letzte 14 Nächte (Stunden)') + `<div class="card">${barChart(chartDays, goal, 170)}</div>`;
    h += sec('Einträge') + `<div class="card">` + nights.map(n => `<div class="row"><div class="grow"><div>${esc(dateLong(keyToTs(n.day)))}</div>
        <div class="sub">${n.bed} – ${n.wake}${n.q ? ' · ' + '★'.repeat(n.q) : ''}</div></div>
        <span class="num">${hm(sleepMinutes(n))}</span><button class="x" data-act="delSleep" data-id="${n.id}" aria-label="Löschen">×</button></div>`).join('') + `</div>`;
  } else {
    h += `<div class="card"><div class="hint"><b>Noch keine Nächte eingetragen.</b><br><br>
      Tippe morgens auf ＋ und trag ein, wann du ins Bett gegangen und aufgestanden bist. Das dauert 5 Sekunden.<br><br>
      <span class="muted">Hinweis: Eine Web-App darf nicht auf Apple Health zugreifen. Deine Schlafzeiten aus der Health-App (falls du sie dort hast) kannst du einfach abschreiben.</span></div></div>`;
  }
  h += `<div style="margin-top:16px"><button class="btn" data-act="addSleep">＋ Letzte Nacht eintragen</button></div>`;
  return h;
}

function vSettings() {
  const s = S.settings;
  const toggle = (k, label) => `<div class="row"><div class="grow">${label}</div><label class="toggle"><input type="checkbox" data-toggle="${k}" ${s[k] ? 'checked' : ''}><span></span></label></div>`;
  return pageHead('Einstellungen') +
    sec('Satzpausen-Timer') + `<div class="card">` +
      stepper('Standard-Pause', 'settings:defaultRest', s.defaultRest, mmss(s.defaultRest)) +
      toggle('sound', 'Ton am Ende der Pause') +
      toggle('wakeLock', 'Bildschirm im Training anlassen') + `</div>` +
    foot('Am Ende der Pause kommt ein Ton (wenn das iPhone nicht auf lautlos steht). Eine Web-App kann bei gesperrtem iPhone keinen Ton abspielen und keine Musik pausieren, deshalb bleibt der Bildschirm im Training standardmäßig an. Für jede Übung kann eine eigene Pause eingestellt werden.') +
    sec('Ernährungsziele pro Tag') + `<div class="card">` +
      stepper('Kalorien', 'settings:goalKcal', s.goalKcal, int(s.goalKcal) + ' kcal') +
      stepper('Protein', 'settings:goalProtein', s.goalProtein, int(s.goalProtein) + ' g') +
      stepper('Ballaststoffe', 'settings:goalFiber', s.goalFiber, int(s.goalFiber) + ' g') +
      stepper('Gemüse & Obst', 'settings:goalVeg', s.goalVeg, int(s.goalVeg) + ' g') + `</div>` +
    `<div class="card" style="margin-top:22px">` +
      stepper('Körpergewicht', 'settings:bodyWeight', s.bodyWeight, int(s.bodyWeight) + ' kg') +
      `<div class="row"><button data-act="protein2">Protein auf 2 g pro kg setzen (${int(s.bodyWeight * 2)} g)</button></div></div>` +
    foot('Für Muskelaufbau werden meist 1,6 bis 2,2 g Protein pro kg Körpergewicht empfohlen. Ballaststoffe: mindestens 30 g, Gemüse und Obst: etwa 400 g pro Tag (DGE).') +
    sec('Schlaf') + `<div class="card">` + stepper('Schlafziel', 'settings:goalSleep', s.goalSleep, fmt(s.goalSleep) + ' h') + `</div>` +
    sec('Datensicherung') + `<div class="card">
      <div class="row"><button data-act="export">Backup als Datei speichern</button></div>
      <div class="row"><button data-act="import">Backup laden</button><input type="file" id="importFile" accept="application/json,.json" hidden></div>
      <div class="row"><button class="red" data-act="wipe">Alle Daten löschen</button></div></div>` +
    foot('Alle Daten bleiben lokal auf deinem Gerät, in diesem Browser. Kein Konto, kein Server. Mach ab und zu ein Backup, zum Beispiel in iCloud Drive, falls du das iPhone wechselst oder Safari-Daten löschst.') +
    `<div class="foot" style="text-align:center;margin-top:24px">FitTrack Web · Version 1.0</div>`;
}

// ---------- Modals ----------
function openModal(html) { const m = $('#modal'); m.innerHTML = `<div class="sheet">${html}</div>`; m.hidden = false; }
function closeModal() { const m = $('#modal'); m.hidden = true; m.innerHTML = ''; modalState = null; }
let modalState = null;

function pickerList() {
  const w = woById(modalState.wid), q = modalState.q.trim().toLowerCase();
  const list = S.exercises.filter(e => !w.exIds.includes(e.id) && (!q || e.name.toLowerCase().includes(q)))
    .sort((a, b) => a.name.localeCompare(b.name, 'de'));
  let h = '';
  if (q && !S.exercises.some(e => e.name.toLowerCase() === q))
    h += `<button class="row" data-act="pickNew" style="width:100%">＋ „${esc(modalState.q.trim())}“ als neue Übung anlegen</button>`;
  h += list.map(e => {
    const last = sessions(e.id)[0];
    return `<button class="row" data-act="pick" data-ex="${e.id}" style="width:100%;text-align:left"><div class="grow"><div style="color:var(--text)">${esc(e.name)}</div>
      ${last ? `<div class="sub">Zuletzt ${kg(Math.max(...last.map(s => s.weight)))}, ${relDay(last[0].date)}</div>` : ''}</div></button>`;
  }).join('');
  return h || `<div class="row muted">Keine Übung gefunden.</div>`;
}
function openPicker(wid) {
  modalState = { type: 'picker', wid, q: '' };
  openModal(`<div class="bar"><button data-act="close">Abbrechen</button><b>Übung wählen</b><span style="width:70px"></span></div>
    <input class="search" id="pickSearch" placeholder="Übung suchen oder neu anlegen" autocomplete="off">
    <div class="card" id="pickList" style="margin-top:8px">${pickerList()}</div>`);
}

function openFood(tplId) {
  const t = tplId ? S.food.find(e => e.id === tplId) : null;
  modalState = { type: 'food', factor: 1 };
  const v = k => t ? fmt(t[k]) : '';
  const f = (label, k, unit) => `<div class="row"><div class="grow">${label}</div><input class="field" inputmode="decimal" placeholder="0" id="f_${k}" value="${v(k)}"><span class="muted" style="width:34px">${unit}</span></div>`;
  openModal(`<div class="bar"><button data-act="close">Abbrechen</button><b>${t ? 'Nochmal eintragen' : 'Essen eintragen'}</b><button class="save" data-act="saveFood">Sichern</button></div>
    <div class="card"><div class="row"><input class="textin" id="f_name" placeholder="Was hast du gegessen?" value="${t ? esc(t.name) : ''}"></div>
      <div class="row"><div class="grow">Zeitpunkt</div><input type="datetime-local" class="field" style="width:auto" id="f_date" value="${localInput(Date.now())}"></div></div>
    ${sec('Nährwerte (pro Portion)')}<div class="card">
      ${f('Kalorien', 'kcal', 'kcal')}${f('Protein', 'protein', 'g')}${f('Kohlenhydrate', 'carbs', 'g')}${f('Fett', 'fat', 'g')}${f('Ballaststoffe', 'fiber', 'g')}${f('Gemüse & Obst', 'veg', 'g')}</div>
    ${foot('Nährwerte stehen auf der Packung. Gemüse und Obst grob schätzen: eine Handvoll sind etwa 80 bis 100 g.')}
    <div class="card" style="margin-top:16px"><div class="row"><div class="grow">Portionen: <b id="f_factor">1</b></div>
      <div class="stepper"><button data-act="factor" data-d="-1">−</button><button data-act="factor" data-d="1">+</button></div></div>
      <div class="row sub" id="f_note" hidden></div></div>
    <div style="margin-top:16px"><button class="btn" data-act="saveFood">Speichern</button></div>`);
  if (!t) setTimeout(() => $('#f_name')?.focus(), 250);
}
function updFactor() {
  $('#f_factor').textContent = fmt(modalState.factor, 2);
  const k = parseNum($('#f_kcal').value), note = $('#f_note');
  note.hidden = modalState.factor === 1 || k == null;
  if (!note.hidden) note.textContent = `Gespeichert werden ${int(k * modalState.factor)} kcal`;
}

function openSleep() {
  const last = nightsSorted()[0];
  modalState = { type: 'sleep', q: 0 };
  openModal(`<div class="bar"><button data-act="close">Abbrechen</button><b>Nacht eintragen</b><button class="save" data-act="saveSleep">Sichern</button></div>
    <div class="card">
      <div class="row"><div class="grow">Aufgewacht am</div><input type="date" class="field" style="width:auto" id="s_day" value="${dayKey(Date.now())}"></div>
      <div class="row"><div class="grow">Ins Bett</div><input type="time" class="field" style="width:auto" id="s_bed" value="${last ? last.bed : '23:00'}"></div>
      <div class="row"><div class="grow">Aufgestanden</div><input type="time" class="field" style="width:auto" id="s_wake" value="${last ? last.wake : '07:00'}"></div>
      <div class="row"><div class="grow">Wie erholt? <span class="sub">(optional)</span></div><div id="s_q" style="font-size:24px;letter-spacing:4px">${[1, 2, 3, 4, 5].map(i => `<button data-act="sleepQ" data-q="${i}" class="muted">☆</button>`).join('')}</div></div>
    </div>
    ${foot('Gibt es für den Tag schon einen Eintrag, wird er ersetzt.')}
    <div style="margin-top:16px"><button class="btn" data-act="saveSleep">Speichern</button></div>`);
}

function openFinish(wid) {
  modalState = { type: 'finish', wid };
  openModal(`<div class="actions"><h3>Training beenden?</h3>
    <button class="btn" data-act="saveWorkout">Training speichern</button>
    <button class="btn danger" data-act="discardWorkout">Training verwerfen</button>
    <button class="btn grey" data-act="close">Abbrechen</button></div>`);
}

// ---------- Pausen-Timer ----------
let ticker = null, finishedUntil = 0, actx = null;
function unlockAudio() {
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    if (actx.state === 'suspended') actx.resume();
    const b = actx.createBuffer(1, 1, 22050), src = actx.createBufferSource();
    src.buffer = b; src.connect(actx.destination); src.start(0);
  } catch (e) { /* kein Audio */ }
}
function beep() {
  if (!actx) return;
  try {
    if (actx.state === 'suspended') actx.resume();
    [0, .28, .56].forEach((t, i) => {
      const o = actx.createOscillator(), g = actx.createGain();
      o.frequency.value = i === 2 ? 1320 : 880; o.type = 'sine';
      g.gain.setValueAtTime(0.0001, actx.currentTime + t);
      g.gain.exponentialRampToValueAtTime(0.6, actx.currentTime + t + .02);
      g.gain.exponentialRampToValueAtTime(0.0001, actx.currentTime + t + (i === 2 ? .45 : .2));
      o.connect(g); g.connect(actx.destination);
      o.start(actx.currentTime + t); o.stop(actx.currentTime + t + .5);
    });
  } catch (e) { /* egal */ }
}
function timerStart(sec) {
  unlockAudio();
  S.timer = { end: Date.now() + sec * 1000, dur: sec }; save();
  finishedUntil = 0; startTick(); updTimer();
}
function timerAdd(sec) {
  if (!S.timer) return;
  const ne = S.timer.end + sec * 1000;
  if (ne <= Date.now()) return timerFinish();
  S.timer.end = ne; S.timer.dur = Math.max(1, S.timer.dur + sec); save(); updTimer();
}
function timerStop() { S.timer = null; save(); clearInterval(ticker); ticker = null; updTimer(); }
function startTick() { clearInterval(ticker); ticker = setInterval(() => { if (S.timer && Date.now() >= S.timer.end) timerFinish(); else updTimer(); }, 250); }
function timerFinish() {
  timerStop();
  finishedUntil = Date.now() + 4000;
  if (S.settings.sound) beep();
  if (navigator.vibrate) navigator.vibrate([300, 120, 300]);
  updTimer(); setTimeout(updTimer, 4100);
}
function updTimer() {
  const el = $('#timer');
  const running = !!S.timer, done = Date.now() < finishedUntil;
  el.hidden = !(running || done);
  document.body.classList.toggle('timer-on', !el.hidden);
  if (el.hidden) return;
  const rem = running ? Math.max(0, Math.ceil((S.timer.end - Date.now()) / 1000)) : 0;
  const prog = running ? Math.min(1, Math.max(0, 1 - rem / S.timer.dur)) : 1;
  const C = 2 * Math.PI * 15;
  el.innerHTML = `<svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="15" stroke="var(--fill)"/><circle cx="18" cy="18" r="15" stroke="${done ? 'var(--green)' : 'var(--accent)'}" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - prog)}"/></svg>` +
    (done ? `<div class="done">Weiter geht's! 💪</div>` : `<div class="t">${mmss(rem)}</div>
      <button class="pill" data-act="tAdd" data-s="-15">−15</button><button class="pill" data-act="tAdd" data-s="30">+30</button><button class="pill" data-act="tStop" aria-label="Timer stoppen">✕</button>`);
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  if (S.timer) { if (Date.now() >= S.timer.end) timerFinish(); else startTick(); }
  render();
  syncWakeLock();
});

// Bildschirm anlassen während eines aktiven Trainings
let wakeLock = null;
async function syncWakeLock() {
  const want = S.settings.wakeLock && route().v === 'workout' && document.visibilityState === 'visible';
  try {
    if (want && !wakeLock && navigator.wakeLock) {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener('release', () => { wakeLock = null; });
    } else if (!want && wakeLock) { await wakeLock.release(); wakeLock = null; }
  } catch (e) { wakeLock = null; }
}

// ---------- Router & Render ----------
function route() { const [v, id] = location.hash.slice(1).split('/'); return { v: v || 'training', id }; }
const TAB = { training: 'training', workout: 'training', history: 'training', exercises: 'training', exercise: 'training', nutrition: 'nutrition', week: 'nutrition', sleep: 'sleep', settings: 'settings' };
function render() {
  const { v, id } = route();
  const views = { training: vTraining, workout: () => vWorkout(id), history: () => vHistory(id), exercises: vExercises, exercise: () => vExercise(id), nutrition: vNutrition, week: vWeek, sleep: vSleep, settings: vSettings };
  const fn = views[v] || vTraining;
  const y = window.scrollY;
  const html = fn();
  if (html) $('#app').innerHTML = html;
  document.querySelectorAll('#tabbar a').forEach(a => a.classList.toggle('on', a.dataset.tab === (TAB[v] || 'training')));
  window.scrollTo(0, y);
}
let lastRoute = '';
window.addEventListener('hashchange', () => {
  const r = location.hash;
  render();
  if (r !== lastRoute) window.scrollTo(0, 0);
  lastRoute = r;
  syncWakeLock();
});

// ---------- Aktionen ----------
function adjustStep(target, dir) {
  const parts = target.split(':');
  if (parts[0] === 'settings') {
    const k = parts[1], [step, min, max] = STEPS[target];
    S.settings[k] = Math.min(max, Math.max(min, Math.round((S.settings[k] + dir * step) * 100) / 100));
  } else {
    const ex = exById(parts[1]), k = parts[2];
    let [step, min, max] = STEPS[k];
    if (k === 'repMin') max = ex.repMax;
    if (k === 'repMax') min = ex.repMin;
    ex[k] = Math.min(max, Math.max(min, Math.round((ex[k] + dir * step) * 100) / 100));
  }
  save(); render();
}

const ACT = {
  startWorkout() { const w = { id: uid(), date: Date.now(), endDate: null, exIds: [] }; S.workouts.push(w); save(); location.hash = '#workout/' + w.id; },
  pickEx() { openPicker(route().id); },
  pick(el) { const w = woById(modalState.wid); w.exIds.push(el.dataset.ex); save(); closeModal(); render(); },
  pickNew() {
    const ex = newExercise(modalState.q.trim()); S.exercises.push(ex);
    woById(modalState.wid).exIds.push(ex.id); save(); closeModal(); render();
  },
  rmEx(el) {
    const w = woById(route().id), ex = exById(el.dataset.ex);
    if (!confirm(`„${ex.name}“ aus diesem Training entfernen?`)) return;
    w.exIds = w.exIds.filter(x => x !== ex.id); S.sets = S.sets.filter(s => !(s.wId === w.id && s.exId === ex.id));
    save(); render();
  },
  reps(el) { const d = drafts[el.dataset.k]; d.r = Math.min(100, Math.max(1, d.r + Number(el.dataset.d))); render(); },
  logSet(el) {
    const ex = exById(el.dataset.ex), dk = el.dataset.w + ex.id, d = drafts[dk];
    const weight = parseNum(d.w); if (weight == null) return;
    S.sets.push({ id: uid(), exId: ex.id, wId: el.dataset.w, weight, reps: d.r, date: Date.now() });
    save(); document.activeElement?.blur?.();
    timerStart(ex.rest > 0 ? ex.rest : S.settings.defaultRest); render();
  },
  delSet(el) { if (!confirm('Satz löschen?')) return; S.sets = S.sets.filter(s => s.id !== el.dataset.id); save(); render(); },
  restNow() { timerStart(S.settings.defaultRest); },
  finish() { openFinish(route().id); },
  saveWorkout() { const w = woById(modalState.wid); w.endDate = Date.now(); timerStop(); save(); closeModal(); location.hash = '#history/' + w.id; },
  discardWorkout() {
    const id = modalState.wid;
    S.workouts = S.workouts.filter(w => w.id !== id); S.sets = S.sets.filter(s => s.wId !== id);
    timerStop(); save(); closeModal(); location.hash = '#training';
  },
  delWorkout(el) {
    if (!confirm('Dieses Training mit allen Sätzen löschen?')) return;
    S.workouts = S.workouts.filter(w => w.id !== el.dataset.id); S.sets = S.sets.filter(s => s.wId !== el.dataset.id);
    save(); location.hash = '#training';
  },
  addEx() {
    const inp = $('#newEx'), name = inp.value.trim(); if (!name) return;
    S.exercises.push(newExercise(name)); save(); render();
  },
  delEx(el) {
    const ex = exById(el.dataset.id);
    if (!confirm(`„${ex.name}“ und alle gespeicherten Sätze dieser Übung löschen?`)) return;
    S.exercises = S.exercises.filter(e => e.id !== ex.id); S.sets = S.sets.filter(s => s.exId !== ex.id);
    S.workouts.forEach(w => w.exIds = w.exIds.filter(x => x !== ex.id));
    save(); location.hash = '#exercises';
  },
  step(el) { adjustStep(el.dataset.t, Number(el.dataset.d)); },
  protein2() { S.settings.goalProtein = Math.round(S.settings.bodyWeight * 2 / 5) * 5; save(); render(); },
  addFood(el) { openFood(el.dataset.tpl); },
  factor(el) { modalState.factor = Math.min(10, Math.max(0.25, modalState.factor + Number(el.dataset.d) * 0.25)); updFactor(); },
  saveFood() {
    const name = $('#f_name').value.trim(), kcal = parseNum($('#f_kcal').value);
    if (!name || kcal == null) { alert('Bitte mindestens Name und Kalorien eintragen.'); return; }
    const f = modalState.factor, v = k => (parseNum($('#f_' + k).value) || 0) * f;
    const dt = new Date($('#f_date').value).getTime();
    S.food.push({ id: uid(), name, date: isFinite(dt) ? dt : Date.now(), kcal: kcal * f, protein: v('protein'), carbs: v('carbs'), fat: v('fat'), fiber: v('fiber'), veg: v('veg') });
    save(); closeModal(); render();
  },
  delFood(el) { if (!confirm('Eintrag löschen?')) return; S.food = S.food.filter(e => e.id !== el.dataset.id); save(); render(); },
  addSleep() { openSleep(); },
  sleepQ(el) {
    modalState.q = modalState.q === Number(el.dataset.q) ? 0 : Number(el.dataset.q);
    document.querySelectorAll('#s_q button').forEach((b, i) => { b.textContent = i < modalState.q ? '★' : '☆'; b.className = i < modalState.q ? 'orange' : 'muted'; });
  },
  saveSleep() {
    const day = $('#s_day').value, bed = $('#s_bed').value, wake = $('#s_wake').value;
    if (!day || !bed || !wake) { alert('Bitte Datum, Bettzeit und Aufstehzeit eintragen.'); return; }
    S.sleep = S.sleep.filter(n => n.day !== day);
    S.sleep.push({ id: uid(), day, bed, wake, q: modalState.q || 0 });
    save(); closeModal(); render();
  },
  delSleep(el) { if (!confirm('Eintrag löschen?')) return; S.sleep = S.sleep.filter(n => n.id !== el.dataset.id); save(); render(); },
  tAdd(el) { timerAdd(Number(el.dataset.s)); },
  tStop() { timerStop(); },
  close() { closeModal(); },
  export() {
    const data = JSON.stringify({ app: 'FitTrack', version: 1, exportedAt: new Date().toISOString(), data: S }, null, 1);
    const blob = new Blob([data], { type: 'application/json' });
    const name = `FitTrack-Backup-${dayKey(Date.now())}.json`;
    const file = new File([blob], name, { type: 'application/json' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      navigator.share({ files: [file], title: 'FitTrack Backup' }).catch(() => {});
    } else {
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    }
  },
  import() { $('#importFile').click(); },
  wipe() {
    if (!confirm('Wirklich ALLE Daten löschen? Das kann nicht rückgängig gemacht werden.')) return;
    S = blank(); save(); location.hash = '#training'; render();
  }
};

document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (el) { e.preventDefault(); if (!el.disabled && ACT[el.dataset.act]) ACT[el.dataset.act](el); return; }
  if (e.target.id === 'modal') closeModal();
});
document.addEventListener('input', e => {
  const t = e.target;
  if (t.dataset.draft) {
    drafts[t.dataset.draft].w = t.value;
    const btn = t.closest('.card').querySelector('[data-act="logSet"]');
    if (btn) btn.disabled = parseNum(t.value) == null;
  }
  if (t.id === 'pickSearch') { modalState.q = t.value; $('#pickList').innerHTML = pickerList(); }
  if (t.id === 'f_kcal' && modalState?.type === 'food') updFactor();
});
document.addEventListener('change', async e => {
  const t = e.target;
  if (t.dataset.exname) { const ex = exById(t.dataset.exname), n = t.value.trim(); if (n) { ex.name = n; save(); render(); } }
  if (t.dataset.toggle) { S.settings[t.dataset.toggle] = t.checked; save(); syncWakeLock(); }
  if (t.id === 'importFile' && t.files[0]) {
    try {
      const obj = JSON.parse(await t.files[0].text()), d = obj.data || obj;
      if (!d.exercises || !d.sets) throw new Error();
      if (!confirm('Backup laden? Deine aktuellen Daten werden dadurch ersetzt.')) return;
      d.settings = { ...DEF, ...(d.settings || {}) };
      for (const k of ['workouts', 'sets', 'food', 'sleep']) d[k] = d[k] || [];
      S = d; save(); alert('Backup geladen ✓'); render();
    } catch (err) { alert('Diese Datei ist kein gültiges FitTrack-Backup.'); }
    t.value = '';
  }
});
document.addEventListener('keydown', e => {
  if (e.key === 'Enter' && e.target.id === 'newEx') ACT.addEx();
  if (e.key === 'Enter' && e.target.id === 'pickSearch' && modalState.q.trim()) {
    const first = $('#pickList [data-act]'); if (first) ACT[first.dataset.act](first);
  }
  if (e.key === 'Escape' && modalState) closeModal();
});

// ---------- Start ----------
lastRoute = location.hash;
render();
if (S.timer) { if (Date.now() >= S.timer.end) { S.timer = null; save(); } else startTick(); }
updTimer();
syncWakeLock();
if ('serviceWorker' in navigator) window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
