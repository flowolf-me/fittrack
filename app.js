'use strict';
/* FitTrack Web v2: Training, Laufen, Ernährung, Schlaf, Tagebuch.
   Daten liegen verschlüsselt (AES-GCM, Schlüssel aus deinem Passwort) im Browser
   und optional als verschlüsseltes Backup in einem privaten GitHub-Repo. */

// ---------- Konstanten ----------
const EKEY = 'fittrack-enc-v2';        // verschlüsselte Daten
const LEGACY = 'fittrack-v1';          // alte, unverschlüsselte Version
const REPO = 'flowolf-me/fittrack-backup';
const API = `https://api.github.com/repos/${REPO}/contents/`;
const LOCK_AFTER = 5 * 60 * 1000;      // automatisch sperren nach 5 Min. im Hintergrund
const DEF = {
  defaultRest: 150, sound: true, wakeLock: true, iosTimer: false, iosShortcut: 'FitTrack Pause',
  goalKcal: 2500, goalProtein: 155, goalFiber: 30, goalVeg: 400,
  goalSleep: 8, bodyWeight: 85, pace: 9.2
};
const TYPES = {
  pull: { name: 'Rücken & Bizeps', short: 'Rücken', icon: '🧗' },
  push: { name: 'Brust, Schultern & Trizeps', short: 'Oberkörper', icon: '🏋️' },
  legs: { name: 'Beine', short: 'Beine', icon: '🦵' }
};
const ORDER = ['pull', 'push', 'legs'];
const DEFAULT_EX = [
  ['Klimmzüge', 3, 6, 12, 2.5, 'pull'], ['Latzug', 3, 8, 12, 5, 'pull'], ['Langhantelrudern', 3, 8, 12, 2.5, 'pull'],
  ['Face Pulls', 3, 12, 15, 2.5, 'pull'], ['Bizepscurls', 3, 10, 15, 1, 'pull'],
  ['Bankdrücken', 3, 6, 10, 2.5, 'push'], ['Schrägbankdrücken (Kurzhantel)', 3, 8, 12, 2, 'push'], ['Schulterdrücken', 3, 8, 12, 2, 'push'],
  ['Seitheben', 3, 12, 15, 1, 'push'], ['Trizepsdrücken am Kabel', 3, 10, 15, 2.5, 'push'],
  ['Kniebeuge', 3, 6, 10, 2.5, 'legs'], ['Rumänisches Kreuzheben', 3, 8, 12, 5, 'legs'], ['Beinpresse', 3, 10, 15, 10, 'legs'],
  ['Beinbeuger', 3, 10, 15, 2.5, 'legs'], ['Wadenheben', 3, 12, 15, 5, 'legs'],
  ['Kreuzheben', 3, 5, 8, 5, '']
];
// Laufplan aus dem Kalorien-Chat: erst Intervalle, dann am Stück bis 10 km
const STAGES = [
  { t: '4 × 6 Min. laufen, je 1 Min. gehen', run: 24, iv: [4, 6] },
  { t: '5 × 6 Min. laufen, je 1 Min. gehen', run: 30, iv: [5, 6] },
  { t: '3 × 8 Min. laufen, je 1 Min. gehen', run: 24, iv: [3, 8] },
  { t: '3 × 10 Min. laufen, je 1 Min. gehen', run: 30, iv: [3, 10] },
  { t: '2 × 12 Min. laufen, 1 Min. gehen', run: 24, iv: [2, 12] },
  { t: '20 Min. am Stück', run: 20 }, { t: '25 Min. am Stück', run: 25 }, { t: '30 Min. am Stück', run: 30, goal: 'Zwischenziel' },
  { t: '35 Min. am Stück', run: 35 }, { t: '40 Min. am Stück', run: 40 }, { t: '45 Min. am Stück', run: 45 },
  { t: '50 Min. am Stück', run: 50 }, { t: '55 Min. am Stück', run: 55 }, { t: '60 Min. am Stück', run: 60 },
  { t: '65 Min. am Stück', run: 65, goal: '10 km 🎉' }
];
const EMO_POS = ['Freude', 'Ruhe', 'Zufriedenheit', 'Dankbarkeit', 'Stolz', 'Hoffnung', 'Verbundenheit', 'Neugier'];
const EMO_NEG = ['Traurigkeit', 'Angst', 'Anspannung', 'Ärger', 'Scham', 'Schuld', 'Einsamkeit', 'Erschöpfung', 'Überforderung', 'Leere'];
const ACTS = ['Bewegung', 'Draußen', 'Freunde/Familie', 'Arbeit/Ausbildung', 'Hobby', 'Entspannung', 'Haushalt', 'Gutes Essen', 'Therapie', 'Viel Bildschirm', 'Alkohol'];
// Übung: n Name, d Anleitung, hold Sekunden halten (0 = Wiederholungen), sides 1|2, sets, reps (Text), rest Pause zw. Sätzen
const STRETCH = [
  { n: 'Wade', d: 'Hände an die Wand, hinteres Bein gestreckt, Ferse bleibt am Boden.', hold: 45, sides: 2, sets: 1 },
  { n: 'Oberschenkel vorne', d: 'Im Stehen den Fuß zum Po ziehen. Knie zeigt nach unten, Hüfte leicht nach vorne.', hold: 45, sides: 2, sets: 1 },
  { n: 'Oberschenkel hinten', d: 'Ferse auf eine Stufe oder Bank, Bein gestreckt, mit geradem Rücken nach vorne neigen.', hold: 45, sides: 2, sets: 1 },
  { n: 'Hüftbeuger', d: 'Tiefer Ausfallschritt, hinteres Knie am Boden, Becken sanft nach vorne schieben.', hold: 45, sides: 2, sets: 1 },
  { n: 'Gesäß', d: 'Auf dem Rücken liegen, Knöchel aufs andere Knie legen und das Bein zur Brust ziehen.', hold: 45, sides: 2, sets: 1 },
  { n: 'Oberschenkel außen', d: 'Im Stehen die Beine überkreuzen, Hüfte zur Seite schieben, Arm über den Kopf.', hold: 45, sides: 2, sets: 1 },
];
const STABI = [
  { n: 'Muschel (Clamshell)', d: 'Seitlich liegen, Knie gebeugt, Füße zusammen. Oberes Knie öffnen, das Becken bleibt ruhig. Schwerer mit Miniband über den Knien.', sets: 3, reps: '15 je Seite', rest: 45 },
  { n: 'Beinheben seitlich', d: 'Seitlich liegen, oberes Bein gestreckt und leicht nach hinten. Langsam heben und senken, Fußspitze zeigt nach vorne.', sets: 3, reps: '12 je Seite', rest: 45 },
  { n: 'Glute Bridge', d: 'Rückenlage, Füße hüftbreit. Po heben, bis Knie, Hüfte und Schultern eine Linie bilden, 2 s halten. Schwerer: einbeinig.', sets: 3, reps: '12', rest: 45 },
  { n: 'Wandsitzen', d: 'Rücken an die Wand und so tief rutschen, wie es ohne Schmerz geht (höchstens 90°). Knie über den Füßen, nicht nach innen.', hold: 40, sides: 1, sets: 3, rest: 45 },
  { n: 'Step-down', d: 'Auf eine Stufe stellen, das andere Bein langsam nach unten tippen. Das Knie bleibt über dem zweiten Zeh und knickt nicht nach innen.', sets: 3, reps: '10 je Seite', rest: 45 },
  { n: 'Monster Walk', d: 'Miniband um die Knöchel oder über den Knien, leicht in die Hocke gehen und seitlich laufen.', sets: 3, reps: '10 Schritte je Richtung', rest: 45 },
  { n: 'Einbeinstand', d: 'Auf einem Bein stehen, Knie leicht gebeugt. Schwerer: Augen zu oder auf einem Kissen.', hold: 30, sides: 2, sets: 3, rest: 20 },
];
const exDose = x => x.hold ? `${x.sets > 1 ? x.sets + ' × ' : ''}${x.hold} s${x.sides === 2 ? ' je Seite' : ''}` : `${x.sets} × ${x.reps}`;
// Timer-Ablauf für eine Übung: Halteübungen zählen jede Seite und jeden Satz, Wiederholungsübungen bekommen die Satzpause
function exQueue(x) {
  const q = [];
  if (x.hold) {
    for (let st = 1; st <= x.sets; st++) for (let sd = 1; sd <= (x.sides || 1); sd++) {
      if (q.length) q.push({ sec: x.sides === 2 && sd === 2 ? 5 : (x.rest || 10), label: x.sides === 2 && sd === 2 ? 'Seite wechseln' : 'Pause', pause: true });
      q.push({ sec: x.hold, label: `${x.n}${x.sides === 2 ? (sd === 1 ? ' · links' : ' · rechts') : ''}${x.sets > 1 ? ` · ${st}/${x.sets}` : ''}` });
    }
  } else q.push({ sec: x.rest || 45, label: `${x.n} · Pause bis zum nächsten Satz`, pause: true });
  return q;
}
const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
const MOODWORD = { 1: 'Sehr schlecht', 2: 'Sehr schwer', 3: 'Schlecht', 4: 'Eher schlecht', 5: 'Mittel', 6: 'Ganz okay', 7: 'Gut', 8: 'Richtig gut', 9: 'Sehr gut', 10: 'Hervorragend' };

// ---------- Zustand ----------
let S = null;          // entschlüsselte Daten (null = gesperrt)
let KEY = null, lastBlob = null;
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const newExercise = (name, targetSets = 3, repMin = 8, repMax = 12, inc = 2.5, group = '') =>
  ({ id: uid(), name, targetSets, repMin, repMax, inc, rest: 0, group, createdAt: Date.now() });

function blank() {
  return { v: 2, exercises: [], workouts: [], sets: [], food: [], sleep: [], diary: {}, topics: [], runs: [], body: [], stabi: [], presets: [],
    run: { stage: 0 }, settings: { ...DEF }, timer: null, sync: {}, importDone: false };
}
function normalize(d) {
  d.settings = { ...DEF, ...(d.settings || {}) };
  for (const k of ['exercises', 'workouts', 'sets', 'food', 'sleep', 'topics', 'runs', 'body', 'stabi', 'presets']) d[k] = d[k] || [];
  d.diary = d.diary || {}; d.run = d.run || { stage: 0 }; d.sync = d.sync || {};
  d.workouts.forEach(w => { w.exIds = w.exIds || []; });
  // Standard-Übungen ergänzen und Gruppen setzen
  DEFAULT_EX.forEach(([name, ts, mn, mx, inc, g], i) => {
    const ex = d.exercises.find(e => e.name.toLowerCase() === name.toLowerCase());
    if (!ex) d.exercises.push({ ...newExercise(name, ts, mn, mx, inc, g), createdAt: 1 + i });
    else if (ex.group === undefined) ex.group = g;
  });
  // Laufplan v2: Stufe „5 × 6 Min.“ nach „4 × 6 Min.“ eingefügt, gespeicherte Stufen verschieben
  if (!d.runPlanV) {
    if (d.run.stage >= 1) d.run.stage++;
    else if (!d.runs.length) d.run.stage = 1;   // laut Florian ist er schon bei 5 × 6 Min.
    d.runs.forEach(r => { if (r.stage >= 1) r.stage++; });
    d.runPlanV = 2;
  }
  // Laufplan v3: Stufe „3 × 10 Min.“ nach „3 × 8 Min.“ eingefügt (Index 3)
  if (d.runPlanV < 3) {
    if (d.run.stage >= 3) d.run.stage++;
    else if (d.run.stage === 2) d.run.stage = 3;   // Florian ist laut eigener Angabe jetzt bei 3 × 10 Min.
    d.runs.forEach(r => { if (r.stage >= 3) r.stage++; });
    d.runPlanV = 3;
  }
  d.v = 2;
  return d;
}

// ---------- Krypto ----------
const te = new TextEncoder(), td = new TextDecoder();
function b64(buf) { const b = new Uint8Array(buf); let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return btoa(s); }
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
async function deriveKey(pw, salt) {
  const base = await crypto.subtle.importKey('raw', te.encode(pw), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 310000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
/* Tresor-Prinzip: Die Daten sind mit einem zufälligen Datenschlüssel verschlüsselt.
   Dieser Schlüssel liegt dreifach "eingepackt" bei: mit deinem Passwort, mit dem
   Wiederherstellungscode und optional mit Face ID. Jeder davon öffnet die Daten. */
const rand = n => crypto.getRandomValues(new Uint8Array(n));
async function aesEnc(key, bytes) { const iv = rand(12); const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes); return { iv: b64(iv), ct: b64(ct) }; }
async function aesDec(key, box) { return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(box.iv) }, key, unb64(box.ct))); }
const importAes = raw => crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function genCode() { const r = rand(20); let c = ''; for (let i = 0; i < 20; i++) { c += CODE_CHARS[r[i] % 32]; if (i % 4 === 3 && i < 19) c += '-'; } return c; }
const normCode = c => String(c).toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/O/g, '0').replace(/I/g, '1');
let DKRAW = null, WRAP = null;
async function wrapSecret(secret, saltB64) { return aesEnc(await deriveKey(secret, unb64(saltB64)), DKRAW); }
async function openWithSecret(secret, saltB64, box) { DKRAW = await aesDec(await deriveKey(secret, unb64(saltB64)), box); KEY = await importAes(DKRAW); }
async function newVault(pw) {
  DKRAW = rand(32); KEY = await importAes(DKRAW);
  const code = genCode();
  WRAP = { salt: b64(rand(16)), rsalt: b64(rand(16)) };
  WRAP.pw = await wrapSecret(pw, WRAP.salt);
  WRAP.rc = await wrapSecret(normCode(code), WRAP.rsalt);
  return code;
}
async function setNewPassword(pw) { WRAP = { ...WRAP, salt: b64(rand(16)) }; WRAP.pw = await wrapSecret(pw, WRAP.salt); }
async function setNewCode() { const code = genCode(); WRAP = { ...WRAP, rsalt: b64(rand(16)) }; WRAP.rc = await wrapSecret(normCode(code), WRAP.rsalt); return code; }
async function encryptStr(str, key = KEY, wrap = WRAP) {
  const box = await aesEnc(key, te.encode(str));
  return { v: 3, app: 'FitTrack', wrap, ...box, updated: Date.now() };
}
async function readData(blob) { return JSON.parse(td.decode(await aesDec(KEY, blob))); }
// Öffnet einen Datensatz mit Passwort oder Wiederherstellungscode. Gibt {data, via, needsCode} zurück.
async function openBlob(blob, secret) {
  if (blob.v === 2) { // alte Version ohne Wiederherstellungscode
    const k = await deriveKey(secret, unb64(blob.salt));
    const data = JSON.parse(td.decode(await aesDec(k, blob)));
    const code = await newVault(secret);
    return { data, via: 'pw', newCode: code };
  }
  const w = blob.wrap;
  try { await openWithSecret(secret, w.salt, w.pw); WRAP = w; return { data: await readData(blob), via: 'pw' }; }
  catch (e) {
    if (normCode(secret).length !== 20) throw e;
    await openWithSecret(normCode(secret), w.rsalt, w.rc); WRAP = w;
    return { data: await readData(blob), via: 'code' };
  }
}
// Face ID über WebAuthn (PRF-Erweiterung, ab iOS 18)
const bioSupported = () => !!(window.PublicKeyCredential && navigator.credentials);
async function prfOutput(credId, psalt) {
  const a = await navigator.credentials.get({ publicKey: { challenge: rand(32), allowCredentials: [{ type: 'public-key', id: credId }], userVerification: 'required', timeout: 60000, extensions: { prf: { eval: { first: psalt } } } } });
  const out = a.getClientExtensionResults().prf?.results?.first;
  if (!out) throw new Error('PRF');
  return new Uint8Array(out);
}
async function enableBio() {
  const psalt = rand(32);
  const cred = await navigator.credentials.create({ publicKey: {
    challenge: rand(32), rp: { name: 'FitTrack', id: location.hostname }, user: { id: rand(16), name: 'FitTrack', displayName: 'FitTrack' },
    pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
    authenticatorSelection: { authenticatorAttachment: 'platform', residentKey: 'preferred', userVerification: 'required' }, timeout: 60000,
    extensions: { prf: { eval: { first: psalt } } } } });
  const ext = cred.getClientExtensionResults().prf;
  if (!ext || ext.enabled === false) throw new Error('PRF');
  let out = ext.results?.first ? new Uint8Array(ext.results.first) : await prfOutput(cred.rawId, psalt);
  const box = await aesEnc(await importAes(out), DKRAW);
  WRAP = { ...WRAP, bio: { cred: b64(cred.rawId), psalt: b64(psalt), ...box } };
}
async function openWithBio(blob) {
  const b = blob.wrap.bio;
  const out = await prfOutput(unb64(b.cred), unb64(b.psalt));
  DKRAW = await aesDec(await importAes(out), b); KEY = await importAes(DKRAW); WRAP = blob.wrap;
  return readData(blob);
}

// ---------- Speichern ----------
let saveChain = Promise.resolve();
function persistLocal() {
  if (!S || !KEY) return saveChain;
  const snap = JSON.stringify(S), key = KEY, wrap = WRAP;
  saveChain = saveChain.then(async () => {
    lastBlob = await encryptStr(snap, key, wrap);
    try { localStorage.setItem(EKEY, JSON.stringify(lastBlob)); }
    catch (e) { toast('Speichern im Browser fehlgeschlagen'); }
  }).catch(e => console.error(e));
  return saveChain;
}
function save() { persistLocal(); scheduleBackup(); }

// ---------- Backup auf GitHub ----------
let backupTimer = null, backupBusy = false;
function scheduleBackup(delay = 8000) {
  if (!S?.sync?.token) return;
  clearTimeout(backupTimer);
  backupTimer = setTimeout(doBackup, delay);
}
function ghFetch(path, token, opts = {}, raw = false) {
  return fetch(API + path, { ...opts, cache: 'no-store', headers: {
    Authorization: 'Bearer ' + token, 'X-GitHub-Api-Version': '2022-11-28',
    Accept: raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json', ...(opts.headers || {}) } });
}
async function doBackup() {
  if (!S?.sync?.token || backupBusy) return;
  backupBusy = true;
  const D = S;
  try {
    await persistLocal();
    const content = b64(te.encode(JSON.stringify(lastBlob)));
    const put = sha => ghFetch('backup.json', D.sync.token, { method: 'PUT', body: JSON.stringify({ message: 'Backup ' + new Date().toISOString(), content, ...(sha ? { sha } : {}) }) });
    let r = await put(D.sync.sha);
    if (r.status === 409 || r.status === 422) {
      const g = await ghFetch('backup.json', D.sync.token);
      r = await put(g.ok ? (await g.json()).sha : undefined);
    }
    if (r.status === 401 || r.status === 403) throw new Error('Token ungültig oder ohne Schreibrecht');
    if (!r.ok) throw new Error('GitHub antwortet mit Fehler ' + r.status);
    const j = await r.json();
    D.sync.sha = j.content.sha; D.sync.lastOk = Date.now(); D.sync.lastErr = '';
    if (D.sync.keyFor !== b64(DKRAW).slice(0, 8)) await uploadKeyFile(D);
  } catch (e) {
    D.sync.lastErr = navigator.onLine === false ? 'Offline, wird nachgeholt' : String(e.message || e);
    clearTimeout(backupTimer); backupTimer = setTimeout(doBackup, 60000);
  } finally {
    backupBusy = false; if (S === D) persistLocal();
    if (S && route().v === 'home') { const l = $('#bsLine'), b = backupState(); if (l) { l.textContent = '☁️ ' + b.text; l.className = b.ok ? 'muted' : 'orange'; } }
    else if (S && route().v === 'settings' && !$('#modal').innerHTML && !document.activeElement?.matches('input,textarea')) render();
  }
}
// Notschlüssel im privaten Repo: Damit kommst du mit deinem GitHub-Zugang wieder an die Daten,
// falls du das App-Passwort vergisst. Er liegt nur im privaten Repo fittrack-backup.
async function uploadKeyFile(D) {
  if (!DKRAW) return;
  const g = await ghFetch('schluessel.json', D.sync.token);
  const sha = g.ok ? (await g.json()).sha : undefined;
  const content = b64(te.encode(JSON.stringify({ app: 'FitTrack', info: 'Notschlüssel für "Passwort vergessen". Nicht teilen, Repo privat lassen.', dk: b64(DKRAW), created: new Date().toISOString() }, null, 1)));
  const r = await ghFetch('schluessel.json', D.sync.token, { method: 'PUT', body: JSON.stringify({ message: 'Notschlüssel', content, ...(sha ? { sha } : {}) }) });
  if (r.ok) D.sync.keyFor = b64(DKRAW).slice(0, 8);
}
async function fetchKeyFile(token) {
  const r = await ghFetch('schluessel.json', token, {}, true);
  if (r.status === 401 || r.status === 403 || r.status === 404) throw new Error(r.status === 404 ? 'nokey' : 'token');
  if (!r.ok) throw new Error('net');
  return unb64((await r.json()).dk);
}
function backupState() {
  if (!S.sync.token) return { ok: false, text: 'Backup nicht eingerichtet' };
  if (S.sync.lastErr) return { ok: false, text: 'Backup-Problem: ' + S.sync.lastErr };
  if (S.sync.lastOk) return { ok: true, text: 'Backup ' + relTime(S.sync.lastOk) };
  return { ok: true, text: 'Backup eingerichtet' };
}

// Startdaten aus dem Claude-Chat (liegen im privaten Backup-Repo)
async function importFromRepo(token, silent) {
  const r = await ghFetch('import.json', token, {}, true);
  if (r.status === 404) { if (!silent) toast('Keine Startdaten gefunden'); return null; }
  if (!r.ok) throw new Error('Fehler ' + r.status);
  const d = await r.json();
  let nFood = 0, nDiary = 0, nTopics = 0, nSleep = 0;
  if (d.goals) {
    for (const k of ['goalKcal', 'goalProtein', 'bodyWeight']) if (d.goals[k]) S.settings[k] = d.goals[k];
  }
  const daysWithFood = new Set(S.food.map(e => dayKey(e.date)));
  for (const f of d.food || []) {
    if (daysWithFood.has(f.day)) continue;
    S.food.push({ id: uid(), name: 'Tagessumme (aus dem Chat)', date: keyToTs(f.day) + 12 * 3600e3, kcal: f.kcal, protein: f.protein, carbs: 0, fat: 0, fiber: 0, veg: 0, imported: true });
    nFood++;
  }
  for (const [day, e] of Object.entries(d.diary || {})) {
    if (!S.diary[day]) {
      S.diary[day] = { mood: e.mood, emotions: e.emotions || [], activities: e.activities || [], good: e.good || '', note: e.note || '', updated: e.updated || new Date().toISOString() };
      nDiary++;
    }
    if (e.sleepHours && !S.sleep.some(n => n.day === day)) { S.sleep.push({ id: uid(), day, hours: e.sleepHours, q: e.sleepQuality ? Math.min(5, e.sleepQuality) : 0 }); nSleep++; }
  }
  for (const t of d.topics || []) if (!S.topics.some(x => x.id === t.id)) { S.topics.push(t); nTopics++; }
  if (d.run && d.run.pace) S.settings.pace = d.run.pace;
  S.importDone = true; save();
  return { nFood, nDiary, nTopics, nSleep };
}

// ---------- Hilfsfunktionen ----------
const $ = sel => document.querySelector(sel);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n, d = 1) => (Math.round(n * 10 ** d) / 10 ** d).toLocaleString('de-DE', { maximumFractionDigits: d });
const kg = n => fmt(n, 2) + ' kg';
const int = n => Math.round(n).toLocaleString('de-DE');
const mmss = s => Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
const hm = min => `${Math.floor(min / 60)} h ${String(Math.round(min % 60)).padStart(2, '0')} min`;
function parseNum(t) { const s = String(t ?? '').replace(',', '.').trim(); if (s === '') return null; const n = Number(s); return isFinite(n) ? n : null; }
const pad2 = n => String(n).padStart(2, '0');
const dayKey = ts => { const d = new Date(ts); return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`; };
const startOfDay = ts => { const d = new Date(ts); d.setHours(0, 0, 0, 0); return d.getTime(); };
const addDays = (ts, n) => { const d = new Date(ts); d.setDate(d.getDate() + n); return d.getTime(); };
const keyToTs = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d).getTime(); };
const daysAgo = ts => Math.round((startOfDay(Date.now()) - startOfDay(ts)) / 864e5);
const timeStr = ts => new Date(ts).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
const dateLong = ts => new Date(ts).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' });
const dateShort = ts => new Date(ts).toLocaleDateString('de-DE', { day: 'numeric', month: 'short', year: 'numeric' });
const dm = ts => new Date(ts).toLocaleDateString('de-DE', { day: 'numeric', month: 'short' });
const wdNarrow = ts => new Date(ts).toLocaleDateString('de-DE', { weekday: 'short' }).slice(0, 2);
function relDay(ts) {
  const diff = daysAgo(ts);
  if (diff === 0) return 'heute'; if (diff === 1) return 'gestern';
  if (diff < 7) return `vor ${diff} Tagen`; if (diff < 14) return 'vor 1 Woche';
  if (diff < 60) return `vor ${Math.floor(diff / 7)} Wochen`; return dateShort(ts);
}
function relTime(ts) {
  const m = Math.round((Date.now() - ts) / 60000);
  if (m < 1) return 'gerade eben'; if (m < 60) return `vor ${m} Min.`;
  if (m < 1440) return `vor ${Math.round(m / 60)} Std.`; return relDay(ts);
}
function localInput(ts) { const d = new Date(ts); return `${dayKey(ts)}T${pad2(d.getHours())}:${pad2(d.getMinutes())}`; }
function moodColor(m) { const t = (m - 1) / 9; return `hsl(${((262 + t * 136) % 360).toFixed(0)} ${(36 + t * 40).toFixed(0)}% ${(58 - t * 4).toFixed(0)}%)`; }
let toastT;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => t.hidden = true, 2600); }

const exById = id => S.exercises.find(e => e.id === id);
const woById = id => S.workouts.find(w => w.id === id);

// ---------- Trainingslogik ----------
function sessions(exId, excludeWid) {
  const valid = new Set(S.workouts.map(w => w.id));
  const groups = {};
  for (const s of S.sets) {
    if (s.exId !== exId || s.wId === excludeWid || !valid.has(s.wId) || s.drop) continue;
    (groups[s.wId] = groups[s.wId] || []).push(s);
  }
  return Object.values(groups).map(g => g.sort((a, b) => a.date - b.date)).sort((a, b) => b[0].date - a[0].date);
}
const roundTo = (x, step) => Math.max(step, Math.round(x / step) * step);
/* Double Progression mit Rückmeldung:
   - alle Ziel-Sätze am oberen Ende  -> Gewicht erhöhen
   - Sätze unter dem unteren Ende     -> 1× halten, 2× hintereinander -> Gewicht reduzieren
   - sonst                            -> halten und eine Wdh. mehr  */
function suggestion(ex, excludeWid) {
  const ss = sessions(ex.id, excludeWid);
  const last = ss[0];
  if (!last || !last.length) return null;
  const top = Math.max(...last.map(s => s.weight));
  const working = last.filter(s => s.weight === top);
  const hitAll = working.length >= ex.targetSets && working.slice(0, ex.targetSets).every(s => s.reps >= ex.repMax);
  if (hitAll) {
    const w = top + ex.inc;
    return { kind: 'up', weight: w, reps: ex.repMin, text: `Letztes Mal alle ${ex.targetSets} Sätze mit ${ex.repMax}+ sauberen Wdh. Zeit, auf ${kg(w)} zu erhöhen!` };
  }
  const minReps = Math.min(...working.map(s => s.reps));
  if (minReps < ex.repMin) {
    const prev = ss[1];
    const prevFail = prev && Math.max(...prev.map(s => s.weight)) === top && Math.min(...prev.filter(s => s.weight === top).map(s => s.reps)) < ex.repMin;
    if (prevFail) {
      const w = roundTo(top * 0.9, ex.inc);
      return { kind: 'down', weight: w, reps: ex.repMin, text: `Zweimal hintereinander unter ${ex.repMin} Wdh. bei ${kg(top)}. Geh auf ${kg(w)} runter, mach alle Sätze sauber im Bereich ${ex.repMin}–${ex.repMax} und steigere dich dann wieder hoch.` };
    }
    return { kind: 'hold', weight: top, reps: ex.repMin, text: `Letztes Mal unter ${ex.repMin} Wdh. Bleib bei ${kg(top)} und versuch, in allen Sätzen mindestens ${ex.repMin} saubere Wdh. zu schaffen. Klappt das wieder nicht, geht's etwas runter.` };
  }
  const reps = Math.min(Math.max(minReps + 1, ex.repMin), ex.repMax);
  const missing = working.length < ex.targetSets ? `Ziel: ${ex.targetSets} Sätze` : `Ziel: alle Sätze mit ${ex.repMax} Wdh.`;
  let text = `Gewicht halten (${kg(top)}) und eine Wdh. mehr versuchen. ${missing}, dann wird erhöht.`;
  // Stagnation: 4 Trainings gleiches Gewicht ohne mehr Wdh.
  if (ss.length >= 4) {
    const tops = ss.slice(0, 4).map(s => Math.max(...s.map(x => x.weight)));
    const vol = ss.slice(0, 4).map(s => s.filter(x => x.weight === top).reduce((a, x) => a + x.reps, 0));
    if (tops.every(t => t === top) && vol[0] <= vol[3]) text += ' Du steckst seit 4 Trainings fest: Achte auf Schlaf und Eiweiß, oder mach eine Woche etwas leichter.';
  }
  return { kind: 'hold', weight: top, reps, text };
}
function progressPoints(exId) {
  return sessions(exId).reverse().map(s => ({ date: s[0].date, v: Math.max(...s.map(x => x.weight * (1 + x.reps / 30))) }));
}
const workoutSets = w => S.sets.filter(s => s.wId === w.id);
function workoutSummary(w) {
  const sets = workoutSets(w);
  const exCount = new Set(sets.map(s => s.exId)).size;
  const vol = sets.reduce((a, s) => a + s.weight * s.reps, 0);
  const nd = sets.filter(s => s.drop).length;
  const parts = [`${exCount} Übungen`, `${sets.length - nd} Sätze${nd ? ` + ${nd} Drop` : ''}`, `${int(vol)} kg Volumen`];
  if (w.endDate) parts.push('⏱ ' + durTxt(w.endDate - w.date));
  return parts.join(' · ');
}
const doneWorkouts = () => S.workouts.filter(w => w.endDate).sort((a, b) => b.date - a.date);
function lastOfType(t) { return doneWorkouts().find(w => w.type === t); }
/* Rotation ohne feste Wochentage: Rücken -> Oberkörper -> Beine -> ...
   Beine höchstens 1× pro Woche (wird übersprungen, wenn < 6 Tage her). Verpasste Tage verschieben einfach alles. */
function nextType() {
  const last = doneWorkouts().find(w => w.type);
  let i = last ? (ORDER.indexOf(last.type) + 1) % ORDER.length : 0;
  for (let n = 0; n < ORDER.length; n++) {
    const t = ORDER[(i + n) % ORDER.length];
    if (t === 'legs') { const l = lastOfType('legs'); if (l && daysAgo(l.date) < 6) continue; }
    return t;
  }
  return 'pull';
}
function legsInfo() {
  const l = lastOfType('legs');
  if (!l) return 'Beine: noch nicht in der Rotation trainiert';
  const d = daysAgo(l.date);
  return d < 6 ? `Beine erst wieder in ${6 - d} ${6 - d === 1 ? 'Tag' : 'Tagen'} (max. 1× pro Woche)` : `Beine zuletzt ${relDay(l.date)}`;
}
const typeExercises = t => S.exercises.filter(e => e.group === t).sort((a, b) => a.createdAt - b.createdAt);

// ---------- Laufen ----------
const runStage = () => STAGES[Math.min(S.run.stage, STAGES.length - 1)];
const lastRun = () => [...S.runs].sort((a, b) => b.date - a.date)[0];
function runAvailability() {
  const l = lastRun();
  if (!l) return { ok: true, text: 'Heute möglich' };
  const d = daysAgo(l.date);
  if (l.knee === 'pain' && d < 3) return { ok: false, text: `Knie schonen: wieder ab ${d === 2 ? 'morgen' : 'in ' + (3 - d) + ' Tagen'}` };
  if (d === 0) return { ok: false, text: 'Heute schon gelaufen. Nächster Lauf übermorgen' };
  if (d === 1) return { ok: false, text: 'Heute Ruhetag, morgen wieder laufen' };
  return { ok: true, text: 'Heute möglich' };
}
const runKm = (min) => min * S.settings.pace / 60;
const weekStartTs = () => addDays(startOfDay(Date.now()), -((new Date().getDay() + 6) % 7));
function stabiInfo() {
  const last = [...S.stabi].sort((a, b) => b.date - a.date)[0];
  const week = S.stabi.filter(x => x.date >= weekStartTs()).length;
  const d = last ? daysAgo(last.date) : null;
  const due = week < 3 && d !== 0;
  const text = d === null ? 'Noch nie gemacht' : d === 0 ? 'Heute schon erledigt ✓' : d === 1 ? 'Zuletzt gestern' : `Zuletzt vor ${d} Tagen`;
  return { week, due, text, last };
}

// ---------- Körper ----------
const bodySorted = () => [...S.body].sort((a, b) => b.date - a.date);
function addBody(weight, waist, date = Date.now()) {
  if (!weight && !waist) return;
  const k = dayKey(date);
  let e = S.body.find(x => dayKey(x.date) === k);
  if (!e) { e = { id: uid(), date }; S.body.push(e); }
  if (weight) { e.weight = weight; const latest = bodySorted().find(x => x.weight); if (latest) S.settings.bodyWeight = latest.weight; }
  if (waist) e.waist = waist;
}
function bodyTrend() {
  // kg pro Woche aus den letzten 28 Tagen (lineare Regression)
  const pts = S.body.filter(x => x.weight && x.date > addDays(Date.now(), -28));
  if (pts.length < 3) return null;
  const span = (Math.max(...pts.map(p => p.date)) - Math.min(...pts.map(p => p.date))) / 864e5;
  if (span < 10) return null;
  const xs = pts.map(p => p.date / 864e5), ys = pts.map(p => p.weight);
  const mx = xs.reduce((a, b) => a + b) / xs.length, my = ys.reduce((a, b) => a + b) / ys.length;
  let num = 0, den = 0; xs.forEach((x, i) => { num += (x - mx) * (ys[i] - my); den += (x - mx) ** 2; });
  return den ? num / den * 7 : null;
}

// ---------- Ernährung ----------
function dayTotals(key) {
  const t = { day: key, kcal: 0, protein: 0, fiber: 0, veg: 0, count: 0, detail: 0 };
  for (const e of S.food) if (dayKey(e.date) === key) {
    t.kcal += e.kcal; t.protein += e.protein; t.fiber += e.fiber; t.veg += e.veg; t.count++; if (!e.imported) t.detail++;
  }
  return t;
}
const lastNKeys = n => Array.from({ length: n }, (_, i) => dayKey(addDays(Date.now(), i - n + 1)));

// ---------- Schlaf ----------
function sleepMinutes(n) {
  if (n.hours) return n.hours * 60;
  const [bh, bm] = n.bed.split(':').map(Number), [wh, wm] = n.wake.split(':').map(Number);
  let m = (wh * 60 + wm) - (bh * 60 + bm); if (m <= 0) m += 1440; return m;
}
const nightsSorted = () => [...S.sleep].sort((a, b) => b.day.localeCompare(a.day));
function sleepAvg7() {
  const r = S.sleep.filter(n => keyToTs(n.day) > addDays(startOfDay(Date.now()), -7));
  return r.length ? { avg: r.reduce((a, n) => a + sleepMinutes(n), 0) / r.length, n: r.length } : null;
}

// ---------- Diagramme ----------
function barChart(items, goal, h = 150) {
  while (items.length < 7) items = [...items, { v: 0, l: '', c: 'transparent' }];
  const W = 320, top = 16, bottom = 20, ch = h - top - bottom;
  const max = Math.max(goal || 0, ...items.map(i => i.v), 1) * 1.1;
  const bw = W / items.length;
  let out = `<svg viewBox="0 0 ${W} ${h}" role="img">`;
  items.forEach((it, i) => {
    const bh = it.v / max * ch, x = i * bw + bw * .18;
    out += `<rect x="${x}" y="${top + ch - bh}" width="${bw * .64}" height="${Math.max(bh, 0)}" rx="4" fill="${it.c}"/>`;
    if (it.l) out += `<text x="${i * bw + bw / 2}" y="${h - 5}" text-anchor="middle">${esc(it.l)}</text>`;
  });
  if (goal) {
    const y = top + ch - goal / max * ch;
    out += `<line x1="0" x2="${W}" y1="${y}" y2="${y}" stroke="currentColor" stroke-opacity=".45" stroke-dasharray="4 4"/><text x="2" y="${y - 4}">Ziel</text>`;
  }
  return `<div class="chart">${out}</svg></div>`;
}
function lineChart(points, h = 170) {
  const W = 320, l = 34, r = 10, top = 12, bottom = 22;
  const vals = points.map(p => p.v);
  let mn = Math.min(...vals), mx = Math.max(...vals);
  if (mx - mn < 1) { mn -= 1; mx += 1; }
  const pad = (mx - mn) * .1; mn -= pad; mx += pad;
  const t0 = points[0].date, t1 = points[points.length - 1].date;
  const X = t => l + (t1 === t0 ? .5 : (t - t0) / (t1 - t0)) * (W - l - r);
  const Y = v => top + (1 - (v - mn) / (mx - mn)) * (h - top - bottom);
  const path = points.map((p, i) => `${i ? 'L' : 'M'}${X(p.date).toFixed(1)},${Y(p.v).toFixed(1)}`).join(' ');
  let out = `<svg viewBox="0 0 ${W} ${h}"><path d="${path}" fill="none" stroke="var(--accent)" stroke-width="2.5" stroke-linejoin="round"/>`;
  points.forEach(p => out += `<circle cx="${X(p.date)}" cy="${Y(p.v)}" r="3.5" fill="var(--accent)"/>`);
  out += `<text x="0" y="${Y(mx - pad) + 4}">${int(mx - pad)}</text><text x="0" y="${Y(mn + pad) + 4}">${int(mn + pad)}</text>`;
  out += `<text x="${l}" y="${h - 5}">${dm(t0)}</text><text x="${W - r}" y="${h - 5}" text-anchor="end">${dm(t1)}</text>`;
  return `<div class="chart">${out}</svg></div>`;
}

// ---------- UI-Bausteine ----------
const sec = t => `<div class="sec">${t}</div>`;
const foot = t => `<div class="foot">${t}</div>`;
function pageHead(title, { back, left = '', right = '', small = false } = {}) {
  return `<div class="top"><div class="left">${back ? `<a class="back" href="${back[0]}">${back[1]}</a>` : left}</div><div class="right">${right}</div></div>
    <h1 class="${small ? 'small' : ''}">${esc(title)}</h1>`;
}
function stepper(label, target, display) {
  return `<div class="row"><div class="grow">${label}: <b class="num">${display}</b></div>
    <div class="stepper"><button data-act="step" data-t="${target}" data-d="-1" aria-label="weniger">−</button><button data-act="step" data-t="${target}" data-d="1" aria-label="mehr">+</button></div></div>`;
}
const STEPS = {
  'settings:defaultRest': [15, 15, 600], 'settings:goalKcal': [50, 1200, 5000], 'settings:goalProtein': [5, 40, 300],
  'settings:goalFiber': [1, 10, 60], 'settings:goalVeg': [50, 100, 1000], 'settings:bodyWeight': [1, 40, 200],
  'settings:goalSleep': [0.5, 5, 10], 'settings:pace': [0.1, 5, 15],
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
const tipRow = (ic, text) => `<div class="row tip"><span class="ic">${ic}</span><div>${text}</div></div>`;

// ---------- Sperrbildschirm ----------
let lockMode = 'unlock';
function vLock() {
  const hasData = !!localStorage.getItem(EKEY);
  const legacy = !!localStorage.getItem(LEGACY);
  let bioOk = false; try { bioOk = !!JSON.parse(localStorage.getItem(EKEY))?.wrap?.bio && bioSupported(); } catch (e) { /* egal */ }
  const logo = `<img class="logo" src="icons/icon-192.png" alt="">`;
  if (lockMode === 'restore') {
    return `<div class="lock">${logo}<h1>Backup laden</h1><p>Hol deine Daten aus dem privaten GitHub-Backup auf dieses Gerät.</p>
      <input id="l_token" placeholder="GitHub-Token (github_pat_…)" autocomplete="off" autocapitalize="off" spellcheck="false">
      <input id="l_pw" type="password" placeholder="Dein FitTrack-Passwort" autocomplete="current-password">
      <div class="alt" style="margin:0 0 10px"><button data-act="lockMode" data-m="forgot">Passwort vergessen?</button></div>
      <div class="err" id="l_err"></div>
      <button class="btn" data-act="doRestore">Wiederherstellen</button>
      <div class="alt"><button data-act="lockMode" data-m="${hasData ? 'unlock' : 'setup'}">Zurück</button></div></div>`;
  }
  if (lockMode === 'forgot') {
    return `<div class="lock">${logo}<h1>Passwort vergessen?</h1><p>Kein Problem: Mit deinem GitHub-Zugang kommst du wieder an alle Daten und legst ein neues Passwort fest.</p>
      <input id="l_code" placeholder="GitHub-Token (github_pat_…) oder Wiederherstellungscode" autocomplete="off" autocapitalize="off" spellcheck="false">
      <input id="l_pw" type="password" placeholder="Neues Passwort (mind. 6 Zeichen)" autocomplete="new-password">
      <input id="l_pw2" type="password" placeholder="Neues Passwort wiederholen" autocomplete="new-password">
      <div class="err" id="l_err"></div>
      <button class="btn" data-act="doForgot">Neues Passwort festlegen</button>
      <p style="margin-top:14px;font-size:13px">Den alten Token findest du nicht mehr? Leg auf github.com unter Einstellungen → Developer settings → Fine-grained tokens einfach einen neuen an (nur für das Repo „fittrack-backup“, Contents: Read and write).</p>
      <div class="alt"><button data-act="lockMode" data-m="${hasData ? 'unlock' : 'setup'}">Zurück</button></div></div>`;
  }
  if (!hasData) {
    return `<div class="lock">${logo}<h1>Willkommen bei FitTrack</h1>
      <p>Leg ein Passwort fest. Nur damit kommst du in die App, und deine Daten werden damit verschlüsselt.</p>
      <input id="l_pw" type="password" placeholder="Neues Passwort (mind. 6 Zeichen)" autocomplete="new-password">
      <input id="l_pw2" type="password" placeholder="Passwort wiederholen" autocomplete="new-password">
      <div class="err" id="l_err"></div>
      <button class="btn" data-act="doSetup">Passwort festlegen</button>
      <p style="margin-top:14px;font-size:13px">Vergessen ist nicht schlimm: Sobald das GitHub-Backup eingerichtet ist, kommst du mit deinem GitHub-Zugang wieder rein.${legacy ? ' Deine bisherigen Einträge werden übernommen.' : ''}</p>
      <div class="alt"><button data-act="lockMode" data-m="restore">Ich habe schon ein Backup</button></div></div>`;
  }
  return `<div class="lock">${logo}<h1>FitTrack</h1><p>Gesperrt. Gib dein Passwort ein.</p>
    <input id="l_pw" type="password" placeholder="Passwort" autocomplete="current-password" enterkeyhint="go">
    <div class="err" id="l_err"></div>
    <button class="btn" data-act="doUnlock">Entsperren</button>
    ${bioOk ? '<button class="btn grey" style="margin-top:10px" data-act="doBio">Mit Face ID entsperren</button>' : ''}
    <div class="alt"><button data-act="lockMode" data-m="forgot">Passwort vergessen?</button></div>
    <div class="alt" style="margin-top:8px"><button data-act="lockMode" data-m="restore">Daten aus Backup laden</button></div></div>`;
}
function lockErr(msg) { const e = $('#l_err'); if (e) e.textContent = msg; }
function afterUnlock() {
  lockMode = 'unlock';
  if (!location.hash || location.hash === '#') location.hash = '#home';
  render(); updTimer(); syncWakeLock();
  if (S.timer) { if (Date.now() >= S.timer.end) { S.timer = null; persistLocal(); } else startTick(); }
  if (S.sync.token) scheduleBackup(3000);
}
function lockNow() {
  clearTimeout(backupTimer);
  if (S?.sync?.token) doBackup();
  S = null; KEY = null; DKRAW = null; WRAP = null; lockMode = 'unlock';
  closeModal(); render(); updTimer();
}

// ---------- Ansichten ----------
const drafts = {};
let diaryDraft = null;

function vHome() {
  const st = S.settings, now = Date.now(), h = new Date().getHours();
  const greet = h < 11 ? 'Guten Morgen' : h < 18 ? 'Hallo' : 'Guten Abend';
  const active = S.workouts.find(w => !w.endDate);
  const nt = nextType(), T = TYPES[nt];
  const weekStart = addDays(startOfDay(now), -((new Date().getDay() + 6) % 7));
  const gymWeek = doneWorkouts().filter(w => w.date >= weekStart).length;
  const runWeek = S.runs.filter(r => r.date >= weekStart).length;
  const t = dayTotals(dayKey(now));
  const ra = runAvailability(), rs = runStage();
  const todayDiary = S.diary[dayKey(now)];
  const lastNight = S.sleep.find(n => n.day === dayKey(now));
  const bs = backupState();
  let h1 = `<div class="hero"><a class="gear" href="#settings" aria-label="Einstellungen">⚙︎</a>
    <div class="greet">${greet} · ${esc(dateLong(now))}</div><h1>Heute</h1>
    <div class="pills"><span>🏋️ ${gymWeek}× Gym diese Woche</span><span>🏃 ${runWeek}× Laufen</span>${todayDiary ? `<span>💭 Stimmung ${todayDiary.mood}/10</span>` : ''}</div></div>`;
  if (!S.sync.token) h1 += `<div class="card" style="margin-top:12px"><a class="tile" href="#settings"><span class="badge b-pink">☁️</span><div class="grow"><div class="ttl" style="color:var(--text)">Automatisches Backup einrichten</div><div class="sub">Einmal den GitHub-Schlüssel einfügen, dann sichert die App alles von allein.</div></div></a></div>`;
  h1 += sec('Training') + `<div class="card">` + (active
    ? `<div class="tile"><span class="badge b-green">▶︎</span><div class="grow"><div class="ttl">Training läuft</div><div class="sub">${esc(TYPES[active.type]?.name || 'Freies Training')}</div></div><a class="btn" href="#workout/${active.id}">Weiter</a></div>`
    : `<div class="tile"><span class="badge b-orange">${T.icon}</span><div class="grow"><div class="sub">Als Nächstes dran</div><div class="ttl">${T.name}</div><div class="sub">${esc(legsInfo())}</div></div><button class="btn" data-act="startWorkout" data-type="${nt}">Start</button></div>`) + `</div>`;
  h1 += sec('Laufen') + `<div class="card"><a class="tile" href="#run"><span class="badge b-blue">🏃</span><div class="grow"><div class="sub">Stufe ${S.run.stage + 1} von ${STAGES.length}</div><div class="ttl" style="color:var(--text)">${rs.t}</div><div class="sub ${ra.ok ? 'green' : ''}">${ra.text}</div></div></a>${(() => { const si = stabiInfo(); return si.due ? `<a class="tile" href="#stabi"><span class="badge b-green">🦵</span><div class="grow"><div class="ttl" style="color:var(--text)">Knie-Stabi</div><div class="sub">${si.week}× diese Woche, Ziel 2–3× · ca. 15 Min.</div></div></a>` : ''; })()}</div>`;
  h1 += sec('Essen heute') + `<div class="grid2">
    <a class="card mini" href="#nutrition"><div class="k">Kalorien</div><div class="v" style="color:var(--text)">${int(t.kcal)}</div><div class="prog"><div style="width:${Math.min(100, t.kcal / st.goalKcal * 100)}%;background:${t.kcal > st.goalKcal ? 'var(--red)' : 'var(--orange)'}"></div></div><div class="sub">Ziel ${int(st.goalKcal)}</div></a>
    <a class="card mini" href="#nutrition"><div class="k">Eiweiß</div><div class="v" style="color:var(--text)">${int(t.protein)} g</div><div class="prog"><div style="width:${Math.min(100, t.protein / st.goalProtein * 100)}%;background:var(--red)"></div></div><div class="sub">Ziel ${int(st.goalProtein)} g</div></a></div>
    <div style="margin-top:10px"><button class="btn grey" data-act="addFood">＋ Essen eintragen</button></div>`;
  h1 += sec('Wie geht\'s dir?') + `<div class="card">
    <a class="tile" href="#diary"><span class="badge b-indigo" ${todayDiary ? `style="background:${moodColor(todayDiary.mood)};color:#fff;font-weight:800"` : ''}>${todayDiary ? todayDiary.mood : '💭'}</span><div class="grow"><div class="ttl" style="color:var(--text)">${todayDiary ? 'Tagebuch: ' + MOODWORD[todayDiary.mood] : 'Wie war dein Tag?'}</div><div class="sub">${todayDiary ? 'Tippen zum Bearbeiten' : 'Tagebuch-Eintrag in 20 Sekunden'}</div></div></a>
    <a class="row link" href="#sleep"><span>😴</span><div class="grow" style="color:var(--text)">Schlaf letzte Nacht</div><span class="muted">${lastNight ? hm(sleepMinutes(lastNight)) : 'eintragen'}</span></a>
    <a class="row link" href="#body"><span>⚖️</span><div class="grow" style="color:var(--text)">Körpergewicht</div><span class="muted">${(() => { const b = bodySorted().find(x => x.weight); return b ? fmt(b.weight) + ' kg' : 'eintragen'; })()}</span></a></div>`;
  const tips = overallTips();
  if (tips.length) h1 += sec('Was du optimieren kannst') + `<div class="card">${tips.slice(0, 4).join('')}</div>`;
  h1 += `<div class="foot" style="text-align:center;margin-top:18px"><a id="bsLine" href="#settings" class="${bs.ok ? 'muted' : 'orange'}">☁️ ${esc(bs.text)}</a></div>`;
  return h1;
}

function overallTips() {
  const st = S.settings, tips = [];
  const days = lastNKeys(7).map(dayTotals).filter(d => d.count);
  if (days.length >= 3) {
    const p = days.reduce((a, d) => a + d.protein, 0) / days.length, k = days.reduce((a, d) => a + d.kcal, 0) / days.length;
    if (p < st.goalProtein * .9) tips.push(tipRow('🐟', `Eiweiß diese Woche im Schnitt ${int(p)} g, Ziel ${int(st.goalProtein)} g. Skyr, Hähnchen oder ein Shake helfen.`));
    const over = days.filter(d => d.kcal > st.goalKcal * 1.15).length;
    if (over >= 2) tips.push(tipRow('🔥', `An ${over} Tagen deutlich über dem Kalorienziel (Schnitt ${int(k)} kcal). Ein normaler Tag danach gleicht das aus, nicht hungern.`));
  }
  const l = lastOfType('legs');
  if (!l || daysAgo(l.date) >= 10) tips.push(tipRow('🦵', l ? `Beine zuletzt ${relDay(l.date)}. Nimm sie beim nächsten Training dran.` : 'Beine sind in der Rotation: einmal pro Woche reicht.'));
  const sa = sleepAvg7();
  if (sa && sa.avg / 60 < st.goalSleep - .5) tips.push(tipRow('😴', `Schlaf im Schnitt ${hm(sa.avg)} (Ziel ${fmt(st.goalSleep)} h). Muskeln wachsen im Schlaf, früher ins Bett lohnt sich.`));
  const lr = lastRun();
  if (lr && lr.knee && lr.knee !== 'ok') tips.push(tipRow('🦿', 'Dein Knie hat sich beim letzten Lauf gemeldet. Hüftübungen weitermachen und nur schmerzfrei steigern.'));
  const moods = lastNKeys(7).map(k => S.diary[k]).filter(Boolean);
  if (moods.length >= 3) {
    const avg = moods.reduce((a, e) => a + e.mood, 0) / moods.length;
    if (avg < 5) tips.push(tipRow('💛', `Deine Stimmung war diese Woche eher tief (Schnitt ${fmt(avg)}). Bewegung und Leute treffen tun dir laut Tagebuch meist gut. Nimm es auch mit in die Therapie.`));
  }
  return tips;
}

function vTraining() {
  const active = S.workouts.find(w => !w.endDate);
  const done = doneWorkouts();
  const nt = nextType();
  let h = pageHead('Training', { right: `<a href="#exercises">Übungen</a>` });
  if (active) h += `<div class="card"><a class="big-btn green" href="#workout/${active.id}">▶︎ Training fortsetzen</a></div>`;
  else {
    h += `<div class="card"><div class="tile"><span class="badge b-orange">${TYPES[nt].icon}</span><div class="grow"><div class="sub">Als Nächstes in der Rotation</div><div class="ttl">${TYPES[nt].name}</div>
      <div class="sub">${typeExercises(nt).map(e => esc(e.name)).join(', ')}</div></div></div>
      <div class="row"><button class="btn" data-act="startWorkout" data-type="${nt}">${TYPES[nt].short} starten</button></div></div>`;
    h += sec('Oder etwas anderes') + `<div class="card">` + ORDER.filter(t => t !== nt).map(t => `<button class="row link" style="width:100%;text-align:left" data-act="startWorkout" data-type="${t}"><span>${TYPES[t].icon}</span><div class="grow" style="color:var(--text)">${TYPES[t].name}</div></button>`).join('') +
      `<button class="row link" style="width:100%;text-align:left" data-act="startWorkout" data-type=""><span>✨</span><div class="grow" style="color:var(--text)">Freies Training</div></button></div>`;
    if (S.presets.length) h += sec('Meine Vorlagen') + `<div class="card">` + S.presets.map(p => `<div class="row"><span>⭐</span><button class="grow" style="text-align:left;color:var(--text)" data-act="startPreset" data-id="${p.id}"><div>${esc(p.name)}</div><div class="sub">${p.exIds.length} Übungen${p.type ? ' · ' + TYPES[p.type].short : ''}</div></button><button class="x" data-act="delPreset" data-id="${p.id}" aria-label="Vorlage löschen">×</button></div>`).join('') + `</div>`;
    h += foot(`Reihenfolge: Rücken → Oberkörper → Beine. Ohne feste Wochentage: Wenn du ein paar Tage nicht kannst, machst du einfach mit dem nächsten Training weiter. ${esc(legsInfo())}.`);
  }
  h += sec('Verlauf') + `<div class="card">` +
    (done.length ? done.map(w => `<a class="row link" href="#history/${w.id}"><div class="grow">
        <div style="color:var(--text)"><b>${esc(new Date(w.date).toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'short' }))}</b>${w.type ? `<span class="typechip">${TYPES[w.type].short}</span>` : ''}</div>
        <div class="sub">${workoutSummary(w)}</div></div></a>`).join('')
      : `<div class="row muted">Noch keine abgeschlossenen Trainings.</div>`) + `</div>`;
  return h;
}

function vWorkout(id) {
  const w = woById(id);
  if (!w || w.endDate) { location.hash = '#training'; return ''; }
  const exs = w.exIds.map(exById).filter(Boolean);
  let html = pageHead(TYPES[w.type]?.name || 'Freies Training', {
    back: ['#training', 'Training'], small: true,
    right: `<button data-act="restNow">⏱ ${mmss(S.settings.defaultRest)}</button><button data-act="finish"><b>Beenden</b></button>`
  });
  html += `<div class="sub" style="margin:-6px 0 8px 2px">⏱ Läuft seit ${timeStr(w.date)} · <b data-since="${w.date}">${durTxt(Date.now() - w.date)}</b></div>`;
  if (w.type === 'legs') html += `<div class="warnline" style="margin:-6px 0 8px 2px">Knie-Tipp: Kniebeuge und Beinpresse nur so tief und schwer, wie es schmerzfrei geht.</div>`;
  if (!exs.length) html += `<div class="card"><div class="hint muted">Füge deine erste Übung hinzu. Du siehst dann direkt, was du letztes Mal gemacht hast.</div></div>`;
  for (const ex of exs) html += exerciseCard(ex, w);
  html += `<div class="card" style="margin-top:22px"><button class="big-btn" data-act="pickEx">＋ Übung hinzufügen</button></div>`;
  if (exs.length) html += `<div style="margin-top:10px"><button class="btn grey" data-act="savePreset" data-w="${w.id}">⭐ Übungen als Vorlage speichern</button></div>`;
  return html;
}

function exerciseCard(ex, w) {
  const all = S.sets.filter(s => s.wId === w.id && s.exId === ex.id).sort((a, b) => a.date - b.date);
  const cur = all.filter(s => !s.drop);
  const last = sessions(ex.id, w.id)[0];
  const lastDrops = last ? S.sets.filter(s => s.drop && s.wId === last[0].wId && s.exId === ex.id) : [];
  const sug = suggestion(ex, w.id);
  const dk = w.id + ex.id;
  if (!drafts[dk]) {
    const l = cur[cur.length - 1];
    drafts[dk] = l ? { w: fmt(l.weight, 2), r: l.reps } : sug ? { w: fmt(sug.weight, 2), r: sug.reps } : { w: '', r: ex.repMin };
  }
  const d = drafts[dk];
  const col = { up: 'green', down: 'orange', hold: 'blue' };
  const ic = { up: '⬆︎', down: '⬇︎', hold: '＝' };
  let h = `<div class="sec flex"><b>${esc(ex.name)}</b><span>${cur.length}/${ex.targetSets} · ${ex.repMin}–${ex.repMax} Wdh. <button class="x" data-act="rmEx" data-ex="${ex.id}" aria-label="Aus Training entfernen">⋯</button></span></div><div class="card">`;
  if (last) h += `<div class="row"><div class="grow"><div class="sub">Letztes Mal · ${relDay(last[0].date)}</div>
      <div class="num">${last.map(s => `${fmt(s.weight, 2)}×${s.reps}`).join('&nbsp;&nbsp; ')}${lastDrops.length ? `&nbsp;&nbsp; <span class="muted">↘︎ ${lastDrops.map(s => `${fmt(s.weight, 2)}×${s.reps}`).join(' ')}</span>` : ''}</div></div></div>`;
  else h += `<div class="row sub">Erstes Mal diese Übung. Wähle ein Gewicht, mit dem du ${ex.repMin} bis ${ex.repMax} saubere Wdh. schaffst.</div>`;
  if (sug) h += `<div class="row suggest ${col[sug.kind]}"><span>${ic[sug.kind]}</span><span>${esc(sug.text)}</span></div>`;
  let n = 0;
  all.forEach(s => {
    if (s.drop) { h += `<div class="row drop"><span class="muted">↘︎</span><div class="grow muted">Dropsatz</div>
      <span class="num">${kg(s.weight)} × ${s.reps}</span><button class="x" data-act="delSet" data-id="${s.id}" aria-label="Dropsatz löschen">×</button></div>`; return; }
    n++;
    const flag = s.reps < ex.repMin ? ' <span class="orange sub">(unter Ziel)</span>' : s.reps >= ex.repMax ? ' <span class="green sub">(oben ✓)</span>' : '';
    h += `<div class="row"><span class="green">✓</span><div class="grow">Satz ${n}${flag}</div>
      <span class="num">${kg(s.weight)} × ${s.reps}</span><button class="x" data-act="delSet" data-id="${s.id}" aria-label="Satz löschen">×</button></div>`;
  });
  h += `<div class="row setin"><div class="w"><input class="field" inputmode="decimal" placeholder="kg" value="${esc(d.w)}" data-draft="${dk}"> kg</div>
      <div class="stepper"><button data-act="reps" data-k="${dk}" data-d="-1">−</button><b class="num" style="min-width:64px;text-align:center">${d.r} Wdh.</b><button data-act="reps" data-k="${dk}" data-d="1">+</button></div></div>
    ${d.drop ? `<div class="row"><button class="btn orangebtn" data-act="logSet" data-ex="${ex.id}" data-w="${w.id}" ${parseNum(d.w) == null ? 'disabled' : ''}>↘︎ Dropsatz speichern</button></div>
      <div class="row" style="justify-content:center"><button data-act="dropMode" data-k="${dk}" data-ex="${ex.id}">Abbrechen</button></div>`
    : `<div class="row"><button class="btn" data-act="logSet" data-ex="${ex.id}" data-w="${w.id}" ${parseNum(d.w) == null ? 'disabled' : ''}>✓ Satz ${cur.length + 1} speichern + Pause</button></div>
      ${all.length ? `<div class="row" style="justify-content:center"><button data-act="dropMode" data-k="${dk}" data-ex="${ex.id}">↘︎ Dropsatz anhängen</button></div>` : ''}`}</div>`;
  if (d.drop) h = h.replace('<div class="row setin">', `<div class="row sub orange" style="padding-bottom:0">Dropsatz: Gewicht runter und direkt ohne Pause weitermachen bis kurz vor Schluss.</div><div class="row setin">`);
  return h;
}

function vHistory(id) {
  const w = woById(id);
  if (!w) { location.hash = '#training'; return ''; }
  const sets = workoutSets(w).sort((a, b) => a.date - b.date);
  const groups = [];
  for (const s of sets) { let g = groups.find(x => x.exId === s.exId); if (!g) groups.push(g = { exId: s.exId, sets: [] }); g.sets.push(s); }
  let h = pageHead(dateShort(w.date), { back: ['#training', 'Training'], small: true });
  h += `<div class="sub" style="margin:-6px 0 0 2px">${w.type ? TYPES[w.type].name + ' · ' : ''}${workoutSummary(w)}</div>`;
  if (w.endDate) h += `<div class="sub" style="margin:2px 0 0 2px">${timeStr(w.date)}–${timeStr(w.endDate)} Uhr${(() => { const b = S.body.find(x => x.weight && dayKey(x.date) === dayKey(w.date)); return b ? ` · ⚖️ ${fmt(b.weight)} kg` : ''; })()}</div>`;
  h += timeAnalysis(w);
  if (!groups.length) h += `<div class="card" style="margin-top:16px"><div class="row muted">Keine Sätze gespeichert.</div></div>`;
  for (const g of groups) h += sec(esc(exById(g.exId)?.name || 'Gelöschte Übung')) + `<div class="card">` +
    (() => { let n = 0; return g.sets.map(s => `<div class="row ${s.drop ? 'drop' : ''}"><div class="grow muted">${s.drop ? '↘︎ Dropsatz' : 'Satz ' + (++n)}</div><span class="num">${kg(s.weight)} × ${s.reps}</span></div>`).join(''); })() + `</div>`;
  h += `<div style="margin-top:22px"><a class="btn" href="#edit/${w.id}">✏️ Training bearbeiten</a></div>`;
  h += `<div style="margin-top:10px"><button class="btn grey" data-act="savePreset" data-w="${w.id}">⭐ Als Vorlage speichern</button></div>`;
  h += `<div style="margin-top:10px"><button class="btn danger" data-act="delWorkout" data-id="${w.id}">Training löschen</button></div>`;
  return h;
}
// Zeitanalyse: jeder Satz hat einen Zeitstempel (Moment des Speicherns = Ende des Satzes)
function timeAnalysis(w) {
  const sets = workoutSets(w).sort((a, b) => a.date - b.date);
  if (!sets.length || !w.endDate) return '';
  const mins = ms => durTxt(ms);
  const first = sets[0].date, last = sets[sets.length - 1].date;
  const lead = first - w.date, tail = w.endDate - last, work = last - first, total = w.endDate - w.date;
  const gaps = [];
  for (let i = 1; i < sets.length; i++) gaps.push({ ms: sets[i].date - sets[i - 1].date, a: sets[i - 1], b: sets[i], switchEx: sets[i].exId !== sets[i - 1].exId });
  const inEx = gaps.filter(g => !g.switchEx && !g.b.drop), sw = gaps.filter(g => g.switchEx);
  const avg = arr => arr.length ? arr.reduce((x, g) => x + g.ms, 0) / arr.length : 0;
  const secTxt = ms => { const sec = Math.round(ms / 1000); return sec < 90 ? `${sec} s` : `${Math.floor(sec / 60)}:${pad2(sec % 60)} min`; };
  // Blöcke je Übung in Reihenfolge
  const blocks = [];
  sets.forEach((x, i) => { const b = blocks[blocks.length - 1]; if (b && b.exId === x.exId) { b.end = x.date; b.n += x.drop ? 0 : 1; } else blocks.push({ exId: x.exId, start: i ? sets[i - 1].date : first, end: x.date, n: x.drop ? 0 : 1 }); });
  const palette = ['var(--accent)', 'var(--green)', 'var(--orange)', 'var(--indigo)', 'var(--red)', 'var(--brown)'];
  const pct = ms => Math.max(0, ms / total * 100);
  let bar = `<div class="tl">`;
  bar += `<span style="width:${pct(lead)}%;background:var(--fill)" title="Vor dem 1. Satz"></span>`;
  blocks.forEach((b, i) => { bar += `<span style="width:${pct(b.end - b.start)}%;background:${palette[i % palette.length]}"></span>`; });
  bar += `<span style="width:${pct(tail)}%;background:var(--fill)" title="Nach dem letzten Satz"></span></div>`;
  let h = sec('Zeitanalyse') + `<div class="card"><div class="row" style="display:block">${bar}<div class="sub" style="margin-top:6px">Grau: vor dem ersten und nach dem letzten Satz</div></div>`;
  h += `<div class="row"><div class="grow">Vor dem 1. Satz</div><span class="num ${lead > 15 * 60000 ? 'orange' : ''}">${mins(lead)}</span></div>`;
  h += `<div class="row"><div class="grow">1. bis letzter Satz</div><span class="num">${mins(work)}</span></div>`;
  h += `<div class="row"><div class="grow">Nach dem letzten Satz bis „Beenden“</div><span class="num ${tail > 15 * 60000 ? 'orange' : ''}">${mins(tail)}</span></div>`;
  if (inEx.length) h += `<div class="row"><div class="grow">Ø Abstand zwischen Sätzen <span class="sub">(Satz + Pause)</span></div><span class="num">${secTxt(avg(inEx))}</span></div>`;
  if (sw.length) h += `<div class="row"><div class="grow">Ø Übungswechsel</div><span class="num">${secTxt(avg(sw))}</span></div>`;
  h += `</div>`;
  h += sec('Zeit pro Übung (inkl. Wechsel davor)') + `<div class="card">` + blocks.map((b, i) => `<div class="row"><span class="dot" style="background:${palette[i % palette.length]}"></span><div class="grow">${esc(exById(b.exId)?.name || 'Übung')} <span class="sub">${b.n} Sätze · ${timeStr(b.start)}–${timeStr(b.end)}</span></div><span class="num">${mins(b.end - b.start)}</span></div>`).join('') + `</div>`;
  const longest = [...gaps].sort((a, b) => b.ms - a.ms).slice(0, 3).filter(g => g.ms > 4 * 60000);
  if (longest.length) h += sec('Längste Lücken') + `<div class="card">` + longest.map(g => `<div class="row"><div class="grow">${timeStr(g.a.date)}–${timeStr(g.b.date)} <span class="sub">${esc(exById(g.a.exId)?.name || '')}${g.switchEx ? ' → ' + esc(exById(g.b.exId)?.name || '') : ''}</span></div><span class="num orange">${mins(g.ms)}</span></div>`).join('') + `</div>`;
  const tips = [];
  if (tail > 15 * 60000) tips.push(`Nach dem letzten Satz lief die Uhr noch ${mins(tail)}. Vermutlich wurde „Beenden“ erst später gedrückt. Du kannst das Ende unter „Training bearbeiten“ korrigieren.`);
  if (lead > 15 * 60000) tips.push(`Bis zum ersten Satz vergingen ${mins(lead)}. Aufwärmen ist gut, aber 10–15 Min. reichen meist.`);
  const plan = S.settings.defaultRest * 1000 + 60000;
  if (inEx.length >= 3 && avg(inEx) > plan * 1.4) tips.push(`Zwischen zwei Sätzen derselben Übung vergehen im Schnitt ${secTxt(avg(inEx))}. Mit ${mmss(S.settings.defaultRest)} Pause und ca. 1 Min. für den Satz wären es eher ${secTxt(plan)}. Die Pausen sind also länger, als es sich anfühlt.`);
  if (sw.length >= 2 && avg(sw) > 6 * 60000) tips.push(`Übungswechsel dauern im Schnitt ${secTxt(avg(sw))} (Gerät wechseln, Gewichte, Warten). Hier steckt oft viel Zeit.`);
  if (tips.length) h += `<div class="card" style="margin-top:12px">${tips.map(t => tipRow('💡', esc(t))).join('')}</div>`;
  h += foot('Gemessen wird der Moment, in dem du einen Satz speicherst. Ein Abstand ist also Satz plus Pause. Satz direkt nach dem Ausführen speichern, dann ist die Analyse am genauesten.');
  return h;
}
function vEditWorkout(id) {
  const w = woById(id);
  if (!w || !w.endDate) { location.hash = '#training'; return ''; }
  const sets = workoutSets(w).sort((a, b) => a.date - b.date);
  const exIds = [...new Set([...w.exIds, ...sets.map(x => x.exId)])].filter(e => sets.some(x => x.exId === e) || w.exIds.includes(e));
  const bw = S.body.find(x => x.weight && dayKey(x.date) === dayKey(w.date));
  let h = pageHead('Training bearbeiten', { back: [`#history/${w.id}`, 'Zurück'], small: true, right: `<a href="#history/${w.id}"><b>Fertig</b></a>` });
  h += foot('Änderungen werden sofort gespeichert. Empfehlungen und Statistik rechnen automatisch neu.');
  h += `<div class="card"><div class="row"><div class="grow">Art</div><select class="field" data-wtype="${w.id}"><option value="">Freies Training</option>${ORDER.map(t => `<option value="${t}" ${w.type === t ? 'selected' : ''}>${TYPES[t].name}</option>`).join('')}</select></div>
    <div class="row"><div class="grow">Start</div><input type="datetime-local" class="field" style="width:auto" data-wedit="start" data-wid="${w.id}" value="${localInput(w.date)}"></div>
    <div class="row"><div class="grow">Ende</div><input type="datetime-local" class="field" style="width:auto" data-wedit="end" data-wid="${w.id}" value="${localInput(w.endDate)}"></div>
    <div class="row"><div class="grow">⏱ Dauer</div><b class="num">${durTxt(w.endDate - w.date)}</b></div>
    <div class="row"><div class="grow">⚖️ Gewicht an dem Tag</div><input class="field" inputmode="decimal" placeholder="kg" data-wbody="${w.id}" value="${bw ? fmt(bw.weight) : ''}"><span class="muted">kg</span></div></div>`;
  for (const exId of exIds) {
    const ex = exById(exId), es = sets.filter(x => x.exId === exId);
    let n = 0;
    h += `<div class="sec flex"><b>${esc(ex?.name || 'Gelöschte Übung')}</b><button class="x" data-act="rmExW" data-ex="${exId}" data-w="${w.id}" aria-label="Übung entfernen">Entfernen</button></div><div class="card">` +
      es.map(x => `<div class="row edset ${x.drop ? 'drop' : ''}"><div class="grow muted">${x.drop ? '↘︎ Drop' : 'Satz ' + (++n)}</div>
        <input class="field" inputmode="decimal" data-sedit="${x.id}:weight" value="${fmt(x.weight, 2)}"><span class="muted">kg</span>
        <input class="field reps" inputmode="numeric" data-sedit="${x.id}:reps" value="${x.reps}"><span class="muted">Wdh.</span>
        <button class="x" data-act="toggleDrop" data-id="${x.id}" title="Dropsatz an/aus" aria-label="Dropsatz an oder aus">↘︎</button><button class="x" data-act="delSet" data-id="${x.id}" aria-label="Satz löschen">×</button></div>`).join('') +
      `<div class="row"><button data-act="editAddSet" data-ex="${exId}" data-w="${w.id}">＋ Satz hinzufügen</button></div></div>`;
  }
  h += `<div class="card" style="margin-top:22px"><button class="big-btn" data-act="pickEx">＋ Übung hinzufügen</button></div>`;
  h += `<div style="margin-top:16px"><a class="btn" href="#history/${w.id}">Fertig</a></div>`;
  return h;
}

function vExercises() {
  let h = pageHead('Übungen', { back: ['#training', 'Training'] }) +
    `<div class="card"><div class="row"><input class="textin grow" id="newEx" placeholder="Neue Übung" enterkeyhint="done"><button data-act="addEx"><b>Hinzufügen</b></button></div></div>`;
  for (const g of [...ORDER, '']) {
    const list = S.exercises.filter(e => (e.group || '') === g).sort((a, b) => a.name.localeCompare(b.name, 'de'));
    if (!list.length) continue;
    h += sec(g ? TYPES[g].name : 'Ohne Gruppe') + `<div class="card">` + list.map(e => `<a class="row link" href="#exercise/${e.id}"><div class="grow"><div style="color:var(--text)">${esc(e.name)}</div>
      <div class="sub">${e.targetSets} Sätze · ${e.repMin}–${e.repMax} Wdh. · +${kg(e.inc)}</div></div></a>`).join('') + `</div>`;
  }
  return h + foot('Die Gruppe legt fest, in welchem Training eine Übung automatisch dabei ist. Ändern kannst du sie in der Übung.');
}

function vExercise(id) {
  const ex = exById(id);
  if (!ex) { location.hash = '#exercises'; return ''; }
  const pts = progressPoints(ex.id), ss = sessions(ex.id);
  const rest = ex.rest === 0 ? `Standard (${mmss(S.settings.defaultRest)})` : mmss(ex.rest);
  return pageHead(ex.name, { back: ['#exercises', 'Übungen'], small: true }) +
    sec('Name & Gruppe') + `<div class="card"><div class="row"><input class="textin" data-exname="${ex.id}" value="${esc(ex.name)}"></div>
      <div class="row"><div class="grow">Gehört zu</div><select class="field" data-exgroup="${ex.id}">${[...ORDER, ''].map(g => `<option value="${g}" ${(ex.group || '') === g ? 'selected' : ''}>${g ? TYPES[g].short : '– keine –'}</option>`).join('')}</select></div></div>` +
    sec('Steigerung') + `<div class="card">` +
      stepper('Ziel-Sätze', `ex:${ex.id}:targetSets`, ex.targetSets) + stepper('Wdh. min', `ex:${ex.id}:repMin`, ex.repMin) +
      stepper('Wdh. max', `ex:${ex.id}:repMax`, ex.repMax) + stepper('Steigerung', `ex:${ex.id}:inc`, kg(ex.inc)) + stepper('Pause', `ex:${ex.id}:rest`, rest) + `</div>` +
    foot('Schaffst du in allen Ziel-Sätzen die maximale Wdh.-Zahl, schlägt die App mehr Gewicht vor. Schaffst du zweimal hintereinander zu wenige saubere Wdh., schlägt sie etwa 10 % weniger vor.') +
    (pts.length >= 2 ? sec('Fortschritt (geschätztes 1RM in kg)') + `<div class="card">${lineChart(pts)}</div>` : '') +
    sec('Verlauf') + `<div class="card">` +
    (ss.length ? ss.map(s => `<div class="row"><div class="grow"><div class="sub">${dateShort(s[0].date)}</div><div class="num">${s.map(x => `${fmt(x.weight, 2)}×${x.reps}`).join('&nbsp;&nbsp; ')}</div></div></div>`).join('')
      : `<div class="row muted">Noch keine Sätze.</div>`) + `</div>` +
    `<div style="margin-top:28px"><button class="btn danger" data-act="delEx" data-id="${ex.id}">Übung löschen</button></div>` + foot('Löschen entfernt auch alle gespeicherten Sätze dieser Übung.');
}

function vRun() {
  const st = S.run.stage, s = runStage(), ra = runAvailability();
  const runs = [...S.runs].sort((a, b) => b.date - a.date);
  let h = pageHead('Laufen');
  h += `<div class="card"><div class="stat"><div class="sub">Nächster Lauf · Stufe ${st + 1} von ${STAGES.length}</div><div class="big-num">${s.t}</div>
    <div class="sub" style="margin-top:6px">5 Min. einlaufen (gehen) + ${s.run} Min. laufen + 5 Min. auslaufen · ca. ${fmt(runKm(s.run))} km bei ${fmt(S.settings.pace)} km/h</div>
    <div class="${ra.ok ? 'green' : 'orange'}" style="margin-top:8px;font-weight:600">${ra.text}</div></div>
    <div class="row"><button class="btn grey" data-act="runTimer">▶ Lauf mit Timer starten</button></div>
    <div class="row"><button class="btn" data-act="logRun">✓ Lauf geschafft – eintragen</button></div>
    <div class="row" style="flex-direction:column;align-items:stretch;gap:6px"><div class="sub">Stimmt die Stufe nicht? Hier ändern:</div><select class="field" style="width:100%" data-runstage>${STAGES.map((x, i) => `<option value="${i}" ${i === st ? 'selected' : ''}>${i + 1}. ${x.t}</option>`).join('')}</select></div></div>`;
  if (s.run >= 40) h += foot('Bei den langen Läufen gern auf 8,5–8,8 km/h runtergehen. Länger und lockerer bringt für die 10 km mehr als schneller.');
  const si = stabiInfo();
  h += sec('Knie-Stabi') + `<div class="card"><a class="tile" href="#stabi"><span class="badge b-green">🦵</span><div class="grow"><div class="ttl" style="color:var(--text)">Kräftigung gegen Läuferknie</div><div class="sub ${si.due ? 'orange' : 'green'}">${esc(si.text)} · ${si.week}× diese Woche (Ziel 2–3×)</div></div></a></div>`;
  h += sec('Nach jedem Lauf: Dehnen') + `<details class="card"><summary class="row link" style="list-style:none"><span>🧘</span><div class="grow" style="color:var(--text)">6 Dehnübungen, ca. ${stretchMin()} Min.</div></summary>${stretchList()}</details>`;
  h += sec('Dein Weg zu 10 km') + `<div class="card">` + STAGES.map((x, i) => `<div class="stage ${i < st ? 'done' : i === st ? 'cur' : ''}"><span class="dot">${i < st ? '✓' : i + 1}</span><div class="grow">${x.t}</div>${x.goal ? `<span class="sub">${x.goal}</span>` : `<span class="sub">${fmt(runKm(x.run))} km</span>`}</div>`).join('') + `</div>`;
  h += foot('So steigert die App: Lief es leicht oder passend und das Knie war ruhig, geht es eine Stufe weiter. War es zu schwer oder hat das Knie gezwickt, wiederholst du die Stufe. Bei Schmerzen geht es eine Stufe zurück und du machst 2 Tage Pause. Immer ein Ruhetag zwischen zwei Läufen, und jede 3. bis 4. Woche ruhig etwas lockerer. Verpasste Tage sind egal: Du machst einfach mit der nächsten Stufe weiter.');
  if (runs.length) {
    const lastN = runs.slice(0, 12).reverse();
    h += sec('Laufminuten pro Lauf') + `<div class="card">${barChart(lastN.map(r => ({ v: r.minutes, l: dm(r.date).replace('.', ''), c: r.knee === 'pain' ? 'var(--red)' : r.feel === 'hard' ? 'var(--orange)' : 'var(--accent)' })), 0, 150)}</div>`;
    const feelTxt = { easy: 'leicht', ok: 'passend', hard: 'zu schwer' }, kneeTxt = { ok: '', twinge: ' · Knie gezwickt', pain: ' · Knieschmerzen' };
    h += sec('Verlauf') + `<div class="card">` + runs.map(r => `<div class="row"><div class="grow"><div>${esc(STAGES[r.stage]?.t || r.minutes + ' Min.')}</div><div class="sub">${dateShort(r.date)} · ${feelTxt[r.feel] || ''}${kneeTxt[r.knee] || ''}</div>
      <button class="pill ${r.stretched ? 'on-green' : ''}" style="margin-top:6px;font-size:14px" data-act="toggleStretch" data-id="${r.id}">${r.stretched ? '🧘 gedehnt ✓' : '🧘 Gedehnt? Antippen'}</button></div>
      <span class="num">${fmt(r.km)} km</span><button class="x" data-act="delRun" data-id="${r.id}" aria-label="Löschen">×</button></div>`).join('') + `</div>`;
  }
  h += sec('Einstellungen') + `<div class="card">` + stepper('Tempo', 'settings:pace', fmt(S.settings.pace) + ' km/h') + `</div>`;
  return h;
}

function vNutrition() {
  const st = S.settings, key = dayKey(Date.now()), t = dayTotals(key);
  const today = S.food.filter(e => dayKey(e.date) === key).sort((a, b) => b.date - a.date);
  const seen = new Set();
  const recent = [...S.food].filter(e => !e.imported).sort((a, b) => b.date - a.date).filter(e => !seen.has(e.name.toLowerCase()) && seen.add(e.name.toLowerCase())).slice(0, 12);
  return pageHead('Ernährung', { left: `<a href="#week">📊 Wochenüberblick</a>`, right: `<button data-act="addFood" style="font-size:28px;line-height:1" aria-label="Essen eintragen">＋</button>` }) +
    sec('Heute') + `<div class="card">` +
      goalBar('Kalorien', t.kcal, st.goalKcal, 'kcal', 'var(--orange)', true) + goalBar('Eiweiß', t.protein, st.goalProtein, 'g', 'var(--red)') +
      goalBar('Ballaststoffe', t.fiber, st.goalFiber, 'g', 'var(--brown)') + goalBar('Gemüse & Obst', t.veg, st.goalVeg, 'g', 'var(--green)') + `</div>` +
    (recent.length ? sec('Schnell nochmal eintragen') + `<div class="card"><div class="chips">` +
      recent.map(e => `<button class="chip" data-act="addFood" data-tpl="${e.id}"><span>${esc(e.name)}</span><small>${int(e.kcal)} kcal · ${fmt(e.protein)} g P</small></button>`).join('') + `</div></div>` : '') +
    sec('Gegessen heute') + `<div class="card">` +
    (today.length ? today.map(e => `<div class="row"><div class="grow"><div>${esc(e.name)}</div><div class="sub">${timeStr(e.date)}</div></div>
        <div class="right-al"><div class="num">${int(e.kcal)} kcal</div><div class="sub">${fmt(e.protein)} g Eiweiß</div></div>
        <button class="x" data-act="delFood" data-id="${e.id}" aria-label="Löschen">×</button></div>`).join('')
      : `<div class="row muted">Noch nichts eingetragen.</div>`) + `</div>` +
    `<div style="margin-top:16px"><button class="btn" data-act="addFood">＋ Essen eintragen</button></div>`;
}

function vWeek() {
  const st = S.settings;
  const days = lastNKeys(7).map(dayTotals);
  const tracked = days.filter(d => d.count > 0), detailed = days.filter(d => d.detail > 0);
  const avg = (arr, k) => arr.length ? arr.reduce((a, d) => a + d[k], 0) / arr.length : 0;
  const row = (t, v, g, u) => `<div class="row"><div class="grow">${t}</div><span class="num muted">${int(v)} / ${int(g)} ${u}</span></div>`;
  const tips = [];
  if (!tracked.length) tips.push(tipRow('✍️', 'Diese Woche ist noch nichts eingetragen. Trag ein paar Tage lang alles ein, dann bekommst du hier konkrete Tipps.'));
  else {
    if (tracked.length < 5) tips.push(tipRow('📅', `Nur an ${tracked.length} von 7 Tagen getrackt. Je vollständiger, desto aussagekräftiger der Überblick.`));
    const p = avg(tracked, 'protein'), pDays = tracked.filter(d => d.protein >= st.goalProtein * .95).length;
    if (p < st.goalProtein * .9) tips.push(tipRow('🐟', `Eiweiß liegt im Schnitt ${int(st.goalProtein - p)} g unter dem Ziel (erreicht an ${pDays} von ${tracked.length} Tagen). Einfache Quellen: Skyr oder Magerquark, Hähnchen, Thunfisch, Eier, Linsen, Whey. Am besten auf jede Mahlzeit verteilen.`));
    else tips.push(tipRow('✅', `Eiweiß passt: im Schnitt ${int(p)} g pro Tag. Weiter so!`));
    if (detailed.length) {
      const f = avg(detailed, 'fiber'), v = avg(detailed, 'veg');
      if (f < st.goalFiber * .9) tips.push(tipRow('🌾', `Ballaststoffe im Schnitt nur ${int(f)} g (Ziel ${int(st.goalFiber)} g). Haferflocken, Vollkornbrot, Bohnen, Kichererbsen, Leinsamen, Beeren und Gemüse bringen viel.`));
      if (v < st.goalVeg * .9) tips.push(tipRow('🥕', `Gemüse und Obst im Schnitt ${int(v)} g pro Tag (Ziel ${int(st.goalVeg)} g). Zu jeder Hauptmahlzeit eine Handvoll Gemüse, TK-Gemüse geht schnell.`));
    }
    const k = avg(tracked, 'kcal');
    const over = tracked.filter(d => d.kcal > st.goalKcal * 1.1).length, under = tracked.filter(d => d.kcal < st.goalKcal * .75).length;
    if (over >= 2) tips.push(tipRow('🔥', `An ${over} Tagen mehr als 10 % über dem Kalorienziel. Oft sind es Getränke (auch Glühwein und Bier), Snacks oder Soßen.`));
    if (under >= 2) tips.push(tipRow('🔋', `An ${under} Tagen deutlich unter dem Kalorienziel. Für Muskelaufbau und Leistung lieber konstant essen.`));
    if (Math.abs(k - st.goalKcal) <= st.goalKcal * .05 && over < 2 && under < 2) tips.push(tipRow('🎯', `Kalorien sehr nah am Ziel (Schnitt ${int(k)} kcal). Top!`));
  }
  // 6-Wochen-Trend
  const weeks = [];
  for (let w = 5; w >= 0; w--) {
    const ks = Array.from({ length: 7 }, (_, i) => dayKey(addDays(Date.now(), -w * 7 - 6 + i))).map(dayTotals).filter(d => d.count);
    weeks.push({ l: w === 0 ? 'diese' : `-${w}`, kcal: avg(ks, 'kcal'), protein: avg(ks, 'protein'), n: ks.length });
  }
  return pageHead('Wochenüberblick', { back: ['#nutrition', 'Ernährung'], small: true }) +
    sec('Kalorien, letzte 7 Tage') + `<div class="card">${barChart(days.map(d => ({ v: d.kcal, l: wdNarrow(keyToTs(d.day)), c: d.kcal > st.goalKcal * 1.05 ? 'var(--red)' : 'var(--orange)' })), st.goalKcal, 170)}</div>` +
    sec('Eiweiß, letzte 7 Tage') + `<div class="card">${barChart(days.map(d => ({ v: d.protein, l: wdNarrow(keyToTs(d.day)), c: d.protein >= st.goalProtein * .95 ? 'var(--green)' : 'var(--red)' })), st.goalProtein)}</div>` +
    sec(`Durchschnitt (${tracked.length} getrackte Tage)`) + `<div class="card">` +
      row('Kalorien', avg(tracked, 'kcal'), st.goalKcal, 'kcal') + row('Eiweiß', avg(tracked, 'protein'), st.goalProtein, 'g') +
      (detailed.length ? row('Ballaststoffe', avg(detailed, 'fiber'), st.goalFiber, 'g') + row('Gemüse & Obst', avg(detailed, 'veg'), st.goalVeg, 'g') : '') + `</div>` +
    sec('Was du optimieren kannst') + `<div class="card">${tips.join('')}</div>` +
    sec('Trend: Kalorien-Schnitt pro Woche') + `<div class="card">${barChart(weeks.map(w => ({ v: w.kcal, l: w.l, c: w.kcal > st.goalKcal * 1.05 ? 'var(--red)' : 'var(--orange)' })), st.goalKcal, 150)}</div>` +
    foot('Tage aus dem Kalorien-Chat sind als Tagessumme gespeichert (nur Kalorien und Eiweiß).');
}

function vSleep() {
  const goal = S.settings.goalSleep, nights = nightsSorted(), sa = sleepAvg7();
  let h = pageHead('Schlaf', { back: ['#home', 'Heute'], right: `<button data-act="addSleep" style="font-size:28px;line-height:1" aria-label="Nacht eintragen">＋</button>` });
  if (sa) {
    const diff = sa.avg / 60 - goal;
    h += `<div class="card"><div class="stat"><div class="sub">Schnitt letzte 7 Nächte (${sa.n} eingetragen)</div><div class="big-num">${hm(sa.avg)}</div>
      <div class="${diff >= -0.25 ? 'green' : 'orange'}" style="font-size:15px">${diff >= -0.25 ? `Du liegst bei deinem Ziel von ${fmt(goal)} h. Sehr gut für die Regeneration.` : `Etwa ${int(-diff * 60)} min pro Nacht unter deinem Ziel von ${fmt(goal)} h. Muskelaufbau passiert im Schlaf, früher ins Bett lohnt sich.`}</div></div></div>`;
  }
  if (nights.length) {
    const cd = [];
    for (let o = 13; o >= 0; o--) { const k = dayKey(addDays(Date.now(), -o)), n = S.sleep.find(x => x.day === k); const v = n ? sleepMinutes(n) / 60 : 0; cd.push({ v, l: o % 2 === 0 ? wdNarrow(keyToTs(k)) : '', c: v >= goal - .25 ? 'var(--indigo)' : 'var(--orange)' }); }
    h += sec('Letzte 14 Nächte (Stunden)') + `<div class="card">${barChart(cd, goal, 170)}</div>`;
    h += sec('Einträge') + `<div class="card">` + nights.map(n => `<div class="row"><div class="grow"><div>${esc(dateLong(keyToTs(n.day)))}</div>
        <div class="sub">${n.bed ? n.bed + ' – ' + n.wake : 'Stunden'}${n.q ? ' · ' + '★'.repeat(n.q) : ''}</div></div>
        <span class="num">${hm(sleepMinutes(n))}</span><button class="x" data-act="delSleep" data-id="${n.id}" aria-label="Löschen">×</button></div>`).join('') + `</div>`;
  } else h += `<div class="card"><div class="hint"><b>Noch keine Nächte eingetragen.</b><br><br>Tippe morgens auf ＋ und trag ein, wann du ins Bett gegangen und aufgestanden bist.<br><br><span class="muted">Eine Web-App darf nicht auf Apple Health zugreifen. Deine Zeiten aus der Health-App kannst du einfach abschreiben.</span></div></div>`;
  return h + `<div style="margin-top:16px"><button class="btn" data-act="addSleep">＋ Letzte Nacht eintragen</button></div>`;
}

// ---------- Tagebuch ----------
function vBody() {
  const list = bodySorted(), ws = list.filter(x => x.weight), was = list.filter(x => x.waist);
  let h = pageHead('Körper', { back: ['#home', 'Heute'], right: `<button data-act="addBody" style="font-size:28px;line-height:1" aria-label="Messung eintragen">＋</button>` });
  if (ws.length) {
    const cur = ws[0], old = ws.find(x => x.date <= addDays(cur.date, -28)) || ws[ws.length - 1];
    const diff = cur.weight - old.weight, tr = bodyTrend();
    h += `<div class="card"><div class="stat"><div class="sub">Aktuell · ${esc(relDay(cur.date))}</div><div class="big-num">${fmt(cur.weight)} kg</div>
      ${old !== cur ? `<div class="sub">${diff <= 0 ? '−' : '+'}${fmt(Math.abs(diff))} kg seit ${dateShort(old.date)}</div>` : ''}</div></div>`;
    if (tr !== null) {
      let tip;
      if (tr < -0.8) tip = `Du nimmst gerade ca. ${fmt(-tr)} kg pro Woche ab. Das ist schnell: Iss etwa 150–200 kcal mehr, damit die Muskeln bleiben.`;
      else if (tr <= -0.25) tip = `Ca. ${fmt(-tr)} kg pro Woche runter. Genau richtig für dein Defizit, so bleiben die Muskeln erhalten.`;
      else if (tr < 0.15) tip = 'Das Gewicht ist ungefähr stabil. Wenn du abnehmen willst und das 3 Wochen so bleibt: 100–200 kcal weniger pro Tag. Achte auch auf den Bauchumfang, Muskeln wiegen mit.';
      else tip = `Gerade ca. +${fmt(tr)} kg pro Woche. Wenn das nicht gewollt ist, prüf die Kalorien im Essen-Tab.`;
      h += `<div class="card">${tipRow('📈', tip)}</div>`;
    }
    if (ws.length >= 2) h += sec('Gewicht') + `<div class="card">${lineChart(ws.slice(0, 30).reverse().map(x => ({ date: x.date, v: x.weight })))}</div>`;
  } else h += `<div class="card"><div class="row muted">Noch keine Messung. Du kannst dein Gewicht hier oder direkt nach dem Training eintragen.</div></div>`;
  if (was.length >= 2) h += sec('Bauchumfang') + `<div class="card">${lineChart(was.slice(0, 30).reverse().map(x => ({ date: x.date, v: x.waist })))}</div>`;
  h += `<div style="margin-top:16px"><button class="btn" data-act="addBody">＋ Messung eintragen</button></div>`;
  if (list.length) h += sec('Alle Messungen') + `<div class="card">` + list.map(x => `<div class="row"><div class="grow">${esc(dateShort(x.date))}</div><span class="num">${x.weight ? fmt(x.weight) + ' kg' : ''}${x.weight && x.waist ? ' · ' : ''}${x.waist ? fmt(x.waist) + ' cm' : ''}</span><button class="x" data-act="delBody" data-id="${x.id}" aria-label="Löschen">×</button></div>`).join('') + `</div>`;
  h += foot('Tipp: Immer unter gleichen Bedingungen messen, morgens nach dem Toilettengang. Einzelne Tage schwanken um 1–2 kg, wichtig ist der Trend.');
  return h;
}
const stabiChecks = new Set();
function vStabi() {
  const si = stabiInfo();
  let h = pageHead('Knie-Stabi', { back: ['#run', 'Laufen'] });
  h += `<div class="card"><div class="stat"><div class="sub">${esc(si.text)} · ${si.week}× diese Woche</div><div class="big-num" style="font-size:28px">2–3× pro Woche, ca. 15 Min.</div>
    <div class="sub" style="margin-top:6px">Am besten an Tagen ohne Lauf. Kräftige Hüfte und Oberschenkel entlasten das Knie beim Laufen. Das ist die wirksamste Übungsart bei Läuferknie.</div></div></div>`;
  h += sec('Übungen · Kreis antippen zum Abhaken') + `<div class="card">` + STABI.map((x, i) => `<div class="row stabi ${stabiChecks.has(i) ? 'on' : ''}" style="align-items:flex-start"><button class="chk" data-act="stabiTick" data-i="${i}" aria-label="Abhaken">✓</button><div class="grow"><b style="color:var(--text)">${esc(x.n)}</b><div class="sub">${esc(x.d)}</div><div class="sub num" style="margin-top:4px">${exDose(x)}</div></div><button class="pill tbtn" data-act="exTimer" data-l="stabi" data-i="${i}">▶ ${x.hold ? 'Halten' : 'Pause'}</button></div>`).join('') + `</div>`;
  h += `<div style="margin-top:16px"><button class="btn" data-act="stabiDone">Stabi-Training erledigt ✓</button></div>`;
  h += foot('Wird es zu leicht: langsamer ausführen, ein Miniband nehmen oder einbeinig machen. Die Übungen dürfen anstrengen, aber das Knie darf nicht stechen. Bleiben die Knieschmerzen länger als 2–3 Wochen, lass es bei einer Physiotherapie anschauen.');
  const hist = [...S.stabi].sort((a, b) => b.date - a.date).slice(0, 10);
  if (hist.length) h += sec('Zuletzt') + `<div class="card">` + hist.map(x => `<div class="row"><div class="grow">${esc(dateShort(x.date))}</div><button class="x" data-act="delStabi" data-id="${x.id}" aria-label="Löschen">×</button></div>`).join('') + `</div>`;
  return h;
}

function diarySeg(cur) {
  const it = [['diary', 'Eintrag'], ['diarylist', 'Verlauf'], ['diarystats', 'Statistik'], ['topics', 'Therapie']];
  return `<div class="seg">${it.map(([h, l]) => `<a href="#${h}" class="${cur === h ? 'on' : ''}">${l}</a>`).join('')}</div>`;
}
function loadDiaryDraft(day) {
  const e = S.diary[day];
  diaryDraft = { day, mood: e ? e.mood : null, emotions: new Set(e?.emotions || []), acts: new Set(e?.activities || []), good: e?.good || '', note: e?.note || '', exists: !!e };
}
function vDiary(day) {
  const today = dayKey(Date.now());
  day = day && /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : today;
  if (!diaryDraft || diaryDraft.day !== day) loadDiaryDraft(day);
  const d = diaryDraft;
  const chip = (name, set, neg) => `<button class="tchip ${neg ? 'neg' : ''} ${d[set].has(name) ? 'on' : ''}" data-act="dchip" data-set="${set}" data-v="${esc(name)}">${esc(name)}</button>`;
  const prev = dayKey(addDays(keyToTs(day), -1)), next = dayKey(addDays(keyToTs(day), 1));
  let h = pageHead('Tagebuch') + diarySeg('diary');
  h += `<div class="top" style="margin:6px 0"><a href="#diary/${prev}" style="font-size:22px;padding:0 10px">‹</a><b>${day === today ? 'Heute' : esc(dateLong(keyToTs(day)))}</b>${day < today ? `<a href="#diary/${next}" style="font-size:22px;padding:0 10px">›</a>` : '<span style="width:42px"></span>'}</div>`;
  h += `<div class="card"><div class="moodbox"><div class="bubble ${d.mood ? '' : 'empty'}" id="d_bubble" style="${d.mood ? 'background:' + moodColor(d.mood) : ''}">${d.mood || '?'}</div>
    <div><div class="moodword" id="d_word">${d.mood ? MOODWORD[d.mood] : 'Wie war dein Tag?'}</div><div class="sub">${d.mood ? 'von 10' : 'Schieb den Regler auf deinen Wert.'}</div></div></div>
    <div style="padding:0 16px"><input type="range" class="mood" id="d_mood" min="1" max="10" step="1" value="${d.mood || 5}"></div>
    <div class="scale"><span>sehr schlecht</span><span>sehr gut</span></div></div>`;
  h += `<div class="help" id="d_help" ${d.mood && d.mood <= 2 ? '' : 'hidden'}><b>Ein sehr schwerer Tag.</b> Du musst da nicht allein durch. Telefonseelsorge, kostenlos und rund um die Uhr: <b>0800 111 0 111</b> oder <b>0800 111 0 222</b>, außerdem <b>116 123</b>. In akuter Gefahr: <b>112</b>.</div>`;
  h += foot('Die Bewertung reicht schon. Alles darunter ist freiwillig.');
  h += sec('Gefühle') + `<div class="card"><div class="chipset">${EMO_POS.map(n => chip(n, 'emotions')).join('')}</div><div class="chipset" style="padding-top:0">${EMO_NEG.map(n => chip(n, 'emotions', true)).join('')}</div></div>`;
  h += sec('Was hast du gemacht?') + `<div class="card"><div class="chipset">${ACTS.map(n => chip(n, 'acts')).join('')}</div></div>`;
  h += sec('Etwas Gutes heute') + `<div class="card"><div class="row"><textarea class="area" id="d_good" rows="2" placeholder="Ein bis drei Dinge, die heute gut waren">${esc(d.good)}</textarea></div></div>`;
  h += sec('Notiz') + `<div class="card"><div class="row"><textarea class="area" id="d_note" rows="4" placeholder="Was ist passiert? Was ging dir durch den Kopf?">${esc(d.note)}</textarea></div>
    <div class="row"><button data-act="noteToTopic">→ Für die Therapie merken</button></div></div>`;
  h += `<div style="margin-top:16px"><button class="btn" data-act="saveDiary">${d.exists ? 'Änderungen speichern' : 'Eintrag speichern'}</button></div>`;
  if (d.exists) h += `<div style="margin-top:10px"><button class="btn danger" data-act="delDiary">Eintrag löschen</button></div>`;
  return h;
}
function vDiaryList(id) {
  const now = new Date(), today = dayKey(Date.now());
  let y = now.getFullYear(), m = now.getMonth();
  if (id && /^\d{4}-\d{2}$/.test(id)) { y = Number(id.slice(0, 4)); m = Number(id.slice(5)) - 1; }
  const mk = (yy, mm) => { const d = new Date(yy, mm, 1); return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`; };
  const isCur = y === now.getFullYear() && m === now.getMonth();
  const offset = (new Date(y, m, 1).getDay() + 6) % 7, days = new Date(y, m + 1, 0).getDate();
  const prefix = `${y}-${pad2(m + 1)}-`;
  let cells = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'].map(w => `<div class="wd">${w}</div>`).join('') + '<span></span>'.repeat(offset);
  for (let d = 1; d <= days; d++) {
    const k = prefix + pad2(d), e = S.diary[k];
    cells += k > today ? `<span class="day fut">${d}</span>`
      : `<a class="day ${e ? 'has' : ''} ${k === today ? 'today' : ''}" href="#diary/${k}" ${e ? `style="background:${moodColor(e.mood)}" aria-label="${d}., Stimmung ${e.mood}"` : ''}>${d}</a>`;
  }
  const keys = Object.keys(S.diary).filter(k => k.startsWith(prefix)).sort().reverse();
  const avg = keys.length ? keys.reduce((a, k) => a + S.diary[k].mood, 0) / keys.length : null;
  let h = pageHead('Tagebuch') + diarySeg('diarylist');
  h += `<div class="card cal-card"><div class="cal-head"><a href="#diarylist/${mk(y, m - 1)}" aria-label="Vorheriger Monat">‹</a><b>${MONTHS[m]} ${y}</b>${isCur ? '<span class="nav-off">›</span>' : `<a href="#diarylist/${mk(y, m + 1)}" aria-label="Nächster Monat">›</a>`}</div>
    <div class="cal">${cells}</div>
    <div class="cal-legend"><span>1</span><div class="grad"></div><span>10</span></div>
    <div class="sub" style="text-align:center;padding:4px 0 12px">${keys.length ? `${keys.length} Einträge · Schnitt <b>${fmt(avg)}</b>` : 'Keine Einträge in diesem Monat'} · Tag antippen zum Nachtragen</div></div>`;
  if (keys.length) h += sec(`Einträge im ${MONTHS[m]}`) + `<div class="card">` + keys.map(k => {
    const e = S.diary[k];
    const emo = (e.emotions || []).join(', '), act = (e.activities || []).join(', ');
    const txt = [e.note, e.good ? '😊 ' + e.good : ''].filter(Boolean).join(' · ');
    return `<a class="row link dentry" href="#diary/${k}"><span class="mbox" style="background:${moodColor(e.mood)}">${e.mood}</span><div class="grow">
      <div style="color:var(--text)"><b>${esc(new Date(keyToTs(k)).toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'long' }))}</b> <span class="sub">${MOODWORD[e.mood]}</span></div>
      ${emo ? `<div class="sub">💭 ${esc(emo)}</div>` : ''}${act ? `<div class="sub">🏃 ${esc(act)}</div>` : ''}${txt ? `<div class="clamp">${esc(txt)}</div>` : ''}</div></a>`;
  }).join('') + `</div>`;
  return h;
}
function vDiaryStats() {
  const ent = Object.entries(S.diary);
  let h = pageHead('Tagebuch') + diarySeg('diarystats');
  if (!ent.length) return h + `<div class="card"><div class="row muted">Sobald du Einträge hast, siehst du hier Muster.</div></div>`;
  const avgOf = arr => arr.length ? arr.reduce((a, x) => a + x, 0) / arr.length : null;
  const inLast = n => ent.filter(([k]) => keyToTs(k) > addDays(startOfDay(Date.now()), -n)).map(([, e]) => e.mood);
  const a7 = avgOf(inLast(7)), a30 = avgOf(inLast(30)), aAll = avgOf(ent.map(([, e]) => e.mood));
  h += `<div class="grid2"><div class="card mini"><div class="k">Schnitt 7 Tage</div><div class="v">${a7 ? fmt(a7) : '–'}</div></div><div class="card mini"><div class="k">Schnitt 30 Tage</div><div class="v">${a30 ? fmt(a30) : '–'}</div></div></div>`;
  const cd = [];
  for (let o = 13; o >= 0; o--) { const k = dayKey(addDays(Date.now(), -o)), e = S.diary[k]; cd.push({ v: e ? e.mood : 0, l: o % 2 === 0 ? wdNarrow(keyToTs(k)) : '', c: e ? moodColor(e.mood) : 'var(--fill)' }); }
  h += sec('Stimmung, letzte 14 Tage') + `<div class="card">${barChart(cd, 0, 150)}</div>`;
  const l30 = ent.filter(([k]) => keyToTs(k) > addDays(startOfDay(Date.now()), -30)).sort((a, b) => a[0].localeCompare(b[0])).map(([k, e]) => ({ date: keyToTs(k), v: e.mood }));
  if (l30.length >= 3) h += sec('Verlauf, letzte 30 Tage') + `<div class="card">${lineChart(l30)}</div>`;
  const wd = Array.from({ length: 7 }, () => []);
  ent.forEach(([k, e]) => wd[(new Date(keyToTs(k)).getDay() + 6) % 7].push(e.mood));
  if (ent.length >= 7) h += sec('Stimmung nach Wochentag') + `<div class="card">${barChart(wd.map((a, i) => { const v = avgOf(a) || 0; return { v, l: ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'][i], c: v ? moodColor(Math.round(v)) : 'var(--fill)' }; }), 0, 140)}</div>`;
  // Zusammenhänge mit Training, Laufen, Schlaf
  const sportDays = new Set([...doneWorkouts().map(w => dayKey(w.date)), ...S.runs.map(r => dayKey(r.date))]);
  const withS = ent.filter(([k]) => sportDays.has(k)).map(([, e]) => e.mood), noS = ent.filter(([k]) => !sportDays.has(k)).map(([, e]) => e.mood);
  const rows = [];
  const cmp = (label, a, b) => { if (a.length >= 2 && b.length >= 2) rows.push(`<div class="row"><div class="grow">${label}</div><span class="num"><b>${fmt(avgOf(a))}</b> <span class="muted">mit · ${fmt(avgOf(b))} ohne</span></span></div>`); };
  cmp('Training oder Lauf', withS, noS);
  for (const act of ACTS) cmp(act, ent.filter(([, e]) => (e.activities || []).includes(act)).map(([, e]) => e.mood), ent.filter(([, e]) => !(e.activities || []).includes(act)).map(([, e]) => e.mood));
  const sl = ent.map(([k, e]) => { const n = S.sleep.find(x => x.day === k); return n ? { h: sleepMinutes(n) / 60, m: e.mood } : null; }).filter(Boolean);
  if (sl.filter(x => x.h >= 7).length >= 2 && sl.filter(x => x.h < 7).length >= 2) rows.push(`<div class="row"><div class="grow">Schlaf ab 7 h</div><span class="num"><b>${fmt(avgOf(sl.filter(x => x.h >= 7).map(x => x.m)))}</b> <span class="muted">vs. ${fmt(avgOf(sl.filter(x => x.h < 7).map(x => x.m)))} darunter</span></span></div>`);
  h += sec('Was mit besseren Tagen zusammenhängt') + `<div class="card">${rows.length ? rows.join('') : '<div class="row muted">Dafür braucht es noch ein paar Einträge mehr.</div>'}</div>`;
  h += foot('Durchschnittliche Stimmung an Tagen mit und ohne. Das zeigt einen Zusammenhang, nicht unbedingt eine Ursache.');
  const emo = {}; ent.forEach(([, e]) => (e.emotions || []).forEach(x => emo[x] = (emo[x] || 0) + 1));
  const top = Object.entries(emo).sort((a, b) => b[1] - a[1]).slice(0, 6);
  if (top.length) h += sec('Häufigste Gefühle') + `<div class="card">${top.map(([n, c]) => `<div class="row"><div class="grow">${esc(n)}</div><span class="num muted">${c}×</span></div>`).join('')}</div>`;
  h += foot(`Gesamtschnitt aller ${ent.length} Einträge: ${fmt(aAll)}`);
  return h;
}
function vTopics() {
  const open = S.topics.filter(t => !t.done), done = S.topics.filter(t => t.done);
  let h = pageHead('Tagebuch') + diarySeg('topics');
  h += sec('Für die nächste Therapiestunde') + `<div class="card"><div class="row"><textarea class="area" id="t_new" rows="2" placeholder="Was möchtest du ansprechen?"></textarea></div><div class="row"><button class="btn" data-act="addTopic">Hinzufügen</button></div></div>`;
  h += `<div class="card" style="margin-top:12px">` + (open.length ? open.map(t => `<div class="row" style="align-items:flex-start"><button class="x" data-act="topicDone" data-id="${t.id}" aria-label="Besprochen">☐</button><div class="grow" style="white-space:pre-wrap">${esc(t.text)}<div class="sub">${t.created ? dm(keyToTs(t.created)) : ''}</div></div><button class="x" data-act="delTopic" data-id="${t.id}" aria-label="Löschen">×</button></div>`).join('') : '<div class="row muted">Noch keine Themen notiert.</div>') + `</div>`;
  if (done.length) h += sec(`Besprochen (${done.length})`) + `<div class="card">` + done.map(t => `<div class="row" style="align-items:flex-start"><button class="x green" data-act="topicDone" data-id="${t.id}">☑</button><div class="grow muted" style="text-decoration:line-through;white-space:pre-wrap">${esc(t.text.slice(0, 200))}</div><button class="x" data-act="delTopic" data-id="${t.id}">×</button></div>`).join('') + `</div>`;
  return h;
}

// ---------- Einstellungen ----------
function vSettings() {
  const s = S.settings, bs = backupState();
  const toggle = (k, label) => `<div class="row"><div class="grow">${label}</div><label class="toggle"><input type="checkbox" data-toggle="${k}" ${s[k] ? 'checked' : ''}><span></span></label></div>`;
  return pageHead('Einstellungen', { back: ['#home', 'Heute'] }) +
    sec('Backup auf GitHub') + `<div class="card">
      <div class="row"><span>${bs.ok ? '✅' : '⚠️'}</span><div class="grow">${esc(bs.text)}</div></div>
      ${S.sync.token ? `<div class="row"><button data-act="backupNow">Jetzt sichern</button></div>
        <div class="row"><button data-act="runImport">Startdaten aus dem Claude-Chat ${S.importDone ? 'erneut prüfen' : 'übernehmen'}</button></div>
        <div class="row"><button class="red" data-act="removeToken">Backup-Schlüssel entfernen</button></div>`
      : `<div class="row" style="flex-direction:column;align-items:stretch"><input class="field wide" id="s_token" placeholder="GitHub-Token einfügen (github_pat_…)" autocomplete="off" autocapitalize="off" spellcheck="false"></div>
        <div class="row"><button class="btn" data-act="saveToken">Speichern und Backup starten</button></div>`}</div>` +
    foot('Die App speichert nach jeder Änderung automatisch ins private Repo „fittrack-backup“, verschlüsselt mit deinem Passwort. Ohne dein Passwort kann niemand die Daten lesen, auch GitHub nicht. Auf einem neuen Gerät: „Daten aus Backup laden“ auf dem Sperrbildschirm.') +
    sec('Sicherheit') + `<div class="card">
      <div class="row"><button data-act="lock">🔒 Jetzt sperren</button></div>
      <div class="row"><button data-act="changePw">Passwort ändern</button></div>
      ${WRAP?.bio ? '<div class="row"><div class="grow">Face ID ist an</div><button class="red" data-act="bioOff">Ausschalten</button></div>' : bioSupported() ? '<div class="row"><button data-act="bioOn">Face ID zum Entsperren einschalten</button></div>' : ''}
      <div class="row"><button data-act="newCode">Wiederherstellungscode erstellen (optional)</button></div></div>` +
    foot(`Passwort vergessen? Auf dem Sperrbildschirm „Passwort vergessen?“ tippen und deinen GitHub-Token eingeben. Dafür liegt ein Notschlüssel in deinem privaten Repo „fittrack-backup“ ${S.sync.keyFor ? '(✓ hinterlegt)' : '(wird beim ersten Backup hinterlegt)'}. Deine Daten sind damit so sicher wie dein GitHub-Konto. Die App sperrt sich nach 5 Minuten im Hintergrund.`) +
    sec('Satzpausen-Timer') + `<div class="card">` + stepper('Standard-Pause', 'settings:defaultRest', mmss(s.defaultRest)) +
      toggle('sound', 'Ton am Ende der Pause') + toggle('wakeLock', 'Bildschirm im Training anlassen') +
      toggle('iosTimer', 'iPhone-Timer mitstarten (klingelt auch bei geschlossener App)') +
      `<div class="row"><button data-act="iosHelp">So richtest du den iPhone-Timer ein (2 Min.)</button></div></div>` +
    foot('Solange die App offen ist, piept sie selbst. Ist sie zu oder das iPhone gesperrt, darf eine Web-App keinen Ton spielen. Dafür gibt es den iPhone-Timer: Er startet bei jeder Satzpause den echten Timer der Uhr-App, mit Ton, Sperrbildschirm und Dynamic Island.') +
    sec('Ernährungsziele pro Tag') + `<div class="card">` +
      stepper('Kalorien', 'settings:goalKcal', int(s.goalKcal) + ' kcal') + stepper('Eiweiß', 'settings:goalProtein', int(s.goalProtein) + ' g') +
      stepper('Ballaststoffe', 'settings:goalFiber', int(s.goalFiber) + ' g') + stepper('Gemüse & Obst', 'settings:goalVeg', int(s.goalVeg) + ' g') + `</div>` +
    `<div class="card" style="margin-top:22px">` + stepper('Körpergewicht', 'settings:bodyWeight', int(s.bodyWeight) + ' kg') +
      `<div class="row"><button data-act="protein2">Eiweiß auf 1,8 g pro kg setzen (${int(Math.round(s.bodyWeight * 1.8 / 5) * 5)} g)</button></div></div>` +
    foot('Aus deinem Kalorien-Chat: Verbrauch ca. 2.900 kcal, Zielbereich 2.400–2.600 kcal (300–500 kcal Defizit), Eiweiß 135–170 g.') +
    sec('Schlaf') + `<div class="card">` + stepper('Schlafziel', 'settings:goalSleep', fmt(s.goalSleep) + ' h') + `</div>` +
    sec('Datei-Sicherung') + `<div class="card">
      <div class="row"><button data-act="export">Verschlüsselte Sicherung als Datei</button></div>
      <div class="row"><button data-act="import">Sicherung aus Datei laden</button><input type="file" id="importFile" accept="application/json,.json" hidden></div>
      <div class="row"><button class="red" data-act="wipe">Alle Daten auf diesem Gerät löschen</button></div></div>` +
    `<div class="foot" style="text-align:center;margin-top:24px">FitTrack Web · Version 4.2</div>`;
}

// ---------- Modals ----------
let modalState = null;
function openModal(html) { const m = $('#modal'); m.innerHTML = `<div class="sheet">${html}</div>`; m.hidden = false; }
function closeModal() { const m = $('#modal'); m.hidden = true; m.innerHTML = ''; modalState = null; }

function pickerList() {
  const w = woById(modalState.wid), q = modalState.q.trim().toLowerCase();
  const list = S.exercises.filter(e => !w.exIds.includes(e.id) && (!q || e.name.toLowerCase().includes(q))).sort((a, b) => a.name.localeCompare(b.name, 'de'));
  let h = '';
  if (q && !S.exercises.some(e => e.name.toLowerCase() === q)) h += `<button class="row" data-act="pickNew" style="width:100%">＋ „${esc(modalState.q.trim())}“ als neue Übung anlegen</button>`;
  h += list.map(e => { const last = sessions(e.id)[0];
    return `<button class="row" data-act="pick" data-ex="${e.id}" style="width:100%;text-align:left"><div class="grow"><div style="color:var(--text)">${esc(e.name)}${e.group ? `<span class="typechip">${TYPES[e.group].short}</span>` : ''}</div>
      ${last ? `<div class="sub">Zuletzt ${kg(Math.max(...last.map(s => s.weight)))}, ${relDay(last[0].date)}</div>` : ''}</div></button>`; }).join('');
  return h || `<div class="row muted">Keine Übung gefunden.</div>`;
}
function openPicker(wid) {
  modalState = { type: 'picker', wid, q: '' };
  openModal(`<div class="bar"><button data-act="close">Abbrechen</button><b>Übung wählen</b><span style="width:70px"></span></div>
    <input class="search" id="pickSearch" placeholder="Übung suchen oder neu anlegen" autocomplete="off"><div class="card" id="pickList" style="margin-top:8px">${pickerList()}</div>`);
}
function openFood(tplId) {
  const t = tplId ? S.food.find(e => e.id === tplId) : null;
  modalState = { type: 'food', factor: 1 };
  const v = k => t ? fmt(t[k]) : '';
  const f = (label, k, unit) => `<div class="row"><div class="grow">${label}</div><input class="field" inputmode="decimal" placeholder="0" id="f_${k}" value="${v(k)}"><span class="muted" style="width:34px">${unit}</span></div>`;
  openModal(`<div class="bar"><button data-act="close">Abbrechen</button><b>${t ? 'Nochmal eintragen' : 'Essen eintragen'}</b><button class="save" data-act="saveFood">Sichern</button></div>
    <div class="card"><div class="row"><input class="textin" id="f_name" placeholder="Was hast du gegessen?" value="${t ? esc(t.name) : ''}"></div>
      <div class="row"><div class="grow">Zeitpunkt</div><input type="datetime-local" class="field" style="width:auto" id="f_date" value="${localInput(Date.now())}"></div></div>
    ${sec('Nährwerte (pro Portion)')}<div class="card">${f('Kalorien', 'kcal', 'kcal')}${f('Eiweiß', 'protein', 'g')}${f('Kohlenhydrate', 'carbs', 'g')}${f('Fett', 'fat', 'g')}${f('Ballaststoffe', 'fiber', 'g')}${f('Gemüse & Obst', 'veg', 'g')}</div>
    ${foot('Nährwerte stehen auf der Packung. Gemüse und Obst grob schätzen: eine Handvoll sind etwa 80 bis 100 g.')}
    <div class="card" style="margin-top:16px"><div class="row"><div class="grow">Portionen: <b id="f_factor">1</b></div><div class="stepper"><button data-act="factor" data-d="-1">−</button><button data-act="factor" data-d="1">+</button></div></div>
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
  const last = nightsSorted().find(n => n.bed);
  modalState = { type: 'sleep', q: 0 };
  openModal(`<div class="bar"><button data-act="close">Abbrechen</button><b>Nacht eintragen</b><button class="save" data-act="saveSleep">Sichern</button></div>
    <div class="card"><div class="row"><div class="grow">Aufgewacht am</div><input type="date" class="field" style="width:auto" id="s_day" value="${dayKey(Date.now())}"></div>
      <div class="row"><div class="grow">Ins Bett</div><input type="time" class="field" style="width:auto" id="s_bed" value="${last ? last.bed : '23:00'}"></div>
      <div class="row"><div class="grow">Aufgestanden</div><input type="time" class="field" style="width:auto" id="s_wake" value="${last ? last.wake : '07:00'}"></div>
      <div class="row"><div class="grow">Wie erholt? <span class="sub">(optional)</span></div><div id="s_q" style="font-size:24px;letter-spacing:4px">${[1, 2, 3, 4, 5].map(i => `<button data-act="sleepQ" data-q="${i}" class="muted">☆</button>`).join('')}</div></div></div>
    ${foot('Gibt es für den Tag schon einen Eintrag, wird er ersetzt.')}<div style="margin-top:16px"><button class="btn" data-act="saveSleep">Speichern</button></div>`);
}
function openIosHelp() {
  modalState = { type: 'ioshelp' };
  openModal(`<div class="bar"><button data-act="close">Schließen</button><b>iPhone-Timer einrichten</b><span style="width:70px"></span></div>
    <div class="card">
      <div class="row" style="align-items:flex-start"><b>1.</b><div class="grow">Öffne die App <b>Kurzbefehle</b> und tippe oben rechts auf <b>＋</b>.</div></div>
      <div class="row" style="align-items:flex-start"><b>2.</b><div class="grow">Tippe auf <b>Aktion hinzufügen</b>, such nach <b>„Timer starten“</b> und wähle es.</div></div>
      <div class="row" style="align-items:flex-start"><b>3.</b><div class="grow">Tipp auf die blaue Zahl und wähle <b>„Kurzbefehleingabe“</b>. Tipp dann auf die Einheit und stell <b>„Sekunden“</b> ein.</div></div>
      <div class="row" style="align-items:flex-start"><b>4.</b><div class="grow">Tipp oben auf den Namen und nenne den Kurzbefehl genau <b>FitTrack Pause</b>. Fertig.</div></div>
      <div class="row" style="align-items:flex-start"><b>5.</b><div class="grow">Hier in den Einstellungen <b>„iPhone-Timer mitstarten“</b> einschalten.</div></div></div>
    <div class="foot">Ab dann springt das iPhone nach jedem gespeicherten Satz kurz in Kurzbefehle und startet den Timer. Wisch danach einfach zurück zu FitTrack. Beim ersten Mal fragt iOS, ob FitTrack Kurzbefehle öffnen darf: „Erlauben“ tippen.</div>`);
}
function lastExIds(t) {
  const lw = doneWorkouts().find(w => w.type === t);
  if (!lw) return null;
  const used = [...new Set(workoutSets(lw).sort((a, b) => a.date - b.date).map(x => x.exId))];
  const ids = [...lw.exIds.filter(id => used.includes(id)), ...used.filter(id => !lw.exIds.includes(id))].filter(id => exById(id));
  return ids.length ? { ids, date: lw.date } : null;
}
function openStart(t, presetId) {
  const last = t ? lastExIds(t) : null;
  const presets = S.presets.filter(p => !t || !p.type || p.type === t);
  modalState = { type: 'start', t, src: presetId ? 'p:' + presetId : last ? 'last' : 'std' };
  const optRow = (val, title, sub) => `<button class="row opt-row ${modalState.src === val ? 'on' : ''}" style="width:100%;text-align:left" data-act="startSrc" data-v="${val}"><span class="radio"></span><div class="grow"><div style="color:var(--text)">${title}</div><div class="sub">${sub}</div></div></button>`;
  const names = ids => ids.map(id => exById(id)?.name).filter(Boolean).join(', ');
  const choose = (last || presets.length) ? sec('Übungen') + `<div class="card">` +
    (last ? optRow('last', 'Wie beim letzten Mal', `${dateShort(last.date)} · ${esc(names(last.ids))}`) : '') +
    presets.map(p => optRow('p:' + p.id, '⭐ ' + esc(p.name), esc(names(p.exIds)))).join('') +
    (t ? optRow('std', 'Standard-Übungen', esc(names(typeExercises(t).map(e => e.id)))) : '') + `</div>` : '';
  const lb = bodySorted().find(x => x.weight);
  const todayB = S.body.find(x => dayKey(x.date) === dayKey(Date.now()));
  openModal(`<div class="bar"><button data-act="close">Abbrechen</button><b>${esc(TYPES[t]?.name || 'Freies Training')}</b><span style="width:70px"></span></div>
    <div class="foot" style="margin-top:0">Trag dein Gewicht ein, bevor es losgeht. Ab „Start“ misst die App die Zeit, bis du auf „Beenden“ tippst.</div>
    <div class="card"><div class="row"><div class="grow">⚖️ Gewicht</div><input class="field" id="b_weight" inputmode="decimal" placeholder="${lb ? fmt(lb.weight) : 'kg'}" value="${todayB?.weight ? fmt(todayB.weight) : ''}"><span class="muted">kg</span></div>
      <div class="row"><div class="grow">📏 Bauchumfang <span class="sub">(optional)</span></div><input class="field" id="b_waist" inputmode="decimal" placeholder="cm" value="${todayB?.waist ? fmt(todayB.waist) : ''}"><span class="muted">cm</span></div></div>
    ${choose}
    <div style="margin-top:16px;display:grid;gap:10px"><button class="btn" data-act="beginWorkout" data-weigh="1">⏱ Start</button>
    <button class="btn grey" data-act="beginWorkout">Ohne Wiegen starten</button></div>`);
}
const durTxt = ms => { const m = Math.max(0, Math.round(ms / 60000)); return m >= 60 ? `${Math.floor(m / 60)} h ${pad2(m % 60)} min` : `${m} min`; };
function openFinish(wid) {
  modalState = { type: 'finish', wid };
  const lb = bodySorted().find(x => x.weight);
  const todayB = S.body.find(x => dayKey(x.date) === dayKey(Date.now()));
  const w = woById(wid), sets = workoutSets(w), vol = sets.reduce((a, x) => a + x.weight * x.reps, 0);
  openModal(`<div class="actions"><h3>Training beenden?</h3>
    <div class="card" style="text-align:left"><div class="row"><div class="grow">⏱ Dauer</div><b class="num">${durTxt(Date.now() - w.date)}</b></div>
      <div class="row"><div class="grow muted">Start ${timeStr(w.date)} · Ende ${timeStr(Date.now())}</div></div>
      <div class="row"><div class="grow">Sätze</div><span class="num">${sets.filter(x => !x.drop).length}${sets.some(x => x.drop) ? ` + ${sets.filter(x => x.drop).length} Drop` : ''} · ${int(vol)} kg Volumen</span></div>
      ${todayB?.weight ? `<div class="row"><div class="grow">⚖️ Gewicht heute</div><span class="num">${fmt(todayB.weight)} kg</span></div>`
        : `<div class="row"><div class="grow">⚖️ Gewicht <span class="sub">(optional)</span></div><input class="field" id="b_weight" inputmode="decimal" placeholder="${lb ? fmt(lb.weight) : 'kg'}"><span class="muted">kg</span></div>`}</div>
    <button class="btn" data-act="saveWorkout">Training speichern</button>
    <button class="btn danger" data-act="discardWorkout">Training verwerfen</button><button class="btn grey" data-act="close">Abbrechen</button></div>`);
}
const stretchMin = () => Math.round(STRETCH.reduce((a, x) => a + exQueue(x).reduce((b, q) => b + q.sec, 0) + 10, 0) / 60);
function stretchList() {
  return STRETCH.map((x, i) => `<div class="row" style="align-items:flex-start"><div class="grow"><b>${esc(x.n)}</b><div class="sub">${esc(x.d)}</div><div class="sub num" style="margin-top:4px">${exDose(x)}</div></div><button class="pill tbtn" data-act="exTimer" data-l="stretch" data-i="${i}">▶ Timer</button></div>`).join('') +
    `<div class="row"><button class="btn grey" data-act="exAll" data-l="stretch">▶ Alle Dehnübungen nacheinander (${Math.round(STRETCH.reduce((a, x) => a + exQueue(x).reduce((b, q) => b + q.sec, 0) + 10, 0) / 60)} Min.)</button></div>`;
}
function openStretch(rid) {
  modalState = { type: 'stretch', rid };
  openModal(`<div class="bar"><button data-act="close">Später</button><b>Jetzt dehnen</b><span style="width:60px"></span></div>
    <div class="foot" style="margin-top:0">Direkt nach dem Auslaufen, ca. ${stretchMin()} Minuten, jede Dehnung 45 Sekunden halten. Sanft dehnen, nicht wippen, es darf ziehen, aber nicht wehtun.</div>
    <div class="card">${stretchList()}</div>
    <div style="margin-top:16px"><button class="btn" data-act="stretchDone">Fertig gedehnt ✓</button></div>`);
}
function openBody() {
  modalState = { type: 'body' };
  const lb = bodySorted().find(x => x.weight);
  openModal(`<div class="bar"><button data-act="close">Abbrechen</button><b>Messung eintragen</b><span style="width:70px"></span></div>
    <div class="card"><div class="row"><div class="grow">⚖️ Gewicht</div><input class="field" id="b_weight" inputmode="decimal" placeholder="${lb ? fmt(lb.weight) : 'kg'}"><span class="muted">kg</span></div>
      <div class="row"><div class="grow">📏 Bauchumfang <span class="sub">(optional)</span></div><input class="field" id="b_waist" inputmode="decimal" placeholder="cm"><span class="muted">cm</span></div>
      <div class="row"><div class="grow">Datum</div><input type="date" class="field" style="width:auto" id="b_day" value="${dayKey(Date.now())}"></div></div>
    <div class="foot">Bauchumfang auf Höhe des Bauchnabels, entspannt ausatmen. Er zeigt oft besser als die Waage, ob Fett weggeht, während Muskeln dazukommen.</div>
    <div style="margin-top:16px"><button class="btn" data-act="saveBody">Speichern</button></div>`);
}
function openRunLog() {
  modalState = { type: 'run', feel: 'ok', knee: 'ok', stage: S.run.stage };
  const opt = (k, v, e, l) => `<button class="opt ${modalState[k] === v ? 'on' : ''}" data-act="runOpt" data-k="${k}" data-v="${v}"><span class="e">${e}</span>${l}</button>`;
  openModal(`<div class="bar"><button data-act="close">Abbrechen</button><b>Lauf eintragen</b><span style="width:70px"></span></div>
    <div class="card"><div class="row"><div class="grow"><div class="sub">Gelaufen</div><b>${runStage().t}</b></div></div>
      <div class="row"><div class="grow">Datum</div><input type="date" class="field" style="width:auto" id="r_day" value="${dayKey(Date.now())}"></div></div>
    ${sec('Wie lief\'s?')}<div class="pill-row" id="r_feel">${opt('feel', 'easy', '😎', 'leicht')}${opt('feel', 'ok', '🙂', 'passend')}${opt('feel', 'hard', '😮‍💨', 'zu schwer')}</div>
    ${sec('Und das Knie?')}<div class="pill-row" id="r_knee">${opt('knee', 'ok', '👍', 'alles gut')}${opt('knee', 'twinge', '🤏', 'gezwickt')}${opt('knee', 'pain', '🩹', 'Schmerzen')}</div>
    <div style="margin-top:20px"><button class="btn" data-act="saveRun">Speichern</button></div>`);
}
function showCode(code, first) {
  modalState = { type: 'code', code };
  openModal(`<div class="actions" style="padding-top:20px"><div style="font-size:40px;text-align:center">🔑</div><h3 style="color:var(--text);font-size:20px;font-weight:700">Dein Wiederherstellungscode</h3>
    <div class="card" style="padding:18px;text-align:center;font:700 22px ui-monospace,Menlo,monospace;letter-spacing:1px;word-break:break-all;user-select:all">${code}</div>
    <div class="foot" style="margin:0">Falls du dein Passwort vergisst, kommst du mit diesem Code wieder an alle Daten, auch im Backup. Speicher ihn sicher, zum Beispiel in der Passwörter-App oder auf Papier. Wer den Code hat, kann deine Daten öffnen.${first ? ' Er wird nur jetzt angezeigt.' : ''}</div>
    <button class="btn grey" data-act="copyCode">Code kopieren</button><button class="btn" data-act="codeDone">Ich habe ihn sicher gespeichert</button></div>`);
}
function openSetPw() {
  modalState = { type: 'setpw' };
  openModal(`<div class="bar"><span></span><b>Neues Passwort festlegen</b><span></span></div>
    <div class="lock" style="min-height:0;padding:8px 0"><p>Du hast mit dem Wiederherstellungscode entsperrt. Leg jetzt ein neues Passwort fest.</p><input id="p_new" type="password" placeholder="Neues Passwort (mind. 6 Zeichen)"><input id="p_new2" type="password" placeholder="Neues Passwort wiederholen">
    <div class="err" id="l_err"></div><button class="btn" data-act="doSetPw">Speichern</button></div>`);
}
function openChangePw() {
  modalState = { type: 'pw' };
  openModal(`<div class="bar"><button data-act="close">Abbrechen</button><b>Passwort ändern</b><span style="width:70px"></span></div>
    <div class="lock" style="min-height:0;padding:8px 0"><input id="p_old" type="password" placeholder="Aktuelles Passwort"><input id="p_new" type="password" placeholder="Neues Passwort (mind. 6 Zeichen)"><input id="p_new2" type="password" placeholder="Neues Passwort wiederholen">
    <div class="err" id="l_err"></div><button class="btn" data-act="doChangePw">Ändern</button></div>`);
}

// ---------- Pausen-Timer ----------
let ticker = null, finishedUntil = 0, actx = null;
function unlockAudio() {
  try {
    // iOS: kurzer Ton, der andere Audio-Wiedergabe nur leiser macht und auch im Lautlos-Modus klingen darf
    if (navigator.audioSession && navigator.audioSession.type !== 'transient') navigator.audioSession.type = 'transient';
    if (!actx || actx.state === 'closed') actx = new (window.AudioContext || window.webkitAudioContext)();
    if (actx.state !== 'running') actx.resume();
    const b = actx.createBuffer(1, 1, 22050), src = actx.createBufferSource(); src.buffer = b; src.connect(actx.destination); src.start(0);
  } catch (e) { /* kein Audio */ }
}
// Jeder Tipp hält den Ton bereit (iOS pausiert Audio nach dem Sperren oder im Hintergrund)
['touchend', 'click'].forEach(ev => document.addEventListener(ev, () => { if (!actx || actx.state !== 'running') unlockAudio(); }, { passive: true }));
function playBeep() {
  const t0 = actx.currentTime + .03;
  [0, .3, .6].forEach((t, i) => {
    const o = actx.createOscillator(), g = actx.createGain(); o.frequency.value = i === 2 ? 1320 : 880; o.type = 'square';
    g.gain.setValueAtTime(0.0001, t0 + t); g.gain.exponentialRampToValueAtTime(0.5, t0 + t + .02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + t + (i === 2 ? .5 : .22)); o.connect(g); g.connect(actx.destination);
    o.start(t0 + t); o.stop(t0 + t + .55);
  });
}
function beep() {
  flashScreen();
  try {
    if (!actx) unlockAudio();
    if (actx.state === 'running') playBeep(); else actx.resume().then(playBeep, () => {});
  } catch (e) { /* egal */ }
}
function flashScreen() { document.body.classList.remove('flash'); void document.body.offsetWidth; document.body.classList.add('flash'); setTimeout(() => document.body.classList.remove('flash'), 1300); }
function timerStart(sec, label = '', queue = [], byTap = false) {
  unlockAudio(); S.timer = { end: Date.now() + sec * 1000, dur: sec, label, queue }; persistLocal(); finishedUntil = 0; startTick(); updTimer();
  if (byTap && S.settings.iosTimer && /iPhone|iPad/.test(navigator.userAgent)) {
    // iPhone-Timer über einen Kurzbefehl mitstarten: klingelt auch, wenn die App zu ist
    location.href = 'shortcuts://run-shortcut?name=' + encodeURIComponent(S.settings.iosShortcut || 'FitTrack Pause') + '&input=text&text=' + Math.round(sec);
  }
}
function timerPause() {
  if (!S?.timer) return;
  if (S.timer.paused != null) { S.timer.end = Date.now() + S.timer.paused * 1000; S.timer.paused = null; startTick(); }
  else { S.timer.paused = Math.max(0, (S.timer.end - Date.now()) / 1000); clearInterval(ticker); ticker = null; }
  persistLocal(); updTimer();
}
function timerQueue(q) { if (!q.length) return; const [f, ...rest] = q; timerStart(f.sec, f.label, rest); }
function timerAdd(sec) { if (!S.timer) return; if (S.timer.paused != null) { S.timer.paused = Math.max(1, S.timer.paused + sec); S.timer.dur = Math.max(1, S.timer.dur + sec); persistLocal(); return updTimer(); } const ne = S.timer.end + sec * 1000; if (ne <= Date.now()) return timerFinish(); S.timer.end = ne; S.timer.dur = Math.max(1, S.timer.dur + sec); persistLocal(); updTimer(); }
function timerStop() { if (S) { S.timer = null; persistLocal(); } clearInterval(ticker); ticker = null; timerBig = false; updTimer(); }
function startTick() { clearInterval(ticker); ticker = setInterval(() => { if (S?.timer && S.timer.paused == null && Date.now() >= S.timer.end) timerFinish(); else updTimer(); }, 250); }
function timerFinish() {
  if (S?.timer?.queue?.length) { const [f, ...rest] = S.timer.queue; if (S.settings.sound) beep(); if (navigator.vibrate) navigator.vibrate(250); timerStart(f.sec, f.label, rest); return; }
  timerStop(); finishedUntil = Date.now() + 4000; if (S?.settings.sound) beep(); if (navigator.vibrate) navigator.vibrate([300, 120, 300]); updTimer(); setTimeout(updTimer, 4100); }
let timerBig = false;
function timerState() {
  const running = !!S?.timer, done = !!S && Date.now() < finishedUntil, paused = running && S.timer.paused != null;
  const rem = running ? Math.max(0, Math.ceil(paused ? S.timer.paused : (S.timer.end - Date.now()) / 1000)) : 0;
  const prog = running ? Math.min(1, Math.max(0, 1 - rem / S.timer.dur)) : 1;
  return { running, done, paused, rem, prog };
}
function updTimer() {
  const el = $('#timer');
  const { running, done, paused, rem, prog } = timerState();
  el.hidden = !(running || done);
  document.body.classList.toggle('timer-on', !el.hidden);
  el.classList.toggle('big', !el.hidden && timerBig);
  if (el.hidden) return;
  const ring = (r, w) => { const C = 2 * Math.PI * r; return `<circle cx="50" cy="50" r="${r}" stroke="var(--tring)" stroke-width="${w}"/><circle cx="50" cy="50" r="${r}" stroke="${done ? 'var(--green)' : 'var(--orange)'}" stroke-width="${w}" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="${C * prog}" class="arc"/>`; };
  if (timerBig) {
    const endAt = running && !paused ? timeStr(S.timer.end) : '';
    el.innerHTML = `<button class="tb-back" data-act="tSmall" aria-label="Verkleinern">‹</button>
      <div class="tb-ring"><svg viewBox="0 0 100 100">${ring(46, 2.2)}</svg>
        <div class="tb-in">${endAt ? `<div class="tb-end">🔔 ${endAt}</div>` : paused ? '<div class="tb-end">Pausiert</div>' : ''}
          <div class="tb-time">${done ? '0:00' : mmss(rem)}</div><div class="tb-lbl">${done ? 'Weiter geht\'s! 💪' : esc(S.timer.label || 'Satzpause')}</div></div></div>
      <div class="tb-adj"><button data-act="tAdd" data-s="-15">−15 s</button><button data-act="tAdd" data-s="30">+30 s</button></div>
      <div class="tb-btns"><button class="tb-x" data-act="tStop" aria-label="Abbrechen">✕</button>${running ? `<button class="tb-p" data-act="tPause" aria-label="${paused ? 'Weiter' : 'Pause'}">${paused ? '▶' : 'Ⅱ'}</button>` : ''}</div>`;
    return;
  }
  const C = 2 * Math.PI * 15;
  el.innerHTML = `<button class="t-open" data-act="tBig" aria-label="Timer groß anzeigen"><svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="15" stroke="var(--fill)"/><circle cx="18" cy="18" r="15" stroke="${done ? 'var(--green)' : 'var(--accent)'}" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - prog)}"/></svg>` +
    (done ? `<div class="done">Weiter geht's! 💪</div></button>` : `<div class="t">${mmss(rem)}${paused ? ' Ⅱ' : ''}${S.timer.label ? `<small>${esc(S.timer.label)}</small>` : ''}</div></button><button class="pill" data-act="tAdd" data-s="-15">−15</button><button class="pill" data-act="tAdd" data-s="30">+30</button><button class="pill" data-act="tStop" aria-label="Timer stoppen">✕</button>`);
}
let hiddenAt = 0;
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') { hiddenAt = Date.now(); if (S?.sync?.token) { clearTimeout(backupTimer); doBackup(); } return; }
  if (S && hiddenAt && Date.now() - hiddenAt > LOCK_AFTER) { lockNow(); return; }
  if (S?.timer && S.timer.paused == null) { if (Date.now() >= S.timer.end) timerFinish(); else startTick(); }
  if (S && !$('#modal').innerHTML) render();
  syncWakeLock();
});
let wakeLock = null;
async function syncWakeLock() {
  const want = S && S.settings.wakeLock && (route().v === 'workout' || !!S.timer) && document.visibilityState === 'visible';
  try {
    if (want && !wakeLock && navigator.wakeLock) { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => { wakeLock = null; }); }
    else if (!want && wakeLock) { await wakeLock.release(); wakeLock = null; }
  } catch (e) { wakeLock = null; }
}

// ---------- Router & Render ----------
function route() { const [v, id] = location.hash.slice(1).split('/'); return { v: v || 'home', id }; }
const TAB = { home: 'home', settings: 'home', sleep: 'home', training: 'training', workout: 'training', history: 'training', edit: 'training', exercises: 'training', exercise: 'training', run: 'run', stabi: 'run', body: 'home', nutrition: 'nutrition', week: 'nutrition', diary: 'diary', diarylist: 'diary', diarystats: 'diary', topics: 'diary' };
function render() {
  const tabbar = $('#tabbar');
  if (!S) { tabbar.hidden = true; $('#app').innerHTML = vLock(); setTimeout(() => { if (!document.activeElement?.matches('input')) ($('#l_code') || $('#l_token') || $('#l_pw'))?.focus(); }, 50); return; }
  tabbar.hidden = false;
  const { v, id } = route();
  const views = { home: vHome, training: vTraining, workout: () => vWorkout(id), history: () => vHistory(id), edit: () => vEditWorkout(id), exercises: vExercises, exercise: () => vExercise(id), run: vRun, stabi: vStabi, body: vBody, nutrition: vNutrition, week: vWeek, sleep: vSleep, settings: vSettings, diary: () => vDiary(id), diarylist: () => vDiaryList(id), diarystats: vDiaryStats, topics: vTopics };
  const fn = views[v] || vHome;
  const sc = $('#app'), y = sc.scrollTop;
  const html = fn();
  if (html) $('#app').innerHTML = html;
  document.querySelectorAll('#tabbar a').forEach(a => a.classList.toggle('on', a.dataset.tab === (TAB[v] || 'home')));
  sc.scrollTop = y;
}
let lastRoute = '';
window.addEventListener('hashchange', () => { const r = location.hash; render(); if (r !== lastRoute) $('#app').scrollTop = 0; lastRoute = r; syncWakeLock(); });

// ---------- Aktionen ----------
function adjustStep(target, dir) {
  const parts = target.split(':');
  if (parts[0] === 'settings') {
    const k = parts[1], [step, min, max] = STEPS[target];
    S.settings[k] = Math.min(max, Math.max(min, Math.round((S.settings[k] + dir * step) * 100) / 100));
  } else {
    const ex = exById(parts[1]), k = parts[2];
    let [step, min, max] = STEPS[k];
    if (k === 'repMin') max = ex.repMax; if (k === 'repMax') min = ex.repMin;
    ex[k] = Math.min(max, Math.max(min, Math.round((ex[k] + dir * step) * 100) / 100));
  }
  save(); render();
}
function readDiaryInputs() { if (!diaryDraft) return; const g = $('#d_good'), n = $('#d_note'); if (g) diaryDraft.good = g.value; if (n) diaryDraft.note = n.value; }

const ACT = {
  // Sperre
  lockMode(el) { lockMode = el.dataset.m; render(); },
  async doSetup() {
    const pw = $('#l_pw').value, pw2 = $('#l_pw2').value;
    if (pw.length < 6) return lockErr('Mindestens 6 Zeichen, bitte.');
    if (pw !== pw2) return lockErr('Die beiden Passwörter sind nicht gleich.');
    lockErr('Einen Moment …');
    let legacy = null; try { legacy = JSON.parse(localStorage.getItem(LEGACY)); } catch (e) { /* egal */ }
    const code = await newVault(pw);
    S = normalize(legacy && legacy.exercises ? { ...blank(), ...legacy } : blank());
    await persistLocal();
    if (legacy) localStorage.removeItem(LEGACY);
    afterUnlock(); toast('Passwort gesetzt 🔒');
  },
  async doUnlock() {
    const pw = $('#l_pw').value; if (!pw) return;
    lockErr('Einen Moment …');
    let res;
    try { res = await openBlob(JSON.parse(localStorage.getItem(EKEY)), pw); }
    catch (e) { lockErr('Falsches Passwort.'); $('#l_pw').select(); return; }
    S = normalize(res.data);
    if (res.newCode || res.via === 'code') { await persistLocal(); scheduleBackup(2000); }
    afterUnlock();
    if (res.via === 'code') openSetPw();
  },
  async doBio() {
    lockErr('');
    try { S = normalize(await openWithBio(JSON.parse(localStorage.getItem(EKEY)))); afterUnlock(); }
    catch (e) { lockErr('Face ID hat nicht geklappt. Bitte Passwort eingeben.'); }
  },
  async doForgot() {
    const secret = $('#l_code').value.trim(), pw = $('#l_pw').value, pw2 = $('#l_pw2').value;
    if (!secret) return lockErr('Bitte GitHub-Token oder Code eingeben.');
    if (pw.length < 6) return lockErr('Neues Passwort: mindestens 6 Zeichen.');
    if (pw !== pw2) return lockErr('Die neuen Passwörter sind nicht gleich.');
    lockErr('Einen Moment …');
    const isToken = /^(github_pat_|ghp_)/.test(secret);
    let blob = null; try { blob = JSON.parse(localStorage.getItem(EKEY)); } catch (e) { /* egal */ }
    try {
      if (isToken) {
        let dk;
        try { dk = await fetchKeyFile(secret); }
        catch (e) { return lockErr(e.message === 'nokey' ? 'Im Backup-Repo liegt noch kein Notschlüssel. Ohne Passwort geht es leider nicht.' : e.message === 'token' ? 'Der Token passt nicht zum Backup-Repo.' : 'Keine Verbindung zu GitHub.'); }
        if (!blob || blob.v !== 3) {
          const r = await ghFetch('backup.json', secret, {}, true);
          if (!r.ok) return lockErr('Kein Backup gefunden.');
          blob = await r.json();
        }
        DKRAW = dk; KEY = await importAes(dk); WRAP = blob.wrap;
        try { S = normalize(await readData(blob)); }
        catch (e) {
          const r = await ghFetch('backup.json', secret, {}, true);  // lokale Daten passen nicht: Backup nehmen
          if (!r.ok) return lockErr('Der Notschlüssel passt nicht zu den Daten.');
          blob = await r.json(); WRAP = blob.wrap;
          try { S = normalize(await readData(blob)); } catch (e2) { return lockErr('Der Notschlüssel passt nicht zu den Daten.'); }
        }
        S.sync.token = secret;
      } else {
        if (!blob || blob.v !== 3) return lockErr('Auf diesem Gerät sind keine Daten. Nimm den GitHub-Token.');
        try { await openWithSecret(normCode(secret), blob.wrap.rsalt, blob.wrap.rc); WRAP = blob.wrap; S = normalize(await readData(blob)); }
        catch (e) { return lockErr('Der Wiederherstellungscode stimmt nicht.'); }
      }
    } catch (e) { return lockErr('Das hat nicht geklappt: ' + e.message); }
    await setNewPassword(pw); await persistLocal(); scheduleBackup(1500);
    afterUnlock(); toast('Neues Passwort gesetzt ✓');
  },
  async doRestore() {
    const token = $('#l_token').value.trim(), pw = $('#l_pw').value;
    if (!token || !pw) return lockErr('Bitte Token und Passwort (oder Code) eingeben.');
    lockErr('Lade Backup …');
    let blob;
    try {
      const r = await ghFetch('backup.json', token, {}, true);
      if (r.status === 401 || r.status === 403) return lockErr('Der Token passt nicht.');
      if (r.status === 404) return lockErr('Noch kein Backup vorhanden.');
      if (!r.ok) return lockErr('GitHub-Fehler ' + r.status);
      blob = await r.json();
    } catch (e) { return lockErr('Keine Verbindung zu GitHub.'); }
    let res; try { res = await openBlob(blob, pw); } catch (e) { return lockErr('Passwort oder Code passt nicht zu diesem Backup.'); }
    S = normalize(res.data); S.sync.token = token; S.sync.sha = undefined;
    await persistLocal(); afterUnlock(); toast('Backup geladen ✓');
    if (res.via === 'code') openSetPw();
  },
  lock() { lockNow(); },
  changePw() { openChangePw(); },
  async doChangePw() {
    const o = $('#p_old').value, n = $('#p_new').value, n2 = $('#p_new2').value;
    try { await aesDec(await deriveKey(o, unb64(WRAP.salt)), WRAP.pw); } catch (e) { return lockErr('Aktuelles Passwort stimmt nicht.'); }
    if (n.length < 6) return lockErr('Neues Passwort: mindestens 6 Zeichen.');
    if (n !== n2) return lockErr('Die neuen Passwörter sind nicht gleich.');
    await setNewPassword(n); closeModal(); save(); scheduleBackup(500); toast('Passwort geändert ✓'); render();
  },
  async doSetPw() {
    const n = $('#p_new').value, n2 = $('#p_new2').value;
    if (n.length < 6) return lockErr('Mindestens 6 Zeichen.');
    if (n !== n2) return lockErr('Die Passwörter sind nicht gleich.');
    await setNewPassword(n); closeModal(); save(); scheduleBackup(500); toast('Neues Passwort gesetzt ✓');
  },
  async newCode() {
    if (!confirm('Neuen Wiederherstellungscode erstellen? Der alte funktioniert danach nicht mehr.')) return;
    const code = await setNewCode(); save(); scheduleBackup(500); showCode(code, false);
  },
  copyCode() { navigator.clipboard?.writeText(modalState.code).then(() => toast('Kopiert ✓'), () => toast('Bitte abschreiben')); },
  codeDone() { closeModal(); render(); },
  async bioOn() {
    if (!bioSupported()) return toast('Face ID geht in diesem Browser nicht.');
    try { await enableBio(); save(); render(); toast('Face ID aktiviert ✓'); }
    catch (e) { toast(String(e.message) === 'PRF' ? 'Dein iPhone unterstützt das hier noch nicht (ab iOS 18).' : 'Face ID wurde abgebrochen.'); }
  },
  bioOff() { const w = { ...WRAP }; delete w.bio; WRAP = w; save(); render(); toast('Face ID deaktiviert'); },
  // Backup
  async saveToken() {
    const token = $('#s_token').value.trim();
    if (!token) return;
    toast('Prüfe Schlüssel …');
    try {
      const r = await ghFetch('README.md', token);
      if (!r.ok) { toast(r.status === 404 || r.status === 401 ? 'Der Schlüssel passt nicht zum Backup-Repo.' : 'GitHub-Fehler ' + r.status); return; }
      S.sync = { token }; save(); render();
      const res = S.importDone ? null : await importFromRepo(token, true);
      await doBackup(); render();
      toast(res ? `Backup läuft ✓ · Übernommen: ${res.nFood} Tage Essen, ${res.nDiary} Tagebuch-Einträge` : 'Backup läuft ✓');
    } catch (e) { toast('Keine Verbindung zu GitHub.'); }
  },
  async runImport() {
    try { const res = await importFromRepo(S.sync.token); if (res) { toast(`Übernommen: ${res.nFood} Tage Essen, ${res.nDiary} Tagebuch, ${res.nTopics} Themen`); render(); } }
    catch (e) { toast('Import fehlgeschlagen: ' + e.message); }
  },
  async backupNow() { toast('Sichere …'); await doBackup(); toast(S.sync.lastErr ? 'Fehler: ' + S.sync.lastErr : 'Gesichert ✓'); render(); },
  removeToken() { if (!confirm('Backup-Schlüssel von diesem Gerät entfernen? Das Backup auf GitHub bleibt erhalten.')) return; S.sync = {}; save(); render(); },
  // Training
  startWorkout(el) {
    const t = el.dataset.type || '';
    if (S.workouts.some(w => !w.endDate)) { location.hash = '#workout/' + S.workouts.find(w => !w.endDate).id; return; }
    openStart(t);
  },
  startSrc(el) { modalState.src = el.dataset.v; document.querySelectorAll('[data-act=startSrc]').forEach(b => b.classList.toggle('on', b.dataset.v === el.dataset.v)); },
  startPreset(el) {
    if (S.workouts.some(w => !w.endDate)) { location.hash = '#workout/' + S.workouts.find(w => !w.endDate).id; return; }
    const p = S.presets.find(x => x.id === el.dataset.id); if (p) openStart(p.type || '', p.id);
  },
  savePreset(el) {
    const w = woById(el.dataset.w); if (!w) return;
    const ids = [...new Set([...w.exIds, ...workoutSets(w).map(x => x.exId)])].filter(id => exById(id));
    if (!ids.length) return toast('Dieses Training hat keine Übungen.');
    const name = prompt('Name der Vorlage:', (TYPES[w.type]?.name || 'Training') + ' ' + (S.presets.length + 1));
    if (!name || !name.trim()) return;
    S.presets.push({ id: uid(), name: name.trim().slice(0, 40), type: w.type || '', exIds: ids });
    save(); render(); toast('Vorlage gespeichert ⭐');
  },
  delPreset(el) { const p = S.presets.find(x => x.id === el.dataset.id); if (!p || !confirm(`Vorlage „${p.name}“ löschen?`)) return; S.presets = S.presets.filter(x => x !== p); save(); render(); },
  beginWorkout(el) {
    const t = modalState.t;
    if (el.dataset.weigh) {
      const wt = parseNum($('#b_weight').value), wa = parseNum($('#b_waist').value);
      if (wt && (wt < 30 || wt > 250)) return toast('Das Gewicht sieht nicht richtig aus');
      addBody(wt, wa);
    }
    unlockAudio();
    const src = modalState.src || 'std';
    let exIds = t ? typeExercises(t).map(e => e.id) : [];
    if (src === 'last') exIds = lastExIds(t)?.ids || exIds;
    else if (src.startsWith('p:')) { const p = S.presets.find(x => x.id === src.slice(2)); if (p) exIds = p.exIds.filter(id => exById(id)); }
    const w = { id: uid(), date: Date.now(), endDate: null, type: t, exIds };
    S.workouts.push(w); save(); closeModal(); location.hash = '#workout/' + w.id; toast('Training läuft ⏱ Die Zeit wird gemessen.');
  },
  pickEx() { openPicker(route().id); },
  editAddSet(el) {
    const w = woById(el.dataset.w), es = workoutSets(w).filter(x => x.exId === el.dataset.ex && !x.drop).sort((a, b) => a.date - b.date), l = es[es.length - 1];
    const ex = exById(el.dataset.ex), sug = !l && ex ? suggestion(ex, w.id) : null;
    const lastAny = workoutSets(w).sort((a, b) => b.date - a.date)[0];
    S.sets.push({ id: uid(), exId: el.dataset.ex, wId: w.id, weight: l ? l.weight : sug ? sug.weight : 0, reps: l ? l.reps : ex ? ex.repMin : 8, date: (lastAny ? lastAny.date : w.date) + 60000 });
    save(); render();
  },
  toggleDrop(el) { const x = S.sets.find(y => y.id === el.dataset.id); if (!x) return; if (x.drop) delete x.drop; else x.drop = true; save(); render(); },
  rmExW(el) {
    const w = woById(el.dataset.w), ex = exById(el.dataset.ex);
    if (!confirm(`${ex ? ex.name : 'Übung'} mit allen Sätzen aus diesem Training entfernen?`)) return;
    w.exIds = w.exIds.filter(e => e !== el.dataset.ex); S.sets = S.sets.filter(x => !(x.wId === w.id && x.exId === el.dataset.ex)); save(); render();
  },
  pick(el) { woById(modalState.wid).exIds.push(el.dataset.ex); save(); closeModal(); render(); },
  pickNew() { const ex = newExercise(modalState.q.trim()); S.exercises.push(ex); woById(modalState.wid).exIds.push(ex.id); save(); closeModal(); render(); },
  rmEx(el) {
    const w = woById(route().id), ex = exById(el.dataset.ex);
    if (!confirm(`„${ex.name}“ aus diesem Training entfernen?`)) return;
    w.exIds = w.exIds.filter(x => x !== ex.id); S.sets = S.sets.filter(s => !(s.wId === w.id && s.exId === ex.id)); save(); render();
  },
  reps(el) { const d = drafts[el.dataset.k]; d.r = Math.min(100, Math.max(1, d.r + Number(el.dataset.d))); render(); },
  logSet(el) {
    const ex = exById(el.dataset.ex), d = drafts[el.dataset.w + ex.id], weight = parseNum(d.w);
    if (weight == null) return;
    const isDrop = !!d.drop;
    S.sets.push({ id: uid(), exId: ex.id, wId: el.dataset.w, weight, reps: d.r, date: Date.now(), ...(isDrop ? { drop: true } : {}) });
    if (isDrop) { d.drop = false; if (d.main) d.w = d.main; d.main = null; }
    save(); document.activeElement?.blur?.(); timerStart(ex.rest > 0 ? ex.rest : S.settings.defaultRest, '', [], true); render();
    if (isDrop) toast('Dropsatz gespeichert ↘︎ Jetzt Pause.');
  },
  dropMode(el) {
    const d = drafts[el.dataset.k], ex = exById(el.dataset.ex);
    if (d.drop) { d.drop = false; if (d.main) d.w = d.main; d.main = null; return render(); }
    const lastW = parseNum(d.w) || 0;
    d.drop = true; d.main = d.w; d.w = lastW ? fmt(roundTo(lastW * 0.8, ex.inc || 2.5), 2) : '';
    timerStop(); render();
  },
  delSet(el) { if (!confirm('Satz löschen?')) return; S.sets = S.sets.filter(s => s.id !== el.dataset.id); save(); render(); },
  restNow() { timerStart(S.settings.defaultRest, '', [], true); },
  finish() { openFinish(route().id); },
  saveWorkout() { const w = woById(modalState.wid); w.endDate = Date.now(); addBody(parseNum($('#b_weight')?.value), parseNum($('#b_waist')?.value)); timerStop(); save(); closeModal(); location.hash = '#history/' + w.id; toast('Training gespeichert 💪'); },
  discardWorkout() { const id = modalState.wid; S.workouts = S.workouts.filter(w => w.id !== id); S.sets = S.sets.filter(s => s.wId !== id); timerStop(); save(); closeModal(); location.hash = '#training'; },
  delWorkout(el) { if (!confirm('Dieses Training mit allen Sätzen löschen?')) return; S.workouts = S.workouts.filter(w => w.id !== el.dataset.id); S.sets = S.sets.filter(s => s.wId !== el.dataset.id); save(); location.hash = '#training'; },
  addEx() { const name = $('#newEx').value.trim(); if (!name) return; S.exercises.push(newExercise(name)); save(); render(); },
  delEx(el) {
    const ex = exById(el.dataset.id);
    if (!confirm(`„${ex.name}“ und alle gespeicherten Sätze dieser Übung löschen?`)) return;
    S.exercises = S.exercises.filter(e => e.id !== ex.id); S.sets = S.sets.filter(s => s.exId !== ex.id); S.workouts.forEach(w => w.exIds = w.exIds.filter(x => x !== ex.id));
    save(); location.hash = '#exercises';
  },
  step(el) { adjustStep(el.dataset.t, Number(el.dataset.d)); },
  protein2() { S.settings.goalProtein = Math.round(S.settings.bodyWeight * 1.8 / 5) * 5; save(); render(); },
  // Laufen
  logRun() { openRunLog(); },
  runOpt(el) { modalState[el.dataset.k] = el.dataset.v; document.querySelectorAll(`[data-act="runOpt"][data-k="${el.dataset.k}"]`).forEach(b => b.classList.toggle('on', b.dataset.v === el.dataset.v)); },
  saveRun() {
    const st = modalState.stage, s = STAGES[st], dayV = $('#r_day').value;
    const date = dayV ? keyToTs(dayV) + (dayV === dayKey(Date.now()) ? Date.now() - startOfDay(Date.now()) : 18 * 3600e3) : Date.now();
    S.runs.push({ id: uid(), date, stage: st, minutes: s.run, km: Math.round(runKm(s.run) * 10) / 10, feel: modalState.feel, knee: modalState.knee });
    let msg;
    if (modalState.knee === 'pain') { S.run.stage = Math.max(0, st - 1); msg = 'Knie geht vor: eine Stufe zurück und 2 Tage Pause. In der Pause Knie-Stabi machen!'; }
    else if (modalState.knee === 'twinge' || modalState.feel === 'hard') { msg = 'Gut gemacht! Nächstes Mal die gleiche Stufe nochmal.'; }
    else if (st < STAGES.length - 1) { S.run.stage = st + 1; msg = `Stark! Nächstes Mal: ${STAGES[st + 1].t}`; }
    else msg = '10 km geschafft! 🎉 Als Nächstes kann das Tempo dran.';
    const run = S.runs[S.runs.length - 1];
    save(); render(); toast(msg); openStretch(run.id);
  },
  stretchDone() { const r = S.runs.find(x => x.id === modalState.rid); if (r) r.stretched = true; save(); closeModal(); render(); toast('Gedehnt ✓ Gut für Knie und Waden.'); },
  stabiTick(el) { const i = Number(el.dataset.i); stabiChecks.has(i) ? stabiChecks.delete(i) : stabiChecks.add(i); el.closest('.stabi').classList.toggle('on', stabiChecks.has(i)); },
  exTimer(el) { const x = (el.dataset.l === 'stretch' ? STRETCH : STABI)[Number(el.dataset.i)]; timerQueue([{ sec: 5, label: 'Gleich geht\'s los: ' + x.n, pause: true }, ...exQueue(x)]); },
  exAll(el) { const L = el.dataset.l === 'stretch' ? STRETCH : STABI; const q = []; L.forEach(x => { q.push({ sec: 10, label: 'Nächste: ' + x.n, pause: true }); q.push(...exQueue(x)); }); timerQueue(q); },
  stabiDone() { S.stabi.push({ id: uid(), date: Date.now() }); stabiChecks.clear(); save(); location.hash = '#run'; toast('Knie-Stabi erledigt 💪'); },
  delStabi(el) { if (!confirm('Eintrag löschen?')) return; S.stabi = S.stabi.filter(x => x.id !== el.dataset.id); save(); render(); },
  addBody() { openBody(); },
  saveBody() {
    const w = parseNum($('#b_weight').value), wa = parseNum($('#b_waist').value), d = $('#b_day').value;
    if (!w && !wa) return toast('Bitte Gewicht oder Bauchumfang eingeben');
    if (w && (w < 30 || w > 250)) return toast('Das Gewicht sieht nicht richtig aus');
    addBody(w, wa, d ? keyToTs(d) + 8 * 3600e3 : Date.now()); save(); closeModal(); render(); toast('Gespeichert ✓');
  },
  delBody(el) { if (!confirm('Messung löschen?')) return; S.body = S.body.filter(x => x.id !== el.dataset.id); save(); render(); },
  toggleStretch(el) { const r = S.runs.find(x => x.id === el.dataset.id); if (!r) return; r.stretched = !r.stretched; save(); render(); toast(r.stretched ? 'Als gedehnt eingetragen ✓' : 'Dehnen entfernt'); },
  delRun(el) { if (!confirm('Lauf löschen?')) return; S.runs = S.runs.filter(r => r.id !== el.dataset.id); save(); render(); },
  // Essen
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
  // Schlaf
  addSleep() { openSleep(); },
  sleepQ(el) {
    modalState.q = modalState.q === Number(el.dataset.q) ? 0 : Number(el.dataset.q);
    document.querySelectorAll('#s_q button').forEach((b, i) => { b.textContent = i < modalState.q ? '★' : '☆'; b.className = i < modalState.q ? 'orange' : 'muted'; });
  },
  saveSleep() {
    const day = $('#s_day').value, bed = $('#s_bed').value, wake = $('#s_wake').value;
    if (!day || !bed || !wake) { alert('Bitte Datum, Bettzeit und Aufstehzeit eintragen.'); return; }
    S.sleep = S.sleep.filter(n => n.day !== day); S.sleep.push({ id: uid(), day, bed, wake, q: modalState.q || 0 });
    save(); closeModal(); render();
  },
  delSleep(el) { if (!confirm('Eintrag löschen?')) return; S.sleep = S.sleep.filter(n => n.id !== el.dataset.id); save(); render(); },
  // Tagebuch
  dchip(el) { readDiaryInputs(); const s = diaryDraft[el.dataset.set]; s.has(el.dataset.v) ? s.delete(el.dataset.v) : s.add(el.dataset.v); el.classList.toggle('on', s.has(el.dataset.v)); },
  saveDiary() {
    readDiaryInputs();
    const d = diaryDraft;
    if (!d.mood) { toast('Bitte erst den Regler auf einen Wert stellen'); return; }
    S.diary[d.day] = { mood: d.mood, emotions: [...d.emotions], activities: [...d.acts], good: d.good.trim(), note: d.note.trim(), updated: new Date().toISOString() };
    d.exists = true; save(); render(); toast('Gespeichert ✓');
  },
  delDiary() { if (!confirm('Diesen Tagebuch-Eintrag löschen?')) return; delete S.diary[diaryDraft.day]; loadDiaryDraft(diaryDraft.day); save(); render(); },
  noteToTopic() {
    readDiaryInputs(); const t = diaryDraft.note.trim(); if (!t) { toast('Erst eine Notiz schreiben'); return; }
    S.topics.push({ id: uid(), text: t, created: dayKey(Date.now()), done: false }); save(); toast('Für die Therapie gemerkt ✓');
  },
  addTopic() { const t = $('#t_new').value.trim(); if (!t) return; S.topics.push({ id: uid(), text: t, created: dayKey(Date.now()), done: false }); save(); render(); },
  topicDone(el) { const t = S.topics.find(x => x.id === el.dataset.id); t.done = !t.done; save(); render(); },
  delTopic(el) { if (!confirm('Thema löschen?')) return; S.topics = S.topics.filter(x => x.id !== el.dataset.id); save(); render(); },
  // Sonstiges
  tAdd(el) { timerAdd(Number(el.dataset.s)); },
  runTimer() {
    const st = runStage();
    modalState = { type: 'runtimer' };
    const f = (id, label, v, unit) => `<div class="row"><div class="grow">${label}</div><input class="field" id="${id}" inputmode="decimal" value="${v}"><span class="muted" style="width:34px">${unit}</span></div>`;
    openModal(`<div class="bar"><button data-act="close">Abbrechen</button><b>Lauf mit Timer</b><span style="width:70px"></span></div>
      <div class="foot" style="margin-top:0">Vorausgefüllt mit deiner Stufe „${esc(st.t)}“. Du kannst alles ändern.</div>
      <div class="card">${f('rt_warm', 'Einlaufen', 5, 'Min.')}${f('rt_n', 'Runden', st.iv ? st.iv[0] : 1, '×')}${f('rt_run', 'Laufen pro Runde', st.iv ? st.iv[1] : st.run, 'Min.')}${f('rt_walk', 'Gehpause zwischen Runden', st.iv ? 1 : 0, 'Min.')}${f('rt_cool', 'Auslaufen', 5, 'Min.')}</div>
      <div class="foot">Der Timer piept bei jedem Wechsel. Lass die App dabei offen, der Bildschirm bleibt an.</div>
      <div style="margin-top:12px"><button class="btn" data-act="runGo">▶ Start</button></div>`);
  },
  runGo() {
    const g = id => { const v = parseNum($('#' + id).value); return v == null || v < 0 ? 0 : Math.min(v, 180); };
    const warm = g('rt_warm'), n = Math.max(1, Math.round(g('rt_n')) || 1), run = g('rt_run'), walk = g('rt_walk'), cool = g('rt_cool');
    if (!run) return toast('Bitte eine Laufzeit eingeben');
    const q = [];
    if (warm) q.push({ sec: Math.round(warm * 60), label: 'Einlaufen (zügig gehen)' });
    for (let i = 1; i <= n; i++) { q.push({ sec: Math.round(run * 60), label: n > 1 ? `Laufen ${i}/${n}` : 'Laufen am Stück' }); if (i < n && walk) q.push({ sec: Math.round(walk * 60), label: 'Gehpause' }); }
    if (cool) q.push({ sec: Math.round(cool * 60), label: 'Auslaufen (gehen)' });
    closeModal(); timerQueue(q); timerBig = true; updTimer(); syncWakeLock();
  },
  tBig() { timerBig = true; updTimer(); },
  tSmall() { timerBig = false; updTimer(); },
  tPause() { timerPause(); },
  iosHelp() { openIosHelp(); },
  tStop() { timerStop(); },
  close() { closeModal(); },
  async export() {
    await persistLocal();
    const blob = new Blob([JSON.stringify(lastBlob)], { type: 'application/json' });
    const name = `FitTrack-Backup-${dayKey(Date.now())}.json`, file = new File([blob], name, { type: 'application/json' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) navigator.share({ files: [file], title: 'FitTrack Backup' }).catch(() => {});
    else { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }
  },
  import() { $('#importFile').click(); },
  wipe() {
    if (!confirm('Wirklich ALLE Daten auf diesem Gerät löschen? Das Backup auf GitHub bleibt erhalten.')) return;
    localStorage.removeItem(EKEY); S = null; KEY = null; lockMode = 'setup'; location.hash = '#home'; render();
  }
};

document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (el) { e.preventDefault(); if (!el.disabled && ACT[el.dataset.act]) ACT[el.dataset.act](el); return; }
  if (e.target.id === 'modal' && !['code', 'setpw'].includes(modalState?.type)) closeModal();
});
document.addEventListener('input', e => {
  const t = e.target;
  if (t.dataset.draft) { drafts[t.dataset.draft].w = t.value; const btn = t.closest('.card').querySelector('[data-act="logSet"]'); if (btn) btn.disabled = parseNum(t.value) == null; }
  if (t.id === 'pickSearch') { modalState.q = t.value; $('#pickList').innerHTML = pickerList(); }
  if (t.id === 'f_kcal' && modalState?.type === 'food') updFactor();
  if (t.id === 'd_mood') {
    const m = Number(t.value); diaryDraft.mood = m;
    const b = $('#d_bubble'); b.classList.remove('empty'); b.style.background = moodColor(m); b.textContent = m;
    $('#d_word').textContent = MOODWORD[m]; $('#d_help').hidden = m > 2;
  }
  if (t.id === 'd_good' || t.id === 'd_note') readDiaryInputs();
});
document.addEventListener('change', async e => {
  const t = e.target;
  if (t.dataset.exname) { const ex = exById(t.dataset.exname), n = t.value.trim(); if (n) { ex.name = n; save(); render(); } }
  if (t.dataset.exgroup) { exById(t.dataset.exgroup).group = t.value; save(); render(); }
  if (t.dataset.sedit) {
    const [sid, f] = t.dataset.sedit.split(':'), st = S.sets.find(x => x.id === sid);
    const v = f === 'reps' ? parseInt(t.value, 10) : parseNum(t.value);
    if (st && v != null && !isNaN(v) && v >= 0 && v <= 1000) { st[f] = v; save(); } else { toast('Ungültiger Wert'); render(); }
  }
  if (t.dataset.wtype !== undefined) { woById(t.dataset.wtype).type = t.value; save(); render(); }
  if (t.dataset.wedit) {
    const w = woById(t.dataset.wid), ts = new Date(t.value).getTime();
    if (isNaN(ts)) return render();
    if (t.dataset.wedit === 'start') {
      if (ts >= w.endDate) { toast('Der Start muss vor dem Ende liegen'); return render(); }
      const dlt = ts - w.date; S.sets.filter(x => x.wId === w.id).forEach(x => { x.date += dlt; }); w.date = ts;
    } else {
      if (ts <= w.date) { toast('Das Ende muss nach dem Start liegen'); return render(); }
      w.endDate = ts;
    }
    save(); render();
  }
  if (t.dataset.wbody) {
    const w = woById(t.dataset.wbody), v = parseNum(t.value), e = S.body.find(x => dayKey(x.date) === dayKey(w.date));
    if (v && (v < 30 || v > 250)) { toast('Das Gewicht sieht nicht richtig aus'); return render(); }
    if (v) addBody(v, null, w.date);
    else if (e) { delete e.weight; if (!e.waist) S.body = S.body.filter(x => x !== e); }
    save(); render();
  }
  if (t.dataset.runstage !== undefined) { S.run.stage = Number(t.value); save(); render(); toast('Stufe geändert: ' + STAGES[S.run.stage].t); }
  if (t.dataset.toggle) { S.settings[t.dataset.toggle] = t.checked; save(); syncWakeLock(); }
  if (t.id === 'importFile' && t.files[0]) {
    try {
      const blob = JSON.parse(await t.files[0].text());
      if (!blob.ct) throw new Error();
      const pw = prompt('Passwort, mit dem diese Sicherung erstellt wurde:'); if (!pw) return;
      if (!confirm('Sicherung laden? Deine aktuellen Daten auf diesem Gerät werden ersetzt. Danach gilt das Passwort dieser Sicherung.')) return;
      let res; try { res = await openBlob(blob, pw); } catch (err) { alert('Falsches Passwort für diese Datei.'); return; }
      const token = S.sync.token; S = normalize(res.data); if (token) S.sync.token = token;
      save(); alert('Sicherung geladen ✓'); render();
    } catch (err) { alert('Diese Datei ist keine gültige FitTrack-Sicherung.'); }
    t.value = '';
  }
});
document.addEventListener('keydown', e => {
  if (e.key === 'Enter' && e.target.id === 'l_pw' && !S) { const b = $('.lock .btn'); if (b) ACT[b.dataset.act](b); }
  if (e.key === 'Enter' && e.target.id === 'newEx') ACT.addEx();
  if (e.key === 'Enter' && e.target.id === 'pickSearch' && modalState.q.trim()) { const first = $('#pickList [data-act]'); if (first) ACT[first.dataset.act](first); }
  if (e.key === 'Escape' && modalState && !['code', 'setpw'].includes(modalState.type)) closeModal();
});

// ---------- Start ----------
lastRoute = location.hash;
if (!localStorage.getItem(EKEY)) lockMode = 'setup';
render(); updTimer();
if ('serviceWorker' in navigator) window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));

// Laufende Trainingsdauer aktualisieren
setInterval(() => { document.querySelectorAll('[data-since]').forEach(el => { el.textContent = durTxt(Date.now() - Number(el.dataset.since)); }); }, 20000);
