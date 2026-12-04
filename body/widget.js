// Body : widget iPhone (Scriptable)
// Affiche ta semaine (muscu, yoga, cardio), tes compteurs et ta prochaine séance.
// Ton mot de passe n'est jamais gardé : seule une clé de connexion est rangée dans le trousseau de l'iPhone.

const SUPA_URL = "https://hfspexqbzmomrntlaqpn.supabase.co";
const SUPA_KEY = "sb_publishable_Yl0PsehZgUeN94zn2QloCw_0D9k4Icv";
const APP_URL = "https://marineongoing.github.io/body/";
const KC = "body-widget-refresh";

// ---------- Connexion ----------
async function post(path, body) {
  const r = new Request(SUPA_URL + path);
  r.method = "POST";
  r.headers = { apikey: SUPA_KEY, "Content-Type": "application/json" };
  r.body = JSON.stringify(body);
  const j = await r.loadJSON();
  return { ok: r.response.statusCode < 300, j };
}
async function token() {
  if (Keychain.contains(KC)) {
    const { ok, j } = await post("/auth/v1/token?grant_type=refresh_token", { refresh_token: Keychain.get(KC) });
    if (ok && j.access_token) { Keychain.set(KC, j.refresh_token); return j.access_token; }
  }
  if (!config.runsInApp) return null;
  const a = new Alert();
  a.title = "Connexion à Body";
  a.message = "Le même compte que Life. Ton mot de passe ne sera pas gardé.";
  a.addTextField("Adresse e-mail");
  a.addSecureTextField("Mot de passe");
  a.addAction("Se connecter");
  a.addCancelAction("Annuler");
  if ((await a.presentAlert()) === -1) return null;
  const { ok, j } = await post("/auth/v1/token?grant_type=password", { email: a.textFieldValue(0).trim(), password: a.textFieldValue(1) });
  if (!ok || !j.access_token) {
    const e = new Alert(); e.title = "Connexion impossible"; e.message = "Adresse ou mot de passe incorrect."; e.addAction("OK"); await e.presentAlert();
    return null;
  }
  Keychain.set(KC, j.refresh_token);
  return j.access_token;
}
async function loadData(tk) {
  const r = new Request(SUPA_URL + "/rest/v1/cali_state?select=data");
  r.headers = { apikey: SUPA_KEY, Authorization: "Bearer " + tk };
  const rows = await r.loadJSON();
  return Array.isArray(rows) && rows[0] ? rows[0].data : {};
}

// ---------- Calculs (mêmes règles que l'app) ----------
const pad = n => String(n).padStart(2, "0");
const ymd = d => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
const day0 = d => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const addD = (d, n) => { const x = day0(d); x.setDate(x.getDate() + n); return x; };
const monday = d => addD(d, -((d.getDay() + 6) % 7));
const dd = (a, b) => Math.round((day0(a) - day0(b)) / 864e5);
const START = new Date(2026, 11, 5), W0 = new Date(2026, 10, 30);
const PHASES = ["Démarrage", "Rythme", "Objectif"];
const phaseOf = d => { const w = Math.floor(dd(monday(d), W0) / 7); return w < 3 ? 1 : w < 9 ? 2 : 3; };
const PLAN = { 1: { 1: "A", 6: "C" }, 2: { 1: "A", 3: "B", 6: "C" }, 3: { 1: "A", 3: "B", 6: "C", 0: "D" } };
const OVR = { "2026-12-07": null, "2026-12-11": "A" };
const NAMES = { A: "Haut du corps", B: "Bas du corps", C: "Full body + cardio", D: "Cardio & mobilité", T: "Séance 0 : tests" };
const JOURS = ["dim.", "lun.", "mar.", "mer.", "jeu.", "ven.", "sam."];
const LETTRES = ["D", "L", "M", "M", "J", "V", "S"];
const planFor = d => { const k = dd(d, START); if (k < 0) return null; if (k === 0) return "T"; const y = ymd(d); if (y in OVR) return OVR[y]; return PLAN[phaseOf(d)][d.getDay()] || null; };
const slot = d => { const g = d.getDay(); return g === 6 ? "8h30" : g === 0 ? "9h30" : (g === 4 || g === 5) ? "18h" : "6h15"; };

function stats(S) {
  const logs = S.logs || [], habits = S.habits || {}, cardio = S.cardio || {};
  const now = new Date(), m = monday(now);
  const cal = s => logs.some(l => l.date === s && l.key !== "R");
  const yo = s => !!(habits[s] || {}).yoga;
  const car = s => !!cardio[s] || logs.some(l => l.date === s && l.cardio);
  const week = [...Array(7)].map((_, i) => { const d = addD(m, i), s = ymd(d); return { d, cal: cal(s), yo: yo(s), car: car(s), plan: !!planFor(d), today: dd(d, now) === 0 }; });
  let streak = 0, d = new Date(); if (!yo(ymd(d))) d = addD(d, -1); while (yo(ymd(d))) { streak++; d = addD(d, -1); }
  let next = null;
  for (let i = 0; i < 14 && !next; i++) { const x = addD(now, i), k = planFor(x); if (k && !cal(ymd(x))) next = { k, d: x }; }
  const p = phaseOf(now);
  return {
    week, phase: p,
    muscu: week.filter(w => w.cal).length, target: Object.keys(PLAN[p]).length,
    yoga: week.filter(w => w.yo).length, cardio: week.filter(w => w.car).length, ctarget: p === 3 ? 2 : 1,
    streak, next
  };
}

// ---------- Dessin ----------
const W = "#ffffff", MUT = new Color("#ffffff", 0.62), GREEN = new Color("#8fcf86"), PINK = new Color("#ff8fc0"), ORANGE = new Color("#ff7a1f");
function base() {
  const w = new ListWidget();
  const g = new LinearGradient();
  g.colors = [new Color("#1a0f14"), new Color("#3a1a2a"), new Color("#7a3a3a")];
  g.locations = [0, 0.55, 1];
  g.startPoint = new Point(0, 0); g.endPoint = new Point(1, 1);
  w.backgroundGradient = g;
  w.url = APP_URL;
  w.refreshAfterDate = new Date(Date.now() + 30 * 60 * 1000);
  return w;
}
function txt(st, s, size, color, light) {
  const t = st.addText(s);
  t.font = light ? Font.lightSystemFont(size) : Font.mediumSystemFont(size);
  t.textColor = color instanceof Color ? color : new Color(color || W);
  t.lineLimit = 1; t.minimumScaleFactor = 0.7;
  return t;
}
function dot(st, color, size) {
  const d = st.addStack(); d.size = new Size(size, size); d.cornerRadius = size / 2; d.backgroundColor = color; return d;
}
function figure(st, label, value, color) {
  const c = st.addStack(); c.layoutVertically();
  const h = c.addStack(); h.centerAlignContent(); dot(h, color, 6); h.addSpacer(4); txt(h, label, 10, MUT);
  txt(c, value, 20, W, true);
}
function nextLine(st, s) {
  if (!s.next) { txt(st, "Pas de séance prévue cette semaine", 11, MUT); return; }
  const n = s.next, when = dd(n.d, new Date()) === 0 ? "aujourd’hui" : dd(n.d, new Date()) === 1 ? "demain" : JOURS[n.d.getDay()] + " " + n.d.getDate();
  txt(st, "Prochaine : " + NAMES[n.k] + " · " + when + " " + slot(n.d), 11, W);
}

function medium(s) {
  const w = base(); w.setPadding(14, 16, 14, 16);
  const top = w.addStack(); top.centerAlignContent();
  txt(top, "Body", 13, W); top.addSpacer(); txt(top, "Phase " + s.phase + " · " + PHASES[s.phase - 1], 11, MUT);
  w.addSpacer(10);
  const row = w.addStack();
  s.week.forEach((x, i) => {
    const c = row.addStack(); c.layoutVertically(); c.centerAlignContent();
    const l = c.addStack(); l.addSpacer(); txt(l, LETTRES[x.d.getDay()], 11, x.today ? W : MUT); l.addSpacer();
    c.addSpacer(4);
    const ds = c.addStack(); ds.addSpacer(); ds.spacing = 2;
    if (x.cal) dot(ds, GREEN, 6); if (x.yo) dot(ds, PINK, 6); if (x.car) dot(ds, ORANGE, 6);
    if (!x.cal && !x.yo && !x.car) dot(ds, x.plan ? new Color("#ffffff", 0.45) : new Color("#ffffff", 0.12), 6);
    ds.addSpacer();
    if (i < 6) row.addSpacer();
  });
  w.addSpacer(12);
  const figs = w.addStack();
  figure(figs, "Muscu", s.muscu + "/" + s.target, GREEN); figs.addSpacer();
  figure(figs, "Yoga", s.yoga + "/7", PINK); figs.addSpacer();
  figure(figs, "Cardio", s.cardio + "/" + s.ctarget, ORANGE); figs.addSpacer();
  figure(figs, "Série yoga", s.streak + " j", PINK);
  w.addSpacer();
  nextLine(w, s);
  return w;
}
function small(s) {
  const w = base(); w.setPadding(14, 14, 14, 14);
  txt(w, "Body", 12, MUT);
  w.addSpacer(6);
  const h = w.addStack(); h.bottomAlignContent();
  txt(h, String(s.muscu), 34, W, true); txt(h, " / " + s.target, 14, MUT, true);
  txt(w, "séances muscu", 10, MUT);
  w.addSpacer(6);
  const r = w.addStack(); r.centerAlignContent(); dot(r, PINK, 6); r.addSpacer(4); txt(r, "yoga " + s.yoga + "/7 · série " + s.streak + " j", 10, W);
  w.addSpacer();
  if (s.next) { txt(w, NAMES[s.next.k], 11, W); txt(w, (dd(s.next.d, new Date()) === 0 ? "aujourd’hui " : JOURS[s.next.d.getDay()] + " ") + slot(s.next.d), 10, MUT); }
  return w;
}
function message(m) {
  const w = base(); w.setPadding(14, 16, 14, 16);
  txt(w, "Body", 13, W); w.addSpacer(6); const t = w.addText(m); t.font = Font.systemFont(11); t.textColor = MUT;
  return w;
}

// ---------- Lancement ----------
let widget;
try {
  const tk = await token();
  if (!tk) widget = message("Ouvre Scriptable et lance « Body widget » pour te connecter.");
  else {
    const s = stats(await loadData(tk));
    widget = config.widgetFamily === "small" ? small(s) : medium(s);
  }
} catch (e) {
  widget = message("Erreur : " + (e && e.message ? e.message : e));
  if (config.runsInApp) { const al = new Alert(); al.title = "Body widget"; al.message = "Erreur : " + (e && e.message ? e.message : e); al.addAction("OK"); await al.presentAlert(); }
}
if (config.runsInWidget) Script.setWidget(widget);
else await widget.presentMedium();
Script.complete();
