// ===================== SECRET MISSIONS v2 =====================
// Partidas en games/SM-<código> (mismo Firebase y mismas reglas que Reparto Secreto).
// El celular del Game Master dirige (asigna, valida, vence tiempos, procesa poderes).
// Cada jugador escribe solo su propio documento: solicitudes (reqs), compras, inventario y los campos *Self.
// Para evitar choques entre el GM y el jugador, los saldos se guardan en dos partes:
//   puntos = points (GM) + ptsSelf (jugador) · créditos = credits (GM) + crSelf (jugador, empieza en 50).
(() => {
const MISSIONS = window.SM_MISSIONS, DEFAULT_TYPES = window.SM_TYPES;
const GID = code => "SM-" + code;
const PEN_DISC = 50, PEN_ABANDON = 25, ACC_FULL = 100, ACC_HALF = 50, BONUS_EXTRA = 50, START_CREDITS = 50;
const allMissions = g => MISSIONS.concat((g && g.custom) || []);
const mById = (g, id) => allMissions(g).find(m => m.id === id);
const ptype = (g, id) => ((g && g.types) || {})[id] || (mById(g, id) || {}).ptype || DEFAULT_TYPES[id] || "prot";
const TYPE_TXT = { inf: "🕶️ Infiltración", prot: "🛡️ Protegida", bonus: "⭐ Bonificación" };
const TYPE_HELP = {
  inf: "Si alguien la descubre con una acusación válida, se cancela y pierdes 50 puntos.",
  prot: "Aunque alguien la descubra, sigues con ella y no pierdes nada.",
  bonus: "Si la completas sin que nadie la descubra, ganas 50 puntos extra. Si la descubren, solo pierdes ese extra." };
const credOf = pts => Math.round(pts / 10);
const fmtT = s => Math.max(0, Math.floor(s / 60)) + ":" + String(Math.max(0, s % 60)).padStart(2, "0");
const secsLeft = endsAt => Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
const RES_TXT = { completada: "Completada", descubierta: "Descubierta", cambiada: "Cambiada", abandonada: "Abandonada", cancelada: "Cancelada", expirada: "Tiempo agotado", interferida: "Cambiada por Interferencia",
  "acusación correcta": "Acusación correcta", "acusación incorrecta": "Acusación incorrecta", "acusación ambigua": "Acusación ambigua", ajuste: "Ajuste del Game Master", cómplice: "Cómplice involuntario", compra: "Compra", caja: "Caja misteriosa", evento: "Evento" };
const KIND_TXT = { ind: "Individual", ind2: "Misión extra", coop: "Cooperativa", spec: "Especial", acc: "Acusación", adj: "Ajuste", shop: "Black Market", evt: "Evento" };
const totalPts = p => (p.points || 0) + (p.ptsSelf || 0);
const totalCr = p => Math.max(0, (p.credits || 0) + (p.crSelf == null ? START_CREDITS : p.crSelf));
const freeSwaps = p => 3 + (p.swapsBonus || 0) - (p.swapsUsed || 0);
const accLeft = p => 5 - (p.accUsed || 0);
const inst = m => m ? `${m.mid}@${m.at}` : "";

// ---------- poderes ----------
const POWERS = [
  { id: "inmunidad", name: "Inmunidad", price: 40, strong: true, desc: "Protege tu misión de infiltración actual contra una acusación correcta. Actívala antes de que te acusen; se gasta al protegerte." },
  { id: "doble", name: "Doble o nada", price: 60, strong: true, desc: "Duplica los puntos de tu misión individual actual si la completas. Si la abandonas o te la cancelan por descubrimiento, pierdes 100 (en lugar de la penalización normal)." },
  { id: "segunda", name: "Segunda oportunidad", price: 15, desc: "Cambia tu misión sin penalización y sin gastar uno de tus cambios gratis." },
  { id: "menu", name: "Menú secreto", price: 25, desc: "Tu siguiente misión individual la eliges tú entre tres opciones al azar." },
  { id: "rayosx", name: "Visión de rayos X", price: 35, desc: "Revela la categoría temática (no el objetivo) de la misión individual de otro jugador." },
  { id: "extra", name: "Misión extra", price: 45, strong: true, desc: "Te da una segunda misión individual al mismo tiempo (una sola vez)." },
  { id: "contrato", name: "Contrato secreto", price: 40, strong: true, desc: "Pide una misión cooperativa con el jugador que elijas. Se cobra cuando se pueda asignar." },
  { id: "interferencia", name: "Interferencia", price: 50, strong: true, desc: "Un jugador al azar (no tú) recibe otra misión individual, sin penalización para él." },
  { id: "seguro", name: "Seguro de misión", price: 25, desc: "Evita tu próxima penalización por abandonar una misión (cuando no era gratis)." },
  { id: "comodin", name: "Comodín", price: 60, strong: true, desc: "Recibes una misión especial exclusiva, si hay disponibles." },
  { id: "tiempo", name: "Tiempo extra", price: 15, desc: "Añade 5 minutos a tu misión con temporizador (cooperativa o especial) que no haya expirado." }
];
const BOX_PRIZES = [
  { id: "inmunidad", txt: "¡Una Inmunidad!" }, { id: "cr50", txt: "¡50 créditos!" }, { id: "especial", txt: "¡Una misión especial exclusiva!" },
  { id: "pts100", txt: "¡100 puntos directos a la clasificación!" }, { id: "nada", txt: "Nada. «La agencia agradece tu donación»." }, { id: "segunda", txt: "¡Una Segunda oportunidad!" } ];
const powerCfg = (g, id) => { const base = POWERS.find(p => p.id === id); const o = ((g && g.shop) || {})[id] || {}; return { ...base, price: o.price != null ? o.price : base.price, limit: o.limit != null ? o.limit : (base.strong ? 1 : 0) }; };
const BOX_PRICE = g => (g && g.boxPrice) || 30;

// ---------- eventos ----------
const EVENTS = {
  happy: { name: "Happy Hour", mins: 10, desc: "Doble de créditos por misiones completadas." },
  amnistia: { name: "Amnistía", mins: 0, desc: "Todos reciben un cambio de misión gratis adicional." },
  tregua: { name: "Tregua", mins: 15, desc: "No se pueden presentar acusaciones." },
  bf: { name: "Black Friday", mins: 10, desc: "50% de descuento en el Black Market." },
  lluvia: { name: "Lluvia de créditos", mins: 0, desc: "Todos reciben 30 créditos." },
  conjunta: { name: "Operación conjunta", mins: 0, desc: "Se activa una misión cooperativa sorpresa." },
  ultima: { name: "Última oportunidad", mins: 10, desc: "Las misiones completadas dan puntos adicionales." }
};
const evActiveAt = (g, type, t) => ((g && g.events) || []).find(e => e.type === type && e.at <= t && (e.until || 0) >= t);
const evNow = (g, type) => evActiveAt(g, type, Date.now());
const priceNow = (g, id) => { const c = powerCfg(g, id); return evNow(g, "bf") ? Math.ceil(c.price / 2) : c.price; };

// ---------- identidad ----------
const URLQ = new URLSearchParams(location.search);
const AS = URLQ.get("as") && URLQ.get("code") ? { code: URLQ.get("code").toUpperCase(), pid: URLQ.get("as") } : null;
const myPlayer = () => AS || ls.get("sm-player");
const myHost = () => ls.get("sm-host");
const asLink = (code, pid) => location.pathname + "?code=" + encodeURIComponent(code) + "&as=" + encodeURIComponent(pid);

// ---------- ventanas ----------
function modal(title, body, buttons) {
  $$(".modal").forEach(x => x.remove());
  const d = document.createElement("div"); d.className = "modal"; d.setAttribute("role", "alertdialog");
  d.innerHTML = `<div class="box"><h2>${title}</h2><div class="mbody">${body}</div><div class="row end">${buttons.map((b, i) => `<button type="button" data-b="${i}" class="${b.primary ? "primary" : ""}">${b.label}</button>`).join("")}</div></div>`;
  $$("[data-b]", d).forEach(el => el.onclick = () => { const pick = $$("[data-pick]", d).find(x => x.checked); d.remove(); const f = buttons[+el.dataset.b].fn; if (f) f(pick && pick.value); setTimeout(() => window.dispatchEvent(new Event("sm-modal-closed")), 50); });
  document.body.appendChild(d);
}
const missionCard = (g, m, extra = "", opts = {}) => { const t = ptype(g, m.id);
  return `<div class="mcard ${m.type}"><div class="mhead"><span class="stamp">${m.type === "coop" ? "Cooperativa" : m.type === "spec" ? "Especial" : opts.slot === "ind2" ? "Misión extra" : "Individual"}</span><span class="pts">${m.pts} pts · ${credOf(m.pts)} cr</span></div>
  <h3>${esc(m.name)}</h3>${extra}<p class="obj">${esc(m.obj)}</p>
  <p class="meta"><b>${TYPE_TXT[t]}:</b> ${TYPE_HELP[t]}${opts.bonusLost ? " <b>(Ya perdiste el bono.)</b>" : ""}${m.when ? ` · Cuándo: ${esc(m.when)}` : ""}</p></div>`; };

// ---------- inputs que no se borran al refrescar ----------
const drafts = {};
function keepInputs(root, fn) {
  $$("[data-keep]", root).forEach(el => drafts[el.id] = el.value);
  const focus = document.activeElement && document.activeElement.id;
  const openD = $$("details[data-k]", root).filter(d => d.open).map(d => d.dataset.k);
  fn();
  $$("[data-keep]", root).forEach(el => { if (drafts[el.id] != null) el.value = drafts[el.id]; el.addEventListener("input", () => drafts[el.id] = el.value); el.addEventListener("change", () => drafts[el.id] = el.value); });
  $$("details[data-k]", root).forEach(d => { if (openD.includes(d.dataset.k)) d.open = true; });
  if (focus && $("#" + focus)) $("#" + focus).focus();
}

// ---------- navegación ----------
let unsubs = [];
const app = () => $("#app");
function go(fn, ...a) { unsubs.forEach(u => { try { u(); } catch (e) {} }); unsubs = []; window.scrollTo(0, 0); fn(...a); }
const demoNote = () => api.demo ? `<p class="demo">Modo de prueba: todo se guarda solo en este navegador.</p>` : "";
const newPlayer = (name, bot) => ({ name: name.slice(0, 24), bot: !!bot, joinedAt: Date.now(), points: 0, ptsSelf: 0, credits: 0, crSelf: START_CREDITS, swapsUsed: 0, swapsBonus: 0, accUsed: 0,
  mission: null, mission2: null, special: null, hist: [], reqs: [], res: {}, coopCount: 0, inv: [], tx: [], gmUsed: [] });

// ---------- inicio ----------
function home(msg) {
  const ps = myPlayer(), hs = myHost();
  app().innerHTML = `<div class="narrow">
    <div class="brand"><span class="eyebrow">Archivo confidencial · Friendsgiving</span><h1>Secret Missions</h1></div>
    ${demoNote()}
    ${ps ? `<button class="primary wide" id="back">Volver a mi expediente · ${esc(ps.code)}</button>` : ""}
    <form class="panel" id="join"><h2>Unirme a una operación</h2>
      <label>Código de la partida<input class="code" id="code" maxlength="4" autocomplete="off" autocapitalize="characters" placeholder="ABCD"></label>
      <p class="err" id="err">${esc(msg || "")}</p><button class="primary wide" type="submit">Entrar</button></form>
    <div class="panel"><h2>Soy el Game Master</h2>
      ${hs ? `<button class="wide" id="backHost">Volver a la partida ${esc(hs.code)}</button>` : ""}
      <form id="create" class="grid">
        <label>Tu nombre (también juegas)<input id="gmName" maxlength="24" placeholder="Tu nombre"></label>
        <label>PIN de Game Master (4 números)<input id="gmPin" type="tel" maxlength="4" inputmode="numeric" placeholder="Para recuperar tu panel"></label>
        <p class="err" id="cErr"></p><button class="wide" type="submit">Crear partida nueva</button></form>
      <details><summary>Recuperar mi panel en otro celular</summary>
        <form id="rec" class="row"><input id="rCode" maxlength="4" placeholder="Código" style="text-transform:uppercase;flex:1"><input id="rPin" type="tel" maxlength="4" placeholder="PIN" style="flex:1"><button type="submit">Recuperar</button></form><p class="err" id="rErr"></p></details>
    </div>
    <p class="muted small center"><a href="../">← Reparto Secreto</a></p></div>`;
  const b = $("#back"); if (b) b.onclick = () => go(mainView);
  const bh = $("#backHost"); if (bh) bh.onclick = () => go(mainView);
  $("#join").onsubmit = async e => { e.preventDefault(); const code = $("#code").value.trim().toUpperCase();
    if (code.length !== 4) return $("#err").textContent = "El código tiene 4 letras.";
    const g = await api.getGame(GID(code)).catch(() => null);
    if (!g || g.kind !== "sm") return $("#err").textContent = "No encontré esa partida.";
    go(joinView, code); };
  $("#create").onsubmit = async e => { e.preventDefault(); const name = $("#gmName").value.trim(), pin = $("#gmPin").value.trim();
    if (!name) return $("#cErr").textContent = "Escribe tu nombre.";
    if (!/^\d{4}$/.test(pin)) return $("#cErr").textContent = "El PIN son 4 números.";
    let code; for (let i = 0; i < 8; i++) { code = newCode(); if (!(await api.getGame(GID(code)))) break; }
    await api.createGame(GID(code), { kind: "sm", v: 2, hostPin: pin, createdAt: Date.now(), status: "lobby", autoAssign: true, paused: false, coopAuto: true, coopEvery: 25,
      used: [], custom: [], coops: [], types: {}, shop: {}, boxPrice: 30, events: [], discovered: [], bonusLost: [], accomplice: { pts: 100, cr: 10 }, ultimaPts: 100, interfered: [] });
    const pid = await api.addPlayer(GID(code), newPlayer(name));
    await api.updateGame(GID(code), { gmPid: pid });
    ls.set("sm-host", { code }); ls.set("sm-player", { code, pid }); go(mainView); };
  $("#rec").onsubmit = async e => { e.preventDefault(); const code = $("#rCode").value.trim().toUpperCase(), pin = $("#rPin").value.trim();
    const g = await api.getGame(GID(code)).catch(() => null);
    if (!g || g.kind !== "sm" || g.hostPin !== pin) return $("#rErr").textContent = "El código o el PIN no coinciden.";
    ls.set("sm-host", { code }); if (g.gmPid) ls.set("sm-player", { code, pid: g.gmPid }); go(mainView); };
}

async function joinView(code) {
  const players = (await api.listPlayers(GID(code)).catch(() => [])).filter(p => !p.bot).sort((a, b) => a.joinedAt - b.joinedAt);
  app().innerHTML = `<div class="narrow"><button class="ghost" id="back">← Volver</button>
    <div class="brand"><span class="eyebrow">Operación ${esc(code)}</span><h1>¿Quién eres?</h1></div>
    ${players.length ? `<div class="panel"><h2>¿Ya estabas dentro?</h2><p class="muted small">Toca tu nombre para volver a tu expediente.</p><div class="names">${players.map(p => `<button type="button" data-pid="${esc(p.id)}">${esc(p.name)}</button>`).join("")}</div></div>` : ""}
    <form class="panel" id="f"><h2>Soy nuevo</h2><label>Tu nombre<input id="name" maxlength="24" placeholder="Como te conocen"></label><p class="err" id="err"></p><button class="primary wide" type="submit">Entrar</button></form></div>`;
  $("#back").onclick = () => go(home);
  $$("[data-pid]").forEach(b => b.onclick = () => { ls.set("sm-player", { code, pid: b.dataset.pid }); go(mainView); });
  $("#f").onsubmit = async e => { e.preventDefault(); const name = $("#name").value.trim(); if (!name) return $("#err").textContent = "Escribe tu nombre.";
    const now = await api.listPlayers(GID(code)); if (now.some(p => norm(p.name) === norm(name))) return $("#err").textContent = "Ese nombre ya está. Si eres tú, tócalo arriba.";
    const pid = await api.addPlayer(GID(code), newPlayer(name)); ls.set("sm-player", { code, pid }); go(mainView); };
}

// ---------- utilidades de partida ----------
const busy = new Set();
const once = (k, fn) => { if (busy.has(k)) return; busy.add(k); Promise.resolve().then(fn).catch(e => console.error(e)).finally(() => setTimeout(() => busy.delete(k), 4000)); };
const activeCoop = (g, pid) => (g.coops || []).find(c => c.state === "active" && c.members.includes(pid));
const hpush = (p, e) => [...(p.hist || []), { at: Date.now(), ...e }];
const invActive = (p, pw) => (p.inv || []).filter(i => i.pw === pw && i.state !== "used" && !(p.gmUsed || []).includes(i.id));
const invItem = (p, pw, state) => invActive(p, pw).find(i => (state ? i.state === state : true));
const setCoop = (g, cid, patch) => (g.coops || []).map(c => c.cid === cid ? { ...c, ...patch } : c);
const pendingReqs = p => (p.reqs || []).filter(r => !(p.res || {})[r.id]);
function pickMissions(g, type, n, exclude = []) {
  const used = new Set([...(g.used || []), ...exclude]);
  return shuffle(allMissions(g).filter(m => m.type === type && !used.has(m.id))).slice(0, n);
}
async function startCoop(code, g, players, mid, memberIds) {
  const free = players.filter(p => !activeCoop(g, p.id) && !p.out);
  let m = mid ? mById(g, mid) : null;
  const size = memberIds && memberIds.length ? memberIds.length : null;
  if (!m) { const used = new Set(g.used || []); const pool = allMissions(g).filter(x => x.type === "coop" && !used.has(x.id) && (size ? x.size === size : x.size <= free.length)); if (!pool.length) return "No hay cooperativas disponibles o faltan jugadores libres."; m = pool[rand(pool.length)]; }
  const members = memberIds && memberIds.length ? memberIds : shuffle(free).sort((a, b) => (a.coopCount || 0) - (b.coopCount || 0)).slice(0, m.size).map(p => p.id);
  if (members.length < m.size) return `Esta cooperativa necesita ${m.size} jugadores libres.`;
  if (members.some(id => activeCoop(g, id))) return "Alguno de esos jugadores ya está en una cooperativa.";
  const order = shuffle(members), roles = {}; order.forEach((id, i) => roles[id] = i);
  const coop = { cid: rid(8), mid: m.id, members: order, roles, at: Date.now(), endsAt: Date.now() + (m.mins || 15) * 60000, state: "active" };
  const pt = {}; order.forEach(id => { const p = players.find(x => x.id === id); pt[id] = { coopCount: ((p && p.coopCount) || 0) + 1 }; });
  await api.batch(GID(code), { coops: [...(g.coops || []), coop], used: [...new Set([...(g.used || []), m.id])], lastCoopAt: Date.now() }, pt);
  return "";
}

// ---------- director (solo en el celular del Game Master) ----------
function director(code, g, players) {
  if (!g || g.status !== "play") return;
  const now = Date.now(), active = players.filter(p => !p.out);
  // 1. Misión individual (y menú secreto): para quien no tenga.
  if (g.autoAssign && !g.paused) {
    const exclude = [];
    active.filter(p => !p.mission && !p.menuOpts).forEach(p => {
      const menu = invItem(p, "menu", "active");
      const picks = pickMissions(g, "ind", menu ? 3 : 1, exclude); if (!picks.length) return; picks.forEach(m => exclude.push(m.id));
      once(`assign|${p.id}|${(p.hist || []).length}|${p.swapsUsed}`, () => api.batch(GID(code), { used: [...new Set([...(g.used || []), ...exclude])] },
        { [p.id]: menu ? { menuOpts: picks.map(m => m.id), gmUsed: [...(p.gmUsed || []), menu.id] } : { mission: { mid: picks[0].id, at: Date.now() } } }));
    });
    // Misión extra.
    active.filter(p => !p.mission2 && invItem(p, "extra", "active")).forEach(p => {
      const it = invItem(p, "extra", "active"), m = pickMissions(g, "ind", 1, exclude)[0]; if (!m) return; exclude.push(m.id);
      once(`extra|${it.id}`, () => api.batch(GID(code), { used: [...new Set([...(g.used || []), ...exclude])] }, { [p.id]: { mission2: { mid: m.id, at: Date.now() }, gmUsed: [...(p.gmUsed || []), it.id] } }));
    });
  }
  // Opciones del menú secreto no elegidas: se liberan.
  active.forEach(p => { if (p.menuRelease && p.menuRelease.length) once(`rel|${p.id}|${p.menuRelease.join()}`, () => api.batch(GID(code), { used: (g.used || []).filter(x => !p.menuRelease.includes(x)) }, { [p.id]: { menuRelease: [] } })); });
  // 2. Cooperativas y especiales vencidas.
  (g.coops || []).filter(c => c.state === "active" && c.endsAt < now).forEach(c => once(`coopexp|${c.cid}`, () => {
    const pt = {}; c.members.forEach(id => { const p = players.find(x => x.id === id); if (p) pt[id] = { hist: hpush(p, { mid: c.mid, kind: "coop", res: "expirada", pts: 0 }) }; });
    return api.batch(GID(code), { coops: setCoop(g, c.cid, { state: "expirada" }) }, pt);
  }));
  players.filter(p => p.special && p.special.endsAt < now).forEach(p => once(`specexp|${inst(p.special)}`, () => api.updatePlayer(GID(code), p.id, { special: null, hist: hpush(p, { mid: p.special.mid, kind: "spec", res: "expirada", pts: 0 }) })));
  // 3. Cooperativa automática.
  if (g.coopAuto && !g.paused && now - (g.lastCoopAt || g.startedAt || now) > (g.coopEvery || 25) * 60000) once(`autocoop|${g.lastCoopAt || 0}`, () => startCoop(code, g, active).then(err => { if (err) return api.updateGame(GID(code), { lastCoopAt: Date.now() }); }));
  // 4. Solicitudes automáticas (poderes y abandonos) y solicitudes que ya no aplican.
  players.forEach(p => pendingReqs(p).forEach(r => {
    if (r.t === "power") return once(`pw|${r.id}`, () => processPower(code, g, players, p, r));
    if (r.t === "abandon" && r.k === "coop") return once(`ab|${r.id}`, () => resolveReq(code, g, players, p, r, "ok"));
    if (r.t === "claim") {
      const stale = (r.k === "ind" && inst(p.mission) !== r.inst) || (r.k === "ind2" && inst(p.mission2) !== r.inst) || (r.k === "spec" && inst(p.special) !== r.inst) || (r.k === "coop" && !(g.coops || []).some(c => c.cid === r.cid && c.state === "active"));
      if (stale) once(`stale|${r.id}`, () => api.updatePlayer(GID(code), p.id, { res: { ...(p.res || {}), [r.id]: { ok: false, note: "Ya no aplicaba.", quiet: true } } }));
    }
  }));
}

// Poderes que necesitan al director.
async function processPower(code, g, players, p, r) {
  const done = (ok, note, extraP = {}, gp = null, more = {}) => api.batch(GID(code), gp, { [p.id]: { res: { ...(p.res || {}), [r.id]: { ok, note } }, ...extraP }, ...more });
  if (r.pw === "contrato") {
    const partner = players.find(x => x.id === r.partner);
    if (!partner) return done(false, "Ese jugador ya no está. No se cobró nada.");
    if (activeCoop(g, p.id) || activeCoop(g, partner.id)) return; // espera a que se liberen
    const err = await startCoop(code, g, players, null, [p.id, partner.id]);
    if (err) return; // sigue pendiente hasta que haya disponibilidad
    const fresh = await api.listPlayers(GID(code)); const me = fresh.find(x => x.id === p.id);
    return api.updatePlayer(GID(code), p.id, { credits: (me.credits || 0) - r.cost, res: { ...(me.res || {}), [r.id]: { ok: true, note: `Contrato secreto con ${partner.name}: −${r.cost} créditos.` } }, tx: [...(me.tx || []), { id: rid(8), at: Date.now(), what: "Contrato secreto (cobrado al asignarse)", cr: -r.cost }] });
  }
  if (r.pw === "interferencia") {
    const recent = (g.interfered || []).slice(-2);
    let pool = players.filter(x => x.id !== p.id && !x.out && x.mission && !pendingReqs(x).some(q => q.t === "claim" && q.k === "ind"));
    if (pool.some(x => !recent.includes(x.id))) pool = pool.filter(x => !recent.includes(x.id));
    if (!pool.length) return done(false, "No había a quién interferir. Te devolvimos los créditos.", { crSelf: (p.crSelf == null ? START_CREDITS : p.crSelf) + r.cost });
    const t = pool[rand(pool.length)];
    return done(true, "Interferencia aplicada a un agente al azar.", {}, { interfered: [...(g.interfered || []), t.id] },
      { [t.id]: { mission: null, hist: hpush(t, { mid: t.mission.mid, kind: "ind", res: "interferida", pts: 0 }), notes: [...(t.notes || []), { id: rid(6), txt: "Una Interferencia cambió tu misión individual. No pierdes nada." }] } });
  }
  if (r.pw === "comodin" || r.pw === "boxspec") {
    if (p.special) return; // espera a que termine la actual
    const m = pickMissions(g, "spec", 1)[0];
    if (!m) return done(false, r.pw === "comodin" ? "No quedan especiales. Te devolvimos los créditos." : "No quedan especiales.", r.pw === "comodin" ? { crSelf: (p.crSelf == null ? START_CREDITS : p.crSelf) + r.cost } : {});
    return done(true, "¡Misión especial asignada!", { special: { mid: m.id, at: Date.now(), endsAt: Date.now() + m.mins * 60000 } }, { used: [...new Set([...(g.used || []), m.id])] });
  }
  if (r.pw === "tiempocoop") {
    const c = (g.coops || []).find(x => x.cid === r.cid && x.state === "active");
    if (!c) return done(false, "La cooperativa ya terminó. Te devolvimos los créditos.", { crSelf: (p.crSelf == null ? START_CREDITS : p.crSelf) + r.cost });
    return done(true, "+5 minutos para la cooperativa.", {}, { coops: setCoop(g, c.cid, { endsAt: c.endsAt + 5 * 60000 }) });
  }
  return done(false, "Poder desconocido.");
}

// ---------- resolver solicitudes (Game Master) ----------
// decision: "ok" | "no" | (acusaciones) "wrong" | "ambig" | "hit:<slot>"
async function resolveReq(code, g, players, p, r, decision, accompliceId) {
  const P = id => players.find(x => x.id === id);
  const pt = {}, upd = (id, patch) => pt[id] = { ...(pt[id] || {}), ...patch };
  const cur = id => ({ ...P(id), ...(pt[id] || {}) });
  const addHist = (id, e) => upd(id, { hist: hpush(cur(id), e) });
  const addPts = (id, n) => upd(id, { points: (cur(id).points || 0) + n });
  const addCr = (id, n) => upd(id, { credits: (cur(id).credits || 0) + n });
  const consume = (id, itemId) => upd(id, { gmUsed: [...(cur(id).gmUsed || []), itemId] });
  const note = (id, txt) => upd(id, { notes: [...(cur(id).notes || []), { id: rid(6), txt }] });
  let gp = {};
  const markRes = (ok, n, status) => upd(p.id, { res: { ...(cur(p.id).res || {}), [r.id]: { ok, note: n || "", status: status || "" } } });
  const claimTime = r.at || Date.now();
  // Recompensa por completar (con eventos según la hora del reporte).
  const reward = (id, m, instKey, kind) => {
    let pts = m.pts, cr = credOf(m.pts), extra = [];
    const pl = cur(id);
    if (kind === "ind") { const dob = invItem(pl, "doble", "active"); if (dob && dob.inst === instKey) { pts *= 2; consume(id, dob.id); extra.push("Doble o nada ×2"); } }
    if (ptype(g, m.id) === "bonus" && !(g.bonusLost || []).includes(instKey)) { pts += BONUS_EXTRA; extra.push(`bono +${BONUS_EXTRA}`); }
    if (evActiveAt(g, "happy", claimTime)) { cr *= 2; extra.push("Happy Hour"); }
    const ul = evActiveAt(g, "ultima", claimTime); if (ul) { pts += ul.amount || g.ultimaPts || 100; extra.push("Última oportunidad"); }
    addPts(id, pts); addCr(id, cr); addHist(id, { mid: m.id, kind, res: "completada", pts, cr, note: extra.join(", ") });
    return { pts, cr };
  };
  // Acusaciones pendientes sobre esta misión presentadas DESPUÉS del reporte: ya no aplican.
  const voidLaterAcc = instKey => players.forEach(q => pendingReqs(q).filter(x => x.t === "acc" && x.at > claimTime && (x.snap || []).some(s => s.inst === instKey)).forEach(x => {
    if (!(pt[q.id] && pt[q.id].res && pt[q.id].res[x.id])) upd(q.id, { res: { ...(cur(q.id).res || {}), [x.id]: { ok: false, note: "Esa misión ya se había reportado como completada antes de tu acusación. No gastas puntos.", status: "void" } } });
  }));
  const accomplice = () => { if (!accompliceId) return ""; const a = g.accomplice || { pts: 100, cr: 10 }; addPts(accompliceId, a.pts); addCr(accompliceId, a.cr); addHist(accompliceId, { kind: "adj", res: "cómplice", pts: a.pts, cr: a.cr }); note(accompliceId, `Sin saberlo ayudaste a completar una misión secreta: +${a.pts} puntos y +${a.cr} créditos.`); return ` Cómplice: ${P(accompliceId).name}.`; };
  const coopEnd = (c, state, penal) => { gp.coops = setCoop(g, c.cid, { state }); c.members.forEach(id => { if (!P(id)) return; if (penal && penal[id] != null) { addPts(id, -penal[id]); addHist(id, { mid: c.mid, kind: "coop", res: state, pts: -penal[id] }); } else addHist(id, { mid: c.mid, kind: "coop", res: "cancelada", pts: 0 }); }); };

  if (r.t === "claim") {
    if (decision === "no") markRes(false, "El Game Master la rechazó. Tu misión sigue activa.");
    else if (r.k === "ind" || r.k === "ind2" || r.k === "spec") {
      const slot = r.k === "ind" ? "mission" : r.k === "ind2" ? "mission2" : "special", cm = cur(p.id)[slot];
      if (inst(cm) !== r.inst) markRes(false, "Ya no aplicaba.");
      else { const m = mById(g, cm.mid), k = r.k === "spec" ? "spec" : "ind"; const w = reward(p.id, m, r.inst, k); upd(p.id, { [slot]: null }); voidLaterAcc(r.inst); markRes(true, `+${w.pts} puntos y +${w.cr} créditos.${accomplice()}`); }
    } else if (r.k === "coop") {
      const c = (g.coops || []).find(x => x.cid === r.cid); const m = c && mById(g, c.mid);
      if (!c || c.state !== "active") markRes(false, "Ya no aplicaba.");
      else { gp.coops = setCoop(g, c.cid, { state: "completada" }); c.members.forEach(id => { if (P(id)) reward(id, m, c.cid, "coop"); }); voidLaterAcc(c.cid); markRes(true, `Cooperativa aprobada para todos.${accomplice()}`); }
    }
  }
  else if (r.t === "abandon" && r.k === "coop") {
    const c = (g.coops || []).find(x => x.cid === r.cid);
    if (!c || c.state !== "active") markRes(false, "Ya no aplicaba.");
    else { const ins = invItem(cur(p.id), "seguro"); let pen = PEN_ABANDON; if (ins) { consume(p.id, ins.id); pen = 0; } coopEnd(c, "abandonada", { [p.id]: pen }); markRes(true, pen ? `−${pen} puntos.` : "Tu Seguro de misión evitó la penalización."); }
  }
  else if (r.t === "acc") {
    const T = P(r.target);
    if (decision === "wrong" || decision === "ambig" || !T) { addHist(p.id, { kind: "acc", res: decision === "ambig" ? "acusación ambigua" : "acusación incorrecta", pts: 0, target: r.target, text: r.text }); markRes(false, decision === "ambig" ? "Demasiado ambigua: no cuenta. Gastaste un intento, sin penalización." : "Incorrecta. Gastaste un intento, sin penalización.", "bad"); }
    else {
      const slot = decision.split(":")[1], s = (r.snap || []).find(x => x.slot === slot);
      const already = s && (g.discovered || []).includes(s.inst);
      const stillActive = s && (slot === "coop" ? (g.coops || []).some(c => c.cid === s.inst && c.state === "active") : inst(T[slot === "ind" ? "mission" : slot === "ind2" ? "mission2" : "special"]) === s.inst);
      if (!s || already || !stillActive) { addHist(p.id, { kind: "acc", res: "acusación incorrecta", pts: 0, target: r.target, text: r.text, note: already ? "ya había sido descubierta" : "ya no estaba activa" }); markRes(false, already ? "Acertaste, pero alguien la descubrió antes. Gastaste un intento, sin penalización." : "Esa misión ya no estaba activa. Gastaste un intento, sin penalización.", "late"); }
      else {
        const t = ptype(g, s.mid); gp.discovered = [...(g.discovered || []), s.inst];
        const imm = invItem(T, "inmunidad", "active");
        const immOk = t === "inf" && imm && imm.inst === s.inst && (imm.at || 0) < r.at;
        let accPts = ACC_HALF, msgT = "";
        if (t === "inf" && !immOk) {
          accPts = ACC_FULL;
          const dob = invItem(T, "doble", "active"); const doblePen = slot === "ind" && dob && dob.inst === s.inst;
          const pen = doblePen ? 100 : PEN_DISC; if (doblePen) consume(T.id, dob.id);
          if (slot === "coop") { const c = (g.coops || []).find(x => x.cid === s.inst); coopEnd(c, "descubierta", { [T.id]: pen }); msgT = `Descubrieron tu misión cooperativa «${mById(g, s.mid).name}»: se canceló y pierdes ${pen} puntos.`; }
          else { const field = slot === "ind" ? "mission" : slot === "ind2" ? "mission2" : "special"; addPts(T.id, -pen); addHist(T.id, { mid: s.mid, kind: slot === "spec" ? "spec" : "ind", res: "descubierta", pts: -pen }); upd(T.id, { [field]: null }); msgT = `Descubrieron tu misión «${mById(g, s.mid).name}»: se canceló y pierdes ${pen} puntos.`; }
        } else if (immOk) { consume(T.id, imm.id); msgT = "Tu Inmunidad te protegió de una acusación correcta. Sigues con tu misión."; }
        else if (t === "bonus") { gp.bonusLost = [...(g.bonusLost || []), s.inst]; msgT = `Descubrieron tu misión «${mById(g, s.mid).name}». Puedes seguir, pero pierdes el bono de ${BONUS_EXTRA}.`; }
        if (msgT) note(T.id, msgT);
        const accCr = credOf(accPts) ; addPts(p.id, accPts); addCr(p.id, accCr);
        addHist(p.id, { kind: "acc", res: "acusación correcta", pts: accPts, cr: accCr, target: r.target, text: r.text });
        markRes(true, `¡Acertaste! +${accPts} puntos y +${accCr} créditos.`, "ok");
      }
    }
  }
  await api.batch(GID(code), Object.keys(gp).length ? gp : null, pt);
}

// ---------- vista principal ----------
function mainView() {
  const ps = myPlayer(); if (!ps) return go(home);
  const code = ps.code, hs = myHost(), isGM = !AS && hs && hs.code === code;
  let g = null, players = [], me = null, ld = { g: false, p: false }, tab = (isGM && ls.get("sm-tab")) || "me", showPts = false;
  const render = () => {
    if (!ld.g || !ld.p) return;
    if (!g) { if (!AS) ls.set("sm-player", null); return go(home, "Esa partida ya no existe."); }
    me = players.find(p => p.id === ps.pid);
    if (!me) { if (!AS) ls.set("sm-player", null); return go(home, "Ya no estás en esa partida."); }
    keepInputs(app(), () => {
      app().innerHTML = `<div class="narrow">
        <div class="topbar"><button class="ghost" id="home">← Inicio</button><span class="eyebrow">Operación ${esc(code)}</span></div>
        ${AS ? `<p class="botnote">🤖 Estás jugando como <b>${esc(me.name)}</b> (simulador).</p>` : ""}
        ${demoNote()}${eventsBanner()}
        ${isGM ? `<div class="tabs"><button type="button" data-tab="me" class="${tab === "me" ? "on" : ""}">Mi expediente</button><button type="button" data-tab="gm" class="${tab === "gm" ? "on" : ""}">Game Master${pendingCount() ? ` · ${pendingCount()}` : ""}</button></div>` : ""}
        ${g.status === "done" ? resultsHTML() : tab === "gm" && isGM ? gmHTML() : playerHTML()}
      </div>`;
    });
    $("#home").onclick = () => go(home);
    $$("[data-tab]").forEach(b => b.onclick = () => { tab = b.dataset.tab; ls.set("sm-tab", tab); render(); });
    if (g.status !== "done") { if (tab === "gm" && isGM) bindGM(); else bindPlayer(); }
    const ro = $("#reopen"); if (ro) ro.onclick = () => api.updateGame(GID(code), { status: "play" });
    notify();
  };
  const pendingCount = () => players.reduce((n, p) => n + pendingReqs(p).filter(r => r.t === "claim" || r.t === "acc").length, 0);
  const myCoop = () => activeCoop(g, me.id);
  const pendingClaim = k => pendingReqs(me).find(r => r.t === "claim" && r.k === k);
  const nameOf = id => (players.find(p => p.id === id) || {}).name || "?";
  function eventsBanner() {
    const act = (g.events || []).filter(e => e.until && e.until > Date.now());
    return act.length ? `<div class="events">${act.map(e => `<span>⚡ <b>${esc(EVENTS[e.type].name)}</b> · ${esc(EVENTS[e.type].desc)} <span class="timer" data-ends="${e.until}">${fmtT(secsLeft(e.until))}</span></span>`).join("")}</div>` : "";
  }

  // ----- jugador -----
  function playerHTML() {
    if (g.status === "lobby") return `<div class="panel"><h2>Agente ${esc(me.name)}</h2><div class="wait"><div class="pulse"></div><p>Esperando a que el Game Master inicie la operación…</p></div>
      <p class="muted small">Dentro: ${players.map(p => esc(p.name)).join(", ")}</p></div>`;
    if (me.out) return `<div class="panel"><h2>Fuera de la operación</h2></div>`;
    const c = myCoop(), cm = c && mById(g, c.mid), s = me.special && mById(g, me.special.mid);
    const pendTxt = k => pendingClaim(k) ? `<p class="pending">⏳ Esperando al Game Master…</p>` : "";
    const indSection = (slot, title) => { const mm = me[slot], m = mm && mById(g, mm.mid), k = slot === "mission" ? "ind" : "ind2";
      if (!m) return slot === "mission" ? `<section class="panel"><h2>${title}</h2>${me.menuOpts ? menuHTML() : `<p class="muted">${g.paused || !g.autoAssign ? "Sin misión por ahora: la asignación está en pausa." : "Recibiendo tu siguiente misión…"}</p>`}</section>` : "";
      const dob = slot === "mission" && invItem(me, "doble", "active"), imm = invItem(me, "inmunidad", "active");
      return `<section class="panel"><div class="phead"><h2>${title}</h2></div>${missionCard(g, m, "", { slot: k, bonusLost: (g.bonusLost || []).includes(inst(mm)) })}
        ${dob && dob.inst === inst(mm) ? `<p class="pwon">🎲 Doble o nada activo en esta misión.</p>` : ""}${imm && imm.inst === inst(mm) ? `<p class="pwon">🛡️ Inmunidad activa en esta misión.</p>` : ""}
        ${pendTxt(k)}<div class="row"><button type="button" class="primary" data-act="claim-${k}" ${pendingClaim(k) ? "disabled" : ""}>✅ La completé</button>
        <button type="button" class="ghost" data-act="swap-${k}">${k === "ind" ? "🔄 Cambiar misión" : "Abandonar"}</button></div></section>`; };
    const accs = (me.reqs || []).filter(r => r.t === "acc");
    return `
      <div class="stats"><div><b>${totalPts(me)}</b><span>puntos</span></div><div><b>${totalCr(me)}</b><span>créditos</span></div><div><b>${freeSwaps(me)}</b><span>cambios gratis</span></div><div><b>${accLeft(me)}</b><span>acusaciones</span></div></div>
      ${indSection("mission", "Misión individual")}${indSection("mission2", "Misión extra")}
      ${c ? `<section class="panel coop"><div class="phead"><h2>Misión cooperativa</h2><span class="timer" data-ends="${c.endsAt}">${fmtT(secsLeft(c.endsAt))}</span></div>
        ${missionCard(g, cm, `<p class="partners">Con: <b>${c.members.filter(id => id !== me.id).map(id => esc(nameOf(id))).join(" y ")}</b></p><p class="role"><b>Tu parte (${"ABC"[c.roles[me.id]]}):</b> ${esc(cm.roles[c.roles[me.id]])}</p>`, { bonusLost: (g.bonusLost || []).includes(c.cid) })}
        <p class="muted small">Tus compañeros tienen otras instrucciones. Tu misión individual sigue activa.</p>${pendTxt("coop")}
        <div class="row"><button type="button" class="primary" data-act="claim-coop" ${pendingClaim("coop") ? "disabled" : ""}>✅ La completamos</button>
          <button type="button" class="ghost" data-act="abandon-coop">Abandonar (−${PEN_ABANDON})</button></div></section>` : ""}
      ${s ? `<section class="panel spec"><div class="phead"><h2>Misión especial</h2><span class="timer" data-ends="${me.special.endsAt}">${fmtT(secsLeft(me.special.endsAt))}</span></div>
        ${missionCard(g, s, "", { bonusLost: (g.bonusLost || []).includes(inst(me.special)) })}${pendTxt("spec")}<div class="row"><button type="button" class="primary" data-act="claim-spec" ${pendingClaim("spec") ? "disabled" : ""}>✅ La completé</button></div></section>` : ""}
      <section class="panel"><div class="phead"><h2>🔎 Presentar acusación</h2><span class="muted small">${accLeft(me)} de 5</span></div>
        ${evNow(g, "tregua") ? `<p class="pending">🕊️ Tregua: ahora no se pueden presentar acusaciones.</p>` : `
        <p class="muted small">Hay que adivinar el <b>objetivo</b>, no basta con «está haciendo una misión». Acierto: +100 (o +50 si su misión es protegida o de bonificación). Fallo: sin penalización, pero gastas un intento. El acusado no sabe quién lo acusó.</p>
        <label>Sospechoso<select id="accT" data-keep><option value="">Elige…</option>${players.filter(p => p.id !== me.id && !p.out).map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join("")}</select></label>
        <label>¿Cuál crees que es su misión?<textarea id="accX" data-keep rows="2" maxlength="200" placeholder="Ej. Quiere conseguir que alguien diga «pingüino»"></textarea></label>
        <label>¿Qué comportamiento te hizo sospechar?<textarea id="accW" data-keep rows="2" maxlength="200" placeholder="Ej. Lleva rato hablando de animales del polo sur"></textarea></label>
        <button type="button" data-act="accuse" ${accLeft(me) > 0 ? "" : "disabled"}>Enviar acusación</button>`}
        ${accs.length ? `<ul class="hist">${accs.slice().reverse().map(r => { const v = (me.res || {})[r.id]; return `<li><span>Contra ${esc(nameOf(r.target))}: «${esc(r.text)}»</span><span class="${v ? (v.ok ? "plus" : "") : "pend"}">${v ? (v.ok ? "Correcta" : v.status === "void" ? "No aplicó" : "No acertada") : "⏳ En revisión"}</span></li>`; }).join("")}</ul>` : ""}
      </section>
      <details class="panel" data-k="shop"><summary>🛒 Black Market · ${totalCr(me)} créditos</summary>${shopHTML()}</details>
      <details class="panel" data-k="inv"><summary>🎒 Inventario · ${(me.inv || []).filter(i => i.state !== "used" && !(me.gmUsed || []).includes(i.id)).length}</summary>${invHTML()}</details>
      <details class="panel" data-k="hist"><summary>Mi historial</summary>${histHTML(me)}${(me.tx || []).length ? `<h3>Movimientos de créditos</h3><ul class="hist">${me.tx.slice().reverse().map(t => `<li><span>${esc(t.what)}</span><span class="${t.cr > 0 ? "plus" : "minus"}">${t.cr > 0 ? "+" : ""}${t.cr} cr</span></li>`).join("")}</ul>` : ""}</details>`;
  }
  function menuHTML() {
    return `<p><b>🍽️ Menú secreto:</b> elige tu siguiente misión.</p>${me.menuOpts.map(id => { const m = mById(g, id); return `<label class="check menuopt"><input type="radio" name="menu" value="${esc(id)}"><span><b>${esc(m.name)}</b> (${m.pts} pts · ${TYPE_TXT[ptype(g, id)]})<br><span class="small">${esc(m.obj)}</span></span></label>`; }).join("")}<button type="button" class="primary" data-act="menu-pick">Elegir esta misión</button>`;
  }
  function shopHTML() {
    const bf = evNow(g, "bf");
    return `${bf ? `<p class="pwon">🏷️ Black Friday: 50% de descuento.</p>` : ""}<p class="muted small">Los créditos solo sirven aquí; no cuentan para la clasificación. Los poderes fuertes (★) se pueden comprar una vez por partida.</p>
      <ul class="shop">${POWERS.map(pw => { const c = powerCfg(g, pw.id), price = priceNow(g, pw.id), bought = (me.tx || []).filter(t => t.pw === pw.id && t.type === "buy").length, limited = c.limit && bought >= c.limit;
        return `<li><div><b>${c.strong ? "★ " : ""}${esc(pw.name)}</b> <span class="price">${price} cr${bf ? ` <s>${c.price}</s>` : ""}</span><p class="small muted">${esc(pw.desc)}</p></div><button type="button" data-buy="${pw.id}" ${limited || totalCr(me) < price ? "disabled" : ""}>${limited ? "Ya lo compraste" : "Comprar"}</button></li>`; }).join("")}
        <li><div><b>🎁 Caja misteriosa</b> <span class="price">${BOX_PRICE(g)} cr</span><p class="small muted">Premio al azar: Inmunidad, 50 créditos, misión especial, 100 puntos, Segunda oportunidad… o nada.</p></div><button type="button" data-buy="box" ${totalCr(me) < BOX_PRICE(g) ? "disabled" : ""}>Abrir</button></li></ul>`;
  }
  function invHTML() {
    const items = (me.inv || []).filter(i => i.state !== "used" && !(me.gmUsed || []).includes(i.id));
    if (!items.length) return `<p class="muted small">No tienes poderes. Cómpralos en el Black Market.</p>`;
    return `<ul class="shop">${items.map(i => { const pw = POWERS.find(x => x.id === i.pw);
      const st = i.state === "active" ? `<span class="pwon">Activo</span>` : "";
      let btn = "";
      if (i.state !== "active") {
        if (["inmunidad", "doble"].includes(i.pw)) btn = me.mission ? `<button type="button" data-use="${i.id}">Activar en mi misión actual</button>` : `<span class="small muted">Necesitas una misión individual activa.</span>`;
        if (i.pw === "segunda") btn = `<span class="small muted">Se ofrece al cambiar de misión.</span>`;
        if (i.pw === "seguro") btn = `<span class="small muted">Se aplica solo en tu próximo abandono con penalización.</span>`;
        if (["menu", "extra"].includes(i.pw)) btn = `<button type="button" data-use="${i.id}">Usar</button>`;
        if (i.pw === "rayosx") btn = `<div class="row"><select id="rx-${i.id}">${players.filter(p => p.id !== me.id && p.mission).map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join("")}</select><button type="button" data-use="${i.id}">Ver categoría</button></div>`;
        if (i.pw === "tiempo") btn = (myCoop() || me.special) ? `<button type="button" data-use="${i.id}">+5 minutos</button>` : `<span class="small muted">Necesitas una cooperativa o especial activa.</span>`;
      }
      return `<li><div><b>${esc(pw.name)}</b> ${st}<p class="small muted">${esc(pw.desc)}</p></div>${btn}</li>`; }).join("")}</ul>`;
  }
  function histHTML(p) {
    const h = (p.hist || []).slice().reverse();
    if (!h.length) return `<p class="muted small">Todavía nada.</p>`;
    return `<ul class="hist">${h.map(e => { const m = e.mid && mById(g, e.mid); return `<li><span>${esc(KIND_TXT[e.kind] || "")}${m ? ` · ${esc(m.name)}` : e.target ? ` · contra ${esc(nameOf(e.target))}` : ""}${e.note ? ` · ${esc(e.note)}` : ""}</span><span class="${e.pts > 0 ? "plus" : e.pts < 0 ? "minus" : ""}">${esc(RES_TXT[e.res] || e.res)}${e.pts ? ` ${e.pts > 0 ? "+" : ""}${e.pts}` : ""}${e.cr ? ` · ${e.cr > 0 ? "+" : ""}${e.cr} cr` : ""}</span></li>`; }).join("")}</ul>`;
  }
  const crSelf = () => me.crSelf == null ? START_CREDITS : me.crSelf;
  const upMe = patch => api.updatePlayer(GID(code), me.id, patch);
  const req = patch => upMe({ reqs: [...(me.reqs || []), { id: rid(8), at: Date.now(), ...patch }] });
  function abandonInd(k) {
    const slot = k === "ind" ? "mission" : "mission2", mm = me[slot], m = mById(g, mm.mid);
    const seg = invItem(me, "segunda"), ins = invItem(me, "seguro"), dob = k === "ind" && invItem(me, "doble", "active"), dobOn = dob && dob.inst === inst(mm);
    const free = k === "ind" && freeSwaps(me) > 0;
    const doIt = (useSeg) => {
      const patch = { [slot]: null }; let pts = 0, res = "cambiada", inv = me.inv || [], noteTxt = "";
      if (useSeg) { inv = inv.map(i => i.id === seg.id ? { ...i, state: "used" } : i); noteTxt = "Segunda oportunidad"; }
      else if (dobOn) { pts = -100; res = "abandonada"; inv = inv.map(i => i.id === dob.id ? { ...i, state: "used" } : i); noteTxt = "Doble o nada perdido"; }
      else if (free) { patch.swapsUsed = (me.swapsUsed || 0) + 1; }
      else if (ins) { inv = inv.map(i => i.id === ins.id ? { ...i, state: "used" } : i); res = "abandonada"; noteTxt = "Seguro de misión"; }
      else { pts = -PEN_ABANDON; res = "abandonada"; }
      if (dobOn && !useSeg) {} // ya contado
      patch.inv = inv; if (pts) patch.ptsSelf = (me.ptsSelf || 0) + pts;
      patch.hist = hpush(me, { mid: m.id, kind: k, res, pts, note: noteTxt });
      upMe(patch);
    };
    const cost = dobOn ? "pierdes 100 puntos (Doble o nada)" : free ? `usas uno de tus ${freeSwaps(me)} cambios gratis` : ins ? "tu Seguro de misión evita la penalización" : `pierdes ${PEN_ABANDON} puntos`;
    const btns = [{ label: "Cancelar" }];
    if (seg && !dobOn) btns.push({ label: "Usar Segunda oportunidad", fn: () => doIt(true) });
    btns.push({ label: k === "ind" ? "Cambiar" : "Abandonar", primary: true, fn: () => doIt(false) });
    modal(k === "ind" ? "¿Cambiar de misión?" : "¿Abandonar la misión extra?", `Si continúas, ${cost}.${seg && !dobOn ? " También puedes usar tu Segunda oportunidad (sin costo)." : ""}`, btns);
  }
  function buy(id) {
    if (id === "box") return modal("🎁 ¿Abrir una caja misteriosa?", `Cuesta ${BOX_PRICE(g)} créditos. El premio sale al azar.`, [{ label: "Cancelar" }, { label: "Abrir", primary: true, fn: openBox }]);
    const pw = powerCfg(g, id), price = priceNow(g, id);
    if (totalCr(me) < price) return toast("No te alcanzan los créditos");
    const bought = (me.tx || []).filter(t => t.pw === id && t.type === "buy").length;
    if (pw.limit && bought >= pw.limit) return toast("Ese poder solo se puede comprar una vez");
    const extraUI = id === "contrato" ? `<label>¿Con quién?<select id="ctP">${players.filter(p => p.id !== me.id && !p.out).map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join("")}</select></label>` : "";
    modal(`¿Comprar ${esc(pw.name)}?`, `<p>${esc(pw.desc)}</p><p><b>${price} créditos</b>${id === "contrato" ? " (se cobran cuando se asigne la cooperativa)" : ""}.</p>${extraUI}`, [{ label: "Cancelar" }, { label: "Comprar", primary: true, fn: () => {
      const iid = rid(8), txId = rid(8);
      if (id === "contrato") { if (!contractPartner) return toast("Elige con quién");
        return req({ t: "power", pw: "contrato", partner: contractPartner, cost: price }).then(() => upMe({ tx: [...(me.tx || []), { id: txId, at: Date.now(), type: "buy", pw: id, what: "Contrato secreto (pendiente de cobro)", cr: 0 }] })).then(() => toast("Contrato solicitado")); }
      const patch = { crSelf: crSelf() - price, tx: [...(me.tx || []), { id: txId, at: Date.now(), type: "buy", pw: id, what: `Compra: ${pw.name}`, cr: -price }] };
      if (id === "interferencia" || id === "comodin") return upMe(patch).then(() => req({ t: "power", pw: id, cost: price })).then(() => toast("Poder enviado"));
      patch.inv = [...(me.inv || []), { id: iid, pw: id, state: "owned", at: Date.now() }];
      upMe(patch).then(() => toast(`Compraste ${pw.name}`));
    } }]);
    const sel = $("#ctP"); if (sel) { contractPartner = sel.value; sel.onchange = () => contractPartner = sel.value; }
  }
  let contractPartner = null;
  function openBox() {
    const price = BOX_PRICE(g); if (totalCr(me) < price) return toast("No te alcanzan los créditos");
    const weights = g.boxWeights || {}, pool = BOX_PRIZES.flatMap(b => Array(Math.max(0, weights[b.id] == null ? 1 : weights[b.id])).fill(b));
    let prize = pool[rand(pool.length)] || BOX_PRIZES[4];
    const immBought = (me.tx || []).some(t => t.pw === "inmunidad" && (t.type === "buy" || t.type === "box"));
    if (prize.id === "inmunidad" && immBought) prize = BOX_PRIZES[5]; // ya tuvo su Inmunidad: se cambia por Segunda oportunidad
    const tx = [...(me.tx || []), { id: rid(8), at: Date.now(), type: "box", pw: prize.id === "inmunidad" ? "inmunidad" : null, what: `Caja misteriosa: ${prize.txt}`, cr: -price }];
    const patch = { crSelf: crSelf() - price + (prize.id === "cr50" ? 50 : 0), tx, hist: hpush(me, { kind: "shop", res: "caja", pts: prize.id === "pts100" ? 100 : 0, note: prize.txt }) };
    if (prize.id === "pts100") patch.ptsSelf = (me.ptsSelf || 0) + 100;
    if (prize.id === "inmunidad" || prize.id === "segunda") patch.inv = [...(me.inv || []), { id: rid(8), pw: prize.id, state: "owned", at: Date.now() }];
    upMe(patch).then(() => { if (prize.id === "especial") req({ t: "power", pw: "boxspec", cost: 0 }); modal("🎁 Caja misteriosa", `<p class="big">${esc(prize.txt)}</p>`, [{ label: "OK", primary: true }]); });
  }
  function usePower(itemId) {
    const it = (me.inv || []).find(i => i.id === itemId); if (!it) return;
    const setInv = (fn) => (me.inv || []).map(i => i.id === itemId ? fn(i) : i);
    if (it.pw === "inmunidad" || it.pw === "doble") { const m = mById(g, me.mission.mid);
      if (it.pw === "inmunidad" && ptype(g, m.id) !== "inf") return modal("Inmunidad", `Tu misión actual es ${TYPE_TXT[ptype(g, m.id)]}: no la necesita. Guárdala para una misión de infiltración.`, [{ label: "OK", primary: true }]);
      if (pendingClaim("ind")) return toast("Ya reportaste esta misión");
      return upMe({ inv: setInv(i => ({ ...i, state: "active", inst: inst(me.mission), at: Date.now() })) }).then(() => toast("Poder activado")); }
    if (it.pw === "menu") return upMe({ inv: setInv(i => ({ ...i, state: "active", at: Date.now() })) }).then(() => toast("Tu siguiente misión la eliges tú"));
    if (it.pw === "extra") return upMe({ inv: setInv(i => ({ ...i, state: "active", at: Date.now() })) }).then(() => toast("Recibirás una misión extra"));
    if (it.pw === "rayosx") { const t = players.find(p => p.id === $("#rx-" + itemId).value); if (!t || !t.mission) return;
      const m = mById(g, t.mission.mid); return upMe({ inv: setInv(i => ({ ...i, state: "used", usedAt: Date.now(), on: t.id })) }).then(() => modal("🩻 Visión de rayos X", `La misión individual de <b>${esc(t.name)}</b> es de la categoría:<p class="big">${esc(m.cat)}</p>`, [{ label: "OK", primary: true }])); }
    if (it.pw === "tiempo") {
      if (me.special && me.special.endsAt > Date.now()) return upMe({ special: { ...me.special, endsAt: me.special.endsAt + 5 * 60000 }, inv: setInv(i => ({ ...i, state: "used" })) }).then(() => toast("+5 minutos"));
      const c = myCoop(); if (c) return upMe({ inv: setInv(i => ({ ...i, state: "used" })) }).then(() => req({ t: "power", pw: "tiempocoop", cid: c.cid, cost: 0 })).then(() => toast("+5 minutos (en camino)"));
    }
  }
  function bindPlayer() {
    $$("[data-act]").forEach(b => b.onclick = () => {
      const a = b.dataset.act, c = myCoop();
      if (a === "claim-ind" || a === "claim-ind2") { const k = a.slice(6), mm = me[k === "ind" ? "mission" : "mission2"]; req({ t: "claim", k, mid: mm.mid, inst: inst(mm) }).then(() => toast("Enviado al Game Master")); }
      if (a === "swap-ind" || a === "swap-ind2") abandonInd(a.slice(5));
      if (a === "claim-coop") req({ t: "claim", k: "coop", cid: c.cid }).then(() => toast("Enviado al Game Master"));
      if (a === "abandon-coop") modal("¿Abandonar la cooperativa?", `Pierdes ${PEN_ABANDON} puntos (salvo que tengas Seguro de misión) y se cancela para todos.`, [{ label: "Cancelar" }, { label: "Sí, abandonar", primary: true, fn: () => req({ t: "abandon", k: "coop", cid: c.cid }) }]);
      if (a === "claim-spec") req({ t: "claim", k: "spec", mid: me.special.mid, inst: inst(me.special) }).then(() => toast("Enviado al Game Master"));
      if (a === "menu-pick") { const pick = $$('input[name="menu"]').find(x => x.checked); if (!pick) return toast("Elige una opción");
        upMe({ mission: { mid: pick.value, at: Date.now() }, menuOpts: null, menuRelease: me.menuOpts.filter(x => x !== pick.value) }); }
      if (a === "accuse") { if (evNow(g, "tregua")) return toast("Tregua: no se puede acusar ahora");
        const t = $("#accT").value, x = ($("#accX").value || "").trim(), w = ($("#accW").value || "").trim();
        if (!t || x.length < 5 || w.length < 3) return toast("Elige a alguien y llena los dos campos");
        const T = players.find(p => p.id === t), tc = activeCoop(g, t), snap = [];
        if (T.mission) snap.push({ slot: "ind", mid: T.mission.mid, inst: inst(T.mission) });
        if (T.mission2) snap.push({ slot: "ind2", mid: T.mission2.mid, inst: inst(T.mission2) });
        if (tc) snap.push({ slot: "coop", mid: tc.mid, inst: tc.cid });
        if (T.special) snap.push({ slot: "spec", mid: T.special.mid, inst: inst(T.special) });
        modal("¿Enviar acusación?", `Acusas a <b>${esc(T.name)}</b>: «${esc(x)}».<br>Te quedarán ${accLeft(me) - 1} acusaciones.`, [{ label: "Cancelar" }, { label: "Enviar", primary: true, fn: async () => {
          await upMe({ accUsed: (me.accUsed || 0) + 1, reqs: [...(me.reqs || []), { id: rid(8), at: Date.now(), t: "acc", target: t, text: x, why: w, snap }] });
          drafts.accT = drafts.accX = drafts.accW = ""; toast("Acusación enviada: en revisión"); } }]); }
    });
    $$("[data-buy]").forEach(b => b.onclick = () => buy(b.dataset.buy));
    $$("[data-use]").forEach(b => b.onclick = () => usePower(b.dataset.use));
  }

  // ----- avisos discretos -----
  function notify() {
    if ($(".modal") || g.status !== "play") return;
    const sk = k => "sm-seen:" + me.id + ":" + k;
    const show = (key, val, title, body) => { if (ls.get(sk(key)) === val) return false; ls.set(sk(key), val); buzz(); modal(title, body, [{ label: "Entendido", primary: true }]); return true; };
    const m = me.mission && mById(g, me.mission.mid);
    if (m && show("ind", inst(me.mission), "🕵️ Nueva misión individual", missionCard(g, m))) return;
    const m2 = me.mission2 && mById(g, me.mission2.mid);
    if (m2 && show("ind2", inst(me.mission2), "🕵️ Misión extra", missionCard(g, m2, "", { slot: "ind2" }))) return;
    const c = myCoop();
    if (c) { const cm = mById(g, c.mid); if (show("coop", c.cid, "🤝 Misión cooperativa", `${missionCard(g, cm, `<p class="partners">Con: <b>${c.members.filter(id => id !== me.id).map(id => esc(nameOf(id))).join(" y ")}</b></p><p class="role"><b>Tu parte:</b> ${esc(cm.roles[c.roles[me.id]])}</p>`)}<p class="muted small">Tienen ${cm.mins} minutos. Tu misión individual sigue activa.</p>`)) return; }
    const s = me.special && mById(g, me.special.mid);
    if (s && show("spec", inst(me.special), "⭐ Misión especial", `${missionCard(g, s)}<p class="muted small">Tienes ${s.mins} minutos.</p>`)) return;
    const evs = (g.events || []).filter(e => e.at > (me.joinedAt || 0) - 60000);
    const lastEv = evs[evs.length - 1];
    if (lastEv && Date.now() - lastEv.at < 20 * 60000 && show("ev", lastEv.id, `⚡ Evento: ${esc(EVENTS[lastEv.type].name)}`, `<p>${esc(EVENTS[lastEv.type].desc)}${lastEv.until ? ` Dura ${Math.round((lastEv.until - lastEv.at) / 60000)} minutos.` : ""}</p>`)) return;
    const seenN = ls.get(sk("notes")) || [], freshN = (me.notes || []).filter(n => !seenN.includes(n.id));
    if (freshN.length) { ls.set(sk("notes"), (me.notes || []).map(n => n.id)); buzz(); return modal("📩 Mensaje de la agencia", freshN.map(n => `<p>${esc(n.txt)}</p>`).join(""), [{ label: "Entendido", primary: true }]); }
    const seenRes = ls.get(sk("res")) || [];
    const fresh = Object.entries(me.res || {}).filter(([id, v]) => !seenRes.includes(id) && !v.quiet);
    if (fresh.length) { ls.set(sk("res"), Object.keys(me.res || {})); fresh.forEach(([id, v]) => { const r = (me.reqs || []).find(x => x.id === id); const what = r ? (r.t === "acc" ? "Tu acusación" : r.t === "claim" ? "Tu misión" : r.t === "power" ? "Tu poder" : "Tu solicitud") : "Solicitud"; toast(`${what}: ${v.ok ? "✅" : "❌"} ${v.note}`); }); }
  }
  const buzz = () => { try { navigator.vibrate && navigator.vibrate(150); } catch (e) {} };

  // ----- Game Master -----
  function gmHTML() {
    const claims = players.flatMap(p => pendingReqs(p).filter(r => r.t === "claim").map(r => ({ p, r })));
    const accs = players.flatMap(p => pendingReqs(p).filter(r => r.t === "acc").map(r => ({ p, r }))).sort((a, b) => a.r.at - b.r.at);
    const free = allMissions(g).filter(m => !(g.used || []).includes(m.id));
    const act = (g.coops || []).filter(c => c.state === "active");
    const hhmm = t => new Date(t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    const claimHTML = ({ p, r }) => {
      const m = r.k === "coop" ? mById(g, ((g.coops || []).find(c => c.cid === r.cid) || {}).mid) : mById(g, r.mid);
      const instKey = r.k === "coop" ? r.cid : r.inst;
      const earlierAcc = accs.some(a => a.r.at < r.at && (a.r.snap || []).some(s => s.inst === instKey));
      return `<li class="req"><p><b>${esc(p.name)}</b> dice que completó ${r.k === "coop" ? "la cooperativa" : r.k === "spec" ? "la especial" : "la misión"} <b>${esc(m ? m.name : "?")}</b> <span class="muted small">· ${hhmm(r.at)}</span></p>${m ? `<p class="small muted">${esc(m.obj)} · ${TYPE_TXT[ptype(g, m.id)]} · ${m.pts} pts</p>` : ""}
        ${earlierAcc ? `<p class="pending small">⚠️ Hay una acusación anterior sobre esta misión: resuélvela primero.</p>` : ""}
        <label class="small">Cómplice involuntario (opcional)<select id="cpl-${esc(r.id)}"><option value="">Nadie</option>${players.filter(x => x.id !== p.id).map(x => `<option value="${esc(x.id)}">${esc(x.name)}</option>`).join("")}</select></label>
        <div class="row"><button type="button" class="primary" data-res="${esc(p.id)}|${esc(r.id)}|ok" ${earlierAcc ? "disabled" : ""}>Aprobar</button><button type="button" data-res="${esc(p.id)}|${esc(r.id)}|no">Rechazar</button></div></li>`;
    };
    const accHTML = ({ p, r }) => { const T = players.find(x => x.id === r.target);
      return `<li class="req"><p><b>${esc(p.name)}</b> acusa a <b>${esc(T ? T.name : "?")}</b> <span class="muted small">· ${hhmm(r.at)}</span></p>
        <p>«${esc(r.text)}»</p><p class="small muted">Sospecha porque: ${esc(r.why || "—")}</p>
        <p class="small"><b>Misiones activas de ${esc(T ? T.name : "?")} al momento de la acusación:</b></p>
        ${(r.snap || []).length ? (r.snap || []).map(s => { const m = mById(g, s.mid); return `<div class="snap"><p class="small"><b>${esc(KIND_TXT[s.slot] || s.slot)}:</b> ${esc(m.name)} — ${esc(m.obj)}<br>${TYPE_TXT[ptype(g, s.mid)]} · ${m.pts} pts${(g.discovered || []).includes(s.inst) ? " · <b>ya descubierta</b>" : ""}</p><button type="button" class="small" data-res="${esc(p.id)}|${esc(r.id)}|hit:${s.slot}">Correcta: era esta</button></div>`; }).join("") : `<p class="small muted">No tenía misiones activas.</p>`}
        <div class="row"><button type="button" data-res="${esc(p.id)}|${esc(r.id)}|wrong">Incorrecta</button><button type="button" data-res="${esc(p.id)}|${esc(r.id)}|ambig">Demasiado ambigua</button></div></li>`; };
    return `
      <section class="panel"><div class="phead"><h2>Partida ${esc(code)}</h2><span class="pill">${g.status === "lobby" ? "En espera" : g.paused ? "En pausa" : "En curso"}</span></div>
        <p class="muted small">Los jugadores abren esta página y escriben el código <b>${esc(code)}</b>.</p>
        ${g.status === "lobby" ? `<button type="button" class="primary wide" data-gm="start" ${players.length < 2 ? "disabled" : ""}>▶ Iniciar operación (${players.length} agentes)</button>` : ""}</section>
      <section class="panel"><div class="phead"><h2>Misiones por validar</h2><span class="count">${claims.length}</span></div>${claims.length ? `<ul class="reqs">${claims.map(claimHTML).join("")}</ul>` : `<p class="muted small">Nada pendiente.</p>`}</section>
      <section class="panel"><div class="phead"><h2>Acusaciones</h2><span class="count">${accs.length}</span></div>${accs.length ? `<ul class="reqs">${accs.map(accHTML).join("")}</ul>` : `<p class="muted small">Nada pendiente.</p>`}
        <p class="muted small">Se resuelven en orden de llegada. Correcta en infiltración: +100 al acusador y −50 + cancelación al acusado (salvo Inmunidad). En protegida o bonificación: +50 al acusador; el acusado sigue (en bonificación pierde el bono).</p></section>
      <details class="panel" data-k="ev"><summary>⚡ Eventos globales</summary>
        <div class="evbtns">${Object.entries(EVENTS).map(([k, e]) => `<button type="button" data-ev="${k}">${esc(e.name)}<span class="small muted">${esc(e.desc)}${e.mins ? ` (${e.mins} min)` : ""}</span></button>`).join("")}</div>
        <div class="row"><label class="small">Minutos de Black Friday<input id="bfMin" data-keep type="tel" value="10" style="width:70px"></label><label class="small">Puntos de Última oportunidad<input id="ulPts" data-keep type="tel" value="${g.ultimaPts || 100}" style="width:80px"></label></div>
        ${(g.events || []).length ? `<ul class="hist">${g.events.slice().reverse().map(e => `<li><span>${esc(EVENTS[e.type].name)} · ${hhmm(e.at)}</span><span>${e.until ? (e.until > Date.now() ? "activo" : "terminó") : "aplicado"}</span></li>`).join("")}</ul>` : ""}</details>
      <section class="panel"><div class="phead"><h2>Agentes</h2><button type="button" class="ghost" data-gm="pts">${showPts ? "Ocultar saldos" : "Ver saldos"}</button></div>
        <ul class="plist">${players.map(p => { const c = activeCoop(g, p.id); return `<li><div style="min-width:0"><div class="nm">${esc(p.name)}${p.id === g.gmPid ? " (GM)" : ""}${p.bot ? " 🤖" : ""}${p.out ? " (fuera)" : ""}</div>
          <div class="rl">${p.mission ? "Individual" : "Sin individual"}${p.mission2 ? " · extra" : ""}${c ? " · cooperativa" : ""}${p.special ? " · especial" : ""}${showPts ? ` · <b>${totalPts(p)} pts · ${totalCr(p)} cr</b>` : ""}</div></div>
          <div class="row">${p.mission ? `<button type="button" class="ghost small" data-cancel="${esc(p.id)}">Cancelar misión</button>` : ""}${showPts ? `<button type="button" class="ghost small" data-adj="${esc(p.id)}|pts">± pts</button><button type="button" class="ghost small" data-adj="${esc(p.id)}|cr">± cr</button>` : ""}${p.bot ? `<a class="btn small" href="${esc(asLink(code, p.id))}" target="_blank" rel="noopener">Jugar como</a>` : ""}</div></li>`; }).join("")}</ul>
        ${showPts ? `<details data-k="tx"><summary class="small">Movimientos de créditos de todos</summary><ul class="hist">${players.flatMap(p => (p.tx || []).map(t => ({ ...t, who: p.name }))).sort((a, b) => b.at - a.at).slice(0, 60).map(t => `<li><span>${hhmm(t.at)} · ${esc(t.who)}: ${esc(t.what)}</span><span>${t.cr > 0 ? "+" : ""}${t.cr} cr</span></li>`).join("")}</ul></details>` : ""}</section>
      <section class="panel"><h2>Asignación</h2>
        <label class="check"><input type="checkbox" data-gmc="autoAssign" ${g.autoAssign ? "checked" : ""}><span>Asignar misiones individuales automáticamente</span></label>
        <label class="check"><input type="checkbox" data-gmc="paused" ${g.paused ? "checked" : ""}><span>Pausar asignaciones (las misiones activas siguen)</span></label>
        <label class="check"><input type="checkbox" data-gmc="coopAuto" ${g.coopAuto ? "checked" : ""}><span>Cooperativas automáticas cada <input id="coopEvery" type="tel" value="${g.coopEvery || 25}" maxlength="2" style="width:52px;display:inline-block"> minutos</span></label>
        <p class="muted small">Quedan ${free.filter(m => m.type === "ind").length} individuales, ${free.filter(m => m.type === "coop").length} cooperativas y ${free.filter(m => m.type === "spec").length} especiales sin usar.</p>
        <h3>Asignar individual a mano</h3><div class="row"><select id="manP" data-keep>${players.map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join("")}</select><select id="manM" data-keep>${allMissions(g).filter(m => m.type === "ind").map(m => `<option value="${esc(m.id)}">${(g.used || []).includes(m.id) ? "↺ " : ""}${esc(m.id)} · ${esc(m.name)} (${m.pts})</option>`).join("")}</select><button type="button" data-gm="manual">Asignar</button></div>
        <p class="muted small">↺ = ya usada (puedes reutilizarla a propósito). Si el jugador tenía una, se cancela sin penalización.</p></section>
      <section class="panel"><div class="phead"><h2>Cooperativas</h2><span class="count">${act.length} activas</span></div>
        ${act.map(c => `<p class="small"><b>${esc(mById(g, c.mid).name)}</b> · ${c.members.map(id => esc(nameOf(id))).join(", ")} · <span class="timer" data-ends="${c.endsAt}">${fmtT(secsLeft(c.endsAt))}</span> <button type="button" class="ghost small" data-cancoop="${esc(c.cid)}">Cancelar</button></p>`).join("")}
        <div class="row"><select id="coopM" data-keep><option value="">Al azar</option>${free.filter(m => m.type === "coop").map(m => `<option value="${esc(m.id)}">${esc(m.id)} · ${esc(m.name)} (${m.size} personas)</option>`).join("")}</select><button type="button" data-gm="coop">Activar cooperativa</button></div></section>
      <section class="panel"><h2>Misión especial</h2>
        <div class="row"><select id="spP" data-keep>${players.filter(p => !p.special).map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join("")}</select><select id="spM" data-keep>${free.filter(m => m.type === "spec").map(m => `<option value="${esc(m.id)}">${esc(m.name)} (${m.pts}, ${m.mins} min · ${esc(m.when)})</option>`).join("")}</select><button type="button" data-gm="spec">Activar</button></div></section>
      <details class="panel" data-k="shopcfg"><summary>🛒 Precios y límites del Black Market</summary>
        <ul class="shop">${POWERS.map(pw => { const c = powerCfg(g, pw.id); return `<li><div><b>${esc(pw.name)}</b></div><div class="row"><label class="small">Precio<input id="pr-${pw.id}" data-keep type="tel" value="${c.price}" style="width:64px"></label><label class="small">Límite (0 = sin límite)<input id="lm-${pw.id}" data-keep type="tel" value="${c.limit}" style="width:64px"></label></div></li>`; }).join("")}
          <li><div><b>Caja misteriosa</b></div><label class="small">Precio<input id="pr-box" data-keep type="tel" value="${BOX_PRICE(g)}" style="width:64px"></label></li>
          <li><div><b>Probabilidad de premios de la caja</b> <span class="small muted">(peso relativo)</span></div><div class="row">${BOX_PRIZES.map(b => `<label class="small">${esc(b.id)}<input id="bw-${b.id}" data-keep type="tel" value="${(g.boxWeights || {})[b.id] == null ? 1 : g.boxWeights[b.id]}" style="width:52px"></label>`).join("")}</div></li>
          <li><div><b>Cómplice involuntario</b></div><div class="row"><label class="small">Puntos<input id="cpPts" data-keep type="tel" value="${(g.accomplice || {}).pts || 100}" style="width:64px"></label><label class="small">Créditos<input id="cpCr" data-keep type="tel" value="${(g.accomplice || {}).cr || 10}" style="width:64px"></label></div></li></ul>
        <button type="button" data-gm="saveshop">Guardar</button></details>
      <details class="panel" data-k="types"><summary>🏷️ Tipo de cada misión (${Object.values(countTypes()).join(" / ")})</summary>
        <p class="muted small">Infiltración / Protegida / Bonificación. Solo tú y el dueño de la misión ven su tipo.</p>
        <ul class="types">${allMissions(g).map(m => `<li><span class="small">${esc(m.id)} · ${esc(m.name)}</span><select data-type="${esc(m.id)}">${["inf", "prot", "bonus"].map(t => `<option value="${t}" ${ptype(g, m.id) === t ? "selected" : ""}>${TYPE_TXT[t]}</option>`).join("")}</select></li>`).join("")}</ul></details>
      <details class="panel" data-k="custom"><summary>➕ Crear misión improvisada</summary>
        <input id="cuN" data-keep maxlength="40" placeholder="Nombre"><textarea id="cuO" data-keep rows="2" maxlength="200" placeholder="Objetivo"></textarea>
        <div class="row"><select id="cuP" data-keep><option value="100">100 pts</option><option value="200">200 pts</option><option value="300">300 pts</option><option value="500">500 pts</option></select><select id="cuT" data-keep><option value="prot">${TYPE_TXT.prot}</option><option value="inf">${TYPE_TXT.inf}</option><option value="bonus">${TYPE_TXT.bonus}</option></select><button type="button" data-gm="custom">Crear</button></div></details>
      <details class="panel" data-k="sim"><summary>🤖 Simulador</summary><p class="muted small">Agrega jugadores de prueba y usa «Jugar como» para ver su pantalla.</p>
        <div class="row"><input id="botN" type="tel" value="4" maxlength="2" style="width:60px"><button type="button" data-gm="bots">Agregar bots</button>${players.some(p => p.bot) ? `<button type="button" class="ghost" data-gm="nobots">Quitar bots</button>` : ""}</div></details>
      <section class="panel">${g.status === "play" ? `<button type="button" class="danger wide" data-gm="end">🏁 Terminar partida y revelar resultados</button>` : ""}</section>`;
  }
  const countTypes = () => { const c = { inf: 0, prot: 0, bonus: 0 }; allMissions(g).forEach(m => c[ptype(g, m.id)]++); return c; };
  function bindGM() {
    $$("[data-res]").forEach(b => b.onclick = () => { const [pid, id, d] = b.dataset.res.split("|"); const p = players.find(x => x.id === pid), r = (p.reqs || []).find(x => x.id === id);
      const cpl = $("#cpl-" + id) ? $("#cpl-" + id).value || null : null; b.disabled = true; resolveReq(code, g, players, p, r, d, cpl); });
    $$("[data-gmc]").forEach(c => c.onchange = () => api.updateGame(GID(code), { [c.dataset.gmc]: c.checked, ...(c.dataset.gmc === "coopAuto" && c.checked ? { lastCoopAt: Date.now() } : {}) }));
    const ce = $("#coopEvery"); if (ce) ce.onchange = () => api.updateGame(GID(code), { coopEvery: Math.max(5, Math.min(90, +ce.value || 25)) });
    $$("[data-type]").forEach(s => s.onchange = () => api.updateGame(GID(code), { types: { ...(g.types || {}), [s.dataset.type]: s.value } }));
    $$("[data-cancel]").forEach(b => b.onclick = () => { const p = players.find(x => x.id === b.dataset.cancel); modal("¿Cancelar su misión?", `Se cancela la misión individual de ${esc(p.name)} sin penalización.`, [{ label: "No" }, { label: "Sí, cancelar", primary: true, fn: () => api.updatePlayer(GID(code), p.id, { mission: null, hist: hpush(p, { mid: p.mission.mid, kind: "ind", res: "cancelada", pts: 0 }) }) }]); });
    $$("[data-adj]").forEach(b => b.onclick = () => { const [pid, what] = b.dataset.adj.split("|"), p = players.find(x => x.id === pid);
      const v = prompt(`Ajustar ${what === "pts" ? "puntos" : "créditos"} de ${p.name} (ej. 50 o -50):`); const n = parseInt(v, 10); if (!n) return;
      if (what === "pts") api.updatePlayer(GID(code), p.id, { points: (p.points || 0) + n, hist: hpush(p, { kind: "adj", res: "ajuste", pts: n, note: "Game Master" }) });
      else api.updatePlayer(GID(code), p.id, { credits: (p.credits || 0) + n, tx: [...(p.tx || []), { id: rid(8), at: Date.now(), what: "Ajuste del Game Master", cr: n }] }); });
    $$("[data-cancoop]").forEach(b => b.onclick = () => { const c = (g.coops || []).find(x => x.cid === b.dataset.cancoop); const pt = {}; c.members.forEach(id => { const p = players.find(x => x.id === id); if (p) pt[id] = { hist: hpush(p, { mid: c.mid, kind: "coop", res: "cancelada", pts: 0 }) }; }); api.batch(GID(code), { coops: setCoop(g, c.cid, { state: "cancelada" }) }, pt); });
    $$("[data-ev]").forEach(b => b.onclick = () => { const k = b.dataset.ev; modal(`¿Activar ${esc(EVENTS[k].name)}?`, `<p>${esc(EVENTS[k].desc)}</p>`, [{ label: "Cancelar" }, { label: "Activar", primary: true, fn: () => fireEvent(k) }]); });
    $$("[data-gm]").forEach(b => b.onclick = async () => {
      const a = b.dataset.gm;
      if (a === "start") await api.updateGame(GID(code), { status: "play", startedAt: Date.now(), lastCoopAt: Date.now() });
      if (a === "pts") { showPts = !showPts; render(); }
      if (a === "manual") { const p = players.find(x => x.id === $("#manP").value), m = mById(g, $("#manM").value); if (!p || !m) return;
        const patch = { mission: { mid: m.id, at: Date.now() } }; if (p.mission) patch.hist = hpush(p, { mid: p.mission.mid, kind: "ind", res: "cancelada", pts: 0 });
        await api.batch(GID(code), { used: [...new Set([...(g.used || []), m.id])] }, { [p.id]: patch }); toast(`Asignada a ${p.name}`); }
      if (a === "coop") { const err = await startCoop(code, g, players.filter(p => !p.out), $("#coopM").value || null); toast(err || "Cooperativa activada"); }
      if (a === "spec") { const p = players.find(x => x.id === $("#spP").value), m = mById(g, $("#spM").value); if (!p || !m) return toast("Elige jugador y misión");
        await api.batch(GID(code), { used: [...new Set([...(g.used || []), m.id])] }, { [p.id]: { special: { mid: m.id, at: Date.now(), endsAt: Date.now() + m.mins * 60000 } } }); toast(`Especial para ${p.name}`); }
      if (a === "saveshop") { const shop = {}; POWERS.forEach(pw => shop[pw.id] = { price: Math.max(0, +$("#pr-" + pw.id).value || 0), limit: Math.max(0, +$("#lm-" + pw.id).value || 0) });
        const boxWeights = {}; BOX_PRIZES.forEach(bp => boxWeights[bp.id] = Math.max(0, +$("#bw-" + bp.id).value || 0));
        await api.updateGame(GID(code), { shop, boxPrice: Math.max(0, +$("#pr-box").value || 30), boxWeights, accomplice: { pts: +$("#cpPts").value || 0, cr: +$("#cpCr").value || 0 } }); toast("Guardado"); }
      if (a === "custom") { const n = ($("#cuN").value || "").trim(), o = ($("#cuO").value || "").trim(); if (!n || !o) return toast("Escribe nombre y objetivo");
        const m = { id: "C" + rid(4).toUpperCase(), type: "ind", cat: "Improvisada", name: n, pts: +$("#cuP").value, ptype: $("#cuT").value, obj: o };
        await api.updateGame(GID(code), { custom: [...(g.custom || []), m] }); drafts.cuN = drafts.cuO = ""; toast("Misión creada"); }
      if (a === "bots") { const k = Math.max(1, Math.min(12, +$("#botN").value || 4)), start = players.filter(p => p.bot).length; for (let i = 1; i <= k; i++) await api.addPlayer(GID(code), newPlayer(`Bot ${start + i}`, true)); toast(`${k} bots agregados`); }
      if (a === "nobots") for (const p of players.filter(x => x.bot)) await api.removePlayer(GID(code), p.id);
      if (a === "end") modal("¿Terminar la partida?", "Se revela la clasificación, todas las misiones y los premios.", [{ label: "Cancelar" }, { label: "Terminar", primary: true, fn: () => api.updateGame(GID(code), { status: "done", endedAt: Date.now() }) }]);
    });
  }
  async function fireEvent(k) {
    const e = EVENTS[k], id = rid(6), now = Date.now();
    const mins = k === "bf" ? Math.max(1, +($("#bfMin") ? $("#bfMin").value : 10) || 10) : e.mins;
    const ev = { id, type: k, at: now, until: mins ? now + mins * 60000 : 0 };
    if (k === "ultima") ev.amount = Math.max(0, +($("#ulPts") ? $("#ulPts").value : 100) || 100);
    const pt = {};
    if (k === "amnistia") players.forEach(p => pt[p.id] = { swapsBonus: (p.swapsBonus || 0) + 1 });
    if (k === "lluvia") players.forEach(p => pt[p.id] = { credits: (p.credits || 0) + 30, tx: [...(p.tx || []), { id: rid(8), at: now, what: "Lluvia de créditos", cr: 30 }] });
    await api.batch(GID(code), { events: [...(g.events || []), ev], ...(k === "ultima" ? { ultimaPts: ev.amount } : {}) }, pt);
    if (k === "conjunta") { const err = await startCoop(code, { ...g, events: [...(g.events || []), ev] }, players.filter(p => !p.out)); if (err) toast(err); }
    toast(`${e.name} activado`);
  }

  // ----- resultados -----
  function resultsHTML() {
    const rank = players.slice().sort((a, b) => totalPts(b) - totalPts(a));
    const count = (p, f) => (p.hist || []).filter(f).length;
    const award = (title, desc, f) => { const best = Math.max(0, ...players.map(f)); const w = best > 0 ? players.filter(p => f(p) === best) : []; return `<li><b>${title}</b><span>${desc}</span><em>${w.length ? w.map(p => esc(p.name)).join(", ") + ` (${best})` : "—"}</em></li>`; };
    const powersUsed = p => (p.tx || []).filter(t => t.type === "buy" || t.type === "box").length;
    return `<section class="panel"><h2>🏆 Clasificación final</h2><ol class="rank">${rank.map((p, i) => `<li class="${p.id === me.id ? "me" : ""}"><span>${i + 1}. ${esc(p.name)}</span><b>${totalPts(p)}</b></li>`).join("")}</ol></section>
      <section class="panel"><h2>Premios</h2><ul class="awards">
        ${award("Taskmaster", "Mayor puntuación", p => Math.max(0, totalPts(p)))}
        ${award("Undercover Agent", "Más misiones completadas sin ser descubierto", p => count(p, e => e.res === "completada"))}
        ${award("Sherlock Holmes", "Más acusaciones correctas", p => count(p, e => e.res === "acusación correcta"))}
        ${award("Agent of Chaos", "Más especiales completadas", p => count(p, e => e.kind === "spec" && e.res === "completada"))}
        ${award("Partner in Crime", "Más cooperativas completadas", p => count(p, e => e.kind === "coop" && e.res === "completada"))}
        ${award("Mission Impossible", "Más misiones abandonadas o cambiadas", p => count(p, e => e.res === "abandonada" || e.res === "cambiada"))}
        ${award("Black Market VIP", "Más compras en el Black Market", powersUsed)}
      </ul></section>
      <section class="panel"><h2>Estadísticas</h2><ul class="hist">${rank.map(p => `<li><span>${esc(p.name)}</span><span class="small">${count(p, e => e.res === "completada")} completadas · ${count(p, e => e.kind === "acc")} acusaciones (${count(p, e => e.res === "acusación correcta")} ✓) · ${powersUsed(p)} compras · ${totalCr(p)} cr sin usar</span></li>`).join("")}</ul></section>
      <section class="panel"><h2>Expedientes revelados</h2>${rank.map(p => `<details><summary><b>${esc(p.name)}</b> · ${totalPts(p)} pts</summary>${histHTML(p)}</details>`).join("")}</section>
      ${isGM ? `<button type="button" class="ghost" id="reopen">Reabrir la partida</button>` : ""}`;
  }

  app().innerHTML = `<div class="narrow"><div class="panel wait"><div class="pulse"></div><p>Abriendo expediente…</p></div></div>`;
  unsubs.push(api.watchGame(GID(code), x => { g = x; ld.g = true; render(); }));
  unsubs.push(api.watchPlayers(GID(code), l => { players = l.sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0)); ld.p = true; render(); }));
  const tick = setInterval(() => {
    $$("[data-ends]").forEach(el => el.textContent = fmtT(secsLeft(+el.dataset.ends)));
    if (isGM && ld.g && ld.p && g) director(code, g, players);
  }, 1000);
  unsubs.push(() => clearInterval(tick));
  const onClosed = () => { if (me && g) notify(); };
  window.addEventListener("sm-modal-closed", onClosed); unsubs.push(() => window.removeEventListener("sm-modal-closed", onClosed));
  let wake = null; const askWake = async () => { try { if ("wakeLock" in navigator && !document.hidden) wake = await navigator.wakeLock.request("screen"); } catch (e) {} };
  askWake(); const onVis = () => { if (!document.hidden) askWake(); }; document.addEventListener("visibilitychange", onVis);
  unsubs.push(() => { document.removeEventListener("visibilitychange", onVis); try { wake && wake.release(); } catch (e) {} });
}

if (myPlayer()) go(mainView); else go(home);
})();
