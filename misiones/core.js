// ===================== SECRET MISSIONS V4 — núcleo =====================
// Constantes, configuración editable, cálculos de saldos y reglas de visibilidad.
// Partidas en games/SM-<código>. Solo el celular del Game Master escribe el documento de la partida;
// cada jugador escribe su propio documento (solicitudes, compras, contadores, consultas de reglas).
// Saldos en dos partes para evitar choques: puntos = points (GM) + ptsSelf (jugador); créditos = credits (GM) + crSelf (jugador).

const MISSIONS = window.SM_MISSIONS, LEGACY = window.SM_LEGACY || [], V3CFG = window.SM_V3CFG || {};
// Textos del banco: primera letra en mayúscula y punto final.
const tidy = t => { t = String(t || "").trim(); if (!t) return t; t = t[0].toUpperCase() + t.slice(1); return /[.!?»)]$/.test(t) ? t : t + "."; };
const ACTIVITIES = (window.SM_ACTIVITIES || []).map(a => ({ ...a, instr: tidy(a.instr) })), MASTERS = (window.SM_MASTERS || []).map(m => ({ ...m, instr: tidy(m.instr) })), RULE_BANK = window.SM_RULES || [];
const GID = code => "SM-" + code;
const PEN_ABANDON = 25, START_CREDITS = 50;

// ---------- misiones ----------
const allMissions = g => MISSIONS.concat((g && g.custom) || []);
const mById = (g, id) => allMissions(g).find(m => m.id === id) || LEGACY.find(m => m.id === id);
const TYPE_LEGACY = { inf: "inf", prot: "prot", bonus: "bonus" };
const ptype = (g, id) => ((g && g.types) || {})[id] || (mById(g, id) || {}).ptype || "prot";
const TYPE_TXT = { inf: "🕶️ Infiltración", prot: "🛡️ Protegida", bonus: "⭐ Bonificación" };
const TYPE_HELP = {
  inf: "Si alguien la descubre con una acusación válida, se cancela y pierdes 50 puntos.",
  prot: "Aunque alguien la descubra, sigues con ella y no pierdes nada.",
  bonus: "Si la completas sin que nadie la descubra, ganas el bono de sigilo. Si la descubren, solo pierdes ese bono." };
const DIRECT_TXT = { prohibida: "No puedes pedir directamente la acción.", permitida: "Puedes pedirla directamente (sin revelar la misión).", bonificacion_indirecta: "Puedes pedirla, pero si lo logras de forma indirecta ganas +50." };
const missionCr = m => m.cr != null ? m.cr : Math.round(m.pts / 10);
const stealthOf = m => m.stealth != null ? m.stealth : (m.ptype === "bonus" ? 50 : 0);
const PHASES = { cualquiera: "Sin fase en especial", antes_juego: "Antes de un juego", cena: "Cena", juegos: "Juegos", despues_juego: "Después de un juego", transicion: "Transición", todos_sentados: "Todos sentados", actividad_actual: "Durante una actividad", final: "Final de la velada" };
const phaseOk = (g, m) => !m.phases || m.phases.includes("cualquiera") || m.phases.includes((g && g.phase) || "cualquiera");
const autoEligible = (g, m) => (!m.act || m.act.some(a => a.startsWith("automatica"))) && !(m.prereq && m.prereq.length) && phaseOk(g, m);

// ---------- saldos ----------
const totalPts = p => (p.points || 0) + (p.ptsSelf || 0);
const totalCr = p => Math.max(0, (p.credits || 0) + (p.crSelf == null ? START_CREDITS : p.crSelf));
const freeSwaps = p => 3 + (p.swapsBonus || 0) - (p.swapsUsed || 0);
const accLeft = p => 5 - (p.accUsed || 0) + (p.accRefund || 0);
const inst = m => m ? `${m.mid}@${m.at}` : "";
const fmtT = s => { s = Math.max(0, s); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return (h ? h + ":" + String(m).padStart(2, "0") : m) + ":" + String(s % 60).padStart(2, "0"); };
const secsLeft = (endsAt, now = Date.now()) => Math.max(0, Math.ceil((endsAt - now) / 1000));

// ---------- módulos y presets ----------
const MODULES = { secret: "Misiones secretas", acc: "Acusaciones", shop: "Black Market", act: "Activity Cards", master: "Master Cards", rules: "Moose Rules", events: "Eventos especiales" };
const MOD_DEFAULT = { secret: true, acc: true, shop: true, act: false, master: false, rules: false, events: true };
const PRESETS = {
  cena: { name: "Cena", mods: { ...MOD_DEFAULT } }, mesa: { name: "Juegos de mesa", mods: { ...MOD_DEFAULT } }, switch: { name: "Switch", mods: { ...MOD_DEFAULT } },
  jackbox: { name: "Jackbox", mods: { ...MOD_DEFAULT } }, convivencia: { name: "Convivencia", mods: { ...MOD_DEFAULT } },
  relajado: { name: "Modo relajado", mods: { secret: true, acc: false, shop: true, act: false, master: false, rules: false, events: false } },
  caos: { name: "Caos total", mods: { secret: true, acc: true, shop: true, act: true, master: true, rules: true, events: true } } };
const modOn = (g, k) => { const m = (g && g.mods) || MOD_DEFAULT; return m[k] == null ? MOD_DEFAULT[k] : !!m[k]; };
const modPaused = (g, k) => !!(((g && g.modPause) || {})[k]);
const modLive = (g, k) => modOn(g, k) && !modPaused(g, k); // activo y sin pausa: automatizaciones, compras y reportes
const gPaused = g => !!(g && g.gpause && g.gpause.on);
const frozenNow = g => gPaused(g) ? g.gpause.at : Date.now(); // los relojes se congelan durante la pausa global
const isClosing = g => g && g.status === "closing";
const canAct = g => g && g.status === "play" && !gPaused(g);

// ---------- configuración editable (valores iniciales de V3/V4) ----------
const DEFAULT_CFG = {
  catWeights: { 1: 30, 2: 25, 3: 20, 4: 10, 5: 15 }, coopWeights: { 2: 70, 3: 30 }, coopEvery: 20, specEvery: 25, inviteMins: 3,
  master: { mode: "auto", every: 15, mins: 10, max: 2, perPlayer: 1, grace: 30, reward: 0, vis: "permanent" },
  rules: { auto: true, every: 15, mins: 10, max: 2, overflow: "oldest", penalty: 25, grace: 30, vis: { mode: "limited", interval: 5, window: 15, scope: "individual" } },
  act: { reward: 50, penalty: 25 }, report: { penalty: 25, cooldown: 15 },
  end: { timeOn: false, minutes: 180, ptsOn: false, target: 2000, op: "or", policy: "manual" } };
const cfg = (g, path) => { const parts = path.split("."); let a = (g && g.cfg) || {}, b = DEFAULT_CFG; for (const p of parts) { a = a == null ? undefined : a[p]; b = b == null ? undefined : b[p]; } return a == null ? b : a; };

// ---------- tienda ----------
const POWERS = [
  { id: "inmunidad", name: "Inmunidad", price: 40, limit: 1, mod: "shop", desc: "Protege tu misión de infiltración actual contra una acusación correcta. Actívala antes de que te acusen; se gasta al protegerte." },
  { id: "doble", name: "Doble o nada", price: 60, limit: 1, mod: "shop", desc: "Duplica los puntos base de tu misión individual actual si la completas (no duplica créditos ni bonos). Si fracasa, pierdes 100." },
  { id: "segunda", name: "Segunda oportunidad", price: 15, limit: 0, mod: "shop", desc: "Cambia tu misión sin penalización y sin gastar uno de tus cambios gratis." },
  { id: "menu", name: "Menú secreto", price: 25, limit: 0, mod: "shop", desc: "Tu siguiente misión individual la eliges tú entre tres opciones." },
  { id: "rayosx", name: "Visión de rayos X", price: 35, limit: 1, mod: "shop", desc: "Revela la categoría (no el objetivo ni la protección) de la misión individual de otro jugador." },
  { id: "extra", name: "Misión extra", price: 45, limit: 1, mod: "shop", desc: "Te da una segunda misión individual al mismo tiempo (una sola vez)." },
  { id: "contrato", name: "Contrato secreto", price: 40, limit: 0, mod: "shop", desc: "Pide una cooperativa con el jugador que elijas (si acepta). Se cobra cuando se asigna." },
  { id: "interferencia", name: "Interferencia", price: 50, limit: 1, mod: "shop", desc: "Un rival al azar recibe otra misión individual, sin penalización (no si está validando)." },
  { id: "seguro", name: "Seguro de misión", price: 25, limit: 0, mod: "shop", desc: "Evita tu próxima penalización por abandonar una misión (cuando no era gratis)." },
  { id: "comodin", name: "Comodín", price: 60, limit: 1, mod: "shop", desc: "Recibes una misión especial exclusiva, si hay disponibles." },
  { id: "tiempo", name: "Tiempo extra", price: 15, limit: 0, mod: "shop", desc: "Añade 5 minutos a tu misión con temporizador que no haya expirado." },
  // V4
  { id: "randmaster", name: "Random Master", price: 30, limit: 0, mod: "master", desc: "Recibes un título público al azar (si hay plazas)." },
  { id: "choosemaster", name: "Choose Your Master", price: 60, limit: 0, mod: "master", desc: "Eliges tu título entre tres al azar." },
  { id: "mext", name: "Master Extension", price: 20, limit: 0, mod: "master", desc: "Añade 5 minutos a tu título." },
  { id: "mtransfer", name: "Master Transfer", price: 30, limit: 0, mod: "master", desc: "Pasa tu título a otro jugador que acepte." },
  { id: "mintel", name: "Master Intel", price: 20, limit: 0, mod: "master", desc: "Ves los títulos activos y sus instrucciones durante 30 segundos." },
  { id: "roulette", name: "Rule Roulette", price: 20, limit: 0, mod: "rules", desc: "Activa una regla global al azar." },
  { id: "selector", name: "Rule Selector", price: 35, limit: 0, mod: "rules", desc: "Eliges qué regla del banco se activa." },
  { id: "rulemaker", name: "Rule Maker", price: 60, limit: 0, mod: "rules", desc: "Escribes tu propia regla (duración y sanción). El Game Master la aprueba; si la rechaza, te devuelve los créditos. Tú también la obedeces." },
  { id: "breaker", name: "Rule Breaker", price: 40, limit: 0, mod: "rules", desc: "Elimina una regla activa." },
  { id: "shield", name: "Rule Shield", price: 25, limit: 0, mod: "rules", desc: "Evita tu próxima sanción por una regla o título público (no protege de acusaciones secretas)." },
  { id: "swap", name: "Rule Swap", price: 45, limit: 0, mod: "rules", desc: "Cambia una regla activa por otra al azar." },
  { id: "refresh", name: "Memory Refresh", price: 10, limit: 0, mod: "rules", desc: "Consulta ahora una regla oculta (sin esperar tu turno)." },
  { id: "classified", name: "Classified Access", price: 30, limit: 0, mod: "rules", desc: "Ves todas las reglas activas durante 30 segundos." },
  { id: "photo", name: "Photographic Memory", price: 50, limit: 0, mod: "rules", desc: "Ves todas las reglas activas durante 5 minutos." },
  { id: "reminder", name: "Public Reminder", price: 15, limit: 0, mod: "rules", desc: "Muestra una regla a todos durante la ventana de consulta." }
];
const BOX_PRIZES = [
  { id: "inmunidad", txt: "¡Una Inmunidad!", w: 20 }, { id: "cr50", txt: "¡50 créditos!", w: 15 }, { id: "especial", txt: "¡Una misión especial exclusiva!", w: 20 },
  { id: "pts100", txt: "¡100 puntos directos a la clasificación!", w: 15 }, { id: "nada", txt: "Nada. «La agencia agradece tu donación».", w: 10 }, { id: "segunda", txt: "¡Una Segunda oportunidad!", w: 20 } ];
const powerCfg = (g, id) => { const base = POWERS.find(p => p.id === id); const o = ((g && g.shop) || {})[id] || {}; return { ...base, price: o.price != null ? o.price : base.price, limit: o.limit != null ? o.limit : base.limit, off: !!o.off }; };
const BOX_PRICE = g => (g && g.boxPrice) || 30, BOX_MAX = g => (g && g.boxMax != null) ? g.boxMax : 2;
const boxW = (g, b) => { const o = (g && g.boxWeights) || {}; return o[b.id] != null ? o[b.id] : b.w; };
const shopAvail = (g, pw) => modLive(g, "shop") && (pw.mod === "shop" || modLive(g, pw.mod)) && !powerCfg(g, pw.id).off;

// ---------- eventos ----------
const EVENTS = {
  happy: { name: "Happy Hour", mins: 10, desc: "Doble de créditos por misiones completadas." },
  amnistia: { name: "Amnistía", mins: 0, desc: "Todos reciben un cambio de misión gratis adicional." },
  tregua: { name: "Tregua", mins: 15, desc: "No se pueden presentar acusaciones." },
  bf: { name: "Black Friday", mins: 10, desc: "50% de descuento en el Black Market." },
  lluvia: { name: "Lluvia de créditos", mins: 0, desc: "Todos reciben 30 créditos." },
  conjunta: { name: "Operación conjunta", mins: 0, desc: "Se activa una misión cooperativa sorpresa." },
  ultima: { name: "Última oportunidad", mins: 10, desc: "Las misiones completadas dan puntos adicionales." },
  regla: { name: "Regla sorpresa", mins: 0, desc: "Se activa una Moose Rule al azar." }
};
const evActiveAt = (g, type, t) => ((g && g.events) || []).find(e => e.type === type && e.at <= t && (e.until || 0) >= t);
const evNow = (g, type) => modOn(g, "events") && evActiveAt(g, type, Date.now());
const RANKS = list => { let last = null, r = 0; return list.map((p, i) => { const v = totalPts(p); if (v !== last) { r = i + 1; last = v; } return r; }); }; // empates comparten lugar
const priceNow = (g, id) => { const c = powerCfg(g, id); return evNow(g, "bf") ? Math.ceil(c.price / 2) : c.price; };

// ---------- reglas (Moose Rules) y visibilidad ----------
const VIS_TXT = { permanent: "Permanente", limited: "Consulta limitada", intermittent: "Intermitente", initial: "Solo al inicio", on_request: "Bajo solicitud" };
const activeRules = g => ((g && g.rules) || []).filter(r => r.state === "active");
const activeMasters = g => ((g && g.masters) || []).filter(x => x.state === "active");
const inGrace = (x, now) => now < (x.at || 0) + (x.grace || 0) * 1000;
// ¿Puede este jugador ver el texto de esta regla ahora? Devuelve también cuándo puede volver a consultar.
function ruleVis(g, me, r, isGM, now = Date.now()) {
  const v = r.vis || cfg(g, "rules.vis"), out = { show: false, canConsult: false, nextIn: 0, untilHide: 0, why: "" };
  if (isGM) return { ...out, show: true, why: "gm" };
  if (inGrace(r, now)) return { ...out, show: true, untilHide: Math.ceil(((r.at + r.grace * 1000) - now) / 1000), why: "grace" };
  if (r.publicUntil && r.publicUntil > now) return { ...out, show: true, untilHide: Math.ceil((r.publicUntil - now) / 1000), why: "public" };
  const grants = [((me.ruleGrant || {})[r.rid]), ((me.ruleGrant || {}).all), ((me.memGrant || {})[r.rid]), ((me.memGrant || {}).all)].filter(t => t && t > now);
  if (grants.length) return { ...out, show: true, untilHide: Math.ceil((Math.max(...grants) - now) / 1000), why: "grant" };
  const iv = (v.interval || 5) * 60000, win = (v.window || 15) * 1000;
  if (v.mode === "permanent") return { ...out, show: true, why: "perm" };
  if (v.mode === "initial") return { ...out, why: "initial" };
  if (v.mode === "on_request") return { ...out, why: "request" };
  const base = r.at + (r.grace || 0) * 1000;
  if (v.mode === "intermittent" || (v.mode === "limited" && v.scope === "global")) {
    const ph = (now - base) % iv; const open = ph < win;
    if (v.mode === "intermittent") return { ...out, show: open, untilHide: open ? Math.ceil((win - ph) / 1000) : 0, nextIn: open ? 0 : Math.ceil((iv - ph) / 1000), why: "inter" };
    const opened = (me.ruleViews || {})[r.rid]; const opensThisWindow = !!opened && opened >= now - ph;
    return { ...out, show: open && opensThisWindow, canConsult: open && !opensThisWindow, untilHide: open ? Math.ceil((win - ph) / 1000) : 0, nextIn: open ? 0 : Math.ceil((iv - ph) / 1000), why: "global" };
  }
  // consulta limitada individual: el enfriamiento empieza al abrir la consulta
  const last = (me.ruleViews || {})[r.rid];
  if (last && now - last < win) return { ...out, show: true, untilHide: Math.ceil((last + win - now) / 1000), nextIn: Math.ceil((last + iv - now) / 1000), why: "limited" };
  const ready = !last || now - last >= iv;
  return { ...out, canConsult: ready, nextIn: ready ? 0 : Math.ceil((last + iv - now) / 1000), why: "limited" };
}
const masterVisible = (g, me, x, isGM, now = Date.now()) => isGM || (x.vis || cfg(g, "master.vis")) === "permanent" || inGrace(x, now) || x.holder === me.id || ((me.masterIntel || 0) > now) || ((me.ruleGrant || {}).all > now);

// ---------- utilidades comunes ----------
const hpush = (p, e) => [...(p.hist || []), { at: Date.now(), ...e }];
const invActive = (p, pw) => (p.inv || []).filter(i => i.pw === pw && i.state !== "used" && !(p.gmUsed || []).includes(i.id));
const invItem = (p, pw, state) => invActive(p, pw).find(i => (state ? i.state === state : true));
const setCoop = (g, cid, patch) => (g.coops || []).map(c => c.cid === cid ? { ...c, ...patch } : c);
const setIn = (arr, key, id, patch) => (arr || []).map(x => x[key] === id ? { ...x, ...patch } : x);
const pendingReqs = p => (p.reqs || []).filter(r => !(p.res || {})[r.id]);
const activeCoop = (g, pid) => (g.coops || []).find(c => (c.state === "active" || c.state === "invite") && c.members.includes(pid));
const weightedPick = (items, w) => { const tot = items.reduce((s, x) => s + Math.max(0, w(x)), 0); if (tot <= 0) return items[rand(items.length)]; let r = rand(10000) / 10000 * tot; for (const x of items) { r -= Math.max(0, w(x)); if (r < 0) return x; } return items[items.length - 1]; };
const newPlayer = (name, bot) => ({ name: name.slice(0, 24), bot: !!bot, joinedAt: Date.now(), points: 0, ptsSelf: 0, credits: 0, crSelf: START_CREDITS, swapsUsed: 0, swapsBonus: 0, accUsed: 0, accRefund: 0,
  mission: null, mission2: null, special: null, hist: [], reqs: [], res: {}, coopCount: 0, inv: [], tx: [], gmUsed: [], prog: {}, chat: [], coopResp: [], ruleViews: {}, ruleGrant: {}, memGrant: {} });
const busy = new Set();
const once = (k, fn) => { if (busy.has(k)) return; busy.add(k); Promise.resolve().then(fn).catch(e => console.error(e)).finally(() => setTimeout(() => busy.delete(k), 4000)); };
