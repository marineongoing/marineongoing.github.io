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
const MOIS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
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
const W = "#ffffff", SOFT = new Color("#ffffff", 0.85), SHADOW = new Color("#7a2a00", 0.35);
const HAB = [["esc", "Escaliers"], ["pause", "Debout chaque heure"], ["marche", "Marche digestive"], ["pas", "7 000 pas"], ["prot", "Protéines"], ["lit", "Au lit 22h30"]];
async function auraImg(kind) {
  const fm = FileManager.local(), f = fm.joinPath(fm.cacheDirectory(), "body-aura-" + kind + "-v2.jpg");
  if (fm.fileExists(f)) return fm.readImage(f);
  try { const img = await new Request("https://marineongoing.github.io/body/aura-orange-" + kind + ".jpg?v=2").loadImage(); fm.writeImage(f, img); return img; } catch (e) { return null; }
}
async function base(kind) {
  const w = new ListWidget();
  const img = await auraImg(kind);
  if (img) w.backgroundImage = img; else w.backgroundColor = new Color("#ff7a2a");
  w.url = APP_URL;
  w.refreshAfterDate = new Date(Date.now() + 30 * 60 * 1000);
  return w;
}
function txt(st, s, size, color, weight) {
  const t = st.addText(s);
  t.font = weight === "light" ? Font.lightSystemFont(size) : weight === "bold" ? Font.semiboldSystemFont(size) : Font.mediumSystemFont(size);
  t.textColor = color instanceof Color ? color : new Color(color || W);
  t.shadowColor = SHADOW; t.shadowRadius = 2; t.shadowOffset = new Point(0, 1);
  t.lineLimit = 1; t.minimumScaleFactor = 0.7;
  return t;
}
function check(st, on) {
  const c = st.addStack(); c.size = new Size(12, 12); c.cornerRadius = 6;
  if (on) c.backgroundColor = Color.white(); else { c.borderColor = new Color("#ffffff", 0.9); c.borderWidth = 1.5; }
  return c;
}
function header(w, s) {
  const top = w.addStack(); top.centerAlignContent();
  txt(top, "Body", 15, W, "bold"); top.addSpacer();
  txt(top, "Phase " + s.phase + " · " + PHASES[s.phase - 1], 12, SOFT);
}
function nextLine(w, s, small) {
  if (!s.next) { txt(w, "Pas de séance programmée", 12, SOFT); return; }
  const n = s.next, diff = dd(n.d, new Date());
  const when = diff === 0 ? "aujourd’hui" : diff === 1 ? "demain" : JOURS[n.d.getDay()] + " " + n.d.getDate() + " " + MOIS[n.d.getMonth()];
  if (small) { txt(w, "Prochaine séance", 10, SOFT); txt(w, NAMES[n.k], 13, W, "bold"); txt(w, when + " · " + slot(n.d), 11, SOFT); return; }
  txt(w, "Prochaine séance programmée", 10, SOFT);
  txt(w, NAMES[n.k] + " · " + when + " · " + slot(n.d), 13, W, "bold");
}
async function medium(s, today) {
  const w = await base("medium"); w.setPadding(14, 16, 14, 16);
  header(w, s);
  w.addSpacer(10);
  const h = today || {};
  const grid = w.addStack(); grid.layoutHorizontally();
  [HAB.slice(0, 3), HAB.slice(3)].forEach((col, ci) => {
    const c = grid.addStack(); c.layoutVertically(); c.spacing = 5;
    col.forEach(([k, n]) => { const r = c.addStack(); r.centerAlignContent(); check(r, !!h[k]); r.addSpacer(6); txt(r, n, 12, W); });
    if (ci === 0) grid.addSpacer();
  });
  grid.addSpacer();
  w.addSpacer();
  nextLine(w, s);
  return w;
}
async function small(s, today) {
  const w = await base("small"); w.setPadding(12, 12, 12, 12);
  txt(w, "Body", 14, W, "bold");
  txt(w, "Phase " + s.phase + " · " + PHASES[s.phase - 1], 10, SOFT);
  w.addSpacer(6);
  const done = HAB.filter(([k]) => (today || {})[k]).length;
  const r = w.addStack(); r.bottomAlignContent(); txt(r, String(done), 26, W, "light"); txt(r, " / " + HAB.length + " habitudes", 11, SOFT);
  w.addSpacer();
  nextLine(w, s, true);
  return w;
}
async function message(m) {
  const w = await base("medium"); w.setPadding(14, 16, 14, 16);
  txt(w, "Body", 15, W, "bold"); w.addSpacer(6); const t = w.addText(m); t.font = Font.systemFont(12); t.textColor = W;
  return w;
}

// ---------- Lancement ----------
let widget;
try {
  const tk = await token();
  if (!tk) widget = await message("Ouvre Scriptable et lance « Body widget » pour te connecter.");
  else {
    const data = await loadData(tk), s = stats(data), today = (data.habits || {})[ymd(new Date())];
    widget = config.widgetFamily === "small" ? await small(s, today) : await medium(s, today);
  }
} catch (e) {
  widget = await message("Erreur : " + (e && e.message ? e.message : e));
  if (config.runsInApp) { const al = new Alert(); al.title = "Body widget"; al.message = "Erreur : " + (e && e.message ? e.message : e); al.addAction("OK"); await al.presentAlert(); }
}
if (config.runsInWidget) Script.setWidget(widget);
else await widget.presentMedium();
Script.complete();
